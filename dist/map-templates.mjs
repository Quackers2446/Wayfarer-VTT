import { WEATHER } from './pvfx-map.mjs';
import {validAdventureLighting,validEncounterDraft} from './adventure-schema.mjs';
/** Shared map-template load / save / apply for Map Studio and first-time populate. */
import { accountRequest, accountState } from "./account-client.mjs";
import { makeActor, newBattle, placeToken, canStand, keyAt } from "./combat.mjs";
import { actorCells } from "./actor-space.mjs";
import { creatureActor } from "./encounters.mjs";
import { putToStartingSleep } from "./conditions.mjs";
import { normalizeFeature, markerFromFeature } from "./room-features.mjs";
import { createSpawnMarker, spawnMarkers } from "./spawn-points.mjs";
import { normalizeElevation } from "./elevation.mjs";
import { isDropEdge, normalizeDropEdge, normalizeFloorBands } from "./map-walls.mjs";
import { alignDungeonSecretDoorPins, alignUndermountainGrid, cleanDungeonDoors, isDungeonOpening, validUndermountainAlignment } from "./adventure-library/wdmm/dungeon-level.mjs";
import {refreshExcavationWalls} from './adventure-library/wdmm/excavation-passage.mjs';
import {dungeonLevelMonster} from "./adventure-library/wdmm/level-1-monsters.mjs";

export const TEMPLATE_VERSION = 1;
const CACHE_KEY = "wayfarer-map-templates-v1";
const MAX_TEMPLATE_BYTES = 512 * 1024;

const readCache = () => {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)) ?? {}; }
  catch { return {}; }
};
const writeCache = (value) => {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(value)); } catch { /* quota */ }
};

export function templateStorageKey(module, mapKey) {
  return String(module || "") + "\0" + String(mapKey || "");
}

export function emptyTemplate() {
  return {
    version: TEMPLATE_VERSION,
    grid: null,
    wallData: null,
    fog: null,
    elevation: null,
    spawns: [],
    actors: null,
    features: null,
    markers: null,
    notes: "",
    artworkId: null,
  };
}

function finitePoint(value) {
  return Number.isFinite(value) && Math.abs(value) <= 90000;
}

function validWalls(v) {
  if (v == null) return true;
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  return (v.sceneLighting==null || validAdventureLighting(v.sceneLighting)) && (v.encounterDraft==null || validEncounterDraft(v.encounterDraft)) && ["walls", "doors"].every((type) => v[type] == null || (
    Array.isArray(v[type]) && v[type].length <= 2000 &&
    v[type].every((s) => s && typeof s === "object" &&
      ["x1", "y1", "x2", "y2"].every((k) => finitePoint(s[k])) &&
      (type !== "doors" || (typeof s.id === "string" && ["open", "closed", "locked", "secret", "window"].includes(s.state))))
  ));
}

/** Keep drop-edge jump metadata and floor bands intact when templates load into play. */
function normalizeWallData(raw) {
  if (raw == null) return null;
  const next = structuredClone(raw);
  if (Array.isArray(next.walls)) {
    next.walls = next.walls.map((segment) => (isDropEdge(segment) ? normalizeDropEdge(segment) : segment));
  }
  next.floorBands = normalizeFloorBands(next.floorBands);
  if (!next.floorBands.length) delete next.floorBands;
  return next;
}

function validFog(v) {
  if (v == null) return true;
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  if (v.fogEnabled != null && typeof v.fogEnabled !== "boolean") return false;
  const settings = v.fogSettings;
  if (settings == null) return true;
  if (!settings || typeof settings !== "object") return false;
  for (const key of ["sharedVision", "remember", "blockMovement"]) {
    if (settings[key] != null && typeof settings[key] !== "boolean") return false;
  }
  for (const [key, min, max] of [["opacity", 0, 1], ["exploredOpacity", 0, 1], ["softness", 0, 5]]) {
    if (settings[key] != null && !(Number.isFinite(settings[key]) && settings[key] >= min && settings[key] <= max)) return false;
  }
  return true;
}

