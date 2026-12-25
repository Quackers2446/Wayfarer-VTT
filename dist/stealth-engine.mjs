import {lightSignature,perceivedLight,sceneLightReader} from './adventure-lighting.mjs';
import {wornWondrous} from './wondrous-items.mjs';
import {adventureScene} from './adventure-library/index.mjs';
import {actorIsUp,addCondition,canSee,canTakeTurn,condition,d20,distanceFt,hasFeature,
  incapacitated,lineClear,log,occupies,removeCondition,turnView} from './combat.mjs';
import {withActionEvent} from './action-events.mjs';
import {actorPartyId} from './parties.mjs';
import {parleyPassage} from './adventure-parley-data.mjs';
import {equipmentDisadvantage,equippedInfusion} from './equipment.mjs';
import {outsideCampFoe,shelterBlocksPath} from './camp-shelter.mjs';
import {passivePerception,stealthModifier} from './surprise.mjs';

export const usesAdventureStealth=map=>adventureScene(map)?.stealth===true;
const HIDE_DISTANCE_FT=60,HIDE_SECONDS=60,CLOSE_SIGHT_FT=10,IN_PLAIN_SIGHT_DC=30;
const onScene=(actor,map)=>actor && (actor.sceneKey ?? map.key)===map.key;
const threats=(battle,map)=>battle.actors.filter(actor=>actor.side==='hostile' && actorIsUp(actor) &&
  occupies(actor) && onScene(actor,map) && !actor.surrendered && !incapacitated(actor) && actor.vision?.enabled!==false);
const normalize=degrees=>((degrees%360)+360)%360;
const angle=(from,to)=>normalize(Math.atan2(to.y-from.y,to.x-from.x)*180/Math.PI);
const angularDistance=(a,b)=>Math.abs(normalize(a-b+180)-180);
const facing=(enemy,partyId,map)=>enemy.awareness?.[partyId]?.facing ?? enemy.vision?.facing ??
  adventureScene(map)?.sentryFacings?.[enemy.origin] ?? (usesAdventureStealth(map) ? 90 : null);
const profile=(enemy,partyId,map)=>({
  range:enemy.vision?.range ?? enemy.sight ?? 30,
  width:enemy.vision?.angle ?? 120,
  facing:facing(enemy,partyId,map) ?? 90,
});
function insideCone(enemy,point,view) {
  return distanceFt(enemy,point)<=view.range &&
    (distanceFt(enemy,point)<=5 || angularDistance(angle(enemy,point),view.facing)<=view.width/2);
}
function visualContact(battle,map,enemy,actor,partyId,readLight) {
  return insideCone(enemy,actor,profile(enemy,partyId,map)) && canSee(battle,enemy,actor,map,{readLight,ignoreHidden:true});
}

export const sentryVisualContact = (battle,map,enemy,actor) => visualContact(battle,map,enemy,actor,actorPartyId(actor));

/** A visible observer notices a tie. At close range in their eyeline, the roll must also reach 30. */
function stealthDC(map,observer,target,light=null) {
  const direction=facing(observer,actorPartyId(target),map);
  const inFront=direction==null || angularDistance(angle(observer,target),direction)<=(observer.vision?.angle ?? 120)/2;
  const close=light && inFront && distanceFt(observer,target)<=CLOSE_SIGHT_FT;
  const penalty=light==='dim' ? 5 : 0;
  return Math.max(passivePerception(observer)+1-penalty,close ? IN_PLAIN_SIGHT_DC : 0);
}

export function hideBlocksSight(map,observer,target,light) {
  const hidden=condition(target,'Hidden');
  const scene=target.sceneKey ?? map?.key;
  if(!hidden || hidden.hideScene && scene && scene!==hidden.hideScene)return false;
  // Preserve scripted ambushes and monsters' existing reveal rules.
  return target.side!=='party' || !Number.isFinite(hidden.stealth) || hidden.stealth>=stealthDC(map,observer,target,light);
}

export function hideDistanceLeft(actor) {
  const hidden=condition(actor,'Hidden');
  return Number.isFinite(hidden?.stealth) ? hidden.hideFeet ?? HIDE_DISTANCE_FT : null;
}

