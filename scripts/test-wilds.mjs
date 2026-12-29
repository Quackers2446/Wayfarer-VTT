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
import {ARRIVAL,CITY_DOOR,BOATS,CAMPS,CHESTS,DOCK,FIRES,FORAGE,ISLE,ISLE_LANDING,FOLK,HILL,MERE_ISLE,PEOPLE,TOWNSFOLK,VALE,WAYPOSTS,WILDLIFE,boardFloor,CHUNK,valeFloor,valeMap,valeReach,walkable,waterAt} from '../dist/wilds-map.mjs';
import {MOORINGS,boatList,boatOf,boatable,sail,tidyBoats} from '../dist/wilds-boats.mjs';
import {partyFollowers} from '../dist/party-follow.mjs';
import {CAMP_BACK_MS,REGROW_MS,bagOf,campRoll,castSpot,picked,reelIn,rescue,seedVale,seedValeGround,setLine,fishingLines,
  setValeMonsters,settleCamps,strength,valeCard,valeMoved,valeState,valeUse,valeWiped,watersAt,canCast,castCells} from '../dist/wilds.mjs';
import {FISH,bulk,cheapest,creelWorth,fishPrice,lured,shoal,sizeWord,swim} from '../dist/wilds-fishing.mjs';
import {performTavernChoice,tavernConversation} from '../dist/tavern-life.mjs';
import {dressPixels,seasonOf} from '../dist/pixel/seasons.mjs';
import {TOWN_SHOPS,PIE_COPPER} from '../dist/town-shops.mjs';
import {shopOffers} from '../dist/shop-stock.mjs';
import {resaleOffer,tradeEconomy} from '../dist/shop-authority.mjs';
import {equipmentItem} from '../dist/equipment.mjs';
import {loadRules} from '../dist/rules-library.mjs';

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
  assert.equal(valeFloor.cols,208);assert.equal(valeFloor.rows,240);
  const reached=valeReach(),key=(x,z)=>x+','+z;
  const has=(x,z)=>reached.has(key(x,z))||reached.has(x+':'+z);
  assert.ok(has(ARRIVAL.x,ARRIVAL.z));
  const beside=(x,z,far=1)=>{
    for(let dx=-far;dx<=far;dx++)for(let dz=-far;dz<=far;dz++)if(has(x+dx,z+dz))return true;
    return false;
  };
  const onIsle=spot=>[ISLE,MERE_ISLE].some(isle=>Math.hypot(spot.x-isle.x,spot.z-isle.z)<=isle.r+1);
  for(const person of FOLK)assert.ok(beside(person.x,person.z,2),person.name+' can be walked to');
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

// ---------- Bellwater, and the country round it ----------
{
  const reached=valeReach(),has=(x,z)=>reached.has(x+':'+z);
  assert.ok(has(CITY_DOOR.x,CITY_DOOR.y+1),'you step out of the Driftwood onto open street');
  assert.ok(valeFloor.wilds.buildings.filter(house=>house.x>=80&&house.z>=80).length>40,'the Driftwood is one house of many');
  for(const boat of BOATS)assert.ok(waterAt(boat.x,boat.z),boat.id+' is moored on the water, not the grass');
  for(const post of WAYPOSTS)assert.ok(has(post.land[0],post.land[1]),post.name+' can be travelled to');
  // The server's limits: a room's walls, and the map that travels with it.
  assert.ok(valeMap.wallData.walls.length<=2000,'few enough walls to save');
  assert.ok(JSON.stringify(valeMap).length<512*1024,'a map small enough to share');
  assert.equal(valeMap.pixel.wilds,undefined,'the scenery stays in the browser');
  assert.equal(boardFloor.area[CHUNK][CHUNK]!==boardFloor.area[0][0],true,'the board is built a piece at a time');

  const battle=await vale(),[aria]=battle.actors,state=valeState(battle);
  for(const person of TOWNSFOLK){
    assert.ok(battle.actors.some(actor=>actor.hubId===person.hubId),person.name+' is out');
    stand(aria,person.x,person.z+1);
    assert.ok(ids(valeCard(battle,valeMap,aria)).includes('vale|talk|'+person.hubId));
  }
  // A signpost takes you to any other you have a right to know.
  const post=WAYPOSTS.find(entry=>entry.id==='driftwood'),quay=WAYPOSTS.find(entry=>entry.id==='quay');
  const wild=WAYPOSTS.find(entry=>entry.place&&!state.places.includes(entry.place));
  stand(aria,post.x,post.z+1);
  const offered=ids(valeCard(battle,valeMap,aria));
  assert.ok(!offered.includes('vale|travel|'+post.id));
  assert.ok(!offered.includes('vale|travel|'+wild.id),'not to somewhere nobody has found');
  assert.throws(()=>valeUse(battle,valeMap,aria,'travel',wild.id));
  assert.ok(!offered.includes('vale|travel|'+quay.id),'even the town is painted on only once it has been walked');
  state.places.push(quay.place);
  assert.equal(valeUse(battle,valeMap,aria,'travel',quay.id).moved,true);
  assert.ok(distanceFt(aria,{x:quay.land[0],y:quay.land[1]})<=10);
  // And the view from Lantern Hill, on the V key.
  stand(aria,HILL.x0+8,HILL.z0+8);
  assert.equal(valeCard(battle,valeMap,aria).view,'overlook');
}

