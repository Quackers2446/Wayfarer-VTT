// Resolution for the class abilities that spend shared resources: Rage, Reckless Attack, Lay on Hands, Divine Smite,
// Arcane Recovery, Font of Magic conversions and Channel Divinity: Turn Undead. class-actions.mjs merges these definitions
// into the hotbar list and calls `resolveAbility` after its own turn and action validation.
import {
  actorIsUp, addCondition, advanceTime, applyDamage, canSee, condition, distanceFt, endConcentration, endWildShape, heal, joinInitiative, lineClear, log, occupies,
  recordDamage, removeCondition, rollDice, rollStrike, roomToGrow, saveDamageOutcome, savingThrow, settleHeights,
} from "./combat.mjs";
import {afflictionKind, modsOf} from "./conditions.mjs";
import {equippedInfusion,wearsHeavyArmor} from "./equipment.mjs";
import {wornWondrous} from './wondrous-items.mjs';
import {sceneLighting} from './adventure-lighting.mjs';
import {isCombatFoe, sameParty} from "./parties.mjs";
import {captureImpact, recordAction} from "./action-events.mjs";
import {
  RAGE, RAGE_SECONDS, RECKLESS, SLOT_COSTS, arcaneRecoveryBudget, challengeRating, destroyUndeadCR, hasClassTrait, isRaging, rageDamageBonus,
  levelOf, longDeathResource, rageMods, recklessEntry, smiteDice, wholeNumber,
} from "./class-core.mjs";

import {createHomunculus,homunculusFields,homunculusOf,orderHomunculus} from "./class-companions.mjs";
import {activeInfusions,applyInfusion,brewElixir,chooseRestElixir,drinkElixir,endItemInfusion,hasElixirFlask,heldElixirs,
  infusionOptions,refuelSpellSlot,restorativeReagents,returnThroughWindingPath,windingPathOptions} from './artificer-play.mjs';
import {efaElixirs,efaLevel,elixirs,hasArtificerFeature,infusionLimit,infusionResistanceTypes,knownInfusions,suppliesHeld} from './artificer-rules.mjs';
import {efaActions,efaActionVisible,efaFields,efaReason,useEfaAction} from './efa-artificer.mjs';
import {inventoryKey,itemIdentity} from './magic-inventory.mjs';
import {subclassDefinitions,subclassHidden,subclassReason,subclassVisible,useSubclassAbility} from './subclass-actions.mjs';
import {abjureExtraplanar,callWildCompanion,divineSense,momentaryStasis,ownedSpirit,placeSpirit,spiritChoices,watchersWill} from './subclass-play.mjs';
import {summonForms} from './summons.mjs';
import {applyWildShape,beastChoice,beastChoiceSorts,eligibleWildShapes} from "./wild-shape.mjs";
import {claimBolsteredSlot,startWildSurge,useBolsteringMagic,useWildSurge,wildMagicFields,wildMagicVisible} from './wild-magic-barbarian.mjs';
import {wildMagicActions} from './wild-magic-actions.mjs';
import {bindLoreholdCompanion,hasLoreholdStrike,historyBenefits,loreholdCompanion,loreholdSpirits,
  orderLoreholdCompanion,restoreLoreholdCompanion,useHistoryWhims} from './lorehold-play.mjs';

