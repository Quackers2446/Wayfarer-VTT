// A room that will not hold still: in some fights a third of the floor lights up, and the round after, it erupts.
// Standing in one place is the losing move. Friend and foe alike are caught, so the fight keeps moving.
import {scheduleHazardTelegraph} from './adventure-triggers.mjs';
import {actorIsUp,log,occupies} from './combat.mjs';
import {tell} from './delve-scenes.mjs';

import {SURGES} from './dungeon-surges.mjs';

const levelOf=floor=>Math.max(1,...(floor.chests??[]).map(chest=>chest.level??1));
const stampOf=battle=>(battle.combatId??'')+':'+battle.round;

/** Whether this room has both sides of the fight in it. A room the fight has not reached stays still. */
const busy=(battle,map,room)=>{
  const inside=side=>battle.actors.some(actor=>actor.side===side&&actorIsUp(actor)&&occupies(actor)&&battle.order?.includes(actor.id)&&
    (actor.sceneKey??map.key)===map.key&&map.pixel.area[actor.y]?.[actor.x]===room);
  return inside('hostile')&&inside('party');
};

/**
 * At the top of each round, light up the next patch of every restless room with a fight in it. It erupts at the
 * top of the round after, so everyone has a whole round to get out of the way.
 */
export function runSurges(battle,map){
  const floor=map?.pixel;
  if(!battle.round||!floor?.surges?.length)return;
  const seen=battle.surgeRounds??={};
  for(const surge of floor.surges){
    if(seen[surge.room]===stampOf(battle)||!busy(battle,map,surge.room))continue;
    seen[surge.room]=stampOf(battle);
    const kind=SURGES[floor.theme],patch=surge.patches[(battle.round-1)%surge.patches.length],[x,y]=patch[0].split(':').map(Number);
    const level=levelOf(floor),dc=level>=5?14:12,dice=level>=5?'4d6':'2d6';
    scheduleHazardTelegraph(battle,{
      id:'surge:'+floor.id+':'+surge.room+':'+battle.round,name:kind.name,cells:patch,tint:kind.tint,
      resolveRound:battle.round+1,resolveTurn:0,sceneKey:map.key,origin:{x,y},dc,
      effects:[{kind:'damage',save:'dex',onSave:'half',damage:[{formula:dice,type:kind.type}],
        ...(kind.condition&&{condition:kind.condition,conditionDuration:10})}],
    });
    // The first time, say it where everyone will see it; after that the glow and the log are enough.
    if(!battle.surgeTold?.[floor.theme]){
      (battle.surgeTold??={})[floor.theme]=true;
      tell(battle,kind.name+': move!',kind.verb[0].toUpperCase()+kind.verb.slice(1)+' on the glowing squares at the start of next round, and it does not care who is standing there, friend or foe. Get off those squares.');
    }else log(battle,'The floor glows: '+kind.verb+' there next round.');
  }
}
