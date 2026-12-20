import {GRELL_AREA} from "./adventure-library/wdmm/dungeon-level.mjs";
import {sightPerceptionPenalty} from "./adventure-lighting.mjs";
import {registerAdventureHandler} from "./adventure-triggers.mjs";
import {actorIsUp,addCondition,canSee,canStand,condition,d20,joinInitiative,log,makeActor,occupies,placeToken,removeCondition} from "./combat.mjs";
import {cellCenter,regionAt} from "./encounters.mjs";
import {engageEnemy} from "./exploration.mjs";
import {scopedRollRandom} from "./inspiration-roll.mjs";
import {sameParty} from "./parties.mjs";
import {bestiaryTokenPath} from "./rules-library.mjs";
import {cellsNearSpawn} from "./spawn-points.mjs";
import {skillModifier} from "./world-interactions.mjs";

const posts=[{id:"wdmm:grell:north",x:24,y:90},{id:"wdmm:grell:east",x:33,y:94}];
const inHideout=(map,actor)=>regionAt(map,...cellCenter(map,actor))?.id===GRELL_AREA;

function makeGrell(id,sceneKey) {
  return makeActor({
    id,sceneKey,origin:GRELL_AREA,name:"Grell",statName:"Grell",source:"MM",creatureType:"aberration",
    tokenArt:bestiaryTokenPath({name:"Grell",source:"MM"}),hp:55,maxHp:55,ac:12,cr:3,rewardXp:700,
    speed:30,flySpeed:30,blindsight:60,initiative:2,ability:{str:2,dex:2,con:1,int:1,wis:0,cha:-1},
    passivePerception:14,skillBonuses:{perception:4,stealth:6},aiMorale:false,
    immune:["lightning"],conditionImmune:["blinded","prone"],loot:[],lootInitialized:true,
    swings:2,multiattack:[{name:"Tentacles"},{name:"Beak"}],special:"grell|mm",
    attacks:[
      {name:"Tentacles",bonus:4,damage:"1d10+2",type:"piercing",reach:10,poisonParalysisDC:11,onHit:{hold:15,reach:10,restrain:true}},
      {name:"Beak",bonus:4,damage:"2d4+2",type:"piercing",reach:5},
    ],
  });
}

function revealGrell(battle,map,grell,viewers,random,arrived) {
  const hidden=condition(grell,"Hidden");
  if (!hidden && !arrived) return viewers.some(viewer=>canSee(battle,viewer,grell,map));
  const stealth=hidden?.stealth ?? d20(grell.skillBonuses.stealth,{random,capture:false}).total;
  const detectable={...grell,conditions:grell.conditions?.filter(effect=>effect.name!=="Hidden")};
  const spotted=viewers.some(viewer=>canSee(battle,viewer,detectable,map) &&
    d20(skillModifier(viewer,"perception"),{random,capture:false,disadvantage:sightPerceptionPenalty(battle,map,viewer,grell)>0}).total>stealth);
  if (spotted) {
    if (hidden) removeCondition(grell,hidden);
    return true;
  }
  if (!hidden) addCondition(battle,grell,"Hidden",600,{stealth});
  return false;
}

function enterHideout(battle,map,{actor,random=scopedRollRandom()}) {
  if (actor?.side!=="party" || !actorIsUp(actor) || !inHideout(map,actor)) return;
  const grells=[];
  const arrived=new Set();
  for (const post of posts) {
    let grell=battle.actors.find(entry=>entry.id===post.id);
    if (!grell) {
      grell=makeGrell(post.id,map.key);
      const cell=cellsNearSpawn(post,map,spot=>canStand(battle,grell,spot.x,spot.y,map),2);
      if (!cell) continue;
      placeToken(battle,grell,cell.x,cell.y,map);
      battle.actors.push(grell);
      arrived.add(grell);
    }
    if (grell.side==="hostile" && actorIsUp(grell) && occupies(grell) && !grell.escaped && !grell.surrendered &&
        (!battle.round || !battle.order.includes(grell.id))) grells.push(grell);
  }
  if (!grells.length) return;
  const viewers=battle.actors.filter(viewer=>sameParty(viewer,actor) && actorIsUp(viewer) && occupies(viewer) && inHideout(map,viewer));
  const spotted=grells.filter(grell=>revealGrell(battle,map,grell,viewers,random,arrived.has(grell)));
  if (battle.round) {
    for (const grell of grells) joinInitiative(battle,grell,random);
  } else if (!engageEnemy(battle,map,actor,spotted[0] ?? grells[0],spotted.length>0,random)) return;
  const status=spotted.length ? (spotted.length===1 ? "You spot a grell among the columns." : "You spot two grells in the alcoves.")
    : "Movement stirs above the bones.";
  log(battle,status);
  return {kind:"undermountain",status};
}

registerAdventureHandler("undermountain-grells",{step:enterHideout});
