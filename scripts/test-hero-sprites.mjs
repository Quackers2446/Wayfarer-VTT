import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {HEROES,HERO_COLUMNS,HERO_TILE} from '../dist/hero-sprites.mjs';
import {PIXEL_SPRITES,partyPixelSprite,validPixelSprite,needsPixelSprite} from '../dist/character-sprites.mjs';
import {driftwoodFloor} from '../dist/driftwood-tavern.mjs';
import {ROUND_RUG_DESIGNS} from '../dist/pixel/rugs.mjs';

test('every hero is a pickable look with a sheet row pair of its own', () => {
  const sheet = readFileSync(new URL('../dist/assets/pixel/heroes.png', import.meta.url));
  assert.equal(sheet.readUInt32BE(16), HERO_COLUMNS * HERO_TILE);
  assert.equal(sheet.readUInt32BE(20), HEROES.length * 2 * HERO_TILE);
  assert.equal(new Set(HEROES.map(hero => hero.base)).size, HEROES.length);
  for (const {base, label} of HEROES) {
    assert.ok(label && base.startsWith('hero_'));
    assert.ok(validPixelSprite(base));
    assert.equal(PIXEL_SPRITES[base], label);
    const actor = {side: 'party', name: 'Test', pixelSprite: base};
    assert.equal(partyPixelSprite(actor), base);
    assert.ok(!needsPixelSprite(actor));
  }
});

test('the hero sheet is credited with its checksum', () => {
  const credits = JSON.parse(readFileSync(new URL('../dist/assets/pixel/credits.json', import.meta.url)));
  const entry = credits.packs.find(pack => pack.file === 'assets/pixel/heroes.png');
  assert.ok(entry && entry.license === 'CC0-1.0');
  const sheet = readFileSync(new URL('../dist/assets/pixel/heroes.png', import.meta.url));
  assert.equal(createHash('sha256').update(sheet).digest('hex'), entry.sha256);
});

test('each round rug in the tavern is a design of its own', () => {
  const designs = driftwoodFloor.rugs.filter(rug => rug.round).map(rug => rug.design);
  assert.ok(designs.length >= 4);
  assert.equal(new Set(designs).size, designs.length);
  for (const design of designs) assert.ok(ROUND_RUG_DESIGNS.includes(design));
});
