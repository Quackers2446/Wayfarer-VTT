import {isStaffOfFrost,slotItem,itemAttunement} from './equipment.mjs';

export const frostCharges='staff-of-frost';
const staffName='Staff of Frost';
const powers=[
  ['Fog Cloud',1,1],['Ice Storm',4,4],['Cone of Cold',5,5],['Wall of Ice',6,4],
];

const ownsStaff=actor=>actor.items?.some(isStaffOfFrost);

export function hasSpellSlotCapacity(actor,level) {
  return Object.entries(actor.spellSlots ?? actor.slots ?? {}).some(([rank,pool])=>Number(rank)>=level && pool?.maximum>0) ||
    (actor.resources?.pactMagic?.slotLevel ?? 0)>=level;
}

export function holdsStaffOfFrost(actor) {
  if (actor.wildShape) return false;
  if (['mainHand','offHand'].some(slot=>Object.hasOwn(actor.loadout ?? {},slot))) {
    return ['mainHand','offHand'].some(slot=>isStaffOfFrost(slotItem(actor,slot)));
  }
  // Imported weapons already in the attack list are treated as drawn until hands are managed.
  return actor.items?.some(item=>isStaffOfFrost(item) && !itemAttunement(item)) &&
    actor.attacks?.some(isStaffOfFrost);
}

export function applyStaffOfFrost(actor,current) {
  if (actor.wildShape) return actor;
  const spells=actor.spells ?? [];
  if (!ownsStaff(actor)) {
    if (spells.some(spell=>spell.castUsage?.itemOnly===frostCharges)) {
      actor.spells=spells.filter(spell=>spell.castUsage?.itemOnly!==frostCharges);
    }
    return actor;
  }
  actor.resources ??= {};
  actor.resources[frostCharges] ??= {
    name:'Staff of Frost charges',current:Number.isInteger(current)?Math.max(0,Math.min(10,current)):10,
    maximum:10,rest:'dawn',recharge:'1d6+4',
  };
  const revised=actor.classRules?.edition==='2024',source=revised?'XPHB':'PHB';
  const grants=powers.map(([name,level,cost])=>{
    const key=name.toLowerCase();
    return {name,key,source,edition:revised?'2024':'2014',reference:source.toLowerCase()+'|'+key,
      level,timing:'action',prepared:true,grantedBy:staffName,
      castUsage:{itemOnly:frostCharges,itemPower:true,resource:frostCharges,cost}};
  });
  const previous=spells.filter(spell=>{
    if (spell.castUsage) return spell.castUsage.itemOnly!==frostCharges;
    const grant=grants.find(entry=>entry.key===spell.name?.toLowerCase());
    if (!grant || !spell.importedWorkbook) return true;
    // Live rooms predating charge import can contain only the spell name and level.
    return spell.itemChargeCost!==grant.castUsage.cost && hasSpellSlotCapacity(actor,grant.level);
  });
  actor.spells=[...previous,...grants];
  return actor;
}
