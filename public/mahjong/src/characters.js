// Each character affects the appearance and dialogue of the table.
export const characters = Object.freeze([
  { id: 'moka', portrait: './assets/moka-portrait.webp', name: '星乃 モカ', reading: 'ほしの・もか', genderPresentation: 'female', colors: ['#fff3dc', '#de7968'], role: '新米カフェ店主', motif: '☕', greetings: ['今日の一杯と、一局を。'], reactions: { cpu: '相手の一手を見守りましょう。', wait: '返事を待つ間、次の一杯を。', turn: 'ゆっくり、ひとつずつ。', result: 'ご一緒できてうれしいです。', win:'やった…！今日は甘いのも頼みたいな。', loss:'次はもう一歩。落ち着いていこう。' } },
  { id: 'sumire', portrait: './assets/sumire-portrait.webp', name: '琥珀 すみれ', reading: 'こはく・すみれ', genderPresentation: 'female', colors: ['#303b68', '#b5a0da'], role: '静かな書店の店主', motif: '本', greetings: ['次の一頁を、開きましょう。'], reactions: { cpu:'一打の裏に、考えがある。', wait:'場の流れが変わるのを待ちましょう。', turn: 'この一手を、読みながら。', result: '余韻の残る一局でしたね。', win:'静かな読みが、実りました。', loss:'一頁ずつ、また読み直しましょう。' } },
  { id: 'houma', portrait: './assets/houma-portrait.webp', name: '深山 焙真', reading: 'みやま・ほうま', genderPresentation: 'male', colors: ['#24483e', '#bda15c'], role: '家具職人', motif: '木', greetings: ['じっくり、いい時間にしよう。'], reactions: { cpu:'手の内を、丁寧に見よう。', wait:'卓の音が落ち着くまで。', turn: '手ざわりを確かめて。', result: 'また同じ卓を囲もう。', win:'いい材がそろったな。', loss:'削り直して、次へ進もう。' } },
  { id: 'kona', portrait: './assets/kona-portrait.webp', name: '小野 コナ', reading: 'おの・こな', genderPresentation: 'male', colors: ['#21344e', '#c4ccd6'], role: '深夜ラジオのパーソナリティ', motif: '波', greetings: ['今夜の席へ、ようこそ。'], reactions: { cpu:'リズムを崩さず、聴いていこう。', wait:'ここは静かに、次の展開を待とう。', turn: 'あわてず、自分のテンポで。', result: 'お相手ありがとう。また次の夜に。', win:'今夜の放送、最高の回だ。', loss:'いい対局だった。次の夜にリベンジだ。' } },
  {
    id: 'koyuki', series: 'cafe-guests', portrait: './assets/koyuki-portrait.webp',
    name: '三枝 こゆき', reading: 'さえぐさ・こゆき', genderPresentation: 'female',
    colors: ['#78413d', '#e99582'], role: '焼き菓子職人', motif: '焼き菓子',
    greetings: ['焼きたてが冷める前に、ひと局どう？'],
    reactions: {
      cpu: 'さあ、どんな一手が来るかな。',
      wait: 'ここは焼き加減を見るみたいに、ひと呼吸。',
      turn: 'よし、この一手はじっくり考えよう。',
      result: '今日の一局、楽しかった！',
      win: 'やった！ 記念にクッキー、もう一枚。',
      loss: '次はもう少し、じっくりいこう。'
    }
  },
  {
    id: 'shizuku', series: 'cafe-guests', portrait: './assets/shizuku-portrait.webp',
    name: '水葉 しずく', reading: 'みずは・しずく', genderPresentation: 'female',
    colors: ['#304e57', '#9cc4ab'], role: 'お茶のブレンダー', motif: '茶葉',
    greetings: ['お茶が香るまで、ゆっくり打ちましょう。'],
    reactions: {
      cpu: 'どんな牌が来るか、待つのも好きです。',
      wait: 'いったん落ち着いて、卓を見渡しましょう。',
      turn: '手の中を、ひとつずつ整理しましょう。',
      result: 'またお茶をご一緒しましょう。',
      win: 'ふふ。今日のお茶は、いつもより甘いですね。',
      loss: 'お茶をいれ直して、気持ちを切り替えましょう。'
    }
  },
  {
    id: 'koharu', series: 'cafe-guests', portrait: './assets/koharu-portrait.webp',
    name: '花瀬 こはる', reading: 'はなせ・こはる', genderPresentation: 'female',
    colors: ['#645070', '#cdb0df'], role: '花屋さん', motif: 'すみれの花',
    greetings: ['卓に小さな花を飾っておいたよ。さあ、始めよっか！'],
    reactions: {
      cpu: '相手の河も、よく見ると表情があるね。',
      wait: 'あ、そこ気になる。もう一度見てみよう。',
      turn: 'どの組み合わせがいちばんしっくりくるかな。',
      result: '今日の卓、いい時間だったね。',
      win: '咲いた！ この一局、覚えておこうっと。',
      loss: '今日はここまで伸びたね。次はきっと咲くよ。'
    }
  },
  {
    id: 'suzu', series: 'cafe-guests', portrait: './assets/suzu-portrait.webp',
    name: '音羽 すず', reading: 'おとわ・すず', genderPresentation: 'female',
    colors: ['#354452', '#e8bb6a'], role: '喫茶店のレコード係', motif: 'レコード',
    greetings: ['一面目が終わるまで、付き合ってくれる？'],
    reactions: {
      cpu: '卓の音、いいリズムだね。',
      wait: 'ちょっと待って。ここは一拍置こう。',
      turn: 'さて、こっちの出番。何からいこうか。',
      result: 'また同じ席で、続きを聴こうね。',
      win: '決まった！ 今の一打、いい音だったね。',
      loss: 'もう一曲かけよう。次はこっちの番。'
    }
  }
]);
export const getCharacter = id => characters.find(character => character.id === id);
