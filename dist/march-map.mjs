// The Count's country, east of Bellwater: the village of Cresswell, the burnt chapel and its graves, the drowned
// mill, and the Keep on its rise. One hand-laid area, the same at every table, in the same shape as the vale.
// Nothing here rolls during play. Names are working names.
import {floorMap} from './floor-map.mjs';
import {paintGround} from './ground.mjs';
import {floorWalls} from './dungeon-generator.mjs';
import {seeded} from './delve-loot.mjs';
import {joinWalls} from './region-map.mjs';
import {layFinds} from './wild-finds.mjs';

import {MARCH,MARCH_SITES} from './area-keys.mjs';
export {MARCH,MARCH_SITES};
export const MARCH_ID='march';
export const MARCH_COLS=144,MARCH_ROWS=112;
const COLS=MARCH_COLS,ROWS=MARCH_ROWS,CHUNK=16;
const cellKey=(x,z)=>x+':'+z;
const random=seeded(20261228);

/** Where a party stands after walking in from Bellwater, and the square that leads back. */
export const MARCH_ARRIVAL={x:3,y:70},MARCH_EXIT={x:1,y:70};
/** The road north-east, past the Keep, and where a party comes back in from it. */
export const FORGE_ARRIVAL={x:137,y:29},FORGE_EXIT={x:141,y:29};
export const CRESSWELL={x:44,z:70};
/** The squares a party gathers on to go down: under the chapel, under the mill and through the Keep's gate. */

// ---------- the ground ----------
const grid=Array.from({length:ROWS},()=>Array(COLS).fill('.'));
const water=new Set(),shallow=new Set(),planks=new Set(),bridges=new Set(),path=new Set(),sand=new Set(),stone=new Set(),
  cobble=new Set(),field=new Set(),built=new Set();
const solid=new Set(),slow=new Set(),cover=new Set(),taken=new Set(),keep=new Set();
const scenery=[],buildings=[];
const inside=(x,z)=>x>=0&&z>=0&&x<COLS&&z<ROWS;
const each=(x0,z0,x1,z1,make)=>{for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)if(inside(x,z))make(x,z);};
const dry=(x,z)=>inside(x,z)&&grid[z][x]==='.'&&!water.has(cellKey(x,z))&&!shallow.has(cellKey(x,z))&&!planks.has(cellKey(x,z));
function stand(kind,x,z,{block=false,rough=false,shield=false,over=false,...extra}={}){
  const id=cellKey(x,z);
  if(!inside(x,z)||!over&&(taken.has(id)||!dry(x,z)))return false;
  taken.add(id);
  scenery.push({kind,x,z,...extra});
  if(block)solid.add(id);
  if(rough)slow.add(id);
  if(shield)cover.add(id);
  return true;
}
const clearing=(cx,cz,r)=>each(cx-r,cz-r,cx+r,cz+r,(x,z)=>{if(Math.hypot(x-cx,z-cz)<=r+.3)keep.add(cellKey(x,z));});

// ---------- the beck that runs down past the mill ----------
const bank=z=>Math.round(77+Math.sin(z/13)*4);
for(let z=0;z<ROWS;z++){
  const x=bank(z);
  for(const [dx,set] of [[0,shallow],[1,water],[2,water],[3,shallow]])set.add(cellKey(x+dx,z));
}

// ---------- roads ----------
/** Squares beside a road, which the woods leave alone. */
const verge=new Set();
function road(points,set=path){
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i],long=Math.max(Math.abs(bx-ax),Math.abs(bz-az));
    for(let step=0;step<=long;step++){
      const x=Math.round(ax+(bx-ax)*step/long),z=Math.round(az+(bz-az)*step/long);
      each(x-2,z-2,x+3,z+3,(u,v)=>verge.add(cellKey(u,v)));
      each(x,z,x+1,z+1,(u,v)=>{
        const id=cellKey(u,v);
        keep.add(id);
        if(water.has(id)||shallow.has(id)){water.delete(id);shallow.delete(id);planks.add(id);bridges.add(id);return;}
        if(!planks.has(id))set.add(id);
      });
    }
  }
}
road([[0,69],[22,70],[40,69],[56,69],[68,68],[86,68],[96,64],[106,56],[107,42]]);   // from Bellwater to the gate
road([[42,66],[38,54],[32,44],[32,37]]);                                              // to the chapel
road([[52,72],[60,82],[68,92],[76,96],[84,96]]);                                      // over the beck to the mill
road([[24,70],[20,82],[18,94]]);                                                      // to Harrow's hut
road([[96,64],[90,48],[88,32],[70,24]]);                                              // to Gibbet Cross
road([[96,64],[112,58],[128,50],[133,40],[134,29],[142,29]]);                          // round the Keep to the Ashlands

