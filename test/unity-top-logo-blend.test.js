import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
test('Unity top-page logos use the transparent mark asset without blend-mode hacks',async()=>{
 const css=await readFile(new URL('public/style.css',root),'utf8');
 const html=await readFile(new URL('public/index.html',root),'utf8');
 const dom=await readFile(new URL('public/js/dom.js',root),'utf8');
 assert.match(html,/src="\/assets\/unity-mark\.webp"/);
 assert.match(dom,/n\.src='\/assets\/unity-mark\.webp'/);
 assert.doesNotMatch(css,/\.brand img\{[^}]*mix-blend-mode/);
 assert.doesNotMatch(css,/\.unity-logo\{[^}]*mix-blend-mode/);
});
