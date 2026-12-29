import assert from 'node:assert/strict';
import {test} from 'node:test';

import {d20, makeActor, newBattle, rollDice, rollStrike} from '../dist/combat.mjs';
import {heldReactions} from '../dist/held-reactions.mjs';
import {readFile} from 'node:fs/promises';

globalThis.fetch = async url => new Response(await readFile(new URL(url)));
import {answerRoll, beginAttempt, createRolls, rewind, RollNeeded, ruleRoll, withRolls} from '../dist/manual-dice.mjs';
import {heldD20} from '../dist/dm-roll.mjs';

/** Run an action until it has every number it wants, answering each question in turn. */
async function play(action, answers, rolls = createRolls(7)) {
  const asked = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    beginAttempt(rolls);
    try {
      const result = await withRolls(rolls, action);
      return {result, asked, rolls};
    } catch (failure) {
      if (!(failure instanceof RollNeeded)) throw failure;
      asked.push(rolls.need.count + 'd' + rolls.need.faces);
      const answer = answers.shift();
      if (answer === 'rest') { rolls.auto = true; rolls.need = null; }
      else answerRoll(rolls, answer);
    }
  }
  throw new Error('Never finished.');
}

const attack = () => {
  const hit = d20(5, {label: 'Attack roll'});
  return {hit, damage: hit.total >= 15 ? rollDice('2d6+3') : null};
};

test('typed numbers are what the rules use', async () => {
  const {result, asked} = await play(attack, [14, 9]);
  assert.deepEqual(asked, ['1d20', '2d6']);
  assert.equal(result.hit.total, 19);
  assert.equal(result.damage.total, 12);
  assert.match(result.hit.breakdown, /by hand/);
  assert.match(result.damage.breakdown, /2d6 \[9 by hand\]/);
});

test('a miss never asks for damage', async () => {
  const {result, asked} = await play(attack, [2]);
  assert.deepEqual(asked, ['1d20']);
  assert.equal(result.damage, null);
});

test('advantage asks for both dice, and a critical for twice the damage dice', async () => {
  const {result, asked} = await play(() => [d20(0, {advantage: true}), rollDice('1d8', {doubleDice: true})], [3, 17, 16]);
  assert.deepEqual(asked, ['1d20', '1d20', '2d8']);
  assert.equal(result[0].kept, 17);
  assert.equal(result[1].total, 16);
});

test('dice left to the game stay the same when the action is run again', async () => {
  const seen = [];
  const {asked} = await play(() => { seen.push(rollDice('1d20').total); return rollDice('1d6'); }, [null, 4]);
  assert.deepEqual(asked, ['1d20', '1d6']);
  assert.equal(new Set(seen).size, 1);
  const rest = await play(() => [rollDice('1d20'), rollDice('1d6')], ['rest']);
  assert.deepEqual(rest.asked, ['1d20']);
});

test('impossible numbers are refused, and the game’s own chance comes back afterwards', async () => {
  const chance = Math.random;
  await assert.rejects(play(() => rollDice('2d6'), [13]), /from 2 to 12/);
  await assert.rejects(play(() => rollDice('1d20'), [0]), /from 1 to 20/);
  assert.equal(Math.random, chance);
  assert.doesNotThrow(() => rollDice('1d20'));
});

test('a half-finished action is undone without replacing the board’s objects', () => {
  const hero = makeActor({id: 'hero', name: 'Hero', side: 'party', level: 1, hp: 10, maxHp: 10, speed: 30});
  const battle = {actors: [hero], log: []}, saved = structuredClone(battle);
  hero.hp = 1; hero.prone = true; battle.log.push('Ouch.'); battle.round = 3;
  battle.actors.push({id: 'summoned'});
  rewind(battle, saved);
  assert.equal(battle.actors[0], hero);
  assert.equal(battle.actors.length, 1);
  assert.deepEqual(battle, saved);
});

/** Run an action with the DM stopping on each roll; `rule` answers each held one. */
async function judge(action, rule, {fight = true} = {}) {
  const rolls = Object.assign(createRolls(7), {typing: false, paced: true, fight}), held = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    beginAttempt(rolls);
    try { return {result: await withRolls(rolls, action), held}; }
    catch (failure) {
      if (!(failure instanceof RollNeeded)) throw failure;
      held.push(rolls.need);
      const answer = rule(rolls.need);
      if (answer === 'skip') { rolls.skip = true; rolls.need = null; }
      else ruleRoll(rolls, answer);
    }
  }
  throw new Error('Never finished.');
}
const asRolled = need => need.kind === 'd20' ? {mode: need.mode, dice: need.dice} : {total: need.total};

