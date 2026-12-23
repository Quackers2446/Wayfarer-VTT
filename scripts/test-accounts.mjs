import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFile,readdir} from 'node:fs/promises';import {sessionRequest} from '../worker/session.mjs';import {newBattle} from '../dist/combat.mjs';import {trainingMap,trainingActors} from '../dist/encounters.mjs';
const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(file=>file.endsWith('.sql')).sort())db.exec(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8'));
const DB={prepare(sql){let args=[];return{bind(...values){args=values.map(v=>v instanceof ArrayBuffer?new Uint8Array(v):v);return this;},async first(key){const row=db.prepare(sql).get(...args);return key?row?.[key]??null:row??null;},async all(){return {results:db.prepare(sql).all(...args)};},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}};},async batch(items){db.exec('BEGIN');try{const result=[];for(const item of items)result.push(await item.run());db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}}};
const env={DB,GOOGLE_CLIENT_ID:'qa-web.apps.googleusercontent.com'},origin='https://wayfarer.test',cookies=new Map();
async function api(path,{method='GET',body,as='guest',originHeader=origin,extraCookie,contentType,expectedAccount,photoId}={}){const jar=cookies.get(as)??new Map(),cookie=extraCookie??[...jar].map(([k,v])=>k+'='+v).join('; '),headers={Origin:originHeader,...(photoId?{'X-Photo-Id':photoId}:{}),...(expectedAccount?{'X-Wayfarer-Account':expectedAccount}:{}),...(cookie?{Cookie:cookie}:{}),...(contentType?{'Content-Type':contentType}:body?{'Content-Type':'application/json'}:{})};const response=await sessionRequest(new Request(origin+path,{method,headers,body:body instanceof Uint8Array?body:body?JSON.stringify(body):undefined}),env);for(const header of response.headers.getSetCookie()){const [pair]=header.split(';'),at=pair.indexOf('=');if(pair.slice(at+1))jar.set(pair.slice(0,at),pair.slice(at+1));else jar.delete(pair.slice(0,at));}cookies.set(as,jar);return response;}
const keypair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']),publicKey={...await crypto.subtle.exportKey('jwk',keypair.publicKey),kid:'qa-key',alg:'RS256',use:'sig'};globalThis.fetch=async url=>{assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');return Response.json({keys:[publicKey]},{headers:{'Cache-Control':'max-age=3600'}});};const b64=bytes=>Buffer.from(bytes).toString('base64url');
async function token(nonce,overrides={}){const header=b64(JSON.stringify({alg:'RS256',kid:'qa-key'})),now=Math.floor(Date.now()/1000),body=b64(JSON.stringify({iss:'https://accounts.google.com',aud:env.GOOGLE_CLIENT_ID,sub:'google-alice',email:'alice@example.com',email_verified:true,iat:now,exp:now+3600,nonce,name:'Alice Player',...overrides})),signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keypair.privateKey,new TextEncoder().encode(header+'.'+body));return header+'.'+body+'.'+b64(signature);}
async function login(as,subject){const nonce=await(await api('/api/auth/nonce',{method:'POST',as})).json();const result=await api('/api/auth/google',{method:'POST',as,body:{credential:await token(nonce.nonce,{sub:subject,email:subject+'@example.com'})}});assert.equal(result.status,200);return (await result.json()).user;}
assert.equal((await api('/api/account/workspace')).status,401);assert.equal((await api('/api/auth/nonce',{method:'POST',originHeader:'https://evil.test'})).status,403);
const nonce=await(await api('/api/auth/nonce',{method:'POST',as:'alice'})).json();for(const overrides of [{aud:'another-app'},{iss:'https://evil.test'},{exp:1},{nonce:'wrong'},{email_verified:false}])assert.equal((await api('/api/auth/google',{method:'POST',as:'alice',body:{credential:await token(nonce.nonce,overrides)}})).status,401);
const original=await token(nonce.nonce),tampered=original.split('.');tampered[1]=b64(JSON.stringify({sub:'attacker',aud:env.GOOGLE_CLIENT_ID}));assert.equal((await api('/api/auth/google',{method:'POST',as:'alice',body:{credential:tampered.join('.')}})).status,401);
const first=await api('/api/auth/google',{method:'POST',as:'alice',body:{credential:original}});assert.equal(first.status,200);assert.match(first.headers.getSetCookie()[0],/Secure; HttpOnly; SameSite=Strict/);const alice=(await first.json()).user;assert.notEqual(alice.id,'google-alice');assert(!JSON.stringify(alice).includes('google_sub'));const oldNonceCookie='__Host-wayfarer-login='+nonce.nonce;assert.equal((await api('/api/auth/google',{method:'POST',as:'replay',extraCookie:oldNonceCookie,body:{credential:original}})).status,401);
const aliceTwo=await login('alice-two','google-alice');assert.equal(alice.id,aliceTwo.id,'Another device gets the same account ID');const bob=await login('bob','google-bob');assert.notEqual(bob.id,alice.id);
const blank=await(await api('/api/account/workspace',{as:'alice'})).json();assert.equal(blank.revision,0);const workspace={characters:[{id:'hero-a',name:'Cloud Hero',items:[{name:'Rope',quantity:1}]}],spellRules:{},active:'LMoP'};
let saved=await api('/api/account/workspace',{method:'PUT',as:'alice',body:{revision:0,workspace}});assert.equal(saved.status,200);assert.equal((await saved.json()).revision,1);assert.deepEqual((await(await api('/api/account/workspace',{as:'alice-two'})).json()).workspace,{...workspace,preferredCharacter:null});assert.equal((await(await api('/api/account/workspace',{as:'bob'})).json()).workspace.characters.length,0);
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'bob',expectedAccount:alice.id,body:{revision:0,workspace}})).status,403,'A stale tab cannot write Alice’s data to Bob’s account');
const conflict=await api('/api/account/workspace',{method:'PUT',as:'alice-two',body:{revision:0,workspace:{...workspace,characters:[]}}});assert.equal(conflict.status,409);assert.equal((await conflict.json()).workspace.characters.length,1);assert.equal((await api('/api/account/profile',{method:'PUT',as:'alice',body:{displayName:'Azuros',bio:'Monk'}})).status,200);assert.equal((await(await api('/api/auth/session',{as:'alice-two'})).json()).user.displayName,'Azuros');
// Token bytes are private and content addressed.
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,0,73,72,68,82,0,0,0,1,0,0,0,1]),hash=b64(await crypto.subtle.digest('SHA-256',png));const hex=Buffer.from(await crypto.subtle.digest('SHA-256',png)).toString('hex');assert.equal((await api('/api/account/tokens/'+hex,{method:'PUT',as:'alice',body:png,contentType:'image/png'})).status,200);assert.equal((await api('/api/account/tokens/'+hex,{as:'alice-two'})).status,200);assert.equal((await api('/api/account/tokens/'+hex,{as:'bob'})).status,404);assert.equal((await api('/api/account/tokens/'+hex,{method:'PUT',as:'bob',body:new Uint8Array([1,2]),contentType:'image/png'})).status,400);
workspace.characters[0].tokenImage=hex;assert.equal((await api('/api/account/workspace',{method:'PUT',as:'alice',body:{revision:1,workspace}})).status,200);
// Creator migration uses the private cookie, never exposed controller values.
const guestId=crypto.randomUUID(),state={room:{name:'Account migration QA'},battle:{...newBattle(),actors:trainingActors()}};state.battle.controllers={[state.battle.actors.find(a=>a.side==='party').id]:guestId};const created=await api('/api/sessions',{method:'POST',as:'legacy',body:{controller:guestId,map:trainingMap,state}});const roomId=(await created.json()).id;cookies.get('alice').set('__Host-wayfarer-owner',cookies.get('legacy').get('__Host-wayfarer-owner'));
await api('/api/account/link-rooms',{method:'POST',as:'bob',body:{rooms:[roomId],previousController:guestId}});assert.equal((await(await api('/api/rooms?controller='+bob.id,{as:'bob'})).json()).rooms[0].canDelete,false);await api('/api/account/link-rooms',{method:'POST',as:'alice',body:{rooms:[roomId],previousController:guestId}});let listed=await(await api('/api/rooms?controller='+alice.id,{as:'alice-two'})).json();assert.equal(listed.rooms[0].canDelete,true);assert.equal((await api('/api/rooms?controller='+alice.id)).status,403);let shared=await(await api('/api/sessions/'+roomId)).json();assert(Object.values(shared.state.battle.controllers).includes(alice.id));assert.equal((await api('/api/sessions/'+roomId+'/players',{method:'POST',body:{controller:alice.id,username:'Forged'}})).status,403);assert.equal((await api('/api/sessions/'+roomId+'/chat',{method:'POST',body:{sender:alice.id,messageId:crypto.randomUUID(),body:'Forged'}})).status,403);
const uploadedPhoto=await api('/api/account/photo',{method:'PUT',as:'bob',body:png,contentType:'image/png',photoId:hex});
assert.equal(uploadedPhoto.status,200);assert.equal((await uploadedPhoto.json()).user.photo,hex);
assert.equal((await api('/api/account/photo',{method:'PUT',body:png,contentType:'image/png',photoId:hex})).status,401);
assert.equal((await api('/api/account/photo',{method:'PUT',as:'bob',body:png,contentType:'image/png',photoId:'0'.repeat(64)})).status,400);
const photoURL='/api/account/avatars/'+bob.id+'/'+hex;
const publicPhoto=await api(photoURL);
assert.equal(publicPhoto.headers.get('Content-Type'),'image/png');assert.deepEqual(new Uint8Array(await publicPhoto.arrayBuffer()),png);
const roomPath='/api/sessions/'+roomId;
const roster=await(await api(roomPath+'/players',{method:'POST',as:'bob',body:{controller:bob.id,username:'Bob'}})).json();
assert.equal(roster.players.find(player=>player.id===bob.id)?.photo,hex);
for(const [as,sender,body] of [['bob',bob.id,'Unclaimed'],['alice',alice.id,'Claimed']]){
 assert.equal((await api(roomPath+'/chat',{method:'POST',as,body:{sender,messageId:crypto.randomUUID(),body}})).status,204);
}
const timeline=(await(await api(roomPath+'/chat')).json()).messages;
assert.equal(timeline.find(message=>message.body==='Unclaimed')?.photo,hex);
assert.equal(timeline.find(message=>message.body==='Claimed')?.photo,undefined);
assert.equal((await api('/api/account/photo',{method:'DELETE',as:'bob'})).status,200);
assert.equal((await api(photoURL)).status,404);
const stolen=structuredClone(shared.state);stolen.battle.controllers={};assert.equal((await api('/api/sessions/'+roomId,{method:'PUT',as:'bob',body:{revision:shared.revision,state:stolen}})).status,403);assert.equal((await api('/api/sessions/'+roomId,{method:'DELETE',as:'legacy',body:{revision:shared.revision}})).status,403);assert.equal((await api('/api/sessions/'+roomId,{method:'DELETE',as:'bob',body:{revision:shared.revision}})).status,403);assert.equal((await api('/api/sessions/'+roomId,{method:'DELETE',as:'alice-two',body:{revision:shared.revision}})).status,204);
assert.equal((await api('/api/auth/logout',{method:'POST',as:'alice'})).status,200);assert.equal((await api('/api/account/workspace',{as:'alice'})).status,401);assert.equal((await api('/api/account/workspace',{as:'alice-two'})).status,200,'Other devices remain signed in');
console.log('Real RSA-signed Google token verification, nonce binding/replay/CSRF, account isolation, sessions/logout, cross-device libraries/profile/tokens, CAS conflicts, private creator migration and account claim/chat impersonation protection verified.');