function validSpawn(entry) {
  return entry && typeof entry === "object" &&
    Number.isInteger(entry.x) && Number.isInteger(entry.y) &&
    typeof entry.name === "string" && entry.name.length > 0 && entry.name.length <= 40;
}

function validStringList(value, maxItems, maxLen) {
  return Array.isArray(value) && value.length <= maxItems &&
    value.every((line) => typeof line === "string" && line.length <= maxLen);
}

function validActorPlacement(entry) {
  return entry && typeof entry === "object" &&
    typeof entry.name === "string" && entry.name.length > 0 && entry.name.length <= 120 &&
    Number.isInteger(entry.x) && Number.isInteger(entry.y) &&
    (entry.source == null || (typeof entry.source === "string" && entry.source.length <= 40)) &&
    (entry.side == null || ["hostile", "neutral", "party"].includes(entry.side)) &&
    (entry.hp == null || (Number.isFinite(entry.hp) && entry.hp >= 0 && entry.hp <= 99999)) &&
    (entry.maxHp == null || (Number.isFinite(entry.maxHp) && entry.maxHp >= 0 && entry.maxHp <= 99999)) &&
    (entry.ac == null || (Number.isFinite(entry.ac) && entry.ac >= 0 && entry.ac <= 40)) &&
    (entry.origin == null || (typeof entry.origin === "string" && entry.origin.length <= 80)) &&
    (entry.statName == null || (typeof entry.statName === "string" && entry.statName.length <= 120)) &&
    (entry.marker == null || (typeof entry.marker === "string" && entry.marker.length <= 4)) &&
    (entry.chained == null || typeof entry.chained === "boolean") &&
    (entry.startsAsleep == null || typeof entry.startsAsleep === "boolean") &&
    (entry.disguised == null || typeof entry.disguised === "boolean") &&
    (entry.studioNotes == null || (typeof entry.studioNotes === "string" && entry.studioNotes.length <= 4000)) &&
    (entry.altitudeFt == null || (Number.isFinite(entry.altitudeFt) && entry.altitudeFt >= 0 && entry.altitudeFt <= 10000)) &&
    (entry.flySpeed == null || (Number.isFinite(entry.flySpeed) && entry.flySpeed >= 0 && entry.flySpeed <= 1000)) &&
    (entry.hubId == null || (typeof entry.hubId === "string" && entry.hubId.length > 0 && entry.hubId.length <= 40)) &&
    (entry.hubPatron == null || typeof entry.hubPatron === "boolean") &&
    (entry.tokenArt == null || (typeof entry.tokenArt === "string" && entry.tokenArt.length <= 240)) &&
    (entry.ambientLines == null || validStringList(entry.ambientLines, 12, 240)) &&
    (entry.greetLines == null || validStringList(entry.greetLines, 8, 240));
}

