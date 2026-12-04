// Registered rules used by the Cragmaw blueprint. Geometry and tuning live in the library.
import {registerAdventureHandler} from './adventure-triggers.mjs';
import {importCragmawProgress} from './cragmaw-progress.mjs';
import {checkLookoutFlood, restoreFloodTerrain} from './cragmaw-flood.mjs';
import {checkWesternLedge, seedWesternPassage} from './western-passage.mjs';
import {kennelActions, runKennelAction, seedKennelWolves} from './kennel-wolves.mjs';
import {canRescue, rescueSildar} from './adventure-story.mjs';

registerAdventureHandler('cragmaw-progress',{
  ready:importCragmawProgress,
});
registerAdventureHandler('cragmaw-flood',{
  ready(battle,map,{reset}) {
    if (reset) restoreFloodTerrain(battle,map);
  },
  approach(battle,map,{actor,random}) {
    const result=checkLookoutFlood(battle,map,actor,random);
    return result && {kind:'flood',result};
  },
});
registerAdventureHandler('western-passage',{
  ready:(battle,map,options)=>seedWesternPassage(map,battle,options),
  step:(battle,map,{actor,random})=>checkWesternLedge(battle,map,actor,random),
});
registerAdventureHandler('kennel-wolves',{
  ready:(battle,map)=>seedKennelWolves(map,battle),
  actions:(battle,map,{actor})=>kennelActions(battle,map,actor),
  use:(battle,map,{actor,action,random})=>runKennelAction(action,battle,map,actor,random),
});
registerAdventureHandler('sildar',{
  actions(battle,map,{actor}) {
    return canRescue(battle,map,actor) ? [{id:'rescue-sildar',label:'Free Sildar'}] : null;
  },
  use(battle,map,{actor,action}) {
    if (action!=='rescue-sildar') return null;
    rescueSildar(battle,map,actor);
    return {status:'Sildar is free.'};
  },
});
