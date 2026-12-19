import {bindAdventureBoard} from './adventure-triggers.mjs';
import {isKennelWolf} from './kennel-wolves.mjs';
import {useClassAction} from "./class-actions.mjs";
import {
  actorIsUp, approachPath, canStand, charmedBy, currentActor, diceTerms, distanceFt, endInitiative, endTurn, incapacitated, isSpectralSummon, lineClear,
  log, moveLeft, moveToken, needsDeathSave, occupies, opportunity, resolveOpportunity, rollStrike, sharedTurnGroup, speedOf, turnAction,
} from "./combat.mjs";
import {companionInitiativeOwner,ownInitiativeAlly,runHomunculusTurn} from "./class-companions.mjs";
import {runLoreholdCompanionTurn} from './lorehold-play.mjs';
import {runDominatedTurn, runTurnedTurn} from "./dominate.mjs";
import {overlaps} from './actor-space.mjs';
import {
  AI_ROLES, checkMorale, chooseEnemyTile, classifyEnemyRole, fleeTowardExit, offerEnemyHelp,
  pendingHazardTelegraphs, resolveHazardTelegraphs, rollEnemyRecharges, useRechargeAbility,
} from './enemy-ai-roles.mjs';

const canAct = (actor) => actorIsUp(actor) && occupies(actor);
const weaponRange = (weapon) => weapon.normalRange || weapon.reach || 5;
const attackRange = (weapon) => weapon.longRange || weaponRange(weapon);
const waitingForSave = (actor) => actor?.resolveDeath && !actor.dead && !actor.stable && actor.hp === 0;
/** Shared rooms track controllers{}; solo play deletes the map. Unclaimed PCs auto-skip. */
const unclaimedParty = (battle, actor) => Boolean(
  actor?.side === "party" &&
  battle.controllers &&
  !battle.controllers[actor.summoner ?? actor.id] &&
  !needsDeathSave(battle,actor)
);

const autoSkipPartyTurn = (battle, actor) => unclaimedParty(battle,actor) ||
  (actor?.side === "party" && !needsDeathSave(battle,actor) && (incapacitated(actor) || actor.stable && !actorIsUp(actor)));

function automaticTurnActor(battle) {
  const lead=currentActor(battle);
  if (!battle.sharedEnded?.[lead?.id]) return lead;
  // A finished lead can still anchor the shared party turn across interleaved enemy slots.
  return sharedTurnGroup(battle).find(actor=>!battle.sharedEnded[actor.id] && autoSkipPartyTurn(battle,actor));
}

export function enemyTurnPending(battle) {
  if (!battle.round) return false;
  if (battle.classReaction) return false;
  if (pendingHazardTelegraphs(battle).length) return true;
  const reaction = opportunity(battle);
  if (reaction) return reaction.foe.side === "hostile";
  const actor = automaticTurnActor(battle);
  // Dead PCs must not freeze initiative — auto-skip their cursor slot.
  if (actor?.dead) return true;
  // Befriended kennel wolves act automatically on the party's side.
  if (ownInitiativeAlly(actor)) return true;
  return actor?.side === "hostile" || autoSkipPartyTurn(battle,actor);
}

function attackTarget(battle, map, actor, targets, weapons, normalRangeOnly = false) {
  for (const target of targets) {
    const distance = distanceFt(actor,target);
    const weapon = weapons.find(weapon => {
      const range = normalRangeOnly ? weaponRange(weapon) : attackRange(weapon);
      return distance <= range;
    });
    if (weapon && lineClear(battle,actor,target,map)) return {target,weapon};
  }
  return null;
}

function approach(battle, map, actor, targets, weapons, preferredTargets) {
  const remaining = moveLeft(battle,actor);
  if (!remaining || !targets.length || !weapons.length) return;
  const canAttack = (cell, candidates) => Boolean(attackTarget(battle,map,cell,candidates,weapons,true));
  const preferredPath = preferredTargets && approachPath(battle,actor,map,
    cell => canAttack(cell,preferredTargets),{budget:remaining});
  const path = preferredPath ?? approachPath(battle,actor,map,cell => canAttack(cell,targets),
    actor.alerted ? {budget:Infinity} : undefined);
  if (!path?.cost) return;

  const canDash = !battle.action && speedOf(actor) > 0;
  if (path.cost > moveLeft(battle,actor) && canDash && !attackTarget(battle,map,actor,targets,weapons)) {
    turnAction(battle,actor,"dash");
  }
  const step = path.path.slice().reverse().find((cell) => cell.cost <= moveLeft(battle,actor) &&
    !battle.actors.some((other) => other.id!==actor.id && occupies(other) && overlaps({...actor,...cell},other)));
  if (!step) return;
  if (actor.nimbleEscape && !battle.bonusUsed && targets.some((target) =>
    distanceFt(actor,target) <= 5 && distanceFt({...actor,...step},target) > 5)) turnAction(battle,actor,"bonus-disengage");
  moveToken(battle,actor,step.x,step.y,map);
}

