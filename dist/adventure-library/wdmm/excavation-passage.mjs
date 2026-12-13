import {floorBoundary} from './level-1-doors.mjs';
import {levelOneFloorRows} from './level-1-rooms.mjs';

// The narrow passage in Area 25, traced against the registered Tych artwork.
// The north and south ends meet the square-grid halls at their existing edges.
const bounds={left:47,top:146,right:57,bottom:152};
const westBank=[
  [48,146],[48.02,146.65],[48.55,147.35],[48.12,148.18],[47.78,148.78],
  [47.78,149.39],[48.08,149.88],[48.22,150.37],[48.65,150.60],[49.30,150.62],
  [50.04,150.34],[50.86,149.68],[51.36,149.43],[52.05,148.86],[52.50,148.18],
  [53.25,147.79],[54.44,147.77],[55.04,147.88],[55.24,148.38],[55.43,148.98],
  [55.19,149.63],[54.85,150.10],[54.16,150.15],[53.20,150.74],[52.42,151.12],[52,152],
];
const eastBank=[
  [50,146],[50.16,146.60],[49.87,147.37],[49.39,148.10],[49.02,148.73],
  [49.04,149.02],[49.52,148.91],[50.29,148.48],[51.02,147.83],[51.72,147.26],
  [52.43,146.82],[53.18,146.63],[54.12,146.66],[55.04,146.72],[55.68,146.85],
  [56.18,147.40],[56.48,148.20],[56.60,148.88],[56.58,149.58],[56.36,150.06],
  [56.04,150.63],[55.93,151.02],[56.18,151.51],[56,152],
];
const outline=[...westBank,...eastBank.toReversed()];
const edge=(a,b)=>({x1:a[0],y1:a[1],x2:b[0],y2:b[1]});
const walls=[westBank,eastBank].flatMap(bank=>bank.slice(1).map((point,i)=>edge(bank[i],point)));
export const excavationPassage=bounds;

export function excavationFloor(x,y) {
  if (x<bounds.left || x>=bounds.right || y<bounds.top || y>=bounds.bottom) return null;
  let inside=false;
  for (let i=0,j=outline.length-1;i<outline.length;j=i++) {
    const [ax,ay]=outline[j], [bx,by]=outline[i];
    if ((ay>y+.5)!==(by>y+.5) && x+.5<ax+(bx-ax)*(y+.5-ay)/(by-ay)) inside=!inside;
  }
  return inside;
}

function passageOverlap(wall) {
  const {x1,y1,x2,y2}=wall;
  const vertical=x1===x2;
  if (!vertical && y1!==y2) return null;
  const fixed=vertical ? x1 : y1;
  const fixedMin=vertical ? bounds.left : bounds.top, fixedMax=vertical ? bounds.right : bounds.bottom;
  if (fixed<fixedMin || fixed>fixedMax) return null;
  const start=vertical ? Math.min(y1,y2) : Math.min(x1,x2), end=vertical ? Math.max(y1,y2) : Math.max(x1,x2);
  const min=Math.max(start,vertical ? bounds.top : bounds.left);
  const max=Math.min(end,vertical ? bounds.bottom : bounds.right);
  if (max<=min) return null;
  const part=(a,b)=>({...wall,...(vertical ? {y1:a,y2:b} : {x1:a,x2:b})});
  return {inside:part(min,max),outside:[...(start<min ? [part(start,min)] : []),...(end>max ? [part(max,end)] : [])]};
}

function outsidePassage(wall) {
  return passageOverlap(wall)?.outside ?? [wall];
}

export function traceExcavationBoundary(boundary) {
  return [...boundary.flatMap(outsidePassage),...walls];
}

const axisKey=({x1,y1,x2,y2})=>[x1,y1,x2,y2].join(':');
let legacyKeys;

// A published copy of the old default can override a room's updated map.
// Replace the old stock walls in the bend when the full pattern is present.
export function refreshExcavationWalls(wallData) {
  const edges=wallData?.walls;
  if (!edges?.length) return;
  legacyKeys ??= new Set(floorBoundary(levelOneFloorRows,175,232,[]).flatMap(wall=>{
    const overlap=passageOverlap(wall);
    return overlap ? [axisKey(overlap.inside)] : [];
  }));
  const overlaps=edges.map(passageOverlap);
  const present=new Set(overlaps.filter(Boolean).map(({inside})=>axisKey(inside)));
  if (![...legacyKeys].every(key=>present.has(key))) return;
  wallData.walls=[...edges.flatMap((wall,i)=>{
    const overlap=overlaps[i];
    return overlap && legacyKeys.has(axisKey(overlap.inside)) ? overlap.outside : [wall];
  }),...walls];
}
