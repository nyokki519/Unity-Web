import {validateQuestions,questions} from '../src/questions.js';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
console.log(`${validateQuestions()} questions validated`);
for(const mode of['ALIGN','PREDICT','LINE','RANK','AUCTION','QUICK'])console.log(`${mode}: ${questions.filter(q=>q.mode===mode).length}`);

const {eventQuestions,games}=await import('../src/events/catalog.js');
for(const game of Object.keys(games).filter(game=>game!=='RATING')){const count=eventQuestions.filter(q=>q.game===game).length;if(count<15)throw new Error('Missing event prompts '+game);console.log(game+': '+count+' event prompts');}
const rating=eventQuestions.filter(q=>q.game==='RATING');
const {assets}=JSON.parse(readFileSync(new URL('../data/rating-verified-assets.json',import.meta.url),'utf8'));
const workIds=new Set(), imageDigests=new Set(), prompts=new Set();
const entries=new Map(assets.map(asset=>[`${asset.questionId}:${asset.choice}`,asset]));
if(!rating.length||assets.length!==rating.length*2||entries.size!==assets.length)throw new Error('Rating inventory does not match its questions');
for(const question of rating){
 if(!question.enabled||question.kind!=='historical-art'||prompts.has(question.prompt))throw new Error(`Unreviewed or repeated Rating question: ${question.id}`);
 prompts.add(question.prompt);
 for(const [side,choice] of Object.entries(question.choices)){
  const entry=entries.get(`${question.id}:${side}`);
  const reference=entry&&`${entry.sourceInstitution}:${entry.objectId}`;
  if(!entry||entry.localAsset!==choice.asset||entry.filePageUrl!==choice.work.recordUrl||!entry.sourceRecord.isPublicDomain||workIds.has(reference))throw new Error(`Incorrect or repeated official work: ${question.id} ${side}`);
  workIds.add(reference);
  if(entry.title!==choice.work.title||entry.creator!==choice.work.creator||entry.objectDate!==choice.work.date||entry.accession!==choice.work.accession||entry.sourceInstitution!==choice.work.institution||entry.license!==choice.provenance.license)throw new Error(`Displayed credit differs from official work: ${question.id} ${side}`);
  if(!choice.work.displayDate)throw new Error(`Missing Japanese catalogue date: ${question.id} ${side}`);
  const protectedLabels=[entry.title,entry.creator,choice.work.displayTitle,choice.work.displayCreator,entry.accession];
  if(protectedLabels.some(value=>value&&choice.alt.toLowerCase().includes(value.toLowerCase())))throw new Error(`Artwork description identifies the official record: ${question.id} ${side}`);
  if(!entry.preview||entry.preview.localAsset!==choice.preview)throw new Error(`Missing artwork preview: ${question.id} ${side}`);
  for(const image of [entry,entry.preview]){
   const bytes=readFileSync(resolve(process.cwd(),'public',image.localAsset.slice(1)));
   const digest=createHash('sha256').update(bytes).digest('hex');
   if(image.sha256!==digest||image.bytes!==bytes.length||imageDigests.has(digest))throw new Error(`Incorrect or repeated artwork image: ${question.id} ${side}`);
   imageDigests.add(digest);
  }
 }
}
console.log(`RATING: ${rating.length} curated historical comparisons / ${assets.length} verified artworks`);
