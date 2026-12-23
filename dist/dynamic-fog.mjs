import {lightingZoneActive,lightSignature,movingLightBoard,perceivedLight,sceneLighting,sceneLightReader,sceneLightSources} from './adventure-lighting.mjs';
import {tokenSize} from './actor-space.mjs';
import {actorIsUp,condition,hasFeature,occupies,keyAt,canSee,isMagicalDarkness} from './combat.mjs';
import {creatureSense,senseKeys,senseReaches} from './creature-senses.mjs';
import {doorBlocksVision,getWallData,mapWalls,mapFloor} from './map-walls.mjs';
import {segmentBoundsIndex,segmentIntersection,segmentEnds,visitSegmentBounds} from './wall-geometry.mjs';
import {exploredCells,rememberCells,saveExplored} from './fog-memory.mjs';
import {actorPartyId} from './parties.mjs';
import {darkvisionRange} from './equipment.mjs';
import {isCenterlineVisionZone,visionSegmentsForZone,zoneBlocksVision} from './spell-shapes.mjs';
import {changeStamp} from './change-stamp.mjs';
const cache=new WeakMap(),holders=new WeakMap(),combined=new WeakMap(),lightRays=new WeakMap();
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const fogSettings=b=>({sharedVision:true,remember:true,opacity:1,exploredOpacity:.65,softness:2,blockMovement:true,...b.fogSettings});
/** Normal (open / lit) sight — darkvision only extends this in darkness systems; never shrinks it. */
export const DEFAULT_VISION_FT = 90;

