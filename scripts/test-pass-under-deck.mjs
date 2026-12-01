import assert from "node:assert/strict";

globalThis.localStorage = {
  getItem() { return null; },
  setItem() {},
  removeItem() {},
};
globalThis.sessionStorage = {
  getItem() { return null; },
  setItem() {},
  removeItem() {},
};
globalThis.document = {
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {},
  querySelector() { return null; },
  querySelectorAll() { return []; },
};

const {
  absoluteAltitude,
  absoluteGroundAt,
  actorOnDeck,
  deckAt,
  groundUnder,
  lowerGroundAt,
} = await import("../dist/elevation.mjs");
const { normalizeFloorBands } = await import("../dist/map-walls.mjs");
const { jumpToken, exploreToken, newBattle, previewMovement, makeActor } = await import("../dist/combat.mjs");
const { normalizeTemplate } = await import("../dist/map-templates.mjs");

const map = { cols: 10, rows: 8, key: "bridge", width: 200, height: 160, size: 20, regions: [] };

const bands = normalizeFloorBands([
  {
    id: "cliff-left", name: "West cliff", groundFt: 10,
    cells: ["1:2", "1:3", "1:4", "2:2", "2:3", "2:4"],
  },
  {
    id: "bridge", name: "Plank bridge", groundFt: 10, passUnder: true,
    cells: ["3:3", "4:3", "5:3", "6:3"],
  },
  {
    id: "cliff-right", name: "East cliff", groundFt: 10,
    cells: ["7:2", "7:3", "7:4", "8:2", "8:3", "8:4"],
  },
]);
assert.equal(bands.find((b) => b.id === "bridge").passUnder, true);
assert.equal(bands.find((b) => b.id === "cliff-left").passUnder, undefined);

const battle = newBattle();
battle.terrain = {};
battle.features = [];
battle.wallData = { manual: true, walls: [], doors: [], floorBands: bands };
battle.actors = [];
battle.round = 0;

assert.equal(lowerGroundAt(battle, 4, 3), 0, "stream under bridge stays lower ground 0");
assert.equal(deckAt(battle, 4, 3), 10, "bridge deck is 10");
assert.equal(absoluteGroundAt(battle, 4, 3), 0, "unbound cell ground ignores pass-under deck");
assert.equal(lowerGroundAt(battle, 2, 3), 10, "solid cliff band raises lower ground");
assert.equal(deckAt(battle, 2, 3), null, "cliff is not a deck");

const walker = makeActor({
  name: "Walker", side: "party", hp: 20, maxHp: 20, ac: 15, initiative: 2,
  x: 4, y: 4, speed: 30,
  ability: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
});
battle.actors.push(walker);

const stopNever = () => false;

// Walk under the bridge at absolute 0.
const under = previewMovement(battle, walker, 4, 3, map);
assert.ok(under, "can path onto under-bridge cell");
assert.equal(under.path.at(-1)?.onDeck, false, "under-bridge path stays off deck");
exploreToken(battle, walker, 4, 3, map, stopNever);
assert.equal(walker.x, 4);
assert.equal(walker.y, 3);
assert.equal(actorOnDeck(walker), false);
assert.equal(absoluteAltitude(battle, walker), 0, "walking under does not mount the deck");
assert.equal(groundUnder(battle, walker), 0);

// Jump from stream onto bridge mounts the deck.
walker.x = 4; walker.y = 5; walker.hp = 20; walker.prone = false;
delete walker.onDeck; delete walker.altitudeFt; walker.absoluteAltitudeFt = 0;
jumpToken(battle, walker, 4, 3, map);
assert.equal(walker.x, 4);
assert.equal(walker.y, 3);
assert.equal(actorOnDeck(walker), true, "jump onto deck binds pass-under surface");
assert.equal(absoluteAltitude(battle, walker), 10);
assert.equal(groundUnder(battle, walker), 10);

// Walk along the deck.
const along = previewMovement(battle, walker, 6, 3, map);
assert.ok(along, "can walk along deck");
assert.ok(along.path.every((step) => step.onDeck), "deck walk keeps onDeck steps");
exploreToken(battle, walker, 6, 3, map, stopNever);
assert.equal(walker.x, 6);
assert.equal(actorOnDeck(walker), true);
assert.equal(absoluteAltitude(battle, walker), 10);

// Cliff → deck at matching height without jump.
const climber = makeActor({
  name: "Climber", side: "party", hp: 20, maxHp: 20, ac: 15, initiative: 1,
  x: 2, y: 3, speed: 30,
  ability: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
});
battle.actors = [climber];
climber.absoluteAltitudeFt = 10;
delete climber.onDeck; delete climber.altitudeFt;
assert.equal(groundUnder(battle, climber), 10);
const toDeck = previewMovement(battle, climber, 3, 3, map);
assert.ok(toDeck, "cliff connects to deck at same height");
assert.equal(toDeck.path.at(-1)?.onDeck, true);
exploreToken(battle, climber, 3, 3, map, stopNever);
assert.equal(actorOnDeck(climber), true);
assert.equal(absoluteAltitude(battle, climber), 10);

// Deck → cliff.
exploreToken(battle, climber, 2, 3, map, stopNever);
assert.equal(climber.x, 2);
assert.equal(absoluteAltitude(battle, climber), 10);
assert.equal(actorOnDeck(climber), false, "solid cliff unbinds deck flag");

// Non-passUnder rim band still raises absolute ground for everyone.
const rimBattle = newBattle();
rimBattle.terrain = {};
rimBattle.features = [];
rimBattle.wallData = {
  manual: true, walls: [], doors: [],
  floorBands: normalizeFloorBands([{
    id: "rim", name: "Rim", groundFt: 0, cells: ["1:1"],
  }]),
};
assert.equal(absoluteGroundAt(rimBattle, 1, 1), 0);
assert.equal(deckAt(rimBattle, 1, 1), null);

const template = normalizeTemplate({
  version: 1,
  wallData: {
    walls: [],
    doors: [],
    floorBands: [{ id: "deck", name: "Bridge", groundFt: 10, passUnder: true, cells: ["3:3"] }],
  },
});
assert.equal(template.wallData.floorBands[0].passUnder, true);
assert.equal(template.wallData.floorBands[0].groundFt, 10);

console.log("test-pass-under-deck: ok");
