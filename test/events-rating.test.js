import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './events-helper.js';
import {validateEventQuestion,optionsFor} from '../src/events/catalog.js';
import {eventQuestions} from '../src/events/catalog.js';
import {GameEngine} from '../src/engine.js';
import {RoomStore} from '../src/store.js';

const historicalQuestions=eventQuestions.filter(q=>q.game==='RATING');

function assertHidden(question){
 for(const key of ['correct','explanation','talkPrompt','source','provenance'])assert.equal(question[key],undefined,key);
 const curated=historicalQuestions.find(row=>row.id===question.id);
 for(const [side,choice] of Object.entries(question.choices)){
  assert.equal(choice.label,`選択肢 ${side}`);
  assert.equal(choice.alt,curated?.choices[side].alt??`選択肢 ${side}の画像。細部を観察してください。`);
  assert.equal(choice.work,undefined);
  assert.equal(choice.provenance,undefined);
 }
}

test('RATING question schema and room options validate original A/B assets and bounded rounds',()=>{
 const q=eventQuestions.find(row=>row.game==='RATING');assert.ok(q);
 assert.equal(validateEventQuestion(q).correct,q.correct);assert.equal(optionsFor('RATING',{}).roundLimit,3);
 assert.throws(()=>optionsFor('RATING',{roundLimit:13}),/BAD_SETTINGS/);
 assert.throws(()=>optionsFor('RATING',{category:'不明'}),/BAD_SETTINGS/);
 assert.throws(()=>validateEventQuestion({...q,correct:'C'}),/BAD_SETTINGS/);
 const unsafe={...q,choices:{...q.choices,A:{...q.choices.A,asset:'https://example.test/fake.svg'}}};assert.throws(()=>validateEventQuestion(unsafe),/BAD_SETTINGS/);
});

test('RATING keeps answer key private through CLOSED and synchronized REVEAL, then scores and ranks at TALK',()=>{
 const f=fixture(3,'RATING');try{
  let view=f.engine.view(f.room,f.host.playerId).event;assert.ok(view.questions.length);assert.ok(view.questions.every(row=>row.correct===undefined&&row.explanation===undefined&&row.source===undefined),'host question picker must not disclose answer keys');
  f.cmd('event_begin');view=f.engine.view(f.room,f.host.playerId).event;const q=f.room.event.question;
  assert.equal(view.phase,'ANSWER');assertHidden(view.question);
  const verified=eventQuestions.find(row=>row.game==='RATING'&&row.source.kind==='verified-comparison');if(verified){f.room.event.question=verified;const verifiedView=f.engine.view(f.room,f.host.playerId).event.question;assert.equal(verifiedView.practiceNotice,undefined);assert.equal(verifiedView.source,undefined);f.room.event.question=q;}
  const choices=['A','B','A'];for(let i=0;i<3;i++)f.cmd('event_answer',{value:{choice:choices[i]}},f.sessions[i]);
  assert.equal(f.room.event.phase,'CLOSED');view=f.engine.view(f.room,f.host.playerId).event;
  assert.deepEqual(view.distribution,{A:2,B:1});assert.deepEqual(view.waitingRooms.A,['司会','参加者2']);assert.equal(view.question.correct,undefined);
  f.cmd('event_reveal');view=f.engine.view(f.room,f.sessions[1].playerId).event;
  assert.equal(view.phase,'REVEAL');assert.equal(view.revealStartedAt,view.serverTime);assert.equal(view.revealAt-view.revealStartedAt,6500);assert.equal(view.result,null);assertHidden(view.question);
  f.advance(6499);assert.equal(f.room.event.phase,'REVEAL');f.advance(1);assert.equal(f.room.event.phase,'TALK');
  view=f.engine.view(f.room,f.sessions[1].playerId).event;assert.equal(view.question.correct,q.correct);assert.equal(view.result.correctChoice,q.correct);assert.ok(view.result.explanation);for(const[key,choice]of Object.entries(view.question.choices)){assert.equal(choice.label,q.choices[key].label);assert.equal(choice.alt,q.choices[key].alt);}
  assert.equal(view.result.standings.length,3);const wrong=f.sessions.find((session,index)=>choices[index]!==q.correct);assert.ok(f.room.event.ratingStandings[wrong.playerId].rankIndex>=1);
 }finally{f.store.close();}
});

