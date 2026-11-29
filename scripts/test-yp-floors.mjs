import assert from "node:assert/strict";
import { makeActor, newBattle, canStand, exploreToken } from "../dist/combat.mjs";
import { ypHubMaps, YP_ROOF_KEY } from "../dist/encounters.mjs";
import {
  hubActions,
  isYpOutdoorCell,
  nearYpStairs,
  ypFloorKey,
  ypRoofAsset,
  ypViewerViewMode,
  ypMapByKey,
  ypBalconyStep,
  runHubAction,
  seedYpHubScene,
  YP_CELLAR,
  YP_FIRST,
  YP_SECOND,
  YP_THIRD,
  YP_ROOF,
  ypFloorIndex,
  YP_STAIR_LANDINGS,
} from "../dist/hub-quests.mjs";
import {
  commitRoomState,
  travelActorFloor,
  travelRoom,
  hydrateFloorBattle,
  viewerFloorMap,
  actorsOnFloor,
} from "../dist/room-state.mjs";

const first = ypMapByKey(YP_FIRST);
assert.ok(first);
assert.equal(first.buildingRoofKey, YP_ROOF_KEY);
assert.equal(YP_ROOF, YP_ROOF_KEY);
assert.equal(ypRoofAsset(first), YP_ROOF);

// Interior common-room cell is not outdoor.
assert.equal(isYpOutdoorCell(first, 11, 14), false);
// Front entrance / street band is outdoor.
assert.equal(isYpOutdoorCell(first, 14, 24), true);
// Outside the tavern footprint (north street) is outdoor.
assert.equal(isYpOutdoorCell(first, 2, 2), true);
assert.equal(isYpOutdoorCell(first, 28, 19), false, "SE spiral stairs are interior");
assert.equal(isYpOutdoorCell(first, 10, 6), false, "kitchen stairs are interior");
assert.equal(isYpOutdoorCell(first, 15, 4), true, "north balcony stairs sit on outdoor street");
assert.equal(isYpOutdoorCell(ypMapByKey(YP_SECOND), 14, 24), false);
assert.ok(YP_STAIR_LANDINGS.some((stair) => stair.id === "balcony-n"), "north balcony stairs seeded");
assert.ok(YP_STAIR_LANDINGS.some((stair) => stair.id === "west-mid"), "west mid stairs for 2nd↔3rd");
assert.ok(YP_STAIR_LANDINGS.length >= 6, "stacked + balcony stair landings");

const battle = newBattle();
const hero = makeActor({
  name: "Hero", side: "party", partyId: "party-1", hp: 20, maxHp: 20, ac: 15,
  initiative: 2, dex: 14, x: 11, y: 14,
  attacks: [{ name: "Sword", bonus: 4, damage: "1d8+2", type: "slashing", reach: 5 }],
});
const ally = makeActor({
  name: "Ally", side: "party", partyId: "party-1", hp: 18, maxHp: 18, ac: 14,
  initiative: 1, dex: 12, x: 12, y: 14,
  attacks: [{ name: "Mace", bonus: 3, damage: "1d6+1", type: "bludgeoning", reach: 5 }],
});
battle.actors.push(hero, ally);
seedYpHubScene(first, battle);
hero.sceneKey = YP_FIRST;
ally.sceneKey = YP_FIRST;

assert.equal(ypFloorKey(hero), YP_FIRST);
assert.equal(ypViewerViewMode(battle, first, hero).mode, "interior");

// Outside → vision-cut roof over interior underlay (ally location does not change mode).
hero.x = 14; hero.y = 24;
ally.x = 15; ally.y = 24;
assert.equal(isYpOutdoorCell(first, hero.x, hero.y), true);
battle.fogSettings = { sharedVision: true };
let view = ypViewerViewMode(battle, first, hero);
assert.equal(view.mode, "roofCutaway");
assert.equal(view.baseMapKey, YP_FIRST);
assert.equal(view.roofAsset, YP_ROOF);

// Shared vision + ally inside → still cutaway (holes follow fog vision, not a separate composite mode).
ally.x = 11; ally.y = 14;
view = ypViewerViewMode(battle, first, hero);
assert.equal(view.mode, "roofCutaway");
assert.equal(view.baseMapKey, YP_FIRST);

// Shared vision off → still cutaway outdoors.
battle.fogSettings = { sharedVision: false };
view = ypViewerViewMode(battle, first, hero);
assert.equal(view.mode, "roofCutaway");

battle.fogSettings = { sharedVision: true };
hero.x = 28; hero.y = 19;
assert.equal(nearYpStairs(hero, battle), true, "SE spiral is a usable stair");
assert.ok(hubActions(battle, first, hero).some((action) => action.id === "stairs-up"));
const stairs = runHubAction("stairs-up", battle, first, hero);
assert.ok(stairs.travelActor);
assert.equal(stairs.travelActor.key, YP_SECOND);
assert.equal(stairs.travel, undefined, "stairs no longer whole-party travel");