function roleApproach(battle, map, actor, targets, weapons, role, {pursue=true,preferredTargets}={}) {
  if (!moveLeft(battle, actor) || !targets.length || !weapons.length) return;
  const choice = chooseEnemyTile(battle, map, actor, targets, weapons, {role,pursue,preferredTargets});
  if (!choice?.path.length) return;
  if (choice.needsDash && !battle.action && speedOf(actor)>0 &&
      !attackTarget(battle,map,actor,targets,weapons)) turnAction(battle,actor,"dash");
  const remaining=moveLeft(battle,actor);
  const step=choice.path.findLast(cell=>cell.cost<=remaining && canStand(battle,actor,cell.x,cell.y,map));
  if (!step) return;
  if (actor.nimbleEscape && !battle.bonusUsed && targets.some((target) =>
    distanceFt(actor, target) <= 5 && distanceFt({...actor, ...step}, target) > 5)) {
    turnAction(battle, actor, "bonus-disengage");
  }
  moveToken(battle, actor, step.x, step.y, map);
}

function enemyWeapons(actor) {
  let weapons = actor.attacks.filter((weapon) => Number.isFinite(weapon.bonus) && diceTerms(weapon.damage))
    .flatMap((weapon) => weapon.thrown ? [weapon, {...weapon, ...weapon.thrown, name: weapon.name + " (thrown)"}] : [weapon]);
  // LMoP ambush: melee rushers prefer scimitar; bow goblins prefer shortbow and stay back.
  if (actor.ambushRole === "ranged") {
    weapons = weapons.slice().sort((a, b) => Number(Boolean(b.normalRange)) - Number(Boolean(a.normalRange)));
  } else if (actor.ambushRole === "melee") {
    weapons = weapons.slice().sort((a, b) => Number(Boolean(a.normalRange)) - Number(Boolean(b.normalRange)));
  } else {
    const role = classifyEnemyRole(actor);
    if (role === AI_ROLES.artillery || role === AI_ROLES.skirmisher) {
      weapons = weapons.slice().sort((a, b) => Number(Boolean(b.normalRange)) - Number(Boolean(a.normalRange)));
    } else {
      weapons = weapons.slice().sort((a, b) => Number(Boolean(a.normalRange)) - Number(Boolean(b.normalRange)));
    }
  }
  return weapons;
}

