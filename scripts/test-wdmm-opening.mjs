import assert from "node:assert/strict";
import "../dist/adventure-effects.mjs";
import {applyDamage,canSee,canStand,exploreToken,makeActor,newBattle,placeToken,previewMovement} from "../dist/combat.mjs";
import {adventureFeatures,discoverAdventureProps,toggleAdventureDoor} from "../dist/adventure-props.mjs";
import {sceneLighting} from "../dist/adventure-lighting.mjs";
import {runAdventureHooks} from "../dist/adventure-triggers.mjs";
import {UNDERTAKERS_ALARM,UNDERTAKERS_WARNED,WELL_ROPE,isDungeonOpening,undermountainEntryMap} from "../dist/adventure-library/wdmm/dungeon-level.mjs";
import {WATCH_POST_WARNING,seedUndermountainSentries} from "../dist/undermountain-opening.mjs";
import {useRechargeAbility} from "../dist/enemy-ai-roles.mjs";
import {getWallData} from "../dist/map-walls.mjs";
import {upgradeUndermountainOpening} from "../dist/room-upgrades.mjs";
import {exploredCells,hasExplored} from "../dist/fog-memory.mjs";
import {sceneRestStatus} from "../dist/rest-manager.mjs";
import {collectWellAscent,expeditionStateForParties,hubActions,hubDepartureActions,runHubAction,seedYpHubScene,ypDefaultMap} from "../dist/hub-quests.mjs";
import {commitRoomState,roomBattle,travelExpedition} from "../dist/room-state.mjs";
import {tavernWallet} from "../dist/tavern-life.mjs";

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
