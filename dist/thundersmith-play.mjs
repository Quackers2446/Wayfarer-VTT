import {ruleKey} from "./rules-library.mjs";
import {actorIsUp,advanceTime,canStand,distanceFt,keyAt,lineClear,log,occupies,recordDamage,rollDice} from "./combat.mjs";
import {actorCells,sizeRank} from "./actor-space.mjs";
import {zoneReaches} from "./area-height.mjs";
import {adventureBoard} from "./adventure-triggers.mjs";
import {forcedMove} from "./forced-movement.mjs";
import {payTavern} from "./tavern-life.mjs";
import {applyThundersmith,stormAmmo,stormArmoryItem,stormWeapons,thundermongerDice} from "./thundersmith-rules.mjs";

export const stormAmmoCount = actor => (actor.items ?? []).filter(item=>item.name===stormAmmo)
  .reduce((total,item)=>total+(item.quantity ?? 1),0);
export const thundermongerReady = actor => Boolean(actor.thundersmith?.level>=3 && actor.stormforge?.attuned &&
    !actor.wildShape && !actor.thundermongerSpent);
export const stormWeaponReason = (actor,weapon={}) =>
  weapon.stormAmmo && !stormAmmoCount(actor) ? "Forge Stormforged ammunition during a long rest." :
  weapon.stormHarpoon && actor.stormHarpoon ? "Reel in or release the harpoon before using it again." : "";

export function spendStormAttack(actor,weapon) {
  const reason = stormWeaponReason(actor,weapon);
  if (reason) throw Error(reason);
  if (weapon.stormAmmo) {
    const item=actor.items.find(entry=>entry.name===stormAmmo && (entry.quantity ?? 1)>0);
    item.quantity=(item.quantity ?? 1)-1;
  }
  if (weapon.stormHarpoon) actor.stormHarpoon={};
}

export const stormElements=["fire","cold","acid","lightning","radiant"];
const holyWater=actor=>(actor.items ?? []).find(item=>/^(vial of )?holy water\b/.test(ruleKey(item.name)) && (item.quantity ?? 1)>0);
export function validateStormElement(actor,weapon,type) {
  if (!type) return;
  if (!weapon.stormWeapon || !actor.thundersmith?.upgrades.includes("elemental") || !stormElements.includes(type)) {
    throw Error("This attack does not have that Elemental Swapping option.");
  }
  if (type==="radiant" && !holyWater(actor)) throw Error("Radiant Thundermonger requires a vial of holy water.");
}

export function stormRider(battle,actor,target,weapon,{hit,critical,blocked=false,element,random}) {
  if (!weapon.stormWeapon || actor.thundermongerArmed===false || !thundermongerReady(actor) ||
      !hit && (actor.thundersmith.level<5 || actor.devastatingBlastsArmed===false || blocked)) return null;
  const type=element ?? weapon.stormDamageType ?? "thunder";
  if (type==="thunder" && silenceBetween(battle,actor,target)) return null;
  actor.thundermongerSpent=true;
  if (element==="radiant") {
    const vial=holyWater(actor);
    vial.quantity=(vial.quantity ?? 1)-1;
  }
  const label=hit ? "Thundermonger" : "Devastating Blasts";
  const dice=rollDice(thundermongerDice(actor.thundersmith.level)+"d6",{doubleDice:hit && critical,random,label});
  const amount=hit ? dice.total : Math.floor(dice.total/2);
  const breakdown=label+" "+dice.breakdown+(hit ? "" : " halved");
  log(battle,actor.name+" discharges "+label+".");
  return {amount,type,breakdown};
}

export function silenceBetween(battle,from,to) {
  const silence=(battle.spellZones ?? []).filter(zone=>zone.name==="Silence");
  if (!silence.length) return false;
  const cells=new Set(silence.flatMap(zone=>zone.cells ?? []));
  if ([from,to].some(actor=>actor && Number.isInteger(actor.x) && silence.some(zone=>zoneReaches(battle,adventureBoard(battle),zone,actor)&&
      actorCells(actor).some(cell=>zone.cells?.includes(keyAt(cell.x,cell.y)))))) return true;
  if (!Number.isInteger(from?.x) || !Number.isInteger(to?.x) || !Number.isInteger(from?.y) || !Number.isInteger(to?.y)) return false;
  const steps=Math.max(Math.abs(to.x-from.x),Math.abs(to.y-from.y));
  for(let i=1;i<steps;i++) if(cells.has(keyAt(Math.round(from.x+(to.x-from.x)*i/steps),Math.round(from.y+(to.y-from.y)*i/steps)))) return true;
  return false;
}

export function harpoonLink(battle,actor) {
  const owner=actor.stormHarpoon ? actor : battle.actors.find(entry=>entry.stormHarpoon?.target===actor.id);
  if (!owner) return null;
  const link=owner.stormHarpoon;
  const target=link.target ? battle.actors.find(entry=>entry.id===link.target && occupies(entry)) : link.square;
  if (!target || !occupies(owner)) return null;
  return {owner,target,other:owner===actor ? target : owner,anchored:owner===actor && Boolean(link.square)};
}

export function stormMoveCost(battle,actor,from,to,map) {
  const rope=harpoonLink(battle,actor);
  if (!rope || distanceFt(to,rope.other)<=60 || distanceFt(from,rope.other)>=distanceFt(to,rope.other)) return 1;
  if (rope.anchored) return Infinity;
  const next={x:rope.other.x+Math.sign(to.x-rope.other.x),y:rope.other.y+Math.sign(to.y-rope.other.y)};
  if (!canStand(battle,rope.other,next.x,next.y,map) || !lineClear(battle,rope.other,next,map)) return Infinity;
  return sizeRank(actor)>sizeRank(rope.other) ? 1 : 2;
}

