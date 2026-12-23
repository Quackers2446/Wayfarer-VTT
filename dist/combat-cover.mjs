import {actorCells,tokenSize} from './actor-space.mjs';
import {blockingSegments} from './dynamic-fog.mjs';
import {getWallData} from './map-walls.mjs';
import {segmentEnds,segmentIntersection} from './wall-geometry.mjs';
import {lineClear,occupies} from './combat.mjs';

function boundsOverlap(a,b) {
  return a.left<=b.right && b.left<=a.right && a.top<=b.bottom && b.top<=a.bottom;
}

function segmentBounds(a,b,padding=0) {
  return {left:Math.min(a.x,b.x)-padding,right:Math.max(a.x,b.x)+padding,
    top:Math.min(a.y,b.y)-padding,bottom:Math.max(a.y,b.y)+padding};
}

/** Geometry shared by all cover queries against one board position. */
export function createCoverReader(battle,map,segments=blockingSegments(battle,map),visible) {
  const walls=segments.map(segment=>{
    const [a,b]=segmentEnds(segment);
    return {a,b,...segmentBounds(a,b)};
  });
  const blockers=battle.actors.filter(actor=>(!visible || visible.has(actor.id)) &&
    (actor.sceneKey ?? map.key)===map.key && !actor.dead && occupies(actor))
    .flatMap(actor=>actorCells(actor).map(cell=>{
      const a={x:cell.x+.12,y:cell.y+.12},b={x:cell.x+.88,y:cell.y+.88};
      const topRight={x:b.x,y:a.y},bottomLeft={x:a.x,y:b.y};
      return {id:actor.id,...cell,...segmentBounds(a,b),edges:[[a,topRight],[topRight,b],[b,bottomLeft],[bottomLeft,a]]};
    }));
  // Low furniture a map lists (coffins, tables): half cover for whoever is behind it, never more.
  const low=(getWallData(map,battle)?.cover ?? []).map(({x,y})=>{
    const a={x:x+.12,y:y+.12},b={x:x+.88,y:y+.88},topRight={x:b.x,y:a.y},bottomLeft={x:a.x,y:b.y};
    return {x,y,...segmentBounds(a,b),edges:[[a,topRight],[topRight,b],[b,bottomLeft],[bottomLeft,a]]};
  });
  return (from,to,path)=>{
    if (!lineClear(battle,from,to,map,path)) return 'total';
    const size=tokenSize(to),offset=tokenSize(from)/2;
    const start={x:from.x+offset,y:from.y+offset};
    // Nobody hides behind the thing they are standing on.
    const under=cell=>[from,to].some(actor=>cell.x>=actor.x&&cell.x<actor.x+tokenSize(actor)&&cell.y>=actor.y&&cell.y<actor.y+tokenSize(actor));
    const between=low.filter(cell=>!under(cell));
    let blocked=0,behind=false;
    for (const [x,y] of [[.08,.08],[size-.08,.08],[.08,size-.08],[size-.08,size-.08]]) {
      const end={x:to.x+x,y:to.y+y},ray=segmentBounds(start,end,.001);
      const intersects=(a,b)=>{
        const hit=segmentIntersection(start,end,a,b);
        return hit?.t>0.001 && hit.t<.999;
      };
      behind ||= between.some(cell=>boundsOverlap(ray,cell) && cell.edges.some(([a,b])=>intersects(a,b)));
      behind ||= blockers.some(blocker=>blocker.id!==from.id && blocker.id!==to.id && !under(blocker) &&
        boundsOverlap(ray,blocker) && blocker.edges.some(([a,b])=>intersects(a,b)));
      if (walls.some(wall=>boundsOverlap(ray,wall) && intersects(wall.a,wall.b))) {
        if (++blocked===3) return 'threeQuarters';
      }
    }
    return blocked || behind ? 'half' : 'none';
  };
}

export function tacticalCover(battle,map,from,to,segments,visible,path) {
  return createCoverReader(battle,map,segments,visible)(from,to,path);
}

export function coverBonus(battle,map,from,to,override,{tier,ignoreHalfCover=false,reader,path}={}) {
  const selected=override==null||override==='' ? undefined : Number(override)||0;
  const separate=from?.id==null || from.id!==to?.id;
  const effective=tier ?? (selected===undefined&&map&&separate&&Number.isFinite(from?.x)&&Number.isFinite(to?.x)
    ? (reader ?? createCoverReader(battle,map))(from,to,path) : 'none');
  const bonus=selected ?? (effective==='half' ? 2 : effective==='threeQuarters' ? 5 : 0);
  return ignoreHalfCover && bonus===2 ? 0 : bonus;
}
