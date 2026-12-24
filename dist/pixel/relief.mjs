// The shape of raised ground, from a floor plan's platforms: how high each square stands, and which way
// a ramp or a stair climbs. Pure, so the board that draws it and the tests read the same numbers.
// Heights are feet, as the game's floor bands keep them.

/** How tall a foot of height is drawn: a five-foot rise is half a square. */
export const FOOT=.1;
/** Treads to one square of stair. */
export const TREADS=4;

/** Squares of raised ground by 'x:z'. A square with a `way` climbs `riseFt` across itself toward it, `ft` at its middle. */
export function reliefOf(platforms=[]){
  return new Map(platforms.filter(platform=>platform.kind!=='bridge').flatMap(platform=>platform.cells.map(cell=>[cell.x+':'+cell.z,cell])));
}

/** Feet of each bridge square by 'x:z': planks in the air, with the ground (above) still there underneath. */
export function decksOf(platforms=[]){
  return new Map(platforms.filter(platform=>platform.kind==='bridge').flatMap(platform=>platform.cells.map(cell=>[cell.x+':'+cell.z,cell.ft])));
}

/** How far across its square a point is, going the way the square climbs: 0 at the foot, 1 at the head. */
const along=(way,fx,fz)=>way==='e'?fx:way==='w'?1-fx:way==='s'?fz:1-fz;

/** Feet at a point inside one square; `fx` and `fz` run 0 to 1 across it. No square is flat ground. */
export function heightIn(cell,fx,fz){
  if(!cell)return 0;
  return cell.way?cell.ft+((cell.riseFt??5))*(along(cell.way,fx,fz)-.5):cell.ft;
}

/** Feet underfoot at any point of the floor. */
export function surfaceFt(relief,x,z){
  const col=Math.floor(x),row=Math.floor(z);
  return heightIn(relief.get(col+':'+row),x-col,z-row);
}

/**
 * The flat or sloping pieces a square's top is made of, each as a rectangle inside the square with the
 * height in feet at its corners (north-west, north-east, south-east, south-west). A stair is level treads.
 */
export function tops(cell){
  const whole=(x0,z0,x1,z1,height)=>({x0,z0,x1,z1,ft:[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>height(x,z))});
  if(cell?.kind!=='stairs')return [whole(0,0,1,1,(x,z)=>heightIn(cell,x,z))];
  const rise=cell.riseFt??5,foot=cell.ft-rise/2;
  return Array.from({length:TREADS},(_,i)=>{
    // Tread i counts from the foot of the stair.
    const a=i/TREADS,b=(i+1)/TREADS,level=()=>foot+rise*(i+1)/TREADS;
    const [x0,z0,x1,z1]=cell.way==='e'?[a,0,b,1]:cell.way==='w'?[1-b,0,1-a,1]:cell.way==='s'?[0,a,1,b]:[0,1-b,1,1-a];
    return whole(x0,z0,x1,z1,level);
  });
}
