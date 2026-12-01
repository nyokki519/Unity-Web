import test from 'node:test';
import assert from 'node:assert/strict';
import {renderApp} from '../public/mahjong/src/app.js';
import {resultTier} from '../public/mahjong/src/table-view.js';

const players=[
  {name:'自分',points:25000,hand:[1],discards:[],melds:[]},
  {name:'モカ',points:25000,handCount:13,discards:[],melds:[]},
  {name:'すみれ',points:25000,handCount:13,discards:[],melds:[]},
  {name:'ほうま',points:25000,handCount:13,discards:[],melds:[]}
];

test('online turn status names the opponent whose discard is active',()=>{
  const markup=renderApp({screen:'table',characterId:'moka',view:{phase:'DISCARD',selfSeat:0,activeSeat:2,players,legalActions:[]}});
  assert.match(markup,/<strong role="status" aria-live="polite">すみれの番<\/strong>/);
});

test('riichi discard action uses its Japanese action label',()=>{
  const markup=renderApp({screen:'table',characterId:'moka',selectedTile:'1',view:{phase:'DISCARD',selfSeat:0,activeSeat:0,players,legalActions:[{type:'discard',tile:1},{type:'riichi_discard',tile:1}]}});
  const actionButton=markup.match(/<button data-legal="1">([^<]+)<\/button>/)?.[1];
  assert.match(actionButton||'',/^リーチして切る$/);
  assert.doesNotMatch(actionButton||'',/riichi_discard/);
});

test('riichi choices are shown only for the selected discard instead of flooding the action tray',()=>{
  const legalActions=[{type:'discard',tile:1},...Array.from({length:13},(_,i)=>({type:'riichi_discard',tile:i}))];
  const unselected=renderApp({screen:'table',characterId:'moka',view:{phase:'DISCARD',selfSeat:0,activeSeat:0,players,legalActions}});
  assert.equal((unselected.match(/リーチして切る/g)||[]).length,0);
  assert.doesNotMatch(unselected,/riichi_discard/);
  const selected=renderApp({screen:'table',characterId:'moka',selectedTile:'1',view:{phase:'DISCARD',selfSeat:0,activeSeat:0,players,legalActions}});
  assert.equal((selected.match(/リーチして切る/g)||[]).length,1);
});

test('reaction status names only the actions currently available to the player',()=>{
  const markup=renderApp({screen:'table',characterId:'moka',view:{phase:'REACTION',selfSeat:0,players,legalActions:[{type:'pass'},{type:'chi',tiles:[0,1]}]}});
  assert.match(markup,/<strong role="status" aria-live="polite">チーできます<\/strong>/);
  assert.match(markup,/<div class="reaction-actions" aria-label="捨て牌への応答">[\s\S]*data-legal="1"/);
  assert.doesNotMatch(markup,/<div class="actions" aria-label="対局の操作">/);
});

test('duplicate tiles keep their own selection and only the drawn copy is separated',()=>{
  const own={...players[0],hand:[1,7,1]};
  const view={phase:'DISCARD',selfSeat:0,activeSeat:0,drawnTile:1,players:[own,...players.slice(1)],legalActions:[{type:'discard',tile:1},{type:'discard',tile:7}]};
  const markup=renderApp({screen:'table',characterId:'moka',selectedTile:'1',selectedIndex:2,view});
  assert.equal((markup.match(/aria-pressed="true"/g)||[]).length,1);
  assert.match(markup,/class="tile drawn selected" data-tile="1" data-tile-index="2" aria-pressed="true"/);
  assert.doesNotMatch(markup,/data-tile-index="0" aria-pressed="true"/);
});

test('the reaction target names the correct seat and highlights the actual river entry',()=>{
  const source={...players[2],discards:[{tile:1},{tile:1}]};
  const view={phase:'REACTION',selfSeat:0,players:[players[0],players[1],source,players[3]],
    lastDiscard:{seat:2,riverIndex:1,tile:1},legalActions:[{type:'pass'},{type:'pon',tiles:[1,1]}]};
  const markup=renderApp({screen:'table',characterId:'moka',view});
  assert.match(markup,/seat-north[^>]+data-seat="2"/);
  assert.equal((markup.match(/latest-discard/g)||[]).length,1);
  assert.match(markup,/すみれの捨て牌<strong>2萬/);
});

test('settlement follows the scorer’s limit tiers and distinguishes counted yakuman',()=>{
  assert.deepEqual([4,5,6,8,11,13].map(han=>resultTier({han,fu:30})[1]),['','満貫','跳満','倍満','三倍満','数え役満']);
  assert.equal(resultTier({han:4,fu:40})[1],'満貫');
  assert.equal(resultTier({yaku:[{yakuman:1}]})[1],'役満');
  assert.equal(resultTier({yaku:[{yakuman:1},{yakuman:1}]})[1],'複合役満');
  assert.equal(resultTier({yaku:[{yakuman:2}]})[1],'ダブル役満');
});
