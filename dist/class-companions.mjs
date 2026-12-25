import {familiarOf} from "./summons.mjs";
import {touchSpellReferences} from "./touch-spells.mjs";
import {infusionGemNames} from "./infusion-gems.mjs";
import {hasClassTrait,levelOf} from "./class-core.mjs";
import {actorIsUp, approachPath, canSee, canStand, distanceFt, lineClear, log, makeActor, moveLeft,
  moveToken, occupies, rollStrike, turnAction, incapacitated} from "./combat.mjs";
import {canReact} from "./conditions.mjs";
import {cellsNearSpawn} from "./spawn-points.mjs";
import {activeInfusions} from './artificer-play.mjs';
import {infusionLimit} from './artificer-rules.mjs';

export const companionInitiativeOwner = actor => actor?.homunculusOwner ?? actor?.loreholdOwner;
export const ownInitiativeAlly = actor => Boolean(actor?.kennelAlly || actor?.summonOwnTurn || companionInitiativeOwner(actor));

export function homunculusOf(battle,owner) {
  return battle.actors.find(actor => actor.homunculusOwner === owner.id && !actor.dead && !actor.dismissed);
}

const gemKey = item => String(item.reference || item.name).trim().toLowerCase();
export function homunculusGems(actor) {
  return (actor.items ?? []).filter(item => (item.quantity ?? 1) > 0 && (
    ["gem","gemstone","crystal"].includes(String(item.kind).toLowerCase()) && Number(item.valueCp) >= 10000 ||
    infusionGemNames.has(String(item.name).trim().toLowerCase()) && (!item.reference || /^(?:dmg|phb)\|/i.test(item.reference))
  ));
}

export function createHomunculus(battle,owner,key,map) {
  if (battle.round || !owner.homunculusInfusionReady) throw Error("Finish a long rest before applying this infusion.");
  if (!hasClassTrait(owner,"Homunculus Servant") || homunculusOf(battle,owner)) throw Error("This character cannot create another Homunculus Servant.");
  if (activeInfusions(battle,owner).length>=infusionLimit(owner)) throw Error('End an active infusion to free a slot for the Homunculus Servant.');
  const gem = homunculusGems(owner).find(item => gemKey(item) === key);
  if (!gem) throw Error("Choose a gem or crystal worth at least 100 gp.");
  if (!occupies(owner) || !map) throw Error("Place the artificer on the board first.");
  const level = levelOf(owner,"Artificer"), pb = owner.proficiency ?? 2;
  const intelligence = owner.ability.int ?? 0;
  const hp = Math.max(1,1+intelligence+level);
  const actor = makeActor({
    id:"homunculus:"+owner.id+":"+crypto.randomUUID(),homunculusOwner:owner.id,summoner:owner.id,
    name:owner.name+"’s Homunculus",statName:"Homunculus Servant",source:"TCE",side:"party",
    partyId:owner.partyId,sceneKey:owner.sceneKey ?? map.key,hp,maxHp:hp,ac:13,speed:20,flySpeed:30,darkvision:60,
    creatureSize:"T",creatureType:"construct",strength:4,dex:15,proficiency:pb,
    ability:{str:-3,dex:2,con:1,int:0,wis:0,cha:-2},saves:{dex:2+pb},
    skillBonuses:{perception:2*pb,stealth:2+pb},immune:["poison"],conditionImmune:["exhaustion","poisoned"],
    attacks:[{name:"Force Strike",bonus:intelligence+pb,damage:"1d4+"+pb,type:"force",normalRange:30,longRange:30}],
    infusionHeart:{...gem,quantity:1},
  });
  const spot = cellsNearSpawn(owner,map,({x,y}) => canStand(battle,actor,x,y,map) && lineClear(battle,owner,{x,y},map),2);
  if (!spot) throw Error("There is no open space for the Homunculus Servant.");
  Object.assign(actor,spot);
  gem.quantity = (gem.quantity ?? 1)-1;
  owner.rewardsRevision = (owner.rewardsRevision ?? 0)+1;
  delete owner.homunculusInfusionReady;
  battle.actors.push(actor);
  log(battle,owner.name+" infuses "+gem.name+" and creates "+actor.name+".");
  return actor;
}

export function homunculusFields(owner) {
  return homunculusGems(owner).map(item => ({value:gemKey(item),label:item.name}));
}

export function orderHomunculus(battle,owner,order,target) {
  const servant = homunculusOf(battle,owner);
  if (!servant || !occupies(servant)) throw Error("The Homunculus Servant must be on this floor.");
  if (!["strike","dash","disengage","dodge"].includes(order)) throw Error("Choose a command.");
  if (order === "strike" && (!actorIsUp(target) || !occupies(target) || target.side !== "hostile")) throw Error("Choose an enemy for Force Strike.");
  servant.homunculusOrder = {action:order,target:target?.id,round:battle.round};
  log(battle,owner.name+" commands "+servant.name+" to "+(order === "strike" ? "use Force Strike on "+target.name : order)+".");
}

