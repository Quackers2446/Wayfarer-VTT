import {adventureScene} from './adventure-library/index.mjs';
import {cragmawProgress} from './cragmaw-progress.mjs';
import {isEntryWell,undermountainMap,wellRope} from './adventure-library/wdmm/dungeon-level.mjs';
import {delveRoster,hubExpeditionKey,sameDelveRoster,WELL_FARE} from './hub-expeditions.mjs';
/** Yawning Portal hub interactions, Missing Expedition quest, and expedition travel helpers. */

import {gridGeometry,savedGridAlignment} from "./map-grid.mjs";
import {freshRoomVitals} from "./character-sync.mjs";
import {sceneFields} from "./room-state.mjs";
import { actorIsUp, canStand, distanceFt, lineClear, log, makeActor, occupies, placeToken } from "./combat.mjs";
import { regionCells, YP_ROOF_KEY, ypHubMaps } from "./encounters.mjs";
import { BAR_LEDGER, DELVE_BOARD, DRIFTWOOD, DRIFTWOOD_DOOR, VALE_DOOR, driftwoodMap, isDriftwood } from "./driftwood-tavern.mjs";
import { footlockerReach, settleFootlockers } from "./footlockers.mjs";
import { VALE, valeMap, ARRIVAL, CITY_DOOR } from "./wilds-map.mjs";
import { areaOf, isWild, roadShut } from "./wild-areas.mjs";
import { SITES, gatherScene } from "./delve-sites.mjs";
import { seedVale, seedValeGround } from "./wilds.mjs";
import { delveState, isDelve } from "./delve.mjs";
import { delvePaid, delveReceipt, delveResult, extractionStatus, voteToExtract } from "./delve-result.mjs";
import { floorTerrain } from "./dungeon-generator.mjs";
import { triboarAmbushMap } from "./goblin-ambush.mjs";
import { HUB_TABLES, nearHubTable, seedHubPatrons, sitAtHubTable, talkToPatron } from "./hub-ambience.mjs";
import { bestiaryTokenPath } from "./rules-library.mjs";
import { clientFloorBattle, commitHubFloorState, travelActorFloor, travelExpedition, travelRoom } from "./room-state.mjs";
import {hasTavernConversation, payTavern, tavernContact, tavernWallet, tavernWellAvailable} from "./tavern-life.mjs";
import { cellsNearSpawn } from "./spawn-points.mjs";
import { actorPartyId, DEFAULT_PARTY_ID, isPlayerCharacter } from "./parties.mjs";


const DURNAN_TOKEN = bestiaryTokenPath({ name: "Durnan", source: "WDH" });

export const YP_CELLAR = "/assets/yawning-portal/cellar.webp";
export const YP_FIRST = "/assets/yawning-portal/1st-floor.webp";
export const YP_SECOND = "/assets/yawning-portal/2nd-floor.webp";
export const YP_THIRD = "/assets/yawning-portal/3rd-floor.webp";
export const YP_ROOF = YP_ROOF_KEY;
/** The pavement outside the Portal's front door, where the walk to the Driftwood starts. */
const PORTAL_STREET = {x: 4, y: 23};
/** Just inside the Portal's front door, where someone walking over from the Driftwood comes in. */
export const PORTAL_DOOR = {x: 11, y: 21};
const TAVERN_REVISION = 1;

/** Keep the roof in the stack so characters saved there can descend. */
export const YP_FLOOR_ORDER = [YP_CELLAR, YP_FIRST, YP_SECOND, YP_THIRD, YP_ROOF];

/** Interior region ids on the 1st floor — everything else walkable is outdoor/street. */
const YP_FIRST_INTERIOR_REGION_IDS = new Set([
  "common", "well", "kitchen", "gilded-wheel", "hearth", "east-taproom",
  "stairs-spiral-se", "stairs-spiral-ne", "stairs-service", "stairs-kitchen", "stairs-west-mid",
]);

/**
 * Stair landings shared across stacked floors (same grid XY).
 * minFloor/maxFloor are indices into YP_FLOOR_ORDER — you can travel between
 * consecutive floors in [minFloor, maxFloor].
 */
export const YP_STAIR_LANDINGS = [
  { id: "spiral-se", x: 28, y: 19, minFloor: 1, maxFloor: 3 },
  { id: "spiral-ne", x: 28, y: 6, minFloor: 1, maxFloor: 4 },
  /** NW kitchen alcove — cellar only (separate from the west climb stairs). */
  { id: "service", x: 3, y: 6, minFloor: 0, maxFloor: 1, kind: "cellar" },
  /** Kitchen-side climb between common room and 2nd. */
  { id: "kitchen", x: 10, y: 6, minFloor: 1, maxFloor: 2 },
  /** West-wing stairwell (south of kitchen) — 1st ↔ 2nd ↔ 3rd. */
  { id: "west-mid", x: 9, y: 12, minFloor: 1, maxFloor: 3 },
  /** Exterior north stairs: street (1st outdoor) ↔ 2nd-floor balcony. */
  { id: "balcony-n", x: 15, y: 4, minFloor: 1, maxFloor: 2, kind: "balcony" },
];

export function ypFloorIndex(key) {
  return YP_FLOOR_ORDER.indexOf(key);
}

/** Shared vertical shafts — positions must match on every stacked floor template. */
export function isYpSharedStairFeature(feature) {
  if (!feature) return false;
  if (feature.stairId || feature.hubAction === "stairs" || feature.hubAction === "stairs-up" || feature.hubAction === "stairs-down") {
    return true;
  }
  const id = String(feature.id || "");
  return id.startsWith("YPHub|stairs|") || id.startsWith("YPHub|yp-first|stairs-up|");
}

function stairFeatureKey(feature) {
  if (feature?.stairId) return feature.stairId;
  const id = String(feature?.id || "");
  const match = id.match(/(?:YPHub\|stairs\||YPHub\|yp-first\|stairs-up\|)(.+)$/);
  return match?.[1] || id;
}

/** Canonical landing meta for a stair id / nearby cell — never invent cellar range by accident. */
export function ypLandingById(stairId) {
  return YP_STAIR_LANDINGS.find((entry) => entry.id === stairId) ?? null;
}

function ypLandingNearCell(x, y, radius = 1) {
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  let best = null;
  let bestDist = Infinity;
  for (const landing of YP_STAIR_LANDINGS) {
    const dist = Math.max(Math.abs(landing.x - x), Math.abs(landing.y - y));
    if (dist <= radius && dist < bestDist) {
      best = landing;
      bestDist = dist;
    }
  }
  return best;
}

/** Resolve which seeded landing a feature belongs to (id, then nearby cell). */
export function resolveYpStairLanding(feature) {
  const key = stairFeatureKey(feature);
  return ypLandingById(key)
    || ypLandingById(feature?.stairId)
    || ypLandingNearCell(feature?.x, feature?.y, 1)
    || null;
}

/** Bind floor range / kind from the seeded landing so studio copies cannot turn balcony into cellar. */
export function bindYpStairMeta(feature, landing = resolveYpStairLanding(feature)) {
  if (!feature || !landing) return feature;
  feature.stairId = landing.id;
  feature.minFloor = landing.minFloor;
  feature.maxFloor = landing.maxFloor;
  if (landing.kind) feature.stairKind = landing.kind;
  else delete feature.stairKind;
  feature.hubAction ||= "stairs";
  feature.presentAs = "none";
  return feature;
}

/** Apply stair x/y (and meta) onto a live battle without clobbering other features. */
export function applyYpStairPlacements(battle, stairs) {
  if (!battle || !stairs?.length) return 0;
  battle.features ??= [];
  battle.markers ??= [];
  let changed = 0;
  for (const stair of stairs) {
    if (!Number.isInteger(stair.x) || !Number.isInteger(stair.y)) continue;
    const key = stairFeatureKey(stair);
    let feature = battle.features.find((entry) => stairFeatureKey(entry) === key || entry.id === stair.id);
    if (!feature) {
      feature = structuredClone(stair);
      battle.features.push(feature);
      changed += 1;
    } else if (feature.x !== stair.x || feature.y !== stair.y) {
      feature.x = stair.x;
      feature.y = stair.y;
      changed += 1;
    }
    feature.hubAction ||= "stairs";
    feature.presentAs = "none";
    if (stair.stairId) feature.stairId = stair.stairId;
    // Positions may come from templates; floor range always follows the canonical landing.
    const before = `${feature.minFloor}:${feature.maxFloor}:${feature.stairKind || ""}`;
    bindYpStairMeta(feature);
    if (`${feature.minFloor}:${feature.maxFloor}:${feature.stairKind || ""}` !== before) changed += 1;
    const marker = battle.markers.find((entry) => entry.id === feature.id || entry.featureId === feature.id);
    if (marker) {
      marker.x = feature.x;
      marker.y = feature.y;
      marker.presentAs = "none";
    }
  }
  return changed;
}