function enemyTurn(battle, map, actor, heroes, random) {
  if (!canAct(actor) || incapacitated(actor) || actor.escaped || actor.surrendered) return;
  if (runDominatedTurn(battle, map, actor, random)) return;
  if (runTurnedTurn(battle, map, actor)) return;

  rollEnemyRecharges(battle, actor, random);

  if (actor.fleeing) {
    if (fleeTowardExit(battle, map, actor, random) || !actor.fleeExit) return;
  }
  const morale = checkMorale(battle, map, actor, random);
  if (morale?.outcome === 'surrender' || morale?.outcome === 'flee') return;

  if (actor.prone && speedOf(actor) && moveLeft(battle,actor) >= speedOf(actor)/2) {
    turnAction(battle,actor,"stand");
  }

  const role = classifyEnemyRole(actor);
  const weapons = enemyWeapons(actor);
  const rangedOnly = actor.ambushRole === "ranged" || role === AI_ROLES.artillery
    ? weapons.filter((weapon) => weapon.normalRange)
    : weapons;
  const available=heroes.filter(target=>canAct(target) && !target.untargetable && !isSpectralSummon(target) && !charmedBy(actor,target));
  const provoker=isKennelWolf(actor) && actor.side==="hostile" && available.find(target=>target.id===battle.kennelAggro);
  const stamp = (battle.combatId ?? '') + ':' + battle.round;
  const focus = actor.enemyTarget?.stamp === stamp ? actor.enemyTarget.id : null;
  const pressure = new Map();
  // Count each attacker once, even when it made several swings.
  for (const ally of battle.actors) {
    if (ally !== actor && ally.side === actor.side && ally.enemyTarget?.stamp === stamp) {
      const id = ally.enemyTarget.id;
      pressure.set(id,(pressure.get(id) ?? 0) + 1);
    }
  }
  const attackerCount = target => pressure.get(target.id) ?? 0;
  const threat = target => {
    const ratio = target.hp / Math.max(1, target.maxHp ?? target.hp);
    return (1 - ratio) * 8 + (target.concentration ? 5 : 0) - distanceFt(actor,target) * 0.05;
  };
  const targets=provoker ? [provoker] : available.sort((a,b)=>{
    return Number(b.id === focus) - Number(a.id === focus) || attackerCount(a) - attackerCount(b) ||
      threat(b) - threat(a) || distanceFt(actor,a) - distanceFt(actor,b);
  });
  if (!battle.action && actor.conditions?.some(effect=>effect.phantasm || effect.extinguish || effect.strikeTick && effect.escape)) {
    turnAction(battle,actor,"escape",random);
    return;
  }
  const tether=battle.actors.find(entry=>entry.stormHarpoon?.target===actor.id && occupies(entry));
  if (!battle.action && actor.hp>6 && tether && distanceFt(actor,tether)>=50 && !attackTarget(battle,map,actor,targets,weapons)) {
    useClassAction(battle,actor,"storm-remove",{map},random);
  }

  if (role === AI_ROLES.support && !battle.action) {
    const allies = battle.actors.filter((entry) => entry.side === actor.side && entry.id !== actor.id && canAct(entry));
    if (offerEnemyHelp(battle, actor, allies)) return;
  }

  if (useRechargeAbility(battle, map, actor, targets, random)) return;

  if (role === AI_ROLES.artillery && actor.concentration && actor.hp < (actor.maxHp ?? actor.hp) * 0.5 &&
      !attackTarget(battle, map, actor, targets, rangedOnly.length ? rangedOnly : weapons, true)) {
    roleApproach(battle,map,actor,targets,rangedOnly.length ? rangedOnly : weapons,role,{pursue:false});
    if (battle.movement) return;
    if (!battle.action && canAct(actor)) turnAction(battle, actor, "dodge");
    return;
  }

  if (actor.ambushRole === "ranged" && actor.nimbleEscape && !battle.bonusUsed &&
      targets.some(target => distanceFt(actor,target) <= 5)) {
    // Step off the party before shooting when possible.
    turnAction(battle, actor, "bonus-disengage");
    approach(battle, map, actor, targets, rangedOnly.length ? rangedOnly : weapons);
    if (battle.movement) return;
  }

  const strikeWeapons = (actor.ambushRole === "ranged" || role === AI_ROLES.artillery) && rangedOnly.length
    ? rangedOnly : weapons;
  if (!battle.action && !attackTarget(battle, map, actor, targets, strikeWeapons, true)) {
    const fewestAttackers = Math.min(...targets.map(attackerCount));
    const preferred = targets.filter(target => attackerCount(target) === fewestAttackers);
    const preferredTargets = preferred.length < targets.length ? new Set(preferred) : undefined;
    if (actor.ambushRole || actor.aiLegacyApproach) approach(battle, map, actor, targets, strikeWeapons, preferredTargets);
    else roleApproach(battle, map, actor, targets, strikeWeapons, role, {preferredTargets});
    if (battle.movement) return;
  }

  while (canAct(actor) && (!battle.action || battle.action === "attack") && battle.attacksMade < actor.swings) {
    // Imported multiattack can restrict the weapons used for each strike.
    const routine = actor.multiattack?.[battle.attacksMade];
    const standingTargets = targets.filter(canAct);
    const findAttack = weapons => attackTarget(battle,map,actor,standingTargets,weapons,true) ??
      attackTarget(battle,map,actor,standingTargets,weapons);
    const attack = findAttack(routine ? strikeWeapons.filter(({name}) => name === routine.name) : strikeWeapons) ??
      (!battle.action && routine ? findAttack(strikeWeapons) : null);
    if (!attack) break;
    const {weapon,target} = attack;
    rollStrike(battle,actor,target,weapon,{map,mode:routine?.name === weapon.name && routine.disadvantage ? "disadvantage" : ""},random);
    actor.enemyTarget = {stamp,id:target.id};
    // Keep multiattack focused while the current target stays in reach.
    if (target !== targets[0]) {
      targets.splice(targets.indexOf(target),1);
      targets.unshift(target);
    }
    if(battle.classReaction) return;
    if (routine && routine.name !== weapon.name) break;
  }

  // Skirmishers with Nimble Escape peel back behind cover after striking.
  if (role === AI_ROLES.skirmisher && actor.nimbleEscape && !battle.bonusUsed && canAct(actor) &&
      targets.some((target) => distanceFt(actor, target) <= 5)) {
    turnAction(battle, actor, "bonus-disengage");
    roleApproach(battle,map,actor,targets,strikeWeapons,role,{pursue:false});
    if (battle.movement) return;
  }

  if (!battle.action && canAct(actor)) turnAction(battle,actor,"dodge");
}

