// Hand-drawn tokens: moving their parts into animation frames, starting drawings, and turning a picture into one.
import {PIXEL_ART_SIZE as SIZE, PIXEL_ART_CHARS as CHARS, cleanPixelArt} from './pixel-art-schema.mjs';

export {cleanPixelArt};

const CELLS = SIZE * SIZE;
export const TOKEN_PARTS = [
  {code: 'b', name: 'Body', color: '#4aa3ff'},
  {code: 'h', name: 'Head', color: '#ffd23f'},
  {code: 'f', name: 'Front leg', color: '#3fd07a'},
  {code: 'k', name: 'Back leg', color: '#b46bff'},
  {code: 'a', name: 'Weapon arm', color: '#ff6b5e'},
  {code: 't', name: 'Tail', color: '#ff8ad0'},
];

const inside = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
const clamp = value => Math.max(0, Math.min(SIZE - 1, value));
const dark = color => [1, 3, 5].reduce((sum, at) => sum + parseInt(color.slice(at, at + 2), 16), 0) < 120;

export function pixelArtKey(drawing) {
  let hash = 2166136261;
  for (const char of JSON.stringify(drawing)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return 'px' + (hash >>> 0).toString(36);
}

/** The frames each pose has. */
export const TOKEN_POSES = {idle: 4, walk: 4, attack: 1};
export const TOKEN_WALK_LIFT = 3;

// How far each part has moved. A leg's horizontal motion swings the foot from the hip.
function motion(pose, frame) {
  const still = {b: [0, 0], h: [0, 0], f: [0, 0], k: [0, 0], a: [0, 0], t: [0, 0]};
  // Bodies only ever bob downwards, over the tops of the legs, so no gap opens at the hip.
  const bob = dy => Object.assign(still, {b: [0, dy], h: [0, dy], a: [0, dy]});
  if (pose === 'walk') {
    bob(frame % 2 ? 0 : 1);
    still.f = [[2, 0], [0, 0], [-2, 0], [0, -2]][frame];
    still.k = [[-2, 0], [0, -2], [2, 0], [0, 0]][frame];
    still.t = [0, [1, 0, -1, 0][frame]];
  } else if (pose === 'attack') {
    Object.assign(still, {b: [1, 0], h: [1, 0], a: [3, -1], f: [1, 0]});
  } else {
    bob(frame > 1 ? 1 : 0);
    still.t = [0, [0, 1, 0, -1][frame]];
  }
  return still;
}

const tailNeighbors = [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
const tailLinks = [[1,0],[-1,1],[0,1],[1,1]];

function paintTail(drawing, dots, [bodyX,bodyY], sway, put) {
  if(!sway){
    for(const [x,y,color] of dots) put(x+bodyX,y+bodyY,color);
    return;
  }
  const roots = dots.filter(([x,y]) => tailNeighbors.some(([dx,dy]) => {
    if(!inside(x+dx,y+dy)) return false;
    const at=(y+dy)*SIZE+x+dx,part=drawing.parts[at];
    return drawing.pixels[at]!=='.' && (part==='.' || part==='b' || part==='h');
  }));
  const right = Math.max(...dots.map(([x])=>x));
  const distances = dots.map(([x,y]) => roots.length
    ? Math.min(...roots.map(([rx,ry])=>Math.abs(x-rx)+Math.abs(y-ry))) : right-x);
  const length = Math.max(1,...distances);
  const moved = new Map(dots.map(([x,y,color],index) =>
    [y*SIZE+x,[x+bodyX,y+bodyY+Math.round(sway*distances[index]/length),color]]));
  // Fill any gaps opened by the bend, then paint the original coloured dots on top.
  for(const [x,y] of dots){
    const [toX,toY,color]=moved.get(y*SIZE+x);
    for(const [dx,dy] of tailLinks){
      if(!inside(x+dx,y+dy)) continue;
      const next=moved.get((y+dy)*SIZE+x+dx);
      if(!next) continue;
      const rise=next[1]-toY;
      if(Math.abs(rise)>1 || dy===0 && rise!==0) put(toX,toY+Math.sign(rise),color);
    }
  }
  for(const dot of moved.values()) put(...dot);
}

/** One frame's pixels, gear anchors, and lift above the ground in sprite dots. */
export function composePixelArt(drawing, pose = 'idle', frame = 0) {
  frame %= TOKEN_POSES[pose] ?? 1;
  const move = motion(pose, frame);
  // Raise the whole pose on passing steps so even an unmarked drawing has a visible stride.
  const lift = pose === 'attack' ? 2 : pose === 'walk' && frame % 2 ? TOKEN_WALK_LIFT : 0;
  const parts = {t: [], k: [], f: [], b: [], h: [], a: []};
  for (let i = 0; i < CELLS; i++) {
    if (drawing.pixels[i] === '.') continue;
    const part = drawing.parts[i] === '.' ? 'b' : drawing.parts[i];
    parts[part].push([i % SIZE, Math.floor(i / SIZE), drawing.palette[CHARS.indexOf(drawing.pixels[i])]]);
  }
  const cells = Array(CELLS).fill(null);
  const put = (x, y, color) => { if (inside(x, y)) cells[y * SIZE + x] = color; };
  // Later parts are drawn over earlier ones.
  for (const [code, dots] of Object.entries(parts)) {
    if (!dots.length) continue;
    const [dx, dy] = move[code];
    if (code === 'f' || code === 'k') {
      const ys = dots.map(dot => dot[1]), top = Math.min(...ys), height = Math.max(1, Math.max(...ys) - top);
      for (const [x, y, color] of dots) put(x + Math.round(dx * (y - top) / height), y + dy, color);
    } else if (code === 't') {
      paintTail(drawing,dots,move.b,dy,put);
    } else if (code === 'a' && dx > 1) {
      // A striking arm stretches from the shoulder rather than leaving a hole behind.
      // Dark outline dots go down first, so the stretch is not striped with ink.
      const outline = dots.filter(dot => dark(dot[2])), fill = dots.filter(dot => !dark(dot[2]));
      for (const layer of [outline, fill]) for (let step = 0; step <= dx; step++)
        for (const [x, y, color] of layer) put(x + step, y + Math.round(dy * step / dx), color);
    } else for (const [x, y, color] of dots) put(x + dx, y + dy, color);
  }
  const shift = (at, [dx, dy]) => [at[0] + dx, at[1] + dy];
  return {cells, hand: shift(drawing.hand, parts.a.length ? move.a : move.b), belt: shift(drawing.belt, move.b), lift};
}

function box(dots) {
  const at = [];
  for (let i = 0; i < CELLS; i++) if (dots[i] !== '.') at.push([i % SIZE, Math.floor(i / SIZE)]);
  if (!at.length) return null;
  const xs = at.map(dot => dot[0]), ys = at.map(dot => dot[1]);
  return {at, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys)};
}

/** A first guess for a drawing facing right: head on top, a leg each side underneath. */
export function guessParts(pixels) {
  const found = box(pixels);
  const parts = Array(CELLS).fill('.');
  if (!found) return {parts: parts.join(''), hand: [22, 23], belt: [11, 24]};
  const {at, left, right, top, bottom} = found, height = bottom - top + 1, width = right - left + 1;
  const legTop = bottom - Math.max(3, Math.round(height * .18)) + 1, neck = top + Math.round(height * .48);
  const legs = at.filter(([, y]) => y >= legTop);
  const middle = legs.reduce((sum, [x]) => sum + x, 0) / Math.max(1, legs.length);
  for (const [x, y] of at) parts[y * SIZE + x] = y >= legTop ? (x >= middle ? 'f' : 'k') : y < neck ? 'h' : 'b';
  return {parts: parts.join(''), hand: [clamp(right - 1), clamp(top + Math.round(height * .68))],
    belt: [clamp(left + Math.round(width * .3)), clamp(top + Math.round(height * .74))]};
}

// ---------- starting drawings ----------
const oval = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.05;
const block = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
const dotsAt = (...points) => (x, y) => points.some(point => point[0] === x && point[1] === y);
const INK = '#1b1622';

/** Layer shapes into a drawing; an outlined shape is edged in ink over whatever lies under it. */
function sketch(shapes, hand, belt) {
  const palette = [INK], pixels = Array(CELLS).fill('.'), parts = Array(CELLS).fill('.');
  const char = color => CHARS[palette.includes(color) ? palette.indexOf(color) : palette.push(color) - 1];
  for (const [part, color, covers, outline = true] of shapes) {
    const paint = (x, y, value) => { pixels[y * SIZE + x] = value; parts[y * SIZE + x] = part; };
    if (outline) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      if (!covers(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx, y + dy) && covers(x + dx, y + dy))) paint(x, y, char(INK));
    }
    const value = char(color);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (covers(x, y)) paint(x, y, value);
  }
  return {v: 1, palette, pixels: pixels.join(''), parts: parts.join(''), hand, belt};
}