test('RATING rejects duplicate/invalid picks, does not penalize unanswered players, and caps rooms at ten',()=>{
 const f=fixture(2,'RATING');try{
  f.cmd('event_begin');assert.throws(()=>f.cmd('event_answer',{value:{choice:'C'}},f.sessions[0]),e=>e.code==='INVALID_ANSWER');
  f.cmd('event_answer',{value:{choice:'A'}},f.sessions[0]);assert.throws(()=>f.cmd('event_answer',{value:{choice:'B'}},f.sessions[0]),e=>e.code==='ALREADY_ANSWERED');
  f.cmd('event_close');f.cmd('event_reveal');f.advance(6500);assert.equal(f.room.event.ratingStandings[f.sessions[1].playerId].total,0);assert.equal(f.room.event.ratingStandings[f.sessions[1].playerId].rankIndex,0);
  for(let index=2;index<10;index++)f.engine.join(f.host.code,`参加者${index}`);assert.throws(()=>f.engine.join(f.host.code,'11人目'),e=>e.code==='ROOM_FULL');
 }finally{f.store.close();}
});

test('RATING automatic selection varies all three categories and starts with accessible questions',()=>{
 const f=fixture(2,'RATING');try{
  f.cmd('event_config',{options:{roundLimit:3}});
  const seen=new Set();
  for(const difficulty of ['気軽','ひと工夫','じっくり']){
   f.cmd('event_begin');
   const q=f.room.event.question;
   assert.equal(q.difficulty,difficulty);
   assert.ok(!seen.has(q.category));
   seen.add(q.category);
   f.cmd('event_close');f.cmd('event_reveal');f.advance(6500);f.cmd('event_next');
  }
  assert.equal(f.room.event.phase,'FINAL');
  assert.equal(seen.size,3);
 }finally{f.store.close();}
});

test('RATING keeps official work records private even on a forced end during suspense',()=>{
 const f=fixture(2,'RATING');try{
  const view=(who=f.host)=>f.engine.view(f.room,who.playerId).event;
  assert.ok(view().questions.length);
  assert.equal(view(f.sessions[1]).questions,null);
  for(const preview of view().questions){
   for(const key of ['choices','correct','source','explanation','talkPrompt'])assert.equal(preview[key],undefined,key);
  }
  f.cmd('event_begin',{questionId:historicalQuestions[0].id});
  assertHidden(view().question);
  f.cmd('event_close');
  assertHidden(view().question);
  f.cmd('event_reveal');
  assertHidden(view().question);
  f.cmd('event_end');
  assert.equal(view().phase,'FINAL');
  assert.equal(view().result,null);
  assertHidden(view().question);
 }finally{f.store.close();}
});

test('RATING round settings cannot be reduced below the next round',()=>{
 const f=fixture(2,'RATING');try{
  f.cmd('event_begin');
  f.cmd('event_close');f.cmd('event_reveal');f.advance(6500);
  f.cmd('event_next');
  assert.throws(()=>f.cmd('event_config',{options:{roundLimit:1}}),error=>error.code==='BAD_SETTINGS');
  assert.equal(f.room.event.options.roundLimit,2);
  f.cmd('event_config',{options:{roundLimit:2,seconds:30}});
  f.cmd('event_begin');
  assert.equal(f.room.event.roundIndex,1);
  assert.equal(f.room.event.phase,'ANSWER');
 }finally{f.store.close();}
});

