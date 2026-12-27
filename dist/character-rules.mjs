import {normalizeThundersmithCharacter,sheetStormAttacks,stormPool,stormSpellCards,thunderJumpPool,thundersmithConfig} from "./thundersmith-rules.mjs";
import {itemSpellGrants,weaponDamageRiders} from "./weapon-effects.mjs";
import {bracersAC} from './wondrous-items.mjs';
import {hestiaSpells} from './hestias-fury.mjs';
import {hasVernalbloom,vernalbloomPools,vernalbloomSpells} from './vernalbloom.mjs';
import {hasWandOfFear,wandPool,wandSpells} from './wand-of-fear.mjs';
import {applyStaffOfFrost,frostCharges} from './staff-of-frost.mjs';
import {sheetOverrides, wornArmorClass} from "./sheet-editor.mjs";
import {equipmentArmorClass,equipmentDefenses,grantedDarkvision,legacyEquipment} from "./equipment.mjs";
import {gearBonus} from "./magic-inventory.mjs";
import {applySpellGrantEdits, storedSpellRows,workbookSpell} from "./character-spells.mjs";
import {applySpellChoices, arcanumUse, buildClassFeatures, classChosenSpells, classKey, loadFeatureData, selectedFeatNames, subclassKey} from "./class-features.mjs";
import {loreholdSource,withLoreholdSubclasses} from './lorehold-rules.mjs';
import {abilityModifiers, attackContext, proficiencyFor, scaleAttack} from "./attack-scaling.mjs";
import {matchWeapon,ruleKey} from "./rules-library.mjs";
import {withMousefolk} from "./mousefolk.mjs";
import {resolveHomebrewSpecies, speciesRule} from "./homebrew-species.mjs?v=species-library";

const skills = {
  acrobatics:"dex","animal handling":"wis",arcana:"int",athletics:"str",deception:"cha",history:"int",
  insight:"wis",intimidation:"cha",investigation:"int",medicine:"wis",nature:"int",perception:"wis",
  performance:"cha",persuasion:"cha",religion:"int","sleight of hand":"dex",stealth:"dex",survival:"wis",
};
export const abilityNames = {str:"Strength",dex:"Dexterity",con:"Constitution",int:"Intelligence",wis:"Wisdom",cha:"Charisma"};
export const sizeNames = {T:"Tiny",S:"Small",M:"Medium",L:"Large",H:"Huge",G:"Gargantuan"};
const sources = ["PHB","XPHB","TCE","EFA","MPMM","XGE","SCAG","VGM","DMG"];
const normalize = (value) => String(value ?? "").normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g,"").replace(/[^a-z\d]+/g," ").trim();
const unique = (values) => [...new Set(values.filter(Boolean))];
const filled = (value) => value != null && value !== "";
const levelNumber = (value) => Number.isInteger(value) && value >= 1 && value <= 20;
const title = (value) => value.replace(/(^|[\s(-])([a-z])/g,(_,prefix,letter) => prefix+letter.toUpperCase());
export const sheetSkills = Object.keys(skills).map((skill) => [skill,title(skill)]);

let library = {species:new Map(),backgrounds:new Map(),classes:new Map()};
let loading;

function index(records) {
  const lookup = new Map();
  for (const record of records) {
    for (const name of unique([record.name,...(record.aliases ?? [])])) {
      const key = normalize(name);
      const entries = lookup.get(key) ?? [];
      entries.push(record);
      lookup.set(key,entries);
    }
  }
  return lookup;
}

export function loadCharacterRules() {
  return loading ??= fetch("character-rules.json").then((response) => {
    if (!response.ok) throw new Error("Character rules unavailable.");
    return response.json();
  }).then(withLoreholdSubclasses).then(withMousefolk).then((data) => {
    const {species,backgrounds,classes} = data;
    library = {species:index(species),backgrounds:index(backgrounds),classes:index(classes)};
    loadFeatureData(data);
  });
}

function candidates(value, records) {
  const exact = records.get(normalize(value));
  if (exact) return exact;
  const tagged = String(value ?? "").match(/^(.*?)\s*[([]\s*([A-Z0-9]{2,8})\s*[)\]]$/);
  return tagged ? (records.get(normalize(tagged[1])) ?? []).filter(({source}) => source === tagged[2]) : [];
}

export function characterSpeciesSnapshot(value, snapshot) {
  const saved = resolveHomebrewSpecies(value, snapshot, {savedOnly:true});
  if (saved) return saved;
  if (!/\s*(?:\(HB\)|\[HB\])\s*$/i.test(value ?? "") && candidates(value, library.species).length) return null;
  return resolveHomebrewSpecies(value);
}

function pick(records, edition) {
  const rank = (source) => sources.includes(source) ? sources.indexOf(source) : sources.length;
  return records.filter((record) => edition === "2024" || record.edition === edition).sort((a,b) =>
    Number(b.edition === edition)-Number(a.edition === edition) || rank(a.source)-rank(b.source))[0];
}

function editionOf(value) {
  const key = normalize(value);
  if (/\b(2024|revised|xphb|efa)\b/.test(key) || key === "5 2") return "2024";
  if (/\b(2014|classic|phb|tce)\b/.test(key) || key === "5 1") return "2014";
  return "";
}

const classParts = value => String(value ?? "").split(/\s*[/+|,]\s*|\s+and\s+/i).filter(Boolean);
const classSourceTags = part => [...part.matchAll(/[([]([^\])]+)[)\]]/g)].map(match=>match[1].trim().toUpperCase());

