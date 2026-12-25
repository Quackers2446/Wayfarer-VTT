import {actorCells,creatureSize,tokenSize} from './actor-space.mjs';
import {deckAt,lowerGroundAt,sharesSpace} from './elevation.mjs';
import {getWallData,movementClearance} from './map-walls.mjs';
import {adventurePropsFor,inAdventureFootprint} from './adventure-projection.mjs';

// Tactical spaces include room to fight. Clearance represents the body that
// must pass between the walls, using each creature size's own radius.
const radii={T:.19,S:.29,M:.35,L:.8,H:1.2,G:1.6};
const waypointOffsets=[[0,-.25],[0,.25],[-.25,0],[.25,0],[-.25,-.25],[-.25,.25],[.25,-.25],[.25,.25]];
const center=(cell,width)=>({x:cell.x+width/2,y:cell.y+width/2});
const contains=(box,x,y)=>x>=box.left && x<=box.right && y>=box.top && y<=box.bottom;

export function passageOnRoute(map,from,to) {
  return map.tightPassages?.some(box=>Math.min(from.x,to.x)<box.right && Math.max(from.x,to.x)+1>box.left &&
    Math.min(from.y,to.y)<box.bottom && Math.max(from.y,to.y)+1>box.top);
}

// Fill in a missing diagonal between ordinary tactical stopping points. The
// intermediate turn stays inside the two-by-two neighborhood, using quarter
// steps and actual wall clearance. Only the visible motion takes that turn.
export function narrowPassageStep(battle,map,actor,others) {
  const width=tokenSize(actor);
  // Squirm: a Softpaw mousefolk gets through where only something Tiny would.
  const radius=radii[actor.speciesTraits?.includes('Squirm') ? 'T' : creatureSize(actor)];
  const clear=movementClearance(map,battle,radius);
  if (!clear) return null;
  const base=battle.wallData && movementClearance(map,{...battle,wallData:undefined},radius);
  const fits=(from,to)=>clear(from,to) && (!base || base(from,to));
  const traps=adventurePropsFor(map,getWallData(map,battle)).filter(prop=>prop.kind==='trap');
  const zoneCells=new Set((battle.spellZones ?? []).flatMap(zone=>zone.cells ?? []));
  const interactiveCells=new Set((battle.features ?? []).filter(feature=>['trap','hazard'].includes(feature.kind))
    .map(feature=>feature.x+':'+feature.y));
  const changed=new Map();
  function ordinaryFlank(from,flank) {
    const cells=actorCells({...actor,...flank});
    return !others.some(entry=>sharesSpace(battle,{...actor,...flank},entry)) &&
      cells.every(({x,y})=>{
        const key=x+':'+y;
        return battle.terrain[key]==null && !zoneCells.has(key) && !interactiveCells.has(key) &&
          !traps.some(prop=>inAdventureFootprint(prop,map,x,y)) &&
          lowerGroundAt(battle,x,y)===lowerGroundAt(battle,from.x,from.y) && deckAt(battle,x,y)===deckAt(battle,from.x,from.y);
      });
  }
  return (from,to)=>{
    const a=center(from,width), b=center(to,width);
    if (!map.tightPassages.some(box=>contains(box,a.x,a.y) && contains(box,b.x,b.y))) return null;
    const key=from.x+':'+from.y+'/'+to.x+':'+to.y;
    if (changed.has(key)) return changed.get(key);
    let route=null;
    if (ordinaryFlank(from,{x:to.x,y:from.y}) && ordinaryFlank(from,{x:from.x,y:to.y})) {
      if (fits(a,b)) route=[];
      else {
        const mx=(a.x+b.x)/2, my=(a.y+b.y)/2;
        for (const [dx,dy] of waypointOffsets) {
          const pivot={x:mx+dx,y:my+dy};
          if (!fits(a,pivot) || !fits(pivot,b)) continue;
          route=[{x:pivot.x-width/2,y:pivot.y-width/2}];
          break;
        }
      }
    }
    changed.set(key,route);
    return route;
  };
}

export const movementPoints = steps => steps.flatMap(({x,y,via})=>[...(via ?? []),{x,y}]);
