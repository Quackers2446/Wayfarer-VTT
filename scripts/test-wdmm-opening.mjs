import assert from "node:assert/strict";
import "../dist/adventure-effects.mjs";
import {applyDamage,canSee,canStand,condition,endInitiative,exploreToken,incapacitated,makeActor,newBattle,placeToken,previewMovement,repeatConditionSaves,rollStrike,startInitiative} from "../dist/combat.mjs";
import {adventureFeatures,discoverAdventureProps,toggleAdventureDoor} from "../dist/adventure-props.mjs";
import {sceneLighting,sceneLightSources} from "../dist/adventure-lighting.mjs";
import {adventurePointCell,normalizedMapPoint} from "../dist/adventure-projection.mjs";
import {cellCenter} from "../dist/map-grid.mjs";
import {runAdventureHooks} from "../dist/adventure-triggers.mjs";
import {GRELL_AREA,UNDERTAKERS_ALARM,UNDERTAKERS_WARNED,WELL_ROPE,WDMM_PLAYER_BOUNDS,isDungeonOpening,undermountainEntryMap} from "../dist/adventure-library/wdmm/dungeon-level.mjs";
import {WATCH_POST_WARNING,seedUndermountainSentries} from "../dist/undermountain-opening.mjs";
import {useRechargeAbility} from "../dist/enemy-ai-roles.mjs";
import {getWallData,mapFloor} from "../dist/map-walls.mjs";
import {refreshUndermountainScenery,upgradeOpenedRoom,upgradeUndermountainOpening} from "../dist/room-upgrades.mjs";
import {moduleMaps,regionAt,regionCells} from "../dist/encounters.mjs";
import {alignUndermountainFallback} from "../dist/undermountain-artwork.mjs";
import {exploredCells,hasExplored} from "../dist/fog-memory.mjs";
import {sceneRestStatus} from "../dist/rest-manager.mjs";
import {collectWellAscent,expeditionStateForParties,hubActions,hubDepartureActions,runHubAction,seedYpHubScene,ypDefaultMap} from "../dist/hub-quests.mjs";
import {commitRoomState,roomBattle,travelExpedition} from "../dist/room-state.mjs";
import {tavernWallet} from "../dist/tavern-life.mjs";
import {takeLoot} from "../dist/world-interactions.mjs";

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
  const regions=map.regions.filter(region=>/^[0-9a-f]{3}$/.test(region.id));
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
  assert.equal(fresh.actors.length,51);
  assert.equal(fresh.actors.filter(actor=>actor.origin==='0d2').length,19);
  assert.equal(fresh.unplacedScene,undefined);
  assert.equal(fresh.actors.some(actor=>actor.origin==='047' || actor.origin==='040'),false,'Opening encounter triggers own the Grells and ooze');
  assert.equal(fresh.features.length,23);

  const catalog=captureTemplateFromBattle(fresh);
  assert.equal(catalog.wdmmPopulationVersion,map.roomContentVersion);
  const preview=await previewBattleFromTemplate(map,catalog);
  assert.equal(preview.actors.length,51,'Published default creatures reload with no archive');
  assert.ok(preview.actors.every(actor=>actor.attacks.length));
  assert.equal(preview.wdmmPopulationVersion,map.roomContentVersion);
  const edited=newBattle();
  await applyMapTemplate(map,edited,{...catalog,actors:[],features:[],markers:[]});
  await populateScene(map,edited);
  assert.deepEqual(edited.actors,[],'A newer template can deliberately remove default actors');
  assert.deepEqual(edited.features,[],'A newer template can deliberately remove default features');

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
  assert.equal(savedBattle.actors.length,52);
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
const delver=below.actors.find(actor=>actor.id===hero.id);
assert.equal(below.actors.length,2);
assert.equal(tavernWallet(delver),100);
assert.equal(below.story.hub,undefined,"Undermountain does not inherit the Triboar quest");
assert.equal(sceneLighting(below,map).ambient,"dark");
assert.equal(sceneRestStatus(below,map,delver).policy,"forbidden");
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
  assert.equal(upgraded.currentMap.layoutVersion,3);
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
