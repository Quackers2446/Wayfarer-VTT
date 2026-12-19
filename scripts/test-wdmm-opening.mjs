import assert from "node:assert/strict";
import "../dist/adventure-effects.mjs";
import {advanceTime,applyDamage,canSee,canStand,condition,endInitiative,exploreToken,incapacitated,makeActor,newBattle,placeToken,previewMovement,repeatConditionSaves,rollStrike,startInitiative} from "../dist/combat.mjs";
import {adventureFeatures,discoverAdventureProps,toggleAdventureDoor} from "../dist/adventure-props.mjs";
import {sceneLighting,sceneLightSources} from "../dist/adventure-lighting.mjs";
import {adventurePointCell,normalizedMapPoint} from "../dist/adventure-projection.mjs";
import {cellCenter} from "../dist/map-grid.mjs";
import {runAdventureHooks} from "../dist/adventure-triggers.mjs";
import {GRELL_AREA,HARRIA_AREA,UNDERTAKERS_TABLE_AREA,UNDERTAKERS_ALARM,UNDERTAKERS_WARNED,WELL_ROPE,WDMM_PLAYER_BOUNDS,isDungeonOpening,undermountainEntryMap} from "../dist/adventure-library/wdmm/dungeon-level.mjs";
import {populateUndermountainLevel} from "../dist/adventure-library/wdmm/level-1-defaults.mjs";
import {WATCH_POST_WARNING,seedUndermountainSentries} from "../dist/undermountain-opening.mjs";
import {useRechargeAbility} from "../dist/enemy-ai-roles.mjs";
import {getWallData,mapFloor} from "../dist/map-walls.mjs";
import {refreshUndermountainScenery,upgradeOpenedRoom,upgradeUndermountainOpening} from "../dist/room-upgrades.mjs";
import {moduleMaps,regionAt,regionCells} from "../dist/encounters.mjs";
import {engageEnemy} from "../dist/exploration.mjs";
import {alignUndermountainFallback} from "../dist/undermountain-artwork.mjs";
import {exploredCells,hasExplored} from "../dist/fog-memory.mjs";
import {sceneRestStatus} from "../dist/rest-manager.mjs";
import {collectWellAscent,expeditionStateForParties,hubActions,hubDepartureActions,runHubAction,seedYpHubScene,ypDefaultMap} from "../dist/hub-quests.mjs";
import {commitRoomState,roomBattle,travelExpedition} from "../dist/room-state.mjs";
import {tavernWallet} from "../dist/tavern-life.mjs";
import {takeLoot} from "../dist/world-interactions.mjs";
import {chooseParley,sceneParley} from "../dist/parley-engine.mjs";
import {observeExplorationStep} from "../dist/stealth-engine.mjs";

globalThis.document = {addEventListener() {}};
const {populateScene}=await import("../dist/scene-populate.mjs");
const {applyMapTemplate,captureTemplateFromBattle,previewBattleFromTemplate}=await import("../dist/map-templates.mjs");

const hubMap=ypDefaultMap();
const battle=newBattle();
const hero=makeActor({id:"delver",side:"party",partyId:"party-1",x:20,y:13,darkvision:60,hp:4,maxHp:20,currency:{gp:3}});
const friend=makeActor({id:"friend",side:"party",partyId:"party-1",x:10,y:14,currency:{gp:8}});
const rival=makeActor({id:"rival",side:"party",partyId:"party-2",x:20,y:14,currency:{gp:7}});
battle.actors.push(hero,friend,rival);
seedYpHubScene(hubMap,battle);
const trail={id:crypto.randomUUID(),mode:"separate",partyIds:["party-1"]};
battle.story={hub:{quest:"active",ready:true},hubExpeditions:{"party-1":trail}};
const options={hubSessionId:crypto.randomUUID(),roster:battle.actors};
const descend="descend-undermountain", ascend="ascend-undermountain";

assert.ok(!hubActions(battle,hubMap,friend,options).some(action=>action.id===descend),"First descent is at the winch");
assert.match(hubActions(battle,hubMap,hero,options).find(action=>action.id===descend).label,/2 gp/);
hero.currency={gp:1};
assert.throws(()=>runHubAction(descend,battle,hubMap,hero,options),/2 gp/);
assert.deepEqual(Object.keys(battle.story.hubExpeditions),["party-1"]);
hero.currency={gp:3};
const opened=runHubAction(descend,battle,hubMap,hero,options);
assert.ok(isDungeonOpening(opened.travelExpedition));
assert.notEqual(opened.plan.id,trail.id);
assert.deepEqual(battle.story.hubExpeditions["party-1"],trail);
assert.equal(tavernWallet(hero),300,"The descent fare is saved only in the newly opened expedition");
assert.equal(tavernWallet(friend),800);
assert.equal(tavernWallet(rival),700);
assert.ok(hubDepartureActions(battle,hubMap,hero,{...options,partyPanel:true}).some(action=>action.label==="Open Undermountain"));
assert.equal(runHubAction(descend,battle,hubMap,hero,{...options,partyPanel:true}).plan.id,opened.plan.id);
assert.equal(tavernWallet(hero),300,"Reopening does not take a fare in the tavern");

