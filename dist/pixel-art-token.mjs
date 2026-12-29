// A player's drawing or sprite as ordinary token art, for flat maps and portraits.
import {composePixelArt, pixelArtKey} from './pixel-art.mjs';
import {dress, frame, load, paintDrawing, size, spriteFor, tile} from './pixel/art.mjs';
import {beastSprite, cleanPixelPalette, raisedPortrait, stockPixelPalette} from './character-sprites.mjs';
import {tokenPortrait} from './character-token.mjs';
import {escape} from './format.mjs';

const made = new WeakMap(), byKey = new Map();
const MAX_DRAWN_PORTRAITS = 32;
export function drawnTokenArtwork(actor) {
  const drawing = actor.side === 'party' && !actor.wildShape && actor.pixelSprite === 'custom' && actor.pixelArt;
  if (!drawing) return null;
  if (made.has(drawing)) return made.get(drawing);
  const key = pixelArtKey(drawing);
  let art = byKey.get(key);
  if (art) byKey.delete(key);
  else {
    const {cells} = composePixelArt(drawing);
    const image = document.createElement('canvas'), small = paintDrawing(document.createElement('canvas'), cells);
    image.width = image.height = 256;
    const c = image.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(small, 0, 0, 256, 256);
    // The token painter reads an image's natural size.
    art = {image: Object.assign(image, {naturalWidth: 256, naturalHeight: 256}), path: key, type: 'character'};
  }
  byKey.set(key, art);
  if (byKey.size > MAX_DRAWN_PORTRAITS) byKey.delete(byKey.keys().next().value);
  made.set(drawing, art);
  return art;
}

/** Whether this creature stands on the board as a sprite, so its round token can show the same. */
export const wearsSprite = actor => !actor.wildShape && (Boolean(beastSprite(actor)) || actor.side === 'party' && !raisedPortrait(actor));

let loaded = false;
const waiting = new Set(), sprites = new Map();
function whenLoaded(onReady) {
  if (loaded) return true;
  if (onReady) waiting.add(onReady);
  load().then(() => {
    loaded = true;
    for (const callback of waiting) callback();
    waiting.clear();
  }).catch(() => {});
  return false;
}

/** The sprite, trimmed of its empty margins and set on the pale disc other token pictures use. */
function paintSprite(base, look) {
  const name = frame(base, false, 0), {w, h} = size(name);
  const small = document.createElement('canvas');
  small.width = w; small.height = h;
  const ink = small.getContext('2d', {willReadFrequently: true});
  tile(ink, name, 0, 0);
  if (look) dress(ink, look, w, h);
  const {data} = ink.getImageData(0, 0, w, h);
  let left = w, top = h, right = 0, bottom = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) {
    left = Math.min(left, x); right = Math.max(right, x + 1);
    top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
  }
  if (right <= left) return null;
  const image = document.createElement('canvas');
  image.width = image.height = 256;
  const c = image.getContext('2d');
  c.fillStyle = '#d9d2c0';
  c.fillRect(0, 0, 256, 256);
  c.imageSmoothingEnabled = false;
  const wide = right - left, tall = bottom - top, scale = 204 / Math.max(wide, tall);
  c.drawImage(small, left, top, wide, tall, 128 - wide * scale / 2, 128 - tall * scale / 2, wide * scale, tall * scale);
  return Object.assign(image, {naturalWidth: 256, naturalHeight: 256});
}

/** Token art for anyone with a sprite and no picture of their own. Null until the sprites have loaded. */
export function spriteTokenArtwork(actor, onReady) {
  if (!wearsSprite(actor) || !whenLoaded(onReady)) return null;
  const drawn = drawnTokenArtwork(actor);
  if (drawn) return drawn;
  const base = spriteFor(actor), look = stockPixelPalette(base, cleanPixelPalette(actor.pixelPalette));
  const path = 'sprite:' + base + (look ? JSON.stringify(look.swap) : '');
  if (!sprites.has(path)) {
    const image = paintSprite(base, look);
    sprites.set(path, image && {image, path, type: 'character'});
  }
  return sprites.get(path);
}

// Sheets are written as markup, so what each sprite canvas is to show is kept here until it is painted.
const looks = new Map();
const LOOK = ['name', 'pixelSprite', 'pixelPalette', 'pixelArt', 'characterClass', 'classHint', 'classRules'];

/** A character's round portrait: their own picture, else their sprite, else their initial. */
export function characterPortrait(initials, character, session) {
  const markup = tokenPortrait(initials, character.tokenImage, session);
  const actor = {...Object.fromEntries(LOOK.map(field => [field, character[field]])), side: 'party'};
  if (character.tokenImage || !wearsSprite(actor)) return markup;
  const key = JSON.stringify(actor);
  looks.set(key, actor);
  if (looks.size > 128) looks.delete(looks.keys().next().value);
  return markup + `<canvas class="character-token-portrait" data-sprite-token="${escape(key)}" hidden></canvas>`;
}

export function paintSpritePortraits(scope) {
  for (const canvas of scope.querySelectorAll('canvas[data-sprite-token]')) {
    const paint = () => {
      const actor = looks.get(canvas.dataset.spriteToken);
      const art = actor && canvas.isConnected && spriteTokenArtwork(actor, paint);
      if (!art) return;
      canvas.width = canvas.height = 144;
      const c = canvas.getContext('2d');
      c.drawImage(art.image, 0, 0, 144, 144);
      canvas.hidden = false;
      canvas.previousElementSibling.hidden = true;
    };
    paint();
  }
}
