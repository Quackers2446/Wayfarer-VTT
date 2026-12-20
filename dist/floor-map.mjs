// A floor plan (generated, or drawn by hand in the same shape) as a map the game can play on.
// The plan travels with the map, so every player's board draws the same place.
import {floorWalls} from './dungeon-generator.mjs';

export const FLOOR_CELL=64;

export function floorMap(floor,extra){
  const CELL=FLOOR_CELL,{cols,rows}=floor,floorRows={};
  floor.grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
    if(mark==='#')return;
    const spans=floorRows[z]??=[];
    if(spans.at(-1)?.[1]===x-1)spans.at(-1)[1]=x;else spans.push([x,x]);
  }));
  const box=(x,z,w,d)=>[[x*CELL,z*CELL],[(x+w)*CELL,z*CELL],[(x+w)*CELL,(z+d)*CELL],[x*CELL,(z+d)*CELL]];
  return {
    width:cols*CELL,height:rows*CELL,size:CELL,cols,rows,offsetX:0,offsetY:0,cellWidth:CELL,cellHeight:CELL,
    floorRows,wallData:floorWalls(floor),pixel:floor,
    regions:floor.rooms.map(room=>({id:'room-'+room.index,
      entry:{name:room.name,entries:[{type:'insetReadaloud',entries:[room.text]}]},points:box(room.x,room.z,room.w,room.d)})),
    ...extra,
  };
}
