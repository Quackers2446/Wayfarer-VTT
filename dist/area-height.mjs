// Spell and breath areas with height. An area starts at a point some feet up, reaches so far above and
// below it, and does not pass through a ledge or a bridge. Over a bridge and under it are two places.
import {actorCells,containsCell} from './actor-space.mjs';
import {EYE_FT,footFt,hasHeights,heightBlocks,squareLevels} from './sight-height.mjs';

/** The height of the planks over a square, or 0 where there is no bridge. */
export const deckFt=(battle,map,cell)=>squareLevels(battle,map,cell.x,cell.y).length>1 ? footFt(battle,map,{x:cell.x,y:cell.y,onDeck:true}) : 0;

/**
 * A square aimed at, with the height that was meant: on a bridge or under it, and up in the air when
 * the only creatures there are flying. What was picked wins; else the creatures standing there say;
 * else, for a bridge, the caster's own level.
 */
export function aimAt(battle,map,caster,square){
  if(!square||!Number.isInteger(square.x)||!Number.isInteger(square.y))return square;
  const there=(battle?.actors??[]).filter(actor=>actor!==caster&&!actor.dead&&!actor.escaped&&Number.isInteger(actor.x)&&containsCell(actor,square.x,square.y));
  const aimed={...square};
  if(aimed.onDeck===undefined&&deckFt(battle,map,square)){
    const levels=new Set(there.map(actor=>Boolean(actor.onDeck)));
    aimed.onDeck=levels.size===1 ? [...levels][0] : footFt(battle,map,caster)>=deckFt(battle,map,square)-5;
  }
  if(aimed.altitudeFt===undefined){
    const level=there.filter(actor=>Boolean(actor.onDeck)===Boolean(aimed.onDeck));
    if(level.length&&level.every(actor=>actor.altitudeFt>0))aimed.altitudeFt=Math.min(...level.map(actor=>actor.altitudeFt));
  }
  return aimed;
}

/** Spells that fall or shine as a tall column, not a ball. */
const COLUMNS=new Set(['moonbeam','flame strike','call lightning','ice storm','sunbeam','reverse gravity','storm of vengeance','insect plague']);

/** How far up and down from its origin an area reaches. */
export function areaReach(rule,size){
  const shape=rule.shape,span=size??(shape==='cube'?rule.side:shape==='wall'?0:rule.radius)??5;
  if(shape==='point')return {up:5,down:5};
  if(shape==='wall'||shape==='ring')return {up:rule.height??15,down:5};
  if(COLUMNS.has(String(rule.name??'').toLowerCase()))return {up:40,down:5};
  if(shape==='cube')return {up:Math.max(rule.height??span,10)-5,down:5};
  return {up:Math.max(rule.height??span,5),down:Math.max(span,5)};
}

/** An eruption out of the floor: it follows the ground, and those well above it or over a bridge are clear. */
export function eruptionReaches(battle,map,origin,actor){
  return liftReaches(battle,map,origin,{ft:origin ? footFt(battle,map,origin) : 0,up:10,down:5,follows:true},actor);
}

/** Where an area starts, as plain numbers that can be kept with a lasting zone. */
export function areaLift(battle,map,origin,rule,size){
  // A wall stands on the ground it crosses; everything else spreads from the point it started.
  const wall=['wall','ring'].includes(rule.shape);
  return {ft:footFt(battle,map,origin),...areaReach(rule,size),...(wall ? {follows:true} : {blocked:true})};
}

/** The height an area is measured from at a square: its origin's, or for a wall the ground there. */
function baseFt(battle,map,lift,cell){
  if(!lift.follows)return lift.ft;
  const deck=deckFt(battle,map,cell);
  return footFt(battle,map,{x:cell.x,y:cell.y,onDeck:Boolean(deck)&&lift.ft>=deck});
}

