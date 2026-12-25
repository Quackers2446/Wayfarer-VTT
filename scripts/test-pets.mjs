import assert from 'node:assert/strict';
import {canStand, endInitiative, endTurn, makeActor, newBattle, startInitiative, currentActor, castSpell, keyAt} from '../dist/combat.mjs';
import {EGG_WINS, PETS, adoptPet, callPet, eggReady, eggsOf, hasPet, hatchPet, petById, petName, petOut, petsOf} from '../dist/pets.mjs';
import {chestChances, chestMarkers, rollChest, seeded} from '../dist/delve-loot.mjs';
import {finishDelve} from '../dist/delve-result.mjs';
import {openChest} from '../dist/world-interactions.mjs';
import {buildActionBar, entryReason} from '../dist/action-bar.mjs';
import {petDrawing} from '../dist/pixel/pet-art.mjs';
import {cleanPixelArt} from '../dist/pixel-art-schema.mjs';
import {drawnFrom} from '../dist/chest-reveal.mjs';
import {partyPixelSprite} from '../dist/character-sprites.mjs';
import {petStats} from '../dist/pet-combat.mjs';
import {petFigures} from '../dist/pet-follow.mjs';
import {resaleOffer, tradeEconomy} from '../dist/shop-authority.mjs';
import {restParty} from '../dist/class-actions.mjs';
import {looseLights} from '../dist/adventure-lighting.mjs';
import {fixtureCard, useFixture} from '../dist/delve-objects.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {keep} from '../dist/dungeon-rooms-keep.mjs';
import {dropItems} from '../dist/item-exchange.mjs';

const hero = (extra = {}) => makeActor({id: 'h', name: 'Hana', side: 'party', level: 5, x: 3, y: 3, hp: 30, maxHp: 30, ac: 14, initiative: 2, ...extra});
const foe = (extra = {}) => makeActor({id: 'f', name: 'Foe', x: 8, y: 3, hp: 100, maxHp: 100, ac: 5, initiative: -5, ...extra});
const map = {key: 'yard', cols: 14, rows: 14, cells: []};
const fight = (...actors) => { const battle = newBattle(); battle.actors = actors; return battle; };

// ---- Buying: the first pet walks home with you, you cannot own two of one, and it cannot be sold or dropped.
{
  const economy = {items: [], currency: {gp: 100}, xp: 0};
  tradeEconomy(economy, {kind: 'buy', offerId: 'pet|tavern-cat', quantity: 1}, 'receipt-1');
  tradeEconomy(economy, {kind: 'buy', offerId: 'pet|hound', quantity: 1}, 'receipt-2');
  assert.deepEqual(economy.items.map(item => [item.pet, Boolean(item.petOut)]), [['tavern-cat', true], ['hound', false]]);
  assert.throws(() => tradeEconomy(economy, {kind: 'buy', offerId: 'pet|hound', quantity: 1}, 'receipt-3'), /already yours/);
  assert.equal(resaleOffer(economy.items[0]), null);
  const owner = hero({items: economy.items}), battle = fight(owner);
  assert.equal(petOut(owner), 'tavern-cat');
  callPet(battle, owner, 'hound');
  assert.equal(petOut(owner), 'hound');
  callPet(battle, owner, null);
  assert.equal(petOut(owner), null);
  assert.deepEqual(petsOf(owner), ['tavern-cat', 'hound']);
  assert.throws(() => callPet(battle, owner, 'magpie'), /not yours/);
  assert.throws(() => dropItems(battle, owner, {items: [{key: 'pet|hound', quantity: 1}]}), /left behind/);
}

// ---- A companion pet is never a creature: it is drawn behind its owner and takes no square.
{
  const owner = hero(), battle = fight(owner, foe());
  adoptPet(owner, 'glow-moth');
  const memory = new Map(), first = petFigures(battle, map, memory)[0];
  assert.equal(first.decor, true);
  owner.x = 4;
  const [moth] = petFigures(battle, map, memory);
  assert.deepEqual([moth.x, moth.y], [3, 3], 'It takes the square its owner left.');
  assert.ok(looseLights(battle, map).some(light => light.holder === owner.id && light.bright === 10));
  startInitiative(battle, () => .5, null, map);
  assert.equal(battle.actors.length, 2, 'No creature joins the fight.');
  assert.ok(canStand(battle, battle.actors[1], 3, 3, map));
  assert.throws(() => callPet(battle, owner, null), /between fights/);
}

