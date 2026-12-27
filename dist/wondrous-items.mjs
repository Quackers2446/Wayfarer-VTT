// Magic items. An item says what it does in `effects` (and `bonuses`, `enhancement`); everything here reads that,
// whether the item is one of Santa's gifts, a find from a delve chest, a library item or a homebrew one.
// No imports, so conditions.mjs can ask what a worn item does to its wearer's numbers.
//
// effects: {score:{str:19}, resist:[], immune:[], vulnerable:[], conditionImmune:[], advantage:['stealth','perception',
//   'spell-saves','dex-saves'], speedBonus, speedMultiplier, fly:'walk'|feet, toggle:'bat'|'wings'|'boots',
//   darkvision, darkvisionBonus, critImmune, stabilizes, blockMagicMissile, displacement, unarmoredAC,
//   riders:[{formula,type,against:[],unless:[],natural,tempHp,knockdown,lit}], charges:{max,recharge,crumbles,pool},
//   spells:[{key,name,level,timing,cost|uses|atWill,rank,dc,attack,label,pool,poolName,reference}],
//   drink:{tempHp,seconds,condition,mods,scores,cure:[]}}

const gear = (name, rarity, description, extra = {}) => ({name, rarity, description, magic: true, attunement: true, ...extra});

const spell = (key, name, level, timing = 'action') => ({key, name, level, timing});
// A wand that spends one to three charges on a bigger casting.
const wand = (pool, key, name, level, word, rank, extra = {}) => ({charges: {max: 7, recharge: '1d6+1', crumbles: true, pool},
  spells: [1, 2, 3].map(cost => ({...spell(key, name, level), cost, rank: rank(cost), label: name + ' · ' + word + ' (' + cost + ')', ...extra}))});
const bead = (key, name, level, timing, pool, title, extra = {}) =>
  ({...spell(key, name, level, timing), uses: 1, pool: 'bead:' + pool, poolName: 'Prayer beads · ' + name, label: title + ' · ' + name, ...extra});

const giftCatalog = {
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
    {bonuses: {spellAttack: 2}, weapon: true, baseWeapon: 'Quarterstaff', weaponDice: '1d6', damageType: 'bludgeoning', versatile: true, enhancement: 2}),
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

// What turns up in delve chests (delve-loot.mjs). `slot` is where a worn thing goes.
const worn = (slot, extra = {}) => ({slot, ...extra});
const loose = {attunement: false};
const blade = (baseWeapon, weaponDice, damageType, extra = {}) => ({weapon: true, baseWeapon, weaponDice, damageType, ...extra});
const longsword = extra => blade('Longsword', '1d8', 'slashing', {versatile: true, ...extra});
const staff = extra => blade('Quarterstaff', '1d6', 'bludgeoning', {versatile: true, ...extra});

