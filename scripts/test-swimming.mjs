import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.sessionStorage=globalThis.localStorage;
globalThis.document={addEventListener(){},removeEventListener(){},dispatchEvent(){},querySelector:()=>null,querySelectorAll:()=>[]};
const {makeActor,newBattle,canStand,previewMovement,startInitiative}=await import('../dist/combat.mjs');
const {inWater}=await import('../dist/maneuvers.mjs');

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

// Out of a fight, a short walk round beats a swim; a long one does not.
const near=creature({y:5}),round=scene(near,[0,1,2,3,4,5]);
assert.ok(previewMovement(round,near,5,5,map).path.every(step=>!round.terrain[step.x+':'+step.y]),'round by the ford');
const far=creature(),long=scene(far,[0,1,2,3,4,5,6]);
assert.ok(previewMovement(long,far,5,1,map).path.some(step=>long.terrain[step.x+':'+step.y]==='deep'),'straight across');

// Deep water is around a swimmer and under a flyer.
const wet=creature({x:3}),dry=creature({x:3,altitudeFt:10});
assert.ok(inWater(scene(wet),wet,map));
assert.ok(!inWater(scene(dry),dry,map));
console.log('swimming ok');
