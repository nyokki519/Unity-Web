import {randomUUID} from 'node:crypto';
import {fail} from '../errors.js';
const text=(value,max)=>{if(typeof value!=='string'||![...value].length||[...value].length>max||!value.trim())fail('BAD_SETTINGS');return value.replace(/[\u0000-\u001f\u007f]/g,'').trim();};

export const RATING_CATEGORIES=Object.freeze(['オランダ絵画','ヨーロッパ絵画','日本の版画']);
const LEGACY_CATEGORIES=['センス格付け','AI画像格付け','芸術格付け','プロの仕事','骨董品鑑定','盛り付け格付け'];
export const RATING_RANKS=Object.freeze(['一流','二流','三流','四流','映す価値なし']);
export const HISTORICAL_RATING='historical-art';
const historicalAsset=/^\/rating\/verified\/[0-9a-f]{20}\.(?:jpe?g|webp)$/;

export function normalizeSavedRatingOptions(options={}){
 return options.category==='すべて'||RATING_CATEGORIES.includes(options.category)?options:{...options,category:'すべて'};
}

function httpsUrl(value){
 const url=text(value,500);
 try{
  const parsed=new URL(url);
  if(parsed.protocol==='https:'&&!parsed.username&&!parsed.password)return url;
 }catch{/* Report the project's settings error. */}
 fail('BAD_SETTINGS');
}

function historicalWork(input){
 if(!input||typeof input!=='object')fail('BAD_SETTINGS');
 const work={
  title:text(input.title,240),creator:text(input.creator,160),date:text(input.date,100),
  institution:text(input.institution,160),accession:text(input.accession,90),recordUrl:httpsUrl(input.recordUrl),
 };
 if(input.displayTitle!==undefined)work.displayTitle=text(input.displayTitle,160);
 if(input.displayCreator!==undefined)work.displayCreator=text(input.displayCreator,120);
 if(input.displayDate!==undefined)work.displayDate=text(input.displayDate,100);
 return work;
}

export function ratingQuestionView(question,revealed,{picker=false}={}){
 const result={
  id:question.id,game:question.game,category:question.category,prompt:question.prompt,
  difficulty:question.difficulty,enabled:question.enabled,
  ...(question.kind===HISTORICAL_RATING?{kind:HISTORICAL_RATING}:{}),
 };
 if(picker)return result;
 result.choices=Object.fromEntries(Object.entries(question.choices).map(([key,choice])=>{
  if(revealed)return [key,{...choice}];
  const alt=question.kind===HISTORICAL_RATING?choice.alt:`選択肢 ${key}の画像。細部を観察してください。`;
  return [key,{asset:choice.asset,...(choice.preview?{preview:choice.preview}:{}),label:`選択肢 ${key}`,alt}];
 }));
 if(question.source?.kind==='original-created')result.practiceNotice='練習問題：オリジナル図版の観察です。実在の作品・プロ・骨董品を判定する資料ではありません。';
 if(revealed)Object.assign(result,{correct:question.correct,explanation:question.explanation,talkPrompt:question.talkPrompt});
 return result;
}

