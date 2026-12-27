import {surfacesAt,touchElement} from './surfaces.mjs';
import {sceneLighting,sceneLightReader} from './adventure-lighting.mjs';
import {hasHighGround,sharesSpace} from './elevation.mjs';
import {actorCells, creatureSize, tokenSize} from './actor-space.mjs';
import {hazardMatchesEncounter, runAdventureHooks, writeSceneFlag} from './adventure-triggers.mjs';
import {adventureBoard} from './adventure-triggers.mjs';
export {scheduleHazardTelegraph, visibleHazardTelegraphs} from './adventure-triggers.mjs';
import {
  actorIsUp, addCondition, approachPath, joinInitiative, autoFailsSave, canSee, canStand, d20, diceTerms, distanceFt, keyAt, lineClear, log, moveLeft, moveToken,
  occupies, recordDamage, rollDice, saveDamageOutcome, savingThrow, scoredApproach, speedOf, threatensOpportunity, turnAction,
} from './combat.mjs';
import {captureSave,withActionEvent} from './action-events.mjs';
import {cunning,tryOpenDoor} from './enemy-tactics.mjs';
import {actorPartyId} from './parties.mjs';
import {shapeCells} from './spell-shapes.mjs';
import {aimAt,burstReach,beamReach,eruptionReaches,lifted,zoneReaches} from './area-height.mjs';
import {coverBonus as rulesCoverBonus,createCoverReader} from './combat-cover.mjs';
import {addEnvironmentZone, applyEnvironmentEffects, customZoneTriggers} from './custom-spells.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {regionAt, regionCells} from './encounters.mjs';
import {cellCenter} from './map-grid.mjs';
import {mapFloor} from './map-walls.mjs';
import {scopedRollRandom} from './inspiration-roll.mjs';
import {fleeingCry,pleaOf,purseOf,speechOf} from './monster-speech.mjs';
import {comprehends} from './utility-spells.mjs';
import {tell} from './delve-scenes.mjs';
import {wake} from './sleepers.mjs';
import {normalizedMapPoint} from './adventure-projection.mjs';

export const AI_ROLES = Object.freeze({
  skirmisher: 'skirmisher',
  artillery: 'artillery',
  brute: 'brute',
  support: 'support',
});

// Words the party can follow: Common, or any tongue while someone has Comprehend Languages.
const talks=(battle,actor)=>{const {kind}=speechOf(actor);return kind==='common'||kind==='tongue'&&comprehends(battle);};
const ROLE_PRIORITY = [AI_ROLES.support, AI_ROLES.artillery, AI_ROLES.skirmisher, AI_ROLES.brute];
const MINDLESS = new Set(['construct', 'ooze']);
const isAnimal = actor => /\bbeast\b/i.test(actor.creatureType ?? '');
// Undead with no independent will. Intelligent undead (wight, wraith, death knight, etc.)
// pass the INT gate above and can test morale like any other creature.
const MINDLESS_UNDEAD = /skeleton|zombie|specter|mummy|ghoul|shadow/i;
const HEAL_BUFF = /cure|heal|aid|bless|haste|shield of faith|heroism|healing word|mass healing|leadership|command|inspire/i;
const coverBonus = {none: 0, half: 2, threeQuarters: 4, total: 6};

function abilityScore(actor, key, fallback = 10) {
  if (key === 'str' && Number.isFinite(actor.strength)) return actor.strength;
  if (key === 'dex' && Number.isFinite(actor.dex)) return actor.dex;
  if (key === 'int' && Number.isFinite(actor.intelligence)) return actor.intelligence;
  const mod = actor.ability?.[key];
  return Number.isFinite(mod) ? mod * 2 + 10 : fallback;
}

function traitNames(actor) {
  const names = [];
  for (const trait of actor.traits ?? []) names.push(typeof trait === 'string' ? trait : trait?.name);
  for (const trait of actor.trait ?? []) names.push(typeof trait === 'string' ? trait : trait?.name);
  if (actor.leadership) names.push('Leadership');
  if (actor.packLeader) names.push('Pack Leader');
  return names.filter(Boolean);
}

function hasTrait(actor, pattern) {
  return traitNames(actor).some((name) => pattern.test(name));
}

function rangedWeapons(actor) {
  return (actor.attacks ?? []).filter((weapon) => Number.isFinite(weapon.normalRange));
}

function meleeWeapons(actor) {
  return (actor.attacks ?? []).filter((weapon) => !weapon.normalRange);
}

function living(side, battle, predicate = () => true) {
  return battle.actors.filter((actor) => actor.side === side && actorIsUp(actor) && occupies(actor) && predicate(actor));
}

function hostileGroup(battle, actor) {
  const origin = actor.origin ?? actor.groupId ?? null;
  const hostiles = battle.actors.filter((entry) => entry.side === 'hostile' || entry.defeatedSide === 'hostile' ||
    entry.aiMoraleGroup === actor.aiMoraleGroup);
  if (actor.aiMoraleGroup) return hostiles.filter((entry) => entry.aiMoraleGroup === actor.aiMoraleGroup);
  if (origin) {
    const matched = hostiles.filter((entry) => (entry.origin ?? entry.groupId) === origin);
    if (matched.length > 1) return matched;
  }
  return battle.actors.filter((entry) => entry.side === 'hostile' || entry.defeatedSide === 'hostile');
}

