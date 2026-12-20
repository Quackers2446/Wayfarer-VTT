// Combat feats and the bonus-action strikes that follow an Attack action.
import assert from 'node:assert/strict';
import {newBattle, makeActor, startInitiative, rollStrike, resolveOpportunity, opportunity, moveToken, savingThrow, turnView, turnAction, d20} from '../dist/combat.mjs';
import {classWeapons} from '../dist/class-actions.mjs';
import {bonusStrikeWeapons} from '../dist/feats.mjs';
import {map, natural} from './spell-test-kit.mjs';

const fighter = (extra = {}) => makeActor({id: 'hero', name: 'Hero', side: 'party', x: 5, y: 5, hp: 60, maxHp: 60, ac: 15, initiative: 100,
  ability: {str: 4, dex: 2, con: 2}, proficiency: 3, swings: 1, classRules: {edition: '2014', traits: [], levels: {Fighter: 5}}, feats: [], ...extra});
const foe = (extra = {}) => makeActor({id: 'foe', name: 'Foe', side: 'hostile', x: 6, y: 5, hp: 80, maxHp: 80, ac: 14, ...extra});
const greatsword = {name: 'Greatsword', bonus: 7, damage: '2d6+4', type: 'slashing', reach: 5};
const glaive = {name: 'Glaive', bonus: 7, damage: '1d10+4', type: 'slashing', reach: 10};
const longbow = {name: 'Longbow', bonus: 5, damage: '1d8+2', type: 'piercing', normalRange: 150, longRange: 600};
const shortsword = {name: 'Shortsword', bonus: 7, damage: '1d6+4', type: 'piercing', reach: 5, finesse: true, light: true};
const dagger = {name: 'Dagger', bonus: 7, damage: '1d4+4', type: 'piercing', reach: 5, finesse: true, light: true};

const fight = (actors) => {
  const battle = newBattle();
  battle.actors = actors;
  startInitiative(battle, () => .45);
  battle.turn = battle.order.indexOf(actors[0].id);
  return battle;
};

// Great Weapon Master: −5/+10 when armed, and a bonus swing after a critical.
{
  const hero = fighter({feats: ['Great Weapon Master'], powerAttackArmed: true, attacks: [greatsword]});
  const target = foe();
  const battle = fight([hero, target]);
  const miss = rollStrike(battle, hero, target, greatsword, {map}, () => natural(11));
  assert.equal(miss.roll.total, 11 + 7 - 5);
  assert.equal(target.hp, 80);
  turnView(battle, hero).attacksMade = 0;
  rollStrike(battle, hero, target, greatsword, {map}, () => natural(20));
  assert.ok(80 - target.hp >= 14, 'the critical adds the flat ten');
  const bonus = classWeapons(hero, battle, {strikes: true}).filter(weapon => weapon.bonusAttack);
  assert.deepEqual(bonus.map(weapon => weapon.bonusAttack), ['gwm']);
  const before = target.hp;
  rollStrike(battle, hero, target, bonus[0], {map}, () => natural(19));
  assert.ok(target.hp < before);
  assert.equal(turnView(battle, hero).bonusUsed, true);
  assert.equal(classWeapons(hero, battle, {strikes: true}).some(weapon => weapon.bonusAttack), false);
}

// Two-weapon fighting: a light off-hand strike, without the ability modifier unless the style is known.
{
  const hero = fighter({attacks: [shortsword, dagger]});
  const target = foe();
  const battle = fight([hero, target]);
  assert.equal(bonusStrikeWeapons(hero, turnView(battle, hero), hero.attacks).length, 0);
  rollStrike(battle, hero, target, shortsword, {map}, () => natural(15));
  const off = bonusStrikeWeapons(hero, turnView(battle, hero), hero.attacks);
  assert.deepEqual(off.map(weapon => [weapon.name, weapon.damage]), [['Off hand · Dagger', '1d4+4-4']]);
  hero.classRules.traits.push('Two-Weapon Fighting');
  assert.equal(bonusStrikeWeapons(hero, turnView(battle, hero), hero.attacks)[0].damage, '1d4+4');
  rollStrike(battle, hero, target, off[0], {map}, () => natural(15));
  assert.throws(() => rollStrike(battle, hero, target, off[0], {map}, () => natural(15)), /bonus action/);
}

