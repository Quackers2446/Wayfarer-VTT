import {afflictionKind} from './conditions.mjs';
import {inventoryQuantity} from './magic-inventory.mjs';
import {deathAge,diamondPayment,consumeDiamonds} from './spell-materials.mjs';
export {diamondPayment,consumeDiamonds};
import {canStand,heal,joinInitiative,placeToken,removeCondition} from './combat.mjs';

export function curableConditions(actor, names) {
  const allowed=new Set(names.map(name=>name.toLowerCase()));
  const conditions=(actor?.conditions ?? []).filter(entry=>allowed.has(entry.name?.toLowerCase()) || allowed.has(afflictionKind(entry)) ||
    allowed.has('poisoned') && afflictionKind(entry)==='poison' ||
    allowed.has('exhaustion') && entry.exhaustion>0 ||
    allowed.has('curse') && entry.curse ||
    allowed.has('ability reduction') && entry.abilityReduction ||
    allowed.has('hp maximum reduction') && entry.mods?.maxHpBonus<0);
  if(allowed.has('curse'))for(const item of actor?.items ?? []) {
    if(item.curseBound && inventoryQuantity(item)>0)conditions.push({name:'Curse · '+item.name,item});
  }
  return conditions;
}

export function restoreCondition(actor,entry) {
  if(entry.item){
    delete entry.item.curseBound;
    delete entry.item.attunedBy;
    delete entry.item.equippedBy;
    actor.rewardsRevision=(actor.rewardsRevision ?? 0)+1;
  } else if (entry.exhaustion>1) entry.exhaustion-=1;
  else removeCondition(actor,entry);
}

export function resurrectionTarget(battle,actor,map,within) {
  const age=deathAge(battle,actor);
  return actor?.dead && actor.creatureType!=='undead' && !actor.replacedBy && !actor.dismissed && !actor.escaped &&
    Number.isInteger(actor.x) && Number.isInteger(actor.y) && !actor.carriedBy && !actor.draggedBy &&
    !actor.missingVitalParts && actor.deathCause!=='old age' && age>=0 && age<=within &&
    canStand(battle,actor,actor.x,actor.y,map);
}

export function reviveInPlace(battle,actor,map,random) {
  Object.assign(actor,{dead:false,prone:false,tempHp:0});
  for (const key of ['altitudeFt','absoluteAltitudeFt','onDeck','finalBlow']) delete actor[key];
  heal(actor,1);
  placeToken(battle,actor,actor.x,actor.y,map);
  actor.resurrectedAt=Math.max(Date.now(),(actor.defeatedAt ?? 0)+1);
  if (battle.round) {
    joinInitiative(battle,actor,random);
    if (actor.side==='party') (battle.sharedEnded ??= {})[actor.id]=true;
  }
}
