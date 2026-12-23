import assert from 'node:assert/strict';
import {canSee,newBattle,makeActor,sensesGroundedCreature} from '../dist/combat.mjs';
import {forms} from '../dist/wild-shape-forms.mjs';
import {applyWildShape,revertWildShape} from '../dist/wild-shape.mjs';
import {mapLineClear,crossesMapWall} from '../dist/map-walls.mjs';
import {nearestVertex,moveVertex,splitWall,wallVertices,segmentIntersection} from '../dist/wall-geometry.mjs';
import {createMovingFog,viewerVision,viewerMemory,rememberDynamicVision,visionData} from '../dist/dynamic-fog.mjs';
import {hasExplored,forgetExploration} from '../dist/fog-memory.mjs';
import {drawVisibleDoorHints} from '../dist/grid-view.mjs';
import {createHealthPresentation} from '../dist/health-presentation.mjs';
const map={key:'fog-test',cols:20,rows:12,width:1000,height:600,size:50,offsetX:0,offsetY:0,regions:[]};

{
 const druid=makeActor({id:'shaped',name:'Druid',side:'party',x:3,y:4,darkvision:30});
 const other=makeActor({id:'invisible',name:'Invisible',x:4,y:4,conditions:[{name:'Invisible'}]});
 const state={...newBattle(),actors:[druid,other],spellZones:[{name:'Fog Cloud',cells:['3:4','4:4'],sceneKey:map.key}]};
 applyWildShape(druid,'mm|bat',forms['mm|bat'],0);
 assert.equal(druid.blindsight,60);
 assert.equal(druid.darkvision,undefined);
 assert.ok(canSee(state,druid,other,map));
 assert.ok(viewerVision(state,map).visible.has('4:4'));
 assert.equal(viewerVision(state,map).polygons.length,2,'the rendered fog includes the blindsight beyond the fog boundary');
 druid.conditions=[{name:'Deafened'}];
 assert.equal(canSee(state,druid,other,map),false);
 revertWildShape(druid);
 assert.equal(druid.darkvision,30);
 assert.equal(druid.blindsight,undefined);
 druid.conditions=[];
 applyWildShape(druid,'mm|earth elemental',forms['mm|earth elemental'],0);
 assert.equal(canSee(state,druid,other,map),false);
 assert.ok(sensesGroundedCreature(state,druid,other,map));
 other.altitudeFt=5;
 assert.equal(sensesGroundedCreature(state,druid,other,map),false);
}

{
 const hero=makeActor({id:'viewing',name:'Viewing',side:'party',hp:12,x:3,y:4});
 const state={...newBattle(),actors:[hero]};
 const presentation=createHealthPresentation();
 presentation.sync(state);
 const hit={id:1,kind:'attack',healthChanges:[{actor:hero.id,before:{hp:12,dead:false},after:{hp:0,dead:true}}]};
 Object.assign(hero,hit.healthChanges[0].after);
 presentation.sync(state,[hit]);
 assert.equal(viewerVision(state,map).visible.size,0,'Rules lose sight immediately');
 assert.ok(viewerVision(presentation.visionBoard(state),map).visible.has('3:4'),'Board sight lasts until the death is shown');
 presentation.reveal(hit);
 assert.equal(viewerVision(presentation.visionBoard(state),map).visible.size,0);
}
const a=makeActor({id:'a',side:'party',name:'A',hp:20,x:2,y:5}),b=makeActor({id:'b',side:'party',name:'B',hp:20,x:15,y:5});
const battle={...newBattle(),actors:[a,b],controllers:{a:'one',b:'two'},fogSettings:{sharedVision:false},wallData:{manual:true,walls:[{x1:8.25,y1:0,x2:8.25,y2:12}],doors:[]}};
assert.equal(mapLineClear(map,a,b,()=>false,true,battle),false);assert.equal(crossesMapWall(map,{x:7,y:5},{x:8,y:5},battle),true);
const own=viewerVision(battle,map,'one');assert(own.visible.has('2:5'));assert(!own.visible.has('15:5'));assert(own.polygons.flat().every(p=>p.x<=8.25001));
rememberDynamicVision(battle,map);assert(hasExplored(viewerMemory(battle,map,'one'),2,5));assert(!hasExplored(viewerMemory(battle,map,'one'),15,5));assert(hasExplored(viewerMemory(battle,map,'two'),15,5));
battle.fogSettings.sharedVision=true;assert(viewerVision(battle,map,'one').visible.has('15:5'));assert(hasExplored(viewerMemory(battle,map,'one'),15,5));
a.vision={range:10,angle:90,facing:0};assert(viewerVision(battle,map).visible.has('3:5'));assert(!viewerVision(battle,map).visible.has('1:5'));
a.vision.enabled=false;assert(!viewerVision(battle,map).visible.has('2:5'));
battle.fogSettings.remember=false;assert(!hasExplored(viewerMemory(battle,map,'one'),15,5));
const data={manual:true,walls:[{x1:1.125,y1:2.25,x2:4.4,y2:4.5},{x1:4.4,y1:4.5,x2:6,y2:2}],doors:[]};
assert.deepEqual(nearestVertex(data,{x:4.5,y:4.5},50,50),{x:4.4,y:4.5});moveVertex(data,{x:4.4,y:4.5},{x:5.125,y:5.25});assert.equal(data.walls[0].x2,5.125);assert.equal(data.walls[1].x1,5.125);
splitWall(data,{type:'walls',index:0,point:{x:3,y:3}});assert.equal(data.walls.length,3);assert.equal(wallVertices(data).length,4);
assert(segmentIntersection({x:0,y:0},{x:10,y:10},{x:2,y:2},{x:3,y:3}));
battle.wallData={manual:true,walls:[],doors:[{id:'door',state:'closed',x1:8,y1:0,x2:8,y2:12}]};assert(!mapLineClear(map,a,b,()=>false,true,battle));battle.wallData.doors[0].state='open';assert(mapLineClear(map,a,b,()=>false,true,battle));
forgetExploration(battle);assert.equal(battle.fogMemory,undefined);

