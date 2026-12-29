// The Count's country east of Bellwater: getting there, what is met there, and the delves entered where they are.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle,occupies} from '../dist/combat.mjs';
import {clientFloorBattle,commitRoomState,roomBattle,travelExpedition} from '../dist/room-state.mjs';
import {delveHome,ensureYpFloorScenery,expeditionStateForParties,runHubAction,seedYpHubScene,tavernDoors} from '../dist/hub-quests.mjs';
import {VALE,valeMap,EAST_ARRIVAL,EAST_EXIT,walkable,valeReach} from '../dist/wilds-map.mjs';
import {MARCH,MARCH_ARRIVAL,MARCH_CAMPS,MARCH_CHESTS,MARCH_EXIT,MARCH_FOLK,MARCH_POSTS,MARCH_SITES,marchMap,marchReach,marchTerrain,marchWalkable} from '../dist/march-map.mjs';
import {ALL_POSTS,areaOf,isWild} from '../dist/wild-areas.mjs';
import {SITES,siteCleared} from '../dist/delve-sites.mjs';
import {seedVale,setValeMonsters,valeCard,valeState,valeUse,noteVale} from '../dist/wilds.mjs';
import {cancelDelveCall,delveCall,delveCheck,delveDeparture,delveMap,seedDelve,setDelveReady,setDelveSite,setDelveTheme} from '../dist/delve.mjs';
import {delveLootBlock,finishDelve,saveDelveResult,delveHeadline} from '../dist/delve-result.mjs';
import {clearsOf} from '../dist/delve-records.mjs';
import {summaryModel} from '../dist/delve-summary.mjs';
import {TOWN_SHOPS} from '../dist/town-shops.mjs';
import {driftwoodMap} from '../dist/driftwood-tavern.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
setValeMonsters(monsters);

const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:24,maxHp:24,ac:15,x:MARCH_ARRIVAL.x,y:MARCH_ARRIVAL.y,sceneKey:MARCH,
  ability:{str:2,dex:3,con:1,int:0,wis:1,cha:0},...extra});
const stand=(actor,x,y)=>Object.assign(actor,{x,y});
const ids=card=>(card?.actions??[]).map(action=>action.id);
async function march(){
  const battle=newBattle();
  battle.actors.push(hero('Aria'),hero('Brom',{x:MARCH_ARRIVAL.x+1}));
  await seedVale(marchMap,battle,{now:1_000_000});
  seedYpHubScene(marchMap,battle);
  return battle;
}

