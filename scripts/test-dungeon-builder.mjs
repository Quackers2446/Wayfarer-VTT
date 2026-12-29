import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_SIDE, dungeonMap, newDungeon, setFloor} from '../dist/custom-dungeon.mjs';
import {STAMPS, applyStamp, autoTorches, brushCells, carve, clearSquare, doorPlan, floorCount, fromFile, hangDoor,
  lineCells, monsterProblem, moveThing, passageCells, placeMonster, placeProp, placeTorch, rectCells, resizeDungeon,
  roundCells, stampCells, thingAt, toFile, unreachable, placeChest, placeStairs, placeTrap, raise, raisedAt,
  stairPlan} from '../dist/dungeon-edit.mjs';
import {adventurePropsFor} from '../dist/adventure-projection.mjs';
import {chestMarkers} from '../dist/delve-loot.mjs';
import {floorBandGroundAt} from '../dist/map-walls.mjs';

const room = (x0 = 2, z0 = 2, x1 = 8, z1 = 8, dungeon = newDungeon(24, 18)) => {
  carve(dungeon, rectCells([x0, z0], [x1, z1]), true);
  return dungeon;
};
const goblin = (x, z) => ({name: 'Goblin', size: 'S', x, z, side: 'hostile', hidden: false});

test('strokes cover what they are drawn across', () => {
  assert.equal(brushCells(5, 5, 3).length, 9);
  assert.deepEqual(lineCells([0, 0], [3, 3]), [[0, 0], [1, 1], [2, 2], [3, 3]]);
  assert.equal(rectCells([4, 4], [2, 3]).length, 6);
  assert.ok(roundCells([0, 0], [8, 8]).length < 81);
  const passage = passageCells([2, 2], [8, 6], 2);
  for (const cell of [[2, 2], [8, 6], [9, 7], [8, 2]]) assert.ok(passage.some(([x, z]) => x === cell[0] && z === cell[1]), 'passage misses ' + cell);
});

test('a door goes through a thin wall between two rooms, opening the way', () => {
  const dungeon = room(2, 2, 6, 8);
  room(8, 2, 12, 8, dungeon);
  assert.ok(unreachable(dungeon).length, 'the second room starts cut off');
  const before = floorCount(dungeon);
  assert.equal(hangDoor(dungeon, 7, 5), true);
  assert.equal(floorCount(dungeon), before + 2);
  assert.equal(dungeon.doors.length, 1);
  assert.deepEqual(unreachable(dungeon), []);
  assert.equal(doorPlan(dungeon, 7, 5), null, 'not a second door in the same place');
  assert.equal(doorPlan(dungeon, 4, 4), null, 'not in the middle of a room');
});

test('torches go on walls, turn at a corner, and can be hung all round', () => {
  const dungeon = room();
  assert.equal(placeTorch(dungeon, 5, 5), false);
  assert.equal(placeTorch(dungeon, 2, 2), true);
  const first = {...dungeon.torches[0]};
  assert.equal(placeTorch(dungeon, 2, 2), true);
  assert.notDeepEqual(dungeon.torches[0], first);
  assert.equal(dungeon.torches.length, 1);
  assert.ok(autoTorches(dungeon) > 0);
  assert.equal(autoTorches(dungeon), 0);
});

test('creatures need clear floor, and go when their square is filled in', () => {
  const dungeon = room();
  assert.equal(placeMonster(dungeon, goblin(3, 3)), '');
  assert.match(placeMonster(dungeon, goblin(3, 3)), /creature/);
  placeProp(dungeon, 'pillar', 4, 4);
  assert.match(monsterProblem(dungeon, goblin(4, 4)), /solid/);
  assert.match(monsterProblem(dungeon, {...goblin(8, 8), size: 'L'}), /2 × 2/);
  assert.equal(moveThing(dungeon, thingAt(dungeon, 3, 3), 5, 5), '');
  assert.deepEqual([dungeon.monsters[0].x, dungeon.monsters[0].z], [5, 5]);
  setFloor(dungeon, 5, 5, false);
  assert.equal(dungeon.monsters.length, 0);
  assert.equal(clearSquare(dungeon, 4, 4), true);
  assert.equal(dungeon.props.length, 0);
});

test('every ready-made room builds, whichever way it is turned', () => {
  for (const stamp of STAMPS) for (let turn = 0; turn < 4; turn++) {
    const dungeon = newDungeon(40, 40);
    assert.equal(applyStamp(dungeon, stamp, 20, 20, turn), true, stamp.id);
    const torches = stampCells(stamp, 20, 20, turn).filter(cell => cell.letter === 'i').length;
    assert.equal(dungeon.torches.length, torches, stamp.id + ' turned ' + turn + ' lost a torch');
    assert.deepEqual(unreachable(dungeon), [], stamp.id + ' turned ' + turn + ' has floor that cannot be reached');
    assert.ok(dungeonMap(dungeon).pixel.grid.length);
  }
  assert.equal(applyStamp(newDungeon(20, 20), STAMPS[0], 1, 1), false);
});

test('resizing keeps what is inside and stays within the limits', () => {
  const dungeon = room();
  placeMonster(dungeon, goblin(8, 8));
  assert.equal(resizeDungeon(dungeon, 500, 1), true);
  assert.deepEqual([dungeon.cols, dungeon.rows], [MAX_SIDE, 10]);
  assert.equal(dungeon.grid.length, 10);
  assert.equal(dungeon.monsters.length, 1);
  resizeDungeon(dungeon, 12, 10);
  assert.equal(floorCount(dungeon), 49);
});

