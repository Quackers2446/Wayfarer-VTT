const eps=1e-7;
export const samePoint=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<1e-4;
export const cleanPoint=p=>({x:Math.round(p.x*10000)/10000,y:Math.round(p.y*10000)/10000});
export const segmentEnds=s=>[{x:s.x1,y:s.y1},{x:s.x2,y:s.y2}];
export function segmentIntersection(a,b,c,d) {
  const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,den=rx*sy-ry*sx,qx=c.x-a.x,qy=c.y-a.y;
  if(Math.abs(den)<eps) {
    if(Math.abs(qx*ry-qy*rx)>eps) return null;
    const len=rx*rx+ry*ry;if(len<eps)return null;
    const t0=(qx*rx+qy*ry)/len,t1=t0+(sx*rx+sy*ry)/len,lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(1,Math.max(t0,t1));
    return hi>=lo-eps ? {x:a.x+lo*rx,y:a.y+lo*ry,t:lo,endT:hi} : null;
  }
  const t=(qx*sy-qy*sx)/den,u=(qx*ry-qy*rx)/den;
  return t>=-eps && t<=1+eps && u>=-eps && u<=1+eps ? {x:a.x+t*rx,y:a.y+t*ry,t} : null;
}
export const segmentsBlock=(a,b,c,d)=>{const hit=segmentIntersection(a,b,c,d);return Boolean(hit && (hit.endT??hit.t)>eps && hit.t<1-eps);};

// Keep authored coordinates and intersection rules intact while pruning distant segments.
export function segmentBoundsIndex(segments) {
  if (!segments.length) return null;
  function partition(entries) {
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for (const segment of entries) {
      left=Math.min(left,segment.x1,segment.x2);
      top=Math.min(top,segment.y1,segment.y2);
      right=Math.max(right,segment.x1,segment.x2);
      bottom=Math.max(bottom,segment.y1,segment.y2);
    }
    const bounds={left,top,right,bottom};
    if (entries.length<=8) return {...bounds,entries};
    entries.sort(right-left>=bottom-top
      ? (a,b)=>a.x1+a.x2-b.x1-b.x2 : (a,b)=>a.y1+a.y2-b.y1-b.y2);
    const middle=entries.length>>1;
    return {...bounds,first:partition(entries.slice(0,middle)),second:partition(entries.slice(middle))};
  }
  return partition([...segments]);
}

export function visitSegmentBounds(node,left,top,right,bottom,visit) {
  if (!node || right<node.left || left>node.right || bottom<node.top || top>node.bottom) return false;
  if (node.entries) return node.entries.some(visit);
  return visitSegmentBounds(node.first,left,top,right,bottom,visit) ||
    visitSegmentBounds(node.second,left,top,right,bottom,visit);
}

export function wallVertices(data) {
  const points=[], buckets=new Map();
  for (const segment of [...(data?.walls ?? []),...(data?.doors ?? [])]) for (const point of segmentEnds(segment)) {
    const x=Math.floor(point.x*10000), y=Math.floor(point.y*10000);
    let found=false;
    for (let dy=-1;dy<=1 && !found;dy++) for (let dx=-1;dx<=1 && !found;dx++) {
      found=buckets.get((x+dx)+':'+(y+dy))?.some(vertex=>samePoint(vertex,point));
    }
    if (found) continue;
    const key=x+':'+y;
    if (!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key).push(point);
    points.push(point);
  }
  return points;
}
export function nearestVertex(data,point,scaleX,scaleY,radius=12,exclude) {
  let best=null,dist=radius;
  for(const p of wallVertices(data)) {
    if(exclude && samePoint(p,exclude))continue;
    const distance=Math.hypot((p.x-point.x)*scaleX,(p.y-point.y)*scaleY);
    if(distance<=dist){best=p;dist=distance;}
  }
  return best;
}
export function nearestWall(data,point,scaleX,scaleY,radius=10) {
  let best=null,distance=radius;
  for(const [type,segments] of [['walls',data?.walls ?? []],['doors',data?.doors ?? []]])for(const [index,s] of segments.entries()) {
    const ax=s.x1*scaleX,ay=s.y1*scaleY,dx=(s.x2-s.x1)*scaleX,dy=(s.y2-s.y1)*scaleY;
    const t=Math.max(0,Math.min(1,((point.x*scaleX-ax)*dx+(point.y*scaleY-ay)*dy)/(dx*dx+dy*dy||1)));
    const d=Math.hypot(point.x*scaleX-ax-t*dx,point.y*scaleY-ay-t*dy);
    if(d<=distance){distance=d;best={type,index,segment:s,point:cleanPoint({x:s.x1+t*(s.x2-s.x1),y:s.y1+t*(s.y2-s.y1)})};}
  }
  return best;
}
export function normalizeWalls(data) {
  const seen=new Set();
  data.walls=(data.walls ?? []).filter(s=>{if(samePoint(...segmentEnds(s)))return false;const key=segmentEnds(s).map(p=>p.x+','+p.y).sort().join('/');if(seen.has(key))return false;seen.add(key);return true;});
  data.doors=(data.doors ?? []).filter(s=>!samePoint(...segmentEnds(s)));return data;
}
export function moveVertex(data,from,to) {
  to=cleanPoint(to);
  for(const s of [...(data.walls ?? []),...(data.doors ?? [])]) {
    if(samePoint({x:s.x1,y:s.y1},from)){s.x1=to.x;s.y1=to.y;}
    if(samePoint({x:s.x2,y:s.y2},from)){s.x2=to.x;s.y2=to.y;}
  }
  return normalizeWalls(data);
}
export function splitWall(data,selection) {
  const s=data[selection.type]?.[selection.index],p=selection.point;if(!s || segmentEnds(s).some(end=>samePoint(end,p)))return;
  data[selection.type].splice(selection.index,1,{...s,x2:p.x,y2:p.y},{...s,id:s.id ? crypto.randomUUID() : undefined,x1:p.x,y1:p.y});
}

