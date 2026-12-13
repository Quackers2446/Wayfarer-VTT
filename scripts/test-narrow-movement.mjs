import assert from 'node:assert/strict';
import {test} from 'node:test';
import {undermountainMap as map} from '../dist/adventure-library/wdmm/dungeon-level.mjs';
import {floorBoundary} from '../dist/adventure-library/wdmm/level-1-doors.mjs';
import {levelOneFloorRows} from '../dist/adventure-library/wdmm/level-1-rooms.mjs';
import {refreshExcavationWalls} from '../dist/adventure-library/wdmm/excavation-passage.mjs';
import {exploreToken,makeActor,moveLeft,moveToken,newBattle,previewMovement,startInitiative} from '../dist/combat.mjs';
import {movementClearance} from '../dist/map-walls.mjs';
import {commitRoomState} from '../dist/room-state.mjs';
import {upgradeUndermountainOpening} from '../dist/room-upgrades.mjs';

const west={x:49,y:149},east={x:53,y:147};
function scout(start,extra={}) {
  const battle=newBattle();
  const actor=makeActor({id:'scout',name:'Scout',side:'party',sceneKey:map.key,initiative:10,
    hp:31,maxHp:31,speed:20,...start,...extra});
  battle.actors.push(actor);
  return {battle,actor};
}
function beginTurn(battle,board) {
  const enemy=makeActor({id:'enemy',side:'hostile',x:0,y:0,initiative:0,hp:10,maxHp:10});
  battle.actors.push(enemy);
  startInitiative(battle,()=>.5,undefined,board);
  assert.equal(battle.order[0],'scout');
}
const xy=({x,y})=>({x,y});
const center=({x,y})=>({x:x+.5,y:y+.5});

test('The excavation tunnel preview and move agree in both directions',()=>{
  for (const [from,to] of [[west,east],[east,west]]) {
    const {battle,actor}=scout(from);
    const route=previewMovement(battle,actor,to.x,to.y,map);
    assert.equal(route.cost,20);
    assert.ok(route.path.some(step=>step.via));
    const clearance=movementClearance(map,battle,.35);
    let point=center(from);
    for (const step of route.path) {
      const next=center(step);
      if (step.via) assert.ok(clearance(point,next),'The diagonal fits between the surveyed walls');
      point=next;
    }
    exploreToken(battle,actor,to.x,to.y,map);
    assert.deepEqual(xy(actor),to);
    assert.deepEqual(battle.actionEvents.at(-1).path,route.path.map(xy));

    const combat=scout(from);
    beginTurn(combat.battle,map);
    assert.equal(previewMovement(combat.battle,combat.actor,to.x,to.y,{...map,tightPassages:undefined}),null);
    assert.equal(previewMovement(combat.battle,combat.actor,to.x,to.y,map).cost,20);
    moveToken(combat.battle,combat.actor,to.x,to.y,map);
    assert.deepEqual(xy(combat.actor),to);
    assert.equal(moveLeft(combat.battle,combat.actor),0);
  }
});

test('The passage respects rock, closed doors, available movement, and creature space',()=>{
  const {battle,actor}=scout(west);
  assert.equal(previewMovement(battle,actor,53,148,map),null,'The rock inside the bend is solid');
  const door={id:'shutter',state:'closed',x1:51,y1:147.5,x2:51,y2:150.2};
  battle.wallData={...map.wallData,doors:[...map.wallData.doors,door]};
  assert.equal(previewMovement(battle,actor,east.x,east.y,map),null);
  door.state='open';
  assert.equal(previewMovement(battle,actor,east.x,east.y,map).cost,20);
  const guard=makeActor({id:'blocker',side:'hostile',sceneKey:map.key,...east});
  battle.actors.push(guard);
  assert.equal(previewMovement(battle,actor,east.x,east.y,map),null);

  const slow=scout(west,{speed:15});
  beginTurn(slow.battle,map);
  assert.equal(previewMovement(slow.battle,slow.actor,east.x,east.y,map),null);
  const large=scout(west,{creatureSize:'L'});
  assert.equal(previewMovement(large.battle,large.actor,east.x,east.y,map),null);
});

test('A continuous turn retains its intermediate waypoint in the committed movement event',()=>{
  const synthetic={...map,cols:4,rows:4,floorRows:{1:[[1,2]],2:[[1,2]]},regions:[],
    tightPassages:[{left:1,top:1,right:3,bottom:3}],
    wallData:{manual:true,walls:[{x1:2,y1:2,x2:2,y2:2.02}],doors:[]}};
  const {battle,actor}=scout({x:1,y:1},{creatureSize:'T',speed:5});
  beginTurn(battle,synthetic);
  const route=previewMovement(battle,actor,2,2,synthetic);
  assert.equal(route.cost,5);
  const midpoint=route.path[0].via[0];
  assert.ok(midpoint && !Number.isInteger(midpoint.x) && !Number.isInteger(midpoint.y));
  moveToken(battle,actor,2,2,synthetic);
  assert.deepEqual(battle.actionEvents.at(-1).path,[midpoint,{x:2,y:2}]);
  assert.deepEqual(xy(actor),{x:2,y:2});
});

test('Existing rooms and published copies of the stock walls receive the excavation update',()=>{
  const legacyWalls=floorBoundary(levelOneFloorRows,175,232,[]);
  const custom={x1:58.1,y1:142.2,x2:58.7,y2:142.2};
  const walls={walls:[...legacyWalls,custom],doors:[]};
  refreshExcavationWalls(walls);
  assert.ok(walls.walls.includes(custom));
  assert.ok(walls.walls.some(wall=>wall.x1===48.02 && wall.y1===146.65));
  const once=walls.walls;
  refreshExcavationWalls(walls);
  assert.equal(walls.walls,once);

  const before={...map,layoutVersion:5,tightPassages:undefined,wallData:{...map.wallData,walls:legacyWalls}};
  const {battle,actor}=scout(west);
  battle.wallData=structuredClone(before.wallData);
  battle.wallData.doors[0].state='open';
  beginTurn(battle,before);
  const state=commitRoomState({room:{name:'Excavation test'}},before,battle);
  const upgraded=upgradeUndermountainOpening(state);
  assert.equal(upgraded.currentMap.layoutVersion,map.layoutVersion);
  assert.equal(upgraded.battle.round,battle.round);
  assert.deepEqual(upgraded.battle.order,battle.order);
  assert.equal(upgraded.battle.wallData.doors[0].state,'open');
  const moved=upgraded.battle.actors[0];
  assert.deepEqual(xy(moved),west);
  assert.equal(previewMovement(upgraded.battle,moved,east.x,east.y,upgraded.currentMap).cost,20);
});
