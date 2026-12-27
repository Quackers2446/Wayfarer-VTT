// Which parts of a character belong to the account and which belong to a room.
//
//  • Account-wide ("economy"): inventory, their tavern chest, equipment slots, currency, XP. Every room the character joins sees the same
//    values; whatever happens in one room is merged into the character record and the others.
//  • Room-local ("vitals"): HP, temp HP, spell slots, class resources, conditions, death saves and
//    the party's short/long-rest counter. They live on the room's actor. Linked expeditions
//    explicitly transfer HP and death saves at the tavern. The account record stays separate.
//
// The economy merge is three-way. `actor.economyBase` is the last value room and record agreed on,
// so deltas (gold spent here, loot found there) combine instead of one side overwriting the other.
import {diceTerms} from "./dice-terms.mjs";
import {coinValues,copperBalance,spendCopper} from "./coin-purse.mjs";
import {inventoryKey} from "./magic-inventory.mjs";
import {ruleKey} from "./rules-library.mjs";
import {effectsOf} from "./wondrous-items.mjs";
import {characterLevel,xpAtLevel} from "./campaign-progression.mjs";
import {cleanJournal,mergeJournal} from "./journal.mjs";
import {cleanLoadout,equipmentSlots} from "./loadout-state.mjs";

/** Fields every room actor keeps in lockstep with the character record. */
export const economyFields = Object.freeze(["items", "currency", "xp", "loadout", "stash"]);
/** Fields that stay with the room, however the character is edited elsewhere. */
export const roomVitalFields = Object.freeze(["hp", "tempHp", "slots", "resources", "conditions", "successes", "failures", "stable", "hitDiceSpent"]);

const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const itemKey = inventoryKey;
const itemQuantity = item => item?.quantity == null ? 1 : number(item.quantity);

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, canonical(value[key])]));
  }
  return value;
}
const roomItem = item => item.experimentalElixir || item.efaReplica || item.efaGear || item.delveLoot || item.delveBoon;
const same = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** Normalised economy of an actor or a plain `{items, currency, xp}` object. */
const coinsOf = currency => Object.fromEntries(Object.entries(currency ?? {}).filter(([, value]) => Number.isFinite(Number(value))).map(([unit, value]) => [unit, Number(value)]));
// A chest that was never used is left out, so a source that knows nothing of chests never empties one.
const stashOf = stash => stash ? {items: structuredClone(Array.isArray(stash.items) ? stash.items : []), currency: coinsOf(stash.currency)} : undefined;

export function economyOf(source) {
  const items=structuredClone((Array.isArray(source?.items) ? source.items : []).filter(item=>!roomItem(item))
    .map(({artificerInfusion,...item})=>item));
  const loadout=cleanLoadout(source?.loadout,items);
  const stash=stashOf(source?.stash);
  const journal=cleanJournal(source?.journal);
  return {
    ...(journal ? {journal} : {}),
    items,
    currency: coinsOf(source?.currency),
    xp: number(source?.xp),
    ...(loadout ? {loadout} : {}),
    ...(stash ? {stash} : {}),
  };
}

const rawRecordXp = record => record?.sheetEdits && Object.hasOwn(record.sheetEdits, "xp") ? record.sheetEdits.xp : record?.xp;

/** Economy of an account record, honouring sheet-edited XP and never short of the record's level. */
export function recordEconomy(record) {
  return economyOf({...record, xp: xpAtLevel(rawRecordXp(record), characterLevel(record))});
}

export const economyDiffers = (a, b) => !same(economyOf(a), economyOf(b));