/**
 * Newest stair placements across local/remote YP floor templates.
 * Used so editing stairs on 2nd/3rd also moves them on 1st (and in play).
 */
export async function collectYpStairPlacements() {
  const { loadMapTemplate, readLocalTemplateEntry } = await import("./map-templates.mjs");
  const best = new Map();
  for (const mapKey of YP_FLOOR_ORDER) {
    const local = readLocalTemplateEntry("YPHub", mapKey);
    let template = local?.template ?? null;
    let updatedAt = local?.updatedAt ?? 0;
    if (!template) {
      template = await loadMapTemplate("YPHub", mapKey);
      updatedAt = 0;
    }
    for (const feature of template?.features ?? []) {
      if (!isYpSharedStairFeature(feature) || !Number.isInteger(feature.x) || !Number.isInteger(feature.y)) continue;
      const key = stairFeatureKey(feature);
      const prev = best.get(key);
      if (!prev || updatedAt >= prev.updatedAt) {
        best.set(key, { updatedAt, feature: structuredClone(feature) });
      }
    }
  }
  return [...best.values()].map((entry) => entry.feature);
}

export async function mergeYpStairsIntoBattle(battle) {
  return applyYpStairPlacements(battle, await collectYpStairPlacements());
}

export function ypFloorHasStudioWalls(environment) {
  const walls = environment?.wallData;
  return Boolean(walls?.manual || walls?.walls?.length || walls?.doors?.length);
}

export function ypFloorGeometry(map,battle,sceneAlignment) {
  const alignment = savedGridAlignment(map,battle,sceneAlignment);
  return alignment && map.sourceGrid ? {...map,...gridGeometry(map,alignment,battle.gridSquareFt ?? null)} : map;
}

/** Bind the latest published template once per floor version, then preserve its played state. */
export async function ensureYpFloorScenery(state,map) {
  if (!state || !isYpHub(map)) return state;
  // Nor does the vale: it is drawn from its own plan, and its camps are filled as somebody arrives.
  if (isWild(map)) {
    const draft = clientFloorBattle(state,map);
    if (map.key !== state.currentMap?.key && draft._ypFloorKey !== map.key) {
      for (const key of sceneFields) delete draft[key];
      Object.assign(draft,{terrain:{},markers:[],features:[]});
    }
    draft._ypFloorKey = map.key;
    await seedVale(map,draft,{roster:state.battle.actors});
    seedHubPatrons(map,draft);
    Object.assign(state,commitHubFloorState(state,map,draft));
    return state;
  }
  // The Driftwood draws itself: there is no published template to bind.
  if (isDriftwood(map)) {
    const draft = clientFloorBattle(state,map);
    if (map.key !== state.currentMap?.key && draft._ypFloorKey !== map.key) {
      for (const key of sceneFields) delete draft[key];
      Object.assign(draft,{terrain:{},markers:[],features:[]});
    }
    draft.sceneReady = true;
    draft._ypFloorKey = map.key;
    seedYpHubScene(map,draft);
    Object.assign(state,commitHubFloorState(state,map,draft));
    return state;
  }
  const {loadMapTemplateEntry,applyMapTemplate} = await import("./map-templates.mjs");
  const entry = await loadMapTemplateEntry(map.module,map.key,{refresh:true});
  const scene = state.world?.maps?.[map.key];
  const previous = map.key === state.currentMap?.key ? state.battle : scene?.environment;
  const bound = previous?._ypFloorKey === map.key && previous.sceneReady && previous._ypTemplateUpdatedAt != null;
  const freshTemplate = entry && (!bound || previous._ypTemplateUpdatedAt !== entry.updatedAt);
  if (bound && !freshTemplate && previous._ypTavernRevision === TAVERN_REVISION) return state;
  map = {...map, regions:ypMapByKey(map.key)?.regions ?? map.regions};

  const draft = clientFloorBattle(state,map);
  const foreign = Boolean(previous?._ypFloorKey && previous._ypFloorKey !== map.key);
  if (foreign) {
    for (const key of sceneFields) delete draft[key];
    Object.assign(draft,{terrain:{},markers:[],features:[]});
  }
  if (freshTemplate) {
    // A newly published map owns its walls, placements, and grid. Runtime fog memory is
    // kept only when the geometry it was recorded against still matches.
    const before = JSON.stringify(ypFloorGeometry(map,draft).printedGrid);
    for (const key of ["wallData","wallRevision","fogEnabled","fogSettings","fogCleared","alignedGrid",
      "gridManual","artworkFit","gridOverlay","gridSquareFt","ceilingFt","ceilingChosen","regionCeilings","templateArtworkId"]) delete draft[key];
    draft.markers = (draft.markers ?? []).filter(marker=>marker.type!=="spawn");
    const geometry = ypFloorGeometry(map,entry.template.grid ? {
      ...entry.template.grid,alignedGrid:entry.template.grid.alignment,
    } : {});
    await applyMapTemplate(geometry,draft,entry.template);
    if (before !== JSON.stringify(geometry.printedGrid)) {
      delete draft.fogMemory;
      delete draft.fogMemoryByActor;
      delete draft.explored;
    }
    draft._ypTemplateUpdatedAt = entry.updatedAt;
  }
  if (map.key === YP_CELLAR && !draft._ypTavernRevision &&
      !entry?.template.features?.some(feature => isYpSharedStairFeature(feature) && resolveYpStairLanding(feature)?.id === "service")) {
    const oldLanding = draft.features?.find(feature => feature.stairId === "service" && feature.x === 3 && feature.y === 6);
    if (oldLanding) Object.assign(oldLanding,{x:7,y:5});
  }
  draft.fogEnabled ??= true;
  draft.sceneReady = true;
  draft._ypFloorKey = map.key;
  draft._ypTemplateUpdatedAt ??= 0;
  seedYpHubScene(map,draft);
  const next = commitHubFloorState(state,map,draft,savedGridAlignment(map,draft));
  Object.assign(state,next);
  return state;
}

/** Prefetch studio scenery for every stacked YP floor into world.maps (parallel). */
export async function ensureAllYpFloorScenery(state) {
  if (!state) return state;
  await Promise.all(YP_FLOOR_ORDER.map(async (key) => {
    const floor = ypMapByKey(key);
    if (floor) await ensureYpFloorScenery(state, floor);
  }));
  return state;
}

/** After saving one YP floor, copy shared stair cells onto the other stacked floor templates. */
export async function syncYpStairsToSiblingTemplates(sourceMapKey, battle) {
  const stairs = (battle?.features ?? []).filter(isYpSharedStairFeature);
  if (!stairs.length) return 0;
  const { loadMapTemplate, saveMapTemplate, emptyTemplate } = await import("./map-templates.mjs");
  let synced = 0;
  for (const mapKey of YP_FLOOR_ORDER) {
    if (mapKey === sourceMapKey) continue;
    const template = (await loadMapTemplate("YPHub", mapKey)) ?? emptyTemplate();
    const features = Array.isArray(template.features)
      ? template.features.map((entry) => structuredClone(entry))
      : [];
    let changed = false;
    for (const stair of stairs) {
      if (!Number.isInteger(stair.x) || !Number.isInteger(stair.y)) continue;
      const floor = ypFloorIndex(mapKey), range = stairLandingMeta(stair);
      if (floor < range.minFloor || floor > range.maxFloor) continue;
      const key = stairFeatureKey(stair);
      const idx = features.findIndex((entry) => stairFeatureKey(entry) === key || entry.id === stair.id);
      if (idx >= 0) {
        const cur = features[idx];
        if (cur.x !== stair.x || cur.y !== stair.y || cur.hubAction !== "stairs") {
          features[idx] = {
            ...cur,
            x: stair.x,
            y: stair.y,
            hubAction: "stairs",
            presentAs: "none",
            stairId: stair.stairId || key,
            ...(stair.minFloor != null ? { minFloor: stair.minFloor } : {}),
            ...(stair.maxFloor != null ? { maxFloor: stair.maxFloor } : {}),
            ...(stair.stairKind ? { stairKind: stair.stairKind } : {}),
          };
          changed = true;
        }
      } else {
        features.push(structuredClone({
          ...stair,
          hubAction: "stairs",
          presentAs: "none",
          stairId: stair.stairId || key,
        }));
        changed = true;
      }
    }
    if (!changed) continue;
    // Always persist siblings locally; remote publish is best-effort (beta admin).
    await saveMapTemplate("YPHub", mapKey, { ...template, features }, { skipRemote: true });
    try {
      await saveMapTemplate("YPHub", mapKey, { ...template, features });
    } catch { /* local sibling sync still applies in this browser */ }
    synced += 1;
  }
  return synced;
}

const ypInteriorByKey = new Map();

