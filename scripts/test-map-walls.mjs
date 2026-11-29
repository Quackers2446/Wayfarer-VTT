import assert from 'node:assert/strict';
import {
  linesIntersect,
  getWallData,
  addWall,
  removeWall,
  addDoor,
  removeDoor,
  addWindow,
  toggleDoor,
  doorBlocksMovement,
  doorBlocksVision,
  doorAt,
  doorInteractPrompt,
  interactableDoorAt,
  isFogPlacementChrome,
  crossesMapWall,
  mapLineClear,
  mapFloor,
} from '../dist/map-walls.mjs';

console.log('Testing map-walls geometry and line of sight...');

// Test 1: linesIntersect
// Ray from (0.5, 0.5) to (2.5, 0.5) crossing vertical wall at x=1, from y=0 to y=1
assert.ok(linesIntersect(0.5, 0.5, 2.5, 0.5, 1, 0, 1, 1), 'Horizontal ray should intersect vertical wall');
// Ray parallel to wall
assert.ok(!linesIntersect(0.5, 0.5, 0.5, 2.5, 1, 0, 1, 1), 'Parallel ray should not intersect');
// Ray that does not reach wall
assert.ok(!linesIntersect(0.2, 0.5, 0.8, 0.5, 1, 0, 1, 1), 'Short ray should not intersect');

// Test 2: WallData creation and manipulation
const wallData = { walls: [], doors: [] };
addWall(wallData, 1, 0, 1, 3); // Vertical wall x=1 from y=0 to y=3
assert.equal(wallData.walls.length, 1);

// Line clear check with wallData
const map = { cols: 10, rows: 10 };
const battle = { wallData, terrain: {} };

// Ray from (0, 1) to (2, 1) should be blocked by wall at x=1
assert.ok(!mapLineClear(map, {x:0, y:1}, {x:2, y:1}, () => false, true, battle), 'Ray through wall should be blocked');

// Ray from (0, 4) to (2, 4) passes through gap (wall ends at y=3)
assert.ok(mapLineClear(map, {x:0, y:4}, {x:2, y:4}, () => false, true, battle), 'Ray through open passageway should be clear');

// Test 3: Movement check with wallData
// Moving from (0, 1) to (1, 1) crosses vertical edge at x=1 (y=1 to y=2)
assert.ok(crossesMapWall(map, {x:0, y:1}, {x:1, y:1}, battle), 'Movement across wall should be blocked');
// Moving from (0, 4) to (1, 4) has no wall
assert.ok(!crossesMapWall(map, {x:0, y:4}, {x:1, y:4}, battle), 'Movement through open passageway should be allowed');

// Test 4: Doors
// Add a closed door at x=1, from y=1 to y=2
const door = addDoor(wallData, 1, 1, 1, 2, 'closed');
assert.equal(wallData.doors.length, 1);

// Closed door blocks ray and movement
assert.ok(!mapLineClear(map, {x:0, y:1}, {x:2, y:1}, () => false, true, battle), 'Closed door should block LOS');
assert.ok(crossesMapWall(map, {x:0, y:1}, {x:1, y:1}, battle), 'Closed door should block movement');

// Toggle door to open
toggleDoor(wallData, door.id);
assert.equal(door.state, 'open');

// Open door allows ray and movement
assert.ok(mapLineClear(map, {x:0, y:1}, {x:2, y:1}, () => false, true, battle), 'Open door should allow LOS');
assert.ok(!crossesMapWall(map, {x:0, y:1}, {x:1, y:1}, battle), 'Open door should allow movement');

// Set door to locked
import { setDoorState } from '../dist/map-walls.mjs';
setDoorState(wallData, door.id, 'locked');
assert.equal(door.state, 'locked');
assert.ok(!mapLineClear(map, {x:0, y:1}, {x:2, y:1}, () => false, true, battle), 'Locked door should block LOS');
assert.ok(crossesMapWall(map, {x:0, y:1}, {x:1, y:1}, battle), 'Locked door should block movement');

