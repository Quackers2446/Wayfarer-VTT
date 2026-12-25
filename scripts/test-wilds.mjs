// Glasswater Vale: the country behind the Driftwood, and everything there is to do in it.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {canStand,distanceFt,makeActor,newBattle,occupies,startInitiative} from '../dist/combat.mjs';
import {VALE_DOOR,driftwoodMap} from '../dist/driftwood-tavern.mjs';
import {clientFloorBattle,commitHubFloorState,travelActorFloor} from '../dist/room-state.mjs';
import {ensureYpFloorScenery,hubActions,hubPrompts,runHubAction,seedYpHubScene,tavernDoor,tavernDoors} from '../dist/hub-quests.mjs';
import {noticesEnemy} from '../dist/exploration.mjs';
import {lootContents,openChest} from '../dist/world-interactions.mjs';
import {delveLootBlock} from '../dist/delve-result.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';
import {ARRIVAL,BOATS,CAMPS,CHESTS,DOCK,FIRES,FORAGE,ISLE,ISLE_LANDING,PEOPLE,VALE,WILDLIFE,valeFloor,valeMap,valeReach,walkable,waterAt} from '../dist/wilds-map.mjs';
import {MOORINGS,boatList,boatOf,boatable,sail,tidyBoats} from '../dist/wilds-boats.mjs';
import {partyFollowers} from '../dist/party-follow.mjs';
import {CAMP_BACK_MS,REGROW_MS,bagOf,campRoll,castSpot,picked,reelIn,rescue,seedVale,seedValeGround,setLine,fishingLines,
  setValeMonsters,settleCamps,strength,valeCard,valeMoved,valeState,valeUse,valeWiped,watersAt} from '../dist/wilds.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
setValeMonsters(monsters);
for(const name of ['wolf','boar','bandit','goblin','goblin boss','owlbear'])assert.ok(monsters[name+'|mm'],name+' has a sheet');

const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:24,maxHp:24,ac:15,x:5,y:13,sceneKey:VALE,
  ability:{str:2,dex:3,con:1,int:0,wis:1,cha:0},...extra});
/** A vale with two heroes in it, camps filled. */
async function vale(){
  const battle=newBattle();
  battle.actors.push(hero('Aria',{x:ARRIVAL.x,y:ARRIVAL.z}),hero('Brom',{x:ARRIVAL.x-1,y:ARRIVAL.z}));
  await seedVale(valeMap,battle,{now:1_000_000});
  seedYpHubScene(valeMap,battle);
  return battle;
}
const stand=(actor,x,y)=>Object.assign(actor,{x,y});
const ids=card=>(card?.actions??[]).map(action=>action.id);
const fixed=value=>()=>value;

// ---------- the ground ----------
{
  assert.equal(valeFloor.cols,80);assert.equal(valeFloor.rows,64);
  const reached=valeReach(),key=(x,z)=>x+','+z;
  const has=(x,z)=>reached.has(key(x,z))||reached.has(x+':'+z);
  assert.ok(has(ARRIVAL.x,ARRIVAL.z));
  const beside=(x,z,far=1)=>{
    for(let dx=-far;dx<=far;dx++)for(let dz=-far;dz<=far;dz++)if(has(x+dx,z+dz))return true;
    return false;
  };
  const onIsle=spot=>Math.hypot(spot.x-ISLE.x,spot.z-ISLE.z)<=ISLE.r+1;
  for(const person of PEOPLE)assert.ok(beside(person.x,person.z,2),person.name+' can be walked to');
  for(const fire of FIRES)assert.ok(beside(fire.x,fire.z,2),'a campfire can be reached');
  for(const bush of FORAGE)assert.ok(onIsle(bush)||beside(bush.x,bush.z),bush.id+' can be picked');
  for(const chest of CHESTS)assert.ok(onIsle(chest)||beside(chest.x,chest.z),chest.id+' can be opened');
  for(const camp of CAMPS)for(const [,name,x,z] of camp.foes){
    assert.ok(walkable(x,z),name+' stands on open ground');
    assert.ok(has(x,z),name+' can be reached');
  }
  for(const boat of BOATS)assert.ok(beside(boat.x,boat.z,2),'a boat can be boarded');
  assert.ok(beside(6,4,2),'the summit cairn can be climbed to');
  assert.ok(walkable(ISLE_LANDING.x,ISLE_LANDING.z),'there is somewhere to land on the isle');
  assert.ok(!has(ISLE_LANDING.x,ISLE_LANDING.z),'and only a boat gets you there');
  assert.ok(waterAt(Math.floor(ISLE.x)-7,Math.floor(ISLE.z)),'the lake is wet');
}

