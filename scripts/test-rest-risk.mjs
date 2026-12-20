import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {takeDungeonRest,loadRestEncounters,restPolicy,restTiming} from '../dist/dungeon-rests.mjs';
import {interruptedCamp,sceneRestStatus,toggleBarricade} from '../dist/rest-manager.mjs';

const source = JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
const hourly = {id:'hourly',caption:'Dungeon wandering monsters',faces:20,intervalHours:1,authoredInterval:false,chance:{faces:6,min:1,max:1,authored:false},rows:[{min:1,max:20,text:'A goblin patrol',creatures:[{name:'Goblin',source:'MM',count:'1'}]}]};
const data = {...source,maps:{...source.maps,'qa|camp':{policies:['hourly'],selection:'hourly'}},policies:{...source.policies,hourly}};
globalThis.fetch = async () => new Response(JSON.stringify(data));
await loadRestEncounters();

const door = {id:'north',label:'North door',state:'closed',x1:5,y1:6,x2:6,y2:6};
function campMap(extra = {}) {
  return {module:'QA',id:'camp',key:'qa:camp',width:500,height:500,size:50,offsetX:0,offsetY:0,cols:10,rows:10,regions:[],
    wallData:{walls:[{x1:0,y1:0,x2:1,y2:0}],doors:[door]},restPolicy:'securedRequired',...extra};
}
function party() {
  const hero = makeActor({id:'hero',name:'Hero',side:'party',x:5,y:5,hp:10,maxHp:40,skillBonuses:{perception:5},items:[{name:'Rations (1 day)',quantity:2}]});
  const battle = newBattle();
  battle.actors = [hero];
  return {battle,hero};
}

{
  const {battle,hero} = party();
  const map = campMap();
  assert.equal(sceneRestStatus(battle,map,hero).safe, false);
  battle.actors.push(makeActor({id:'goblin',name:'Goblin',side:'hostile',x:1,y:1,hp:0,maxHp:7,dead:true}));
  assert.equal(sceneRestStatus(battle,map,hero).policy, 'securedRequired');
  assert.equal(sceneRestStatus(battle,map,hero).safe, false, 'clearing the room does not make an unsecured camp safe');
  const before = JSON.stringify(battle);
  await assert.rejects(takeDungeonRest(battle,map,false,{leaderId:hero.id,confirmed:false,random:()=>0}), /Confirm the unsecured/);
  assert.equal(JSON.stringify(battle), before);
  toggleBarricade(battle,map,hero,'north');
  assert.equal(sceneRestStatus(battle,map,hero).safe, true);
  const rested = await takeDungeonRest(battle,map,false,{leaderId:hero.id,random:()=>0});
  assert.equal(rested.completed, true);
  assert.equal(rested.checks, 0);
  assert.equal(battle.actors[0].hp, 10, 'a short rest heals only through hit dice');
  assert.ok(battle.actors[0].hitDiceReady);
}

{
  const {battle,hero} = party();
  const spotted = {module:'QA',id:'den',key:'qa:den',width:500,height:500,size:50,offsetX:0,offsetY:0,cols:10,rows:10,restPolicy:'securedRequired',restSpots:['den'],
    regions:[{id:'den',points:[[0,0],[500,0],[500,500],[0,500]]}]};
  assert.equal(sceneRestStatus(battle,spotted,hero).safe, true);
  assert.match(sceneRestStatus(battle,spotted,hero).reason, /safe resting spot/);
}

{
  const {battle,hero} = party();
  const forbidden = campMap({restPolicy:'forbidden',id:'sealed',key:'qa:sealed'});
  assert.match(sceneRestStatus(battle,forbidden,hero).blocked, /forbidden/);
  await assert.rejects(takeDungeonRest(battle,forbidden,false,{leaderId:hero.id}), /forbidden/);
  await assert.rejects(takeDungeonRest(battle,forbidden,true,{leaderId:hero.id}), /forbidden/);
  assert.equal(battle.actors[0].hp, 10);
}

{
  const {battle,hero} = party();
  const safe = campMap({module:'YPHub',id:'first',key:'yp',restPolicy:undefined});
  delete safe.restPolicy;
  const result = await takeDungeonRest(battle,safe,false,{leaderId:hero.id,random:()=>{throw Error('safe camps do not roll');}});
  assert.equal(result.completed, true);
  assert.equal(result.checks, 0);
}

{
  const {battle,hero} = party();
  const map = campMap();
  const interrupted = await takeDungeonRest(battle,map,false,{leaderId:hero.id,confirmed:true,watchId:hero.id,spendRation:true,random:()=>0});
  assert.equal(interrupted.completed, false);
  assert.equal(battle.actors.find(actor => actor.id === 'hero').hp, 10);
  assert.equal(battle.actors.find(actor => actor.id === 'hero').items[0].quantity, 1);
  assert.equal(typeof interrupted.watchSpotted, 'boolean');
  assert.ok(battle.rest.camps[map.key+':party-1']);
  battle.actors = battle.actors.filter(actor => actor.side === 'party');
  battle.round = 0;
  const resumed = await takeDungeonRest(battle,map,false,{leaderId:hero.id,confirmed:true,random:()=>.99});
  assert.equal(resumed.completed, true);
  assert.ok(battle.actors.find(actor => actor.id === 'hero').hitDiceReady, 'a resumed rest still applies the recovery that the interruption withheld');
}

{
  const {battle,hero}=party();
  const hideout={...campMap({module:'LMoP',id:'1ab',key:'adventure/LMoP/Cragmaw Hideout.webp'}),wallData:{manual:true,walls:[],doors:[]}};
  delete hideout.restPolicy;
  assert.equal(restPolicy(hideout,battle).id,'wayfarer-cragmaw-patrol');
  const caveMouth={...hideout,regions:[{id:'01b',points:[[0,0],[500,0],[500,500],[0,500]]}]};
  assert.equal(sceneRestStatus(battle,caveMouth,hero).safe,true,'the authored cave mouth needs no patrol check');
  const patrol=await takeDungeonRest(battle,hideout,true,{leaderId:hero.id,confirmed:true,watchId:hero.id,random:()=>0});
  assert.equal(patrol.completed,false);
  assert.equal(patrol.spawned.length,2);
  assert.equal(battle.actors[0].campRecovery,undefined);
  assert.equal(battle.rest.camps[hideout.key+':party-1'].progress,3600);
  assert.equal(battle.actors[0].hp,10);
  battle.actors=battle.actors.filter(actor=>actor.side==='party');
  battle.round=0;
  const scout=battle.actors[0];
  assert.equal(interruptedCamp(battle,hideout,scout).remaining,7*3600);
  assert.equal(restTiming(battle,hideout,scout,true).checks,7);
  assert.equal(restTiming(battle,hideout,{...scout,x:scout.x+1},true).checks,8,'Resting in another square starts a new rest');
  const resumed=await takeDungeonRest(battle,hideout,true,{leaderId:scout.id,confirmed:true,random:()=>.99});
  assert.equal(resumed.completed,true);
  assert.equal(resumed.elapsed,7*3600);
  assert.equal(battle.actors[0].hp,40);
  assert.equal(interruptedCamp(battle,hideout,battle.actors[0]),null);
}
console.log('Safe, secured, and forbidden rests, barricades, watch checks, and interrupted camps verified.');
