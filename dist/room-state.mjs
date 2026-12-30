import {isWild} from './delve-sites.mjs';
import {driftwoodMap,hubName} from './driftwood-tavern.mjs';
import {bindAdventureBoard} from './adventure-triggers.mjs';
import {cellAt, gridGeometry} from './map-grid.mjs';
import {canStand, placeToken} from './combat.mjs';
import {companionInitiativeOwner} from './class-companions.mjs';
import {startingRegion,regionCells,ypHubMaps} from './encounters.mjs';
import {cellsNearSpawn, defaultSpawn} from './spawn-points.mjs';
import {alignUndermountainGrid,isDungeonOpening,validUndermountainAlignment} from './adventure-library/wdmm/dungeon-level.mjs';

// One canonical battle/character ledger belongs to a room. Scenes contain only
// physical map data; they never contain another battle, party, XP or inventory.
export const sceneFields=['terrain','markers','features','wallData','wallRevision','fogEnabled','fogSettings','fogCleared','fogDefaultApplied','fogMemory','fogMemoryByActor','explored','alignedGrid','gridManual','gridOverlay','gridSquareFt','artworkFit','sceneReady','worldLootVersion','spellZones','showDmArtwork','ceilingFt','ceilingChosen','regionCeilings','templateArtworkId','_ypFloorKey','_ypTemplateUpdatedAt','_ypTavernRevision','_wdmmTemplateUpdatedAt','wdmmPopulationVersion','delveFixtures','delveQuest','delveRoad','broken','raisedClimbs','lit','kicked','weather'];
const clone=value=>structuredClone(value);
function setActorFloor(actor,sceneKey) {
 if(actor.sceneKey!==sceneKey && actor.conditions?.some(effect=>effect.name==='Hidden' && Number.isFinite(effect.stealth))) {
  actor.conditions=actor.conditions.filter(effect=>effect.name!=='Hidden' || !Number.isFinite(effect.stealth));
 }
 actor.sceneKey=sceneKey;
}
const savedMap=map=>({...map,regions:map.regions.map(region=>({...region,entry:region.entry?{name:region.entry.name,entries:(region.entry.entries??[]).filter(entry=>entry?.type==='insetReadaloud')}:undefined}))});
export function roomMapChoices(state,available=[]){
  const choices=new Map();
  for(const entry of [...available,state.currentMap,...Object.values(state.world?.maps??{}).map(scene=>scene.map)])
    if(entry?.module===state.currentMap?.module && !choices.has(entry.key))choices.set(entry.key,entry);
  const list=[...choices.values()],paired=new Set(list.filter(m=>m.playerAsset).map(m=>m.playerAsset));
  return list.filter(m=>(m.playerAsset||!paired.has(m.asset))&&m.title!=='Player Version');
}
const scenery=battle=>Object.fromEntries(sceneFields.filter(key=>battle[key]!==undefined).map(key=>[key,clone(battle[key])]));
/**
 * The open country's ground and walls are the same in every room and laid again on arrival, so a floor nobody
 * is looking at does not carry them: they are a large part of what a room may weigh.
 */
const shelved=(environment,key)=>{
  if(!isWild(key))return environment;
  const {terrain,wallData,...rest}=environment;
  return {...rest,terrain:{}};
};
const positions=(battle,key)=>Object.fromEntries(battle.actors.filter(actor=>actor.side==='party' && (actor.sceneKey??key)===key).map(actor=>[actor.id,{x:actor.x,y:actor.y}]));

// The active floor already has its map and scenery in currentMap and battle.
// Other floors keep their own full records so returning restores their exact state.
export function compactRoomSnapshot(state){
  const map=state?.currentMap;
  if (!map?.key || !state.battle) return state;
  const scene=state.world?.maps?.[map.key];
  if (!scene?.environment && !scene?.map) return state;
  const same=(a,b)=>a===b || JSON.stringify(a)===JSON.stringify(b);
  const compact={...scene};
  if (scene.map && same(scene.map,savedMap(map))) delete compact.map;
  if (scene.environment && Object.entries(scene.environment).every(([key,value])=>sceneFields.includes(key) && same(value,state.battle[key]))) {
    delete compact.environment;
  }
  if (compact.map===scene.map && compact.environment===scene.environment) return state;
  return {...state,world:{...state.world,maps:{...state.world.maps,[map.key]:compact}}};
}

