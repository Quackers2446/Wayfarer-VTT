// Moving on your own turn at a real table, from the phone sheet: as far as your speed takes you, by the same
// walls and difficult ground as the rest of the game, only onto squares the players have seen. Nothing else
// happens: attacks, traps and the rest are called out at the table.
import {actorCells} from './actor-space.mjs';
import {placeToken, scoredApproach, speedOf} from './combat.mjs';
import {conditionsOf, currentEntry, inMap, playerSight} from './table-mode.mjs';

const HELD = ['Grappled', 'Restrained', 'Stunned', 'Paralyzed', 'Petrified', 'Unconscious'];

const onMap = (map, actor) => Number.isInteger(actor.x) && (actor.sceneKey ?? map.key) === map.key;
const find = (battle, id) => battle.actors.find(actor => actor.id === id);
const thisRound = (battle, id) => {
  const record = battle.tracker?.moves?.[id];
  return record && record.round === battle.tracker.round ? record : null;
};
const keep = (battle, id, record) => { ((battle.tracker.moves ??= {})[id] = {...record, round: battle.tracker.round}); };

/** What the players know of the map: which squares (all of them if null) and which creatures. */
export function playersKnow(battle, map) {
  const sight = playerSight(battle, map);
  const squares = sight && new Set([...sight.visible, ...sight.remembered]);
  const creature = actor => actor.side === 'party' || !actor.unrevealed &&
    (!sight || actorCells(actor).some(cell => sight.visible.has(cell.x + ':' + cell.y)));
  return {squares, creature, visible: sight?.visible ?? null};
}

/** The distance this turn's mover has walked, or 0. */
export const walked = (battle, id) => thisRound(battle, id)?.spent ?? 0;

/** Whether their last walk can still be taken back: nobody has put them somewhere else since. */
export function canTakeBack(battle, id) {
  const record = thisRound(battle, id), actor = find(battle, id);
  return Boolean(record?.from && actor && actor.x === record.at[0] && actor.y === record.at[1]);
}

/** Where this hero's movement stands, or null when it is not their turn to move. */
export function turnMoves(battle, map, id) {
  const tracker = battle.tracker, actor = find(battle, id);
  if (!tracker?.on || !tracker.round || currentEntry(battle)?.id !== id || !actor || actor.dead || actor.hp <= 0 || !onMap(map, actor)) return null;
  const record = thisRound(battle, id), held = conditionsOf(battle, id).find(name => HELD.includes(name));
  const walk = speedOf(actor), speed = held || !walk ? 0 : Math.floor(Math.max(walk, actor.flySpeed || 0) / 5) * 5;
  const dash = Boolean(record?.dash), budget = speed * (dash ? 2 : 1), spent = record?.spent ?? 0;
  return {actor, speed, budget, spent, left: Math.max(0, budget - spent), dash, held, from: canTakeBack(battle, id) ? record.from : null};
}

/** The squares they can stop on with what is left, each with what it costs. */
export function reachable(battle, map, id) {
  const state = turnMoves(battle, map, id), found = new Map();
  if (!state || state.left < 5) return found;
  const {actor, left} = state, known = playersKnow(battle, map);
  // A creature they know nothing of must not show up as a hole in where they can go.
  const theirs = {...battle, actors: battle.actors.filter(other => other === actor || known.creature(other))};
  scoredApproach(theirs, actor, map, cell => {
    const key = cell.x + ':' + cell.y;
    if ((cell.x !== actor.x || cell.y !== actor.y) && cell.cost <= left && inMap(battle, map, cell.x, cell.y) &&
        (!known.squares || known.squares.has(key)) && !(found.get(key)?.cost <= cell.cost)) found.set(key, {x: cell.x, y: cell.y, cost: cell.cost});
    return 0;
  }, {budget: left});
  return found;
}

export function takeStep(battle, map, id, x, y) {
  const state = turnMoves(battle, map, id);
  if (!state) throw new Error('You can move when it’s your turn.');
  const spot = reachable(battle, map, id).get(x + ':' + y);
  if (!spot) throw new Error('You can’t get there this turn.');
  const {actor} = state, from = state.from ?? [actor.x, actor.y];
  // What was walked before the DM last put them somewhere stays walked.
  const before = state.from ? thisRound(battle, id).before : state.spent;
  try {placeToken(battle, actor, x, y, map);} catch {throw new Error('Something is in the way there. Tell your DM.');}
  keep(battle, id, {spent: state.spent + spot.cost, dash: state.dash, before, from, at: [x, y]});
}

/** Back to where they set off from, with the movement that walk took. */
export function takeBack(battle, map, id) {
  const record = thisRound(battle, id), actor = find(battle, id);
  if (!canTakeBack(battle, id)) throw new Error('There is no move to take back.');
  placeToken(battle, actor, record.from[0], record.from[1], map);
  keep(battle, id, {spent: record.before, dash: record.dash});
}

/** Dashing doubles what they may walk this turn. */
export function setDash(battle, map, id, dash) {
  const state = turnMoves(battle, map, id);
  if (!state) throw new Error('You can move when it’s your turn.');
  if (!dash && state.spent > state.speed) throw new Error('You have already walked further than that.');
  keep(battle, id, {...thisRound(battle, id), spent: state.spent, dash});
}
