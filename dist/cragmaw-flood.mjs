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

export const FLOOD_LEVER_ID = "LMoP|1ab|029|flood-lever";
export const LOOKOUT_REGION = "029";
/**
 * The surge starts at the twin pools (area 7) and runs the whole main tunnel: out of the pool
 * cave, under the bridge (area 5), down the steep passage (area 4) and the steps to the kennel
 * (area 3), and out the cave mouth (area 1). The tunnel is authored as printed-grid spans
 * `{row: [firstCol, lastCol]}`; the lair's other rooms are not part of it.
 */
export const FLOOD_POOL_ROWS = Object.freeze({
  3: [23, 25], 4: [22, 27], 5: [22, 28], 6: [23, 28], 7: [24, 28],
});
export const FLOOD_TUNNEL_ROWS = Object.freeze({
  3: [16, 22], 4: [14, 17], 5: [13, 15], 6: [12, 14], 7: [11, 13], 8: [11, 13], 9: [11, 13],
  10: [11, 13], 11: [11, 13], 12: [11, 13], 13: [11, 13], 14: [11, 12], 15: [10, 12],
  16: [10, 12], 17: [10, 11], 18: [10, 11], 19: [10, 11],
});
/** Downstream centre line (printed cells), pool outlet to cave mouth. Failed saves ride it. */
export const FLOOD_SPINE = Object.freeze([
  [22, 3], [21, 3], [20, 3], [19, 3], [18, 3], [17, 3], [16, 4], [15, 4], [14, 5], [13, 6],
  [13, 7], [12, 8], [12, 9], [12, 10], [12, 11], [12, 12], [12, 13], [12, 14], [11, 15],
  [11, 16], [10, 17], [10, 18], [10, 19],
]);
/** Anything standing this high (bridge, ledges, climbing the wall) is above the surge. */
export const FLOOD_SAFE_FT = 10;
/**
 * Book rules (Flood!, p10). The surge threatens everything in the tunnel. A creature within 10 ft
 * of the disused passage (area 4) or the steps up to the kennel (area 3) can try a DC 10 Dexterity
 * save to get out of the way. One that doesn't, or can't, tries a DC 15 Strength save to hold on.
 * On that failure it is knocked prone and washed down to the cave mouth, taking 1d6 bludgeoning.
 */
export const FLOOD_DEX_DC = 10;
export const FLOOD_STR_DC = 15;
export const FLOOD_DAMAGE = "1d6";
export const FLOOD_ESCAPE_FT = 10;
/** Printed cells where a creature can scramble clear: the Western Passage mouth and the kennel steps. */
export const FLOOD_ESCAPE_CELLS = Object.freeze([[11, 6], [12, 6], [13, 10], [13, 11]]);
/** Lookout perch overlooks the approach — longer watch than a normal goblin scrap. */
export const LOOKOUT_SIGHT_FT = 90;

const FLOOD_VISUAL = Object.freeze({
  url: "/assets/animations/blfx-tidal-wave.webm",
  kind: "burst",
  scale: 2.2,
  duration: 2800,
  diameter: 6,
});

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
  if (story.released) {
    return { already: true, status: "The passage is already flooded.", toast: null };
  }
  const cells = floodCells(map, battle);
  if (!cells.length) {
    log(battle, "The dam breaks, but no clear passage cells are marked for the flood.");
    story.released = true;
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
    story.released = true;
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
        const dodge = savingThrow(actor, "dex", { battle, random });
        log(battle, actor.name + " Dexterity save (DC " + FLOOD_DEX_DC + ") to get out of the way — " + dodge.breakdown + " = " + dodge.total + ".");
        if (dodge.total >= FLOOD_DEX_DC) {
          clear.push(actor.name);
          continue;
        }
      }
      // Caught in the surge: hold on with Strength or be washed away.
      const grip = savingThrow(actor, "str", { battle, random });
      log(battle, actor.name + " Strength save (DC " + FLOOD_STR_DC + ") to hold on — " + grip.breakdown + " = " + grip.total + ".");
      if (grip.total >= FLOOD_STR_DC) {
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
  if (!isCragmawHideout(map) || !battle || floodStory(battle).released) return null;
  if (battle.round) return null;
  const heroes = (battle.actors ?? []).filter((actor) =>
    actor.side === "party" && occupies(actor) && actorIsUp(actor));
  if (!heroes.length) return null;
  const focus = mover && heroes.includes(mover) ? [mover, ...heroes.filter((h) => h !== mover)] : heroes;
  const lookout = lookoutWatchers(battle).find((watcher) =>
    focus.some((hero) => lookoutSeesHero(battle, map, watcher, hero)));
  if (!lookout) return null;

  if (lookout.side !== "hostile") lookout.side = "hostile";
  lookout.sight ??= LOOKOUT_SIGHT_FT;

  log(battle, lookout.name + " spots the party and signals the twin pools!");
  const flood = releaseCragmawFlood(battle, map, lookout, random);
  const spotted = focus.find((hero) => lookoutSeesHero(battle, map, lookout, hero)) ?? mover ?? focus[0];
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
