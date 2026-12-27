import assert from 'node:assert/strict';
import {isChristmas} from '../dist/season.mjs';
import {classGifts, classGiftTable, createGift, ringLoad, ringOptions, storeInRing, wondrousCatalog} from '../dist/wondrous-items.mjs';
import {hadPresent, runSantaChoice, santaTalk} from '../dist/christmas.mjs';
import {applyDamage, armorClass, attackMode, rollStrike, castSpell, makeActor, newBattle, savingThrowProfile, speedOf, startInitiative, weaponAttackProfile} from '../dist/combat.mjs';
import {attunedGear, manageMagicItem} from '../dist/magic-inventory.mjs';
import {applyEquipmentChange, equippedAttacks, planEquipmentChange} from '../dist/equipment.mjs';
import {syncItemSpells} from '../dist/weapon-effects.mjs';
import {seedHubPatrons} from '../dist/hub-ambience.mjs';
import {performTavernChoice, tavernConversation} from '../dist/tavern-life.mjs';
import {driftwoodMap} from '../dist/driftwood-tavern.mjs';

globalThis.wayfarerSeason = undefined;
assert.ok(isChristmas(new Date(2026, 11, 1)) && isChristmas(new Date(2027, 0, 6)));
assert.ok(!isChristmas(new Date(2026, 10, 30)) && !isChristmas(new Date(2027, 0, 7)));
globalThis.wayfarerSeason = 'christmas';

const hero = (id, klass, extra = {}) => makeActor({id, name: id, side: 'party', level: 5, hp: 40, maxHp: 40, ac: 15, speed: 30, proficiency: 3, dex: 14,
  ability: {str: 2, dex: 2, con: 1, int: 3, wis: 0, cha: 0}, saves: {}, classRules: {levels: {[klass]: 5}, traits: []},
  x: 2, y: 2, items: [], spells: [], attacks: [], resources: {}, slots: {}, ...extra});
const give = (actor, id) => {
  const item = createGift(id);
  actor.items.push(item);
  if (item.attunement) {
    manageMagicItem(actor, item.instanceId, 'attune', {atSage: true});
    if (!item.weapon) manageMagicItem(actor, item.instanceId, 'equip');
  }
  syncItemSpells(actor);
  return actor.items.at(-1);
};
const wield = (actor, item, slot = 'mainHand') => {
  applyEquipmentChange(actor, planEquipmentChange(actor, {slot, item}));
  return equippedAttacks(actor).find(entry => entry.equipmentId);
};
const dice = value => () => value;
const map = {cols: 40, rows: 30, width: 800, height: 600, size: 20, offsetX: 0, offsetY: 0, regions: []};

// ---------- the sack ----------
assert.equal(Object.keys(classGiftTable).length, 13);
for (const [klass, ids] of Object.entries(classGiftTable)) {
  assert.equal(new Set(ids).size, 3, klass);
  for (const id of ids) assert.ok(wondrousCatalog[id], id);
  assert.deepEqual(classGifts(hero('h', klass)), ids, klass);
}

{
  const battle = newBattle(), fighter = hero('f', 'Fighter'), wizard = hero('w', 'Wizard');
  battle.actors = [fighter, wizard];
  assert.ok(santaTalk(battle, fighter).choices.some(choice => choice.id === 'santa-present'));
  runSantaChoice(battle, fighter, 'santa-present', dice(0));
  const got = fighter.items.at(-1);
  assert.equal(got.wondrous, 'belt-of-hill-giant-strength');
  assert.equal(got.attunedBy, 'f', 'a free slot attunes the present');
  assert.equal(savingThrowProfile(fighter, 'str').bonus, 5, 'Strength 21 on saves');
  assert.ok(hadPresent(fighter));
  assert.ok(!santaTalk(battle, fighter).choices.some(choice => choice.id === 'santa-present'));
  assert.throws(() => runSantaChoice(battle, fighter, 'santa-present'), /had your present/);
  delete fighter.santaGift;
  assert.ok(hadPresent(fighter), 'the present itself remembers');
  // Three full slots: the present waits in the pack.
  for (const id of ['amulet-of-health', 'ring-of-protection', 'boots-of-speed']) give(wizard, id);
  runSantaChoice(battle, wizard, 'santa-present', dice(0));
  assert.equal(wizard.items.at(-1).attunedBy, undefined);
  assert.equal(attunedGear(wizard).length, 3);
}

