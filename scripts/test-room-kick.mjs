import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile, readdir} from 'node:fs/promises';
import {sessionRequest} from '../worker/session.mjs';
import {newBattle} from '../dist/combat.mjs';
import {trainingMap, trainingActors} from '../dist/encounters.mjs';
import {partyMembers} from '../dist/parties.mjs';
import {mergeSheetChanges} from '../dist/shared-character-sheet.mjs';
import {syncRewardSheets} from '../dist/world-interactions.mjs';
import {gameplayTime,setGameplayPaused} from '../dist/game-pause.mjs';

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');
for (const file of (await readdir(new URL('../drizzle/', import.meta.url))).filter((name) => name.endsWith('.sql')).sort()) {
  db.exec(await readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8'));
}
const DB = {
  prepare(sql) {
    let args = [];
    return {
      bind(...values) {args = values.map((value) => value instanceof ArrayBuffer ? new Uint8Array(value) : value); return this;},
      async first(key) {const row = db.prepare(sql).get(...args); return key ? row?.[key] ?? null : row ?? null;},
      async all() {return {results: db.prepare(sql).all(...args)};},
      async run() {return {meta: {changes: Number(db.prepare(sql).run(...args).changes)}};}
    };
  },
  async batch(items) {
    db.exec('BEGIN');
    try {
      const result = [];
      for (const item of items) result.push(await item.run());
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  },
};
const env = {DB}, origin = 'https://wayfarer.test';
const jars = new Map();

async function api(as, path, {method = 'GET', body} = {}) {
  const jar = jars.get(as) ?? new Map();
  jars.set(as, jar);
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const response = await sessionRequest(new Request(origin + path, {
    method,
    headers: {
      Origin: origin,
      ...(cookie ? {Cookie: cookie} : {}),
      ...(body ? {'Content-Type': 'application/json'} : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }), env);
  for (const header of response.headers.getSetCookie?.() ?? []) {
    const [pair] = header.split(';');
    const at = pair.indexOf('=');
    const name = pair.slice(0, at), value = pair.slice(at + 1);
    if (value) jar.set(name, value);
    else jar.delete(name);
  }
  const single = response.headers.get('Set-Cookie');
  if (single && !response.headers.getSetCookie) {
    const [pair] = single.split(';');
    const at = pair.indexOf('=');
    jar.set(pair.slice(0, at), pair.slice(at + 1));
  }
  return response;
}

const host = crypto.randomUUID(), guest = crypto.randomUUID(), friend = crypto.randomUUID();
const actors = trainingActors();
const mk = (id, name, extra = {}) => ({...structuredClone(actors[0]), id, name, ...extra});
const hero = mk('pc-host', 'Host Hero'), a = mk('pc-guest', 'Guest Pal'), b = mk('pc-friend', 'Friend One'),
  pet = mk('pet-guest', 'Guest Wolf', {summoner: 'pc-guest'});
Object.assign(hero,{items:[{name:'Torch'}],currency:{gp:5},xp:12});
const state = {room: {name: 'Kick QA'}, battle: {...newBattle(), actors: [hero, a, b, pet, actors[1]],
  sheets:{[hero.id]:{id:'host-sheet',items:[]}},
  controllers: {'pc-host': host, 'pc-guest': guest, 'pc-friend': friend}}};
const created = await (await api('host', '/api/sessions', {method: 'POST', body: {controller: host, map: trainingMap, state}})).json();
const room = '/api/sessions/' + created.id;
const join = async (as, controller, username) => (await api(as, room + '/players', {method: 'POST', body: {controller, username}}));
const hostJoin = await (await join('host', host, 'Host')).json();
await join('guest', guest, 'Guest'); await join('friend', friend, 'Friend');
assert.equal(hostJoin.canKick, true, 'the creator may remove players');
assert.equal((await (await join('guest', guest)).json()).canKick, false, 'guests may not');

const kick = (as, body) => api(as, room + '/kick', {method: 'POST', body});
assert.equal((await kick('guest', {controller: guest, target: friend})).status, 403, 'a guest cannot remove anyone');
assert.equal((await kick('host', {controller: host, target: host})).status, 400, 'the host cannot remove themself');
assert.equal((await kick('host', {controller: host, actorId: 'nobody'})).status, 404);

const saved = async () => JSON.parse(db.prepare('SELECT state FROM game_sessions WHERE id=?').get(created.id).state);
const write=async (as,controller,edit)=>{
  const {state,revision}=await (await api(as,room)).json();
  edit(state.battle);
  return api(as,room,{method:'PUT',body:{state,revision,controller}});
};

{
  const time={turnClock:{deadlines:{hero:9000}},playerInspiration:{deadline:3000}};
  assert.equal(setGameplayPaused(time,true,2000),true);
  assert.equal(gameplayTime(time,6000),2000);
  assert.equal(setGameplayPaused(time,false,7000),true);
  assert.equal(gameplayTime(time,7000),2000);
  assert.equal(time.turnClock.deadlines.hero,14000);
  assert.equal(time.playerInspiration.deadline,8000);
  const pause=(as,controller,paused)=>api(as,room+'/pause',{method:'POST',body:{controller,paused}});
  assert.equal((await pause('guest',guest,true)).status,403);
  assert.equal((await write('guest',guest,battle=>{battle.pausedAt=Date.now();})).status,400);
  const paused=await (await pause('host',host,true)).json();
  assert.ok(paused.state.battle.pausedAt);
  assert.equal((await write('guest',guest,battle=>{battle.actors[0].x++;})).status,423);
  assert.equal((await pause('guest',guest,false)).status,403);
  const resumed=await (await pause('host',host,false)).json();
  assert.equal(resumed.state.battle.pausedAt,undefined);
  assert.ok(resumed.revision>paused.revision);
}

// Anyone seated in the room may edit any sheet, and the one who brought it stays its owner.
const imported=mk('party:sheet-guest','Guest Sheet');
const addToParty=await write('guest',guest,battle=>{
  battle.actors.push(imported);
  battle.sheets[imported.id]={id:'sheet-guest',items:[]};
  syncRewardSheets(battle);
});
assert.equal(addToParty.status,200,await addToParty.text());
assert.equal((await saved()).battle.sheetOwners[imported.id],guest);
assert.equal((await saved()).battle.sheetOwners[hero.id],host);
assert.deepEqual((await saved()).battle.sheets[hero.id],{id:'host-sheet',items:hero.items,currency:hero.currency,xp:hero.xp});
assert.equal((await write('guest',guest,battle=>{
  const other=battle.actors.find(actor=>actor.id===hero.id);
  other.currency.gp+=5;
  syncRewardSheets(battle);
  battle.sheets[hero.id].level=5;
})).status,200,'another player can edit a character’s build');
assert.equal((await saved()).battle.sheetOwners[hero.id],host,'editing does not take ownership');
assert.equal((await write('guest',guest,battle=>{battle.controllers[imported.id]=guest;})).status,200);
assert.equal((await write('guest',guest,battle=>{delete battle.controllers[imported.id];})).status,200);
assert.equal((await write('host',host,battle=>{battle.controllers[imported.id]=host;})).status,200);
assert.equal((await write('host',host,battle=>{battle.sheets[imported.id].items.push({name:'Host’s gift'});})).status,200);
assert.equal((await write('host',host,battle=>{
  battle.sheetOwners[imported.id]=host;
  battle.sheets[imported.id].items.pop();
})).status,200);
assert.equal((await saved()).battle.sheetOwners[imported.id],guest,'a save cannot reassign the owner');
assert.equal((await write('guest',guest,battle=>{
  battle.sheets[imported.id].items.push({name:'Field journal'});
})).status,200);
assert.deepEqual((await saved()).battle.sheets[imported.id].items,[{name:'Field journal'}]);

const setEditors=(as,seat,editors)=>write(as,seat,battle=>{battle.sheetEditors={[imported.id]:editors};});
assert.equal((await setEditors('host',host,[host])).status,403,'controlling the character does not let you assign editors');
assert.equal((await setEditors('guest',guest,[crypto.randomUUID()])).status,400,'invitees must have joined the room');
assert.equal((await setEditors('guest',guest,[host])).status,200,'the owner can invite an editor after releasing control');
assert.equal((await write('host',host,battle=>{
  battle.sheets[imported.id].items.push({name:'Editor’s notes'});
})).status,200);
assert.equal((await saved()).battle.sheetOwners[imported.id],guest,'editing keeps the original owner');
assert.equal((await setEditors('host',host,[friend])).status,403,'an editor cannot pass on access');
assert.equal((await setEditors('guest',guest,[])).status,200);
assert.equal((await write('host',host,battle=>{
  battle.sheets[imported.id].items=[];
})).status,200,'no invitation is needed');
assert.equal((await saved()).battle.sheets[imported.id].items.length,0);

const base={name:'Guest Sheet',sheetEdits:{scores:{str:12,wis:12}},items:[{name:'Field journal',quantity:1}]};
const ownerEdit=structuredClone(base),editorEdit=structuredClone(base);
ownerEdit.sheetEdits.scores.str=13;
ownerEdit.items.push({name:'Rations'});
editorEdit.sheetEdits.scores.wis=14;
editorEdit.items.push({name:'Torch'});
const merged=mergeSheetChanges(base,editorEdit,ownerEdit);
assert.deepEqual(merged.sheetEdits.scores,{str:13,wis:14});
assert.deepEqual(merged.items.map(item=>item.name),['Field journal','Rations','Torch']);
assert.throws(()=>mergeSheetChanges(base,{...base,name:'Different name'},{...base,name:'New name'}),/Another edit changed/);
assert.throws(()=>mergeSheetChanges(base,{...base,items:[]},{...base,items:[{name:'Field journal',quantity:2}]}),/same inventory item/);
assert.throws(()=>mergeSheetChanges(base,{...base,items:[{sheetRowId:'field journal',name:'Ink notes'}]},
  {...base,items:[{sheetRowId:'field journal',name:'Travel notes'}]}),/same inventory item/);

// The older sample characters predate ownership and retain their saved claims as the fallback.
const legacy=await saved();
delete legacy.battle.sheetOwners['pc-friend'];
delete legacy.battle.sheetOwners['pc-guest'];
db.prepare('UPDATE game_sessions SET state=? WHERE id=?').run(JSON.stringify(legacy),created.id);

// One character out of the party; the player stays.
const one = await kick('host', {controller: host, actorId: 'pc-friend'});
assert.equal(one.status, 200);
assert.deepEqual((await one.json()).removed, ['Friend One']);
let now = await saved();
assert.ok(!now.battle.actors.some(actor => actor.id === 'pc-friend'), 'the character is gone from the party');
assert.ok(!now.battle.controllers['pc-friend'], 'and no longer claimed');
assert.equal((await join('friend', friend)).status, 200, 'but the player is still in the room');

// Removing a player clears the active seat and characters. An intentional join gets a new seat.
const out = await kick('host', {controller: host, target: guest});
assert.equal(out.status, 200);
assert.deepEqual((await out.json()).removed, ['Guest Pal','Guest Sheet']);
now = await saved();
assert.deepEqual(now.battle.actors.map(actor => actor.id).sort(), [actors[1].id, 'pc-host'].sort(), 'the guest, their companion and claim are gone');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM session_players WHERE session_id=? AND controller=?').get(created.id, guest).n, 0);
const heartbeat = await join('guest', guest);
assert.equal(heartbeat.status, 403);
assert.equal((await heartbeat.json()).code, 'removed', 'a background heartbeat cannot rejoin');
assert.equal((await write('guest',guest,()=>{})).status,403,'a removed seat cannot keep saving room state');
const back = await join('guest', guest, 'Guest');
assert.equal(back.status, 200, 'an intentional join is permitted');
assert.ok(!(await saved()).battle.actors.some(actor=>actor.id==='pc-guest'),'rejoining does not repopulate the party');
const other = await api('guest', room + '/kick', {method: 'POST', body: {controller: guest, target: friend}});
assert.equal(other.status, 403);
assert.equal((await kick('host',{controller:host,actorId:'pc-host'})).status,200,'the host can remove their own character from the party');
assert.ok(!(await saved()).battle.actors.some(actor=>actor.id==='pc-host'));

assert.equal((await write('host',host,battle=>{
  battle.actors.push(mk('pc-host','Host Hero'),mk('pc-next','Next Hero'));
  battle.controllers['pc-host']=host;
  battle.order=['pc-host','pc-next'];
  battle.round=1;
  battle.turn=0;
  battle.movement={actor:'pc-next',foe:'pc-host',path:[],index:0};
})).status,200);
assert.equal((await kick('host',{controller:host,actorId:'pc-host'})).status,200);
now=await saved();
assert.deepEqual(partyMembers(now.battle,'party-1').map(actor=>actor.id),['pc-next']);
assert.equal(now.battle.movement,null,'a removed character cannot hold combat on an opportunity attack');
assert.equal(now.battle.actors.find(actor=>actor.id==='pc-host').dismissed,true);
assert.equal(now.battle.order[now.battle.turn],'pc-host','the end-turn engine can skip the dismissed initiative slot');

// The tavern host can moderate a live delve that was opened by a different player.
const delveId=crypto.randomUUID(),hubMap={...trainingMap,key:'qa-tavern',module:'YPHub'},
  delveMap={...trainingMap,key:'delve-'+delveId,module:'Delve'};
const lead=mk('delve-lead','Delve Lead'), traveler=mk('delve-traveler','Delve Traveler');
const seats={[lead.id]:guest,[traveler.id]:friend};
const madeHub=await api('host','/api/sessions',{method:'POST',body:{controller:host,map:hubMap,
  state:{room:{name:'Delve Tavern',kind:'hub',adventure:'YPHub'},battle:{...newBattle(),actors:[lead,traveler],
    controllers:seats,story:{hubExpeditions:{'Delve:party-1':{id:delveId,partyIds:['party-1'],staying:[]}}}}}}});
assert.equal(madeHub.status,201);
const hubId=(await madeHub.json()).id;
const hubRow=db.prepare('SELECT state FROM game_sessions WHERE id=?').get(hubId);
const hubSnapshot=JSON.parse(hubRow.state);
hubSnapshot.battle.sheetOwners=seats;
db.prepare('UPDATE game_sessions SET state=? WHERE id=?').run(JSON.stringify(hubSnapshot),hubId);
const joinRoom=(as,id,controller)=>api(as,'/api/sessions/'+id+'/players',{method:'POST',body:{controller,username:as}});
assert.equal((await joinRoom('guest',hubId,guest)).status,200);
const opened=await api('guest','/api/sessions',{method:'POST',body:{controller:guest,map:delveMap,expeditionId:delveId,
  state:{currentMap:delveMap,room:{name:'Delve QA',kind:'campaign',adventure:'Delve',hubSession:hubId,expeditionPartyIds:['party-1']},battle:{
    ...newBattle(),actors:[lead,traveler],controllers:seats,story:{delveRun:{id:delveId,start:{}}},
    round:1,order:[traveler.id,lead.id],turn:0,movement:{actor:lead.id,foe:traveler.id,path:[],index:0},
    lootRolls:[{id:'only-traveler',claimants:[traveler.id]}],
  }}}});
assert.equal(opened.status,201,await opened.clone().text());
assert.equal((await (await joinRoom('host',delveId,host)).json()).canKick,true);
assert.equal((await (await joinRoom('guest',delveId,guest)).json()).canKick,true);
assert.equal((await (await joinRoom('friend',delveId,friend)).json()).canKick,false);
const delvePath='/api/sessions/'+delveId;
const kickInDelve=(as,controller,who)=>api(as,delvePath+'/kick',{method:'POST',body:{controller,...who}});
assert.equal((await kickInDelve('friend',friend,{actorId:lead.id})).status,403);
assert.equal((await kickInDelve('host',host,{actorId:traveler.id})).status,200);
const savedDelve=await (await api('host',delvePath)).json();
assert.deepEqual(partyMembers(savedDelve.state.battle,'party-1').map(actor=>actor.id),[lead.id]);
assert.equal(savedDelve.state.battle.movement,null);
assert.deepEqual(savedDelve.state.battle.lootRolls,[]);
assert.deepEqual(savedDelve.state.battle.story.delveRun.removedCharacters,[traveler.id]);
const evicted=savedDelve.state.battle.actors.find(actor=>actor.id===traveler.id);
Object.assign(evicted,traveler,{removedByHost:false,dismissed:false});
assert.equal((await api('host',delvePath,{method:'PUT',body:{controller:host,revision:savedDelve.revision,state:savedDelve.state}})).status,403);
assert.equal((await kickInDelve('host',host,{target:guest})).status,200);
assert.equal((await (await api('guest',delvePath+'/players',{method:'POST',body:{controller:guest}})).json()).code,'removed');
assert.equal((await (await api('guest',delvePath+'/delve-join',{method:'POST',body:{controller:guest}})).json()).code,'removed');
assert.equal((await api('guest',delvePath+'/players',{method:'POST',body:{controller:guest,join:true}})).status,200,
  'a signed-in player can intentionally reopen the room link');
const savedHub=await (await api('host','/api/sessions/'+hubId)).json();
assert.deepEqual(savedHub.state.battle.actors.filter(actor=>!actor.dead).map(actor=>actor.id),[lead.id,traveler.id]);

console.log('Hosts can remove characters and player seats, and players can intentionally rejoin.');
