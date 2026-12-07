import {detectMap,toGray} from './map-detect.mjs';
import {cleanPoint,segmentBoundsIndex,visitSegmentBounds} from './wall-geometry.mjs';
import {grayInteriorReview,straightenSmallWallKinks} from './wdmm-wall-cleanup.mjs';

const stepX = [1,0,-1,0];
const stepY = [0,1,0,-1];

function neutralBackdrop(data) {
  let light = 0, gray = 0;
  for (let i=0;i<data.length;i+=64) {
    if (data[i+3]<128) continue;
    const dark = Math.min(data[i],data[i+1],data[i+2]);
    const bright = Math.max(data[i],data[i+1],data[i+2]);
    if (dark>=208) light++;
    else if (dark>=60 && bright-dark<=8) gray++;
  }
  return gray>=light ? 'gray' : 'printed';
}

function cleanIslands(mask,width,height,foreground,minimum) {
  const seen = new Uint8Array(mask.length);
  const queue = new Int32Array(mask.length);
  for (let start=0;start<mask.length;start++) {
    if (mask[start]!==foreground || seen[start]) continue;
    seen[start]=1;
    queue[0]=start;
    let size=1, touchesEdge=false;
    for (let head=0;head<size;head++) {
      const cell=queue[head], x=cell%width;
      for (let direction=0;direction<4;direction++) {
        const next=cell+stepX[direction]+stepY[direction]*width;
        if (next<0 || next>=mask.length || x+stepX[direction]<0 || x+stepX[direction]>=width) {
          touchesEdge=true;
        } else if (!seen[next] && mask[next]===foreground) {
          seen[next]=1;
          queue[size++]=next;
        }
      }
    }
    if (size<minimum && !touchesEdge) {
      for (let i=0;i<size;i++) mask[queue[i]]=1-foreground;
    }
  }
}

function grayMask(data,width,height,detail,tolerance) {
  const shades=new Uint32Array(256);
  let sampled=0;
  for (let i=0;i<width*height;i++) {
    if (i>=width && i<width*(height-1) && i%width!==0 && i%width!==width-1) continue;
    const p=i*4, low=Math.min(data[p],data[p+1],data[p+2]), high=Math.max(data[p],data[p+1],data[p+2]);
    if (data[p+3]>=128 && high-low<=tolerance) {shades[low]++;sampled++;}
  }
  let grayFloor=72, cumulative=0;
  for (let shade=0;shade<grayFloor && sampled;shade++) {
    cumulative+=shades[shade];
    if (cumulative>=sampled*.25) {grayFloor=Math.max(0,shade-12);break;}
  }
  const mask = new Uint8Array(width*height);
  for (let i=0;i<mask.length;i++) {
    const p=i*4, low=Math.min(data[p],data[p+1],data[p+2]), high=Math.max(data[p],data[p+1],data[p+2]);
    // The backdrop is neutral and smoothly shaded. Gray stone still has texture.
    if (data[p+3]<128) continue;
    const x=i%width;
    const left = x>0 ? Math.abs(data[p]-data[p-4]) : Infinity;
    const right = x+1<width ? Math.abs(data[p]-data[p+4]) : Infinity;
    const up = i>=width ? Math.abs(data[p]-data[p-4*width]) : Infinity;
    const down = i+width<mask.length ? Math.abs(data[p]-data[p+4*width]) : Infinity;
    const smooth = Math.min(left,right)<=tolerance && Math.min(up,down)<=tolerance;
    mask[i] = low>=grayFloor && high-low<=tolerance && (smooth || low>=192) ? 0 : 1;
  }
  cleanIslands(mask,width,height,0,65*detail*detail);
  cleanIslands(mask,width,height,1,100*detail*detail);
  return mask;
}

function cornerIndices(path,tolerance) {
  const keep = new Uint8Array(path.length);
  keep[0]=keep[path.length-1]=1;
  const stack=[[0,path.length-1]];
  while (stack.length) {
    const [start,end]=stack.pop(), [ax,ay]=path[start], [bx,by]=path[end];
    const dx=bx-ax, dy=by-ay, length=dx*dx+dy*dy;
    let furthest=-1, limit=tolerance*tolerance;
    for (let i=start+1;i<end;i++) {
      const [x,y]=path[i], t=length ? Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/length)) : 0;
      const distance=(x-ax-t*dx)**2+(y-ay-t*dy)**2;
      if (distance>limit) {limit=distance;furthest=i;}
    }
    if (furthest>=0) {keep[furthest]=1;stack.push([start,furthest],[furthest,end]);}
  }
  return Array.from(keep.keys()).filter(i=>keep[i]);
}

