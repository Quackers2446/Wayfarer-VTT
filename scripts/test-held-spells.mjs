// Spells worked turn after turn, and the last of the combat spells that needed new engine rules.
import assert from 'node:assert/strict';
import {setup, natural, hasStatus, place, map, passUntil, nextRound} from './spell-test-kit.mjs';
import {builtinRule} from '../dist/spell-library/index.mjs';
import {ruleProblems} from '../dist/spell-rule-schema.mjs';
import {sustainCustomSpell, customZoneTriggers} from '../dist/custom-spells.mjs';
import {spellHasAutomation, moveToken, endConcentration, attackMode, canStand, rollStrike, speedOf} from '../dist/combat.mjs';
import {distanceFt} from '../dist/combat.mjs';

const references = ['phb|ray of enfeeblement', 'phb|levitate', 'phb|cordon of arrows', 'phb|aura of vitality', 'phb|compulsion',
  'phb|grasping vine', 'phb|antilife shell', 'phb|dispel evil and good', 'phb|telekinesis', 'phb|eyebite', "xge|melfs minute meteors"];
for (const reference of references) {
  const rule = builtinRule(reference);
  assert.ok(rule, reference + ' has a rule');
  assert.deepEqual(ruleProblems(rule), [], reference);
  assert.ok(spellHasAutomation({name: rule.name, reference, source: rule.source, level: rule.level}, {}), reference + ' is automated');
}

// Same random value for every die, settable between steps.
const loaded = () => {const state = {value: natural(10)}; return Object.assign(() => state.value, {state});};
const fresh = s => {s.fresh(); passUntil(s, 'caster');};
const sustain = (s, aim, options) => {s.fresh(); return sustainCustomSpell(s.battle, s.caster, aim, map, s.random, options);};

// ── Melf's Minute Meteors ──
{
  const random = loaded(), s = setup('xge|melfs minute meteors', {targets: [{x: 12, y: 10, hp: 100}, {x: 13, y: 10, hp: 100}, {x: 20, y: 10, hp: 100}], random});
  const [near, beside, far] = s.targets;
  for (const foe of s.targets) foe.saves = {dex: 0};
  random.state.value = natural(2);
  s.cast(s.caster);
  const sustainState = () => s.caster.concentration?.sustain;
  assert.equal(sustainState().meteors, 6);
  assert.ok(hasStatus(s.caster, 'Minute Meteors'));
  assert.ok(s.targets.every(foe => foe.hp === 100) && s.caster.hp === 100, 'casting hurts nobody');

  // The casting comes with a throw: two meteors, no bonus action.
  const at = foe => ({x: foe.x, y: foe.y});
  sustainCustomSpell(s.battle, s.caster, at(near), map, random, {points: [at(near), at(far)]});
  assert.equal(sustainState().meteors, 4);
  assert.ok(!s.battle.bonusUsed, 'no bonus action for the first throw');
  assert.ok(near.hp < 100 && beside.hp < 100 && far.hp < 100, 'each bursts over 5 feet');
  assert.throws(() => sustainCustomSpell(s.battle, s.caster, at(near), map, random), /next turn/);

  // Later turns: a bonus action, and both may go to one square.
  nextRound(s); passUntil(s, 'caster');
  const before = near.hp, clear = far.hp;
  sustainCustomSpell(s.battle, s.caster, at(near), map, random, {points: [at(near), at(near)]});
  assert.ok(before - near.hp >= 2 * 2, 'two bursts on one square both land');
  assert.equal(far.hp, clear);
  assert.equal(sustainState().meteors, 2);
  assert.ok(s.battle.bonusUsed, 'a bonus action');
  assert.equal(s.battle.action, null, 'but not the action');

  nextRound(s); passUntil(s, 'caster');
  assert.throws(() => sustainCustomSpell(s.battle, s.caster, {x: 39, y: 10}, map, random), /120 feet/);
  assert.equal(sustainState().meteors, 2, 'a bad aim spends nothing');
  sustainCustomSpell(s.battle, s.caster, at(far), map, random);
  assert.equal(sustainState().meteors, 1, 'one at a time is fine');

  nextRound(s); passUntil(s, 'caster');
  assert.throws(() => sustainCustomSpell(s.battle, s.caster, at(far), map, random, {points: [at(far), at(far)]}), /one meteor/);
  sustainCustomSpell(s.battle, s.caster, at(far), map, random);
  assert.ok(!s.caster.concentration, 'the spell ends with the last meteor');
  assert.ok(!hasStatus(s.caster, 'Minute Meteors'));
}
{
  // A higher slot gives two more meteors a level, and the free throw does not wait around.
  const s = setup('xge|melfs minute meteors');
  s.cast(s.caster, {}, 5);
  assert.equal(s.caster.concentration.sustain.meteors, 10);
  nextRound(s); passUntil(s, 'caster'); s.fresh();
  sustainCustomSpell(s.battle, s.caster, {x: 8, y: 10}, map, s.random);
  assert.ok(s.battle.bonusUsed, 'on a later turn even the first throw is a bonus action');
}

