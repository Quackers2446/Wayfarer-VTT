// The desktop app's local server against a stand-in live site that runs the real built server.
// Run `node scripts/build.mjs` first.
import assert from 'node:assert/strict';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {cp,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {createDesktopServer,d1,HOSTNAME} from '../desktop/server.mjs';
import {newBattle} from '../dist/combat.mjs';
import {trainingMap,trainingActors} from '../dist/encounters.mjs';

const sha=value=>createHash('sha256').update(value).digest('hex');
const temp=await mkdtemp(path.join(tmpdir(),'wayfarer-desktop-'));
const site=path.join(temp,'live-site'),bundle=fileURLToPath(new URL('../dist/client',import.meta.url));
await cp(bundle,site,{recursive:true});

// ---- the stand-in live site ----
const db=new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');
for(const {sql} of JSON.parse(await readFile(path.join(site,'desktop-migrations.json'),'utf8')))db.exec(sql);
const {default:worker}=await import(pathToFileURL(path.join(site,'desktop-server.mjs')).href);
const env={DB:d1(db),CLOSED_BETA:'1',BETA_ADMIN_EMAILS:'owner@example.com',ASSETS:{fetch:async request=>{
  const name=decodeURIComponent(new URL(request.url).pathname).slice(1)||'index.html';
  try{return new Response(await readFile(path.join(site,name)));}catch{return new Response('no',{status:404});}
}}};
const livePort=47701,appPort=47702,live='http://127.0.0.1:'+livePort;
let liveServer;
async function startLive(){
  liveServer=http.createServer(async(request,response)=>{
    const chunks=[];for await(const chunk of request)chunks.push(chunk);
    const answer=await worker.fetch(new Request(live+request.url,{method:request.method,headers:request.headers,body:chunks.length?Buffer.concat(chunks):undefined}),env);
    const headers=Object.fromEntries(answer.headers);
    if(answer.headers.getSetCookie().length)headers['set-cookie']=answer.headers.getSetCookie();
    response.writeHead(answer.status,headers).end(Buffer.from(await answer.arrayBuffer()));
  });
  await new Promise(resolve=>liveServer.listen(livePort,'127.0.0.1',resolve));
}
const stopLive=()=>new Promise(resolve=>{liveServer.close(resolve);liveServer.closeAllConnections();});
await startLive();

// ---- the app ----
const secret='s'.repeat(64);
let signedIn=0;
const options={bundle,data:path.join(temp,'app-data'),live,port:appPort,secret,onSignedIn:()=>signedIn++};
let app=await createDesktopServer(options);
const send=(target,{method='GET',body,headers={},asApp=true}={})=>new Promise((resolve,reject)=>{
  const request=http.request({host:'127.0.0.1',port:appPort,path:target,method,
    headers:{...(asApp?{host:HOSTNAME+':'+appPort,'x-wayfarer-app':secret,origin:app.origin}:{}),...(body?{'content-type':'application/json'}:{}),...headers}},response=>{
    const chunks=[];response.on('data',chunk=>chunks.push(chunk));
    response.on('end',()=>{const bytes=Buffer.concat(chunks);resolve({status:response.statusCode,headers:response.headers,bytes,json:()=>JSON.parse(bytes)});});
  });
  request.on('error',reject);
  request.end(body?JSON.stringify(body):undefined);
});
const step=name=>console.log('ok  '+name);

try{
  // Only the app's window gets in.
  assert.equal((await send('/',{asApp:false})).status,403);
  assert.equal((await send('/',{headers:{'x-wayfarer-app':'wrong'}})).status,403);
  assert.equal((await send('/',{headers:{host:'evil.example'}})).status,403);
  const index=await send('/');
  assert.equal(index.status,200);assert.match(index.headers['content-type'],/html/);
  const piece=await send('/app.mjs',{headers:{range:'bytes=2-9'}});
  assert.equal(piece.status,206);assert.deepEqual(piece.bytes,(await readFile(path.join(bundle,'app.mjs'))).subarray(2,10));
  assert.equal((await send('/%2e%2e/%2e%2e/etc/passwd')).status,404);
  assert.equal((await send('/..%2fapp-data%2fcookies.json')).status,404);
  step('serves the site to its own window only');

  assert.equal((await send('/api/auth/session')).json().user,null);
  await stopLive();
  const gate=(await send('/api/auth/session')).json();
  assert.deepEqual([gate.user,gate.closedBeta],[null,true],'never signed in: the beta gate stays shut offline');
  await startLive();await app.probe();
  step('closed beta gate holds, online and offline');

  // The player's browser is already signed in; it approves the app.
  const userId=crypto.randomUUID(),browser='a'.repeat(64),now=Date.now();
  db.prepare('INSERT INTO account_users(id,google_sub,email,display_name,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(userId,'sub','owner@example.com','Owner',now,now);
  db.prepare('INSERT INTO account_sessions(token_hash,user_id,expires_at) VALUES (?,?,?)').run(sha(browser),userId,now+86400000);
  const approve=async challenge=>(await fetch(live+'/api/account/desktop-code',{method:'POST',headers:{Origin:live,Cookie:'__Host-wayfarer-account='+browser,'Content-Type':'application/json'},body:JSON.stringify({challenge})})).json();
  const start=new URL(app.signInURL());
  assert.equal(start.pathname,'/desktop-signin.html');
  const {code}=await approve(start.searchParams.get('challenge'));
  const stolen=await fetch(live+'/api/auth/desktop-session',{method:'POST',headers:{Origin:live,'Content-Type':'application/json'},body:JSON.stringify({code,verifier:'b'.repeat(64)})});
  assert.equal(stolen.status,401,'a code is useless without the verifier');
  const asCookie=await fetch(live+'/api/account/workspace',{headers:{Cookie:'__Host-wayfarer-account='+code}});
  assert.equal(asCookie.status,401,'a code is not a sign-in');
  assert.equal((await send('/desktop-auth?code='+code+'&state=nope',{asApp:false,headers:{host:'127.0.0.1:'+appPort}})).status,400);
  const done=await send('/desktop-auth?code='+code+'&state='+start.searchParams.get('state'),{asApp:false,headers:{host:'127.0.0.1:'+appPort}});
  assert.equal(done.status,200,done.bytes.toString());assert.equal(signedIn,1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM account_sessions').get().n,2,'the one-time code is gone');
  const session=await send('/api/auth/session');
  assert.equal(session.json().user.id,userId);assert.equal(session.headers['set-cookie'],undefined);
  step('signs in through the browser with a one-time code');

  // Characters: read and saved through the live site, and remembered.
  const first=(await send('/api/account/workspace')).json();
  const hero={id:'hero-1',name:'Test Hero',level:1};
  const workspace={characters:[hero],spellRules:{},active:null,preferredCharacter:'hero-1'};
  const saved=await send('/api/account/workspace',{method:'PUT',body:{revision:first.revision,workspace}});
  assert.equal(saved.status,200,saved.bytes.toString());

  const controller=userId,state={room:{name:'Online room'},battle:{...newBattle(),actors:trainingActors()}};
  const online=await send('/api/sessions',{method:'POST',body:{controller,map:trainingMap,state}});
  assert.equal(online.status,201,online.bytes.toString());
  const onlineId=online.json().id;
  assert.ok(db.prepare('SELECT 1 FROM game_sessions WHERE id=?').get(onlineId),'online rooms live on the site');
  step('online play goes to the live site');
  const settings=await send('/api/game-settings');

  await stopLive();
  const keptSettings=await send('/api/game-settings');
  assert.deepEqual([keptSettings.status,keptSettings.bytes.toString()],[settings.status,settings.bytes.toString()],'settings are remembered');
  assert.equal((await send('/api/auth/session')).json().user.id,userId);
  const cached=(await send('/api/account/workspace')).json();
  assert.equal(cached.revision,saved.json().revision);assert.equal(cached.workspace.characters[0].name,'Test Hero');
  assert.equal((await send('/api/account/workspace',{method:'PUT',body:{revision:cached.revision,workspace}})).status,503,'offline saves are kept by the game, not accepted here');
  assert.equal((await send('/api/sessions/'+onlineId)).status,503);
  const made=await send('/api/sessions',{method:'POST',body:{controller,map:trainingMap,state:{...state,room:{name:'Offline room'}}}});
  assert.equal(made.status,201,made.bytes.toString());
  const offlineId=made.json().id,room='/api/sessions/'+offlineId;
  assert.equal(db.prepare('SELECT 1 FROM game_sessions WHERE id=?').get(offlineId),undefined);
  const read=(await send(room)).json();
  const joined=await send(room+'/players',{method:'POST',body:{controller,username:'Owner'}});
  assert.equal(joined.status,200,joined.bytes.toString());
  const seat=joined.headers['set-cookie'];
  assert.equal(seat,undefined,'the app keeps cookies itself');
  const current=(await send(room)).json();
  const updated=await send(room,{method:'PUT',body:{revision:current.revision,controller,state:{...current.state,room:{...current.state.room,name:'Renamed offline'}}}});
  assert.equal(updated.status,200,updated.bytes.toString());
  assert.equal((await send(room)).json().state.room.name,'Renamed offline');
  assert.ok(read.revision!==undefined);
  const list=(await send('/api/rooms?controller='+controller)).json().rooms;
  assert.deepEqual(list.map(entry=>entry.id),[offlineId]);
  step('plays a new room offline, with the same account and characters');

  await app.close();app=await createDesktopServer(options);
  assert.equal((await send(room)).json().state.room.name,'Renamed offline');
  assert.equal((await send('/api/auth/session')).json().user.id,userId);
  step('offline rooms and sign-in survive closing the app');

  await startLive();
  assert.equal(await app.probe(),true);
  const both=(await send('/api/rooms?controller='+controller)).json().rooms.map(entry=>entry.id);
  assert.deepEqual(both.sort(),[offlineId,onlineId].sort());
  assert.equal((await send('/api/sessions/'+onlineId)).status,200);
  assert.equal((await send(room)).status,200);
  step('back online, shows online and offline rooms together');

  // ---- a deploy ----
  const gated=await fetch(live+'/desktop-server.mjs');
  assert.equal(gated.status,401,'only members may download the server during the beta');
  const list0=JSON.parse(await readFile(path.join(site,'version.json'),'utf8'));
  assert.equal(await app.checkForUpdate(),false,'nothing to do when the deploy is the same');
  await writeFile(path.join(site,'version.json'),'<!doctype html>');
  assert.equal(await app.checkForUpdate(),false,'a site without a file list is not an update');
  assert.equal(app.isOffline(),false,'and is not mistaken for being offline');
  const changed=Buffer.concat([await readFile(path.join(site,'app.mjs')),Buffer.from('\n// new deploy\n')]);
  await writeFile(path.join(site,'app.mjs'),changed);
  const next={...list0,build:'0123456789abcdef',code:{...list0.code,'app.mjs':'0000000000000000'}};
  await writeFile(path.join(site,'version.json'),JSON.stringify(next));
  assert.equal(await app.checkForUpdate(),false,'a file that does not match the list is refused');
  assert.equal(app.build(),list0.build);
  next.code['app.mjs']=sha(changed).slice(0,16);
  await writeFile(path.join(site,'version.json'),JSON.stringify(next));
  assert.equal(await app.checkForUpdate(),true);
  assert.deepEqual((await send('/app.mjs')).bytes,changed);
  assert.equal((await send('/version.json')).json().build,next.build);
  assert.equal((await send(room)).status,200,'offline rooms still open on the new server code');
  const later={...next,build:'fedcba9876543210'};
  await writeFile(path.join(site,'version.json'),JSON.stringify(later));
  assert.equal((await send('/version.json')).json().build,next.build,'a plain look does not go to the live site');
  assert.equal((await send('/version.json?check')).json().build,later.build,'opening a room fetches the deploy at once');
  await stopLive();await app.close();app=await createDesktopServer(options);
  assert.deepEqual((await send('/app.mjs')).bytes,changed,'the update is still there offline');
  step('downloads a new deploy and keeps it');
  console.log('Desktop app server passed.');
}finally{
  await app.close();
  if(liveServer.listening)await stopLive();
  await rm(temp,{recursive:true,force:true});
}
