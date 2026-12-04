import {el,button} from '../dom.js';

const LABELS=['一流','二流','三流','四流','映す価値なし'];
const institutionNames={
 'The Metropolitan Museum of Art':'メトロポリタン美術館',
 'Rijksmuseum, Amsterdam':'アムステルダム国立美術館',
};
const institutionName=name=>Object.hasOwn(institutionNames,name)?institutionNames[name]:name;
export const ratingCategories=Object.freeze(['オランダ絵画','ヨーロッパ絵画','日本の版画']);
let cssRequested=false;
function styles(){if(cssRequested||typeof document==='undefined')return;cssRequested=true;const link=el('link');link.rel='stylesheet';link.href='/js/events/rating.css?v=rating-history-v1';document.head.append(link);}
function options(question){return ['A','B'].map(key=>{const value=question?.choices?.[key]||{};return{key,label:String(value.label||`選択肢 ${key}`),asset:String(value.asset||''),preview:value.preview,alt:String(value.alt||value.label||`選択肢 ${key}`),work:value.work};});}
function imageCard(choice,selected,disabled,onSelect,{blind=false}={}){const card=button('',()=>onSelect(choice.key),`rating-choice${blind?' rating-choice-blind':''}`);card.type='button';card.disabled=disabled;card.setAttribute('aria-pressed',String(selected));if(selected)card.className+=' is-selected';card.append(el('span','rating-choice-letter',choice.key));if(choice.asset){const image=el('img','rating-choice-image');image.src=choice.asset;image.alt=choice.alt;image.loading='eager';image.addEventListener('load',()=>{if(image.naturalWidth>0&&image.naturalHeight>0)image.style.aspectRatio=`${image.naturalWidth} / ${image.naturalHeight}`;});image.addEventListener('error',()=>{image.hidden=true;card.className+=' rating-image-unavailable';});card.append(image);}else{const visual=el('div','rating-choice-art',choice.key==='A'?'✦':'◈');visual.setAttribute('aria-hidden','true');card.append(visual);}card.append(el('span','rating-choice-label',choice.label));return card;}
const galleryStates = new WeakMap();

function artworkImage(choice, className, onStatus, defer=false) {
 const image = el('img', className);
 const unavailable = el('span', 'rating-work-unavailable', '画像を読み込めませんでした');
 unavailable.hidden = true;
 image.alt = choice.alt;
 image.addEventListener('load', () => {
  image.hidden = false;
  unavailable.hidden = true;
  onStatus?.('ready');
 });
 image.addEventListener('error', () => {
  image.hidden = true;
  unavailable.hidden = false;
  onStatus?.('failed');
 });
 const load = () => { if(!image.getAttribute('src'))image.src=choice.asset; };
 if(defer)image.hidden=true;
 else image.src=choice.asset;
 return {image, unavailable, load, retry() {
  unavailable.hidden = true;
  image.removeAttribute('src');
  image.src = choice.asset;
 }};
}

function workDetails(work, fallback) {
 const details = el('figcaption', 'rating-work-details');
 details.append(el('h3', 'rating-work-title', work?.displayTitle || work?.title || fallback));
 if (work) {
  const facts = el('ul', 'rating-work-facts');
  for (const value of [work.displayCreator || work.creator, work.displayDate || work.date, institutionName(work.institution)]) {
   if (value) facts.append(el('li', '', value));
  }
  details.append(facts);
 }
 return details;
}

