import {matchSpell, ruleKey} from "./rules-library.mjs";
import {catalogWeapon, monkWeapon, weaponProperties} from "./weapon-properties.mjs";
import {equipmentMonk} from "./equipment.mjs";

export function abilityModifiers(character) {
  return Object.fromEntries((character.abilities ?? []).map(({abbr,score,modifier}) =>
    [abbr.toLowerCase(),modifier ?? (Number.isFinite(score) ? Math.floor((score-10)/2) : null)]));
}

export function proficiencyFor(level) {
  return Number.isInteger(level) && level >= 1 && level <= 20 ? 2 + Math.floor((level-1)/4) : null;
}

export function attackContext(character) {
  return {
    modifiers:abilityModifiers(character),
    proficiency:character.proficiency ?? proficiencyFor(character.level),
    casting:typeof character.spellcastingAbility === "number" ? character.spellcastingAbility :
      String(character.spellcastingAbility ?? "").slice(0,3).toLowerCase(),
    monk:Boolean(character.classRules?.unarmoredMonk),
    dedicatedWeapon:character.classRules?.dedicatedWeapon,
    training:character.rulesDetails?.weapons ?? [],
    martialDie:character.classRules?.unarmoredMonk ? character.classRules.martialDie : null,
    archery:Boolean(character.classRules?.traits?.includes("Archery")),
  };
}

function modifierFor(context, ability) {
  if (ability === "best") {
    const values = ["str","dex"].map(key => context.modifiers[key]).filter(Number.isFinite);
    return values.length ? Math.max(...values) : null;
  }
  if (ability === "spell") {
    return typeof context.casting === "number" ? context.casting : context.modifiers[context.casting];
  }
  return context.modifiers[ability];
}

function attackAbility(attack, context, bonus, damage) {
  if (attack.attackAbility && attack.attackAbility !== "auto") return attack.attackAbility;
  const properties = weaponProperties(attack);
  const weapon = catalogWeapon(attack);
  const explicitWeapon = attack.autoWeapon || attack.baseWeapon || attack.baseName || properties.finesse || properties.rangedWeapon;
  const unarmed = /^unarmed strike\b/i.test(attack.name);
  if (!explicitWeapon && !weapon && matchSpell(attack.name)) return "spell";
  if (properties.finesse || context.monk && monkWeapon(attack,weapon,context.dedicatedWeapon)) return "best";
  if (properties.rangedWeapon) return "dex";
  if (weapon || explicitWeapon || unarmed) return "str";
  // For a custom name with no weapon metadata, require both the imported hit and damage formulas to agree.
  if (damage && Number.isFinite(context.proficiency) && Number.isFinite(bonus)) {
    const flat = Number((damage[2] ?? "").replace(/\s/g,""));
    const matching = ["str","dex"].filter(key => flat === context.modifiers[key] && bonus === flat + context.proficiency);
    if (matching.length === 1) return matching[0];
  }
  return "fixed";
}

export function scaleAttack(attack, original, current) {
  const from = attack.attackBaseline ?? original;
  const bonus = /^[+-]?\d+$/.test(String(attack.bonus ?? "")) ? Number(attack.bonus) : null;
  const damage = String(attack.damage ?? "").match(/^(\d*d\d+)(\s*[+-]\s*\d+(?![\dd]))?(.*)$/i);
  const previousAbility = attackAbility(attack,from,bonus,damage);
  const currentAbility = attackAbility(attack,current,bonus,damage);
  const ability = currentAbility === "fixed" ? previousAbility : currentAbility;
  let previousModifier = modifierFor(from,previousAbility);
  const modifier = modifierFor(current,ability);
  const weapon = catalogWeapon(attack);
  const enhancement = attack.enhancement ?? Number(attack.name?.match(/\+([123])\b/)?.[1] ?? 0);
  if (attack.autoWeapon && ability !== "fixed" && Number.isFinite(modifier)) {
    const category = weapon?.weaponCategory ?? "";
    const trained = current.training?.map(ruleKey).some(key =>
      key === ruleKey(weapon?.name) || key === ruleKey(weapon?.name)+"s" ||
      Boolean(category && [category,category+" weapon",category+" weapons"].includes(key)));
    const proficient = attack.attackProficient ?? (trained || current.monk && weapon?.name === "Shortsword" || previousAbility === "spell" ||
      /^unarmed strike\b/i.test(attack.name));
    const base = attack.weaponDice || weapon?.dmg1;
    const die = Number(base?.match(/^1d(\d+)$/i)?.[1]);
    const formula = current.monk && monkWeapon(attack,weapon,current.dedicatedWeapon) && current.martialDie > die
      ? "1d"+current.martialDie : base;
    const type = attack.damageType || {S:"slashing",P:"piercing",B:"bludgeoning"}[weapon?.dmgType];
    const flat = modifier + enhancement;
    const archeryIncluded = bonus == null && current.archery && weaponProperties(attack).rangedWeapon;
    return {...attack,archeryIncluded,bonus:bonus ?? (flat + (proficient ? current.proficiency ?? 0 : 0) + (archeryIncluded ? 2 : 0)),
      damage:attack.damage || (formula ? formula+(flat > 0 ? "+"+flat : flat < 0 ? flat : "")+(type ? " "+type : "") : "")};
  }
  const importedFlat = damage ? Number((damage[2] ?? "").replace(/\s/g,"")) : null;
  const oldStrength = from.modifiers.str;
  if (!attack.attackBaseline && previousAbility === "best" && oldStrength < previousModifier &&
      importedFlat === oldStrength+enhancement && bonus === importedFlat+(from.proficiency ?? 0)) {
    previousModifier = oldStrength;
  }
  if (!Number.isFinite(previousModifier) || !Number.isFinite(modifier)) return attack;
  const abilityDelta = modifier - previousModifier;
  const proficient = attack.attackProficient ?? (ability === "spell" || bonus !== previousModifier + enhancement);
  const proficiencyDelta = !proficient || !Number.isFinite(from.proficiency) || !Number.isFinite(current.proficiency)
    ? 0 : current.proficiency - from.proficiency;
  const result = {...attack};
  if (bonus != null && abilityDelta + proficiencyDelta) result.bonus = bonus + abilityDelta + proficiencyDelta;
  if (abilityDelta && ability !== "spell" && damage) {
    const [, dice, flat, tail] = damage;
    const total = Number((flat ?? "").replace(/\s/g,"")) + abilityDelta;
    result.damage = dice + (total > 0 ? "+" + total : total < 0 ? total : "") + tail;
  }
  return result;
}

// Older room tokens carry resolved totals. Correct an identifiable Strength-based
// Monk weapon when loading its action or rolling it, even without the source sheet.
export function martialArtsWeapon(actor,weapon) {
  if (!equipmentMonk(actor) || weapon.attackAbility && weapon.attackAbility !== "auto" ||
      weapon.bonusOverride || weapon.damageOverride || weapon.spellAttack ||
      !(weapon.monkWeapon || monkWeapon(weapon,undefined,actor.classRules.dedicatedWeapon))) return weapon;
  const context = {modifiers:actor.ability ?? {},proficiency:actor.proficiency,monk:true,
    dedicatedWeapon:actor.classRules.dedicatedWeapon};
  return {...scaleAttack(weapon,context,context),monkWeapon:true};
}