export const abilityDefinitions = [
  ...wildMagicActions,
  {id:"rage",name:"Rage",feature:"Rage",timing:"bonus",resource:"rage",cost:1},
  {id:"end-rage",name:"End Rage",feature:"Rage",timing:"free"},
  {id:"reckless",name:"Reckless Attack",feature:"Reckless Attack",timing:"free"},
  {id:"lay-on-hands",name:"Lay on Hands",feature:"Lay on Hands",timing:"action",resource:"layOnHands",cost:1,target:"ally-or-self",fields:"lay-on-hands",outOfCombat:true},
  {id:"divine-smite",name:"Divine Smite",feature:"Divine Smite",timing:"hit",fields:"slot-rank"},
  {id:"arcane-recovery",name:"Arcane Recovery",feature:"Arcane Recovery",timing:"free",resource:"arcaneRecovery",cost:1,fields:"recovery",outOfCombat:true},
  {id:"slot-to-points",name:"Font of Magic · Slot to points",feature:"Font of Magic",timing:"bonus",fields:"slot-rank",outOfCombat:true},
  {id:"points-to-slot",name:"Font of Magic · Create slot",feature:"Font of Magic",timing:"bonus",fields:"slot-rank",outOfCombat:true},
  {id:"natural-recovery",name:"Natural Recovery",feature:"Natural Recovery",timing:"free",resource:"naturalRecovery",cost:1,fields:"recovery",outOfCombat:true},
  {id:"wild-shape",name:"Wild Shape",feature:"Wild Shape",timing:"action",resource:"wildShape",cost:1,fields:"wild-shape",outOfCombat:true},
  {id:"elemental-wild-shape",name:"Elemental Wild Shape",feature:"Elemental Wild Shape",timing:"bonus",resource:"wildShape",cost:2,fields:"wild-shape",outOfCombat:true},
  {id:"beast-multiattack",name:"Multiattack",feature:"Wild Shape",timing:"action"},
  {id:"end-wild-shape",name:"Revert to normal form",feature:"Wild Shape",timing:"bonus",outOfCombat:true},
  {id:'wild-companion',name:'Wild Companion',feature:'Wild Companion',timing:'action',resource:'wildShape',cost:1,fields:'familiar-form',point:true,outOfCombat:true},
  {id:"wild-shape-heal",name:"Heal Wild Shape",feature:"Combat Wild Shape",timing:"bonus",fields:"slot-rank",outOfCombat:true},
  {id:"homunculus-create",name:"Infuse Homunculus Servant",feature:"Homunculus Servant",timing:"free",fields:"homunculus-gem",outOfCombat:true},
  {id:"homunculus-order",name:"Command Homunculus",feature:"Homunculus Servant",timing:"bonus",target:"enemy",fields:"homunculus-order"},
  {id:"homunculus-mend",name:"Mend Homunculus",feature:"Homunculus Servant",timing:"free",outOfCombat:true},
  {id:'artificer-infuse',name:'Infuse Item',feature:'Infuse Item',timing:'free',fields:'infusion',outOfCombat:true},
  {id:'artificer-uninfuse',name:'End Infusion',feature:'Infuse Item',timing:'free',fields:'end-infusion',outOfCombat:true},
  {id:'artificer-brew',name:'Brew Experimental Elixir',feature:'Experimental Elixir',timing:'action',fields:'brew-elixir',outOfCombat:true},
  {id:'artificer-drink',name:'Drink or Administer Elixir',itemAction:true,timing:'action',fields:'drink-elixir',target:'ally-or-self',outOfCombat:true},
  {id:'efa-drink',name:'Drink or Administer Elixir',itemAction:true,timing:'bonus',fields:'drink-elixir',target:'creature',outOfCombat:true},
  {id:'efa-rest-elixir',name:'Choose Rest Elixir',itemAction:true,timing:'free',fields:'efa-rest-elixir',outOfCombat:true},
  {id:'artificer-restore',name:'Restorative Reagents',feature:'Restorative Reagents',timing:'action',fields:'restorative-reagents',target:'ally-or-self',outOfCombat:true},
  {id:'artificer-refuel',name:'Spell-Refueling Ring',itemAction:true,timing:'action',fields:'refuel-ring',outOfCombat:true},
  {id:'artificer-winding-path',name:'Boots of the Winding Path',itemAction:true,timing:'bonus',fields:'winding-path'},
  {id:'artificer-radiance',name:'Toggle Radiant Weapon Light',itemAction:true,timing:'bonus',outOfCombat:true},
  {id:'wondrous-flame',name:'Flame Tongue · Light or Douse',itemAction:true,timing:'bonus',outOfCombat:true},
  {id:'wondrous-boots',name:'Boots of Speed · Click Heels',itemAction:true,timing:'bonus',outOfCombat:true},
  {id:'wondrous-bat',name:'Cloak of the Bat · Spread or Fold',itemAction:true,timing:'bonus',outOfCombat:true},
  {id:'wondrous-wings',name:'Winged Boots · Take Wing or Land',itemAction:true,timing:'bonus',outOfCombat:true},
  {id:'efa-dazzling',name:'Toggle Dazzling Weapon Light',itemAction:true,timing:'bonus',outOfCombat:true},
  {id:'artificer-flash',name:'Flash of Genius',feature:'Flash of Genius',timing:'free',outOfCombat:true},
  {id:"lorehold-bind",name:"Bond Ancient Companion",feature:"Ancient Companion",timing:"free",fields:"lorehold-spirit",point:true,outOfCombat:true},
  {id:"lorehold-order",name:"Command Ancient Companion",feature:"Ancient Companion",timing:"bonus",fields:"lorehold-order",target:"enemy"},
  {id:"lorehold-light",name:"Command Healer’s Light",feature:"Ancient Companion",timing:"bonus",target:"party"},
  {id:"lorehold-restore",name:"Restore Ancient Companion",feature:"Ancient Companion",timing:"action",fields:"slot-rank",outOfCombat:true},
  {id:"lorehold-strike",name:"Lessons of the Past · Weapon strike",feature:"Lessons of the Past",timing:"free",target:"enemy",fields:"lorehold-weapon"},
  {id:"lorehold-history",name:"History’s Whims",feature:"History’s Whims",timing:"bonus",fields:"lorehold-history"},
  {id:"lorehold-history-renew",name:"History’s Whims · Choose next benefit",feature:"History’s Whims",timing:"free",fields:"lorehold-history"},
  {id:'divine-sense',name:'Divine Sense',feature:'Divine Sense',timing:'action',resource:'divineSense',cost:1,outOfCombat:true},
  {id:"turn-undead",name:"Channel Divinity · Turn Undead",feature:"Channel Divinity: Turn Undead",timing:"action",resource:"channelDivinity",cost:1},
  {id:'watchers-will',name:"Watcher's Will",feature:"Watcher's Will",timing:'action',resource:'channelDivinity',cost:1,area:30,outOfCombat:true},
  {id:'abjure-extraplanar',name:'Abjure the Extraplanar',feature:'Abjure the Extraplanar',timing:'action',resource:'channelDivinity',cost:1},
  {id:'chronal-shift',name:'Arm Chronal Shift',feature:'Chronal Shift',timing:'free',outOfCombat:true},
  {id:'momentary-stasis',name:'Momentary Stasis',feature:'Momentary Stasis',timing:'action',resource:'momentaryStasis',cost:1,target:'creature'},
  {id:'hour-of-reaping',name:'Hour of Reaping',feature:'Hour of Reaping',timing:'action',instant:false,longDeath:true},
  {id:'touch-of-the-long-death',name:'Touch of the Long Death',feature:'Touch of the Long Death',timing:'action',
    resource:'ki',cost:1,maxCost:10,target:'creature',fields:'long-death-ki',longDeath:true},
  {id:'spirit-totem',name:'Spirit Totem',feature:'Spirit Totem',timing:'bonus',resource:'spiritTotem',cost:1,point:true,fields:'spirit-totem',outOfCombat:true},
  {id:'move-spirit-totem',name:'Move Spirit Totem',feature:'Spirit Totem',timing:'bonus',point:true,outOfCombat:true},
  ...efaActions,
  ...subclassDefinitions,
];
export const abilityIds = new Set(abilityDefinitions.map(({id}) => id));

const pool = (actor,key) => actor.resources?.[key];
const unlimited = (resource) => Boolean(resource?.unlimited);
const spend = (resource,amount) => {if (!unlimited(resource)) resource.current -= amount;};
const longDeathPoints = actor => {
  const resource=pool(actor,longDeathResource(actor));
  return Math.min(10,resource?.unlimited ? 10 : resource?.current ?? 0);
};
const longDeathDC = actor => 8+(actor.proficiency ?? 2)+(actor.ability?.wis ?? 0);

export function longDeathTarget(battle,actor,target,map) {
  return Boolean(target && target.id!==actor.id && occupies(actor) && occupies(target) &&
    !target.untargetable && !modsOf(target).banished &&
    (!actor.sceneKey || !target.sceneKey || actor.sceneKey===target.sceneKey) &&
    distanceFt(actor,target)<=5 && lineClear(battle,actor,target,map));
}

export function abilityVisible(actor,definition) {
  if (subclassHidden(actor,definition)) return false;
  if (definition.roll || definition.id==='claim-bolstered-slot') return wildMagicVisible(actor,definition);
  if (definition.fields==='efa') return efaActionVisible(actor,definition);
  if (['artificer-drink','efa-drink'].includes(definition.id)) return availableElixirs(actor,definition).length>0;
  if (definition.id==='efa-rest-elixir') return actor.efaElixirChoices>0;
  if (definition.id.startsWith('artificer-') && definition.feature && !hasArtificerFeature(actor,definition.feature)) return false;
  if (definition.id === 'artificer-refuel') return Boolean(equippedInfusion(actor,'Spell-Refueling Ring'));
  if (definition.id === 'artificer-winding-path') return Boolean(equippedInfusion(actor,'Boots of the Winding Path'));
  if (definition.id === 'artificer-radiance') return Boolean(equippedInfusion(actor,'Radiant Weapon'));
  if (definition.id === 'wondrous-flame') return Boolean(wornWondrous(actor,'flame-tongue'));
  if (definition.id === 'wondrous-boots') return Boolean(wornWondrous(actor,'boots-of-speed'));
  if (definition.id === 'wondrous-bat') return Boolean(wornWondrous(actor,'cloak-of-the-bat'));
  if (definition.id === 'wondrous-wings') return Boolean(wornWondrous(actor,'winged-boots'));
  if (definition.id === 'efa-dazzling') return Boolean(equippedInfusion(actor,'Dazzling Weapon'));
  if (definition.id === "rage") return !isRaging(actor);
  if (definition.id === "end-rage") return isRaging(actor);
  if (definition.id === "homunculus-mend") return actor.spells?.some(spell => /^mending$/i.test(spell.name));
  if (definition.id === "beast-multiattack") return Boolean(actor.wildShape && actor.beastMultiattack?.length);
  if (["end-wild-shape","wild-shape-heal"].includes(definition.id)) return Boolean(actor.wildShape);
  if (definition.id==="lorehold-light") return actor.loreholdLessons==='Healer';
  if (definition.id==="lorehold-strike") return actor.loreholdLessons==='Warrior';
  return true;
}
const availableElixirs=(actor,definition)=>heldElixirs(actor).filter(item=>Boolean(item.experimentalElixir.efa)===(definition.id==='efa-drink'));

