// Talking a foe down. Not every delve fight has to be fought: the weak, the lone and the leaderless
// will listen. Persuade them and they stand down; frighten them and they run. Either way it counts as
// beating them, and a failed word can cost you the peace.
import {actorIsUp,occupies,incapacitated,distanceFt,canSee,d20,addInspiration,log,joinInitiative,spendObjectAction} from './combat.mjs';
import {xpForCR} from './encounter-rewards.mjs';
import {slumbers} from './sleepers.mjs';
import {actorPartyId,partyMembers} from './parties.mjs';
import {applyMoraleOutcome} from './enemy-ai-roles.mjs';
import {engageEnemy} from './exploration.mjs';
import {skillModifier} from './world-interactions.mjs';
import {recordAction,withActionEvent} from './action-events.mjs';

export const TALK_RANGE=30;
/** Things that have no say: no mind to change, or no tongue to hear it. */
const MINDLESS=new Set(['undead','construct','ooze','plant','elemental','beast']);
export const TALK_OPTIONS=[{id:'talk-persuade',label:'Persuade'},{id:'talk-intimidate',label:'Intimidate'}];

const crValue=cr=>{
  const raw=typeof cr==='object'&&cr!==null?cr.cr:cr;
  if(typeof raw==='number')return raw;
  const [top,bottom]=String(raw??'0').split('/').map(Number);
  return bottom?top/bottom:(top||0);
};
const delveFloor=map=>map?.module==='Delve'?map.pixel:null;
const lordIds=floor=>(floor?.foes??[]).filter(foe=>foe.leader).map(foe=>floor.id+':'+foe.id);
const hostile=actor=>actor?.side==='hostile'&&actorIsUp(actor)&&occupies(actor)&&!actor.escaped&&!actor.surrendered;
const partyLevel=(battle,actor)=>{
  const heroes=partyMembers(battle,actorPartyId(actor)).filter(hero=>!hero.dead);
  return heroes.length?heroes.reduce((sum,hero)=>sum+(hero.level??1),0)/heroes.length:(actor.level??1);
};

/** Why this creature will hear you out, or null when it will not. */
export function talkReasons(battle,map,target,actor){
  const floor=delveFloor(map);
  if(!floor||!hostile(target)||slumbers(target)||target.talkRefused)return null;
  const type=typeof target.creatureType==='string'?target.creatureType:'';
  if(MINDLESS.has(type)||(target.intelligence??10)<6)return null;
  const lords=lordIds(floor);
  if(lords.includes(target.id))return null;
  const reasons=[];
  if(crValue(target.cr)<=Math.max(.25,partyLevel(battle,actor)/4))reasons.push('weak');
  if(lords.length&&lords.every(id=>battle.actors.some(entry=>entry.id===id&&(entry.dead||entry.hp<=0))))reasons.push('leaderless');
  if(!battle.actors.some(entry=>entry.id!==target.id&&hostile(entry)&&entry.origin===target.origin&&!slumbers(entry)))reasons.push('alone');
  return reasons.length?reasons:null;
}

export function talkDC(battle,target,reasons){
  const hurt=target.maxHp&&target.hp<=target.maxHp/2;
  const dc=10+Math.ceil(crValue(target.cr)*2)-(reasons.includes('leaderless')?3:0)-(reasons.includes('alone')?2:0)-(hurt?2:0);
  return Math.min(20,Math.max(8,dc));
}

/** Everyone this hero could talk to from where they stand. */
export function talkTargets(battle,map,actor){
  if(!actorIsUp(actor)||!occupies(actor)||incapacitated(actor))return [];
  return battle.actors.filter(target=>target!==actor&&distanceFt(actor,target)<=TALK_RANGE&&talkReasons(battle,map,target,actor)&&canSee(battle,actor,target,map));
}

