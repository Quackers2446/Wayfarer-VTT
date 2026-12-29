/** Elevation: altitude, feature height, ceilings, and 3D helpers. */

import { actorCells, overlaps, tokenSize } from "./actor-space.mjs";
import { conditionEntry, modsOf } from "./conditions.mjs";
import { regionAt } from "./encounters.mjs";
import { cellCenter } from "./map-grid.mjs";
import { floorBandDeckAt, floorBandGroundAt, floorBandSteepAt } from "./map-walls.mjs";

const occupies = (actor) => Number.isInteger(actor?.x) && Number.isInteger(actor?.y);

/** Walk-up without climb/fly is allowed up to this rise (ft). */
export const WALK_STEP_FT = 5;

/** Height above local ground (feet). */
export function altitudeOf(actor) {
  const value = Number(actor?.altitudeFt);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Headroom indoors, unless a room or the DM says otherwise. Tall enough to get well clear of a foe. */
export const INDOOR_CEILING_FT = 30;

/** True when the actor is standing on a pass-under deck. */
export function actorOnDeck(actor) {
  return Boolean(actor?.onDeck);
}

/** Feature-only platform top for a cell (feet). */
export function featureGroundAt(battle, x, y) {
  let top = 0;
  for (const feature of battle?.features ?? []) {
    const height = Number(feature?.heightFt);
    if (!Number.isFinite(height) || height <= 0) continue;
    if (!Number.isInteger(feature.x) || !Number.isInteger(feature.y)) continue;
    if (feature.x === x && feature.y === y) top = Math.max(top, height);
  }
  return top;
}

/**
 * Walkable lower ground at a cell (solid floor bands + features).
 * Pass-under decks are ignored so the stream under a bridge stays at 0.
 */
export function lowerGroundAt(battle, x, y) {
  const bandTop = floorBandGroundAt(battle?.wallData, x, y);
  if (bandTop != null) return bandTop;
  return featureGroundAt(battle, x, y);
}

/** True where climbing the ground costs extra movement. */
export function steepAt(battle, x, y) {
  return floorBandSteepAt(battle?.wallData, x, y);
}

/** Pass-under deck height at a cell, or null when none. */
export function deckAt(battle, x, y) {
  const deck = floorBandDeckAt(battle?.wallData, x, y);
  return deck == null ? null : deck;
}

/**
 * Absolute ground at a cell for unbound / lower-surface queries.
 * Pass-under decks do not raise this — use deckAt / groundUnder for standing height.
 */
export function absoluteGroundAt(battle, x, y) {
  return lowerGroundAt(battle, x, y);
}

/** Top height used by movement / elevation (lower surface). */
export function groundHeightAt(battle, x, y) {
  return absoluteGroundAt(battle, x, y);
}

/** Max lower ground under the actor's footprint. */
export function lowerGroundUnder(battle, actor) {
  if (!occupies(actor)) return 0;
  let top = null;
  for (const cell of actorCells(actor)) {
    const ground = lowerGroundAt(battle, cell.x, cell.y);
    top = top == null ? ground : Math.max(top, ground);
  }
  return top ?? 0;
}

/** Max deck height under the footprint, or null. */
export function deckUnder(battle, actor) {
  if (!occupies(actor)) return null;
  let top = null;
  for (const cell of actorCells(actor)) {
    const deck = deckAt(battle, cell.x, cell.y);
    if (deck == null) continue;
    top = top == null ? deck : Math.max(top, deck);
  }
  return top;
}

/**
 * Standing surface under the actor: deck when bound and a deck exists,
 * otherwise lower ground (solid bands / features).
 */
export function groundUnder(battle, actor) {
  if (!occupies(actor)) return 0;
  const lower = lowerGroundUnder(battle, actor);
  const deck = deckUnder(battle, actor);
  if (actorOnDeck(actor) && deck != null) return Math.max(lower, deck);
  return lower;
}

/**
 * Choose standing surface after a move or landing.
 * @param {number} absolute desired absolute feet
 * @param {{preferDeck?: boolean}} options
 */
export function bindStandingSurface(battle, actor, absolute, { preferDeck = false } = {}) {
  const lower = lowerGroundUnder(battle, actor);
  const deck = deckUnder(battle, actor);
  const target = Number.isFinite(absolute) ? absolute : lower;
  if (deck != null && (preferDeck || Math.abs(target - deck) <= WALK_STEP_FT || target >= deck)) {
    if (preferDeck || target >= deck - WALK_STEP_FT) {
      actor.onDeck = true;
      actor.altitudeFt = Math.max(0, target - deck);
      if (actor.altitudeFt === 0) delete actor.altitudeFt;
      else actor.altitudeFt = Math.round(actor.altitudeFt / 5) * 5 || actor.altitudeFt;
      actor.absoluteAltitudeFt = deck + altitudeOf(actor);
      return { ground: deck, absolute: actor.absoluteAltitudeFt, onDeck: true };
    }
  }
  delete actor.onDeck;
  actor.altitudeFt = Math.max(0, target - lower);
  if (actor.altitudeFt === 0) delete actor.altitudeFt;
  else actor.altitudeFt = Math.round(actor.altitudeFt / 5) * 5 || actor.altitudeFt;
  actor.absoluteAltitudeFt = lower + altitudeOf(actor);
  return { ground: lower, absolute: actor.absoluteAltitudeFt, onDeck: false };
}

/** Absolute height above map zero (ground under feet + altitude). */
export function absoluteAltitude(battle, actor) {
  if (Number.isFinite(actor?.absoluteAltitudeFt)) return Math.max(0, actor.absoluteAltitudeFt);
  return groundUnder(battle, actor) + altitudeOf(actor);
}

/**
 * High ground: a creature standing (not flying) at least 5 ft above a standing foe attacks with advantage.
 * It comes from raised floor (daises, galleries, ledges), so flying never earns it.
 */
export function hasHighGround(battle, attacker, target) {
  if (!battle || !occupies(attacker) || !occupies(target)) return false;
  if (altitudeOf(attacker) > 0 || altitudeOf(target) > 0) return false;
  return groundUnder(battle, attacker) - groundUnder(battle, target) >= WALK_STEP_FT;
}

/** Refresh cached absoluteAltitudeFt used by distance checks. */
export function syncAbsoluteAltitude(battle, actor) {
  if (!actor) return 0;
  const absolute = groundUnder(battle, actor) + altitudeOf(actor);
  actor.absoluteAltitudeFt = absolute;
  return absolute;
}

/** On foot, the cached height is just the ground under the actor: drop one left over from another floor. */
export function settleAltitude(battle, actor) {
  if (actor && altitudeOf(actor) === 0) syncAbsoluteAltitude(battle, actor);
}

/** How high something stands, worked out from where it is: nothing cached. A body lies on the ground. */
export function standingHeight(battle, thing) {
  return groundUnder(battle, thing) + (thing?.dead ? 0 : altitudeOf(thing));
}

/** How much headroom a creature takes: ten feet for most, more for the very big. */
export const tallFt = actor => Math.max(10, tokenSize(actor) * 5);

/**
 * Whether two things would take up the same space: the same squares, and neither clear over the other.
 * Under a bridge and on it, or well below someone flying, are different spaces.
 */
export function sharesSpace(battle, a, b) {
  if (!overlaps(a, b)) return false;
  const first = standingHeight(battle, a), second = standingHeight(battle, b);
  return Math.abs(first - second) < tallFt(first <= second ? a : b);
}

/** The thing with its height written on it, so a distance to or from it counts the climb. */
export const atHeight = (battle, thing) => ({ ...thing, absoluteAltitudeFt: standingHeight(battle, thing) });

/**
 * Write every creature's and every marker's height on it where the ground is raised. Distances read
 * these, and a monster that has not moved yet, or a bag on a gallery, would otherwise count as on the floor.
 */
export function settleHeights(battle) {
  if (!battle?.wallData?.floorBands?.length && !battle?.features?.some(feature => feature?.heightFt > 0)) return;
  for (const actor of battle.actors ?? []) if (occupies(actor)) syncAbsoluteAltitude(battle, actor);
  for (const marker of battle.markers ?? []) if (occupies(marker)) marker.absoluteAltitudeFt = standingHeight(battle, marker);
}

/** Ceiling in feet at a cell; Infinity when unlimited. */
export function ceilingAt(battle, map, x, y) {
  const region = map?.regions?.length && Number.isInteger(x) && Number.isInteger(y)
    ? regionAt(map, ...cellCenter(map, { x, y }))
    : null;
  const regionId = region?.id ?? region?.key;
  const overrides = battle?.regionCeilings;
  if (regionId != null && overrides && Object.prototype.hasOwnProperty.call(overrides, regionId)) {
    const value = Number(overrides[regionId]);
    if (Number.isFinite(value) && value > 0) return value;
    if (value == null || value === 0) return Infinity;
  }
  if (battle && Object.prototype.hasOwnProperty.call(battle, "ceilingFt")) {
    // Boards saved while the default was 10 ft still carry it; a 10 ft ceiling someone chose is marked as theirs.
    const value = battle.ceilingFt === 10 && !battle.ceilingChosen ? INDOOR_CEILING_FT : battle.ceilingFt;
    if (value == null) return Infinity;
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) return n;
    return Infinity;
  }
  return cavernCeilingFt(map) ?? Infinity;
}