function ypFirstInteriorCells(map) {
  const key = map?.key || YP_FIRST;
  let cached = ypInteriorByKey.get(key);
  if (cached) return cached;
  const cells = new Set();
  for (const region of map?.regions ?? []) {
    if (!YP_FIRST_INTERIOR_REGION_IDS.has(region.id)) continue;
    for (const cell of regionCells(map, region)) cells.add(cell.x + ":" + cell.y);
  }
  ypInteriorByKey.set(key, cells);
  return cells;
}

export function isYpHub(map) {
  return map?.module === "YPHub";
}

export function ypDefaultMap() {
  return structuredClone(ypHubMaps.find((entry) => entry.key === YP_FIRST) ?? ypHubMaps[0]);
}

export const TAVERN_ENTRANCES = [
  {id:"driftwood",name:"Driftwood Tavern",landing:{x:8,y:12}},
  {id:"yawning-portal",name:"Yawning Portal",landing:{x:8,y:19}},
];

export function tavernEntrance(id) {
  const entrance=TAVERN_ENTRANCES.find(entry=>entry.id===id);
  if (!entrance) return null;
  const map=id==="driftwood" ? structuredClone(driftwoodMap) : ypDefaultMap();
  return {...entrance,map};
}

/** Enter a tavern in the saved hub with a character controlled by this player. */
export function enterSavedTavern(state, entrance, controller, preferredId) {
  const {battle,currentMap}=state;
  const owned=battle.actors.filter(actor=>isPlayerCharacter(actor) && actorIsUp(actor) && occupies(actor) &&
    battle.controllers?.[actor.id]===controller);
  const actor=owned.find(entry=>entry.id===preferredId) ?? owned[0];
  if (!actor) throw new Error("Claim a character in this tavern before choosing an entrance.");
  if ((actor.sceneKey??currentMap.key)===entrance.map.key) return {state,actorId:actor.id};
  return {state:travelActorFloor(state,actor,entrance.map,entrance.landing),actorId:actor.id};
}

export function ypMapByKey(key) {
  const found = ypHubMaps.find((entry) => entry.key === key);
  return found ? structuredClone(found) : null;
}

export function ypFloorKey(actor, fallback = YP_FIRST) {
  return actor?.sceneKey || fallback;
}

export function ypRoofAsset(map) {
  if (!map) return YP_ROOF;
  return map.buildingRoofKey || (map.key === YP_FIRST ? YP_ROOF : null);
}

/** True when standing on 1st-floor street/yard cells outside the tavern interior. */
export function isYpOutdoorCell(map, x, y) {
  if (!map || map.key !== YP_FIRST) return false;
  if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
  if (x < 0 || y < 0 || x >= map.cols || y >= map.rows) return false;
  return !ypFirstInteriorCells(map).has(x + ":" + y);
}

export function actorOnYpFloor(actor, mapKey, fallback = mapKey) {
  return (actor?.sceneKey ?? fallback) === mapKey;
}

/**
 * Per-client hub view mode for the controlled actor.
 * Outdoor: roofCutaway = interior underlay + roof punched by current vision (windows/open doors).
 * @returns {{mode:'interior'|'roofCutaway', baseMapKey:string, roofAsset?:string}}
 */
export function ypViewerViewMode(battle, map, actor) {
  const floorKey = ypFloorKey(actor, map?.key);
  const first = map?.key === YP_FIRST ? map : ypMapByKey(YP_FIRST);
  const roof = ypRoofAsset(first);
  if (floorKey !== YP_FIRST || !isYpOutdoorCell(first, actor?.x, actor?.y)) {
    return { mode: "interior", baseMapKey: floorKey };
  }
  // Roof holes follow current fog vision (windows/open doors already pass LOS).
  return { mode: "roofCutaway", baseMapKey: YP_FIRST, roofAsset: roof };
}

export function hubPartyQuest(battle, partyId = DEFAULT_PARTY_ID) {
  battle.story ??= { visited: [], rescued: false };
  const initial = () => ({
    metDurnan: false,
    readBoard: false,
    inspectedWell: false,
    quest: "none", // none | offered | accepted | active | resolved
    homecoming: false,
    ready: false,
  });
  const ensure = (bag) => Object.assign(initial(), bag);
  if (partyId === DEFAULT_PARTY_ID) {
    battle.story.hub = ensure(battle.story.hub ?? {});
    return battle.story.hub;
  }
  const parties = battle.story.hubParties ??= {};
  parties[partyId] = ensure(parties[partyId] ?? {});
  return parties[partyId];
}

/** The next person or notice the tavern is waiting on this party to approach. Reads only. */
export function hubPrompts(battle, map, partyId) {
  // Nothing in the vale is waiting on anybody.
  if (!isYpHub(map) || isWild(map)) return [];
  if (isDriftwood(map)) {
    const roseanne = battle.actors.find(entry => entry.hubId === "roseanne" && occupies(entry) && (entry.sceneKey ?? map.key) === map.key);
    const state = delveState(battle, partyId);
    const open = battle.story?.hubExpeditions?.[hubExpeditionKey("Delve",partyId)];
    return [
      {action:"delve-board",name:"the delve board",square:{...DELVE_BOARD},
        label:open?"Resume your delve":state.lastResult?"Review your last delve":"Plan a delve"},
      ...(roseanne && !battle.story?.tavern?.[partyId]?.metRoseanne ?
        [{action:"talk-patron:roseanne",name:roseanne.name,actor:roseanne,label:"Say hello to Mme Roseanne"}] : []),
    ];
  }
  const quest = (partyId === DEFAULT_PARTY_ID ? battle.story?.hub : battle.story?.hubParties?.[partyId]) ?? {};
  const durnan = battle.actors.find(entry => entry.hubId === "durnan" && occupies(entry) && (entry.sceneKey ?? map.key) === map.key);
  const talk = (action, label) => durnan ? [{action, name: "Durnan", actor: durnan, label}] : [];
  if (!quest.metDurnan) return talk("talk-durnan", "Talk to Durnan");
  if (quest.quest === "resolved" && !quest.homecoming) return talk("homecoming", "Tell Durnan what happened");
  if (quest.quest === "offered" && map.key === YP_FIRST) {
    const cell = hubFeatureCell(battle, "read-board") ?? {x: 4, y: 21};
    return [{action: "read-board", name: "the quest board", square: {x: cell.x, y: cell.y}, label: "Read the quest board"}];
  }
  return [];
}

function hubQuest(battle, map, actor) {
  return hubPartyQuest(battle, isYpHub(map) ? actorPartyId(actor) ?? DEFAULT_PARTY_ID : DEFAULT_PARTY_ID);
}

export function expeditionParties(battle) {
  return [...new Set(battle.actors.filter(isPlayerCharacter).map(actorPartyId))].sort();
}

export function planHubDeparture(battle, actor, mode, parties = expeditionParties(battle), adventure = "LMoP") {
  const partyId = actorPartyId(actor);
  const plans = battle.story.hubExpeditions ??= {};
  const key = id => hubExpeditionKey(adventure,id);
  if (plans[key(partyId)]?.id) return plans[key(partyId)];
  const partyIds = mode === "together"
    ? parties.filter(id => !plans[key(id)]?.id)
    : [partyId];
  if (mode === "together" && partyIds.length < 2) throw new Error("Another available party is needed to depart together.");
  plans[key(partyId)] = {mode};
  if (mode === "together" && !partyIds.every(id => plans[key(id)]?.mode === "together")) return null;
  const plan = {mode, id: crypto.randomUUID(), partyIds};
  for (const id of partyIds) {
    plans[key(id)] = plan;
    if (adventure === "LMoP") Object.assign(hubPartyQuest(battle, id), {quest: "active", ready: true});
  }
  return plan;
}

