// What the dungeon builder does to a drawing. Nothing here touches the screen, so it can be checked on its own.
import {CHEST_GRADES,DOOR_KINDS,MAX_SIDE,PROPS,TRAPS,doorSquares,doorwayAt,isFloor,mapLevel,monsterCells,newDungeon,setFloor,startSquare} from './custom-dungeon.mjs';
import {reliefOf} from './pixel/relief.mjs';

export const MIN_COLS=12,MIN_ROWS=10;
export const inside=(dungeon,x,z)=>x>=0&&z>=0&&x<dungeon.cols&&z<dungeon.rows;
const key=(x,z)=>x+':'+z;
const SIDES=[[0,-1],[-1,0],[1,0],[0,1]];
const marks=new Map(PROPS.map(([kind,,mark])=>[kind,mark]));
/** Furniture that nobody can stand on. */
const solidAt=(dungeon,x,z)=>dungeon.props.some(prop=>prop.x===x&&prop.z===z&&'pf'.includes(prop.mark??marks.get(prop.kind)??'c'));

// ---------- which squares a stroke covers ----------
export function brushCells(x,z,size=1){
  const from=-Math.floor((size-1)/2),cells=[];
  for(let dz=0;dz<size;dz++)for(let dx=0;dx<size;dx++)cells.push([x+from+dx,z+from+dz]);
  return cells;
}

export function rectCells([ax,az],[bx,bz]){
  const cells=[];
  for(let z=Math.min(az,bz);z<=Math.max(az,bz);z++)for(let x=Math.min(ax,bx);x<=Math.max(ax,bx);x++)cells.push([x,z]);
  return cells;
}

/** The oval that fills the rectangle between two corners. */
export function roundCells(a,b){
  const x0=Math.min(a[0],b[0]),z0=Math.min(a[1],b[1]),w=Math.abs(a[0]-b[0])+1,d=Math.abs(a[1]-b[1])+1;
  return rectCells(a,b).filter(([x,z])=>((x-x0+.5)/w*2-1)**2+((z-z0+.5)/d*2-1)**2<=1.05);
}

/** A passage with one turn in it, going the longer way first. */
export function passageCells([ax,az],[bx,bz],width=2){
  const across=Math.abs(bx-ax)>=Math.abs(bz-az),corner=across?[bx,az]:[ax,bz],seen=new Map();
  for(const [from,to] of [[[ax,az],corner],[corner,[bx,bz]]])
    for(const [x,z] of rectCells(from,to))for(let dz=0;dz<width;dz++)for(let dx=0;dx<width;dx++)seen.set(key(x+dx,z+dz),[x+dx,z+dz]);
  return [...seen.values()];
}

/** Every square a straight drag passes through, so a quick stroke leaves no gaps. */
export function lineCells([ax,az],[bx,bz]){
  const steps=Math.max(Math.abs(bx-ax),Math.abs(bz-az));
  return Array.from({length:steps+1},(_,i)=>steps?[Math.round(ax+(bx-ax)*i/steps),Math.round(az+(bz-az)*i/steps)]:[ax,az]);
}

export function carve(dungeon,cells,open){
  let changed=false;
  for(const [x,z] of cells)changed=setFloor(dungeon,x,z,open)||changed;
  return changed;
}

// ---------- doors ----------
const overlaps=(dungeon,door)=>dungeon.doors.some(other=>doorSquares(other).some(([a,b])=>doorSquares(door).some(([c,d])=>a===c&&b===d)));

/**
 * The door a click on this square would hang: across a passage two squares wide, or else cut through a
 * wall one square thick. `cut` lists the squares that would be opened. Null where neither fits.
 */
