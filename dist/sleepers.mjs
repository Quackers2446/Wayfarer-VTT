// A creature found asleep: it can be crept past, robbed, or struck first. It starts no fight until it wakes.
import {actorIsUp, condition, d20, distanceFt, log, occupies, removeCondition} from './combat.mjs';
import {putToStartingSleep} from './conditions.mjs';
import {equipmentDisadvantage} from './equipment.mjs';
import {passivePerception, stealthModifier} from './surprise.mjs';

/** How close is close, and how far a lid or a slither of coins carries. */
export const NEAR_FT=10,NOISE_FT=30;

export const slumbers=actor=>Boolean(actor?.sleeper && condition(actor,'Asleep'));
/** Asleep, it listens worse than it would awake; lulled deeper worse still, and restless a little better. */
export const sleeperDC=sleeper=>Math.max(2,Math.max(5,passivePerception(sleeper)-5)+(sleeper.sleeper?.stir??0));

export function putToSleep(battle,actor){
  putToStartingSleep(battle,actor);
  actor.sleeper={heard:[]};
}

export function wake(battle,sleeper){
  const asleep=condition(sleeper,'Asleep');
  if(asleep)removeCondition(sleeper,asleep);
}

const sleepersBy=(battle,actor,feet)=>(battle.actors??[]).filter(other=>slumbers(other) && actorIsUp(other) && occupies(other) &&
  other.sceneKey===actor.sceneKey && distanceFt(actor,other)<=feet);

/** Whether a square is close enough to a sleeper that nobody should be led there without choosing to. */
export const besideSleeper=(battle,actor,cell)=>sleepersBy(battle,{...actor,...cell},NEAR_FT).length>0;

/**
 * A hero does something a sleeper might hear: one Stealth check for each sleeper in earshot, once for
 * each such deed. The news is left on the sleeper for the screen to show, and `wokenBy` for the fight to start.
 */
function listen(battle,hero,deed,feet,random){
  if(hero.side!=='party' || !actorIsUp(hero) || !occupies(hero))return null;
  let woken=null;
  for(const sleeper of sleepersBy(battle,hero,feet)){
    const key=hero.id+'|'+deed;
    if(sleeper.sleeper.heard.includes(key))continue;
    sleeper.sleeper.heard.push(key);
    const dc=sleeperDC(sleeper),
      check=d20(stealthModifier(hero),{disadvantage:equipmentDisadvantage(hero,'dex',{stealth:true}),actor:hero,check:true,random,label:hero.name+' Stealth'}),
      quiet=check.total>=dc;
    const news=hero.name+(quiet?' keeps quiet':' is heard')+' (Stealth '+check.total+' vs '+dc+'). '+
      sleeper.name+(quiet?' sleeps on.':' wakes!');
    log(battle,news);
    sleeper.sleeper.news=news;
    if(!quiet){wake(battle,sleeper);sleeper.sleeper.wokenBy=hero.id;woken=sleeper;}
  }
  return woken;
}

/** After a hero moves: coming close, and treading on loose coins. Returns a sleeper this woke. */
export function creep(battle,map,hero,random=Math.random){
  const near=listen(battle,hero,'near',NEAR_FT,random);
  const coins=map?.pixel?.props?.some(prop=>prop.kind==='coins' && prop.x===hero.x && prop.z===hero.y);
  return listen(battle,hero,'coins:'+hero.x+':'+hero.y,coins?NOISE_FT:-1,random) ?? near;
}

/** A lid creaking back carries across the room. */
export const rummage=(battle,hero,source,random=Math.random)=>listen(battle,hero,'open:'+source.id,NOISE_FT,random);
