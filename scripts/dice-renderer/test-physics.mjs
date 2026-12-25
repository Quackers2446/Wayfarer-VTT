import assert from 'node:assert/strict';
import {simulateThrow} from './scene.mjs';
import {prepareThrow} from './dice-physics.mjs';
import {multiplyQuaternion,rotateVector} from '../../dist/dice-geometry.mjs';
let seed=12345;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const values=[4,6,8,10,12,20].flatMap(faces=>Array.from({length:faces},(_,i)=>({faces,value:i+1,group:0})));
for(const value of values) {
  const {dice,frames}=simulateThrow([value],{random});const die=dice[0];
  const orientation=multiplyQuaternion(frames.at(-1)[0].slice(3),die.numbering);
  const faces=die.faces===4 ? die.model.vertices.map((v,i)=>({value:i+1,normal:v})) : die.model.faces;
  const upper=faces.map(face=>({value:face.value,height:rotateVector(orientation,face.normal)[1]})).sort((a,b)=>b.height-a.height)[0];
  assert.equal(upper.value,value.value);assert.ok(upper.height>.95);
  assert.ok(frames.some((frame,i)=>i && frame[0][1]>frames[i-1][0][1]),'The solid must physically bounce');
  assert.ok(frames.every(frame=>frame[0].every(Number.isFinite)));
}
const mixed=[{faces:20,value:1,group:0,discarded:true},{faces:20,value:20,group:0},{faces:6,value:4,group:1},{faces:10,value:9,group:1}];
const before=JSON.stringify(mixed),{dice}=simulateThrow(mixed,{width:374,height:180,random});
assert.equal(JSON.stringify(mixed),before,'Presentation cannot modify recorded dice');
for(const die of dice) {
 const q=multiplyQuaternion(die.body.quaternion.toArray(),die.numbering);
 const upper=die.model.faces.map(face=>({value:face.value,height:rotateVector(q,face.normal)[1]})).sort((a,b)=>b.height-a.height)[0];
 assert.equal(upper.value,die.value);
 assert.ok(die.body.position.y>=0);
}
const transfer=prepareThrow(mixed,{random});
const packed=structuredClone(transfer,{transfer:[transfer.samples.buffer]});
assert.equal(transfer.samples.byteLength,0,'Worker frames are transferred without another copy');
assert.deepEqual(packed.dice.map(({faces,value,discarded})=>({faces,value,discarded})),mixed.map(({faces,value,discarded})=>({faces,value,discarded})));
assert.equal(packed.samples.length,271*mixed.length*7);
console.log('All d4, d6, d8, d10, d12 and d20 results settle correctly; mixed dice and advantage preserve their original results.');

// Onto a board's floor: a corridor with walls, thrown each of the ways the board can ask for.
const walls=[[-1,0],[1,0],[-1,1],[1,1],[-1,2],[1,2],[0,-1],[-1,-1],[1,-1],[0,3]];
for(const size of [.62,1.4]) for(const lane of [0,.85]) for(let run=0;run<6;run++) {
  const thrown=[{faces:20,value:run+3,group:0},{faces:12,value:run+1,group:0},{faces:6,value:run+1,group:0}];
  const {dice,frames}=simulateThrow(thrown,{random,room:{walls,dir:[0,1],up:[0,-1],size,lane,push:1.5}});
  dice.forEach((die,i)=>{
    const q=multiplyQuaternion(frames.at(-1)[i].slice(3),die.numbering);
    const upper=die.model.faces.map(face=>({value:face.value,height:rotateVector(q,face.normal)[1]})).sort((a,b)=>b.height-a.height)[0];
    assert.equal(upper.value,die.value,'The number facing up on the floor is the recorded one');
    const [x,,z]=frames.at(-1)[i];
    assert.ok(walls.every(([wx,wz])=>Math.abs(x-wx)>=.5||Math.abs(z-wz)>=.5),'A die never comes to rest inside a wall: '+[x,z]);
    for(let j=0;j<i;j++) assert.ok(Math.hypot(x-frames.at(-1)[j][0],z-frames.at(-1)[j][2])>die.radius,'Dice do not come to rest inside each other');
  });
}
console.log('Floor throws keep their results, stay out of walls and come to rest apart.');
