import assert from 'node:assert/strict';
import {test} from 'node:test';
import {chance,forgetWalls,rockDots,roughWalls} from '../dist/pixel/terrain.mjs';

/** Where the corners of these shapes lie on the line between two squares, on the face that looks onto the floor. */
const seam=shapes=>new Set(shapes.flatMap(([geometry])=>{
  const at=geometry.attributes.position,found=[];
  for(let i=0;i<at.count;i++)if(Math.abs(at.getX(i)-1)<.001&&at.getZ(i)>.8&&at.getY(i)>0&&at.getY(i)<1.5)
    found.push([at.getX(i),at.getY(i),at.getZ(i)].map(n=>n.toFixed(3)).join());
  return found;
}));

test('Cave walls on neighbouring squares meet without a crack',()=>{
  const material={},mat={walls:[material],caps:[material]},floor=(x,z)=>z>0;
  const raise=x=>{forgetWalls();return seam(roughWalls([[x,0,1.75]],floor,mat,geometry=>geometry));};
  const left=raise(0),right=raise(1);
  assert.ok(left.size>4);
  assert.deepEqual([...left].sort(),[...right].sort());
});

test('A rock tile is the same dots every time, all from its six step ramp',()=>{
  const dots=rockDots(4,22,5);
  assert.equal(dots.length,128*128);
  assert.ok(dots.every(step=>Number.isInteger(step)&&step>=0&&step<6));
  assert.deepEqual(rockDots(4,22,5),dots);
});

test('What grows on a floor is the same each time it is built',()=>{
  assert.equal(chance(3,4,5),chance(3,4,5));
  for(let x=-20;x<20;x++)for(let z=-20;z<20;z++){const n=chance(x,z,1);assert.ok(n>=0&&n<1);}
});

test('No face is built where two walls of a height stand back to back',()=>{
  const material={},mat={walls:[material],caps:[{}]};
  const corners=blocks=>{forgetWalls();return roughWalls(blocks,()=>false,mat,geometry=>geometry)
    .find(([,made])=>made===material)[0].attributes.position.count;};
  assert.equal(corners([[0,0,1.75],[1,0,1.75]]),corners([[0,0,1.75]])*1.5);
});

test('Every corner of the rock says how far it is below its lip, for the moss',()=>{
  const wall={},cap={},mat={walls:[wall],caps:[cap]};forgetWalls();
  const shapes=roughWalls([[0,0,1.75]],(x,z)=>z>0,mat,geometry=>geometry);
  for(const [geometry,material] of shapes){
    const at=geometry.attributes.growthAt;
    assert.equal(at.count,geometry.attributes.position.count);
    for(let i=0;i<at.count;i++){
      assert.equal(at.getZ(i),1);
      assert.equal(at.getY(i),material===cap?1:0);
      assert.ok(at.getX(i)>-.001&&at.getX(i)<1.751);
    }
  }
});

test('Shelf fungus grows only out of faces that look onto the floor, and never on a kerb',()=>{
  const shelf=[{},{}],mat={walls:[{}],caps:[{}],brackets:shelf,bracketShare:1};
  const grown=(height,open)=>{forgetWalls();return roughWalls([[0,0,height]],open,mat,geometry=>geometry)
    .filter(([,material])=>shelf.includes(material));};
  const shapes=grown(1.75,(x,z)=>z>0);
  assert.ok(shapes.length);
  for(const [geometry] of shapes){geometry.computeBoundingBox();assert.ok(geometry.boundingBox.min.z>=.9&&geometry.boundingBox.max.y<1.3);}
  assert.equal(grown(1.75,()=>false).length,0);
  assert.equal(grown(.35,()=>true).length,0);
});

test('The painted rocks stand out of the face, the same on both sides of a square’s edge',()=>{
  const relief={face:new Float32Array(128*128),top:new Float32Array(128*128)};
  const dots=rockDots(4,22,5,relief.face);
  assert.equal(dots.length,relief.face.length);
  assert.ok(relief.face.every(n=>n>=0&&n<=1)&&Math.max(...relief.face)>.8&&relief.face.includes(0));
  const wall={},floor=(x,z)=>z>0;
  const face=(x,rock)=>{forgetWalls();const mat={walls:[wall],caps:[{}],...(rock&&{relief})};
    return roughWalls([[x,0,1.75]],floor,mat,geometry=>geometry).find(([,material])=>material===wall);};
  const reach=([geometry])=>{geometry.computeBoundingBox();return geometry.boundingBox.max.z;};
  const plain=reach(face(0,false)),rocky=reach(face(0,true));
  assert.ok(rocky>plain+.08,'it sticks out further than a flat face: '+(rocky-plain));
  assert.ok(rocky<1.35,'but not far enough to hide anybody: '+rocky);
  const left=seam([face(0,true)]),right=seam([face(1,true)]);
  assert.ok(left.size>4);
  assert.deepEqual([...left].sort(),[...right].sort());
});

test('A wall’s top and its face share their corners, so nothing shows through between them',()=>{
  const relief={face:new Float32Array(128*128),top:new Float32Array(128*128)};
  rockDots(4,22,5,relief.face);rockDots(6,19,11,relief.top);
  const wall={},cap={},mat={walls:[wall],caps:[cap],relief};forgetWalls();
  // With rock all round nothing is pushed sideways, so the edge of the top is easy to find.
  const shapes=roughWalls([[0,0,1.75]],()=>false,mat,geometry=>geometry);
  const corners=material=>{const at=shapes.find(([,made])=>made===material)[0].attributes.position;
    return Array.from({length:at.count},(_,i)=>[at.getX(i),at.getY(i),at.getZ(i)]);};
  const lip=corners(cap).filter(([,,z])=>Math.abs(z-1)<.001),face=corners(wall);
  assert.ok(lip.length>6);
  for(const [x,y,z] of lip)assert.ok(face.some(([a,b,c])=>Math.hypot(a-x,b-y,c-z)<1e-4),[x,y,z].join());
});

test('Small rocks lie along the foot of the faces that look onto the floor, and nowhere else',()=>{
  const loose={},mat={walls:[{}],caps:[{}],rubble:[loose]},blocks=[];
  for(let x=0;x<12;x++)blocks.push([x,0,1.75]);
  const made=open=>{forgetWalls();return roughWalls(blocks,open,mat,geometry=>geometry).find(([,material])=>material===loose)?.[0];};
  const rocks=made((x,z)=>z>0);
  rocks.computeBoundingBox();
  const {min,max}=rocks.boundingBox;
  assert.ok(max.y<.5,'low down: '+max.y);
  assert.ok(min.y>-.2&&min.z>.6,'and in front of the wall, not buried in it or under the floor');
  assert.ok(max.z>1.1&&max.z<1.65,'close against it: '+max.z);
  assert.equal(made(()=>false),undefined);
});
