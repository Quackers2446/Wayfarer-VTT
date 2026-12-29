import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

import {currentActor, dropFromInitiative, endTurn, listedInOrder, makeActor, newBattle, startInitiative} from '../dist/combat.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {monsterStats} from '../dist/delve.mjs';
import {dmChangeHp, dmTakesTurn, isDm, setRevealed, unrevealed} from '../dist/dm.mjs';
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

test('the DM can change a monster’s hit points by hand', async () => {
  const {map, battle, foe} = await fight('Goblin');
  const max = foe.maxHp, change = (kind, amount) => dmChangeHp(battle, foe, kind, amount, {map});
  change('damage', 2);
  assert.equal(foe.hp, max - 2);
  change('heal', 500);
  assert.equal(foe.hp, max);
  change('set', max + 20);
  assert.deepEqual([foe.hp, foe.maxHp], [max + 20, max + 20]);
  change('max', 50);
  assert.deepEqual([foe.hp, foe.maxHp], [50, 50]);
  change('set', 0);
  assert.ok(foe.dead);
  assert.equal(foe.hp, 0);
  assert.throws(() => change('damage', 1), /already defeated/);
  change('heal', 7);
  assert.ok(!foe.dead && !foe.prone);
  assert.equal(foe.hp, 7);
  assert.ok(battle.order.includes(foe.id));
  assert.throws(() => change('set', NaN), /Enter a number/);
  assert.throws(() => change('damage', 0), /Enter a number/);
});

test('changing a hidden monster’s hit points says nothing to the table', async () => {
  const {map, battle, foe} = await fight('Goblin');
  setRevealed(battle, foe, false);
  const lines = battle.log.length;
  dmChangeHp(battle, foe, 'damage', 3, {map});
  dmChangeHp(battle, foe, 'set', 0, {map});
  dmChangeHp(battle, foe, 'heal', 4, {map});
  assert.equal(foe.hp, 4);
  assert.deepEqual(battle.log.slice(lines), []);
});

test('removing a creature from a fight costs nobody else their turn', async () => {
  const line = async () => {
    const {battle, foe} = await fight('Goblin');
    for (const id of ['second', 'third']) battle.actors.push(await monster('Goblin', {id, x: id === 'second' ? 14 : 15, y: 5}));
    battle.order = ['foe', 'second', 'hero', 'third'];
    battle.turn = 2;
    battle.round = 1;
    return {battle, foe, actor: id => battle.actors.find(entry => entry.id === id)};
  };

  // One that has already had its turn: the same creature is still up.
  let run = await line();
  dropFromInitiative(run.battle, run.actor('second'), () => .5);
  assert.deepEqual(run.battle.order, ['foe', 'hero', 'third']);
  assert.equal(currentActor(run.battle).id, 'hero');

  // One still to come: nothing moves.
  run = await line();
  dropFromInitiative(run.battle, run.actor('third'), () => .5);
  assert.equal(currentActor(run.battle).id, 'hero');

  // The one whose turn it is: the next in line gets it, in the same round.
  run = await line();
  run.battle.turn = 1;
  dropFromInitiative(run.battle, run.actor('second'), () => .5);
  assert.deepEqual(run.battle.order, ['foe', 'hero', 'third']);
  assert.equal(currentActor(run.battle).id, 'hero');
  assert.equal(run.battle.round, 1);

  // The last in the order: round to the top.
  run = await line();
  run.battle.turn = 3;
  dropFromInitiative(run.battle, run.actor('third'), () => .5);
  assert.equal(currentActor(run.battle).id, 'foe');
  assert.equal(run.battle.round, 2);
});

test('a slain foe is no longer listed in the order but keeps its place in the fight', async () => {
  const {map, battle, foe} = await fight('Goblin');
  const order = [...battle.order];
  dmChangeHp(battle, foe, 'damage', 500, {map});
  assert.equal(foe.dead, true);
  assert.equal(listedInOrder(foe), false);
  assert.deepEqual(battle.order, order);
  assert.equal(listedInOrder(hero({dead: true, hp: 0})), true, 'the party’s fallen are still shown');
});
