// Arenas for a bout between two parties. Everything is laid twice at once, the second time turned half a
// circle, so whatever one side has the other has too. A floor is only kept if neither start can see into
// the other and there is more than one way across. The same seed always gives the same floor.
import {random} from './dungeon-generator.mjs';
import {floorMap} from './floor-map.mjs';

export const BOUT='Bout';
export const isBout=map=>map?.module===BOUT;

/**
 * `organic` themes carve ragged caves; the others build square halls. Each name is a prop the board
 * already draws.
 */
export const ARENAS={
  underdark:{name:'The Underdark',organic:true,pillar:'stalagmite',fire:'glowcap',cover:['mushrooms','rubble'],hazard:'spores',rough:'w',drop:2,
    titles:['The Fungal Deeps','The Silk Hollows','The Sunless Shelf','The Drowned Grotto']},
  keep:{name:'The Old Keep',organic:false,pillar:'pillar',fire:'brazier',cover:['crate','barrel','rack'],rough:null,drop:0,
    titles:['The Broken Gatehouse','The Long Gallery','The Muster Halls','The Undercroft']},
  forge:{name:'The Dragon’s Forge',organic:false,pillar:'pillar',fire:'brazier',cover:['anvil','orecart','rubble'],hazard:'vent',rough:null,drop:3,
    titles:['The Slag Channels','The Cold Foundry','The Ore Galleries','The Crucible Floor']},
  frost:{name:'The Frozen Reach',organic:true,pillar:'spire',fire:'brazier',cover:['rubble','crate'],rough:'i',drop:2,
    titles:['The Glass Shelf','The White Gully','The Frozen Ford','The Hollow Glacier']},
};

const SOLID=new Set(['#','p','f','~']);
/** Sight stops at rock and pillars; a brazier or a drop is seen over. */
const BLOCKS=new Set(['#','p']);
const STEPS=[[1,0],[-1,0],[0,1],[0,-1]];
const key=(x,z)=>x+','+z;

/** True when some line from anywhere in one square to anywhere in the other crosses nothing that blocks. */
export function canSpy(grid,a,b){
  const inset=[[.5,.5],[.06,.06],[.94,.06],[.06,.94],[.94,.94]];
  for(const [ax,az] of inset)for(const [bx,bz] of inset){
    const x1=a[0]+ax,z1=a[1]+az,x2=b[0]+bx,z2=b[1]+bz,steps=Math.ceil(Math.hypot(x2-x1,z2-z1)/.08);
    let clear=true;
    for(let i=1;i<steps&&clear;i++){
      const x=Math.floor(x1+(x2-x1)*i/steps),z=Math.floor(z1+(z2-z1)*i/steps);
      if(BLOCKS.has(grid[z][x]))clear=false;
    }
    if(clear)return true;
  }
  return false;
}

/** Squares walkable from a start, never stepping on any in `avoid`. */
function reach(grid,from,avoid=new Set()){
  const seen=new Set([key(...from)]),queue=[from];
  for(const [x,z] of queue)for(const [dx,dz] of STEPS){
    const nx=x+dx,nz=z+dz,id=key(nx,nz);
    if(seen.has(id)||avoid.has(id)||SOLID.has(grid[nz]?.[nx]??'#'))continue;
    seen.add(id);queue.push([nx,nz]);
  }
  return seen;
}

