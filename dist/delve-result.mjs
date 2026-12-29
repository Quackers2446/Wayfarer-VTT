import {SITES,isWild,wildLootBlock} from './delve-sites.mjs';
import {recordTale} from './action-events.mjs';
import {actorPartyId,isPlayerCharacter} from './parties.mjs';
import {economyOf,healingItems} from './character-sync.mjs';
import {coinText,coinValueText,copperBalance} from './coin-purse.mjs';
import {hubExpeditionKey} from './hub-expeditions.mjs';
import {endConcentration,endInitiative,log} from './combat.mjs';
import {cleanLoadout} from './loadout-state.mjs';
import {addDelveCoins} from './delve-purse.mjs';
import {warmEggs} from './pets.mjs';
import {grantInventoryItem} from './world-interactions.mjs';
import {placeName,recordDelve} from './delve-records.mjs';
import {endBoons} from './delve-boons.mjs';
import {xpAtLevel} from './campaign-progression.mjs';
import {noteExpedition,noteLord} from './journal.mjs';

export function delveWon(battle,map){
  const floor=map?.module==='Delve' && map.pixel;
  const lords=floor && floor.foes.filter(foe=>foe.leader).map(foe=>floor.id+':'+foe.id);
  return Boolean(lords?.length && lords.every(id=>battle.actors.some(actor=>actor.id===id&&(actor.dead||actor.hp<=0))));
}

/** Whether this is the floor with nothing below it. Floors saved before the depth was kept still know it. */
export const delveBottom=map=>(map.delveDepth??1)>=(map.delveFloors??(map.pixel?.open?1:map.pixel?.theme==='frost'?1:3));
/** What walking out now would count as: the boss beaten, a lord beaten on the way down, or giving up. */
export const delveOutcome=(battle,map)=>!delveWon(battle,map)?'withdrawn':delveBottom(map)?'cleared':'spoils';
/** Only a lord's death pays out. */
export const delvePaid=status=>status==='cleared'||status==='spoils';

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
  if(isWild(map))return wildLootBlock(battle,source);
  if(map?.module!=='Delve')return '';
  if(delveResult(battle))return 'This delve has ended.';
  if(source?.lock&&!battle.delveFixtures?.[source.lock]?.solved)return 'It is locked.';
  return map.pixel?.chests?.some(chest=>chest.id===source?.id&&chest.boss)&&!delveWon(battle,map)?
    'Defeat the lord to open this chest.':'';
}

export function finishDelve(battle,map,status){
  const story=battle.story??={};
  const run=story.delveRun??={id:map.key.replace(/^delve-/,'')};
  if(run.result)return run.result;
  run.payout={};
  // Lords that died outside a fight (a keg, a fall) were never counted as they fell.
  const lords=[...(run.lords??[])];
  for(const foe of map?.pixel?.foes??[]){
    const lord=foe.leader&&battle.actors.find(actor=>actor.id===map.pixel.id+':'+foe.id);
    if(lord&&(lord.dead||lord.hp<=0)&&!lords.some(entry=>entry.name===lord.name))lords.push({name:lord.name,stat:lord.statName,finale:Boolean(map.pixel.finale)});
  }
  const side=Boolean(SITES[map?.delveSite]?.side);
  run.result={id:run.id,status,theme:map?.delveTheme??map?.pixel?.theme??'keep',...(map?.delveSite&&{site:map.delveSite}),step:map?.pixel?.step??0,
    depth:map?.delveDepth??1,floors:map?.delveFloors??1,lords,
    members:battle.actors.filter(actor=>isPlayerCharacter(actor)&&!actor.removedByHost).map(actor=>{
    endBoons(actor);
    noteExpedition(actor,map?.delveTheme??map?.pixel?.theme??'keep',status==='cleared'&&!side);
    for(const lord of lords)noteLord(actor,lord.name);
    const before=Object.hasOwn(run.start??{},actor.id)?run.start[actor.id]:null;
    const tally=run.tally?.[actor.id];
    const member={id:actor.id,name:actor.name,level:Number(actor.level)||1,xpBefore:xpAtLevel(before?.xp??actor.xp,actor.level),
      ...(tally&&{kills:tally.kills,downs:tally.downs,dealt:tally.dealt,...(tally.best&&{best:tally.best})}),
      ...((actor.dead||actor.hp<=0)&&{fell:true})};
    const purse=actor.delvePurse;
    const items=(actor.items??[]).filter(item=>item.delveLoot===run.id && (item.quantity??1)>0)
      .map(({delveLoot,attunedBy,curseBound,equipmentOrigin,...item})=>item);
    // Only a won delve pays out. Falling or giving up loses the gold and items; earned XP stays.
    const forfeit=!delvePaid(status);
    if(!forfeit && !actor.dead)for(const egg of warmEggs(actor,run.id))log(battle,actor.name+'’s '+egg.name.toLowerCase()+' is ready to hatch.');
    const payout={currency:forfeit?{}:purse?.currency??{},items:forfeit?[]:items,xp:purse?.xp??0};
    const now=haul(payout),lost=forfeit ? haul({currency:purse?.currency,items}) : null;
    if (payout.xp || now.copper || payout.items.length) run.payout[actor.id]=payout;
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
  const hero=battle.actors.find(actor=>actor.id===run.result.members[0]?.id);
  if(hero && delvePaid(status) && lords.length){
    const news=run.result.members.map(member=>member.name).join(', ')+' brought down '+lords.map(lord=>lord.name).join(' and ')+'.';
    log(battle,news);recordTale(battle,hero,'Delve won',news);
  }
  if(status==='defeated')delete battle.lootRolls;
  delete run.start;
  delete run.extraction;
  delete run.descent;
  delete run.tally;
  delete run.lords;
  delete battle.delveFinale;
  return run.result;
}

/** Apply with the hub's saved receipt, in the same revision, so a repeated return cannot pay twice. */
export function creditDelvePayout(battle,partyId,payout={}){
  for(const actor of battle.actors.filter(entry=>isPlayerCharacter(entry)&&actorPartyId(entry)===partyId)){
    const member=Object.hasOwn(payout,actor.id) && payout[actor.id];
    if(!member)continue;
    addDelveCoins(actor,member.currency,false);
    for(const item of member.items)grantInventoryItem(actor,structuredClone(item));
    actor.xp=xpAtLevel(actor.xp,actor.level)+member.xp;
    actor.earnedXp=(actor.earnedXp??0)+member.xp;
    actor.rewardsRevision=(actor.rewardsRevision??0)+1;
  }
}

export function extractionStatus(battle,map,actor,online){
  const status=delveOutcome(battle,map);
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
  // Each party remembers only its own heroes' part in it.
  const kept=story.delve[partyId].lastResult;
  const own={...kept,members:kept.members.filter(member=>battle.actors.some(actor=>actor.id===member.id&&actorPartyId(actor)===partyId))};
  recordDelve(battle,partyId,own);
  if(own.opened)kept.opened=own.opened;
  return true;
}

/** The one line that says how it went. */
export function delveHeadline(result){
  const place=SITES[result.site]?.side?SITES[result.site].name.replace(/^The /,'the '):placeName(result.theme),Place=place[0].toUpperCase()+place.slice(1);
  if(result.status==='spoils')return 'The party got out of '+place+' with the spoils.';
  return {cleared:Place+' was cleared.',withdrawn:'The party withdrew from '+place+'.',defeated:'The party fell in '+place+'.'}[result.status];
}

export function delveReceipt(result){
  if(!result)return null;
  const title=delveHeadline(result);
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
