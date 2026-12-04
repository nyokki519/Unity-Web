import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ratingScreen,updateRatingReveal} from '../public/js/events/rating.js';

class Node{constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.attributes={};this.listeners={};this.className='';this.dataset={};this.textContent='';this.style={};}append(...nodes){for(const n of nodes){const c=n instanceof Node?n:{textContent:String(n),nodeType:3,children:[]};this.children.push(c);c.parentNode=this;c.parentElement=this;}}setAttribute(k,v){this.attributes[k]=String(v);}addEventListener(k,fn){this.listeners[k]=fn;}querySelector(selector){return flatten(this).find(n=>selector.startsWith('.')?n.className.split(' ').includes(selector.slice(1)):n.tagName===selector.toUpperCase())||null;}}
function withDocument(fn){const prev=globalThis.document;globalThis.document={head:new Node('head'),createElement:t=>new Node(t)};try{return fn();}finally{if(prev===undefined)delete globalThis.document;else globalThis.document=prev;}}
function flatten(root){const out=[];const visit=n=>{out.push(n);for(const c of n.children||[])visit(c);};visit(root);return out;}
const q={prompt:'どちらが一流のデザイン？',choices:{A:{label:'Aの作品',asset:'/rating/a.svg',alt:'青い模様'},B:{label:'Bの作品',asset:'/rating/b.svg',alt:'赤い模様'}},correct:'B',explanation:'余白と文字組みの整合性を見ます。'};
function state(phase,extra={}){return{selfId:'p1',hostId:'p1',serverTime:10000,players:[{id:'p1',name:'葵'}],event:{gameId:'RATING',phase,roundIndex:0,options:{roundLimit:3,seconds:45},question:q,...extra}};}

test('RATING answer screen offers two accessible image choices and sends only A/B choice',()=>withDocument(()=>{
 let command;const root=ratingScreen({state:state('ANSWER'),send:(...args)=>command=args}),nodes=flatten(root),cards=nodes.filter(n=>n.className.startsWith('rating-choice '));
 assert.equal(cards.length,2);assert.ok(cards.every(n=>n.className.includes('rating-choice-blind')));assert.deepEqual(cards.map(n=>n.attributes['aria-pressed']),['false','false']);assert.deepEqual(cards.map(card=>card.children.find(child=>child.className==='rating-choice-letter')?.textContent),['A','B']);assert.equal(nodes.find(n=>n.tagName==='IMG')?.alt,'青い模様');cards[1].listeners.click();assert.deepEqual(command,['event_answer',{value:{choice:'B'}}]);assert.ok(!nodes.some(n=>n.textContent===q.explanation));
 const image=nodes.find(n=>n.tagName==='IMG');image.naturalWidth=640;image.naturalHeight=440;image.listeners.load();assert.equal(image.style.aspectRatio,'640 / 440','image keeps its source proportions instead of being forced into a generic portrait crop');
}));


test('spectators can view a restored legacy question without being offered a vote',()=>withDocument(()=>{
 const nodes=flatten(ratingScreen({state:state('ANSWER',{participating:false}),send:()=>{}}));
 const cards=nodes.filter(n=>n.className.startsWith('rating-choice '));
 assert.equal(cards.length,2);
 assert.ok(cards.every(card=>card.disabled));
 assert.ok(nodes.some(n=>n.textContent.includes('次のラウンドから参加')));
}));

test('original practice questions are explicitly identified as non-evidence illustrations',()=>withDocument(()=>{
 const practice={...q,practiceNotice:'練習問題：オリジナル図版の観察です。実在の作品・プロ・骨董品を判定する資料ではありません。'};
 const nodes=flatten(ratingScreen({state:state('ANSWER',{question:practice}),send:()=>{}}));
 assert.ok(nodes.some(n=>n.textContent.includes('練習問題：オリジナル図版')));
 const verified=flatten(ratingScreen({state:state('ANSWER',{question:q}),send:()=>{}}));
 assert.ok(!verified.some(n=>n.textContent.includes('練習問題：オリジナル図版')));
}));

test('CLOSED places respondents into A/B rooms without exposing the answer',()=>withDocument(()=>{
 const root=ratingScreen({state:state('CLOSED',{waitingRooms:{A:['葵'],B:['蓮']},distribution:{A:1,B:1}}),send:()=>{}}),nodes=flatten(root);
 assert.ok(nodes.some(n=>n.textContent==='葵'));assert.ok(nodes.some(n=>n.textContent==='蓮'));assert.ok(!nodes.some(n=>n.textContent==='正解は B。'));
}));