// doorAt hits anywhere along the leaf, not only the midpoint
const longDoor = addDoor(wallData, 4, 0, 4, 3, 'closed');
assert.equal(doorAt(wallData, 4, 0.2, 0.4)?.id, longDoor.id, 'Near jamb still hits door');
assert.equal(doorAt(wallData, 4.3, 1.5, 0.4)?.id, longDoor.id, 'Offset from mid-leaf still hits');
assert.equal(doorAt(wallData, 6, 1.5, 0.4), null, 'Far click misses door');
removeDoor(wallData, longDoor.id);

// Windows: vision yes, movement no; toggle is a no-op
removeDoor(wallData, door.id);
const win = addWindow(wallData, 1, 1, 1, 2);
assert.equal(win.state, 'window');
assert.ok(doorBlocksMovement(win), 'Window blocks movement');
assert.ok(!doorBlocksVision(win), 'Window does not block vision');
assert.ok(mapLineClear(map, {x:0, y:1}, {x:2, y:1}, () => false, true, battle), 'Window should allow LOS');
assert.ok(crossesMapWall(map, {x:0, y:1}, {x:1, y:1}, battle), 'Window should block movement');
const before = win.state;
toggleDoor(wallData, win.id);
assert.equal(win.state, before, 'Clicking a window must not toggle it open');

// Fog raycast segments must omit windows (same rule as mapLineClear) or vision punches go opaque black.
import { blockingSegments } from '../dist/dynamic-fog.mjs';
wallData.manual = true;
const fogSegs = blockingSegments(battle, map);
assert.ok(!fogSegs.some((s) => s.x1 === win.x1 && s.y1 === win.y1 && s.x2 === win.x2 && s.y2 === win.y2),
  'Windows must not be fog occluders');
assert.ok(fogSegs.some((s) => s.x1 === 1 && s.y1 === 0 && s.x2 === 1 && s.y2 === 1),
  'Solid wall segments still occlude fog');

// Play FOW UI: windows/secrets are placement chrome; interactable doors are not.
assert.equal(isFogPlacementChrome(win), true, 'Windows are FOW placement chrome');
assert.equal(isFogPlacementChrome(addDoor(wallData, 2, 1, 2, 2, 'closed')), false, 'Normal doors are not FOW chrome');
assert.equal(interactableDoorAt(wallData, 2.05, 1.5, 0.65)?.state, 'closed', 'Closed door is interactable');
assert.equal(interactableDoorAt(wallData, 1.05, 1.5, 0.65), null, 'Windows are not interactable');
assert.match(doorInteractPrompt({ state: 'closed', label: 'Door' }, { combat: true }), /free \(no action\)/,
  'Combat door prompt notes free toggle');
assert.match(doorInteractPrompt({ state: 'closed', label: 'Door' }, { inReach: false }), /approaches/,
  'Out-of-reach prompt indicates automatic approach');
assert.equal(doorInteractPrompt({ state: 'window' }), '', 'Windows have no interact prompt');

import {doorAdjacentCells, doorInVision, doorWithinReach} from '../dist/map-walls.mjs';
const reachDoor = addDoor(wallData, 4, 1, 4, 2, 'closed');
assert.ok(doorWithinReach({x: 3, y: 1}, reachDoor, 5), 'Adjacent cell is within 5 ft');
assert.ok(!doorWithinReach({x: 0, y: 1}, reachDoor, 5), 'Far cell is outside 5 ft');
const sight = new Set(['3:1']);
assert.ok(doorInVision(reachDoor, sight, true), 'Door visible when an adjacent cell is lit');
assert.ok(!doorInVision(reachDoor, new Set(['0:0']), true), 'Door hidden when no adjacent cell is lit');
assert.equal(
  interactableDoorAt(wallData, 4.05, 1.5, 0.65, {fogOn: true, fog: true, sight: new Set(['0:0'])}),
  null,
  'Fog-hidden doors are not targetable'
);
assert.ok(
  doorAdjacentCells(reachDoor).some((c) => c.x === 3 && c.y === 1),
  'Vertical door lists the west cell'
);

