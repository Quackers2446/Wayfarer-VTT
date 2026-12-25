import {ruleKey,spellByKey} from './rules-library.mjs';
import {customSpellRule} from './spell-rule-store.mjs';
import {equippedInfusion} from './equipment.mjs';
import {applyStaffOfFrost} from './staff-of-frost.mjs';
import {attunedWondrous,wondrousSpells,wornWondrous} from './wondrous-items.mjs';
import {syncStatusHp} from './conditions.mjs';

export function weaponDamageRiders(attacker,weapon) {
  if (weapon.damageRiders?.length) return weapon.damageRiders;
  return /\bazuros\b/.test(ruleKey(attacker.name)) && /\bnaginata\b/.test(ruleKey(weapon.name))
    ? [{formula:'3d8',natural:19}] : [];
}

export function carriesSpellItem(actor,id) {
  if (id?.startsWith('wondrous:')) return !actor.wildShape && Boolean(attunedWondrous(actor,id.slice(9)));
  return !actor.wildShape && (actor.items ?? []).some(item => item.homebrewId === id && (item.quantity ?? 1) > 0);
}

export function itemSpellGrants(character) {
  const spells = [],resources = {};
  const seen = new Set();
  for (const item of character.items ?? []) {
    if (!item.homebrewId || item.quantity === 0 || seen.has(item.homebrewId)) continue;
    seen.add(item.homebrewId);
    for (const grant of item.spellGrants ?? []) {
      const catalog = spellByKey(grant.reference);
      const custom = !catalog && customSpellRule(grant.reference);
      if (!catalog && !custom) continue;
      const spell = catalog || custom;
      const resource = grant.uses ? 'item:'+item.homebrewId+':'+grant.reference : undefined;
      if (resource) resources[resource] = {name:item.name+' · '+spell.name,maximum:grant.uses,current:grant.uses,rest:grant.rest};
      const time = catalog?.time?.[0]?.unit ?? custom?.timing ?? 'action';
      spells.push({name:spell.name,key:ruleKey(spell.name),components:catalog?.components,level:spell.level,source:catalog?.source ?? 'HB',reference:grant.reference,edition:spell.edition ?? '2014',
        timing:time,prepared:true,castingAbility:grant.ability,grantedBy:item.name,
        castUsage:{itemOnly:true,itemId:item.homebrewId,resource,atWill:!resource,...(resource ? {maximum:grant.uses,rest:grant.rest} : {})}});
    }
  }
  const wondrous = wondrousSpells(character);
  return {spells:[...spells,...wondrous.spells],resources:{...resources,...wondrous.resources}};
}

export function syncItemSpells(actor) {
  if (actor.side==='party') applyStaffOfFrost(actor);
  // Worn gifts can raise maximum hit points; keep them in step as items are put on and taken off.
  if (actor.maxHpBonusApplied || actor.items?.some(item=>item.wondrous)) syncStatusHp(actor);
  if (!actor.items?.some(item=>item.spellGrants?.length || item.wondrous) && !actor.spells?.some(spell=>spell.castUsage?.itemId)) return;
  const {spells,resources} = actor.wildShape ? {spells:[],resources:{}} : itemSpellGrants(actor);
  const previous = actor.spells ?? [];
  const ordinary = previous.filter(spell=>!spell.castUsage?.itemId);
  for (const spell of previous.filter(spell=>spell.castUsage?.itemId)) {
    if (spells.some(entry=>entry.reference===spell.reference && entry.castUsage.itemId===spell.castUsage.itemId)) continue;
    if (!actor.wildShape && actor.items?.some(item=>item.homebrewId===spell.castUsage.itemId &&
        item.quantity !== 0 && item.spellGrants?.some(grant=>grant.reference===spell.reference))) spells.push(spell);
    else if (actor.reactions && !ordinary.some(entry=>entry.reference===spell.reference)) {
      actor.reactions = actor.reactions.filter(entry=>entry.reference!==spell.reference);
    }
  }
  actor.spells = [...ordinary,...spells];
  actor.resources ??= {};
  for (const [id,pool] of Object.entries(resources)) actor.resources[id] ??= pool;
}

export function carriedLights(actor) {
  if (actor.dead || actor.wildShape) return [];
  const lights=(actor.items ?? []).filter(item => item.light?.radius > 0 && (item.quantity ?? 1) > 0).map(item => item.light);
  if (equippedInfusion(actor,'Radiant Weapon')?.lit || equippedInfusion(actor,'Dazzling Weapon')?.lit) {
    lights.push({radius:30,dimRadius:60,color:'#fff0ad'});
  }
  if (actor.flameLit && wornWondrous(actor,'flame-tongue')) lights.push({radius:40,dimRadius:80,color:'#ffb45e'});
  if (wornWondrous(actor,'sun-blade')) lights.push({radius:15,dimRadius:30,color:'#fff4c2'});
  return lights;
}