/** Potions the hotbar can drink from an item list: healing ones, and those that declare what drinking does. */
export function healingItems(items) {
  const strengths = {
    "potion of healing": "2d4+2", "healing potion": "2d4+2",
    "potion of greater healing": "4d4+4", "greater healing potion": "4d4+4",
    "potion of superior healing": "8d4+8", "superior healing potion": "8d4+8",
    "potion of supreme healing": "10d4+20", "supreme healing potion": "10d4+20",
  };
  return items.flatMap((item) => {
    const {name, quantity = 1} = item;
    if (item.unidentified) return [];
    const override = /^healing potions?\s*\(([^)]+)\)$/i.exec(name)?.[1];
    const formula = (item.formula && diceTerms(item.formula) ? item.formula : null)
      ?? (override && diceTerms(override) ? override : null)
      ?? strengths[ruleKey(name)];
    const drink = effectsOf(item)?.drink;
    return (formula || drink) && quantity > 0 ? [{name, quantity, ...(formula ? {formula} : {}), ...(drink ? {drink} : {})}] : [];
  });
}

function itemIndex(list) {
  const index = new Map();
  for (const item of list ?? []) {
    const key = itemKey(item), found = index.get(key);
    if (found) found.quantity += itemQuantity(item);
    else index.set(key, {item, quantity: itemQuantity(item)});
  }
  return index;
}
const withoutQuantity = item => ({...item, quantity: 0});

function mergeItems(base, room, record) {
  const [b, r, c] = [itemIndex(base), itemIndex(room), itemIndex(record)];
  const keys = [...new Set([...r.keys(), ...c.keys()])];
  const merged = [];
  // Both devices can equip a copy from the same old stack before their saves meet.
  // Re-keying a copy changes its inventory row, not the quantity the character owns.
  const rekeyed=new Map();
  for (const key of keys) {
    const [was, here, there] = [b.get(key), r.get(key), c.get(key)];
    const origin=!was && (here?.item.equipmentOrigin ?? there?.item.equipmentOrigin);
    if (base && origin && key!==origin) {
      const group=rekeyed.get(origin) ?? [];
      group.push({key,here,there});
      rekeyed.set(origin,group);
      continue;
    }
    const quantity = base
      ? Math.max(0, (here?.quantity ?? 0) + (there?.quantity ?? 0) - (was?.quantity ?? 0))
      : Math.max(here?.quantity ?? 0, there?.quantity ?? 0);
    const dropped = quantity === 0 && ((here?.quantity ?? 0) > 0 || (there?.quantity ?? 0) > 0 || (was?.quantity ?? 0) > 0);
    if (dropped) continue;
    // A rename or note edited on only one side wins; otherwise the room's copy is authoritative.
    const edited = (a, origin) => a && origin && !same(withoutQuantity(a), withoutQuantity(origin));
    const source = edited(there?.item, was?.item) && !edited(here?.item, was?.item) ? there.item : here?.item ?? there?.item ?? was?.item;
    const item = structuredClone(source);
    if (item.quantity != null || quantity !== 1) item.quantity = quantity;
    merged.push(item);
  }
  for (const [origin,copies] of rekeyed) {
    const original=b.get(origin);
    const here=r.get(origin),there=c.get(origin);
    const total=side=>copies.reduce((sum,copy)=>sum+(copy[side]?.quantity ?? 0),0);
    let available=Math.max(0,(here?.quantity ?? 0)+(there?.quantity ?? 0)+total('here')+total('there')-(original?.quantity ?? 0));
    for (const copy of copies) {
      const quantity=Math.min(available,Math.max(copy.here?.quantity ?? 0,copy.there?.quantity ?? 0));
      if (!quantity) continue;
      const item=structuredClone(copy.here?.item ?? copy.there.item);
      item.quantity=quantity;
      merged.push(item);
      available-=quantity;
    }
    const parent=merged.find(item=>itemKey(item)===origin);
    if (parent) {
      if (available) parent.quantity=available;
      else merged.splice(merged.indexOf(parent),1);
    } else if (available && (here || there || original)) {
      merged.push({...structuredClone((here ?? there ?? original).item),quantity:available});
    }
  }
  return merged;
}

