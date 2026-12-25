import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.sessionStorage=globalThis.localStorage;
globalThis.document={addEventListener(){},removeEventListener(){},dispatchEvent(){},querySelector:()=>null,querySelectorAll:()=>[]};
const {makeActor,newBattle,previewMovement,exploreToken,jumpToken,ledgeDrops,dropDown,approachSpot,approachForInteract,canStand,canSee,changeAltitude}=await import('../dist/combat.mjs');
const {setup,fixed,natural}=await import('./spell-test-kit.mjs');
const {withinChestReach}=await import('../dist/world-interactions.mjs');
const {groundUnder,elevationLabel,settleHeights,standingHeight}=await import('../dist/elevation.mjs');
const {floorBandDeckAt,floorBandGroundAt}=await import('../dist/map-walls.mjs');
const {floorWalls,floorTerrain}=await import('../dist/dungeon-generator.mjs');
const {dropItems}=await import('../dist/item-exchange.mjs');
const {floorMap}=await import('../dist/floor-map.mjs');
const {decksOf,reliefOf}=await import('../dist/pixel/relief.mjs');
const {groundBlocksSight,squareLevels}=await import('../dist/sight-height.mjs');
const {sceneLightReader}=await import('../dist/adventure-lighting.mjs');

// A hall nine squares by seven. Ledges ten feet up at the west and east ends, and a bridge between them.
const cols=11,rows=9,grid=Array.from({length:rows},(_,z)=>Array.from({length:cols},(_,x)=>x&&z&&x<cols-1&&z<rows-1?'.':'#'));
const ledge=[];
for(let z=1;z<=7;z++)for(const x of [1,2,8,9])ledge.push({x,z,ft:10});
const floor={id:'bridge-test',cols,rows,grid,area:grid.map(line=>line.map(mark=>mark==='#'?-1:0)),doors:[],chests:[],foes:[],props:[],litter:[],
  rooms:[{index:0,x:0,z:0,w:cols,d:rows,type:'fight',name:'Test'}],start:[[5,1]],theme:'keep',
  platforms:[{kind:'floor',name:'the upper floor',room:0,cells:ledge},{kind:'bridge',name:'a bridge',room:0,cells:[3,4,5,6,7].map(x=>({x,z:4,ft:10}))}]};
const map=floorMap(floor,{module:'Delve',key:'delve-bridgetest'});
const walls=floorWalls(floor);
assert.equal(floorBandDeckAt(walls,5,4),10);
assert.equal(floorBandGroundAt(walls,5,4),null,'the ground under a bridge is still the ground');
assert.equal(decksOf(floor.platforms).get('5:4'),10);
assert.ok(!reliefOf(floor.platforms).has('5:4'),'and is drawn there');

const hero=(x,y,extra={})=>makeActor({id:'hero',name:'Hero',side:'party',hp:30,maxHp:30,speed:30,x,y,...extra});
const scene=(...actors)=>{
  const battle=newBattle();
  Object.assign(battle,{actors,wallData:structuredClone(walls),terrain:floorTerrain(floor)});
  settleHeights(battle);
  return battle;
};
const go=(battle,actor,x,y)=>exploreToken(battle,actor,x,y,map);

