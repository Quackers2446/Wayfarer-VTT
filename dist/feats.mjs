// Combat feats (2014 PHB) and the bonus-action weapon strikes that come with attacking.
// Pure helpers: combat.mjs owns the turn budget and decides when these apply.
import {catalogWeapon,weaponProperties} from './weapon-properties.mjs';

const normalize = value => String(value ?? '').split('|')[0].replace(/\s*\([^)]*\)/g,'').trim().toLowerCase();

export function hasFeat(actor,name) {
  const rules = actor?.classRules;
  if (!actor || actor.wildShape || rules?.edition === '2024') return false;
  const wanted = normalize(name);
  return (actor.feats ?? rules?.feats ?? []).some(feat => normalize(feat) === wanted);
}

const style = (actor,name) => Boolean(actor?.classRules?.traits?.includes(name));
export const isMelee = weapon => Boolean(weapon) && !weapon.normalRange && !weapon.spellAttack;
// The catalog names the weapon's properties; the printed name covers the moments before it has loaded.
const named = (weapon,pattern) => pattern.test(normalize(weapon?.baseWeapon ?? weapon?.name));
export const isHeavy = weapon => Boolean(weapon?.heavy || catalogWeapon(weapon)?.property?.includes('H') ||
  named(weapon,/\b(greataxe|greatsword|maul|glaive|halberd|pike|heavy crossbow|longbow)\b/));
export const isLight = weapon => Boolean(weaponProperties(weapon).light ||
  named(weapon,/\b(shortsword|dagger|scimitar|handaxe|light hammer|sickle|club|hand crossbow)\b/) && !named(weapon,/greatclub/));
export const isPolearm = weapon => isMelee(weapon) && named(weapon,/\b(glaive|halberd|quarterstaff|spear)\b/);
export const isRangedWeapon = weapon => Boolean(weapon?.normalRange && (weaponProperties(weapon).rangedWeapon ||
  named(weapon,/\b(shortbow|longbow|crossbow|sling|blowgun)\b/)));

/** The −5 to hit / +10 damage trade, when the toggle is on and this weapon qualifies. */
export function powerAttack(actor,weapon) {
  if (!actor?.powerAttackArmed || !weapon || weapon.spellAttack) return '';
  if (hasFeat(actor,'Great Weapon Master') && isMelee(weapon) && isHeavy(weapon)) return 'Great Weapon Master';
  if (hasFeat(actor,'Sharpshooter') && isRangedWeapon(weapon)) return 'Sharpshooter';
  return '';
}

export const luckLeft = actor => hasFeat(actor,'Lucky') ? Math.max(0,3-(actor.luckSpent ?? 0)) : 0;

const sameWeapon = weapon => weapon.equipmentId ?? weapon.name;
export const strikeKey = sameWeapon;

/** The ability modifier already baked into a weapon's damage formula. */
function damageAbility(actor,weapon) {
  const str = actor.ability?.str ?? 0, dex = actor.ability?.dex ?? 0;
  return weaponProperties(weapon).finesse ? Math.max(str,dex) : str;
}

const carriesTwo = (actor,weapon) => (actor.items ?? []).some(item => normalize(item.name) === normalize(weapon.name) && (item.quantity ?? 1) >= 2);

/**
 * Extra attacks a creature may make with its bonus action right now.
 * `budget` is the turn view; its flags are set by the Attack action.
 */
export function bonusStrikeWeapons(actor,budget,attacks) {
  if (!budget?.round || budget.bonusUsed || actor.wildShape) return [];
  const out = [];
  const melee = attacks.filter(weapon => isMelee(weapon) && !weapon.unarmed && Number.isFinite(weapon.bonus));
  if (budget.bonusAttack === 'gwm') {
    for (const weapon of melee) out.push({...weapon,name:'Great Weapon Master · '+weapon.name,baseStrike:weapon.name,bonusAttack:'gwm'});
  }
  if (budget.lightStrike) {
    for (const weapon of melee) {
      if (!isLight(weapon)) continue;
      if (sameWeapon(weapon) === budget.lightStrike && !weapon.pair && !carriesTwo(actor,weapon)) continue;
      const modifier = damageAbility(actor,weapon);
      // Without the fighting style the off hand adds no ability bonus to damage (a penalty still applies).
      const damage = !style(actor,'Two-Weapon Fighting') && modifier > 0 ? weapon.damage+'-'+modifier : weapon.damage;
      out.push({...weapon,damage,name:'Off hand · '+weapon.name,baseStrike:weapon.name,bonusAttack:'offhand'});
    }
  }
  if (budget.polearmStrike && hasFeat(actor,'Polearm Master')) {
    const weapon = melee.find(entry => entry.name === budget.polearmStrike && isPolearm(entry));
    if (weapon) {
      const modifier = damageAbility(actor,weapon);
      out.push({...weapon,name:'Butt end · '+weapon.name,baseStrike:weapon.name,bonusAttack:'polearm',baseWeapon:undefined,baseName:undefined,
        damage:'1d4'+(modifier >= 0 ? '+' : '')+modifier,type:'bludgeoning',thrown:undefined});
    }
  }
  return out;
}