test('the DM sees the hit before any damage is rolled', async () => {
  const {held} = await judge(attack, need => need.kind === 'd20' ? {mode: 'normal', dice: [17, 3]} : asRolled(need));
  assert.deepEqual(held.map(need => need.kind), ['d20', 'dice']);
});

test('disadvantage given after the roll keeps the lower die and can turn a hit into a miss', async () => {
  const {result, held} = await judge(attack, () => ({mode: 'disadvantage', dice: [17, 3]}));
  assert.equal(result.hit.kept, 3);
  assert.match(result.hit.breakdown, /3 \+ 5 \(DM: disadvantage\)|17\/3 \+ 5 \(DM: disadvantage\)/);
  assert.equal(result.damage, null);
  assert.equal(held.length, 1);
});

test('advantage keeps the higher die, and the DM may change the damage', async () => {
  const {result} = await judge(attack, need => need.kind === 'd20' ? {mode: 'advantage', dice: [4, 19]} : {total: 2});
  assert.equal(result.hit.total, 24);
  assert.equal(result.damage.total, 2);
  assert.match(result.damage.breakdown, /DM: \d+ → 2/);
});

test('rolls left as they fell come out the same, and skipping stops no more', async () => {
  const straight = await judge(attack, asRolled);
  const skipped = await judge(attack, () => 'skip');
  assert.equal(skipped.held.length, 1);
  assert.deepEqual(skipped.result, straight.result);
});

test('out of a fight, dice on their own run straight through', async () => {
  const {held} = await judge(() => rollDice('1d8+2'), asRolled, {fight: false});
  assert.equal(held.length, 0);
});

test('a held d20 says what it comes to', () => {
  const hold = {dice: [20, 6], modifier: 4, against: {name: 'Wren', ac: 30}, label: 'Attack roll'};
  assert.equal(heldD20(hold, 'normal').outcome, 'Critical hit');
  assert.equal(heldD20(hold, 'disadvantage').outcome, 'Miss');
  assert.equal(heldD20({dice: [9, 9], modifier: 2, against: {dc: 11}}, 'normal').outcome, 'Saves');
});

const shield = {name: 'Shield', reference: 'phb|shield', edition: '2014', level: 1, prepared: true};
const fighter = (id, side, x, extra) => makeActor({id, name: id, side, level: 5, hp: 40, maxHp: 40, ac: 14, speed: 30, x, y: 1, ...extra});
function duel() {
  const battle = newBattle();
  battle.actors = [fighter('Ogre', 'hostile', 1), fighter('Wren', 'party', 2, {spells: [{...shield}], slots: {1: {current: 2, max: 2}}})];
  battle.round = 1; battle.order = ['Ogre', 'Wren']; battle.turn = 0;
  return battle;
}
const swings = battle => {
  const [ogre, wren] = battle.actors, club = {name: 'Club', bonus: 4, damage: '2d8+4', type: 'bludgeoning', reach: 5};
  return rollStrike(battle, ogre, wren, club);
};

test('a held hit offers the target its Shield, and picking it turns the hit before damage', async () => {
  const before = duel();
  let offers, kinds = [];
  const rolls = Object.assign(createRolls(3), {typing: false, paced: true, fight: true});
  let battle;
  for (let attempt = 0; attempt < 6; attempt++) {
    battle = structuredClone(before);
    beginAttempt(rolls);
    try { await withRolls(rolls, () => swings(battle)); break; }
    catch (failure) {
      if (!(failure instanceof RollNeeded)) throw failure;
      kinds.push(rolls.need.kind);
      const dice = [12, 2];
      offers = heldReactions(before, rolls.need, {now: {mode: 'normal', dice}});
      ruleRoll(rolls, {mode: 'normal', dice, shown: true, react: offers.map(({actor, reference, slot}) => ({actor, reference, slot}))});
    }
  }
  assert.deepEqual(offers.map(offer => [offer.actorName, offer.name, offer.ac]), [['Wren', 'Shield', 5]]);
  assert.deepEqual(kinds, ['d20'], 'no damage is ever rolled');
  const wren = battle.actors[1];
  assert.equal(wren.hp, 40);
  assert.equal(wren.slots[1].current, 1);
  assert.equal(wren.reactionUsed, true);
  assert.equal(wren.reactions, undefined, 'nothing is left armed');
});

test('no Shield is offered against a blow it cannot stop', () => {
  const hold = {kind: 'd20', by: 'Ogre', target: 'Wren', roller: 'Ogre', modifier: 4, against: {ac: 14}, mode: 'normal', dice: [18, 2], step: 0, label: 'Attack roll'};
  assert.equal(heldReactions(duel(), hold, {}).length, 0);
  assert.equal(heldReactions(duel(), {...hold, dice: [12, 2]}, {}).length, 1);
});
