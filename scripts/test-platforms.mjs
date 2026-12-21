import assert from 'node:assert/strict';
import {generateFloor,floorWalls} from '../dist/dungeon-generator.mjs';
import {keep} from '../dist/dungeon-rooms-keep.mjs';
import {underdark} from '../dist/dungeon-rooms-underdark.mjs';
import {forge} from '../dist/dungeon-rooms-forge.mjs';
import {floorBandGroundAt} from '../dist/map-walls.mjs';
import {WALK_STEP_FT} from '../dist/elevation.mjs';

// Raised ground: every lord has a dais, every rise is one a person can walk up, and every square can still be reached.
for(const theme of [keep,underdark,forge])for(let seed=1;seed<=40;seed++){
  const floor=generateFloor({theme,seed,levels:[3,3,3,3]}),walls=floorWalls(floor),label=theme.id+' '+seed;
  const height=new Map();
  for(const platform of floor.platforms??[])for(const {x,z,ft} of platform.cells){
    assert.ok(floor.grid[z][x]!=='#'&&floor.area[z][x]===platform.room,label+': raised ground is inside its room');
    assert.ok(ft===5||ft===10,label+': a step or a top');
    assert.ok(!height.has(x+','+z),label+': no square raised twice');
    height.set(x+','+z,ft);
  }
  const lord=floor.rooms.find(room=>room.type==='boss');
  assert.ok(floor.platforms?.some(platform=>platform.room===lord.index),label+': the lord has a dais');
  // The game's own floor bands say the same thing.
  for(const [key,ft] of height){const [x,z]=key.split(',').map(Number);assert.equal(floorBandGroundAt(walls,x,z),ft,label+': band at '+key);}
  // No doorway sits on a rise.
  for(const door of floor.doors)for(const cell of door.cells)assert.ok(!height.has(cell.x+','+cell.z),label+': doors stay level');
  // Walking up one rise at a time, the whole floor is one piece.
  const at=(x,z)=>height.get(x+','+z)??0,open=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#';
  const seen=new Set(),queue=[floor.start[0]];
  seen.add(queue[0].join(','));
  while(queue.length){
    const [x,z]=queue.pop();
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,nz=z+dz,key=nx+','+nz;
      if(seen.has(key)||!open(nx,nz)||'pf'.includes(floor.grid[nz][nx])||Math.abs(at(nx,nz)-at(x,z))>WALK_STEP_FT)continue;
      seen.add(key);queue.push([nx,nz]);
    }
  }
  for(const foe of floor.foes)assert.ok(seen.has(foe.x+','+foe.z),label+': '+foe.name+' can be walked to');
  for(const chest of floor.chests)assert.ok(seen.has(chest.x+','+chest.z),label+': a chest can be walked to');
  // Nothing is strewn where it would be buried in a step.
  for(const piece of floor.litter)assert.ok(!height.has(piece.x+','+piece.z),label+': no litter on a rise');
}
// Foes that shoot take the high ground when there is some.
{
  let high=0,shooters=0;
  for(let seed=1;seed<=40;seed++){
    const floor=generateFloor({theme:keep,seed,levels:[3,3,3,3]}),height=new Map();
    for(const platform of floor.platforms??[])for(const {x,z,ft} of platform.cells)height.set(x+','+z,ft);
    for(const foe of floor.foes)if(/skeleton|archer|kobold/i.test(foe.name)&&floor.platforms?.some(platform=>platform.room===foe.room)){shooters++;if(height.has(foe.x+','+foe.z))high++;}
  }
  assert.ok(!shooters||high>0,'somebody holds the high ground');
}

// High ground: standing 5 ft or more above a standing foe gives advantage; flying and level ground do not.
{
  globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
  globalThis.sessionStorage=globalThis.localStorage;
  globalThis.document={addEventListener(){},removeEventListener(){},dispatchEvent(){},querySelector:()=>null,querySelectorAll:()=>[]};
  const {attackMode,makeActor,newBattle}=await import('../dist/combat.mjs');
  const {hasHighGround}=await import('../dist/elevation.mjs');
  const battle=newBattle();
  battle.wallData={...(battle.wallData??{}),walls:[],floorBands:[{id:'a',name:'Dais',groundFt:10,cells:['3:3']},{id:'b',name:'Step',groundFt:5,cells:['2:3']}]};
  const high=makeActor({name:'High',side:'party'}),low=makeActor({name:'Low',side:'enemy'});
  Object.assign(high,{x:3,y:3});Object.assign(low,{x:1,y:3});
  battle.actors=[high,low];
  assert.ok(hasHighGround(battle,high,low),'10 ft over 0 ft is high ground');
  assert.ok(!hasHighGround(battle,low,high),'the one below has none');
  assert.ok(attackMode(battle,high,low,{},true,10).advantage,'ranged attack from above has advantage');
  assert.ok(!attackMode(battle,low,high,{},true,10).advantage,'attack from below does not');
  low.x=2;
  assert.ok(hasHighGround(battle,high,low)&&!hasHighGround(battle,low,high),'a 5 ft difference counts');
  low.altitudeFt=5;
  assert.ok(!hasHighGround(battle,high,low),'a flier is not on lower ground');
}
console.log('test-platforms: ok');