export function classifyEnemyRole(actor) {
  const override = actor.aiRole ?? actor.blueprint?.aiRole;
  if (override && AI_ROLES[override]) return override;

  const scores = {
    [AI_ROLES.support]: 0,
    [AI_ROLES.artillery]: 0,
    [AI_ROLES.skirmisher]: 0,
    [AI_ROLES.brute]: 0,
  };

  const traits = traitNames(actor).join(' ');
  const spells = actor.spells ?? [];
  const ranged = rangedWeapons(actor);
  const melee = meleeWeapons(actor);
  const longRange = Math.max(0, ...ranged.map((weapon) => weapon.normalRange || 0));
  const size = creatureSize(actor);
  const hp = actor.maxHp ?? actor.hp ?? 0;
  const ac = actor.ac ?? 10;
  const speed = speedOf(actor) || actor.speed || 0;
  const dex = abilityScore(actor, 'dex');
  const str = abilityScore(actor, 'str');

  if (actor.packLeader || /leadership|command|pack leader/i.test(traits) ||
      spells.some((spell) => HEAL_BUFF.test(spell.name || spell.key || ''))) {
    scores.support += 4;
  }
  if (actor.support) scores.support += 3;

  if (spells.length || actor.spellcasting || /spellcasting/i.test(traits)) scores.artillery += 4;
  if (longRange > 30 && (spells.length || actor.spellcasting || !melee.length)) scores.artillery += 3;
  else if (longRange > 30) scores.artillery += 1;
  if (hp > 0 && hp <= 25 && ranged.length && !actor.nimbleEscape) scores.artillery += 1;
  if (ac <= 14 && ranged.length && !melee.length) scores.artillery += 1;
  if (ranged.length && !melee.length) scores.artillery += 2;

  if (actor.nimbleEscape) scores.skirmisher += 4;
  if (actor.packTactics) scores.skirmisher += 4;
  if (speed >= 35) scores.skirmisher += 1;
  if (dex >= 14) scores.skirmisher += 1;
  if (ranged.length && melee.length) scores.skirmisher += 2;
  if (actor.attacks?.some((weapon) => weapon.finesse)) scores.skirmisher += 1;

  if (hp >= 40) scores.brute += 2;
  if (str >= 16) scores.brute += 2;
  if ('LHG'.includes(size)) scores.brute += 2;
  if (actor.multiattack?.length || (actor.swings ?? 1) > 1) scores.brute += 1;
  if (melee.length && !ranged.length) scores.brute += 2;
  if (!scores.support && !scores.artillery && !scores.skirmisher) scores.brute += 1;

  let best = AI_ROLES.brute;
  let bestScore = -1;
  for (const role of ROLE_PRIORITY) {
    if (scores[role] > bestScore) {
      best = role;
      bestScore = scores[role];
    }
  }
  return best;
}

export function intelligenceScore(actor) {
  return abilityScore(actor, 'int', 10);
}

export function moraleEligible(actor, battle = null) {
  if (battle?.ai?.morale === false || battle?.moraleEnabled === false) return false;
  if (actor.aiMorale === false) return false;
  if (!isAnimal(actor) && intelligenceScore(actor) < 6) return false;
  const type = String(actor.creatureType || '').toLowerCase();
  if (MINDLESS.has(type)) return false;
  if (type === 'undead' && (actor.mindless || MINDLESS_UNDEAD.test(actor.statName || actor.name || ''))) return false;
  return true;
}

export function moraleTrigger(battle, actor) {
  if (!moraleEligible(actor, battle) || actor.moraleResolved) return null;
  const group = hostileGroup(battle, actor);
  const livingHostiles = group.filter((entry) => entry.side === 'hostile' && actorIsUp(entry));
  const defeated = group.filter((entry) => entry.dead || entry.hp <= 0 || entry.side !== 'hostile');
  const leaderGone = group.some((entry) => (entry.packLeader || entry.aiLeader || entry.aiRole === 'support') &&
    (entry.dead || entry.hp <= 0 || entry.side !== 'hostile'));
  const bloodied = actor.hp < (actor.maxHp ?? actor.hp) * 0.5;
  const halfFallen = group.length >= 2 && defeated.length >= Math.ceil(group.length / 2);
  if (leaderGone) return 'leader';
  if (halfFallen && bloodied) return 'bloodied';
  if (!livingHostiles.length) return null;
  return null;
}

export function checkMorale(battle, map, actor, random = Math.random) {
  const reason = moraleTrigger(battle, actor);
  if (!reason) return null;
  actor.moraleResolved = true;
  return withActionEvent(battle, actor, {action: 'Morale', kind: 'check'}, () => {
    const roll = d20(0, {random, label: actor.name + ' · morale'});
    const dc = reason === 'leader' ? 12 : 10;
    const passed = roll.total >= dc;
    log(battle, actor.name + ' checks morale (' + reason + ') — ' + roll.total + ' vs DC ' + dc +
      (passed ? ', holds.' : ', breaks.'));
    if (passed) return {outcome: 'hold', reason};
    // Only something that can beg in a language you know throws down its weapon; the rest bolt, squealing.
    const outcome = !isAnimal(actor) && talks(battle,actor) && (actor.aiSurrender || roll.kept <= 5) ? 'surrender' : 'flee';
    applyMoraleOutcome(battle, map, actor, outcome, random);
    return {outcome, reason};
  });
}

/** A surrendered Common speaker begs, and sometimes bargains: a purse left on the floor, or word of where to look. */
function plead(battle, map, actor, random) {
  const {line, offer} = pleaOf(actor, random);
  log(battle, actor.name + ' drops its weapon: ' + line);
  if (offer === 'purse' && Number.isInteger(actor.x) && Number.isInteger(actor.y)) {
    (battle.markers ??= []).push({id: 'purse-' + actor.id, type: 'treasure', drop: true, name: actor.name + '’s purse', x: actor.x, y: actor.y, ...(actor.onDeck ? {onDeck: true} : {}),
      lootInitialized: true, items: [], lootCurrency: purseOf(actor, random)});
    log(battle, actor.name + ' tosses a purse to the floor.');
  } else if (offer === 'secret') {
    const chest = (map?.pixel?.chests ?? []).find(entry => !entry.boss &&
      !battle.markers?.some(marker => String(marker.id).endsWith(entry.id) && marker.looted));
    const room = chest && map.pixel.rooms?.[chest.room]?.name;
    if (room) tell(battle, actor.name + ' talks', '“There’s a chest in the ' + room + '. Nobody’s touched it. That’s all I know, I swear it.”');
  }
}

