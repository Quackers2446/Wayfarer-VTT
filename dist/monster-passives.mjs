// Stat block traits and reactions that change how a fight goes.  Read on demand from what the creature
// carries, so monsters already standing in a saved room get them too.
import {actorIsUp,canStand,distanceFt,heal,incapacitated,lineClear,log,makeActor,occupies,recordDamage,rollDice,savingThrow} from './combat.mjs';
import {resistKnockdown} from './artificer-play.mjs';
import {sizeRank} from './actor-space.mjs';
import {canReact} from './conditions.mjs';

const text = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(text).join(' ') :
  value ? text([value.entries, value.items, value.entry]) : '';
const plain = value => text(value).replace(/\{@(?:dc) (\d+)[^}]*\}/g, 'DC $1').replace(/\{@\w+ ([^|}]+)[^}]*\}/g, '$1').replace(/\{@\w+\}/g, '');
const find = (list, pattern) => list?.find?.(entry => pattern.test(entry?.name ?? ''));
export const monsterTrait = (actor, pattern) => find(actor?.traits ?? actor?.trait, pattern);
const reactionOf = (actor, pattern) => find(actor?.reactionList, pattern);
const up = actor => actorIsUp(actor) && occupies(actor);
const dice = body => body.match(/(?:extra \d+ )?\(?(\d+d\d+(?: ?\+ ?\d+)?)\)?/)?.[1]?.replace(/\s/g, '');
const side = (first, second) => first.side === second.side && first.side !== 'neutral';

