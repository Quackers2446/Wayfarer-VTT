// Judgement for monster turns. Everything here uses only what a fair DM would play on: what the
// creature can see, who is visibly hurt or concentrating, and its own wits. Downed heroes and
// undetected ones are left alone, and attackers spread out instead of piling onto one hero.
import {burningCells} from './surfaces.mjs';
import {actorIsUp, approachPath, canSee, condition, distanceFt, dropDown, incapacitated, jumpLandingCells, jumpReason, jumpToken, keyAt, ledgeDrops, lineClear, log, moveLeft, moveToken, occupies, previewMovement, speedOf, swingsOf, threatensOpportunity, turnAction} from './combat.mjs';
import {climbLinks} from './climbing.mjs';
import {athletics, escapeBonus, shove} from './maneuvers.mjs';
import {doorAdjacentCells,doorSideAt,getWallData,jumpFallHeight,setDoorState} from './map-walls.mjs';
import {sizeRank} from './actor-space.mjs';
import {canFly, groundUnder, hasHighGround, lowerGroundAt} from './elevation.mjs';
import {campDoorBarricaded} from './rest-manager.mjs';
import {recordAction} from './action-events.mjs';
import {doorFoley} from './foley.mjs';

/** 'instinct' (beasts, oozes), 'basic', or 'tactician' (people-smart, Intelligence 8+). */
export function cunning(actor) {
  const int = Number.isFinite(actor.intelligence) ? actor.intelligence :
    Number.isFinite(actor.ability?.int) ? actor.ability.int*2+10 : 10;
  return int <= 4 ? 'instinct' : int >= 8 ? 'tactician' : 'basic';
}

export const noticed = (battle,map,observer,target) => !condition(target,'Hidden') ||
  distanceFt(observer,target)<=(observer.vision?.range ?? observer.sight ?? 30) && canSee(battle,observer,target,map);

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
  const steps = previewMovement(battle,actor,end.x,end.y,map,{over:end.onDeck})?.path ?? path.path;
  let from = actor;
  for (const step of steps) {
    const to = {...actor, x: step.x, y: step.y};
    if (provokes(from,to)) return null;
    from = to;
  }
  return end;
}

/** A shooter that can get above its targets without giving anybody a free swing goes up before it shoots. */
export function tryPerch(battle, map, actor, targets, weapons, canAttackFrom) {
  if (!map?.pixel || cunning(actor) === 'instinct' || !weapons.length || !weapons.every(weapon => weapon.normalRange)) return false;
  const above = cell => targets.some(target => hasHighGround(battle,cell,target));
  if (!moveLeft(battle,actor) || above(actor)) return false;
  const step = freeWalk(battle,map,actor,cell => above(cell) && canAttackFrom(cell));
  if (!step) return false;
  moveToken(battle,actor,step.x,step.y,map,{over:step.onDeck});
  return true;
}

/** A brute that cannot walk to anyone this turn jumps down on them, and takes the knock. */
export function tryDrop(battle, map, actor, canAttackFrom, walkCanAttack, random) {
  if (!map?.pixel || cunning(actor) === 'instinct' || actor.prone || actor.hp <= 10 || walkCanAttack()) return false;
  const spare = moveLeft(battle,actor)-5;
  if (spare < 0) return false;
  const landing = from => ledgeDrops(battle,{...actor,...from},map).find(to => to.height <= 20 &&
    canAttackFrom({...actor, x: to.x, y: to.y, absoluteAltitudeFt: lowerGroundAt(battle,to.x,to.y)}));
  let walked = false;
  if (!landing(actor)) {
    const path = spare ? approachPath(battle,actor,map,cell => Boolean(landing(cell)),{budget:spare}) : null;
    if (!path?.cost) return false;
    const edge = path.path.at(-1);
    moveToken(battle,actor,edge.x,edge.y,map,{over:edge.onDeck});
    walked = true;
    if (battle.movement) return true;
  }
  const to = landing(actor);
  if (!to || moveLeft(battle,actor) < 5) return walked;
  dropDown(battle,actor,to.x,to.y,map,random);
  if (actorIsUp(actor) && actor.prone && moveLeft(battle,actor) >= speedOf(actor)/2) turnAction(battle,actor,'stand');
  return true;
}

/**
 * A shooter at the head of a ladder or rope hauls it up while there is somebody below to climb it.
 * It takes the bonus action, works once a fight for each way up, and it drops back a round later.
 */
export function tryPullUp(battle, map, actor, targets) {
  if (!map?.pixel || cunning(actor) === 'instinct' || battle.bonusUsed || incapacitated(actor)) return false;
  if (!(actor.attacks ?? []).some(weapon => weapon.normalRange) && !actor.spells?.length) return false;
  const level = thing => lowerGroundAt(battle,thing.x,thing.y), combat = battle.combatId ?? '';
  for (const link of climbLinks(battle)) {
    if (link.kind !== 'ladder' && link.kind !== 'rope' || battle.raisedClimbs?.[link.id]?.combat === combat) continue;
    const top = {x: link.tx, y: link.ty}, foot = {x: link.x, y: link.y};
    if (Math.max(Math.abs(actor.x-top.x),Math.abs(actor.y-top.y)) > 1 || level(actor) !== level(top) || level(top) <= level(foot)) continue;
    if (!targets.some(target => level(target) < level(top) && distanceFt(target,foot) <= 30)) continue;
    // Nothing to be gained with the party already up here.
    if (targets.some(target => level(target) >= level(top) && distanceFt(actor,target) <= 10)) continue;
    battle.raisedClimbs = {...battle.raisedClimbs, [link.id]: {actor: actor.id, combat, until: battle.round+1}};
    battle.bonusUsed = true;
    log(battle, actor.name + ' hauls the ' + link.kind + ' up out of reach!');
    return true;
  }
  return false;
}

