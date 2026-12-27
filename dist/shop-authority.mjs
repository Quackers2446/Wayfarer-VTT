// Authoritative quartermaster trades. Coin is tracked as copper (`gold_cp`) so two rooms
// cannot both spend the same balance. Inventory math matches the client shop ledger.
import {copperBalance,creditCoins,receiptCoins,spendCopper} from './coin-purse.mjs';
import {shopOffers} from './shop-stock.mjs';
import {cleanLoadout} from './loadout-state.mjs';

const offerById = new Map(shopOffers.map(offer => [offer.id,offer]));
const aliases = new Map([
  ['healing potion','potion of healing'], ['hempen rope (50 ft.)','hempen rope (50 feet)'],
]);

export function shopCommand(input) {
  const receiptId = String(input?.receiptId ?? '');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(receiptId)) throw Error('Choose the purchase again.');
  const characterId = String(input?.characterId ?? '');
  if (!characterId || characterId.length > 160) throw Error('Choose a character.');
  const kind = input?.kind;
  if (kind !== 'buy' && kind !== 'sell') throw Error('Choose a purchase or sale.');
  const quantity = input?.quantity;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw Error('Choose a quantity from 1 to 99.');
  return {receiptId,characterId,kind,quantity,offerId:input?.offerId,key:input?.key};
}

const itemKey = item => String(item?.instanceId ?? item?.reference ?? item?.name ?? '').toLowerCase();
const itemQuantity = item => item?.quantity == null ? 1 : Math.max(0, Math.trunc(Number(item.quantity)) || 0);

export function resaleOffer(item) {
  if (item?.unidentified || item?.unsellable || item?.equippedBy || item?.attunedBy || item?.stormforgedWeapon ||
      item?.efaReplica || item?.efaGear || item?.experimentalElixir) return null;
  const name = String(item?.name ?? '').toLowerCase();
  const offer = offerById.get(String(item?.reference ?? '').toLowerCase()) ??
    shopOffers.find(entry => entry.item.name.toLowerCase() === (aliases.get(name) ?? name));
  return offer?.sell ? offer : null;
}

/** Mutates `economy` and returns the trade. `economy` is `{items,currency,xp}`. */
export function tradeEconomy(economy, {kind,offerId,key,quantity}, receiptId) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw Error('Choose a quantity from 1 to 99.');
  if (kind === 'buy') {
    const offer = offerById.get(offerId);
    if (!offer?.buy) throw Error('That offer is not in stock.');
    if (offer.item.pet) {
      if (quantity !== 1 || economy.items.some(item => item.pet === offer.item.pet)) throw Error('That pet is already yours.');
    }
    const cost = offer.buy * quantity;
    economy.currency = spendCopper(economy.currency,cost);
    if (offer.item.pet) {
      // The first pet walks home with them; later ones wait to be called.
      economy.items.push({...structuredClone(offer.item),...(!economy.items.some(item => item.petOut) && {petOut:true})});
    } else if (offer.item.attunement || offer.item.wondrous) {
      // Each is its own thing: a wand keeps its own charges.
      for (let index = 0; index < quantity; index++) economy.items.push({...structuredClone(offer.item),quantity:1,instanceId:receiptId+':'+index});
    } else {
      const existing = economy.items.find(item => itemKey(item) === offer.id && !item.unidentified);
      if (existing) existing.quantity = itemQuantity(existing) + quantity;
      else economy.items.push({...structuredClone(offer.item),quantity});
    }
    return {economy,cost,proceeds:0,item:offer.item.name,quantity,kind};
  }
  if (kind !== 'sell') throw Error('Choose a purchase or sale.');
  const item = economy.items.find(entry => itemKey(entry) === key && resaleOffer(entry));
  const offer = resaleOffer(item);
  if (!offer || itemQuantity(item) < quantity) throw Error('You don’t have that quantity available to sell.');
  item.quantity = itemQuantity(item) - quantity;
  economy.items = economy.items.filter(entry => entry !== item || item.quantity > 0);
  if (economy.loadout) economy.loadout=cleanLoadout(economy.loadout,economy.items);
  const proceeds = offer.sell * quantity;
  const coins = receiptCoins(proceeds,receiptId);
  creditCoins(economy.currency,coins);
  return {economy,cost:0,proceeds,coins,item:item.name,quantity,kind};
}

function snapshot(source) {
  const items=structuredClone(Array.isArray(source?.items) ? source.items : []);
  const loadout=cleanLoadout(source?.loadout,items);
  return {
    items,
    currency: Object.fromEntries(Object.entries(source?.currency ?? {}).filter(([,value]) => Number.isFinite(Number(value))).map(([unit,value]) => [unit,Number(value)])),
    xp: Number(source?.sheetEdits?.xp ?? source?.xp) || 0,
    ...(loadout ? {loadout} : {}),
  };
}

/**
 * Plan one purchase against the purse the server last committed.
 * The latest workspace revision includes normal room loot, spending, and XP.
 * The returned `expectedGold` / `expectedPurseRevision` are the compare-and-swap check.
 */
export function planShopCommit({character,purse,workspaceRevision,command,receiptId}) {
  const request = shopCommand({...command,characterId:character?.id ?? command?.characterId,receiptId});
  const stored = snapshot(character);
  const workspaceCp = copperBalance(stored.currency);
  const purseGold = Number(purse?.gold_cp) || 0;
  const purseRevision = Number(purse?.revision) || 0;
  const seenWorkspace = Number.isInteger(purse?.workspaceRevision) ? purse.workspaceRevision : -1;
  const starting = workspaceRevision > seenWorkspace ? workspaceCp : purseGold;
  const working = {...stored,items:structuredClone(stored.items),currency:structuredClone(stored.currency)};
  const quote = tradeEconomy(working,request,request.receiptId);
  const nextGold = copperBalance(quote.economy.currency);
  if (nextGold < 0) throw Error('You don’t have enough coin.');
  return {
    receiptId:request.receiptId,
    characterId:request.characterId,
    kind:quote.kind,
    item:quote.item,
    quantity:quote.quantity,
    cost:quote.cost,
    proceeds:quote.proceeds,
    coins:quote.coins,
    before:stored,
    economy:quote.economy,
    expectedGold:purseGold,
    startingGold:starting,
    expectedPurseRevision:purseRevision,
    nextGold,
    nextPurseRevision:purseRevision + 1,
    nextWorkspaceRevision:workspaceRevision + 1,
  };
}

/** Apply a planned trade to an in-memory purse. A repeated receipt id does not spend twice. */
export function commitShopLedger(ledger, plan) {
  const existing = ledger.receipts.get(plan.receiptId);
  if (existing) return {replay:true,...existing};
  const purse = ledger.purses.get(plan.characterId);
  if (!purse || purse.revision !== plan.expectedPurseRevision || purse.gold_cp !== plan.expectedGold) {
    throw Error('The purchase could not be committed.');
  }
  if (plan.nextGold < 0) throw Error('You don’t have enough coin.');
  purse.gold_cp = plan.nextGold;
  purse.revision = plan.nextPurseRevision;
  purse.workspaceRevision = plan.nextWorkspaceRevision;
  const payload = {
    receiptId:plan.receiptId,characterId:plan.characterId,kind:plan.kind,item:plan.item,quantity:plan.quantity,
    cost:plan.cost,proceeds:plan.proceeds,coins:plan.coins,before:plan.before,economy:plan.economy,
    revision:plan.nextPurseRevision,goldCp:plan.nextGold,workspaceRevision:plan.nextWorkspaceRevision,
  };
  ledger.receipts.set(plan.receiptId,payload);
  return payload;
}
