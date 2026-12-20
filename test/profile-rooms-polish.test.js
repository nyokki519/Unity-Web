import test from 'node:test';
import assert from 'node:assert/strict';
import { ProfileRooms, ProfileError } from '../src/profile-rooms.js';

const complete = name => ({
  name, work:'会社員', effort:'英語学習', goal:'世界一周',
  values:'誠実さ', hobbies:'カフェ巡り',
  lookingFor:'一緒に成長できる人', canHelp:'写真撮影',
  goals:['新しい出会い','学び・成長']
});

test('event and community rooms keep purpose and title isolated', () => {
  const rooms = new ProfileRooms(':memory:');
  try {
    const event = rooms.create('Host A', {kind:'event', title:'1月24日 新年会'});
    const community = rooms.create('Host B', {kind:'community', title:'通常カフェ会'});
    const eventState = rooms.state(event.code, event.memberId, event.token);
    const communityState = rooms.state(community.code, community.memberId, community.token);
    assert.equal(eventState.kind, 'event');
    assert.equal(eventState.title, '1月24日 新年会');
    assert.equal(communityState.kind, 'community');
    assert.equal(communityState.title, '通常カフェ会');
    assert.notEqual(event.code, community.code);
  } finally { rooms.close(); }
});

test('polling state does not extend room expiry, but a real save does', () => {
  const rooms = new ProfileRooms(':memory:');
  const originalNow = Date.now;
  try {
    let now = 1_800_000_000_000;
    Date.now = () => now;
    const host = rooms.create('Host');
    const initial = rooms.db.prepare('SELECT expires_at FROM profile_rooms WHERE code=?').get(host.code).expires_at;
    now += 60_000;
    rooms.state(host.code, host.memberId, host.token);
    const afterPoll = rooms.db.prepare('SELECT expires_at FROM profile_rooms WHERE code=?').get(host.code).expires_at;
    assert.equal(afterPoll, initial, 'read-only polling must not extend the room');
    rooms.save(host.code, host.memberId, host.token, complete('Host'));
    const afterSave = rooms.db.prepare('SELECT expires_at FROM profile_rooms WHERE code=?').get(host.code).expires_at;
    assert.equal(afterSave, now + 24*60*60*1000, 'a user save counts as activity');
  } finally { Date.now = originalNow; rooms.close(); }
});

test('host can close and reopen joining and remove a guest, but cannot remove self', () => {
  const rooms = new ProfileRooms(':memory:');
  try {
    const host = rooms.create('Host');
    const guest = rooms.join(host.code, 'Guest');
    assert.deepEqual(rooms.setJoinClosed(host.code, host.memberId, host.token, true), {joinClosed:true});
    assert.throws(() => rooms.join(host.code, 'Late guest'), error => error instanceof ProfileError && error.code==='JOIN_CLOSED');
    rooms.setJoinClosed(host.code, host.memberId, host.token, false);
    const late = rooms.join(host.code, 'Late guest');
    assert.throws(() => rooms.removeMember(host.code, guest.memberId, guest.token, host.memberId), error => error instanceof ProfileError && error.code==='HOST_ONLY');
    assert.deepEqual(rooms.removeMember(host.code, host.memberId, host.token, guest.memberId), {removed:true});
    const state = rooms.state(host.code, host.memberId, host.token);
    assert.deepEqual(state.participants.map(person=>person.id), [host.memberId, late.memberId]);
    assert.throws(() => rooms.state(host.code, guest.memberId, guest.token), error => error instanceof ProfileError && error.code==='BAD_SESSION');
  } finally { rooms.close(); }
});

test('a guest can leave but the host must end the room', () => {
  const rooms = new ProfileRooms(':memory:');
  try {
    const host = rooms.create('Host');
    const guest = rooms.join(host.code, 'Guest');
    assert.throws(() => rooms.leave(host.code, host.memberId, host.token), error => error instanceof ProfileError && error.code==='HOST_ONLY');
    assert.deepEqual(rooms.leave(host.code, guest.memberId, guest.token), {left:true});
    assert.deepEqual(rooms.state(host.code, host.memberId, host.token).participants.map(person=>person.id), [host.memberId]);
  } finally { rooms.close(); }
});