export function validateRatingQuestion(input){
 if(!input||typeof input!=='object'||input.game!=='RATING')fail('BAD_SETTINGS');
 const historical=input.kind===HISTORICAL_RATING;
 if(!(historical?RATING_CATEGORIES:LEGACY_CATEGORIES).includes(input.category))fail('BAD_SETTINGS');
 if(input.difficulty!==undefined&&!['気軽','ひと工夫','じっくり'].includes(input.difficulty))fail('BAD_SETTINGS');
 const id=typeof input.id==='string'&&/^[\w-]{1,80}$/.test(input.id)?input.id:randomUUID();
 if(!input.choices||typeof input.choices!=='object'||Array.isArray(input.choices))fail('BAD_SETTINGS');
 const choices={};
 for(const key of ['A','B']){
  const choice=input.choices[key];if(!choice||typeof choice!=='object')fail('BAD_SETTINGS');
  const asset=text(choice.asset,200);if(!/^\/rating\/(?:verified\/)?[a-z0-9-]+\.(?:svg|png|jpe?g|webp)$/.test(asset))fail('BAD_SETTINGS');
  const row={label:text(choice.label,historical?240:100),asset,alt:text(choice.alt,160)};
  if(choice.provenance){
   const p=choice.provenance;
   if(p.kind==='licensed'){
    row.provenance={kind:'licensed',sourceUrl:httpsUrl(p.sourceUrl),creator:text(p.creator,160),license:text(p.license,80),attribution:text(p.attribution,historical?460:300)};
   }else if(p.kind==='generated'){
    row.provenance={kind:'generated',tool:text(p.tool,120),createdAt:text(p.createdAt,40),promptNote:text(p.promptNote,240)};
   }else fail('BAD_SETTINGS');
  }
  if(historical){
   if(row.provenance?.kind!=='licensed'||!historicalAsset.test(asset))fail('BAD_SETTINGS');
   if(choice.preview!==undefined){
    const preview=text(choice.preview,200);
    if(!historicalAsset.test(preview)||preview===asset)fail('BAD_SETTINGS');
    row.preview=preview;
   }
   row.work=historicalWork(choice.work);
   if(row.work.recordUrl!==row.provenance.sourceUrl||row.work.creator!==row.provenance.creator)fail('BAD_SETTINGS');
  }
  choices[key]=row;
 }
 if(input.correct!=='A'&&input.correct!=='B')fail('BAD_SETTINGS');
 if(input.enabled!==undefined&&typeof input.enabled!=='boolean')fail('BAD_SETTINGS');
 const source=input.source;if(!source||!['original-created','verified-comparison'].includes(source.kind))fail('BAD_SETTINGS');if(source.kind==='verified-comparison'&&(!choices.A.provenance||!choices.B.provenance))fail('BAD_SETTINGS');if(typeof source.assetLicense!=='string'||!source.assetLicense.trim())fail('BAD_SETTINGS');
 if(historical&&(source.kind!=='verified-comparison'||choices.A.asset===choices.B.asset||choices.A.work.recordUrl===choices.B.work.recordUrl))fail('BAD_SETTINGS');
 return{id,game:'RATING',...(historical?{kind:HISTORICAL_RATING}:{}),category:input.category,prompt:text(input.prompt,220),talkPrompt:text(input.talkPrompt,240),choices,correct:input.correct,explanation:text(input.explanation,500),source:{kind:source.kind,assetLicense:text(source.assetLicense,300),editorialNote:text(source.editorialNote||'本プロジェクト用オリジナル問題',300)},difficulty:input.difficulty||'気軽',enabled:input.enabled!==false};
}

export function validateRatingAnswer(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||!['A','B'].includes(value.choice))fail('INVALID_ANSWER');
 return{choice:value.choice};
}

export function ratingStandings(event,room){
 const ordered=Object.entries(event.ratingStandings||{}).map(([playerId,standing])=>({
  playerId,name:room.players[playerId]?.name||'参加者',...standing,rankLabel:RATING_RANKS[standing.rankIndex],
 })).sort((a,b)=>a.rankIndex-b.rankIndex||b.correct-a.correct||a.name.localeCompare(b.name,'ja'));
 let place=0,lastKey='';
 return ordered.map((row,index)=>{const key=`${row.rankIndex}:${row.correct}`;if(key!==lastKey)place=index+1;lastKey=key;return{...row,place};});
}

export function ratingResult(event,room){
 const distribution={A:0,B:0},waitingRooms={A:[],B:[]};
 const scores=event.ratingStandings||={};
 for(const id of event.participants){
  const standing=scores[id]||={rankIndex:0,correct:0,total:0};
  const answer=event.answers[id];if(!answer?.value)continue;
  const choice=answer.value.choice;
  distribution[choice]++;waitingRooms[choice].push(room.players[id]?.name||'参加者');standing.total++;
  if(choice===event.question.correct)standing.correct++;
  else standing.rankIndex=Math.min(RATING_RANKS.length-1,standing.rankIndex+1);
 }
 const standings=ratingStandings(event,room);
 return{correctChoice:event.question.correct,explanation:event.question.explanation,distribution,waitingRooms,standings,sources:Object.fromEntries(Object.entries(event.question.choices).map(([key,choice])=>[key,choice.provenance||null]))};
}