/** Every slot a Divine Smite could spend: ordinary ranks first, then Pact Magic. */
export function smiteSlots(actor) {
  const slots = Object.entries(actor.slots ?? {}).filter(([rank,slot]) => Number(rank) > 0 && slot.current > 0)
    .map(([rank,slot]) => ({value:String(rank),rank:Number(rank),label:"Level "+rank+" slot · "+slot.current+" left"}))
    .sort((a,b) => a.rank-b.rank);
  const pact = pool(actor,"pactMagic");
  if (pact?.current > 0) slots.push({value:"pact",rank:pact.slotLevel,label:"Pact Magic · level "+pact.slotLevel+" · "+pact.current+" left"});
  return slots;
}

/** Ordinary slots (any rank) that Font of Magic can convert into sorcery points. */
const convertibleSlots = (actor) => Object.entries(actor.slots ?? {}).filter(([rank,slot]) => Number(rank) > 0 && slot.current > 0)
  .map(([rank,slot]) => ({value:String(rank),rank:Number(rank),label:"Level "+rank+" slot · "+slot.current+" left"})).sort((a,b) => a.rank-b.rank);

const affordableSlots = (actor) => {
  const points = pool(actor,"sorcery-points")?.current ?? 0;
  return Object.entries(SLOT_COSTS).filter(([,cost]) => cost <= points)
    .map(([rank,cost]) => ({value:rank,rank:Number(rank),label:"Level "+rank+" slot · "+cost+" sorcery points"}));
};

export function activeSmiteWindow(battle,actor) {
  const window = actor.smiteWindow;
  if (!window || window.round !== battle.round || (window.combatId ?? null) !== (battle.combatId ?? null)) return null;
  const target = battle.actors.find(({id}) => id === window.target);
  return target && actorIsUp(target) && occupies(target) ? {...window,creature:target} : null;
}

/** Slots Arcane Recovery could still restore, by rank (1-5). */
const recoverable = (actor) => Object.entries(actor.slots ?? {}).filter(([rank,slot]) => Number(rank) >= 1 && Number(rank) <= 5 && slot.maximum > slot.current)
  .map(([rank,slot]) => ({rank:Number(rank),missing:slot.maximum-slot.current}));

const recoveryBudget = (actor,definition) => definition.id === "natural-recovery" ?
  Math.ceil(levelOf(actor,"Druid")/2) : arcaneRecoveryBudget(actor);

function undeadNearby(battle,actor,map) {
  return battle.actors.filter((target) => target.side !== actor.side && target.side !== "neutral" && occupies(target) && actorIsUp(target) &&
    String(target.creatureType ?? "").toLowerCase() === "undead" && distanceFt(actor,target) <= 30 &&
    (!condition(target,"Deafened") || !condition(target,"Blinded") && canSee(battle,target,actor,map)));
}

