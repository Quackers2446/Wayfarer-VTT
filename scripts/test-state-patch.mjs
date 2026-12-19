import assert from 'node:assert/strict';
import { applyStatePatch, computeStatePatch, STATE_PATCH_VERSION } from '../dist/state-patch.mjs';
import { commitRoomState } from '../dist/room-state.mjs';
import { trainingActors, trainingMap } from '../dist/encounters.mjs';
import { endTurn, moveToken, newBattle, rollStrike, startInitiative } from '../dist/combat.mjs';
import { runEnemyTurns } from '../dist/enemy-turn.mjs';
import { setup } from './spell-test-kit.mjs';

function roomState(extra = {}) {
  const battle = { ...newBattle(), actors: trainingActors(), controllers: {}, ...extra.battle };
  const map = { ...trainingMap, key: 'patch', module: 'QA', title: 'Patch' };
  return commitRoomState({
    room: { name: 'Patch QA', adventure: 'QA', kind: 'campaign', updatedAt: 1000 },
    battle,
    currentMap: map,
    alignment: null,
    ...extra,
  }, map, battle, null);
}

const base = roomState();
const moved = structuredClone(base);
moved.battle.actors[0].x += 1;
moved.battle.actors[0].hp = Math.max(1, moved.battle.actors[0].hp - 3);
moved.battle.round = 1;
moved.battle.turn = 0;
moved.battle.sharedEnded = { [moved.battle.actors[0].id]: false };
moved.battle.actionEvents = [
  { id: 1, actor: moved.battle.actors[0].id, action: 'Move', kind: 'move' },
];
moved.room = { ...moved.room, updatedAt: 2000 };
moved.world.maps.patch.partyPositions[moved.battle.actors[0].id] = {
  x: moved.battle.actors[0].x,
  y: moved.battle.actors[0].y,
};

const patch = computeStatePatch(base, moved);
assert.ok(patch, 'ordinary combat deltas produce a patch');
assert.equal(patch.version, STATE_PATCH_VERSION);
assert.ok(patch.ops.some((op) => op.op === 'set' && op.path.at(-1) === 'hp'));
assert.ok(patch.ops.some((op) => op.op === 'set' && op.path.join('.') === 'room.updatedAt'));
assert.ok(patch.ops.some((op) => op.op === 'set' && op.path.join('.') === 'world.maps.patch'));
assert.ok(patch.ops.some((op) => op.op === 'append' && op.path.at(-1) === 'actionEvents'));

const applied = applyStatePatch(structuredClone(base), patch);
assert.deepEqual(applied, moved);

// Exercise the movement engine, including elevation and movement budget updates.
const beforeMove = roomState();
startInitiative(beforeMove.battle, () => 0.5);
const afterBattle = structuredClone(beforeMove.battle);
const mover = afterBattle.actors[0];
moveToken(afterBattle, mover, mover.x + 2, mover.y, beforeMove.currentMap);
assert.ok(afterBattle.spent > beforeMove.battle.spent);
const afterMove = commitRoomState(
  { ...beforeMove, room: { ...beforeMove.room, updatedAt: Date.now() } },
  beforeMove.currentMap,
  afterBattle,
  beforeMove.alignment,
);
afterMove.room.updatedAt = beforeMove.room.updatedAt + 50;
const movePatch = computeStatePatch(beforeMove, afterMove);
assert.ok(movePatch, 'token moves that rewrite world.maps still patch');
assert.deepEqual(applyStatePatch(structuredClone(beforeMove), movePatch), afterMove);

{
  const bow = {name:'Bow',bonus:10,normalRange:80,damage:'1d6',type:'piercing'};
  const {battle,caster,targets,map,cast} = setup('phb|bless',{caster:{attacks:[bow]},targets:[{attacks:[bow]}]});
  let before = {battle:structuredClone(battle),currentMap:map};
  for (const act of [() => rollStrike(battle,caster,targets[0],bow,{map},()=>.6),
    () => { endTurn(battle,()=>.6,caster); runEnemyTurns(battle,map,()=>.6); },
    () => cast(caster)]) {
    act();
    const after = {battle:structuredClone(battle),currentMap:map};
    const delta = computeStatePatch(before,after);
    assert.ok(delta,'Attacks, enemy turns and spell casts can fan out as a patch');
    assert.ok(delta.ops.some(op => op.op === 'append' && op.path.at(-1) === 'actionEvents'));
    assert.deepEqual(applyStatePatch(structuredClone(before),delta),after);
    before = after;
  }
}

const trimmedBase = structuredClone(moved);
trimmedBase.battle.actionEvents = Array.from({ length: 48 }, (_, index) => ({
  id: index + 1, actor: moved.battle.actors[0].id, action: 'Tick ' + (index + 1), kind: 'move',
}));
const trimmedNext = structuredClone(trimmedBase);
trimmedNext.battle.actionEvents = [
  ...trimmedBase.battle.actionEvents.slice(1),
  { id: 49, actor: moved.battle.actors[0].id, action: 'Tick 49', kind: 'move' },
];
const trimPatch = computeStatePatch(trimmedBase, trimmedNext);
assert.ok(trimPatch);
assert.ok(trimPatch.ops.some((op) => op.op === 'append' && op.trimBefore === 2));
assert.deepEqual(applyStatePatch(structuredClone(trimmedBase), trimPatch), trimmedNext);

const mapChange = structuredClone(moved);
mapChange.currentMap = { ...mapChange.currentMap, key: 'other' };
assert.equal(computeStatePatch(moved, mapChange), null, 'map transitions force a full snapshot');

const added = structuredClone(moved);
added.battle.actors.push({ ...added.battle.actors[0], id: 'extra-actor' });
assert.equal(computeStatePatch(moved, added), null, 'roster changes force a full snapshot');

const renamed = structuredClone(moved);
renamed.room = { ...renamed.room, name: 'Renamed' };
assert.equal(computeStatePatch(moved, renamed), null, 'non-timestamp room edits force a full snapshot');

console.log('state-patch covers room.updatedAt, world.maps token moves, event trim, and unpatchable cases');