function median(values) {
  values.sort((a,b)=>a-b);
  return (values[values.length>>1]+values[(values.length-1)>>1])/2;
}

function fitEdge(from,to,samples,band) {
  const dx=to[0]-from[0], dy=to[1]-from[1], length=Math.hypot(dx,dy);
  if (length<band*2.5) return {from,to};
  const ux=dx/length, uy=dy/length;
  const runs=[[],[],[]];
  const margin=Math.min(band*1.5,length*.17);
  for (const [x,y] of samples) {
    const px=x-from[0], py=y-from[1], along=px*ux+py*uy;
    if (along<margin || along>length-margin) continue;
    const bin=Math.min(2,Math.floor(3*(along-margin)/(length-2*margin)));
    runs[bin].push([along,-px*uy+py*ux]);
  }
  if (runs.some(run=>!run.length)) return {from,to};
  // Median samples from along the wall keep corner pixels and a few jagged steps out of the fit.
  const fitted=runs.map(run=>[median(run.map(([x])=>x)),median(run.map(([,y])=>y))]);
  const [a,,b]=fitted, slope=(b[1]-a[1])/(b[0]-a[0]);
  const offset=median(fitted.map(([x,y])=>y-slope*x));
  if (!Number.isFinite(slope) || Math.abs(slope)>.35 ||
      Math.abs(offset)>band*2.5 || Math.abs(offset+slope*length)>band*2.5) return {from,to};
  const start=[from[0]-uy*offset,from[1]+ux*offset];
  const finish=offset+slope*length;
  const end=[to[0]-uy*finish,to[1]+ux*finish];
  // Slopes smaller than a raster pixel are indistinguishable from sampling noise.
  const across=Math.abs(end[0]-start[0])>=Math.abs(end[1]-start[1]) ? 1 : 0;
  if (Math.abs(end[across]-start[across])<.8) start[across]=end[across]=(start[across]+end[across])/2;
  return {from:start,to:end};
}

function joinStraightEdges(first,second,band) {
  const {from,to}=first, end=second.to;
  const dx=end[0]-from[0], dy=end[1]-from[1], length=Math.hypot(dx,dy);
  if (length<band || (to[0]-from[0])*(end[0]-second.from[0])+(to[1]-from[1])*(end[1]-second.from[1])<=0) return null;
  const offLine=point=>Math.abs(dx*(point[1]-from[1])-dy*(point[0]-from[0]))/length;
  if (offLine(to)>band || offLine(second.from)>band) return null;
  return {from,to:end};
}

function insetEdge({from,to},inset) {
  const dx=to[0]-from[0], dy=to[1]-from[1], length=Math.hypot(dx,dy);
  // Contours are directed with textured artwork on the right.
  const x=-dy*inset/length, y=dx*inset/length;
  return {from:[from[0]+x,from[1]+y],to:[to[0]+x,to[1]+y],dx:dx/length,dy:dy/length};
}

