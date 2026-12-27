// A chest of your own in the Driftwood: what waits in it weighs nothing on the road.
// The contents are account-wide like the pack itself (see character-sync.mjs).
import {COIN_UNITS} from './coin-purse.mjs';
import {actorIsUp, distanceFt, incapacitated, occupies} from './combat.mjs';
import {economyOf, healingItems} from './character-sync.mjs';
import {isDriftwood} from './driftwood-tavern.mjs';
import {equipmentDefenses, equipmentItem, itemAttunement} from './equipment.mjs';
import {escape} from './format.mjs';
import {cleanLoadout} from './loadout-state.mjs';
import {inventoryKey, inventoryQuantity, itemIdentity} from './magic-inventory.mjs';
import {isPlayerCharacter} from './parties.mjs';
import {ruleKey} from './rules-library.mjs';
import {carriedWeight, carryCapacity, overloaded} from './survival.mjs';

export const FOOTLOCKER_REACH_FT = 5;
// Along the right wall by the delve board first, then the back corner and the front wall.
export const FOOTLOCKER_SPOTS = [[15,2],[15,3],[15,4],[15,5],[15,6],[14,1],[13,1],[14,13],[13,13],[2,13],[3,13],[5,13]]
  .map(([x,y]) => ({x,y}));

const fail = message => { throw new Error(message); };

/** One chest for each character in the room, in the order they joined it. */
export function footlockers(battle, map) {
  if (!isDriftwood(map)) return [];
  return battle.actors.filter(actor => isPlayerCharacter(actor) && !actor.replacedBy && !actor.removedByHost)
    .slice(0, FOOTLOCKER_SPOTS.length)
    .map((actor, index) => ({...FOOTLOCKER_SPOTS[index], id: 'locker:' + actor.id, actorId: actor.id, name: actor.name + '’s chest'}));
}

export const footlockerOf = (battle, map, actorId) => footlockers(battle, map).find(chest => chest.actorId === actorId) ?? null;
export const footlockerAt = (battle, map, x, y) => footlockers(battle, map).find(chest => chest.x === x && chest.y === y) ?? null;

/** A chest is a solid thing: walked around, not stood on. Returns the squares taken, as "x:y". */
export function settleFootlockers(battle, map) {
  const taken = new Set(footlockers(battle, map).map(chest => chest.x + ':' + chest.y));
  battle.terrain ??= {};
  for (const {x, y} of FOOTLOCKER_SPOTS) {
    if (taken.has(x + ':' + y)) battle.terrain[x + ':' + y] = 'solid';
    else if (battle.terrain[x + ':' + y] === 'solid') delete battle.terrain[x + ':' + y];
  }
  return taken;
}

export function footlockerReach(battle, map, actor) {
  const chest = actor && footlockerOf(battle, map, actor.id);
  return Boolean(chest && occupies(actor) && (actor.sceneKey ?? map.key) === map.key && distanceFt(actor, chest) <= FOOTLOCKER_REACH_FT);
}

/** Why this item has to stay in the pack, or null. */
export function footlockerRefusal(item) {
  if (item.curseBound) return 'Cursed: it will not leave you';
  if (item.pet || item.egg) return 'Stays with you';
  if (item.experimentalElixir || item.efaReplica || item.efaGear || item.delveLoot || item.delveBoon) return 'Temporary: stays with you';
  return null;
}

export const stashWeight = actor => carriedWeight({items: actor?.stash?.items, currency: actor?.stash?.currency});

/**
 * Move goods between pack and chest. `move` is {to: 'chest'|'pack', key, quantity} or {to, coin}.
 * Coins always move as a whole pile. Returns a line saying what happened.
 */
export function moveStash(battle, map, actor, {to, key, coin, quantity = 'all'}) {
  if (!actor || !actorIsUp(actor) || incapacitated(actor)) fail('Choose a conscious character.');
  if (battle.round) fail('Not while a fight is on.');
  if (!footlockerReach(battle, map, actor)) fail('Stand beside your chest first.');
  if (to !== 'chest' && to !== 'pack') fail('Choose where it goes.');
  // The account merge needs to know what was held before the move.
  actor.economyBase ??= economyOf(actor);
  actor.items ??= [];
  actor.currency ??= {};
  const stash = actor.stash ??= {items: [], currency: {}};
  const from = to === 'chest' ? actor : stash, into = to === 'chest' ? stash : actor;
  let said;
  if (coin) {
    if (!COIN_UNITS.includes(coin)) fail('Choose a coin.');
    const amount = Math.trunc(Number(from.currency[coin])) || 0;
    if (amount <= 0) fail('There are none to move.');
    from.currency[coin] = 0;
    into.currency[coin] = (Math.trunc(Number(into.currency[coin])) || 0) + amount;
    said = amount + ' ' + coin;
  } else {
    const rows = from.items.filter(item => inventoryKey(item) === key && inventoryQuantity(item) > 0);
    if (!rows.length) fail('That is no longer there.');
    const refusal = to === 'chest' && rows.map(footlockerRefusal).find(Boolean);
    if (refusal) fail(itemIdentity(rows[0]) + ' — ' + refusal.toLowerCase() + '.');
    const held = rows.reduce((sum, item) => sum + inventoryQuantity(item), 0);
    const wanted = quantity === 'all' ? held : Math.min(held, Math.max(1, Math.trunc(Number(quantity)) || 1));
    const template = structuredClone(rows[0]);
    const kind = equipmentItem(template)?.kind, slot = kind === 'armor' ? 'armor' : kind === 'shield' ? 'offHand' : null;
    const worn = slot && to === 'chest' && equipmentDefenses(actor)[kind];
    const wasWorn = template.wasWorn;
    delete template.wasWorn;
    let left = wanted;
    for (const item of rows) {
      const take = Math.min(left, inventoryQuantity(item));
      item.quantity = inventoryQuantity(item) - take;
      left -= take;
    }
    // Out of reach for long, an item's attunement ends, as when it is traded or dropped.
    delete template.attunedBy;
    delete template.equippedBy;
    delete template.equipmentOrigin;
    from.items = from.items.filter(item => item.quantity == null || item.quantity > 0);
    let existing = into.items.find(item => inventoryKey(item) === key);
    if (existing) existing.quantity = inventoryQuantity(existing) + wanted;
    else into.items.push(existing = {...template, quantity: wanted});
    said = (wanted > 1 ? wanted + ' × ' : '') + itemIdentity(template);
    // Armor the sheet counts as worn comes off with it: an emptied slot overrides what the sheet says.
    if (worn && ruleKey(worn.name) === ruleKey(template.name) &&
        !actor.items.some(item => inventoryQuantity(item) > 0 && ruleKey(item.name) === ruleKey(template.name))) {
      actor.loadout = {...actor.loadout, [slot]: null};
      existing.wasWorn = true;
    }
    if (actor.loadout) actor.loadout = cleanLoadout(actor.loadout, actor.items);
    // Taken back out, it goes back on, unless something else has taken its place.
    if (to === 'pack' && wasWorn && slot && actor.loadout?.[slot] === null && existing.instanceId && !itemAttunement(existing)) {
      actor.loadout = {...actor.loadout, [slot]: existing.instanceId};
    }
    actor.potions = healingItems(actor.items);
  }
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
  return to === 'chest' ? said + ' is in your chest.' : said + ' is back in your pack.';
}

