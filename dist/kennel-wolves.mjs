/** Cragmaw kennel (area 021): tether rock, Animal Handling, free / befriend, alert east den. */

import { addInspiration, actorIsUp, approachPath, canStand, d20, distanceFt, exploreToken, joinInitiative, log, occupies, keyAt, previewMovement, speedOf } from "./combat.mjs";
import { actorCells } from "./actor-space.mjs";
import { regionCells } from "./encounters.mjs";
import { mapFloor } from "./map-walls.mjs";
import { syncRewardSheets } from "./world-interactions.mjs";
import { normalizeFeature, markerFromFeature, setFeatureState, syncMarkerForFeature } from "./room-features.mjs";
import { actorPartyId, isPlayerCharacter } from "./parties.mjs";
import { engageEnemy, noticesEnemy } from "./exploration.mjs";
import { withActionEvent, recordAction } from "./action-events.mjs";

import {KENNEL_REGION, ALERT_REGION, POLE_ID, KENNEL_LAYOUT, CALM_DC, MEAT_NAME,
  MEAT_COST_SP, FOLLOW_DISTANCE_FT} from './adventure-library/lmop/cragmaw-hideout.mjs';
import {cragmawProgress, markCragmawProgress} from './cragmaw-progress.mjs';
export {KENNEL_REGION, ALERT_REGION, POLE_ID, KENNEL_LAYOUT, CALM_DC, MEAT_NAME, MEAT_COST_SP, FOLLOW_DISTANCE_FT};
export const ROCK_ASSET = "assets/kennel/tether-rock.png";

const CALM_ATTEMPTS = 2;
const fail = (message) => { throw new Error(message); };

export function isCragmawHideout(map) {
  return map?.module === "LMoP" && map?.id === "1ab";
}

export function kennelStory(battle) {
  battle.story ??= { visited: [], rescued: false };
  battle.story.kennel ??= {
    calmed: false,
    agitated: false,
    freed: false,
    befriended: false,
    alerted: false,
    betrayed: false,
    layout: 0,
  };
  return battle.story.kennel;
}

function failedCalmChecks(battle) {
  const stored=battle.flags?.cragmaw_wolves_failed_checks ?? battle.story?.kennel?.failedChecks;
  if (Number.isInteger(stored)) return stored;
  // Existing saves used agitation as the outcome of a single failed check.
  return cragmawProgress(battle,"cragmaw_wolves_agitated") ? 1 : 0;
}

function canSeatKennel(map, battle, x, y, occupied = null) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (occupied?.has(keyAt(x, y))) return false;
  if (battle.terrain?.[keyAt(x, y)] === "wall") return false;
  return mapFloor(map, x, y, battle);
}

/** Migrate hitch to the adventure rock-art cell; reseat wolves around it afterward. */
function applyKennelLayout(map, battle, rock) {
  if (!rock || !Number.isInteger(rock.x) || !Number.isInteger(rock.y)) return;
  const story = kennelStory(battle);
  const current = Math.max(Number(story.layout) || 0, Number(rock.layout) || 0);
  if (current >= KENNEL_LAYOUT) {
    story.layout = KENNEL_LAYOUT;
    rock.layout = KENNEL_LAYOUT;
    return;
  }
  // Fresh seeds stay on adventure/placement coords (no west nudge).
  // Prior layouts that sat one (or two) west of rock-art move east onto that cell.
  let east = 0;
  if (current === 1 || current === 3) east = 1;
  else if (current === 2) east = 2;
  if (east > 0) {
    const next = { x: rock.x + east, y: rock.y };
    if (canSeatKennel(map, battle, next.x, next.y)) {
      rock.x = next.x;
      rock.y = next.y;
    }
  }
  story.layout = KENNEL_LAYOUT;
  rock.layout = KENNEL_LAYOUT;
}

export function isKennelWolf(actor) {
  return Boolean(actor && (actor.kennelWolf || (actor.origin === KENNEL_REGION && /wolf/i.test(actor.statName || actor.name || ""))));
}

export function kennelWolves(battle) {
  return (battle.actors ?? []).filter((actor) => isKennelWolf(actor) && !actor.dead && actor.hp > 0);
}

