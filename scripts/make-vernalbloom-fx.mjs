#!/usr/bin/env node
// Procedurally renders the Vernal Bloom animation set (no third-party footage).
//
//   node scripts/make-vernalbloom-fx.mjs [--credits]
//
// Writes transparent VP9 (yuva420p, alpha_mode=1) clips into dist/assets/animations/.  RGB is stored
// premultiplied by alpha so the clips also look right when a browser drops alpha and the board screen-blends them.
// With --credits it (re)writes the matching entries in credits.json (sha256, duration, notes).
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const out = new URL('../dist/assets/animations/', import.meta.url);

// ───────────────────────── tiny software rasteriser ─────────────────────────
const clamp = (v, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a || 1)); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - (1 - clamp(t)) ** 3;
const easeBack = t => { t = clamp(t); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
const hex = value => [parseInt(value.slice(1, 3), 16) / 255, parseInt(value.slice(3, 5), 16) / 255, parseInt(value.slice(5, 7), 16) / 255];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

class Canvas {
  constructor(width, height) { this.w = width; this.h = height; this.px = new Float32Array(width * height * 4); }
  clear() { this.px.fill(0); }
  // Paint every pixel in the box where sdf(x,y) < 0.5 with anti-aliased coverage.  mode 'over' or 'add'.
  paint(x0, y0, x1, y1, sdf, color, alpha = 1, mode = 'over') {
    if (alpha <= 0.002) return;
    const {w, h, px} = this;
    const ax = Math.max(0, Math.floor(x0)), bx = Math.min(w - 1, Math.ceil(x1)), ay = Math.max(0, Math.floor(y0)), by = Math.min(h - 1, Math.ceil(y1));
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const cover = sdf(x + .5, y + .5);
      const a = (typeof cover === 'number' ? clamp(.5 - cover) : 0) * alpha;
      if (a <= 0.002) continue;
      const i = (y * w + x) * 4;
      if (mode === 'add') {
        px[i] = Math.min(1, px[i] + color[0] * a); px[i + 1] = Math.min(1, px[i + 1] + color[1] * a); px[i + 2] = Math.min(1, px[i + 2] + color[2] * a);
        px[i + 3] = Math.min(1, px[i + 3] + a * .9);
      } else {
        const k = 1 - a;
        px[i] = color[0] * a + px[i] * k; px[i + 1] = color[1] * a + px[i + 1] * k; px[i + 2] = color[2] * a + px[i + 2] * k; px[i + 3] = a + px[i + 3] * k;
      }
    }
  }
  disc(cx, cy, r, color, alpha = 1, mode = 'over') {
    if (r <= .2) return;
    this.paint(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, (x, y) => Math.hypot(x - cx, y - cy) - r, color, alpha, mode);
  }
  // Soft radial glow: alpha falls off smoothly from the centre to `r`.
  glow(cx, cy, r, color, alpha = 1, power = 2) {
    if (r <= 1 || alpha <= .002) return;
    const {w, h, px} = this;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
      const d = Math.hypot(x + .5 - cx, y + .5 - cy) / r;
      if (d >= 1) continue;
      const a = (1 - d) ** power * alpha;
      const i = (y * w + x) * 4;
      px[i] = Math.min(1, px[i] + color[0] * a); px[i + 1] = Math.min(1, px[i + 1] + color[1] * a); px[i + 2] = Math.min(1, px[i + 2] + color[2] * a);
      px[i + 3] = Math.min(1, px[i + 3] + a);
    }
  }
  ring(cx, cy, r, width, color, alpha = 1, mode = 'over') {
    if (r <= .5) return;
    this.paint(cx - r - width, cy - r - width, cx + r + width, cy + r + width, (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - width / 2, color, alpha, mode);
  }
  capsule(ax, ay, bx, by, r0, r1, color, alpha = 1, mode = 'over') {
    const pad = Math.max(r0, r1) + 1.5;
    this.paint(Math.min(ax, bx) - pad, Math.min(ay, by) - pad, Math.max(ax, bx) + pad, Math.max(ay, by) + pad, (x, y) => {
      const pax = x - ax, pay = y - ay, bax = bx - ax, bay = by - ay;
      const t = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay || 1));
      return Math.hypot(pax - bax * t, pay - bay * t) - lerp(r0, r1, t);
    }, color, alpha, mode);
  }
  ellipse(cx, cy, rx, ry, angle, color, alpha = 1, mode = 'over') {
    if (rx <= .3 || ry <= .3) return;
    const c = Math.cos(angle), s = Math.sin(angle), pad = Math.max(rx, ry) + 1.5, m = Math.min(rx, ry);
    this.paint(cx - pad, cy - pad, cx + pad, cy + pad, (x, y) => {
      const dx = x - cx, dy = y - cy, u = dx * c + dy * s, v = -dx * s + dy * c;
      return (Math.hypot(u / rx, v / ry) - 1) * m;
    }, color, alpha, mode);
  }
  star(cx, cy, r, color, alpha = 1) {
    if (r <= .5) return;
    this.glow(cx, cy, r * 1.6, color, alpha * .55, 2.4);
    this.capsule(cx - r, cy, cx + r, cy, .3, .3, color, alpha, 'add');
    this.capsule(cx, cy - r, cx, cy + r, .3, .3, color, alpha, 'add');
    this.disc(cx, cy, r * .22, [1, 1, 1], alpha, 'add');
  }
  scaleAlpha(factor) { if (factor >= .999) return; for (let i = 0; i < this.px.length; i++) this.px[i] *= factor; }
  rgba() {
    const buffer = Buffer.alloc(this.w * this.h * 4), {px} = this;
    for (let i = 0; i < px.length; i++) buffer[i] = Math.round(clamp(px[i]) * 255);
    return buffer;
  }
}

