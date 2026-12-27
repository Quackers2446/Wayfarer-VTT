import {sharesSpace} from './elevation.mjs';
import {castBestSpell} from './monster-actions.mjs';
import {runSurges} from './delve-surges.mjs';
import {advanceFinale,runBossMoves} from './delve-finale.mjs';
import {regeneratingDown} from './monster-traits.mjs';
import {bindAdventureBoard} from './adventure-triggers.mjs';
import {isKennelWolf} from './kennel-wolves.mjs';
import {useClassAction} from "./class-actions.mjs";
import {
  actorIsUp, approachPath, canStand, charmedBy, currentActor, diceTerms, distanceFt, endInitiative, endTurn, incapacitated, isSpectralSummon, lineClear,
  log, moveLeft, moveToken, needsDeathSave, occupies, opportunity, resolveOpportunity, rollStrike, sharedTurnGroup, speedOf, swingsOf, turnAction,
} from "./combat.mjs";
import {slumbers, wake} from './sleepers.mjs';
import {modsOf} from './conditions.mjs';
import {dmTakesTurn} from './dm.mjs';
import {companionInitiativeOwner,ownInitiativeAlly,runHomunculusTurn} from "./class-companions.mjs";
import {runLoreholdCompanionTurn} from './lorehold-play.mjs';
import {runDominatedTurn, runTurnedTurn} from "./dominate.mjs";
import {canStrike,clingingTo,monsterAction,reelRoper} from './monster-specials.mjs';
import {crowding,freeWalk,noteTarget,noticed,rankTargets,roundStamp,tryDrop,tryLeap,tryOpenDoor,tryPerch,tryPullUp,tryShove,tryShoveOff} from './enemy-tactics.mjs';
import {
  AI_ROLES, checkMorale, chooseEnemyTile, classifyEnemyRole, fleeTowardExit, offerEnemyHelp,
  pendingHazardTelegraphs, resolveHazardTelegraphs, rechargeStamp, rollEnemyRecharges, useRechargeAbility,
} from './enemy-ai-roles.mjs';

const canAct = (actor) => actorIsUp(actor) && occupies(actor);
const weaponRange = (weapon) => weapon.normalRange || weapon.reach || 5;
const attackRange = (weapon) => weapon.longRange || weaponRange(weapon);
const waitingForSave = (actor) => actor?.resolveDeath && !actor.dead && !actor.stable && actor.hp === 0;
/** Shared rooms track controllers{}; solo play deletes the map. Unclaimed PCs auto-skip. */
const unclaimedParty = (battle, actor) => Boolean(
  actor?.side === "party" && !battle.dm &&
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
  // The DM's monsters wait to be played; the only thing to do first is roll their recharges.
  if (dmTakesTurn(battle,actor)) return actor.rechargeRolledAt !== rechargeStamp(battle,actor);
  return actor?.side === "hostile" || autoSkipPartyTurn(battle,actor);
}

const healthOf = token => (token.hp ?? 0) + (token.tempHp ?? 0);
// A Multiattack strike names its weapon, or the few it may be made with.
const allows = (entry, weapon) => (entry.names ?? [entry.name]).includes(weapon.name.replace(/ \(thrown\)$/i,""));

function attackTarget(battle, map, actor, targets, weapons, normalRangeOnly = false) {
  for (const target of targets) {
    const distance = distanceFt(actor,target);
    const weapon = weapons.find(weapon => {
      const range = normalRangeOnly ? weaponRange(weapon) : attackRange(weapon);
      // Approach checks pass a square rather than the creature itself; holds only matter once standing there.
      return distance <= range && canStrike(battle,battle.actors.find(entry => entry.id === actor.id) ?? actor,target,weapon);
    });
    if (weapon && lineClear(battle,actor,target,map)) return {target,weapon};
  }
  return null;
}

