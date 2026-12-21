import {teamGameView} from './team-games.js';
import {games,questionsFor,teamGame} from './catalog.js';
import {normalizeSavedRatingOptions,ratingQuestionView,ratingStandings} from './rating.js';
import {guessView} from './guessing.js';

export function eventView(room,id,now){
 const e=room.event;if(!e)return null;
 const grouped=teamGame(e.gameId),team=e.teams.find(t=>t.memberIds.includes(id)),answerKey=grouped?team?.id:id;
 let own=e.passes?.[id]||e.answers[answerKey]||null;
 if(grouped&&own?.value!==undefined&&e.submittedBy?.[answerKey]!==id&&(!e.result||!['TALK','FINAL'].includes(e.phase)))own={teamSubmitted:true};
 const rating=e.gameId==='RATING';
 const publicTruth=['TALK','FINAL'].includes(e.phase)&&(!rating||!!e.result);
 const revealRooms=['CLOSED','REVEAL','TALK','FINAL'].includes(e.phase);
 const question=e.question&&rating?ratingQuestionView(e.question,publicTruth):e.question;
 const options=rating?normalizeSavedRatingOptions(e.options):e.options;
 const available=rating?questionsFor(e,e.gameId).filter(q=>!e.used.includes(q.id)):null;
 const completed=rating?e.history.filter(row=>row.gameId==='RATING').length:e.history.length;
 const previousStandings=rating&&e.phase==='FINAL'&&!e.result&&completed?ratingStandings(e,room):null;
 const exhibits=rating&&e.phase==='FINAL'?e.history.filter(row=>row.gameId==='RATING'&&row.exhibit).map(row=>row.exhibit):null;
 let waitingRooms=null,distribution=null;if(e.gameId==='RATING'&&revealRooms){distribution={A:0,B:0};waitingRooms={A:[],B:[]};for(const playerId of e.participants){const choice=e.answers[playerId]?.value?.choice;if(choice){distribution[choice]++;waitingRooms[choice].push(room.players[playerId]?.name||'参加者');}}}
 const honneHistory=e.gameId==='HONNE'&&['TALK','FINAL'].includes(e.phase)?e.history.filter(row=>row.gameId==='HONNE').map(row=>({...row,notes:(row.notes||[]).map(note=>({name:note.name,text:note.text}))})):null;
 const ownHonneNote=e.gameId==='HONNE'?e.history.find(row=>row.gameId==='HONNE'&&row.questionId===e.question?.id)?.notes?.find(note=>note.playerId===id)?.text||null:null;
 return{gameId:e.gameId,name:games[e.gameId].name,rule:games[e.gameId].rule,phase:e.phase,revision:e.revision,roundId:e.roundId,roundIndex:e.roundIndex,options,question,...(honneHistory?{honneHistory,ownHonneNote}:{}),deadlineAt:e.deadlineAt,revealStartedAt:e.gameId==='RATING'&&e.phase==='REVEAL'?e.revealStartedAt:null,revealAt:e.gameId==='RATING'&&e.phase==='REVEAL'?e.revealAt:null,serverTime:now,participating:e.participants.includes(id),...teamGameView(room,id),ownAnswer:own,answeredCount:Object.keys(e.answers).length+(grouped?0:Object.keys(e.passes||{}).length),participantCount:grouped?e.teams.length:e.participants.length,result:publicTruth?e.result:null,waitingRooms,distribution,categoryLabel:e.gameId==='RATING'?(e.categoryLabel||e.question?.category):null,guess:guessView(room,id),
  teamModeration:room.hostId===id&&e.phase==='CLOSED'&&grouped?e.teams.map(t=>({id:t.id,name:t.name,answer:e.answers[t.id]||{missing:true}})):[],
  moderation:room.hostId===id&&e.phase==='CLOSED'?e.items?.filter(i=>!i.hidden).map(i=>({id:i.id,title:i.title,text:i.text}))||[]:[],used:e.used,completed,...(previousStandings?{previousStandings}:{}),...(exhibits?.length?{exhibits}:{}),remainingQuestions:available?.length??null,
  questions:room.hostId===id&&e.phase==='RULES'?(rating?available.map(q=>ratingQuestionView(q,false,{picker:true})):e.questions.filter(q=>q.game!=='RATING')):null};
}
