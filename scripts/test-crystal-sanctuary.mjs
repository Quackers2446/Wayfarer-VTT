import assert from 'node:assert/strict';
import {test} from 'node:test';

import {makeActor, newBattle, previewMovement} from '../dist/combat.mjs';
import {crystalSanctuary} from '../dist/crystal-sanctuary.mjs';
import {dungeonFloor, dungeonMap, setFloor} from '../dist/custom-dungeon.mjs';
import {ceilingAt, lowerGroundAt} from '../dist/elevation.mjs';

const drawn = () => {
  const dungeon = crystalSanctuary(), map = dungeonMap(dungeon);
  const battle = newBattle();
  battle.wallData = structuredClone(map.wallData);
  return {dungeon, map, battle};
};

test('the plaza, gallery and every cave can be walked to from the gate', () => {
  const {dungeon, map, battle} = drawn(), {grid} = map.pixel;
  const open = (x, z) => grid[z]?.[x] === '.' || grid[z]?.[x] === 'c';
  const ground = (x, z) => lowerGroundAt(battle, x, z);
  const seen = new Set([dungeon.start.join()]), queue = [dungeon.start];
  for (const [x, z] of queue) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const next = [x + dx, z + dz];
    if (!open(...next) || seen.has(next.join()) || Math.abs(ground(...next) - ground(x, z)) > 5) continue;
    seen.add(next.join()); queue.push(next);
  }
  const all = [];
  for (let z = 0; z < map.rows; z++) for (let x = 0; x < map.cols; x++) if (open(x, z)) all.push(x + ',' + z);
  assert.deepEqual(all.filter(id => !seen.has(id)), []);
  assert.deepEqual([...new Set([...seen].map(id => ground(...id.split(',').map(Number))))].sort((a, b) => a - b), [0, 2.5, 7.5, 10]);
  for (const cave of map.pixel.caves) assert.ok([...seen].some(id => {
    const [x, z] = id.split(',').map(Number);
    return Math.hypot(x - cave.x, z - cave.z) < 2;
  }), cave.name);
});

test('a hero walks from the gate to the plaza', () => {
  const {dungeon, map, battle} = drawn(), [x, y] = dungeon.start;
  const hero = makeActor({id: 'hero', name: 'Hero', side: 'party', level: 5, hp: 40, maxHp: 40, speed: 30, x, y});
  battle.actors = [hero];
  const move = previewMovement(battle, hero, 40, 50, map);
  assert.ok(move && !move.error, JSON.stringify(move));
  assert.equal(lowerGroundAt(battle, 40, 50), 0);
});

test('the spire stands in a round shaft, and the plan stays inside what a shared room accepts', () => {
  const {dungeon, map} = drawn(), floor = map.pixel;
  assert.deepEqual(floor.cavern, {x: 40, z: 40, r: 19, height: 12});
  assert.deepEqual(floor.heart, {x: 40, z: 40, r: 4.2});
  assert.equal(floor.grid[40][40], 'p');
  assert.ok(map.wallData.walls.length <= 2000);
  assert.equal(ceilingAt(newBattle(), map, 40, 50), 120);
  for (const kind of ['nest', 'wyrm', 'elder', 'obelisk', 'shards']) assert.ok(dungeon.props.some(prop => prop.kind === kind), kind);
});

test('painting rock over raised ground takes the height with it', () => {
  const {dungeon} = drawn(), [x, z] = dungeon.start;
  assert.equal(setFloor(dungeon, x, z, false), true);
  assert.ok(!dungeonFloor(dungeon).platforms.some(platform => platform.cells.some(cell => cell.x === x && cell.z === z)));
});
