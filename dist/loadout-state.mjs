export const equipmentSlots = ['mainHand','offHand','armor','cloak','ring1','ring2','boots','head','gloves'];

// A present but empty slot supersedes equipment inferred from an imported sheet.
export function cleanLoadout(loadout,items=[]) {
  if (!loadout) return undefined;
  const held=new Map(items.filter(item=>item.instanceId && (item.quantity ?? 1)>0).map(item=>[item.instanceId,item]));
  const used=new Set();
  const result={};
  for (const slot of equipmentSlots) {
    if (!Object.hasOwn(loadout,slot)) continue;
    const id=loadout[slot];
    result[slot]=held.has(id) && !used.has(id) ? id : null;
    if (result[slot]) used.add(id);
  }
  if (result.offHand && held.get(result.mainHand)?.twoHanded===true) result.offHand=null;
  if (Object.hasOwn(loadout,'grip')) result.grip=loadout.grip==='two' && result.mainHand && !result.offHand ? 'two' : 'one';
  return Object.keys(result).length ? result : undefined;
}
