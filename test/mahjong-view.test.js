import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch} from '../src/mahjong/match.js';
import {view} from '../src/mahjong/view.js';
import {renderApp} from '../public/mahjong/src/app.js';

test('online hand results preserve tsumo and ron for the displayed winning method',()=>{
  for(const winType of ['tsumo','ron']){
    const match=createMatch({players:['A','B','C','D'],seed:1,now:0});
    match.phase='HAND_RESULT';
    match.result={type:'win',winner:0,winType,han:2,fu:30,deltas:[3000,-1000,-1000,-1000]};
    const room={code:'1234',players:match.players,match,revision:1};
    for(let seat=0;seat<4;seat++){
      const state=view(room,seat);
      assert.equal(state.result.winType,winType);
      const html=renderApp({screen:'table',characterId:'moka',mode:'online',view:state,soundAvailable:false,muted:true});
      assert.ok(html.includes(`<h2>A ${winType==='tsumo'?'ツモ':'ロン'}</h2>`));
      assert.ok(html.includes('<p>2翻 30符</p>'));
    }
  }
});

test('online nagashi result publishes every winner and renders the shared mangan outcome',()=>{
  const match=createMatch({players:['A','B','C','D'],seed:2,now:0});match.phase='HAND_RESULT';
  match.result={type:'nagashi',winner:1,winners:[1,3],deltas:[-8000,6000,-4000,6000]};
  const room={code:'5678',players:match.players,match,revision:1};
  for(let seat=0;seat<4;seat++){
    const state=view(room,seat);assert.deepEqual(state.result.winners,[1,3]);
    const html=renderApp({screen:'table',characterId:'moka',mode:'online',view:state,soundAvailable:false,muted:true});
    assert.match(html,/流し満貫：B、D/);
  }
});

test('only a settled winner’s hand is revealed and private copies of concealed kans stay hidden',()=>{
  const match=createMatch({players:['A','B','C','D'],seed:2,now:0});
  const room={code:'1234',players:match.players,match,revision:1};
  match.players[2].melds=[{type:'kan',open:false,tiles:[34,4,4,4]}];
  match.players[1].melds=[{type:'pon',open:true,from:3,calledIndex:2,tiles:[32,32,32]}];
  const live=view(room,0);
  assert.equal(live.result,undefined);
  assert.equal(live.players[2].hand,undefined);
  assert.deepEqual(live.players[2].melds[0].tiles,[null,4,4,null]);
  assert.deepEqual(live.players[1].melds[0],match.players[1].melds[0]);
  match.phase='HAND_RESULT';
  match.result={type:'win',winner:1,loser:3,tile:32,winType:'ron',winningHand:[0,1,2],internal:['SECRET']};
  const ended=view(room,0);
  assert.deepEqual(ended.result.winningHand,[0,1,2]);
  assert.equal(ended.result.tile,32);
  assert.equal(ended.players[1].hand,undefined);
  assert.equal(ended.result.internal,undefined);
});
