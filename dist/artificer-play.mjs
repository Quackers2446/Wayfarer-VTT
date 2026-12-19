import {captureImpact,recordAction} from './action-events.mjs';
import {sizeRank} from './actor-space.mjs';
import {artificerLevel, efaElixirs, efaLevel, elixirs, hasArtificerFeature, infusionLimit, infusions, infusionResistanceTypes, knownInfusions, suppliesHeld} from './artificer-rules.mjs';
import {efaArtificerRest} from './efa-artificer.mjs';
import {dismissHomunculiOnDeath} from './class-companions.mjs';
import {afflictionKind,canReact} from './conditions.mjs';
import {actorIsUp, addCondition, canSee, canStand, castSpell, checkSpellTethers, distanceFt, heal, incapacitated,
  log, occupies, placeToken, rollDice, savingThrow} from './combat.mjs';
import {customZoneTriggers,refreshFollowZones} from './custom-spells.mjs';
import {equipmentItem, equippedInfusion} from './equipment.mjs';
import {forcedMove} from './forced-movement.mjs';
import {attunedGear, inventoryKey} from './magic-inventory.mjs';
import {sameParty} from './parties.mjs';

const quantity = item => item.quantity ?? 1;
const has = hasArtificerFeature;
const itemLists = battle => [...battle.actors,...battle.markers ?? []].filter(holder=>holder.items);
export const activeInfusions = (battle,owner) => [
  ...itemLists(battle).flatMap(holder=>holder.items.filter(item=>quantity(item)>0 && item.artificerInfusion?.owner===owner.id)),
  ...battle.actors.filter(actor=>actor.homunculusOwner===owner.id && !actor.dead && !actor.dismissed),
];

export function infusionOptions(battle,actor,name) {
  if (!knownInfusions(actor).includes(name)) return [];
  const recipe=infusions[name];
  if (!recipe.vessel) return [];
  return (actor.items ?? []).filter(item=>{
    if (quantity(item)<=0 || item.magic || item.unidentified || item.attunement || item.enhancement || item.artificerInfusion || item.experimentalElixir) return false;
    const gear=equipmentItem(item), label=item.name.toLowerCase();
    if (gear?.enhancement) return false;
    switch (recipe.vessel) {
      case 'armor': return gear?.kind==='armor';
      case 'defense': return ['armor','shield'].includes(gear?.kind);
      case 'shield': return gear?.kind==='shield';
      case 'robes': return gear?.kind==='armor' || /\brobes?\b/.test(label);
      case 'weapon': return gear?.kind==='weapon';
      case 'ammunition': return gear?.kind==='weapon' && gear.weapon?.property?.includes('A');
      case 'thrown': return gear?.kind==='weapon' && gear.weapon?.property?.includes('T');
      case 'focus': return /\b(?:rod|staff|wand)\b/.test(label) || /quarterstaff/.test(label);
      case 'head': return /\b(?:goggles|cap|hat|spectacles|lenses|glasses)\b/.test(label);
      default: return new RegExp('\\b'+recipe.vessel+'s?\\b').test(label);
    }
  }).map(item=>({value:inventoryKey(item),label:item.name}));
}

export function applyInfusion(battle,actor,name,key,element) {
  if (battle.round || !actor.artificerWorkshop) throw Error('Finish a long rest before infusing an item.');
  if (!infusionOptions(battle,actor,name).some(option=>option.value===key)) throw Error('Choose eligible mundane gear for a learned infusion.');
  if (name==='Resistant Armor' && !infusionResistanceTypes.includes(element)) throw Error('Choose a damage resistance.');
  if (activeInfusions(battle,actor).length>=infusionLimit(actor)) throw Error('End an active infusion to free a slot.');
  if (activeInfusions(battle,actor).some(item=>item.artificerInfusion?.name===name)) throw Error('This infusion is already active.');
  const recipe=infusions[name];
  const item=actor.items.find(entry=>inventoryKey(entry)===key);
  const single=quantity(item)>1 ? {...item,quantity:1} : item;
  if (single!==item) { item.quantity-=1; actor.items.push(single); }
  if (single!==item || !single.instanceId) {
    single.instanceId=crypto.randomUUID();
    single.equipmentOrigin=key;
  }
  single.artificerInfusion={name,owner:actor.id,vessel:recipe.vessel,item:recipe.item,
    ...(recipe.attunement ? {attunement:true,attunedBy:attunedGear(actor).length<3 ? actor.id : undefined} : {}),
    ...(['Enhanced Defense','Enhanced Weapon','Enhanced Arcane Focus','Returning Weapon','Repeating Shot','Radiant Weapon','Repulsion Shield'].includes(name)
      ? {bonus:/^Enhanced /.test(name) && artificerLevel(actor)>=10 ? 2 : 1} : {}),
    ...(recipe.charges ? {charges:recipe.charges,maximum:recipe.charges} : {}),
    ...(name==='Resistant Armor' ? {element} : {}), dc:actor.spellDC ?? 8+(actor.proficiency ?? 2)+(actor.ability?.int ?? 0),
  };
  log(battle,actor.name+' applies '+name+' to '+item.name+'.');
  return single;
}