const route=travelExpedition(expeditionStateForParties(commitRoomState(null,hubMap,battle),opened.plan,"WDMM"),opened.travelExpedition);
const map=route.currentMap, below=roomBattle(route);
{
  const regions=map.regions.filter(region=>/^[0-9a-f]{3}$/.test(region.id) && region.id!=='0a2');
  assert.equal(new Set(regions.map(region=>region.id)).size,71);
  assert.deepEqual(regions.filter(region=>region.id==='04f').map(region=>region.key),['04f','04f:2']);
  for (const region of regions) {
    assert.ok(region.entry.entries[0].entries[0].length>20,region.id);
    assert.ok(regionCells(map,region).some(({x,y})=>mapFloor(map,x,y) &&
      regionAt(map,...cellCenter(map,{x,y}))?.key===region.key),region.key);
  }
  assert.equal(mapFloor(map,93,168),true,'The corridor outside the Map Room has walkable cells');

  const walls=structuredClone(map.wallData);
  walls.walls.push({x1:95,y1:168,x2:95,y2:170});
  const fresh=newBattle();
  await applyMapTemplate(map,fresh,{version:1,wallData:walls,actors:[],features:[]});
  await populateScene(map,fresh);
  assert.deepEqual(fresh.wallData.walls,walls.walls,'Published walls survive the default seed');
  assert.equal(fresh.actors.length,126);
  assert.equal(fresh.actors.filter(actor=>actor.x!=null).length,93);
  assert.equal(fresh.actors.filter(actor=>actor.origin==='0d2').length,19);
  assert.equal(fresh.unplacedScene,undefined);
  assert.equal(fresh.actors.some(actor=>actor.origin==='047' || actor.origin==='040'),false,'Opening encounter triggers own the Grells and ooze');
  assert.equal(fresh.features.length,29);
  const harria=fresh.actors.find(actor=>actor.name==='Harria Valashtar');
  const golem=fresh.actors.find(actor=>actor.statName==='Flesh Golem');
  const table=fresh.actors.filter(actor=>actor.origin===UNDERTAKERS_TABLE_AREA);
  const disguises=actor=>actor.origin===HARRIA_AREA || actor.origin===UNDERTAKERS_TABLE_AREA;
  assert.equal(harria.statName,'Bandit Captain');
  assert.deepEqual([harria.x,harria.y,golem.x,golem.y],[40,65,40,63]);
  assert.ok(condition(harria,'Asleep')?.startingSleep);
  assert.equal(golem.swings,2);
  assert.equal(table.filter(actor=>actor.statName==='Bandit').length,5);
  const double=table.find(actor=>actor.statName==='Doppelganger');
  assert.equal(double.name,'Undertaker 6');
  assert.equal(double.tokenArt,table[0].tokenArt);
  for (const actor of fresh.actors.filter(disguises)) {
    assert.equal(regionAt(map,...cellCenter(map,actor))?.id,actor.origin);
  }

  const catalog=captureTemplateFromBattle(fresh);
  assert.equal(catalog.wdmmPopulationVersion,map.roomContentVersion);
  const preview=await previewBattleFromTemplate(map,catalog);
  assert.equal(preview.actors.length,93,'Published default creatures reload with no archive');
  assert.ok(preview.actors.every(actor=>actor.attacks.length || actor.statName==='Shrieker'));
  assert.equal(preview.wdmmPopulationVersion,map.roomContentVersion);
  const previewHarria=preview.actors.find(actor=>actor.name===harria.name);
  const previewGolem=preview.actors.find(actor=>actor.statName===golem.statName);
  const visitor=makeActor({id:'room-scout',name:'Scout',side:'party',x:40,y:62,hp:30,maxHp:30});
  preview.actors.push(visitor);
  assert.ok(condition(previewHarria,'Asleep')?.startingSleep,'Studio retains the starting sleep condition');
  engageEnemy(preview,map,visitor,previewGolem,false,()=>.5,{surprise:false});
  assert.ok(preview.order.includes(previewHarria.id));
  assert.equal(condition(previewHarria,'Asleep'),undefined,'The fight with the guard wakes Harria');
  const edited=newBattle();
  await applyMapTemplate(map,edited,{...catalog,actors:[],features:[],markers:[]});
  await populateScene(map,edited);
  assert.ok(edited.actors.every(actor=>actor.x==null && actor.wdmmEncounter),'A newer template can deliberately remove placed default actors');
  assert.deepEqual(edited.features,[],'A newer template can deliberately remove default features');

  const versionOneMap={...map,roomContentVersion:1};
  const customBandit={...structuredClone(table[0]),id:'custom-bandit',name:'Custom bandit',hp:3};
  const versionOneCatalog={...catalog,wdmmPopulationVersion:1,features:[],markers:[],actors:[customBandit]};
  const oldTemplate=newBattle();
  await applyMapTemplate(map,oldTemplate,versionOneCatalog);
  await populateScene(map,oldTemplate);
  assert.equal(oldTemplate.actors.length,75,'Earlier Studio templates acquire only the newly authored cast');
  assert.equal(oldTemplate.actors.find(actor=>actor.name===customBandit.name).hp,3);
  assert.equal(oldTemplate.features.length,6,'Earlier templates receive only newer room features');
  assert.ok(oldTemplate.features.some(feature=>feature.name==='Petrified figures'));

  const versionOneBattle={...newBattle(),wdmmPopulationVersion:1,sceneReady:true,wallData:walls,actors:[customBandit]};
  const versionOneSave=commitRoomState(null,versionOneMap,versionOneBattle);
  const upgradedCast=await upgradeOpenedRoom({revision:1,state:versionOneSave,map:versionOneMap},()=>({revision:2}));
  assert.equal(upgradedCast.state.battle.actors.length,75);
  assert.deepEqual(upgradedCast.state.battle.actors[0],versionOneSave.battle.actors[0]);
  assert.deepEqual(upgradedCast.state.battle.wallData,walls);
  assert.deepEqual(upgradedCast.state.battle.features.map(feature=>feature.name),oldTemplate.features.map(feature=>feature.name));

  const oldMap={...map,regions:map.regions.slice(0,9),floorRows:{110:[[82,89]]}};
  delete oldMap.roomContentVersion;
  const previous=commitRoomState(null,oldMap,{...newBattle(),sceneReady:true,wallData:walls,
    actors:[makeActor({id:'saved-pc',name:'Delver',side:'party',x:93,y:168,hp:5,maxHp:22,currency:{gp:7}})],
    story:{visited:['035'],discoveries:[{key:map.key+':035',name:'Entry Well'}]},
    sceneProps:{[map.key]:{'north-stonework':{discovered:true,state:'open'}}},
  });
  previous.battle.wallData.doors[0].state='open';
  const concurrent=structuredClone(previous);
  concurrent.battle.actors[0].hp=4;
  let writes=0;
  const upgraded=await upgradeOpenedRoom({revision:5,state:previous,map:oldMap},(revision)=> {
    writes++;
    return revision===5 ? {revision:6,state:concurrent} : {revision:7};
  });
  assert.equal(writes,2);
  assert.equal(upgraded.revision,7);
  assert.equal(upgraded.state.currentMap.roomContentVersion,map.roomContentVersion);
  assert.deepEqual(upgraded.state.battle.wallData,concurrent.battle.wallData);
  assert.deepEqual(upgraded.state.battle.sceneProps,concurrent.battle.sceneProps);
  assert.equal(upgraded.state.world.maps[map.key].environment.wdmmPopulationVersion,map.roomContentVersion);
  const savedBattle=roomBattle(upgraded.state);
  const returning=savedBattle.actors.find(actor=>actor.id==='saved-pc');
  assert.deepEqual([returning.x,returning.y,returning.hp,returning.currency.gp],[93,168,4,7]);
  assert.equal(savedBattle.actors.length,127);
  exploreToken(savedBattle,returning,92,168,upgraded.map);
  const mapRoom=regionAt(upgraded.map,...cellCenter(upgraded.map,returning));
  assert.equal(mapRoom.entry.name,'37. Map Room');
  assert.match(mapRoom.entry.entries[0].entries[0],/carved into the west wall/);
  const axe=savedBattle.markers.find(marker=>marker.id==='wdmm:073:embedded-axe');
  placeToken(savedBattle,returning,axe.x,axe.y,upgraded.map);
  takeLoot(savedBattle,returning,axe,upgraded.map);
  assert.equal(returning.items.find(item=>item.name==='Handaxe').quantity,1);
  const rejoined=JSON.parse(JSON.stringify(commitRoomState(upgraded.state,upgraded.map,savedBattle)));
  await upgradeOpenedRoom({revision:8,state:rejoined,map:upgraded.map},()=>assert.fail('The default population must not reapply'));
  assert.equal(rejoined.battle.markers.find(marker=>marker.id===axe.id).items[0].quantity,0);
}

