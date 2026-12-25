// Moving items and coin between characters and the ground: dropping, and two-sided trades.
//
//  • Dropped goods become a `treasure` marker (a bag) on the actor's square. The existing loot flow
//    (`takeLoot` in world-interactions.mjs) is how anyone picks them up again.
//  • A trade lives in `battle.trades`. Each side sets what it gives (possibly nothing); the exchange
//    happens only once both sides have accepted the same offers, and any change un-accepts both.
import {actorIsUp, canTakeTurn, distanceFt, incapacitated, lineClear, log} from "./combat.mjs";
import {inventoryKey} from "./magic-inventory.mjs";
import {cleanLoadout} from "./loadout-state.mjs";
import {healingItems} from "./character-sync.mjs";

export const COIN_UNITS = Object.freeze(["cp", "sp", "ep", "gp", "pp"]);
export const TRADE_REACH_FT = 5;

const fail = message => { throw new Error(message); };
export const itemKey = inventoryKey;
const quantityOf = item => item?.quantity == null ? 1 : Math.max(0, Math.trunc(Number(item.quantity)) || 0);
const whole = value => Math.max(0, Math.trunc(Number(value)) || 0);

/** Clean an offer/drop request into `{items: [{key, quantity}], currency: {unit: n}}` with positive whole numbers only. */
export function normalizeBundle(bundle) {
  const merged = new Map();
  for (const entry of bundle?.items ?? []) {
    const key = String(entry?.key ?? itemKey(entry)), quantity = whole(entry?.quantity);
    if (key && quantity) merged.set(key, (merged.get(key) ?? 0) + quantity);
  }
  const currency = Object.fromEntries(COIN_UNITS.map(unit => [unit, whole(bundle?.currency?.[unit])]).filter(([, amount]) => amount));
  return {items: [...merged].map(([key, quantity]) => ({key, quantity})), currency};
}
export const bundleIsEmpty = bundle => !bundle.items.length && !Object.keys(bundle.currency).length;

/** Throw unless `actor` owns everything in the bundle. */
function assertOwns(actor, bundle) {
  for (const {key, quantity} of bundle.items) {
    const matches=(actor.items ?? []).filter(item=>itemKey(item)===key);
    if (matches.some(item=>item.curseBound && quantityOf(item)>0)) fail('The cursed sword snaps back into your hand.');
    const owned=matches.reduce((sum,item)=>sum+quantityOf(item),0);
    if (owned < quantity) fail(actor.name + " does not have " + quantity + " × " + (actor.items?.find(item => itemKey(item) === key)?.name ?? "that item") + ".");
  }
  for (const [unit, amount] of Object.entries(bundle.currency)) {
    if (whole(actor.currency?.[unit]) < amount) fail(actor.name + " does not have " + amount + " " + unit + ".");
  }
}

/** Take a (validated) bundle out of an actor's inventory; returns the full item records removed. */
function removeBundle(actor, bundle) {
  const taken = [];
  for (const {key, quantity} of bundle.items) {
    let remaining = quantity, template;
    for (const item of actor.items) {
      if (!remaining || itemKey(item) !== key) continue;
      const take = Math.min(remaining, quantityOf(item));
      template ??= item;
      item.quantity = quantityOf(item) - take;
      remaining -= take;
    }
    const item = {...structuredClone(template), quantity};
    delete item.attunedBy;
    delete item.equippedBy;
    delete item.equipmentOrigin;
    taken.push(item);
  }
  actor.items = actor.items.filter(item => item.quantity == null || item.quantity > 0);
  if (actor.loadout) actor.loadout=cleanLoadout(actor.loadout,actor.items);
  for (const [unit, amount] of Object.entries(bundle.currency)) actor.currency[unit] = whole(actor.currency[unit]) - amount;
  actor.potions = healingItems(actor.items);
  return {items: taken, currency: {...bundle.currency}};
}

function addToList(list, item) {
  const existing = list.find(entry => itemKey(entry) === itemKey(item));
  if (existing) existing.quantity = quantityOf(existing) + quantityOf(item);
  else list.push(structuredClone(item));
}