function attempt(theme,seed,largest){
  const rng=random(seed),style=ARENAS[theme];
  const between=(low,high)=>low+rng.int(high-low+1);
  // Even sides, so the half turn lands square on square.
  const even=n=>n-n%2;
  const cols=even((largest<=2?22:largest<=4?28:32)+rng.int(5)),rows=even((largest<=2?16:largest<=4?20:22)+rng.int(5));
  const half=cols/2,grid=Array.from({length:rows},()=>Array(cols).fill('#'));
  const turned=(x,z)=>[cols-1-x,rows-1-z];
  const inside=(x,z)=>x>0&&z>0&&x<cols-1&&z<rows-1;
  const set=(x,z,mark)=>{if(!inside(x,z))return;const [u,v]=turned(x,z);grid[z][x]=mark;grid[v][u]=mark;};
  const open=(x,z)=>grid[z]?.[x]==='.';

  const room=(x,z,w,d)=>{
    for(let j=z;j<z+d;j++)for(let i=x;i<x+w;i++){
      // A cave's corners crumble; a hall's stand.
      const corner=(i===x||i===x+w-1)&&(j===z||j===z+d-1);
      if(style.organic&&corner&&w>3&&d>3&&rng.next()<.75)continue;
      set(i,j,'.');
    }
    if(style.organic)for(let n=0;n<(w+d)/2;n++){
      const side=rng.int(4),i=side<2?x+rng.int(w):side===2?x-1:x+w,j=side>=2?z+rng.int(d):side===0?z-1:z+d;
      set(i,j,'.');
    }
    return {x,z,w,d,cx:x+Math.floor(w/2),cz:z+Math.floor(d/2)};
  };
  const dig=(from,to,wide)=>{
    let [x,z]=from;
    const [tx,tz]=to,put=()=>{set(x,z,'.');if(wide){set(x+1,z,'.');set(x,z+1,'.');set(x+1,z+1,'.');}};
    put();
    if(style.organic){
      // A wandering way: mostly toward the far end, a step aside now and then.
      for(let guard=0;(x!==tx||z!==tz)&&guard<400;guard++){
        const across=x!==tx&&(z===tz||rng.next()<.55);
        if(across)x+=Math.sign(tx-x);else z+=Math.sign(tz-z);
        put();
      }
      return;
    }
    const acrossFirst=rng.next()<.5;
    if(acrossFirst){while(x!==tx){x+=Math.sign(tx-x);put();}while(z!==tz){z+=Math.sign(tz-z);put();}}
    else{while(z!==tz){z+=Math.sign(tz-z);put();}while(x!==tx){x+=Math.sign(tx-x);put();}}
  };

  // Where one side begins: by the west wall, at some height. The other begins opposite.
  const deep=Math.max(3,Math.ceil(largest/3)+1),top=between(1,rows-1-deep);
  const start=[];
  for(let x=1;x<=3;x++)for(let z=top;z<top+deep;z++){set(x,z,'.');start.push([x,z]);}

  // The middle, and a room or more to the north and south of each half.
  const midW=even(between(4,8)),midD=even(between(4,Math.min(8,rows-8)));
  const middle=room(half-midW/2,rows/2-midD/2,midW,midD);
  const wing=(low,high)=>{
    const w=between(3,6),d=between(3,5);
    return room(between(5,Math.max(5,half-w-1)),between(low,Math.max(low,high-d)),w,d);
  };
  const north=wing(1,Math.floor(rows*.4)),south=wing(Math.ceil(rows*.6),rows-1);
  const extra=rng.next()<.6?wing(1,rows-1):null;

  // Out of the start by its top and bottom, never straight across.
  dig([2,top],[north.cx,north.cz],rng.next()<.35);
  dig([2,top+deep-1],[south.cx,south.cz],rng.next()<.35);
  dig([north.cx,north.cz],[middle.cx-1,middle.cz],rng.next()<.5);
  dig([south.cx,south.cz],[middle.cx-1,middle.cz],rng.next()<.5);
  if(extra){dig([extra.cx,extra.cz],[north.cx,north.cz],false);dig([extra.cx,extra.cz],[middle.cx-1,middle.cz],false);}
  // A way round: from a wing straight over the midline to where its twin's other wing stands.
  if(rng.next()<.75){
    const [from,to]=rng.next()<.5?[north,south]:[south,north];
    dig([from.cx,from.cz],turned(to.cx,to.cz),false);
  }

  const nearStart=(x,z)=>start.some(([sx,sz])=>Math.max(Math.abs(sx-x),Math.abs(sz-z))<=1)||
    start.some(([sx,sz])=>{const [u,v]=turned(sx,sz);return Math.max(Math.abs(u-x),Math.abs(v-z))<=1;});
  /** Open floor with floor all round it, so nothing put there can shut a way. */
  const roomy=(x,z)=>{
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)if(!open(x+dx,z+dz))return false;
    return !nearStart(x,z);
  };
  const spots=()=>{
    const list=[];
    for(let z=1;z<rows-1;z++)for(let x=1;x<half;x++)if(roomy(x,z))list.push([x,z]);
    return rng.shuffle(list);
  };
  const props=[];
  const stand=(x,z,mark,kind)=>{
    set(x,z,mark);
    for(const [u,v] of [[x,z],turned(x,z)])props.push({kind,x:u,z:v,room:0});
  };
  const scatter=(count,mark,kind)=>{
    for(let n=0;n<count;n++){
      const spot=spots()[0];
      if(!spot)return;
      stand(...spot,mark,typeof kind==='function'?kind():kind);
    }
  };
  const area=cols*rows/2;
  if(style.drop)for(let n=between(0,style.drop);n>0;n--){
    const spot=spots()[0];
    if(!spot)break;
    set(...spot,'~');
    // A drop grows a square or two while there is still a way round it.
    for(const [dx,dz] of rng.shuffle(STEPS).slice(0,2))if(roomy(spot[0]+dx,spot[1]+dz))set(spot[0]+dx,spot[1]+dz,'~');
  }
  scatter(between(2,Math.round(area/36)),'p',style.pillar);
  scatter(between(3,Math.round(area/30)),'c',()=>rng.pick(style.cover));
  scatter(between(1,3),'f',style.fire);
  if(style.hazard)scatter(between(0,2),'h',style.hazard);
  if(style.rough)for(let n=between(2,6);n>0;n--){
    const spot=spots()[0];
    if(!spot)break;
    for(const [dx,dz] of [[0,0],...rng.shuffle(STEPS).slice(0,2)])if(open(spot[0]+dx,spot[1]+dz)&&!nearStart(spot[0]+dx,spot[1]+dz)){
      set(spot[0]+dx,spot[1]+dz,style.rough);
      if(style.rough==='w')for(const [u,v] of [[spot[0]+dx,spot[1]+dz],turned(spot[0]+dx,spot[1]+dz)])props.push({kind:'web',x:u,z:v,room:0});
    }
  }

  // Both starts must reach each other, and still do with the middle held against them.
  const far=turned(...start[0]),walk=reach(grid,start[0]);
  if(!walk.has(key(...far)))return null;
  const held=new Set();
  for(let z=middle.z;z<middle.z+middle.d;z++)for(let x=middle.x;x<middle.x+middle.w;x++)held.add(key(x,z));
  if(!reach(grid,start[0],held).has(key(...far)))return null;
  // Floor nobody can walk to is only rock.
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)
    if(!SOLID.has(grid[z][x])&&!walk.has(key(x,z)))grid[z][x]='#';

  const starts=[start,start.map(([x,z])=>turned(x,z))];
  for(const a of starts[0])for(const b of starts[1])if(canSpy(grid,a,b))return null;

  // High ground in the middle, the same from either side.
  let platforms;
  if(rng.next()<.45){
    const cells=[];
    for(let z=rows/2-1;z<=rows/2;z++)for(let x=half-1;x<=half;x++)if(grid[z][x]==='.')cells.push({x,z,ft:5});
    if(cells.length===4)platforms=[{kind:'floor',name:'the high ground',room:0,cells}];
  }
  const raised=new Set((platforms?.[0].cells??[]).map(cell=>key(cell.x,cell.z)));

  const sconces=[],litter=[];
  for(let z=1;z<rows-1;z++)for(let x=1;x<half;x++){
    if(grid[z][x]!=='.'||raised.has(key(x,z)))continue;
    const walls=STEPS.filter(([dx,dz])=>grid[z+dz][x+dx]==='#');
    const twice=entry=>{const [u,v]=turned(x,z);return [{...entry,x,z},{...entry,x:u,z:v,...(entry.dx!==undefined&&{dx:-entry.dx,dz:-entry.dz})}];};
    if(walls.length&&sconces.every(lamp=>Math.abs(lamp.x-x)+Math.abs(lamp.z-z)>=6)&&rng.next()<.5){
      const [dx,dz]=rng.pick(walls);sconces.push(...twice({dx,dz}));
    }else if(rng.next()<.04)litter.push(...twice({kind:rng.next()<.5?'bones':'rubble'}));
  }

  const title=rng.pick(style.titles),lines=grid.map(line=>line.join(''));
  return {version:1,id:'bout-'+seed.toString(36),seed,step:0,theme,title,cols,rows,grid:lines,
    area:grid.map(line=>line.map(mark=>mark==='#'?-1:0)),
    rooms:[{index:0,type:'fight',id:'arena',name:title,text:'Two parties come in from opposite ends. Neither can see the other yet.',
      x:1,z:1,w:cols-2,d:rows-2,road:true}],
    halls:[],doors:[],props,chests:[],foes:[],fights:[],fixtures:[],start:starts[0],starts,sconces,litter,
    ...(platforms&&{platforms})};
}

/** `theme` may be left out for a random one; `largest` is the size of the bigger party. */
export function boutFloor({theme,seed=1,largest=4}={}){
  const names=Object.keys(ARENAS),chosen=Object.hasOwn(ARENAS,theme)?theme:names[seed%names.length];
  const size=Math.max(1,Math.min(6,largest));
  for(let turn=0;turn<600;turn++){
    const floor=attempt(chosen,(seed+turn*7919)>>>0,size);
    if(floor)return floor;
  }
  throw Error('No fair arena came of that. Try again.');
}

export function boutMap({theme,seed,largest}){
  const floor=boutFloor({theme,seed,largest}),id='bout-'+seed.toString(36);
  return floorMap(floor,{module:BOUT,key:id,id,title:floor.title,fogDefault:true});
}
