import assert from "node:assert/strict";
import { condition, makeActor, newBattle } from "../dist/combat.mjs";
import { addCondition } from "../dist/combat.mjs";
import { engageEnemy } from "../dist/exploration.mjs";
import { passivePerception, resolveEncounterSurprise, stealthModifier } from "../dist/surprise.mjs";

const map = {
  width: 500, height: 500, cols: 20, rows: 20, size: 25,
  cellWidth: 25, cellHeight: 25, offsetX: 0, offsetY: 0, regions: [],
};

// --- Helpers ---
assert.equal(passivePerception({ passivePerception: 14 }), 14);
assert.equal(passivePerception({ ability: { wis: 2 }, skillBonuses: { perception: 5 } }), 15);
assert.equal(stealthModifier({ skillBonuses: { stealth: 6 } }), 6);
assert.equal(stealthModifier({ ability: { dex: 2 } }), 2);

function setup() {
  const battle = newBattle();
  battle.wallData = { manual: true, walls: [], doors: [] };
  const hero = makeActor({
    name: "Scout", side: "party", hp: 12, maxHp: 12, ac: 14, initiative: 2,
    x: 5, y: 5, ability: { wis: 1, dex: 2 }, skillBonuses: { stealth: 4 },
    passivePerception: 11,
  });
  const foe = makeActor({
    name: "Bandit", side: "hostile", hp: 10, maxHp: 10, ac: 12, initiative: 1,
    x: 8, y: 5, ability: { dex: 2, wis: 0 }, skillBonuses: { stealth: 6 },
    attacks: [{ name: "Scimitar", bonus: 3, damage: "1d6+1", type: "slashing", reach: 5 }],
  });
  battle.actors.push(hero, foe);
  return { battle, hero, foe };
}

// Open fight — both visible → no surprise.
{
  const { battle, hero, foe } = setup();
  const reason = engageEnemy(battle, map, hero, foe, true, () => 0.5);
  assert.ok(reason);
  assert.ok(battle.round);
  assert.ok(!condition(hero, "Surprised"), "open spotted fight: party not surprised");
  assert.ok(!condition(foe, "Surprised"), "open spotted fight: foe not surprised");
}

// Hidden hostiles ambush a low-passive PC.
{
  const { battle, hero, foe } = setup();
  addCondition(battle, foe, "Hidden", 3600);
  const reason = engageEnemy(battle, map, hero, foe, false, () => 0.99);
  assert.match(reason, /Surprise/);
  assert.ok(condition(hero, "Surprised"), "hidden foe surprises low passive");
  assert.ok(!condition(foe, "Surprised"));
}

// Already noticed the threat → not surprised even if foe was Hidden.
{
  const { battle, hero, foe } = setup();
  addCondition(battle, foe, "Hidden", 3600);
  engageEnemy(battle, map, hero, foe, true, () => 0.99);
  assert.ok(!condition(hero, "Surprised"), "noticed=true marks party aware");
}

// High passive beats Stealth.
{
  const { battle, hero, foe } = setup();
  hero.passivePerception = 30;
  addCondition(battle, foe, "Hidden", 3600);
  engageEnemy(battle, map, hero, foe, false, () => 0.99);
  assert.ok(!condition(hero, "Surprised"), "passive 30 beats Stealth");
}

// Hidden party ambushes a visible foe.
{
  const { battle, hero, foe } = setup();
  foe.passivePerception = 10;
  addCondition(battle, hero, "Hidden", 3600);
  const reason = engageEnemy(battle, map, hero, foe, false, () => 0.99);
  assert.match(reason, /Surprise/);
  assert.ok(condition(foe, "Surprised"), "hidden party surprises foe");
  assert.ok(!condition(hero, "Surprised"));
}

// Direct resolver: denySurpriseFrom party.
{
  const { battle, hero, foe } = setup();
  addCondition(battle, hero, "Hidden", 3600);
  addCondition(battle, foe, "Hidden", 3600);
  const result = resolveEncounterSurprise(battle, map, new Set([hero.id, foe.id]), {
    random: () => 0.99,
    denySurpriseFrom: ["party"],
  });
  assert.ok(condition(hero, "Surprised") || result.checks.some((c) => c.from === "hostile"),
    "hostiles can still surprise");
  assert.ok(!condition(foe, "Surprised"), "party denied from surprising");
}

console.log("test-surprise: ok");