/** A player-facing reason this ability cannot be used right now, or "" when it can. */
export function abilityReason(actor,battle,definition,map) {
  if (subclassVisible(definition)) return subclassReason(actor,battle,definition);
  if (definition.fields==='efa') return efaReason(battle,actor,definition.id,map);
  switch (definition.id) {
    case 'chronal-shift': return actor.chronalShiftArmed || pool(actor,'chronalShift')?.current ? '' : 'No uses remain until a long rest.';
    case 'move-spirit-totem': return ownedSpirit(battle,actor) ? '' : 'Summon a Spirit Totem first.';
    case 'artificer-infuse':
    case 'artificer-uninfuse': {
      if (battle.round || !actor.artificerWorkshop) return 'Finish a long rest before changing infusions.';
      const active=activeInfusions(battle,actor);
      if (definition.id==='artificer-uninfuse') return active.length ? '' : 'You have no active infusions.';
      if (active.length>=infusionLimit(actor)) return 'End an active infusion to free a slot.';
      return infusionChoices(battle,actor).length ? '' : 'Learn an infusion and carry eligible mundane gear.';
    }
    case 'artificer-brew':
      if (!suppliesHeld(actor)) return 'Carry alchemist’s supplies.';
      if (!efaLevel(actor) && !hasElixirFlask(actor)) return 'Carry an empty flask.';
      return convertibleSlots(actor).length ? '' : 'No spell slot remains.';
    case 'artificer-restore':
      if (!suppliesHeld(actor)) return 'Carry alchemist’s supplies.';
      return pool(actor,'restorativeReagents')?.current>0 ? '' : 'No uses remain until the next long rest.';
    case 'artificer-refuel':
      if (!equippedInfusion(actor,'Spell-Refueling Ring')?.charges) return 'The ring recharges after a long rest.';
      return recoverable(actor).some(slot=>slot.rank<=3) ? '' : 'No expended slots of level 1–3.';
    case 'artificer-winding-path': return windingPathOptions(battle,actor,map).length ? '' : 'Move to create a path to return along.';
    case 'artificer-flash': return actor.flashOfGeniusArmed || pool(actor,'flashOfGenius')?.current ? '' : 'No uses remain until the next long rest.';
    case "rage":
      if (isRaging(actor)) return "Already raging.";
      if (wearsHeavyArmor(actor)) return "Rage cannot be used while wearing heavy armor.";
      return "";
    case "end-rage": return isRaging(actor) ? "" : "Not raging.";
    case "reckless":
      if (!battle.round) return "Use Reckless Attack on your turn in combat.";
      if (recklessEntry(actor)) return "Reckless Attack is already declared this turn.";
      if (battle.attacksMade > 0) return "Declare Reckless Attack before your first attack this turn.";
      return "";
    case "lay-on-hands": return pool(actor,"layOnHands")?.current > 0 ? "" : "No Lay on Hands points remain.";
    case "divine-smite":
      if (!activeSmiteWindow(battle,actor)) return "Hit a creature with a melee weapon attack first.";
      return smiteSlots(actor).length ? "" : "No spell slot remains for Divine Smite.";
    case "arcane-recovery":
    case "natural-recovery":
      if (battle.round) return definition.name+" is used after a short rest, outside combat.";
      if (!actor[definition.resource+"Ready"]) return "Finish a short rest first. "+definition.name+" is used once per long rest.";
      return recoverable(actor).length ? "" : "No expended spell slots of 5th level or lower to recover.";
    case "slot-to-points": {
      const points = pool(actor,"sorcery-points");
      if (!points) return "No sorcery points.";
      if (points.current >= points.maximum) return "Sorcery points are already full.";
      return convertibleSlots(actor).length ? "" : "No spell slot remains to convert.";
    }
    case "points-to-slot": return affordableSlots(actor).length ? "" : "Not enough sorcery points (a 1st-level slot costs 2).";
    case "homunculus-create":
      if (homunculusOf(battle,actor)) return "Your Homunculus Servant is already active.";
      if (!actor.homunculusInfusionReady) return "Finish a long rest before applying this infusion.";
      if (activeInfusions(battle,actor).length>=infusionLimit(actor)) return 'End an active infusion to free a slot.';
      return homunculusFields(actor).length ? "" : "You need a gem or crystal worth at least 100 gp.";
    case "homunculus-order": return homunculusOf(battle,actor) ? "" : "Infuse a Homunculus Servant first.";
    case "lorehold-bind": return !battle.round && actor.loreholdRestReady ? "" : "Finish a short or long rest first.";
    case "lorehold-order":
    case "lorehold-light": return loreholdCompanion(battle,actor) ? "" : "Bond with an Ancient Companion first.";
    case "lorehold-restore": {
      const companion=loreholdCompanion(battle,actor);
      if (!companion || companion.hp===companion.maxHp) return "There is no injured Ancient Companion to restore.";
      return smiteSlots(actor).length ? "" : "No spell slot remains.";
    }
    case "lorehold-strike": return hasLoreholdStrike(battle,actor) ? "" : "Cast a cantrip with your action first.";
    case "lorehold-history": {
      if (actor.historyWhims?.expires>(battle.elapsed??0)) return "History’s Whims is already active.";
      return pool(actor,"historyWhims")?.current>0 || smiteSlots(actor).some(slot=>slot.rank>=4)
        ? "" : "No use or spell slot of level 4 or higher remains.";
    }
    case "lorehold-history-renew": return actor.historyWhims?.expires>(battle.elapsed??0) ?
      "" : "Activate History’s Whims first.";
    case "homunculus-mend": {
      if (battle.round) return "Mending takes one minute. Finish combat first.";
      const servant = homunculusOf(battle,actor);
      return servant && servant.hp < servant.maxHp ? "" : "There is no damaged Homunculus Servant to mend.";
    }
    case "wild-shape":
    case "elemental-wild-shape":
      return occupies(actor) ? "" : "Place the druid on the map first.";
    case "beast-multiattack": return actor.wildShape && actor.beastMultiattack?.length ? "" : "This form has no supported Multiattack.";
    case "end-wild-shape": return actor.wildShape ? "" : "You are already in your normal form.";
    case "wild-shape-heal":
      if (!actor.wildShape) return "Assume a Wild Shape form first.";
      if (actor.hp >= actor.maxHp) return "The form is already at full hit points.";
      return smiteSlots(actor).length ? "" : "No spell slot remains.";
    case "turn-undead": return undeadNearby(battle,actor,map).length ? "" : "No undead within 30 feet that can see or hear you.";
    default: return "";
  }
}

/** Descriptors the sheet and hotbar render for abilities that need a choice. */
const selectAbility = (id,label,options) => ({id,label,type:'select',options});
const namedOptions = names => names.map(name=>({value:name,label:name}));
function infusionChoices(battle,actor) {
  const active=new Set(activeInfusions(battle,actor).map(item=>item.artificerInfusion?.name));
  return knownInfusions(actor).filter(name=>!active.has(name)).flatMap(name=>infusionOptions(battle,actor,name)
    .map(({value,label})=>({value:JSON.stringify([name,value]),label:name+' · '+label})));
}