// ---------- the Keep ----------
/** A piece of the castle: its squares are stone, to feet and to sight. */
const raise=entry=>{
  const {x,z,w,d}=entry;
  each(x,z,x+w-1,z+d-1,(u,v)=>{const id=cellKey(u,v);grid[v][u]='#';built.add(id);taken.add(id);keep.delete(id);path.delete(id);cobble.delete(id);});
  buildings.push(entry);
};
// The court inside the walls, never walked: the way in is the delve.
each(96,14,120,39,(x,z)=>{cobble.add(cellKey(x,z));keep.add(cellKey(x,z));});
for(const [x,z,w,d] of [[96,12,25,2],[94,14,2,24],[120,14,2,24],[96,38,8,2],[113,38,8,2]])raise({x,z,w,d,kind:'rampart',wall:'stone'});
for(const [x,z] of [[92,10],[120,10],[92,37],[120,37]])raise({x,z,w:4,d:4,kind:'turret',wall:'stone'});
raise({x:104,z:37,w:9,d:4,kind:'gate',wall:'stone'});
raise({x:102,z:17,w:12,d:9,kind:'donjon',wall:'stone'});
// The ground before the gate.
each(101,41,115,47,(x,z)=>{const id=cellKey(x,z);cobble.add(id);path.delete(id);keep.add(id);});
for(const x of [103,113])stand('brazier',x,42,{block:true,over:true});
for(const x of [101,115])stand('deadtree',x,45,{block:true});
stand('statue',99,43,{block:true});stand('statue',117,43,{block:true});

// ---------- Cresswell ----------
const lane=(x0,z0,x1,z1)=>each(x0,z0,x1,z1,(x,z)=>{const id=cellKey(x,z);path.delete(id);cobble.add(id);keep.add(id);});
lane(36,62,56,63);lane(36,76,56,77);lane(36,64,37,75);lane(55,64,56,75);lane(44,63,45,76);
const house=entry=>raise({storeys:2,kind:'house',chimney:true,...entry});
house({x:28,z:58,w:6,d:4,roof:'slate',wall:'timber'});
house({x:37,z:57,w:5,d:4,roof:'red',wall:'white'});
house({x:58,z:72,w:5,d:4,roof:'orange',wall:'cream'});
house({x:28,z:72,w:6,d:4,roof:'slate',wall:'stone'});
house({x:38,z:79,w:5,d:3,roof:'orange',wall:'timber',storeys:1,kind:'cabin'});
house({x:48,z:79,w:6,d:4,roof:'red',wall:'ochre',kind:'farm'});
/** The two counters, their doors to the south (town-shops.mjs stands the keepers). */
house({x:47,z:57,w:5,d:4,roof:'green',wall:'white',kind:'shop',shop:'march'});
house({x:58,z:57,w:5,d:4,roof:'slate',wall:'stone',kind:'shop',shop:'marchsmith'});
stand('well',CRESSWELL.x-4,CRESSWELL.z-4,{block:true,over:true});
stand('campfire',50,72,{block:true,over:true});stand('log',48,72,{rough:true,over:true});stand('log',52,73,{rough:true,over:true});
for(const [x,z] of [[36,62],[56,62],[36,77],[56,77],[44,67]])stand('lantern',x,z,{block:true,over:true});
stand('forge',63,61,{block:true,over:true});stand('anvil',61,62,{block:true,over:true});
for(const [x,z] of [[46,61],[53,61]])stand(x<50?'crate':'barrel',x,z,{block:true,shield:true,over:true});
for(let i=0;i<18;i++)stand('flowers',39+Math.floor(random()*15),64+Math.floor(random()*11));

