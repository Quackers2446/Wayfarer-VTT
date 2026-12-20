// What a delve's monsters are doing when the party arrives, told once as the fight in their room starts.
import {log} from './combat.mjs';

/** Something for every player to read across the top of the screen, once. */
export function tell(battle,name,text){
  log(battle,text);
  (battle.delveNews??=[]).push({name,text});
}

/** The fight is on: say what these were busy with, and they are no longer off their guard. */
export function caughtAt(battle,map,participants){
  for(const actor of battle.actors){
    if(!participants.has(actor.id))continue;
    delete actor.offGuard;
    const room=actor.origin?.split('-room-')[1],line=map.pixel?.scenes?.[room];
    if(!line||battle.delveScenes?.[room])continue;
    (battle.delveScenes??={})[room]=true;
    tell(battle,'You walk in on them',line);
  }
}
