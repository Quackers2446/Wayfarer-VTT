import {HARRIA_AREA,isDungeonOpening,PILLAR_AREA,PILLAR_EXIT,RELIEFS_AREA,SLANTED_AREA,UNDERTAKERS_WARNED,WELL_AREA} from "./adventure-library/wdmm/dungeon-level.mjs";
import {registerAdventureHandler,writeSceneFlag} from "./adventure-triggers.mjs";
import {actorIsUp,canSee,canStand,condition,d20,distanceFt,exploreToken,joinInitiative,lineClear,log,makeActor,occupies,placeToken,previewMovement,removeCondition} from "./combat.mjs";
import {cellCenter,creatureActor,regionAt} from "./encounters.mjs";
import {engageEnemy} from "./exploration.mjs";
import {scopedRollRandom} from "./inspiration-roll.mjs";
import {sameParty} from "./parties.mjs";
import {cellsNearSpawn} from "./spawn-points.mjs";
import {passivePerception} from "./surprise.mjs";
import "./undermountain-grells.mjs";
import "./undermountain-floor-one.mjs";
import "./undermountain-puzzles.mjs";
import "./undermountain-factions.mjs";

export const WATCH_POST_WARNING = "wdmm_worgs_eye_alerted";
const posts=[{x:51,y:114},{x:55,y:116}];
const oozeId="wdmm:slanted-room:gray-ooze";
const oozePool={x:65,y:126};
const statue={x:65,y:127};
const areaOf=(map,actor)=>regionAt(map,...cellCenter(map,actor))?.id;

const offlineBugbear = () => makeActor({
  name:"Bugbear",statName:"Bugbear",source:"MM",creatureType:"humanoid",hp:27,maxHp:27,ac:16,
  cr:1,rewardXp:200,speed:30,darkvision:60,initiative:2,ability:{str:2,dex:2,wis:0},
  attacks:[{name:"Morningstar",bonus:4,damage:"2d8+2",type:"piercing",reach:5}],
});
const offlineDevourer = () => makeActor({
  name:"Intellect Devourer",statName:"Intellect Devourer",source:"MM",creatureType:"aberration",
  hp:21,maxHp:21,ac:12,cr:2,rewardXp:450,speed:40,creatureSize:"T",darkvision:60,
  initiative:2,ability:{str:-2,dex:2,wis:0},resist:["bludgeoning","piercing","slashing"],
  attacks:[{name:"Claws",bonus:4,damage:"2d4+2",type:"slashing",reach:5}],
});

export function seedUndermountainSentries(battle,map,bugbear=offlineBugbear(),devourer=offlineDevourer()) {
  if (!isDungeonOpening(map)) return;
  for (const [index,post] of posts.entries()) {
    const id="wdmm:pillar-sentry:"+(index+1);
    if (battle.actors.some(actor=>actor.id===id)) continue;
    const host={...structuredClone(bugbear),id,name:"Bugbear "+(index+1),sceneKey:map.key,origin:PILLAR_AREA,
      wdmmSentry:true,fleeExit:PILLAR_EXIT,alarmFlag:WATCH_POST_WARNING};
    const cell=cellsNearSpawn(post,map,spot=>canStand(battle,host,spot.x,spot.y,map),2);
    if (!cell) continue;
    placeToken(battle,host,cell.x,cell.y,map);
    battle.actors.push(host,{...structuredClone(devourer),id:id+":devourer",sceneKey:map.key,origin:PILLAR_AREA,x:null,y:null});
  }
}

export async function prepareUndermountainSentries(battle,map) {
  if (!isDungeonOpening(map)) return;
  const [bugbear,devourer]=await Promise.all(["Bugbear","Intellect Devourer"]
    .map(name=>creatureActor({name,source:"MM"}).catch(()=>undefined)));
  seedUndermountainSentries(battle,map,bugbear,devourer);
}

function warnUndertakers(battle,map,actor) {
  if (actor?.side==="party" && occupies(actor) && areaOf(map,actor)===WELL_AREA) {
    writeSceneFlag(battle,map,UNDERTAKERS_WARNED,true,{actor});
  }
}

function openingReady(battle,map) {
  warnUndertakers(battle,map,battle.actors.find(actor=>actor.side==="party" && occupies(actor) && areaOf(map,actor)===WELL_AREA));
}