/** Normalize / clamp a template payload. Returns null when invalid. */
export function normalizeTemplate(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const version = Number(raw.version) || TEMPLATE_VERSION;
  if (version !== TEMPLATE_VERSION) return null;
  const grid = raw.grid == null ? null : (typeof raw.grid === "object" && !Array.isArray(raw.grid) ? {
    ...(raw.grid.alignment && typeof raw.grid.alignment === "object" ? { alignment: structuredClone(raw.grid.alignment) } : {}),
    ...(raw.grid.gridManual && typeof raw.grid.gridManual === "object" ? { gridManual: structuredClone(raw.grid.gridManual) } : {}),
    ...(raw.grid.artworkFit && typeof raw.grid.artworkFit === "object" ? { artworkFit: structuredClone(raw.grid.artworkFit) } : {}),
    ...(raw.grid.gridOverlay != null ? { gridOverlay: String(raw.grid.gridOverlay).slice(0, 24) } : {}),
    ...(raw.grid.gridSquareFt === 5 || raw.grid.gridSquareFt === 10 ? { gridSquareFt: raw.grid.gridSquareFt } : {}),
  } : null);
  if (!validWalls(raw.wallData)) return null;
  if (!validFog(raw.fog)) return null;
  const elevation = raw.elevation == null ? null : normalizeElevation(raw.elevation);
  if (raw.elevation != null && elevation == null) return null;
  if (raw.spawns != null && (!Array.isArray(raw.spawns) || raw.spawns.length > 200 || !raw.spawns.every(validSpawn))) return null;
  if (raw.actors != null && (!Array.isArray(raw.actors) || raw.actors.length > 400 || !raw.actors.every(validActorPlacement))) return null;
  if (raw.features != null && (!Array.isArray(raw.features) || raw.features.length > 400)) return null;
  if (raw.markers != null && (!Array.isArray(raw.markers) || raw.markers.length > 400)) return null;
  const notes = typeof raw.notes === "string" ? raw.notes.slice(0, 4000) : "";
  const artworkId = typeof raw.artworkId === "string" && /^[a-f0-9]{64}$/.test(raw.artworkId) ? raw.artworkId : null;
  const template = {
    version: TEMPLATE_VERSION,
    grid,
    wallData: raw.wallData == null ? null : normalizeWallData(raw.wallData),
    fog: raw.fog == null ? null : structuredClone(raw.fog),
    spawns: Array.isArray(raw.spawns) ? raw.spawns.map((s) => ({
      id: typeof s.id === "string" ? s.id.slice(0, 80) : undefined,
      name: String(s.name).normalize("NFKC").trim().slice(0, 40),
      x: s.x, y: s.y,
      ...(s.origin ? { origin: String(s.origin).slice(0, 80) } : {}),
    })) : [],
    actors: raw.actors == null ? null : raw.actors.map((a) => ({
      name: String(a.name).trim().slice(0, 120),
      source: String(a.source || "MM").trim().slice(0, 40),
      side: a.side || "hostile",
      x: a.x, y: a.y,
      ...(a.hp != null ? { hp: Number(a.hp) } : {}),
      ...(a.maxHp != null ? { maxHp: Number(a.maxHp) } : {}),
      ...(a.ac != null ? { ac: Number(a.ac) } : {}),
      ...(a.origin ? { origin: String(a.origin).slice(0, 80) } : {}),
      ...(a.statName ? { statName: String(a.statName).slice(0, 120) } : {}),
      ...(a.marker ? { marker: String(a.marker).slice(0, 4) } : {}),
      ...(a.chained ? { chained: true } : {}),
      ...(a.startsAsleep ? { startsAsleep: true } : {}),
      ...(a.disguised ? { disguised: true } : {}),
      ...(a.studioNotes ? { studioNotes: String(a.studioNotes).slice(0, 4000) } : {}),
      ...(Number.isFinite(a.altitudeFt) && a.altitudeFt > 0 ? { altitudeFt: Number(a.altitudeFt) } : {}),
      ...(a.onDeck ? { onDeck: true } : {}),
      ...(Number.isFinite(a.flySpeed) && a.flySpeed > 0 ? { flySpeed: Number(a.flySpeed) } : {}),
      ...(a.hubId ? { hubId: String(a.hubId).slice(0, 40) } : {}),
      ...(a.hubPatron ? { hubPatron: true } : {}),
      ...(a.tokenArt ? { tokenArt: String(a.tokenArt).slice(0, 240) } : {}),
      ...(Array.isArray(a.ambientLines) ? { ambientLines: a.ambientLines.map((line) => String(line).slice(0, 240)).slice(0, 12) } : {}),
      ...(Array.isArray(a.greetLines) ? { greetLines: a.greetLines.map((line) => String(line).slice(0, 240)).slice(0, 8) } : {}),
    })),
    features: raw.features == null ? null : raw.features.map((f) => normalizeFeature(f, {
      moduleId: raw.moduleId, mapKey: raw.mapKey, regionId: f.regionId || f.origin,
    })),
    markers: raw.markers == null ? null : structuredClone(raw.markers).slice(0, 400),
    elevation,
    notes,
    // Weather is scenery only; an unknown kind is dropped rather than refusing the whole map.
    ...(Object.hasOwn(WEATHER, raw.weather) ? { weather: raw.weather } : {}),
    ...(Number.isSafeInteger(raw.wdmmPopulationVersion) && raw.wdmmPopulationVersion>0 ?
      {wdmmPopulationVersion:raw.wdmmPopulationVersion} : {}),
    artworkId: artworkId ?? (typeof raw.artwork_id === "string" ? raw.artwork_id : null),
  };
  if (new TextEncoder().encode(JSON.stringify(template)).byteLength > MAX_TEMPLATE_BYTES) return null;
  return template;
}