function ensureWorldMap(state,map,alignment=null){
  state.world??={version:1,maps:{}};
  const existing=state.world.maps[map.key];
  state.world.maps[map.key]={
    map:savedMap(map),
    partyPositions:existing?.partyPositions ?? {},
    alignment:alignment ?? existing?.alignment ?? null,
    environment:existing?.environment,
  };
  return state.world.maps[map.key];
}

/**
 * An area of the open country with nobody in it need not carry its plan at all: it is the same in every room,
 * and is put back when somebody walks there. Its chests and what was done there stay.
 */
const unload=state=>{
  for(const [key,scene] of Object.entries(state.world?.maps??{})){
    // A painted dungeon is the same: whoever can walk the party back to it has its file.
    const painted=key.startsWith('custom-');
    if(!scene.map||!(isWild(key)||painted)||key===state.currentMap?.key)continue;
    if(state.battle.actors.some(actor=>actor.side==='party'&&(actor.sceneKey??state.currentMap?.key)===key))continue;
    const {map:plan,...rest}=scene;
    // Its walls only need keeping once a door has been opened or a wall broken.
    if(painted&&rest.environment?.wallData&&JSON.stringify(rest.environment.wallData)===JSON.stringify(plan.wallData)){
      const {wallData:_walls,...environment}=rest.environment;
      rest.environment=environment;
    }
    state.world.maps[key]=rest;
  }
  return state;
};
/** Actors present on a floor. Party members use sceneKey (defaulting to the floor key). */
export function actorsOnFloor(actors,mapKey,fallbackKey=mapKey){
  return actors.filter(actor=>(actor.sceneKey ?? (actor.side==='party' ? fallbackKey : mapKey))===mapKey);
}

export function commitRoomState(previous,map,battle,alignment=null){
 if(isDungeonOpening(map)){
  alignment=validUndermountainAlignment(battle.gridManual) ? battle.gridManual : null;
  map=alignUndermountainGrid(map,alignment);
 }
 const state={...previous},oldKey=previous?.currentMap?.key ?? map.key;
 const party=battle.actors.filter(actor=>actor.side==='party').map(actor=>({
  ...actor,
  sceneKey:actor.sceneKey ?? map.key,
 }));
 // Keep each NPC's sceneKey. Only default missing keys to this map (roomBattle-style commits).
 const presentNpc=battle.actors.filter(actor=>actor.side!=='party').map(actor=>({
  ...actor,
  sceneKey:actor.sceneKey ?? map.key,
 }));
 const presentIds=new Set([...party,...presentNpc].map(actor=>actor.id));
 if(map.module==='YPHub' && previous?.currentMap?.module==='YPHub' || map.module==='Bout'){
  party.push(...(previous.battle?.actors??[]).filter(actor=>actor.side==='party' && !presentIds.has(actor.id) && (actor.sceneKey??oldKey)!==map.key));
 }
 const elsewhere=(previous?.battle?.actors ?? []).filter(actor=>actor.side!=='party' && !presentIds.has(actor.id) && (actor.sceneKey ?? oldKey)!==map.key);
 state.battle={...battle,actors:[...party,...elsewhere,...presentNpc]};
 state.currentMap=map;state.alignment=alignment;
 state.world={version:1,maps:{...previous?.world?.maps}};
 const scene=ensureWorldMap(state,map,alignment);
 scene.map=savedMap(map);
 scene.partyPositions=positions(state.battle,map.key);
 scene.alignment=alignment;
 scene.environment=scenery(battle);
 state.world={version:1,maps:{...previous?.world?.maps,...state.world.maps,[map.key]:scene}};
 return unload(state);
}
/** Save a viewed hub floor without changing the room's default map. */
export function commitHubFloorState(previous,map,battle,alignment=null){
  if(previous.currentMap.key===map.key)return commitRoomState(previous,map,battle,alignment);
  const next=clone(previous),focusKey=next.currentMap.key;
  const local=battle.actors.map(actor=>({...clone(actor),sceneKey:actor.sceneKey??map.key}));
  const localIds=new Set(local.map(actor=>actor.id));
  // Scenery stays with the focus floor. Everything else is the live game, whole: laying it over the last
  // save would bring back whatever was finished and removed, such as a loot roll already paid out.
  next.battle={
    ...Object.fromEntries(Object.entries(next.battle).filter(([key])=>sceneFields.includes(key))),
    ...Object.fromEntries(Object.entries(battle).filter(([key])=>key!=='actors'&&!sceneFields.includes(key))),
    actors:[...next.battle.actors.filter(actor=>!localIds.has(actor.id)&&(actor.sceneKey??focusKey)!==map.key),...local],
  };
  const scene=ensureWorldMap(next,map,alignment);
  scene.alignment=alignment;
  scene.environment={...shelved(scenery(battle),map.key),_ypFloorKey:map.key};
  scene.partyPositions=positions(next.battle,map.key);
  return next;
}

