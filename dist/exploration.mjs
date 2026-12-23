import {ALERT_REGION} from './adventure-library/lmop/cragmaw-hideout.mjs';
import {visionData,rememberDynamicVision} from './dynamic-fog.mjs';
import {actorIsUp, canSee, condition, distanceFt, keyAt, occupies, removeCondition, startInitiative, withinCombatReach} from "./combat.mjs";
import {cellCenter, regionAt} from "./encounters.mjs";
import {mapWalls} from "./map-walls.mjs";
import {sceneLighting} from "./adventure-lighting.mjs";
import {activeHandLight} from "./carried-light.mjs";
import {carriedLights} from "./weapon-effects.mjs";
import {actorPartyId, isAttackablePc, isCombatFoe, sameParty} from "./parties.mjs";
import { resolveEncounterSurprise } from "./surprise.mjs";
import {hearsHiddenExplorer} from './stealth-engine.mjs';
import { slumbers } from "./sleepers.mjs";
import { caughtAt } from "./delve-scenes.mjs";
import {parleyPassage} from "./adventure-parley-data.mjs";
import {outsideCampFoe,shelterBlocksPath} from './camp-shelter.mjs';

const roomGrids = new WeakMap();
const roomNeighbors = [[-1,0],[1,0],[0,-1],[0,1]];
const mapGeometry = (map) => [map.cols,map.rows,map.offsetX,map.offsetY,map.cellWidth ?? map.size,map.cellHeight ?? map.size].join(":");

function roomId(map,cell) {
  const geometry = mapGeometry(map);
  let grid = roomGrids.get(map);
  if (grid?.geometry !== geometry) {
    grid = {geometry,cells:new Map()};
    roomGrids.set(map,grid);
  }
  const key = keyAt(cell.x,cell.y);
  if (!grid.cells.has(key)) {
    const region = regionAt(map,...cellCenter(map,cell));
    grid.cells.set(key,region?.key ?? region?.id);
  }
  return grid.cells.get(key);
}
const hostile = (actor) => actor?.side === "hostile" && !actor.escaped && !actor.surrendered &&
  actorIsUp(actor) && occupies(actor);

export function inSight(battle, map, partyMember, target, maxDistance = 30) {
  if (!actorIsUp(partyMember) || !occupies(partyMember)) return false;
  const distance = distanceFt(partyMember,target);
  if (distance > maxDistance || !canSee(battle,partyMember,target,map)) return false;
  if (mapWalls(map,battle) || !map.regions.length || distance <= 5) return true;
  const friendRoom = roomId(map,partyMember);
  const enemyRoom = roomId(map,target);
  if (friendRoom === enemyRoom) return true;
  if (!friendRoom || !enemyRoom) return distance <= 15;
  // Reveal the first row of an adjoining area when the ray to it is clear.
  return roomNeighbors.some(([dx,dy]) => roomId(map,{x:target.x+dx,y:target.y+dy}) === friendRoom);
}

export function partyVision(battle,map) {return visionData(battle,map).all;}
export function rememberVision(battle,map,moves) {rememberDynamicVision(battle,map,moves);}

// Carrying a flame in the dark: seen from twice as far.
const LIT_RANGE = 60;
export const givesOffLight = (battle,actor) => Boolean(activeHandLight(actor,battle) || carriedLights(actor).length ||
  actor.spellLights?.some(light => light.expires > (battle.elapsed ?? 0)));

/** Delve monsters can spot an explorer even when the explorer cannot see them. */
export function enemySpotsExplorer(battle,map,hero,enemy) {
  if (!hostile(enemy) || slumbers(enemy) || enemy.vision?.enabled===false || !actorIsUp(hero) || !occupies(hero) ||
      parleyPassage(battle,map,actorPartyId(hero),enemy) || outsideCampFoe(battle,map,hero,enemy) ||
      shelterBlocksPath(battle,map,hero,enemy)) return false;
  if (inSight(battle,map,enemy,hero,enemy.vision?.range ?? enemy.sight ?? 30) || hearsHiddenExplorer(battle,map,enemy,hero)) return true;
  return map.module === 'Delve' && sceneLighting(battle,map).ambient === "dark" && givesOffLight(battle,hero) &&
    distanceFt(enemy,hero) <= LIT_RANGE && canSee(battle,enemy,hero,map);
}

export function noticesEnemy(battle,map,partyMember,enemy) {
  return hostile(enemy) && !slumbers(enemy) && !parleyPassage(battle,map,actorPartyId(partyMember),enemy) &&
    !outsideCampFoe(battle,map,partyMember,enemy) && !shelterBlocksPath(battle,map,partyMember,enemy) &&
    (!condition(partyMember,'Hidden') && inSight(battle,map,partyMember,enemy,condition(partyMember,"Invisible") ? 5 : enemy.sight ?? 30) ||
      (map.module === 'Delve' || condition(partyMember,'Hidden')) && enemySpotsExplorer(battle,map,partyMember,enemy));
}

export function enemyInSight(battle, map, actor) {
  return battle.actors.find((entry) => noticesEnemy(battle,map,actor,entry));
}

