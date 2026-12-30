// Glasswater Vale: the open country outside the Driftwood. One hand-laid map, the same at every table, in the
// same shape as any pixel floor. North is up the screen's far side: the Greyback stands in the north-west,
// the old vale round its lake fills that corner, and the city of Bellwater, where the Driftwood stands, lies
// to the south-east of it (see wilds-country.mjs). Nothing here rolls during play.
import {floorMap} from './floor-map.mjs';
import {paintGround} from './ground.mjs';
import {floorWalls} from './dungeon-generator.mjs';
import {seeded} from './delve-loot.mjs';
import {CITY_ARRIVAL,CITY_DOOR,HILL,COUNTRY_BOATS,COUNTRY_CAMPS,COUNTRY_CHESTS,COUNTRY_FIRES,COUNTRY_PLACES,COUNTRY_WILDLIFE,MERE_ISLE,OLD_COLS,OLD_ROWS,
  TOWNSFOLK,WAYPOSTS,WORLD_COLS,WORLD_ROWS,inCity,inOldVale,layCountry,onRiver} from './wilds-country.mjs';
import {SOUTH_CHESTS,SOUTH_PLACES,SOUTH_ROWS,SOUTH_WILDLIFE,laySouth} from './wilds-south.mjs';
import {TOWN_SHOPS} from './town-shops.mjs';
import {layFinds} from './wild-finds.mjs';
export {CITY_DOOR,HILL,MERE_ISLE,TOWNSFOLK,WAYPOSTS,onRiver};

import {VALE} from './area-keys.mjs';
export {VALE};
export const VALE_ID='glasswater';
export const VALE_COLS=WORLD_COLS,VALE_ROWS=WORLD_ROWS+SOUTH_ROWS;
/** The side of one piece of the country: the board builds only the pieces near the eye. */
export const CHUNK=16;
const COLS=VALE_COLS,ROWS=VALE_ROWS;
export const cellKey=(x,z)=>x+':'+z;

const random=seeded(20261224);
const between=(a,b)=>a+(b-a)*random();
/** Smooth noise from 0 to 1. */
function noise(seed,scale){
  const at=(x,z)=>{const n=Math.sin(x*127.1+z*311.7+seed*74.7)*43758.5453;return n-Math.floor(n);};
  const ease=t=>t*t*(3-2*t);
  return (x,z)=>{
    const u=x/scale,v=z/scale,i=Math.floor(u),j=Math.floor(v),a=ease(u-i),b=ease(v-j);
    return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;
  };
}
const ragged=noise(3,4),grove=noise(7,6),fine=noise(11,2);

// ---------- the ground ----------
const grid=Array.from({length:ROWS},()=>Array(COLS).fill('.'));
/** What each square is underfoot, where it is not plain grass. */
const water=new Set(),shallow=new Set(),planks=new Set(),path=new Set(),sand=new Set(),stone=new Set();
const solid=new Set(),slow=new Set(),cover=new Set(),taken=new Set();
const inside=(x,z)=>x>=0&&z>=0&&x<COLS&&z<ROWS;
const each=(x0,z0,x1,z1,make)=>{for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)if(inside(x,z))make(x,z);};

// ---------- the Greyback ----------
// Three ledges one above another, each farther from the eye than the last, with rock about and behind them.
const LEDGES=[
  {ft:10,x0:8,z0:13,x1:24,z1:20},
  {ft:20,x0:6,z0:7,x1:18,z1:12},
  {ft:30,x0:5,z0:3,x1:12,z1:6},
];
// Each flight is two squares wide and two long, climbing north onto the ledge above it.
const STAIRS=[{x:21,z:21,ft:0},{x:14,z:13,ft:10},{x:9,z:7,ft:20}];
const platforms=[];
const cells=[];
const mountain=(x,z)=>x<=27&&z<=22&&(x+z*1.15<=44+ragged(x,z)*5);
// A ledge's two outer faces are broken, a square or two, except where a flight climbs.
const ledgeAt=(x,z)=>LEDGES.findLast(ledge=>{
  if(x<ledge.x0||x>ledge.x1||z<ledge.z0||z>ledge.z1)return false;
  if(STAIRS.some(flight=>x>=flight.x-1&&x<=flight.x+2&&z>=flight.z-2&&z<=flight.z+3))return true;
  return x<ledge.x1-Math.floor(fine(x,z*3)*2.4)&&z<ledge.z1-Math.floor(fine(x*3,z)*2.4)||x<=ledge.x1-3&&z<=ledge.z1-3;
});
const stairAt=(x,z)=>{
  for(const flight of STAIRS)if((x===flight.x||x===flight.x+1)&&(z===flight.z||z===flight.z+1))
    return {ft:flight.ft+(z===flight.z?7.5:2.5),way:'n',kind:'stairs'};
  return null;
};
each(0,0,OLD_COLS-1,OLD_ROWS-1,(x,z)=>{
  const stair=stairAt(x,z),ledge=ledgeAt(x,z);
  if(!mountain(x,z)&&!stair&&!ledge)return;
  if(stair){cells.push({x,z,...stair});stone.add(cellKey(x,z));return;}
  if(ledge){
    cells.push({x,z,ft:ledge.ft});stone.add(cellKey(x,z));return;
  }
  grid[z][x]='#';
});
platforms.push({kind:'floor',name:'a ledge of the Greyback',cells});

