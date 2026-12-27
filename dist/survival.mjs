// Exhaustion, ammunition, carrying capacity and downtime: the bookkeeping between and behind fights.
import {modsOf, syncStatusHp} from './conditions.mjs';
import {noteDeath} from './journal.mjs';
import {coinText,copperBalance,creditCoins,rewardCoins,spendCopper} from './coin-purse.mjs';
import {shopOffers} from './shop-stock.mjs';

const error = message => {throw new Error(message);};
const count = item => Math.max(0, Number(item?.quantity ?? 1) || 0);

// ── Exhaustion ──
export const exhaustionLevel = actor => actor?.conditions?.find(entry => entry.name === 'Exhaustion')?.exhaustion ?? 0;

/** Sets the level outright; 6 is death.  Returns the new level. */
export function setExhaustion(actor, level) {
  if (!actor || actor.dead) return 0;
  const immune = modsOf(actor).conditionImmune.includes('exhaustion') ||
    (actor.conditionImmune ?? []).some?.(name => String(name).toLowerCase() === 'exhaustion');
  const next = Math.max(0, Math.min(6, Math.trunc(level)));
  if (immune && next > exhaustionLevel(actor)) return exhaustionLevel(actor);
  actor.conditions = (actor.conditions ?? []).filter(entry => entry.name !== 'Exhaustion');
  if (next) actor.conditions.push({name: 'Exhaustion', exhaustion: next, expires: Number.MAX_SAFE_INTEGER, maxHpBase: next >= 4 ? Math.floor((actor.maxHp - (actor.maxHpBonusApplied ?? 0)) / 2) : 0});
  syncStatusHp(actor);
  if (next === 6) {if(!actor.dead)noteDeath(actor); actor.hp = 0; actor.dead = true; actor.defeatedAt = Date.now();}
  return next;
}

// ── Ammunition ──
const ammoKinds = [
  {kind: 'bolt', weapon: /crossbow/i, item: /\bbolts?\b/i},
  {kind: 'arrow', weapon: /\b(?:short|long)?bow\b/i, item: /\barrows?\b/i},
  {kind: 'bullet', weapon: /\bsling\b/i, item: /\b(?:sling )?bullets?\b/i},
  {kind: 'needle', weapon: /blowgun/i, item: /\bneedles?\b/i},
];
export const ammoKind = weapon => weapon?.spellAttack || weapon?.stormAmmo ? undefined :
  ammoKinds.find(entry => entry.weapon.test(String(weapon?.baseWeapon ?? weapon?.name ?? '')));
const bundle = item => Number(String(item.name).match(/\((\d+)\)/)?.[1] ?? 1);
const rows = (actor, ammo) => (actor.items ?? []).filter(item => ammo.item.test(item.name) && !/quiver|case|of slaying/i.test(item.name));

/** Rounds left for this weapon, or null when the sheet never listed any (nothing to count). */
export function ammoLeft(actor, weapon) {
  const ammo = ammoKind(weapon);
  if (!ammo || actor?.side !== 'party') return null;
  const found = rows(actor, ammo);
  return found.length ? found.reduce((sum, item) => sum + count(item) * bundle(item) - (item.used ?? 0), 0) : null;
}

export function spendAmmo(actor, weapon) {
  const left = ammoLeft(actor, weapon);
  if (left == null) return;
  if (left < 1) error(actor.name + ' is out of ammunition for the ' + weapon.name + '.');
  const ammo = ammoKind(weapon);
  const item = rows(actor, ammo).find(entry => count(entry) > 0);
  item.used = (item.used ?? 0) + 1;
  if (item.used >= bundle(item)) {item.quantity = count(item) - 1; item.used = 0;}
  (actor.ammoSpent ??= {})[ammo.kind] = (actor.ammoSpent[ammo.kind] ?? 0) + 1;
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
}

/** After a fight, a minute of searching gets back half of what was fired. */
export function recoverAmmo(battle, log) {
  for (const actor of battle.actors) {
    if (!actor.ammoSpent) continue;
    for (const [kind, spent] of Object.entries(actor.ammoSpent)) {
      const found = Math.floor(spent / 2);
      const item = rows(actor, ammoKinds.find(entry => entry.kind === kind))[0];
      if (!found || !item) continue;
      const size = bundle(item), total = count(item) * size - (item.used ?? 0) + found;
      item.quantity = Math.ceil(total / size);
      item.used = item.quantity * size - total;
      actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
      log?.(battle, actor.name + ' recovers ' + found + ' ' + kind + (found === 1 ? '.' : 's.'));
    }
    delete actor.ammoSpent;
  }
}

