import assert from 'node:assert/strict';
import {test} from 'node:test';

import {makeActor, newBattle} from '../dist/combat.mjs';
import {dungeonMap, newDungeon, setFloor} from '../dist/custom-dungeon.mjs';
import {beginOrder, endOrder, restore, setTableMode, snapshot, stepTurn, toggleCondition} from '../dist/table-mode.mjs';
import {canTakeBack, reachable, setDash, takeBack, takeStep, turnMoves} from '../dist/turn-move.mjs';

// Two halls with rock between them, joined by a passage along the bottom.
function fight() {
  const dungeon = newDungeon(30, 12);
  for (let z = 1; z < 10; z++) for (let x = 1; x < 9; x++) setFloor(dungeon, x, z, true);
  for (let z = 1; z < 10; z++) for (let x = 10; x < 28; x++) setFloor(dungeon, x, z, true);
  setFloor(dungeon, 9, 9, true);
  const map = dungeonMap(dungeon), battle = newBattle();
  battle.dm = 'solo';
  battle.wallData = structuredClone(map.wallData);
  const hero = (id, x, y) => makeActor({id, name: id, side: 'party', hp: 20, maxHp: 20, speed: 30, x, y});
  battle.actors = [hero('ada', 7, 2), hero('bo', 6, 2),
    makeActor({id: 'imp', name: 'imp', side: 'hostile', hp: 9, maxHp: 9, x: 7, y: 4}),
    makeActor({id: 'lurker', name: 'lurker', side: 'hostile', hp: 9, maxHp: 9, x: 5, y: 2, unrevealed: true})];
  setTableMode(battle, true);
  beginOrder(battle, [{id: 'ada', init: 20}, {id: 'bo', init: 10}]);
  return {map, battle};
}
const at = (battle, id) => { const actor = battle.actors.find(entry => entry.id === id); return [actor.x, actor.y]; };

test('only whoever is up may move, within their speed and around walls, friends and foes', () => {
  const {map, battle} = fight();
  assert.equal(turnMoves(battle, map, 'bo'), null);
  assert.equal(turnMoves(battle, map, 'ada').left, 30);
  const reach = reachable(battle, map, 'ada');
  assert.ok(reach.has('1:2') && !reach.has('0:2'), 'six squares, and no rock');
  assert.ok(!reach.has('6:2'), 'not onto a friend');
  assert.ok(!reach.has('7:4'), 'not onto a foe');
  assert.ok(!reach.has('10:2'), 'not through the wall between the halls');
  assert.ok(reach.has('5:2'), 'a creature they have not seen leaves no hole');
  assert.throws(() => takeStep(battle, map, 'ada', 5, 2), /in the way/);
  assert.throws(() => takeStep(battle, map, 'bo', 6, 3), /your turn/);
});

test('walking spends movement, can be taken back, and Dash doubles it', () => {
  const {map, battle} = fight();
  takeStep(battle, map, 'ada', 3, 2);
  assert.deepEqual(at(battle, 'ada'), [3, 2]);
  assert.equal(turnMoves(battle, map, 'ada').left, 10);
  takeStep(battle, map, 'ada', 1, 2);
  assert.equal(turnMoves(battle, map, 'ada').left, 0);
  assert.equal(reachable(battle, map, 'ada').size, 0);
  setDash(battle, map, 'ada', true);
  assert.equal(turnMoves(battle, map, 'ada').left, 30);
  takeStep(battle, map, 'ada', 1, 4);
  assert.throws(() => setDash(battle, map, 'ada', false), /further/);
  takeBack(battle, map, 'ada');
  assert.deepEqual(at(battle, 'ada'), [7, 2], 'back to where the turn began');
  assert.equal(turnMoves(battle, map, 'ada').left, 60);
  assert.ok(!canTakeBack(battle, 'ada'));
});

test('the DM’s Undo and going back a turn give no movement away, and the next round does', () => {
  const {map, battle} = fight();
  const saved = snapshot(battle);
  takeStep(battle, map, 'ada', 3, 2);
  restore(battle, saved);
  stepTurn(battle);
  stepTurn(battle, -1);
  assert.equal(turnMoves(battle, map, 'ada').left, 10);
  stepTurn(battle);
  stepTurn(battle);
  assert.equal(turnMoves(battle, map, 'ada').left, 30);
  takeStep(battle, map, 'ada', 4, 2);
  endOrder(battle);
  beginOrder(battle, [{id: 'ada', init: 20}]);
  assert.equal(turnMoves(battle, map, 'ada').left, 30, 'a new fight starts afresh');
});

test('if the DM moves them, what they walked stays walked', () => {
  const {map, battle} = fight();
  takeStep(battle, map, 'ada', 5, 1);
  Object.assign(battle.actors[0], {x: 2, y: 8});
  assert.ok(!canTakeBack(battle, 'ada'));
  takeStep(battle, map, 'ada', 3, 8);
  takeBack(battle, map, 'ada');
  assert.deepEqual(at(battle, 'ada'), [2, 8]);
  assert.equal(turnMoves(battle, map, 'ada').left, 20);
});

test('held fast, there is no moving; unseen squares are out of reach', () => {
  const {map, battle} = fight();
  toggleCondition(battle, 'ada', 'Grappled', true);
  assert.equal(turnMoves(battle, map, 'ada').left, 0);
  assert.equal(turnMoves(battle, map, 'ada').held, 'Grappled');
  toggleCondition(battle, 'ada', 'Grappled', false);
  battle.tracker.fog = 'manual';
  assert.equal(reachable(battle, map, 'ada').size, 0, 'nothing uncovered');
});
