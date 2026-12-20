import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('profile browser modules parse before deployment',()=>{
 for(const file of ['../public/js/profile.js','../public/js/home.js','../public/js/app.js']){
  const path=fileURLToPath(new URL(file,import.meta.url));
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',path],{stdio:'pipe'}),file);
 }
});

test('profile room polling restarts after a back-forward cache restore',async()=>{
 const profile=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/js/profile.js',import.meta.url),'utf8'));
 assert.match(profile,/pagehide',\(\)=>\{clearInterval\(pollTimer\);pollTimer=null;\}\)/);
 assert.match(profile,/pageshow',\(\)=>\{if\(session\)\{refresh\(\)\.catch\(handleRoomRefreshError\);if\(!pollTimer\)startRoomPolling\(\);\}\}\)/);
});

test('profile room landing prioritizes joining and keeps room creation secondary',async()=>{
 const profile=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/js/profile.js',import.meta.url),'utf8'));
 const join=profile.indexOf('FOR PARTICIPANTS / JOIN A ROOM');
 const create=profile.indexOf('運営者向け｜自己紹介ルームを作成する');
 assert.ok(join>=0&&create>join,'participant join entry must appear before organizer creation');
 assert.match(profile,/profile-room-status/,'room entry should expose live join status');
});

test('participant list exposes a small accessible manual refresh action',async()=>{
 const profile=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/js/profile.js',import.meta.url),'utf8'));
 assert.match(profile,/async function refreshLatest\(\)/,'manual refresh waits for an in-flight poll and then refreshes latest state');
 assert.match(profile,/参加者の公開状態を手動で更新/,'refresh control has an accessible name');
 assert.match(profile,/更新中…/,'refresh control communicates its loading state');
 assert.match(profile,/最新状態を確認しました：公開済み/,'successful refresh reports server-confirmed publication status');
});

test('opening a participant sheet reuses an already-open sheet by stable participant identity',async()=>{
 const profile=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/js/profile.js',import.meta.url),'utf8'));
 assert.ok(profile.includes('const openParticipantPreviews=new Map()'),'open previews are tracked by identity');
 assert.ok(profile.includes("const previewKey=`\${session?.code||''}:\${person.id}`"),'identity uses room code and participant id, not display name');
 assert.ok(profile.includes('if(opened?.isConnected){opened.scrollIntoView'),'an already-open sheet is focused instead of duplicated');
 assert.ok(profile.includes('openingParticipantPreviews.has(previewKey)'),'parallel clicks for one participant are coalesced');
 assert.ok(profile.includes('openParticipantPreviews.delete(key)'),'closing a sheet releases its deduplication key');
});

test('manual refresh awaits a queued authoritative read and reports confirmed publication counts',async()=>{
 const profile=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/js/profile.js',import.meta.url),'utf8'));
 assert.match(profile,/createQueuedRefresh\(/,'polling and manual refresh share the race-safe coordinator');
 assert.match(profile,/const latest=await refreshLatest\(\)/,'manual refresh waits for the authoritative result');
 assert.match(profile,/公開済み \${publishedCount}\/\${latest\.participants\.length}人/,'success feedback reports the server-confirmed count');
 assert.match(profile,/checkedAt/,'success feedback includes the confirmation time');
});
test('publishing locks edits and verifies published state from a fresh room read',async()=>{
 const profile=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/js/profile.js',import.meta.url),'utf8'));
 assert.match(profile,/form\.inert=true/,'form edits are blocked while publication is in flight');
 assert.match(profile,/result\?\.published!==true/,'publish response must explicitly confirm success');
 assert.match(profile,/if\(!self\?\.published\)/,'publication is complete only after a fresh room read confirms it');
});

test('manual refresh rerenders participant cards even while a sheet preview is open',async()=>{
 const profile=await import('node:fs/promises').then(fs=>fs.readFile(new URL('../public/js/profile.js',import.meta.url),'utf8'));
 assert.match(profile,/state=next;pollErrorNotified=false;\s*renderRoom\(\)/,'fresh room state always updates the participant list');
 assert.doesNotMatch(profile,/if\(!previewOpen\)renderRoom\(\)/,'preview visibility must not suppress status refresh');
});