export function expeditionStateForParties(state, plan, adventure = "LMoP") {
  const next = structuredClone(state);
  const actors = next.battle.actors.filter(actor => !actor.dead && plan.partyIds.includes(actorPartyId(actor)) &&
    (adventure!=="Delve" || !plan.staying?.includes(actor.id)));
  if (adventure === "Delve" && plan.roster) {
    const roster=delveRoster(next.battle,plan.partyIds[0],state.currentMap?.key,plan.staying);
    if (!sameDelveRoster(plan.roster,roster) || roster.some(entry=>entry.scene!==gatherScene(plan.site,DRIFTWOOD))) {
      throw new Error("The party changed. Reset the ready check at the delve board.");
    }
  }
  const ids = new Set(actors.map(actor => actor.id));
  if (adventure === "WDMM" && plan.fare) {
    const payer = actors.find(actor=>actor.id===plan.fare.actorId);
    if (!isPlayerCharacter(payer) || plan.fare.copper!==descentFare(actors,payer)) {
      throw new Error("The party changed before Durnan could collect the fare.");
    }
    payTavern(payer,plan.fare.copper,"The party’s payer needs enough coin for the winch.");
  }
  next.battle.actors = actors;
  for (const actor of actors) freshRoomVitals(actor,{preserveHealth:true,preserveResources:true});
  const shortUsed=adventure==='Delve' && (next.battle.rest?.shortUsedByParty?.[plan.partyIds[0]] ?? next.battle.rest?.shortUsed ?? 0);
  next.battle.rest=shortUsed ? {shortUsedByParty:{[plan.partyIds[0]]:shortUsed}} : undefined;
  for (const field of ["controllers", "sheets"]) {
    next.battle[field] = Object.fromEntries(Object.entries(next.battle[field] ?? {}).filter(([id]) => ids.has(id)));
  }
  next.battle.parties = (next.battle.parties ?? []).filter(party => plan.partyIds.includes(party.id));
  if (plan.mode === "together") {
    for (const actor of actors) actor.partyId = DEFAULT_PARTY_ID;
    next.battle.parties = [{id: DEFAULT_PARTY_ID, name: "Joint expedition"}];
  }
  next.battle.story = {visited: [], rescued: false, discoveries: [],
    ...(adventure === "LMoP" ? {hub:{...hubPartyQuest(next.battle,plan.partyIds[0]),quest:"active",ready:true}} : {}),
  };
  next.battle.log = [];
  next.battle.actionEvents = [];
  next.battle.fogMemoryByActor = {};
  return next;
}

function seedYpStairFeatures(map,battle) {
  battle.features ??= [];
  battle.markers ??= [];
  const index = ypFloorIndex(map.key);
  const belongs = stair => index >= stair.minFloor && index <= stair.maxFloor;
  const active = YP_STAIR_LANDINGS.filter(belongs);
  const legacy = /^YPHub\|yp-first\|stairs-up\|/;
  const removed = new Set();
  const canonical = new Set(battle.features.filter(entry=>!legacy.test(entry.id || "")).map(entry=>entry.id));
  battle.features = battle.features.filter(entry => {
    if (!isYpSharedStairFeature(entry)) return true;
    const landing = resolveYpStairLanding(entry);
    if (!belongs(stairLandingMeta(entry))) { removed.add(entry.id); return false; }
    if (!legacy.test(entry.id || "")) return true;
    const id = landing && `YPHub|stairs|${landing.id}`;
    removed.add(entry.id);
    if (!id || canonical.has(id)) return false;
    canonical.add(id);
    entry.id = id;
    bindYpStairMeta(entry,landing);
    entry.hubAction = "stairs";
    return true;
  });
  battle.markers = battle.markers.filter(marker=>!removed.has(marker.featureId??marker.id));
  for (const stair of active) {
    const balcony = stair.kind === "balcony";
    const cellar = stair.kind === "cellar";
    ensureHubFeature(battle, {
      id: `YPHub|stairs|${stair.id}`,
      regionId: `stairs-${stair.id}`,
      kind: "mechanism",
      name: balcony ? "Balcony stairs" : cellar ? "Cellar stairs" : stair.id === "west-mid" ? "West stairs" : "Stairs",
      state: "hinted",
      presentAs: "none",
      surfaceText: balcony
        ? "Wooden stairs climb the north wall to a balcony."
        : cellar
          ? "Stone steps in the kitchen alcove drop into the cellar."
          : stair.id === "west-mid"
            ? "West stairwell climbs between the common room and the guest floors."
            : "Stairs connect the inn’s floors.",
      truthText: balcony
        ? "Street level to the second-floor balcony."
        : cellar
          ? "Common room to the cellar stores only."
          : stair.id === "west-mid"
            ? "1st ↔ 2nd ↔ 3rd on the west stairwell."
            : "Take the stairs to change floors.",
      proximityFt: 10,
      proximityMessage: balcony
        ? "Stairs climb to the balcony above the street."
        : cellar
          ? (map.key === YP_CELLAR ? "The stairs return to the kitchen." : "Stairs lead down to the cellar.")
          : stair.id === "west-mid"
            ? "West stairs lead to another floor of the Yawning Portal."
            : "Stairs lead to another floor of the Yawning Portal.",
      x: cellar && map.key === YP_CELLAR ? 7 : stair.x,
      y: cellar && map.key === YP_CELLAR ? 5 : stair.y,
      hubAction: "stairs",
      stairId: stair.id,
      minFloor: stair.minFloor ?? 0,
      maxFloor: stair.maxFloor ?? 1,
      ...(stair.kind ? { stairKind: stair.kind } : {}),
    });
  }
}

/** Shared ensure used by first-floor props and stair seeding. Keeps player state. */
function ensureHubFeature(battle, target) {
  battle.features ??= [];
  battle.markers ??= [];
  const existing = battle.features.find((entry) => entry.id === target.id);
  const feature = existing ?? { ...target };
  if (existing) {
    // Keep authored placement and writing while repairing the links used by play.
    for (const key of ["presentAs","radiusFt","proximityFt","proximityMessage","surfaceText","truthText","name"]) {
      if (existing[key] == null && target[key] != null) existing[key] = target[key];
    }
    for (const key of ["hubAction","kind","stairId","minFloor","maxFloor","stairKind"]) {
      if (target[key] != null) existing[key] = target[key];
    }
    if (!Number.isInteger(existing.x) && Number.isInteger(target.x)) {
      existing.x = target.x;
      existing.y = target.y;
    }
  } else {
    battle.features.push(feature);
  }
  const marker = battle.markers.find((entry) => entry.id === feature.id || entry.featureId === feature.id);
  if (feature.presentAs === "none") {
    if (marker) marker.presentAs = "none";
    return feature;
  }
  if (["object", "secret", "mechanism", "lore"].includes(feature.kind) && feature.presentAs !== "none") {
    if (marker) {
      marker.presentAs = feature.presentAs;
      marker.x = feature.x;
      marker.y = feature.y;
      marker.name = feature.name;
      marker.detail = feature.surfaceText;
    } else {
      battle.markers.push({
        id: feature.id,
        type: feature.kind === "lore" ? "object" : feature.kind,
        name: feature.name,
        x: feature.x,
        y: feature.y,
        origin: feature.regionId,
        detail: feature.surfaceText,
        presentAs: feature.presentAs,
      });
    }
  }
  return feature;
}

function seedDriftwood(map, battle) {
  // A room saved before the tavern was refurnished still holds the old plan's cover and slow ground.
  if (battle.driftwoodRevision !== map.pixel.revision) {
    battle.wallData = structuredClone(map.wallData);
    battle.wallRevision = (battle.wallRevision ?? 0) + 1;
    battle.terrain = floorTerrain(map.pixel);
    battle.driftwoodRevision = map.pixel.revision;
    const open = ({x,y}) => ".c".includes(map.pixel.grid[y]?.[x] ?? "#");
    // The dealer keeps to the back of his table.
    const dealer = battle.actors.find(actor => actor.hubId === "rook" && (actor.sceneKey ?? map.key) === map.key);
    if (dealer && (dealer.x !== 12 || dealer.y !== 13)) Object.assign(dealer,{x:12,y:13});
    // Anyone caught standing inside new furniture is moved to the nearest open floor.
    for (const actor of battle.actors) {
      if ((actor.sceneKey ?? map.key) !== map.key || !Number.isInteger(actor.x) || !Number.isInteger(actor.y) || open(actor)) continue;
      const spot = cellsNearSpawn({x:actor.x,y:actor.y},map,open);
      if (spot) Object.assign(actor,{x:spot.x,y:spot.y});
    }
  }
  battle.wallData ??= structuredClone(map.wallData);
  battle.terrain ??= floorTerrain(map.pixel);
  battle.features ??= [];
  battle.markers ??= [];
  battle.fogEnabled ??= true;
  // Whoever is where a newcomer's chest now stands steps off it.
  const chests = settleFootlockers(battle, map);
  for (const actor of battle.actors) {
    if ((actor.sceneKey ?? map.key) !== map.key || !chests.has(actor.x + ":" + actor.y)) continue;
    const spot = cellsNearSpawn({x:actor.x,y:actor.y}, map, ({x,y}) => ".c".includes(map.pixel.grid[y]?.[x] ?? "#") &&
      !chests.has(x + ":" + y) && !battle.actors.some(other => other !== actor && other.x === x && other.y === y));
    if (spot) Object.assign(actor, {x:spot.x, y:spot.y});
  }
  ensureHubFeature(battle, {
    id: "YPHub|driftwood|board|delve", regionId: "room-0", kind: "object", name: "Delve board", state: "hinted",
    // The board is part of the room's own furniture.
    presentAs: "none", surfaceText: "Maps and notes are pinned over one another.", proximityFt: 10,
    proximityMessage: "The delve board. A map of the Count’s Keep is pinned in the middle of it.",
    ...DELVE_BOARD, hubAction: "delve-board",
  });
  ensureHubFeature(battle, {
    id: "YPHub|driftwood|book|ledger", regionId: "room-0", kind: "object", name: "The Ledger", state: "hinted",
    presentAs: "none", surfaceText: "A thick book lies open on the bar, a quill across the page.", proximityFt: 10,
    proximityMessage: "The Driftwood’s ledger lies open on the bar.",
    ...BAR_LEDGER, hubAction: "bar-ledger",
  });
  seedHubPatrons(map, battle);
}

