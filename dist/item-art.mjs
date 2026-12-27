// Pixel art and rarity colours for magic items: on the sheet, in chest cards and beside whoever wears them.
// Pure data and strings, so it can be drawn to SVG here or to a canvas by the board.
import {wondrousCatalog} from './wondrous-items.mjs';

export const RARITY_COLORS = {common: '#e8e4d8', uncommon: '#5fd06a', rare: '#4aa3ff', veryrare: '#c06bff', legendary: '#ffa62b'};
export const RARITY_NAMES = {common: 'Common', uncommon: 'Uncommon', rare: 'Rare', veryrare: 'Very rare', legendary: 'Legendary'};
const ORDER = Object.keys(RARITY_COLORS);

// k outline · a body · b shine · d shade · h grip or strap · c fittings · e the enchantment
export const ITEM_SHAPES = {
  sword: ['..........kk', '.........kbk', '........kbak', '.......kbak.', '......kbak..', '.....kbak...', '.kk.kbak....', '.kckbak.....',
    '..kcak......', '..khcck.....', '.khk.kk.....', 'kek.........'],
  axe: ['.....kkk....', '....kbaak...', '...kbaaakk..', '...kbaaeak..', '....kaaeadk.', '.....kkhkk..', '.....khk....', '....khk.....',
    '...khk......', '..khk.......', '.kck........', '.kk.........'],
  mace: ['.......kkk..', '......kbaak.', '.....kbaaaak', '.....kaaeaak', '.....kaaaadk', '......kaddk.', '.....khkkk..', '....khk.....',
    '...khk......', '..khk.......', '.kck........', '.kk.........'],
  staff: ['........kkk.', '.......kbeek', '.......keeek', '.......ckek.', '.......khc..', '......khk...', '.....khk....', '....khk.....',
    '...khk......', '..khk.......', '.khk........', '.kk.........'],
  wand: ['.........b..', '.......b.e.b', '........ebe.', '.......kce..', '......kak...', '.....kak....', '....kak.....', '...kak......',
    '..khk.......', '.khk........', '.kk.........', '............'],
  ring: ['....kkkk....', '...kbeeek...', '...keeeek...', '....keek....', '...kkcckk...', '..kak..kak..', '.kak....kak.', '.kak....kak.',
    '.kad....dak.', '..kad..dak..', '...kddddk...', '....kkkk....'],
  amulet: ['.h........h.', '.h........h.', '..h......h..', '...h....h...', '....h..h....', '....kcck....', '...kcaack...', '..kcabeack..',
    '..kcaeeack..', '...kcaack...', '....kcck....', '.....kk.....'],
  cloak: ['....kkkk....', '...kcbbck...', '..kaaccaak..', '..kbaaaadk..', '.kbaaaaaadk.', '.kbaaaaaadk.', '.kbaadaaddk.', 'kbaaadaaaddk',
    'kbaadaaadadk', 'kbaadaaadadk', 'kedkedkedkek', '.k..k..k..k.'],
  boots: ['............', '..kkkk......', '..kccck.....', '..kbaak.....', '..kbaak..ee.', '..kbaak.ee..', '..kbaakee...', '..kbaaakk...',
    '..kbaaaaak..', '..kaaaaaadk.', '..kdddddddk.', '..kkkkkkkkk.'],
  gauntlets: ['............', '...k.k.k....', '..kbkbkbk...', '..kakakak...', '..kakakakk..', '..kaaaaakak.', '..kbaaaaaak.', '..kbaeaaak..',
    '...kaaaak...', '...kccccck..', '...kcecccck.', '...kkkkkkk..'],
  belt: ['............', '............', '............', 'kkkkkkkkkkkk', 'khhhkccckhhk', 'khhhkceckhhk', 'khhhkceckhhk', 'khhhkccckhhk',
    'kkkkkkkkkkkk', '............', '............', '............'],
  armor: ['.kk......kk.', 'kbak....kadk', 'kbaakkkkaadk', 'kbaaaccaaadk', '.kbaaccaadk.', '.kbaaeeaadk.', '.kbaeeeeadk.', '.kbaaeeaadk.',
    '.kbaaaaaadk.', '.kcccccccck.', '..kbaaaadk..', '..kkkkkkkk..'],
  circlet: ['............', '............', '.....kk.....', '....kbek....', '...keeeek...', '.kk.keek.kk.', 'kcckkcckkcck', 'kacccccccc' + 'ak',
    '.kaaaaaaaak.', '..kkkkkkkk..', '............', '............'],
  shield: ['kkkkkkkkkkkk', 'kbaaaccaaadk', 'kbaaaccaaadk', 'kbaaceecaadk', 'kccceeeecccd', 'kbaaceecaadk', 'kbaaaccaaadk', '.kbaaccaadk.',
    '.kbaaccaadk.', '..kbaccadk..', '...kbccdk...', '....kkkk....'],
  bow: ['.kk.........', '.ckhk.......', '.c.kahk.....', '.c..kaak....', '.c...kaak...', '.c...kbhk...', '.c...kehk...', '.c...kaak...',
    '.c..kaak....', '.c.kahk.....', '.ckhk.......', '.kk.........'],
  unknown: ['............', '....kkkk....', '...keeeek...', '..keek.keek.', '..kkk..keek.', '......keek..', '.....keek...', '.....kek....',
    '.....kkk....', '.....kek....', '.....kkk....', '............'],
};

