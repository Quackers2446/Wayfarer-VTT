import {recordAction,withActionEvent} from './action-events.mjs';
import {rageEntry} from './class-core.mjs';
import {addCondition,canSee,canStand,checkSpellTethers,condition,distanceFt,joinInitiative,lineClear,log,occupies,placeToken,recordDamage,removeCondition,rollDice,savingThrow} from './combat.mjs';
import {modsOf} from './conditions.mjs';
import {equippedAttacks} from './equipment.mjs';
import {isCombatFoe,sameParty} from './parties.mjs';
import {customZoneTriggers,refreshFollowZones} from './custom-spells.mjs';
import {names as surgeNames,surgeChoices} from './wild-magic-actions.mjs';

const surgeName = 'Wild Surge';
const bolsterName = 'Bolstering Magic';
const sameScene = (a,b) => (a.sceneKey ?? b.sceneKey) === (b.sceneKey ?? a.sceneKey);
const targetable = target => target && occupies(target) && !target.untargetable && !modsOf(target).banished;
const surgeOf = actor => rageEntry(actor)?.surge;
const weaponKey = weapon => weapon.equipmentId ?? (weapon.baseStrike ?? weapon.name).replace(/ \(thrown\)$/i,'');
const weapons = actor => equippedAttacks(actor).filter(weapon => !weapon.unarmed && !weapon.spellAttack && Number.isFinite(weapon.bonus));
const dcFor = actor => 8 + (actor.proficiency ?? 0) + (actor.ability?.con ?? 0);

export const pendingWildSurgeAction = actor => {
  const surge=surgeOf(actor);
  return surge?.pending ? surgeChoices.find(entry=>entry.roll===surge.roll)?.id : undefined;
};

export const surgeTiming = (actor,entry) => entry.roll && pendingWildSurgeAction(actor)===entry.id ? 'free' : entry.timing;

export function wildMagicTargets(battle,actor,entry,map) {
  if (entry.roll) return battle.actors.filter(target=>(entry.roll!==8 || target!==actor) && visibleTarget(battle,actor,target,map));
  return battle.actors.filter(target=>bolsterTarget(battle,actor,target,map) &&
    (entry.id!=='bolstering-slots' || canOfferSlot(target)));
}

function visibleTarget(battle,actor,target,map,range=30) {
  return targetable(target) && sameScene(actor,target) && distanceFt(actor,target)<=range && canSee(battle,actor,target,map);
}

function bolsterTarget(battle,actor,target,map) {
  return target === actor || targetable(target) && occupies(actor) && sameParty(actor,target) && sameScene(actor,target) &&
    distanceFt(actor,target)<=5 && lineClear(battle,actor,target,map);
}

function expendedSlots(actor,limit) {
  const slots=Object.entries(actor.slots ?? {}).map(([key,pool])=>({key,rank:Number(key),pool}));
  if (actor.resources?.pactMagic) slots.push({key:'pact',rank:actor.resources.pactMagic.slotLevel,pool:actor.resources.pactMagic});
  return slots.filter(({rank,pool})=>rank>=1 && rank<=limit && pool.current<pool.maximum).sort((a,b)=>a.rank-b.rank);
}

const canOfferSlot = actor => !actor.bolsteredSlot && !actor.bolsteringSlotOffer && expendedSlots(actor,3).length>0;

function offeredSlots(actor) {
  const offer=actor.bolsteringSlotOffer;
  return offer ? expendedSlots(actor,offer.limit).filter(({key})=>offer.slots.includes(key)) : [];
}

export function wildMagicVisible(actor,entry) {
  if (entry.id==='claim-bolstered-slot') return Boolean(actor.bolsteringSlotOffer);
  const surge=surgeOf(actor);
  return Boolean(surge?.roll===entry.roll && (surge.pending || [2,3,8].includes(surge.roll)));
}

export function wildMagicFields(actor,definition) {
  if (definition.fields==='wild-surge-weapon') return [{id:'ability-wild-weapon',label:'Held weapon',type:'select',
    options:weapons(actor).map(weapon=>({value:weaponKey(weapon),label:weapon.name}))}];
  if (definition.fields==='wild-surge-spirit') return [{id:'ability-wild-spirit',label:'Spirit',type:'select',
    options:['Flumph','Pixie'].map(name=>({value:name,label:name}))}];
  return [{id:'ability-bolstered-slot',label:'Slot to recover',type:'select',
    options:offeredSlots(actor).map(({key,rank})=>({value:key,label:'Level '+rank+(key==='pact'?' · Pact Magic':'')}))}];
}