{
  const strokes=[];
  const canvas={
    save(){}, restore(){}, setLineDash(dash){this.dash=dash;}, beginPath(){this.points=[];},
    moveTo(x,y){this.points.push([x,y]);}, lineTo(x,y){this.points.push([x,y]);},
    stroke(){strokes.push({color:this.strokeStyle,points:this.points.slice(),dash:this.dash});},
  };
  const door=(x,state,y1=2,y2=3)=>({x1:x,y1,x2:x,y2,state});
  const doors=[door(3,'closed',2,5),door(5,'open'),door(7,'secret'),door(9,'window'),door(11,'locked')];
  const scene={wallData:{walls:[],doors}};
  const fog={visible:new Set(['2:2','4:2','6:2','8:2'])};
  drawVisibleDoorHints(canvas,map,scene,fog,1);
  assert.deepEqual(strokes.map(({points})=>points),[
    [[150,100],[150,150]],[[150,100],[150,150]],[[250,100],[250,150]],[[250,100],[250,150]],
  ],'Only currently visible door spans are outlined, even when they share an edge with fog');
  assert.equal(strokes[1].dash.length,0,'Closed door has a solid hint');
  assert.ok(strokes[3].dash.length>0,'Open door has a dashed hint');
  strokes.length=0;
  doors[0].x1=doors[0].x2=12;
  drawVisibleDoorHints(canvas,map,scene,{visible:new Set(['2:2'])},1);
  assert.equal(strokes.length,0,'Moving a door invalidates its visibility samples');
  drawVisibleDoorHints(canvas,map,scene,{visible:new Set(['11:2'])},1);
  assert.deepEqual(strokes[1].points,[[600,100],[600,150],[550,100],[550,150]],'A visible locked door uses the same hint as a closed door');

  doors[0].x1=doors[0].x2=3;
  doors[0].id='west-door';
  strokes.length=0;
  drawVisibleDoorHints(canvas,map,scene,fog,1,undefined,{artwork:true});
  assert.deepEqual(strokes,[],'Idle doors leave map artwork untouched');
  drawVisibleDoorHints(canvas,map,scene,fog,1,undefined,{artwork:true,hoveredDoor:'west-door'});
  assert.equal(strokes.length,2);
  assert.ok(strokes.every(({points})=>points.length===4 &&
    points.slice(0,2).every(([x,y])=>x>150 && y>=100 && y<=150) &&
    points.slice(2).every(([x,y])=>x<150 && y>=100 && y<=150)),
  'Hover marks sit beside the visible part of a door and leave the leaf clear');
  strokes.length=0;
  drawVisibleDoorHints(canvas,map,scene,fog,1,undefined,{artwork:true,picking:true});
  assert.equal(strokes.length,4,'Use shows small cues for the two visible ordinary doors');
  strokes.length=0;
  drawVisibleDoorHints(canvas,map,scene,{visible:new Set()},1,undefined,{artwork:true,picking:true,hoveredDoor:'west-door'});
  assert.deepEqual(strokes,[],'Use and hover cannot expose a hidden doorway');
}