// ---- A fighting pet joins beside its owner, acts right after them, and leaves when the fight ends.
{
  const owner = hero(), enemy = foe(), battle = fight(owner, enemy);
  adoptPet(owner, 'red-wyrmling');
  startInitiative(battle, () => .5, null, map);
  const pet = battle.actors.find(actor => actor.petKind);
  assert.ok(pet && pet.summoner === owner.id && pet.side === 'party');
  assert.equal(battle.order[battle.order.indexOf(owner.id) + 1], pet.id);
  assert.equal(pet.maxHp, petStats(PETS['red-wyrmling'], 5).hp);
  assert.deepEqual(battle.encounterParticipants, [owner.id]);
  endTurn(battle, () => .5);
  assert.equal(currentActor(battle).id, pet.id);
  const before = enemy.hp;
  Object.assign(enemy, {x: pet.x + 1, y: pet.y});
  castSpell(battle, pet, null, {key: 'exhale dragons breath', name: 'Dragon’s Breath', level: 0, edition: '2014'}, 0,
    {square: {x: enemy.x, y: enemy.y}, map}, () => .1);
  assert.ok(enemy.hp < before, 'Fire breath burns.');
  assert.ok(!pet.conditions.some(effect => effect.name === 'Dragon’s Breath'), 'The breath is spent.');
  pet.hp -= 4;
  endInitiative(battle);
  assert.ok(!battle.actors.some(actor => actor.petKind));
  assert.equal(owner.petHurt, 4);
  startInitiative(battle, () => .5, null, map);
  const again = battle.actors.find(actor => actor.petKind);
  assert.equal(again.hp, again.maxHp - 4);
  again.hp = 0; again.dead = true;
  endInitiative(battle);
  assert.equal(owner.petDown, true);
  startInitiative(battle, () => .5, null, map);
  assert.ok(!battle.actors.some(actor => actor.petKind), 'Too hurt to fight until a rest.');
  endInitiative(battle);
  restParty(battle);
  assert.equal(owner.petDown, undefined);
}

// ---- Befriending in a delve: the price is paid once, and a young hero is turned away.
{
  let floor;
  for (let seed = 1; seed < 400 && !floor; seed++) {
    const made = generateFloor({theme: keep, seed, levels: [3, 3, 3]});
    if (made.fixtures.some(fixture => fixture.kind === 'stray' && fixture.pet === 'faerie-dragon')) floor = made;
  }
  const stray = floor.fixtures.find(fixture => fixture.kind === 'stray');
  const delve = {key: 'd', module: 'Delve', cols: floor.cols, rows: floor.rows, cells: [], pixel: floor};
  const young = hero({level: 2, x: stray.x, y: stray.z + 1, items: [{name: 'Rations (1 day)', quantity: 2}]});
  const battle = fight(young);
  assert.equal(fixtureCard(battle, delve, young).actions.length, 0);
  assert.throws(() => useFixture(battle, delve, young, stray.id, 'befriend'), /level 3/);
  young.level = 3;
  useFixture(battle, delve, young, stray.id, 'befriend');
  assert.equal(petOut(young), 'faerie-dragon');
  assert.equal(young.items.find(item => item.name === 'Rations (1 day)').quantity, 1);
  assert.throws(() => useFixture(battle, delve, young, stray.id, 'befriend'), /already gone/);
  assert.ok(!petFigures(battle, delve, new Map()).some(figure => figure.stray));
}
// ---- Eggs: only a lord's chest holds one, about one time in five, and the rest of the chest is unchanged.
const chests = seed => chestMarkers({seed, step: 0, chests: [{id: 'lord', boss: true, x: 3, z: 4, gp: 50, level: 3}, {id: 'plain', x: 9, z: 9, gp: 5, level: 3}]});
let lucky;
{
  let found = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const [lord, plain] = chests(seed), eggs = lord.items.filter(item => item.egg);
    assert.ok(!plain.items.some(item => item.egg) && !plain.eggChance);
    assert.deepEqual(lord.items.filter(item => !item.egg), rollChest({level: 3, grade: 'lord', step: 0, random: seeded(seed * 31)}).items);
    if (eggs.length) { found++; lucky ??= seed; assert.equal(drawnFrom(lord).at(-1).name, 'Speckled egg'); }
  }
  assert.ok(found > 150 && found < 260, 'Eggs in ' + found + ' of 1000 lord chests.');
  assert.equal(chestChances(chests(1)[0]).at(-1).chance, '20%');
}

