import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceTime,applyDamage,currentActor, distanceFt, endTurn, escapeCondition, heal, joinInitiative, makeActor, moveToken, newBattle, rollStrike, startInitiative, turnAction, weaponTurnReason} from '../dist/combat.mjs';
import {doughy} from '../dist/monster-specials.mjs';
import {syncCombatStates} from '../dist/maneuvers.mjs';
import {restParty} from '../dist/class-actions.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';

const {monsters} = JSON.parse(readFileSync(new URL('../dist/rest-encounters.json', import.meta.url)));
const map = {module: 'training', key: 'specials', title: 'Specials', cols: 14, rows: 6, size: 70, offsetX: 0, offsetY: 0, width: 980, height: 420, regions: []};
const HIT = () => .7, MISS = () => .05;
const has = (actor, name) => actor.conditions?.find(effect => effect.name === name);

async function fight(id, {x = 4, hero: extra, foe: foeExtra} = {}) {
  const [name, source] = id.split('|');
  const foe = await creatureActor({name, source, data: monsters[id], side: 'hostile'});
  Object.assign(foe, {id: 'foe', x, y: 2, initiative: 1, initiativeRoll: 1}, foeExtra);
  const hero = makeActor({id: 'hero', name: 'Hero', side: 'party', x: 3, y: 2, hp: 200, maxHp: 200, ac: 10, initiative: 20, initiativeRoll: 20, speed: 30,
    strength: 14, ability: {str: 2, dex: 0, con: 0, wis: 0, cha: 0}, attacks: [{name: 'Club', bonus: 4, damage: '1d4+2', type: 'bludgeoning', reach: 5}], ...extra});
  const battle = {...newBattle(), manual: true, walls: [], doors: [], actors: [foe, hero]};
  joinInitiative(battle, foe);
  joinInitiative(battle, hero);
  // Level dice: two rolled ones could tie and hand the monster the first turn.
  startInitiative(battle, () => .5);
  // Opening the fight already started the hero's turn once; begin each case clean.
  Object.assign(hero, {conditions: [], inured: {}});
  assert.equal(currentActor(battle).id, 'hero');
  // Hand the turn to the monster and let it play.
  const monsterTurn = (random = HIT) => {endTurn(battle, random); runEnemyTurns(battle, map, random);};
  return {battle, foe, hero, monsterTurn};
}
/** A save that fails: low rolls for everything that follows the attack. */
const hitThenFail = () => {let n = 0; return () => n++ ? .05 : .7;};
const logged = (battle, pattern) => battle.log.some(entry => pattern.test(entry.text ?? entry));

{
  const {battle,foe,hero,monsterTurn}=await fight('roper|mm',{x:8});
  monsterTurn();
  assert.equal(has(hero,'Grappled')?.escape.dc,15);
  assert.equal(distanceFt(foe,hero),5);
  assert.ok(hero.hp<hero.maxHp && logged(battle,/reels Hero in/));
}
{
  const {battle,foe,hero,monsterTurn}=await fight('smoke mephit|mm');
  monsterTurn(MISS);
  assert.ok(has(hero,'Blinded'));
  assert.equal(hero.hp,hero.maxHp);
  applyDamage(battle,foe,100,'bludgeoning',false,HIT,hero,{map});
  assert.ok(battle.spellZones.some(zone=>zone.name==='Smoke Cloud'&&zone.cells.includes('3:2')));
}
{
  const {hero,monsterTurn}=await fight('gas spore|mm',{hero:{ac:8}});
  monsterTurn(()=>.4);
  assert.equal(hero.hp,hero.maxHp-1,'Touch deals its flat poison damage');
  assert.ok(has(hero,'Gas Spore Infection'),'Touch infects the creature after a failed Constitution save');
}
{
  const {battle,foe,hero}=await fight('gas spore|mm',{x:5});
  applyDamage(battle,foe,100,'bludgeoning',false,MISS,hero,{map});
  const infection=has(hero,'Gas Spore Infection');
  assert.ok(infection && hero.hp<hero.maxHp);
  advanceTime(battle,infection.gasSpores.poisonAt-battle.elapsed);
  assert.ok(has(hero,'Poisoned'));
  advanceTime(battle,infection.expires-battle.elapsed);
  assert.ok(hero.dead);
}

