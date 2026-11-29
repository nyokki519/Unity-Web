import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createApp, renderApp} from '../public/mahjong/src/app.js';

test('a phone lays all fourteen tile buttons out in two rows without a scrolling rail', async()=>{
  const css=await readFile(new URL('../public/mahjong/table.css',import.meta.url),'utf8');
  assert.match(css,/\.own-seat \.hand\s*\{[^}]*display:\s*grid;[^}]*overflow:\s*visible;/);
  assert.match(css,/@media\s*\(max-width: 699px\)[\s\S]*\.own-seat \.hand\s*\{[^}]*grid-template-columns:\s*repeat\(7,/);
  const tiles=Array.from({length:14},(_,index)=>index);
  const view={phase:'DISCARD',activeSeat:0,drawnTile:13,players:[{hand:tiles}],
    legalActions:tiles.map(tile=>({type:'discard',tile}))};
  const markup=renderApp({screen:'table',characterId:'moka',view});
  assert.equal((markup.match(/data-tile-index=/g)||[]).length,14);
  assert.doesNotMatch(markup,/左右にスクロール/);
});

test('a dealer continuation clears selection and enables the new hand',async()=>{
  const players=[{name:'自分',points:25000,hand:[1,2],discards:[],melds:[]}];
  const first={phase:'HAND_RESULT',revision:1,handNumber:1,honba:0,dealer:0,players,legalActions:[],
    result:{type:'exhaustive',tenpai:[0]}};
  const next={...first,phase:'DISCARD',revision:2,honba:1,activeSeat:0,result:null,
    legalActions:[{type:'discard',tile:1}]};
  const app=createApp({cpu:{async startCpuMatch(){return first;},async continueMatch(){return next;}}});
  app.selectCharacter('moka');
  await app.selectMode('cpu');
  app.selectTile('1',0);
  await app.continueHand();
  assert.equal(app.state.selectedIndex,null);
  assert.equal(app.state.selectedTile,null);
  assert.match(renderApp(app.state),/data-tile="1" data-tile-index="0" aria-pressed="false" aria-label="2萬を選択">/);
});
