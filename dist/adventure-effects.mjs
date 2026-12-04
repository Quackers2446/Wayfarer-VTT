import {registerTriggerAction} from './adventure-triggers.mjs';
import {setAuthoredPropState} from './adventure-props.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {addEnvironmentZone,applyEnvironmentEffects} from './custom-spells.mjs';
import {actorIsUp,canStand,joinInitiative,log,occupies,placeToken} from './combat.mjs';
import {normalizedMapPoint} from './adventure-projection.mjs';
import {cellAt} from './map-grid.mjs';
import {beginParley,nearbyParleys} from './parley-engine.mjs';
import {withActionEvent} from './action-events.mjs';

registerTriggerAction('setPropState',(battle,map,action)=>setAuthoredPropState(battle,map,action.prop,action.state));
registerTriggerAction('spawnReinforcements',(battle,map,action,{random})=>{
  const actor=battle.actors.find(actor=>actor.id===action.actorId && (actor.sceneKey ?? map.key)===map.key);
  if (!actorIsUp(actor) || actor.side!=='hostile' || actor.x!=null || actor.y!=null) return;
  const cell=cellAt(map,action.point[0]*map.width,action.point[1]*map.height);
  if (!canStand(battle,actor,cell.x,cell.y,map)) return;
  placeToken(battle,actor,cell.x,cell.y,map);
  if (battle.round) joinInitiative(battle,actor,random);
  log(battle,actor.name+' arrives as reinforcements.');
});
registerTriggerAction('fireEffect',(battle,map,action,{actor,random})=>{
  if (!actorIsUp(actor)) return;
  withActionEvent(battle,actor,{kind:'hazard',action:action.name},()=>{
    const point=action.zone && occupies(actor) ? normalizedMapPoint(map,actor.x+.5,actor.y+.5) : null;
    if (action.effects) applyEnvironmentEffects(battle,map,actor,actor,
      environmentRule('trigger-effect',action.name,action.effects),action.dc,random ?? Math.random);
    if (point) addEnvironmentZone(battle,map,point,
      environmentRule('trigger-zone',action.name,action.zone.effects),action.dc,action.zone,{triggeredBy:action.effects ? null : actor,random});
  });
});
registerTriggerAction('openParley',(battle,map,action,{actor})=>{
  if (!actor || !nearbyParleys(battle,map,actor).includes(action.graph)) return;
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
