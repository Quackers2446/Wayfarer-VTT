import {sharesSpace} from './elevation.mjs';
import {syncAntimagic} from './greater-spells.mjs';
// The rest of the 2014 combat toolbox: grapple, shove, ready, mounted and underwater combat,
// and the reactions of the Protection and Interception fighting styles.
import {
  actorIsUp, addCondition, attacksLeft, canStand, condition, distanceFt, incapacitated, keyAt, lineClear, log, canSee,
  moveLeft, occupies, removeCondition, savingThrow, speedOf, turnView, d20, rollDice, resolveReactionStrike, charmedBy,
} from './combat.mjs';
import {sizeRank, actorCells} from './actor-space.mjs';
import {canReact, modsOf} from './conditions.mjs';
import {wondrousBoost} from './wondrous-items.mjs';
import {equipmentDefenses} from './equipment.mjs';
import {forcedMove} from './forced-movement.mjs';
import {talkBlocker,talkTargets,talkTo,TALK_OPTIONS} from './delve-talk.mjs';
import {recordAction, withActionEvent} from './action-events.mjs';

const error = message => {throw new Error(message);};
const hasTrait = (actor, name) => actor?.classRules?.edition === '2014' && actor.classRules.traits?.includes(name);
const enemies = (a, b) => a.side !== b.side && a.side !== 'neutral' && b.side !== 'neutral';
const find = (battle, id) => battle.actors.find(actor => actor.id === id);

export const athletics = actor => (actor.skillBonuses?.athletics ?? actor.ability?.str ?? 0) + wondrousBoost(actor, 'str');
export const escapeBonus = actor => Math.max(athletics(actor), actor.skillBonuses?.acrobatics ?? actor.ability?.dex ?? 0);
const check = (battle, actor, bonus, label, random) => d20(bonus, {actor, check: true, battle, random, label});

// ── Grapple and shove ──
// Both replace one attack of the Attack action.
function spendAttack(battle, actor) {
  const budget = turnView(battle, actor);
  if (!battle.round || !actorIsUp(actor) || incapacitated(actor)) error('This character cannot act.');
  if (budget.action && budget.action !== 'attack') error('This token has used its action.');
  if (!attacksLeft(budget, actor)) error('No attacks remain this turn.');
  budget.action = 'attack';
  budget.attacksMade += 1;
}

function contestTarget(battle, actor, target) {
  if (!target || target === actor || !actorIsUp(target) || !occupies(target)) error('Choose a creature.');
  if (distanceFt(actor, target) > 5) error('That creature is out of reach.');
  if (sizeRank(target) > sizeRank(actor) + 1) error(target.name + ' is too large.');
  if (charmedBy(actor, target)) error('This character is charmed by the target.');
}

function contest(battle, actor, target, label, random) {
  if (incapacitated(target)) return true;
  const mine = check(battle, actor, athletics(actor), actor.name + ' · Athletics', random);
  const theirs = check(battle, target, escapeBonus(target), target.name + ' · resist', random);
  log(battle, actor.name + ' tries to ' + label + ' ' + target.name + ' — ' + mine.total + ' vs ' + theirs.total + (mine.total > theirs.total ? ', succeeds.' : ', fails.'));
  return mine.total > theirs.total;
}

export const grappledBy = (actor, grappler) => Boolean(actor?.conditions?.some(effect => effect.grappler === grappler.id));
export const grappling = (battle, actor) => battle.actors.filter(entry => grappledBy(entry, actor));

export function grapple(battle, actor, target, random = Math.random) {
  contestTarget(battle, actor, target);
  if (actor.dragging || actor.carrying) error('Grappling needs a free hand.');
  if (grappledBy(target, actor)) error(target.name + ' is already grappled.');
  spendAttack(battle, actor);
  return withActionEvent(battle, actor, {action: 'Grapple', kind: 'check', target: target.name, targetActor: target.id}, () => {
    if (!contest(battle, actor, target, 'grapple', random)) return false;
    addCondition(battle, target, 'Grappled', 86400, {source: actor.id, grappler: actor.id, escape: {contest: actor.id, ability: 'str'}});
    syncCombatStates(battle);
    return true;
  });
}