// ---------- the rim of the vale ----------
each(0,0,COLS-1,ROWS-1,(x,z)=>{
  // Rock closes the north; trees close the other three sides (planted below).
  if(z<2+Math.floor(ragged(x*2,z)*3)&&!ledgeAt(x,z))grid[z][x]='#';
});

// ---------- water ----------
const blob=(x,z,cx,cz,rx,rz)=>Math.hypot((x-cx)/rx,(z-cz)/rz)+(ragged(x,z)-.5)*.24;
const lake=(x,z)=>Math.min(blob(x,z,42,33,14,9.5),blob(x,z,50,28,9,7),blob(x,z,33,37,7,5.5));
export const ISLE={x:45,z:30,r:3.2};
const isle=(x,z)=>Math.hypot(x-ISLE.x,(z-ISLE.z)*1.15)+(fine(x,z)-.5)<ISLE.r;
each(0,0,OLD_COLS-1,OLD_ROWS-1,(x,z)=>{
  if(grid[z][x]==='#')return;
  const far=lake(x,z);
  if(far<1&&!isle(x,z))(far<.84?water:shallow).add(cellKey(x,z));
});
// Wading depth all round the isle.
each(ISLE.x-6,ISLE.z-6,ISLE.x+6,ISLE.z+6,(x,z)=>{
  if(isle(x,z)||!water.has(cellKey(x,z)))return;
  if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>isle(x+dx,z+dz))){water.delete(cellKey(x,z));shallow.add(cellKey(x,z));}
});
// The beck runs from the falls under the Greyback down into the lake.
export const FALLS={x:28,z:5,tall:5};
const BECK=[[28,6],[29,10],[28,14],[29,18],[30,22],[31,27],[32,31],[34,35]];
for(let i=1;i<BECK.length;i++){
  const [ax,az]=BECK[i-1],[bx,bz]=BECK[i],long=Math.max(Math.abs(bx-ax),Math.abs(bz-az));
  for(let step=0;step<=long;step++){
    const x=Math.round(ax+(bx-ax)*step/long),z=Math.round(az+(bz-az)*step/long);
    each(x,z,x+1,z,(u,v)=>{if(!water.has(cellKey(u,v))){grid[v][u]='.';shallow.add(cellKey(u,v));}});
  }
}
// The pool it falls into.
each(25,6,32,10,(x,z)=>{if(Math.hypot((x-28.5)/3,(z-7.5)/2.2)<1&&grid[z][x]!=='#')(Math.hypot(x-28.5,z-7.5)<1.6?water:shallow).add(cellKey(x,z));});
// Rock the water comes off.
each(26,2,30,5,(x,z)=>{grid[z][x]='#';water.delete(cellKey(x,z));shallow.delete(cellKey(x,z));});
// Sand along the shore.
each(0,0,OLD_COLS-1,OLD_ROWS-1,(x,z)=>{
  const id=cellKey(x,z);
  if(grid[z][x]==='#'||water.has(id)||shallow.has(id))return;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(shallow.has(cellKey(x+dx,z+dz))&&lake(x,z)<1.3)sand.add(id);
});

// ---------- bridges, docks and trails ----------
const plank=(x0,z0,x1,z1)=>each(x0,z0,x1,z1,(x,z)=>{const id=cellKey(x,z);planks.add(id);water.delete(id);shallow.delete(id);sand.delete(id);grid[z][x]='.';});
/** The dock at Perrin's Landing, out into deep water. */
export const DOCK={x:40,z:38};
plank(40,38,41,45);
plank(38,38,43,39);
// A footbridge over the beck on the north road.
plank(29,24,32,25);
const trail=(...points)=>{
  for(let i=1;i<points.length;i++){
    let [x,z]=points[i-1];const [bx,bz]=points[i];
    while(x!==bx||z!==bz){
      // Trails wander: the longer way still to go is stepped more often, but not always.
      const dx=Math.sign(bx-x),dz=Math.sign(bz-z),ax=Math.abs(bx-x),az=Math.abs(bz-z);
      if(dx&&(!dz||random()<ax/(ax+az)))x+=dx;else z+=dz;
      each(x,z,x+1,z+1,(u,v)=>{const id=cellKey(u,v);if(grid[v][u]!=='#'&&!water.has(id)&&!planks.has(id)&&!ledgeAt(u,v)&&!stairAt(u,v)){path.add(id);sand.delete(id);}});
    }
  }
};
trail([71,56],[60,55],[50,50],[42,47]);              // the road down to the landing
trail([42,47],[30,47],[22,44],[13,40],[11,35]);      // into Pinewood and the deer glade
trail([30,47],[20,48],[17,47]);                      // Mother Sorrel's door
trail([22,44],[14,52],[10,54]);                      // the old watchtower
trail([60,55],[66,46],[67,37]);                      // up into Sunmeadow
trail([67,37],[64,25],[65,15],[65,12]);              // to the Rattletooth camp
trail([64,25],[54,19],[44,20],[34,24],[30,24]);      // the north road to the bridge
trail([30,24],[24,25],[21,23]);                      // the foot of the Greyback
trail([24,25],[13,26],[6,26]);                       // the owlbear's side of the hill

