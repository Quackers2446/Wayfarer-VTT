// Grapple, shove, ready, knock-outs, mounts, water and the guardian fighting styles.
import assert from 'node:assert/strict';
import {newBattle, makeActor, startInitiative, rollStrike, moveToken, speedOf, turnView, endTurn, escapeCondition, applyDamage, recordDamage} from '../dist/combat.mjs';
import {useManeuver, grappling, maneuverActions, submerged} from '../dist/maneuvers.mjs';
import {buildActionBar} from '../dist/action-bar.mjs';
import {map, natural, sequence} from './spell-test-kit.mjs';

const sword = {name: 'Longsword', bonus: 6, damage: '1d8+3', type: 'slashing', reach: 5};
const bow = {name: 'Longbow', bonus: 6, damage: '1d8+2', type: 'piercing', normalRange: 150, longRange: 600};
const pc = (extra = {}) => makeActor({id: 'hero', name: 'Hero', side: 'party', x: 5, y: 5, hp: 50, maxHp: 50, ac: 15, initiative: 100, swings: 2,
  resolveDeath: true, ability: {str: 3, dex: 1}, proficiency: 3, classRules: {edition: '2014', traits: [], levels: {Fighter: 5}}, attacks: [sword, bow], ...extra});
const orc = (extra = {}) => makeActor({id: 'orc', name: 'Orc', side: 'hostile', x: 6, y: 5, hp: 40, maxHp: 40, ac: 12, initiative: 1,
  ability: {str: 2, dex: 0}, attacks: [sword], ...extra});
const fight = actors => {
  const battle = newBattle();
  battle.actors = actors;
  startInitiative(battle, () => .45);
  battle.turn = battle.order.indexOf(actors[0].id);
  return battle;
};

// Grapple: uses one attack, stops the target, is dragged along, and can be broken.
{
  const hero = pc(), foe = orc(), battle = fight([hero, foe]);
  useManeuver(battle, hero, 'grapple', foe, map, sequence([natural(18), natural(3)]));
  assert.equal(turnView(battle, hero).attacksMade, 1);
  assert.equal(speedOf(foe), 0);
  assert.equal(speedOf(hero), 15);
  assert.equal(grappling(battle, hero).length, 1);
  moveToken(battle, hero, 3, 5, map);
  assert.ok(Math.abs(foe.x - hero.x) <= 1, 'the grappled orc comes along');
  assert.equal(escapeCondition(battle, foe, sequence([natural(2), natural(19)])), true);
  assert.equal(grappling(battle, hero).length, 0);
}

// Shove: prone or pushed, each in place of an attack.
{
  const hero = pc(), foe = orc(), battle = fight([hero, foe]);
  useManeuver(battle, hero, 'shove-prone', foe, map, sequence([natural(18), natural(3)]));
  assert.equal(foe.prone, true);
  useManeuver(battle, hero, 'shove-push', foe, map, sequence([natural(18), natural(3)]));
  assert.equal(foe.x, 7);
  assert.throws(() => useManeuver(battle, hero, 'shove-push', foe, map), /reach|attacks/);
}

// Ready: the held attack goes off when an enemy moves into range, using the reaction.
{
  const hero = pc(), foe = orc({x: 12}), battle = fight([hero, foe]);
  useManeuver(battle, hero, 'ready:Longsword', null, map);
  assert.equal(turnView(battle, hero).action, 'ready');
  endTurn(battle, () => .45, hero);
  moveToken(battle, foe, 6, 5, map);
  assert.equal(hero.reactionUsed, true);
  assert.equal(hero.readied, undefined);
}

// Knock out: a melee kill leaves the creature unconscious and alive.
{
  const hero = pc({nonlethal: true}), foe = orc({hp: 3}), battle = fight([hero, foe]);
  rollStrike(battle, hero, foe, sword, {map}, () => natural(17));
  assert.equal(foe.hp, 0);
  assert.equal(foe.dead, false);
  assert.equal(foe.knockedOut, true);
}