await login('alice','google-alice');
const {ypDefaultMap}=await import('../dist/hub-quests.mjs');
const hubMap=ypDefaultMap(), hubState={room:{name:'Persistent tavern',kind:'hub',adventure:'YPHub'},battle:{...newBattle(),actors:trainingActors()}};
const hubCreated=await api('/api/sessions',{method:'POST',as:'alice',body:{controller:alice.id,map:hubMap,state:hubState}});
assert.equal(hubCreated.status,201);
const homeId=(await hubCreated.json()).id;
const reopened=await api('/api/sessions',{method:'POST',as:'alice-two',body:{controller:alice.id,map:hubMap,state:hubState}});
assert.equal(reopened.status,200);
assert.equal((await reopened.json()).id,homeId);
assert.equal((await api('/api/sessions',{method:'POST',as:'alice',body:{controller:alice.id,map:hubMap,state:hubState,testHub:true}})).status,403);
assert.equal((await api('/api/sessions',{method:'POST',as:'alice',body:{controller:alice.id,map:hubMap,state:hubState,freshHub:true}})).status,403);

const desk=await(await api('/api/account/workspace',{as:'alice-two'})).json();
assert.deepEqual(await(await api('/api/character-level-limit?controller='+alice.id,{as:'alice'})).json(),{highestLevel:1,maxLevel:1});
const built={id:'creation-cap-check',name:'New adventurer',level:3,creation:{version:1}};
const rosterWithBuilt={...desk.workspace,characters:[...desk.workspace.characters,built]};
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'alice',body:{revision:desk.revision,workspace:rosterWithBuilt}})).status,400);
built.level=1;
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'alice',body:{revision:desk.revision,workspace:rosterWithBuilt}})).status,200);
console.log('Cross-device tavern reuse, admin-only extra/test taverns, and the server-side character creation cap verified.');