// ───────────────────────── shared art ─────────────────────────
const palettes = [
  {petal: hex('#ff9ec4'), light: hex('#ffd6e6'), center: hex('#ffd34d')},
  {petal: hex('#fff4f8'), light: hex('#ffffff'), center: hex('#ffc533')},
  {petal: hex('#c9a2ff'), light: hex('#e8d6ff'), center: hex('#ffe27a')},
  {petal: hex('#ffe27a'), light: hex('#fff3b8'), center: hex('#ff9a3d')},
  {petal: hex('#ff7fa6'), light: hex('#ffc2d6'), center: hex('#fff0a0')},
];
const greens = {deep: hex('#1f6b34'), mid: hex('#3fa54a'), light: hex('#9bdc5c'), pale: hex('#d4ff9a'), root: hex('#6a4527'), rootLight: hex('#a8744a')};
// The meadow loop runs richer and deeper than the shared greens: a denser, more saturated leaf canopy.
const meadowGreens = {deep: hex('#155e2a'), mid: hex('#2a9c40'), light: hex('#7fd44b'), pale: hex('#c4ff8a')};

function flower(c, cx, cy, size, rotation, palette, scale = 1, alpha = 1) {
  const s = size * scale;
  if (s < 1.2 || alpha <= .01) return;
  c.glow(cx, cy, s * 1.4, palette.petal, alpha * .28, 2);
  for (let i = 0; i < 5; i++) {
    const a = rotation + i * Math.PI * 2 / 5, ox = cx + Math.cos(a) * s * .5, oy = cy + Math.sin(a) * s * .5;
    c.ellipse(ox, oy, s * .52, s * .34, a, palette.petal, alpha);
    c.ellipse(cx + Math.cos(a) * s * .56, cy + Math.sin(a) * s * .56, s * .27, s * .16, a, palette.light, alpha * .65);
  }
  c.disc(cx, cy, s * .27, palette.center, alpha);
  c.disc(cx - s * .04, cy - s * .04, s * .13, mix(palette.center, [1, 1, 1], .55), alpha * .9);
}

function leaf(c, cx, cy, length, angle, color, alpha = 1) {
  if (length < 1.5) return;
  c.ellipse(cx + Math.cos(angle) * length * .5, cy + Math.sin(angle) * length * .5, length * .5, length * .24, angle, color, alpha);
  c.capsule(cx, cy, cx + Math.cos(angle) * length * .9, cy + Math.sin(angle) * length * .9, .5, .3, mix(color, [1, 1, 1], .35), alpha * .7);
}