// ---------- the burnt chapel and its graves ----------
clearing(32,32,9);
stand('chapel',31,30,{block:true,over:true});
each(30,29,33,31,(x,z)=>{solid.add(cellKey(x,z));cover.add(cellKey(x,z));taken.add(cellKey(x,z));});
for(let z=24;z<=40;z+=3)for(let x=22;x<=44;x+=3){
  if(x>=28&&x<=37&&z>=27&&z<=40||random()<.25)continue;
  stand('grave',x+(random()<.5?0:1),z,{block:true,shield:true});
}
for(let x=19;x<=47;x++)for(const z of [21,43])if(!path.has(cellKey(x,z))&&!path.has(cellKey(x-1,z))&&random()<.8)stand('yardwall',x,z,{block:true,shield:true,over:true});
for(const [x,z] of [[22,22],[45,24],[21,41],[46,40]])stand('deadtree',x,z,{block:true});
stand('lantern',35,38,{block:true,over:true});

// ---------- the drowned mill ----------
clearing(86,94,6);
raise({x:86,z:90,w:4,d:4,kind:'mill',wall:'stone'});
for(const [kind,x,z] of [['barrel',90,95],['crate',91,93],['crate',82,92],['barrel',83,91]])stand(kind,x,z,{block:true,shield:true,over:true});
for(const [x,z] of [[81,99],[88,98],[90,97]])stand('rubble',x,z,{rough:true,shield:true});
stand('lantern',82,95,{block:true,over:true});
each(88,100,104,108,(x,z)=>{
  const id=cellKey(x,z);
  if(!dry(x,z)||keep.has(id)||taken.has(id))return;
  field.add(id);taken.add(id);
  if(random()<.8)scenery.push({kind:'wheat',x,z});
});

// ---------- Harrow's hut and Gibbet Cross ----------
clearing(18,97,4);
stand('hut',17,97,{block:true,over:true});each(16,96,18,97,(x,z)=>{solid.add(cellKey(x,z));taken.add(cellKey(x,z));});
stand('cauldron',21,97,{block:true});stand('drying',14,97,{block:true});
for(const [x,z] of [[15,101],[17,102],[20,101],[22,100]])stand('garden',x,z,{rough:true});
clearing(68,23,6);
stand('watchtower',63,19,{block:true,over:true});stand('campfire',68,23,{block:true,over:true});
for(const [x,z] of [[65,27],[72,19]])stand('tent',x,z,{block:true,wide:2}),solid.add(cellKey(x+1,z)),taken.add(cellKey(x+1,z));
stand('log',66,23,{rough:true,shield:true});stand('crate',71,26,{block:true,shield:true});
for(const [x,z] of [[64,30],[74,24]])stand('bones',x,z,{rough:true});

// ---------- signposts ----------
export const MARCH_POSTS=[
  {id:'marchroad',name:'The March Road',x:12,z:67,land:[12,69],place:'The March Road'},
  {id:'cresswell',name:'Cresswell',x:43,z:67,land:[42,69],place:'Cresswell'},
  {id:'keepgate',name:'The Keep Gate',x:100,z:47,land:[103,46],place:'The Keep Gate'},
  {id:'forgeroad',name:'The Forge Road',x:131,z:32,land:[134,31],place:'The Forge Road'},
];
for(const post of MARCH_POSTS){
  clearing(post.x,post.z,1);
  stand('signpost',post.x,post.z,{block:true,over:true});
}

