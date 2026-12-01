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
  crossesMapWall,
  dropEdgesBetween,
  isDropEdge,
  jumpFallHeight,
  jumpLandAltitude,
  normalizeDropEdge,
  normalizeFloorBands,
} = await import("../dist/map-walls.mjs");
const { cellsBetweenDropChains } = await import("../dist/wall-geometry.mjs");
const { absoluteGroundAt, groundUnder } = await import("../dist/elevation.mjs");
const { jumpReachFt, jumpToken, previewMovement, fallingDamage, newBattle } = await import("../dist/combat.mjs");
const { absoluteAltitude } = await import("../dist/elevation.mjs");
const { applyMapTemplate, normalizeTemplate } = await import("../dist/map-templates.mjs");

const map = { cols: 8, rows: 8, key: "test", width: 160, height: 160, size: 20 };
const ledge = normalizeDropEdge({ x1: 3, y1: 2, x2: 3, y2: 5 }, { onJump: "fall", fallFt: 30, landAltitudeFt: 0 });
assert.equal(ledge.kind, "drop");
assert.equal(ledge.blocksVision, false);
assert.equal(ledge.onJump, "fall");
assert.equal(ledge.fallFt, 30);
assert.equal(ledge.landAltitudeFt, 0);
assert.ok(isDropEdge(ledge));

