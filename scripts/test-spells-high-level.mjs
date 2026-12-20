import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setup, natural, face, sequence, passUntil, hasStatus, map, place, addRule} from './spell-test-kit.mjs';
import {builtinList, builtinRule} from '../dist/spell-library/index.mjs';
import {ruleProblems} from '../dist/spell-rule-schema.mjs';
import {advanceTime, canStand, endTurn, turnAction, turnView, applyDamage, addCondition, swingsOf, attacksLeft} from '../dist/combat.mjs';
import {modsOf} from '../dist/conditions.mjs';
import {createSpellCommand} from '../dist/session-commands.mjs';

const low = () => .01, high = () => .99;
const tough = {hp: 1000, maxHp: 1000};

// Every rule of 6th level and up is valid, and there is something to cast at each of those levels.
const big = builtinList().filter(rule => rule.level >= 6);
for (const rule of big) assert.deepEqual(ruleProblems(rule), [], rule.name);
for (const level of [6, 7, 8, 9]) assert.ok(big.filter(rule => rule.level === level).length >= 8, 'level ' + level);

// ── 6th ──
{
  const s = setup('phb|harm', {allies: [{x: 3, y: 10, hp: 200, maxHp: 200}]});
  const ally = s.allies[0];
  s.cast(ally);
  assert.equal(ally.hp, 158);
  assert.equal(ally.maxHp, 158, 'failed save lowers the maximum');
  s.caster.items = [{name: 'Diamond dust (100 gp)', quantity: 1}];
  addRule(s, 'phb|greater restoration').cast(ally);
  assert.equal(ally.maxHp, 200);
  assert.equal(ally.hp, 158, 'restoring the maximum is not healing');
}
{
  const s = setup('phb|harm', {targets: [{hp: 20}]});
  s.cast(s.targets[0]);
  assert.equal(s.targets[0].hp, 1, 'Harm never kills');
  assert.equal(s.targets[0].maxHp, 181);
  advanceTime(s.battle, 3600);
  assert.equal(s.targets[0].maxHp, 200);
  assert.equal(s.targets[0].hp, 1, 'ending the reduction does not heal');
}
{
  const s = setup('phb|circle of death');
  s.cast(null, {square: {x: 8, y: 10}}, 7);
  assert.equal(s.targets[0].hp, 200 - 30);
}
{
  const s = setup('phb|blade barrier', {targets: [{x: 8, y: 14}]});
  s.cast(null, {square: {x: 8, y: 8}, end: {x: 8, y: 12}});
  assert.equal(s.targets[0].hp, 200);
  passUntil(s, 'target');
  place(s.targets[0], 8, 12);
  turnAction(s.battle, s.targets[0], 'dash');
  assert.ok(s.battle.spellZones[0].difficult);
}
{
  const s = setup('phb|ottos irresistible dance');
  const foe = s.targets[0];
  s.cast(foe);
  assert.ok(hasStatus(foe, 'Dancing') && modsOf(foe).speedZero);
  passUntil(s, 'target');
  turnAction(s.battle, foe, 'escape', high);
  assert.ok(!hasStatus(foe, 'Dancing'));
  assert.ok(!s.caster.concentration);
}
{
  const s = setup('phb|flesh to stone', {random: low});
  const foe = s.targets[0];
  s.cast(foe);
  assert.ok(hasStatus(foe, 'Restrained'));
  for (let turn = 0; turn < 3; turn++) { passUntil(s, 'target', low); endTurn(s.battle, low); }
  assert.ok(hasStatus(foe, 'Petrified') && !hasStatus(foe, 'Restrained'));
  assert.ok(s.caster.concentration);
  const freed = setup('phb|flesh to stone', {random: low});
  freed.cast(freed.targets[0]);
  for (let turn = 0; turn < 3; turn++) { passUntil(freed, 'target', high); endTurn(freed.battle, high); }
  assert.ok(!hasStatus(freed.targets[0], 'Restrained') && !freed.caster.concentration);
}
{
  const s = setup('xge|mental prison');
  s.cast(s.targets[0]);
  assert.equal(s.targets[0].hp, 200 - 25);
  assert.ok(hasStatus(s.targets[0], 'Restrained'));
  const saved = setup('xge|mental prison', {targets: [{saves: {int: 20}}]});
  saved.cast(saved.targets[0]);
  assert.equal(saved.targets[0].hp, 175);
  assert.ok(!saved.caster.concentration);
}
{
  const s = setup('phb|heroes feast', {allies: [{}]});
  assert.throws(() => s.cast(s.allies[0]), /too long/);
  const rest = setup('phb|heroes feast', {allies: [{}], combat: false});
  const ally = rest.allies[0];
  rest.cast(ally);
  assert.equal(ally.maxHp, 110);
  assert.equal(ally.hp, 110);
  addCondition(rest.battle, ally, 'Frightened', 60);
  assert.ok(!hasStatus(ally, 'Frightened'));
}
{
  const s = setup('xge|tensers transformation', {caster: {swings: 1}});
  s.cast(null);
  assert.equal(s.caster.tempHp, 50);
  assert.equal(swingsOf(s.caster), 2);
  assert.equal(attacksLeft(s.battle, s.caster), 2);
  const bolt = addRule(s, 'phb|harm');
  assert.throws(() => bolt.cast(s.targets[0]), /can’t cast/);
  applyDamage(s.battle, s.caster, 60, 'fire', false, high, s.targets[0]);
  s.caster.tempHp = 20;
  s.caster.concentration && addCondition(s.battle, s.caster, 'Unconscious', 6);
  assert.equal(s.caster.tempHp, 0, 'the temporary hit points end with the spell');
}

