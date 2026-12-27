import assert from 'node:assert/strict';
import {applyDamage, castSpell, escapeCondition, makeActor, newBattle, condition, keyAt, rollStrikeAtSquare} from '../dist/combat.mjs';
import {applyHestiasFury} from '../dist/hestias-fury.mjs';
import {deathBurst} from '../dist/monster-specials.mjs';
import {useRechargeAbility} from '../dist/enemy-ai-roles.mjs';
import {modsOf} from '../dist/conditions.mjs';
import {burningCells, flasksHeld, flaskCells, surfacesAt, throwFlask, touchElement} from '../dist/surfaces.mjs';
import {customZoneTriggers, moveCustomSphere} from '../dist/custom-spells.mjs';
import {map} from './spell-test-kit.mjs';

const dice = value => () => value;            // 0 is the lowest roll, .999 the highest
const low = dice(0), high = dice(.999);
const bag = () => ["Oil (flask)", "Alchemist's Fire (flask)", "Acid (vial)", "Holy Water (flask)", "Water (flask)", "Ball Bearings (bag of 1,000)"]
  .map(name => ({name, quantity: 3}));
function table(foes = [{id: 'foe', x: 6, y: 2}]) {
  const battle = newBattle();
  const hero = makeActor({id: 'mira', name: 'Mira', side: 'party', hp: 40, items: bag()});
  Object.assign(hero, {x: 2, y: 2, items: bag(), level: 5});
  battle.actors = [hero, ...foes.map(spec => Object.assign(makeActor({name: spec.id, side: 'hostile', hp: 60, ...spec}), spec))];
  return {battle, hero, foes: battle.actors.slice(1)};
}
const kinds = battle => surfacesAt(battle).map(surface => surface.kind);

// What is carried is what can be thrown, and holy water is not ordinary water.
{
  const {hero} = table();
  assert.deepEqual(flasksHeld(hero).map(entry => entry.kind), ['holy', 'fire', 'acid', 'oil', 'water', 'bearings']);
  assert.deepEqual(flasksHeld({items: [{name: 'Oil of Sharpness', quantity: 1}, {name: 'Torch', quantity: 2}]}), []);
}

// Oil soaks a 15 ft square; any fire sets it off and burns those standing in it.
{
  const {battle, hero, foes: [foe]} = table();
  throwFlask(battle, hero, 'oil', {x: 6, y: 2}, undefined, high);
  assert.deepEqual(kinds(battle), ['oil']);
  assert.equal(surfacesAt(battle)[0].cells.length, 9);
  assert.ok(condition(foe, 'Oiled'));
  assert.equal(hero.items[0].quantity, 2, 'the flask is used up');
  applyDamage(battle, foe, 4, 'fire', false, high);
  // 4 of fire, 5 from the oil on the skin, 5 more as the floor catches.
  assert.equal(60 - foe.hp, 14);
  assert.ok(!condition(foe, 'Oiled'));
  assert.deepEqual(kinds(battle), ['fire']);
  assert.ok(burningCells(battle).has(keyAt(7, 3)));
  // It burns out after two rounds.
  battle.elapsed = 13;
  assert.deepEqual(kinds(battle), []);
}

// Water douses, makes a creature take double lightning, and carries it to the others in the puddle.
{
  const {battle, hero, foes: [first, second]} = table([{id: 'a', x: 6, y: 2}, {id: 'b', x: 7, y: 2}]);
  throwFlask(battle, hero, 'water', {x: 6, y: 2}, undefined, high);
  assert.ok(condition(first, 'Wet') && modsOf(first).vulnerable.includes('lightning'));
  applyDamage(battle, first, 5, 'lightning', false, low);
  assert.equal(60 - first.hp, 10, 'double while wet');
  assert.equal(60 - second.hp, 2, 'a 1 on the d8, doubled, for standing in the same water');
  // Cold freezes it.
  touchElement(battle, [keyAt(6, 2)], 'cold', {random: low});
  assert.deepEqual(kinds(battle), ['ice']);
  assert.ok(first.prone && second.prone, 'a sudden freeze takes their feet');
  touchElement(battle, [keyAt(6, 2)], 'fire');
  assert.deepEqual(kinds(battle), ['water']);
}

// Alchemist's fire sets a creature alight; it keeps burning until beaten out.
{
  const {battle, hero, foes: [foe]} = table();
  throwFlask(battle, hero, 'fire', {x: 6, y: 2}, undefined, low);
  assert.equal(60 - foe.hp, 1);
  assert.ok(condition(foe, 'Burning'));
  customZoneTriggers(battle, foe, 'start', undefined, low);
  assert.equal(60 - foe.hp, 2);
  escapeCondition(battle, foe, high);
  assert.ok(!condition(foe, 'Burning'));
}