export function releaseGrapple(battle, actor) {
  const held = grappling(battle, actor);
  if (!held.length) error('This character is not grappling anyone.');
  for (const target of held) {
    target.conditions = target.conditions.filter(effect => effect.grappler !== actor.id);
    log(battle, actor.name + ' lets go of ' + target.name + '.');
  }
  syncCombatStates(battle);
}

export function shove(battle, actor, target, mode, map, random = Math.random) {
  contestTarget(battle, actor, target);
  if (!['prone', 'push'].includes(mode)) error('Choose to knock prone or push.');
  spendAttack(battle, actor);
  return withActionEvent(battle, actor, {action: mode === 'prone' ? 'Shove prone' : 'Shove', kind: 'check', target: target.name, targetActor: target.id}, () => {
    if (!contest(battle, actor, target, 'shove', random)) return false;
    if (mode === 'prone') {
      target.prone = true;
      log(battle, target.name + ' is knocked prone.');
      forcedDismount(battle, target, map, random);
    } else {
      if (!forcedMove(battle, target, actor, 5, map, {random})) log(battle, target.name + ' has nowhere to go.');
      else forcedDismount(battle, target, map, random);
    }
    syncCombatStates(battle);
    return true;
  });
}

/** A grappled creature is hauled into the space its grappler just left. */
export function dragGrappled(battle, mover, previous, map) {
  const clinging = battle.actors.filter(entry => mover.conditions?.some(effect => effect.attached === entry.id));
  for (const target of [...grappling(battle, mover), ...clinging]) {
    if (distanceFt(mover, target) <= 5) continue;
    const moved = {...target, x: previous.x, y: previous.y};
    const blocked = battle.actors.some(other => other !== target && other !== mover && occupies(other) && sharesSpace(battle, moved, other));
    if (!blocked && !sharesSpace(battle, moved, mover)) {target.x = previous.x; target.y = previous.y;}
  }
}

// ── Ready ──
export function readyAttack(battle, actor, weaponName) {
  const budget = turnView(battle, actor);
  if (!battle.round || !actorIsUp(actor) || incapacitated(actor)) error('Readying happens on your turn in combat.');
  if (budget.action) error('This token has used its action.');
  budget.action = 'ready';
  actor.readied = {weapon: weaponName};
  log(battle, actor.name + ' readies ' + weaponName + ' for the next enemy to come within range.');
  recordAction(battle, actor, {action: 'Ready'});
}

const reachOf = weapon => weapon.normalRange || weapon.reach || 5;

function release(battle, actor, enemy, weapons, map, random) {
  const weapon = weapons(actor).find(entry => entry.name === actor.readied.weapon);
  if (!weapon || distanceFt(actor, enemy) > reachOf(weapon) || !lineClear(battle, actor, enemy, map)) return false;
  delete actor.readied;
  actor.reactionUsed = true;
  log(battle, actor.name + ' releases the readied attack on ' + enemy.name + '.');
  resolveReactionStrike(battle, actor, enemy, weapon, {reaction: true, map}, random);
  return true;
}

/** `trigger` is an enemy that just moved or attacked; readied attacks that can reach it go off. */
export function releaseReadied(battle, trigger, weapons, map, random = Math.random) {
  if (!battle.round) return;
  for (const actor of battle.actors) {
    if (!actorIsUp(trigger)) return;
    if (!actor.readied || !enemies(actor, trigger) || !actorIsUp(actor) || !occupies(actor) || !canReact(actor) ||
        charmedBy(actor, trigger) || !canSee(battle, actor, trigger, map)) continue;
    release(battle, actor, trigger, weapons, map, random);
  }
}

// ── Mounted combat ──
export const riderOf = (battle, mount) => battle.actors.find(actor => actor.mountedOn === mount.id);
export const mountOf = (battle, rider) => rider?.mountedOn ? find(battle, rider.mountedOn) : null;
export const isRidingPair = (a, b) => Boolean(a && b && (a.mountedOn === b.id || b.mountedOn === a.id));

export function canMount(rider, mount) {
  if (!mount || mount === rider || !actorIsUp(mount) || !occupies(mount) || rider.mountedOn || mount.mountedOn) return false;
  if (sizeRank(mount) < sizeRank(rider) + 1) return false;
  // Allies and summoned steeds are willing; so is an unclaimed animal that is not fighting anyone.
  return mount.side === rider.side || mount.side === 'neutral' && /beast/i.test(mount.creatureType ?? '');
}