export function abilityFields(actor,battle,definition,map) {
  switch (definition.fields) {
    case 'wild-surge-spirit':
    case 'wild-surge-weapon':
    case 'bolstered-slot': return wildMagicFields(actor,definition);
    case 'long-death-ki': return [{id:'ability-ki',label:longDeathResource(actor)==='ki' ? 'Ki points to spend' : 'Focus Points to spend',
      type:'number',min:1,max:longDeathPoints(actor),value:1}];
    case 'spirit-totem': return [selectAbility('ability-spirit','Spirit',namedOptions(spiritChoices))];
    case 'familiar-form': return [selectAbility('ability-form','Familiar form',namedOptions(summonForms('familiar')))];
    case 'efa': return efaFields(battle,actor,definition.id,map);
    case 'efa-rest-elixir': return [selectAbility('ability-item','Elixir',namedOptions(efaElixirs))];
    case 'infusion': return [selectAbility('ability-item','Infusion and item',infusionChoices(battle,actor)),
      ...(knownInfusions(actor).includes('Resistant Armor') ? [selectAbility('ability-element','Resistant Armor damage type',namedOptions(infusionResistanceTypes))] : [])];
    case 'end-infusion': return [selectAbility('ability-item','Active infusion',activeInfusions(battle,actor)
      .map(item=>({value:item.instanceId ?? item.id,label:item.artificerInfusion ? item.artificerInfusion.name+' · '+item.name : item.name})))];
    case 'brew-elixir': return [selectAbility('ability-item','Elixir',namedOptions(efaLevel(actor) ? efaElixirs : elixirs)),
      selectAbility('ability-rank','Spell slot',convertibleSlots(actor))];
    case 'drink-elixir': return [selectAbility('ability-item','Elixir',availableElixirs(actor,definition).map(item=>({value:inventoryKey(item),label:itemIdentity(item)}))),
      ...(availableElixirs(actor,definition).some(item=>item.experimentalElixir.effect==='Transformation') ?
        [selectAbility('ability-form','Transformation effect',namedOptions(['Aquatic Adaptation','Change Appearance','Natural Weapons']))] : [])];
    case 'restorative-reagents': return [selectAbility('ability-cure','Effect to end',namedOptions(['Blinded','Deafened','Paralyzed','Poisoned',...(efaLevel(actor) ? [] : ['Disease'])]))];
    case 'refuel-ring': return [selectAbility('ability-rank','Recover spell slot',recoverable(actor).filter(({rank})=>rank<=3)
      .map(({rank})=>({value:String(rank),label:'Level '+rank})))];
    case 'winding-path': return [selectAbility('ability-item','Return to square',windingPathOptions(battle,actor,map)
      .map(({x,y})=>({value:x+':'+y,label:'Column '+(x+1)+' · Row '+(y+1)})))];
    case "lay-on-hands": {
      const points = pool(actor,"layOnHands")?.current ?? 0;
      return [
        {id:"ability-amount",label:"Hit points to restore ("+points+" available)",type:"number",min:1,max:points,value:Math.min(points,5)},
        {id:"ability-cure",label:"Or neutralize (5 points)",type:"select",options:[
          {value:"",label:"Restore hit points"},{value:"poison",label:"Neutralize a poison"},{value:"disease",label:"Cure a disease"}]},
      ];
    }
    case "slot-rank": {
      const spellSlots=["divine-smite","wild-shape-heal","lorehold-restore"].includes(definition.id);
      const options=spellSlots ? smiteSlots(actor) : definition.id === "slot-to-points" ? convertibleSlots(actor) : affordableSlots(actor);
      return [{id:"ability-rank",label:spellSlots ? "Spell slot" : definition.id === "slot-to-points" ? "Slot to expend" : "Slot to create",type:"select",options}];
    }
    case "lorehold-spirit": return [{id:"ability-spirit",label:"Spirit",type:"select",options:loreholdSpirits.map(name=>({value:name,label:name}))}];
    case "lorehold-order": return [{id:"ability-order",label:"Command",type:"select",options:[
      {value:"strike",label:"Spirit Strike · selected enemy"},{value:"dodge",label:"Dodge"},{value:"disengage",label:"Disengage"},{value:"dash",label:"Dash"},
    ]}];
    case "lorehold-weapon": return [{id:"ability-weapon",label:"Weapon",type:"select",options:actor.attacks.map((weapon,index)=>({value:String(index),label:weapon.name}))}];
    case "lorehold-history": {
      const renew=definition.id==='lorehold-history-renew';
      const benefits=historyBenefits.filter(benefit=>!renew || benefit!==actor.historyWhims?.benefit);
      const fields=[{id:"ability-benefit",label:"Benefit",type:"select",options:benefits.map(benefit=>({value:benefit,label:benefit}))}];
      if (!renew && !(pool(actor,"historyWhims")?.current>0)) fields.push({id:"ability-rank",label:"Spell slot",
        type:"select",options:smiteSlots(actor).filter(slot=>slot.rank>=4)});
      return fields;
    }
    case "homunculus-gem": return [{id:"ability-gem",label:"Gem heart",type:"select",options:homunculusFields(actor)}];
    case "homunculus-order": return [{id:"ability-order",label:"Command",type:"select",options:[
      {value:"strike",label:"Force Strike · selected enemy"},{value:"dodge",label:"Dodge"},{value:"disengage",label:"Disengage"},{value:"dash",label:"Dash"},
    ]}];
    case "wild-shape": return [{id:"ability-form",label:definition.id === "elemental-wild-shape" ? "Elemental form" : "Beast you’ve seen",
      type:"select",options:eligibleWildShapes(actor,definition.id === "elemental-wild-shape").map(beastChoice),
      sorts:beastChoiceSorts,placeholder:'Search name, CR, size, or movement'}];
    case "recovery": {
      const budget = recoveryBudget(actor,definition);
      return recoverable(actor).map(({rank,missing}) => ({id:"ability-recover-"+rank,label:"Level "+rank+" slots (up to "+Math.min(missing,Math.floor(budget/rank))+")",
        type:"number",min:0,max:Math.min(missing,Math.floor(budget/rank)),value:0}));
    }
    default: return [];
  }
}

/** Read the submitted values of `abilityFields` back into the options `useClassAction` expects. */
export function readAbilityOptions(definition,read) {
  switch (definition?.fields) {
    case 'wild-surge-spirit': return {spirit:read('ability-wild-spirit')};
    case 'wild-surge-weapon': return {weapon:read('ability-wild-weapon')};
    case 'bolstered-slot': return {key:read('ability-bolstered-slot')};
    case 'long-death-ki': return {ki:read('ability-ki')};
    case 'spirit-totem': return {spirit:read('ability-spirit')};
    case 'familiar-form': return {form:read('ability-form')};
    case 'efa': return {item:read('efa-item'),plan:read('efa-plan'),rank:read('efa-rank'),square:read('efa-square'),attune:read('efa-attune')};
    case 'efa-rest-elixir': return {elixir:read('ability-item')};
    case 'infusion': return {infusion:read('ability-item'),element:read('ability-element')};
    case 'end-infusion':
    case 'winding-path': return {item:read('ability-item')};
    case 'brew-elixir': return {elixir:read('ability-item'),rank:read('ability-rank')};
    case 'drink-elixir': return {item:read('ability-item'),form:read('ability-form')};
    case 'restorative-reagents': return {cure:read('ability-cure')};
    case 'refuel-ring': return {rank:read('ability-rank')};
    case "lay-on-hands": return {amount:Number(read("ability-amount")),cure:read("ability-cure") || ""};
    case "slot-rank": return {rank:read("ability-rank")};
    case "homunculus-gem": return {gem:read("ability-gem")};
    case "homunculus-order": return {order:read("ability-order")};
    case "lorehold-spirit": return {spirit:read("ability-spirit")};
    case "lorehold-order": return {order:read("ability-order")};
    case "lorehold-weapon": return {weapon:read("ability-weapon")};
    case "lorehold-history": return {benefit:read("ability-benefit"),rank:read("ability-rank")};
    case "wild-shape": return {form:read("ability-form")};
    case "recovery": return {recover:Object.fromEntries([1,2,3,4,5].map((rank) => [rank,Number(read("ability-recover-"+rank) || 0)]))};
    default: return {};
  }
}

function startRage(battle,actor,random) {
  spend(pool(actor,"rage"),1);
  battle.bonusUsed = true;
  endConcentration(battle,actor);
  const bonus = rageDamageBonus(actor);
  // A mindless rage throws off what has hold of the barbarian.
  if (hasClassTrait(actor,'Mindless Rage')) actor.conditions=actor.conditions?.filter(effect=>!['Charmed','Frightened'].includes(effect.name));
  const rage=addCondition(battle,actor,RAGE,RAGE_SECONDS,{mods:rageMods(actor),attacked:false,hurt:false,
    summary:"Rage: +"+bonus+" damage with Strength weapons, resistance to bludgeoning, piercing and slashing, advantage on Strength checks and saves. No spells or concentration."});
  log(battle,actor.name+" flies into a rage"+(bonus ? " (+"+bonus+" melee damage)" : "")+".");
  if (rage && hasClassTrait(actor,'Wild Surge')) startWildSurge(battle,actor,rage,random);
}

