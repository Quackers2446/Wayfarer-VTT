// Outside combat, the rest of your own characters walk along with the one you move.
import {actorIsUp, canStand, condition, distanceFt, incapacitated, lineClear, occupies, previewMovement, speedOf} from './combat.mjs';
import {actorPartyId} from './parties.mjs';

/** Only characters standing this close to the one you move are travelling with them. */
export const TRAVEL_TOGETHER_FT = 30;
/** A longer walk than this means a detour around something; better to stay put. */
const LONGEST_CATCH_UP_FT = 90;

/** Who sets off after `leader`, nearest first. `owns` decides which characters are yours. */
export function partyFollowers(battle, map, leader, {from = leader, owns, staying = () => false}) {
  // Someone sitting in a boat on Glasswater neither leads anyone off it nor walks out of it after a friend.
  const afloat = actor => Boolean(actor.aboard) && actor.sceneKey === 'glasswater-vale';
  if (battle.round || leader.side !== 'party' || !owns(leader) || condition(leader,'Hidden') || afloat(leader)) return [];
  const start = {...leader, x: from.x, y: from.y};
  return battle.actors.filter(actor => actor !== leader && actor.side === 'party' && owns(actor) && !staying(actor) &&
      !actor.kennelAlly && !actor.homunculusOwner && !actor.loreholdOwner && !actor.summoner && !actor.hubSitting && !afloat(actor) &&
      actorIsUp(actor) && occupies(actor) && !incapacitated(actor) && speedOf(actor) > 0 && !condition(actor,'Hidden') &&
      (actor.sceneKey ?? map.key) === (leader.sceneKey ?? map.key) && actorPartyId(actor) === actorPartyId(leader) &&
      distanceFt(actor,start) <= TRAVEL_TOGETHER_FT)
    .sort((a,b) => distanceFt(a,start) - distanceFt(b,start));
}

/** Free squares beside the leader, those the leader just walked through first. */
function spotsBehind(battle, map, follower, leader, trail) {
  const walked = new Set(trail.map(({x,y}) => x+':'+y)), spots = [];
  for (let y = leader.y-2; y <= leader.y+2; y++) for (let x = leader.x-2; x <= leader.x+2; x++) {
    if (x < 0 || y < 0 || x >= map.cols || y >= map.rows || !canStand(battle,follower,x,y,map)) continue;
    // Followers make for the leader's level: up on the bridge with them, or down beneath it.
    const over = Boolean(leader.onDeck);
    if (!lineClear(battle,{...follower,x,y,onDeck:over},leader,map)) continue;
    spots.push({x, y, over, behind: walked.has(x+':'+y) ? 0 : 1, gap: distanceFt({...follower,x,y},leader), walk: distanceFt(follower,{...follower,x,y})});
  }
  return spots.sort((a,b) => a.gap - b.gap || a.behind - b.behind || a.walk - b.walk);
}

/**
 * Brings followers up behind the leader. `walk(follower, spot)` performs one ordinary exploration
 * move and returns false when something happened that should stop everyone else.
 * `unsafe(cell)` marks squares nobody should be led through, such as a trap already found.
 */
export function followParty(battle, map, leader, {from, trail = [], owns, staying, unsafe = () => false, walk}) {
  const moved = [];
  for (const follower of partyFollowers(battle,map,leader,{from,owns,staying})) {
    if (distanceFt(follower,leader) <= 10 && lineClear(battle,follower,leader,map)) continue;
    let spot, tried = 0;
    for (const candidate of spotsBehind(battle,map,follower,leader,trail)) {
      const route = previewMovement(battle,follower,candidate.x,candidate.y,map,{over:candidate.over});
      if (route && route.cost <= LONGEST_CATCH_UP_FT && !route.path.some(unsafe)) {spot = candidate; break;}
      if (++tried === 6) break;
    }
    if (!spot) continue;
    const carryOn = walk(follower,spot);
    moved.push(follower);
    if (carryOn === false || battle.round) break;
  }
  return moved;
}
