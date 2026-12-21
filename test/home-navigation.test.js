import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lobbyCapacity } from '../public/js/lobby.js';

test('home places the self-introduction room before the MIX game area', async () => {
  const source = await readFile(new URL('../public/js/home.js', import.meta.url), 'utf8');
  const profileEntry = source.indexOf("const profileEntry=el('section','solo-shortcuts profile-entry')");
  const homeIntro = source.indexOf("const intro=el('div','home-copy')");
  const renderOrder = source.indexOf('screen.append(profileEntry,intro,visual,modes');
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
