// What a delve's monsters are doing when the party arrives, told once as the fight in their room starts.
import {actorIsUp,log,occupies} from './combat.mjs';

export function delveRoomInside(map,actor) {
  const floor=map?.pixel;
  if(!floor||!actorIsUp(actor)||!occupies(actor)||(actor.sceneKey??map.key)!==map.key)return null;
  const {x,y}=actor;
  const room=floor.area?.[y]?.[x];
  if(!Number.isInteger(room)||room<0||floor.grid?.[y]?.[x]==='D'||
     floor.doors?.some(door=>door.cells?.some(cell=>cell.x===x&&cell.z===y)))return null;
  return room;
}

/** Something for every player to read across the top of the screen, once. */
export function tell(battle,name,text){
  log(battle,text);
  (battle.delveNews??=[]).push({name,text});
}

/** The fight is on: say what these were busy with, and they are no longer off their guard. */
export function caughtAt(battle,map,participants){
  for(const actor of battle.actors){
    if(participants.has(actor.id))delete actor.offGuard;
  }
  for(const actor of battle.actors) if(actor.side==='party'&&participants.has(actor.id)) tellDelveRoom(battle,map,actor);
}

export function tellDelveRoom(battle,map,actor) {
  if(actor.side!=='party'||actor.summoner)return;
  const room=delveRoomInside(map,actor),line=map.pixel?.scenes?.[room];
  if(!line||battle.delveScenes?.[room]||!battle.actors.some(foe=>foe.side==='hostile'&&actorIsUp(foe)&&
    foe.origin===map.pixel.theme+'-room-'+room&&delveRoomInside(map,foe)===room))return;
  (battle.delveScenes??={})[room]=true;
  tell(battle,map.pixel.rooms?.[room]?.type==='puzzle'?'Tread softly':'You walk in on them',line);
}