// ---------- places ----------
// Each is a region of the map with a name and a few words, said when a hero first walks into it.
const PLACES=[
  // The first is where a party comes in.
  COUNTRY_PLACES[0],
  ['trailhead','The Trailhead',71,56,6,'The North Road comes into the vale by a leaning signpost. Beyond it: water, pines, and the long grey shoulder of the mountain.'],
  ['landing',"Perrin's Landing",42,46,6,'Nets steam in the sun. An old dwarf mends a line beside boats that knock softly against the dock.'],
  ['isle','Heron Isle',ISLE.x,ISLE.z,4,'A willow leans over a ring of white stones. A heron regards you, then goes back to its fishing.'],
  ['falls','Greyback Falls',28,9,6,'Cold spray and a steady roar. The pool under the falls is clear to the bottom.'],
  ['summit','The Summit',8,4,4,'The wind drops. All Glasswater lies below, bright as a dropped coin.'],
  ['upper','The High Ledge',12,9,5,'Thin grass and old snow in the cracks. One more flight to the top.'],
  ['lower','The Low Ledge',16,16,7,'Steps cut long ago climb the side of the Greyback.'],
  ['owlbear','Claw Hollow',7,27,5,'Bark hangs in strips from the pines, and something has left a great many feathers.'],
  ['glade','Deer Glade',11,35,6,'Light falls in bars across long grass. Something watches from the trees, then does not.'],
  ['sorrel',"Sorrel's Garden",17,47,5,'Bundles of herbs hang from the eaves of a small round house. It smells of mint and woodsmoke.'],
  ['tower','The Fallen Watchtower',10,55,6,'Half a tower, wrapped in ivy. Somebody has lit a fire against its wall, and not long ago.'],
  ['camp','Rattletooth Camp',65,11,8,'Hide tents, a palisade of sharpened stakes, and a smell that reaches you before the drums do.'],
  ['meadow','Sunmeadow',66,40,9,'Waist-high flowers, loud with bees.'],
  ['stones','The Standing Stones',69,35,4,'Seven stones lean together as if sharing a secret. The air between them is very still.'],
  ['shore','Glasswater Lake',42,33,15,'The water is so still that the mountain hangs upside down in it.'],
  ['pines','Pinewood',20,42,13,'Old pines, soft needles underfoot, and birdsong somewhere high up.'],
  ['road','The Hill Road',48,21,9,'A cart track under the hill, with the lake shining off to the south.'],
  ...COUNTRY_PLACES.slice(1),
  ...SOUTH_PLACES,
  ['cavepath','The Elderwood Cave',6,97,5,'A hole in the hillside, breathing cold. Somebody has hung a lantern hook beside it and never come back for it.'],
  ['eastroad','The East Road',201,105,5,'The track leaves Eastwood and runs on between tall hedges. A long way off, one window is lit.'],
];
export const placeSpot=id=>{const [,,x,z]=PLACES.find(([place])=>place===id);return {x,z};};

// ---------- what stands on it ----------
const scenery=[];
const keep=new Set([...path,...planks,...stone]);
/** Squares clear of everything, for people, camps and arrivals. */
const clearing=(cx,cz,r)=>each(cx-r,cz-r,cx+r,cz+r,(x,z)=>{if(Math.hypot(x-cx,z-cz)<=r+.3)keep.add(cellKey(x,z));});
const dry=(x,z)=>inside(x,z)&&grid[z][x]==='.'&&!water.has(cellKey(x,z))&&!shallow.has(cellKey(x,z))&&!planks.has(cellKey(x,z));
/** Stand something on a square. `block` stops feet; `rough` slows them; `shield` gives cover. */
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

// Camps, houses and landmarks first: the trees are planted round them.
clearing(71,56,3);clearing(42,46,4);clearing(65,11,6);clearing(17,48,3);clearing(10,55,4);clearing(69,35,3);clearing(11,35,3);
clearing(6,27,4);clearing(9,28,2);clearing(ISLE.x,ISLE.z,1);
for(const flight of STAIRS)each(flight.x-1,flight.z-1,flight.x+2,flight.z+3,(x,z)=>keep.add(cellKey(x,z)));

