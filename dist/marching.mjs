// The party's formation in a DM's room, drawn on a small grid with the way they are heading at the top. Move
// one of those travelling together and the rest come up with them in that shape, as near as the floor allows,
// as followers do outside a DM's room. It is kept with the room's table state.
import {canStand, distanceFt, lineClear, placeToken} from './combat.mjs';
import {TRAVEL_TOGETHER_FT} from './party-follow.mjs';
import {cellsSeen, inMap, readCells, writeCells} from './table-mode.mjs';

/** Squares along each side of the grid the DM draws on, each one a square of the map. */
export const FORMATION = 7;
const MIDDLE = (FORMATION - 1) / 2;

const onMap = (map, actor) => Number.isInteger(actor.x) && (actor.sceneKey ?? map.key) === map.key;
const able = actor => actor.hp > 0 && !actor.dead;

/**
 * Every hero on this map with their place in the drawing, front first and the middle of a line before its
 * ends. Anyone the DM has not placed falls in behind, three abreast.
 */
export function marchOrder(battle, map) {
  const drawn = battle.tracker?.march?.at ?? {};
  const heroes = battle.actors.filter(actor => actor.side === 'party' && !actor.removedByHost && !actor.summoner && onMap(map, actor));
  const taken = new Set(), places = new Map();
  const put = (actor, spot) => { places.set(actor.id, spot); taken.add(spot.join()); };
  for (const actor of heroes) if (drawn[actor.id] && !taken.has(drawn[actor.id].join())) put(actor, drawn[actor.id]);
  const behind = Math.max(-1, ...[...places.values()].map(([, row]) => row)) + 1;
  const squares = Array.from({length: FORMATION * FORMATION}, (_, i) => [i % FORMATION, Math.floor(i / FORMATION)])
    .sort(([a, row], [b, other]) => (row < behind) - (other < behind) || (Math.abs(a - MIDDLE) > 1) - (Math.abs(b - MIDDLE) > 1) ||
      row - other || Math.abs(a - MIDDLE) - Math.abs(b - MIDDLE) || a - b);
  for (const actor of heroes) if (!places.has(actor.id)) put(actor, squares.find(spot => !taken.has(spot.join())) ?? [MIDDLE, FORMATION - 1]);
  return heroes.map(actor => ({actor, col: places.get(actor.id)[0], row: places.get(actor.id)[1]}))
    .sort((a, b) => a.row - b.row || Math.abs(a.col - MIDDLE) - Math.abs(b.col - MIDDLE) || a.col - b.col);
}

const stored = battle => (battle.tracker.march ??= {});

/** Draws a hero into a square of the grid. Whoever was there takes the square they left. */
export function setPlace(battle, map, id, col, row) {
  const list = marchOrder(battle, map), moving = list.find(entry => entry.actor.id === id);
  if (!moving || ![col, row].every(value => Number.isInteger(value) && value >= 0 && value < FORMATION)) return;
  const march = stored(battle), at = {...march.at};
  for (const entry of list) at[entry.actor.id] = [entry.col, entry.row];
  const there = list.find(entry => entry.col === col && entry.row === row);
  if (there) at[there.actor.id] = [moving.col, moving.row];
  at[id] = [col, row];
  march.at = at;
}

export const setTogether = (battle, together) => { stored(battle).apart = !together; };
export const together = battle => !battle.tracker?.march?.apart;

/** The heroes who can walk, front of the formation first. */
export const movableIds = (battle, map) => marchOrder(battle, map).filter(entry => able(entry.actor)).map(entry => entry.actor.id);

/**
 * Who sets off when `id` is clicked and then a square: those travelling with them, as followers would be, or
 * nobody else. Fights are one at a time.
 */
