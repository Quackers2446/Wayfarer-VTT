import assert from "node:assert/strict";
import { makeActor, newBattle } from "../dist/combat.mjs";
import {
  ensureYpFloorScenery,
  seedYpHubScene,
  ypFloorHasStudioWalls,
  ypMapByKey,
  YP_FIRST,
  YP_SECOND,
} from "../dist/hub-quests.mjs";
import { clientFloorBattle, commitRoomState, hydrateFloorBattle, travelActorFloor } from "../dist/room-state.mjs";

const memoryStore = new Map();
globalThis.localStorage = {
  getItem: (key) => (memoryStore.has(key) ? memoryStore.get(key) : null),
  setItem: (key, value) => memoryStore.set(key, String(value)),
  removeItem: (key) => memoryStore.delete(key),
};
globalThis.document ??= {
  dispatchEvent() {},
  addEventListener() {},
  removeEventListener() {},
};

const { cacheTemplateLocally, emptyTemplate } = await import("../dist/map-templates.mjs");

const second = ypMapByKey(YP_SECOND);
cacheTemplateLocally("YPHub", YP_SECOND, {
  ...emptyTemplate(),
  wallData: {
    manual: true,
    walls: [{ x1: 0, y1: 0, x2: 1, y2: 0 }, { x1: 1, y1: 0, x2: 1, y2: 1 }],
    doors: [{ id: "door-a", x1: 2, y1: 2, x2: 3, y2: 2, state: "closed" }],
  },
  fog: { fogEnabled: true, fogSettings: { opacity: 0.8 } },
});

const battle = newBattle();
const hero = makeActor({
  name: "Hero", side: "party", partyId: "party-1", hp: 20, maxHp: 20, ac: 15,
  x: 28, y: 19, sceneKey: YP_FIRST,
});
battle.actors.push(hero);
battle.wallData = {
  manual: true,
  walls: [{ x1: 10, y1: 10, x2: 11, y2: 10 }, { x1: 11, y1: 10, x2: 12, y2: 10 }, { x1: 12, y1: 10, x2: 13, y2: 10 }],
  doors: [],
};
battle.fogEnabled = true;
battle.fogMemory = { cols: 40, rows: 30, data: "first-floor-fog" };
battle.fogMemoryByActor = { [hero.id]: { cols: 40, rows: 30, data: "hero-first-fog" } };
battle._ypFloorKey = YP_FIRST;
battle.sceneReady = true;
seedYpHubScene(ypMapByKey(YP_FIRST), battle);

const state = commitRoomState(
  { battle, room: { name: "Yawning Portal", adventure: "YPHub", kind: "hub" } },
  ypMapByKey(YP_FIRST),
  battle,
);

assert.equal(ypFloorHasStudioWalls(state.world.maps[YP_SECOND]?.environment), false);

await ensureYpFloorScenery(state, second);
assert.ok(ypFloorHasStudioWalls(state.world.maps[YP_SECOND].environment));
assert.equal(state.world.maps[YP_SECOND].environment.wallData.walls.length, 2);
assert.equal(state.world.maps[YP_SECOND].environment.fogEnabled, true);
assert.equal(state.world.maps[YP_SECOND].environment._ypFloorKey, YP_SECOND);
assert.equal(state.world.maps[YP_SECOND].environment.fogMemory, undefined, "template must not import 1st-floor fog memory");

const upstairs = travelActorFloor(state, hero, second);
const hydrated = hydrateFloorBattle(upstairs, second);
assert.equal(hydrated.wallData.walls.length, 2, "viewer battle gets 2nd-floor studio walls");
assert.equal(hydrated.fogEnabled, true);

const client = clientFloorBattle(upstairs, second);
assert.equal(client.wallData.walls.length, 2, "client battle uses 2nd-floor walls");
assert.equal(client.fogMemory, undefined, "1st-floor fog memory must not follow the climber");
assert.equal(client.fogMemoryByActor, undefined, "per-actor 1st-floor fog must not follow the climber");
assert.equal(client._ypFloorKey, YP_SECOND);

// Contaminated world.maps entry (old bug wrote 1st-floor walls onto 2nd) must be rebound.
const contaminated = structuredClone(upstairs);
contaminated.world.maps[YP_SECOND].environment = {
  wallData: structuredClone(battle.wallData),
  fogMemory: structuredClone(battle.fogMemory),
  sceneReady: true,
  _ypFloorKey: YP_FIRST, // foreign floor tag
};
await ensureYpFloorScenery(contaminated, second);
assert.equal(contaminated.world.maps[YP_SECOND].environment.wallData.walls.length, 2);
assert.equal(contaminated.world.maps[YP_SECOND].environment.fogMemory, undefined, "foreign fog memory stays dropped");
assert.equal(contaminated.world.maps[YP_SECOND].environment._ypFloorKey, YP_SECOND);

