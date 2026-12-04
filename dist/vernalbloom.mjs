// Vernal Bloom — Suraya's homebrew longbow. Detection is by name (as with Hestia's Fury): any attack or item whose name
// starts "Vernal Bloom" (any variant of the words, including "Vernalbloom" with no space) carries these properties. Rules for the item's four powers:
//   Spring's Momentum  passive: first creature hit after moving 10+ ft takes +1d6 radiant      (vernalbloom-combat.mjs)
//   Verdant Shot       3 charges, regained 1d3 at dawn; on a hit: STR save or Restrained / -10 ft  (vernalbloom-combat.mjs)
//   Bounding Step      bonus action leap, 20 ft, once per short rest                            (spell-library/batch-items.mjs)
//   Arrow of Renewal   once per long rest, 15 ft meadow for 3 rounds; heals on the cast and at the
//                        start of Suraya's turn; green veil, slight concealment from outside      (spell-library/batch-items.mjs)
import {ruleKey} from './rules-library.mjs';

export const vernalbloomName = 'Vernal Bloom';
export const vernalbloomResources = {
  charges: 'vernalbloom:charges',
  leap: 'vernalbloom:bounding-step',
  arrow: 'vernalbloom:arrow-of-renewal',
};
export const verdantShotMaximum = 3;

const named = entry => /^(vernal\s*bloom|verdant bloom)\b/.test(ruleKey(entry?.name ?? ''));

export function hasVernalbloom(record) {
  return Boolean(record) && !record.wildShape && [record.attacks, record.items].some(entries => entries?.some(entry => entry.quantity !== 0 && named(entry)));
}
export const isVernalbloomWeapon = weapon => named(weapon);

// Item powers cast through the ordinary spell pipeline (hotbar, targeting, receipts, animation) as level-0 homebrew spells.
const powers = [
  {name: 'Bounding Step', key: 'bounding step', timing: 'bonus', rest: 'short', resource: vernalbloomResources.leap, label: 'Short rest'},
  {name: 'Arrow of Renewal', key: 'arrow of renewal', timing: 'action', rest: 'long', resource: vernalbloomResources.arrow, label: 'Long rest'},
];

export function vernalbloomSpells(record) {
  if (!hasVernalbloom(record)) return record.spells;
  const spells = [...(record.spells ?? [])];
  for (const {name, key, timing, rest, resource} of powers) {
    const index = spells.findIndex(spell => ruleKey(String(spell.name).split(' (')[0]) === key);
    const spell = {
      ...spells[index], name, key, level: 0, prepared: true, source: 'HB', edition: '2014', note: '', customUse: false,
      reference: 'hb|' + key, timing, grantedBy: vernalbloomName,
      castUsage: {maximum: 1, rest, resource, itemOnly: 'vernalbloom', itemPower: true},
    };
    if (index === -1) spells.push(spell); else spells[index] = spell;
  }
  return spells;
}

export const vernalbloomPools = () => ({
  [vernalbloomResources.charges]: {name: vernalbloomName + ' · Verdant Shot charges', current: verdantShotMaximum, maximum: verdantShotMaximum, rest: 'dawn'},
  [vernalbloomResources.leap]: {name: vernalbloomName + ' · Bounding Step', current: 1, maximum: 1, rest: 'short'},
  [vernalbloomResources.arrow]: {name: vernalbloomName + ' · Arrow of Renewal', current: 1, maximum: 1, rest: 'long'},
});

const signed = value => (value >= 0 ? '+' : '') + value;
/** Hydrate a party actor that carries Vernal Bloom: item powers, charge pools and a longbow attack profile. Idempotent. */
export function applyVernalbloom(actor) {
  if (actor.side !== 'party' || !hasVernalbloom(actor)) return actor;
  actor.spells = vernalbloomSpells(actor);
  actor.resources ??= {};
  for (const [key, pool] of Object.entries(vernalbloomPools())) actor.resources[key] ??= pool;
  // Verdant Shot is armed by default — hits spend charges unless toggled off in the action bar.
  actor.verdantArmed ??= true;
  actor.attacks ??= [];
  const dex = actor.ability?.dex ?? 0;
  let bow = actor.attacks.find(named);
  if (!bow) {
    bow = {name: vernalbloomName, bonus: dex + (actor.proficiency ?? 2), damage: '1d8' + signed(dex), type: 'piercing', reach: 5};
    actor.attacks.push(bow);
  }
  // A homebrew longbow: 150/600 ft, ammunition, magical.
  Object.assign(bow, {baseName: 'Longbow', baseWeapon: 'Longbow', magical: true, rangedWeapon: true, normalRange: 150, longRange: 600});
  bow.type ??= 'piercing';
  return actor;
}
