// Eldritch Invocation riders on Eldritch Blast: Agonizing Blast, Repelling Blast, Grasp of Hadar and Lance of Lethargy.
import assert from "node:assert/strict";
import {setup, natural, sequence} from "./spell-test-kit.mjs";
import {speedOf} from "../dist/combat.mjs";

const traits = list => ({edition: "2014", traits: list});
const cast = (list, {level = 5, ability = 3, reference = "phb|eldritch blast", random} = {}) => {
  const kit = setup(reference, {
    caster: {level, spellAbility: ability, classRules: traits(list)},
    random: random ?? sequence([natural(15), .45, natural(15), .45, natural(15), .45, natural(15), .45]),
  });
  const before = kit.targets[0].hp;
  kit.cast(kit.targets[0], {}, reference === "phb|scorching ray" ? 2 : 0);
  return {kit, damage: before - kit.targets[0].hp, target: kit.targets[0]};
};

// ---- Two beams at level 5, no invocations: 1d10 each, no forced movement or slow.
{
  const {damage, target} = cast([]);
  assert.equal(damage, 10, "two 1d10 beams");
  assert.deepEqual([target.x, target.y], [8, 10], "no forced movement");
  assert.equal(target.slowedBy, undefined, "no slow");
}

// ---- Agonizing Blast adds the spellcasting ability modifier to every beam, and only to Eldritch Blast.
{
  assert.equal(cast(["Agonizing Blast"]).damage, 16, "5 + 3 per beam");
  const plain = cast(["Agonizing Blast"], {reference: "phb|scorching ray", random: sequence([natural(15), .45, natural(15), .45, natural(15), .45])});
  const without = cast([], {reference: "phb|scorching ray", random: sequence([natural(15), .45, natural(15), .45, natural(15), .45])});
  assert.equal(plain.damage, without.damage, "Agonizing Blast does not boost other spells");
}

// ---- Repelling Blast pushes 10 feet on every hit.
{
  const {target} = cast(["Repelling Blast"]);
  assert.deepEqual([target.x, target.y], [12, 10], "two hits push twice");
}

// ---- Grasp of Hadar pulls 10 feet, once on each of the warlock's turns.
{
  const {target, kit} = cast(["Grasp of Hadar"]);
  assert.deepEqual([target.x, target.y], [6, 10], "the first hit pulls 10 feet; the second does not pull again");
  assert.equal(kit.battle.log.filter(line => line.includes("pulled")).length, 1, "once per turn");
}

// ---- Repelling Blast wins over Grasp of Hadar on the same hit, so the two do not cancel out.
{
  const {target, kit} = cast(["Repelling Blast", "Grasp of Hadar"]);
  assert.deepEqual([target.x, target.y], [12, 10], "push twice, never pull");
  assert.ok(!kit.battle.log.some(line => line.includes("pulled")));
}

// ---- Lance of Lethargy drops speed by 10 feet until the warlock's next turn.
{
  const {target, kit} = cast(["Lance of Lethargy"]);
  assert.equal(target.slowedBy, kit.caster.id);
  assert.equal(speedOf(target), target.speed - 10);
  assert.equal(kit.battle.log.filter(line => line.includes("Lance of Lethargy")).length, 1, "once per turn");
}

// ---- Level scaling still produces the right number of beams: three at level 11.
{
  const {damage} = cast([], {level: 11, random: sequence(Array.from({length: 6}, (_, index) => index % 2 ? .45 : natural(15)))});
  assert.equal(damage, 15, "three 1d10 beams");
}

console.log("Eldritch Invocations: Agonizing Blast, Repelling Blast, Grasp of Hadar and Lance of Lethargy verified.");