function joinCorner(previous,next,inset,band) {
  const a=previous.to, b=next.from;
  const midpoint=[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const cross=previous.dx*next.dy-previous.dy*next.dx;
  if (Math.abs(cross)>=.12) {
    const along=((b[0]-a[0])*next.dy-(b[1]-a[1])*next.dx)/cross;
    const point=[a[0]+along*previous.dx,a[1]+along*previous.dy];
    // Clamp extreme miters on sharp corners and small irregular details.
    if (Math.hypot(point[0]-midpoint[0],point[1]-midpoint[1])<=inset*3+band) return [point];
  }
  return Math.hypot(a[0]-b[0],a[1]-b[1])<=band*.5 ? [midpoint] : [a,b];
}

function placeBoundary(path,corners,band,inset) {
  const edges=[];
  for (let i=1;i<corners.length;i++) {
    const start=corners[i-1],end=corners[i];
    const fitted=fitEdge(path[start],path[end],path.slice(start,end+1),band);
    const merged=edges.length && joinStraightEdges(edges.at(-1),fitted,band);
    if (merged) edges[edges.length-1]=merged;
    else edges.push(fitted);
  }
  const closed=path[0][0]===path.at(-1)[0] && path[0][1]===path.at(-1)[1];
  if (closed && edges.length>2) {
    const merged=joinStraightEdges(edges.at(-1),edges[0],band);
    if (merged) {edges.pop();edges[0]=merged;}
  }
  const shifted=edges.filter(({from,to})=>from[0]!==to[0] || from[1]!==to[1]).map(edge=>insetEdge(edge,inset));
  if (!shifted.length) return [];
  const ending=closed ? joinCorner(shifted.at(-1),shifted[0],inset,band) : [shifted.at(-1).to];
  const start=closed ? ending.at(-1) : shifted[0].from;
  return [start,...shifted.slice(1).flatMap((edge,i)=>joinCorner(shifted[i],edge,inset,band)),...ending];
}

function boundaries(mask,width,height) {
  const stride=width+1, edges=new Uint8Array(stride*(height+1)), incoming=new Uint8Array(edges.length);
  const shift=[1,stride,-1,-stride];
  const add=(vertex,direction)=>{
    edges[vertex]|=1<<direction;
    incoming[vertex+shift[direction]]++;
  };
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const i=y*width+x, v=y*stride+x;
    if (!mask[i]) continue;
    // Leave the outside image border open for passages that run off the map.
    if (y>0 && !mask[i-width]) add(v,0);
    if (x+1<width && !mask[i+1]) add(v+1,1);
    if (y+1<height && !mask[i+width]) add(v+stride+1,2);
    if (x>0 && !mask[i-1]) add(v+stride,3);
  }
  function* paths(openOnly) {
    for (let start=0;start<edges.length;start++) {
      if (openOnly && incoming[start]) continue;
      while (edges[start]) {
        const path=[];
        let v=start, direction=Math.log2(edges[start]&-edges[start]);
        do {
          path.push([v%stride,Math.floor(v/stride)]);
          edges[v]&=~(1<<direction);
          v+=shift[direction];
          direction=[(direction+1)%4,direction,(direction+3)%4,(direction+2)%4]
            .find(next=>edges[v] & (1<<next));
        } while (v!==start && direction!==undefined);
        path.push([v%stride,Math.floor(v/stride)]);
        yield path;
      }
    }
  }
  return (function*(){yield* paths(true);yield* paths(false);})();
}

function fitInkLine(gray,width,height,from,to,radius) {
  const dx=to[0]-from[0],dy=to[1]-from[1],length=Math.hypot(dx,dy);
  const nx=-dy/length,ny=dx/length;
  const sampleCount=Math.max(3,Math.min(180,Math.ceil(length/2)));
  const sample=(x,y)=>x>=0 && y>=0 && x<width && y<height ? Math.max(0,185-gray[Math.floor(y)*width+Math.floor(x)]) : 0;
  const centers=Array.from({length:sampleCount},(_,i)=>{
    const t=.12+.76*(i+.5)/sampleCount;
    return [from[0]+dx*t,from[1]+dy*t];
  });
  let strength=0, position=0;
  for (let shift=-radius;shift<=radius;shift+=.5) {
    const score=centers.reduce((sum,[x,y])=>sum+sample(x+nx*shift,y+ny*shift),0)*(1-.15*Math.abs(shift)/radius);
    if (score>strength) {strength=score;position=shift;}
  }
  if (strength<sampleCount*20) return null;
  const samples=centers.flatMap(([x,y])=>{
    let best=0, offset=0;
    for (let shift=-2;shift<=2;shift+=.5) {
      const ink=sample(x+nx*(position+shift),y+ny*(position+shift))*(1-.12*Math.abs(shift));
      if (ink>best) {best=ink;offset=shift;}
    }
    return best>20 ? [[x+nx*(position+offset),y+ny*(position+offset)]] : [];
  });
  const shifted=point=>[point[0]+nx*position,point[1]+ny*position];
  return fitEdge(shifted(from),shifted(to),samples,Math.max(1.25,radius*.3));
}

