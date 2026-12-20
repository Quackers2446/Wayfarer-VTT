// A hand-drawn token: a small picture, which part each dot belongs to, and where it holds and hangs things.
// Data only, so the room and account servers check it with the same code as the browser.
export const PIXEL_ART_SIZE = 32;
export const PIXEL_ART_CHARS = '0123456789abcdefghijklmnopqrstuv'; // one character per palette entry
export const PIXEL_ART_PARTS = 'bhfkat'; // body, head, front leg, back leg, weapon arm, tail

export function cleanPixelArt(value) {
  const cells = PIXEL_ART_SIZE * PIXEL_ART_SIZE;
  if (value?.v !== 1 || !Array.isArray(value.palette) || !value.palette.length || value.palette.length > PIXEL_ART_CHARS.length) return;
  if (!value.palette.every(hex => typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex))) return;
  const {pixels, parts} = value;
  if (typeof pixels !== 'string' || pixels.length !== cells || typeof parts !== 'string' || parts.length !== cells) return;
  const colors = PIXEL_ART_CHARS.slice(0, value.palette.length);
  if (![...pixels].every(char => char === '.' || colors.includes(char)) || ![...pixels].some(char => char !== '.')) return;
  if (![...parts].every(char => char === '.' || PIXEL_ART_PARTS.includes(char))) return;
  const point = at => Array.isArray(at) && at.length === 2 && at.every(n => Number.isInteger(n) && n >= 0 && n < PIXEL_ART_SIZE);
  if (!point(value.hand) || !point(value.belt)) return;
  return {v: 1, palette: value.palette.map(hex => hex.toLowerCase()), pixels, parts, hand: [...value.hand], belt: [...value.belt]};
}

export const validPixelArt = value => value == null || Boolean(cleanPixelArt(value));
