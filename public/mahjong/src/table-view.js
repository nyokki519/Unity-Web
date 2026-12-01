import {getCharacter} from './characters.js';
import {renderTile, tileLabel} from './tile-art.js';
import {renderYakuSummary} from './yaku-labels.js';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const formatPoints = value => value===null||value===undefined||value===''?'–':Number.isSafeInteger(Number(value))?Number(value).toLocaleString('ja-JP'):String(value);
const labels = { discard:'打牌', riichi:'リーチ', riichi_discard:'リーチ', nine_terminals:'九種九牌', ron:'ロン', tsumo:'ツモ', chi:'チー', pon:'ポン', kan:'カン', ankan:'暗槓', kakan:'加槓', pass:'見送り', next:'次の局へ', nextHand:'次の局へ' };
function tableStatus(view,players,selfSeat,actions){
  if(view.status)return view.status;
  if(view.phase==='HAND_RESULT')return view.result?.type==='win'?'和了':view.result?.type==='nagashi'?'流し満貫':'流局';
  if(view.phase==='DISCARD'){
    if(view.activeSeat===selfSeat)return 'あなたの一手';
    const active=players[view.activeSeat];
    return active?`${active.name}の番`:'相手の一手を見守りましょう';
  }
  if(view.phase==='REACTION'){
    const canRon=actions.some(action=>action.type==='ron');
    const calls=[...new Set(actions.filter(action=>['chi','pon','kan'].includes(action.type)).map(action=>({chi:'チー',pon:'ポン',kan:'カン'}[action.type])))];
    if(canRon&&calls.length)return `ロンまたは${calls.join('・')}できます`;
    if(canRon)return 'ロンできます';
    if(calls.length)return `${calls.join('・')}できます`;
    return 'ほかの人の応答を待っています';
  }
  return '対局中';
}
function legalActionButton(action,index,target){
  const name=labels[action.type]||action.label||action.type;
  const tiles=action.tiles??(action.tile===undefined?[]:[action.tile]);
  const label=escape([name,...tiles.map(tileLabel)].join(' '));
  if(!tiles.length)return `<button data-legal="${index}">${escape(name)}</button>`;
  return `<button class="tile-action" data-legal="${index}" aria-label="${label}"><span>${escape(name)}</span><span class="action-faces" aria-hidden="true">${tiles.map(tile=>renderTile(tile,{compact:true})).join('')}${target!=null?`<span class="called-preview">${renderTile(target,{compact:true})}</span>`:''}</span></button>`;
}
export function portrait(c, compact = false, expression = 'neutral') { const source=c.expressions?.[expression]||c.portrait; return `<span class="portrait portrait-${c.id}${compact?' portrait-compact':''} expression-${expression}" aria-hidden="true"><img src="${source}" alt="" loading="eager"></span>`; }
function scoreLabel(result){const yakuman=(result?.yaku||[]).reduce((sum,item)=>sum+Math.max(0,Number(item?.yakuman)||0),0);return yakuman?(yakuman===1?'役満':`役満 ×${yakuman}`):`${Number(result?.han)||0}翻 ${Number(result?.fu)||0}符`;}
function meldDisplay(melds,label='副露',owner,players){
  return `<div class="meld-tiles" aria-label="${escape(label)}">${(melds||[]).map(m=>{
    const parts=(m.tiles||[]).map((tile,index)=>({tile,called:index===m.calledIndex}));
    const direction=Number.isInteger(m.from)?(m.from-owner+4)%4:0;
    const at=parts.findIndex(entry=>entry.called);
    if(at>=0&&direction){const [claimed]=parts.splice(at,1);parts.splice(direction===3?0:direction===2?1:parts.length,0,claimed);}
    const from=players?.[m.from]?.name;
    return `<span class="meld-set"${from?` title="${escape(from)}から"`:''}><span class="meld-kind">${escape(m.open===false&&m.type==='kan'?'暗槓':labels[m.type]||m.type)}</span>${parts.map(({tile,called},index)=>`<span class="river-tile${called?' claimed-tile':''}"${called&&from?` aria-label="${escape(`${tileLabel(tile)}、${from}から`)}"`:''}>${renderTile(tile,{compact:true,back:tile==null||m.open===false&&m.type==='kan'&&(index===0||index===3)})}</span>`).join('')}</span>`;
  }).join('')}</div>`;
}

const seatPositions = ['south', 'east', 'north', 'west'];
const winds = ['東', '南', '西', '北'];
const tileValue = tile => tile && typeof tile === 'object' ? tile.tile ?? tile.id : tile;

