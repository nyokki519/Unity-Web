import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HISTORICAL_RATING,RATING_CATEGORIES,validateRatingQuestion} from '../src/events/rating.js';
import {questionsFor} from '../src/events/catalog.js';

const questions=JSON.parse(readFileSync(new URL('../data/rating-questions.json',import.meta.url),'utf8'));
const gallery=JSON.parse(readFileSync(new URL('../data/rating-verified-assets.json',import.meta.url),'utf8'));
const original=questions.find(question=>question.id==='rating-art-catalog-01');

test('the Vermeer benchmark retains its wording, two accession records and correct side',()=>{
 assert.equal(original.prompt,'二つの17世紀オランダ絵画。メトロポリタン美術館の作品記録で作者がJohannes Vermeerと記されているのはどちら？');
 assert.equal(original.correct,'B');
 assert.equal(original.choices.A.work.creator,'Pieter de Hooch');
 assert.equal(original.choices.B.work.creator,'Johannes Vermeer');
 assert.deepEqual(Object.values(original.choices).map(row=>row.work.recordUrl),[
  'https://www.metmuseum.org/art/collection/search/436676',
  'https://www.metmuseum.org/art/collection/search/437881',
 ]);
});

test('one historically curated source inventory serves both matches and practice',()=>{
 const base={difficulty:'すべて',category:'すべて'};
 for(const practice of [false,true]){
  const supplied=[{game:'RATING',source:{kind:'original-created'},enabled:true,id:'stale-custom'}];
  const pool=questionsFor({options:{...base,practice},questions:supplied},'RATING');
  assert.deepEqual(pool.map(row=>row.id),questions.map(row=>row.id));
  assert.ok(pool.every(row=>row.kind===HISTORICAL_RATING));
 }
});

test('all released works have linked licensed records and matching caption metadata',()=>{
 assert.equal(questions.length*2,gallery.assets.length);
 for(const row of questions){
  const checked=validateRatingQuestion(row);
  assert.ok(checked.enabled);
  assert.equal(checked.kind,HISTORICAL_RATING);
  assert.equal(checked.source.kind,'verified-comparison');
  assert.ok(RATING_CATEGORIES.includes(checked.category));
  for(const [side,choice] of Object.entries(checked.choices)){
   const asset=gallery.assets.find(asset=>asset.questionId===row.id&&asset.choice===side);
   assert.ok(asset,`No inventory entry for ${row.id} ${side}`);
   assert.equal(choice.asset,asset.localAsset);
   assert.equal(choice.preview,asset.preview.localAsset);
   assert.equal(choice.work.recordUrl,asset.filePageUrl);
   assert.equal(choice.work.creator,asset.creator);
   assert.equal(choice.work.title,asset.title);
   assert.equal(choice.work.date,asset.objectDate);
   assert.equal(choice.work.accession,asset.accession);
  }
 }
});

test('malformed catalogues cannot turn generated or misattributed images into historical work',()=>{
 for(const edit of [
  row=>row.choices.A.work.recordUrl='https://example.com/',
  row=>row.choices.A.work.creator='Unknown',
  row=>row.choices.A.provenance={kind:'generated',tool:'test',createdAt:'2026-12-03',promptNote:'test'},
  row=>row.choices.A.asset='/rating/verified/vermeer.webp',
  row=>row.choices.B.work=structuredClone(row.choices.A.work),
  row=>row.choices.A.work=null,
 ]){
  const candidate=structuredClone(original);
  edit(candidate);
  assert.throws(()=>validateRatingQuestion(candidate),error=>error.code==='BAD_SETTINGS');
 }
});