// ---------- who and what is met ----------
export const MARCH_FOLK=[
  {hubId:'cw-ansa',name:'Ansa at the Store',x:49,z:61,sprite:'elf_f',face:[0,1],shop:'march',
    lines:['Lamp oil first. Everybody wants lamp oil this side of the river.','We bar the doors at dusk. You would too.','If you’re going up there, pay me before, not after.'],
    after:['I slept with the shutters open. First time since I was small.','The carts are coming east again.']},
  {hubId:'cw-doran',name:'Doran the Smith',x:60,z:61,sprite:'dwarf_m',face:[0,1],shop:'marchsmith',site:'cellar',
    lines:['My iron is in the cellar under the mill, and something else is down there with it. Until then the forge stays cold.'],
    open:['Got my iron back, thanks to you. Have a look at what’s on the rack.','A cold forge is a sad thing. Stand by it a while.'],
    after:['Making gate hinges. Nice, ordinary gate hinges.','Got my iron back, and my nerve with it.']},
  {hubId:'cw-gil',name:'Old Gil',x:47,z:74,sprite:'elf_m',face:[1,0],
    lines:['He had coffins brought up from the chapel, the Count. Put the crypt right and see how he likes it.','Lights in the tall window again. Every night, the same hour.','My father delivered flour to that gate. Once.'],
    after:['No light in the window. I keep looking.','I might walk up and see the gate. Only the gate.']},
  {hubId:'cw-harrow',name:'Harrow of the Hedges',x:20,z:99,sprite:'elf_f',face:[0,-1],
    lines:['You smell of the city. Sit, you’re letting the smoke out.','The graves by the chapel are restless. Somebody borrows from them.','I don’t sell anything. Come back and be polite.'],
    after:['The crows have gone back to being crows.','You did that? Hm. Sit nearer the fire.']},
];
export const MARCH_CAMPS=[
  {id:'gibbet',name:'Gibbet Cross',place:'gibbet',chest:{x:70,z:21,grade:'iron',gp:6},
    foes:[['Bandit','Gibbet Bandit 1',67,25],['Bandit','Gibbet Bandit 2',71,23],['Bandit','Gibbet Bandit 3',64,22],['Wolf','Kennel Wolf',73,27],['Bandit Captain','Red Kester',70,24]]},
  {id:'graves',name:'The Chapel Graves',place:'chapel',chest:{x:24,z:28,grade:'wooden',gp:3},
    foes:[['Skeleton','Grave Skeleton 1',27,30],['Zombie','Grave Zombie 1',39,28],['Skeleton','Grave Skeleton 2',26,36],['Zombie','Grave Zombie 2',40,35],['Ghoul','Grave Ghoul',38,25]]},
];
export const MARCH_CHESTS=[
  {id:'chest-millrace',x:92,z:99,grade:'wooden',gp:3},
  {id:'chest-gatefoot',x:90,z:42,grade:'wooden',gp:2},
  ...MARCH_CAMPS.map(camp=>({id:'chest-'+camp.id,...camp.chest,camp:camp.id})),
];
export const MARCH_FIRES=[{id:'cresswell',x:50,z:72},{id:'gibbet',x:68,z:23}];
export const MARCH_WILDLIFE=[
  {kind:'deer',x:128,z:66,n:3,range:6},{kind:'deer',x:14,z:44,n:2,range:5},{kind:'rabbit',x:110,z:80,n:4,range:8},{kind:'rabbit',x:56,z:30,n:3,range:5},
  {kind:'fox',x:58,z:96,n:1,range:6},{kind:'raccoon',x:64,z:60,n:1,range:4},{kind:'frog',x:76,z:40,n:3,range:2},{kind:'duck',x:79,z:80,n:3,range:2,swims:true},
  {kind:'chicken',x:42,z:73,n:4,range:3},{kind:'cat',x:19,z:100,n:1,range:3},{kind:'dog',x:46,z:66,n:1,range:4},
];
/** Where nothing comes looking for trouble: the village and its lanes. */
export const MARCH_SAFE=[{x:CRESSWELL.x+2,z:CRESSWELL.z,r:22},{x:12,z:70,r:7}];