function declareReckless(battle,actor) {
  addCondition(battle,actor,RECKLESS,RAGE_SECONDS,{mods:{attackedBy:"adv"},until:{when:"start",actor:actor.id,round:battle.round+1},round:battle.round,
    summary:"Reckless Attack: advantage on Strength melee attacks this turn; attacks against you have advantage until your next turn."});
  log(battle,actor.name+" attacks recklessly: advantage on Strength melee attacks this turn, and attacks against them have advantage until their next turn.");
}

export function layOnHandsTarget(actor,target) {
  if (!target || target.dead || target.hp <= 0 && !target.resolveDeath) return "Choose a living creature to touch.";
  if (target.id !== actor.id && (target.side !== actor.side || target.side === "party" && !sameParty(actor,target))) return "Choose an ally or yourself.";
  if (target.id !== actor.id && (!occupies(target) || distanceFt(actor,target) > 5)) return "Lay on Hands needs a creature within 5 feet.";
  if (["undead","construct"].includes(String(target.creatureType ?? "").toLowerCase())) return "Lay on Hands has no effect on undead or constructs.";
  return "";
}

function layOnHands(battle,actor,options) {
  const target = options.target ?? actor;
  const points = pool(actor,"layOnHands");
  const blocked = layOnHandsTarget(actor,target);
  if (blocked) throw new Error(blocked);
  if (target.id !== actor.id && options.map && !lineClear(battle,actor,target,options.map)) throw new Error("Lay on Hands requires a clear path to touch the creature.");
  if (options.cure) {
    if (!["poison","disease"].includes(options.cure)) throw new Error("Choose poison or disease.");
    if (points.current < 5) throw new Error("Neutralizing a poison or disease costs 5 points.");
    const affliction = (target.conditions ?? []).find((effect) => afflictionKind(effect) === options.cure);
    if (!affliction) throw new Error(target.name+" has no "+options.cure+" to remove.");
    removeCondition(target,affliction);
    points.current -= 5;
    log(battle,actor.name+" spends 5 points to "+(options.cure === "poison" ? "neutralize a poison" : "cure a disease")+" affecting "+target.name+".");
    recordAction(battle,actor,{outcome:"Cured"});
    return;
  }
  const requested = wholeNumber(options.amount);
  if (!(requested >= 1)) throw new Error("Choose how many hit points to restore.");
  if (requested > points.current) throw new Error("Lay on Hands has only "+points.current+" points left.");
  const missing = target.maxHp-target.hp;
  if (missing <= 0) throw new Error(target.name+" is already at full hit points.");
  const restored = heal(target,Math.min(requested,missing));
  points.current -= restored;
  captureImpact(battle,target,{amount:restored,healing:true});
  log(battle,actor.name+" lays hands on "+(target.id === actor.id ? "themself" : target.name)+" and restores "+restored+" HP ("+points.current+" points left).");
}

function divineSmite(battle,actor,options,random) {
  const window = activeSmiteWindow(battle,actor);
  if (!window) throw new Error("Hit a creature with a melee weapon attack first.");
  const choice = smiteSlots(actor).find(({value}) => value === String(options.rank));
  if (!choice) throw new Error("Choose a spell slot with a use remaining.");
  const target = window.creature;
  if (choice.value === "pact") pool(actor,"pactMagic").current -= 1;
  else actor.slots[choice.rank].current -= 1;
  const dice = smiteDice(choice.rank,target);
  const roll = rollDice(dice+"d8",{doubleDice:window.critical,random,label:"Divine Smite"});
  delete actor.smiteWindow;
  recordDamage(battle,target,roll.total,"radiant","Divine Smite "+roll.breakdown,window.critical,random,actor,{magical:true,spell:true,sameHit:true});
  log(battle,actor.name+" smites "+target.name+" with a level "+choice.rank+" slot"+(window.critical ? " on a critical hit" : "")+".");
}

function recoverSlots(battle,actor,definition,options) {
  const budget = recoveryBudget(actor,definition);
  const request = Object.entries(options.recover ?? {}).map(([rank,count]) => [Number(rank),wholeNumber(count)]).filter(([,count]) => count !== 0);
  if (!request.length) throw new Error("Choose the spell slots to recover.");
  let total = 0;
  for (const [rank,count] of request) {
    const slot = actor.slots?.[rank];
    if (!(rank >= 1 && rank <= 5) || !(count >= 1)) throw new Error(definition.name+" restores slots of 5th level or lower.");
    if (!(slot?.maximum > slot.current) || count > slot.maximum-slot.current) throw new Error("Level "+rank+" has no more expended slots to recover.");
    total += rank*count;
  }
  if (total > budget) throw new Error(definition.name+" can restore at most "+budget+" combined slot levels.");
  for (const [rank,count] of request) actor.slots[rank].current += count;
  spend(pool(actor,definition.resource),1);
  delete actor[definition.resource+"Ready"];
  log(battle,actor.name+" recovers "+request.map(([rank,count]) => count+" level "+rank).join(", ")+" spell slot"+(total === 1 ? "" : "s")+" with "+definition.name+".");
}

function slotToPoints(battle,actor,options) {
  const choice = convertibleSlots(actor).find(({value}) => value === String(options.rank));
  if (!choice) throw new Error("Choose a spell slot with a use remaining.");
  const points = pool(actor,"sorcery-points");
  const gained = Math.min(choice.rank,points.maximum-points.current);
  actor.slots[choice.rank].current -= 1;
  points.current += gained;
  log(battle,actor.name+" converts a level "+choice.rank+" slot into "+gained+" sorcery point"+(gained === 1 ? "" : "s")+" ("+points.current+" / "+points.maximum+").");
}

function pointsToSlot(battle,actor,options) {
  const rank = wholeNumber(options.rank);
  const cost = SLOT_COSTS[rank];
  const points = pool(actor,"sorcery-points");
  if (!cost) throw new Error("Font of Magic creates slots of 1st through 5th level.");
  if (!(points?.current >= cost)) throw new Error("A level "+rank+" slot costs "+cost+" sorcery points.");
  points.current -= cost;
  const slot = actor.slots[rank] ??= {current:0,maximum:0};
  slot.current = (slot.current ?? 0)+1;
  log(battle,actor.name+" spends "+cost+" sorcery points to create a level "+rank+" slot; it vanishes at the next long rest.");
}

function wildShape(battle,actor,definition,options) {
  const choice = eligibleWildShapes(actor,definition.id === "elemental-wild-shape").find(([id]) => id === options.form);
  if (!choice) throw new Error("Choose an eligible Wild Shape form.");
  const [id,form] = choice;
  if (actor.dragging || actor.carrying) throw new Error("Put down the creature you are moving first.");
  const spot = options.map ? roomToGrow(battle,actor,form.stats.creatureSize,options.map) : actor;
  if (!spot) throw new Error("This form does not fit here.");
  spend(pool(actor,"wildShape"),definition.cost);
  applyWildShape(actor,id,form,battle.elapsed ?? 0);
  if (spot.x !== actor.x || spot.y !== actor.y) {
    actor.wildShape.stepped = {from:{x:actor.x,y:actor.y},to:{x:spot.x,y:spot.y}};
    Object.assign(actor,actor.wildShape.stepped.to);
    settleHeights(battle);
  }
  log(battle,actor.name+" assumes the form of "+form.name+" with "+actor.hp+" HP.");
  recordAction(battle,actor,{outcome:form.name});
}