export function dismissHomunculiOnDeath(battle,dead) {
  for (const servant of battle.actors) {
    if (!servant.infusionHeart || servant.id !== dead.id && servant.homunculusOwner !== dead.id) continue;
    const item = servant.infusionHeart;
    if (servant.x != null && servant.y != null) {
      (battle.markers ??= []).push({
        id:"heart:"+servant.id,type:"treasure",name:"Homunculus heart",presentAs:"bag",dropped:true,
        x:servant.x,y:servant.y,items:[item],lootInitialized:true,
      });
    }
    delete servant.infusionHeart;
    delete servant.homunculusOrder;
    servant.hp = 0;
    servant.dead = true;
    servant.dismissed = true;
    servant.x = null;
    servant.y = null;
    log(battle,servant.name+" vanishes, leaving its gem heart behind.");
  }
}

export function followHomunculi(battle,map) {
  if (battle.round || !map) return;
  for (const servant of battle.actors) {
    if (!servant.homunculusOwner || !actorIsUp(servant) || incapacitated(servant)) continue;
    const owner = battle.actors.find(actor => actor.id === servant.homunculusOwner);
    if (!owner || !occupies(owner)) continue;
    servant.partyId = owner.partyId;
    if (occupies(servant) && distanceFt(owner,servant) <= 10) continue;
    const spot = cellsNearSpawn(owner,map,({x,y}) => canStand(battle,servant,x,y,map) && lineClear(battle,owner,{x,y},map),2);
    if (!spot) continue;
    if (occupies(servant) && !lineClear(battle,servant,spot,map)) continue;
    Object.assign(servant,spot,{sceneKey:owner.sceneKey ?? map.key,partyId:owner.partyId});
  }
}

function moveHomunculusToward(battle,map,servant,reached) {
  if (!moveLeft(battle,servant) || reached(servant)) return;
  const path = approachPath(battle,servant,map,cell => reached({...servant,...cell}));
  const step = path?.path.findLast(cell => cell.cost <= moveLeft(battle,servant) && canStand(battle,{...servant,onDeck:cell.onDeck},cell.x,cell.y,map));
  if (step) moveToken(battle,servant,step.x,step.y,map,{over:step.onDeck});
}

export function runHomunculusTurn(battle,map,servant,random) {
  if (!actorIsUp(servant) || !occupies(servant) || incapacitated(servant) || battle.action) return;
  const owner = battle.actors.find(actor => actor.id === servant.homunculusOwner);
  const command = servant.homunculusOrder?.round === battle.round ? servant.homunculusOrder : null;
  const autonomous = owner && (!actorIsUp(owner) || incapacitated(owner));
  const target = command?.action === "strike" || autonomous && !command ? battle.actors
    .filter(actor => actor.side === "hostile" && actorIsUp(actor) && occupies(actor) && (!command || command.target === actor.id))
    .sort((a,b) => distanceFt(servant,a)-distanceFt(servant,b))[0] : null;
  if (target) {
    const weapon = servant.attacks[0];
    const inRange = origin => distanceFt(origin,target) <= weapon.normalRange && canSee(battle,origin,target,map) && lineClear(battle,origin,target,map);
    moveHomunculusToward(battle,map,servant,inRange);
    if (battle.movement || battle.classReaction) return;
    if (inRange(servant)) {
      rollStrike(battle,servant,target,weapon,{map},random);
      return;
    }
  }
  turnAction(battle,servant,["dash","disengage"].includes(command?.action) ? command.action : "dodge");
  if (owner && occupies(owner)) moveHomunculusToward(battle,map,servant,origin => distanceFt(origin,owner) <= 5);
}

export function evasionApplies(actor) {
  return (actor.homunculusOwner || hasClassTrait(actor,"Evasion")) && !incapacitated(actor);
}

export function channelMagicOrigin(battle,caster,target,spell,map) {
  if (!occupies(caster) || !target || !occupies(target) || !spell.reference || !touchSpellReferences.has(spell.reference)) return null;
  if (distanceFt(caster,target) <= 5 && lineClear(battle,caster,target,map)) return null;
  const familiar=familiarOf(battle,caster);
  if (familiar && occupies(familiar) && canReact(familiar) && (familiar.sceneKey ?? map?.key)===(caster.sceneKey ?? map?.key) &&
      distanceFt(caster,familiar)<=100 && distanceFt(familiar,target)<=5 && lineClear(battle,familiar,target,map)) return familiar;
  const servant = homunculusOf(battle,caster);
  if (!servant || !occupies(servant) || !canReact(servant) || distanceFt(caster,servant) > 120 ||
      distanceFt(servant,target) > 5 || !lineClear(battle,servant,target,map)) return null;
  return servant;
}

export function deliverChannelMagic(battle,servant,spell) {
  if (!servant) return;
  servant.reactionUsed = true;
  log(battle,servant.name+" delivers "+spell.name+(servant.familiar?".":" with Channel Magic."));
}