/** A foe standing at the edge of a drop of ten feet or more, with the shover on the far side of it. */
const edgeOf = (battle, actor, foe) => {
  const dx = Math.sign(foe.x-actor.x), dy = Math.sign(foe.y-actor.y), behind = {...foe, x: foe.x+dx, y: foe.y+dy};
  return !canFly(foe) && groundUnder(battle,foe) - groundUnder(battle,behind) >= 10;
};

/** Shove somebody off a dais or gallery, if there is a good one beside us: a fall hurts and lays them flat. */
export function tryShoveOff(battle, map, actor, targets, random) {
  if (cunning(actor) !== 'tactician' || actor.ambushRole || battle.attacksMade || battle.action || swingsOf(actor) < 2) return false;
  const target = targets.find(foe => actorIsUp(foe) && distanceFt(actor,foe) <= 5 && lineClear(battle,actor,foe,map) &&
    sizeRank(foe) <= sizeRank(actor) && athletics(actor) >= escapeBonus(foe) && edgeOf(battle,actor,foe));
  if (!target) return false;
  shove(battle,actor,target,'push',map,random);
  return true;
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
    .flatMap(zone => zone.cells ?? []).concat([...burningCells(battle)]));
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

/**
 * Creatures that can work a latch approach a regular closed door when it blocks pursuit.
 * Returns true when the creature spent its movement on the door.
 */
export function tryOpenDoor(battle, map, actor, targets, canAttackFrom, {panic = false} = {}) {
  const wallData = getWallData(map,battle);
  // A creature running for its life will tear at any latch, whatever its wits.
  if (!panic && cunning(actor) === 'instinct' || !wallData?.doors?.length || !moveLeft(battle,actor) || !targets.length) return false;
  if (approachPath(battle,actor,map,canAttackFrom,{budget:Infinity})?.cost) return false;
  const nearest = cell => Math.min(...targets.map(target => distanceFt(cell,target)));
  const options = [];
  for (const door of wallData.doors) {
    if (door.state !== 'closed' || door.bar || door.blocksMovement === false || String(door.id).startsWith('adventure:') ||
        campDoorBarricaded(battle,map,door.id)) continue;
    const side=cell=>doorSideAt(door,cell);
    const cells=doorAdjacentCells(door), from=side(actor);
    const near=cells.filter(cell=>side(cell)===from), far=cells.filter(cell=>side(cell)!==from);
    if (!near.length || !far.length) continue;
    const beyond=Math.min(...far.map(nearest));
    // Hunting someone, only a door that gets it closer is worth opening; running blind, any shut door will do.
    if (!panic && beyond >= Math.min(...near.map(nearest))) continue;
    options.push({door, near, score: Math.min(...near.map(cell => distanceFt(actor,cell))) + beyond});
  }
  if (panic) {
    // Running blind, try each shut door in the mind's eye: the one that opens a way to safety wins.
    for (const option of options) {
      const was = option.door.state;
      option.door.state = 'open';
      try { option.route = approachPath(battle,actor,map,canAttackFrom,{budget:Infinity})?.cost || Infinity; }
      finally { option.door.state = was; }
    }
    options.sort((a,b) => a.route - b.route || a.score - b.score);
    // A door that leads nowhere is no use to a runner.
    options.splice(0,options.length,...options.filter(option => option.route < Infinity));
  } else options.sort((a,b) => a.score - b.score);
  for (const {door, near} of options) {
    // A runner only needs to be at the latch; it does not care to stand on the exact square.
    const reach = spot => near.some(cell => panic ? distanceFt(cell,spot) <= 5 : cell.x === spot.x && cell.y === spot.y);
    const standing = reach(actor);
    if (!standing) {
      const path = approachPath(battle,actor,map,reach,{budget:Infinity});
      if (!path?.cost) continue;
      if (path.cost > moveLeft(battle,actor) && !battle.action && speedOf(actor) > 0) turnAction(battle,actor,'dash');
      const step = path.path.slice().reverse().find(cell => cell.cost <= moveLeft(battle,actor) &&
        !battle.actors.some(other => other.id !== actor.id && occupies(other) && other.x === cell.x && other.y === cell.y));
      if (!step) continue;
      moveToken(battle,actor,step.x,step.y,map,{over:step.onDeck});
      if (battle.movement || !reach(actor)) return true;
    }
    battle.wallData ??= structuredClone(map.wallData ?? wallData);
    if (!setDoorState(battle.wallData,door.id,'open')) continue;
    battle.wallRevision = (battle.wallRevision ?? 0) + 1;
    log(battle, actor.name + ' throws open the ' + (door.label?.toLowerCase() ?? 'door') + '.');
    recordAction(battle,actor,{...doorFoley(map,door,true),action:'Open '+(door.label??'door')});
    return true;
  }
  return false;
}