function artworkInkWalls(gray,width,height,segments,geometry) {
  const radius=Math.max(2,Math.round(Math.min(geometry.cellWidth,geometry.cellHeight)*.43));
  const point=(x,y)=>[geometry.offsetX+x*geometry.cellWidth,geometry.offsetY+y*geometry.cellHeight];
  const vertical=new Map(),horizontal=new Map(), runs=[];
  for (const [x1,y1,x2,y2] of segments) {
    const line=fitInkLine(gray,width,height,point(x1,y1),point(x2,y2),radius);
    if (!line) continue;
    const isVertical=x1===x2;
    const index=isVertical ? vertical : horizontal, key=isVertical ? x1 : y1;
    const range=isVertical ? [y1,y2] : [x1,x2];
    const run={line,ends:[[x1,y1],[x2,y2]],isVertical,low:Math.min(...range),high:Math.max(...range)};
    if (!index.has(key)) index.set(key,[]);
    index.get(key).push(run);
    runs.push(run);
  }
  return runs.map(({line,ends,isVertical})=>ends.map(([x,y],i)=>{
    const intersecting=isVertical ? horizontal.get(y) : vertical.get(x), along=isVertical ? x : y;
    const end=i ? line.to : line.from;
    const a=line.from, b=line.to;
    let nearest=end, best=radius*1.5;
    for (const other of intersecting ?? []) {
      if (along<other.low || along>other.high) continue;
      const p=other.line.from,q=other.line.to;
      const dx=b[0]-a[0],dy=b[1]-a[1],sx=q[0]-p[0],sy=q[1]-p[1],cross=dx*sy-dy*sx;
      if (Math.abs(cross)<.001) continue;
      const k=((p[0]-a[0])*sy-(p[1]-a[1])*sx)/cross;
      const corner=[a[0]+k*dx,a[1]+k*dy], distance=Math.hypot(corner[0]-end[0],corner[1]-end[1]);
      if (distance<best) {nearest=corner;best=distance;}
    }
    return nearest;
  }));
}

const round = value => Math.round(value*10000)/10000;

export const DEFAULT_TRACE_INSET_FT = .75;

export function traceWdmmWalls({data,width,height,bounds,map,paperGrid,style='auto',tolerance=12,insetFt=DEFAULT_TRACE_INSET_FT,includeCleanup=false}) {
  const resolved=style==='auto' ? neutralBackdrop(data) : style;
  const cellW=map.cellWidth ?? map.size, cellH=map.cellHeight ?? map.size;
  const toGrid=([x,y])=>[
    (bounds.x+x*bounds.width/width-map.offsetX)/cellW,
    (bounds.y+y*bounds.height/height-map.offsetY)/cellH,
  ];
  const walls=[];
  let cleanup;
  function addWall([ax,ay],[bx,by],output=walls) {
    const x1=round(ax), y1=round(ay), x2=round(bx), y2=round(by);
    if (x1!==x2 || y1!==y2) output.push({x1,y1,x2,y2});
  }
  if (resolved==='printed') {
    // The official maps have pale rooms and a pale margin. Identify floor by its printed grid.
    const stepW=(paperGrid?.width ?? cellW)*2, stepH=(paperGrid?.height ?? cellH)*2;
    const scaleX=width/bounds.width, scaleY=height/bounds.height;
    const origin=paperGrid ?? map.printedGrid ?? {x:map.offsetX,y:map.offsetY};
    const originX=(origin.x-bounds.x)%stepW, originY=(origin.y-bounds.y)%stepH;
    const offsetX=originX>0 ? originX-stepW : originX, offsetY=originY>0 ? originY-stepH : originY;
    const geom={cols:Math.ceil((bounds.width-offsetX)/stepW),rows:Math.ceil((bounds.height-offsetY)/stepH),
      cellWidth:stepW*scaleX,cellHeight:stepH*scaleY,offsetX:offsetX*scaleX,offsetY:offsetY*scaleY};
    const regions=map.regions.map(region=>({points:region.points.map(([x,y])=>[(x-bounds.x)*scaleX,(y-bounds.y)*scaleY])}));
    const gray=toGray(data,4);
    const result=detectMap({gray,width,height,scale:1,geometry:geom,regions,
      options:{limitToRooms:false,minFloorCells:5}});
    // Use the printed floor pattern as a search hint. Only ink on the artwork places a wall.
    for (const [from,to] of artworkInkWalls(gray,width,height,result.walls,geom)) {
      addWall(toGrid(from),toGrid(to));
    }
  } else {
    const detail=Math.max(1,Math.max(width,height)/1100);
    const mask=grayMask(data,width,height,detail,tolerance);
    const pixelsPerCell=Math.sqrt(width*height*cellW*cellH/(bounds.width*bounds.height));
    const inset=Math.max(0,Math.min(2,Number.isFinite(insetFt) ? insetFt : DEFAULT_TRACE_INSET_FT))*pixelsPerCell/5;
    if (includeCleanup) cleanup={walls:[],removed:0,straightened:0,candidates:[]};
    const review=cleanup && grayInteriorReview(mask,data,width,height,pixelsPerCell,(x,y)=>{
      const [gx,gy]=toGrid([x,y]);
      return Boolean(map.floorRows?.[Math.floor(gy)]?.some(([from,to])=>Math.floor(gx)>=from && Math.floor(gx)<=to));
    });
    let group=0;
    for (const path of boundaries(mask,width,height)) {
      group++;
      const corners=cornerIndices(path,2.2*detail);
      const vertices=placeBoundary(path,corners,1.35*detail,inset);
      for (let i=1;i<vertices.length;i++) addWall(toGrid(vertices[i-1]),toGrid(vertices[i]));
      if (!cleanup || vertices.length<2) continue;
      const closed=path[0][0]===path.at(-1)[0] && path[0][1]===path.at(-1)[1];
      const candidate=closed ? review(corners.map(i=>path[i])) : null;
      if (candidate?.remove) {cleanup.removed++;continue;}
      const {points,straightened}=straightenSmallWallKinks(vertices,pixelsPerCell,closed);
      const start=cleanup.walls.length;
      for (let i=1;i<points.length;i++) addWall(toGrid(points[i-1]),toGrid(points[i]),cleanup.walls);
      cleanup.straightened+=straightened;
      if (candidate && cleanup.walls.length>start) {
        const {left,top,right,bottom}=candidate.bounds;
        cleanup.candidates.push({id:`gray-${group}`,start,end:cleanup.walls.length,priority:candidate.priority,
          box:[...toGrid([left,top]),...toGrid([right,bottom])]});
      }
    }
  }
  if (cleanup) {
    cleanup.candidates.sort((a,b)=>b.priority-a.priority);
    cleanup.unlisted=Math.max(0,cleanup.candidates.length-18);
    cleanup.candidates=cleanup.candidates.slice(0,18);
  }
  return {style:resolved,walls,cleanup};
}

