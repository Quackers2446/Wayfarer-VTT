// Hand-built rooms for generated dungeons, written as small text grids (see DUNGEON_PLAN.md).
// One character is one 5 ft square. This only reads, checks and turns rooms; it draws nothing.

/** Largest a room of each size may be, as [wide, deep]; a turned room may swap them. */
export const SIZES={small:[7,7],medium:[11,9],large:[15,13],boss:[17,17]};
export const TYPES=['entrance','fight','elite','hazard','puzzle','merchant','fountain','shrine','chest','boss'];
/** What each character stands for, and how the square moves: open, difficult or solid. */
export const MARKS={
  '#':{is:'wall',move:'solid'},'.':{is:'floor',move:'open'},D:{is:'door',move:'open'},
  c:{is:'cover',move:'difficult'},f:{is:'fire',move:'solid'},p:{is:'pillar',move:'solid'},h:{is:'hazard',move:'open'},
  C:{is:'chest',move:'solid'},S:{is:'shrine',move:'solid'},
  T:{is:'trader',move:'solid'},L:{is:'lever',move:'solid'},W:{is:'fountain',move:'solid'},
  // A drop can be seen and leapt across but not walked; web only slows.
  '~':{is:'chasm',move:'solid'},w:{is:'web',move:'difficult'},
  // Loose coins clatter underfoot; `z` is where something sleeps.
  g:{is:'coins',move:'open'},z:{is:'sleeper',move:'open'},
  // Out of doors: sheet ice and deep snow both slow.
  i:{is:'ice',move:'difficult'},k:{is:'drift',move:'difficult'},
  s:{is:'strong',move:'open'},m:{is:'minion',move:'open'},b:{is:'boss',move:'open'},
};
const SIDES=[[1,0],[-1,0],[0,1],[0,-1]];
/** Things a character walks up to and uses. They must be reachable, and only slow anyone passing. */
export const FIXTURES=['chest','shrine','trader','lever','fountain'];

// A room with more than one level adds two grids the same shape as its marks. `tiers`: '1' to '4' is
// 5 to 20 ft, '^' 'v' '<' '>' a square of stair climbing 5 ft that way, anything else the floor.
// `links`: a ladder (L), rope (R), bare rock (K) or lift (E), its foot in capitals and its top beside it.
// `decks`: '2' to '4' is a bridge 10 to 20 ft up that can be walked under, over whatever `tiers` has there.
export const LINK_KINDS={L:'ladder',R:'rope',K:'rock',E:'lift'};
const RISE={'^':[0,-1],v:[0,1],'<':[-1,0],'>':[1,0]},WAY={'^':'n',v:'s','<':'w','>':'e'};

/** How high each raised square stands above the room's floor, by 'x,z', and which way a stair climbs. */
function readTiers(tiers){
  const heights=new Map();
  if(!tiers)return heights;
  const level=(x,z,seen=0)=>{
    const mark=tiers[z]?.[x],way=RISE[mark];
    if(!way)return /[1-4]/.test(mark??'')?Number(mark)*5:0;
    // The top of a stair is five feet above whatever it starts from.
    return seen>8?0:level(x-way[0],z-way[1],seen+1)+5;
  };
  tiers.forEach((line,z)=>[...line].forEach((mark,x)=>{
    const top=level(x,z);
    if(RISE[mark])heights.set(x+','+z,{ft:top-2.5,way:WAY[mark],kind:'stairs'});
    else if(top)heights.set(x+','+z,{ft:top});
  }));
  return heights;
}
/** Feet of each bridge square, by 'x,z'. */
function readDecks(decks){
  const found=new Map();
  decks?.forEach((line,z)=>[...line].forEach((mark,x)=>{if(/[2-4]/.test(mark))found.set(x+','+z,Number(mark)*5);}));
  return found;
}
function readLinks(links){
  const found=[];
  links?.forEach((line,z)=>[...line].forEach((mark,x)=>{
    if(!LINK_KINDS[mark])return;
    const top=SIDES.find(([dx,dz])=>links[z+dz]?.[x+dx]===mark.toLowerCase());
    if(top)found.push({kind:LINK_KINDS[mark],x,z,tx:x+top[0],tz:z+top[1]});
  }));
  return found;
}