/** Capture the editable template fields from a live studio battle. */
export function captureTemplateFromBattle(battle, { notes = "", artworkId = null } = {}) {
  const spawns = spawnMarkers(battle).map((m) => ({
    id: m.id, name: m.name, x: m.x, y: m.y, ...(m.origin ? { origin: m.origin } : {}),
  }));
  const actors = (battle.actors ?? [])
    .filter((a) => a.side !== "party" && Number.isInteger(a.x) && Number.isInteger(a.y))
    .map((a) => {
      const lookup = a.statName || String(a.name || "").replace(/\s\d+$/, "");
      return {
        name: a.name || lookup,
        source: a.source || "MM",
        side: a.side || "hostile",
        x: a.x, y: a.y,
        hp: a.hp ?? a.maxHp,
        ...(a.maxHp != null ? { maxHp: a.maxHp } : {}),
        ...(a.ac != null ? { ac: a.ac } : {}),
        ...(a.origin ? { origin: a.origin } : {}),
        ...(lookup ? { statName: lookup } : {}),
        ...(a.marker ? { marker: a.marker } : {}),
        ...(a.chained ? { chained: true } : {}),
        ...(a.conditions?.some(effect=>effect.name === "Asleep" && effect.startingSleep) ? { startsAsleep: true } : {}),
        ...(a.disguised ? { disguised: true } : {}),
        ...(a.studioNotes || a.notes ? { studioNotes: a.studioNotes || a.notes } : {}),
        ...(Number.isFinite(a.altitudeFt) && a.altitudeFt > 0 ? { altitudeFt: a.altitudeFt } : {}),
        ...(a.onDeck ? { onDeck: true } : {}),
        ...(Number.isFinite(a.flySpeed) && a.flySpeed > 0 ? { flySpeed: a.flySpeed } : {}),
        ...(a.hubId ? { hubId: a.hubId } : {}),
        ...(a.hubPatron ? { hubPatron: true } : {}),
        ...(a.tokenArt ? { tokenArt: a.tokenArt } : {}),
        ...(Array.isArray(a.ambientLines) ? { ambientLines: a.ambientLines } : {}),
        ...(Array.isArray(a.greetLines) ? { greetLines: a.greetLines } : {}),
      };
    });
  const features = Array.isArray(battle.features) ? battle.features.map((f) => structuredClone(f)) : [];
  const markers = (battle.markers ?? []).filter((m) => m.type !== "spawn").map((m) => structuredClone(m));
  const grid = {
    ...(battle.alignedGrid || battle.gridManual ? { alignment: structuredClone(battle.alignedGrid ?? battle.gridManual) } : {}),
    ...(battle.gridManual ? { gridManual: structuredClone(battle.gridManual) } : {}),
    ...(battle.artworkFit ? { artworkFit: structuredClone(battle.artworkFit) } : {}),
    ...(battle.gridOverlay != null ? { gridOverlay: battle.gridOverlay } : {}),
    ...(battle.gridSquareFt === 5 || battle.gridSquareFt === 10 ? { gridSquareFt: battle.gridSquareFt } : {}),
  };
  const elevation = Object.prototype.hasOwnProperty.call(battle, "ceilingFt") || Object.keys(battle.regionCeilings ?? {}).length
    ? {
        ceilingFt: battle.ceilingFt ?? null,
        regions: { ...(battle.regionCeilings ?? {}) },
        ...(battle.ceilingChosen && { chosen: true }),
      }
    : null;
  return normalizeTemplate({
    version: TEMPLATE_VERSION,
    grid: Object.keys(grid).length ? grid : null,
    wallData: battle.wallData ? structuredClone(battle.wallData) : null,
    fog: battle.fogCleared
      ? null
      : (battle.fogEnabled || battle.fogSettings)
        ? {
            fogEnabled: Boolean(battle.fogEnabled),
            fogSettings: battle.fogSettings ? structuredClone(battle.fogSettings) : undefined,
          }
        : null,
    elevation,
    spawns,
    actors,
    features,
    markers,
    notes,
    weather: battle.weather,
    wdmmPopulationVersion:battle.wdmmPopulationVersion,
    artworkId,
  });
}