const state = commitRoomState(
  { battle, room: { name: "Yawning Portal", adventure: "YPHub", kind: "hub" } },
  first,
  battle,
);
const upstairs = travelActorFloor(state, hero, stairs.travelActor);
const movedHero = upstairs.battle.actors.find((actor) => actor.id === hero.id);
const stayedAlly = upstairs.battle.actors.find((actor) => actor.id === ally.id);
assert.equal(movedHero.sceneKey, YP_SECOND);
assert.equal(movedHero.x, 28, "stairs keep the same map cell upstairs");
assert.equal(movedHero.y, 19);
assert.equal(nearYpStairs(movedHero, upstairs.battle), true);
assert.equal(stayedAlly.sceneKey, YP_FIRST);
assert.equal(stayedAlly.x, ally.x);
assert.equal(stayedAlly.y, ally.y);

// Off-floor NPCs must not offer talk actions on another floor.
const upstairsMap = ypMapByKey(YP_SECOND);
const upstairsActions = hubActions(upstairs.battle, upstairsMap, movedHero);
assert.ok(
  !upstairsActions.some((action) => action.id === "talk-durnan" || action.id.startsWith("talk-patron:")),
  "first-floor NPCs must not stay interactable upstairs",
);
assert.ok(upstairsActions.some((action) => action.id === "stairs-down"), "2nd can go down");
assert.ok(upstairsActions.some((action) => action.id === "stairs-up"), "SE spiral continues to 3rd");
assert.equal(upstairs.currentMap.key, YP_FIRST, "room focus stays on default floor");

const toThird = runHubAction("stairs-up", upstairs.battle, upstairsMap, movedHero);
assert.equal(toThird.travelActor.key, YP_THIRD);
const thirdFloor = travelActorFloor(upstairs, movedHero, toThird.travelActor);
const onThird = thirdFloor.battle.actors.find((actor) => actor.id === hero.id);
assert.equal(onThird.sceneKey, YP_THIRD);
assert.equal(onThird.x, 28);
assert.equal(onThird.y, 19);
const thirdActions = hubActions(thirdFloor.battle, ypMapByKey(YP_THIRD), onThird);
assert.ok(thirdActions.some((action) => action.id === "stairs-down"));
assert.ok(!thirdActions.some((action) => action.id === "stairs-up"), "top floor has no further up");

// Walking along the north balcony stairs crosses floors in either direction.
hero.x = 15; hero.y = 4; hero.sceneKey = YP_FIRST;
assert.equal(isYpOutdoorCell(first, hero.x, hero.y), true);
const stairMenu = (state,board,actor) => hubActions(state,board,actor).filter(action=>action.id.startsWith("stairs-"));
assert.deepEqual(stairMenu(battle,first,hero),[]);
const ascend = ypBalconyStep(first,{x:14,y:4},{x:13,y:4});
assert.equal(ascend.travelActor.key,YP_SECOND);
assert.deepEqual(ascend.landing,{x:13,y:4});
movedHero.x = 15; movedHero.y = 4; movedHero.sceneKey = YP_SECOND;
assert.deepEqual(stairMenu(upstairs.battle,upstairsMap,movedHero),[]);
const descend = ypBalconyStep(upstairsMap,{x:15,y:4},{x:16,y:4});
assert.equal(descend.travelActor.key,YP_FIRST);
assert.deepEqual(descend.landing,{x:16,y:4});
assert.equal(ypBalconyStep(upstairsMap,{x:16,y:4},{x:15,y:4}),null);
assert.equal(ypBalconyStep(first,{x:13,y:3},{x:13,y:4}),null);
assert.equal(ypBalconyStep(ypMapByKey(YP_THIRD),{x:15,y:4},{x:16,y:4}),null);
const walker = makeActor({name:"Walker",side:"party",hp:10,x:13,y:4,sceneKey:YP_SECOND});
const walk = {...newBattle(),actors:[walker]};
exploreToken(walk,walker,18,4,upstairsMap,(actor,from)=>Boolean(ypBalconyStep(upstairsMap,from,actor)));
assert.deepEqual([walker.x,walker.y],[16,4],"A long movement stops at the landing before changing floors");
assert.deepEqual(walk.actionEvents.at(-1).path,[{x:14,y:4},{x:15,y:4},{x:16,y:4}]);

// Outdoor NW near the kitchen must NOT offer cellar — enter the inn first.
hero.x = 2; hero.y = 2; hero.sceneKey = YP_FIRST;
assert.equal(isYpOutdoorCell(first, hero.x, hero.y), true);
assert.ok(!hubActions(battle, first, hero).some((action) => /cellar/i.test(action.label)), "street cannot cellar-dump");

