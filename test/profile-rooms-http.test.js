import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../src/server.js';
import { MAX_PROFILE_ROOM_MEMBERS } from '../public/js/profile-config.js';

const validProfile = name => ({
  name, work:'会社員', effort:'英語学習', goal:'世界一周', values:'誠実さ',
  hobbies:'カフェ巡り', lookingFor:'一緒に成長できる人', canHelp:'写真撮影',
  goals:['新しい出会い','学び・成長']
});

test('30 independent HTTP clients can join, poll, publish, view, leave and rejoin from one IP', async t => {
  const dir=mkdtempSync(join(tmpdir(),'unity-profile-http-'));
  const app=createApp({database:join(dir,'rooms.sqlite')});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const address=app.server.address();
  const base=`http://127.0.0.1:${address.port}`;
  t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});

  const request=async(path,{method='GET',body,token}={})=>{
    const response=await fetch(base+path,{
      method,
      headers:{...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:`Bearer ${token}`}:{})},
      body:body?JSON.stringify(body):undefined
    });
    return {response,data:await response.json()};
  };

  const created=await request('/api/profile/rooms',{method:'POST',body:{name:'Host'}});
  assert.equal(created.response.status,201);
  const host=created.data;
  const qrResponses=await Promise.all(Array.from({length:45},()=>fetch(`${base}/api/profile/qr?room=${host.code}`)));
  assert.ok(qrResponses.every(response=>response.status===200),'30 participants plus reconnects must not hit the QR image rate limit');
  const joined=await Promise.all(Array.from({length:MAX_PROFILE_ROOM_MEMBERS-1},(_,i)=>
    request(`/api/profile/rooms/${host.code}/join`,{method:'POST',body:{name:`Guest ${i+1}`}})
  ));
  assert.ok(joined.every(x=>x.response.status===201),'all 29 guests should join successfully');
  const clients=[host,...joined.map(x=>x.data)];
  assert.equal(clients.length,MAX_PROFILE_ROOM_MEMBERS);

  // 12 complete polling rounds model the 5-second client cadence for one minute.
  // All 30 clients share the same loopback IP, exercising the real per-IP HTTP limiter.
  for(let round=0;round<12;round++){
    const states=await Promise.all(clients.map(client=>
      request(`/api/profile/rooms/${client.code}?memberId=${encodeURIComponent(client.memberId)}`,{token:client.token})
    ));
    assert.ok(states.every(x=>x.response.status===200),`poll round ${round+1} must not return 429 or another error`);
    assert.ok(states.every(x=>x.data.participants.length===MAX_PROFILE_ROOM_MEMBERS),`all clients must see all 30 participants in round ${round+1}`);
  }

  const publisher=clients[1];
  const unauthorizedKick=await request(`/api/profile/rooms/${host.code}/members/${encodeURIComponent(clients[2].memberId)}`,{
    method:'DELETE',body:{memberId:publisher.memberId,token:publisher.token}
  });
  assert.equal(unauthorizedKick.response.status,400);
  assert.equal(unauthorizedKick.data.error,'HOST_ONLY','non-host members must never be allowed to remove another participant');
  const saved=await request(`/api/profile/rooms/${host.code}/profile`,{
    method:'PUT',body:{memberId:publisher.memberId,token:publisher.token,profile:validProfile('Guest 1')}
  });
  assert.equal(saved.response.status,200);
  const published=await request(`/api/profile/rooms/${host.code}/publish`,{
    method:'POST',body:{memberId:publisher.memberId,token:publisher.token}
  });
  assert.equal(published.response.status,200);
  const viewer=await request(`/api/profile/rooms/${host.code}?memberId=${encodeURIComponent(host.memberId)}`,{token:host.token});
  const visible=viewer.data.participants.find(person=>person.id===publisher.memberId);
  assert.equal(visible.published,true);
  assert.equal(visible.profile.name,'Guest 1');

  const removed=clients[2];
  const kick=await request(`/api/profile/rooms/${host.code}/members/${encodeURIComponent(removed.memberId)}`,{
    method:'DELETE',body:{memberId:host.memberId,token:host.token}
  });
  assert.equal(kick.response.status,200);
  const rejoined=await request(`/api/profile/rooms/${host.code}/join`,{method:'POST',body:{name:'Guest 2'}});
  assert.equal(rejoined.response.status,201);
  const full=await request(`/api/profile/rooms/${host.code}/join`,{method:'POST',body:{name:'Thirty first'}});
  assert.equal(full.response.status,409);
  assert.equal(full.data.error,'ROOM_FULL');

  const left=clients[3];
  const leave=await request(`/api/profile/rooms/${host.code}/leave`,{
    method:'POST',body:{memberId:left.memberId,token:left.token}
  });
  assert.equal(leave.response.status,200);
  const latest=await request(`/api/profile/rooms/${host.code}?memberId=${encodeURIComponent(host.memberId)}`,{token:host.token});
  assert.equal(latest.response.status,200);
  assert.equal(latest.data.participants.length,MAX_PROFILE_ROOM_MEMBERS-1);
});