// ---------- the ground ----------
{
  const reached=marchReach(),beside=(x,z)=>[[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>reached.has((x+a)+':'+(z+b)));
  for(const person of MARCH_FOLK)assert.ok(beside(person.x,person.z),person.name+' can be walked to');
  for(const chest of MARCH_CHESTS)assert.ok(beside(chest.x,chest.z),chest.id+' can be opened');
  for(const [id,spot] of Object.entries(MARCH_SITES))assert.ok(reached.has(spot.x+':'+spot.z),'the way down at '+id+' is open');
  for(const post of MARCH_POSTS)assert.ok(marchWalkable(...post.land),post.name+' can be landed at');
  for(const camp of MARCH_CAMPS)for(const [,name,x,z] of camp.foes)assert.ok(reached.has(x+':'+z),name+' stands on open ground');
  assert.ok(marchMap.wallData.walls.length<2000,'walls fit in a room');
  assert.ok(JSON.stringify(marchMap).length<200_000&&JSON.stringify(marchTerrain()).length<200_000,'the area stays light');
  assert.ok(isWild(marchMap)&&isWild(valeMap)&&!isWild(driftwoodMap));
  // The road out of Bellwater is open, and neither end of it lands a walker on the way straight back.
  assert.ok(walkable(EAST_EXIT.x,EAST_EXIT.y)&&walkable(EAST_ARRIVAL.x,EAST_ARRIVAL.y)&&valeReach().has(EAST_EXIT.x+':'+EAST_EXIT.y));
  assert.ok(marchWalkable(MARCH_EXIT.x,MARCH_EXIT.y)&&marchWalkable(MARCH_ARRIVAL.x,MARCH_ARRIVAL.y));
  assert.notDeepEqual(EAST_ARRIVAL,EAST_EXIT);assert.notDeepEqual(MARCH_ARRIVAL,MARCH_EXIT);
}

// ---------- there and back by road ----------
{
  assert.deepEqual(tavernDoors(marchMap).map(door=>door.action),['walk-bellwater','walk-ash']);
  const out=newBattle();
  out.actors.push(hero('Aria',{sceneKey:VALE,x:EAST_EXIT.x-1,y:EAST_EXIT.y}));
  const east=runHubAction('walk-march',out,valeMap,out.actors[0]);
  assert.equal(east.travelActor.key,MARCH);assert.deepEqual(east.landing,MARCH_ARRIVAL);assert.ok(east.together);
  const back=await march();
  const west=runHubAction('walk-bellwater',back,marchMap,back.actors[0]);
  assert.equal(west.travelActor.key,VALE);assert.deepEqual(west.landing,EAST_ARRIVAL);
}

// ---------- what is met there ----------
{
  const battle=await march(),aria=battle.actors[0];
  const here=origin=>battle.actors.filter(actor=>actor.origin===origin);
  assert.ok(here('vale-camp-gibbet').length&&here('vale-camp-graves').length,'the camps are held');
  assert.ok(!here('vale-camp-rattletooth').length,'the vale’s camps stay in the vale');
  assert.ok(here('vale-reserve').every(actor=>actor.id.startsWith('march:trail:')&&actor.sceneKey===MARCH));
  assert.equal(battle.markers.filter(marker=>marker.id.startsWith('chest-')).length,MARCH_CHESTS.length);
  const chest=battle.markers.find(marker=>marker.id==='chest-gibbet');
  assert.equal(delveLootBlock(battle,marchMap,chest),'Its owners are still about.');
  for(const person of MARCH_FOLK)assert.ok(battle.actors.some(actor=>actor.hubId===person.hubId&&occupies(actor)),person.name+' is about');

  // The store trades; the forge is cold until the cellar is cleared.
  stand(aria,49,62);
  assert.ok(ids(valeCard(battle,marchMap,aria)).includes('vale|shop|march'));
  assert.ok(TOWN_SHOPS.march&&TOWN_SHOPS.marchsmith);
  stand(aria,60,62);
  const cold=valeCard(battle,marchMap,aria);
  assert.ok(ids(cold).includes('vale|talk|cw-doran')&&!ids(cold).includes('vale|shop|marchsmith'));
  (battle.story.delveRecords??={})['party-1']={sites:{cellar:1}};
  assert.ok(ids(valeCard(battle,marchMap,aria)).includes('vale|shop|marchsmith'),'the smith opens shop');
  // Once the Keep's boss is beaten, people say something else.
  stand(aria,47,75);
  const before=valeCard(battle,marchMap,aria).text;
  battle.story.delveRecords['party-1'].sites.castle=1;
  assert.notEqual(valeCard(battle,marchMap,aria).text,before);
}

// ---------- signposts reach across areas ----------
{
  const battle=await march(),aria=battle.actors[0],post=MARCH_POSTS.find(entry=>entry.id==='cresswell');
  stand(aria,...post.land);
  noteVale(battle,aria);
  assert.ok(valeState(battle).places.includes('Cresswell'));
  const offered=ids(valeCard(battle,marchMap,aria));
  assert.ok(offered.includes('vale|travel|driftwood'),'the way home is painted');
  assert.ok(!offered.includes('vale|travel|keepgate'),'the gate is painted once somebody has seen it');
  const result=valeUse(battle,marchMap,aria,'travel','driftwood');
  assert.equal(result.go.map.key,VALE);
  assert.ok(walkable(result.go.landing.x,result.go.landing.y));
  assert.equal(new Set(ALL_POSTS.map(entry=>entry.id)).size,ALL_POSTS.length,'every signpost has its own name');
}

// ---------- a way down, asked of the whole party ----------
{
  const battle=await march(),[aria,brom]=battle.actors;
  battle.controllers={Aria:'one',Brom:'two'};
  stand(aria,MARCH_SITES.crypt.x,MARCH_SITES.crypt.z);
  const card=valeCard(battle,marchMap,aria);
  assert.ok(ids(card).includes('vale|delve|crypt'));assert.match(card.text,/coffins/);
  setDelveSite(battle,aria,'crypt');
  assert.equal(delveCall(battle,aria).place,SITES.crypt.name);
  assert.equal(setDelveReady(battle,aria,true),null,'the other player has not said yes');
  const plan=setDelveReady(battle,brom,true,()=>.3);
  assert.equal(plan.site,'crypt');assert.equal(plan.theme,'keep');assert.ok(!plan.boss&&!plan.boon);
  // The server and the client both want the party at the way down, not at the Driftwood.
  const room={battle,currentMap:marchMap};
  assert.doesNotThrow(()=>expeditionStateForParties(room,plan,'Delve'));
  const departure=delveDeparture(battle,aria,plan);
  assert.equal(departure.title,SITES.crypt.name);
  const floor=delveMap({plan:departure.plan,levels:departure.levels});
  assert.equal(floor.delveFloors,1);assert.equal(floor.delveSite,'crypt');assert.ok(!floor.pixel.finale);
  assert.ok(floor.pixel.foes.some(foe=>foe.leader),'somebody is in charge down there');
  assert.equal(delveHome(floor).key,MARCH);
  // Picking from the board at the Driftwood forgets the way down.
  setDelveSite(battle,aria,'crypt');setDelveTheme(battle,aria,'forge');
  assert.equal(delveCheck(battle,aria).site,undefined);
  setDelveSite(battle,aria,'crypt');cancelDelveCall(battle,aria);
  assert.equal(delveCheck(battle,aria).site,undefined);
  // Somebody left behind in Bellwater stops it.
  brom.sceneKey=VALE;
  setDelveSite(battle,aria,'crypt');
  assert.throws(()=>setDelveReady(battle,aria,true),/Gather the whole party here/);
}

// ---------- winning, and what it leaves ----------
async function win(battle,site){
  const aria=battle.actors.find(actor=>actor.id==='Aria');
  setDelveSite(battle,aria,site);
  const plan=setDelveReady(battle,aria,true,()=>.3);
  const departure=delveDeparture(battle,aria,plan);
  const floor=delveMap({plan:departure.plan,levels:departure.levels,depth:departure.plan.site==='castle'?3:1});
  const run=newBattle();
  // The floors above already opened the run, under the plan's own id.
  run.story={delveRun:{id:plan.id,purseVersion:1,start:{}}};
  run.actors.push(...structuredClone(battle.actors.filter(actor=>actor.side==='party')).map(actor=>Object.assign(actor,{sceneKey:floor.key})));
  await seedDelve(floor,run,monsters);
  for(const foe of run.actors.filter(actor=>actor.delveLord))Object.assign(foe,{hp:0,dead:true});
  const result=finishDelve(run,floor,'cleared');
  assert.ok(saveDelveResult(battle,'party-1',plan.id,result,run.story.delveRun.payout));
  return {plan,floor,run,result};
}
{
  const battle=await march();
  for(const actor of battle.actors.filter(actor=>actor.side==='party'))stand(actor,MARCH_SITES.crypt.x,MARCH_SITES.crypt.z);
  const crypt=await win(battle,'crypt');
  assert.ok(siteCleared(battle,'crypt'));
  assert.equal(clearsOf(battle,'party-1','keep'),0,'one floor under the chapel is not the Keep');
  assert.equal(delveHeadline(crypt.result),'The Chapel Crypt was cleared.');
  const model=summaryModel(battle,crypt.result,{where:'delve'});
  assert.equal(model.home,'Cresswell');assert.equal(model.promise,false);assert.equal(model.epitaph,SITES.crypt.done);
  // The blessing and the burnt coffin go into the Keep with them.
  const keep=await win(battle,'castle');
  assert.ok(keep.plan.boon.temp&&keep.plan.boon.fewer===1);
  assert.equal(keep.plan.boss,'count','the Keep’s own delve has its own master');
  assert.equal(keep.floor.delveBoon.fewer,1);
  // The blessing is given at the top of the stair, the coffin counted at the bottom.
  const top=delveMap({plan:delveDeparture(battle,battle.actors[0],keep.plan).plan,levels:[3,3]}),first=newBattle();
  first.actors.push(...structuredClone(battle.actors.filter(actor=>actor.side==='party')).map(actor=>Object.assign(actor,{sceneKey:top.key,tempHp:0})));
  await seedDelve(top,first,monsters);
  assert.ok(first.actors.filter(actor=>actor.side==='party').every(actor=>actor.tempHp===6),'blessed on the way down');
  // Against the Count himself there is one coffin fewer than there would have been.
  for(const blessed of [false,true]){
    const bottom=delveMap({plan:{id:'count-'+blessed,seed:5,step:0,theme:'keep',site:'castle',boss:'count',...(blessed&&{boon:{lines:[],fewer:1}})},levels:[5,5,5],depth:3}),fight=newBattle();
    fight.actors.push(...['A','B','C'].map(name=>hero(name,{level:5,sceneKey:bottom.key})));
    await seedDelve(bottom,fight,monsters);
    assert.equal(fight.actors.filter(actor=>actor.delveAnchor==='coffin').length,blessed?1:2,'coffins');
  }
  assert.ok(siteCleared(battle,'castle'));
  assert.equal(clearsOf(battle,'party-1','keep'),1);
  assert.equal(delveHome(keep.floor).key,MARCH);
}

// ---------- a room that has already been out there ----------
{
  const battle=await march();
  let room=commitRoomState({},marchMap,battle);
  room=travelExpedition(room,structuredClone(driftwoodMap));
  assert.deepEqual(room.world.maps[MARCH].environment.terrain,{},'ground is laid again on arrival, not carried');
  assert.ok(JSON.stringify(room).length<600_000,'the room stays well under its cap');
  room=travelExpedition(room,structuredClone(marchMap));
  const draft=clientFloorBattle(room,marchMap);
  await ensureYpFloorScenery(room,marchMap);
  assert.ok(Object.keys(clientFloorBattle(room,marchMap).terrain).length,'and laid on arrival');
  assert.ok(draft&&roomBattle(room,marchMap).actors.some(actor=>actor.side==='party'));
  assert.ok(areaOf(MARCH));
}

console.log('march ok');
