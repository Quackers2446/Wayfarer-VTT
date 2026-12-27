import {applyThundersmith} from "./thundersmith-rules.mjs";
import {applyHestiasFury} from './hestias-fury.mjs';
import {applyVernalbloom} from './vernalbloom.mjs';
import {commitRoomState,normalizeRoomState} from './room-state.mjs';
import {alignDungeonSecretDoorPins,cleanDungeonDoors,DUNGEON_LEVEL,isDungeonOpening,isLegacyEntryWell,refreshUndermountainRooms,undermountainMap,validUndermountainAlignment,WELL_AREA} from "./adventure-library/wdmm/dungeon-level.mjs";
import {excavationFloor,refreshExcavationWalls} from './adventure-library/wdmm/excavation-passage.mjs';
import {canStand,occupies,placeToken} from './combat.mjs';
import {actorCells} from './actor-space.mjs';
import {cellsNearSpawn} from './spawn-points.mjs';
import {populateUndermountainLevel} from "./adventure-library/wdmm/level-1-defaults.mjs";
import {seedUndermountainSentries} from "./undermountain-opening.mjs";
import {runAdventureHooks} from "./adventure-triggers.mjs";
import {exploredCells,hasExplored,rememberCells,saveExplored} from "./fog-memory.mjs";
import {segKey} from "./map-walls.mjs";

// Append migrations in order. Each migration must preserve room progress and explicit rules.
const migrations = [
  (state) => { state.battle.actors.forEach(applyHestiasFury); },
  (state) => { state.battle.actors.forEach(applyVernalbloom); },
  (state) => { state.battle.actors.forEach(actor=>applyThundersmith(actor)); },
];

export function upgradeRoomState(state, map, {hasArtwork = false} = {}) {
  const version = Number.isSafeInteger(state.roomDataVersion) && state.roomDataVersion > 0 ? state.roomDataVersion : 0;
  if (version >= migrations.length) return state;
  const next = normalizeRoomState(structuredClone(state), state.currentMap ?? map);
  if (hasArtwork && !next.artworkMapKey) next.artworkMapKey = (map ?? next.currentMap).key;
  for (const migrate of migrations.slice(version)) migrate(next);
  next.roomDataVersion = migrations.length;
  return next;
}

const wellOffset={x:82,y:106};
function shiftedSquare(square) {
  return Number.isFinite(square?.x) && Number.isFinite(square?.y)
    ? {...square,x:square.x+wellOffset.x,y:square.y+wellOffset.y} : square;
}
function moveWellFog(memory,legacy,oldMap) {
  if (!memory && !legacy?.length) return undefined;
  const old=exploredCells({fogMemory:memory,explored:legacy},oldMap), revealed=[];
  for (let y=0;y<oldMap.rows;y++) for (let x=0;x<oldMap.cols;x++) {
    if (hasExplored(old,x,y)) revealed.push((x+wellOffset.x)+":"+(y+wellOffset.y));
  }
  const next={};
  rememberCells(exploredCells(next,undermountainMap),revealed);
  saveExplored(next,undermountainMap);
  return next.fogMemory;
}

function updateOpeningLayout(state) {
  const next=normalizeRoomState(structuredClone(state),state.currentMap), battle=next.battle;
  const map={...next.currentMap,...structuredClone(undermountainMap)};
  // Studio walls can override the base map. Apply the authored changes without replacing unrelated edits.
  const custom=battle.wallData;
  if (custom) {
    const previous=new Set((state.currentMap.wallData?.walls ?? []).map(segKey));
    const existing=custom.walls ?? [];
    const retained=existing.filter(wall=>wall.adventurePropId || !previous.has(segKey(wall)));
    // A play-mode door toggle copies the old default wall set to the battle.
    // Published traces keep their own contours and ordinary doors.
    if (previous.size>0 && existing.filter(wall=>previous.has(segKey(wall))).length>=previous.size*.9) {
      const occupied=new Set([...retained,...(custom.doors ?? [])].map(segKey));
      const pins=new Set(retained.map(wall=>wall.adventurePropId));
      custom.walls=[...retained,...map.wallData.walls.filter(wall=>!occupied.has(segKey(wall)) &&
        (!wall.adventurePropId || !pins.has(wall.adventurePropId)))];
      const doorIds=new Set((custom.doors ?? []).map(door=>door.id));
      custom.doors=[...(custom.doors ?? []),...map.wallData.doors.filter(door=>!doorIds.has(door.id))];
    }
    refreshExcavationWalls(custom);
    battle.wallData=alignDungeonSecretDoorPins(cleanDungeonDoors(custom),{fillMissing:true});
    battle.wallRevision=(battle.wallRevision ?? 0)+1;
  }
  for (const actor of battle.actors) {
    if (!occupies(actor) || (actor.sceneKey ?? map.key)!==map.key ||
        !actorCells(actor).some(({x,y})=>excavationFloor(x,y)===false)) continue;
    const nearby=cellsNearSpawn(actor,map,({x,y})=>canStand(battle,actor,x,y,map),2);
    if (!nearby) continue;
    placeToken(battle,actor,nearby.x,nearby.y,map);
    for (const body of battle.actors.filter(entry=>entry.carriedBy===actor.id || entry.draggedBy===actor.id)) {
      Object.assign(body,nearby);
    }
  }
  return commitRoomState(next,map,battle,next.alignment);
}