// Riders read straight from the stat block.
{
  const attack = (id, name) => monsters[id].attacks.find(entry => entry.name === name);
  assert.deepEqual(attack('giant wolf spider|mm', 'Bite').poisonSave, {dc: 11, damage: '2d6'});
  assert.deepEqual(attack('drider|mm', 'Longbow').damageRiders, [{formula: '1d8', type: 'poison'}]);
  assert.equal(attack('grell|mm', 'Tentacles').poisonParalysisDC, 11);
  assert.ok(monsters['zombie|mm'].trait.some(entry => entry.name === 'Undead Fortitude'));
  assert.ok(monsters['vampire spawn|mm'].trait.some(entry => entry.name === 'Regeneration' && entry.entries));
}
// Grell: tentacles paralyze and wrap.
{
  const {hero, monsterTurn} = await fight('grell|mm');
  monsterTurn(hitThenFail());
  assert.ok(has(hero, 'Poisoned')?.mods?.incapacitated, 'paralytic venom');
  assert.equal(has(hero, 'Grappled')?.escape.dc, 15);
}
// Darkmantle: clings, can be torn off, and lets go when it dies.
{
  const {battle, foe, hero, monsterTurn} = await fight('darkmantle|mm', {foe: {spentSpecials: {'Darkness Aura': 1}}});
  monsterTurn();
  assert.equal(has(hero, 'Darkmantle')?.attached, foe.id, 'clinging');
  assert.equal(currentActor(battle).id, 'hero');
  moveToken(battle, hero, 1, 2, map);
  assert.ok(!battle.movement, 'no opportunity attack from a passenger');
  assert.equal(distanceFt(foe, hero), 5, 'it rides along');
  escapeCondition(battle, hero, () => .95);
  assert.ok(!has(hero, 'Darkmantle'), 'torn off with a Strength check');
}
// Ghoul paralysis, which elves shrug off.
{
  const ghoul = await fight('ghoul|mm', {foe: {multiattack: null, swings: 1}});
  ghoul.foe.attacks = ghoul.foe.attacks.filter(entry => entry.name === 'Claws');
  ghoul.monsterTurn(hitThenFail());
  assert.ok(has(ghoul.hero, 'Paralyzed'));
  const elf = await fight('ghoul|mm', {hero: {sleepImmune: true}});
  elf.foe.attacks = elf.foe.attacks.filter(entry => entry.name === 'Claws');
  elf.monsterTurn(hitThenFail());
  assert.ok(!has(elf.hero, 'Paralyzed'));
}
// Wight: drains the hit point maximum until a long rest.
{
  const {battle, hero, monsterTurn} = await fight('wight|mm');
  monsterTurn(hitThenFail());
  assert.ok(hero.maxHp < 200, 'maximum drained: ' + battle.log.map(entry => entry.text ?? entry).join(' | '));
  assert.ok(has(hero, 'Life Drained'));
  Object.assign(battle, {round: 0, order: []});
  restParty(battle, false, {advance: false});
  assert.ok(hero.maxHp < 200, 'a short rest does not lift it');
  restParty(battle, true, {advance: false});
  assert.equal(hero.maxHp, 200);
  assert.equal(hero.hp, 200);
}
// Shadow saps strength; a short rest brings it back.
{
  const {battle, hero, monsterTurn} = await fight('shadow|mm');
  monsterTurn();
  assert.ok(has(hero, 'Strength Drained')?.sap > 0, battle.log.map(entry => entry.text ?? entry).join(' | '));
  Object.assign(battle, {round: 0, order: []});
  restParty(battle, false, {advance: false});
  assert.ok(!has(hero, 'Strength Drained'));
}
// Mummy: glare first, then a rotting fist that stops healing.
{
  const {battle, hero, monsterTurn} = await fight('mummy|mm');
  // Glare save fails, the fist lands, and the save against rot fails.
  const rolls = [.05, .7];
  monsterTurn(() => rolls.shift() ?? .05);
  assert.ok(logged(battle, /uses Dreadful Glare/));
  assert.ok(logged(battle, /Rotting Fist vs Hero/), 'the glare does not cost the fist');
  assert.ok(has(hero, 'Mummy Rot'));
  assert.equal(heal(hero, 10), 0, 'rot blocks healing');
}
// Vampire spawn: claws seize, then the bite drains.
{
  const {battle, foe, hero, monsterTurn} = await fight('vampire spawn|mm', {foe: {hp: 30}});
  monsterTurn();
  assert.equal(has(hero, 'Grappled')?.grappler, foe.id, battle.log.map(entry => entry.text ?? entry).join(' | '));
  assert.ok(logged(battle, /Bite vs Hero/));
  assert.ok(hero.maxHp < 200);
  assert.ok(foe.hp > 30, 'it drinks');
}
// Troglodyte stench and umber hulk gaze work as your turn starts.
{
  const stench = await fight('troglodyte|mm');
  stench.monsterTurn(MISS);
  assert.ok(has(stench.hero, 'Poisoned'), 'stench');
  const gaze = await fight('umber hulk|mm');
  gaze.monsterTurn(MISS);
  assert.ok(has(gaze.hero, 'Confused'), 'confusing gaze');
}
// Actions in place of attacks.
for (const [id, name, condition, x] of [['myconid adult|mm', 'Pacifying Spores', 'Stunned', 4], ['giant spider|mm', 'Web', 'Restrained', 7],
  ['kuo-toa|mm', 'Net', 'Restrained', 5], ['gibbering mouther|mm', 'Blinding Spittle', 'Blinded', 5]]) {
  const {battle, hero, monsterTurn} = await fight(id, {x});
  let n = 0;
  // High to hit with a thrown web or net, low for the save.
  monsterTurn(() => /Web|Net/.test(name) ? .8 : .05);
  assert.ok(logged(battle, new RegExp('uses ' + name)), id + ' uses ' + name);
  assert.ok(logged(battle, new RegExp('^Hero is ' + condition.toLowerCase())), id + ' leaves ' + condition);
}
// Wounded fury: more damage once the quaggoth is nearly down.
{
  const {battle, foe, hero} = await fight('quaggoth|mm', {foe: {hp: 5}});
  Object.assign(battle, {turn: battle.order.indexOf(foe.id)});
  rollStrike(battle, foe, hero, foe.attacks[0], {map}, HIT);
  assert.ok(logged(battle, /2d6/), 'fury dice');
}
// Drow and driders: faerie fire first, darkness only when the fight turns.
for (const id of ['drow|mm', 'drider|mm']) {
  const {battle, hero, monsterTurn} = await fight(id, {x: 7});
  monsterTurn(() => .05);
  assert.ok(logged(battle, /casts Faerie Fire|Faerie Fire/), id + ' :: ' + battle.log.map(entry => entry.text ?? entry).join(' | '));
  assert.ok(hero.conditions.some(effect => effect.spellName === 'Faerie Fire' || effect.name === 'Faerie Fire'), id + ' outlines the hero');
}
{
  const {battle, foe, monsterTurn} = await fight('drow|mm', {x: 9, foe: {hp: 3, spentSpecials: {'Faerie Fire': 1}}});
  monsterTurn(MISS);
  assert.ok(battle.spellZones?.some(zone => zone.name === 'Darkness' && zone.caster === foe.id), 'a hurt drow reaches for darkness');
}
// Duergar: vanishes on the way in, and the walk still happens.
{
  const {battle, foe, monsterTurn} = await fight('duergar|mm', {x: 13});
  Object.assign(foe, {x: 13});
  battle.actors.find(actor => actor.id === 'hero').x = 1;
  monsterTurn(MISS);
  assert.ok(has(foe, 'Invisible'), 'gone from sight');
  assert.equal(foe.concentration?.name, 'Invisibility');
  assert.ok(foe.x < 13, 'and still closing: ' + foe.x + ' action=' + battle.action + ' ' + battle.log.map(entry => entry.text ?? entry).join(' | '));
}
// Darkmantle: a darkness that travels with it.
{
  const {battle, foe, monsterTurn} = await fight('darkmantle|mm', {x: 7});
  monsterTurn(MISS);
  const zone = battle.spellZones?.find(entry => entry.name === 'Darkness');
  assert.ok(zone, 'darkness aura');
  assert.ok(zone.cells.includes(foe.x + ':' + foe.y), 'centred on the darkmantle wherever it went');
}
// Aberrant ground: slow going, and it can hold your feet.
{
  const {battle, foe, hero, monsterTurn} = await fight('gibbering mouther|mm', {x: 4});
  foe.spentSpecials = {'Blinding Spittle': true};
  assert.ok(doughy(battle, hero, {x: 3, y: 2}), 'the ground beside it');
  assert.ok(!doughy(battle, hero, {x: 9, y: 2}), 'but not across the room');
  monsterTurn(MISS);
  assert.ok(logged(battle, /Aberrant Ground: Hero STR save/));
}
// Sticky shield: a missed blade stays on it until torn free.
{
  const {battle, foe, hero} = await fight('kuo-toa|mm');
  rollStrike(battle, hero, foe, hero.attacks[0], {map}, MISS);
  assert.equal(has(hero, 'Grappled')?.stuck, 'Club', battle.log.map(entry => entry.text ?? entry).join(' | '));
  assert.ok(foe.reactionUsed);
  assert.match(weaponTurnReason(battle, hero, hero.attacks[0]), /stuck fast|used/);
  battle.action = null; battle.attacksMade = 0;
  assert.match(weaponTurnReason(battle, hero, hero.attacks[0]), /stuck fast/);
  escapeCondition(battle, hero, () => .95);
  assert.equal(weaponTurnReason(battle, hero, hero.attacks[0]), '');
}
// Letting go frees the hero but leaves the weapon until it is pulled off or the bearer drops.
{
  const {battle, foe, hero} = await fight('kuo-toa|mm');
  rollStrike(battle, hero, foe, hero.attacks[0], {map}, MISS);
  battle.action = null; battle.attacksMade = 0;
  turnAction(battle, hero, 'let-go');
  assert.ok(!has(hero, 'Grappled') && !battle.action, 'letting go is free');
  assert.match(weaponTurnReason(battle, hero, hero.attacks[0]), /stuck fast/);
  foe.reactionUsed = false;
  rollStrike(battle, hero, foe, {...hero.attacks[0], name: 'Mace'}, {map}, MISS);
  assert.ok(!has(hero, 'Grappled'), 'the shield already has a weapon on it');
  battle.action = null; battle.attacksMade = 0;
  hero.x = 0;
  assert.throws(() => escapeCondition(battle, hero, () => .95), /Get next to/);
  hero.x = 3;
  escapeCondition(battle, hero, () => .95);
  assert.equal(weaponTurnReason(battle, hero, hero.attacks[0]), '');
}
{
  const {battle, foe, hero} = await fight('kuo-toa|mm');
  rollStrike(battle, hero, foe, hero.attacks[0], {map}, MISS);
  turnAction(battle, hero, 'let-go');
  foe.hp = 0;
  syncCombatStates(battle);
  assert.ok(!has(hero, 'Weapon stuck') && logged(battle, /Hero gets the Club back/));
}
