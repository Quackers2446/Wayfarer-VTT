import {actorPartyId,isPlayerCharacter} from './parties.mjs';
import {economyOf} from './character-sync.mjs';
import {coinsFromCopper,copperBalance} from './coin-purse.mjs';
import {hubExpeditionKey} from './hub-expeditions.mjs';
import {endInitiative} from './combat.mjs';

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
  (battle.story??={}).delveRun={id,start:Object.fromEntries(battle.actors.filter(isPlayerCharacter).map(actor=>[actor.id,haul(actor)]))};
}

export function recordDelveArrival(battle,actor){
  const start=battle.story?.delveRun?.start;
  if (start && !Object.hasOwn(start,actor.id)) start[actor.id]=haul(actor);
}

export const delveResult = battle => battle.story?.delveRun?.result;

export function delveLootBlock(battle,map,source){
  if(map?.module!=='Delve')return '';
  if(delveResult(battle))return 'This delve has ended.';
  if(source?.lock&&!battle.delveFixtures?.[source.lock]?.solved)return 'The levers still hold it shut.';
  return map.pixel?.chests?.some(chest=>chest.id===source?.id&&chest.boss)&&!delveWon(battle,map)?
    'Defeat the lord to open this chest.':'';
}

export function finishDelve(battle,map,status){
  const story=battle.story??={};
  const run=story.delveRun??={id:map.key.replace(/^delve-/,'')};
  if(run.result)return run.result;
  run.result={id:run.id,status,theme:map?.pixel?.theme??'keep',members:battle.actors.filter(actor=>isPlayerCharacter(actor)&&!actor.removedByHost).map(actor=>{
    const before=Object.hasOwn(run.start??{},actor.id)?run.start[actor.id]:null;
    const member={id:actor.id,name:actor.name};
    if(!before)return member;
    const now=haul(actor);
    return {...member,copper:now.copper-before.copper,xp:now.xp-before.xp,
      items:Object.entries(now.items).map(([name,count])=>[name,count-(Object.hasOwn(before.items,name)?before.items[name]:0)])
        .filter(([,count])=>count>0)};
  })};
  delete run.start;
  delete run.extraction;
  return run.result;
}

export function extractionStatus(battle,map,actor,online){
  const status=delveWon(battle,map)?'cleared':'withdrawn';
  const extraction=battle.story?.delveRun?.extraction;
  const votes=extraction?.status===status?extraction.votes:[];
  const holder=battle.controllers?.[actor.id];
  const waiting=new Map();
  if(holder)for(const member of battle.actors){
    const player=battle.controllers?.[member.id];
    if(player&&isPlayerCharacter(member)&&!member.dead&&member.hp>0&&actorPartyId(member)===actorPartyId(actor)&&
      (!online||online.has(player))&&!votes.includes(player))waiting.set(player,member.name);
  }
  return {status,votes,holder,waiting};
}

export function voteToExtract(battle,map,actor,online){
  if(delveResult(battle))return true;
  if(battle.lootRolls?.length)throw Error('Finish the pending loot rolls before leaving.');
  const {status,votes,holder,waiting}=extractionStatus(battle,map,actor,online);
  if(online&&!holder)throw Error('Select a character you’ve claimed to confirm extraction.');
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

export function saveDelveResult(battle,partyId,id,result){
  const story=battle.story??={};
  const key=hubExpeditionKey('Delve',partyId);
  if(result?.id!==id||story.hubExpeditions?.[key]?.id!==id)return false;
  const {step=0,theme}=story.delve?.[partyId]??{};
  (story.delve??={})[partyId]={step,...(theme&&{theme}),ready:[],lastResult:structuredClone(result)};
  delete story.hubExpeditions[key];
  return true;
}

export function delveReceipt(result){
  if(!result)return null;
  const place={underdark:'the Underdark',forge:'Dragon’s Forge'}[result.theme]??'the Count’s Keep';
  const title={cleared:place[0].toUpperCase()+place.slice(1)+' was cleared.',withdrawn:'The party withdrew from '+place+'.',defeated:'The party fell in '+place+'.'}[result.status];
  const delta=(amount,unit)=>amount?(amount>0?'+':'−')+Math.abs(amount)+' '+unit:'';
  const rows=(result.members??[]).map(member=>{
    if(member.copper==null)return {name:member.name,summary:'Haul unavailable'};
    const coins=Object.entries(coinsFromCopper(Math.abs(member.copper))).filter(([,amount])=>amount)
      .map(([unit,amount])=>amount+' '+unit).join(' ');
    const changes=[coins?(member.copper>0?'+':'−')+coins:'',delta(member.xp,'XP'),
      ...(member.items??[]).map(([name,count])=>name+' × '+count)].filter(Boolean);
    return {name:member.name,summary:changes.join(', ')||'No change'};
  });
  return {title,rows};
}
