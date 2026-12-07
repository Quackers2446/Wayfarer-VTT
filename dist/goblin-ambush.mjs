/** LMoP Goblin Arrows — Triboar Trail cart ambush. */

import {
  actorIsUp,
  addCondition,
  condition,
  distanceFt,
  log,
  makeActor,
  occupies,
  removeCondition,
  startInitiative,
  withinCombatReach,
} from "./combat.mjs";
import { engageEnemy } from "./exploration.mjs";
import { passivePerception, resolveEncounterSurprise } from "./surprise.mjs";
import { bestiaryTokenPath } from "./rules-library.mjs";
import { normalizeFeature, markerFromFeature } from "./room-features.mjs";
import { cragmawHideoutMap } from "./encounters.mjs";

export const AMBUSH_MODULE = "LMoP";
export const AMBUSH_ID = "triboar-ambush";
export const AMBUSH_KEY = "/assets/lmop-ambush/triboar-trail.jpg";
export const AMBUSH_PERCEPTION_DC = 15;
/** Reach the cart (adjacent / on it) before the goblins spring. */
export const AMBUSH_TRIGGER_FT = 5;
/** Goblin Stealth bonus for the shared surprise check (MM / LMoP). */
export const GOBLIN_STEALTH_BONUS = 6;
/** Preferred standoff for the two bow goblins. */
export const AMBUSH_RANGED_FT = 30;

const CELL = 51.2; // 1024 / 20
const rect = (cx, cy, w, h) => {
  const x = cx * CELL, y = cy * CELL;
  return [[x, y], [x + w * CELL, y], [x + w * CELL, y + h * CELL], [x, y + h * CELL]];
};

const GOBLIN_TOKEN = bestiaryTokenPath({ name: "Goblin", source: "MM" });

/** Built-in ambush map (20×20 on the supplied trail art). */
export const triboarAmbushMap = {
  module: AMBUSH_MODULE,
  key: AMBUSH_KEY,
  id: AMBUSH_ID,
  title: "Triboar Trail",
  caption: "Goblin Arrows",
  asset: AMBUSH_KEY,
  artist: "User-supplied ambush map",
  width: 1024,
  height: 1024,
  size: CELL,
  cols: 20,
  rows: 20,
  offsetX: 0,
  offsetY: 0,
  cellWidth: CELL,
  cellHeight: CELL,
  sourceGrid: { width: CELL, height: CELL, x: 0, y: 0, divisions: 1 },
  regions: [
    {
      id: "entry",
      entry: {
        name: "Trail approach",
        entries: [{
          type: "insetReadaloud",
          entries: [
            "The Triboar Trail narrows between trees and stone. Ahead, something dark lies across the path.",
          ],
        }],
      },
      points: rect(7, 14, 6, 5),
    },
    {
      id: "wreck",
      entry: {
        name: "Overturned cart",
        entries: [{
          type: "insetReadaloud",
          entries: [
            "An overturned wagon blocks the trail. Dead draft horses sprawl in the dust, and supplies are scattered around the wreck.",
          ],
        }],
      },
      points: rect(7, 4, 6, 7),
    },
    {
      id: "woods-west",
      entry: { name: "Western thicket", entries: ["Brush and boulders crowd the west verge."] },
      points: rect(1, 3, 6, 10),
    },
    {
      id: "woods-east",
      entry: { name: "Eastern thicket", entries: ["Trees and rock give cover east of the trail."] },
      points: rect(13, 3, 6, 10),
    },
  ],
};

export function isGoblinAmbush(map) {
  return map?.module === AMBUSH_MODULE && (map?.id === AMBUSH_ID || map?.key === AMBUSH_KEY);
}

/** True while ambush goblins are holding — do not auto-start combat with them yet. */
export function ambushHoldingFire(battle, enemy) {
  if (!enemy?.ambushGoblin || !battle) return false;
  const story = battle.story?.ambush;
  return !story?.sprung && !story?.cleared;
}

export function ambushStory(battle) {
  battle.story ??= { visited: [], rescued: false };
  battle.story.ambush ??= {
    seeded: false,
    noticed: false,
    sprung: false,
    cleared: false,
  };
  return battle.story.ambush;
}

function cartAnchor(battle) {
  return (battle.features ?? []).find((feature) => feature.id === "LMoP|triboar-ambush|wreck|cart")
    ?? { x: 9, y: 6 };
}