function slantedOozeApproach(battle,map,actor,random) {
  if (areaOf(map,actor)!==SLANTED_AREA || distanceFt(actor,statue)>15 || !lineClear(battle,actor,statue,map) ||
      battle.actors.some(foe=>foe.id===oozeId)) return;
  const ooze=makeActor({
    id:oozeId,name:"Psychic Gray Ooze",statName:"Gray Ooze",source:"MM",creatureType:"ooze",sceneKey:map.key,origin:SLANTED_AREA,
    hp:22,maxHp:22,ac:8,cr:"1/2",rewardXp:100,speed:10,initiative:-2,blindsight:60,ability:{str:1,dex:-2,con:3,int:-2,wis:-2,cha:-4},
    resist:["acid","cold","fire"],attacks:[{name:"Pseudopod",bonus:3,damage:"1d6+1",type:"bludgeoning",reach:5,
      damageRiders:[{formula:"2d6",type:"acid"}]}],
    rechargeActions:[{name:"Psychic Crush",recharge:"5-6",shape:"point",range:60,save:"int",dc:10,damage:"3d6",type:"psychic",half:true}],
  });
  const cell=cellsNearSpawn(oozePool,map,spot=>canStand(battle,ooze,spot.x,spot.y,map),2);
  if (!cell) return;
  placeToken(battle,ooze,cell.x,cell.y,map);
  battle.actors.push(ooze);
  engageEnemy(battle,map,actor,ooze,false,random);
  const status="A gray ooze rises out of the water beside the statue.";
  log(battle,status);
  return {kind:"undermountain",status};
}

function sentryApproach(battle,map,{actor,random=scopedRollRandom()}) {
  if (battle.round || actor?.side!=="party" || !actorIsUp(actor)) return;
  warnUndertakers(battle,map,actor);
  const area=areaOf(map,actor);
  if (area===SLANTED_AREA) return slantedOozeApproach(battle,map,actor,random);
  if (condition(actor,"Mind Blank")) return;
  if (area!==PILLAR_AREA && area!==RELIEFS_AREA) return;
  const sentries=battle.actors.filter(foe=>foe.wdmmSentry && foe.sceneKey===map.key && actorIsUp(foe) && occupies(foe));
  if (!sentries.some(foe=>distanceFt(foe,actor)<=60)) return;

  const watchers=battle.actors.filter(ally=>sameParty(ally,actor) && ally.sceneKey===map.key && actorIsUp(ally) && occupies(ally));
  const spotted=sentries.some(foe=>{
    const stealth=d20(6,{random,capture:false}).total;
    return watchers.some(ally=>canSee(battle,ally,foe,map) && passivePerception(ally)>=stealth);
  });
  for (const foe of sentries) {
    foe.fleeing=true;
    (foe.awareness ??= {})[actor.partyId ?? "party-1"]={state:"alerted"};
  }
  if (!spotted) {
    for (const foe of sentries) {
      if (!previewMovement(battle,foe,PILLAR_EXIT.x,PILLAR_EXIT.y,map)) continue;
      exploreToken(battle,foe,PILLAR_EXIT.x,PILLAR_EXIT.y,map);
      if (foe.x===PILLAR_EXIT.x && foe.y===PILLAR_EXIT.y && actorIsUp(foe)) {
        foe.escaped=true;
        foe.fleeing=false;
        writeSceneFlag(battle,map,WATCH_POST_WARNING,true,{actor:foe,random});
      }
    }
  }
  const remaining=sentries.filter(foe=>occupies(foe) && actorIsUp(foe));
  if (remaining.length) {
    const reason=engageEnemy(battle,map,actor,remaining[0],spotted,random,{awareIds:sentries.map(foe=>foe.id)});
    if (reason) {
      const status="The sentries make for the southern passage.";
      log(battle,status);
      return {kind:"undermountain",status};
    }
  }
}

function releaseDevourer(battle,map,{target,random}) {
  if (!target?.wdmmSentry) return;
  const devourer=battle.actors.find(actor=>actor.id===target.id+":devourer");
  if (!devourer || !actorIsUp(devourer) || devourer.x!=null) return;
  const cell=cellsNearSpawn(target,map,spot=>canStand(battle,devourer,spot.x,spot.y,map),2);
  if (!cell) return;
  placeToken(battle,devourer,cell.x,cell.y,map);
  if (battle.round) joinInitiative(battle,devourer,random);
  log(battle,"An intellect devourer slips out of the fallen bugbear.");
}

function wakeHarria(battle,map) {
  const participants=battle.actors.filter(actor=>battle.order.includes(actor.id));
  const harria=participants.find(actor=>actor.origin===HARRIA_AREA && actor.name==="Harria Valashtar");
  const sleep=condition(harria,"Asleep");
  if (!sleep?.startingSleep || !participants.some(actor=>actor.origin===HARRIA_AREA && actor.statName==="Flesh Golem")) return;
  removeCondition(harria,sleep);
  log(battle,"The noise of the fight wakes "+harria.name+".");
}

registerAdventureHandler("undermountain-sentries",{ready:openingReady,approach:sentryApproach,defeated:releaseDevourer,combatStart:wakeHarria});