export function marchers(battle, map, id) {
  const ids = movableIds(battle, map);
  if (!together(battle) || battle.round || battle.tracker?.round || !ids.includes(id)) return [id];
  const lead = battle.actors.find(actor => actor.id === id);
  return ids.filter(other => distanceFt(lead, battle.actors.find(actor => actor.id === other)) <= TRAVEL_TOGETHER_FT);
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const passable = (battle, map, a, b) => inMap(battle, map, b.x, b.y) && lineClear(battle, a, b, map, {ignoreShelter: true});

/** Squares reached from `from`, nearest first, each remembering the one before it. */
function spread(battle, map, from, enough) {
  const seen = new Map([[from.x + ':' + from.y, {x: from.x, y: from.y, steps: 0, last: null}]]), queue = [...seen.values()];
  for (const cell of queue) {
    if (enough(cell)) break;
    for (const [dx, dy] of STEPS) {
      const next = {x: cell.x + dx, y: cell.y + dy, steps: cell.steps + 1, last: cell}, key = next.x + ':' + next.y;
      if (!seen.has(key) && passable(battle, map, cell, next)) { seen.set(key, next); queue.push(next); }
    }
  }
  return queue;
}

/** The squares walked from one spot to another, or none if a wall or a shut door is in the way. */
export function walkBetween(battle, map, from, to) {
  const there = cell => cell.x === to.x && cell.y === to.y;
  let cell = spread(battle, map, from, there).find(there);
  const path = [];
  for (; cell; cell = cell.last) path.unshift({x: cell.x, y: cell.y});
  return path;
}

/** Which of the four ways the walk was going as it arrived. A shuffle of a square or two turns nobody round. */
function heading(path, from, to, before) {
  if (before && path.length && path.length <= 3) return before;
  const near = path.length ? path[Math.max(0, path.length - 5)] : from, dx = to.x - near.x, dy = to.y - near.y;
  if (!dx && !dy) return before ?? {x: 0, y: -1};
  return Math.abs(dx) >= Math.abs(dy) ? {x: Math.sign(dx), y: 0} : {x: 0, y: Math.sign(dy)};
}

/**
 * Walks these heroes to `target` in the shape they are drawn in: the middle of their front line goes there,
 * turned to face the way they walked. Where the shape does not fit it slides over or back to where most of it
 * does, and whoever still has no square takes the nearest one, so a passage draws them out into a file. What
 * they passed is remembered for the players.
 */
export function marchTo(battle, map, ids, target) {
  if (!inMap(battle, map, target.x, target.y)) throw new Error('Click a square of floor.');
  const list = marchOrder(battle, map).filter(entry => ids.includes(entry.actor.id));
  if (!list.length) return [];
  const lead = list[0].actor, from = {x: lead.x, y: lead.y};
  const path = walkBetween(battle, map, from, target), face = heading(path, from, target, battle.tracker?.march?.face);
  const side = {x: -face.y, y: face.x};
  const front = list[0].row, mid = Math.round(list.reduce((sum, entry) => sum + entry.col, 0) / list.length);
  const stood = new Map(list.map(({actor}) => [actor.id, {x: actor.x, y: actor.y}]));
  for (const {actor} of list) actor.x = actor.y = null;
  // Only floor that can be walked to from the spot, so nobody lands on the far side of a wall.
  const room = spread(battle, map, target, cell => cell.steps > 12);
  const reached = new Map(room.map(cell => [cell.x + ':' + cell.y, cell]));
  const wantedAt = (entry, slide, back) => {
    const across = entry.col - mid + slide, behind = entry.row - front + back;
    return {x: target.x + side.x * across - face.x * behind, y: target.y + side.y * across - face.y * behind,
      far: Math.max(Math.abs(across), behind)};
  };
  // A square the long way round a wall is not the one that was drawn.
  const fits = (actor, wanted) => reached.get(wanted.x + ':' + wanted.y)?.steps <= wanted.far + 1 &&
    canStand(battle, actor, wanted.x, wanted.y, map);
  let best = null;
  for (let back = 0; back <= 3; back++) for (let slide = -3; slide <= 3; slide++) {
    const score = list.filter(entry => fits(entry.actor, wantedAt(entry, slide, back))).length * 10 - Math.abs(slide) - back;
    if (!best || score > best.score) best = {score, slide, back};
  }
  const moved = [];
  for (const entry of list) {
    const {actor} = entry, wanted = wantedAt(entry, best.slide, best.back);
    let spot = fits(actor, wanted) ? wanted : null;
    if (!spot) {
      // Near their place in the drawing, and never out ahead of where the DM pointed.
      const worth = cell => Math.hypot(cell.x - wanted.x, cell.y - wanted.y) + cell.steps * .05 +
        ((cell.x - target.x) * face.x + (cell.y - target.y) * face.y > 0 ? 3 : 0);
      spot = room.filter(cell => canStand(battle, actor, cell.x, cell.y, map)).sort((a, b) => worth(a) - worth(b))[0];
    }
    if (!spot) continue;
    placeToken(battle, actor, spot.x, spot.y, map);
    moved.push(actor);
  }
  for (const {actor} of list) if (actor.x === null) Object.assign(actor, stood.get(actor.id));
  if (battle.tracker) {
    stored(battle).face = face;
    if (battle.tracker.fog === 'party') {
      const seen = readCells(battle.tracker.seen, map.cols);
      for (let i = 0; i < path.length; i += 2) for (const key of cellsSeen(battle, map, path[i])) seen.add(key);
      battle.tracker.seen = writeCells(seen, map.cols, map.rows);
    }
  }
  return moved;
}