export function cacheTemplateLocally(module, mapKey, template, updatedAt=Date.now()) {
  const cache = readCache();
  cache[templateStorageKey(module, mapKey)] = {
    module, mapKey, template, updatedAt,
  };
  writeCache(cache);
}

export function readLocalTemplate(module, mapKey) {
  const entry = readCache()[templateStorageKey(module, mapKey)];
  return entry?.template ? normalizeTemplate(entry.template) : null;
}

/** Local cache row (template + updatedAt) for cross-floor merges. */
export function readLocalTemplateEntry(module, mapKey) {
  const entry = readCache()[templateStorageKey(module, mapKey)];
  if (!entry?.template) return null;
  const template = normalizeTemplate(entry.template);
  return template ? { module: entry.module, mapKey: entry.mapKey, updatedAt: entry.updatedAt ?? 0, template } : null;
}

export function listLocalTemplates() {
  return Object.values(readCache()).map((entry) => ({
    module: entry.module,
    mapKey: entry.mapKey,
    updatedAt: entry.updatedAt ?? 0,
    notes: entry.template?.notes || "",
    hasArtwork: Boolean(entry.template?.artworkId),
  }));
}

export function templateApiPath(module, mapKey, suffix = "") {
  const base = "/api/account/map-templates/" + encodeURIComponent(module) + "/" +
    String(mapKey).split("/").map(encodeURIComponent).join("/");
  return suffix ? base + suffix : base;
}

export async function listMapTemplates() {
  const local = listLocalTemplates();
  if (!accountState().user) return { templates: local, source: "local" };
  try {
    const remote = await accountRequest("/api/account/map-templates");
    const byKey = new Map(local.map((t) => [templateStorageKey(t.module, t.mapKey), t]));
    for (const row of remote.templates ?? []) {
      byKey.set(templateStorageKey(row.module, row.mapKey), row);
    }
    return { templates: [...byKey.values()].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)), source: "remote" };
  } catch {
    return { templates: local, source: "local" };
  }
}

const remoteMiss = new Set();

export async function loadMapTemplateEntry(module,mapKey,{refresh=false,publishedOnly=false}={}) {
  if (!module || !mapKey) return null;
  const key = templateStorageKey(module,mapKey);
  const local = publishedOnly ? null : readLocalTemplateEntry(module,mapKey);
  if (!accountState().user || (!refresh && !publishedOnly && (local || remoteMiss.has(key)))) return local;
  try {
    const remote = await accountRequest(templateApiPath(module,mapKey));
    const template = normalizeTemplate(remote.template ?? remote);
    if (!template || remote.template == null) return local;
    const updatedAt = remote.updatedAt ?? 0;
    if (local && local.updatedAt > updatedAt) return local;
    remoteMiss.delete(key);
    if (!publishedOnly) cacheTemplateLocally(module,mapKey,template,updatedAt);
    return {module,mapKey,updatedAt,template};
  } catch (error) {
    if (error?.status === 404) remoteMiss.add(key);
    return local;
  }
}

export async function loadMapTemplate(module,mapKey) {
  return (await loadMapTemplateEntry(module,mapKey))?.template ?? null;
}

