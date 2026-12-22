import {el,button,title,eyebrow,field,input,labeledSelect,modeNames,modeDescription,logo} from './dom.js';
export function home({create,join,resume,session,bonus,ratingPractice,ratingGroup}){
 const screen=el('div','home screen');const intro=el('div','home-copy');
 intro.append(eyebrow('UNITY / A LITTLE CLOSER, EVERY ROUND'),el('p','display-name','UNITY MIX.'),el('h1','','遊ぶほど、\nその人が見えてくる。'),el('p','home-description','同じ問いに、違う答え。\nその理由を聞く時間が、いちばん面白い。'));
 const actions=el('div','actions');actions.append(button('ルームに参加する ↗',join),button('運営用：ルームをつくる',create,'quiet-button'));intro.append(actions,el('p','small muted','2〜30人 · 一部ゲームは最大10人 · 登録不要 · それぞれのスマートフォンで'));
 if(session)intro.append(button(`ROOM ${session.code} に戻る →`,resume,'resume-link quiet-button'));
 const quick=el('nav','solo-shortcuts');quick.setAttribute('aria-label','ひとりで遊ぶ・CPU対戦');quick.append(el('p','field-label','ひとりで遊ぶ・CPU対戦'));
 const links=el('div','solo-shortcut-links');for(const [label,href]of [['レトロパチンコ','/?bonus=jackpot'],['チンチロ','/chinchiro/index.html'],['シューティング','/shooting/index.html'],['バカラ','/baccarat/index.html'],['麻雀','/mahjong/index.html'],['ラテアート','/latte-art/index.html']]){const link=el('a','button secondary',label);link.href=href;links.append(link);}quick.append(links);intro.append(quick);
 const visual=el('div','home-visual');visual.append(eyebrow('01 / A QUESTION TO START WITH'));
 const card=el('div','sample-card');card.append(el('span','serif sample-index','Align.'),el('h2','','カフェで選ぶなら？'));
 const options=el('div','sample-options');options.append(el('p','','A　いつもの一杯'),el('p','','B　初めてのメニュー'));card.append(options,el('p','small muted','答えは、みんなが選んでから。'));visual.append(card,el('p','home-caption','違いが見つかる。会話がはじまる。'),logo());
 const modes=el('section','home-modes');modes.append(eyebrow('SIX WAYS TO MEET EACH OTHER'),el('h2','','知り方も、いろいろ。'));
 const grid=el('div','mode-overview');Object.keys(modeNames).filter(k=>k!=='MIX').forEach((key,i)=>{const row=el('div');row.append(el('span','small muted',`0${i+1}`),el('h3','serif',key==='QUICK'?'Quick Mix':key[0]+key.slice(1).toLowerCase()),el('p','',modeDescription[key]));grid.append(row);});modes.append(grid);

 const rating=ratingPractice?el('section','home-bonus rating-entry'):null;
 if(rating){
  const start=button('格付けチェックをひとりで練習',async()=>{
   start.disabled=true;
   try{await ratingPractice();}finally{start.disabled=false;}
  },'button secondary');
  const entry=el('div','actions');
  if(ratingGroup)entry.append(button('歴史美術のルームをつくる',ratingGroup));
  entry.append(start);
  rating.append(el('h2','','格付けチェック｜歴史美術編'),el('p','small muted','絵画や版画を二つ見比べ、正解発表で美術館の記録を確かめます。'),entry);
 }
 const extra=el('section','home-bonus');extra.append(eyebrow('おまけ / ひとりで遊ぶ'),el('h2','','喫茶Unity / レトロパチンコ'),el('p','small muted','釘と回転盤を抜け、三段の皿へ。一球の行方を見届ける、ひとり用の遊技台。'),button('喫茶Unityで遊ぶ',bonus));const dice=el('section','home-bonus');dice.append(eyebrow('おまけ / CPUと対戦'),el('h2','','喫茶Unity / チンチロ'),el('p','small muted','Unityのサイコロで、モカと一対一。親を交代しながら4局のコイン勝負。'));const diceLink=el('a','button','チンチロで遊ぶ ↗');diceLink.href='/chinchiro/index.html';dice.append(diceLink);const shooting=el('section','home-bonus');shooting.append(eyebrow('おまけ / ひとりで出撃'),el('h2','','Unity SHOOTING / 翠星航路'),el('p','small muted','弾幕の隙間を抜け、兵装を進化させる縦スクロールシューティング。機体開発と5つの航路へ。'));const shootingLink=el('a','button','シューティングで遊ぶ ↗');shootingLink.href='/shooting/index.html';shooting.append(shootingLink);const baccarat=el('section','home-bonus');baccarat.append(eyebrow('おまけ / ひとりで遊ぶ'),el('h2','','Unity BACCARAT'),el('p','small muted','Unity専用カードの角をめくって楽しむ、ひとり用バカラ。賭け先を選び、コインを重ねる。架空チップのみ・登録不要。'));const baccaratLink=el('a','button','バカラで遊ぶ ↗');baccaratLink.href='/baccarat/index.html';baccarat.append(baccaratLink);const profileEntry=el('section','solo-shortcuts profile-entry');profileEntry.setAttribute('aria-label','自己紹介ルーム');profileEntry.append(el('p','eyebrow','UNITY / SELF INTRODUCTION'),el('h2','','まずは自己紹介から。'),el('p','small muted','自己紹介シートをつくって、仲間と共有しよう。'));const profileLink=el('a','button wide','自己紹介ルームへ ↗');profileLink.href='/profile.html';profileEntry.append(profileLink);const sections=[profileEntry,intro,visual,modes];if(rating)sections.push(rating);sections.push(extra,dice,shooting,baccarat);screen.append(...sections);return screen;
}
export function setup({catalog,submit,back,initial={}}){
 const screen=el('div','screen narrow');screen.append(button('← ホーム','function'===typeof back?back:()=>{},'quiet-button'),title('CREATE A ROOM','今日のMIXを、つくろう。','名前とゲームを選んだら、すぐに始められます。'));
 const form=el('form','setup-form');const name=input('name','ニックネーム',initial.name||'');name.required=true;name.maxLength=20;name.autocomplete='nickname';form.append(field('あなたの名前',name));
 const eventSelect=labeledSelect('遊ぶゲーム',[['','おまかせMIX・いつものモード'],...Object.entries(catalog.eventGames||{}).map(([id,g])=>[id,g.name])],initial.eventGame||'');eventSelect.querySelector('select').name='eventGame';const guidance=el('p','small muted setup-guidance');form.append(eventSelect,guidance);
 const advanced=el('details','setup-advanced');advanced.dataset.legacy='true';advanced.append(el('summary','','MIXの設定を変更する'));
 const modeGrid=el('fieldset','mode-picker');modeGrid.append(el('legend','field-label','遊ぶモード'));
 for(const [key,label]of Object.entries(modeNames)){const wrap=el('label','mode-option');const radio=input('mode');radio.type='radio';radio.value=key;radio.checked=key===(initial.mode||'QUICK');const copy=el('span','mode-copy');copy.append(el('span','serif mode-code',key==='QUICK'?'Quick Mix':key),el('strong','',label),el('small','',modeDescription[key]));wrap.append(radio,copy);modeGrid.append(wrap);}advanced.append(modeGrid);
 const depths=el('fieldset','depth-picker');depths.append(el('legend','field-label','会話の深さ'));
 for(const [key,label]of [['LIGHT','初対面に。気軽な話から。'],['BALANCED','少しずつ、価値観の話も。'],['DEEP','仲のいい人と、じっくり。']]){const wrap=el('label');const n=input('depth');n.type='radio';n.value=key;n.checked=key===(initial.depth||'LIGHT');wrap.append(n,el('strong','',key),el('span','small',label));depths.append(wrap);}advanced.append(depths);
 const selects=el('div','two-columns');selects.append(labeledSelect('お題のカテゴリ',[['ALL','すべて'],...Object.entries(catalog.categories)],initial.category||'ALL'),labeledSelect('お題の数',[[6,'6問 / 気軽に'],[12,'12問 / おすすめ'],[20,'20問 / じっくり'],[30,'30問 / たっぷり']],initial.rounds||6));selects.querySelectorAll('select')[0].name='category';selects.querySelectorAll('select')[1].name='rounds';advanced.append(selects);
 const auto=el('label','check-field');const check=input('autoReveal');check.type='checkbox';check.checked=initial.autoReveal!==false;auto.append(check,el('span','','全員回答したら、自動で公開する'));advanced.append(auto,el('p','small muted','チェックを外すと、ホストの操作で公開します。回答前の人がいる間は公開できません。'));
 advanced.append(el('p','small muted','お題は重複せずに出題します。指定した数よりお題が少ない組合せでは、使えるお題の数に調整します。'));
 const summary=el('p','setup-summary');summary.setAttribute('role','status');form.append(advanced,summary);
 function updateSummary(){const data=new FormData(form),event=data.get('eventGame'),tier=event==='TIER';advanced.hidden=!!event;guidance.textContent=event?(event==='RATING'?'2〜10人で、歴史美術の作品を見比べます。問題や制限時間は司会が選べます。':tier?'2〜10人で遊べます。テーマ・項目はルーム内で司会が編集できます。':'6〜15人のイベント向け。時間・お題・チーム分けは作成後に司会が調整できます。'):'2人から遊べます。初めてなら設定はそのままでOK。';summary.textContent=event?`${catalog.eventGames[event].name} · ${['WHO','STORY','TIER'].includes(event)?1:3}ラウンド`:`${modeNames[data.get('mode')]} · ${{LIGHT:'気軽な話',BALANCED:'価値観の話',DEEP:'じっくり話す'}[data.get('depth')]} · ${data.get('rounds')}問`;}
 form.addEventListener('change',updateSummary);updateSummary();
 const submitButton=el('button','button wide','ルームをつくる ↗');submitButton.type='submit';form.append(submitButton);form.addEventListener('submit',async e=>{e.preventDefault();const data=new FormData(form),selectedEvent=data.get('eventGame');submitButton.disabled=true;try{await submit(data.get('name'),{eventGame:selectedEvent||undefined,eventOptions:{roundLimit:['WHO','STORY','TIER'].includes(selectedEvent)?1:3},mode:data.get('mode'),depth:data.get('depth'),category:data.get('category'),rounds:Number(data.get('rounds')),autoReveal:check.checked});}finally{submitButton.disabled=false;}});screen.append(form);return screen;
}
export function joinScreen({code='',submit,back}){
 const screen=el('div','screen narrow join-screen');screen.append(button('← ホーム',back,'quiet-button'),title('JOIN THE CONVERSATION',code?`ROOM ${code}`:'みんなのルームへ。',code?'名前を入れたら、会話の輪へ。':'ホストの4桁コードと、あなたの名前だけ。'));
 const form=el('form');const room=input('code','5192',code);room.inputMode='numeric';room.pattern='[0-9]{4}';room.maxLength=4;room.required=true;room.autocomplete='off';const name=input('name','ニックネーム');name.required=true;name.maxLength=20;name.autocomplete='nickname';form.append(field('ルームコード',room),field('あなたの名前',name),el('p','small muted','登録は不要です。同じ端末から戻ると、参加情報を引き継ぎます。'));
 const enter=el('button','button wide','参加する ↗');enter.type='submit';form.append(enter);form.addEventListener('submit',async e=>{e.preventDefault();enter.disabled=true;await submit(room.value,name.value);enter.disabled=false;});screen.append(form,logo('large'));return screen;
}