export function doorPlan(dungeon,x,z){
  const found=doorwayAt(dungeon,x,z);
  if(found)return overlaps(dungeon,found)?null:{door:found,cut:[]};
  if(!inside(dungeon,x,z)||isFloor(dungeon,x,z))return null;
  for(const turned of [false,true]){
    const [ax,az]=turned?[1,0]:[0,1],[lx,lz]=turned?[0,1]:[1,0];
    for(const first of [0,-1]){
      const left=x+first*lx,top=z+first*lz,cells=[[left,top],[left+lx,top+lz]];
      if(cells.some(([a,b])=>!inside(dungeon,a,b)||isFloor(dungeon,a,b)||!isFloor(dungeon,a-ax,b-az)||!isFloor(dungeon,a+ax,b+az)))continue;
      if(isFloor(dungeon,left-lx,top-lz)||isFloor(dungeon,left+2*lx,top+2*lz))continue;
      const door={x:left,z:top,turned};
      if(!overlaps(dungeon,door))return {door,cut:cells};
    }
  }
  return null;
}

export function hangDoor(dungeon,x,z){
  const plan=doorPlan(dungeon,x,z);
  if(!plan)return false;
  carve(dungeon,plan.cut,true);
  dungeon.doors.push(plan.door);
  return true;
}

// ---------- torches ----------
export const wallsBy=(dungeon,x,z)=>isFloor(dungeon,x,z)?SIDES.filter(([dx,dz])=>!isFloor(dungeon,x+dx,z+dz)):[];

/** Hang a torch here, or move the one here round to the next wall. */
export function placeTorch(dungeon,x,z){
  const walls=wallsBy(dungeon,x,z);
  if(!walls.length)return false;
  const old=dungeon.torches.find(torch=>torch.x===x&&torch.z===z);
  const at=old?walls.findIndex(([dx,dz])=>dx===old.dx&&dz===old.dz)+1:0;
  const [dx,dz]=walls[at%walls.length];
  if(old&&old.dx===dx&&old.dz===dz)return false;
  dungeon.torches=[...dungeon.torches.filter(torch=>torch!==old),{x,z,dx,dz}];
  return true;
}

/** Torches spaced along the walls, the far ones first since those face the board's camera. */
export function autoTorches(dungeon,apart=6){
  const spots=[];
  for(let z=0;z<dungeon.rows;z++)for(let x=0;x<dungeon.cols;x++){
    const walls=wallsBy(dungeon,x,z);
    if(!walls.length||dungeon.props.some(prop=>prop.x===x&&prop.z===z))continue;
    const back=walls.find(([dx,dz])=>dx<0||dz<0);
    spots.push({x,z,wall:back??walls[0],rank:back?0:1});
  }
  spots.sort((a,b)=>a.rank-b.rank||a.z-b.z||a.x-b.x);
  let added=0;
  for(const {x,z,wall:[dx,dz]} of spots){
    if(dungeon.torches.some(torch=>Math.max(Math.abs(torch.x-x),Math.abs(torch.z-z))<apart))continue;
    dungeon.torches.push({x,z,dx,dz});added++;
  }
  return added;
}

// ---------- things that stand on the floor ----------
const elsewhere=(x,z)=>item=>item.x!==x||item.z!==z;
const on=(list,x,z)=>(list??[]).findIndex(item=>item.x===x&&item.z===z);
const doorAt=(dungeon,x,z)=>dungeon.doors.findIndex(entry=>doorSquares(entry).some(([a,b])=>a===x&&b===z));

export function placeProp(dungeon,kind,x,z){
  if(!isFloor(dungeon,x,z)||dungeon.props.some(prop=>prop.x===x&&prop.z===z&&prop.kind===kind))return false;
  dungeon.props=[...dungeon.props.filter(elsewhere(x,z)),{kind,x,z}];
  // A chest gives way; a trap stays under anything that can still be walked on.
  dungeon.chests=(dungeon.chests??[]).filter(elsewhere(x,z));
  if(solidAt(dungeon,x,z))dungeon.traps=(dungeon.traps??[]).filter(elsewhere(x,z));
  return true;
}

// ---------- chests and traps ----------
/** Why a chest or a trap cannot go here, or ''. */
export function fixtureProblem(dungeon,type,x,z){
  if(!isFloor(dungeon,x,z))return 'Dig some floor there first.';
  if(doorAt(dungeon,x,z)>=0)return 'That is a doorway.';
  if(dungeon.start?.[0]===x&&dungeon.start[1]===z)return 'The party arrives on that square.';
  if(type==='chest'&&monsterAt(dungeon,x,z)>=0)return 'A creature stands there.';
  if(type==='trap'&&solidAt(dungeon,x,z))return 'Nobody could step there.';
  return '';
}

