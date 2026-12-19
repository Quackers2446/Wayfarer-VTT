/** Cragmaw Hideout flood: lookout spots the party → signals twin pools → surge. */

import { mapFloor } from "./map-walls.mjs";
import { printedCell, zoneCells } from "./cragmaw-geometry.mjs";
import { absoluteAltitude } from "./elevation.mjs";
import {
  actorIsUp,
  applyDamage,
  canSee,
  canStand,
  condition,
  distanceFt,
  keyAt,
  log,
  occupies,
  placeToken,
  rollDice,
  savingThrow,
} from "./combat.mjs";
import { actorCells } from "./actor-space.mjs";
import { recordAction, withActionEvent } from "./action-events.mjs";
import { setFeatureState, syncMarkerForFeature } from "./room-features.mjs";
import { spellVisualEvent } from "./spell-animation-library.mjs";
import { inSight } from "./exploration.mjs";

import {FLOOD_LEVER_ID, LOOKOUT_REGION, FLOOD_POOL_ROWS, FLOOD_TUNNEL_ROWS, FLOOD_SPINE,
  FLOOD_SAFE_FT, FLOOD_DEX_DC, FLOOD_STR_DC, FLOOD_DAMAGE, FLOOD_ESCAPE_FT, FLOOD_ESCAPE_CELLS,
  LOOKOUT_SIGHT_FT, FLOOD_VISUAL} from './adventure-library/lmop/cragmaw-hideout.mjs';
import {cragmawProgress, markCragmawProgress} from './cragmaw-progress.mjs';

export {FLOOD_LEVER_ID, LOOKOUT_REGION, FLOOD_POOL_ROWS, FLOOD_TUNNEL_ROWS, FLOOD_SPINE, LOOKOUT_SIGHT_FT};

export function isCragmawHideout(map) {
  return map?.module === "LMoP" && map?.id === "1ab";
}

export function floodStory(battle) {
  battle.story ??= { visited: [], rescued: false };
  battle.story.flood ??= {
    released: false,
    at: null,
  };
  return battle.story.flood;
}

function centroid(cells) {
  if (!cells.length) return null;
  return {
    x: Math.round(cells.reduce((n, cell) => n + cell.x, 0) / cells.length),
    y: Math.round(cells.reduce((n, cell) => n + cell.y, 0) / cells.length),
  };
}

/** Tunnel cells the surge knocks creatures about in (the pools themselves are only its source). */
export function floodTunnelCells(map, battle) {
  return zoneCells(map, battle, FLOOD_TUNNEL_ROWS, { maxGroundFt: FLOOD_SAFE_FT });
}

/** Every cell that turns to water: the drained pools and the whole tunnel down to the cave mouth. */
export function floodCells(map, battle) {
  const pools = zoneCells(map, battle, FLOOD_POOL_ROWS, { maxGroundFt: FLOOD_SAFE_FT });
  const known = new Set(pools.map((cell) => keyAt(cell.x, cell.y)));
  return [...pools, ...floodTunnelCells(map, battle).filter((cell) => !known.has(keyAt(cell.x, cell.y)))];
}

/** The downstream centre line as map cells, pool outlet first. */
export function floodSpine(map) {
  return FLOOD_SPINE.map(([col, row]) => printedCell(map, col, row));
}

function floodSafe(battle, actor) {
  return absoluteAltitude(battle, actor) >= FLOOD_SAFE_FT;
}

function nearestSpineIndex(spine, from) {
  let best = 0;
  let bestDistance = Infinity;
  spine.forEach((cell, index) => {
    const distance = Math.max(Math.abs(cell.x - from.x), Math.abs(cell.y - from.y));
    if (distance < bestDistance) { best = index; bestDistance = distance; }
  });
  return best;
}

/** Within 10 ft of the disused passage or the kennel steps, where a creature can get out of the way. */
function nearEscape(map, actor) {
  return FLOOD_ESCAPE_CELLS.some(([col, row]) =>
    distanceFt(actor, printedCell(map, col, row)) <= FLOOD_ESCAPE_FT);
}

/** A creature washed off its feet is carried down to the cave mouth (area 1). */
function sweepGoal(map, battle, from) {
  const spine = floodSpine(map).filter((cell) => mapFloor(map, cell.x, cell.y, battle));
  if (!spine.length) return null;
  const start = nearestSpineIndex(spine, from);
  // Landing candidates run from the cave mouth back up to where the creature was standing.
  return { goal: spine.at(-1), path: spine.slice(start).reverse() };
}