/** The squares of a room, with its doors and monster spots picked out. */
export function readRoom({grid,tiers,links,decks}){
  const rows=grid.length,cols=grid[0]?.length??0,cells=[],doors=[],spawns={boss:[],strong:[],minion:[]};
  grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
    const {is='unknown',move='solid'}=MARKS[mark]??{};
    cells.push({x,z,mark,is,move});
    if(is==='door')doors.push({x,z,side:z===0?'north':z===rows-1?'south':x===0?'west':x===cols-1?'east':null});
    spawns[is]?.push({x,z});
  }));
  const heights=readTiers(tiers),ftAt=(x,z)=>heights.get(x+','+z)?.ft??0;
  return {rows,cols,cells,doors,spawns,heights,ftAt,links:readLinks(links),decks:readDecks(decks),
    // The level the doorways are on: the rest of a room may rise above it or sink below.
    doorFt:doors.length?ftAt(doors[0].x,doors[0].z):0,
    at:(x,z)=>x>=0&&x<cols&&z>=0&&z<rows?cells[z*cols+x]:null};
}

/** Every reason this room cannot be used; an empty list means it is good. */
export function checkRoom(room){
  const problems=[],say=text=>problems.push((room?.id??'unnamed room')+': '+text);
  if(!room?.id||!room.theme)say('needs an id and a theme');
  if(!TYPES.includes(room?.type))say('unknown type '+room?.type);
  if(!SIZES[room?.size])say('unknown size '+room?.size);
  const grid=room?.grid;
  if(!Array.isArray(grid)||grid.length<3||grid.some(line=>line.length!==grid[0].length)){say('grid rows must be equal and at least 3');return problems;}
  for(const layer of ['tiers','links','decks'])if(room[layer]&&(room[layer].length!==grid.length||room[layer].some(line=>line.length!==grid[0].length))){
    say(layer+' must be the same shape as the grid');return problems;
  }
  const read=readRoom(room),{rows,cols,cells,doors,ftAt}=read,id=({x,z})=>x+','+z;
  /** Whether one square can be walked to from the one beside it. */
  const level=(a,b)=>Math.abs(ftAt(a.x,a.z)-ftAt(b.x,b.z))<=5;
  for(const door of doors)if(ftAt(door.x,door.z)!==read.doorFt||read.heights.get(id(door))?.way)say('every door must be level, and on the same level, at '+id(door));
  for(const [key,cell] of read.heights)if(cell.way){
    const [x,z]=key.split(',').map(Number),[dx,dz]={n:[0,-1],s:[0,1],w:[-1,0],e:[1,0]}[cell.way];
    const head=read.heights.get((x+dx)+','+(z+dz));
    // Above it is another square of the same stair, or ground level with its top.
    if(!read.at(x+dx,z+dz)||ftAt(x+dx,z+dz)-cell.ft!==(head?.way===cell.way?5:2.5))say('the stair at '+key+' climbs to nothing');
  }
  for(const link of read.links){
    const foot=read.at(link.x,link.z),top=read.at(link.tx,link.tz),rise=ftAt(link.tx,link.tz)-ftAt(link.x,link.z);
    if(foot.move==='solid'||top.move==='solid'||rise<10)say('the '+link.kind+' at '+id(link)+' must join two open squares at least 10 ft apart');
  }
  // A bridge has headroom under every square, and leaves from ground at its own height at both ends.
  const spanned=new Set();
  for(const [key,ft] of read.decks){
    const [x,z]=key.split(',').map(Number);
    if(read.at(x,z)?.move==='solid'||ft-ftAt(x,z)<10)say('no room to walk under the bridge at '+key);
    if(spanned.has(key))continue;
    const span=[[x,z]],ends=new Set();spanned.add(key);
    for(const [cx,cz] of span)for(const [dx,dz] of SIDES){
      const next=(cx+dx)+','+(cz+dz);
      if(read.decks.get(next)===ft){if(!spanned.has(next)){spanned.add(next);span.push([cx+dx,cz+dz]);}}
      else if(read.at(cx+dx,cz+dz)?.move!=='solid'&&ftAt(cx+dx,cz+dz)===ft)ends.add(next);
    }
    if(ends.size<2)say('the bridge at '+key+' goes nowhere');
  }
  const written=(room.links??[]).join('').replace(/[^LRKE]/g,'').length;
  if(written!==read.links.length)say('a ladder or rope has no top beside its foot');
  const [wide,deep]=SIZES[room.size]??[Infinity,Infinity];
  if(!(cols<=wide&&rows<=deep||cols<=deep&&rows<=wide))say(cols+'×'+rows+' is too big for '+room.size);
  for(const cell of cells){
    const where=' at '+cell.x+','+cell.z,edge=cell.x===0||cell.z===0||cell.x===cols-1||cell.z===rows-1;
    const corner=(cell.x===0||cell.x===cols-1)&&(cell.z===0||cell.z===rows-1);
    if(cell.is==='unknown')say('unknown mark "'+cell.mark+'"'+where);
    else if(cell.is==='door'&&(!edge||corner))say('a door must be on an outer wall, not a corner'+where);
    else if(edge&&cell.is!=='door'&&cell.is!=='wall')say('the outer ring must be wall or door'+where);
  }
  if(!doors.length)say('needs at least one door');
  // Every doorway is two squares wide (the D and the next along its wall), and a Large creature,
  // two squares by two, must be able to walk from any door to any other.
  const widened=new Set(),mouths=[];
  for(const door of doors.filter(door=>door.side)){
    const [ax,az]=door.side==='north'||door.side==='south'?[1,0]:[0,1];
    if(ax&&door.x+1>=cols-1||az&&door.z+1>=rows-1){say('the doorway at '+id(door)+' runs into a corner');continue;}
    widened.add(id({x:door.x+ax,z:door.z+az}));
    // The corner of the 2×2 that stands in the doorway and the row inside it.
    mouths.push({x:door.x-(door.side==='east'?1:0),z:door.z-(door.side==='south'?1:0),door});
  }
  const clear=(x,z)=>[[0,0],[1,0],[0,1],[1,1]].every(([dx,dz])=>{
    const cell=read.at(x+dx,z+dz);
    // The game lets a creature step over a chest or shrine (slowly), so they do not stop it here.
    return cell&&(cell.move!=='solid'||FIXTURES.includes(cell.is)||widened.has(id(cell)));
  });
  const fitting=mouths.filter(mouth=>clear(mouth.x,mouth.z));
  const walked=new Set(fitting.slice(0,1).map(id)),path=fitting.slice(0,1);
  for(const from of path)for(const [dx,dz] of SIDES){
    const next={x:from.x+dx,z:from.z+dz};
    if(!walked.has(id(next))&&clear(next.x,next.z)&&level(from,next)){walked.add(id(next));path.push(next);}
  }
  for(const mouth of mouths)if(!walked.has(id(mouth)))say('a Large creature cannot get through the doorway at '+id(mouth.door));
  // Walk from one door: every other door, open square and monster spot must be reachable.
  const reached=new Set(),queue=doors.length?[doors[0]]:[];
  if(queue.length)reached.add(id(queue[0]));
  for(const from of queue){
    const near=SIDES.map(([dx,dz])=>read.at(from.x+dx,from.z+dz)).filter(next=>next&&level(from,next));
    for(const link of read.links){
      if(link.x===from.x&&link.z===from.z)near.push(read.at(link.tx,link.tz));
      if(link.tx===from.x&&link.tz===from.z)near.push(read.at(link.x,link.z));
    }
    for(const next of near)if(next&&next.move!=='solid'&&!reached.has(id(next))){reached.add(id(next));queue.push(next);}
    // Over a bridge to the ground at its other end.
    for(const [dx,dz] of SIDES){
      const first=(from.x+dx)+','+(from.z+dz);
      if(read.decks.get(first)!==ftAt(from.x,from.z))continue;
      const span=[first];
      for(const key of span){
        const [cx,cz]=key.split(',').map(Number);
        for(const [sx,sz] of SIDES){
          const next=read.at(cx+sx,cz+sz),at=(cx+sx)+','+(cz+sz);
          if(read.decks.get(at)===ftAt(from.x,from.z)){if(!span.includes(at))span.push(at);}
          else if(next&&next.move!=='solid'&&ftAt(next.x,next.z)===ftAt(from.x,from.z)&&!reached.has(id(next))){reached.add(id(next));queue.push(next);}
        }
      }
    }
  }
  const cut=cells.filter(cell=>cell.move!=='solid'&&!reached.has(id(cell)));
  if(doors.length&&cut.length)say(cut.length+(cut.length>1?' squares':' square')+' cannot be reached, such as '+id(cut[0]));
  for(const cell of cells.filter(cell=>FIXTURES.includes(cell.is)))
    if(!SIDES.some(([dx,dz])=>reached.has((cell.x+dx)+','+(cell.z+dz))&&level({x:cell.x+dx,z:cell.z+dz},cell)))say('nobody can reach the '+cell.is+' at '+id(cell));
  const has=kind=>cells.some(cell=>cell.is===kind);
  if((room.type==='fight'||room.type==='elite')&&!has('strong')&&!has('minion'))say('a fight needs monster spots (s or m)');
  if(room.type==='boss'&&!has('boss'))say('a boss room needs a boss spot (b)');
  if(room.type==='chest'&&!has('chest'))say('a chest room needs a chest (C)');
  if(room.type==='shrine'&&!has('shrine'))say('a shrine room needs a shrine (S)');
  if(room.type==='merchant'&&!has('trader'))say('a merchant room needs a peddler (T)');
  if(room.type==='fountain'&&!has('fountain'))say('a spring room needs a spring (W)');
  if(room.type==='puzzle'&&(cells.filter(cell=>cell.is==='lever').length!==3||!has('chest')))say('a lever puzzle needs three levers (L) and a chest (C)');
  return problems;
}

