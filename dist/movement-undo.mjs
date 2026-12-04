import {sortedStringify} from './session-commands.mjs';
import {recordAction} from './action-events.mjs';
import {canStand, exploreToken, movementGroup, moveToken, previewMovement} from './combat.mjs';
import {clientFloorBattle} from './room-state.mjs';
import {viewerVision} from './dynamic-fog.mjs';
import {exploredCells, hasExplored} from './fog-memory.mjs';
import {createInspirationReplay} from './inspiration-roll.mjs';
import {triggerFeaturesAt} from './world-interactions.mjs';

const fogFields = ['fogMemory','fogMemoryByActor','explored'];
const encoded = value => sortedStringify(JSON.parse(JSON.stringify(value)));
const same = (left,right) => encoded(left) === encoded(right);
const point = ({x,y}) => ({x,y});
const eventHistory = battle => battle.actionEvents ?? battle.monsterEvents ?? [];
const emptySharedTurn = {dash:0,action:null,attacksMade:0,bonusUsed:false,cast:null,martialAttack:false,
  kiAction:false,flurry:0,actionSurged:false,deathRolled:false,beastMultiattack:false,astralOnly:true};

function moveBudget(battle,id) {
  if (!battle.round) return [0,null,null];
  if (battle.order[battle.turn] === id) return [1,battle.spent ?? 0,null];
  return [2,battle.sharedTurns?.[id]?.spent ?? null,battle.earlyMovement?.[id] ?? null];
}

function resetBudget(battle,id,[kind,spent,early]) {
  if (kind===1) battle.spent=spent;
  if (kind!==2) return;
  if (spent==null) {
    delete battle.sharedTurns?.[id];
    if (!Object.keys(battle.sharedTurns ?? {}).length) delete battle.sharedTurns;
  } else battle.sharedTurns[id].spent=spent;
  if (early==null) {
    delete battle.earlyMovement?.[id];
    if (!Object.keys(battle.earlyMovement ?? {}).length) delete battle.earlyMovement;
  } else (battle.earlyMovement ??= {})[id]=early;
}

function terrainFor(state,sceneKey) {
  return state.currentMap.key===sceneKey ? state.battle : state.world?.maps?.[sceneKey]?.environment;
}

function moveRevealedFog(state,sceneKey,event,controller) {
  const scene=terrainFor(state,sceneKey);
  const map=state.currentMap.key===sceneKey ? state.currentMap : state.world?.maps?.[sceneKey]?.map;
  if (!map) return true;
  const board=clientFloorBattle(state,map);
  const mover=board.actors.find(actor=>actor.id===event.actor);
  if (!mover) return true;
  // Check every intermediate position even when fog is configured to forget.
  const remembered=scene?.fogSettings?.remember!==false;
  const holder=controller ? {fogMemory:scene?.fogMemoryByActor?.[mover.id]} : scene;
  const memory=remembered && exploredCells(holder ?? {},map);
  const initial=viewerVision(board,map,controller).visible;
  for (const step of event.path) {
    const preview={...board,actors:board.actors.map(actor=>actor===mover
      ? {...actor,x:step.x,y:step.y,absoluteAltitudeFt:step.absolute ?? actor.absoluteAltitudeFt} : actor)};
    const sight=viewerVision(preview,map,controller).visible;
    for (const cell of sight) {
      if (initial.has(cell)) continue;
      const [x,y]=cell.split(':').map(Number);
      if (!memory || !hasExplored(memory,x,y)) return true;
    }
  }
  return false;
}

function normalizedMoveState(state,id,sceneKey,budget,origin,compareFog) {
  const copy=structuredClone(state), battle=copy.battle;
  const actors=battle.actors;
  const mover=actors.find(actor=>actor.id===id);
  Object.assign(mover,origin);
  if (mover.absoluteAltitudeFt===0) delete mover.absoluteAltitudeFt;
  if (battle.movement==null) delete battle.movement;
  if (!battle.spellZones?.length) delete battle.spellZones;
  actors.sort((a,b)=>a.id.localeCompare(b.id));
  resetBudget(battle,id,budget);
  delete battle.actionEvents;
  delete battle.log;
  delete battle.elapsed;
  if (!compareFog) {
    for (const fog of fogFields) if (terrainFor(copy,sceneKey)) delete terrainFor(copy,sceneKey)[fog];
  }
  if (copy.room) delete copy.room.updatedAt;
  const scene=copy.world?.maps?.[sceneKey];
  if (scene?.partyPositions?.[id]) scene.partyPositions[id]=origin;
  if (scene?.environment) {
    if (!scene.environment.spellZones?.length) delete scene.environment.spellZones;
    if (!compareFog) for (const fog of fogFields) delete scene.environment[fog];
  }
  return copy;
}

