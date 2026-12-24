// Raised ground in a generated room: a dais or a gallery against a wall, stepped so each rise is one a person can walk up.
// Heights are in feet, as the game's floor bands keep them: 5 for the first step, 10 for the top.
import {MARKS} from './dungeon-rooms.mjs';
export const STEP_FT=5,TOP_FT=10;
const SIDES=[['north',0,-1],['south',0,1],['west',-1,0],['east',1,0]];
/** What each theme calls its raised ground. */
const NAMES={
  keep:{dais:'a stone dais',gallery:'a raised gallery',stairway:'a gallery up a flight of stairs',shelf:'a sheer stone loft'},
  underdark:{dais:'a rock shelf',gallery:'a high ledge',stairway:'a ledge with steps cut up to it',shelf:'a sheer shelf of rock'},
  forge:{dais:'a slag-black dais',gallery:'an iron gantry',stairway:'an iron gantry up a flight of stairs',shelf:'a sheer iron deck'},
};
const SIZES={dais:[[6,3],[5,3],[4,3]],gallery:[[8,2],[7,2],[6,2]],stairway:[[7,2],[6,2],[5,2]],shelf:[[5,2],[4,2],[3,2]]};
/** A stair climbs toward the wall its gallery stands against. */
const WAYS={north:'n',south:'s',west:'w',east:'e'};

/** Which squares of a w by d platform are the top: every one at least one in from each open side. The rest are the step up to it. */
function tiers(w,d,facing){
  const top=[];
  for(let dz=0;dz<d;dz++)for(let dx=0;dx<w;dx++)
    top.push(facing.every(([,sx,sz])=>sx>0?w-1-dx>=1:sx<0?dx>=1:sz>0?d-1-dz>=1:dz>=1));
  return top;
}

/**
 * Pick a spot for raised ground in this room, or nothing if it has no room to spare. Heights are above the
 * room's own floor. `keep` squares are left level: doorways, and anything already standing in the room.
 * A dais or gallery is stepped all round; a stairway is a sheer gallery with one flight up; a shelf is
 * sheer all round, with a ladder or a rope to it (and `climbs` says where).
 */