const PLACES=[
  ['marchroad','The March Road',8,70,6,'The city’s smoke is behind you. Ahead the hedges run wild, and one tall window shows above the trees.'],
  ['cresswell','Cresswell',CRESSWELL.x,CRESSWELL.z,11,'A village with its shutters half closed. Somebody has tied rowan over every door.'],
  ['chapel','The Old Chapel',32,32,12,'A chapel burnt to its ribs among leaning graves. Some of the earth has been turned from underneath.'],
  ['mill','The Drowned Mill',85,95,8,'The wheel stands still in the beck. Water slaps somewhere it shouldn’t, down below the floor.'],
  ['hut','Harrow’s Hut',18,98,6,'A round house under the hedges, hung with drying things. The kettle is already on.'],
  ['gibbet','Gibbet Cross',68,23,8,'An empty gibbet, a fire, and the kind of laughter that stops when a twig snaps.'],
  ['keepgate','The Keep Gate',108,45,9,'The Keep fills the sky. The gate stands open the width of one person, and it is cold inside.'],
  ['beck','The Beck Bridge',80,69,5,'Black water under an old stone span. The far bank is very quiet.'],
  ['forgeroad','The Forge Road',136,29,6,'The road goes north past the last hedge. The sky that way is the colour of a banked fire.'],
  ['keep','Under the Walls',108,26,18,'Ivy, arrow slits and no birds at all.'],
];

// ---------- chests stand on open ground ----------
for(const chest of MARCH_CHESTS)clearing(chest.x,chest.z,1);
for(const person of MARCH_FOLK)clearing(person.x,person.z,1);
for(const camp of MARCH_CAMPS)for(const [,,x,z] of camp.foes)clearing(x,z,1);
for(const spot of Object.values(MARCH_SITES))clearing(spot.x,spot.z,2);
clearing(MARCH_ARRIVAL.x,MARCH_ARRIVAL.y,4);
clearing(FORGE_EXIT.x,FORGE_EXIT.y,3);clearing(FORGE_ARRIVAL.x,FORGE_ARRIVAL.y,3);

// ---------- woods, grass and the water's edge ----------
function noise(seed,scale){
  const at=(x,z)=>{const n=Math.sin(x*127.1+z*311.7+seed*74.7)*43758.5453;return n-Math.floor(n);};
  const ease=t=>t*t*(3-2*t);
  return (x,z)=>{
    const u=x/scale,v=z/scale,i=Math.floor(u),j=Math.floor(v),a=ease(u-i),b=ease(v-j);
    return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;
  };
}
const grove=noise(17,7);
/** How near a square is to the Keep, where the country turns grey. */
const blighted=(x,z)=>Math.hypot(x-108,z-26)<40;
each(0,0,COLS-1,ROWS-1,(x,z)=>{
  const id=cellKey(x,z);
  if(!dry(x,z)||keep.has(id)||taken.has(id)||cobble.has(id)||field.has(id))return;
  const rim=Math.min(x,z,COLS-1-x,ROWS-1-z),n=grove(x,z),roll=random(),low=x>COLS-7||z>ROWS-7,grey=blighted(x,z);
  if(rim<2||rim<5&&roll<.6){stand(grey?'deadtree':roll<.5?'pine':'oak',x,z,{block:true,big:false,low});return;}
  // Grass only by the roads, about the village and in front of the gate.
  if(verge.has(id)||Math.hypot(x-CRESSWELL.x-2,z-CRESSWELL.z)<20||x>=94&&x<=122&&z>=40&&z<=56){
    if(roll<.012)stand('bush',x,z,{rough:true,shield:true});
    else if(n<.34&&roll<.1)stand('flowers',x,z);
    else if(roll<.12)stand('tuft',x,z);
  }else if(n>.62){
    if(roll<(grey?.16:.3))stand(grey?'deadtree':roll<.18?'pine':'oak',x,z,{block:true,big:roll<.05,low});
    else if(roll<.38)stand('bush',x,z,{rough:true,shield:true});
    else if(roll<.46)stand('fern',x,z,{rough:true});
  }else if(grey){
    if(roll<.025)stand('deadtree',x,z,{block:true});else if(roll<.05)stand('boulder',x,z,{block:true,shield:true});else if(roll<.09)stand('tuft',x,z);
  }else{
    if(roll<.008)stand('boulder',x,z,{block:true,shield:true});
    else if(roll<.028)stand('bush',x,z,{rough:true,shield:true});
    else if(n<.34&&roll<.12)stand('flowers',x,z);
    else if(roll<.13)stand('tuft',x,z);
  }
});
for(const id of shallow){
  const [x,z]=id.split(':').map(Number),roll=random();
  if(!taken.has(id)&&roll<.3)scenery.push({kind:roll<.2?'reeds':'lily',x,z});
}

