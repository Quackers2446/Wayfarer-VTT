// Santa's gifts: the wondrous items themselves and the parts of their rules that are pure data.
// No imports, so conditions.mjs can ask what a worn item does to its wearer's numbers.

const gear = (name, rarity, description, extra = {}) => ({name, rarity, description, magic: true, attunement: true, ...extra});

export const wondrousCatalog = {
  'ring-of-spell-storing': gear('Ring of Spell Storing', 'rare',
    'Holds up to 5 levels of spells. It arrives holding Shield and Misty Step. Out of a fight, spend a spell slot to store another of your prepared spells.',
    {bonuses: {}}),
  'amulet-of-health': gear('Amulet of Health', 'rare', 'Your Constitution is 19 while you wear it: better Constitution saves and more hit points.'),
  'cloak-of-displacement': gear('Cloak of Displacement', 'rare',
    'Attacks against you have disadvantage. A hit that hurts you stills the illusion until your next turn.', {bonuses: {}}),
  'belt-of-hill-giant-strength': gear('Belt of Hill Giant Strength', 'rare',
    'Your Strength is 21 while you wear it: Strength attacks, damage, saves and Athletics.'),
  'berserker-axe': gear('Berserker Axe', 'rare',
    'A +1 greataxe that adds 1 hit point per level. CURSED: you attack poorly with any other weapon, and when hurt you must pass a DC 15 Wisdom save or go berserk, attacking whoever is nearest. Only a sage can break the attunement.',
    {weapon: true, baseWeapon: 'Greataxe', weaponDice: '1d12', damageType: 'slashing', twoHanded: true, enhancement: 1, curseBound: true}),
  'ring-of-protection': gear('Ring of Protection', 'rare', '+1 to AC and saving throws.', {bonuses: {ac: 1, saves: 1}}),
  'necklace-of-prayer-beads': gear('Necklace of Prayer Beads', 'rare',
    'Three beads, each usable once a day: Curing (Cure Wounds at level 2, bonus action), Blessing (Bless) and Smiting (Branding Smite).'),
  'elven-chain': gear('Elven Chain', 'rare', 'A +1 chain shirt anyone can wear, trained or not. No attunement.',
    {attunement: false, baseArmor: 'Chain Shirt', enhancement: 1}),
  'mace-of-disruption': gear('Mace of Disruption', 'rare',
    'Undead and fiends take 2d6 extra radiant damage. One left at 25 HP or fewer must pass a DC 15 Wisdom save or be destroyed.',
    {weapon: true, baseWeapon: 'Mace', weaponDice: '1d6', damageType: 'bludgeoning'}),
  'mantle-of-spell-resistance': gear('Mantle of Spell Resistance', 'rare', 'Advantage on saving throws against spells.'),
  'staff-of-the-woodlands': gear('Staff of the Woodlands', 'rare',
    'A +2 quarterstaff, +2 to spell attacks, and 10 charges of woodland magic that return at dawn.',
    {weapon: true, baseWeapon: 'Quarterstaff', weaponDice: '1d6', damageType: 'bludgeoning', versatile: true, enhancement: 2}),
  'flame-tongue': gear('Flame Tongue', 'rare', 'A longsword you can set alight as a bonus action: 2d6 extra fire damage, and it lights the way.',
    {weapon: true, baseWeapon: 'Longsword', weaponDice: '1d8', damageType: 'slashing', versatile: true}),
  'boots-of-speed': gear('Boots of Speed', 'rare',
    'Click your heels as a bonus action to double your speed. Opportunity attacks against you then have disadvantage.'),
  'sun-blade': gear('Sun Blade', 'rare', 'A +2 blade of daylight, finesse and radiant, with 1d8 extra damage against undead.',
    {weapon: true, baseWeapon: 'Longsword', weaponDice: '1d8', versatile: true, enhancement: 2, finesse: true, damageType: 'radiant'}),
  'bracers-of-defense': gear('Bracers of Defense', 'rare', '+2 AC while you wear no armor and carry no shield.'),
  'cloak-of-the-bat': gear('Cloak of the Bat', 'rare',
    'Advantage on Stealth. In dim light or darkness, spread it to fly 40 feet.', {bonuses: {}}),
  'wand-of-fireballs': gear('Wand of Fireballs', 'rare',
    'Seven charges of Fireball (save DC 15); spend 2 or 3 for a bigger blast. Regains 1d6+1 at dawn. Spending the last one may burn the wand away.'),
};

