import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  ANIMATED_COLUMNS, ANIMATED_SHEET, COLUMNS, DELVE_SHEET, HOVERING, SHEET, TILE,
  TOMB_SHEET, delveMonsterName, isMonsterAtlasSprite, monsterSprites, monsterTile, setMonsterSprites, tombMonsterName
} from '../dist/pixel/monster-tiles.mjs';
import {MOVING, MOVING_FRAMES} from '../dist/pixel/moving-art.mjs';

// The sheet holds exactly the sprites the list names, in cells of one size.
const png = readFileSync(new URL('../dist/assets/pixel/crawl.png', import.meta.url));
assert.equal(png.readUInt32BE(16), COLUMNS * TILE);
assert.equal(png.readUInt32BE(20), Math.ceil(SHEET.length / COLUMNS) * TILE);
const animated = readFileSync(new URL('../dist/assets/pixel/fantasymonsters.png', import.meta.url));
assert.equal(animated.readUInt32BE(16), ANIMATED_COLUMNS * TILE);
assert.equal(animated.readUInt32BE(20), ANIMATED_SHEET.length * 2 * TILE);
const delve = readFileSync(new URL('../dist/assets/pixel/delvemonsters.png', import.meta.url));
assert.equal(delve.readUInt32BE(16), ANIMATED_COLUMNS * TILE);
assert.equal(delve.readUInt32BE(20), DELVE_SHEET.length * 2 * TILE);
assert.equal(new Set(DELVE_SHEET.map(([name])=>delveMonsterName(name))).size, DELVE_SHEET.length);
for (const [statName] of DELVE_SHEET) {
  const base = delveMonsterName(statName);
  assert.equal(monsterTile({name:'Renamed creature', statName, side:'hostile'}), base);
  assert.ok(isMonsterAtlasSprite(base));
}
const stockTiles = readFileSync(new URL('../dist/assets/pixel/tiles.txt', import.meta.url), 'utf8');
for (const [name, sprite] of [['Goblin','goblin'],['Skeleton','skelet'],['Orc','orc_warrior'],['Ogre','ogre']]) {
  assert.equal(monsterTile({name,side:'hostile'}),sprite);
  for (const action of ['idle','run']) for (let frame=0;frame<4;frame++) {
    assert.ok(stockTiles.includes(`${sprite}_${action}_anim_f${frame} `));
  }
}

// Sprites are the default. A player can still choose portrait tokens.
const settings = new Map();
globalThis.localStorage = {
  getItem: key => settings.get(key) ?? null,
  setItem: (key, value) => settings.set(key, value),
};
assert.equal(monsterSprites(), true);
setMonsterSprites(false);
assert.equal(monsterSprites(), false);
const reloaded = await import('../dist/pixel/monster-tiles.mjs?reload');
assert.equal(reloaded.monsterSprites(), false);
reloaded.setMonsterSprites(true);
assert.equal((await import('../dist/pixel/monster-tiles.mjs?opt-in')).monsterSprites(), true);
globalThis.localStorage.getItem = () => { throw new Error('Storage unavailable'); };
assert.equal((await import('../dist/pixel/monster-tiles.mjs?no-storage')).monsterSprites(), true);