export function placeChest(dungeon,chest){
  const {x,z}=chest;
  if(fixtureProblem(dungeon,'chest',x,z))return false;
  const old=dungeon.chests?.[on(dungeon.chests,x,z)];
  if(old&&old.grade===chest.grade&&Boolean(old.mimic)===Boolean(chest.mimic))return false;
  dungeon.props=dungeon.props.filter(elsewhere(x,z));
  dungeon.traps=(dungeon.traps??[]).filter(elsewhere(x,z));
  dungeon.chests=[...(dungeon.chests??[]).filter(elsewhere(x,z)),{x,z,grade:chest.grade,...(chest.mimic&&{mimic:true})}];
  return true;
}

export function placeTrap(dungeon,trap){
  const {x,z}=trap;
  if(fixtureProblem(dungeon,'trap',x,z))return false;
  const old=dungeon.traps?.[on(dungeon.traps,x,z)];
  if(old&&old.kind===trap.kind&&old.dc===trap.dc)return false;
  dungeon.chests=(dungeon.chests??[]).filter(elsewhere(x,z));
  dungeon.traps=[...(dungeon.traps??[]).filter(elsewhere(x,z)),{x,z,kind:trap.kind,dc:trap.dc}];
  return true;
}

// ---------- raised ground and stairs ----------
export const HEIGHTS=[5,10];
/** The raised square or stair here, if the ground is not flat. Bridges run over the top and are left alone. */
export const raisedAt=(dungeon,x,z)=>{
  for(const platform of dungeon.platforms??[])if(platform.kind!=='bridge'){
    const cell=platform.cells.find(entry=>entry.x===x&&entry.z===z);
    if(cell)return cell;
  }
  return null;
};

/** Give one square its height; null lays it flat. */
function setGround(dungeon,x,z,cell){
  const platforms=(dungeon.platforms??[]).map(platform=>platform.kind==='bridge'?platform:
    {...platform,cells:platform.cells.filter(elsewhere(x,z))});
  if(cell){
    let mine=platforms.find(platform=>platform.kind!=='bridge'&&platform.name==='raised ground');
    if(!mine)platforms.push(mine={kind:'floor',name:'raised ground',room:0,cells:[]});
    mine.cells.push(cell);
  }
  dungeon.platforms=platforms.filter(platform=>platform.cells.length);
}

/** Raise (or, at 0 ft, flatten) the floor squares among these. */
export function raise(dungeon,cells,ft){
  let changed=false;
  for(const [x,z] of cells){
    if(!isFloor(dungeon,x,z)||doorAt(dungeon,x,z)>=0)continue;
    const now=raisedAt(dungeon,x,z);
    if(ft?now&&!now.way&&now.ft===ft:!now)continue;
    setGround(dungeon,x,z,ft?{x,z,ft}:null);
    changed=true;
  }
  return changed;
}

const CLIMBS=[['n',0,-1],['e',1,0],['s',0,1],['w',-1,0]];
const height=(dungeon,x,z)=>raisedAt(dungeon,x,z)?.ft??0;
const stairFloor=(dungeon,x,z)=>isFloor(dungeon,x,z)&&doorAt(dungeon,x,z)<0&&!solidAt(dungeon,x,z);

/**
 * The stair a click here would build: up onto the raised ground beside it, five feet to a square, so a
 * ten-foot ledge takes a second square behind. `turn` picks among the ledges; null where there is none.
 */
export function stairPlan(dungeon,x,z,turn=0){
  if(!stairFloor(dungeon,x,z))return null;
  const ledges=CLIMBS.flatMap(([way,dx,dz])=>{
    const next=raisedAt(dungeon,x+dx,z+dz);
    // A stair carrying on up is met at its foot.
    const top=!next||next.way&&next.way!==way?0:next.way?next.ft-(next.riseFt??5)/2:next.ft;
    return top>=5&&isFloor(dungeon,x+dx,z+dz)?[{way,dx,dz,top}]:[];
  });
  if(!ledges.length)return null;
  // Prefer the way with room to climb from: open ground behind, lower than the ledge.
  const room=({dx,dz,top})=>stairFloor(dungeon,x-dx,z-dz)&&height(dungeon,x-dx,z-dz)<top;
  ledges.sort((a,b)=>room(b)-room(a));
  const {way,dx,dz,top}=ledges[turn%ledges.length];
  const cells=[{x,z,ft:top-2.5,way,kind:'stairs'}];
  let short=false;
  if(height(dungeon,x-dx,z-dz)<top-5){
    if(stairFloor(dungeon,x-dx,z-dz))cells.push({x:x-dx,z:z-dz,ft:top-7.5,way,kind:'stairs'});
    else short=true;
  }
  return {cells,short};
}