/** A drawn cavern has a roof of its own; a square of its height is ten feet. */
const cavernCeilingFt = (map) => map?.pixel?.cavern ? map.pixel.cavern.height * 10 : null;

export function ceilingOverActor(battle, map, actor) {
  if (!occupies(actor)) return ceilingAt(battle, map, 0, 0);
  let lowest = Infinity;
  for (const cell of actorCells(actor)) {
    lowest = Math.min(lowest, ceilingAt(battle, map, cell.x, cell.y));
  }
  return lowest;
}

/** True when the creature can change altitude freely (fly / hover). */
export function canFly(actor) {
  if (!actor) return false;
  const innate = Number(actor.flySpeed);
  if (Number.isFinite(innate) && innate > 0) return true;
  const mods = modsOf(actor);
  if (Number.isFinite(mods.flySpeed) && mods.flySpeed > 0) return true;
  if (conditionEntry(actor, "Fly") || conditionEntry(actor, "Hover") || conditionEntry(actor, "Levitate")) return true;
  return Boolean(actor.conditions?.some((entry) => {
    const name = String(entry?.name || "");
    return /^(fly|hover|levitate)$/i.test(name) || Number(entry?.mods?.flySpeed) > 0;
  }));
}

export function flySpeedOf(actor) {
  const innate = Number(actor?.flySpeed);
  if (Number.isFinite(innate) && innate > 0) return innate;
  const mods = modsOf(actor);
  if (Number.isFinite(mods.flySpeed) && mods.flySpeed > 0) return mods.flySpeed;
  if (canFly(actor)) return Math.max(30, Number(mods.speedBonus) || 0) || 60;
  return 0;
}

