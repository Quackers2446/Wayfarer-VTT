// The item library: what the importer built, and that items do in play what they declare.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

globalThis.fetch = async path => new Response(await readFile(new URL('../dist/' + path, import.meta.url)));
const {loadRules} = await import('../dist/rules-library.mjs');
const {createMagicItem, loadMagicItems, magicItemEntries} = await import('../dist/magic-library.mjs');
const {effectsOf, wondrousBoost, wondrousMods, wondrousRiders, wondrousSpells, createGift, itemDarkvision, bracersAC} = await import('../dist/wondrous-items.mjs');
const {manageMagicItem, gearBonus} = await import('../dist/magic-inventory.mjs');
const {healingItems} = await import('../dist/character-sync.mjs');
const {drinkPotion, spellHasAutomation, spellcastingScores} = await import('../dist/combat.mjs');
const {modsOf} = await import('../dist/conditions.mjs');
const {equippedAttacks, darkvisionRange} = await import('../dist/equipment.mjs');
const {itemProblems, itemToSheetEntry, homebrewId} = await import('../dist/homebrew-schema.mjs');
const {itemSpellGrants} = await import('../dist/weapon-effects.mjs');
const {rollChest, seeded} = await import('../dist/delve-loot.mjs');
const {findableItems} = await import('../dist/magic-findable.mjs');
await loadRules();
await loadMagicItems();

const hero = (items = [], extra = {}) => ({id: 'h', name: 'Hero', side: 'party', level: 5, hp: 30, maxHp: 40, speed: 30, proficiency: 3,
  ability: {str: 1, dex: 2, con: 1, int: 0, wis: 0, cha: 3}, items, conditions: [], resources: {}, ...extra});
// Puts an item in a hero's pack, attuned and on.
const wearing = (name, extra) => {
  const item = createMagicItem(name, 'i-' + name);
  assert.ok(item, name + ' is in the library');
  const actor = hero([item], extra);
  if (item.attunement) item.attunedBy = actor.id;
  manageMagicItem(actor, item.instanceId.toLowerCase(), 'equip');
  return actor;
};

test('worn items change the numbers', () => {
  const protection = wearing('Cloak of Protection');
  assert.equal(gearBonus(protection, 'ac'), 1);
  assert.equal(gearBonus(protection, 'saves'), 1);
  assert.deepEqual(modsOf(wearing('Ring of Cold Resistance')).resist, ['cold']);
  assert.equal(wondrousBoost(wearing('Belt of Storm Giant Strength'), 'str'), 8);
  assert.equal(darkvisionRange(wearing('Goggles of Night')), 60);
  assert.equal(itemDarkvision(wearing('Goggles of Night'), 60), 120);
});

test('an unattuned or unworn item does nothing', () => {
  const ring = createMagicItem('Ring of Cold Resistance', 'r');
  const actor = hero([ring]);
  assert.deepEqual(wondrousMods(actor), []);
  ring.attunedBy = actor.id;
  assert.deepEqual(wondrousMods(actor), []);
  assert.throws(() => manageMagicItem(hero([createMagicItem('Ring of Cold Resistance', 'r')]), 'r', 'equip'), /Attune/);
});

test('spell bonuses reach the caster', () => {
  const caster = wearing('+2 Rod of the Pact Keeper', {classRules: {levels: {Warlock: 5}}});
  const {spellAttack, spellDC} = spellcastingScores(caster, {castingAbility: 'cha'});
  assert.equal(spellAttack, 8);
  assert.equal(spellDC, 16);
});

test('a wand spends its charges on the spells it declares', () => {
  const actor = wearing('Wand of Web');
  const {spells, resources} = wondrousSpells(actor);
  assert.deepEqual(spells.map(spell => spell.name), ['Web']);
  assert.equal(spells[0].castUsage.crumbles, true);
  assert.equal(resources[spells[0].castUsage.resource].maximum, 7);
});

test('named enchantments are made on the chosen weapon', () => {
  const sword = createMagicItem('Flame Tongue Greatsword', 's');
  assert.equal(sword.baseWeapon, 'Greatsword');
  const weapon = {wondrous: sword.wondrous, itemRiders: effectsOf(sword).riders};
  assert.deepEqual(wondrousRiders({}, weapon, {}), []);
  assert.equal(wondrousRiders({flameLit: true}, weapon, {})[0].formula, '2d6');
  const slayer = createMagicItem('Dragon Slayer Longsword', 'd');
  const riders = target => wondrousRiders({}, {itemRiders: slayer.effects.riders}, target).length;
  assert.equal(riders({creatureType: 'dragon'}), 1);
  assert.equal(riders({creatureType: 'humanoid'}), 0);
  const armor = createMagicItem('Plate Armor of Fire Resistance', 'a');
  assert.equal(armor.baseArmor, 'Plate Armor');
});