export function placeStairs(dungeon,x,z,turn=0){
  const plan=stairPlan(dungeon,x,z,turn);
  if(!plan||plan.cells.every(cell=>{const now=raisedAt(dungeon,cell.x,cell.z);return now&&now.way===cell.way&&now.ft===cell.ft;}))return false;
  for(const cell of plan.cells)setGround(dungeon,cell.x,cell.z,cell);
  return true;
}

export const monsterAt=(dungeon,x,z)=>(dungeon.monsters??[]).findIndex(monster=>monsterCells(monster).some(([a,b])=>a===x&&b===z));

/** Why this creature cannot stand with its corner here, or '' if it can. `skip` is the one being moved. */
export function monsterProblem(dungeon,monster,skip=-1){
  const cells=monsterCells(monster);
  if(cells.some(([x,z])=>!isFloor(dungeon,x,z)))return monster.name+' needs '+(cells.length>1?Math.sqrt(cells.length)+' × '+Math.sqrt(cells.length)+' squares of floor.':'floor to stand on.');
  if(cells.some(([x,z])=>solidAt(dungeon,x,z)))return 'Something solid is in the way.';
  if(cells.some(([x,z])=>on(dungeon.chests,x,z)>=0))return 'A chest is in the way.';
  if((dungeon.monsters??[]).some((other,i)=>i!==skip&&monsterCells(other).some(([a,b])=>cells.some(([x,z])=>a===x&&b===z))))return 'Another creature stands there.';
  return '';
}

export function placeMonster(dungeon,monster){
  const problem=monsterProblem(dungeon,monster);
  if(!problem)(dungeon.monsters??=[]).push({...monster});
  return problem;
}

/**
 * The topmost thing on a square: a creature, the party's start, a chest, furniture, a torch, a trap, a
 * door, and last the lie of the ground itself (stairs, or raised ground).
 */
export function thingAt(dungeon,x,z){
  const monster=monsterAt(dungeon,x,z);
  if(monster>=0)return {type:'monster',index:monster};
  if(dungeon.start?.[0]===x&&dungeon.start[1]===z)return {type:'start',index:0};
  for(const [type,list] of [['chest',dungeon.chests],['prop',dungeon.props],['torch',dungeon.torches],['trap',dungeon.traps]]){
    const index=on(list,x,z);
    if(index>=0)return {type,index};
  }
  const door=doorAt(dungeon,x,z);
  if(door>=0)return {type:'door',index:door};
  const ground=raisedAt(dungeon,x,z);
  return ground?{type:ground.way?'stairs':'raised',index:0,x,z}:null;
}

const LISTS={monster:'monsters',prop:'props',torch:'torches',door:'doors',chest:'chests',trap:'traps'};
export function removeThing(dungeon,thing){
  if(!thing)return false;
  const {type,index,x,z}=thing;
  if(type==='start')dungeon.start=null;
  else if(type==='stairs'||type==='raised'){
    if(!raisedAt(dungeon,x,z))return false;
    setGround(dungeon,x,z,null);
  }else dungeon[LISTS[type]].splice(index,1);
  return true;
}

/** Take everything off a square; the floor itself stays, and the lie of the ground goes only if it was bare. */
export function clearSquare(dungeon,x,z){
  let changed=false;
  for(let thing=thingAt(dungeon,x,z);thing;thing=thingAt(dungeon,x,z)){
    if(changed&&(thing.type==='stairs'||thing.type==='raised'))break;
    changed=removeThing(dungeon,thing)||changed;
    if(!changed)break;
  }
  return changed;
}

