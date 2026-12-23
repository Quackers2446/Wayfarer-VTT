import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ypHubMaps} from '../dist/encounters.mjs';
import {paintedFloor} from '../dist/pixel/authored-floor.mjs';
import {tavernPlans} from '../dist/pixel/tavern-plans.mjs';
import {mapPlans} from '../dist/pixel/map-plans.mjs';

const floors=ypHubMaps.filter(map=>map.key.includes('/yawning-portal/'));

test('Every floor of the Yawning Portal has a plan to stand it up in 2.5D',()=>{
  assert.equal(floors.length,5);
  for(const map of floors)assert.ok(tavernPlans[map.key],map.key);
  for(const [key,plan] of Object.entries(tavernPlans))
    for(const [ax,ay,bx,by] of plan.walls)
      assert.ok(Math.min(ax,bx)>=0&&Math.max(ax,bx)<=2240&&Math.min(ay,by)>=0&&Math.max(ay,by)<=1792,key+' wall off the painting');
});

test('The painting stays under the grid however the room has aligned it',()=>{
  const map=floors[0],plan=tavernPlans[map.key];
  assert.deepEqual(paintedFloor(map,plan).painted.bounds,[0,0,35,28]);
  // A grid slid one square right, and a picture nudged half a square down.
  const moved=paintedFloor({...map,offsetX:128,artworkFit:{x:0,y:64,scale:1}},plan).painted.bounds;
  assert.deepEqual(moved,[-1,.5,34,28.5]);
});

test('The painted floor cache keeps only the current alignment',()=>{
  const map=floors[0],plan=tavernPlans[map.key];
  const floor=paintedFloor(map,plan);
  assert.equal(paintedFloor({...map},plan),floor);
  paintedFloor({...map,offsetX:128},plan);
  assert.notEqual(paintedFloor(map,plan),floor);
});

test('No stool stands inside a counter',()=>{
  const plan=tavernPlans[floors.find(map=>map.key.endsWith('1st-floor.webp')).key];
  // The two counters are the tall shapes that run for squares on end.
  const counters=plan.shapes.filter(([height])=>height>=.55).map(([,...points])=>points);
  assert.equal(counters.length,2);
  const gap=([x,y],[ax,ay],[bx,by])=>{
    const t=Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2)));
    return Math.hypot(x-ax-(bx-ax)*t,y-ay-(by-ay)*t);
  };
  assert.ok(plan.stools.length>15);
  for(const [x,y,r=12] of plan.stools)for(const points of counters)points.forEach((from,i)=>
    assert.ok(gap([x,y],from,points[(i+1)%points.length])>r,`stool at ${x},${y} is in a counter`));
});

test('A converted map says how big its picture is, and keeps its pieces on it',()=>{
  for(const [key,plan] of Object.entries(mapPlans)){
    const [across,down]=plan.size??[];
    assert.ok(across>0&&down>0,key+' needs size');
    for(const [x,y] of [...plan.torches??[],...plan.fires??[],...plan.rocks??[],...plan.rounds??[],...plan.tables??[],...plan.boxes??[]])
      assert.ok(x>=0&&x<=across&&y>=0&&y<=down,`${key}: piece at ${x},${y} is off the picture`);
  }
});

test('A map whose art is not an address is raised from the picture the game loaded',()=>{
  const picture={},map={...floors[0],key:'adventure/test',asset:'adventure/test'},plan={size:[2240,1792]};
  assert.equal(paintedFloor({...map,picture},plan).painted.asset,picture);
  // Another picture of the same map is another floor to build.
  const other={};
  assert.equal(paintedFloor({...map,picture:other},plan).painted.asset,other);
});
