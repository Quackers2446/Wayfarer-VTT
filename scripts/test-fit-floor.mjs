import test from 'node:test';
import assert from 'node:assert/strict';
import {fitFloor} from '../dist/pixel/authored-floor.mjs';

const area=pieces=>(pieces??[]).reduce((sum,[,,w,d])=>sum+w*d,0);
const open=(x,z)=>x>=1&&x<=6&&z>=1&&z<=4;
const wall=(x1,y1,x2,y2)=>({x1,y1,x2,y2});

test('A slanted wall trims what pokes past it and fills the wedge short of it',()=>{
  // The listed squares end at x=7; the right-hand wall slants from 6.4 out to 7.6.
  const fit=fitFloor(open,10,6,[wall(1,1,6.4,1),wall(6.4,1,7.6,5),wall(7.6,5,1,5),wall(1,5,1,1)]);
  assert.ok(area(fit.get(1*10+6))<.8,'the top corner square is cut back');
  assert.ok(area(fit.get(4*10+6))>1.2,'the bottom square grows into the wedge');
  assert.equal(area(fit.get(2*10+3)),1,'a square in the open is untouched');
  for(const pieces of fit.values())for(const [x,z,w,d] of pieces){
    assert.ok(x>=.9&&z>=.9&&z+d<=5.1,'nothing crosses the straight walls');
    assert.ok(x+w<=6.4+1.2*((z+d-1)/4)+.2,'nothing crosses the slanted wall');
  }
});

test('A square split by a wall shows each side only with its own room, and slivers are dropped',()=>{
  const two=(x,z)=>x>=0&&x<=7&&z>=0&&z<=2;
  const fit=fitFloor(two,8,3,[wall(3.7,0,3.7,3)]);
  for(const [square,pieces] of fit){
    const left=square%8<=3;
    for(const [x,,w] of pieces)assert.ok(left?x+w<=3.8:x>=3.6,'square '+square+' stays on its side');
  }
  // One column of squares mostly beyond the outer wall is not a room.
  const sliver=fitFloor(open,10,6,[wall(1,1,6.3,1),wall(6.3,1,6.3,5),wall(6.3,5,1,5),wall(1,5,1,1)]);
  assert.ok(area(sliver.get(2*10+6))<=.4);
});