const REFUSED_STEP=/^That (space|square) is blocked/;
// The search that picks a square and the move that checks it can disagree for a large creature on uneven
// ground. It holds where it is then, rather than leaving its turn unplayable.
function stepTo(battle,map,actor,step) {
  try { moveToken(battle,actor,step.x,step.y,map,{over:step.onDeck}); }
  catch (error) { if (!REFUSED_STEP.test(error.message)) throw error; }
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
    !battle.actors.some((other) => other.id!==actor.id && occupies(other) && sharesSpace(battle,{...actor,...cell},other)));
  if (!step) return;
  if (actor.nimbleEscape && !battle.bonusUsed && targets.some((target) =>
    distanceFt(actor,target) <= 5 && distanceFt({...actor,...step},target) > 5)) turnAction(battle,actor,"bonus-disengage");
  stepTo(battle,map,actor,step);
}

function roleApproach(battle, map, actor, targets, weapons, role, {pursue=true,preferredTargets}={}) {
  if (!moveLeft(battle, actor) || !targets.length || !weapons.length) return;
  const choice = chooseEnemyTile(battle, map, actor, targets, weapons, {role,pursue,preferredTargets});
  if (!choice?.path.length) return;
  if (choice.needsDash && !battle.action && speedOf(actor)>0 &&
      !attackTarget(battle,map,actor,targets,weapons)) turnAction(battle,actor,"dash");
  const remaining=moveLeft(battle,actor);
  const step=choice.path.findLast(cell=>cell.cost<=remaining && canStand(battle,{...actor,onDeck:cell.onDeck},cell.x,cell.y,map));
  if (!step) return;
  if (actor.nimbleEscape && !battle.bonusUsed && targets.some((target) =>
    distanceFt(actor, target) <= 5 && distanceFt({...actor, ...step}, target) > 5)) {
    turnAction(battle, actor, "bonus-disengage");
  }
  stepTo(battle,map,actor,step);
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
  // In the initiative order and still asleep means the fight is on top of it: its turn goes on waking.
  if (slumbers(actor)) {
    wake(battle, actor);
    log(battle, actor.name + " wakes to the noise of fighting.");
    return;
  }
  // A coffin or an anvil has no turn to take.
  if (!canAct(actor) || incapacitated(actor) || actor.escaped || actor.surrendered || actor.delveAnchor) return;
  if (runDominatedTurn(battle, map, actor, random)) return;
  if (runTurnedTurn(battle, map, actor)) return;

  rollEnemyRecharges(battle, actor, random);

  if (actor.fleeing) {
    if (fleeTowardExit(battle, map, actor, random) || actor.fleeing && !actor.fleeExit) return;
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
  const available=heroes.filter(target=>canAct(target) && !target.untargetable && !isSpectralSummon(target) && !charmedBy(actor,target) && !modsOf(target).banished && noticed(battle,map,actor,target));
  const provoker=isKennelWolf(actor) && actor.side==="hostile" && available.find(target=>target.id===battle.kennelAggro);
  const focus = actor.enemyTarget?.stamp === roundStamp(battle) ? actor.enemyTarget.id : null;
  const attackerCount = crowding(battle,actor);
  // Something clinging to a creature goes nowhere and attacks nothing else.
  const clung=clingingTo(battle,actor);
  const targets=clung && actorIsUp(clung) ? [clung] : provoker ? [provoker] : rankTargets(battle,actor,available,{focus,attackerCount});
  if (!battle.action && actor.conditions?.some(effect=>effect.phantasm || effect.extinguish || effect.strikeTick && effect.escape || effect.escape?.urgent)) {
    turnAction(battle,actor,"escape",random);
    return;
  }
  // A grappled creature that can't reach anyone spends its action breaking free.
  if (!battle.action && actor.conditions?.some(effect=>effect.grappler) && !attackTarget(battle,map,actor,targets,weapons)) {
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

  tryPullUp(battle, map, actor, targets);
  if (monsterAction(battle, map, actor, targets, random)) return;
  if (useRechargeAbility(battle, map, actor, targets, random)) return;
  if (!battle.action && actor.side === 'hostile' && castBestSpell(battle, map, actor, random)) return;
  // A caster with nothing in reach closes to spell range rather than charging in.
  if (!battle.action && actor.spells?.length && actor.side === 'hostile' && !attackTarget(battle,map,actor,targets,weapons)) {
    roleApproach(battle,map,actor,targets,[{name:'spell',normalRange:60,longRange:60,bonus:0,damage:'1d4'}],role);
    if (battle.movement) return;
    if (!battle.action && castBestSpell(battle, map, actor, random)) return;
  }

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
  const fewestAttackers = Math.min(...targets.map(attackerCount));
  const preferred = targets.filter(target => attackerCount(target) === fewestAttackers);
  const preferredTargets = preferred.length < targets.length ? new Set(preferred) : undefined;
  // Everyone in reach is already taken: walk over to someone who is not, if nothing gets a free swing for it.
  if (preferredTargets && !battle.action && !battle.attacksMade && focus == null &&
      !attackTarget(battle, map, actor, preferred, strikeWeapons, true)) {
    const step = freeWalk(battle,map,actor,cell => Boolean(attackTarget(battle,map,cell,preferred,strikeWeapons,true)));
    if (step) {
      stepTo(battle,map,actor,step);
      if (battle.movement) return;
    }
  }
  // Vanishing or swelling up spends the action but not the walk.
  if ((!battle.action || battle.action === 'special') && !attackTarget(battle, map, actor, targets, strikeWeapons, true)) {
    const canAttackFrom = cell => Boolean(attackTarget(battle,map,cell,targets,strikeWeapons,true));
    const walkCanAttack = () => Boolean(approachPath(battle,actor,map,canAttackFrom,{budget:moveLeft(battle,actor)}));
    // Shut doors are in the way, not a wall: open one and go through it after them.
    tryOpenDoor(battle,map,actor,targets,canAttackFrom);
    if (battle.movement) return;
    const dropped = role === AI_ROLES.brute && actor.ambushRole !== 'ranged' && tryDrop(battle,map,actor,canAttackFrom,walkCanAttack,random);
    if (!dropped && !tryLeap(battle,map,actor,canAttackFrom,walkCanAttack)) {
      // With nothing to swing this turn, close in properly rather than holding a long shot.
      if (actor.ambushRole || actor.aiLegacyApproach || battle.action === 'special') approach(battle, map, actor, targets, strikeWeapons, preferredTargets);
      else roleApproach(battle, map, actor, targets, strikeWeapons, role, {preferredTargets});
    }
    if (battle.movement) return;
  }

  if (!battle.attacksMade && canAct(actor) && tryPerch(battle,map,actor,targets,strikeWeapons,
      cell => Boolean(attackTarget(battle,map,cell,targets,strikeWeapons,true))) && battle.movement) return;

  while (canAct(actor) && (!battle.action || battle.action === "attack") && battle.attacksMade < swingsOf(actor)) {
    // Imported multiattack can restrict the weapons used for each strike.
    const routine = actor.multiattack?.[battle.attacksMade];
    if(routine?.reel) {
      reelRoper(battle,actor,map,random);
      battle.attacksMade++;
      continue;
    }
    const standingTargets = targets.filter(canAct);
    if (tryShoveOff(battle,map,actor,standingTargets,random) || tryShove(battle,map,actor,standingTargets,random)) continue;
    let pool = standingTargets;
    if (routine?.ifHit) {
      // A follow-up only goes at the creature the last strike actually hurt.
      const mark = actor.followUp;
      pool = standingTargets.filter(target => mark?.round === battle.round && mark.target === target.id && healthOf(target) < mark.health);
      if (!pool.length) break;
    }
    const findAttack = weapons => attackTarget(battle,map,actor,pool,weapons,true) ??
      attackTarget(battle,map,actor,pool,weapons);
    const weaponsFor = entry => strikeWeapons.filter(weapon => allows(entry,weapon));
    // Someone in your face makes shooting awkward: draw the blade instead.
    const mine = routine ? weapons.filter(weapon => allows(routine,weapon)) : weapons;
    const inReach = attackTarget(battle,map,actor,pool.filter(target=>distanceFt(actor,target)<=5),
      mine.filter(weapon=>!weapon.normalRange));
    let attack = inReach || findAttack(routine ? weaponsFor(routine) : strikeWeapons) || (routine ? findAttack(mine) : null);
    if (!attack && routine) {
      if (routine.name==='Tendril') {
        battle.attacksMade++;
        continue;
      }
      // A bite that cannot reach is forfeited; the tentacles after it still swing.
      if (actor.multiattack.slice(battle.attacksMade+1).some(entry => !entry.ifHit && findAttack(weaponsFor(entry)))) {
        battle.attacksMade++;
        continue;
      }
      if (!battle.action) attack = findAttack(strikeWeapons);
    }
    if (!attack) break;
    const {weapon,target} = attack;
    if (actor.multiattack?.[battle.attacksMade+1]?.ifHit) actor.followUp = {target:target.id, health:healthOf(target), round:battle.round};
    rollStrike(battle,actor,target,weapon,{map,mode:routine?.disadvantage && allows(routine,weapon) ? "disadvantage" : ""},random);
    noteTarget(battle,actor,target);
    // Keep multiattack focused while the current target stays in reach.
    if (target !== targets[0]) {
      targets.splice(targets.indexOf(target),1);
      targets.unshift(target);
    }
    if(battle.classReaction) return;
    if (routine && !allows(routine,weapon)) break;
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

/** For the live arena, which moves creatures itself: one turn's worth of a creature's kit, from where it stands. */
/**
 * The DM hands one monster's turn back to the game. The turn ends unless a player has a reaction to
 * settle first, in which case the DM ends it afterwards.
 */
export function playTurnFor(battle, map, actor, random = Math.random) {
  bindAdventureBoard(battle,map);
  const heroes = battle.actors.filter(({id,side}) => side === "party" && battle.order.includes(id));
  try { enemyTurn(battle,map,actor,heroes,random); }
  catch (error) {
    if (!REFUSED_STEP.test(error.message)) throw error;
    log(battle,actor.name+' holds its ground.');
  }
  if (!battle.movement && !battle.classReaction && currentActor(battle) === actor) endTurn(battle,random,actor);
}

export function takeStandingTurn(battle, map, actor, heroes, random = Math.random) {
  const halted=actor.halted;
  actor.halted=true;
  try { enemyTurn(battle,map,actor,heroes,random); }
  finally { if (halted) actor.halted=halted; else delete actor.halted; }
}

/** Whether a creature has a weapon that reaches one of these from where it stands, without a long shot. */
export function standingReach(battle, map, actor, targets) {
  return Boolean(attackTarget(battle,map,actor,targets,enemyWeapons(actor),true));
}

export function runEnemyTurns(battle, map, random = Math.random) {
  bindAdventureBoard(battle,map);
  const before = battle.log.at(-1);
  let lastEnemy = null;
  // One sweep reaches another playable turn, a reaction, or the end of the encounter.
  const maximum = battle.order.length + battle.actors.length + 1;
  for (let step = 0; battle.round && step < maximum; step++) {
    resolveHazardTelegraphs(battle, map, random, {round: battle.round, turn: battle.turn});
    runSurges(battle, map);
    advanceFinale(battle, map, random);
    runBossMoves(battle, map, random);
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
        battle.order.includes(actor.id) && (canAct(actor) || regeneratingDown(actor) || slumbers(actor)))) break;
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
    if (dmTakesTurn(battle,actor)) {
      rollEnemyRecharges(battle,actor,random);
      break;
    }
    if (actor?.side === "hostile") {
      try { enemyTurn(battle,map,actor,heroes,random); }
      catch (error) {
        // Doors, morale and tactics walk too: a refused step ends that creature's turn, not the fight.
        if (!REFUSED_STEP.test(error.message)) throw error;
        log(battle,actor.name+' holds its ground.');
      }
      lastEnemy = actor.name;
      if (battle.movement || battle.classReaction) break;
    } else if (!incapacitated(actor) && (!actor?.stable || actorIsUp(actor))) break;
    if (needsDeathSave(battle,actor)) break;
    endTurn(battle,random,actor);
  }
  return lastEnemy && battle.log.at(-1) !== before ? lastEnemy + " acted. See the combat log for rolls." : "";
}