export function startWildSurge(battle,actor,rage,random) {
  const {total:roll}=rollDice('1d8',{random,label:surgeName});
  const name=surgeNames[roll-1];
  const pending=surgeChoices.some(entry=>entry.roll===roll) && (roll!==4 || weapons(actor).length>0);
  rage.surge={roll,pending};
  const passive={5:'Creatures that hit you take 1d6 force damage.',6:'You and allies within 10 ft gain +1 AC.',7:'Ground within 15 ft is difficult terrain for enemies.'}[roll];
  const description=pending ? ' Choose its effect on the action bar.' : passive ? ' '+passive : '';
  rage.summary+=(rage.summary ? ' ' : '')+surgeName+' · '+name+'.'+(passive ? ' '+passive : '');
  log(battle,actor.name+' rolls Wild Surge '+roll+' · '+name+'.'+description);
  if (roll!==1) return;
  const temp=rollDice('1d12',{random,label:surgeName+' · Temporary HP'}).total;
  if (temp>(actor.tempHp ?? 0)) {
    Object.assign(actor,{tempHp:temp,tempExpires:null,agathys:null});
    delete actor.tempConcentration;
    log(battle,actor.name+' gains '+temp+' temporary HP.');
  }
}

function surgeDamage(battle,actor,targets,{ability,formula,type,blind=false,map},random) {
  if (!targets.length) return;
  const roll=rollDice(formula,{random,label:surgeName+' · '+type+' damage'});
  const dc=dcFor(actor);
  for (const target of targets) {
    if (!targetable(target)) continue;
    if (isCombatFoe(actor,target)) joinInitiative(battle,target,random);
    const save=savingThrow(target,ability,{battle,dc,map,random,damaging:true});
    if (save.saved) {log(battle,target.name+' saves against Wild Surge ('+save.total+' vs DC '+dc+').');continue;}
    recordDamage(battle,target,roll.total,type,surgeName+' · '+roll.breakdown,false,random,actor,{magical:true,map});
    if (blind && !target.dead) addCondition(battle,target,'Blinded',60,{source:actor.id,until:{when:'start',actor:actor.id,round:battle.round+1}});
  }
}

export function useWildSurge(battle,actor,definition,{target,targets=[],square,weapon,spirit,map},random) {
  if (!wildMagicVisible(actor,definition)) throw Error('That Wild Surge is no longer available.');
  const surge=surgeOf(actor);
  if (definition.target && (surge.roll===8 && target===actor || !visibleTarget(battle,actor,target,map))) throw Error('Choose a valid creature you can see within 30 ft.');
  switch (surge.roll) {
    case 1: {
      const chosen=[...new Set(targets)];
      if (chosen.some(entry=>!visibleTarget(battle,actor,entry,map))) throw Error('Choose creatures you can see within 30 ft.');
      surgeDamage(battle,actor,chosen,{ability:'con',formula:'1d12',type:'necrotic',map},random);
      break;
    }
    case 2:
      if (!map || !square || !Number.isInteger(square.x) || !Number.isInteger(square.y) ||
          !visibleTarget(battle,actor,{...square,sceneKey:map.key},map) || !canStand(battle,actor,square.x,square.y,map) ||
          actor.x===square.x && actor.y===square.y) throw Error('Choose a visible, unoccupied destination within 30 ft.');
      placeToken(battle,actor,square.x,square.y,map);
      checkSpellTethers(battle,map);
      customZoneTriggers(battle,actor,'enter',undefined,random);
      refreshFollowZones(battle,actor,map);
      log(battle,actor.name+' teleports with Wild Surge.');
      break;
    case 3:
      if (!map || !square || ![square.x,square.y].every(Number.isInteger) || square.x<0 || square.x>=map.cols || square.y<0 || square.y>=map.rows ||
          distanceFt(target,square)>5 || !lineClear(battle,target,square,map)) throw Error('Place the spirit within 5 ft of the chosen creature.');
      if (!['Flumph','Pixie'].includes(spirit)) throw Error('Choose a flumph or pixie spirit.');
      (actor.wildSurgeSpirits ??= []).push({...square,sceneKey:actor.sceneKey ?? map.key,spirit});
      log(battle,actor.name+' summons a '+spirit.toLowerCase()+' spirit. It explodes at the end of the turn.');
      break;
    case 4: {
      const chosen=weapons(actor).find(entry=>weaponKey(entry)===weapon);
      if (!chosen) throw Error('Choose a weapon you are holding.');
      surge.weapon=weapon;
      log(battle,actor.name+' infuses '+chosen.name+' with force.');
      break;
    }
    case 8: surgeDamage(battle,actor,[target],{ability:'con',formula:'1d6',type:'radiant',blind:true,map},random);break;
  }
  surge.pending=false;
}

