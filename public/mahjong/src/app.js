import { characters, getCharacter } from './characters.js';
import { createCpuGame } from './cpu-game.js';
import { createMahjongSound } from './sound.js';
import { escape, formatPoints, portrait, renderTable } from './table-view.js';
export function createApp({ cpu = createCpuGame(), online = null, sound = createMahjongSound(), animateTurns = false, onChange = () => {} } = {}) {
  const state = { screen:'character', characterId:null, selectedIndex:null, presenting:false, mode:'cpu', view:null, onlineState:null, connection:online?.status||'idle', selectedTile:null, moment:'idle', muted:true, soundAvailable:sound.available, reducedMotion:false, tutorial:false, busy:false, error:'' };
  const changed = () => onChange(state);
  const updateMoment = view => {const previous=state.view,duplicate=previous&&previous.revision===view?.revision&&previous.phase===view?.phase;if(duplicate)return;state.moment=transitionMoment(previous,view,view?.selfSeat??0)||'idle';if(state.moment!=='idle'&&!state.muted){let cue=state.moment;if(['win','loss'].includes(cue))cue=view.result?.winType==='ron'?'ron':'tsumo';if(cue==='call'){const old=previous?.players||[],next=view?.players||[],meld=next.flatMap((player,index)=>(player.melds||[]).slice(old[index]?.melds?.length||0)).at(-1);cue=meld?.type==='chi'?'chi':['pon','kan','ankan','kakan'].includes(meld?.type)?meld.type:'call';}sound.cue(cue);}};
  const receive = view => { updateMoment(view);state.view = view; state.screen = view.phase === 'MATCH_RESULT' ? 'result' : view.phase === 'LOBBY' ? 'lobby' : 'table'; state.selectedTile = null; state.selectedIndex = null; };
  async function perform(work) { if (state.busy) return; state.busy = true; state.error = ''; changed(); try { receive(await work()); } catch (error) { state.error = error.message; } finally { state.busy = false; changed(); } }
  const app = {
    state,
    selectCharacter(id) { if (!getCharacter(id)) throw new Error('キャラクターを選択してください。'); state.characterId = id; state.screen = 'mode'; state.error = ''; changed(); },
    async selectMode(mode) { if (!state.characterId) throw new Error('キャラクターを選択してください。'); state.mode=mode; if (mode === 'online') { state.screen = 'lobby'; state.view = null; state.onlineState=online?.state||null; state.connection=online?.status||'idle'; changed(); } else if (mode === 'cpu') await perform(() => cpu.startCpuMatch(state.characterId)); else throw new Error('モードを選択してください。'); },
    setOnlineState(view) { state.mode='online';state.characterId ||= 'moka';state.onlineState=view; state.connection=online?.status||'connected';updateMoment(view);state.view=view; state.screen=view.phase==='MATCH_RESULT'?'result':view.phase==='LOBBY'?'lobby':'table'; state.selectedTile=null;state.selectedIndex=null; changed(); },
    setConnection(value) { state.connection=value; changed(); },
    setOnlineError(error) { state.error=String(error||'接続に失敗しました。'); changed(); },
    async createOnlineRoom(name) { if(!online)throw new Error('オンライン接続を準備しています。'); state.error='';state.connection='connecting';changed();await online.createRoom(name);state.connection=online.status;changed(); },
    async joinOnlineRoom(code,name) { if(!online)throw new Error('オンライン接続を準備しています。'); state.error='';state.connection='connecting';changed();await online.joinRoom(code,name);state.connection=online.status;changed(); },
    async setReady(ready) { if(!online)throw new Error('オンライン接続を準備しています。'); await perform(async()=>{await online.setReady(ready);return online.state;}); },
    async startOnlineMatch() { if(!online)throw new Error('オンライン接続を準備しています。'); await perform(async()=>{await online.start();return online.state;}); },
    async leaveRoom() { if(!online)throw new Error('オンライン接続を準備しています。'); await online.leaveRoom();state.onlineState=null;state.view=null;state.screen='mode';state.connection='idle';state.error='';changed(); },
    selectTile(tile, index = null) { state.selectedTile = tile;state.selectedIndex = index;if(!state.muted)sound.cue('tile'); changed(); },
    async discard() { const action = state.view?.legalActions?.find(a => a.type === 'discard' && String(a.tile) === String(state.selectedTile)); if (!action) throw new Error('打牌できる手牌を選択してください。'); await app.dispatch(action); },
    async dispatch(action) { if(state.mode==='online'){if(!online)throw new Error('オンライン接続を準備しています。');await perform(async()=>{await online.send(action.type,action);return online.state||state.view;});}else await perform(async () => {
      if (!animateTurns || state.reducedMotion || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        return cpu.dispatchCpuAction(action);
      }
      const frames = [];
      const final = await cpu.dispatchCpuAction(action, view => frames.push(view));
      state.presenting = true;
      try {
        for (const view of frames.slice(-5)) {
          receive(view);
          changed();
          await new Promise(resolve => setTimeout(resolve, 145));
        }
      } finally { state.presenting = false; }
      return final;
    }); },
    async continueHand() { if(state.mode==='online'){if(!online)throw new Error('オンライン接続を準備しています。');await perform(async()=>{await online.send('next');return online.state||state.view;});}else await perform(()=>cpu.continueMatch()); },
    toggleMute() { if(state.muted){state.muted=!sound.enableFromGesture();state.soundAvailable=sound.available;if(state.muted)state.error='この端末では音声を有効にできません。';else state.error='';}else{sound.disable();state.muted=true;} changed(); },
    toggleReducedMotion() { state.reducedMotion = !state.reducedMotion; changed(); },
    toggleTutorial() { state.tutorial = !state.tutorial; changed(); },
    back() { state.screen = 'character'; state.view = null; state.error = ''; changed(); }
  };
  return app;
}
export function transitionMoment(previous,next,selfSeat=next?.selfSeat??0){
  if(!previous||!next)return null;
  if(['HAND_RESULT','MATCH_RESULT'].includes(next.phase)&&!['HAND_RESULT','MATCH_RESULT'].includes(previous.phase)){
    if(next.result?.type==='win')return next.result.winner===selfSeat?'win':'loss';
    return 'result';
  }
  const oldPlayers=previous.players||[],newPlayers=next.players||[],oldOwn=oldPlayers[selfSeat],newOwn=newPlayers[selfSeat];
  if(!oldOwn||!newOwn)return null;
  if(!oldOwn.riichi&&newOwn.riichi)return 'riichi';
  if(newPlayers.some((player,index)=>(player?.melds?.length||0)>(oldPlayers[index]?.melds?.length||0)))return 'call';
  if(newPlayers.some((player,index)=>(player?.discards?.length||0)>(oldPlayers[index]?.discards?.length||0)))return 'discard';
  if((newOwn.hand?.length||0)>(oldOwn.hand?.length||0))return 'draw';
  return null;
}
function characterPicker() {
  const card = c => `<button class="character-card" data-character="${c.id}" style="--ink:${c.colors[0]};--accent:${c.colors[1]}" aria-label="${c.name}（${c.reading}）、${c.role}を選ぶ">${portrait(c)}<span class="reading">${c.reading}</span><strong>${c.name}</strong><span>${c.role}</span></button>`;
  const regulars = characters.filter(c => !c.series);
  const guests = characters.filter(c => c.series === 'cafe-guests');
  return `<div class="intro"><p class="eyebrow">UNITY · COFFEE & MAHJONG</p><h1>珈琲と、ひと局。</h1><p>四人の物語と囲む、いつもの卓。</p></div>
    <div class="roster-heading"><h2 id="screen-title">キャラクターを選ぶ</h2><a href="#cafe-guests">新しい4人を見る</a></div>
    <div class="characters">${regulars.map(card).join('')}</div>
    <section class="guest-roster" aria-labelledby="cafe-guests">
      <h2 id="cafe-guests" tabindex="-1">カフェの新しい常連</h2>
      <div class="characters">${guests.map(card).join('')}</div>
    </section>`;
}

