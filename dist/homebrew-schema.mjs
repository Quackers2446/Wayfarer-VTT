// Validation-only homebrew pack schema. No code execution from imported JSON.
import {formulaValid, damageTypes, ruleKey} from './spell-rule-schema.mjs';

export const homebrewVersion = 1;
export const homebrewSizes = ['T', 'S', 'M', 'L', 'H', 'G'];
export const homebrewCreatureTypes = [
  'aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey',
  'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead',
];
export const homebrewItemKinds = ['gear', 'weapon', 'potion'];
export const homebrewRests = ['short', 'long'];
export const homebrewSpeciesEditions = ['both', '2014', '2024'];
export const homebrewAbilities = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const speciesLists = ['aliases', 'languages', 'skills', 'tools', 'weapons', 'resistances'];

const object = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const range = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const int = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const text = (value, max) => typeof value === 'string' && value.trim() && value.length <= max;
const optionalText = (value, max) => value == null || value === '' || (typeof value === 'string' && value.length <= max);

export const homebrewId = (name) => 'hb|' + ruleKey(name);

export const magicRarities = [['common','Common'],['uncommon','Uncommon'],['rare','Rare'],['veryRare','Very rare'],['legendary','Legendary']];
export const magicSlots = [['ring','Ring'],['head','Head'],['cloak','Cloak'],['gloves','Hands'],['boots','Feet']];
// [field, label, least, most] for the numbers a magic item can set.
export const magicNumbers = [['ac','Armor Class bonus',1,3],['saves','Saving throw bonus',1,3],['spellAttack','Spell attack bonus',1,3],
  ['spellDC','Spell save DC bonus',1,3],['str','Sets Strength to',3,30],['con','Sets Constitution to',3,30],
  ['darkvision','Darkvision (ft)',5,120],['speed','Walking speed bonus (ft)',5,60],['fly','Flying speed (ft)',5,120]];
export const magicFlags = [['stealth','Advantage on Stealth'],['perception','Advantage on Perception'],
  ['spellSaves','Advantage on saves against spells'],['critImmune','Critical hits become normal hits']];

function magicProblems(item) {
  const magic = item.magic, problems = [];
  if (!object(magic)) return ['Magic item details are invalid.'];
  if (!magicRarities.some(([id]) => id === magic.rarity)) problems.push('Choose a rarity for the magic item.');
  if (magic.slot && !magicSlots.some(([id]) => id === magic.slot)) problems.push('Choose a valid place to wear it.');
  for (const [key, label, least, most] of magicNumbers) {
    if (magic[key] != null && !int(magic[key], least, most)) problems.push(label + ' must be ' + least + '–' + most + '.');
  }
  if (magic.resist != null && (!Array.isArray(magic.resist) || magic.resist.some(type => !damageTypes.includes(type)))) {
    problems.push('Choose valid damage resistances.');
  }
  if (magic.charges != null && !int(magic.charges, 1, 50)) problems.push('Charges must be 1–50.');
  if (magic.recharge && !/^([1-9]\d?|\d{0,2}d(3|4|6|8|10|12|20)(\+\d{1,2})?)$/.test(magic.recharge)) problems.push('Charges return as a number or dice such as 1d6+1.');
  return problems;
}

/** The fields a magic item carries onto a sheet, in the shape wondrous-items.mjs reads. */
function magicSheetFields(item) {
  const magic = item.magic, effects = {}, bonuses = {}, score = {};
  for (const key of ['ac','saves','spellAttack','spellDC']) if (magic[key]) bonuses[key] = magic[key];
  for (const key of ['str','con']) if (magic[key]) score[key] = magic[key];
  if (Object.keys(score).length) effects.score = score;
  if (magic.darkvision) effects.darkvision = magic.darkvision;
  if (magic.speed) effects.speedBonus = magic.speed;
  if (magic.fly) effects.fly = magic.fly;
  if (magic.critImmune) effects.critImmune = true;
  if (magic.resist?.length) effects.resist = [...magic.resist];
  const advantage = [magic.stealth && 'stealth', magic.perception && 'perception', magic.spellSaves && 'spell-saves'].filter(Boolean);
  if (advantage.length) effects.advantage = advantage;
  const charged = (item.spellGrants ?? []).filter(grant => grant.cost);
  if (magic.charges && charged.length) {
    effects.charges = {max: magic.charges, recharge: magic.recharge || String(magic.charges)};
    effects.spells = charged.map(grant => ({key: ruleKey(grant.name), name: grant.name, level: grant.level, cost: grant.cost,
      reference: grant.reference, castingAbility: grant.ability}));
  }
  return {magic: true, wondrous: item.id, rarity: magic.rarity, attunement: Boolean(magic.attunement),
    ...(magic.slot ? {slot: magic.slot} : {}), ...(Object.keys(bonuses).length ? {bonuses} : {}), effects};
}

