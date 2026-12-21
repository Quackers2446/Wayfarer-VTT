// Items, gold and XP follow the account; linked taverns and expeditions also transfer injuries.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {partyActor} from '../dist/encounters.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {makeActor, newBattle} from '../dist/combat.mjs';
import {restParty} from '../dist/class-actions.mjs';
import {expeditionStateForParties} from '../dist/hub-quests.mjs';
import {applyReturnedTavernSupplies, tavernSupplyFingerprint} from '../dist/tavern-life.mjs';
import {addGold} from '../dist/coin-purse.mjs';
import {
  applyEconomy, applyReturnedTavernHealth, applyReturnedTavernResources,applyRoomVitals, economyOf, freshRoomVitals, mergeEconomy, reconcileEconomy, recordEconomy, recordTavernReturnHealth,recordTavernReturnResources, syncActorEconomy,
} from '../dist/character-sync.mjs';

globalThis.fetch = async (path) => new Response(await readFile(new URL('../dist/' + path, import.meta.url)));
await loadRules();

const sheet = (extra = {}) => ({
  id: 'mira', name: 'Mira', characterClass: 'Wizard', level: 5, species: 'Elf', background: 'Sage',
  hp: 30, maxHp: 30, ac: 13, speed: '30', proficiency: 3, xp: 6500,
  abilities: [['STR', 8], ['DEX', 14], ['CON', 12], ['INT', 18], ['WIS', 12], ['CHA', 10]]
    .map(([abbr, score]) => ({abbr, score, modifier: Math.floor((score - 10) / 2), save: null})),
  skills: [], spells: [], attacks: [], currency: {gp: 50, sp: 4},
  items: [{name: 'Rope', quantity: 1}, {name: 'Potion of Healing', quantity: 2}],
  spellSlots: {1: {current: 4, maximum: 4}, 2: {current: 3, maximum: 3}}, ...extra,
});
const qty = (list, name) => list.find(item => item.name === name)?.quantity ?? 0;

assert.deepEqual(addGold(undefined, 3), {gp:3}, 'a character without a purse can receive gold');
assert.deepEqual(addGold({gp:'10', sp:4, pp:2}, 7), {gp:17, sp:4, pp:2});
for (const amount of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) assert.throws(() => addGold({gp:3}, amount));
{
  const record=sheet(), token=partyActor(record);
  token.currency=addGold(token.currency, 7);
  record.currency=addGold(record.currency, 3);
  syncActorEconomy(token,record);
  assert.deepEqual(token.currency, {gp:60, sp:4});
  assert.deepEqual(record.currency, token.currency, 'separate room and library additions merge once each');
  syncActorEconomy(token,record);
  assert.equal(token.currency.gp,60);
}

// ── three-way economy merge ──
const base = economyOf({items: [{name: 'Rope', quantity: 1}, {name: 'Torch', quantity: 3}], currency: {gp: 50}, xp: 100});
const room = economyOf({items: [{name: 'Rope', quantity: 1}, {name: 'Torch', quantity: 1}, {name: 'Gem', quantity: 1}], currency: {gp: 70}, xp: 250});
const spent = economyOf({items: [{name: 'Rope', quantity: 1}, {name: 'Torch', quantity: 3}, {name: 'Potion', quantity: 1}], currency: {gp: 35}, xp: 100});
const merged = mergeEconomy(base, room, spent);
assert.equal(qty(merged.items, 'Torch'), 1, 'torches burned in the room stay burned');
assert.equal(qty(merged.items, 'Gem'), 1, 'loot from the room is kept');
assert.equal(qty(merged.items, 'Potion'), 1, 'a purchase elsewhere is kept');
assert.equal(merged.currency.gp, 55, '50 + 20 earned here - 15 spent there');
assert.equal(merged.xp, 250);
assert.deepEqual(mergeEconomy(base, spent, spent), spent, 'identical sides never double-apply');
const empty = mergeEconomy(base, economyOf({items: [{name: 'Torch', quantity: 3}], currency: {gp: 50}, xp: 100}), economyOf({items: [{name: 'Rope', quantity: 1}], currency: {gp: 50}, xp: 100}));
assert.equal(qty(empty.items, 'Torch'), 0, 'torches used up on one side are gone on both');
assert.equal(qty(empty.items, 'Rope'), 0, 'so is a rope used up on the other');
assert.equal(mergeEconomy(null, room, spent).currency.gp, 70, 'a room with no base keeps the larger purse instead of adding both');

