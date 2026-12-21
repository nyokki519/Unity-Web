import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createApp} from '../src/server.js';

const profile = name => ({
  name,work:'会社員',effort:'英語学習',goal:'世界一周',values:'誠実さ',
  hobbies:'カフェ巡り',lookingFor:'一緒に成長できる人',canHelp:'写真撮影',
  goals:['新しい出会い','学び・成長']
});
const post=async(base,path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
test('profile room HTTP flow keeps drafts private and publishes to other room members',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'unity-profile-http-')),path=join(dir,'rooms.sqlite'),app=createApp({database:path});
 try{
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  const created=await (await post(base,'/api/profile/rooms',{name:'Host'})).json();
  assert.match(created.code,/^\d{4}$/);
  const joined=await (await post(base,`/api/profile/rooms/${created.code}/join`,{name:'Guest'})).json();
  const noAuth=await fetch(`${base}/api/profile/rooms/${created.code}?memberId=${created.memberId}`);assert.equal(noAuth.status,401);
  const wrongToken=await fetch(`${base}/api/profile/rooms/${created.code}?memberId=${created.memberId}`,{headers:{Authorization:`Bearer ${'0'.repeat(64)}`}});assert.equal(wrongToken.status,401);
  const guestCannotEnd=await post(base,`/api/profile/rooms/${created.code}/end`,{memberId:joined.memberId,token:joined.token});assert.equal(guestCannotEnd.status,403);assert.equal((await guestCannotEnd.json()).error,'HOST_ONLY');
  const foreignOrigin=await fetch(`${base}/api/profile/rooms/${created.code}/join`,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://evil.example'},body:JSON.stringify({name:'Intruder'})});assert.equal(foreignOrigin.status,403);
  const oversized=await fetch(`${base}/api/profile/rooms`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'A'.repeat(9000)})});assert.equal(oversized.status,413);
  const getState=async(session)=>fetch(`${base}/api/profile/rooms/${session.code}?memberId=${session.memberId}`,{headers:{Authorization:`Bearer ${session.token}`}}).then(r=>r.json());
  assert.equal((await getState(joined)).participants[0].profile,null);
  const save=await fetch(`${base}/api/profile/rooms/${created.code}/profile`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberId:created.memberId,token:created.token,profile:profile('Host')})});
  assert.equal(save.status,200);
  assert.equal(save.headers.get('cache-control'),'no-store');
  const badSave=await fetch(`${base}/api/profile/rooms/${created.code}/profile`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberId:created.memberId,token:'bad',profile:profile('Host')})});assert.equal(badSave.status,401);assert.equal((await badSave.json()).error,'BAD_SESSION');
  assert.equal((await getState(joined)).participants[0].profile,null);
  const publish=await post(base,`/api/profile/rooms/${created.code}/publish`,{memberId:created.memberId,token:created.token});
  assert.equal(publish.status,200);
  assert.equal((await getState(joined)).participants[0].profile.name,'Host');
  const guestSave=await fetch(`${base}/api/profile/rooms/${created.code}/profile`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({memberId:joined.memberId,token:joined.token,profile:profile('Guest')})});assert.equal(guestSave.status,200);
  assert.equal((await getState(created)).participants[1].profile,null,'host cannot see an unpublished guest profile');
  const guestPublish=await post(base,`/api/profile/rooms/${created.code}/publish`,{memberId:joined.memberId,token:joined.token});assert.equal(guestPublish.status,200);
  assert.equal((await getState(created)).participants[1].profile.name,'Guest','host can view the guest sheet after publication');
  const qr=await fetch(`${base}/api/profile/qr?room=${created.code}`);
  assert.equal(qr.status,200);assert.match(qr.headers.get('content-type'),/image\/svg\+xml/);
  const page=await fetch(base+'/profile.html');assert.equal(page.status,200);assert.match(await page.text(),/自己紹介ルーム/);
  const template=await fetch(base+'/profile-template.webp');assert.equal(template.status,200);assert.match(template.headers.get('content-type'),/image\/webp/);const bytes=Buffer.from(await template.arrayBuffer());assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
  const ended=await post(base,`/api/profile/rooms/${created.code}/end`,{memberId:created.memberId,token:created.token});assert.equal(ended.status,200);
  const afterEnd=await fetch(`${base}/api/profile/rooms/${created.code}?memberId=${created.memberId}`,{headers:{Authorization:`Bearer ${created.token}`}});assert.equal(afterEnd.status,404);
 }finally{await app.close();rmSync(dir,{recursive:true,force:true});}
});

test('profile room purpose, join moderation and member removal work over HTTP',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'unity-profile-moderation-')),path=join(dir,'rooms.sqlite'),app=createApp({database:path});
 try{
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.server.address().port}`;
  const createdResponse=await post(base,'/api/profile/rooms',{name:'Host',kind:'event',title:'1月24日 新年会'});
  assert.equal(createdResponse.status,201);
  const created=await createdResponse.json();
  const headers=session=>({'Content-Type':'application/json',Authorization:`Bearer ${session.token}`});
  const guest=await (await post(base,`/api/profile/rooms/${created.code}/join`,{name:'Guest'})).json();
  const state=await fetch(`${base}/api/profile/rooms/${created.code}?memberId=${created.memberId}`,{headers:headers(created)}).then(r=>r.json());
  assert.equal(state.kind,'event');assert.equal(state.title,'1月24日 新年会');
  const close=await post(base,`/api/profile/rooms/${created.code}/close-join`,{memberId:created.memberId,token:created.token});
  assert.equal(close.status,200);
  const late=await post(base,`/api/profile/rooms/${created.code}/join`,{name:'Late'});
  assert.equal(late.status,409);assert.equal((await late.json()).error,'JOIN_CLOSED');
  const remove=await fetch(`${base}/api/profile/rooms/${created.code}/members/${guest.memberId}`,{method:'DELETE',headers:headers(created),body:JSON.stringify({memberId:created.memberId,token:created.token})});
  assert.equal(remove.status,200);
  const guestState=await fetch(`${base}/api/profile/rooms/${created.code}?memberId=${guest.memberId}`,{headers:headers(guest)});
  assert.equal(guestState.status,401);
 }finally{await app.close();rmSync(dir,{recursive:true,force:true});}
});