{
  const versionThreeMap={...map,roomContentVersion:3};
  const oldBattle=newBattle();
  await populateUndermountainLevel(versionThreeMap,oldBattle);
  const getNest=battle=>battle.markers.find(marker=>marker.id==='wdmm:076:nest-treasure');
  const nest=getNest(oldBattle);
  nest.items=nest.items.filter(item=>item.name!=='Pouch').map(({valueCp,...item})=>item);
  oldBattle.sceneReady=true;
  const original=commitRoomState(null,versionThreeMap,oldBattle);
  const refreshed=await upgradeOpenedRoom({revision:3,state:original,map:versionThreeMap},()=>({revision:4}));
  const newNest=getNest(refreshed.state.battle);
  assert.equal(newNest.items.find(item=>item.name==='Pouch').quantity,2);
  assert.equal(newNest.items.find(item=>item.name==='Flute').valueCp,200);
  assert.equal(newNest.items.find(item=>item.name.includes('necklace')).valueCp,25000);
  assert.deepEqual(newNest.lootCurrency,{gp:21,sp:14,cp:29});

  const taken=JSON.parse(JSON.stringify(original));
  const partiallyLooted=getNest(taken.battle);
  partiallyLooted.items.find(item=>item.name==='Flail').quantity=0;
  partiallyLooted.lootCurrency.gp=0;
  const afterPartial=await upgradeOpenedRoom({revision:3,state:taken,map:versionThreeMap},()=>({revision:4}));
  const remaining=getNest(afterPartial.state.battle);
  assert.equal(remaining.items.find(item=>item.name==='Flail').quantity,0);
  assert.equal(remaining.lootCurrency.gp,0);
  assert.equal(remaining.items.some(item=>item.name==='Pouch'),false,'Migration never adds items to a disturbed cache');
  await upgradeOpenedRoom(afterPartial,()=>assert.fail('Reopening cannot import these stashes again'));
}

{
  const v2Map={...map,roomContentVersion:2};
  const savedCast=newBattle();
  await populateUndermountainLevel(v2Map,savedCast);
  const removed=savedCast.actors.find(actor=>actor.origin==='0d2');
  savedCast.actors=savedCast.actors.filter(actor=>actor!==removed);
  const captain=savedCast.actors.find(actor=>actor.name==='Harria Valashtar');
  captain.hp=12;
  savedCast.sceneReady=true;
  const old=commitRoomState(null,v2Map,savedCast);
  const result=await upgradeOpenedRoom({revision:1,state:old,map:v2Map},()=>({revision:2}));
  assert.equal(result.state.battle.actors.find(actor=>actor.id===captain.id).hp,12);
  assert.equal(result.state.battle.actors.some(actor=>actor.id===removed.id),false);
  assert.equal(result.state.battle.actors.length,125);
  assert.ok(Buffer.byteLength(JSON.stringify(result.state)) < 768*1024,'The expanded floor fits the room payload limit');
  await upgradeOpenedRoom(result,()=>assert.fail('Version 3 rejoin must not reseed the level'));
}