function healWildShape(battle,actor,options,random) {
  const slot = smiteSlots(actor).find(({value}) => value === String(options.rank));
  if (!slot) throw new Error("Choose a spell slot with a use remaining.");
  if (slot.value === "pact") pool(actor,"pactMagic").current -= 1;
  else actor.slots[slot.rank].current -= 1;
  const roll = rollDice(slot.rank+"d8",{random,label:"Combat Wild Shape"});
  const restored = heal(actor,roll.total);
  captureImpact(battle,actor,{amount:restored,healing:true});
  log(battle,actor.name+" restores "+restored+" HP in Wild Shape ("+roll.breakdown+").");
}

function turnUndead(battle,actor,random,map) {
  const dc = actor.spellDC;
  if (!Number.isFinite(dc)) throw new Error("Complete this character’s spell save DC on the sheet.");
  const targets = undeadNearby(battle,actor,map);
  if (!targets.length) throw new Error("No undead within 30 feet that can see or hear you.");
  spend(pool(actor,"channelDivinity"),1);
  battle.action = "feature";
  const threshold = destroyUndeadCR(actor);
  log(battle,actor.name+" presents a holy symbol: Turn Undead (DC "+dc+").");
  for (const target of targets) {
    const turning=target.traits?.find?.(trait=>/^Turn (Immunity|Resistance)$/.test(trait.name))?.name;
    if (turning==='Turn Immunity') {
      log(battle,target.name+" can’t be turned.");
      continue;
    }
    const save = savingThrow(target,"wis",{battle,map,random,dc,advantage:turning==='Turn Resistance'});
    if (save.saved) {
      log(battle,target.name+" Wisdom save "+save.total+" vs DC "+dc+" — resists.");
      continue;
    }
    const cr = challengeRating(target);
    if (threshold != null && cr != null && cr <= threshold) {
      log(battle,target.name+" Wisdom save "+save.total+" vs DC "+dc+" — fails and is destroyed (CR "+cr+" ≤ "+threshold+").");
      applyDamage(battle,target,target.hp+target.maxHp+(target.tempHp ?? 0),undefined,true,random,actor,{noReaction:true});
      continue;
    }
    log(battle,target.name+" Wisdom save "+save.total+" vs DC "+dc+" — fails and is turned.");
    addCondition(battle,target,"Turned",RAGE_SECONDS,{source:actor.id,ends:{onDamaged:true},mods:{noReactions:true},
      summary:"Turned: flees from the cleric, takes only the Dash or Dodge action, no reactions. Ends if it takes damage."});
  }
}