export function talkBlocker(battle,map,actor,target){
  const name=target?.name ?? 'That creature';
  if(!delveFloor(map) || !hostile(target))return name+' will not listen.';
  if(distanceFt(actor,target)>TALK_RANGE || !canSee(battle,actor,target,map))return 'Get within '+TALK_RANGE+' feet with a clear line of sight.';
  if(slumbers(target))return name+' is asleep.';
  if(target.talkRefused)return name+' already refused to listen.';
  if(MINDLESS.has(String(target.creatureType).toLowerCase()) || (target.intelligence??10)<6) {
    return name+' will not listen to persuasion or threats.';
  }
  if(lordIds(delveFloor(map)).includes(target.id))return name+' will not negotiate.';
  return name+' will not listen. Try when it is alone or its leader has fallen.';
}

const REASON_TEXT={weak:'is no match for you',leaderless:'has lost its leader',alone:'is on its own'};

function shareXp(battle,actor,target){
  if(target.xpAwarded)return '';
  target.xpAwarded=true;
  const total=Number.isFinite(target.rewardXp)?target.rewardXp:xpForCR(target.cr);
  const party=partyMembers(battle,actorPartyId(actor)).filter(hero=>!hero.dead&&!hero.homunculusOwner).sort((a,b)=>a.id.localeCompare(b.id));
  if(!total||!party.length)return '';
  const base=Math.floor(total/party.length),extra=total%party.length;
  const awards=party.map((hero,i)=>{
    const gained=base+(i<extra?1:0);
    hero.xp=(Number(hero.xp)||0)+gained;hero.earnedXp=(hero.earnedXp??0)+gained;hero.rewardsRevision=(hero.rewardsRevision??0)+1;
    return hero.name+' +'+gained+' XP';
  });
  target.xpAwards=awards;
  return ' · '+awards.join(' · ');
}

/**
 * Say something to a foe. `approach` is 'persuade' (it stands down and stays) or 'intimidate' (it runs).
 * In a fight this takes your action; out of one it is free.
 */
export function talkTo(battle,map,actor,target,approach='persuade',random=Math.random){
  if(!actorIsUp(actor)||incapacitated(actor))throw new Error('This character cannot act.');
  const reasons=target&&talkReasons(battle,map,target,actor);
  if(!reasons)throw new Error(talkBlocker(battle,map,actor,target));
  if(distanceFt(actor,target)>TALK_RANGE||!canSee(battle,actor,target,map))throw new Error('Get within '+TALK_RANGE+' feet, where '+target.name+' can see you.');
  spendObjectAction(battle,actor,'Talk');
  const skill=approach==='intimidate'?'Intimidation':'Persuasion',dc=talkDC(battle,target,reasons);
  return withActionEvent(battle,actor,{action:'Talk to '+target.name,kind:'check',target:target.name,targetActor:target.id},()=>{
    const roll=d20(skillModifier(actor,skill),{random,label:skill+' check',actor,check:true});
    addInspiration(actor,roll,random);
    const win=roll.total>=dc,margin=dc-roll.total;
    const why=reasons.map(reason=>REASON_TEXT[reason]).join(' and ');
    log(battle,actor.name+' tries to '+(approach==='intimidate'?'scare off ':'talk down ')+target.name+' ('+skill+' '+roll.total+' vs DC '+dc+'): '+target.name+' '+why+'.');
    if(win){
      const xp=shareXp(battle,actor,target);
      if(approach==='intimidate'){
        log(battle,target.name+' loses its nerve and bolts'+xp+'.');
        Object.assign(target,{escaped:true,hostility:'fled',x:null,y:null});
      }else{
        log(battle,target.name+' lowers its weapon and stands down'+xp+'.');
        applyMoraleOutcome(battle,map,target,'surrender',random,{plea:false});
      }
      recordAction(battle,actor,{action:'Talked down '+target.name,kind:'talk'});
      return {outcome:'won',roll};
    }
    // Close, and it simply will not be moved. Badly missed, it takes offence.
    if(margin<5&&roll.kept!==1){
      target.talkRefused=true;
      log(battle,target.name+' will not be moved, and will not hear another word.');
      return {outcome:'refused',roll};
    }
    target.talkRefused=true;
    log(battle,target.name+' snarls and comes at '+actor.name+'!');
    if(battle.round)joinInitiative(battle,target,random);
    else engageEnemy(battle,map,actor,target,true,random,{surprise:false});
    return {outcome:'fight',roll};
  });
}