function artworkViewer(choices, draft) {
 const settings = galleryStates.get(draft) || {index:0, opener:0, scale:1, open:false, pan:[null,null]};
 galleryStates.set(draft, settings);
 const dialog = el('dialog', 'rating-gallery');
 dialog.setAttribute('aria-label', '作品を見比べる');
 const header = el('div', 'rating-gallery-header');
 const close = button('閉じる', () => dialog.close(), 'rating-gallery-control');
 close.autofocus = true;
 header.append(el('h3', '', '作品を見比べる'), close);
 const controls = el('div', 'rating-gallery-controls');
 const group = el('div', 'rating-gallery-tabs');
 group.setAttribute('role', 'group');
 group.setAttribute('aria-label', '表示する作品');
 const frame = el('div', 'rating-gallery-frame');
 frame.setAttribute('role', 'group');
 frame.setAttribute('aria-label', '拡大した作品をスクロールして見る');
 const detailStatus=['loading','loading'];
 const works = choices.map((choice,index) => artworkImage(choice, 'rating-gallery-image', status => {
  detailStatus[index]=status;
  if (dialog.open && settings.index === index)refresh();
 }, true));
 const previews = choices.map(choice => {
  if(!choice.preview)return null;
  const img=el('img','rating-gallery-preview');
  img.alt='';
  return img;
 });
 const caption = el('p', 'rating-gallery-caption');
 caption.setAttribute('aria-live', 'polite');

 const refresh = () => {
  works[settings.index].load();
  const status=detailStatus[settings.index];
  const preview=previews[settings.index];
  if(preview&&status!=='ready'&&!preview.getAttribute('src'))preview.src=choices[settings.index].preview;
  reload.hidden=status!=='failed';
  zoom.disabled=status!=='ready';
  frame.setAttribute('aria-busy',String(status==='loading'));
  const {naturalWidth, naturalHeight} = works[settings.index].image;
  const ratio = naturalWidth && naturalHeight ? naturalWidth / naturalHeight : 1;
  frame.style.setProperty('--rating-image-ratio', String(ratio));
  const enlarged=settings.scale>1;
  frame.style.setProperty('--rating-zoom', String(settings.scale));
  frame.dataset.enlarged = String(enlarged);
  frame.tabIndex = enlarged ? 0 : -1;
  zoom.textContent = enlarged ? '全体を表示' : '細部を拡大';
  fineZoom.hidden = !enlarged;
  fineZoom.disabled = status!=='ready';
  fineZoom.textContent = settings.scale===4 ? '2倍に戻す' : 'さらに拡大';
  for (const [index, tab] of tabs.entries()) {
   tab.setAttribute('aria-pressed', String(index === settings.index));
   works[index].image.parentElement.hidden = index !== settings.index;
   if(previews[index])previews[index].hidden=detailStatus[index]==='ready';
  }
  const choice = choices[settings.index];
  caption.textContent = choice.work ? `${choice.key}　${choice.work.displayTitle || choice.work.title}` : `作品${choice.key}`;
  if (enlarged) {
   const [x,y] = settings.pan[settings.index] || [.5,.5];
   frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) * x;
   frame.scrollTop = (frame.scrollHeight - frame.clientHeight) * y;
  }
 };
 frame.addEventListener('scroll', () => {
  if (settings.scale===1 || !dialog.isConnected || !dialog.open) return;
  const x = frame.scrollWidth - frame.clientWidth;
  const y = frame.scrollHeight - frame.clientHeight;
  settings.pan[settings.index] = [x>0?frame.scrollLeft/x:.5,y>0?frame.scrollTop/y:.5];
 });
 const tabs = choices.map((choice, index) => button(choice.key, () => {
  settings.index = index;
  refresh();
 }, 'rating-gallery-control'));
 const zoom = button('細部を拡大', () => {
  settings.scale = settings.scale===1 ? 2 : 1;
  if (settings.scale===1) settings.pan[settings.index] = null;
  refresh();
 }, 'rating-gallery-control');
 const fineZoom = button('さらに拡大', () => {
  settings.scale = settings.scale===2 ? 4 : 2;
  refresh();
 }, 'rating-gallery-control');
 const reload = button('拡大画像を再読み込み', () => {
  detailStatus[settings.index]='loading';
  works[settings.index].retry();
  refresh();
 }, 'rating-gallery-control');
 group.append(...tabs);
 const zoomControls=el('div','rating-gallery-zoom');
 fineZoom.hidden=true;
 zoomControls.append(fineZoom,zoom);
 controls.append(group, zoomControls);
 reload.hidden=true;
 for (const [index,{image, unavailable}] of works.entries()) {
  const view = el('div', 'rating-gallery-view');
  if(previews[index])view.append(previews[index]);
  view.append(image, unavailable);
  frame.append(view);
 }
 dialog.append(header, controls, frame, caption, reload);

 const open = () => {
  settings.open = true;
  dialog.showModal();
  refresh();
 };
 dialog.addEventListener('close', () => {
  if (!dialog.isConnected) return;
  settings.open = false;
  dialog.parentElement.querySelector(`[data-rating-work="${choices[settings.opener].key}"]`)?.focus();
 });
 if (settings.open) queueMicrotask(() => {
  if (dialog.isConnected) open();
 });
 return {dialog, open(index) {
  settings.index = index;
  settings.opener = index;
  open();
 }};
}

