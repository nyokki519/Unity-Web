import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './events-helper.js';
import {eventQuestions} from '../src/events/catalog.js';

test('HONNE MIX is selectable and has a varied, safe question pool',()=>{
 const pool=eventQuestions.filter(q=>q.game==='HONNE');
 assert.equal(pool.length,36);
 assert.deepEqual(new Set(pool.map(q=>q.category)),new Set(['人間関係','恋愛','仕事・お金','人生・将来','自分自身','ちょっと踏み込んだ本音']));
 assert.ok(pool.every(q=>q.prompt&&q.talkPrompt&&Array.isArray(q.followUps)&&q.followUps.length>=1));
});

test('HONNE MIX advances through spoken acknowledgement or pass without storing personal answers',()=>{
 const f=fixture(3,'HONNE');
 try{
  assert.equal(f.room.event.phase,'RULES');
  f.cmd('event_begin');
  assert.equal(f.room.event.phase,'ANSWER');
  const first=f.sessions[1],second=f.sessions[2];
  f.cmd('event_answer',{value:true},first);
  assert.equal(f.room.event.phase,'ANSWER');
  assert.deepEqual(f.room.event.answers[first.playerId],{value:true});
  f.cmd('event_answer',{skip:true},second);
  assert.equal(f.room.event.phase,'ANSWER');
  f.cmd('event_answer',{value:true});
  assert.equal(f.room.event.phase,'CLOSED');
  f.cmd('event_reveal');
  assert.equal(f.room.event.phase,'TALK');
  assert.equal(f.room.event.result,null);
  assert.equal(f.engine.view(f.room,first.playerId).event.question.prompt,f.room.event.question.prompt);
  f.cmd('event_next');
  assert.equal(f.room.event.phase,'RULES');
 }finally{f.store.close();}
});

test('HONNE MIX rejects late answers and allows the host to close early',()=>{
 const f=fixture(2,'HONNE');
 try{
  f.cmd('event_begin');
  f.cmd('event_close');
  assert.equal(f.room.event.phase,'CLOSED');
  assert.throws(()=>f.cmd('event_answer',{value:true},f.sessions[1]),e=>e.code==='NOT_ANSWERING');
  f.cmd('event_reveal');
  assert.equal(f.room.event.phase,'TALK');
 }finally{f.store.close();}
});