export function seedYpHubScene(map, battle) {
  if (!isYpHub(map)) return;
  if (isWild(map)) {
    seedValeGround(map, battle);
    seedHubPatrons(map, battle);
    return;
  }
  if (isDriftwood(map)) {
    hubQuest(battle);
    seedDriftwood(map, battle);
    return;
  }
  seedYpStairFeatures(map,battle);
  battle._ypTavernRevision = TAVERN_REVISION;
  if (map.key === YP_CELLAR) {
    ensureHubFeature(battle,{
      id:"YPHub|yp-cellar|stores|cellar-cask", hubAction:"cellar-cask",
      kind:"object", name:"Double-chalked cask", state:"hinted", presentAs:"none",
      x:5,y:13,surfaceText:"Two chalk stripes mark a cask with a damp stave.",
    });
  }
  if (map.key !== YP_FIRST) {
    const fromCommonRoom = battle.features.filter(feature=>["read-board","inspect-well"].includes(feature.hubAction));
    const ids = new Set(fromCommonRoom.map(feature=>feature.id));
    battle.features = battle.features.filter(feature=>!ids.has(feature.id));
    battle.markers = battle.markers.filter(marker=>!ids.has(marker.featureId??marker.id));
    battle.actors = battle.actors.filter(actor=>actor.hubId!=="durnan" || (actor.sceneKey && actor.sceneKey!==map.key));
    seedHubPatrons(map,battle);
    return;
  }

  // Initialize hub quest bag before ambience touches battle.story.hub.
  hubQuest(battle);
  battle.fogEnabled ??= true;
  battle.features ??= [];
  battle.markers ??= [];

  let durnan = battle.actors.find((actor) => actor.hubId === "durnan");
  if (!durnan) {
    // Adopt a template-placed Durnan that lost hubId on an older Map Studio save.
    durnan = battle.actors.find((actor) =>
      actor.side !== "party" && !actor.hubId && String(actor.name || "").replace(/\s\d+$/, "") === "Durnan");
  }
  if (!durnan) {
    durnan = makeActor({
      name: "Durnan",
      side: "neutral",
      creatureType: "humanoid",
      hp: 45,
      maxHp: 45,
      ac: 16,
      initiative: 1,
      dex: 12,
      x: 11,
      y: 14,
      hubId: "durnan",
      // Waterdeep: Dragon Heist bestiary token (5etools WDH).
      statName: "Durnan",
      source: "WDH",
      tokenArt: DURNAN_TOKEN,
      attacks: [{ name: "Greataxe", bonus: 6, damage: "1d12+4", type: "slashing", reach: 5 }],
    });
    durnan.sceneKey = map.key;
    battle.actors.push(durnan);
  } else {
    durnan.hubId = "durnan";
    durnan.statName ??= "Durnan";
    durnan.source ??= "WDH";
    durnan.tokenArt ??= DURNAN_TOKEN;
  }
  battle.actors = battle.actors.filter((actor) => {
    if (actor === durnan) return true;
    if (actor.hubId === "durnan") return false;
    if (actor.side !== "party" && String(actor.name || "").replace(/\s\d+$/, "") === "Durnan" && !actor.hubId) return false;
    return true;
  });

  ensureHubFeature(battle, {
    id: "YPHub|yp-first|board|quest-board",
    regionId: "board",
    kind: "object",
    name: "Quest board",
    state: "hinted",
    // Map art already paints the board — no overlay prop icon.
    presentAs: "none",
    surfaceText: "Notices flutter on a battered board by the door.",
    truthText: "One notice asks for help on the Triboar Trail. An older handbill directs Undermountain delvers to Durnan.",
    proximityFt: 10,
    proximityMessage: "A battered quest board hangs by the door. Notices flutter in the tavern draft.",
    x: 4,
    y: 21,
    hubAction: "read-board",
  });
  ensureHubFeature(battle, {
    id: "YPHub|yp-first|well|yawning-well",
    regionId: "well",
    kind: "lore",
    name: "The well",
    state: "hinted",
    presentAs: "none",
    surfaceText: "A black shaft drops into Undermountain.",
    truthText: "Durnan operates the winch. The shaft leads to the Dungeon Level, 140 feet below.",
    radiusFt: 25,
    proximityMessage: "The Yawning Portal’s well yawns open — a black shaft into Undermountain. Rope ladders and stories of fools who climbed down.",
    x: 22,
    y: 13,
    hubAction: "inspect-well",
  });

  seedHubPatrons(map, battle);
}

function nearCell(actor, x, y, reach = 10) {
  if (!occupies(actor)) return false;
  const dx = Math.abs((actor.x ?? 0) - x);
  const dy = Math.abs((actor.y ?? 0) - y);
  return Math.max(dx, dy) * 5 <= reach;
}

/** Prefer map-studio / seeded feature coords over hardcoded hub defaults. */
function hubFeatureCell(battle, hubAction) {
  return (battle.features ?? []).find((entry) =>
    entry.hubAction === hubAction && Number.isInteger(entry.x) && Number.isInteger(entry.y)) ?? null;
}

function hubFeatureCells(battle, hubAction) {
  const actions = Array.isArray(hubAction) ? hubAction : [hubAction];
  return (battle.features ?? []).filter((entry) =>
    actions.includes(entry.hubAction) && Number.isInteger(entry.x) && Number.isInteger(entry.y));
}

function stairLandingMeta(feature) {
  const seeded = resolveYpStairLanding(feature);
  // Unmatched studio stairs default to the guest stack (1↔3), never cellar (0↔1).
  return {
    id: feature.stairId || seeded?.id || feature.id,
    x: feature.x,
    y: feature.y,
    minFloor: seeded?.minFloor ?? (Number.isInteger(feature.minFloor) ? feature.minFloor : 1),
    maxFloor: seeded?.maxFloor ?? (Number.isInteger(feature.maxFloor) ? feature.maxFloor : 3),
    kind: seeded?.kind || feature.stairKind || null,
  };
}

function stairDistanceFt(actor, stair) {
  return Math.max(Math.abs((actor.x ?? 0) - stair.x), Math.abs((actor.y ?? 0) - stair.y)) * 5;
}

/** Seeded + authored stair landings near the actor (closest first). */
export function ypStairsNear(actor, battle = null, reach = 10) {
  const cells = hubFeatureCells(battle, ["stairs", "stairs-up", "stairs-down"]);
  const landings = (cells.length ? cells.map(stairLandingMeta) : YP_STAIR_LANDINGS)
    .filter((stair) => nearCell(actor, stair.x, stair.y, reach))
    .sort((a, b) => stairDistanceFt(actor, a) - stairDistanceFt(actor, b));
  return landings;
}

/** Travel when a walking step crosses the end of the north balcony stairs. */
export function ypBalconyStep(map, from, to) {
  if (!isYpHub(map) || from.y !== 4 || to.y !== 4) return null;
  if (map.key === YP_SECOND && from.x === 15 && to.x === 16) {
    return { travelActor: ypMapByKey(YP_FIRST), landing: { x: 16, y: 4 }, status: "You descend to the street." };
  }
  if (map.key === YP_FIRST && from.x === 14 && to.x === 13) {
    return { travelActor: ypMapByKey(YP_SECOND), landing: { x: 13, y: 4 }, status: "You climb the balcony stairs." };
  }
  return null;
}

function ypStairDestination(floorKey, direction) {
  const index = ypFloorIndex(floorKey);
  if (index < 0) return null;
  const destination = YP_FLOOR_ORDER[index + (direction === "up" ? 1 : -1)];
  return destination === YP_ROOF ? null : destination;
}

/** Landings that actually allow travel in `direction` from this floor. */
export function ypStairsForClimb(actor, battle, floorKey, direction, map = null) {
  const idx = ypFloorIndex(floorKey);
  if (!ypStairDestination(floorKey, direction)) return [];
  const floor = map?.key === floorKey ? map : ypMapByKey(floorKey);
  if (floorKey === YP_FIRST && isYpOutdoorCell(floor, actor?.x, actor?.y)) return [];
  const stairs = ypStairsNear(actor, battle).filter((stair) => {
    if (stair.kind === "balcony") return false;
    if (direction === "up") return idx >= stair.minFloor && idx < stair.maxFloor;
    return idx > stair.minFloor && idx <= stair.maxFloor;
  });
  return floor ? stairs.filter(stair=>lineClear(battle,actor,stair,floor,{vision:true})) : stairs;
}

