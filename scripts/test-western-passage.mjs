import assert from "node:assert/strict";
import { jumpToken, makeActor, moveToken, newBattle, opportunity, resolveOpportunity, startInitiative } from "../dist/combat.mjs";
import {
  LEDGE_LIMIT_LB,
  actorsOnLedge,
  checkWesternLedge,
  ledgeCells,
  seedWesternPassage,
  takeLedgeResult,
  weightOnLedge,
  westernPassageStory,
} from "../dist/western-passage.mjs";
import { printedCell } from "../dist/cragmaw-geometry.mjs";

// Region 025 exactly as 5etools draws it: five squares of the printed grid, (8,5) and (8,6)–(11,6).
const passage = [
  [1391, 865], [1483, 948], [1582, 966], [1668, 942], [1726, 982], [1871, 985], [2108, 1114],
  [1985, 1246], [1825, 1126], [1498, 1148], [1320, 997],
];

function hideoutMap() {
  return {
    module: "LMoP", id: "1ab", key: "adventure/LMoP/Cragmaw Hideout.webp",
    cols: 30, rows: 21, size: 165, offsetX: -7, offsetY: -13,
    regions: [{ id: "025", entry: { name: "Western Passage" }, points: passage }],
  };
}

const at = (map, col, row) => printedCell(map, col, row);
const place = (map, actor, col, row) => {
  const cell = at(map, col, row);
  actor.x = cell.x;
  actor.y = cell.y;
  return actor;
};
const stats = { str: 0, dex: 1, con: 0, int: 0, wis: 0, cha: 0 };

function setup() {
  const map = hideoutMap();
  const battle = newBattle();
  battle.wallData = { manual: true, walls: [], doors: [] };
  return { map, battle };
}

const hero = (name, map, col, row, extra = {}) => place(map, makeActor({
  name, side: "party", hp: 40, maxHp: 40, ac: 15, initiative: 1, ability: stats, saves: stats, ...extra,
}), col, row);

// The whole passage is difficult terrain, set once.
{
  const { map, battle } = setup();
  assert.equal(seedWesternPassage(map, battle), true);
  const difficult = Object.entries(battle.terrain).filter(([, kind]) => kind === "difficult").map(([key]) => key);
  assert.deepEqual(difficult.sort(), [[8, 5], [8, 6], [9, 6], [10, 6], [11, 6]].map(([col, row]) => {
    const cell = at(map, col, row);
    return cell.x + ":" + cell.y;
  }).sort(), "rubble and escarpments make every square of the passage difficult");
  assert.equal(seedWesternPassage(map, battle), false, "seeded once");
  const player = setup();
  player.battle.terrain = { [at(player.map, 10, 6).x + ":" + at(player.map, 10, 6).y]: "wall" };
  seedWesternPassage(player.map, player.battle);
  assert.equal(player.battle.terrain[at(player.map, 10, 6).x + ":" + at(player.map, 10, 6).y], "wall", "never paints over a wall");
  assert.equal(seedWesternPassage({ ...map, regions: [] }, newBattle()), false, "the one-room stub has no passage to paint");
  assert.equal(seedWesternPassage({ ...map, id: "other" }, newBattle()), false, "other maps are untouched");
}

// The ledge is the span between the two escarpments, not the rubble at either end.
{
  const { map, battle } = setup();
  const cells = ledgeCells(map, battle).map((cell) => cell.x + ":" + cell.y).sort();
  assert.deepEqual(cells, [9, 10, 11].map((col) => { const cell = at(map, col, 6); return cell.x + ":" + cell.y; }).sort());
}

