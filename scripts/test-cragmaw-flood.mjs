import assert from "node:assert/strict";
import { makeActor, newBattle } from "../dist/combat.mjs";
import {
  FLOOD_LEVER_ID,
  FLOOD_SPINE,
  LOOKOUT_REGION,
  checkLookoutFlood,
  floodCells,
  floodSpine,
  floodStory,
  releaseCragmawFlood,
} from "../dist/cragmaw-flood.mjs";
import { printedCell, printedRect } from "../dist/cragmaw-geometry.mjs";

// The printed 165 px grid of the real Cragmaw Hideout art; regions are in map pixels.
function hideoutMap() {
  return {
    module: "LMoP",
    id: "1ab",
    key: "adventure/LMoP/Cragmaw Hideout.webp",
    cols: 30,
    rows: 21,
    size: 165,
    offsetX: -7,
    offsetY: -13,
    regions: [
      { id: "029", entry: { name: "5. Overpass" }, points: printedRect(14, 3, 20, 5) },
      { id: "034", entry: { name: "7. Twin Pools Cave" }, points: printedRect(21, 3, 28, 9) },
      { id: "025", entry: { name: "Western Passage" }, points: printedRect(8, 5, 11, 6) },
      { id: "021", entry: { name: "3. Kennel" }, points: printedRect(14, 9, 19, 12) },
      { id: "02f", entry: { name: "6. Goblin Den" }, points: printedRect(3, 4, 9, 10) },
    ],
  };
}

const at = (map, col, row) => printedCell(map, col, row);

function place(actor, map, col, row) {
  const cell = at(map, col, row);
  actor.x = cell.x;
  actor.y = cell.y;
  return actor;
}

const saves = { str: -1, dex: 2, con: 0, int: 0, wis: 0, cha: -1 };
const stats = { str: -1, dex: 2, con: 0, int: 0, wis: 0, cha: -1 };
function setup() {
  const map = hideoutMap();
  const battle = newBattle();
  battle.wallData = { manual: true, walls: [], doors: [] };
  const lookoutCell = at(map, 15, 4);
  battle.features = [{
    id: FLOOD_LEVER_ID,
    regionId: "029",
    kind: "mechanism",
    name: "Flood signal",
    state: "revealed",
    surfaceText: "signal",
    truthText: "dam",
    outcomes: [],
    x: lookoutCell.x,
    y: lookoutCell.y,
  }];
  const hero = place(makeActor({
    name: "Fighter", side: "party", hp: 20, maxHp: 20, ac: 16, initiative: 1,
    ability: { str: 2, dex: 1, con: 2, int: 0, wis: 0, cha: 0 },
    saves: { str: 4, dex: 1, con: 2, int: 0, wis: 0, cha: 0 },
  }), map, 12, 9);
  const goblin = place(makeActor({
    name: "Goblin", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 2, ability: stats, saves,
  }), map, 13, 8);
  // The lookout stands on the bridge, 20 ft above the stream.
  const lookout = place(makeActor({
    name: "Lookout", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 2,
    origin: LOOKOUT_REGION, sight: 90, ability: stats, saves,
  }), map, 15, 4);
  lookout.altitudeFt = 20;
  lookout.absoluteAltitudeFt = 20;
  // Goblins at the dam, a sentry in the kennel steps and a scrambler halfway up the wall.
  const damGoblin = place(makeActor({
    name: "Dam goblin", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 2, ability: stats, saves,
  }), map, 25, 5);
  const kennelGoblin = place(makeActor({
    name: "Kennel goblin", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 2, ability: stats, saves,
  }), map, 15, 10);
  const climber = place(makeActor({
    name: "Climber", side: "party", hp: 20, maxHp: 20, ac: 14, initiative: 1,
    ability: { str: 2, dex: 1, con: 2, int: 0, wis: 0, cha: 0 },
    saves: { str: 4, dex: 1, con: 2, int: 0, wis: 0, cha: 0 },
  }), map, 12, 10);
  climber.altitudeFt = 10;
  climber.absoluteAltitudeFt = 10;
  battle.actors.push(hero, goblin, lookout, damGoblin, kennelGoblin, climber);
  return { map, battle, hero, goblin, lookout, damGoblin, kennelGoblin, climber };
}