export function applyMoraleOutcome(battle, map, actor, outcome, random = scopedRollRandom(), {plea = true} = {}) {
  if (outcome === 'surrender') {
    actor.defeatedSide = actor.side;
    actor.side = 'neutral';
    actor.surrendered = true;
    actor.hostility = 'surrendered';
    if (plea && talks(battle,actor)) plead(battle, map, actor, random);
    else log(battle, actor.name + ' surrenders.');
    return outcome;
  }
  if (outcome === 'flee') {
    actor.fleeing = true;
    actor.fleeFromRegion = fleeRegion(map,actor) ?? actor.origin ?? null;
    actor.alarmOnExit = !isAnimal(actor) && actor.alarmOnExit !== false;
    log(battle, fleeingCry(actor, random, comprehends(battle)));
    if (map) fleeTowardExit(battle, map, actor, random);
    return outcome;
  }
  return outcome;
}

function fleeRegion(map,actor) {
  const region=map?.regions?.length ? regionAt(map,...cellCenter(map,actor)) : null;
  return region?.key ?? region?.id;
}

function exitGoals(map, actor, battle) {
  if (actor.fleeExit) return new Set([keyAt(actor.fleeExit.x,actor.fleeExit.y)]);
  const origin=actor.fleeFromRegion;
  const regions=(map.regions ?? []).filter(region=>Array.isArray(region.points) && region.points.length>=3 && (region.key ?? region.id)!==origin);
  // Down in a delve, the runner heads for a room where its own kind are waiting.
  const friendly=map.module==='Delve' && battle ? regions.filter(region=>battle.actors.some(other=>
    other.id!==actor.id && other.side==='hostile' && occupies(other) && !other.escaped && !other.surrendered &&
    (regionAt(map,...cellCenter(map,other))?.key ?? regionAt(map,...cellCenter(map,other))?.id)===(region.key ?? region.id))) : [];
  const goals=new Set();
  for (const region of friendly.length ? friendly : regions) {
    for (const {x,y} of regionCells(map,region)) goals.add(keyAt(x,y));
  }
  return goals;
}

function borderGoal(map,actor,{x,y}) {
  const size=tokenSize(actor);
  return x===0 || y===0 || x+size===map.cols || y+size===map.rows;
}

function pathWithinBudget(battle,map,actor,route,budget) {
  if (!route) return null;
  const last=route.path.findLastIndex(cell=>cell.cost<=budget && canStand(battle,{...actor,onDeck:cell.onDeck},cell.x,cell.y,map));
  if (last<0) return null;
  return {path:route.path.slice(0,last+1),cost:route.path[last].cost};
}

export function fleeTowardExit(battle, map, actor, random = scopedRollRandom()) {
  if (!actorIsUp(actor) || !occupies(actor) || !map) return false;
  if (!Object.hasOwn(actor,'fleeFromRegion')) actor.fleeFromRegion=actor.origin ?? fleeRegion(map,actor) ?? null;
  const goals=exitGoals(map,actor,battle);
  const isExit=cell=>goals.has(keyAt(cell.x,cell.y));
  const atEdge=cell=>!actor.fleeExit && borderGoal(map,actor,cell);
  if (isExit(actor) || atEdge(actor)) {
    raiseAlarm(battle,map,actor,random);
    return true;
  }
  const remaining=moveLeft(battle,actor);
  const budget=remaining+(!battle.action ? speedOf(actor) : 0);
  if (!budget) return false;
  // Search for a reachable exit beyond this turn, then walk the legal prefix.
  // In a walled room a safe route may initially head away from the exit.
  const authored=goals.size ? approachPath(battle,actor,map,isExit,{budget:Infinity}) : null;
  const goal=authored ? isExit : atEdge;
  const route=authored ?? approachPath(battle,actor,map,atEdge,{budget:Infinity});
  if (!route && map.module==='Delve') {
    // A shut door between it and safety: bolt for it and wrench it open. Failing that, it turns and fights.
    const stride=Math.max(1,Math.ceil(goals.size/80));
    const cells=[...goals].filter((_,i)=>i%stride===0).map(key=>{const [x,y]=key.split(':').map(Number);return {x,y};});
    if (cells.length && tryOpenDoor(battle,map,actor,cells,isExit,{panic:true})) return true;
    actor.fleeing=false;
    actor.cornered=true;
    log(battle,actor.name+' finds no way out and turns to fight!');
    return false;
  }
  const movement=pathWithinBudget(battle,map,actor,route,budget);
  if (!movement) return false;
  if (route.cost>remaining && !battle.action) turnAction(battle,actor,'dash');
  const step=movement.path.at(-1);
  moveToken(battle,actor,step.x,step.y,map,{over:step.onDeck});
  if (!battle.movement && actorIsUp(actor) && goal(actor)) raiseAlarm(battle,map,actor,random);
  return true;
}

/** Down in a delve a runner does not leave: it reaches the next room and brings that room into the fight. */
function rally(battle, map, actor, random) {
  actor.fleeing = false;
  delete actor.fleeFromRegion;
  actor.rallied = true;
  // Something two squares across can stop half through a doorway: it is in whichever room any of it has reached.
  const region = actorCells(actor).map(({x, y}) => regionAt(map, ...cellCenter(map, {x, y}))).find(Boolean);
  const here = other => {
    const theirs = regionAt(map, ...cellCenter(map, other));
    return Boolean(region && theirs) && (theirs.key ?? theirs.id) === (region.key ?? region.id);
  };
  const friends = battle.actors.filter(other => other.id !== actor.id && other.side === 'hostile' && actorIsUp(other) && occupies(other) &&
    !other.escaped && !other.surrendered && here(other));
  const room = region ? map.pixel?.rooms?.[Number(String(region.id ?? '').replace('room-',''))]?.name : null;
  const voice = speechOf(actor).kind === 'common' ? 'bursts in shouting a warning' : 'crashes in, crying out';
  log(battle, actor.name + ' ' + voice + (room ? ' in the ' + room : '') + (friends.length ? ', and the room stirs!' : '.'));
  for (const friend of friends) {
    wake(battle, friend);
    delete friend.offGuard;
    joinInitiative(battle, friend, random);
  }
  writeSceneFlag(battle,map,actor.alarmFlag ?? 'alarm_raised',true,{actor,random});
}