// ---------- there and back ----------
{
  assert.deepEqual(tavernDoors(driftwoodMap).map(door=>door.action),['walk-portal','walk-wilds']);
  assert.deepEqual(tavernDoors(valeMap).map(door=>door.action),['walk-home','walk-march','walk-caves']);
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

  // Temporary hit points don't add up: a meal that would help nobody stays uneaten, and says why.
  bagOf(battle,aria).fish.push({id:'trout',cm:30});
  const meal=6; // a grilled fish at level 2 matches the stew
  aria.tempHp=brom.tempHp=meal+4;
  assert.throws(()=>valeUse(battle,valeMap,aria,'cook','fish',{now:21}),/don’t add up/);
  assert.equal(bagOf(battle,aria).fish.length,1);
  brom.tempHp=0;
  assert.match(valeUse(battle,valeMap,aria,'cook','fish',{now:21}).status,/Brom now has/);
  assert.equal(aria.tempHp,meal+4);assert.ok(brom.tempHp>0);
  assert.equal(bagOf(battle,aria).fish.length,0);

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
  // At Christmas his memory is handed to the card, not squeezed into a bubble.
  const season=globalThis.wayfarerSeason;globalThis.wayfarerSeason='christmas';
  const told=valeUse(battle,valeMap,aria,'memory','perrin');
  assert.equal(told.memory.who,'Old Perrin');assert.match(told.memory.words,/Sixty winters/);assert.equal(told.speech,undefined);
  globalThis.wayfarerSeason=season;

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

// ---------- what a catch is worth ----------
{
  for(const [id,fish] of Object.entries(FISH).filter(([,fish])=>!fish.junk)){
    assert.equal(fishPrice(id,fish.min),fish.price[0],id);
    assert.equal(fishPrice(id,fish.max),fish.price[1],id);
    for(let cm=fish.min+1;cm<=fish.max;cm++)assert.ok(fishPrice(id,cm)>=fishPrice(id,cm-1),id+' never loses value as it grows');
  }
  assert.ok(fishPrice('pike',110)>=500&&fishPrice('moonfish',30)>=1000,'the great ones are worth gold');
  assert.equal(sizeWord('trout',55),'A trophy');assert.equal(sizeWord('trout',20),'A small one');
  const haul=[{id:'trout',cm:50},{id:'trout',cm:22},{id:'pike',cm:90}];
  assert.equal(cheapest(haul),1);assert.equal(cheapest(haul,'pike'),2);assert.equal(cheapest(haul,'carp'),-1);

  const battle=await vale(),[aria]=battle.actors;
  // A full creel makes room for a better fish.
  bagOf(battle,aria).fish=Array.from({length:12},()=>({id:'minnow',cm:5}));
  assert.match(reelIn(battle,aria,{id:'pike',cm:100}),/goes back/);
  assert.equal(bagOf(battle,aria).fish.length,12);
  assert.ok(bagOf(battle,aria).fish.some(fish=>fish.id==='pike'));

  // Mme Roseanne buys for the Driftwood's kitchen.
  bagOf(battle,aria).fish=haul.map(fish=>({...fish}));
  seedYpHubScene(driftwoodMap,battle);
  const roseanne=battle.actors.find(actor=>actor.hubId==='roseanne');
  Object.assign(aria,{sceneKey:roseanne.sceneKey??driftwoodMap.key,x:roseanne.x+1,y:roseanne.y});
  const offer=tavernConversation(battle,driftwoodMap,aria,'roseanne').choices.find(entry=>entry.id==='sell-fish');
  assert.ok(offer,'she is offered the catch');
  const had=copperBalance(aria.currency??{});
  performTavernChoice(battle,driftwoodMap,aria,'roseanne','sell-fish');
  assert.equal(copperBalance(aria.currency)-had,creelWorth(haul));
  assert.equal(bagOf(battle,aria).fish.length,0);
  assert.ok(!tavernConversation(battle,driftwoodMap,aria,'roseanne').choices.some(entry=>entry.id==='sell-fish'));
}

// ---------- aiming at what swims ----------
{
  const battle=await vale(),[aria]=battle.actors;
  stand(aria,DOCK.x,DOCK.z);
  const cells=castCells(aria);
  assert.ok(cells.length>4&&cells.every(cell=>canCast(aria,cell)),'there is water to aim at');
  assert.ok(!canCast(aria,{x:DOCK.x,y:DOCK.z}),'not onto the dock underfoot');
  assert.ok(!canCast(aria,{x:DOCK.x+30,y:DOCK.z}),'not the far side of the lake');
  const spot=cells[cells.length-1];
  setLine(battle,aria,true,spot);
  assert.deepEqual(fishingLines(battle)[0].to,{x:spot.x+.5,z:spot.y+.5},'the others see the float where it was thrown');
  setLine(battle,aria,true,{x:ARRIVAL.x,y:ARRIVAL.z});
  assert.deepEqual(fishingLines(battle)[0].to.x,castSpot(aria).x+.5,'a throw at dry land falls back to open water');

  const wet=(x,z)=>waterAt(x,z)&&!walkable(x,z);
  const shadows=shoal('shore','Day',cells,Math.random,4);
  assert.equal(shadows.length,4);
  assert.ok(shadows.every(shadow=>FISH[shadow.id]&&!FISH[shadow.id].junk&&shadow.cm>0),'only fish cast shadows');
  for(let i=0;i<600;i++)for(const shadow of shadows)swim(shadow,.05,wet);
  assert.ok(shadows.every(shadow=>wet(Math.floor(shadow.x),Math.floor(shadow.z))),'they stay in the water');
  const [first]=shadows;
  assert.equal(lured([first],first.x+.5,first.z),first,'a float dropped by one is noticed');
  assert.equal(lured([first],first.x+4,first.z),null);
  assert.ok(bulk('pike',100)>bulk('minnow',6));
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
// ---------- High Street's shops ----------
{
  const battle=await vale(),[aria,brom]=battle.actors;
  const keeper=id=>battle.actors.find(actor=>actor.hubId===id);
  const beside=(actor,id)=>{const who=keeper(id);assert.ok(who,id+' is there');stand(actor,who.x,who.y+1);assert.ok(walkable(actor.x,actor.y),id+' can be walked up to');};
  stand(brom,ARRIVAL.x,ARRIVAL.z);
  const reached=valeReach();
  // The counters of the other regions are not in Bellwater (test-regions.mjs).
  assert.ok(!valeFloor.wilds.buildings.some(entry=>TOWN_SHOPS[entry.shop]?.away),'no far shop is built in the vale');
  for(const [id,shop] of Object.entries(TOWN_SHOPS).filter(([,shop])=>!shop.away)){
    const house=valeFloor.wilds.buildings.find(entry=>entry.shop===id);
    assert.ok(house,shop.name+' is built');
    assert.deepEqual([keeper(shop.keeper).x,keeper(shop.keeper).y],shop.post,shop.name+' is kept at its own door');
    assert.ok(reached.has(shop.post[0]+':'+(shop.post[1]+1)),shop.name+' can be reached from the Driftwood');
    beside(aria,shop.keeper);
    const card=valeCard(battle,valeMap,aria);
    assert.equal(card.title,shop.name);
    assert.ok(ids(card).includes('vale|shop|'+id),shop.name+' opens its counter');
    assert.ok(shopOffers.some(offer=>offer.buy&&shop.sells(offer)),shop.name+' has something to sell');
  }
  // A keeper left somewhere else by an older save goes back to the door.
  Object.assign(keeper('bw-maud'),{x:117,y:119});seedYpHubScene(valeMap,battle);
  assert.deepEqual([keeper('bw-maud').x,keeper('bw-maud').y],TOWN_SHOPS.bakery.post);

  // New goods can be bought, never sold, so loot is worth no more than it was.
  const purse={items:[],currency:{gp:600}};
  tradeEconomy(purse,{kind:'buy',offerId:'longsword|phb',quantity:1},'sword-receipt');
  tradeEconomy(purse,{kind:'buy',offerId:'wayfarer|wand of magic missiles',quantity:1},'wand-receipt');
  assert.equal(copperBalance(purse.currency),60000-1500-50000);
  for(const item of purse.items)assert.equal(resaleOffer(item),null,item.name+' is not bought back');
  globalThis.fetch=async()=>new Response(await readFile(new URL('../dist/rules.json',import.meta.url)));
  await loadRules();
  for(const offer of shopOffers.filter(offer=>offer.category==='Weapons'))
    assert.equal(equipmentItem(offer.item)?.kind,'weapon',offer.item.name+' can be held');

  // Maud's pie: once a day, paid for.
  beside(aria,'bw-maud');aria.currency={sp:12};
  valeUse(battle,valeMap,aria,'pie','',{now:1_000_000});
  assert.equal(aria.tempHp,6);assert.equal(copperBalance(aria.currency),120-PIE_COPPER);
  aria.tempHp=0;
  assert.throws(()=>valeUse(battle,valeMap,aria,'pie','',{now:1_000_000}),/can’t be done/);

  // The chapel heals whoever is at the door, the fallen too.
  beside(aria,'bw-aldous');stand(brom,aria.x+1,aria.y);
  aria.currency={gp:10};aria.hp=5;Object.assign(brom,{hp:0,prone:true,conditions:[{name:'Unconscious'}]});
  valeUse(battle,valeMap,aria,'mend');
  assert.deepEqual([aria.hp,brom.hp],[24,24]);assert.equal(copperBalance(aria.currency),400,'3 gp a head at level 3');
  assert.ok(!brom.conditions.some(effect=>effect.name==='Unconscious'));
  assert.throws(()=>valeUse(battle,valeMap,aria,'mend'),/can’t be done/,'nobody pays when nobody is hurt');
}

// ---------- the seasons ----------
{
  const on=month=>seasonOf(new Date(2027,month,15));
  assert.deepEqual([11,0,1,2,5,8,10].map(on),['winter','winter','winter','spring','summer','autumn','autumn']);
  // A leaf-green dot takes the season; summer leaves the sheet as drawn, and the animals are never dressed.
  const leaves=(name,season)=>{const data=Uint8ClampedArray.from([116,163,52,255]);dressPixels(data,1,1,name,season);return [...data];};
  assert.deepEqual(leaves('oak','summer'),[116,163,52,255]);
  assert.ok(leaves('oak','winter')[2]>200,'snow on the crown');
  assert.ok(leaves('oak','autumn')[0]>leaves('oak','autumn')[1],'turned');
  assert.deepEqual(leaves('pine','autumn'),[116,163,52,255],'pines keep their green');
  assert.deepEqual(leaves('deer0','winter'),[116,163,52,255]);
}
// ---------- the south road and Thistledown ----------
{
  const reached=valeReach(),battle=await vale(),[aria]=battle.actors;
  assert.ok(reached.has('128:216'),'the town can be walked to from the Driftwood');
  assert.equal(walkable(128,221),false,'the well is in the way, as a well should be');
  stand(aria,128,217);
  const news=valeMoved(battle,valeMap,aria,{random:fixed(0),squares:30,now:90_000_000});
  assert.equal(news.meeting,undefined,'nothing comes hunting on the green');
  assert.ok(news.places.some(place=>place.name==='Thistledown'),'the town is found by walking into it');
  stand(aria,131,216);
  assert.ok(ids(valeCard(battle,valeMap,aria)).includes('vale|travel|driftwood'),'its signpost points home');
  const post=WAYPOSTS.find(entry=>entry.id==='driftwood');
  stand(aria,post.x,post.z+1);
  assert.ok(ids(valeCard(battle,valeMap,aria)).includes('vale|travel|thistledown'),'and home points back once you have been');
  const fresh=await vale();stand(fresh.actors[0],post.x,post.z+1);
  assert.ok(!ids(valeCard(fresh,valeMap,fresh.actors[0])).includes('vale|travel|thistledown'),'not before');
}
console.log('wilds ok');
