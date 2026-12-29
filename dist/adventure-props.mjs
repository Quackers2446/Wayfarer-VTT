import {perceivedLight,sightPerceptionPenalty} from './adventure-lighting.mjs';
import {spendStormAttack} from "./thundersmith-play.mjs";
import {dispatchAdventureEvent,runAdventureHooks,writeSceneFlag} from './adventure-triggers.mjs';
import {adventureId,adventurePropsFor,inAdventureFootprint,normalizedMapPoint,projectAdventureProp,propDelta,propDiscovered} from './adventure-projection.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {actorIsUp,canSee,canTakeTurn,d20,diceTerms,distanceFt,incapacitated,lineClear,log,rollDice,spendObjectAction,turnView,weaponTurnReason} from './combat.mjs';
import {actorCells} from './actor-space.mjs';
import {recordAction,withActionEvent} from './action-events.mjs';
import {addEnvironmentZone,applyEnvironmentEffects} from './custom-spells.mjs';
import {doorAdjacentCells,doorWithinReach} from './map-walls.mjs';
import {cellCenter} from './map-grid.mjs';
import {regionAt} from './encounters.mjs';
import {rerollSuccessfulD20} from './reactions.mjs';
import {loreholdCheck} from './lorehold-play.mjs';

const baseWalls=(battle,map)=>battle.wallData ?? map.wallData;
const propsFor=(battle,map)=>map ? adventurePropsFor(map,baseWalls(battle,map)) : [];
const propFor=(battle,map,id)=>propsFor(battle,map).find(prop=>adventureId(prop.id)===id);
function regionOf(map,actor) {
  const region=regionAt(map,...cellCenter(map,actor));
  return region?.key ?? region?.id;
}
function sightReach(battle,map,actor,position,feet,{perception=false}={}) {
  if (position.wall) return doorWithinReach(actor,position.wall,feet) &&
    doorAdjacentCells(position.wall).some(cell=>canSee(battle,actor,cell,map));
  return distanceFt(actor,position)<=feet &&
    (perception ? canSee(battle,actor,position,map) : lineClear(battle,actor,position,map));
}

function onDoorSide(actor,wall,side) {
  const x=actor.x+.5-(wall.x1+wall.x2)/2;
  const y=actor.y+.5-(wall.y1+wall.y2)/2;
  return {north:y<0,south:y>0,east:x>0,west:x<0}[side];
}

export function adventureFeatures(battle,map) {
  return propsFor(battle,map).flatMap(prop=>{
    const position=projectAdventureProp(prop,map,baseWalls(battle,map));
    const delta=propDelta(battle,map,prop.id);
    if (!position || !propDiscovered(prop,delta)) return [];
    // Doors already appear on the normal door overlay. Keep their feature card available to Use.
    const state=['broken','disarmed','used'].includes(delta.state) ? 'resolved' :
      delta.state==='triggered' ? 'triggered' : 'revealed';
    return [{...position,id:adventureId(prop.id),adventureKind:prop.kind,kind:prop.kind==='trap' ? 'trap' : 'mechanism',
      name:prop.name,state,presentAs:position.wall ? 'none' : 'prop',
      surfaceText:prop.discoveryText ?? prop.text ?? prop.name,truthText:prop.discoveryText ?? prop.text ?? prop.name}];
  });
}

/** Traps nobody has found yet, for the eyes of whoever laid them. */
export function unfoundTraps(battle,map){
  return propsFor(battle,map).flatMap(prop=>{
    const delta=propDelta(battle,map,prop.id);
    if (prop.kind!=='trap' || propDiscovered(prop,delta) || delta.state==='disarmed') return [];
    const position=projectAdventureProp(prop,map,baseWalls(battle,map));
    if (!position) return [];
    const note=prop.name+': nobody has found it yet. Only you can see it.';
    return [{...position,id:adventureId(prop.id),adventureKind:'trap',kind:'trap',name:prop.name,state:'revealed',unfound:true,
      presentAs:'prop',surfaceText:note,truthText:note}];
  });
}

