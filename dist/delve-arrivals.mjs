import {actorIsUp,canStand,log} from './combat.mjs';
import {freshRoomVitals} from './character-sync.mjs';
import {recordDelveArrival} from './delve-result.mjs';
import {DRIFTWOOD,delvePartyMembers} from './hub-expeditions.mjs';
import {gatherScene} from './delve-sites.mjs';
import {characterSheetEditors,characterSheetOwner,removedFromDelve} from './parties.mjs';

/** Add only the player's travelers who were left behind at departure. */
export function addDelveArrivals(battle,map,hub,plan,controller,hubFocus) {
  const members=delvePartyMembers(hub.actors,plan.partyIds[0]).filter(actor=>
    hub.controllers?.[actor.id]===controller && plan.staying?.includes(actor.id) &&
    !removedFromDelve(battle,actor.id) && !battle.actors.some(current=>current.id===actor.id));
  if (members.some(actor=>!actorIsUp(actor) || (actor.sceneKey ?? hubFocus)!==gatherScene(plan.site,DRIFTWOOD))) {
    throw Error('Bring your conscious character to '+(plan.site?'the way down':'Driftwood')+' before joining the delve.');
  }
  const entrance=map.pixel?.rooms?.[0];
  const cells=(map.pixel?.start ?? []).map(([x,y])=>({x,y}));
  if (entrance) for(let y=entrance.z;y<entrance.z+entrance.d;y++) for(let x=entrance.x;x<entrance.x+entrance.w;x++) {
    cells.push({x,y});
  }
  for (const member of members) {
    const actor=freshRoomVitals(structuredClone(member),{preserveHealth:true,preserveResources:true});
    for (const key of ['altitudeFt','absoluteAltitudeFt','onDeck','carriedBy','draggedBy','carrying','dragging','campRecovery']) delete actor[key];
    const cell=cells.find(({x,y})=>canStand(battle,actor,x,y,map));
    if (!cell) throw Error('Make room at the delve entrance before joining.');
    Object.assign(actor,cell,{sceneKey:map.key});
    battle.actors.push(actor);
    (battle.controllers??={})[actor.id]=controller;
    (battle.sheetOwners??={})[actor.id]=characterSheetOwner(hub,actor.id) ?? controller;
    const editors=characterSheetEditors(hub,actor.id);
    if (editors.length) (battle.sheetEditors??={})[actor.id]=[...editors];
    if (hub.sheets?.[actor.id]) (battle.sheets??={})[actor.id]=structuredClone(hub.sheets[actor.id]);
    recordDelveArrival(battle,actor);
    log(battle,actor.name+' catches up at the delve entrance.');
  }
  return members.length;
}