const battle = {
  round: 0,
  log: [],
  terrain: {},
  actors: [{
    id: "hero", name: "Hero", side: "party", x: 2, y: 3,
    hp: 40, maxHp: 40, tempHp: 0, speed: 30, size: "M",
    ability: { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
    attacks: [], conditions: [], resist: [], immune: [], vulnerable: [],
    altitudeFt: 0,
    absoluteAltitudeFt: 25,
  }],
  wallData: {
    manual: true,
    walls: [ledge],
    doors: [],
    floorBands: normalizeFloorBands([{
      id: "rim", name: "First floor", groundFt: 0,
      cells: ["3:2", "3:3", "3:4", "4:2", "4:3", "4:4"],
    }]),
  },
  features: [
    { id: "deck", kind: "object", name: "Deck", x: 2, y: 3, heightFt: 25, state: "revealed" },
  ],
};
const actor = battle.actors[0];
assert.equal(absoluteGroundAt(battle, 2, 3), 25, "main deck feature height");
assert.equal(absoluteGroundAt(battle, 4, 3), 0, "rim band ground");
assert.equal(groundUnder(battle, actor), 25);

assert.ok(crossesMapWall(map, { x: 2, y: 3 }, { x: 3, y: 3 }, battle), "walk blocked by drop");
assert.ok(!crossesMapWall(map, { x: 2, y: 3 }, { x: 3, y: 3 }, battle, { jump: true }), "jump may cross fall drop");
assert.equal(dropEdgesBetween(battle.wallData, { x: 2, y: 3 }, { x: 3, y: 3 }).length, 1);
assert.equal(jumpFallHeight(map, { x: 2, y: 3 }, [{ x: 3, y: 3 }], battle), 30);
assert.equal(jumpLandAltitude(map, { x: 2, y: 3 }, [{ x: 3, y: 3 }], battle), 0);
assert.equal(jumpReachFt(actor), 10);

const route = previewMovement(battle, actor, 4, 3, map, { jump: true });
assert.ok(route, "jump path reaches past the ledge");
assert.ok(route.cost <= jumpReachFt(actor));

jumpToken(battle, actor, 4, 3, map);
assert.equal(actor.x, 4);
assert.equal(actor.y, 3);
assert.ok(battle.log.some((line) => /falls 30 ft/i.test(line)), "fall outcome logs");
assert.ok(battle.log.some((line) => /lands at 0 ft/i.test(line)), "land altitude logs");
assert.equal(absoluteAltitude(battle, actor), 0, "lands on rim altitude");
assert.ok(actor.hp < 40 || actor.prone, "falling damage or prone applied");

const deep = normalizeDropEdge({ x1: 5, y1: 0, x2: 5, y2: 7 }, { onJump: "fall", fallFt: 140 });
battle.wallData.walls.push(deep);
actor.x = 4; actor.y = 3; actor.hp = 40; actor.prone = false;
actor.altitudeFt = 0; actor.absoluteAltitudeFt = 0;
const outerOnly = jumpFallHeight(map, { x: 2, y: 3 }, [{ x: 3, y: 3 }, { x: 4, y: 3 }], {
  ...battle,
  wallData: { ...battle.wallData, walls: [ledge, deep] },
});
assert.equal(outerOnly, 30, "path that only crosses outer edge uses 25/30 not 140");
assert.equal(
  jumpFallHeight(map, { x: 4, y: 3 }, [{ x: 5, y: 3 }], battle),
  140,
  "inner edge alone is the deep fall",
);

const blocked = normalizeDropEdge({ x1: 6, y1: 0, x2: 6, y2: 7 }, { onJump: "block" });
battle.wallData.walls.push(blocked);
assert.ok(crossesMapWall(map, { x: 5, y: 3 }, { x: 6, y: 3 }, battle, { jump: true }), "block outcome stops jumps");

const safe = normalizeDropEdge({ x1: 1, y1: 0, x2: 1, y2: 7 }, { onJump: "cross", fallFt: 40, landAltitudeFt: 10 });
battle.wallData.walls = [safe];
battle.wallData.floorBands = normalizeFloorBands([{
  id: "ledge", name: "Ledge", groundFt: 10, cells: ["2:3"],
}]);
actor.x = 0; actor.y = 3; actor.hp = 40; actor.tempHp = 0; actor.prone = false;
actor.absoluteAltitudeFt = 20; delete actor.altitudeFt;
jumpToken(battle, actor, 2, 3, map);
assert.equal(actor.x, 2);
assert.ok(!battle.log.some((line) => /falls 40/i.test(line)), "safe cross does not fall");
assert.equal(jumpLandAltitude(map, { x: 0, y: 3 }, [{ x: 2, y: 3 }], battle), 10);
assert.equal(absoluteAltitude(battle, actor), 10);

const between = cellsBetweenDropChains(map, [
  { segment: { x1: 1, y1: 1, x2: 6, y2: 1 }, type: "walls", index: 0 },
  { segment: { x1: 6, y1: 1, x2: 6, y2: 6 }, type: "walls", index: 1 },
  { segment: { x1: 6, y1: 6, x2: 1, y2: 6 }, type: "walls", index: 2 },
  { segment: { x1: 1, y1: 6, x2: 1, y2: 1 }, type: "walls", index: 3 },
  { segment: { x1: 3, y1: 3, x2: 4, y2: 3 }, type: "walls", index: 4 },
  { segment: { x1: 4, y1: 3, x2: 4, y2: 4 }, type: "walls", index: 5 },
  { segment: { x1: 4, y1: 4, x2: 3, y2: 4 }, type: "walls", index: 6 },
  { segment: { x1: 3, y1: 4, x2: 3, y2: 3 }, type: "walls", index: 7 },
]);
assert.ok(between.includes("2:2"), "annulus includes between cell");
assert.ok(!between.includes("3:3"), "annulus excludes inner ring interior when closed");

const dmg = fallingDamage(battle, actor, 10, { slowFall: false }, () => 0.99);
assert.ok(dmg.damage >= 0);

const legacyDrop = { x1: 2, y1: 0, x2: 2, y2: 4, blocksVision: false, blocksMovement: true };
const template = normalizeTemplate({
  version: 1,
  wallData: {
    walls: [legacyDrop, normalizeDropEdge({ x1: 4, y1: 0, x2: 4, y2: 4 }, { onJump: "block", fallFt: 20 })],
    doors: [],
    floorBands: [{ id: "a", name: "Rim", groundFt: 0, cells: ["3:1"] }],
  },
});
assert.equal(template.wallData.walls[0].kind, "drop");
assert.equal(template.wallData.walls[0].onJump, "fall");
assert.equal(template.wallData.floorBands[0].groundFt, 0);
const played = newBattle();
await applyMapTemplate(map, played, template);
assert.ok(played.wallData?.manual);
assert.equal(played.wallData.floorBands.length, 1);
assert.ok(crossesMapWall(map, { x: 1, y: 1 }, { x: 2, y: 1 }, played), "played map blocks walk at drop");

console.log("test-drop-jump: ok");
