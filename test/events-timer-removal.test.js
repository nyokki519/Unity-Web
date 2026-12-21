import test from 'node:test';
import assert from 'node:assert/strict';
import {optionsFor} from '../src/events/catalog.js';
import {fixture} from './events-helper.js';

const untimedGames=['VALUES','WHO','BOUNDARY','QUEST','CAFE','STORY','TIER','HONNE'];

test('every non-Rating event has no answer or guessing timer and remains open after ten minutes',()=>{
  for(const game of untimedGames){
    const options=optionsFor(game,{seconds:30,guessSeconds:30});
    assert.equal(options.seconds,undefined,game+' must not retain an answer timer');
    assert.equal(options.guessSeconds,undefined,game+' must not retain a guessing timer');
    const f=fixture(3,game);
    try{
      f.cmd('event_begin');
      const phase=['QUEST','CAFE'].includes(game)?'CONSULT':'ANSWER';
      assert.equal(f.room.event.phase,phase,game);
      assert.equal(f.room.event.deadlineAt,null,game);
      f.advance(10*60*1000);
      assert.equal(f.room.event.phase,phase,game+' must remain open after ten minutes');
      assert.equal(f.room.event.deadlineAt,null,game);
      f.cmd('event_close');
      assert.equal(f.room.event.phase,'CLOSED',game+' must remain manually closable by the host');
    }finally{f.store.close();}
  }
});

test('Rating alone retains its 45-second answer timer and automatic close',()=>{
  assert.equal(optionsFor('RATING',{}).seconds,45);
  assert.equal(optionsFor('RATING',{seconds:30,guessSeconds:20}).seconds,30);
  assert.equal(optionsFor('RATING',{}).guessSeconds,undefined);
  const f=fixture(2,'RATING');
  try{
    f.cmd('event_begin');
    assert.equal(f.room.event.deadlineAt!==null,true);
    f.advance(44999);
    assert.equal(f.room.event.phase,'ANSWER');
    f.advance(1);
    assert.equal(f.room.event.phase,'CLOSED');
    assert.equal(f.room.event.deadlineAt,null);
  }finally{f.store.close();}
});

test('legacy non-Rating rooms discard stored deadlines and old options before CPU turns',()=>{
  const f=fixture(2,'BOUNDARY');
  try{
    f.cmd('event_begin');
    const cpuId='legacy-cpu';
    f.room.players[cpuId]={id:cpuId,name:'CPU legacy',cpu:true,connected:true,ready:true,left:false};
    f.room.event.participants.push(cpuId);
    f.room.event.deadlineAt=f.engine.now()-1;
    f.room.event.options.seconds=90;
    f.room.event.options.guessSeconds=45;
    f.advance(1);
    assert.equal(f.room.event.phase,'ANSWER');
    assert.equal(f.room.event.deadlineAt,null);
    assert.equal(f.room.event.options.seconds,undefined);
    assert.equal(f.room.event.options.guessSeconds,undefined);
    assert.equal(Object.hasOwn(f.room.event.answers,cpuId),false);
    f.advance(800);
    assert.equal(Object.hasOwn(f.room.event.answers,cpuId),true,'CPU participants must continue submitting in restored legacy rooms');
  }finally{f.store.close();}
});

test('legacy guessing rounds clear old vote deadlines and allow CPU votes',()=>{
  const f=fixture(3,'WHO');
  try{
    f.cmd('event_begin');
    f.cmd('event_answer',{value:'最初の匿名回答'},f.sessions[1]);
    f.cmd('event_answer',{value:'次の匿名回答'},f.sessions[2]);
    f.cmd('event_close');
    f.cmd('event_reveal');
    assert.equal(f.room.event.phase,'GUESS');
    const cpuId='legacy-guess-cpu';
    f.room.players[cpuId]={id:cpuId,name:'CPU legacy',cpu:true,connected:true,ready:true,left:false};
    f.room.event.participants.push(cpuId);
    f.room.event.deadlineAt=f.engine.now()-1;
    f.room.event.options.guessSeconds=45;
    f.advance(1);
    assert.equal(f.room.event.phase,'GUESS');
    assert.equal(f.room.event.deadlineAt,null);
    f.advance(800);
    assert.equal(Object.hasOwn(f.room.event.votes,cpuId),true,'CPU participants must be able to vote in restored legacy guessing rounds');
  }finally{f.store.close();}
});