function artworkPair(root, question, draft, {answer, selected, correct} = {}) {
 const choices = options(question);
 if (!choices.every(choice => choice.asset)) return;
 const viewer = artworkViewer(choices, draft);
 const pair = el('div', 'rating-work-pair');
 const images = [];
 const votes = [];
 const status = ['loading','loading'];
 const message = el('p', 'rating-image-status');
 message.setAttribute('role', 'status');
 const retry = button('画像を再読み込み', () => {
  for (const [index,image] of images.entries()) {
   if (status[index]!=='failed') continue;
   status[index]='loading';
   image.retry();
  }
  updateImageStatus();
 }, 'rating-image-retry quiet-button');
 const updateImageStatus = () => {
  const failed=status.includes('failed');
  const ready=status.every(value=>value==='ready');
  message.textContent=failed?'作品画像を読み込めませんでした。':answer&&!ready?'作品画像を読み込んでいます。':'';
  retry.hidden=!failed;
  for(const vote of votes){
   const disabled=Boolean(selected)||!ready;
   if(vote.dataset.pendingDisabled!==undefined)vote.dataset.pendingDisabled=String(disabled);
   else vote.disabled=disabled;
  }
 };
 for (const [index, choice] of choices.entries()) {
  const work = el('figure', 'rating-work');
  const right=correct===choice.key;
  if(right)work.className+=' is-correct';
  const inspect = button('', () => viewer.open(index), 'rating-work-open');
  inspect.dataset.ratingWork = choice.key;
  inspect.setAttribute('aria-label', `作品${choice.key}を拡大`);
  inspect.setAttribute('aria-description', choice.alt);
  inspect.setAttribute('aria-haspopup', 'dialog');
  const label = el('span', 'rating-work-letter', right?`${choice.key} 正解`:choice.key);
  const icon = el('span', 'rating-work-expand');
  icon.setAttribute('aria-hidden', 'true');
  const asset=artworkImage({...choice,asset:choice.preview||choice.asset}, 'rating-work-image', value => {
   status[index]=value;
   updateImageStatus();
  });
  images.push(asset);
  const {image, unavailable}=asset;
  inspect.append(image, unavailable, label, icon);
  work.append(inspect);
  if (answer) {
   const picked = selected === choice.key;
   const choose = button(picked ? `${choice.key}を選択済み` : `${choice.key}を選ぶ`, () => {
    if (!selected&&status.every(value=>value==='ready'))answer(choice.key);
   }, 'rating-work-vote');
   choose.setAttribute('aria-pressed', String(picked));
   votes.push(choose);
   work.append(choose);
  } else if (correct) {
   work.append(workDetails(choice.work, choice.label));
  }
  pair.append(work);
 }
 updateImageStatus();
 root.append(pair, message, retry, viewer.dialog);
}