/** Put a thing down somewhere else. Returns why it could not go there, or ''. */
export function moveThing(dungeon,{type,index},x,z){
  if(type==='monster'){
    const moved={...dungeon.monsters[index],x,z},problem=monsterProblem(dungeon,moved,index);
    if(!problem)dungeon.monsters[index]=moved;
    return problem;
  }
  if(type==='door'){
    const [old]=dungeon.doors.splice(index,1);
    if(hangDoor(dungeon,x,z))return '';
    dungeon.doors.splice(index,0,old);
    return 'A door does not fit there.';
  }
  if(type==='stairs'||type==='raised')return 'The ground stays where it is; use Raise or Stairs.';
  if(!isFloor(dungeon,x,z))return 'That is solid rock.';
  if(type==='chest'||type==='trap'){
    const list=dungeon[LISTS[type]],moved={...list[index],x,z},problem=fixtureProblem(dungeon,type,x,z);
    if(problem)return problem;
    list.splice(index,1);
    if(type==='chest')placeChest(dungeon,moved);else placeTrap(dungeon,moved);
    return '';
  }
  if(type==='start')dungeon.start=[x,z];
  else if(type==='prop'){
    const moved={...dungeon.props[index],x,z};
    dungeon.props=[...dungeon.props.filter((item,i)=>i!==index&&(item.x!==x||item.z!==z)),moved];
  }else{
    const walls=wallsBy(dungeon,x,z);
    if(!walls.length)return 'A torch needs a wall beside it.';
    const [dx,dz]=walls[0];
    dungeon.torches=[...dungeon.torches.filter((item,i)=>i!==index&&(item.x!==x||item.z!==z)),{x,z,dx,dz}];
  }
  return '';
}

/** Floor that cannot be walked to from where the party arrives. */
export function unreachable(dungeon){
  const start=startSquare(dungeon);
  if(!start)return [];
  const seen=new Set([key(...start)]),queue=[start];
  // Feet go up or down five feet in a step, no more.
  const relief=reliefOf(dungeon.platforms),ft=(x,z)=>relief.get(key(x,z))?.ft??0;
  for(const [x,z] of queue)for(const [dx,dz] of SIDES){
    const a=x+dx,b=z+dz;
    if(seen.has(key(a,b))||!isFloor(dungeon,a,b)||solidAt(dungeon,a,b)||Math.abs(ft(a,b)-ft(x,z))>5)continue;
    seen.add(key(a,b));queue.push([a,b]);
  }
  const lost=[];
  for(let z=0;z<dungeon.rows;z++)for(let x=0;x<dungeon.cols;x++)if(isFloor(dungeon,x,z)&&!seen.has(key(x,z))&&!solidAt(dungeon,x,z))lost.push([x,z]);
  return lost;
}

export const floorCount=dungeon=>dungeon.grid.reduce((sum,line)=>sum+line.split('.').length-1,0);

/** Shrinking takes away what stood outside; growing adds rock. */
export function resizeDungeon(dungeon,cols,rows){
  const fit=(value,least,now)=>Math.max(least,Math.min(MAX_SIDE,Math.round(Number(value))||now));
  cols=fit(cols,MIN_COLS,dungeon.cols);rows=fit(rows,MIN_ROWS,dungeon.rows);
  if(cols===dungeon.cols&&rows===dungeon.rows)return false;
  for(let z=0;z<dungeon.rows;z++)for(let x=0;x<dungeon.cols;x++)if(x>=cols||z>=rows)setFloor(dungeon,x,z,false);
  dungeon.grid=Array.from({length:rows},(_,z)=>(dungeon.grid[z]??'').slice(0,cols).padEnd(cols,'#'));
  Object.assign(dungeon,{cols,rows});
  return true;
}

// ---------- ready-made rooms ----------
// '.' floor, '#' rock, ' ' left alone, 'i' floor with a torch; other letters are furniture on floor.
const LETTERS={p:'pillar',b:'brazier',f:'fountain',s:'shrine',t:'table',k:'barrel',c:'crate',r:'rack',o:'coffin',
  n:'nest',e:'elder',x:'bones',u:'rubble',q:'candles',m:'coins',v:'pot',h:'shards'};
