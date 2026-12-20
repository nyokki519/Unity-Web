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
function startScreen(){app.replaceChildren(hero('自己紹介シートを作って、ルームの仲間と共有しよう。'));const p=panel();p.append(node('h2','','ルームをつくる'));const f=node('form','profile-form');const label=node('label','','あなたのニックネーム');const input=node('input');input.name='name';input.maxLength=20;input.required=true;input.autocomplete='nickname';label.append(input);const b=node('button','button wide','自己紹介ルームを作成');b.type='submit';f.append(label,b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{session=await request('/api/profile/rooms',{method:'POST',body:{name:input.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{b.disabled=false;}});p.append(f);app.append(p);
const j=panel();j.append(node('h2','','ルームに参加する'));const jf=node('form','profile-form');const code=node('input');code.name='code';code.inputMode='numeric';code.pattern='[0-9]{4}';code.maxLength=4;code.placeholder='4桁のルームコード';code.required=true;const codeLabel=node('label','','ルームコード');codeLabel.append(code);const name=node('input');name.name='name';name.maxLength=20;name.placeholder='ニックネーム';name.required=true;name.autocomplete='nickname';const nameLabel=node('label','','ニックネーム');nameLabel.append(name);const join=node('button','button secondary wide','コードで参加');join.type='submit';jf.append(codeLabel,nameLabel,join);jf.addEventListener('submit',async e=>{e.preventDefault();join.disabled=true;try{session=await request('/api/profile/rooms/'+code.value+'/join',{method:'POST',body:{name:name.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{join.disabled=false;}});j.append(jf);app.append(j);
const saved=(()=>{try{return JSON.parse(localStorage.getItem('unity-profile-session'));}catch{return null;}})();if(saved?.code&&saved?.memberId&&saved?.token){app.append(button('前回の自己紹介ルームに戻る',async()=>{session=saved;await enterRoom();}));}
}
function makeForm(p){const form=node('form','profile-form');for(const [key,label,max] of LABELS){const wrap=node('label','',label);let field;if(key==='name'){field=node('input');field.maxLength=max;field.required=true;field.readOnly=true;field.setAttribute('aria-label','ルーム参加時のニックネーム');}else{field=node('textarea');field.maxLength=max;field.rows=key==='values'||key==='lookingFor'||key==='canHelp'?3:2;field.required=true;}field.name=key;field.value=p?.[key]||'';field.addEventListener('input',()=>{dirty=true;});wrap.append(field,node('span','profile-field-hint',key==='name'? 'ルーム参加時に入力したニックネームです':max+'文字以内'));form.append(wrap);}
const group=node('fieldset','');group.style.border='0';group.style.padding='0';group.append(node('legend','field-label','今日のカフェ会で得たいこと（複数選択OK）'));const choices=node('div','profile-goals');for(const value of GOALS){const label=node('label','profile-goal');const check=node('input');check.type='checkbox';check.name='goals';check.value=value;check.checked=(p?.goals||[]).includes(value);label.append(check,node('span','',value));choices.append(label);}group.append(choices);form.append(group);return form;}
function readForm(form){const data=Object.fromEntries(KEYS.map(k=>[k,form.elements[k].value.trim()]));data.goals=[...form.querySelectorAll('input[name=goals]:checked')].map(x=>x.value);return data;}
function formValid(p){return KEYS.every(k=>p[k])&&p.goals.length>0;}
function buildImage(p){return new Promise(async(resolve,reject)=>{try{const image=new Image();image.src='/profile-template.webp';await image.decode();const canvas=document.createElement('canvas');canvas.width=1055;canvas.height=1491;const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);const fields=[['name',102,308,850,34,26],['work',102,400,850,36,24],['effort',102,491,850,36,24],['goal',102,580,850,36,24],['values',102,686,850,68,22],['hobbies',102,793,850,40,22],['lookingFor',102,905,850,76,20],['canHelp',102,1054,850,92,20]];ctx.fillStyle='#4b3829';ctx.textBaseline='middle';for(const [key,x,y,w,h,size] of fields){const value=p[key];let font=size,lines=[];for(;font>=14;font--){ctx.font=`600 ${font}px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif`;lines=wrapText(ctx,value,w);if(lines.length*font*1.42<=h)break;}if(lines.length*font*1.42>h)throw new Error('文字数が多すぎます。文章を短くしてください。');ctx.font=`600 ${font}px "Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif`;lines.forEach((line,i)=>ctx.fillText(line,x,y+(i-(lines.length-1)/2)*font*1.42));}
const checks=[[115,1216],[386,1216],[684,1216],[115,1269],[386,1269],[684,1269]];p.goals.forEach(g=>{const i=GOALS.indexOf(g),[x,y]=checks[i];ctx.strokeStyle='#4b3829';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x+3,y+10);ctx.lineTo(x+8,y+16);ctx.lineTo(x+17,y+4);ctx.stroke();});
canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('画像を作成できませんでした。')),'image/png');}catch(e){reject(e);}});}
function wrapText(ctx,text,max){const out=[];for(const paragraph of text.split('\n')){let line='';for(const ch of [...paragraph]){const next=line+ch;if(line&&ctx.measureText(next).width>max){out.push(line);line=ch;}else line=next;}out.push(line);}return out;}
function download(blob,name){const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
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
  fillParticipantCards($('#profile-participants'));
  return;
 }
 app.replaceChildren(hero('プロフィールを作成して、公開したシートをみんなで見よう。'));
 const top=panel();top.append(node('p','eyebrow','YOUR ROOM'),node('div','profile-room-code',session.code));
 const count=node('p','profile-muted',`${state.participants.length} / 24 人が参加中`);count.id='profile-room-count';top.append(count);
 const qr=node('img','profile-qr');qr.src=`/api/profile/qr?room=${session.code}`;qr.alt='参加用QRコード';
 top.append(qr,node('p','profile-muted','このコードまたはQRを共有して参加してもらいましょう。'),node('p','profile-muted','サーバー再起動時にはルーム情報が消える場合があります。完成した画像は各自で保存してください。'));
 const copy=button('ルームコードをコピー',()=>navigator.clipboard?.writeText(session.code).then(()=>notify('コードをコピーしました。')).catch(()=>notify('コピーできませんでした。')),true);top.append(copy);app.append(top);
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
 if(state.host){const end=panel();end.append(node('h2','','ルーム管理'),node('p','profile-muted','ルームを終了すると、参加者とプロフィールデータは削除されます。'));end.append(button('ルームを終了する',async()=>{if(!confirm('このルームを終了しますか？'))return;try{await request(`/api/profile/rooms/${session.code}/end`,{method:'POST',body:{memberId:session.memberId,token:session.token},auth:false});clear();history.replaceState(null,'','/profile.html');startScreen();}catch(e){notify(e.message);}},true));app.append(end);}
}
function showPreview(p,blob,readonly=false){previewOpen=true;const objectUrl=URL.createObjectURL(blob);const modal=panel();modal.append(node('h2','','完成した自己紹介シート'));const img=node('img','profile-template');img.src=objectUrl;img.alt='完成したUnity自己紹介シート';modal.append(img);modal.append(button('PNG画像を保存',()=>download(blob,`Unity-自己紹介-${p.name}.png`)));if(!readonly)modal.append(node('p','profile-muted','保存した画像は、写真アプリやLINEで共有できます。'));const back=button('閉じる',()=>{modal.remove();previewOpen=false;URL.revokeObjectURL(objectUrl);refresh().catch(()=>{});},true);modal.append(back);app.append(modal);modal.scrollIntoView({behavior:'smooth',block:'start'});}
async function boot(){app.replaceChildren();const saved=(()=>{try{return JSON.parse(localStorage.getItem('unity-profile-session'));}catch{return null;}})();const room=qs.get('room');if(room&&/^\d{4}$/.test(room)){if(saved?.code===room&&saved?.memberId&&saved?.token){session=saved;try{await enterRoom();return;}catch{clear();}}const p=panel();p.append(hero('ルームに参加するにはニックネームを入力してください。'));const f=node('form','profile-form'),name=node('input');name.maxLength=20;name.required=true;name.autocomplete='nickname';const nameLabel=node('label','','ニックネーム');nameLabel.append(name);const b=node('button','button','このルームに参加');b.type='submit';f.append(nameLabel,b);f.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{session=await request(`/api/profile/rooms/${room}/join`,{method:'POST',body:{name:name.value.trim()},auth:false});persist();await enterRoom();}catch(err){notify(err.message);}finally{b.disabled=false;}});app.append(p);app.append(f);return;}
if(saved?.code&&saved?.memberId&&saved?.token){session=saved;try{await enterRoom();return;}catch{clear();}}
startScreen();}
window.addEventListener('online',()=>{if(session)refresh().catch(()=>notify('再接続できません。通信を確認してください。'));});
window.addEventListener('pagehide',()=>clearInterval(pollTimer));
boot().catch(e=>{app.replaceChildren(hero('接続できませんでした。'));app.append(node('p','profile-error',e.message),button('再読み込み',()=>location.reload()));});
