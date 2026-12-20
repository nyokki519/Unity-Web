import test from 'node:test';
import assert from 'node:assert/strict';
import { getProfileImageLayout, wrapProfileText, PROFILE_IMAGE_GOALS, PROFILE_IMAGE_FIELDS } from '../public/js/profile-image-layout.js';

const measure = (value, size) => Array.from(value).length * size;

test('wrapProfileText preserves explicit newlines and wraps Japanese text', () => {
  const lines = wrapProfileText('あいうえお\nかきくけこ', 30, value => measure(value, 10));
  assert.deepEqual(lines, ['あいう', 'えお', 'かきく', 'けこ']);
});

test('layout contains all profile fields and all goal choices', () => {
  const layout = getProfileImageLayout({ name: 'にょっき', goals: ['新しい出会い'] }, measure);
  assert.equal(layout.fields.length, 8);
  assert.equal(layout.goals.length, 6);
  assert.equal(layout.goals.filter(goal => goal.selected).length, 1);
  assert.equal(layout.goals[0].selected, true);
  assert.ok(layout.height > layout.footerY);
});

test('long answers expand the layout rather than overflowing fixed cards', () => {
  const short = getProfileImageLayout({ name: 'A', work: '短文' }, measure);
  const longText = 'これは長文のレイアウト確認用の文章です。'.repeat(20);
  const long = getProfileImageLayout({ name: 'A', work: longText }, measure);
  assert.ok(long.fields[1].lines.length > short.fields[1].lines.length);
  assert.ok(long.fields[1].height > short.fields[1].height);
  assert.ok(long.height > short.height);
  assert.ok(long.fields.every(field => field.x >= 0 && field.x + field.width <= long.width));
  assert.ok(long.goalsTop >= long.fields.at(-1).y + long.fields.at(-1).height);
});

test('empty answers retain a readable writing area and footer stays below goals', () => {
  const layout = getProfileImageLayout({}, measure);
  assert.equal(layout.fields.length, PROFILE_IMAGE_FIELDS.length);
  assert.ok(layout.fields.every(field => field.height >= 58));
  assert.ok(layout.footerY > layout.goalsTop + layout.goalsHeight);
  assert.deepEqual(layout.goals.map(goal => goal.value), PROFILE_IMAGE_GOALS);
});
