// Exhaustion, ammunition, carrying capacity, downtime and multiclassing.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newBattle, makeActor, startInitiative, endInitiative, rollStrike, speedOf, turnView, savingThrow, startConcentration, endConcentration} from '../dist/combat.mjs';
import {restParty, spendHitDie, hitDicePool} from '../dist/class-actions.mjs';
import {ammoLeft, carriedWeight, carryCapacity, closeDowntime, downtimeElapse, exhaustionLevel, performDowntime, setExhaustion} from '../dist/survival.mjs';
import {planLevelUp} from '../dist/character-level-up.mjs';
import {addableClasses, loadCharacterRules, enrichCharacter} from '../dist/character-rules.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';
import {map, natural, fixed} from './spell-test-kit.mjs';

const bow = {name: 'Longbow', bonus: 6, damage: '1d8+2', type: 'piercing', normalRange: 150, longRange: 600};
const pc = (extra = {}) => makeActor({id: 'hero', name: 'Hero', side: 'party', x: 2, y: 5, hp: 40, maxHp: 40, ac: 15, initiative: 100, swings: 2,
  strength: 10, speed: 30, ability: {str: 0, dex: 3}, saves: {con: 2}, attacks: [bow], currency: {gp: 100}, items: [], ...extra});
const orc = () => makeActor({id: 'orc', name: 'Orc', side: 'hostile', x: 12, y: 5, hp: 90, maxHp: 90, ac: 12, initiative: 1, ability: {str: 2, dex: 0}});
const fight = actors => {
  const battle = newBattle();
  battle.actors = actors;
  startInitiative(battle, () => .45);
  battle.turn = battle.order.indexOf(actors[0].id);
  return battle;
};

// Exhaustion levels stack, halve speed and maximum HP, and a long rest removes one.
{
  const hero = pc(), battle = newBattle();
  battle.actors = [hero];
  setExhaustion(hero, 2);
  assert.equal(speedOf(hero), 15);
  setExhaustion(hero, 4);
  assert.equal(hero.maxHp, 20);
  assert.equal(hero.hp, 20);
  const save = savingThrow(hero, 'con', {battle, dc: 10, random: (() => {const rolls = [natural(19), natural(2)]; return () => rolls.shift() ?? .45;})()});
  assert.equal(save.kept, 2, 'level 3 and up: disadvantage on saves');
  setExhaustion(hero, 5);
  assert.equal(speedOf(hero), 0);
  assert.equal(hero.maxHp, 20, 'the halving does not compound');
  restParty(battle, true, {advance: false, random: () => .45});
  assert.equal(exhaustionLevel(hero), 4);
  setExhaustion(hero, 0);
  assert.equal(hero.maxHp, 40);
  setExhaustion(hero, 6);
  assert.equal(hero.dead, true);
}

// Tenser's Transformation leaves its caster exhausted on a failed save.
{
  const hero = pc({saves: {con: -20}}), battle = newBattle();
  battle.actors = [hero];
  startConcentration(battle, hero, 'Tenser’s Transformation', 600);
  const roll = Math.random;
  Math.random = () => .001; // a natural 1 on the save
  try {endConcentration(battle, hero);} finally {Math.random = roll;}
  assert.equal(exhaustionLevel(hero), 1);
}

// Listed ammunition is counted, blocks an empty bow, and half comes back after the fight.
{
  const hero = pc({items: [{name: 'Arrows (20)', quantity: 1, weight: 1}]}), foe = orc(), battle = fight([hero, foe]);
  assert.equal(ammoLeft(hero, bow), 20);
  for (let shot = 0; shot < 2; shot++) rollStrike(battle, hero, foe, bow, {map}, fixed(.45));
  assert.equal(ammoLeft(hero, bow), 18);
  Object.assign(turnView(battle, hero), {action: null, attacksMade: 0});
  hero.items[0].quantity = 0;
  hero.items[0].used = 0;
  assert.throws(() => rollStrike(battle, hero, foe, bow, {map}, fixed(.45)), /ammunition/);
  hero.items[0].quantity = 1;
  hero.items[0].used = 18;
  hero.ammoSpent = {arrow: 6};
  endInitiative(battle);
  assert.equal(ammoLeft(hero, bow), 5);
  assert.equal(ammoLeft(pc(), bow), null, 'a sheet with no arrows listed is not policed');
  assert.equal(ammoLeft({...hero, items: [{name: 'Crossbow Bolt', quantity: 5}]}, {name: 'Hand Crossbow'}), 5);
}

// Over capacity slows to a crawl; a Bag of Holding carries the excess.
{
  const hero = pc({items: [{name: 'Anvil', quantity: 2, weight: 80}]});
  assert.equal(carriedWeight(hero), 162);
  assert.equal(carryCapacity(hero), 150);
  assert.equal(speedOf(hero), 5);
  hero.items.push({name: 'Bag of Holding', quantity: 1, weight: 15});
  assert.equal(speedOf(hero), 30);
}

