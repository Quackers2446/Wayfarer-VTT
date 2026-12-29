import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {sessionRequest} from '../worker/session.mjs';

const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(file=>file.endsWith('.sql')).sort())db.exec(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8'));
const DB={prepare(sql){let args=[];return{bind(...values){args=values;return this;},async first(key){const row=db.prepare(sql).get(...args);return key?row?.[key]??null:row??null;},async all(){return{results:db.prepare(sql).all(...args)};},async run(){const r=db.prepare(sql).run(...args);return{meta:{changes:Number(r.changes)}};}};},async batch(list){const out=[];for(const statement of list)out.push(await statement.run());return out;}};
const env={DB},origin='https://wayfarer.test',people={};
function seed(name){
  const id=randomUUID(),token=createHash('sha256').update(name).digest('hex');
  db.prepare('INSERT INTO account_users(id,google_sub,email,display_name,bio,created_at,updated_at) VALUES (?,?,?,?,?,0,0)').run(id,'google-'+name,name+'@example.test',name,'');
  db.prepare('INSERT INTO account_sessions(token_hash,user_id,expires_at) VALUES (?,?,?)').run(createHash('sha256').update(token).digest('hex'),id,Date.now()+60000);
  people[name]={id,token};
}
for(const name of ['alice','bob','mallory'])seed(name);
async function api(as,path,{method='GET',body,from=origin}={}){
  const headers={Origin:from,...(as&&{Cookie:'__Host-wayfarer-account='+people[as].token}),...(body&&{'Content-Type':'application/json'})};
  const result=await sessionRequest(new Request(origin+path,{method,headers,...(body&&{body:JSON.stringify(body)})}),env);
  const text=await result.text();
  assert.ok(!text.includes('@example.test'),'No email address may leave the friends routes: '+path);
  return {status:result.status,data:JSON.parse(text)};
}
const friends=async as=>(await api(as,'/api/account/friends')).data;

assert.equal((await api(null,'/api/account/friends')).status,401);
const codes={};for(const name of Object.keys(people)){codes[name]=(await friends(name)).code;assert.match(codes[name],/^[A-Z2-9]{8}$/);}
assert.equal((await friends('alice')).code,codes.alice,'A friend code stays the same');
const add=(as,code)=>api(as,'/api/account/friends',{method:'POST',body:{code}});
assert.equal((await add('alice',codes.alice)).status,400);
assert.equal((await add('alice','NOPE')).status,404);
assert.equal((await api('alice','/api/account/friends',{method:'POST',body:{code:codes.bob},from:'https://evil.test'})).status,403);

let sent=(await add('alice',codes.bob.slice(0,4).toLowerCase()+'-'+codes.bob.slice(4))).data;
assert.deepEqual(sent.outgoing.map(p=>p.name),['bob']);assert.deepEqual(sent.friends,[]);
assert.deepEqual((await friends('bob')).incoming.map(p=>p.name),['alice']);
// The sender cannot accept their own request, and a stranger cannot accept it for anyone.
await api('alice','/api/account/friends/'+people.bob.id,{method:'PUT'});
await api('mallory','/api/account/friends/'+people.bob.id,{method:'PUT'});
assert.deepEqual((await friends('alice')).friends,[]);
assert.deepEqual((await api('bob','/api/account/friends/'+people.alice.id,{method:'PUT'})).data.friends.map(p=>p.name),['alice']);
assert.deepEqual((await friends('alice')).friends.map(p=>p.name),['bob']);

// Asking someone who already asked you makes you friends.
await add('mallory',codes.alice);
assert.deepEqual((await add('alice',codes.mallory)).data.friends.map(p=>p.name),['bob','mallory']);
assert.deepEqual((await api('alice','/api/account/friends/'+people.mallory.id,{method:'DELETE'})).data.friends.map(p=>p.name),['bob']);

const day=Math.floor((Date.now()-Date.UTC(2026,11,28))/864e5)+1;
const run=(t,name)=>({day:Math.max(1,day),slain:t<0?0:7,hits:Array.from({length:7},()=>({t,name}))});
if(day>=1){
  const post=(as,body)=>api(as,'/api/account/daily',{method:'POST',body});
  assert.equal((await post('bob',run(4,'Flumph'))).status,200);
  const early=(await api('alice','/api/account/daily/'+day)).data;
  assert.deepEqual(early,{day,mine:null,friends:[]},'Friends stay hidden until you have played');
  const after=(await post('alice',run(0,'Sword'))).data;
  assert.equal(after.mine.hits[0].name,'Sword');
  assert.deepEqual(after.friends.map(f=>[f.name,f.result.hits[0].name,f.result.slain]),[['bob','Flumph',7]]);
  assert.equal((await post('alice',run(4,'Flumph'))).data.mine.hits[0].name,'Sword','The first run of the day stands');
  assert.deepEqual((await api('mallory','/api/account/daily/'+day)).data.friends,[],'Strangers see nothing');
  assert.equal((await post('alice',{...run(0,'Sword'),day:day+5})).status,400);
  assert.equal((await post('alice',{...run(0,'Sword'),hits:[]})).status,400);
  assert.equal((await post('mallory',run(9,'x'))).status,400);
}
console.log('Friends and daily results: OK');

// The crowd: anyone's finished run counts once, signed in or not.
env.DB.batch=async list=>{for(const statement of list)await statement.run();};
const visitor=randomUUID(),crowd=(as,extra)=>api(as,'/api/account/scores',{method:'POST',body:{...run(0,'Sword'),...extra}});
let seen=(await crowd(null,{visitor,slain:4})).data;
assert.deepEqual([seen.players,seen.mine,seen.spread,seen.said[0]],[1,4,{4:1},{Sword:1}]);
assert.equal((await crowd(null,{visitor,slain:25})).data.mine,4,'Only the first run is counted');
await crowd(null,{visitor:randomUUID(),slain:9});
seen=(await crowd('alice',{slain:4})).data;
assert.deepEqual([seen.players,seen.spread,seen.said[6]],[3,{4:2,9:1},{Sword:3}]);
assert.equal((await crowd(null,{slain:4})).status,400,'A guest needs a visitor id');
assert.equal((await crowd(null,{visitor:randomUUID(),day:99})).status,400);
assert.equal((await api(null,'/api/account/scores',{method:'POST',body:{...run(0,'x'),visitor},from:'https://evil.test'})).status,403);
console.log('Daily scores and percentiles: OK');

// Early access does not cover the game: anyone may sign in to it, and that sign-in opens nothing else.
const keypair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const publicKey={...await crypto.subtle.exportKey('jwk',keypair.publicKey),kid:'qa-key',alg:'RS256',use:'sig'};
globalThis.fetch=async()=>Response.json({keys:[publicKey]},{headers:{'Cache-Control':'max-age=3600'}});
const beta={DB,CLOSED_BETA:'1',GOOGLE_CLIENT_ID:'qa.apps.googleusercontent.com',BETA_ADMIN_EMAILS:'admin@example.test'};
const b64=bytes=>Buffer.from(bytes).toString('base64url'),jar=new Map();
async function web(path,{method='GET',body,cookie}={}){
  const headers={Origin:origin,Cookie:cookie??[...jar].map(([k,v])=>k+'='+v).join('; '),...(body&&{'Content-Type':'application/json'})};
  const result=await sessionRequest(new Request(origin+path,{method,headers,...(body&&{body:JSON.stringify(body)})}),beta);
  for(const line of result.headers.getSetCookie?.()??[]){const [name,value]=line.split(';')[0].split('=');if(value)jar.set(name,value);else jar.delete(name);}
  const data=await result.json();return {status:result.status,data};
}
async function signIn(extra){
  const {data:{nonce}}=await web('/api/auth/nonce',{method:'POST'}),now=Math.floor(Date.now()/1000);
  const head=b64(JSON.stringify({alg:'RS256',kid:'qa-key'})),claims=b64(JSON.stringify({iss:'https://accounts.google.com',aud:beta.GOOGLE_CLIENT_ID,sub:'google-outsider',email:'outsider@example.test',email_verified:true,iat:now,exp:now+3600,nonce,name:'Outsider'}));
  const signature=b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keypair.privateKey,new TextEncoder().encode(head+'.'+claims)));
  return web('/api/auth/google',{method:'POST',body:{credential:head+'.'+claims+'.'+signature,...extra}});
}
assert.equal((await signIn({})).status,403,'Early access still guards Wayfarer itself');
const joined=await signIn({game:true});
assert.equal(joined.status,200);assert.equal(joined.data.player.name,'Outsider');
assert.ok(jar.has('__Host-wayfarer-player'));assert.ok(!jar.has('__Host-wayfarer-account'));
assert.equal((await web('/api/auth/player')).data.player.id,joined.data.player.id);
assert.equal((await web('/api/auth/session')).data.user,null);
assert.match((await web('/api/account/friends')).data.code,/^[A-Z2-9]{8}$/);
assert.equal((await web('/api/account/daily',{method:'POST',body:run(0,'Sword')})).status,200);
const pass=jar.get('__Host-wayfarer-player');
for(const cookie of ['__Host-wayfarer-player='+pass,'__Host-wayfarer-account='+pass])
  for(const path of ['/api/account/workspace','/api/account/shared-sheets','/api/rooms?controller='+joined.data.player.id])
    assert.ok([401,403].includes((await web(path,{cookie})).status),'The game pass opens nothing else: '+path);
assert.equal((await web('/api/account/friends',{cookie:'__Host-wayfarer-account='+pass})).status,401);
await web('/api/auth/logout',{method:'POST'});
assert.equal((await web('/api/account/friends',{cookie:'__Host-wayfarer-player='+pass})).status,401);
console.log('Early access stays closed while the game is open: OK');
