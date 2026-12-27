// Spells the caster keeps working after the casting: a fresh choice each turn while concentration holds.
import {addCondition, canSee, d20, endConcentration, lineClear, log, resolveAttackHit, savingThrow} from './combat.mjs';
import {spaceDistance as distanceFt, creatureSize, tokenSize} from './actor-space.mjs';
import {modsOf, sizeAtMost, syncStatusHp} from './conditions.mjs';
import {clampAltitude} from './elevation.mjs';
import {forcedMove} from './forced-movement.mjs';
import {DISMISSIBLE} from './utility-spells.mjs';
import {meteorsFree, meteorsThrown} from './spell-sustain.mjs';

const error = message => {throw new Error(message);};
const standing = actor => Number.isInteger(actor?.x) && !actor.dead;
const squareOf = aim => Number.isInteger(aim?.x) && Number.isInteger(aim?.y) && !aim.id;

const mark = (ctx, extra) => ({source: ctx.caster.id, concentration: ctx.caster.id, spell: ctx.rule.reference, spellLevel: ctx.rule.level,
  spellName: ctx.rule.name, statusOnly: true, ...extra});

// ── Levitate ──
export function levitate({battle, caster, target, random, map, rule}) {
  if (!standing(target)) error('Levitate needs a creature.');
  if (!sizeAtMost(creatureSize(target), 'L')) error(target.name + ' is too heavy to levitate.');
  if (target.side !== caster.side && savingThrow(target, 'con', {battle, dc: caster.spellDC, map, random}).saved) {
    log(battle, target.name + ' stays on the ground.');
    return;
  }
  target.lifted = target.lifted ?? target.altitudeFt ?? 0;
  addCondition(battle, target, 'Levitate', 600, mark({caster, rule}, {lift: 20, mods: {speedZero: true}}));
  target.altitudeFt = (target.altitudeFt ?? 0) + 20;
  if (map) clampAltitude(battle, map, target);
}

// ── Telekinesis ──
const held = (actor, caster) => actor.conditions?.find(entry => entry.spell === 'phb|telekinesis' && entry.source === caster.id);
function release(battle, caster) {
  for (const actor of battle.actors) {
    const entry = held(actor, caster);
    if (entry) {actor.conditions = actor.conditions.filter(one => one !== entry); syncStatusHp(actor);}
  }
}
/** The spellcasting check against the creature's Strength. */
function grips(battle, caster, target, random) {
  const mine = d20(caster.spellAbility ?? 0, {actor: caster, check: true, battle, random, label: caster.name + ' · Telekinesis'});
  const theirs = d20(target.ability?.str ?? target.saves?.str ?? 0, {actor: target, check: true, ability: 'str', battle, random, label: target.name + ' · Strength check'});
  log(battle, caster.name + ' pits ' + mine.total + ' against ' + target.name + '’s ' + theirs.total + '.');
  return mine.total > theirs.total;
}
function seize(ctx, target) {
  const {battle, caster, random} = ctx;
  release(battle, caster);
  if (!sizeAtMost(creatureSize(target), 'H')) {log(battle, target.name + ' is too large to lift.'); return false;}
  if (target.side !== caster.side && !grips(battle, caster, target, random)) {log(battle, target.name + ' tears free.'); return false;}
  grip(ctx, target);
  return true;
}
function grip(ctx, target) {
  const {battle, caster} = ctx;
  // Until the end of the caster's next turn: to hold on, they have to spend that turn on it.
  const until = battle.round ? {when: 'end', actor: caster.id, round: battle.round + 1} : null;
  addCondition(battle, target, 'Restrained', until ? 12 : 600, mark(ctx, {statusOnly: false, ...(until && {until})}));
}

export function telekinesis({battle, caster, target, random, map, rule}) {
  if (!standing(target)) error('Telekinesis needs a creature.');
  if (seize({battle, caster, random, map, rule}, target)) caster.concentration.sustain.targetId = target.id;
}

function moveHeld(ctx, aim) {
  const {battle, caster, random, map} = ctx, sustain = caster.concentration.sustain;
  if (aim?.id && aim.id !== sustain.targetId) {
    if (!standing(aim) || distanceFt(caster, aim) > 60 || !canSee(battle, caster, aim, map)) error('Choose a creature you can see within 60 feet.');
    return () => {if (seize(ctx, aim)) sustain.targetId = aim.id; else delete sustain.targetId;};
  }
  const target = battle.actors.find(actor => actor.id === sustain.targetId);
  if (!standing(target) || !held(target, caster)) error('You are not holding anything. Choose a creature to seize.');
  const spot = aim?.id ? {x: target.x, y: target.y} : aim;
  if (distanceFt(target, spot) > 30 || distanceFt(caster, spot) > 60 || !lineClear(battle, target, spot, map))
    error('Choose a square within 30 feet of ' + target.name + ' and 60 feet of you.');
  return () => {
    release(battle, caster);
    if (target.side !== caster.side && !grips(battle, caster, target, random)) {log(battle, target.name + ' tears free.'); delete sustain.targetId; return;}
    const squares = Math.round(Math.hypot(spot.x - target.x, spot.y - target.y));
    // forcedMove reads the centre of what it moves toward.
    const half = (tokenSize(target) - 1) / 2;
    if (squares) forcedMove(battle, target, {x: spot.x + half, y: spot.y + half}, squares * 5, map, {mode: 'toward', random});
    if (!target.dead) grip(ctx, target);
  };
}

