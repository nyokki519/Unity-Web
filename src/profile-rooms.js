import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomInt, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';
import { MAX_PROFILE_ROOM_MEMBERS } from '../public/js/profile-config.js';

const TTL = 24 * 60 * 60 * 1000;
const FIELDS = {
  name: 20, work: 60, effort: 60, goal: 60, values: 180,
  hobbies: 120, lookingFor: 180, canHelp: 180
};
const GOALS = ['新しい出会い','友達・趣味仲間','仕事のつながり','新しい価値観','学び・成長','楽しい時間'];
const clean = (value, max, allowEmpty = false) => {
  if (typeof value !== 'string') throw new ProfileError('BAD_PROFILE');
  const text = value.replace(/[\r\n\t]+/g, ' ').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if ((!text && !allowEmpty) || [...text].length > max) throw new ProfileError('BAD_PROFILE');
  return text;
};
const digest = token => createHash('sha256').update(token).digest();
const same = (token, storedHash) => timingSafeEqual(digest(token), Buffer.from(storedHash,'hex'));

export class ProfileError extends Error {
  constructor(code) { super(code); this.code=code; }
}
export class ProfileRooms {
  constructor(path) {
    if (path !== ':memory:') mkdirSync(dirname(path), {recursive:true, mode:0o700});
    this.db = new DatabaseSync(path);
    if (path !== ':memory:') chmodSync(path,0o600);
    this.db.exec(`
      PRAGMA foreign_keys=ON;\n      PRAGMA journal_mode=WAL;
      PRAGMA secure_delete=ON;
      CREATE TABLE IF NOT EXISTS profile_rooms(
        code TEXT PRIMARY KEY, host_id TEXT NOT NULL, created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
        kind TEXT NOT NULL DEFAULT 'community', title TEXT NOT NULL DEFAULT 'Unity交流会',
        join_closed INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS profile_members(
        id TEXT PRIMARY KEY, room_code TEXT NOT NULL REFERENCES profile_rooms(code) ON DELETE CASCADE,
        name TEXT NOT NULL, token_hash TEXT NOT NULL, profile_json TEXT NOT NULL,
        published_at INTEGER, joined_at INTEGER NOT NULL,
        UNIQUE(room_code,name)
      );
      CREATE INDEX IF NOT EXISTS profile_members_room ON profile_members(room_code,joined_at);
      CREATE INDEX IF NOT EXISTS profile_rooms_expiry ON profile_rooms(expires_at);
    `);
    const columns=new Set(this.db.prepare('PRAGMA table_info(profile_rooms)').all().map(x=>x.name));
    if(!columns.has('kind'))this.db.exec("ALTER TABLE profile_rooms ADD COLUMN kind TEXT NOT NULL DEFAULT 'community'");
    if(!columns.has('title'))this.db.exec("ALTER TABLE profile_rooms ADD COLUMN title TEXT NOT NULL DEFAULT 'Unity交流会'");
    if(!columns.has('join_closed'))this.db.exec('ALTER TABLE profile_rooms ADD COLUMN join_closed INTEGER NOT NULL DEFAULT 0');
  }
  cleanup(now=Date.now()) {
    this.db.exec('PRAGMA foreign_keys=ON');
    const q=this.db.prepare('DELETE FROM profile_rooms WHERE expires_at <= ?');
    const result=q.run(now);
    if (result.changes) this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  }
  create(name, options={}) {
    this.cleanup();
    const memberName=clean(name,20),kind=options?.kind==='event'?'event':'community';
    const title=clean(typeof options?.title==='string'&&options.title.trim()?options.title:(kind==='event'?'イベント交流会':'Unity交流会'),60);
    const now=Date.now(),id=randomUUID(),token=randomBytes(32).toString('hex');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      let code;
      for(let i=0;i<100;i++){const candidate=String(randomInt(1000,10000));if(!this.db.prepare('SELECT 1 FROM profile_rooms WHERE code=?').get(candidate)){code=candidate;break;}}
      if(!code) throw new ProfileError('SERVER_FULL');
      this.db.prepare('INSERT INTO profile_rooms(code,host_id,created_at,updated_at,expires_at,kind,title,join_closed) VALUES(?,?,?,?,?,?,?,0)').run(code,id,now,now,now+TTL,kind,title);
      this.db.prepare('INSERT INTO profile_members(id,room_code,name,token_hash,profile_json,published_at,joined_at) VALUES(?,?,?,?,?,?,?)').run(id,code,memberName,digest(token).toString('hex'),JSON.stringify({name:memberName,goals:[]}),null,now);
      this.db.exec('COMMIT');
      return {code,memberId:id,token,host:true,kind,title,expiresAt:now+TTL};
    } catch(e) { this.db.exec('ROLLBACK'); throw e; }
  }
  join(code,name) {
    this.cleanup();
    if(!/^\d{4}$/.test(String(code))) throw new ProfileError('ROOM_NOT_FOUND');
    const base=clean(name,20),now=Date.now(),id=randomUUID(),token=randomBytes(32).toString('hex');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const room=this.db.prepare('SELECT * FROM profile_rooms WHERE code=? AND expires_at>?').get(String(code),now);
      if(!room) throw new ProfileError('ROOM_NOT_FOUND');
      if(room.join_closed) throw new ProfileError('JOIN_CLOSED');
      const count=this.db.prepare('SELECT COUNT(*) AS n FROM profile_members WHERE room_code=?').get(String(code)).n;
      if(count>=MAX_PROFILE_ROOM_MEMBERS) throw new ProfileError('ROOM_FULL');
      const names=new Set(this.db.prepare('SELECT name FROM profile_members WHERE room_code=?').all(String(code)).map(x=>x.name));
      let final=base,n=2;while(names.has(final)){const suffix=` · ${n++}`;final=[...base].slice(0,20-[...suffix].length).join('').trimEnd()+suffix;}
      this.db.prepare('INSERT INTO profile_members(id,room_code,name,token_hash,profile_json,published_at,joined_at) VALUES(?,?,?,?,?,?,?)').run(id,String(code),final,digest(token).toString('hex'),JSON.stringify({name:final,goals:[]}),null,now);
      this.touch(String(code),now);
      this.db.exec('COMMIT');
      return {code:String(code),memberId:id,token,host:false,kind:room.kind,title:room.title,expiresAt:now+TTL};
    } catch(e) { this.db.exec('ROLLBACK'); throw e; }
  }
  authenticate(code,memberId,token) {
    const room=this.db.prepare('SELECT * FROM profile_rooms WHERE code=? AND expires_at>?').get(String(code),Date.now());
    if(!room) throw new ProfileError('ROOM_NOT_FOUND');
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)) throw new ProfileError('BAD_SESSION');
    const member=this.db.prepare('SELECT * FROM profile_members WHERE id=? AND room_code=?').get(String(memberId),String(code));
    if(!member||!same(token,member.token_hash)) throw new ProfileError('BAD_SESSION');
    return {room,member};
  }
  touch(code,now=Date.now()){this.db.prepare('UPDATE profile_rooms SET updated_at=?,expires_at=? WHERE code=?').run(now,now+TTL,code);}
  save(code,memberId,token,input) {
    const {member}=this.authenticate(code,memberId,token);
    if(!input||typeof input!=='object'||Array.isArray(input)) throw new ProfileError('BAD_PROFILE');
    const profile={};
    for(const [key,max] of Object.entries(FIELDS)) profile[key]=key==='name'?member.name:clean(input[key]??'',max,true);
    if(!Array.isArray(input.goals)||input.goals.length>GOALS.length||input.goals.some(x=>!GOALS.includes(x))||new Set(input.goals).size!==input.goals.length) throw new ProfileError('BAD_PROFILE');
    profile.goals=input.goals;
    const serialized=JSON.stringify(profile);if(serialized!==member.profile_json)this.db.prepare('UPDATE profile_members SET profile_json=?,published_at=NULL WHERE id=? AND room_code=?').run(serialized,memberId,code);
    this.touch(code);
    return {saved:true};
  }
  publish(code,memberId,token) {
    const {member}=this.authenticate(code,memberId,token);
    const stored=JSON.parse(member.profile_json),profile={};
    for(const [key,max] of Object.entries(FIELDS)) profile[key]=key==='name'?clean(stored[key],max):clean(stored[key]??'',max,true);
    if(!Array.isArray(stored.goals)||stored.goals.length>GOALS.length||stored.goals.some(x=>!GOALS.includes(x))||new Set(stored.goals).size!==stored.goals.length) throw new ProfileError('BAD_PROFILE');
    profile.goals=stored.goals;
    this.db.prepare('UPDATE profile_members SET profile_json=?,published_at=? WHERE id=? AND room_code=?').run(JSON.stringify(profile),Date.now(),memberId,code);
    this.touch(code);
    return {published:true};
  }
  state(code,memberId,token) {
    const {room,member}=this.authenticate(code,memberId,token);
    const members=this.db.prepare('SELECT id,name,profile_json,published_at,joined_at FROM profile_members WHERE room_code=? ORDER BY joined_at,id').all(code);
    return {
      code,kind:room.kind,title:room.title,joinClosed:!!room.join_closed,expiresAt:room.expires_at,
      host:room.host_id===memberId,selfId:memberId,
      participants:members.map(m=>({
        id:m.id,name:m.name,host:m.id===room.host_id,
        published:!!m.published_at,
        profile:m.published_at?JSON.parse(m.profile_json):m.id===memberId?JSON.parse(m.profile_json):null
      }))
    };
  }
  exportPublished(code,memberId,token) {
    const {room,member}=this.authenticate(code,memberId,token);
    if(room.host_id!==memberId) throw new ProfileError('HOST_ONLY');
    const members=this.db.prepare('SELECT id,name,profile_json,published_at,joined_at FROM profile_members WHERE room_code=? AND published_at IS NOT NULL ORDER BY joined_at,id').all(code);
    this.touch(code);
    return {code:room.code,title:room.title,participants:members.map(m=>({id:m.id,name:m.name,published:true,profile:JSON.parse(m.profile_json)}))};
  }
  setJoinClosed(code,memberId,token,closed=true) {
    const {room}=this.authenticate(code,memberId,token);
    if(room.host_id!==memberId) throw new ProfileError('HOST_ONLY');
    this.db.prepare('UPDATE profile_rooms SET join_closed=? WHERE code=?').run(closed?1:0,code);
    this.touch(code);
    return {joinClosed:!!closed};
  }
  leave(code,memberId,token) {
    const {room}=this.authenticate(code,memberId,token);
    if(room.host_id===memberId) throw new ProfileError('HOST_ONLY');
    this.db.prepare('DELETE FROM profile_members WHERE id=? AND room_code=?').run(memberId,code);
    this.touch(code);
    return {left:true};
  }
  removeMember(code,memberId,token,targetId) {
    const {room}=this.authenticate(code,memberId,token);
    if(room.host_id!==memberId) throw new ProfileError('HOST_ONLY');
    if(typeof targetId!=='string'||!targetId||targetId===room.host_id) throw new ProfileError('BAD_MEMBER');
    const result=this.db.prepare('DELETE FROM profile_members WHERE id=? AND room_code=?').run(targetId,code);
    if(!result.changes) throw new ProfileError('BAD_MEMBER');
    this.touch(code);
    return {removed:true};
  }
  end(code,memberId,token) {
    const {room}=this.authenticate(code,memberId,token);
    if(room.host_id!==memberId) throw new ProfileError('HOST_ONLY');
    this.db.prepare('DELETE FROM profile_rooms WHERE code=?').run(code);
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    return {ended:true};
  }
  close(){this.db.close();}
}
