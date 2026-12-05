import {copperBalance} from './coin-purse.mjs';
import {escape} from './format.mjs';
import {inventoryQuantity} from './magic-inventory.mjs';
import {resaleOffer} from './shop-authority.mjs';
import {shopOffers} from './shop-stock.mjs';

export function formatPrice(copper) {
  const amount = Math.max(0, Math.trunc(Number(copper) || 0));
  if (amount % 100 === 0) return (amount / 100) + ' gp';
  if (amount % 10 === 0) return (amount / 10) + ' sp';
  return amount + ' cp';
}

function rows(offers, action, busy) {
  return offers.map(offer => `<li class="shop-row">
    <span><strong>${escape(offer.item.name)}</strong><small>${escape(offer.category)}${offer.item.attunement ? ' · attunement' : ''}</small></span>
    <span class="shop-row-trade">
      <input class="shop-qty" type="number" min="1" max="${offer.available??99}" value="1" aria-label="Quantity of ${escape(offer.item.name)}">
      <button type="button" class="button outline small" data-play="${action}" ${busy?"disabled":""} data-id="${escape(action === 'shop-buy' ? offer.id : offer.key)}">${action === 'shop-buy' ? 'Buy ' + formatPrice(offer.buy) : 'Sell ' + formatPrice(offer.sell)}</button>
    </span>
  </li>`).join('');
}

/** Buy/sell ledger for the Yawning Portal quartermaster. */
export function shopLedger(actor, {busy = false, status = ""} = {}) {
  const held = formatPrice(copperBalance(actor?.currency));
  const groups = new Map();
  for (const offer of shopOffers) {
    if (!offer.buy) continue;
    const list = groups.get(offer.category) ?? [];
    list.push(offer);
    groups.set(offer.category,list);
  }
  const stock = [...groups].map(([category,offers]) => `<section><h3>${escape(category)}</h3><ul class="shop-list">${rows(offers,'shop-buy',busy)}</ul></section>`).join('');
  const sellable = (actor?.items ?? []).flatMap(item => {
    const offer = resaleOffer(item);
    const available=Math.min(99,inventoryQuantity(item));
    return offer && available ? [{...offer,available,key:String(item.instanceId ?? item.reference ?? item.name ?? '').toLowerCase(),item:{...offer.item,name:item.name}}] : [];
  });
  const sales = sellable.length ? `<section><h3>Your gear</h3><ul class="shop-list">${rows(sellable,'shop-sell',busy)}</ul></section>`
    : '<p>Nothing you are carrying has a listed resale price. Equipped, attuned, and unidentified items stay in your pack.</p>';
  return `<header class="rest-panel-heading"><h2>Quartermaster</h2><button type="button" class="game-button" data-play="shop-close" aria-label="Close the quartermaster">${escape('Close')}</button></header>
    <p>Balance <strong>${escape(held)}</strong></p><p role="status">${escape(busy?"Saving trade…":status)}</p>
    ${stock}${sales}`;
}
