import {
  validHomebrewPack, packProblems, monsterProblems, itemProblems, featureProblems, speciesProblems,
  homebrewVersion, homebrewId, blankMonster, blankItem, blankFeature, blankSpecies,
} from './homebrew-schema.mjs?v=species-library';

const storageKey = 'wayfarer-homebrew-v1';
const weaponPresets = Object.fromEntries([
  {...blankItem('Vernal Bloom','weapon'),baseWeapon:'Longbow',note:'Suraya’s Verdant Bloom. Spring’s Momentum, Verdant Shot, Bounding Step and Arrow of Renewal.'},
  {...blankItem('Hestia’s Fury','weapon'),finesse:true,animation:'special:flame-blade',note:'Pebbly’s weapon. Grants fire immunity, Fireball at will and three Wall of Fire casts per long rest.'},
  {...blankItem('Thunder Sword','weapon'),note:'Meelit’s sword. Set its enhancement and extra thunder damage from the weapon’s description.'},
  {...blankItem('Azuros’ Naginata','weapon'),baseWeapon:'Glaive',damageRiders:[{formula:'3d8',natural:19}],
    note:'On a hit with a natural 19 or 20, deals an extra 3d8 weapon damage.'},
].map(item=>[item.id,item]));
export const isWeaponPreset = id => Object.hasOwn(weaponPresets,id) && !Object.hasOwn(read().items,id);
const empty = () => ({version: homebrewVersion, monsters: {}, items: {}, features: {}, species: {}});
let speciesCatalog;

globalThis.addEventListener?.('storage', (event) => {
  if (event.key === storageKey || event.key == null) speciesCatalog = undefined;
});

function read() {
  try {
    const pack = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!pack) return empty();
    if (!validHomebrewPack(pack)) return empty();
    return {...empty(), ...pack, species: pack.species ?? {}};
  } catch {
    return empty();
  }
}

function write(pack) {
  if (!validHomebrewPack(pack)) throw Error(packProblems(pack).join(' ') || 'Invalid homebrew pack.');
  const encoded = JSON.stringify(pack);
  if (new TextEncoder().encode(encoded).length > 1_500_000) throw Error('The homebrew library is too large for this browser.');
  localStorage.setItem(storageKey, encoded);
  speciesCatalog = undefined;
  globalThis.document?.dispatchEvent(new Event('wayfarer:homebrew-saved'));
  return pack;
}

export function loadHomebrew() {
  const pack = read();
  return structuredClone({...pack,items:{...weaponPresets,...pack.items}});
}

export function listHomebrew(kind) {
  const entries = read()[kind] ?? {};
  return Object.values(kind === 'items' ? {...weaponPresets,...entries} : entries).sort((a, b) => a.name.localeCompare(b.name));
}

export function homebrewSpeciesCatalog() {
  return speciesCatalog ??= Object.values(read().species);
}

export function getHomebrew(kind, id) {
  return structuredClone(read()[kind]?.[id] ?? (kind === 'items' ? weaponPresets[id] : null) ?? null);
}

function saveEntry(kind, entry, validate) {
  const problems = validate(entry);
  if (problems.length) throw Error(problems.join(' '));
  const pack = read();
  pack[kind][entry.id] = structuredClone(entry);
  if (Object.keys(pack[kind]).length > 200) throw Error('Use up to 200 ' + kind + '.');
  write(pack);
  return entry;
}

export function saveHomebrewMonster(monster) {
  return saveEntry('monsters', {...monster, id: homebrewId(monster.name)}, monsterProblems);
}

export function saveHomebrewItem(item) {
  return saveEntry('items', {...item, id: homebrewId(item.name)}, itemProblems);
}

export function saveHomebrewFeature(feature) {
  return saveEntry('features', {...feature, id: homebrewId(feature.name)}, featureProblems);
}

export function saveHomebrewSpecies(species, previousId) {
  const entry = {...species, id: homebrewId(species.name)};
  const problems = speciesProblems(entry);
  if (problems.length) throw Error(problems.join(' '));
  const pack = read();
  if (previousId && previousId !== entry.id) {
    if (Object.hasOwn(pack.species, entry.id)) throw Error('A homebrew species already uses that name.');
    delete pack.species[previousId];
  }
  pack.species[entry.id] = structuredClone(entry);
  write(pack);
  return entry;
}

export function removeHomebrew(kind, id) {
  const pack = read();
  delete pack[kind][id];
  write(pack);
}

export function importHomebrewPack(value, {replace = false} = {}) {
  if (value?.version == null && typeof value?.name === 'string' && typeof value?.size === 'string' && value.speed != null) {
    const id = homebrewId(value.name);
    value = {version: homebrewVersion, species: {[id]: {...blankSpecies(value.name), ...value, id}}};
  }
  const problems = packProblems(value);
  if (problems.length) throw Error(problems.join(' '));
  const current = replace ? empty() : read();
  const next = {
    version: homebrewVersion,
    monsters: {...current.monsters, ...structuredClone(value.monsters ?? {})},
    items: {...current.items, ...structuredClone(value.items ?? {})},
    features: {...current.features, ...structuredClone(value.features ?? {})},
    species: {...current.species, ...structuredClone(value.species ?? {})},
  };
  for (const kind of ['monsters', 'items', 'features', 'species']) {
    if (Object.keys(next[kind]).length > 200) throw Error('Use up to 200 ' + kind + '.');
  }
  return write(next);
}

export function exportHomebrewPack() {
  return loadHomebrew();
}

export {blankMonster, blankItem, blankFeature, homebrewId};