// ── 7th ──
{
  const s = setup('phb|finger of death');
  s.cast(s.targets[0]);
  assert.equal(s.targets[0].hp, 200 - 58);
}
{
  const s = setup('phb|fire storm', {targets: [{x: 9, y: 10}, {x: 20, y: 10}]});
  assert.throws(() => s.cast(null, {points: [{x: 8, y: 10}, {x: 14, y: 10}]}), /share a side/);
  assert.throws(() => s.cast(null, {points: [{x: 8, y: 10}, {x: 10, y: 12}]}), /share a side/, 'corners are not faces');
  assert.throws(() => s.cast(null, {points: Array.from({length: 11}, (_, i) => ({x: 8 + i, y: 10}))}), /at most 10/);
  s.cast(null, {points: [{x: 8, y: 10}, {x: 9, y: 10}, {x: 11, y: 10}]});
  assert.equal(s.targets[0].hp, 200 - 35, 'overlapping cubes hit once');
  assert.equal(s.targets[1].hp, 200);
}
{
  const s = setup('phb|delayed blast fireball');
  s.cast(null, {square: {x: 8, y: 10}});
  assert.equal(s.targets[0].hp, 200 - 36);
}
{
  const ray = (rolls, extra) => {
    const s = setup('phb|prismatic spray', {targets: [{x: 6, y: 10, ...extra}]});
    s.random = sequence(rolls);
    const {battle, caster} = s;
    s.fresh();
    return {s, foe: s.targets[0], cast: () => s.cast(null, {square: {x: 6, y: 10}})};
  };
  // The kit reads `kit.random` when casting, so each case sets its own dice.
  const colour = ray([face(4, 8), natural(2)]);
  colour.cast();
  assert.ok(colour.foe.hp < 200, 'a damage ray hurts');
  const two = ray([face(8, 8), face(1, 7), face(2, 7), natural(2)]);
  two.cast();
  assert.ok(two.foe.hp <= 200 - 20, 'two rays');
  const indigo = ray([face(6, 8), natural(2)]);
  indigo.cast();
  assert.ok(hasStatus(indigo.foe, 'Restrained'));
  const violet = ray([face(7, 8), natural(2)]);
  violet.cast();
  assert.ok(hasStatus(violet.foe, 'Blinded'));
  passUntil(violet.s, 'target', low);
  assert.ok(violet.foe.escaped, 'a failed second save banishes a foe');
}
{
  const s = setup('phb|regenerate', {allies: [{hp: 10, x: 3, y: 10}], combat: false});
  s.cast(s.allies[0]);
  assert.equal(s.allies[0].hp, 41);
  advanceTime(s.battle, 60);
  assert.equal(s.allies[0].hp, 51);
}
{
  const s = setup('phb|forcecage');
  s.cast(null, {square: {x: 8, y: 10}});
  const zone = s.battle.spellZones[0];
  assert.equal(zone.cells.length, 16, 'a closed square of bars');
  assert.ok(!canStand(s.battle, s.targets[0], 10, 12, map), 'no diagonal gap at the corners');
  assert.ok(canStand(s.battle, s.targets[0], 9, 11, map), 'the prisoner can move inside');
}
{
  const s = setup('phb|divine word', {targets: [{hp: 15, x: 6, y: 9}, {hp: 25, x: 6, y: 10}, {hp: 35, x: 6, y: 11}, {hp: 45, x: 7, y: 9}, {hp: 100, x: 7, y: 10}]});
  const [a, b, c, d, e] = s.targets;
  s.cast(a, {targets: [b, c, d, e]});
  assert.ok(a.dead);
  assert.ok(hasStatus(b, 'Stunned') && hasStatus(b, 'Blinded') && hasStatus(b, 'Deafened'));
  assert.ok(hasStatus(c, 'Blinded') && !hasStatus(c, 'Stunned'));
  assert.ok(hasStatus(d, 'Deafened') && !hasStatus(d, 'Blinded'));
  assert.equal(e.conditions?.length ?? 0, 0);
}
{
  const s = setup('phb|mordenkainens sword');
  s.cast(null, {square: {x: 7, y: 10}});
  const sword = s.battle.actors.find(actor => actor.summoner === 'caster');
  assert.ok(sword.spectralWeapon && sword.untargetable);
  assert.equal(sword.attacks[0].damage, '3d10');
}

