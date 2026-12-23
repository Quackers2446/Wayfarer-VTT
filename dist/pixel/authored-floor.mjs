// An authored map supplies the walkable cells. Its exact walls and doors are read live by the board.
import {regionAt} from '../encounters.mjs';
import {artworkDestination,cellCenter} from '../map-grid.mjs';
import {levelOneTints} from '../adventure-library/wdmm/level-1-lights.mjs';

const CHUNK=16;
const floors=new WeakMap();

export function authoredFloor(map){
  const {floorRows,cols,rows}=map;
  const previous=floors.get(floorRows);
  if(previous?.cols===cols&&previous.rows===rows)return previous;

  const grid=Array.from({length:rows},()=>Array(cols).fill('#'));
  const area=Array.from({length:rows},()=>Array(cols).fill(-1));
  const chunks=new Map();
  for(const [row,spans] of Object.entries(floorRows)){
    const z=Number(row);
    if(z<0||z>=rows)continue;
    for(const [first,last] of spans)for(let x=Math.max(0,first);x<=Math.min(last,cols-1);x++){
      const key=Math.floor(x/CHUNK)+':'+Math.floor(z/CHUNK);
      if(!chunks.has(key))chunks.set(key,chunks.size);
      grid[z][x]='.';
      area[z][x]=chunks.get(key);
    }
  }
  const tint=grid.map((row,z)=>row.map((cell,x)=>cell==='.'&&map.regions?.length
    ? levelOneTints[regionAt(map,...cellCenter(map,{x,y:z}))?.id]??null : null));

  const floor={authored:true,seed:77,cols,rows,grid:grid.map(row=>row.join('')),area,tint,
    start:[],rooms:[],doors:[],props:[],chests:[],sconces:[],litter:[]};
  floors.set(floorRows,floor);
  return floor;
}

// The pixel renderer can show one floor at a time. Keep its plan stable across HUD redraws.
let painting=null;
export function forgetPaintedFloor(){painting=null;}
/**
 * A map that is one painting, raised by a plan: every square is floor, and the walls come from the map's own.
 * `map.artworkFit` is how the room has nudged the picture under its grid. `map.picture` is the painting
 * already loaded, for a map whose `asset` is not an address.
 */
export function paintedFloor(map,plan){
  const {cols,rows}=map,width=map.cellWidth??map.size,height=map.cellHeight??map.size;
  const fit=artworkDestination(map,map.artworkFit);
  const bounds=[(fit.x-(map.offsetX??0))/width,(fit.y-(map.offsetY??0))/height,
    (fit.x+fit.width-(map.offsetX??0))/width,(fit.y+fit.height-(map.offsetY??0))/height];
  const stamp=[map.key,cols,rows,...bounds].join();
  const asset=map.picture??map.asset;
  if(painting?.stamp===stamp&&painting.floor.painted.asset===asset&&painting.floor.painted.plan===plan)return painting.floor;
  const floor={authored:true,painted:{plan,asset,bounds},seed:77,cols,rows,grid:Array(rows).fill('.'.repeat(cols)),
    area:Array.from({length:rows},()=>Array(cols).fill(0)),
    start:[],rooms:[],doors:[],props:[],chests:[],sconces:[],litter:[]};
  painting={stamp,floor};
  return floor;
}

/** Project between source map pixels and the authored board's cell units. */
export function pixelMapSpace(map){
  const width=map.cellWidth??map.size,height=map.cellHeight??map.size;
  const left=map.offsetX??0,top=map.offsetY??0;
  return {width,height,left,top,x:cell=>left+cell*width,y:cell=>top+cell*height,
    column:x=>(x-left)/width,row:y=>(y-top)/height};
}

/** Dots to a square when the floor is fitted to the walls: an eighth is about a wall's own thickness. */
const FINE=8;
/**
 * Fit a drawn floor to its walls. The floor is listed in whole squares but walls run at any angle, so
 * each room is flooded from the middle of its squares and stops where a wall does: nothing pokes out
 * the far side, and the wedge left between the last whole square and a slanted wall is filled in.
 * `open(x,z)` says which squares are floor; `walls` are `{x1,y1,x2,y2}` in squares.
 * Returns a Map from square index (z*cols+x) to the `[x,z,width,depth]` pieces that square reveals.
 */