export function pullStormCord(battle,actor,map) {
  const rope=harpoonLink(battle,actor);
  if (rope && !rope.anchored && distanceFt(actor,rope.other)>60) forcedMove(battle,rope.other,actor,5,map,{mode:"toward"});
}

const definition=(id,name,timing="free",fields)=>({id,name,timing,outOfCombat:true,fields});
export function stormActions(actor,battle) {
  const actions = [];
  if (actor.thundersmith && !actor.wildShape) {
    if (actor.thundersmith.upgrades.includes("harpoon")) {
      if (!actor.stormHarpoon) actions.push({...definition("storm-anchor","Harpoon · Anchor","action"),point:true});
      else actions.push(definition("storm-reel","Harpoon · Reel in","bonus"),definition("storm-release","Harpoon · Release"));
    }
    if (!battle.round) {
      if (actor.stormforge?.restCraft > 0) actions.push(definition("storm-ammo","Forge ammunition","free","storm-ammo"));
      if (actor.stormforge?.restAttune && actor.stormforge.owned.some(id=>id!==actor.stormforge.attuned)) actions.push(definition("storm-attune","Attune Stormforged Weapon","free","storm-attune"));
      if (actor.stormforge?.owned.length < Object.keys(stormWeapons).length) {
        actions.push(definition("storm-forge","Forge a Stormforged Weapon","free","storm-forge"));
      }
    }
  }
  if (battle.actors.some(entry=>entry.stormHarpoon?.target===actor.id)) actions.push(definition("storm-remove","Remove harpoon","action"));
  return actions;
}

export function resolveStormAction(battle,actor,definition,options,random) {
  if (!definition.id.startsWith("storm-")) return false;
  const map=options.map;
  const weapon=options.stormWeapon;
  const storm=actor.stormforge;
  switch(definition.id) {
    case "storm-anchor": {
      const point=options.square;
      if (!map || !Number.isInteger(point?.x) || !Number.isInteger(point?.y) || point.x<0 || point.y<0 ||
          point.x>=map.cols || point.y>=map.rows || distanceFt(actor,point) > 60 || !distanceFt(actor,point)) {
        throw Error("Choose a surface or object within 60 ft.");
      }
      const checks=[point,{x:point.x-Math.sign(point.x-actor.x),y:point.y-Math.sign(point.y-actor.y)}];
      if (!checks.some(square=>lineClear(battle,actor,square,map))) throw Error("Full cover blocks the harpoon.");
      actor.stormHarpoon={square:{x:point.x,y:point.y}};
      log(battle,actor.name+" anchors the harpoon.");
      break;
    }
    case "storm-reel": {
      const rope=harpoonLink(battle,actor);
      if (rope) {
        const small=!rope.anchored && sizeRank(rope.target)<sizeRank({creatureSize:"M"});
        forcedMove(battle,small ? rope.target : actor,small ? actor : rope.target,60,map,{mode:"toward",random});
      }
      delete actor.stormHarpoon;
      log(battle,actor.name+" reels in the harpoon.");
      break;
    }
    case "storm-release":
      delete actor.stormHarpoon;
      log(battle,actor.name+" releases the harpoon cable.");
      break;
    case "storm-remove": {
      const owner=battle.actors.find(entry=>entry.stormHarpoon?.target===actor.id);
      if (!owner) throw Error("There is no harpoon to remove.");
      owner.stormHarpoon={};
      const roll=rollDice("1d6",{random,label:"Remove harpoon"});
      recordDamage(battle,actor,roll.total,"piercing",roll.breakdown,false,random,owner,{map});
      break;
    }
    case "storm-ammo": {
      const rounds=Number(options.stormRounds);
      if (!Number.isInteger(rounds) || rounds<10 || rounds%10 || rounds>storm.restCraft) throw Error("Choose 10–50 rounds in batches of 10.");
      payTavern(actor,rounds*10,"You need 1 gp in materials per 10 rounds.");
      const item=(actor.items ??= []).find(entry=>entry.name===stormAmmo);
      if (item) item.quantity=(item.quantity ?? 1)+rounds;
      else actor.items.push({name:stormAmmo,quantity:rounds});
      storm.restCraft-=rounds;
      log(battle,actor.name+" forges "+rounds+" rounds during the long rest.");
      break;
    }
    case "storm-attune":
      if (!storm.owned.includes(weapon)) throw Error("Choose a Stormforged Weapon you own.");
      for (const item of actor.items) if (item.stormforgedWeapon) item.stormAttunedBy=item.stormforgedWeapon===weapon ? actor.id : null;
      storm.restAttune=false;
      delete actor.stormHarpoon;
      applyThundersmith(actor);
      log(battle,actor.name+" attunes to "+stormWeapons[weapon].name+".");
      break;
    case "storm-forge":
      if (!Object.hasOwn(stormWeapons,weapon) || storm.owned.includes(weapon)) throw Error("Choose a Stormforged Weapon you haven’t forged.");
      payTavern(actor,20000,"Forging needs 200 gp in materials.");
      advanceTime(battle,3*86400);
      storm.restAttune=false;storm.restCraft=0;
      (actor.items ??= []).push(stormArmoryItem(weapon));
      applyThundersmith(actor);
      log(battle,actor.name+" forges "+stormWeapons[weapon].name+" over three days. Attune during a long rest.");
      break;
    default: return false;
  }
  if (battle.round && definition.timing==="action") battle.action=definition.id;
  if (battle.round && definition.timing==="bonus") battle.bonusUsed=true;
  return true;
}