// Top-down grass tuft: a fan of tapered blades that sway (`sway` is an angle offset in radians).
function tuft(c, cx, cy, size, rotation, sway, shade, scale = 1, alpha = 1, pal = greens) {
  const L = size * scale;
  if (L < 2 || alpha <= .01) return;
  const count = 6;
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const base = rotation + (i - (count - 1) / 2) * .46 + sway * (.6 + .08 * i);
    const length = L * (.7 + .3 * ((i * 37) % 7) / 6);
    const mx = cx + Math.cos(base) * length * .55, my = cy + Math.sin(base) * length * .55;
    const tipAngle = base + side * .38 + sway * .5;
    const tx = mx + Math.cos(tipAngle) * length * .5, ty = my + Math.sin(tipAngle) * length * .5;
    const dark = mix(pal.deep, pal.mid, shade), light = mix(pal.mid, pal.light, shade);
    c.capsule(cx, cy, mx, my, L * .1, L * .075, dark, alpha);
    c.capsule(mx, my, tx, ty, L * .075, .5, light, alpha);
  }
}

function petalBit(c, x, y, size, angle, palette, alpha) {
  if (alpha <= .01) return;
  c.ellipse(x, y, size, size * .55, angle, palette.petal, alpha);
  c.ellipse(x - size * .15, y - size * .1, size * .5, size * .28, angle, palette.light, alpha * .7);
}

// ───────────────────────── clip definitions ─────────────────────────
const sunflower = (index, count, radius, turn = 2.399963) => ({a: index * turn, r: radius * Math.sqrt((index + .5) / count)});

// Small flowers pop where the ranger lands.
function bloomLanding(c, t) {
  const rand = rng(7), cx = c.w / 2, cy = c.h / 2, duration = 1.6;
  const fade = 1 - smooth(1.1, duration, t);
  c.glow(cx, cy, 170, greens.light, .38 * (1 - smooth(0, .8, t)) * (t > 0 ? 1 : 0), 1.6);
  c.ring(cx, cy, easeOut(t / .55) * 150, 6, greens.pale, .75 * (1 - smooth(.1, .6, t)), 'add');
  const flowers = Array.from({length: 13}, (_, i) => ({...sunflower(i, 13, 138), size: 17 + rand() * 11, rot: rand() * 6.28, pal: palettes[i % palettes.length], delay: .03 * i, tuft: rand()}));
  for (const f of flowers) {
    const u = (t - f.delay) / .32, x = cx + Math.cos(f.a) * f.r, y = cy + Math.sin(f.a) * f.r;
    tuft(c, x, y, 20, f.a, Math.sin(t * 9 + f.a) * .08, .6, easeBack(u), fade);
    flower(c, x, y, f.size, f.rot + (1 - clamp(u)) * .8, f.pal, easeBack(u), fade);
  }
  for (let i = 0; i < 20; i++) {
    const a = rand() * 6.28, speed = 70 + rand() * 120, life = .55 + rand() * .8, start = rand() * .25, u = (t - start) / life;
    if (u <= 0 || u >= 1) continue;
    const d = easeOut(u) * speed, drift = Math.sin(u * 5 + i) * 10;
    petalBit(c, cx + Math.cos(a) * d + drift, cy + Math.sin(a) * d - u * 22, 5 + rand() * 3, a + u * 5, palettes[i % palettes.length], (1 - u) * .95);
  }
  for (let i = 0; i < 7; i++) {
    const a = rand() * 6.28, r = 20 + rand() * 110, u = (t - .15 - rand() * .5) / .7;
    if (u > 0 && u < 1) c.star(cx + Math.cos(a) * r, cy + Math.sin(a) * r - u * 26, 6 * Math.sin(u * Math.PI), [1, .98, .75], .9);
  }
}