function officialRecords(question, sources) {
 const section = el('section', 'rating-records');
 section.append(el('h3', '', '作品の公式記録'));
 const list = el('ul');
 for (const choice of options(question)) {
  const work = choice.work;
  if (!work?.recordUrl) continue;
  const item = el('li', 'rating-record');
  const institution=institutionName(work.institution);
  const link = el('a', '', `${choice.key}　${institution}`);
  link.href = work.recordUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', `作品${choice.key}、${institution}の公式記録（新しいタブ）`);
  item.append(link);
  const source = sources?.[choice.key]||question.choices?.[choice.key]?.provenance;
  const credit = [work.accession, source?.license].filter(Boolean).join(' · ');
  if (credit) item.append(el('p', 'rating-record-credit', credit));
  const catalogueTitle = work.displayTitle && work.displayTitle !== work.title ? work.title : '';
  const catalogueCreator = work.displayCreator && work.displayCreator !== work.creator ? work.creator : '';
  const catalogueDate = work.displayDate && work.displayDate !== work.date ? work.date : '';
  const catalogue = [catalogueTitle, catalogueCreator, catalogueDate].filter(Boolean).join(' · ');
  if (catalogue || source?.attribution) {
   const attribution = el('details', 'rating-record-attribution');
   attribution.append(el('summary', '', catalogue?'原題・画像クレジット':'画像のクレジット'), el('p', 'rating-record-credit', catalogue||source.attribution));
   item.append(attribution);
  }
  list.append(item);
 }
 section.append(list);
 return section;
}

function explanationCard(text,heading='鑑賞の手がかり'){
 const card=el('article','rating-explanation');
 card.append(el('h3','',heading),el('p','',text));
 return card;
}

function exhibitionReview(exhibits){
 const section=el('section','rating-exhibition-review');
 section.append(el('h3','rating-section-title','鑑賞した作品'));
 for(const [index,exhibit] of exhibits.entries()){
  const item=el('details','rating-exhibit-review');
  const summary=el('summary','');
  const titles=[...new Set(options(exhibit).map(choice=>choice.work?.displayTitle||choice.work?.title||choice.label))];
  summary.append(el('span','rating-exhibit-index',`第${index+1}問`),el('span','rating-exhibit-titles',titles.join(' ／ ')));
  item.append(summary);
  item.addEventListener('toggle',()=>{
   if(!item.open||item.querySelector('.rating-exhibit-body'))return;
   const body=el('div','rating-exhibit-body');
   body.append(el('p','rating-exhibit-prompt',exhibit.prompt),el('p','rating-exhibit-answer',`正解は ${exhibit.correct}。`));
   artworkPair(body,exhibit,{},{correct:exhibit.correct});
   if(exhibit.explanation)body.append(explanationCard(exhibit.explanation));
   body.append(officialRecords(exhibit));
   item.append(body);
  });
  section.append(item);
 }
 return section;
}