function makeAmbushGoblin(index, x, y) {
  const role = index < 2 ? "melee" : "ranged";
  const actor = makeActor({
    name: "Goblin " + (index + 1),
    side: "hostile",
    creatureType: "humanoid",
    hp: 7,
    maxHp: 7,
    ac: 15,
    initiative: 2,
    dex: 14,
    ability: { str: -1, dex: 2, con: 0, int: 0, wis: -1, cha: -1 },
    saves: { str: -1, dex: 2, con: 0, int: 0, wis: -1, cha: -1 },
    x,
    y,
    origin: index < 2 ? "woods-west" : "woods-east",
    ambushGoblin: true,
    ambushRole: role,
    nimbleEscape: true,
    skillBonuses: { stealth: GOBLIN_STEALTH_BONUS },
    statName: "Goblin",
    source: "MM",
    tokenArt: GOBLIN_TOKEN,
    speed: 30,
    attacks: [
      { name: "Scimitar", bonus: 4, damage: "1d6+2", type: "slashing", reach: 5 },
      { name: "Shortbow", bonus: 4, damage: "1d6+2", type: "piercing", normalRange: 80, longRange: 320 },
    ],
  });
  return actor;
}

/** Ensure melee/ranged roles without teleporting — goblins keep seed seats and close on their turns. */
function assignAmbushRoles(battle) {
  ambushGoblins(battle).forEach((goblin, index) => {
    goblin.ambushRole ??= index < 2 ? "melee" : "ranged";
  });
}

/** Place cart feature + four hidden goblins after the ambush map loads. */
export function seedGoblinAmbush(map, battle) {
  if (!isGoblinAmbush(map) || !battle) return;
  const story = ambushStory(battle);
  // Fog stays on by default (same as other expedition maps).
  battle.features ??= [];
  battle.markers ??= [];

  const cartId = "LMoP|triboar-ambush|wreck|cart";
  if (!battle.features.some((feature) => feature.id === cartId)) {
    const feature = normalizeFeature({
      id: cartId,
      regionId: "wreck",
      kind: "object",
      name: "Overturned cart",
      state: "revealed",
      surfaceText: "A wrecked wagon blocks the trail. Dead horses and spilled crates litter the stones.",
      truthText: "The wreck looks recent. Brush on both sides of the trail would hide a small ambush.",
      x: 9,
      y: 6,
    }, { moduleId: "LMoP", mapKey: AMBUSH_ID, regionId: "wreck" });
    battle.features.push(feature);
    battle.markers.push(markerFromFeature(feature));
  }

  const existing = (battle.actors ?? []).filter((actor) => actor.ambushGoblin);
  if (!existing.length && !story.cleared) {
    const spots = [
      { x: 5, y: 5 }, { x: 4, y: 7 },
      { x: 14, y: 5 }, { x: 15, y: 7 },
    ];
    spots.forEach((spot, index) => {
      const goblin = makeAmbushGoblin(index, spot.x, spot.y);
      battle.actors.push(goblin);
      // No fixed Hide total — engage rolls group Stealth (+6) for surprise.
      addCondition(battle, goblin, "Hidden", 3600);
    });
  }

  story.seeded = true;
}

function ambushGoblins(battle) {
  return (battle.actors ?? []).filter((actor) =>
    actor.ambushGoblin && !actor.dead && actor.hp > 0 && occupies(actor));
}

function revealAmbushGoblins(battle, reason) {
  for (const goblin of ambushGoblins(battle)) {
    removeCondition(goblin, condition(goblin, "Hidden"));
  }
  if (reason) log(battle, reason);
}

/**
 * While exploring: passive Perception may notice the ambush; combat only springs at the cart.
 * @returns {null|{status,toast,surprise,engage}}
 */
