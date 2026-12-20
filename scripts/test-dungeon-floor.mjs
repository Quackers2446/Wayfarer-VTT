import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateFloor,roomFloor,floorTerrain,floorWalls,thresholds,adjustedXP,DIFFICULTIES,GENERATOR_VERSION} from '../dist/dungeon-generator.mjs';
import {canStand,lineClear} from '../dist/combat.mjs';
import {crossesMapWall} from '../dist/map-walls.mjs';
import {createCoverReader} from '../dist/tactical-preview.mjs';
import {keep} from '../dist/dungeon-rooms-keep.mjs';

// Every monster is one the game can field, at the rating the generator believes.
const {monsters}=JSON.parse(readFileSync(new URL('../dist/rest-encounters.json',import.meta.url)));
const rating=cr=>{const text=String(cr?.cr??cr);const [a,b]=text.split('/');return b?a/b:Number(a);};
for(const monster of keep.monsters){
  const data=monsters[monster.name.toLowerCase()+'|mm'];
  assert(data,monster.name+' has a stat block');
  assert.equal(rating(data.cr),monster.cr,monster.name+' rating');
}

// The difficulty table: a party of four at level 3, and two steps either way.
assert.deepEqual(thresholds([3,3,3,3]),{easy:300,medium:600,hard:900,deadly:1600});
assert.deepEqual([-2,-1,0,1,2].map(step=>thresholds([3,3,3,3],step).deadly),[400,800,1600,2000,4400]);
assert.equal(thresholds([1],-1).deadly,75);
assert.equal(adjustedXP([.25,.25,.25,.25],4),400);
assert.equal(adjustedXP([1],2),300,'a pair of adventurers feels a lone foe more');
assert.equal(DIFFICULTIES.length,5);

/** Walk the floor the way the game would: across any edge without a wall; doors can be opened. */
function reached(floor){
  const {walls}=floorWalls(floor),terrain=floorTerrain(floor),blocked=new Set();
  for(const wall of walls)blocked.add([wall.x1,wall.y1,wall.x2,wall.y2].join());
  for(const door of floor.doors)assert(!blocked.has([door.x1,door.y1,door.x2,door.y2].join()),'a wall runs through '+door.id);
  const seen=new Set([floor.start[0].join()]),queue=[floor.start[0]];
  for(const [x,z] of queue)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const nx=x+dx,nz=z+dz,edge=dx?[x+(dx>0?1:0),z,x+(dx>0?1:0),z+1]:[x,z+(dz>0?1:0),x+1,z+(dz>0?1:0)];
    if(blocked.has(edge.join())||terrain[nx+':'+nz]==='wall'||seen.has(nx+','+nz))continue;
    seen.add(nx+','+nz);queue.push([nx,nz]);
  }
  return seen;
}
function check(floor,label){
  const open=reached(floor),taken=new Set(floor.start.map(cell=>cell.join()));
  assert.equal(taken.size,floor.start.length,label+': heroes stand apart');
  for(const [x,z] of floor.start)assert.equal(floor.grid[z][x],'.',label+': heroes on floor');
  for(const foe of floor.foes){
    const id=foe.x+','+foe.z;
    assert(!taken.has(id),label+': two creatures on '+id);taken.add(id);
    assert(open.has(id),label+': '+foe.nickname+' is walled in');
    assert(!'fpCS#D'.includes(floor.grid[foe.z][foe.x]),label+': '+foe.nickname+' stands in something');
    assert(floor.area[foe.z][foe.x]===foe.room,label+': '+foe.nickname+' is in its room');
  }
  for(const chest of floor.chests){
    assert.equal(floor.grid[chest.z][chest.x],'C',label+': chest square');
    assert([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>open.has((chest.x+dx)+','+(chest.z+dz))),label+': chest out of reach');
  }
  floor.grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
    if('.cD'.includes(mark))assert(open.has(x+','+z),label+': square '+x+','+z+' cannot be reached');
    if(mark!=='#')assert(floor.area[z][x]>=0,label+': square '+x+','+z+' belongs nowhere');
  }));
}

/** The floor as the game holds it, every door open. */
function played(floor){
  const wallData=floorWalls(floor);
  for(const door of wallData.doors)door.state='open';
  const map={key:floor.id,module:'training',cols:floor.cols,rows:floor.rows,regions:[],wallData,
    floorRows:Object.fromEntries(floor.grid.map((line,z)=>[z,[...line].flatMap((mark,x)=>mark==='#'?[]:[[x,x]])]))};
  return {map,battle:{actors:[],terrain:floorTerrain(floor),wallData,spellZones:[]}};
}
/** A Large creature walks from the gate, by the game's own rules, into every room. */
function largeGets(floor,label){
  const {map,battle}=played(floor),horse={id:'horse',side:'party',size:'L',x:null,y:null};
  const fits=(x,y)=>canStand(battle,horse,x,y,map);
  const starts=floor.start.flatMap(([x,z])=>[[x,z],[x-1,z],[x,z-1],[x-1,z-1]]).filter(([x,z])=>fits(x,z));
  assert(starts.length,label+': no room for a Large creature at the gate');
  const seen=new Set([starts[0].join()]),queue=[starts[0]],areas=new Set();
  for(const [x,y] of queue){
    for(const [dx,dy] of [[0,0],[1,0],[0,1],[1,1]])areas.add(floor.area[y+dy][x+dx]);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,ny=y+dy,id=nx+','+ny;
      if(seen.has(id)||!fits(nx,ny)||[[0,0],[1,0],[0,1],[1,1]].some(([ox,oy])=>crossesMapWall(map,{x:x+ox,y:y+oy},{x:nx+ox,y:ny+oy},battle)))continue;
      seen.add(id);queue.push([nx,ny]);
    }
  }
  for(const room of floor.rooms)assert(areas.has(room.index),label+': a Large creature cannot get into '+room.id);
}