/**
 * Keep absolute altitude in [ground, ceiling].
 * Returns { absolute, altitudeFt, clamped }.
 */
export function clampAltitude(battle, map, actor) {
  const ground = groundUnder(battle, actor);
  const ceiling = ceilingOverActor(battle, map, actor);
  let absolute = ground + altitudeOf(actor);
  let clamped = false;
  if (absolute < ground) {
    absolute = ground;
    clamped = true;
  }
  if (Number.isFinite(ceiling) && absolute > ceiling) {
    absolute = ceiling;
    clamped = true;
  }
  actor.altitudeFt = Math.max(0, absolute - ground);
  if (actor.altitudeFt === 0) delete actor.altitudeFt;
  else actor.altitudeFt = Math.round(actor.altitudeFt / 5) * 5 || actor.altitudeFt;
  // Recompute after snap.
  absolute = ground + altitudeOf(actor);
  if (Number.isFinite(ceiling) && absolute > ceiling) {
    actor.altitudeFt = Math.max(0, Math.floor(ceiling / 5) * 5 - ground);
    if (actor.altitudeFt <= 0) delete actor.altitudeFt;
    absolute = ground + altitudeOf(actor);
    clamped = true;
  }
  actor.absoluteAltitudeFt = absolute;
  return { absolute, altitudeFt: altitudeOf(actor), ground, ceiling, clamped };
}

/** True if a grounded creature can step from fromAbs onto toGround. */
export function canStepUp(actor, fromAbs, toGround) {
  const rise = toGround - fromAbs;
  if (rise <= WALK_STEP_FT) return true;
  return canFly(actor);
}