{
  const baseline=newBattle();
  await populateScene(map,baseline);
  for (const [area,name,count] of [
    ['04c','Bandit Captain',1],['04c','Bandit',2],['04c','Doppelganger',1],
    ['04f','Bandit',4],['04f','Doppelganger',1],['090','Goblin',9],['0b1','Air Elemental',1],
    ['0b2','Wererat',1],['0b9','Wererat',1],['0b9','Giant Rat',10],['0c2','Grick Alpha',1],['0ce','Shrieker',1],
  ]) assert.equal(baseline.actors.filter(actor=>actor.origin===area && actor.statName===name && actor.x!=null).length,count,area+' '+name);
  assert.equal(baseline.actors.filter(actor=>actor.origin==='090' && condition(actor,'Asleep')).length,9);
  assert.ok(baseline.actors.filter(actor=>actor.origin==='04f' && actor.statName==='Bandit').every(actor=>condition(actor,'Asleep')?.startingSleep));
  const scoutAt=(x,y,record={})=>{
    const state=structuredClone(baseline);
    const actor=makeActor({id:'floor-scout',name:'Scout',side:'party',x,y,hp:70,maxHp:70,darkvision:60,...record});
    state.actors.push(actor);
    return {state,actor};
  };
  const remaining=(state,key)=>state.actors.filter(actor=>actor.wdmmEncounter===key && actor.x==null);
  const triggered=(state,key)=>state.actors.filter(actor=>actor.wdmmEncounter===key && actor.x!=null);
  {
    const {state,actor}=scoutAt(86,110);
    const original=state.actors.filter(guard=>['04c','04f'].includes(guard.origin) || guard.name==='Well Lookout');
    runAdventureHooks('ready',state,map,{actor});
    runAdventureHooks('ready',state,map,{actor});
    assert.equal(original.length,10);
    assert.ok(original.every(guard=>regionAt(map,...cellCenter(map,guard))?.id==='049' && !condition(guard,'Asleep')));
    assert.equal(state.actors.length,127,'The alert moves the existing cast');
  }
  for (const [key,x,y,name,count,side] of [
    ['basilisk-corpse',96,74,'Giant Centipede',2,'hostile'],['glossy-statue',100,92,'Black Pudding',1,'hostile'],
    ['kelim-closet',135,141,'Spy',1,'neutral'],['map-room-pit',89,167,'Revenant',1,'neutral'],
    ['golden-spear',111,177,'Mimic',1,'hostile'],['stone-box',79,44,'Sahuagin Baron',1,'hostile'],
  ]) {
    const {state,actor}=scoutAt(x,y,{ability:{str:5}});
    const action='wdmm:'+key;
    assert.equal(remaining(state,key).length,count,key);
    if (key==='basilisk-corpse') assert.ok(!state.markers.some(marker=>marker.id==='wdmm:07b:driftglobe'));
    assert.ok(runAdventureHooks('actions',state,map,{actor}).flat().some(entry=>entry.id===action),key);
    assert.ok(runAdventureHooks('use',state,map,{actor,action,random:()=>.99}).length,key);
    const placed=triggered(state,key);
    assert.equal(placed.length,count,key);
    assert.ok(placed.every(creature=>creature.statName===name && creature.side===side),key);
    assert.equal(Boolean(state.round),side==='hostile',key);
    if (key==='basilisk-corpse') assert.equal(state.markers.filter(marker=>marker.id==='wdmm:07b:driftglobe').length,1);
    if (state.round) endInitiative(state);
    const rejoined=JSON.parse(JSON.stringify(commitRoomState(null,map,state))).battle;
    assert.equal(runAdventureHooks('use',rejoined,map,{actor:rejoined.actors.find(a=>a.id===actor.id),action}).length,0,key);
    assert.equal(triggered(rejoined,key).length,count,key);
  }
  {
    const {state,actor}=scoutAt(40,182,{passivePerception:14});
    runAdventureHooks('step',state,map,{actor,random:()=>.5});
    assert.equal(triggered(state,'clean-tunnel').length,1);
    assert.ok(condition(actor,'Surprised'));
    const aware=scoutAt(40,182,{passivePerception:15});
    runAdventureHooks('step',aware.state,map,{actor:aware.actor,random:()=>.5});
    assert.equal(condition(aware.actor,'Surprised'),undefined);
  }
  {
    const {state,actor}=scoutAt(33,116);
    runAdventureHooks('step',state,map,{actor,random:()=>.5});
    const shades=triggered(state,'mirror-shadows');
    assert.equal(shades.length,2);
    assert.ok(shades.every(shade=>shade.name==='Scout’s reflection' && shade.creatureType==='construct'));
    endInitiative(state);
    advanceTime(state,60);
    assert.equal(triggered(state,'mirror-shadows').length,0);
  }
  {
    const {state,actor}=scoutAt(126,191);
    assert.equal(runAdventureHooks('step',state,map,{actor,random:()=>.5}).length,0);
    actor.spellLights=[{bright:20,dim:40,expires:600}];
    runAdventureHooks('step',state,map,{actor,random:()=>.5});
    assert.equal(triggered(state,'ceiling-stirges').length,20);
    assert.equal(state.order.filter(id=>id.includes(':stirge:')).length,20);
  }
  {
    const {state,actor}=scoutAt(44,122);
    const bear=state.actors.find(entry=>entry.origin==='08e' && entry.statName==='Bugbear');
    applyDamage(state,bear,100,'radiant',false,()=>.5,actor,{map});
    assert.equal(triggered(state,'watch-post-devourers').length,1);
    const host=state.actors.find(entry=>entry.origin==='0d1' && entry.statName==='Bugbear');
    applyDamage(state,host,100,'radiant',false,()=>.5,actor,{map});
    assert.equal(triggered(state,'big-ears-devourer').length,0);
    assert.ok(state.actors.find(entry=>entry.wdmmEncounter==='big-ears-devourer')?.escaped);
  }
}
const delver=below.actors.find(actor=>actor.id===hero.id);
assert.equal(below.actors.length,2);
assert.equal(tavernWallet(delver),100);
assert.equal(below.story.hub,undefined,"Undermountain does not inherit the Triboar quest");
assert.equal(sceneLighting(below,map).ambient,"dark");
assert.equal(sceneRestStatus(below,map,delver).policy,"securedRequired");
placeToken(below,delver,84,110,map);
assert.ok(discoverAdventureProps(below,map,delver,20,{active:true}).some(found=>found.id==="adventure:discarded-gear"));
assert.equal(canStand(below,delver,74,114,map),false,"Solid rock stays off the movement grid");
const path=previewMovement(below,delver,65,116,map);
assert.ok(path?.path.some(cell=>cell.y>=118),"The route bends below the rock between the two hallways");
exploreToken(below,delver,65,116,map);
assert.throws(()=>runHubAction(ascend,below,map,delver),/Move closer/);
placeToken(below,delver,WELL_ROPE.x,WELL_ROPE.y,map);
assert.equal(runHubAction(ascend,below,map,delver,options).travelExpedition.module,"YPHub");
const receipt=delver.undermountainAscent;
runHubAction(ascend,below,map,delver,options);
assert.equal(delver.undermountainAscent,receipt);
assert.equal(tavernWallet(delver),100,"The ascent fare is saved only in the tavern");
collectWellAscent(battle,hero,receipt);
collectWellAscent(battle,hero,receipt);
assert.equal(tavernWallet(hero),200,"Retrying the ascent keeps its paid fare");
delete delver.undermountainAscent;
delver.currency={};
assert.match(hubActions(below,map,delver).find(action=>action.id===ascend).label,/on your tab/);
runHubAction(ascend,below,map,delver);
assert.equal(delver.winchDebtGp,1);