export function endItemInfusion(battle,actor,key) {
  if (battle.round || !actor.artificerWorkshop) throw Error('Finish a long rest before changing active infusions.');
  const active=activeInfusions(battle,actor);
  const servant=active.find(entry=>entry.id===key && entry.homunculusOwner===actor.id);
  if (servant) { dismissHomunculiOnDeath(battle,servant); actor.homunculusInfusionReady=true; return; }
  const item=active.find(entry=>entry.instanceId===key && entry.artificerInfusion);
  if (!item) throw Error('Choose one of your active infusions.');
  const name=item.artificerInfusion.name;
  delete item.artificerInfusion;
  log(battle,actor.name+' ends '+name+' on '+item.name+'.');
}

export function artificerLongRest(battle,actor,random) {
  efaArtificerRest(battle,actor);
  if (infusionLimit(actor)) actor.artificerWorkshop=true;
  for (const item of actor.items ?? []) {
    const infusion=item.artificerInfusion;
    if (item.efaReplica || quantity(item)<=0 || !infusion?.maximum || infusion.charges>=infusion.maximum) continue;
    const restored=infusion.maximum===1 ? 1 : rollDice(infusion.maximum===6 ? '1d6' : '1d4',
      {random,label:infusion.name+' · recharge'}).total;
    infusion.charges=Math.min(infusion.maximum,infusion.charges+restored);
  }
  delete actor.efaElixirChoices;
  for (const holder of itemLists(battle)) {
    const expired=holder.items.filter(item=>item.experimentalElixir?.owner===actor.id);
    if (!expired.length) continue;
    holder.items=holder.items.filter(item=>item.experimentalElixir?.owner!==actor.id);
    const empty=expired.filter(item=>!item.experimentalElixir.efa).length;
    if (empty) returnFlasks(holder,empty);
  }
  if (!has(actor,'Experimental Elixir') || !suppliesHeld(actor)) return;
  const revised=efaLevel(actor);
  const level=revised || artificerLevel(actor);
  const count=revised ? 2+[5,9,15].filter(rank=>level>=rank).length : level>=15 ? 3 : level>=6 ? 2 : 1;
  for (let i=0;i<count;i++) {
    const roll=rollDice('1d6',{random,label:'Experimental Elixir'}).total;
    if (revised && roll===6) actor.efaElixirChoices=(actor.efaElixirChoices ?? 0)+1;
    else bottleElixir(battle,actor,elixirs[roll-1],true);
  }
}

const isFlask = item => /^(?:empty )?flask(?:s| \(empty\)| or tankard)?$/i.test(item.name);
const emptyFlask = item => quantity(item)>0 && isFlask(item);
export const hasElixirFlask = actor => actor.items?.some(emptyFlask);
export const heldElixirs = actor => (actor.items ?? []).filter(item=>quantity(item)>0 && item.experimentalElixir);

function returnFlasks(holder,count) {
  const flask=holder.items.find(isFlask);
  if (flask) flask.quantity=quantity(flask)+count;
  else holder.items.push({name:'Flask',quantity:count});
}

function bottleElixir(battle,actor,effect,rest) {
  const revised=efaLevel(actor);
  const flask=!revised && actor.items?.find(emptyFlask);
  if (!revised && !flask) {
    if (rest) { log(battle,actor.name+' needs an empty flask to bottle an Experimental Elixir.'); return; }
    throw Error('You need an empty flask.');
  }
  if (flask) flask.quantity=quantity(flask)-1;
  const intelligence=actor.ability?.int ?? 0;
  const item={name:'Experimental Elixir · '+effect,instanceId:crypto.randomUUID(),quantity:1,
    experimentalElixir:{owner:actor.id,effect,intelligence,reagents:!revised && has(actor,'Restorative Reagents'),
      ...(revised ? {efa:revised} : {})}};
  actor.items.push(item);
  log(battle,actor.name+' bottles '+item.name+'.');
}

export function brewElixir(battle,actor,effect,rank) {
  if (!has(actor,'Experimental Elixir') || !suppliesHeld(actor)) throw Error('Carry alchemist’s supplies to brew an elixir.');
  const slot=actor.slots?.[Number(rank)];
  if (!Number.isInteger(Number(rank)) || Number(rank)<1 || !(slot?.current>0)) throw Error('Choose an available spell slot.');
  if (!(efaLevel(actor) ? efaElixirs : elixirs).includes(effect)) throw Error('Choose an elixir effect.');
  bottleElixir(battle,actor,effect,false);
  slot.current--;
}