export async function saveMapTemplate(module, mapKey, template, { skipRemote = false } = {}) {
  const normalized = normalizeTemplate(template);
  if (!normalized) throw new Error("This map template is invalid or too large.");
  cacheTemplateLocally(module, mapKey, normalized);
  remoteMiss.delete(templateStorageKey(module, mapKey));
  if (skipRemote || !accountState().user) return { template: normalized, source: "local" };
  if (!accountState().betaAdmin) throw new Error("Only a beta admin can publish map templates.");
  const remote = await accountRequest(templateApiPath(module, mapKey), {
    method: "PUT",
    body: { template: normalized },
  });
  const saved = normalizeTemplate(remote.template ?? normalized);
  cacheTemplateLocally(module, mapKey, saved, remote.updatedAt ?? Date.now());
  return { template: saved, source: "remote" };
}

export function templateArtworkUrl(module, mapKey, artworkId) {
  if (!artworkId) return null;
  return templateApiPath(module, mapKey, "/artwork") + "?id=" + encodeURIComponent(artworkId);
}

export async function uploadTemplateArtwork(module, mapKey, blob) {
  if (!(blob instanceof Blob)) throw new Error("Choose a map image.");
  if (!accountState().betaAdmin) throw new Error("Only a beta admin can upload template artwork.");
  const buffer = await blob.arrayBuffer();
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buffer))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  await accountRequest(templateApiPath(module, mapKey, "/artwork"), {
    method: "PUT",
    body: blob,
    headers: { "Content-Type": blob.type || "image/png", "X-Artwork-Id": hash },
  });
  return hash;
}

/**
 * Apply a template onto a battle before / instead of overlapping populate layers.
 * Sets `battle._fromTemplate` flags so populateScene can skip replaced layers.
 */