// ── 8th ──
{
  const s = setup('phb|sunburst');
  s.cast(null, {square: {x: 8, y: 10}});
  assert.equal(s.targets[0].hp, 200 - 36);
  assert.ok(hasStatus(s.targets[0], 'Blinded'));
}
{
  const s = setup('phb|power word stun', {targets: [{hp: 150}]});
  s.cast(s.targets[0]);
  assert.ok(hasStatus(s.targets[0], 'Stunned'), 'no save on the way in');
  passUntil(s, 'target', high);
  endTurn(s.battle, high);
  assert.ok(!hasStatus(s.targets[0], 'Stunned'));
  const strong = setup('phb|power word stun', {targets: [{hp: 151}]});
  strong.cast(strong.targets[0]);
  assert.ok(!hasStatus(strong.targets[0], 'Stunned'));
  assert.equal(strong.caster.slots[8].current, 3, 'the slot is still spent');
}
{
  const s = setup('phb|dominate monster', {targets: [{creatureType: 'dragon'}]});
  s.cast(s.targets[0], {}, 9);
  assert.ok(hasStatus(s.targets[0], 'Charmed'));
  assert.equal(s.caster.concentration.expires - (s.battle.elapsed ?? 0), 28800);
}
{
  const s = setup('phb|feeblemind');
  const foe = s.targets[0];
  foe.spellDC = 14;
  foe.slots = {6: {current: 1, maximum: 1}};
  s.cast(foe);
  const theirs = addRule(s, 'phb|harm');
  assert.throws(() => theirs.cast(s.caster, {}, 6, foe), /can’t cast/);
}
{
  const s = setup('phb|holy aura', {allies: [{x: 3, y: 10}]});
  s.cast(null);
  assert.ok(hasStatus(s.allies[0], 'Holy Aura') && hasStatus(s.caster, 'Holy Aura'));
  assert.ok(!hasStatus(s.targets[0], 'Holy Aura'));
}
{
  const s = setup('phb|incendiary cloud');
  s.cast(null, {square: {x: 8, y: 10}});
  assert.equal(s.targets[0].hp, 200 - 40);
  const dark = setup('xge|maddening darkness');
  dark.cast(null, {square: {x: 8, y: 10}});
  passUntil(dark, 'target');
  assert.equal(dark.targets[0].hp, 200 - 32);
}
{
  const s = setup('xge|abi dalzims horrid wilting', {targets: [{}, {creatureType: 'construct'}]});
  s.cast(null, {square: {x: 8, y: 10}});
  assert.equal(s.targets[0].hp, 200 - 48);
  assert.equal(s.targets[1].hp, 200);
}
{
  const s = setup('phb|maze', {targets: [{ability: {int: 0}}]});
  const foe = s.targets[0];
  s.cast(foe);
  assert.ok(hasStatus(foe, 'Mazed'));
  assert.equal(applyDamage(s.battle, foe, 50, 'fire', false, low, s.caster).damage, 0);
  const other = addRule(s, 'phb|harm');
  assert.throws(() => other.cast(foe));
  passUntil(s, 'target');
  turnAction(s.battle, foe, 'escape', () => natural(19));
  assert.ok(hasStatus(foe, 'Mazed'), 'DC 20 Intelligence check');
  passUntil(s, 'caster');
  passUntil(s, 'target');
  turnAction(s.battle, foe, 'escape', high);
  assert.ok(!hasStatus(foe, 'Mazed') && !s.caster.concentration);
}