{
  const random = loaded(), s = setup('phb|aura of vitality', {allies: [{}], random});
  s.byId.ally.hp = 10;
  s.cast(s.caster);
  assert.equal(s.caster.concentration.sustain.mode, 'aura-of-vitality');
  sustain(s, s.byId.ally);
  assert.ok(s.byId.ally.hp > 10, 'the aura heals');
  assert.equal(s.battle.action, null, 'it takes only the bonus action');
  assert.throws(() => sustainCustomSpell(s.battle, s.caster, s.byId.ally, map, random), /bonus action/);
  place(s.byId.ally, 30, 10);
  assert.throws(() => sustain(s, s.byId.ally), /within 30 feet/);
}

{
  const random = loaded(), s = setup('phb|ray of enfeeblement', {random});
  const foe = s.byId.target;
  foe.saves = {con: 0};
  random.state.value = natural(15);
  s.cast(foe);
  assert.ok(hasStatus(foe, 'Enfeebled'));
  place(foe, 3, 10);
  const weapon = {name: 'Club', bonus: 20, damage: '10', type: 'bludgeoning', reach: 5};
  foe.attacks = [weapon];
  random.state.value = natural(2);
  passUntil(s, 'target');
  const before = s.caster.hp;
  rollStrike(s.battle, foe, s.caster, weapon, {map}, random);
  assert.equal(before - s.caster.hp, 5, 'a Strength blow lands at half');
  random.state.value = natural(20);
  passUntil(s, 'caster');
  assert.ok(!hasStatus(foe, 'Enfeebled'), 'a save shakes it off');
  assert.equal(s.caster.concentration, undefined, 'and the spell ends');
}

{
  const random = loaded(), s = setup('phb|levitate', {random});
  const foe = s.byId.target;
  random.state.value = natural(2);
  s.cast(foe);
  assert.equal(foe.altitudeFt, 20);
  assert.equal(speedOf(foe), 0);
  place(s.caster, foe.x - 1, foe.y);
  assert.ok(distanceFt(s.caster, foe) >= 20, 'out of reach of a blade');
  endConcentration(s.battle, s.caster);
  assert.equal(foe.altitudeFt, undefined, 'it floats back down');
  assert.equal(foe.lifted, undefined);
}
{
  const s = setup('phb|levitate', {random: () => natural(20)});
  s.cast(s.byId.target);
  assert.equal(s.byId.target.altitudeFt, undefined, 'a save keeps it grounded');
}

{
  const random = loaded(), s = setup('phb|telekinesis', {targets: [{}, {x: 9, y: 12}], random});
  const foe = s.byId.target, other = s.byId.target2;
  foe.ability = {str: -5};
  other.ability = {str: -5};
  random.state.value = natural(12);
  s.cast(foe);
  assert.ok(hasStatus(foe, 'Restrained'), 'seized');
  assert.equal(s.caster.concentration.sustain.targetId, 'target');
  assert.throws(() => sustain(s, {x: 30, y: 10}), /within 30 feet/);
  sustain(s, {x: 8, y: 5});
  assert.deepEqual([foe.x, foe.y], [8, 5], 'moved where aimed');
  sustain(s, {x: 11, y: 8});
  assert.deepEqual([foe.x, foe.y], [11, 8], 'and on a diagonal');
  sustain(s, other);
  assert.ok(hasStatus(other, 'Restrained') && !hasStatus(foe, 'Restrained'), 'another takes its place');
  nextRound(s);
  nextRound(s);
  assert.ok(!hasStatus(other, 'Restrained'), 'left alone, the grip lapses');
}