export const classGiftTable = {
  Artificer: ['ring-of-spell-storing', 'amulet-of-health', 'cloak-of-displacement'],
  Barbarian: ['belt-of-hill-giant-strength', 'berserker-axe', 'ring-of-protection'],
  Bard: ['necklace-of-prayer-beads', 'cloak-of-displacement', 'elven-chain'],
  Cleric: ['necklace-of-prayer-beads', 'mace-of-disruption', 'mantle-of-spell-resistance'],
  Druid: ['staff-of-the-woodlands', 'amulet-of-health', 'ring-of-protection'],
  Fighter: ['belt-of-hill-giant-strength', 'flame-tongue', 'mantle-of-spell-resistance'],
  Monk: ['boots-of-speed', 'ring-of-protection', 'amulet-of-health'],
  Paladin: ['sun-blade', 'necklace-of-prayer-beads', 'belt-of-hill-giant-strength'],
  Ranger: ['cloak-of-displacement', 'ring-of-protection', 'bracers-of-defense'],
  Rogue: ['cloak-of-displacement', 'cloak-of-the-bat', 'ring-of-protection'],
  Sorcerer: ['wand-of-fireballs', 'amulet-of-health', 'ring-of-protection'],
  Warlock: ['cloak-of-displacement', 'amulet-of-health', 'ring-of-protection'],
  Wizard: ['wand-of-fireballs', 'amulet-of-health', 'ring-of-protection'],
};

const ids = actor => [actor.id, actor.gameActorId, 'party:' + actor.id, actor.id?.replace(/^party:/, '')];
const held = item => item && !item.unidentified && (item.quantity ?? 1) > 0;
const bound = (actor, item) => Boolean(item.attunedBy && ids(actor).includes(item.attunedBy));
const slotted = (actor, item) => Boolean(item.instanceId && Object.values(actor.loadout ?? {}).includes(item.instanceId));
const find = (actor, id, test) => actor?.items?.find(item => item.wondrous === id && held(item) && test(item));

/** The wearer's attuned copy, wherever they carry it (spell items and the axe's curse). */
export const attunedWondrous = (actor, id) => find(actor, id, item => !item.attunement || bound(actor, item));
/** Attuned and actually on: in an equipment slot, or worn through the equip toggle. */
export const wornWondrous = (actor, id) => find(actor, id,
  item => (!item.attunement || bound(actor, item)) && (slotted(actor, item) || Boolean(item.equippedBy && ids(actor).includes(item.equippedBy))));

/** How much a worn item raises this ability modifier above the wearer's own. */
export function wondrousBoost(actor, ability) {
  if (!actor?.items?.length || actor.wildShape) return 0;
  if (ability === 'str') return wornWondrous(actor, 'belt-of-hill-giant-strength') ? Math.max(0, 5 - (actor.ability?.str ?? 0)) : 0;
  if (ability === 'con') return wornWondrous(actor, 'amulet-of-health') ? Math.max(0, 4 - (actor.ability?.con ?? 0)) : 0;
  return 0;
}

/** Status modifiers (conditions.mjs vocabulary) that worn gifts put on their owner. */
export function wondrousMods(actor) {
  if (!actor?.items?.length) return [];
  const mods = [], level = actor.level ?? 1, shaped = actor.wildShape;
  // Extra hit points follow the character through a shape change, or the bookkeeping would take them from the beast.
  const conSource = shaped ? {...actor, wildShape: undefined, ability: shaped.normal?.ability ?? actor.ability} : actor;
  const con = wondrousBoost(conSource, 'con');
  if (con) mods.push({maxHpBonus: con * level, ...(shaped ? {} : {saveBonus: {con}})});
  if (attunedWondrous(actor, 'berserker-axe')) mods.push({maxHpBonus: level});
  if (shaped) return mods;
  const str = wondrousBoost(actor, 'str');
  if (str) mods.push({saveBonus: {str}});
  if (actor.bootsOfSpeed && wornWondrous(actor, 'boots-of-speed')) mods.push({speedMultiplier: 2});
  if (actor.batFlight && wornWondrous(actor, 'cloak-of-the-bat')) mods.push({flySpeed: 40});
  if (!actor.displacementDown && wornWondrous(actor, 'cloak-of-displacement')) mods.push({attackedBy: 'dis', displacement: true});
  return mods;
}

/** Bracers of Defense count only for someone with neither armor nor shield. */
export const bracersAC = (actor, {armor, shield} = {}) =>
  !actor?.wildShape && !armor && !shield && wornWondrous(actor, 'bracers-of-defense') ? 2 : 0;

const isUndead = target => /undead/i.test(target?.creatureType ?? '');
const isFiend = target => /fiend/i.test(target?.creatureType ?? '');

