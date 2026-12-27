export const COIN_UNITS = Object.freeze(["cp", "sp", "ep", "gp", "pp"]);
export const coinValues = Object.freeze({cp:1,sp:10,ep:50,gp:100,pp:1000});

export function copperBalance(currency = {}) {
  const total = Object.entries(coinValues).reduce((sum,[unit,value]) => sum + Math.round((Number(currency?.[unit]) || 0) * value),0);
  return Math.max(0, total);
}

export function addGold(currency, amount) {
  if (!Number.isSafeInteger(amount) || amount<=0) throw Error('Enter a positive whole number of gold pieces.');
  const next={...currency,gp:(Number(currency?.gp)||0)+amount};
  if (!Number.isSafeInteger(copperBalance(next))) throw Error('That amount exceeds the supported coin balance.');
  return next;
}

export function coinsFromCopper(total) {
  return {gp:Math.floor(total/100),sp:Math.floor(total%100/10),cp:total%10};
}

/** A mixed handful of coins worth exactly the stated copper amount. */
export function rewardCoins(total, random = Math.random) {
  if (!Number.isSafeInteger(total) || total < 0) throw Error('Invalid reward value.');
  if (total === coinValues.sp) return {sp:1};
  const coins = {};
  const take = (unit, amount) => {
    if (amount > 0) coins[unit] = amount;
    total -= amount * coinValues[unit];
  };
  const roll = maximum => maximum ? Math.min(maximum,Math.floor(random() * (maximum + 1))) : 0;
  const available = unit => Math.floor(Math.max(0,total-1) / coinValues[unit]);
  // Only substantial purses sometimes contain platinum. Leave room for small change.
  if (total >= 2500 && random() < .35) take('pp',1 + roll(Math.floor(total/2500)-1));
  const gold = available('gp');
  take('gp',gold - roll(Math.min(gold,2)));
  const electrum = Math.floor((total-11) / coinValues.ep);
  if (electrum > 0 && random() < .4) take('ep',1 + roll(electrum-1));
  const silver = available('sp');
  take('sp',silver - roll(Math.min(Math.max(0,silver-1),1)));
  take('cp',total);
  return coins;
}

/** Recompute the same coin mix if a sale is retried with its original receipt ID. */
export function receiptCoins(total, receiptId) {
  let state = 5381;
  for (const character of receiptId) state = (Math.imul(state,33) + character.codePointAt(0)) >>> 0;
  return rewardCoins(total,() => {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

export function coinText(currency) {
  return Object.entries(coinValues).reverse().filter(([unit]) => currency?.[unit] > 0)
    .map(([unit]) => currency[unit]+' '+unit).join(' ');
}

export const coinValueText = copper => coinText(coinsFromCopper(copper)) || '0 cp';

export function creditCoins(currency, coins) {
  for (const [unit, amount] of Object.entries(coins)) currency[unit] = (Number(currency[unit]) || 0) + amount;
  return currency;
}

export function spendCopper(currency, price) {
  if (copperBalance(currency) < price) throw Error('You don’t have enough coin.');
  const held = {...currency};
  const units = Object.keys(coinValues);
  if (units.some(unit => !Number.isInteger(Number(held[unit] ?? 0)) || held[unit]<0)) {
    return coinsFromCopper(copperBalance(held)-price);
  }
  let owed = price;
  for (const unit of units) {
    const spend = Math.min(held[unit] ?? 0, Math.floor(owed/coinValues[unit]));
    if (spend) held[unit] -= spend;
    owed -= spend * coinValues[unit];
  }
  if (owed) {
    const unit = units.find(key => held[key] > 0);
    held[unit]--;
    for (const [key,amount] of Object.entries(coinsFromCopper(coinValues[unit]-owed))) {
      if (amount) held[key] = (held[key] ?? 0) + amount;
    }
  }
  return held;
}