export function engageEnemy(battle, map, actor, enemy, noticed = false, random = Math.random, options = {}) {
  if (!actorIsUp(actor) || !occupies(actor) || !enemy || !isCombatFoe(actor, enemy) || !actorIsUp(enemy) || !occupies(enemy)) return false;
  if (battle.round || outsideCampFoe(battle,map,actor,enemy) || shelterBlocksPath(battle,map,actor,enemy)) return false;
  const pvp = isAttackablePc(actor, enemy);
  const participants = new Set();
  if (pvp) {
    participants.add(actor.id);
    participants.add(enemy.id);
    // Pull in nearby same-party members so a scrap can include the full groups.
    for (const entry of battle.actors.filter(entry => entry.side === 'party' && occupies(entry) && actorIsUp(entry))) {
      if (!sameParty(entry, actor) && !sameParty(entry, enemy)) continue;
      if (withinCombatReach(battle,map,entry,actor) || withinCombatReach(battle,map,entry,enemy)) {
        participants.add(entry.id);
      }
    }
  } else {
    if (!hostile(enemy)) return false;
    const party = actorPartyId(actor);
    participants.add(actor.id);
    const enemyRoom = roomId(map,enemy);
    const wallData = mapWalls(map, battle);
    const segmented = Boolean(wallData && ((wallData.walls?.length ?? 0) + (wallData.doors?.length ?? 0) > 0));
    const openField = !segmented && (map.module === "training" || !map.regions.length);
    const fightingGuard = parleyPassage(battle,map,party,enemy);
    for (const entry of battle.actors.filter(hostile)) {
      if (!fightingGuard && parleyPassage(battle,map,party,entry)) continue;
      const sameArea = (enemyRoom && roomId(map,entry) === enemyRoom) || (enemy.origin && enemy.origin === entry.origin);
      const kennelAlert = battle.story?.kennel?.alerted && entry.origin===ALERT_REGION &&
        (enemy.kennelWolf || enemy.origin===ALERT_REGION);
      const nearby = openField && (distanceFt(entry, enemy) <= 60 || distanceFt(entry, actor) <= 60);
      // Keep hidden ambush groups together. Dungeon rooms join through visibility, a shared roster, or an alert.
      if (entry.id === enemy.id || noticesEnemy(battle,map,actor,entry) || kennelAlert ||
        (!segmented && sameArea) || (enemy.origin && entry.origin === enemy.origin) ||
        (enemy.ambushGoblin && entry.ambushGoblin) || nearby) {
        participants.add(entry.id);
      }
    }
    // Include nearby party members and their allies.
    const enemies=battle.actors.filter(entry=>participants.has(entry.id) && hostile(entry));
    for (const ally of battle.actors) {
      if (actorPartyId(ally)===party && enemies.some(foe=>withinCombatReach(battle,map,ally,foe))) participants.add(ally.id);
    }
  }
  const hidden=condition(actor,'Hidden');
  if (noticed && hidden && (canSee(battle,enemy,actor,map) || hearsHiddenExplorer(battle,map,enemy,actor))) removeCondition(actor,hidden);
  // Surprise before initiative so Surprised is set before the first turn.
  let surprise = null;
  if (options.surprise !== false) {
    surprise = resolveEncounterSurprise(battle, map, participants, {
      random,
      noticed,
      initiator: actor,
      awareIds: options.awareIds,
      denySurpriseFrom: options.denySurpriseFrom,
    });
  }
  startInitiative(battle,random,participants,map);
  if (map.module === "Delve") caughtAt(battle,map,participants);
  const base = noticed
    ? enemy.name + " spotted " + actor.name + ". Initiative rolled."
    : actor.name + (pvp ? " attacked " : " engaged ") + enemy.name + ". Initiative rolled.";
  return surprise?.surprised ? base + " Surprise!" : base;
}


// Keep combat while any living party still has someone near enemies.
// One party fleeing must not end the encounter for rivals still in the fight.
// PvP scraps do not auto-end by distance — players must mutually leave.
export function partyEscaped(battle) {
  if(!battle.round || battle.movement || battle.classReaction) return false;
  const enemies=battle.actors.filter(actor=>hostile(actor) && battle.order.includes(actor.id));
  if (!enemies.length) return false;
  const partyIds = new Set(battle.order.map(id => battle.actors.find(actor => actor.id === id))
    .filter(actor => actor?.side === 'party' && !actor.homunculusOwner).map(actor => actorPartyId(actor)));
  if (!partyIds.size) return false;
  let sawParty = false;
  for (const partyId of partyIds) {
    const party=battle.actors.filter(actor=>actor.side==='party' && !actor.homunculusOwner && actorPartyId(actor)===partyId && !actor.dead && occupies(actor) && battle.order.includes(actor.id));
    if (!party.length) continue;
    sawParty = true;
    if (!party.every(ally => enemies.every(enemy => distanceFt(ally, enemy) > 90))) return false;
  }
  return sawParty;
}

/** True when every player character in a party is dead or at 0 HP (summons do not count). */
export function partyDefeated(battle, partyId = null) {
  const heroes = battle.actors.filter((actor) => actor.side === "party" && actor.resolveDeath && !actor.summoner &&
    (partyId == null || actorPartyId(actor) === partyId));
  return heroes.length > 0 && heroes.every((actor) => !actorIsUp(actor));
}