env.BETA_ADMIN_EMAILS=(await (await api('/api/auth/session',{as:'alice'})).json()).user.email;
assert.deepEqual(await(await api('/api/character-level-limit?controller='+alice.id,{as:'alice'})).json(),{highestLevel:1,maxLevel:20,uncapped:true});
const adminDesk=await(await api('/api/account/workspace',{as:'alice'})).json();
const adminBadLevel={...adminDesk.workspace,characters:[...adminDesk.workspace.characters,{id:'admin-over-20',name:'Too high',level:21,creation:{version:1}}]};
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'alice',body:{revision:adminDesk.revision,workspace:adminBadLevel}})).status,400);
const adminHighLevel={...adminDesk.workspace,characters:[...adminDesk.workspace.characters,{id:'admin-level-20',name:'Epic hero',level:20,creation:{version:1}}]};
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'alice',body:{revision:adminDesk.revision,workspace:adminHighLevel}})).status,200);
console.log('Admin character creation level limit bypass (1-20) verified.');
const freshCreated=await api('/api/sessions',{method:'POST',as:'alice',body:{controller:alice.id,map:hubMap,state:{...hubState,room:{...hubState.room,name:'Extra tavern'}},freshHub:true}});
assert.equal(freshCreated.status,201);
const freshId=(await freshCreated.json()).id;
assert.notEqual(freshId,homeId);
assert.equal((await api('/api/sessions',{method:'POST',as:'alice',body:{controller:alice.id,map:hubMap,state:hubState}})).status,200);
assert.equal((await (await api('/api/sessions',{method:'POST',as:'alice',body:{controller:alice.id,map:hubMap,state:hubState}})).json()).id,homeId);
console.log('Admin fresh tavern creation leaves the home tavern reusable.');