/** True when standing near any usable stair landing. */
export function nearYpStairs(actor, battle = null, reach = 10) {
  return ypStairsNear(actor, battle, reach).length > 0;
}

function canClimbYpStairs(actor, battle, floorKey, direction, map = null) {
  return ypStairsForClimb(actor, battle, floorKey, direction, map).length > 0;
}

function ypStairsLabel(actor, battle, floorKey, direction, map = null) {
  const stair = ypStairsForClimb(actor, battle, floorKey, direction, map)[0];
  if (!stair) return direction === "up" ? "Climb the stairs" : "Descend the stairs";
  const nextKey = ypStairDestination(floorKey, direction);
  if (nextKey === YP_CELLAR) return "Descend to the cellar";
  if (floorKey === YP_CELLAR) return "Climb to the common room";
  if (direction === "up") {
    if (nextKey === YP_SECOND) return "Climb to the second floor";
    if (nextKey === YP_THIRD) return "Climb to the third floor";
    if (nextKey === YP_FIRST) return "Climb to the common room";
    return "Climb the stairs";
  }
  if (nextKey === YP_FIRST) return "Return to the common room";
  if (nextKey === YP_SECOND) return "Return to the second floor";
  if (nextKey === YP_THIRD) return "Return to the third floor";
  return "Descend the stairs";
}

// Interior of the original well artwork. The platform approaches it from the west.
function inWellShaft({x,y}) {
  return ((x - 22) / 3.5) ** 2 + ((y - 12.5) / 3) ** 2 < 1 && x >= 21;
}

function nearHubFeature(battle, actor, hubAction, fallbackX, fallbackY, reach = 10) {
  const feature = hubFeatureCell(battle, hubAction);
  const x = feature ? feature.x : fallbackX;
  const y = feature ? feature.y : fallbackY;
  const ft = feature && Number.isFinite(feature.proximityFt) && feature.proximityFt > 0
    ? feature.proximityFt
    : reach;
  return nearCell(actor, x, y, ft);
}

function nearActor(actor, other, reach = 10, battle = null, map = null) {
  if (!(other && occupies(other) && occupies(actor) && distanceFt(actor, other) <= reach)) return false;
  // Hub NPCs behind the bar / walls must not be talkable through solid walls.
  if (battle && map) return lineClear(battle, actor, other, map, { vision: true });
  return true;
}

function departLabel(quest) {
  if (quest.quest === "resolved") return "Depart for the Triboar Trail again";
  if (quest.quest === "active") return "Return to the Triboar Trail";
  return "Depart for the Triboar Trail";
}

export function hubDepartureActions(battle,map,actor,{hubSessionId,partyPanel=false,parties=expeditionParties(battle)}={}) {
  if (!isYpHub(map) || !actorIsUp(actor) || !isPlayerCharacter(actor) || battle.round) return [];
  const partyId = actorPartyId(actor);
  const quest = (partyId===DEFAULT_PARTY_ID ? battle.story?.hub : battle.story?.hubParties?.[partyId]) ?? {quest:"none"};
  if (!partyPanel && ((actor.sceneKey ?? map.key)!==YP_FIRST || !["accepted","active","resolved"].includes(quest.quest))) return [];
  const plan = battle.story?.hubExpeditions?.[partyId];
  const available = parties.filter(id => !battle.story?.hubExpeditions?.[id]?.id);
  const multiplayer = Boolean(hubSessionId && parties.length > 1);
  const actions = [{id:"ready-depart",label:plan?.id ? "Open your expedition" :
    multiplayer ? "Depart separately (recommended)" : departLabel(quest)}];
  if (multiplayer && !plan?.id && available.length > 1) {
    actions.push({id:"depart-together",label:plan?.mode==="together" ?
      "Together requested · check readiness" : "Depart together"});
  }
  if (partyPanel && undermountainPlan(battle,actor)) {
    actions.push({id:"descend-undermountain",label:"Open Undermountain"});
  }
  return actions;
}

function undermountainPlan(battle,actor) {
  const plan = battle.story?.hubExpeditions?.[hubExpeditionKey("WDMM",actorPartyId(actor))];
  return plan?.id ? plan : null;
}

function descentFare(actors,actor) {
  return WELL_FARE * actors.filter(member => isPlayerCharacter(member) && !member.dead &&
    actorPartyId(member) === actorPartyId(actor)).length;
}

export function collectWellAscent(battle,actor,receipt) {
  if (receipt && actor.undermountainAscentReceipt===receipt) return;
  const canPay = tavernWallet(actor)>=WELL_FARE;
  if (canPay) payTavern(actor,WELL_FARE);
  else actor.winchDebtGp = (actor.winchDebtGp ?? 0) + 1;
  if (receipt) {
    actor.undermountainAscentReceipt = receipt;
    actor.tavernUpdate = receipt;
  }
  log(battle,canPay ? actor.name + " pays Durnan for a lift back to the taproom."
    : "Durnan hauls " + actor.name + " up and adds 1 gp to their tab.");
}

/**
 * Hub / expedition contextual actions for the selected party member.
 * @returns {{id:string,label:string}[]}
 */
/** The things in a tavern that a click can mean: where each stands and what can be done there. */
export function hubPlaces(battle, map) {
  if (!isYpHub(map) || isWild(map)) return [];
  const at = (action, fallback) => hubFeatureCell(battle, action) ?? fallback;
  const places = HUB_TABLES.filter(table => table.floor === map.key)
    .map(table => ({name: "the table", square: {x: table.x, y: table.y}, actions: ["sit:" + table.id]}));
  const add = (name, square, ...actions) => { if (square) places.push({name, square, actions}); };
  if (isDriftwood(map)) {
    add("the delve board", at("delve-board", DELVE_BOARD), "delve-board");
    add("the Ledger", at("bar-ledger", BAR_LEDGER), "bar-ledger");
  }
  if (map.key === YP_FIRST) {
    add("the quest board", at("read-board", {x: 4, y: 21}), "read-board");
    add("the well", at("inspect-well", {x: 22, y: 13}), "inspect-well");
  }
  add("the cask", hubFeatureCell(battle, "cellar-cask"), "cellar-cask");
  for (const stair of hubFeatureCells(battle, ["stairs", "stairs-up", "stairs-down"])) add("the stairs", stair, "stairs-up", "stairs-down");
  return places;
}