function receive(actor, goods) {
  actor.items ??= [];
  actor.currency ??= {};
  for (const item of goods.items) addToList(actor.items, item);
  for (const [unit, amount] of Object.entries(goods.currency)) actor.currency[unit] = whole(actor.currency[unit]) + amount;
  actor.potions = healingItems(actor.items);
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
}

const describe = goods => [
  ...goods.items.map(item => (quantityOf(item) > 1 ? quantityOf(item) + " × " : "") + item.name),
  ...Object.entries(goods.currency).map(([unit, amount]) => amount + " " + unit),
].join(", ");

function assertCanAct(battle, actor) {
  if (!actor || actor.side !== "party" || !actorIsUp(actor) || incapacitated(actor)) fail("Choose a conscious character.");
  if (battle.movement || battle.classReaction) fail("Resolve the pending reaction first.");
}

// ── dropping ──────────────────────────────────────────────────────────────

/** Leave items and/or coin on the actor's square. Dropping is free, but in combat it needs your turn. */
export function dropItems(battle, actor, request) {
  assertCanAct(battle, actor);
  if (battle.round && !canTakeTurn(battle, actor)) fail("Wait for this character’s turn.");
  if (actor.x == null || actor.y == null) fail(actor.name + " is not on the map.");
  const bundle = normalizeBundle(request);
  if (bundleIsEmpty(bundle)) fail("Choose something to drop.");
  assertOwns(actor, bundle);
  if (bundle.items.some(entry => actor.items?.some(item => (item.pet || item.egg) && inventoryKey(item) === entry.key))) fail("A pet or an egg will not be left behind.");
  const goods = removeBundle(actor, bundle);
  battle.markers ??= [];
  const sceneKey = actor.sceneKey;
  let bag = battle.markers.find(marker => marker.dropped && !marker.looted && marker.x === actor.x && marker.y === actor.y && Boolean(marker.onDeck) === Boolean(actor.onDeck) &&
    (marker.sceneKey ?? sceneKey) === sceneKey);
  if (!bag) {
    bag = {
      id: "drop:" + globalThis.crypto.randomUUID(), type: "treasure", name: "Dropped items", presentAs: "bag", dropped: true,
      detail: "Items left on the ground. Walk up and take them.", x: actor.x, y: actor.y, sceneKey, ...(actor.onDeck ? {onDeck: true} : {}),
      items: [], lootCurrency: {}, lootInitialized: true, looted: false,
    };
    battle.markers.push(bag);
  }
  for (const item of goods.items) addToList(bag.items, item);
  bag.lootCurrency ??= {};
  for (const [unit, amount] of Object.entries(goods.currency)) bag.lootCurrency[unit] = whole(bag.lootCurrency[unit]) + amount;
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
  log(battle, actor.name + " drops " + describe(goods) + ".");
  return bag;
}

/** A dropped bag disappears once everything in it has been taken. */
export function sweepDroppedBags(battle) {
  battle.markers = (battle.markers ?? []).filter(marker => !(marker.dropped && marker.looted));
}

// ── trading ───────────────────────────────────────────────────────────────

export const tradeFor = (battle, actorId) => (battle.trades ?? []).find(trade => trade.parties.includes(actorId)) ?? null;
export const tradePartner = (battle, trade, actorId) => battle.actors.find(actor => actor.id === trade.parties.find(id => id !== actorId));

/** Why a trade cannot go ahead right now, or "" when it can. */
export function tradeBlocker(battle, trade, map) {
  const [a, b] = trade.parties.map(id => battle.actors.find(actor => actor.id === id));
  if (!a || !b || a.dead || b.dead) return "One of the traders is gone.";
  if (battle.round) return "Finish combat before trading.";
  if (!actorIsUp(a) || !actorIsUp(b) || incapacitated(a) || incapacitated(b)) return "Both traders must be conscious.";
  if (a.x == null || b.x == null || distanceFt(a, b) > TRADE_REACH_FT || !lineClear(battle, a, b, map)) {
    return a.name + " and " + b.name + " must stand next to each other to trade.";
  }
  return "";
}

/** Remove trades that can no longer happen (someone walked away, combat began, a trader fell). */
export function pruneTrades(battle, map) {
  if (!battle.trades?.length) return;
  battle.trades = battle.trades.filter(trade => !tradeBlocker(battle, trade, map));
  if (!battle.trades.length) delete battle.trades;
}

