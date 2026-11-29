/** Elevation: altitude, feature height, ceilings, and 3D helpers. */

import { actorCells } from "./actor-space.mjs";
import { conditionEntry, modsOf } from "./conditions.mjs";
import { regionAt } from "./encounters.mjs";
import { cellCenter } from "./map-grid.mjs";

const occupies = (actor) => Number.isInteger(actor?.x) && Number.isInteger(actor?.y);

/** Height above local ground (feet). */
export function altitudeOf(actor) {
  const value = Number(actor?.altitudeFt);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Top height of features covering a cell (feet). */
export function groundHeightAt(battle, x, y) {
  let top = 0;
  for (const feature of battle?.features ?? []) {
    const height = Number(feature?.heightFt);
    if (!Number.isFinite(height) || height <= 0) continue;
    if (!Number.isInteger(feature.x) || !Number.isInteger(feature.y)) continue;
    if (feature.x === x && feature.y === y) top = Math.max(top, height);
  }
  return top;
}

/** Highest ground under the actor's footprint. */
export function groundUnder(battle, actor) {
  if (!occupies(actor)) return 0;
  let top = 0;
  for (const cell of actorCells(actor)) {
    top = Math.max(top, groundHeightAt(battle, cell.x, cell.y));
  }
  return top;
}

/** Absolute height above map zero (ground under feet + altitude). */
export function absoluteAltitude(battle, actor) {
  if (Number.isFinite(actor?.absoluteAltitudeFt)) return Math.max(0, actor.absoluteAltitudeFt);
  return groundUnder(battle, actor) + altitudeOf(actor);
}

/** Refresh cached absoluteAltitudeFt used by distance checks. */
export function syncAbsoluteAltitude(battle, actor) {
  if (!actor) return 0;
  const absolute = groundUnder(battle, actor) + altitudeOf(actor);
  actor.absoluteAltitudeFt = absolute;
  return absolute;
}

/** Ceiling in feet at a cell; Infinity when unlimited. */
export function ceilingAt(battle, map, x, y) {
  const region = map && Number.isInteger(x) && Number.isInteger(y)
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
    const value = battle.ceilingFt;
    if (value == null) return Infinity;
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) return n;
    return Infinity;
  }
  return Infinity;
}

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

/** Walk-up without climb/fly is allowed up to this rise (ft). */
export const WALK_STEP_FT = 5;

/** True if a grounded creature can step from fromAbs onto toGround. */
export function canStepUp(actor, fromAbs, toGround) {
  const rise = toGround - fromAbs;
  if (rise <= WALK_STEP_FT) return true;
  return canFly(actor);
}

/**
 * After an xy move: re-bind to local ground, apply falls, clamp to ceiling.
 * @param {object} options.prevAbsolute absolute height before the move
 * @param {boolean} options.falling whether to apply falling damage on drops
 * @param {(battle,actor,height,opts)=>any} options.fall apply fall damage
 */
export function resolveElevationAfterMove(battle, map, actor, {
  prevAbsolute = null,
  falling = true,
  fall = null,
} = {}) {
  const ground = groundUnder(battle, actor);
  const wasFlying = altitudeOf(actor) > 0 || (canFly(actor) && prevAbsolute != null && prevAbsolute > ground);
  const previous = Number.isFinite(prevAbsolute) ? prevAbsolute : absoluteAltitude(battle, actor);

  if (wasFlying && canFly(actor)) {
    // Keep absolute height while flying; convert to altitude above new ground.
    const ceiling = ceilingOverActor(battle, map, actor);
    let absolute = Math.min(previous, Number.isFinite(ceiling) ? ceiling : previous);
    absolute = Math.max(ground, absolute);
    actor.altitudeFt = Math.max(0, absolute - ground);
    if (actor.altitudeFt === 0) delete actor.altitudeFt;
    syncAbsoluteAltitude(battle, actor);
    return { fell: 0, absolute: actor.absoluteAltitudeFt };
  }

  // Grounded: stand on new ground. Dropping more than a step is a fall.
  const drop = previous - ground;
  actor.altitudeFt = 0;
  delete actor.altitudeFt;
  syncAbsoluteAltitude(battle, actor);
  if (falling && drop >= 10 && typeof fall === "function") {
    fall(battle, actor, drop, { slowFall: true });
    return { fell: drop, absolute: actor.absoluteAltitudeFt };
  }
  if (falling && drop > WALK_STEP_FT && drop < 10) {
    // Short drop — no damage dice, but note the landing.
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
  const ceiling = ceilingOverActor(battle, map, actor);
  const fromAbs = absoluteAltitude(battle, actor);
  let targetAbs = ground + Math.max(0, Number(nextAltitudeFt) || 0);
  if (Number.isFinite(ceiling)) targetAbs = Math.min(targetAbs, ceiling);
  targetAbs = Math.max(ground, Math.round(targetAbs / 5) * 5);

  const delta = Math.abs(targetAbs - fromAbs);
  if (!force && !canFly(actor) && targetAbs > ground) {
    throw new Error("Only a flying or hovering creature can leave the ground.");
  }
  if (!force && typeof spend === "function" && delta > 0) {
    spend(delta);
  }

  const dropping = targetAbs < fromAbs;
  actor.altitudeFt = Math.max(0, targetAbs - ground);
  if (actor.altitudeFt === 0) delete actor.altitudeFt;
  syncAbsoluteAltitude(battle, actor);

  let fell = 0;
  if (dropping && targetAbs <= ground && fromAbs - ground >= 10 && typeof fall === "function") {
    fell = fromAbs - ground;
    fall(battle, actor, fell, { slowFall: true });
  }
  return { from: fromAbs, to: actor.absoluteAltitudeFt, cost: delta, fell };
}

/** Default map ceiling for a module (10 indoor / dungeon, unlimited otherwise). */
export function defaultCeilingForMap(map) {
  if (!map || map.module === "YPHub" || map.module === "training") return null;
  if (map.module === "LMoP") return 10;
  return 10;
}

/** Ensure battle has elevation fields when first loading a scene. */
export function ensureElevationDefaults(battle, map) {
  if (!battle) return;
  if (!Object.prototype.hasOwnProperty.call(battle, "ceilingFt")) {
    battle.ceilingFt = defaultCeilingForMap(map);
  }
  battle.regionCeilings ??= {};
  for (const actor of battle.actors ?? []) syncAbsoluteAltitude(battle, actor);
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
  return { ceilingFt, regions };
}

export function elevationLabel(battle, actor) {
  if (!occupies(actor)) return "";
  const ground = groundUnder(battle, actor);
  const alt = altitudeOf(actor);
  const absolute = ground + alt;
  if (absolute <= 0) return "";
  if (alt > 0) return alt + " ft up";
  if (ground > 0) return ground + " ft ledge";
  return absolute + " ft";
}