export const STAMPS=[
  {id:'hall',name:'Pillared hall',rows:[
    'i....i....i',
    '...........',
    '..p..p..p..',
    'i.........i',
    'i.........i',
    '..p..p..p..',
    '...........',
    '.....i.....']},
  {id:'guard',name:'Guard room',rows:[
    'irr...i',
    '.......',
    '..tt..k',
    '..tt..k',
    '.......',
    'ic....i']},
  {id:'crypt',name:'Crypt',rows:[
    '...iqqi...',
    '..........',
    '.o.o..o.o.',
    '.o.o..o.o.',
    '.x......x.',
    '.o.o..o.o.',
    'io.o..o.oi']},
  {id:'chapel',name:'Chapel',rows:[
    'ibqsqbi',
    '.......',
    'p.....p',
    '.tt.tt.',
    'p.....p',
    '.tt.tt.',
    'p.....p',
    '.......']},
  {id:'store',name:'Storeroom',rows:[
    'ikkcc.',
    'k....c',
    '......',
    'c.kk..',
    'cc.v.i']},
  {id:'cavern',name:'Round cavern',rows:[
    '   ....u.   ',
    '  ......u.  ',
    ' .u........ ',
    '.....h......',
    '............',
    '..........x.',
    ' ..h....... ',
    '  .x.....  ',
    '    ....    ']},
  {id:'vault',name:'Treasure vault',rows:[
    'im...mi',
    'mmv.vmm',
    '.......',
    '.p...p.',
    'i.....i']},
  {id:'lair',name:'Dragon lair',rows:[
    '  h.mmm.h  ',
    ' ..mmemm.. ',
    '.h..mmm..h.',
    '...........',
    '.n.......n.',
    '....x......',
    ' .......x. ',
    '  ix...i   ']},
  {id:'court',name:'Fountain court',rows:[
    'i.......i',
    '.p.....p.',
    '.........',
    '....f....',
    '.........',
    '.p.....p.',
    'i.......i']},
];

/** The stamp's squares centred on a square, turned a quarter at a time. */
export function stampCells(stamp,x,z,turn=0){
  const d=stamp.rows.length,w=Math.max(...stamp.rows.map(row=>row.length)),cells=[];
  const [wide,deep]=turn%2?[d,w]:[w,d],left=x-Math.floor(wide/2),top=z-Math.floor(deep/2);
  stamp.rows.forEach((row,j)=>[...row].forEach((letter,i)=>{
    if(letter===' ')return;
    const [u,v]=[[i,j],[d-1-j,i],[w-1-i,d-1-j],[j,w-1-i]][turn%4];
    cells.push({x:left+u,z:top+v,letter});
  }));
  return cells;
}

/** Lay a ready-made room over whatever was there. Returns false if it would hang off the map. */
export function applyStamp(dungeon,stamp,x,z,turn=0){
  const cells=stampCells(stamp,x,z,turn);
  if(cells.some(cell=>!inside(dungeon,cell.x,cell.z)))return false;
  for(const cell of cells){
    setFloor(dungeon,cell.x,cell.z,cell.letter!=='#');
    if(cell.letter==='#')continue;
    clearSquare(dungeon,cell.x,cell.z);
    raise(dungeon,[[cell.x,cell.z]],0);
    if(LETTERS[cell.letter])dungeon.props.push({kind:LETTERS[cell.letter],x:cell.x,z:cell.z});
  }
  // Torches go up once every wall of the room stands.
  for(const cell of cells)if(cell.letter==='i')placeTorch(dungeon,cell.x,cell.z);
  return true;
}

// ---------- files ----------
export const toFile=dungeon=>JSON.stringify({wayfarer:'dungeon',version:1,dungeon});