{
  const random = loaded(), s = setup('phb|eyebite', {targets: [{}, {x: 9, y: 12}], random});
  random.state.value = natural(2);
  s.cast(s.byId.target, {eyebite: 'sickened'});
  assert.ok(hasStatus(s.byId.target, 'Sickened'));
  random.state.value = natural(20);
  sustain(s, s.byId.target2, {choice: 'panicked'});
  assert.ok(!hasStatus(s.byId.target2, 'Frightened'));
  assert.throws(() => sustain(s, s.byId.target2), /already resisted/);
  random.state.value = natural(2);
  sustain(s, s.byId.target, {choice: 'asleep'});
  assert.ok(hasStatus(s.byId.target, 'Asleep'));
}

{
  const random = loaded(), s = setup('phb|compulsion', {targets: [{}, {x: 8, y: 11}], random});
  random.state.value = natural(2);
  s.cast(s.byId.target, {targets: [s.byId.target2]});
  assert.ok(hasStatus(s.byId.target, 'Compelled') && hasStatus(s.byId.target2, 'Compelled'));
  sustain(s, {x: s.caster.x, y: 2});
  assert.equal(s.byId.target.y, 4, 'marched its speed the chosen way');
  assert.equal(s.byId.target.x, 8);
  s.battle.terrain['8:3'] = 'chasm';
  sustain(s, {x: s.caster.x, y: 2});
  assert.equal(s.byId.target.y, 4, 'never over an edge');
  assert.ok(!s.byId.target.dead);
}

{
  const random = loaded(), s = setup('phb|grasping vine', {random});
  const foe = s.byId.target;
  random.state.value = natural(2);
  s.cast(foe, {square: {x: 4, y: 10}});
  const vine = s.battle.actors.find(actor => actor.summonSpell === 'phb|grasping vine');
  assert.ok(vine && vine.untargetable);
  assert.equal(foe.x, 5, 'dragged to the vine at once');
  place(foe, 9, 10);
  sustain(s, foe);
  assert.equal(foe.x, 5);
  endConcentration(s.battle, s.caster);
  assert.ok(!s.battle.actors.some(actor => actor.summonSpell === 'phb|grasping vine' && !actor.dismissed), 'the vine withers');
}

{
  const s = setup('phb|antilife shell', {targets: [{}, {x: 9, y: 12, creatureType: 'undead'}], allies: [{x: 3, y: 10}]});
  s.cast(s.caster);
  const zone = s.battle.spellZones[0];
  assert.ok(zone?.rule.barsLiving);
  assert.equal(canStand(s.battle, s.byId.target, 4, 10, map), false, 'the living cannot step in');
  assert.equal(canStand(s.battle, s.byId.target2, 4, 10, map), true, 'the dead can');
  assert.equal(canStand(s.battle, s.byId.ally, 2, 11, map), true, 'whoever was inside moves freely');
  passUntil(s, 'target');
  assert.throws(() => moveToken(s.battle, s.byId.target, 4, 10, map), /blocked|movement/);
  passUntil(s, 'caster');
  place(s.byId.target, 7, 10);
  moveToken(s.battle, s.caster, 2, 9, map);
  assert.ok(s.caster.concentration, 'stepping away from the living is fine');
  moveToken(s.battle, s.caster, 5, 10, map);
  assert.equal(s.caster.concentration, undefined, 'pressing it onto the living breaks it');
}

