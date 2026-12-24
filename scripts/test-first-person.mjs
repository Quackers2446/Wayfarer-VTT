import assert from 'node:assert/strict';
import {QUARTER,bearing,cardinal,forward,lineClear,openFacing,turnedStep,walkEye} from '../dist/pixel/eyes-math.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' is not '+b);

// Compass: north is -z, east is +x.
close(forward(0).z,-1);close(forward(QUARTER).x,1);
assert.deepEqual([0,QUARTER,2*QUARTER,3*QUARTER,-QUARTER,8.2*QUARTER].map(cardinal),[0,1,2,3,3,0]);

// "Ahead", "back", "left" and "right" become grid steps for the way being faced.
const walks=[[0,-1],[0,1],[-1,0],[1,0]];
assert.deepEqual(walks.map(step=>turnedStep(step,0)),walks);
assert.deepEqual(walks.map(step=>turnedStep(step,QUARTER)),[[1,0],[-1,0],[0,-1],[0,1]]);
assert.deepEqual(walks.map(step=>turnedStep(step,2*QUARTER)),[[0,1],[0,-1],[1,0],[-1,0]]);
assert.deepEqual(walks.map(step=>turnedStep(step,-QUARTER)),[[-1,0],[1,0],[0,1],[0,-1]]);

close(bearing({x:0,z:0},{x:0,z:-3},0),0);
close(bearing({x:0,z:0},{x:3,z:0},0),QUARTER);
close(bearing({x:0,z:0},{x:-3,z:0},0),-QUARTER);
close(bearing({x:0,z:0},{x:0,z:-3},3*QUARTER),QUARTER);

const grid=['#######',
            '#.....#',
            '#..#..#',
            '#.....#',
            '#######'];
assert.equal(openFacing(grid,1,1),QUARTER,'looks east down the long wall');
assert.equal(openFacing(grid,5,1),3*QUARTER,'looks back west');

const at=(x,z)=>({x:x+.5,z:z+.5});
assert.ok(lineClear(grid,at(1,1),at(5,1)));
assert.ok(!lineClear(grid,at(1,2),at(5,2)),'the pillar is in the way');
assert.ok(lineClear(grid,at(1,2),at(3,2)),'the pillar itself can be seen');
assert.ok(!lineClear(grid,at(1,1),at(5,1),[{x1:3,y1:1,x2:3,y2:3}]),'a shut door blocks');
assert.ok(lineClear(grid,at(1,1),at(2,1),[{x1:3,y1:1,x2:3,y2:3}]),'a door further on does not');

// A held key: a step every 205ms at 60 frames a second is one even pace, whatever the figure is doing.
{
  let eye=walkEye(null,{x:.5,z:.5},{x:.5,z:.5},0),square=0,since=.205,last=eye.x;
  const paces=[];
  for(let frame=0;frame<120;frame++){
    if(since>=.205-1e-9&&square<6){square++;since=0;}
    // The figure is nowhere near even: it is given as standing still, to show it is not followed.
    eye=walkEye(eye,{x:square+.5,z:.5},{x:.5,z:.5},1/60);
    since+=1/60;paces.push((eye.x-last)*60);last=eye.x;
  }
  close(eye.x,6.5);
  const walking=paces.slice(15,55);
  assert.ok(Math.min(...walking)>3.5&&Math.max(...walking)<6,'even pace, got '+Math.min(...walking)+' to '+Math.max(...walking));
  assert.ok(paces.every(pace=>pace>=-1e-9),'never backwards');
}
// A frame that comes late does not throw the eyes a whole square.
assert.ok(walkEye(walkEye(null,at(0,0),at(0,0),0),at(1,0),at(0,0),.2).x<at(0,0).x+.3);
// A walk round a corner to somewhere further off stays with the figure.
assert.deepEqual([walkEye(walkEye(null,at(0,0),at(0,0),0),at(3,2),at(1,0),.016)].map(({x,z})=>({x,z})),[at(1,0)]);

console.log('First-person view maths: ok');