/**
 * Standing height available when walking onto a cell from fromAbs.
 * Prefers continuing on a deck / matching solid ledge; otherwise lower ground.
 */
export function walkSurfaceAt(battle, x, y, fromAbs, { onDeck = false, jump = false } = {}) {
  const lower = lowerGroundAt(battle, x, y);
  const deck = deckAt(battle, x, y);
  if (jump) {
    if (deck != null && fromAbs < deck) return deck;
    if (deck != null && Math.abs(fromAbs - deck) <= Math.abs(fromAbs - lower)) return deck;
    return lower;
  }
  if (onDeck || (Number.isFinite(fromAbs) && fromAbs > lower + WALK_STEP_FT)) {
    if (deck != null && Math.abs(deck - fromAbs) <= WALK_STEP_FT) return deck;
    if (Math.abs(lower - fromAbs) <= WALK_STEP_FT) return lower;
    return null;
  }
  return lower;
}

/**
 * After an xy move: re-bind to local ground, apply falls, clamp to ceiling.
 * @param {object} options.prevAbsolute absolute height before the move
 * @param {boolean} options.falling whether to apply falling damage on drops
 * @param {boolean} options.preferDeck bind to a pass-under deck when present (jump/fly onto bridge)
 * @param {(battle,actor,height,opts)=>any} options.fall apply fall damage
 */
export function resolveElevationAfterMove(battle, map, actor, {
  prevAbsolute = null,
  falling = true,
  preferDeck = false,
  fall = null,
} = {}) {
  const lower = lowerGroundUnder(battle, actor);
  const deck = deckUnder(battle, actor);
  const previous = Number.isFinite(prevAbsolute) ? prevAbsolute : absoluteAltitude(battle, actor);
  const wasFlying = altitudeOf(actor) > 0 || (canFly(actor) && previous > lower);

  if (wasFlying && canFly(actor)) {
    const ceiling = ceilingOverActor(battle, map, actor);
    let absolute = Math.min(previous, Number.isFinite(ceiling) ? ceiling : previous);
    absolute = Math.max(lower, absolute);
    const bindDeck = deck != null && absolute >= deck - WALK_STEP_FT && absolute <= deck + WALK_STEP_FT;
    bindStandingSurface(battle, actor, absolute, { preferDeck: bindDeck || preferDeck });
    if (altitudeOf(actor) > 0 || !actorOnDeck(actor)) {
      // Still flying above the chosen surface.
      const ground = groundUnder(battle, actor);
      actor.altitudeFt = Math.max(0, absolute - ground);
      if (actor.altitudeFt === 0) delete actor.altitudeFt;
      syncAbsoluteAltitude(battle, actor);
    }
    return { fell: 0, absolute: actor.absoluteAltitudeFt };
  }

  // Grounded: keep matching surface (cliff ↔ deck) or fall to lower ground.
  const matchingDeck = deck != null && Math.abs(previous - deck) <= WALK_STEP_FT;
  const matchingLower = Math.abs(previous - lower) <= WALK_STEP_FT;
  if (preferDeck && deck != null) {
    bindStandingSurface(battle, actor, deck, { preferDeck: true });
  } else if (matchingDeck && (actorOnDeck(actor) || previous > lower + WALK_STEP_FT || preferDeck)) {
    bindStandingSurface(battle, actor, deck, { preferDeck: true });
  } else if (matchingLower || previous <= lower + WALK_STEP_FT) {
    bindStandingSurface(battle, actor, lower, { preferDeck: false });
  } else if (deck != null && previous >= deck) {
    bindStandingSurface(battle, actor, deck, { preferDeck: true });
  } else {
    bindStandingSurface(battle, actor, lower, { preferDeck: false });
  }

  const ground = groundUnder(battle, actor);
  const drop = previous - ground;
  if (falling && drop >= 10 && typeof fall === "function") {
    fall(battle, actor, drop, { slowFall: true });
    return { fell: drop, absolute: actor.absoluteAltitudeFt };
  }
  if (falling && drop > WALK_STEP_FT && drop < 10) {
    return { fell: drop, absolute: actor.absoluteAltitudeFt };
  }
  return { fell: 0, absolute: actor.absoluteAltitudeFt };
}

/**
 * Set altitude above local ground (5 ft steps). Spends movement in combat when spend is provided.
 * Returns { from, to, cost, fell }.
 */
