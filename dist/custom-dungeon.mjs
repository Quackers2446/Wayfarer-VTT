// Dungeons you paint yourself. What is saved is the drawing; the board gets the same floor plan a delve
// generates, so walls, sight, doors and the pixel art all come with it.
import {floorMap} from './floor-map.mjs';
import {registerCustomMaps} from './encounters.mjs';

export const CUSTOM='custom';
export const MAX_SIDE=96;
export const STYLES=[['keep','Stone keep'],['underdark','Cavern'],['forge','Forge'],['frost','Ice cave'],['tavern','Tavern']];
/** Furniture and what it does to its square: c gives cover, p blocks the way, f blocks but can be seen over. */
export const PROPS=[['barrel','Barrel','c'],['crate','Crate','c'],['table','Table','c'],['rack','Weapon rack','c'],['coffin','Coffin','c'],
  ['pillar','Pillar','p'],['brazier','Brazier','p'],['fountain','Fountain','f'],['shrine','Shrine','f'],
  ['bones','Bones','.'],['rubble','Rubble','.'],['candles','Candles','.'],['coins','Coins','.'],['pot','Pot','.']];

const STORE='wayfarer-dungeons';

export function savedDungeons(){
  try{
    const list=JSON.parse(localStorage.getItem(STORE));
    return Array.isArray(list) ? list.filter(entry=>entry?.id && Array.isArray(entry.grid)) : [];
  }catch{return [];}
}

export function saveDungeon(dungeon){
  const list=savedDungeons().filter(entry=>entry.id!==dungeon.id);
  localStorage.setItem(STORE,JSON.stringify([structuredClone(dungeon),...list]));
}

export function removeDungeon(id){
  localStorage.setItem(STORE,JSON.stringify(savedDungeons().filter(entry=>entry.id!==id)));
}

export const newDungeon=(cols=32,rows=24)=>({id:crypto.randomUUID(),name:'My dungeon',style:'keep',cols,rows,
  grid:Array.from({length:rows},()=>'#'.repeat(cols)),doors:[],props:[],torches:[],start:null});

export const isFloor=(dungeon,x,z)=>dungeon.grid[z]?.[x]==='.';

export function setFloor(dungeon,x,z,open){
  if(x<0||z<0||x>=dungeon.cols||z>=dungeon.rows || isFloor(dungeon,x,z)===open)return false;
  const line=dungeon.grid[z];
  dungeon.grid[z]=line.slice(0,x)+(open?'.':'#')+line.slice(x+1);
  if(!open){
    // Whatever stood on the square goes with it.
    dungeon.props=dungeon.props.filter(prop=>prop.x!==x||prop.z!==z);
    dungeon.torches=dungeon.torches.filter(torch=>torch.x!==x||torch.z!==z);
    dungeon.doors=dungeon.doors.filter(door=>!doorSquares(door).some(([dx,dz])=>dx===x&&dz===z));
    if(dungeon.start?.[0]===x&&dungeon.start[1]===z)dungeon.start=null;
  }
  return true;
}

export const doorSquares=door=>door.turned ? [[door.x,door.z],[door.x,door.z+1]] : [[door.x,door.z],[door.x+1,door.z]];

/**
 * The doorway a click on this square means: two squares across a passage, walled at both ends and open
 * on both faces. Returns null where no door would fit.
 */
export function doorwayAt(dungeon,x,z){
  const open=(a,b)=>isFloor(dungeon,a,b);
  for(const left of [x,x-1]){
    if(open(left,z)&&open(left+1,z)&&!open(left-1,z)&&!open(left+2,z)&&
        open(left,z-1)&&open(left+1,z-1))return {x:left,z,turned:false};
  }
  for(const top of [z,z-1]){
    if(open(x,top)&&open(x,top+1)&&!open(x,top-1)&&!open(x,top+2)&&
        open(x-1,top)&&open(x-1,top+1))return {x,z:top,turned:true};
  }
  return null;
}