{
  const s = setup('phb|cordon of arrows', {targets: [{x: 5, y: 10}, {x: 5, y: 11}, {x: 6, y: 10}, {x: 6, y: 11}, {x: 7, y: 10}], random: () => natural(2)});
  s.cast(s.caster, {square: {x: 3, y: 10}});
  assert.equal(s.battle.spellZones.length, 1);
  let struck = 0;
  for (const foe of s.targets) {
    const before = foe.hp;
    customZoneTriggers(s.battle, foe, 'end', undefined, () => natural(2));
    if (foe.hp < before) struck++;
  }
  assert.equal(struck, 4, 'four arrows and no more');
  assert.equal(s.battle.spellZones.length, 0);
}

{
  const random = loaded(), s = setup('phb|dispel evil and good', {targets: [{x: 3, y: 10, creatureType: 'fiend'}, {x: 3, y: 11}], allies: [{x: 2, y: 11}], random});
  const fiend = s.byId.target, man = s.byId.target2;
  s.cast(s.caster);
  assert.equal(attackMode(s.battle, fiend, s.caster, {}, false, 5).disadvantage, true);
  assert.equal(attackMode(s.battle, man, s.caster, {}, false, 5).disadvantage, false);
  assert.throws(() => sustain(s, man), /send home/);
  assert.throws(() => sustain(s, s.byId.ally), /no enchantment/);
  s.byId.ally.conditions = [{name: 'Charmed', expires: 99999}];
  sustain(s, s.byId.ally);
  assert.ok(!hasStatus(s.byId.ally, 'Charmed'));
  assert.equal(s.caster.concentration, undefined);
  s.cast(s.caster);
  random.state.value = natural(12);
  fiend.saves = {cha: -10};
  sustain(s, fiend);
  assert.equal(fiend.escaped, true, 'sent home');
}

// Attack spells can be loosed at a square on a hunch.
{
  const s = setup('phb|fire bolt', {random: () => natural(18)});
  const foe = s.byId.target;
  foe.conditions = [{name: 'Invisible', expires: 9999}];
  s.cast(null, {guessedSquare: {x: foe.x, y: foe.y}});
  assert.ok(foe.hp < 200, 'the unseen foe is hit');
  assert.ok(s.battle.log.some(line => /guessed square — 18\/18/.test(line)), 'with disadvantage, and without naming them');
  assert.throws(() => s.cast(null, {guessedSquare: {x: 39, y: 10}}), /out of range/);
}
{
  const s = setup('phb|guiding bolt', {random: () => natural(20)});
  const before = s.caster.slots[1].current;
  s.cast(null, {guessedSquare: {x: 5, y: 10}});
  assert.equal(s.caster.slots[1].current, before - 1, 'a wrong guess still costs the slot');
  assert.equal(s.byId.target.hp, 200);
  assert.ok(s.battle.log.at(-1).includes('miss'));
}
{
  const s = setup('phb|scorching ray', {random: () => natural(20)});
  s.cast(null, {guessedSquare: {x: 5, y: 10}});
  assert.equal(s.battle.log.filter(line => /guessed square .* miss/.test(line)).length, 3, 'every ray misses');
}
{
  const s = setup('phb|ray of enfeeblement', {random: () => natural(10)});
  s.cast(null, {guessedSquare: {x: 5, y: 10}});
  assert.equal(s.caster.concentration, undefined, 'nothing to hold on to');
}
{
  const s = setup('xge|ice knife', {targets: [{x: 5, y: 11}], random: () => natural(2)});
  s.cast(null, {guessedSquare: {x: 5, y: 10}});
  assert.ok(s.byId.target.hp < 200, 'the shard bursts where it lands');
}
{
  const s = setup('phb|bless');
  assert.throws(() => s.cast(null, {guessedSquare: {x: 5, y: 10}}), /needs a creature/);
}
{
  const s = setup('phb|flame blade', {targets: [{x: 3, y: 10}], random: () => natural(18)});
  s.cast(s.caster);
  sustain(s, {x: 1, y: 10});
  assert.equal(s.byId.target.hp, 200);
  sustain(s, {x: 3, y: 10});
  assert.ok(s.byId.target.hp < 200);
}

console.log('Held and sustained spells cast, repeat and end.');
