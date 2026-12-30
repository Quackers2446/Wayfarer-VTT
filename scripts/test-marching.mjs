import assert from 'node:assert/strict';
import {test} from 'node:test';

import {makeActor, newBattle} from '../dist/combat.mjs';
import {dungeonMap, newDungeon, setFloor} from '../dist/custom-dungeon.mjs';
import {marchOrder, marchTo, marchers, movableIds, setPlace, setTogether, walkBetween} from '../dist/marching.mjs';
import {readCells, restore, setTableMode, snapshot} from '../dist/table-mode.mjs';

// A hall on the left, a passage one square wide, and a hall on the right.
function party() {
  const dungeon = newDungeon(30, 12);
  for (let z = 1; z < 10; z++) for (let x = 1; x < 9; x++) setFloor(dungeon, x, z, true);
  for (let x = 9; x < 19; x++) setFloor(dungeon, x, 5, true);
  for (let z = 1; z < 10; z++) for (let x = 19; x < 28; x++) setFloor(dungeon, x, z, true);
  const map = dungeonMap(dungeon), battle = newBattle();
  battle.dm = 'solo';
  battle.wallData = structuredClone(map.wallData);
  battle.actors = ['xan', 'yu', 'zed', 'ab', 'bo'].map((id, i) =>
    makeActor({id, name: id, side: 'party', hp: 20, maxHp: 20, x: 2 + i, y: 2}));
  setTableMode(battle, true);
  return {map, battle};
}
const at = (battle, id) => battle.actors.find(actor => actor.id === id);
const spots = battle => new Set(battle.actors.map(actor => actor.x + ':' + actor.y));
const ids = list => list.map(entry => entry.actor.id);
const place = (battle, map, id) => { const entry = marchOrder(battle, map).find(item => item.actor.id === id); return [entry.col, entry.row]; };
const draw = (battle, map, places) => { for (const [id, [col, row]] of Object.entries(places)) setPlace(battle, map, id, col, row); };
const where = (battle, id) => [at(battle, id).x, at(battle, id).y];

test('three abreast until the DM draws, and drawing onto a hero swaps the two', () => {
  const {map, battle} = party();
  assert.deepEqual(['xan', 'yu', 'zed', 'ab', 'bo'].map(id => place(battle, map, id)), [[3, 0], [2, 0], [4, 0], [3, 1], [2, 1]]);
  setPlace(battle, map, 'bo', 3, 0);
  assert.deepEqual([place(battle, map, 'bo'), place(battle, map, 'xan')], [[3, 0], [2, 1]]);
  setPlace(battle, map, 'bo', 9, 0);
  assert.deepEqual(place(battle, map, 'bo'), [3, 0], 'nowhere off the grid');
});

test('someone who joins after the drawing falls in behind it', () => {
  const {map, battle} = party();
  draw(battle, map, {xan: [3, 2], yu: [1, 3], zed: [5, 3], ab: [3, 4], bo: [3, 5]});
  battle.actors.push(makeActor({id: 'new', name: 'new', side: 'party', hp: 9, maxHp: 9, x: 7, y: 7}));
  assert.deepEqual(place(battle, map, 'new'), [3, 6]);
});

test('the party takes the shape drawn, turned to the way they walked', () => {
  const {map, battle} = party();
  // A wedge: one out front, two on the flanks, two at the rear.
  draw(battle, map, {xan: [3, 0], yu: [1, 1], zed: [5, 1], ab: [2, 3], bo: [4, 3]});
  marchTo(battle, map, movableIds(battle, map), {x: 24, y: 5});
  assert.deepEqual(where(battle, 'xan'), [24, 5]);
  assert.deepEqual([where(battle, 'yu'), where(battle, 'zed')], [[23, 3], [23, 7]], 'walking east, the grid’s left is north');
  assert.deepEqual([where(battle, 'ab'), where(battle, 'bo')], [[21, 4], [21, 6]]);
  assert.ok(readCells(battle.tracker.seen, map.cols).has('14:5'), 'the passage they walked is remembered');
  marchTo(battle, map, movableIds(battle, map), {x: 24, y: 6});
  assert.deepEqual(where(battle, 'ab'), [21, 5], 'a shuffle of one square turns nobody round');
});

test('against a wall the shape slides over to where it fits', () => {
  const {map, battle} = party();
  draw(battle, map, {xan: [3, 0], yu: [2, 0], zed: [4, 0], ab: [1, 0], bo: [5, 0]});
  marchTo(battle, map, movableIds(battle, map), {x: 24, y: 9});
  const line = battle.actors.map(actor => actor.y).sort((a, b) => a - b);
  assert.deepEqual(line, [5, 6, 7, 8, 9], 'still a line abreast');
  assert.ok(battle.actors.every(actor => actor.x === 24));
});

test('in a passage they go single file, front first, and never past the spot', () => {
  const {map, battle} = party();
  draw(battle, map, {ab: [3, 4], bo: [2, 4]});
  marchTo(battle, map, movableIds(battle, map), {x: 16, y: 5});
  assert.ok(battle.actors.every(actor => actor.y === 5 && actor.x <= 16));
  assert.equal(new Set(battle.actors.map(actor => actor.x)).size, 5);
  assert.ok(Math.min(...['xan', 'yu', 'zed'].map(id => at(battle, id).x)) > Math.max(at(battle, 'ab').x, at(battle, 'bo').x));
});

test('some can be sent on alone, and a fight moves one at a time', () => {
  const {map, battle} = party();
  marchTo(battle, map, ['ab', 'bo'], {x: 23, y: 5});
  assert.equal(at(battle, 'xan').x, 2);
  assert.equal(at(battle, 'ab').x, 23, 'those sent close up to the front of their own part of the drawing');
  assert.deepEqual(marchers(battle, map, 'xan').sort(), ['xan', 'yu', 'zed'], 'the ones sent ahead are left there');
  assert.deepEqual(marchers(battle, map, 'ab').sort(), ['ab', 'bo']);
  setTogether(battle, false);
  assert.deepEqual(marchers(battle, map, 'ab'), ['ab']);
  setTogether(battle, true);
  battle.tracker.round = 1;
  assert.deepEqual(marchers(battle, map, 'ab'), ['ab']);
  assert.throws(() => marchTo(battle, map, ['ab'], {x: 0, y: 0}), /floor/);
  assert.equal(walkBetween(battle, map, {x: 2, y: 2}, {x: 23, y: 5}).at(-1).x, 23);
});

test('Undo leaves the drawing alone', () => {
  const {map, battle} = party();
  const saved = snapshot(battle);
  setPlace(battle, map, 'bo', 0, 0);
  restore(battle, saved);
  assert.deepEqual(place(battle, map, 'bo'), [0, 0]);
});