function mergeNumbers(base, room, record) {
  const units = [...new Set([...Object.keys(room), ...Object.keys(record), ...Object.keys(base ?? {})])];
  const values = units.map(unit => [unit,base
    ? number(room[unit])+number(record[unit])-number(base[unit])
    : Math.max(number(room[unit]),number(record[unit]))]);
  const result = Object.fromEntries(values.map(([unit,value]) => [unit,Math.max(0,value)]));
  // A room can spend a coin that the account has already changed into smaller denominations.
  // Balance the exchange in copper if any individual denomination would otherwise go negative.
  const deficit = values.reduce((sum,[unit,value]) => sum+(value<0 ? Math.round(-value*(coinValues[unit] ?? 0)) : 0),0);
  return deficit ? spendCopper(result,Math.min(deficit,copperBalance(result))) : result;
}

/** A sheet imported again lists all a character owns; what waits in their chest is not also in the pack. */
export function besideStash({items, currency}, stash) {
  if (!stash) return {items, currency};
  const stored = new Map();
  for (const item of stash.items) stored.set(String(item.name).toLowerCase(), (stored.get(String(item.name).toLowerCase()) ?? 0) + itemQuantity(item));
  return {
    items: (items ?? []).flatMap(item => {
      const name = String(item.name).toLowerCase(), taken = Math.min(itemQuantity(item), stored.get(name) ?? 0);
      if (!taken) return [item];
      stored.set(name, stored.get(name) - taken);
      return itemQuantity(item) > taken ? [{...item, quantity: itemQuantity(item) - taken}] : [];
    }),
    currency: currency && Object.fromEntries(Object.entries(currency).map(([unit, amount]) => [unit, Math.max(0, number(amount) - number(stash.currency?.[unit]))])),
  };
}

function mergeStash(base, room, record) {
  if (!room || !record || same(room, record)) return room ?? record;
  return {items: mergeItems(base?.items, room.items, record.items), currency: mergeNumbers(base?.currency, room.currency, record.currency)};
}

/** Combine two diverged economies. Without a base (legacy rooms) the larger holding wins. */
export function mergeEconomy(base, room, record) {
  const [b, r, c] = [base ? economyOf(base) : null, economyOf(room), economyOf(record)];
  if (same(r, c)) return r;
  const items=mergeItems(b?.items, r.items, c.items);
  const slots={};
  for (const slot of [...equipmentSlots,'grip']) {
    const before=b?.loadout?.[slot], here=r.loadout?.[slot], there=c.loadout?.[slot];
    const value=here===before || here===undefined ? there : here;
    if (value!==undefined) slots[slot]=value;
  }
  const loadout=cleanLoadout(slots,items);
  const stash=mergeStash(b?.stash, r.stash, c.stash);
  const journal=mergeJournal(b?.journal, r.journal, c.journal);
  return {
    ...(journal ? {journal} : {}),
    items,
    currency: mergeNumbers(b?.currency, r.currency, c.currency),
    xp: b ? Math.max(0, r.xp + c.xp - b.xp) : Math.max(r.xp, c.xp),
    ...(loadout ? {loadout} : {}),
    ...(stash ? {stash} : {}),
  };
}

/**
 * Decide the economy room and record should both hold. `base` is the value they last agreed on.
 * Returns the merged economy plus which side (or the remembered base) needs to be rewritten.
 */
export function reconcileEconomy(base, room, record, level = 1) {
  // All three sides are raised to the level's XP together: raising only some would count the gap twice.
  const settled = source => {
    const economy = economyOf(source);
    economy.xp = xpAtLevel(economy.xp, level);
    return economy;
  };
  const [r, c] = [settled(room), settled(record)];
  base &&= settled(base);
  let merged;
  if (same(r, c)) merged = r;
  else if (base && same(r, base)) merged = c;
  else if (base && same(c, base)) merged = r;
  else merged = mergeEconomy(base, r, c);
  return {
    merged,
    roomChanged: !same(merged, r),
    recordChanged: !same(merged, c),
    baseChanged: !base || !same(merged, base),
  };
}

