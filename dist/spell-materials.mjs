// Shared material and time checks for the casting engine and room saves.
const diamondQuantity=item=>item.quantity==null ? 1 : Math.max(0,Math.trunc(Number(item.quantity))||0);

export function deathAge(battle,actor) {
  if (Number.isFinite(actor?.defeatedElapsed)) return (battle.elapsed ?? 0)-actor.defeatedElapsed;
  if (Number.isFinite(actor?.defeatedAt)) return (Date.now()-actor.defeatedAt)/1000;
  return Infinity;
}

export function diamondPayment(actor,minimum,{dust=false}={}) {
  let value=0;
  const payment=[];
  for (const item of actor.items ?? []) {
    const name=String(item.name ?? '').trim();
    const material=dust ? /^diamond dust(?:\s*\(|$)/i : /^diamonds?(?:\s*\(|$)/i;
    if (!material.test(name) && !material.test(String(item.reference ?? '').split('|').at(-1))) continue;
    const listedPrice=/\(([\d,]+)\s*gp\)/i.exec(name)?.[1];
    const price=Number(item.valueCp ?? (Number(listedPrice?.replaceAll(',',''))||0)*100);
    if (!(price>0)) continue;
    const count=Math.min(diamondQuantity(item),Math.ceil((minimum-value)/price));
    if (count>0) payment.push({item,count});
    value+=price*count;
    if (value>=minimum) return payment;
  }
  return null;
}

export function consumeDiamonds(actor,payment) {
  for (const {item,count} of payment) item.quantity=diamondQuantity(item)-count;
  actor.items=actor.items.filter(item=>diamondQuantity(item)>0);
  actor.rewardsRevision=(actor.rewardsRevision ?? 0)+1;
}