stand('signpost',73,54,{block:true});stand('lantern',69,58,{block:true});
// Perrin's Landing.
stand('shack',44,47,{block:true,wide:3,deep:2,over:true});
each(44,47,46,48,(x,z)=>{solid.add(cellKey(x,z));taken.add(cellKey(x,z));});
stand('netrack',37,45,{block:true});stand('net',38,46,{rough:true});stand('crate',43,44,{block:true,shield:true});stand('barrel',46,45,{block:true,shield:true});
stand('campfire',39,48,{block:true});stand('log',38,48,{rough:true});stand('log',39,50,{rough:true});
export const BOATS=[{id:'dock-a',x:39,z:41},{id:'dock-b',x:42,z:41}];
for(const boat of COUNTRY_BOATS)BOATS.push(boat);
for(const boat of BOATS)scenery.push({kind:'boat',x:boat.x,z:boat.z,id:boat.id});
/** Where a rowed boat puts ashore on Heron Isle. */
export const ISLE_LANDING={x:45,z:32};
scenery.push({kind:'boat',x:ISLE_LANDING.x-2,z:ISLE_LANDING.z+2,id:'isle'});
stand('willow',45,29,{block:true});for(const [x,z] of [[43,30],[47,29],[46,31],[44,28]])stand('whitestone',x,z,{rough:true});
// Sorrel's house and garden.
stand('hut',16,46,{block:true,over:true});each(15,45,17,46,(x,z)=>{solid.add(cellKey(x,z));taken.add(cellKey(x,z));});
stand('drying',19,46,{block:true});stand('cauldron',18,49,{block:true});
for(const [x,z] of [[14,49],[15,50],[14,51],[20,50],[21,49]])stand('garden',x,z,{rough:true});
// The Rattletooth camp: a palisade on the north and east with the gap facing the road.
for(let x=58;x<=73;x+=1)if(x<63||x>68)stand('palisade',x,6+(x%5===0?1:0),{block:true});
for(let z=7;z<=17;z++)stand('palisade',73,z,{block:true});
for(const [x,z] of [[60,9],[69,9],[70,14]])stand('tent',x,z,{block:true,wide:2}),solid.add(cellKey(x+1,z)),taken.add(cellKey(x+1,z));
stand('watchtower',59,14,{block:true});
stand('campfire',65,11,{block:true});stand('log',63,11,{rough:true,shield:true});stand('log',67,12,{rough:true,shield:true});
for(const [x,z] of [[62,8],[68,15],[61,13]])stand('crate',x,z,{block:true,shield:true});
stand('flag',63,7,{block:true});stand('flag',68,7,{block:true});stand('bones',71,11,{rough:true});
// The fallen watchtower.
stand('ruin',8,53,{block:true,over:true});each(7,52,9,53,(x,z)=>{solid.add(cellKey(x,z));taken.add(cellKey(x,z));});
for(const [x,z] of [[6,56],[13,53],[12,58],[7,58]])stand('rubble',x,z,{rough:true,shield:true});
stand('campfire',11,55,{block:true});stand('tent',13,56,{block:true});stand('statue',5,54,{block:true});
// The standing stones.
for(let i=0;i<7;i++){const a=i/7*Math.PI*2;stand('menhir',Math.round(69+Math.cos(a)*3),Math.round(35+Math.sin(a)*3),{block:true,shield:true});}
stand('altar',69,35,{block:true});
// Claw Hollow, the owlbear's.
stand('cave',4,24,{block:true,over:true});each(3,23,5,24,(x,z)=>{solid.add(cellKey(x,z));taken.add(cellKey(x,z));});
for(const [x,z] of [[6,29],[9,28],[5,26]])stand('bones',x,z,{rough:true});
// The summit.
stand('cairn',6,4,{block:true});stand('flag',7,3,{block:true,over:true});

// Berries, mushrooms and herbs that can be gathered. Each grows back.
export const FORAGE=[];
const forage=(kind,x,z)=>{
  const id=kind+'-'+x+'-'+z;
  if(stand(kind,x,z,{rough:true,id}))FORAGE.push({id,kind,x,z});
};
for(const [x,z] of [[24,38],[25,39],[18,33],[7,41],[8,42],[28,52],[29,53],[16,57],[53,49],[54,50],[75,30],[74,29]])forage('berries',x,z);
for(const [x,z] of [[5,37],[6,38],[21,55],[22,55],[9,46],[34,52],[4,31]])forage('mushrooms',x,z);
for(const [x,z] of [[23,30],[34,13],[35,14],[62,44],[71,42],[14,18],[8,9]])forage('herbs',x,z);
// Moonberries grow only high on the Greyback.
forage('moonberries',17,8);forage('moonberries',10,5);

// ---------- the city and the country round the old vale ----------
export const HOUSES=[];
// The country draws its own numbers, so that the old vale's trees stand where they always have.
const country=layCountry({grid,water,shallow,planks,path,sand,solid,slow,cover,taken,keep,scenery,platforms,random:seeded(20261225),ragged,grove,
  cellKey,each,stand,clearing,dry});