export function setAltitude(battle, map, actor, nextAltitudeFt, {
  spend = null,
  fall = null,
  force = false,
} = {}) {
  const ground = groundUnder(battle, actor);
  const deck = deckUnder(battle, actor);
  const ceiling = ceilingOverActor(battle, map, actor);
  const fromAbs = absoluteAltitude(battle, actor);
  // Altitude moves in 5 ft steps above whatever is underfoot, which may itself be a half step.
  let targetAbs = ground + Math.round(Math.max(0, Number(nextAltitudeFt) || 0) / 5) * 5;
  if (Number.isFinite(ceiling)) targetAbs = Math.min(targetAbs, ceiling);
  targetAbs = Math.max(lowerGroundUnder(battle, actor), targetAbs);

  const delta = Math.abs(targetAbs - fromAbs);
  if (!force && !canFly(actor) && targetAbs > ground) {
    throw new Error("Only a flying or hovering creature can leave the ground.");
  }
  if (!force && typeof spend === "function" && delta > 0) {
    spend(delta);
  }

  const dropping = targetAbs < fromAbs;
  const mountDeck = deck != null && targetAbs >= deck - WALK_STEP_FT && targetAbs <= deck + WALK_STEP_FT;
  bindStandingSurface(battle, actor, targetAbs, { preferDeck: mountDeck });
  if (!mountDeck && targetAbs > groundUnder(battle, actor)) {
    actor.altitudeFt = Math.max(0, targetAbs - groundUnder(battle, actor));
    if (actor.altitudeFt === 0) delete actor.altitudeFt;
    syncAbsoluteAltitude(battle, actor);
  }

  let fell = 0;
  const landGround = groundUnder(battle, actor);
  // A creature that can fly comes down under control; only one without flight falls.
  if (dropping && !canFly(actor) && targetAbs <= landGround && fromAbs - landGround >= 10 && typeof fall === "function") {
    fell = fromAbs - landGround;
    fall(battle, actor, fell, { slowFall: true });
  }
  return { from: fromAbs, to: actor.absoluteAltitudeFt, cost: delta, fell };
}

/** Default map ceiling for a module (10 indoor / dungeon, unlimited otherwise). */
export function defaultCeilingForMap(map) {
  if (!map || map.module === "YPHub" || map.module === "training") return null;
  return cavernCeilingFt(map) ?? INDOOR_CEILING_FT;
}

/** Ensure battle has elevation fields when first loading a scene. */
export function ensureElevationDefaults(battle, map) {
  if (!battle) return;
  if (!Object.prototype.hasOwnProperty.call(battle, "ceilingFt")) {
    battle.ceilingFt = defaultCeilingForMap(map);
  }
  battle.regionCeilings ??= {};
  for (const actor of battle.actors ?? []) syncAbsoluteAltitude(battle, actor);
  settleHeights(battle);
}

/** Normalize elevation block for templates. */
export function normalizeElevation(raw) {
  if (raw == null) return null;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const regions = {};
  if (raw.regions && typeof raw.regions === "object" && !Array.isArray(raw.regions)) {
    for (const [id, value] of Object.entries(raw.regions)) {
      if (!id || id.length > 80) continue;
      if (value == null || value === "") continue;
      const n = Number(value);
      if (Number.isFinite(n) && n > 0 && n <= 10000) regions[id] = n;
    }
  }
  let ceilingFt = null;
  if (raw.ceilingFt != null && raw.ceilingFt !== "") {
    const n = Number(raw.ceilingFt);
    if (!Number.isFinite(n) || n < 0 || n > 10000) return null;
    ceilingFt = n === 0 ? null : n;
  }
  return { ceilingFt, regions, ...(raw.chosen === true && { chosen: true }) };
}

export function elevationLabel(battle, actor) {
  if (!occupies(actor)) return "";
  const ground = groundUnder(battle, actor);
  const alt = altitudeOf(actor);
  const absolute = ground + alt;
  if (absolute <= 0) return "";
  if (alt > 0) return alt + " ft up";
  if (actorOnDeck(actor) && ground > 0) return ground + " ft deck";
  // Whole rooms stand raised now, so this says how high rather than naming a ledge.
  if (ground > 0) return ground + " ft up";
  return absolute + " ft";
}