const movingMap={...map,key:'moving',cols:12,rows:8,width:600,height:400};
const scout=makeActor({id:'scout',side:'party',name:'Scout',hp:20,x:2,y:3,vision:{range:20}});
const lookout=makeActor({id:'lookout',side:'party',name:'Lookout',hp:20,x:7,y:3,vision:{range:15}});
const walking={...newBattle(),actors:[scout,lookout],wallData:{manual:true,walls:[],doors:[]}};
const initialVision=visionData(walking,movingMap);
scout.x=6;
const afterMove=visionData(walking,movingMap);
assert.notEqual(afterMove.perActor.get(scout.id),initialVision.perActor.get(scout.id));
assert.equal(afterMove.perActor.get(lookout.id),initialVision.perActor.get(lookout.id),'Stationary viewers retain their sight geometry');
let time=0;
const movingFog=createMovingFog(()=>time);
const motion={positions:new Map(),moving:id=>motion.positions.has(id)};
movingFog.sample(walking,movingMap,null,'room',motion);
motion.positions.set(scout.id,{x:2.5,y:3});
const firstStep=movingFog.sample(walking,movingMap,null,'room',motion);
time+=50;
motion.positions.set(scout.id,{x:4.5,y:3});
const secondStep=movingFog.sample(walking,movingMap,null,'room',motion);
assert(firstStep.visible.has('0:3') && !secondStep.visible.has('0:3'),'Fog follows an interpolated token before it reaches the destination');
assert.deepEqual(secondStep.polygons[1],firstStep.polygons[1],'The second viewer keeps its sight during the slide');
walking.wallData.walls.push({x1:8,y1:0,x2:8,y2:8});
assert.notEqual(visionData(walking,movingMap).perActor.get(lookout.id),afterMove.perActor.get(lookout.id),'An edited wall invalidates stationary sight');

{
  const largeMap={...map,key:'large-walls',cols:90,rows:48,width:4500,height:2400};
  const barrier={x1:8.25,y1:0,x2:8.25,y2:12};
  const wallData={manual:true,walls:[barrier,...Array.from({length:72},(_,i)=>({
    x1:12+i,y1:2+i%9,x2:12.5+i,y2:4+i%9,blocksMovement:i%3!==1,blocksVision:i%4!==2,
  }))],doors:[{id:'window',state:'window',x1:5,y1:0,x2:5,y2:8}]};
  const indexed={...newBattle(),wallData,wallRevision:1};
  const linear={...newBattle(),wallData};
  const clearTerrain=()=>false;
  for(const [x,y] of [[4,4],[7,6],[8,6],[12,3],[20,7],[51,10]]) {
    const from={x,y};
    for(const [dx,dy] of [[1,0],[-1,1],[1,1],[0,1],[-1,-1],[14,6]]) {
      const to={x:x+dx,y:y+dy};
      assert.equal(crossesMapWall(largeMap,from,to,indexed),crossesMapWall(largeMap,from,to,linear));
      assert.equal(mapLineClear(largeMap,from,to,clearTerrain,true,indexed),mapLineClear(largeMap,from,to,clearTerrain,true,linear));
    }
  }
  assert.equal(mapLineClear(largeMap,{x:7,y:6},{x:8,y:6},clearTerrain,true,indexed),false);
  barrier.x1=barrier.x2=2;
  indexed.wallRevision++;
  assert.equal(mapLineClear(largeMap,{x:7,y:6},{x:8,y:6},clearTerrain,true,indexed),true);
  wallData.doors[0].state='closed';
  assert.equal(mapLineClear(largeMap,{x:4,y:4},{x:5,y:4},clearTerrain,true,indexed),false,'Door state is read on each query');
}

{
  const torch=makeActor({id:'torch',side:'party',hp:12,x:5,y:3,handLight:{bright:20,dim:20,expires:3600}});
  const watcher=makeActor({id:'watcher',side:'party',hp:12,x:2,y:3});
  const lit={...newBattle(),actors:[torch,watcher],wallData:{manual:true,walls:[],doors:[],
    sceneLighting:{mode:'authored',ambient:'dark',regions:{},sources:[]}}};
  const before=visionData(lit,movingMap).perActor.get(watcher.id);
  assert.ok(before.visible.has('5:3'));
  torch.x=10;
  const after=visionData(lit,movingMap).perActor.get(watcher.id);
  assert.equal(after.polygon,before.polygon,'Moving torchlight can reuse stationary wall rays');
  assert.ok(!after.visible.has('5:3'),'Reusing wall rays still updates which squares the torch illuminates');
}

{
  const scout = makeActor({id:'sight-shape',side:'party',hp:12,x:4,y:5,darkvision:15});
  const slantedWall = {x1:6.25,y1:0,x2:9.25,y2:12};
  const scene = {...newBattle(),actors:[scout],wallData:{
    manual:true,walls:[slantedWall],doors:[],sceneLighting:{mode:'authored',ambient:'dark'},
  }};
  const view = viewerVision(scene,map);
  const [polygon] = view.polygons;
  assert.equal(view.usesLighting,true);
  assert.equal(view.polygons.length,1,'Authored lighting retains the viewer raycast as one polygon');
  assert.ok(polygon.some(({x,y})=>y>0 && y<12 && Math.abs(x-(6.25+y/4))<1e-5),
    'The reveal geometry follows the fractional wall edge');
  assert.ok(view.dim.has('6:5'),'Darkvision still lights floor on the near side');
  assert.ok(!view.visible.has('4:9'),'Darkvision still limits tactical visibility by range');
  assert.ok(!view.visible.has('7:2'),'The wall blocks a square inside darkvision range');
}
console.log('Free walls, shared vertices, snapping, splitting, doors, wall-bounded polygons, personal/shared vision and exploration memory verified.');