// ── 9th ──
{
  const s = setup('phb|meteor swarm', {targets: [{x: 12, y: 10, ...tough}, {x: 34, y: 20, ...tough}]});
  s.cast(null, {points: [{x: 12, y: 10}, {x: 14, y: 10}, {x: 30, y: 20}]});
  assert.equal(s.targets[0].hp, 1000 - 120, 'two overlapping bursts hit once');
  assert.equal(s.targets[1].hp, 1000 - 120);
}
{
  const s = setup('phb|power word kill', {targets: [{hp: 100}]});
  s.cast(s.targets[0]);
  assert.ok(s.targets[0].dead);
  const survivor = setup('phb|power word kill', {targets: [{hp: 101}]});
  survivor.cast(survivor.targets[0]);
  assert.equal(survivor.targets[0].hp, 101);
  const hero = setup('phb|power word kill', {allies: [{hp: 90, maxHp: 90, resolveDeath: true, x: 3, y: 10}]});
  hero.cast(hero.allies[0]);
  assert.ok(hero.allies[0].dead, 'no death saves against a power word');
}
{
  const s = setup('phb|power word heal', {allies: [{hp: 1, x: 3, y: 10, prone: true}]});
  addCondition(s.battle, s.allies[0], 'Paralyzed', 60);
  s.cast(s.allies[0]);
  assert.equal(s.allies[0].hp, 100);
  assert.ok(!hasStatus(s.allies[0], 'Paralyzed') && !s.allies[0].prone);
}
{
  const s = setup('phb|mass heal', {allies: [{hp: 0, maxHp: 500, x: 3, y: 10}, {hp: 100, maxHp: 500, x: 3, y: 11}]});
  s.cast(s.allies[1], {targets: [s.allies[0]]});
  assert.equal(s.allies[0].hp, 500, 'the worst hurt is healed first');
  assert.equal(s.allies[1].hp, 300);
}
{
  const s = setup('xge|psychic scream', {targets: [{}, {x: 9}]});
  s.cast(s.targets[0], {targets: [s.targets[1]]});
  for (const foe of s.targets) assert.ok(foe.hp === 200 - 42 && hasStatus(foe, 'Stunned'));
}
{
  const s = setup('phb|foresight', {allies: [{x: 3, y: 10}], combat: false});
  s.cast(s.allies[0]);
  const mods = modsOf(s.allies[0]);
  assert.ok(mods.attackAdv && mods.attackedDis && mods.saveAdv.all && mods.checkAdv);
}
{
  const s = setup('phb|weird', {random: low});
  s.cast(null, {square: {x: 11, y: 10}});
  assert.ok(hasStatus(s.targets[0], 'Frightened') && !hasStatus(s.caster, 'Frightened'));
  passUntil(s, 'target', low);
  const before = s.targets[0].hp;
  endTurn(s.battle, low);
  assert.ok(s.targets[0].hp < before);
}
{
  const s = setup('xge|invulnerability');
  s.cast(null);
  for (const type of ['fire', 'force', 'psychic']) assert.equal(applyDamage(s.battle, s.caster, 40, type, false, high, s.targets[0]).damage, 0);
}

