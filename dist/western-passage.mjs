import {previewingInspiration} from "./inspiration-roll.mjs";
/**
 * Cragmaw Hideout, Western Passage (area 4, p10).
 *
 * "This passage is choked with rubble and has steep escarpments. Treat the area as difficult
 * terrain. The ledge between the two escarpments is fragile. Any weight in excess of 100 pounds
 * loosens the whole mass and sends it tumbling down to the east. Any creature on the ledge when it
 * falls must make a DC 10 Dexterity saving throw, taking 2d6 bludgeoning damage on a failure, or
 * half as much on a success. The creature also falls prone on a failed save."
 *
 * The passage is region 025 on the 5etools art. The ledge is the span between its two escarpments
 * (printed cells 9–11 on row 6); the whole mass spills east into the stream passage.
 */

import { regionCells } from "./encounters.mjs";
import { mapFloor } from "./map-walls.mjs";
import {
  applyDamage,
  canStand,
  keyAt,
  log,
  occupies,
  placeToken,
  registerStepHook,
  rollDice,
  savingThrow,
} from "./combat.mjs";
import { actorCells } from "./actor-space.mjs";
import { withActionEvent } from "./action-events.mjs";
import { altitudeOf } from "./elevation.mjs";
import { bodyWeight } from "./world-interactions.mjs";
import { isCragmawHideout } from "./cragmaw-flood.mjs";
import { printedCell, zoneCells } from "./cragmaw-geometry.mjs";

/** The latest collapse, waiting for the UI to announce it (see takeLedgeResult). */
let pendingResult = null;

export const WESTERN_PASSAGE_REGION = "025";
/** Ledge between the two escarpments, as printed-grid spans `{row: [firstCol, lastCol]}`. */
export const LEDGE_ROWS = Object.freeze({ 6: [9, 11] });
/** Where the tumbling mass lands: the first free square east of the ledge, nearest first. */
export const LEDGE_LANDING = Object.freeze([
  [12, 6], [12, 7], [13, 6], [13, 7], [12, 5], [13, 5], [12, 8], [13, 8],
]);
export const LEDGE_LIMIT_LB = 100;
export const LEDGE_SAVE_DC = 10;
export const LEDGE_DAMAGE = "2d6";
/** Flyers and climbers this far off the stone are not standing on the ledge. */
const OFF_THE_LEDGE_FT = 5;

export function westernPassageStory(battle) {
  battle.story ??= { visited: [], rescued: false };
  battle.story.westernPassage ??= { seeded: false, collapsed: false, at: null };
  return battle.story.westernPassage;
}

export function westernPassageRegion(map) {
  return map?.regions?.find((region) => region.id === WESTERN_PASSAGE_REGION) ?? null;
}

/** Rubble and escarpments: every square of the passage is difficult terrain (set once per room). */
export function seedWesternPassage(map, battle) {
  if (!isCragmawHideout(map) || !battle) return false;
  const region = westernPassageRegion(map);
  if (!region) return false; // The archive map owns the region; the one-room stub cannot place it.
  const story = westernPassageStory(battle);
  if (story.seeded) return false;
  battle.terrain ??= {};
  for (const cell of regionCells(map, region)) {
    const key = keyAt(cell.x, cell.y);
    if (!mapFloor(map, cell.x, cell.y, battle) || battle.terrain[key]) continue;
    battle.terrain[key] = "difficult";
  }
  story.seeded = true;
  return true;
}

export function ledgeCells(map, battle) {
  return zoneCells(map, battle, LEDGE_ROWS);
}

/** Body plus everything it carries, in pounds. */
export function weightOnLedge(battle, actor) {
  const gear = (actor.items ?? []).reduce((total, item) =>
    total + (Number(item.weight) || 0) * (Number(item.quantity) || 0), 0);
  const carried = (battle.actors ?? []).find((other) => other.id && other.id === actor.carrying);
  return bodyWeight(actor) + gear + (carried ? bodyWeight(carried) : 0);
}