// ── Carrying capacity ──
export function carriedWeight(actor) {
  const gear = (actor?.items ?? []).reduce((sum, item) => sum + (Number.parseFloat(item.weight) || 0) * count(item), 0);
  const coins = Object.values(actor?.currency ?? {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
  return Math.round((gear + coins / 50) * 10) / 10;
}

export function carryCapacity(actor) {
  if (!Number.isFinite(actor?.strength)) return null;
  const big = ['L', 'H', 'G'].indexOf(actor.creatureSize ?? actor.size) + 1;
  const powerful = actor.powerfulBuild ? 1 : 0;
  // What rides in an extradimensional bag weighs nothing; the sheet does not say which items those are.
  const bag = (actor.items ?? []).some(item => /bag of holding|handy haversack/i.test(item.name) && count(item) > 0) ? 500 : 0;
  return actor.strength * 15 * 2 ** (big + powerful) + bag;
}

export const overloaded = actor => actor?.side === 'party' && !actor.wildShape &&
  carryCapacity(actor) != null && carriedWeight(actor) > carryCapacity(actor);

// ── Downtime ──
export const craftable = shopOffers.filter(offer => !offer.item.magic && !offer.scroll && offer.buy >= 100 && !/diamond|components/i.test(offer.id));
const holds = (actor, pattern) => (actor.items ?? []).some(item => pattern.test(item.name) && count(item) > 0);
const craftDays = offer => Math.max(1, Math.ceil(offer.buy / 500));

function pay(actor, copper) {
  if (copperBalance(actor.currency) < copper) error(actor.name + ' needs ' + copper / 100 + ' gp.');
  actor.currency = spendCopper(actor.currency ?? {}, copper);
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
}

function give(actor, item) {
  const items = actor.items ??= [];
  const existing = items.find(entry => entry.name === item.name && !entry.instanceId);
  if (existing) existing.quantity = count(existing) + 1;
  else items.push({...item, quantity: 1});
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
}

export const downtimeActivities = [
  {id: 'work', name: 'Work for a week', days: () => 7},
  {id: 'recover', name: 'Recuperate for three days', days: () => 3},
  {id: 'potion', name: 'Brew a Potion of Healing (25 gp)', days: () => 1},
  ...craftable.map(offer => ({id: 'craft:' + offer.id, name: 'Craft ' + offer.item.name + ' (' + offer.buy / 200 + ' gp)', days: () => craftDays(offer)})),
];

/**
 * Characters can spend the same stretch of days side by side.  Returns how many days the clock still has to move
 * for `actor`; call `closeDowntime` once it has.
 */
export function downtimeElapse(battle, actor, days) {
  const stretch = battle.downtime;
  const shared = stretch && stretch.at === (battle.elapsed ?? 0) && !stretch.done.includes(actor.id);
  battle.downtime = {days: shared ? Math.max(days, stretch.days) : days, done: [...(shared ? stretch.done : []), actor.id]};
  return shared ? Math.max(0, days - stretch.days) : days;
}
export const closeDowntime = battle => {if (battle.downtime) battle.downtime.at = battle.elapsed ?? 0;};

/**
 * One downtime activity for one character.  `roll(bonus, label)` rolls a d20 check.
 * Returns {days, message}; the caller moves the clock.
 */
export function performDowntime(actor, id, roll) {
  if (!actor || actor.dead || !(actor.hp > 0)) error('This character is in no state to do that.');
  const activity = downtimeActivities.find(entry => entry.id === id);
  if (!activity) error('Choose a downtime activity.');
  const days = activity.days();
  if (id === 'work') {
    // Xanathar's "Work": the better the check, the better the week's pay.
    const bonus = Math.max(0, ...Object.values(actor.skillBonuses ?? {}).filter(Number.isFinite));
    const total = roll(bonus, actor.name + ' · a week’s work').total;
    const gold = total >= 21 ? 50 : total >= 15 ? 25 : total >= 10 ? 5 : 0;
    const paid = rewardCoins(gold*100);
    if (gold) {
      creditCoins(actor.currency ??= {},paid);
      actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
    }
    return {days, message: actor.name + ' works for a week (' + total + ') and ' + (gold ? 'clears ' + coinText(paid) + ' after expenses.' : 'only covers their keep.')};
  }
  if (id === 'recover') {
    const before = exhaustionLevel(actor);
    if (before) setExhaustion(actor, before - 3);
    const ailment = actor.conditions?.find(entry => entry.disease || /disease|poisoned/i.test(entry.name));
    let extra = '';
    if (ailment && roll(actor.saves?.con ?? actor.ability?.con ?? 0, actor.name + ' · recuperation').total >= 15) {
      actor.conditions = actor.conditions.filter(entry => entry !== ailment);
      syncStatusHp(actor);
      extra = ' and shakes off ' + ailment.name.toLowerCase();
    }
    return {days, message: actor.name + ' rests up for three days' + extra + '.'};
  }
  if (id === 'potion') {
    if (!holds(actor, /herbalism kit/i)) error('Brewing needs a herbalism kit.');
    pay(actor, 2500);
    const offer = shopOffers.find(entry => entry.id === 'potion of healing|dmg');
    give(actor, offer.item);
    return {days, message: actor.name + ' brews a Potion of Healing.'};
  }
  const offer = craftable.find(entry => 'craft:' + entry.id === id);
  if (!holds(actor, /tools|supplies|kit\b/i)) error('Crafting needs a set of tools.');
  pay(actor, Math.ceil(offer.buy / 2));
  give(actor, offer.item);
  return {days, message: actor.name + ' spends ' + days + (days === 1 ? ' day' : ' days') + ' crafting ' + offer.item.name + '.'};
}
