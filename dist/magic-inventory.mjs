import {shopOffers} from './shop-stock.mjs';
import {itemAttunement,itemAttunedBy,usesEquippedGear} from './equipment.mjs';
import {equipmentSlots} from './loadout-state.mjs';
import {matchSpell,ruleKey,spellByKey,spellKey} from './rules-library.mjs';

export const ATTUNEMENT_LIMIT = 3;
export const inventoryKey = item => {
  const key=String(item?.instanceId ?? item?.reference ?? item?.name ?? '').toLowerCase();
  return item?.delveLoot && !item.instanceId ? 'delve:'+item.delveLoot+':'+key : key;
};
export const inventoryQuantity = item => item?.quantity == null ? 1 : Math.max(0, Math.trunc(Number(item.quantity)) || 0);
export const itemIdentity = item => item?.unidentified ? 'Unidentified magic item' : item?.artificerInfusion?.item ?? item?.name;
export const attunedGear = actor => (actor.items ?? []).filter(item => inventoryQuantity(item)>0 && !item.unidentified && itemAttunedBy(item)===actor.id);
const boundTo=(actor,item)=>Boolean(item.attunedBy && [actor.id,actor.gameActorId,'party:'+actor.id,
  actor.id?.replace(/^party:/,'')].includes(item.attunedBy));
export const gearBonus = (actor, key) => actor.wildShape ? 0 : (actor.items ?? [])
  .filter(item => inventoryQuantity(item)>0 && !item.unidentified &&
    (item.equippedBy===actor.id && (!item.attunement || boundTo(actor,item)) || usesEquippedGear(actor,item) && (!item.attunement || boundTo(actor,item))))
  .reduce((sum,item) => sum+(Number(item.bonuses?.[key]) || 0),0);

export function lootItem(item, {newTreasure = false} = {}) {
  const known = shopOffers.find(offer => offer.item.magic && offer.item.name.toLowerCase()===item.name.toLowerCase());
  const annotated = known ? {...known.item,...item} : {...item};
  const magical = annotated.magic || annotated.attunement || annotated.unidentified;
  if (magical && newTreasure && !annotated.instanceId) {
    annotated.instanceId = crypto.randomUUID();
    annotated.unidentified = item.unidentified ?? Boolean(annotated.attunement);
  }
  delete annotated.equippedBy;
  delete annotated.attunedBy;
  return annotated;
}

export function manageMagicItem(actor, key, action, {atSage = false, afterRest = false, castIdentify = false} = {}) {
  const item = actor.items?.find(entry => inventoryKey(entry)===key && inventoryQuantity(entry)>0);
  if (!item) throw Error('That item is no longer in your inventory.');
  const binding=item.artificerInfusion?.attunement ? item.artificerInfusion : item;
  if (action==='identify') {
    if (!item.unidentified) throw Error('This item is already identified.');
    if (!atSage && !afterRest && !castIdentify) throw Error('Inspect it after a rest, see Obaya at the tavern, or cast Identify.');
    item.unidentified = false;
  } else if (action==='attune') {
    if (item.unidentified || !itemAttunement(item)) throw Error('Choose an identified item that requires attunement.');
    if (!afterRest && !atSage) throw Error('Attunement requires a completed rest.');
    if (binding.attunedBy===actor.id) return item;
    const levels=actor.classRules?.levels;
    if (item.classes && levels && !item.classes.some(name=>levels[name])) throw Error('Only a '+item.classes.join(' or ').toLowerCase()+' can attune to this.');
    const bound = attunedGear(actor);
    if (bound.length>=ATTUNEMENT_LIMIT) throw Error('All three attunement slots are in use.');
    if (bound.some(entry => (entry.reference ?? entry.name).toLowerCase()===(item.reference ?? item.name).toLowerCase())) {
      throw Error('You can only attune to one copy of this item.');
    }
    binding.attunedBy = actor.id;
  } else if (action==='unattune') {
    if (!afterRest && !atSage) throw Error('Ending attunement requires a completed rest.');
    if (item.curseBound && item.wondrous && !atSage) throw Error('The curse holds. Only a sage, such as Obaya at the tavern, can break it.');
    delete binding.attunedBy;
    delete item.equippedBy;
    if (item.instanceId) for (const slot of equipmentSlots) if (actor.loadout?.[slot]===item.instanceId) actor.loadout[slot]=null;
  } else if (action==='equip') {
    if (item.unidentified || itemAttunement(item) && binding.attunedBy!==actor.id) throw Error('Attune to the item before equipping it.');
    item.equippedBy = actor.id;
  } else if (action==='unequip') {
    delete item.equippedBy;
  } else throw Error('Choose an inventory action.');
  actor.rewardsRevision = (actor.rewardsRevision ?? 0)+1;
  return item;
}

function scrollDetails(item) {
  if (item.scroll) return item.scroll;
  const name=/^(?:spell )?scroll of (.+)$/i.exec(item.name ?? '')?.[1];
  if (!name) return null;
  const spell=matchSpell(name);
  if (!spell || ruleKey(spell.name)!==ruleKey(name)) return null;
  return {name:spell.name,rank:spell.level,reference:spellKey(spell)};
}

export const heldScroll = (actor, key) => actor.items?.find(item => inventoryKey(item)===key && inventoryQuantity(item)>0 && !item.unidentified && scrollDetails(item));
export const isIdentifyScroll = item => Boolean(item && scrollDetails(item)?.reference?.split('|').at(-1)==='identify');

const scrollDC=[13,13,13,15,15,17,17,18,18,19];
const scrollAttack=[5,5,5,7,7,9,9,10,10,11];
export const scrollCastingStats = rank => ({dc:scrollDC[rank] ?? 13,attack:scrollAttack[rank] ?? 5});

/** A spell entry for each identified scroll the character can read. */
export function scrollSpells(actor,{includeIdentify=false}={}) {
  return (actor.items ?? []).flatMap(item => {
    if (item.unidentified || !inventoryQuantity(item)) return [];
    const scroll=scrollDetails(item), id=inventoryKey(item);
    if (!scroll?.reference || heldScroll(actor,id)!==item) return [];
    const {name,rank,reference}=scroll;
    const key=reference.split('|').at(-1), identify=key==='identify';
    if (identify && !includeIdentify) return [];
    const spell=spellByKey(reference), time=spell?.time?.[0];
    const timing=scroll.timing ?? time?.unit ?? 'action';
    const castSeconds=({minute:60,hour:3600}[time?.unit] ?? 0)*(time?.number ?? 1);
    const {dc,attack}=scrollCastingStats(rank);
    return [{name,key,reference,level:rank,edition:spell?.edition ?? '2014',timing,castSeconds,prepared:true,grantedBy:item.name,
      components:{v:true,s:true},castUsage:{itemOnly:true,scroll:id,identify,dc:scroll.dc ?? dc,attack:scroll.attack ?? attack}}];
  });
}
