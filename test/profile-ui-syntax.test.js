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