// Polearm Master: butt end after the Attack action, and a reaction when a foe comes into reach.
{
  const hero = fighter({feats: ['Polearm Master'], attacks: [glaive]});
  const target = foe();
  const battle = fight([hero, target]);
  rollStrike(battle, hero, target, glaive, {map}, () => natural(12));
  const butt = bonusStrikeWeapons(hero, turnView(battle, hero), hero.attacks);
  assert.deepEqual(butt.map(weapon => [weapon.bonusAttack, weapon.damage, weapon.type]), [['polearm', '1d4+4', 'bludgeoning']]);
}
{
  const hero = fighter({feats: ['Polearm Master'], attacks: [glaive], initiative: 1});
  const mover = foe({x: 12, initiative: 50, speed: 40});
  const battle = fight([mover, hero]);
  moveToken(battle, mover, 7, 5, map);
  assert.ok(battle.log.some(entry => (entry.text ?? entry).includes('comes into reach')), 'entering the glaive’s reach draws a strike');
  assert.equal(hero.reactionUsed, true);
}

// Sharpshooter: no long-range disadvantage and cover does not help the target.
{
  const hero = fighter({feats: ['Sharpshooter'], attacks: [longbow]});
  const target = foe({x: 39, y: 5});
  const battle = fight([hero, target]);
  const shot = rollStrike(battle, hero, target, longbow, {map, cover: 5}, () => natural(9));
  assert.equal(shot.roll.breakdown.includes('/'), false, 'one die: no disadvantage at long range');
  assert.equal(shot.hit, true);
}

// Sentinel: the opportunity attack stops the mover, Disengage does not help, and attacking a friend provokes.
{
  const hero = fighter({feats: ['Sentinel'], attacks: [greatsword], initiative: 1});
  const mover = foe({initiative: 50});
  const battle = fight([mover, hero]);
  turnAction(battle, mover, 'disengage');
  moveToken(battle, mover, 10, 5, map);
  assert.ok(opportunity(battle), 'Sentinel ignores Disengage');
  resolveOpportunity(battle, 0, () => natural(18), map);
  assert.equal(mover.x, 6);
  assert.equal(mover.halted, true);
}
{
  const hero = fighter({feats: ['Sentinel'], attacks: [greatsword], initiative: 1});
  const friend = makeActor({id: 'friend', name: 'Friend', side: 'party', x: 6, y: 6, hp: 30, maxHp: 30, ac: 12});
  const attacker = foe({initiative: 50, attacks: [greatsword]});
  const battle = fight([attacker, hero, friend]);
  const before = attacker.hp;
  rollStrike(battle, attacker, friend, greatsword, {map}, () => natural(15));
  assert.ok(attacker.hp < before);
}

// War Caster concentrates with advantage, Alert adds five to initiative, Lucky keeps the best die.
{
  const hero = fighter({feats: ['War Caster']});
  assert.equal(savingThrow(hero, 'con', {concentration: true, dc: 10, random: () => .5}).dice.rolls.length, 2);
  const alert = fighter({feats: ['Alert'], initiative: 2});
  const quiet = newBattle();
  quiet.actors = [alert, foe()];
  startInitiative(quiet, () => natural(10));
  assert.ok(quiet.log.some(entry => (entry.text ?? entry).includes('17')), 'ten on the die, +2, +5 for Alert');
  const lucky = fighter({feats: ['Lucky'], luckArmed: true});
  const roll = d20(0, {actor: lucky, disadvantage: true, random: (() => { const faces = [natural(2), natural(3), natural(17)]; return () => faces.shift(); })()});
  assert.equal(roll.kept, 17);
  assert.equal(lucky.luckSpent, 1);
  assert.equal(lucky.luckArmed, undefined);
}

console.log('Feats and bonus strikes: GWM, Sharpshooter, Sentinel, Polearm Master, War Caster, Lucky and two-weapon fighting verified.');