export function visionSettings(actor) {
  // Open/lit baseline is 90 ft. Darkvision / Devil's Sight can raise the fog radius, never cut it.
  const blindRange=creatureSense(actor,'blindsight');
  const magicalSight=actor.astralVisage || hasFeature(actor,"Devil's Sight");
  const range=creatureSense(actor,'blindBeyond') || condition(actor,'Blinded') ? blindRange :
    Math.max(DEFAULT_VISION_FT,Math.min(120,darkvisionRange(actor)),magicalSight ? 120 : 0,blindRange,creatureSense(actor,'truesight'));
  return { enabled: true, range, angle: 360, facing: 0, ...actor.vision };
}
function viewerPartyId(battle,controller) {
  if(controller==null) return null;
  const mine=battle.actors.find(actor=>actor.side==='party' && battle.controllers?.[actor.id]===controller);
  return mine ? actorPartyId(mine) : null;
}
export function visionActors(battle,controller,map,partyId=viewerPartyId(battle,controller)) {
  const floor=map?.key;
  return battle.actors.filter(actor=>actor.side==='party' && actorIsUp(actor) && occupies(actor) && !condition(actor,'Asleep') && visionSettings(actor).enabled &&
    (!floor || (actor.sceneKey ?? floor)===floor) &&
    (partyId==null || actorPartyId(actor)===partyId) &&
    (controller==null || fogSettings(battle).sharedVision || !battle.controllers?.[actor.id] || battle.controllers[actor.id]===controller));
}
export function blockingSegments(battle,map) {
  const data=getWallData(map,battle),walls=mapWalls(map,battle),segments=[];
  if(data && (data.manual || data.walls?.length || data.doors?.length)) {
    segments.push(
      ...(data.walls ?? []).filter(s=>s.blocksVision!==false),
      // Windows must stay see-through here (same rules as mapLineClear / doorBlocksVision).
      ...(data.doors ?? []).filter(doorBlocksVision),
    );
  } else if(walls?.rows) {
    for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++) if(mapFloor(map,x,y,battle)) {
      for(const [dx,dy,a,b] of [[-1,0,[x,y],[x,y+1]],[1,0,[x+1,y],[x+1,y+1]],[0,-1,[x,y],[x+1,y]],[0,1,[x,y+1],[x+1,y+1]]])
        if(!mapFloor(map,x+dx,y+dy,battle))segments.push({x1:a[0],y1:a[1],x2:b[0],y2:b[1]});
    }
    for(const edge of [...walls.edges,...walls.screen]) {
      const [a,b]=edge.split('/').map(p=>p.split(':').map(Number));
      if(a[0]===b[0])segments.push({x1:a[0],y1:Math.max(a[1],b[1]),x2:a[0]+1,y2:Math.max(a[1],b[1])});
      else segments.push({x1:Math.max(a[0],b[0]),y1:a[1],x2:Math.max(a[0],b[0]),y2:a[1]+1});
    }
  }
  for(const [key,type] of Object.entries(battle.terrain??{}))if(type==='wall') {
    const [x,y]=key.split(':').map(Number);segments.push({x1:x,y1:y,x2:x+1,y2:y},{x1:x+1,y1:y,x2:x+1,y2:y+1},{x1:x+1,y1:y+1,x2:x,y2:y+1},{x1:x,y1:y+1,x2:x,y2:y});
  }
  return segments;
}
const boards=new WeakMap();
// Every action and every update from another player brings a fresh copy of the battle. While the walls
// are unchanged they share one segment list, so the ray index built for it carries over.
function boardSegments(battle,map){
  const segments=[...blockingSegments(battle,map),
    {x1:0,y1:0,x2:map.cols,y2:0},{x1:map.cols,y1:0,x2:map.cols,y2:map.rows},
    {x1:map.cols,y1:map.rows,x2:0,y2:map.rows},{x1:0,y1:map.rows,x2:0,y2:0}];
  const stamp=changeStamp(segments,map),last=boards.get(map);
  if(last?.stamp===stamp)return last.segments;
  boards.set(map,{stamp,segments});
  return segments;
}
function memoryHolder(battle,id) {
  let map=holders.get(battle);if(!map)holders.set(battle,map=new Map());
  let holder=map.get(id);if(!holder)map.set(id,holder={});
  holder.fogMemory=battle.fogMemoryByActor?.[id];return holder;
}
function visibilityGeometry(battle,map) {
  return JSON.stringify([map.key,map.cols,map.rows,map.width,map.height,map.size,map.cellWidth,map.cellHeight,map.offsetX,map.offsetY,
    battle.wallRevision,changeStamp(getWallData(map,battle)),changeStamp(battle.terrain)]);
}
const viewerPosition=actor=>JSON.stringify([actor.id,actor.x,actor.y,tokenSize(actor),actor.altitudeFt,actor.absoluteAltitudeFt,
  Boolean(actor.astralVisage),hasFeature(actor,"Devil's Sight"),actor.vision,darkvisionRange(actor),Boolean(condition(actor,'Blinded')),
  ...senseKeys.map(key=>creatureSense(actor,key))]);

const rayGeometry=new WeakMap();
function sightEdges(segments) {
  if (rayGeometry.has(segments)) return rayGeometry.get(segments);
  let longest=0;
  const edges=segments.map(segment=>{
    const ends=segmentEnds(segment),[a,b]=ends;
    longest=Math.max(longest,Math.abs(a.x-b.x),Math.abs(a.y-b.y));
    return {...segment,ends,left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),top:Math.min(a.y,b.y),bottom:Math.max(a.y,b.y)};
  });
  const geometry={edges,index:edges.length>=48 ? segmentBoundsIndex(edges) : null,longest,viewers:new Map()};
  rayGeometry.set(segments,geometry);
  return geometry;
}