export function renderApp(state) {
  const c = getCharacter(state.characterId), view = state.view || {};
  let content = '';
  if (state.screen === 'character') content = characterPicker();
  else if (state.screen === 'mode') content = `<div class="mode-layout"><div class="selected-character" style="--ink:${c.colors[0]};--accent:${c.colors[1]}">${portrait(c)}<h1 id="screen-title">${c.name}</h1><p>${c.greetings[0]}</p></div><div><p class="eyebrow">ひと息ついて、はじめよう</p><h2>遊び方を選ぶ</h2><button class="mode-card" data-mode="cpu"><strong>CPUと対局</strong><span>ひとりで楽しむ、東風戦</span></button><button class="mode-card" data-mode="online"><strong>友だちと対局</strong><span>4人で集まる、合言葉の卓</span></button><p class="note">4人打ちリーチ麻雀 · 25,000点持ち · 東風戦は最大12局</p></div></div>`;
  else if (state.screen === 'lobby') {
    const room=state.onlineState,players=room?.players||[],self=room?.selfSeat??0,allReady=players.length===4&&players.every(p=>p?.ready);
    const hostSeat=room?.hostSeat??0;
    content = `<h1 id="screen-title">友だちの待合室</h1><p>4人そろって、同じ卓へ。</p><p role="status">${escape({connected:'接続中',connecting:'接続しています…',authenticating:'部屋へ戻っています…',reconnecting:'再接続しています…',offline:'接続が切れました。再接続します。',idle:'ニックネームとルームコードで参加できます。'}[state.connection]||state.connection)}</p>${room?`<section class="online-room"><p>ルームコード <strong class="room-code">${escape(room.code)}</strong></p><ol class="seat-list">${[0,1,2,3].map(seat=>{const p=players[seat];return `<li>${p?`${escape(p.name)}${seat===hostSeat?' · 作成者':''} · ${p.connected?'接続中':'切断中'} · ${p.ready?'準備OK':'準備中'}`:'参加者を待っています'}</li>`;}).join('')}</ol><button data-action="ready" aria-pressed="${!!players[self]?.ready}">${players[self]?.ready?'準備を取り消す':'準備できた'}</button>${self===hostSeat?`<button data-action="start-online" ${allReady?'':'disabled'}>4人で対局開始</button>`:''}<p class="note">開始には4人全員の準備が必要です。30秒操作がないとツモ切りし、ロン・鳴きは見送ります。ルームは6時間で期限切れになり、サーバー再起動時は消える場合があります。</p></section>`:`<div id="online-lobby"><label>表示名<input name="player-name" maxlength="20" autocomplete="nickname" value="${escape(c?.name)}"></label><label>ルームコード<input name="room-code" autocomplete="off" inputmode="numeric" maxlength="4" pattern="[0-9]{4}"></label><div class="actions"><button data-action="create-room">ルームを作る</button><button data-action="join-room">ルームに参加</button></div></div>`}`;
  }
  else if (state.screen === 'table') content = renderTable(state, c);
  else if (state.screen === 'result') content = `<div class="result"><p class="eyebrow">また、この卓で。</p><h1 id="screen-title">${escape(view.result?.title || '対局終了')}</h1><ol>${(view.result?.rankings || []).map(p => `<li>${escape(p.name)} <strong>${escape(formatPoints(p.points))}点</strong></li>`).join('')}</ol><p>${escape(c?.reactions.result)}</p><button data-action="${state.mode==='online'?'leave-room':'back'}">${state.mode==='online'?'対局を終えてルームを退出':'もう一度遊ぶ'}</button></div>`;
  const canLeaveOnline=state.mode==='online'&&((state.screen==='lobby'&&state.onlineState?.phase==='LOBBY')||(state.screen==='result'&&state.onlineState?.phase==='MATCH_RESULT'));
  const canBack=state.screen!=='character'&&state.screen!=='result'&&(state.mode!=='online'||state.screen==='lobby'&&!state.onlineState);
  return `<div class="app ${state.reducedMotion ? 'reduce-motion' : ''}${state.screen==='table'?' in-match':''}" ${state.busy ? 'aria-busy="true"' : ''}><header><a href="/">Unity</a><span>珈琲と麻雀</span><div class="settings"><button data-action="mute" aria-pressed="${!!state.muted}" ${state.soundAvailable?'':'disabled'}>${state.soundAvailable?`音声 ${state.muted ? 'オフ' : 'オン'}`:'音声なし'}</button><button data-action="motion" aria-pressed="${!!state.reducedMotion}">動きを抑える</button><button data-action="tutorial" aria-expanded="${!!state.tutorial}">遊び方</button></div></header><main id="main" tabindex="-1">${canLeaveOnline?'<button class="back" data-action="leave-room">待合室から退出</button>':canBack?'<button class="back" data-action="back">キャラクター選択へ</button>':''}${state.tutorial ? '<aside class="tutorial"><h2>最初の一局</h2><p>手牌を選び「選んだ牌を切る」で打牌します。鳴きや和了は、可能なときだけ操作が表示されます。まずは揃う形を探してみましょう。配牌直後に1・9牌と字牌が9種類以上あり、まだ誰も鳴いていなければ「九種九牌」で流局できます。</p></aside>' : ''}${state.error ? `<p role="alert" class="error">${escape(state.error)}</p>` : ''}${state.busy && state.screen!=='table' ? '<p role="status">対局を準備しています…</p>' : ''}${content}</main><footer>珈琲のように、自分のペースで。<span>キャラクターの反応は対局結果に影響しません。</span></footer></div>`;
}
export function mountApp(root, options = {}) {
  let lastScreen, lastPhase, focusTileAfterRender = null;
  const app = createApp({ ...options, animateTurns:true, onChange: state => {
    const phase = state.view?.phase;
    const showResult = phase === 'HAND_RESULT' && phase !== lastPhase && !state.presenting;
    root.innerHTML = renderApp(state);
    if(focusTileAfterRender!==null){
      const focused=[...(root.querySelectorAll?.('.hand .tile')||[])].find(tile=>tile.dataset.tileIndex===focusTileAfterRender);
      focused?.focus({preventScroll:true});
      focusTileAfterRender=null;
    }
    if (lastScreen && lastScreen !== state.screen) root.querySelector('#main')?.focus();
    if (showResult) root.querySelector('.round-result')?.scrollIntoView?.({block:'nearest'});
    lastScreen = state.screen;
    if (!state.presenting) lastPhase = phase;
    options.onChange?.(state);
  }});
  root.addEventListener('click', async event => {
    const button = event.target.closest('button'); if (!button || button.disabled || app.state.busy) return;
    try {
      if (button.dataset.character) app.selectCharacter(button.dataset.character);
      else if (button.dataset.mode) await app.selectMode(button.dataset.mode);
      else if (button.dataset.tile) { focusTileAfterRender=button.dataset.tileIndex;app.selectTile(button.dataset.tile,Number(button.dataset.tileIndex)); }
      else if (button.dataset.legal !== undefined) await app.dispatch(app.state.view.legalActions[Number(button.dataset.legal)]);
      else if(button.dataset.action==='create-room')await app.createOnlineRoom(root.querySelector('[name="player-name"]')?.value||'');
      else if(button.dataset.action==='join-room')await app.joinOnlineRoom(root.querySelector('[name="room-code"]')?.value||'',root.querySelector('[name="player-name"]')?.value||'');
      else if(button.dataset.action==='ready')await app.setReady(!app.state.onlineState?.players?.[app.state.onlineState.selfSeat]?.ready);
      else if(button.dataset.action==='leave-room')await app.leaveRoom();
      else if(button.dataset.action==='start-online')await app.startOnlineMatch();
      else if(button.dataset.action==='next-hand')await app.continueHand();
      else { const action = { mute:'toggleMute', motion:'toggleReducedMotion', tutorial:'toggleTutorial', back:'back', discard:'discard' }[button.dataset.action]; if (action) await app[action](); }
    } catch (error) { app.state.error = error.message; root.innerHTML = renderApp(app.state); }
  });
  root.addEventListener('keydown',event=>{
    const tile=event.target.closest('.hand .tile');
    if (!tile) return;
    let next;
    if (event.key === 'ArrowRight') next = tile.nextElementSibling;
    if (event.key === 'ArrowLeft') next = tile.previousElementSibling;
    if (['ArrowUp','ArrowDown'].includes(event.key)) {
      const hand = tile.parentElement;
      const columns = getComputedStyle(hand).gridTemplateColumns.split(' ').length;
      const buttons = [...hand.children];
      next = buttons[buttons.indexOf(tile)+(event.key === 'ArrowDown' ? columns : -columns)];
    }
    if(next){event.preventDefault();next.focus();}
  });
  root.innerHTML = renderApp(app.state);
  lastScreen = app.state.screen;
  return app;
}
