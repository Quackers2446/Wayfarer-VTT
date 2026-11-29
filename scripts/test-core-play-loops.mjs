/**
 * Smoke the core play loops most likely to regress from Map Studio / fog / doors / elevation work:
 * hub seed + fog, door open/close movement, window vision, hub→ambush travel, Fly status schema + flight.
 */
import assert from "node:assert/strict";
import { makeActor, newBattle, canFly, castSpell, turnView } from "../dist/combat.mjs";
import { isBuiltinModule, moduleMapsOrBuiltin, ypHubMaps } from "../dist/encounters.mjs";
import { AMBUSH_ID, triboarAmbushMap } from "../dist/goblin-ambush.mjs";
import { hubActions, runHubAction, seedYpHubScene, YP_FIRST } from "../dist/hub-quests.mjs";
import { commitRoomState, travelExpedition } from "../dist/room-state.mjs";
import {
  addDoor, addWall, addWindow, crossesMapWall, doorAt, doorBlocksVision,
  doorInteractPrompt, interactableDoorAt, isFogPlacementChrome,
  mapLineClear, toggleDoor,
} from "../dist/map-walls.mjs";
import { blockingSegments, rememberDynamicVision, visionData } from "../dist/dynamic-fog.mjs";
import { ruleProblems } from "../dist/spell-rule-schema.mjs";
import { builtinRule } from "../dist/spell-library/index.mjs";
import { modsOf } from "../dist/conditions.mjs";

assert.equal(isBuiltinModule("YPHub"), true);
assert.ok(ypHubMaps.length >= 1);

const maps = moduleMapsOrBuiltin("YPHub");
const hub = maps.find((entry) => entry.key === YP_FIRST);
assert.ok(hub, "Yawning Portal first floor exists");

const battle = newBattle();
const hero = makeActor({
  name: "Hero", side: "party", hp: 20, maxHp: 20, ac: 15, initiative: 2, dex: 14,
  x: 11, y: 14, speed: 30, darkvision: 60,
  attacks: [{ name: "Sword", bonus: 4, damage: "1d8+2", type: "slashing", reach: 5 }],
});
battle.actors.push(hero);
seedYpHubScene(hub, battle);
assert.equal(battle.fogEnabled, true, "hub fog defaults on");
assert.ok(battle.actors.some((actor) => actor.hubId === "durnan"), "Durnan seeds");
assert.ok(hubActions(battle, hub, hero).some((entry) => entry.id === "talk-durnan"), "talk Durnan available");

// Door open/close is a core exploration loop.
battle.wallData = { manual: true, walls: [], doors: [] };
addWall(battle.wallData, 12, 14, 12, 15);
const door = addDoor(battle.wallData, 12, 14, 12, 15, "closed");
assert.ok(crossesMapWall(hub, { x: 11, y: 14 }, { x: 12, y: 14 }, battle), "closed door blocks steps");
assert.ok(doorAt(battle.wallData, 12.05, 14.5, 0.65)?.id === door.id, "door click hit-tests the leaf");
toggleDoor(battle.wallData, door.id);
assert.equal(door.state, "open");
assert.ok(!crossesMapWall(hub, { x: 11, y: 14 }, { x: 12, y: 14 }, battle), "open door allows steps");

// Combat door toggle is free: wall toggle itself never spends the turn action budget.
battle.round = 1;
battle.initiative = [hero.id];
battle.turn = 0;
battle.action = "attack";
const actionBefore = turnView(battle, hero).action;
toggleDoor(battle.wallData, door.id);
assert.equal(door.state, "closed");
assert.equal(turnView(battle, hero).action, actionBefore, "toggling a door does not spend the combat action");
assert.match(doorInteractPrompt(door, { combat: true }), /free \(no action\)/);
assert.equal(interactableDoorAt(battle.wallData, 12.05, 14.5)?.id, door.id);
assert.equal(isFogPlacementChrome(door), false);
battle.round = 0;
delete battle.action;

