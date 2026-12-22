import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lobbyCapacity } from '../public/js/lobby.js';

test('home places the self-introduction room before the MIX game area', async () => {
  const source = await readFile(new URL('../public/js/home.js', import.meta.url), 'utf8');
  const profileEntry = source.indexOf("const profileEntry=el('section','solo-shortcuts profile-entry')");
  const homeIntro = source.indexOf("const intro=el('div','home-copy')");
  const renderOrder = source.indexOf('const sections=[profileEntry,intro,visual,modes]');
  assert.notEqual(profileEntry, -1, 'profile room entry should exist');
  assert.notEqual(homeIntro, -1, 'MIX game home should remain');
  assert.ok(renderOrder > profileEntry, 'profile room should be rendered first');
  assert.ok(renderOrder < source.length, 'profile room should be appended before the MIX game home');
});

test('joining a game is primary and creating a room is visually secondary', async () => {
  const source = await readFile(new URL('../public/js/home.js', import.meta.url), 'utf8');
  assert.ok(source.includes("actions.append(button('ルームに参加する ↗',join),button('運営用：ルームをつくる',create,'quiet-button'))"));
  assert.ok(source.includes("profileLink.href='/profile.html'"));
});

test('lobby capacity display matches server-side limits for each room type',()=>{
 assert.equal(lobbyCapacity({settings:{eventGame:undefined,eventOptions:{}}}),30);
 assert.equal(lobbyCapacity({settings:{eventGame:'TIER',eventOptions:{}}}),10);
 assert.equal(lobbyCapacity({settings:{eventGame:'RATING',eventOptions:{}}}),10);
 assert.equal(lobbyCapacity({settings:{eventGame:'RATING',eventOptions:{practice:true}}}),1);
});


test('rating check is rendered immediately before the retro pachinko feature', async () => {
  const source = await readFile(new URL('../public/js/home.js', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../public/style.css', import.meta.url), 'utf8');
  const ratingBlock = source.indexOf("const rating=ratingPractice?el('section','home-bonus rating-entry'):null");
  const pachinkoBlock = source.indexOf("const extra=el('section','home-bonus')");
  const ratingOrder = source.indexOf('if(rating)sections.push(rating)');
  const pachinkoOrder = source.indexOf('sections.push(extra,dice,shooting,baccarat)');
  assert.notEqual(ratingBlock, -1, 'rating check should exist as its own home section');
  assert.notEqual(pachinkoBlock, -1, 'retro pachinko feature should remain');
  assert.ok(ratingBlock < pachinkoBlock, 'rating section should be declared before retro pachinko');
  assert.ok(ratingOrder !== -1 && ratingOrder < pachinkoOrder, 'rating section should be appended immediately before the bonus game sections');
  assert.ok(source.includes("rating.append(el('h2','','格付けチェック｜歴史美術編')"), 'rating heading should remain');
  assert.ok(source.includes("button('歴史美術のルームをつくる',ratingGroup)"), 'group room creation action should remain');
  assert.ok(source.includes("button('格付けチェックをひとりで練習'"), 'solo practice action should remain');
  assert.ok(styles.includes('.home>.rating-entry{grid-column:1/-1}'), 'rating entry should span the full desktop grid row');
});