console.log("The well descent, party fares, separate expedition reservation, dark landing, discovery, and ascent are verified.");

const legacy=commitRoomState(null,undermountainEntryMap,{
  ...newBattle(),actors:[makeActor({id:"returning",side:"party",x:3,y:4,hp:7,maxHp:20,slots:{1:{current:0,maximum:2}}})],
  explored:["3:4"],sceneProps:{[undermountainEntryMap.key]:{"old-shields":{discovered:true}}},
  story:{visited:["035"],discoveries:[{key:undermountainEntryMap.key+":035",name:"1. Entry Well"}]},
});
const migrated=upgradeUndermountainOpening(legacy);
const oldHero=migrated.battle.actors.find(actor=>actor.id==="returning");
assert.ok(isDungeonOpening(migrated.currentMap));
assert.deepEqual([oldHero.x,oldHero.y,oldHero.hp,oldHero.slots[1].current],[85,110,7,0]);
assert.ok(hasExplored(exploredCells(migrated.battle,migrated.currentMap),85,110));
assert.equal(migrated.battle.sceneProps[migrated.currentMap.key]["old-shields"].discovered,true);
assert.equal(migrated.battle.story.discoveries[0].key,migrated.currentMap.key+":035");
assert.equal(upgradeUndermountainOpening(migrated),migrated);

{
  const [studioMap] = await moduleMaps("WDMM");
  assert.deepEqual(studioMap,map,"Map Studio and the expedition use the same floor with no archive attached");
  assert.deepEqual(alignUndermountainFallback(studioMap,{},studioMap.playerAsset).artworkBounds,WDMM_PLAYER_BOUNDS);
  const artworkId = "a".repeat(64);
  const gridManual = {width:13.25,height:12.9,x:-8.5,y:-4};
  const template = {wallData:structuredClone(map.wallData),artworkId,
    elevation:{ceilingFt:20},grid:{gridOverlay:"tactical",gridManual}};
  const previous = structuredClone(migrated);
  previous.battle.wallData = structuredClone(map.wallData);
  previous.battle.wallData.doors[0].state = "open";
  previous.battle.fogEnabled = true;
  template.wallData.walls.push({x1:85,y1:112,x2:86,y2:112});
  const revised = refreshUndermountainScenery(previous,{template,updatedAt:50});
  assert.deepEqual(revised.battle.actors,previous.battle.actors);
  assert.deepEqual(revised.battle.fogMemory,previous.battle.fogMemory);
  assert.deepEqual(revised.battle.sceneProps,previous.battle.sceneProps);
  assert.equal(revised.battle.fogEnabled,true);
  assert.equal(revised.battle.ceilingFt,20);
  assert.equal(revised.battle.wallData.doors[0].state,"open");
  assert.equal(revised.battle.wallData.walls.length,previous.battle.wallData.walls.length+1);
  assert.equal(revised.world.maps[map.key].environment.templateArtworkId,artworkId);
  const aligned = revised.currentMap;
  assert.deepEqual(revised.world.maps[map.key].alignment,gridManual);
  assert.deepEqual([aligned.size,aligned.cellWidth,aligned.cellHeight,aligned.offsetX,aligned.offsetY],[12.9,13.25,12.9,-8.5,-4]);
  assert.notDeepEqual(aligned.regions[0].points,map.regions[0].points);
  assert.equal(regionAt(aligned,...cellCenter(aligned,{x:84,y:110})).key,"035");
  assert.ok(hasExplored(exploredCells(revised.battle,aligned),85,110));
  assert.deepEqual(sceneLightSources(revised.battle,aligned),sceneLightSources(revised.battle,map));
  assert.deepEqual(adventurePointCell(aligned,normalizedMapPoint(map,84.5,110.5)),{x:84,y:110});
  revised.battle.sceneProps[map.key]["north-stonework"]={discovered:true,state:"open"};
  const secret = getWallData(aligned,revised.battle).doors.find(door=>door.id==="adventure:north-stonework");
  assert.equal(secret?.state,"open");
  assert.deepEqual([secret.x1,secret.y1,secret.x2,secret.y2],[82,106,84,106]);
  assert.notEqual(aligned.offsetX+secret.x1*aligned.cellWidth,map.offsetX+secret.x1*map.cellWidth);
  const reset = refreshUndermountainScenery(revised,{template:{...template,grid:null},updatedAt:70});
  assert.equal(reset.currentMap.offsetX,map.offsetX);
  assert.equal(reset.currentMap.cellWidth,map.cellWidth);
  assert.equal(reset.alignment,null);
  assert.equal(refreshUndermountainScenery(revised,{template,updatedAt:50}),revised);
  const inCombat = {...revised,battle:{...revised.battle,round:1}};
  assert.equal(refreshUndermountainScenery(inCombat,{template,updatedAt:60}),inCombat);
}

