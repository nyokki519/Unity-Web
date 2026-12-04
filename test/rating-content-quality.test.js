import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RATING_CATEGORIES} from '../src/events/rating.js';

const read=name=>JSON.parse(readFileSync(new URL(`../data/${name}`,import.meta.url)));
const questions=read('rating-questions.json');
const {assets}=read('rating-verified-assets.json');

test('the collection covers Dutch painting, other European painting and Japanese prints',()=>{
 assert.deepEqual(new Set(questions.map(q=>q.category)),new Set(RATING_CATEGORIES));
 assert.ok(questions.filter(q=>q.category.endsWith('絵画')).length>=questions.length/2);
 for(const level of ['気軽','ひと工夫','じっくり'])assert.ok(questions.some(q=>q.difficulty===level),level);
});

test('questions, source objects and published images are each used only once',()=>{
 for(const entries of [questions.map(q=>q.id),questions.map(q=>q.prompt),assets.map(a=>a.objectId),assets.map(a=>a.sha256)]){
  assert.equal(new Set(entries).size,entries.length);
 }
});

test('both answer sides are used throughout the editorial inventory',()=>{
 const a=questions.filter(row=>row.correct==='A').length;
 assert.ok(Math.abs(a-(questions.length-a))<=2);
});
