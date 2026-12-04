import {copperBalance,spendCopper} from './coin-purse.mjs';
import {applyEconomy,reconcileEconomy,recordEconomy} from './character-sync.mjs';
import {inventoryKey,inventoryQuantity} from './magic-inventory.mjs';
import {shopOffers} from './shop-stock.mjs';

const offerById = new Map(shopOffers.map(offer => [offer.id,offer]));
const aliases = new Map([
  ['healing potion','potion of healing'], ['hempen rope (50 ft.)','hempen rope (50 feet)'],
]);

export function resaleOffer(item) {
  if (item?.unidentified || item?.equippedBy || item?.attunedBy || item?.stormforgedWeapon) return null;
  const name = String(item?.name ?? '').toLowerCase();
  const offer = offerById.get(String(item?.reference ?? '').toLowerCase()) ??
    shopOffers.find(entry => entry.item.name.toLowerCase() === (aliases.get(name) ?? name));
  return offer?.sell ? offer : null;
}

export function tradeWithQuartermaster(record, {kind,offerId,key,quantity}, receiptId) {
  if (!Number.isInteger(quantity) || quantity<1 || quantity>99) throw Error('Choose a quantity from 1 to 99.');
  const economy = recordEconomy(record);
  if (kind==='buy') {
    const offer = offerById.get(offerId);
    if (!offer) throw Error('That offer is not in stock.');
    const cost = offer.buy * quantity;
    economy.currency = spendCopper(economy.currency,cost);
    if (offer.item.attunement) {
      for (let index=0;index<quantity;index++) economy.items.push({...structuredClone(offer.item),quantity:1,instanceId:receiptId+':'+index});
    } else {
      const existing = economy.items.find(item => inventoryKey(item)===offer.id && !item.unidentified);
      if (existing) existing.quantity = inventoryQuantity(existing)+quantity;
      else economy.items.push({...structuredClone(offer.item),quantity});
    }
    return {economy,cost,item:offer.item.name,quantity};
  }
  if (kind!=='sell') throw Error('Choose a purchase or sale.');
  const item = economy.items.find(entry => inventoryKey(entry)===key && resaleOffer(entry));
  const offer = resaleOffer(item);
  if (!offer || inventoryQuantity(item)<quantity) throw Error('You don’t have that quantity available to sell.');
  item.quantity = inventoryQuantity(item)-quantity;
  economy.items = economy.items.filter(entry => entry!==item || item.quantity>0);
  const proceeds = offer.sell*quantity;
  const cp = (Number(economy.currency.cp) || 0) + proceeds;
  economy.currency.gp = (Number(economy.currency.gp) || 0) + Math.floor(cp/100);
  economy.currency.cp = cp%100;
  return {economy,cost:0,proceeds,item:item.name,quantity};
}

export function applyShopReceipt(actor, receipt, currentRecord, revision) {
  if ((actor.accountEconomyRevision ?? -1)>=revision) return false;
  const confirmed = currentRecord ? recordEconomy(currentRecord) : receipt.economy;
  // With no saved base, the authoritative before-image distinguishes the grant from local loot.
  const change = reconcileEconomy(actor.economyBase ?? receipt.before,actor,confirmed);
  applyEconomy(actor,change.merged);
  actor.economyBase = structuredClone(confirmed);
  actor.accountEconomyRevision = revision;
  return true;
}
export {copperBalance};