export function roomBattle(state,map=state.currentMap){
 const key=map.key;
 const fallback=state.currentMap?.key ?? key;
 // Per-floor view: party and NPCs only appear on their sceneKey floor.
 const battle={...state.battle,actors:actorsOnFloor(state.battle.actors,key,fallback)};
 bindAdventureBoard(battle,map);
 return battle;
}
/** A saved room keeps its own copy of the tavern's plan: bring it up to the furniture the game has now. */
function refreshTavern(state){
  const stale=entry=>entry?.key===driftwoodMap.key && entry.pixel?.revision!==driftwoodMap.pixel.revision;
  if(stale(state.currentMap))state.currentMap=clone(driftwoodMap);
  for(const scene of Object.values(state.world?.maps??{}))if(stale(scene.map))scene.map=savedMap(clone(driftwoodMap));
  // The same for every area of the open country.
  for(const map of ypHubMaps.filter(isWild)){
    const old=entry=>entry?.key===map.key && entry.pixel?.revision!==map.pixel.revision;
    if(old(state.currentMap))state.currentMap=clone(map);
    for(const scene of Object.values(state.world?.maps??{}))if(old(scene.map))scene.map=savedMap(clone(map));
  }
}
export function normalizeRoomState(state,map){
 refreshTavern(state);
 if(state.world?.version===1 && state.currentMap){
  // Ensure party actors carry sceneKey for per-player floors.
  for(const actor of state.battle?.actors ?? []){
   if(actor.side==='party' && !actor.sceneKey)actor.sceneKey=state.currentMap.key;
  }
  return state;
 }
 return commitRoomState(state,map,state.battle,state.alignment ?? null);
}
function relocateParty(state,nextMap,{allowModuleChange=false}={}){
 state=normalizeRoomState(state,state.currentMap ?? nextMap);
 if(!allowModuleChange && state.currentMap.module!==nextMap.module)throw Error('Choose a map from this room’s adventure.');
 if(state.currentMap.key===nextMap.key)return clone(state);
 if(state.battle.round || state.battle.movement || state.battle.classReaction)throw Error('Finish combat and pending reactions before changing maps.');
 const next=clone(state),scene=next.world.maps[nextMap.key];
 const departing=ensureWorldMap(next,state.currentMap,state.alignment);
 departing.environment=shelved(scenery(state.battle),state.currentMap.key);
 for(const field of sceneFields)delete next.battle[field];
 // Template application flags and placement failures belong to the scene being left.
 delete next.battle._fromTemplate;
 delete next.battle.templateArtworkId;
 delete next.battle.unplacedScene;
 Object.assign(next.battle,{terrain:{},markers:[],features:[]},scene?.environment ?? {});
 if(nextMap.sourceGrid){
  const squareFt=next.battle.gridSquareFt ?? null;
  nextMap={...nextMap,...gridGeometry(nextMap,scene?.alignment ?? nextMap.sourceGrid, squareFt)};
 }
 if(isDungeonOpening(nextMap))nextMap=alignUndermountainGrid(nextMap,next.battle.gridManual);
 next.currentMap=clone(nextMap);next.alignment=scene?.alignment ?? null;
 // Hub floors keep the tavern name; same-adventure map hops keep the campaign room name.
 // Expeditions (allowModuleChange) rename to the destination map below.
 if(next.room && nextMap.module==='YPHub'){
  next.room={...next.room,name:hubName(nextMap),updatedAt:Date.now()};
 }
  if(allowModuleChange){
  // Fog is per-map. Prefer the destination scene’s saved setting; otherwise default on (hub included).
  if(scene?.environment && Object.prototype.hasOwnProperty.call(scene.environment,'fogEnabled'))next.battle.fogEnabled=scene.environment.fogEnabled;
  else next.battle.fogEnabled=true;
  const hub=nextMap.module==='YPHub';
  const sameAdventure=next.room?.adventure===nextMap.module;
  next.room={
   ...(next.room ?? {}),
   name:hub?hubName(nextMap):nextMap.title,
   adventure:nextMap.module,
   adventureName:hub?hubName(nextMap):(sameAdventure&&next.room?.adventureName?next.room.adventureName:nextMap.title),
   kind:hub?'hub':'campaign',
   updatedAt:Date.now(),
  };
 }
 for(const actor of next.battle.actors.filter(entry=>entry.side==='party')){actor.x=null;actor.y=null;setActorFloor(actor,nextMap.key);}
 const party=next.battle.actors.filter(actor=>actor.side==='party');
 const attached=new Set(party.flatMap(actor=>[actor.carrying,actor.dragging]).filter(Boolean));
 // Carried/dragged creatures travel with their mover rather than remaining on the old map.
 for(const body of next.battle.actors)if(attached.has(body.id))body.sceneKey=nextMap.key;
 const active=roomBattle(next,nextMap);
 const entrance=startingRegion(nextMap),candidates=entrance?regionCells(nextMap,entrance):Array.from({length:nextMap.cols*nextMap.rows},(_,i)=>({x:i%nextMap.cols,y:Math.floor(i/nextMap.cols)}));
 const arrival=defaultSpawn(active);
 const entranceCenter=entrance && cellAt(nextMap,
  entrance.points.reduce((sum,[x])=>sum+x,0)/entrance.points.length,
  entrance.points.reduce((sum,[,y])=>sum+y,0)/entrance.points.length);
 for(const actor of party){
  if (actor.pocketed || actor.dead && (companionInitiativeOwner(actor) || actor.summonOwnTurn)) continue;
  const remembered=scene?.partyPositions?.[actor.id];
  const stand=({x,y})=>canStand(active,actor,x,y,nextMap);
  const cell=(remembered?.x!=null && remembered.y!=null && stand(remembered) ? remembered : null)
   ?? cellsNearSpawn(arrival,nextMap,stand)
   ?? candidates.find(stand)
   ?? cellsNearSpawn(entranceCenter,nextMap,stand);
  if(!cell)throw Error('There is no open arrival space for the party on this map.');
  actor.x=cell.x;actor.y=cell.y;
  if(arrival)actor.spawnId=arrival.id;
  const body=active.actors.find(body=>body.id===actor.carrying||body.id===actor.dragging);if(body){body.x=actor.x;body.y=actor.y;}
 }
 active.spellZones=(active.spellZones??[]).filter(zone=>{if(zone.custom){if(zone.expires!=null&&zone.expires<=(active.elapsed??0))return false;if(zone.concentration===false)return true;return active.actors.find(actor=>actor.id===zone.caster)?.concentration?.name===zone.name;}return !zone.caster || active.actors.find(actor=>actor.id===zone.caster)?.concentration;});
 // commitRoomState merges party + elsewhere NPCs; pass full ledger with destination scenery.
 return commitRoomState(next,nextMap,{...active,actors:next.battle.actors},next.alignment);
}