function questionNotice(question){return typeof question?.practiceNotice==='string'?question.practiceNotice:'';}
function rankName(row){return row.rankLabel||LABELS[Math.min(LABELS.length-1,Math.max(0,row.rankIndex||0))]||'一流';}
function standingsList(rows,selfId){const list=el('ol','rating-standings');for(const [index,row]of [...(rows||[])].sort((a,b)=>(a.place??999)-(b.place??999)).entries()){const item=el('li',`rating-standing rank-${Math.min(4,row.rankIndex||0)}${row.playerId===selfId?' is-self':''}`);item.append(el('span','rating-place',String(row.place??index+1).padStart(2,'0')),el('span','rating-standing-name',row.name||'参加者'),el('span','rating-rank-label',rankName(row)),el('span','rating-score',`${row.correct??0} / ${row.total??0} 正解`));list.append(item);}return list;}
function waitingRoom(title,names,count,side){const room=el('section',`rating-waiting-room rating-room-${side.toLowerCase()}`);room.append(el('p','rating-room-kicker',`${side} ROOM`),el('h3','',title),el('p','rating-room-count',`${count??names.length}人`));const list=el('ul','rating-room-list');for(const entry of names){const name=typeof entry==='string'?entry:entry.name||'参加者';list.append(el('li','rating-room-person',name));}if(!names.length)list.append(el('li','rating-room-empty','まだ誰もいません'));room.append(list);return room;}
function revealElapsed(state,event,serverNow=Number(state.serverTime)){
 const startedAt=Number(event.revealStartedAt);
 if(!Number.isFinite(startedAt)||!Number.isFinite(serverNow))return 0;
 const endAt=Number(event.revealAt),duration=Number.isFinite(endAt)&&endAt>startedAt?endAt-startedAt:6500;
 return Math.max(0,Math.min(duration,serverNow-startedAt));
}
function revealBeat(elapsed){if(elapsed<1800)return{key:'approach',line:'足音が近づく…'};if(elapsed<3900)return{key:'hold',line:'扉の前で、気配が止まる。'};if(elapsed<5700)return{key:'touch',line:'ノブに手がかかった…'};return{key:'silence',line:'最後の一瞬まで、まだ分からない。'};}
export function updateRatingReveal(state,offset=0,root=document){
 const event=state?.event;if(event?.gameId!=='RATING'||event.phase!=='REVEAL'||event.options?.practice)return;
 const stage=root.querySelector?.('.rating-theater');if(!stage)return;
 const beat=revealBeat(revealElapsed(state,event,Date.now()+offset));
 if(stage.dataset.beat===beat.key)return;
 stage.dataset.beat=beat.key;stage.parentElement.dataset.revealBeat=beat.key;
 const line=stage.querySelector('.rating-suspense');if(line)line.textContent=beat.line;
}
function resultDoors(correct){
 const stage=el('div','rating-theater rating-result-theater');stage.setAttribute('aria-label',`${correct}の部屋が正解`);
 stage.append(el('p','rating-kicker','THE REVEAL'),el('p','rating-suspense','正解の扉が開く。'));
 const doors=el('div','rating-doors');
 for(const key of ['A','B']){
  const isCorrect=key===correct;
  const doorway=el('div','rating-doorway');
  const door=el('div',`rating-door rating-door-${key.toLowerCase()} ${isCorrect?'is-open':'is-closed'}`);
  door.setAttribute('aria-label',isCorrect?`${key}の部屋、正解。扉が開きました。`:`${key}の部屋、不正解。扉は閉じています。`);
  door.append(el('span','rating-door-letter',`${key} ROOM`),el('span','rating-door-mark',isCorrect?'✧':'◇'),el('span','rating-door-caption',isCorrect?'正解':'こちらではありません'));
  if(isCorrect){
   const light=el('div','rating-open-doorway');
   light.setAttribute('aria-hidden','true');
   light.append(el('span','',`${key} ROOM`),el('strong','','正解'));
   doorway.append(light);
  }
  doorway.append(door);
  doors.append(doorway);
 }
 stage.append(doors);
 return stage;
}

export function ratingRoundLimit(event) {
 const requested = event.options?.roundLimit ?? 3;
 if (!Number.isInteger(event.remainingQuestions)) return requested;
 const started = (event.roundIndex || 0) + (event.phase === 'RULES' ? 0 : 1);
 return Math.min(requested, started + event.remainingQuestions);
}