export const foundCatalog = {
  'gauntlets-of-ogre-power': gear('Gauntlets of Ogre Power', 'uncommon', 'Your Strength is 19 while you wear them.', worn('gloves')),
  'winged-boots': gear('Winged Boots', 'uncommon', 'Take wing as a bonus action and fly as fast as you walk.', worn('boots')),
  'brooch-of-shielding': gear('Brooch of Shielding', 'uncommon', 'Resistance to force damage, and Magic Missile cannot harm you.'),
  'cloak-of-elvenkind': gear('Cloak of Elvenkind', 'uncommon', 'Advantage on Stealth.', worn('cloak')),
  'boots-of-elvenkind': gear('Boots of Elvenkind', 'uncommon', 'Your steps are silent: advantage on Stealth.', worn('boots', loose)),
  'periapt-of-wound-closure': gear('Periapt of Wound Closure', 'uncommon', 'If you are dying at the start of your turn, you stabilize.'),
  'wand-of-magic-missiles': gear('Wand of Magic Missiles', 'uncommon',
    'Seven charges of Magic Missile; spend 2 or 3 for more darts. Regains 1d6+1 at dawn.', loose),
  'circlet-of-blasting': gear('Circlet of Blasting', 'uncommon', 'Scorching Ray (+5 to hit) once between dawns.', worn('head', loose)),
  'adamantine-armor': gear('Adamantine Breastplate', 'uncommon', 'Critical hits against you become ordinary hits.',
    {...loose, baseArmor: 'Breastplate'}),
  'ring-of-warmth': gear('Ring of Warmth', 'uncommon', 'Resistance to cold damage.', worn('ring')),
  'ring-of-fire-resistance': gear('Ring of Fire Resistance', 'rare', 'Resistance to fire damage.', worn('ring')),
  'dragon-slayer': gear('Dragon Slayer', 'rare', 'A +1 longsword that bites dragons for 3d6 more.', {...loose, ...longsword({enhancement: 1})}),
  'giant-slayer': gear('Giant Slayer', 'rare',
    'A +1 greataxe: 2d6 more against giants, and they must pass a DC 15 Strength save or fall prone.',
    {...loose, ...blade('Greataxe', '1d12', 'slashing', {twoHanded: true, enhancement: 1})}),
  'vicious-rapier': gear('Vicious Rapier', 'rare', 'A natural 20 deals 7 more damage.',
    {...loose, ...blade('Rapier', '1d8', 'piercing', {finesse: true})}),
  'sword-of-life-stealing': gear('Sword of Life Stealing', 'rare',
    'A natural 20 drinks deep: 10 necrotic damage and 10 temporary hit points for you. Nothing from constructs or undead.', longsword()),
  'cape-of-the-mountebank': gear('Cape of the Mountebank', 'rare', 'Vanish in brimstone: Dimension Door once between dawns.', worn('cloak', loose)),
  'wand-of-lightning-bolts': gear('Wand of Lightning Bolts', 'rare',
    'Seven charges of Lightning Bolt (save DC 15); spend 2 or 3 for a bigger bolt. Regains 1d6+1 at dawn.'),
  'staff-of-healing': gear('Staff of Healing', 'rare',
    'Ten charges of Cure Wounds, Lesser Restoration and Mass Cure Wounds. Regains 1d6+4 at dawn.',
    {...staff(), classes: ['Bard', 'Cleric', 'Druid']}),
  'frost-brand': gear('Frost Brand', 'veryRare', '1d6 extra cold damage, and resistance to fire while you wield it.', longsword()),
  'staff-of-fire': gear('Staff of Fire', 'veryRare',
    'Resistance to fire, and ten charges of Burning Hands, Fireball and Wall of Fire. Regains 1d6+4 at dawn.',
    {...staff(), classes: ['Druid', 'Sorcerer', 'Warlock', 'Wizard']}),
  'belt-of-fire-giant-strength': gear('Belt of Fire Giant Strength', 'veryRare', 'Your Strength is 25 while you wear it.'),
  'holy-avenger': gear('Holy Avenger', 'legendary',
    'A +3 longsword: 2d10 extra radiant damage to fiends and undead, and advantage on your saves against spells while you wield it.',
    {...longsword({enhancement: 3}), classes: ['Paladin']}),
};
export const wondrousCatalog = {...giftCatalog, ...foundCatalog};
for (const [id, effects] of Object.entries(handEffects())) wondrousCatalog[id].effects = effects;