export function checkGoblinAmbush(battle, map, mover, random = Math.random) {
  if (!isGoblinAmbush(map) || !battle || battle.round) return null;
  const story = ambushStory(battle);
  if (story.sprung || story.cleared) return null;
  const goblins = ambushGoblins(battle);
  if (!goblins.length) {
    story.cleared = true;
    return null;
  }

  const heroes = (battle.actors ?? []).filter((actor) =>
    actor.side === "party" && occupies(actor) && actorIsUp(actor));
  if (!heroes.length) return null;

  // Passive Perception (DC 15): notice the ambush, but goblins stay Hidden until the cart.
  if (!story.noticed) {
    const spotter = heroes.find((hero) => passivePerception(hero) >= AMBUSH_PERCEPTION_DC);
    if (spotter) {
      story.noticed = true;
      log(battle, spotter.name + " notices figures crouched in the brush by the wreck (passive Perception " +
        passivePerception(spotter) + " vs DC " + AMBUSH_PERCEPTION_DC + "). The goblins hold still.");
      return {
        status: spotter.name + " notices an ambush waiting by the overturned cart.",
        toast: {
          key: "lmop-ambush-spotted",
          name: "Ambush spotted",
          entries: [
            "You catch movement in the trees near the wreck — goblins lying in wait. They do not attack until you reach the cart.",
          ],
        },
        surprise: false,
        engage: false,
      };
    }
  }

  const cart = cartAnchor(battle);
  const nearCart = heroes.find((hero) => distanceFt(hero, cart) <= AMBUSH_TRIGGER_FT)
    ?? (mover && distanceFt(mover, cart) <= AMBUSH_TRIGGER_FT ? mover : null);
  if (!nearCart) return null;

  story.sprung = true;
  // Title stays "Triboar Trail" until the ambush actually springs.
  if (map && !/ambush/i.test(map.title ?? "")) map.title = "Triboar Trail — Goblin Ambush";
  // Keep seed seats — melee rush / bow standoff happen on their turns with move animation.
  assignAmbushRoles(battle);
  const goblinsNow = ambushGoblins(battle);
  const seats = goblinsNow.map((goblin) => ({ id: goblin.id, x: goblin.x, y: goblin.y }));
  const foe = goblinsNow[0] ?? goblins[0];
  // Engage while still Hidden so the shared surprise rules can apply; LMoP: party cannot surprise goblins.
  let engaged = null;
  try {
    engaged = engageEnemy(battle, map, nearCart, foe, story.noticed, random, {
      denySurpriseFrom: ["party"],
    });
  } catch (error) {
    log(battle, error.message);
  }
  // The ambush must always open the fight. If the ordinary engagement path did not
  // start initiative, resolve surprise and roll it here before revealing the goblins.
  if (!battle.round) {
    try {
      const nearby=heroes.filter(hero=>hero===nearCart || goblinsNow.some(goblin=>withinCombatReach(battle,map,hero,goblin)));
      const participants=new Set([...nearby,...goblinsNow].map(actor=>actor.id));
      if (!nearby.some((hero) => condition(hero, "Surprised"))) {
        resolveEncounterSurprise(battle, map, participants, {
          random, noticed: story.noticed, initiator: nearCart, denySurpriseFrom: ["party"],
        });
      }
      startInitiative(battle, random, participants, map);
      engaged ||= "The goblins attack from the thickets!";
    } catch (error) {
      log(battle, error.message);
    }
  }
  const surprise = Boolean(battle.round && heroes.some((hero) => condition(hero, "Surprised")));
  const stealthLine = (battle.log ?? []).slice().reverse().find((line) => /Stealth/i.test(line));
  const stealthTotal = surprise
    ? Number((stealthLine || "").match(/=\s*(-?\d+)/)?.[1]) || null
    : null;
  revealAmbushGoblins(battle, story.noticed
    ? "The goblins you spotted spring their ambush as you reach the cart!"
    : "Goblins burst from the trees as you reach the wreck!");
  return {
    status: surprise
      ? "Surprise! The goblins spring from the brush."
      : "The goblins spring from the brush!",
    toast: {
      key: surprise ? "lmop-ambush-surprise" : "lmop-ambush-fight",
      name: surprise ? "Surprise!" : "Ambush!",
      entries: [surprise
        ? "Goblins burst from the thickets around the wreck!"
        : "Goblins burst from the thickets and attack!"],
    },
    surprise,
    engage: Boolean(engaged || battle.round),
    stealthTotal,
    seats,
  };
}

/** Mark the site cleared when every ambush goblin is down. */
export function refreshAmbushCleared(battle, map) {
  if (!isGoblinAmbush(map) || !battle) return false;
  const story = ambushStory(battle);
  if (story.cleared) return false;
  const live = ambushGoblins(battle);
  if (live.length) return false;
  story.cleared = true;
  story.sprung = true;
  log(battle, "The trail falls quiet. Goblin tracks lead north toward the hills — and Cragmaw Hideout.");
  return true;
}

export function ambushActions(battle, map, actor) {
  if (!isGoblinAmbush(map) || !actorIsUp(actor) || actor.side !== "party" || battle.round) return [];
  const story = ambushStory(battle);
  const actions = [];
  if (story.cleared || !ambushGoblins(battle).length) {
    actions.push({ id: "ambush-follow-tracks", label: "Follow the goblin tracks north" });
  }
  actions.push({ id: "ambush-withdraw", label: "Withdraw to the Yawning Portal" });
  return actions;
}

export function runAmbushAction(actionId, battle, map, actor) {
  if (!actionId?.startsWith("ambush-")) return null;
  if (!ambushActions(battle, map, actor).some((entry) => entry.id === actionId)) {
    throw new Error("That ambush action is not available.");
  }
  if (actionId === "ambush-follow-tracks") {
    log(battle, "You follow the goblin trail into the hills. A damp cave mouth opens ahead — Cragmaw Hideout.");
    return {
      travelExpedition: structuredClone(cragmawHideoutMap),
      status: "You arrive at Cragmaw Hideout.",
      discovery: {
        key: "lmop:ambush:tracks",
        map: map.title,
        name: "Goblin trail",
        entries: ["Bloody tracks and crushed brush lead from the wreck north to a cave in the hills."],
      },
    };
  }
  if (actionId === "ambush-withdraw") {
    return { withdraw: true, status: "You pull back toward Waterdeep and the Yawning Portal." };
  }
  throw new Error("Unknown ambush action.");
}