/**
 * Move a single party actor to another floor in the same hub room.
 * Does not relocate other PCs and does not force every client's scene UI.
 * `currentMap` stays as the room default/focus; the actor's sceneKey is authoritative for views.
 */
export function travelActorFloor(state,actor,nextMap,landing=null){
 state=normalizeRoomState(state,state.currentMap ?? nextMap);
 if(!actor || actor.side!=='party')throw Error('Only a party member can change floors.');
 if(state.currentMap.module!==nextMap.module)throw Error('Choose a map from this room’s adventure.');
 if(state.battle.round || state.battle.movement || state.battle.classReaction)throw Error('Finish combat and pending reactions before changing floors.');
 const next=clone(state);
 const focusKey=next.currentMap.key;
 const fromKey=actor.sceneKey ?? focusKey;
 if(fromKey===nextMap.key){
  const body=next.battle.actors.find(entry=>entry.id===actor.id);
  if(body)body.sceneKey=nextMap.key;
  return next;
 }
 // Persist the live battle scenery onto the focus floor.
 const focusScene=ensureWorldMap(next,next.currentMap,next.alignment);
 focusScene.environment={...scenery(next.battle),_ypFloorKey:focusKey,sceneReady:true};
 focusScene.partyPositions=positions(next.battle,focusKey);

 const fromScene=ensureWorldMap(next,next.world.maps[fromKey]?.map ?? next.currentMap,next.world.maps[fromKey]?.alignment);
 if(fromKey===focusKey)fromScene.environment=focusScene.environment;
 fromScene.partyPositions={...fromScene.partyPositions};

 const destTemplate=next.world.maps[nextMap.key]?.map ?? nextMap;
 const destScene=ensureWorldMap(next,destTemplate,next.world.maps[nextMap.key]?.alignment);
 if(!next.world.maps[nextMap.key].map)destScene.map=savedMap(nextMap);

 const body=next.battle.actors.find(entry=>entry.id===actor.id);
 if(!body)throw Error('That character is not in this room.');
 const prior=Number.isInteger(body.x)&&Number.isInteger(body.y)?{x:body.x,y:body.y}:null;
 if(prior)fromScene.partyPositions[body.id]={x:prior.x,y:prior.y};

 setActorFloor(body,nextMap.key);
 body.x=null;body.y=null;
 delete body.spawnId;
 delete body.hubSitting;

 // Place using destination scenery + same-floor occupants only.
 const destEnv=destScene.environment ?? {};
 const floorActors=actorsOnFloor(next.battle.actors,nextMap.key,nextMap.key);
 const placeBattle={terrain:{},markers:[],...destEnv,actors:floorActors};
 const placeMap=nextMap.sourceGrid
  ? {...nextMap,...gridGeometry(nextMap,destScene.alignment ?? nextMap.sourceGrid, placeBattle.gridSquareFt ?? null)}
  : nextMap;
 const entrance=startingRegion(placeMap);
 const candidates=entrance?regionCells(placeMap,entrance):Array.from({length:placeMap.cols*placeMap.rows},(_,i)=>({x:i%placeMap.cols,y:Math.floor(i/placeMap.cols)}));
 const arrival=defaultSpawn(placeBattle);
 const remembered=destScene.partyPositions?.[body.id];
 const paired=landing?.id && destEnv.features?.find(feature=>feature.stairId===landing.id);
 const anchor=Number.isInteger(paired?.x)&&Number.isInteger(paired?.y) ? paired : landing ?? prior;
 const stand=({x,y})=>canStand(placeBattle,body,x,y,placeMap);
 const nearLanding=anchor?cellsNearSpawn(anchor,placeMap,stand,2):null;
 const nearSpawn=arrival?cellsNearSpawn(arrival,placeMap,stand):null;
 const options=landing?[anchor,nearLanding]:[anchor,nearLanding,nearSpawn,remembered,...candidates];
 const cell=options.find(spot=>spot?.x!=null&&stand(spot));
 if(!cell)throw Error(landing?'The far end of this stairway is blocked. Try a different staircase.':'There is no open arrival space on that floor.');
 placeToken(placeBattle,body,cell.x,cell.y,placeMap);
 if(arrival&&cell===nearSpawn)body.spawnId=arrival.id;
 for(const companion of next.battle.actors.filter(entry=>!entry.dead &&
    (companionInitiativeOwner(entry)===body.id || entry.summonOwnTurn && entry.summoner===body.id))){
  setActorFloor(companion,nextMap.key);
  companion.x=null;companion.y=null;
  delete fromScene.partyPositions[companion.id];
  if(companion.pocketed)continue;
  const spot=cellsNearSpawn(body,placeMap,({x,y})=>canStand(placeBattle,companion,x,y,placeMap),2);
  if(spot){
   placeToken(placeBattle,companion,spot.x,spot.y,placeMap);
   floorActors.push(companion);
   destScene.partyPositions[companion.id]=spot;
  }
 }
 const carried=next.battle.actors.find(entry=>entry.id===body.carrying||entry.id===body.dragging);
 if(carried){setActorFloor(carried,nextMap.key);carried.x=body.x;carried.y=body.y;}

 destScene.partyPositions={...destScene.partyPositions,[body.id]:{x:body.x,y:body.y}};
 // Keep room default/focus map; clients resolve scene UI from actor.sceneKey.
 focusScene.partyPositions=positions(next.battle,focusKey);
 return unload(next);
}

