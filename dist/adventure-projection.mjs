import {adventureScene} from './adventure-library/index.mjs';
import {validEncounterDraft} from './adventure-schema.mjs';
import {cellAt} from './map-grid.mjs';
import {isDungeonOpening,undermountainMap} from './adventure-library/wdmm/dungeon-level.mjs';

const noAuthoredProps=[];
// WDMM placements use the authored grid even when its display alignment changes.
const placementGrid = map => isDungeonOpening(map) ? undermountainMap : map;
export const adventureId = id => 'adventure:'+id;
export const propDiscovered = (prop,delta) => delta.discovered ?? (prop.discoveryDC==null && prop.kind!=='secretDoor');
export function propDelta(battle,map,id) {
  return battle?.sceneProps?.[map.key]?.[id] ?? {};
}

export function gridUnits(map,[u,v]) {
  map = placementGrid(map);
  return {
    x:(u*map.width-(map.offsetX ?? 0))/(map.cellWidth ?? map.size),
    y:(v*map.height-(map.offsetY ?? 0))/(map.cellHeight ?? map.size),
  };
}

export function adventurePointCell(map,[u,v]) {
  const grid = placementGrid(map);
  return cellAt(grid,u*grid.width,v*grid.height);
}

const near = (a,b) => Math.hypot(a.x-b.x,a.y-b.y)<=.002;
function pinnedWall(prop,map,walls) {
  const from=gridUnits(map,prop.placement.from),to=gridUnits(map,prop.placement.to);
  const solid=wall=>wall.blocksMovement!==false && wall.blocksVision!==false;
  return walls.find(wall=>wall.adventurePropId===prop.id && solid(wall)) ?? walls.find(wall=>{
    if (wall.adventurePropId || !solid(wall)) return false;
    const a={x:wall.x1,y:wall.y1},b={x:wall.x2,y:wall.y2};
    return near(from,a)&&near(to,b) || near(from,b)&&near(to,a);
  });
}

export function normalizedMapPoint(map,x,y) {
  map = placementGrid(map);
  const clamp=n=>Math.max(0,Math.min(1,n));
  return [clamp(((map.offsetX ?? 0)+x*(map.cellWidth ?? map.size))/map.width),
    clamp(((map.offsetY ?? 0)+y*(map.cellHeight ?? map.size))/map.height)];
}

const verifiedDrafts=new WeakMap();
export function adventurePropsFor(map,wallData) {
  if (!map) return noAuthoredProps;
  // A delve's traps, and a painted dungeon's, travel with the floor plan.
  const authored=adventureScene(map)?.props ?? (map.module==='Delve' || map.module==='custom' ? map.pixel?.traps : null) ?? noAuthoredProps;
  const draft=wallData?.encounterDraft;
  if (draft?.module!==map.module || draft?.scene!==map.key) return authored;
  const cached=verifiedDrafts.get(draft);
  if (cached?.authored===authored) return cached.props;
  if (!validEncounterDraft(draft)) return authored;
  const ids=new Set(authored.map(prop=>prop.id));
  const props=[...authored,...draft.candidates.filter(prop=>prop.placement.verified && !ids.has(prop.id))];
  verifiedDrafts.set(draft,{authored,props});
  return props;
}

const wallViews = new WeakMap();
export function adventureWallView(map,battle,wallData) {
  if (!wallData?.walls?.length) return wallData;
  const props=adventurePropsFor(map,wallData);
  if (!props.some(prop=>prop.placement.kind==='wall')) return wallData;
  const delta=battle?.sceneProps?.[map.key];
  const geometry=[map.width,map.height,map.offsetX,map.offsetY,map.cellWidth ?? map.size,map.cellHeight ?? map.size].join(':');
  const cached=wallViews.get(wallData);
  if (cached?.props===props && cached.delta===delta && cached.geometry===geometry &&
      cached.revision===battle?.wallRevision) return cached.view;
  const replaced=new Set(),doors=[];
  for (const prop of props) {
    if (prop.placement.kind!=='wall') continue;
    const state=propDelta(battle,map,prop.id);
    if (!propDiscovered(prop,state)) continue;
    const wall=pinnedWall(prop,map,wallData.walls);
    if (!wall || replaced.has(wall)) continue;
    replaced.add(wall);
    // A door that has been smashed in stays open for good.
    doors.push({...wall,id:adventureId(prop.id),label:state.state==='broken' ? 'Broken '+prop.name.toLowerCase() : prop.name,
      state:state.state==='broken' ? 'open' : state.state ?? (prop.kind==='lockedDoor' || prop.requiresItem ? 'locked' : 'closed'),
      ...(state.state==='broken' && {broken:true})});
  }
  const view=doors.length ? {...wallData,walls:wallData.walls.filter(wall=>!replaced.has(wall)),
    doors:[...(wallData.doors ?? []),...doors]} : wallData;
  wallViews.set(wallData,{props,delta,geometry,revision:battle?.wallRevision,view});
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
  const {x,y}=adventurePointCell(map,point);
  return x>=0 && y>=0 && x<map.cols && y<map.rows ? {x,y} : null;
}

export function inAdventureFootprint(prop,map,x,y) {
  if (!map?.width || !map.height) return false;
  if (prop.placement.kind==='point') {
    const cell=projectAdventureProp(prop,map);
    return cell?.x===x && cell.y===y;
  }
  const points=prop.placement.points;
  map = placementGrid(map);
  const u=((map.offsetX ?? 0)+(x+.5)*(map.cellWidth ?? map.size))/map.width;
  const v=((map.offsetY ?? 0)+(y+.5)*(map.cellHeight ?? map.size))/map.height;
  let inside=false;
  for (let i=0,j=points.length-1;i<points.length;j=i++) {
    const [a,b]=points[i],[c,d]=points[j];
    if ((b>v)!==(d>v) && u<(c-a)*(v-b)/(d-b)+a) inside=!inside;
  }
  return inside;
}
