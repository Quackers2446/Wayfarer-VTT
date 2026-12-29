// What happens on the way between the places on an open floor: ambushes, tracks, weather and travellers.
// A floor carries its own short list of them, met in order as the party covers new ground. Everything about
// which have happened lives in the battle, so every player sees the same road.
import {actorIsUp,addCondition,advanceTime,canStand,d20,distanceFt,incapacitated,lineClear,log,occupies,placeToken,recordDamage,rollDice,savingThrow} from './combat.mjs';
import {equipmentDisadvantage} from './equipment.mjs';
import {stealthModifier} from './surprise.mjs';
import {grantInventoryItem,skillModifier} from './world-interactions.mjs';
import {activeDelveId,addDelveCoins} from './delve-purse.mjs';
import {bearing,questView} from './delve-quest.mjs';
import {tell} from './delve-scenes.mjs';
import {withActionEvent} from './action-events.mjs';

const fail=message=>{throw Error(message);};
const roadOf=map=>map?.pixel?.road??null;
const state=battle=>battle.delveRoad??={seen:[],since:0,next:0,pool:{}};
/** New stretches of country walked before the next thing happens. */
const STRETCH=3;
/** A card can be answered from here, and is left behind past the second. */
const REACH=60,GONE=120;
const up=(battle,map)=>battle.actors.filter(actor=>actor.side==='party'&&actorIsUp(actor)&&occupies(actor)&&(actor.sceneKey??map.key)===map.key);
const level=map=>Math.max(1,...map.pixel.chests.map(chest=>chest.level??1));
const dcOf=map=>12+Math.floor(level(map)/4);
const coldDice=(map,small)=>level(map)>=5?(small?'2d6':'3d6'):(small?'1d4':'1d6');

/** The country between places, as against the places themselves. */
const wild=(map,x,y)=>{const area=map.pixel.area[y]?.[x];return area>=map.pixel.rooms.length?area:null;};

/**
 * Put the band waiting at this stop on the ground near somebody. Returns the one to start the fight with,
 * or null when there is nowhere for them to stand yet.
 */
function spring(battle,map,index,hero,{unaware=false}={}){
  const pool=state(battle).pool[index];
  if(!pool?.length)return null;
  const cells=[];
  for(let y=Math.max(0,hero.y-10);y<Math.min(map.rows,hero.y+11);y++)for(let x=Math.max(0,hero.x-10);x<Math.min(map.cols,hero.x+11);x++){
    const feet=distanceFt(hero,{x,y});
    if(feet>=20&&feet<=50&&lineClear(battle,hero,{x,y},map))cells.push({x,y,score:Math.abs(feet-30)});
  }
  cells.sort((a,b)=>a.score-b.score||a.y-b.y||a.x-b.x);
  const crowded={...battle,actors:[...battle.actors]},placed=[];
  for(const waiting of pool){
    const actor=structuredClone(waiting);
    const cell=cells.find(cell=>canStand(crowded,actor,cell.x,cell.y,map)&&
      up(battle,map).every(other=>distanceFt(other,cell)>=15));
    if(!cell)continue;
    placeToken(crowded,actor,cell.x,cell.y,map);
    actor.sceneKey=map.key;
    crowded.actors.push(actor);placed.push(actor);
  }
  if(!placed.length)return null;
  battle.actors.push(...placed);
  delete state(battle).pool[index];
  if(unaware)for(const foe of placed)addCondition(battle,foe,'Surprised',6);
  return placed[0];
}

/**
 * Called after anything that may have moved somebody, with the squares walked. Returns {ambush:{hero,foe}}
 * when a fight should start, {card:true} when something is waiting on an answer, or null.
 */