const vertexKey=p=>`${p.x},${p.y}`;
const segmentRefKey=(type,index)=>`${type}:${index}`;

/** All wall/door segments that share vertices with the seed selection(s). */
export function connectedSegments(data,seeds) {
  const list=[];
  for(const [type,segments] of [['walls',data?.walls ?? []],['doors',data?.doors ?? []]]) {
    for(const [index,segment] of segments.entries()) list.push({type,index,segment});
  }
  if(!list.length || !seeds?.length) return [];
  const byVertex=new Map();
  for(const entry of list) {
    for(const end of segmentEnds(entry.segment)) {
      const key=vertexKey(end);
      const bucket=byVertex.get(key) ?? [];
      bucket.push(entry);
      byVertex.set(key,bucket);
    }
  }
  const selected=new Map();
  const queue=[];
  for(const seed of seeds) {
    const live=list.find((entry)=>entry.type===seed.type && entry.index===seed.index);
    if(!live || selected.has(segmentRefKey(live.type,live.index))) continue;
    selected.set(segmentRefKey(live.type,live.index),live);
    queue.push(live);
  }
  while(queue.length) {
    const current=queue.shift();
    for(const end of segmentEnds(current.segment)) {
      for(const neighbor of byVertex.get(vertexKey(end)) ?? []) {
        const key=segmentRefKey(neighbor.type,neighbor.index);
        if(selected.has(key)) continue;
        selected.set(key,neighbor);
        queue.push(neighbor);
      }
    }
  }
  return [...selected.values()];
}

/** Order connected collinear-ish segments into a polyline of points. */
export function chainPolyline(segments) {
  if (!segments?.length) return [];
  const unused = segments.map((segment, index) => ({ segment, index }));
  const ends = (s) => segmentEnds(s);
  let current = unused.shift();
  const points = ends(current.segment);
  let guard = segments.length + 2;
  while (unused.length && guard--) {
    const head = points[0], tail = points[points.length - 1];
    const atTail = unused.findIndex((entry) => ends(entry.segment).some((p) => samePoint(p, tail)));
    if (atTail >= 0) {
      const [next] = unused.splice(atTail, 1);
      const [a, b] = ends(next.segment);
      points.push(samePoint(a, tail) ? b : a);
      continue;
    }
    const atHead = unused.findIndex((entry) => ends(entry.segment).some((p) => samePoint(p, head)));
    if (atHead >= 0) {
      const [next] = unused.splice(atHead, 1);
      const [a, b] = ends(next.segment);
      points.unshift(samePoint(a, head) ? b : a);
      continue;
    }
    break;
  }
  return points;
}