{
  const scout=makeActor({id:"door-scout",side:"party",x:83,y:106,darkvision:60,hp:12,maxHp:30});
  const state={...newBattle(),actors:[scout]};
  const door=id=>getWallData(map,state).doors.find(door=>door.id==="adventure:"+id);
  const discover=(score=20)=>discoverAdventureProps(state,map,scout,score,{active:true});
  runAdventureHooks("ready",state,map);
  assert.equal(state.flags[UNDERTAKERS_WARNED],true,"The listener warns the Undertakers when the party arrives");
  assert.ok(!door("north-stonework"));
  assert.ok(!adventureFeatures(state,map).some(feature=>feature.id==="adventure:north-stonework"));
  assert.equal(canSee(state,scout,{x:83,y:105},map),false);
  assert.ok(previewMovement(state,scout,83,105,map)?.cost>5,"A closed well door forces the long route around");
  assert.ok(discover().some(prop=>prop.id==="adventure:north-stonework"));
  assert.equal(door("north-stonework").state,"closed","Discovery keeps the physical barrier until it is opened");
  assert.throws(()=>toggleAdventureDoor(state,map,scout,"adventure:north-stonework"),/no latch/);
  placeToken(state,scout,83,105,map);
  assert.equal(toggleAdventureDoor(state,map,scout,"adventure:north-stonework").state,"open");
  assert.ok(previewMovement(state,scout,83,106,map));

  placeToken(state,scout,66,114,map);
  assert.ok(!discover(1).some(prop=>prop.id==="adventure:dretch-door"));
  placeToken(state,scout,66,113,map);
  assert.ok(discover(1).some(prop=>prop.id==="adventure:dretch-door"),"Recess is obvious from the sword room side");
  assert.equal(toggleAdventureDoor(state,map,scout,"adventure:dretch-door").state,"open");
  assert.ok(previewMovement(state,scout,66,114,map));

  placeToken(state,scout,80,98,map);
  assert.ok(discover().some(prop=>prop.id==="adventure:undertakers-rigged-door"));
  assert.equal(state.flags[UNDERTAKERS_ALARM],undefined,"Finding the door does not disturb the plates");
  assert.equal(toggleAdventureDoor(state,map,scout,"adventure:undertakers-rigged-door").state,"open");
  assert.equal(state.flags[UNDERTAKERS_ALARM],true);
  for(let count=0;count<2;count++) toggleAdventureDoor(state,map,scout,"adventure:undertakers-rigged-door");
  assert.equal(state.story.discoveries.filter(entry=>entry.name==="Breaking pottery").length,1);

  placeToken(state,scout,62,117,map);
  assert.ok(!previewMovement(state,scout,62,118,map));
  assert.ok(discover().some(prop=>prop.id==="adventure:nalfeshnee-door"));
  assert.equal(toggleAdventureDoor(state,map,scout,"adventure:nalfeshnee-door").state,"open");
  assert.ok(previewMovement(state,scout,71,128,map),"The passage connects to the actual Slanted Room");
  placeToken(state,scout,66,129,map);
  assert.match(runAdventureHooks("approach",state,map,{actor:scout,random:()=>.8})[0].status,/ooze/);
  const ooze=state.actors.find(actor=>actor.name==="Psychic Gray Ooze");
  const ally=makeActor({id:"ooze-test-ally",side:"party",x:65,y:129,hp:30,maxHp:30});
  state.actors.push(ally);
  const crush=useRechargeAbility(state,map,ooze,[scout,ally],()=>.8);
  assert.equal(crush.ability.name,"Psychic Crush");
  assert.equal(crush.victims.length,1);
  assert.equal(crush.cells.size,1);
  assert.equal(runAdventureHooks("approach",state,map,{actor:scout}).length,0,"One ooze per room");
  const reloaded=JSON.parse(JSON.stringify(commitRoomState(null,map,state)));
  assert.equal(getWallData(reloaded.currentMap,roomBattle(reloaded)).doors.find(door=>door.id==="adventure:nalfeshnee-door").state,"open");
}

{
  const oldMap={...map,wallData:{manual:true,walls:[{x1:82,y1:106,x2:83,y2:106}],doors:[]}};
  delete oldMap.layoutVersion;
  const state=commitRoomState(null,oldMap,{...newBattle(),
    actors:[makeActor({id:"saved-delver",side:"party",x:83,y:109,hp:5,maxHp:28,slots:{1:{current:0,maximum:3}}})],
    wallData:{...oldMap.wallData,walls:[...oldMap.wallData.walls,{x1:87,y1:107,x2:88,y2:107}]},
    sceneProps:{[oldMap.key]:{"north-stonework":{discovered:true}}},
    flags:{[WATCH_POST_WARNING]:true},
  });
  const upgraded=upgradeUndermountainOpening(state), active=roomBattle(upgraded);
  assert.equal(upgraded.currentMap.layoutVersion,map.layoutVersion);
  assert.deepEqual(active.actors.map(actor=>[actor.x,actor.y,actor.hp,actor.slots[1].current]),[[83,109,5,0]]);
  assert.equal(active.flags[WATCH_POST_WARNING],true);
  assert.ok(getWallData(upgraded.currentMap,active).doors.some(door=>door.id==="adventure:north-stonework"));
  assert.ok(active.wallData.walls.some(wall=>wall.x1===87 && wall.y1===107),"Existing Studio edits survive");
  assert.equal(upgradeUndermountainOpening(upgraded),upgraded);
}

function sentryScene({darkvision=60,passive=20}={}) {
  const scout=makeActor({id:"sentry-test-scout",side:"party",partyId:"party-1",sceneKey:map.key,x:65,y:116,
    hp:32,maxHp:32,darkvision,passivePerception:passive,initiative:40});
  const state={...newBattle(),actors:[scout]};
  seedUndermountainSentries(state,map);
  seedUndermountainSentries(state,map);
  assert.equal(state.actors.filter(actor=>actor.wdmmSentry).length,2);
  assert.equal(state.actors.filter(actor=>actor.statName==="Intellect Devourer" && actor.x==null).length,2);
  return {state,scout};
}
{
  const {state,scout}=sentryScene();
  const [result]=runAdventureHooks("approach",state,map,{actor:scout,random:()=>.1});
  assert.match(result.status,/southern passage/);
  assert.ok(state.round);
  const guard=state.actors.find(actor=>actor.wdmmSentry);
  assert.equal(guard.fleeing,true);
  applyDamage(state,guard,100,"force",false,()=>.1,scout,{map});
  const familiar=state.actors.find(actor=>actor.id===guard.id+":devourer");
  assert.ok(Number.isInteger(familiar.x));
  assert.ok(state.order.includes(familiar.id));
  assert.equal(state.flags?.[WATCH_POST_WARNING],undefined,"Defeating a sentry does not raise the alarm");
}
{
  const {state,scout}=sentryScene({darkvision:0,passive:1});
  runAdventureHooks("approach",state,map,{actor:scout,random:()=>.99});
  assert.equal(state.round,0);
  assert.equal(state.flags[WATCH_POST_WARNING],true);
  assert.ok(state.actors.filter(actor=>actor.wdmmSentry).every(actor=>actor.escaped));
  assert.equal(runAdventureHooks("approach",state,map,{actor:scout}).length,0);
}
console.log("The corridor, secret doors, one-way latch, trapped passage, ooze, save upgrades, and sentry encounters are verified.");

