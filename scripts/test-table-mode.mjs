import assert from 'node:assert/strict';
import {test} from 'node:test';

import {makeActor, newBattle} from '../dist/combat.mjs';
import {doorwayAt, dungeonMap, newDungeon, setFloor} from '../dist/custom-dungeon.mjs';
import {fromFile, toFile} from '../dist/dungeon-edit.mjs';
import {beginOrder, cellsSeen, changeHp, conditionsOf, currentEntry, deathSave, healthWord, joinOrder, leaveOrder,
  nextEntry, notesFor, paperHero, playerSight, readCells, rememberParty, removeNote, restore, reveal, saveNote,
  setInitiative, setTableMode, shiftOrder, snapshot, stepTurn, tableOn, toggleCondition, writeCells} from '../dist/table-mode.mjs';

const actor = (id, extra) => makeActor({id, name: id, hp: 20, maxHp: 20, x: 2, y: 2, ...extra});

function fight() {
  const battle = newBattle();
  battle.dm = 'solo';
  battle.actors = [actor('ann', {side: 'party', dex: 14}), actor('bea', {side: 'party', dex: 10}), actor('ghoul', {side: 'hostile', dex: 15})];
  setTableMode(battle, true);
  beginOrder(battle, [{id: 'bea', init: 8}, {id: 'ghoul', init: 15}, {id: 'ann', init: 15}]);
  return battle;
}
const order = battle => battle.tracker.list.map(item => item.id);

test('the order runs highest first, ties going to Dexterity', () => {
  const battle = fight();
  assert.equal(tableOn(battle), true);
  assert.deepEqual(order(battle), ['ghoul', 'ann', 'bea']);
  assert.equal(currentEntry(battle).id, 'ghoul');
  assert.equal(nextEntry(battle).id, 'ann');
  assert.equal(battle.round, 0, 'the game’s own combat never starts');
  assert.throws(() => beginOrder(battle, []), /at least one/);
});

test('next and back walk the rounds and pass over slain monsters', () => {
  const battle = fight();
  stepTurn(battle); stepTurn(battle); stepTurn(battle);
  assert.deepEqual([battle.tracker.round, currentEntry(battle).id], [2, 'ghoul']);
  stepTurn(battle, -1);
  assert.deepEqual([battle.tracker.round, currentEntry(battle).id], [1, 'bea']);
  changeHp(battle, 'ghoul', 'damage', 99);
  stepTurn(battle);
  assert.deepEqual([battle.tracker.round, currentEntry(battle).id], [2, 'ann'], 'the dead are skipped');
  stepTurn(battle, -1); stepTurn(battle, -1); stepTurn(battle, -1); stepTurn(battle, -1);
  assert.equal(battle.tracker.round, 1, 'there is nothing before the first turn');
});

test('latecomers, leavers and changed numbers leave the turn where it was', () => {
  const battle = fight();
  stepTurn(battle);
  battle.actors.push(actor('cat', {side: 'party'}));
  joinOrder(battle, 'cat', 19);
  assert.deepEqual(order(battle), ['cat', 'ghoul', 'ann', 'bea']);
  assert.equal(currentEntry(battle).id, 'ann');
  setInitiative(battle, 'bea', 25);
  assert.equal(currentEntry(battle).id, 'ann');
  shiftOrder(battle, 'bea', 1);
  assert.equal(currentEntry(battle).id, 'ann');
  leaveOrder(battle, 'cat');
  assert.equal(currentEntry(battle).id, 'ann');
});

test('damage takes temporary hit points first, and knows heroes from monsters', () => {
  const battle = fight(), [ann, , ghoul] = battle.actors;
  changeHp(battle, 'ann', 'temp', 5);
  changeHp(battle, 'ann', 'damage', 8);
  assert.deepEqual([ann.hp, ann.tempHp], [17, 0]);
  assert.equal(healthWord(ann), 'Hurt');
  changeHp(battle, 'ann', 'damage', 40);
  assert.deepEqual([ann.hp, ann.dead, ann.prone], [0, false, true]);
  deathSave(battle, 'ann', 'failure', 3);
  assert.equal(ann.dead, true);
  changeHp(battle, 'ann', 'heal', 4);
  assert.deepEqual([ann.hp, ann.dead, ann.prone], [4, false, false]);
  changeHp(battle, 'ghoul', 'damage', 10);
  assert.equal(healthWord(ghoul), 'Bloodied');
  changeHp(battle, 'ghoul', 'damage', 10);
  assert.equal(ghoul.dead, true);
  assert.throws(() => changeHp(battle, 'ghoul', 'damage', NaN), /Enter a number/);
});

