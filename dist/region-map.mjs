// Builds one region of the open country from a short description of it: the ground, what stands on it, who is
// there, and everything walking, camps, chests and signposts need to know. The same at every table: nothing
// here rolls during play. The regions themselves are in region-*.mjs.
import {floorMap} from './floor-map.mjs';
import {paintGround} from './ground.mjs';
import {floorWalls} from './dungeon-generator.mjs';
import {seeded} from './delve-loot.mjs';
import {layFinds} from './wild-finds.mjs';

const CHUNK=16,PATCH=10;
const cellKey=(x,z)=>x+':'+z;

/** Runs of wall joined up to four squares long: far fewer to save and to see past. */
export function joinWalls(walls){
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

/** Smooth noise from 0 to 1, for groves and ragged edges. */
export function noise(seed,scale){
  const at=(x,z)=>{const n=Math.sin(x*127.1+z*311.7+seed*74.7)*43758.5453;return n-Math.floor(n);};
  const ease=t=>t*t*(3-2*t);
  return (x,z)=>{
    const u=x/scale,v=z/scale,i=Math.floor(u),j=Math.floor(v),a=ease(u-i),b=ease(v-j);
    return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;
  };
}

/**
 * `spec.lay(tools)` paints the region. `spec.base` is what it starts as: 'open' ground with a rim of rock, or
 * solid 'rock' to be tunnelled out. Returns the area as wild-areas.mjs lists it.
 *
 * Laying a region takes real time, and the worker that keeps the rooms has too little of it when it starts and
 * no use for the ground at all. So what the description already says is there at once, and the rest is laid the
 * first time somebody asks for it.
 */
export function buildRegion(spec){
  const {key,id,title,arrival,biome,folk=[],camps=[],sites={},fires=[],posts=[]}=spec;
  const region={
    key,world:id,title,journal:spec.journal??title.replace(/^The /,'the '),biome,
    folk,townsfolk:folk,camps,sites,fires,posts,
    arrival,safe:spec.safe??[{x:arrival.x,z:arrival.y,r:8}],trail:id+':trail:',reserve:spec.reserve??[],
    rescue:spec.rescue,exits:spec.exits??[],quiet:spec.quiet,meetings:spec.meetings,
  };
  let laid=null;
  for(const name of ['map','floor','board','terrain','reach','walkable','waterAt','wildlife','forage','finds','chests']){
    Object.defineProperty(region,name,{enumerable:true,get:()=>(laid??=layRegion(spec))[name]});
  }
  return region;
}
function layRegion(spec){
  const {key,id,title,cols,rows,seed,revision=2,base='open',biome,underground=false,gloom=[],arrival,folk=[],camps=[],chests=[],
    posts=[],sites={},wildlife=[],fires=[],places=[],forage=[],lay,scatter,molten=false}=spec;
  // What a camp keeps is a chest like any other, shut while its owners are about.
  const allChests=[...chests,...camps.filter(camp=>camp.chest).map(camp=>({id:'chest-'+camp.id,...camp.chest,camp:camp.id}))];
  const random=seeded(seed),ragged=noise(seed+3,4);
  const grid=Array.from({length:rows},()=>Array(cols).fill(base==='rock'?'#':'.'));
  const water=new Set(),shallow=new Set(),planks=new Set(),bridges=new Set(),path=new Set(),sand=new Set(),stone=new Set(),
    cobble=new Set(),field=new Set(),built=new Set(),pit=new Set(),ice=new Set();
  const solid=new Set(),slow=new Set(),cover=new Set(),taken=new Set(),keep=new Set();
  const scenery=[],buildings=[];
  const inside=(x,z)=>x>=0&&z>=0&&x<cols&&z<rows;
  const each=(x0,z0,x1,z1,make)=>{for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)if(inside(x,z))make(x,z,cellKey(x,z));};
  /** The squares of a ragged round, `rx` by `rz` squares. */
  const round=(cx,cz,rx,rz,make,rough=.34)=>each(cx-rx-2,cz-rz-2,cx+rx+2,cz+rz+2,(x,z,id_)=>{
    if(Math.hypot((x-cx)/Math.max(1,rx),(z-cz)/Math.max(1,rz))<=1+(ragged(x,z)-.5)*rough*2)make(x,z,id_);
  });
  const dry=(x,z)=>inside(x,z)&&grid[z][x]==='.'&&!['water','shallow','planks','pit'].some(name=>sets[name].has(cellKey(x,z)));
  const sets={water,shallow,planks,pit};
  /** Stone over a square, unless a building or a way already has it. */
  const stoneUp=(x,z,id_)=>{
    if(built.has(id_)||keep.has(id_))return;
    grid[z][x]='#';
    for(const set of [water,shallow,planks,bridges,pit,ice,path,cobble,sand,stone])set.delete(id_);
  };
  const open=(x,z,id_)=>{if(!built.has(id_))grid[z][x]='.';};
  function stand(kind,x,z,{block=false,rough=false,shield=false,over=false,...extra}={}){
    const id_=cellKey(x,z);
    if(!inside(x,z)||!over&&(taken.has(id_)||!dry(x,z)))return false;
    if(over&&grid[z][x]==='#'&&!built.has(id_))grid[z][x]='.';
    taken.add(id_);
    scenery.push({kind,x,z,...extra});
    if(block)solid.add(id_);
    if(rough)slow.add(id_);
    if(shield)cover.add(id_);
    return true;
  }
  /** Ground kept open and bare: nothing is scattered on it. */
  const clearing=(cx,cz,r)=>each(cx-r,cz-r,cx+r,cz+r,(x,z,id_)=>{
    if(Math.hypot(x-cx,z-cz)>r+.3||built.has(id_))return;
    open(x,z,id_);keep.add(id_);
    for(const set of [water,shallow,pit])set.delete(id_);
  });
  /** A way through: it tunnels rock, and crosses water and chasms on planks. */
  function road(points,{wide=2,paint=path}={}){
    const low=-Math.floor((wide-1)/2),high=low+wide-1;
    for(let i=1;i<points.length;i++){
      const [ax,az]=points[i-1],[bx,bz]=points[i],long=Math.max(Math.abs(bx-ax),Math.abs(bz-az));
      for(let step=0;step<=long;step++){
        const x=Math.round(ax+(bx-ax)*step/long),z=Math.round(az+(bz-az)*step/long);
        each(x+low,z+low,x+high,z+high,(u,v,id_)=>{
          if(built.has(id_))return;
          open(u,v,id_);keep.add(id_);
          if(water.has(id_)||shallow.has(id_)||pit.has(id_)){
            water.delete(id_);shallow.delete(id_);planks.add(id_);
            if(!pit.has(id_))bridges.add(id_);
            return;
          }
          if(!planks.has(id_)&&paint)paint.add(id_);
        });
      }
    }
  }
  const raise=entry=>{
    const {x,z,w,d}=entry;
    each(x,z,x+w-1,z+d-1,(u,v,id_)=>{grid[v][u]='#';built.add(id_);taken.add(id_);for(const set of [keep,path,cobble,water,shallow,pit])set.delete(id_);});
    buildings.push(entry);
  };
  const tools={
    random,noise,cols,rows,cellKey,inside,each,dry,stand,clearing,road,raise,
    path,sand,stone,cobble,field,taken,keep,solid,grid,water,shallow,pit,ice,
    house:entry=>raise({storeys:2,kind:'house',chimney:true,...entry}),
    /** A tunnel or a gallery: rock taken out, without painting a trail on it. */
    dig:(points,wide=3)=>road(points,{wide,paint:null}),
    carve:(cx,cz,rx,rz=rx)=>round(cx,cz,rx,rz,open),
    mound:(cx,cz,rx,rz=rx)=>round(cx,cz,rx,rz,stoneUp,.5),
    wall:(x0,z0,x1,z1)=>each(x0,z0,x1,z1,stoneUp),
    /** Water, or whatever runs in this country in its place. */
    pool:(cx,cz,rx,rz=rx,edge=true)=>round(cx,cz,rx,rz,(x,z,id_)=>{
      if(keep.has(id_)||built.has(id_)||grid[z][x]==='#')return;
      const deep=Math.hypot((x-cx)/rx,(z-cz)/rz)<.72||!edge;
      ice.delete(id_);(deep?water:shallow).add(id_);(deep?shallow:water).delete(id_);
    }),
    stream:(points,wide=3)=>{
      for(let i=1;i<points.length;i++){
        const [ax,az]=points[i-1],[bx,bz]=points[i],long=Math.max(Math.abs(bx-ax),Math.abs(bz-az));
        for(let step=0;step<=long;step++){
          const x=Math.round(ax+(bx-ax)*step/long),z=Math.round(az+(bz-az)*step/long);
          each(x,z,x+wide-1,z+wide-1,(u,v,id_)=>{if(!keep.has(id_)&&!built.has(id_)&&grid[v][u]!=='#')water.add(id_);});
        }
      }
    },
    chasm:(cx,cz,rx,rz=rx)=>round(cx,cz,rx,rz,(x,z,id_)=>{if(!keep.has(id_)&&!built.has(id_)&&grid[z][x]!=='#'){pit.add(id_);water.delete(id_);shallow.delete(id_);}}),
    /** A frozen lake: ice that can be walked on, slowly. Paint holes in it afterwards with `pool`. */
    freeze:(cx,cz,rx,rz=rx)=>round(cx,cz,rx,rz,(x,z,id_)=>{if(grid[z][x]!=='#'){ice.add(id_);water.delete(id_);shallow.delete(id_);}}),
    pave:(x0,z0,x1,z1)=>each(x0,z0,x1,z1,(x,z,id_)=>{
      if(built.has(id_))return;
      open(x,z,id_);for(const set of [path,water,shallow,pit])set.delete(id_);
      cobble.add(id_);keep.add(id_);
    }),
  };

  // Rock round the edge of open country.
  if(base==='open')each(0,0,cols-1,rows-1,(x,z,id_)=>{if(Math.min(x,z,cols-1-x,rows-1-z)<2+ragged(x*2,z*2)*3)stoneUp(x,z,id_);});
  lay(tools);

  for(const post of posts){clearing(post.x,post.z,1);stand('signpost',post.x,post.z,{block:true,over:true});}
  for(const chest of allChests)clearing(chest.x,chest.z,1);
  for(const person of folk)clearing(person.x,person.z,1);
  for(const camp of camps)for(const [,,x,z] of camp.foes)clearing(x,z,2);
  for(const site of Object.values(sites))clearing(site.x,site.z,2);
  for(const exit of spec.exits??[])clearing(exit.square.x,exit.square.y,3);
  clearing(arrival.x,arrival.y,4);
  if(scatter)each(1,1,cols-2,rows-2,(x,z,id_)=>{
    if(dry(x,z)&&!keep.has(id_)&&!taken.has(id_)&&!cobble.has(id_))scatter(tools,x,z,random());
  });
  for(const id_ of shallow){
    const [x,z]=id_.split(':').map(Number),roll=random();
    if(!molten&&!taken.has(id_)&&!underground&&biome!=='frost'&&roll<.2)scenery.push({kind:'reeds',x,z});
  }
  const lifted=id_=>{
    const [x,z]=id_.split(':').map(Number);
    for(let i=scenery.length-1;i>=0;i--)if(scenery[i].x===x&&scenery[i].z===z)scenery.splice(i,1);
    for(const set of [solid,slow,cover,taken])set.delete(id_);
  };
  const gathered=[];
  for(const [kind,x,z] of forage){
    const name=kind+'-'+id+x+'-'+z,at=cellKey(x,z);
    if(!built.has(at))clearing(x,z,0);
    lifted(at);
    if(stand(kind,x,z,{rough:true,id:name}))gathered.push({id:name,kind,x,z});
  }
  for(const chest of allChests)lifted(cellKey(chest.x,chest.z));

  const blocked=(x,z)=>{const id_=cellKey(x,z);return grid[z][x]==='#'||water.has(id_)||pit.has(id_)||solid.has(id_);};
  /** Squares a walker can reach from the way in. */
  const reach=()=>{
    const found=new Set([cellKey(arrival.x,arrival.y)]),queue=[[arrival.x,arrival.y]];
    for(let next=0;next<queue.length;next++){
      const [x,z]=queue[next];
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=x+dx,nz=z+dz,id_=cellKey(nx,nz);
        if(!inside(nx,nz)||found.has(id_)||blocked(nx,nz))continue;
        found.add(id_);queue.push([nx,nz]);
      }
    }
    return found;
  };
  // Small things to come across, laid in whatever open ground is left off the ways.
  const spots=(list,r)=>list.map(spot=>({x:spot.x,z:spot.z??spot.y,r}));
  const made=layFinds({seed,cols,rows,biome,area:id+'-',tight:underground,count:Math.round(cols*rows/850),reached:reach(),scenery,solid,slow,cover,taken,cellKey,
    open:(x,z)=>{const id_=cellKey(x,z);// Underground every tunnel is a way kept open, so there the finds may stand in one that has no trail on it.
      return inside(x,z)&&grid[z][x]==='.'&&![water,shallow,planks,pit,path,cobble,field,built,bridges,ice,...underground?[]:[keep]].some(set=>set.has(id_));},
    avoid:[...spots(folk,7),...spots(allChests,5),...spots(camps.flatMap(camp=>camp.foes.map(([,,x,z])=>({x,z}))),9),...spots(Object.values(sites),8),
      ...spots(posts,5),...spots(fires,6),...spots(gathered,4),...spots((spec.exits??[]).map(exit=>exit.square),7),...spots([arrival],7)]});
  const life=[...wildlife,...made.wildlife];
  {
    const can=reach();
    each(0,0,cols-1,rows-1,(x,z,id_)=>{
      if(blocked(x,z)||can.has(id_))return;
      // A pocket nobody can get to is rock again, or grown over.
      if(!taken.has(id_)&&!planks.has(id_)&&!shallow.has(id_)&&!cobble.has(id_))grid[z][x]='#';
      else solid.add(id_);
    });
  }

  const rooms=places.map(([name,title_,x,z,r,text],index)=>({index,id:name,type:index?'wild':'entrance',name:title_,text,cx:x,cz:z,r,
    x:Math.max(0,x-r),z:Math.max(0,z-r),w:Math.min(cols,x+r+1)-Math.max(0,x-r),d:Math.min(rows,z+r+1)-Math.max(0,z-r),safe:true}));
  const patches=new Map(),smallest=[...rooms].sort((a,b)=>a.r-b.r);
  const area=Array.from({length:rows},(_,z)=>Array.from({length:cols},(_,x)=>{
    const named=smallest.find(room=>(x-room.cx)**2+(z-room.cz)**2<=room.r*room.r);
    if(named)return named.index;
    const patch=Math.floor(x/PATCH)+':'+Math.floor(z/PATCH);
    if(!patches.has(patch))patches.set(patch,rooms.length+patches.size);
    return patches.get(patch);
  }));
  const lines=grid.map(line=>line.join(''));
  const floor={
    version:1,revision,id:key,style:'wilds',theme:'wilds',seed,title,cols,rows,grid:lines,area,
    rooms:rooms.map(({index,type,name,text,x,z,w,d,safe})=>({index,type,name,text,x,z,w,d,safe})),
    halls:[],doors:[],props:[],chests:allChests.map(({id:chest,x,z,grade,gp})=>({id:chest,x,z,grade,gp})),foes:[],fights:[],litter:[],rugs:[],sconces:[],decor:[],
    start:[0,1,2,3].flatMap(dx=>[[arrival.x+dx,arrival.y],[arrival.x+dx,arrival.y+1]]),
    platforms:[],outdoors:!underground,shelters:[],
    wilds:{
      water:[...water],shallow:[...shallow],planks:[...planks],path:[...path],sand:[...sand],stone:[...stone],
      cobble:[...cobble],field:[...field],built:[...built],bridges:[...bridges],pit:[...pit],ice:[...ice],buildings,
      scenery,wildlife:life,fires,chunk:CHUNK,gloom,biome,...(molten&&{molten}),...(underground&&{underground}),
    },
  };
  const board={...floor,area:Array.from({length:rows},(_,z)=>Array.from({length:cols},(_,x)=>Math.floor(z/CHUNK)*Math.ceil(cols/CHUNK)+Math.floor(x/CHUNK)))};
  const marked=lines.map((line,z)=>[...line].map((mark,x)=>cover.has(cellKey(x,z))&&mark==='.'?'c':mark).join(''));
  const {area:_area,wilds:_wilds,...light}=floor;
  const map=floorMap({...light,world:id},{module:'YPHub',key,id,sceneId:'hub:'+key,title,caption:title});
  map.wallData=floorWalls({...floor,grid:marked});
  map.wallData.walls=joinWalls(map.wallData.walls);
  paintGround(key,{road:[...path,...cobble,...bridges,...planks],soft:[...sand,...field]});
  const terrain=()=>{
    const ground={};
    for(const at of slow)ground[at]='difficult';
    for(const at of ice)if(!planks.has(at))ground[at]='difficult';
    for(const at of shallow)if(!planks.has(at))ground[at]=molten?'solid':'water';
    for(const at of solid)ground[at]='solid';
    for(const at of water)ground[at]=molten?'solid':'deep';
    for(const at of pit)if(!planks.has(at))ground[at]='solid';
    return ground;
  };
  return {
    map,floor,board,terrain,reach,
    walkable:(x,z)=>inside(x,z)&&!blocked(x,z),
    waterAt:(x,z)=>!molten&&(water.has(cellKey(x,z))||shallow.has(cellKey(x,z))),
    wildlife:life,forage:gathered,finds:made.finds,chests:allChests,
  };
}