// Same-floor rebind (missing _ypFloorKey) must keep exploration progress.
const rebound = structuredClone(state);
rebound.world.maps[YP_FIRST].environment = {
  wallData: structuredClone(battle.wallData),
  fogMemory: { cols: 40, rows: 30, data: "keep-me" },
  sceneReady: true,
  // missing _ypFloorKey — repair bind without wiping fog
};
rebound.battle.fogMemory = { cols: 40, rows: 30, data: "keep-me" };
delete rebound.battle._ypFloorKey;
await ensureYpFloorScenery(rebound, ypMapByKey(YP_FIRST));
assert.equal(rebound.world.maps[YP_FIRST].environment.fogMemory?.data, "keep-me", "1st-floor fog memory survives bind repair");
assert.equal(rebound.world.maps[YP_FIRST].environment._ypFloorKey, YP_FIRST);

console.log("test-yp-floor-scenery: ok");

// A published template owns the full floor, including placements, interactions, and spawn seats.
const { commitHubFloorState, viewerFloorMap } = await import("../dist/room-state.mjs");
const { YP_CELLAR, YP_ROOF, YP_THIRD, hubActions, runHubAction } = await import("../dist/hub-quests.mjs");
const priorSecond = structuredClone(upstairs);
const templates = [
  [YP_CELLAR, 11, "cellar-bell"], [YP_FIRST, 22, "hall-bell"], [YP_SECOND, 33, "guest-bell"],
  [YP_THIRD, 44, "loft-bell"], [YP_ROOF, 55, "roof-bell"],
];
for (const [key,tag,id] of templates) {
  cacheTemplateLocally("YPHub",key,{
    ...emptyTemplate(),
    wallData:{manual:true,walls:[{x1:30,y1:2,x2:30,y2:3}],doors:[{id,x1:25,y1:5,x2:26,y2:5,state:"closed"}]},
    fog:{fogEnabled:tag!==55,fogSettings:{opacity:tag/100}},
    spawns:[{name:id+" spawn",x:13,y:12}],
    actors:[{name:id+" keeper",side:"neutral",x:20,y:12,hp:4}],
    features:[{id,name:id,kind:"object",state:"revealed",x:19,y:11,presentAs:"prop"},
      ...(key===YP_THIRD ? [{id:"YPHub|stairs|spiral-ne",stairId:"spiral-ne",hubAction:"stairs",kind:"mechanism",name:"Roof hatch",x:27,y:7}] : [])],
  },10000+tag);
  await ensureYpFloorScenery(priorSecond,ypMapByKey(key));
  const floor = clientFloorBattle(priorSecond,ypMapByKey(key));
  assert.equal(floor.fogSettings.opacity,tag/100);
  assert.equal(floor.fogEnabled,tag!==55);
  assert.ok(floor.actors.some(actor=>actor.name===id+" keeper"));
  assert.ok(floor.markers.some(marker=>marker.name===id+" spawn"));
  assert.ok(floor.features.some(feature=>feature.id===id));
  assert.ok(!floor.features.some(feature=>templates.some(([other,,otherId])=>other!==key&&otherId===feature.id)));
}
const focus = clientFloorBattle(priorSecond,ypMapByKey(YP_FIRST));
const savedFocus = commitHubFloorState(priorSecond,ypMapByKey(YP_FIRST),focus);
assert.ok(savedFocus.battle.actors.some(actor=>actor.id===hero.id&&actor.sceneKey===YP_SECOND),"A first-floor save preserves players upstairs");
const roofBase = clientFloorBattle(savedFocus,ypMapByKey(YP_THIRD));
const roofHero = {...hero,sceneKey:YP_THIRD,x:27,y:7};
roofBase.actors.push(roofHero);
const thirdMap=ypMapByKey(YP_THIRD);
assert.ok(hubActions(roofBase,thirdMap,roofHero).some(action=>action.id==="stairs-down"));
assert.ok(!hubActions(roofBase,thirdMap,roofHero).some(action=>action.id==="stairs-up"),"An authored roof hatch cannot offer roof access");
assert.throws(()=>runHubAction("stairs-up",roofBase,thirdMap,roofHero));
const roofMap=ypMapByKey(YP_ROOF);
const roofLanding={id:"spiral-ne",x:27,y:7};
// Simulate a save from before roof access was removed.
const rooftop = travelActorFloor(commitHubFloorState(savedFocus,thirdMap,roofBase),roofHero,roofMap,roofLanding);
const actorOnRoof = rooftop.battle.actors.find(actor=>actor.id===hero.id);
assert.equal(viewerFloorMap(rooftop,actorOnRoof).key,YP_ROOF);
assert.deepEqual([actorOnRoof.x,actorOnRoof.y],[28,6],"Roof uses its own end of the stair");
const roofScene=clientFloorBattle(rooftop,ypMapByKey(YP_ROOF));
assert.ok(hubActions(roofScene,roofMap,actorOnRoof).some(action=>/Return to the third floor/.test(action.label)));
assert.equal(runHubAction("stairs-down",roofScene,roofMap,actorOnRoof).travelActor.key,YP_THIRD);
roofScene.wallData.doors[0].state="open";
const playedRoof=commitHubFloorState(rooftop,ypMapByKey(YP_ROOF),roofScene);
await ensureYpFloorScenery(playedRoof,ypMapByKey(YP_ROOF));
assert.equal(playedRoof.world.maps[YP_ROOF].environment.wallData.doors[0].state,"open","Same template keeps played door state");
const nextRoof={...emptyTemplate(),fog:{fogEnabled:true,fogSettings:{opacity:.28}},features:[{id:"new-roof",name:"New roof prop",kind:"object",x:13,y:13}]};
cacheTemplateLocally("YPHub",YP_ROOF,nextRoof,99999);
await ensureYpFloorScenery(playedRoof,ypMapByKey(YP_ROOF));
const refreshedRoof=clientFloorBattle(playedRoof,ypMapByKey(YP_ROOF));
assert.equal(refreshedRoof.fogSettings.opacity,.28);
assert.ok(refreshedRoof.features.some(feature=>feature.id==="new-roof"));
assert.ok(!refreshedRoof.features.some(feature=>feature.id==="roof-bell"));
console.log("All five templates bind independent scenes, with paired roof landings, preserved floor membership, and template version updates.");

