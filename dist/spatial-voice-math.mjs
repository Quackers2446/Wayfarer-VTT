/** Silence beyond this distance (feet). */
export const MAX_RANGE_FT = 100;
/** Near range at full volume (feet); beyond this, volume eases down to silence at max. */
export const FULL_VOLUME_FT = 25;
export const FEET_PER_SQUARE = 5;
/** Closed doors / solid walls dampen voice but do not silence it. */
export const WALL_MUFFLE = 0.32;

/** Soft falloff from full volume to silence — ease-out so it gets a little quieter early, not a cliff. */
export function proximityGain(distanceFt, maxRange = MAX_RANGE_FT, fullVolume = FULL_VOLUME_FT) {
  if (!Number.isFinite(distanceFt) || distanceFt > maxRange) return 0;
  if (distanceFt <= fullVolume) return 1;
  const t = (distanceFt - fullVolume) / (maxRange - fullVolume);
  // Smoothstep ease-out: quietens gently at first, reaches 0 at cutoff.
  const u = Math.min(1, Math.max(0, t));
  return 1 - (u * u * (3 - 2 * u));
}

/** Distance falloff, then optional wall muffling (still audible through closed doors / walls). */
export function proximityGainWithWalls(distanceFt, walled, maxRange = MAX_RANGE_FT, fullVolume = FULL_VOLUME_FT, muffle = WALL_MUFFLE) {
  const gain = proximityGain(distanceFt, maxRange, fullVolume);
  if (!walled || gain <= 0) return gain;
  return gain * Math.min(1, Math.max(0, muffle));
}

export function feetBetween(a, b) {
  if (!a || !b) return Infinity;
  return Math.hypot(a.x - b.x, a.y - b.y) * FEET_PER_SQUARE;
}

/** True when a vision wall / closed door sits between two grid positions (windows and open doors stay clear). */
export function voiceBlockedByWalls(map, battle, from, to, lineClear) {
  if (!map || !from || !to || typeof lineClear !== "function") return false;
  const a = { x: Math.floor(from.x), y: Math.floor(from.y) };
  const b = { x: Math.floor(to.x), y: Math.floor(to.y) };
  if (a.x === b.x && a.y === b.y) return false;
  return !lineClear(map, a, b, () => false, true, battle);
}

const ENCLOSURE_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * How boxed-in a grid position feels (0 open … 1 small room).
 * Probes eight directions until a vision wall / closed door, map edge, or maxProbe squares.
 */
export function enclosureFactor(map, battle, pos, lineClear, maxProbe = 5) {
  if (!map || !pos || typeof lineClear !== "function") return 0;
  const x = Math.floor(pos.x), y = Math.floor(pos.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
  const probe = Math.max(1, Math.min(12, Math.floor(maxProbe) || 5));
  let total = 0;
  for (const [dx, dy] of ENCLOSURE_DIRS) {
    let open = probe;
    let prev = { x, y };
    for (let step = 1; step <= probe; step++) {
      const next = { x: x + dx * step, y: y + dy * step };
      if (next.x < 0 || next.y < 0 || next.x >= map.cols || next.y >= map.rows) {
        open = step - 1;
        break;
      }
      if (!lineClear(map, prev, next, () => false, true, battle)) {
        open = step - 1;
        break;
      }
      prev = next;
    }
    total += 1 - open / probe;
  }
  return Math.min(1, Math.max(0, total / ENCLOSURE_DIRS.length));
}

/** Blend listener + speaker enclosure for a mild shared room sense (listener-weighted). */
export function voiceEnclosure(map, battle, listener, speaker, lineClear) {
  const here = enclosureFactor(map, battle, listener, lineClear);
  const there = enclosureFactor(map, battle, speaker, lineClear);
  if (!listener) return there;
  if (!speaker) return here;
  return Math.min(1, here * 0.7 + there * 0.3);
}

/** Wet send level for the shared room convolver — noticeable but never cavernous. */
export const MAX_VOICE_ECHO = 0.2;
export function echoWetGain(enclosure, maxWet = MAX_VOICE_ECHO) {
  if (!Number.isFinite(enclosure) || enclosure <= 0) return 0;
  const e = Math.min(1, Math.max(0, enclosure));
  // Ease-in so light cover barely rings; small rooms get a clear soft tail.
  return maxWet * (e * e * (3 - 2 * e));
}
