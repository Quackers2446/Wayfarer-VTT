import {shopOffers} from './shop-stock.mjs';

export const ATTUNEMENT_LIMIT = 3;
export const inventoryKey = item => String(item?.instanceId ?? item?.reference ?? item?.name ?? '').toLowerCase();
export const inventoryQuantity = item => item?.quantity == null ? 1 : Math.max(0, Math.trunc(Number(item.quantity)) || 0);
export const itemIdentity = item => item?.unidentified ? 'Unidentified magic item' : item?.name;
export const attunedGear = actor => (actor.items ?? []).filter(item => inventoryQuantity(item)>0 && !item.unidentified && item.attunedBy===actor.id);
export const gearBonus = (actor, key) => actor.wildShape ? 0 : attunedGear(actor)
  .filter(item => item.equippedBy===actor.id).reduce((sum,item) => sum+(Number(item.bonuses?.[key]) || 0),0);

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
  if (action==='identify') {
    if (!item.unidentified) throw Error('This item is already identified.');
    if (!atSage && !afterRest && !castIdentify) throw Error('Inspect it after a rest, see Obaya at the tavern, or cast Identify.');
    item.unidentified = false;
  } else if (action==='attune') {
    if (item.unidentified || !item.attunement) throw Error('Choose an identified item that requires attunement.');
    if (!afterRest && !atSage) throw Error('Attunement requires a completed rest.');
    if (item.attunedBy===actor.id) return item;
    const bound = attunedGear(actor);
    if (bound.length>=ATTUNEMENT_LIMIT) throw Error('All three attunement slots are in use.');
    if (bound.some(entry => (entry.reference ?? entry.name).toLowerCase()===(item.reference ?? item.name).toLowerCase())) {
      throw Error('You can only attune to one copy of this item.');
    }
    item.attunedBy = actor.id;
  } else if (action==='unattune') {
    if (!afterRest && !atSage) throw Error('Ending attunement requires a completed rest.');
    delete item.attunedBy;
    delete item.equippedBy;
  } else if (action==='equip') {
    if (item.unidentified || item.attunedBy!==actor.id) throw Error('Attune to the item before equipping it.');
    item.equippedBy = actor.id;
  } else if (action==='unequip') {
    delete item.equippedBy;
  } else throw Error('Choose an inventory action.');
  actor.rewardsRevision = (actor.rewardsRevision ?? 0)+1;
  return item;
}