export function runEnemyTurns(battle, map, random = Math.random) {
  bindAdventureBoard(battle,map);
  const before = battle.log.at(-1);
  let lastEnemy = null;
  // One sweep reaches another playable turn, a reaction, or the end of the encounter.
  const maximum = battle.order.length + battle.actors.length + 1;
  for (let step = 0; battle.round && step < maximum; step++) {
    resolveHazardTelegraphs(battle, map, random, {round: battle.round, turn: battle.turn});
    if(battle.classReaction) break;
    const reaction = opportunity(battle);
    if (reaction) {
      if (reaction.foe.side !== "hostile") break;
      lastEnemy = reaction.foe.name;
      resolveOpportunity(battle,reaction.attacks.length ? 0 : null,random,map);
      continue;
    }
    const heroes = battle.actors.filter(({id,side}) => side === "party" && battle.order.includes(id));
    // A spectral summon (Spiritual Weapon) cannot be attacked and cannot keep the
    // encounter alive on its own when every real party member is down.
    if (!heroes.some((actor) => !companionInitiativeOwner(actor) && !actor.untargetable && !isSpectralSummon(actor) &&
        occupies(actor) && (actorIsUp(actor) || waitingForSave(actor)))) {
      endInitiative(battle);
      const message = heroes.length ? "The party can no longer continue." : "Add a party member to start combat.";
      log(battle,message);
      return message;
    }
    const actor = automaticTurnActor(battle);
    if (!actor) break;
    if (actor?.dead) {
      endTurn(battle, random, actor);
      continue;
    }
    // A surrendered creature is neutral but still on the board for loot/parley.
    // Escaped creatures have already left the fight. Neither should hold initiative.
    if (actor?.surrendered || actor?.escaped || actor?.side === "neutral") {
      endTurn(battle, random, actor);
      continue;
    }
    if (!battle.actors.some((actor) => actor.side === "hostile" && !actor.escaped && !actor.surrendered &&
        battle.order.includes(actor.id) && canAct(actor))) break;
    if (companionInitiativeOwner(actor)) {
      if (actor.loreholdOwner) runLoreholdCompanionTurn(battle,map,actor,random);
      else runHomunculusTurn(battle,map,actor,random);
      lastEnemy = actor.name;
      if (battle.movement || battle.classReaction) break;
      endTurn(battle,random,actor);
      continue;
    }
    if (actor?.kennelAlly && actor.side === "party") {
      const foes = battle.actors.filter((entry) => entry.side === "hostile" && canAct(entry));
      enemyTurn(battle, map, actor, foes, random);
      lastEnemy = actor.name;
      if (battle.movement || battle.classReaction) break;
      endTurn(battle, random);
      continue;
    }
    if (unclaimedParty(battle, actor)) {
      log(battle, actor.name + "’s turn was skipped (unclaimed).");
      endTurn(battle, random, actor);
      continue;
    }
    if (actor?.side === "hostile") {
      enemyTurn(battle,map,actor,heroes,random);
      lastEnemy = actor.name;
      if (battle.movement || battle.classReaction) break;
    } else if (!incapacitated(actor) && (!actor?.stable || actorIsUp(actor))) break;
    if (needsDeathSave(battle,actor)) break;
    endTurn(battle,random,actor);
  }
  return lastEnemy && battle.log.at(-1) !== before ? lastEnemy + " acted. See the combat log for rolls." : "";
}