test('RATING early finish retains published standings without scoring the open question',()=>{
 const f=fixture(2,'RATING');try{
  f.room.event.history.push({gameId:'BOUNDARY',questionId:'earlier-event'});
  const [first,second]=historicalQuestions;
  f.cmd('event_begin',{questionId:first.id});
  f.cmd('event_answer',{value:{choice:first.correct}});
  f.cmd('event_close');f.cmd('event_reveal');f.advance(6500);
  const justPublished=f.engine.view(f.room,f.host.playerId).event;
  assert.equal(justPublished.completed,1);
  assert.equal(justPublished.exhibits,undefined);
  f.cmd('event_next');
  f.engine.disconnect(f.host.code,f.sessions[1].playerId);
  const late=f.engine.join(f.host.code,'途中参加');
  f.engine.connect(late.code,late.playerId);
  f.cmd('ready',{ready:true},late);
  f.cmd('event_begin',{questionId:second.id});
  f.cmd('event_answer',{value:{choice:second.correct}},late);
  f.cmd('event_end');
  const finished=f.engine.view(f.room,f.host.playerId).event;
  assert.equal(finished.phase,'FINAL');
  assert.equal(finished.completed,1);
  assert.equal(finished.result,null);
  assert.deepEqual(finished.previousStandings,justPublished.result.standings);
  assert.deepEqual(finished.exhibits.map(item=>item.id),[first.id]);
  assert.equal(finished.exhibits[0].choices.B.work.recordUrl,first.choices.B.work.recordUrl);
  assert.equal(finished.exhibits[0].correct,first.correct);
  assertHidden(finished.question);
 }finally{f.store.close();}
});

test('RATING keeps published scores when players miss a round and reconnect',()=>{
 const f=fixture(3,'RATING');try{
  const absent=f.sessions[1], view=()=>f.engine.view(f.room,f.host.playerId).event;
  f.cmd('event_config',{options:{roundLimit:3}});
  for(const [index,question] of historicalQuestions.slice(0,3).entries()){
   if(index===1)f.engine.disconnect(absent.code,absent.playerId);
   if(index===2)f.engine.connect(absent.code,absent.playerId);
   f.cmd('event_begin',{questionId:question.id});
   if(index!==1)f.cmd('event_answer',{value:{choice:question.correct}},absent);
   f.cmd('event_close');f.cmd('event_reveal');f.advance(6500);
   const standing=view().result.standings.find(row=>row.playerId===absent.playerId);
   assert.equal(standing.correct,index===2?2:1);
   assert.equal(standing.total,standing.correct);
   f.cmd('event_next');
  }
  assert.equal(view().phase,'FINAL');
 }finally{f.store.close();}
});

test('RATING rooms saved with the former art category can restart with historical works',()=>{
 const f=fixture(2,'RATING');try{
  f.room.settings.eventOptions.category='芸術格付け';
  f.room.settings.eventOptions.difficulty='ひと工夫';
  f.room.event.options.category='芸術格付け';
  f.store.save(f.room);
  const engine=new GameEngine(f.store),code=f.host.code;
  const room=engine.authenticate(code,f.host.token).room;
  const cmd=(session,action,extra={})=>engine.command(code,session.playerId,{action,roundId:room.event?.roundId,revision:room.event?.revision,...extra});
  for(const session of f.sessions)engine.connect(code,session.playerId);
  cmd(f.host,'event_end');
  cmd(f.host,'again');
  for(const session of f.sessions)cmd(session,'ready',{ready:true});
  cmd(f.host,'start');
  cmd(f.host,'event_begin');
  assert.equal(room.event.options.category,'すべて');
  assert.equal(room.event.question.difficulty,'ひと工夫');
  assert.ok(historicalQuestions.some(question=>question.id===room.event.question.id));
 }finally{f.store.close();}
});

test('RATING answer keys do not enter another game’s question editor, including in restored rooms',()=>{
 const f=fixture(2,'BOUNDARY');try{
  assert.ok(!f.room.event.questions.some(q=>q.game==='RATING'));
  f.room.event.questions.push(...historicalQuestions);
  let view=f.engine.view(f.room,f.host.playerId).event;
  assert.ok(view.questions.length);
  assert.ok(!view.questions.some(q=>q.game==='RATING'));
  f.cmd('event_switch',{gameId:'RATING'});
  view=f.engine.view(f.room,f.host.playerId).event;
  assert.equal(view.questions.length,historicalQuestions.length);
  assert.ok(view.questions.every(q=>q.correct===undefined));
 }finally{f.store.close();}
});