function updateProp(battle,map,prop,changes) {
  const entries=battle.sceneProps ??= {};
  entries[map.key]={...entries[map.key],[prop.id]:{...propDelta(battle,map,prop.id),...changes}};
}

function followFlag(battle,map,prop,actor) {
  if (prop.flag) writeSceneFlag(battle,map,prop.flag.key,prop.flag.value,{
    actor,partyId:map.module==='YPHub' ? actor.partyId ?? 'party-1' : null,
  });
}

export function discoverAdventureProps(battle,map,actor,perception,{active=false,dimCheck,check,onHint}={}) {
  if (actor.side!=='party' || !actorIsUp(actor)) return [];
  const found=[];
  for (const prop of propsFor(battle,map)) {
    const delta=propDelta(battle,map,prop.id);
    if (prop.discoveryDC==null || propDiscovered(prop,delta)) continue;
    const position=projectAdventureProp(prop,map,baseWalls(battle,map));
    if (!position) continue;
    const skill=prop.discoverySkill ?? 'perception';
    const succeeds=penalty=>{
      if (!active) return skill==='perception' && perception-penalty>=prop.discoveryDC;
      if (check) return check(skill,skill==='perception' && penalty>0,prop.discoveryDC)>=prop.discoveryDC;
      return skill==='perception' && (penalty && dimCheck ? dimCheck() : perception)>=prop.discoveryDC;
    };
    if (position.wall) {
      if (!doorWithinReach(actor,position.wall,prop.hint || active ? 15 : 5)) continue;
      const cells=doorAdjacentCells(position.wall).filter(cell=>canSee(battle,actor,cell,map) &&
        perceivedLight(battle,map,actor,cell)!=='dark');
      if (!cells.length) continue;
      const penalty=Math.min(...cells.map(cell=>sightPerceptionPenalty(battle,map,actor,cell)));
      const inReach=active || doorWithinReach(actor,position.wall,5);
      if (!inReach || !onDoorSide(actor,position.wall,prop.obviousFrom) && !succeeds(penalty)) {
        if (prop.hint && !delta.hinted) {
          updateProp(battle,map,prop,{hinted:true});
          log(battle,prop.hint);
          onHint?.(prop.hint);
        }
        continue;
      }
    } else {
      const litTarget=position.regionId ? actor : position;
      if (perceivedLight(battle,map,actor,litTarget)==='dark' ||
          !(position.regionId ? position.regionId===regionOf(map,actor) :
        sightReach(battle,map,actor,position,active ? 15 : 5,{perception:true}))) continue;
      const penalty=sightPerceptionPenalty(battle,map,actor,litTarget);
      if (!succeeds(penalty)) continue;
    }
    updateProp(battle,map,prop,{discovered:true});
    if (position.wall) battle.wallRevision=(battle.wallRevision ?? 0)+1;
    log(battle,actor.name+' discovers '+prop.name+'.');
    if (prop.discoveryText) log(battle,prop.discoveryText);
    found.push({id:adventureId(prop.id),name:prop.name});
  }
  return found;
}

