// Azuros, drawn from their player's art in the same parts as any hand-made token.
import {PIXEL_ART_SIZE as SIZE, PIXEL_ART_CHARS as CHARS} from './pixel-art-schema.mjs';

const INK = '#1b1622';
const COLORS = {
  k: INK, w: '#fbf7f0', e: '#17121d',
  // Azuros
  Y: '#f8cc45', D: '#dc9b22', Z: '#ffe87e', o: '#f2842b', O: '#bf5517', s: '#dca84a', S: '#935a28', c: '#f0765a',
  u: '#bd4a3b', U: '#80302a', y: '#eab845', b: '#86522e',
};

/** Stack layers of rows into a drawing. Each layer is edged in ink unless `flat`. */
function paint(layers, hand, belt) {
  const palette = [INK], pixels = Array(SIZE * SIZE).fill('.'), parts = Array(SIZE * SIZE).fill('.');
  const char = color => CHARS[palette.includes(color) ? palette.indexOf(color) : palette.push(color) - 1];
  for (const {part, at: [left, top], rows, flat} of layers) {
    const dots = new Map();
    rows.forEach((row, y) => [...row].forEach((letter, x) => {
      if (letter !== '.' && left + x >= 0 && left + x < SIZE && top + y >= 0 && top + y < SIZE) dots.set((top + y) * SIZE + left + x, letter);
    }));
    const set = (i, color) => { pixels[i] = char(color); parts[i] = part; };
    if (!flat) for (const i of dots.keys()) {
      const x = i % SIZE;
      for (const next of [x ? i - 1 : -1, x < SIZE - 1 ? i + 1 : -1, i - SIZE, i + SIZE])
        if (next >= 0 && next < SIZE * SIZE && !dots.has(next)) set(next, INK);
    }
    for (const [i, letter] of dots) set(i, COLORS[letter]);
  }
  return {v: 1, palette, pixels: pixels.join(''), parts: parts.join(''), hand, belt};
}
const layer = (part, at, rows, flat = false) => ({part, at, rows, flat});

// ---------- Azuros: a duckling in a woven straw hat ----------
const azuros = paint([
  layer('t', [4, 21], [
    'Z',
    'YY.',
    'DYYY',
    '.DYYY',
    '..DYY',
  ]),
  layer('k', [12, 27], ['.oo', '.oo', 'ooooo']),
  layer('f', [19, 27], ['.oo', '.oo', 'ooooo']),
  layer('b', [6, 20], [
    '.uuu',
    'uuuuu',
    'uuyuu',
    'uuuuu',
    'UUUUU',
  ]),
  layer('b', [9, 21], [
    '...YYYYYYYY..',
    '.YYYYYYYZZYY.',
    'YYYYYYYZZZZYY',
    'YYYYYYYYZZZZY',
    'DYYYYYYYYYYYY',
    '.DDYYYYYYYYD.',
    '...DDDDDDD...',
  ]),
  layer('b', [16, 22], ['b', 'bb', '.bb', '..b'], true),
  layer('h', [10, 10], [
    '...YYYYYYYY...',
    '.YYYYYYYYYYYY.',
    '.YYYYYYYYYYYY.',
    'ZYYYYYYYYYYYYY',
    'ZYYYYYYYYYYYYY',
    'YYYYYYYYYYYYYY',
    'YYYYYYYYYYYYYY',
    'YYYYYYYYYYYYYY',
    'DYYYYYYYYYYYYY',
    '.DYYYYYYYYYYD.',
    '...DDYYYYDD...',
  ]),
  layer('h', [13, 14], ['we...we', 'ee...ee', 'ee...ee'], true),
  layer('h', [11, 17], ['cc', 'cc'], true),
  layer('h', [23, 17], ['c'], true),
  layer('h', [16, 18], [
    '..ooooooo',
    '.ooooooooook',
    'oooooooooook',
    '.OOOOOOOOkk',
    '..kkkkkk',
  ], true),
  layer('h', [8, 4], [
    '........SS',
    '.......sS',
    '......ssssss',
    '....sssSssSsss',
    '...sSsssSssSsss',
    '.sssssSssSssSssss',
    'sSssSsssSssSsssSss',
    'ssssssssssssssssss',
    'S.sS.sS.sS.sS.sS.S',
  ]),
  layer('a', [11, 23], [
    'DDDD',
    'DDDDDD',
    '.DDDDDD',
    '..OO.OO',
  ], true),
], [24, 25], [11, 25]);

export const PARTY_DRAWINGS = Object.freeze({
  azuros: {name: 'Azuros', drawing: azuros},
});
