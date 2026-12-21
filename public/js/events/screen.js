import {formatScaleValue} from '../scale.js';
import {el,button,title,labeledSelect} from '../dom.js';import {invitation} from '../lobby.js';
import {individualInput,individualResults} from './individual.js';import {guessingScreen} from './guessing.js';import {teamInput,teamResults,teamRoster} from './teams.js';import {eventHostControls,eventSettings} from './host.js';import {eventQuestionEditor} from './editor.js';import {createTierBoard,createTierComparison} from './tier.js?v=tier-board-v9';
import {ratingScreen,ratingRoundLimit,updateRatingReveal} from './rating.js?v=rating-history-v1';
export function eventScreen(props){
 const {state,send,draft={},leave}=props,e=state.event,host=state.selfId===state.hostId,screen=el('div',`screen narrow event-screen${e.gameId==='RATING'?' rating-screen':''}`);screen.dataset.game=e.gameId;screen.dataset.phase=e.phase;
 const ruleText=e.gameId==='HONNE'?'一人ずつ答えを話してみましょう。話したくない質問はパスしてOK。相手の答えを否定せず、違う価値観も楽しみます。':e.gameId==='TIER'?'全員のTier表を公開して、違いを話します。正解はありません。':e.gameId==='BOUNDARY'&&e.question?.scale?`${e.question.scale.min}〜${e.question.scale.max}${e.question.scale.unit}で回答し、締切後に匿名分布を見ます。名前と数値は紐づけて公開しません。自分の数値を話すかは自由。`:e.rule;
 const privacyText=e.gameId==='HONNE'?'回答内容は入力・保存しません。話す範囲は自分で決められます。':e.gameId==='TIER'?'回答は公開まで本人にだけ表示されます。':'話したくないことはパスできます。ルームは未使用24時間、終了後1時間で削除対象。';
 const rating=e.gameId==='RATING',practice=rating&&e.options.practice===true;
 if(rating)screen.dataset.ratingRound=e.roundId;
 const top=el('div','game-top');
 if(practice)top.append(el('p','eyebrow','ひとりで鑑賞練習'));
 else top.append(el('p','eyebrow',`ROOM ${state.code} / ${rating?'一流格付けチェック':'イベントゲーム'}`),button('招待',()=>invitation(state),'quiet-button'));
 screen.append(top);
 if(e.gameId==='HONNE'&&e.question)screen.append(el('p','eyebrow honne-category',e.question.category||'本音トーク'));
 if((!rating&&!(e.gameId==='HONNE'&&e.phase==='TALK'))||e.phase==='RULES')screen.append(rating?title('UNITY MIX',e.name):title(e.name,e.question?.prompt||e.name));
 if(!rating&&!(e.gameId==='TIER'&&e.phase==='ANSWER'))screen.append(el('p','event-rule',ruleText),el('p','small muted',privacyText));
 if(rating&&e.phase==='RULES'&&!practice)screen.append(el('p','small muted rating-privacy','選んだ部屋は回答締切後、正解は扉が開いた後に公開されます。'));
 const motion=el('input');motion.type='checkbox';motion.checked=localStorage.getItem('mix-reduce-motion')==='true';motion.addEventListener('change',()=>{localStorage.setItem('mix-reduce-motion',String(motion.checked));document.body.classList.toggle('reduce-motion',motion.checked);});const m=el('label','check-field');m.append(motion,el('span','','動きを減らす'));if(e.gameId==='TIER'){const display=el('details','event-display-settings');display.append(el('summary','','表示設定'),m);screen.append(display);}else if(rating)top.append(m);else screen.append(m);
 if(['WHO','STORY'].includes(e.gameId))screen.append(el('p','small muted',`10〜20分で会話するため、匿名回答はランダムに最大${e.options.itemLimit??(e.gameId==='STORY'?4:6)}件を公開します。他の回答は本人だけに表示。司会は開始前に件数を変更できます。`));
 const self=state.players.find(p=>p.id===state.selfId);if(!self.ready&&e.phase!=='FINAL')screen.append(button('次のラウンドの準備OK',()=>send('ready',{ready:true}),'button secondary'));
 const progress=el('p','event-status');progress.id='event-status';progress.setAttribute('role','status');const timer=el('p','event-timer');timer.id='event-timer';const sent=el('p','small muted');sent.id='event-send-status';sent.setAttribute('role','status');
 if(rating){const strip=el('div','rating-round-status');strip.append(progress,timer);screen.append(strip,sent);}else screen.append(progress,timer,sent);
 if(e.gameId==='RATING'){
  screen.append(ratingScreen({state,send,draft}));
  if(e.phase==='RULES'&&host){
   const {difficulty,category}=e.options;
   const matches=(value,filter)=>!filter||filter==='すべて'||value===filter;
   const qs=(e.questions||[]).filter(q=>q.game===e.gameId&&q.enabled&&matches(q.difficulty,difficulty)&&matches(q.category,category)&&!e.used?.includes(q.id));
   const preview=el('p','rating-question-preview');
   preview.id='rating-question-preview';
   preview.setAttribute('aria-live','polite');
   const showQuestion=id=>{
    const selected=qs.find(q=>q.id===id);
    draft.ratingQuestionId=selected?.id||'';
    preview.textContent=selected?selected.prompt:qs.length?`条件に合う未出題の${qs.length}問から選びます。`:'';
   };
   showQuestion(draft.ratingQuestionId);
   const sel=labeledSelect('今回のお題',[['','おまかせ'],...qs.map(q=>[q.id,`${q.category||'鑑定'} · ${q.prompt}`])],draft.ratingQuestionId,showQuestion);
   sel.className+=' rating-question-picker';
   const select=sel.querySelector('select');
   select.name='event-question';
   select.setAttribute('aria-describedby',preview.id);
   const start=button(practice?'鑑賞練習を始める →':'鑑定を始める →',()=>send('event_begin',{questionId:select.value||undefined}),'button wide');
   start.disabled=qs.length===0;
   screen.append(eventSettings(props),sel,preview);
   if(!qs.length)screen.append(el('p','room-notice','条件に合うお題がありません。ジャンルや難易度の設定を変更してください。'));
   screen.append(start);
  }
  if(e.phase==='FINAL'&&host)screen.append(button(practice?'もう一度練習する':'待合室へ戻る',()=>send('again'),'button secondary'));
 }else if(e.phase==='RULES'){
  screen.append(el('h2','','ルール説明'),el('p','',`ラウンド ${e.roundIndex+1} / ${e.options.roundLimit}。対面の会話を中心に、10〜20分を目安に遊びます。`),teamRoster(state));
  if(host){const qs=e.questions.filter(q=>q.game===e.gameId&&q.enabled&&(!e.options.difficulty||e.options.difficulty==='すべて'||q.difficulty===e.options.difficulty)&&!e.used?.includes(q.id));const sel=labeledSelect('今回のお題',[['','おまかせ'],...qs.map(q=>[q.id,q.prompt])],'');sel.querySelector('select').name='event-question';screen.append(sel,eventSettings(props),eventQuestionEditor(props),button('回答・相談を始める',()=>send('event_begin',{questionId:sel.querySelector('select').value||undefined}),'button wide'));}else screen.append(el('p','muted','司会がルールを説明し、開始します。'));
 }else if(['ANSWER','CONSULT'].includes(e.phase)){
  if(!e.participating){const hasNextRound=(e.roundIndex||0)+1<(e.options?.roundLimit||1);screen.append(el('p','',hasNextRound?'このラウンドは進行中です。公開後の話し合いに参加し、次のラウンドから回答できます。':'この1ラウンドには途中参加できません。公開後の話し合いには参加できます。'))}
  else if(e.ownAnswer){screen.append(el('h2','answer-saved',e.ownAnswer.skip?'パスを受理しました':e.ownAnswer.teamSubmitted?'チーム代表が提出しました':'回答を受理しました'),el('p','','公開までスマートフォンを置いて、話して待ちましょう。'));
   if(e.gameId==='TIER'){
    if(e.ownAnswer.skip)screen.append(el('p','small muted','今回はパスしました。ほかの参加者の回答公開を待っています。'));
    else if(e.ownAnswer.value&&e.question?.items?.length){const value=e.ownAnswer.value;const board=createTierBoard({items:e.question.items,initial:value.tiers||value,disabled:true});screen.tierBoardController=board;screen.append(board.element);}
    else screen.append(el('p','small muted','回答は受理されています。公開までお待ちください。'));
   }else if(e.gameId==='HONNE'&&e.ownAnswer.value===true){screen.append(el('p','small muted event-saved-value','話したことを記録しました。みんなの会話が終わるまでお待ちください。'));}else if(e.ownAnswer.value!==undefined){const v=e.ownAnswer.value;let readable='回答を受理しました。';if(Array.isArray(v))readable=v.map(id=>e.question.choices?.find(c=>c.id===id)?.label||String(id)).join(' → ');else if(typeof v==='string'||typeof v==='number')readable=e.gameId==='BOUNDARY'?formatScaleValue(e.question,v):String(v);else if(v&&typeof v==='object')readable=[v.title||v.name,v.text||v.concept].filter(part=>typeof part==='string').join('\n')||'回答を受理しました。';screen.append(el('p','small muted event-saved-value',readable));}}
  else if(e.gameId==='HONNE'){screen.append(el('p','small muted','一人ずつ話したら「話した」を押してください。全員の操作後、司会が次の質問へ進めます。話したくない場合はパスできます。'),button('話した',()=>send('event_answer',{value:true}),'button wide'),button('今回はパス',()=>send('event_answer',{skip:true}),'quiet-button'));}
  else if(e.gameId==='TIER'&&e.question?.items?.length){const board=createTierBoard({items:e.question.items,onSubmit:value=>send('event_answer',{value})});screen.tierBoardController=board;screen.append(board.element,button('今回はパス',()=>send('event_answer',{skip:true}),'quiet-button'));}
  else if(e.gameId==='TIER')screen.append(el('p','room-notice','Tier表を読み込めませんでした。接続を確認して、再接続してください.'));
  else{const submit=button('回答を送る',()=>send('event_answer',{value:draft.value}),'button wide');submit.id='event-submit';screen.append(['QUEST','CAFE'].includes(e.gameId)?teamInput(state,send,draft,submit):individualInput(e,draft,submit));screen.append(submit);screen.append(button('今回はパス',()=>send('event_answer',{skip:true}),'quiet-button'));}
 }else if(e.phase==='CLOSED')screen.append(el('p','','締切になりました。司会が内容を確認して公開します。未回答者がいても進行できます。'));
 else if(['GUESS','GUESS_CLOSED','SOLUTION'].includes(e.phase))screen.append(guessingScreen(state,send,draft));
 else if(e.phase==='TALK'){if(e.gameId==='HONNE'){const card=el('section','talk-prompt');card.append(el('p','eyebrow',e.question.category||'本音トーク'),el('h2','',e.question.prompt),el('p','',e.question.talkPrompt));if(e.question.followUps?.length){card.append(el('h3','','もう少し聞いてみるなら'));const list=el('ul','');for(const item of e.question.followUps)list.append(el('li','',item));card.append(list);}screen.append(card,el('p','','話したくないことはパスしてOK。相手の話を否定せず、聞くことも楽しみましょう。'));}else if(e.gameId==='TIER'&&e.result)screen.append(createTierComparison({items:e.question.items,boards:e.result.boards,summary:e.result,participants:state.players,participantCount:e.participantCount,prompt:e.question.prompt}));else if(e.result)screen.append(['QUEST','CAFE'].includes(e.gameId)?teamResults(state,send):individualResults(e,state));screen.append(el('section','talk-prompt',e.question.talkPrompt),el('p','','スマートフォンを置いて会話しましょう。正解・不正解をつけず、違いを楽しみます。'));}
 else if(e.phase==='FINAL'){screen.append(el('h2','','今日はここまで。'),el('p','',`公開したラウンド：${e.completed}。印象に残った話をもう一度。`));if(host)screen.append(button('待合室へ戻る',()=>send('again'),'button secondary'));}
 if(host&&(!practice||['ANSWER','CONSULT','CLOSED'].includes(e.phase)))screen.append(eventHostControls(props));screen.append(button(practice?'鑑賞練習から退出':'ルームから退出',leave,'quiet-button'));return screen;
}
export function updateEventScreen(state,offset){const e=state.event,votes=document.querySelector('#guess-progress');if(votes&&e.guess)votes.textContent=`予想済み ${e.guess.voteCount}人。回答者情報は正解公開後に表示されます。`;const n=document.querySelector('#event-status'),timer=document.querySelector('#event-timer');if(n){
 const rating=e.gameId==='RATING';
 const progress=rating&&e.phase==='FINAL'?`公開済み ${e.completed}問`:`ラウンド ${e.roundIndex+1} / ${rating?ratingRoundLimit(e):e.options.roundLimit}　回答 ${e.answeredCount} / ${e.participantCount}${['QUEST','CAFE'].includes(e.gameId)?'チーム':'人'}`;
 if(n.textContent!==progress)n.textContent=progress;
 }if(timer){const remaining=e.gameId==='RATING'&&!e.deadlineAt?'':e.deadlineAt?`締切まで ${Math.max(0,Math.ceil((e.deadlineAt-Date.now()-offset)/1000))}秒`:['ANSWER','CONSULT','RULES'].includes(e.phase)?'締切前の回答は他の人に公開しません（カフェ下書きは同チームに共有）。':'スマートフォンを置いて、話す時間に。';if(timer.textContent!==remaining)timer.textContent=remaining;}if(e.gameId==='RATING')updateRatingReveal(state,offset);}