export function finishWildSurgeTurn(battle,actor,map,random) {
  const surge=surgeOf(actor);
  if (surge) surge.pending=false;
  delete actor.wildSurgeReturningWeapon;
  const spirits=actor.wildSurgeSpirits;
  delete actor.wildSurgeSpirits;
  for (const spirit of spirits ?? []) {
    withActionEvent(battle,actor,{action:'Wild Surge · '+spirit.spirit+' explodes',kind:'ability',visualPoint:{x:spirit.x,y:spirit.y}},()=>{
      log(battle,actor.name+'’s '+spirit.spirit.toLowerCase()+' spirit explodes.');
      const targets=battle.actors.filter(target=>targetable(target) && sameScene(target,spirit) && distanceFt(target,spirit)<=5 &&
        lineClear(battle,spirit,target,map));
      surgeDamage(battle,actor,targets,{ability:'dex',formula:'1d6',type:'force',map},random);
    });
  }
}

export function surgingWeapon(actor,weapon) {
  const surge=surgeOf(actor);
  return !actor.wildShape && surge?.weapon && surge.weapon===weaponKey(weapon) && !weapon.unarmed && !weapon.spellAttack ? surge : null;
}

export const returningWildSurgeWeapon = (actor,weapon) => Boolean(weapon && actor.wildSurgeReturningWeapon &&
  weaponKey(weapon)===actor.wildSurgeReturningWeapon);

export function wildSurgeWeapon(actor,weapon) {
  return surgingWeapon(actor,weapon) ? {...weapon,type:'force',magical:true,light:true,thrown:{normalRange:20,longRange:60}} : weapon;
}

export const wildSurgeRetaliates = actor => surgeOf(actor)?.roll===5;

export function wildSurgeRetaliation(battle,actor,attacker,map,random) {
  if (!attacker?.id || attacker===actor || attacker.dead) return;
  const roll=rollDice('1d6',{random,label:surgeName+' · Force Retaliation'});
  recordDamage(battle,attacker,roll.total,'force',surgeName+' · '+roll.breakdown,false,random,actor,{magical:true,map});
}

export function wildSurgeArmor(actor,battle) {
  if (surgeOf(actor)?.roll===6) return 1;
  if (actor.side!=='party') return 0;
  return Number(Boolean(battle?.actors.some(ally=>sameParty(actor,ally) && sameScene(actor,ally) && occupies(actor) && occupies(ally) &&
    surgeOf(ally)?.roll===6 && distanceFt(actor,ally)<=10)));
}

export function wildSurgeTerrainSources(battle,actor) {
  if (actor.altitudeFt>0) return [];
  return battle.actors.filter(source=>surgeOf(source)?.roll===7 && occupies(source) && sameScene(actor,source) &&
    !sameParty(source,actor) && (isCombatFoe(source,actor) || isCombatFoe(actor,source)));
}

export function finishCombatSurges(battle,map,random) {
  for (const actor of battle.actors) if (actor.wildSurgeSpirits || actor.wildSurgeReturningWeapon || surgeOf(actor)) finishWildSurgeTurn(battle,actor,map,random);
}

export function useBolsteringMagic(battle,actor,definition,{target,map},random) {
  if (!bolsterTarget(battle,actor,target,map)) throw Error('Choose yourself or an ally you can touch within 5 ft.');
  if (definition.id==='bolstering-slots' && !canOfferSlot(target)) throw Error('Choose an ally with an expended level 1–3 slot who can receive this benefit.');
  if (definition.id==='bolstering-magic') {
    removeCondition(target,condition(target,bolsterName));
    addCondition(battle,target,bolsterName,600,{source:actor.id,rollModifiers:{attack:'1d3',check:'1d3'},
      summary:'Adds 1d3 to attack rolls and ability checks for 10 minutes.'});
  } else {
    const {total:limit}=rollDice('1d3',{random,label:bolsterName+' · Slot level'});
    const slots=expendedSlots(target,limit).map(({key})=>key);
    if (slots.length) {
      target.bolsteringSlotOffer={limit,source:actor.id,slots};
      log(battle,target.name+' can choose one expended spell slot of level '+limit+' or lower.');
    } else log(battle,target.name+' has no expended spell slot of level '+limit+' or lower.');
  }
  actor.resources.bolsteringMagic.current--;
}

export function claimBolsteredSlot(battle,actor,key) {
  const slot=!actor.bolsteredSlot && offeredSlots(actor).find(entry=>entry.key===key);
  if (!slot) throw Error('Choose an expended slot within the rolled limit.');
  slot.pool.current++;
  actor.bolsteredSlot=true;
  delete actor.bolsteringSlotOffer;
  recordAction(battle,actor,{outcome:'Restored a level '+slot.rank+' slot'});
  log(battle,actor.name+' regains a level '+slot.rank+(slot.key==='pact'?' Pact Magic':' spell')+' slot with Bolstering Magic.');
}
