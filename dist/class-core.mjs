// Pure class-feature helpers shared by combat.mjs and class-abilities.mjs. Nothing here imports combat.mjs, so combat can
// ask "is this creature raging?" without a cycle. State lives on the actor (`conditions`, `resources`, `smiteWindow`).

export const RAGE = "Raging";
export const RECKLESS = "Reckless Attack";
export const PHYSICAL_TYPES = ["bludgeoning","piercing","slashing"];
export const RAGE_SECONDS = 60;
export const SMITE_MAX_DICE = 5;

export const hasClassTrait = (actor,name) => actor?.classRules?.edition === "2014" && Boolean(actor.classRules.traits?.includes(name));
export const levelOf = (actor,name) => actor?.classRules?.levels?.[name] ?? 0;
export const hasLongDeathFeature = (actor,name) => actor.classRules?.traits?.includes("Way of the Long Death") &&
  actor.classRules.traits.includes(name);
export const longDeathResource = actor => actor.classRules?.edition==="2024" ? "focus-points" : "ki";
export const bolsteringMagicPool = proficiency => ({name:'Bolstering Magic',maximum:proficiency,rest:'long'});

export const rageEntry = (actor) => actor?.conditions?.find((entry) => entry.name === RAGE);
export const isRaging = (actor) => Boolean(rageEntry(actor));
export const recklessEntry = (actor) => actor?.conditions?.find((entry) => entry.name === RECKLESS);

/** Mechanical mods a Rage carries: physical resistance and Strength-save advantage. */
export const rageMods = actor => ({resist:[...PHYSICAL_TYPES,
  // A bear totem shrugs off everything but the mind.
  ...(hasClassTrait(actor,'Totem Spirit: Bear') ? ['acid','cold','fire','force','lightning','necrotic','poison','radiant','thunder'] : [])],save:{str:"adv"}});

export function rageDamageBonus(actor) {
  const damage = actor?.classRules?.rageDamage;
  return damage?.type === "bonus" && Number.isFinite(damage.value) ? damage.value : 0;
}

/** Rage and Reckless Attack key off weapon attacks made with Strength: melee, or a thrown melee weapon. Finesse picks the higher score. */
export function usesStrength(actor,weapon) {
  if (!weapon || weapon.spellAttack) return false;
  if (weapon.rangedWeapon) return false;
  if ((weapon.finesse || actor.classRules?.unarmoredMonk && (weapon.monkWeapon || weapon.unarmed)) && (actor.ability?.dex ?? 0) > (actor.ability?.str ?? 0)) return false;
  return true;
}

/** Brutal Critical: extra weapon dice on a melee critical. Traits read "Brutal Critical (2 dice)". */
export function brutalCriticalDice(actor) {
  let dice = 0;
  for (const name of actor?.classRules?.traits ?? []) {
    const match = /^Brutal Critical \((\d+) di(?:e|ce)\)$/.exec(name);
    if (match) dice = Math.max(dice,Number(match[1]));
  }
  return actor?.classRules?.edition === "2014" ? dice : 0;
}

/** Largest die in a damage expression, for Brutal Critical and Divine Smite style riders. */
export function weaponDieFaces(expression) {
  const faces = [...String(expression ?? "").matchAll(/\d*d(\d+)/gi)].map((match) => Number(match[1]));
  return faces.length ? Math.max(...faces) : 0;
}

/** True when the Rage should lapse at the end of this creature's turn. Persistent Rage lifts the upkeep rule. */
export function rageLapses(actor,entry) {
  if (!entry || hasClassTrait(actor,"Persistent Rage")) return false;
  return !entry.attacked && !entry.hurt;
}

/** Divine Smite damage dice: 2d8 for a 1st-level slot, +1d8 per slot level above 1st (max 5d8), +1d8 against undead or fiends. */
export function smiteDice(rank,target) {
  const base = Math.min(SMITE_MAX_DICE,1+Math.max(1,rank));
  const extra = ["undead","fiend"].includes(String(target?.creatureType ?? "").toLowerCase()) ? 1 : 0;
  return Math.min(6,base+extra);
}

const NUMBER = /^-?\d+$/;
export const wholeNumber = (value) => (typeof value === "number" || NUMBER.test(String(value ?? "").trim())) && Number.isInteger(Number(value)) ? Number(value) : NaN;

/** Spell slot cost in sorcery points to create a slot (Font of Magic, PHB). */
export const SLOT_COSTS = {1:2,2:3,3:5,4:6,5:7};

/** Arcane Recovery: up to half Wizard level (rounded up) in combined slot levels, none above 5th. */
export const arcaneRecoveryBudget = (actor) => Math.ceil(levelOf(actor,"Wizard")/2)+Math.max(0,
  ...(actor.items ?? []).filter(item=>(item.quantity ?? 1)>0).map(item=>Number(item.arcaneRecoveryBonus) || 0));

/** Challenge ratings are stored as numbers, strings ("1/2") or {cr}. */
export function challengeRating(actor) {
  const raw = actor?.cr?.cr ?? actor?.cr;
  if (typeof raw === "number") return raw;
  const text = String(raw ?? "").trim();
  if (/^\d+\/\d+$/.test(text)) { const [top,bottom] = text.split("/").map(Number); return top/bottom; }
  const number = Number(text);
  return Number.isFinite(number) && text !== "" ? number : null;
}

/** Cleric Destroy Undead: the highest CR a failed Turn Undead destroys outright. */
export function destroyUndeadCR(actor) {
  const level = levelOf(actor,"Cleric");
  if (!hasClassTrait(actor,"Destroy Undead (CR 1/2)") && level < 5) return null;
  return level >= 17 ? 4 : level >= 14 ? 3 : level >= 11 ? 2 : level >= 8 ? 1 : level >= 5 ? .5 : null;
}


const maneuvers = [
  {id:"precision",name:"Precision Attack"},{id:"trip",name:"Trip Attack"},{id:"pushing",name:"Pushing Attack"},
  {id:"menacing",name:"Menacing Attack"},{id:"goading",name:"Goading Attack"},
];
export const maneuverDC = actor => 8+(actor.proficiency ?? 2)+Math.max(actor.ability.str ?? 0,actor.ability.dex ?? 0);
export const superiorityFaces = actor => levelOf(actor,"Fighter") >= 18 ? 12 : levelOf(actor,"Fighter") >= 10 ? 10 : 8;
export function superiorityResource(level) {
  return {name:"Superiority Dice",maximum:level >= 15 ? 6 : level >= 7 ? 5 : 4,rest:"short"};
}
export function weaponManeuvers(actor) {
  return actor.resources?.["superiority-dice"]?.current > 0
    ? maneuvers.filter(({name}) => hasClassTrait(actor,name))
    : [];
}


export const astralBodyActive = actor => Boolean(actor.astralBody && actor.astralArms && actor.astralVisage);
export const awakenedAstral = actor => Boolean(actor.astralAwakened && astralBodyActive(actor));
export const isAstralArm = weapon => /^Astral Arms(?: \(|$)/.test(weapon?.name ?? "");


export const reactionManeuvers = [
  {id:"parry",name:"Parry",description:"Spend a superiority die and your reaction to reduce incoming melee attack damage by the die plus Dexterity."},
  {id:"riposte",name:"Riposte",description:"Spend a superiority die and your reaction to strike after a melee attack misses you. Add the die to damage on a hit."},
  {id:"brace",name:"Brace",description:"Spend a superiority die and your reaction to strike a visible enemy entering your melee weapon’s reach. Add the die to damage on a hit."},
];
