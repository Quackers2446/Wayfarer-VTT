// Ways up and down that are climbed rather than walked: a ladder or rope anybody can use, and bare rock
// that takes a climber or a check. A link joins two squares beside each other at different heights:
// {id, kind:'ladder'|'rope'|'rock'|'lift', x, y (the foot), tx, ty (the top), dc}. A lift is a platform on
// chains: anyone rides it, hands full or not.
import {lowerGroundAt} from './elevation.mjs';

export const CLIMB_NAMES={ladder:'Ladder',rope:'Rope',rock:'Rock face',lift:'Lift'};

/** A ladder or rope that has been burned or cut through leads nowhere. Rock does not break. */
export const climbBroken=(battle,link)=>battle?.structures?.['climb:'+link.id]?.hp<=0;
/** A ladder or rope a monster has hauled up: out of reach for a round, or until nobody is up there to hold it. */
export function climbRaised(battle,link){
  const held=battle?.raisedClimbs?.[link.id];
  if(!held||!battle.round||battle.round>held.until||held.combat!==(battle.combatId??''))return false;
  const holder=battle.actors?.find(actor=>actor.id===held.actor);
  return Boolean(holder&&!holder.dead&&holder.hp>0&&!holder.escaped&&!holder.surrendered&&
    Math.max(Math.abs(holder.x-link.tx),Math.abs(holder.y-link.ty))<=1);
}
export const climbLinks=battle=>(battle?.wallData?.climbs??[]).filter(link=>!climbBroken(battle,link)&&!climbRaised(battle,link));
/** The links with an end on this square, each with the square at its other end. */
export function climbsAt(battle,x,y){
  return climbLinks(battle).flatMap(link=>link.x===x&&link.y===y?[{link,to:{x:link.tx,y:link.ty}}]
    :link.tx===x&&link.ty===y?[{link,to:{x:link.x,y:link.y}}]:[]);
}
export const climbHeight=(battle,link)=>Math.abs(lowerGroundAt(battle,link.tx,link.ty)-lowerGroundAt(battle,link.x,link.y));
/** A climb takes both hands; riding a lift takes none. */
export const handsFull=(actor,link)=>link?.kind!=='lift'&&Boolean(actor?.dragging||actor?.carrying);
/** Whether walking there is enough: a ladder or rope always, rock only for a natural climber. */
export const climbsFreely=(actor,link)=>link.kind!=='rock'||actor?.climbSpeed>0;
/** Movement a climb takes: every foot climbed costs one extra, unless the creature has a climbing speed. */
export const climbCost=(battle,actor,link)=>link.kind==='lift'?5:Math.max(5,climbHeight(battle,link)*(actor?.climbSpeed>0?1:2));