function paintFloodTerrain(battle, cells) {
  battle.terrain ??= {};
  for (const cell of cells) {
    const key = keyAt(cell.x, cell.y);
    if (battle.terrain[key] === "wall") continue;
    battle.terrain[key] = "water";
  }
}

/** Rebuild scenery after a board reset without replaying the flood or its damage. */
export function restoreFloodTerrain(battle, map) {
  if (!cragmawProgress(battle,"cragmaw_flood_released")) return;
  paintFloodTerrain(battle,floodCells(map,battle));
  const lever=battle.features?.find(feature=>feature.id===FLOOD_LEVER_ID);
  if (lever) {
    setFeatureState(lever,"triggered");
    syncMarkerForFeature(battle,lever);
  }
}

function actorsInFlood(battle, cells, exempt) {
  const keys = new Set(cells.map((cell) => keyAt(cell.x, cell.y)));
  return (battle.actors ?? []).filter((actor) =>
    actor !== exempt && occupies(actor) && actorIsUp(actor) && !floodSafe(battle, actor) &&
    actorCells(actor).some((cell) => keys.has(keyAt(cell.x, cell.y))));
}

function floodToast(text) {
  return { key: "cragmaw-flood", name: "Flood!", entries: [text] };
}

/**
 * Release the twin-pools dam. Paints the pools and the whole tunnel as water, plays surge FX,
 * runs the book's saves for everything on the tunnel floor (Dex to get clear near the exits, Str to hold on), and washes failures down to the cave mouth.
 */
export function releaseCragmawFlood(battle, map, sourceActor, random = Math.random) {
  if (!isCragmawHideout(map) || !battle) return null;
  const story = floodStory(battle);
  if (cragmawProgress(battle,"cragmaw_flood_released")) {
    return { already: true, status: "The passage is already flooded.", toast: null };
  }
  const cells = floodCells(map, battle);
  if (!cells.length) {
    log(battle, "The dam breaks, but no clear passage cells are marked for the flood.");
    markCragmawProgress(battle,"cragmaw_flood_released");
    story.at = Date.now();
    return { already: false, status: "Flood released, but the corridor could not be painted.", toast: floodToast("The dam gives way.") };
  }

  // The wave is staged where the party can see it: the stretch of tunnel nearest a hero.
  const spine = floodSpine(map);
  const heroCell = (battle.actors ?? []).find((actor) =>
    actor.side === "party" && occupies(actor) && actorIsUp(actor));
  const center = (heroCell ? spine[nearestSpineIndex(spine, heroCell)] : null)
    ?? spine[Math.floor(spine.length / 2)] ?? centroid(cells);
  const caster = sourceActor || (battle.actors ?? []).find((actor) => occupies(actor)) || { x: center.x, y: center.y, name: "Flood" };
  const lever = (battle.features ?? []).find((feature) => feature.id === FLOOD_LEVER_ID);
  if (lever) {
    setFeatureState(lever, "triggered");
    syncMarkerForFeature(battle, lever);
  }

  return withActionEvent(battle, caster, {
    action: "Flood surge",
    kind: "hazard",
    target: "Cragmaw passage",
    ...spellVisualEvent(FLOOD_VISUAL, caster, center, { square: center, diameter: 8 }),
  }, () => {
    paintFloodTerrain(battle, cells);
    markCragmawProgress(battle,"cragmaw_flood_released");
    story.at = Date.now();
    log(battle, "A roar shakes the caves — the twin pools dam bursts and water floods the passage!");

    const swept = [];
    const held = [];
    const clear = [];
    // The lookout signals from his perch and the goblins at the dam are clear of the surge:
    // only creatures in the tunnel itself, on the ground, are in danger.
    const lookout = isLookoutGoblin(sourceActor) ? sourceActor : null;
    for (const actor of actorsInFlood(battle, floodTunnelCells(map, battle), lookout)) {
      // Near the passage or the steps there is a way out: a Dexterity save to get clear.
      if (nearEscape(map, actor)) {
        const dodge = savingThrow(actor, "dex", { battle, map, random, dc:FLOOD_DEX_DC });
        log(battle, actor.name + " Dexterity save (DC " + FLOOD_DEX_DC + ") to get out of the way — " + dodge.breakdown + " = " + dodge.total + ".");
        if (dodge.saved) {
          clear.push(actor.name);
          continue;
        }
      }
      // Caught in the surge: hold on with Strength or be washed away.
      const grip = savingThrow(actor, "str", { battle, map, random, dc:FLOOD_STR_DC });
      log(battle, actor.name + " Strength save (DC " + FLOOD_STR_DC + ") to hold on — " + grip.breakdown + " = " + grip.total + ".");
      if (grip.saved) {
        held.push(actor.name);
        continue;
      }
      // Failed: prone, 1d6 bludgeoning on the way, and carried down to the cave mouth.
      actor.prone = true;
      const damage = rollDice(FLOOD_DAMAGE, { random, label: "flood bludgeoning" });
      applyDamage(battle, actor, damage.total, "bludgeoning", false, random, "Flood");
      log(battle, actor.name + (actor.dead ? " is drowned by the surge, taking " : " is knocked prone and washed downstream, taking ") + damage.total + " bludgeoning damage.");
      // A creature the water killed stays where it fell: the dead cannot be moved, and the
      // surge still has the rest of the tunnel to resolve.
      const sweep = actor.dead ? null : sweepGoal(map, battle, actor);
      if (sweep) {
        // Land as far down the stream as there is room, working back from the cave mouth.
        const land = sweep.path.find((cell) => (cell.x !== actor.x || cell.y !== actor.y)
          ? canStand(battle, actor, cell.x, cell.y, map) : true);
        if (land && (land.x !== actor.x || land.y !== actor.y)) placeToken(battle, actor, land.x, land.y, map);
      }
      swept.push(actor.name);
      recordAction(battle, actor, {
        action: "Swept by flood",
        kind: "hazard",
        target: actor.name,
        messages: [actor.name + " is swept downstream and knocked prone."],
      });
    }

    let status = "The passage floods with rushing water.";
    if (swept.length) status += " Swept: " + swept.join(", ") + ".";
    if (held.length) status += " Held footing: " + held.join(", ") + ".";
    if (clear.length) status += " Got clear: " + clear.join(", ") + ".";
    log(battle, status);
    return {
      already: false,
      status,
      toast: floodToast(status),
      cells: cells.length,
      swept,
      held,
      clear,
    };
  });
}