function halfMove(battle, rider, what) {
  if (!battle.round) return;
  const budget = turnView(battle, rider);
  const cost = Math.floor((rider.speed ?? 30) / 2);
  if (moveLeft(battle, rider) < cost) error(what + ' takes half your speed.');
  budget.spent += cost;
}

export function mountUp(battle, rider, mount) {
  if (!canMount(rider, mount) || distanceFt(rider, mount) > 5) error('Choose a willing creature beside you, at least one size larger.');
  if (riderOf(battle, mount)) error(mount.name + ' already has a rider.');
  halfMove(battle, rider, 'Mounting');
  rider.mountedOn = mount.id;
  rider.x = mount.x; rider.y = mount.y;
  log(battle, rider.name + ' mounts ' + mount.name + '.');
  syncCombatStates(battle);
}

function besideSpot(battle, rider, mount, map) {
  const cells = actorCells(mount);
  for (const radius of [1, 2]) {
    for (const cell of cells) for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      const x = cell.x + dx, y = cell.y + dy, spot = {...rider, x, y};
      if (cells.some(own => own.x === x && own.y === y)) continue;
      if (map && canStand(battle, rider, x, y, map) || !map && !battle.actors.some(other => other !== rider && occupies(other) && sharesSpace(battle, spot, other))) return {x, y};
    }
  }
  return null;
}

function leaveSaddle(battle, rider, mount, map) {
  const spot = besideSpot(battle, rider, mount, map);
  delete rider.mountedOn;
  delete rider.mountSpeed;
  if (spot) {rider.x = spot.x; rider.y = spot.y;}
}

export function dismount(battle, rider, map) {
  const mount = mountOf(battle, rider);
  if (!mount) error('This character is not riding anything.');
  halfMove(battle, rider, 'Dismounting');
  leaveSaddle(battle, rider, mount, map);
  log(battle, rider.name + ' dismounts.');
  syncCombatStates(battle);
}

/** Knocked prone or shoved: DC 10 Dexterity or come off the mount, landing prone. */
export function forcedDismount(battle, subject, map, random = Math.random) {
  const mount = subject.mountedOn ? mountOf(battle, subject) : subject;
  const rider = subject.mountedOn ? subject : riderOf(battle, subject);
  if (!rider || !mount) return;
  const save = savingThrow(rider, 'dex', {battle, dc: 10, map, random});
  log(battle, rider.name + ' tries to keep their seat — ' + save.total + ' vs DC 10' + (save.saved ? ', and stays on.' : ', and falls.'));
  if (save.saved) return;
  leaveSaddle(battle, rider, mount, map);
  rider.prone = true;
}

/** Riders travel with their mounts. `mover` is whichever of the pair just moved. */
export function carryPair(battle, mover) {
  const other = mountOf(battle, mover) ?? riderOf(battle, mover);
  if (other) {other.x = mover.x; other.y = mover.y;}
}

// ── Underwater ──
export const inWater = (battle, actor, map) => Boolean(map?.underwater || actorCells(actor).some(cell => {
  const terrain = battle.terrain?.[keyAt(cell.x, cell.y)];
  // Deep water is under whoever flies over it, not around them.
  return terrain === 'water' || terrain === 'deep' && !(actor.altitudeFt > 0);
}));
export const submerged = (battle, actor, map) => Boolean(map?.underwater || actor.submerged && inWater(battle, actor, map));

export function toggleSubmerged(battle, actor, map) {
  if (actor.submerged) {
    delete actor.submerged;
    log(battle, actor.name + ' surfaces.');
  } else {
    if (!inWater(battle, actor, map)) error('There is no water here.');
    actor.submerged = true;
    log(battle, actor.name + ' goes under.');
  }
}

const underwaterMelee = /\b(dagger|javelin|shortsword|spear|trident)\b/i;
const underwaterRanged = /\b(crossbow|net|javelin|spear|trident|dart)\b/i;

