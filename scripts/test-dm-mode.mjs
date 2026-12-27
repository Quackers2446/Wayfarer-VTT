import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

import {currentActor, endTurn, makeActor, newBattle, startInitiative} from '../dist/combat.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {monsterStats} from '../dist/delve.mjs';
import {dmTakesTurn, isDm, setRevealed, unrevealed} from '../dist/dm.mjs';
import {dmAbilities, useDmAbility} from '../dist/dm-turn.mjs';
import {enemyTurnPending, runEnemyTurns} from '../dist/enemy-turn.mjs';
import {doorwayAt, dungeonFloor, dungeonMap, newDungeon, setFloor} from '../dist/custom-dungeon.mjs';

globalThis.fetch = async url => new Response(await readFile(new URL(url)));

const carve = (dungeon, x, z, w, d) => {
  for (let dz = 0; dz < d; dz++) for (let dx = 0; dx < w; dx++) setFloor(dungeon, x + dx, z + dz, true);
};

/** Two rooms joined by a two-wide passage with a door in it. */
function twoRooms() {
  const dungeon = newDungeon(20, 10);
  carve(dungeon, 1, 1, 6, 6);
  carve(dungeon, 7, 3, 4, 2);
  carve(dungeon, 11, 1, 6, 6);
  dungeon.doors.push(doorwayAt(dungeon, 9, 3));
  return dungeon;
}

async function monster(name, extra) {
  const data = (await monsterStats())[name.toLowerCase() + '|mm'];
  return Object.assign(await creatureActor({name, source: 'MM', side: 'hostile', data}), extra);
}

const hero = extra => makeActor({id: 'hero', name: 'Hero', side: 'party', level: 5, hp: 200, maxHp: 200, speed: 30, ...extra});

/** A fight in the second room, wound on to the monster's turn. */
async function fight(name, {dm = 'solo'} = {}) {
  const map = dungeonMap(twoRooms()), battle = newBattle();
  if (dm) battle.dm = dm;
  const foe = await monster(name, {id: 'foe', x: 14, y: 3});
  battle.actors = [hero({x: 12, y: 3}), foe];
  startInitiative(battle, () => .5, null, map);
  for (let turns = 0; currentActor(battle) !== foe && turns < 4; turns++) endTurn(battle, () => .5, currentActor(battle));
  assert.equal(currentActor(battle), foe);
  return {map, battle, foe};
}

test('a painted door shuts its passage and no uncovered area reaches past it', () => {
  const floor = dungeonFloor(twoRooms());
  assert.deepEqual(floor.doors.map(({x1, y1, x2, y2, side}) => [x1, y1, x2, y2, side]), [[9, 3, 9, 5, 'east']]);
  for (const row of [3, 4]) assert.notEqual(floor.area[row][8], floor.area[row][9]);
  const near = new Set(), far = new Set();
  floor.area.forEach(line => line.forEach((area, x) => { if (area >= 0) (x < 9 ? near : far).add(area); }));
  assert.equal([...near].filter(area => far.has(area)).length, 0);
});

test('the board gets walls and a closed door from a drawing', () => {
  const map = dungeonMap(twoRooms());
  assert.equal(map.module, 'custom');
  assert.equal(map.wallData.doors[0].state, 'closed');
  assert.ok(map.wallData.walls.some(wall => wall.x1 === 1 && wall.x2 === 1));
});

test('only the DM’s seat is the DM on a shared board', () => {
  assert.equal(isDm({dm: 'ann'}, 'ann', true), true);
  assert.equal(isDm({dm: 'ann'}, 'bea', true), false);
  assert.equal(isDm({dm: 'solo'}, 'anyone', false), true);
  assert.equal(isDm({}, 'ann', false), false);
});

test('the game waits for the DM on a monster’s turn, and plays it without one', async () => {
  const run = await fight('Goblin');
  assert.equal(dmTakesTurn(run.battle, run.foe), true);
  assert.equal(enemyTurnPending(run.battle), true, 'recharge dice are still owed');
  runEnemyTurns(run.battle, run.map, () => .5);
  assert.equal(currentActor(run.battle), run.foe, 'the turn is still the DM’s to play');
  assert.equal(enemyTurnPending(run.battle), false);

  const unmanned = await fight('Goblin', {dm: null});
  runEnemyTurns(unmanned.battle, unmanned.map, () => .5);
  assert.notEqual(currentActor(unmanned.battle), unmanned.foe);
});

test('the DM can have a turn played for them', async () => {
  const {map, battle, foe} = await fight('Goblin');
  const before = battle.log.length;
  assert.ok(dmAbilities(battle, map, foe).some(entry => entry.id === 'auto'));
  useDmAbility(battle, map, foe, 'auto', 'hero', () => .5);
  assert.ok(battle.log.length > before);
});

test('a breath weapon is there for the DM to use, once', async () => {
  const {map, battle, foe} = await fight('Young Red Dragon');
  const breath = dmAbilities(battle, map, foe).find(entry => entry.id.startsWith('recharge:'));
  assert.ok(breath, 'the dragon’s breath is offered');
  const hp = battle.actors[0].hp;
  useDmAbility(battle, map, foe, breath.id, 'hero', () => .5);
  assert.ok(battle.actors[0].hp < hp);
  assert.ok(!dmAbilities(battle, map, foe).some(entry => entry.id === breath.id));
});

test('a hidden creature stays out of the fight until it is revealed', async () => {
  const map = dungeonMap(twoRooms()), battle = newBattle();
  battle.dm = 'solo';
  const lurker = await monster('Goblin', {id: 'lurker', x: 15, y: 5, unrevealed: true});
  battle.actors = [hero({x: 12, y: 3}), await monster('Goblin', {id: 'foe', x: 14, y: 3}), lurker];
  assert.equal(unrevealed(lurker), true);
  startInitiative(battle, () => .5, null, map);
  assert.ok(!battle.order.includes('lurker'));
  setRevealed(battle, lurker, true);
  assert.equal(unrevealed(lurker), false);
});
