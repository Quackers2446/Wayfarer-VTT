import {actorPartyId,isPlayerCharacter} from './parties.mjs';
import {economyOf,healingItems} from './character-sync.mjs';
import {coinText,coinValueText,copperBalance} from './coin-purse.mjs';
import {hubExpeditionKey} from './hub-expeditions.mjs';
import {endConcentration,endInitiative} from './combat.mjs';
import {cleanLoadout} from './loadout-state.mjs';
import {addDelveCoins} from './delve-purse.mjs';
import {grantInventoryItem} from './world-interactions.mjs';

export function delveWon(battle,map){
  const floor=map?.module==='Delve' && map.pixel;
  const lords=floor && floor.foes.filter(foe=>foe.leader).map(foe=>floor.id+':'+foe.id);
  return Boolean(lords?.length && lords.every(id=>battle.actors.some(actor=>actor.id===id&&(actor.dead||actor.hp<=0))));
}

function haul(actor){
  const {currency,items,xp}=economyOf(actor);
  const counts=new Map();
  for(const item of items){
    const name=item.unidentified?'Unidentified magic item':item.name;
    if(name)counts.set(name,(counts.get(name)??0)+(item.quantity??1));
  }
  return {copper:copperBalance(currency),xp,items:Object.fromEntries(counts)};
}

export function recordDelveStart(battle,id){
  (battle.story??={}).delveRun??={id,purseVersion:1,start:Object.fromEntries(battle.actors.filter(isPlayerCharacter).map(actor=>[actor.id,haul(actor)]))};
}

export function recordDelveArrival(battle,actor){
  const start=battle.story?.delveRun?.start;
  if (start && !Object.hasOwn(start,actor.id)) start[actor.id]=haul(actor);
}

export const delveResult = battle => battle.story?.delveRun?.result;

export function delveLootBlock(battle,map,source){
  if(map?.module!=='Delve')return '';
  if(delveResult(battle))return 'This delve has ended.';
  if(source?.lock&&!battle.delveFixtures?.[source.lock]?.solved)return 'The vault mechanism holds it shut.';
  return map.pixel?.chests?.some(chest=>chest.id===source?.id&&chest.boss)&&!delveWon(battle,map)?
    'Defeat the lord to open this chest.':'';
}

export function finishDelve(battle,map,status){
  const story=battle.story??={};
  const run=story.delveRun??={id:map.key.replace(/^delve-/,'')};
  if(run.result)return run.result;
  run.payout={};
  run.result={id:run.id,status,theme:map?.pixel?.theme??'keep',members:battle.actors.filter(actor=>isPlayerCharacter(actor)&&!actor.removedByHost).map(actor=>{
    const before=Object.hasOwn(run.start??{},actor.id)?run.start[actor.id]:null;
    const member={id:actor.id,name:actor.name};
    const purse=actor.delvePurse;
    const items=(actor.items??[]).filter(item=>item.delveLoot===run.id && (item.quantity??1)>0)
      .map(({delveLoot,attunedBy,curseBound,equipmentOrigin,...item})=>item);
    const payout={currency:status==='defeated'?{}:purse?.currency??{},items:status==='defeated'?[]:items,xp:purse?.xp??0};
    const now=haul(payout),lost=status==='defeated' ? haul({currency:purse?.currency,items}) : null;
    if (payout.xp || now.copper || items.length && status!=='defeated') run.payout[actor.id]=payout;
    delete actor.delvePurse;
    if(actor.items?.some(item=>item.delveLoot===run.id)){
      actor.items=actor.items.filter(item=>item.delveLoot!==run.id);
      if(actor.loadout)actor.loadout=cleanLoadout(actor.loadout,actor.items);
      actor.potions=healingItems(actor.items);
    }
    if(status==='defeated' && (actor.dead || actor.hp<=0)){
      endConcentration(battle,actor);
      Object.assign(actor,{dead:false,hp:1,tempHp:0,stable:false,successes:0,failures:0,prone:false});
      actor.conditions=(actor.conditions??[]).filter(effect=>effect.name!=='Unconscious' && !effect.grappler && !effect.source);
    }
    if(run.purseVersion || purse || items.length)return {...member,copper:now.copper,...(now.copper&&{currency:payout.currency}),xp:now.xp,items:Object.entries(now.items),
      ...(lost && {lostCopper:lost.copper,lostItems:Object.entries(lost.items)})};
    if(!before)return member;
    const legacy=haul(actor);
    return {...member,copper:legacy.copper-before.copper,xp:legacy.xp-before.xp,
      items:Object.entries(legacy.items).map(([name,count])=>[name,count-(Object.hasOwn(before.items,name)?before.items[name]:0)])
        .filter(([,count])=>count>0)};
  })};
  if(status==='defeated')delete battle.lootRolls;
  delete run.start;
  delete run.extraction;
  delete run.descent;
  return run.result;
}

