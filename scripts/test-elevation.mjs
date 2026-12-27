import assert from "node:assert/strict";

const memoryStore = new Map();
globalThis.localStorage = {
  getItem: (key) => memoryStore.has(key) ? memoryStore.get(key) : null,
  setItem: (key, value) => memoryStore.set(key, String(value)),
  removeItem: (key) => memoryStore.delete(key),
};
globalThis.document = {
  dispatchEvent() {},
  addEventListener() {},
  removeEventListener() {},
};

const { makeActor, newBattle, distanceFt, fallingDamage, canFly, changeAltitude } = await import("../dist/combat.mjs");
const { spaceDistance, planarDistance } = await import("../dist/actor-space.mjs");
const { normalizeFeature } = await import("../dist/room-features.mjs");
const {
  absoluteAltitude,
  altitudeOf,
  canStepUp,
  ceilingAt,
  clampAltitude,
  ensureElevationDefaults,
  groundHeightAt,
  normalizeElevation,
  setAltitude,
  syncAbsoluteAltitude,
} = await import("../dist/elevation.mjs");
const { normalizeTemplate, captureTemplateFromBattle, applyMapTemplate } = await import("../dist/map-templates.mjs");
const { trainingMap } = await import("../dist/encounters.mjs");

const map = {
  ...structuredClone(trainingMap),
  module: "LMoP",
  id: "elev-test",
  regions: [
    {
      id: "entry",
      entry: { name: "Cave mouth" },
      points: [[0, 0], [200, 0], [200, 200], [0, 200]],
    },
    {
      id: "hall",
      entry: { name: "Hall" },
      points: [[200, 0], [400, 0], [400, 200], [200, 200]],
    },
  ],
};

const battle = newBattle();
battle.terrain = {};
battle.features = [];
battle.actors = [];
ensureElevationDefaults(battle, map);
assert.equal(battle.ceilingFt, 30, "LMoP defaults to 30 ft ceiling");

const ledge = normalizeFeature({
  kind: "object", name: "Stone ledge", heightFt: 10, x: 3, y: 3, state: "revealed",
  surfaceText: "A ledge.", truthText: "Ten feet up.",
}, { moduleId: "LMoP", mapKey: "elev", regionId: "entry" });
battle.features.push(ledge);
assert.equal(groundHeightAt(battle, 3, 3), 10);
assert.equal(groundHeightAt(battle, 2, 2), 0);

const hero = makeActor({
  name: "Flyer", side: "party", hp: 20, maxHp: 20, ac: 15, initiative: 2,
  x: 2, y: 3, speed: 30, flySpeed: 60,
});
const foe = makeActor({
  name: "Goblin", side: "hostile", hp: 7, maxHp: 7, ac: 15, initiative: 1,
  x: 3, y: 3, speed: 30,
});
battle.actors.push(hero, foe);
syncAbsoluteAltitude(battle, hero);
syncAbsoluteAltitude(battle, foe);
assert.equal(absoluteAltitude(battle, foe), 10, "foe stands on the ledge");
assert.equal(altitudeOf(foe), 0);

// 3D Chebyshev: adjacent horizontally, 10 ft up → 10 ft (not Euclidean ~11).
assert.equal(planarDistance(hero, foe), 5);
assert.equal(spaceDistance(hero, foe), 10);
assert.equal(distanceFt(hero, foe), 10);

assert.equal(canFly(hero), true);
assert.equal(canStepUp(foe, 0, 10), false, "grounded cannot walk up 10 ft");
assert.equal(canStepUp(hero, 0, 10), true, "flyer can");

setAltitude(battle, map, hero, 10, { force: true });
assert.equal(altitudeOf(hero), 10);
assert.equal(absoluteAltitude(battle, hero), 10);
assert.equal(distanceFt(hero, foe), 5, "same absolute height, adjacent → 5 ft melee");

battle.regionCeilings = { hall: 20 };
assert.equal(ceilingAt(battle, map, 1, 1), 30, "entry inherits map ceiling");
assert.equal(ceilingAt({ ceilingFt: 10 }, map, 1, 1), 30, "a board saved with the old default gets the new headroom");
assert.equal(ceilingAt({ ceilingFt: 10, ceilingChosen: true }, map, 1, 1), 10, "a chosen low roof stays");
// hall polygon may or may not contain cell depending on grid — set directly:
battle.regionCeilings.entry = 20;
assert.equal(ceilingAt(battle, map, 1, 1), 20);

hero.altitudeFt = 100;
clampAltitude(battle, map, hero);
assert.ok(absoluteAltitude(battle, hero) <= ceilingAt(battle, map, hero.x, hero.y));

battle.ceilingFt = null; // outdoor / unlimited for fall test
const faller = makeActor({
  name: "Climber", side: "party", hp: 30, maxHp: 30, ac: 14, initiative: 1,
  x: 4, y: 4, speed: 30, flySpeed: 30,
});
battle.actors.push(faller);
setAltitude(battle, map, faller, 30, { force: true });
assert.equal(altitudeOf(faller), 30);
const fall = fallingDamage(battle, faller, 30, { slowFall: false }, () => 0.99);
assert.ok(fall.damage > 0, "30 ft fall deals damage");
// Flying down to land is not a fall; losing the flight up there is.
for (const force of [false, true]) {
  const bird = makeActor({ name: "Bird", side: "party", hp: 30, maxHp: 30, ac: 14, initiative: 1, x: 6, y: 6, speed: 30, flySpeed: 60 });
  battle.actors.push(bird);
  setAltitude(battle, map, bird, 30, { force: true });
  changeAltitude(battle, bird, 0, map, { force });
  assert.deepEqual([altitudeOf(bird), bird.hp, Boolean(bird.prone)], [0, 30, false], "landed unhurt");
  setAltitude(battle, map, bird, 30, { force: true });
  delete bird.flySpeed;
  changeAltitude(battle, bird, 0, map, { force: true });
  assert.ok(bird.hp < 30 && bird.prone, "without flight it is a fall");
  battle.actors.pop();
}
battle.ceilingFt = 10;

const elev = normalizeElevation({ ceilingFt: 10, regions: { a: 20, b: "nope" } });
assert.equal(elev.ceilingFt, 10);
assert.equal(elev.regions.a, 20);
assert.equal(elev.regions.b, undefined);

const template = normalizeTemplate({
  version: 1,
  elevation: { ceilingFt: 10, regions: { entry: 20 } },
  features: [{ kind: "object", name: "Pillar", heightFt: 15, x: 1, y: 1, state: "revealed", surfaceText: "Pillar", truthText: "Pillar" }],
  actors: [],
  fog: { fogEnabled: true },
});
assert.ok(template);
assert.equal(template.elevation.ceilingFt, 10);
assert.equal(template.elevation.regions.entry, 20);
assert.equal(template.features[0].heightFt, 15);

const applied = newBattle();
applied.terrain = {};
applied.features = [];
applied.actors = [];
await applyMapTemplate(map, applied, template);
assert.equal(applied.ceilingFt, 10);
assert.equal(applied.regionCeilings.entry, 20);
assert.equal(applied.features[0].heightFt, 15);

applied.actors.push(makeActor({
  name: "Bat", side: "hostile", hp: 1, maxHp: 1, ac: 12, initiative: 3,
  x: 5, y: 5, flySpeed: 30, altitudeFt: 10,
}));
const captured = captureTemplateFromBattle(applied);
assert.equal(captured.elevation.ceilingFt, 10);
assert.equal(captured.actors[0].flySpeed, 30);
assert.equal(captured.actors[0].altitudeFt, 10);

console.log("test-elevation: ok");
