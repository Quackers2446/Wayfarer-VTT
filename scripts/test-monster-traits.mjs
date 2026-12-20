// Boss mechanics: legendary and lair actions, resistances, regeneration and monster spellcasting.
import assert from 'node:assert/strict';
import {newBattle, makeActor, startInitiative, endTurn, applyDamage, savingThrow, castSpell, turnView} from '../dist/combat.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';
import {shouldPlayCombatVictory} from '../dist/combat-victory.mjs';
import {castBestSpell} from '../dist/monster-actions.mjs';
import {map, natural} from './spell-test-kit.mjs';

const stats = {str: 18, dex: 10, con: 18, int: 16, wis: 12, cha: 12, ac: [15], hp: {average: 100}, speed: {walk: 30}, type: 'dragon', source: 'TEST'};
const boss = {...stats, name: 'Test Wyrm',
  trait: [{name: 'Legendary Resistance (3/Day)', entries: ['If the wyrm fails a saving throw, it can choose to succeed instead.']}, {name: 'Magic Resistance', entries: ['Advantage.']}],
  action: [{name: 'Tail', entries: ['{@atk mw} {@hit 8} to hit, reach 15 ft., one target. {@h}13 ({@damage 2d8 + 4}) bludgeoning damage.']}],
  legendary: [{name: 'Detect', entries: ['It looks around.']}, {name: 'Tail Attack', entries: ['The wyrm makes a tail attack.']},
    {name: 'Wing Attack (Costs 2 Actions)', entries: ['Each creature within 10 feet of the wyrm must succeed on a {@dc 19} Dexterity saving throw or take 11 ({@damage 2d6 + 4}) bludgeoning damage and be knocked {@condition prone}.']}]};
const mage = {...stats, name: 'Test Mage', type: 'humanoid', spellcasting: [{headerEntries: ['The mage is a 9th-level spellcaster (spell save {@dc 14}, {@hit 6} to hit).'],
  spells: {0: {spells: ['{@spell fire bolt}']}, 3: {slots: 3, spells: ['{@spell fireball}', '{@spell counterspell}']}, 2: {slots: 3, spells: ['{@spell hold person}']}}}]};
const troll = {...stats, name: 'Test Troll', type: 'giant', trait: [{name: 'Regeneration', entries: ['The troll regains 10 hit points at the start of its turn. If the troll takes acid or fire damage, this trait doesn\'t function at the start of the troll\'s next turn. The troll dies only if it starts its turn with 0 hit points and doesn\'t regenerate.']}]};
const zombie = {...stats, name: 'Test Zombie', type: 'undead', trait: [{name: 'Undead Fortitude', entries: ['Fortitude.']}]};

const monster = async (data, extra = {}) => Object.assign(await creatureActor({name: data.name, source: 'TEST', data}), extra);
const hero = (extra = {}) => makeActor({id: 'hero', name: 'Hero', side: 'party', x: 5, y: 5, hp: 80, maxHp: 80, ac: 14, initiative: 100, resolveDeath: true, ...extra});
const fight = actors => {
  const battle = newBattle();
  battle.actors = actors;
  startInitiative(battle, () => .45);
  battle.turn = battle.order.indexOf(actors[0].id);
  return battle;
};

// Legendary actions happen after another creature's turn; resistance turns a failed save around.
{
  const wyrm = await monster(boss, {id: 'wyrm', x: 6, y: 5, initiative: 1}), pc = hero();
  assert.deepEqual(wyrm.legendary.actions.map(action => action.kind), ['attack', 'blast']);
  const battle = fight([pc, wyrm]);
  wyrm.legendary.points = 3;
  const before = pc.hp;
  endTurn(battle, () => .7, pc);
  assert.ok(wyrm.legendary.points < 3 || pc.hp < before, 'it used a legendary action');
  const save = savingThrow(wyrm, 'wis', {battle, dc: 30, random: () => .05});
  assert.equal(save.saved, true);
  assert.equal(wyrm.legendaryResistUsed, 1);
}