function tileRiver(discards = [], label, latestIndex) {
  return `<div class="tile-river" role="list" aria-label="${escape(label)}">${discards.map((discard, index) => {
    const entry = discard && typeof discard === 'object' ? discard : { tile: discard };
    const latest = index === latestIndex;
    const classes = ['river-tile', entry.riichi && 'riichi-discard', entry.called && 'called-discard', latest && 'latest-discard'].filter(Boolean);
    const status = [tileLabel(entry.tile), entry.riichi && 'リーチ宣言牌', entry.called && '鳴かれた牌', latest && '直前の牌'].filter(Boolean);
    return `<span class="${classes.join(' ')}" role="listitem" aria-label="${escape(status.join('・'))}">${renderTile(entry.tile, { compact: true })}</span>`;
  }).join('')}</div>`;
}

function ranking(players, score=player=>player.points){
  return players.flatMap((player,seat)=>player?[{seat,points:Number(score(player,seat))}]:[]).sort((a,b)=>b.points-a.points||a.seat-b.seat);
}
function seat(player, seatIndex, view, selfSeat, presenting, ranks) {
  const relative = (seatIndex - selfSeat + 4) % 4;
  const isSelf = relative === 0;
  const character = getCharacter(player.characterId ?? player.id);
  const wind = winds[(seatIndex - (view.dealer ?? 0) + 4) % 4];
  const count = Math.max(0, Math.min(14, Math.trunc(Number(player.handCount)) || 0));
  const current = presenting ? view.lastDiscard?.seat === seatIndex : view.activeSeat === seatIndex && view.phase === 'DISCARD';
  const latest = view.lastDiscard?.seat === seatIndex ? view.lastDiscard.riverIndex : undefined;
  return `<section class="opponent arena-seat seat-${seatPositions[relative]}${current ? ' seat-active' : ''}" aria-label="${escape(`${player.name}、${wind}家`)}" data-seat="${seatIndex}"${character ? ` style="--seat-accent:${character.colors[1]}"` : ''}>
    <div class="seat-identity">
      ${character ? portrait(character, true) : ''}
      <div><h2>${escape(isSelf ? 'あなた' : player.name)} <span class="seat-wind">${wind}家</span></h2>
      <p class="opponent-points">${escape(formatPoints(player.points))}点 <span class="seat-rank">${ranks.get(seatIndex)}位</span>${player.riichi ? ' <b class="opponent-riichi">リーチ</b>' : ''}</p>
      ${isSelf ? '' : `<span class="opponent-hand-count">手牌 ${count}枚</span>`}</div>
    </div>
    ${isSelf ? '' : `<div class="hidden-tiles" aria-hidden="true">${renderTile(null, {back:true, compact:true}).repeat(count)}</div>`}
    ${player.riichi?'<span class="riichi-stick" role="img" aria-label="立直棒"></span>':''}
    ${tileRiver(player.discards, isSelf ? '自分の河' : `${player.name}の河`, latest)}
    ${meldDisplay(player.melds, isSelf ? '自分の副露' : `${player.name}の副露`,seatIndex,view.players)}
  </section>`;
}

function seatReaction(state, character, view, selfSeat) {
  if (!character) return '';
  const win = view.phase === 'HAND_RESULT' && view.result?.type === 'win' && view.result.winner === selfSeat;
  const loss = view.phase === 'HAND_RESULT' && view.result?.type === 'win' && !win;
  const active = view.phase === 'DISCARD' && view.activeSeat === selfSeat;
  const expression = win ? 'win' : loss ? 'down' : active ? 'focus' : 'neutral';
  const line = win ? character.reactions.win : loss ? character.reactions.loss : view.phase === 'REACTION' ? character.reactions.wait : active ? character.reactions.turn : character.reactions.cpu;
  return `<div class="table-character" style="--seat-accent:${character.colors[1]}">${portrait(character, true, expression)}<p class="reaction">${escape(line || character.reactions.turn)}</p></div>`;
}

export function resultTier(result){
  const yakuman=(result.yaku||[]).reduce((total,yaku)=>total+(Number(yaku.yakuman)||0),0);
  if(yakuman>1)return ['multiple-yakuman',(result.yaku||[]).filter(yaku=>yaku.yakuman>0).length>1?'複合役満':'ダブル役満'];
  if(yakuman===1)return ['yakuman','役満'];
  const {han=0,fu=0}=result;
  if(han>=13)return ['yakuman','数え役満'];
  if(han>=11)return ['sanbaiman','三倍満'];
  if(han>=8)return ['baiman','倍満'];
  if(han>=6)return ['haneman','跳満'];
  if(han>=5||han===4&&fu>=40||han===3&&fu>=70)return ['mangan','満貫'];
  return ['regular',''];
}

