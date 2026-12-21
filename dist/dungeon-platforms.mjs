// Raised ground in a generated room: a dais or a gallery against a wall, stepped so each rise is one a person can walk up.
// Heights are in feet, as the game's floor bands keep them: 5 for the first step, 10 for the top.
export const STEP_FT=5,TOP_FT=10;
const SIDES=[['north',0,-1],['south',0,1],['west',-1,0],['east',1,0]];
/** What each theme calls its raised ground. */
const NAMES={
  keep:{dais:'a stone dais',gallery:'a raised gallery'},
  underdark:{dais:'a rock shelf',gallery:'a high ledge'},
  forge:{dais:'a slag-black dais',gallery:'an iron gantry'},
};
const SIZES={dais:[[6,3],[5,3],[4,3]],gallery:[[8,2],[7,2],[6,2]]};

/** Which squares of a w by d platform are the top: every one at least one in from each open side. The rest are the step up to it. */
function tiers(w,d,facing){
  const top=[];
  for(let dz=0;dz<d;dz++)for(let dx=0;dx<w;dx++)
    top.push(facing.every(([,sx,sz])=>sx>0?w-1-dx>=1:sx<0?dx>=1:sz>0?d-1-dz>=1:dz>=1));
  return top;
}

/**
 * Pick a spot for raised ground in this room, or nothing if it has no room to spare.
 * `keep` squares are left level: doorways, and anything already standing in the room.
 */
export function raise(node,{grid,area,doors,rng,theme,entry,boss=false}){
  const names=NAMES[theme.id]??NAMES.keep;
  const solid=(x,z)=>(grid[z]?.[x]??'#')==='#';
  const door=doors.flatMap(entryDoor=>entryDoor.cells);
  const level=(x,z)=>grid[z][x]==='.'&&area[z][x]===node.index&&door.every(cell=>Math.max(Math.abs(cell.x-x),Math.abs(cell.z-z))>2);
  const open=[];
  for(let z=node.top;z<node.top+node.d;z++)for(let x=node.left;x<node.left+node.w;x++)if(grid[z][x]!=='#'&&area[z][x]===node.index)open.push([x,z]);
  const kinds=boss?['dais','dais','gallery']:rng.next()<.5?['dais','gallery']:['gallery','dais'];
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
        }).map(([name])=>name);
        if(!walled.length)continue;
        // The room keeps enough level floor to fight on.
        if(open.length-w*d<14)continue;
        // And there is a top to climb to, not just a step.
        const facing=SIDES.filter(([name])=>!walled.includes(name));
        if(!tiers(w,d,facing).some(Boolean))continue;
        const far=Math.abs(x+w/2-entry.x)+Math.abs(z+d/2-entry.z);
        found.push({x,z,w,d,walled,score:(boss?far*3:0)+w*d+rng.next()*4});
      }
    }
    if(!found.length)continue;
    const {x,z,w,d,walled}=found.sort((a,b)=>b.score-a.score)[0];
    const facing=SIDES.filter(([name])=>!walled.includes(name)),top=tiers(w,d,facing),cells=[];
    for(let dz=0;dz<d;dz++)for(let dx=0;dx<w;dx++)cells.push({x:x+dx,z:z+dz,ft:top[dz*w+dx]?TOP_FT:STEP_FT});
    return {kind,name:names[kind],room:node.index,cells};
  }
  return null;
}

/** The game's floor bands for these platforms: one band per height. */
export function platformBands(platforms=[]){
  return platforms.flatMap((platform,index)=>[STEP_FT,TOP_FT].map(ft=>({
    id:'platform-'+index+'-'+ft,name:platform.name.replace(/^an? /,'').replace(/^./,letter=>letter.toUpperCase()),groundFt:ft,
    cells:platform.cells.filter(cell=>cell.ft===ft).map(cell=>cell.x+':'+cell.z),
  }))).filter(band=>band.cells.length);
}