// ---------- there and back ----------
{
  assert.deepEqual(tavernDoors(driftwoodMap).map(door=>door.action),['walk-portal','walk-wilds']);
  assert.deepEqual(tavernDoors(valeMap).map(door=>door.action),['walk-home']);
  assert.equal(tavernDoor(valeMap).action,'walk-home');
  assert.deepEqual(hubPrompts(newBattle(),valeMap,'party-1'),[]);

  const battle=newBattle();
  battle.actors.push(hero('Aria',{sceneKey:undefined,x:VALE_DOOR.x,y:VALE_DOOR.y}),hero('Brom',{sceneKey:undefined,x:VALE_DOOR.x+1,y:VALE_DOOR.y}));
  seedYpHubScene(driftwoodMap,battle);
  assert.ok(hubActions(battle,driftwoodMap,battle.actors[0]).some(action=>action.id==='walk-wilds'));
  const out=runHubAction('walk-wilds',battle,driftwoodMap,battle.actors[0]);
  assert.equal(out.travelActor.key,VALE);assert.equal(out.together,true);
  assert.deepEqual(out.landing,{x:ARRIVAL.x,y:ARRIVAL.z});

  let state={currentMap:structuredClone(driftwoodMap),battle,world:{maps:{}},room:{kind:'hub'}};
  state=commitHubFloorState(state,driftwoodMap,battle);
  await ensureYpFloorScenery(state,structuredClone(valeMap));
  // Camps are sized for the whole table, though nobody has arrived yet.
  assert.equal(state.battle.actors.filter(actor=>actor.origin==='vale-camp-rattletooth').length,5);
  let moved=state;
  for(const id of ['Aria','Brom'])moved=travelActorFloor(moved,moved.battle.actors.find(actor=>actor.id===id),out.travelActor,out.landing);
  const there=clientFloorBattle(moved,valeMap);
  const aria=there.actors.find(actor=>actor.id==='Aria');
  assert.equal(aria.sceneKey,VALE);
  assert.ok(distanceFt(aria,{x:ARRIVAL.x,y:ARRIVAL.z})<=10);
  assert.equal(there.fogEnabled,false,'the vale is open to the sky');
  assert.equal(runHubAction('walk-home',there,valeMap,aria).travelActor.key,driftwoodMap.key);
}

// ---------- the camps ----------
{
  const battle=await vale(),[aria]=battle.actors;
  assert.equal(strength(battle),6);
  assert.equal(campRoll(CAMPS[0],1).filter(([name])=>name==='Goblin').length,1,'a lone novice meets one goblin');
  assert.equal(campRoll(CAMPS[0],1).length,1);
  const foes=battle.actors.filter(actor=>actor.origin?.startsWith('vale-camp-'));
  for(const foe of foes){assert.ok(occupies(foe));assert.equal(foe.sceneKey,VALE);assert.ok(foe.hp>0);}
  const owlbear=battle.actors.find(actor=>actor.origin==='vale-camp-owlbear');
  assert.equal(owlbear.side,'neutral');
  // Nobody at the trailhead can be seen by any camp.
  for(const foe of battle.actors.filter(actor=>actor.side==='hostile'&&occupies(actor)))
    assert.ok(!noticesEnemy(battle,valeMap,aria,foe),foe.name+' does not see the trailhead');
  assert.equal(battle.actors.filter(actor=>actor.origin==='vale-reserve').length,6);
  // Seeding again adds nobody.
  const count=battle.actors.length,markers=battle.markers.length;
  await seedVale(valeMap,battle,{now:2_000_000});
  assert.equal(battle.actors.length,count);assert.equal(battle.markers.length,markers);
  assert.equal(markers,CHESTS.length);
}

