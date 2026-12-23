import {adventureScene} from './adventure-library/index.mjs';
import {setAdventureFlag} from './adventure-schema.mjs';
import {inAdventureFootprint} from './adventure-projection.mjs';
import {actorPartyId} from './parties.mjs';

const handlers = new Map();
const sceneBoards=new WeakMap(), activeTriggers=new WeakMap(), triggerActions=new Map();

export function bindAdventureBoard(battle,map) {
  if (map && battle?.actors) sceneBoards.set(battle.actors,map);
}

export const adventureBoard=battle=>sceneBoards.get(battle.actors);

export function registerTriggerAction(type,fn) {
  if (triggerActions.has(type)) throw Error('Duplicate trigger action '+type+'.');
  triggerActions.set(type,fn);
}

export function registerAdventureHandler(id, callbacks) {
  if (handlers.has(id)) throw Error('Duplicate adventure handler '+id+'.');
  handlers.set(id,callbacks);
}

/** Persist a delayed hazard footprint with its resolution initiative count. */
export function scheduleHazardTelegraph(battle, telegraph) {
  const entry = {
    ...structuredClone(telegraph),
    id:telegraph.id ?? globalThis.crypto.randomUUID(),
    name:telegraph.name || 'Lair hazard',
    cells:[...(telegraph.cells ?? [])],
    resolveTurn:telegraph.resolveTurn ?? 0,
    resolveActorId:Object.hasOwn(telegraph,'resolveActorId') ? telegraph.resolveActorId : battle.order?.[telegraph.resolveTurn ?? 0] ?? null,
    sceneKey:telegraph.sceneKey ?? null,
    partyId:telegraph.partyId ?? null,
    combatId:telegraph.combatId ?? battle.combatId ?? null,
    damage:telegraph.damage ?? '2d6',
    type:telegraph.type || 'fire',
  };
  battle.hazardTelegraphs = [...(battle.hazardTelegraphs ?? []), entry];
  return entry;
}

export function hazardMatchesEncounter(battle,hazard) {
  return !hazard.combatId || hazard.combatId===battle.combatId;
}

export function visibleHazardTelegraphs(battle,{sceneKey=null,partyId=null,visible=null}={}) {
  const shown=[];
  for (const hazard of battle.hazardTelegraphs ?? []) {
    if (!hazardMatchesEncounter(battle,hazard) || hazard.sceneKey && hazard.sceneKey!==sceneKey ||
        hazard.partyId && hazard.partyId!==partyId) continue;
    const cells=visible ? hazard.cells.filter(key=>visible.has(key)) : hazard.cells;
    if (cells.length) shown.push({id:hazard.id,name:hazard.name,cells,tint:hazard.tint,
      resolveRound:hazard.resolveRound,resolveTurn:hazard.resolveTurn});
  }
  return shown;
}

// Movement and action hooks stop after one handler claims the event. Setup and
// action discovery can collect results from every handler in blueprint order.
export function runAdventureHooks(event, battle, map, context = {}) {
  if (event==='ready') bindAdventureBoard(battle,map);
  const results=[];
  for (const hook of adventureScene(map)?.hooks ?? []) {
    if (hook.event!==event) continue;
    const handle=handlers.get(hook.handler)?.[event];
    if (!handle) throw Error('Missing adventure handler '+hook.handler+' for '+event+'.');
    const result=handle(battle,map,context);
    if (!result) continue;
    results.push(result);
    if (event==='step' || event==='approach' || event==='use') break;
  }
  return results;
}

function matches(when,event,map,context) {
  if (when.event!==event || when.prop && when.prop!==context.prop ||
      when.actorId && when.actorId!==context.target?.id || when.flag && when.flag!==context.flag ||
      when.round && when.round!==context.round) return false;
  if (!when.zone) return true;
  const zone={placement:{kind:'polygon',points:when.zone}};
  const {actor,previous}=context;
  return actor && previous && inAdventureFootprint(zone,map,actor.x,actor.y) &&
    !inAdventureFootprint(zone,map,previous.x,previous.y);
}

export function dispatchAdventureEvent(event,battle,map,context={}) {
  const scene=map ?? sceneBoards.get(battle.actors);
  const triggers=adventureScene(scene)?.triggers;
  if (!triggers?.length) return false;
  const active=activeTriggers.get(battle.actors) ?? new Set();
  activeTriggers.set(battle.actors,active);
  let applied=false;
  for (const trigger of triggers) {
    const partyId=trigger.scope==='party' ? actorPartyId(context.actor) : null;
    if (trigger.scope==='party' && !partyId) continue;
    const prefix=partyId ? partyId+':' : '';
    const once='trigger_'+(partyId ? partyId+'_' : '')+trigger.id;
    const stamp=JSON.stringify([scene.key,prefix,trigger.id]);
    if (active.has(stamp) || !matches(trigger.when,event,scene,context) ||
        !battle.round && trigger.do.some(action=>action.type==='fireEffect' && action.delay) ||
        trigger.once && battle.sceneProps?.[scene.key]?.[once]?.state==='used' ||
        !Object.entries(trigger.ifFlags ?? {}).every(([flag,value])=>(battle.flags?.[prefix+flag] ?? false)===value)) continue;
    active.add(stamp);
    try {
      for (const action of trigger.do) {
        const execute=triggerActions.get(action.type);
        if (!execute) throw Error('Missing trigger action '+action.type+'.');
        execute(battle,scene,action,{...context,partyId,triggerId:trigger.id});
      }
      if (trigger.once) {
        battle.sceneProps ??= {};
        battle.sceneProps[scene.key]={...battle.sceneProps[scene.key],[once]:{state:'used'}};
      }
      applied=true;
    } finally {
      active.delete(stamp);
    }
  }
  return applied;
}

export function writeSceneFlag(battle,map,key,value,context={}) {
  const {partyId}=context;
  const id=partyId ? partyId+':'+key : key;
  if (battle.flags?.[id]===value) return;
  setAdventureFlag(battle,key,value,{partyId});
  dispatchAdventureEvent('onFlagChanged',battle,map,{...context,flag:key});
}
registerTriggerAction('setFlag',(battle,map,action,context)=>writeSceneFlag(battle,map,action.key,action.value,context));
