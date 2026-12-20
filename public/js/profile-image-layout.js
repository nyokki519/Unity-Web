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
  const paragraphs = String(value ?? '').split(/\r?\n/);
  for (const paragraph of paragraphs) {
    let line = '';
    for (const character of Array.from(paragraph)) {
      const candidate = line + character;
      if (line && measure(candidate) > maxWidth) {
        output.push(line);
        line = character;
      } else {
        line = candidate;
      }
    }
    output.push(line);
  }
  return output.length ? output : [''];
}

export function getProfileImageLayout(profile, measureText) {
  const width = 1240;
  const padding = 88;
  const cardWidth = width - padding * 2;
  const innerWidth = cardWidth - 56;
  const bodyFont = 28;
  const bodyLineHeight = 43;
  const labelFont = 22;
  const fieldGap = 18;
  let y = 250;

  const fields = PROFILE_IMAGE_FIELDS.map(([key, label]) => {
    const isName = key === 'name';
    const fontSize = isName ? 34 : bodyFont;
    const lineHeight = isName ? 46 : bodyLineHeight;
    const lines = wrapProfileText(profile?.[key] || '', innerWidth,
      text => measureText(text, fontSize, 500));
    const cardHeight = 24 + 30 + 12 + lines.length * lineHeight + 24;
    const field = {
      key, label, x: padding, y, width: cardWidth, height: cardHeight,
      textX: padding + 28, labelY: y + 24, textY: y + 24 + 30 + 12,
      lines, fontSize, lineHeight, labelFont,
    };
    y += cardHeight + fieldGap;
    return field;
  });

  const goals = (Array.isArray(profile?.goals) ? profile.goals : []).slice(0, 6);
  const chipFont = 21;
  const chipHeight = 48;
  const chipGap = 12;
  const chipPad = 20;
  const chips = [];
  let chipX = padding;
  let chipY = y + 64;
  for (const value of goals) {
    const chipWidth = Math.ceil(measureText(value, chipFont, 600) + chipPad * 2);
    if (chipX + chipWidth > width - padding) {
      chipX = padding;
      chipY += chipHeight + chipGap;
    }
    chips.push({ value, x: chipX, y: chipY, width: chipWidth, height: chipHeight });
    chipX += chipWidth + chipGap;
  }
  const goalsRows = chips.length ? Math.ceil((chipY - (y + 64)) / (chipHeight + chipGap)) + 1 : 0;
  const goalsHeight = 64 + (goalsRows ? goalsRows * chipHeight + (goalsRows - 1) * chipGap : 0) + 28;
  const goalsTop = y;
  const footerY = goalsTop + goalsHeight + 42;
  return {
    width, height: footerY + 100, padding, cardWidth, fields, goals, chips,
    goalsTop, goalsHeight, footerY, bodyFont, bodyLineHeight, labelFont,
  };
}