// Walking the rubble at either end is safe, and so is a light creature on the ledge.
{
  const { map, battle } = setup();
  const west = hero("West", map, 8, 6);
  const goblin = place(map, makeActor({ name: "Goblin", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 1, weight: 40 }), 10, 6);
  battle.actors.push(west, goblin);
  assert.equal(checkWesternLedge(battle, map, west, () => 0), null, "the rubble itself holds");
  assert.equal(checkWesternLedge(battle, map, goblin, () => 0), null, "a 40 lb goblin does not loosen the ledge");
  assert.equal(westernPassageStory(battle).collapsed, false);
  assert.equal(weightOnLedge(battle, goblin), 40);

  // Gear counts: pack the goblin with 70 lb of loot and it is 110 lb on the ledge.
  goblin.items = [{ name: "Stolen ingots", weight: 35, quantity: 2 }];
  assert.equal(weightOnLedge(battle, goblin), 110);
  assert.ok(weightOnLedge(battle, goblin) > LEDGE_LIMIT_LB);
}

// Weights add up across everyone on the ledge, and flyers don't count.
{
  const { map, battle } = setup();
  const goblins = [9, 10, 11].map((col, index) => place(map, makeActor({
    name: "Goblin " + (index + 1), side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 1, weight: 40,
  }), col, 6));
  battle.actors.push(goblins[0], goblins[1]);
  assert.equal(checkWesternLedge(battle, map, goblins[1], () => 0), null, "80 lb is within the limit");
  const bat = place(map, makeActor({ name: "Bat", side: "hostile", hp: 5, maxHp: 5, ac: 12, initiative: 1, weight: 300 }), 11, 6);
  bat.altitudeFt = 10;
  battle.actors.push(bat);
  assert.deepEqual(actorsOnLedge(battle, map).map((actor) => actor.name), ["Goblin 1", "Goblin 2"], "a flyer is not standing on the ledge");
  assert.equal(checkWesternLedge(battle, map, bat, () => 0), null);
  battle.actors.push(goblins[2]);
  const result = checkWesternLedge(battle, map, goblins[2], () => 0);
  assert.ok(result?.collapsed, "three goblins (120 lb) bring it down");
  assert.equal(result.victims.length, 3);
}

// A heavy creature brings the whole mass down east: DC 10 Dex, 2d6 bludgeoning, prone on a failure.
{
  const { map, battle } = setup();
  const fighter = hero("Fighter", map, 10, 6);
  const friend = hero("Friend", map, 9, 6);
  const bystander = hero("Bystander", map, 8, 6);
  battle.actors.push(fighter, friend, bystander);
  const result = checkWesternLedge(battle, map, fighter, () => 0);
  assert.ok(result?.collapsed);
  assert.ok(result.toast?.name);
  assert.equal(westernPassageStory(battle).collapsed, true);
  // random 0: natural 1 on the save (fails DC 10) and the minimum on 2d6.
  for (const actor of [fighter, friend]) {
    assert.equal(actor.hp, 38, actor.name + " takes 2d6 bludgeoning on a failed save");
    assert.ok(actor.prone, actor.name + " falls prone on a failed save");
    assert.ok(actor.x > at(map, 11, 6).x - 1 && actor.x >= at(map, 12, 6).x, actor.name + " tumbles down to the east");
  }
  assert.notDeepEqual([fighter.x, fighter.y], [friend.x, friend.y], "the fallen land on separate squares");
  assert.equal(bystander.hp, 40, "someone off the ledge is untouched");
  assert.ok(!bystander.prone);
  assert.deepEqual([bystander.x, bystander.y], [at(map, 8, 6).x, at(map, 8, 6).y]);
  assert.ok(battle.actionEvents?.some((event) => /Ledge collapse/.test(event.action ?? "")), "the collapse is a recorded hazard");
  assert.equal(checkWesternLedge(battle, map, fighter, () => 0), null, "it only falls once");
}

// An ordinary success halves the rockfall damage. A natural 20 negates it.
for (const [saveRoll,damage] of [[0.90,6],[0.99,0]]) {
  const { map, battle } = setup();
  const nimble = hero("Nimble", map, 10, 6);
  battle.actors.push(nimble);
  let first = true;
  const result = checkWesternLedge(battle, map, nimble, () => {
    if (!first) return 0.99;
    first = false;
    return saveRoll;
  });
  assert.ok(result?.collapsed);
  assert.ok(!nimble.prone, "a made save stays standing");
  assert.equal(nimble.hp, 40 - damage, "the save determines how much of the rockfall damage applies");
  assert.deepEqual(result.dodged, ["Nimble"]);
}