// ---------- wrapping ----------
{
  const battle = newBattle(), giver = hero('g', 'Bard', {items: [{name: 'Silver Locket', quantity: 2}]}), friend = hero('r', 'Rogue'), other = hero('o', 'Monk');
  battle.actors = [giver, friend, other];
  runSantaChoice(battle, giver, 'santa-for:r');
  const wrap = santaTalk(battle, giver).choices.find(choice => choice.id.startsWith('santa-wrap:'));
  runSantaChoice(battle, giver, wrap.id);
  assert.equal(giver.items[0].quantity, 1, 'one of the pair goes in the box');
  const [gift] = battle.story.christmas.gifts;
  assert.throws(() => runSantaChoice(battle, other, 'santa-open:' + gift.id), /no longer/);
  assert.ok(santaTalk(battle, friend).choices.some(choice => choice.id === 'santa-open:' + gift.id));
  runSantaChoice(battle, friend, 'santa-open:' + gift.id);
  assert.equal(friend.items[0].name, 'Silver Locket');
  assert.equal(battle.story.christmas.gifts.length, 0);
  runSantaChoice(battle, giver, 'santa-for:r');
  runSantaChoice(battle, giver, wrap.id);
  runSantaChoice(battle, giver, 'santa-return:' + battle.story.christmas.gifts[0].id);
  assert.equal(giver.items.reduce((sum, item) => sum + item.quantity, 0), 1, 'taken back');
  const worn = hero('x', 'Wizard');
  give(worn, 'ring-of-protection');
  battle.actors.push(worn);
  assert.ok(!santaTalk(battle, worn).choices.some(choice => choice.id.startsWith('santa-for:')), 'worn things stay on');
}

// ---------- the tavern ----------
{
  const battle = newBattle(), bard = hero('b', 'Bard', {x: 11, y: 2});
  bard.sceneKey = driftwoodMap.key;
  battle.actors = [bard];
  seedHubPatrons(driftwoodMap, battle);
  assert.ok(battle.actors.some(actor => actor.hubId === 'santa') && battle.actors.some(actor => actor.hubId === 'comet'));
  assert.ok(tavernConversation(battle, driftwoodMap, bard, 'santa').choices.some(choice => choice.id === 'santa-present'));
  const before = bard.tavernUpdate;
  performTavernChoice(battle, driftwoodMap, bard, 'santa', 'santa-present', 'Present', dice(.5));
  assert.ok(bard.items.some(item => item.wondrous === 'cloak-of-displacement'));
  assert.notEqual(bard.tavernUpdate, before);
  globalThis.wayfarerSeason = 'none';
  assert.equal(tavernConversation(battle, driftwoodMap, bard, 'santa'), null);
  seedHubPatrons(driftwoodMap, battle);
  assert.ok(!battle.actors.some(actor => ['santa', 'comet'].includes(actor.hubId)), 'they leave with the decorations');
  globalThis.wayfarerSeason = 'christmas';
}