// NW cellar stairs: down only. Separate west stairwell climbs.
hero.x = 3; hero.y = 6; hero.sceneKey = YP_FIRST;
const cellarActions = hubActions(battle, first, hero);
assert.ok(cellarActions.some((action) => action.id === "stairs-down"), "cellar stairs descend");
assert.ok(!cellarActions.some((action) => action.id === "stairs-up"), "cellar stairs do not climb");
assert.match(cellarActions.find((action) => action.id === "stairs-down").label, /cellar/i);

hero.x = 9; hero.y = 12;
const westActions = hubActions(battle, first, hero);
assert.ok(westActions.some((action) => action.id === "stairs-up"), "west stairs climb from 1st");
assert.ok(!westActions.some((action) => action.id === "stairs-down"), "west stairs do not cellar-dump");
assert.ok(!westActions.some((action) => /cellar/i.test(action.label)));
assert.match(westActions.find((action) => action.id === "stairs-up").label, /second/i);
const westUp = runHubAction("stairs-up", battle, first, hero);
assert.equal(westUp.travelActor.key, YP_SECOND);

hero.x = 3; hero.y = 6;
const toCellar = runHubAction("stairs-down", battle, first, hero);
assert.equal(toCellar.travelActor.key, YP_CELLAR);
assert.match(toCellar.status, /cellar/i);
const cellarFloor = travelActorFloor(
  commitRoomState({ battle: structuredClone(battle), room: { name: "Yawning Portal", adventure: "YPHub", kind: "hub" } }, first, battle),
  hero,
  toCellar.travelActor,
);
const inCellar = cellarFloor.battle.actors.find((actor) => actor.id === hero.id);
assert.equal(inCellar.sceneKey, YP_CELLAR);
assert.equal(inCellar.x, 3);
assert.equal(inCellar.y, 6);
const cellarUp = hubActions(cellarFloor.battle, ypMapByKey(YP_CELLAR), inCellar);
assert.ok(cellarUp.some((action) => action.id === "stairs-up"));
assert.match(cellarUp.find((action) => action.id === "stairs-up").label, /common room/i);

// Map Studio / upper-floor seed still places the shared stair features.
const studioSecond = newBattle();
seedYpHubScene(ypMapByKey(YP_SECOND), studioSecond);
assert.ok(studioSecond.features.some((feature) => feature.stairId === "spiral-se"));
assert.ok(studioSecond.features.some((feature) => feature.stairId === "balcony-n"));
seedYpHubScene(ypMapByKey(YP_THIRD), studioSecond);
assert.equal(
  studioSecond.features.filter((feature) => feature.hubAction === "stairs").length,
  YP_STAIR_LANDINGS.filter(stair=>ypFloorIndex(YP_THIRD)>=stair.minFloor && ypFloorIndex(YP_THIRD)<=stair.maxFloor).length,
  "reseed keeps only stairs that connect this floor",
);

const floor2Actors = actorsOnFloor(upstairs.battle.actors, YP_SECOND);
assert.ok(floor2Actors.some((actor) => actor.id === hero.id));
assert.ok(!floor2Actors.some((actor) => actor.id === ally.id));

const viewerMap = viewerFloorMap(upstairs, movedHero, ypHubMaps);
assert.equal(viewerMap.key, YP_SECOND);
const allyView = viewerFloorMap(upstairs, stayedAlly, ypHubMaps);
assert.equal(allyView.key, YP_FIRST);

const hydrated = hydrateFloorBattle(upstairs, ypMapByKey(YP_SECOND));
assert.ok(hydrated.actors.every((actor) => (actor.sceneKey ?? YP_SECOND) === YP_SECOND));

// Off-floor tokens do not block standing on this floor.
const blocked = makeActor({
  name: "Ghost", side: "party", partyId: "party-1", hp: 10, maxHp: 10, ac: 10,
  x: 28, y: 19, sceneKey: YP_FIRST,
});
upstairs.battle.actors.push(blocked);
movedHero.x = 28; movedHero.y = 19; movedHero.sceneKey = YP_SECOND;
assert.equal(
  canStand(upstairs.battle, movedHero, movedHero.x + 1, movedHero.y, ypMapByKey(YP_SECOND)),
  true,
);

// Whole-party travel still sets sceneKey for expedition-style hops.
const together = travelRoom(commitRoomState({ battle: structuredClone(battle) }, first, battle), ypMapByKey(YP_SECOND));
assert.ok(together.battle.actors.filter((actor) => actor.side === "party").every((actor) => actor.sceneKey === YP_SECOND));

console.log("test-yp-floors: ok");
