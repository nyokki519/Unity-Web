// Discord bridge helpers. Only aggregate, already-revealed group results are
// ever posted; individual answers and names are never included.
export function isDiscordWebhookUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'discord.com'
      && /^\/api\/webhooks\/\d{17,20}\/[\w-]{20,}$/.test(url.pathname) && !url.search && !url.hash;
  } catch { return false; }
}
export function buildDiscordResultPayload(room, summary) {
  const values = (summary?.group?.values ?? []).slice(0, 3)
    .map(v => `・${v.label}（${v.score}）`).join('\n');
  const content = [
    '🎲 **Unity MIX の結果**',
    `ルーム ${room.code}｜${summary.people}人｜${summary.questions}問｜約${summary.minutes}分`,
    summary.group?.message ?? '',
    values,
    '※グループ全体の集計だけです。個人の回答は含まれません。',
  ].filter(Boolean).join('\n').slice(0, 1900);
  return { content, allowed_mentions: { parse: [] } };
}
export async function postDiscordResult({ webhookUrl, room, summary, fetchImpl = fetch }) {
  if (!isDiscordWebhookUrl(webhookUrl)) return false;
  const response = await fetchImpl(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildDiscordResultPayload(room, summary)),
    signal: AbortSignal.timeout(5000),
  });
  return response.ok;
}