/** The room turned and mirrored every way that looks different (up to eight). */
export function variants(room){
  const turn=grid=>[...grid[0]].map((_,x)=>grid.map(line=>line[x]).reverse().join(''));
  const mirror=grid=>grid.map(line=>[...line].reverse().join(''));
  // A stair turned or mirrored climbs a different way.
  const swap=(layer,to)=>layer.map(line=>[...line].map(mark=>to[mark]??mark).join(''));
  const turned=layers=>({grid:turn(layers.grid),...(layers.tiers&&{tiers:swap(turn(layers.tiers),{'^':'>','>':'v',v:'<','<':'^'})}),
    ...(layers.links&&{links:turn(layers.links)}),...(layers.decks&&{decks:turn(layers.decks)})});
  const mirrored=layers=>({grid:mirror(layers.grid),...(layers.tiers&&{tiers:swap(mirror(layers.tiers),{'<':'>','>':'<'})}),
    ...(layers.links&&{links:mirror(layers.links)}),...(layers.decks&&{decks:mirror(layers.decks)})});
  const found=new Map();
  let layers={grid:room.grid,...(room.tiers&&{tiers:room.tiers}),...(room.links&&{links:room.links}),...(room.decks&&{decks:room.decks})};
  for(let quarter=0;quarter<4;quarter++,layers=turned(layers)){
    for(const [flipped,shape] of [[false,layers],[true,mirrored(layers)]]){
      const key=[shape.grid,shape.tiers??[],shape.links??[],shape.decks??[]].map(lines=>lines.join('/')).join('|');
      if(!found.has(key))found.set(key,{...room,...shape,turned:quarter,mirrored:flipped});
    }
  }
  return [...found.values()];
}