export function travelRoom(state,nextMap){
 const previous=state.currentMap;
 const next=relocateParty(state,nextMap,{allowModuleChange:false});
 if(previous?.module==='Delve'&&nextMap.module==='Delve'&&previous.key!==nextMap.key){
  delete next.world.maps[previous.key];
  next.battle.actors=next.battle.actors.filter(actor=>actor.sceneKey!==previous.key);
  for(const actor of next.battle.actors){
   delete actor.altitudeFt;
   delete actor.absoluteAltitudeFt;
   delete actor.onDeck;
  }
 }
 return next;
}
/** Cross-module travel for authored hub ↔ expedition transitions. Preserves the party ledger. */
export function travelExpedition(state,nextMap){
 return relocateParty(state,nextMap,{allowModuleChange:true});
}

/**
 * Hydrate a client-local battle for viewing `map`, pulling floor scenery from world.maps when
 * the viewer's floor differs from the room focus currentMap.
 */
export function hydrateFloorBattle(state,map){
 const key=map.key;
 const focus=state.currentMap?.key;
 const full=state.battle;
 const scene=state.world?.maps?.[key];
 const env=scene?.environment ?? {};
 // Prefer live battle fields when viewing the focus floor; otherwise use stored floor env.
 const base=key===focus ? full : {...full,...Object.fromEntries(sceneFields.map(field=>[field,undefined])),...env};
 return {...base,actors:actorsOnFloor(full.actors,key,focus ?? key)};
}