function attackProblems(attack, label) {
  const problems = [];
  if (!object(attack)) return [label + ' is invalid.'];
  if (!text(attack.name, 80)) problems.push(label + ' needs a name.');
  if (!int(attack.bonus, -10, 40)) problems.push(label + ' needs an attack bonus from −10 to 40.');
  if (!formulaValid(String(attack.damage ?? ''))) problems.push(label + ' needs a damage formula such as 1d8+3.');
  if (!damageTypes.includes(attack.type)) problems.push(label + ' needs a damage type.');
  if (attack.reach != null && !int(attack.reach, 5, 30)) problems.push(label + ' reach must be 5–30 ft.');
  if (attack.normalRange != null && !int(attack.normalRange, 5, 600)) problems.push(label + ' range must be 5–600 ft.');
  if (attack.longRange != null && !int(attack.longRange, 5, 1200)) problems.push(label + ' long range must be 5–1200 ft.');
  return problems;
}

export function monsterProblems(monster) {
  const problems = [];
  if (!object(monster)) return ['Choose a creature.'];
  if (!text(monster.name, 120)) problems.push('Enter a creature name up to 120 characters.');
  if (typeof monster.id !== 'string' || monster.id !== homebrewId(monster.name) || monster.id.length > 180) {
    problems.push('Creature id must be hb| plus the normalized name.');
  }
  if (!homebrewSizes.includes(monster.size)) problems.push('Choose a creature size.');
  if (!homebrewCreatureTypes.includes(monster.creatureType)) problems.push('Choose a creature type.');
  if (!int(monster.ac, 1, 40)) problems.push('Armor Class must be 1–40.');
  if (!int(monster.hp, 1, 2000)) problems.push('Hit points must be 1–2000.');
  if (!int(monster.speed, 0, 120)) problems.push('Speed must be 0–120 ft.');
  for (const ability of ['str', 'dex', 'con', 'int', 'wis', 'cha']) {
    if (!int(monster[ability], 1, 30)) problems.push(ability.toUpperCase() + ' must be 1–30.');
  }
  if (monster.cr != null && !(typeof monster.cr === 'string' && monster.cr.length <= 12 || range(Number(monster.cr), 0, 30))) {
    problems.push('CR must be a short label such as 1/2 or 5.');
  }
  if (!Array.isArray(monster.attacks) || monster.attacks.length > 8) problems.push('Use up to 8 attacks.');
  else monster.attacks.forEach((attack, index) => problems.push(...attackProblems(attack, 'Attack ' + (index + 1))));
  if (!optionalText(monster.traits, 4000)) problems.push('Traits notes are limited to 4,000 characters.');
  if (!optionalText(monster.notes, 1000)) problems.push('Notes are limited to 1,000 characters.');
  if (monster.side != null && !['hostile', 'neutral'].includes(monster.side)) problems.push('Disposition must be hostile or neutral.');
  return [...new Set(problems)];
}