export function hubActions(battle, map, actor, { hubSessionId, parties, roster = battle.actors, online } = {}) {
  if (!actorIsUp(actor) || actor.side !== "party" || battle.round) return [];
  const actions = [];
  const quest = hubQuest(battle, map, actor);

  if (isYpHub(map)) {
    const actorFloor = actor.sceneKey ?? map.key;
    const onActorFloor = (entry) => (entry.sceneKey ?? map.key) === actorFloor;
    const durnan = battle.actors.find((entry) => entry.hubId === "durnan" && occupies(entry) && onActorFloor(entry));
    if (nearActor(actor, durnan, 10, battle, map)) {
      actions.push({ id: "talk-durnan", label: "Talk to Durnan" });
    }
    if (tavernContact(battle,map,actor,"cellar-cask")) {
      actions.push({id:"cellar-cask",label:"Inspect the leaking cask"});
    }
    for (const patron of battle.actors.filter((entry) => entry.hubPatron && occupies(entry) && onActorFloor(entry))) {
      if (hasTavernConversation(patron.hubId) ? tavernContact(battle,map,actor,patron.hubId) : nearActor(actor, patron, 10, battle, map)) {
        actions.push({ id: "talk-patron:" + patron.hubId, label: "Talk to " + patron.name });
      }
    }
    if (actorFloor === DRIFTWOOD) {
      if (nearHubFeature(battle, actor, "delve-board", DELVE_BOARD.x, DELVE_BOARD.y)) actions.push({id: "delve-board", label: "Look at the delve board"});
      if (nearHubFeature(battle, actor, "bar-ledger", BAR_LEDGER.x, BAR_LEDGER.y)) actions.push({id: "bar-ledger", label: "Sign the Ledger"});
      if (!battle.round && footlockerReach(battle, map, actor)) actions.push({id: "footlocker", label: "Open your chest"});
      if (nearCell(actor, DRIFTWOOD_DOOR.x, DRIFTWOOD_DOOR.y)) actions.push({id: "walk-portal", label: "Walk to the Yawning Portal"});
      if (nearCell(actor, VALE_DOOR.x, VALE_DOOR.y)) actions.push({id: "walk-wilds", label: "Walk out into Bellwater"});
    }
    if (actorFloor === YP_FIRST && (nearCell(actor, PORTAL_DOOR.x, PORTAL_DOOR.y, 15) ||
        nearCell(actor, PORTAL_STREET.x, PORTAL_STREET.y, 15))) {
      actions.push({id: "walk-driftwood", label: "Walk to the Driftwood Tavern"});
    }
    for (const table of HUB_TABLES.filter(table => table.floor === actorFloor)) {
      if (nearHubTable(actor, table) && actor.hubSitting !== table.id) {
        actions.push({ id: "sit:" + table.id, label: table.label });
      }
    }
    if (actorFloor === YP_FIRST && nearHubFeature(battle, actor, "read-board", 4, 21)) {
      actions.push({ id: "read-board", label: "Read the quest board" });
    }
    if (actorFloor === YP_FIRST && nearHubFeature(battle, actor, "inspect-well", 22, 13)) {
      actions.push({ id: "inspect-well", label: "Inspect the well" });
      if (isPlayerCharacter(actor) && occupies(actor) && !inWellShaft(actor)) {
        actions.push({id:"descend-undermountain",label:undermountainPlan(battle,actor)
          ? "Open Undermountain" : "Descend into Undermountain · " + descentFare(roster,actor)/WELL_FARE + " gp"});
      }
    }
    if (actorFloor === YP_FIRST && occupies(actor) && inWellShaft(actor)) {
      actions.push({id:"call-winch",label:"Call for Durnan’s winch"});
    }
    if (actorFloor === YP_FIRST && tavernWellAvailable(battle,map,actor)) actions.push({id:"listen-winch",label:"Listen at the winch"});
    if (canClimbYpStairs(actor, battle, actorFloor, "up", map)) {
      actions.push({ id: "stairs-up", label: ypStairsLabel(actor, battle, actorFloor, "up", map) });
    }
    if (canClimbYpStairs(actor, battle, actorFloor, "down", map)) {
      actions.push({ id: "stairs-down", label: ypStairsLabel(actor, battle, actorFloor, "down", map) });
    }
    actions.push(...hubDepartureActions(battle,map,actor,{hubSessionId,parties}));
    if (quest.quest === "resolved" && !quest.homecoming && nearActor(actor, durnan, 10, battle, map)) {
      actions.push({ id: "homecoming", label: "Tell Durnan what happened" });
    }
  }

  if (map.module === "LMoP" && map.id === "1ab") {
    if (cragmawProgress(battle,"sildar_freed")) {
      actions.push({ id: "return-hub", label: "Return to the Yawning Portal" });
      actions.push({ id: "continue-phandalin", label: "Continue toward Phandalin" });
    } else if (quest.quest === "active" || quest.quest === "accepted") {
      actions.push({ id: "return-hub-early", label: "Withdraw to the Yawning Portal" });
    }
  }

  if (isDelve(map) && isPlayerCharacter(actor) && occupies(actor)) {
    const start = map.pixel.rooms[0];
    const atStart = actor.x >= start.x && actor.x < start.x + start.w && actor.y >= start.z && actor.y < start.z + start.d;
    const {waiting,status} = extractionStatus(battle,map,actor,online);
    // A delve entered out in the country comes back out where it was entered.
    const home=SITES[map.delveSite]?.home??"Driftwood";
    if (delveResult(battle)) actions.push({id:"delve-return",label:"Return to "+(home==="Driftwood"?"Driftwood Tavern":home)});
    else if (atStart || delvePaid(status)) actions.push({id:"delve-return",label:waiting.size>1?"Vote to return to "+home:
      delvePaid(status)?"Extract to "+home:"Withdraw to "+home});
  }

  if (isEntryWell(map) && isPlayerCharacter(actor) && occupies(actor) && distanceFt(actor,wellRope(map))<=10) {
    actions.push({id:"ascend-undermountain",label:actor.undermountainAscent
      ? "Return to the Yawning Portal" : "Return to the Yawning Portal · " +
        (tavernWallet(actor)>=WELL_FARE ? "1 gp" : "1 gp on your tab")});
  }

  // Ambush-site actions are supplied by goblin-ambush.mjs via play.mjs.

  return actions;
}

function addDiscovery(battle, map, key, name, entries) {
  battle.story.discoveries ??= [];
  if (battle.story.discoveries.some((entry) => entry.key === key)) return null;
  const entry = { key, map: map.title, name, entries };
  battle.story.discoveries.push(entry);
  return entry;
}

/** The door on this floor that leads to the other tavern, for a marker on the board. */
export function tavernDoor(map) {
  if (!isYpHub(map)) return null;
  if (isDriftwood(map)) return {action:"walk-portal", name:"the door", square:{...DRIFTWOOD_DOOR}, label:"To the Yawning Portal", door:true};
  if (isWild(map)) return map.key===VALE ? {action:"walk-home", name:"the tavern door", square:{...CITY_DOOR}, label:"Into the Driftwood Tavern", door:true}
    : roadDoors(map)[0]??null;
  if (map.key === YP_FIRST) return {action:"walk-driftwood", name:"the front door", square:{...PORTAL_DOOR}, label:"To the Driftwood Tavern", door:true};
  return null;
}

/** The roads out of this area of the country, marked and used as doors are. */
const roadDoors = map => (areaOf(map)?.exits ?? []).map(exit => ({action:exit.action, name:exit.name, square:{...exit.square}, label:exit.label, door:true}));
/** Where a finished delve lets the party out: where it was entered. */
export const delveHome = map => areaOf(SITES[map.delveSite]?.area)?.map ?? driftwoodMap;

/** Every door on this floor: the Driftwood has one to the city and one down to the vale. */
export function tavernDoors(map) {
  const first = tavernDoor(map);
  if (!first) return [];
  if (isWild(map)) return map.key===VALE ? [first, ...roadDoors(map)] : roadDoors(map);
  return isDriftwood(map)
    ? [first, {action:"walk-wilds", name:"the back door", square:{...VALE_DOOR}, label:"Out into Bellwater", door:true}] : [first];
}

/**
 * Run a hub action. May return { travel: map } or { travelExpedition: map } for the play layer to apply.
 */