export async function applyMapTemplate(map, battle, template, { loadActors = true } = {}) {
  const normalized = normalizeTemplate(template);
  if (!normalized || !battle || !map) return { applied: false };
  const flags = { actors: false, features: false, spawns: false, walls: false, fog: false, grid: false, elevation: false };
  const wdmm = isDungeonOpening(map);
  if (wdmm && normalized.wdmmPopulationVersion) {
    if (loadActors && normalized.actors!=null) flags.wdmmActorVersion=normalized.wdmmPopulationVersion;
    if (normalized.features!=null) flags.wdmmFeatureVersion=normalized.wdmmPopulationVersion;
  }

  if (normalized.grid) {
    if (wdmm) {
      const alignment = normalized.grid.gridManual ?? normalized.grid.alignment;
      if (validUndermountainAlignment(alignment)) {
        battle.gridManual = structuredClone(alignment);
        Object.assign(map,alignUndermountainGrid(map,alignment));
      }
    } else {
      if (normalized.grid.gridManual) battle.gridManual = structuredClone(normalized.grid.gridManual);
      if (normalized.grid.alignment) battle.alignedGrid = structuredClone(normalized.grid.alignment);
    }
    if (normalized.grid.artworkFit) battle.artworkFit = structuredClone(normalized.grid.artworkFit);
    if (normalized.grid.gridOverlay != null) battle.gridOverlay = normalized.grid.gridOverlay;
    if (!wdmm && (normalized.grid.gridSquareFt === 5 || normalized.grid.gridSquareFt === 10)) {
      battle.gridSquareFt = normalized.grid.gridSquareFt;
    }
    flags.grid = true;
  }

  if (normalized.wallData) {
    // Studio walls (incl. drop edges + onJump/fallFt) own the played map over baked drafts.
    battle.wallData = normalizeWallData(normalized.wallData);
    if (wdmm) {
      battle.wallData = cleanDungeonDoors(battle.wallData);
      if (map.layoutVersion>=5) battle.wallData = alignDungeonSecretDoorPins(battle.wallData,{fillMissing:true});
    }
    if (wdmm && map.layoutVersion>=6) refreshExcavationWalls(battle.wallData);
    battle.wallData.manual = true;
    battle.wallRevision = (battle.wallRevision ?? 0) + 1;
    flags.walls = true;
  }

  if (normalized.fog) {
    if (normalized.fog.fogEnabled != null) battle.fogEnabled = Boolean(normalized.fog.fogEnabled);
    if (normalized.fog.fogSettings) {
      battle.fogSettings = { ...battle.fogSettings, ...structuredClone(normalized.fog.fogSettings) };
    }
    battle.fogCleared = false;
    flags.fog = true;
  } else if (Object.prototype.hasOwnProperty.call(normalized, "fog") && normalized.fog == null) {
    battle.fogEnabled = false;
    battle.fogSettings = undefined;
    battle.fogCleared = true;
    flags.fog = true;
  }

  if (normalized.weather) battle.weather = normalized.weather;
  else delete battle.weather;

  if (normalized.elevation) {
    battle.ceilingFt = normalized.elevation.ceilingFt;
    battle.ceilingChosen = Boolean(normalized.elevation.chosen);
    battle.regionCeilings = { ...(normalized.elevation.regions ?? {}) };
    flags.elevation = true;
  }

  if (Array.isArray(normalized.spawns) && normalized.spawns.length) {
    battle.markers ??= [];
    for (const spawn of normalized.spawns) {
      try {
        createSpawnMarker(battle, {
          x: spawn.x, y: spawn.y, name: spawn.name, origin: spawn.origin ?? null,
        });
      } catch { /* skip invalid */ }
    }
    flags.spawns = true;
  }

  if (normalized.features != null) {
    battle.features = [];
    battle.markers = (battle.markers ?? []).filter((m) => m.type === "spawn");
    for (const raw of normalized.features) {
      const feature = normalizeFeature(raw, {
        moduleId: map.module, mapKey: map.id || map.key, regionId: raw.regionId || raw.origin,
      });
      if (Number.isInteger(raw.x) && Number.isInteger(raw.y)) {
        feature.x = raw.x;
        feature.y = raw.y;
      }
      battle.features.push(feature);
      if (["treasure", "trap", "hazard", "object", "creature_hint", "mechanism", "secret", "lore"].includes(feature.kind) ||
          feature.items || feature.lootCurrency) {
        battle.markers.push(markerFromFeature(feature));
      }
    }
    if (normalized.markers?.length) {
      for (const marker of normalized.markers) {
        if (marker.type === "spawn") continue;
        if (battle.markers.some((m) => m.id === marker.id)) continue;
        battle.markers.push(structuredClone(marker));
      }
    }
    flags.features = true;
  }

  if (normalized.actors != null) {
    flags.actors = true;
    if (loadActors) {
      // Template actors replace prior non-party tokens (same source-of-truth as features).
      // Party tokens stay so travel/party ledgers are not wiped mid-apply.
      battle.actors = (battle.actors ?? []).filter((a) => a.side === "party");
      const occupied = new Set(
        battle.actors.filter((a) => Number.isInteger(a.x)).flatMap((a) => actorCells(a).map((c) => keyAt(c.x, c.y))),
      );
      for (const [index, placement] of normalized.actors.entries()) {
        try {
          const lookupName = placement.statName || placement.name;
          let actor = null;
          try {
            const base = await creatureActor({
              name: lookupName,
              source: placement.source || "MM",
              side: placement.side,
              hp: placement.maxHp ?? placement.hp,
              data: wdmm ? dungeonLevelMonster(lookupName,placement.source) : undefined,
            });
            if (base) {
              actor = structuredClone(base);
              actor.side = placement.side || base.side || "hostile";
              actor.name = placement.name || base.name;
              if (placement.statName) actor.statName = placement.statName;
              else if (lookupName && lookupName !== actor.name) actor.statName = lookupName;
            }
          } catch {
            actor = null;
          }
          // Hub / studio placements keep coords even when bestiary lookup fails.
          if (!actor && (map.module === "YPHub" || placement.hubId || placement.hubPatron)) {
            const maxHp = placement.maxHp ?? placement.hp ?? 8;
            actor = makeActor({
              name: placement.name || lookupName || "Patron",
              side: placement.side || "neutral",
              creatureType: "humanoid",
              hp: placement.hp ?? maxHp,
              maxHp,
              ac: placement.ac ?? 10,
              initiative: 0,
              dex: 10,
              x: placement.x,
              y: placement.y,
              ...(placement.statName ? { statName: placement.statName } : lookupName ? { statName: lookupName } : {}),
              ...(placement.source ? { source: placement.source } : {}),
              ...(placement.hubId ? { hubId: placement.hubId } : {}),
              ...(placement.hubPatron ? { hubPatron: true } : {}),
              ...(placement.tokenArt ? { tokenArt: placement.tokenArt } : {}),
              ...(Array.isArray(placement.ambientLines) ? { ambientLines: placement.ambientLines } : {}),
              ...(Array.isArray(placement.greetLines) ? { greetLines: placement.greetLines } : {}),
              attacks: [],
            });
          }
          if (!actor) {
            battle.unplacedScene ??= {};
            battle.unplacedScene.template = (battle.unplacedScene.template ?? 0) + 1;
            continue;
          }
          actor.id = "template:" + (map.key || map.id) + ":" + index + ":" + crypto.randomUUID().slice(0, 8);
          const maxHp = placement.maxHp ?? placement.hp;
          if (maxHp != null) actor.maxHp = maxHp;
          if (placement.hp != null) actor.hp = placement.hp;
          else if (maxHp != null) actor.hp = maxHp;
          if (placement.ac != null) actor.ac = placement.ac;
          if (placement.origin) actor.origin = placement.origin;
          if (placement.marker) actor.marker = placement.marker;
          if (placement.chained) actor.chained = true;
          if (placement.startsAsleep) putToStartingSleep(battle,actor);
          if (placement.disguised) {
            actor.disguised = true;
            actor.tokenArt = null;
          }
          if (placement.studioNotes) actor.studioNotes = placement.studioNotes;
          if (Number.isFinite(placement.flySpeed) && placement.flySpeed > 0) actor.flySpeed = placement.flySpeed;
          if (Number.isFinite(placement.altitudeFt) && placement.altitudeFt > 0) actor.altitudeFt = placement.altitudeFt;
          if (placement.onDeck) actor.onDeck = true;
          if (placement.hubId) actor.hubId = placement.hubId;
          if (placement.hubPatron) actor.hubPatron = true;
          if (placement.tokenArt) actor.tokenArt = placement.tokenArt;
          if (Array.isArray(placement.ambientLines)) actor.ambientLines = placement.ambientLines;
          if (Array.isArray(placement.greetLines)) actor.greetLines = placement.greetLines;
          const cell = canStand(battle, actor, placement.x, placement.y, map)
            ? { x: placement.x, y: placement.y }
            : null;
          if (!cell) {
            battle.unplacedScene ??= {};
            battle.unplacedScene.template = (battle.unplacedScene.template ?? 0) + 1;
            continue;
          }
          placeToken(battle, actor, cell.x, cell.y, map);
          for (const c of actorCells(actor)) occupied.add(keyAt(c.x, c.y));
          battle.actors.push(actor);
        } catch {
          // Creature data missing — leave unplaced count.
          battle.unplacedScene ??= {};
          battle.unplacedScene.template = (battle.unplacedScene.template ?? 0) + 1;
        }
      }
    }
  }

  if (normalized.artworkId) battle.templateArtworkId = normalized.artworkId;
  battle._fromTemplate = flags;
  return { applied: true, flags };
}

/** Build an ephemeral preview battle from a map + template (no campaign write). */
export async function previewBattleFromTemplate(map, template) {
  const battle = newBattle();
  battle.terrain = {};
  battle.markers = [];
  battle.features = [];
  await applyMapTemplate(map, battle, template);
  if (isDungeonOpening(map) && template.wdmmPopulationVersion===map.roomContentVersion) {
    battle.wdmmPopulationVersion=map.roomContentVersion;
  }
  battle.sceneReady = true;
  return battle;
}