function doorInterval(wall,door,padding) {
  let start=0,end=1;
  for (const axis of ['x','y']) {
    const origin=wall[axis+'1'], delta=wall[axis+'2']-origin;
    const low=Math.min(door[axis+'1'],door[axis+'2'])-padding;
    const high=Math.max(door[axis+'1'],door[axis+'2'])+padding;
    if (!delta) {if (origin<low || origin>high) return;continue;}
    const a=(low-origin)/delta, b=(high-origin)/delta;
    start=Math.max(start,Math.min(a,b));
    end=Math.min(end,Math.max(a,b));
  }
  if (start<end) return [start,end];
}

export function additionalTracedWalls(traced,walls,doors) {
  const wallsIndex=segmentBoundsIndex(walls), doorsIndex=segmentBoundsIndex(doors);
  return traced.flatMap(wall=>{
    const {x1,y1,x2,y2}=wall, dx=x2-x1, dy=y2-y1, length=Math.hypot(dx,dy);
    const cuts=[];
    const nearby=(index,padding,callback)=>visitSegmentBounds(index,
      Math.min(x1,x2)-padding,Math.min(y1,y2)-padding,Math.max(x1,x2)+padding,Math.max(y1,y2)+padding,callback);
    nearby(wallsIndex,.2,other=>{
      if (Math.max(Math.abs(dx*(other.y1-y1)-dy*(other.x1-x1)),Math.abs(dx*(other.y2-y1)-dy*(other.x2-x1)))>length*.2) return;
      const a=((other.x1-x1)*dx+(other.y1-y1)*dy)/length**2;
      const b=((other.x2-x1)*dx+(other.y2-y1)*dy)/length**2;
      const start=Math.max(0,Math.min(a,b)), end=Math.min(1,Math.max(a,b));
      if (start<end) cuts.push([start,end]);
    });
    nearby(doorsIndex,.5,door=>{const cut=doorInterval(wall,door,.5);if(cut)cuts.push(cut);});
    if (!cuts.length) return [wall];
    cuts.sort((a,b)=>a[0]-b[0]);
    const available=[];
    const point=t=>cleanPoint({x:x1+t*dx,y:y1+t*dy});
    function add(from,to) {
      if ((to-from)*length<.12) return;
      const a=point(from), b=point(to);
      available.push({x1:a.x,y1:a.y,x2:b.x,y2:b.y});
    }
    let start=0;
    for (const [lo,hi] of cuts) {add(start,lo);start=Math.max(start,hi);}
    add(start,1);
    return available;
  });
}