/** Whether one creature, on the squares it stands on, is within an area's height and not shielded from it. */
export function liftReaches(battle,map,origin,lift,actor){
  const foot=footFt(battle,map,actor),above=foot-baseFt(battle,map,lift,actor);
  if(above>lift.up||-above>lift.down)return false;
  if(!hasHeights(battle,map))return true;
  // A wall does not spread, but one raised under a bridge does not come up through the planks either.
  if(!lift.blocked)return actorCells(actor).some(cell=>{const deck=deckFt(battle,map,cell);return !deck||(foot>=deck)===(lift.ft>=deck);});
  return actorCells(actor).some(cell=>!heightBlocks(battle,map,origin,cell,lift.ft+EYE_FT,foot+EYE_FT));
}

/** A burst, cube, ball or wall around `origin`: a test for whether a creature is high or low enough. */
export function burstReach(battle,map,origin,rule,size){
  const lift=areaLift(battle,map,origin,rule,size);
  return actor=>liftReaches(battle,map,origin,lift,actor);
}

/**
 * A cone, line or cube thrown out from the caster toward the aimed point. It slopes as it was aimed: a
 * cone is as tall as it is wide where the creature is, a line five feet either side.
 */
export function beamReach(battle,map,caster,aim,shape,length){
  const from=footFt(battle,map,caster),to=footFt(battle,map,aim);
  const reach=Math.hypot(aim.x-caster.x,aim.y-caster.y)||1;
  const along=cell=>((cell.x-caster.x)*(aim.x-caster.x)+(cell.y-caster.y)*(aim.y-caster.y))/reach;
  return actor=>{
    const out=along(actor),foot=footFt(battle,map,actor),middle=from+(to-from)*out/reach;
    const half=shape==='cone' ? Math.max(5,out*5/2) : shape==='cube' ? Math.max(5,(length??10)/2) : 5;
    if(Math.abs(foot-middle)>half)return false;
    // Climbing or diving uses up length too.
    if(length&&Math.abs(foot-from)>5&&Math.hypot(Math.min(...actorCells(actor).map(along))*5,foot-from)>length+2.5)return false;
    return !hasHeights(battle,map)||actorCells(actor).some(cell=>!heightBlocks(battle,map,caster,cell,from+EYE_FT,foot+EYE_FT));
  };
}

/**
 * The height test for a spell's whole area, from its rule, who casts it and where it was aimed.
 * With several separately placed areas, being in reach of any one of them counts.
 */
export function reachOf(battle,map,rule,caster,square,{points}={}){
  if(rule.points&&points?.length){
    const each=points.map(point=>reachOf(battle,map,rule,caster,point));
    return actor=>each.some(reaches=>reaches(actor));
  }
  const shape=rule.shape;
  if(shape==='cone'||shape==='line'||shape==='cube'&&rule.origin==='caster')
    return beamReach(battle,map,caster,aimAt(battle,map,caster,square),shape,shape==='cube'?rule.side:rule.length);
  return burstReach(battle,map,shape==='self'||shape==='aura' ? caster : aimAt(battle,map,caster,square),rule);
}

/** Notes on a set of squares which creatures on them are at a height the area reaches. */
export const lifted=(cells,reaches)=>Object.assign(cells,{reaches});

/** Whether a lasting zone reaches a creature's height. Zones made without one cover every height. */
export const zoneReaches=(battle,map,zone,actor)=>!zone?.lift||!zone.square||liftReaches(battle,map,zone.square,zone.lift,actor);

/** Whether a lasting zone fills a square at the height a look passes through it. */
export function zoneFills(battle,map,zone,cell,eyeFt){
  const lift=zone?.lift;
  if(!lift)return true;
  const ft=eyeFt-EYE_FT,base=baseFt(battle,map,lift,cell);
  if(ft>base+lift.up||ft<base-lift.down)return false;
  const deck=deckFt(battle,map,cell);
  return !deck||(ft>=deck)===(lift.ft>=deck);
}
