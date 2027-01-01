import http from 'node:http';
import { readFile,stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve,extname,sep } from 'node:path';
import { WebSocketServer,WebSocket } from 'ws';
import QRCode from 'qrcode';
import {games} from './events/catalog.js';
import { GameEngine,GameError } from './engine.js';
import { RoomStore } from './store.js';
import { catalog,questions } from './questions.js';
import {MahjongStore} from './mahjong/store.js';
import {MahjongService,MahjongError} from './mahjong/service.js';
import {ProfileRooms,ProfileError} from './profile-rooms.js';
import {postDiscordResult} from './discord.js';
import {summarize} from './summary.js';
import {timingSafeEqual} from 'node:crypto';

const ERROR_TEXT={STALE_STATE:'画面が更新されました。現在の画面から操作してください。',SELF_VOTE:'自分の回答には投票できません。',CAPTAIN_ONLY:'この操作はチーム代表だけができます。',ALREADY_VOTED:'予想は受理済みです。',BUDGET_EXCEEDED:'予算を超えています。案を見直してください。',ROOM_NOT_FOUND:'このルームは見つかりません。コードを確認するか、新しいルームを作ってください。',BAD_NAME:'名前を1〜20文字で入力してください。',ROOM_FULL:'このルームは定員に達しました。',BAD_SESSION:'参加情報が見つかりません。名前を入力して参加し直してください。',BAD_SETTINGS:'設定を確認してください。',EMPTY_POOL:'このモード・深さ・カテゴリの組合せにはお題がありません。カテゴリを広げてください。',SERVER_FULL:'ただいまルームを作れません。少し待ってからお試しください。',HOST_ONLY:'この操作はホストだけができます。',WAIT_ANSWERS:'まだ回答していない人がいます。全員の回答を待ってください。',NEED_PLAYERS:'準備できた参加者が2人以上必要です。',NOT_READY:'全員の準備ができてからスタートしてください。',ALREADY_ANSWERED:'このお題の回答は、すでに受け付けています。',STALE_ROUND:'お題が変わりました。現在のお題に回答してください。',INVALID_ANSWER:'回答を確認してください。配分は合計100、順位は全項目が必要です。',SPECTATING:'次のお題から参加できます。',NOT_ANSWERING:'今は回答を受け付けていません。',NOT_LOBBY:'この操作は待合室で行ってください。',NOT_TALK:'結果公開のあとに次へ進めます。',BAD_PHASE:'今はこの操作を行えません。',BAD_COMMAND:'操作を確認して、もう一度お試しください。',RATE_LIMIT:'操作が続いています。少し待ってからお試しください。',EXPIRED:'このルームは終了しました。',SERVER_ERROR:'うまくつながりませんでした。少し待って、もう一度お試しください。'};
const MAHJONG_ERROR_TEXT={...ERROR_TEXT,ROOM_FULL:'このルームは定員（4人）に達しました。',NEED_PLAYERS:'4人全員の参加が必要です。',DUPLICATE_ACTION:'この操作は受理済みです。',ILLEGAL_ACTION:'現在選べる操作を確認してください。',NOT_PLAYING:'まだ対局は始まっていません。'};
export function createApp({database=process.env.DATA_PATH||resolve('.data/rooms.sqlite'),countdownMs=3000,hostGraceMs=12000,discordBridgeSecret=process.env.DISCORD_BRIDGE_SECRET,discordResultWebhookUrl=process.env.DISCORD_RESULT_WEBHOOK_URL,fetchImpl=fetch}={}) {
  const root=resolve(fileURLToPath(new URL('../public/',import.meta.url)));
  const store=new RoomStore(database),engine=new GameEngine(store,{countdownMs,hostGraceMs});
  const mahjongStore=new MahjongStore(database),mahjong=new MahjongService(mahjongStore);
  const profileRooms=new ProfileRooms(database);
  const mahjongSockets=new Map();
  const sockets=new Map(),limits=new Map();let shuttingDown=false;
  const publicUrl=(process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL)?.replace(/\/$/,'');
  if(publicUrl && !/^https?:\/\/[^\s]+$/.test(publicUrl)) throw new Error('PUBLIC_URL must be an HTTP(S) URL');
  const rate=(key,max,window=60000)=>{const now=Date.now();const item=limits.get(key);if(!item||now-item.at>window){limits.set(key,{at:now,n:1});return true;}return ++item.n<=max;};
  const send=(ws,value)=>{if(ws.readyState===WebSocket.OPEN){if(ws.bufferedAmount>1024*1024){ws.close(1013);return;}ws.send(JSON.stringify(value));}};
  const errorStatus=error=>{
    if(!(error instanceof GameError||error instanceof MahjongError||error instanceof ProfileError))return 500;
    const code=error.code;
    if(code==='ROOM_NOT_FOUND'||code==='BAD_MEMBER')return 404;
    if(code==='BAD_SESSION')return 401;
    if(code==='HOST_ONLY'||code==='CAPTAIN_ONLY')return 403;
    if(['ROOM_FULL','JOIN_CLOSED','NOT_LOBBY','STALE_STATE','STALE_ROUND','ALREADY_ANSWERED','ALREADY_VOTED','WAIT_ANSWERS','NEED_PLAYERS','NOT_READY','NOT_TALK','BAD_PHASE','SPECTATING','NOT_ANSWERING','NOT_PLAYING','DUPLICATE_ACTION','STALE_STATE'].includes(code))return 409;
    if(code==='RATE_LIMIT')return 429;
    if(code==='SERVER_FULL')return 503;
    return 400;
  };
  const failResponse=(res,code,status=400)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:code,message:ERROR_TEXT[code]||ERROR_TEXT.SERVER_ERROR}));};
  const json=(res,value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  const baseUrl=req=>publicUrl||`http://${req.headers.host}`;
  const server=http.createServer(async(req,res)=>{
    const embedGame=req.url?.split('?')[0]==='/silver-ring/index.html';
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('X-Frame-Options',embedGame?'SAMEORIGIN':'DENY');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy',`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' ws: wss:; object-src 'none'; frame-ancestors '${embedGame?'self':'none'}'; base-uri 'self'; form-action 'self'`);
    try {
      const url=new URL(req.url,'http://local');
      if(url.pathname.startsWith('/mahjong-engine/')){
        const moduleName=url.pathname.slice('/mahjong-engine/'.length);
        if(!['tiles.js','hand.js','yaku.js','score.js','match.js','ai.js','reference-ai.js','client-view.js'].includes(moduleName))return failResponse(res,'ROOM_NOT_FOUND',404);
        if(req.method!=='GET'&&req.method!=='HEAD')return failResponse(res,'BAD_COMMAND',405);
        let source;try{source=await readFile(new URL(`./mahjong/${moduleName}`,import.meta.url));}catch{return failResponse(res,'ROOM_NOT_FOUND',404);}
        res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-cache'});return res.end(req.method==='HEAD'?undefined:source);
      }
      if(url.pathname==='/api/health'&&req.method==='GET')return json(res,{status:'ok',product:'UNITY MIX'});
      if(url.pathname==='/api/catalog'&&req.method==='GET')return json(res,{...catalog,eventGames:games,questionCount:questions.length,hosting:{ephemeral:process.env.EPHEMERAL_STORAGE==='true'}});
      if(url.pathname==='/api/profile/qr'&&req.method==='GET') {
        const code=url.searchParams.get('room');
        if(!/^\d{4}$/.test(code||''))return failResponse(res,'ROOM_NOT_FOUND',404);
        if(!rate(`profile-qr:${req.socket.remoteAddress}`,60))return failResponse(res,'RATE_LIMIT',429);
        const target=`${baseUrl(req)}/profile.html?room=${code}`;
        const svg=await QRCode.toString(target,{type:'svg',margin:2,errorCorrectionLevel:'M',color:{dark:'#383d30',light:'#fcfaf6'}});
        res.writeHead(200,{'Content-Type':'image/svg+xml','Cache-Control':'no-store'});return res.end(svg);
      }
      if(url.pathname==='/api/qr'&&req.method==='GET') {
        const room=engine.get(url.searchParams.get('room'));
        const target=`${baseUrl(req)}/?room=${room.code}`;
        const svg=await QRCode.toString(target,{type:'svg',margin:2,errorCorrectionLevel:'M',color:{dark:'#383d30',light:'#fcfaf6'}});
        res.writeHead(200,{'Content-Type':'image/svg+xml','Cache-Control':'no-store'});return res.end(svg);
      }
      if(req.method==='POST'&&(url.pathname==='/api/mahjong/rooms'||/^\/api\/mahjong\/rooms\/\d{4}\/join$/.test(url.pathname))) {
        const origin=req.headers.origin;
        if(origin&&origin!==new URL(baseUrl(req)).origin&&origin!==`http://${req.headers.host}`&&origin!==`https://${req.headers.host}`)return failResponse(res,'BAD_COMMAND',403);
        if(!rate(`mahjong-http:${req.socket.remoteAddress}`,40))return failResponse(res,'RATE_LIMIT',429);
        let body='',bytes=0;
        for await(const chunk of req){bytes+=Buffer.byteLength(chunk);if(bytes>8192)return failResponse(res,'BAD_COMMAND',413);body+=chunk;}
        let data;try{data=JSON.parse(body);}catch{return failResponse(res,'BAD_COMMAND');}
        if(!data||typeof data!=='object'||Array.isArray(data))return failResponse(res,'BAD_COMMAND');
        const session=url.pathname==='/api/mahjong/rooms'?mahjong.createRoom(data.name):mahjong.joinRoom(url.pathname.split('/')[4],data.name);
        return json(res,session,201);
      }
      if(url.pathname.startsWith('/api/profile/rooms')) {
        const origin=req.headers.origin;
        if(origin&&origin!==new URL(baseUrl(req)).origin&&origin!==`http://${req.headers.host}`&&origin!==`https://${req.headers.host}`)return failResponse(res,'BAD_COMMAND',403);
        if(!rate(`profile-http:${req.socket.remoteAddress}`,480))return failResponse(res,'RATE_LIMIT',429);
        let data={};
        if(req.method!=='GET'){
          if(req.method!=='POST'&&req.method!=='PUT'&&req.method!=='DELETE')return failResponse(res,'BAD_COMMAND',405);
          let body='',bytes=0;for await(const chunk of req){bytes+=Buffer.byteLength(chunk);if(bytes>8192)return failResponse(res,'BAD_COMMAND',413);body+=chunk;}
          try{data=JSON.parse(body||'{}');}catch{return failResponse(res,'BAD_COMMAND');}
          if(!data||typeof data!=='object'||Array.isArray(data))return failResponse(res,'BAD_COMMAND');
        }
        try{
          let result,status=200;
          if(req.method==='POST'&&url.pathname==='/api/profile/rooms'){result=profileRooms.create(data.name,{kind:data.kind,title:data.title});status=201;}
          else if(req.method==='POST'&&/^\/api\/profile\/rooms\/\d{4}\/join$/.test(url.pathname)){result=profileRooms.join(url.pathname.split('/')[4],data.name);status=201;}
          else {
            const match=/^\/api\/profile\/rooms\/(\d{4})(?:\/(profile|publish|end|leave|close-join|open-join|export|members\/[^/]+))?$/.exec(url.pathname);
            if(!match)return failResponse(res,'ROOM_NOT_FOUND',404);
            const code=match[1],action=match[2];
            if(req.method==='GET'&&!action){const bearer=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'');result=profileRooms.state(code,url.searchParams.get('memberId'),bearer?.[1]);}
            else if(req.method==='GET'&&action==='export'){const bearer=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'');result=profileRooms.exportPublished(code,url.searchParams.get('memberId'),bearer?.[1]);}
            else if(req.method==='PUT'&&action==='profile'){result=profileRooms.save(code,data.memberId,data.token,data.profile);}
            else if(req.method==='POST'&&action==='publish'){result=profileRooms.publish(code,data.memberId,data.token);}
            else if(req.method==='POST'&&action==='end'){result=profileRooms.end(code,data.memberId,data.token);}
            else if(req.method==='POST'&&action==='leave'){result=profileRooms.leave(code,data.memberId,data.token);}
            else if(req.method==='POST'&&action==='close-join'){result=profileRooms.setJoinClosed(code,data.memberId,data.token,true);}
            else if(req.method==='POST'&&action==='open-join'){result=profileRooms.setJoinClosed(code,data.memberId,data.token,false);}
            else if(req.method==='DELETE'&&action?.startsWith('members/')){result=profileRooms.removeMember(code,data.memberId,data.token,action.slice('members/'.length));}
            else return failResponse(res,'BAD_COMMAND',405);
          }
          return json(res,result,status);
        }catch(error){
          if(error instanceof ProfileError){
            const messages={ROOM_NOT_FOUND:'自己紹介ルームが見つかりません。',ROOM_FULL:'このルームは満員です。',JOIN_CLOSED:'このルームは参加受付を終了しました。',BAD_MEMBER:'対象の参加者が見つかりません。',BAD_SESSION:'参加情報を確認できません。',BAD_PROFILE:'ニックネーム・文字数・選択内容を確認してください。',HOST_ONLY:'この操作はルーム作成者のみ行えます。',SERVER_FULL:'ルームを作成できません。少し待ってください。'};
            return json(res,{error:error.code,message:messages[error.code]||'入力内容を確認してください。'},errorStatus(error));
          }
          throw error;
        }
      }
      if(req.method==='POST'&&url.pathname==='/api/discord/rooms') {
        if(!discordBridgeSecret||discordBridgeSecret.length<32)return failResponse(res,'SERVER_ERROR',503);
        const provided=req.headers['x-unity-discord-key'];
        const ok=typeof provided==='string'&&provided.length===discordBridgeSecret.length&&timingSafeEqual(Buffer.from(provided),Buffer.from(discordBridgeSecret));
        if(!ok)return failResponse(res,'BAD_SESSION',401);
        if(!rate(`discord-rooms:${req.socket.remoteAddress}`,20))return failResponse(res,'RATE_LIMIT',429);
        let body='';for await(const chunk of req){body+=chunk;if(body.length>8192)return failResponse(res,'BAD_COMMAND',413);}
        let data={};try{data=body?JSON.parse(body):{};}catch{return failResponse(res,'BAD_COMMAND');}
        if(!data||typeof data!=='object'||Array.isArray(data))return failResponse(res,'BAD_COMMAND');
        const invite=engine.createInvite(data.settings);
        return json(res,{code:invite.code,joinUrl:`${baseUrl(req)}/?room=${invite.code}`},201);
      }
      if(req.method==='POST'&&(url.pathname==='/api/rooms'||/^\/api\/rooms\/\d{4}\/join$/.test(url.pathname))) {
        const origin=req.headers.origin;
        if(origin && origin!==new URL(baseUrl(req)).origin && origin!==`http://${req.headers.host}` && origin!==`https://${req.headers.host}`)return failResponse(res,'BAD_COMMAND',403);
        const key=req.socket.remoteAddress;
        if(!rate(`http:${key}`,40))return failResponse(res,'RATE_LIMIT',429);
        let body='';for await(const chunk of req){body+=chunk;if(body.length>8192){return failResponse(res,'BAD_COMMAND',413);}}
        let data;try{data=JSON.parse(body);}catch{return failResponse(res,'BAD_COMMAND');}
        const session=url.pathname==='/api/rooms'?engine.create(data.name,data.settings):engine.join(url.pathname.split('/')[3],data.name);
        return json(res,session,201);
      }
      if(req.method!=='GET'&&req.method!=='HEAD')return failResponse(res,'BAD_COMMAND',405);
      const pathname=decodeURIComponent(url.pathname);
      let file=resolve(root,`.${pathname==='/'?'/index.html':pathname}`);
      if(!file.startsWith(root+sep))return failResponse(res,'BAD_COMMAND',403);
      // Retain the prototype on disk, but retire all of its public entry points.
      const retired=resolve(root,'mechanical');
      if(file===retired||file.startsWith(retired+sep)){
        res.writeHead(410,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
        return res.end(req.method==='HEAD'?undefined:'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>公開停止｜Unity MIX</title><h1>このゲームは公開を停止しています。</h1><p>レトロ版と交流ゲームは引き続き遊べます。</p><a href="/">Unity MIXのホームへ</a></html>');
      }
      try{let info=await stat(file);if(info.isDirectory()){file=resolve(file,'index.html');info=await stat(file);}if(!info.isFile())throw new Error('not file');}catch{return failResponse(res,'ROOM_NOT_FOUND',404);}
      const data=await readFile(file);
      const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.woff':'font/woff','.mp3':'audio/mpeg','.svg':'image/svg+xml'};
      const ext=extname(file);
      const headers={'Content-Type':types[ext]||'application/octet-stream','Cache-Control':['.html','.js','.mjs','.css'].includes(ext)?'no-cache':'public, max-age=3600'};
      if(/^\/rating\/verified\/[0-9a-f]{20}\.webp$/.test(pathname))headers['Cache-Control']='public, max-age=31536000, immutable';
      if(ext==='.mp3'&&pathname.startsWith('/latte-art/')){
        headers['Accept-Ranges']='bytes';
        headers['Content-Length']=data.length;
        const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
        if(range&&(range[1]||range[2])){
          const start=range[1]?Number(range[1]):Math.max(0,data.length-Number(range[2]));
          const end=range[1]&&range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
          if(start>end||start>=data.length){
            return res.writeHead(416,{'Content-Range':`bytes */${data.length}`}).end();
          }
          headers['Content-Range']=`bytes ${start}-${end}/${data.length}`;
          headers['Content-Length']=end-start+1;
          return res.writeHead(206,headers).end(req.method==='HEAD'?undefined:data.subarray(start,end+1));
        }
      }
      res.writeHead(200,headers);
      res.end(req.method==='HEAD'?undefined:data);
    }catch(error){const code=error instanceof GameError||error instanceof MahjongError||error instanceof ProfileError?error.code:'SERVER_ERROR';const message=error instanceof MahjongError?MAHJONG_ERROR_TEXT[code]||MAHJONG_ERROR_TEXT.BAD_COMMAND:ERROR_TEXT[code]||ERROR_TEXT.SERVER_ERROR;return json(res,{error:code,message},errorStatus(error));}
  });
  const wss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
  const mahjongWss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
  server.on('upgrade',(req,socket,head)=>{
    if(req.url==='/mahjong-ws'){
      const origin=req.headers.origin;
      if((origin&&origin!==new URL(baseUrl(req)).origin&&origin!==`http://${req.headers.host}`&&origin!==`https://${req.headers.host}`)||!rate(`mahjong-ws:${req.socket.remoteAddress}`,80)){socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');socket.destroy();return;}
      mahjongWss.handleUpgrade(req,socket,head,ws=>mahjongWss.emit('connection',ws,req));return;
    }
    const origin=req.headers.origin;
    if(req.url!=='/ws'||(origin&&origin!==new URL(baseUrl(req)).origin&&origin!==`http://${req.headers.host}`&&origin!==`https://${req.headers.host}`)||!rate(`ws:${req.socket.remoteAddress}`,80)){socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');socket.destroy();return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  mahjongWss.on('connection',(ws,req)=>{
    ws.alive=true;
    const authTimer=setTimeout(()=>{if(!ws.session)ws.close(4003);},8000);authTimer.unref();
    ws.on('pong',()=>{ws.alive=true;});ws.on('error',()=>{});
    ws.on('message',buffer=>{
      let actionId;
      try{
        const msg=JSON.parse(buffer.toString());
        if(!msg||typeof msg!=='object'||Array.isArray(msg))throw new MahjongError('BAD_COMMAND');
        actionId=typeof msg.actionId==='string'&&msg.actionId.length<=100?msg.actionId:undefined;
        if(!ws.session){
          if(!rate(`mahjong-auth:${req.socket.remoteAddress}`,100))throw new MahjongError('RATE_LIMIT');
          if(msg.action!=='auth')throw new MahjongError('BAD_SESSION');
          const {room,seat}=mahjong.authenticate(msg.code,msg.token),key=`${room.code}:${seat}`,previous=mahjongSockets.get(key);
          ws.session={code:room.code,seat,key};mahjongSockets.set(key,ws);
          if(previous&&previous!==ws)previous.close(4001,'Other tab');
          clearTimeout(authTimer);mahjong.connect(room.code,seat);
          send(ws,{type:'ack',action:'auth'});return;
        }
        const session=ws.session,result=mahjong.command(session.code,session.seat,msg);
        if(result.ok){send(ws,{type:'ack',action:msg.action,actionId,revision:result.revision});if(msg.action==='leave')ws.close(4005,'Left room');}
        else send(ws,{type:'error',code:result.error,actionId,message:MAHJONG_ERROR_TEXT[result.error]||MAHJONG_ERROR_TEXT.BAD_COMMAND,state:result.state});
      }catch(error){send(ws,{type:'error',code:error instanceof MahjongError?error.code:'BAD_COMMAND',actionId,message:MAHJONG_ERROR_TEXT[error.code]||MAHJONG_ERROR_TEXT.BAD_COMMAND});}
    });
    ws.on('close',()=>{clearTimeout(authTimer);const s=ws.session;if(s&&mahjongSockets.get(s.key)===ws){mahjongSockets.delete(s.key);if(!shuttingDown)mahjong.disconnect(s.code,s.seat);}});
  });
  mahjong.onChange=room=>{
    for(const ws of mahjongSockets.values())if(ws.session.code===room.code){
      if(room.expired){send(ws,{type:'error',code:'EXPIRED',message:ERROR_TEXT.EXPIRED});ws.close(4004);}
      else if(room.players[ws.session.seat])send(ws,{type:'state',state:mahjong.view(room,ws.session.seat)});
    }
  };
  wss.on('connection',ws=>{
    ws.alive=true;const authTimer=setTimeout(()=>{if(!ws.session)ws.close(4003);},8000);
    ws.on('pong',()=>{ws.alive=true;});
    ws.on('error',()=>{});
    ws.on('message',buffer=>{
      let requestId;
      try {
        const msg=JSON.parse(buffer.toString());
        requestId=typeof msg?.requestId==='string'&&msg.requestId.length<=100?msg.requestId:undefined;
        if(!msg||typeof msg!=='object'||Array.isArray(msg))throw new GameError('BAD_COMMAND');
        if(!ws.session) {
          if(msg.action!=='auth')throw new GameError('BAD_SESSION');
          const {room,player}=engine.authenticate(msg.code,msg.token);
          const key=`${room.code}:${player.id}`;const previous=sockets.get(key);
          sockets.set(key,ws);ws.session={code:room.code,id:player.id,key};
          if(previous&&previous!==ws)previous.close(4001,'Other tab');
          clearTimeout(authTimer);engine.connect(room.code,player.id);
          if(room.phase==='ANSWER'&&!room.paused&&room.settings.autoReveal&&engine.allAnswered(room)){engine.reveal(room);engine.changed(room);}
          send(ws,{type:'ack',action:'auth'});return;
        }
        const s=ws.session;if(!rate(`cmd:${s.key}`,100))throw new GameError('RATE_LIMIT');
        engine.command(s.code,s.id,msg);send(ws,{type:'ack',action:msg.action,requestId:msg.requestId});
        if(msg.action==='leave')ws.close(1000);
      }catch(error){send(ws,{type:'error',requestId,code:error instanceof GameError?error.code:'BAD_COMMAND',message:ERROR_TEXT[error.code]||ERROR_TEXT.BAD_COMMAND});}
    });
    ws.on('close',()=>{clearTimeout(authTimer);const s=ws.session;if(s&&sockets.get(s.key)===ws){sockets.delete(s.key);if(!shuttingDown)engine.disconnect(s.code,s.id);}});
  });
  const discordPosting=new Set();
  engine.onChange=room=>{
    if(room.source==='discord'&&room.phase==='FINAL'&&!room.discordResultPostedAt&&discordResultWebhookUrl&&!discordPosting.has(room.code)){
      discordPosting.add(room.code);
      const summary=summarize(room,room.hostId);
      postDiscordResult({webhookUrl:discordResultWebhookUrl,room,summary,fetchImpl})
        .then(ok=>{if(ok){room.discordResultPostedAt=Date.now();store.save(room);}})
        .catch(()=>{})
        .finally(()=>discordPosting.delete(room.code));
    }
    for(const ws of sockets.values())if(ws.session.code===room.code){
      if(room.expired){send(ws,{type:'error',code:'EXPIRED',message:ERROR_TEXT.EXPIRED});ws.close(4004);}
      else if(room.players[ws.session.id]?.left){send(ws,{type:'error',code:'BAD_SESSION',message:'司会によって退出されました。'});ws.close(4003);}else send(ws,{type:'state',state:engine.view(room,ws.session.id)});
    }
  };
  const clock=setInterval(()=>{engine.tick();mahjong.tick();},100);clock.unref();
  profileRooms.cleanup();const profileCleanup=setInterval(()=>profileRooms.cleanup(),60000);profileCleanup.unref();
  const heartbeat=setInterval(()=>{for(const ws of [...wss.clients,...mahjongWss.clients]){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}for(const [key,v]of limits)if(Date.now()-v.at>120000)limits.delete(key);},20000);heartbeat.unref();
  const close=async()=>{shuttingDown=true;clearInterval(clock);clearInterval(heartbeat);clearInterval(profileCleanup);for(const ws of [...wss.clients,...mahjongWss.clients])ws.terminate();wss.close();mahjongWss.close();await new Promise(resolve=>server.close(resolve));store.close();mahjongStore.close();profileRooms.close();};
  return {server,engine,store,mahjong,mahjongStore,profileRooms,close};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const app=createApp();const port=Number(process.env.PORT||3000);
  app.server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log(`UNITY MIX listening on port ${port}`));
  const shutdown=()=>app.close().then(()=>process.exit(0));process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
}