// A slightly skewed leaf copied from a published tavern template.
const skewed={id:'studio-door',x1:4.9549,y1:10.0006,x2:6.0258,y2:10.0124,state:'closed'};
const nearWindow={id:'studio-window',x1:5,y1:9.85,x2:6,y2:9.85,state:'window'};
const upstairs={doors:[nearWindow,skewed]};
for (const side of ['5:9','5:10']) {
  assert.ok(doorInVision(skewed,new Set([side])), 'An off-grid door is visible from either face');
  assert.equal(interactableDoorAt(upstairs,5.5,9.86,.65,{fogOn:true,sight:new Set([side])})?.id,skewed.id,
    'A nearer window cannot swallow a click on a visible door');
}
assert.equal(interactableDoorAt(upstairs,5.5,9.86,.65,{fogOn:true,sight:new Set(['1:1'])}),null);

const lowerDoor={id:'lower',x1:4,y1:7,x2:5,y2:7,state:'open'};
const upperDoor={id:'upper',x1:4.02,y1:6.03,x2:5,y2:6.02,state:'open'};
const corridor={doors:[lowerDoor,upperDoor]};
assert.equal(interactableDoorAt(corridor,4.5,6.5),null,'The center of the square between two doors stays available for movement');
assert.equal(interactableDoorAt(corridor,4.5,6.11)?.id,upperDoor.id);
assert.equal(interactableDoorAt(corridor,4.5,6.86)?.id,lowerDoor.id);

// Remove wall
removeWall(wallData, 1, 0, 1, 3);
assert.equal(wallData.walls.length, 0);

// Test 5: nearestGridEdge
import { nearestGridEdge } from '../dist/grid-view.mjs';
const edgeLeft = nearestGridEdge(2, 3, 0.1, 0.5);
assert.deepEqual(edgeLeft, {x1: 2, y1: 3, x2: 2, y2: 4, orientation: 'vertical'});
const edgeRight = nearestGridEdge(2, 3, 0.9, 0.5);
assert.deepEqual(edgeRight, {x1: 3, y1: 3, x2: 3, y2: 4, orientation: 'vertical'});
const edgeTop = nearestGridEdge(2, 3, 0.5, 0.05);
assert.deepEqual(edgeTop, {x1: 2, y1: 3, x2: 3, y2: 3, orientation: 'horizontal'});
const edgeBottom = nearestGridEdge(2, 3, 0.5, 0.95);
assert.deepEqual(edgeBottom, {x1: 2, y1: 4, x2: 3, y2: 4, orientation: 'horizontal'});

// Test 6: partyVision reveals across open door, blocks across closed door
import { partyVision } from '../dist/exploration.mjs';
const testMap = {
  cols: 10, rows: 10, size: 40, cellWidth: 40, cellHeight: 40, offsetX: 0, offsetY: 0,
  regions: [], width: 400, height: 400
};
const testBattle = {
  actors: [
    { id: 'hero1', side: 'party', x: 0, y: 1, hp: 10, sight: 30 }
  ],
  terrain: {},
  wallData: { walls: [], doors: [] },
  wallRevision: 1
};
// Place closed door between (0,1) and (1,1) along edge x=1, y=1..2
const testDoor = addDoor(testBattle.wallData, 1, 1, 1, 2, 'closed');
let vision = partyVision(testBattle, testMap);
assert.ok(vision.has('0:1'), 'Hero should see own space');
assert.ok(!vision.has('1:1'), 'Closed door should block sight into next room (1:1)');

// Open the door
toggleDoor(testBattle.wallData, testDoor.id);
testBattle.wallRevision++;
vision = partyVision(testBattle, testMap);
assert.ok(vision.has('1:1'), 'Open door should permit sight into next room (1:1)');

console.log('All map-walls tests passed!');
