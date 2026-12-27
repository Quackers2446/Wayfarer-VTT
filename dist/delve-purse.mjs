import {copperBalance,creditCoins,spendCopper} from './coin-purse.mjs';
import {xpAtLevel} from './campaign-progression.mjs';

export const activeDelveId = battle => battle.story?.delveRun?.result ? null : battle.story?.delveRun?.id;

const purse = actor => actor.delvePurse ??= {currency:{},xp:0};
export function addDelveCoins(actor,coins,duringDelve){
  const wallet=duringDelve ? purse(actor).currency : (actor.currency ??= {});
  creditCoins(wallet,coins);
}

export function addDelveXp(battle,actor,amount){
  if(activeDelveId(battle)){
    purse(actor).xp+=amount;
    return;
  }
  actor.xp=xpAtLevel(actor.xp,actor.level)+amount;
  actor.earnedXp=(actor.earnedXp??0)+amount;
  actor.rewardsRevision=(actor.rewardsRevision??0)+1;
}

export const delveFunds = actor => copperBalance(actor.currency)+copperBalance(actor.delvePurse?.currency);

/** Spend found coin first, so a wiped expedition still loses whatever the party brought and spent. */
export function spendDelveFunds(actor,price){
  if(delveFunds(actor)<price)throw Error('You don’t have enough coin.');
  const staged=Math.min(price,copperBalance(actor.delvePurse?.currency));
  if(staged)actor.delvePurse.currency=spendCopper(actor.delvePurse.currency,staged);
  if(staged<price)actor.currency=spendCopper(actor.currency ?? {},price-staged);
  return staged>0;
}