function skillModifier(actor, skill) {
  const key = String(skill || "").toLowerCase().replace(/\s+/g, "");
  const bonus = actor.skillBonuses?.[key] ?? actor.skillBonuses?.["animal handling"];
  if (Number.isFinite(bonus)) return bonus;
  if (Number.isFinite(actor.skillBonuses?.["animalhandling"])) return actor.skillBonuses.animalhandling;
  return actor.ability?.wis ?? 0;
}

function copperOf(currency = {}) {
  return (Number(currency.cp) || 0)
    + (Number(currency.sp) || 0) * 10
    + (Number(currency.ep) || 0) * 50
    + (Number(currency.gp) || 0) * 100
    + (Number(currency.pp) || 0) * 1000;
}

function spendCopper(actor, copper) {
  actor.currency ??= {};
  let left = copperOf(actor.currency);
  if (left < copper) fail("You need " + MEAT_COST_SP + " sp for scrap meat.");
  left -= copper;
  const next = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
  next.pp = Math.floor(left / 1000); left %= 1000;
  next.gp = Math.floor(left / 100); left %= 100;
  next.ep = Math.floor(left / 50); left %= 50;
  next.sp = Math.floor(left / 10); left %= 10;
  next.cp = left;
  actor.currency = next;
}

export function hasScrapMeat(actor) {
  return (actor.items ?? []).some((item) => String(item.name).toLowerCase().includes("scrap meat") && (item.quantity ?? 1) > 0);
}

function takeMeat(battle, actor) {
  const item = (actor.items ?? []).find((entry) => String(entry.name).toLowerCase().includes("scrap meat") && (entry.quantity ?? 1) > 0);
  if (!item) return false;
  item.quantity = (item.quantity ?? 1) - 1;
  if (item.quantity <= 0) actor.items = actor.items.filter((entry) => entry !== item);
  syncRewardSheets(battle);
  return true;
}

function nearKennel(actor, battle, map, reach = 10) {
  if (!occupies(actor)) return false;
  const rock = kennelPole(battle);
  if (rock && Number.isInteger(rock.x) && distanceFt(actor, rock) <= reach) return true;
  return kennelWolves(battle).some((wolf) => occupies(wolf) && distanceFt(actor, wolf) <= reach);
}

export function kennelPole(battle) {
  return (battle.features ?? []).find((feature) => feature.id === POLE_ID)
    ?? (battle.markers ?? []).find((marker) => marker.id === POLE_ID || marker.visual === "rock" || marker.visual === "pole" || marker.type === "rock" || marker.type === "pole");
}

function markWolvesChained(battle) {
  for (const wolf of kennelWolves(battle)) {
    wolf.kennelWolf = true;
    wolf.origin ??= KENNEL_REGION;
    if (wolf.dead || wolf.hp<=0) continue;
    if (wolf.side === "party" || wolf.kennelAlly) continue;
    if (!kennelStory(battle).freed) {
      wolf.chained = true;
      if (wolf.side !== "hostile") wolf.side = "neutral";
    }
  }
}

function placePoleInKennel(map, battle) {
  const region = map.regions?.find((entry) => (entry.key ?? entry.id) === KENNEL_REGION || entry.id === KENNEL_REGION);
  if (!region) return null;
  const cells = regionCells(map, region).filter((cell) => mapFloor(map, cell.x, cell.y, battle) && battle.terrain?.[keyAt(cell.x, cell.y)] !== "wall");
  if (!cells.length) return null;
  const wolves = kennelWolves(battle).filter(occupies);
  // Prefer a free square near the pack centroid so ropes read clearly.
  let target = cells[0];
  if (wolves.length) {
    const cx = wolves.reduce((n, wolf) => n + wolf.x, 0) / wolves.length;
    const cy = wolves.reduce((n, wolf) => n + wolf.y, 0) / wolves.length;
    const occupied = new Set(battle.actors.filter(occupies).flatMap((actor) => actorCells(actor).map((cell) => keyAt(cell.x, cell.y))));
    target = cells
      .filter((cell) => !occupied.has(keyAt(cell.x, cell.y)))
      .sort((a, b) => (Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)))[0]
      ?? cells.sort((a, b) => (Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)))[0];
  }
  return target;
}

