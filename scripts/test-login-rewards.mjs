import assert from 'node:assert/strict';
const {monthPlan,resolveRewards,choiceOptions,ledgerItems,ledgerCosmetics,rewardName}=await import('../dist/login-rewards.mjs');
const {BIG_DAYS,STREAK_MARKS,daysInMonth,emptyLedger,planClaim,addDays}=await import('../dist/login-calendar.mjs');
const {shopOffers}=await import('../dist/shop-stock.mjs');
const {resaleOffer}=await import('../dist/shop-authority.mjs');

// Every gift is a real item, and none can be sold back.
const stocked=new Set(shopOffers.map(offer=>offer.id));
for(const [key,item] of Object.entries(ledgerItems)){
  if(item.reference)assert.ok(stocked.has(item.reference),key+' is something the game stocks');
  assert.equal(resaleOffer(item),null,key+' is not for resale');
  assert.ok(item.instanceId.startsWith('ledger:')&&item.weight!==undefined||item.magic,key);
}

const months=Array.from({length:12},(_,i)=>'2027-'+String(i+1).padStart(2,'0'));
for(const month of months){
  const plan=monthPlan(month);
  assert.ok(plan.theme);
  const every=[...Object.values(plan.days).flat(),...Object.values(plan.streak),...plan.grand]
    .flatMap(reward=>reward.kind==='choice' ? reward.options : [reward]);
  for(const reward of every){
    if(reward.kind==='item')assert.ok(ledgerItems[reward.item]&&reward.quantity>0,month+': '+reward.item);
    else if(reward.kind==='cosmetic')assert.ok(ledgerCosmetics[reward.id],month+': '+reward.id);
    else assert.ok(reward.kind==='coin'&&reward.cp>0||reward.kind==='badge',month+': '+reward.kind);
    assert.ok(rewardName(reward));
  }
  for(const day of BIG_DAYS)assert.equal(choiceOptions(month,day).length,3,month+' day '+day);
  assert.deepEqual(Object.keys(plan.streak).map(Number),STREAK_MARKS);
  // One potion a month, on day 14.
  const potions=every.filter(reward=>reward.item==='potion');
  assert.equal(potions.length,1);
  assert.equal(plan.days[14][0].item,'potion');

  // However it is claimed, a month's coin is under a level 1 chest (5 gp).
  let record={...emptyLedger(),zone:'UTC'},coin=0;
  for(let day=1;day<=daysInMonth(month);day++){
    const now=Date.parse(month+'-'+String(day).padStart(2,'0')+'T12:00:00Z');
    const claim=planClaim(record,{now,day});record=claim.record;
    const options=choiceOptions(month,day),most=options?.findIndex(option=>option.kind==='coin');
    for(const reward of resolveRewards(month,day,claim.sources,{choice:most}))if(reward.kind==='coin')coin+=reward.cp;
  }
  assert.ok(coin>0&&coin<500,month+': '+coin+' cp');
}

assert.throws(()=>resolveRewards('2026-12',7,['day']),/Choose one/);
assert.throws(()=>resolveRewards('2026-12',7,['day'],{choice:3}),/Choose one/);
assert.deepEqual(resolveRewards('2026-12',14,['day'],{choice:2}).map(reward=>[reward.source,reward.kind]),[['day.0','item'],['day.1','coin']]);
// A cosmetic already owned turns into torches instead.
assert.equal(resolveRewards('2026-12',5,['day'])[0].id,'title-12');
assert.equal(resolveRewards('2026-12',5,['day'],{owned:['title-12']})[0].item,'torch');
assert.deepEqual(resolveRewards('2026-12',24,['day','grand']).map(reward=>reward.source),['day','grand.0','grand.1']);
console.log('login rewards ok');
