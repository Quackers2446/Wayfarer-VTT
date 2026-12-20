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
  s:{is:'strong',move:'open'},m:{is:'minion',move:'open'},b:{is:'boss',move:'open'},
};
const SIDES=[[1,0],[-1,0],[0,1],[0,-1]];
/** Things a character walks up to and uses. They must be reachable, and only slow anyone passing. */
export const FIXTURES=['chest','shrine','trader','lever','fountain'];

/** The squares of a room, with its doors and monster spots picked out. */
export function readRoom({grid}){
  const rows=grid.length,cols=grid[0]?.length??0,cells=[],doors=[],spawns={boss:[],strong:[],minion:[]};
  grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
    const {is='unknown',move='solid'}=MARKS[mark]??{};
    cells.push({x,z,mark,is,move});
    if(is==='door')doors.push({x,z,side:z===0?'north':z===rows-1?'south':x===0?'west':x===cols-1?'east':null});
    spawns[is]?.push({x,z});
  }));
  return {rows,cols,cells,doors,spawns,at:(x,z)=>x>=0&&x<cols&&z>=0&&z<rows?cells[z*cols+x]:null};
}

/** Every reason this room cannot be used; an empty list means it is good. */
export function checkRoom(room){
  const problems=[],say=text=>problems.push((room?.id??'unnamed room')+': '+text);
  if(!room?.id||!room.theme)say('needs an id and a theme');
  if(!TYPES.includes(room?.type))say('unknown type '+room?.type);
  if(!SIZES[room?.size])say('unknown size '+room?.size);
  const grid=room?.grid;
  if(!Array.isArray(grid)||grid.length<3||grid.some(line=>line.length!==grid[0].length)){say('grid rows must be equal and at least 3');return problems;}
  const read=readRoom(room),{rows,cols,cells,doors}=read,id=({x,z})=>x+','+z;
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
    if(!walked.has(id(next))&&clear(next.x,next.z)){walked.add(id(next));path.push(next);}
  }
  for(const mouth of mouths)if(!walked.has(id(mouth)))say('a Large creature cannot get through the doorway at '+id(mouth.door));
  // Walk from one door: every other door, open square and monster spot must be reachable.
  const reached=new Set(),queue=doors.length?[doors[0]]:[];
  if(queue.length)reached.add(id(queue[0]));
  for(const from of queue)for(const [dx,dz] of SIDES){
    const next=read.at(from.x+dx,from.z+dz);
    if(next&&next.move!=='solid'&&!reached.has(id(next))){reached.add(id(next));queue.push(next);}
  }
  const cut=cells.filter(cell=>cell.move!=='solid'&&!reached.has(id(cell)));
  if(doors.length&&cut.length)say(cut.length+(cut.length>1?' squares':' square')+' cannot be reached, such as '+id(cut[0]));
  for(const cell of cells.filter(cell=>FIXTURES.includes(cell.is)))
    if(!SIDES.some(([dx,dz])=>reached.has((cell.x+dx)+','+(cell.z+dz))))say('nobody can reach the '+cell.is+' at '+id(cell));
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
  const found=new Map();
  let grid=room.grid;
  for(let quarter=0;quarter<4;quarter++,grid=turn(grid)){
    for(const [flipped,shape] of [[false,grid],[true,mirror(grid)]]){
      const key=shape.join('/');
      if(!found.has(key))found.set(key,{...room,grid:shape,turned:quarter,mirrored:flipped});
    }
  }
  return [...found.values()];
}
