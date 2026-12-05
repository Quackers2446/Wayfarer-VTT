import {copperBalance} from './coin-purse.mjs';
import {applyEconomy,reconcileEconomy,recordEconomy} from './character-sync.mjs';
import {resaleOffer,tradeEconomy} from './shop-authority.mjs';

export {resaleOffer};

export function tradeWithQuartermaster(record, command, receiptId) {
  const economy = recordEconomy(record);
  return tradeEconomy(economy, command, receiptId);
}

export function applyShopReceipt(actor, receipt, currentRecord, revision) {
  if ((actor.accountEconomyRevision ?? -1) >= revision) return false;
  const confirmed = currentRecord ? recordEconomy(currentRecord) : receipt.economy;
  // With no saved base, the authoritative before-image distinguishes the grant from local loot.
  const change = reconcileEconomy(actor.economyBase ?? receipt.before, actor, confirmed);
  applyEconomy(actor, change.merged);
  actor.economyBase = structuredClone(confirmed);
  actor.accountEconomyRevision = revision;
  return true;
}
export {copperBalance};