// ---------- chests: locked, opened, never refilled until the camp is ----------
{
  const battle=await vale(),[aria]=battle.actors;
  const chest=battle.markers.find(marker=>marker.id==='chest-rattletooth');
  stand(aria,chest.x-1,chest.y);
  assert.ok(delveLootBlock(battle,valeMap,chest),'goblins still about');
  assert.ok(Object.values(lootContents(chest).currency).some(Boolean),'there is gold in it');
  assert.throws(()=>openChest(battle,aria,chest,valeMap));
  for(const foe of battle.actors.filter(actor=>actor.origin==='vale-camp-rattletooth'))foe.hp=0;
  assert.equal(delveLootBlock(battle,valeMap,chest),'');
  assert.deepEqual(settleCamps(battle,5_000_000),['Rattletooth Camp']);
  assert.deepEqual(settleCamps(battle,5_000_001),[]);
  const before=copperBalance(aria.currency??{});
  openChest(battle,aria,chest,valeMap);
  assert.ok(copperBalance(aria.currency)>before);
  seedValeGround(valeMap,battle);
  assert.equal(battle.markers.filter(marker=>marker.id==='chest-rattletooth').length,1);
  assert.ok(battle.markers.find(marker=>marker.id==='chest-rattletooth').looted,'it stays empty');
  await seedVale(valeMap,battle,{now:5_000_000+CAMP_BACK_MS-1});
  assert.ok(battle.markers.find(marker=>marker.id==='chest-rattletooth').looted);
  await seedVale(valeMap,battle,{now:5_000_000+CAMP_BACK_MS+1});
  assert.ok(!battle.markers.find(marker=>marker.id==='chest-rattletooth').looted,'new goblins, new chest');
  assert.ok(battle.actors.filter(actor=>actor.origin==='vale-camp-rattletooth').every(actor=>actor.hp>0));
}

// ---------- the owlbear ----------
{
  const battle=await vale(),[aria]=battle.actors;
  const owlbear=battle.actors.find(actor=>actor.origin==='vale-camp-owlbear'),hoard=battle.markers.find(marker=>marker.id==='chest-owlbear');
  stand(aria,owlbear.x,owlbear.y+4);
  assert.ok(ids(valeCard(battle,valeMap,aria)).includes('vale|creep'));
  assert.ok(delveLootBlock(battle,valeMap,hoard));
  assert.ok(!valeUse(battle,valeMap,aria,'creep','',{random:fixed(.99)}).fight);
  assert.equal(delveLootBlock(battle,valeMap,hoard),'');
  assert.ok(!ids(valeCard(battle,valeMap,aria)).includes('vale|creep'));
  assert.ok(valeUse(battle,valeMap,aria,'wake').fight);
  assert.equal(owlbear.side,'hostile');
  const clumsy=await vale(),[brom]=clumsy.actors,sleeper=clumsy.actors.find(actor=>actor.origin==='vale-camp-owlbear');
  stand(brom,sleeper.x,sleeper.y+4);
  assert.ok(valeUse(clumsy,valeMap,brom,'creep','',{random:fixed(0)}).fight);
  assert.equal(sleeper.side,'hostile');
}