const GREY = '#5f5a66', GREY_DARK = '#464150', PINK = '#e88d86', CLOAK = '#718038', CLOAK_DARK = '#525e27',
  HOOD = '#86592a', WHITE = '#f6f1e8', YELLOW = '#f4c542', AMBER = '#d4941f', ORANGE = '#ee7a2b', NAVY = '#3a4f8f',
  GOLD = '#d9a441', SKIN = '#e8b48c', HAIR = '#6b3f22', TUNIC = '#3f6f8f', LEATHER = '#5a3a20', CLOTH = '#4a4254';

export const TOKEN_TEMPLATES = [
  {id: 'mouse', name: 'Mouse', make: () => sketch([
    ['t', PINK, dotsAt([9, 27], [8, 27], [7, 28], [6, 28], [5, 27], [4, 26], [4, 25], [4, 24], [5, 23])],
    ['k', GREY_DARK, block(11, 26, 12, 28)], ['k', PINK, block(11, 29, 13, 29)],
    ['f', GREY, block(18, 26, 19, 28)], ['f', PINK, block(18, 29, 20, 29)],
    ['b', CLOAK, oval(15, 24, 6, 4)], ['b', CLOAK_DARK, (x, y) => oval(15, 24, 6, 4)(x, y) && y >= 26, false],
    ['h', GREY, oval(10, 12, 3.6, 3.6)], ['h', PINK, oval(10, 12, 1.8, 1.8), false],
    ['h', GREY, oval(22, 12, 3.6, 3.6)], ['h', PINK, oval(22, 12, 1.8, 1.8), false],
    ['h', HOOD, oval(16, 17.5, 7.5, 6)], ['h', GREY, oval(17, 18.5, 6, 4.4)],
    ['h', GREY, oval(21, 20, 3, 1.8), false], ['h', INK, block(15, 17, 16, 18), false], ['h', INK, block(20, 17, 21, 18), false],
    ['h', WHITE, dotsAt([15, 17], [20, 17]), false], ['h', PINK, block(23, 19, 24, 20), false],
    ['h', WHITE, dotsAt([25, 21], [26, 18]), false],
    ['a', CLOAK_DARK, block(18, 23, 20, 24)], ['a', PINK, block(21, 23, 22, 24)],
  ], [22, 23], [11, 25])},
  {id: 'duckling', name: 'Duckling', make: () => sketch([
    ['k', ORANGE, block(12, 26, 13, 28)], ['k', ORANGE, block(12, 29, 15, 29)],
    ['f', ORANGE, block(18, 26, 19, 28)], ['f', ORANGE, block(18, 29, 21, 29)],
    ['t', YELLOW, dotsAt([7, 21], [7, 22], [8, 22], [8, 23], [9, 23])],
    ['b', YELLOW, oval(15, 23.5, 7, 4)],
    ['h', YELLOW, oval(19, 16.5, 5, 5)], ['h', ORANGE, block(23, 17, 26, 19)], ['h', AMBER, block(23, 19, 25, 19), false],
    ['h', INK, block(20, 15, 21, 16), false], ['h', WHITE, dotsAt([20, 15]), false],
    ['h', NAVY, block(14, 12, 24, 12)], ['h', NAVY, block(16, 8, 21, 11)], ['h', GOLD, block(16, 11, 21, 11), false],
    ['a', AMBER, oval(14, 23, 3.6, 2.2)],
  ], [19, 23], [11, 24])},
  {id: 'adventurer', name: 'Adventurer', make: () => sketch([
    ['k', CLOTH, block(12, 24, 14, 27)], ['k', LEATHER, block(12, 28, 15, 29)],
    ['f', CLOTH, block(17, 24, 19, 27)], ['f', LEATHER, block(17, 28, 20, 29)],
    ['b', TUNIC, block(11, 17, 20, 23)], ['b', LEATHER, block(11, 22, 20, 22), false], ['b', GOLD, block(15, 22, 16, 22), false],
    ['h', SKIN, oval(16, 12, 5, 4.4)], ['h', HAIR, (x, y) => oval(15.5, 10, 6, 3.4)(x, y) && y <= 10],
    ['h', HAIR, block(10, 10, 11, 14)], ['h', INK, block(17, 12, 17, 13), false], ['h', INK, block(20, 12, 20, 13), false],
    ['a', TUNIC, block(19, 18, 21, 22)], ['a', SKIN, block(19, 23, 21, 24)],
  ], [20, 23], [12, 22])},
  {id: 'blank', name: 'Blank', make: () => ({v: 1,
    palette: [INK, WHITE, GREY, GREY_DARK, '#c8423b', ORANGE, YELLOW, '#4f9a4a', CLOAK_DARK, TUNIC, NAVY, '#8a5ac0', PINK, SKIN, HOOD, LEATHER],
    pixels: '.'.repeat(CELLS), parts: '.'.repeat(CELLS), hand: [22, 23], belt: [11, 24]})},
];

