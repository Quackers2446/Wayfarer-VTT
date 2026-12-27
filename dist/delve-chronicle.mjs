// What happened on this run, kept for the reckoning at the end: who struck hardest, who finished what,
// who went down, and which lords fell. Combat calls it, so it imports only the journal.
import {noteBlow,noteDown} from './journal.mjs';

const running=battle=>{
  const run=battle?.story?.delveRun;
  return run&&!run.result?run:null;
};
const tally=(run,id)=>((run.tally??={})[id]??={kills:0,downs:0,dealt:0});

/** Called for every blow that lands. `wasUp` is whether the target was standing before it. */
export function noteHit(battle,target,amount,source,wasUp){
  // The journal counts every fight, on a delve or not.
  if(target?.side==='party'){
    if(wasUp&&target.hp<=0)noteDown(target);
  }else if(target?.side==='hostile'&&source?.side==='party'&&amount>0){
    const by=source.summoner??source.homunculusOwner??source.id;
    noteBlow(battle.actors?.find(actor=>actor.id===by),amount);
  }
  const run=running(battle);
  if(!run||!target)return;
  if(target.side==='party'){
    if(wasUp&&target.hp<=0&&!target.summonOwnTurn&&!target.summoner)tally(run,target.id).downs++;
    return;
  }
  const by=source?.summoner??source?.homunculusOwner??source?.id;
  if(target.side!=='hostile'||!by||source.side!=='party'||!(amount>0))return;
  const row=tally(run,by);
  row.dealt+=amount;
  if(amount>(row.best?.amount??0))row.best={amount,target:target.name};
}

/** Called once for each foe the party is paid for. */
export function noteDefeat(battle,victim,killer){
  const run=running(battle);
  if(!run||victim.delveAnchor)return;
  const by=killer?.summoner??killer?.homunculusOwner??killer?.id;
  if(by&&killer?.side==='party')tally(run,by).kills++;
  if(victim.delveLord)(run.lords??=[]).push({name:victim.name,stat:victim.statName,finale:Boolean(victim.delveFinale)});
}