test('REVEAL uses synchronized server time while both doors stay closed',()=>withDocument(()=>{
 const root=ratingScreen({state:state('REVEAL',{revealStartedAt:7000,revealAt:13500}),send:()=>{}}),nodes=flatten(root);
 assert.ok(root.className.includes('is-revealing'));assert.equal(nodes.filter(n=>n.className.startsWith('rating-door ')).length,2);assert.equal(root.dataset.revealBeat,'hold');assert.ok(nodes.filter(n=>n.className.startsWith('rating-door ')).every(n=>!n.className.includes('is-open')));
}));

test('TALK reveals explanation and standings only after the reveal phase',()=>withDocument(()=>{
 const result={correctChoice:'B',explanation:q.explanation,distribution:{A:1,B:1},standings:[{playerId:'p1',name:'葵',rankIndex:1,rankLabel:'二流',correct:2,total:3,place:1}]};
 const nodes=flatten(ratingScreen({state:state('TALK',{result}),send:()=>{}}));
 assert.ok(nodes.some(n=>n.textContent==='正解は B。'));assert.ok(nodes.some(n=>n.textContent==='Aの作品'));assert.ok(nodes.some(n=>n.textContent==='Bの作品'));assert.ok(nodes.some(n=>n.textContent===q.explanation));assert.ok(nodes.some(n=>n.textContent==='葵'));assert.ok(nodes.some(n=>n.textContent==='2 / 3 正解'));
}));