// ── Eyebite ──
export const GAZES = [{id: 'asleep', label: 'Sleep'}, {id: 'panicked', label: 'Panic'}, {id: 'sickened', label: 'Sickness'}];
function gazeAt(ctx, target, choice) {
  const {battle, caster, random, map} = ctx, sustain = caster.concentration.sustain;
  if (choice) sustain.choice = choice;
  if (savingThrow(target, 'wis', {battle, dc: sustain.dc, map, random, frighten: sustain.choice === 'panicked'}).saved) {
    (sustain.spared ??= []).push(target.id);
    log(battle, target.name + ' meets the gaze and holds.');
    return;
  }
  const concentration = {statusOnly: false};
  if (sustain.choice === 'panicked') addCondition(battle, target, 'Frightened', 60, mark(ctx, concentration));
  else if (sustain.choice === 'sickened') addCondition(battle, target, 'Sickened', 60,
    mark(ctx, {mods: {attack: 'dis', check: 'dis'}, repeatSave: 'wis', repeatWhen: 'end', dc: sustain.dc}));
  else if (target.sleepImmune) log(battle, target.name + ' cannot be put to sleep.');
  else addCondition(battle, target, 'Asleep', 60, mark(ctx, {...concentration, ends: {onDamaged: true}}));
}
export function eyebite({battle, caster, target, options, random, map, rule}) {
  if (!standing(target)) error('Eyebite needs a creature.');
  gazeAt({battle, caster, random, map, rule}, target, options.eyebite ?? 'asleep');
}

// ── Grasping Vine ──
const vineOf = (battle, caster) => battle.actors.find(actor => actor.summoner === caster.id && actor.summonSpell === 'phb|grasping vine' && !actor.dismissed);
function lash(ctx, target, vine) {
  const {battle, caster, random, map} = ctx;
  if (savingThrow(target, 'dex', {battle, dc: caster.concentration.sustain.dc, map, random}).saved) {
    log(battle, target.name + ' slips the vine.');
    return;
  }
  const feet = Math.min(20, distanceFt(target, vine) - 5);
  if (feet > 0) forcedMove(battle, target, vine, feet, map, {mode: 'toward', random});
  else log(battle, target.name + ' is already in the vine’s reach.');
}
export function graspingVine({battle, caster, random, map, rule}) {
  const vine = vineOf(battle, caster);
  if (!vine) return;
  const prey = battle.actors.filter(actor => standing(actor) && actor.side === 'hostile' && (actor.sceneKey ?? map?.key) === map?.key &&
    distanceFt(vine, actor) <= 30 && lineClear(battle, vine, actor, map)).sort((a, b) => distanceFt(vine, a) - distanceFt(vine, b))[0];
  if (prey) lash({battle, caster, random, map, rule}, prey, vine);
}

// ── Compulsion ──
const compelled = (battle, caster) => battle.actors.filter(actor => standing(actor) &&
  actor.conditions?.some(entry => entry.spell === 'phb|compulsion' && entry.source === caster.id));
function march(ctx, aim, speedOf) {
  const {battle, caster, random, map} = ctx;
  const dx = aim.x - caster.x, dy = aim.y - caster.y;
  if (!dx && !dy) error('Choose a direction away from yourself.');
  const length = Math.hypot(dx, dy);
  // Whoever is furthest along goes first, so the column does not block itself.
  const group = compelled(battle, caster).sort((a, b) => (b.x * dx + b.y * dy) - (a.x * dx + a.y * dy));
  if (!group.length) error('Nobody is still compelled.');
  return () => {
    for (const actor of group) {
      const far = {x: actor.x + dx / length * 100, y: actor.y + dy / length * 100};
      forcedMove(battle, actor, far, speedOf(actor), map, {mode: 'toward', random, careful: true});
    }
  };
}

