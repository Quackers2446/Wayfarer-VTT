import {copperBalance} from './coin-purse.mjs';
import {applyEconomy,reconcileEconomy,recordEconomy} from './character-sync.mjs';
import {characterLevel} from './campaign-progression.mjs';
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
  const level = Math.max(characterLevel(actor), currentRecord ? characterLevel(currentRecord) : 1);
  const change = reconcileEconomy(actor.economyBase ?? receipt.before, actor, confirmed, level);
  applyEconomy(actor, change.merged);
  actor.economyBase = structuredClone(confirmed);
  actor.accountEconomyRevision = revision;
  return true;
}
export {copperBalance};