/** Run the ability end to end, spending its own costs. Returns true when the id belongs to this module. */
export function resolveAbility(battle,actor,definition,options,random) {
  if (!abilityIds.has(definition.id)) return false;
  if (useSubclassAbility(battle,actor,definition,options,random)) return true;
  const reason = abilityReason(actor,battle,definition,options.map);
  if (reason) throw new Error(reason);
  const inCombat = Boolean(battle.round);
  const consume = () => {
    if (!inCombat) return;
    if (definition.timing === "action") battle.action = "feature";
    if (definition.timing === "bonus") battle.bonusUsed = true;
  };
  if (definition.fields==='efa') {
    useEfaAction(battle,actor,definition.id,options);
    consume();
    return true;
  }
  if (definition.roll) {
    useWildSurge(battle,actor,definition,options,random);
    consume();
    return true;
  }
  switch (definition.id) {
    case 'hour-of-reaping': {
      if (!occupies(actor)) throw Error('Place this character on the grid first.');
      consume();
      const dc=longDeathDC(actor);
      log(battle,actor.name+' uses Hour of Reaping (DC '+dc+' Wisdom save).');
      for (const target of battle.actors) {
        if (target===actor || !actorIsUp(target) || !occupies(target) || target.untargetable ||
            (actor.sceneKey && target.sceneKey && actor.sceneKey!==target.sceneKey) ||
            modsOf(target).banished || distanceFt(actor,target)>30 || !canSee(battle,target,actor,options.map)) continue;
        if (isCombatFoe(actor,target)) joinInitiative(battle,target,random);
        const save=savingThrow(target,'wis',{battle,dc,map:options.map,random,frighten:true});
        if (save.saved) log(battle,target.name+' resists Hour of Reaping.');
        else addCondition(battle,target,'Frightened',12,{source:actor.id,statusOnly:true,menacing:true,
          until:{when:'end',actor:actor.id,round:battle.round+1}});
      }
      break;
    }
    case 'touch-of-the-long-death': {
      const {target,map}=options;
      const ki=wholeNumber(options.ki);
      if (!longDeathTarget(battle,actor,target,map)) throw Error('Choose a creature you can touch within 5 feet.');
      const resource=pool(actor,definition.resource);
      if (!(ki>=1 && ki<=longDeathPoints(actor))) {
        throw Error('Choose between 1 and '+longDeathPoints(actor)+' remaining '+(definition.resource==='ki' ? 'Ki points.' : 'Focus Points.'));
      }
      consume();
      spend(resource,ki);
      if (definition.resource==='ki') battle.kiAction=true;
      const dc=longDeathDC(actor);
      log(battle,actor.name+' spends '+ki+' '+resource.name+' on Touch of the Long Death (DC '+dc+' Constitution save).');
      if (isCombatFoe(actor,target)) joinInitiative(battle,target,random);
      const save=savingThrow(target,'con',{battle,dc,map,random,damaging:true});
      const {scale,note}=saveDamageOutcome(target,'con',save,true);
      const damage=rollDice(ki*2+'d10',{random,label:'Touch of the Long Death'});
      recordDamage(battle,target,Math.floor(damage.total*scale),'necrotic',
        note ? damage.breakdown+' · '+note : damage.breakdown,false,random,actor,{map});
      break;
    }
    case 'divine-sense': divineSense(battle,actor,options.map); spend(pool(actor,'divineSense'),1); consume(); break;
    case 'watchers-will': watchersWill(battle,actor,options.targets,options.map); spend(pool(actor,'channelDivinity'),1); consume(); break;
    case 'abjure-extraplanar': abjureExtraplanar(battle,actor,options.map,random); spend(pool(actor,'channelDivinity'),1); consume(); break;
    case 'chronal-shift':
      actor.chronalShiftArmed=!actor.chronalShiftArmed;
      log(battle,actor.name+(actor.chronalShiftArmed ? ' readies Chronal Shift for a failed ally roll or a successful enemy roll.' : ' disarms Chronal Shift.'));
      break;
    case 'momentary-stasis':
      momentaryStasis(battle,actor,options.target,options.map,random); spend(pool(actor,'momentaryStasis'),1); consume();
      break;
    case 'spirit-totem':
      placeSpirit(battle,actor,options.spirit,options.square,options.map); spend(pool(actor,'spiritTotem'),1); consume();
      break;
    case 'wild-companion': callWildCompanion(battle,actor,options,random); spend(pool(actor,'wildShape'),1); consume(); break;
    case 'move-spirit-totem': placeSpirit(battle,actor,null,options.square,options.map,true); consume(); break;
    case 'artificer-infuse': {
      const [name,key]=JSON.parse(options.infusion || '[]');
      applyInfusion(battle,actor,name,key,options.element);
      break;
    }
    case 'artificer-uninfuse': endItemInfusion(battle,actor,options.item); break;
    case 'artificer-brew': brewElixir(battle,actor,options.elixir,options.rank); consume(); break;
    case 'efa-rest-elixir': chooseRestElixir(battle,actor,options.elixir); break;
    case 'efa-drink':
    case 'artificer-drink':
      if (!availableElixirs(actor,definition).some(item=>inventoryKey(item)===options.item)) throw Error('Choose an elixir you carry.');
      drinkElixir(battle,actor,options.target,options.item,options.form,random); consume(); break;
    case 'artificer-restore': restorativeReagents(battle,actor,options.target ?? actor,options.cure,options.map,random); break;
    case 'artificer-refuel': refuelSpellSlot(battle,actor,options.rank); consume(); break;
    case 'artificer-flash':
      actor.flashOfGeniusArmed=!actor.flashOfGeniusArmed;
      log(battle,actor.name+(actor.flashOfGeniusArmed ? ' readies Flash of Genius for a failed roll it can save.' : ' stops using Flash of Genius automatically.'));
      break;
    case 'artificer-winding-path': returnThroughWindingPath(battle,actor,options.item,options.map,random); consume(); break;
    case 'wondrous-flame':
      actor.flameLit=!actor.flameLit;
      log(battle,actor.name+(actor.flameLit ? ' speaks the word and the Flame Tongue catches.' : ' lets the Flame Tongue go out.'));
      consume();
      break;
    case 'wondrous-boots':
      actor.bootsOfSpeed=!actor.bootsOfSpeed;
      log(battle,actor.name+(actor.bootsOfSpeed ? ' clicks their heels and the boots wake.' : ' stills the Boots of Speed.'));
      consume();
      break;
    case 'wondrous-wings':
      actor.wingedFlight=!actor.wingedFlight;
      log(battle,actor.name+(actor.wingedFlight ? ' lifts off on the Winged Boots.' : ' settles to the ground.'));
      consume();
      break;
    case 'wondrous-bat':
      if (!actor.batFlight && options.map && sceneLighting(battle,options.map).ambient==='bright') throw new Error('The cloak only carries you in dim light or darkness.');
      actor.batFlight=!actor.batFlight;
      log(battle,actor.name+(actor.batFlight ? ' spreads the Cloak of the Bat and can fly.' : ' folds the Cloak of the Bat.'));
      consume();
      break;
    case 'efa-dazzling':
    case 'artificer-radiance': {
      const weapon=equippedInfusion(actor,definition.id==='efa-dazzling' ? 'Dazzling Weapon' : 'Radiant Weapon');
      weapon.lit=!weapon.lit;
      log(battle,actor.name+(weapon.lit ? ' lights' : ' extinguishes')+' their '+weapon.name+'.');
      consume();
      break;
    }
    case "rage": startRage(battle,actor,random); break;
    case 'bolstering-magic':
    case 'bolstering-slots': useBolsteringMagic(battle,actor,definition,options,random); consume(); break;
    case 'claim-bolstered-slot': claimBolsteredSlot(battle,actor,options.key); break;
    case "end-rage": removeCondition(actor,condition(actor,RAGE)); log(battle,actor.name+" calms their rage."); break;
    case "reckless": declareReckless(battle,actor); break;
    case "lay-on-hands": layOnHands(battle,actor,options); consume(); break;
    case "divine-smite": divineSmite(battle,actor,options,random); break;
    case "arcane-recovery":
    case "natural-recovery": recoverSlots(battle,actor,definition,options); break;
    case "wild-shape":
    case "elemental-wild-shape": wildShape(battle,actor,definition,options); consume(); break;
    case "beast-multiattack":
      battle.action = "attack";
      battle.beastMultiattack = true;
      log(battle,actor.name+" prepares Multiattack: "+actor.beastMultiattack.join(", ")+".");
      break;
    case "end-wild-shape": endWildShape(battle,actor,options.map); consume(); break;
    case "wild-shape-heal": healWildShape(battle,actor,options,random); consume(); break;
    case "slot-to-points": slotToPoints(battle,actor,options); consume(); break;
    case "points-to-slot": pointsToSlot(battle,actor,options); consume(); break;
    case "homunculus-create": createHomunculus(battle,actor,options.gem,options.map); break;
    case "homunculus-order": orderHomunculus(battle,actor,options.order,options.target); consume(); break;
    case "lorehold-bind": bindLoreholdCompanion(battle,actor,options.spirit,options.square,options.map); break;
    case "lorehold-order": orderLoreholdCompanion(battle,actor,options.order,options.target); consume(); break;
    case "lorehold-light": orderLoreholdCompanion(battle,actor,'light',options.target); consume(); break;
    case "lorehold-restore": restoreLoreholdCompanion(battle,actor,options.rank,options.map); consume(); break;
    case "lorehold-strike": {
      const weapon=actor.attacks[options.weapon];
      if (!weapon || !options.target) throw Error('Choose a weapon and a target.');
      rollStrike(battle,actor,options.target,weapon,{map:options.map,loreholdStrike:true},random);
      break;
    }
    case "lorehold-history":
    case "lorehold-history-renew":
      useHistoryWhims(battle,actor,options.benefit,options.rank,{renew:definition.id==="lorehold-history-renew"});
      consume();
      break;
    case "homunculus-mend": {
      const servant = homunculusOf(battle,actor);
      if (actor.wildShape || !occupies(actor) || !occupies(servant) || distanceFt(actor,servant) > 5 || !lineClear(battle,actor,servant,options.map)) {
        throw Error("Move within touch range of your Homunculus Servant to cast Mending.");
      }
      const restored = heal(servant,rollDice("2d6",{random,label:"Mending"}).total);
      advanceTime(battle,60);
      captureImpact(battle,servant,{amount:restored,healing:true});
      log(battle,actor.name+" mends "+servant.name+" for "+restored+" HP.");
      break;
    }
    case "turn-undead": turnUndead(battle,actor,random,options.map); break;
  }
  return true;
}
