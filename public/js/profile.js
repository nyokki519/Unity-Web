import { getProfileImageLayout } from './profile-image-layout.js';
const $=(s,r=document)=>r.querySelector(s);
const app=$('#profile-app'),toastNode=$('#profile-toast');
const GOALS=['新しい出会い','友達・趣味仲間','仕事のつながり','新しい価値観','学び・成長','楽しい時間'];
const KEYS=['name','work','effort','goal','values','hobbies','lookingFor','canHelp'];
const LABELS=[['name','お名前（ニックネーム）',20],['work','お仕事・今取り組んでいること',60],['effort','今、頑張っていること',60],['goal','これからの夢・目標',60],['values','大切にしている価値観',180],['hobbies','趣味・好きなこと（プライベートもOK！）',120],['lookingFor','どんな人と出会いたい？（つながりたい人・一緒にやりたいことなど）',180],['canHelp','自分が誰かの力になれること（得意なこと・経験・提供できること）',180]];
let session=null,profile=null,state=null,pollTimer=null,saving=false,dirty=false,previewOpen=false,autoSaveTimer=null,saveQueue=Promise.resolve(),editRevision=0;
const qs=new URLSearchParams(location.search);
function node(tag,cls='',text=''){const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;}
function button(text,fn,secondary=false){const b=node('button',secondary?'button secondary':'button',text);b.type='button';b.addEventListener('click',fn);return b;}
function notify(text){toastNode.textContent=text;toastNode.hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>toastNode.hidden=true,3200);}
function panel(){return node('section','profile-panel');}
async function request(path,{method='GET',body,auth=true}={}){const headers={};if(body)headers['Content-Type']='application/json';if(auth&&session?.token)headers.Authorization='Bearer '+session.token;const res=await fetch(path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});const data=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(new Error(data.message||'通信に失敗しました。'),{code:data.error||'REQUEST_FAILED',status:res.status});return data;}
function persist(){try{localStorage.setItem('unity-profile-session',JSON.stringify(session));}catch{}}
function clear(){const memberId=session?.memberId;session=null;profile=null;state=null;try{localStorage.removeItem('unity-profile-session');if(memberId)localStorage.removeItem('unity-profile-draft:'+memberId);}catch{}clearTimeout(autoSaveTimer);clearInterval(pollTimer);}
function hero(sub='一人ひとりのことを知る、小さなきっかけ。'){const h=node('section','profile-hero');h.append(node('p','eyebrow','UNITY MIX / SELF INTRODUCTION'),node('h1','','自己紹介ルーム'),node('p','profile-muted',sub));return h;}
function startScreen(){app.replaceChildren(hero('イベントでも通常交流会でも、ルームごとに自己紹介を共有できます。'));const p=panel();p.append(node('h2','','ルームをつくる'));const f=node('form','profile-form');const label=node('label','','あなたのニックネーム');const input=node('input');input.name='name';input.maxLength=20;input.required=true;input.autocomplete='nickname';label.append(input);const kindLabel=node('label','','ルームの用途');const kind=node('select');kind.name='kind';for(const [value,text] of [['community','通常交流会'],['event','イベント']]){const option=node('option','',text);option.value=value;kind.append(option);}kindLabel.append(kind);const titleLabel=node('label','','ルーム名');const title=node('input');title.maxLength=60;title.required=true;title.value='Unity交流会';title.placeholder='例：1月24日 新年会';kind.addEventListener('change',()=>{if(title.value==='Unity交流会'||title.value==='イベント交流会')title.value=kind.value==='event'?'イベント交流会':'Unity交流会';});titleLabel.append(title);const b=node('button','button wide','自己紹介ルームを作成');b.type='submit';f.append(label,kindLabel,titleLabel,b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{session=await request('/api/profile/rooms',{method:'POST',body:{name:input.value.trim(),kind:kind.value,title:title.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{b.disabled=false;}});p.append(f);app.append(p);
const j=panel();j.append(node('h2','','ルームに参加する'));const jf=node('form','profile-form');const code=node('input');code.name='code';code.inputMode='numeric';code.pattern='[0-9]{4}';code.maxLength=4;code.placeholder='4桁のルームコード';code.required=true;const codeLabel=node('label','','ルームコード');codeLabel.append(code);const name=node('input');name.name='name';name.maxLength=20;name.placeholder='ニックネーム';name.required=true;name.autocomplete='nickname';const nameLabel=node('label','','ニックネーム');nameLabel.append(name);const join=node('button','button secondary wide','コードで参加');join.type='submit';jf.append(codeLabel,nameLabel,join);jf.addEventListener('submit',async e=>{e.preventDefault();join.disabled=true;try{session=await request('/api/profile/rooms/'+code.value+'/join',{method:'POST',body:{name:name.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{join.disabled=false;}});j.append(jf);app.append(j);
const saved=(()=>{try{return JSON.parse(localStorage.getItem('unity-profile-session'));}catch{return null;}})();if(saved?.code&&saved?.memberId&&saved?.token){app.append(button('前回の自己紹介ルームに戻る',async()=>{session=saved;await enterRoom();}));}
}
function makeForm(p){const form=node('form','profile-form');const examples={work:'例：営業職／エンジニア／学生／個人事業',effort:'例：資格の勉強／運動／新しい仕事への挑戦',goal:'例：海外旅行／独立／新しい趣味を見つける',values:'例：誠実さ／挑戦／思いやり／自由',hobbies:'例：カフェ巡り／旅行／映画／スポーツ',lookingFor:'例：一緒に趣味を楽しめる人／新しい価値観を学び合える人',canHelp:'例：写真撮影／料理／デザイン／仕事の経験'};for(const [key,label,max] of LABELS){const wrap=node('label','',label);let field;if(key==='name'){field=node('input');field.maxLength=max;field.required=true;field.readOnly=true;field.setAttribute('aria-label','ルーム参加時のニックネーム');}else{field=node('textarea');field.maxLength=max;field.rows=key==='values'||key==='lookingFor'||key==='canHelp'?3:2;field.required=true;field.placeholder=examples[key]||'';}field.name=key;field.value=p?.[key]||'';field.addEventListener('input',()=>{dirty=true;});const hint=node('span','profile-field-hint',key==='name'?'ルーム参加時に入力したニックネームです':(max+'文字以内 · '+(examples[key]||'')));wrap.append(field,hint);form.append(wrap);}
const group=node('fieldset','');group.style.border='0';group.style.padding='0';group.append(node('legend','field-label','今日のカフェ会で得たいこと（複数選択OK）'));const choices=node('div','profile-goals');for(const value of GOALS){const label=node('label','profile-goal');const check=node('input');check.type='checkbox';check.name='goals';check.value=value;check.checked=(p?.goals||[]).includes(value);label.append(check,node('span','',value));choices.append(label);}group.append(choices);form.append(group);return form;}
function readForm(form){const data=Object.fromEntries(KEYS.map(k=>[k,form.elements[k].value.trim()]));data.goals=[...form.querySelectorAll('input[name=goals]:checked')].map(x=>x.value);return data;}
function formValid(p){return KEYS.every(k=>p[k])&&p.goals.length>0;}
async function buildImage(p){
 await document.fonts?.ready;
 const canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('画像を作成できませんでした。');
 const measureText=(text,size,weight=500)=>{
  ctx.font=`${weight} ${size}px "Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif`;
  return ctx.measureText(text).width;
 };
 const layout=getProfileImageLayout(p,measureText);
 const scale=2;
 canvas.width=layout.width*scale;
 canvas.height=layout.height*scale;
 ctx.setTransform(scale,0,0,scale,0,0);
 ctx.imageSmoothingEnabled=true;
 ctx.imageSmoothingQuality='high';
 const loadImage=src=>new Promise(resolve=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>resolve(null);
  image.src=src;
 });
 const [photo,mark]=await Promise.all([
  loadImage('/rating/verified/real-coffee.jpg'),
  loadImage('/assets/unity-mark.webp')
 ]);
 const C={paper:'#f5f0e7',paper2:'#eee5d8',ink:'#342a24',muted:'#827367',line:'#d8cabc',accent:'#a96f55',white:'#fffdf8'};
 const rr=(x,y,w,h,r)=>{
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
 };
 const text=(value,x,y,font,color,align='left')=>{
  ctx.font=font;ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(value,x,y);
 };
 // Warm paper base; the cafe photograph is deliberately visible in the editorial masthead.
 ctx.fillStyle=C.paper;ctx.fillRect(0,0,layout.width,layout.height);
 if(photo){
  const ratio=Math.max(layout.width/photo.width,layout.heroHeight/photo.height);
  const w=photo.width*ratio,h=photo.height*ratio;
  ctx.save();ctx.beginPath();ctx.rect(0,0,layout.width,layout.heroHeight);ctx.clip();
  ctx.drawImage(photo,(layout.width-w)/2,(layout.heroHeight-h)/2,w,h);
  ctx.fillStyle='rgba(244,237,225,.48)';ctx.fillRect(0,0,layout.width,layout.heroHeight);
  ctx.restore();
 }else{
  ctx.fillStyle=C.paper2;ctx.fillRect(0,0,layout.width,layout.heroHeight);
 }
 // A clean paper panel rises over the photo, keeping the title readable without hiding the image.
 ctx.fillStyle=C.paper;ctx.fillRect(0,layout.heroHeight-28,layout.width,layout.height-layout.heroHeight+28);
 ctx.fillStyle=C.accent;ctx.fillRect(0,0,layout.width,7);
 ctx.strokeStyle='rgba(169,111,85,.42)';ctx.lineWidth=1;
 ctx.strokeRect(24,24,layout.width-48,layout.height-48);
 // Brand mark is isolated in the masthead; it never sits behind or beside the title.
 if(mark){ctx.drawImage(mark,layout.width-layout.padding-58,48,58,58);}
 text('UNITY',layout.width-layout.padding-72,119,'600 17px "Yu Gothic",sans-serif',C.ink,'right');
 text('CAFE COMMUNITY  /  PROFILE',layout.width-layout.padding,151,'600 15px "Yu Gothic",sans-serif',C.accent,'right');
 text('A PLACE TO MEET, CONNECT & GROW',layout.padding,56,'600 16px "Yu Gothic",sans-serif',C.accent);
 text('自己紹介シート',layout.padding,142,'600 54px "Yu Mincho","Hiragino Mincho ProN",serif',C.ink);
 text('好きなこと、これからのこと。あなたらしさを少しずつ。',layout.padding,216,'400 20px "Yu Gothic",sans-serif','#65584d');
 ctx.strokeStyle='rgba(169,111,85,.58)';ctx.beginPath();ctx.moveTo(layout.padding,275);ctx.lineTo(layout.width-layout.padding,275);ctx.stroke();
 // Numbered editorial cards: consistent label baseline and a separately measured answer area.
 for(const field of layout.fields){
  ctx.save();ctx.shadowColor='rgba(68,48,35,.055)';ctx.shadowBlur=12;ctx.shadowOffsetY=4;
  rr(field.x,field.y,field.width,field.height,7);ctx.fillStyle='rgba(255,253,248,.97)';ctx.fill();
  ctx.restore();
  rr(field.x,field.y,field.width,field.height,7);ctx.strokeStyle=C.line;ctx.lineWidth=1.2;ctx.stroke();
  ctx.fillStyle=C.accent;ctx.fillRect(field.x,field.y+15,3,field.height-30);
  text(String(field.index).padStart(2,'0'),field.textX,field.labelY,'600 15px "Yu Gothic",sans-serif',C.accent);
  text(field.label,field.textX+38,field.labelY-2,`600 ${field.labelFont}px "Yu Gothic",sans-serif`,C.accent);
  field.lines.forEach((line,i)=>text(line,field.textX,field.textY+i*field.lineHeight,`500 ${field.fontSize}px "Yu Gothic","Hiragino Kaku Gothic ProN",sans-serif`,C.ink));
 }
 // The final card has its own measured heading area; chips always begin below it.
 rr(layout.padding,layout.goalsTop,layout.cardWidth,layout.goalsHeight,7);
 ctx.fillStyle='#e9d9ca';ctx.fill();
 ctx.strokeStyle='#d5c0ae';ctx.lineWidth=1.2;ctx.stroke();
 ctx.fillStyle=C.accent;ctx.fillRect(layout.padding,layout.goalsTop+15,3,layout.goalsHeight-30);
 text('TODAY AT UNITY',layout.padding+28,layout.goalsTop+22,'600 14px "Yu Gothic",sans-serif',C.accent);
 text('今日のカフェ会で得たいこと',layout.padding+28,layout.goalsTop+47,'600 25px "Yu Mincho","Hiragino Mincho ProN",serif',C.ink);
 for(const chip of layout.chips){
  rr(chip.x,chip.y,chip.width,chip.height,5);ctx.fillStyle=C.white;ctx.fill();
  ctx.strokeStyle='#d2bca9';ctx.lineWidth=1.2;ctx.stroke();
  text(chip.value,chip.x+18,chip.y+12,'500 20px "Yu Gothic",sans-serif',C.ink);
 }
 ctx.strokeStyle='rgba(169,111,85,.55)';ctx.lineWidth=1;
 ctx.beginPath();ctx.moveTo(layout.padding,layout.footerY);ctx.lineTo(layout.width-layout.padding,layout.footerY);ctx.stroke();
 text('Unity  ·  Meet. Connect. Grow.',layout.padding,layout.footerY+27,'500 17px "Yu Gothic",sans-serif',C.ink);
 text('A COMMUNITY TO CONNECT',layout.width-layout.padding,layout.footerY+30,'500 14px "Yu Gothic",sans-serif',C.muted,'right');
 return await new Promise((resolve,reject)=>{
  canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('画像を作成できませんでした。')),'image/png');
 });
}
async function download(blob,name){try{const file=new File([blob],name,{type:'image/png'});if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Unity 自己紹介シート'});return;}}catch(error){if(error?.name==='AbortError')return;}const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=name;a.rel='noopener';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function enqueueProfileSave(p){const current=session;if(!current)throw new Error('ルームへの接続が終了しました。');const task=saveQueue.catch(()=>{}).then(()=>request(`/api/profile/rooms/${current.code}/profile`,{method:'PUT',body:{memberId:current.memberId,token:current.token,profile:p},auth:false}));saveQueue=task;return task;}
async function saveProfile(form,announce=true){clearTimeout(autoSaveTimer);const p=readForm(form),revision=editRevision;if(!formValid(p))throw new Error('すべての項目を入力し、得たいことを1つ以上選択してください。');if(saving)throw new Error('保存中です。');saving=true;try{await enqueueProfileSave(p);profile=p;if(editRevision===revision){dirty=false;try{localStorage.removeItem('unity-profile-draft:'+session.memberId);}catch{}}if(announce)notify('入力内容を保存しました。');return p;}finally{saving=false;}}
async function enterRoom(){clearInterval(pollTimer);const url=new URL(location.href);url.searchParams.set('room',session.code);history.replaceState(null,'',url);await refresh();pollTimer=setInterval(()=>refresh().catch(error=>{if(error.code==='ROOM_NOT_FOUND'||error.code==='BAD_SESSION'){clear();app.replaceChildren(hero('この自己紹介ルームは終了したか、参加情報の有効期限が切れました。'));app.append(button('新しいルームを作成する',startScreen));}else notify('接続が不安定です。再接続を試みています。');}),4500);}
async function refresh(){if(!session||previewOpen)return;state=await request(`/api/profile/rooms/${session.code}?memberId=${encodeURIComponent(session.memberId)}`);renderRoom();}
function fillParticipantCards(cards){
 cards.replaceChildren();
 for(const person of state.participants){
  const card=node('article','profile-person');
  card.append(node('strong','',person.name),node('span','profile-status',person.published?'公開中':'未公開'));
  if(person.published){
   const view=button('シートを見る',async()=>{try{const blob=await buildImage(person.profile);showPreview(person.profile,blob,true);}catch(e){notify(e.message);}},true);
   card.append(view);
  }else if(person.id===state.selfId)card.append(node('span','small muted','あなたの入力内容は他の参加者には表示されません。'));
  else card.append(node('span','small muted','公開されるとここに表示されます。'));
  cards.append(card);
 }
}
function renderRoom(){
 const existing=$('#profile-room-list');
 if(existing){
  const count=$('#profile-room-count');if(count)count.textContent=`${state.participants.length} / 24 人が参加中`;
  const adminCount=$('#profile-admin-count');if(adminCount)adminCount.textContent=`参加者 ${state.participants.length}/24人 · ${state.participants.filter(x=>x.published).length}人が公開済み`;
  const joinToggle=$('#profile-join-toggle');if(joinToggle)joinToggle.textContent=state.joinClosed?'参加受付を再開する':'参加受付を締め切る';
  fillParticipantCards($('#profile-participants'));
  return;
 }
 app.replaceChildren(hero(state.title+' · 公開したシートは同じルームの参加者だけが閲覧できます。'));
 const top=panel();top.append(node('p','eyebrow',state.kind==='event'?'EVENT ROOM':'COMMUNITY ROOM'),node('h2','',state.title),node('div','profile-room-code',session.code));
 const count=node('p','profile-muted',`${state.participants.length} / 24 人が参加中`);count.id='profile-room-count';top.append(count);
 const qr=node('img','profile-qr');qr.src=`/api/profile/qr?room=${session.code}`;qr.alt='参加用QRコード';
 top.append(qr,node('p','profile-muted','QRコード・参加URL・4桁コードを共有してください。閲覧にはルームへの参加が必要です。'),node('p','profile-muted','最終操作から24時間でルームは終了します。完成画像は各自で保存してください。'));
 const copy=button('参加URLをコピー',()=>navigator.clipboard?.writeText(location.origin+'/profile.html?room='+session.code).then(()=>notify('参加URLをコピーしました。')).catch(()=>notify('コピーできませんでした。')),true);top.append(copy,button('ルームコードをコピー',()=>navigator.clipboard?.writeText(session.code).then(()=>notify('コードをコピーしました。')).catch(()=>notify('コピーできませんでした。')),true));app.append(top);
 const self=state.participants.find(x=>x.id===state.selfId);const editor=panel();editor.append(node('h2','','あなたの自己紹介シート'));
 const draft=(()=>{try{return JSON.parse(localStorage.getItem('unity-profile-draft:'+session.memberId));}catch{return null;}})();
 const form=makeForm({...self?.profile,...(draft||profile||{})});
 const saveStatus=node('p','profile-muted','入力内容は自動保存されます。');
 const save=button('入力内容を保存',async()=>{save.disabled=true;try{await saveProfile(form);await refresh();}catch(e){notify(e.message);}finally{save.disabled=false;}});
 const preview=button('完成画像をプレビュー',async()=>{try{const p=await saveProfile(form,false);const blob=await buildImage(p);showPreview(p,blob);}catch(e){notify(e.message);}},true);
 const publish=button('ルームのみんなに公開する',async()=>{publish.disabled=true;const revision=editRevision;try{await saveProfile(form,false);if(editRevision!==revision)throw new Error('保存中に入力内容が変更されました。最新の内容を保存してから、もう一度公開してください。');await request(`/api/profile/rooms/${session.code}/publish`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});notify('自己紹介シートを公開しました。');await refresh();}catch(e){notify(e.message);}finally{publish.disabled=false;}});
 editor.append(form,saveStatus,node('div','profile-actions'));editor.querySelector('.profile-actions').append(save,preview,publish);
 for(const eventName of ['input','change'])form.addEventListener(eventName,()=>{
  dirty=true;editRevision++;const revision=editRevision,draftValue=readForm(form);try{localStorage.setItem('unity-profile-draft:'+session.memberId,JSON.stringify(draftValue));}catch{}
  clearTimeout(autoSaveTimer);autoSaveTimer=setTimeout(async()=>{
   if(!formValid(draftValue)){saveStatus.textContent='入力途中です。すべて記入すると自動保存されます。';return;}
   try{await enqueueProfileSave(draftValue);if(editRevision===revision){profile=draftValue;dirty=false;saveStatus.textContent='✓ 入力内容を保存しました。';try{localStorage.removeItem('unity-profile-draft:'+session.memberId);}catch{}}else{saveStatus.textContent='新しい入力内容を保存しています。';}}
   catch(error){saveStatus.textContent='自動保存できませんでした。通信を確認して「入力内容を保存」を押してください。';}
  },1200);
 });
 const list=panel();list.id='profile-room-list';list.append(node('h2','','ルームの自己紹介'),node('p','profile-muted','公開されたシートは、ルーム参加者全員が閲覧できます。'));
 const cards=node('div','profile-participants');cards.id='profile-participants';fillParticipantCards(cards);list.append(cards);app.append(editor,list);
 if(state.host){const end=panel();end.id='profile-room-admin';end.append(node('h2','','ルーム管理'));const adminCount=node('p','profile-muted',`参加者 ${state.participants.length}/24人 · ${state.participants.filter(x=>x.published).length}人が公開済み`);adminCount.id='profile-admin-count';end.append(adminCount);const joinToggle=button(state.joinClosed?'参加受付を再開する':'参加受付を締め切る',async()=>{try{await request(`/api/profile/rooms/${session.code}/${state.joinClosed?'open-join':'close-join'}`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});await refresh();}catch(e){notify(e.message);}},true);joinToggle.id='profile-join-toggle';end.append(joinToggle);for(const person of state.participants){if(person.id===state.selfId)continue;end.append(button(`${person.name} さんを退出させる`,async()=>{if(!confirm(`${person.name} さんをルームから退出させますか？`))return;try{await request(`/api/profile/rooms/${session.code}/members/${encodeURIComponent(person.id)}`,{method:'DELETE',body:{memberId:session.memberId,token:session.token},auth:false});await refresh();}catch(e){notify(e.message);}},true));}end.append(button('ルームを終了する',async()=>{if(!confirm('このルームを終了しますか？参加者とプロフィールデータは削除されます。'))return;try{await request(`/api/profile/rooms/${session.code}/end`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});clear();history.replaceState(null,'','/profile.html');startScreen();}catch(e){notify(e.message);}},true));app.append(end);}else{const leave=panel();leave.append(node('h2','','ルームから退出する'),node('p','profile-muted','退出すると、このルームの自己紹介や参加者一覧を閲覧できなくなります。'));leave.append(button('このルームから退出する',async()=>{if(!confirm('このルームから退出しますか？'))return;try{await request(`/api/profile/rooms/${session.code}/leave`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});clear();history.replaceState(null,'','/profile.html');startScreen();}catch(e){notify(e.message);}},true));app.append(leave);}
}
function showPreview(p,blob,readonly=false){previewOpen=true;const objectUrl=URL.createObjectURL(blob);const modal=panel();modal.append(node('h2','','完成した自己紹介シート'));const img=node('img','profile-template');img.src=objectUrl;img.alt='完成したUnity自己紹介シート';modal.append(img);modal.append(button('PNG画像を保存',()=>download(blob,`Unity-自己紹介-${p.name}.png`)));if(!readonly)modal.append(node('p','profile-muted','保存した画像は、写真アプリやLINEで共有できます。'));const back=button('閉じる',()=>{modal.remove();previewOpen=false;URL.revokeObjectURL(objectUrl);refresh().catch(()=>{});},true);modal.append(back);app.append(modal);modal.scrollIntoView({behavior:'smooth',block:'start'});}
async function boot(){app.replaceChildren();const saved=(()=>{try{return JSON.parse(localStorage.getItem('unity-profile-session'));}catch{return null;}})();const room=qs.get('room');if(room&&/^\d{4}$/.test(room)){if(saved?.code===room&&saved?.memberId&&saved?.token){session=saved;try{await enterRoom();return;}catch{clear();}}const p=panel();p.append(hero('ルームに参加するにはニックネームを入力してください。'));const f=node('form','profile-form'),name=node('input');name.maxLength=20;name.required=true;name.autocomplete='nickname';const nameLabel=node('label','','ニックネーム');nameLabel.append(name);const b=node('button','button','このルームに参加');b.type='submit';f.append(nameLabel,b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{session=await request(`/api/profile/rooms/${room}/join`,{method:'POST',body:{name:name.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{b.disabled=false;}});app.append(p);app.append(f);return;}
if(saved?.code&&saved?.memberId&&saved?.token){session=saved;try{await enterRoom();return;}catch{clear();}}
startScreen();}
window.addEventListener('online',()=>{if(session)refresh().catch(()=>notify('再接続できません。通信を確認してください。'));});
window.addEventListener('pagehide',()=>clearInterval(pollTimer));
boot().catch(e=>{app.replaceChildren(hero('接続できませんでした。'));app.append(node('p','profile-error',e.message),button('再読み込み',()=>location.reload()));});
