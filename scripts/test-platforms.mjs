import assert from 'node:assert/strict';
import {generateFloor,floorWalls} from '../dist/dungeon-generator.mjs';
import {keep} from '../dist/dungeon-rooms-keep.mjs';
import {underdark} from '../dist/dungeon-rooms-underdark.mjs';
import {forge} from '../dist/dungeon-rooms-forge.mjs';
import {floorBandGroundAt} from '../dist/map-walls.mjs';
import {WALK_STEP_FT} from '../dist/elevation.mjs';

// Raised ground: every lord has a dais, doorways are level, and every square can be walked to without a roll.
let tall=0,stairways=0,lifts=0,bases=new Set(),bridged=new Set();
for(const theme of [keep,underdark,forge])for(let seed=1;seed<=40;seed++){
  const floor=generateFloor({theme,seed,levels:[3,3,3,3]}),walls=floorWalls(floor),label=theme.id+' '+seed;
  const height=new Map(),raised=new Set();
  // Bridges hang over the ground rather than raising it.
  const decks=new Map((floor.platforms??[]).filter(platform=>platform.kind==='bridge').flatMap(platform=>platform.cells.map(cell=>[cell.x+','+cell.z,cell.ft])));
  for(const platform of (floor.platforms??[]).filter(platform=>platform.kind!=='bridge'))for(const cell of platform.cells){
    const {x,z,ft}=cell,key=x+','+z;
    assert.ok(floor.grid[z][x]!=='#',label+': raised ground is floor');
    assert.ok(ft>0&&ft%2.5===0&&(cell.way||ft%5===0),label+': whole steps, or the middle of a stair');
    assert.ok(!height.has(key),label+': no square raised twice');
    height.set(key,cell);
    if(platform.kind!=='floor'){assert.equal(floor.area[z][x],platform.room,label+': furnishings are inside their room');raised.add(key);}
  }
  const at=(x,z)=>height.get(x+','+z)?.ft??0;
  const lord=floor.rooms.find(room=>room.type==='boss');
  assert.ok(floor.platforms?.some(platform=>platform.room===lord.index&&platform.kind!=='floor'&&platform.kind!=='bridge'),label+': the lord has a dais');
  for(const [key,ft] of decks){
    const [x,z]=key.split(',').map(Number);
    assert.ok('.g'.includes(floor.grid[z][x])&&ft-(height.get(key)?.ft??0)>=10,label+': there is room to walk under the bridge at '+key);
    assert.ok(!floor.props.some(prop=>prop.x===x&&prop.z===z),label+': nothing is strewn under the bridge at '+key);
    bridged.add(label);
  }
  assert.ok(floor.foes.some(foe=>foe.leader&&foe.room===lord.index),label+': the lord is at home');
  // The game's own floor bands say the same thing.
  for(const [key,{ft}] of height){const [x,z]=key.split(',').map(Number);assert.equal(floorBandGroundAt(walls,x,z),ft,label+': band at '+key);}
  // Both sides of a doorway are level with it.
  for(const door of floor.doors){
    const heights=new Set(door.cells.map(cell=>at(cell.x,cell.z)));
    assert.equal(heights.size,1,label+': doors are level');
  }
  // Walking, climbing ladders and ropes, and riding lifts, the whole floor is one piece.
  const open=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#';
  const links=(floor.climbs??[]).filter(link=>link.kind!=='rock');
  const seen=new Set([floor.start[0].join(',')]),queue=[floor.start[0]],crossed=new Set();
  while(queue.length){
    const [x,z,over]=queue.pop(),here=over?decks.get(x+','+z):at(x,z),next=[];
    for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const nx=x+dx,nz=z+dz,deck=decks.get(nx+','+nz);
      // Onto a bridge from ground at its height; off it onto the same.
      if(deck!==undefined&&Math.abs(deck-here)<=WALK_STEP_FT&&(over||here>at(nx,nz)+WALK_STEP_FT))next.push([nx,nz,true]);
      else if(Math.abs(at(nx,nz)-here)<=WALK_STEP_FT)next.push([nx,nz]);
    }
    if(!over)for(const link of links){if(link.x===x&&link.z===z)next.push([link.tx,link.tz]);if(link.tx===x&&link.tz===z)next.push([link.x,link.z]);}
    for(const [nx,nz,deck] of next){
      const key=nx+','+nz;
      if(!open(nx,nz)||'pf'.includes(floor.grid[nz][nx]))continue;
      if(deck){if(!crossed.has(key)){crossed.add(key);queue.push([nx,nz,true]);}}
      else if(!seen.has(key)){seen.add(key);queue.push([nx,nz]);}
    }
  }
  assert.equal(crossed.size,decks.size,label+': every bridge can be walked');
  for(const foe of floor.foes)assert.ok(seen.has(foe.x+','+foe.z),label+': '+foe.name+' can be walked to');
  for(const chest of floor.chests)assert.ok(seen.has(chest.x+','+chest.z),label+': a chest can be walked to');
  floor.grid.forEach((row,z)=>[...row].forEach((mark,x)=>{if(!'#pf~'.includes(mark))assert.ok(seen.has(x+','+z),label+': square '+x+','+z+' is cut off');}));
  // Nothing is strewn where it would be buried in a step.
  for(const piece of floor.litter)assert.ok(!raised.has(piece.x+','+piece.z),label+': no litter on a rise');
  const big=floor.rooms.filter(room=>room.tall).length;
  assert.ok(big<=1,label+': one tall room a floor at most');
  tall+=big;
  for(const room of floor.rooms)bases.add(room.base??0);
  if([...height.values()].some(cell=>cell.way))stairways++;
  lifts+=(floor.climbs??[]).filter(link=>link.kind==='lift').length;
}
assert.ok(tall>30&&stairways>60&&lifts>0,'set pieces, stairs and lifts all turn up: '+[tall,stairways,lifts]);
assert.ok(bases.has(0)&&bases.has(5)&&bases.has(10),'rooms stand at different heights');
assert.ok(bridged.size>20,'bridges turn up: '+bridged.size);
// Nothing two squares across is left penned on a loft or behind a platform, and a flyer is not held up by a drop.
{
  const {readFile}=await import('node:fs/promises');
  const {approachPath,makeActor,newBattle}=await import('../dist/combat.mjs');
  const {delveMap,seedDelve}=await import('../dist/delve.mjs');
  const {tokenSize}=await import('../dist/actor-space.mjs');
  const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
  let large=0;
  for(const theme of ['keep','underdark','forge'])for(const seed of [6,12,15,18,38,41,59]){
    const map=delveMap({plan:{id:'00000000-large'+seed,seed,step:0,theme},levels:[5,5,5,5]});
    const battle=newBattle();battle.actors.push(makeActor({id:'Aria',name:'Aria',side:'party',x:1,y:1,hp:5,maxHp:5}));
    await seedDelve(map,battle,monsters);
    const [hero]=battle.actors,all=battle.actors;
    for(const door of battle.wallData.doors)door.state='open';
    battle.wallRevision=(battle.wallRevision??0)+1;
    for(const foe of all.filter(actor=>actor.side==='hostile'&&tokenSize(actor)>1)){
      large++;
      battle.actors=[hero,foe];
      assert.ok(approachPath(battle,foe,map,cell=>Math.max(Math.abs(cell.x-hero.x),Math.abs(cell.y-hero.y))<=4,{budget:Infinity}),
        theme+' '+seed+': '+foe.name+' can come for the party');
      battle.actors=all;
    }
  }
  assert.ok(large>20);
}
// Foes that shoot take the high ground when there is some.
{
  let high=0,shooters=0;
  for(let seed=1;seed<=40;seed++){
    const floor=generateFloor({theme:keep,seed,levels:[3,3,3,3]}),height=new Map();
    for(const platform of floor.platforms??[])if(platform.kind!=='floor')for(const {x,z,ft} of platform.cells)height.set(x+','+z,ft);
    for(const foe of floor.foes)if(/skeleton|archer|kobold/i.test(foe.name)&&floor.platforms?.some(platform=>platform.kind!=='floor'&&platform.room===foe.room)){shooters++;if(height.has(foe.x+','+foe.z))high++;}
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
    assert.ok(aria.altitudeFt==null&&!aria.absoluteAltitudeFt&&!aria.onDeck,theme+' '+seed+': a new floor forgets the old height');
    battle.actors=[aria];
    for(const door of battle.wallData.doors)door.state='open';
    battle.wallRevision++;
    const chest=map.pixel.chests.find(entry=>entry.boss),marker=battle.markers.find(entry=>entry.id===chest.id);
    aria.absoluteAltitudeFt=10;       // and a height that drifts later is set right when she reaches for the chest
    assert.doesNotThrow(()=>{try{approachForInteract(battle,aria,map,who=>withinReach(battle,who,marker,map));}catch(error){if(/No path/.test(error.message))throw error;}},theme+' '+seed+': a way to the lord\'s chest');
  }
}