test('RATING loads the editable pool only after first switching to another event',()=>{
 const f=fixture(2,'RATING');try{
  assert.deepEqual(f.room.event.questions,[]);
  f.cmd('event_switch',{gameId:'BOUNDARY'});
  const sample=f.room.event.questions.find(q=>q.game==='BOUNDARY');
  assert.ok(sample);
  const edited={...sample,prompt:'変更したお題'};
  f.cmd('event_question',{question:edited});
  f.cmd('event_switch',{gameId:'RATING'});
  f.cmd('event_switch',{gameId:'BOUNDARY'});
  const view=f.engine.view(f.room,f.host.playerId).event;
  assert.equal(view.questions.find(q=>q.id===edited.id).prompt,edited.prompt);
  assert.ok(!view.questions.some(q=>q.game==='RATING'));
 }finally{f.store.close();}
});

test('an existing event uses the Rating seat limit only while the room plays Rating',()=>{
 const f=fixture(10,'BOUNDARY');try{
  f.cmd('event_switch',{gameId:'RATING'});
  assert.throws(()=>f.engine.join(f.host.code,'11人目'),e=>e.code==='ROOM_FULL');
  f.cmd('event_switch',{gameId:'BOUNDARY'});
  assert.ok(f.engine.join(f.host.code,'11人目'));
  assert.throws(()=>f.cmd('event_switch',{gameId:'RATING'}),e=>e.code==='ROOM_FULL');
  assert.equal(f.room.event.gameId,'BOUNDARY');
 }finally{f.store.close();}
});

test('RATING rooms use the current catalogue even after restoring old options and problem data',()=>{
 const f=fixture(2,'RATING');try{
  f.room.event.questions=[{id:'old-generated',game:'RATING',prompt:'古い問題'}];
  f.room.event.options.category='写実比較';
  let view=f.engine.view(f.room,f.host.playerId).event;
  assert.equal(view.options.category,'すべて');
  assert.equal(view.questions.length,historicalQuestions.length);
  assert.throws(()=>f.cmd('event_question',{question:historicalQuestions[0]}),e=>e.code==='BAD_PHASE');
  assert.throws(()=>f.cmd('event_begin',{questionId:'old-generated'}),e=>e.code==='BAD_SETTINGS');
  f.cmd('event_begin',{questionId:historicalQuestions[0].id});
  view=f.engine.view(f.room,f.host.playerId).event;
  assert.equal(view.question.id,historicalQuestions[0].id);
  assert.equal(view.remainingQuestions,historicalQuestions.length-1);
 }finally{f.store.close();}
});

test('RATING practice owns a single-player room and shares the official answer reveal',()=>{
 let now=40_000;
 const store=new RoomStore(':memory:');
 const engine=new GameEngine(store,{now:()=>now});
 try{
  const host=engine.create('ひとり',{eventGame:'RATING',eventOptions:{practice:true,roundLimit:1}});
  const room=engine.get(host.code);
  const cmd=(action,payload={})=>engine.command(host.code,host.playerId,{action,roundId:room.event?.roundId,revision:room.event?.revision,...payload});
  const view=()=>engine.view(room,host.playerId).event;
  assert.throws(()=>engine.join(host.code,'別の人'),e=>e.code==='ROOM_FULL');
  engine.connect(host.code,host.playerId);
  cmd('start');
  assert.equal(view().options.practice,true);
  assert.deepEqual(room.event.questions,[]);
  assert.equal(view().questions.length,historicalQuestions.length);
  assert.throws(()=>cmd('event_switch',{gameId:'BOUNDARY'}),e=>e.code==='BAD_PHASE');
  const question=historicalQuestions[0];
  cmd('event_begin',{questionId:question.id});
  assert.equal(view().participantCount,1);
  cmd('event_answer',{value:{choice:question.correct}});
  assert.equal(view().phase,'CLOSED');
  cmd('event_reveal');
  assert.equal(view().revealAt-view().revealStartedAt,1000);
  now+=1000;
  engine.tick();
  assert.equal(view().phase,'TALK');
  assert.equal(view().result.correctChoice,question.correct);
  assert.deepEqual(view().question.choices.A.work,question.choices.A.work);
  cmd('event_next');
  assert.equal(view().phase,'FINAL');
  assert.equal(view().completed,1);
  cmd('again');
  assert.equal(room.phase,'LOBBY');
  cmd('start');
  assert.equal(view().phase,'RULES');
  assert.equal(view().completed,0);
 }finally{store.close();}
});
