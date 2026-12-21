// What a hero stands as now, turned into a drawing, so "Draw your own" starts from it instead of from a blank figure.
import {PIXEL_ART_SIZE as SIZE, PIXEL_ART_CHARS as CHARS, cleanPixelArt} from './pixel-art-schema.mjs';
import {guessParts} from './pixel-art.mjs';
import {classPixelSprite, cleanPixelPalette, partyPixelSprite, stockPixelPalette} from './character-sprites.mjs';
import * as art from './pixel/art.mjs';

const hex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');

/** At most as many colours as a drawing may hold: nearby ones are merged, coarser until they fit. */
function fewColours(colours) {
  for (let step = 1; ; step *= 2) {
    const groups = new Map();
    for (const color of colours) {
      const key = color.map(v => Math.round(v / step)).join(',');
      groups.set(key, [...(groups.get(key) ?? []), color]);
    }
    if (groups.size <= CHARS.length || step > 128) {
      const merged = new Map();
      for (const [key, members] of groups) {
        const mean = [0, 1, 2].map(k => Math.round(members.reduce((sum, color) => sum + color[k], 0) / members.length));
        for (const member of members) merged.set(member.join(','), mean);
      }
      return merged;
    }
  }
}

/** The sprite a hero stands as now. A raised token is a picture rather than a figure, so it starts from their class's sprite. */
export const currentSprite = actor => {
  const own = partyPixelSprite({...actor, side: 'party'});
  return own && own !== 'custom' ? own : classPixelSprite(actor);
};

/** A drawing made from the standing pose of the hero's current sprite, feet on the line; undefined if the art is unavailable. */
export async function currentLookDrawing(actor) {
  try { await art.load(); } catch { return; }
  const base = currentSprite(actor);
  if (!art.availableSprite(base)) return;
  const name = art.frame(base, false, 0), {w, h} = art.size(name);
  if (w > SIZE || h > SIZE) return;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d', {willReadFrequently: true});
  art.tile(c, name, 0, 0);
  const look = art.person(actor) ?? stockPixelPalette(base, cleanPixelPalette(actor.pixelPalette));
  if (look) art.dress(c, look, w, h);
  const data = c.getImageData(0, 0, w, h).data;
  let left = w, right = -1, top = h, bottom = -1;
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] >= 128) {
    const x = i % w, y = Math.floor(i / w);
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < 0) return;
  // Centred, with the feet on the last row above the white line.
  const dx = Math.floor((SIZE - (right - left + 1)) / 2) - left, dy = SIZE - 3 - bottom;
  const seen = new Map();
  const cells = Array(SIZE * SIZE).fill(null);
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) continue;
    const at = (y + dy) * SIZE + x + dx;
    if (at < 0 || at >= cells.length) continue;
    cells[at] = [data[i], data[i + 1], data[i + 2]];
    seen.set(cells[at].join(','), cells[at]);
  }
  const merge = fewColours([...seen.values()]), palette = [], index = new Map();
  const pixels = cells.map(color => {
    if (!color) return '.';
    const final = hex(...merge.get(color.join(',')));
    if (!index.has(final)) index.set(final, palette.push(final) - 1);
    return CHARS[index.get(final)];
  }).join('');
  const guess = guessParts(pixels);
  const anchors = art.anchorsFor(base, name);
  const place = ([x, y]) => [Math.max(0, Math.min(SIZE - 1, x + dx)), Math.max(0, Math.min(SIZE - 1, y + dy))];
  return cleanPixelArt({v: 1, palette, pixels, parts: guess.parts, hand: place(anchors.hand ?? guess.hand), belt: place(anchors.belt ?? guess.belt)});
}
