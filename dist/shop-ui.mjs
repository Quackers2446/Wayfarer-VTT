import {coinValueText,copperBalance} from './coin-purse.mjs';
import {escape} from './format.mjs';
import {inventoryQuantity} from './magic-inventory.mjs';
import {resaleOffer} from './shop-authority.mjs';
import {shopOffers} from './shop-stock.mjs';

export function formatPrice(copper) {
  return coinValueText(Math.max(0,Math.trunc(Number(copper) || 0)));
}

function shopQuantity(value, limit) {
  return Math.max(1, Math.min(limit, Math.trunc(Number(value)) || 1));
}

const tradeLabel = (verb, name, quantity, total) => verb + ' ' + name + ' × ' + quantity + ' for ' + total;

function shopRow(offer, mode, busy, quantities) {
  const {name, attunement} = offer.item;
  const id = mode === 'buy' ? offer.id : offer.key;
  const key = mode + ':' + id;
  const price = offer[mode];
  const limit = offer.available ?? 99;
  const quantity = shopQuantity(quantities.get(key), limit);
  const verb = mode === 'buy' ? 'Buy' : 'Sell';
  const details = [
    formatPrice(price) + ' each',
    mode === 'buy' ? offer.note ?? '' : '',
    mode === 'sell' ? offer.owned + ' owned' : attunement ? 'Requires attunement' : '',
  ].filter(Boolean);
  return `<li class="shop-row" data-shop-offer="${escape(key)}" data-shop-item="${escape(name)}" data-shop-price="${price}" data-shop-verb="${verb}">
    <div class="shop-item">
      <strong>${escape(name)}</strong>
      <small>${escape(details.join(' · '))}</small>
    </div>
    <div class="shop-row-trade">
      <div class="shop-stepper" role="group" aria-label="Quantity of ${escape(name)}">
        <button type="button" data-play="shop-step" data-step="-1" aria-label="Decrease quantity of ${escape(name)}"
          aria-disabled="${quantity===1}" ${busy?'disabled':''}>−</button>
        <input class="shop-qty" type="number" inputmode="numeric" min="1" max="${limit}" value="${quantity}"
          aria-label="Quantity of ${escape(name)}" ${busy?'disabled':''}>
        <button type="button" data-play="shop-step" data-step="1" aria-label="Increase quantity of ${escape(name)}"
          aria-disabled="${quantity===limit}" ${busy?'disabled':''}>+</button>
      </div>
      <button type="button" class="shop-submit" data-play="shop-${mode}" data-id="${escape(id)}" ${busy?'disabled':''}
        aria-label="${escape(tradeLabel(verb,name,quantity,formatPrice(price*quantity)))}">
        <span>${verb}</span><span data-shop-total>${escape(formatPrice(price*quantity))}</span>
      </button>
    </div>
  </li>`;
}

export function updateShopQuantity(row, value, quantities) {
  const input = row.querySelector('.shop-qty');
  const limit = Number(input.max);
  const quantity = shopQuantity(value, limit);
  const total = formatPrice(Number(row.dataset.shopPrice)*quantity);
  const submit = row.querySelector('.shop-submit');
  quantities.set(row.dataset.shopOffer, quantity);
  input.value = quantity;
  row.querySelector('[data-step="-1"]').setAttribute('aria-disabled',String(quantity===1));
  row.querySelector('[data-step="1"]').setAttribute('aria-disabled',String(quantity===limit));
  submit.querySelector('[data-shop-total]').textContent = total;
  submit.setAttribute('aria-label',tradeLabel(row.dataset.shopVerb,row.dataset.shopItem,quantity,total));
  return quantity;
}

/** Buy/sell ledger: the quartermaster's, or a narrower counter when `shop` says what it deals in. */
export function shopLedger(actor, {mode = 'buy', quantities = new Map(), busy = false, status = '', shop = null} = {}) {
  const title = shop?.name ?? 'Quartermaster', trader = shop?.trader ?? 'the quartermaster';
  if (shop && !shop.buys) mode = 'buy';
  const groups = new Map();
  if (mode === 'buy') {
    for (const offer of shopOffers) {
      if (!offer.buy || shop && !shop.sells(offer)) continue;
      const group = groups.get(offer.category) ?? [];
      group.push(offer);
      groups.set(offer.category,group);
    }
  } else {
    for (const item of actor?.items ?? []) {
      const offer = resaleOffer(item);
      const owned = inventoryQuantity(item);
      if (!offer || !owned || shop && !shop.buys(offer)) continue;
      const key = String(item.instanceId ?? item.reference ?? item.name ?? '').toLowerCase();
      const group = groups.get(offer.category) ?? [];
      group.push({...offer,key,owned,available:Math.min(99,owned),item});
      groups.set(offer.category,group);
    }
  }
  const sections = [...groups].map(([category,offers]) => `<section class="shop-category">
    <h3>${escape(category)}</h3>
    <ul>${offers.map(offer=>shopRow(offer,mode,busy,quantities)).join('')}</ul>
  </section>`).join('');
  return `<div class="shop-ledger">
    <header class="shop-header">
      <div class="shop-heading">
        <h2>${escape(title)}</h2>
        <button type="button" class="game-button" data-play="shop-close" aria-label="Close ${escape(shop?title:trader)}">Close</button>
      </div>
      <div class="shop-toolbar">
        <div class="shop-modes" role="group" aria-label="Trade">
          <button type="button" data-play="shop-mode" data-id="buy" aria-pressed="${mode==='buy'}">Buy</button>
          ${!shop || shop.buys ? `<button type="button" data-play="shop-mode" data-id="sell" aria-pressed="${mode==='sell'}">Sell</button>` : ''}
        </div>
        <div class="shop-balance"><span>Balance</span><strong>${escape(formatPrice(copperBalance(actor?.currency)))}</strong></div>
      </div>
      <p class="shop-status" role="status">${escape(busy?'Saving trade…':status)}</p>
    </header>
    <div class="shop-catalog">
      ${sections || `<p class="shop-empty">You’re carrying nothing ${escape(trader)} will buy.</p>`}
    </div>
  </div>`;
}