export function templateFor(actor) {
  const text = [actor?.name, actor?.species, actor?.race].join(' ').toLowerCase();
  const id = /duck/.test(text) ? 'duckling' : /mouse|\brat|meelit|pebbly|hare|halfling mouse/.test(text) ? 'mouse' : 'adventurer';
  return TOKEN_TEMPLATES.find(template => template.id === id).make();
}

// ---------- from a picture ----------
const gap = (a, b) => (a[0] - b[0]) ** 2 * 2 + (a[1] - b[1]) ** 2 * 4 + (a[2] - b[2]) ** 2 * 3;
const hex = color => '#' + color.map(part => Math.round(part).toString(16).padStart(2, '0')).join('');

/** Turn RGBA image data into a drawing: drop the backdrop, shrink, limit the colours, and ink the edge. */
export function pixelateImage(data, width, height, colors = 14) {
  const rgb = i => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
  const clear = new Uint8Array(width * height);
  for (let i = 0; i < clear.length; i++) if (data[i * 4 + 3] < 128) clear[i] = 1;
  // With no transparency, the backdrop is the colour most of the edge has, wherever it is reachable from the edge.
  if (!clear.some(Boolean)) {
    const edge = [];
    for (let x = 0; x < width; x++) edge.push(rgb(x), rgb((height - 1) * width + x));
    for (let y = 0; y < height; y++) edge.push(rgb(y * width), rgb(y * width + width - 1));
    // The middle value of each channel shrugs off a stray border or shadow.
    const paper = [0, 1, 2].map(k => edge.map(color => color[k]).sort((a, b) => a - b)[edge.length >> 1]), queue = [];
    // Loose enough for unevenly lit paper in a photo.
    const visit = i => { if (!clear[i] && gap(rgb(i), paper) < 7000) { clear[i] = 1; queue.push(i); } };
    for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
    for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
    while (queue.length) {
      const i = queue.pop(), x = i % width;
      if (x) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (i >= width) visit(i - width);
      if (i < clear.length - width) visit(i + width);
    }
  }
  let left = width, right = -1, top = height, bottom = -1;
  for (let i = 0; i < clear.length; i++) if (!clear[i]) {
    const x = i % width, y = Math.floor(i / width);
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < 0) return null;
  // Fit into 24 dots, the height of the board's other figures, leaving a row for the outline.
  const scale = Math.min(26 / (right - left + 1), 23 / (bottom - top + 1));
  const w = Math.max(1, Math.round((right - left + 1) * scale)), h = Math.max(1, Math.round((bottom - top + 1) * scale));
  const x0 = Math.floor((SIZE - w) / 2), y0 = SIZE - 2 - h + 1;
  // A line drawing covers little of each dot, so it needs much less to count.
  let solid = 0;
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) solid += clear[y * width + x] ? 0 : 1;
  const enough = solid / ((right - left + 1) * (bottom - top + 1)) < .3 ? .14 : .45;
  const cells = Array(CELLS).fill(null);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sum = [0, 0, 0];
    let seen = 0, total = 0;
    for (let sy = top + Math.floor(y / scale); sy < Math.min(bottom + 1, top + Math.ceil((y + 1) / scale)); sy++)
      for (let sx = left + Math.floor(x / scale); sx < Math.min(right + 1, left + Math.ceil((x + 1) / scale)); sx++) {
        total++;
        if (clear[sy * width + sx]) continue;
        seen++;
        rgb(sy * width + sx).forEach((part, k) => sum[k] += part);
      }
    if (seen && seen >= total * enough) cells[(y0 + y) * SIZE + x0 + x] = sum.map(part => part / seen);
  }
  const filled = cells.filter(Boolean);
  if (!filled.length) return null;
  // Pick well-spread colours, then settle them.
  const centres = [filled[0]];
  while (centres.length < colors) {
    let best = null, far = 250;
    for (const color of filled) {
      const distance = Math.min(...centres.map(centre => gap(color, centre)));
      if (distance > far) { far = distance; best = color; }
    }
    if (!best) break;
    centres.push(best);
  }
  const nearest = color => centres.reduce((best, centre, i) => gap(color, centre) < gap(color, centres[best]) ? i : best, 0);
  for (let pass = 0; pass < 4; pass++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (const color of filled) {
      const sum = sums[nearest(color)];
      color.forEach((part, k) => sum[k] += part);
      sum[3]++;
    }
    sums.forEach((sum, i) => { if (sum[3]) centres[i] = [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]]; });
  }
  const palette = [INK, ...centres.map(hex)];
  const pixels = cells.map(color => color ? CHARS[nearest(color) + 1] : '.');
  const edged = pixels.map((value, i) => value !== '.' ? value :
    [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(i % SIZE + dx, Math.floor(i / SIZE) + dy) && cells[i + dx + dy * SIZE]) ? CHARS[0] : '.').join('');
  return {v: 1, palette, pixels: edged, ...guessParts(edged)};
}