test('an exported dungeon comes back the same, and junk is refused', () => {
  const dungeon = room();
  dungeon.name = 'Cellar';
  placeMonster(dungeon, goblin(3, 3));
  placeProp(dungeon, 'barrel', 4, 4);
  placeTorch(dungeon, 2, 2);
  dungeon.start = [5, 5];
  const back = fromFile(toFile(dungeon));
  assert.notEqual(back.id, dungeon.id);
  for (const key of ['name', 'style', 'cols', 'rows', 'grid', 'props', 'torches', 'doors', 'monsters', 'start'])
    assert.deepEqual(back[key], dungeon[key], key);
  for (const junk of ['', 'null', '{}', '{"wayfarer":"dungeon","dungeon":{"grid":["<script>"],"cols":8,"rows":1}}',
    '{"wayfarer":"dungeon","dungeon":{"grid":[],"cols":1000000,"rows":0}}']) assert.throws(() => fromFile(junk), /not a Wayfarer dungeon/);
  const sneaky = JSON.parse(toFile(dungeon));
  sneaky.dungeon.props.push({kind: '<img>', x: 3, z: 3}, {kind: 'barrel', x: 0, z: 0});
  sneaky.dungeon.monsters.push({name: 'Ghost', x: 0, z: 0});
  const clean = fromFile(JSON.stringify(sneaky));
  assert.equal(clean.props.length, 1);
  assert.equal(clean.monsters.length, 1);
});

test('chests and traps sit one to a square, and go when the floor does', () => {
  const dungeon = room();
  assert.equal(placeChest(dungeon, {x: 3, z: 3, grade: 'iron'}), true);
  assert.equal(placeChest(dungeon, {x: 3, z: 3, grade: 'iron'}), false, 'the same chest again is no change');
  assert.equal(placeTrap(dungeon, {x: 3, z: 3, kind: 'flame', dc: 13}), true);
  assert.deepEqual([dungeon.chests.length, dungeon.traps.length], [0, 1], 'a trap takes the chest’s place');
  placeChest(dungeon, {x: 3, z: 3, grade: 'gilded', mimic: true});
  assert.match(monsterProblem(dungeon, goblin(3, 3)), /chest/);
  assert.equal(moveThing(dungeon, thingAt(dungeon, 3, 3), 4, 4), '');
  assert.deepEqual(dungeon.chests, [{x: 4, z: 4, grade: 'gilded', mimic: true}]);
  dungeon.start = [5, 5];
  assert.equal(placeTrap(dungeon, {x: 5, z: 5, kind: 'spikes', dc: 10}), false, 'never under the party as they arrive');
  setFloor(dungeon, 4, 4, false);
  assert.equal(dungeon.chests.length, 0);
});

test('ten-foot ground needs stairs, which stand two squares long', () => {
  const dungeon = room(2, 2, 12, 8);
  dungeon.start = [2, 5];
  assert.equal(raise(dungeon, rectCells([9, 2], [12, 8]), 10), true);
  assert.equal(unreachable(dungeon).length, 28, 'the ledge is cut off');
  assert.equal(stairPlan(dungeon, 4, 4), null, 'nothing raised beside it');
  assert.equal(placeStairs(dungeon, 8, 5), true);
  assert.deepEqual([raisedAt(dungeon, 7, 5), raisedAt(dungeon, 8, 5)],
    [{x: 7, z: 5, ft: 2.5, way: 'e', kind: 'stairs'}, {x: 8, z: 5, ft: 7.5, way: 'e', kind: 'stairs'}]);
  assert.equal(placeStairs(dungeon, 8, 5), false, 'already there');
  assert.deepEqual(unreachable(dungeon), []);
  // The table reads the same heights.
  const {wallData} = dungeonMap(dungeon);
  assert.deepEqual([floorBandGroundAt(wallData, 7, 5), floorBandGroundAt(wallData, 8, 5), floorBandGroundAt(wallData, 10, 5)], [2.5, 7.5, 10]);
  // Erasing takes what stands on a square first, and the ground only from a bare one.
  placeProp(dungeon, 'barrel', 10, 5);
  clearSquare(dungeon, 10, 5);
  assert.equal(raisedAt(dungeon, 10, 5).ft, 10);
  clearSquare(dungeon, 10, 5);
  assert.equal(raisedAt(dungeon, 10, 5), null);
  assert.equal(raise(dungeon, rectCells([2, 2], [12, 8]), 0), true);
  assert.equal(dungeon.platforms.length, 0);
});

test('a painted dungeon hands the game its chests and traps', () => {
  const dungeon = room();
  dungeon.level = 5;
  placeChest(dungeon, {x: 3, z: 3, grade: 'wooden', mimic: true});
  placeTrap(dungeon, {x: 6, z: 6, kind: 'spikes', dc: 16});
  const map = dungeonMap(dungeon);
  const [chest] = chestMarkers(map.pixel);
  assert.deepEqual([chest.x, chest.y, chest.sealed, chest.name, map.pixel.chests[0].mimic], [3, 3, true, 'Wooden chest', true]);
  const [trap] = adventurePropsFor(map, map.wallData);
  assert.equal(trap.disarmDC, 16);
  assert.deepEqual(trap.effects[0].damage, [{formula: '2d6', type: 'piercing'}]);
  const back = fromFile(toFile(dungeon));
  for (const key of ['level', 'chests', 'traps']) assert.deepEqual(back[key], dungeon[key], key);
});