const steel = {a: '#b9c6d8', b: '#f4f8ff', d: '#7b879e', h: '#7a4a2a', c: '#e0ac46'};
const gold = {a: '#e8b84a', b: '#ffe9a6', d: '#a9762a', h: '#8a5a34', c: '#f7d77c'};
const leather = {a: '#8a5a34', b: '#b98250', d: '#5c3820', h: '#4f2f1c', c: '#e0ac46'};
const paint = (base, e) => ({...base, k: '#1b1622', e});
const cloth = (a, b, d, e, c = '#e0ac46') => ({k: '#1b1622', a, b, d, c, e, h: '#4f2f1c'});

// Every named item gets its own shape and colours.
const LOOKS = {
  'ring-of-spell-storing': ['ring', paint(steel, '#7fd4ff')],
  'amulet-of-health': ['amulet', paint(gold, '#ff5a5a')],
  'cloak-of-displacement': ['cloak', cloth('#5a4a9c', '#8b78d6', '#352a66', '#c9bcff')],
  'belt-of-hill-giant-strength': ['belt', paint(leather, '#8fbf5a')],
  'berserker-axe': ['axe', paint({...steel, a: '#9b8f94', d: '#5a4a52'}, '#ff3b30')],
  'ring-of-protection': ['ring', paint(gold, '#8fe0ff')],
  'necklace-of-prayer-beads': ['amulet', paint({...leather, a: '#c98a4a'}, '#fff2b0')],
  'elven-chain': ['armor', paint({...steel, a: '#cfe8e0', d: '#84b0a4'}, '#7fe0b0')],
  'mace-of-disruption': ['mace', paint(gold, '#fff6c0')],
  'mantle-of-spell-resistance': ['cloak', cloth('#2c6f8f', '#4aa0c4', '#1b475e', '#9fe8ff')],
  'staff-of-the-woodlands': ['staff', paint({...leather, a: '#7a9a3a'}, '#8fe05a')],
  'flame-tongue': ['sword', paint({...steel, a: '#ff9a3c', b: '#ffe58a', d: '#c9461c'}, '#ff5a1f')],
  'boots-of-speed': ['boots', paint({...leather, a: '#b8423a', b: '#e0685a', d: '#7d2a26'}, '#ffe066')],
  'sun-blade': ['sword', paint({...gold, a: '#ffe27a', b: '#fffdf0', d: '#f0b53a'}, '#fff2a0')],
  'bracers-of-defense': ['gauntlets', paint(steel, '#6fd3f0')],
  'cloak-of-the-bat': ['cloak', cloth('#332d3d', '#564c66', '#1d1926', '#b04a6a', '#8a7aa0')],
  'wand-of-fireballs': ['wand', paint({...leather, a: '#8a3a2a'}, '#ff7a1f')],
  'gauntlets-of-ogre-power': ['gauntlets', paint({...leather, a: '#8d9a6a', b: '#b9c690', d: '#56603e'}, '#ff8a4a')],
  'winged-boots': ['boots', paint({...leather, a: '#c9a66a', b: '#efd29a', d: '#8f723e'}, '#f4fbff')],
  'brooch-of-shielding': ['amulet', paint(steel, '#8f7bff')],
  'cloak-of-elvenkind': ['cloak', cloth('#3f7a4a', '#64a86c', '#27502f', '#b8f0a0')],
  'boots-of-elvenkind': ['boots', paint({...leather, a: '#4a7a4e', b: '#6fa870', d: '#2d5032'}, '#b8f0a0')],
  'periapt-of-wound-closure': ['amulet', paint(gold, '#ff8fa8')],
  'wand-of-magic-missiles': ['wand', paint({...steel, a: '#6a5a9c'}, '#c58aff')],
  'circlet-of-blasting': ['circlet', paint(gold, '#ff6a2a')],
  'adamantine-armor': ['armor', paint({...steel, a: '#4d5670', b: '#8d9ab8', d: '#2c3248', c: '#7f8aa8'}, '#8fa8ff')],
  'ring-of-warmth': ['ring', paint(gold, '#ffb05a')],
  'ring-of-fire-resistance': ['ring', paint(steel, '#ff5a3c')],
  'dragon-slayer': ['sword', paint({...steel, a: '#c8d8c0', d: '#6f8a6a'}, '#4ee07a')],
  'giant-slayer': ['axe', paint({...steel, a: '#a8b8c8'}, '#6fd3f0')],
  'vicious-rapier': ['sword', paint({...steel, a: '#c9a0a8', d: '#8a4a5a', c: '#5a2a34'}, '#ff4a6a')],
  'sword-of-life-stealing': ['sword', paint({...steel, a: '#7a4a7a', b: '#c490c4', d: '#44264a', c: '#8a8a9a'}, '#ff3a78')],
  'cape-of-the-mountebank': ['cloak', cloth('#9c2f3f', '#cc5060', '#661c2a', '#ffd35a')],
  'wand-of-lightning-bolts': ['wand', paint({...steel, a: '#4a6a9c'}, '#8ff0ff')],
  'staff-of-healing': ['staff', paint({...leather, a: '#d8c8a0'}, '#8affc0')],
  'frost-brand': ['sword', paint({...steel, a: '#9fdcff', b: '#f2fdff', d: '#4a8ac4'}, '#6fe8ff')],
  'staff-of-fire': ['staff', paint({...leather, a: '#7a2a20', h: '#8a2f22'}, '#ff8a1f')],
  'belt-of-fire-giant-strength': ['belt', paint({...leather, h: '#7a2a20'}, '#ff6a1f')],
  'holy-avenger': ['sword', paint({...gold, a: '#f0f4ff', b: '#ffffff', d: '#b8c4e0', c: '#ffc93a'}, '#ffd75a')],
};