export const MARCH_FORAGE=[];
for(const [kind,x,z] of [['mushrooms',24,42],['mushrooms',42,23],['mushrooms',58,38],['mushrooms',96,56],['herbs',12,94],['herbs',24,103],['herbs',70,82],['herbs',124,54],
  ['berries',30,90],['berries',31,91],['berries',66,56],['berries',100,88],['berries',101,89]]){
  const id=kind+'-m'+x+'-'+z;
  for(let i=scenery.length-1;i>=0;i--)if(scenery[i].x===x&&scenery[i].z===z){const at=cellKey(x,z);scenery.splice(i,1);solid.delete(at);slow.delete(at);cover.delete(at);taken.delete(at);}
  if(stand(kind,x,z,{rough:true,id}))MARCH_FORAGE.push({id,kind,x,z});
}
for(const chest of MARCH_CHESTS){
  const id=cellKey(chest.x,chest.z);
  for(let i=scenery.length-1;i>=0;i--)if(scenery[i].x===chest.x&&scenery[i].z===chest.z){scenery.splice(i,1);solid.delete(id);slow.delete(id);cover.delete(id);}
}

// ---------- every walkable square must be reachable ----------
/** Squares a walker can reach from the road in. */
function reached(){
  const first=cellKey(MARCH_ARRIVAL.x,MARCH_ARRIVAL.y),found=new Set([first]),queue=[[MARCH_ARRIVAL.x,MARCH_ARRIVAL.y]];
  for(let next=0;next<queue.length;next++){
    const [x,z]=queue[next];
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,nz=z+dz,id=cellKey(nx,nz);
      if(!inside(nx,nz)||found.has(id)||grid[nz][nx]==='#'||water.has(id)||solid.has(id))continue;
      found.add(id);queue.push([nx,nz]);
    }
  }
  return found;
}
{
  const can=reached();
  each(0,0,COLS-1,ROWS-1,(x,z)=>{
    const id=cellKey(x,z);
    if(grid[z][x]==='#'||water.has(id)||solid.has(id)||can.has(id))return;
    solid.add(id);
    // The court stays bare; a pocket of the woods grows over.
    if(!taken.has(id)&&dry(x,z)&&!cobble.has(id)){taken.add(id);scenery.push({kind:'pine',x,z});}
  });
}
export {reached as marchReach};

// ---------- areas, for names, fog and drawing in pieces ----------
const PATCH=10;
const rooms=PLACES.map(([id,name,x,z,r,text],index)=>({index,id,type:index?'wild':'entrance',name,text,cx:x,cz:z,r,
  x:Math.max(0,x-r),z:Math.max(0,z-r),w:Math.min(COLS,x+r+1)-Math.max(0,x-r),d:Math.min(ROWS,z+r+1)-Math.max(0,z-r),safe:true}));
const patches=new Map();
const smallest=[...rooms].sort((a,b)=>a.r-b.r);
const area=Array.from({length:ROWS},(_,z)=>Array.from({length:COLS},(_,x)=>{
  const named=smallest.find(room=>(x-room.cx)**2+(z-room.cz)**2<=room.r*room.r);
  if(named)return named.index;
  const patch=Math.floor(x/PATCH)+':'+Math.floor(z/PATCH);
  if(!patches.has(patch))patches.set(patch,rooms.length+patches.size);
  return patches.get(patch);
}));