/** Apply with the hub's saved receipt, in the same revision, so a repeated return cannot pay twice. */
export function creditDelvePayout(battle,partyId,payout={}){
  for(const actor of battle.actors.filter(entry=>isPlayerCharacter(entry)&&actorPartyId(entry)===partyId)){
    const member=Object.hasOwn(payout,actor.id) && payout[actor.id];
    if(!member)continue;
    addDelveCoins(actor,member.currency,false);
    for(const item of member.items)grantInventoryItem(actor,structuredClone(item));
    actor.xp=(Number(actor.xp)||0)+member.xp;
    actor.earnedXp=(actor.earnedXp??0)+member.xp;
    actor.rewardsRevision=(actor.rewardsRevision??0)+1;
  }
}

export function extractionStatus(battle,map,actor,online){
  const status=delveWon(battle,map)?'cleared':'withdrawn';
  const extraction=battle.story?.delveRun?.extraction;
  const votes=extraction?.status===status?extraction.votes:[];
  const holder=battle.controllers?.[actor.id];
  return {status,votes,holder,waiting:delveVoters(battle,actor,votes,online)};
}

function delveVoters(battle,actor,votes,online){
  const waiting=new Map();
  if(battle.controllers?.[actor.id])for(const member of battle.actors){
    const player=battle.controllers?.[member.id];
    if(player&&isPlayerCharacter(member)&&!member.dead&&member.hp>0&&actorPartyId(member)===actorPartyId(actor)&&
      (!online||online.has(player))&&!votes.includes(player))waiting.set(player,member.name);
  }
  return waiting;
}

export function descentStatus(battle,map,actor,online){
  const descent=battle.story?.delveRun?.descent;
  const votes=descent?.sceneKey===map.key ? descent.votes : [];
  const holder=battle.controllers?.[actor.id];
  return {votes,holder,waiting:delveVoters(battle,actor,votes,online)};
}

export function voteToDescend(battle,map,actor,online){
  const run=battle.story?.delveRun;
  if(!run||run.result||battle.pausedAt)return false;
  const {votes,holder,waiting}=descentStatus(battle,map,actor,online);
  if(online&&!holder)throw Error('Select a character you’ve claimed to confirm descent.');
  if(run.extraction?.votes.includes(holder)){
    run.extraction.votes=run.extraction.votes.filter(vote=>vote!==holder);
    if(!run.extraction.votes.length)delete run.extraction;
  }
  if(holder)run.descent={sceneKey:map.key,votes:[...new Set([...votes,holder])]};
  waiting.delete(holder);
  return !waiting.size;
}

export function voteToExtract(battle,map,actor,online){
  if(delveResult(battle))return true;
  if(battle.lootRolls?.length)throw Error('Finish the pending loot rolls before leaving.');
  const {status,votes,holder,waiting}=extractionStatus(battle,map,actor,online);
  if(online&&!holder)throw Error('Select a character you’ve claimed to confirm extraction.');
  const descent=battle.story?.delveRun?.descent;
  if(descent?.votes.includes(holder)){
    descent.votes=descent.votes.filter(vote=>vote!==holder);
    if(!descent.votes.length)delete battle.story.delveRun.descent;
  }
  waiting.delete(holder);
  if(!waiting.size){
    if(battle.playerInspiration)throw Error('Finish the pending roll before leaving.');
    if(battle.round){
      battle.movement=null;
      battle.classReaction=null;
      endInitiative(battle);
    }
    finishDelve(battle,map,status);
    return true;
  }
  const run=(battle.story??={}).delveRun??={id:map.key.replace(/^delve-/,'')};
  run.extraction={status,votes:[...new Set([...votes,holder])]};
  return false;
}

export function saveDelveResult(battle,partyId,id,result,payout){
  const story=battle.story??={};
  const key=hubExpeditionKey('Delve',partyId);
  if(result?.id!==id||story.hubExpeditions?.[key]?.id!==id)return false;
  const {step=0,theme}=story.delve?.[partyId]??{};
  (story.delve??={})[partyId]={step,...(theme&&{theme}),ready:[],lastResult:structuredClone(result)};
  delete story.hubExpeditions[key];
  creditDelvePayout(battle,partyId,payout);
  return true;
}

export function delveReceipt(result){
  if(!result)return null;
  const place={underdark:'the Underdark',forge:'Dragon’s Forge',frost:'the Frozen Reach'}[result.theme]??'the Count’s Keep';
  const title={cleared:place[0].toUpperCase()+place.slice(1)+' was cleared.',withdrawn:'The party withdrew from '+place+'.',defeated:'The party fell in '+place+'.'}[result.status];
  const delta=(amount,unit)=>amount?(amount>0?'+':'−')+Math.abs(amount)+' '+unit:'';
  const rows=(result.members??[]).map(member=>{
    if(member.copper==null)return {name:member.name,summary:'Haul unavailable'};
    const coins=member.copper && (coinText(member.currency)||coinValueText(Math.abs(member.copper)));
    const changes=[coins?(member.copper>0?'+':'−')+coins:'',delta(member.xp,'XP'),
      ...(member.items??[]).map(([name,count])=>name+' × '+count)].filter(Boolean);
    if(member.lostCopper || member.lostItems?.length)changes.push('Run gold and items lost');
    return {name:member.name,summary:changes.join(', ')||'No change'};
  });
  return {title,rows};
}
