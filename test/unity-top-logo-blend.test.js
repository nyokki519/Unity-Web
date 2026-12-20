import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root=new URL('../',import.meta.url);

test('both Unity MIX top-page logo variants blend into their surrounding surfaces',async()=>{
 const css=await readFile(new URL('public/style.css',root),'utf8');
 const html=await readFile(new URL('public/index.html',root),'utf8');
 const dom=await readFile(new URL('public/js/dom.js',root),'utf8');
 assert.match(css,/\.brand img\{[^}]*mix-blend-mode:multiply/);
 assert.match(css,/\.home-visual>\.unity-logo\{[^}]*mix-blend-mode:multiply/);\n assert.doesNotMatch(css,/\.unity-logo\{[^}]*mix-blend-mode:multiply/);
 assert.match(html,/<a class="brand"[^>]*>\s*<img src="\/assets\/unity-mark\.webp"/);
 assert.match(dom,/n\.src='\/assets\/unity-mark\.webp'/);
});
