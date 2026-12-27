// What a character carries, as small drawings: in hand in a fight, on the belt or back otherwise.
import {legacyEquipment, slotItem, equipmentItem} from './equipment.mjs';
import {boardFlair} from './item-art.mjs';

const COLORS = {k: '#1b1622', S: '#e8eef5', s: '#9aa7b8', W: '#a8673a', w: '#6e3f22', G: '#e0ac46', L: '#7a4a2a', l: '#4f2f1c',
  R: '#d8483d', B: '#6fd3f0', C: '#e8dfc0'};
// `grip` is the dot the hand holds; weapons are drawn pointing up.
const art = (grip, ...rows) => ({grip, rows});
export const GEAR = {
  dagger: art([2, 5], '..k..', '.kSk.', '.kSk.', '.ksk.', 'kGGGk', '.kLk.', '..k..'),
  sword: art([2, 10], '..k..', '.kSk.', '.kSk.', '.kSk.', '.kSk.', '.kSk.', '.kSk.', '.kSk.', 'kGGGk', '.kLk.', '.kLk.', '.kGk.', '..k..'),
  greatsword: art([3, 14], '...k...', '..kSk..', '.kSSsk.', '.kSSsk.', '.kSSsk.', '.kSSsk.', '.kSSsk.', '.kSSsk.', '.kSSsk.', '.kSSsk.',
    '.kSSsk.', 'kGGGGGk', 'kkkLkkk', '..kLk..', '..kLk..', '..kLk..', '..kGk..', '...k...'),
  axe: art([2, 8], '.kkk...', 'kSSsk..', 'kSSWkk.', 'kSSWsk.', 'kssWk..', '.kkWk..', '..kWk..', '..kWk..', '..kwk..', '..kwk..', '...k...'),
  greataxe: art([4, 13], '..kkWkk..', '.kSkWkSk.', 'kSSkWkSSk', 'kSSsWsSSk', 'kSSsWsSSk', '.kSkWkSk.', '..kkWkk..',
    '...kWk...', '...kWk...', '...kWk...', '...kWk...', '...kWk...', '...kwk...', '...kwk...', '...kwk...', '....k....'),
  mace: art([2, 8], '.kkk.', 'kSssk', 'kssSk', 'ksssk', '.kkk.', '.kWk.', '.kWk.', '.kwk.', '.kwk.', '.kGk.', '..k..'),
  maul: art([3, 12], 'kkkkkkk', 'kSsssSk', 'kSsssSk', 'kSsssSk', 'kkkWkkk', '..kWk..', '..kWk..', '..kWk..', '..kWk..', '..kWk..',
    '..kwk..', '..kwk..', '..kwk..', '..kwk..', '...k...'),
  staff: art([2, 11], '.kkk.', 'kWBWk', 'kWBWk', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.',
    '.kWk.', '.kwk.', '.kwk.', '.kwk.', '.kwk.', '..k..'),
  spear: art([2, 14], '..k..', '.kSk.', 'kSSsk', 'kSSsk', '.ksk.', '.kGk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.',
    '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kwk.', '.kwk.', '.kwk.', '.kwk.', '..k..'),
  bow: art([3, 9], '.kk...', 'CkWk..', 'C.kWk.', 'C..kWk', 'C..kWk', 'C...kWk', 'C...kWk', 'C...kWk', 'C...kLk', 'C...kLk', 'C...kLk',
    'C...kWk', 'C...kWk', 'C..kWk', 'C..kWk', 'C.kWk.', 'CkWk..', '.kk...'),
  crossbow: art([2, 4], '.......kk..', '......kSk..', 'kkkkkkkWCk.', 'kWWWWWWWSSk', 'kwwwkkkWCk.', '.kLk..kSk..', '.kk....kk..'),
  wand: art([1, 6], '.B.', 'kBk', 'kWk', 'kWk', 'kWk', 'kWk', 'kwk', 'kGk', '.k.'),
  shield: art([3, 3], 'kkkkkkk', 'kSRRRSk', 'kSRGRSk', 'kSGGGSk', 'kSRGRSk', '.kSRSk.', '..kSk..', '...k...'),
  spiral: art([3, 3], '..kkkk..', '.kWWWWk.', 'kWwwwwWk', 'kWwWWwWk', 'kWwWwwWk', 'kWwWWWWk', '.kWwwwk.', '..kkkk..'),
};
// Sheathed for the belt, hilt on top.
const SHEATHED = {
  dagger: art([2, 1], '.kGk.', 'kGGGk', '.kWk.', '.kWk.', '.kGk.', '..k..'),
  sword: art([2, 2], '.kGk.', '.ksk.', 'kGGGk', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kWk.', '.kGk.', '..k..'),
};
const ON_BACK = new Set(['staff', 'spear', 'bow', 'greatsword', 'greataxe', 'maul', 'crossbow']);

const SHAPES = [['crossbow', /crossbow/], ['bow', /(long|short)?bow\b/], ['greatsword', /greatsword|zweihander|claymore/],
  ['dagger', /dagger|knife|dirk|sickle|\bdarts?\b/], ['sword', /sword|rapier|scimitar|sabre|saber|cutlass/], ['greataxe', /greataxe/],
  ['axe', /axe\b/], ['maul', /\bmaul\b|greatclub/], ['mace', /mace|hammer|\bclub\b|flail|morningstar|war pick/],
  ['spear', /spear|javelin|lance\b|trident|\bpike\b|halberd|glaive/], ['staff', /staff|stave/], ['wand', /\bwand\b|\brod\b/]];
export const weaponShape = name => SHAPES.find(([, pattern]) => pattern.test(String(name ?? '').toLowerCase()))?.[0];

/** What to draw in each hand, from the loadout; an old sheet with no loadout goes by its attacks. */
export function gearFor(actor) {
  if (actor.side !== 'party' || actor.wildShape) return null;
  const managed = slot => Object.hasOwn(actor.loadout ?? {}, slot);
  const held = slot => {
    const item = slotItem(actor, slot);
    if (!item) return;
    return equipmentItem(item)?.kind === 'shield' ? 'shield' : weaponShape(item.baseWeapon ?? item.name) ?? weaponShape(item.name);
  };
  const main = managed('mainHand') ? held('mainHand') : (actor.attacks ?? [])
    .filter(attack => !attack.unarmed && !attack.spell)
    .map(attack => weaponShape(attack.baseWeapon ?? attack.name)).find(Boolean);
  const off = managed('offHand') ? held('offHand') : legacyEquipment(actor).shield ? 'shield' : undefined;
  if (!main && !off) return null;
  // An enchanted weapon in the hand takes its own colours.
  const weapon = boardFlair(actor)?.weapon, art = weapon && (weapon.slot === 'offHand' ? off : main) && weapon.colors;
  const tint = art && {[weapon.slot === 'offHand' ? 'off' : 'main']: {S: art.b, s: art.a, G: art.c, B: art.e, W: art.h, w: art.d}};
  return {...(main && {main}), ...(off && {off}), ...(tint && {tint})};
}

// Lean the top of a drawing: 1 tips it a dot sideways for every dot of height.
function lean({grip, rows}, amount) {
  const shift = row => Math.round((rows.length - 1 - row) * amount);
  const least = Math.min(shift(0), 0);
  return {grip: [grip[0] + shift(grip[1]) - least, grip[1]], rows: rows.map((row, i) => '.'.repeat(shift(i) - least) + row)};
}
const upsideDown = ({grip, rows}) => ({grip: [grip[0], rows.length - 1 - grip[1]], rows: [...rows].reverse()});

// How far a held weapon leans forward when the sprite does not say: nobody holds one bolt upright.
const RAKE = .45;

/**
 * Where each carried thing goes on a sprite `w`×`h` with these `hand` and `belt` dots, facing right.
 * Layers with `behind` are drawn under the sprite. Positions may fall outside the sprite.
 * `bob` is how far this frame's body has dipped, and `sway` how far a stride has swung the arm.
 */
export function gearLayers(gear, {w, h, hand, belt, shield, rake = RAKE}, {inHand = false, attacking = false, bob = 0, sway = 0} = {}) {
  const layers = [];
  let colors;
  const place = (drawing, x, y, behind) => layers.push({rows: drawing.rows, behind, ...(colors && {colors: {...COLORS, ...colors}}),
    x: x - drawing.grip[0], y: Math.min(y - drawing.grip[1], h - drawing.rows.length) + bob});
  const center = Math.round(w / 2);
  for (const [slot, shape] of Object.entries(gear ?? {})) {
    if (slot === 'tint') continue;
    colors = gear.tint?.[slot];
    const second = slot === 'off';
    if (shape === 'shield') {
      const face = GEAR[shield] ?? GEAR.shield;
      if (inHand) place(face, belt[0] - 2, belt[1], false);
      else place(face, center - 6, belt[1] - 3, true);
    } else if (inHand) {
      const drawing = GEAR[shape];
      const angle = shape === 'bow' || shape === 'crossbow' ? .2 + sway : rake + sway + (attacking ? .9 : 0);
      if (second) place(lean(drawing, sway - .4), belt[0] - 1, hand[1], true);
      else place(lean(drawing, angle), hand[0], hand[1], false);
    } else if (ON_BACK.has(shape)) {
      const drawing = lean(GEAR[shape], (shape === 'bow' || shape === 'crossbow' ? -.2 : -.5) + sway / 2);
      // Slung across the back with its head over the shoulder.
      place({...drawing, grip: [Math.round(drawing.rows[0].length / 2), drawing.rows.length - 1]},
        center - (second ? -3 : 3), belt[1] + 4, true);
    } else {
      const drawing = SHEATHED[shape] ?? upsideDown(GEAR[shape]);
      // Hung a little high and raked back, so it shows against the body and stays off the floor.
      place(lean(drawing, .6 + sway), belt[0] + (second ? 7 : -1), belt[1] - 2, false);
    }
  }
  return layers;
}

export function paintGear(c, layer, ox, oy, colors = layer.colors ?? COLORS) {
  layer.rows.forEach((row, y) => [...row].forEach((dot, x) => {
    if (!colors[dot]) return;
    c.fillStyle = colors[dot];
    c.fillRect(ox + layer.x + x, oy + layer.y + y, 1, 1);
  }));
}

// A weapon of pure force, for a summoned one with nobody holding it.
const SPECTRAL = {k: '#1f6f5c', S: '#e6fff4', s: '#8ff0cc', W: '#5fd9ae', w: '#3fb48e', G: '#bfffe2', L: '#4cc59d', l: '#2f9a78'};
export const SPECTRE_SIZE = 24;
export function paintSpectre(canvas, shape, angle) {
  const {rows} = lean(GEAR[shape], angle);
  canvas.width = canvas.height = SPECTRE_SIZE;
  const c = canvas.getContext('2d', {willReadFrequently: true});
  paintGear(c, {rows, x: Math.round((SPECTRE_SIZE - rows[0].length) / 2), y: SPECTRE_SIZE - rows.length}, 0, 0, SPECTRAL);
}

/** Room to leave around a sprite for what it carries (none below: sprites stand on their bottom row). */
export const GEAR_PAD = 10;

/** Draw `sprite` with its gear onto `canvas`, resizing it to fit. */
export function composeToken(canvas, sprite, gear, anchors, state) {
  const {width: w, height: h} = sprite;
  const layers = gear ? gearLayers(gear, {w, h, ...anchors}, state) : [];
  const pad = layers.length ? GEAR_PAD : 0;
  if (canvas.width !== w + pad * 2 || canvas.height !== h + pad) { canvas.width = w + pad * 2; canvas.height = h + pad; }
  const c = canvas.getContext('2d', {willReadFrequently: true});
  c.clearRect(0, 0, canvas.width, canvas.height);
  for (const layer of layers) if (layer.behind) paintGear(c, layer, pad, pad);
  c.drawImage(sprite, pad, pad);
  for (const layer of layers) if (!layer.behind) paintGear(c, layer, pad, pad);
}