// Acid eats armor; holy water only troubles the undead and fiends.
{
  const {battle, hero, foes: [foe, ghoul]} = table([{id: 'foe', x: 6, y: 2}, {id: 'ghoul', x: 6, y: 4, creatureType: 'undead'}]);
  throwFlask(battle, hero, 'acid', {x: 6, y: 2}, undefined, low);
  assert.equal(60 - foe.hp, 2);
  assert.equal(modsOf(foe).acBonus, -2);
  const before = foe.hp;
  throwFlask(battle, hero, 'holy', {x: 6, y: 2}, undefined, low);
  assert.equal(foe.hp, before);
  throwFlask(battle, hero, 'holy', {x: 6, y: 4}, undefined, low);
  assert.equal(60 - ghoul.hp, 2);
}

// Walking: bearings trip, and fire is paid for once on the way in, not at every square of it.
{
  const {battle, hero, foes: [foe]} = table([{id: 'foe', x: 10, y: 2}]);
  throwFlask(battle, hero, 'bearings', {x: 7, y: 2}, undefined, low);
  foe.x = 8;
  customZoneTriggers(battle, foe, 'enter', {x: 10, y: 2}, low);
  assert.ok(foe.prone);
}
{
  const {battle, hero, foes: [foe]} = table([{id: 'foe', x: 10, y: 2}]);
  throwFlask(battle, hero, 'oil', {x: 7, y: 2}, undefined, low);
  touchElement(battle, [keyAt(7, 2)], 'fire');
  const walk = (x, from) => { foe.x = x; customZoneTriggers(battle, foe, 'enter', {x: from, y: 2}, low); };
  walk(8, 10);
  walk(7, 8);
  assert.equal(60 - foe.hp, 5);
}

// A fire spell aimed at bare floor lights what is lying there.
{
  const {battle, hero} = table([]);
  throwFlask(battle, hero, 'oil', {x: 6, y: 2}, undefined, low);
  touchElement(battle, flaskCells(battle, 'fire', {x: 6, y: 2}), 'fire', {by: 'Tam'});
  assert.deepEqual(kinds(battle), ['fire']);
  assert.ok(battle.log.some(entry => /Mira’s oil, lit by Tam/.test(entry.text ?? entry)));
}

// A real spell at bare floor: frost freezes the puddle and it stays frozen, whatever another menu has chosen.
{
  const {battle, hero} = table([]);
  hero.spells = [{name: 'Ray of Frost', level: 0, edition: '2014', reference: 'phb|ray of frost'}];
  hero.spellAttack = 5;
  throwFlask(battle, hero, 'water', {x: 6, y: 2}, undefined, low);
  castSpell(battle, hero, null, hero.spells[0], 0, {map, guessedSquare: {x: 6, y: 2}, damageType: 'fire'}, high);
  assert.deepEqual(kinds(battle), ['ice']);
}

// An area spell lights what it covers, with nobody standing there.
{
  const {battle, hero} = table([]);
  hero.spells = [{name: 'Fireball', level: 3, edition: '2014', reference: 'phb|fireball'}];
  hero.slots = {3: {current: 1, maximum: 1}};
  hero.spellDC = 15;
  throwFlask(battle, hero, 'oil', {x: 8, y: 2}, undefined, low);
  castSpell(battle, hero, null, hero.spells[0], 3, {map, square: {x: 9, y: 2}}, high);
  assert.deepEqual(kinds(battle), ['fire']);
}

// Out of range is refused and nothing is used up.
{
  const {battle, hero} = table();
  assert.throws(() => throwFlask(battle, hero, 'oil', {x: 20, y: 2}), /within 30 feet/);
  assert.equal(hero.items[0].quantity, 3);
}