export function itemProblems(item) {
  const problems = [];
  if (!object(item)) return ['Choose an item.'];
  if (!text(item.name, 140)) problems.push('Enter an item name up to 140 characters.');
  if (typeof item.id !== 'string' || item.id !== homebrewId(item.name) || item.id.length > 180) {
    problems.push('Item id must be hb| plus the normalized name.');
  }
  if (!homebrewItemKinds.includes(item.kind)) problems.push('Choose gear, weapon, or potion.');
  if (item.weight != null && !range(item.weight, 0, 99999)) problems.push('Weight must be 0 or greater.');
  if (!optionalText(item.note, 2000)) problems.push('Notes are limited to 2,000 characters.');
  if (item.kind === 'potion') {
    if (!formulaValid(String(item.formula ?? ''))) problems.push('Potions need a healing formula such as 2d4+2.');
  }
  if (item.light != null && (!int(item.light.radius,5,120) || !/^#[a-f\d]{6}$/i.test(item.light.color))) problems.push('Light needs a radius of 5–120 ft and a hex color.');
  if (item.spellGrants != null) {
    if (!Array.isArray(item.spellGrants) || item.spellGrants.length > 4) problems.push('Use up to four spells per item.');
    else for (const grant of item.spellGrants) {
      if (!grant || !/^[a-z0-9]+\|[a-z0-9 ]{1,100}$/.test(grant.reference) || !int(grant.uses,0,20) ||
          !['short','long'].includes(grant.rest) || !['str','dex','con','int','wis','cha'].includes(grant.ability)) {
        problems.push('Each granted spell needs a spell reference, a casting ability, and uses from 0 to 20.');
      }
      if (grant?.cost && (!int(grant.cost,1,50) || !(item.magic?.charges >= grant.cost) || !text(grant.name,100) || !int(grant.level,0,9))) {
        problems.push('A spell that costs charges needs a magic item with at least that many charges, and a spell from the list.');
      }
    }
    if (Array.isArray(item.spellGrants) && new Set(item.spellGrants.map(grant=>grant?.reference)).size !== item.spellGrants.length) {
      problems.push('Choose each granted spell once.');
    }
  }
  if (item.magic != null) problems.push(...magicProblems(item));
  if (item.kind === 'weapon') {
    if (item.enhancement != null && !int(item.enhancement,0,3)) problems.push('Enhancement must be +0 through +3.');
    if (!optionalText(item.baseWeapon,80) || !optionalText(item.animation,100)) problems.push('Choose a valid base weapon and animation.');
    if (item.damageRiders != null && (!Array.isArray(item.damageRiders) || item.damageRiders.length > 4 ||
        item.damageRiders.some(rider => !rider || !formulaValid(rider.formula) || rider.type && !damageTypes.includes(rider.type) ||
          rider.natural != null && !int(rider.natural,2,20)))) problems.push('Each extra damage effect needs valid dice, a damage type, and an optional natural roll.');
    if (item.bonus != null && !int(item.bonus, -10, 40)) problems.push('Weapon attack bonus must be −10 to 40.');
    if ((!item.baseWeapon || item.damage) && !formulaValid(String(item.damage ?? ''))) problems.push('Choose a base weapon or enter a valid damage formula.');
    if ((!item.baseWeapon || item.damageType) && !damageTypes.includes(item.damageType)) problems.push('Choose a damage type for a custom weapon.');
    if (item.finesse != null && typeof item.finesse !== 'boolean') problems.push('Finesse must be a checkbox.');
    if (item.reach != null && !int(item.reach, 5, 30)) problems.push('Reach must be 5–30 ft.');
    if (item.normalRange != null && !int(item.normalRange, 5, 600)) problems.push('Range must be 5–600 ft.');
    if (item.longRange != null && (!int(item.longRange,5,1200) || item.longRange < (item.normalRange ?? 0))) {
      problems.push('Long range must be at least normal range and at most 1,200 ft.');
    }
  }
  if (item.kind === 'gear' && item.formula != null && item.formula !== '' && !formulaValid(String(item.formula))) {
    problems.push('Optional gear formula must be valid dice.');
  }
  return [...new Set(problems)];
}

export function featureProblems(feature) {
  const problems = [];
  if (!object(feature)) return ['Choose a feature.'];
  if (!text(feature.name, 120)) problems.push('Enter a feature name up to 120 characters.');
  if (typeof feature.id !== 'string' || feature.id !== homebrewId(feature.name) || feature.id.length > 180) {
    problems.push('Feature id must be hb| plus the normalized name.');
  }
  if (!optionalText(feature.className, 80)) problems.push('Class name is limited to 80 characters.');
  if (feature.level != null && !int(feature.level, 1, 20)) problems.push('Feature level must be 1–20.');
  if (!text(feature.description, 6000)) problems.push('Enter a feature description up to 6,000 characters.');
  const hasResource = Boolean(typeof feature.resourceName === 'string' ? feature.resourceName.trim() : feature.resourceName);
  if (hasResource) {
    if (!text(feature.resourceName, 80)) problems.push('Resource name is required when a pool is used.');
    if (!int(feature.resourceMax, 1, 99)) problems.push('Resource maximum must be 1–99.');
    if (!homebrewRests.includes(feature.resourceRest ?? 'long')) problems.push('Choose short or long rest for the resource.');
  } else if (feature.resourceMax != null) {
    // Optional pool: a bare rest default must not block save when no pool name/max is set.
    problems.push('Provide a resource name with its maximum and rest.');
  }
  return [...new Set(problems)];
}

export function blankMonster(name = 'Custom Creature') {
  return {
    id: homebrewId(name), name, size: 'M', creatureType: 'humanoid', ac: 12, hp: 11, speed: 30,
    str: 10, dex: 12, con: 11, int: 10, wis: 10, cha: 10, cr: '1/8',
    attacks: [{name: 'Club', bonus: 2, damage: '1d4', type: 'bludgeoning', reach: 5}],
    traits: '', notes: '', side: 'hostile',
  };
}

export function blankItem(name = 'Custom Item', kind = 'gear') {
  const item = {id: homebrewId(name), name, kind, weight: 0, note: ''};
  if (kind === 'potion') item.formula = '2d4+2';
  if (kind === 'weapon') Object.assign(item, {baseWeapon:'Longsword',enhancement:0});
  return item;
}

export function blankFeature(name = 'Custom Feature') {
  return {
    id: homebrewId(name), name, className: '', level: 1,
    description: 'Describe what this feature does at the table. Wayfarer treats homebrew features as manual rulings unless a resource pool is set.',
    resourceName: '', resourceMax: null, resourceRest: null,
  };
}

export function blankSpecies(name = 'Custom Species') {
  return {id: homebrewId(name), name, edition: 'both', size: 'M', creatureType: 'humanoid', speed: 30};
}

export const speciesVariantName = (species, variant) => variant.name.toLowerCase().includes(species.name.toLowerCase())
  ? variant.name : variant.name + ' ' + species.name;

function speciesDetailsProblems(entry, resolved = false) {
  const problems = [];
  if (!text(entry.name, resolved ? 161 : 80) || !ruleKey(entry.name)) problems.push('Enter a species or variant name up to 80 characters.');
  for (const field of speciesLists) {
    const values = entry[field];
    if (values != null && (!Array.isArray(values) || values.length > (resolved ? 40 : 20) ||
        values.some(value => !text(value, resolved ? 164 : 120) || (field === 'resistances' && !damageTypes.includes(value))))) {
      problems.push('Use up to 20 valid entries for ' + field + '.');
    }
  }
  const bonuses = entry.abilityBonuses;
  if (bonuses != null && (!object(bonuses) ||
      Object.entries(bonuses).some(([ability, value]) => !homebrewAbilities.includes(ability) || !int(value, 0, 3)))) {
    problems.push('Species ability increases must be from 0 to 3.');
  }
  if (entry.traits != null && (!Array.isArray(entry.traits) || entry.traits.length > (resolved ? 24 : 12) ||
      entry.traits.some(trait => !object(trait) || !text(trait.name, 80) || !text(trait.description, 1200)))) {
    problems.push('Use up to 12 named traits, with descriptions up to 1,200 characters each.');
  }
  return problems;
}

export function speciesProblems(species, {resolved = false} = {}) {
  if (!object(species)) return ['Choose a species.'];
  const problems = speciesDetailsProblems(species, resolved);
  if (species.id !== homebrewId(species.name)) problems.push('Species id must be hb| plus the normalized name.');
  if (!homebrewSpeciesEditions.includes(species.edition)) problems.push('Choose a rules edition for the species.');
  if (!homebrewSizes.includes(species.size)) problems.push('Choose a species size.');
  if (!homebrewCreatureTypes.includes(species.creatureType ?? 'humanoid')) problems.push('Choose a creature type.');
  if (!int(species.speed, 0, 120)) problems.push('Walking speed must be 0–120 ft.');
  for (const [key, label] of [['flySpeed', 'Flying speed'], ['swimSpeed', 'Swimming speed'], ['darkvision', 'Darkvision']]) {
    if (species[key] != null && !int(species[key], 0, 300)) problems.push(label + ' must be 0–300 ft.');
  }
  if (species.variants != null) {
    if (!Array.isArray(species.variants) || species.variants.length > 8 || species.variants.some(variant => !object(variant))) {
      problems.push('Use up to 8 species variants.');
    } else {
      for (const variant of species.variants) problems.push(...speciesDetailsProblems(variant));
      const names = species.variants.map(variant => ruleKey(typeof variant.name === 'string' && typeof species.name === 'string'
        ? speciesVariantName(species, variant) : variant.name));
      if (new Set([ruleKey(species.name), ...names]).size !== species.variants.length + 1) {
        problems.push('Give each variant a distinct name.');
      }
    }
  }
  return [...new Set(problems)];
}

export function monsterStatBlock(monster) {
  const problems = monsterProblems(monster);
  if (problems.length) throw Error(problems.join(' '));
  return {
    name: monster.name,
    source: 'HB',
    size: [monster.size],
    type: monster.creatureType,
    ac: [monster.ac],
    hp: {average: monster.hp},
    speed: {walk: monster.speed},
    str: monster.str, dex: monster.dex, con: monster.con,
    int: monster.int, wis: monster.wis, cha: monster.cha,
    cr: monster.cr ?? null,
    attacks: monster.attacks.map((attack) => ({
      name: attack.name,
      bonus: attack.bonus,
      damage: attack.damage,
      type: attack.type,
      reach: attack.reach ?? 5,
      ...(attack.normalRange ? {normalRange: attack.normalRange, longRange: attack.longRange ?? attack.normalRange} : {}),
    })),
    trait: monster.traits?.trim()
      ? [{name: 'Homebrew notes', entries: [monster.traits.trim()]}]
      : [],
    hasToken: false,
    homebrew: true,
  };
}

export function itemToSheetEntry(item, quantity = 1) {
  const problems = itemProblems(item);
  if (problems.length) throw Error(problems.join(' '));
  const entry = {
    name: item.name,
    quantity,
    weight: item.weight ?? null,
    note: item.note ?? '',
    homebrewId: item.id,
    kind: item.kind,
    ...(item.spellGrants?.some(grant=>!grant.cost) ? {spellGrants:structuredClone(item.spellGrants.filter(grant=>!grant.cost))} : {}),
    ...(item.light ? {light:{...item.light}} : {}),
    ...(item.magic ? magicSheetFields(item) : {}),
  };
  if (item.kind === 'potion' || item.formula) entry.formula = item.formula;
  if (item.kind === 'weapon') Object.assign(entry,itemToAttack(item),{weapon:true});
  return entry;
}

export function itemToAttack(item) {
  if (item.kind !== 'weapon') return null;
  const problems = itemProblems(item);
  if (problems.length) throw Error(problems.join(' '));
  const autoWeapon = Boolean(item.baseWeapon || item.enhancement != null || item.bonus == null);
  return {
    name:item.name,homebrewId:item.id,baseWeapon:item.baseWeapon,autoWeapon,
    bonus:item.bonus ?? null,bonusOverride:item.bonus != null,
    damage:autoWeapon ? '' : item.damage + (item.damageType ? ' ' + item.damageType : ''),
    ...(autoWeapon ? {weaponDice:item.damage,damageType:item.damageType} : {}),
    finesse:item.finesse,note:item.note ?? '',
    weaponPropertiesEdited:!item.baseWeapon,
    rangedWeapon:item.normalRange ? true : undefined,reach:item.reach,
    ...(item.normalRange ? {normalRange:item.normalRange,longRange:item.longRange ?? item.normalRange} : {}),
    enhancement:item.enhancement,damageRiders:structuredClone(item.damageRiders ?? []),animation:item.animation,
    magical:Boolean(item.enhancement || item.damageRiders?.length || item.spellGrants?.length || item.magic),
  };
}

export function featureToSheetEntry(feature) {
  const problems = featureProblems(feature);
  if (problems.length) throw Error(problems.join(' '));
  const entry = {
    id: feature.id,
    name: feature.name,
    className: feature.className || '',
    level: feature.level ?? null,
    description: feature.description,
    manual: true,
  };
  if (feature.resourceName) {
    entry.resource = {
      name: feature.resourceName,
      maximum: feature.resourceMax,
      current: feature.resourceMax,
      rest: feature.resourceRest ?? 'long',
    };
  }
  return entry;
}

export function packProblems(pack) {
  if (!object(pack)) return ['Choose a homebrew JSON pack.'];
  if (pack.version !== homebrewVersion) return ['Unsupported homebrew pack version.'];
  const problems = [];
  for (const [kind, validate] of [
    ['monsters', monsterProblems],
    ['items', itemProblems],
    ['features', featureProblems],
    ['species', speciesProblems],
  ]) {
    const group = pack[kind];
    if (group == null) continue;
    if (!object(group) || Object.keys(group).length > 200) {
      problems.push('Use up to 200 ' + kind + '.');
      continue;
    }
    for (const [id, entry] of Object.entries(group)) {
      if (id !== entry?.id) problems.push((kind === 'species' ? kind : kind.slice(0, -1)) + ' key must match its id.');
      problems.push(...validate(entry));
    }
  }
  return [...new Set(problems)];
}

export function validHomebrewPack(pack) {
  return !packProblems(pack).length;
}