/** Write an economy onto a room actor, rebuilding the quick-use potion view when the items changed. */
export function applyEconomy(actor, economy) {
  const next = economyOf(economy);
  const itemsChanged = !same(economyOf(actor).items, next.items);
  const temporarySlots=Object.fromEntries(Object.entries(actor.loadout ?? {}).filter(([,id])=>
    actor.items?.some(item=>item.instanceId===id && roomItem(item))));
  const local=new Map((actor.items ?? []).filter(item=>item.artificerInfusion).map(item=>[item.instanceId,item.artificerInfusion]));
  actor.items = [...next.items.map(item=>local.has(item.instanceId) ? {...item,artificerInfusion:local.get(item.instanceId)} : item),
    ...(actor.items ?? []).filter(roomItem)];
  actor.currency = next.currency;
  actor.xp = next.xp;
  if (next.stash) actor.stash = next.stash;
  if (next.journal) actor.journal = next.journal;
  if (next.loadout || Object.keys(temporarySlots).length) actor.loadout={...next.loadout,...temporarySlots};
  else delete actor.loadout;
  if (itemsChanged) actor.potions = healingItems(actor.items);
  return actor;
}

/** Write an economy onto an account record (xp follows a sheet edit when one exists). */
export function applyRecordEconomy(record, economy) {
  const next = economyOf(economy);
  record.items = next.items;
  record.currency = next.currency;
  record.xp = next.xp;
  if (next.stash) record.stash = next.stash;
  if (next.journal) record.journal = next.journal;
  if (next.loadout) record.loadout=next.loadout;
  else delete record.loadout;
  if (record.sheetEdits && Object.hasOwn(record.sheetEdits, "xp")) record.sheetEdits.xp = next.xp;
  return record;
}

/**
 * Sync one actor with its character record in place. `record` is the account record, or null when
 * this client does not own it. Returns {actorChanged, recordChanged, record: economy-to-store}.
 */
export function syncActorEconomy(actor, record, {dryRun = false, deferLoadout = false} = {}) {
  if (!record) return {actorChanged: false, recordChanged: false, record: null};
  const current=economyOf(actor);
  const level = Math.max(characterLevel(actor), characterLevel(record));
  const result = reconcileEconomy(actor.economyBase, current, recordEconomy(record), level);
  const recordChanged = result.recordChanged || result.merged.xp !== (Number(rawRecordXp(record)) || 0);
  // Account edits can update the backpack during initiative. The room owns the active loadout until combat ends.
  const room=deferLoadout ? economyOf({...result.merged,loadout:current.loadout}) : result.merged;
  const roomChanged=!same(room,current);
  const actorChanged = roomChanged || !actor.economyBase || !same(room,economyOf(actor.economyBase));
  if (!dryRun) {
    if (roomChanged) applyEconomy(actor, room);
    if (recordChanged) applyRecordEconomy(record, result.merged);
    actor.economyBase = structuredClone(room);
  }
  return {actorChanged, recordChanged, record: result.merged};
}

/** Prepare a room transaction against a private record. Publish its delta only after the room saves. */
export function stageRoomEconomy(actor, record) {
  if (!record) return null;
  const copy = structuredClone(record);
  const before = recordEconomy(copy);
  syncActorEconomy(actor,copy);
  // A reconnect before the sheet saves must still see the room's unacknowledged change.
  actor.economyBase = before;
  return () => ({before,after:economyOf(actor)});
}

/**
 * Apply a manual in-room inventory / coin edit (from the character sheet) onto the room actor.
 * Account records still sync through reconcileEconomy; this makes the live token match immediately.
 */
export function applyRoomInventory(actor, {items, currency} = {}) {
  if (items) {
    actor.items = [...structuredClone(items.filter(item=>!item.delveLoot)),...(actor.items ?? []).filter(item=>item.delveLoot)];
    actor.potions = healingItems(actor.items);
    if (actor.loadout) actor.loadout=cleanLoadout(actor.loadout,actor.items);
  }
  if (currency) {
    actor.currency = Object.fromEntries(Object.entries(currency)
      .filter(([, value]) => Number.isFinite(Number(value)))
      .map(([unit, value]) => [unit, Math.max(0, Math.trunc(Number(value)))]));
  }
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
  return actor;
}

