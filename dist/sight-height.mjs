// Height in line of sight, for floors built from a floor plan. A look runs straight from one pair of
// eyes to the other; ground that stands above that line is in the way, and so is a bridge the line
// passes through. It works the same in both directions, so nobody can shoot someone who could not be
// seeing them. Torchlight travels the same way.
import {getWallData} from './map-walls.mjs';

export const EYE_FT=5;
const grids=new WeakMap();

function heightGrid(bands){
  let grid=grids.get(bands);
  if(!grid){
    grid={ground:new Map(),decks:new Map()};
    for(const band of bands)if(band.groundFt>0)for(const key of band.cells){
      if(!band.passUnder)grid.ground.set(key,Math.max(grid.ground.get(key)??0,band.groundFt));
      else grid.decks.set(key,Math.max(grid.decks.get(key)??0,band.groundFt));
    }
    grids.set(bands,grid);
  }
  return grid;
}
const gridFor=(battle,board)=>{
  if(!board?.pixel)return null;
  const bands=getWallData(board,battle)?.floorBands;
  if(!bands?.length)return null;
  const grid=heightGrid(bands);
  return grid.ground.size||grid.decks.size ? grid : null;
};

/** Whether this floor has any height to speak of. */
export const hasHeights=(battle,board)=>Boolean(gridFor(battle,board));

/** Feet above the floor something stands: on a bridge when it is on one, else on the ground, plus any flying. */
export function footFt(battle,board,thing){
  const flying=thing.dead?0:Number(thing.altitudeFt)||0,grid=gridFor(battle,board);
  if(!grid)return flying;
  const key=thing.x+':'+thing.y;
  return (thing.onDeck && grid.decks.get(key) || grid.ground.get(key) || 0)+flying;
}

/** Whether anything raised stands between two squares, looked at from `low` feet to `high` feet. */
export function heightBlocks(battle,board,from,to,low,high){
  const grid=gridFor(battle,board);
  if(!grid)return false;
  const rise=high-low,dx=to.x-from.x,dy=to.y-from.y,steps=Math.max(Math.abs(dx),Math.abs(dy))*4;
  for(let i=1;i<steps;i++){
    const t=i/steps,x=Math.floor(from.x+.5+dx*t),y=Math.floor(from.y+.5+dy*t);
    if(x===from.x&&y===from.y||x===to.x&&y===to.y)continue;
    if((grid.ground.get(x+':'+y)??0)>low+rise*t+.01)return true;
  }
  // A bridge is thin: it only hides what is on the other side of it, where the line goes through.
  for(const ft of new Set(grid.decks.values())){
    if((low-ft)*(high-ft)>=0)continue;
    const t=(ft-low)/rise,x=from.x+.5+dx*t,y=from.y+.5+dy*t;
    // Right on the edge between two squares, both must be planks, so it reads the same from either end.
    const near=value=>[...new Set([Math.floor(value-1e-6),Math.floor(value+1e-6)])];
    if(near(x).every(cx=>near(y).every(cy=>grid.decks.get(cx+':'+cy)===ft)))return true;
  }
  return false;
}

export const groundBlocksSight=(battle,board,from,to)=>
  heightBlocks(battle,board,from,to,footFt(battle,board,from)+EYE_FT,footFt(battle,board,to)+EYE_FT);

/** A square as something to look at: the ground of it, and the bridge over it where there is one. */
export function squareLevels(battle,board,x,y){
  return gridFor(battle,board)?.decks.has(x+':'+y) ? [{x,y},{x,y,onDeck:true}] : [{x,y}];
}
