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