export function startTrade(battle, actor, partner, map) {
  assertCanAct(battle, actor);
  if (!partner || partner.side !== "party" || partner.kennelAlly || partner.id === actor.id) fail("Choose another party member to trade with.");
  pruneTrades(battle, map);
  if (tradeFor(battle, actor.id)) fail(actor.name + " is already in a trade.");
  if (tradeFor(battle, partner.id)) fail(partner.name + " is already in a trade.");
  const trade = {id: "trade:" + globalThis.crypto.randomUUID(), parties: [actor.id, partner.id], offers: {[actor.id]: {items: [], currency: {}}, [partner.id]: {items: [], currency: {}}}, accepted: {[actor.id]: false, [partner.id]: false}, startedBy: actor.id};
  const blocked = tradeBlocker(battle, trade, map);
  if (blocked) fail(blocked);
  (battle.trades ??= []).push(trade);
  log(battle, actor.name + " offers to trade with " + partner.name + ".");
  return trade;
}

function openTrade(battle, actor, tradeId, map) {
  const trade = (battle.trades ?? []).find(entry => entry.id === tradeId && entry.parties.includes(actor.id));
  if (!trade) fail("This trade is no longer open.");
  const blocked = tradeBlocker(battle, trade, map);
  if (blocked) fail(blocked);
  return trade;
}

/** Set what `actor` gives. Changing an offer clears both players' acceptance. */
export function setTradeOffer(battle, actor, tradeId, request, map) {
  const trade = openTrade(battle, actor, tradeId, map);
  const bundle = normalizeBundle(request);
  assertOwns(actor, bundle);
  trade.offers[actor.id] = {
    items: bundle.items.map(({key, quantity}) => ({key, quantity, name: actor.items.find(item => itemKey(item) === key).name})),
    currency: bundle.currency,
  };
  for (const id of trade.parties) trade.accepted[id] = false;
  return trade;
}

export function cancelTrade(battle, actor, tradeId) {
  const trade = (battle.trades ?? []).find(entry => entry.id === tradeId && entry.parties.includes(actor.id));
  if (!trade) return;
  battle.trades = battle.trades.filter(entry => entry !== trade);
  if (!battle.trades.length) delete battle.trades;
  const partner = battle.actors.find(other => other.id === trade.parties.find(id => id !== actor.id));
  log(battle, actor.name + " calls off the trade" + (partner ? " with " + partner.name : "") + ".");
}

/**
 * Record `actor`'s acceptance (or withdraw it). When both have accepted, the exchange is made and
 * `{completed: true}` is returned.
 */
export function setTradeAccepted(battle, actor, tradeId, accepted, map) {
  const trade = openTrade(battle, actor, tradeId, map);
  const bundles = Object.fromEntries(trade.parties.map(id => [id, normalizeBundle(trade.offers[id])]));
  if (accepted && trade.parties.every(id => bundleIsEmpty(bundles[id]))) fail("Neither side is offering anything yet.");
  trade.accepted[actor.id] = Boolean(accepted);
  if (!accepted || !trade.parties.every(id => trade.accepted[id])) return {completed: false, trade};
  const [firstId, secondId] = trade.parties;
  const [first, second] = trade.parties.map(id => battle.actors.find(entry => entry.id === id));
  try {
    assertOwns(first, bundles[firstId]);
    assertOwns(second, bundles[secondId]);
  } catch (error) {
    for (const id of trade.parties) trade.accepted[id] = false;
    throw error;
  }
  const given = {[firstId]: removeBundle(first, bundles[firstId]), [secondId]: removeBundle(second, bundles[secondId])};
  receive(second, given[firstId]);
  receive(first, given[secondId]);
  battle.trades = battle.trades.filter(entry => entry !== trade);
  if (!battle.trades.length) delete battle.trades;
  const gave = (who, goods) => goods.items.length || Object.keys(goods.currency).length ? who.name + " gives " + describe(goods) : "";
  log(battle, "Trade complete: " + ([gave(first, given[firstId]), gave(second, given[secondId])].filter(Boolean).join("; ") || "nothing changed hands") + ".");
  return {completed: true, trade};
}
