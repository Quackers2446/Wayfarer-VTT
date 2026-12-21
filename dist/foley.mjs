export const FOOTSTEPS={
  wood:['step-wood-a','step-wood-b','step-wood-c'],
  stone:['step-stone-a','step-stone-b','step-stone-c'],
  water:['step-water-a','step-water-b'],
};
export const FOLEY_CLIPS=[...Object.values(FOOTSTEPS).flat(),
  'door-wood-open','door-wood-close','door-quiet','door-stone','door-metal','door-listen'];

export function doorFoley(map,door,opening,quiet=false){
  const labels=door.id+' '+(door.label??'');
  const original=map.wallData?.doors?.find(entry=>entry.id===door.id);
  const material=/\b(?:iron|steel|metal|grate|portcullis)\b/i.test(labels)?'metal'
    :door.state==='secret'||original?.state==='secret'||/\b(?:secret|stone|panel|slab)\b/i.test(labels)?'stone':'wood';
  return {kind:'door',sceneKey:map.key,doorId:door.id,doorMaterial:material,opening,quiet};
}

export function doorCue(event){
  if(event.doorMaterial==='stone')return 'door-stone';
  if(event.doorMaterial==='metal')return 'door-metal';
  if(event.quiet)return 'door-quiet';
  return event.opening===false?'door-wood-close':'door-wood-open';
}

/** Attenuation in grid squares, from the listener's position on the board. */
export function foleyLevel(listener,point,range){
  if(!listener||!point)return 0;
  const distance=Math.hypot(listener.x-point.x,listener.y-point.y);
  return Number.isFinite(distance)?Math.max(0,1-distance/range)**2:0;
}