export function fireAdventureTraps(battle,map,actor,previous,random=Math.random) {
  if (!actorIsUp(actor) || actor.x==null || actor.y==null || actor.side!=='party') return [];
  const fired=[];
  for (const prop of propsFor(battle,map)) {
    const delta=propDelta(battle,map,prop.id);
    if (prop.kind!=='trap' || delta.state==='disarmed' || (delta.usesLeft ?? prop.uses ?? 1)<=0) continue;
    const cells=actorCells(actor);
    if (!cells.some(({x,y})=>inAdventureFootprint(prop,map,x,y))) continue;
    const origin=previous && actorCells({...actor,...previous}).some(({x,y})=>inAdventureFootprint(prop,map,x,y));
    if (origin) continue;
    updateProp(battle,map,prop,{discovered:true,state:'triggered',usesLeft:(delta.usesLeft ?? prop.uses ?? 1)-1});
    const at=projectAdventureProp(prop,map,baseWalls(battle,map));
    withActionEvent(battle,actor,{action:prop.name,kind:'hazard'},()=>{
      log(battle,actor.name+' triggers '+prop.name+'.');
      const triggerPoint=prop.zone ? prop.placement.point ?? normalizedMapPoint(map,actor.x+.5,actor.y+.5) : null;
      if (prop.effects) applyEnvironmentEffects(battle,map,actor,at ?? previous ?? actor,
        environmentRule(prop.id,prop.name,prop.effects),prop.dc,random);
      if (prop.zone) addEnvironmentZone(battle,map,triggerPoint,environmentRule(prop.id,prop.name,prop.zone.effects),
        prop.dc,prop.zone,{triggeredBy:prop.effects ? null : actor,random});
      followFlag(battle,map,prop,actor);
    });
    fired.push(prop.id);
    if (!actorIsUp(actor)) break;
  }
  return fired;
}

function reachableProp(battle,map,actor,id,feet=5) {
  const prop=propFor(battle,map,id);
  if (!prop) return null;
  const delta=propDelta(battle,map,prop.id);
  if (!propDiscovered(prop,delta)) throw Error('Search for a way to interact with that first.');
  const position=projectAdventureProp(prop,map,baseWalls(battle,map));
  if (!position || !(position.regionId ? position.regionId===regionOf(map,actor) : sightReach(battle,map,actor,position,feet))) {
    throw Error('Move within reach of the prop.');
  }
  return {prop,delta,position};
}

function checkProp(battle,actor,skill,dc,random,map) {
  const mod=actor.skillBonuses?.[skill] ?? actor.ability?.dex ?? 0;
  const lorehold=loreholdCheck(battle,actor,skill);
  const roll=d20(mod+lorehold.bonus,{actor,check:true,advantage:lorehold.advantage,random,label:skill+' check'});
  if (roll.total>=dc) rerollSuccessfulD20(battle,actor,roll,'checkSuccess',map,random);
  const success=roll.total>=dc;
  log(battle,actor.name+' rolls '+roll.total+' vs DC '+dc+(success ? ' and succeeds.' : ' and fails.'));
  return success;
}

export function useAdventureProp(battle,map,actor,id,random=Math.random) {
  const choice=reachableProp(battle,map,actor,id);
  if (!choice) return null;
  const {prop,delta,position}=choice;
  if (['used','broken','disarmed'].includes(delta.state)) throw Error('That prop has already been resolved.');
  if (position.wall && (delta.state ?? (prop.kind==='lockedDoor'||prop.requiresItem?'locked':'closed'))!=='locked') {
    return toggleAdventureDoor(battle,map,actor,id);
  }
  if (prop.kind==='trap' && (!prop.disarmDC || (delta.usesLeft ?? prop.uses ?? 1)<=0)) throw Error('This trap cannot be disarmed.');
  if (prop.kind==='destructible') throw Error('Aim a weapon at this object to break it.');
  const hasItem=(actor.items ?? []).some(item=>item.name?.toLowerCase()===prop.requiresItem?.toLowerCase() && (item.quantity ?? 1)>0);
  if (prop.requiresItem && !hasItem && !position.wall) throw Error('You need '+prop.requiresItem+'.');
  return withActionEvent(battle,actor,{action:'Use '+prop.name,kind:position.wall&&!hasItem?'lockpick':position.wall?'door':'ability'},()=>{
    spendObjectAction(battle,actor,'adventure-prop');
    if (position.wall) {
      if (!hasItem && !checkProp(battle,actor,'sleight of hand',15,random,map)) return {success:false};
      updateProp(battle,map,prop,{state:'closed'});
      battle.wallRevision=(battle.wallRevision ?? 0)+1;
    } else if (prop.kind==='trap') {
      if (!checkProp(battle,actor,'sleight of hand',prop.disarmDC,random,map)) return {success:false};
      updateProp(battle,map,prop,{state:'disarmed'});
    } else if (prop.kind==='lever') {
      const usesLeft=(delta.usesLeft ?? prop.uses ?? 1)-1;
      updateProp(battle,map,prop,{usesLeft,state:usesLeft ? 'visible' : 'used'});
    }
    if (prop.text) log(battle,prop.text);
    followFlag(battle,map,prop,actor);
    dispatchAdventureEvent("onPropUsed",battle,map,{actor,prop:prop.id,random});
    return {success:true};
  });
}

