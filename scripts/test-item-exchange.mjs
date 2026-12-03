// Dropping, picking up, and two-sided trades.
import assert from 'node:assert/strict';
import {makeActor, newBattle, startInitiative} from '../dist/combat.mjs';
import {dropItems, tradeFor, startTrade, setTradeOffer, setTradeAccepted, cancelTrade, pruneTrades, tradeBlocker} from '../dist/item-exchange.mjs';
import {takeLoot, lootContents} from '../dist/world-interactions.mjs';
import {commitRoomState, roomBattle} from '../dist/room-state.mjs';
import {syncActorEconomy, recordEconomy} from '../dist/character-sync.mjs';

const map = {cols: 40, rows: 25, width: 2800, height: 1750, size: 70, offsetX: 0, offsetY: 0, regions: []};
const qty = (list, name) => (list ?? []).find(item => item.name === name)?.quantity ?? 0;
const scene = () => {
  const battle = newBattle();
  const mira = makeActor({id: 'mira', name: 'Mira', side: 'party', hp: 20, maxHp: 20, x: 5, y: 5,
    items: [{name: 'Rope', quantity: 2}, {name: 'Potion of Healing', quantity: 3}, {name: 'Lantern', quantity: 1}], currency: {gp: 40, sp: 5}});
  const bram = makeActor({id: 'bram', name: 'Bram', side: 'party', hp: 20, maxHp: 20, x: 6, y: 5, items: [{name: 'Torch', quantity: 4}], currency: {gp: 10}});
  mira.potions = [{name: 'Potion of Healing', quantity: 3, formula: '2d4+2'}];
  battle.actors.push(mira, bram);
  return {battle, mira, bram};
};

// ── dropping and picking up ──
{
  const {battle, mira, bram} = scene();
  const bag = dropItems(battle, mira, {items: [{key: 'rope', quantity: 1}, {key: 'potion of healing', quantity: 3}], currency: {gp: 15}});
  assert.equal(qty(mira.items, 'Rope'), 1);
  assert.equal(qty(mira.items, 'Potion of Healing'), 0);
  assert.equal(mira.potions.length, 0, 'quick-use potions follow the inventory');
  assert.equal(mira.currency.gp, 25);
  assert.deepEqual([bag.x, bag.y, bag.type, bag.dropped], [5, 5, 'treasure', true]);
  assert.equal(qty(bag.items, 'Rope'), 1);
  assert.equal(bag.lootCurrency.gp, 15);

  dropItems(battle, mira, {items: [{key: 'rope', quantity: 1}]});
  assert.equal(battle.markers.length, 1, 'drops on the same square share one bag');
  assert.equal(qty(battle.markers[0].items, 'Rope'), 2);

  assert.throws(() => dropItems(battle, mira, {items: [{key: 'torch', quantity: 1}]}), /does not have/);
  assert.throws(() => dropItems(battle, mira, {items: [{key: 'lantern', quantity: 2}]}), /does not have/);
  assert.throws(() => dropItems(battle, mira, {}), /Choose something/);
  assert.throws(() => dropItems(battle, mira, {currency: {gp: 999}}), /does not have/);

  // Anyone beside the bag can take what is in it, one item at a time or everything.
  bram.x = 5; bram.y = 6;
  takeLoot(battle, bram, battle.markers[0], map, battle.markers[0].items.findIndex(item => item.name === 'Rope'));
  assert.equal(qty(bram.items, 'Rope'), 2);
  assert.equal(battle.markers.length, 1, 'the rest of the bag is still there');
  assert.equal(bram.currency.gp, 10);
  takeLoot(battle, bram, battle.markers[0], map);
  assert.equal(bram.currency.gp, 25);
  assert.equal(qty(bram.items, 'Potion of Healing'), 3);
  assert.equal(battle.markers.length, 0, 'an emptied bag disappears');
  assert.equal(lootContents({items: [], lootCurrency: {}}).items.length, 0);
}

