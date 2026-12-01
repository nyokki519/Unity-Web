import test from 'node:test';
import assert from 'node:assert/strict';
import {renderTile,tileLabel} from '../public/mahjong/src/tile-art.js';

const vector = html => decodeURIComponent(html.match(/src="data:image\/svg\+xml,([^"]+)"/)[1]);

test('the original 37 scalable tile faces are distinct and carry accessible names',()=>{
  const faces=Array.from({length:37},(_,tile)=>{
    const html=renderTile(tile);
    assert.ok(html.includes(`aria-label="${tileLabel(tile)}"`));
    assert.match(vector(html),/viewBox="0 0 64 80"/);
    return vector(html);
  });
  assert.equal(new Set(faces).size,37);
  assert.deepEqual([34,35,36].map(tileLabel),['赤5萬','赤5筒','赤5索']);
  assert.match(faces[34],/M48 58l3 3/);
});

test('concealed backs never embed a tile face and invalid input is safe',()=>{
  assert.equal(vector(renderTile(19,{back:true})),vector(renderTile(null,{back:true})));
  assert.match(renderTile(null,{back:true}),/aria-label="伏せた牌"/);
  assert.equal(tileLabel({tile:34}),'赤5萬');
  assert.equal(tileLabel('m5'),'5萬');
  assert.equal(tileLabel(null),'不明な牌');
  assert.match(renderTile('<img src=x>'),/alt="不明な牌"/);
});