/**
 * Client battle for the map the local viewer is looking at.
 * Off-focus hub floors must clear missing scenery fields — otherwise 1st-floor fog walls /
 * exploration memory leak onto 2nd/3rd when those keys are absent from world.maps env.
 */
export function clientFloorBattle(state,map){
 const hydrated=hydrateFloorBattle(state,map);
 const focus=state.currentMap?.key;
 const offFocus=Boolean(map?.key && focus && map.key!==focus);
 const next=clone(hydrated);
 if(offFocus)for(const field of sceneFields)if(next[field]===undefined)delete next[field];
 if(!next.terrain)next.terrain={};
 if(!next.features)next.features=[];
 if(!next.markers)next.markers=[];
 if(map?.key)next._ypFloorKey=map.key;
 return next;
}

/** Resolve which map a client should show for a controlled/selected party actor. */
export function viewerFloorMap(state,actor,available=[]){
 // Those not fighting watch the bout.
 if(state.bout)return state.currentMap;
 const key=actor?.sceneKey ?? state.currentMap?.key;
 if(!key)return state.currentMap;
 if(state.currentMap?.key===key)return state.currentMap;
 const fromWorld=state.world?.maps?.[key]?.map;
 if(fromWorld)return fromWorld;
 const found=available.find(entry=>entry.key===key);
 return found ? clone(found) : state.currentMap;
}
