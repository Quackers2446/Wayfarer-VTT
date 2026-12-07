import assert from 'node:assert/strict';
import {additionalTracedWalls,traceWdmmWalls} from '../dist/wdmm-wall-trace.mjs';
import {wallVertices} from '../dist/wall-geometry.mjs';
import {reviewedWallRemovals,straightenSmallWallKinks} from '../dist/wdmm-wall-cleanup.mjs';

const width=140,height=100;
const map={offsetX:0,offsetY:0,cellWidth:10,cellHeight:10,regions:[]};
const bounds={x:0,y:0,width,height};
const raster=sample=>{
  const data=new Uint8ClampedArray(width*height*4);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) data.set(sample(x,y),(y*width+x)*4);
  return data;
};

for (const shade of [53,104]) {
  const data=raster((x,y)=>{
    const gray=shade+Math.floor(x/14);
    // An open passage enters from the left. A gray rock island and a doorway continue beyond it.
    const main=x<115 && y>=30 && y<75;
    const rock=x>=50 && x<77 && y>=43 && y<63;
    const speck=x>=121 && x<125 && y>=14 && y<18;
    return (main&&!rock || speck) ? [55,81,68,255] : [gray,gray,gray,255];
  });
  const trace=traceWdmmWalls({data,width,height,bounds,map});
  assert.equal(trace.style,'gray');
  assert.ok(trace.walls.some(wall=>wall.x1<.1 && wall.x2>10 && Math.abs(wall.y1-3)<.2));
  assert.deepEqual(trace.walls.slice(3),[
    {x1:4.85,y1:4.15,x2:4.85,y2:6.45},
    {x1:4.85,y1:6.45,x2:7.85,y2:6.45},
    {x1:7.85,y1:6.45,x2:7.85,y2:4.15},
    {x1:7.85,y1:4.15,x2:4.85,y2:4.15},
  ],'Apply the same inset on all four sides of the gray rock');
  assert.ok(trace.walls.every(wall=>!(wall.x1===0 && wall.x2===0),'Do not close the passage at the raster border'));
  assert.ok(trace.walls.every(wall=>Math.max(wall.x1,wall.x2)<12),'Discard detached specks');
  const shifted=traceWdmmWalls({data,width,height,bounds:{...bounds,x:20,y:10},map});
  assert.equal(shifted.walls[0].x1,trace.walls[0].x1+2,'Reflect the artwork placement');
  assert.equal(shifted.walls[0].y1,trace.walls[0].y1+1);
}

{
  const data=raster((x,y)=>{
    const wall=x>=20+(y%8===0 ? 1 : 0) && x<115-(y%7===0 ? 1 : 0) &&
      y>=20+(x%9===0 ? 1 : 0) && y<80-(x%11===0 ? 1 : 0) && x+y>=55;
    return wall ? [50,80,65,255] : [119,119,119,255];
  });
  const {walls}=traceWdmmWalls({data,width,height,bounds,map,insetFt:1});
  const axes=walls.filter(wall=>wall.x1===wall.x2 || wall.y1===wall.y2);
  assert.equal(walls.length,5,'Trace a beveled rectangle with one vertex per corner');
  assert.equal(axes.length,4,'Keep noisy straight sides horizontal or vertical and retain the bevel');
  assert.ok(axes.some(wall=>wall.y1===2.2 && wall.y2===2.2));
  assert.ok(axes.some(wall=>wall.x1===11.3 && wall.x2===11.3));
  assert.ok(axes.some(wall=>wall.y1===7.8 && wall.y2===7.8));
  assert.ok(axes.some(wall=>wall.x1===2.2 && wall.x2===2.2));
  const zero=traceWdmmWalls({data,width,height,bounds,map,insetFt:0}).walls;
  assert.ok(zero.some(wall=>wall.x1===11.5 && wall.x2===11.5));
  for (const [i,wall] of walls.entries()) {
    const next=walls[(i+1)%walls.length];
    assert.deepEqual([wall.x2,wall.y2],[next.x1,next.y1]);
  }
}

{
  const angle=.075, cosine=Math.cos(angle), sine=Math.sin(angle);
  const data=raster((x,y)=>{
    const across=(x-70)*cosine+(y-50)*sine, down=-(x-70)*sine+(y-50)*cosine;
    return Math.abs(across)<48 && Math.abs(down)<26 ? [48,83,63,255] : [119,119,119,255];
  });
  const settings={data,width,height,bounds,insetFt:0};
  const {walls}=traceWdmmWalls({...settings,map});
  const long=walls.filter(({x1,y1,x2,y2})=>Math.hypot(x2-x1,y2-y1)>4);
  assert.equal(long.length,4);
  assert.ok(long.every(({x1,y1,x2,y2})=>Math.min(Math.abs(x2-x1),Math.abs(y2-y1))>.2),'Keep the artwork’s slight rotation');
  const movedGrid={...map,offsetX:3.7,offsetY:-7,cellWidth:12,cellHeight:14};
  const shifted=traceWdmmWalls({...settings,map:movedGrid}).walls;
  const pixels=(walls,grid)=>walls.flatMap(({x1,y1,x2,y2})=>[
    x1*grid.cellWidth+grid.offsetX,y1*grid.cellHeight+grid.offsetY,x2*grid.cellWidth+grid.offsetX,y2*grid.cellHeight+grid.offsetY,
  ]);
  const expected=pixels(walls,map), actual=pixels(shifted,movedGrid);
  assert.equal(actual.length,expected.length);
  assert.ok(actual.every((value,i)=>Math.abs(value-expected[i])<.002),'Moving and resizing the game grid keeps the walls pinned to the artwork');
}

