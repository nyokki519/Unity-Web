import test from 'node:test';
import assert from 'node:assert/strict';
import { isDiscordWebhookUrl, buildDiscordResultPayload, postDiscordResult } from '../src/discord.js';
import { GameEngine } from '../src/engine.js';

test('webhook URL validation only allows Discord webhooks', () => {
  assert.equal(isDiscordWebhookUrl('https://discord.com/api/webhooks/123456789012345678/abcDEF-123_456789012345'), true);
  assert.equal(isDiscordWebhookUrl('https://example.com/api/webhooks/123456789012345678/abcDEF-123_456789012345'), false);
  assert.equal(isDiscordWebhookUrl('https://discord.com/api/webhooks/123/short'), false);
  assert.equal(isDiscordWebhookUrl(undefined), false);
});

test('result payload contains aggregate only, no mentions', () => {
  const payload = buildDiscordResultPayload({ code: '1234' }, {
    people: 4, questions: 6, minutes: 12,
    group: { message: '今回は「つながり」を大切にする回答が見られました。', values: [{ label: 'つながり', score: 80 }] },
  });
  assert.match(payload.content, /ルーム 1234/);
  assert.match(payload.content, /個人の回答は含まれません/);
  assert.deepEqual(payload.allowed_mentions, { parse: [] });
});

test('postDiscordResult posts once to a valid webhook and rejects invalid URLs', async () => {
  const calls = [];
  const ok = await postDiscordResult({
    webhookUrl: 'https://discord.com/api/webhooks/123456789012345678/abcDEF-123_456789012345',
    room: { code: '1234' },
    summary: { people: 2, questions: 3, minutes: 5, group: { message: 'm', values: [] } },
    fetchImpl: async (url, init) => { calls.push([url, init]); return { ok: true }; },
  });
  assert.equal(ok, true); assert.equal(calls.length, 1);
  assert.equal(await postDiscordResult({ webhookUrl: 'https://example.com/x', room: { code: '1' }, summary: { group: {} }, fetchImpl: async () => { throw new Error('must not run'); } }), false);
});

test('discord invite room starts empty and first joiner becomes host', () => {
  const store = { load: () => [], save: () => {}, close: () => {} };
  const engine = new GameEngine(store);
  const invite = engine.createInvite({ rounds: 6 });
  assert.match(invite.code, /^\d{4}$/);
  const room = engine.get(invite.code);
  assert.equal(room.source, 'discord');
  assert.equal(Object.keys(room.players).length, 0);
  const session = engine.join(invite.code, 'モカ');
  assert.equal(room.hostId, session.playerId);
});
