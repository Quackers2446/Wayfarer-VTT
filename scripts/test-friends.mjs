import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {sessionRequest} from '../worker/session.mjs';

const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(file=>file.endsWith('.sql')).sort())db.exec(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8'));
const DB={prepare(sql){let args=[];return{bind(...values){args=values;return this;},async first(key){const row=db.prepare(sql).get(...args);return key?row?.[key]??null:row??null;},async all(){return{results:db.prepare(sql).all(...args)};},async run(){const r=db.prepare(sql).run(...args);return{meta:{changes:Number(r.changes)}};}};},async batch(list){const out=[];for(const statement of list)out.push(await statement.run());return out;}};
// The server checks finished runs against the game's own answer list, which it reads from the site's files.
const answerFile=await readFile(new URL('../dist/one-in-a-dungeon/answers.json',import.meta.url),'utf8'),answers=JSON.parse(answerFile).sets;
const ASSETS={fetch:async request=>new URL(request.url).pathname==='/one-in-a-dungeon/answers.json'?new Response(answerFile):new Response(null,{status:404})};
const env={DB,ASSETS},origin='https://wayfarer.test',people={};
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
// A run of real answers: each question's `which`-th answer at rarity t, or the best it has when it has none that rare.
const run=(t,which=0)=>{const d=Math.max(1,day);return {day:d,hits:answers[(d-1)%answers.length].slice(0,7).map(tiers=>{
  if(t<0)return {t:-1,name:''};
  let tier=Math.min(t,4);while(!tiers[tier].length)tier--;
  return {t:tier,name:tiers[tier][which%tiers[tier].length]};
})}};
const POWER=[1,3,6,9,12],MONSTER_HP=[1,1,1,1,1,2,2,2,2,2,2,3,3,3,3,3,3,4,4,4,4,5,5,5,12];
const worth=hits=>hits.reduce((sum,h)=>sum+(h.t<0?0:POWER[h.t]),0);
const felled=points=>{let sum=0,n=0;for(const hp of MONSTER_HP){sum+=hp;if(sum>points)break;n++}return n};
if(day>=1){
  const post=(as,body)=>api(as,'/api/account/daily',{method:'POST',body});
  assert.equal((await post('bob',run(4))).status,200);
  const early=(await api('alice','/api/account/daily/'+day)).data;
  assert.deepEqual(early,{day,mine:null,friends:[]},'Friends stay hidden until you have played');
  // The monsters slain come from the answers, whatever the browser says.
  const after=(await post('alice',{...run(0),slain:25})).data;
  assert.equal(after.mine.hits[0].name,run(0).hits[0].name);
  assert.equal(after.mine.slain,felled(worth(run(0).hits)));
  assert.deepEqual(after.friends.map(f=>[f.name,f.result.hits[0].name,f.result.slain]),[['bob',run(4).hits[0].name,felled(worth(run(4).hits))]]);
  assert.equal((await post('alice',run(4))).data.mine.hits[0].name,run(0).hits[0].name,'The first run of the day stands');
  assert.deepEqual((await api('mallory','/api/account/daily/'+day)).data.friends,[],'Strangers see nothing');
  assert.equal((await post('alice',{...run(0),day:day+5})).status,400);
  assert.equal((await post('alice',{...run(0),hits:[]})).status,400);
  assert.equal((await post('mallory',{...run(0),hits:run(0).hits.map(h=>({...h,t:9}))})).status,400);
  // Made-up answers, rarities an answer cannot earn, and a name on a missed question are all turned away.
  const forged=change=>({...run(0),hits:run(0).hits.map((h,i)=>i===3?{...h,...change(h)}:h)});
  for(const [why,body] of [['not an answer',forged(()=>({name:'Definitely not an answer'}))],['too rare',forged(h=>({t:4}))],['a miss with a name',forged(()=>({t:-1}))],['a name in another question',{...run(0),hits:[...run(0).hits.slice(1),run(0).hits[0]]}]])
    assert.equal((await post('mallory',body)).status,400,'Refused: '+why);
  assert.equal((await api('mallory','/api/account/daily/'+day)).data.mine,null,'Nothing was saved for them');
  assert.equal((await post('mallory',{...run(-1)})).status,200,'A run of misses is a run');
}
console.log('Friends and daily results: OK');

// Where friends are playing, who may join them, and the host's private switch.
const room=randomUUID(),tavern=randomUUID(),party='party:'+randomUUID(),now=()=>Date.now();
const table=(id,state)=>db.prepare('INSERT INTO game_sessions(id,map,state) VALUES (?,?,?)').run(id,JSON.stringify({title:'Old Well'}),JSON.stringify(state));
const sit=(id,who,seen=now())=>db.prepare('INSERT OR REPLACE INTO session_players(session_id,controller,username,username_key,joined_at,last_seen) VALUES (?,?,?,?,0,?)').run(id,people[who].id,who,who,seen);
const host=(id,who)=>db.prepare("INSERT INTO account_rooms(user_id,room_id,role) VALUES (?,?,'owner')").run(people[who].id,id);
table(tavern,{room:{name:'Driftwood'},battle:{actors:[]}});host(tavern,'bob');
table(room,{room:{name:'Goblin night',kind:'campaign',hubSession:tavern},currentMap:{title:'Cave'},
  battle:{round:3,actors:[{id:party,side:'party',name:'Thorin',level:4},{id:'foe',side:'enemy',name:'Goblin'}],
    controllers:{[party]:people.bob.id},sheets:{[party]:{characterClass:'Fighter'}}}});
host(room,'bob');
const bobSeen=async()=>(await friends('alice')).friends.find(f=>f.name==='bob');
assert.deepEqual([(await bobSeen()).room,(await bobSeen()).lastSeen],[undefined,null],'Never at a table');
sit(room,'bob',now()-3600000);
assert.ok((await bobSeen()).lastSeen<now()-3000000);assert.equal((await bobSeen()).room,undefined,'An hour ago is not now');
sit(room,'bob');
assert.deepEqual((await bobSeen()).room,{id:room,name:'Goblin night',map:'Cave',round:3,here:1,dm:false,characters:[{name:'Thorin',level:4,class:'Fighter'}]});
assert.equal((await friends('mallory')).friends.length,0,'Strangers see nothing');
const lock=(as,id,hidden)=>api(as,'/api/sessions/'+id+'/privacy',{method:'POST',body:{private:hidden}});
assert.equal((await lock('alice',room,true)).status,403,'Only the host decides');
assert.equal((await lock('bob',room,'yes')).status,400);
assert.equal((await lock('bob',randomUUID(),true)).status,404);
for(const closed of [room,tavern]){
  assert.equal((await lock('bob',closed,true)).status,200);
  assert.deepEqual((await bobSeen()).room,{private:true},'A private room or tavern gives nothing away');
  assert.equal((await api('bob','/api/rooms?controller='+people.bob.id)).data.rooms.find(r=>r.id===closed).private,true);
  assert.equal((await lock('bob',closed,false)).status,200);
}
await lock('bob',room,true);sit(room,'alice');
assert.equal((await bobSeen()).room.id,room,'Someone already at a private table can still find it');
const seat=await api('bob','/api/sessions/'+room+'/players',{method:'POST',body:{controller:people.bob.id}});
assert.deepEqual([seat.data.canKick,seat.data.private,seat.data.tavernPrivate],[true,true,false]);
assert.equal((await api('alice','/api/sessions/'+room+'/players',{method:'POST',body:{controller:people.alice.id}})).data.private,undefined);
await lock('bob',room,false);
db.prepare('INSERT INTO session_removed(session_id,controller,removed_at) VALUES (?,?,?)').run(room,people.alice.id,now());
assert.deepEqual((await bobSeen()).room,{private:true},'Someone sent away is not shown back in');
console.log('Friends at the table and private rooms: OK');

// The crowd: anyone's finished run counts once, signed in or not.
env.DB.batch=async list=>{for(const statement of list)await statement.run();};
const visitor=randomUUID(),crowd=(as,extra)=>api(as,'/api/account/scores',{method:'POST',body:{...run(0),...extra}});
let seen=(await crowd(null,{visitor,slain:4})).data;
// Scores are totalled in points from the answers themselves: seven Commons make 7, seven Uncommons 21.
assert.deepEqual([seen.players,seen.mine,seen.spread,seen.said[0]],[1,7,{7:1},{[run(0).hits[0].name]:1}]);
assert.equal((await crowd(null,{visitor,hits:run(4).hits})).data.mine,7,'Only the first run is counted');
assert.equal((await crowd(null,{visitor:randomUUID(),hits:run(0).hits.map(h=>({...h,t:4}))})).status,400,'An answer cannot claim a rarity it has not earned');
await crowd(null,{visitor:randomUUID(),hits:run(1).hits});
seen=(await crowd('alice',{slain:4})).data;
assert.deepEqual([seen.players,seen.spread,seen.said[6]],[3,{7:2,21:1},{[run(0).hits[6].name]:2,[run(1).hits[6].name]:1}]);
assert.equal((await crowd(null,{slain:4})).status,400,'A guest needs a visitor id');
assert.equal((await crowd(null,{visitor:randomUUID(),day:99})).status,400);
assert.equal((await api(null,'/api/account/scores',{method:'POST',body:{...run(0,'x'),visitor},from:'https://evil.test'})).status,403);
console.log('Daily scores and percentiles: OK');

// Early access does not cover the game: anyone may sign in to it, and that sign-in opens nothing else.
const keypair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const publicKey={...await crypto.subtle.exportKey('jwk',keypair.publicKey),kid:'qa-key',alg:'RS256',use:'sig'};
globalThis.fetch=async()=>Response.json({keys:[publicKey]},{headers:{'Cache-Control':'max-age=3600'}});
const beta={DB,ASSETS,CLOSED_BETA:'1',GOOGLE_CLIENT_ID:'qa.apps.googleusercontent.com',BETA_ADMIN_EMAILS:'admin@example.test'};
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
assert.equal((await web('/api/account/daily',{method:'POST',body:run(0)})).status,200);
const pass=jar.get('__Host-wayfarer-player');
for(const cookie of ['__Host-wayfarer-player='+pass,'__Host-wayfarer-account='+pass])
  for(const path of ['/api/account/workspace','/api/account/shared-sheets','/api/rooms?controller='+joined.data.player.id])
    assert.ok([401,403].includes((await web(path,{cookie})).status),'The game pass opens nothing else: '+path);
assert.equal((await web('/api/account/friends',{cookie:'__Host-wayfarer-account='+pass})).status,401);
await web('/api/auth/logout',{method:'POST'});
assert.equal((await web('/api/account/friends',{cookie:'__Host-wayfarer-player='+pass})).status,401);
console.log('Early access stays closed while the game is open: OK');
