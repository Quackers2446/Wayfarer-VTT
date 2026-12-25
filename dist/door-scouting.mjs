import {actorIsUp,condition,d20,distanceFt,incapacitated,lineClear,log,occupies,removeCondition} from './combat.mjs';
import {withActionEvent} from './action-events.mjs';
import {doorSideAt,doorWithinReach,getWallData,linesIntersect} from './map-walls.mjs';
import {sameParty} from './parties.mjs';
import {enemySpotsExplorer,noticesEnemy} from './exploration.mjs';
import {observeExplorationStep,sentryVisualContact,usesAdventureStealth} from './stealth-engine.mjs';
import {sleeperDC,slumbers,wake} from './sleepers.mjs';
import {skillModifier} from './world-interactions.mjs';
import {hasPet} from './pets.mjs';

export const canListenAtDoor = door => ['closed','locked'].includes(door?.state);

const present = (actor,map) => actorIsUp(actor) && occupies(actor) && (actor.sceneKey ?? map.key)===map.key;
const crossesDoor = (door,from,to) => doorSideAt(door,from)!==doorSideAt(door,to) &&
  linesIntersect(from.x+.5,from.y+.5,to.x+.5,to.y+.5,door.x1,door.y1,door.x2,door.y2);

export function listenAtDoor(battle,map,actor,door,random=Math.random,onMovement) {
  if (battle.round || battle.movement || battle.classReaction) throw Error('Listen at a door outside combat.');
  if (!present(actor,map) || incapacitated(actor) || condition(actor,'Deafened')) throw Error('Choose a character who can listen.');
  if (!canListenAtDoor(door) || !doorWithinReach(actor,door,5)) throw Error('Stand beside a closed door to listen.');
  const wallData=getWallData(map,battle);
  // Test sound through this leaf. Other doors and the surrounding walls stay closed.
  const hearingBattle={...battle,wallData:{...wallData,doors:wallData.doors.map(entry=>
    entry.id===door.id ? {...entry,state:'open'} : entry)}};
  const stamp=map.key+'|'+door.id;
  const previous=actor.doorListening?.find(entry=>entry.door===stamp);
  const report = total => {
    const heard=battle.actors.filter(other=>other.side!=='party' && !other.escaped && present(other,map) &&
      doorWithinReach(other,door,30) && crossesDoor(door,actor,other) && lineClear(hearingBattle,actor,other,map) &&
      total >= (slumbers(other)?15:condition(other,'Hidden')?14:10)+(doorWithinReach(other,door,15)?0:2));
    if(!heard.length)return 'You hear nothing distinct through the door.';
    if(heard.every(slumbers))return 'You hear faint breathing beyond the door.';
    onMovement?.();
    return heard.length===1?'You hear one creature moving beyond the door.' :
        heard.length<4?'You hear a few creatures moving beyond the door.':'You hear several creatures moving beyond the door.';
  };
  if(previous)return report(previous.total);
  return withActionEvent(battle,actor,{action:'Listen at '+(door.label||'the door'),kind:'check'},()=>{
    const total=d20(skillModifier(actor,'perception'),{actor,check:true,random,label:'Perception · listen',advantage:hasPet(actor,'tavern-cat')}).total;
    actor.doorListening=[...(actor.doorListening??[]).slice(-23),{door:stamp,total}];
    const clue=report(total);
    log(battle,actor.name+' listens at the door. '+clue);
    return clue;
  });
}

export function doorwayEncounter(battle,map,opener,door,{quiet=false,ignore=null,skip=()=>false}={}) {
  if(battle.round || !present(opener,map))return null;
  const hidden=condition(opener,'Hidden');
  const side=doorSideAt(door,opener);
  const foes=battle.actors.filter(enemy=>enemy.side==='hostile' && !enemy.escaped && !enemy.surrendered && present(enemy,map) &&
    doorSideAt(door,enemy)!==side && !skip(enemy));
  const woken=foes.find(enemy=>slumbers(enemy) && !condition(enemy,'Deafened') && doorWithinReach(enemy,door,10) &&
    crossesDoor(door,opener,enemy) && lineClear(battle,opener,enemy,map) && (!quiet || (hidden?.stealth??0)<sleeperDC(enemy)));
  if(woken){
    wake(battle,woken);
    log(battle,woken.name+' wakes at the sound of the door.');
    return {actor:opener,enemy:woken};
  }

  // Each creature gets one look through the opening. An exposed companion can give the party away.
  const allies=battle.actors.filter(ally=>sameParty(ally,opener) && present(ally,map) && doorSideAt(door,ally)===side)
    .sort((a,b)=>Number(Boolean(condition(a,'Hidden')))-Number(Boolean(condition(b,'Hidden'))));
  const authored=usesAdventureStealth(map);
  for(const enemy of foes){
    if(slumbers(enemy) || incapacitated(enemy))continue;
    const exposed=allies.filter(ally=>crossesDoor(door,ally,enemy) && lineClear(battle,enemy,ally,map,{vision:true}));
    if(authored){
      const candidate=exposed.find(ally=>sentryVisualContact(battle,map,enemy,ally) && enemySpotsExplorer(battle,map,ally,enemy));
      const listener=candidate ?? (exposed.includes(opener) ? opener : null);
      if(listener && observeExplorationStep(battle,map,listener,{ignore,foes:new Set([enemy.id]),hearing:listener===opener})) {
        return {actor:listener,enemy};
      }
      continue;
    }
    const spotted=exposed.find(ally=>enemySpotsExplorer(battle,map,ally,enemy));
    if(spotted){
      const concealment=condition(spotted,'Hidden');
      if(concealment)removeCondition(spotted,concealment);
      return {actor:spotted,enemy};
    }
    if(!quiet && exposed.includes(opener) && noticesEnemy(battle,map,opener,enemy))return {actor:opener,enemy};
  }
  return null;
}