HOUSES.push(...country.buildings);
for(const [kind,x,z] of country.forage)forage(kind,x,z);

// ---------- trees, bushes and flowers ----------
const near=(x,z,cx,cz,r)=>Math.hypot(x-cx,z-cz)<r;
each(0,0,OLD_COLS-1,OLD_ROWS-1,(x,z)=>{
  const id=cellKey(x,z);
  if(!dry(x,z)||keep.has(id)||taken.has(id)||sand.has(id))return;
  const rim=Math.min(x,COLS-1-x,ROWS-1-z),n=grove(x,z),roll=random();
  // A thick wall of wood closes the sides of the vale.
  const low=false;
  if(rim<2||rim<4&&roll<.6){stand(roll<.5?'pine':'oak',x,z,{block:true,big:!low&&roll<.3,low});return;}
  const pinewood=near(x,z,17,42,17)||near(x,z,6,33,9)||near(x,z,22,57,9)||near(x,z,38,57,8);
  const meadow=near(x,z,66,40,12)||near(x,z,58,48,7);
  const north=z<23&&x>33&&x<58;
  if(pinewood){
    if(n>.48&&roll<.42)stand('pine',x,z,{block:true,big:roll<.12});
    else if(roll<.07)stand(roll<.035?'bush':'fern',x,z,{rough:true,shield:roll<.035});
    else if(roll<.09)stand('stump',x,z,{rough:true});
    else if(roll<.16)stand('tuft',x,z);
  }else if(meadow){
    if(roll<.2)stand('flowers',x,z);else if(roll<.34)stand('tallgrass',x,z,{rough:true});else if(roll<.35)stand('blossom',x,z,{block:true});
  }else if(north&&n>.55){
    if(roll<.3)stand(roll<.2?'pine':'deadtree',x,z,{block:true});else if(roll<.36)stand('boulder',x,z,{block:true,shield:true});
  }else{
    if(n>.66&&roll<.3)stand(roll<.2?'oak':roll<.285?'pine':'blossom',x,z,{block:true,big:roll<.07});
    else if(roll<.015)stand('boulder',x,z,{block:true,shield:true});
    else if(roll<.04)stand('bush',x,z,{rough:true,shield:true});
    else if(roll<.09)stand('flowers',x,z);
    else if(roll<.2)stand('tuft',x,z);
  }
});
// Snow and stones on the high ground.
for(const {x,z,ft,kind} of cells)if(!kind&&ft>=10&&!taken.has(cellKey(x,z))&&random()<.07)
  stand(ft>=20?'snowrock':'rock',x,z,{rough:true,shield:true,over:true});
// Reeds, lilies and the odd boulder at the water's edge.
for(const id of shallow){
  const [x,z]=id.split(':').map(Number),roll=random();
  if(planks.has(id)||taken.has(id)||Math.hypot(x-28.5,z-7.5)<2.5)continue;
  if(roll<.2)scenery.push({kind:'reeds',x,z});else if(roll<.3)scenery.push({kind:'lily',x,z});
}
for(const id of water){
  const [x,z]=id.split(':').map(Number);
  if(random()<.02)scenery.push({kind:'lily',x,z});
}

// ---------- south to Thistledown ----------
laySouth({grid,water,shallow,path,sand,solid,slow,cover,taken,keep,scenery,cobble:country.cobble,field:country.field,built:country.built,
  buildings:HOUSES,random:seeded(20261227),grove,cellKey,each,stand,clearing,dry,forage},{top:WORLD_ROWS,cols:COLS,rows:ROWS,shop:TOWN_SHOPS.village});

// ---------- east, to the Count's country ----------
/** Where the east road leaves the map, where a party comes back in, and the signpost beside it. */
export const EAST_EXIT={x:206,y:105},EAST_ARRIVAL={x:203,y:105};
export const EAST_POST={id:'eastroad',name:'The East Road',x:200,z:103,land:[200,105],place:'The East Road'};
// Cut through the last of the wood after everything is planted, so no tree anywhere else moves.
{
  const open=(x,z)=>{
    const id=cellKey(x,z);
    grid[z][x]='.';
    for(const set of [solid,slow,cover,taken,water,shallow,sand])set.delete(id);
    for(let i=scenery.length-1;i>=0;i--)if(scenery[i].x===x&&scenery[i].z===z)scenery.splice(i,1);
    keep.add(id);
  };
  each(196,103,207,107,open);
  for(let x=196;x<COLS;x++)for(const z of [105,106])path.add(cellKey(x,z));
  stand('signpost',EAST_POST.x,EAST_POST.z,{block:true,over:true});
}