const WOLF_OFFSETS = [
  { x: -1, y: 0 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
];

/** Seat chained wolves around the tether rock so ropes converge on its center. */
function placeWolvesAroundRock(map, battle, rock) {
  if (!rock || !Number.isInteger(rock.x) || !Number.isInteger(rock.y)) return;
  const wolves = kennelWolves(battle).filter((wolf) => occupies(wolf) && wolf.chained && !wolf.kennelAlly);
  if (!wolves.length) return;
  const occupied = new Set(
    battle.actors
      .filter((actor) => occupies(actor) && !wolves.includes(actor))
      .flatMap((actor) => actorCells(actor).map((cell) => keyAt(cell.x, cell.y))),
  );
  occupied.add(keyAt(rock.x, rock.y));
  const region = map.regions?.find((entry) => (entry.key ?? entry.id) === KENNEL_REGION || entry.id === KENNEL_REGION);
  const floor = region
    ? new Set(regionCells(map, region).filter((cell) => mapFloor(map, cell.x, cell.y, battle)).map((cell) => keyAt(cell.x, cell.y)))
    : null;

  wolves.forEach((wolf, index) => {
    const preferred = WOLF_OFFSETS[index % WOLF_OFFSETS.length];
    const candidates = [
      preferred,
      { x: 0, y: -1 }, { x: 0, y: 1 }, { x: -1, y: -1 }, { x: -1, y: 1 },
      { x: 2, y: 0 }, { x: -2, y: 0 }, { x: 0, y: 2 }, { x: 0, y: -2 },
    ];
    for (const offset of candidates) {
      const x = rock.x + offset.x;
      const y = rock.y + offset.y;
      const key = keyAt(x, y);
      if (occupied.has(key)) continue;
      if (floor && !floor.has(key)) continue;
      if (battle.terrain?.[key] === "wall") continue;
      if (!mapFloor(map, x, y, battle)) continue;
      wolf.x = x;
      wolf.y = y;
      occupied.add(key);
      return;
    }
  });
}

function rockVisualFields(target = {}) {
  target.visual = "rock";
  target.type = "rock";
  // Rope anchor only — strip any leftover rock PNG / crate pip.
  delete target.image;
  target.hidden = true;
  target.revealed = true;
  target.name = "Kennel ropes";
  return target;
}

/** Seed invisible tether + chain state after the hideout scene populates. */
export function seedKennelWolves(map, battle) {
  if (!isCragmawHideout(map) || !map.regions?.some(region=>region.id===KENNEL_REGION)) return;
  const story=kennelStory(battle);
  const newWolves=kennelWolves(battle).some(wolf=>actorIsUp(wolf) && (!wolf.kennelWolf || !Object.hasOwn(wolf,'chained')));
  if (newWolves) markWolvesChained(battle);
  battle.features ??= [];
  battle.markers ??= [];
  const existingPole = battle.features.find((feature) => feature.id === POLE_ID);
  if (existingPole) {
    const needsLayout=(story.layout ?? 0)<KENNEL_LAYOUT || !Number.isInteger(existingPole.x) || newWolves;
    if (!needsLayout) return;
    rockVisualFields(existingPole);
    if (!Number.isInteger(existingPole.x)) {
      const cell = placePoleInKennel(map, battle);
      if (cell) Object.assign(existingPole, cell);
    }
    applyKennelLayout(map, battle, existingPole);
    placeWolvesAroundRock(map, battle, existingPole);
    syncPoleMarker(battle);
    return;
  }
  const cell = placePoleInKennel(map, battle);
  const feature = normalizeFeature(rockVisualFields({
    id: POLE_ID,
    regionId: KENNEL_REGION,
    kind: "mechanism",
    name: "Kennel ropes",
    state: "revealed",
    surfaceText: "Short ropes ring a scarred hitch. Three wolves strain against the rings.",
    truthText: "The kennel ropes hold the pack. Calm them, free them, or leave them tethered.",
    x: cell?.x,
    y: cell?.y,
    outcomes: [{ on: "use", effect: "log", text: "The ropes creak on the hitch." }],
  }), { moduleId: "LMoP", mapKey: "1ab", regionId: KENNEL_REGION });
  battle.features.push(feature);
  applyKennelLayout(map, battle, feature);
  placeWolvesAroundRock(map, battle, feature);
  syncPoleMarker(battle);
}

function syncPoleMarker(battle) {
  const feature = battle.features?.find((entry) => entry.id === POLE_ID);
  if (!feature) return;
  rockVisualFields(feature);
  const story = kennelStory(battle);
  if (story.betrayed) {
    feature.surfaceText = "The pack snarls at the rock, trust broken.";
    feature.truthText = "Attacking the pack broke the bond. The wolves fight as enemies.";
  } else if (story.freed && story.befriended) {
    feature.surfaceText = "Loose ropes hang from the rock. The pack stays close.";
    feature.truthText = "The pack is free and loyal.";
  } else if (story.freed) {
    feature.surfaceText = "An empty rock. The ropes hang loose.";
    feature.truthText = failedCalmChecks(battle)>=CALM_ATTEMPTS ? "The wolves tore through their ropes." : "The kennel ropes are loose.";
    setFeatureState(feature, "resolved");
  } else if (story.befriended) {
    feature.surfaceText = "The wolves wait by the rock, watching the party.";
    feature.truthText = "The pack trusts you. They follow and fight as allies — AI-controlled.";
  } else if (story.calmed) {
    feature.surfaceText = "The wolves lie quiet by the rock, ears soft.";
    feature.truthText = "The pack is calm. You could free them or try to befriend them.";
  } else if (story.agitated) {
    feature.surfaceText = "The wolves snarl at the ropes, ready to lunge.";
    feature.truthText = "One chance remains to calm the pack. Another failure will break the ropes.";
  } else {
    feature.surfaceText = "A scarred rock anchors short ropes. Three wolves strain against the rings.";
    feature.truthText = "The kennel rock holds the pack. Calm them, free them, or leave them tethered.";
  }
  const board = markerFromFeature(feature);
  rockVisualFields(board);
  board.hinted = false;
  const existing = battle.markers?.find((marker) => marker.id === POLE_ID);
  if (existing) Object.assign(existing, board, { x: feature.x, y: feature.y });
  else {
    battle.markers ??= [];
    battle.markers.push({ ...board, x: feature.x, y: feature.y });
  }
  syncMarkerForFeature(battle, feature);
  const marker = battle.markers.find((entry) => entry.id === POLE_ID || entry.featureId === POLE_ID);
  if (marker) {
    rockVisualFields(marker);
    // Keep an invisible rope anchor in markers; never show a board pip.
    marker.hidden = true;
    marker.revealed = true;
    delete marker.image;
  }
}

function kennelToast(key, name, text) {
  return { key, name, entries: [text] };
}

/** Contextual actions near the kennel rock / pack. */
export function kennelActions(battle, map, actor) {
  if (!isCragmawHideout(map) || !actorIsUp(actor) || actor.side !== "party" || actor.kennelAlly || battle.round) return [];
  if (!nearKennel(actor, battle, map)) return [];
  const story = kennelStory(battle);
  const wolves = kennelWolves(battle);
  if (!wolves.length && story.freed) return [];
  const actions = [];
  if (!story.calmed && !story.freed && !story.betrayed &&
      failedCalmChecks(battle)<CALM_ATTEMPTS && wolves.some((wolf) => wolf.chained)) {
    const retry=failedCalmChecks(battle)>0;
    actions.push({ id: "kennel-calm", label: retry ? "Last chance to calm the wolves" : "Calm the wolves (Animal Handling)" });
    if (hasScrapMeat(actor)) {
      actions.push({ id: "kennel-calm-meat", label: "Offer scrap meat (adv. Animal Handling)" });
    }
  }
  if (!story.freed && wolves.some((wolf) => wolf.chained)) {
    actions.push({ id: "kennel-free", label: "Free the wolves" });
  }
  if (story.calmed && !story.befriended && !story.betrayed && wolves.length) {
    actions.push({ id: "kennel-pet", label: "Pet / befriend the wolves" });
  }
  return actions;
}

export function alertEastDen(battle, map, investigatorTarget = null) {
  if (!isCragmawHideout(map)) return false;
  const story = kennelStory(battle);
  if (story.alerted) return;
  markCragmawProgress(battle,"cragmaw_wolves_alerted",true);
  const goblins=battle.actors.filter(actor=>
    actor.origin===ALERT_REGION && actor.side!=="party" && actorIsUp(actor) && occupies(actor));
  for (const goblin of goblins) {
    goblin.side = "hostile";
    goblin.alerted = true;
  }
  log(battle,goblins.length
    ? "Barking echoes east. Goblins shout and take up weapons."
    : "The wolves’ barking echoes through the cave.");
  if (!investigatorTarget || battle.round) return false;
  // One scout takes a normal move down a usable route, leaving time for the retry.
  for (const goblin of goblins) {
    const route=approachPath(battle,goblin,map,cell=>distanceFt(cell,investigatorTarget)<=10,{budget:Infinity});
    const step=route?.path.findLast(cell=>cell.cost<=speedOf(goblin) &&
      canStand(battle,goblin,cell.x,cell.y,map) &&
      !noticesEnemy(battle,map,investigatorTarget,{...goblin,x:cell.x,y:cell.y}));
    if (!step) continue;
    exploreToken(battle,goblin,step.x,step.y,map,undefined,{over:step.onDeck});
    log(battle,"Footsteps hurry from the eastern den toward the kennel.");
    return true;
  }
  return false;
}

function setWolvesHostile(battle) {
  for (const wolf of kennelWolves(battle)) {
    if (wolf.kennelAlly) continue;
    wolf.side = "hostile";
    wolf.chained = Boolean(wolf.chained);
  }
}

function fleeWolves(battle, map) {
  for (const wolf of kennelWolves(battle)) {
    wolf.chained = false;
    wolf.x = null;
    wolf.y = null;
    wolf.fled = true;
    wolf.side = "neutral";
  }
  log(battle, "The freed wolves bolt into the dark tunnels and are gone.");
}

function befriendWolves(battle, actor) {
  const partyId = actorPartyId(actor);
  for (const wolf of kennelWolves(battle)) {
    wolf.chained = false;
    wolf.side = "party";
    wolf.partyId = partyId;
    wolf.kennelAlly = true;
    wolf.kennelWolf = true;
    // Allies auto-act via AI; never claimable as a player slot.
    delete wolf.resolveDeath;
    if (battle.controllers) delete battle.controllers[wolf.id];
  }
  markCragmawProgress(battle,"cragmaw_wolves_befriended",true);
  markCragmawProgress(battle,"cragmaw_wolves_calmed",true);
  log(battle, actor.name + " wins the pack's trust. The wolves follow and fight beside the party.");
}

/**
 * Animal Handling to calm the pack. Meat grants advantage and is consumed on the attempt.
 * The first failure alerts the den. The second breaks the ropes and starts combat.
 * Always records a visible action/dice event like combat checks.
 */
export function calmKennelWolves(battle, map, actor, { useMeat = false, random = Math.random } = {}) {
  if (battle.round) fail("You can only try to calm the wolves outside combat.");
  if (!nearKennel(actor, battle, map)) fail("Move closer to the kennel first.");
  const story = kennelStory(battle);
  if (story.calmed) fail("The wolves are already calm.");
  if (story.freed) fail("The wolves are no longer tethered here.");
  if (story.betrayed) fail("The pack will not trust you again.");
  const failures=failedCalmChecks(battle);
  if (failures>=CALM_ATTEMPTS) fail("The party has used both attempts to calm the wolves.");
  const wolves = kennelWolves(battle).filter(wolf=>wolf.chained && actorIsUp(wolf) && occupies(wolf));
  if (!wolves.length) fail("There are no tethered wolves left to calm.");

  return withActionEvent(battle, actor, {
    action: "Animal Handling",
    kind: "check",
    target: "Kennel wolves",
  }, () => {
    let advantage = false;
    if (useMeat) {
      if (!takeMeat(battle, actor)) fail("You need scrap meat to offer.");
      advantage = true;
      log(battle, actor.name + " offers scrap meat to the pack.");
    }

    const modifier = skillModifier(actor, "animal handling");
    const roll = d20(modifier, { actor, check:true, advantage, random, label: "Animal Handling" });
    addInspiration(actor,roll,random);
    log(battle, actor.name + " Animal Handling (DC " + CALM_DC + ")" + (advantage ? " with advantage" : "")
      + " — " + roll.breakdown + " = " + roll.total + ".");

    if (roll.total >= CALM_DC) {
      markCragmawProgress(battle,"cragmaw_wolves_calmed",true);
      markCragmawProgress(battle,"cragmaw_wolves_agitated",false);
      for (const wolf of wolves) {
        wolf.side = "neutral";
        wolf.calmed = true;
      }
      syncPoleMarker(battle);
      const status = "Success — the wolves ease against the ropes, ears soft. The pack is calm.";
      log(battle, status);
      recordAction(battle, actor, {
        outcome: "Success",
        total: roll.total,
        dc: CALM_DC,
        messages: [status],
      });
      return {
        success: true,
        status,
        toast: kennelToast("kennel-calm-ok", "Wolves calmed", status),
        roll,
      };
    }

    const failedChecks=failures+1;
    const brokeFree=failedChecks>=CALM_ATTEMPTS;
    markCragmawProgress(battle,"cragmaw_wolves_failed_checks",failedChecks);
    markCragmawProgress(battle,"cragmaw_wolves_agitated");
    const scout=alertEastDen(battle,map,brokeFree ? null : actor);
    let engage=false;
    if (brokeFree) {
      markCragmawProgress(battle,"cragmaw_wolves_freed");
      for (const wolf of wolves) wolf.chained=false;
      setWolvesHostile(battle);
      const foe=wolves.find(wolf=>actorIsUp(wolf) && occupies(wolf));
      engage=Boolean(foe && engageEnemy(battle,map,actor,foe,true,random,{surprise:false}));
    }
    syncPoleMarker(battle);
    const status=brokeFree
      ? "The wolves snap their ropes and lunge at the party!"
      : "The wolves howl and strain against the ropes. Their barking carries to the eastern den. " +
        (scout ? "Footsteps are closing in. " : "") + "One attempt remains.";
    log(battle,status);
    recordAction(battle,actor,{outcome:"Fail",total:roll.total,dc:CALM_DC,messages:[status]});
    return {success:false,status,toast:kennelToast(brokeFree ? "kennel-breakout" : "kennel-calm-fail",
      brokeFree ? "The pack breaks free" : "Pack agitated",status),roll,engage};
  });
}

/** Open the ropes. Calm pack flees; agitated/uncalmed pack attacks and alerts the den. */
export function freeKennelWolves(battle, map, actor, random = Math.random) {
  if (!nearKennel(actor, battle, map, 5)) fail("Move within 5 feet of the rock or wolves to free them.");
  const story = kennelStory(battle);
  if (story.freed) fail("The ropes are already open.");
  const wolves = kennelWolves(battle).filter(wolf=>wolf.chained && actorIsUp(wolf) && occupies(wolf));
  if (!wolves.length) fail("No wolves remain on the ropes.");

  return withActionEvent(battle, actor, {
    action: "Free the wolves",
    kind: "ability",
    target: "Kennel rock",
  }, () => {
    markCragmawProgress(battle,"cragmaw_wolves_freed",true);
    for (const wolf of wolves) wolf.chained = false;
    syncPoleMarker(battle);

    if (story.befriended) {
      const status = "You open the ropes. The pack stays close, still loyal.";
      log(battle, actor.name + " opens the ropes. The pack stays close, still loyal.");
      recordAction(battle, actor, { outcome: "Freed", messages: [status] });
      return { status, toast: kennelToast("kennel-free-ally", "Pack freed", status), engage: false };
    }

    if (story.calmed) {
      fleeWolves(battle, map);
      const status = "You free the calm wolves. They flee into the caves.";
      recordAction(battle, actor, { outcome: "Freed", messages: [status] });
      return { status, toast: kennelToast("kennel-free-flee", "Wolves flee", status), engage: false };
    }

    markCragmawProgress(battle,"cragmaw_wolves_agitated",true);
    setWolvesHostile(battle);
    alertEastDen(battle, map);
    log(battle, actor.name + " frees the snarling pack — they turn on the party!");
    const foe = wolves.find((wolf) => occupies(wolf));
    const engaged = foe ? engageEnemy(battle, map, actor, foe, true, random) : false;
    const status = engaged || "The freed wolves attack!";
    recordAction(battle, actor, { outcome: "Hostile", messages: [status] });
    return {
      status,
      toast: kennelToast("kennel-free-attack", "Pack turns!", status),
      engage: Boolean(engaged),
    };
  });
}

/** Pet a calm pack to bind them as AI-controlled combat allies. */
export function petKennelWolves(battle, map, actor) {
  if (!nearKennel(actor, battle, map)) fail("Move closer to the wolves first.");
  const story = kennelStory(battle);
  if (story.betrayed) fail("The pack will not trust you again.");
  if (!story.calmed) fail("Calm the wolves before trying to befriend them.");
  if (story.befriended) fail("The pack already trusts you.");
  const wolves = kennelWolves(battle);
  if (!wolves.length) fail("No wolves remain to befriend.");

  return withActionEvent(battle, actor, {
    action: "Befriend the pack",
    kind: "ability",
    target: "Kennel wolves",
  }, () => {
    befriendWolves(battle, actor);
    syncPoleMarker(battle);
    const status = "The wolves lean into your hand. They will follow and fight for you — the pack acts on its own.";
    recordAction(battle, actor, { outcome: "Bonded", messages: [status] });
    return {
      status,
      toast: kennelToast("kennel-pet", "Pack bonded", status),
    };
  });
}

export function canProvokeKennel(attacker, target) {
  return isPlayerCharacter(attacker) && isKennelWolf(target) && !target.fled && attacker.id!==target.id;
}

// Record a committed attack before resolving hit or damage. Apply the pack's
// response after the action so initiative never interrupts a weapon or spell roll.
export function noteKennelAttack(battle, attacker, target) {
  if (canProvokeKennel(attacker,target)) {
    battle.kennelBetrayal={attackerId:attacker.id,victimId:target.id};
  }
}

export function resolveKennelAttack(battle, map, random) {
  const pending=battle.kennelBetrayal;
  if (!pending) return null;
  delete battle.kennelBetrayal;
  const attacker=battle.actors.find(actor=>actor.id===pending.attackerId);
  const target=battle.actors.find(actor=>actor.id===pending.victimId);
  return provokeKennelPack(battle,map,attacker,target,random);
}

export function provokeKennelPack(battle, map, attacker, victim, random = Math.random) {
  if (!canProvokeKennel(attacker,victim)) return null;
  const pack=kennelWolves(battle).filter(wolf=>!wolf.fled);
  const previousTarget=battle.kennelAggro;
  const alreadyHostile=pack.every(wolf=>wolf.side==="hostile");
  battle.kennelAggro=attacker.id;
  if (alreadyHostile && previousTarget===attacker.id && battle.round) return null;
  const wasBonded=kennelStory(battle).befriended;
  if (wasBonded) markCragmawProgress(battle,"cragmaw_wolves_betrayed");
  markCragmawProgress(battle,"cragmaw_wolves_befriended",false);
  markCragmawProgress(battle,"cragmaw_wolves_calmed",false);
  markCragmawProgress(battle,"cragmaw_wolves_agitated");
  markCragmawProgress(battle,"cragmaw_wolves_freed");
  for (const wolf of pack) {
    wolf.kennelAlly=false;
    wolf.chained=false;
    wolf.side="hostile";
    delete wolf.partyId;
    delete wolf.calmed;
    if (battle.controllers) delete battle.controllers[wolf.id];
  }
  alertEastDen(battle,map);
  syncPoleMarker(battle);
  const foe=pack.find(wolf=>actorIsUp(wolf) && occupies(wolf));
  if (!battle.round && foe) engageEnemy(battle,map,attacker,foe,true,random);
  if (battle.round) {
    for (const wolf of pack) joinInitiative(battle,wolf,random);
    pullAlertedDen(battle,map,random);
  }
  const status=(wasBonded ? "The pack's trust is broken! " : "")+"The wolves turn on "+attacker.name+".";
  log(battle,status);
  return {status,toast:kennelToast("kennel-provoked","Pack provoked",status)};
}

/**
 * Keep befriended wolves near their party leader while exploring.
 * Skips combat — AI turns handle combat positioning.
 */
export function followKennelAllies(battle, map, leader) {
  if (!isCragmawHideout(map) || battle.round || !occupies(leader) || leader.side !== "party" || leader.kennelAlly) return [];
  if (!kennelStory(battle).befriended) return [];
  const partyId = actorPartyId(leader);
  const moved = [];
  for (const wolf of kennelWolves(battle).filter((entry) =>
    entry.kennelAlly && entry.side === "party" && actorPartyId(entry) === partyId && occupies(entry) && actorIsUp(entry))) {
    if (distanceFt(wolf, leader) <= FOLLOW_DISTANCE_FT) continue;
    const goal = bestFollowSquare(battle, map, wolf, leader);
    if (!goal || (goal.x === wolf.x && goal.y === wolf.y)) continue;
    const path = previewMovement(battle, wolf, goal.x, goal.y, map);
    let landed = null;
    if (path?.path?.length) {
      // Take a short leash step — stay near without teleporting across the map.
      const budget = Math.min(40, path.cost || 40);
      for (const step of path.path) {
        if (step.cost > budget) break;
        if (battle.actors.some((other) => other.id !== wolf.id && occupies(other) && other.x === step.x && other.y === step.y)) continue;
        landed = step;
      }
    }
    // Exploration fallback when pathing lacks floor/walls data: step onto a free follow square.
    if (!landed && canStand(battle, wolf, goal.x, goal.y, map) && distanceFt(wolf, goal) <= 40) {
      landed = goal;
    }
    if (!landed) continue;
    wolf.x = landed.x;
    wolf.y = landed.y;
    moved.push(wolf);
  }
  if (moved.length) log(battle, moved.map((wolf) => wolf.name).join(", ") + " pad after the party.");
  return moved;
}

function bestFollowSquare(battle, map, wolf, leader) {
  const slots = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (!dx && !dy) continue;
      const cell = { x: leader.x + dx, y: leader.y + dy };
      if (!canStand(battle, wolf, cell.x, cell.y, map)) continue;
      slots.push({ ...cell, dist: distanceFt(cell, leader) + distanceFt(cell, wolf) * 0.01 });
    }
  }
  slots.sort((a, b) => a.dist - b.dist);
  return slots[0] ?? null;
}