// ---------- what the gifts do ----------
{
  const actor = hero('a', 'Artificer', {hp: 30});
  const amulet = give(actor, 'amulet-of-health');
  assert.deepEqual([actor.maxHp, actor.hp], [55, 45], 'Constitution 19 adds three a level');
  assert.equal(savingThrowProfile(actor, 'con').bonus, 4);
  manageMagicItem(actor, amulet.instanceId, 'unattune', {atSage: true});
  syncItemSpells(actor);
  assert.equal(actor.maxHp, 40);

  give(actor, 'ring-of-protection');
  assert.equal(armorClass(actor), 16);
  give(actor, 'bracers-of-defense');
  assert.equal(armorClass(actor), 18);
  const boots = give(actor, 'boots-of-speed');
  assert.equal(speedOf(actor), 30);
  actor.bootsOfSpeed = true;
  assert.equal(speedOf(actor), 60);
  assert.ok(boots);
}
{
  const battle = newBattle(), rogue = hero('r', 'Rogue'), foe = makeActor({id: 'e', name: 'Foe', side: 'enemy', hp: 30, maxHp: 30, x: 3, y: 2});
  battle.actors = [rogue, foe];
  give(rogue, 'cloak-of-displacement');
  assert.ok(attackMode(battle, foe, rogue, {}, false, 5).disadvantage);
  startInitiative(battle, dice(.5));
  applyDamage(battle, rogue, 3, 'slashing', false, dice(.5), foe);
  assert.ok(!attackMode(battle, foe, rogue, {}, false, 5).disadvantage, 'a hit stills the cloak');
}
{
  const barbarian = hero('b', 'Barbarian');
  const axe = give(barbarian, 'berserker-axe');
  assert.equal(barbarian.maxHp, 45);
  const swing = wield(barbarian, axe);
  assert.deepEqual([swing.damage, swing.type], ['1d12+3', 'slashing']);
  assert.throws(() => manageMagicItem(barbarian, barbarian.items[0].instanceId, 'unattune', {afterRest: true}), /curse/);
  const battle = newBattle(), near = hero('n', 'Cleric', {x: 3, y: 2}), far = makeActor({id: 'e', name: 'Far', side: 'enemy', hp: 30, maxHp: 30, ac: 10, x: 2, y: 4});
  battle.actors = [barbarian, near, far];
  startInitiative(battle, dice(.5));
  battle.turn = battle.order.indexOf(barbarian.id);
  barbarian.berserk = true;
  assert.throws(() => rollStrike(battle, barbarian, far, swing, {}, dice(.5)), /nearest creature/);
  assert.ok(weaponAttackProfile(battle, barbarian, far, {name: 'Club', bonus: 4, damage: '1d4'}).mode.disadvantage, 'the axe sulks');
}
{
  const paladin = hero('p', 'Paladin'), ghoul = makeActor({id: 'e', name: 'Ghoul', side: 'enemy', creatureType: 'undead', hp: 30, maxHp: 30, ac: 5, x: 3, y: 2});
  const mace = wield(paladin, give(paladin, 'mace-of-disruption'));
  const battle = newBattle();
  battle.actors = [paladin, ghoul];
  startInitiative(battle, dice(.5));
  battle.turn = battle.order.indexOf(paladin.id);
  let rolls = [.7];
  rollStrike(battle, paladin, ghoul, mace, {}, () => rolls.shift() ?? .05);
  assert.ok(ghoul.dead || ghoul.hp === 0, 'a wounded undead that fails its save is unmade');
}

// ---------- item magic ----------
const cast = (battle, caster, label, target, options = {}, random = dice(.5)) => {
  const spell = caster.spells.find(entry => entry.label === label);
  assert.ok(spell, label);
  return castSpell(battle, caster, target, spell, 0, options, random);
};
{
  const sorcerer = hero('s', 'Sorcerer'), foe = makeActor({id: 'e', name: 'Foe', side: 'enemy', hp: 99, maxHp: 99, x: 8, y: 2});
  give(sorcerer, 'wand-of-fireballs');
  assert.deepEqual(sorcerer.spells.map(spell => spell.label), ['Fireball · wand (1)', 'Fireball · wand (2)', 'Fireball · wand (3)']);
  const battle = newBattle();
  battle.actors = [sorcerer, foe];
  cast(battle, sorcerer, 'Fireball · wand (3)', null, {map, square: {x: 8, y: 2}});
  assert.equal(sorcerer.resources['wondrous:wand'].current, 4);
  assert.ok(foe.hp < 99);
}
{
  const cleric = hero('c', 'Cleric', {hp: 5});
  give(cleric, 'necklace-of-prayer-beads');
  const battle = newBattle();
  battle.actors = [cleric];
  cast(battle, cleric, 'Bead of Curing · Cure Wounds', cleric, {map});
  assert.ok(cleric.hp > 5);
  assert.throws(() => cast(battle, cleric, 'Bead of Curing · Cure Wounds', cleric, {map}), /expended/);
}
{
  const artificer = hero('t', 'Artificer', {slots: {1: {current: 2, maximum: 2}, 2: {current: 2, maximum: 2}},
    spells: [{name: 'Cure Wounds', key: 'cure wounds', reference: 'phb|cure wounds', level: 1, timing: 'action', prepared: true, edition: '2014'}]});
  give(artificer, 'ring-of-spell-storing');
  assert.equal(ringLoad(artificer), 3);
  assert.deepEqual(ringOptions(artificer).map(entry => entry.rank), [1]);
  storeInRing(artificer, 'phb|cure wounds');
  storeInRing(artificer, 'phb|cure wounds');
  syncItemSpells(artificer);
  assert.equal(ringLoad(artificer), 5);
  assert.equal(artificer.slots[1].current, 0);
  assert.deepEqual(ringOptions(artificer), [], 'the ring is full');
  const battle = newBattle();
  battle.actors = [artificer];
  cast(battle, artificer, 'Misty Step · ring', null, {map, square: {x: 5, y: 2}});
  assert.equal(artificer.x, 5);
  syncItemSpells(artificer);
  assert.ok(!artificer.spells.some(spell => spell.label === 'Misty Step · ring'), 'spent');
  assert.equal(ringLoad(artificer), 3);
}
{
  const druid = hero('d', 'Druid');
  give(druid, 'staff-of-the-woodlands');
  assert.equal(druid.spells.length, 6);
  const battle = newBattle();
  battle.actors = [druid];
  cast(battle, druid, 'Barkskin · staff (2)', druid, {map});
  assert.equal(druid.resources['wondrous:staff'].current, 8);
}