export function raiseAlarm(battle, map, actor, random = scopedRollRandom()) {
  if (actor.escaped || runAdventureHooks('retreat',battle,map,{actor,random}).length) return;
  if (map?.module === 'Delve' && !actor.fleeExit && !isAnimal(actor)) return rally(battle, map, actor, random);
  // Reaching an exit always removes the creature from the fight. Only the alarm
  // flag and reinforcement pull are optional (alarmOnExit: false).
  const alarm = actor.alarmOnExit !== false;
  actor.escaped = true;
  actor.fleeing = false;
  delete actor.fleeFromRegion;
  if (alarm) writeSceneFlag(battle,map,actor.alarmFlag ?? 'alarm_raised',true,{actor,random});
  // Something with no words raises the alarm only by the din it makes.
  log(battle, actor.name + (speechOf(actor).kind === 'common'
    ? ' reaches an exit and ' + (alarm ? 'raises the alarm!' : 'escapes.')
    : alarm ? ' bolts out of sight, still crying out. The whole place will have heard it.' : ' bolts out of sight.'));
  if (!alarm) return;
  for (const guard of battle.actors) {
    if (guard.id === actor.id || guard.side !== 'hostile' || guard.escaped || occupies(guard) || !guard.reinforceOnAlarm) continue;
    // Leave placement to adventure spawnReinforcements triggers; mark them alerted for join.
    guard.alerted = true;
  }
}

function hazardPenalty(battle, cell) {
  let penalty = 0;
  const keys = actorCells(cell).map(({x, y}) => keyAt(x, y));
  for (const zone of battle.spellZones ?? []) {
    if (!zone.cells?.some((key) => keys.includes(key)) || !zoneReaches(battle,adventureBoard(battle),zone,cell)) continue;
    const damaging = zone.rule?.effects?.some((block) => block.damage?.length) ||
      /fire|spike|moonbeam|cloudkill|spirit guardians|wall of fire|sickening/i.test(zone.name || '');
    if (damaging || zone.difficult || zone.environment) penalty += damaging ? 12 : 4;
  }
  for (const surface of surfacesAt(battle)) {
    if (surface.kind !== 'water' && surface.cells.some(key => keys.includes(key))) penalty += surface.kind === 'fire' ? 12 : 3;
  }
  // A square that is about to erupt: anyone with sense is somewhere else when it does.
  for (const telegraph of battle.hazardTelegraphs ?? []) {
    if (hazardMatchesEncounter(battle,telegraph) && telegraph.cells?.some((key) => keys.includes(key))) penalty += 14;
  }
  for (const trap of battle.knownTraps ?? battle.features ?? []) {
    if (trap.kind !== 'trap' && trap.type !== 'trap') continue;
    if (trap.x === cell.x && trap.y === cell.y) penalty += 10;
  }
  return penalty;
}

function packTacticsBonus(battle, actor, cell, target) {
  if (!actor.packTactics || !target) return 0;
  return battle.actors.some((ally) => ally.id !== actor.id && ally.side === actor.side && actorIsUp(ally) &&
    occupies(ally) && distanceFt(ally, target) <= 5) ||
    battle.actors.some((ally) => ally.id !== actor.id && ally.side === actor.side && actorIsUp(ally) &&
      occupies(ally) && distanceFt({...actor, ...cell}, ally) <= 5 && distanceFt({...actor, ...cell}, target) <= 5)
    ? 6 : 0;
}

function targetPriority(target) {
  let score = 0;
  const ratio = target.hp / Math.max(1, target.maxHp ?? target.hp);
  score += (1 - ratio) * 8;
  if (target.concentration) score += 5;
  if ((target.spells?.length || target.spellAttack) && (target.ac ?? 10) <= 16) score += 3;
  if ((target.maxHp ?? target.hp) <= 20) score += 2;
  return score;
}

function weaponRange(weapon) {
  return weapon.normalRange || weapon.reach || 5;
}

function attackRange(weapon) {
  return weapon.longRange || weaponRange(weapon);
}

function canStrikeFrom(battle, map, from, target, weapons) {
  const distance=distanceFt(from,target);
  return weapons.some(weapon=>distance<=attackRange(weapon)) && lineClear(battle,from,target,map);
}

function adjacentPassable(battle, map, cell, actor) {
  let open = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = cell.x + dx, y = cell.y + dy;
    if (x < 0 || y < 0 || x >= map.cols || y >= map.rows) continue;
    if (canStand(battle, {...actor, x, y}, x, y, map) ||
        battle.actors.some((other) => occupies(other) && sharesSpace(battle, {...actor, x, y}, other))) open += 1;
  }
  return open;
}

export function scoreAoeAim(battle, aim, radiusFt = 15, {side = 'hostile', ignore = null} = {}) {
  let pcs = 0, allies = 0;
  for (const actor of battle.actors) {
    if (actor.id === ignore || !actorIsUp(actor) || !occupies(actor)) continue;
    if (distanceFt(aim, actor) > radiusFt) continue;
    if (actor.side === 'party') pcs += 1;
    else if (actor.side === side) allies += 1;
  }
  return {x: aim.x, y: aim.y, pcs, allies, score: 2 * pcs - 3 * allies};
}