const pounds = weight => Math.round(weight * 10) / 10 + ' lb';

function rows(actor, side, busy) {
  const holder = side === 'pack' ? actor : actor.stash ?? {};
  const to = side === 'pack' ? 'chest' : 'pack', verb = side === 'pack' ? 'Store' : 'Take';
  const held = new Map();
  for (const item of holder.items ?? []) {
    if (inventoryQuantity(item) <= 0) continue;
    const key = inventoryKey(item), entry = held.get(key) ?? {key, item, quantity: 0, weight: 0};
    entry.quantity += inventoryQuantity(item);
    entry.weight += (Number.parseFloat(item.weight) || 0) * inventoryQuantity(item);
    held.set(key, entry);
  }
  const button = (label, data, name) => `<button type="button" class="shop-submit" data-play="locker-move" data-to="${to}" ${data} ${busy ? 'disabled' : ''} aria-label="${escape(name)}">${label}</button>`;
  // Heaviest first: that is what someone looking to travel lighter is after.
  const items = [...held.values()].sort((a, b) => b.weight - a.weight || String(a.item.name).localeCompare(String(b.item.name)))
    .map(({key, item, quantity, weight}) => {
      const name = itemIdentity(item), refusal = side === 'pack' && footlockerRefusal(item);
      const notes = [weight ? pounds(weight) : 'No weight',
        side === 'pack' && item.equippedBy === actor.id && 'Equipped',
        side === 'pack' && item.attunedBy === actor.id && 'Storing ends attunement'].filter(Boolean);
      const data = `data-id="${escape(key)}"`;
      return `<li class="shop-row"><div class="shop-item"><strong>${escape(name)}${quantity > 1 ? ' × ' + quantity : ''}</strong><small>${escape(refusal || notes.join(' · '))}</small></div>
        ${refusal ? '' : `<div class="locker-moves">${quantity > 1 ? button(verb + ' 1', data + ' data-quantity="1"', `${verb} one ${name}`) + button('All', data + ' data-quantity="all"', `${verb} all ${name}`) : button(verb, data + ' data-quantity="all"', `${verb} ${name}`)}</div>`}</li>`;
    });
  const coins = COIN_UNITS.filter(unit => Number(holder.currency?.[unit]) > 0).map(unit => {
    const amount = Number(holder.currency[unit]);
    return `<li class="shop-row"><div class="shop-item"><strong>${amount} ${unit}</strong><small>${pounds(amount / 50)}</small></div>
      <div class="locker-moves">${button(verb, `data-coin="${unit}"`, `${verb} ${amount} ${unit}`)}</div></li>`;
  });
  return [...items, ...coins].join('');
}

/** The open chest: the pack on one side of the list, what is stored on the other. */
export function footlockerPanel(actor, {busy = false, status = ''} = {}) {
  const capacity = carryCapacity(actor), heavy = overloaded(actor);
  const section = (title, side, empty) => `<section class="shop-category"><h3>${title}</h3><ul>${rows(actor, side, busy) || `<li class="shop-row"><div class="shop-item"><small>${empty}</small></div></li>`}</ul></section>`;
  return `<div class="shop-ledger locker-ledger">
    <header class="shop-header">
      <div class="shop-heading">
        <h2>${escape(actor.name)}’s chest</h2>
        <button type="button" class="game-button" data-play="locker-close" aria-label="Close the chest">Close</button>
      </div>
      <div class="shop-toolbar">
        <p class="locker-load${heavy ? ' is-heavy' : ''}">${heavy ? 'Overloaded: speed 5 ft' : 'What is stored here weighs nothing'}</p>
        <div class="shop-balance"><span>Carrying</span><strong>${carriedWeight(actor)}${capacity == null ? '' : ' / ' + capacity} lb</strong></div>
      </div>
      <p class="shop-status" role="status">${escape(busy ? 'Saving…' : status)}</p>
    </header>
    <div class="shop-catalog">
      ${section('In your pack', 'pack', 'Your pack is empty.')}
      ${section('In the chest · ' + pounds(stashWeight(actor)), 'chest', 'Nothing stored yet.')}
    </div>
  </div>`;
}