// Vines and roots erupt from the point of impact, curl around the target and bud.
function vineBurst(c, t) {
  const rand = rng(21), cx = c.w / 2, cy = c.h / 2, duration = 1.6;
  const fade = 1 - smooth(1.15, duration, t);
  c.glow(cx, cy, 140, greens.pale, .75 * (1 - smooth(0, .3, t)), 2.2);
  c.ring(cx, cy, easeOut(t / .5) * 175, 5, greens.light, .6 * (1 - smooth(.05, .5, t)), 'add');
  const path = (a0, curl, length, s) => {
    const r = s * length, a = a0 + curl * s + Math.sin(s * 9 + a0 * 3) * .09;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const root = (i, count) => ({a0: i / count * 6.28 + .3 + rand() * .3, curl: (i % 2 ? 1 : -1) * (.5 + rand() * .5), length: 110 + rand() * 60, delay: .01 * i});
  for (let i = 0; i < 6; i++) {
    const v = root(i, 6), grow = easeOut((t - v.delay) / .5);
    let [px, py] = [cx, cy];
    for (let k = 1; k <= 22; k++) {
      const s = k / 22 * grow;
      const [x, y] = path(v.a0, v.curl, v.length, s);
      c.capsule(px, py, x, y, 7.5 - 5 * s, 7.5 - 5 * (k / 22 * grow), greens.root, fade);
      c.capsule(px, py, x, y, 3.4 - 2 * s, 3.4 - 2 * s, greens.rootLight, fade * .55);
      [px, py] = [x, y];
    }
  }
  for (let i = 0; i < 9; i++) {
    const v = {a0: i / 9 * 6.28 + rand() * .4, curl: (i % 2 ? 1 : -1) * (.9 + rand() * .9), length: 150 + rand() * 80, delay: .04 + .025 * i};
    const grow = easeOut((t - v.delay) / .6);
    let [px, py] = [cx, cy];
    for (let k = 1; k <= 30; k++) {
      const s = k / 30 * grow, [x, y] = path(v.a0, v.curl, v.length, s);
      const w = 8 - 6 * s;
      c.capsule(px, py, x, y, w + 1.6, w + 1.6, greens.deep, fade);
      c.capsule(px, py, x, y, w, w, mix(greens.mid, greens.light, s), fade);
      c.capsule(px - 1, py - 1, x - 1, y - 1, w * .3, w * .3, greens.pale, fade * .55);
      [px, py] = [x, y];
    }
    for (const mark of [.3, .5, .7]) {
      if (grow <= mark) continue;
      const [x, y] = path(v.a0, v.curl, v.length, mark), heading = v.a0 + v.curl * mark + Math.PI / 2 * 0;
      const size = 20 * easeBack((grow - mark) / .25) * (1.05 - mark * .4);
      leaf(c, x, y, size, heading + 1.0, greens.mid, fade);
      leaf(c, x, y, size, heading - 1.0, greens.light, fade);
    }
    if (grow > .96) {
      const [x, y] = path(v.a0, v.curl, v.length, 1), u = (t - v.delay - .6) / .3;
      flower(c, x, y, 17, v.a0, palettes[i % palettes.length], easeBack(u), fade);
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = rand() * 6.28, u = (t - .1 - rand() * .5) / .8;
    if (u > 0 && u < 1) petalBit(c, cx + Math.cos(a) * easeOut(u) * 190, cy + Math.sin(a) * easeOut(u) * 190 - u * 20, 5, a + u * 4, palettes[i % palettes.length], (1 - u) * fade);
  }
}

// Spring's Momentum: a golden-green burst of radiance with drifting petals.
function springRadiance(c, t) {
  const rand = rng(33), cx = c.w / 2, cy = c.h / 2, duration = 1.2;
  const fade = 1 - smooth(.75, duration, t);
  c.glow(cx, cy, 210 * easeOut(t / .4 + .2), hex('#fff0a8'), .9 * (1 - smooth(0, .55, t)), 1.8);
  c.glow(cx, cy, 120, [1, 1, 1], .85 * (1 - smooth(0, .22, t)), 2.4);
  c.ring(cx, cy, easeOut(t / .5) * 215, 7, hex('#ffe58d'), .85 * (1 - smooth(.05, .5, t)), 'add');
  c.ring(cx, cy, easeOut(t / .62) * 150, 4, hex('#c8ff9a'), .8 * (1 - smooth(.1, .62, t)), 'add');
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * 6.28 + .26, grow = easeOut(t / .35), near = 24 + 20 * grow, far = near + 150 * grow * (.7 + .3 * (i % 2));
    c.capsule(cx + Math.cos(a) * near, cy + Math.sin(a) * near, cx + Math.cos(a) * far, cy + Math.sin(a) * far, .8, 5.5, hex(i % 2 ? '#fff5b8' : '#d9ff9f'), .8 * fade, 'add');
  }
  for (let i = 0; i < 14; i++) {
    const a = rand() * 6.28, r = 30 + rand() * 150, u = (t - rand() * .35) / .6;
    if (u > 0 && u < 1) c.star(cx + Math.cos(a) * r, cy + Math.sin(a) * r - u * 30, 9 * Math.sin(u * Math.PI), hex('#fff3a8'), .95);
  }
  for (let i = 0; i < 10; i++) {
    const a = rand() * 6.28, u = (t - .05 - rand() * .3) / .8;
    if (u > 0 && u < 1) petalBit(c, cx + Math.cos(a) * easeOut(u) * 175, cy + Math.sin(a) * easeOut(u) * 175 - u * 26, 6, a + u * 5, palettes[(i * 2) % 5], (1 - u) * .95);
  }
  c.scaleAlpha(1);
}

// Arrow of Renewal: a glowing arrow plunges into the ground and the whole area erupts in grass and flowers.
const REN = {R: 288, impact: .36};
function arrowBurst(c, t) {
  const rand = rng(45), cx = c.w / 2, cy = c.h / 2, duration = 2.3;
  const fade = 1 - smooth(1.85, duration, t);
  // Flight: arrives from the upper left along a shallow arc.
  const start = [48, 70], flight = clamp(t / REN.impact);
  if (t < REN.impact + .12) {
    const f = easeBack(clamp(flight)) , p = x => lerp(start[x], x ? cy : cx, clamp(flight) ** 1.6);
    const px = lerp(start[0], cx, clamp(flight) ** 1.5), py = lerp(start[1], cy, clamp(flight) ** 1.5);
    const heading = Math.atan2(cy - start[1], cx - start[0]);
    const alpha = 1 - smooth(REN.impact, REN.impact + .12, t);
    for (let k = 10; k >= 1; k--) {
      const back = k * 16, bx = px - Math.cos(heading) * back, by = py - Math.sin(heading) * back;
      c.glow(bx, by, 22 - k * 1.3, hex('#b7ff8a'), .28 * (1 - k / 11) * alpha, 1.6);
    }
    c.glow(px, py, 46, hex('#e6ffb0'), .85 * alpha, 1.8);
    const tail = [px - Math.cos(heading) * 78, py - Math.sin(heading) * 78];
    c.capsule(tail[0], tail[1], px, py, 2.2, 2.2, hex('#f4e3b2'), alpha);
    c.capsule(tail[0], tail[1], tail[0] + Math.cos(heading) * 22, tail[1] + Math.sin(heading) * 22, 4.5, 4.5, hex('#ff9ec4'), alpha);
    c.capsule(px - Math.cos(heading) * 14, py - Math.sin(heading) * 14, px + Math.cos(heading) * 12, py + Math.sin(heading) * 12, 7, .6, hex('#f2fff0'), alpha);
    c.disc(px + Math.cos(heading) * 8, py + Math.sin(heading) * 8, 4, [1, 1, 1], alpha, 'add');
    void f; void p;
  }
  const since = t - REN.impact;
  if (since > 0) {
    c.glow(cx, cy, 170 * easeOut(since / .3 + .15), hex('#eaffb0'), .95 * (1 - smooth(0, .7, since)), 1.7);
    c.glow(cx, cy, 90, [1, 1, 1], .9 * (1 - smooth(0, .18, since)), 2.2);
    c.ring(cx, cy, easeOut(since / .6) * REN.R * 1.04, 9, hex('#d6ff8e'), .85 * (1 - smooth(.05, .7, since)), 'add');
    c.ring(cx, cy, easeOut(since / .8) * REN.R * .8, 5, hex('#ffe58d'), .7 * (1 - smooth(.1, .8, since)), 'add');
    c.disc(cx, cy, REN.R, greens.mid, .16 * smooth(0, .5, since) * fade);
  }
  // Grass and flowers erupt outward from the arrow, nearest first.
  const tufts = Array.from({length: 74}, (_, i) => ({...sunflower(i, 74, REN.R - 14), rot: rand() * 6.28, size: 24 + rand() * 12, shade: rand()}));
  for (const g of tufts) {
    const x = cx + Math.cos(g.a) * g.r, y = cy + Math.sin(g.a) * g.r, delay = REN.impact + .05 + g.r / REN.R * .5;
    tuft(c, x, y, g.size, g.rot, Math.sin(t * 5 + g.a * 3) * .1, g.shade, easeBack((t - delay) / .38), fade * (1 - smooth(.86, 1, g.r / REN.R) * .45));
  }
  const blooms = Array.from({length: 36}, (_, i) => ({...sunflower(i, 36, REN.R - 22, 2.399963), size: 15 + rand() * 12, rot: rand() * 6.28, pal: palettes[i % palettes.length]}));
  for (const f of blooms) {
    const x = cx + Math.cos(f.a) * f.r, y = cy + Math.sin(f.a) * f.r, delay = REN.impact + .18 + f.r / REN.R * .55;
    flower(c, x, y, f.size, f.rot, f.pal, easeBack((t - delay) / .34), fade * (1 - smooth(.88, 1, f.r / REN.R) * .5));
  }
  // Petal burst + rising glints.
  for (let i = 0; i < 46; i++) {
    const a = rand() * 6.28, reach = 60 + rand() * (REN.R - 40), life = .8 + rand() * 1.0, u = (since - rand() * .35) / life;
    if (u <= 0 || u >= 1) continue;
    petalBit(c, cx + Math.cos(a) * easeOut(u) * reach + Math.sin(u * 6 + i) * 8, cy + Math.sin(a) * easeOut(u) * reach - u * 26, 5 + rand() * 3, a + u * 6, palettes[i % palettes.length], (1 - u) * fade);
  }
  for (let i = 0; i < 16; i++) {
    const a = rand() * 6.28, r = 20 + rand() * (REN.R - 40), u = (since - .25 - rand() * .9) / .9;
    if (u > 0 && u < 1) c.star(cx + Math.cos(a) * r, cy + Math.sin(a) * r - u * 38, 7 * Math.sin(u * Math.PI), hex('#fff3a8'), .9 * fade);
  }
}

// Zone loop: swaying meadow with flowers.  Every motion is periodic in T, so the clip loops without a seam.
const MEADOW = {R: 288, T: 4};
function meadowLoop(c, t) {
  const rand = rng(61), cx = c.w / 2, cy = c.h / 2, w = 2 * Math.PI / MEADOW.T;
  const edge = r => 1 - smooth(MEADOW.R * .74, MEADOW.R, r);
  // A denser green canopy: the meadow slightly obscures what's inside (a veil, not a fog block).
  c.disc(cx, cy, MEADOW.R, meadowGreens.mid, .17);
  c.glow(cx, cy, MEADOW.R, meadowGreens.light, .16, 1.2);
  const tufts = Array.from({length: 96}, (_, i) => ({...sunflower(i, 96, MEADOW.R - 8), rot: rand() * 6.28, size: 22 + rand() * 13, shade: rand(), phase: rand() * 6.28}));
  for (const g of tufts) tuft(c, cx + Math.cos(g.a) * g.r, cy + Math.sin(g.a) * g.r, g.size, g.rot, Math.sin(w * t + g.phase) * .12, g.shade, 1, edge(g.r), meadowGreens);
  const blooms = Array.from({length: 34}, (_, i) => ({...sunflower(i, 34, MEADOW.R - 24, 2.399963), size: 13 + rand() * 11, rot: rand() * 6.28, pal: palettes[i % palettes.length], phase: rand() * 6.28}));
  for (const f of blooms) flower(c, cx + Math.cos(f.a) * f.r, cy + Math.sin(f.a) * f.r, f.size * (1 + .06 * Math.sin(w * t + f.phase)), f.rot + .1 * Math.sin(w * t + f.phase), f.pal, 1, edge(f.r));
  for (let i = 0; i < 18; i++) {
    const a = rand() * 6.28, r = rand() * (MEADOW.R - 30), phase = rand(), u = ((t / MEADOW.T + phase) % 1), sx = cx + Math.cos(a) * r + Math.sin(u * 6.28 + i) * 6, sy = cy + Math.sin(a) * r - u * 46;
    c.star(sx, sy, 6 * Math.sin(u * Math.PI), hex('#fff3a8'), .85 * edge(r));
  }
}

const clips = [
  {id: 'vernalbloom-flowers', fps: 24, size: 400, seconds: 1.6, draw: bloomLanding, duration: 1.6,
    notes: 'Bounding Step landing: small flowers, petals and glints bloom where the ranger touches down.'},
  {id: 'vernalbloom-vines', fps: 24, size: 500, seconds: 1.6, draw: vineBurst, duration: 1.6,
    notes: 'Verdant Shot: vines and roots erupt from the point of impact, curl around the target and bud.'},
  {id: 'vernalbloom-radiance', fps: 24, size: 500, seconds: 1.2, draw: springRadiance, duration: 1.2,
    notes: "Spring's Momentum: golden-green radiant burst with petals."},
  {id: 'vernalbloom-arrow-burst', fps: 24, size: 600, seconds: 2.3, draw: arrowBurst, duration: 2.3,
    notes: 'Arrow of Renewal cast: a glowing arrow plunges into the ground and grass and flowers erupt across the area.'},
  {id: 'vernalbloom-meadow', fps: 20, size: 600, seconds: MEADOW.T, draw: meadowLoop, duration: MEADOW.T,
    notes: 'Arrow of Renewal zone loop: swaying grass and flowers, seamless over 4 seconds.'},
];

async function render(clip) {
  const frames = Math.round(clip.seconds * clip.fps), canvas = new Canvas(clip.size, clip.size);
  const file = new URL(clip.id + '.webm', out);
  const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', clip.size + 'x' + clip.size, '-r', String(clip.fps), '-i', '-',
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30', '-auto-alt-ref', '0', '-deadline', 'good', '-cpu-used', '2', '-row-mt', '1',
    '-metadata:s:v:0', 'alpha_mode=1', fileURLToPath(file)], {stdio: ['pipe', 'inherit', 'inherit']});
  const done = new Promise((resolve, reject) => { ffmpeg.on('exit', code => code ? reject(Error('ffmpeg exited ' + code)) : resolve()); ffmpeg.on('error', reject); });
  for (let frame = 0; frame < frames; frame++) {
    canvas.clear();
    clip.draw(canvas, frame / clip.fps);
    if (!ffmpeg.stdin.write(canvas.rgba())) await new Promise(resolve => ffmpeg.stdin.once('drain', resolve));
  }
  ffmpeg.stdin.end();
  await done;
  return file;
}