// ---------- west, to the caves ----------
/** The mouth of the Deep Ways under the Elderwood, where a party comes back out, and the signpost beside it. */
export const CAVE_EXIT={x:3,y:97},CAVE_ARRIVAL={x:6,y:98};
export const CAVE_POST={id:'cavepath',name:'The Elderwood Cave',x:10,z:96,land:[10,98],place:'The Elderwood Cave'};
{
  const open=(x,z)=>{
    const id=cellKey(x,z);
    grid[z][x]='.';
    for(const set of [solid,slow,cover,taken,water,shallow,sand])set.delete(id);
    for(let i=scenery.length-1;i>=0;i--)if(scenery[i].x===x&&scenery[i].z===z)scenery.splice(i,1);
    keep.add(id);
  };
  each(1,93,8,100,open);
  for(const [ax,az,bx,bz] of [[3,98,11,98],[11,98,18,103]])for(let step=0,long=Math.max(Math.abs(bx-ax),Math.abs(bz-az));step<=long;step++){
    const x=Math.round(ax+(bx-ax)*step/long),z=Math.round(az+(bz-az)*step/long);
    each(x,z,x+1,z+1,(u,v)=>{open(u,v);path.add(cellKey(u,v));});
  }
  stand('cave',3,94,{over:true});
  for(const [x,z] of [[2,94],[3,94],[4,94],[2,95],[4,95]])solid.add(cellKey(x,z));
  stand('signpost',CAVE_POST.x,CAVE_POST.z,{block:true,over:true});
}

// ---------- every walkable square must be reachable ----------
export const ARRIVAL=CITY_ARRIVAL;
/** Squares a walker can reach from the arrival, up and down stairs only. */
function reached(){
  const heights=new Int16Array(COLS*ROWS),shut=new Uint8Array(COLS*ROWS);
  for(const platform of platforms)for(const cell of platform.cells)heights[cell.z*COLS+cell.x]=cell.ft*2;
  for(let z=0;z<ROWS;z++)for(let x=0;x<COLS;x++)if(grid[z][x]==='#')shut[z*COLS+x]=1;
  for(const set of [water,solid])for(const id of set){const [x,z]=id.split(':').map(Number);shut[z*COLS+x]=1;}
  const first=ARRIVAL.z*COLS+ARRIVAL.x,seen=new Uint8Array(COLS*ROWS),queue=[first],found=new Set();
  seen[first]=1;
  for(let next=0;next<queue.length;next++){
    const at=queue[next],x=at%COLS,z=(at-x)/COLS;
    found.add(cellKey(x,z));
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,nz=z+dz,to=nz*COLS+nx;
      // Heights are kept doubled, so half feet stay whole: a step of five feet is ten.
      if(!inside(nx,nz)||seen[to]||shut[to]||Math.abs(heights[to]-heights[at])>10)continue;
      seen[to]=1;queue.push(to);
    }
  }
  return found;
}
// A pocket the trees have closed off is opened up again, or filled in where nothing was meant to be there.
{
  const open=(x,z)=>inside(x,z)&&grid[z][x]!=='#'&&!water.has(cellKey(x,z))&&!solid.has(cellKey(x,z));
  const can=reached();
  each(0,0,COLS-1,ROWS-1,(x,z)=>{
    const id=cellKey(x,z);
    if(!open(x,z)||can.has(id)||Math.hypot(x-ISLE.x,z-ISLE.z)<7||Math.hypot(x-MERE_ISLE.x,z-MERE_ISLE.z)<8)return;
    solid.add(id);
    // A back yard shut in by houses stays a yard.
    if(!taken.has(id)&&dry(x,z)&&!inCity(x,z)){taken.add(id);scenery.push({kind:'pine',x,z});}
  });
}

// ---------- areas, for names, fog and drawing in pieces ----------
const PATCH=10;
const rooms=PLACES.map(([id,name,x,z,r,text],index)=>({index,id,type:index?'wild':'entrance',name,text,cx:x,cz:z,r,
  x:Math.max(0,x-r),z:Math.max(0,z-r),w:Math.min(COLS,x+r+1)-Math.max(0,x-r),d:Math.min(ROWS,z+r+1)-Math.max(0,z-r),safe:true}));
const patches=new Map();
const smallest=[...rooms].sort((a,b)=>a.r-b.r);
const area=Array.from({length:ROWS},(_,z)=>Array.from({length:COLS},(_,x)=>{
  // The smallest named place a square lies well inside, else the patch of country it is part of.
  const named=smallest.find(room=>(x-room.cx)**2+(z-room.cz)**2<=room.r*room.r);
  if(named)return named.index;
  const patch=Math.floor(x/PATCH)+':'+Math.floor(z/PATCH);
  if(!patches.has(patch))patches.set(patch,rooms.length+patches.size);
  return patches.get(patch);
}));