// Whichever side did not change adopts the other side's value.
const baseOnly = reconcileEconomy(base, base, spent);
assert.deepEqual([baseOnly.roomChanged, baseOnly.recordChanged], [true, false]);
const roomOnly = reconcileEconomy(base, room, base);
assert.deepEqual([roomOnly.roomChanged, roomOnly.recordChanged], [false, true]);
const stale = reconcileEconomy(base, room, room);
assert.deepEqual([stale.roomChanged, stale.recordChanged, stale.baseChanged], [false, false, true], 'a stale base is repaired without double counting');

// ── an actor and its account record ──
const record = sheet();
const hero = partyActor(record);
assert.deepEqual(hero.economyBase, recordEconomy(record), 'a fresh room starts in step with the record');
assert.equal(syncActorEconomy(hero, record, {dryRun: true}).actorChanged, false);
assert.equal(syncActorEconomy(hero, record).recordChanged, false);

// Loot and spending in the room reach the record, and not the other way round.
hero.currency.gp -= 20;
hero.items.push({name: 'Gem', quantity: 1});
hero.xp += 300;
hero.hp = 7; hero.slots[1].current = 0; hero.resources.arcaneRecovery = {current: 0};
assert.equal(syncActorEconomy(hero, record, {dryRun: true}).actorChanged, true);
assert.equal(record.currency.gp, 50, 'dry runs change nothing');
const pushed = syncActorEconomy(hero, record);
assert.equal(pushed.recordChanged, true);
assert.equal(record.currency.gp, 30);
assert.equal(qty(record.items, 'Gem'), 1);
assert.equal(record.xp, 6800);
assert.equal(record.hp, 30, 'room HP never reaches the record');
assert.equal(record.spellSlots[1].current, 4, 'room spell slots never reach the record');
assert.equal(record.resources?.arcaneRecovery, undefined);
assert.deepEqual(hero.economyBase, recordEconomy(record));

// A purchase made on the character sheet (or in another room) reaches the open room.
record.currency.gp += 100;
record.items.find(item => item.name === 'Potion of Healing').quantity = 5;
const pulled = syncActorEconomy(hero, record);
assert.equal(pulled.actorChanged, true);
assert.equal(hero.currency.gp, 130);
assert.equal(qty(hero.potions, 'Potion of Healing'), 5, 'the quick-use potion view follows the items');
assert.equal(hero.hp, 7, 'record changes do not touch room HP');
assert.equal(hero.slots[1].current, 0);

// Both sides changed at once: nothing is lost.
hero.currency.gp -= 30;
record.currency.gp -= 10;
record.xp += 50;
syncActorEconomy(hero, record);
assert.equal(hero.currency.gp, 90);
assert.equal(record.currency.gp, 90);
assert.equal(hero.xp, record.xp);
assert.equal(syncActorEconomy(hero, record, {dryRun: true}).actorChanged, false, 'once merged there is nothing left to do');

// A sheet-edited XP total stays an edit.
const edited = sheet({sheetEdits: {xp: 7000}});
assert.equal(recordEconomy(edited).xp, 7000);
const editedHero = partyActor(edited);
editedHero.xp += 10;
syncActorEconomy(editedHero, edited);
assert.equal(edited.sheetEdits.xp, 7010);

// A legacy room (no base yet) adopts the record without losing either side.
const legacy = partyActor(sheet());
delete legacy.economyBase;
legacy.items.push({name: 'Gem', quantity: 1});
const legacyRecord = sheet();
syncActorEconomy(legacy, legacyRecord);
assert.ok(legacy.economyBase);
assert.equal(qty(legacyRecord.items, 'Gem'), 1);
assert.equal(qty(legacy.items, 'Rope'), 1);