let worst=0;const sizes={rooms:new Set(),cols:0,rows:0};
for(let seed=1;seed<=400;seed++){
  const levels=Array(2+seed%5).fill(1+seed%9),step=seed%5-2,label='seed '+seed;
  const floor=generateFloor({theme:keep,seed,levels,step});
  check(floor,label);
  if(seed<=120)largeGets(floor,label);
  assert.equal(floor.version,GENERATOR_VERSION);
  assert.equal(new Set(floor.foes.map(foe=>foe.id)).size,floor.foes.length,label+': foe ids');
  // Corridors stay out of the rooms; only a room's own doorways are inside its walls.
  for(const hall of floor.halls)for(const {x,z} of hall.cells)for(const room of floor.rooms)
    assert(!(x>room.x&&x<room.x+room.w-1&&z>room.z&&z<room.z+room.d-1),label+': a corridor cuts into '+room.id);
  sizes.rooms.add(floor.rooms.length);sizes.cols=Math.max(sizes.cols,floor.cols);sizes.rows=Math.max(sizes.rows,floor.rows);
  assert(floor.rooms.length>=9&&floor.rooms.length<=10,label);
  assert.equal(floor.rooms.filter(room=>room.type==='boss').length,1,label);
  assert.equal(floor.rooms[0].type,'entrance',label);
  assert(!floor.foes.some(foe=>foe.room===0),label+': nothing waits at the gate');
  assert.equal(floor.foes.filter(foe=>foe.leader).length<=1,true);
  // Every room but the gate is shut behind a door of its own; a loop adds one, and only a loop is ever barred.
  assert.deepEqual(floor.doors.filter(door=>!door.loop).map(door=>door.room).sort((a,b)=>a-b),floor.rooms.slice(1).map(room=>room.index),label);
  assert(floor.doors.every(door=>!door.barred||door.loop),label+': only a shortcut is barred');
  assert(floor.chests.length>=2,label+': a treasure room and the boss\'s prize');
  for(let a=0;a<floor.rooms.length;a++)for(let b=a+1;b<floor.rooms.length;b++){
    const p=floor.rooms[a],q=floor.rooms[b];
    assert(p.x+p.w<=q.x||q.x+q.w<=p.x||p.z+p.d<=q.z||q.z+q.d<=p.z,label+': rooms overlap');
  }
  for(const fight of floor.fights)worst=Math.max(worst,fight.worth/fight.target);
  // The same seed builds the same floor.
  if(seed%50===0)assert.deepEqual(generateFloor({theme:keep,seed,levels,step}),floor);
}
assert(worst<1.6,'no fight far above its budget, got '+worst.toFixed(2));

// A first-level party's fights stay small; a strong one meets the Keep's lords.
const names=(levels,step)=>{const found=new Set();for(let seed=1;seed<=60;seed++)for(const foe of generateFloor({theme:keep,seed,levels,step}).foes)found.add(foe.name);return found;};
assert(![...names([1,1,1,1],0)].some(name=>['Wight','Mummy','Vampire Spawn'].includes(name)));
assert(names([6,6,6,6],1).has('Vampire Spawn'));

// Every party the game allows meets a lord, whatever its level, size or chosen difficulty.
for(let level=1;level<=20;level++)for(let size=1;size<=6;size++)for(const {step} of DIFFICULTIES){
  const floor=generateFloor({theme:keep,seed:level*100+size*10+step,levels:Array(size).fill(level),step});
  assert.equal(floor.foes.filter(foe=>foe.leader).length,1,'a boss for '+size+' at level '+level+', step '+step);
}

// Both boards read this geometry, so ask the game's own sight and cover rules about it.
{
  const room={id:'yard',name:'Yard',theme:'keep',type:'fight',size:'medium',text:'',grid:[
    '#########',
    '#.......#',
    '#.p.f.c.#',
    'D...m...D',
    '#########']};
  const floor=roomFloor({theme:keep,room}),{map,battle}=played(floor),cover=createCoverReader(battle,map);
  const at=(x,y)=>({id:x+','+y,x:x+1,y:y+1,size:'M'});
  assert.equal(lineClear(battle,at(2,1),at(2,3),map),false,'a pillar stops sight');
  assert.equal(lineClear(battle,at(4,1),at(4,3),map),true,'a brazier can be seen over');
  assert.equal(crossesMapWall(map,at(4,1),at(4,2),battle),true,'and cannot be walked into');
  assert.equal(crossesMapWall(map,at(2,1),at(2,2),battle),true,'nor can a pillar');
  assert.equal(cover(at(6,1),at(6,3)),'half','low furniture between gives half cover');
  assert.equal(cover(at(7,1),at(7,3)),'none','open floor beside it does not');
  assert.equal(cover(at(6,2),at(6,3)),'none','standing on it hides nobody');
  assert.equal(battle.terrain['7:3'],'difficult');
}

// Any one room can be looked at alone.
for(const room of keep.rooms){
  const floor=roomFloor({theme:keep,room});
  assert.equal(floor.doors.length,room.grid.join('').split('D').length-1,room.id);
  assert(floor.start.length,room.id);
}
console.log('test-dungeon-floor: ok ('+[...sizes.rooms].sort().join('/')+' rooms, up to '+sizes.cols+'×'+sizes.rows+', worst fight '+worst.toFixed(2)+'× budget)');
