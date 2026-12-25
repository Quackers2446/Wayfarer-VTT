// What dozes beside a locked chest. This only decides who lies where; delve-hoard.mjs plays it out.
// Two kinds: one big guardian on a floor strewn with coins, or a sleeping watch round its keg and dice.
const sizeOf=size=>size==='H'?3:size==='L'?2:1;
export const GUARD_KINDS=['guardian','watch'];

/**
 * `free(x,z)` says whether something may lie or stand on a square. Answers with the sleepers (the first
 * holds the key), the things set out round them and the line spoken on walking in, or null if there is no room.
 */
export function planGuard({kind,theme,depth,rng,chest,free}){
  const taken=new Set([chest.x+','+chest.z]);
  /** Room for a thing `size` squares wide, as near the chest as it will go but no nearer than `from`. */
  const claim=(size=1,from=1,to=4)=>{
    const spots=[];
    for(let z=chest.z-to-size+1;z<=chest.z+to;z++)for(let x=chest.x-to-size+1;x<=chest.x+to;x++){
      const cells=[];
      for(let dz=0;dz<size;dz++)for(let dx=0;dx<size;dx++)cells.push({x:x+dx,z:z+dz});
      const gap=Math.min(...cells.map(cell=>Math.max(Math.abs(cell.x-chest.x),Math.abs(cell.z-chest.z))));
      if(gap>=from&&gap<=to&&cells.every(cell=>free(cell.x,cell.z)&&!taken.has(cell.x+','+cell.z)))spots.push({x,z,gap,cells});
    }
    if(!spots.length)return null;
    const near=Math.min(...spots.map(spot=>spot.gap)),spot=rng.pick(spots.filter(spot=>spot.gap===near));
    for(const cell of spot.cells)taken.add(cell.x+','+cell.z);
    return spot;
  };
  const props=[],piece=(name,solid,from,to)=>{
    const spot=claim(1,from,to);
    if(spot)props.push({kind:name,x:spot.x,z:spot.z,solid});
  };
  if(kind==='guardian'){
    // A theme whose hoard already has its own sleeper names different ones for this.
    const sleeper=(theme.guardians??theme.sleepers).find(entry=>depth<=(entry.upTo??Infinity)),bed=claim(sizeOf(sleeper.size));
    if(bed){
      for(let i=0;i<4;i++)piece('coins',false,1,3);
      return {kind,props,keepers:[{name:sleeper.name,cr:sleeper.cr,nickname:sleeper.nickname,x:bed.x,z:bed.z,size:sleeper.size}],
        line:sleeper.nickname+' lies asleep beside a locked chest, a key on a thong round its neck. Coins are scattered all about.'};
    }
  }
  const watch=theme.watch;
  if(!watch)return null;
  // The hardest of them that this floor can stand, never harder than half its depth.
  const known=watch.names.map(name=>theme.monsters.find(monster=>monster.name===name)).filter(Boolean).sort((a,b)=>a.cr-b.cr);
  const monster=known.filter(entry=>entry.cr<=Math.max(.25,depth/2)).at(-1)??known[0];
  const keepers=[];
  for(let i=0,count=depth>=3?3:2;i<count;i++){
    const spot=claim(sizeOf(monster.size),1,3);
    if(spot)keepers.push({name:monster.name,cr:monster.cr,nickname:i?'Dozing '+monster.name+' '+i:'Keyholder',x:spot.x,z:spot.z,size:monster.size});
  }
  if(!keepers.length)return null;
  for(const name of ['keg','dicetable'])piece(name,true,1,4);
  return {kind:'watch',props,keepers,line:watch.line};
}
