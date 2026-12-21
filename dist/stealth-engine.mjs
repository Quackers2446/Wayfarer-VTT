import {lightSignature,perceivedLight,sceneLightReader,sightPerceptionPenalty} from './adventure-lighting.mjs';
import {adventureScene} from './adventure-library/index.mjs';
import {actorIsUp,addCondition,canSee,canTakeTurn,condition,d20,distanceFt,hasFeature,
  incapacitated,log,occupies,removeCondition,turnView} from './combat.mjs';
import {withActionEvent} from './action-events.mjs';
import {actorPartyId} from './parties.mjs';
import {parleyPassage} from './adventure-parley-data.mjs';
import {equipmentDisadvantage,equippedInfusion} from './equipment.mjs';
import {outsideCampFoe,shelterBlocksPath} from './camp-shelter.mjs';

export const usesAdventureStealth=map=>adventureScene(map)?.stealth===true;
const onScene=(actor,map)=>actor && (actor.sceneKey ?? map.key)===map.key;
const threats=(battle,map)=>battle.actors.filter(actor=>actor.side==='hostile' && actorIsUp(actor) &&
  occupies(actor) && onScene(actor,map) && !incapacitated(actor) && actor.vision?.enabled!==false);
const normalize=degrees=>((degrees%360)+360)%360;
const angle=(from,to)=>normalize(Math.atan2(to.y-from.y,to.x-from.x)*180/Math.PI);
const angularDistance=(a,b)=>Math.abs(normalize(a-b+180)-180);
const profile=(enemy,partyId,map)=>({
  range:enemy.vision?.range ?? enemy.sight ?? 30,
  width:enemy.vision?.angle ?? 120,
  facing:enemy.awareness?.[partyId]?.facing ?? enemy.vision?.facing ?? adventureScene(map)?.sentryFacings?.[enemy.origin] ?? 90,
});
function insideCone(enemy,point,view) {
  return distanceFt(enemy,point)<=view.range &&
    (distanceFt(enemy,point)<=5 || angularDistance(angle(enemy,point),view.facing)<=view.width/2);
}
function revealed(actor) {
  return {...actor,conditions:(actor.conditions ?? []).filter(entry=>entry.name!=='Hidden')};
}
function visualContact(battle,map,enemy,actor,partyId,readLight) {
  return insideCone(enemy,actor,profile(enemy,partyId,map)) && canSee(battle,enemy,revealed(actor),map,{readLight});
}

export const sentryVisualContact = (battle,map,enemy,actor) => visualContact(battle,map,enemy,actor,actorPartyId(actor));

export function hideFromEnemies(battle,actor,map,random=Math.random) {
  if (!actorIsUp(actor) || !occupies(actor) || incapacitated(actor)) throw Error('Choose a character who can hide.');
  if (condition(actor,'Hidden')) throw Error('This character is already hidden.');
  const partyId=actorPartyId(actor);
  if (threats(battle,map ?? {key:actor.sceneKey}).some(enemy=>usesAdventureStealth(map)
    ? visualContact(battle,map,enemy,actor,partyId) : canSee(battle,enemy,actor,map))) {
    throw Error('Move out of enemy sight before hiding.');
  }
  const modifier=actor.skillBonuses?.stealth ?? actor.ability.dex ?? 0;
  const reliable=hasFeature(actor,'Reliable Talent') && actor.proficientSkills?.includes('stealth');
  const {total}=d20(modifier,{actor,check:true,random,label:'Stealth',abilityFloor:reliable ? 10 : 0,
    advantage:Boolean(equippedInfusion(actor,'Replicate Magic Item · Boots of Elvenkind') || equippedInfusion(actor,'Replicate Magic Item · Cloak of Elvenkind')),
    disadvantage:equipmentDisadvantage(actor,'dex',{stealth:true})});
  addCondition(battle,actor,'Hidden',3600,{stealth:total});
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
  const partyId=actorPartyId(actor), hidden=condition(actor,'Hidden');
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
    const heard=hearing && distanceFt(enemy,actor)<=10 && !condition(enemy,'Deafened');
    if (!visible && !heard) continue;
    const passive=(enemy.passivePerception ?? (10+(enemy.skillBonuses?.perception ?? enemy.ability?.wis ?? 0))) -
      (visible ? sightPerceptionPenalty(battle,map,enemy,actor) : 0);
    const dim=visible && perceivedLight(battle,map,enemy,actor)==='dim';
    if (hidden && hidden.stealth>=passive && prior?.state!=='alerted') continue;
    if (visible && (prior?.state==='suspicious' || prior?.state==='alerted' ||
        !dim && distanceFt(enemy,actor)<=view.range*.8)) {
      enemy.awareness={...enemy.awareness,[partyId]:{state:'alerted',facing:angle(enemy,actor)}};
      if (hidden) removeCondition(actor,hidden);
      return enemy;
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
