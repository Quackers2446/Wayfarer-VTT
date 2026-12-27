// What the sheet's utility spells change outside their own effect blocks. Pure reads of the battle state: no DOM,
// and no import of the combat engine, so anything may ask.
const under=(actor,reference)=>actor?.conditions?.find(entry=>entry.spell===reference);

/** Mage Hand: doors, levers, chests and loose loot can be worked from this far while the hand lasts. */
export const MAGE_HAND_FT=30;
export const hasMageHand=actor=>Boolean(under(actor,'phb|mage hand'));
export const interactReach=(actor,feet=5)=>hasMageHand(actor)?Math.max(feet,MAGE_HAND_FT):feet;

/** Comprehend Languages: one listener on their feet is enough for the party to follow what is said. */
export const comprehends=battle=>battle.actors.some(actor=>actor.side==='party'&&!actor.dead&&actor.hp>0&&under(actor,'phb|comprehend languages'));

/** Disguise Self: the faces that can be worn, each a sprite the board already has. */
export const DISGUISES=[
  {id:'stranger',label:'Hooded stranger',sprite:'necromancer'},
  {id:'guard',label:'Armoured guard',sprite:'knight_m'},
  {id:'dwarf',label:'Dwarf',sprite:'dwarf_m'},
  {id:'orc',label:'Orc raider',sprite:'orc_warrior'},
  {id:'skeleton',label:'Skeleton',sprite:'skelet'},
];
export const disguiseSprite=actor=>DISGUISES.find(entry=>entry.id===under(actor,'phb|disguise self')?.disguise)?.sprite;

/** Enlarge/Reduce: how large the creature stands, and the d4 its weapons gain (+1) or lose (-1). */
export const sizeShift=actor=>under(actor,'phb|enlarge reduce')?.sizeShift??0;

/** Darkvision, lent by the spell of that name. */
export const spellDarkvision=actor=>under(actor,'phb|darkvision')?60:0;

/** Beacon of Hope: healing restores the most its dice can. */
export const hopeful=actor=>Boolean(under(actor,'phb|beacon of hope'));

/** Conjured forces that nothing can strike. */
export const UNTOUCHABLE=['phb|tensers floating disk','phb|mordenkainens faithful hound','phb|grasping vine'];

/** The kinds of creature Dispel Evil and Good turns aside and can send home. */
export const DISMISSIBLE=['aberration','celestial','elemental','fey','fiend','undead'];
export const dispelsEvil=(attacker,target)=>Boolean(under(target,'phb|dispel evil and good'))&&DISMISSIBLE.includes(attacker?.creatureType);

/** Antilife Shell: a living creature outside cannot step in; one already inside may move about or leave. */
export function barredByShell(zone,actor,cell,covered){
  if(!zone.rule?.barsLiving||actor.id===zone.caster||['undead','construct'].includes(actor.creatureType))return false;
  return Boolean(zone.cells?.includes(cell))&&!(actor.x!=null&&covered.some(key=>zone.cells.includes(key)));
}

/** Tenser's Floating Disk is a plane of force: it trails its caster, takes no turn and cannot be hit. */
export const isFloatingDisk=actor=>actor?.summonSpell==='phb|tensers floating disk';

/** The d20 Illusory Armor asks of an attacker is made once; this is the entry that remembers how it went. */
export const illusoryArmor=actor=>under(actor,'hb|illusory armor');
