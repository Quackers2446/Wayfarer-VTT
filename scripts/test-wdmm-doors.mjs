import assert from 'node:assert/strict';
import {test} from 'node:test';
import {arcaneLanding} from '../dist/adventure-library/wdmm/arcane-landing.mjs';
import {alignDungeonSecretDoorPins,cleanDungeonDoors,undermountainMap as map} from '../dist/adventure-library/wdmm/dungeon-level.mjs';
import {adventurePropsFor,adventureWallView,projectAdventureProp} from '../dist/adventure-projection.mjs';
import {laterDoors,matchesDungeonDoor} from '../dist/adventure-library/wdmm/level-1-doors.mjs';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {moveEncounterVertex} from '../dist/encounter-draft.mjs';
import {crossesMapWall} from '../dist/map-walls.mjs';
import {commitRoomState,travelRoom} from '../dist/room-state.mjs';
import {refreshUndermountainScenery,upgradeUndermountainOpening} from '../dist/room-upgrades.mjs';

globalThis.document ??= {addEventListener() {}};
const {applyMapTemplate}=await import('../dist/map-templates.mjs');

const tracedDoors=[
  {id:'studio-west',label:'Door',x1:51.87,y1:155.82,x2:51.87,y2:158.12,state:'open'},
  {id:'studio-east-north',label:'Door',x1:57,y1:156,x2:57.01,y2:157.52,state:'closed'},
  {id:'studio-east-south',label:'Door',x1:57.01,y1:157.52,x2:57,y2:158.96,state:'locked'},
];
const tracedWalls=[
  {x1:51.87,y1:152,x2:51.87,y2:155.82},
  {x1:57,y1:155.35,x2:57,y2:156},
  {x1:57,y1:158.96,x2:57,y2:160},
  {x1:40,y1:82,x2:41,y2:82,blocksVision:false,blocksMovement:true,kind:'drop',onJump:'fall',fallFt:10},
];
const trace={manual:true,walls:tracedWalls,doors:tracedDoors};

test('Loading a published trace never adds the schematic doors',async()=>{
  const battle=newBattle();
  const template={wallData:trace};
  assert.equal((await applyMapTemplate({...map},battle,template)).applied,true);
  assert.deepEqual(battle.wallData.doors,tracedDoors);
  assert.deepEqual(template.wallData,trace);
});

test('Cleaning 25b removes the offset segments without altering the traced doors',()=>{
  const modified={...laterDoors.find(door=>door.id==='wdmm-mimic-east'),label:'Braced door',state:'locked'};
  const old=structuredClone({...trace,doors:[...trace.doors,...laterDoors.filter(door=>door.id!==modified.id),modified]});
  const cleaned=cleanDungeonDoors(old);
  assert.deepEqual(cleaned.doors,[...tracedDoors,modified]);
  assert.equal(cleaned.walls,old.walls);
  assert.equal(cleanDungeonDoors(cleaned),cleaned);
  assert.equal(crossesMapWall(map,{x:52,y:156},{x:53,y:156},{wallData:old}),true,
    'The injected west door used to obstruct a square inside the room');
  assert.equal(crossesMapWall(map,{x:52,y:156},{x:53,y:156},{wallData:cleaned}),false);
  assert.equal(crossesMapWall(map,{x:56,y:156},{x:57,y:156},{wallData:cleaned}),true,
    'The real east door still blocks its doorway');
});

test('Rooms still using stock geometry keep working doors and their state',()=>{
  const wallData=structuredClone(map.wallData);
  const west=wallData.doors.find(door=>door.id==='wdmm-dig-west');
  west.state='open';
  assert.equal(cleanDungeonDoors(wallData),wallData);
  wallData.doors.push(tracedDoors[0]);
  const repaired=cleanDungeonDoors(wallData);
  assert.equal(repaired.doors.find(door=>door.id==='wdmm-dig-west'),undefined);
  assert.equal(repaired.doors.find(door=>door.id==='wdmm-dig-east').state,'closed');
  assert.equal(repaired.doors.at(-1),tracedDoors[0]);
});

