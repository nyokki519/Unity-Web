import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root=new URL('../',import.meta.url);

test('Unity header mark blends its baked-in background with the page',async()=>{
 const css=await readFile(new URL('public/style.css',root),'utf8');
 assert.match(css,/\.brand img\{[^}]*mix-blend-mode:multiply/);
});

test('profile sheet composites the embedded logo mark without a hard image rectangle',async()=>{
 const source=await readFile(new URL('public/js/profile.js',root),'utf8');
 const draw=source.indexOf('ctx.drawImage(mark,layout.width-152');
 assert.notEqual(draw,-1);
 const before=source.slice(Math.max(0,draw-180),draw);
 const after=source.slice(draw,draw+150);
 assert.match(before,/ctx\.save\(\);[\\s\\S]*ctx\.globalCompositeOperation='multiply';/);
 assert.match(after,/ctx\.restore\(\);/);
});
