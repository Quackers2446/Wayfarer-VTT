import {matchWeapon,ruleKey} from './rules-library.mjs';
export function catalogWeapon(attack) {
 const name=ruleKey(attack.name);
 const alias=/\bnaginata\b/.test(name) ? 'Glaive' : /^vernal\s*bloom\b/.test(name) || /^verdant bloom\b/.test(name) ? 'Longbow' : '';
 return matchWeapon(attack.baseWeapon||attack.baseName||alias||attack.name);
}

export function monkWeapon(attack,weapon=catalogWeapon(attack),dedicatedWeapon) {
 return Boolean(attack.unarmed || /^unarmed strike\b/i.test(attack.name) || weapon && (
  dedicatedWeapon && ruleKey(weapon.name)===ruleKey(dedicatedWeapon) ||
  weapon.type==='M' && !weapon.property?.some(property=>property==='H'||property==='2H') &&
  (weapon.weaponCategory==='simple'||weapon.name==='Shortsword')
 ));
}

export function weaponProperties(attack){
 const weapon=catalogWeapon(attack),manual=attack.weaponPropertiesEdited;
 const notes=String(attack.note??attack.name??'');
 return {...attack,baseName:weapon?.name??attack.baseName,
  finesse:manual?Boolean(attack.finesse):Boolean(attack.finesse||weapon?.property?.includes('F')||/^hestias fury\b/.test(ruleKey(attack.name))||/\bfinesse\b/i.test(notes)&&!/(?:not|no|without) finesse/i.test(notes)),
  rangedWeapon:manual?Boolean(attack.rangedWeapon):Boolean(attack.rangedWeapon||weapon?.type==='R'),
  twoHanded:Boolean(attack.twoHanded||weapon?.property?.includes('2H')),
  versatile:Boolean(attack.versatile||weapon?.property?.includes('V')),
  light:Boolean(attack.light||weapon?.property?.includes('L')),
  ...(weapon?.type==='R'&&!attack.normalRange?{normalRange:Number(weapon.range?.split('/')[0]),longRange:Number(weapon.range?.split('/')[1]??weapon.range?.split('/')[0])}:{}),
 };
}
/**
 * Resolve the "Weapon kind" choice from the action editor into the fields stored on an attack.
 * - Empty kind ("Non-weapon action") clears the kind (explicit null so sheet merges drop a stale one).
 * - A kind outside the catalog is a custom weapon: only baseWeapon is written.
 * - A catalog kind writes baseWeapon + rangedWeapon, and the ranges when the kind changed or the
 *   attack has none (custom ranges on an unchanged kind are preserved).
 * Returns fields to merge into the saved attack.
 */
export function weaponKindFields(kind, attack, properties) {
 const fields = {};
 if (!kind || kind === '__loading__') { fields.baseWeapon = null; return fields; }
 const record = matchWeapon(kind);
 fields.baseWeapon = record ? record.name : kind;
 fields.rangedWeapon = record ? record.type === 'R' : properties.rangedWeapon;
 if (record && record.name !== properties.baseName) {
  // New kind: the ranges come from the weapon. A melee kind clears any range the old kind left
  // behind — normalRange is what makes an attack ranged in combat. (Thrown ranges stay in the
  // separate `thrown` field, as in encounters.mjs.)
  const rangeParts = record.type === 'R' ? String(record.range || '').split('/') : [''];
  if (rangeParts[0]) { fields.normalRange = Number(rangeParts[0]); fields.longRange = Number(rangeParts[1] ?? rangeParts[0]); }
  else { fields.normalRange = undefined; fields.longRange = undefined; }
 } else if (record?.type === 'R' && attack.normalRange == null) {
  // Same kind without stored ranges: hydrate them from the catalog.
  const rangeParts = String(record.range || '').split('/');
  if (rangeParts[0]) { fields.normalRange = Number(rangeParts[0]); fields.longRange = Number(rangeParts[1] ?? rangeParts[0]); }
 }
 return fields;
}