export function advanceRoad(battle,map,walked=[]){
  const road=roadOf(map);
  if(!road||!battle.sceneReady)return null;
  const travel=state(battle);
  for(const {x,y} of walked){
    const patch=wild(map,x,y);
    if(patch==null||travel.seen.includes(patch))continue;
    travel.seen.push(patch);travel.since++;
  }
  if(battle.round)return null;
  const heroes=up(battle,map);
  if(travel.pending){
    // Walk far enough from something and it is behind you. The weather comes along.
    if(!heroes.length||heroes.some(hero=>distanceFt(hero,travel.pending)<=GONE))return null;
    const stop=road[travel.pending.index];
    if(stop.kind==='blizzard')pushThrough(battle,map,heroes,Math.random,stop);
    else{delete travel.pool[travel.pending.index];tell(battle,stop.name,stop.left);}
    delete travel.pending;
    return null;
  }
  const stop=road[travel.next];
  if(!stop||travel.since<STRETCH)return null;
  // Whoever is out in the open, with nothing already on top of them.
  const hero=heroes.find(hero=>wild(map,hero.x,hero.y)!=null&&
    !battle.actors.some(foe=>foe.side==='hostile'&&actorIsUp(foe)&&occupies(foe)&&distanceFt(hero,foe)<=60));
  if(!hero)return null;
  const index=travel.next;
  if(stop.kind==='ambush'){
    const foe=spring(battle,map,index,hero);
    if(!foe)return null;
    travel.next++;travel.since=0;
    tell(battle,stop.name,stop.text);
    return {ambush:{hero,foe}};
  }
  travel.next++;travel.since=0;
  travel.pending={index,x:hero.x,y:hero.y};
  log(battle,stop.name+'. '+stop.text);
  return {card:true};
}

/** What the selected character can do about whatever is waiting, shaped like the other delve cards. */
export function roadCard(battle,map,actor){
  const pending=battle.delveRoad?.pending,road=roadOf(map);
  if(!pending||!road||battle.round||!actorIsUp(actor)||incapacitated(actor)||(actor.sceneKey??map.key)!==map.key)return null;
  const stop=road[pending.index],far=distanceFt(actor,pending)>REACH;
  const action=(id,label,disabled=false)=>({id:'road|'+id,label,disabled:disabled||far});
  const rations=actor.items?.some(item=>/^rations\b/i.test(item.name)&&(item.quantity??1)>0);
  const actions={
    tracks:[action('strike','Creep up on them (Survival)'),action('slip','Slip past (Stealth)')],
    blizzard:[action('shelter','Find shelter (Survival)'),action('push','Push through')],
    stranger:[action('feed',rations?'Share your rations':'Share your rations (you have none)',!rations),action('ask','Ask the way (Persuasion)'),action('leave','Walk on')],
    sledge:[action('dig','Dig it out (Athletics)'),action('leave','Walk on')],
  }[stop.kind];
  return {seat:actor.id+':road:'+pending.index,title:stop.name,text:stop.text+(far?' It is back the way you came.':''),actions,fixed:true};
}

function check(actor,skill,random){
  const stealth=skill==='Stealth';
  return d20(stealth?stealthModifier(actor):skillModifier(actor,skill),{random,label:actor.name+' '+skill,actor,check:true,
    ...(stealth&&{disadvantage:equipmentDisadvantage(actor,'dex',{stealth:true})})});
}

/** Everyone takes the weather on the chin: a Constitution save each, or the cold. */
function pushThrough(battle,map,heroes,random,stop){
  const dc=dcOf(map),lines=[];
  if(!battle.round)advanceTime(battle,600);
  for(const hero of heroes){
    const save=savingThrow(hero,'con',{battle,dc,map,random,damaging:true});
    if(!save.saved)recordDamage(battle,hero,rollDice(coldDice(map),{random}).total,stop.damage??'cold',stop.cause??'the blizzard',false,random);
    lines.push(hero.name+(save.saved?' holds up':stop.hurt??' is bitten by the cold')+' ('+save.total+' vs '+dc+')');
  }
  const [title,lead]=stop.pushed??['Into the white','You walk into it. '];
  tell(battle,title,lead+lines.join(', ')+'.');
}

