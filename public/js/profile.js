import { getProfileImageLayout } from './profile-image-layout.js';
import { MAX_PROFILE_ROOM_MEMBERS, PROFILE_ROOM_POLL_INTERVAL_MS } from './profile-config.js';
import { createQueuedRefresh } from './profile-refresh.js';
const $=(s,r=document)=>r.querySelector(s);
const app=$('#profile-app'),toastNode=$('#profile-toast');
const GOALS=['新しい出会い','友達・趣味仲間','仕事のつながり','新しい価値観','学び・成長','楽しい時間'];
const KEYS=['name','work','effort','goal','values','hobbies','lookingFor','canHelp'];
const LABELS=[['name','お名前（ニックネーム）',20],['work','お仕事・今取り組んでいること',60],['effort','今、頑張っていること',60],['goal','これからの夢・目標',60],['values','大切にしている価値観',180],['hobbies','趣味・好きなこと（プライベートもOK！）',120],['lookingFor','どんな人と出会いたい？（つながりたい人・一緒にやりたいことなど）',180],['canHelp','自分が誰かの力になれること（得意なこと・経験・提供できること）',180]];
let session=null,profile=null,state=null,pollTimer=null,pollErrorNotified=false,saving=false,dirty=false,previewOpen=false,autoSaveTimer=null,saveQueue=Promise.resolve(),editRevision=0;
const openParticipantPreviews=new Map(),openingParticipantPreviews=new Set();
const qs=new URLSearchParams(location.search);
function node(tag,cls='',text=''){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function button(text,fn,secondary=false){const b=node('button',secondary?'button secondary':'button',text);b.type='button';b.addEventListener('click',fn);return b;}
function notify(text){toastNode.textContent=text;toastNode.hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>toastNode.hidden=true,3200);}
function panel(){return node('section','profile-panel');}
async function request(path,{method='GET',body,auth=true}={}){const headers={};if(body)headers['Content-Type']='application/json';if(auth&&session?.token)headers.Authorization='Bearer '+session.token;const res=await fetch(path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});const data=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(new Error(data.message||'通信に失敗しました。'),{code:data.error||'REQUEST_FAILED',status:res.status});return data;}
function persist(){try{localStorage.setItem('unity-profile-session',JSON.stringify(session));}catch{}}
function clear(){const memberId=session?.memberId;session=null;profile=null;state=null;try{localStorage.removeItem('unity-profile-session');if(memberId)localStorage.removeItem('unity-profile-draft:'+memberId);}catch{}clearTimeout(autoSaveTimer);clearInterval(pollTimer);}
function hero(sub='一人ひとりのことを知る、小さなきっかけ。'){const h=node('section','profile-hero');h.append(node('p','eyebrow','UNITY MIX / SELF INTRODUCTION'),node('h1','','自己紹介ルーム'),node('p','profile-muted',sub));return h;}
function startScreen(){
 app.replaceChildren(hero('参加したいルームの4桁コードを入力してください。ルーム作成は運営者向けです。'));
 const join=panel();join.classList.add('profile-entry-join');
 join.append(node('p','eyebrow','FOR PARTICIPANTS / JOIN A ROOM'),node('h2','','ルームに参加する'),node('p','profile-muted','主催者から共有された4桁コードとニックネームで参加できます。'));
 const jf=node('form','profile-form profile-join-form');
 const code=node('input');code.name='code';code.inputMode='numeric';code.pattern='[0-9]{4}';code.maxLength=4;code.placeholder='例：1234';code.required=true;code.autocomplete='one-time-code';code.setAttribute('aria-label','4桁のルームコード');
 code.addEventListener('input',()=>{code.value=code.value.replace(/\D/g,'').slice(0,4);});
 const codeLabel=node('label','','ルームコード（4桁）');codeLabel.append(code);
 const name=node('input');name.name='name';name.maxLength=20;name.placeholder='ニックネーム';name.required=true;name.autocomplete='nickname';
 const nameLabel=node('label','','あなたのニックネーム');nameLabel.append(name);
 const joinButton=node('button','button wide','ルームに参加する ↗');joinButton.type='submit';jf.append(codeLabel,nameLabel,joinButton);
 jf.addEventListener('submit',async e=>{e.preventDefault();joinButton.disabled=true;joinButton.textContent='参加しています…';try{session=await request('/api/profile/rooms/'+code.value+'/join',{method:'POST',body:{name:name.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{joinButton.disabled=false;joinButton.textContent='ルームに参加する ↗';}});
 join.append(jf,node('p','profile-entry-hint','参加URLやQRコードから開いた場合は、コード入力なしで参加画面に進みます。'));app.append(join);
 const create=node('details','profile-panel profile-entry-create');const summary=node('summary','','運営者向け｜自己紹介ルームを作成する');
 create.append(summary,node('p','profile-muted','イベントや交流会の主催者が、新しい参加用ルームを準備するときに使用します。'));
 const f=node('form','profile-form');const label=node('label','','作成者のニックネーム');const input=node('input');input.name='name';input.maxLength=20;input.required=true;input.autocomplete='nickname';label.append(input);
 const kindLabel=node('label','','ルームの用途');const kind=node('select');kind.name='kind';for(const [value,text] of [['community','通常交流会'],['event','イベント']]){const option=node('option','',text);option.value=value;kind.append(option);}kindLabel.append(kind);
 const titleLabel=node('label','','ルーム名');const title=node('input');title.maxLength=60;title.required=true;title.value='Unity交流会';title.placeholder='例：1月24日 新年会';kind.addEventListener('change',()=>{if(title.value==='Unity交流会'||title.value==='イベント交流会')title.value=kind.value==='event'?'イベント交流会':'Unity交流会';});titleLabel.append(title);
 const createButton=node('button','button secondary wide','自己紹介ルームを作成');createButton.type='submit';f.append(label,kindLabel,titleLabel,createButton);
 f.addEventListener('submit',async e=>{e.preventDefault();createButton.disabled=true;createButton.textContent='作成しています…';try{session=await request('/api/profile/rooms',{method:'POST',body:{name:input.value.trim(),kind:kind.value,title:title.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{createButton.disabled=false;createButton.textContent='自己紹介ルームを作成';}});
 create.append(f);app.append(create);
}
function makeForm(p){const form=node('form','profile-form');const examples={work:'例：営業職／エンジニア／学生／個人事業',effort:'例：資格の勉強／運動／新しい仕事への挑戦',goal:'例：海外旅行／独立／新しい趣味を見つける',values:'例：誠実さ／挑戦／思いやり／自由',hobbies:'例：カフェ巡り／旅行／映画／スポーツ',lookingFor:'例：一緒に趣味を楽しめる人／新しい価値観を学び合える人',canHelp:'例：写真撮影／料理／デザイン／仕事の経験'};for(const [key,label,max] of LABELS){const wrap=node('label','',key==='name'?label:label+'（任意）');let field;if(key==='name'){field=node('input');field.maxLength=max;field.required=true;field.readOnly=true;field.setAttribute('aria-label','ルーム参加時のニックネーム');}else{field=node('textarea');field.maxLength=max;field.rows=key==='values'||key==='lookingFor'||key==='canHelp'?3:2;field.required=false;field.placeholder=examples[key]||'';}field.name=key;field.value=p?.[key]||'';field.addEventListener('input',()=>{dirty=true;});const hint=node('span','profile-field-hint',key==='name'?'ルーム参加時に入力したニックネームです':(max+'文字以内 · '+(examples[key]||'')));wrap.append(field,hint);form.append(wrap);}
const group=node('fieldset','');group.style.border='0';group.style.padding='0';group.append(node('legend','field-label','今日のカフェ会で得たいこと（複数選択OK・任意）'));const choices=node('div','profile-goals');for(const value of GOALS){const label=node('label','profile-goal');const check=node('input');check.type='checkbox';check.name='goals';check.value=value;check.checked=(p?.goals||[]).includes(value);label.append(check,node('span','',value));choices.append(label);}group.append(choices);form.append(group);return form;}
function readForm(form){const data=Object.fromEntries(KEYS.map(k=>[k,form.elements[k].value.trim()]));data.goals=[...form.querySelectorAll('input[name=goals]:checked')].map(x=>x.value);return data;}
function formValid(p){return typeof p.name==='string'&&p.name.trim().length>0;}
async function buildImage(p){
 await document.fonts?.ready;
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('画像を作成できませんでした。');
 const measureText=(value,size,weight=400,family='serif')=>{
  ctx.font=`${weight} ${size}px ${family==='sans'?'"Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif':'"Shippori Mincho","Yu Mincho","Hiragino Mincho ProN",serif'}`;
  return ctx.measureText(value).width;
 };
 const layout=getProfileImageLayout(p,measureText);
 const scale=2;
 canvas.width=layout.width*scale;
 canvas.height=layout.height*scale;
 ctx.setTransform(scale,0,0,scale,0,0);
 ctx.imageSmoothingEnabled=true;
 ctx.imageSmoothingQuality='high';
 const C={paper:'#F6F0E5',paperLight:'#FBF7EF',ink:'#493326',muted:'#806D5A',olive:'#A79B70',oliveDark:'#887D55',line:'#BDAA8E',soft:'#E9DFCC',white:'#FCF9F2'};
 const serif='"Shippori Mincho","Yu Mincho","Hiragino Mincho ProN",serif';
 const sans='"Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif';
 const rr=(x,y,w,h,r)=>{
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
 };
 const drawText=(value,x,y,font,color,align='left')=>{
  ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(value,x,y);
 };
 // Warm handmade-paper ground with restrained, deterministic fiber texture.
 ctx.fillStyle=C.paper;ctx.fillRect(0,0,layout.width,layout.height);
 for(let i=0;i<1700;i++){
  const x=(i*97)%layout.width, y=(i*193)%layout.height;
  ctx.fillStyle=i%3===0?'rgba(125,101,72,.035)':'rgba(255,255,255,.22)';
  ctx.fillRect(x,y,1+(i%3),1);
 }
 // Organic corner shapes, inspired by handmade stationery rather than a generic photo overlay.
 ctx.save();
 ctx.fillStyle='rgba(215,199,168,.34)';
 ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(235,0);ctx.bezierCurveTo(190,72,130,112,0,158);ctx.closePath();ctx.fill();
 ctx.fillStyle='rgba(226,214,190,.42)';
 ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(132,0);ctx.bezierCurveTo(105,55,66,89,0,116);ctx.closePath();ctx.fill();
 ctx.fillStyle='rgba(215,199,168,.32)';
 ctx.beginPath();ctx.moveTo(layout.width,layout.height);ctx.lineTo(layout.width-255,layout.height);ctx.bezierCurveTo(layout.width-194,layout.height-75,layout.width-118,layout.height-103,layout.width,layout.height-150);ctx.closePath();ctx.fill();
 ctx.restore();
 // Fine double frame.
 ctx.strokeStyle='rgba(137,117,83,.55)';ctx.lineWidth=1;
 ctx.strokeRect(22,22,layout.width-44,layout.height-44);
 ctx.strokeStyle='rgba(137,117,83,.2)';ctx.strokeRect(29,29,layout.width-58,layout.height-58);

 // Masthead: wordmark, title and mark occupy separate, non-overlapping zones.
 drawText('U n i t y',layout.width/2,43,`italic 48px ${serif}`,C.ink,'center');
 ctx.strokeStyle=C.oliveDark;ctx.lineWidth=1.4;
 ctx.beginPath();ctx.moveTo(300,75);ctx.lineTo(432,75);ctx.moveTo(768,75);ctx.lineTo(900,75);ctx.stroke();
 drawText('カ フ ェ 会',layout.width/2,101,`600 32px ${serif}`,C.ink,'center');
 drawText('自己紹介シート',layout.width/2,143,`600 76px ${serif}`,C.ink,'center');
 // A quiet ribbon accent, drawn as vector artwork so it stays crisp at every output size.
 const ribbonY=235,ribbonW=420,ribbonH=58,ribbonX=(layout.width-ribbonW)/2;
 ctx.fillStyle='#B88C6B';ctx.beginPath();ctx.moveTo(ribbonX,ribbonY+8);ctx.lineTo(ribbonX-27,ribbonY+29);ctx.lineTo(ribbonX,ribbonY+ribbonH);ctx.lineTo(ribbonX+ribbonW,ribbonY+ribbonH);ctx.lineTo(ribbonX+ribbonW+27,ribbonY+29);ctx.lineTo(ribbonX+ribbonW,ribbonY+8);ctx.closePath();ctx.fill();
 drawText('出 会 い と 成 長',layout.width/2,ribbonY+13,`500 28px ${serif}`,'#FFF9EF','center');
 // Brand mark is drawn only in its dedicated right-hand masthead zone.
 const mark=await new Promise(resolve=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>resolve(null);image.src='data:image/jpeg;base64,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';});
 if(mark){
  const maxW=110,maxH=164,ratio=Math.min(maxW/mark.width,maxH/mark.height);
  const w=mark.width*ratio,h=mark.height*ratio;
  ctx.drawImage(mark,layout.width-152+(maxW-w)/2,48+(maxH-h)/2,w,h);
 }

 // Profile fields: labels sit outside the answer frame, matching the supplied editorial reference.
 for(const field of layout.fields){
  ctx.fillStyle=C.olive;ctx.fillRect(field.x,field.labelY+3,7,field.labelLines.length*field.labelLine-5);
  field.labelLines.forEach((line,i)=>drawText(line,field.x+23,field.labelY+i*field.labelLine,`600 ${field.labelFont}px ${serif}`,C.ink));
  rr(field.x,field.y,field.width,field.height,15);
  ctx.fillStyle='rgba(255,252,245,.32)';ctx.fill();
  ctx.strokeStyle='#8E7A5D';ctx.lineWidth=1.5;ctx.stroke();
  field.lines.forEach((line,i)=>drawText(line,field.textX,field.textY+i*field.answerLine,`400 ${field.answerFont}px ${sans}`,C.ink));
 }
 // Goals section uses a dedicated header band; the heading never overlaps the options.
 rr(layout.padding,layout.goalsTop,layout.contentWidth,layout.goalsHeight,20);
 ctx.fillStyle='rgba(255,251,243,.24)';ctx.fill();
 ctx.strokeStyle='#8E7A5D';ctx.lineWidth=1.5;ctx.stroke();
 ctx.fillStyle=C.olive;rr(layout.padding+1,layout.goalsTop+1,layout.contentWidth-2,65,18);ctx.fill();
 drawText('今日のカフェ会で得たいこと',layout.padding+24,layout.goalsTop+15,`600 27px ${serif}`,'#FFFDF7');
 drawText('複数選択 OK',layout.width-layout.padding-24,layout.goalsTop+22,`500 16px ${sans}`,'#FFFDF7','right');
 for(const choice of layout.goals){
  const boxX=choice.x+8,boxY=choice.y+9;
  rr(boxX,boxY,25,25,4);
  ctx.fillStyle=choice.selected?C.oliveDark:'rgba(255,252,245,.2)';ctx.fill();
  ctx.strokeStyle=C.ink;ctx.lineWidth=1.6;ctx.stroke();
  if(choice.selected){
   ctx.strokeStyle='#FFFDF7';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(boxX+5,boxY+13);ctx.lineTo(boxX+10,boxY+19);ctx.lineTo(boxX+21,boxY+6);ctx.stroke();
  }
  drawText(choice.value,boxX+39,choice.y+5,`400 23px ${serif}`,C.ink);
 }
 // Closing signature.
 const footerY=layout.footerY;
 ctx.strokeStyle=C.oliveDark;ctx.lineWidth=1.2;
 ctx.beginPath();ctx.moveTo(120,footerY+25);ctx.lineTo(290,footerY+25);ctx.moveTo(910,footerY+25);ctx.lineTo(1080,footerY+25);ctx.stroke();
 drawText('一生ものの仲間と成長する。',layout.width/2,footerY,`600 37px ${serif}`,C.ink,'center');
 drawText('U n i t y   C o m m u n i t y',layout.width/2,footerY+55,`400 19px ${serif}`,C.muted,'center');
 return await new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('画像を作成できませんでした。')),'image/png');
 });
}
async function download(blob,name){try{const file=new File([blob],name,{type:'image/png'});if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Unity 自己紹介シート'});return;}}catch(error){if(error?.name==='AbortError')return;}const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=name;a.rel='noopener';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}

function zipCrc32(bytes){
 let crc=0xffffffff;
 for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 return (crc^0xffffffff)>>>0;
}
function makeZip(entries){
 const encoder=new TextEncoder(),parts=[],central=[];
 const now=new Date(),dosTime=(now.getHours()<<11)|(now.getMinutes()<<5)|Math.floor(now.getSeconds()/2);
 const dosDate=((Math.max(1980,now.getFullYear())-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
 let offset=0;
 for(const entry of entries){
  const name=encoder.encode(entry.name),data=entry.data,crc=zipCrc32(data);
  const local=new Uint8Array(30+name.length),lv=new DataView(local.buffer);
  lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0x0800,true);lv.setUint16(8,0,true);
  lv.setUint16(10,dosTime,true);lv.setUint16(12,dosDate,true);lv.setUint32(14,crc,true);
  lv.setUint32(18,data.length,true);lv.setUint32(22,data.length,true);lv.setUint16(26,name.length,true);lv.setUint16(28,0,true);local.set(name,30);
  parts.push(local,data);
  const header=new Uint8Array(46+name.length),cv=new DataView(header.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);
  cv.setUint16(12,dosTime,true);cv.setUint16(14,dosDate,true);cv.setUint32(16,crc,true);
  cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);
  cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint16(36,0,true);
  cv.setUint32(38,0,true);cv.setUint32(42,offset,true);header.set(name,46);
  central.push(header);offset+=local.length+data.length;
 }
 const centralSize=central.reduce((sum,item)=>sum+item.length,0);
 const end=new Uint8Array(22),ev=new DataView(end.buffer);
 ev.setUint32(0,0x06054b50,true);ev.setUint16(4,0,true);ev.setUint16(6,0,true);
 ev.setUint16(8,entries.length,true);ev.setUint16(10,entries.length,true);
 ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);ev.setUint16(20,0,true);
 return new Blob([...parts,...central,end],{type:'application/zip'});
}
async function downloadZip(blob,name){
 try{const file=new File([blob],name,{type:'application/zip'});if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Unity MIX 公開済み自己紹介シート'});return 'shared';}}
 catch(error){if(error?.name==='AbortError')return 'cancelled';}
 const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=name;a.rel='noopener';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);return 'download-started';
}
function safeZipName(value){
 const clean=String(value||'participant').normalize('NFKC').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/\s+/g,'_').replace(/^\.+|\.+$/g,'').slice(0,40);
 return clean||'participant';
}
async function downloadPublishedSheets(buttonNode){
 if(buttonNode.disabled)return;
 buttonNode.disabled=true;buttonNode.textContent='シートを準備しています…';
 try{
  const latest=await refreshLatest();
  if(!latest.host)throw new Error('一括保存はルーム作成者のみ利用できます。');
  const response=await request('/api/profile/rooms/'+encodeURIComponent(latest.code)+'/export?memberId='+encodeURIComponent(session.memberId));
  if(!Array.isArray(response.participants))throw new Error('公開済みシートの一覧を取得できませんでした。');
  if(!response.participants.length){notify('保存できる公開済みシートがありません。');return;}
  const entries=[];
  for(let index=0;index<response.participants.length;index++){
   const person=response.participants[index];
   if(!person?.published||!person.profile)continue;
   const png=await buildImage(person.profile);
   const filename=String(index+1).padStart(2,'0')+'_'+safeZipName(person.name)+'.png';
   entries.push({name:filename,data:new Uint8Array(await png.arrayBuffer())});
   buttonNode.textContent='画像を作成中… '+entries.length+'/'+response.participants.length;
  }
  if(!entries.length){notify('保存できる公開済みシートがありません。');return;}
  const archive=makeZip(entries);
  const stamp=new Date().toISOString().slice(0,10).replace(/-/g,'');
  const delivery=await downloadZip(archive,'Unity-MIX_'+safeZipName(response.title)+'_'+response.code+'_'+stamp+'.zip');
  if(delivery==='cancelled'){notify('ZIPの保存をキャンセルしました。');return;}
  if(delivery==='shared')notify('公開済みシート '+entries.length+'人分を共有しました。');
  else notify('ZIPファイルのダウンロードを開始しました。');
 }catch(error){notify(error.message||'一括保存に失敗しました。通信状態を確認してください。');}
 finally{buttonNode.disabled=false;buttonNode.textContent='公開済みシートを一括保存（ZIP）';}
}

function enqueueProfileSave(p){const current=session;if(!current)throw new Error('ルームへの接続が終了しました。');const task=saveQueue.catch(()=>{}).then(()=>request(`/api/profile/rooms/${current.code}/profile`,{method:'PUT',body:{memberId:current.memberId,token:current.token,profile:p},auth:false}));saveQueue=task;return task;}
async function saveProfile(form,announce=true){clearTimeout(autoSaveTimer);const p=readForm(form),revision=editRevision;if(!formValid(p))throw new Error('ニックネームを確認してください。');if(saving)throw new Error('保存中です。');saving=true;try{await enqueueProfileSave(p);profile=p;if(editRevision===revision){dirty=false;try{localStorage.removeItem('unity-profile-draft:'+session.memberId);}catch{}}if(announce)notify('入力内容を保存しました。');return p;}finally{saving=false;}}
function handleRoomRefreshError(error){if(error.code==='ROOM_NOT_FOUND'||error.code==='BAD_SESSION'){clear();app.replaceChildren(hero('この自己紹介ルームは終了したか、参加情報の有効期限が切れました。'));app.append(button('新しいルームを作成する',startScreen));return;}if(!pollErrorNotified){pollErrorNotified=true;notify('最新の参加状況を取得できません。通信が戻ると自動で再同期します。');}}
function startRoomPolling(){clearInterval(pollTimer);if(!session)return;pollTimer=setInterval(()=>refresh().catch(handleRoomRefreshError),PROFILE_ROOM_POLL_INTERVAL_MS);}
async function enterRoom(){clearInterval(pollTimer);const url=new URL(location.href);url.searchParams.set('room',session.code);history.replaceState(null,'',url);await refresh();startRoomPolling();}
const refreshRoomState=createQueuedRefresh(async()=>{
 const currentSession=session;
 if(!currentSession)return state;
 const next=await request(`/api/profile/rooms/${currentSession.code}?memberId=${encodeURIComponent(currentSession.memberId)}`);
 if(session!==currentSession)return state;
 if(!next||!Array.isArray(next.participants))throw new Error('最新の参加者情報を正しく取得できませんでした。');
 state=next;pollErrorNotified=false;
 renderRoom();
 return state;
},()=>!!session);
async function refresh(){return refreshRoomState();}
async function refreshLatest(){
 if(!session)throw new Error('ルームへの接続が終了しました。');
 const latest=await refreshRoomState();
 if(!latest||!Array.isArray(latest.participants))throw new Error('最新の参加者情報を確認できませんでした。');
 return latest;
}
function fillParticipantCards(cards){
 cards.replaceChildren();
 for(const person of state.participants){
  const card=node('article','profile-person');
  card.append(node('strong','',person.name),node('span','profile-status',person.published?'公開中':'未公開'));
  if(person.published){
   const previewKey=`${session?.code||''}:${person.id}`;
   const view=button('シートを見る',async()=>{
    const opened=openParticipantPreviews.get(previewKey);
    if(opened?.isConnected){opened.scrollIntoView({behavior:'smooth',block:'start'});return;}
    if(openingParticipantPreviews.has(previewKey))return;
    openingParticipantPreviews.add(previewKey);view.disabled=true;view.textContent='シートを準備中…';
    try{const blob=await buildImage(person.profile);showPreview(person.profile,blob,true,previewKey,!!state.host);}
    catch(e){notify(e.message||'シートを表示できませんでした。');}
    finally{openingParticipantPreviews.delete(previewKey);view.disabled=false;view.textContent='シートを見る';}
   },true);
   card.append(view);
  }else if(person.id===state.selfId)card.append(node('span','small muted','あなたの入力内容は他の参加者には表示されません。'));
  else card.append(node('span','small muted','公開されるとここに表示されます。'));
  cards.append(card);
 }
}
function fillAdminMembers(container){
 if(!container)return;
 const fragment=document.createDocumentFragment();
 for(const person of state.participants){
  if(person.id===state.selfId)continue;
  const remove=button(`${person.name} さんを退出させる`,async()=>{
   if(remove.disabled||!confirm(`${person.name} さんをルームから退出させますか？`))return;
   remove.disabled=true;
   try{
    await request(`/api/profile/rooms/${session.code}/members/${encodeURIComponent(person.id)}`,{method:'DELETE',body:{memberId:session.memberId,token:session.token},auth:false});
    await refresh();
   }catch(error){notify(error.message||'参加者を退出させられませんでした。');remove.disabled=false;}
  },true);
  remove.dataset.memberId=person.id;
  fragment.append(remove);
 }
 container.replaceChildren(fragment);
}
function renderRoom(){
 const existing=$('#profile-room-list');
 if(existing){
  const count=$('#profile-room-count');if(count)count.textContent=`${state.participants.length} / ${MAX_PROFILE_ROOM_MEMBERS} 人が参加中`;const roomStatus=$('#profile-join-status');if(roomStatus){roomStatus.textContent=state.joinClosed?'参加受付を締め切りました':'参加受付中';roomStatus.className=state.joinClosed?'profile-room-status is-closed':'profile-room-status';}
  const adminCount=$('#profile-admin-count');if(adminCount)adminCount.textContent=`参加者 ${state.participants.length}/${MAX_PROFILE_ROOM_MEMBERS}人 · ${state.participants.filter(x=>x.published).length}人が公開済み`;
  const joinToggle=$('#profile-join-toggle');if(joinToggle)joinToggle.textContent=state.joinClosed?'参加受付を再開する':'参加受付を締め切る';
  fillParticipantCards($('#profile-participants'));
  fillAdminMembers($('#profile-admin-members'));
  return;
 }
 app.replaceChildren(hero(state.title+' · 公開したシートは同じルームの参加者だけが閲覧できます。'));
 const top=panel();top.append(node('p','eyebrow',state.kind==='event'?'EVENT ROOM':'COMMUNITY ROOM'),node('h2','',state.title),node('div','profile-room-code',session.code));
 const count=node('p','profile-muted',`${state.participants.length} / ${MAX_PROFILE_ROOM_MEMBERS} 人が参加中`);count.id='profile-room-count';const roomStatus=node('p',state.joinClosed?'profile-room-status is-closed':'profile-room-status',state.joinClosed?'参加受付を締め切りました':'参加受付中');roomStatus.id='profile-join-status';top.append(count,roomStatus);
 const qr=node('img','profile-qr');qr.src=`/api/profile/qr?room=${session.code}`;qr.alt='参加用QRコード';
 top.append(qr,node('p','profile-muted','QRコード・参加URL・4桁コードを共有してください。閲覧にはルームへの参加が必要です。'),node('p','profile-muted','参加者一覧と公開状態は数秒ごとに自動更新されます。最終操作から24時間でルームは終了します。完成画像は各自で保存してください。'));
 const copy=button('参加URLをコピー',()=>navigator.clipboard?.writeText(location.origin+'/profile.html?room='+session.code).then(()=>notify('参加URLをコピーしました。')).catch(()=>notify('コピーできませんでした。')),true);top.append(copy,button('ルームコードをコピー',()=>navigator.clipboard?.writeText(session.code).then(()=>notify('コードをコピーしました。')).catch(()=>notify('コピーできませんでした。')),true));app.append(top);
 const self=state.participants.find(x=>x.id===state.selfId);const editor=panel();editor.append(node('h2','','あなたの自己紹介シート'));
 const draft=(()=>{try{return JSON.parse(localStorage.getItem('unity-profile-draft:'+session.memberId));}catch{return null;}})();
 const form=makeForm({...self?.profile,...(draft||profile||{})});
 const saveStatus=node('p','profile-muted','入力内容は自動保存されます。');
 const save=button('入力内容を保存',async()=>{save.disabled=true;try{await saveProfile(form);await refresh();}catch(e){notify(e.message);}finally{save.disabled=false;}});
 const preview=button('完成画像をプレビュー',async()=>{try{const p=await saveProfile(form,false);const blob=await buildImage(p);showPreview(p,blob);}catch(e){notify(e.message);}},true);
 const publish=button('ルームのみんなに公開する',async()=>{
  if(publish.disabled)return;
  publish.disabled=true;
  const revision=editRevision;
  form.inert=true;
  try{
   await saveProfile(form,false);
   if(editRevision!==revision)throw new Error('保存中に入力内容が変更されました。最新の内容を保存してから、もう一度公開してください。');
   const result=await request(`/api/profile/rooms/${session.code}/publish`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});
   if(result?.published!==true)throw new Error('公開処理の完了をサーバーで確認できませんでした。もう一度お試しください。');
   const latest=await refreshLatest();
   const self=latest.participants.find(person=>person.id===latest.selfId);
   if(!self?.published)throw new Error('公開リクエスト後の最新状態で公開を確認できませんでした。通信状態を確認して再度お試しください。');
   notify('自己紹介シートの公開を確認しました。');
  }catch(e){notify(e.message||'公開できませんでした。');}
  finally{form.inert=false;publish.disabled=false;}
 });
 editor.append(form,saveStatus,node('div','profile-actions'));editor.querySelector('.profile-actions').append(save,preview,publish);
 for(const eventName of ['input','change'])form.addEventListener(eventName,()=>{
  dirty=true;editRevision++;const revision=editRevision,draftValue=readForm(form);try{localStorage.setItem('unity-profile-draft:'+session.memberId,JSON.stringify(draftValue));}catch{}
  clearTimeout(autoSaveTimer);autoSaveTimer=setTimeout(async()=>{
   if(!formValid(draftValue)){saveStatus.textContent='ニックネームを確認すると自動保存されます。自由記述・選択項目は空欄でも大丈夫です。';return;}
   try{await enqueueProfileSave(draftValue);if(editRevision===revision){profile=draftValue;dirty=false;saveStatus.textContent='✓ 入力内容を保存しました。';try{localStorage.removeItem('unity-profile-draft:'+session.memberId);}catch{}}else{saveStatus.textContent='新しい入力内容を保存しています。';}}
   catch(error){saveStatus.textContent='自動保存できませんでした。通信を確認して「入力内容を保存」を押してください。';}
  },1200);
 });
 const list=panel();list.id='profile-room-list';
 const listHeading=node('div','profile-room-heading');
 listHeading.append(node('h2','','ルームの自己紹介'));
 const refreshButton=button('↻ 更新',async()=>{
  if(refreshButton.disabled)return;
  refreshButton.disabled=true;refreshButton.textContent='更新中…';refreshButton.setAttribute('aria-busy','true');
  try{
   const latest=await refreshLatest();
   const publishedCount=latest.participants.filter(person=>person.published).length;
   const checkedAt=new Date().toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
   notify(`最新状態を確認しました：公開済み ${publishedCount}/${latest.participants.length}人（${checkedAt}）`);
  }catch(error){
   handleRoomRefreshError(error);
   notify(error.message||'更新できませんでした。通信状態を確認して、もう一度お試しください。');
  }finally{
   refreshButton.disabled=false;refreshButton.textContent='↻ 更新';refreshButton.removeAttribute('aria-busy');
  }
 },true);
 refreshButton.classList.add('profile-refresh-button');
 refreshButton.setAttribute('aria-label','参加者の公開状態を手動で更新');
 refreshButton.title='参加者の公開状態を最新に更新';
 listHeading.append(refreshButton);
 list.append(listHeading,node('p','profile-muted','公開されたシートは、ルーム参加者全員が閲覧できます。'));
 const cards=node('div','profile-participants');cards.id='profile-participants';fillParticipantCards(cards);list.append(cards);app.append(editor,list);
 if(state.host){const end=panel();end.id='profile-room-admin';end.append(node('h2','','ルーム管理'));const adminCount=node('p','profile-muted',`参加者 ${state.participants.length}/${MAX_PROFILE_ROOM_MEMBERS}人 · ${state.participants.filter(x=>x.published).length}人が公開済み`);adminCount.id='profile-admin-count';end.append(adminCount);const bulkDownload=button('公開済みシートを一括保存（ZIP）',()=>downloadPublishedSheets(bulkDownload),true);bulkDownload.id='profile-bulk-download';end.append(bulkDownload);const joinToggle=button(state.joinClosed?'参加受付を再開する':'参加受付を締め切る',async()=>{if(joinToggle.disabled)return;const closing=!state.joinClosed;joinToggle.disabled=true;joinToggle.textContent=closing?'受付を締め切っています…':'受付を再開しています…';try{const result=await request(`/api/profile/rooms/${session.code}/${closing?'close-join':'open-join'}`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});if(typeof result.joinClosed!=='boolean')throw new Error('受付状態を確認できませんでした。画面を更新してください。');state={...state,joinClosed:result.joinClosed};joinToggle.textContent=state.joinClosed?'参加受付を再開する':'参加受付を締め切る';notify(state.joinClosed?'参加受付を締め切りました。新しい参加者は入室できません。':'参加受付を再開しました。');try{await refresh();}catch(error){notify('受付状態は更新しましたが、一覧の再取得に失敗しました。画面を更新してください。');}}catch(e){joinToggle.textContent=state.joinClosed?'参加受付を再開する':'参加受付を締め切る';notify(e.name==='AbortError'?'通信がタイムアウトしました。接続を確認してください。':e.message||'受付状態を更新できませんでした。');}finally{joinToggle.disabled=false;}} ,true);joinToggle.id='profile-join-toggle';end.append(joinToggle);const adminMembers=node('div','profile-admin-members');adminMembers.id='profile-admin-members';end.append(adminMembers);fillAdminMembers(adminMembers);end.append(button('ルームを終了する',async()=>{if(!confirm('このルームを終了しますか？参加者とプロフィールデータは削除されます。'))return;try{await request(`/api/profile/rooms/${session.code}/end`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});clear();history.replaceState(null,'','/profile.html');startScreen();}catch(e){notify(e.message);}},true));app.append(end);}else{const leave=panel();leave.append(node('h2','','ルームから退出する'),node('p','profile-muted','退出すると、このルームの自己紹介や参加者一覧を閲覧できなくなります。'));leave.append(button('このルームから退出する',async()=>{if(!confirm('このルームから退出しますか？'))return;try{await request(`/api/profile/rooms/${session.code}/leave`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});clear();history.replaceState(null,'','/profile.html');startScreen();}catch(e){notify(e.message);}},true));app.append(leave);}
}
function showPreview(p,blob,readonly=false,dedupeKey=null,allowDownload=!readonly){
 const key=dedupeKey||(session?`${session.code}:${session.memberId}`:null);
 const existing=key?openParticipantPreviews.get(key):null;
 if(existing?.isConnected){existing.scrollIntoView({behavior:'smooth',block:'start'});return existing;}
 const objectUrl=URL.createObjectURL(blob),modal=panel();modal.classList.add('profile-preview-modal');
 modal.append(node('h2','','完成した自己紹介シート'));
 const img=node('img','profile-template');img.src=objectUrl;img.alt='完成したUnity自己紹介シート';modal.append(img);
 if(allowDownload)modal.append(button('PNG画像を保存',()=>download(blob,`Unity-自己紹介-${p.name}.png`)));
 else modal.append(node('p','profile-muted','他の参加者のシートは閲覧のみです。画像の保存はできません。'));
 if(!readonly)modal.append(node('p','profile-muted','保存した画像は、写真アプリやLINEで共有できます。'));
 if(key)openParticipantPreviews.set(key,modal);
 const back=button('閉じる',()=>{modal.remove();if(key&&openParticipantPreviews.get(key)===modal)openParticipantPreviews.delete(key);previewOpen=!!app.querySelector('.profile-preview-modal');URL.revokeObjectURL(objectUrl);refresh().catch(()=>{});},true);
 modal.append(back);app.append(modal);previewOpen=true;modal.scrollIntoView({behavior:'smooth',block:'start'});return modal;
}
async function boot(){app.replaceChildren();const saved=(()=>{try{return JSON.parse(localStorage.getItem('unity-profile-session'));}catch{return null;}})();const room=qs.get('room');if(room&&/^\d{4}$/.test(room)){if(saved?.code===room&&saved?.memberId&&saved?.token){session=saved;try{await enterRoom();return;}catch{clear();}}const p=panel();p.append(hero('ルームに参加するにはニックネームを入力してください。'));const f=node('form','profile-form'),name=node('input');name.maxLength=20;name.required=true;name.autocomplete='nickname';const nameLabel=node('label','','ニックネーム');nameLabel.append(name);const b=node('button','button','このルームに参加');b.type='submit';f.append(nameLabel,b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{session=await request(`/api/profile/rooms/${room}/join`,{method:'POST',body:{name:name.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{b.disabled=false;}});app.append(p);app.append(f);return;}
if(saved?.code&&saved?.memberId&&saved?.token){session=saved;try{await enterRoom();return;}catch{clear();}}
startScreen();}
window.addEventListener('online',()=>{if(session)refresh().catch(handleRoomRefreshError);});
window.addEventListener('focus',()=>{if(session)refresh().catch(handleRoomRefreshError);});
window.addEventListener('pageshow',()=>{if(session){refresh().catch(handleRoomRefreshError);if(!pollTimer)startRoomPolling();}});
document.addEventListener('visibilitychange',()=>{if(session&&document.visibilityState==='visible')refresh().catch(handleRoomRefreshError);});
window.addEventListener('pagehide',()=>{clearInterval(pollTimer);pollTimer=null;});
boot().catch(e=>{app.replaceChildren(hero('接続できませんでした。'));app.append(node('p','profile-error',e.message),button('再読み込み',()=>location.reload()));});