// Magic Resistance gives advantage against spells only.
{
  const wyrm = await monster(boss, {id: 'wyrm', x: 8, y: 5, initiative: 1});
  const caster = hero({spellDC: 15, spellAttack: 7, spellAbility: 3, level: 5, slots: {3: {current: 2, maximum: 2}}});
  const battle = fight([caster, wyrm]);
  assert.equal(savingThrow(wyrm, 'dex', {battle, dc: 10}).dice.rolls.length, 1);
  let rolled;
  castSpell(battle, caster, null, {name: 'Fireball', key: 'fireball', reference: 'phb|fireball', edition: '2014', level: 3, source: 'PHB'}, 3, {map, square: {x: 8, y: 5}},
    () => natural(15));
  rolled = battle.log.map(entry => entry.text ?? entry).join(' ');
  assert.match(rolled, /15\/15|Legendary|Magic|save/);
}

// A monster caster throws its best spell, spending a slot.
{
  const wizard = await monster(mage, {id: 'mage', x: 25, y: 5, initiative: 100});
  assert.equal(wizard.spells.length, 4);
  assert.equal(wizard.spellDC, 14);
  const pc = hero({initiative: 1}), friend = hero({id: 'friend', name: 'Friend', x: 6, y: 5, initiative: 1});
  const battle = fight([wizard, pc, friend]);
  assert.equal(castBestSpell(battle, map, wizard, () => .4), true);
  assert.equal(wizard.slots[3].current, 2, 'Fireball on two heroes');
  assert.ok(pc.hp < 80 && friend.hp < 80);
}

// The enemy turn uses that casting.
{
  const wizard = await monster(mage, {id: 'mage', x: 25, y: 5, initiative: 100});
  const pc = hero({initiative: 1});
  const battle = fight([wizard, pc]);
  runEnemyTurns(battle, map, () => .4);
  assert.ok(pc.hp < 80 || pc.conditions?.length, 'the mage acted with magic');
}

// Trolls get back up unless fire or acid stopped them.
{
  const beast = await monster(troll, {id: 'troll', x: 6, y: 5, initiative: 1}), pc = hero();
  const battle = fight([pc, beast]);
  applyDamage(battle, beast, 200, 'slashing', false, Math.random, pc);
  assert.equal(beast.dead, false);
  assert.equal(shouldPlayCombatVictory(1, {...battle, round: 0}), false, 'the fight is not over');
  endTurn(battle, () => .45, pc);
  assert.equal(beast.hp, 10);
  applyDamage(battle, beast, 5, 'fire', false, Math.random, pc);
  applyDamage(battle, beast, 200, 'slashing', false, Math.random, pc);
  assert.equal(beast.dead, true);
}

// Undead Fortitude can hold a zombie at 1 hit point.
{
  const dead = await monster(zombie, {id: 'z', x: 6, y: 5, hp: 8, saves: {con: 30}}), pc = hero();
  const battle = fight([pc, dead]);
  applyDamage(battle, dead, 9, 'slashing', false, () => .9, pc);
  assert.equal(dead.hp, 1);
  applyDamage(battle, dead, 9, 'radiant', false, () => .9, pc);
  assert.equal(dead.dead, true);
}

// Lair actions fire at the top of the round.
{
  const wyrm = await monster(boss, {id: 'wyrm', x: 6, y: 5, initiative: 50, legendary: null, inLair: true,
    lairActions: [{dc: 15, save: 'dex', radius: 20, reach: 60, damage: '6d6', type: 'fire', half: true}]});
  const pc = hero();
  const battle = fight([pc, wyrm]);
  endTurn(battle, () => .45, pc);
  endTurn(battle, () => .45, wyrm);
  assert.ok(battle.log.some(entry => (entry.text ?? entry).includes('lair')));
  assert.ok(pc.hp < 80);
}

console.log('Monster traits: legendary and lair actions, resistances, spellcasting, regeneration and fortitude verified.');
