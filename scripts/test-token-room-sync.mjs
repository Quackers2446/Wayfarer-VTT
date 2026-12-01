import assert from 'node:assert/strict';
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
globalThis.localStorage={getItem:()=>JSON.stringify(ids.map(id=>({id,name:'QA room'})))};
const states=new Map(ids.map((id,index)=>[id,{revision:1,state:{room:{name:'Room '+index},battle:{actors:[{id:'party:hero',side:'party',tokenImage:'old',hp:20}],sheets:{'party:hero':{tokenImage:'old'}}}}}]));
let conflicted=false;const writes=[];
globalThis.fetch=async (url,init={})=>{
 const id=url.split('/').at(-1),snapshot=states.get(id);assert(snapshot);
 if(!init.method) return Response.json(structuredClone(snapshot));
 assert.equal(init.method,'PUT');const body=JSON.parse(init.body);writes.push(id);
 if(!conflicted){conflicted=true;snapshot.revision++;snapshot.state.battle.actors[0].hp=7;return Response.json(snapshot,{status:409});}
 assert.equal(body.revision,snapshot.revision);snapshot.state=body.state;snapshot.revision++;return Response.json({revision:snapshot.revision});
};
const {syncCharacterTokenRooms}=await import('../dist/token-room-sync.mjs');
assert.deepEqual(await syncCharacterTokenRooms('hero',undefined,{exclude:ids[2]}),[]);
assert.equal(states.get(ids[0]).state.battle.actors[0].hp,7,'Concurrent damage must survive token update retries');
assert.equal(states.get(ids[0]).state.battle.actors[0].tokenImage,undefined);
assert.equal(states.get(ids[1]).state.battle.sheets['party:hero'].tokenImage,undefined);
assert.equal(states.get(ids[2]).state.battle.actors[0].tokenImage,'old');assert(!writes.includes(ids[2]));
console.log('Cross-room token removal, sheet syncing, current-room exclusion and revision-conflict preservation verified.');

const {sharedTokenBlob,uploadSessionToken}=await import('../dist/character-token.mjs');
const image=new Blob(['shared token bytes'],{type:'image/png'});
const hash=Buffer.from(await crypto.subtle.digest('SHA-256',await image.arrayBuffer())).toString('hex');
const sourcePath=`/api/sessions/${ids[0]}/tokens/${hash}`;
const targetPath=`/api/sessions/${ids[1]}/tokens/${hash}`;
const accountPath=`/api/account/tokens/${hash}`;
const requests=[];
let roomImage=image,accountImage=null;
globalThis.fetch=async (url,init={})=>{
 requests.push(url);
 if(url===targetPath){
  assert.equal(init.method,'PUT');
  assert.deepEqual(await init.body.arrayBuffer(),await image.arrayBuffer());
  return new Response(null,{status:204});
 }
 assert.ok(url===sourcePath || url===accountPath);
 const blob=url===sourcePath ? roomImage : accountImage;
 return blob ? new Response(blob) : new Response(null,{status:404});
};
const shared=await sharedTokenBlob(ids[0],hash);
assert.deepEqual(await shared.arrayBuffer(),await image.arrayBuffer());
assert.deepEqual(requests,[sourcePath]);
await uploadSessionToken(ids[1],hash,shared);
assert.deepEqual(requests,[sourcePath,targetPath]);
roomImage=new Blob(['different'],{type:'image/png'});
assert.equal(await sharedTokenBlob(ids[0],hash),null);
accountImage=image;
assert.deepEqual(await (await sharedTokenBlob(ids[0],hash)).arrayBuffer(),await image.arrayBuffer());
console.log('Source-room tokens can be copied without a local original, with hash verification and account fallback.');
