export const PROFILE_IMAGE_FIELDS = [
  ['name', 'お名前（ニックネーム）'],
  ['work', 'お仕事・今取り組んでいること'],
  ['effort', '今、頑張っていること'],
  ['goal', 'これからの夢・目標'],
  ['values', '大切にしている価値観'],
  ['hobbies', '趣味・好きなこと（プライベートもOK！）'],
  ['lookingFor', 'どんな人と出会いたい？（つながりたい人・一緒にやりたいことなど）'],
  ['canHelp', '自分が誰かの力になれること（得意なこと・経験・提供できること）'],
];

export const PROFILE_IMAGE_GOALS = [
  '新しい出会い', '友達・趣味仲間', '仕事のつながり',
  '新しい価値観', '学び・成長', '楽しい時間',
];

export function wrapProfileText(value, maxWidth, measure) {
  const output = [];
  const paragraphs = String(value ?? '').replace(/\r\n?/g, '\n').split('\n');
  for (const paragraph of paragraphs) {
    if (!paragraph) { output.push(''); continue; }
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
  const width = 1200;
  const padding = 62;
  const contentWidth = width - padding * 2;
  const labelFont = 27;
  const answerFont = 27;
  const labelLine = 38;
  const answerLine = 42;
  const fields = [];
  let y = 318;

  PROFILE_IMAGE_FIELDS.forEach(([key, label], index) => {
    const labelLines = wrapProfileText(label, contentWidth - 18,
      value => measureText(value, labelFont, 500, 'serif'));
    const answer = String(profile?.[key] ?? '').trim() || '未記入';
    const lines = wrapProfileText(answer, contentWidth - 52,
      value => measureText(value, answerFont, 400, 'sans'));
    const labelY = y;
    const boxY = labelY + labelLines.length * labelLine + 9;
    const minBoxHeight = key === 'values' || key === 'lookingFor' || key === 'canHelp' ? 92 : 58;
    const boxHeight = Math.max(minBoxHeight, 30 + Math.max(1, lines.length) * answerLine);
    fields.push({
      index: index + 1, key, label, labelLines, lines,
      x: padding, y: boxY, width: contentWidth, height: boxHeight,
      labelY, labelFont, answerFont, labelLine, answerLine,
      textX: padding + 24, textY: boxY + 15,
    });
    y = boxY + boxHeight + 21;
  });

  const goalsTop = y + 6;
  const goalsHeaderHeight = 76;
  const goalsPadX = 28;
  const goalsPadY = 22;
  const colGap = 22;
  const colWidth = (contentWidth - goalsPadX * 2 - colGap * 2) / 3;
  const rowHeight = 58;
  const goals = PROFILE_IMAGE_GOALS.map((value, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    return {
      value, selected: (Array.isArray(profile?.goals) ? profile.goals : []).includes(value),
      x: padding + goalsPadX + col * (colWidth + colGap),
      y: goalsTop + goalsHeaderHeight + goalsPadY + row * rowHeight,
      width: colWidth, height: 42,
    };
  });
  const goalsHeight = goalsHeaderHeight + goalsPadY * 2 + rowHeight * 2;
  const footerY = goalsTop + goalsHeight + 62;
  return {
    width, height: footerY + 112, padding, contentWidth,
    fields, goals, goalsTop, goalsHeight, footerY,
  };
}