function importedSubclass(rules,notes) {
  const explicit=notes.flatMap(note=>{
    const match=note.match(/^(?:subclass|sacred oath|arcane tradition|druid circle)\s*[:–-]\s*(.+)$/i) ??
      note.match(/^druid circle\s*\(([^)]+)\)/i);
    return match ? [normalize(match[1])] : [];
  });
  const named=rules.subclasses.find(sub=>[sub.name,sub.shortName].some(name=>explicit.includes(normalize(name))));
  if (named) return named;
  const featureHeadings=new Set(notes.map(note=>ruleKey(note.split(/\s+[-–—:]\s+/)[0])));
  const featureNames=entries=>entries.flatMap(entry=>entry && typeof entry==='object' && entry.name ?
    [ruleKey(entry.name),...featureNames(entry.entries ?? [])] : []);
  const candidates=rules.subclasses.filter(sub=>new Set(sub.featureDetails.flatMap(feature=>
    [ruleKey(feature.name),...featureNames(feature.entries)]).filter(name=>featureHeadings.has(name))).size>=2);
  return candidates.length===1 ? candidates[0] : undefined;
}

function parseClasses(character, edition, parts) {
  let lorehold=false;
  return parts.map((part) => {
    const name = normalize(part);
    const options = [...library.classes.entries()].filter(([key]) => ` ${name} `.includes(` ${key} `));
    if (options.length !== 1) return null;
    const sourceTag=classSourceTags(part).find(tag=>options[0][1].some(record=>record.source===tag));
    const tagged=options[0][1].find(record=>record.source===sourceTag);
    const useTag=tagged && (tagged.name!=='Artificer' || !character.rulesEditionOverride || tagged.edition===edition);
    const rules = pick(useTag ? [tagged] : options[0][1],edition);
    if (!rules) return null;
    const selectedSubclass = character.sheetEdits?.subclasses?.[classKey(rules)];
    const hasSubclassChoice=Object.hasOwn(character.sheetEdits?.subclasses ?? {},classKey(rules));
    const named = value => {
      const key = normalize(value);
      return key.length > 2 && ` ${name} `.includes(` ${key} `);
    };
    let subclass = hasSubclassChoice ? rules.subclasses.find(entry=>subclassKey(entry)===selectedSubclass) :
      rules.subclasses.find(entry=>entry.source===rules.source && named(entry.name)) ??
      rules.subclasses.find(entry=>named(entry.name)) ?? rules.subclasses.find(entry=>named(entry.shortName));
    if (!subclass && !hasSubclassChoice && rules.edition===edition && character.importedFeatures?.length) {
      subclass=importedSubclass(rules,character.importedFeatures);
    }
    if (rules.source==='EFA') {
      const legacyChoice=character.sheetEdits?.subclasses?.['artificer|tce'];
      const preferred=rules.subclasses.find(entry=>entry.source==='EFA' &&
        (entry.name===subclass?.name || !hasSubclassChoice && !subclass && subclassKey(entry).replace(/\|efa$/,'|tce')===legacyChoice));
      if (preferred) subclass=preferred;
    }
    const explicit = Number(name.match(/(?:^| )(\d+)(?: [a-z][a-z\d]+)?$/)?.[1]);
    const chosenLevel = character.sheetEdits?.classLevels?.[classKey(rules)] ??
      (rules.source==='EFA' && rules.name==='Artificer' ? character.sheetEdits?.classLevels?.['artificer|tce'] : undefined);
    const level = chosenLevel ?? (parts.length === 1 && levelNumber(character.level) ? character.level : levelNumber(explicit) ? explicit : null);
    if (subclass?.source===loreholdSource) {
      if (edition!=='2014' || lorehold || !(level>=subclass.featureDetails[0].level)) subclass=undefined;
      else lorehold=true;
    }
    return {rules,subclass,level};
  });
}

const requirementsMet = (requirements, scores) => {
  const meets = (key, minimum) => !Number.isFinite(scores[key]) || scores[key] >= minimum;
  if (!requirements) return true;
  if (requirements.or) return requirements.or.some(group => Object.entries(group).some(([key,value]) => meets(key,value)));
  return Object.entries(requirements).every(([key,value]) => meets(key,value));
};

/** 2014 multiclassing: classes this character could take a first level in (PHB ability prerequisites). */
export function addableClasses(character) {
  if (character.rulesDetails?.edition !== "2014" || !(character.level < 20)) return [];
  const owned = character.rulesDetails.classDetails?.classes ?? [];
  if (!owned.length || owned.some(cls => !cls.level)) return [];
  const scores = Object.fromEntries((character.abilities ?? []).map(({abbr,score}) => [abbr.toLowerCase(),score]));
  const options = [...library.classes.values()].map(records => pick(records,"2014")).filter(Boolean);
  const current = owned.map(cls => options.find(rules => rules.name === cls.name));
  if (current.some(rules => rules && !requirementsMet(rules.multiclassing?.requirements,scores))) return [];
  return [...new Map(options.filter(rules => rules.multiclassing?.requirements &&
    !owned.some(cls => cls.name === rules.name) && requirementsMet(rules.multiclassing.requirements,scores))
    .map(rules => [rules.name,{id:"new:"+rules.name,key:classKey(rules),name:rules.name,source:rules.source,level:0}])).values()]
    .sort((a,b) => a.name.localeCompare(b.name));
}