/** Answer the card. Returns {ambush:{hero,foe}} when it ends in a fight. */
export function useRoad(battle,map,actor,choice,random=Math.random){
  const travel=state(battle),pending=travel.pending,road=roadOf(map);
  if(!pending||!road)fail('There is nothing to answer.');
  if(!actorIsUp(actor)||incapacitated(actor))fail('Choose a conscious character.');
  if(battle.round)fail('Not while there is fighting to do.');
  if(distanceFt(actor,pending)>REACH)fail('Walk back to it first.');
  const stop=road[pending.index],card=roadCard(battle,map,actor),chosen=card?.actions.find(entry=>entry.id==='road|'+choice);
  if(!chosen||chosen.disabled)fail('That is not something you can do here.');
  const dc=dcOf(map);
  let result=null;
  withActionEvent(battle,actor,{action:stop.name,kind:'ability'},()=>{
    delete travel.pending;
    if(choice==='leave'){delete travel.pool[pending.index];log(battle,stop.left);return;}
    if(stop.kind==='tracks'){
      const slip=choice==='slip',roll=check(actor,slip?'Stealth':'Survival',random),win=roll.total>=dc;
      const line=actor.name+' '+(slip?'leads the way round':'follows the tracks')+' ('+(slip?'Stealth':'Survival')+' '+roll.total+' vs '+dc+'). ';
      if(slip&&win){delete travel.pool[pending.index];tell(battle,stop.name,line+'Nothing stirs. You are past them.');return;}
      const foe=spring(battle,map,pending.index,actor,{unaware:!slip&&win});
      tell(battle,stop.name,line+(!foe?'The trail goes cold.':win?'You have them before they know it.':'They heard you coming.'));
      // Crept up on, they spotted nobody: the party is the one that starts it.
      if(foe)result={ambush:{hero:actor,foe,unaware:!slip&&win}};
    }else if(stop.kind==='blizzard'){
      const heroes=up(battle,map);
      if(choice==='push'){pushThrough(battle,map,heroes,random,stop);return;}
      const roll=check(actor,'Survival',random),line=actor.name+' looks for a lee (Survival '+roll.total+' vs '+dc+'). ';
      advanceTime(battle,3600);
      const [calm,rest]=stop.calm??['Out of the wind','an hour under an overhang, and it blows itself out. Nobody is the worse.'];
      const [poor,worse]=stop.poor??['A poor shelter','An hour of the wind finding every gap. Everyone is chilled to the bone.'];
      if(roll.total>=dc){tell(battle,calm,line+rest.charAt(0).toUpperCase()+rest.slice(1));return;}
      for(const hero of heroes)recordDamage(battle,hero,rollDice(coldDice(map,true),{random}).total,stop.damage??'cold','a poor shelter',false,random);
      tell(battle,poor,line+worse);
    }else if(stop.kind==='stranger'){
      if(choice==='feed'){
        const food=actor.items.find(item=>/^rations\b/i.test(item.name)&&(item.quantity??1)>0),runId=activeDelveId(battle);
        food.quantity=(food.quantity??1)-1;
        if(!food.quantity)actor.items.splice(actor.items.indexOf(food),1);
        grantInventoryItem(actor,{name:'Potion of Healing',reference:'dmg|potion of healing',magic:true,formula:'2d4+2',quantity:1,...(runId&&{delveLoot:runId})});
        actor.rewardsRevision=(actor.rewardsRevision??0)+1;
        tell(battle,stop.name,'“You’ll want this more than I will.” '+actor.name+' is given a Potion of Healing. '+whereNext(battle,map,actor));
        return;
      }
      const roll=check(actor,'Persuasion',random),line=actor.name+' asks the way (Persuasion '+roll.total+' vs '+dc+'). ';
      tell(battle,stop.name,line+(roll.total>=dc?whereNext(battle,map,actor):stop.vague??'The answer is all chattering teeth, and no use to anyone.'));
    }else{
      const roll=check(actor,'Athletics',random),line=actor.name+' digs (Athletics '+roll.total+' vs '+dc+'). ';
      if(roll.total<dc){
        recordDamage(battle,actor,rollDice(coldDice(map,true),{random}).total,stop.damage??'cold',stop.cause??'frozen fingers',false,random);
        tell(battle,stop.name,line+(stop.stuck??'The ice keeps what it has, and takes the feeling out of your hands.'));return;
      }
      const gp=level(map)*3,runId=activeDelveId(battle);
      // Found on the delve, so lost with it if the party falls.
      addDelveCoins(actor,{gp},Boolean(runId));
      grantInventoryItem(actor,{name:'Rations (1 day)',reference:'rations (1 day)|phb',weight:2,quantity:2,...(runId&&{delveLoot:runId})});
      actor.rewardsRevision=(actor.rewardsRevision??0)+1;
      tell(battle,stop.name,line+'A strongbox and dry stores: '+gp+' gp and two days of rations.');
    }
  });
  return result;
}

/** The nearest place still holding something, told as a traveller would. */
function whereNext(battle,map,actor){
  const leads=questView(battle,map,actor)?.leads??[];
  const lead=leads.slice().sort((a,b)=>a.ft-b.ft)[0];
  return lead?'“'+lead.name+'? '+bearing({x:actor.x,z:actor.y},lead)+' of here, about '+lead.ft+' feet.”':'“You have seen more of this country than I have.”';
}