// The extra damage riding on a knock-out blow does not kill either: a smite finishes a creature the sword left standing.
{
  const hero = pc({nonlethal: true}), foe = orc({hp: 6}), battle = fight([hero, foe]);
  rollStrike(battle, hero, foe, {...sword, damage: '1d4'}, {map}, () => natural(12));
  assert.ok(foe.hp > 0 || foe.knockedOut);
  recordDamage(battle, foe, 20, 'radiant', 'smite', false, () => .5, hero, {sameHit: true, magical: true});
  assert.equal(foe.dead, false, 'a rider does not kill');
  assert.equal(foe.knockedOut, true);
}

// Mounts: move at the mount's speed, travel together, and fall when it does.
{
  const hero = pc(), horse = makeActor({id: 'horse', name: 'Horse', side: 'party', x: 6, y: 5, hp: 20, maxHp: 20, speed: 60, size: 'L', initiative: 2});
  const foe = orc({x: 20}), battle = fight([hero, horse, foe]);
  assert.ok(maneuverActions(battle, hero, {map}).some(action => action.id === 'mount'));
  useManeuver(battle, hero, 'mount', horse, map);
  assert.equal(speedOf(hero), 60);
  moveToken(battle, hero, 9, 5, map);
  assert.deepEqual([horse.x, horse.y], [hero.x, hero.y]);
  applyDamage(battle, horse, 99, 'slashing');
  assert.equal(hero.mountedOn, undefined);
  assert.equal(hero.prone, true);
}

// Water: diving hampers swords, stops long shots and blunts fire.
{
  const hero = pc(), foe = orc(), battle = fight([hero, foe]);
  battle.terrain['5:5'] = 'water';
  useManeuver(battle, hero, 'submerge', null, map);
  assert.equal(submerged(battle, hero, map), true);
  const strike = rollStrike(battle, hero, foe, sword, {map}, () => natural(15));
  assert.match(strike.roll.breakdown, /\//, 'two dice: disadvantage');
  applyDamage(battle, hero, 10, 'fire');
  assert.equal(hero.hp, 45);
}

// Protection spoils an attack; Interception softens a hit.
{
  const shield = {armor: 'unarmored', shield: true};
  const hero = pc({id: 'guard', name: 'Guard', x: 5, y: 6, classRules: {edition: '2014', traits: ['Protection']}, equipmentRules: shield});
  const friend = pc({x: 5, y: 5}), foe = orc(), battle = fight([foe, hero, friend]);
  const strike = rollStrike(battle, foe, friend, sword, {map}, () => natural(12));
  assert.match(strike.roll.breakdown, /\//);
  assert.equal(hero.reactionUsed, true);
  hero.reactionUsed = false;
  hero.classRules.traits = ['Interception'];
  const before = friend.hp;
  turnView(battle, foe).attacksMade = 0;
  rollStrike(battle, foe, friend, sword, {map}, () => .99);
  assert.ok(before - friend.hp < 19);
  assert.equal(hero.reactionUsed, true);
}

// The action bar offers the new actions.
{
  const hero = pc(), foe = orc(), battle = fight([hero, foe]);
  const bar = buildActionBar(hero, battle, [{mode: 'weapon', name: 'Longsword', data: sword, usable: true}], {map});
  const ids = bar.map(entry => entry.actionId);
  for (const id of ['maneuver:grapple', 'maneuver:shove', 'maneuver:help', 'maneuver:ready:Longsword', 'arm-nonlethal']) assert.ok(ids.includes(id), id);
  assert.equal(bar.find(entry => entry.actionId === 'maneuver:grapple').reason, '');
  assert.deepEqual(bar.find(entry => entry.actionId === 'maneuver:shove').options.map(option => option.id), ['shove-prone', 'shove-push'], 'one Shove, two ways');
  const bow = {...sword, name: 'Shortbow', normalRange: 80};
  const many = buildActionBar(hero, battle, [{mode: 'weapon', name: 'Longsword', data: sword, usable: true}, {mode: 'weapon', name: 'Shortbow', data: bow, usable: true}], {map});
  const readies = many.filter(entry => /^maneuver:ready/.test(entry.actionId));
  assert.equal(readies.length, 1, 'one Ready, however many weapons');
  assert.deepEqual(readies[0].options.map(option => option.id), ['ready:Longsword', 'ready:Shortbow']);
  assert.equal(readies[0].instant, false);
}

console.log('Maneuvers: grapple, shove, ready, knock-out, mounts, underwater and guardian styles verified.');