// ── Attacking ──
/** Pounce, Charge and Trampling Charge: what a long run at the target adds to the named attack. */
function chargeOf(attacker, target, weapon) {
  const entry = monsterTrait(attacker, /^(Pounce|Charge|Trampling Charge)$/i);
  if (!entry || !attacker.turnStart) return null;
  const body = plain(entry.entries);
  const feet = Number(body.match(/at least (\d+) feet/i)?.[1]);
  const attack = body.match(/hits (?:it|a target) with (?:a|an|its) ([a-z' ]+?) attack/i)?.[1];
  if (!feet || !attack || !weapon.name.toLowerCase().includes(attack.toLowerCase())) return null;
  const from = {...attacker, ...attacker.turnStart};
  // A run has to end nearer than it began.
  if (distanceFt(from, attacker) < feet || distanceFt(from, target) <= distanceFt(attacker, target)) return null;
  const extra = body.match(/extra \d+ \((\d+d\d+(?: ?\+ ?\d+)?)\) ([a-z]+ )?damage/i);
  return {name: entry.name, formula: extra?.[1]?.replace(/\s/g, ''), type: extra?.[2]?.trim(),
    dc: Number(body.match(/DC ?(\d+) Strength/i)?.[1]) || 0, prone: /knocked prone/i.test(body)};
}

const besideAlly = (battle, attacker, target) => battle.actors.some(other => other !== attacker && other !== target &&
  up(other) && !incapacitated(other) && side(other, attacker) && distanceFt(other, target) <= 5);

/** Extra damage a stat block's trait adds to a hit: {label, formula, type}. */
export function monsterStrikes(battle, attacker, target, weapon, {advantage = false, disadvantage = false} = {}) {
  const riders = [];
  if (!attacker.traits?.length && !attacker.trait?.length) return riders;
  const stamp = (battle.combatId ?? '') + '|' + (battle.round ?? 0) + '|' + (battle.turn ?? 0);
  const fresh = key => !battle.round || attacker[key] !== stamp && (attacker[key] = stamp);
  const add = (entry, key) => {
    const formula = entry && dice(plain(entry.entries));
    if (formula && fresh(key)) riders.push({label: entry.name, formula, type: weapon.type});
  };
  const flanked = besideAlly(battle, attacker, target);
  if (advantage && !disadvantage || flanked && !disadvantage) add(monsterTrait(attacker, /^Sneak Attack/i), 'traitSneakTurn');
  if (flanked) add(monsterTrait(attacker, /^Martial Advantage$/i), 'traitMartialTurn');
  if (battle.round === 1 && target.actedCombat !== battle.combatId) add(monsterTrait(attacker, /^Surprise Attack$/i), 'traitSurpriseTurn');
  const charge = chargeOf(attacker, target, weapon);
  if (charge?.formula) riders.push({label: charge.name, formula: charge.formula, type: charge.type ?? weapon.type});
  return riders;
}

/** A charge that lands can put its target on the ground. */
export function monsterFollowUp(battle, attacker, target, weapon, {map, random}) {
  const charge = chargeOf(attacker, target, weapon);
  if (!charge?.dc || !charge.prone || !up(target) || target.prone) return;
  const save = savingThrow(target, 'str', {battle, map, dc: charge.dc, random});
  log(battle, target.name + ' Strength save ' + save.total + ' vs DC ' + charge.dc + ' against ' + charge.name + '.');
  if (!save.saved && !resistKnockdown(battle, target)) target.prone = true;
}

export const isReckless = actor => Boolean(monsterTrait(actor, /^Reckless$/i));
export const hasMagicWeapons = actor => Boolean(monsterTrait(actor, /^Magic Weapons$/i));
export const hasFlyby = actor => Boolean(monsterTrait(actor, /^Flyby$/i));
/** A swarm worn down to half its hit points bites half as hard. */
export const isSwarm = actor => Boolean(monsterTrait(actor, /^Swarm$/i));
export const thinned = actor => isSwarm(actor) && actor.hp <= actor.maxHp / 2;

// ── Defending ──
/** Parry: a reaction that adds to AC against one melee hit it can turn aside. */
export function parry(battle, attacker, target, total, ac) {
  const entry = reactionOf(target, /^Parry$/i);
  if (!entry || !canReact(target) || incapacitated(target)) return 0;
  const bonus = Number(plain(entry.entries).match(/adds (\d+) to its AC/i)?.[1]);
  // Kept for a blow it actually turns aside.
  if (!bonus || total >= ac + bonus) return 0;
  if (battle.round) target.reactionUsed = true;
  log(battle, target.name + ' parries ' + attacker.name + '’s blow (+' + bonus + ' AC).');
  return bonus;
}

/** The damage types this creature drinks in: they heal it and do no harm. */
export const absorbs = (actor, type) => Boolean(type && monsterTrait(actor, new RegExp('^' + type + ' Absorption$', 'i')));
export function absorb(battle, actor, amount) {
  const healed = actor.dead ? 0 : heal(actor, amount);
  log(battle, actor.name + ' absorbs the damage' + (healed ? ' and regains ' + healed + ' HP.' : '.'));
}

/** Relentless: once, a small enough blow leaves it standing on 1 hit point. */
export function holdsOn(battle, actor, damage) {
  const entry = monsterTrait(actor, /^Relentless/i);
  const limit = entry && Number(plain(entry.entries).match(/takes (\d+) damage or less/i)?.[1]);
  if (!limit || damage > limit || actor.relentlessSpent) return false;
  actor.relentlessSpent = true;
  log(battle, actor.name + ' will not fall (Relentless).');
  return true;
}

// ── Frost ──
const turnStamp = battle => (battle.combatId ?? '') + '|' + (battle.round ?? 0) + '|' + (battle.turn ?? 0);
const auraDice = actor => {const entry = monsterTrait(actor, /^Freezing Aura$/i); return entry && dice(plain(entry.entries));};
function chill(battle, source, creature, formula, random, map) {
  const roll = rollDice(formula, {random, label: source.name + ' · Freezing Aura'});
  log(battle, creature.name + ' is bitten by the cold around ' + source.name + '.');
  recordDamage(battle, creature, roll.total, 'cold', roll.breakdown, false, random, source, {map});
}

/** Freezing Aura, as a turn begins: friend or foe, anyone this close is caught. */
export function freezingStart(battle, actor, map, random) {
  if (!battle.round || !up(actor)) return;
  for (const source of battle.actors) {
    const formula = source !== actor && up(source) && auraDice(source);
    if (formula && up(actor) && distanceFt(source, actor) <= 5 && lineClear(battle, source, actor, map)) chill(battle, source, actor, formula, random, map);
  }
}

/** Freezing Aura, on a melee hit from within 5 feet. */
export function freezingHit(battle, attacker, target, ranged, {map, random}) {
  const formula = !ranged && auraDice(target);
  if (formula && distanceFt(attacker, target) <= 5) chill(battle, target, attacker, formula, random, map);
}

/** Fire is remembered for the turn it lands in. */
export function noteFire(battle, actor, amount) {if (amount > 0 && battle.round) actor.burnedTurn = turnStamp(battle);}

/** Rebirth in Ice: once a day, brought to 0 hit points with no fire on her that turn, she freezes instead of dying.
 *  True while the ice holds. Fire in the same turn melts it. */
export function iceHolds(battle, actor, before, fire) {
  if (!monsterTrait(actor, /^Rebirth in Ice/i)) return false;
  const now = turnStamp(battle);
  if (actor.rebirthPending) {
    if (!(fire > 0 && battle.round && actor.rebirthPending === now)) return true;
    delete actor.rebirthPending;
    log(battle, 'Fire melts the ice around ' + actor.name + '.');
    return false;
  }
  const burned = fire > 0 || battle.round && actor.burnedTurn === now;
  if (before <= 0 || burned || (battle.elapsed ?? 0) - (actor.rebornAt ?? -86400) < 86400) return false;
  Object.assign(actor, {rebirthPending: now, rebornAt: battle.elapsed ?? 0});
  log(battle, actor.name + ' freezes into an egg of ice.');
  return true;
}

/** At the start of her next turn she bursts out. */
export function burstFromIce(battle, actor) {
  if (!actor.rebirthPending) return;
  delete actor.rebirthPending;
  if (actor.dead || actor.hp) return;
  const body = plain(monsterTrait(actor, /^Rebirth in Ice/i)?.entries);
  actor.hp = Math.min(Number(body.match(/with (\d+) hit points/i)?.[1]) || 1, actor.maxHp);
  actor.prone = false;
  log(battle, actor.name + ' bursts out of the ice with ' + actor.hp + ' HP!');
}

/** Split: an ooze cut or shocked while still sturdy becomes two smaller ones. */
export function splits(battle, actor, amounts, map) {
  const entry = reactionOf(actor, /^Split$/i);
  if (!entry || !map || !up(actor) || actor.hp < 10 || sizeRank(actor) < sizeRank({creatureSize: 'M'})) return;
  const body = plain(entry.entries).toLowerCase();
  if (![...amounts].some(([type, amount]) => amount > 0 && body.includes(type))) return;
  const size = 'TSMLHG'[sizeRank(actor) - 1];
  const hp = Math.floor(actor.hp / 2);
  const half = {...structuredClone(actor), id: crypto.randomUUID(), creatureSize: size, hp, maxHp: hp};
  const spot = [...Array(48).keys()].map(index => ({x: actor.x + index % 7 - 3, y: actor.y + Math.floor(index / 7) - 3}))
    .filter(({x, y}) => (x !== actor.x || y !== actor.y) && canStand(battle, half, x, y, map))
    .sort((a, b) => distanceFt(actor, a) - distanceFt(actor, b))[0];
  if (!spot) return;
  Object.assign(actor, {creatureSize: size, hp, maxHp: hp});
  // The two share one reward between them.
  const reward = Math.floor((actor.rewardXp ?? 0) / 2);
  actor.rewardXp = reward;
  const twin = makeActor({...half, ...spot, rewardXp: reward, loot: []});
  twin.id = half.id;
  battle.actors.push(twin);
  if (battle.round && battle.order) {
    const at = battle.order.indexOf(actor.id);
    twin.initiativeRoll = actor.initiativeRoll;
    battle.order.splice(at < 0 ? battle.order.length : at + 1, 0, twin.id);
    if (at >= 0 && at < battle.turn) battle.turn++;
  }
  log(battle, actor.name + ' splits in two!');
}