// Placed squares are part of a shared-turn command, so two different swarms never share a receipt.
assert.deepEqual(createSpellCommand('a', {spell: 'phb|meteor swarm', points: [{x: 1, y: 2}, {x: 3, y: 4}]}).intent.points, ['1:2', '3:4']);

// ── Warlock: Mystic Arcanum ──
{
  globalThis.fetch = async path => new Response(await readFile(new URL('../dist/' + path, import.meta.url)));
  const {loadRules} = await import('../dist/rules-library.mjs');
  const {loadCharacterRules, enrichCharacter} = await import('../dist/character-rules.mjs');
  const {partyActor} = await import('../dist/encounters.mjs');
  await Promise.all([loadRules(), loadCharacterRules()]);
  const sheet = level => ({id: 'w' + level, name: 'Warlock', characterClass: 'Warlock', level, hp: 100, maxHp: 100, ac: 15, speed: '30',
    rulesEditionOverride: '2014', species: 'Human', abilities: ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map(abbr => ({abbr, score: 16})),
    skills: [], items: [], attacks: [], currency: {}, spellSlots: {},
    spells: [{name: 'Finger of Death', level: 7, prepared: true}, {name: 'Circle of Death', level: 6, prepared: true}]});
  const seventeen = partyActor(sheet(17));
  for (const rank of [6, 7, 8, 9]) assert.equal(seventeen.resources['arcanum:' + rank]?.maximum, 1, 'arcanum ' + rank);
  const finger = seventeen.spells.find(spell => spell.name === 'Finger of Death');
  assert.equal(finger.castUsage.resource, 'arcanum:7');
  const eleven = partyActor(sheet(11));
  assert.ok(eleven.resources['arcanum:6'] && !eleven.resources['arcanum:7']);
  assert.ok(!eleven.spells.find(spell => spell.name === 'Finger of Death').castUsage, 'not yet at 13th level');
  const choices = enrichCharacter(sheet(17)).rulesDetails.classDetails.choices.filter(choice => /Arcanum/.test(choice.label));
  assert.deepEqual(choices.map(choice => [choice.options[0].level, choice.count]), [[6, 1], [7, 1], [8, 1], [9, 1]]);
  // Casting it spends the daily use, not a Pact Magic slot.
  const s = setup('phb|finger of death', {caster: {resources: structuredClone(seventeen.resources)}});
  const {castSpell} = await import('../dist/combat.mjs');
  s.fresh();
  castSpell(s.battle, s.caster, s.targets[0], finger, 0, {map}, s.random);
  assert.equal(s.caster.resources['arcanum:7'].current, 0);
  assert.equal(s.caster.resources.pactMagic.current, seventeen.resources.pactMagic.current);
  s.fresh();
  assert.throws(() => castSpell(s.battle, s.caster, s.targets[0], finger, 0, {map}, s.random), /expended/);
}

console.log('Level 6–9 spells: ' + big.length + ' rules, multi-point areas and Mystic Arcanum verified.');