export function upgradeUndermountainOpening(state) {
  const oldMap=state?.currentMap, oldBattle=state?.battle;
  if (!oldBattle || oldBattle.movement || oldBattle.classReaction) return state;
  if (isDungeonOpening(oldMap)) {
    // The excavation revision changes only geometry and keeps the active turn ledger.
    const canUpdateLayout=!oldBattle.round || oldMap.layoutVersion>=5;
    if (canUpdateLayout && (oldMap.layoutVersion ?? 0)<undermountainMap.layoutVersion) return updateOpeningLayout(state);
    const map=canUpdateLayout ? refreshUndermountainRooms(oldMap) : oldMap;
    const wallData=alignDungeonSecretDoorPins(cleanDungeonDoors(oldBattle.wallData));
    if (wallData===oldBattle.wallData && map===oldMap) return state;
    const battle=wallData===oldBattle.wallData ? oldBattle :
      {...oldBattle,wallData,wallRevision:(oldBattle.wallRevision ?? 0)+1};
    return commitRoomState(state,map,battle,state.alignment);
  }
  if (!isLegacyEntryWell(oldMap)) {
    const saved=state.world?.maps?.[DUNGEON_LEVEL], environment=saved?.environment;
    const wallData=alignDungeonSecretDoorPins(cleanDungeonDoors(environment?.wallData));
    const mapWalls=alignDungeonSecretDoorPins(saved?.map?.wallData);
    if (wallData===environment?.wallData && mapWalls===saved?.map?.wallData) return state;
    const repaired={...saved};
    if (mapWalls!==saved.map?.wallData) repaired.map={...saved.map,wallData:mapWalls};
    if (wallData!==environment?.wallData) repaired.environment={...environment,wallData,wallRevision:(environment.wallRevision ?? 0)+1};
    return {...state,world:{...state.world,maps:{...state.world.maps,[DUNGEON_LEVEL]:repaired}}};
  }
  if (oldBattle.round || oldBattle.spellZones?.length) return state;
  const next=normalizeRoomState(structuredClone(state),oldMap), battle=next.battle;
  const map=structuredClone(undermountainMap);
  battle.actors=battle.actors.map(actor=>(actor.sceneKey ?? oldMap.key)===oldMap.key
    ? {...shiftedSquare(actor),sceneKey:map.key} : actor);
  battle.features=battle.features?.map(feature=>({...shiftedSquare(feature),anchor:shiftedSquare(feature.anchor)}));
  battle.markers=battle.markers?.map(shiftedSquare);
  battle.terrain=Object.fromEntries(Object.entries(battle.terrain).map(([key,value])=>{
    const [x,y]=key.split(":").map(Number);
    return [(x+wellOffset.x)+":"+(y+wellOffset.y),value];
  }));
  battle.fogMemory=moveWellFog(battle.fogMemory,battle.explored,oldMap);
  if (battle.fogMemoryByActor) {
    for (const [id,memory] of Object.entries(battle.fogMemoryByActor)) {
      const moved=moveWellFog(memory,undefined,oldMap);
      if (moved) battle.fogMemoryByActor[id]=moved;
      else delete battle.fogMemoryByActor[id];
    }
  }
  for (const field of ["explored","wallData","wallRevision","gridManual","alignedGrid","artworkFit","templateArtworkId"]) delete battle[field];
  if (battle.sceneProps?.[oldMap.key]) {
    battle.sceneProps[map.key]=battle.sceneProps[oldMap.key];
    delete battle.sceneProps[oldMap.key];
  }
  const oldDiscovery=oldMap.key+":"+WELL_AREA;
  for (const discovery of battle.story?.discoveries ?? []) {
    if (discovery.key===oldDiscovery) {
      discovery.key=map.key+":"+WELL_AREA;
      discovery.map=map.title;
    }
  }
  delete next.world.maps[oldMap.key];
  seedUndermountainSentries(battle,map);
  battle.sceneReady=true;
  return commitRoomState(next,map,battle);
}

