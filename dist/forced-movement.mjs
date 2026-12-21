// Forced movement (push / pull).  Moves the creature square by square along a straight line, stopping at walls,
// creatures and edges, and fires zone triggers for every square entered.
import {recordAction} from './action-events.mjs';
import {actorIsUp, applyDamage, canStand, fallingDamage, log, rollDice} from './combat.mjs';
import {crossesMapWall, mapFloor} from './map-walls.mjs';
import {canFly, groundUnder, syncAbsoluteAltitude, WALK_STEP_FT} from './elevation.mjs';
import {actorCells, tokenSize, creatureSize} from './actor-space.mjs';
import {customZoneTriggers, refreshFollowZones} from './custom-spells.mjs';
import {sizeAtMost} from './conditions.mjs';

const centre = actor => ({x: actor.x + (tokenSize(actor) - 1) / 2, y: actor.y + (tokenSize(actor) - 1) / 2});

/** Whether a shove onto this square would leave the creature with nothing under most of it. */
function overDrop(battle, target, want, map) {
  if (canFly(target)) return false;
  const cells = actorCells({...target, ...want});
  if (!cells.every(cell => mapFloor(map, cell.x, cell.y, battle) && battle.terrain[cell.x + ':' + cell.y] !== 'wall')) return false;
  return cells.filter(cell => battle.terrain[cell.x + ':' + cell.y] === 'chasm').length * 2 >= cells.length;
}

/** Heroes and a delve's lords catch the ledge and are hurt; anything else is gone. */
function goOver(battle, target, origin, want, map, random) {
  const source = origin.id && origin.id !== target.id ? origin : undefined;
  const from = {x: target.x, y: target.y};
  // In the forge the drop is full of lava, and whoever claws back out has been in it.
  const lava = map.pixel?.theme === 'forge';
  // What fire can't hurt climbs back out of it.
  const lost = target.side !== 'party' && !target.catchesLedges && !(lava && target.immune?.includes('fire'));
  log(battle, target.name + (lava ? (lost ? ' goes into the lava and is gone.' : ' goes into the lava and drags themself out.') :
    lost ? ' goes over the edge and is lost in the dark.' : ' goes over the edge and catches the ledge.'));
  recordAction(battle, target, {kind: 'forced-move', action: 'Over the edge', from, pushTo: want, sceneKey: map.key});
  if (lost) {
    applyDamage(battle, target, 10000, 'bludgeoning', false, random, source);
    if (target.dead) target.x = target.y = null;
    return;
  }
  applyDamage(battle, target, rollDice('4d6', {random, label: lava ? 'Lava' : 'Fall'}).total, lava ? 'fire' : 'bludgeoning', false, random, source);
  target.prone = true;
}

// Returns the number of feet actually moved.
export function forcedMove(battle, target, origin, feet, map, {mode = 'away', maxSize, random = Math.random} = {}) {
  if (!actorIsUp(target) && target.hp !== 0 || target.x == null) return 0;
  if (maxSize && !sizeAtMost(creatureSize(target), maxSize)) {log(battle, target.name + ' is too large to be moved.'); return 0;}
  const from = origin.x == null ? centre(origin) : centre(origin), to = centre(target);
  let vx = to.x - from.x, vy = to.y - from.y;
  if (mode === 'toward') {vx = -vx; vy = -vy;}
  const length = Math.hypot(vx, vy);
  if (!length || !map) return 0;
  vx /= length; vy /= length;
  const start = {x: target.x, y: target.y};
  let moved = 0;
  for (let step = 1; step <= Math.floor(feet / 5); step++) {
    const want = {x: Math.round(start.x + vx * step), y: Math.round(start.y + vy * step)};
    const here = {x: target.x, y: target.y};
    if (want.x === here.x && want.y === here.y) continue;
    if (Math.max(Math.abs(want.x - here.x), Math.abs(want.y - here.y)) > 1) break;
    if (!canStand(battle, target, want.x, want.y, map) || crossesMapWall(map, here, want, battle)) {
      if (!crossesMapWall(map, here, want, battle) && overDrop(battle, target, want, map)) {
        goOver(battle, target, origin, want, map, random);
        return moved + 5;
      }
      break;
    }
    // Nobody is thrown up a wall, and a step down of 10 ft or more is a fall.
    const before = canFly(target) ? 0 : groundUnder(battle, target), after = canFly(target) ? 0 : groundUnder(battle, {...target, ...want});
    if (after - before > WALK_STEP_FT) break;
    target.x = want.x; target.y = want.y;
    syncAbsoluteAltitude(battle, target);
    if (before - after >= 10) {
      log(battle, target.name + ' tumbles off the ledge.');
      moved += 5;
      fallingDamage(battle, target, before - after, {inMotion: true}, random);
      target.prone = true;
      recordAction(battle, target, {kind: 'forced-move', action: 'Pushed off a ledge', from: start, pushTo: want, sceneKey: map.key});
      return moved;
    }
    const carried = target.carrying && battle.actors.find(other => other.id === target.carrying);
    if (carried) {carried.x = target.x; carried.y = target.y;}
    const dragged = target.dragging && battle.actors.find(other => other.id === target.dragging);
    if (dragged) {dragged.x = target.x; dragged.y = target.y;}
    moved += 5;
    customZoneTriggers(battle, target, 'enter', here, random);
    refreshFollowZones(battle, target, map);
    if (!actorIsUp(target)) break;
  }
  if (moved) {
    const verb=mode==='toward'?'Pulled':'Pushed';
    log(battle,target.name+' is '+verb.toLowerCase()+' '+moved+' ft.');
    recordAction(battle,target,{kind:'forced-move',action:verb+' '+moved+' ft',from:start,pushTo:{x:target.x,y:target.y},sceneKey:map.key});
  }
  else log(battle, target.name + ' cannot be moved.');
  return moved;
}