// ---- Opening, carrying through won delves, and hatching.
{
  const owner = hero({items: [], currency: {}}), battle = fight(owner);
  const floor = {chests: [], foes: []}, delve = {key: 'delve-run1', module: 'Delve', cols: 14, rows: 14, cells: [], pixel: floor};
  const marker = {...chests(lucky)[0], x: 4, y: 3};
  battle.markers = [marker];
  battle.story = {delveRun: {id: 'run1'}};
  openChest(battle, owner, marker, delve);
  const [egg] = eggsOf(owner);
  assert.ok(egg.instanceId && egg.delveLoot === 'run1');
  assert.throws(() => dropItems(battle, owner, {items: [{key: egg.instanceId, quantity: 1}]}), /left behind/);
  const eggEntry = () => buildActionBar(owner, battle, []).find(entry => entry.actionId === 'hatch');
  assert.match(entryReason(owner, battle, eggEntry(), true), /once you get out/);

  const run = (id, status) => { battle.story.delveRun = {id}; finishDelve(battle, {...delve, key: 'delve-' + id}, status); };
  // The delve it was found on does not count, and the payout hands it over.
  finishDelve(battle, delve, 'cleared');
  const paid = battle.story.delveRun.result && battle.story.delveRun.payout[owner.id].items.find(item => item.egg);
  assert.equal(paid.egg.wins, 0);
  owner.items.push(structuredClone(paid));
  assert.throws(() => hatchPet(battle, owner, paid.instanceId, {}), /not ready/);
  run('run2', 'withdrawn');
  run('run3', 'defeated');
  assert.equal(eggsOf(owner)[0].egg.wins, 0, 'Only won delves count.');
  for (let i = 1; i <= EGG_WINS; i++) {
    assert.match(entryReason(owner, battle, eggEntry(), true), /more won delve/);
    const revision = owner.rewardsRevision ?? 0;
    run('won' + i, i === 2 ? 'spoils' : 'cleared');
    assert.equal(eggsOf(owner)[0].egg.wins, i);
    assert.ok(owner.rewardsRevision > revision, 'The sheet is told to save.');
  }
  assert.ok(eggReady(eggsOf(owner)[0]));
  assert.equal(entryReason(owner, battle, eggEntry(), true), '');
  assert.ok(battle.log.some(line => line.includes('ready to hatch')));

  const art = cleanPixelArt(petDrawing('faerie-dragon'));
  assert.ok(art, 'The starting shapes are drawings the editor accepts.');
  const design = {name: '  Bis<cuit>  ', art, gift: 'breath', element: 'cold', floats: true};
  assert.throws(() => hatchPet(battle, owner, paid.instanceId, {...design, name: ' '}), /name/);
  assert.throws(() => hatchPet(battle, owner, paid.instanceId, {...design, gift: 'gold'}), /what your pet can do/);
  assert.throws(() => hatchPet(battle, owner, paid.instanceId, {...design, art: undefined}), /Draw/);
  adoptPet(owner, 'tavern-cat');
  const id = hatchPet(battle, owner, paid.instanceId, design);
  assert.equal(petOut(owner), id, 'The hatchling walks with its owner at once.');
  assert.equal(petById(owner, id).name, 'Biscuit');
  assert.equal(eggsOf(owner).length, 0);
  assert.equal(buildActionBar(owner, battle, []).filter(entry => entry.actionId === 'pet').length, 2);
  assert.equal(petName('a'.repeat(80)).length, 24);

  const [follower] = petFigures(battle, map, new Map());
  assert.ok(follower.pixelArt === petById(owner, id).art && follower.pixelSprite === 'custom');

  // A breath pet fights with the element it was given.
  const enemy = foe();
  battle.actors.push(enemy);
  startInitiative(battle, () => .5, null, map);
  const pet = battle.actors.find(actor => actor.petKind);
  assert.equal(pet.name, 'Biscuit');
  assert.equal(pet.pixelArt, petById(owner, id).art);
  assert.equal(partyPixelSprite(pet), 'custom', 'The fight draws the drawing, not a stock hero.');
  assert.equal(pet.flySpeed, 60);
  assert.deepEqual(pet.immune, ['cold']);
  assert.equal(pet.conditions.find(effect => effect.name === 'Dragon’s Breath').label, 'Cold Breath');
  endInitiative(battle);
  callPet(battle, owner, 'tavern-cat');
  assert.ok(hasPet(owner, 'tavern-cat'));
}

// ---- A hatched helper gives the same knack as the tavern pet, and a hatched fighter can simply bite.
{
  const egg = {name: 'Speckled egg', reference: 'pet|egg', egg: {wins: EGG_WINS}, instanceId: 'egg:one', quantity: 1};
  const art = cleanPixelArt(petDrawing('hound'));
  const helper = hero({items: [structuredClone(egg)]}), battle = fight(helper, foe());
  hatchPet(battle, helper, 'egg:one', {name: 'Lamp', art, gift: 'glow-moth'});
  assert.ok(hasPet(helper, 'glow-moth') && looseLights(battle, map).some(light => light.holder === helper.id));
  startInitiative(battle, () => .5, null, map);
  assert.equal(battle.actors.length, 2);
  const biter = hero({items: [structuredClone(egg)]}), other = fight(biter, foe());
  hatchPet(other, biter, 'egg:one', {name: 'Nip', art, gift: 'bite'});
  startInitiative(other, () => .5, null, map);
  const pet = other.actors.find(actor => actor.petKind);
  assert.equal(pet.attacks[0].damage, '2d8+2');
  assert.ok(!pet.flySpeed && !pet.conditions?.length);
}

assert.ok(Object.values(PETS).every(pet => pet.name && pet.perk && (pet.price || pet.offer)));
console.log('pets ok');