// Downtime: work, crafting, brewing, and several people sharing the same days.
{
  const hero = pc({skillBonuses: {athletics: 5}, items: [{name: "Smith's Tools", quantity: 1}, {name: 'Herbalism Kit', quantity: 1}]});
  const roll = bonus => ({total: 16 + bonus});
  assert.equal(performDowntime(hero, 'work', roll).days, 7);
  assert.equal(copperBalance(hero.currency),15000);
  performDowntime(hero, 'potion', roll);
  assert.ok(hero.items.some(item => item.name === 'Potion of Healing'));
  performDowntime(hero, 'craft:chain mail|phb', roll);
  assert.ok(hero.items.some(item => item.name === 'Chain Mail'));
  assert.throws(() => performDowntime(pc(), 'potion', roll), /herbalism/);
  setExhaustion(hero, 3);
  performDowntime(hero, 'recover', roll);
  assert.equal(exhaustionLevel(hero), 0);
  const battle = {elapsed: 0};
  assert.equal(downtimeElapse(battle, {id: 'a'}, 7), 7); battle.elapsed += 7 * 86400; closeDowntime(battle);
  assert.equal(downtimeElapse(battle, {id: 'b'}, 3), 0); closeDowntime(battle);
  assert.equal(downtimeElapse(battle, {id: 'c'}, 10), 3); battle.elapsed += 3 * 86400; closeDowntime(battle);
  assert.equal(downtimeElapse(battle, {id: 'a'}, 1), 1);
}

// A new class at level-up, gated by the PHB prerequisites.
{
  globalThis.fetch = async path => new Response(await readFile(new URL('../dist/' + path, import.meta.url)));
  await Promise.all([loadCharacterRules(), loadRules()]);
  const fighter = {id: 'f', name: 'Test', characterClass: 'Champion Fighter', species: 'Human', background: 'Soldier', level: 3, hp: 28, maxHp: 28,
    ac: 16, speed: '30', proficiency: 2, initiative: 1, xp: 0,
    abilities: ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map((abbr, index) => ({abbr, score: [16, 12, 14, 8, 14, 10][index]})),
    attacks: [], items: [], spells: [], skills: [], passivePerception: 12};
  const options = addableClasses(enrichCharacter(fighter)).map(entry => entry.name);
  assert.ok(options.includes('Cleric'));
  assert.ok(!options.includes('Wizard'), 'Intelligence 8');
  assert.ok(!options.includes('Fighter'));
  assert.throws(() => planLevelUp(fighter, {classId: 'new:Wizard'}), /requirements/);
  const plan = planLevelUp(fighter, {classId: 'new:Cleric'});
  assert.equal(plan.after.level, 4);
  assert.equal(plan.classLevel, 1);
  assert.equal(plan.chooseSubclass, true);
  assert.equal(plan.hpGain, 7);
  assert.deepEqual(plan.after.rulesDetails.classDetails.classes.map(cls => cls.name + ' ' + cls.level), ['Fighter 3', 'Cleric 1']);
  assert.ok(plan.after.rulesDetails.slotCapacity[1] >= 2);
  const next = planLevelUp({...fighter, sheetEdits: plan.edits}, {classId: plan.cls.id});
  assert.equal(next.classLevel, 2);
}

// Short rests heal through hit dice, spent one at a time; a long rest returns half.
{
  const hero = pc({hp: 5, level: 4, hitDice: {10: 4}, ability: {con: 2}}), battle = newBattle();
  battle.actors = [hero];
  restParty(battle, false, {random: () => .45});
  assert.equal(hero.hp, 5, 'the rest itself heals nothing');
  spendHitDie(battle, hero, 10, () => .45);
  assert.equal(hero.hp, 5 + 5 + 2);
  assert.equal(hitDicePool(hero)[0].left, 3);
  for (let die = 0; die < 3; die++) spendHitDie(battle, hero, 10, () => .45);
  assert.throws(() => spendHitDie(battle, hero, 10), /No hit dice/);
  restParty(battle, true, {advance: false, random: () => .45});
  assert.equal(hitDicePool(hero)[0].left, 2);
  assert.throws(() => spendHitDie(battle, hero, 10), /end of a short rest/);
}

// A downed character: a hit from beside them is a critical that costs a single death save.
{
  const hero = pc({x: 2, y: 5, hp: 0, resolveDeath: true}), foe = makeActor({id: 'orc', name: 'Orc', side: 'hostile', x: 3, y: 5,
    hp: 30, maxHp: 30, initiative: 100, attacks: [{name: 'Axe', bonus: 6, damage: '1d8+2', type: 'slashing', reach: 5}]});
  const battle = fight([foe, hero]);
  const hit = rollStrike(battle, foe, hero, foe.attacks[0], {map}, fixed(.45));
  assert.equal(hit.critical, true);
  assert.equal(hero.failures, 1);
  assert.equal(hero.dead, false);
}

console.log('survival ok');