test('potions can be drunk for what they say', () => {
  const potion = createMagicItem('Potion of Speed', 'p');
  const actor = hero([potion], {x: 0, y: 0});
  actor.potions = healingItems(actor.items);
  assert.equal(actor.potions.length, 1);
  const battle = {actors: [actor], round: 0, elapsed: 0, log: []};
  drinkPotion(battle, actor, actor.potions[0]);
  assert.equal(modsOf(actor).speedMultiplier, 2);
  const giant = hero([createMagicItem('Potion of Fire Giant Strength', 'g')], {x: 0, y: 0});
  giant.potions = healingItems(giant.items);
  drinkPotion({actors: [giant], round: 0, elapsed: 0, log: []}, giant, giant.potions[0]);
  assert.equal(wondrousBoost(giant, 'str'), 6);
});

test('what the game cannot run stays written on the item', () => {
  const armor = createMagicItem('Red Dragon Scale Mail', 'm');
  assert.ok(armor.manual.some(line => /dragon/i.test(line)));
  assert.ok(!armor.manual.some(line => /bonus to AC|resistance/i.test(line)), 'what the game applies is not left to the table');
  assert.equal(armor.baseArmor, 'Scale Mail');
  const ring = createMagicItem('Ring of Fire Elemental Command', 'e');
  assert.equal(ring.effects?.immune, undefined);
  assert.equal(createMagicItem('Ring of Jumping', 'j').effects?.spells, undefined);
  assert.equal(createMagicItem('Potion of Animal Friendship', 'f').effects?.spells, undefined);
  const cursed = createMagicItem('Armor of Vulnerability (Piercing)', 'v');
  assert.deepEqual(cursed.effects.vulnerable, ['bludgeoning', 'slashing']);
});

test('every automated spell in the library is one the game can cast', async () => {
  const {items, variants} = JSON.parse(await readFile(new URL('../dist/magic-items.json', import.meta.url)));
  for (const item of [...items, ...variants]) for (const spell of item.effects?.spells ?? []) {
    assert.ok(spellHasAutomation({...spell, source: 'PHB', edition: '2014'}), item.name + ': ' + spell.name);
    assert.ok(spell.atWill || spell.uses || item.effects.charges?.max >= spell.cost, item.name + ': ' + spell.name + ' has a way to be paid for');
  }
  assert.ok(magicItemEntries().length > 400);
});

test('old copies of the hand-made items still work', () => {
  const old = createGift('amulet-of-health', 'a');
  delete old.effects;
  old.attunedBy = 'h';
  old.equippedBy = 'h';
  assert.equal(wondrousBoost(hero([old]), 'con'), 3);
  const bracers = createGift('bracers-of-defense', 'b');
  Object.assign(bracers, {attunedBy: 'h', equippedBy: 'h'});
  assert.equal(bracersAC(hero([bracers])), 2);
});

test('a homebrew magic item does what its form says', () => {
  const name = 'Ashen Circlet';
  const source = {id: homebrewId(name), name, kind: 'gear', weight: 0, note: '',
    magic: {rarity: 'rare', attunement: true, slot: 'head', ac: 1, spellDC: 2, str: 19, resist: ['fire'], stealth: true, charges: 3, recharge: '1d3'},
    spellGrants: [{reference: 'phb|fireball', uses: 0, rest: 'long', ability: 'cha', cost: 2, name: 'Fireball', level: 3}]};
  assert.deepEqual(itemProblems(source), []);
  const item = {...itemToSheetEntry(source), instanceId: 'c', attunedBy: 'h'};
  const actor = hero([item]);
  manageMagicItem(actor, 'c', 'equip');
  assert.equal(gearBonus(actor, 'ac'), 1);
  assert.equal(gearBonus(actor, 'spellDC'), 2);
  assert.equal(wondrousBoost(actor, 'str'), 3);
  assert.deepEqual(modsOf(actor).resist, ['fire']);
  const {spells, resources} = itemSpellGrants(actor);
  assert.equal(spells.length, 1);
  assert.equal(spells[0].castUsage.cost, 2);
  assert.equal(Object.values(resources)[0].maximum, 3);
  assert.ok(itemProblems({...source, magic: {...source.magic, charges: 1}}).length);
  assert.ok(itemProblems({...source, magic: {rarity: 'mythic'}}).length);
});

test('chests hand out automated library items, the same on every screen', () => {
  const names = new Set(findableItems.map(item => item.name));
  assert.ok(names.size >= 40);
  const draw = () => {
    const random = seeded(7), found = [];
    for (let chest = 0; chest < 600; chest++) found.push(...rollChest({level: 9, grade: 'lord', random}).items);
    return found.map(item => item.name);
  };
  const first = draw();
  assert.deepEqual(first, draw());
  assert.ok(first.some(name => names.has(name)), 'a library item turned up');
});