/** Which wall a torch on this square hangs on, if any. */
export const torchWall=(dungeon,x,z)=>isFloor(dungeon,x,z)
  ? [[0,-1],[-1,0],[1,0],[0,1]].find(([dx,dz])=>!isFloor(dungeon,x+dx,z+dz)) : undefined;

export function startSquare(dungeon){
  if(dungeon.start)return dungeon.start;
  for(let z=0;z<dungeon.rows;z++){
    const x=dungeon.grid[z].indexOf('.');
    if(x>=0)return [x,z];
  }
  return null;
}

/**
 * The board uncovers an area at a time, as soon as one of its squares is seen. So an area is only floor that
 * joins up inside one small block: never both sides of a door, nor of a wall.
 */
function revealAreas(dungeon,marks){
  const {cols,rows}=dungeon,BLOCK=8,shut=new Set();
  for(const door of dungeon.doors)for(const [x,z] of doorSquares(door))
    shut.add(door.turned ? `${x-1},${z}|${x},${z}` : `${x},${z-1}|${x},${z}`);
  const area=marks.map(line=>line.map(()=>-1));
  let next=0;
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    if(marks[z][x]==='#'||area[z][x]>=0)continue;
    const queue=[[x,z]];
    area[z][x]=next;
    for(const [ax,az] of queue)for(const [bx,bz] of [[ax-1,az],[ax+1,az],[ax,az-1],[ax,az+1]]){
      if(bx<0||bz<0||bx>=cols||bz>=rows||marks[bz][bx]==='#'||area[bz][bx]>=0)continue;
      if(Math.floor(bx/BLOCK)!==Math.floor(x/BLOCK)||Math.floor(bz/BLOCK)!==Math.floor(z/BLOCK))continue;
      // Doors are kept on the near side of their squares: west of a turned one, north of a flat one.
      const [low,high]=bx<ax||bz<az ? [[bx,bz],[ax,az]] : [[ax,az],[bx,bz]];
      if(shut.has(low+'|'+high))continue;
      area[bz][bx]=next;queue.push([bx,bz]);
    }
    next++;
  }
  return area;
}

export function dungeonFloor(dungeon){
  const {cols,rows}=dungeon,marks=dungeon.grid.map(line=>[...line]);
  const solid=new Map(PROPS.map(([kind,,mark])=>[kind,mark]));
  for(const {kind,x,z,mark} of dungeon.props)if(marks[z]?.[x]==='.')marks[z][x]=mark??solid.get(kind)??'c';
  const area=revealAreas(dungeon,marks);
  const start=startSquare(dungeon);
  return {
    version:1,id:'custom-'+dungeon.id,seed:[...dungeon.id].reduce((sum,char)=>(sum*31+char.charCodeAt(0))%2147483000,7),
    theme:dungeon.style,...(dungeon.style==='tavern'&&{style:'tavern'}),title:dungeon.name,cols,rows,
    grid:marks.map(line=>line.join('')),area,
    rooms:[{index:0,type:'entrance',name:dungeon.name,x:0,z:0,w:cols,d:rows,text:''}],
    halls:[],chests:[],foes:[],fights:[],litter:[],
    doors:dungeon.doors.map(({x,z,turned},i)=>({id:'door-'+(i+1),room:0,cell:{x,z},
      cells:doorSquares({x,z,turned}).map(([a,b])=>({x:a,z:b})),side:turned?'east':'south',
      x1:x,y1:z,x2:turned?x:x+2,y2:turned?z+2:z})),
    props:dungeon.props.map(({kind,x,z})=>({kind,x,z})),
    sconces:dungeon.torches.map(torch=>({...torch})),
    start:start?[start]:[],
  };
}

export const dungeonMap=dungeon=>floorMap(dungeonFloor(dungeon),
  {module:CUSTOM,key:'custom-'+dungeon.id,id:dungeon.id,title:dungeon.name,caption:dungeon.name});

registerCustomMaps(()=>savedDungeons().filter(startSquare).map(dungeonMap));