/** Count real ground covered, regardless of the movement cost of each square. */
export function spendHideDistance(battle,map,actor,from,hidden=condition(actor,'Hidden')) {
  if(!Number.isFinite(hidden?.stealth) || actor.side!=='party')return false;
  const scene=actor.sceneKey ?? map?.key;
  const traveled=5*Math.max(Math.abs(actor.x-from.x),Math.abs(actor.y-from.y));
  if(condition(actor,'Hidden')===hidden && (!hidden.hideScene || hidden.hideScene===scene)) {
    hidden.hideScene=scene;
    if(hidden.hideFeet==null)hidden.expires=Math.min(hidden.expires,(battle.elapsed ?? 0)+HIDE_SECONDS);
    hidden.hideFeet=Math.max(0,(hidden.hideFeet ?? HIDE_DISTANCE_FT)-traveled);
    if(hidden.hideFeet>0)return false;
  }
  removeCondition(actor,hidden);
  log(battle,actor.name+' needs a fresh Hide check to keep sneaking.');
  return true;
}

function canHear(battle,map,enemy,actor) {
  return (!map || onScene(enemy,map) && onScene(actor,map)) &&
    distanceFt(enemy,actor)<=CLOSE_SIGHT_FT && !condition(enemy,'Deafened') &&
    lineClear(battle,enemy,actor,map);
}

export function hearsHiddenExplorer(battle,map,enemy,actor) {
  const hidden=condition(actor,'Hidden');
  return Number.isFinite(hidden?.stealth) && hidden.stealth<stealthDC(map,enemy,actor) && canHear(battle,map,enemy,actor);
}

const safeFrom=(battle,map,actor,enemy)=>parleyPassage(battle,map,actorPartyId(actor),enemy) ||
  outsideCampFoe(battle,map,actor,enemy) || shelterBlocksPath(battle,map,actor,enemy);

export function detectCombatHide(battle,map,actor) {
  if(!map || actor.side!=='party' || !condition(actor,'Hidden'))return;
  const observer=threats(battle,map).find(enemy=>battle.order.includes(enemy.id) && !safeFrom(battle,map,actor,enemy) &&
    distanceFt(enemy,actor)<=profile(enemy,actorPartyId(actor),map).range && canSee(battle,enemy,actor,map));
  if(!observer)return;
  removeCondition(actor,condition(actor,'Hidden'));
  log(battle,observer.name+' spots '+actor.name+'.');
}

export function hideFromEnemies(battle,actor,map,random=Math.random) {
  if (!actorIsUp(actor) || !occupies(actor) || incapacitated(actor)) throw Error('Choose a character who can hide.');
  const scene=map ?? {key:actor.sceneKey};
  const stale=actor.conditions?.find(effect=>effect.name==='Hidden' && effect.hideScene);
  if(stale?.hideScene && stale.hideScene!==(actor.sceneKey ?? scene.key))removeCondition(actor,stale);
  if (condition(actor,'Hidden')) throw Error('This character is already hidden.');
  const partyId=actorPartyId(actor);
  const modifier=stealthModifier(actor);
  const reliable=hasFeature(actor,'Reliable Talent') && actor.proficientSkills?.includes('stealth');
  const {total}=d20(modifier,{actor,check:true,battle,map:scene,random,label:'Stealth',abilityFloor:reliable ? 10 : 0,
    advantage:Boolean(equippedInfusion(actor,'Replicate Magic Item · Boots of Elvenkind') || equippedInfusion(actor,'Replicate Magic Item · Cloak of Elvenkind') ||
      wornWondrous(actor,'cloak-of-the-bat')),
    disadvantage:equipmentDisadvantage(actor,'dex',{stealth:true})});
  let required=-Infinity;
  for(const enemy of threats(battle,scene)){
    if(safeFrom(battle,scene,actor,enemy) || distanceFt(enemy,actor)>profile(enemy,partyId,scene).range)continue;
    const visible=!battle.round && usesAdventureStealth(scene)
      ? visualContact(battle,scene,enemy,actor,partyId) : canSee(battle,enemy,actor,scene);
    if(visible)required=Math.max(required,stealthDC(scene,enemy,actor,perceivedLight(battle,scene,enemy,actor)));
    if(canHear(battle,scene,enemy,actor))required=Math.max(required,stealthDC(scene,enemy,actor));
  }
  if(total<required){
    log(battle,actor.name+' fails to hide (Stealth '+total+' against '+required+').');
    return total;
  }
  addCondition(battle,actor,'Hidden',HIDE_SECONDS,{stealth:total,hideScene:actor.sceneKey ?? scene.key,hideFeet:HIDE_DISTANCE_FT});
  log(battle,actor.name+' hides with a Stealth check of '+total+'.');
  return total;
}

export function hideAction(battle,actor,map,random=Math.random) {
  const turn=turnView(battle,actor);
  if (battle.movement || battle.classReaction) throw Error('Resolve the pending reaction first.');
  if (battle.round && (!canTakeTurn(battle,actor) || turn.action)) throw Error('Hide requires your action.');
  return withActionEvent(battle,actor,{action:'Hide',kind:'check'},()=>{
    const total=hideFromEnemies(battle,actor,map,random);
    if (battle.round) turn.action='hide';
    return total;
  });
}

