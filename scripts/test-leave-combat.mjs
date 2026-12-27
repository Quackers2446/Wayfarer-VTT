import assert from 'node:assert/strict';
import {makeActor, newBattle, startInitiative, endTurn, canTakeTurn, currentActor, joinNearbyCombat, sharedTurnGroup, addCondition} from '../dist/combat.mjs';
import {leaveCombat, leaveRefusal} from '../dist/leave-combat.mjs';

const map = {cols: 60, rows: 12, width: 4200, height: 840, size: 70, offsetX: 0, offsetY: 0, regions: []};
const half = () => .5;
const hero = (name, x, initiative) => makeActor({name, side: 'party', resolveDeath: true, hp: 20, maxHp: 20, x, y: 2,
  initiative, dex: 12, attacks: [{name: 'Sword', damage: '1d8+3', bonus: 5, reach: 5}]});
const goblin = (x, initiative, extra = {}) => makeActor({name: 'Goblin', side: 'hostile', hp: 7, maxHp: 7, x, y: 2,
  initiative, dex: 12, attacks: [{name: 'Scimitar', damage: '1d6+2', bonus: 4, reach: 5}], ...extra});
function fight(...actors) {
  const battle = {...newBattle(), actors};
  startInitiative(battle, half, null, map);
  return battle;
}
const names = battle => battle.order.map(id => battle.actors.find(actor => actor.id === id).name);

// Too close to leave; far enough and alone, the fight is over.
{
  const a = hero('Ann', 2, 30), foe = goblin(1, 1);
  const battle = fight(a, foe);
  assert.match(leaveRefusal(battle, map, a), /Goblin is 5 ft/);
  assert.throws(() => leaveCombat(battle, map, a, half), /60 ft/);
  assert.equal(battle.round, 1);
  a.x = 30;
  assert.equal(leaveRefusal(battle, map, a), null);
  assert.equal(leaveCombat(battle, map, a, half), 'ended');
  assert.equal(battle.round, 0);
  assert.deepEqual(battle.order, []);
}

// A keen-eyed foe past 60 ft still has you; a grip holds at any distance.
{
  const a = hero('Ann', 15, 30), foe = goblin(1, 1, {sight: 120});
  const battle = fight(a, foe);
  assert.match(leaveRefusal(battle, map, a), /can still spot Ann/);
  a.x = 40;
  assert.equal(leaveRefusal(battle, map, a), null);
  addCondition(battle, a, 'Grappled', 86400, {source: foe.id, grappler: foe.id});
  assert.match(leaveRefusal(battle, map, a), /still has hold of Ann/);
}

// Someone at 0 HP cannot walk away.
{
  const a = hero('Ann', 30, 30), b = hero('Ben', 2, 20);
  const battle = fight(a, b, goblin(1, 1));
  a.hp = 0;
  assert.match(leaveRefusal(battle, map, a), /no state/);
}

// The lead of a shared turn leaves; the teammate keeps the turn.
{
  const a = hero('Ann', 30, 30), b = hero('Ben', 2, 20), foe = goblin(1, 1);
  const battle = fight(a, b, foe);
  assert.equal(currentActor(battle), a);
  assert.equal(leaveCombat(battle, map, a, half), 'left');
  assert.deepEqual(names(battle), ['Ben', 'Goblin']);
  assert.equal(currentActor(battle), b);
  assert.equal(canTakeTurn(battle, b), true);
  assert.equal(canTakeTurn(battle, a), false);
}

// The teammate sits after a monster: they take over the slot instead of losing the turn.
{
  const a = hero('Ann', 30, 30), b = hero('Ben', 2, 1), foe = goblin(1, 15);
  const battle = fight(a, b, foe);
  assert.deepEqual(names(battle), ['Ann', 'Goblin', 'Ben']);
  battle.spent = 10;
  assert.equal(leaveCombat(battle, map, a, half), 'left');
  assert.deepEqual(names(battle), ['Ben', 'Goblin']);
  assert.equal(currentActor(battle), b);
  assert.equal(battle.spent, 0, 'Ben has their own movement, not the leaver’s');
  assert.equal(canTakeTurn(battle, b), true);
  endTurn(battle, half, b);
  assert.equal(currentActor(battle), foe);
}