const { map, battle, hero, goblin, lookout, damGoblin, kennelGoblin, climber } = setup();

// The flood covers the pools and the whole tunnel from the pools to the cave mouth ...
const water = new Set(floodCells(map, battle).map((cell) => cell.x + ":" + cell.y));
const wet = (col, row) => { const cell = at(map, col, row); return water.has(cell.x + ":" + cell.y); };
assert.ok(wet(25, 5), "the twin pools are part of the flood");
assert.ok(wet(20, 3), "the stream below the pools floods");
assert.ok(wet(15, 4), "the stream under the bridge floods");
assert.ok(wet(12, 9), "the steep passage floods");
assert.ok(wet(12, 12), "the steps up to the kennel flood");
assert.ok(wet(10, 19), "the stream out of the cave mouth floods");
// ... and nothing else: not the Western Passage, kennel, den or the lair's side rooms.
assert.ok(!wet(10, 6), "the western passage is not the flood");
assert.ok(!wet(16, 10), "the kennel stays dry");
assert.ok(!wet(5, 6), "the goblin den stays dry");
assert.ok(!wet(18, 16), "the goblin blind stays dry");
assert.equal(floodSpine(map).length, FLOOD_SPINE.length);

const first = releaseCragmawFlood(battle, map, hero, () => 0);
assert.equal(floodStory(battle).released, true);
assert.ok(first?.toast?.name);
assert.ok(first.cells > 0);
const key = (col, row) => { const cell = at(map, col, row); return cell.x + ":" + cell.y; };
assert.equal(battle.terrain[key(12, 9)], "water", "tunnel painted water");
assert.equal(battle.terrain[key(25, 5)], "water", "pools painted water");
assert.equal(battle.terrain[key(10, 19)], "water", "cave mouth painted water");
assert.equal(battle.terrain[key(16, 10)], undefined, "kennel not painted");
assert.equal(battle.features[0].state, "triggered");
assert.ok(battle.actionEvents?.some((event) => event.visual?.url?.includes("blfx-tidal-wave")),
  "flood action includes tidal-wave visual");

// Book rules: the hero is beside the kennel steps, so fails the DC 10 Dex save to get clear, fails
// the DC 15 Str save to hold on, and is knocked prone, hurt (1d6) and washed down to the cave mouth.
assert.ok(battle.log.some((line) => /Fighter Dexterity save \(DC 10\)/.test(line)), "near the steps there is a Dex save to get clear");
assert.ok(battle.log.some((line) => /Fighter Strength save \(DC 15\)/.test(line)), "holding on is a DC 15 Strength save");
assert.ok(hero.prone, "failed save knocks prone");
assert.equal(hero.hp, 19, "1d6 bludgeoning on the failed save (minimum roll)");
const end = at(map, 10, 19);
assert.deepEqual([hero.x, hero.y], [end.x, end.y], "hero is washed down to the cave mouth");
assert.ok(battle.log.some((line) => /Fighter is knocked prone and washed downstream, taking 1 bludgeoning/.test(line)));
assert.ok(goblin.hp < 7 && goblin.prone, "goblin in the tunnel is swept");

// Elevated creatures and the goblins at the dam are above or clear of the surge.
assert.equal(lookout.hp, 7, "the bridge lookout is untouched");
assert.ok(!lookout.prone);
assert.deepEqual([lookout.x, lookout.y], [at(map, 15, 4).x, at(map, 15, 4).y]);
assert.equal(damGoblin.hp, 7, "goblins at the dam are not swept by their own flood");
assert.ok(!damGoblin.prone);
assert.equal(climber.hp, 20, "a creature climbing out of reach is safe");
assert.ok(!climber.prone);
assert.equal(kennelGoblin.hp, 7, "the kennel is outside the tunnel");