delete globalThis.wayfarerSeason;
console.log('test-christmas: ok');

// ---------- memories ----------
{
  const {MEMORY_ASK, christmasMemory, hasChristmasMemory} = await import('../dist/christmas-memories.mjs');
  const {HUB_PATRONS} = await import('../dist/hub-ambience.mjs');
  const {PEOPLE} = await import('../dist/wilds-map.mjs');
  const everyone = ['roseanne', 'henry', 'aneirin', 'gundren', 'eldeth', 'sarith', 'rook', 'sable', 'santa', 'comet', 'durnan', 'nella', 'bram',
    'threestrings', 'obaya', 'esvele', 'volo', 'cass', 'mira', 'torvin', 'pell', 'lirael', 'sister-bran', 'osric', ...PEOPLE.map(person => person.hubId)];
  for (const place of everyone) assert.ok(hasChristmasMemory(place) && christmasMemory(place).length > 80, place + ' remembers something');
  for (const patron of HUB_PATRONS) assert.ok(hasChristmasMemory(patron.hubId), patron.name + ' remembers something');
  assert.ok(!christmasMemory('roseanne').includes('bare'), 'no talk of heads before there are any');
  assert.ok(christmasMemory('roseanne', {heads: ['count']}).includes('bare'));

  globalThis.wayfarerSeason = 'christmas';
  const battle = newBattle();
  const visit = name => {
    const actor = hero('party:' + name, 'Fighter', {name});
    battle.actors = [actor];
    actor.sceneKey = driftwoodMap.key;
    seedHubPatrons(driftwoodMap, battle);
    const host = battle.actors.find(npc => npc.hubId === 'roseanne');
    Object.assign(actor, {x: host.x + 1, y: host.y});
    return actor;
  };
  const open = (actor, remembering) => tavernConversation(battle, driftwoodMap, actor, 'roseanne', undefined, remembering);
  const pick = (actor, id) => performTavernChoice(battle, driftwoodMap, actor, 'roseanne', id, id, dice(0));
  const guest = visit('Bryn'), greeting = open(guest).text;
  assert.equal(open(guest).choices[0].label, MEMORY_ASK, 'the memory is the first thing offered');
  pick(guest, 'ask:christmas');
  const telling = open(guest, true);
  assert.ok(telling.text.includes('Six fishermen'));
  assert.equal(telling.choices[0].label, 'Wish Mme Roseanne a merry Christmas');
  assert.ok(!telling.choices.some(choice => choice.id === 'ask:christmas'));
  assert.ok(battle.log.some(entry => /Six fishermen/.test(entry.text ?? entry)), 'the table hears it');
  assert.equal(open(guest).text, greeting, 'opening the talk again starts from the greeting');
  for (const place of everyone) assert.ok(!christmasMemory(place, {heads: ['count', 'mind'], home: true, present: true,
    errand: true, cask: 'done', tally: 'settled', bells: 'names', leads: {esvele: true}}).includes('” “'), place + ' speaks without a break between quotes');

  const meelit = visit('Meelit Wheatloaf');
  const heard = battle.log.length;
  pick(meelit, 'ask:christmas');
  assert.match(open(meelit, true).text, /heel of bread/, 'Meelit is told');
  assert.ok(!battle.log.slice(heard).some(entry => /heel of bread/.test(entry.text ?? entry)), 'privately');

  globalThis.wayfarerSeason = 'none';
  const later = visit('Bryn');
  assert.ok(!open(later, true).choices.some(choice => choice.id === 'ask:christmas' || choice.id === 'christmas-done'), 'gone after Twelfth Night');
  assert.ok(!open(later, true).text.includes('fishermen'));
  globalThis.wayfarerSeason = 'christmas';
}
console.log('Everyone has a Christmas memory, offered only in season.');

