import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor, newBattle} from '../dist/combat.mjs';
import {deeperDelveMap, delveMap, seedDelve, stairsRest} from '../dist/delve.mjs';
import {commitRoomState, roomBattle, travelRoom} from '../dist/room-state.mjs';

globalThis.fetch = async url => new Response(await readFile(new URL(url)));

const hero = (id, extra) => makeActor({id, name: id, side: 'party', level: 5, hp: 40, maxHp: 40, speed: 30, ...extra});
const map = delveMap({plan: {id: 'stairs', seed: 7, step: 0, theme: 'keep'}, levels: [5, 5, 5]}), battle = newBattle();
battle.actors = [
  hero('hurt', {hp: 9, slots: {1: {current: 0, maximum: 4}, 2: {current: 2, maximum: 3}, 3: {current: 2, maximum: 2}},
    resources: {pactMagic: {current: 0, maximum: 2}, ki: {current: 1, maximum: 5}}, petHurt: 6, petDown: true}),
  hero('down', {hp: 0, prone: true, successes: 1, failures: 2, conditions: [{name: 'Unconscious'}, {name: 'Poisoned'}]}),
  hero('dead', {hp: 0, dead: true}),
  hero('full', {}),
];
await seedDelve(map, battle);

// The same steps as going deeper in play: travel, rest on the stairs, furnish the floor below.
const next = deeperDelveMap(battle, map);
const active = roomBattle(travelRoom(commitRoomState(null, map, battle), next), next);
stairsRest(active);
await seedDelve(next, active);
const after = Object.fromEntries(active.actors.filter(actor => actor.side === 'party').map(actor => [actor.id, actor]));

assert.equal(after.hurt.hp, 25, 'Half of the 31 lost comes back, rounded up.');
assert.deepEqual(Object.values(after.hurt.slots).map(slot => slot.current), [2, 3, 2]);
assert.equal(after.hurt.resources.pactMagic.current, 1);
assert.equal(after.hurt.resources.ki.current, 1, 'Other resources are carried as they are.');
assert.ok(after.hurt.petHurt === undefined && after.hurt.petDown === undefined);
assert.equal(after.full.hp, 40);

assert.equal(after.down.hp, 20);
assert.ok(!after.down.prone && !after.down.failures && !after.down.successes);
assert.deepEqual(after.down.conditions.map(effect => effect.name), ['Poisoned']);
assert.ok(next.pixel.start.some(([x, y]) => after.down.x === x && after.down.y === y), 'Stood with the others at the foot of the stairs.');

assert.equal(after.dead.hp, 0);
assert.ok(after.dead.dead);
assert.ok(active.log.some(line => line.includes('catches its breath')));
console.log('delve stairs ok');