/** Read a dungeon someone saved to a file, keeping only what the builder itself writes. */
export function fromFile(text){
  const bad=()=>{throw new Error('That file is not a Wayfarer dungeon.');};
  let data;
  try{data=JSON.parse(text);}catch{bad();}
  const source=data?.wayfarer==='dungeon'?data.dungeon:null;
  if(!source||!Array.isArray(source.grid))bad();
  const {cols,rows}=source;
  if(![cols,rows].every(side=>Number.isInteger(side)&&side>0&&side<=MAX_SIDE)||source.grid.length!==rows||
    !source.grid.every(line=>typeof line==='string'&&line.length===cols&&/^[.#]*$/.test(line)))bad();
  const dungeon=Object.assign(newDungeon(cols,rows),{name:String(source.name??'My dungeon').slice(0,60),
    style:String(source.style??'keep'),grid:[...source.grid]});
  const here=item=>Number.isInteger(item?.x)&&Number.isInteger(item?.z)&&isFloor(dungeon,item.x,item.z);
  const list=name=>Array.isArray(source[name])?source[name].slice(0,4000):[];
  dungeon.props=list('props').filter(item=>here(item)&&marks.has(item.kind))
    .map(({kind,x,z,mark})=>({kind,x,z,...('cpf.'.includes(mark||' ')&&{mark})}));
  dungeon.torches=list('torches').filter(item=>here(item)&&SIDES.some(([dx,dz])=>dx===item.dx&&dz===item.dz)).map(({x,z,dx,dz})=>({x,z,dx,dz}));
  dungeon.doors=list('doors').filter(door=>Number.isInteger(door?.x)&&Number.isInteger(door?.z)&&doorSquares(door).every(([x,z])=>isFloor(dungeon,x,z)))
    .map(door=>({x:door.x,z:door.z,turned:Boolean(door.turned),...Object.fromEntries(DOOR_KINDS.filter(kind=>door[kind]===true).map(kind=>[kind,true]))}));
  const notes=list('notes').filter(item=>here(item)&&typeof item.text==='string')
    .map(({x,z,title,text})=>({x,z,title:String(title??'Note').slice(0,80),text:text.slice(0,12000)}));
  if(notes.length)dungeon.notes=notes;
  dungeon.level=mapLevel(source);
  dungeon.chests=list('chests').filter(here).map(({x,z,grade,mimic})=>({x,z,
    grade:CHEST_GRADES.some(([id])=>id===grade)?grade:'wooden',...(mimic&&{mimic:true})}));
  dungeon.traps=list('traps').filter(here).map(({x,z,kind,dc})=>({x,z,kind:TRAPS.some(trap=>trap.id===kind)?kind:TRAPS[0].id,
    dc:Number.isInteger(dc)&&dc>=5&&dc<=25?dc:13}));
  dungeon.monsters=list('monsters').filter(item=>here(item)&&typeof item.name==='string')
    .map(({name,x,z,size,side,hidden,label})=>({name:name.slice(0,80),x,z,size:'TSMLHG'.includes(size||' ')?size:'M',
      side:['hostile','party','neutral'].includes(side)?side:'hostile',hidden:Boolean(hidden),
      // What this one is called at the table, where the book gives it a name.
      ...(typeof label==='string'&&label.trim()&&{label:label.trim().slice(0,40)})}));
  if(Array.isArray(source.start)&&isFloor(dungeon,source.start[0],source.start[1]))dungeon.start=[source.start[0],source.start[1]];
  const platforms=list('platforms').flatMap(platform=>{
    const cells=(Array.isArray(platform?.cells)?platform.cells:[]).slice(0,MAX_SIDE*MAX_SIDE)
      .filter(cell=>here(cell)&&Number.isFinite(cell.ft)&&cell.ft>=0&&cell.ft<=60)
      .map(({x,z,ft,way,kind,riseFt,steep})=>({x,z,ft,...('nsew'.includes(way||' ')&&{way}),...(kind==='stairs'&&{kind}),
        ...(Number.isFinite(riseFt)&&{riseFt}),...(steep&&{steep:true})}));
    return cells.length?[{kind:platform.kind==='bridge'?'bridge':'floor',name:String(platform.name??'raised ground').slice(0,40),room:0,cells}]:[];
  });
  if(platforms.length)dungeon.platforms=platforms;
  // The sanctuary's caverns only come from the built-in map; keep them when present.
  for(const name of ['heart','cavern','caves','text'])if(source[name])dungeon[name]=structuredClone(source[name]);
  return dungeon;
}
