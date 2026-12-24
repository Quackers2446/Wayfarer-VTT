import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.sessionStorage=globalThis.localStorage;
globalThis.document={addEventListener(){},removeEventListener(){},dispatchEvent(){},querySelector:()=>null,querySelectorAll:()=>[]};
const {makeActor,newBattle,previewMovement,exploreToken,jumpToken,ledgeDrops,dropDown,approachSpot,approachForInteract}=await import('../dist/combat.mjs');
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
// Whoever holds the bridge does not bar the way underneath, but two never share a square.
{
  const me=hero(5,2),foe=makeActor({id:'foe',name:'Foe',side:'hostile',hp:20,maxHp:20,speed:30,x:5,y:4,onDeck:true});
  const battle=scene(me,foe);
  assert.equal(standingHeight(battle,foe),10);
  const path=previewMovement(battle,me,5,6,map);
  assert.equal(path.cost,20,'straight underneath them');
  assert.ok(!previewMovement(battle,me,5,4,map),'but not stopping beneath their feet');
  // The same foe on the floor under the bridge is very much in the way of that square.
  delete foe.onDeck;settleHeights(battle);
  assert.ok(previewMovement(battle,me,5,6,map).cost>=20);
  const over=hero(2,4),below=scene(over,foe);
  assert.equal(previewMovement(below,over,7,4,map).cost,25,'and can be walked over');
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
console.log('bridges ok');
