import assert from 'node:assert/strict';
import {approachSpot,distanceFt,makeActor,newBattle} from '../dist/combat.mjs';

const map={key:'room',cols:12,rows:5,width:600,height:250,size:50,offsetX:0,offsetY:0,regions:[]};
const hero=makeActor({id:'hero',name:'Hero',side:'party',x:1,y:2,hp:10,maxHp:10,ac:10,attacks:[]});
const host=makeActor({id:'host',name:'Host',side:'neutral',x:9,y:2,hp:10,maxHp:10,ac:10,attacks:[]});
const battle={...newBattle(),actors:[hero,host]};
const near=actor=>distanceFt(actor,host)<=10;

const spot=approachSpot(battle,hero,map,near);
assert.ok(spot&&near(spot),'finds somewhere within talking range');
assert.notDeepEqual([spot.x,spot.y],[host.x,host.y],'never on top of the speaker');
assert.deepEqual([hero.x,hero.y],[1,2],'asking does not move anyone');
assert.equal(approachSpot(battle,hero,map,()=>false),null,'no spot when nowhere satisfies the check');
console.log('approachSpot picks a free square in range without moving the character');