test('rating room setup hides the uninitialized answer counter and timer',async()=>{
 const css=await readFile(new URL('../public/js/events/rating.css',import.meta.url),'utf8');
 assert.match(css,/\.event-screen\[data-game=["']RATING["']\]\[data-phase=["']RULES["']\]\s+#event-status/);
 assert.match(css,/\.event-screen\[data-game=["']RATING["']\]\[data-phase=["']RULES["']\]\s+#event-timer/);
});

test('REVEAL beat uses synchronized start time, not the future end deadline',()=>withDocument(()=>{
 const root=ratingScreen({state:{...state('REVEAL',{revealStartedAt:9000,revealAt:16500}),serverTime:10000},send:()=>{}}),nodes=flatten(root);
 assert.equal(root.dataset.revealBeat,'approach');
 assert.equal(nodes.find(n=>n.className.startsWith('rating-suspense'))?.textContent,'足音が近づく…');
 assert.ok(nodes.filter(n=>n.className.startsWith('rating-door ')).every(n=>!n.className.includes('is-open')));
}));

test('reconnected clients resume the neutral suspense beat from synchronized elapsed time',()=>withDocument(()=>{
 const root=ratingScreen({state:{...state('REVEAL',{revealStartedAt:8000,revealAt:16500}),serverTime:12500},send:()=>{}}),nodes=flatten(root);
 assert.equal(root.dataset.revealBeat,'touch');
 assert.equal(nodes.find(n=>n.className.startsWith('rating-suspense'))?.textContent,'ノブに手がかかった…');
 assert.ok(nodes.filter(n=>n.className.startsWith('rating-door ')).every(n=>!n.className.includes('is-open')));
}));

test('the live reveal beat advances from suspense to door-handle moment without rebuilding the screen',()=>withDocument(()=>{
 const view=state('REVEAL',{revealStartedAt:10000,revealAt:16500}),root=ratingScreen({state:view,send:()=>{}}),stage=flatten(root).find(n=>n.className==='rating-theater');
 const suspense=flatten(stage).find(n=>n.className==='rating-suspense'),initial=suspense.textContent;
 updateRatingReveal(view,10000-Date.now()+4300,root);
 assert.equal(stage.dataset.beat,'touch');assert.equal(root.dataset.revealBeat,'touch');assert.notEqual(suspense.textContent,initial);assert.equal(suspense.textContent,'ノブに手がかかった…');
 assert.ok(flatten(stage).filter(n=>n.className.startsWith('rating-door ')).every(n=>!n.className.includes('is-open')));
}));

test('TALK opens only the correct room door and announces the room clearly',()=>withDocument(()=>{
 const result={correctChoice:'B',explanation:q.explanation,distribution:{A:1,B:1},standings:[]};
 const nodes=flatten(ratingScreen({state:state('TALK',{result}),send:()=>{}}));
 const doors=nodes.filter(n=>n.className.startsWith('rating-door '));
 assert.equal(doors.length,2);
 assert.equal(doors.find(n=>n.className.includes('rating-door-a'))?.className.includes('is-open'),false);
 assert.equal(doors.find(n=>n.className.includes('rating-door-b'))?.className.includes('is-open'),true);
 assert.ok(doors.find(n=>n.className.includes('rating-door-b'))?.attributes['aria-label'].includes('正解'));
}));

test('forced final displays previous points and keeps the unannounced result closed',()=>withDocument(()=>{
 const view=state('FINAL',{result:null,previousStandings:[{playerId:'p1',name:'葵',place:1,correct:1,total:1}]});
 const nodes=flatten(ratingScreen({state:view,send:()=>{}}));
 assert.ok(nodes.some(n=>n.textContent==='1 / 1 正解'));
 assert.ok(!nodes.some(n=>n.className.includes('rating-theater')));
}));

test('historical final is a scoreboard with closed reviews of earlier published artworks',()=>withDocument(()=>{
 const view=state('FINAL',{exhibits:[{...historical,correct:'B'}],result:{standings:[{playerId:'p1',name:'葵',place:1,correct:1,total:1}]}});
 const nodes=flatten(ratingScreen({state:view,send:()=>{}}));
 assert.ok(nodes.some(n=>n.textContent==='鑑賞した作品'));
 assert.ok(nodes.some(n=>n.textContent==='最終格付け'));
 assert.equal(nodes.filter(n=>n.className==='rating-exhibit-review').length,1);
 assert.ok(!nodes.some(n=>n.tagName==='IMG'||n.className.includes('rating-theater')));
}));

const historical = {
 kind:'historical-art',
 prompt:'どちらの作品が先に描かれた？',
 choices:{
  A:{label:'選択肢 A',alt:'作品A',asset:'/rating/verified/work-01.webp'},
  B:{label:'選択肢 B',alt:'作品B',asset:'/rating/verified/work-02.webp'}
 }
};

test('historical artwork zoom is independent of voting and both works remain available during suspense',()=>withDocument(()=>{
 const actions=[];
 for(const phase of ['ANSWER','CLOSED','REVEAL']){
  const nodes=flatten(ratingScreen({state:state(phase,{question:historical,participating:true}),send:(...args)=>actions.push(args)}));
  assert.equal(nodes.find(n=>n.attributes['aria-label']==='作品Bを拡大').attributes['aria-description'],historical.choices.B.alt);
  const viewer=nodes.find(n=>n.tagName==='DIALOG');
  assert.ok(viewer,phase);
  assert.deepEqual(nodes.filter(n=>n.tagName==='BUTTON'&&n.className==='rating-work-open').map(n=>n.attributes['aria-label']),['作品Aを拡大','作品Bを拡大']);
  assert.ok(!nodes.some(n=>n.tagName==='A'));
  if(phase==='ANSWER'){
   const vote=nodes.find(n=>n.tagName==='BUTTON'&&n.textContent==='Bを選ぶ');
   const images=nodes.filter(n=>n.className==='rating-work-image');
   assert.equal(vote.disabled,true);
   images[0].listeners.load();
   images[1].listeners.error();
   assert.equal(vote.disabled,true);
   vote.listeners.click();
   assert.equal(actions.length,0);
   assert.equal(nodes.find(n=>n.className.includes('rating-image-retry')).hidden,false);
   images[1].listeners.load();
   assert.equal(vote.disabled,false);
   vote.listeners.click();
  }
 }
 assert.deepEqual(actions,[['event_answer',{value:{choice:'B'}}]]);
}));

test('historical reveal shows the correct choice, then both work records, then context and official links',()=>withDocument(()=>{
 const make=(key,title,creator,date,institution,recordUrl)=>({...historical.choices[key],work:{title,creator,date,institution,recordUrl}});
 const question={...historical,choices:{
  A:make('A','作品甲','画家甲','1650年','甲美術館','https://museum.example/1'),
  B:make('B','Work B','Artist B','probably 1660','乙美術館','https://museum.example/2')
 }};
 Object.assign(question.choices.B.work,{displayTitle:'作品乙',displayCreator:'画家乙',displayDate:'1660年とみられる'});
 const explanation='二つの作品の制作背景を比較します。';
 const nodes=flatten(ratingScreen({state:state('TALK',{question,result:{correctChoice:'A',explanation}}),send:()=>{}}));
 const answer=nodes.findIndex(n=>n.textContent==='正解は A。');
 const firstTitle=nodes.findIndex(n=>n.textContent==='作品甲');
 const secondTitle=nodes.findIndex(n=>n.textContent==='作品乙');
 const context=nodes.findIndex(n=>n.textContent===explanation);
 assert.ok(answer>=0&&firstTitle>answer&&secondTitle>firstTitle&&context>secondTitle);
 for(const detail of ['画家甲','1650年','甲美術館','画家乙','1660年とみられる','乙美術館'])assert.ok(nodes.some(n=>n.textContent===detail),detail);
 const links=nodes.filter(n=>n.tagName==='A');
 assert.deepEqual(links.map(n=>n.href),['https://museum.example/1','https://museum.example/2']);
 assert.ok(links.every(n=>nodes.indexOf(n)>context));
 const original=nodes.find(n=>n.textContent==='Work B · Artist B · probably 1660');
 assert.equal(original.parentElement.tagName,'DETAILS');
 assert.ok(nodes.indexOf(original)>context);
 assert.ok(links.every(link=>link.parentElement.tagName==='LI'));
}));