// Windows: see through, cannot walk through; fog raycast must not occlude.
battle.wallData = { manual: true, walls: [], doors: [] };
addWall(battle.wallData, 12, 13, 12, 16);
const win = addWindow(battle.wallData, 12, 14, 12, 15);
assert.ok(!doorBlocksVision(win));
assert.ok(mapLineClear(hub, { x: 11, y: 14 }, { x: 13, y: 14 }, () => false, true, battle), "window allows LOS");
assert.ok(crossesMapWall(hub, { x: 11, y: 14 }, { x: 12, y: 14 }, battle), "window blocks movement");
assert.ok(!blockingSegments(battle, hub).some((s) => s.x1 === win.x1 && s.y1 === win.y1 && s.x2 === win.x2 && s.y2 === win.y2),
  "fog occluders omit windows");
assert.equal(isFogPlacementChrome(win), true, "windows are FOW placement chrome (hidden in play)");
assert.equal(interactableDoorAt(battle.wallData, 12.05, 14.5), null, "windows are not interact targets");

rememberDynamicVision(battle, hub);
const sight = visionData(battle, hub);
assert.ok(sight.all.has("11:14"), "hero sees own square under hub fog");

// Quest board → depart → ambush expedition keeps fog on and renames the room.
hero.x = 11; hero.y = 14;
runHubAction("talk-durnan", battle, hub, hero);
hero.x = 21; hero.y = 22;
runHubAction("read-board", battle, hub, hero);
const depart = runHubAction("ready-depart", battle, hub, hero);
assert.equal(depart.travelExpedition.id, AMBUSH_ID);
battle._fromTemplate = {actors: true, features: true};
battle.templateArtworkId = "hub-artwork";
battle.unplacedScene = {template: 1};
const hubState = commitRoomState({ battle, room: { name: "Yawning Portal", adventure: "YPHub", kind: "hub" } }, hub, battle);
const expedition = travelExpedition(hubState, structuredClone(triboarAmbushMap));
assert.equal(expedition.currentMap.id, AMBUSH_ID);
assert.equal(expedition.room.kind, "campaign");
assert.equal(expedition.battle.fogEnabled, true, "expedition fog on");
for (const key of ["_fromTemplate", "templateArtworkId", "unplacedScene"]) {
  assert.equal(expedition.battle[key], undefined, "The destination loads its own template and actors");
}
assert.ok(expedition.battle.actors.some((actor) => actor.side === "party" && actor.x != null), "party placed on trail");

// Fly builtin must validate and grant flight via status mods.
const fly = builtinRule("phb|fly");
assert.equal(ruleProblems(fly).join("; "), "", "Fly rule validates");
assert.ok(fly.effects?.some((effect) => effect.status?.flySpeed > 0), "Fly status grants flySpeed");
// Exploration combat-start gate (play.mjs) must tolerate status-only blocks with no damage[].
assert.doesNotThrow(() => {
  fly.effects.some((block) => block.kind !== "healing" && (block.damage?.length || block.condition || block.save));
}, "status-only Fly effects are safe to scan for hostile damage");
assert.equal(
  fly.effects.some((block) => block.kind !== "healing" && (block.damage?.length || block.condition || block.save)),
  false,
  "Fly is status-only and should not force combat",
);
const flyer = makeActor({
  name: "Mage", side: "party", hp: 10, maxHp: 10, ac: 12, initiative: 1, x: 1, y: 1,
  level: 5, spellAbility: 3, spellDC: 13, spellAttack: 5,
  slots: { 3: { current: 2, maximum: 2 } },
});
const flyBattle = newBattle();
flyBattle.actors = [flyer];
const flyMap = { key: "fly-self", cols: 10, rows: 10, size: 5, offsetX: 0, offsetY: 0, regions: [] };
castSpell(
  flyBattle, flyer, flyer,
  { name: "Fly", key: "fly", reference: "phb|fly", edition: "2014", level: 3 },
  3, { map: flyMap }, () => 0.45,
);
assert.equal(modsOf(flyer).flySpeed, 60);
assert.ok(canFly(flyer), "casting Fly on self grants flight");
assert.equal(flyer.slots[3].current, 1, "Fly self-cast spends a 3rd-level slot");

console.log("test-core-play-loops: ok");
