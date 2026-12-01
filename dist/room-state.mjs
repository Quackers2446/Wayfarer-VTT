<<<<<<< Updated upstream
import {gridGeometry} from './map-grid.mjs';
import {newBattle,canStand} from './combat.mjs';
=======
import {cellAt, gridGeometry} from './map-grid.mjs';
import {canStand, placeToken} from './combat.mjs';
>>>>>>> Stashed changes
import {startingRegion,regionCells} from './encounters.mjs';

// One canonical battle/character ledger belongs to a room. Scenes contain only
// physical map data; they never contain another battle, party, XP or inventory.
<<<<<<< Updated upstream
export const sceneFields=['terrain','markers','features','wallData','wallRevision','fogMemory','fogMemoryByActor','explored','alignedGrid','gridManual','gridOverlay','gridSquareFt','artworkFit','sceneReady','worldLootVersion','spellZones','showDmArtwork'];
=======
export const sceneFields=['terrain','markers','features','wallData','wallRevision','fogEnabled','fogSettings','fogCleared','fogMemory','fogMemoryByActor','explored','alignedGrid','gridManual','gridOverlay','gridSquareFt','artworkFit','sceneReady','worldLootVersion','spellZones','showDmArtwork','ceilingFt','regionCeilings','templateArtworkId','_ypFloorKey','_ypTemplateUpdatedAt','_ypTavernRevision'];
>>>>>>> Stashed changes
const clone=value=>structuredClone(value);
const savedMap=map=>({...map,regions:map.regions.map(region=>({...region,entry:region.entry?{name:region.entry.name,entries:(region.entry.entries??[]).filter(entry=>entry?.type==='insetReadaloud')}:undefined}))});
export function roomMapChoices(state,available=[]){
  const choices=new Map();
  for(const entry of [...available,state.currentMap,...Object.values(state.world?.maps??{}).map(scene=>scene.map)])
    if(entry?.module===state.currentMap?.module && !choices.has(entry.key))choices.set(entry.key,entry);
  const list=[...choices.values()],paired=new Set(list.filter(m=>m.playerAsset).map(m=>m.playerAsset));
  return list.filter(m=>(m.playerAsset||!paired.has(m.asset))&&m.title!=='Player Version');
}
const scenery=battle=>Object.fromEntries(sceneFields.filter(key=>battle[key]!==undefined).map(key=>[key,clone(battle[key])]));
const positions=battle=>Object.fromEntries(battle.actors.filter(actor=>actor.side==='party').map(actor=>[actor.id,{x:actor.x,y:actor.y}]));
export function commitRoomState(previous,map,battle,alignment=null){
 const state={...previous},oldKey=previous?.currentMap?.key ?? map.key;
 const elsewhere=(previous?.battle?.actors ?? []).filter(actor=>actor.side!=='party' && (actor.sceneKey ?? oldKey)!==map.key);
 state.battle={...battle,actors:[...battle.actors.filter(actor=>actor.side==='party'),...elsewhere,...battle.actors.filter(actor=>actor.side!=='party').map(actor=>({...actor,sceneKey:map.key}))]};
 state.currentMap=map;state.alignment=alignment;
 state.world={version:1,maps:{...previous?.world?.maps,[map.key]:{map:savedMap(map),partyPositions:positions(battle),alignment}}};
 return state;
}
export function roomBattle(state,map=state.currentMap){
 const key=map.key;
 return {...state.battle,actors:state.battle.actors.filter(actor=>actor.side==='party'||(actor.sceneKey ?? key)===key)};
}
export function normalizeRoomState(state,map){
 if(state.world?.version===1 && state.currentMap)return state;
 return commitRoomState(state,map,state.battle,state.alignment ?? null);
}
export function travelRoom(state,nextMap){
 state=normalizeRoomState(state,state.currentMap ?? nextMap);
 if(state.currentMap.module!==nextMap.module)throw Error('Choose a map from this room’s adventure.');
 if(state.currentMap.key===nextMap.key)return clone(state);
 if(state.battle.round || state.battle.movement || state.battle.classReaction)throw Error('Finish combat and pending reactions before changing maps.');
 const next=clone(state),scene=next.world.maps[nextMap.key];
 next.world.maps[state.currentMap.key].environment=scenery(state.battle);
 for(const field of sceneFields)delete next.battle[field];
 Object.assign(next.battle,{terrain:{},markers:[],features:[]},scene?.environment ?? {});
 if(nextMap.sourceGrid){
  const squareFt=next.battle.gridSquareFt ?? null;
  nextMap={...nextMap,...gridGeometry(nextMap,scene?.alignment ?? nextMap.sourceGrid, squareFt)};
 }
 next.currentMap=clone(nextMap);next.alignment=scene?.alignment ?? null;
 const active=roomBattle(next),party=active.actors.filter(actor=>actor.side==='party');
 const attached=new Set(party.flatMap(actor=>[actor.carrying,actor.dragging]).filter(Boolean));
 // Carried/dragged creatures travel with their mover rather than remaining on the old map.
 for(const body of next.battle.actors)if(attached.has(body.id)){body.sceneKey=nextMap.key;if(!active.actors.some(actor=>actor.id===body.id))active.actors.push(body);}
 for(const actor of party){actor.x=null;actor.y=null;}
 const entrance=startingRegion(nextMap),candidates=entrance?regionCells(nextMap,entrance):Array.from({length:nextMap.cols*nextMap.rows},(_,i)=>({x:i%nextMap.cols,y:Math.floor(i/nextMap.cols)}));
<<<<<<< Updated upstream
 for(const actor of party){
  const remembered=scene?.partyPositions?.[actor.id],cell=[...(remembered?.x!=null?[remembered]:[]),...candidates].find(cell=>canStand(active,actor,cell.x,cell.y,nextMap));
=======
 const arrival=defaultSpawn(active);
 const entranceCenter=entrance && cellAt(nextMap,
  entrance.points.reduce((sum,[x])=>sum+x,0)/entrance.points.length,
  entrance.points.reduce((sum,[,y])=>sum+y,0)/entrance.points.length);
 for(const actor of party){
  const remembered=scene?.partyPositions?.[actor.id];
  const stand=({x,y})=>canStand(active,actor,x,y,nextMap);
  const cell=(remembered?.x!=null && remembered.y!=null && stand(remembered) ? remembered : null)
   ?? cellsNearSpawn(arrival,nextMap,stand)
   ?? candidates.find(stand)
   ?? cellsNearSpawn(entranceCenter,nextMap,stand);
>>>>>>> Stashed changes
  if(!cell)throw Error('There is no open arrival space for the party on this map.');
  actor.x=cell.x;actor.y=cell.y;
  const body=active.actors.find(body=>body.id===actor.carrying||body.id===actor.dragging);if(body){body.x=actor.x;body.y=actor.y;}
 }
 active.spellZones=(active.spellZones??[]).filter(zone=>{if(zone.custom){if(zone.expires!=null&&zone.expires<=(active.elapsed??0))return false;if(zone.concentration===false)return true;return active.actors.find(actor=>actor.id===zone.caster)?.concentration?.name===zone.name;}return !zone.caster || active.actors.find(actor=>actor.id===zone.caster)?.concentration;});
 return commitRoomState(next,nextMap,active,next.alignment);
}