// In combat the ledge is judged on every square walked, not just where the move ends.
{
  const { map, battle } = setup();
  const walker = hero("Walker", map, 8, 6);
  const foe = place(map, makeActor({ name: "Goblin", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 1, weight: 40 }), 3, 14);
  battle.actors.push(walker, foe);
  startInitiative(battle, () => 0.5);
  assert.ok(battle.round, "combat is running");
  // 8,6 → 13,6 crosses all three ledge squares and ends on firm ground.
  moveToken(battle, walker, 13, 6, map);
  const result = takeLedgeResult(battle);
  assert.ok(result?.collapsed, "the ledge gives way as the heavy creature steps onto it");
  assert.equal(westernPassageStory(battle).collapsed, true);
  assert.ok(walker.x < at(map, 13, 6).x, "the move ended at the collapse instead of striding across");
  assert.equal(walker.x, at(map, 12, 6).x, "the walker tumbled down east with the mass");
  assert.ok(result.victims.includes(walker.name), "the walker is caught in the rockfall");
  assert.ok(battle.actionEvents.some(event=>event.saves?.some(save=>save.actor===walker.id)), "the walker rolls a save against the rockfall");
}

// A jump is judged where it lands: leaping clear is safe, landing on the ledge is not.
{
  const over = setup();
  const leaper = hero("Leaper", over.map, 8, 6, { ability: { ...stats, str: 30 } });
  const foe = place(over.map, makeActor({ name: "Goblin", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 1, weight: 40 }), 3, 14);
  over.battle.actors.push(leaper, foe);
  startInitiative(over.battle, () => 0.5);
  jumpToken(over.battle, leaper, 12, 6, over.map);
  assert.equal(takeLedgeResult(over.battle), null, "sailing over the ledge doesn't touch it");
  assert.equal(westernPassageStory(over.battle).collapsed, false);

  const onto = setup();
  const lander = hero("Lander", onto.map, 8, 6, { ability: { ...stats, str: 30 } });
  const foe2 = place(onto.map, makeActor({ name: "Goblin", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 1, weight: 40 }), 3, 14);
  onto.battle.actors.push(lander, foe2);
  startInitiative(onto.battle, () => 0.5);
  jumpToken(onto.battle, lander, 10, 6, onto.map);
  assert.ok(takeLedgeResult(onto.battle)?.collapsed, "landing on the ledge with 150 lb brings it down");
}


// A jump interrupted by an opportunity attack still lands (and is weighed) when it resumes.
{
  const { map, battle } = setup();
  const lander = hero("Lander", map, 8, 6, { ability: { ...stats, str: 30 } });
  const guard = place(map, makeActor({
    name: "Guard", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: -9, weight: 40,
    attacks: [{ name: "Scimitar", bonus: 4, damage: "1d6+2", reach: 5 }],
  }), 7, 6);
  battle.actors.push(lander, guard);
  startInitiative(battle, () => 0.5);
  assert.equal(battle.actors.find((a) => a.id === battle.order[battle.turn ?? 0])?.id, lander.id, "the jumper acts first");
  jumpToken(battle, lander, 10, 6, map);
  assert.ok(opportunity(battle), "leaving the guard's reach offers an opportunity attack");
  assert.equal(westernPassageStory(battle).collapsed, false, "the jump hasn't landed while it is paused");
  assert.equal(lander.x, at(map, 8, 6).x, "the jumper is still at the start of the leap");
  resolveOpportunity(battle, null, () => 0, map); // pass on the attack
  assert.ok(takeLedgeResult(battle)?.collapsed, "landing on the ledge after the reaction brings it down");
  assert.equal(westernPassageStory(battle).collapsed, true);
}

console.log("test-western-passage: ok");
