import {registerTriggerAction,scheduleHazardTelegraph} from './adventure-triggers.mjs';
import {setAuthoredPropState} from './adventure-props.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {addEnvironmentZone,applyEnvironmentEffects} from './custom-spells.mjs';
import {actorIsUp,canStand,joinInitiative,log,occupies,placeToken} from './combat.mjs';
import {adventurePointCell,normalizedMapPoint} from './adventure-projection.mjs';
import {beginParley,nearbyParleys,sceneParley} from './parley-engine.mjs';
import {withActionEvent} from './action-events.mjs';
import {shapeCells} from './spell-shapes.mjs';
import {actorPartyId} from './parties.mjs';

registerTriggerAction('setPropState',(battle,map,action)=>setAuthoredPropState(battle,map,action.prop,action.state));
registerTriggerAction('spawnReinforcements',(battle,map,action,{random})=>{
  const actor=battle.actors.find(actor=>actor.id===action.actorId && (actor.sceneKey ?? map.key)===map.key);
  if (!actorIsUp(actor) || actor.escaped || actor.side!=='hostile' || actor.x!=null || actor.y!=null) return;
  const cell=adventurePointCell(map,action.point);
  if (!canStand(battle,actor,cell.x,cell.y,map)) return;
  placeToken(battle,actor,cell.x,cell.y,map);
  if (battle.round) joinInitiative(battle,actor,random);
  log(battle,actor.name+' arrives as reinforcements.');
});
/** Schedule an authored fireEffect for a later initiative count. */
export function scheduleDelayedFireEffect(battle,map,action,actor,{partyId=null,triggerId=null}={}) {
  if (!battle.round || !occupies(actor)) return null;
  const origin={x:actor.x,y:actor.y,...(actor.onDeck&&{onDeck:true})};
  const zone=action.zone;
  const radius=zone?.radius ?? 0;
  const cells=shapeCells({shape:radius ? 'circle' : 'point',radius},origin,origin,map);
  if (!cells.size) return null;
  const resolveRound=battle.round+action.delay;
  const entry=scheduleHazardTelegraph(battle,{
    id:`hazard:${actor.id}:${triggerId ?? action.name}:${battle.round}:${battle.turn}:${(battle.hazardTelegraphs ?? []).length}`,
    name:action.name,cells,resolveRound,resolveTurn:battle.turn,
    sceneKey:map.key,partyId,origin,dc:action.dc,
    effects:action.effects,zone,tint:zone?.tint,
  });
  log(battle,action.name+' is telegraphed for round '+resolveRound+'.');
  return entry;
}

registerTriggerAction('fireEffect',(battle,map,action,{actor,random,partyId,triggerId})=>{
  if (!actorIsUp(actor)) return;
  // A delayed hazard persists a telegraph footprint on the live overlay and
  // resolves on the authored initiative count instead of firing immediately.
  if (action.delay) {
    scheduleDelayedFireEffect(battle,map,action,actor,{partyId,triggerId});
    return;
  }
  withActionEvent(battle,actor,{kind:'hazard',action:action.name},()=>{
    const point=action.zone && occupies(actor) ? normalizedMapPoint(map,actor.x+.5,actor.y+.5) : null;
    if (action.effects) applyEnvironmentEffects(battle,map,actor,actor,
      environmentRule('trigger-effect',action.name,action.effects),action.dc,random ?? Math.random);
    if (point) addEnvironmentZone(battle,map,point,
      environmentRule('trigger-zone',action.name,action.zone.effects),action.dc,action.zone,{triggeredBy:action.effects ? null : actor,random});
  });
});
registerTriggerAction('openParley',(battle,map,action,{actor})=>{
  if (!actor || sceneParley(battle,map,actorPartyId(actor)) || !nearbyParleys(battle,map,actor).includes(action.graph)) return;
  const controller=battle.controllers?.[actor.id];
  if (battle.controllers && !controller) return;
  beginParley(battle,map,actor,action.graph,controller ?? 'local');
});
registerTriggerAction('toastStory',(battle,map,action,{partyId,triggerId})=>{
  const story=battle.story ??= {visited:[],rescued:false};
  const discoveries=story.discoveries ??= [];
  const key=JSON.stringify([map.key,partyId,triggerId,action.title]);
  if (!discoveries.some(entry=>entry.key===key)) discoveries.push({
    key,name:action.title,entries:[action.text],...(partyId ? {partyId} : {}),
  });
  if (!partyId) log(battle,action.text);
});