// ---------- gathering, cooking, trading, errands ----------
{
  const battle=await vale(),[aria,brom]=battle.actors,bush=FORAGE.find(item=>item.kind==='berries');
  stand(aria,bush.x,bush.z+1);
  assert.ok(ids(valeCard(battle,valeMap,aria,{now:10})).includes('vale|pick|'+bush.id));
  valeUse(battle,valeMap,aria,'pick',bush.id,{now:10,random:fixed(.9)});
  assert.equal(bagOf(battle,aria).berries,2);
  assert.deepEqual(picked(battle,11),[bush.id]);
  assert.throws(()=>valeUse(battle,valeMap,aria,'pick',bush.id,{now:11}));
  assert.deepEqual(picked(battle,10+REGROW_MS),[]);

  // A stew at Perrin's fire warms whoever is beside it.
  const fire=FIRES[0];stand(aria,fire.x+1,fire.z);stand(brom,fire.x+2,fire.z);
  valeUse(battle,valeMap,aria,'cook','stew',{now:20});
  assert.equal(bagOf(battle,aria).berries,0);
  assert.equal(aria.tempHp,6);assert.equal(brom.tempHp,6);

  // Perrin wants a trout.
  const perrin=battle.actors.find(actor=>actor.hubId==='perrin');
  assert.ok(perrin,'Perrin is by his dock');
  stand(aria,perrin.x,perrin.y-1);
  assert.equal(valeCard(battle,valeMap,aria).actions.find(action=>action.id==='vale|errand|perrin').disabled,true);
  bagOf(battle,aria).fish.push({id:'trout',cm:30});
  const money=copperBalance(aria.currency??{});
  valeUse(battle,valeMap,aria,'errand','perrin',{random:fixed(.3)});
  assert.equal(copperBalance(aria.currency)-money,200);
  assert.equal(bagOf(battle,aria).fish.length,0);
  assert.ok(!ids(valeCard(battle,valeMap,aria)).includes('vale|errand|perrin'));
  assert.equal(valeUse(battle,valeMap,aria,'talk','perrin',{random:fixed(0)}).speech.actorId,perrin.id);

  // Sorrel brews from herbs, and trades two potions for a moonberry.
  const sorrel=battle.actors.find(actor=>actor.hubId==='sorrel');
  stand(aria,sorrel.x,sorrel.y+1);
  Object.assign(bagOf(battle,aria),{herbs:3,mushrooms:2,moonberries:1});
  const potions=()=>(aria.items??[]).filter(item=>item.name==='Potion of Healing').reduce((sum,item)=>sum+(item.quantity??1),0);
  valeUse(battle,valeMap,aria,'errand','sorrel');
  assert.equal(potions(),2);
  valeUse(battle,valeMap,aria,'brew','',{now:30});
  assert.equal(potions(),3);
  Object.assign(bagOf(battle,aria),{herbs:3,mushrooms:2});
  assert.throws(()=>valeUse(battle,valeMap,aria,'brew','',{now:31}),/just now/,'once a day');

  // Hob buys the lot, and pays for a cleared camp.
  const hob=battle.actors.find(actor=>actor.hubId==='wilds-hob');
  stand(aria,hob.x-1,hob.y);
  bagOf(battle,aria).fish.push({id:'carp',cm:40});
  const had=copperBalance(aria.currency);
  valeUse(battle,valeMap,aria,'sell','',{random:fixed(.3)});
  assert.ok(copperBalance(aria.currency)>had);
  assert.equal(bagOf(battle,aria).fish.length,0);assert.equal(bagOf(battle,aria).herbs,0);
  assert.equal(valeCard(battle,valeMap,aria).actions.find(action=>action.id==='vale|errand|hob').disabled,true);
  for(const foe of battle.actors.filter(actor=>actor.origin==='vale-camp-rattletooth'))foe.hp=0;
  settleCamps(battle);
  valeUse(battle,valeMap,aria,'errand','hob',{random:fixed(.3)});
  assert.equal(valeState(battle).errands.hob,true);
}