// ── trading ──
{
  const {battle, mira, bram} = scene();
  const trade = startTrade(battle, mira, bram, map);
  assert.equal(tradeFor(battle, 'bram'), trade);
  assert.throws(() => startTrade(battle, bram, mira, map), /already in a trade/);

  // Nothing happens until both sides accept the same offers.
  assert.throws(() => setTradeAccepted(battle, mira, trade.id, true, map), /offering anything/);
  setTradeOffer(battle, mira, trade.id, {items: [{key: 'rope', quantity: 1}], currency: {gp: 10}}, map);
  setTradeOffer(battle, bram, trade.id, {items: [{key: 'torch', quantity: 2}]}, map);
  assert.equal(setTradeAccepted(battle, mira, trade.id, true, map).completed, false);
  assert.equal(qty(mira.items, 'Rope'), 2, 'one acceptance moves nothing');
  setTradeOffer(battle, bram, trade.id, {items: [{key: 'torch', quantity: 3}]}, map);
  assert.deepEqual(trade.accepted, {mira: false, bram: false}, 'changing an offer clears both acceptances');
  setTradeAccepted(battle, mira, trade.id, true, map);
  assert.equal(setTradeAccepted(battle, bram, trade.id, true, map).completed, true);
  assert.equal(qty(mira.items, 'Rope'), 1);
  assert.equal(qty(bram.items, 'Rope'), 1);
  assert.equal(qty(mira.items, 'Torch'), 3);
  assert.equal(qty(bram.items, 'Torch'), 1);
  assert.equal(mira.currency.gp, 30);
  assert.equal(bram.currency.gp, 20);
  assert.equal(battle.trades, undefined, 'a finished trade is removed');
  assert.match(battle.log.at(-1), /Trade complete: Mira gives .*Rope.*10 gp; Bram gives 3 × Torch/);
}

// A one-way gift needs both players to agree too.
{
  const {battle, mira, bram} = scene();
  const trade = startTrade(battle, mira, bram, map);
  setTradeOffer(battle, mira, trade.id, {items: [{key: 'potion of healing', quantity: 2}]}, map);
  setTradeAccepted(battle, mira, trade.id, true, map);
  assert.equal(qty(bram.items, 'Potion of Healing'), 0, 'the receiver has not agreed yet');
  assert.equal(setTradeAccepted(battle, bram, trade.id, true, map).completed, true);
  assert.equal(qty(mira.items, 'Potion of Healing'), 1);
  assert.equal(qty(bram.items, 'Potion of Healing'), 2);
  assert.deepEqual(bram.potions.map(potion => [potion.name, potion.quantity]), [['Potion of Healing', 2]]);
  assert.equal(mira.potions[0].quantity, 1);
  assert.equal(bram.currency.gp, 10, 'nothing else changed hands');
}

// Gold-only trade, and withdrawing acceptance.
{
  const {battle, mira, bram} = scene();
  const trade = startTrade(battle, bram, mira, map);
  setTradeOffer(battle, mira, trade.id, {currency: {gp: 5, sp: 5}}, map);
  setTradeAccepted(battle, bram, trade.id, true, map);
  setTradeAccepted(battle, bram, trade.id, false, map);
  assert.equal(setTradeAccepted(battle, mira, trade.id, true, map).completed, false);
  assert.equal(setTradeAccepted(battle, bram, trade.id, true, map).completed, true);
  assert.deepEqual([mira.currency.gp, mira.currency.sp, bram.currency.gp, bram.currency.sp], [35, 0, 15, 5]);
}