// ---------- who and what is met ----------
export const PEOPLE=[
  {hubId:'perrin',name:'Old Perrin',x:40,z:46,sprite:'dwarf_m',face:[0,-1],
    lines:['Fish bite best when you stop wanting them to.','Red sky tonight. The carp will be up.','I have rowed this lake sixty summers and it still surprises me.']},
  {hubId:'sorrel',name:'Mother Sorrel',x:17,z:48,sprite:'elf_f',face:[1,0],
    lines:['Moonberries only grow where the wind is mean.','Wash that mushroom before you even think about it.','The deer know you by your footsteps. Walk softly.']},
  {hubId:'wilds-hob',name:'Hob the Peddler',x:66,z:48,sprite:'npc_peddler',face:[-1,0],
    lines:['Bait, biscuits and news, friend. The news is free.','Goblins up the north road. You never heard it from me.']},
];
/** Everyone who stands about: the three of the old vale, and the townsfolk. */
export const FOLK=[...PEOPLE,...TOWNSFOLK];
/** Where creatures wait. `camp` groups them: a camp is cleared when all of its own are beaten. */
export const CAMPS=[
  {id:'rattletooth',name:'Rattletooth Camp',place:'camp',chest:{x:71,z:8,grade:'iron',gp:6},
    foes:[['Goblin Boss','Grubnak',66,9],['Goblin','Rattletooth Goblin 1',63,10],['Goblin','Rattletooth Goblin 2',68,11],['Goblin','Rattletooth Goblin 3',62,14],['Wolf','Camp Wolf',68,14]]},
  {id:'tower',name:'The Watchtower Scouts',place:'tower',chest:{x:7,z:55,grade:'wooden',gp:3},
    foes:[['Goblin','Tower Scout 1',10,57],['Goblin','Tower Scout 2',9,55],['Bandit','Deserter',12,54]]},
  {id:'owlbear',name:'Claw Hollow',place:'owlbear',chest:{x:4,z:27,grade:'iron',gp:5},minLevel:3,
    foes:[['Owlbear','Old Scratch',6,27]]},
  ...COUNTRY_CAMPS,
];
export const CHESTS=[
  {id:'chest-isle',x:46,z:28,grade:'wooden',gp:4},
  ...COUNTRY_CHESTS,
  ...CAMPS.map(camp=>({id:'chest-'+camp.id,...camp.chest,camp:camp.id})),
  ...SOUTH_CHESTS,
];
for(const chest of CHESTS){
  const id=cellKey(chest.x,chest.z);
  // A chest stands on open ground.
  for(let i=scenery.length-1;i>=0;i--)if(scenery[i].x===chest.x&&scenery[i].z===chest.z){scenery.splice(i,1);solid.delete(id);slow.delete(id);cover.delete(id);}
}
export const FIRES=[{id:'landing',x:39,z:48},{id:'camp',x:65,z:11},{id:'tower',x:11,z:55},...COUNTRY_FIRES];
/** Places a long look is worth taking. */
export const VIEWS=[{id:'overlook',name:'Lantern Hill',x:168,z:127},{id:'summit',name:'The Summit',x:7,z:4},{id:'dock',name:'The end of the dock',x:40,z:38},{id:'isle',name:'Heron Isle',x:45,z:31}];
/** Where wildlife lives: the board draws them, and coming close is noted in the field journal. */
export const WILDLIFE=[
  {kind:'deer',x:10,z:35,n:3,range:4},{kind:'deer',x:60,z:46,n:2,range:4},
  {kind:'rabbit',x:66,z:42,n:4,range:6},{kind:'rabbit',x:52,z:48,n:2,range:4},
  {kind:'fox',x:26,z:44,n:1,range:6},
  {kind:'duck',x:36,z:36,n:3,range:3,swims:true},{kind:'duck',x:50,z:27,n:2,range:3,swims:true},
  {kind:'heron',x:47,z:31,n:1,range:1},
  {kind:'frog',x:33,z:32,n:3,range:3},{kind:'frog',x:27,z:11,n:2,range:2},
  {kind:'raccoon',x:48,z:50,n:1,range:4},
  {kind:'cub',x:9,z:30,n:1,range:2},
  {kind:'cat',x:19,z:48,n:1,range:2},
  {kind:'dog',x:41,z:47,n:1,range:3},
  {kind:'chicken',x:13,z:47,n:3,range:2},
  ...COUNTRY_WILDLIFE,
  ...SOUTH_WILDLIFE,
];

// Small things to come across, off the roads and well away from anybody's door.
const spots=(list,r)=>list.map(spot=>({x:spot.x,z:spot.z??spot.y,r}));
const raised=new Set(platforms.flatMap(platform=>platform.cells.map(cell=>cellKey(cell.x,cell.z))));
const made=layFinds({seed:20261230,cols:COLS,rows:ROWS,area:'vale-',count:44,reached:reached(),scenery,solid,slow,cover,taken,cellKey,
  open:(x,z)=>dry(x,z)&&![path,country.cobble,country.field,country.built,country.bridges,keep,raised].some(set=>set.has(cellKey(x,z)))&&
    ![-1,0,1].some(dx=>[-1,0,1].some(dz=>raised.has(cellKey(x+dx,z+dz)))),
  avoid:[...spots(FOLK,8),...spots(CHESTS,5),...spots(CAMPS.flatMap(camp=>camp.foes.map(([,,x,z])=>({x,z}))),10),...spots(WAYPOSTS,5),...spots(FIRES,6),
    ...spots(FORAGE,4),...spots([ARRIVAL,EAST_ARRIVAL,CAVE_ARRIVAL,EAST_EXIT,CAVE_EXIT,{x:69,z:35},{x:6,z:4},ISLE,MERE_ISLE],10),
    // Not in the city or the town's own streets.
    {x:133,z:110,r:48},{x:128,z:221,r:24}]});