const blockedRoof=structuredClone(rooftop);
const heroBelow=blockedRoof.battle.actors.find(actor=>actor.id===hero.id);
Object.assign(heroBelow,{sceneKey:YP_THIRD,x:27,y:7});
const roofEnvironment=blockedRoof.world.maps[YP_ROOF].environment;
roofEnvironment.terrain={};
for(let y=4;y<=8;y++)for(let x=26;x<=30;x++)roofEnvironment.terrain[x+":"+y]="wall";
assert.throws(()=>travelActorFloor(blockedRoof,heroBelow,roofMap,roofLanding),/far end of this stairway is blocked/);
assert.equal(heroBelow.sceneKey,YP_THIRD,"A blocked stair does not move the climber or save an invalid position.");
const legacyFloor=newBattle();
legacyFloor.features=[{id:"YPHub|yp-first|stairs-up|service",name:"Kitchen steps",hubAction:"stairs-up",x:4,y:7}];
seedYpHubScene(ypMapByKey(YP_FIRST),legacyFloor);
assert.deepEqual(legacyFloor.features.filter(feature=>feature.stairId==="service").map(feature=>[feature.x,feature.y]),[[4,7]]);


// A room on the current template version still gets new hub content without resetting a played door.
const old = structuredClone(savedFocus);
const firstMap=ypMapByKey(YP_FIRST);
delete old.battle._ypTavernRevision;
old.battle.wallData.doors[0].state="open";
old.battle.actors=old.battle.actors.filter(actor=>actor.hubId!=="nella");
const oldDealer=old.battle.actors.find(actor=>actor.hubId==="sable");
Object.assign(oldDealer,{name:"Sable",x:5,y:15});
await ensureYpFloorScenery(old,firstMap);
const updated=clientFloorBattle(old,firstMap);
assert.equal(updated.wallData.doors[0].state,"open");
assert.ok(updated.actors.some(actor=>actor.hubId==="nella"));
assert.deepEqual(updated.actors.filter(actor=>actor.hubId==="sable").map(actor=>[actor.id,actor.name,actor.x,actor.y]),[
  [oldDealer.id,"Rook Vell",5,15],
]);
assert.ok(old.currentMap.regions.some(region=>region.id==="kitchen"));

// Away from the floor the room opens on, what was finished stays finished: a paid-out loot roll must not
// come back with the next save.
{
  const first=ypMapByKey(YP_FIRST),second=ypMapByKey(YP_SECOND);
  const start=commitRoomState({battle:structuredClone(battle),room:{name:"Yawning Portal",adventure:"YPHub",kind:"hub"}},first,battle);
  const open=clientFloorBattle(start,second);
  open.lootRolls=[{id:"roll",claimants:[hero.id]}];
  const pending=commitHubFloorState(start,second,open);
  assert.equal(pending.battle.lootRolls.length,1);
  const paid=clientFloorBattle(pending,second);
  delete paid.lootRolls;
  const saved=commitHubFloorState(pending,second,paid);
  assert.equal(saved.battle.lootRolls,undefined,"A resolved roll is gone from the save");
  assert.equal(saved.currentMap.key,first.key);
  assert.deepEqual(saved.battle.wallData,pending.battle.wallData,"The focus floor keeps its own scenery");
  console.log("Finished loot rolls stay finished on other floors.");
}