export function toggleAdventureDoor(battle,map,actor,id) {
  const found=reachableProp(battle,map,actor,id);
  if (!found?.position.wall) return null;
  const {prop,delta}=found;
  const old=delta.state ?? (prop.kind==='lockedDoor'||prop.requiresItem?'locked':'closed');
  if (old==='locked') throw Error('This door is locked. Use the door’s feature to unlock it.');
  if (old!=='open' && prop.opensFrom && !onDoorSide(actor,found.position.wall,prop.opensFrom)) {
    throw Error('The door has no latch on this side.');
  }
  const state=old==='open' ? 'closed' : 'open';
  updateProp(battle,map,prop,{state});
  battle.wallRevision=(battle.wallRevision ?? 0)+1;
  dispatchAdventureEvent("onPropUsed",battle,map,{actor,prop:prop.id});
  if (state==='open') runAdventureHooks('doorOpened',battle,map,{actor,door:{...found.position.wall,id}});
  return {state};
}

export function strikeAdventureProp(battle,map,actor,id,weapon,random=Math.random) {
  const prop=propFor(battle,map,id);
  if (prop?.kind!=='destructible') return null;
  const reach=weapon.longRange ?? weapon.normalRange ?? weapon.reach ?? 5;
  const {delta,position}=reachableProp(battle,map,actor,id,reach);
  if (delta.state==='broken') throw Error('That object is already broken.');
  if (!actorIsUp(actor) || incapacitated(actor) || actor.dragging || !Number.isFinite(weapon.bonus) || !diceTerms(weapon.damage)) {
    throw Error('Choose a conscious character with a free hand and a usable weapon.');
  }
  const turn=turnView(battle,actor);
  if (battle.round && (!canTakeTurn(battle,actor) || battle.movement || battle.classReaction)) throw Error('Wait for this character’s turn.');
  const blocked=battle.round && weaponTurnReason(turn,actor,weapon);
  if (blocked) throw Error(blocked);
  return withActionEvent(battle,actor,{action:weapon.name,kind:'attack',target:prop.name},()=>{
    spendStormAttack(actor,weapon);
    if (battle.round) {turn.action='attack';turn.attacksMade+=1;}
    const roll=d20(weapon.bonus,{random,disadvantage:Boolean(weapon.normalRange && distanceFt(actor,position)>weapon.normalRange),label:weapon.name});
    const hit=roll.kept===20 || roll.kept!==1 && roll.total>=prop.ac;
    const hp=hit ? Math.max(0,(delta.hp ?? prop.hp)-rollDice(weapon.damage,{random,doubleDice:roll.kept===20}).total) : delta.hp ?? prop.hp;
    if (hit) updateProp(battle,map,prop,{hp,...(!hp ? {state:'broken'} : {})});
    if (!hp) followFlag(battle,map,prop,actor);
    recordAction(battle,actor,{outcome:!hp?'Broken':hit?'Hit':'Miss',roll:roll.breakdown,total:roll.total});
    log(battle,!hp ? prop.name+' breaks.' : actor.name+(hit ? ' hits ' : ' misses ')+prop.name+'.');
    return {hit,hp};
  });
}

export function setAuthoredPropState(battle,map,id,state) {
  const prop=propFor(battle,map,adventureId(id));
  if (!prop) return false;
  updateProp(battle,map,prop,{state,...(state==='hidden' ? {discovered:false} : {discovered:true})});
  if (['secretDoor','lockedDoor'].includes(prop.kind)) battle.wallRevision=(battle.wallRevision ?? 0)+1;
  return true;
}