/** Extra damage dice a gift weapon rolls against this target. */
export function wondrousRiders(attacker, weapon, target) {
  if (weapon.wondrous === 'flame-tongue' && attacker.flameLit) return [{formula: '2d6', type: 'fire'}];
  if (weapon.wondrous === 'sun-blade' && isUndead(target)) return [{formula: '1d8', type: 'radiant'}];
  if (weapon.wondrous === 'mace-of-disruption' && (isUndead(target) || isFiend(target))) return [{formula: '2d6', type: 'radiant'}];
  return [];
}
export const disrupts = (weapon, target) => weapon.wondrous === 'mace-of-disruption' && (isUndead(target) || isFiend(target));

const spell = (key, name, level, timing = 'action', extra = {}) => ({key, name, level, timing, ...extra});
const beads = [
  spell('cure wounds', 'Cure Wounds', 1, 'bonus', {label: 'Bead of Curing · Cure Wounds', pool: 'curing', rank: 2}),
  spell('bless', 'Bless', 1, 'action', {label: 'Bead of Blessing · Bless', pool: 'blessing'}),
  spell('branding smite', 'Branding Smite', 2, 'bonus', {label: 'Bead of Smiting · Branding Smite', pool: 'smiting'}),
];
const woodland = [
  ['speak with animals', 'Speak with Animals', 1, 'action', 1], ['barkskin', 'Barkskin', 2, 'action', 2],
  ['locate animals or plants', 'Locate Animals or Plants', 2, 'action', 2], ['speak with plants', 'Speak with Plants', 3, 'action', 3],
  ['wall of thorns', 'Wall of Thorns', 6, 'action', 6], ['pass without trace', 'Pass without Trace', 2, 'action', 0],
];
/** What the Ring of Spell Storing holds when Santa hands it over. */
export const ringStartingSpells = [spell('shield', 'Shield', 1, 'reaction'), spell('misty step', 'Misty Step', 2, 'bonus')];
export const RING_LEVELS = 5;
export const ringPool = key => 'wondrous:ring:' + key;

/** Spells and charge pools from the attuned gifts, in the shape item spells already take. */
export function wondrousSpells(actor) {
  const spells = [], resources = {};
  if (!actor?.items?.length || actor.wildShape) return {spells, resources};
  const add = (item, id, entry, resource, pool, usage = {}) => {
    resources[resource] ??= pool;
    spells.push({name: entry.name, key: entry.key, level: entry.level, timing: entry.timing, source: 'PHB', edition: '2014',
      reference: entry.reference ?? 'phb|' + entry.key, prepared: true, grantedBy: item.name, components: {v: true},
      ...(entry.castingAbility ? {castingAbility: entry.castingAbility} : {}),
      ...(entry.label ? {label: entry.label} : {}),
      castUsage: {itemOnly: true, itemPower: true, itemId: 'wondrous:' + id, resource, cost: 1, ...(entry.rank ? {rank: entry.rank} : {}), ...usage}});
  };
  const ring = attunedWondrous(actor, 'ring-of-spell-storing');
  for (const entry of ring?.stored ?? []) {
    const pool = ringPool(ringEntryId(entry));
    if ((actor.resources?.[pool]?.current ?? entry.uses ?? 1) <= 0) continue;
    add(ring, 'ring-of-spell-storing', {...entry, label: entry.name + ' · ring'}, pool,
      {name: 'Ring of Spell Storing · ' + entry.name, current: entry.uses ?? 1, maximum: entry.uses ?? 1, rest: 'manual'});
  }
  const necklace = attunedWondrous(actor, 'necklace-of-prayer-beads');
  if (necklace) for (const bead of beads) {
    add(necklace, 'necklace-of-prayer-beads', bead, 'wondrous:bead:' + bead.pool,
      {name: 'Prayer beads · ' + bead.name, current: 1, maximum: 1, rest: 'dawn'});
  }
  const staff = attunedWondrous(actor, 'staff-of-the-woodlands');
  if (staff) for (const [key, name, level, timing, cost] of woodland) {
    add(staff, 'staff-of-the-woodlands', spell(key, name, level, timing, {label: name + ' · staff (' + cost + ')'}), 'wondrous:staff',
      {name: 'Staff of the Woodlands charges', current: 10, maximum: 10, rest: 'dawn', recharge: '1d6+4'}, {cost});
  }
  const wand = attunedWondrous(actor, 'wand-of-fireballs');
  if (wand) for (const cost of [1, 2, 3]) {
    add(wand, 'wand-of-fireballs', spell('fireball', 'Fireball', 3, 'action', {label: 'Fireball · wand (' + cost + ')', rank: cost + 2}), 'wondrous:wand',
      {name: 'Wand of Fireballs charges', current: 7, maximum: 7, rest: 'dawn', recharge: '1d6+1'}, {cost, dc: 15});
  }
  return {spells, resources};
}