// Offers are checked again at the moment of the exchange.
{
  const {battle, mira, bram} = scene();
  const trade = startTrade(battle, mira, bram, map);
  setTradeOffer(battle, mira, trade.id, {items: [{key: 'lantern', quantity: 1}]}, map);
  setTradeAccepted(battle, mira, trade.id, true, map);
  dropItems(battle, mira, {items: [{key: 'lantern', quantity: 1}]});
  assert.throws(() => setTradeAccepted(battle, bram, trade.id, true, map), /does not have/);
  assert.deepEqual(trade.accepted, {mira: false, bram: false});
  assert.throws(() => setTradeOffer(battle, mira, trade.id, {items: [{key: 'rope', quantity: 9}]}, map), /does not have/);
  assert.throws(() => setTradeOffer(battle, {id: 'stranger', name: 'X', items: []}, trade.id, {}, map), /no longer open/);
}

// Traders must stay beside each other, out of combat; either can walk away or cancel.
{
  const {battle, mira, bram} = scene();
  bram.x = 9;
  assert.throws(() => startTrade(battle, mira, bram, map), /next to each other/);
  bram.x = 6;
  const trade = startTrade(battle, mira, bram, map);
  setTradeOffer(battle, mira, trade.id, {currency: {gp: 1}}, map);
  setTradeAccepted(battle, mira, trade.id, true, map);
  bram.x = 12;
  assert.match(tradeBlocker(battle, trade, map), /next to each other/);
  assert.throws(() => setTradeAccepted(battle, bram, trade.id, true, map), /next to each other/);
  pruneTrades(battle, map);
  assert.equal(battle.trades, undefined, 'a trade that fell apart is cleaned up');
  assert.equal(mira.currency.gp, 40);

  bram.x = 6;
  const again = startTrade(battle, mira, bram, map);
  cancelTrade(battle, bram, again.id);
  assert.equal(battle.trades, undefined);
  startTrade(battle, mira, bram, map);
  startInitiative(battle, () => .5);
  assert.match(tradeBlocker(battle, battle.trades[0], map), /Finish combat/);
  assert.throws(() => startTrade(battle, bram, mira, map), /already in a trade|Finish combat/);
}

// Unconscious or hostile creatures cannot trade.
{
  const {battle, mira, bram} = scene();
  bram.hp = 0;
  assert.throws(() => startTrade(battle, mira, bram, map), /conscious/);
  bram.hp = 20;
  const goblin = makeActor({id: 'g', name: 'Goblin', side: 'hostile', x: 4, y: 5});
  battle.actors.push(goblin);
  assert.throws(() => startTrade(battle, mira, goblin, map), /another party member/);
}

// ── saved with the room, and synced to each character's record ──
{
  const {battle, mira, bram} = scene();
  const trade = startTrade(battle, mira, bram, map);
  dropItems(battle, mira, {items: [{key: 'rope', quantity: 1}]});
  const state = commitRoomState({currentMap: map, battle: newBattle()}, map, battle, null);
  const reopened = roomBattle(state, state.currentMap);
  assert.equal(reopened.trades?.[0]?.id, trade.id, 'an open trade is saved with the room');
  assert.equal(reopened.markers.filter(marker => marker.dropped).length, 1, 'a dropped bag is saved with the room');

  const records = {mira: {id: 'mira', items: structuredClone(mira.items), currency: {...mira.currency}, xp: 0}, bram: {id: 'bram', items: structuredClone(bram.items), currency: {...bram.currency}, xp: 0}};
  mira.economyBase = recordEconomy(records.mira); bram.economyBase = recordEconomy(records.bram);
  setTradeOffer(battle, mira, trade.id, {items: [{key: 'lantern', quantity: 1}], currency: {gp: 10}}, map);
  setTradeAccepted(battle, mira, trade.id, true, map);
  setTradeAccepted(battle, bram, trade.id, true, map);
  syncActorEconomy(mira, records.mira); syncActorEconomy(bram, records.bram);
  assert.equal(qty(records.bram.items, 'Lantern'), 1, 'the receiver’s account record gets the item');
  assert.equal(qty(records.mira.items, 'Lantern'), 0);
  assert.equal(records.bram.currency.gp, 20);
  assert.equal(records.mira.currency.gp, 30);
}

console.log('Item exchange: drops become bags anyone can loot; trades need both players to accept and re-check what is offered.');