export function scoreAoePlacement(battle, map, origin, radiusFt = 15, {side = 'hostile'} = {}) {
  const radiusCells = Math.max(0, Math.floor(radiusFt / 5));
  let best = null;
  for (let y = Math.max(0, origin.y - radiusCells - 2); y < Math.min(map.rows, origin.y + radiusCells + 3); y++) {
    for (let x = Math.max(0, origin.x - radiusCells - 2); x < Math.min(map.cols, origin.x + radiusCells + 3); x++) {
      const aim = scoreAoeAim(battle, {x, y}, radiusFt, {side, ignore: origin.id});
      if (!best || aim.score > best.score || (aim.score === best.score && (y < best.y || (y === best.y && x < best.x)))) {
        best = aim;
      }
    }
  }
  return best;
}

export function scoreEnemyTile(battle, map, actor, cell, targets, weapons, role = classifyEnemyRole(actor), {
  segments,visible,cover=createCoverReader(battle,map,segments,visible),
  readLight=sceneLighting(battle,map).mode==='authored'?sceneLightReader(battle,map):null,
  preferredTargets, remaining, threats=nearbyFoes(battle,actor),
}={}) {
  const from = {...actor, ...cell};
  let score = 0;
  const safetyWeight = role === AI_ROLES.brute ? 0.35 : role === AI_ROLES.support ? 0.9 : 1.15;
  const threatWeight = role === AI_ROLES.brute ? 1.25 : role === AI_ROLES.artillery ? 0.95 : 1;

  let bestThreat = 0;
  let striking = false;
  for (const target of targets) {
    if (!canStrikeFrom(battle, map, from, target, weapons)) continue;
    striking = true;
    let threat = 4 + targetPriority(target);
    if(readLight&&!canSee(battle,from,target,map,{readLight}))threat-=3;
    threat += packTacticsBonus(battle, actor, cell, target);
    // Ground worth holding: an archer wants the gallery, and nobody wants to be shot from it.
    if (hasHighGround(battle,from,target)) threat += role === AI_ROLES.artillery ? 3 : 2;
    else if (hasHighGround(battle,target,from)) threat -= 1.5;
    if (role === AI_ROLES.artillery && distanceFt(from, target) >= 30) threat += 2;
    if (role === AI_ROLES.brute && distanceFt(from, target) <= 5) threat += 2;
    // Close on another opponent when the enemy can still attack this turn.
    if (preferredTargets?.has(target) && (cell.cost ?? 0) <= remaining &&
        weapons.some(weapon => distanceFt(from,target) <= weaponRange(weapon))) threat += 30;
    bestThreat = Math.max(bestThreat, threat);
  }
  score += bestThreat * threatWeight;

  if (striking) {
    for (const target of targets) {
      // Only the striking branch uses partial cover and directional safety.
      const targetCover=cover(from,target);
      const selfCover=cover(target,from);
      if(readLight&&!canSee(battle,target,from,map,{readLight}))score+=safetyWeight;
      // Safety is the enemy's own cover against the target, never the target's cover.
      if (selfCover === 'half' || selfCover === 'threeQuarters') score += coverBonus[selfCover] * safetyWeight;
      else if (selfCover === 'none' && (role === AI_ROLES.skirmisher || role === AI_ROLES.artillery)) score -= 1;
      // A target behind cover is harder to hit; do not reward positions that grant it.
      if (targetCover === 'half' || targetCover === 'threeQuarters') {
        score -= coverBonus[targetCover] * 0.35 * threatWeight;
      }
    }
  } else if (role === AI_ROLES.skirmisher || role === AI_ROLES.artillery) {
    for (const target of targets) {
      if (!lineClear(battle,from,target,map) || !lineClear(battle,target,from,map)) score += 2.5 * safetyWeight;
    }
  }

  // When no reachable tile can strike yet, reward closing the distance. Without
  // this, movement costs make "stand still and Dodge" the highest-scoring tile.
  if (!striking) {
    const before = Math.min(...targets.map((target) => distanceFt(actor, target)));
    const after = Math.min(...targets.map((target) => distanceFt(from, target)));
    if (Number.isFinite(before) && Number.isFinite(after) && after < before) {
      const weight = role === AI_ROLES.artillery ? 0.06 : role === AI_ROLES.support ? 0.1 : 0.16;
      score += (before - after) * weight;
    }
  }

  score -= hazardPenalty(battle, from) * (role === AI_ROLES.brute ? 0.8 : 1.2);

  if (role === AI_ROLES.brute) {
    const opens = adjacentPassable(battle, map, cell, actor);
    score += Math.max(0, 4 - opens) * 2;
    const squishy = targets.filter((target) => target.concentration || target.spells?.length);
    if (squishy.some((target) => distanceFt(from, target) <= 5)) score += 5;
  }

  if (role === AI_ROLES.artillery && actor.concentration && actor.hp < (actor.maxHp ?? actor.hp) * 0.5) {
    const nearest = Math.min(...targets.map((target) => distanceFt(from, target)));
    score += Math.min(12, nearest);
  }

  if (role === AI_ROLES.support) {
    const allies = living(actor.side, battle, (ally) => ally.id !== actor.id);
    const needy = allies.slice().sort((a, b) => (a.hp / Math.max(1, a.maxHp)) - (b.hp / Math.max(1, b.maxHp)))[0];
    if (needy && distanceFt(from, needy) <= 5) score += 6;
  }

  // Walking out of someone's reach hands them a free swing.
  if (cunning(actor) !== 'instinct' && !actor.disengaged && !actor.nimbleEscape) {
    score -= threats.filter(foe => threatensOpportunity(battle,actor,foe,actor,cell,map)).length * 4;
  }

  // Prefer staying put when scores tie — cheaper movement, fewer OAs.
  score -= (cell.cost || 0) * 0.02;
  return score;
}

const nearbyFoes = (battle, actor) => battle.actors.filter(foe => foe.side !== actor.side && occupies(foe) && distanceFt(actor,foe) <= 15);