function resultCard(view, players, ownCharacter) {
  const result = view.result || {};
  const { winner, loser, type, winType, tile, deltas, tenpai } = result;
  const playerName = n => players[n]?.name ?? '';
  const resultTitle = type === 'win'
    ? `${playerName(winner)} ${winType === 'tsumo' ? 'ツモ' : 'ロン'}`
    : type === 'nagashi' ? `流し満貫：${(result.winners || [winner]).map(playerName).join('、')}` : '流局';
  const [tier,tierName]=type==='win'?resultTier(result):['regular',''];
  const character=getCharacter(players[winner]?.id)??(winner===(view.selfSeat??0)?ownCharacter:null);
  const ranks=ranking(players);
  const priorRanks=ranking(players,(player,index)=>Number(player.points)-Number(deltas?.[index]||0));
  const revealed=result.winningHand||[];
  const hand=type==='win'&&(revealed.length||tile!=null)?`<div class="winning-hand" aria-label="和了した手牌">${revealed.map(face=>renderTile(face,{compact:true})).join('')}${tile!=null?`<span class="winning-tile">${renderTile(tile,{compact:true})}</span>`:''}</div>`:'';
  return `<section class="round-result score-${tier}" aria-label="局結果">
    <div class="round-decision">
      <div><h2>${escape(resultTitle)}</h2>
      ${tierName?`<strong class="score-tier">${tierName}</strong>`:''}
      ${type === 'win' ? `<p>${Number.isInteger(loser) ? `${escape(playerName(loser))}から · ` : ''}${escape(scoreLabel(result))}</p>${deltas?.[winner]>0?`<p class="winner-points">+${escape(formatPoints(deltas[winner]))}点</p>`:''}` : ''}
      ${type === 'exhaustive' && Array.isArray(tenpai) ? `<p class="hand-tenpai">聴牌：${tenpai.length ? tenpai.map(n => escape(playerName(n))).join('、') : 'なし'}</p>` : ''}</div>
      ${character?portrait(character,true,'win'):type === 'win' && tile != null ? renderTile(tile) : ''}
    </div>
    ${hand}
    ${type==='win'?meldDisplay(players[winner]?.melds,'和了した手の副露',winner,players):''}
    ${type === 'win' ? renderYakuSummary(result.yaku) : ''}
    ${deltas?.length ? `<section class="hand-settlement" aria-label="この局の点数"><h3>この局の点数</h3><ul>${players.map((p, index) => {
      const delta = Number(deltas[index] || 0);
      const rank=ranks.findIndex(row=>row.seat===index)+1,before=priorRanks.findIndex(row=>row.seat===index)+1;
      return `<li><div><span>${escape(p.name)}</span><small>${before!==rank?`${before}位から`:''}${rank}位</small></div><div class="settled-points"><strong>${delta > 0 ? '+' : delta < 0 ? '−' : ''}${Math.abs(delta).toLocaleString('ja-JP')}点</strong><small>${escape(formatPoints(p.points))}点</small></div></li>`;
    }).join('')}</ul></section>` : ''}
    <button class="hand-next" data-action="next-hand">次の局へ</button>
  </section>`;
}

function handButtons(view, own, state, selfSeat, actions) {
  const hand = (own?.hand || []).map((tile, index) => ({tile, index, value: tileValue(tile)}));
  const drawnIndex = view.activeSeat === selfSeat && view.drawnTile != null
    ? hand.findLastIndex(({value}) => String(value) === String(view.drawnTile)) : -1;
  const drawn = drawnIndex >= 0 ? hand.splice(drawnIndex, 1)[0] : null;
  if (drawn) hand.push(drawn);
  const legalTiles = new Set(actions.filter(action => action.type === 'discard').map(action => String(action.tile)));
  const selectedIndex = state.selectedIndex ?? (state.selectedTile == null ? null
    : hand.find(entry => String(entry.value) === String(state.selectedTile))?.index);
  return hand.map(({tile, index, value}) => {
    const isDrawn = index === drawnIndex;
    const selected = selectedIndex === index;
    const available = view.activeSeat === selfSeat && !state.presenting && !state.busy && legalTiles.has(String(value));
    return `<button class="tile${isDrawn ? ' drawn' : ''}${selected ? ' selected' : ''}" data-tile="${escape(value)}" data-tile-index="${index}" aria-pressed="${selected}" aria-label="${escape(tileLabel(tile))}を選択${isDrawn ? '、ツモ牌' : ''}"${available ? '' : ' disabled'}>${renderTile(tile)}</button>`;
  }).join('');
}

