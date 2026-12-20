export const PROFILE_IMAGE_FIELDS = [
  ['name', 'お名前（ニックネーム）'],
  ['work', 'お仕事・今取り組んでいること'],
  ['effort', '今、頑張っていること'],
  ['goal', 'これからの夢・目標'],
  ['values', '大切にしている価値観'],
  ['hobbies', '趣味・好きなこと'],
  ['lookingFor', 'どんな人と出会いたい？'],
  ['canHelp', '自分が誰かの力になれること'],
];

export function wrapProfileText(value, maxWidth, measure) {
  const output = [];
  for (const paragraph of String(value ?? '').split(/\\r?\\n/)) {
    let line = '';
    for (const character of Array.from(paragraph)) {
      const candidate = line + character;
      if (line && measure(candidate) > maxWidth) {
        output.push(line);
        line = character;
      } else line = candidate;
    }
    output.push(line);
  }
  return output.length ? output : [''];
}

export function getProfileImageLayout(profile, measureText) {
  const width = 1240;
  const padding = 88;
  const cardWidth = width - padding * 2;
  const innerWidth = cardWidth - 104;
  const heroHeight = 310;
  const labelFont = 22;
  const fieldGap = 18;
  let y = 330;

  const fields = PROFILE_IMAGE_FIELDS.map(([key, label], index) => {
    const isName = key === 'name';
    const fontSize = isName ? 34 : 28;
    const lineHeight = isName ? 48 : 42;
    const lines = wrapProfileText(profile?.[key] || '', innerWidth,
      value => measureText(value, fontSize, 500));
    const labelY = y + 23;
    const textY = y + 68;
    const height = Math.max(136, 92 + lines.length * lineHeight);
    const field = {
      index: index + 1, key, label, x: padding, y, width: cardWidth, height,
      textX: padding + 30, labelY, textY, lines, fontSize, lineHeight,
      labelFont,
    };
    y += height + fieldGap;
    return field;
  });

  const goals = (Array.isArray(profile?.goals) ? profile.goals : []).slice(0, 6);
  const chipFont = 20;
  const chipHeight = 46;
  const chipGap = 12;
  const chipPad = 36;
  const chipStartX = padding + 28;
  const chipStartY = y + 112;
  const chipMaxX = width - padding - 28;
  const chips = [];
  let chipX = chipStartX;
  let chipY = chipStartY;
  for (const value of goals) {
    const chipWidth = Math.ceil(measureText(value, chipFont, 500) + chipPad);
    if (chipX > chipStartX && chipX + chipWidth > chipMaxX) {
      chipX = chipStartX;
      chipY += chipHeight + chipGap;
    }
    chips.push({ value, x: chipX, y: chipY, width: chipWidth, height: chipHeight });
    chipX += chipWidth + chipGap;
  }
  const rows = chips.length ? Math.max(...chips.map(chip => chip.y)) - chipStartY : -chipHeight - chipGap;
  const goalsTop = y;
  const goalsHeight = 112 + (chips.length ? rows + chipHeight : 0) + 28;
  const footerY = goalsTop + goalsHeight + 42;

  return {
    width, height: footerY + 100, padding, cardWidth, heroHeight,
    fields, goals, chips, goalsTop, goalsHeight, footerY,
  };
}