// Kept apart from the descriptions above so what each item does can be read in one place.
function handEffects() {
  return {
    'amulet-of-health': {score: {con: 19}},
    'cloak-of-displacement': {displacement: true},
    'belt-of-hill-giant-strength': {score: {str: 21}},
    'mantle-of-spell-resistance': {advantage: ['spell-saves']},
    'flame-tongue': {riders: [{formula: '2d6', type: 'fire', lit: true}]},
    'mace-of-disruption': {riders: [{formula: '2d6', type: 'radiant', against: ['undead', 'fiend']}]},
    'sun-blade': {riders: [{formula: '1d8', type: 'radiant', against: ['undead']}]},
    'boots-of-speed': {speedMultiplier: 2, toggle: 'boots'},
    'bracers-of-defense': {unarmoredAC: 2},
    'cloak-of-the-bat': {advantage: ['stealth'], fly: 40, toggle: 'bat'},
    'wand-of-fireballs': wand('wand', 'fireball', 'Fireball', 3, 'wand', cost => cost + 2, {dc: 15}),
    'necklace-of-prayer-beads': {spells: [
      bead('cure wounds', 'Cure Wounds', 1, 'bonus', 'curing', 'Bead of Curing', {rank: 2}),
      bead('bless', 'Bless', 1, 'action', 'blessing', 'Bead of Blessing'),
      bead('branding smite', 'Branding Smite', 2, 'bonus', 'smiting', 'Bead of Smiting')]},
    'staff-of-the-woodlands': {charges: {max: 10, recharge: '1d6+4', pool: 'staff'}, spells: [
      ['speak with animals', 'Speak with Animals', 1, 1], ['barkskin', 'Barkskin', 2, 2],
      ['locate animals or plants', 'Locate Animals or Plants', 2, 2], ['speak with plants', 'Speak with Plants', 3, 3],
      ['wall of thorns', 'Wall of Thorns', 6, 6], ['pass without trace', 'Pass without Trace', 2, 0],
    ].map(([key, name, level, cost]) => ({...spell(key, name, level), cost, label: name + ' · staff (' + cost + ')'}))},
    'gauntlets-of-ogre-power': {score: {str: 19}},
    'winged-boots': {fly: 'walk', toggle: 'wings'},
    'brooch-of-shielding': {resist: ['force'], blockMagicMissile: true},
    'cloak-of-elvenkind': {advantage: ['stealth']},
    'boots-of-elvenkind': {advantage: ['stealth']},
    'periapt-of-wound-closure': {stabilizes: true},
    'wand-of-magic-missiles': wand('missiles', 'magic missile', 'Magic Missile', 1, 'wand', cost => cost),
    'circlet-of-blasting': {spells: [{...spell('scorching ray', 'Scorching Ray', 2), uses: 1, pool: 'circlet', attack: 5, label: 'Scorching Ray · circlet'}]},
    'adamantine-armor': {critImmune: true},
    'ring-of-warmth': {resist: ['cold']},
    'ring-of-fire-resistance': {resist: ['fire']},
    'dragon-slayer': {riders: [{formula: '3d6', against: ['dragon']}]},
    'giant-slayer': {riders: [{formula: '2d6', against: ['giant'], knockdown: 15}]},
    'vicious-rapier': {riders: [{formula: '7', natural: 20}]},
    'sword-of-life-stealing': {riders: [{formula: '10', type: 'necrotic', natural: 20, tempHp: 10, unless: ['construct', 'undead']}]},
    'cape-of-the-mountebank': {spells: [{...spell('dimension door', 'Dimension Door', 4), uses: 1, pool: 'cape', label: 'Dimension Door · cape'}]},
    'wand-of-lightning-bolts': wand('lightning', 'lightning bolt', 'Lightning Bolt', 3, 'wand', cost => cost + 2, {dc: 15}),
    'staff-of-healing': {charges: {max: 10, recharge: '1d6+4', pool: 'healing'}, spells: [
      ...[1, 2, 3, 4].map(cost => ({...spell('cure wounds', 'Cure Wounds', 1), cost, rank: cost, label: 'Cure Wounds · staff (' + cost + ')'})),
      {...spell('lesser restoration', 'Lesser Restoration', 2), cost: 2, label: 'Lesser Restoration · staff (2)'},
      {...spell('mass cure wounds', 'Mass Cure Wounds', 5), cost: 5, label: 'Mass Cure Wounds · staff (5)'}]},
    'frost-brand': {resist: ['fire'], riders: [{formula: '1d6', type: 'cold'}]},
    'staff-of-fire': {resist: ['fire'], charges: {max: 10, recharge: '1d6+4', pool: 'fire'}, spells: [
      ['burning hands', 'Burning Hands', 1, 1], ['fireball', 'Fireball', 3, 3], ['wall of fire', 'Wall of Fire', 4, 4],
    ].map(([key, name, level, cost]) => ({...spell(key, name, level), cost, label: name + ' · staff (' + cost + ')'}))},
    'belt-of-fire-giant-strength': {score: {str: 25}},
    'holy-avenger': {advantage: ['spell-saves'], riders: [{formula: '2d10', type: 'radiant', against: ['fiend', 'undead']}]},
  };
}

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
const usable = (actor, item) => held(item) && (!item.attunement || bound(actor, item));
const on = (actor, item) => usable(actor, item) && (slotted(actor, item) || Boolean(item.equippedBy && ids(actor).includes(item.equippedBy)));
const find = (actor, id, test) => actor?.items?.find(item => item.wondrous === id && test(actor, item));

