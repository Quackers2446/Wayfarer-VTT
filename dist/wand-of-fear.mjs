// Wand of Fear (DMG): 7 charges, regains 1d6+1 at dawn. Its powers cast through the spell pipeline (spell-library/batch-items.mjs).
// The 1-in-20 chance of crumbling after the last charge is left to the table.
export const wandResource='wand-of-fear';
export const hasWandOfFear=record=>Boolean(record) && !record.wildShape &&
  Boolean(record.items?.some(item=>item.quantity!==0 && /^wand of fear\b/i.test(item.name ?? '')));

const powers=[['Cone of Fear',2],['Command Grovel',1],['Command Flee',1]];
export function wandSpells(record) {
  if (!hasWandOfFear(record)) return record.spells;
  const names=new Set(powers.map(([name])=>name));
  return [...(record.spells ?? []).filter(spell=>!names.has(spell.name)),...powers.map(([name,cost])=>({
    name,key:name.toLowerCase(),level:0,prepared:true,source:'HB',edition:'2014',note:'',customUse:false,
    reference:'hb|'+name.toLowerCase(),timing:'action',grantedBy:'Wand of Fear',
    castUsage:{maximum:7,cost,rest:'dawn',resource:wandResource,itemOnly:wandResource,itemPower:true,dc:15},
  }))];
}
export const wandPool=()=>({[wandResource]:{name:'Wand of Fear charges',current:7,maximum:7,rest:'dawn',recharge:'1d6+1'}});