/** Apply a manual in-room edit of HP and spell slots to the room's actor only. */
export function applyRoomVitals(actor, {hp, tempHp, slots} = {}) {
  if (Number.isFinite(tempHp)) actor.tempHp = Math.max(0, Math.trunc(tempHp));
  if (Number.isFinite(hp) && !actor.dead) {
    actor.hp = Math.min(actor.maxHp ?? Infinity, Math.max(0, Math.trunc(hp)));
    if (actor.hp > 0) {
      actor.stable = false;
      actor.successes = 0;
      actor.failures = 0;
    }
  }
  if (slots) {
    actor.slots ??= {};
    for (const [rank, slot] of Object.entries(slots)) {
      const maximum = Number.isFinite(slot?.maximum) ? slot.maximum : actor.slots[rank]?.maximum ?? null;
      const current = Number.isFinite(slot?.current) ? slot.current : actor.slots[rank]?.current ?? null;
      actor.slots[rank] = {maximum, current: current == null || maximum == null ? current : Math.min(current, maximum)};
    }
  }
  return actor;
}

function expeditionHealth(actor) {
  return {
    hp: Math.max(0, Math.min(actor.hp, (actor.maxHp ?? Infinity) - (actor.aid ?? 0))),
    stable: actor.hp === 0 && Boolean(actor.stable),
    successes: actor.hp === 0 ? actor.successes ?? 0 : 0,
    failures: actor.hp === 0 ? actor.failures ?? 0 : 0,
  };
}

function applyExpeditionHealth(actor, health) {
  if (actor.dead) return;
  Object.assign(actor, health, {hp: Math.min(health.hp, actor.maxHp ?? Infinity)});
  if (actor.hp === 0) actor.prone = true;
}

const expeditionHealthKey = (actor, health = expeditionHealth(actor)) =>
  JSON.stringify([health, actor.tavernHealthVisit ?? null]);

/** Transfer injuries once for each saved expedition health state. Other returns can arrive after a rest. */
export function recordTavernReturnHealth(hubActor, campaignActor, campaignId, revision) {
  if (hubActor.dead || campaignActor.dead) return false;
  const health = expeditionHealth(campaignActor), key = expeditionHealthKey(campaignActor, health);
  const previous = hubActor.tavernHealthCheckpoint;
  if (previous?.campaignId === campaignId) {
    if (previous.revision > revision) return false;
    if (previous.key === key) {
      if (Number.isInteger(revision) && (!Number.isInteger(previous.revision) || previous.revision < revision)) previous.revision = revision;
      return false;
    }
  }
  applyExpeditionHealth(hubActor, health);
  hubActor.tavernHealthCheckpoint = {campaignId, revision, key};
  return true;
}

/** Bring tavern recovery to the same expedition, if its copy of the character has not taken new damage. */
export function applyReturnedTavernHealth(campaignActor, hubActor, campaignId) {
  const checkpoint = hubActor.tavernHealthCheckpoint;
  if (hubActor.dead || campaignActor.dead || checkpoint?.campaignId !== campaignId || checkpoint.key !== expeditionHealthKey(campaignActor)) return false;
  const health = expeditionHealth(hubActor);
  if (checkpoint.key === expeditionHealthKey(campaignActor, health)) return false;
  applyExpeditionHealth(campaignActor, health);
  campaignActor.tavernHealthVisit = crypto.randomUUID();
  return true;
}

function expeditionUses(actor) {
  const pools=entries=>Object.fromEntries(Object.entries(entries ?? {}).filter(([,pool])=>Number.isFinite(pool?.current))
    .sort(([a],[b])=>a.localeCompare(b)));
  return {slots:pools(actor.slots),resources:pools(actor.resources),hitDiceSpent:actor.hitDiceSpent ?? {},luckSpent:actor.luckSpent ?? 0,
    bolsteredSlot:actor.bolsteredSlot,bolsteringSlotOffer:actor.bolsteringSlotOffer};
}

