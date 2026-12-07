import {pointInPolygon} from './map-detect.mjs';

function backdropSample(mask,data,width,height) {
  const queue=new Int32Array(mask.length), seen=new Uint8Array(mask.length), buckets=new Map();
  const spacing=Math.max(12,Math.round(Math.max(width,height)/40));
  let count=0;
  const visit=i=>{
    if (mask[i] || seen[i] || data[i*4+3]<128) return;
    seen[i]=1;
    queue[count++]=i;
  };
  for (let x=0;x<width;x++) {visit(x);visit((height-1)*width+x);}
  for (let y=1;y<height-1;y++) {visit(y*width);visit(y*width+width-1);}
  for (let head=0;head<count;head++) {
    const i=queue[head], x=i%width, y=Math.floor(i/width);
    if (x>0) visit(i-1);
    if (x+1<width) visit(i+1);
    if (y>0) visit(i-width);
    if (y+1<height) visit(i+width);
    if (x%4 || y%4) continue;
    const bx=Math.floor(x/spacing),by=Math.floor(y/spacing),key=bx+':'+by;
    const bucket=buckets.get(key) ?? {x:0,y:0,shade:0,count:0};
    bucket.x+=x;bucket.y+=y;bucket.shade+=data[i*4];bucket.count++;
    buckets.set(key,bucket);
  }
  const samples=[...buckets.values()].filter(bucket=>bucket.count>=3).map(({x,y,shade,count})=>({x:x/count,y:y/count,shade:shade/count}));
  return (x,y)=>samples.map(sample=>({...sample,distance:Math.hypot(x-sample.x,y-sample.y)}))
    .filter(sample=>sample.distance<=spacing*6).sort((a,b)=>a.distance-b.distance).slice(0,5);
}

const percentile=(sorted,share)=>sorted[Math.floor((sorted.length-1)*share)];

export function grayInteriorReview(mask,data,width,height,pixelsPerCell,walkable) {
  const nearbyBackdrop=backdropSample(mask,data,width,height);
  return (polygon)=>{
    if (polygon.length<4) return null;
    let twiceArea=0,left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for (let i=1;i<polygon.length;i++) {
      const [x,y]=polygon[i-1], [nextX,nextY]=polygon[i];
      twiceArea+=x*nextY-y*nextX;
      left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
    }
    if (twiceArea>=0 || -twiceArea/2>16*pixelsPerCell**2) return null;
    const stride=Math.max(1,Math.ceil(Math.sqrt((right-left)*(bottom-top)/700)));
    const shades=[], chroma=[];
    let knownFloor=0;
    for (let y=Math.floor(top);y<bottom;y+=stride) for (let x=Math.floor(left);x<right;x+=stride) {
      const i=y*width+x;
      if (mask[i] || data[i*4+3]<128 || !pointInPolygon(x+.5,y+.5,polygon)) continue;
      const [r,g,b]=data.subarray(i*4,i*4+3);
      shades.push((r+g+b)/3);
      chroma.push(Math.max(r,g,b)-Math.min(r,g,b));
      if (walkable(x+.5,y+.5)) knownFloor++;
    }
    if (shades.length<8) return null;
    shades.sort((a,b)=>a-b);chroma.sort((a,b)=>a-b);
    const center=percentile(shades,.5), spread=percentile(shades,.85)-percentile(shades,.15), saturation=percentile(chroma,.5);
    const outside=nearbyBackdrop((left+right)/2,(top+bottom)/2).map(sample=>sample.shade);
    const difference=outside.length>=3 ? Math.max(0,Math.min(...outside)-center,center-Math.max(...outside)) : 0;
    const remove=knownFloor===shades.length || difference>=23 && (spread>=8 || saturation>=5);
    return {remove,priority:difference+spread+saturation*2,bounds:{left,top,right,bottom}};
  };
}

const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const vector=(a,b)=>[b[0]-a[0],b[1]-a[1]];
const length=point=>Math.hypot(...point);

export function straightenSmallWallKinks(points,pixelsPerCell,closed) {
  const vertices=closed ? points.slice(0,-1) : points;
  const result=vertices.slice(), count=vertices.length, used=new Set();
  const maxMove=.18*pixelsPerCell;
  let straightened=0;
  if (count<4) return {points,straightened};
  for (let i=closed ? 0 : 1;i<(closed ? count : count-2);i++) {
    const indices=[(i+count-1)%count,i,(i+1)%count,(i+2)%count];
    if (indices.some(index=>used.has(index))) continue;
    const [a,b,c,d]=indices.map(index=>vertices[index]);
    const u=vector(a,b), v=vector(c,d), across=vector(b,c);
    const lu=length(u),lv=length(v),span=length(across);
    if (Math.min(lu,lv,span)<pixelsPerCell*.8) continue;
    const alignment=dot(u,v)/(lu*lv);
    if (Math.abs(alignment)<.999) continue;
    const along=[u[0]/lu,u[1]/lu];
    const drift=dot(across,along);
    if (Math.abs(drift)<.12 || Math.abs(drift)>span*.105) continue;
    const shiftA=drift/2, shiftB=-drift/2;
    const stepB=shiftB/alignment;
    if (Math.max(Math.abs(shiftA),Math.abs(stepB))>maxMove) continue;
    result[indices[1]]=[b[0]+along[0]*shiftA,b[1]+along[1]*shiftA];
    result[indices[2]]=[c[0]+v[0]/lv*stepB,c[1]+v[1]/lv*stepB];
    indices.forEach(index=>used.add(index));
    straightened++;
  }
  if (closed) result.push(result[0]);
  return {points:result,straightened};
}

export function reviewedWallRemovals(input,review) {
  if (!review || input?.version!==1 || input.reviewId!==review.id || !Array.isArray(input.remove) || input.remove.length>review.candidates.length) {
    throw Error('This review file must match the open wall preview.');
  }
  const allowed=new Set(review.candidates.map(candidate=>candidate.id));
  const removals=new Set(input.remove);
  if (removals.size!==input.remove.length || [...removals].some(id=>!allowed.has(id))) throw Error('The review lists an unknown or duplicate wall candidate.');
  return removals;
}