// Another account's character is not ours to write.
assert.equal(syncActorEconomy(hero, null).actorChanged, false);

// ── in-room edits stay in the room ──
const edit = partyActor(sheet());
edit.hp = 3;
applyRoomVitals(edit, {hp: 99, tempHp: 4, slots: {1: {current: 9, maximum: 5}, 3: {current: 1, maximum: 2}}});
assert.equal(edit.hp, 30, 'HP is capped at the maximum');
assert.equal(edit.tempHp, 4);
assert.deepEqual(edit.slots[1], {current: 5, maximum: 5});
assert.deepEqual(edit.slots[3], {current: 1, maximum: 2});
edit.hp = 0; edit.stable = true; edit.failures = 2;
applyRoomVitals(edit, {hp: 5});
assert.deepEqual([edit.hp, edit.stable, edit.failures], [5, false, 0], 'healing from the sheet clears death saves');

// ── rests are per room ──
const tavern = newBattle();
const tavernHero = Object.assign(partyActor(sheet()), {partyId: 'party-1'});
tavernHero.hp = 4; tavernHero.slots[1].current = 0; tavernHero.x = tavernHero.y = 2;
tavern.actors.push(tavernHero);
restParty(tavern, false, {advance: false});
assert.equal(tavern.rest.shortUsed, 1);
const plan = {mode: 'separate', id: 'expedition-1', partyIds: ['party-1']};
const departure = expeditionStateForParties({battle: tavern, currentMap: {key: 'hub'}}, plan);
const expeditionHero = departure.battle.actors[0];
assert.equal(departure.battle.rest, undefined, 'the expedition has its own short-rest count');
assert.equal(tavern.rest.shortUsed, 1, 'the tavern keeps its count');
assert.equal(expeditionHero.hp, tavernHero.hp, 'departing carries current HP into the expedition');
assert.equal(expeditionHero.slots[1].current, 0, 'departing carries spent slots into the expedition');
assert.equal(tavernHero.slots[1].current, 0, 'departing did not refill the tavern hero');
assert.deepEqual(expeditionHero.economyBase, tavernHero.economyBase, 'items and gold go with the character');
assert.equal(qty(expeditionHero.items, 'Rope'), 1);
const tavernHp = tavernHero.hp;
assert.ok(tavernHp < tavernHero.maxHp, 'starting the expedition did not heal the tavern hero');

// A long rest in the expedition does not refresh the tavern.
expeditionHero.hp = 2; expeditionHero.slots[1].current = 0; expeditionHero.x = expeditionHero.y = 3;
const camp = departure.battle;
restParty(camp, true, {advance: false});
assert.equal(camp.rest.shortUsed, 0);
assert.equal(expeditionHero.hp, expeditionHero.maxHp);
assert.equal(expeditionHero.slots[1].current, expeditionHero.slots[1].maximum);
assert.equal(tavernHero.hp, tavernHp);
assert.equal(tavernHero.slots[1].current, 0);
assert.equal(tavern.rest.shortUsed, 1, 'the tavern still has its own count');