export function chooseEnemyTile(battle, map, actor, targets, weapons, {
  role = classifyEnemyRole(actor),
  allowDash = !battle.action && speedOf(actor) > 0,
  pursue = true,
  preferredTargets,
} = {}) {
  if (!occupies(actor) || !targets.length || !weapons.length) return null;
  const remaining=moveLeft(battle,actor);
  const budget=remaining+(allowDash ? speedOf(actor) : 0);
  const geometry={cover:createCoverReader(battle,map),preferredTargets,remaining,threats:nearbyFoes(battle,actor),
    readLight:sceneLighting(battle,map).mode==='authored'?sceneLightReader(battle,map):null};
  const score=cell=>scoreEnemyTile(battle,map,actor,cell,targets,weapons,role,geometry);
  let route=budget>0 ? scoredApproach(battle,actor,map,score,{budget}) : null;
  const destination=route?.path.at(-1) ?? actor;
  if (pursue && budget>0 && !targets.some(target=>canStrikeFrom(battle,map,{...actor,...destination},target,weapons))) {
    // Geometry and utility choose the fighting position. When no such tile is
    // available this turn, use the real route to an eventual firing position.
    const approach=approachPath(battle,actor,map,cell=>
      targets.some(target=>weapons.some(weapon=>
        distanceFt(cell,target)<=weaponRange(weapon) && lineClear(battle,cell,target,map))),{budget:Infinity});
    route=pathWithinBudget(battle,map,actor,approach,budget) ?? route;
  }
  const end=route?.path.at(-1) ?? {x:actor.x,y:actor.y,cost:0};
  const cost=route?.cost ?? 0;
  return {...end,path:route?.path ?? [],cost,score:score({...actor,...end}),needsDash:cost>remaining};
}

export function parseRecharge(value) {
  if (value == null) return null;
  if (typeof value === 'number' && value >= 1 && value <= 6) return {min: value, max: 6};
  const text = String(value);
  const range = text.match(/(\d)\s*-\s*(\d)/);
  if (range) return {min: Number(range[1]), max: Number(range[2])};
  const single = text.match(/(\d)/);
  return single ? {min: Number(single[1]), max: 6} : null;
}

export function ensureRechargeActions(actor) {
  if (!Array.isArray(actor.rechargeActions)) actor.rechargeActions = [];
  for (const action of actor.rechargeActions) {
    const band = parseRecharge(action.recharge ?? action.rechargeOn);
    if (band) Object.assign(action, band);
    if (action.ready == null) action.ready = true;
  }
  return actor.rechargeActions;
}

export const rechargeStamp = (battle, actor) => (battle.combatId ?? '') + ':' + (battle.round ?? 0) + ':' + actor.id;

export function rollEnemyRecharges(battle, actor, random = Math.random) {
  // A turn can be entered more than once: opportunity attacks pause combat and
  // resume the same initiative slot. Roll each creature's recharge only once
  // per round. Reinforcements may shift its initiative index mid-turn.
  const stamp = rechargeStamp(battle,actor);
  if (actor.rechargeRolledAt === stamp) return [];
  actor.rechargeRolledAt = stamp;
  const actions = ensureRechargeActions(actor);
  const recovered = [];
  for (const action of actions) {
    if (action.ready) continue;
    const band = parseRecharge(action.recharge ?? action.rechargeOn) ?? {min: 5, max: 6};
    const roll = rollDice('1d6', {random, label: actor.name + ' · ' + action.name + ' recharge'});
    const ready = roll.total >= band.min && roll.total <= band.max;
    log(battle, actor.name + ' rolls recharge for ' + action.name + ' — ' + roll.total +
      (ready ? ', recovered.' : '.'));
    if (ready) {
      action.ready = true;
      recovered.push(action);
    }
  }
  syncRechargeCue(actor);
  return recovered;
}

export function syncRechargeCue(actor) {
  const ready = ensureRechargeActions(actor).filter((action) => action.ready).map((action) => action.name);
  if (ready.length) actor.rechargeReady = ready;
  else delete actor.rechargeReady;
}

export function readyRechargeAbility(actor, name) {
  // Only auto-resolve abilities this pass can execute. A parsed passive recharge
  // (Frightful Presence, Leadership, etc.) keeps its passive cue but must not
  // burn the creature's action with no effect.
  return ensureRechargeActions(actor).find((action) =>
    (!name || action.name === name) && action.ready && (action.condition && action.save && action.dc ||
      Number.isFinite(action.damage) || typeof action.damage==='string' && diceTerms(action.damage))) ?? null;
}

export function rechargeShape(ability) {
  if (ability?.shape === 'point') return 'point';
  if (ability?.shape === 'line') return 'line';
  if (ability?.shape === 'cone' || ability?.cone) return 'cone';
  return 'radius';
}

export function rechargeAreaSize(ability) {
  return Number(ability?.length ?? ability?.radius ?? ability?.cone ?? 15) || 15;
}

const cellFromKey = (key) => {
  const [x, y] = String(key).split(':').map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? {x, y} : null;
};

/** Cones and lines stay anchored to the caster. Bursts and single targets need a clear aim. */
export function rechargeAbilityCells(battle, map, actor, aim, ability) {
  const shape = rechargeShape(ability);
  const out = new Set();
  if (!aim || !Number.isInteger(aim.x) || !Number.isInteger(aim.y) ||
      aim.x<0 || aim.x>=map.cols || aim.y<0 || aim.y>=map.rows) return out;
  aim = aimAt(battle,map,actor,aim);
  // A placed burst also needs a clear line of effect to a centre in range.
  if (shape === 'radius' || shape === 'point') {
    const range = Math.max(0, Number(ability.range) || 0);
    if (distanceFt(actor,aim)>range || !mapFloor(map,aim.x,aim.y,battle) ||
        battle.terrain?.[keyAt(aim.x,aim.y)]==='wall' || !lineClear(battle,actor,aim,map)) return out;
    if (shape === 'point') return lifted(new Set([keyAt(aim.x,aim.y)]),burstReach(battle,map,aim,{shape}));
  }
  const size = rechargeAreaSize(ability);
  const rule = shape === 'radius'
    ? {shape: 'radius', radius: size}
    : {shape, length: size, width: Number(ability.width) || 5};
  // Cones and lines originate at the caster. A placed burst is traced from its
  // centre, so a target behind the burst's centre is not wrongly clipped.
  const origin = shape === 'radius' ? aim : actor;
  for (const key of shapeCells(rule,actor,aim,map)) {
    const cell = cellFromKey(key);
    // Walls and full cover clip the area just as they block a spell's area.
    if (cell && lineClear(battle, origin, cell, map)) out.add(key);
  }
  return lifted(out, shape === 'radius' ? burstReach(battle,map,aim,rule) : beamReach(battle,map,actor,aim,shape,size));
}