/** PHB underwater combat for one weapon attack: `{disadvantage, miss}`. */
export function underwaterAttack(battle, attacker, target, weapon, map) {
  if (!submerged(battle, attacker, map) || weapon.spellAttack) return {};
  const name = String(weapon.baseWeapon ?? weapon.name);
  const ranged = Boolean(weapon.normalRange);
  if (ranged) {
    if (distanceFt(attacker, target) > weapon.normalRange) return {miss: true};
    return {disadvantage: !underwaterRanged.test(name)};
  }
  return {disadvantage: !attacker.swimSpeed && !underwaterMelee.test(name)};
}

// ── Fighting styles that protect an ally ──
const shielded = actor => Boolean(equipmentDefenses(actor).shield);

/** Protection: a shield-bearer beside the target spoils the attack. */
export function protect(battle, attacker, target) {
  if (!battle.round) return false;
  const guard = battle.actors.find(entry => entry !== target && entry !== attacker && entry.side === target.side && hasTrait(entry, 'Protection') &&
    actorIsUp(entry) && occupies(entry) && canReact(entry) && shielded(entry) && distanceFt(entry, target) <= 5);
  if (!guard) return false;
  guard.reactionUsed = true;
  log(battle, guard.name + ' raises their shield to protect ' + target.name + '.');
  return true;
}

/** Interception: a neighbor takes some of the force out of a hit. */
export function intercept(battle, attacker, target, damage, random = Math.random) {
  if (!battle.round || damage <= 0) return damage;
  const guard = battle.actors.find(entry => entry !== target && entry !== attacker && entry.side === target.side && hasTrait(entry, 'Interception') &&
    actorIsUp(entry) && occupies(entry) && canReact(entry) && distanceFt(entry, target) <= 5);
  if (!guard) return damage;
  guard.reactionUsed = true;
  const roll = rollDice('1d10+' + (guard.proficiency ?? 2), {random, label: 'Interception'});
  log(battle, guard.name + ' intercepts the blow, reducing damage by ' + Math.min(damage, roll.total) + '.');
  return Math.max(0, damage - roll.total);
}

// ── Upkeep ──
/** Ends grapples and rides that no longer hold, and records what each survivor's speed depends on. */
export function syncCombatStates(battle) {
  syncAntimagic(battle);
  for (const actor of battle.actors) {
    if (actor.conditions?.some(effect => effect.grappler || effect.attached)) {
      actor.conditions = actor.conditions.filter(effect => {
        if (!effect.grappler && !effect.attached) return true;
        const grappler = find(battle, effect.grappler ?? effect.attached);
        // Something clinging on stays put however dazed it is; a tentacle can hold from further off.
        const holds = grappler && actorIsUp(grappler) && (effect.attached || !incapacitated(grappler)) && occupies(grappler) &&
          distanceFt(grappler, actor) <= (effect.reach ?? 5);
        if (!holds) log(battle, actor.name + (effect.attached ? ' is free of the ' + grappler?.name + '.' : ' is no longer grappled.'));
        return holds;
      });
    }
  }
  for (const actor of battle.actors) {
    // A weapon left on a sticky shield comes loose once its bearer is down or gone.
    const left = actor.conditions?.find(effect => effect.stuckOn);
    const bearer = left && find(battle, left.stuckOn);
    if (left && !(bearer && actorIsUp(bearer) && occupies(bearer))) {
      removeCondition(actor, left);
      log(battle, actor.name + ' gets the ' + left.stuck + ' back.');
    }
  }
  for (const actor of battle.actors) {
    // Dragging a creature two or more sizes smaller costs nothing.
    if (grappling(battle, actor).some(target => sizeRank(target) > sizeRank(actor) - 2)) actor.grappling = true;
    else delete actor.grappling;
    if (!actor.mountedOn) continue;
    const mount = find(battle, actor.mountedOn);
    if (!mount || !actorIsUp(mount) || !occupies(mount)) {
      if (mount) {actor.prone = true; log(battle, actor.name + ' is thrown as ' + mount.name + ' goes down.');}
      delete actor.mountedOn;
      delete actor.mountSpeed;
    } else actor.mountSpeed = speedOf(mount);
    if (!actorIsUp(actor)) {delete actor.mountedOn; delete actor.mountSpeed; actor.prone = true;}
  }
}

