// What the importer cannot safely read from an item's text, written by hand. Keyed by the item's name.
//   effects, bonuses, enhancement, ...  set on the item (see wondrous-items.mjs for what effects may hold)
//   handled: 'all' or the starts of the sentences these cover; the rest stay as table rulings
//   reset: drop whatever the sentence patterns found        builtin: the game already handles it by name
const drink = (drink, handled = 'all') => ({effects: {drink}, handled});
const rider = (formula, extra = {}) => ({formula, ...extra});
const HOUR = 3600;

const potions = {
  'Potion of Speed': drink({condition: 'Hasted', seconds: 60}),
  'Potion of Invisibility': drink({condition: 'Invisible', seconds: HOUR}),
  'Potion of Invulnerability': drink({condition: 'Invulnerability', seconds: 60, mods: {resistAll: true}}),
  'Potion of Heroism': drink({condition: 'Heroism', seconds: HOUR, tempHp: 10, rollModifiers: {attack: '1d4', save: '1d4'}}),
  'Potion of Flying': drink({condition: 'Flying', seconds: HOUR, fly: 'walk'}, ['When you drink this potion, you gain a flying speed']),
  'Potion of Vitality': drink({cure: ['Poisoned']}, []),
  'Elixir of Health': drink({cure: ['Blinded', 'Deafened', 'Paralyzed', 'Poisoned']}, []),
};
for (const [kind, str] of [['Hill', 21], ['Frost', 23], ['Stone', 23], ['Fire', 25], ['Cloud', 27], ['Storm', 29]]) {
  potions['Potion of ' + kind + ' Giant Strength'] = drink({condition: kind + ' Giant Strength', seconds: HOUR, scores: {str}});
}
for (const type of ['Acid', 'Cold', 'Fire', 'Force', 'Lightning', 'Necrotic', 'Poison', 'Psychic', 'Radiant', 'Thunder']) {
  potions['Potion of ' + type + ' Resistance'] = drink({condition: type + ' Resistance', seconds: HOUR, mods: {resist: [type.toLowerCase()]}});
}

// The cursed armor takes as well as gives.
const cursed = {};
const weaponTypes = ['bludgeoning', 'piercing', 'slashing'];
for (const type of weaponTypes) {
  cursed['Armor of Vulnerability (' + type[0].toUpperCase() + type.slice(1) + ')'] =
    {effects: {resist: [type], vulnerable: weaponTypes.filter(other => other !== type)}, curseBound: true, handled: 'all'};
}

// Named weapons share the game's hand-written powers, on whichever weapon they are made as.
const weapons = {
  'Flame Tongue': {wondrous: 'flame-tongue', effects: {riders: [rider('2d6', {type: 'fire', lit: true})]}, handled: 'all'},
  'Berserker Axe': {wondrous: 'berserker-axe', enhancement: 1, curseBound: true, handled: 'all'},
  'Vicious Weapon': {effects: {riders: [rider('7', {natural: 20})]}, handled: 'all'},
  'Sword of Life Stealing': {effects: {riders: [rider('10', {type: 'necrotic', natural: 20, tempHp: 10, unless: ['construct', 'undead']})]}, handled: 'all'},
  'Giant Slayer': {enhancement: 1, effects: {riders: [rider('2d6', {against: ['giant'], knockdown: 15})]}, handled: 'all'},
};

// Scale mail: armor and a resistance, plus a nose for dragons that stays with the table.
const scale = {};
for (const [color, type] of [['Black', 'acid'], ['Blue', 'lightning'], ['Brass', 'fire'], ['Bronze', 'lightning'], ['Copper', 'acid'],
  ['Gold', 'fire'], ['Green', 'poison'], ['Red', 'fire'], ['Silver', 'cold'], ['White', 'cold']]) {
  scale[color + ' Dragon Scale Mail'] = {bonuses: {ac: 1}, effects: {resist: [type]},
    rewrite: {'While wearing this armor, you gain': 'You have advantage on saving throws against the Frightful Presence and breath weapons of dragons.'}};
}
for (const bonus of [1, 2, 3]) {
  scale['+' + bonus + ' Moon Sickle'] = {enhancement: bonus, bonuses: {spellAttack: bonus, spellDC: bonus},
    handled: ['While holding this magic weapon, you gain a +']};
}

export const overrides = {
  ...potions, ...cursed, ...weapons, ...scale,
  'Periapt of Proof against Poison': {effects: {immune: ['poison'], conditionImmune: ['poisoned']}, handled: 'all'},
  'Efreeti Chain': {bonuses: {ac: 3}, effects: {immune: ['fire']},
    rewrite: {'While wearing this armor, you gain': 'You can understand and speak Primordial.'}},
  'Stone of Good Luck': {bonuses: {saves: 1}, rewrite: {'While this polished agate': 'You also gain a +1 bonus to ability checks.'}},
  'Sentinel Shield': {effects: {advantage: ['perception']},
    rewrite: {'While holding this shield, you have advantage': 'You have advantage on initiative rolls.'}},
  'Spellguard Shield': {effects: {advantage: ['spell-saves']},
    rewrite: {'While holding this shield, you have advantage': 'Spell attacks have disadvantage against you.'}},
  'Crystal Ball of Telepathy': {reset: true},
  'Helm of Brilliance': {reset: true},
  'Robe of Stars': {bonuses: {saves: 1}, effects: {charges: {max: 6, recharge: '1d6'},
    spells: [{key: 'magic missile', name: 'Magic Missile', level: 1, rank: 5, cost: 1}]},
    handled: ['You gain a +1 bonus to saving throws', 'Six of them', 'While wearing this robe, you can use an action to pull', 'Daily at dusk']},
  'Wand of Fear': {reset: true, builtin: true},
  'Staff of Frost': {reset: true, builtin: true},
};