const demoSettings='/api/game-settings';
assert.deepEqual(await (await api(demoSettings)).json(),{freeResurrection:true});
assert.equal((await api(demoSettings,{method:'PUT',as:'bob',body:{freeResurrection:false}})).status,403);
const adminProfile=(await (await api('/api/auth/session',{as:'alice'})).json()).user;
env.BETA_ADMIN_EMAILS=adminProfile.email;
assert.equal((await api(demoSettings,{method:'PUT',as:'alice',body:{freeResurrection:false},originHeader:'https://other.test'})).status,403);
assert.equal((await api(demoSettings,{method:'PUT',as:'alice',body:{freeResurrection:"false"}})).status,400);
assert.deepEqual(await (await api(demoSettings,{method:'PUT',as:'alice',body:{freeResurrection:false}})).json(),{freeResurrection:false});
assert.deepEqual(await (await api(demoSettings,{as:'alice-two'})).json(),{freeResurrection:false});
assert.equal((await api(demoSettings,{method:'PUT',as:'bob',body:{freeResurrection:true}})).status,403);
assert.deepEqual(await (await api(demoSettings,{method:'PUT',as:'alice',body:{freeResurrection:true}})).json(),{freeResurrection:true});
console.log('Admin-only demo switch, cross-device persistence and input validation verified.');