/** The wearer's attuned copy, wherever they carry it (spell items and the axe's curse). */
export const attunedWondrous = (actor, id) => find(actor, id, usable);
/** Attuned and actually on: in an equipment slot, or worn through the equip toggle. */
export const wornWondrous = (actor, id) => find(actor, id, on);

/** What an item does. Copies saved before items carried their own effects still find them by id. */
export const effectsOf = item => item?.effects ?? wondrousCatalog[item?.wondrous]?.effects ?? null;
const wornEffects = actor => actor?.items?.length ?
  actor.items.filter(item => effectsOf(item) && on(actor, item)).map(effectsOf) : [];
/** True when something worn has this flag (critImmune, stabilizes). */
export const itemFlag = (actor, key) => wornEffects(actor).some(effects => effects[key]);
export const itemAdvantage = (actor, kind) => !actor?.wildShape && wornEffects(actor).some(effects => effects.advantage?.includes(kind));
export const itemDarkvision = (actor, own = 0) => actor?.wildShape ? own : wornEffects(actor).reduce((range, effects) =>
  Math.max(range, effects.darkvision ?? 0, effects.darkvisionBonus && own ? own + effects.darkvisionBonus : 0), own);

/** The score a worn item sets for this ability (an Amulet of Health's 19), or 0 when nothing does. */
export const itemScore = (actor, ability) => Math.max(0, ...wornEffects(actor).map(effects => effects.score?.[ability] ?? 0));

/** How much a worn item or a drunk potion raises this ability modifier above the drinker's own. */
export function wondrousBoost(actor, ability) {
  if (!actor || actor.wildShape) return 0;
  const score = Math.max(0, ...wornEffects(actor).map(effects => effects.score?.[ability] ?? 0),
    ...(actor.conditions ?? []).map(entry => entry.scores?.[ability] ?? 0));
  return score ? Math.max(0, Math.floor((score - 10) / 2) - (actor.ability?.[ability] ?? 0)) : 0;
}

// What a button has to have switched on before a toggled power applies.
const TOGGLES = {bat: 'batFlight', wings: 'wingedFlight', boots: 'bootsOfSpeed'};

/** Status modifiers (conditions.mjs vocabulary) that items put on their owner. */
export function wondrousMods(actor) {
  if (!actor) return [];
  const mods = [], level = actor.level ?? 1, shaped = actor.wildShape;
  // Extra hit points follow the character through a shape change, or the bookkeeping would take them from the beast.
  const conSource = shaped ? {...actor, wildShape: undefined, ability: shaped.normal?.ability ?? actor.ability} : actor;
  const con = wondrousBoost(conSource, 'con');
  if (con) mods.push({maxHpBonus: con * level, ...(shaped ? {} : {saveBonus: {con}})});
  if (attunedWondrous(actor, 'berserker-axe')) mods.push({maxHpBonus: level});
  if (shaped) return mods;
  const str = wondrousBoost(actor, 'str');
  if (str) mods.push({saveBonus: {str}});
  for (const effects of wornEffects(actor)) {
    const own = {};
    for (const key of ['resist', 'immune', 'vulnerable', 'conditionImmune']) if (effects[key]?.length) own[key] = [...effects[key]];
    for (const kind of effects.advantage ?? []) {
      const ability = /^(str|dex|con|int|wis|cha)-saves$/.exec(kind)?.[1];
      if (ability) (own.save ??= {})[ability] = 'adv';
    }
    if (effects.speedBonus) own.speedBonus = effects.speedBonus;
    if (effects.blockMagicMissile) own.blockMagicMissile = true;
    if (effects.displacement && !actor.displacementDown) Object.assign(own, {attackedBy: 'dis', displacement: true});
    if (!effects.toggle || actor[TOGGLES[effects.toggle]]) {
      if (effects.speedMultiplier) own.speedMultiplier = effects.speedMultiplier;
      if (effects.fly) own.flySpeed = effects.fly === 'walk' ? actor.speed || 30 : effects.fly;
    }
    if (Object.keys(own).length) mods.push(own);
  }
  return mods;
}

