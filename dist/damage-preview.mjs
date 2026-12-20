// What a hit would do, before anything is rolled: the lowest and highest damage for one attack
// (or one failed save) after the target's defences. Critical hits and optional reactions are left out.
import {attackMode, damageAfterDefences, diceTerms, distanceFt, duelingBonus, hasFeature, sneakAttackStatus, thrownBonus} from './combat.mjs';
import {hasClassTrait, rageDamageBonus, rageEntry, superiorityFaces, usesStrength, weaponManeuvers} from './class-core.mjs';
import {modsOf} from './conditions.mjs';
import {spellDamagePreview} from './custom-spells.mjs';
import {powerAttack} from './feats.mjs';
import {weaponDamageRiders} from './weapon-effects.mjs';

export function formulaRange(formula) {
  const terms = diceTerms(formula);
  if (!terms) return null;
  let min = 0, max = 0;
  for (const {sign, count, faces, flat} of terms) {
    const low = faces ? count : flat, high = faces ? count*faces : flat;
    min += sign > 0 ? low : -high;
    max += sign > 0 ? high : -low;
  }
  return {min: Math.max(0,min), max: Math.max(0,max)};
}

/** Totals parts per damage type, then applies the target's defences to each type once. */
function total(target, parts, properties) {
  const types = new Map();
  for (const {formula, type} of parts) {
    const range = formulaRange(formula);
    if (!range) continue;
    const entry = types.get(type) ?? {min:0, max:0};
    types.set(type, {min: entry.min+range.min, max: entry.max+range.max});
  }
  if (!types.size) return null;
  let min = 0, max = 0, raw = 0;
  for (const [type, range] of types) {
    raw += range.max;
    min += damageAfterDefences(target, type, range.min, properties);
    max += damageAfterDefences(target, type, range.max, properties);
  }
  return {min, max, types: [...types.keys()].filter(Boolean), reduced: max < raw, raised: max > raw};
}

/** Extra dice statuses add to a hit (Divine Favor, Hex, Hunter's Mark). */
function statusRiders(attacker, target, kind, weaponType) {
  return [...modsOf(attacker).riders, ...modsOf(target).markRiders.filter(({entry}) => entry.source === attacker.id)]
    .filter(rider => {
      const when = rider.when ?? 'weapon';
      return !(when === 'weapon' && kind === 'spell' || when === 'melee' && kind !== 'melee' || when === 'spell' && kind !== 'spell');
    })
    .map(rider => ({formula: rider.formula, type: rider.type === 'weapon' ? weaponType : rider.type === 'triggering' ? rider.entry.triggerType ?? weaponType : rider.type}));
}

export function weaponDamagePreview(battle, attacker, target, weapon, {mode, maneuver, map} = {}) {
  if (!diceTerms(weapon?.damage)) return null;
  const ranged = Boolean(weapon.normalRange);
  mode ??= attackMode(battle, attacker, target, {map}, ranged, distanceFt(attacker,target));
  const parts = [{formula: weapon.damage, type: weapon.type}];
  const flat = value => { if (value) parts.push({formula: String(value), type: weapon.type}); };
  for (const rider of weaponDamageRiders(attacker, weapon)) {
    if ((rider.natural ?? 1) <= 1) parts.push({formula: rider.formula, type: rider.type ?? weapon.type});
  }
  flat(duelingBonus(attacker,weapon,ranged));
  flat(thrownBonus(attacker,weapon,ranged));
  flat(powerAttack(attacker,weapon) ? 10 : 0);
  if (!weapon.spellAttack && hasClassTrait(attacker,'Colossus Slayer') && target.hp < target.maxHp &&
      attacker.colossusTurn !== sneakAttackStatus(battle,attacker,target,weapon,{},mode).turnKey) parts.push({formula:'1d8', type:weapon.type});
  const sneak = sneakAttackStatus(battle,attacker,target,weapon,{},mode);
  if (sneak.eligible) parts.push({formula: sneak.dice+'d6', type: weapon.type});
  if (maneuver && maneuver !== 'precision' && weaponManeuvers(attacker).some(({id}) => id === maneuver)) {
    parts.push({formula: '1d'+superiorityFaces(attacker), type: weapon.type});
  }
  if (!ranged && !weapon.spellAttack) {
    if (attacker.bladesong && hasClassTrait(attacker,'Song of Victory')) flat(Math.max(1, attacker.ability.int ?? 0));
    flat(rageEntry(attacker) && usesStrength(attacker,weapon) ? rageDamageBonus(attacker) : 0);
  }
  parts.push(...statusRiders(attacker, target, ranged ? 'ranged' : 'melee', weapon.type));
  return total(target, parts, {attack: true, silvered: weapon.silvered, adamantine: weapon.adamantine,
    magical: weapon.magical || weapon.spellAttack || weapon.unarmed && hasFeature(attacker,'Ki-Empowered Strikes')});
}

/** `attack` rules add on-hit riders such as Hex. Returns null for spells that deal no damage as cast. */
export function spellDamage(caster, target, rule, slot) {
  const blocks = spellDamagePreview(rule, slot, caster, target);
  if (!blocks.length) return null;
  const parts = blocks.flatMap(block => block.parts);
  if (rule.attack) parts.push(...statusRiders(caster, target, 'spell'));
  const range = total(target, parts, {magical: true, spell: true});
  return range && {...range, halfOnSave: blocks.some(block => block.halfOnSave),
    // Beams, rays and darts are rolled one at a time.
    each: Boolean(rule.targets?.repeat)};
}

/** The aim-panel wording, including whether this could drop the target. */
export function damagePills(range, target, {save = false} = {}) {
  if (!range) return [];
  const amount = range.min === range.max ? String(range.max) : range.min+'–'+range.max;
  const pills = [amount+' '+(range.types.join(' + ') || 'damage')+(range.each ? ' each' : '')+(save && range.halfOnSave ? ' · half on save' : '')];
  if (range.reduced) pills.push(range.max ? 'Target resists' : 'Target is immune');
  if (range.raised) pills.push('Target is vulnerable');
  const health = target.hp + (target.tempHp ?? 0);
  if (target.hp > 0 && range.min >= health) pills.push(save ? 'Drops them on a failed save' : 'Drops them on a hit');
  else if (target.hp > 0 && range.max >= health) pills.push('Could drop them');
  return pills;
}