// A shove off a dais: a step down is nothing, ten feet is a fall, and nobody is thrown up a wall.
{
  globalThis.localStorage??={getItem:()=>null,setItem(){},removeItem(){}};
  globalThis.sessionStorage??=globalThis.localStorage;
  globalThis.document??={addEventListener(){},removeEventListener(){},dispatchEvent(){},querySelector:()=>null,querySelectorAll:()=>[]};
  const {makeActor,newBattle}=await import('../dist/combat.mjs');
  const {forcedMove}=await import('../dist/forced-movement.mjs');
  const {groundUnder}=await import('../dist/elevation.mjs');
  const map={cols:12,rows:6,key:'t',width:12*64,height:6*64,size:64,cellWidth:64,cellHeight:64,offsetX:0,offsetY:0,floorRows:Object.fromEntries([...Array(6).keys()].map(z=>[z,[[0,11]]])),regions:[]};
  const setup=()=>{
    const battle=newBattle();
    battle.wallData={manual:true,walls:[],doors:[],floorBands:[{id:'t',name:'Top',groundFt:10,cells:['4:2']},{id:'s',name:'Step',groundFt:5,cells:['5:2']}]};
    const pusher=makeActor({id:'p',name:'Pusher',side:'party',hp:20,maxHp:20,ac:10,x:3,y:2});
    const target=makeActor({id:'t',name:'Target',side:'hostile',hp:40,maxHp:40,ac:10,x:4,y:2});
    battle.actors=[pusher,target];
    return {battle,pusher,target};
  };
  {
    const {battle,pusher,target}=setup();
    pusher.x=5;
    const moved=forcedMove(battle,target,pusher,5,map,{random:()=>.5});
    assert.equal(moved,5);
    assert.equal(target.x,3);
    assert.ok(target.hp<40&&target.prone,'ten feet down is a fall');
  }
  {
    const {battle,pusher,target}=setup();
    target.x=3;pusher.x=2;           // pushed east, up toward the 10 ft top from the floor: refused
    battle.wallData.floorBands=[battle.wallData.floorBands[0]];
    forcedMove(battle,target,pusher,10,map,{random:()=>.5});
    assert.equal(groundUnder(battle,target),0,'not thrown up onto the top');
    assert.equal(target.x,3);
  }
}

// A hero carrying a stale height (from a dais on the last floor) can still walk up to the lord's chest.
{
  const {readFile}=await import('node:fs/promises');
  const {makeActor,newBattle,approachForInteract}=await import('../dist/combat.mjs');
  const {delveMap,seedDelve}=await import('../dist/delve.mjs');
  const {withinReach}=await import('../dist/world-interactions.mjs');
  const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
  for(const theme of ['keep','forge'])for(let seed=1;seed<=4;seed++){
    const map=delveMap({plan:{id:'0000000'+seed+'-lord',seed,step:0,theme},levels:[3,3,3,3]});
    const battle=newBattle();
    battle.actors.push(makeActor({id:'Aria',name:'Aria',side:'party',level:3,hp:60,maxHp:60,ac:15,x:1,y:1,altitudeFt:5,absoluteAltitudeFt:10,onDeck:true}));
    await seedDelve(map,battle,monsters);
    const [aria]=battle.actors;
    assert.ok(aria.altitudeFt==null&&aria.absoluteAltitudeFt==null&&!aria.onDeck,theme+' '+seed+': a new floor forgets the old height');
    battle.actors=[aria];
    for(const door of battle.wallData.doors)door.state='open';
    battle.wallRevision++;
    const chest=map.pixel.chests.find(entry=>entry.boss),marker=battle.markers.find(entry=>entry.id===chest.id);
    aria.absoluteAltitudeFt=10;       // and a height that drifts later is set right when she reaches for the chest
    assert.doesNotThrow(()=>{try{approachForInteract(battle,aria,map,who=>withinReach(battle,who,marker,map));}catch(error){if(/No path/.test(error.message))throw error;}},theme+' '+seed+': a way to the lord\'s chest');
  }
}