// Anything else magical goes by its name, with the enchantment in its rarity's colour.
const NAMED = [['shield', /shield/], ['ring', /\bring\b/], ['cloak', /cloak|cape|mantle|robe/], ['boots', /boots|slippers/],
  ['gauntlets', /gauntlets|gloves|bracers|wraps/], ['belt', /belt|girdle/], ['circlet', /circlet|helm|crown|hat\b|headband|goggles/],
  ['amulet', /amulet|necklace|periapt|brooch|pendant|medallion|talisman/], ['armor', /armor|mail|breastplate|half plate|^(\+\d )?plate|leather/],
  ['bow', /bow\b/], ['wand', /\bwand\b|\brod\b/], ['staff', /staff/], ['axe', /axe\b/], ['mace', /mace|hammer|\bclub\b|flail|morningstar/],
  ['sword', /sword|blade|brand|dagger|rapier|scimitar|knife/]];

const rarityOf = value => {
  const key = String(value ?? '').toLowerCase().replace(/[^a-z]/g, '');
  return RARITY_COLORS[key] ? key : null;
};

/** How fine a magic item is, from what it says, what it is, or how strong its enchantment. */
export function itemRarity(item) {
  if (!item || item.unidentified) return null;
  const said = rarityOf(item.rarity) ?? rarityOf(wondrousCatalog[item.wondrous]?.rarity);
  if (said) return said;
  const name = String(item.name ?? '');
  const bonus = Number(item.enhancement ?? name.match(/\+([123])\b/)?.[1] ?? 0);
  if (bonus) return ['uncommon', 'rare', 'veryrare'][Math.min(3, bonus) - 1];
  if (/^potion of healing$|scroll/i.test(name)) return 'common';
  return item.magic || item.attunement ? 'uncommon' : null;
}