// The last one still to act leaves: play moves on to the monster.
{
  const a = hero('Ann', 2, 30), b = hero('Ben', 30, 20), foe = goblin(1, 1);
  const battle = fight(a, b, foe);
  endTurn(battle, half, a);
  assert.equal(leaveCombat(battle, map, b, half), 'left');
  assert.equal(currentActor(battle), foe);
  assert.deepEqual(names(battle), ['Ann', 'Goblin']);
}

// Leaving and coming straight back is no way to act twice or to reroll initiative.
{
  const a = hero('Ann', 2, 30), b = hero('Ben', 30, 20), foe = goblin(1, 1);
  const battle = fight(a, b, foe);
  const roll = b.initiativeRoll;
  assert.equal(leaveCombat(battle, map, b, half), 'left');
  assert.equal(currentActor(battle), a);
  assert.deepEqual(sharedTurnGroup(battle), [a]);
  b.x = 3;
  assert.equal(joinNearbyCombat(battle, map, b, () => .99), true);
  assert.equal(b.initiativeRoll, roll);
  assert.equal(b.leftFight, undefined);
  assert.equal(canTakeTurn(battle, b), false);
  assert.equal(canTakeTurn(battle, a), true);
  endTurn(battle, half, a);
  assert.equal(currentActor(battle), foe);
  endTurn(battle, half, foe);
  assert.equal(battle.round, 2);
  assert.equal(canTakeTurn(battle, b), true);
}

// Leaving on a monster's turn leaves that turn alone.
{
  const a = hero('Ann', 30, 30), b = hero('Ben', 2, 20), foe = goblin(1, 40);
  const battle = fight(a, b, foe);
  assert.equal(currentActor(battle), foe);
  assert.equal(leaveCombat(battle, map, a, half), 'left');
  assert.equal(currentActor(battle), foe);
  assert.deepEqual(names(battle), ['Goblin', 'Ben']);
}

// Having ended a shared turn, the lead can still go without stranding the teammate yet to act.
{
  const a = hero('Ann', 30, 30), b = hero('Ben', 2, 1), foe = goblin(1, 15);
  const battle = fight(a, b, foe);
  endTurn(battle, half, a);
  assert.equal(currentActor(battle), a);
  assert.equal(leaveCombat(battle, map, a, half), 'left');
  assert.equal(currentActor(battle), b);
  assert.equal(canTakeTurn(battle, b), true);
}

// A fighting pet and a summon go with their character, and come back with them.
{
  const a = hero('Ann', 2, 30), b = hero('Ben', 30, 20), foe = goblin(1, 1);
  b.items = [{name: 'Faerie dragon', pet: 'faerie-dragon', petOut: true}];
  const wisp = makeActor({name: 'Wisp', side: 'party', hp: 5, maxHp: 5, x: 31, y: 3, summoner: b.id});
  const battle = fight(a, b, wisp, foe);
  const pet = battle.actors.find(actor => actor.petKind);
  assert.ok(pet, 'the pet joins the fight');
  pet.x = 2; pet.y = 3;
  assert.match(leaveRefusal(battle, map, b), /from .*faerie/i, 'a pet still in the thick of it holds its owner back');
  pet.x = 31;
  assert.equal(leaveCombat(battle, map, b, half), 'left');
  assert.deepEqual(names(battle), ['Ann', 'Goblin']);
  assert.equal(battle.actors.some(actor => actor.petKind), false);
  b.x = 3;
  assert.equal(joinNearbyCombat(battle, map, b, half), true);
  assert.ok(battle.order.includes(wisp.id));
  assert.ok(battle.actors.some(actor => actor.petKind && battle.order.includes(actor.id)));
}

console.log('leave combat: ok');
