// The desktop app's local server. The window always talks to this, on this computer:
//   • pages, code and art come from a copy of the site on disk, updated after each deploy;
//   • online, /api is passed on to the live site, so rooms and characters are the real ones;
//   • offline, /api is answered here, by the same server code running on a local database.
// No Electron in this file, so it can be tested with plain Node (scripts/test-desktop.mjs).
import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';
import {createHash,randomBytes} from 'node:crypto';
import {createReadStream,constants,existsSync,mkdirSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {copyFile,link,mkdir,readdir,readFile,rename,rm,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

export const HOSTNAME='wayfarer.localhost';
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.svg':'image/svg+xml','.webm':'video/webm','.mp4':'video/mp4','.mp3':'audio/mpeg','.wav':'audio/wav','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const serverFiles=['desktop-server.mjs','desktop-migrations.json'];
const sha=value=>createHash('sha256').update(value).digest('hex');
const random=()=>randomBytes(32).toString('hex');
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const safeFile=name=>typeof name==='string'&&!name.startsWith('/')&&!name.includes('\\')&&name.split('/').every(part=>part&&part!=='..'&&part!=='.');

// The server code expects Cloudflare's D1; this gives SQLite the same shape.
export function d1(db){
  const rows=/^\s*(select|with)\b|\breturning\b/i;
  return {
    prepare(sql){
      let args=[];
      const statement={
        bind(...values){args=values.map(value=>value instanceof ArrayBuffer?new Uint8Array(value):typeof value==='boolean'?Number(value):value);return statement;},
        async first(column){const row=db.prepare(sql).get(...args);return column?row?.[column]??null:row??null;},
        async all(){return {results:db.prepare(sql).all(...args)};},
        async run(){
          if(rows.test(sql)){const results=db.prepare(sql).all(...args);return {results,meta:{changes:/^\s*(select|with)\b/i.test(sql)?0:results.length}};}
          return {results:[],meta:{changes:Number(db.prepare(sql).run(...args).changes)}};
        },
      };
      return statement;
    },
    async batch(statements){
      db.exec('BEGIN');
      try{
        const results=[];
        for(const statement of statements)results.push(await statement.run());
        db.exec('COMMIT');
        return results;
      }catch(error){db.exec('ROLLBACK');throw error;}
    },
  };
}

export async function createDesktopServer({bundle,data,live,port,secret,onSignedIn=()=>{},log=()=>{}}){
  live=new URL(live).origin;
  const origin='http://'+HOSTNAME+':'+port;
  mkdirSync(path.join(data,'builds'),{recursive:true});
  // Answers worth having offline: token art, the player's own map edits, and settings.
  const keepable=/^\/api\/(account\/(tokens|avatars|map-templates|shared-sheets)(\/|$)|game-settings$|character-level-limit$)/;
  const keptDir=path.join(data,'kept');
  mkdirSync(keptDir,{recursive:true});
  const keptFile=url=>path.join(keptDir,sha(url.pathname+url.search));
  const forgetKept=()=>{rmSync(keptDir,{recursive:true,force:true});mkdirSync(keptDir,{recursive:true});};

  // Small saved files: the sign-in cookie, and the last account answers for use offline.
  const load=(name,fallback)=>{try{return JSON.parse(readFileSync(path.join(data,name),'utf8'));}catch{return fallback;}};
  const save=(name,value)=>{const file=path.join(data,name);writeFileSync(file+'.tmp',JSON.stringify(value),{mode:0o600});renameSync(file+'.tmp',file);};
  const jar=load('cookies.json',{});
  const account=load('account.json',{session:null,workspace:null});
  const keepAccount=()=>save('account.json',account);

  // ---- Which copy of the site to serve ----
  const bundled=JSON.parse(readFileSync(path.join(bundle,'version.json'),'utf8'));
  const saved=load('current.json',null);
  let dir=bundle;
  // A newer installer brings a newer copy, which replaces anything downloaded before it.
  if(saved?.base===bundled.build&&existsSync(path.join(data,'builds',saved.build,'version.json')))dir=path.join(data,'builds',saved.build);
  let version=JSON.parse(readFileSync(path.join(dir,'version.json'),'utf8'));
  for(const name of await readdir(path.join(data,'builds')))
    if(path.join(data,'builds',name)!==dir)await rm(path.join(data,'builds',name),{recursive:true,force:true});

  const db=new DatabaseSync(path.join(data,'offline.sqlite'));
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS app_migrations(name TEXT PRIMARY KEY)');
  const DB=d1(db);
  let worker;
  async function loadServer(from){
    const migrations=JSON.parse(await readFile(path.join(from,'desktop-migrations.json'),'utf8'));
    for(const {name,sql} of migrations){
      if(db.prepare('SELECT 1 FROM app_migrations WHERE name=?').get(name))continue;
      db.exec('BEGIN');
      try{db.exec(sql);db.prepare('INSERT INTO app_migrations(name) VALUES (?)').run(name);db.exec('COMMIT');}
      catch(error){db.exec('ROLLBACK');throw error;}
    }
    worker=(await import(pathToFileURL(path.join(from,'desktop-server.mjs')).href)).default;
  }
  await loadServer(dir);

  // ---- Talking to the live site ----
  let offline=false;
  const cookieHeader=()=>Object.entries(jar).map(([name,value])=>name+'='+value).join('; ');
  function keepCookies(response){
    const set=response.headers.getSetCookie();
    for(const line of set){
      const [pair]=line.split(';'),at=pair.indexOf('='),name=pair.slice(0,at),value=pair.slice(at+1);
      if(!value||/max-age=0\b/i.test(line))delete jar[name];else jar[name]=value;
    }
    if(set.length)save('cookies.json',jar);
  }
  async function remote(target,{method='GET',headers={},body,timeout=30000}={}){
    const response=await fetch(live+target,{method,body,redirect:'follow',signal:AbortSignal.timeout(timeout),
      headers:{...headers,origin:live,...(cookieHeader()?{cookie:cookieHeader()}:{})}});
    offline=false;
    keepCookies(response);
    return response;
  }
  async function probe(){
    try{await fetch(live+'/version.json',{method:'HEAD',cache:'no-store',signal:AbortSignal.timeout(4000)});offline=false;}
    catch{offline=true;}
    return !offline;
  }
  const dropped=new Set(['host','connection','cookie','origin','referer','content-length','accept-encoding','x-wayfarer-app','keep-alive','upgrade','transfer-encoding','expect']);
  const forwarded=request=>Object.fromEntries(Object.entries(request.headers).filter(([name])=>!dropped.has(name)&&!name.startsWith('sec-')));

  // ---- Answering offline ----
  const localToken=random();
  // Rooms made offline belong to the signed-in player, the same as rooms made online.
  async function localCookie(){
    const user=account.session?.user;
    if(!user)return '';
    const now=Date.now();
    db.prepare('INSERT INTO account_users(id,google_sub,email,display_name,created_at,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name')
      .run(user.id,'desktop:'+user.id,user.email,user.displayName,user.createdAt??now,now);
    db.prepare('INSERT INTO account_sessions(token_hash,user_id,expires_at) VALUES (?,?,?) ON CONFLICT(token_hash) DO UPDATE SET user_id=excluded.user_id')
      .run(sha(localToken),user.id,now+365*86400000);
    return '__Host-wayfarer-account='+localToken;
  }
  async function local(request,body){
    const headers=new Headers(forwarded(request));
    headers.set('origin',live);
    const cookie=await localCookie();
    if(cookie)headers.set('cookie',cookie);
    return worker.fetch(new Request(live+request.url,{method:request.method,headers,body:body?.length?body:undefined}),{DB,ASSETS:{fetch:()=>new Response(null,{status:404})}});
  }
  const isLocalRoom=id=>Boolean(db.prepare('SELECT 1 FROM game_sessions WHERE id=?').get(id.toLowerCase()));

  async function offlineAnswer(request,url,body){
    const route=url.pathname,read=request.method==='GET';
    // Without a remembered sign-in the closed beta gate stays shut; signing in needs a connection.
    if(read&&route==='/api/auth/session')return json(account.session??{user:null,googleClientId:null,closedBeta:true});
    if(read&&route==='/api/account/workspace'&&account.workspace)return json(account.workspace);
    if(read&&keepable.test(route)&&existsSync(keptFile(url)+'.json')){
      const {status,type}=JSON.parse(readFileSync(keptFile(url)+'.json','utf8'));
      return new Response(readFileSync(keptFile(url)),{status,headers:{'Content-Type':type}});
    }
    if(route==='/api/game-settings'||route==='/api/character-level-limit')return local(request,body);
    if(route.startsWith('/api/sessions/'))return json({message:'This room is online. Connect to the internet to open it.'},503);
    return json({message:'You are offline. This needs an internet connection.'},503);
  }

  // Remember what the server last said about this account, so the app can open without a connection.
  // Saving while offline is refused on purpose: the game then keeps the change and merges it later.
  async function remember(request,url,body,response){
    const route=url.pathname,method=request.method;
    const copy=()=>response.clone().json().catch(()=>null);
    if(route==='/api/auth/session'&&method==='GET'&&response.ok){
      const session=await copy();
      if(session){
        if(session.user?.id!==account.session?.user?.id){account.workspace=null;forgetKept();}
        account.session=session.user?session:null;
        keepAccount();
      }
    }else if(route==='/api/auth/logout'&&response.ok){
      account.session=null;account.workspace=null;keepAccount();forgetKept();
    }else if(route==='/api/account/workspace'){
      const answer=await copy();
      if(method==='GET'&&response.ok&&answer){account.workspace=answer;keepAccount();}
      else if(method==='PUT'&&response.status===409&&answer?.workspace){account.workspace={workspace:answer.workspace,revision:answer.revision,tokens:answer.tokens};keepAccount();}
      else if(method==='PUT'&&response.ok&&answer){
        const sent=JSON.parse(body.toString('utf8')).workspace;
        account.workspace={tokens:account.workspace?.tokens??[],workspace:sent,revision:answer.revision};keepAccount();
      }
    }else if(method==='GET'&&(response.ok||response.status===404)&&keepable.test(route)){
      // "Not found" is worth keeping too: it means the player has no edit of their own for that map.
      writeFileSync(keptFile(url),Buffer.from(await response.clone().arrayBuffer()));
      writeFileSync(keptFile(url)+'.json',JSON.stringify({status:response.status,type:response.headers.get('content-type')??'application/json'}));
    }
    return response;
  }

  async function passOn(request,url,body){
    const read=request.method==='GET'||request.method==='HEAD';
    if(offline&&!(await probe()))return offlineAnswer(request,url,body);
    try{
      const response=await remote(request.url,{method:request.method,headers:forwarded(request),body:read?undefined:body});
      return remember(request,url,body,response);
    }catch(error){
      offline=true;
      log('offline: '+error.message);
      // A write is never replayed locally: the live site may already have received it.
      return read?offlineAnswer(request,url,body):json({message:'The connection dropped. Check your internet and try again.'},503);
    }
  }

  // Online rooms come from the live site, offline rooms from here; show both.
  async function rooms(request,url,body){
    const mine=await (await local(request,body)).json().catch(()=>({}));
    const own=mine.rooms??[];
    if(offline&&!(await probe()))return json({rooms:own});
    const response=await passOn(request,url,body);
    if(!own.length)return response;
    const theirs=response.ok?await response.json().catch(()=>({})):{};
    return json({rooms:[...own,...(theirs.rooms??[])]});
  }

  async function api(request,url,body){
    const room=/^\/api\/sessions\/([0-9a-f-]{36})(\/|$)/i.exec(url.pathname);
    if(room&&isLocalRoom(room[1]))return local(request,body);
    if(url.pathname==='/api/sessions'&&request.method==='POST'){
      // Decide where a new room lives from the connection as it is right now.
      return await probe()?passOn(request,url,body):local(request,body);
    }
    if(url.pathname==='/api/rooms'&&request.method==='GET')return rooms(request,url,body);
    return passOn(request,url,body);
  }

  // ---- Signing in through the player's own browser ----
  let pending=null;
  function signInURL(){
    const verifier=random();
    pending={verifier,state:random(),expires:Date.now()+600000};
    return live+'/desktop-signin.html?'+new URLSearchParams({port:String(port),challenge:sha(verifier),state:pending.state});
  }
  async function finishSignIn(url){
    const page=(text,status=200)=>new Response('<!doctype html><meta charset="utf-8"><title>Wayfarer</title><body style="font:18px system-ui;background:#192720;color:#f0ead8;text-align:center;padding:15vh 24px">'+text,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
    if(!pending||pending.expires<Date.now()||url.searchParams.get('state')!==pending.state)return page('That sign-in expired. Start again from the Wayfarer app.',400);
    const {verifier}=pending;pending=null;
    try{
      const response=await remote('/api/auth/desktop-session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:url.searchParams.get('code'),verifier})});
      if(!response.ok)return page('Sign-in did not finish. Start again from the Wayfarer app.',400);
    }catch{return page('Wayfarer could not be reached. Check your connection and try again.',503);}
    onSignedIn();
    return page('You are signed in. Return to the Wayfarer app.');
  }

  // ---- Updates ----
  let updating=null;
  const filesOf=list=>({...list.code,...list.assets});
  async function fetchUpdate(){
    let response;
    try{response=await remote('/version.json',{timeout:15000});}
    catch{offline=true;return false;}
    // A site with no version.json yet answers with its home page rather than "not found".
    const latest=response.ok?await response.json().catch(()=>null):null;
    // The id names a folder, so it must be exactly what the build writes.
    if(!latest||!/^[a-f0-9]{16}$/.test(latest.build)||latest.build===version.build||!latest.code||!latest.assets)return false;
    if(serverFiles.some(name=>!latest.code[name]))return false;
    const target=path.join(data,'builds',latest.build),partial=target+'.partial';
    await rm(partial,{recursive:true,force:true});
    const have=filesOf(version),want=filesOf(latest);
    for(const [name,hash] of Object.entries(want)){
      if(!safeFile(name)||name==='version.json')throw Error('Unexpected file in the update: '+name);
      const file=path.join(partial,name);
      await mkdir(path.dirname(file),{recursive:true});
      if(have[name]===hash){
        // Unchanged: link to the copy already on disk, or copy it where linking is not possible.
        try{await link(path.join(dir,name),file);}catch{await copyFile(path.join(dir,name),file,constants.COPYFILE_FICLONE);}
        continue;
      }
      const response=await remote('/'+name.split('/').map(encodeURIComponent).join('/'),{timeout:120000});
      if(!response.ok)throw Error('Could not download '+name+' ('+response.status+')');
      const bytes=Buffer.from(await response.arrayBuffer());
      if(sha(bytes).slice(0,16)!==hash)throw Error('Downloaded file does not match the deploy: '+name);
      await writeFile(file,bytes);
    }
    await writeFile(path.join(partial,'version.json'),JSON.stringify(latest));
    await rm(target,{recursive:true,force:true});
    await rename(partial,target);
    await loadServer(target);
    dir=target;version=latest;
    save('current.json',{build:latest.build,base:bundled.build});
    log('updated to '+latest.build);
    return true;
  }
  const checkForUpdate=()=>updating??=fetchUpdate().catch(error=>{log('update failed: '+error.message);return false;}).finally(()=>{updating=null;});

  // ---- Files on disk ----
  async function file(request,url){
    let name;
    try{name=decodeURIComponent(url.pathname).slice(1)||'index.html';}catch{return new Response(null,{status:400});}
    // No asset list: the files are already on disk, so the page's own cache need not copy them again.
    // The page adds "?check" as a room is opened, when it wants the newest deploy now, not at the next ten-minute look.
    if(name==='version.json'){
      if(url.searchParams.has('check'))await checkForUpdate();
      return json({build:version.build,assets:{}});
    }
    const full=path.join(dir,name);
    const info=safeFile(name)?await stat(full).catch(()=>null):null;
    if(!info?.isFile())return new Response(null,{status:404});
    const headers={'Content-Type':types[path.extname(name).toLowerCase()]??'application/octet-stream','Cache-Control':'no-cache','Accept-Ranges':'bytes','Content-Length':String(info.size),ETag:'"'+(filesOf(version)[name]??info.size+'-'+info.mtimeMs)+'"'};
    if(request.headers['if-none-match']===headers.ETag)return new Response(null,{status:304,headers:{ETag:headers.ETag,'Cache-Control':'no-cache'}});
    let start=0,end=info.size-1,status=200;
    const range=/^bytes=(\d*)-(\d*)$/.exec(request.headers.range??'');
    if(range&&(range[1]||range[2])){
      start=range[1]?Number(range[1]):Math.max(0,info.size-Number(range[2]));
      if(range[1]&&range[2])end=Math.min(end,Number(range[2]));
      if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+info.size}});
      status=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+info.size;headers['Content-Length']=String(end-start+1);
    }
    return {status,headers,stream:request.method==='HEAD'||!info.size?null:createReadStream(full,{start,end})};
  }

  // Only the app's own window may use this server: it holds the player's sign-in.
  const fromApp=request=>request.headers.host===HOSTNAME+':'+port&&request.headers['x-wayfarer-app']===secret;

  const server=http.createServer(async(request,response)=>{
    try{
      const url=new URL(request.url,origin);
      let answer;
      if(request.method==='GET'&&url.pathname==='/desktop-auth'&&request.headers.host==='127.0.0.1:'+port)answer=await finishSignIn(url);
      else if(!fromApp(request))answer=new Response(null,{status:403});
      else if(url.pathname.startsWith('/api/')){
        const chunks=[];let size=0;
        for await(const chunk of request){size+=chunk.length;if(size>24e6){response.writeHead(413).end();return;}chunks.push(chunk);}
        answer=await api(request,url,Buffer.concat(chunks));
      }else answer=await file(request,url);
      if(answer.stream!==undefined){
        response.writeHead(answer.status,answer.headers);
        if(!answer.stream)return response.end();
        answer.stream.on('error',()=>response.destroy()).pipe(response);
        response.on('close',()=>answer.stream.destroy());
        return;
      }
      const headers=Object.fromEntries(answer.headers);
      // fetch has already unpacked the body, and the app keeps the cookies itself.
      for(const name of ['set-cookie','content-encoding','content-length','transfer-encoding','connection'])delete headers[name];
      const bytes=Buffer.from(await answer.arrayBuffer());
      response.writeHead(answer.status,headers).end(request.method==='HEAD'||answer.status===204||answer.status===304?undefined:bytes);
    }catch(error){
      log('request failed: '+request.url+' '+(error.stack??error));
      if(!response.headersSent)response.writeHead(500,{'Content-Type':'application/json'});
      response.end('{"message":"The app could not handle that request."}');
    }
  });

  // Live room updates for online rooms are a WebSocket, passed straight through.
  server.on('upgrade',(request,socket,head)=>{
    const room=/^\/api\/sessions\/([0-9a-f-]{36})\//i.exec(request.url);
    socket.on('error',()=>{});
    if(!fromApp(request)||!room||offline||isLocalRoom(room[1]))return socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
    const target=new URL(live),secure=target.protocol==='https:';
    const options={host:target.hostname,port:Number(target.port)||(secure?443:80)};
    const upstream=secure?tls.connect({...options,servername:target.hostname}):net.connect(options);
    upstream.once(secure?'secureConnect':'connect',()=>{
      const headers={...request.headers,host:target.host,origin:live,cookie:cookieHeader()};
      delete headers['x-wayfarer-app'];
      if(!headers.cookie)delete headers.cookie;
      upstream.write('GET '+request.url+' HTTP/1.1\r\n'+Object.entries(headers).map(([name,value])=>name+': '+value).join('\r\n')+'\r\n\r\n');
      if(head.length)upstream.write(head);
      upstream.pipe(socket);socket.pipe(upstream);
    });
    upstream.on('error',()=>socket.destroy());
    upstream.on('close',()=>socket.destroy());
    socket.on('close',()=>upstream.destroy());
  });

  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  return {origin,signInURL,checkForUpdate,probe,
    build:()=>version.build,isOffline:()=>offline,
    close:()=>new Promise(resolve=>{server.close(()=>{db.close();resolve();});server.closeAllConnections();})};
}