const known = item => wondrousCatalog[item.wondrous] ? item.wondrous :
  Object.keys(wondrousCatalog).find(id => wondrousCatalog[id].name.toLowerCase() === String(item.name ?? '').toLowerCase());

/**
 * How to draw this item, or null for something ordinary. Potions and scrolls keep their plain pictures
 * (they are not gear), and an unidentified find is a question mark.
 */
export function itemArt(item) {
  if (!item) return null;
  if (item.unidentified) return {shape: 'unknown', colors: paint(steel, '#d8b8ff'), rarity: null, color: '#b9a4d8'};
  if (/potion|scroll/i.test(item.name ?? '') || item.valueCp && !item.magic) return null;
  const rarity = itemRarity(item);
  if (!rarity) return null;
  const id = known(item), name = String(item.name ?? '').toLowerCase();
  const shape = NAMED.find(([, pattern]) => pattern.test(name))?.[0];
  const look = id && LOOKS[id] || (shape ? [shape, paint(shape === 'cloak' ? cloth('#4a5a8c', '#6f82bc', '#2e3a5e', '') :
    shape === 'boots' || shape === 'belt' ? leather : steel, RARITY_COLORS[rarity])] : null);
  return look ? {shape: look[0], colors: look[1], rarity, color: RARITY_COLORS[rarity]} : null;
}

export function itemSVG(art, className = 'item-art') {
  const rows = ITEM_SHAPES[art.shape];
  const dots = rows.map((row, y) => [...row].map((dot, x) => art.colors[dot] ?
    `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${art.colors[dot]}"/>` : '').join('')).join('');
  return `<svg class="${className}" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${dots}</svg>`;
}

/** The framed picture of an item: rarity-coloured, with a soft light behind it. Empty for ordinary things. */
export function itemBadge(item, size = '') {
  const art = itemArt(item);
  return art ? `<span class="item-badge${size ? ' is-' + size : ''}" data-rarity="${art.rarity ?? 'unknown'}" style="--rarity:${art.color}">${itemSVG(art)}</span>` : '';
}

const WEAPON_SHAPES = new Set(['sword', 'axe', 'mace', 'staff', 'wand', 'bow']);

/**
 * What shows on the board for the magic a character has on: the finest weapon in hand, and the colour
 * of the finest thing they wear.
 */
export function boardFlair(actor) {
  if (!actor?.items?.length || actor.wildShape) return null;
  const ids = [actor.id, actor.gameActorId, 'party:' + actor.id, actor.id?.replace(/^party:/, '')];
  const slots = Object.entries(actor.loadout ?? {});
  let best = null, weapon = null;
  for (const item of actor.items) {
    if ((item.quantity ?? 1) <= 0 || item.unidentified) continue;
    const slot = slots.find(([, id]) => id && id === item.instanceId)?.[0];
    if (!slot && !(item.equippedBy && ids.includes(item.equippedBy))) continue;
    if (item.attunement && !ids.includes(item.attunedBy)) continue;
    let art = itemArt(item);
    if (!art) continue;
    // A Flame Tongue is plain steel until somebody speaks the word.
    if (item.wondrous === 'flame-tongue' && !actor.flameLit) art = {...art, colors: paint(steel, '#ff5a1f')};
    const rank = ORDER.indexOf(art.rarity);
    if (!best || rank > best.rank) best = {rank, color: art.color};
    if (WEAPON_SHAPES.has(art.shape) && (!weapon || slot === 'mainHand')) {
      weapon = {...art, slot, lit: Boolean(item.wondrous === 'flame-tongue' && actor.flameLit)};
    }
  }
  if (!best) return null;
  return {color: weapon?.lit ? '#ff7a2a' : best.color, rank: best.rank, weapon};
}
