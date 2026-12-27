/** Walking away from a fight against monsters: allowed once nothing left in it has hold of you,
 *  is close enough to pull you back, or would spot you and start it again. */
import {actorIsUp, condition, distanceFt, drawsIntoFight, followersOf, incapacitated, isSpectralSummon, leaveInitiative, occupies} from './combat.mjs';
import {noticesEnemy} from './exploration.mjs';
import {slumbers} from './sleepers.mjs';

export function leaveRefusal(battle, board, actor) {
  if (!battle.round) return 'No combat is running.';
  if (!actor || actor.side !== 'party' || actor.dead || !battle.order.includes(actor.id)) return 'This character is not in the fight.';
  if (!actorIsUp(actor) || incapacitated(actor)) return actor.name + ' is in no state to slip away.';
  if (battle.movement) return 'Resolve the opportunity attack first.';
  if (battle.classReaction) return 'Resolve the pending reaction first.';
  if (battle.timeStop) return 'Time is stopped.';
  const foes = battle.actors.filter(foe => foe.side === 'hostile' && battle.order.includes(foe.id) && actorIsUp(foe) &&
    occupies(foe) && !foe.escaped && !foe.surrendered && !slumbers(foe));
  // Summons and pets leave together, so they all have to be clear.
  const party = [actor, ...followersOf(battle, actor).filter(follower => actorIsUp(follower) && occupies(follower) && !isSpectralSummon(follower))];
  for (const member of party) for (const foe of foes) {
    const who = member === actor ? actor.name : member.name;
    if (condition(member, 'Grappled')?.grappler === foe.id) return foe.name + ' still has hold of ' + who + '.';
    if (drawsIntoFight(battle, board, member, foe))
      return foe.name + ' is ' + Math.round(distanceFt(member, foe)) + ' ft from ' + who + '. Get more than 60 ft away or out of sight.';
    if (noticesEnemy(battle, board, member, foe)) return foe.name + ' can still spot ' + who + '. Break line of sight first.';
  }
  return null;
}

export function leaveCombat(battle, board, actor, random = Math.random) {
  const refusal = leaveRefusal(battle, board, actor);
  if (refusal) throw new Error(refusal);
  return leaveInitiative(battle, actor, random);
}