function commonFlags(groups, accept = () => true) {
  if (!groups?.length) return [];
  return Object.entries(groups[0]).filter(([key,value]) => value === true && accept(key) &&
    groups.every((group) => group[key] === true)).map(([key]) => key);
}

function fixed(record, field) {
  return commonFlags(record?.[field],(key) => !/^any[A-Z]|^(any|choose|other|special|custom)$/.test(key));
}

function describeChoice(record, field, label) {
  const entries = record?.[field];
  if (!entries?.length) return "";
  const options = unique(entries.flatMap((group) => Object.entries(group).flatMap(([key,value]) => {
    if (key === "choose" && value?.from?.length) return `Choose ${value.count ?? value.amount ?? 1} from ${value.from.map(displayName).join(", ")}`;
    if (/^any[A-Z]|^any$/.test(key) && (value === true || Number.isInteger(value))) {
      const kind = key.slice(3).replace(/[A-Z]/g,(letter) => " "+letter.toLowerCase()).trim();
      return `Choose ${value === true ? 1 : value}${kind ? " " + kind : ""}`;
    }
    return [];
  })));
  return options.length ? `${label} · ${options.join(" or ")}` : "";
}

function displayName(value) {
  const [name,variant] = value.split("|")[0].split(";");
  return title(name) + (variant ? ` (${title(variant.trim())})` : "");
}

function standardPools(classes, verified, edition) {
  if (!verified) return {};
  const pactClass=classes.find(({rules})=>rules.casterProgression==="pact");
  if(pactClass && classes.length>1) {
    return {...standardPools(classes.filter(entry=>entry!==pactClass),true,edition),pact:pactClass.rules.slots[pactClass.level-1]?.pact};
  }
  if (classes.length === 1) {
    const [first] = classes;
    const row = (first.subclass?.slots?.length ? first.subclass.slots : first.rules.slots)[first.level-1];
    return row?.pact ? {pact:row.pact} : {slots:row ?? []};
  }
  const progressions = classes.map(({rules,subclass,level}) => {
    const options = subclass?.casterProgression ?? rules.casterProgression;
    if (!options && !subclass && level >= 3 && ["Rogue","Fighter"].includes(rules.name)) return "unknown";
    return options ?? "none";
  });
  if (progressions.includes("unknown") || progressions.includes("pact")) return {};
  const casting = classes.filter((_,i) => progressions[i] !== "none");
  if (casting.length < 2) return casting.length ? standardPools(casting,true,edition) : {};
  const effectiveLevel = classes.reduce((sum,{level},i) => {
    switch (progressions[i]) {
      case "full": return sum+level;
      case "1/2": return sum+(edition === "2024" ? Math.ceil(level/2) : Math.floor(level/2));
      case "artificer": return sum+Math.ceil(level/2);
      case "1/3": return sum+Math.floor(level/3);
      default: return sum;
    }
  },0);
  return {slots:pick(library.classes.get("wizard") ?? [],edition)?.slots[effectiveLevel-1] ?? []};
}