export function refreshUndermountainScenery(state, {template, updatedAt}) {
  const map = state.currentMap, previous = state.battle;
  if (!isDungeonOpening(map) || !previous.sceneReady || previous.round || previous.movement || previous.classReaction ||
      !template || !(updatedAt > (previous._wdmmTemplateUpdatedAt ?? 0))) return state;
  const battle = {...previous, _wdmmTemplateUpdatedAt:updatedAt};
  if (template.wallData) {
    const currentDoors = new Map((previous.wallData ?? map.wallData)?.doors?.map(door => [door.id, door]));
    let walls = cleanDungeonDoors(structuredClone(template.wallData));
    if (map.layoutVersion>=5) walls=alignDungeonSecretDoorPins(walls,{fillMissing:true});
    if (map.layoutVersion>=6) refreshExcavationWalls(walls);
    for (const door of walls.doors ?? []) {
      const current = currentDoors.get(door.id);
      if (current?.state === "open" && door.state === "closed" && segKey(current) === segKey(door)) door.state = "open";
    }
    battle.wallData = {...walls, manual:true};
    battle.wallRevision = (previous.wallRevision ?? 0) + 1;
  }
  if (template.elevation) {
    battle.ceilingFt = template.elevation.ceilingFt;
    battle.ceilingChosen = Boolean(template.elevation.chosen);
    battle.regionCeilings = {...template.elevation.regions};
  }
  if (state.artworkMapKey !== map.key) {
    if (template.grid?.artworkFit) battle.artworkFit = structuredClone(template.grid.artworkFit);
    else delete battle.artworkFit;
  }
  if (template.grid?.gridOverlay != null) battle.gridOverlay = template.grid.gridOverlay;
  const alignment = template.grid?.gridManual ?? template.grid?.alignment;
  if (validUndermountainAlignment(alignment)) battle.gridManual = structuredClone(alignment);
  else delete battle.gridManual;
  if (template.artworkId) battle.templateArtworkId = template.artworkId;
  else delete battle.templateArtworkId;
  return commitRoomState(state,map,battle,state.alignment);
}

// Every write uses the revision we read. Recompute on a newer snapshot rather
// than writing a migration over another player's move, roll, or edit.
export async function upgradeOpenedRoom(snapshot, write, isCurrent = () => true, loadTemplate) {
  let latest = snapshot;
  let scenery;
  for (let attempt = 0; attempt < 2 && isCurrent(); attempt++) {
    try {
      let state = upgradeUndermountainOpening(upgradeRoomState(latest.state, latest.map, {hasArtwork:latest.hasArtwork}));
      if (loadTemplate && isDungeonOpening(state.currentMap)) {
        scenery ??= loadTemplate(state.currentMap);
        const entry = await scenery;
        if (entry) state = refreshUndermountainScenery(state, entry);
      }
      if (isDungeonOpening(state.currentMap) && state.battle.sceneReady &&
          !(state.battle.wdmmPopulationVersion>=state.currentMap.roomContentVersion) &&
          !state.battle.round && !state.battle.movement && !state.battle.classReaction) {
        const draft=structuredClone(state.battle);
        if (await populateUndermountainLevel(state.currentMap,draft)) {
          runAdventureHooks('ready',draft,state.currentMap);
          state=commitRoomState(state,state.currentMap,draft,state.alignment);
        }
      }
      if (!isCurrent()) return latest;
      if (state === latest.state) return latest;
      const result = await write(latest.revision, state);
      if (!result.state) return {...latest, map:state.currentMap ?? latest.map, state, revision:result.revision};
      latest = {...latest, ...result};
    } catch (error) {
      if (error.status === 404) throw error;
      // The supported runtime can still open a save when the upgrade write fails.
      return latest;
    }
  }
  return latest;
}