{
  const scout=makeActor({id:"grell-scout",name:"Delver",side:"party",x:53,y:110,hp:80,maxHp:80,darkvision:60});
  const state={...newBattle(),actors:[scout]};
  const oldRows=Object.fromEntries(Object.entries(map.floorRows).map(([row,spans])=>
    [row,spans.filter(([,last])=>last>=52).map(([first,last])=>[Number(row)<102 ? Math.max(first,52) : first,last])]));
  const oldMap={...map,layoutVersion:2,floorRows:oldRows,regions:map.regions.filter(region=>region.id!==GRELL_AREA)};
  const saved=commitRoomState(null,oldMap,state);
  assert.equal(previewMovement(saved.battle,scout,27,96,oldMap),null);
  const upgraded=upgradeUndermountainOpening(saved);
  const active=roomBattle(upgraded), delver=active.actors.find(actor=>actor.id===scout.id);
  assert.equal(upgraded.currentMap.layoutVersion,map.layoutVersion);
  assert.deepEqual([delver.x,delver.y,delver.hp],[53,110,80]);
  assert.ok(previewMovement(active,delver,27,96,map).path.some(({x,y})=>x<40 && y>=100 && y<=101));
  assert.equal(canStand(active,delver,26,93,map),false,"Bone columns occupy the mapped cells");

  exploreToken(active,delver,27,96,map);
  assert.deepEqual([delver.x,delver.y],[30,99],"The encounter interrupts a movement command at the room entrance");
  const grells=active.actors.filter(actor=>actor.origin===GRELL_AREA);
  assert.equal(grells.length,2);
  assert.ok(grells.every(actor=>active.order.includes(actor.id) && actor.loot.length===0));
  assert.deepEqual(grells.map(({x,y})=>[x,y]),[[24,90],[33,94]]);

  const rejoined=roomBattle(JSON.parse(JSON.stringify(commitRoomState(upgraded,map,active))));
  endInitiative(rejoined);
  for(const grell of rejoined.actors.filter(actor=>actor.origin===GRELL_AREA)) grell.dead=true;
  const returning=rejoined.actors.find(actor=>actor.id===scout.id);
  assert.equal(runAdventureHooks("step",rejoined,map,{actor:returning}).length,0);
  assert.equal(rejoined.actors.filter(actor=>actor.origin===GRELL_AREA).length,2,"Returning keeps defeated Grells defeated");
}

{
  const scout=makeActor({id:"watchful-delver",name:"Delver",side:"party",x:25,y:91,hp:80,maxHp:80,
    darkvision:60,skillBonuses:{perception:21}});
  const state={...newBattle(),actors:[scout]};
  assert.match(runAdventureHooks("step",state,map,{actor:scout,random:()=>.8})[0].status,/spot a grell/);
  const north=state.actors.find(actor=>actor.id==="wdmm:grell:north");
  const east=state.actors.find(actor=>actor.id==="wdmm:grell:east");
  assert.ok(!condition(north,"Hidden"));
  assert.ok(condition(east,"Hidden"),"The blocked alcove stays hidden even on a high Perception roll");

  const attacker={...north,initiative:30};
  const target=makeActor({id:"venom-target",name:"Delver",side:"party",x:24,y:91,hp:80,maxHp:80});
  const combat={...newBattle(),actors:[attacker,target]};
  startInitiative(combat,()=>.5,undefined,map);
  assert.ok(canSee(combat,attacker,target,map),"The Grell can sense prey in the dark");
  const rolls=[.7,.7,.3,.0];
  rollStrike(combat,attacker,target,attacker.attacks[0],{map},()=>rolls.shift() ?? 0);
  assert.ok(condition(target,"Poisoned") && incapacitated(target),"A failed save makes tentacle venom paralyzing");
  repeatConditionSaves(combat,target,"end",()=>.99);
  assert.ok(!condition(target,"Poisoned") && !incapacitated(target),"A successful repeat save ends both effects");
}

{
  const scout=makeActor({id:"escaping-delver",name:"Delver",side:"party",x:31,y:99,hp:80,maxHp:80});
  const pursuer=makeActor({id:"pursuer",name:"Pursuer",x:31,y:100,hp:10});
  const state={...newBattle(),actors:[scout,pursuer]};
  startInitiative(state,()=>.5,undefined,map);
  const combatId=state.combatId;
  runAdventureHooks("step",state,map,{actor:scout,random:()=>.8});
  assert.equal(state.combatId,combatId,"Entering during combat keeps the current initiative");
  assert.equal(state.order.filter(id=>id.startsWith("wdmm:grell:")).length,2);
  assert.equal(runAdventureHooks("step",state,map,{actor:scout}).length,0,"Further steps do not interrupt the same fight");
}
console.log("Area 5 route, movement interruption, separate Grell detection, venom, and saved encounter state verified.");