function applyExpeditionUses(actor, uses) {
  for (const field of ['slots','resources']) {
    actor[field] ??= {};
    for (const [id,pool] of Object.entries(uses[field])) {
      if (actor[field][id]) actor[field][id].current=Math.max(0,Math.min(pool.current,actor[field][id].maximum ?? Infinity));
      else if (field==='resources') actor.resources[id]=structuredClone(pool);
    }
  }
  actor.hitDiceSpent=structuredClone(uses.hitDiceSpent);
  actor.luckSpent=uses.luckSpent;
  if (uses.bolsteredSlot) actor.bolsteredSlot=true;
  else delete actor.bolsteredSlot;
  if (uses.bolsteringSlotOffer) actor.bolsteringSlotOffer=structuredClone(uses.bolsteringSlotOffer);
  else delete actor.bolsteringSlotOffer;
}

function expeditionUseKey(actor,uses=expeditionUses(actor)) {
  const counts=pools=>Object.entries(pools).map(([id,pool])=>[id,pool.current]);
  return JSON.stringify([counts(uses.slots),counts(uses.resources),uses.hitDiceSpent,uses.luckSpent,actor.tavernResourceVisit ?? null,
    ...(uses.bolsteredSlot || uses.bolsteringSlotOffer ? [Boolean(uses.bolsteredSlot),uses.bolsteringSlotOffer ?? null] : [])]);
}

export function recordTavernReturnResources(hubActor,campaignActor,campaignId,revision) {
  if (hubActor.dead || campaignActor.dead) return false;
  const uses=expeditionUses(campaignActor),key=expeditionUseKey(campaignActor,uses),previous=hubActor.tavernResourceCheckpoint;
  if (previous?.campaignId===campaignId) {
    if (previous.revision>revision) return false;
    if (previous.key===key) {
      if (Number.isInteger(revision) && (!Number.isInteger(previous.revision) || previous.revision<revision)) previous.revision=revision;
      return false;
    }
  }
  applyExpeditionUses(hubActor,uses);
  hubActor.tavernResourceCheckpoint={campaignId,revision,key};
  return true;
}

export function applyReturnedTavernResources(campaignActor,hubActor,campaignId) {
  const checkpoint=hubActor.tavernResourceCheckpoint;
  if (campaignActor.dead || hubActor.dead || checkpoint?.campaignId!==campaignId || checkpoint.key!==expeditionUseKey(campaignActor)) return false;
  const uses=expeditionUses(hubActor);
  if (checkpoint.key===expeditionUseKey(campaignActor,uses)) return false;
  applyExpeditionUses(campaignActor,uses);
  campaignActor.tavernResourceVisit=crypto.randomUUID();
  return true;
}

/** Clear transient combat state, optionally retaining injuries and spent resources. */
export function freshRoomVitals(actor, {preserveHealth = false,preserveResources = false} = {}) {
  const health = preserveHealth ? expeditionHealth(actor) : null;
  if (actor.aid) { actor.maxHp -= actor.aid; delete actor.aid; }
  actor.hp = actor.maxHp;
  actor.tempHp = 0;
  actor.successes = 0;
  actor.failures = 0;
  actor.stable = false;
  actor.prone = false;
  actor.reactionUsed = false;
  actor.conditions = [];
  delete actor.wildSurgeSpirits;
  delete actor.wildSurgeReturningWeapon;
  delete actor.concentration;
  if (!preserveResources) {
    delete actor.bolsteredSlot;
    delete actor.bolsteringSlotOffer;
    for (const slot of Object.values(actor.slots ?? {})) if (Number.isFinite(slot.maximum)) slot.current = slot.maximum;
    for (const pool of Object.values(actor.resources ?? {})) if (Number.isFinite(pool.maximum)) pool.current = pool.maximum;
  }
  if (health) applyExpeditionHealth(actor, health);
  delete actor.petHurt;
  delete actor.petDown;
  delete actor.tavernHealthCheckpoint;
  delete actor.tavernHealthVisit;
  delete actor.tavernResourceCheckpoint;
  delete actor.tavernResourceVisit;
  return actor;
}
