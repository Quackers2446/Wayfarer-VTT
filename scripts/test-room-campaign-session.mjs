import {upgradeOpenedRoom,upgradeRoomState} from '../dist/room-upgrades.mjs';
import {starterRule} from '../dist/spell-rule-schema.mjs';
import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {readFile,readdir} from 'node:fs/promises';
import {sessionRequest} from '../worker/session.mjs';import {cragmawHideoutMap,trainingMap,trainingActors} from '../dist/encounters.mjs';import {newBattle} from '../dist/combat.mjs';import {normalizeRoomState,travelRoom,travelExpedition,roomBattle,commitRoomState} from '../dist/room-state.mjs';
import {gridGeometry,savedGridAlignment} from '../dist/map-grid.mjs';
import {isDungeonOpening,undermountainEntryMap} from '../dist/adventure-library/wdmm/dungeon-level.mjs';
const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys=ON');
for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(file=>file.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8'));
}
const DB={prepare(sql){let values=[];return{bind(...args){values=args;return this;},async first(column){const row=sqlite.prepare(sql).get(...values);return column?row?.[column]??null:row??null;},async all(){return{results:sqlite.prepare(sql).all(...values)};},async run(){const result=sqlite.prepare(sql).run(...values);return{meta:{changes:Number(result.changes)}};}};},async batch(statements){return Promise.all(statements.map(s=>s.run()));}};
const origin='https://test.example',controller=crypto.randomUUID();const jar=new Map();
function cookieHeader(){return jar.size?[...jar].map(([k,v])=>k+'='+v).join('; '):'';}
function storeCookies(r){for(const header of r.headers.getSetCookie?.()??[]){const [pair]=header.split(';');const at=pair.indexOf('=');const name=pair.slice(0,at),value=pair.slice(at+1);if(value)jar.set(name,value);else jar.delete(name);}if(!(r.headers.getSetCookie?.()??[]).length){const set=r.headers.get('Set-Cookie');if(!set)return;const [pair]=set.split(';');const at=pair.indexOf('=');const name=pair.slice(0,at),value=pair.slice(at+1);if(value)jar.set(name,value);else jar.delete(name);}}
async function api(path,method='GET',body){const r=await sessionRequest(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...(cookieHeader()?{Cookie:cookieHeader()}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB});storeCookies(r);return r;}
const a={...trainingMap,key:'qa-a',module:'QA',title:'Cave'},b={...trainingMap,key:'qa-b',module:'QA',title:'Castle'};
const initial={room:{name:'Campaign',adventure:'QA',kind:'campaign'},battle:{...newBattle(),actors:trainingActors()},alignment:null};
const created=await api('/api/sessions','POST',{map:a,state:initial});assert.equal(created.status,201);const id=(await created.json()).id,path='/api/sessions/'+id;
await api(path+'/players','POST',{controller,username:'QA player'});
let snapshot=await(await api(path)).json();let state=travelRoom(normalizeRoomState(snapshot.state,a),b),active=roomBattle(state);active.actors[0].hp=8;active.actors[0].xp=75;active.actors[0].items=[{name:'Treasure',quantity:1}];state=commitRoomState(state,b,active);
assert.equal((await api(path,'PUT',{revision:snapshot.revision,state})).status,200);let current=await(await api(path)).json();assert.equal(current.map.key,b.key);assert.equal(current.state.battle.actors[0].hp,8);
const list=await(await api('/api/rooms?controller='+controller)).json();assert.equal(list.rooms[0].mapKey,b.key);assert.equal(list.rooms[0].name,'Campaign');
const stale=await api(path,'PUT',{revision:snapshot.revision,state:snapshot.state});assert.equal(stale.status,409);assert.equal((await stale.json()).state.currentMap.key,b.key);
state=travelRoom(current.state,a);assert.equal(state.battle.actors[0].xp,75);assert.equal(state.battle.actors[0].items[0].name,'Treasure');assert.equal((await api(path,'PUT',{revision:current.revision,state})).status,200);
current=await(await api(path)).json();const invalid=structuredClone(current.state);invalid.currentMap.module='Other';assert.equal((await api(path,'PUT',{revision:current.revision,state:invalid})).status,400);
const expeditionMap={...trainingMap,key:'qa-expedition',module:'LMoP',title:'Hideout'};
const stranded=structuredClone(current.state);stranded.currentMap={...expeditionMap};stranded.room={...stranded.room,adventure:'QA'};
assert.equal((await api(path,'PUT',{revision:current.revision,state:stranded})).status,400,'Cross-module writes still need room.adventure rebound');
state=travelExpedition(current.state,expeditionMap);
assert.equal(state.room.adventure,'LMoP');
assert.equal((await api(path,'PUT',{revision:current.revision,state})).status,200,'Hub expeditions may leave the room module');
current=await(await api(path)).json();
assert.equal(current.map.module,'LMoP');
assert.equal(current.state.room.adventure,'LMoP');
assert.equal(current.map.key,expeditionMap.key);
const legacyWrite=await api(path,'PUT',{revision:current.revision,state:initial});assert.equal(legacyWrite.status,409,'An old client cannot erase a migrated room save');
const nested=structuredClone(current.state);nested.world.maps[a.key].battle={actors:[]};assert.equal((await api(path,'PUT',{revision:current.revision,state:nested})).status,400);
const invalidRules=structuredClone(current.state);invalidRules.battle.spellRules={'phb|bad':{name:'Bad',reference:'phb|bad',effects:[]}};assert.equal((await api(path,'PUT',{revision:current.revision,state:invalidRules})).status,400);
const splitParty=structuredClone(current.state);splitParty.world.maps[a.key].environment={actors:[]};assert.equal((await api(path,'PUT',{revision:current.revision,state:splitParty})).status,400);
// Simulate a player action landing between the opening read and the first upgrade write.
const oldSnapshot=current;
const changed=structuredClone(current.state),hero=changed.battle.actors.find(a=>a.side==='party');
hero.hp=5;
hero.attacks.push({name:"Hestia's Fury"});
hero.slots[4]={current:1,maximum:null};
const fireball=starterRule({name:'Fireball',source:'PHB',edition:'2014',level:3});
fireball.radius=15;
changed.battle.spellRules={[fireball.reference]:fireball};
assert.equal((await api(path,'PUT',{revision:current.revision,state:changed})).status,200);
let upgradeWrites=0;
const upgraded=await upgradeOpenedRoom(oldSnapshot,async(revision,state)=>{
 upgradeWrites++;
 return (await api(path,'PUT',{revision,state})).json();
});
assert.equal(upgradeWrites,2,'A conflicting save is read and upgraded at its new revision');
assert.equal(upgraded.state.battle.actors.find(a=>a.id===hero.id).hp,5);
assert.equal(upgraded.state.battle.actors.find(a=>a.id===hero.id).resources['spell:hestias fury:wall of fire'].current,1);
assert.deepEqual(upgraded.state.battle.spellRules,changed.battle.spellRules);
assert.deepEqual(upgraded.state.world,changed.world);
assert.equal(upgradeRoomState(upgraded.state,a),upgraded.state,'Reopening a current room needs no write');
current=await(await api(path)).json();
assert.equal(current.revision,upgraded.revision);
assert.equal(current.state.roomDataVersion,upgraded.state.roomDataVersion);
// The Cragmaw fog default records `fogDefaultApplied` on the scene. The worker's
// scene whitelist must accept it or the whole save is rejected.
const fogScene=structuredClone(current.state);
fogScene.battle.fogDefaultApplied=true;
fogScene.world.maps[a.key].environment={...(fogScene.world.maps[a.key].environment??{}),fogDefaultApplied:true};
assert.equal((await api(path,'PUT',{revision:current.revision,state:fogScene})).status,200,'scene fog-default flags are accepted by the room validator');
current=await(await api(path)).json();
assert.equal(current.state.world.maps[a.key].environment.fogDefaultApplied,true,'the fog-default decision persists with the scene');
assert.equal((await api(path,'DELETE',{revision:current.revision})).status,204);
console.log('Room API persists one campaign across maps; reload and room cards use the active map; stale-map writes, cross-adventure maps and nested per-map battles are rejected; hub expeditions can rebind the room module; creator cleanup verified.');