/** Buy scrap meat from Durnan in the Yawning Portal (2 sp). */
export function buyScrapMeat(battle, actor) {
  spendCopper(actor, MEAT_COST_SP * 10);
  actor.items ??= [];
  const existing = actor.items.find((item) => String(item.name).toLowerCase() === MEAT_NAME.toLowerCase());
  if (existing) existing.quantity = (existing.quantity ?? 1) + 1;
  else actor.items.push({
    name: MEAT_NAME,
    quantity: 1,
    weight: 1,
    notes: "Fresh scraps from the Yawning Portal kitchen. Advantage when calming beasts.",
  });
  syncRewardSheets(battle);
  log(battle, actor.name + " buys scrap meat for " + MEAT_COST_SP + " sp.");
  return { status: "Bought scrap meat (" + MEAT_COST_SP + " sp). Useful for calming animals." };
}

/** Pull alerted den goblins into an open fight. */
export function pullAlertedDen(battle, map, random = Math.random) {
  if (!isCragmawHideout(map) || !kennelStory(battle).alerted || !battle.round) return;
  for (const goblin of battle.actors.filter((actor) =>
    actor.origin === ALERT_REGION && actor.side === "hostile" && actorIsUp(actor) && occupies(actor))) {
    joinInitiative(battle, goblin, random);
  }
}

/** Befriended pack members that missed the opening roll still join and fight beside the party. */
export function pullBefriendedPack(battle, map, random = Math.random) {
  if (!isCragmawHideout(map) || !battle.round) return;
  for (const wolf of kennelWolves(battle)) {
    if (!wolf.kennelAlly || wolf.side !== "party" || !actorIsUp(wolf) || !occupies(wolf)) continue;
    joinInitiative(battle, wolf, random);
  }
}

export function runKennelAction(actionId, battle, map, actor, random = Math.random) {
  if (actionId === "kennel-calm") return calmKennelWolves(battle, map, actor, { useMeat: false, random });
  if (actionId === "kennel-calm-meat") return calmKennelWolves(battle, map, actor, { useMeat: true, random });
  if (actionId === "kennel-free") return freeKennelWolves(battle, map, actor, random);
  if (actionId === "kennel-pet") return petKennelWolves(battle, map, actor);
  return null;
}