// From the floor, a bridge square means under it, and the way across is straight.
{
  const me=hero(5,2),battle=scene(me);
  go(battle,me,5,4);
  assert.ok(!me.onDeck);assert.equal(groundUnder(battle,me),0);
  go(battle,me,5,6);
  assert.deepEqual([me.x,me.y,groundUnder(battle,me)],[5,6,0]);
}
// From a ledge it means up on top, and you stay on it until you reach the other side.
{
  const me=hero(2,4),battle=scene(me);
  go(battle,me,5,4);
  assert.ok(me.onDeck);assert.equal(groundUnder(battle,me),10);assert.equal(elevationLabel(battle,me),'10 ft deck');
  go(battle,me,8,4);
  assert.ok(!me.onDeck);assert.equal(groundUnder(battle,me),10);
  // Nobody walks off the side of a bridge into thin air.
  go(battle,me,5,4);
  const path=previewMovement(battle,me,5,5,map);
  assert.ok(!path,'there is no stair down, so the floor is out of reach on foot: '+JSON.stringify(path));
  // Jumping down off it is another matter, and hurts.
  assert.ok(ledgeDrops(battle,me,map).some(to=>to.x===5&&to.y===5&&to.height===10));
  assert.ok(!ledgeDrops(battle,me,map).some(to=>to.y===4),'further along the bridge is not a drop');
  dropDown(battle,me,5,5,map);
  assert.deepEqual([me.x,me.y,Boolean(me.onDeck),groundUnder(battle,me)],[5,5,false,0]);
  assert.ok(me.hp<30,'ten feet is a fall');
}
// Under a bridge and on it are two squares: each can hold a creature, and neither bars the other.
{
  const me=hero(5,2),foe=makeActor({id:'foe',name:'Foe',side:'hostile',hp:20,maxHp:20,speed:30,x:5,y:4,onDeck:true});
  const battle=scene(me,foe);
  assert.equal(standingHeight(battle,foe),10);
  assert.equal(previewMovement(battle,me,5,6,map).cost,20,'straight underneath them');
  go(battle,me,5,4);
  assert.deepEqual([me.x,me.y,Boolean(me.onDeck),groundUnder(battle,me)],[5,4,false,0],'and stopping there, beneath their feet');
  assert.ok(!canStand(battle,hero(1,1,{id:'third'}),5,4,map),'that level is now taken');
  assert.ok(!canStand(battle,hero(1,1,{id:'third',onDeck:true}),5,4,map),'as is the one above');
  // The same from above: walk out along the bridge and stop over somebody.
  const over=hero(2,4),below=makeActor({id:'foe',name:'Foe',side:'hostile',hp:20,maxHp:20,speed:30,x:5,y:4});
  const other=scene(over,below);
  assert.equal(previewMovement(other,over,7,4,map).cost,25,'walking over them');
  go(other,over,5,4);
  assert.deepEqual([over.x,over.y,Boolean(over.onDeck)],[5,4,true]);
}
// Somebody flying well overhead is no obstacle either, and cannot come down on top of you.
{
  const me=hero(5,2),bird=makeActor({id:'bird',name:'Bird',side:'hostile',hp:20,maxHp:20,speed:30,flySpeed:60,x:5,y:2,altitudeFt:20});
  me.x=3;
  const battle=scene(me,bird);
  go(battle,me,5,2);
  assert.deepEqual([me.x,me.y],[5,2]);
  assert.throws(()=>changeAltitude(battle,bird,0,map),/in the way/);
  assert.equal(bird.altitudeFt,20);
  changeAltitude(battle,bird,10,map);
  assert.equal(bird.altitudeFt,10,'but can drop to just over their head');
}
// Spells are not flat: a burst, a lasting fog and a flyer each have a height.
{
  const table=()=>{
    const s=setup('phb|fireball',{targets:[{x:5,y:4},{x:5,y:4,onDeck:true}],caster:{x:5,y:7},random:fixed(natural(2))});
    Object.assign(s.battle,{wallData:structuredClone(walls),terrain:floorTerrain(floor)});
    settleHeights(s.battle);
    return s;
  };
  const hurt=s=>s.targets.map(target=>target.hp<200);
  let s=table();
  s.cast(undefined,{map,square:{x:5,y:4,onDeck:false}},3);
  assert.deepEqual(hurt(s),[true,false],'a fireball under the bridge spares whoever is on it');
  s=table();
  s.cast(undefined,{map,square:{x:5,y:4,onDeck:true}},3);
  assert.deepEqual(hurt(s),[false,true],'and one on the bridge spares whoever is under it');
  // Aimed where only a flyer is, it goes off at their height; aimed at the ground, it does not reach them.
  s=setup('phb|fireball',{targets:[{x:20,y:10,flySpeed:60,altitudeFt:30},{x:22,y:10}],random:fixed(natural(2))});
  s.cast(undefined,{square:{x:22,y:10}},3);
  assert.deepEqual(hurt(s),[false,true],'thirty feet up is out of a twenty foot burst');
  s=setup('phb|fireball',{targets:[{x:20,y:10,flySpeed:60,altitudeFt:30},{x:22,y:10}],random:fixed(natural(2))});
  s.cast(undefined,{square:{x:20,y:10}},3);
  assert.deepEqual(hurt(s),[true,false]);
  // Fog lying under the bridge does not hide those on it from each other.
  s=setup('phb|fog cloud',{targets:[{x:4,y:4,onDeck:true}],allies:[{x:6,y:4,onDeck:true},{x:4,y:5}],caster:{x:5,y:7}});
  Object.assign(s.battle,{wallData:structuredClone(walls),terrain:floorTerrain(floor)});
  settleHeights(s.battle);
  s.cast(undefined,{map,square:{x:5,y:4,onDeck:false}},1);
  const [up,down]=s.allies;
  assert.ok(canSee(s.battle,up,s.targets[0],map),'along the top, over the fog');
  assert.ok(!canSee(s.battle,down,{x:6,y:6},map),'while down in it nothing can be seen');
}
// A leap too short to reach the bridge goes under it.
{
  const me=hero(5,3),battle=scene(me);
  jumpToken(battle,me,5,5,map);
  assert.deepEqual([me.y,Boolean(me.onDeck),groundUnder(battle,me)],[5,false,0]);
  jumpToken(battle,me,5,4,map);
  assert.deepEqual([me.y,Boolean(me.onDeck)],[4,false]);
}
// What is dropped on a bridge stays on the bridge.
{
  const me=hero(2,4,{items:[{name:'Rope',quantity:1}]}),battle=scene(me);
  go(battle,me,5,4);
  dropItems(battle,me,{items:[{name:'Rope',quantity:1}],currency:{}});
  const bag=battle.markers.at(-1);
  assert.equal(bag.onDeck,true);
  settleHeights(battle);
  assert.equal(standingHeight(battle,bag),10);
  // Somebody on the floor who goes for it takes the long way up and along the bridge.
  const other=hero(5,6,{id:'other',name:'Other'});
  battle.actors=[other];
  const inReach=who=>withinChestReach(battle,who,bag,map);
  assert.ok(!inReach(other),'standing under it is not enough');
  Object.assign(me,{x:2,y:6});
  delete me.onDeck;
  Object.assign(other,{x:2,y:6});
  settleHeights(battle);
  assert.ok(approachSpot(battle,other,map,inReach)?.onDeck,'the spot to reach it from is up on the bridge');
  approachForInteract(battle,other,map,inReach);
  assert.ok(other.onDeck&&inReach(other),'and walking there arrives: '+[other.x,other.y,other.onDeck]);
}
// A bridge hides what is on the other side of it, and nothing beside it.
{
  const battle=scene(),under={x:4,y:4},on={x:6,y:4,onDeck:true},floorNear={x:5,y:6};
  assert.ok(groundBlocksSight(battle,map,under,on),'someone underneath cannot see up through the planks');
  assert.ok(groundBlocksSight(battle,map,on,under),'nor be seen through them');
  assert.ok(!groundBlocksSight(battle,map,on,floorNear),'off to the side is in plain view');
  assert.ok(!groundBlocksSight(battle,map,floorNear,on));
  assert.ok(!groundBlocksSight(battle,map,{x:5,y:2},{x:5,y:6}),'and one can look straight through underneath');
  assert.ok(!groundBlocksSight(battle,map,{x:3,y:4,onDeck:true},on),'and along the bridge');
  assert.deepEqual(squareLevels(battle,map,5,4).map(level=>Boolean(level.onDeck)),[false,true]);
  assert.equal(squareLevels(battle,map,5,5).length,1);
}
// Torchlight goes where sight goes.
{
  const lantern=[{id:'lantern',name:'Lantern',expires:1e9,bright:20,dim:30,radius:20}];
  const level=(carrier,square)=>{
    const battle=scene(carrier);
    battle.wallData.sceneLighting={mode:'authored',ambient:'dark',regions:{},sources:[]};
    return sceneLightReader(battle,map)(square);
  };
  const holding=(x,y,extra)=>hero(x,y,{spellLights:[{bright:20,dim:40,color:'#fff',expires:1e9}],...extra});
  // Under the bridge the floor is lit; up on the planks it is not.
  const below=holding(4,4);
  assert.equal(level(below,{x:6,y:4}),'bright');
  assert.equal(level(below,{x:6,y:4,onDeck:true}),'dark');
  // And the other way about for a lantern carried over.
  const above=holding(4,4,{onDeck:true});
  assert.equal(level(above,{x:6,y:4,onDeck:true}),'bright');
  assert.equal(level(above,{x:6,y:4}),'dark','the planks shade what is under them');
  assert.equal(level(above,{x:5,y:6}),'bright','but not the open floor beside them');
  // Far below, a small light does not reach: ten feet up is ten feet away.
  const candle=hero(5,7,{spellLights:[{bright:5,dim:5,color:'#fff',expires:1e9}]});
  assert.equal(level(candle,{x:5,y:6}),'bright');
  assert.equal(level(candle,{x:5,y:6,altitudeFt:10}),'dark','a five-foot light does not reach ten feet up');
}
// A wall stands on the ground it crosses, up a ledge or down one; a burst stays at the height it went off.
{
  const {areaLift,liftReaches,zoneFills}=await import('../dist/area-height.mjs');
  const {newBattle}=await import('../dist/combat.mjs');
  const battle=newBattle(),flat={key:'slope',cols:20,rows:5,pixel:{}};
  battle.wallData={floorBands:[{id:'ledge',name:'Ledge',groundFt:20,cells:['8:2','9:2']}]};
  const low={x:2,y:2},high={x:8,y:2};
  const wall=areaLift(battle,flat,low,{shape:'wall',height:15},5),ball=areaLift(battle,flat,low,{shape:'sphere',radius:15},15);
  assert.ok(liftReaches(battle,flat,low,wall,high),'a wall climbs the ledge it crosses');
  assert.ok(!liftReaches(battle,flat,low,ball,high),'a burst down below does not');
  assert.ok(liftReaches(battle,flat,high,areaLift(battle,flat,high,{shape:'wall',height:15},5),low),'and a wall drawn off a ledge runs on along the floor');
  assert.ok(!liftReaches(battle,flat,low,wall,{x:5,y:2,altitudeFt:30}),'but it is only so tall');
  assert.ok(zoneFills(battle,flat,{lift:wall},high,25),'and it blocks sight up there too');
  const {eruptionReaches}=await import('../dist/area-height.mjs');
  assert.ok(eruptionReaches(battle,flat,low,high),'a floor that erupts does so on the ledge too');
  assert.ok(!eruptionReaches(battle,flat,low,{x:5,y:2,altitudeFt:15}),'and misses whoever flies well over it');
}
// Nor does the floor under a bridge erupt up through its planks.
{
  const {eruptionReaches}=await import('../dist/area-height.mjs'),battle=scene();
  assert.ok(eruptionReaches(battle,map,{x:5,y:4},{x:5,y:4}));
  assert.ok(!eruptionReaches(battle,map,{x:5,y:4},{x:5,y:4,onDeck:true}));
}
console.log('bridges ok');