// ── Action bar ──
/** The extra common actions a creature can take right now; `target` ones are aimed by clicking a token. */
export function maneuverActions(battle, actor, {weapons = [], map} = {}) {
  const list = [];
  const add = (id, name, description, extra = {}) => list.push({id, name, description, timing: 'action', ...extra});
  const near = entry => entry !== actor && actorIsUp(entry) && occupies(entry) && distanceFt(actor, entry) <= 5;
  if (battle.round) {
    add('grapple', 'Grapple', 'Replaces one attack: Athletics against the target’s Athletics or Acrobatics. A grappled creature cannot move.', {target: true, timing: 'attack'});
    add('shove', 'Shove', 'Replaces one attack: knock a creature within 5 ft prone, or push it 5 ft away. Pushed off a ledge, it falls.', {target: true, timing: 'attack',
      options: [{id: 'shove-prone', label: 'Knock prone'}, {id: 'shove-push', label: 'Push away'}]});
    add('help', 'Help', 'Distract an enemy within 5 ft: the next ally to attack it has advantage.', {target: true});
    // One Ready action: with several weapons it asks which, once chosen.
    const held = weapons.filter(weapon => !weapon.bonusAttack && !weapon.thrownAttack && Number.isFinite(weapon.bonus));
    const text = 'Hold an attack for the next enemy that comes within its range, using your reaction.';
    if (held.length === 1) add('ready:' + held[0].name, 'Ready Attack', text + ' (' + held[0].name + ')');
    else if (held.length) add('ready', 'Ready Attack', text, {options: held.map(weapon => ({id: 'ready:' + weapon.name, label: weapon.name}))});
  }
  // The weak, the lone and the leaderless will hear you out: an action in a fight, free outside one.
  const listeners=map?.module==='Delve' ? talkTargets(battle,map,actor) : [];
  const talkFoe=map?.module==='Delve' && !listeners.length
    ? battle.actors.find(target=>target.side==='hostile'&&actorIsUp(target)&&occupies(target)&&canSee(battle,actor,target,map)) : null;
  if (listeners.length || talkFoe) {
    add('talk', 'Talk', 'Talk a foe down instead of fighting it: Persuade to make it stand down, or Intimidate to send it running. Only the weak, the lone, and those whose lord has fallen will listen; it takes your action in a fight.',
      {target: true, timing: 'action', options: TALK_OPTIONS, reason:talkFoe ? talkBlocker(battle,map,actor,talkFoe) : ''});
  }
  if (grappling(battle, actor).length) add('release', 'Release grapple', 'Let go. This costs nothing.', {timing: 'free'});
  if (actor.mountedOn) add('dismount', 'Dismount', 'Climb down, spending half your speed.', {timing: 'move'});
  else if (battle.actors.some(entry => near(entry) && canMount(actor, entry) && !riderOf(battle, entry))) {
    add('mount', 'Mount', 'Climb onto a willing creature at least one size larger, spending half your speed.', {target: true, timing: 'move'});
  }
  if (actor.submerged) add('submerge', 'Surface', 'Come up out of the water.', {timing: 'free'});
  else if (!map?.underwater && inWater(battle, actor, map)) add('submerge', 'Go under', 'Submerge: underwater combat rules apply to you.', {timing: 'free'});
  return list;
}

export function useManeuver(battle, actor, id, target, map, random = Math.random) {
  if (!actorIsUp(actor) || incapacitated(actor)) error('This character cannot act.');
  if (id === 'grapple') return grapple(battle, actor, target, random);
  if (id === 'shove') id = 'shove-prone';
  if (id === 'shove-prone' || id === 'shove-push') return shove(battle, actor, target, id.slice(6), map, random);
  if (id === 'talk') id = 'talk-persuade';
  if (id === 'talk-persuade' || id === 'talk-intimidate') return talkTo(battle, map, actor, target, id.slice(5), random);
  if (id === 'release') return releaseGrapple(battle, actor);
  if (id === 'dismount') return dismount(battle, actor, map);
  if (id === 'mount') return mountUp(battle, actor, target);
  if (id === 'submerge') return toggleSubmerged(battle, actor, map);
  if (id.startsWith('ready:')) return readyAttack(battle, actor, id.slice(6));
  error('Unknown action.');
}
