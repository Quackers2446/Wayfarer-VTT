import {homebrewId, speciesLists, speciesProblems, speciesVariantName} from './homebrew-schema.mjs?v=species-library';
import {homebrewSpeciesCatalog} from './homebrew-store.mjs?v=species-library';
import {ruleKey} from './spell-rule-schema.mjs';

const unique = values => [...new Set(values)];
const untagged = value => String(value ?? '').replace(/\s*(?:\(HB\)|\[HB\])\s*$/i, '');

function speciesDefinition(species, variant) {
  const name = variant ? speciesVariantName(species, variant) : species.name;
  const definition = {id: homebrewId(name), name, edition: species.edition, size: species.size, speed: species.speed};
  for (const field of ['creatureType', 'darkvision', 'flySpeed', 'swimSpeed']) {
    if (species[field] != null) definition[field] = species[field];
  }
  for (const field of speciesLists) {
    const base = variant && field === 'aliases' ? [species.name + ' (' + variant.name + ')', species.name + ' ' + variant.name, variant.name]
      : species[field] ?? [];
    definition[field] = unique([...base, ...(variant?.[field] ?? [])]);
  }
  definition.traits = [...new Map([...(species.traits ?? []), ...(variant?.traits ?? [])]
    .map(({name, description}) => [ruleKey(name), {name, description}])).values()];
  return definition;
}

function originDetails(entry) {
  const proficiencies = field => entry[field]?.length
    ? [Object.fromEntries(entry[field].map(value => [value.toLowerCase().trim(), true]))] : [];
  return {
    traits: entry.traits?.map(trait => trait.name) ?? [],
    entries: entry.traits?.map(trait => ({type: 'entries', name: trait.name, entries: [trait.description]})) ?? [],
    resist: entry.resistances ?? [],
    skillProficiencies: proficiencies('skills'),
    languageProficiencies: proficiencies('languages'),
    toolProficiencies: proficiencies('tools'),
    weaponProficiencies: proficiencies('weapons'),
    weapons: entry.weapons ?? [],
  };
}

export function speciesRule(definition) {
  const {name, edition, size, speed, darkvision, creatureType, flySpeed, swimSpeed} = definition;
  return {
    name, source: 'HB', edition, size: [size], darkvision, creatureType: creatureType ?? 'humanoid',
    speed: {walk: speed, ...(flySpeed ? {fly: flySpeed} : {}), ...(swimSpeed ? {swim: swimSpeed} : {})},
    homebrewDefinition: definition, ...originDetails(definition),
  };
}

export function builderHomebrewSpecies() {
  const legacyBonuses = (entry, species) => species.edition !== '2024' && entry.abilityBonuses
    ? [entry.abilityBonuses] : undefined;
  return homebrewSpeciesCatalog().map(species => ({
    ...speciesRule(speciesDefinition(species)),
    ability: legacyBonuses(species, species),
    subraces: species.variants?.map(variant => {
      const definition = speciesDefinition(species, variant);
      return {
        ...originDetails(definition),
        id: homebrewId(variant.name), name: variant.name, source: 'HB',
        ability: legacyBonuses(variant, species), homebrewDefinition: definition,
        overwrite: {skillProficiencies: true, languageProficiencies: true, toolProficiencies: true, weaponProficiencies: true},
        entries: originDetails(variant).entries,
      };
    }),
  }));
}

let indexedCatalog, names, aliases;
function indexSpecies() {
  const catalog = homebrewSpeciesCatalog();
  if (catalog === indexedCatalog) return;
  indexedCatalog = catalog;
  names = new Map();
  aliases = new Map();
  for (const species of catalog) {
    for (const variant of [null, ...(species.variants ?? [])]) {
      const definition = speciesDefinition(species, variant);
      names.set(ruleKey(definition.name), definition);
      for (const key of new Set(definition.aliases.map(ruleKey))) {
        aliases.set(key, aliases.has(key) ? null : definition);
      }
    }
  }
}

export function resolveHomebrewSpecies(value, snapshot, {savedOnly = false} = {}) {
  const key = ruleKey(untagged(value));
  if (!key) return null;
  if (snapshot && !speciesProblems(snapshot, {resolved: true}).length && [snapshot.name, ...(snapshot.aliases ?? [])].some(name => ruleKey(name) === key)) {
    return snapshot;
  }
  if (savedOnly) return null;
  indexSpecies();
  return names.get(key) ?? aliases.get(key) ?? null;
}

export function homebrewSpeciesLabels() {
  indexSpecies();
  return [...names.values()].map(entry => ({label: entry.name + ' (HB)', search: entry.aliases.join(' ')}));
}