{
  const delver=makeActor({id:'toll-payer',side:'party',x:66,y:91,hp:40,maxHp:40,darkvision:60,currency:{gp:27}});
  const ally=makeActor({id:'toll-ally',side:'party',x:65,y:91,hp:40,maxHp:40,darkvision:60});
  const state={...newBattle(),actors:[delver,ally],flags:{[UNDERTAKERS_WARNED]:true}};
  await populateUndermountainLevel(map,state);
  runAdventureHooks('ready',state,map);
  const uktarl=state.actors.find(actor=>actor.name==='Uktarl Krannoc');
  assert.match(runAdventureHooks('step',state,map,{actor:delver})[0].status,/toll/);
  assert.equal(sceneParley(state,map,'party-1').entry.actorId,delver.id);
  assert.equal(state.round,0);
  const refused=structuredClone(state);
  chooseParley(refused,map,refused.actors[0],'refuse','local',()=>.5);
  assert.ok(refused.round && refused.order.includes(uktarl.id),'Refusing starts the bandit encounter');

  const bluff=structuredClone(state);
  chooseParley(bluff,map,bluff.actors[0],'study','local',()=>.96);
  assert.equal(sceneParley(bluff,map,'party-1').entry.node,'exposed','DC 14 Insight exposes the disguises');
  chooseParley(bluff,map,bluff.actors[0],'challenge','local',()=>.96);
  assert.equal(sceneParley(bluff,map,'party-1').entry.node,'admitted');
  assert.equal(bluff.actors[0].currency.gp,27);

  const penniless=structuredClone(state);
  penniless.actors[0].currency={gp:19};
  assert.throws(()=>chooseParley(penniless,map,penniless.actors[0],'pay'),/enough coin/);
  assert.equal(sceneParley(penniless,map,'party-1').entry.node,'demand');
  const movedAway=structuredClone(state);
  Object.assign(movedAway.actors[0],{x:86,y:110});
  assert.throws(()=>chooseParley(movedAway,map,movedAway.actors[0],'pay'),/within sight/);

  chooseParley(state,map,delver,'pay');
  assert.equal(delver.currency.gp,7,'The speaker pays for two living party characters');
  const reload=roomBattle(JSON.parse(JSON.stringify(commitRoomState(null,map,state))));
  const returned=reload.actors.find(actor=>actor.id===delver.id);
  const captain=reload.actors.find(actor=>actor.id===uktarl.id);
  assert.equal(sceneParley(reload,map,'party-1').entry.node,'admitted');
  captain.vision={range:30,angle:360};
  assert.equal(observeExplorationStep(reload,map,returned),null,'A paid party may pass the sentries');
  assert.throws(()=>chooseParley(reload,map,returned,'pay'),/no longer available/);

  const other=makeActor({id:'non-guard-threat',name:'Other threat',x:65,y:92,hp:16,side:'hostile'});
  reload.actors.push(other);
  assert.ok(engageEnemy(reload,map,returned,other,false,()=>.5));
  assert.ok(!reload.order.includes(captain.id),'Paid guards stay out of unrelated combat');
  endInitiative(reload);
  assert.ok(engageEnemy(reload,map,returned,captain,false,()=>.5));
  assert.equal(reload.flags['party-1:wdmm_undertakers_toll_broken'],true);
}

{
  const oldMap=structuredClone(map);
  oldMap.layoutVersion=3;
  const isRefugePin=wall=>wall.x1===66 && wall.x2===66 && [64,72].includes(wall.y1) && wall.y2===wall.y1+2;
  oldMap.wallData.walls=oldMap.wallData.walls.filter(wall=>!isRefugePin(wall));
  const oldWalls=structuredClone(oldMap.wallData);
  oldWalls.walls.push({x1:95,y1:168,x2:95,y2:170});
  const partyMember=makeActor({id:'saved-refuge-scout',side:'party',x:65,y:72,hp:12,maxHp:30});
  const old=commitRoomState(null,oldMap,{...newBattle(),actors:[partyMember],wallData:oldWalls,sceneReady:true});
  const upgraded=upgradeUndermountainOpening(old);
  const active=refreshUndermountainScenery(upgraded,{template:{wallData:oldWalls},updatedAt:1});
  assert.equal(active.battle.wallData.walls.filter(isRefugePin).length,2,'Existing templates receive both refuge pins');
  assert.ok(active.battle.wallData.walls.some(wall=>wall.x1===95 && wall.y1===168 && wall.y2===170));
  const returning=active.battle.actors[0];
  assert.deepEqual([returning.x,returning.y,returning.hp],[65,72,12]);
}

for (const [id,north] of [['refuge-north',64],['refuge-middle',72]]) {
  const scout=makeActor({id:'refuge-scout',side:'party',x:65,y:north,hp:40,maxHp:40,darkvision:60});
  const state={...newBattle(),actors:[scout]};
  assert.equal(previewMovement(state,scout,74,81,map),null,'Both concealed routes start sealed');
  assert.ok(discoverAdventureProps(state,map,scout,0,{active:true,check:()=>20}).some(prop=>prop.id==='adventure:'+id));
  assert.equal(previewMovement(state,scout,74,81,map),null,'Discovery does not open the secret door');
  toggleAdventureDoor(state,map,scout,'adventure:'+id);
  exploreToken(state,scout,74,81,map);
  assert.deepEqual([scout.x,scout.y],[74,81]);
  assert.match(runAdventureHooks('use',state,map,{actor:scout,action:'wdmm:open-coffin'})[0].status,/flask/);
  takeLoot(state,scout,state.markers.find(marker=>marker.id==='wdmm:055:holy-water'),map);
  assert.ok(scout.items.some(item=>item.reference==='phb|holy water (flask)'));
  const reload=roomBattle(JSON.parse(JSON.stringify(commitRoomState(null,map,state))));
  assert.equal(runAdventureHooks('use',reload,map,{actor:reload.actors[0],action:'wdmm:open-coffin'}).length,0,
    'The coffin cannot regenerate loot after a reload');
}

for (const [saveRoll,expectedHp] of [[.94,136],[.99,139]]) {
  const scout=makeActor({id:'throne-scout',side:'party',x:50,y:66,ac:15,hp:150,maxHp:150});
  const state={...newBattle(),actors:[scout]};
  const dice=[.55,0,saveRoll,0,0,0,0,0,0,0,.55,0,0,0,0,0,0,0,0,0];
  assert.match(runAdventureHooks('use',state,map,{actor:scout,action:'wdmm:lift-throne-seat',
    random:()=>dice.shift() ?? 0})[0].status,/compartment.*empty/);
  assert.equal(scout.hp,expectedHp,'The successful save reduces one bite’s poison damage while both bites still deal piercing damage');
  assert.equal(state.actionEvents.at(-1).saves.length,2);
  runAdventureHooks('use',state,map,{actor:scout,action:'wdmm:sit-throne',random:()=>0});
  assert.equal(scout.hp,expectedHp,'The reusable trap still rolls two attacks and can miss');
}
console.log('Undertaker toll, disguise checks, party passage, refuge doors, one-time coffin loot, and throne trap verified.');