function polygonFor(actor,segments) {
  const settings=visionSettings(actor),radius=clamp(Number(settings.range)||0,0,300)/5;
  if(!radius)return [];
  const size=tokenSize(actor);
  const origin={x:actor.x+size/2,y:actor.y+size/2},facing=(Number(settings.facing)||0)*Math.PI/180,half=clamp(Number(settings.angle)||360,1,360)*Math.PI/360;
  const geometry=sightEdges(segments);
  const position=[origin.x,origin.y,radius,half,facing].join(':');
  const prior=geometry.viewers.get(actor.id);
  // Light can change which parts are visible without changing the walls a ray hits.
  if (prior?.position===position) return prior.polygon;
  const inRange=edge=>edge.left<=origin.x+radius && edge.right>=origin.x-radius &&
    edge.top<=origin.y+radius && edge.bottom>=origin.y-radius;
  const edges=geometry.edges.filter(inRange);
  // Include the tolerance of segmentIntersection for endpoints and collinear rays.
  const margin=(1+radius+geometry.longest+1/radius)*1e-7;
  const angles=[];
  for(let i=0;i<=128;i++)angles.push(-half+i*half*2/128);
  for(const {ends} of edges)for(const p of ends) {
    if(Math.hypot(p.x-origin.x,p.y-origin.y)>radius+1)continue;
    const angle=Math.atan2(p.y-origin.y,p.x-origin.x)-facing;
    for(const offset of [-.00001,0,.00001]) {let a=Math.atan2(Math.sin(angle+offset),Math.cos(angle+offset));if(Math.abs(a)<=half)angles.push(a);}
  }
  angles.sort((a,b)=>a-b);
  let previousPoint;
  const points=angles.map((angle,index)=>{
    if (index>0 && angle===angles[index-1]) return {...previousPoint};
    const to={x:origin.x+Math.cos(angle+facing)*radius,y:origin.y+Math.sin(angle+facing)*radius};let best=to,distance=1;
    const left=Math.min(origin.x,to.x)-margin,right=Math.max(origin.x,to.x)+margin;
    const top=Math.min(origin.y,to.y)-margin,bottom=Math.max(origin.y,to.y)+margin;
    const cast=edge=>{
      if (right<edge.left || left>edge.right || bottom<edge.top || top>edge.bottom || !inRange(edge)) return false;
      const [a,b]=edge.ends;
      const hit=segmentIntersection(origin,to,a,b);
      if(hit && hit.t>1e-7 && hit.t<distance){distance=hit.t;best=hit;}
      return false;
    };
    if (geometry.index) visitSegmentBounds(geometry.index,left,top,right,bottom,cast);
    else edges.forEach(cast);
    return previousPoint={x:best.x,y:best.y};
  });
  const polygon=half<Math.PI ? [origin,...points] : points;
  if (actor.id!=null) geometry.viewers.set(actor.id,{position,polygon});
  return polygon;
}
export function lightMasks(battle,map){
  const signature=lightSignature(battle,map);
  if(!signature)return [];
  const prior=lightRays.get(battle);
  if(prior?.signature===signature)return prior.lights;
  const segments=boardSegments(battle,map);
  const lights=sceneLightSources(battle,map).map(light=>({...light,points:polygonFor({...light,vision:{range:light.dim,angle:360,facing:0}},segments)}));
  lightRays.set(battle,{signature,lights});
  return lights;
}
export function itemLightPolygon(battle,map,actor,radius) {
  return polygonFor({...actor,vision:{range:radius,angle:360,facing:0}},
    visionData(battle,map).segments);
}
function scanline(polygon,y) {
  const crossings=[];
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const a=polygon[i],b=polygon[j];
    if((a.y>y)!==(b.y>y)) crossings.push((b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x);
  }
  return crossings.sort((a,b)=>a-b);
}
function actorVision(battle,map,actor,segments,position) {
  const authored=sceneLighting(battle,map).mode==='authored';
  const readLight=authored ? sceneLightReader(battle,map) : undefined;
  const origin=position ? {...actor,...position} : actor;
  // Grid-based spell obscuration still needs integer cells.
  const rulesActor=position ? {...actor,x:Math.round(position.x),y:Math.round(position.y)} : actor;
  const hasShelter=battle.spellZones?.some(zone=>zone.shelter && lightingZoneActive(battle,map,zone));
  const zones=(battle.spellZones??[]).filter(z=>lightingZoneActive(battle,map,z) && zoneBlocksVision(z) &&
    (!isMagicalDarkness(z) || !(actor.astralVisage || hasFeature(actor,"Devil's Sight"))));
  const inZone=zones.some(z=>z.cells.includes(keyAt(rulesActor.x,rulesActor.y)));
  const {x:ox,y:oy}=origin;
  const polygon=inZone
    ? [{x:ox,y:oy},{x:ox+1,y:oy},{x:ox+1,y:oy+1},{x:ox,y:oy+1}]
    : polygonFor(origin,zones.length ? [...segments,...zones.flatMap(visionSegmentsForZone)] : segments);
  const sensePolygon=(range,walls)=>polygonFor({...origin,vision:{range,angle:360,facing:0}},walls);
  const blindRange=creatureSense(actor,'blindsight');
  const trueRange=creatureSense(actor,'truesight');
  const extraPolygons=[];
  if(blindRange && zones.length) extraPolygons.push(sensePolygon(blindRange,segments));
  if(trueRange && !condition(actor,'Blinded') && zones.some(isMagicalDarkness)) {
    const otherWalls=zones.filter(zone=>!isMagicalDarkness(zone)).flatMap(visionSegmentsForZone);
    extraPolygons.push(sensePolygon(trueRange,otherWalls.length ? [...segments,...otherWalls] : segments));
  }
  const view={polygon,extraPolygons};
  const visible=new Set(),r=Math.ceil(clamp(Number(visionSettings(actor).range)||0,0,300)/5)+4;
  for(let y=Math.max(0,Math.floor(oy)-r);y<Math.min(map.rows,oy+r+1);y++) {
    // Reuse the polygon intersections across this row; tile-center visibility stays exact.
    const crossings=scanline(polygon,y+.5);
    let edge=0;
    for(let x=Math.max(0,Math.floor(ox)-r);x<Math.min(map.cols,ox+r+1);x++) {
      while(edge<crossings.length && crossings[edge]<=x+.5) edge++;
      const square={x,y};
      const specialSight=zones.length && (senseReaches(rulesActor,square,'blindsight') || senseReaches(rulesActor,square,'truesight'));
      // The fractional raycast already checks physical walls for the presentation frame.
      if(((crossings.length-edge)%2 || specialSight) && mapFloor(map,x,y,battle) &&
        (position && !zones.length && !hasShelter
          ? !authored || perceivedLight(battle,map,rulesActor,square,readLight)!=='dark'
          : canSee(battle,rulesActor,square,map,{readLight}))) visible.add(keyAt(x,y));
    }
  }
  // Wall/ring tiles sit on the occluder centerline and remain visible at their near face.
  if(!inZone)for(const zone of zones) {
    if(!isCenterlineVisionZone(zone))continue;
    for(const cell of zone.cells??[]) {
      const [x,y]=String(cell).split(':').map(Number);
      if(!Number.isFinite(x)||!Number.isFinite(y)||!mapFloor(map,x,y,battle))continue;
      if(Math.hypot(x+0.5-(ox+tokenSize(actor)/2),y+0.5-(oy+tokenSize(actor)/2))>r)continue;
      if(canSee(battle,rulesActor,{x,y},map,{readLight}))visible.add(keyAt(x,y));
    }
  }
  if(polygon.length)visible.add(keyAt(rulesActor.x,rulesActor.y));
  if (!authored) return {...view,visible};
  const dim=new Set([...visible].filter(key=>{
    const [x,y]=key.split(':').map(Number);
    return perceivedLight(battle,map,rulesActor,{x,y},readLight)==='dim';
  }));
  return {...view,visible,dim};
}
export function visionData(battle,map) {
  const actors=visionActors(battle,null,map),positions=actors.map(viewerPosition);
  const geometry=visibilityGeometry(battle,map),lighting=lightSignature(battle,map);
  const environment=JSON.stringify([lighting,lighting && map.regions?.map(({id,key,points})=>[id,key,points]),
    (battle.spellZones??[]).filter(zone=>lightingZoneActive(battle,map,zone))]);
  const key=positions.join('/'),old=cache.get(battle);
  const sameGeometry=old?.geometry===geometry;
  const sameEnvironment=sameGeometry && old.environment===environment;
  if(sameEnvironment && old.key===key)return old;
  const segments=sameGeometry ? old.segments : boardSegments(battle,map);
  const perActor=new Map(),positionById=new Map(),all=new Set();
  for(const [index,actor] of actors.entries()) {
    const position=positions[index];
    const view=sameEnvironment && old.positionById.get(actor.id)===position
      ? old.perActor.get(actor.id) : actorVision(battle,map,actor,segments);
    perActor.set(actor.id,view);
    positionById.set(actor.id,position);
    for(const cell of view.visible)all.add(cell);
  }
  const data={geometry,environment,key,segments,perActor,positionById,all,views:new Map()};cache.set(battle,data);return data;
}
function mergeViews(actors,viewFor) {
  const visible=new Set(),polygons=[],dim=new Set(),bright=new Set();
  let usesLighting=false;
  for(const actor of actors) {
    const view=viewFor(actor);
    if(!view)continue;
    if (view.polygon.length) polygons.push(view.polygon);
    if (view.extraPolygons?.length) polygons.push(...view.extraPolygons);
    if (view.dim || view.extraPolygons?.length) usesLighting=true;
    for(const cell of view.visible) {
      visible.add(cell);
      if (view.dim?.has(cell)) dim.add(cell);
      else bright.add(cell);
    }
  }
  for (const cell of bright) dim.delete(cell);
  return {visible,polygons,usesLighting,...(dim.size ? {dim} : {})};
}
export function viewerVision(battle,map,controller,partyId) {
  const data=visionData(battle,map),actors=visionActors(battle,controller,map,partyId),key=actors.map(a=>a.id).join('|');
  if(!data.views.has(key))data.views.set(key,mergeViews(actors,actor=>data.perActor.get(actor.id)));
  return data.views.get(key);
}