export function chooseRestElixir(battle,actor,effect) {
  if (!(actor.efaElixirChoices>0) || !efaElixirs.includes(effect)) throw Error('Choose a valid effect for a rolled elixir.');
  bottleElixir(battle,actor,effect,false);
  actor.efaElixirChoices--;
}

export function canAdministerElixir(actor,target,revised) {
  return !target.dead && occupies(target) && (target===actor || distanceFt(actor,target)<=5 &&
    (revised || sameParty(actor,target) && (!actorIsUp(target) || incapacitated(target))));
}

export function drinkElixir(battle,actor,target,key,form,random) {
  const item=heldElixirs(actor).find(entry=>inventoryKey(entry)===key);
  if (!item) throw Error('Choose an elixir you carry.');
  target ??= actor;
  const {effect,intelligence,reagents,efa}=item.experimentalElixir;
  if (!canAdministerElixir(actor,target,efa)) throw Error(efa ? 'Drink the elixir or administer it to a creature within 5 ft.' :
    'Drink the elixir or administer it to an incapacitated ally within 5 ft.');
  const tier=efa>=15 ? 2 : efa>=9 ? 1 : 0;
  const name='Elixir of '+effect;
  switch (effect) {
    case 'Healing': {
      const restored=heal(target,Math.max(0,rollDice(efa ? (2+tier)+'d8' : '2d4',{random,label:name}).total+intelligence));
      captureImpact(battle,target,{amount:restored,healing:true});
      log(battle,target.name+' regains '+restored+' HP.');
      break;
    }
    case 'Swiftness': addCondition(battle,target,name,3600,{mods:{speedBonus:10+5*tier}}); break;
    case 'Resilience': addCondition(battle,target,name,[600,3600,28800][tier],{mods:{acBonus:1}}); break;
    case 'Boldness': addCondition(battle,target,name,[60,600,3600][tier],{rollModifiers:{attack:'1d4',save:'1d4'}}); break;
    case 'Flight': addCondition(battle,target,name,600,{mods:{flySpeed:10+10*tier}}); break;
    case 'Transformation':
      if (!['Aquatic Adaptation','Change Appearance','Natural Weapons'].includes(form)) throw Error('Choose a transformation.');
      addCondition(battle,target,name+' · '+form,600,{elixirForm:form});
      break;
  }
  if (reagents) {
    const amount=Math.max(1,rollDice('2d6',{random,label:'Restorative Reagents'}).total+intelligence);
    if (amount>(target.tempHp ?? 0)) {
      target.tempHp=amount;
      delete target.tempExpires;
      delete target.agathys;
    }
    log(battle,target.name+' has '+target.tempHp+' temporary HP.');
  }
  actor.items=actor.items.filter(entry=>entry!==item);
  if (!efa) returnFlasks(actor,1);
  log(battle,target.name+' drinks '+name+'.');
}

export function restorativeReagents(battle,actor,target,affliction,map,random) {
  if (!suppliesHeld(actor)) throw Error('Carry alchemist’s supplies to cast with Restorative Reagents.');
  const cureCondition=affliction==='Disease' ? target.conditions?.find(effect=>afflictionKind(effect)==='disease')?.name ?? affliction : affliction;
  const revised=efaLevel(actor)>0;
  return castSpell(battle,actor,target,{name:'Lesser Restoration',key:'lesser restoration',reference:(revised ? 'xphb' : 'phb')+'|lesser restoration',
    edition:revised ? '2024' : '2014',level:2,castingAbility:'int',castUsage:{resource:'restorativeReagents'}},0,{map,cureCondition},random);
}

export function refuelSpellSlot(battle,actor,rank) {
  const infusion=equippedInfusion(actor,'Spell-Refueling Ring');
  const slot=actor.slots?.[Number(rank)];
  if (!infusion?.charges || !Number.isInteger(Number(rank)) || rank<1 || rank>3 || !(slot?.current<slot?.maximum)) {
    throw Error('Wear a charged Spell-Refueling Ring and choose an expended slot of level 1–3.');
  }
  infusion.charges--;
  slot.current++;
  log(battle,actor.name+' restores one level '+rank+' slot with the Spell-Refueling Ring.');
}

export function mindSharpener(battle,actor) {
  const infusion=equippedInfusion(actor,'Mind Sharpener');
  if (!infusion?.charges || !canReact(actor)) return false;
  infusion.charges--;
  actor.reactionUsed=true;
  log(battle,actor.name+' uses Mind Sharpener to keep concentration.');
  return true;
}