export function renderTable(state, character) {
  const view = state.view || {};
  const {players = [], legalActions = [], selfSeat = 0} = view;
  const own = players[selfSeat];
  const actions = state.presenting ? [] : legalActions;
  const riichi = actions.findIndex(action => action.type === 'riichi_discard' && String(action.tile) === String(state.selectedTile));
  const canDiscard = actions.some(action => action.type === 'discard' && String(action.tile) === String(state.selectedTile));
  const reaction = view.phase === 'REACTION' && actions.length;
  const discard = view.lastDiscard;
  const ranks=new Map(ranking(players).map((row,index)=>[row.seat,index+1]));
  const riichiPlayer=state.moment==='riichi'?players[state.momentSeat]:null;
  const deadline=state.mode==='online'&&actions.length&&Number.isFinite(view.deadlineAt)?view.deadlineAt:null;
  const status = state.presenting && discard
    ? `${discard.seat === selfSeat ? 'あなた' : players[discard.seat]?.name || '相手'}の打牌`
    : tableStatus(view, players, selfSeat, actions);

  return `<h1 id="screen-title" class="table-heading">${escape(view.round || `東${view.handNumber || 1}局`)} <small>親 ${escape(players[view.dealer]?.name || '確認中')}</small></h1>
  <div class="table moment-${escape(state.moment || 'idle')}"${players.some(player=>player?.riichi)?' data-riichi="true"':''}>
    <div class="table-arena">
      <div class="table-relief" aria-hidden="true"><i></i><b></b><b></b><b></b><b></b></div>
      ${players.map((player, index) => player ? seat(player, index, view, selfSeat, state.presenting, ranks) : '').join('')}
      <div class="table-center">
        <p>${escape(view.honba || 0)}本場 · 供託 ${escape((view.riichiPot || 0)/1000)}本</p>
        <strong role="status" aria-live="polite">${escape(status)}</strong>
        ${deadline?`<p class="online-clock" data-deadline="${deadline}" aria-label="操作の残り時間">${Math.max(0,Math.ceil((deadline-Date.now())/1000))}秒</p>`:''}
        ${view.remainingTiles != null ? `<p>残り ${escape(view.remainingTiles)}枚</p>` : ''}
        ${view.doraIndicators?.length ? `<div class="dora-row" aria-label="ドラ表示牌"><span>ドラ表示牌</span>${view.doraIndicators.map(tile => renderTile(tile, {compact:true})).join('')}</div>` : ''}
      </div>
      ${riichiPlayer?`<div class="riichi-banner" aria-hidden="true"><span>${escape(riichiPlayer.name)}</span><strong>立直</strong></div>`:''}
    </div>
    <div class="table-side">
    ${view.phase === 'HAND_RESULT' ? resultCard(view, players, character) : ''}
    ${reaction ? `<section class="reaction-panel">
      ${discard ? `<div class="reaction-target">${renderTile(discard.tile)}<p>${escape(players[discard.seat]?.name)}${discard.kan ? 'の槓' : 'の捨て牌'}<strong>${escape(tileLabel(discard.tile))}</strong></p></div>` : ''}
      <div class="reaction-actions" aria-label="捨て牌への応答">${actions.map((action,index)=>legalActionButton(action,index,discard?.tile)).join('')}</div>
    </section>` : ''}
    <section class="own-seat" aria-label="自分の手牌">
      ${seatReaction(state, character, view, selfSeat)}
      <h2>${escape(own?.name || character?.name)} <span>${escape(formatPoints(own?.points))}点</span></h2>
      <div class="hand" aria-label="自分の手牌">${handButtons(view, own, state, selfSeat, actions)}</div>
    </section>
  ${view.phase === 'DISCARD' && (!state.presenting && view.activeSeat === selfSeat) ? `<div class="actions" aria-label="対局の操作">
    <button data-action="discard" ${canDiscard ? '' : 'disabled'}>選んだ牌を切る</button>
    ${riichi >= 0 ? `<button data-legal="${riichi}">リーチして切る</button>` : ''}
    ${actions.map((action, index) => ['discard','riichi_discard'].includes(action.type) ? '' : legalActionButton(action, index)).join('')}
  </div>` : ''}
    </div>
  </div>`;
}