// The same spell stored in a bigger slot is held apart from the ordinary casting of it.
export const ringEntryId = entry => entry.id ?? entry.key;
/** Spell levels presently held in the ring. */
export const ringLoad = actor => (attunedWondrous(actor, 'ring-of-spell-storing')?.stored ?? [])
  .reduce((sum, entry) => sum + (entry.rank ?? entry.level) * (actor.resources?.[ringPool(ringEntryId(entry))]?.current ?? entry.uses ?? 1), 0);

const spareSlot = (actor, level) => {
  const ranks = Object.keys(actor.slots ?? {}).map(Number).filter(rank => rank >= level && actor.slots[rank]?.current > 0);
  const pact = actor.resources?.pactMagic;
  if (pact?.current > 0 && pact.slotLevel >= level) ranks.push(pact.slotLevel);
  return ranks.length ? Math.min(...ranks) : null;
};

/** The wearer's own prepared spells the ring still has room for, each with the slot it would cost. */
export function ringOptions(actor) {
  if (actor?.wildShape || !attunedWondrous(actor, 'ring-of-spell-storing')) return [];
  const room = RING_LEVELS - ringLoad(actor), seen = new Set();
  return (actor.spells ?? []).flatMap(known => {
    if (known.castUsage || known.prepared === false || !known.reference || !(known.level >= 1) ||
        known.timing && !['action', 'bonus', 'reaction'].includes(known.timing) || seen.has(known.reference)) return [];
    seen.add(known.reference);
    const rank = spareSlot(actor, known.level);
    return rank && rank <= room ? [{spell: known, rank}] : [];
  });
}

/** Spend a slot to put a spell in the ring. */
export function storeInRing(actor, reference) {
  const choice = ringOptions(actor).find(entry => entry.spell.reference === reference);
  if (!choice) throw Error('The ring cannot take that spell just now.');
  const {spell: known, rank} = choice, ring = attunedWondrous(actor, 'ring-of-spell-storing');
  const key = known.key ?? known.name.toLowerCase(), id = rank > known.level ? key + '@' + rank : key;
  let entry = (ring.stored ??= []).find(held => ringEntryId(held) === id);
  const pool = (actor.resources ??= {})[ringPool(id)] ??=
    {name: 'Ring of Spell Storing · ' + known.name, current: entry?.uses ?? 0, maximum: entry?.uses ?? 0, rest: 'manual'};
  if (!entry) ring.stored.push(entry = {id, key, name: known.name, level: known.level, timing: known.timing ?? 'action', reference: known.reference,
    ...(rank > known.level ? {rank} : {}), ...(known.castingAbility ? {castingAbility: known.castingAbility} : {})});
  if (actor.slots?.[rank]?.current > 0) actor.slots[rank].current -= 1;
  else actor.resources.pactMagic.current -= 1;
  pool.current += 1;
  pool.maximum = Math.max(pool.maximum, pool.current);
  entry.uses = pool.current;
  return entry;
}

/** The ring remembers what has been let out of it. */
export function ringSpent(actor, pool) {
  const entry = attunedWondrous(actor, 'ring-of-spell-storing')?.stored?.find(held => ringPool(ringEntryId(held)) === pool);
  if (entry) entry.uses = actor.resources[pool].current;
}

/** Which of the thirteen classes a character is shopping as: their highest level. */
export function giftClass(actor) {
  return Object.entries(actor?.classRules?.levels ?? {}).filter(([name]) => classGiftTable[name])
    .sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export function classGifts(actor) {
  const name = giftClass(actor);
  if (!name) return Object.keys(wondrousCatalog);
  // An armored ranger gets the cloak of spell resistance in place of bracers that would do nothing.
  const armored = name === 'Ranger' && (actor.classRules?.heavyArmor || actor.loadout?.armor || actor.equipmentRules?.armor && actor.equipmentRules.armor !== 'unarmored');
  return classGiftTable[name].map(id => armored && id === 'bracers-of-defense' ? 'mantle-of-spell-resistance' : id);
}

/** A fresh, identified copy of one gift. */
export function createGift(id, instanceId = crypto.randomUUID()) {
  const item = wondrousCatalog[id];
  if (!item) throw Error('Santa has nothing by that name.');
  return {...structuredClone(item), wondrous: id, instanceId, quantity: 1, unidentified: false,
    ...(id === 'ring-of-spell-storing' ? {stored: ringStartingSpells.map(entry => ({...entry, uses: 1}))} : {})};
}
