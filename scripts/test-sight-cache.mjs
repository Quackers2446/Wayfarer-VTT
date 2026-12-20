import assert from 'node:assert/strict';
import {newBattle,makeActor} from '../dist/combat.mjs';
import {visionData} from '../dist/dynamic-fog.mjs';
import {computeStatePatch,applyStatePatch} from '../dist/state-patch.mjs';

const map={key:'sight',cols:10,rows:5,width:500,height:250,size:50,offsetX:0,offsetY:0,regions:[]};
const hero=makeActor({id:'hero',name:'Hero',side:'party',x:1,y:2,hp:10,maxHp:10,ac:10,attacks:[]});
const door={x1:4,y1:0,x2:4,y2:5,state:'closed',blocksVision:true,blocksMovement:true};
const battle={...newBattle(),actors:[hero],wallData:{manual:true,walls:[],doors:[door]}};

// The cached answer must follow a door that changes in place.
const shut=visionData(battle,map);
assert.equal(shut.all.has('7:2'),false);
assert.equal(visionData(battle,map),shut,'nothing changed, so the cached view is reused');
battle.wallData.doors[0].state='open';
assert.equal(visionData(battle,map).all.has('7:2'),true,'opening the door reveals the far side');
battle.wallData.doors[0].state='closed';
assert.equal(visionData(battle,map).all.has('7:2'),false,'closing it hides the far side again');

// A fresh copy of the battle reuses the wall segments only while the walls still match.
const same=visionData(structuredClone(battle),map);
assert.equal(same.segments,visionData(battle,map).segments);
const opened=structuredClone(battle);opened.wallData.doors[0].state='open';
assert.notEqual(visionData(opened,map).segments,same.segments);
assert.equal(visionData(opened,map).all.has('7:2'),true);

// Picking something up is sent as a patch rather than the whole table.
const before={room:{},currentMap:{key:map.key},battle:{...structuredClone(battle),markers:[{id:'loot'}]}};
const after=structuredClone(before);
after.battle.actors[0].items=[{name:'Potion',quantity:1}];
after.battle.actors[0].currency={gp:5};
after.battle.markers[0].looted=true;
const patch=computeStatePatch(before,after);
assert.ok(patch);
assert.deepEqual(applyStatePatch(structuredClone(before),patch),after);
console.log('sight caches follow walls and doors; loot travels as a patch');