// Return injured, take a long rest, and carry that recovery back into the same adventure.
expeditionHero.hp = 7;
expeditionHero.slots[1].current=1;
expeditionHero.resources.secondWind={name:'Second Wind',current:0,maximum:1,rest:'short'};
expeditionHero.hitDiceSpent={8:2};
const campaignId = plan.id;
assert.equal(recordTavernReturnHealth(tavernHero, expeditionHero, campaignId, 5), true);
assert.equal(recordTavernReturnResources(tavernHero,expeditionHero,campaignId,5),true);
assert.equal(tavernHero.hp, 7);
assert.equal(tavernHero.slots[1].current,1);
assert.equal(tavernHero.resources.secondWind.current,0);
assert.deepEqual(tavernHero.hitDiceSpent,{8:2});
assert.equal(expeditionStateForParties({battle:tavern,currentMap:{key:'hub'}},plan).battle.actors[0].slots[1].current,1);
restParty(tavern, true, {advance: false});
assert.equal(tavernHero.hp, tavernHero.maxHp);
assert.equal(recordTavernReturnResources(tavernHero,expeditionHero,campaignId,6),false);
assert.equal(recordTavernReturnResources(tavernHero,{...expeditionHero,slots:{1:{current:0}}},campaignId,5),false);
assert.equal(tavernHero.slots[1].current,tavernHero.slots[1].maximum);
assert.equal(applyReturnedTavernResources(expeditionHero,tavernHero,campaignId),true);
assert.equal(expeditionHero.resources.secondWind.current,1);
assert.equal(expeditionHero.slots[1].current,expeditionHero.slots[1].maximum);
assert.equal(applyReturnedTavernResources(expeditionHero,tavernHero,campaignId),false);
assert.equal(recordTavernReturnHealth(tavernHero, expeditionHero, campaignId, 6), false);
assert.equal(recordTavernReturnHealth(tavernHero, {...expeditionHero,hp:3}, campaignId, 5), false);
assert.equal(tavernHero.hp, tavernHero.maxHp, 'a repeated or stale return does not undo a long rest');
assert.equal(applyReturnedTavernHealth(expeditionHero, tavernHero, campaignId), true);
assert.equal(expeditionHero.hp, expeditionHero.maxHp);
expeditionHero.hp = 7;
assert.equal(recordTavernReturnHealth(tavernHero, expeditionHero, campaignId, 8), true,
  'a new expedition visit can end at the same HP as a previous one');

Object.assign(expeditionHero,{hp:0,stable:false,successes:1,failures:2});
assert.equal(recordTavernReturnHealth(tavernHero, expeditionHero, campaignId, 9), true);
assert.deepEqual([tavernHero.hp,tavernHero.stable,tavernHero.successes,tavernHero.failures], [0,false,1,2]);

// freshRoomVitals clears temporary effects too.
const buffed = Object.assign(partyActor(sheet()), {aid: 5, maxHp: 35, hp: 12, conditions: [{name: 'Poisoned'}], failures: 1});
freshRoomVitals(buffed);
assert.deepEqual([buffed.maxHp, buffed.hp, buffed.conditions.length, buffed.failures, buffed.aid], [30, 30, 0, 0, undefined]);

// ── tavern supplies ──
// Items and gold arrive through the record. Supplies and returning HP sync independently.
const hubHero = makeActor({id: 'a', name: 'A', side: 'party', hp: 5, maxHp: 20, items: [{name: 'Torch', quantity: 2}], economyBase: {}});
const campaignHero = makeActor({id: 'a', name: 'A', side: 'party', hp: 5, maxHp: 20, items: [{name: 'Torch', quantity: 1}], economyBase: {}});
hubHero.tavernUpdate = 'u1';
hubHero.tavernCheckpoint = {campaignId: 'c1', update: undefined, fingerprint: await tavernSupplyFingerprint(campaignHero)};
assert.equal(await applyReturnedTavernSupplies(campaignHero, hubHero, 'c1'), false, 'record-synced heroes skip the tavern copy');
assert.equal(qty(campaignHero.items, 'Torch'), 1);
const oldHub = makeActor({id: 'b', name: 'B', side: 'party', hp: 20, maxHp: 20, items: [{name: 'Torch', quantity: 2}], tavernUpdate: 'u1'});
const oldCampaign = makeActor({id: 'b', name: 'B', side: 'party', hp: 3, maxHp: 20, items: [{name: 'Torch', quantity: 1}]});
oldHub.tavernCheckpoint = {campaignId: 'c1', update: undefined, fingerprint: await tavernSupplyFingerprint(oldCampaign, ['currency', 'items', 'potions', 'hp'])};
assert.equal(await applyReturnedTavernSupplies(oldCampaign, oldHub, 'c1'), true, 'checkpoints written before HP became room-local still match');
assert.equal(qty(oldCampaign.items, 'Torch'), 2);
assert.equal(oldCampaign.hp, 3, 'tavern supplies no longer carry HP into the expedition');

console.log('Character sync: items, gold and XP merge across rooms. Linked tavern trips preserve wounds and long-rest recovery.');
