import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {ProfileRooms,ProfileError} from '../src/profile-rooms.js';

const profile = name => ({
  name,work:'会社員',effort:'英語学習',goal:'世界一周',values:'誠実さ',
  hobbies:'カフェ巡り',lookingFor:'一緒に成長できる人',canHelp:'写真撮影',
  goals:['新しい出会い','学び・成長']
});

test('profile rooms isolate unpublished drafts, publish only owner content, and restore from SQLite',()=>{
 const dir=mkdtempSync(join(tmpdir(),'unity-profile-')),path=join(dir,'profile.sqlite');
 let service=new ProfileRooms(path);
 try{
  const host=service.create('Host'),guest=service.join(host.code,'Guest');
  assert.equal(service.state(host.code,host.memberId,host.token).participants.length,2);
  assert.equal(service.state(host.code,host.memberId,host.token).participants[1].profile,null);
  service.save(host.code,host.memberId,host.token,profile('Host'));
  assert.equal(service.state(host.code,host.memberId,host.token).participants[0].published,false);
  assert.equal(service.state(host.code,guest.memberId,guest.token).participants[0].profile,null);
  service.publish(host.code,host.memberId,host.token);
  service.save(host.code,host.memberId,host.token,profile('Host'));
  assert.equal(service.state(host.code,guest.memberId,guest.token).participants[0].published,true);
  const guestView=service.state(host.code,guest.memberId,guest.token);
  assert.equal(guestView.participants[0].profile.name,'Host');
  assert.equal(guestView.participants[0].published,true);
  assert.throws(()=>service.state(host.code,guest.memberId,'0'.repeat(64)),/BAD_SESSION/);
  assert.throws(()=>service.end(host.code,guest.memberId,guest.token),/HOST_ONLY/);
  assert.throws(()=>service.save(host.code,host.memberId,guest.token,profile('Host')),/BAD_SESSION/);
  const changed=profile('Host');changed.goal='別の夢';service.save(host.code,host.memberId,host.token,changed);
  assert.equal(service.state(host.code,guest.memberId,guest.token).participants[0].profile,null);
  service.close();service=new ProfileRooms(path);
  assert.equal(service.state(host.code,host.memberId,host.token).participants[0].published,false);
  service.end(host.code,host.memberId,host.token);
  assert.throws(()=>service.state(host.code,host.memberId,host.token),/ROOM_NOT_FOUND/);
 }finally{service.close();rmSync(dir,{recursive:true,force:true});}
});

test('profile validation, duplicate names, capacity, and expiry are enforced',()=>{
 const service=new ProfileRooms(':memory:');
 try{
  const longName='あ'.repeat(20);const host=service.create(longName),guest=service.join(host.code,longName);
  assert.notEqual(host.memberId,guest.memberId);
  assert.ok([...service.state(host.code,host.memberId,host.token).participants[1].name].length<=20,'duplicate-name suffix must respect the 20-character limit');
  for(let i=0;i<28;i++)service.join(host.code,'Member '+i);
  assert.equal(service.state(host.code,host.memberId,host.token).participants.length,30,'a profile room must accept exactly 30 members including its host');
  assert.throws(()=>service.join(host.code,'31人目'),/ROOM_FULL/);
  assert.deepEqual(service.save(host.code,host.memberId,host.token,{...profile('x'),goals:[]}),{saved:true},'an empty goals selection is valid');
  assert.throws(()=>service.save(host.code,host.memberId,host.token,{...profile('x'),work:'あ'.repeat(61)}),/BAD_PROFILE/,'server enforces Unicode code-point limits');
  assert.throws(()=>service.join('0000','Guest'),/ROOM_NOT_FOUND/);
  assert.throws(()=>service.save(host.code,host.memberId,'bad',profile('x')),/BAD_SESSION/);
  service.db.prepare('UPDATE profile_rooms SET expires_at=? WHERE code=?').run(Date.now()-1,host.code);
  assert.throws(()=>service.state(host.code,host.memberId,host.token),/ROOM_NOT_FOUND/);
  service.create('期限切れデータを掃除');
  assert.equal(service.db.prepare('SELECT 1 FROM profile_rooms WHERE code=?').get(host.code),undefined,'expired rooms are physically cleaned on the next room creation');
 }finally{service.close();}
});


test('optional profile answers and goals can be empty while nickname remains required',()=>{
 const service=new ProfileRooms(':memory:');
 try{
  const host=service.create('Host'),guest=service.join(host.code,'Guest');
  const empty={name:'Host',work:'',effort:'',goal:'',values:'',hobbies:'',lookingFor:'',canHelp:'',goals:[]};
  assert.deepEqual(service.save(host.code,host.memberId,host.token,empty),{saved:true});
  const own=service.state(host.code,host.memberId,host.token).participants.find(x=>x.id===host.memberId);
  assert.equal(own.published,false);
  assert.equal(own.profile.name,'Host');
  assert.equal(own.profile.work,'');
  assert.deepEqual(own.profile.goals,[]);
  assert.equal(service.state(host.code,guest.memberId,guest.token).participants.find(x=>x.id===host.memberId).profile,null);
  assert.deepEqual(service.publish(host.code,host.memberId,host.token),{published:true});
  const visible=service.state(host.code,guest.memberId,guest.token).participants.find(x=>x.id===host.memberId);
  assert.equal(visible.published,true);
  assert.equal(visible.profile.work,'');
  assert.deepEqual(visible.profile.goals,[]);
  const partial={...empty,values:'大切にしていること'};
  service.save(host.code,host.memberId,host.token,partial);
  const afterEdit=service.state(host.code,guest.memberId,guest.token).participants.find(x=>x.id===host.memberId);
  assert.equal(afterEdit.published,false,'editing after publication must return the sheet to private state');
  assert.throws(()=>service.save(host.code,host.memberId,host.token,{...empty,work:'あ'.repeat(61)}),/BAD_PROFILE/);
  assert.throws(()=>service.save(host.code,host.memberId,host.token,{...empty,goals:['不正な選択肢']}),/BAD_PROFILE/);
 }finally{service.close();}
});


test('a new member can publish immediately without entering any optional answer',()=>{
 const service=new ProfileRooms(':memory:');
 try{
  const host=service.create('Host');
  assert.deepEqual(service.publish(host.code,host.memberId,host.token),{published:true});
  const own=service.state(host.code,host.memberId,host.token).participants[0];
  assert.equal(own.published,true);
  assert.equal(own.profile.name,'Host');
  assert.equal(own.profile.work,'','publishing a new profile normalizes every omitted answer to an empty string');
  assert.equal(own.profile.canHelp,'');
  assert.deepEqual(own.profile.goals,[]);
 }finally{service.close();}
});