export function isLookoutGoblin(actor) {
  if (!actor || actor.dead || !actorIsUp(actor) || !occupies(actor)) return false;
  if (actor.side === "party" || actor.kennelAlly) return false;
  return actor.origin === LOOKOUT_REGION || /lookout/i.test(actor.name || "");
}

function lookoutSeesHero(battle, map, lookout, hero) {
  if (!hero || hero.side !== "party" || !occupies(hero) || !actorIsUp(hero)) return false;
  if (condition(hero, "Invisible")) return distanceFt(lookout, hero) <= 5;
  const range = Number(lookout.sight) > 0 ? lookout.sight : LOOKOUT_SIGHT_FT;
  if (inSight(battle, map, lookout, hero, range)) return true;
  // Fallback when region adjacency is picky but the ray is clear.
  return distanceFt(lookout, hero) <= range && canSee(battle, lookout, hero, map);
}

export function lookoutWatchers(battle) {
  return (battle.actors ?? []).filter(isLookoutGoblin);
}

/**
 * When a lookout goblin spots the party, he signals the twin pools and the dam breaks.
 * Call during exploration movement (same beat as kennel approach checks).
 */
export function checkLookoutFlood(battle, map, mover, random = Math.random) {
  if (!isCragmawHideout(map) || !battle || cragmawProgress(battle,"cragmaw_flood_released")) return null;
  if (battle.round) return null;
  const heroes = (battle.actors ?? []).filter((actor) =>
    actor.side === "party" && occupies(actor) && actorIsUp(actor));
  if (!heroes.length) return null;
  const focus = mover && heroes.includes(mover) ? [mover, ...heroes.filter((h) => h !== mover)] : heroes;
  let spotted;
  const lookout=lookoutWatchers(battle).find(watcher=>
    (spotted=focus.find(hero=>lookoutSeesHero(battle,map,watcher,hero))));
  if (!lookout) return null;

  if (lookout.side !== "hostile") lookout.side = "hostile";
  lookout.sight ??= LOOKOUT_SIGHT_FT;

  log(battle, lookout.name + " spots the party and signals the twin pools!");
  const flood = releaseCragmawFlood(battle, map, lookout, random);
  return {
    lookout,
    spotted,
    flood,
    status: (flood?.status ? flood.status + " " : "") + lookout.name + " raised the flood signal!",
    toast: flood?.toast ?? {
      key: "cragmaw-flood-signal",
      name: "Lookout!",
      entries: [lookout.name + " sees you and signals the dam."],
    },
  };
}
