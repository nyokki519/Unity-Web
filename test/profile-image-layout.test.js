import test from 'node:test';
import assert from 'node:assert/strict';
import { getProfileImageLayout, wrapProfileText } from '../public/js/profile-image-layout.js';

const measure = (text, fontSize) => Array.from(text).length * fontSize;

test('profile image text wraps within the card width and preserves manual paragraphs', () => {
  const lines = wrapProfileText('あ'.repeat(90) + '\\n次の段落', 100, text => Array.from(text).length * 10);
  assert.deepEqual(lines, ['あ'.repeat(10), 'あ'.repeat(10), 'あ'.repeat(10), 'あ'.repeat(10), 'あ'.repeat(10), 'あ'.repeat(10), 'あ'.repeat(10), 'あ'.repeat(10), 'あ'.repeat(10), '次の段落']);
});

test('long profile answers expand their cards and the overall image instead of shrinking text', () => {
  const shortProfile = {
    name: 'Unity',
    work: '会社員', effort: '読書', goal: '旅行',
    values: '誠実', hobbies: 'カフェ巡り',
    lookingFor: '趣味仲間', canHelp: '写真撮影',
    goals: ['新しい出会い'],
  };
  const longProfile = Object.fromEntries(
    Object.entries(shortProfile).map(([key, value]) =>
      [key, key === 'goals' ? value : 'あ'.repeat(180)])
  );
  const shortLayout = getProfileImageLayout(shortProfile, measure);
  const longLayout = getProfileImageLayout(longProfile, measure);
  assert.ok(longLayout.height > shortLayout.height);
  assert.ok(longLayout.fields.every(field => field.lines.length > 1));
  assert.ok(longLayout.fields.every(field => field.height >= field.lines.length * field.lineHeight + 90));
  assert.ok(longLayout.fields.every((field, index, fields) =>
    index === fields.length - 1 || field.y + field.height < fields[index + 1].y
  ));
});

test('all selected goal chips stay inside the image width and receive enough rows', () => {
  const layout = getProfileImageLayout({
    name: 'Unity', work: '仕事', effort: '挑戦', goal: '夢',
    values: '価値観', hobbies: '趣味', lookingFor: '仲間', canHelp: '写真',
    goals: ['新しい出会い', '友達・趣味仲間', '仕事のつながり', '新しい価値観', '学び・成長', '楽しい時間'],
  }, measure);
  assert.equal(layout.chips.length, 6);
  assert.ok(layout.chips.every(chip => chip.x >= layout.padding && chip.x + chip.width <= layout.width - layout.padding));
  assert.ok(layout.height > layout.footerY);
});