const drow = {name: 'Drow', statName: 'Drow', side: 'hostile'};
assert.equal(monsterTile(drow), 'crawl_deep_elf_fighter');
assert.equal(monsterTile({...drow, name: 'Scout'}), 'crawl_deep_elf_fighter', 'the stat block decides');
assert.equal(monsterTile({name: 'Kuo-toa', side: 'hostile'}), 'delve_kuo_toa');
assert.equal(monsterTile({name: 'Kuo-toa Whip', side: 'hostile'}), 'delve_kuo_toa_whip');
// A chosen look is never redrawn.
for (const custom of [{tokenImage: 'abc'}, {pixelArt: {}}, {pixelSprite: 'custom'}, {pixelSprite: 'portrait'}, {hubId: 'barkeep'}]) {
  assert.equal(monsterTile({...drow, ...custom}), null, JSON.stringify(custom));
}
assert.equal(monsterTile({...drow, side: 'party'}), null, 'heroes keep their own');
assert.equal(monsterTile({...drow, side: 'party', summoner: 'hero'}), 'crawl_deep_elf_fighter');
for (const [statName,sprite] of [
  ['Giant Rat','fantasy_rat'],['Giant Bat','fantasy_bat'],['Mimic','fantasy_mimic'],['Gray Ooze','fantasy_gray_ooze'],
  ['Ochre Jelly','fantasy_ochre_jelly'],['Black Pudding','fantasy_black_pudding'],['Zombie','zombie'],['Ogre Zombie','big_zombie'],
  ['Black Bear','crawl_black_bear'],['Fire Elemental','crawl_fire_elemental'],['Wyvern','crawl_wyvern'],['Wraith','crawl_shadow_wraith'],
  ['Manticore','crawl_manticore'],['Flesh Golem','crawl_flesh_golem'],['Harpy','crawl_harpy'],['Hippogriff','crawl_hippogriff'],
  ['Hill Giant','crawl_hill_giant'],['Stone Giant','crawl_stone_giant'],['Cyclops','crawl_cyclops'],
]) {
  assert.equal(monsterTile({name:'Renamed creature',statName,side:'hostile'}),sprite);
}
assert.ok(HOVERING.has('fantasy_bat'));
assert.ok(HOVERING.has('delve_flameskull'));
assert.ok(HOVERING.has('delve_grell'));
assert.equal(monsterTile({name:'Gelatinous Cube',side:'hostile'}),'crawl_gelatinous_cube','A cube has its own silhouette, not a pool of ooze');

// Every kind of dragon has a sprite, at every age.
const dragons = ['red','black','blue','green','white','gold','silver','bronze','copper','brass',
  'amethyst','crystal','emerald','sapphire','topaz','deep','moonstone'];
for (const colour of dragons) for (const name of [`${colour} dragon wyrmling`, `young ${colour} dragon`, `Adult ${colour} Dragon`, `ancient ${colour} dragon`]) {
  const tile = monsterTile({name, side:'hostile'});
  assert.ok(tile && SHEET.includes(tile.replace('crawl_','')), name);
}
for (const [name, tile] of [['Young Red Shadow Dragon','gloom_dragon'], ['Adult Blue Dracolich','bone_dragon'],
  ['Ancient Dragon Turtle','dragon_turtle'], ['Dragon Turtle','dragon_turtle'], ['Pseudodragon','pseudodragon'],
  ['Faerie Dragon (Violet)','faerie_dragon'], ['Guard Drake','drake'], ['Ambush Drake','drake'], ['Red Greatwyrm','red_dragon'],
  ['Wyvern','wyvern'], ['Black Dragon Wyrmling','shadow_dragon']]) {
  assert.equal(monsterTile({name, side:'hostile'}), 'crawl_'+tile, name);
}
for (const name of ['Dragonclaw', 'Red Dragonborn Sorcerer', 'Drake'])
  assert.equal(monsterTile({name, side:'hostile'}), null, name);

// The moving sheet is as big as its table says, and every creature named for it has a row.
const moving = readFileSync(new URL('../dist/assets/pixel/tombmonsters.png', import.meta.url));
const rows = Object.entries(MOVING).sort(([,a], [,b]) => a.y - b.y);
assert.equal(moving.readUInt32BE(16), Math.max(...rows.map(([,row]) => row.cell)) * MOVING_FRAMES);
assert.equal(moving.readUInt32BE(20), rows.reduce((top, [base, row]) => {
  assert.equal(row.y, top, base);
  return top + row.cell;
}, 0));
for (const name of TOMB_SHEET) {
  const base = tombMonsterName(name);
  assert.ok(MOVING[base], name);
  assert.ok(isMonsterAtlasSprite(base));
  assert.equal(monsterTile({name:'Renamed creature', statName:name, side:'hostile'}), base);
}
// A book's tag or a variant in brackets is the same creature; still pictures that now move keep their names.
for (const [name, base] of [['Bodak (VGM)','tomb_bodak'], ['King of Feathers (ToA)','tomb_king_of_feathers'],
  ['Yuan-ti Malison (Type 2)','tomb_yuan_ti_malison'], ['Bone Naga (Spirit)','tomb_bone_naga'], ['Half-Ogre (Ogrillon)','crawl_ogre']]) {
  assert.equal(monsterTile({name, side:'hostile'}), base, name);
}
for (const base of Object.keys(MOVING).filter(base => !base.startsWith('tomb_'))) {
  assert.ok(base.startsWith('crawl_') ? SHEET.includes(base.slice(6)) : DELVE_SHEET.some(([name]) => delveMonsterName(name) === base), base);
}