function pointInRing(point, ring) {
  if (!ring || ring.length < 3) return false;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x, yi = ring[i].y, xj = ring[j].x, yj = ring[j].y;
    const intersect = ((yi > point.y) !== (yj > point.y))
      && (point.x < ((xj - xi) * (point.y - yi)) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function closeRing(points) {
  if (!points?.length) return [];
  const ring = points.map((p) => ({ x: p.x, y: p.y }));
  if (!samePoint(ring[0], ring[ring.length - 1])) ring.push({ ...ring[0] });
  return ring;
}

function ringRadius(points) {
  if (!points?.length) return 0;
  let sx = 0, sy = 0;
  for (const p of points) { sx += p.x; sy += p.y; }
  const cx = sx / points.length, cy = sy / points.length;
  let sum = 0;
  for (const p of points) sum += Math.hypot(p.x - cx, p.y - cy);
  return sum / points.length;
}

/**
 * Cell keys between two (or more) selected drop-edge chains.
 * Uses outer/inner rings when two closed-ish chains exist; otherwise flood-fills
 * from midpoints between the two largest chains, bounded by those segments.
 */
export function cellsBetweenDropChains(map, selectedSegments) {
  const drops = (selectedSegments ?? []).filter((entry) => entry?.segment);
  if (drops.length < 2 || !map?.cols || !map?.rows) return [];
  // Split selection into connected components among the selected drops only.
  const local = { walls: drops.map((entry) => entry.segment), doors: [] };
  const remaining = new Set(drops.map((_, index) => index));
  const chains = [];
  while (remaining.size) {
    const seed = remaining.values().next().value;
    remaining.delete(seed);
    const component = connectedSegments(
      { walls: drops.map((d) => d.segment), doors: [] },
      [{ type: "walls", index: seed }],
    );
    for (const entry of component) remaining.delete(entry.index);
    chains.push(component.map((entry) => entry.segment));
  }
  if (chains.length < 2) {
    // One connected blob of drops — treat as a single ring if closable.
    const ring = closeRing(chainPolyline(drops.map((d) => d.segment)));
    if (ring.length < 4) return [];
    const cells = [];
    for (let y = 0; y < map.rows; y++) for (let x = 0; x < map.cols; x++) {
      if (pointInRing({ x: x + 0.5, y: y + 0.5 }, ring)) cells.push(`${x}:${y}`);
    }
    return cells;
  }
  const polylines = chains.map((segments) => chainPolyline(segments)).filter((pts) => pts.length >= 2);
  polylines.sort((a, b) => ringRadius(b) - ringRadius(a));
  const outer = closeRing(polylines[0]);
  const inner = closeRing(polylines[1]);
  const outerClosed = samePoint(outer[0], outer[outer.length - 1]) && outer.length >= 4;
  const innerClosed = samePoint(inner[0], inner[inner.length - 1]) && inner.length >= 4;
  if (outerClosed && innerClosed) {
    const cells = [];
    for (let y = 0; y < map.rows; y++) for (let x = 0; x < map.cols; x++) {
      const p = { x: x + 0.5, y: y + 0.5 };
      if (pointInRing(p, outer) && !pointInRing(p, inner)) cells.push(`${x}:${y}`);
    }
    return cells;
  }
  // Fallback: flood from midpoints of nearest segment pairs, staying off the drop lines.
  const blockers = new Set();
  for (const segment of drops.map((d) => d.segment)) {
    const steps = Math.max(1, Math.ceil(Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1) * 4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.floor(segment.x1 + (segment.x2 - segment.x1) * t);
      const y = Math.floor(segment.y1 + (segment.y2 - segment.y1) * t);
      blockers.add(`${x}:${y}`);
    }
  }
  const seeds = [];
  for (const a of polylines[0]) for (const b of polylines[1]) {
    seeds.push({ x: Math.floor((a.x + b.x) / 2), y: Math.floor((a.y + b.y) / 2) });
  }
  const seen = new Set();
  const queue = [];
  for (const seed of seeds) {
    const key = `${seed.x}:${seed.y}`;
    if (seed.x < 0 || seed.y < 0 || seed.x >= map.cols || seed.y >= map.rows) continue;
    if (blockers.has(key) || seen.has(key)) continue;
    seen.add(key);
    queue.push(seed);
  }
  while (queue.length) {
    const cell = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cell.x + dx, y = cell.y + dy, key = `${x}:${y}`;
      if (x < 0 || y < 0 || x >= map.cols || y >= map.rows || blockers.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push({ x, y });
    }
  }
  return [...seen].filter((key) => !blockers.has(key));
}
