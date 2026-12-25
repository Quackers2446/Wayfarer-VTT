// Places with walls of their own on an open floor: log cabins with a door, and caves with a mouth.
// Their walls are ordinary solid squares, so sight, movement and saving need nothing new. The list of which
// squares are which is what lets the board draw logs, rock and a roof instead of open country.

/** How far a cave's floor reaches from its middle, and how thick its rock is. */
const LAIR={floor:5.5,rock:2.5};
/** A grotto is a small cave, to fit in the country between bigger places. */
export const GROTTO={floor:3.5,rock:2};

/** Which way out of a door leads, for each wall it can be in. */
export const OUT={east:[1,0],south:[0,1],west:[-1,0],north:[0,-1]};
/** Floor inside a cabin, as [from the door to the back wall, from side to side]: small ones, middling ones, big ones. */
export const CABIN_SIZES=[[[5,4]],[[7,4],[5,6],[6,5]],[[7,5],[7,6]]];

/** A log cabin with its two-wide door in the wall named by `facing`. */
export function planCabin({x,z},facing='east',[deep,wide]=CABIN_SIZES[0][0]){
  const [ox,oz]=OUT[facing];
  // Counted from inside: `u` runs from the door to the back wall, `v` along the door's wall.
  const u0=-Math.floor(deep/2),u1=u0+deep-1,v0=-Math.floor(wide/2),v1=v0+wide-1;
  const at=(u,v)=>({x:x-ox*u-oz*v,z:z-oz*u+ox*v});
  const walls=[],inside=[],door=[],clear=[];
  // One square past the walls is trodden ground, so nothing of the country grows against the logs.
  for(let u=u0-2;u<=u1+2;u++)for(let v=v0-2;v<=v1+2;v++){
    const cell=at(u,v);
    if(u>=u0&&u<=u1&&v>=v0&&v<=v1)inside.push(cell);
    else if(u<u0-1||u>u1+1||v<v0-1||v>v1+1)clear.push(cell);
    else if(u===u0-1&&(v===-1||v===0))door.push(cell);
    else walls.push(cell);
  }
  door.sort((a,b)=>a.x-b.x||a.z-b.z);
  const xs=walls.map(cell=>cell.x),zs=walls.map(cell=>cell.z);
  // Furnishings are written for the smallest cabin; in a bigger one what stood by a wall still does.
  const place=(du,dv)=>at(du===-2?u0:du===-1?u0+1:du===1?u1-1:du===2?u1:0,dv===-2?v0:dv===-1?v0+1:dv===0?v1-1:v1);
  return {kind:'cabin',facing,out:[ox,oz],x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs),
    walls,inside,door,clear,place,approach:{x:door[1].x+ox*2,z:door[1].z+oz*2}};
}

/** A hollow in a mound of rock, its mouth three wide, facing west (`way` 1) or east (-1). */
export function planCave({x,z},way,rough,{floor:CAVE,rock:ROCK}=LAIR){
  const reach=Math.ceil(CAVE+ROCK)+1,walls=[],inside=[],clear=[];
  for(let cz=z-reach;cz<=z+reach;cz++)for(let cx=x-reach;cx<=x+reach;cx++){
    const out=Math.hypot(cx-x,(cz-z)*1.1),bumpy=out+(rough(cx,cz)-.5)*1.6;
    const mouth=Math.abs(cz-z)<=1&&(x-cx)*way>0&&out<=CAVE+ROCK+1;
    if(bumpy<=CAVE||mouth)inside.push({x:cx,z:cz});
    else if(out<=CAVE+ROCK+(rough(cz,cx)-.5)*2)walls.push({x:cx,z:cz});
  }
  return {kind:'cave',way,out:[-way,0],place:(du,dv)=>({x:x+du*way,z:z+dv}),x0:x-reach,x1:x+reach,z0:z-reach,z1:z+reach,walls,inside,door:[],clear,
    approach:{x:x-way*Math.ceil(CAVE+ROCK+2),z}};
}

/** Lay a shelter over whatever country was there. */
export function raise(shelter,set){
  for(const {x,z} of [...shelter.clear,...shelter.inside])set(x,z,'.');
  for(const {x,z} of shelter.walls)set(x,z,'#');
  for(const {x,z} of shelter.door)set(x,z,'D');
}

/** The door of a cabin, in the shape every other door on a floor has: its line runs along the room's edge. */
export function cabinDoor({door,facing},room){
  const [first]=door,across=facing==='north'||facing==='south';
  const line=across?first.z+(facing==='north'?1:0):first.x+(facing==='west'?1:0);
  return {id:'cabin-'+room,room,cell:first,cells:door,side:facing,
    ...(across?{x1:first.x,y1:line,x2:first.x+2,y2:line}:{x1:line,y1:first.z,x2:line,y2:first.z+2}),label:'Cabin door'};
}