/** A receipt records only the inverse of a plain, fully resolved movement. */
export function safeMoveEvidence(before,after,intent,controller,{fog=true}={}) {
  const previous=before.battle, committed=after.battle, id=intent.actor;
  const actor=previous.actors.find(entry=>entry.id===id), moved=committed.actors.find(entry=>entry.id===id);
  const sceneKey=actor?.sceneKey ?? before.currentMap?.key;
  if (!actor || !moved || !before.currentMap || !sceneKey || actor.side!=='party' || actor.dead || actor.hp<=0 ||
      controller && (previous.controllers?.[id]!==controller || committed.controllers?.[id]!==controller) ||
      previous.movement || previous.classReaction || previous.playerInspiration || previous.enemyInspiration ||
      committed.movement || committed.classReaction || committed.playerInspiration || committed.enemyInspiration ||
      (moved.sceneKey ?? after.currentMap?.key)!==sceneKey ||
      previous.round!==committed.round || previous.turn!==committed.turn) return null;
  const oldEvents=eventHistory(previous), events=eventHistory(committed), last=events.at(-1);
  const origin=point(actor), destination={x:intent.x,y:intent.y};
  if (!last || last.id!==(oldEvents.at(-1)?.id ?? 0)+1 || last.kind!=='move' || last.actor!==id ||
      last.interrupted || last.roll || last.rolls?.length || last.impacts?.length || last.healthChanges?.length ||
      !last.path?.length || !same(last.from,origin) || !same(point(moved),destination) ||
      !same(last.path.at(-1),destination) || !same(events.slice(0,-1),oldEvents.slice(Math.max(0,oldEvents.length-events.length+1)))) return null;
  const expectedLog=[...(previous.log ?? []),...(previous.round ? [actor.name+' moves '+last.distance+' ft.'] : [])].slice(-160);
  if (!same(committed.log ?? [],expectedLog)) return null;
  const budget=moveBudget(previous,id), nextBudget=moveBudget(committed,id);
  if (budget[0]!==nextBudget[0] || budget[0] && (nextBudget[1] ?? 0)-(budget[1] ?? budget[2] ?? 0)!==last.distance ||
      budget[0]===2 && budget[1]===null && !same({...committed.sharedTurns?.[id],spent:0},{...emptySharedTurn,spent:0})) return null;
  if (!same(normalizedMoveState(before,id,sceneKey,budget,origin,fog),
      normalizedMoveState(after,id,sceneKey,budget,origin,fog))) return null;
  const map = sceneKey === before.currentMap.key ? before.currentMap : before.world?.maps?.[sceneKey]?.map;
  if (!map) return null;
  const board=clientFloorBattle(before,map), leader=board.actors.find(entry=>entry.id===id);
  if (previous.round && !movementGroup(board).includes(leader)) return null;
  const route=previewMovement(board,leader,intent.x,intent.y,map);
  if (!route || route.cost!==last.distance || !same(route.path.map(point),last.path) ||
      intent.step && route.path.length!==1 || fog && moveRevealedFog(before,sceneKey,{...last,path:route.path},controller)) return null;
  // Re-run the rules on a detached board. Any roll, reaction or triggered
  // event makes the inverse ineligible even if the submitted snapshot omits it.
  const verify=createInspirationReplay(id,replay=>{
    const runner=replay.actors.find(entry=>entry.id===id);
    if (replay.round) moveToken(replay,runner,intent.x,intent.y,map);
    else exploreToken(replay,runner,intent.x,intent.y,map,
      moving=>triggerFeaturesAt(replay,moving,map).length>0);
    return !replay.movement && !replay.classReaction && !eventHistory(replay).at(-1)?.interrupted &&
      same(point(runner),destination);
  },()=>{throw Error('Movement used dice.');});
  try { if (!verify.inspect(board).value) return null; }
  catch { return null; }
  return [origin.x,origin.y,...budget];
}

export function restoreMove(battle,id,evidence,time) {
  const actor=battle.actors.find(entry=>entry.id===id);
  const [x,y,...budget]=evidence;
  const from=point(actor);
  const returnPath=[...(eventHistory(battle).at(-1)?.path ?? []).slice(0,-1).reverse(),{x,y}];
  Object.assign(actor,{x,y});
  resetBudget(battle,id,budget);
  recordAction(battle,actor,{time,kind:'move',action:'Undo Move',from,path:returnPath});
}

/** Apply the receipt inverse to the canonical state, ignoring client-supplied deltas. */
export function undoCommittedMove(state,intent,evidence,controller,time) {
  const actor=state.battle.actors.find(entry=>entry.id===intent.actor);
  const last=eventHistory(state.battle).at(-1), [x,y]=evidence;
  if (!actor || state.battle.controllers?.[actor.id]!==controller || last?.kind!=='move' || last.actor!==actor.id ||
      last.interrupted || last.from?.x!==x || last.from?.y!==y || last.x!==actor.x || last.y!==actor.y ||
      state.battle.movement || state.battle.classReaction || state.battle.playerInspiration || state.battle.enemyInspiration) return null;
  const sceneKey=actor.sceneKey ?? state.currentMap.key;
  const map=sceneKey===state.currentMap.key ? state.currentMap : state.world?.maps?.[sceneKey]?.map;
  if (!map || !canStand(clientFloorBattle(state,map),actor,x,y,map)) return null;
  const next=structuredClone(state);
  restoreMove(next.battle,actor.id,evidence,time);
  const positions=next.world?.maps?.[sceneKey]?.partyPositions;
  if (positions?.[actor.id]) positions[actor.id]={x,y};
  return next;
}
