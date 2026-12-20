import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';

test('profile room host can close and reopen joining through the HTTP API', async () => {
  const app = createApp({ database: ':memory:' });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = async (path, body) => {
    const response = await fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, headers: response.headers, data: await response.json() };
  };
  try {
    const created = await post('/api/profile/rooms', { name: 'Host', kind: 'community', title: 'API test' });
    assert.equal(created.status, 201);
    const host = created.data;
    const guestJoin = await post(`/api/profile/rooms/${host.code}/join`, { name: 'Guest' });
    assert.equal(guestJoin.status, 201);
    const guest = guestJoin.data;

    const close = await post(`/api/profile/rooms/${host.code}/close-join`, { memberId: host.memberId, token: host.token });
    assert.equal(close.status, 200);
    assert.deepEqual(close.data, { joinClosed: true });

    const rejectedJoin = await post(`/api/profile/rooms/${host.code}/join`, { name: 'Late guest' });
    assert.equal(rejectedJoin.status, 400);
    assert.equal(rejectedJoin.data.error, 'JOIN_CLOSED');

    const guestClose = await post(`/api/profile/rooms/${host.code}/close-join`, { memberId: guest.memberId, token: guest.token });
    assert.equal(guestClose.status, 400);
    assert.equal(guestClose.data.error, 'HOST_ONLY');

    const reopen = await post(`/api/profile/rooms/${host.code}/open-join`, { memberId: host.memberId, token: host.token });
    assert.equal(reopen.status, 200);
    assert.deepEqual(reopen.data, { joinClosed: false });

    const acceptedJoin = await post(`/api/profile/rooms/${host.code}/join`, { name: 'New guest' });
    assert.equal(acceptedJoin.status, 201);
  } finally {
    await app.close();
  }
});

test('published profile becomes visible to every room member and hides after edits', async () => {
  const app = createApp({ database: ':memory:' });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const send = async (path, method, body, token) => {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, data: await response.json(), headers: Object.fromEntries(response.headers.entries()) };
  };
  try {
    const created = await send('/api/profile/rooms', 'POST', { name: 'Host' });
    const host = created.data;
    const joined = await send(`/api/profile/rooms/${host.code}/join`, 'POST', { name: 'Guest' });
    const guest = joined.data;
    const profile = {
      name: 'Host', work: 'Designer', effort: 'Reading', goal: 'Build a community',
      values: 'Kindness', hobbies: 'Coffee', lookingFor: 'Friends', canHelp: 'Design',
      goals: ['新しい出会い']
    };
    const saved = await send(`/api/profile/rooms/${host.code}/profile`, 'PUT',
      { memberId: host.memberId, token: host.token, profile });
    assert.equal(saved.status, 200);
    const published = await send(`/api/profile/rooms/${host.code}/publish`, 'POST',
      { memberId: host.memberId, token: host.token });
    assert.equal(published.status, 200);

    const guestState = await send(`/api/profile/rooms/${host.code}?memberId=${guest.memberId}`, 'GET', null, guest.token);
    assert.equal(guestState.status, 200);
    assert.equal(guestState.data.participants.find(person => person.id === host.memberId).published, true, 'fresh state must expose the latest published flag');
    assert.equal(guestState.headers['cache-control'], 'no-store', 'room state must never be cached by browsers or proxies');
    const visible = guestState.data.participants.find(person => person.id === host.memberId);
    assert.equal(visible.published, true);
    assert.deepEqual(visible.profile.goals, ['新しい出会い']);

    const editedProfile = { ...profile, work: 'Updated designer' };
    const edited = await send(`/api/profile/rooms/${host.code}/profile`, 'PUT',
      { memberId: host.memberId, token: host.token, profile: editedProfile });
    assert.equal(edited.status, 200);
    const updatedGuestState = await send(`/api/profile/rooms/${host.code}?memberId=${guest.memberId}`, 'GET', null, guest.token);
    const hidden = updatedGuestState.data.participants.find(person => person.id === host.memberId);
    assert.equal(hidden.published, false);
    assert.equal(hidden.profile, null);
  } finally {
    await app.close();
  }
});

test('published state is available to another member immediately after the publish transaction',async()=>{
 const app=createApp({database:':memory:'});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${app.server.address().port}`;
 const send=async(path,method,body,token)=>{const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});return{status:response.status,data:await response.json(),headers:Object.fromEntries(response.headers.entries())};};
 try{
  const created=await send('/api/profile/rooms','POST',{name:'Host'}),host=created.data;
  const joined=await send(`/api/profile/rooms/${host.code}/join`,'POST',{name:'Guest'}),guest=joined.data;
  const profile={name:'Host',work:'Designer',effort:'Reading',goal:'Build a community',values:'Kindness',hobbies:'Coffee',lookingFor:'Friends',canHelp:'Design',goals:['新しい出会い']};
  assert.equal((await send(`/api/profile/rooms/${host.code}/profile`,'PUT',{memberId:host.memberId,token:host.token,profile})).status,200);
  const published=await send(`/api/profile/rooms/${host.code}/publish`,'POST',{memberId:host.memberId,token:host.token});
  assert.equal(published.status,200);assert.deepEqual(published.data,{published:true});
  const read=await send(`/api/profile/rooms/${host.code}?memberId=${guest.memberId}`,'GET',null,guest.token);
  const hostView=read.data.participants.find(person=>person.id===host.memberId);
  assert.equal(read.status,200);assert.equal(hostView.published,true);assert.deepEqual(hostView.profile,profile);
  assert.equal(read.headers['cache-control'],'no-store');
 }finally{await app.close();}
});