const second = releaseCragmawFlood(battle, map, hero, () => 0);
assert.equal(second.already, true, "second release is a no-op");

// A lone hero in the tunnel, with scripted d20s.
function lone(col, row, rolls) {
  const map = hideoutMap();
  const battle = newBattle();
  battle.wallData = { manual: true, walls: [], doors: [] };
  const lonely = place(makeActor({
    name: "Scout", side: "party", hp: 20, maxHp: 20, ac: 16, initiative: 1,
    ability: stats, saves: stats,
  }), map, col, row);
  battle.actors.push(lonely);
  const queue = [...rolls];
  const result = releaseCragmawFlood(battle, map, lonely, () => queue.length ? queue.shift() : 0);
  return { battle, hero: lonely, result };
}
const dodged = lone(12, 6, [0.99]);
assert.deepEqual(dodged.result.clear, ["Scout"], "a good Dex save beside the passage gets you clear");
assert.ok(!dodged.hero.prone && dodged.hero.hp === 20, "no damage when you get clear");
assert.ok(!dodged.battle.log.some((line) => /Strength save/.test(line)), "no Strength save once clear");
const gripped = lone(12, 6, [0, 0.99]);
assert.deepEqual(gripped.result.held, ["Scout"], "failing Dex but passing Str holds on");
assert.ok(!gripped.hero.prone && gripped.hero.hp === 20, "holding on costs nothing");
const open = lone(18, 3, [0]);
assert.ok(!open.battle.log.some((line) => /Dexterity save/.test(line)), "mid-tunnel there is nowhere to get clear, so no Dex save");
assert.ok(open.hero.prone && open.hero.hp === 19, "failing the Str save is prone plus 1d6");
const edge = at(hideoutMap(), 10, 19);
assert.deepEqual([open.hero.x, open.hero.y], [edge.x, edge.y]);
const strong = lone(18, 3, [0.99]);
assert.deepEqual(strong.result.held, ["Scout"], "a high Str roll holds on");
assert.ok(!strong.hero.prone);

const watch = setup();
const spotted = checkLookoutFlood(watch.battle, watch.map, watch.hero, () => 0);
assert.ok(spotted, "lookout spotting releases the flood");
assert.equal(spotted.lookout?.id, watch.lookout.id);
assert.equal(floodStory(watch.battle).released, true);
assert.ok(checkLookoutFlood(watch.battle, watch.map, watch.hero, () => 0) == null, "lookout flood only once");

// A lookout standing at stream level still never washes himself away.
const ground = setup();
delete ground.lookout.altitudeFt;
delete ground.lookout.absoluteAltitudeFt;
place(ground.lookout, ground.map, 16, 4);
const flooded = checkLookoutFlood(ground.battle, ground.map, ground.hero, () => 0);
assert.ok(flooded, "ground-level lookout still signals");
assert.equal(ground.lookout.hp, 7, "the lookout who raised the flood is not swept");
assert.ok(!ground.lookout.prone);


// A lethal hit mid-surge must not abort it: the dead stay put and everyone else still resolves.
{
  const doomed = setup();
  doomed.goblin.hp = 1;
  doomed.battle.actors.reverse(); // the goblin resolves before the hero
  const before = [doomed.goblin.x, doomed.goblin.y];
  let outcome;
  assert.doesNotThrow(() => { outcome = releaseCragmawFlood(doomed.battle, doomed.map, doomed.hero, () => 0); });
  assert.ok(doomed.goblin.dead, "the flood killed the goblin");
  assert.deepEqual([doomed.goblin.x, doomed.goblin.y], before, "a creature killed by the surge isn't moved");
  assert.ok(doomed.hero.prone && doomed.hero.hp === 19, "the rest of the tunnel still resolves after a death");
  assert.ok(outcome.swept.includes("Goblin") && outcome.swept.includes("Fighter"));
  assert.ok(doomed.battle.log.some((line) => /Goblin is drowned by the surge/.test(line)));
}

console.log("test-cragmaw-flood: ok");