const hubMap = {...trainingMap, key:'qa-hub', module:'YPHub'};
const expeditionId = crypto.randomUUID();
const companionController = crypto.randomUUID();
const adventurers = trainingActors().filter(actor => actor.side === 'party').slice(0,2);
adventurers.push({...structuredClone(adventurers[0]), id:'party:bravo', name:'Bravo'});
adventurers[0].partyId = 'party-1';
adventurers[1].partyId = 'party-2';
const reservations = {'party-1':{id:expeditionId,mode:'separate',partyIds:['party-1']}};
const hub = await api('/api/sessions','POST',{
 map:hubMap, state:{room:{name:'Tavern',adventure:'YPHub',kind:'hub'}, battle:{
  ...newBattle(), actors:adventurers,
  controllers:{[adventurers[0].id]:controller,[adventurers[1].id]:companionController},
  story:{hubExpeditions:reservations},
 }},
});
assert.equal(hub.status,201,await hub.clone().text());
const hubId = (await hub.json()).id;
assert.equal((await api('/api/sessions/'+hubId+'/players','POST',{controller,username:'Party A'})).status,200);
assert.equal((await api('/api/sessions/'+hubId+'/players','POST',{controller:companionController,username:'Party B'})).status,200);
const departure = {map:expeditionMap,expeditionId,controller,state:{
 room:{name:'Party A expedition',adventure:'LMoP',kind:'campaign',hubSession:hubId,expeditionPartyIds:['party-1']},
 battle:{...newBattle(),actors:[adventurers[0]],controllers:{[adventurers[0].id]:controller}},
}};
assert.equal((await api('/api/sessions','POST',{...departure,controller:companionController})).status,403);
const otherRoster = {...departure,state:{...departure.state,battle:{...departure.state.battle,actors:adventurers}}};
assert.equal((await api('/api/sessions','POST',otherRoster)).status,409);
const simultaneous = await Promise.all([api('/api/sessions','POST',departure),api('/api/sessions','POST',departure)]);
assert.deepEqual(simultaneous.map(response=>response.status).sort(),[200,201]);
for (const response of simultaneous) assert.equal((await response.json()).id,expeditionId);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM game_sessions WHERE id=?').get(expeditionId).count,1);
console.log('Two concurrent departure requests resolve to one saved room. Other parties and mismatched rosters cannot launch it.');