/** Creatures standing on the ledge (conscious or not — a body is still weight). */
export function actorsOnLedge(battle, map) {
  const keys = new Set(ledgeCells(map, battle).map((cell) => keyAt(cell.x, cell.y)));
  return (battle.actors ?? []).filter((actor) =>
    occupies(actor) && !actor.dead && !actor.carriedBy && altitudeOf(actor) < OFF_THE_LEDGE_FT &&
    actorCells(actor).some((cell) => keys.has(keyAt(cell.x, cell.y))));
}

function ledgeToast(text) {
  return { key: "western-passage-ledge", name: "The ledge gives way!", entries: [text] };
}

function land(battle, map, actor, taken) {
  const spots = LEDGE_LANDING.map(([col, row]) => printedCell(map, col, row));
  const spot = spots.find((cell) => !taken.has(keyAt(cell.x, cell.y)) && canStand(battle, actor, cell.x, cell.y, map));
  if (!spot) return false;
  taken.add(keyAt(spot.x, spot.y));
  placeToken(battle, actor, spot.x, spot.y, map);
  return true;
}

/** The mass lets go: everyone on it rides it down east, saves, and is bruised (and maybe prone). */
export function collapseWesternLedge(battle, map, trigger, random = Math.random) {
  const story = westernPassageStory(battle);
  if (story.collapsed) return null;
  const victims = actorsOnLedge(battle, map);
  const caster = trigger ?? victims[0] ?? battle.actors?.find(occupies);
  return withActionEvent(battle, caster, {
    action: "Ledge collapse",
    kind: "hazard",
    target: "Western Passage",
  }, () => {
    story.collapsed = true;
    story.at = Date.now();
    log(battle, "The fragile ledge loosens and the whole mass tumbles down to the east!");

    const taken = new Set();
    const hurt = [];
    const dodged = [];
    for (const actor of victims) {
      land(battle, map, actor, taken);
      const save = savingThrow(actor, "dex", { battle, random });
      log(battle, actor.name + " Dexterity save (DC " + LEDGE_SAVE_DC + ") — " + save.breakdown + " = " + save.total + ".");
      const failed = save.total < LEDGE_SAVE_DC;
      const roll = rollDice(LEDGE_DAMAGE, { random, label: "rockfall bludgeoning" });
      const damage = failed ? roll.total : Math.floor(roll.total / 2);
      applyDamage(battle, actor, damage, "bludgeoning", false, random, "Rockfall");
      if (failed) {
        actor.prone = true;
        hurt.push(actor.name);
      } else {
        dodged.push(actor.name);
      }
      log(battle, actor.name + (failed ? " is buried in tumbling rubble and knocked prone." : " scrambles clear of the worst of it."));
    }

    let status = "The ledge between the escarpments collapses and slides east.";
    if (hurt.length) status += " Knocked prone: " + hurt.join(", ") + ".";
    if (dodged.length) status += " Kept their feet: " + dodged.join(", ") + ".";
    log(battle, status);
    // Held for the UI: a collapse can happen mid-walk, after a reaction, or on an enemy turn.
    const result = { collapsed: true, status, toast: ledgeToast(status), victims: victims.map((actor) => actor.name), hurt, dodged };
    if (!previewingInspiration(battle)) pendingResult = result;
    return result;
  });
}

/**
 * Call after anything moves. When the creatures standing on the ledge together weigh more than
 * 100 lb, it collapses. Returns the collapse result, or null when nothing happened.
 */
export function checkWesternLedge(battle, map, mover, random = Math.random) {
  if (!isCragmawHideout(map) || !battle || !westernPassageRegion(map)) return null;
  if (westernPassageStory(battle).collapsed) return null;
  const onLedge = actorsOnLedge(battle, map);
  if (!onLedge.length) return null;
  const load = onLedge.reduce((total, actor) => total + weightOnLedge(battle, actor), 0);
  if (load <= LEDGE_LIMIT_LB) return null;
  return collapseWesternLedge(battle, map, onLedge.includes(mover) ? mover : onLedge[0], random);
}

// Weight is judged on every square a creature walks onto, and where a jump lands, so a heavy
// creature can't stride across the ledge before anyone checks.
registerStepHook((battle, actor, board) => Boolean(checkWesternLedge(battle, board, actor)));

/** The collapse a step hook just caused, if the UI hasn't shown it yet. */
export function takeLedgeResult() {
  const result = pendingResult;
  pendingResult = null;
  return result;
}
