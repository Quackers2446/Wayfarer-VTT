import assert from 'node:assert/strict';
import {setup, natural, sequence} from './spell-test-kit.mjs';
import {builtinRule} from '../dist/spell-library/index.mjs';
import {ruleProblems} from '../dist/spell-rule-schema.mjs';
import {spellHasAutomation, moveToken, resolveAttackHit, endConcentration} from '../dist/combat.mjs';
import {workbookSpell} from '../dist/character-spells.mjs';
import {withinReach} from '../dist/world-interactions.mjs';
import {hasMageHand, sizeShift, disguiseSprite, comprehends, isFloatingDisk, interactReach} from '../dist/utility-spells.mjs';
import {map} from './spell-test-kit.mjs';

const references = ['phb|mage hand', 'phb|minor illusion', 'xge|mold earth', 'phb|animal friendship', 'phb|comprehend languages',
  'phb|disguise self', 'phb|tensers floating disk', 'phb|unseen servant', 'phb|enlarge reduce', 'phb|major image', 'hb|illusory armor'];
for (const reference of references) {
  const rule = builtinRule(reference);
  assert.ok(rule, reference + ' has a rule');
  assert.deepEqual(ruleProblems(rule), [], reference);
  assert.ok(spellHasAutomation({name: rule.name, reference, source: rule.source, level: rule.level}, {}), reference + ' is automated');
}

{
  const long = 'Illusary Armor (INFINITE CAST, Only on Self - You create the illusion of amazing armor.)';
  const read = workbookSpell({name: long, level: 3, workbook: true}, '2014');
  assert.equal(read.name, 'Illusory Armor');
  assert.equal(read.level, 0, 'it is cast at will');
  assert.ok(spellHasAutomation(read, {}));
}

{
  const s = setup('phb|mage hand');
  const chest = {x: 7, y: 10};
  assert.equal(withinReach(s.battle, s.caster, chest, map), false);
  s.cast(s.caster);
  assert.ok(hasMageHand(s.caster));
  assert.equal(withinReach(s.battle, s.caster, chest, map), true, 'the hand reaches 30 ft');
  assert.equal(withinReach(s.battle, s.caster, chest, map, {hand: false}), false, 'but not for bodies or walking over loot');
  assert.equal(interactReach(s.caster, 10), 30);
}

for (const [reference, square] of [['phb|minor illusion', 'blocksVision'], ['phb|major image', 'blocksVision'], ['xge|mold earth', 'difficult']]) {
  const s = setup(reference);
  s.cast(s.caster, {square: {x: 6, y: 10}});
  assert.equal(s.battle.spellZones.length, 1, reference);
  assert.equal(s.battle.spellZones[0].rule[square], true, reference);
}

{
  const s = setup('phb|animal friendship', {targets: [{creatureType: 'beast'}], random: () => natural(2)});
  s.cast(s.byId.target);
  assert.ok(s.byId.target.conditions.some(entry => entry.name === 'Charmed'));
}

{
  const s = setup('phb|comprehend languages');
  assert.equal(comprehends(s.battle), false);
  s.cast(s.caster);
  assert.equal(comprehends(s.battle), true);
}

{
  const s = setup('phb|disguise self');
  s.cast(s.caster, {disguise: 'guard'});
  assert.equal(disguiseSprite(s.caster), 'knight_m');
}

{
  const s = setup('phb|unseen servant');
  s.cast(s.caster, {square: {x: 4, y: 10}});
  s.cast(s.caster, {square: {x: 4, y: 11}});
  assert.equal(s.battle.actors.filter(actor => actor.name === 'Unseen Servant' && !actor.dismissed).length, 1, 'only one at a time');
}

{
  const s = setup('phb|tensers floating disk', {combat: false});
  s.cast(s.caster, {square: {x: 3, y: 10}});
  const disk = s.battle.actors.find(isFloatingDisk);
  assert.ok(disk?.untargetable);
  moveToken(s.battle, s.caster, 2, 16, map);
  assert.ok(Math.max(Math.abs(disk.x - s.caster.x), Math.abs(disk.y - s.caster.y)) <= 1, 'it follows');
}

{
  const s = setup('phb|enlarge reduce', {allies: [{}]});
  s.cast(s.byId.ally, {resize: 'enlarge'});
  assert.equal(sizeShift(s.byId.ally), 1);
  endConcentration(s.battle, s.caster);
  assert.equal(sizeShift(s.byId.ally), 0, 'it ends with concentration');
  s.random = () => natural(2);
  s.cast(s.byId.target, {resize: 'reduce'});
  assert.equal(sizeShift(s.byId.target), -1);
}

{
  const s = setup('hb|illusory armor');
  s.cast(s.caster);
  const foe = s.byId.target, roll = {kept: 11, total: 13};
  // AC 12: a 13 hits, unless the attacker is taken in and needs 14.
  assert.equal(resolveAttackHit(s.battle, foe, s.caster, roll, {map}, () => natural(2)), false);
  assert.equal(resolveAttackHit(s.battle, foe, s.caster, {kept: 15, total: 17}, {map}, () => natural(20)), true, 'a hit ends the illusion');
  assert.equal(resolveAttackHit(s.battle, foe, s.caster, roll, {map}, () => natural(2)), true, 'for that attacker, without a new save');
}

console.log('Utility spells from the party sheets resolve on the board.');

const {batch} = await import('../dist/spell-library/batch-combat.mjs');
for (const rule of batch) {
  assert.deepEqual(ruleProblems(rule), [], rule.reference);
  assert.ok(spellHasAutomation({name: rule.name, reference: rule.reference, source: rule.source, level: rule.level}, {}), rule.reference + ' is automated');
}

{
  const s = setup('phb|spare the dying', {allies: [{x: 3, y: 10, hp: 0}]});
  s.cast(s.byId.ally);
  assert.equal(s.byId.ally.stable, true);
}

// Every area, wall, summon and single-target rule casts without complaint.
for (const rule of batch) {
  if (rule.name === 'Spare the Dying') continue;
  const s = setup(rule.reference, {allies: [{x: 3, y: 10}], targets: [{x: 3, y: 9, creatureType: 'humanoid'}], random: () => natural(3)});
  s.caster.level = 17;
  const aimed = !['creature', 'self'].includes(rule.shape);
  const target = rule.shape === 'self' ? s.caster : rule.targets?.side === 'ally' ? s.byId.ally : s.byId.target;
  const x = 2 + Math.max(1, Math.min(3, rule.range / 5));
  s.cast(target, aimed ? {square: {x, y: 10}, end: {x, y: 14}} : {});
}

{
  const s = setup('phb|guardian of faith', {targets: [{x: 6, y: 10, hp: 500, maxHp: 500}], random: () => natural(2)});
  s.cast(s.caster, {square: {x: 5, y: 10}});
  const {customZoneTriggers} = await import('../dist/custom-spells.mjs');
  for (let turn = 0; turn < 3; turn++) {
    s.battle.turnKey = turn;
    s.battle.round += 1;
    customZoneTriggers(s.battle, s.byId.target, 'start', undefined, () => natural(2));
  }
  assert.equal(s.battle.spellZones.length, 0, 'the guardian fades after sixty damage');
}

{
  const s = setup('phb|branding smite');
  s.cast(s.caster);
  assert.ok(s.caster.conditions.some(entry => entry.name === 'Branding Smite'));
}

console.log('The added combat spells cast and resolve.');
