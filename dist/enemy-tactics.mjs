// Judgement for monster turns. Everything here uses only what a fair DM would play on: what the
// creature can see, who is visibly hurt or concentrating, and its own wits. Downed heroes and
// hidden ones are left alone, and attackers spread out instead of piling onto one hero.
import {actorIsUp, approachPath, condition, distanceFt, incapacitated, jumpLandingCells, jumpReason, jumpToken, keyAt, lineClear, log, moveLeft, occupies, previewMovement, swingsOf, threatensOpportunity} from './combat.mjs';
import {athletics, escapeBonus, shove} from './maneuvers.mjs';
import {jumpFallHeight} from './map-walls.mjs';
import {sizeRank} from './actor-space.mjs';

/** 'instinct' (beasts, oozes), 'basic', or 'tactician' (people-smart, Intelligence 8+). */
export function cunning(actor) {
  const int = Number.isFinite(actor.intelligence) ? actor.intelligence :
    Number.isFinite(actor.ability?.int) ? actor.ability.int*2+10 : 10;
  return int <= 4 ? 'instinct' : int >= 8 ? 'tactician' : 'basic';
}

export const noticed = target => !condition(target,'Hidden');

const helpless = target => target.prone || ['Restrained','Stunned','Paralyzed'].some(name => condition(target,name));

export const roundStamp = battle => (battle.combatId ?? '') + ':' + battle.round;

/** How many of this creature's allies have already gone after each hero this round. */
export function crowding(battle, actor, {includeSelf = false} = {}) {
  const counts = new Map(), stamp = roundStamp(battle);
  // Each attacker counts once, however many swings it made.
  for (const ally of battle.actors) {
    if ((includeSelf || ally !== actor) && ally.side === actor.side && ally.enemyTarget?.stamp === stamp) {
      counts.set(ally.enemyTarget.id, (counts.get(ally.enemyTarget.id) ?? 0) + 1);
    }
  }
  return target => counts.get(target.id) ?? 0;
}

/** Least crowded first, then whoever has been left alone the longest. */
export const spreadOrder = attackerCount => (a, b) => attackerCount(a) - attackerCount(b) || (a.huntedAt ?? 0) - (b.huntedAt ?? 0);

/** Remember the pick. A creature's own-turn target also crowds that hero for its allies. */
export function noteTarget(battle, actor, target, {ownTurn = true} = {}) {
  if (ownTurn) actor.enemyTarget = {stamp: roundStamp(battle), id: target.id};
  target.huntedAt = Math.max(0, ...battle.actors.map(entry => entry.huntedAt ?? 0)) + 1;
}

export function rankTargets(battle, actor, targets, {focus, attackerCount}) {
  const wit = cunning(actor);
  const archer = (actor.attacks ?? []).length > 0 && actor.attacks.every(weapon => weapon.normalRange);
  const worth = target => {
    if (wit === 'instinct') return 0;
    const ratio = target.hp / Math.max(1, target.maxHp ?? target.hp);
    let score = (1-ratio)*8 + (target.concentration ? 5 : 0);
    // Arrows struggle against someone lying flat; blades love it.
    if (wit === 'tactician' && helpless(target)) score += archer && target.prone ? -3 : 3;
    return score - distanceFt(actor,target)*0.05;
  };
  const spread = spreadOrder(attackerCount);
  return targets.sort((a,b) => Number(b.id === focus) - Number(a.id === focus) || spread(a,b) ||
    worth(b) - worth(a) || distanceFt(actor,a) - distanceFt(actor,b));
}

/** A walk to one of the wanted targets that hands nobody a free swing on the way. */
export function freeWalk(battle, map, actor, canAttackFrom) {
  const foes = battle.actors.filter(foe => foe.side !== actor.side && occupies(foe));
  const provokes = (from, to) => foes.some(foe => threatensOpportunity(battle,actor,foe,from,to,map));
  const path = approachPath(battle,actor,map,cell => canAttackFrom(cell) && !provokes(actor,cell),{budget:moveLeft(battle,actor)});
  const end = path?.cost ? path.path.at(-1) : null;
  if (!end) return null;
  const steps = previewMovement(battle,actor,end.x,end.y,map)?.path ?? path.path;
  let from = actor;
  for (const step of steps) {
    const to = {...actor, x: step.x, y: step.y};
    if (provokes(from,to)) return null;
    from = to;
  }
  return end;
}

/** Knock a foe flat so the allies beside it swing with advantage. Uses one of several attacks. */
export function tryShove(battle, map, actor, targets, random) {
  if (cunning(actor) !== 'tactician' || actor.ambushRole || battle.attacksMade || battle.action || swingsOf(actor) < 2) return false;
  const bladed = ally => (ally.attacks ?? []).some(weapon => !weapon.normalRange);
  const target = targets.find(foe => actorIsUp(foe) && !foe.prone && distanceFt(actor,foe) <= 5 &&
    lineClear(battle,actor,foe,map) && sizeRank(foe) <= sizeRank(actor)+1 && athletics(actor) >= escapeBonus(foe) &&
    foe.hp > foe.maxHp/4 && battle.actors.some(ally => ally !== actor && ally.side === actor.side && actorIsUp(ally) &&
      occupies(ally) && !incapacitated(ally) && bladed(ally) && distanceFt(ally,foe) <= 5));
  if (!target) return false;
  shove(battle,actor,target,'prone',map,random);
  return true;
}

/** When walking cannot get an attack in, leap somewhere that can. Never into a fall or a damaging area. */
export function tryLeap(battle, map, actor, canAttackFrom, walkCanAttack) {
  if (cunning(actor) === 'instinct' || battle.bonusUsed || jumpReason(battle,actor) || walkCanAttack()) return false;
  const harmful = new Set((battle.spellZones ?? []).filter(zone => zone.rule?.effects?.some(block => block.damage?.length))
    .flatMap(zone => zone.cells ?? []));
  const provoked = cell => battle.actors.filter(foe => threatensOpportunity(battle,actor,foe,actor,cell,map)).length;
  const options = jumpLandingCells(battle,actor,map)
    .filter(cell => !harmful.has(keyAt(cell.x,cell.y)) && !jumpFallHeight(map,actor,[cell],battle) &&
      canAttackFrom({...actor,...cell}))
    .map(cell => ({...cell, risk: provoked(cell), length: previewMovement(battle,actor,cell.x,cell.y,map,{jump:true})?.cost ?? Infinity}))
    .sort((a,b) => a.risk - b.risk || a.length - b.length);
  if (!options.length) return false;
  jumpToken(battle,actor,options[0].x,options[0].y,map);
  log(battle,actor.name+' leaps to get at its prey.');
  return true;
}