export function runHubAction(actionId, battle, map, actor, {hubSessionId,partyPanel=false,parties,roster=battle.actors,online} = {}) {
  const actions = partyPanel ? hubDepartureActions(battle,map,actor,{hubSessionId,partyPanel,parties}) :
    hubActions(battle,map,actor,{hubSessionId,parties,roster,online});
  const crossing = !partyPanel && tavernDoors(map).some(door => door.action === actionId) && occupies(actor) && actorIsUp(actor) && !battle.round;
  const withdrawing = !partyPanel && actionId === "delve-withdraw" && isDelve(map) && isPlayerCharacter(actor) && actorIsUp(actor);
  if (!crossing && !withdrawing && !actions.some(entry=>entry.id===actionId)) {
    throw new Error(partyPanel ? "Choose a living character in your party before departing." : "Move closer to use that.");
  }
  if (actionId === "descend-undermountain") {
    let plan = hubSessionId && undermountainPlan(battle,actor);
    if (!plan) {
      const fare = descentFare(roster,actor);
      const paymentMessage = "Durnan asks for " + fare/WELL_FARE + " gp to lower your party.";
      if (tavernWallet(actor)<fare) throw new Error(paymentMessage);
      if (hubSessionId) {
        battle.story ??= {};
        plan = planHubDeparture(battle,actor,"separate",parties,"WDMM");
        plan.fare = {actorId:actor.id,copper:fare};
      } else payTavern(actor,fare,paymentMessage);
      log(battle,"Durnan works the winch, lowering the party into the well one at a time.");
    }
    return {travelExpedition:structuredClone(undermountainMap),plan};
  }

  if (actionId === "ascend-undermountain") {
    if (hubSessionId) actor.undermountainAscent ??= crypto.randomUUID();
    else collectWellAscent(battle,actor);
    return {travelExpedition:ypDefaultMap(),status:"You return to the Yawning Portal."};
  }

  if (actionId === "delve-return" || withdrawing) {
    if (voteToExtract(battle,map,actor,online)) return {travelExpedition:structuredClone(delveHome(map)),
      status:delveReceipt(delveResult(battle)).title};
    const {waiting}=extractionStatus(battle,map,actor,online);
    return {status:"Waiting for "+[...waiting.values()].join(", ")+" to confirm the return to "+(SITES[map.delveSite]?.home??"Driftwood")+"."};
  }
  if (actionId === "walk-portal") {
    return {travelActor: ypDefaultMap(), landing: {...PORTAL_DOOR}, together: true, status: "You walk across the city to the Yawning Portal."};
  }
  if (actionId === "walk-wilds") {
    return {travelActor: structuredClone(valeMap), landing: {x:ARRIVAL.x,y:ARRIVAL.z}, together: true, status: "You step out into the streets of Bellwater."};
  }
  const road = areaOf(map)?.exits.find(exit => exit.action===actionId);
  if (road) {
    // A region not yet beaten keeps the way on shut, and says why.
    const shut=roadShut(battle,road);
    return shut?{status:shut}:{travelActor: structuredClone(areaOf(road.to).map), landing: {...road.landing}, together: true, status: road.status};
  }
  if (actionId === "walk-home") {
    return {travelActor: structuredClone(driftwoodMap), landing: {...VALE_DOOR}, together: true, status: "You push open the Driftwood’s door."};
  }
  if (actionId === "walk-driftwood") {
    return {travelActor: structuredClone(driftwoodMap), landing: {...DRIFTWOOD_DOOR}, together: true, status: "You walk back to the Driftwood Tavern."};
  }
  // The board opens as a conversation in the play layer.
  if (actionId === "delve-board") return {status: "You look over the delve board."};
  // The calendar belongs to the player's account, so the play layer opens it.
  if (actionId === "bar-ledger") return {status: "You turn to today’s page."};
  if (actionId === "footlocker") return {status: "You open your chest."};

  const quest = hubQuest(battle, map, actor);

  if (actionId.startsWith("talk-patron:")) {
    const hubId = actionId.slice("talk-patron:".length);
    const patron = battle.actors.find((entry) => entry.hubId === hubId && entry.hubPatron);
    return talkToPatron(battle, actor, patron);
  }

  if (actionId.startsWith("sit:")) {
    const tableId = actionId.slice("sit:".length);
    const table = HUB_TABLES.find((entry) => entry.id === tableId);
    return sitAtHubTable(battle, actor, table);
  }

  if (actionId === "talk-durnan") {
    quest.metDurnan = true;
    if (quest.quest === "none") quest.quest = "offered";
    const greeting = quest.homecoming || quest.quest === "resolved"
      ? "Rest up. Waterdeep never runs out of trouble."
      : "Sit if you're staying. If you're here for the well, ask me before you get near the rope.";
    return {
      discovery: addDiscovery(battle, map, "hub:durnan", "Durnan", [greeting]),
      status: greeting,
    };
  }

  if (actionId === "read-board") {
    quest.readBoard = true;
    if (quest.quest === "none" || quest.quest === "offered") quest.quest = "accepted";
    const lines = [
      "Missing Expedition — Triboar Trail. Gundren Rockseeker and Sildar Hallwinter never reached Phandalin. Reward for news or survivors.",
      ...(adventureScene({module:"LMoP",id:"1ab"})?.playable ? ["Playable DM-less through Cragmaw Hideout."] : []),
      "A second notice reads: ‘Undermountain inquiries inside. Speak to Durnan at the bar. Rope fare is one dragon each way.’",
    ];
    log(battle, "Quest board: Missing Expedition accepted.");
    return {
      discovery: addDiscovery(battle, map, "hub:board:missing-expedition", "Missing Expedition", lines),
      status: "You pin the Missing Expedition notice. Depart for the Triboar Trail when the party is ready.",
    };
  }

  if (actionId === "call-winch") {
    const landing = cellsNearSpawn({x:18,y:12},map,spot=>!inWellShaft(spot) &&
      canStand(battle,actor,spot.x,spot.y,map),4);
    if (!landing) throw new Error("The platform is occupied. Ask someone to clear a space by the well.");
    const canPay = tavernWallet(actor) >= 100;
    if (canPay) payTavern(actor,100);
    else actor.winchDebtGp = (actor.winchDebtGp ?? 0) + 1;
    delete actor.altitudeFt;
    delete actor.absoluteAltitudeFt;
    delete actor.onDeck;
    placeToken(battle,actor,landing.x,landing.y,map);
    const status = canPay ? "Durnan cranks you back onto the platform for 1 gp."
      : "Durnan cranks you back onto the platform. He adds 1 gp to your tab.";
    log(battle,status);
    return {status};
  }

  if (actionId === "inspect-well") {
    quest.inspectedWell = true;
    const lines = [
      "The winch’s rope hangs over the old stone shaft. The taproom noise fades a few feet below the rim.",
      "It’s 140 feet to the Dungeon Level. Durnan can explain the hoist and where to ask about work below.",
    ];
    log(battle, lines[0]);
    return { discovery: addDiscovery(battle, map, "hub:well", "The well", lines), status: lines[0] };
  }

  if (actionId === "stairs-up" || actionId === "stairs-down") {
    const floorKey = actor.sceneKey ?? map.key;
    const direction = actionId === "stairs-up" ? "up" : "down";
    const stair = ypStairsForClimb(actor, battle, floorKey, direction, map)[0];
    if (!stair) throw new Error("Move closer to use that.");
    const nextKey = ypStairDestination(floorKey, direction);
    const next = nextKey ? ypMapByKey(nextKey) : null;
    if (!next) throw new Error(direction === "up" ? "The upper floor is unavailable." : "The floor below is unavailable.");
    const flavored = direction === "up"
      ? (floorKey === YP_CELLAR || nextKey === YP_FIRST ? "You climb to the common room."
        : nextKey === YP_SECOND ? "You climb to the second floor."
          : nextKey === YP_THIRD ? "You climb to the third floor."
            : "You climb the stairs.")
      : (nextKey === YP_CELLAR ? "You descend to the cellar."
        : nextKey === YP_FIRST ? "You return to the common room."
          : nextKey === YP_SECOND ? "You return to the second floor."
            : "You descend the stairs.");
    return { travelActor: next, landing: stair, status: floorKey === YP_ROOF ? "You return to the third floor." : flavored };
  }

  if (actionId === "ready-depart" || actionId === "depart-together") {
    const existing = hubSessionId && battle.story.hubExpeditions?.[actorPartyId(actor)];
    if (existing?.id) return {travelExpedition: structuredClone(triboarAmbushMap), plan: existing};
    const plan = hubSessionId ? planHubDeparture(battle, actor, actionId === "depart-together" ? "together" : "separate", parties) : null;
    if (hubSessionId && !plan) return {status: "Together requested. Ask the other party to choose Depart together, then open your expedition."};
    quest.ready = true;
    quest.quest = "active";
    const ambush = structuredClone(triboarAmbushMap);
    const again = battle.story?.discoveries?.some((entry) => entry.key === "hub:travel:triboar");
    log(battle, again
      ? "You take the road north again. The Triboar Trail still holds a goblin ambush site…"
      : "You leave Waterdeep on the long road north. Days later, an overturned cart blocks the Triboar Trail…");
    return {
      travelExpedition: ambush,
      ...(plan ? {plan} : {}),
      discovery: addDiscovery(battle, map, again ? "hub:travel:triboar:return" : "hub:travel:triboar",
        again ? "Return — Triboar Trail" : "Travel — Triboar Trail", [
        again
          ? "Back on the Triboar Trail. The wrecked cart — and goblin tracks beyond — wait ahead."
          : "Caravan dust, cold camps, and a wrecked wagon on the trail. Something watches from the trees.",
      ]),
      status: "You arrive on the Triboar Trail. An overturned cart blocks the road ahead.",
    };
  }

  if (actionId === "return-hub" || actionId === "return-hub-early") {
    if (actionId === "return-hub") quest.quest = "resolved";
    // Keep the lead open on an early withdraw so the hub can offer "Return to the Triboar Trail".
    if (actionId === "return-hub-early" && quest.quest === "active") quest.ready = true;
    const hub = ypDefaultMap();
    log(battle, actionId === "return-hub"
      ? "With Sildar's news in hand, you turn back toward Waterdeep and the Yawning Portal."
      : "You withdraw to the Yawning Portal to regroup.");
    return { travelExpedition: hub, status: "You return to the Yawning Portal." };
  }

  if (actionId === "continue-phandalin") {
    quest.quest = "resolved";
    log(battle, "Sildar urges the party on to Phandalin. That road continues in a later chapter; for now the lead is secure.");
    return {
      discovery: addDiscovery(battle, map, "hub:continue:phandalin", "On to Phandalin", [
        "Sildar asks to be escorted to Phandalin. The town — and Cragmaw Castle beyond — wait for another expedition day.",
      ]),
      status: "The road to Phandalin remains open for a later session. You can still return to the Yawning Portal.",
    };
  }

  if (actionId === "homecoming") {
    quest.homecoming = true;
    const lines = [
      "Durnan sets down two mugs. \"Missing folk found, or at least their trail. That's more than most manage. The board will have fresh ink when you're hungry again.\"",
    ];
    log(battle, lines[0]);
    return {
      discovery: addDiscovery(battle, map, "hub:homecoming", "Homecoming", lines),
      status: lines[0],
      speech: { actorId: battle.actors.find((entry) => entry.hubId === "durnan")?.id, name: "Durnan", lines },
    };
  }

  throw new Error("Unknown hub action.");
}

export function applyHubTravel(state, nextMap) {
  return travelRoom(state, nextMap);
}

export function applyHubActorFloor(state, actor, nextMap) {
  return travelActorFloor(state, actor, nextMap);
}

export function applyHubExpedition(state, nextMap) {
  return travelExpedition(state, nextMap);
}
