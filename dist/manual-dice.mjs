// Typed dice, for tables that roll their own. The rules run straight through, so an action that needs a
// number nobody has typed yet is undone, the number is asked for, and the action runs again from the top.
import {captureContext} from './action-events.mjs';

let session = null;

export class RollNeeded extends Error {
  constructor() { super('Waiting for a roll.'); }
}

/** What has been typed for one action so far. The seed keeps everything left to chance the same on a re-run. */
export const createRolls = (seed = Math.floor(Math.random() * 2 ** 32)) =>
  ({typed: [], next: 0, auto: false, need: null, seed, chance: null, typing: true, paced: false, fight: false, rulings: [], ruled: 0, first: [], lastTarget: null});

function seeded(seed) {
  return () => {
    let value = seed = seed + 0x6D2B79F5 | 0;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

/** Start the action over: the typed rolls are handed out again from the first. */
export function beginAttempt(rolls) {
  Object.assign(rolls, {next: 0, ruled: 0, need: null, lastTarget: null, chance: seeded(rolls.seed)});
}

/** Run one step of an attempt with its typed rolls. Check `rolls.need` afterwards: rules may catch errors. */
export async function withRolls(rolls, run) {
  if (session) return run();
  const before = Math.random;
  session = rolls;
  Math.random = rolls.chance;
  try { return await run(); }
  finally { session = null; Math.random = before; }
}

/** The typed total of `count` dice with `faces` sides, or null for the game to roll them. */
export function typedTotal(count, faces, details) {
  if (!session?.typing || session.need) return null;
  const entry = session.typed[session.next];
  if (entry && entry.count === count && entry.faces === faces) {
    session.next++;
    return entry.total;
  }
  if (session.auto) return null;
  session.typed.length = session.next;
  session.need = {count, faces, ...details, ...captureContext()};
  throw new RollNeeded();
}

/** Whether rolls in the action running now are held for the DM to look at. */
export const holding = () => Boolean(session?.paced && !session.need);

const chosen = () => [...session.first, ...session.rulings.slice(0, session.ruled).flatMap(ruling => ruling.react ?? [])];

/**
 * Reactions picked while this action's rolls were held. Each counts from the roll it was picked on, so a Shield
 * raised against the second blow is not spent on the first.
 */
export const liveReactions = actorId => session ? chosen().filter(choice => choice.actor === actorId) : [];

/** A preview runs the same rolls again for real, so it gives back the ones it used. */
export const markRolls = () => session ? {next: session.next, ruled: session.ruled, lastTarget: session.lastTarget} : null;
export const rewindRolls = mark => { if (mark && session) Object.assign(session, mark); };

/**
 * The DM's say on a roll that has just been made: `{kind: 'd20'}` for a d20, `{kind: 'dice'}` for damage and the like.
 * Stops the action to ask when there isn't one yet; null leaves the roll as it fell. Out of a fight, dice only stop
 * after a d20 has, so resting and shopping run straight through.
 */
export function heldRoll(info) {
  if (!holding() || info.kind === 'dice' && !session.fight && !session.ruled) return null;
  // Damage goes to whoever the last d20 was about.
  if (info.kind === 'd20') session.lastTarget = info.target ?? null;
  const ruling = session.rulings[session.ruled];
  if (ruling?.kind === info.kind && ruling.label === info.label) {
    session.ruled++;
    return ruling;
  }
  if (session.skip) return null;
  session.rulings.length = session.ruled;
  const context = captureContext();
  session.need = {hold: true, ...(info.kind === 'dice' && {target: session.lastTarget}), ...info,
    who: info.who || context.who, by: context.by, action: context.action,
    step: session.ruled, used: chosen().filter(choice => choice.reference).map(choice => choice.actor)};
  throw new RollNeeded();
}

/** Keep the DM's answer to `rolls.need`, for when the action is run again. */
export function ruleRoll(rolls, ruling) {
  const {kind, label} = rolls.need;
  rolls.rulings.push({kind, label, ...ruling});
  rolls.need = null;
}

/** Note the answer to `rolls.need`. A null total means the game rolls that one. */
export function answerRoll(rolls, total) {
  const {count, faces} = rolls.need;
  if (total !== null && !(Number.isSafeInteger(total) && total >= count && total <= count * faces))
    throw new Error('Enter a number from ' + count + ' to ' + count * faces + '.');
  rolls.typed.push({count, faces, total});
  rolls.need = null;
}

/** Dice that add up to a typed total, for the rules that read them one by one. */
export const splitTotal = (total, count) =>
  Array.from({length: count}, (_, index) => Math.floor(total / count) + (index < total % count ? 1 : 0));

/** Put a board back as it was before an attempt, keeping the same objects for whoever is holding them. */
export function rewind(battle, saved) {
  const present = new Map(battle.actors.map(actor => [actor.id, actor]));
  const restore = (target, source) => {
    for (const key of Object.keys(target)) delete target[key];
    return Object.assign(target, source);
  };
  const actors = saved.actors.map(actor => present.has(actor.id) ? restore(present.get(actor.id), actor) : actor);
  restore(battle, saved).actors = actors;
}