/** Evaluate nearby threats against a stored Hide result. No step rolls. */
export function observeExplorationStep(battle,map,actor,{ignore=null,foes=null,hearing=true}={}) {
  if (!usesAdventureStealth(map) || battle.round || actor?.side!=='party' || !onScene(actor,map) ||
      !actorIsUp(actor) || !occupies(actor)) return null;
  const partyId=actorPartyId(actor);
  for (const enemy of threats(battle,map)) {
    if (foes && !foes.has(enemy.id)) continue;
    if (outsideCampFoe(battle,map,actor,enemy) || shelterBlocksPath(battle,map,actor,enemy)) continue;
    if (parleyPassage(battle,map,partyId,enemy) || ignore &&
      (enemy.name===ignore.npc || enemy.statName===ignore.npc || enemy.origin===ignore.region ||
        ignore.guardOrigins?.includes(enemy.origin))) continue;
    const view=profile(enemy,partyId,map);
    if (distanceFt(enemy,actor)>view.range) continue;
    const prior=enemy.awareness?.[partyId];
    const visible=visualContact(battle,map,enemy,actor,partyId);
    const heard=hearing && canHear(battle,map,enemy,actor);
    if (!visible && !heard) continue;
    const light=visible ? perceivedLight(battle,map,enemy,actor) : null;
    const hidden=condition(actor,'Hidden');
    const concealed=hidden && (!hidden.hideScene || hidden.hideScene===(actor.sceneKey ?? map.key));
    if (concealed && (!visible || hidden.stealth>=stealthDC(map,enemy,actor,light)) &&
        (!heard || hidden.stealth>=stealthDC(map,enemy,actor))) continue;
    if (visible && (concealed || prior?.state==='suspicious' || prior?.state==='alerted' ||
        light!=='dim' && distanceFt(enemy,actor)<=view.range*.8)) {
      enemy.awareness={...enemy.awareness,[partyId]:{state:'alerted',facing:angle(enemy,actor)}};
      if (hidden) removeCondition(actor,hidden);
      return enemy;
    }
    if (heard && concealed) {
      removeCondition(actor,hidden);
      log(battle,actor.name+' is heard nearby.');
    }
    if (prior?.state!=='alerted' && prior?.state!=='suspicious') {
      enemy.awareness={...enemy.awareness,[partyId]:{state:'suspicious',facing:angle(enemy,actor)}};
    }
  }
  return null;
}

export function alertedEnemyIds(battle,map,actor) {
  if (!usesAdventureStealth(map)) return [];
  const party=actorPartyId(actor);
  return threats(battle,map).filter(enemy=>enemy.awareness?.[party]?.state==='alerted').map(enemy=>enemy.id);
}

const overlayCache=new WeakMap();
export function scopedSightCones(battle,map,{roomId,sceneKey,partyId,visible,permitted=visible,visibleActors}) {
  if (!usesAdventureStealth(map) || battle.round || !roomId || sceneKey!==map.key || !partyId || !visible || !permitted) return [];
  const enemies=threats(battle,map).filter(enemy=>visible.has(enemy.x+':'+enemy.y) && permitted.has(enemy.x+':'+enemy.y) && visibleActors?.has(enemy.id));
  const signature=JSON.stringify([roomId,sceneKey,partyId,battle.wallRevision,lightSignature(battle,map),enemies.map(enemy=>
    [enemy.id,enemy.x,enemy.y,profile(enemy,partyId,map),enemy.awareness?.[partyId]?.state])]);
  const cached=overlayCache.get(visible);
  if (cached?.signature===signature && cached.permitted===permitted) return cached.cones;
  const readLight=sceneLightReader(battle,map);
  const cones=enemies.map(enemy=>{
    const view=profile(enemy,partyId,map),cells=[];
    const radius=Math.ceil(view.range/5);
    for (let y=Math.max(0,enemy.y-radius);y<=Math.min(map.rows-1,enemy.y+radius);y++) {
      for (let x=Math.max(0,enemy.x-radius);x<=Math.min(map.cols-1,enemy.x+radius);x++) {
        if (visible.has(x+':'+y) && permitted.has(x+':'+y) && visualContact(battle,map,enemy,{x,y},partyId,readLight)) cells.push({x,y});
      }
    }
    return {cells,state:enemy.awareness?.[partyId]?.state ?? 'unaware'};
  });
  overlayCache.set(visible,{signature,permitted,cones});
  return cones;
}
