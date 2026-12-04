import {adventureScene} from './adventure-library/index.mjs';
import {cellAt} from './map-grid.mjs';

export const adventureId = id => 'adventure:'+id;
export const propDiscovered = (prop,delta) => delta.discovered===true ||
  prop.discoveryDC==null && prop.kind!=='secretDoor';
export function propDelta(battle,map,id) {
  return battle?.sceneProps?.[map.key]?.[id] ?? {};
}

function gridUnits(map,[u,v]) {
  return {
    x:(u*map.width-(map.offsetX ?? 0))/(map.cellWidth ?? map.size),
    y:(v*map.height-(map.offsetY ?? 0))/(map.cellHeight ?? map.size),
  };
}

const near = (a,b) => Math.hypot(a.x-b.x,a.y-b.y)<=.002;
function pinnedWall(prop,map,walls) {
  const from=gridUnits(map,prop.placement.from),to=gridUnits(map,prop.placement.to);
  return walls.find(wall=>{
    if (wall.blocksMovement===false || wall.blocksVision===false) return false;
    const a={x:wall.x1,y:wall.y1},b={x:wall.x2,y:wall.y2};
    return near(from,a)&&near(to,b) || near(from,b)&&near(to,a);
  });
}

const wallViews = new WeakMap();
export function adventureWallView(map,battle,wallData) {
  if (!wallData?.walls?.length) return wallData;
  const blueprint=adventureScene(map);
  if (!blueprint?.props.some(prop=>prop.placement.kind==='wall')) return wallData;
  const delta=battle?.sceneProps?.[map.key];
  const geometry=[map.width,map.height,map.offsetX,map.offsetY,map.cellWidth ?? map.size,map.cellHeight ?? map.size].join(':');
  const cached=wallViews.get(wallData);
  if (cached?.blueprint===blueprint && cached.delta===delta && cached.geometry===geometry &&
      cached.revision===battle?.wallRevision) return cached.view;
  const replaced=new Set(),doors=[];
  for (const prop of blueprint.props) {
    if (prop.placement.kind!=='wall') continue;
    const state=propDelta(battle,map,prop.id);
    if (!propDiscovered(prop,state)) continue;
    const wall=pinnedWall(prop,map,wallData.walls);
    if (!wall || replaced.has(wall)) continue;
    replaced.add(wall);
    doors.push({...wall,id:adventureId(prop.id),label:prop.name,
      state:state.state ?? (prop.kind==='lockedDoor' || prop.requiresItem ? 'locked' : 'closed')});
  }
  const view=doors.length ? {...wallData,walls:wallData.walls.filter(wall=>!replaced.has(wall)),
    doors:[...(wallData.doors ?? []),...doors]} : wallData;
  wallViews.set(wallData,{blueprint,delta,geometry,revision:battle?.wallRevision,view});
  return view;
}

export function projectAdventureProp(prop,map,wallData) {
  const {placement}=prop;
  if (placement.kind==='room') {
    return map.regions?.some(region=>region.id===placement.regionId || region.key===placement.regionId)
      ? {regionId:placement.regionId} : null;
  }
  if (placement.kind==='wall') {
    const wall=pinnedWall(prop,map,wallData?.walls ?? []);
    if (!wall) return null;
    return {wall,x:Math.floor((wall.x1+wall.x2)/2),y:Math.floor((wall.y1+wall.y2)/2)};
  }
  const point=placement.point ?? placement.points[0];
  const {x,y}=cellAt(map,point[0]*map.width,point[1]*map.height);
  return x>=0 && y>=0 && x<map.cols && y<map.rows ? {x,y} : null;
}

export function inAdventureFootprint(prop,map,x,y) {
  if (prop.placement.kind==='point') {
    const cell=projectAdventureProp(prop,map);
    return cell?.x===x && cell.y===y;
  }
  const points=prop.placement.points;
  const u=((map.offsetX ?? 0)+(x+.5)*(map.cellWidth ?? map.size))/map.width;
  const v=((map.offsetY ?? 0)+(y+.5)*(map.cellHeight ?? map.size))/map.height;
  let inside=false;
  for (let i=0,j=points.length-1;i<points.length;j=i++) {
    const [a,b]=points[i],[c,d]=points[j];
    if ((b>v)!==(d>v) && u<(c-a)*(v-b)/(d-b)+a) inside=!inside;
  }
  return inside;
}
