// A restless floor in a generated room: which squares go together, and what the floor does when they go.
/** What each place's floor does. `warn` is added to the room's text; `verb` is for the log. */
export const SURGES={
  keep:{name:'Crumbling floor',type:'bludgeoning',tint:'#c9a56a77',verb:'the flagstones give way',warn:'The flagstones are cracked and ready to drop: squares that glow will fall away on the next round.'},
  underdark:{name:'Spore burst',type:'poison',tint:'#9be36a77',verb:'swollen spore pods burst',condition:'Poisoned',warn:'Swollen spore pods line the floor: squares that glow will burst on the next round.'},
  frost:{name:'Falling ice',type:'cold',tint:'#8fd8ff88',verb:'icicles come crashing down',warn:'Great icicles hang overhead: squares that glow will be struck on the next round.'},
  crystal:{name:'Falling shards',type:'piercing',tint:'#b9a6ff88',verb:'the roof sheds its crystals',warn:'Long crystals hang overhead: squares that glow will be struck on the next round.'},
  forge:{name:'Slag surge',type:'fire',tint:'#ff6a1f88',verb:'molten slag surges up',warn:'Slag vents under the floor: squares that glow will surge on the next round.'},
};
const PATCHES=3;

/**
 * Plan a restless floor for one room, or nothing if it has no room to spare.
 * The floor is split into three patches round three spread-out centres; raised ground and doorways are never in one.
 */
export function planSurge(node,{grid,area,doors,props,height,rng,theme}){
  const kind=SURGES[theme.id];
  if(!kind)return null;
  const keep=doors.flatMap(door=>door.cells),taken=new Set(props.filter(prop=>prop.room===node.index).map(prop=>prop.x+','+prop.z));
  const open=[];
  for(let z=node.top;z<node.top+node.d;z++)for(let x=node.left;x<node.left+node.w;x++){
    if(grid[z][x]!=='.'||area[z][x]!==node.index||taken.has(x+','+z)||height.has(x+','+z))continue;
    if(keep.some(cell=>Math.max(Math.abs(cell.x-x),Math.abs(cell.z-z))<=1))continue;
    open.push({x,z});
  }
  if(open.length<12)return null;
  // Centres as far from each other as the room allows.
  const centres=[rng.pick(open)];
  const span=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))+Math.min(Math.abs(a.x-b.x),Math.abs(a.z-b.z))/2;
  while(centres.length<PATCHES)
    centres.push(open.map(cell=>({cell,gap:Math.min(...centres.map(centre=>span(cell,centre)))})).sort((a,b)=>b.gap-a.gap)[0].cell);
  const patches=centres.map(()=>[]);
  for(const cell of open){
    let best=0;
    centres.forEach((centre,i)=>{if(span(cell,centre)<span(cell,centres[best]))best=i;});
    patches[best].push(cell.x+':'+cell.z);
  }
  if(patches.some(patch=>patch.length<3))return null;
  // The order the room goes in is its own; it is the same every fight, so it can be learned.
  const order=rng.shuffle(patches.map((_,i)=>i));
  return {room:node.index,name:kind.name,patches:order.map(i=>patches[i])};
}