// ---------- boats ----------
{
  const battle=await vale(),[aria,brom]=battle.actors;
  stand(aria,DOCK.x,DOCK.z+2);stand(brom,DOCK.x+1,DOCK.z+2);
  const card=valeCard(battle,valeMap,aria);
  assert.ok(ids(card).includes('vale|board|dock-a')||ids(card).includes('vale|board|dock-b'),'a boat is offered from the dock');
  const id=ids(card).find(entry=>entry.startsWith('vale|board|')).split('|')[2];
  const boarded=valeUse(battle,valeMap,aria,'board',id,{followers:[brom]});
  assert.ok(boarded.moved);
  const boat=boatOf(battle,aria);
  assert.ok(boat&&boatOf(battle,brom)===boat,'both are in the one boat');
  assert.ok(boatable(aria.x,aria.y),'and out on the water');
  assert.ok(ids(valeCard(battle,valeMap,aria)).includes('vale|fish'),'a line can be cast from it');
  assert.ok(partyFollowers(battle,valeMap,aria,{owns:()=>true}).length===0,'nobody is led out of a boat');

  // Rowing: every square on the way is water, and the whole crew goes.
  const from={x:aria.x,y:aria.y},mark=battle.actionEvents?.at(-1)?.id??0;
  const out=sail(battle,valeMap,aria,{x:45,y:36});
  assert.ok(out.moved>0&&!out.ashore&&!out.short,'rowed out');
  assert.deepEqual([aria.x,aria.y,brom.x,brom.y],[45,36,45,36]);
  const rowed=battle.actionEvents.filter(event=>event.id>mark&&event.sailing);
  assert.equal(rowed.length,2);
  let last=from;
  for(const step of rowed[0].path){
    assert.ok(boatable(step.x,step.y)&&Math.max(Math.abs(step.x-last.x),Math.abs(step.y-last.y))===1,'a square of water at a time');
    last=step;
  }
  assert.equal(valeMoved(battle,valeMap,aria,{path:rowed[0].path,sailing:true,random:fixed(0)}).meeting,undefined,'nothing ambushes a boat');

  // A click on the isle rows there and puts the crew ashore.
  const landed=sail(battle,valeMap,aria,{x:ISLE_LANDING.x,y:ISLE_LANDING.z});
  assert.ok(landed.ashore);
  for(const rower of [aria,brom]){
    assert.ok(Math.hypot(rower.x-ISLE.x,rower.y-ISLE.z)<=ISLE.r+1.5,rower.name+' is on the isle');
    assert.ok(!rower.aboard&&walkable(rower.x,rower.y));
  }
  assert.notDeepEqual([aria.x,aria.y],[brom.x,brom.y],'on squares of their own');
  assert.ok(boatList(battle).find(entry=>entry.id===id).crew.length===0);
  // The boat waits while somebody is near, and drifts home once nobody is.
  tidyBoats(battle);
  const left=boatList(battle).find(entry=>entry.id===id),mooring=MOORINGS.find(entry=>entry.id===id);
  assert.ok(left.x!==mooring.x||left.z!==mooring.z,'still where it was left');
  stand(aria,ARRIVAL.x,ARRIVAL.z);stand(brom,ARRIVAL.x+1,ARRIVAL.z);
  tidyBoats(battle);
  const home=boatList(battle).find(entry=>entry.id===id);
  assert.deepEqual([home.x,home.z],[mooring.x,mooring.z],'back at its mooring');

  // Somebody moved off a boat by anything else is no longer in it.
  stand(aria,mooring.x-1,mooring.z);
  valeUse(battle,valeMap,aria,'board',id);
  stand(aria,ARRIVAL.x,ARRIVAL.z);
  assert.equal(boatOf(battle,aria),null);
  tidyBoats(battle);
  assert.ok(!aria.aboard&&boatList(battle).every(entry=>!entry.crew.length));
  assert.throws(()=>sail(battle,valeMap,aria,{x:45,y:36}),/not in a boat/);
}

// ---------- fishing ----------
{
  const battle=await vale(),[aria]=battle.actors;
  stand(aria,DOCK.x,DOCK.z);
  const spot=castSpot(aria);
  assert.ok(spot&&waterAt(spot.x,spot.y),'the float lands in water');
  assert.equal(castSpot({x:ARRIVAL.x,y:ARRIVAL.z}),null,'no casting into the grass');
  assert.equal(watersAt(spot.x,spot.y),'shore');
  setLine(battle,aria,true);
  assert.equal(fishingLines(battle).length,1);
  setLine(battle,aria,false);
  assert.equal(fishingLines(battle).length,0);
  setLine(battle,aria,true);
  assert.match(reelIn(battle,aria,{id:'trout',cm:999}),/brown|trout/i);
  assert.equal(fishingLines(battle).length,0);
  assert.equal(bagOf(battle,aria).fish.length,1);
  assert.ok(valeState(battle).fish.trout<100,'no fish longer than its kind grows');
  assert.equal(reelIn(battle,aria,null),'');
  assert.throws(()=>reelIn(battle,aria,{id:'kraken',cm:9000}));
  const money=copperBalance(aria.currency??{});
  assert.match(reelIn(battle,aria,{id:'bottle'},{random:fixed(.3)}),/bottle/i);
  assert.equal(copperBalance(aria.currency)-money,300);
  reelIn(battle,aria,{id:'bottle'},{random:fixed(.3)});
  assert.equal(copperBalance(aria.currency)-money,300,'only the first bottle pays');
  bagOf(battle,aria).fish=Array.from({length:12},()=>({id:'perch',cm:20}));
  assert.match(reelIn(battle,aria,{id:'perch',cm:21}),/full/);
  assert.equal(bagOf(battle,aria).fish.length,12);
}