export function fitFloor(open,cols,rows,walls){
  const wide=cols*FINE,size=wide*rows*FINE,high=rows*FINE;
  const east=new Uint8Array(size),south=new Uint8Array(size),near=new Uint8Array(size),floor=new Uint8Array(size);
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(open(x,z))
    for(let j=0;j<FINE;j++)floor.fill(1,(z*FINE+j)*wide+x*FINE,(z*FINE+j)*wide+(x+1)*FINE);
  for(const wall of walls){
    let x1=wall.x1*FINE,y1=wall.y1*FINE,x2=wall.x2*FINE,y2=wall.y2*FINE;
    const length=Math.hypot(x2-x1,y2-y1);
    if(!length)continue;
    // Traced ends rarely meet to the dot, so each is drawn out a little to close the joint.
    const ex=(x2-x1)/length*.6,ey=(y2-y1)/length*.6;x1-=ex;y1-=ey;x2+=ex;y2+=ey;
    // Block every step from one dot to the next that this wall crosses.
    for(let j=Math.max(0,Math.ceil(Math.min(y1,y2)-.5));j<=Math.min(high-1,Math.floor(Math.max(y1,y2)-.5));j++){
      if(y1===y2)break;
      const i=Math.floor(x1+(j+.5-y1)*(x2-x1)/(y2-y1)-.5);
      if(i>=0&&i<wide)east[j*wide+i]=1;
    }
    for(let i=Math.max(0,Math.ceil(Math.min(x1,x2)-.5));i<=Math.min(wide-1,Math.floor(Math.max(x1,x2)-.5));i++){
      if(x1===x2)break;
      const j=Math.floor(y1+(i+.5-x1)*(y2-y1)/(x2-x1)-.5);
      if(j>=0&&j<high)south[j*wide+i]=1;
    }
    const dx=x2-x1,dy=y2-y1,square=dx*dx+dy*dy,reach=FINE*1.25;
    for(let j=Math.max(0,Math.floor(Math.min(y1,y2)-reach));j<=Math.min(high-1,Math.ceil(Math.max(y1,y2)+reach));j++)
      for(let i=Math.max(0,Math.floor(Math.min(x1,x2)-reach));i<=Math.min(wide-1,Math.ceil(Math.max(x1,x2)+reach));i++){
        const t=Math.max(0,Math.min(1,((i+.5-x1)*dx+(j+.5-y1)*dy)/square));
        const ax=i+.5-x1-dx*t,ay=j+.5-y1-dy*t;
        if(ax*ax+ay*ay<=reach*reach)near[j*wide+i]=1;
      }
  }
  /** The dots one step from `at` that no wall is in the way of. */
  const beside=(at,found)=>{
    const i=at%wide;let n=0;
    if(i<wide-1&&!east[at])found[n++]=at+1;
    if(i>0&&!east[at-1])found[n++]=at-1;
    if(at+wide<size&&!south[at])found[n++]=at+wide;
    if(at>=wide&&!south[at-wide])found[n++]=at-wide;
    return n;
  };
  const row=wide*FINE,squareOf=at=>(at/row|0)*cols+((at%wide)/FINE|0);
  const middle=(FINE>>1)*wide+(FINE>>1);
  // A patch of floor is a room if it is somewhere nearly a square across; anything thinner is a sliver past a wall.
  const owner=new Int32Array(size).fill(-1),patch=new Int32Array(size),queue=new Int32Array(size),next=[0,0,0,0],seeds=[];
  const across=[];
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++)if(i*i+j*j<=11)across.push(j*wide+i);
  const roomy=(at,found)=>{
    const i=at%wide,j=(at-i)/wide;
    if(i<3||i>=wide-3||j<3||j>=high-3)return false;
    for(const step of across)if(patch[at+step]!==found)return false;
    return true;
  };
  for(let start=0,found=0;start<size;start++){
    if(!floor[start]||patch[start])continue;
    let head=0,tail=0;queue[tail++]=start;patch[start]=++found;
    const middles=[];
    while(head<tail){
      const at=queue[head++],square=squareOf(at);
      if(at===Math.floor(square/cols)*FINE*wide+(square%cols)*FINE+middle)middles.push(at);
      for(let n=beside(at,next);n--;)if(floor[next[n]]&&!patch[next[n]]){patch[next[n]]=found;queue[tail++]=next[n];}
    }
    if(!middles.length)continue;
    for(let n=0;n<tail;n++){
      if(roomy(queue[n],found)){
        for(const at of middles)seeds.push(at);
        break;
      }
    }
  }
  // Each dot belongs to the nearest square middle it can walk to, so seeing one room never shows its neighbour.
  let head=0,tail=0;
  const beyond=new Uint8Array(size);
  for(const at of seeds){owner[at]=squareOf(at);queue[tail++]=at;}
  // First a square takes all of itself its middle can reach, so ties never ravel the edges.
  for(let n=0;n<tail;n++)for(let k=beside(queue[n],next);k--;){
    const to=next[k],square=owner[queue[n]];
    if(owner[to]<0&&floor[to]&&squareOf(to)===square){owner[to]=square;queue[tail++]=to;}
  }
  while(head<tail){
    const at=queue[head++];
    for(let n=beside(at,next);n--;){
      const to=next[n];
      // Off the listed floor, only carry on a short way and only beside a wall that will finish the edge.
      if(owner[to]>=0||!floor[to]&&(!near[to]||beyond[at]>=FINE*1.5))continue;
      owner[to]=owner[at];beyond[to]=floor[to]?0:beyond[at]+1;queue[tail++]=to;
    }
  }
  const pieces=new Map(),running=new Map();
  for(let j=0;j<high;j++)for(let i=0;i<wide;){
    const at=j*wide+i,square=owner[at];
    if(square<0){i++;continue;}
    // A run stops at a square's edge, so grid lines can follow the pieces.
    let end=i+1;
    while(end<wide&&end%FINE&&owner[j*wide+end]===square)end++;
    const key=square+':'+i+':'+end,above=running.get(key);
    if(above&&above.last===j-1&&j%FINE){above.piece[3]+=1/FINE;above.last=j;}
    else{
      const piece=[i/FINE,j/FINE,(end-i)/FINE,1/FINE];
      if(!pieces.has(square))pieces.set(square,[]);
      pieces.get(square).push(piece);running.set(key,{piece,last:j});
    }
    i=end;
  }
  return pieces;
}