const sharedSheets='/api/account/shared-sheets';
const share=(as,characterId)=>api(sharedSheets,{method:'POST',as,body:{characterId}});
assert.equal((await share('bob','hero-a')).status,404,'only records in the active account can be shared');
const invitation=await (await share('alice','hero-a')).json();
const sheetUrl=sharedSheets+'/'+invitation.id;
assert.equal((await api(sheetUrl,{as:'bob'})).status,404,'the link alone does not grant access');
const access=(as,previous,editors)=>api(sheetUrl+'/access',{method:'PUT',as,body:{previous,editors}});
assert.equal((await access('alice',[],[bob.email])).status,200);
assert.deepEqual((await (await api(sharedSheets,{as:'bob'})).json()).sheets.map(entry=>entry.id),[invitation.id]);
const bobSheet=await (await api(sheetUrl,{as:'bob'})).json();
const aliceSheet=await (await api(sheetUrl,{as:'alice'})).json();
assert.equal(bobSheet.character.id,'hero-a');
assert.equal(bobSheet.character.tokenImage,undefined,'invited editors cannot access the owner’s account token asset');
assert.equal(bobSheet.editors,undefined,'invited editors do not get the access list');
assert.equal((await access('bob',[bob.email],[])).status,403);
const edit=(as,before,changes)=>api(sheetUrl,{method:'PUT',as,body:{before,edited:{...before,...changes}}});
const results=await Promise.all([
 edit('alice',aliceSheet.character,{name:'Shared Hero'}),
 edit('bob',bobSheet.character,{items:[...bobSheet.character.items,{name:'Torch',quantity:1}]}),
]);
assert.deepEqual(results.map(result=>result.status),[200,200],'concurrent edits to different fields merge');
const updatedDesk=await (await api('/api/account/workspace',{as:'alice-two'})).json();
const updatedHero=updatedDesk.workspace.characters.find(character=>character.id==='hero-a');
assert.equal(updatedHero.name,'Shared Hero');
assert.equal(updatedHero.tokenImage,hex);
assert.deepEqual(updatedHero.items.map(item=>item.name),['Rope','Torch']);
assert.equal((await (await api('/api/account/workspace',{as:'bob'})).json()).workspace.characters.length,0,'editor does not get a copy');
assert.equal((await edit('bob',bobSheet.character,{name:'Another name'})).status,409,'a stale competing edit cannot overwrite the current field');
assert.equal((await access('alice',[bob.email],[])).status,200);
assert.equal((await edit('bob',bobSheet.character,{hp:10})).status,404);
assert.equal((await access('alice',[],[bob.email])).status,200);
const remaining={...updatedDesk.workspace,characters:updatedDesk.workspace.characters.filter(character=>character.id!=='hero-a')};
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'alice',body:{revision:updatedDesk.revision,workspace:remaining}})).status,200);
assert.equal((await api('/api/account/workspace',{method:'PUT',as:'alice',body:{revision:updatedDesk.revision+1,workspace:updatedDesk.workspace}})).status,200);
assert.equal((await api(sheetUrl,{as:'bob'})).status,404,'reimporting a deleted character does not reactivate its old share');
console.log('Dashboard sharing uses the owner’s saved sheet, merges independent edits, and enforces revoked access.');

db.exec('SAVEPOINT before_sheet_shares; DROP TABLE account_sheet_shares');
try {
  const unavailable=await api(sharedSheets,{as:'alice'});
  assert.equal(unavailable.status,503);
  assert.match((await unavailable.json()).message,/migration 0017/);
  assert.equal((await api('/api/account/workspace',{as:'alice'})).status,200,'the rest of the desk stays available');
} finally {
  db.exec('ROLLBACK TO before_sheet_shares; RELEASE before_sheet_shares');
}

const quotaEnv={...env,CLOSED_BETA:'1',DB:{prepare(){
 throw new Error('D1_ERROR', {cause:new Error("Your account has exceeded D1's free tier daily row read limit.")});
}}};
for(const pathname of ['/api/auth/session',roomPath]){
 const blocked=await sessionRequest(new Request('https://wayfarer.test'+pathname,{headers:{
  Cookie:'__Host-wayfarer-account='+'a'.repeat(64),
 }}),quotaEnv);
 assert.equal(blocked.status,503);
 assert.equal(blocked.headers.get('Retry-After'),'60');
 const outage=await blocked.json();
 assert.equal(outage.code,'database-quota');
 assert.equal(outage.closedBeta,true);
 assert.match(outage.message,/daily limit/);
}