export function raise(node,{grid,area,doors,rng,theme,entry,boss=false}){
  const names=NAMES[theme.id]??NAMES.keep;
  const solid=(x,z)=>(grid[z]?.[x]??'#')==='#';
  const door=doors.flatMap(entryDoor=>entryDoor.cells);
  const level=(x,z)=>grid[z]?.[x]==='.'&&area[z][x]===node.index&&door.every(cell=>Math.max(Math.abs(cell.x-x),Math.abs(cell.z-z))>2);
  const open=[];
  for(let z=node.top;z<node.top+node.d;z++)for(let x=node.left;x<node.left+node.w;x++)if(grid[z][x]!=='#'&&area[z][x]===node.index)open.push([x,z]);
  const firm=new Set(open.filter(([x,z])=>MARKS[grid[z][x]]?.move!=='solid').map(([x,z])=>x+','+z));
  /** Where something two squares across can stand, grouped by where it can walk to from there. */
  const bulk=at=>{
    const fits=key=>{const [x,z]=key.split(',').map(Number);return [[0,0],[1,0],[0,1],[1,1]].every(([dx,dz])=>firm.has((x+dx)+','+(z+dz)));};
    const group=new Map();
    for(const start of firm){
      if(group.has(start)||!fits(start))continue;
      const queue=[start];group.set(start,start);
      for(const key of queue){
        const [x,z]=key.split(',').map(Number);
        for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const next=(x+dx)+','+(z+dz);
          if(group.has(next)||!firm.has(next)||!fits(next)||Math.abs(at(next)-at(key))>STEP_FT)continue;
          group.set(next,start);queue.push(next);
        }
      }
    }
    return group;
  };
  const before=bulk(()=>0);
  /** Whether every square of the room can still be walked to, without a roll, with this on it. */
  const whole=(cells,climbs)=>{
    const ft=new Map(cells.map(cell=>[cell.x+','+cell.z,cell.ft])),at=key=>ft.get(key)??0;
    const walk=new Set(open.filter(([x,z])=>!'pf~'.includes(grid[z][x])).map(([x,z])=>x+','+z));
    const links=climbs.filter(link=>link.kind!=='rock').map(link=>[link.x+','+link.z,link.tx+','+link.tz]);
    const first=[...walk].find(key=>!ft.has(key)),seen=new Set([first]);
    for(const key of seen){
      const [x,z]=key.split(',').map(Number);
      const next=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>(x+dx)+','+(z+dz)).filter(other=>Math.abs(at(other)-at(key))<=STEP_FT);
      for(const [foot,top] of links){if(foot===key)next.push(top);if(top===key)next.push(foot);}
      for(const other of next)if(walk.has(other))seen.add(other);
    }
    if(seen.size!==walk.size)return false;
    // And nothing big is penned in: floor it could cross before, it can still cross.
    const after=bulk(at),joined=new Map();
    for(const [key,was] of before){
      const [x,z]=key.split(',').map(Number);
      if([[0,0],[1,0],[0,1],[1,1]].some(([dx,dz])=>ft.has((x+dx)+','+(z+dz))))continue;
      if(!joined.has(was))joined.set(was,after.get(key));
      else if(joined.get(was)!==after.get(key))return false;
    }
    return true;
  };
  const kinds=boss?['dais','dais','stairway','gallery']:rng.shuffle(['dais','gallery','stairway','shelf']);
  if(boss&&rng.next()<.4)kinds.unshift('stairway');
  for(const kind of kinds){
    const found=[];
    for(const [length,depth] of SIZES[kind])for(const [w,d] of [[length,depth],[depth,length]]){
      for(let z=node.top+1;z+d<=node.top+node.d-1;z++)for(let x=node.left+1;x+w<=node.left+node.w-1;x++){
        let fits=true;
        for(let dz=0;dz<d&&fits;dz++)for(let dx=0;dx<w&&fits;dx++)fits=level(x+dx,z+dz);
        if(!fits)continue;
        // It stands against rock: every square along at least one side has a wall just beyond it.
        const walled=SIDES.filter(([,sx,sz])=>{
          for(let i=0;i<(sx?d:w);i++){
            const px=sx>0?x+w:sx<0?x-1:x+i,pz=sz>0?z+d:sz<0?z-1:z+i;
            if(!solid(px,pz))return false;
          }
          return true;
        });
        if(!walled.length)continue;
        const far=Math.abs(x+w/2-entry.x)+Math.abs(z+d/2-entry.z);
        const score=(boss?far*3:0)+w*d+rng.next()*4;
        const facing=SIDES.filter(side=>!walled.includes(side));
        const cells=[],climbs=[];
        for(let dz=0;dz<d;dz++)for(let dx=0;dx<w;dx++)cells.push({x:x+dx,z:z+dz,ft:TOP_FT});
        if(kind==='dais'||kind==='gallery'){
          // And there is a top to climb to, not just a step.
          const top=tiers(w,d,facing);
          if(!top.some(Boolean))continue;
          cells.forEach((cell,i)=>{if(!top[i])cell.ft=STEP_FT;});
        }else{
          // The long side of the platform runs along the wall it stands against.
          const wall=walled.find(([,sx,sz])=>sx?d>=w:w>=d);
          if(!wall)continue;
          const [name,sx,sz]=wall,length=sx?d:w,out=[-sx,-sz];
          /** The square `step` squares out from the platform's face, `along` squares down it. */
          const ahead=(along,step)=>sx?{x:sx>0?x-step:x+w-1+step,z:z+along}:{x:x+along,z:sz>0?z-step:z+d-1+step};
          const clear=square=>level(square.x,square.z);
          if(kind==='stairway'){
            // A flight two squares wide at one end of the gallery, with a landing clear at its foot.
            const ends=rng.shuffle([0,length-2]).find(start=>[0,1].every(i=>[1,2,3].every(step=>clear(ahead(start+i,step)))));
            if(ends===undefined)continue;
            for(const i of [0,1]){
              cells.push({...ahead(ends+i,2),ft:2.5,way:WAYS[name],kind:'stairs'});
              cells.push({...ahead(ends+i,1),ft:7.5,way:WAYS[name],kind:'stairs'});
            }
          }else{
            const spots=rng.shuffle([...Array(length).keys()]).filter(i=>clear(ahead(i,1))&&clear(ahead(i,2)));
            if(!spots.length)continue;
            const link=(i,which)=>{const foot=ahead(i,1);climbs.push({kind:which,x:foot.x,z:foot.z,tx:foot.x-out[0],tz:foot.z-out[1]});};
            link(spots[0],rng.next()<.5?'ladder':'rope');
            // Now and then the rock beside it will take a hand as well.
            const other=spots.find(i=>Math.abs(i-spots[0])>1);
            if(other!==undefined&&rng.next()<.4)link(other,'rock');
          }
        }
        // The room keeps enough level floor to fight on.
        if(open.length-cells.length<14)continue;
        found.push({cells,climbs,score});
      }
    }
    const best=found.sort((a,b)=>b.score-a.score).find(entry=>whole(entry.cells,entry.climbs));
    if(!best)continue;
    const {cells,climbs}=best;
    return {kind,name:names[kind],room:node.index,cells,...(climbs.length&&{climbs})};
  }
  return null;
}

/** The game's floor bands for these platforms: one band for each height, so a whole floor stays a short list. */
export function platformBands(platforms=[]){
  const bands=new Map();
  // Raised furnishings name their heights before plain upper floors do.
  for(const platform of [...platforms].sort((a,b)=>(a.kind==='floor')-(b.kind==='floor')))for(const {x,z,ft,steep} of platform.cells){
    // A bridge is a band of its own kind: the ground stays walkable underneath.
    const deck=platform.kind==='bridge',id=(deck?'bridge-':'platform-')+ft+(steep?'-steep':'');
    if(!bands.has(id))bands.set(id,{id,name:platform.name.replace(/^an? /,'').replace(/^./,letter=>letter.toUpperCase()),groundFt:ft,
      ...(steep&&{steep:true}),...(deck&&{passUnder:true}),cells:[]});
    bands.get(id).cells.push(x+':'+z);
  }
  return [...bands.values()].sort((a,b)=>a.groundFt-b.groundFt);
}
