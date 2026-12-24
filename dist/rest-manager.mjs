import {adventureScene} from './adventure-library/index.mjs';
import {cellCenter} from './map-grid.mjs';
import {regionAt} from './encounters.mjs';
import {doorAdjacentCells, doorBlocksMovement, doorWithinReach, getWallData} from './map-walls.mjs';
import {actorIsUp, incapacitated, log, occupies} from './combat.mjs';
import {actorPartyId, isPlayerCharacter} from './parties.mjs';
import {partyShelter} from './camp-shelter.mjs';

export const campKey = (map, actor) => map.key + ':' + actorPartyId(actor);
export const restDuration = long => long ? 8 * 3600 : 3600;

export function interruptedCamp(battle,map,leader) {
  const camp=leader?.side==='party' && battle.rest?.camps?.[campKey(map,leader)];
  if (!camp || typeof camp.long!=='boolean' || ![camp.x,camp.y].every(Number.isInteger) || !Number.isFinite(camp.progress)) return null;
  const duration=restDuration(camp.long);
  const progress=Math.min(duration,Math.max(0,camp.progress));
  return {...camp,progress,remaining:duration-progress,atCamp:leader.x===camp.x && leader.y===camp.y};
}
export const campMembers = (battle, map, leader) => battle.actors.filter(actor =>
  isPlayerCharacter(actor) && !actor.dead && occupies(actor) && actorPartyId(actor) === actorPartyId(leader) &&
  (actor.sceneKey ?? map.key) === map.key);
export const canWatch = actor => actorIsUp(actor) && !incapacitated(actor);
export const campShelter = (battle,map,leader) => leader && partyShelter(battle,map,campMembers(battle,map,leader));
export const rationCount = actor => (actor.items ?? []).filter(row => /^rations(?:\b|$)/i.test(row.name))
  .reduce((total, row) => total + (row.quantity ?? 1), 0);

function roomCampDoors(battle, map, actor) {
  if (!actor || !occupies(actor)) return [];
  const room = regionAt(map, ...cellCenter(map, actor));
  return (getWallData(map, battle)?.doors ?? []).filter(door => door.state !== 'window' && door.state !== 'secret' &&
    (!room || doorAdjacentCells(door).some(cell =>
      regionAt(map, ...cellCenter(map, cell))?.id === room.id)));
}

export const adjacentCampDoors = (battle,map,actor) => roomCampDoors(battle,map,actor).filter(door=>doorWithinReach(actor,door,5));

export function sceneRestStatus(battle, map, actor) {
  const blueprint = adventureScene(map);
  const delve = map.module==='Delve' && map.pixel?.theme;
  const policy = blueprint?.restPolicy ?? map?.restPolicy ?? (delve ? 'securedRequired' : map.module === 'YPHub' || map.module === 'training' ? 'safe' : 'legacy');
  const spots = blueprint?.restSpots ?? map?.restSpots ?? [];
  if (policy === 'forbidden') return {policy, blocked:'Resting is forbidden in this area.'};
  if (policy === 'safe') return {policy, safe:true, reason:'This area is safe to rest in.'};
  const shelter=campShelter(battle,map,actor);
  const sheltered=shelter && {shelter,reason:'Tiny Hut protects recovery. Wanderers may be waiting when the party leaves.'};
  if (policy === 'legacy') return {policy,...sheltered};
  const room = actor && occupies(actor) && map.regions && regionAt(map, ...cellCenter(map, actor));
  // An open floor has no doors to bar; its camp and shrine are safe ground instead.
  if (delve && map.pixel.rooms?.some(entry=>(entry.type==='shrine'||entry.safe) && 'room-'+entry.index===room?.id) &&
      campMembers(battle,map,actor).every(member=>regionAt(map,...cellCenter(map,member))?.id===room.id)) {
    return {policy,shelter,safe:true,reason:'This ground is safe for a short rest.'};
  }
  if (room && spots.includes(room.id)) return {policy,shelter,safe:true,reason:'The party is at an authored safe resting spot.'};
  const doors=adjacentCampDoors(battle,map,actor);
  const campDoors=delve && room ? roomCampDoors(battle,map,actor) : doors;
  const secured = campDoors.length > 0 && campDoors.every(door => doorBlocksMovement(door) &&
    battle.rest?.barricades?.[campKey(map, actor)]?.includes(door.id));
  if(shelter&&!secured)return {policy,...sheltered};
  return {policy,shelter,safe:secured,doors,reason:secured ? 'The camp doors are barricaded.' : 'This camp is unsecured. A wandering encounter can interrupt recovery.'};
}

export function toggleBarricade(battle, map, actor, doorId) {
  if (!canWatch(actor) || battle.round || battle.movement || battle.classReaction) throw Error('A conscious character can barricade doors out of combat.');
  const door = adjacentCampDoors(battle, map, actor).find(entry => entry.id === doorId);
  if (!door || !doorBlocksMovement(door)) throw Error('Stand next to a closed door to barricade it.');
  battle.rest ??= {};
  const barricades = battle.rest.barricades ??= {};
  const key = campKey(map, actor);
  const current = barricades[key] ?? [];
  const remove = current.includes(doorId);
  barricades[key] = remove ? current.filter(id => id !== doorId) : [...current, doorId];
  log(battle, actor.name + (remove ? ' removes the barricade from ' : ' barricades ') + (door.label || 'the door') + '.');
}

export function unbarDoor(battle, map, doorId) {
  for (const [key, ids] of Object.entries(battle.rest?.barricades ?? {})) {
    if (key.startsWith(map.key + ':')) battle.rest.barricades[key] = ids.filter(id => id !== doorId);
  }
}

export function campDoorBarricaded(battle,map,doorId) {
  return Object.entries(battle.rest?.barricades ?? {}).some(([key,ids])=>key.startsWith(map.key+':') && ids.includes(doorId));
}

export function setCampRations(battle, actor) {
  const ration = actor.items?.find(row => /^rations(?:\b|$)/i.test(row.name) && (row.quantity ?? 1) > 0);
  if (!ration) throw Error(actor.name + ' needs a ration.');
  ration.quantity = (ration.quantity ?? 1) - 1;
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
  log(battle, actor.name + ' spends a ration at camp.');
}