export const VALE_FINDS=made.finds;
WILDLIFE.push(...made.wildlife);

const rows=grid.map(line=>line.join(''));
export const valeFloor={
  version:1,revision:6,id:VALE,style:'wilds',theme:'wilds',seed:20261224,title:'Glasswater Vale',cols:COLS,rows:ROWS,
  grid:rows,area,rooms:rooms.map(({index,type,name,text,x,z,w,d,safe})=>({index,type,name,text,x,z,w,d,safe})),
  halls:[],doors:[],props:[],chests:CHESTS.map(({id,x,z,grade,gp})=>({id,x,z,grade,gp})),foes:[],fights:[],litter:[],rugs:[],sconces:[],decor:[],
  start:[0,1,-1,2,-2,3].flatMap(dx=>[[ARRIVAL.x+dx,ARRIVAL.z],[ARRIVAL.x+dx,ARRIVAL.z+1]]),
  platforms,outdoors:true,shelters:[],
  wilds:{
    water:[...water],shallow:[...shallow],planks:[...planks],path:[...path],sand:[...sand],stone:[...stone],
    cobble:[...country.cobble],field:[...country.field],built:[...country.built],bridges:[...country.bridges],buildings:HOUSES,
    scenery,falls:FALLS,wildlife:WILDLIFE,fires:FIRES,chunk:CHUNK,
  },
};
paintGround(VALE,{road:[...path,...country.cobble,...country.bridges,...planks],soft:[...sand,...country.field]});
/** What the board draws from: the same floor, its squares gathered into the pieces it builds one at a time. */
export const boardFloor={...valeFloor,area:Array.from({length:ROWS},(_,z)=>Array.from({length:COLS},(_,x)=>
  Math.floor(z/CHUNK)*Math.ceil(COLS/CHUNK)+Math.floor(x/CHUNK)))};
// Cover is kept with the walls, as the delve's furniture keeps it.
const marked=rows.map((line,z)=>[...line].map((mark,x)=>cover.has(cellKey(x,z))&&mark==='.'?'c':mark).join(''));

// The map that travels with the room is kept small: the scenery is the same in every browser, so it is not sent.
const {area:_area,wilds:_wilds,...light}=valeFloor;
export const valeMap=floorMap({...light,world:VALE_ID},{module:'YPHub',key:VALE,id:VALE_ID,sceneId:'hub:'+VALE,title:'Glasswater Vale',caption:'Glasswater Vale'});
/**
 * Straight runs of wall joined into pieces up to four squares long. A country this size has more one-square
 * edges than a room may hold, and nothing here needs them apart: the squares behind them are solid anyway.
 */
function joinWalls(walls){
  const lines=new Map();
  for(const wall of walls){
    const upright=wall.x1===wall.x2,key=[upright,upright?wall.x1:wall.y1,wall.blocksVision===false].join();
    if(!lines.has(key))lines.set(key,[]);
    lines.get(key).push({at:upright?wall.y1:wall.x1,wall});
  }
  const joined=[];
  for(const line of lines.values()){
    let run=null;
    for(const {at,wall} of line.sort((a,b)=>a.at-b.at)){
      const upright=wall.x1===wall.x2,end=upright?'y2':'x2',start=upright?'y1':'x1';
      if(run&&run[end]===at&&run[end]-run[start]<4)run[end]=at+1;
      else joined.push(run={...wall});
    }
  }
  return joined;
}
valeMap.wallData=floorWalls({...valeFloor,grid:marked});
valeMap.wallData.walls=joinWalls(valeMap.wallData.walls);

/** What the ground itself does to whoever walks on it: deep water and trunks stop them, brush slows them. */
export function valeTerrain(){
  const terrain={};
  for(const id of slow)terrain[id]='difficult';
  for(const id of shallow)if(!planks.has(id))terrain[id]='water';
  for(const id of solid)terrain[id]='solid';
  for(const id of water)terrain[id]='deep';
  return terrain;
}
/** Whether a square is water of any depth, for fishing and boats. */
export const waterAt=(x,z)=>water.has(cellKey(x,z))||shallow.has(cellKey(x,z));
export const walkable=(x,z)=>inside(x,z)&&rows[z][x]!=='#'&&!water.has(cellKey(x,z))&&!solid.has(cellKey(x,z));
export {reached as valeReach};