// ── Aura of Vitality and Dispel Evil and Good ──
function mend(ctx, aim, heal) {
  const {battle, caster, map} = ctx;
  if (!standing(aim) || distanceFt(caster, aim) > 30 || !lineClear(battle, caster, aim, map)) error('Choose a creature within 30 feet.');
  return () => heal(aim);
}

function dismiss(ctx, aim) {
  const {battle, caster, random, map} = ctx;
  if (!standing(aim) || distanceFt(caster, aim) > 5) error('Choose a creature within 5 feet.');
  if (aim.side === caster.side) {
    const broken = (aim.conditions ?? []).filter(entry => ['Charmed', 'Frightened'].includes(entry.name));
    if (!broken.length) error(aim.name + ' has no enchantment to break.');
    return () => {
      aim.conditions = aim.conditions.filter(entry => !broken.includes(entry));
      delete aim.dominateControl; delete aim.dominateOrder;
      syncStatusHp(aim);
      log(battle, aim.name + ' is freed.');
      endConcentration(battle, caster);
    };
  }
  if (!DISMISSIBLE.includes(aim.creatureType)) error(aim.name + ' is not a creature this can send home.');
  if (!Number.isFinite(caster.spellAttack)) error('Set this character’s spell attack bonus first.');
  return () => {
    const roll = d20(caster.spellAttack, {actor: caster, random, label: 'Dismissal'});
    const hit = resolveAttackHit(battle, caster, aim, roll, {map, spell: true}, random);
    log(battle, 'Dismissal · ' + roll.total + (hit ? ' hits ' : ' misses ') + aim.name + '.');
    if (hit && !savingThrow(aim, 'cha', {battle, dc: caster.spellDC, map, random}).saved) {
      aim.escaped = true;
      addCondition(battle, aim, 'Banished', 86400, {source: caster.id, statusOnly: true, mods: {banished: true, speedZero: true}});
      log(battle, aim.name + ' is sent home.');
    }
    endConcentration(battle, caster);
  };
}

// ── Melf's Minute Meteors ──
/** One or two meteors, each to its own square (or both to one), each bursting where it lands. */
function hurl(ctx, aim, {points, burst}) {
  const {battle, caster, map} = ctx, sustain = caster.concentration.sustain;
  if (meteorsThrown(battle, sustain)) error('More meteors can be hurled on your next turn.');
  const spots = (points?.length ? points : [aim]).filter(Boolean);
  if (!spots.length) error('Choose where the meteor lands.');
  if (spots.length > 2) error('Hurl one or two meteors at a time.');
  if (spots.length > sustain.meteors) error('Only one meteor is left.');
  for (const spot of spots) {
    if (!Number.isInteger(spot.x) || !Number.isInteger(spot.y) || spot.x < 0 || spot.y < 0 || spot.x >= map.cols || spot.y >= map.rows ||
      distanceFt(caster, spot) > 120 || !lineClear(battle, caster, spot, map)) error('Choose a square within 120 feet with a clear path.');
  }
  return () => {
    sustain.meteors -= spots.length;
    delete sustain.free;
    for (const spot of spots) burst(spot);
    if (!sustain.meteors) {
      log(battle, caster.name + ' has hurled the last meteor.');
      endConcentration(battle, caster);
    }
  };
}

/** The sustain modes handled here. Each checks the aim and returns the deed, so nothing is spent on a bad choice. */
export const heldActions = {
  'aura-of-vitality': (ctx, aim, {heal}) => mend(ctx, aim, heal),
  telekinesis: (ctx, aim) => {
    if (!aim?.id && !squareOf(aim)) error('Choose a creature or a square.');
    return moveHeld(ctx, aim);
  },
  eyebite: (ctx, aim, {choice}) => {
    const {battle, caster, map} = ctx, sustain = caster.concentration.sustain;
    if (!standing(aim) || aim.id === caster.id || distanceFt(caster, aim) > 60 || !canSee(battle, caster, aim, map)) error('Choose a creature you can see within 60 feet.');
    if (sustain.spared?.includes(aim.id)) error(aim.name + ' has already resisted this gaze.');
    if (modsOf(aim).banished) error(aim.name + ' is on another plane.');
    return () => gazeAt(ctx, aim, choice);
  },
  compulsion: (ctx, aim, {speedOf}) => march(ctx, aim, speedOf),
  'grasping-vine': (ctx, aim) => {
    const {battle, caster, map} = ctx, vine = vineOf(battle, caster);
    if (!vine) error('The vine has withered.');
    if (!standing(aim) || aim === vine || distanceFt(vine, aim) > 30 || !lineClear(battle, vine, aim, map)) error('Choose a creature within 30 feet of the vine.');
    return () => lash(ctx, aim, vine);
  },
  'dispel-evil-and-good': (ctx, aim) => dismiss(ctx, aim),
  meteors: hurl,
};