function rechargeVictims(battle,map,actor,cells) {
  return battle.actors.filter(target=>target!==actor && actorIsUp(target) && occupies(target) &&
    (target.sceneKey ?? map.key)===(actor.sceneKey ?? map.key) && actorCells(target).some(cell=>cells.has(keyAt(cell.x,cell.y))) && (cells.reaches?.(target) ?? true));
}

function countAoeActors(actors,side,eligible) {
  let pcs=0, allies=0;
  for (const actor of actors) {
    if (actor.side===side) allies++;
    else if (eligible ? eligible.has(actor) : actor.side==='party') pcs++;
  }
  return {pcs,allies,score:2*pcs-3*allies};
}

export function scoreAoeCells(battle,cells,{side='hostile',ignore=null}={}) {
  const occupants=battle.actors.filter(actor=>actor.id!==ignore && actorIsUp(actor) && occupies(actor) &&
    actorCells(actor).some(cell=>cells.has(keyAt(cell.x,cell.y))) && (cells.reaches?.(actor) ?? true));
  return countAoeActors(occupants,side);
}

function scoreRechargeAim(battle,map,actor,eligible,aim,ability) {
  const cells=rechargeAbilityCells(battle,map,actor,aim,ability);
  const affected=rechargeVictims(battle,map,actor,cells);
  const victims=rechargeShape(ability)==='point' ? affected.filter(target=>eligible.has(target)).slice(0,1) : affected;
  return {...aim,...countAoeActors(victims,actor.side,eligible),cells,victims};
}

function aimCandidates(map, actor, targets, ability) {
  const shape = rechargeShape(ability);
  if (shape === 'point') return targets.flatMap(target=>actorCells(target));
  const size = rechargeAreaSize(ability);
  const range = shape === 'radius' ? Math.max(0, Number(ability.range) || 0) : Math.ceil(size / 5) + 1;
  const candidates = new Map();
  const add = (x, y) => {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= map.cols || y >= map.rows) return;
    if (shape === 'radius' && distanceFt(actor, {x, y}) > range) return;
    candidates.set(keyAt(x, y), {x, y});
  };
  if (shape === 'radius' && range === 0) add(actor.x, actor.y);
  for (const target of targets) {
    add(target.x, target.y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      add(target.x + dx, target.y + dy);
      if (shape !== 'radius') add(target.x + dx * 2, target.y + dy * 2);
    }
    // Keep the exact firing lane even when the target is hugging a wall.
    const dx = Math.sign(target.x - actor.x), dy = Math.sign(target.y - actor.y);
    for (let step = 1; step <= range; step++) add(actor.x + dx * step, actor.y + dy * step);
  }
  return [...candidates.values()];
}

export function chooseRechargeAim(battle,map,actor,targets,ability) {
  const shape=rechargeShape(ability);
  let best=null;
  const eligible=new Set(targets);
  for (const aim of aimCandidates(map,actor,targets,ability)) {
    if (shape!=='radius' && aim.x===actor.x && aim.y===actor.y) continue;
    const candidate=scoreRechargeAim(battle,map,actor,eligible,aim,ability);
    if (!candidate.cells.size) continue;
    if (!best || candidate.score>best.score ||
        (candidate.score===best.score && (aim.y<best.y || aim.y===best.y && aim.x<best.x))) best=candidate;
  }
  return best;
}

export function useRechargeAbility(battle,map,actor,targets,random=Math.random,name) {
  const ability=readyRechargeAbility(actor,name);
  if (!ability || battle.action) return null;
  const aim=ability.aim ? scoreRechargeAim(battle,map,actor,new Set(targets),ability.aim,ability) :
    chooseRechargeAim(battle,map,actor,targets,ability);
  if (!aim?.cells.size || aim.score<=0 && !ability.allowEmpty) return null;
  const {cells,victims}=aim;
  return withActionEvent(battle,actor,{action:ability.name,kind:'recharge'},()=>{
    battle.action='recharge:'+ability.name;
    ability.ready=false;
    syncRechargeCue(actor);
    log(battle,actor.name+' uses '+ability.name+
      (victims.length ? ' on '+victims.map(entry=>entry.name).join(', ') : '')+'.');
    const rolled=ability.damage==null ? null : typeof ability.damage==='number' ? ability.damage :
      rollDice(ability.damage,{random,label:ability.name+' damage'}).total;
    const origin=rechargeShape(ability)==='radius' ? aim : actor;
    const reader=ability.save==='dex' ? createCoverReader(battle,map) : null;
    for (const target of victims) {
      let save=null;
      if (ability.save && ability.dc) {
        const automatic=autoFailsSave(target,ability.save) || target.hp===0 && ['str','dex'].includes(ability.save);
        const extra=reader ? rulesCoverBonus(battle,map,origin,target,undefined,{reader}) : 0;
        if (!automatic) save=savingThrow(target,ability.save,{battle,map,dc:ability.dc,damaging:rolled!=null,extra,random});
        if (automatic) captureSave(battle,target,ability.save,false,ability.dc);
        log(battle,target.name+(save?.saved ? ' resists ' : ' fails the save against ')+ability.name+'.');
      }
      const {scale,note}=saveDamageOutcome(target,ability.save,save,ability.dc && ability.half);
      if (rolled!=null) recordDamage(battle,target,Math.floor(rolled*scale),ability.type || 'force',note || ability.name,false,random,actor,{map});
      if (ability.condition && !save?.saved && actorIsUp(target)) {
        addCondition(battle,target,ability.condition,ability.linger ? 60 : 12,ability.linger
          ? {source:actor.id,repeatSave:ability.save,dc:ability.dc,repeatDamage:ability.linger,spellName:ability.name}
          : {source:actor.id,until:{when:'end',actor:actor.id,round:battle.round+1}});
      }
    }
    // Their breath reaches the floor the same as anyone's.
    if (rolled!=null) touchElement(battle,cells,ability.type,{sceneKey:map.key,by:actor.name,random,map});
    return {ability,aim,victims,cells};
  });
}