/** Bracers of Defense and the like count only for someone with neither armor nor shield. */
export const bracersAC = (actor, {armor, shield} = {}) => actor?.wildShape || armor || shield ? 0 :
  Math.max(0, ...wornEffects(actor).map(effects => effects.unarmoredAC ?? 0));

const kindOf = (target, kinds) => new RegExp(kinds.join('|'), 'i').test(target?.creatureType ?? '');

/** Extra damage dice a magic weapon rolls against this target. */
export function wondrousRiders(attacker, weapon, target) {
  const riders = weapon.itemRiders ?? wondrousCatalog[weapon.wondrous]?.effects?.riders ?? [];
  return riders.filter(rider => (!rider.lit || attacker.flameLit) && (!rider.against || kindOf(target, rider.against)) &&
    !(rider.unless && kindOf(target, rider.unless)));
}
export const disrupts = (weapon, target) => weapon.wondrous === 'mace-of-disruption' && kindOf(target, ['undead', 'fiend']);

/** What the Ring of Spell Storing holds when Santa hands it over. */
export const ringStartingSpells = [spell('shield', 'Shield', 1, 'reaction'), spell('misty step', 'Misty Step', 2, 'bonus')];
export const RING_LEVELS = 5;
export const ringPool = key => 'wondrous:ring:' + key;

/** Spells and charge pools from the attuned items, in the shape item spells already take. */
export function wondrousSpells(actor) {
  const spells = [], resources = {};
  if (!actor?.items?.length || actor.wildShape) return {spells, resources};
  const add = (item, entry, resource, pool, usage = {}) => {
    if (resource) resources[resource] ??= pool;
    spells.push({name: entry.name, key: entry.key, level: entry.level, timing: entry.timing ?? 'action', source: 'PHB', edition: '2014',
      reference: entry.reference ?? 'phb|' + entry.key, prepared: true, grantedBy: item.name, components: {v: true},
      ...(entry.castingAbility ? {castingAbility: entry.castingAbility} : {}),
      ...(entry.label ? {label: entry.label} : {}),
      castUsage: {itemOnly: true, itemPower: true, itemId: 'wondrous:' + item.wondrous, ...(resource ? {resource, cost: 1, maximum: pool.maximum} : {}),
        ...(entry.rank ? {rank: entry.rank} : {}), ...usage}});
  };
  const ring = attunedWondrous(actor, 'ring-of-spell-storing');
  for (const entry of ring?.stored ?? []) {
    const pool = ringPool(ringEntryId(entry));
    if ((actor.resources?.[pool]?.current ?? entry.uses ?? 1) <= 0) continue;
    add(ring, {...entry, label: entry.name + ' · ring'}, pool,
      {name: 'Ring of Spell Storing · ' + entry.name, current: entry.uses ?? 1, maximum: entry.uses ?? 1, rest: 'manual'});
  }
  const seen = new Set();
  for (const item of actor.items) {
    const effects = effectsOf(item);
    if (!effects?.spells?.length || !item.wondrous || seen.has(item.wondrous) || !usable(actor, item)) continue;
    seen.add(item.wondrous);
    const {charges} = effects;
    for (const entry of effects.spells) {
      const extra = {...(entry.dc ? {dc: entry.dc} : {}), ...(entry.attack ? {attack: entry.attack} : {})};
      const shown = {...entry, label: entry.label ?? entry.name + ' · ' + item.name + (entry.cost > 1 ? ' (' + entry.cost + ')' : '')};
      if (entry.atWill) add(item, shown, null, {}, {atWill: true, ...extra});
      else if (entry.uses) add(item, shown, 'wondrous:' + (entry.pool ?? item.wondrous + ':' + entry.key),
        {name: entry.poolName ?? item.name + ' · ' + entry.name, current: entry.uses, maximum: entry.uses, rest: 'dawn'}, extra);
      else if (charges) add(item, shown, 'wondrous:' + (charges.pool ?? item.wondrous),
        {name: item.name + ' charges', current: charges.max, maximum: charges.max, rest: 'dawn', ...(charges.recharge ? {recharge: charges.recharge} : {})},
        {cost: entry.cost ?? 1, ...(charges.crumbles ? {crumbles: true} : {}), ...extra});
    }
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
  if (!name) return Object.keys(giftCatalog);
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