// Legacy Cragmaw saves mark migrated coordinates with alignedGrid: true. The
// saved map still owns the actual alignment after reopening from the tavern.
const expeditionPath = '/api/sessions/'+expeditionId;
const beforeHideout = await (await api(expeditionPath)).json();
const hideout = travelRoom(beforeHideout.state,cragmawHideoutMap);
const hideoutBattle = roomBattle(hideout);
hideoutBattle.alignedGrid = true;
const customAlignment = {...cragmawHideoutMap.printedGrid,x:cragmawHideoutMap.printedGrid.x+4};
const customMap = {...cragmawHideoutMap,...gridGeometry(cragmawHideoutMap,customAlignment)};
const oldSave = commitRoomState(hideout,customMap,hideoutBattle,customAlignment);
assert.equal((await api(expeditionPath,'PUT',{revision:beforeHideout.revision,state:oldSave})).status,200);
const reopened = await (await api(expeditionPath)).json();
const moving = roomBattle(reopened.state);
const mover = moving.actors.find(actor=>actor.id===adventurers[0].id);
mover.x++;
const alignment = savedGridAlignment(reopened.map,moving);
assert.deepEqual(alignment,customAlignment);
const moved = commitRoomState(reopened.state,reopened.map,moving,alignment);
assert.equal((await api(expeditionPath,'PUT',{revision:reopened.revision,state:moved})).status,200);
const afterMove = await (await api(expeditionPath)).json();
assert.equal(afterMove.state.battle.actors.find(actor=>actor.id===mover.id).x,mover.x);
assert.deepEqual(afterMove.state.alignment,customAlignment);
assert.equal(afterMove.state.battle.alignedGrid,true);
console.log('Reopened Cragmaw expeditions with legacy migrated coordinates can save movement and retain their custom grid.');

const linkPath='/api/sessions/'+hubId;
const tavern=await (await api(linkPath)).json();
const delveId=crypto.randomUUID();
tavern.state.battle.story.hubExpeditions['WDMM:party-1']={id:delveId,mode:'separate',partyIds:['party-1'],
  fare:{actorId:adventurers[0].id,copper:100}};
assert.equal((await api(linkPath,'PUT',{revision:tavern.revision,state:tavern.state})).status,200);
const delve={
  ...departure,map:undermountainEntryMap,expeditionId:delveId,
  state:{...departure.state,room:{...departure.state.room,adventure:'WDMM'}},
};
assert.equal((await api('/api/sessions','POST',{...delve,controller:companionController})).status,403);
assert.equal((await api('/api/sessions','POST',{...delve,expeditionId})).status,409,'A Trail reservation cannot open a delving room');
const openedDelve=await api('/api/sessions','POST',delve);
assert.equal(openedDelve.status,201,await openedDelve.clone().text());
assert.equal((await openedDelve.json()).id,delveId);
assert.equal((await api('/api/sessions','POST',delve)).status,200,'Retries reuse the saved delve');
const plansAfterDelve=(await (await api(linkPath)).json()).state.battle.story.hubExpeditions;
assert.equal(plansAfterDelve['party-1'].id,expeditionId);
assert.ok(plansAfterDelve['WDMM:party-1'].openedAt);
const delvePath='/api/sessions/'+delveId;
const beforeOpening=await (await api(delvePath)).json();
assert.equal(beforeOpening.map.key,undermountainEntryMap.key);
const openedFloor=await upgradeOpenedRoom(beforeOpening,async (revision,state)=>{
  const response=await api(delvePath,'PUT',{revision,state,controller});
  assert.equal(response.status,200,await response.clone().text());
  return response.json();
});
assert.equal(openedFloor.revision,beforeOpening.revision+1);
assert.ok(isDungeonOpening(openedFloor.map));
const savedFloor=await (await api(delvePath)).json();
assert.equal(savedFloor.state.room.hubSession,hubId);
assert.equal(savedFloor.state.battle.actors.filter(actor=>actor.wdmmSentry).length,2);
assert.equal(savedFloor.state.battle.controllers[adventurers[0].id],controller);
console.log('The Worker opens and announces a separate Undermountain room without replacing the party’s Trail expedition.');