export function strengthArmorBonus(battle,actor,result,dc) {
  const infusion=equippedInfusion(actor,'Armor of Magical Strength');
  const bonus=actor.ability?.int ?? 0;
  if (!infusion?.charges || result.kept===1 || result.kept===20 || result.total>=dc || result.total+bonus<dc) return;
  infusion.charges--;
  result.total+=bonus;
  result.breakdown+=' + '+bonus+' Armor of Magical Strength';
  if (battle) log(battle,actor.name+' spends a charge of Armor of Magical Strength.');
}

export function flashOfGenius(battle,target,roll,dc,map) {
  if (!battle || !occupies(target) || roll.total>=dc) return;
  const helpers=battle.actors.filter(actor=>actor.flashOfGeniusArmed && has(actor,'Flash of Genius') &&
    actor.resources?.flashOfGenius?.current>0 && actorIsUp(actor) && occupies(actor) && (!battle.round || canReact(actor)) &&
    roll.total+geniusBonus(actor)>=dc && (actor===target || sameParty(actor,target) &&
      distanceFt(actor,target)<=30 && map && canSee(battle,actor,target,map)));
  const helper=helpers.sort((a,b)=>geniusBonus(a)-geniusBonus(b))[0];
  if (!helper) return;
  const bonus=geniusBonus(helper);
  helper.resources.flashOfGenius.current--;
  if (battle.round) helper.reactionUsed=true;
  roll.total+=bonus;
  roll.breakdown+=' + '+bonus+' Flash of Genius';
  log(battle,helper.name+' uses Flash of Genius.');
}
const geniusBonus=actor=>efaLevel(actor) ? Math.max(1,actor.ability?.int ?? 0) : actor.ability?.int ?? 0;

export function resistKnockdown(battle,actor) {
  const infusion=equippedInfusion(actor,'Armor of Magical Strength');
  if (!infusion?.charges || !canReact(actor)) return false;
  infusion.charges--;
  actor.reactionUsed=true;
  log(battle,actor.name+' stays standing with Armor of Magical Strength.');
  return true;
}

export function infusedHitReaction(battle,actor,attacker,ranged,map,random) {
  if (!canReact(actor) || !actorIsUp(actor) || !actorIsUp(attacker) || !map) return;
  const shield=!ranged && equippedInfusion(actor,'Repulsion Shield');
  if (shield?.charges && distanceFt(actor,attacker)<=(shield.source==='EFA' ? 5 : 15) &&
      (shield.source!=='EFA' || sizeRank(attacker)<=sizeRank({creatureSize:'L'}))) {
    actor.reactionUsed=true;
    shield.charges--;
    log(battle,actor.name+' reacts with their Repulsion Shield.');
    forcedMove(battle,attacker,actor,15,map,{random});
    return;
  }
  const radiant=equippedInfusion(actor,'Radiant Weapon') ?? equippedInfusion(actor,'Dazzling Weapon');
  if (radiant?.charges && !attacker.conditions?.some(effect=>effect.name==='Blinded')) {
    actor.reactionUsed=true;
    radiant.charges--;
    log(battle,actor.name+' flashes their Radiant Weapon.');
    if (!savingThrow(attacker,'con',{battle,dc:radiant.dc,map,random}).saved) {
      addCondition(battle,attacker,'Blinded',12,{source:actor.id,until:{when:'end',actor:attacker.id,round:battle.round+1}});
    }
  }
}

const windingStamp = battle => (battle.combatId ?? '')+':'+battle.round;
export function rememberWindingPath(battle,actor,from) {
  if (!battle.round || !equippedInfusion(actor,'Boots of the Winding Path')) return;
  const stamp=windingStamp(battle);
  if (actor.windingPath?.stamp!==stamp) actor.windingPath={stamp,cells:[]};
  if (!actor.windingPath.cells.some(cell=>cell.x===from.x && cell.y===from.y)) actor.windingPath.cells.push(from);
}

export function windingPathOptions(battle,actor,map) {
  if (!map || !equippedInfusion(actor,'Boots of the Winding Path') || actor.windingPath?.stamp!==windingStamp(battle)) return [];
  return actor.windingPath.cells.filter(point=>distanceFt(actor,point)>0 && distanceFt(actor,point)<=15 &&
    canSee(battle,actor,point,map) && canStand(battle,actor,point.x,point.y,map));
}

export function returnThroughWindingPath(battle,actor,key,map,random) {
  const point=windingPathOptions(battle,actor,map).find(cell=>cell.x+':'+cell.y===key);
  if (!point) throw Error('Choose a visible, empty square you occupied this turn within 15 ft.');
  const from={x:actor.x,y:actor.y};
  placeToken(battle,actor,point.x,point.y,map);
  rememberWindingPath(battle,actor,from);
  customZoneTriggers(battle,actor,'enter',from,random);
  refreshFollowZones(battle,actor,map);
  checkSpellTethers(battle,map);
  recordAction(battle,actor,{kind:'move',action:'Winding Path',from,path:[point]});
  log(battle,actor.name+' teleports with the Boots of the Winding Path.');
}