test('a hurt concentrator owes a save, and dropping ends concentration', () => {
  const battle = fight();
  toggleCondition(battle, 'bea', 'Concentrating', true);
  assert.equal(changeHp(battle, 'bea', 'damage', 6), 10);
  assert.equal(changeHp(battle, 'bea', 'damage', 0), null);
  changeHp(battle, 'bea', 'damage', 50);
  assert.deepEqual(conditionsOf(battle, 'bea'), []);
});

test('undo puts the numbers and the turn back, but not what has been uncovered', () => {
  const battle = fight(), before = snapshot(battle);
  stepTurn(battle);
  changeHp(battle, 'ghoul', 'damage', 99);
  battle.tracker.seen = 'AQ==';
  restore(battle, before);
  assert.equal(currentEntry(battle).id, 'ghoul');
  assert.deepEqual([battle.actors[2].hp, battle.actors[2].dead], [20, false]);
  assert.equal(battle.tracker.seen, 'AQ==');
});

test('a paper character needs only a name', () => {
  const hero = paperHero({name: ' Mo ', hp: 31, ac: 15, initiative: 3});
  assert.deepEqual([hero.name, hero.side, hero.hp, hero.ac, hero.initiative], ['Mo', 'party', 31, 15, 3]);
  assert.throws(() => paperHero({name: '  '}), /name/);
});

/** Two rooms with a shut door between, and a note in the far one. */
function rooms() {
  const dungeon = newDungeon(20, 10);
  for (let z = 1; z < 7; z++) for (let x = 1; x < 7; x++) setFloor(dungeon, x, z, true);
  for (let x = 7; x < 11; x++) for (const z of [3, 4]) setFloor(dungeon, x, z, true);
  for (let z = 1; z < 7; z++) for (let x = 11; x < 17; x++) setFloor(dungeon, x, z, true);
  dungeon.doors.push(doorwayAt(dungeon, 9, 3));
  dungeon.notes = [{x: 13, z: 3, title: '7. Vault', text: 'DC 15 trap.'}];
  const map = dungeonMap(dungeon), battle = newBattle();
  battle.dm = 'solo';
  battle.wallData = structuredClone(map.wallData);
  battle.actors = [actor('ann', {side: 'party', x: 3, y: 3})];
  setTableMode(battle, true);
  return {dungeon, map, battle};
}

test('the players’ screen sees to the shut door, remembers, and shows what the DM uncovers', () => {
  const {map, battle} = rooms();
  let sight = playerSight(battle, map);
  assert.ok(sight.visible.has('3:3') && sight.visible.has('6:3'));
  assert.ok(!sight.visible.has('13:3'), 'not through the door');
  rememberParty(battle, map);
  battle.actors[0].x = null;
  sight = playerSight(battle, map);
  assert.equal(sight.visible.size, 0);
  assert.ok(sight.remembered.has('3:3'));
  reveal(battle, map, {x: 13, y: 3}, true);
  assert.ok(playerSight(battle, map).visible.has('15:5'));
  reveal(battle, map, {x: 13, y: 3}, false);
  assert.ok(!playerSight(battle, map).visible.has('15:5'));
  battle.tracker.fog = 'all';
  assert.equal(playerSight(battle, map), null);
  assert.ok(cellsSeen(battle, map, {x: 3, y: 3}).size > 20);
});

test('squares survive being written to the room', () => {
  const cells = new Set(['0:0', '19:9', '7:3']);
  assert.deepEqual(readCells(writeCells(cells, 20, 10), 20), cells);
});

test('the DM’s notes come with the map file and can be changed in play', () => {
  const {dungeon, map, battle} = rooms();
  assert.deepEqual(fromFile(toFile(dungeon)).notes, dungeon.notes);
  const [note] = notesFor(battle, map);
  assert.deepEqual([note.x, note.y, note.title], [13, 3, '7. Vault']);
  saveNote(battle, map, {...note, text: 'Sprung.'});
  saveNote(battle, map, {x: 3, y: 3, title: '', text: 'Camp'});
  assert.deepEqual(notesFor(battle, map).map(item => [item.title, item.text]), [['7. Vault', 'Sprung.'], ['Note', 'Camp']]);
  removeNote(battle, map, note.id);
  assert.equal(notesFor(battle, map).length, 1);
});
