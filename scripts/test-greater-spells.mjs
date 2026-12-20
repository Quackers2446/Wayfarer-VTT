// Polymorph, Time Stop, Antimagic Field, Wish and the higher resurrections.
import assert from 'node:assert/strict';
import {applyDamage, canTakeTurn, endConcentration, endTurn, rollStrike, speedOf, turnView} from '../dist/combat.mjs';
import {restParty} from '../dist/class-actions.mjs';
import {modsOf} from '../dist/conditions.mjs';
import {setup, natural, fixed, map, addRule} from './spell-test-kit.mjs';

const low = fixed(natural(2)), high = fixed(natural(19));

// Polymorph: a failed save swaps the whole creature, excess damage carries over, and concentration holds it.
{
  const s = setup('phb|polymorph', {targets: [{cr: '5', attacks: [{name: 'Claw', bonus: 8, damage: '2d8+4', type: 'slashing'}]}], random: low});
  const foe = s.byId.target;
  s.cast(foe, {beast: 'mm|frog'});
  assert.equal(foe.wildShape?.polymorph, 'caster');
  assert.equal(foe.statName, 'Frog');
  assert.equal(s.caster.concentration.name, 'Polymorph');
  applyDamage(s.battle, foe, foe.hp + 7, 'fire');
  assert.equal(foe.wildShape, undefined);
  assert.equal(foe.hp, 193);
  assert.equal(foe.attacks[0].name, 'Claw');
  assert.equal(s.caster.concentration, undefined);
  s.cast(foe, {beast: 'mm|frog'});
  endConcentration(s.battle, s.caster);
  assert.equal(foe.statName === 'Frog', false);
  const resisted = setup('phb|polymorph', {targets: [{cr: '5'}], random: high});
  resisted.cast(resisted.byId.target);
  assert.equal(resisted.byId.target.wildShape, undefined);
  assert.equal(resisted.caster.concentration, undefined);
  const small = setup('phb|polymorph', {targets: [{cr: '1/4'}], random: low});
  assert.throws(() => small.cast(small.byId.target, {beast: 'mm|allosaurus'}), /no stronger/);
}

// Time Stop: extra turns, everyone else frozen, ended by touching another creature.
{
  const s = setup('phb|time stop', {allies: [{id: 'ally', x: 4, y: 12, initiative: 90}], random: fixed(.45)});
  assert.ok(canTakeTurn(s.battle, s.byId.ally), 'the party shares this turn');
  const dagger = {name: 'Dagger', bonus: 5, damage: '1d4+2', type: 'piercing', reach: 5};
  s.cast(s.caster, {}, 9);
  const turns = s.battle.timeStop.turns;
  assert.ok(turns >= 2 && turns <= 5);
  const foe = s.byId.target;
  assert.equal(modsOf(foe).noReactions, true);
  assert.equal(canTakeTurn(s.battle, s.byId.ally), false);
  assert.equal(endTurn(s.battle, fixed(.45), s.caster), s.caster);
  assert.equal(turnView(s.battle, s.caster).action, null);
  assert.equal(s.battle.timeStop.turns, turns - 1);
  foe.x = s.caster.x + 1;
  rollStrike(s.battle, s.caster, foe, dagger, {map}, fixed(.45));
  assert.equal(s.battle.timeStop, undefined);
  assert.equal(modsOf(foe).noReactions, false);
  assert.ok(canTakeTurn(s.battle, s.byId.ally));
}

// Antimagic Field: no casting, no spell effects and no magic weapons inside it.
{
  const s = setup('phb|antimagic field', {allies: [{id: 'ally', x: 3, y: 10}]});
  const ally = s.byId.ally;
  ally.conditions = [{name: 'Haste effect', spell: 'phb|haste', concentration: 'someone', expires: 9999, mods: {speedMultiplier: 2}}];
  ally.speed = 30;
  assert.equal(speedOf(ally), 60);
  s.cast(s.caster, {}, 8);
  assert.equal(s.caster.concentration?.name, 'Antimagic Field');
  assert.equal(ally.antimagic, true);
  assert.equal(speedOf(ally), 30);
  const bolt = addRule(s, 'phb|fire bolt');
  assert.throws(() => bolt.cast(s.byId.target, {}, 0), /Antimagic/);
  endConcentration(s.battle, s.caster);
  assert.equal(ally.antimagic, undefined);
  assert.equal(speedOf(ally), 60);
}

// Wish: a duplicated spell costs nothing; anything else strains the caster.
{
  const s = setup('phb|wish', {random: fixed(.9)});
  s.cast(s.caster, {wish: 'spell:phb|fireball'}, 9);
  const granted = s.caster.spells.find(spell => spell.castUsage?.wish);
  assert.equal(granted.name, 'Fireball');
  const slots = structuredClone(s.caster.slots), before = s.byId.target.hp;
  const {castSpell} = await import('../dist/combat.mjs');
  castSpell(s.battle, s.caster, undefined, granted, 0, {map, square: {x: 8, y: 10}}, low);
  assert.ok(s.byId.target.hp < before);
  assert.deepEqual(s.caster.slots, slots);
  assert.equal(s.caster.spells.length, 0);
  assert.equal(s.caster.wishStrain, undefined);

  const other = setup('phb|wish', {allies: [{id: 'ally', x: 4, y: 10, hp: 3}], random: fixed(.9), combat: false, caster: {hp: 500, maxHp: 500}});
  other.caster.currency = {gp: 1};
  other.cast(other.caster, {wish: 'heal'}, 9);
  assert.equal(other.byId.ally.hp, 100);
  assert.equal(other.caster.wishStrain, true);
  other.cast(other.caster, {wish: 'resist:fire'}, 9);
  assert.ok(modsOf(other.byId.ally).resist.includes('fire'));
  assert.ok(other.caster.hp < 500, 'strain burns the second wish');
  other.cast(other.caster, {wish: 'wealth'}, 9);
  assert.equal(other.caster.currency.gp, 25001);
  restParty(other.battle, true, {advance: false, random: fixed(.45)});
  assert.equal(other.caster.wishStrain, undefined);
}

// Raise Dead stands a corpse up at 1 HP with a penalty that wears off; True Resurrection restores everything.
for (const [name, level, hp, cost, penalty] of [['raise dead', 5, 1, 500, 4], ['resurrection', 7, 100, 1000, 4], ['true resurrection', 9, 100, 25000, undefined]]) {
  const s = setup('phb|' + name, {combat: false, allies: [{id: 'ally', x: 3, y: 10, hp: 0, dead: true, defeatedElapsed: 0}],
    caster: {items: [{name: 'Diamond (' + cost.toLocaleString('en-US') + ' gp)', quantity: 1}]}});
  const ally = s.byId.ally;
  s.cast(ally, {}, level);
  assert.equal(ally.dead, false, name);
  assert.equal(ally.hp, hp, name);
  assert.equal(ally.conditions?.find(entry => entry.penalty)?.penalty, penalty, name);
  if (penalty) {
    restParty(s.battle, true, {advance: false, random: fixed(.45)});
    assert.equal(ally.conditions.find(entry => entry.penalty).penalty, 3);
  }
}

console.log('greater spells ok');
