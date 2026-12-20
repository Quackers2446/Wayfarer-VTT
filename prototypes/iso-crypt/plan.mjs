// The crypt's floor plan, and the same plan written the way Wayfarer describes a map.
// One world unit, and one plan character, is one 5 ft square.
export const PLAN=[
  '#########################',
  '#########.......#########',
  '#########.......#########',
  '#########.......#########',
  '############D############',
  '#####.............#######',
  '#####.............#######',
  '#####...................#',
  '#####...................#',
  '#####.............#.....#',
  '#####.............#.....#',
  '#####.............#.....#',
  '#####.............#.....#',
  '########D################',
  '#####.......#############',
  '#####.......#############',
  '#####.......#############',
  '#########################',
];
export const COLS=PLAN[0].length,ROWS=PLAN.length,CELL=64;
export const at=(x,z)=>PLAN[z]?.[x]??'#';
export const key=(x,z)=>x+','+z;
export const isOpen=(x,z)=>at(x,z)!=='#';
const SIDES=[[1,0],[-1,0],[0,1],[0,-1]];

/** Rooms are the open ground the doors divide. */
export const roomOf=new Map();
export let roomCount=0;
for(let z=0;z<ROWS;z++)for(let x=0;x<COLS;x++){
  if(at(x,z)!=='.'||roomOf.has(key(x,z)))continue;
  const id=roomCount++,queue=[[x,z]];
  roomOf.set(key(x,z),id);
  for(const [cx,cz] of queue)for(const [dx,dz] of SIDES){
    const nx=cx+dx,nz=cz+dz;
    if(at(nx,nz)==='.'&&!roomOf.has(key(nx,nz))){roomOf.set(key(nx,nz),id);queue.push([nx,nz]);}
  }
}

// A door hangs on the edge of its square that faces away from the entrance.
export const DOORS=[{id:'crypt-chapel',x:8,z:13,edge:13},{id:'crypt-vault',x:12,z:4,edge:5}];

const walls=[];
for(let z=0;z<ROWS;z++)for(let x=0;x<COLS;x++){
  if(!isOpen(x,z))continue;
  if(!isOpen(x-1,z))walls.push({x1:x,y1:z,x2:x,y2:z+1});
  if(!isOpen(x+1,z))walls.push({x1:x+1,y1:z,x2:x+1,y2:z+1});
  if(!isOpen(x,z-1))walls.push({x1:x,y1:z,x2:x+1,y2:z});
  if(!isOpen(x,z+1))walls.push({x1:x,y1:z+1,x2:x+1,y2:z+1});
}
export const wallData={manual:true,walls,doors:DOORS.map(({id,x,edge})=>({id,x1:x,y1:edge,x2:x+1,y2:edge,state:'closed'}))};

const floorRows={};
for(let z=0;z<ROWS;z++)for(let x=0;x<COLS;x++)if(isOpen(x,z)){
  const spans=floorRows[z]??=[];
  if(spans.at(-1)?.[1]===x-1)spans.at(-1)[1]=x;else spans.push([x,x]);
}

const region=(id,name,text,x,z,w,d)=>({id,entry:{name,entries:[{type:'insetReadaloud',entries:[text]}]},
  points:[[x*CELL,z*CELL],[(x+w)*CELL,z*CELL],[(x+w)*CELL,(z+d)*CELL],[x*CELL,(z+d)*CELL]]});

export const cryptMap={
  // "training" is the game's built-in module: nothing to download, nothing auto-populated.
  module:'training',key:'candle-crypt',id:'candle-crypt',title:'The Candle Crypt',
  width:COLS*CELL,height:ROWS*CELL,size:CELL,cols:COLS,rows:ROWS,offsetX:0,offsetY:0,cellWidth:CELL,cellHeight:CELL,
  floorRows,wallData,
  regions:[
    region('entry','Entry hall','Two torches gutter beside an iron-bound door. Something beyond it shifts, dry as kindling.',5,14,7,3),
    region('chapel','Candle chapel','Braziers burn around three stone coffins. The dead here have not stayed still.',5,5,13,8),
    region('store','Store room','Casks and shelves, left as though someone meant to come back.',19,7,5,6),
    region('vault','Sealed vault','Coins spill across the floor before a great chest. A cold figure keeps watch.',9,1,7,3),
  ],
};
export const HERO_SQUARES=[[7,15],[8,16],[9,15],[9,16]];
export const FOES=[
  {name:'Skeleton',nickname:'Bones',x:10,z:6},
  {name:'Skeleton',nickname:'Rattle',x:13,z:6},
  {name:'Skeleton',nickname:'Marrow',x:16,z:9},
  {name:'Wight',nickname:'The Warden',x:12,z:2},
];