// It is the damage that matters, not where it comes from: real spells, items, blades and breath,
// whether the fire or the fuel got there first.
function room() {
  const battle = newBattle();
  const pebbly = applyHestiasFury(makeActor({id: 'pebbly', name: 'Pebbly', side: 'party', hp: 60, maxHp: 60, spellDC: 16, spellAttack: 8,
    attacks: [{name: "Hestia's Fury (d10)", bonus: 8, damage: '1d10+4', type: 'fire', reach: 5}]}));
  Object.assign(pebbly, {x: 3, y: 4, slots: Object.fromEntries([1, 2, 3].map(rank => [rank, {current: 9, maximum: 9}]))});
  const tam = Object.assign(makeActor({id: 'tam', name: 'Tam', side: 'party', hp: 40, spellDC: 15, spellAttack: 5}),
    {x: 6, y: 9, items: bag(), slots: structuredClone(pebbly.slots)});
  battle.actors = [pebbly, tam];
  const known = (who, name, level) => {
    let spell = (who.spells ??= []).find(entry => entry.name === name);
    if (!spell) who.spells.push(spell = {name, level, edition: '2014', reference: 'phb|' + name.toLowerCase()});
    return spell;
  };
  const cast = (who, name, level, options, slot = level) => castSpell(battle, who, null, known(who, name, level), slot, {map, ...options}, low);
  const hestia = (name, options) => castSpell(battle, pebbly, null, pebbly.spells.find(spell => spell.name === name), 0, {map, ...options}, low);
  const grease = square => cast(tam, 'Grease', 1, {square});
  const wall = () => hestia('Wall of Fire', {square: {x: 10, y: 4}, end: {x: 10, y: 10}, hotSide: 'left'});
  const oil = () => throwFlask(battle, tam, 'oil', {x: 10, y: 6}, map, low);
  const greased = () => (battle.spellZones ?? []).some(zone => /grease|web/i.test(zone.name));
  return {battle, pebbly, tam, cast, hestia, grease, wall, oil, greased};
}
const at = {x: 10, y: 6};
const alight = r => surfacesAt(r.battle).some(surface => surface.kind === 'fire');
const lights = (label, run) => {
  const r = room();
  run(r);
  assert.ok(alight(r) && !r.greased(), label);
  assert.ok(!surfacesAt(r.battle).some(surface => surface.kind === 'oil'), label + ': no oil left unlit');
};
lights('Hestia’s Fireball on grease', r => { r.grease(at); r.hestia('Fireball', {square: at}); });
lights('Hestia’s Wall of Fire across grease', r => { r.grease(at); r.wall(); });
lights('grease cast onto a standing Wall of Fire', r => { r.wall(); r.grease(at); });
lights('oil thrown onto a standing Wall of Fire', r => { r.wall(); r.oil(); });
lights('grease cast onto burning oil', r => { r.oil(); r.hestia('Fireball', {square: at}); r.grease(at); });
lights('Fire Bolt at bare grease', r => { r.grease(at); r.cast(r.pebbly, 'Fire Bolt', 0, {guessedSquare: at}); });
lights('Burning Hands on grease', r => { r.grease({x: 5, y: 4}); r.cast(r.pebbly, 'Burning Hands', 1, {square: {x: 6, y: 4}}); });
lights('Fireball on web', r => { r.cast(r.pebbly, 'Web', 2, {square: at}); r.hestia('Fireball', {square: at}); });
lights('Flaming Sphere put down in grease', r => { r.grease(at); r.cast(r.pebbly, 'Flaming Sphere', 2, {square: at}); });
lights('Flaming Sphere rolled into grease', r => {
  r.grease(at);
  r.cast(r.pebbly, 'Flaming Sphere', 2, {square: {x: 7, y: 6}});
  moveCustomSphere(r.battle, r.pebbly, r.battle.spellZones.find(zone => /sphere/i.test(zone.name)).id, at, map, low);
});
lights('one spark takes oil and the grease over it', r => { r.oil(); r.grease(at); r.cast(r.pebbly, 'Fire Bolt', 0, {guessedSquare: at}); });
lights('the flaming blade swung at an empty greased square', r => {
  r.grease({x: 4, y: 4});
  rollStrikeAtSquare(r.battle, r.pebbly, {x: 4, y: 4}, r.pebbly.attacks[0], {map}, low);
});
lights('the flaming blade hitting someone in grease', r => {
  r.grease({x: 4, y: 4});
  const foe = Object.assign(makeActor({id: 'foe', name: 'Foe', side: 'hostile', hp: 90, ac: 5}), {x: 4, y: 4});
  r.battle.actors.push(foe);
  rollStrikeAtSquare(r.battle, r.pebbly, {x: 4, y: 4}, r.pebbly.attacks[0], {map}, high);
  assert.ok(foe.hp < 90, 'the blade lands');
});
lights('a creature’s fire breath over bare grease', r => {
  r.grease(at);
  const dragon = Object.assign(makeActor({id: 'wyrm', name: 'Wyrm', side: 'hostile', hp: 50,
    rechargeActions: [{name: 'Fire Breath', recharge: '5-6', ready: true, radius: 15, shape: 'cone', length: 15, damage: '2d6', type: 'fire', allowEmpty: true, aim: at}]}), {x: 8, y: 6});
  r.battle.actors.push(dragon);
  r.pebbly.x = 11; r.pebbly.y = 6;
  assert.ok(useRechargeAbility(r.battle, map, dragon, [r.pebbly], low), 'the breath goes off');
});
lights('a magma mephit bursting beside grease', r => {
  r.grease(at);
  const mephit = Object.assign(makeActor({id: 'mephit', name: 'Magma Mephit', side: 'hostile', hp: 0, special: 'magma mephit|mm'}), {x: 11, y: 6, special: 'magma mephit|mm'});
  r.battle.actors.push(mephit);
  deathBurst(r.battle, mephit, {map, random: low});
});

// An ordinary blade, or a cold fire, lights nothing.
{
  const r = room();
  r.grease({x: 4, y: 4});
  rollStrikeAtSquare(r.battle, r.pebbly, {x: 4, y: 4}, {name: 'Longsword', bonus: 5, damage: '1d8', type: 'slashing', reach: 5}, {map}, low);
  assert.ok(r.greased() && !alight(r));
}

console.log('test-surfaces: ok');