// ---------- walking about ----------
{
  const battle=await vale(),[aria]=battle.actors;
  const room=valeFloor.rooms[0];
  stand(aria,Math.floor(room.x+room.w/2),Math.floor(room.z+room.d/2));
  assert.equal(valeMoved(battle,valeMap,aria,{random:fixed(.99)}).places[0].name,room.name);
  assert.deepEqual(valeMoved(battle,valeMap,aria,{random:fixed(.99)}).places,[]);
  const herd=WILDLIFE[0];
  stand(aria,herd.x,herd.z);
  valeMoved(battle,valeMap,aria,{random:fixed(.99)});
  assert.ok(valeState(battle).animals.includes(herd.kind));
  // Passing through counts.
  const far=valeFloor.rooms.find(entry=>!valeState(battle).places.includes(entry.name));
  stand(aria,ARRIVAL.x,ARRIVAL.z);
  valeMoved(battle,valeMap,aria,{random:fixed(.99),path:[{x:Math.floor(far.x+far.w/2),y:Math.floor(far.z+far.d/2)}]});
  assert.ok(valeState(battle).places.includes(far.name));
}

// Trouble on a trail: it comes some way off, never near a fire, and not at all if the table would rather not.
{
  const meetOn=async(quiet,spot)=>{
    const battle=await vale(),[aria]=battle.actors,state=valeState(battle);
    state.places=valeFloor.rooms.map(room=>room.name);state.quiet=quiet;
    stand(aria,spot.x,spot.z);
    const rolls=[.01,.01,.01];let turn=0;
    const random=()=>rolls[turn++]??((turn*.6180339)%1);
    return {battle,aria,news:valeMoved(battle,valeMap,aria,{random,squares:30,now:50_000_000})};
  };
  // Somewhere open and well away from every safe fire.
  let wild;
  for(let z=20;z<44&&!wild;z++)for(let x=55;x<72&&!wild;x++)
    if([-6,-5,0,5,6].every(d=>walkable(x+d,z))&&walkable(x,z+5))wild={x,z};
  assert.ok(wild,'there is open country to be ambushed in');
  const loud=await meetOn(false,wild);
  assert.equal(loud.news.meeting?.fight,true);
  const foes=loud.battle.actors.filter(actor=>actor.origin==='vale-trail');
  assert.ok(foes.length>=1);
  for(const foe of foes){
    assert.ok(walkable(foe.x,foe.y));
    const far=distanceFt(foe,loud.aria);
    assert.ok(far>=20&&far<=40,foe.name+' starts '+far+' ft off');
    assert.ok(canStand(loud.battle,foe,foe.x,foe.y,valeMap));
  }
  const calm=await meetOn(true,wild);
  assert.ok(!calm.news.meeting?.fight);
  const safe=await meetOn(false,{x:ARRIVAL.x,z:ARRIVAL.z});
  assert.equal(safe.news.meeting,undefined);
}

// ---------- when it goes badly ----------
{
  const battle=await vale(),[aria,brom]=battle.actors;
  for(const actor of [aria,brom])actor.hp=0;
  assert.ok(valeWiped(battle));
  const card=valeCard(battle,valeMap,aria);
  assert.deepEqual(ids(card),['vale|rescue']);
  const foe=battle.actors.find(actor=>actor.origin==='vale-camp-tower');
  aria.hp=1;startInitiative(battle,fixed(.5),null,valeMap);aria.hp=0;
  assert.ok(battle.round);
  valeUse(battle,valeMap,null,'rescue','',{random:fixed(.5)});
  assert.ok(!battle.round);
  for(const actor of [aria,brom]){assert.equal(actor.hp,1);assert.ok(walkable(actor.x,actor.y));}
  assert.ok(foe.hp>0,'the camps are as they were');
  assert.throws(()=>rescue(battle,valeMap));
}
console.log('wilds ok');