/** Presentation-only sight and exploration while the board interpolates token positions. */
export function createMovingFog(now=()=>performance.now()) {
  let scope,frame,stationary,animatedMemory,nextSample=0;
  return {
    get active() {return animatedMemory!==undefined;},
    sample(battle,map,controller,roomId,motion) {
      const actors=visionActors(battle,controller,map);
      const viewScope=JSON.stringify([roomId,map.key,map.cols,map.rows,controller,viewerPartyId(battle,controller),fogSettings(battle).sharedVision]);
      if(scope!==viewScope) {
        scope=viewScope;frame=stationary=animatedMemory=undefined;nextSample=0;
      }
      const moving=actors.some(actor=>motion.moving(actor.id));
      const settings=fogSettings(battle);
      if(!moving) {
        const vision=viewerVision(battle,map,controller),memory=viewerMemory(battle,map,controller);
        const signature=JSON.stringify(settings);
        if(animatedMemory || stationary?.vision!==vision || stationary.memory!==memory ||
          stationary.revision!==memory.revision || stationary.signature!==signature) {
          animatedMemory=undefined;
          stationary={vision,memory,revision:memory.revision,signature,bytes:memory.bytes.slice()};
          frame={...vision,memory,settings};
        }
        return frame;
      }
      const time=now();
      if(animatedMemory && time<nextSample)return frame;
      nextSample=time+40;
      if(!animatedMemory) {
        // Authoritative exploration may already include the full route.
        animatedMemory={cols:map.cols,rows:map.rows,bytes:stationary?.bytes.slice() ?? new Uint8Array(Math.ceil(map.cols*map.rows/8)),revision:0};
      }
      const data=visionData(battle,map);
      const lighting=movingLightBoard(battle,map,motion.positions);
      const vision=mergeViews(actors,actor=>lighting!==battle||motion.moving(actor.id)
        ? actorVision(lighting,map,actor,data.segments,motion.positions.get(actor.id))
        : data.perActor.get(actor.id));
      if(settings.remember)rememberCells(animatedMemory,vision.visible);
      frame={...vision,memory:animatedMemory,settings};
      return frame;
    },
    reset() {scope=frame=stationary=animatedMemory=undefined;nextSample=0;},
  };
}
export function rememberDynamicVision(battle,map,moves=[]) {
  for(const id of Object.keys(battle.fogMemoryByActor??{}))if(!battle.actors.some(a=>a.id===id && a.side==='party'))delete battle.fogMemoryByActor[id];
  if(!fogSettings(battle).remember)return;
  const data=visionData(battle,map),shared=exploredCells(battle,map);
  rememberCells(shared,data.all);
  for(const actor of visionActors(battle,null,map)) {
    const holder=memoryHolder(battle,actor.id),memory=exploredCells(holder,map);
    rememberCells(memory,data.perActor.get(actor.id).visible);
    for(const move of moves) {
      if(move.actor!==actor.id)continue;
      for(const {x,y} of move.path??[]) {
        if(x===actor.x && y===actor.y)continue;
        const {visible}=actorVision(battle,map,{...actor,x,y},data.segments);
        rememberCells(memory,visible);
        rememberCells(shared,visible);
      }
    }
    saveExplored(holder,map);
    if(holder.fogMemory)(battle.fogMemoryByActor ??= {})[actor.id]=holder.fogMemory;
  }
}
export function viewerMemory(battle,map,controller) {
  const partyId=viewerPartyId(battle,controller);
  const floor=map?.key;
  const actors=battle.actors.filter(a=>a.side==='party' && (!floor || (a.sceneKey ?? floor)===floor) && (partyId==null || actorPartyId(a)===partyId) &&
    (controller==null || fogSettings(battle).sharedVision || !battle.controllers?.[a.id] || battle.controllers[a.id]===controller));
  if(fogSettings(battle).remember && (controller==null || fogSettings(battle).sharedVision) && partyId==null)return exploredCells(battle,map);
  if(fogSettings(battle).remember && fogSettings(battle).sharedVision && partyId){
    const keys=actors.map(a=>battle.fogMemoryByActor?.[a.id]?.data || ''),signature=['party',partyId,map.cols,map.rows,...actors.map(a=>a.id),...keys].join('|');
    const old=combined.get(battle);if(old?.signature===signature)return old.memory;
    const bytes=new Uint8Array(Math.ceil(map.cols*map.rows/8));
    for(const actor of actors){const m=exploredCells(memoryHolder(battle,actor.id),map);for(let i=0;i<bytes.length;i++)bytes[i]|=m.bytes[i];}
    // Also fold legacy shared exploration for the first party so older rooms keep fog.
    if(partyId==='party-1'){const shared=exploredCells(battle,map);for(let i=0;i<bytes.length;i++)bytes[i]|=shared.bytes[i];}
    const memory={cols:map.cols,rows:map.rows,bytes,revision:0};combined.set(battle,{signature,memory});return memory;
  }
  const keys=actors.map(a=>battle.fogMemoryByActor?.[a.id]?.data || ''),signature=[fogSettings(battle).remember,map.cols,map.rows,...actors.map(a=>a.id),...keys].join('|');
  const old=combined.get(battle);if(old?.signature===signature)return old.memory;
  const bytes=new Uint8Array(Math.ceil(map.cols*map.rows/8));
  if(fogSettings(battle).remember)for(const actor of actors){const m=exploredCells(memoryHolder(battle,actor.id),map);for(let i=0;i<bytes.length;i++)bytes[i]|=m.bytes[i];}
  const memory={cols:map.cols,rows:map.rows,bytes,revision:0};combined.set(battle,{signature,memory});return memory;
}