test('Room repair persists during reopening and while the party is on another floor',()=>{
  const battle=newBattle();
  const actor=makeActor({id:'scout',side:'party',hp:16,x:54,y:154,sceneKey:map.key});
  Object.assign(battle,{actors:[actor],sceneReady:true,_wdmmTemplateUpdatedAt:10,wallRevision:5,
    wallData:{...trace,doors:[...tracedDoors,...laterDoors]},flags:{kept:true}});
  const state=commitRoomState({room:{name:'Excavation test'}},map,battle);
  const repaired=upgradeUndermountainOpening(state);
  assert.deepEqual(repaired.battle.wallData.doors,tracedDoors);
  assert.deepEqual(repaired.battle.actors,state.battle.actors);
  assert.deepEqual(repaired.battle.flags,state.battle.flags);
  assert.equal(repaired.battle.wallRevision,6);
  assert.equal(upgradeUndermountainOpening(repaired),repaired);

  const initiative={round:2,turn:0,order:[actor.id],action:'attack',spent:10};
  const combat={...state,battle:{...state.battle,...initiative}};
  const repairedCombat=upgradeUndermountainOpening(combat);
  assert.deepEqual(repairedCombat.battle.wallData.doors,tracedDoors);
  for (const [key,value] of Object.entries(initiative)) assert.deepEqual(repairedCombat.battle[key],value);
  const walking={...combat,battle:{...combat.battle,movement:{actor:actor.id}}};
  assert.equal(upgradeUndermountainOpening(walking),walking);

  const below=travelRoom(state,arcaneLanding);
  const repairedBelow=upgradeUndermountainOpening(below);
  assert.equal(repairedBelow.currentMap.key,arcaneLanding.key);
  assert.deepEqual(repairedBelow.world.maps[map.key].environment.wallData.doors,tracedDoors);
  assert.deepEqual(travelRoom(repairedBelow,map).battle.wallData.doors,tracedDoors);

  const newer=refreshUndermountainScenery(repaired,{updatedAt:11,template:{wallData:{
    ...trace,doors:[{...tracedDoors[0],state:'closed'},...tracedDoors.slice(1),...laterDoors],
  }}});
  assert.deepEqual(newer.battle.wallData.doors,tracedDoors,'Reopening retains the room’s open traced door');
});

test('Scripted doorways are recognized when traced a square over or split',()=>{
  const leaf={id:'studio-manticore',x1:85.94,y1:52,x2:85.96,y2:54,state:'open'};
  assert.equal(matchesDungeonDoor(leaf,'wdmm-manticore-doors'),true);
  assert.equal(matchesDungeonDoor({...leaf,x2:87.9,y2:52},'wdmm-manticore-doors'),false);
  assert.equal(matchesDungeonDoor({...leaf,x1:85,x2:85},'wdmm-manticore-doors'),false);
});

test('The watch-post and Map Room panels move to their artwork boundaries in existing saves',()=>{
  const corrections=[['grick-west',88,134],['grick-east',106,134],['map-room-secret',88,174]];
  const oldMap=structuredClone(map);
  oldMap.layoutVersion=6;
  for (const [id,,row] of corrections) {
    const wall=oldMap.wallData.walls.find(wall=>wall.adventurePropId===id);
    wall.y1=wall.y2=row;
    delete wall.adventurePropId;
  }
  const old=commitRoomState({},oldMap,{...newBattle(),wallData:oldMap.wallData,sceneReady:true,
    sceneProps:{[map.key]:{'grick-west':{discovered:true,state:'open'}}}});
  const revised=upgradeUndermountainOpening(old);
  for (const [id,x,row] of corrections) {
    const wall=revised.battle.wallData.walls.find(wall=>wall.adventurePropId===id);
    assert.deepEqual(wall,{x1:x,y1:row-1,x2:x+2,y2:row-1,adventurePropId:id});
    assert.ok(!revised.battle.wallData.walls.some(wall=>wall.x1===x && wall.y1===row && wall.x2===x+2 && wall.y2===row));
  }
  assert.equal(adventureWallView(map,revised.battle,revised.battle.wallData).doors.find(door=>door.id==='adventure:grick-west').state,'open');
});

test('A uniquely matching traced segment replaces an offset secret wall and can be moved without losing discovery',()=>{
  const candidate={x1:87.95,y1:132.8,x2:90.04,y2:132.8};
  const traced={manual:true,walls:[candidate,
    {x1:87.95,y1:130,x2:87.95,y2:136},
    {x1:90.04,y1:132.8,x2:91,y2:132.3},
    {x1:88,y1:134,x2:90,y2:134}],doors:[]};
  const aligned=alignDungeonSecretDoorPins(traced);
  const prop=adventurePropsFor(map,aligned).find(prop=>prop.id==='grick-west');
  assert.deepEqual(projectAdventureProp(prop,map,aligned).wall,{...candidate,adventurePropId:prop.id});
  assert.ok(!aligned.walls.some(wall=>wall.y1===134 && wall.y2===134));
  assert.equal(alignDungeonSecretDoorPins(aligned),aligned);
  const moved=moveEncounterVertex(map,aligned,{x:90.04,y:132.8},{x:90.04,y:133.2});
  const saved=JSON.parse(JSON.stringify(moved));
  const movedWall=projectAdventureProp(prop,map,saved).wall;
  assert.equal(movedWall.y2,133.2);
  assert.ok(saved.walls.some(wall=>wall.x1===90.04 && wall.y1===133.2),'The connected wall moves with the endpoint');
  assert.equal(adventureWallView(map,newBattle(),saved),saved,'A concealed door remains a vision-blocking wall');
  const battle={sceneProps:{[map.key]:{[prop.id]:{discovered:true,state:'open'}}}};
  const revealed=adventureWallView(map,battle,saved);
  assert.deepEqual(revealed.doors,[{...movedWall,id:'adventure:grick-west',label:prop.name,state:'open'}]);
  assert.ok(!revealed.walls.includes(movedWall));
  assert.equal(alignDungeonSecretDoorPins(saved),saved,'Reopening respects the edit');
});
