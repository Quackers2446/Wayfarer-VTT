import {monsterSizes} from './monster-sizes.mjs';
const codes={tiny:'T',small:'S',medium:'M',large:'L',huge:'H',gargantuan:'G'};
const widths={L:2,H:3,G:4};
// Pebbly and Meelit are mousefolk, so Small, including where they joined a room before the game knew that.
const SMALL_FOLK=/\b(?:pebbly|meelit)\b/i;
// Kaira and Holifer are Large. A hero's sheet is overruled once, as they are made into an actor (encounters.mjs):
// a size already on an actor must be left alone, as sight checks a big creature one Medium square at a time.
export const isGreatBeast=name=>/^(?:kaira|holifer)\b/i.test(name??'');
export function creatureSize(actor) {
  let value=actor?.creatureSize ?? actor?.size;
  if (value==null && actor?.side==='party' && !actor.summoner && SMALL_FOLK.test(actor.name??'')) return 'S';
  if (value==null && !actor?.summoner && isGreatBeast(actor?.name)) return 'L';
  if (value==null) {
    const name=actor?.statName ?? (actor?.side!=='party' ? actor?.name?.replace(/\s\d+$/,'') : '');
    value=monsterSizes[String(name).toLowerCase()+'|'+String(actor?.source ?? 'MM').toLowerCase()] ?? 'M';
  }
  const raw=Array.isArray(value) ? value[0] : value;
  if (typeof raw==='string' && raw.length===1 && 'TSMLHG'.includes(raw)) return raw;
  const code=codes[String(raw).toLowerCase()] ?? String(raw).toUpperCase();
  return 'TSMLHG'.includes(code) && code.length===1 ? code : 'M';
}
export const tokenSize=actor=>widths[creatureSize(actor)] ?? 1;
export const sizeRank=actor=>'TSMLHG'.indexOf(creatureSize(actor));
/** How big a creature is drawn beside a Medium one; Large and up grow with the squares they fill instead. */
export const figureScale=actor=>({T:.35,S:.5})[creatureSize(actor)] ?? 1;
export function actorCells(actor) {
  const cells=[],n=tokenSize(actor);
  for(let dy=0;dy<n;dy++) for(let dx=0;dx<n;dx++) cells.push({x:actor.x+dx,y:actor.y+dy});
  return cells;
}
export const containsCell=(actor,x,y)=>x>=actor.x && y>=actor.y && x<actor.x+tokenSize(actor) && y<actor.y+tokenSize(actor);
export const overlaps=(a,b)=>a.x<b.x+tokenSize(b) && b.x<a.x+tokenSize(a) && a.y<b.y+tokenSize(b) && b.y<a.y+tokenSize(a);
/** Planar Chebyshev distance in feet (no elevation). */
export const planarDistance=(a,b)=>Math.max(0,a.x-(b.x+tokenSize(b)-1),b.x-(a.x+tokenSize(a)-1),a.y-(b.y+tokenSize(b)-1),b.y-(a.y+tokenSize(a)-1))*5;
/** 3D Chebyshev: max(planar, |ΔabsoluteAltitude|). Uses cached absoluteAltitudeFt when set. */
export function spaceDistance(a,b){
  const planar=planarDistance(a,b);
  // Heights are only compared when both say where they stand; otherwise take them to be on the same ground.
  const both=Number.isFinite(a?.absoluteAltitudeFt)&&Number.isFinite(b?.absoluteAltitudeFt);
  const az=both?a.absoluteAltitudeFt:(Number(a?.altitudeFt)||0);
  const bz=both?b.absoluteAltitudeFt:(Number(b?.altitudeFt)||0);
  return Math.max(planar,Math.abs(az-bz));
}
/** An area of effect may carry `reaches`, its test for height (area-height.mjs). */
export const touchesArea=(actor,area)=>actorCells(actor).some(({x,y})=>area.has(x+':'+y)) && (area.reaches?.(actor) ?? true);
export const tokenRadius=(map,actor)=>map.size*(tokenSize(actor)/2-.08)*figureScale(actor);