const withCredits = process.argv.includes('--credits');
const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7);
const creditsUrl = new URL('credits.json', out);
const credits = JSON.parse(await readFile(creditsUrl, 'utf8'));
for (const clip of clips.filter(clip => !only || clip.id === only)) {
  const file = await render(clip);
  console.log('rendered', clip.id);
  if (!withCredits) continue;
  const bytes = await readFile(file), entry = {
    id: clip.id, file: 'assets/animations/' + clip.id + '.webm',
    source: 'Wayfarer original artwork — procedurally rendered by scripts/make-vernalbloom-fx.mjs (no third-party footage)',
    sha256: createHash('sha256').update(bytes).digest('hex'), duration: clip.duration,
    notes: clip.notes + ' Transparent VP9 (yuva420p, alpha_mode=1) with alpha-premultiplied RGB so screen-blend fallbacks look correct.',
  };
  const index = credits.clips.findIndex(existing => existing.id === clip.id);
  if (index >= 0) credits.clips[index] = entry; else credits.clips.push(entry);
}
if (withCredits) {
  // Keep the file's existing ASCII-escaped style so diffs stay small.
  const text = JSON.stringify(credits, null, 2).replace(/[\u007f-\uffff]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0'));
  await writeFile(creditsUrl, text + '\n');
  console.log('credits.json updated (' + credits.clips.length + ' clips).');
}
