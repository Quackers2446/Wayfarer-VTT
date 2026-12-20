import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {COLUMNS, SHEET, TILE, monsterSprites, monsterTile, setMonsterSprites} from '../dist/pixel/monster-tiles.mjs';

// The sheet holds exactly the sprites the list names, in cells of one size.
const png = readFileSync(new URL('../dist/assets/pixel/crawl.png', import.meta.url));
assert.equal(png.readUInt32BE(16), COLUMNS * TILE);
assert.equal(png.readUInt32BE(20), Math.ceil(SHEET.length / COLUMNS) * TILE);

// Tokens stay the default; each player turns sprites on for themselves.
assert.equal(monsterSprites(), false);
setMonsterSprites(true);
assert.equal(monsterSprites(), true);

const drow = {name: 'Drow', statName: 'Drow', side: 'hostile'};
assert.equal(monsterTile(drow), 'crawl_deep_elf_fighter');
assert.equal(monsterTile({...drow, name: 'Scout'}), 'crawl_deep_elf_fighter', 'the stat block decides');
assert.equal(monsterTile({name: 'Kuo-toa', side: 'hostile'}), null, 'no honest sprite, so the token stays');
// A chosen look is never redrawn.
for (const custom of [{tokenImage: 'abc'}, {pixelArt: {}}, {pixelSprite: 'custom'}, {pixelSprite: 'portrait'}, {hubId: 'barkeep'}]) {
  assert.equal(monsterTile({...drow, ...custom}), null, JSON.stringify(custom));
}
assert.equal(monsterTile({...drow, side: 'party'}), null, 'heroes keep their own');
assert.equal(monsterTile({...drow, side: 'party', summoner: 'hero'}), 'crawl_deep_elf_fighter');