export function offerEnemyHelp(battle, actor, allies) {
  if (battle.action || !allies.length) return null;
  const ally = allies.slice().sort((a, b) => targetPriority(b) - targetPriority(a))
    .find((entry) => distanceFt(actor, entry) <= 5);
  if (!ally) return null;
  const foe = battle.actors.find((entry) => entry.side === 'party' && actorIsUp(entry) && occupies(entry) &&
    distanceFt(ally, entry) <= 5);
  if (!foe) return null;
  battle.action = 'help';
  foe.helped = {side: actor.side, helper: actor.id, expiresRound: (battle.round ?? 0) + 1};
  log(battle, actor.name + ' helps ' + ally.name + ' against ' + foe.name + '.');
  return {ally, foe};
}

export function pendingHazardTelegraphs(battle, {round = battle.round, turn = battle.turn} = {}) {
  return (battle.hazardTelegraphs ?? []).filter(entry=>{
    if (!hazardMatchesEncounter(battle,entry)) return false;
    const currentIndex=entry.resolveActorId ? battle.order?.indexOf(entry.resolveActorId) ?? -1 : -1;
    const index=currentIndex>=0 ? currentIndex : entry.resolveTurn;
    return entry.resolveRound<round || entry.resolveRound===round && index<=turn;
  });
}

function applyHazardToActor(battle, map, hazard, actor, random) {
  // Authored effects carry their own save/DC and every damage component. Run the
  // normal environment-effect resolver once per creature so a successful save
  // follows the authored onSave rule (usually no damage) instead of a flat hit.
  if (hazard.effects?.length) {
    const origin = hazard.origin ?? {x: actor.x, y: actor.y};
    applyEnvironmentEffects(battle, map, actor, origin,
      environmentRule('trigger-' + hazard.id, hazard.name, hazard.effects), hazard.dc, random);
    return;
  }
  if (hazard.zone) return;
  const amount = typeof hazard.damage === 'number' ? hazard.damage :
    rollDice(String(hazard.damage), {random, label: hazard.name + ' damage'}).total;
  let save=null;
  if (hazard.save && hazard.dc) {
    const automatic=autoFailsSave(actor,hazard.save) || actor.hp===0 && ['str','dex'].includes(hazard.save);
    if (!automatic) save=savingThrow(actor,hazard.save,{battle,map,dc:hazard.dc,damaging:true,random});
    if (automatic) captureSave(battle,actor,hazard.save,false,hazard.dc);
    log(battle, actor.name + (save?.saved ? ' resists ' : ' fails the save against ') + hazard.name + '.');
  }
  const {scale,note}=saveDamageOutcome(actor,hazard.save,save,hazard.dc && hazard.half);
  recordDamage(battle,actor,Math.floor(amount*scale),hazard.type || 'fire',note || hazard.name,false,random,null,{map});
}

export function resolveHazardTelegraphs(battle, map, random = Math.random, scope = {}) {
  // A delayed hazard belongs to one encounter. Drop stale footprints rather than
  // letting a ritual scheduled last fight erupt in the next one.
  if (battle.hazardTelegraphs?.some(entry=>!hazardMatchesEncounter(battle,entry))) {
    battle.hazardTelegraphs=battle.hazardTelegraphs.filter(entry=>hazardMatchesEncounter(battle,entry));
  }
  const due = pendingHazardTelegraphs(battle, scope);
  if (!due.length) return [];
  const resolved = [];
  battle.hazardTelegraphs = (battle.hazardTelegraphs ?? []).filter((entry) => !due.includes(entry));
  for (const hazard of due) {
    if (hazard.sceneKey && map?.key && hazard.sceneKey !== map.key) {
      battle.hazardTelegraphs.push(hazard);
      continue;
    }
    withActionEvent(battle, {id: hazard.id, name: hazard.name}, {action: hazard.name, kind: 'hazard'}, () => {
      log(battle, hazard.name + ' erupts!');
      const hazardScene=hazard.sceneKey ?? map?.key ?? null;
      const cells=new Set(hazard.cells);
      const victims=battle.actors.filter(actor=>actorIsUp(actor) && occupies(actor) &&
        (!hazardScene || (actor.sceneKey ?? map?.key ?? null)===hazardScene) &&
        (!hazard.partyId || actor.side!=='party' || actorPartyId(actor)===hazard.partyId) &&
        actorCells(actor).some(cell=>cells.has(keyAt(cell.x,cell.y))) && eruptionReaches(battle,map,hazard.origin,actor));
      for (const actor of victims) applyHazardToActor(battle,map,hazard,actor,random);
      if (hazard.zone && hazard.origin) {
        const point=normalizedMapPoint(map,hazard.origin.x+.5,hazard.origin.y+.5);
        const rule=environmentRule('trigger-zone',hazard.name,hazard.zone.effects);
        const zone=addEnvironmentZone(battle,map,point,rule,hazard.dc,hazard.zone,
          {partyId:hazard.partyId,cells,random});
        if (zone && !hazard.effects?.length && rule.effects.some(effect=>effect.trigger==='enter')) {
          for (const actor of victims) customZoneTriggers(battle,actor,'enter',undefined,random,{onlyZone:zone});
        }
      }
    });
    resolved.push(hazard);
  }
  return resolved;
}