{
  const data=raster((x,y)=>{
    const grid=x>=20 && x<=120 && y>=20 && y<=80 && (x%20===0 || y%20===0);
    const outline=(x===23 || x===117) && y>=23 && y<=82 || (y===23 || y===82) && x>=23 && x<=117;
    const color=outline ? 25 : grid ? 155 : 255;
    return [color,color,color,255];
  });
  const settings={data,width,height,bounds,paperGrid:{x:0,y:0,width:10,height:10}};
  const {style,walls}=traceWdmmWalls({...settings,map});
  assert.equal(style,'printed');
  assert.ok(walls.some(wall=>Math.abs(wall.y1-2.3)<.06 && Math.abs(wall.y2-2.3)<.06),'Find the off-grid outline of a printed room');
  const moved=traceWdmmWalls({...settings,map:{...map,offsetY:3}}).walls;
  assert.ok(moved.some(wall=>Math.abs(wall.y1-2)<.06 && Math.abs(wall.y2-2)<.06),'Use the same printed wall after moving the grid');
}

{
  const data=raster((x,y)=>{
    const main=x>=10 && x<130 && y>=10 && y<90;
    const genuineVoid=x>=25 && x<45 && y>=34 && y<56;
    const falseInterior=x>=60 && x<85 && y>=34 && y<56;
    if (falseInterior) return [138+Math.floor((x-60)*.8),143+Math.floor((x-60)*.8),139+Math.floor((x-60)*.8),255];
    return !main || genuineVoid ? [105,105,105,255] : [56,85,64,255];
  });
  const result=traceWdmmWalls({data,width,height,bounds,map,insetFt:0,includeCleanup:true});
  const {walls,removed,candidates}=result.cleanup;
  assert.equal(result.walls.length,12,'The raw draft includes both interior contours');
  assert.equal(removed,1);
  assert.equal(walls.length,8);
  assert.equal(candidates.length,1,'Leave the matching gray void available for visual review');
  assert.deepEqual(candidates[0].box,[2.5,3.4,4.5,5.6]);
  const id=candidates[0].id, review={id:'this-draft',candidates};
  assert.deepEqual([...reviewedWallRemovals({version:1,reviewId:'this-draft',remove:[id]},review)],[id]);
  assert.throws(()=>reviewedWallRemovals({version:1,reviewId:'old-draft',remove:[id]},review),/match/);
  assert.throws(()=>reviewedWallRemovals({version:1,reviewId:'this-draft',remove:['gray-99']},review),/unknown/);
}

{
  const bend=[[4.5,10],[4.5,21.6],[24.5,20],[24.5,9]];
  const clean=straightenSmallWallKinks(bend,10,false);
  assert.equal(clean.straightened,1);
  assert.deepEqual(clean.points,[[4.5,10],[4.5,20.8],[24.5,20.8],[24.5,9]],'Square up the short bend on the artwork, off the grid');
  const diagonal=[[4.5,10],[4.5,27],[24.5,20],[24.5,9]];
  assert.deepEqual(straightenSmallWallKinks(diagonal,10,false).points,diagonal);
  const longTilt=[[4.5,10],[4.5,24],[84.5,20],[84.5,9]];
  assert.deepEqual(straightenSmallWallKinks(longTilt,10,false).points,longTilt,'Leave wall shifts larger than the cleanup tolerance');
}

{
  const segment={x1:0,y1:1,x2:10,y2:1};
  const existing={x1:0,y1:1,x2:2,y2:1};
  const door={x1:4,y1:1.1,x2:6,y2:1.1,state:'open'};
  const found=additionalTracedWalls([segment],[existing],[door]);
  assert.deepEqual(found,[{x1:2,y1:1,x2:3.5,y2:1},{x1:6.5,y1:1,x2:10,y2:1}]);
  assert.deepEqual(additionalTracedWalls([segment],[existing,...found],[door]),[]);
  assert.deepEqual(wallVertices({walls:[existing,{x1:2.00005,y1:1,x2:3,y2:1}]}),[{x:0,y:1},{x:2,y:1},{x:3,y:1}]);
}

console.log('WDMM tracing detects gray edges and printed floors, maps artwork placement, and preserves door openings.');