// Small things to come across, off the roads.
const spots=(list,r)=>list.map(spot=>({x:spot.x,z:spot.z??spot.y,r}));
const made=layFinds({seed:20261229,cols:COLS,rows:ROWS,area:'march-',count:Math.round(COLS*ROWS/850),reached:reached(),scenery,solid,slow,cover,taken,cellKey,
  open:(x,z)=>dry(x,z)&&![path,cobble,field,built,bridges,keep].some(set=>set.has(cellKey(x,z))),avoid:[...spots(MARCH_FOLK,8),...spots(MARCH_CHESTS,5),...spots(MARCH_CAMPS.flatMap(camp=>camp.foes.map(([,,x,z])=>({x,z}))),10),
    ...spots(MARCH_POSTS,5),...spots(MARCH_FIRES,6),...spots(MARCH_FORAGE,4),...spots(Object.values(MARCH_SITES),8),
    ...spots([MARCH_ARRIVAL,MARCH_EXIT,FORGE_ARRIVAL,FORGE_EXIT],8),{x:CRESSWELL.x+2,z:CRESSWELL.z,r:22}]});
export const MARCH_FINDS=made.finds;
MARCH_WILDLIFE.push(...made.wildlife);

const rows=grid.map(line=>line.join(''));
export const marchFloor={
  version:1,revision:3,id:MARCH,style:'wilds',theme:'wilds',seed:20261228,title:'The Count’s Country',cols:COLS,rows:ROWS,
  grid:rows,area,rooms:rooms.map(({index,type,name,text,x,z,w,d,safe})=>({index,type,name,text,x,z,w,d,safe})),
  halls:[],doors:[],props:[],chests:MARCH_CHESTS.map(({id,x,z,grade,gp})=>({id,x,z,grade,gp})),foes:[],fights:[],litter:[],rugs:[],sconces:[],decor:[],
  start:[0,1,2,3,4,5].flatMap(dx=>[[MARCH_ARRIVAL.x+dx,MARCH_ARRIVAL.y],[MARCH_ARRIVAL.x+dx,MARCH_ARRIVAL.y+1]]),
  platforms:[],outdoors:true,shelters:[],
  wilds:{
    water:[...water],shallow:[...shallow],planks:[...planks],path:[...path],sand:[...sand],stone:[...stone],
    cobble:[...cobble],field:[...field],built:[...built],bridges:[...bridges],buildings,
    scenery,wildlife:MARCH_WILDLIFE,fires:MARCH_FIRES,chunk:CHUNK,
    // Where the grass goes grey.
    gloom:[{x:108,z:26,r:44},{x:32,z:32,r:18}],
  },
};
export const marchBoard={...marchFloor,area:Array.from({length:ROWS},(_,z)=>Array.from({length:COLS},(_,x)=>
  Math.floor(z/CHUNK)*Math.ceil(COLS/CHUNK)+Math.floor(x/CHUNK)))};
const marked=rows.map((line,z)=>[...line].map((mark,x)=>cover.has(cellKey(x,z))&&mark==='.'?'c':mark).join(''));
const {area:_area,wilds:_wilds,...light}=marchFloor;
paintGround(MARCH,{road:[...path,...cobble,...bridges,...planks],soft:[...sand,...field]});
export const marchMap=floorMap({...light,world:MARCH_ID},{module:'YPHub',key:MARCH,id:MARCH_ID,sceneId:'hub:'+MARCH,title:'The Count’s Country',caption:'The Count’s Country'});
marchMap.wallData=floorWalls({...marchFloor,grid:marked});
marchMap.wallData.walls=joinWalls(marchMap.wallData.walls);

export function marchTerrain(){
  const terrain={};
  for(const id of slow)terrain[id]='difficult';
  for(const id of shallow)if(!planks.has(id))terrain[id]='water';
  for(const id of solid)terrain[id]='solid';
  for(const id of water)terrain[id]='deep';
  return terrain;
}
export const marchWaterAt=(x,z)=>water.has(cellKey(x,z))||shallow.has(cellKey(x,z));
export const marchWalkable=(x,z)=>inside(x,z)&&rows[z][x]!=='#'&&!water.has(cellKey(x,z))&&!solid.has(cellKey(x,z));