export function ratingScreen({state,send,draft={}}){
 styles();const e=state.event,q=e.question||{},host=state.selfId===state.hostId;
 const historical=q.kind==='historical-art'||e.phase==='FINAL'&&e.exhibits?.length,practice=e.options?.practice===true;
 const root=el('section','rating-game');root.dataset.phase=e.phase;if(historical)root.dataset.exhibition='historical';root.setAttribute('aria-label','一流格付けチェック');
 if(!['RULES','FINAL'].includes(e.phase)&&(e.categoryLabel||q.category))root.append(el('p','rating-eyebrow',e.categoryLabel||q.category));
 if(e.phase==='RULES'){
  const panel=el('article','rating-panel');
  panel.append(el('h2','',practice?'ひとりで鑑賞練習':'二つの作品を、見比べる。'),
   el('p','','美術館などが公開する作品画像を見比べ、作者や制作時期を見分ける手がかりを探します。'),
   el('p','',practice?'AかBを選び、正解と二つの作品の背景を確かめましょう。':'AとBを見比べ、お題に合うと思う方を選択します。締切後に選んだ部屋へ進み、正解の扉が開くと作品名と解説を読めます。'),
   el('p','rating-note','正解数とゲーム内の格付けは最後に発表します。'));
  root.append(panel);
  if(host){
   const settings=el('section','rating-host-settings');
   settings.append(el('p','',`${ratingRoundLimit(e)}問 · 1問 ${e.options?.seconds||45}秒`));
   root.append(settings);
  }else root.append(el('p','rating-muted','司会が最初の問題を選んでいます。'));
 }else if(['ANSWER','CONSULT'].includes(e.phase)){
  const notice=questionNotice(q);if(notice)root.append(el('p','rating-note',notice));
  root.append(el('h1','rating-prompt',q.prompt||'二つを比べ、このお題に合うと思う方を選んでください。'));
  const locked=Boolean(e.ownAnswer),selected=e.ownAnswer?.value?.choice;
  const pick=key=>send('event_answer',{value:{choice:key}});
  if(historical)artworkPair(root,q,draft,{answer:e.participating!==false&&!e.ownAnswer?.skip?pick:null,selected});
  else {
   const choices=el('div','rating-choice-grid');
   for(const choice of options(q))choices.append(imageCard(choice,selected===choice.key,locked||e.participating===false,pick,{blind:true}));
   root.append(choices);
  }
  if(e.participating===false)root.append(el('p','rating-nudge','この問題は鑑賞できます。回答には次のラウンドから参加できます。'));
  else if(locked){
   const confirmation=e.ownAnswer.skip?'今回はパスしました。':practice?'選択を受け付けました。':'選択を受け付けました。みんなの回答がそろうまでお待ちください。';
   root.append(el('p','rating-locked',confirmation));
   if(selected)root.append(el('p','rating-private-pick',`あなたは ${selected} の部屋へ。`));
  }else{
   if(!historical)root.append(el('p','rating-nudge','選択は公開まで他の人には見えません。'));
   if(!practice)root.append(button('今回はパス',()=>send('event_answer',{skip:true}),'quiet-button rating-pass'));
  }
 }else if(e.phase==='CLOSED'){
  const names=e.waitingRooms||{};const distribution=e.distribution||{};
  root.append(el('h2','rating-section-title',practice?'答えを確かめる':'扉の前で、結果を待つ。'));
  if(practice){
   const choice=e.ownAnswer?.value?.choice;
   if(choice)root.append(el('p','rating-private-pick',`あなたの選択は ${choice}。`));
  }else{
   const rooms=el('div','rating-waiting-grid');rooms.append(waitingRoom('Aの部屋',names.A||[],distribution.A,'A'),waitingRoom('Bの部屋',names.B||[],distribution.B,'B'));root.append(rooms);
  }
  if(!host)root.append(el('p','rating-muted','司会が発表を始めるまで、部屋でお待ちください。'));
  if(historical)artworkPair(root,q,draft);
 }else if(e.phase==='REVEAL'&&practice){
  const pending=el('h2','rating-section-title','正解を確認しています。');
  pending.setAttribute('role','status');
  root.append(pending);
  if(historical)artworkPair(root,q,draft);
 }else if(e.phase==='REVEAL'){
 const elapsed=revealElapsed(state,e),beat=revealBeat(elapsed);root.className+=' is-revealing';root.dataset.revealBeat=beat.key;
  const stage=el('div','rating-theater');stage.dataset.beat=beat.key;stage.setAttribute('aria-live','polite');const suspense=el('p','rating-suspense',beat.line);stage.append(el('p','rating-kicker','THE REVEAL'),suspense);
  const doors=el('div','rating-doors');for(const key of ['A','B']){const door=el('div',`rating-door rating-door-${key.toLowerCase()} is-waiting`);door.setAttribute('aria-label',`${key}の部屋、発表待ち`);door.append(el('span','rating-door-letter',`${key} ROOM`),el('span','rating-door-mark','✧'),el('span','rating-door-caption','鑑定の間'));doors.append(door);}stage.append(doors);stage.append(el('p','rating-suspense-sub','二つの部屋は、まだどちらも閉じています。'));root.append(stage);
  if(historical)artworkPair(root,q,draft);
 }else if(e.phase==='FINAL'){
  root.append(el('h2','rating-section-title','最終格付け'));
  const standings=e.result?.standings||e.previousStandings;
  if(standings?.length)root.append(standingsList(standings,state.selfId));
  else root.append(el('p','rating-muted','公開済みの回答はありません。'));
  if(e.exhibits?.length)root.append(exhibitionReview(e.exhibits));
 }else if(e.phase==='TALK'){
  const notice=questionNotice(q);if(notice)root.append(el('p','rating-note',notice));
  const result=e.result||{},correct=result.correctChoice,dist=result.distribution||{};
  if(correct){
   root.append(el('h2','rating-section-title','鑑定結果'),resultDoors(correct),el('p','rating-answer-reveal',`正解は ${correct}。`));
   const personal=e.ownAnswer?.value?.choice;
   if(personal){
    const feedback=personal===correct?'あなたも正解です。':`あなたは ${personal} を選びました。`;
    root.append(el('p','rating-your-result',feedback));
   }
   if(historical)artworkPair(root,q,draft,{correct});
   else {
    const choices=el('div','rating-choice-grid rating-result-choices');
    for(const choice of options(q)){
     const card=imageCard(choice,false,true,()=>{});
     card.className+=choice.key===correct?' is-correct':' is-incorrect';
     choices.append(card);
    }
    root.append(choices);
   }
   if(result.explanation)root.append(explanationCard(result.explanation,historical?'鑑賞の手がかり':'鑑定メモ'));
   if(historical&&options(q).some(choice=>choice.work?.recordUrl))root.append(officialRecords(q,result.sources));
   else if(result.sources){
    const credits=el('details','rating-sources');
    credits.append(el('summary','','画像の出典・制作情報'));
    for(const key of ['A','B']){
     const source=result.sources[key];
     if(!source)continue;
     const row=el('div','rating-source-row');
     row.append(el('strong','',`${key}：${source.creator||source.tool||source.kind}`),el('p','',source.attribution||source.promptNote||source.license||''));
     if(source.sourceUrl){
      const link=el('a','','出典ページを確認');
      link.href=source.sourceUrl;
      link.target='_blank';
      link.rel='noopener noreferrer';
      row.append(link);
     }
     credits.append(row);
    }
    root.append(credits);
   }
   if(q.talkPrompt&&historical)root.append(el('p','rating-discussion',q.talkPrompt));
  }
  if(host)root.append(button(((e.roundIndex||0)+1>=(e.options?.roundLimit||1)||e.remainingQuestions===0)?'最終結果へ':'次の鑑定へ',()=>send('event_next'),'rating-reveal-trigger'));
  const distribution=el('div','rating-distribution');for(const key of ['A','B']){const side=el('div',`rating-distribution-side rating-room-${key.toLowerCase()}`);side.append(el('b','',`${key}を選択`),el('span','',`${dist[key]??0}人`));distribution.append(side);}if(!practice)root.append(distribution);
  if(result.standings?.length)root.append(el('h3','rating-section-title','現在のランク'),standingsList(result.standings,state.selfId));
 }else root.append(el('p','rating-muted','鑑定の準備中です。'));
 return root;
}

export const ratingRanks=Object.freeze([...LABELS]);
