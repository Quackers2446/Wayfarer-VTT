import {actorPartyId, isPlayerCharacter} from '../dist/parties.mjs';
import {canTakeTurn, sharedTurnGroup} from '../dist/combat.mjs';
import {EMOTES} from '../dist/pvfx-map.mjs';

export const tacticalBytes = 8192;
const maxCells = 256;
const pingStyles = new Map([['move','#86d8ba'],['target','#f0cb79'],['alert','#f29883']]);

export function tacticalScope(state, controller, preferred) {
  const {battle, currentMap} = state;
  const owned = battle.actors.filter(actor => isPlayerCharacter(actor) && !actor.replacedBy &&
    battle.controllers?.[actor.id] === controller);
  const actor = owned.find(entry => entry.id === preferred) ?? owned[0];
  if (!actor) return null;
  const sceneKey = actor.sceneKey ?? currentMap?.key;
  const map = sceneKey === currentMap?.key ? currentMap : state.world?.maps?.[sceneKey]?.map;
  if (!map || !Number.isSafeInteger(map.cols) || !Number.isSafeInteger(map.rows)) return null;
  const partyId = actorPartyId(actor);
  const shared = sharedTurnGroup(battle);
  const aiming = actor.hp > 0 && !actor.dead && !battle.movement && !battle.classReaction && !battle.playerInspiration &&
    canTakeTurn(battle, actor) && shared.some(ally => ally.id !== actor.id && ally.hp > 0 &&
      (ally.sceneKey ?? currentMap?.key) === sceneKey && canTakeTurn(battle, ally));
  return {actorId:actor.id, sceneKey, partyId, cols:map.cols, rows:map.rows,
    aimTurn:aiming ? [battle.round,battle.turn,battle.order[battle.turn],actor.x,actor.y].join(':') : null};
}

export function sameTacticalScope(left, right) {
  return Boolean(left && right && left.sessionId === right.sessionId &&
    left.tactical?.sceneKey && left.tactical.sceneKey === right.tactical?.sceneKey &&
    left.tactical.partyId === right.tactical.partyId);
}

export function tacticalPayload(message, meta) {
  const scope = meta.tactical;
  // A ping or an aim means nothing on an out-of-date board; a wave or a pat on the head does.
  if (!scope || message.type !== 'emote' && message.type !== 'pet' && message.revision !== meta.tacticalRevision || message.actorId !== scope.actorId) return null;
  const point = (x,y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < scope.cols && y < scope.rows;
  const packet = {type:message.type, by:meta.controller, actorId:scope.actorId, roomId:meta.sessionId,
    sceneKey:scope.sceneKey, partyId:scope.partyId, revision:meta.tacticalRevision, source:meta.tacticalSource};
  if (message.type === 'emote') return EMOTES.some(([name]) => name === message.emote) ? {...packet,emote:message.emote} : null;
  // Which animal, by its herd and its place in it: each browser moves its own.
  if (message.type === 'pet') {
    const {herd,n} = message;
    return Number.isInteger(herd) && herd >= 0 && herd < 1000 && Number.isInteger(n) && n >= 0 && n < 20 ? {...packet,herd,n} : null;
  }
  if (message.type === 'ping') {
    const color = pingStyles.get(message.kind);
    return color && point(message.x,message.y) ? {...packet,x:message.x,y:message.y,kind:message.kind,color,ttlMs:3000} : null;
  }
  if (message.type !== 'intent' || !scope.aimTurn) return null;
  const mode = message.mode;
  const cells = mode === 'move' ? message.path : mode === 'aoe' ? message.cells : null;
  if (!Array.isArray(cells) || cells.length === 0 || cells.length > maxCells ||
      !cells.every(cell => Array.isArray(cell) && cell.length === 2 && point(...cell))) return null;
  return {...packet,mode,cells:mode === 'aoe' ? cells : null,path:mode === 'move' ? cells : null};
}
