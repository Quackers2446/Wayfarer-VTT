import {shopOffers} from './shop-stock.mjs';
import {itemAttunement,itemAttunedBy,usesEquippedGear} from './equipment.mjs';
import {equipmentSlots} from './loadout-state.mjs';

export const ATTUNEMENT_LIMIT = 3;
export const inventoryKey = item => String(item?.instanceId ?? item?.reference ?? item?.name ?? '').toLowerCase();
export const inventoryQuantity = item => item?.quantity == null ? 1 : Math.max(0, Math.trunc(Number(item.quantity)) || 0);
export const itemIdentity = item => item?.unidentified ? 'Unidentified magic item' : item?.artificerInfusion?.item ?? item?.name;
export const attunedGear = actor => (actor.items ?? []).filter(item => inventoryQuantity(item)>0 && !item.unidentified && itemAttunedBy(item)===actor.id);
const boundTo=(actor,item)=>Boolean(item.attunedBy && [actor.id,actor.gameActorId,'party:'+actor.id,
  actor.id?.replace(/^party:/,'')].includes(item.attunedBy));
export const gearBonus = (actor, key) => actor.wildShape ? 0 : (actor.items ?? [])
  .filter(item => inventoryQuantity(item)>0 && !item.unidentified &&
    (item.equippedBy===actor.id && boundTo(actor,item) || usesEquippedGear(actor,item) && (!item.attunement || boundTo(actor,item))))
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
    const bound = attunedGear(actor);
    if (bound.length>=ATTUNEMENT_LIMIT) throw Error('All three attunement slots are in use.');
    if (bound.some(entry => (entry.reference ?? entry.name).toLowerCase()===(item.reference ?? item.name).toLowerCase())) {
      throw Error('You can only attune to one copy of this item.');
    }
    binding.attunedBy = actor.id;
  } else if (action==='unattune') {
    if (!afterRest && !atSage) throw Error('Ending attunement requires a completed rest.');
    delete binding.attunedBy;
    delete item.equippedBy;
    if (item.instanceId) for (const slot of equipmentSlots) if (actor.loadout?.[slot]===item.instanceId) actor.loadout[slot]=null;
  } else if (action==='equip') {
    if (item.unidentified || item.attunedBy!==actor.id) throw Error('Attune to the item before equipping it.');
    item.equippedBy = actor.id;
  } else if (action==='unequip') {
    delete item.equippedBy;
  } else throw Error('Choose an inventory action.');
  actor.rewardsRevision = (actor.rewardsRevision ?? 0)+1;
  return item;
}

export const heldScroll = (actor, key) => actor.items?.find(item => item.scroll && inventoryKey(item)===key && inventoryQuantity(item)>0 && !item.unidentified);

/** A spell entry for each scroll carried, castable by anyone. Identify is read from the item itself. */
export function scrollSpells(actor) {
  return (actor.items ?? []).filter(item => item.scroll && item.scroll.reference!=='phb|identify' && heldScroll(actor,inventoryKey(item))===item)
    .map(item => {
      const {name,rank,reference,timing='action',dc=13,attack=5} = item.scroll;
      return {name,key:reference.split('|').at(-1),reference,level:rank,edition:'2014',timing,prepared:true,grantedBy:item.name,
        components:{v:true,s:true},castUsage:{itemOnly:true,scroll:inventoryKey(item),dc,attack}};
    });
}
