import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.sessionStorage=globalThis.localStorage;
globalThis.document={addEventListener(){},removeEventListener(){},dispatchEvent(){},querySelector:()=>null,querySelectorAll:()=>[]};
const {makeActor,newBattle,canStand,previewMovement,startInitiative}=await import('../dist/combat.mjs');
const {inWater}=await import('../dist/maneuvers.mjs');
const {paintGround}=await import('../dist/ground.mjs');

// A bank, a channel two squares wide, a far bank; a ford at the bottom of the map.
const map={key:'pond',cols:8,rows:8,grid:{size:50,cols:8,rows:8},regions:[]};
const water=rows=>Object.fromEntries(rows.flatMap(z=>[[`3:${z}`,'deep'],[`4:${z}`,'deep']]));
const creature=extra=>makeActor({id:'a',name:'Swimmer',side:'party',hp:20,maxHp:20,speed:30,x:2,y:1,...extra});
const scene=(actor,rows=[0,1,2,3,4,5,6,7])=>Object.assign(newBattle(),{actors:[actor],terrain:water(rows)});

// People and beasts swim; a construct sinks and stays on the bank.
for(const creatureType of ['humanoid','beast','monstrosity','undead']){
  const actor=creature({creatureType}),battle=scene(actor);
  assert.ok(canStand(battle,actor,3,1,map),creatureType+' can swim');
  assert.ok(previewMovement(battle,actor,5,1,map),creatureType+' can cross');
}
const golem=creature({creatureType:'construct'});
assert.ok(!canStand(scene(golem),golem,3,1,map));
assert.equal(previewMovement(scene(golem),golem,5,1,map),null);

// Swimming costs double, unless water is home.
for(const [extra,cost] of [[{},25],[{swimSpeed:30},15]]){
  const actor=creature(extra),battle=scene(actor);
  battle.actors.push(makeActor({id:'foe',name:'Foe',side:'hostile',hp:20,maxHp:20,speed:30,x:7,y:7}));
  startInitiative(battle,()=>.5);
  battle.turn=battle.order.indexOf(actor.id);
  assert.equal(previewMovement(battle,actor,5,1,map).cost,cost);
}

// Out of a fight a square of water is as much work as six of land: round a short way, straight over when the way round is long.
const wade=(battle,route)=>route.path.some(step=>battle.terrain[step.x+':'+step.y]==='deep');
const near=creature({y:5}),round=scene(near,[0,1,2,3,4,5]);
assert.ok(!wade(round,previewMovement(round,near,5,5,map)),'round by the ford');
const tall={...map,key:'long-pond',rows:16,grid:{size:50,cols:8,rows:16}};
const far=creature(),long=scene(far,[...Array(15).keys()]);
assert.ok(wade(long,previewMovement(long,far,5,1,tall)),'straight across');
// Eleven squares of land against two of water and one of land (thirteen squares' work): still worth going round.
const mid=creature(),lake=scene(mid,[0,1,2,3,4,5]);
assert.ok(!wade(lake,previewMovement(lake,mid,5,1,map)),'a long way round still beats a swim');
// Water is no work to a natural swimmer, and nothing to one overhead.
for(const extra of [{swimSpeed:30},{flySpeed:30,altitudeFt:10}]){
  const actor=creature(extra),battle=scene(actor,[0,1,2,3,4,5,6]);
  assert.equal(previewMovement(battle,actor,5,1,map).cost,15);
}

// The other kinds of ground: brush is gone round, a road is followed, and fire is stepped clear of.
const walker=creature({x:0,y:3}),field=Object.assign(newBattle(),{actors:[walker],terrain:{}});
const cross=board=>previewMovement(field,walker,7,3,board).path;
assert.ok(cross(map).every(step=>step.y===3),'open ground is crossed straight');
field.terrain=Object.fromEntries([2,3,4,5].map(x=>[x+':3','difficult']));
assert.ok(cross(map).every(step=>!field.terrain[step.x+':'+step.y]),'round the brush');
field.terrain={};
paintGround('lane',{road:[...Array(8).keys()].map(x=>x+':2')});
assert.ok(cross({...map,key:'lane'}).filter(step=>step.y===2).length>=5,'along the road');
field.surfaces=[{kind:'fire',cells:['3:3','4:3'],expires:60,sceneKey:'pond'}];
assert.ok(cross(map).every(step=>!field.surfaces[0].cells.includes(step.x+':'+step.y)),'clear of the fire');

// Deep water is around a swimmer and under a flyer.
const wet=creature({x:3}),dry=creature({x:3,altitudeFt:10});
assert.ok(inWater(scene(wet),wet,map));
assert.ok(!inWater(scene(dry),dry,map));
console.log('swimming ok');