export function enrichCharacter(record) {
  record = normalizeThundersmithCharacter(record);
  const raw = sheetOverrides(record);
  const character = {...raw, spells: storedSpellRows(raw.spells)};
  const customSpecies = characterSpeciesSnapshot(raw.species,raw.homebrewSpecies);
  const speciesOptions = customSpecies ? [customSpecies] : candidates(raw.species,library.species);
  const backgroundOptions = candidates(raw.background,library.backgrounds);
  const parts = classParts(raw.characterClass);
  const artificer = parts.find(part => /\bartificer\b/i.test(part));
  const artificerSource = artificer && classSourceTags(artificer).find(tag=>tag==='EFA'||tag==='TCE');
  const edition = editionOf(raw.rulesEditionOverride) || editionOf(artificerSource) || editionOf(raw.rulesEdition) ||
    (artificer && "2024") ||
    ([speciesOptions,backgroundOptions].some((group) => group.length && group.every((record) => record.edition === "2024")) ? "2024" : "2014");
  character.spells=character.spells.map(spell=>workbookSpell(spell,edition));
  const species = customSpecies ? speciesRule(customSpecies) : pick(speciesOptions,edition);
  const background = pick(backgroundOptions,edition);
  const classes = parseClasses(raw,edition,parts);
  const qualified = classes.filter(Boolean);
  const single = classes.length === 1 ? classes[0] : null;
  const total = qualified.reduce((sum,{level}) => sum+(level ?? 0),0);
  const verified = classes.length > 0 && qualified.length === classes.length && qualified.every(({level}) => levelNumber(level)) &&
    levelNumber(total) && (!filled(raw.level) || raw.level === total) && new Set(qualified.map(({rules}) => rules.name)).size === qualified.length;
  const importedStartingClass = qualified.find(({rules}) => normalize(rules.name) === normalize(raw.startingClass));
  const starting = single ?? importedStartingClass;
  const derived = new Set();
  const fill = (key, value, label) => {
    if (!filled(character[key]) && filled(value)) {character[key] = value; derived.add(label);}
  };
  if (verified) fill("level",total,"Character level");
  const level = character.level;
  const levelProficiency = proficiencyFor(level);
  const originalProficiency = proficiencyFor(record.level);
  if (raw.sheetEdits?.proficiency == null && raw.sheetEdits?.level != null && Number.isFinite(record.proficiency) &&
      originalProficiency != null && levelProficiency != null) {
    character.proficiency = record.proficiency + levelProficiency-originalProficiency;
  }
  fill("proficiency",levelProficiency,"Proficiency bonus");
  const pb = character.proficiency;
  const oldMods = abilityModifiers(record);
  const oldPb = record.proficiency ?? proficiencyFor(record.level) ?? pb;
  const pbDelta = Number.isFinite(pb) && Number.isFinite(oldPb) ? pb-oldPb : 0;
  const walk = typeof species?.speed === "number" ? species.speed : species?.speed?.walk;
  if (Number.isFinite(walk)) fill("speed",String(walk),"Walking speed");
  const walkFeet = Number.isFinite(walk) ? walk : Number.parseInt(character.speed, 10);
  const modeSpeed = (mode) => {
    const value = typeof species?.speed === "object" ? species.speed?.[mode] : null;
    if (value === true) return Number.isFinite(walkFeet) ? walkFeet : null;
    if (Number.isFinite(value)) return value;
    if (value && Number.isFinite(value.number)) return value.number;
    return null;
  };
  fill("flySpeed", modeSpeed("fly"), "Flying speed");
  fill("swimSpeed", modeSpeed("swim"), "Swimming speed");

  const featRefs = fixed(background,"feats");
  const feats = unique([...featRefs.map(displayName),...(raw.feats ?? []),...selectedFeatNames(raw)]);
  const speciesTraits = species?.traits ?? [];
  character.abilities = (raw.abilities ?? []).map((ability) => {
    const modifier = ability.modifier ?? (Number.isFinite(ability.score) ? Math.floor((ability.score-10)/2) : null);
    if (modifier != null && ability.modifier == null) derived.add("Ability modifiers");
    const proficient = starting?.rules.proficiency?.includes(ability.abbr.toLowerCase());
    const originalSave = ability.save;
    const save = (Number.isFinite(originalSave) && proficient ? originalSave+pbDelta : originalSave) ?? (modifier != null && starting && (!proficient || Number.isFinite(pb)) ? modifier + (proficient ? pb : 0) : null);
    if (save != null && ability.save == null) derived.add("Saving throws");
    return {...ability,modifier,save};
  });
  const mod = Object.fromEntries(character.abilities.map((ability) => [ability.abbr.toLowerCase(),ability.modifier]));
  const modifierDelta = (key) => Number.isFinite(mod[key]) && Number.isFinite(oldMods[key]) ? mod[key]-oldMods[key] : 0;
  const wornAC = wornArmorClass(raw.sheetEdits?.armor,mod.dex,raw.sheetEdits?.shield);
  if (raw.sheetEdits?.armor && raw.sheetEdits.ac == null && wornAC !== null) {
    character.ac = wornAC;
    derived.add("Armor Class from worn equipment");
  }
  if (Number.isFinite(mod.dex)) {
    const jack = edition === "2014" && qualified.some(({rules,level}) => rules.name === "Bard" && level >= 2);
    const alert = edition === "2024" && feats.some((name) => normalize(name) === "alert");
    if ((!jack && !alert) || Number.isFinite(pb)) {
      const temporal=qualified.some(({subclass,level})=>subclass?.name==='Chronurgy Magic' && level>=2);
      if (Number.isFinite(raw.initiative) && raw.sheetEdits?.initiative == null) {
        character.initiative += modifierDelta("dex") + (jack ? Math.floor(pb/2)-Math.floor(oldPb/2) : 0) + (alert ? pbDelta : 0);
        if (temporal) character.initiative+=modifierDelta("int");
      }
      fill("initiative",mod.dex + (jack ? Math.floor(pb/2) : 0) + (alert ? pb : 0) + (temporal ? mod.int ?? 0 : 0),"Initiative");
    }
  }

  const skillChoices = raw.sheetEdits?.training ?? {};
  const skillTraining = unique([...fixed(species,"skillProficiencies"),...fixed(background,"skillProficiencies"),
    ...commonFlags(starting?.rules.skills,(key) => key in skills),...(raw.skillProficiencies ?? []).map(normalize),
    ...Object.keys(skillChoices)]).filter((skill) => skillChoices[skill] !== 0);
  const importedSkills = new Map((raw.skills ?? []).map((skill) => [normalize(skill.name),skill]));
  for (const [name, ability] of Object.entries(skills)) {
    const imported = importedSkills.get(name);
    const base = mod[ability];
    const choice = skillChoices[name];
    if (choice == null && Number.isFinite(imported?.bonus)) {
      const oldBase = imported.base ?? oldMods[ability];
      const rank = Number.isFinite(oldBase) && oldPb > 0
        ? [2,1].find(rank => imported.bonus-oldBase === rank*oldPb) ?? Number(skillTraining.includes(name))
        : Number(skillTraining.includes(name));
      importedSkills.set(name,{...imported,bonus:imported.bonus+modifierDelta(ability)+rank*pbDelta,
        base:Number.isFinite(imported.base) ? imported.base+modifierDelta(ability) : imported.base});
      continue;
    }
    if (choice == null && !Number.isFinite(base) && !skillTraining.includes(name)) continue;
    const rank = choice ?? (skillTraining.includes(name) ? 1 : null);
    const bonus = rank != null && Number.isFinite(base) && (rank === 0 || Number.isFinite(pb)) ? base + (rank ? rank*pb : 0) : null;
    if (bonus != null) derived.add(choice == null ? "Fixed skill bonuses" : "Chosen skill bonuses");
    importedSkills.set(name,{...imported,name:imported?.name ?? title(name),bonus,base:rank == null ? base : null});
  }
  character.skills = [...importedSkills.values()].sort((a,b) => a.name.localeCompare(b.name));
  const perception = importedSkills.get("perception")?.bonus;
  if (Number.isFinite(perception)) fill("passivePerception",10+perception,"Passive Perception");

  const {slots = [],pact} = standardPools(classes,verified,edition);
  const spellLevels = Object.fromEntries(slots.map((count,i) => [i+1,count]).filter(([,count]) => count > 0));
  const spellSlots = {...raw.spellSlots};
  const pactOnly=Boolean(pact && qualified.every(({rules})=>rules.casterProgression==="pact"));
  const importedPactRemaining=pactOnly ? raw.spellSlots?.[pact[0]]?.current : undefined;
  if(pactOnly) for(const rank of Object.keys(spellSlots)) if(Number(rank)===pact[0] || !raw.sheetEdits?.slots?.[rank]) delete spellSlots[rank];
  for (const [rank,maximum] of Object.entries(spellLevels)) {
    const imported = spellSlots[rank] ?? {};
    if (imported.maximum == null && (raw.sheetEdits?.slots?.[rank]?.current != null || !Number.isFinite(imported.current) || imported.current <= maximum)) {
      spellSlots[rank] = {current:imported.current ?? maximum,maximum};
      derived.add("Spell slot capacity");
    }
  }
  // A blank "slots" box means none are spent, also for levels the class table doesn't give.
  for (const [rank,slot] of Object.entries(spellSlots)) if(slot.current==null && Number.isFinite(slot.maximum)) {
    spellSlots[rank]={...slot,current:slot.maximum};
    derived.add("Starting spell slots");
  }
  character.spellSlots = spellSlots;
  const casterAbilities = unique(qualified.filter(({rules,subclass,level}) => level &&
    (subclass?.slots?.[level-1]?.some?.((count) => count > 0) || rules.slots[level-1]?.pact || rules.slots[level-1]?.some?.((count) => count > 0)))
    .map(({rules,subclass}) => subclass?.spellcastingAbility ?? rules.spellcastingAbility));
  if (verified && casterAbilities.length === 1) fill("spellcastingAbility",abilityNames[casterAbilities[0]],"Spellcasting ability");
  const ability = normalize(character.spellcastingAbility).slice(0,3);
  const castingMod = typeof character.spellcastingAbility === "number" ? character.spellcastingAbility : mod[ability];
  if (Number.isFinite(castingMod) && Number.isFinite(pb)) {
    if (raw.sheetEdits?.spellDC == null && Number.isFinite(raw.spellDC)) character.spellDC += modifierDelta(ability)+pbDelta;
    if (raw.sheetEdits?.spellAttack == null && Number.isFinite(raw.spellAttack)) character.spellAttack += modifierDelta(ability)+pbDelta;
    fill("spellDC",8+castingMod+pb,"Spell save DC");
    fill("spellAttack",castingMod+pb,"Spell attack bonus");
  }

  const hitDice = {};
  if (verified) for (const {rules,level} of classes) hitDice[rules.hitDie] = (hitDice[rules.hitDie] ?? 0) + level;
  const speciesResistances = (species?.resist ?? []).filter((entry) => typeof entry === "string");
  const resistances = unique(raw.resistances?.length && !customSpecies ? raw.resistances : [...(raw.resistances ?? []), ...speciesResistances]);
  character.resistances = resistances;
  const extraSpeeds = Object.entries(typeof species?.speed === "object" ? species.speed : {}).filter(([mode]) => mode !== "walk")
    .map(([mode,value]) => `${title(mode)} ${value === true ? "equal to walking speed" : Number.isFinite(value) ? value+" ft" :
      value && Number.isFinite(value.number) ? value.number+" ft (conditional)" : "see species trait"}`);
  const unspecifiedToughness = species?.name === "Dwarf" && species.source === "PHB" ||
    qualified.some(({rules,subclass}) => rules.name === "Sorcerer" && rules.edition === "2014" && !subclass);
  let fixedMaximum = null;
  if (verified && starting && Number.isFinite(mod.con) && !unspecifiedToughness) {
    fixedMaximum = Math.max(1,starting.rules.hitDie+mod.con);
    for (const entry of classes) {
      const gains = entry.level-Number(entry === starting);
      fixedMaximum += gains*Math.max(1,Math.floor(entry.rules.hitDie/2)+1+mod.con);
      if (entry.subclass?.features.some(([required,name]) => required <= entry.level && name === "Draconic Resilience")) {
        fixedMaximum += entry.level;
      }
    }
    if (speciesTraits.includes("Dwarven Toughness")) fixedMaximum += level;
    if (feats.some((name) => normalize(name) === "tough")) fixedMaximum += 2*level;
    if (raw.sheetEdits?.fixedHp && raw.sheetEdits.maxHp == null) {
      character.maxHp = fixedMaximum;
      derived.add("Fixed hit point maximum");
    } else if (single && level === 1 && species && background) fill("maxHp",fixedMaximum,"Starting hit point maximum");
  }
  if (Number.isFinite(mod.con) && levelNumber(level)) {
    const expectedCon = raw.sheetEdits?.maxHpCon ?? oldMods.con;
    const currentCon = raw.sheetEdits?.hpCon ?? oldMods.con;
    const maxDelta = Number.isFinite(expectedCon) ? (mod.con-expectedCon)*level : 0;
    const hpDelta = Number.isFinite(currentCon) ? (mod.con-currentCon)*level : 0;
    const followsImportedMaximum = raw.sheetEdits?.maxHp == null || raw.sheetEdits.maxHpCon != null;
    const fixedByRules = fixedMaximum != null && raw.sheetEdits?.fixedHp && raw.sheetEdits.maxHp == null;
    if (maxDelta && followsImportedMaximum && !fixedByRules && Number.isFinite(raw.maxHp)) {
      character.maxHp = Math.max(1,character.maxHp+maxDelta);
    }
    if (hpDelta && character.hp > 0 && Number.isFinite(character.maxHp) &&
        (raw.sheetEdits?.hp == null || raw.sheetEdits.hpCon != null)) {
      character.hp = Math.min(character.maxHp,Math.max(0,character.hp+hpDelta));
    }
  }
  const sourceNames = unique([species,background,...qualified.map(({rules}) => rules)].filter(Boolean).map(({name,source}) => `${name} (${source})`));
  const classTools = (starting?.rules.tools ?? []).filter((value) => typeof value === "string");
  const toolChoice = (value) => /\b(choice|choose)\b/i.test(value);
  const sizes = unique(species?.size ?? []).filter(code=>Object.hasOwn(sizeNames,code));
  const sizeChoices = sizes.length>1 ? sizes.map(code=>({code,name:sizeNames[code]})) : [];
  const chosenSize = sizes.length>1 && sizes.includes(raw.sheetEdits?.size) ? raw.sheetEdits.size : undefined;
  const startingSize = raw.creation?.size;
  const createdSize = Object.hasOwn(sizeNames,startingSize) && (!sizes.length || sizes.includes(startingSize)) ? startingSize : undefined;
  const sizeCode = chosenSize ?? createdSize ?? (sizes.length===1 ? sizes[0] : undefined);
  character.rulesDetails = {
    edition,derived:[...derived],sources:sourceNames,wornAC,fixedMaximum,slotCapacity:spellLevels,
    size:sizeCode ? sizeNames[sizeCode] : sizeChoices.map(choice=>choice.name).join(' or '),
    sizeCode,sizeChoices,speciesNotes:customSpecies?.traits, creatureType:species?.creatureType,
    darkvision:Math.max(species?.darkvision ?? 0,grantedDarkvision(character.name)) || undefined,extraSpeeds,hitDice,speciesTraits,
    baseAC:Number.isFinite(mod.dex) ? 10+mod.dex : null,
    basePerception:character.passivePerception == null && Number.isFinite(mod.wis) ? 10+mod.wis : null,
    resistances,skillTraining:skillTraining.map(title),feats,pact:Boolean(pact),
    speciesSpells:(species?.spells ?? []).filter(([required]) => levelNumber(level) && required <= level),
    languages:unique([...fixed(species,"languageProficiencies"),...fixed(background,"languageProficiencies"),
      ...(edition === "2024" ? ["common"] : []),...(raw.languages ?? [])]).map(displayName),
    tools:unique([...fixed(species,"toolProficiencies"),...fixed(background,"toolProficiencies"),...classTools.filter((value) => !toolChoice(value)),...(raw.tools ?? [])]).map(displayName),
    armor:unique([...fixed(species,"armorProficiencies"),...(starting?.rules.armor ?? []).filter((value) => typeof value === "string")]).map(displayName),
    weapons:unique([...fixed(species,"weaponProficiencies"),...(starting?.rules.weapons ?? []).filter((value) => typeof value === "string")]).map(displayName),
    choices:unique([describeChoice(species,"skillProficiencies","Species skills"),describeChoice(species,"toolProficiencies","Species tools"),
      describeChoice(species,"languageProficiencies","Species languages"),describeChoice(background,"toolProficiencies","Background tools"),
      describeChoice(background,"languageProficiencies","Background languages"),describeChoice(starting?.rules,"skills","Class skills"),
      ...classTools.filter(toolChoice).map((value) => "Class tools · " + value)]),
    features:[
      {name:species?.name,entries:customSpecies ? [] : speciesTraits}, {name:background?.name,entries:background?.traits ?? []},
      ...qualified.flatMap(({rules,subclass,level}) => [rules,subclass].filter(Boolean).map((record) => ({
        name:record.name,entries:level == null ? [] : unique(record.features.filter(([required]) => required <= level).map(([,name]) => name)),
      }))),
    ].filter(({entries}) => entries.length),
  };
  if(raw.creation?.traitChoices?.length)character.rulesDetails.features.push({name:'Origin choices',entries:raw.creation.traitChoices});
  if(raw.importedFeatures?.length) character.rulesDetails.features.push({name:'Workbook notes',entries:raw.importedFeatures});
  const classDetails = buildClassFeatures(character,qualified,mod,pb,edition);
  character.rulesDetails.classDetails = classDetails;
  character.classRules = classDetails.mechanics;
  character.resources = Object.fromEntries(Object.entries(classDetails.pools).map(([key,pool]) =>
    [key,{...pool,current:Math.min(pool.maximum,raw.sheetEdits?.resources?.[key] ?? raw.importedResources?.[key] ??
      (key==="pactMagic" ? importedPactRemaining : undefined) ?? pool.maximum)}]));
  const unarmoredMonk = classDetails.traits.includes("Unarmored Defense") && classDetails.mechanics.levels.Monk &&
    (!raw.sheetEdits?.armor || raw.sheetEdits.armor === "unarmored") && !raw.sheetEdits?.shield;
  if (unarmoredMonk && Number.isFinite(mod.dex) && Number.isFinite(mod.wis)) {
    if (!filled(raw.ac) || raw.sheetEdits?.armor === "unarmored" && raw.sheetEdits.ac == null) {
      character.ac = 10+mod.dex+mod.wis;
      derived.add("Monk Unarmored Defense");
    }
  }
  if (!filled(raw.speed) && Number.isFinite(walk) && unarmoredMonk) character.speed = String(walk+classDetails.mechanics.movement);
  character.classRules.unarmoredMonk = Boolean(unarmoredMonk);
  const heavyArmor = ["ring-mail","chain-mail","splint","plate"].includes(raw.sheetEdits?.armor);
  character.classRules.heavyArmor = heavyArmor;
  const barbarianLevel = classDetails.mechanics.levels.Barbarian;
  const unarmoredBarbarian = barbarianLevel && !classDetails.mechanics.levels.Monk && classDetails.traits.includes("Unarmored Defense") &&
    (!raw.sheetEdits?.armor || raw.sheetEdits.armor === "unarmored");
  if (unarmoredBarbarian && Number.isFinite(mod.dex) && Number.isFinite(mod.con) &&
      (!filled(raw.ac) || raw.sheetEdits?.armor === "unarmored" && raw.sheetEdits.ac == null)) {
    character.ac = 10+mod.dex+mod.con+(raw.sheetEdits?.shield ? 2 : 0);
    derived.add("Barbarian Unarmored Defense");
  }
  if (barbarianLevel >= 5 && !heavyArmor && !filled(raw.speed) && Number.isFinite(walk) && classDetails.traits.includes("Fast Movement")) {
    character.speed = String((Number(character.speed) || walk)+10);
    derived.add("Barbarian Fast Movement");
  }
  const wearingArmor = Boolean(raw.sheetEdits?.armor && raw.sheetEdits.armor !== "unarmored");
  character.classRules.wearingArmor = wearingArmor;
  // Defense adds +1 AC while wearing armor. An explicit sheet override keeps the player's own total.
  if (classDetails.traits.includes("Defense") && wearingArmor && raw.sheetEdits?.ac == null && Number.isFinite(character.ac)) {
    character.ac += 1;
    derived.add("Fighting Style: Defense");
  }
  character.classRules.bladesongAllowed = !raw.sheetEdits?.shield && !["hide","chain-shirt","scale-mail","breastplate","half-plate","ring-mail","chain-mail","splint","plate"].includes(raw.sheetEdits?.armor);
  character.rulesDetails.derived = [...derived];
  for (const [field,values] of Object.entries(classDetails.fixedProficiencies ?? {})) {
    if (field !== "skills") character.rulesDetails[field]=unique([...(character.rulesDetails[field] ?? []),...values.map(displayName)]);
  }
  const fixedClassSkills=new Set(classDetails.fixedProficiencies?.skills ?? []);
  for (const skill of character.skills) {
    const name=normalize(skill.name);
    if (fixedClassSkills.has(name) && Number.isFinite(mod[skills[name]]) && Number.isFinite(pb)) {
      skill.bonus=Math.max(skill.bonus ?? -Infinity,mod[skills[name]]+pb);skill.base=null;
    }
  }
  for (const choice of classDetails.choices) {
    if (["tools","languages","weapons"].includes(choice.kind)) {
      character.rulesDetails[choice.kind]=unique([...(character.rulesDetails[choice.kind] ?? []),...choice.selected.map(displayName)]);
    }
    if (!["skills","expertise"].includes(choice.kind) || !raw.sheetEdits?.featureChoices?.[choice.id]) continue;
    for (const name of choice.selected) {
      if (!(name in skills) || !Number.isFinite(mod[skills[name]]) || !Number.isFinite(pb)) continue;
      const skill = character.skills.find((entry) => normalize(entry.name) === name);
      if (skill) {skill.bonus = mod[skills[name]]+(choice.kind === "expertise" ? 2 : 1)*pb;skill.base=null;}
    }
  }
  character.rulesDetails.skillTraining=unique([...character.rulesDetails.skillTraining,...character.skills.filter(skill=>{
    const name=normalize(skill.name);
    return Number.isFinite(skill.bonus) && Number.isFinite(mod[skills[name]]) && skill.bonus>=mod[skills[name]]+pb;
  }).map(skill=>skill.name)]);
  for (const skill of character.skills) {
    if (Number.isFinite(skill.bonus) || !Number.isFinite(skill.base)) continue;
    if (classDetails.traits.includes("Jack of All Trades")) skill.bonus = skill.base+Math.floor(pb/2);
  }
  if (raw.sheetEdits?.passivePerception == null && Number.isFinite(raw.passivePerception)) {
    const previous = (record.skills ?? []).find((skill) => normalize(skill.name) === "perception")?.bonus;
    const current = character.skills.find((skill) => normalize(skill.name) === "perception")?.bonus;
    character.passivePerception += Number.isFinite(previous) && Number.isFinite(current) ? current-previous : modifierDelta("wis");
  }
  if (raw.passivePerception == null) {
    const trained = character.skills.find((skill) => normalize(skill.name) === "perception")?.bonus;
    if (Number.isFinite(trained)) character.passivePerception = 10+trained;
  }
  character.spells = applySpellChoices(character.spells,classDetails,raw.sheetEdits);
  if(!classDetails.choices.some(choice=>choice.kind==="prepared")) {
    for(const spell of character.spells) if(classDetails.choices.some(choice=>choice.kind==="spells" && choice.options.some(option=>
      ruleKey(option.name)===ruleKey(spell.name.split(" (")[0])))) spell.prepared=true;
  }
  for (const grant of classChosenSpells(classDetails)) {
    const existing = character.spells.find((spell) => ruleKey(spell.name.split(" (")[0]) === ruleKey(grant.name));
    if (!existing) character.spells.push(grant);
    else {
      if(grant.castingAbility) existing.castingAbility=grant.castingAbility;
      if(grant.prepared) existing.prepared=true;
      if (classDetails.mechanics.artificer && grant.artificerSpell) {
        existing.artificerSpell=true;
        existing.source=grant.source;
      }
      if (grant.castUsage && (!grant.castUsage.ritual || existing.grantedBy)) Object.assign(existing,{castUsage:grant.castUsage,castingAbility:grant.castingAbility,grantedBy:grant.grantedBy});
    }
  }
  // A sheet can list a Warlock's high-level spells without saying how they are cast: they are Mystic Arcanum.
  character.spells=character.spells.map(spell=>spell.level>=6 && !spell.castUsage && !character.spellSlots?.[spell.level] &&
    classDetails.pools["arcanum:"+spell.level] ? {...spell,castUsage:arcanumUse(spell.level),grantedBy:'Mystic Arcanum',prepared:true} : spell);
  if (character.loadout) {
    character.equipmentRules=legacyEquipment(character);
    character.equipmentBaseAC=character.ac;
    const armorClass=equipmentArmorClass(character);
    if (Number.isFinite(armorClass)) character.ac=armorClass+gearBonus(character,"ac")+bracersAC(character,equipmentDefenses(character));
  }
  const currentAttacks = attackContext(character);
  const originalAttacks = attackContext({...record, spellcastingAbility:record.spellcastingAbility ?? character.spellcastingAbility,
    level:record.level ?? level, classRules:character.classRules});
  character.attacks = (record.attacks ?? []).map(attack => {
    if (attack.separateDamageDice) {
      const weapon=matchWeapon(attack.name);
      const options=weapon?.property?.includes("F") ? [oldMods.str,oldMods.dex] :
        [weapon?.type==="R" ? oldMods.dex : oldMods.str];
      const bonus=Number(attack.bonus)-oldPb;
      if (weapon && Number.isFinite(bonus) && bonus!==0 && options.includes(bonus)) {
        attack={...attack,damage:attack.damage.replace(/^\d*d\d+/i,dice=>dice+(bonus>0 ? '+' : '')+bonus)};
      }
    }
    let scaled = scaleAttack(attack,originalAttacks,currentAttacks);
    // Daggers, javelins and the like can also be thrown.
    const catalog=matchWeapon(scaled.baseWeapon ?? scaled.name);
    if (catalog?.property?.some(property=>property.split('|')[0]==='T') && catalog.range && !scaled.thrown && !scaled.normalRange) {
      const [normalRange,longRange]=catalog.range.split('/').map(Number);
      scaled={...scaled,thrown:{normalRange,longRange}};
    }
    const riders = weaponDamageRiders(character,scaled);
    return riders.length ? {...scaled,damageRiders:riders} : scaled;
  });
  character.spells = hestiaSpells(character);
  character.spells = vernalbloomSpells(character);
  if (hasVernalbloom(character)) character.resources = {...vernalbloomPools(), ...character.resources};
  character.spells = wandSpells(character);
  if (hasWandOfFear(character)) {
    const pool=wandPool(), stored=record.sheetEdits?.resources;
    for (const [key,value] of Object.entries(pool)) value.current=stored?.[key] ?? value.current;
    character.resources = {...character.resources,...pool};
  }
  applyStaffOfFrost(character,record.sheetEdits?.resources?.[frostCharges]);
  // Aarakocra Wind Caller: the sheet's free Gust of Wind returns on a long rest.
  if (/aarakocra/i.test(character.species ?? '')) character.spells=character.spells.map(spell=>
    spell.name==='Gust of Wind' && spell.castUsage ? {...spell,castUsage:{...spell.castUsage,rest:'long'}} : spell);
  character.thundersmith = thundersmithConfig(record);
  if (character.thundersmith) {
    character.rulesDetails.tools = unique([...character.rulesDetails.tools,"Tinker’s Tools","Smith’s Tools"]);
    character.attacks = sheetStormAttacks(character,character.attacks);
    const attuned=character.stormforgeStocked ? (character.items ?? []).find(item=>item.stormAttunedBy==="party:"+character.id &&
      item.quantity!==0)?.stormforgedWeapon ?? null : character.thundersmith.weapon;
    character.spells.push(...stormSpellCards(character.thundersmith,attuned));
    if (character.thundersmith.upgrades.includes("jump")) {
      character.resources[thunderJumpPool] = {...stormPool(),current:record.sheetEdits?.resources?.[thunderJumpPool] ?? 1};
    }
  }
  const itemMagic = itemSpellGrants(character);
  if (itemMagic.spells.length) {
    character.spells = [...character.spells,...itemMagic.spells];
    character.resources = {...character.resources,...itemMagic.resources};
  }
  character.spells = applySpellGrantEdits(character.spells, raw.spellGrantEdits);
  return character;
}

export function setCharacterSize(record,code) {
  const {sizeChoices}=enrichCharacter(record).rulesDetails;
  if(!sizeChoices.some(choice=>choice.code===code)) throw Error('Choose a size available to this species.');
  (record.sheetEdits ??= {}).size=code;
}
