import {diceTerms} from "./dice-terms.mjs";
import {illusoryArmor,sizeShift,barredByShell,dispelsEvil} from './utility-spells.mjs';
import {coverBonus} from './combat-cover.mjs';
import {spawnPet,rechargePet,restPetsAfterFight} from './pet-combat.mjs';
import {hasMagicResistance,hasUndeadFortitude,legendaryResistanceMax,regeneratingDown,regeneration} from './monster-traits.mjs';
import {runLairActions,runLegendaryActions} from './monster-actions.mjs';
import {beginTurnClock} from './turn-clock.mjs';
import {catchAlight,oilFlare,slickAt,surfaceStruck,surfacesAt,surfaceTriggers,touchElement} from './surfaces.mjs';
import {paintedGround} from './ground.mjs';
import {athletics,escapeBonus,carryPair,dragGrappled,intercept,isRidingPair,protect,releaseReadied,syncCombatStates,underwaterAttack,grappling} from './maneuvers.mjs';
import {hasFeat,isLight,isMelee,isPolearm,isRangedWeapon,luckLeft,powerAttack,strikeKey} from './feats.mjs';
import {finishCombatSurges,finishWildSurgeTurn,returningWildSurgeWeapon,surgingWeapon,wildSurgeArmor,wildSurgeRetaliates,wildSurgeRetaliation,wildSurgeTerrainSources,wildSurgeWeapon} from './wild-magic-barbarian.mjs';
import {ammoLeft,spendAmmo,recoverAmmo,overloaded,exhaustionLevel,setExhaustion} from './survival.mjs';
import {duringTimeStop,endTimeStop,extendTimeStop,mundaneWeapon,syncAntimagic,wishStrainDamage} from './greater-spells.mjs';
import {heldScroll,gearBonus} from "./magic-inventory.mjs";
import {applyEquipmentChange,equippedAttacks,equippedInfusion,equipmentArmorClass,equipmentDefenses,equipmentDisadvantage,equipmentMonk,equipmentSlotNames,equipmentSpeedAdjustment,occupiedEquipmentHands,planEquipmentChange,slotItem} from "./equipment.mjs";
import {alchemicalSavant,efaLevel,savantRollBonus} from './artificer-rules.mjs';
import {finishReplicaCast,replicaSpellItem,replicaSpellUse,updateEfaItems} from './efa-artificer.mjs';
import {clearLostSpirits,hawkAdvantage,spiritCheck,tryChronalShift,unicornHealing} from './subclass-play.mjs';
import {hasWandOfFear,wandResource} from './wand-of-fear.mjs';
import {frostCharges,holdsStaffOfFrost} from './staff-of-frost.mjs';
import {ruleKey} from './spell-rule-schema.mjs';
import {arcaneWardTakes,blessedHealer,critFrom,darkLuck,droppedFoe,healingBonus,markHit,multiattackGuard,potentCantrip,raiseArcaneWard,sacredWeaponBonus,
  sculptedFrom,slipsAway,spellDamageBonus,subclassAdvantage,subclassStrikes,survivorHeals,thunderbolt,wardedBy,wardsSpells} from './subclass-passives.mjs';
import {absorb,absorbs,burstFromIce,freezingHit,freezingStart,iceHolds,noteFire,hasFlyby,hasMagicWeapons,holdsOn,isReckless,isSwarm,monsterFollowUp,monsterStrikes,parry,splits,thinned} from './monster-passives.mjs';
import {flashOfGenius,infusedHitReaction,mindSharpener,rememberWindingPath,resistKnockdown,strengthArmorBonus} from './artificer-play.mjs';
import {activeHandLight} from './carried-light.mjs';
import {darknessTouchesLight,lightingZoneActive,perceivedLight,sceneLighting,settleLightingZone} from './adventure-lighting.mjs';
import {creatureSense,senseReaches} from './creature-senses.mjs';
import {canProvokeKennel, noteKennelAttack} from './kennel-wolves.mjs';
import './cragmaw-adventure.mjs';
import './adventure-effects.mjs';
import './undermountain-opening.mjs';
import {adventureBoard,bindAdventureBoard,dispatchAdventureEvent,runAdventureHooks} from './adventure-triggers.mjs';
import {fireAdventureTraps} from "./adventure-props.mjs";
import {pullStormCord,silenceBetween,spendStormAttack,stormMoveCost,stormRider,stormWeaponReason,thundermongerReady,validateStormElement} from "./thundersmith-play.mjs";
import {martialArtsWeapon} from "./attack-scaling.mjs";
import {applyStrikeSpell,resolveStrikeTurn} from "./strike-spells.mjs";
import {carriesSpellItem,weaponDamageRiders} from "./weapon-effects.mjs";
import {attunedWondrous,bracersAC,disrupts,itemAdvantage,itemFlag,ringSpent,wondrousBoost,wondrousRiders,wornWondrous} from "./wondrous-items.mjs";
import {inspirationSpendChoice,scopedRollRandom} from "./inspiration-roll.mjs";
import {attackVisual} from './attack-visuals.mjs';
import {hasHestiasFury,hestiaName} from './hestias-fury.mjs';
import {hasVernalbloom,vernalbloomName} from './vernalbloom.mjs';
import {vernalbloomHit,checkVerdant,arrowOfRenewalStart,inMeadow} from './vernalbloom-combat.mjs';
import {nativeSpellDefinitions} from './native-spell-definitions.mjs';
import {weaponProperties} from './weapon-properties.mjs';
import {customSpellEffect} from './spell-rule-store.mjs';
import {castCustomSpell,customZoneTriggers,expireCustomZones,refreshFollowZones,flushPendingDamage,triggerSpellMovement,triggerPhantasm,customSpellCells} from './custom-spells.mjs';
import {defaultSpellAnimation,resolveSpellAnimation,breathAnimation,spellVisualEvent,formRule} from './spell-animation-library.mjs';
import {needsEndpoint,isCenterlineVisionZone,visionSegmentsForZone,zoneBlocksVision} from './spell-shapes.mjs';
import {awardDefeatXP} from "./encounter-rewards.mjs";
import {noteHit} from "./delve-chronicle.mjs";
import {noteDeath,noteSeen} from "./journal.mjs";
import {groundBlocksSight,footFt,EYE_FT} from "./sight-height.mjs";
import {aimAt,areaLift,beamReach,burstReach,lifted,zoneReaches,zoneFills} from "./area-height.mjs";
import {crossesMapWall, jumpFallHeight, jumpLandAltitude, mapFloor, mapLineClear, mapWalls} from "./map-walls.mjs";
import {movementPoints,narrowPassageStep,passageOnRoute} from './narrow-movement.mjs';
import {detectCombatHide,hearsHiddenExplorer,hideBlocksSight,spendHideDistance} from './stealth-engine.mjs';
import {segmentIntersection,segmentEnds} from './wall-geometry.mjs';
import {tokenSize,sizeRank,actorCells,containsCell,overlaps,spaceDistance,touchesArea,creatureSize} from './actor-space.mjs';
import {captureImpact, captureMessage, captureRoll, captureSave, recordAction, withActionEvent} from "./action-events.mjs";
import {advanceMonsterDisease,deathBurst, doughy, followMonsterZones, furious, grabs, heatedBody, holdsAdvantage, letGo, monsterAuras, monsterHit, monsterMiss, monsterScorched, specialRiders, strengthPenalty, stuckFast} from "./monster-specials.mjs";
import {afflictionKind, modsOf, canReact, autoFailsSave, saveMode, expireTurnStatuses, clearTurnStatuses, endStatuses, syncStatusHp, conditionTable} from "./conditions.mjs";
import {armedOf,fireReactions,reactToFalling,rerollSuccessfulD20,silveryBarbsRef} from "./reactions.mjs";
import {forcedMove} from "./forced-movement.mjs";
import {RECKLESS, brutalCriticalDice, hasClassTrait, hasLongDeathFeature, isRaging, levelOf, longDeathResource, rageDamageBonus, rageEntry, rageLapses, recklessEntry, usesStrength, weaponDieFaces, maneuverDC, superiorityFaces, weaponManeuvers, astralBodyActive, awakenedAstral, isAstralArm} from "./class-core.mjs";
import {dismissSummons, pruneDismissed} from "./summons.mjs";
import {expireWildShapeAid,revertWildShape,wildShapeCastReason} from "./wild-shape.mjs";
import {isPlayerCharacter,actorPartyId,isCombatFoe,isPvpCombat,sameParty} from "./parties.mjs";
import {expireShelters,insideShelter,shelterBlocksEntry,shelterBlocksPath,waitingCamp} from './camp-shelter.mjs';
import {parleyPassage} from './adventure-parley-data.mjs';
import {channelMagicOrigin,companionInitiativeOwner,deliverChannelMagic,dismissHomunculiOnDeath,evasionApplies,ownInitiativeAlly} from "./class-companions.mjs";
import {dismissLoreholdCompanion,hasLoreholdStrike,loreholdHealing,loreholdSageDamage,loreholdSaveBonus,
  markLoreholdCantrip,tryWarEchoes,withLoreholdSpellRank} from './lorehold-play.mjs';
import {empoweredRerolls,prepareMetamagic,spendMetamagic,spendSeekingSpell} from "./metamagic.mjs";
import {scaledTargets} from "./spell-scaling.mjs";
import {
  absoluteAltitude,
  actorOnDeck,
  bindStandingSurface,
  canFly,
  canStepUp,
  clampAltitude,
  deckAt,
  groundUnder,
  hasHighGround,
  lowerGroundAt,
  settleHeights,
  sharesSpace,
  standingHeight,
  tallFt,
  steepAt,
  resolveElevationAfterMove,
  setAltitude as setAltitudeFt,
  settleAltitude,
  syncAbsoluteAltitude,
  walkSurfaceAt,
  WALK_STEP_FT,
} from "./elevation.mjs";
export {modsOf, canReact, autoFailsSave, conditionTable};
export {canFly, clampAltitude, settleAltitude, settleHeights, syncAbsoluteAltitude} from "./elevation.mjs";
import {CLIMB_NAMES,climbCost,climbHeight,climbLinks,climbsAt,climbsFreely,handsFull} from "./climbing.mjs";
export {diceTerms};
import {heldRoll,holding,liveReactions,splitTotal,typedTotal} from "./manual-dice.mjs";

const storedDamageTypes = (value) => Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
const error = (message) => {throw new Error(message);};

export function rollDice(expression, {doubleDice = false, random = Math.random, label = expression, capture = true, rerollLow = 0, selectRerolls, diceResult = false, who} = {}) {
  const terms = diceTerms(expression);
  if (!terms) error("Enter a dice expression such as 2d6+3 or 1d8+1d4+4.");
  let total = 0, byHand = false;
  const dice = [];
  const flatBonus = terms.reduce((sum, term) => sum + (term.faces ? 0 : term.sign * term.flat), 0);
  const rollDie = (faces) => {
    let value = 1 + Math.floor(random() * faces);
    // Great Weapon Fighting: reroll a 1 or 2 once and keep the new roll.
    if (rerollLow && value <= rerollLow) value = 1 + Math.floor(random() * faces);
    return value;
  };
  const breakdown = terms.map(({sign, count, faces, flat}, index) => {
    const thrown = faces ? count * (doubleDice ? 2 : 1) : 0;
    const typed = faces ? typedTotal(thrown, faces, {label, bonus:flatBonus, critical:doubleDice, rerollLow, ...(who && {who})}) : null;
    byHand ||= typed !== null;
    const values = typed !== null ? splitTotal(typed, thrown) : Array.from({length:thrown}, () => rollDie(faces));
    if (faces) dice.push(...values.map((value) => ({faces,value,sign})));
    const subtotal = faces ? values.reduce((sum, value) => sum + value, 0) : flat;
    total += sign * subtotal;
    const lead = sign < 0 ? "− " : index ? "+ " : "";
    return lead + (faces ? thrown + "d" + faces + (typed !== null ? " [" + typed + " by hand]" : " [" + values.join(", ") + "]") : flat);
  });
  for (const index of selectRerolls?.(dice) ?? []) {
    const die=dice[index],before=die.value;
    die.value=rollDie(die.faces);
    total+=(die.value-before)*die.sign;
    breakdown.push("(Empowered "+before+" → "+die.value+")");
  }
  // The DM may stop on damage and healing before it lands, and change what it comes to.
  let shown = false;
  if (capture && dice.length && !dice.some(die => die.faces === 20) && !/(recharge|modifier)$/i.test(label) && holding()) {
    const flat = total-dice.reduce((sum,die) => sum+die.sign*die.value,0);
    const ruling = heldRoll({kind:'dice', label, who, total, flat, dice:dice.map(die => ({faces:die.faces,sign:die.sign,value:die.value})), breakdown:breakdown.join(" ")});
    shown = Boolean(ruling?.shown);
    if (ruling && ruling.total !== total) {
      // Dice the DM rolled again take their new faces; a number chosen by hand leaves them as they fell.
      dice.forEach((die,index) => {die.value = ruling.values?.[index] ?? die.value;});
      breakdown.push("(DM: "+total+" → "+ruling.total+")");
      total = ruling.total;
    }
  }
  const result = {total, breakdown:breakdown.join(" "), ...(diceResult ? {dice} : {})};
  if (byHand) Object.defineProperty(result,"byHand",{value:true});
  if (capture) captureRoll(result,{label,dice,base:dice.reduce((sum,die) => sum+die.sign*die.value,0),modifier:total-dice.reduce((sum,die) => sum+die.sign*die.value,0),...(shown && {shown})});
  return result;
}

export function d20(modifier, {advantage = false, disadvantage = false, random = Math.random, label = "D20 roll", abilityFloor = 0, actor, check = false, ability, battle, map, who, against, save = false} = {}) {
  if (!Number.isFinite(modifier)) error("Enter a numeric roll modifier.");
  if (check && actor) {
    const mods=modsOf(actor);
    advantage ||= mods.checkAdv;
    disadvantage ||= mods.checkDis || ability==='str' && mods.strengthCheckDis || (battle && seesMenacingSource(battle,actor,map));
    advantage ||= ability==='str' && Boolean(mods.strengthCheckAdv);
  }
  if (actor?.conditions?.some(entry=>entry.spell===silveryBarbsRef)) {
    advantage=true;
    actor.conditions=actor.conditions.filter(entry=>entry.spell!==silveryBarbsRef);
  }
  const count = Boolean(advantage) === Boolean(disadvantage) ? 1 : 2;
  let byHand = false;
  const roll = note => {
    const result = rollDice("d20", {random,capture:false,who,label:label+note+(modifier ? " ("+(modifier > 0 ? "+" : "")+modifier+" is added for you)" : "")});
    byHand ||= Boolean(result.byHand);
    return result.total;
  };
  let rolls = Array.from({length:count}, (_, index) => roll(count === 1 ? "" : " · "+(advantage ? "advantage" : "disadvantage")+", die "+(index+1)+" of 2"));
  // A DM stops here and may give advantage or disadvantage after seeing the die.
  let dmNote = "", shown = false;
  if (holding() && !/^(Initiative|Mirror Image)$/.test(label)) {
    const mode = count === 1 ? "normal" : advantage ? "advantage" : "disadvantage";
    // Not from `random`: a preview's recorded draws must not be spent on a die that may never be shown.
    const spare = count === 1 ? 1+Math.floor(Math.random()*20) : rolls[1];
    const ruling = heldRoll({kind:'d20', label, who:who ?? actor?.name, modifier, mode, dice:[rolls[0],spare], ...(against && {against}),
      roller:actor?.id, save, target:against?.id ?? (save ? actor?.id : undefined)});
    shown = Boolean(ruling?.shown);
    if (ruling) {
      advantage = ruling.mode === "advantage"; disadvantage = ruling.mode === "disadvantage";
      rolls = ruling.mode === "normal" ? [ruling.dice[0]] : [...ruling.dice];
      if (ruling.mode !== mode) dmNote = " (DM: "+(ruling.mode === "normal" ? "no "+mode : ruling.mode)+")";
    }
  }
  let kept = advantage && !disadvantage ? Math.max(...rolls) : Math.min(...rolls);
  // Lucky: an armed luck point adds a die and the roller keeps the best of them, even through disadvantage.
  const lucky = Boolean(actor?.luckArmed && luckLeft(actor));
  if (lucky) {
    actor.luckSpent = (actor.luckSpent ?? 0)+1;
    delete actor.luckArmed;
    rolls.push(roll(" · Lucky die"));
    kept = Math.max(kept,rolls.at(-1));
  }
  const bonus = modifier >= 0 ? " + " + modifier : " − " + Math.abs(modifier);
  const raised=Math.max(abilityFloor,kept);
  const result = {kept, total:raised+modifier, breakdown:rolls.join("/") + (lucky ? " (Lucky)" : "") + bonus +
    (raised>kept ? " + "+(raised-kept)+" Reliable Talent" : "") + (byHand ? " (by hand)" : "") + dmNote};
  Object.defineProperty(result,"dice",{value:{rolls,preferHigher:advantage && !disadvantage,abilityFloor}});
  let used = false;
  const dice = rolls.map((value) => {
    const discarded = value !== kept || used;
    if (!discarded) used = true;
    return {faces:20,value,sign:1,discarded};
  });
  captureRoll(result,{label,dice,advantage:advantage && !disadvantage,disadvantage:disadvantage && !advantage,...(shown && {shown})});
  if (check && actor) addSpellRollModifiers(actor,result,'check',random);
  return result;
}

export const distanceFt = spaceDistance;
export const keyAt = (x, y) => x + ":" + y;
const initiativeActor = battle => battle.actors.find(({id}) => id === battle.order[battle.turn]);
export const currentActor = battle => battle.actors.find(({id}) => id === (battle.actingActorId ?? battle.order[battle.turn]));
const turnFields=['spent','dash','action','attacksMade','bonusUsed','cast','martialAttack','kiAction','flurry','actionSurged','deathRolled','beastMultiattack','astralOnly','bonusAttack','lightStrike','polearmStrike'];
const freshTurn=(spent=0)=>({spent,dash:0,action:null,attacksMade:0,bonusUsed:false,cast:null,martialAttack:false,kiAction:false,flurry:0,actionSurged:false,deathRolled:false,beastMultiattack:false,astralOnly:true,bonusAttack:null,lightStrike:null,polearmStrike:null});
const turnViews=new WeakMap(),viewRoots=new WeakMap();
export function sharedTurnGroup(battle) {
  // Kennel wolves own their initiative slots; the party shared turn is paused while one acts.
  if(!battle.round || !initiativeActor(battle) || initiativeActor(battle).side!=='party' || ownInitiativeAlly(initiativeActor(battle))) return [];
  const lead=initiativeActor(battle);
  const leadParty=lead?.partyId || 'party-1';
  const partyAt=index=>{
    const actor=battle.actors.find(a=>a.id===battle.order[index]);
    // Kennel pack allies are AI-controlled and keep their own initiative slots.
    return actor?.side==='party' && !ownInitiativeAlly(actor) && (actor.partyId || 'party-1')===leadParty;
  };
  const partyMembers=[];
  const partyIds=new Set();
  for(let index=0;index<battle.order.length;index++) {
    const actor=battle.actors.find(a=>a.id===battle.order[index]);
    if(actor?.side!=='party' || ownInitiativeAlly(actor)) continue;
    partyIds.add(actor.partyId || 'party-1');
    if(partyAt(index) && !actor.dead) partyMembers.push({actor,index});
  }
  // Rival parties keep contiguous blocks so one side cannot act through the other.
  if(partyIds.size>1) {
    let start=battle.turn,end=battle.turn;
    // Older saves already finished characters before the cursor; do not reopen those turns.
    while(battle.sharedEnded && start>0 && partyAt(start-1)) start--;
    while(end+1<battle.order.length && partyAt(end+1)) end++;
    return battle.order.slice(start,end+1).map(id=>battle.actors.find(a=>a.id===id)).filter(a=>a && !a.dead && !ownInitiativeAlly(a));
  }
  // Single party vs monsters: the whole party shares whichever PC slot is active.
  // Older mid-block saves without sharedEnded must not reopen earlier finished slots.
  if(!battle.sharedEnded) return partyMembers.filter(({index})=>index>=battle.turn).map(({actor})=>actor);
  return partyMembers.map(({actor})=>actor);
}
export const canTakeTurn=(battle,actor)=>Boolean(actor && battle.round && !battle.sharedEnded?.[actor.id] &&
  // Time Stop freezes allies too, even on a turn the party shares.
  (!battle.timeStop || battle.timeStop.caster===actor.id) &&
  (actor.side==='party' && !ownInitiativeAlly(actor) ? sharedTurnGroup(battle).includes(actor) : initiativeActor(battle)?.id===actor.id));

function deathSaveRolled(battle,actor) {
  return initiativeActor(battle)?.id===actor.id ? battle.deathRolled : battle.sharedTurns?.[actor.id]?.deathRolled;
}

export function needsDeathSave(battle,actor) {
  return Boolean(actor?.resolveDeath && actor.hp===0 && !actor.dead && !actor.stable && !deathSaveRolled(battle,actor));
}

export const canEndTurn=(battle,actor)=>canTakeTurn(battle,actor) && !needsDeathSave(battle,actor);
// A rules view redirects only turn budgets; actors, events and the initiative cursor remain shared.
export function turnView(battle,actor) {
  battle=viewRoots.get(battle) ?? battle;
  if(!actor || actor.side!=='party' || !sharedTurnGroup(battle).includes(actor) || initiativeActor(battle)?.id===actor.id) return battle;
  const states=battle.sharedTurns ??= {};
  states[actor.id] ??= freshTurn(battle.earlyMovement?.[actor.id] ?? 0);
  let views=turnViews.get(battle);if(!views) turnViews.set(battle,views=new Map());
  if(!views.has(actor.id)) {
    const view=new Proxy(battle,{
      get(target,key) {
        if(key==='actingActorId') return actor.id;
        return turnFields.includes(key) && initiativeActor(target)?.id!==actor.id ? (target.sharedTurns[actor.id] ??= freshTurn())[key] : Reflect.get(target,key);
      },
      set(target,key,value) {
        if(turnFields.includes(key) && initiativeActor(target)?.id!==actor.id) {
          (target.sharedTurns[actor.id] ??= freshTurn())[key]=value;
          if(key==='spent') (target.earlyMovement ??= {})[actor.id]=value;
          return true;
        }
        return Reflect.set(target,key,value);
      },
    });
    views.set(actor.id,view);viewRoots.set(view,battle);
  }
  return views.get(actor.id);
}
export const turnBudgetStamp=(battle,actor)=>{const view=turnView(battle,actor);return JSON.stringify(turnFields.map(key=>view[key]));};
export const actorIsUp = (actor) => Boolean(actor && actor.hp > 0 && !actor.dead);
export const occupies = (actor) => !actor.dead && !actor.escaped && !actor.carriedBy && !actor.draggedBy && actor.x != null && actor.y != null;
/** Dragging occupies both hands (weapon attacks, somatic/material spells, object use). */
export const handsOccupied = (actor) => Boolean(actor?.dragging);
/** True when the spell needs a free hand (Somatic or Material). Verbal-only spells return false. */
export function spellNeedsHands(spell) {
  const components = spell?.components;
  if (!components || typeof components !== 'object') return true;
  return Boolean(components.s || components.m);
}
export const modifier = (score) => score == null ? null : Math.floor((score - 10) / 2);
export const hasFeature = (actor,name) => actor.classRules?.edition === "2014" && actor.classRules.traits.includes(name);
export const condition = (actor,name) => actor?.conditions?.find(effect => effect.name === name &&
  (!effect.hideScene || !actor.sceneKey || effect.hideScene===actor.sceneKey));
export const incapacitated = (actor) => modsOf(actor).incapacitated;
const initiativeOwner=actor=>companionInitiativeOwner(actor) ?? actor?.summonInitiativeOwner;
const SPECTRAL_SUMMON = /(^|\|)(spiritual weapon|mordenkainens sword)$/i;
/** Spiritual Weapon is a spectral force: enemies cannot target it and it needs a conscious caster. */
export const isSpectralSummon = (actor) => Boolean(actor &&
  (actor.spectralWeapon || SPECTRAL_SUMMON.test(String(actor.summonSpell ?? ""))));
export const spectralSummonBlocked = (battle, actor) => {
  if (!isSpectralSummon(actor)) return false;
  const owner = battle?.actors?.find((entry) => entry.id === actor.summoner);
  return !owner || !actorIsUp(owner) || incapacitated(owner);
};

export function movementGroup(battle) {
  const first=initiativeActor(battle);
  if(!battle.round || !first) return [];
  if(first.side!=='party' || ownInitiativeAlly(first)) return [first];
  return sharedTurnGroup(battle).filter(actor=>!battle.sharedEnded?.[actor.id] && actorIsUp(actor) && occupies(actor) && !incapacitated(actor));
}

export const exploringMovement=(battle,actor)=>!battle.round ||
  actor?.side==='party' && !battle.order.includes(actor.id);
export const canMoveThisTurn=(battle,actor)=>exploringMovement(battle,actor) || movementGroup(battle).includes(actor);

export function withinCombatReach(battle,board,actor,foe) {
  return occupies(actor) && occupies(foe) && onBoardFloor(actor,board) && onBoardFloor(foe,board) &&
    distanceFt(actor,foe)<=60 && lineClear(battle,actor,foe,board);
}

/** Whether this foe is close and aware enough to pull an outsider into the fight. */
export function drawsIntoFight(battle,board,actor,foe) {
  const hidden=condition(actor,'Hidden');
  return !parleyPassage(battle,board,actorPartyId(actor),foe) && withinCombatReach(battle,board,actor,foe) &&
    (!hidden || canSee(battle,foe,actor,board) || hearsHiddenExplorer(battle,board,foe,actor));
}

export function joinNearbyCombat(battle,board,actor,random=Math.random) {
  if (!battle.round || battle.movement || battle.classReaction || !actorIsUp(actor) ||
      incapacitated(actor) || !exploringMovement(battle,actor)) return false;
  const hidden=condition(actor,'Hidden');
  const foe=battle.actors.find(other=>battle.order.includes(other.id) && actorIsUp(other) && !other.escaped && !other.surrendered &&
    (other.side==='hostile' || isPvpCombat(battle) && isCombatFoe(actor,other) && !sameParty(actor,other)) &&
    drawsIntoFight(battle,board,actor,other));
  if (!foe) return false;
  if (hidden) removeCondition(actor,hidden);
  joinInitiative(battle,actor,random);
  return true;
}

export function triggerCampAmbush(battle,board,actor,random=Math.random) {
  if (battle.round || actor?.side!=='party' || !actorIsUp(actor) || !occupies(actor)) return false;
  const waiting=waitingCamp(battle,board,actor);
  if (!waiting || insideShelter(waiting.ambush,actor) || !waiting.foes.some(foe=>withinCombatReach(battle,board,actor,foe))) return false;
  const party=battle.actors.filter(ally=>sameParty(ally,actor) && waiting.foes.some(foe=>withinCombatReach(battle,board,ally,foe)));
  delete battle.rest.ambushes[waiting.key];
  log(battle,'The creatures waiting outside camp move to attack.');
  recordAction(battle,actor,{action:'Camp ambush',kind:'rest',messages:[battle.log.at(-1)]});
  startInitiative(battle,random,new Set([...party,...waiting.foes].map(entry=>entry.id)),board);
  return true;
}

export function newBattle() {
  return {actors:[], order:[], turn:0, round:0, spent:0, dash:0, action:null, attacksMade:0, bonusUsed:false, log:[], terrain:{}, elapsed:0};
}

export function log(battle, text) {
  battle.log.push(text);
  captureMessage(battle,text);
  if (battle.log.length > 160) battle.log.splice(0, battle.log.length - 160);
}

export function makeActor(record) {
  return {
    attacks:[], spells:[], slots:{}, saves:{}, ability:{}, resist:[], immune:[], vulnerable:[],
    side:"hostile", hp:1, maxHp:1, tempHp:0, ac:10, speed:30, initiative:0, dex:10,
    successes:0, failures:0, prone:false, stable:false, dead:false, swings:1, resolveDeath:false,
    x:null, y:null, ...record, id:record.id ?? globalThis.crypto.randomUUID(),
  };
}

export function removeCondition(actor,effect) {
  if (actor.conditions) actor.conditions = actor.conditions.filter((entry) => entry !== effect);
  if (effect?.dominated) {
    delete actor.dominateOrder;
    delete actor.dominateControl;
  }
}

export function endConcentration(battle,caster) {
  if (!caster.concentration) return;
  log(battle,caster.name + " loses concentration on " + caster.concentration.name + ".");
  const tensers = /tenser.s transformation/i.test(caster.concentration.name);
  // Temporary hit points that last only as long as the spell (Tenser's Transformation).
  if (caster.tempConcentration) {caster.tempHp = 0;caster.tempExpires = null;delete caster.tempConcentration;}
  for (const actor of battle.actors) {
    if (actor.conditions?.some((effect) => effect.concentration === caster.id && effect.dominated)) {
      delete actor.dominateOrder;
      delete actor.dominateControl;
    }
    if (actor.conditions) actor.conditions = actor.conditions.filter((effect) => effect.concentration !== caster.id);
    if (actor.spellLights?.some(light=>light.concentration===caster.id))
      actor.spellLights=actor.spellLights.filter(light=>light.concentration!==caster.id);
  }
  if (battle.spellZones) battle.spellZones = battle.spellZones.filter((zone) => zone.caster !== caster.id || zone.concentration===false);
  dismissSummons(battle,caster.id,{concentrationOnly:true});
  delete caster.concentration;
  syncAntimagic(battle);
  for (const actor of battle.actors) if (actor.wildShape?.polymorph === caster.id) endWildShape(battle,actor);
  for (const actor of battle.actors) syncStatusHp(actor);
  if (tensers && !caster.dead && !savingThrow(caster,'con',{battle,dc:15}).saved) {
    setExhaustion(caster,exhaustionLevel(caster)+1);
    log(battle,caster.name+' is left exhausted as the transformation ends.');
  }
}

export function startConcentration(battle,caster,name,duration) {
  endConcentration(battle,caster);
  caster.concentration = {name,expires:(battle.elapsed ?? 0)+duration};
}

/** Seconds / round budget still left on the caster's concentration spell (6 seconds = 1 round). */
export function concentrationRemaining(battle,actor) {
  if (!actor?.concentration) return null;
  const seconds = Math.max(0,(actor.concentration.expires ?? 0) - (battle?.elapsed ?? 0));
  return {seconds, rounds: Math.max(0, Math.ceil(seconds / 6)), name: actor.concentration.name};
}

function clearAstralForm(actor) {
  delete actor.astralArms;
  delete actor.astralVisage;
  delete actor.astralBody;
  delete actor.astralAwakened;
}

export function addCondition(battle,actor,name,duration,properties = {},message) {
  if (hasClassTrait(actor,"Divine Health") && afflictionKind({...properties,name}) === "disease") {
    log(battle,actor.name+" is immune to disease.");
    return;
  }
  if (storedDamageTypes(actor.conditionImmune).includes(name.toLowerCase()) || modsOf(actor).conditionImmune.includes(name.toLowerCase())) {
    log(battle,actor.name + " is immune to " + name.toLowerCase() + ".");
    return;
  }
  const ward=wardedBy(battle,actor,name);
  if (ward) {
    log(battle,actor.name+" can’t be "+name.toLowerCase()+" ("+ward+").");
    return;
  }
  const effects = actor.conditions ??= [];
  const entry={name,expires:(battle.elapsed ?? 0)+duration,...properties};
  effects.push(entry);
  log(battle,message ?? (actor.name + (properties.rollModifiers || properties.mods ? " gains "+name+"." : name === "Dragon’s Breath" ? " gains Dragon’s Breath." : " is " + name.toLowerCase() + ".")));
  syncStatusHp(actor);
  if (["Unconscious","Asleep"].includes(name) && actor.wildShape) endWildShape(battle,actor);
  if (["Unconscious","Asleep"].includes(name) && rageEntry(actor)) removeCondition(actor,rageEntry(actor));
  if (incapacitated(actor)) {
    clearAstralForm(actor);
    delete actor.bladesong;
    delete actor.historyWhims;
    removeCondition(actor,condition(actor,'History’s Whims'));
    endConcentration(battle,actor);
  }
  return entry;
}

export function endWildShape(battle,actor,map) {
  const form = revertWildShape(actor);
  if (!form) return;
  // Polymorph has nothing left to hold once its creature is itself again.
  const holder = form.polymorph && battle.actors.find(entry => entry.id === form.polymorph);
  if (holder?.concentration?.name === 'Polymorph') endConcentration(battle,holder);
  // Stepped aside to fit the form and has not moved since: back to the square it was on.
  if (form.stepped && actor.x === form.stepped.to.x && actor.y === form.stepped.to.y) {
    Object.assign(actor,form.stepped.from);
    settleHeights(battle);
  }
  if (map && occupies(actor) && !canStand(battle,actor,actor.x,actor.y,map)) {
    const origin = {x:actor.x,y:actor.y};
    for (let radius=1;radius<Math.max(map.cols,map.rows);radius++) {
      let destination;
      for (let y=Math.max(0,origin.y-radius);y<=Math.min(map.rows-1,origin.y+radius) && !destination;y++) {
        for (let x=Math.max(0,origin.x-radius);x<=Math.min(map.cols-1,origin.x+radius);x++) {
          if (Math.max(Math.abs(x-origin.x),Math.abs(y-origin.y)) !== radius || !canStand(battle,actor,x,y,map)) continue;
          if (lineClear(battle,origin,{x,y},map)) {destination={x,y};break;}
        }
      }
      if (destination) {Object.assign(actor,destination);break;}
    }
  }
  log(battle,actor.name+" reverts from "+form.name+".");
}

export function advanceTime(battle, seconds) {
  battle.elapsed = (battle.elapsed ?? 0) + seconds;
  // Out of combat, Regenerate's 1 HP per turn is applied for the whole stretch of time at once.
  if (!battle.round) for (const creature of battle.actors) {
    const regen = !creature.dead && modsOf(creature).regen;
    if (regen) heal(creature,regen * Math.floor(seconds / 6));
  }
  clearLostSpirits(battle);
  expireCustomZones(battle);
  for (const actor of battle.actors) if (efaLevel(actor)) updateEfaItems(battle,actor);
  if(battle.markers?.some(marker=>marker.spentLight&&marker.light?.expires<=battle.elapsed)){
    battle.markers=battle.markers.filter(marker=>!marker.spentLight||marker.light.expires>battle.elapsed);
  }
  if(battle.spellZones?.some(zone=>zone.expires!=null&&zone.expires<=battle.elapsed)){
    battle.spellZones=battle.spellZones.filter(zone=>zone.expires==null||zone.expires>battle.elapsed);
  }
  for (const creature of battle.actors) {
    if(creature.handLight?.expires<=battle.elapsed)delete creature.handLight;
    if(creature.spellLights?.length)creature.spellLights=creature.spellLights.filter(light=>light.expires>battle.elapsed);
    if (creature.astralArms?.expires <= battle.elapsed || incapacitated(creature) || !actorIsUp(creature)) delete creature.astralArms;
    if (creature.astralVisage?.expires <= battle.elapsed || incapacitated(creature) || !actorIsUp(creature)) delete creature.astralVisage;
    if (!creature.astralArms || !creature.astralVisage) {
      delete creature.astralBody;
      delete creature.astralAwakened;
    } else if (creature.astralAwakened?.expires <= battle.elapsed) delete creature.astralAwakened;
    if (creature.inspiration?.expires <= battle.elapsed) {
      delete creature.inspiration;
      delete creature.inspirationArmed;
    }
    if (creature.bladesong?.expires <= battle.elapsed || incapacitated(creature)) delete creature.bladesong;
    if (creature.concentration?.expires <= battle.elapsed) endConcentration(battle,creature);
    advanceMonsterDisease(battle,creature);
    if (creature.conditions) creature.conditions = creature.conditions.filter((effect) => effect.expires > battle.elapsed);
    syncStatusHp(creature);
    if (creature.summonExpires != null && creature.summonExpires <= battle.elapsed) dismissSummons(battle,null,{only:creature.id});
    if (creature.tempExpires && creature.tempExpires <= battle.elapsed) {
      creature.tempHp = 0;
      creature.agathys = null;
      creature.tempExpires = null;
    }
    if (creature.wildShape?.expires <= battle.elapsed) endWildShape(battle,creature);
    if (creature.aidExpires && creature.aidExpires <= battle.elapsed) {
      expireWildShapeAid(creature);
      creature.maxHp -= creature.aid;
      creature.hp = Math.max(0,creature.hp-creature.aid);
      creature.aid = 0;
      creature.aidExpires = null;
      if (!creature.hp && creature.wildShape) endWildShape(battle,creature);
      if (!creature.hp) {
        creature.prone = true;
        if (!creature.resolveDeath) creature.dead = true;
        endConcentration(battle,creature);
      }
      log(battle,"Aid expires for "+creature.name+".");
    }
  }
  if (!battle.round) pruneDismissed(battle);
}

// Flesh to Stone and the indigo prismatic ray: three failures turn the creature, three successes free it.
function tallyConditionSave(battle,actor,effect,passed) {
  const {tally} = effect;
  if (passed) effect.successes = (effect.successes ?? 0) + 1;
  else effect.failures = (effect.failures ?? 0) + 1;
  log(battle,actor.name + " — " + (effect.spellName ?? effect.name) + ": " + (effect.successes ?? 0) + "/" + tally.successes +
    " successes, " + (effect.failures ?? 0) + "/" + tally.failures + " failures.");
  if ((effect.failures ?? 0) >= tally.failures) {
    removeCondition(actor,effect);
    const {name,expires,repeatSave,repeatWhen,dc,tally:_,successes,failures,spellName,...kept} = effect;
    addCondition(battle,actor,tally.becomes,expires-(battle.elapsed ?? 0),kept);
    return false;
  }
  return (effect.successes ?? 0) >= tally.successes;
}

// Repeat saving throws declared by conditions: `repeatSave` (ability) with `repeatWhen` 'end' (default), 'start' or 'damaged'.
export function repeatConditionSaves(battle,actor,when,random = Math.random) {
  for (const effect of [...(actor.conditions ?? [])]) {
    if (!effect.repeatSave || (effect.repeatWhen ?? "end") !== when || !actorIsUp(actor)) continue;
    const {repeatDamage} = effect;
    const passed = withActionEvent(battle,actor,{action:(effect.spellName ?? effect.name)+" saving throw",kind:"save"},() => {
      const automatic = autoFailsSave(actor,effect.repeatSave);
      const map = adventureBoard(battle);
      const roll = () => savingThrow(actor,effect.repeatSave,{battle,dc:effect.dc,map,random,damaging:Boolean(repeatDamage),frighten:effect.name==='Frightened'});
      const save = automatic ? null : effect.spellName || effect.spell ? withMagic(roll) : roll();
      const passed = Boolean(save?.saved);
      if (automatic) captureSave(battle,actor,effect.repeatSave,false,effect.dc);
      log(battle,actor.name + " repeats the save against " + (effect.spellName ?? effect.name) + " — " + (save?.total ?? "automatic failure") + " vs DC " +
        effect.dc + (passed ? ", succeeds." : ", fails."));
      if (!passed && repeatDamage) {
        const source = battle.actors.find(entry=>entry.id===effect.source);
        const roll = rollDice(repeatDamage.formula,{random,label:effect.spellName+" damage"});
        recordDamage(battle,actor,roll.total,repeatDamage.type,roll.breakdown,false,random,source,
          {magical:true,spell:true,spellLevel:effect.spellLevel,map});
      }
      return passed;
    });
    if (effect.tally ? tallyConditionSave(battle,actor,effect,passed) : passed) {
      removeCondition(actor,effect);
      const source = (repeatDamage || effect.tally || effect.endsSpell) && effect.concentration && battle.actors.find(entry=>entry.id===effect.concentration);
      if (source?.concentration && source.concentration.name === effect.spellName &&
          !battle.actors.some(entry=>entry.conditions?.some(status=>status.concentration===source.id))) {
        endConcentration(battle,source);
      }
    } else if (!passed && effect.banishOnFail) {
      removeCondition(actor,effect);
      // A foe sent to another plane is out of the fight; a hero is held elsewhere until the status ends.
      if (actor.side !== 'party') actor.escaped = true;
      else addCondition(battle,actor,'Banished',86400,{source:effect.source,spell:effect.spell,spellLevel:effect.spellLevel,
        statusOnly:true,mods:{banished:true,speedZero:true}});
      log(battle,actor.name+' is banished to another plane.');
    }
  }
}

function resetActorTurn(battle,actor,random = Math.random) {
  delete actor.thundermongerSpent;
  delete actor.stepOfTheWind;
  delete actor.halted;
  delete actor.readied;
  syncCombatStates(battle);
  actor.dodging=false;actor.disengaged=false;actor.reactionUsed=false;actor.steadyAim=false;
  delete actor.displacementDown;
  // Where the turn began, for a pounce or a charge.
  actor.turnStart={x:actor.x,y:actor.y};
  burstFromIce(battle,actor);
  survivorHeals(battle,actor);
  if (!actor.hp && !actor.dead && !actor.stable && actor.items?.length && itemFlag(actor,'stabilizes')) {
    actor.stable=true;
    log(battle,actor.name+'’s magic stops the bleeding.');
  }
  // The rage lasts until no foe is left standing within 60 feet.
  if (actor.berserk && !battle.actors.some(other=>other!==actor && actorIsUp(other) && occupies(other) &&
      other.side!==actor.side && other.side!=='neutral' && distanceFt(actor,other)<=60)) {
    delete actor.berserk;
    log(battle,actor.name+' comes back to their senses.');
  }
  arrowOfRenewalStart(battle,actor,random);
  const regen=!actor.dead && modsOf(actor).regen;
  if(regen && actor.hp<actor.maxHp) log(battle,actor.name+' regenerates '+heal(actor,regen)+' HP.');
  const natural=!actor.dead && regeneration(actor);
  if(natural) {
    if(actor.regenStopped) {
      delete actor.regenStopped;
      if(!actor.hp && natural.fromZero) {
        actor.dead=true;actor.defeatedAt=Date.now();actor.defeatedElapsed=battle.elapsed ?? 0;
        log(battle,actor.name+' does not get up again.');
        awardDefeatXP(battle,actor,null,log);
      }
    } else if((actor.hp>0 || natural.fromZero) && actor.hp<actor.maxHp && !actor.knockedOut) {
      log(battle,actor.name+' regenerates '+heal(actor,natural.amount)+' HP.');
    }
  }
  if(actor.legendary) actor.legendary.points=actor.legendary.max;
  flushPendingDamage(battle,actor,'start',random);
  if (expireTurnStatuses(battle.actors,actor,'start',battle.round)) for (const creature of battle.actors) syncStatusHp(creature);
  customZoneTriggers(battle,actor,'start',undefined,random);
  repeatConditionSaves(battle,actor,'start',random);
  resolveStrikeTurn(battle,actor,random);
  triggerPhantasm(battle,actor,adventureBoard(battle),random);
  monsterAuras(battle,actor,adventureBoard(battle),random);
  freezingStart(battle,actor,adventureBoard(battle),random);
  for(const creature of battle.actors) {
    if(creature.slowedBy===actor.id) creature.slowedBy=null;
    if(creature.helped?.helper===actor.id) delete creature.helped;
  }
}
function resetTurn(battle,random = Math.random) {
  const actor=initiativeActor(battle);if(!actor) return;
  Object.assign(battle,freshTurn(battle.earlyMovement?.[actor.id] ?? 0));
  rechargePet(battle,actor,random);
  if (actor.side === 'party' && !ownInitiativeAlly(actor)) {
    battle.sharedTurns={};battle.sharedEnded={};
    resetActorTurn(battle,actor,random);
    for(const member of sharedTurnGroup(battle)) if(member.id!==actor.id) {
      if(battle.boutId && isPlayerCharacter(member) && member.hp===0){battle.sharedEnded[member.id]=true;continue;}
      resetActorTurn(battle,member,random);
      battle.sharedTurns[member.id]=freshTurn(battle.earlyMovement?.[member.id] ?? 0);
    }
  } else {
    // Monster turns must not wipe finished PC marks — interleaved initiative would
    // otherwise reopen the whole party after the first goblin acted.
    battle.sharedTurns={};
    resetActorTurn(battle,actor,random);
  }
  beginTurnClock(battle,sharedTurnGroup(battle).filter(member=>canTakeTurn(battle,member)));
  delete battle.earlyMovement;
  if(actor.hp===0 && actor.resolveDeath && !actor.stable) log(battle,actor.name+' must make a death saving throw.');
}

/** Feral Instinct: advantage on initiative. Superior Inspiration: a Bard with no Bardic Inspiration left regains one die. */
function rollInitiative(battle,actor,random) {
  const initiative = actor.initiative+(hasClassTrait(actor,"Rakish Audacity") ? actor.ability.cha ?? 0 : 0)+(hasFeat(actor,'Alert') ? 5 : 0);
  const roll = d20(initiative,{actor,check:true,advantage:hasClassTrait(actor,"Feral Instinct") || Boolean(["Helm of Awareness","Sentinel Shield","Weapon of Warning"].some(name=>equippedInfusion(actor,name))),random,label:"Initiative",who:actor.name,disadvantage:exhaustionLevel(actor)>0 || Boolean(actor.offGuard)});
  const superiority = actor.resources?.["superiority-dice"];
  if (superiority?.current === 0 && hasClassTrait(actor,"Relentless")) {
    superiority.current = 1;
    log(battle,actor.name+" regains a superiority die with Relentless.");
  }
  const pool = actor.resources?.inspiration;
  if (pool && hasClassTrait(actor,"Superior Inspiration") && pool.current === 0) {
    pool.current = 1;
    log(battle,actor.name+" regains a Bardic Inspiration die from Superior Inspiration.");
  }
  return roll;
}

export function startInitiative(battle, random = Math.random, participantIds = null, map) {
  bindAdventureBoard(battle,map);
  if (battle.round) error("Initiative is already running.");
  const ready = battle.actors.filter((actor) => occupies(actor) && actor.side !== "neutral" && !actor.unrevealed &&
    !actor.surrendered && (!participantIds || participantIds.has(actor.id) ||
      actor.loreholdOwner && participantIds.has(actor.loreholdOwner) || actor.summoner && participantIds.has(actor.summoner)));
  if (ready.length < 2) error("Place at least two tokens on the grid.");
  // Delayed hazards are encounter state; never carry them into a new fight.
  battle.hazardTelegraphs = [];
  battle.combatId=crypto.randomUUID();
  delete battle.equipmentChangeRounds;
  // Fighting pets come in beside their owners.
  for (const owner of [...ready]) {
    const pet=spawnPet(battle,owner,map ?? adventureBoard(battle));
    if(pet)ready.push(pet);
  }
  const readyIds=new Set(ready.map(actor=>actor.id));
  for (const actor of ready) {
    delete actor.artificerWorkshop;
    delete actor.efaWorkshop;
    delete actor.homunculusInfusionReady;
    delete actor.hitDiceReady;
    delete actor.windingPath;
  }
  const ancientCompanions=ready.filter(actor=>readyIds.has(actor.loreholdOwner));
  const scores = ready.filter(actor=>!readyIds.has(actor.loreholdOwner)).map((actor) => {
    const roll = withActionEvent(battle,actor,{action:"Initiative",kind:"initiative"},
      () => rollInitiative(battle,actor,random));
    actor.initiativeRoll = roll.total;
    return actor;
  }).sort((a, b) => b.initiativeRoll - a.initiativeRoll || (b.dex ?? 0) - (a.dex ?? 0));
  const ordinary = scores.filter(actor => !initiativeOwner(actor));
  const servants=[...scores.filter(initiativeOwner),...ancientCompanions];
  const parts = ordinary.flatMap(actor => [actor,...servants.filter(servant => initiativeOwner(servant) === actor.id)]);
  for (const servant of servants) {
    const owner = ordinary.find(actor => actor.id === initiativeOwner(servant));
    if (owner) servant.initiativeRoll = owner.initiativeRoll;
    else parts.push(servant);
  }
  battle.order = parts.map(({id}) => id);
  battle.encounterParticipants=ready.filter(actor=>actor.side==='party' && !companionInitiativeOwner(actor) && !actor.summonOwnTurn).map(actor=>actor.id);
  battle.round = 1;
  battle.turn = 0;
  battle.deathRolled = false;
  delete battle.earlyMovement;delete battle.truceVotes;
  const pcs=ready.filter(actor=>actor.side==='party' && !companionInitiativeOwner(actor) && !actor.summonOwnTurn);
  const hostiles=ready.filter(actor=>actor.side==='hostile');
  for(const pc of pcs)for(const foe of hostiles)noteSeen(pc,foe);
  battle.combatKind=pcs.length>=2 && !hostiles.length ? 'pvp' : hostiles.length ? 'encounter' : 'pvp';
  runAdventureHooks('combatStart',battle,map,{random});
  resetTurn(battle,random);
  log(battle, "Initiative — " + parts.map((actor) => actor.name + " " + actor.initiativeRoll).join(", ") + ".");
  dispatchAdventureEvent("onRoundStart",battle,map,{round:1,actor:currentActor(battle),random});
  return currentActor(battle);
}

export function joinInitiative(battle, actor, random = Math.random) {
  if (!battle.round || actor.unrevealed || !actorIsUp(actor) || !occupies(actor) || battle.order.includes(actor.id)) return;
  if(actor.side==='party' && !actor.summonOwnTurn && !(battle.encounterParticipants ??= []).includes(actor.id))battle.encounterParticipants.push(actor.id);
  for(const other of battle.actors.filter(entry=>battle.order.includes(entry.id))){
    if(actor.side==='hostile' && other.side==='party')noteSeen(other,actor);
    else if(actor.side==='party' && other.side==='hostile')noteSeen(actor,other);
  }
  const left=actor.leftFight?.combat===battle.combatId ? actor.leftFight : null;
  delete actor.leftFight;
  if(!left) actor.initiativeRoll = withActionEvent(battle,actor,{action:"Join initiative",kind:"initiative"},
    () => rollInitiative(battle,actor,random)).total;
  if(left?.acted && left.round===battle.round) (battle.sharedEnded ??= {})[actor.id]=true;
  const index = battle.order.findIndex((id) => {
    const other = battle.actors.find((entry) => entry.id === id);
    return other && (other.initiativeRoll < actor.initiativeRoll ||
      (other.initiativeRoll === actor.initiativeRoll && (other.dex ?? 0) < (actor.dex ?? 0)));
  });
  if (index < 0) battle.order.push(actor.id);
  else {
    battle.order.splice(index,0,actor.id);
    if (index <= battle.turn) battle.turn += 1;
  }
  // A pet whose owner joins late comes with them, and acts right after.
  const pet=spawnPet(battle,actor,adventureBoard(battle));
  if (pet) {
    pet.initiativeRoll=actor.initiativeRoll;
    const at=battle.order.indexOf(actor.id)+1;
    battle.order.splice(at,0,pet.id);
    if (at <= battle.turn) battle.turn += 1;
  }
  const companion=battle.actors.find(entry=>entry.loreholdOwner===actor.id && actorIsUp(entry) && occupies(entry) &&
    (entry.sceneKey??actor.sceneKey)===actor.sceneKey && !battle.order.includes(entry.id));
  if (companion) {
    const companionIndex=battle.order.indexOf(actor.id)+1;
    companion.initiativeRoll=actor.initiativeRoll;
    battle.order.splice(companionIndex,0,companion.id);
    if (companionIndex<=battle.turn) battle.turn++;
  }
  log(battle,actor.name+" joins initiative with "+actor.initiativeRoll+".");
  // Summons that slipped away with their caster come back with them.
  for(const follower of followersOf(battle,actor)) if(follower.leftFight?.combat===battle.combatId) joinInitiative(battle,follower,random);
}

export const followersOf=(battle,owner)=>battle.actors.filter(actor=>actor.id!==owner.id &&
  [actor.summoner,actor.loreholdOwner,actor.homunculusOwner].includes(owner.id));

/** A slain foe keeps its place in the order, for experience, loot and being brought back, but is no longer
 *  listed. The party's fallen still are. */
export const listedInOrder=actor=>Boolean(actor) && !actor.delveAnchor && !(actor.dead && actor.side!=='party');

/** Strikes a creature from the order altogether, without costing anyone else their turn. */
export function dropFromInitiative(battle,actor,random=Math.random) {
  battle=viewRoots.get(battle) ?? battle;
  // Whoever holds the turn hands it on first. Marked defeated, it has nothing to finish and no death save to owe.
  if (battle.round && (currentActor(battle)?.id===actor.id || battle.order[battle.turn]===actor.id)) {
    actor.dead=true;
    endTurn(battle,random,actor);
  }
  const at=battle.order?.indexOf(actor.id) ?? -1;
  if (at<0) return;
  battle.order.splice(at,1);
  // Everyone after it has moved up one, the creature whose turn it is included.
  if (at<battle.turn) battle.turn-=1;
}

/** Takes a creature and its followers out of a fight that carries on without them.
 *  Whether they are allowed to go is leave-combat.mjs's question. */
export function leaveInitiative(battle,actor,random=Math.random) {
  battle=viewRoots.get(battle) ?? battle;
  const leaving=[actor,...followersOf(battle,actor)].filter(member=>battle.order.includes(member.id));
  const ids=new Set(leaving.map(member=>member.id));
  const staying=battle.order.map(id=>battle.actors.find(entry=>entry.id===id))
    .some(entry=>entry && !ids.has(entry.id) && entry.side==='party' && !entry.dead);
  if(!staying) {
    log(battle,actor.name+" gets away.");
    endInitiative(battle,random);
    return 'ended';
  }
  for(const member of leaving) member.leftFight={combat:battle.combatId,round:battle.round,
    acted:Boolean(canTakeTurn(battle,member) || battle.sharedEnded?.[member.id] || battle.order.indexOf(member.id)<battle.turn)};
  // Anyone leaving on their own turn finishes it first.
  for(let pass=battle.order.length;pass>0 && battle.round;pass--) {
    const due=leaving.find(member=>canTakeTurn(battle,member) && !needsDeathSave(battle,member));
    if(!due) break;
    endTurn(battle,random,due);
  }
  if(!battle.round) return 'ended';
  for(const member of leaving) {
    let index=battle.order.indexOf(member.id);
    if(index===battle.turn) {
      // Teammates still sharing this turn keep it: one of them takes over the slot.
      const heir=sharedTurnGroup(battle).find(other=>!ids.has(other.id) && !battle.sharedEnded?.[other.id]);
      if(heir) {
        const view=turnView(battle,heir);
        const budget=Object.fromEntries(turnFields.map(key=>[key,view[key]]));
        const from=battle.order.indexOf(heir.id);
        battle.order.splice(from,1);
        if(from<index) index--;
        battle.order[index]=heir.id;
        battle.turn=index;
        Object.assign(battle,budget);
        delete battle.sharedTurns?.[heir.id];
      } else battle.order.splice(index,1);
    } else {
      battle.order.splice(index,1);
      if(index<battle.turn) battle.turn--;
    }
    for(const table of [battle.sharedTurns,battle.sharedEnded,battle.earlyMovement,battle.turnClock?.deadlines]) if(table) delete table[member.id];
    clearTurnStatuses(battle.actors,member);
    if(member.prone && member.hp>0 && !member.dead && speedOf(member)>0) member.prone=false;
  }
  battle.turn%=battle.order.length || 1;
  restPetsAfterFight(battle,ids);
  log(battle,actor.name+" leaves the fight.");
  return 'left';
}

/** What the end of one creature's turn does, to it and to those waiting on it. */
function finishActorTurn(battle,actor,budget,random) {
  finishWildSurgeTurn(battle,actor,adventureBoard(battle),random);
  customZoneTriggers(battle,actor,'end',undefined,random);
  delete actor.smiteWindow;
  if (battle.combatId) actor.actedCombat=battle.combatId;
  for (const creature of battle.actors) delete creature.halted;
  const rage = rageEntry(actor);
  if (rage) {
    if (rageLapses(actor,rage)) {
      removeCondition(actor,rage);
      log(battle,actor.name+"’s rage fades: no hostile creature was attacked and no damage was taken.");
    } else {rage.attacked = false; rage.hurt = false;}
  }
  for (const creature of battle.actors) {
    if (creature.conditions) creature.conditions = creature.conditions.filter((effect) =>
      effect.untilTurn !== actor.id || effect.untilRound > battle.round);
    if (creature.dominateControl?.untilActor === actor.id && creature.dominateControl.untilRound <= battle.round) {
      delete creature.dominateControl;
      log(battle, "Total control over " + creature.name + " ends.");
    }
  }
  repeatConditionSaves(battle,actor,"end",random);
  flushPendingDamage(battle,actor,'end',random);
  if (expireTurnStatuses(battle.actors,actor,'end',battle.round)) for (const creature of battle.actors) syncStatusHp(creature);
  if (actor.concentration?.bolt && budget.action && budget.action !== "witch-bolt") endConcentration(battle,actor);
  actor.mocked = false;
  for (const creature of battle.actors) {
    if (creature.sliver?.caster === actor.id && creature.sliver.round <= battle.round) creature.sliver = null;
  }
  runLegendaryActions(battle,actor,adventureBoard(battle),random);
}

/** A live game has no turns: one round going by for one creature is the end of its turn, then the start of its next. */
export function passActorRound(battle,actor,random = Math.random) {
  finishActorTurn(battle,actor,battle,random);
  resetActorTurn(battle,actor,random);
}

/** A live game walks a creature one square at a time: what stepping into this one does to it. */
export function enterSquare(battle,actor,x,y,board,random = Math.random) {
  const previous={x:actor.x,y:actor.y};
  actor.x=x;actor.y=y;
  triggerSpellMovement(battle,actor,board,random);
  customZoneTriggers(battle,actor,'enter',previous,random);syncCarriedBody(battle,actor,previous);pullStormCord(battle,actor,board);refreshFollowZones(battle,actor,board);
  checkSpellTethers(battle,board);
  dragGrappled(battle,actor,previous,board);carryPair(battle,actor);followMonsterZones(battle,board);
}

export function endTurn(battle, random = Math.random, selected = currentActor(battle)) {
  battle=viewRoots.get(battle) ?? battle;
  if (!battle.round) error("Start initiative first.");
  if (battle.movement) error("Resolve the opportunity attack before ending the turn.");
  if (battle.classReaction) error("Resolve Deflect Missiles before ending the turn.");
  const actor=selected;
  // Defeated tokens can still hold the initiative cursor after a final death save; skip them.
  const skippingDead = Boolean(actor?.dead);
  if (!skippingDead && !canTakeTurn(battle, actor)) error('This character cannot end a turn at the current initiative.');
  if (needsDeathSave(battle,actor)) error("Roll this character's death save before ending the turn.");
  const budget = skippingDead ? battle : turnView(battle, actor);
  if (extendTimeStop(battle,actor,()=>Object.assign(budget,freshTurn(0)))) {
    const previous=battle.turnClock?.deadlines;
    beginTurnClock(battle,[actor]);
    battle.turnClock.deadlines={...previous,...battle.turnClock.deadlines};
    return actor;
  }
  if (actor && !skippingDead) finishActorTurn(battle,actor,budget,random);
  else if (actor) finishWildSurgeTurn(battle,actor,adventureBoard(battle),random);
  if (actor?.side === 'party' && !ownInitiativeAlly(actor)) {
    battle.sharedEnded ??= Object.fromEntries(battle.order.slice(0,battle.turn).map(id=>[id,true]));
    battle.sharedEnded[actor.id]=true;
    // A dead initiative lead never took an end-turn; treat them as finished so living allies can advance.
    const lead = initiativeActor(battle);
    if (lead?.dead) battle.sharedEnded[lead.id] = true;
    const pending=sharedTurnGroup(battle).filter(member=>!battle.sharedEnded[member.id]);
    if(pending.length) {
      if (battle.sharedEnded[initiativeActor(battle)?.id] || initiativeActor(battle)?.dead) {
        const leadNow = initiativeActor(battle);
        const leadIndex = battle.turn;
        const leadParty = leadNow?.partyId || 'party-1';
        // Only hop the cursor within a contiguous party block. Jumping past hostiles
        // would skip their turns once the shared party wave finishes.
        const next = pending.find((member) => {
          const index = battle.order.indexOf(member.id);
          if (index <= leadIndex) return false;
          for (let i = leadIndex + 1; i < index; i++) {
            const between = battle.actors.find((entry) => entry.id === battle.order[i]);
            if (!between || between.side !== 'party' || ownInitiativeAlly(between) || (between.partyId || 'party-1') !== leadParty) {
              return false;
            }
          }
          return true;
        });
        if (next) {
          const nextBudget=Object.fromEntries(turnFields.map(key=>[key,turnView(battle,next)[key]]));
          battle.sharedTurns ??= {};
          if (leadNow) battle.sharedTurns[leadNow.id]=Object.fromEntries(turnFields.map(key=>[key,battle[key]]));
          battle.turn=battle.order.indexOf(next.id);Object.assign(battle,nextBudget);
          delete battle.sharedTurns[next.id];
          if(battle.earlyMovement) delete battle.earlyMovement[next.id];
        }
      }
      return initiativeActor(battle);
    }
  }
  for (let checked = 0; checked < battle.order.length; checked++) {
    battle.turn += 1;
    if (battle.turn === battle.order.length) {
      battle.turn = 0;
      battle.round += 1;
      delete battle.earlyMovement;delete battle.sharedEnded;delete battle.sharedTurns;
      advanceTime(battle,6);
      dispatchAdventureEvent("onRoundStart",battle,null,{round:battle.round,actor:currentActor(battle),random});
      runLairActions(battle,adventureBoard(battle),random);
    }
    const next = currentActor(battle);
    // Surrendered and escaped creatures no longer take initiative turns.
    const inactive = Boolean(next && (next.side === 'neutral' || next.escaped || next.pocketed));
    if (next?.dead || inactive) {
      for (const entry of battle.actors) {
        if (entry.slowedBy === next.id) entry.slowedBy = null;
      }
      clearTurnStatuses(battle.actors,next);
    }
    // In a bout, a fighter who is out is passed over.
    const out = Boolean(next && battle.boutId && isPlayerCharacter(next) && next.hp === 0);
    if (next && !next.dead && !inactive && !out && !battle.sharedEnded?.[next.id]) {
      battle.deathRolled = false;
      resetTurn(battle,random);
      log(battle, "Round " + battle.round + " · " + next.name + "’s turn.");
      return next;
    }
  }
  battle.round = 0;
  settleAfterFight(battle);
  finishCombatSurges(battle,adventureBoard(battle),random);
  delete battle.turnClock;
  delete battle.equipmentChangeRounds;
  clearCombatFumbles(battle);
  battle.order = [];
  battle.hazardTelegraphs = [];
  recoverAmmo(battle,log);
  endTimeStop(battle);
  log(battle, "Initiative ended.");
  return null;
}

/** With no more turns to come, turn-timed statuses end and whoever is able gets up off the floor:
 *  outside a fight there is no Stand up button. */
export function settleAfterFight(battle) {
  clearTurnStatuses(battle.actors);
  for (const actor of battle.actors) if (actor.prone && actor.hp>0 && !actor.dead && speedOf(actor)>0) actor.prone=false;
}

export function endInitiative(battle,random=Math.random) {
  delete battle.enemyInspiration;
  delete battle.playerInspiration;
  if (battle.movement) error("Resolve the opportunity attack first.");
  battle.order = [];
  battle.round = 0;
  settleAfterFight(battle);
  finishCombatSurges(battle,adventureBoard(battle),random);
  delete battle.turnClock;
  delete battle.equipmentChangeRounds;
  clearCombatFumbles(battle);
  battle.turn = 0;
  battle.hazardTelegraphs = [];
  delete battle.earlyMovement;delete battle.sharedTurns;delete battle.sharedEnded;
  delete battle.truceVotes;delete battle.combatKind;delete battle.encounterParticipants;
  recoverAmmo(battle,log);
  endTimeStop(battle);
  restPetsAfterFight(battle);
  runAdventureHooks('combatEnd',battle,adventureBoard(battle));
  log(battle, "Initiative ended.");
}

/** Opt into ending a pure PvP scrap. Combat ends when every living PC in initiative has opted in. */
export function requestTruce(battle, actor) {
  if (!battle.round) error("No combat is running.");
  if (battle.movement) error("Resolve the opportunity attack first.");
  if (battle.classReaction) error("Resolve the pending reaction first.");
  if (!actor || actor.side !== 'party' || actor.dead) error("Only player characters in the fight can call a truce.");
  if (!battle.order.includes(actor.id)) error("This character is not in the fight.");
  const participants = battle.order.map(id => battle.actors.find(entry => entry.id === id))
    .filter(entry => entry && entry.side === 'party' && !entry.dead);
  const hostiles = battle.order.map(id => battle.actors.find(entry => entry.id === id))
    .filter(entry => entry && entry.side === 'hostile' && entry.hp > 0 && !entry.dead);
  if (hostiles.length) error("Leave combat / truce is only available during player vs player fights.");
  if (participants.length < 2) error("Truce needs at least two player characters in the fight.");
  (battle.truceVotes ??= {})[actor.id] = true;
  battle.combatKind = 'pvp';
  const pending = participants.filter(entry => !battle.truceVotes[entry.id]);
  if (pending.length) {
    log(battle, actor.name + " offers a truce. Waiting on " + pending.map(entry => entry.name).join(", ") + ".");
    return 'pending';
  }
  endInitiative(battle);
  log(battle, "All players agree to leave combat. Free movement restored.");
  return 'ended';
}

/** Refusing (or withdrawing) a truce clears every vote, so nobody is left half agreed. */
export function declineTruce(battle, actor) {
  if (!Object.keys(battle.truceVotes ?? {}).length) error("No truce is on offer.");
  if (!actor || !battle.order.includes(actor.id)) error("This character is not in the fight.");
  delete battle.truceVotes;
  log(battle, actor.name + " keeps fighting. The truce is off.");
}

export function speedOf(actor) {
  const mods = modsOf(actor);
  // Kennel wolves stay fixed while tethered to the rock.
  if (actor?.chained) return 0;
  if (mods.incapacitated || mods.speedZero || actor.steadyAim || actor.halted) return 0;
  if (actor.mountedOn && actor.mountSpeed != null) return actor.mountSpeed;
  // Hovering things list no walking speed at all: flying is how they get about.
  const walk=condition(actor,'Gaseous Form') ? 10 : (actor.speed || actor.flySpeed || 0)+equipmentSpeedAdjustment(actor);
  let speed = Math.max(0, walk+(actor.bladesong ? 10 : 0)-(actor.slowedBy ? 10 : 0)+mods.speedBonus);
  if (mods.speedMultiplier !== 1) speed = Math.floor(speed*mods.speedMultiplier/5)*5;
  if (overloaded(actor)) speed = Math.min(speed,5);
  return speed*(actor.carrying || actor.dragging || actor.grappling ? .5 : 1);
}
export function armorClass(actor,battle) {
  const mods = modsOf(actor);
  return Math.max(equipmentArmorClass(actor) ?? actor.ac,mods.acBase)+(actor.bladesong ? Math.max(1,actor.ability.int ?? 0) : 0)+(awakenedAstral(actor) ? 2 : 0)+mods.acBonus+gearBonus(actor,"ac")+wildSurgeArmor(actor,battle)+
    (actor.items?.length ? bracersAC(actor,equipmentDefenses(actor)) : 0);
}

export function equipmentChangedThisRound(battle,actor) {
  return Boolean(battle.round && actor && battle.equipmentChangeRounds?.[actor.id]===battle.round);
}

export function changeActorEquipment(battle,actor,request) {
  if (!actorIsUp(actor) || incapacitated(actor) || handsOccupied(actor)) error("Choose a conscious character with free hands.");
  if (battle.movement || battle.classReaction) error("Resolve the pending reaction first.");
  if (equipmentChangedThisRound(battle,actor)) error("You’ve already changed equipment this round.");
  const change=planEquipmentChange(actor,request);
  const previousArmor=change.slot==='armor' && equipmentDefenses(actor).armor;
  if (change.grip ? change.grip===(actor.loadout?.grip ?? 'one') :
    request.item ? request.item===change.previous : !change.previous && !change.oldRule && !previousArmor) {
    error("That equipment is already set.");
  }
  if (activeHandLight(actor,battle) && occupiedEquipmentHands({...actor,items:change.items,loadout:change.loadout})===2) {
    error("Set down the light to use that equipment.");
  }
  if (battle.round) {
    assertTurn(battle,actor);
    const turn=turnView(battle,actor);
    const worn=change.slot==='armor' || [change.info?.kind,change.oldRule?.kind].some(kind=>kind && kind!=='weapon');
    if (worn) {
      if (turn.action) error("Changing worn gear requires an available action.");
      turn.action='equipment';
    }
  }
  applyEquipmentChange(actor,change);
  if (battle.round) (battle.equipmentChangeRounds ??= {})[actor.id]=battle.round;
  if (!battle.round && change.slot==='armor') {
    const don={light:60,medium:300,heavy:600}, doff={light:60,medium:60,heavy:300};
    const seconds=(don[change.info?.category] ?? 0)+(doff[change.oldRule?.category] ?? 0);
    if (seconds) advanceTime(battle,seconds);
  }
  const {armorRule,shield:equippedShield}=equipmentDefenses(actor);
  if (actor.bladesong && (equippedShield || ['medium','heavy'].includes(armorRule?.category))) delete actor.bladesong;
  if (change.grip) log(battle,actor.name+' holds '+change.item.name+' in '+(change.grip==='two' ? 'both hands.' : 'one hand.'));
  else if (change.item) log(battle,actor.name+' equips '+change.item.name+'.');
  else log(battle,actor.name+' clears the '+equipmentSlotNames[change.slot].toLowerCase()+' slot.');
  return change;
}
function movementTurn(battle, actor) {
  if (!canTakeTurn(battle, actor)) return null;
  if (currentActor(battle)?.id === actor.id) return battle;
  return battle.sharedTurns?.[actor.id] ?? null;
}
export const movementBudget = (battle, actor) => speedOf(actor) + (movementTurn(battle, actor)?.dash ?? 0);
export function moveLeft(battle,actor) {
  if (battle.sharedEnded?.[actor.id]) return 0;
  const budget=movementTurn(battle,actor);
  return Math.max(0,speedOf(actor)+(budget?.dash ?? 0)-(budget?.spent ?? battle.earlyMovement?.[actor.id] ?? 0));
}

export function placeToken(battle, actor, x, y, board) {
  if (actor.dead) error("This token is defeated.");
  const was = occupies(actor) ? groundUnder(battle, actor) : 0;
  // Set down on a bridge from its own height or higher, you are on it; from below, under it.
  const onDeck = deckAt(battle, x, y) != null && was >= deckAt(battle, x, y) - WALK_STEP_FT;
  if(!canStand(battle,{...actor,onDeck},x,y,board)) error("The token's full space must fit inside the grid without walls or other creatures.");
  actor.x = x;
  actor.y = y;
  if (onDeck) actor.onDeck = true;
  else delete actor.onDeck;
  syncAbsoluteAltitude(battle, actor);
  clampAltitude(battle, board, actor);
  expireShelters(battle);
}

// `over` asks about a square only passed above, as in a leap: a chasm stops whoever would stand on it, not them.
// So do a tree trunk or a house ('solid') and, for the few things that cannot swim, deep water ('deep').
const BOTTOMLESS=new Set(['chasm','solid','deep']);
// Anything alive or once alive can swim; a made thing sinks and an ooze washes apart.
const SINKS=new Set(['construct','ooze']);
export const canSwim=actor=>actor.swimSpeed>0 || !SINKS.has(String(actor.creatureType ?? '').toLowerCase());
function footprintClear(battle,actor,x,y,board,over=false,held=null) {
  const cells=actorCells({...actor,x,y});
  const has=(cx,cy)=>Boolean(held?.has(keyAt(cx,cy)));
  return !shelterBlocksEntry(battle,board,actor,x,y) && cells.every(c=>c.x>=0 && c.y>=0 && c.x<board.cols && c.y<board.rows &&
    // A square already stood on is not refused again: see stuckCells.
    (has(c.x,c.y) || mapFloor(board,c.x,c.y,battle) && battle.terrain[keyAt(c.x,c.y)]!=='wall' &&
    (over || !BOTTOMLESS.has(battle.terrain[keyAt(c.x,c.y)]) || canFly(actor) || battle.terrain[keyAt(c.x,c.y)]==='deep' && canSwim(actor))) &&
    !battle.spellZones?.some(zone=>(zone.blocksMovement&&zone.cells?.includes(keyAt(c.x,c.y)) ||
      zone.rule?.barsLiving&&barredByShell(zone,actor,keyAt(c.x,c.y),actorCells(actor).map(at=>keyAt(at.x,at.y))))&&zoneReaches(battle,board,zone,{...actor,x:c.x,y:c.y})) &&
    (c.x===x || has(c.x,c.y) && has(c.x-1,c.y) || !crossesMapWall(board,{x:c.x-1,y:c.y},c,battle)) &&
    (c.y===y || has(c.x,c.y) && has(c.x,c.y-1) || !crossesMapWall(board,{x:c.x,y:c.y-1},c,battle)));
}
/**
 * The squares of a creature that is somewhere it could not have walked: grown into a wall, set down
 * over a pillar. It is not held there for that. Those squares stop counting against it until it is out.
 * Null for anyone standing properly.
 */
export function stuckCells(battle,actor,board) {
  if(!occupies(actor) || footprintClear(battle,actor,actor.x,actor.y,board))return null;
  return new Set(actorCells(actor).map(cell=>keyAt(cell.x,cell.y)));
}
/** Tokens on another hub floor (different sceneKey) do not block this board. */
function onBoardFloor(actor,board){
  if(!board?.key)return true;
  return (actor.sceneKey ?? board.key)===board.key;
}

/**
 * Whether somebody already fills the space this creature would take on that square, at the level it
 * would be on there. Well above or below, on a bridge or under it, is not the same space.
 */
function spaceTaken(battle,actor,x,y,board) {
  return battle.actors.some(other=>other.id!==actor.id && !isRidingPair(actor,other) && onBoardFloor(other,board) && occupies(other) && sharesSpace(battle,{...actor,x,y},other));
}

export function canStand(battle,actor,x,y,board,held=null) {
  return footprintClear(battle,actor,x,y,board,false,held) && !spaceTaken(battle,actor,x,y,board);
}

/**
 * Where a creature taking a bigger size can stand and still cover its own square: the room may lie to
 * any side of it, not only the one a token grows toward. Shifting to fit never climbs or drops more than
 * a step. Null when no side has room.
 */
export function roomToGrow(battle,actor,creatureSize,board) {
  const grown={...actor,creatureSize},reach=Math.max(0,tokenSize(grown)-tokenSize(actor)),level=standingHeight(battle,actor),spots=[];
  for(let dy=0;dy<=reach;dy++) for(let dx=0;dx<=reach;dx++) {
    const x=actor.x-dx,y=actor.y-dy;
    if(!canStand(battle,grown,x,y,board))continue;
    const climb=Math.abs(standingHeight(battle,{...grown,x,y})-level);
    if((dx || dy) && climb>WALK_STEP_FT)continue;
    spots.push({x,y,climb,shift:dx+dy});
  }
  return spots.sort((a,b)=>a.climb-b.climb || a.shift-b.shift)[0] ?? null;
}

/** Movement a leap costs in combat, however far it carries (on top of a bonus action). */
export const JUMP_MOVE_COST = 10;

/** Leap distance in feet: 15, +5 per Strength modifier up to 30, before feats, Ki and the Jump spell. */
export function jumpReachFt(actor) {
  // `ability` holds modifiers; `strength`, where a sheet or stat block has it, is the score.
  const strength = actor?.ability?.str ?? (Number.isFinite(actor?.strength) ? modifier(actor.strength) : 0);
  const base = Math.min(30, 15 + 5 * Math.max(0, strength));
  const multiplier = (hasFeat(actor,'Athlete') ? 1.5 : 1) * (actor.stepOfTheWind ? 2 : 1) * (modsOf(actor).jumpMultiplier || 1);
  return Math.floor(base * multiplier / 5) * 5;
}

/**
 * On a dungeon floor a leap clears gaps but does not scale walls: up one step, more with the Jump spell
 * or Step of the Wind. Anything higher is what the stairs, ladders and rock are for.
 */
const jumpRiseFt=actor=>WALK_STEP_FT*((actor.stepOfTheWind ? 2 : 1)*(modsOf(actor).jumpMultiplier || 1));
/** Feet fallen by coming down off raised ground on a dungeon floor, when it is far enough to hurt. */
function dropFt(battle,actor,board,from) {
  if (!board?.pixel || canFly(actor) || from?.x == null) return 0;
  const height=(from.onDeck && deckAt(battle,from.x,from.y) || lowerGroundAt(battle,from.x,from.y))-groundUnder(battle,actor);
  return height>=10 ? height : 0;
}

/** Why this creature cannot leap right now, or '' when it can. */
export function jumpReason(battle, actor) {
  if (!actorIsUp(actor) || !occupies(actor) || incapacitated(actor)) return "This character cannot jump.";
  if (actor.prone) return "Stand up before jumping.";
  if (handsOccupied(actor) || grappling(battle,actor).length) return "Let go of what you're holding before jumping.";
  const exploring = exploringMovement(battle,actor);
  if (exploring) return battle.round && !speedOf(actor) ? "This character cannot move." : "";
  if (!canMoveThisTurn(battle,actor)) return "This character cannot jump at the current initiative.";
  if (turnView(battle,actor).bonusUsed && !actor.stepOfTheWind) return "Your bonus action has already been used.";
  if (moveLeft(battle,actor) < JUMP_MOVE_COST) return "Jumping needs " + JUMP_MOVE_COST + " ft of movement.";
  return "";
}

/**
 * A leap is one straight arc, not a walked route: creatures, rough ground and whatever lies
 * on the floor pass underneath. Walls and solid squares still stop it, and it must land free.
 */
function leapPath(battle, actor, x, y, board) {
  const steps = Math.round(Math.max(Math.abs(x-actor.x), Math.abs(y-actor.y)));
  const reach = jumpReachFt(actor);
  if (!steps || steps*5 > reach || !footprintClear(battle,actor,x,y,board)) return null;
  let from = {x:actor.x, y:actor.y};
  for (let i=1; i<=steps; i++) {
    const to = {x:Math.round(actor.x+(x-actor.x)*i/steps), y:Math.round(actor.y+(y-actor.y)*i/steps)};
    const dx = to.x-from.x, dy = to.y-from.y;
    if (!footprintClear(battle,actor,to.x,to.y,board,true)) return null;
    if (actorCells({...actor,...from}).some(c=>crossesMapWall(board,c,{x:c.x+dx,y:c.y+dy},battle,{jump:true}))) return null;
    if (dx && dy && (!footprintClear(battle,actor,to.x,from.y,board,true) || !footprintClear(battle,actor,from.x,to.y,board,true))) return null;
    from = to;
  }
  const landing = {...actor, x, y};
  if ((actor.conditions ?? []).some(effect=>effect.menacing && battle.actors.some(source=>
    source.id===effect.source && distanceFt(landing,source)<distanceFt(actor,source)))) return null;
  const tethered = actor.stormHarpoon || battle.actors.some(entry=>entry.stormHarpoon?.target===actor.id);
  const drag = tethered ? stormMoveCost(battle,actor,{...actor},landing,board) : 1;
  if (!Number.isFinite(drag)) return null;
  const fromAbs = absoluteAltitude(battle,actor);
  let surface = walkSurfaceAt(battle,x,y,fromAbs,{onDeck:actorOnDeck(actor),jump:true});
  const deck = deckAt(battle,x,y);
  // A bridge too high to leap onto is leapt under.
  if (board.pixel && !canFly(actor) && deck != null && surface === deck && deck-fromAbs > jumpRiseFt(actor)) surface = lowerGroundAt(battle,x,y);
  // Higher than you can leap, unless the map author says where this ledge crossing lands.
  if (surface == null || surface-fromAbs > reach && jumpLandAltitude(board,actor,[{x,y}],battle) == null) return null;
  if (board.pixel && !canFly(actor) && surface-fromAbs > jumpRiseFt(actor)) return null;
  const onDeck = deck != null && Math.abs(surface-deck) <= WALK_STEP_FT;
  if (spaceTaken(battle,{...actor,onDeck},x,y,board)) return null;
  return {
    distance: steps*5,
    cost: exploringMovement(battle,actor) ? 0 : JUMP_MOVE_COST*drag,
    step: {x, y, absolute: canFly(actor) && fromAbs>surface ? fromAbs : surface, onDeck},
  };
}

/** Every square this creature could leap to right now, for the range overlay. */
export function jumpLandingCells(battle, actor, board) {
  const span = Math.floor(jumpReachFt(actor)/5), cells = [];
  if (jumpReason(battle,actor)) return cells;
  for (let y=actor.y-span; y<=actor.y+span; y++) for (let x=actor.x-span; x<=actor.x+span; x++) {
    if (previewMovement(battle,actor,x,y,board,{jump:true})) cells.push({x,y});
  }
  return cells;
}

/** Boards with more squares than this are too wide to search in every direction at once. */
/**
 * A queue for walking toward a known square: least total distance first, then fewest diagonals, then
 * whoever has already come farthest. The estimate never overshoots, so the route found is still a shortest one.
 */
// Out of a fight the way taken is the easiest one, not the shortest: each square asks this much of whoever
// crosses it, where open ground asks 5. Feet walked, and movement in a fight, are counted as ever.
const GOING={road:4,open:5,soft:7.5,rough:10,slick:15,water:30,harm:100};
function goingFor(battle,actor,board) {
  const flying=canFly(actor),swimmer=actor.swimSpeed>0,painted=paintedGround(board?.key);
  const lying=new Map(surfacesAt(battle,board?.key).filter(surface=>surface.kind==='fire'||surface.kind==='bearings')
    .flatMap(surface=>surface.cells.map(key=>[key,surface.kind==='fire'?GOING.harm:GOING.slick])));
  // Spell areas that hurt whoever stands in them. An aura goes about with its caster, so it is left out.
  const hurting=(battle.spellZones??[]).filter(zone=>!zone.follow&&zone.cells?.length&&zone.rule?.effects?.some(block=>block.damage?.length));
  const ground=(cell,onDeck)=>{
    const key=keyAt(cell.x,cell.y);
    if(hurting.some(zone=>zone.cells.includes(key)&&zoneReaches(battle,board,zone,{...actor,x:cell.x,y:cell.y,onDeck}))) return GOING.harm;
    // Over it all, or up on the bridge: what lies underneath is nothing to them.
    if(flying) return GOING.open;
    if(onDeck) return GOING.road;
    const terrain=battle.terrain[key];
    if(!swimmer && (terrain==='water'||terrain==='deep')) return Math.max(GOING.water,lying.get(key)??0);
    return lying.get(key) ?? (painted?.road.has(key) ? GOING.road : painted?.soft.has(key) ? GOING.soft : GOING.open);
  };
  return {
    // The least any square can ask, so a search aimed at one square never overlooks an easier way to it.
    least:GOING.open,
    step:(cells,onDeck,difficult)=>Math.max(difficult ? GOING.rough : 0,...cells.map(cell=>ground(cell,onDeck))),
  };
}

function aimedQueue(x,y,least=0) {
  const items=[];
  // With no square to aim at, this is simply the easiest square first.
  const before=(a,b)=>a.total-b.total || a.slant-b.slant || b.cell.effort-a.cell.effort || a.cell.bends-b.cell.bends;
  return {
    get length() {return items.length;},
    push(cell) {
      const dx=x==null ? 0 : Math.abs(x-cell.x), dy=x==null ? 0 : Math.abs(y-cell.y);
      const item={cell,total:cell.effort+least*Math.max(dx,dy),slant:cell.diagonals+Math.min(dx,dy)};
      let at=items.push(item)-1;
      for(;at;) {
        const up=(at-1)>>1;
        if(before(items[up],item)<=0) break;
        items[at]=items[up];
        at=up;
      }
      items[at]=item;
    },
    pop() {
      const top=items[0], last=items.pop();
      if(items.length) {
        let at=0;
        for(;;) {
          let next=at*2+1;
          if(next>=items.length) break;
          if(next+1<items.length && before(items[next+1],items[next])<0) next++;
          if(before(last,items[next])<=0) break;
          items[at]=items[next];
          at=next;
        }
        items[at]=last;
      }
      return top.cell;
    },
  };
}

function findPath(battle, actor, x, y, board, exploration = false, {goal, score, budget = exploration ? Infinity : moveLeft(battle,actor), narrow = false, over: level} = {}) {
  const origin = keyAt(actor.x, actor.y);
  const destination = keyAt(x, y);
  // Who is on each square, and how high. Two creatures are only in each other's way when neither is
  // clear over the other's head: on a bridge and under it, or under someone flying, is walked past.
  const occupied = new Map();
  const mine=tallFt(actor);
  const width=tokenSize(actor),rank=sizeRank(actor),flying=canFly(actor);
  const others=battle.actors.filter(entry=>entry.id!==actor.id && !isRidingPair(actor,entry) && onBoardFloor(entry,board) && occupies(entry));
  const passage=narrow ? narrowPassageStep(battle,board,actor,others) : null;
  const fractional=[];
  for(const entry of others) {
    const blocks=entry.side!==actor.side && Math.abs(sizeRank(entry)-rank)<2;
    if (![actor.x,actor.y,entry.x,entry.y].every(Number.isInteger)) fractional.push({entry,blocks});
    const there={foot:standingHeight(battle,entry),tall:tallFt(entry),blocks};
    for(const cell of actorCells(entry)) {
      const key=keyAt(cell.x,cell.y);
      if(!occupied.has(key)) occupied.set(key,[]);
      occupied.get(key).push(there);
    }
  }
  // Whether somebody (only those who stop movement, when asked) is in the way at this height.
  function covers(col,row,height,stoppers=false) {
    if(fractional.length && fractional.some(({entry,blocks})=>(!stoppers || blocks) && overlaps({...actor,x:col,y:row},entry))) return true;
    if (!occupied.size) return false;
    const meets=there=>(!stoppers || there.blocks) && Math.abs(there.foot-height) < (there.foot<=height ? there.tall : mine);
    for(let dy=0;dy<width;dy++) for(let dx=0;dx<width;dx++) {
      if(occupied.get(keyAt(col+dx,row+dy))?.some(meets)) return true;
    }
    return false;
  }
  const footprints=new Map(),held=stuckCells(battle,actor,board);
  function clearAt(col,row) {
    const key=keyAt(col,row);
    if(!footprints.has(key)) footprints.set(key,footprintClear(battle,actor,col,row,board,false,held));
    return footprints.get(key);
  }
  const tethered=actor.stormHarpoon || battle.actors.some(entry=>entry.stormHarpoon?.target===actor.id);
  const menacing = (actor.conditions ?? []).filter(effect=>effect.menacing).map(effect=>others.find(source=>source.id===effect.source)).filter(Boolean);
  const surgeTerrain=wildSurgeTerrainSources(battle,actor);
  if(x!=null && y!=null) {
    // Refused at once when there is no level of that square to stop on; a flyer's height is only known on arrival.
    const deck=deckAt(battle,x,y), levels=[lowerGroundAt(battle,x,y),...(deck!=null ? [deck] : [])];
    if(!footprintClear(battle,actor,x,y,board,false,held) || !flying && levels.every(height=>covers(x,y,height))) error('That space is blocked or occupied.');
  }
  // In a fight, spend the fewest feet first; out of one, take the easiest going. Then favor cardinal steps and fewer bends.
  const compare=(a,b)=>a.effort-b.effort||a.cost-b.cost||a.diagonals-b.diagonals||a.bends-b.bends;
  const going=exploration ? goingFor(battle,actor,board) : null;
  // A cached height can outlive the floor it was earned on (a dais, the last level); on foot, the ground under us is the truth.
  const startAbs=Number(actor.altitudeFt)>0 ? absoluteAltitude(battle,actor) : groundUnder(battle,actor);
  const start={x:actor.x,y:actor.y,cost:0,effort:0,diagonals:0,bends:0,dx:0,dy:0,previous:null,absolute:startAbs,absoluteAltitudeFt:startAbs,onDeck:actorOnDeck(actor)};
  // A bridge square is searched once for the bridge and once for the ground under it.
  const levelKey=(col,row,onDeck)=>keyAt(col,row)+(onDeck?':over':'');
  const known = new Map([[levelKey(start.x,start.y,start.onDeck),start]]);
  // Picking a bridge square means the level asked for, else the one you are already on, or the other when
  // that cannot be reached.
  const destDeck = x!=null && y!=null ? deckAt(battle,x,y) : null;
  const wantOver = destDeck!=null && (level ?? startAbs>=destDeck-WALK_STEP_FT);
  let otherLevel = null;
  // Ladders cross ground the estimate cannot see, so a floor with them is still searched outward.
  const aimed = exploration && x!=null && y!=null && !goal && !score && !board.wallData?.climbs?.length;
  const pending = exploration ? aimedQueue(aimed ? x : null,y,going.least) : [start];
  if (exploration) pending.push(start);
  let best = start;
  let bestScore = score ? score({...actor,...best}) : -Infinity;
  const flyingAbs=(cell)=>Number.isFinite(cell.absolute)?cell.absolute:startAbs;
  const trace = (cell) => {
    const path = [];
    for (let step = cell; step.previous; step = step.previous) {
      path.push({x:step.x,y:step.y,cost:step.cost,onDeck:Boolean(step.onDeck),absolute:step.absolute,absoluteAltitudeFt:step.absolute,...(step.difficult ? {difficult:true} : {}),...(step.via ? {via:step.via} : {}),...(step.climb ? {climb:step.climb} : {})});
    }
    return {cost:cell.cost,path:path.reverse()};
  };
  while (pending.length) {
    if (!exploration) pending.sort((a,b) => compare(b,a));
    const cell = pending.pop();
    const here = keyAt(cell.x, cell.y);
    if (cell !== known.get(levelKey(cell.x,cell.y,cell.onDeck))) continue;
    if (here === destination && !covers(cell.x,cell.y,cell.absolute)) {
      if (destDeck==null || Boolean(cell.onDeck)===wantOver) return trace(cell);
      otherLevel ??= cell;
    }
    if (goal && !covers(cell.x,cell.y,cell.absolute) && goal({...actor,...cell})) return trace(cell);
    if (score && cell!==start && !covers(cell.x,cell.y,cell.absolute)) {
      const value=score({...actor,...cell});
      if (value>bestScore) {
        best=cell;
        bestScore=value;
      }
    }
    for (const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
        const col = cell.x + dx;
        const row = cell.y + dy;
        if (menacing.some(source=>distanceFt({...actor,x:col,y:row},source)<distanceFt({...actor,x:cell.x,y:cell.y},source))) continue;
        if (!clearAt(col,row)) continue;
        const target={x:col,y:row};
        const crosses=width===1 ? crossesMapWall(board,cell,target,battle)
          : actorCells({...actor,...cell}).some(c=>!(held?.has(keyAt(c.x,c.y)) && held.has(keyAt(c.x+dx,c.y+dy))) &&
              crossesMapWall(board,c,{x:c.x+dx,y:c.y+dy},battle));
        const diagonal=dx && dy;
        const blocked=crosses || diagonal && (!clearAt(cell.x+dx,cell.y) || !clearAt(cell.x,cell.y+dy));
        const via=passage && blocked && diagonal && !covers(col,row,cell.absolute) ? passage(cell,target) : null;
        if (blocked && !via) continue;
        // Elevation: stay on current surface (lower vs pass-under deck). Flyers transfer freely.
        const fromAbs = Number.isFinite(cell.absolute)
          ? cell.absolute
          : (absoluteAltitude(battle, {...actor, x: cell.x, y: cell.y}));
        const onDeck = Boolean(cell.onDeck) || (actorOnDeck(actor) && !cell.previous);
        // A flyer is never stopped by a drop: walkSurfaceAt has no footing to offer it there, but it needs none.
        const toSurface = walkSurfaceAt(battle, col, row, fromAbs, { onDeck }) ?? (flying ? lowerGroundAt(battle, col, row) : null);
        if (toSurface == null) continue;
        if (!flying && !canStepUp(actor, fromAbs, toSurface)) continue;
        const nextDeck = deckAt(battle, col, row);
        const nextLower = lowerGroundAt(battle, col, row);
        // Only a creature that is actually up in the air holds its height; one on the ground follows the ground.
        const nextAbsolute = flying && Number(actor.altitudeFt) > 0 && flyingAbs(cell) > toSurface
          ? flyingAbs(cell)
          : toSurface;
        const nextOnDeck = nextDeck != null && Math.abs(nextAbsolute - nextDeck) <= WALK_STEP_FT
          && (onDeck || nextAbsolute > nextLower + WALK_STEP_FT || Math.abs(fromAbs - nextDeck) <= WALK_STEP_FT);
        const next = levelKey(col,row,nextOnDeck);
        if (covers(col,row,nextAbsolute,true)) continue;
        const difficult = actorCells({...actor,x:col,y:row}).some(c=>{
          const terrain=battle.terrain[keyAt(c.x,c.y)];
          // Wading and swimming are slow going unless the creature is at home in water.
          return terrain==='difficult'||(terrain==='water'||terrain==='deep'&&!flying)&&!(actor.swimSpeed>0)||doughy(battle,actor,c)||surgeTerrain.some(source=>distanceFt(source,c)<=15)||slickAt(battle,keyAt(c.x,c.y),board?.key)||battle.spellZones?.some(zone=>zone.difficult&&(zone.difficultFor!=='enemies'||actor.side!==zone.side)&&zone.cells.includes(keyAt(c.x,c.y))&&
            zoneReaches(battle,board,zone,{...actor,x:c.x,y:c.y,onDeck:nextOnDeck,altitudeFt:0}));
        }) || covers(col,row,nextAbsolute) || !flying && toSurface>fromAbs && steepAt(battle,col,row);
        const tether=tethered ? stormMoveCost(battle,actor,{...actor,x:cell.x,y:cell.y},{...actor,x:col,y:row},board) : 1;
        if (!Number.isFinite(tether)) continue;
        const cost = cell.cost + (exploration ? 5 : (difficult ? 10 : 5) + (actor.prone ? 5 : 0))*tether;
        const effort = going ? cell.effort + going.step(actorCells({...actor,x:col,y:row}),nextOnDeck,difficult) : cost;
        const step={x:col,y:row,cost,effort,diagonals:cell.diagonals+(dx&&dy?1:0),bends:cell.bends+(cell.previous&&(cell.dx!==dx||cell.dy!==dy)?1:0),dx,dy,previous:cell,absolute:nextAbsolute,absoluteAltitudeFt:nextAbsolute,onDeck:nextOnDeck,difficult,via};
        if (cost > budget || known.has(next)&&compare(step,known.get(next))>=0) continue;
        known.set(next,step);
        pending.push(step);
    }
    // Ladders, ropes and, for a climber, bare rock: from one end straight to the other.
    if (!flying) for (const {link,to} of climbsAt(battle,cell.x,cell.y)) {
      const next = levelKey(to.x,to.y,false);
      const surface = lowerGroundAt(battle,to.x,to.y);
      if (handsFull(actor,link) || !climbsFreely(actor,link) || !clearAt(to.x,to.y) || covers(to.x,to.y,surface,true)) continue;
      const cost = cell.cost + (exploration ? 5 : climbCost(battle,actor,link) + (actor.prone ? 5 : 0));
      const step={x:to.x,y:to.y,cost,effort:going ? cell.effort+GOING.open : cost,diagonals:cell.diagonals,bends:cell.bends,dx:to.x-cell.x,dy:to.y-cell.y,previous:cell,
        absolute:surface,absoluteAltitudeFt:surface,onDeck:false,climb:link.id};
      if (cost > budget || known.has(next)&&compare(step,known.get(next))>=0) continue;
      known.set(next,step);
      pending.push(step);
    }
  }
  return score ? trace(best) : otherLevel ? trace(otherLevel) : null;
}

function destinationPath(battle,actor,x,y,board,exploring,options={}) {
  const regular=findPath(battle,actor,x,y,board,exploring,options);
  const minCost=Math.max(Math.abs(x-actor.x),Math.abs(y-actor.y))*5;
  if (regular?.cost<=minCost || !passageOnRoute(board,actor,{x,y})) return regular;
  const budget=Math.min(options.budget ?? (exploring ? Infinity : moveLeft(battle,actor)),regular ? regular.cost-5 : Infinity);
  if (budget<minCost) return regular;
  return findPath(battle,actor,x,y,board,exploring,{...options,budget,narrow:true}) ?? regular;
}

export function approachPath(battle, actor, board, goal, {budget = Math.max(90,moveLeft(battle,actor)+speedOf(actor))} = {}) {
  return findPath(battle,actor,null,null,board,false,{goal,budget});
}

/** Best reachable tile under a utility score (higher is better). Used by role-aware enemy AI. */
export function scoredApproach(battle, actor, board, score, {budget = Math.max(90,moveLeft(battle,actor)+speedOf(actor))} = {}) {
  return findPath(battle,actor,null,null,board,false,{score,budget});
}

/** Preferred attack range (melee reach or normal ranged). */
export function preferredStrikeRange(weapon) {
  return weapon?.normalRange || weapon?.reach || 5;
}

/** Maximum attack range (melee reach or long ranged). */
export function strikeRange(weapon) {
  return weapon?.normalRange ? (weapon.longRange || weapon.normalRange) : (weapon?.reach || 5);
}

/**
 * If the target is beyond strike range, move into the nearest square in range.
 * Returns true when a move was started/completed. Opportunity attacks may leave
 * battle.movement set — callers should queue the strike until movement clears.
 */
export function approachForStrike(battle, attacker, target, weapon, map) {
  battle = turnView(battle, attacker);
  assertTurn(battle, attacker);
  if (!occupies(attacker) || !occupies(target)) error("Choose a target on the board.");
  if (attacker.id === target.id) error("Choose a different target.");
  const max = strikeRange(weapon);
  const inRange = (from, range) => distanceFt(from, target) <= range && lineClear(battle, from, target, map);
  if (inRange(attacker, max)) return false;
  if (!moveLeft(battle, attacker)) error("The target is out of range.");
  const preferred = preferredStrikeRange(weapon);
  let path = approachPath(battle, attacker, map, (cell) => inRange(cell, preferred));
  if ((!path || !path.cost) && preferred < max) {
    path = approachPath(battle, attacker, map, (cell) => inRange(cell, max));
  }
  if (!path?.cost) error("No path into attack range.");
  const budget = moveLeft(battle, attacker);
  if (path.cost > budget) error("Not enough movement to get into attack range.");
  const step = path.path.slice().reverse().find((cell) =>
    cell.cost <= budget &&
    !battle.actors.some((other) => other.id !== attacker.id && !isRidingPair(attacker,other) && occupies(other) && sharesSpace(battle, { ...attacker, ...cell }, other)));
  if (!step) error("Not enough movement to get into attack range.");
  moveToken(battle, attacker, step.x, step.y, map, {over: step.onDeck});
  return true;
}

/**
 * Move into interaction reach (doors, loot, features). `inReach(actorLike)` is true when
 * close enough to act. Returns false if already in reach, true after moving.
 * Combat may leave battle.movement set (OA) — queue the follow-up until it clears.
 * Exploration walks with exploreToken (full path budget).
 */
/** Where an exploring character would stop to satisfy a reach check, without moving them. */
// A square tried as a place to stand, with its level: up on a bridge or a ledge, or down under it.
const standingAt = (actor, cell) => ({ ...actor, x: cell.x, y: cell.y,
  ...(cell.onDeck !== undefined && { onDeck: cell.onDeck, absoluteAltitudeFt: cell.absoluteAltitudeFt }) });

export function approachSpot(battle, actor, map, inReach) {
  const goal = cell => inReach(standingAt(actor, cell));
  const free = cell => !battle.actors.some(other =>
    other.id !== actor.id && !isRidingPair(actor, other) && occupies(other) && sharesSpace(battle, { ...actor, ...cell }, other));
  const path = findPath(battle, actor, null, null, map, true, { goal, budget: Infinity });
  return path?.path.slice().reverse().find(cell => goal(cell) && free(cell)) ?? null;
}

export function approachForInteract(battle, actor, map, inReach) {
  if (!occupies(actor)) error("Choose a character on the board.");
  if (typeof inReach !== "function") error("Missing reach check.");
  settleAltitude(battle, actor);
  if (inReach(actor)) return false;

  const exploration = exploringMovement(battle,actor);
  if (exploration) {
    if (!actorIsUp(actor)) error("This character cannot move.");
    if (incapacitated(actor)) error("This character is incapacitated.");
  } else {
    battle = turnView(battle, actor);
    assertTurn(battle, actor);
    if (!moveLeft(battle, actor)) error("Not enough movement to get within reach.");
  }

  const goal = (cell) => inReach(standingAt(actor, cell));
  const path = exploration
    ? findPath(battle, actor, null, null, map, true, { goal, budget: Infinity })
    : approachPath(battle, actor, map, goal);
  if (!path?.cost) error("No path within reach.");

  const freeStand = (cell) => !battle.actors.some((other) =>
    other.id !== actor.id && !isRidingPair(actor,other) && occupies(other) && sharesSpace(battle, { ...actor, ...cell }, other));

  if (exploration) {
    const dest = path.path.slice().reverse().find((cell) => goal(cell) && freeStand(cell));
    if (!dest) error("No path within reach.");
    exploreToken(battle, actor, dest.x, dest.y, map, (moving) => inReach(moving), {over: dest.onDeck});
    if (!battle.round && !inReach(actor)) error("Could not get within reach.");
    return true;
  }

  const budget = moveLeft(battle, actor);
  if (path.cost > budget) error("Not enough movement to get within reach.");
  const step = path.path.slice().reverse().find((cell) =>
    cell.cost <= budget && goal(cell) && freeStand(cell));
  if (!step) error("Not enough movement to get within reach.");
  moveToken(battle, actor, step.x, step.y, map, {over: step.onDeck});
  return true;
}

export function previewMovement(battle, actor, x, y, board, {jump = false, over} = {}) {
  if (!actorIsUp(actor) || !occupies(actor) || incapacitated(actor) || battle.movement || battle.classReaction || x < 0 || y < 0 || x >= board.cols || y >= board.rows) return null;
  if (!canMoveThisTurn(battle,actor)) return null;
  const exploring=exploringMovement(battle,actor);
  if (exploring && battle.round && !speedOf(actor)) return null;
  if (jump) {
    const leap = !jumpReason(battle,actor) && leapPath(battle,actor,x,y,board);
    if (!leap || !exploring && leap.cost > moveLeft(battle,actor)) return null;
    // `cost` reads as the distance covered; `moveCost` is what it takes out of this turn.
    return {cost:leap.distance, moveCost:leap.cost, path:[{...leap.step, cost:leap.distance}]};
  }
  const budget = exploring ? Infinity : moveLeft(battle, actor);
  try {return destinationPath(battle, actor, x, y, board, exploring, {budget, over});} catch {return null;}
}

export function exploreToken(battle, actor, x, y, board, stopAt, {over} = {}) {
  bindAdventureBoard(battle,board);
  if (battle.movement || battle.classReaction) error("Resolve the pending reaction before moving.");
  if (!exploringMovement(battle,actor) || !actorIsUp(actor) || !occupies(actor) || incapacitated(actor)) error("Choose a party member who can explore.");
  if (joinNearbyCombat(battle,board,actor)) return;
  const result = previewMovement(battle, actor, x, y, board, {over});
  if (!result) error("That square is blocked or occupied.");
  const from={x:actor.x,y:actor.y},travelled=[];
  const random=scopedRollRandom();
  let distance = 0, interrupted = false, hideEnded = false;
  for (const step of result.path) {
    const hidden=condition(actor,'Hidden');
    if (!battle.round) advanceTime(battle,30/Math.max(5,speedOf(actor)));
    const previousSquare={x:actor.x,y:actor.y};
    const prevAbsolute=absoluteAltitude(battle,actor);
    actor.x = step.x; actor.y = step.y;syncCarriedBody(battle,actor,previousSquare);pullStormCord(battle,actor,board);
    hideEnded=spendHideDistance(battle,board,actor,previousSquare,hidden) || hideEnded;
    resolveElevationAfterMove(battle, board, actor, {
      prevAbsolute,
      falling: !step.climb,
      preferDeck: Boolean(step.onDeck),
      fall: (b, a, height, opts) => fallingDamage(b, a, height, opts, random),
    });
    if (step.via?.length) travelled.push(...step.via);
    travelled.push({x:step.x,y:step.y});
    distance = step.cost;
    triggerSpellMovement(battle,actor,board,random);
    customZoneTriggers(battle,actor,'enter',previousSquare,random);refreshFollowZones(battle,actor,board);if(!actorIsUp(actor))break;
    // A route can cross friendly squares. The token must stop in a free square.
    if (battle.actors.some((other) => other.id !== actor.id && !isRidingPair(actor,other) && occupies(other) && sharesSpace(battle,{...actor,...step},other))) continue;
    interrupted = dispatchAdventureEvent('onEnterZone',battle,board,{actor,previous:previousSquare,random}) || interrupted;
    const tripped=fireAdventureTraps(battle,board,actor,previousSquare,random).length;
    const stop=!actorIsUp(actor) || triggerCampAmbush(battle,board,actor,random) || runAdventureHooks('step',battle,board,{actor,random}).length || tripped ||
      stopAt?.(actor,previousSquare);
    if (joinNearbyCombat(battle,board,actor,random) || stop || hideEnded || hidden && !condition(actor,'Hidden')) {
      interrupted=true;
      break;
    }
  }
  if (distance) {
    recordAction(battle,actor,{action:"Moved "+distance+" ft",kind:"move",explorationMovement:true,distance,from,path:travelled,...(interrupted ? {interrupted:true} : {})});
  }
}

function assertTurn(battle, actor) {
  if (battle.movement) error("Resolve the opportunity attack before continuing.");
  if (battle.classReaction) error("Resolve Deflect Missiles before continuing.");
  if (!canTakeTurn(battle,actor)) error("It is not this token’s turn.");
  if (!actorIsUp(actor)) error("This token cannot take actions at 0 hit points.");
  if (incapacitated(actor)) error("This character is incapacitated.");
}

export const charmedBy = (actor,target) => Boolean(target && actor.conditions?.some((effect) =>
  effect.name === "Charmed" && effect.source === target.id));

function reactionWeapons(actor) {
  return equippedAttacks(actor).filter((attack) => !attack.normalRange && Number.isFinite(attack.bonus) && Boolean(diceTerms(attack.damage)) && !stuckFast(actor,attack) && !returningWildSurgeWeapon(actor,attack));
}

export function threatensOpportunity(battle, mover, foe, from, to, map) {
  if (mover.untargetable || foe.untargetable || isSpectralSummon(mover) || isSpectralSummon(foe) || modsOf(mover).banished || modsOf(foe).banished) return false;
  if (battle.round && foe.side==="party" && exploringMovement(battle,foe)) return false;
  const foes = foe.side !== mover.side || isPvpCombat(battle) && !sameParty(foe, mover);
  if (!foes || foe.side === "neutral" || foe.escaped || foe.surrendered ||
      (foe.sceneKey ?? map?.key) !== (mover.sceneKey ?? map?.key) ||
      !actorIsUp(foe) || !occupies(foe) || incapacitated(foe) || charmedBy(foe, mover) ||
      // Whatever clings to a creature rides along when it walks.
      mover.conditions?.some(effect => effect.attached === foe.id) ||
      condition(mover, "Invisible") || !canReact(foe) || mover.disengaged && !hasFeat(foe,'Sentinel') || mover.flyby && mover.altitudeFt>0 || hasFlyby(mover) || modsOf(mover).noOpportunityAttacks) return false;
  const origin = {...mover, x:from.x, y:from.y, absoluteAltitudeFt:from.absolute ?? mover.absoluteAltitudeFt};
  const destination = {...mover, x:to.x, y:to.y};
  return reactionWeapons(foe).some(weapon => {
    const reach = weaponProperties(weapon).reach || 5;
    return distanceFt(origin, foe) <= reach && distanceFt(destination, foe) > reach && canSee(battle, foe, origin, map);
  });
}

function armedManeuver(actor,id,name) {
  return actorIsUp(actor) && canReact(actor) && actor.maneuverReactions?.[id] &&
    hasClassTrait(actor,name) && actor.resources?.["superiority-dice"]?.current > 0;
}

function spendReactionManeuver(actor) {
  actor.reactionUsed = true;
  actor.resources["superiority-dice"].current -= 1;
}

function reactionManeuverStrike(battle,actor,target,name,map,random,previous) {
  if (!occupies(actor) || !actorIsUp(target) || !occupies(target) || charmedBy(actor,target) ||
      handsOccupied(actor) || !lineClear(battle,actor,target,map)) return;
  const attack = reactionWeapons(actor).find(weapon=>{
    const reach = weapon.reach || 5;
    if (weapon.spellAttack || distanceFt(actor,target)>reach) return false;
    return !previous || !weaponProperties(weapon).unarmed && distanceFt(actor,previous)>reach;
  });
  if (!attack) return;
  spendReactionManeuver(actor);
  log(battle,actor.name+" uses "+name+" against "+target.name+".");
  resolveWeaponRoll(battle,actor,target,attack,{reaction:true,map,reactionManeuver:name},random);
}

export function considerRiposte(battle,reactor,attacker,map,random) {
  if (battle.round && armedManeuver(reactor,"riposte","Riposte")) {
    reactionManeuverStrike(battle,reactor,attacker,"Riposte",map,random);
  }
}

// Polearm Master: a creature stepping into the polearm's reach provokes, the same way Brace resolves.
function polearmEntries(battle,mover,previous,map,random) {
  if (!battle.round) return;
  for (const foe of battle.actors) {
    if (!actorIsUp(mover)) return;
    if (!hasFeat(foe,'Polearm Master') || !canReact(foe) || !actorIsUp(foe) || !occupies(foe) || incapacitated(foe)) continue;
    if (foe.side===mover.side || foe.side==='neutral' || mover.side==='neutral' || charmedBy(foe,mover)) continue;
    const weapon = reactionWeapons(foe).find(entry => isPolearm(entry) &&
      distanceFt({...mover,...previous},foe) > (entry.reach || 5) && distanceFt(mover,foe) <= (entry.reach || 5));
    if (!weapon || !canSee(battle,foe,mover,map)) continue;
    foe.reactionUsed = true;
    log(battle,foe.name+" strikes as "+mover.name+" comes into reach.");
    resolveWeaponRoll(battle,foe,mover,weapon,{reaction:true,opportunity:true,map},random);
  }
}

// Sentinel: a creature within 5 ft that attacks someone else gives the sentinel an opening.
function sentinelOpenings(battle,attacker,target,map,random) {
  if (!battle.round || hasFeat(target,'Sentinel')) return;
  for (const guard of battle.actors) {
    if (!actorIsUp(attacker)) return;
    if (guard===target || guard===attacker || guard.side===attacker.side || guard.side==='neutral' || !hasFeat(guard,'Sentinel') ||
        !canReact(guard) || !actorIsUp(guard) || !occupies(guard) || distanceFt(guard,attacker)>5 || charmedBy(guard,attacker)) continue;
    const weapon = reactionWeapons(guard)[0];
    if (!weapon) continue;
    guard.reactionUsed = true;
    log(battle,guard.name+" uses Sentinel against "+attacker.name+".");
    resolveWeaponRoll(battle,guard,attacker,weapon,{reaction:true,map},random);
  }
}

const reactionWeaponsForReady = actor => equippedAttacks(actor).filter(attack => Number.isFinite(attack.bonus) && Boolean(diceTerms(attack.damage)) && !returningWildSurgeWeapon(actor,attack));
export function resolveReactionStrike(battle,attacker,target,weapon,options,random) {
  return resolveWeaponRoll(battle,attacker,target,weapon,options,random);
}

function walkRemaining(battle, actor, board, random = scopedRollRandom()) {
  battle=turnView(battle,actor);
  const walk = battle.movement;
  const start=walk.index,from={x:actor.x,y:actor.y};
  const bracers = !walk.forced ? battle.actors.filter(reactor=>!exploringMovement(battle,reactor) && armedManeuver(reactor,"brace","Brace") &&
    (actor.side==="hostile" && reactor.side==="party" || isPvpCombat(battle) &&
      !sameParty(reactor,actor) && isCombatFoe(reactor,actor))) : [];
  const jumpOrigin = {x:actor.x,y:actor.y,creatureSize:creatureSize(actor),absoluteAltitudeFt:absoluteAltitude(battle,actor)};

  const recordMovement=()=>{
    if(walk.index<=start) return;
    if(walk.jump && walk.leap) {
      recordAction(battle,actor,{action:'Jumped '+walk.leap+' ft',kind:'jump',distance:walk.leap,from,path:movementPoints(walk.path.slice(start,walk.index)),...(walk.interrupted ? {interrupted:true} : {})});
      return;
    }
    const distance=(walk.path[walk.index-1]?.cost ?? 0)-(walk.path[start-1]?.cost ?? 0);
    recordAction(battle,actor,{action:'Moved '+distance+' ft',kind:'move',distance,from,path:movementPoints(walk.path.slice(start,walk.index)),...(walk.interrupted ? {interrupted:true} : {})});
  };
  while (walk.index < walk.path.length && actorIsUp(actor)) {
    const next = walk.path[walk.index];
    const foe = !walk.noOpportunity && battle.actors.find(other=>
      !walk.passed.includes(other.id) && threatensOpportunity(battle,actor,other,actor,next,board));
    if (foe) {
      walk.foe = foe.id;
      walk.interrupted = true;
      recordMovement();
      return;
    }
    const previousSquare={x:actor.x,y:actor.y};
    const prevAbsolute=absoluteAltitude(battle,actor);
    const previousPosition = walk.jump ? jumpOrigin :
      {...previousSquare,creatureSize:creatureSize(actor),absoluteAltitudeFt:prevAbsolute};
    if (!walk.forced && (!walk.jump || walk.index===0)) rememberWindingPath(battle,actor,previousSquare);
    actor.x = next.x;
    actor.y = next.y;
    resolveElevationAfterMove(battle, board, actor, {
      prevAbsolute,
      // Jump applies authored drop-edge fall after the path; don't double-dip elevation falls mid-leap.
      falling: !(walk.jump || next.climb),
      preferDeck: Boolean(next.onDeck),
      fall: (b, a, height, opts) => fallingDamage(b, a, height, {...opts,inMotion:true}, random),
    });
    if (condition(actor,'Hidden')) {
      spendHideDistance(battle,board,actor,previousSquare);
      detectCombatHide(battle,board,actor);
    }
    if (!walk.forced) triggerSpellMovement(battle,actor,board,random);
    customZoneTriggers(battle,actor,'enter',previousSquare,random);syncCarriedBody(battle,actor,previousSquare);pullStormCord(battle,actor,board);refreshFollowZones(battle,actor,board);
    walk.index += 1;
    walk.passed = [];
    checkSpellTethers(battle,board);
    dragGrappled(battle,actor,previousSquare,board);carryPair(battle,actor);followMonsterZones(battle,board);
    if (!walk.forced && !walk.noOpportunity) polearmEntries(battle,actor,previousSquare,board,random);
    if (!walk.forced) releaseReadied(battle,actor,reactionWeaponsForReady,board,random);
    if (!walk.jump || walk.index===walk.path.length) {
      for (const reactor of bracers) {
        if (!actorIsUp(actor)) break;
        if (armedManeuver(reactor,"brace","Brace") &&
            canSee(battle,reactor,actor,board)) {
          reactionManeuverStrike(battle,reactor,actor,"Brace",board,random,previousPosition);
        }
      }
    }
    if(!actorIsUp(actor))break;
    // Squares crossed mid-leap don't count; a jump is checked where it lands.
    if (!walk.jump) {
      walk.interrupted = dispatchAdventureEvent('onEnterZone',battle,board,{actor,previous:previousSquare,random}) || walk.interrupted;
      const tripped = fireAdventureTraps(battle, board, actor, previousSquare, random).length > 0;
      if (!actorIsUp(actor) || runAdventureHooks('step',battle,board,{actor,random}).length || tripped) { walk.interrupted = true; break; }
    }
  }
  const distance = walk.path[walk.index-1]?.cost ?? 0;
  if (distance) {
    if (!walk.forced && currentActor(battle)?.id === actor.id) battle.spent += distance;
    else if (!walk.forced) {
      const movement = battle.earlyMovement ??= {};
      movement[actor.id] = (movement[actor.id] ?? 0)+distance;
    }
    if (battle.round) log(battle, actor.name + (walk.jump && walk.leap ? " jumps " + walk.leap : " moves " + distance) + " ft.");
    recordMovement();
  }
  battle.movement = null;
  syncCombatStates(battle);
  // A jump finishes here, whether it ran straight through or resumed after an opportunity attack:
  // drop edges, the landing height, and anything that cares where a creature came down.
  if (walk.jump && walk.from && actorIsUp(actor)) {
    applyJumpFall(battle, actor, board, walk.from, walk.path);
    if (actorIsUp(actor)) {
      dispatchAdventureEvent("onEnterZone",battle,board,{actor,previous:walk.from,random});
      fireAdventureTraps(battle, board, actor, walk.from, random);
      if (actorIsUp(actor)) runAdventureHooks('step',battle,board,{actor,random});
    }
  }
}

export function moveToken(battle, actor, x, y, board, {over} = {}) {
  bindAdventureBoard(battle,board);
  battle=turnView(battle,actor);
  if (!battle.round) {
    const placed = placeToken(battle, actor, x, y, board);
    refreshFollowZones(battle, actor, board);
    return placed;
  }
  if (exploringMovement(battle,actor)) return exploreToken(battle,actor,x,y,board,undefined,{over});
  if (battle.movement) error("Resolve the opportunity attack before continuing.");
  if (battle.classReaction) error("Resolve Deflect Missiles before moving.");
  if (!movementGroup(battle).includes(actor)) error("This character cannot move at the current initiative.");
  if (!actorIsUp(actor) || !occupies(actor)) error("This character cannot move.");
  const result = destinationPath(battle, actor, x, y, board, false, {over});
  if (!result) error("That square is blocked or beyond the token’s remaining movement.");
  if (!result.cost) return;
  battle.movement = {actor:actor.id,path:result.path,index:0,passed:[]};
  walkRemaining(battle,actor,board);
}

/** The squares beside this creature that are a fall below it. */
export function ledgeDrops(battle, actor, board) {
  if (!board?.pixel || !occupies(actor) || canFly(actor) || tokenSize(actor) > 1) return [];
  const from = groundUnder(battle, actor);
  // Off the side of a bridge is down; further along it is just walking.
  const along = to => actorOnDeck(actor) && deckAt(battle, to.x, to.y) != null && Math.abs(deckAt(battle, to.x, to.y)-from) <= WALK_STEP_FT;
  return [[0,1],[1,0],[0,-1],[-1,0]].map(([dx,dy]) => ({x: actor.x+dx, y: actor.y+dy}))
    .filter(to => canStand(battle, actor, to.x, to.y, board) && !crossesMapWall(board, actor, to, battle) && !along(to))
    .map(to => ({...to, height: from-lowerGroundAt(battle, to.x, to.y)}))
    .filter(to => to.height >= 10);
}

/** Step off a ledge to the square below: five feet of movement, and the fall that comes with it. */
export function dropDown(battle, actor, x, y, board, random = scopedRollRandom()) {
  bindAdventureBoard(battle, board);
  battle = turnView(battle, actor);
  if (battle.movement) error("Resolve the opportunity attack before continuing.");
  if (battle.classReaction) error("Resolve Deflect Missiles before moving.");
  if (!actorIsUp(actor) || incapacitated(actor) || !canMoveThisTurn(battle, actor)) error("This character cannot move.");
  const to = ledgeDrops(battle, actor, board).find(cell => cell.x === x && cell.y === y);
  if (!to) error("There is no drop there to step off.");
  const exploring = exploringMovement(battle, actor), from = {x: actor.x, y: actor.y};
  const surface = lowerGroundAt(battle, x, y);
  const step = {x, y, cost: 5, drop: true, onDeck: false, absolute: surface, absoluteAltitudeFt: surface};
  log(battle, actor.name + " jumps down " + to.height + " ft.");
  if (!exploring) {
    if (moveLeft(battle, actor) < 5) error("Jumping down needs 5 ft of movement.");
    battle.movement = {actor: actor.id, path: [step], index: 0, passed: []};
    walkRemaining(battle, actor, board, random);
    return;
  }
  const prevAbsolute = absoluteAltitude(battle, actor);
  actor.x = x; actor.y = y; syncCarriedBody(battle, actor, from);
  spendHideDistance(battle, board, actor, from);
  resolveElevationAfterMove(battle, board, actor, {prevAbsolute, falling: true,
    fall: (b, a, height, opts) => fallingDamage(b, a, height, opts, random)});
  recordAction(battle, actor, {action: "Jumped down " + to.height + " ft", kind: "jump", explorationMovement: true, distance: 5, from, path: [{x, y}]});
  if (!actorIsUp(actor)) return;
  customZoneTriggers(battle, actor, "enter", from, random); refreshFollowZones(battle, actor, board);
  dispatchAdventureEvent("onEnterZone", battle, board, {actor, previous: from, random});
  fireAdventureTraps(battle, board, actor, from, random);
  if (actorIsUp(actor)) runAdventureHooks('step', battle, board, {actor, random});
}

function applyJumpLanding(battle, actor, landAbs) {
  if (!Number.isFinite(landAbs)) return;
  bindStandingSurface(battle, actor, landAbs, { preferDeck: true });
  actor.absoluteAltitudeFt = landAbs;
  const ground = groundUnder(battle, actor);
  actor.altitudeFt = Math.max(0, landAbs - ground);
  if (actor.altitudeFt === 0) delete actor.altitudeFt;
  syncAbsoluteAltitude(battle, actor);
  actor.absoluteAltitudeFt = landAbs;
}

function applyJumpFall(battle, actor, board, from, path) {
  const edge = canFly(actor) ? 0 : jumpFallHeight(board, from, path, battle), height = edge || dropFt(battle, actor, board, from);
  const land = jumpLandAltitude(board, from, path, battle);
  const announceLanding = height > 0 || !exploringMovement(battle,actor);
  let outcome = null;
  if (height > 0) {
    log(battle, actor.name + (edge ? " leaps past a drop edge and falls " : " jumps down and falls ") + height + " ft.");
    outcome = fallingDamage(battle, actor, height, { slowFall: true });
  }
  if (Number.isFinite(land) && !actor.dead) {
    applyJumpLanding(battle, actor, land);
    if (announceLanding) log(battle, actor.name + " lands at " + land + " ft.");
  } else if (!actor.dead && actorOnDeck(actor) && deckAt(battle, actor.x, actor.y) != null) {
    if (announceLanding) log(battle, actor.name + " lands on the deck at " + deckAt(battle, actor.x, actor.y) + " ft.");
  }
  return outcome;
}

/** Leap to a square — a bonus action and 10 ft of movement in combat. Drop edges apply their authored outcomes. */
export function jumpToken(battle, actor, x, y, board) {
  bindAdventureBoard(battle,board);
  battle = turnView(battle, actor);
  if (battle.movement) error("Resolve the opportunity attack before continuing.");
  if (battle.classReaction) error("Resolve Deflect Missiles before jumping.");
  if (!canMoveThisTurn(battle,actor)) error("This character cannot jump at the current initiative.");
  const reason = jumpReason(battle,actor);
  if (reason) error(reason);
  const exploring=exploringMovement(battle,actor);
  if (exploring && joinNearbyCombat(battle,board,actor)) return;
  if (x === actor.x && y === actor.y) return;
  const leap = leapPath(battle,actor,x,y,board);
  if (!leap) error("That square is out of jump range, behind a wall, occupied, or across an edge that forbids jumping.");
  const from = { x: actor.x, y: actor.y, ...(actorOnDeck(actor) ? {onDeck:true} : {}) };
  if (!exploring) {
    if (leap.cost > moveLeft(battle,actor)) error("Jumping needs " + leap.cost + " ft of movement.");
    // Step of the Wind already paid the bonus action.
    if (!actor.stepOfTheWind) battle.bonusUsed = true;
    battle.movement = { actor: actor.id, path: [{...leap.step, cost: leap.cost}], index: 0, passed: [], jump: true, leap: leap.distance, from };
    walkRemaining(battle, actor, board); // lands the jump itself, now or after a reaction
  } else {
    const prevAbsolute = absoluteAltitude(battle, actor);
    actor.x = x; actor.y = y; syncCarriedBody(battle, actor, from);
    spendHideDistance(battle,board,actor,from);
    resolveElevationAfterMove(battle, board, actor, {
      prevAbsolute,
      falling: false,
      preferDeck: leap.step.onDeck,
      fall: (b, a, height, opts) => fallingDamage(b, a, height, opts),
    });
    customZoneTriggers(battle, actor, "enter", from); refreshFollowZones(battle, actor, board);
    recordAction(battle, actor, { action: "Jumped " + leap.distance + " ft", kind: "jump", explorationMovement:true, distance: leap.distance, from, path: [{x, y}] });
  }
  if (exploring && actorIsUp(actor)) {
    applyJumpFall(battle, actor, board, from, [leap.step]);
    if (actorIsUp(actor)) {
      const random=scopedRollRandom();
      dispatchAdventureEvent("onEnterZone",battle,board,{actor,previous:from,random});
      fireAdventureTraps(battle,board,actor,from,random);
      if (actorIsUp(actor) && !triggerCampAmbush(battle,board,actor,random)) runAdventureHooks('step',battle,board,{actor,random});
      joinNearbyCombat(battle,board,actor,random);
    }
  }
}

export function opportunity(battle) {
  if (!battle.movement?.foe) return null;
  const actor = battle.actors.find(({id}) => id === battle.movement.actor);
  const foe = battle.actors.find(({id}) => id === battle.movement.foe);
  const next = battle.movement.path[battle.movement.index];
  const attacks = reactionWeapons(foe).filter((weapon) => {
    const reach = weapon.reach || 5;
    return distanceFt(actor,foe) <= reach && distanceFt({...actor,...next},foe) > reach;
  });
  return {actor, foe, attacks};
}

export function resolveOpportunity(battle, attackIndex, random = Math.random, board) {
  const offer = opportunity(battle);
  if (!offer) error("There is no opportunity attack to resolve.");
  const {actor, foe, attacks} = offer;
  if (attackIndex != null) {
    const attack = attacks[attackIndex];
    if (!attack) error("Select a melee attack.");
    foe.reactionUsed = true;
    const strike = resolveWeaponRoll(battle,foe,actor,attack,{reaction:true,opportunity:true,map:board},random);
    if (strike?.hit && hasFeat(foe,'Sentinel')) {
      actor.halted = true;
      battle.movement.path.length = battle.movement.index;
      log(battle,foe.name+"’s Sentinel strike stops "+actor.name+".");
    }
  } else {
    log(battle, foe.name + " passes the opportunity attack.");
    recordAction(battle,foe,{action:"Pass opportunity attack",reaction:true});
  }
  battle.movement.passed.push(foe.id);
  battle.movement.foe = null;
  walkRemaining(battle,actor,board,random);
}

// Spend the action to break free of a condition that declares `escape: {ability, dc}` (Web, Entangle, grapples).
/** What "Break free" works on. A weapon left behind waits behind anything still holding the character. */
export const escapeOf = actor => actor.conditions?.find(entry => entry.escape && !entry.stuckOn) ??
  actor.conditions?.find(entry => entry.escape);

export function escapeCondition(battle,actor,random = Math.random) {
  const effect = escapeOf(actor);
  if (!effect) error("Nothing is holding this character.");
  const bearer = effect.stuckOn && battle.actors.find(creature=>creature.id===effect.stuckOn);
  if (bearer && distanceFt(actor,bearer) > 5) error("Get next to "+bearer.name+" to pull the "+effect.stuck+" free.");
  return withActionEvent(battle,actor,{action:"Break free · "+effect.name,kind:"save"},() => {
    const release = () => {
      removeCondition(actor,effect);
      const source=battle.actors.find(creature=>creature.id===effect.concentration);
      if (source?.concentration && source.concentration.name===effect.spellName) endConcentration(battle,source);
    };
    if (effect.escape?.save) {
      const save=savingThrow(actor,effect.escape.ability,{battle,random,dc:effect.escape.dc,map:adventureBoard(battle),frighten:effect.name==='Frightened'});
      log(battle,actor.name+" tries to shake off "+effect.name+" — "+save.total+" vs DC "+effect.escape.dc+(save.saved ? ", succeeds." : ", fails."));
      if (save.saved) release();
      return save.saved;
    }
    if (effect.extinguish) {
      const source=battle.actors.find(creature=>creature.id===effect.concentration);
      if (source?.concentration?.name===effect.spellName) endConcentration(battle,source);
      else removeCondition(actor,effect);
      log(battle,actor.name+" puts out the flames.");
      return true;
    }
    let ability = effect.escape.ability ?? "str";
    let skill=effect.escape.skill;
    let dc=effect.escape.dc;
    let modifier=actor.skillBonuses?.[skill] ?? actor.ability?.[ability] ?? 0;
    // A grapple is a contest: the grappler rolls afresh, the captive uses the better of Athletics or Acrobatics, and must beat them.
    const grappler=effect.escape.contest && battle.actors.find(creature=>creature.id===effect.escape.contest);
    if (grappler) {
      dc=d20(athletics(grappler),{actor:grappler,check:true,battle,random,label:grappler.name+" · Athletics"}).total+1;
      modifier=escapeBonus(actor);
      skill=modifier===athletics(actor) ? "athletics" : "acrobatics";
      ability=skill==="athletics" ? "str" : "dex";
    }
    if(effect.escape.chooseAbility) {
      const athleticsBonus=athletics(actor);
      const acrobaticsBonus=actor.skillBonuses?.acrobatics ?? actor.ability?.dex ?? 0;
      skill=athleticsBonus>acrobaticsBonus ? 'athletics' : 'acrobatics';
      ability=skill==='athletics' ? 'str' : 'dex';
      modifier=Math.max(athleticsBonus,acrobaticsBonus);
    }
    const roll = d20(modifier,{actor,check:true,ability,disadvantage:effect.escape.disadvantage,battle,random,label:actor.name+" · "+(skill ?? ability.toUpperCase())+" check"});
    if (ability==='str') strengthArmorBonus(battle,actor,roll,dc);
    tryChronalShift(battle,actor,roll,roll.total>=dc,adventureBoard(battle),random);
    if (roll.total>=dc) rerollSuccessfulD20(battle,actor,roll,'checkSuccess',adventureBoard(battle),random);
    flashOfGenius(battle,actor,roll,dc,adventureBoard(battle));
    const freed = roll.total >= dc;
    log(battle,actor.name+(effect.stuckOn ? " tries to pull the "+effect.stuck+" free" : " tries to break free of "+effect.name)+" — "+roll.total+" vs DC "+dc+(freed ? ", succeeds." : ", fails."));
    if (freed) release();
    return freed;
  });
}

export function helpAttack(battle,actor,target,map) {
  if (!battle.round || !occupies(actor) || !target || !actorIsUp(target) || !occupies(target) || sameParty(actor,target) ||
      actor.side===target.side || distanceFt(actor,target)>5 || !lineClear(battle,actor,target,map)) error("Choose an enemy within 5 ft to distract.");
  spendObjectAction(battle,actor,"Help");
  target.helped={side:actor.side,helper:actor.id,expiresRound:battle.round+1};
  log(battle,actor.name+" distracts "+target.name+" and helps the next allied attack.");
}

export function turnAction(battle, actor, action, random = Math.random) {
  battle=turnView(battle,actor);
  assertTurn(battle, actor);
  if (action === "escape") {
    if (battle.action) error("This token has used its action.");
    battle.action = "escape";
    escapeCondition(battle,actor,random);
    return;
  }
  if (action === "let-go") { letGo(battle,actor); return; }
  if (action === "stand") {
    if (!actor.prone) error("This token is already standing.");
    const cost = speedOf(actor) / 2;
    if (!cost || moveLeft(battle, actor) < cost) error("Standing requires half the token’s speed.");
    battle.spent += cost;
    actor.prone = false;
    log(battle, actor.name + " stands up.");
    recordAction(battle,actor,{action:"Stood up"});
    return;
  }
  if (action === "bonus-disengage") {
    if (battle.bonusUsed || !(actor.nimbleEscape || hasFeature(actor,"Cunning Action"))) error("This token cannot use bonus-action Disengage.");
    actor.disengaged = true;
    battle.bonusUsed = true;
    log(battle, actor.name + " uses a bonus action to disengage.");
    recordAction(battle,actor,{action:"Disengage (bonus action)"});
    return;
  }
  if (battle.action) error("This token has used its action.");
  if (action === "dash") battle.dash += speedOf(actor);
  else if (action === "dodge") actor.dodging = true;
  else if (action === "disengage") actor.disengaged = true;
  else error("Choose an action.");
  battle.action = action;
  const label = action.charAt(0).toUpperCase() + action.slice(1);
  log(battle, actor.name + " takes the " + label + " action.");
  recordAction(battle,actor,{action:label});
}

function damageTrait(records,type,properties) {
  return (records ?? []).some(record=>{
    if(typeof record==='string') return record===type;
    if(!record || typeof record!=='object') return false;
    const note=String(record.note ?? '').toLowerCase();
    if(note.includes('attacks') && !properties.attack) return false;
    if(note.includes('nonmagical') && properties.magical) return false;
    if(note.includes('silver') && properties.silvered) return false;
    if(note.includes('adamantine') && properties.adamantine) return false;
    if(note.includes('from spells') && !properties.spell) return false;
    if(note && !/nonmagical|silver|adamantine|from spells/.test(note)) return false;
    return damageTrait(record.resist ?? record.immune ?? record.vulnerable,type,properties);
  });
}

/** Relentless Rage (PHB): dropping to 0 HP while raging allows a Constitution save (DC 10, +5 per use since the last rest) to stay at 1 HP. */
function relentlessRage(battle,actor,random) {
  const dc = 10+5*(actor.relentlessUses ?? 0);
  actor.relentlessUses = (actor.relentlessUses ?? 0)+1;
  return withActionEvent(battle,actor,{action:"Relentless Rage",kind:"save"},() => {
    const save = savingThrow(actor,"con",{battle,dc,random});
    const kept = save.saved;
    log(battle,actor.name+" Relentless Rage Constitution save "+save.total+" vs DC "+dc+(kept ? " — drops to 1 HP instead." : " — fails."));
    recordAction(battle,actor,{outcome:kept ? "Stays at 1 HP" : "Falls",total:save.total,dc});
    return kept;
  });
}

const immuneTo = (actor,type,properties,mods) => damageTrait(actor.immune,type,properties) || mods.immune.includes(type) ||
  type === 'fire' && actor.side === 'party' && hasHestiasFury(actor);
/** What gets through resistance and vulnerability for one damage type. */
function afterResistance(actor,type,amount,properties,mods) {
  if (type && (damageTrait(actor.resist,type,properties) || mods.resist.includes(type) || mods.resistAll ||
      type==='fire' && actor.submerged ||
      properties.warded ||
      type==='cold' && actor.side==='party' && holdsStaffOfFrost(actor) ||
      condition(actor,'Gaseous Form') && !properties.magical && !properties.spell ||
      equippedInfusion(actor,'Resistant Armor')?.element===type)) amount = Math.floor(amount/2);
  if (type && (damageTrait(actor.vulnerable,type,properties) || mods.vulnerable.includes(type))) amount *= 2;
  return amount;
}
/** Damage of one type after this creature's defences, without applying it (aim preview). */
export function damageAfterDefences(actor,type,amount,properties={}) {
  const mods = modsOf(actor);
  if (mods.banished || type && immuneTo(actor,type,properties,mods)) return 0;
  return afterResistance(actor,type,amount,properties,mods);
}

// A hurt wearer's cloak of displacement falters, and a berserker axe tries its wielder's temper.
function wondrousHurt(battle,actor,random,map) {
  if (wornWondrous(actor,'cloak-of-displacement')) actor.displacementDown=true;
  if (!actor.berserk && actorIsUp(actor) && attunedWondrous(actor,'berserker-axe') &&
      !savingThrow(actor,'wis',{battle,random,dc:15,map}).saved) {
    actor.berserk=true;
    log(battle,actor.name+' goes berserk! The axe wants whoever is nearest.');
  }
}

export function applyDamage(battle, actor, rawDamage, type, critical = false, random = Math.random, source, properties = {}) {
  // Whatever rides on a knock-out blow (a smite, a rider, a poisoned edge) is held back with it.
  if (properties.nonlethal === undefined && properties.sameHit && source?.nonlethal) properties = {...properties, nonlethal: true};
  const wasDead = actor.dead;
  const retaliates=properties.attack && !properties.sameHit && wildSurgeRetaliates(actor);
  if (modsOf(actor).banished) {
    log(battle,actor.name+" is on another plane and can’t be harmed.");
    return {damage:0,absorbed:0,defeated:false,unconscious:false};
  }
  const parts = properties.damageParts ?? [{type,amount:rawDamage}];
  const amounts = new Map();
  for (const entry of parts) {
    const damageType = entry.type ?? type;
    const amount = damageType === "thunder" && silenceBetween(battle,source,actor) ? 0 : Math.max(0,entry.amount);
    amounts.set(damageType,(amounts.get(damageType) ?? 0)+amount);
  }
  // One attack can deal several damage types. Each type checks its own defenses,
  // while the combined hit causes only one HP loss, concentration save and death-save failure.
  if (armedOf(actor).length && !properties.noReaction) for (const [damageType,amount] of amounts) {
    if (amount > 0) fireReactions(battle,'damage',{reactor:actor,source,damageType,amount,properties,map:properties.map},random);
  }
  const mods = modsOf(actor);
  if (properties.spell && wardsSpells(battle,actor)) properties={...properties,warded:true};
  for (const [damageType,amount] of amounts) {
    if (amount>0 && absorbs(actor,damageType)) {
      amounts.set(damageType,0);
      absorb(battle,actor,amount);
    } else if (amount>0 && damageType && immuneTo(actor,damageType,properties,mods)) {
      amounts.set(damageType,0);
      log(battle,actor.name+" is immune to "+damageType+" damage.");
    }
  }
  let damage = [...amounts.values()].reduce((sum,amount)=>sum+amount,0);
  if (damage > 0 && canReact(actor) && !properties.noReaction) {
    let reduced = 0;
    let reductionTypes = amounts.keys();
    const deflectable = actor.deflectEnergyArmed && astralBodyActive(actor) ?
      [...amounts.keys()].filter(type=>amounts.get(type)>0 && ["acid","cold","fire","force","lightning","thunder"].includes(type)) : [];
    if (battle.round && source && source.id!==actor.id && properties.meleeAttack && armedManeuver(actor,"parry","Parry")) {
      const die = rollDice("1d"+superiorityFaces(actor),{random,label:"Parry"});
      reduced = Math.min(damage,Math.max(0,die.total+(actor.ability.dex ?? 0)));
      spendReactionManeuver(actor);
      log(battle,actor.name+" uses Parry to reduce damage by "+reduced+".");
    } else if (deflectable.length) {
      const result = rollDice("1d10",{random,label:"Deflect Energy"});
      reductionTypes=deflectable;
      reduced=Math.min(deflectable.reduce((sum,type)=>sum+amounts.get(type),0),Math.max(1,result.total+(actor.ability.wis ?? 0)));
      log(battle,actor.name+" uses Deflect Energy to reduce damage by "+reduced+".");
    } else if (actor.songDefenseArmed && actor.bladesong && hasClassTrait(actor,"Song of Defense")) {
      const slots = Object.entries(actor.slots ?? {}).filter(([rank,slot])=>Number(rank)>0 && slot.current>0)
        .map(([rank,pool])=>({rank:Number(rank),pool}));
      const pact=actor.resources?.pactMagic;
      if (pact?.current>0) slots.push({rank:pact.slotLevel,pool:pact});
      slots.sort((a,b)=>a.rank-b.rank);
      const slot = slots.find(({rank})=>rank*5>=damage) ?? slots.at(-1);
      if (slot) {
        slot.pool.current -= 1;
        reduced = Math.min(damage,slot.rank*5);
        log(battle,actor.name+" uses Song of Defense and a level "+slot.rank+" slot to reduce damage by "+reduced+".");
      }
    }
    if (reduced) {
      actor.reactionUsed=true;
      for (const damageType of reductionTypes) {
        const amount = amounts.get(damageType);
        const blocked = Math.min(reduced,amount);
        amounts.set(damageType,amount-blocked);
        reduced -= blocked;
      }
    }
  }
  oilFlare(battle,actor,amounts);
  damage = 0;
  for (const [damageType,amount] of amounts) damage += afterResistance(actor,damageType,amount,properties,mods);
  damage -= arcaneWardTakes(battle,actor,damage);
  const absorbed = Math.min(actor.tempHp, damage);
  const fromDeaths = actor.tempHp === actor.touchOfDeathHp;
  actor.tempHp -= absorbed;
  if (fromDeaths) actor.touchOfDeathHp = actor.tempHp;
  if (!actor.tempHp) {actor.agathys = null; actor.tempExpires = null;}
  let remaining = damage - absorbed;
  // Harm and the like cannot take a creature below a hit point floor.
  if (properties.minHp) {
    const allowed = Math.max(0, actor.hp - properties.minHp);
    if (remaining > allowed) {damage -= remaining - allowed;remaining = allowed;}
  }
  if (actor.wildShape && remaining >= actor.hp && remaining > 0) {
    remaining -= actor.hp;
    endWildShape(battle,actor,properties.map);
  }
  const before = actor.hp;
  actor.hp = Math.max(0, before - remaining);
  if (damage > 0 && battle.round && actor.items?.length) wondrousHurt(battle,actor,random,properties.map);
  const raging = rageEntry(actor);
  if (raging && damage > 0) raging.hurt = true;
  if (!actor.hp && remaining > 0 && raging && before > 0 && remaining-before < actor.maxHp && hasClassTrait(actor,"Relentless Rage") &&
      relentlessRage(battle,actor,random)) actor.hp = 1;
  if (!actor.hp && actor.loreholdOwner && before>0 && !critical && remaining>0) {
    const dc=5+damage;
    if (savingThrow(actor,'con',{battle,random,dc,map:properties.map}).saved) {
      actor.hp=1;
      log(battle,actor.name+' endures the blow with Ancient Fortitude.');
    }
  }
  if (!actor.hp && before>0 && !critical && remaining>0 && !(amounts.get('radiant')>0) && !actor.dead && hasUndeadFortitude(actor)) {
    const dc=5+damage;
    if (savingThrow(actor,'con',{battle,random,dc,map:properties.map}).saved) {
      actor.hp=1;
      log(battle,actor.name+' refuses to fall (Undead Fortitude).');
    }
  }
  if (!actor.hp && before>0 && remaining>0 && !actor.dead && holdsOn(battle,actor,damage)) actor.hp=1;
  if (!actor.hp && before>0 && remaining>0 && !wasDead) droppedFoe(battle,source,actor);
  if (!actor.hp && before>0 && remaining>0 && !wasDead) {
    const focus=actor.resources?.[longDeathResource(actor)];
    if (hasLongDeathFeature(actor,"Mastery of Death") && actor.masteryOfDeathArmed!==false && (focus?.unlimited || focus?.current>=1)) {
      if (!focus.unlimited) focus.current-=1;
      actor.hp=1;
      log(battle,actor.name+" spends 1 "+(focus.name==="Ki" ? "Ki" : "Focus Point")+" on Mastery of Death and stays at 1 HP.");
    } else if (actorIsUp(source) && source!==actor && hasLongDeathFeature(source,"Touch of Death") &&
        occupies(source) && occupies(actor) && (!source.sceneKey || !actor.sceneKey || source.sceneKey===actor.sceneKey) &&
        distanceFt(source,actor)<=5) {
      const tempHp=Math.max(1,levelOf(source,"Monk")+(source.ability?.wis ?? 0));
      // Table rule: kill after kill adds up. Temp HP from anywhere else still only takes the larger.
      const banked=source.tempHp>0 && source.tempHp===source.touchOfDeathHp;
      if (banked || tempHp>(source.tempHp ?? 0)) {
        source.tempHp=source.touchOfDeathHp=(banked ? source.tempHp : 0)+tempHp;
        source.tempExpires=null;
        source.agathys=null;
        delete source.tempConcentration;
        log(battle,source.name+" gains "+tempHp+" temporary HP from Touch of Death"+(banked ? " ("+source.tempHp+" in all)." : "."));
      }
    }
  }
  const regrowth=damage>0 && regeneration(actor);
  if (regrowth && regrowth.stoppedBy.some(kind=>amounts.get(kind)>0)) actor.regenStopped=true;
  if (damage>0) monsterScorched(battle,actor,amounts.get('fire'));
  if (damage>0) noteFire(battle,actor,amounts.get('fire'));
  if (!actor.hp) {clearAstralForm(actor);delete actor.bladesong;}
  if (!actor.hp && actor.historyWhims) {
    delete actor.historyWhims;
    removeCondition(actor,condition(actor,'History’s Whims'));
  }
  if (raging && !actor.hp) {
    removeCondition(actor,raging);
    log(battle,actor.name+"’s rage ends as they fall.");
  }
  if (actor.hp === 0 && remaining > 0) {
    actor.stable = false;
    if (properties.disintegrate) {actor.dead=true;actor.missingVitalParts=true;delete actor.rebirthPending;}
    else if (iceHolds(battle,actor,before,amounts.get('fire'))) actor.prone = true;
    else if (!actor.resolveDeath && regrowth?.fromZero && !actor.regenStopped) {
      actor.prone = true;
      if (before > 0) log(battle,actor.name+" falls, but the wounds are already closing.");
    }
    else if (!actor.resolveDeath && properties.nonlethal) {
      if (before > 0) {
        actor.knockedOut = true; actor.stable = true; actor.prone = true;
        log(battle,actor.name+" is knocked out.");
        actor.finalBlow = source?.id;
        awardDefeatXP(battle,actor,source,log);
      }
    }
    else if (!actor.resolveDeath || remaining - before >= actor.maxHp) actor.dead = true;
    else if (before === 0) {
      // One failure per hit, critical or not; a hit's extra damage (smite, poison and the like) adds none.
      if (!properties.sameHit) actor.failures += 1;
      actor.dead = actor.failures >= 3;
    } else {
      actor.prone = true;
    }
  }
  if (damage) {
    const asleep = condition(actor,"Asleep");
    if (asleep) removeCondition(actor,asleep);
    endStatuses(actor,'onDamaged');
    if (source) {
      for (const effect of actor.conditions ?? []) {
        // Dominate-style charms use repeatWhen:'damaged' for a Wis save; leave those to repeatConditionSaves.
        if (effect.name === "Charmed" && effect.repeatWhen !== "damaged" && battle.actors.find(({id}) => id === effect.source)?.side === source.side) {
          removeCondition(actor,effect);
        }
      }
    }
    if (actor.concentration) {
      if (!actorIsUp(actor) || incapacitated(actor)) endConcentration(battle,actor);
      else {
        // DC = 10 or half the damage taken (after resist/vuln), whichever is higher. Nested event so the
        // concentrator gets a clear Maintained/Broken cue even when damage came from another creature's action.
        const dc = Math.max(10,Math.floor(damage/2));
        withActionEvent(battle,actor,{action:"Concentration",kind:"save"},() => {
          const save = savingThrow(actor,"con",{battle,random,dc,concentration:true,extra:actor.bladesong ? actor.ability.int ?? 0 : 0});
          const kept = save.saved;
          log(battle,actor.name + " concentration save — " + save.total + " vs DC " + dc + ".");
          recordAction(battle,actor,{outcome:kept ? "Maintained" : "Broken",total:save.total,dc});
          if (!kept) endConcentration(battle,actor);
        });
      }
    }
  }
  if (damage && actorIsUp(actor)) {
    repeatConditionSaves(battle,actor,'damaged',random);
    runAdventureHooks('damaged',battle,properties.map ?? adventureBoard(battle),{actor:source,target:actor,damage,random});
  }
  if (actor.dead && !wasDead && remaining > 0) {
    actor.defeatedAt = Math.max(Date.now(),(actor.resurrectedAt ?? 0) + 1);
    if (efaLevel(actor) && actor.dead) updateEfaItems(battle,actor,random);
    actor.defeatedElapsed=battle.elapsed ?? 0;
    if (before > 0) {
      actor.finalBlow = source?.id;
      awardDefeatXP(battle,actor,source,log);
      deathBurst(battle,actor,{map:properties.map ?? adventureBoard(battle),random});
    }
  }
  if((actor.dead || actor.hp===0) && actor.carrying){const body=battle.actors.find(body=>body.id===actor.carrying);if(body){body.carriedBy=null;body.x=actor.x;body.y=actor.y;}actor.carrying=null;}
  // Nobody dies in an arena bout: at 0 hit points a fighter is out, until somebody heals them.
  if(battle.boutId && isPlayerCharacter(actor) && actor.hp===0)Object.assign(actor,{dead:false,stable:true,prone:true,failures:0,successes:0});
  if((actor.dead || actor.hp===0) && actor.dragging){const body=battle.actors.find(body=>body.id===actor.dragging);if(body){body.draggedBy=null;body.x=actor.x;body.y=actor.y;}actor.dragging=null;}
  if (actor.dead && !wasDead) {
    if (actor.familiar || actor.summonConcentration) dismissSummons(battle,null,{only:actor.id});
    dismissHomunculiOnDeath(battle,actor);
    dismissLoreholdCompanion(battle,actor);
    dispatchAdventureEvent('onActorDefeated',battle,properties.map,{actor:source,target:actor,random});
    runAdventureHooks('defeated',battle,properties.map ?? adventureBoard(battle),{actor:source,target:actor,random});
  }
  if (!actor.hp) syncCombatStates(battle);
  if (damage>0) {
    const board=properties.map ?? adventureBoard(battle);
    if (amounts.get('lightning')>0) thunderbolt(battle,source,actor,board,random);
    splits(battle,actor,amounts,board);
  }
  const outcome={damage,absorbed,defeated:actor.dead,unconscious:!actor.dead && actor.hp===0 && before>0};
  if(actor.dead && !wasDead)noteDeath(actor);
  noteHit(battle,actor,damage,source,before>0);
  captureImpact(battle,actor,{amount:damage,type,critical,defeated:outcome.defeated,absorbed});
  if (damage > 0 && armedOf(actor).length && source && !properties.noReaction) fireReactions(battle,'damaged',{reactor:actor,source,damageType:type,amount:damage,properties,map:properties.map},random);
  if (damage > 0) noteKennelAttack(battle,source,actor);
  if (damage>0 && properties.spell && actorIsUp(actor)) {
    const sage=loreholdSageDamage(battle,source,properties.spellLevel,random);
    if (sage) recordDamage(battle,actor,sage.total,'force','Lessons of the Past · '+sage.breakdown,false,random,source,
      {magical:true,map:properties.map});
  }
  if (retaliates) wildSurgeRetaliation(battle,actor,source,properties.map,random);
  surfaceStruck(battle,actor,parts.filter(entry=>entry.amount>0).map(entry=>entry.type ?? type),{source,random,map:properties.map});
  return outcome;
}

export function heal(actor, amount) {
  if (actor.dead) error("This token is defeated.");
  if (actor.conditions?.some(effect => effect.noHealing) || isSwarm(actor)) return 0;
  const restored = Math.min(actor.maxHp - actor.hp, Math.max(0, amount));
  actor.hp += restored;
  if (actor.hp > 0) {
    actor.successes = 0;
    actor.failures = 0;
    actor.stable = false;
  }
  return restored;
}

export function fallingDamage(battle,actor,height,{slowFall=true,inMotion=false}={},random=Math.random) {
  if(!Number.isFinite(height) || height<0 || height>10000) error("Enter a fall height between 0 and 10,000 feet.");
  if(!actorIsUp(actor)) error("Choose a conscious creature.");
  if(battle.movement && !inMotion || battle.classReaction) error("Resolve the pending reaction first.");
  return withActionEvent(battle,actor,{action:"Fall · "+height+" ft",kind:"fall"},()=>{
    const map=adventureBoard(battle);
    reactToFalling(battle,[actor],map,random);
    if (armedOf(actor).length && !modsOf(actor).negateFall) fireReactions(battle,'falling',{reactor:actor,height,map},random);
    if (modsOf(actor).negateFall) {
      const featherFall=actor.conditions?.find(entry=>entry.spell==='phb|feather fall');
      if (featherFall) removeCondition(actor,featherFall);
      log(battle,actor.name+" falls gently and takes no damage.");
      return {damage:0};
    }
    const dice=Math.min(20,Math.floor(height/10));
    if(!dice) {log(battle,actor.name+" falls less than 10 ft without falling damage.");return {damage:0};}
    const roll=rollDice(dice+"d6",{random,label:"Falling damage"});
    const available=!battle.round || canReact(actor);
    const reduction=slowFall && available && hasFeature(actor,"Slow Fall") && !incapacitated(actor) ? 5*actor.classRules.levels.Monk : 0;
    if(reduction) {actor.reactionUsed=true;log(battle,actor.name+" uses Slow Fall to reduce falling damage by "+reduction+".");}
    const outcome=recordDamage(battle,actor,Math.max(0,roll.total-reduction),"bludgeoning",roll.breakdown+(reduction ? " − Slow Fall "+reduction : ""),false,random);
    if(outcome.damage>0) actor.prone=true;
    return outcome;
  });
}

/** Raise/lower altitude in 5 ft steps (flight). Spends remaining movement in combat. */
/**
 * Go up or down bare rock from one end of a climb to the other. It takes the movement either way; an
 * Athletics check decides whether the creature gets there, and missing by 5 or more is a fall.
 */
export function climbRock(battle, actor, id, board, random = Math.random) {
  bindAdventureBoard(battle, board);
  const view = turnView(battle, actor);
  if (!actorIsUp(actor) || incapacitated(actor) || !occupies(actor)) error("Choose a conscious character.");
  if (view.movement || view.classReaction) error("Resolve the pending reaction first.");
  if (handsFull(actor)) error("Climbing takes both hands. Put the body down first.");
  const link = climbLinks(battle).find(entry => entry.id === id && entry.kind === "rock");
  const from = link && climbsAt(battle, actor.x, actor.y).find(entry => entry.link.id === id);
  if (!from) error("Stand at the foot or the head of the climb.");
  const to = from.to;
  if (battle.actors.some(other => other.id !== actor.id && occupies(other) && sharesSpace(battle, {...actor, ...to, onDeck: false}, other))) error("Somebody is at the other end.");
  const exploring = exploringMovement(battle, actor);
  if (!exploring && !canMoveThisTurn(battle, actor)) error("Wait for this character’s turn.");
  const cost = climbCost(battle, actor, link) + (actor.prone ? 5 : 0);
  if (!exploring && cost > moveLeft(battle, actor)) error("Climbing this takes " + cost + " ft of movement.");
  const height = climbHeight(battle, link), up = lowerGroundAt(battle, to.x, to.y) > lowerGroundAt(battle, actor.x, actor.y);
  return withActionEvent(battle, actor, {action: (up ? "Climb up " : "Climb down ") + height + " ft", kind: "move", ...(exploring && {explorationMovement: true})}, () => {
    if (!exploring) view.spent += cost;
    let made = true, total = null;
    if (!(actor.climbSpeed > 0)) {
      const dc = link.dc ?? 10;
      total = d20(athletics(actor), {actor, check: true, battle, random, label: actor.name + " · Athletics"}).total;
      made = total >= dc;
      log(battle, actor.name + " climbs the rock — Athletics " + total + " vs DC " + dc + (made ? "." : total > dc - 5 ? ": no purchase, try again." : ": they slip."));
      // A slip on the way down is a fall too: either way they end at the bottom.
      if (!made && total <= dc - 5) {
        if (!up) { actor.x = to.x; actor.y = to.y; }
        syncAbsoluteAltitude(battle, actor);
        if (height >= 10) fallingDamage(battle, actor, height, {}, random);
      }
    } else log(battle, actor.name + " climbs " + (up ? "up " : "down ") + height + " ft.");
    if (made) { actor.x = to.x; actor.y = to.y; delete actor.onDeck; syncAbsoluteAltitude(battle, actor); }
    return {made, total};
  });
}

export function changeAltitude(battle, actor, nextAltitudeFt, board, {force = false} = {}) {
  if (!actorIsUp(actor)) error("Choose a conscious creature.");
  if (battle.movement || battle.classReaction) error("Resolve the pending reaction first.");
  const exploring=actor.side==='party' && exploringMovement(battle,actor);
  syncAbsoluteAltitude(battle, actor);
  if (!force && occupies(actor)) {
    const there = {...actor};
    setAltitudeFt(battle, board, there, nextAltitudeFt, {force: true});
    if (spaceTaken(battle, there, there.x, there.y, board)) error("Someone is in the way at that height.");
  }
  const result = setAltitudeFt(battle, board, actor, nextAltitudeFt, {
    force,
    spend: (feet) => {
      if (!battle.round) return;
      if (feet > moveLeft(battle, actor)) error("Not enough movement left to change altitude.");
      if (currentActor(battle)?.id === actor.id) {
        const view = turnView(battle, actor);
        view.spent += feet;
      } else {
        const movement = battle.earlyMovement ??= {};
        movement[actor.id] = (movement[actor.id] ?? 0) + feet;
      }
    },
    fall: (b, a, height, opts) => fallingDamage(b, a, height, opts),
  });
  if (result.cost) {
    if (!exploring && battle.round) log(battle, actor.name + (result.to > result.from ? " climbs " : " descends ") + result.cost + " ft · now " + result.to + " ft up");
    recordAction(battle, actor, { action: "Altitude " + result.to + " ft", kind: "move", distance: result.cost, ...((exploring || !battle.round) && {explorationMovement:true}) });
  }
  if (result.cost) {
    expireShelters(battle);
    if (!triggerCampAmbush(battle,board,actor)) runAdventureHooks('altitude',battle,board,{actor});
  }
  return result;
}

export function resolveDeflection(battle,actor,target,{map,fits=false}={},random=Math.random) {
  const reaction=battle.classReaction;
  if(!reaction || reaction.actor!==actor?.id) error("There is no deflected missile to return.");
  if(!target) {
    battle.classReaction=null;
    log(battle,actor.name+" finishes the Deflect Missiles reaction.");
    recordAction(battle,actor,{action:"Finish Deflect Missiles",reaction:true});
    return;
  }
  if(!actorIsUp(actor) || incapacitated(actor) || !actor.freeHand || !(actor.resources?.ki?.current>=1)) error("Returning a missile requires a free hand and 1 ki point.");
  if(!fits) error("Confirm that the missile fits in one hand.");
  validTarget(actor,target,false);
  if(target.id===actor.id || distanceFt(actor,target)>60 || !lineClear(battle,actor,target,map)) error("Choose a target within 60 ft and a clear line of fire.");
  const terms=diceTerms(reaction.weapon.damage)?.filter(term=>term.faces) ?? [];
  const expected=terms.reduce((sum,term)=>sum+term.sign*term.count*(term.faces+1)/2,0);
  const martial=actor.classRules?.unarmoredMonk ? actor.classRules.martialDie : null;
  const dice=martial && (martial+1)/2>expected ? "1d"+martial : terms.map((term,index)=>(term.sign<0 ? "-" : index ? "+" : "")+term.count+"d"+term.faces).join('') || "1";
  const dexterity=actor.ability.dex ?? 0;
  actor.resources.ki.current-=1;
  battle.classReaction=null;
  log(battle,actor.name+" spends 1 ki to return the deflected missile.");
  return resolveWeaponRoll(battle,actor,target,{name:"Deflect Missiles · return",bonus:dexterity+(actor.proficiency ?? 0),
    damage:dice+(dexterity>=0 ? "+" : "")+dexterity,type:reaction.weapon.type,normalRange:20,longRange:60,monkWeapon:true},
    {reaction:true,map},random);
}

export function deathSave(battle, actor, random = Math.random) {
  battle=turnView(battle,actor);
  return withActionEvent(battle,actor,{action:"Death saving throw",kind:"save"},() => resolveDeathSave(battle,actor,random));
}

/**
 * A death save normally uses the whole turn: a character still at 0 HP (or dead/stable)
 * has nothing else to do. A natural 20 restores 1 HP, so leave that turn open.
 * @returns {boolean} true when the turn was ended.
 */
export function finishDeathSaveTurn(battle, actor, random = Math.random) {
  if (!battle?.round || !actor || battle.sharedEnded?.[actor.id] || actorIsUp(actor) || !deathSaveRolled(battle,actor)) return false;
  if (!actor.dead && !canTakeTurn(battle,actor)) return false;
  endTurn(battle, random, actor);
  return true;
}

export function recoverDownedCharacter(battle, actor, {assisted = false, random = Math.random} = {}) {
  if (battle.round || actor.dead || actor.hp!==0 || !actor.resolveDeath) error("This character cannot recover right now.");
  if (!actor.stable && !assisted) return withActionEvent(battle,actor,{action:"Death saving throw",kind:"save"},
    () => resolveDeathSave(battle,actor,random,true));
  advanceTime(battle,3600*rollDice("1d4",{random}).total);
  heal(actor,1);
  log(battle,actor.name + " wakes with 1 HP.");
}

function resolveDeathSave(battle, actor, random, outsideCombat = false) {
  if (!actor.resolveDeath || actor.hp !== 0 || actor.dead || actor.stable ||
      !outsideCombat && (!battle.round || currentActor(battle)?.id !== actor.id || !canTakeTurn(battle,actor) || battle.deathRolled)) {
    error("This character cannot make a death save right now.");
  }
  const result = savingThrow(actor,null,{battle,dc:10,random});
  if (!outsideCombat) battle.deathRolled = true;
  if (result.kept === 20) heal(actor, 1);
  else if (result.kept === 1) actor.failures += 2;
  else if (result.saved) actor.successes += 1;
  else actor.failures += 1;
  if (actor.failures >= 3) {
    actor.dead = true;
    noteDeath(actor);
    if (efaLevel(actor)) updateEfaItems(battle,actor,random);
    actor.defeatedAt = Math.max(Date.now(),(actor.resurrectedAt ?? 0) + 1);
    actor.defeatedElapsed=battle.elapsed ?? 0;
    dismissHomunculiOnDeath(battle,actor);
    dismissLoreholdCompanion(battle,actor);
    captureImpact(battle,actor,{amount:0,defeated:true});
  }
  if (actor.successes >= 3) {
    actor.stable = true;
    actor.successes = 0;
    actor.failures = 0;
  }
  log(battle, actor.name + " death save — " + result.kept +
    (actor.dead ? ", dies." : actor.stable ? ", stabilizes." : actor.hp ? ", regains 1 HP." : " (" + actor.successes + " successes, " + actor.failures + " failures)."));
  return result;
}

function validTarget(attacker, target, allowDown = true) {
  if (!occupies(attacker) || !target || target.dead || target.escaped || target.x==null || target.y==null || (!allowDown && !actorIsUp(target))) {
    error("Choose a target on the grid.");
  }
  if (target.untargetable || isSpectralSummon(target) || modsOf(target).banished) error(target.name + " cannot be targeted.");
}

export function recordDamage(battle, target, amount, type, breakdown, critical = false, random = Math.random, source, properties = {}) {
  const outcome = applyDamage(battle,target,amount,type,critical,random,source,properties);
  log(battle, target.name + " takes " + outcome.damage + (type ? " " + type : "") + " damage" +
    " (" + breakdown + (outcome.absorbed ? "; " + outcome.absorbed + " absorbed by temp HP" : "") + ")" +
    (outcome.defeated ? " and is defeated." : outcome.unconscious ? " and falls unconscious." : "."));
  return outcome;
}

export function saveDamageOutcome(target, ability, save, halfOnSave) {
  if (save?.kept===20) return {scale:0,note:"natural 20 negates damage"};
  const saved=save?.saved;
  if (ability === "dex" && halfOnSave && actorIsUp(target) && evasionApplies(target)) {
    return saved ? {scale:0,note:"Evasion negates damage"} : {scale:0.5,note:"Evasion halves damage"};
  }
  if (!saved) return {scale:1,note:""};
  return halfOnSave ? {scale:0.5,note:"half damage on a successful save"} : {scale:0,note:"successful save negates damage"};
}

function damageLog(battle, target, expression, type, critical, random, source,selectRerolls,properties) {
  const roll = rollDice(expression,{doubleDice:critical,random,selectRerolls});
  return recordDamage(battle,target,roll.total,type,roll.breakdown,critical,random,source,{magical:true,spell:true,...properties});
}

function protectionBonus(battle,actor) {
  if (!occupies(actor)) return 0;
  let bonus = 0;
  for (const source of battle?.actors ?? [actor]) {
    if (!hasClassTrait(source,"Aura of Protection") || !actorIsUp(source) || !occupies(source) ||
        condition(source,"Unconscious") || condition(source,"Asleep")) continue;
    if (source.id !== actor.id && (source.side === "party" ? !sameParty(source,actor) : source.side !== actor.side || source.side === "neutral")) continue;
    const range = source.classRules.levels.Paladin >= 18 ? 30 : 10;
    if (distanceFt(source,actor) > range) continue;
    bonus = Math.max(bonus,source.ability.cha ?? 0,1);
  }
  return bonus;
}

export function savingThrowProfile(actor, ability, {battle,extra=0,advantage=false,disadvantage=false,frighten=false}={}) {
  let bonus = actor.saves[ability] ?? actor.ability[ability] ?? 0;
  if (ability === "str" && actor.astralArms) bonus += Math.max(0,(actor.ability.wis ?? 0)-(actor.ability.str ?? 0));
  const mods = modsOf(actor), mode = ability ? saveMode(actor,ability,mods) : {disadvantage: Boolean(mods.saveDis.all)};
  // Danger Sense: advantage on Dexterity saves against effects you can see, unless blinded, deafened, or incapacitated.
  if (ability === "dex" && hasClassTrait(actor,"Danger Sense") && !mods.incapacitated && !condition(actor,"Blinded") && !condition(actor,"Deafened")) mode.advantage = true;
  bonus += (mods.saveBonus[ability] ?? 0)+gearBonus(actor,"saves");
  const aura = protectionBonus(battle,actor);
  // Brave: advantage against being frightened (Meadowgard mousefolk, halflings).
  return {bonus:bonus+extra+aura,aura,advantage:advantage || frighten && Boolean(actor.speciesTraits?.includes('Brave') || hasClassTrait(actor,'Steel Will') || actor.traits?.some?.(trait=>trait.name==='Brave')) || Boolean(mode.advantage) || ability==='str' && spiritCheck(battle,actor,'Bear'),
    disadvantage:disadvantage || Boolean(mode.disadvantage) || equipmentDisadvantage(actor,ability)};
}

export function savingThrow(actor,ability,{random=Math.random,dc,map,damaging=false,...options}={}) {
  if (options.concentration && hasFeat(actor,'War Caster')) options={...options,advantage:true};
  if (magicDepth && ability && (hasMagicResistance(actor) || itemAdvantage(actor,'spell-saves'))) options={...options,advantage:true};
  const profile=savingThrowProfile(actor,ability,options);
  const {aura}=profile;
  const result = d20(profile.bonus,{...profile,actor,random,save:true,against:dc != null ? {dc} : undefined,label:actor.name+" · "+(ability ? ability.toUpperCase()+" save" : "Death save")});
  addInspiration(actor,result,random);
  if (aura) result.breakdown += " (includes +"+aura+" Aura of Protection)";
  addSpellRollModifiers(actor,result,'save',random);
  const loreholdBonus=loreholdSaveBonus(options.battle,actor,ability,damaging,random);
  if (loreholdBonus) {
    result.total+=loreholdBonus;
    result.breakdown+=" + Lorehold "+loreholdBonus;
  }
  if (actor.sliver) {
    actor.sliver = null;
    const penalty = rollDice("1d4",{random});
    result.total -= penalty.total;
    result.breakdown += " − Mind Sliver " + penalty.total;
  }
  const {battle}=options;
  if (Number.isFinite(dc)) {
    if (ability==='str') strengthArmorBonus(battle,actor,result,dc);
    if (ability) tryChronalShift(battle,actor,result,passesD20(result.kept,result.total,dc),map,random);
    if (battle && passesD20(result.kept,result.total,dc)) {
      rerollSuccessfulD20(battle,actor,result,'save',map ?? adventureBoard(battle),random);
    }
    if (ability) darkLuck(battle,actor,result,dc,random);
    const sharpened=options.concentration && battle && !passesD20(result.kept,result.total,dc) && mindSharpener(battle,actor);
    if (!sharpened && ability && result.kept!==1 && result.kept!==20) flashOfGenius(battle,actor,result,dc,map ?? (battle && adventureBoard(battle)));
    result.saved=Boolean(sharpened || passesD20(result.kept,result.total,dc));
    // Legendary Resistance: a legendary creature chooses to succeed, three times a day.
    if (battle && !result.saved && ability && !options.concentration && (actor.legendaryResistUsed ?? 0)<legendaryResistanceMax(actor)) {
      actor.legendaryResistUsed=(actor.legendaryResistUsed ?? 0)+1;
      result.saved=true;
      log(battle,actor.name+" uses Legendary Resistance and succeeds ("+(legendaryResistanceMax(actor)-actor.legendaryResistUsed)+" left).");
    }
    if (battle) {
      captureSave(battle,actor,ability,result.saved,dc,result);
      if (ability && result.kept===1) applyCombatFumble(battle,actor,'save');
    }
  }
  return result;
}

export const passesD20 = (face,total,threshold) => face===20 || face!==1 && total>=threshold;

const combatFumbles = {
  melee: {name:'Overextended', mods:{attackedBy:'adv'}, ends:{onAttacked:true}, message:'the next attack against them has advantage'},
  ranged: {name:'Lost Aim', message:'their next ranged weapon attack has disadvantage'},
  spell: {name:'Arcane Backlash', mods:{noReactions:true}, message:'they lose their reaction until their next turn'},
  save: {name:'Off Balance', mods:{speedBonus:-5}, message:'their speed drops by 5 ft through the next round'},
};

function clearCombatFumbles(battle) {
  for (const actor of battle.actors) {
    if (!actor.combatFumble) continue;
    delete actor.combatFumble;
    if (actor.conditions) actor.conditions=actor.conditions.filter(effect=>!effect.combatFumble);
  }
}

function applyCombatFumble(battle,actor,kind) {
  if (!battle.round || !actorIsUp(actor)) return;
  const stamp=(battle.combatId ?? '')+':'+battle.round;
  if (actor.combatFumble===stamp) return;
  actor.combatFumble=stamp;
  const {name,message,...properties}=combatFumbles[kind];
  const previous=actor.conditions?.find(effect=>effect.combatFumble && effect.name===name);
  if (previous) removeCondition(actor,previous);
  const lastsThroughNextRound=kind==='ranged' || kind==='save';
  addCondition(battle,actor,name,12,{...properties,combatFumble:true,
    until:{when:lastsThroughNextRound ? 'end' : 'start',actor:actor.id,round:battle.round+(lastsThroughNextRound ? 1 : 0)},
  },actor.name+' rolls a natural 1 · '+name+' · '+message+'.');
}

export function rollModifiersFor(actor,kind) {
  const applied=new Set();
  const modifiers=[];
  for(const effect of actor.conditions??[]){
    if(!effect.rollModifiers?.[kind]||applied.has(effect.name)||actor.antimagic&&(effect.spell||effect.concentration))continue;
    applied.add(effect.name);
    modifiers.push({name:effect.name,formula:effect.rollModifiers[kind]});
  }
  return modifiers;
}

export function addSpellRollModifiers(actor,result,kind,random=Math.random){
  for (const {name,formula} of rollModifiersFor(actor,kind)) {
    const roll=rollDice(formula,{random,label:name+' · '+kind+' modifier'});
    result.total+=roll.total;result.breakdown+=' '+(roll.total<0?'−':'+')+' '+name+' '+Math.abs(roll.total);
    const entry=actor.conditions?.find(effect=>effect.name===name && effect.rollModifiers?.[kind]);
    if ((kind==='check' && entry?.ends?.onCheck) || (kind==='save' && entry?.ends?.onSave)) removeCondition(actor,entry);
  }
  return result;
}

export function addInspiration(actor,result,random = Math.random,spend = actor.inspirationArmed || liveReactions(actor.id).some(choice => choice.inspiration)) {
  if (!actor.inspiration || !inspirationSpendChoice(actor,result,spend)) return;
  const die = rollDice("1d"+actor.inspiration.faces,{random});
  result.total += die.total;
  result.breakdown += " + Bardic Inspiration "+die.total;
  delete actor.inspiration;
  delete actor.inspirationArmed;
}

export function attackMode(battle, attacker, target, options, ranged, distance) {
  const obscured = options.map && (battle.spellZones?.length>0 || sceneLighting(battle,options.map).mode==='authored');
  const invisibleAttacker=condition(attacker,'Invisible');
  const invisibleTarget=condition(target,'Invisible');
  const attackerCannotSee=(obscured || invisibleTarget || options.guessedSquare) && !canSee(battle,attacker,target,options.map);
  const targetCannotSee=(obscured || invisibleAttacker) && !canSee(battle,target,attacker,options.map);
  const nearby = ranged && battle.actors.some((other) => other.side !== attacker.side && other.side !== "neutral" &&
    actorIsUp(other) && !incapacitated(other) && occupies(other) && distanceFt(attacker, other) <= 5 &&
    (!(obscured || invisibleAttacker) || canSee(battle,other,attacker,options.map)));
  const attackByBlindsight=(viewer,other)=>condition(viewer,'Blinded') && senseReaches(viewer,other,'blindsight') &&
    canSee(battle,viewer,other,options.map);
  const own=modsOf(attacker,{ignoreBlindness:attackByBlindsight(attacker,target),ignoreInvisibility:!targetCannotSee});
  const theirs=modsOf(target,{ignoreBlindness:attackByBlindsight(target,attacker),ignoreInvisibility:!attackerCannotSee});
  // Vernal Bloom · Arrow of Renewal: those inside are concealed from outside — outsiders attack them at
  // disadvantage, while anyone fighting from inside the meadow (in or out) rolls normally.
  const coerced = (attacker.conditions ?? []).some(effect=>effect.goading && effect.source!==target.id) ||
    seesMenacingSource(battle,attacker,options.map);
  const meadowShielded = inMeadow(battle, target) && !inMeadow(battle, attacker);
  return {
    // Any hit from within 5 ft on a paralyzed or unconscious creature (asleep, or down at 0 HP) is a critical hit.
    autoCrit: distance <= 5 && (theirs.autoCritNear || target.hp === 0 && !target.dead),
    advantage: Boolean(options.mode === "advantage" || attacker.steadyAim || target.helped?.side === attacker.side ||
      targetCannotSee || incapacitated(target) || condition(target,"Stunned") || target.hp === 0 ||
      hasHighGround(battle,attacker,target) ||
      own.attackAdv || theirs.attackedAdv || distance <= 5 && theirs.attackedNearAdv || distance > 5 && theirs.attackedFarAdv ||
      ((target.prone || target.hp === 0) && distance <= 5) ||
      (attacker.packTactics && battle.actors.some((other) => other.id !== attacker.id && other.id !== target.id && (attacker.side === "party" ? sameParty(attacker,other) : other.side === attacker.side) &&
        actorIsUp(other) && !incapacitated(other) && occupies(other) && distanceFt(target, other) <= 5))),
    disadvantage: Boolean(options.mode === "disadvantage" || coerced || nearby || attacker.mocked || meadowShielded || attackerCannotSee ||
      (target.dodging && actorIsUp(target) && speedOf(target) > 0) ||
      ((target.prone || target.hp === 0 || condition(target,"Asleep")) && distance > 5) || attacker.prone ||
      own.attackDis || theirs.attackedDis || dispelsEvil(attacker,target) || distance <= 5 && theirs.attackedNearDis || distance > 5 && theirs.attackedFarDis),
  };
}

export function lineClear(battle, from, to, board, {vision = false,ignoreShelter=false,spellRank} = {}) {
  if(tokenSize(from)>1 || tokenSize(to)>1) return actorCells(from).some(a=>actorCells(to).some(b=>lineClear(battle,
    {...a,absoluteAltitudeFt:from.absoluteAltitudeFt??from.altitudeFt},{...b,absoluteAltitudeFt:to.absoluteAltitudeFt??to.altitudeFt},board,{vision,ignoreShelter,spellRank})));
  if (!ignoreShelter && shelterBlocksPath(battle,board,from,to,{vision,spellRank})) return false;
  if (!vision && zoneAlongLine(battle,from,to,zone=>zone.rule?.blocksSpellPath &&
    (zone.sceneKey ?? board?.key)===(board?.key ?? zone.sceneKey))) return false;
  if (groundBlocksSight(battle,board,from,to)) return false;
  if (vision || mapWalls(board,battle)) return mapLineClear(board,from,to,(x,y) => battle.terrain[keyAt(x,y)] === "wall",vision,battle);
  let {x,y} = from;
  const dx = Math.abs(to.x-x), dy = -Math.abs(to.y-y);
  const signX = x < to.x ? 1 : -1, signY = y < to.y ? 1 : -1;
  let residual = dx + dy;
  while (x !== to.x || y !== to.y) {
    const step = residual * 2;
    if (step >= dy) {residual += dy; x += signX;}
    if (step <= dx) {residual += dx; y += signY;}
    if (battle.terrain[keyAt(x,y)] === "wall") return false;
  }
  return true;
}

const obscuredSets = new WeakMap();

function seesMenacingSource(battle,actor,map) {
  return actor.conditions?.some(effect=>effect.menacing && battle.actors.some(source=>
    source.id===effect.source && occupies(source) && canSee(battle,actor,source,map ?? adventureBoard(battle))));
}

function obscuredCells(zones) {
  if (!obscuredSets.has(zones)) obscuredSets.set(zones,new Set(zones.flatMap((zone) => zone.cells)));
  return obscuredSets.get(zones);
}

export function canSee(battle,from,to,map,{readLight,ignoreHidden=false}={}) {
  if(!from||!to||from.x==null||from.y==null||to.x==null||to.y==null)return false;
  if(map&&(from.sceneKey&&from.sceneKey!==map.key||to.sceneKey&&to.sceneKey!==map.key))return false;
  if(tokenSize(from)>1 || tokenSize(to)>1) return actorCells(from).some(a=>actorCells(to).some(b=>canSee(battle,{...from,...a,creatureSize:'M'},{...to,...b,creatureSize:'M'},map,{readLight,ignoreHidden})));
  const blindsight=senseReaches(from,to,'blindsight');
  const truesight=senseReaches(from,to,'truesight');
  const sameSquare=from.x===to.x && from.y===to.y;
  if (!blindsight && !sameSquare && (condition(from,'Blinded') || creatureSense(from,'blindBeyond'))) return false;
  if (from.id !== to.id && condition(to,'Invisible') && !blindsight && !truesight && !from.conditions?.some(entry=>entry.seeInvisible)) return false;
  if (!lineClear(battle,from,to,map,{vision:true})) return false;
  const light=blindsight || sameSquare ? 'bright' : perceivedLight(battle,map,from,to,readLight);
  if (light==='dark') return false;
  if (!ignoreHidden && from.id!==to.id && from.side!==to.side && hideBlocksSight(map,from,to,light)) return false;
  if (blindsight) return true;
  if (!battle.spellZones?.length || sameSquare) return true;
  const sightZones=battle.spellZones.filter(zone=>zoneBlocksVision(zone)&&lightingZoneActive(battle,map,zone));
  if (!sightZones.length) return true;
  const magicalSight=truesight || (from.astralVisage || hasFeature(from,"Devil's Sight")) && distanceFt(from,to)<=120;
  const zones=magicalSight ? sightZones.filter(zone=>!isMagicalDarkness(zone)) : sightZones;
  const areaZones = zones.filter((zone) => !isCenterlineVisionZone(zone));
  const wallZones = zones.filter(isCenterlineVisionZone);
  // Fog/darkness still hide whole tiles. Wall/ring tiles stay seeable; occlusion is the centerline.
  const obscured = obscuredCells(areaZones);
  // Fog fills only so high: a look can pass over it, or under a bridge it lies on.
  const hidden=(cx,cy,eyeFt)=>obscured.has(keyAt(cx,cy)) && areaZones.some(zone=>zone.cells.includes(keyAt(cx,cy))&&zoneFills(battle,map,zone,{x:cx,y:cy},eyeFt));
  const eyeFrom=footFt(battle,map,from)+EYE_FT, eyeTo=footFt(battle,map,to)+EYE_FT;
  const span=Math.max(Math.abs(to.x-from.x),Math.abs(to.y-from.y))||1;
  if (hidden(from.x,from.y,eyeFrom)) return false;
  let {x,y} = from;
  const dx = Math.abs(to.x-x), dy = -Math.abs(to.y-y);
  const sx = Math.sign(to.x-x), sy = Math.sign(to.y-y);
  let error = dx+dy;
  while (x !== to.x || y !== to.y) {
    const next = 2*error;
    if (next >= dy) {error += dy; x += sx;}
    if (next <= dx) {error += dx; y += sy;}
    if (hidden(x,y,eyeFrom+(eyeTo-eyeFrom)*Math.max(Math.abs(x-from.x),Math.abs(y-from.y))/span)) return false;
  }
  if (!wallZones.length) return true;
  const origin = {x: from.x + 0.5, y: from.y + 0.5};
  const target = {x: to.x + 0.5, y: to.y + 0.5};
  for (const zone of wallZones) {
    for (const segment of visionSegmentsForZone(zone)) {
      const hit = segmentIntersection(origin, target, ...segmentEnds(segment));
      if (!hit) continue;
      // Hitting the wall face at the destination still counts as seeing that wall tile.
      if (Math.hypot(hit.x - target.x, hit.y - target.y) <= 0.51) continue;
      if (hit.t > 1e-7 && (hit.endT ?? hit.t) < 1 - 1e-7) return false;
    }
  }
  return true;
}

export const isMagicalDarkness=zone=>['Darkness','Maddening Darkness'].includes(zone.name);

export function sensesGroundedCreature(battle,viewer,target,map) {
  return target.id!==viewer.id && viewer.x!=null && target.x!=null &&
    (viewer.altitudeFt??0)===0 && (target.altitudeFt??0)===0 && !target.incorporeal &&
    (viewer.sceneKey??map?.key)===(target.sceneKey??map?.key) &&
    senseReaches(viewer,target,'tremorsense') && lineClear(battle,viewer,target,map,{vision:true}) &&
    (viewer.side===target.side || !hideBlocksSight(map,viewer,target,'bright'));
}

/** First spell zone whose cells the line from→to enters, matching `predicate`, or null. */
export function zoneAlongLine(battle, from, to, predicate) {
  if (!battle.spellZones?.length || from.x === to.x && from.y === to.y) return null;
  const zones = battle.spellZones.filter(predicate);
  if (!zones.length) return null;
  const blocked = obscuredCells(zones);
  const map = adventureBoard(battle);
  const eyeFrom = footFt(battle, map, from) + EYE_FT, eyeTo = footFt(battle, map, to) + EYE_FT;
  const span = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  let {x, y} = from;
  const dx = Math.abs(to.x - x), dy = -Math.abs(to.y - y);
  const sx = Math.sign(to.x - x), sy = Math.sign(to.y - y);
  let error = dx + dy;
  while (x !== to.x || y !== to.y) {
    const next = 2 * error;
    if (next >= dy) { error += dy; x += sx; }
    if (next <= dx) { error += dx; y += sy; }
    const here = keyAt(x, y);
    if (!blocked.has(here)) continue;
    const eye = eyeFrom + (eyeTo - eyeFrom) * Math.max(Math.abs(x - from.x), Math.abs(y - from.y)) / span;
    const zone = zones.find((zone) => zone.cells?.includes(here) && zoneFills(battle, map, zone, {x, y}, eye));
    if (zone) return zone;
  }
  return null;
}

/** Wind Wall and similar: ordinary ranged weapon projectiles through the zone auto-miss. */
export function rangedBlockedByZone(battle, from, to) {
  return zoneAlongLine(battle, from, to, (zone) => zone.blocksRanged);
}

// Tenser's Transformation gives two attacks to a creature without Extra Attack.
// A beast form's Multiattack is part of its Attack action; the hotbar's Multiattack tile only fixes the order.
export const beastSwings = actor => actor.wildShape && actor.beastMultiattack?.length ? actor.beastMultiattack.length : 0;
export const swingsOf = actor => Math.max(actor.swings ?? 1, modsOf(actor).minSwings, beastSwings(actor));
export function attacksLeft(battle,actor) {
  const budget = turnView(battle,actor);
  const swings = awakenedAstral(actor) && budget.astralOnly !== false && actor.swings === 2 ? 3 : swingsOf(actor);
  return Math.max(0,(budget.beastMultiattack ? actor.beastMultiattack?.length ?? 0 : swings)-budget.attacksMade);
}

export function weaponTurnReason(battle,actor,weapon) {
  if (condition(actor,'Gaseous Form')) return 'Gaseous Form can’t attack.';
  if (modsOf(actor).banished) return actor.name+' is on another plane.';
  if (spectralSummonBlocked(battle, actor)) return "The caster is unconscious; the spiritual weapon cannot attack.";
  if (stuckFast(actor,weapon)) return weapon.name+" is stuck fast. Break free, or use something else.";
  const stormReason=stormWeaponReason(actor,weapon ?? {});
  if (stormReason) return stormReason;
  if (ammoLeft(actor,weapon) === 0) return "No ammunition left.";
  const budget = turnView(battle,actor);
  if (weapon?.bonusAttack) return budget.bonusUsed ? "This token has used its bonus action." : "";
  if (budget.action && budget.action !== "attack") return "This token has used its action.";
  if (!attacksLeft(budget,actor)) return "No attacks remain this turn.";
  if (weapon?.stormcharged && budget.attacksMade) return "A Stormcharged weapon must be the only attack of this action.";
  if (awakenedAstral(actor) && budget.attacksMade >= actor.swings && !isAstralArm(weapon)) return "The extra Astral Barrage strike requires Astral Arms.";
  const required = budget.beastMultiattack && actor.beastMultiattack?.[budget.attacksMade];
  if (required && weapon.name !== required) return "Next Multiattack strike: "+required+".";
  return "";
}

export function rollStrike(battle, attacker, target, weapon, options = {}, random = Math.random) {
  const root=viewRoots.get(battle) ?? battle;
  const result=duringTimeStop(root,attacker,()=>rollStrikeNow(battle,attacker,target,weapon,options,random));
  // Swinging at someone else ends a Time Stop, hit or miss.
  if (root.timeStop?.caster===attacker.id && target!==attacker) endTimeStop(root);
  return result;
}

/** A guessed square uses the same costs and reach as a creature attack. */
export function rollStrikeAtSquare(battle, attacker, square, weapon, options = {}, random = Math.random) {
  const {map} = options;
  if (!map || !Number.isInteger(square?.x) || !Number.isInteger(square?.y) ||
      square.x < 0 || square.y < 0 || square.x >= map.cols || square.y >= map.rows ||
      containsCell(attacker,square.x,square.y)) error("Choose a different square on the grid.");
  const target = battle.actors.find(actor => actor !== attacker && occupies(actor)
    && (!actor.sceneKey || actor.sceneKey === map.key) && containsCell(actor,square.x,square.y)
    && !actor.untargetable && !isSpectralSummon(actor) && !modsOf(actor).banished);
  const guessedSquare = {...square,absoluteAltitudeFt:absoluteAltitude(battle,target ?? square)};
  const result = rollStrike(battle,attacker,target ?? square,weapon,{...options,guessedSquare,emptySquare:!target},random);
  if (battle.round && target && result.hit && isCombatFoe(attacker,target)) joinInitiative(battle,target,random);
  return result;
}

function rollStrikeNow(battle,attacker,target,weapon,options,random) {
  if (condition(attacker,'Gaseous Form')) error('Gaseous Form can’t attack.');
  if (attacker.antimagic && weapon.spellAttack) error(attacker.name+' is inside an Antimagic Field.');
  const surge=surgingWeapon(attacker,weapon);
  if (returningWildSurgeWeapon(attacker,weapon)) error('The infused weapon returns to your hand at the end of the turn.');
  weapon = martialArtsWeapon(attacker,wildSurgeWeapon(attacker,weapon));
  if (surge && options.thrown) weapon={...weapon,...weapon.thrown};
  battle=turnView(battle,attacker);
  const opening=!battle.round && actorIsUp(attacker) && !incapacitated(attacker) &&
    (options.guessedSquare || !target?.dead && canProvokeKennel(attacker,target)) && !options.bonusStrike;
  if (!opening) assertTurn(battle,attacker);
  if (spectralSummonBlocked(battle, attacker)) error("The caster is unconscious; the spiritual weapon cannot attack.");
  if (!options.emptySquare) {
    validTarget(attacker, target);
    if (attacker.id === target.id) error("Choose a different target.");
    if (charmedBy(attacker,target)) error("This character is charmed by the target.");
  }
  if (handsOccupied(attacker)) error("Dragging occupies your hands. Weapon attacks need a free hand — Drop the creature first.");
  if (weapon.equipmentId && slotItem(attacker,weapon.equipmentSlot)?.instanceId!==weapon.equipmentId) error("That weapon is no longer equipped.");
  if (attacker.berserk && battle.round && !options.reaction && !options.emptySquare) {
    const nearest=battle.actors.filter(other=>other!==attacker && actorIsUp(other) && occupies(other))
      .sort((a,b)=>distanceFt(attacker,a)-distanceFt(attacker,b))[0];
    if (nearest && distanceFt(attacker,target)>distanceFt(attacker,nearest)) error("Berserk: the axe wants the nearest creature, "+nearest.name+".");
  }
  if (!attacker.wildShape && attacker.items?.some(item=>item.curseBound && item.quantity>0) &&
      (weaponProperties(weapon).twoHanded || options.thrown && weapon.name==='Glowing longsword')) {
    error("The cursed longsword occupies one hand.");
  }
  if (activeHandLight(attacker,battle) && weaponProperties(weapon).twoHanded) error("Set down the light to use a two-handed weapon.");
  if (!Number.isFinite(weapon.bonus) || !diceTerms(weapon.damage)) error("This action needs a numeric attack bonus and a damage formula.");
  validateStormElement(attacker,weapon,options.stormElement);
  const stormReason = stormWeaponReason(attacker,weapon);
  if (stormReason) error(stormReason);
  if (ammoLeft(attacker,weapon) === 0) error(attacker.name+' is out of ammunition for the '+weapon.name+'.');
  const bonusStrike = options.bonusStrike;
  const bonusAttack = weapon.bonusAttack;
  if (bonusAttack) {
    if (battle.bonusUsed) error("This token has used its bonus action.");
    if (bonusAttack==='gwm' && battle.bonusAttack!=='gwm') error("Score a critical hit or drop a creature with a melee weapon first.");
    if (bonusAttack==='offhand' && !battle.lightStrike) error("Attack with a light melee weapon first.");
    if (bonusAttack==='polearm' && !battle.polearmStrike) error("Take the Attack action with a polearm first.");
  }
  const loreholdStrike=Boolean(options.loreholdStrike);
  if (loreholdStrike && !hasLoreholdStrike(battle,attacker)) error("Cast a cantrip with your action before making a Lorehold weapon strike.");
  let stormExtra = 0;
  if (bonusStrike && options.classStrike) {
    if (battle.bonusUsed) error("This token has used its bonus action.");
    if (options.classStrike==='frenzy') {
      if (!hasClassTrait(attacker,'Frenzy') || !isRaging(attacker)) error("Frenzy needs a rage.");
      if (weapon.normalRange) error("Choose a melee weapon.");
    } else {
      if (!hasClassTrait(attacker,'War Priest') || !(attacker.resources?.warPriest?.current>0)) error("No War Priest attacks remain.");
      if (!battle.attacksMade) error("Take the Attack action first.");
    }
  } else if (bonusStrike) {
    if (options.kiFueled) {
      if(!hasFeature(attacker,"Ki-Fueled Attack") || !battle.kiAction) error("Spend ki as part of your action before using Ki-Fueled Attack.");
      if(!weapon.unarmed && !weapon.monkWeapon) error("Choose an unarmed strike or monk weapon.");
      if(battle.bonusUsed) error("This token has used its bonus action.");
    } else {
      if (!weapon.unarmed) error("Choose an unarmed strike.");
      if (!battle.flurry && (!equipmentMonk(attacker) || !battle.martialAttack)) error("Use the Attack action with a monk weapon first.");
    }
    if (!battle.flurry && battle.bonusUsed) error("This token has used its bonus action.");
  } else if (!opening && !loreholdStrike && !bonusAttack) {
    if (battle.action && battle.action !== "attack") error("This token has used its action.");
    if (!attacksLeft(battle,attacker)) error("This token has used its attacks.");
    const blocked = weaponTurnReason(battle,attacker,weapon);
    if (blocked) error(blocked);
  }
  if (options.stun && (!hasFeature(attacker,"Stunning Strike") || weapon.normalRange || !(attacker.resources?.ki?.current > 0))) {
    error("Stunning Strike needs a melee attack and a ki point.");
  }
  if (options.openHand && (!["prone","push","reactions"].includes(options.openHand) || !bonusStrike ||
      !battle.flurry || options.kiFueled || !hasClassTrait(attacker,"Open Hand Technique"))) {
    error("Open Hand Technique requires an attack granted by Flurry of Blows.");
  }
  if (options.verdant) checkVerdant(attacker, weapon);
  if (options.maneuver && (weapon.spellAttack || !weaponManeuvers(attacker).some(({id}) => id === options.maneuver))) {
    error("Choose a learned maneuver with a superiority die remaining.");
  }
  const aim = options.guessedSquare ?? target;
  const distance = distanceFt(attacker, aim);
  const ranged = !!weapon.normalRange;
  if (distance > (ranged ? weapon.longRange || weapon.normalRange : weapon.reach || 5)) error("The target is out of range.");
  if (options.cover === "full" || !lineClear(battle,attacker,aim,options.map) ||
      zoneAlongLine(battle,attacker,aim,(zone)=>zone.blocksMovement)) error("Full cover blocks the attack.");
  if (bonusStrike) {
    if (options.classStrike) {
      battle.bonusUsed = true;
      if (options.classStrike==='war-priest') attacker.resources.warPriest.current -= 1;
    }
    else if (battle.flurry && !options.kiFueled) battle.flurry -= 1;
    else battle.bonusUsed = true;
  } else if (loreholdStrike) {
    delete attacker.loreholdCantrip;
  } else if (bonusAttack) {
    battle.bonusUsed = true;
  } else if (!opening) {
    battle.action = "attack";
    if (isMelee(weapon) && !weapon.unarmed) {
      if (isLight(weapon)) battle.lightStrike = strikeKey(weapon);
      if (isPolearm(weapon)) battle.polearmStrike = weapon.name;
    }
    stormExtra = weapon.stormcharged ? Math.max(0,attacksLeft(battle,attacker)-1) : 0;
    battle.attacksMade += 1+stormExtra;
    if (!isAstralArm(weapon)) battle.astralOnly = false;
    if (weapon.monkWeapon || weapon.unarmed) battle.martialAttack = true;
  }
  if (attacker.bladesong && weapon.twoHanded) {
    delete attacker.bladesong;
    log(battle,attacker.name+"’s Bladesong ends after using a weapon with two hands.");
  }
  if (surge && (options.thrown || / \(thrown\)$/i.test(weapon.name))) attacker.wildSurgeReturningWeapon=surge.weapon;
  const strike = resolveWeaponRoll(battle,attacker,target,weapon,{...options,stormExtra},random);
  if (!options.emptySquare) sentinelOpenings(battle,attacker,target,options.map,random);
  releaseReadied(battle,attacker,reactionWeaponsForReady,options.map,random);
  return strike;
}

function resolveWeaponRoll(battle, attacker, target, weapon, options, random) {
  weapon=wildSurgeWeapon(attacker,martialArtsWeapon(attacker,weaponProperties(weapon)));
  if (attacker.wdmmGateEnchantment?.expires>(battle.elapsed ?? 0) && !weapon.unarmed && !weapon.spellAttack &&
      attacker.wdmmGateEnchantment.weapons.includes(weapon.name.replace(/ \(thrown\)$/i,'')) &&
      !weapon.magical && !weapon.magic && !weapon.stormPower && !weapon.stormElement) {
    weapon={...weapon,bonus:weapon.bonus+1,damage:weapon.damage+'+1',magical:true};
  }
  spendStormAttack(attacker,weapon);
  if (weapon.stormLoud && !silenceBetween(battle,attacker,attacker)) log(battle,weapon.name+" booms audibly within 300 ft.");
  if(equipmentMonk(attacker) && (weapon.monkWeapon || weapon.unarmed)) {
    const dice=diceTerms(weapon.damage)?.filter(term=>term.faces);
    if(dice?.length===1 && dice[0].count===1 && dice[0].sign===1 && attacker.classRules.martialDie>dice[0].faces) {
      weapon={...weapon,damage:weapon.damage.replace(/\d*d\d+/i,'1d'+attacker.classRules.martialDie)};
    }
  }
  const aim=options.guessedSquare ?? target;
  return withActionEvent(battle,attacker,{action:weapon.name,kind:"attack",
    target:options.guessedSquare ? "guessed square" : target.name,targetActor:options.guessedSquare ? undefined : target.id,
    melee:!weapon.normalRange&&!options.thrown,visualFrom:{x:attacker.x,y:attacker.y},visualPoint:{x:aim.x,y:aim.y},...attackVisual(weapon,attacker,aim,distanceFt(attacker,aim))},
    () => weaponRoll(battle,attacker,target,weapon,options,random));
}

export function sneakAttackStatus(battle,attacker,target,weapon,options={},mode){
  weapon=weaponProperties(weapon);
  const dice=attacker.classRules?.sneakDice??Math.ceil((attacker.classRules?.levels?.Rogue??0)/2);
  const turnKey=(battle.combatId?battle.combatId+'|':'')+battle.round+'|'+(options.reaction?initiativeActor(battle)?.id:currentActor(turnView(battle,attacker))?.id);
  const allyParty=attacker.side==='party'?(attacker.partyId||'party-1'):null;
  const allyNearby=Boolean(target&&battle.actors.some(ally=>{
    if(ally.id===attacker.id||ally.id===target.id||!actorIsUp(ally)||incapacitated(ally)||!occupies(ally)||distanceFt(ally,target)>5) return false;
    if(attacker.side==='party' && ally.side==='party') return (ally.partyId||'party-1')===allyParty && (target.side!=='party' || (target.partyId||'party-1')!==allyParty);
    return ally.side===attacker.side && ally.side!==target.side;
  }));
  const ranged=Boolean(weapon.normalRange);
  mode??=target?attackMode(battle,attacker,target,options,ranged,distanceFt(attacker,target)):{};
  const rakish = target && hasClassTrait(attacker,"Rakish Audacity") && distanceFt(attacker,target) <= 5 &&
    !battle.actors.some(other=>other.id!==attacker.id && other.id!==target.id && occupies(other) && distanceFt(attacker,other)<=5);
  const reason=!dice?'This character has no Sneak Attack.':!target?'Choose a target.':weapon.spellAttack||!(weapon.finesse||weapon.rangedWeapon||ranged&&!weapon.thrown)?'Requires a finesse weapon or ranged weapon.':attacker.sneakTurn===turnKey?'Already used on this turn.':mode.disadvantage&&!mode.advantage?'Disadvantage prevents Sneak Attack.':!allyNearby&&!rakish&&!(mode.advantage&&!mode.disadvantage)?'Needs advantage or an active ally within 5 ft of the target.':'';
  return {eligible:!reason,reason,dice,turnKey,allyNearby,rakish};
}

// Extra damage declared by statuses: Divine Favor / smites (`riders` on the attacker) and Hex / Hunter's Mark (`markRiders` on the target).
export function applyAttackRiders(battle,attacker,target,{weapon,ranged=false,spell=false,map},critical,random) {
  if (weapon && !weapon.spellAttack && !spell) applyStrikeSpell(battle,attacker,target,ranged,critical,map,random);
  const kind = spell ? "spell" : ranged ? "ranged" : "melee";
  const riders = [...modsOf(attacker).riders.map((rider) => ({rider,holder:attacker})),
    ...modsOf(target).markRiders.filter(({entry}) => entry.source === attacker.id).map((rider) => ({rider,holder:target}))];
  for (const {rider,holder} of riders) {
    const when = rider.when ?? "weapon";
    if (when === "weapon" && spell || when === "melee" && kind !== "melee" || when === "spell" && !spell || !actorIsUp(target)) continue;
    const type = rider.type === "weapon" ? weapon?.type : rider.type === "triggering" ? rider.entry.triggerType ?? weapon?.type : rider.type;
    const roll = rollDice(rider.formula,{doubleDice:critical,random,label:rider.entry.name+" damage"});
    recordDamage(battle,target,roll.total,type,rider.entry.name+" "+roll.breakdown,critical,random,attacker,{magical:true,spell:true,sameHit:true});
    if (rider.consume) removeCondition(holder,rider.entry);
  }
}

/** Dueling: a one-handed melee weapon with no other melee weapon in the other hand. */
export function duelingBonus(attacker,weapon,ranged) {
  const otherMelee = (attacker.attacks ?? []).filter((entry) => !entry.unarmed && !entry.normalRange && !entry.spellAttack);
  return !ranged && !weapon.spellAttack && !weapon.unarmed && !weapon.twoHanded &&
    hasFeature(attacker,"Dueling") && otherMelee.length <= 1 ? 2 : 0;
}
/** Thrown Weapon Fighting: +2 damage on a ranged attack with a thrown melee weapon. */
export const thrownBonus = (attacker,weapon,ranged) =>
  ranged && !weapon.rangedWeapon && hasFeature(attacker,"Thrown Weapon Fighting") ? 2 : 0;

export function weaponAttackProfile(battle,attacker,target,weapon,options={}) {
  weapon=weaponProperties(weapon);
  const distance=distanceFt(attacker,target),ranged=Boolean(weapon.normalRange);
  const mode = attackMode(battle, attacker, target, options, ranged, distance);
  // Reckless Attack: advantage on this turn's Strength melee weapon attacks (not reactions).
  const recklessMark = recklessEntry(attacker);
  if (recklessMark?.round === battle.round && !options.reaction && !ranged && usesStrength(attacker,weapon)) mode.advantage = true;
  mode.disadvantage ||= ranged && distance > weapon.normalRange && !(hasFeat(attacker,'Sharpshooter') && isRangedWeapon(weapon)) ||
    !weapon.spellAttack && weapon.attackAbility!=='spell' && equipmentDisadvantage(attacker,usesStrength(attacker,weapon) ? 'str' : 'dex');
  if (ranged && !weapon.spellAttack && weapon.attackAbility!=='spell' && condition(attacker,'Lost Aim')) mode.disadvantage=true;
  mode.advantage ||= subclassAdvantage(battle,attacker,target,ranged) || !ranged && isReckless(attacker) ||
    isReckless(target) && Boolean(battle.combatId) && target.actedCombat===battle.combatId;
  // Archery applies to ranged weapons, not to thrown melee weapons used at range.
  const attackBonus = weapon.bonus + (weapon.rangedWeapon && !weapon.archeryIncluded && hasFeature(attacker,"Archery") ? 2 : 0) +
    (usesStrength(attacker,weapon) ? wondrousBoost(attacker,'str') : 0) + sacredWeaponBonus(attacker,weapon);
  // The berserker axe sulks at every other weapon.
  if (weapon.wondrous!=='berserker-axe' && !weapon.spellAttack && !weapon.unarmed && attunedWondrous(attacker,'berserker-axe')) mode.disadvantage=true;
  return {mode,bonus:attackBonus - (powerAttack(attacker,weapon) ? 5 : 0)};
}

// Adamantine armor and the like turn critical hits into normal hits while worn.
export const criticalLands=(target,critical)=>critical && !((target.adamantineArmor || itemFlag(target,'critImmune')) && !target.wildShape);

export function resolveAttackHit(battle,attacker,target,roll,{cover=0,map,weapon,spell}={},random=Math.random) {
  cover+=multiattackGuard(battle,attacker,target);
  const veil=illusoryArmor(target);
  if (veil && attacker!==target && veil.fooled?.[attacker.id]===undefined) {
    const save=savingThrow(attacker,'int',{battle,dc:target.spellDC ?? 10,map,random});
    (veil.fooled ??= {})[attacker.id]=!save.saved;
    log(battle,attacker.name+(save.saved ? ' sees through ' : ' is taken in by ')+target.name+'’s illusory armor ('+save.total+' Intelligence).');
  }
  const fooled=Boolean(veil?.fooled?.[attacker.id]);
  if (fooled) cover+=2;
  const hits=()=>passesD20(roll.kept,roll.total,armorClass(target,battle)+cover);
  tryChronalShift(battle,attacker,roll,hits(),map,random);
  if (hits()) rerollSuccessfulD20(battle,attacker,roll,'attackSuccess',map,random);
  if (hits() && roll.kept!==20 && armedOf(target).length) {
    fireReactions(battle,'hit',{reactor:target,source:attacker,attackTotal:roll.total,cover,map,weapon,spell},random);
  }
  if (hits() && roll.kept!==20 && weapon && !weapon.normalRange && !spell) cover+=parry(battle,attacker,target,roll.total,armorClass(target,battle)+cover);
  if (roll.kept===1) applyCombatFumble(battle,attacker,
    spell || weapon?.spellAttack || weapon?.attackAbility==='spell' ? 'spell' : weapon?.normalRange ? 'ranged' : 'melee');
  // A blow that lands shows the attacker there was nothing there.
  if (fooled && hits()) veil.fooled[attacker.id]=false;
  return hits();
}

function weaponRoll(battle, attacker, target, weapon, options, random) {
  spendAmmo(attacker,weapon);
  if (options.emptySquare) {
    const {mode,bonus}=weaponAttackProfile(battle,attacker,target,weapon,options);
    const roll=d20(bonus,{...mode,disadvantage:true,random,label:"Attack roll",actor:attacker,battle,map:options.map});
    breakInvisibility(battle,attacker);
    attacker.steadyAim = false;
    attacker.mocked = false;
    delete attacker.smiteWindow;
    endStatuses(attacker,'onAttack');
    if (roll.kept===1) applyCombatFumble(battle,attacker,
      weapon.spellAttack || weapon.attackAbility==='spell' ? 'spell' : weapon.normalRange ? 'ranged' : 'melee');
    log(battle,attacker.name + " · " + weapon.name + " vs guessed square — " + roll.breakdown + " = " + roll.total + ", miss.");
    recordAction(battle,attacker,{action:weapon.name,target:"guessed square",roll:roll.breakdown,total:roll.total,outcome:"Miss"});
    const carried=[...weaponDamageRiders(attacker,weapon),...wondrousRiders(attacker,weapon,{})].map(rider=>rider.type);
    for (const type of new Set([weapon.type,...carried])) touchElement(turnRoot(battle),[keyAt(target.x,target.y)],type,
      {sceneKey:options.map?.key,by:attacker.name,random,map:options.map});
    return {hit:false,critical:false,roll,damage:null};
  }
  const targetLabel = options.guessedSquare ? "guessed square" : target.name;
  if (attacker.antimagic) weapon=mundaneWeapon(weapon);
  noteKennelAttack(battle,attacker,target);
  weapon = weaponProperties(weapon);
  const distance = distanceFt(attacker,target);
  const ranged = Boolean(weapon.normalRange);

  // Wind Wall etc.: ordinary projectiles through the wall are deflected (auto-miss).
  const deflect = ranged && !weapon.spellAttack && rangedBlockedByZone(battle, attacker, target);
  if (deflect) {
    breakInvisibility(battle, attacker);
    attacker.steadyAim = false;
    attacker.mocked = false;
    log(battle, attacker.name + " · " + weapon.name + " vs " + targetLabel + " — deflected by " + deflect.name + ".");
    recordAction(battle, attacker, {
      action: weapon.name, target: targetLabel, outcome: "Miss", blocked: true,
      messages: [deflect.name + " deflects the projectile."],
    });
    return {hit: false, critical: false, roll: {total: 0, breakdown: "deflected", kept: 0}, damage: null};
  }

  delete attacker.smiteWindow;
  options={...options,cover:ranged && hasFeat(attacker,'Sharpshooter') && isRangedWeapon(weapon) ? 0
    : coverBonus(battle,options.map,attacker,target,options.cover)};
  const {mode,bonus:attackBonus}=weaponAttackProfile(battle,attacker,target,weapon,options);
  const water=underwaterAttack(battle,attacker,target,weapon,options.map);
  mode.disadvantage ||= water.disadvantage;
  if (!mode.disadvantage && protect(battle,attacker,target)) mode.disadvantage=true;
  mode.advantage ||= hawkAdvantage(battle,attacker,target,mode.advantage);
  if (mode.advantage && !mode.disadvantage && hasHighGround(battle,attacker,target)) log(battle,attacker.name+" has the high ground over "+target.name+".");
  // Nimble Dodge: a mousefolk spends their reaction to hamper an opportunity attack.
  if (options.opportunity && !mode.disadvantage && target.speciesTraits?.includes('Nimble Dodge') && canReact(target) &&
      canSee(battle,target,attacker,options.map)) {
    target.reactionUsed = true;
    mode.disadvantage = true;
    log(battle,target.name+" uses Nimble Dodge against "+attacker.name+"’s opportunity attack.");
  }
  if (ranged && !weapon.spellAttack && weapon.attackAbility!=='spell') removeCondition(attacker,condition(attacker,'Lost Aim'));
  mode.advantage ||= holdsAdvantage(attacker,target) || furious(attacker,weapon);
  if (options.opportunity && (target.bootsOfSpeed && wornWondrous(target,'boots-of-speed') || slipsAway(target))) mode.disadvantage=true;
  const sapped = usesStrength(attacker,weapon) && !weapon.normalRange ? strengthPenalty(attacker) : 0;
  const roll = d20(attackBonus - sapped, {...mode, actor:attacker,random,label:"Attack roll",
    against:{name:targetLabel,id:target.id,ac:armorClass(target,battle)+(Number(options.cover)||0)}});
  // Rage upkeep: attacking a hostile creature counts whether or not the attack lands.
  const rageMark = rageEntry(attacker);
  if (rageMark && target.side !== attacker.side && target.side !== "neutral") rageMark.attacked = true;
  addInspiration(attacker,roll,random);
  addSpellRollModifiers(attacker,roll,'attack',random);
  if (hasFeature(attacker,"Focused Aim") && roll.kept!==1 && roll.kept!==20 && options.focusedAim>0) {
    const needed=Math.ceil((armorClass(target,battle)+(Number(options.cover)||0)-roll.total)/2);
    const maximum=Math.min(3,Number(options.focusedAim),attacker.resources?.ki?.current ?? 0);
    if(needed>0 && needed<=maximum) {
      attacker.resources.ki.current-=needed;roll.total+=2*needed;
      roll.breakdown+=" + Focused Aim "+2*needed;
      if(!options.bonusStrike && !options.reaction) battle.kiAction=true;
      log(battle,attacker.name+" spends "+needed+" ki on Focused Aim, adding "+2*needed+" to the attack.");
    }
  }
  if (options.maneuver === "precision" && roll.kept !== 1 && roll.kept !== 20 && roll.total < armorClass(target,battle)+(Number(options.cover)||0)) {
    const extra = rollDice("1d"+superiorityFaces(attacker),{random,label:"Precision Attack"});
    attacker.resources["superiority-dice"].current -= 1;
    roll.total += extra.total;
    roll.breakdown += " + Precision Attack "+extra.total;
    log(battle,attacker.name+" adds "+extra.total+" to the attack with Precision Attack.");
  }
  const bard = roll.kept !== 1 && roll.kept !== 20 && roll.total >= armorClass(target,battle) && battle.actors.find((ally) =>
    ally.side === target.side && ally.side !== attacker.side && ally.cuttingWords && hasFeature(ally,"Cutting Words") &&
    actorIsUp(ally) && canReact(ally) && ally.resources?.inspiration?.current > 0 &&
    distanceFt(ally,attacker) <= 60 && !condition(attacker,"Deafened") &&
    !storedDamageTypes(attacker.conditionImmune).includes("charmed") && canSee(battle,ally,attacker,options.map));
  if (bard) {
    const reduction = rollDice("1d"+bard.classRules.inspirationDie,{random});
    roll.total -= reduction.total;
    roll.breakdown += " − Cutting Words "+reduction.total;
    bard.resources.inspiration.current -= 1;
    bard.reactionUsed = true;
    log(battle,bard.name+" uses Cutting Words, reducing the attack by "+reduction.total+".");
  }
  // Guided Strike is spent only on a miss that +10 turns into a hit.
  const short=armorClass(target,battle)+(Number(options.cover)||0)-roll.total;
  if (attacker.guidedStrikeArmed && roll.kept!==1 && roll.kept!==20 && short>0 && short<=10 && attacker.resources?.channelDivinity?.current>0) {
    attacker.resources.channelDivinity.current-=1;
    attacker.guidedStrikeArmed=false;
    roll.total+=10;
    roll.breakdown+=" + Guided Strike 10";
    log(battle,attacker.name+" calls on Guided Strike.");
  }
  if (target.helped?.side === attacker.side) delete target.helped;
  attacker.steadyAim = false;
  breakInvisibility(battle,attacker);
  attacker.mocked = false;
  let hit = !water.miss && resolveAttackHit(battle,attacker,target,roll,{cover:Number(options.cover)||0,map:options.map,weapon},random);
  const diverted = hit && roll.kept !== 20 && deflectMirrorImage(battle,target,random);
  if (diverted) hit = false;
  endStatuses(target,'onAttacked');endStatuses(attacker,'onAttack');
  const critical = hit && criticalLands(target,roll.kept >= (weapon.spellAttack ? 20 : critFrom(attacker)) || Boolean(mode.autoCrit));
  let damage;
  let prone;
  log(battle, attacker.name + " · " + weapon.name + " vs " + targetLabel + " — " + roll.breakdown + " = " + roll.total +
    (critical ? ", critical hit." : hit ? ", hit." : ", miss."));
  const storm = stormRider(battle,attacker,target,weapon,{hit,critical,blocked:diverted,element:options.stormElement,random});
  if (!hit && storm) {
    const parts=[storm];
    let breakdown=storm.breakdown;
    if (distance<=30 && attacker.thundersmith.upgrades.includes("blast-radius")) {
      const base=rollDice(weapon.damage,{random,label:"Blast Radius"});
      parts.push({type:weapon.type,amount:Math.floor(base.total/2)});
      breakdown+=" + Blast Radius "+base.breakdown+" halved";
      for (const rider of weapon.damageRiders ?? []) {
        const extra=rollDice(rider.formula,{random,label:"Blast Radius"});
        parts.push({type:rider.type ?? weapon.type,amount:Math.floor(extra.total/2)});
      }
    }
    damage=recordDamage(battle,target,parts.reduce((sum,part)=>sum+part.amount,0),parts.length===1 ? storm.type : null,
      breakdown,false,random,attacker,{damageParts:parts,attack:true,magical:true,map:options.map});
  }
  if (hit) {
    tryWarEchoes(battle,attacker,target,weapon.type,options.map,random);
    if (weapon.stormHarpoon && !Object.hasOwn(attacker.stormHarpoon ?? {},"target")) {
      attacker.stormHarpoon={target:target.id};
      log(battle,target.name+" is caught by the harpoon.");
    }
    const retaliation = !ranged && target.tempHp > 0 ? target.agathys : null;
    // Great Weapon Fighting rerolls 1s and 2s on the weapon's own damage dice, never on riders.
    const greatWeapon = !ranged && !weapon.spellAttack && (weapon.twoHanded || weapon.versatile) && hasFeature(attacker,"Great Weapon Fighting");
    const raw = rollDice(weapon.damage,{doubleDice:critical,random,label:"Damage",rerollLow:greatWeapon ? 2 : 0});
    let totalDamage = raw.total;
    let breakdown = raw.breakdown;
    const extraTypes = [];
    if (options.loreholdStrike) {
      const radiant=rollDice('1d8',{doubleDice:critical,random,label:'Lessons of the Past · Warrior'});
      extraTypes.push({type:'radiant',amount:radiant.total});
      breakdown+=" + "+radiant.breakdown+" radiant";
    }
    if (storm) {
      extraTypes.push({type:storm.type,amount:storm.amount});
      breakdown += " + "+storm.breakdown;
    }
    if (options.stormExtra) {
      const extra=rollDice(3*options.stormExtra+"d6",{doubleDice:critical,random,label:"Stormcharged"});
      extraTypes.push({type:weapon.stormDamageType,amount:extra.total});
      breakdown+=" + "+extra.breakdown;
    }
    if (sapped) {
      totalDamage = Math.max(0,totalDamage-sapped);
      breakdown += " − Strength Drain "+sapped;
    }
    const shift = weapon.spellAttack ? 0 : sizeShift(attacker);
    if (shift) {
      const die=rollDice("1d4",{doubleDice:critical && shift>0,random,label:shift>0 ? "Enlarged" : "Reduced"});
      totalDamage = shift>0 ? totalDamage+die.total : Math.max(1,totalDamage-die.total);
      breakdown += (shift>0 ? " + Enlarged " : " − Reduced ")+die.total;
    }
    const giantStrength = usesStrength(attacker,weapon) ? wondrousBoost(attacker,'str') : 0;
    if (giantStrength) {
      totalDamage += giantStrength;
      breakdown += " + Giant Strength "+giantStrength;
    }
    for (const rider of [...weaponDamageRiders(attacker,weapon), ...wondrousRiders(attacker,weapon,target), ...specialRiders(attacker,weapon)]) {
      if (roll.kept < (rider.natural ?? 1) || !diceTerms(rider.formula)) continue;
      const extra = rollDice(rider.formula,{doubleDice:critical,random,label:weapon.name+" · extra damage"});
      if (rider.type && rider.type !== weapon.type) extraTypes.push({type:rider.type,amount:extra.total});
      else totalDamage += extra.total;
      breakdown += " + "+extra.breakdown+(rider.type ? " "+rider.type : "");
      if (rider.tempHp) attacker.tempHp = Math.max(attacker.tempHp ?? 0, rider.tempHp);
      if (rider.knockdown && !target.prone && !savingThrow(target,'str',{battle,random,dc:rider.knockdown,map:options.map}).saved) {
        target.prone = true;
        log(battle,target.name+' is knocked down by '+weapon.name+'.');
      }
    }
    const rider = options.maneuver !== "precision" && weaponManeuvers(attacker).find(({id})=>id===options.maneuver);
    if (options.reactionManeuver) {
      const extra = rollDice("1d"+superiorityFaces(attacker),{doubleDice:critical,random,label:options.reactionManeuver});
      totalDamage += extra.total;
      breakdown += " + "+options.reactionManeuver+" "+extra.breakdown;
    }
    if (rider) {
      const extra = rollDice("1d"+superiorityFaces(attacker),{doubleDice:critical,random,label:rider.name});
      attacker.resources["superiority-dice"].current -= 1;
      totalDamage += extra.total;
      breakdown += " + "+rider.name+" "+extra.breakdown;
    }
    const dueling = duelingBonus(attacker,weapon,ranged);
    if (dueling) {
      totalDamage += dueling;
      breakdown += " + Dueling "+dueling;
    }
    const thrownStyle = thrownBonus(attacker,weapon,ranged);
    if (thrownStyle) {
      totalDamage += thrownStyle;
      breakdown += " + Thrown Weapon Fighting "+thrownStyle;
    }
    const power = powerAttack(attacker,weapon);
    if (power) {
      totalDamage += 10;
      breakdown += " + "+power+" 10";
    }
    const sneakStatus=sneakAttackStatus(battle,attacker,target,weapon,options,mode);
    if (!weapon.spellAttack && hasClassTrait(attacker,"Colossus Slayer") && target.hp < target.maxHp &&
        attacker.colossusTurn !== sneakStatus.turnKey) {
      attacker.colossusTurn=sneakStatus.turnKey;
      const extra=rollDice("1d8",{doubleDice:critical,random,label:"Colossus Slayer"});
      totalDamage+=extra.total;
      breakdown+=" + Colossus Slayer "+extra.breakdown;
    }
    for (const extraRider of [...subclassStrikes(battle,attacker,weapon),...monsterStrikes(battle,attacker,target,weapon,mode)]) {
      const extra=rollDice(extraRider.formula,{doubleDice:critical,random,label:extraRider.label});
      if (extraRider.type && extraRider.type!==weapon.type) extraTypes.push({type:extraRider.type,amount:extra.total});
      else totalDamage+=extra.total;
      breakdown+=" + "+extraRider.label+" "+extra.breakdown;
    }
    if (sneakStatus.eligible) {
      const sneak = rollDice(sneakStatus.dice+"d6",{doubleDice:critical,random,label:"Sneak Attack"});
      totalDamage += sneak.total;
      breakdown += " + Sneak Attack "+sneak.breakdown;
      attacker.sneakTurn = sneakStatus.turnKey;
      log(battle,attacker.name+" adds Sneak Attack"+(sneakStatus.allyNearby ? " — an ally is within 5 ft of "+target.name : sneakStatus.rakish ? " with Rakish Audacity" : " with advantage")+".");
    }else if(sneakStatus.dice)log(battle,'Sneak Attack not applied: '+sneakStatus.reason);
    if (!ranged && !weapon.spellAttack) {
      if (attacker.bladesong && hasClassTrait(attacker,"Song of Victory")) {
        const bonus = Math.max(1,attacker.ability.int ?? 0);
        totalDamage += bonus;
        breakdown += " + Song of Victory "+bonus;
      }
      const turnKey = (battle.combatId ?? "")+"|"+battle.round;
      if (astralBodyActive(attacker) && isAstralArm(weapon) && !options.reaction && canTakeTurn(battle,attacker) &&
          attacker.astralEmpoweredTurn !== turnKey && attacker.classRules?.martialDie) {
        attacker.astralEmpoweredTurn = turnKey;
        const extra = rollDice("1d"+attacker.classRules.martialDie,{doubleDice:critical,random,label:"Empowered Arms"});
        totalDamage += extra.total;
        breakdown += " + Empowered Arms "+extra.breakdown;
      }
      const brutal = critical ? brutalCriticalDice(attacker) : 0;
      if (brutal && weaponDieFaces(weapon.damage)) {
        const extra = rollDice(brutal+"d"+weaponDieFaces(weapon.damage),{random,label:"Brutal Critical"});
        totalDamage += extra.total;
        breakdown += " + Brutal Critical "+extra.breakdown;
      }
      const rageBonus = rageMark && usesStrength(attacker,weapon) ? rageDamageBonus(attacker) : 0;
      if (rageBonus) {
        totalDamage += rageBonus;
        breakdown += " + Rage "+rageBonus;
      }
    }
    if (thinned(attacker)) {
      totalDamage=Math.floor(totalDamage/2);
      breakdown+=" · thinned swarm, halved";
    }
    // Ray of Enfeeblement: blows that rely on Strength land at half.
    if (condition(attacker,'Enfeebled') && usesStrength(attacker,weapon) && !weapon.normalRange) {
      totalDamage=Math.floor(totalDamage/2);
      for (const part of extraTypes) part.amount=Math.floor(part.amount/2);
      breakdown+=" · enfeebled, halved";
    }
    const damageParts = extraTypes.length ? [{type:weapon.type,amount:totalDamage},...extraTypes] : null;
    if (damageParts) totalDamage = damageParts.reduce((sum,part)=>sum+part.amount,0);
    if (ranged && !weapon.spellAttack && hasFeature(target,"Deflect Missiles") && canReact(target)) {
      const bonus=(target.ability.dex ?? 0)+(target.classRules.levels.Monk ?? 0);
      const reduction = rollDice("1d10"+(bonus>=0 ? "+" : "")+bonus,{random,label:"Deflect Missiles"}).total;
      totalDamage = Math.max(0,totalDamage-reduction);
      target.reactionUsed = true;
      log(battle,target.name+" uses Deflect Missiles, reducing damage by "+reduction+".");
      if(totalDamage===0 && target.freeHand) {
        log(battle,target.name+" can catch the missile if it fits in one hand.");
        if(target.resources?.ki?.current>=1 && target.side==="party") battle.classReaction={kind:"deflect-return",actor:target.id,source:attacker.id,weapon:{damage:weapon.damage,type:weapon.type}};
      }
    } else if (hasFeature(target,"Uncanny Dodge") && canReact(target) && canSee(battle,target,attacker,options.map)) {
      totalDamage = Math.floor(totalDamage/2);
      target.reactionUsed = true;
      log(battle,target.name+" uses Uncanny Dodge to halve the attack’s damage.");
    }
    totalDamage = intercept(battle,attacker,target,totalDamage,random);
    if (damageParts) {
      const rolled = damageParts.reduce((sum,part)=>sum+part.amount,0);
      let cumulative = 0, accounted = 0;
      for (const part of damageParts) {
        cumulative += part.amount;
        const share = rolled ? Math.floor(cumulative*totalDamage/rolled) : 0;
        part.amount = share-accounted;
        accounted = share;
      }
    }
    const seized = grabs(battle,attacker,target,weapon);
    if (seized) totalDamage = 0;
    damage = recordDamage(battle,target,totalDamage,damageParts && !seized ? null : weapon.type,breakdown,critical,random,attacker,
      {damageParts:seized ? null : damageParts,attack:true,meleeAttack:!ranged,nonlethal:attacker.nonlethal && !ranged,magical:weapon.magical || weapon.spellAttack || weapon.unarmed && hasFeature(attacker,"Ki-Empowered Strikes") || hasMagicWeapons(attacker),silvered:weapon.silvered,adamantine:weapon.adamantine,map:options.map});
    if (isMelee(weapon) && !options.reaction && hasFeat(attacker,'Great Weapon Master') && (critical || target.hp===0)) battle.bonusAttack='gwm';
    if (weapon.poisonSave && actorIsUp(target)) {
      const {dc,damage:expression} = weapon.poisonSave;
      const save = savingThrow(target,"con",{battle,dc,map:options.map,damaging:true,random});
      const poison = rollDice(expression,{random,label:weapon.name+" poison"});
      const {scale,note}=saveDamageOutcome(target,"con",save,true);
      log(battle,target.name+" Constitution save "+save.total+" vs DC "+dc+".");
      recordDamage(battle,target,Math.floor(poison.total*scale),"poison",[poison.breakdown,note].filter(Boolean).join(" · "),false,random,attacker,{sameHit:true,map:options.map});
    }
    if (weapon.poisonParalysisDC && actorIsUp(target) &&
        !storedDamageTypes(target.conditionImmune).includes("poisoned")) {
      const dc=weapon.poisonParalysisDC;
      const save=savingThrow(target,"con",{battle,dc,map:options.map,random});
      log(battle,target.name+" Constitution save "+save.total+" vs DC "+dc+".");
      if (!save.saved) {
        for (const effect of target.conditions ?? []) {
          if (effect.name==="Poisoned" && effect.mods?.incapacitated && effect.repeatSave==="con" && effect.dc===dc)
            removeCondition(target,effect);
        }
        addCondition(battle,target,"Poisoned",60,{source:attacker.id,mods:conditionTable.Paralyzed.mods,repeatSave:"con",dc});
      }
    }
    if (disrupts(weapon,target) && actorIsUp(target) && target.hp<=25) {
      if (savingThrow(target,'wis',{battle,dc:15,map:options.map,random}).saved) {
        addCondition(battle,target,'Frightened',12,{source:attacker.id,until:{when:'end',actor:attacker.id,round:battle.round+1}});
      } else {
        log(battle,'The mace unmakes '+target.name+'.');
        applyDamage(battle,target,target.hp+(target.tempHp ?? 0),null,false,random,attacker,{noReaction:true,map:options.map});
      }
    }
    markHit(battle,attacker,target);
    monsterFollowUp(battle,attacker,target,weapon,{map:options.map,random});
    applyAttackRiders(battle,attacker,target,{weapon,ranged,map:options.map},critical,random);
    monsterHit(battle,attacker,target,weapon,{critical,dealt:damage?.damage ?? 0,advantage:mode.advantage && !mode.disadvantage,map:options.map,random});
    heatedBody(battle,attacker,target,weapon,{map:options.map,random});
    freezingHit(battle,attacker,target,ranged,{map:options.map,random});
    vernalbloomHit(battle,attacker,target,weapon,{critical,options,random});
    // A Paladin who hits with a melee weapon may spend a slot on Divine Smite until their next attack or turn end.
    if (!ranged && !weapon.spellAttack && hasClassTrait(attacker,"Divine Smite") && actorIsUp(target)) {
      if (hasClassTrait(attacker,"Improved Divine Smite")) {
        const radiant = rollDice("1d8",{doubleDice:critical,random,label:"Improved Divine Smite"});
        recordDamage(battle,target,radiant.total,"radiant","Improved Divine Smite "+radiant.breakdown,critical,random,attacker,{magical:true,spell:true,sameHit:true});
      }
      if (actorIsUp(target)) attacker.smiteWindow = {target:target.id,critical,round:battle.round,combatId:battle.combatId ?? null};
    }
    if (options.stun && actorIsUp(target) && attacker.resources.ki.current>=1) {
      attacker.resources.ki.current -= 1;
      if(!options.bonusStrike && !options.reaction) battle.kiAction=true;
      const dc = attacker.classRules.kiDC;
      const save = savingThrow(target,"con",{battle,dc,map:options.map,random});
      log(battle,target.name+" Constitution save "+save.total+" vs Ki DC "+dc+".");
      if (!save.saved) addCondition(battle,target,"Stunned",60,{untilTurn:attacker.id,untilRound:battle.round+1});
    }
    if (options.openHand && actorIsUp(target)) {
      if (options.openHand === "reactions") {
        addCondition(battle,target,"Open Hand Technique",12,{
          source:attacker.id,mods:{noReactions:true},until:{when:"end",actor:attacker.id,round:battle.round+1},
        });
      } else {
        const ability=options.openHand==="push"?"str":"dex",dc=attacker.classRules.kiDC;
        const save=savingThrow(target,ability,{battle,dc,map:options.map,random});
        const passed=save.saved;
        log(battle,target.name+" "+ability.toUpperCase()+" save "+save.total+" vs DC "+dc+" · "+(passed?"succeeds.":"fails."));
        if (!passed && options.openHand==="prone" && !resistKnockdown(battle,target)) {target.prone=true;prone=true;}
        else if (!passed && options.map) forcedMove(battle,target,attacker,15,options.map,{random});
      }
    }
    if (retaliation) recordDamage(battle,attacker,retaliation,"cold","Armor of Agathys",false,random,target);
    infusedHitReaction(battle,target,attacker,ranged,options.map,random);
    if (rider && actorIsUp(target) && ["pushing","menacing","goading"].includes(rider.id) &&
        (rider.id !== "pushing" || sizeRank(target) <= sizeRank({creatureSize:"L"}))) {
      const stat = rider.id === "pushing" ? "str" : "wis";
      const dc = maneuverDC(attacker);
      const save = savingThrow(target,stat,{battle,dc,map:options.map,random,frighten:rider.id==='menacing'});
      const passed = save.saved;
      log(battle,target.name+" "+stat.toUpperCase()+" save "+save.total+" vs DC "+dc+" · "+(passed?"succeeds.":"fails."));
      if (!passed) {
        if (rider.id === "pushing" && options.map) forcedMove(battle,target,attacker,15,options.map,{random});
        else if (rider.id !== "pushing") {
          const menacing = rider.id === "menacing";
          addCondition(battle,target,menacing?"Frightened":"Goaded",12,{
            source:attacker.id,until:{when:"end",actor:attacker.id,round:battle.round+1},
            statusOnly:true,...(menacing ? {menacing:true} : {goading:true}),
          });
        }
      }
    }
    const tripDC = rider?.id === "trip" && sizeRank(target) <= sizeRank({creatureSize:"L"}) ? maneuverDC(attacker) : null;
    if ((weapon.proneDC || tripDC) && actorIsUp(target)) {
      const dc = Math.max(weapon.proneDC ?? 0,tripDC ?? 0);
      const save = savingThrow(target,"str",{battle,dc,map:options.map,random});
      if (!save.saved && !resistKnockdown(battle,target)) {
        prone = true;
        target.prone = true;
      }
      log(battle, target.name + " Strength save " + save.total + " vs DC " + dc + (target.prone ? " · prone." : "."));
    }
  }
  recordAction(battle,attacker,{
    action:weapon.name, target:targetLabel, roll:roll.breakdown, total:roll.total,blocked:!hit && armorClass(target,battle)>=16,
    outcome:critical ? "Critical hit" : hit ? "Hit" : storm ? "Miss · Devastating Blasts" : "Miss", damage, type:!hit && storm ? storm.type : weapon.type, prone, reaction:options.reaction,
  });
  if (!hit && !diverted) monsterMiss(battle,attacker,target,weapon,{map:options.map,random});
  if (!hit && !ranged && !diverted) considerRiposte(battle,target,attacker,options.map,random);
  return {roll, hit, critical};
}

const spellEffects = nativeSpellDefinitions;

export const breathTypes = ["acid","cold","fire","lightning","poison"];
export const supportedSpell = (key,rules) => customSpellEffect(key,rules) ?? (Object.hasOwn(spellEffects,String(key).split('|').at(-1)) ? spellEffects[String(key).split('|').at(-1)] : undefined);
export function spellHasAutomation(spell,rules) {
  if (spell.customUse || spell.castUsage?.ritual) return false;
  const key=spell.reference || (spell.source ? spell.source.toLowerCase()+'|'+ruleKey(spell.name) : spell.key || ruleKey(spell.name));
  const edition=spell.edition ?? (spell.source==='XPHB'?'2024':'2014');
  const effect=supportedSpell(key,rules),definition=effect?.definition;
  if (!effect || (definition?.level ?? effect.level ?? 0)!==(spell.level ?? 0)) return false;
  return effect.custom ? definition.edition===edition : edition==='2014';
}
export const spellTargetCount = (effect,casterLevel,rank) => effect.custom ? scaledTargets(effect.definition,casterLevel,rank) : effect.moreTargets ? 1+Math.max(0,rank-effect.level) :
  effect.missiles ? 2+rank : effect.beams ? 1+[5,11,17].filter((limit) => casterLevel >= limit).length : effect.aid ? 3 : 1;

export function breakInvisibility(battle,actor) {
  removeCondition(actor,condition(actor,"Hidden"));
  const effect = condition(actor,"Invisible");
  if (!effect) return;
  removeCondition(actor,effect);
  const caster = battle.actors.find(({id}) => id === effect.concentration);
  if (caster && !battle.actors.some((entry) => entry.conditions?.some((other) =>
      other.name === "Invisible" && other.concentration === caster.id))) endConcentration(battle,caster);
}

export const slotRank = value => value==null || value==="" ? 0 : Number(String(value).split(':').at(-1));

function castingPool(caster,slotLevel,slotPool) {
  const pact=caster.resources?.pactMagic;
  if(slotPool==="pact") return pact?.slotLevel===slotLevel ? pact : undefined;
  if(slotPool==="spellcasting") return caster.slots[slotLevel];
  if(!(caster.slots[slotLevel]?.current>0) && pact?.slotLevel===slotLevel) return pact;
  return caster.slots[slotLevel];
}

export function checkCast(battle,caster,level,slotLevel,timing,usage,slotPool,{falling=false}={}) {
  if (condition(caster,'Gaseous Form')) error('Gaseous Form can’t cast spells.');
  if (modsOf(caster).banished) error(caster.name+' is on another plane.');
  if (!usage?.itemPower && modsOf(caster).noSpells) error(caster.name+' can’t cast spells right now.');
  if (caster.antimagic) error(caster.name+' is inside an Antimagic Field.');
  if (!actorIsUp(caster)) error("This token cannot cast at 0 hit points.");
  if (incapacitated(caster)) error("This character is incapacitated.");
  if (!usage?.itemPower && equipmentDisadvantage(caster,'cast')) error("You can’t cast spells in armor or a shield you aren’t trained to use.");
  if (isRaging(caster) && !usage?.itemPower) error("A raging character cannot cast spells or concentrate on them.");
  if (!occupies(caster)) error("Place the caster on the grid first.");
  // A legendary spell is cast between turns and spends legendary points instead.
  if (battle.round && battle.legendaryCast!==caster.id && !usage?.wish) {
    const revised=efaLevel(caster)>0;
    if (revised && level && !usage && battle.cast?.slotSpent && caster.id===currentActor(battle)?.id) {
      error("Only one spell slot can be spent to cast a spell on a turn.");
    }
    if (timing === "reaction") {
      if (battle.movement && !falling || !canReact(caster)) error("This token’s reaction is unavailable.");
    } else {
      assertTurn(battle,caster);
      if (timing === "bonus") {
        // Item powers are not spells: a spent bonus action is the only restriction.
        if (battle.bonusUsed || !revised && !usage?.itemPower && (battle.cast?.level || battle.cast?.bonus || battle.cast?.reaction)) error("This spell’s bonus action is unavailable.");
      } else if (battle.action) error("This token has used its action.");
      if (!revised && timing !== "bonus" && level && battle.cast?.bonus) error("After a bonus-action spell, this action can only cast a cantrip.");
    }
    if (!revised && timing === "reaction" && battle.cast?.bonus && caster.id === currentActor(battle)?.id) {
      error("After a bonus-action spell, another spell on this turn must be a one-action cantrip.");
    }
  }
  if (usage?.resource && !(caster.resources?.[usage.resource]?.current >= (usage.cost ?? 1))) error("This feature’s spell use is expended.");
  if (level && !usage && (!Number.isInteger(slotLevel) || slotLevel < level || !(castingPool(caster,slotLevel,slotPool)?.current > 0))) {
    error("Choose a slot of the spell’s level or higher with a use remaining.");
  }
}

export function spendCast(battle,caster,level,slotLevel,timing,usage,slotPool) {
  if (battle.round && battle.legendaryCast!==caster.id && !usage?.wish) {
    if (timing === "bonus") battle.bonusUsed = true;
    else if (timing === "reaction") caster.reactionUsed = true;
    else battle.action = "cast";
    if (caster.id === currentActor(battle)?.id && !usage?.itemPower) {
      battle.cast = {
        bonus:timing === "bonus" || battle.cast?.bonus,
        reaction:timing === "reaction" || battle.cast?.reaction,
        level:Math.max(level,battle.cast?.level ?? 0),
        slotSpent:Boolean(battle.cast?.slotSpent || level && !usage),
      };
    }
  }
  if (usage?.scroll) {
    const scroll=heldScroll(caster,usage.scroll);
    scroll.quantity=(scroll.quantity??1)-1;
  } else if (usage?.replica) {
    replicaSpellItem(caster,usage.replica).artificerInfusion.charges-=usage.cost;
  } else if (usage?.resource) {
    caster.resources[usage.resource].current -= usage.cost ?? 1;
    if (usage.itemId === "wondrous:ring-of-spell-storing") ringSpent(caster,usage.resource);
    if (usage.resource === "ki" && battle.round && timing === "action") battle.kiAction = true;
  }
  else if (level && !usage) castingPool(caster,slotLevel,slotPool).current -= 1;
}

function requireSpellItem(caster,spell,slotLevel) {
  if (spell.castUsage?.replica) return;
  if (spell.castUsage?.scroll) {
    if (slotLevel!==0 || !heldScroll(caster,spell.castUsage.scroll)) error("That scroll has already been used.");
    return;
  }
  const itemOwner=spell.castUsage?.itemOnly;
  const itemId = spell.castUsage?.itemId;
  if(itemOwner===frostCharges){
    if(slotLevel!==0 || !holdsStaffOfFrost(caster)) error("Hold the Staff of Frost to cast this spell.");
    return;
  }
  if(itemOwner && (slotLevel!==0 || !(itemId ? carriesSpellItem(caster,itemId) :
      itemOwner==='vernalbloom' ? hasVernalbloom(caster) : itemOwner===wandResource ? hasWandOfFear(caster) : hasHestiasFury(caster)))) {
    error("Cast this spell through "+(spell.grantedBy ?? (itemOwner==='vernalbloom' ? vernalbloomName : hestiaName))+".");
  }
}

export function recordSpell(battle,caster,spell,slotLevel,options={}) {
  requireSpellItem(caster,spell,slotLevel);
  battle=turnView(battle,caster);
  if (!spell.reference || spell.edition !== "2014" || spell.customUse) error("Use the table ruling for this custom or revised spell.");
  const longCasting=spell.importedWorkbook && spell.castSeconds>0;
  if (!["action","bonus","reaction"].includes(spell.timing) && !longCasting) error("Resolve the longer casting time at the table.");
  if (longCasting && battle.round) error("This spell requires time outside combat.");
  const shapeReason = wildShapeCastReason(caster,spell);
  if (shapeReason) error(shapeReason);
  const usage = spell.castUsage && slotLevel === 0 ? spell.castUsage : undefined;
  checkCast(battle,caster,spell.level,slotLevel,spell.timing,usage,options.slotPool);
  spendCast(battle,caster,spell.level,slotLevel,spell.timing,usage,options.slotPool);
  if (longCasting) advanceTime(battle,spell.castSeconds);
  breakInvisibility(battle,caster);
  log(battle,caster.name+" casts "+spell.name+(usage ? " using "+(spell.grantedBy ?? "a class feature") :
    spell.level ? " with a level "+slotLevel+" slot" : "")+(options.manual===false ? "." : " · manual effect."));
  recordAction(battle,caster,{action:spell.name,kind:"spell",messages:[battle.log.at(-1)]});
}

export function spellSaveOptions(battle,caster,target,effect,options={},cover=0) {
  const dex = effect.save === "dex";
  return {battle,extra:cover,disadvantage:Boolean(effect.heightened && options.heightenedTarget === target.id),
    advantage:effect.condition === "Charmed" && battle.round > 0 && target.side !== caster.side ||
      dex && target.dodging && actorIsUp(target) && speedOf(target)>0,
    autoFail:(target.hp === 0 || autoFailsSave(target,effect.save)) && ["str","dex"].includes(effect.save)};
}

export function spellcastingScores(caster,spell) {
  const ability = caster.ability?.[spell?.castingAbility];
  // Copies of the Staff of the Woodlands from before items carried bonuses still give their +2.
  const attack = Math.max(gearBonus(caster,'spellAttack'),attunedWondrous(caster,'staff-of-the-woodlands') ? 2 : 0);
  const dc = gearBonus(caster,'spellDC');
  return Number.isFinite(ability)
    ? {spellAbility:ability,spellDC:8+caster.proficiency+ability+dc,spellAttack:caster.proficiency+ability+attack}
    : {spellAbility:caster.spellAbility,spellDC:caster.spellDC+dc || caster.spellDC,spellAttack:caster.spellAttack+attack || caster.spellAttack};
}

function spellSave(battle, caster, target, effect, options, random) {
  if (effect.carefulTargets?.includes(target.id)) return {saved:true};
  const dex = effect.save === "dex";
  const origin=options.coverSource ?? options.delivery ?? caster;
  const cover = dex && !effect.ignoresCover ? coverBonus(battle,options.map,origin,target,options.delivery ? undefined : options.cover,options) : 0;
  const profile = spellSaveOptions(battle,caster,target,effect,options,cover);
  const result = profile.autoFail ? null : savingThrow(target,effect.save,{...profile,dc:caster.spellDC,map:options.map,random,frighten:effect.condition==='Frightened',
    damaging:Boolean(effect.damage || effect.faces)});
  const passed = Boolean(result?.saved);
  log(battle,target.name+" save — "+(result ? result.breakdown+" = "+result.total : "automatic failure")+
    " vs DC "+caster.spellDC+(passed ? ", succeeds." : ", fails."));
  return result;
}

/** Eldritch Invocation riders that trigger when an Eldritch Blast beam hits. */
function eldritchBlastRiders(battle,caster,target,options,random) {
  if (!actorIsUp(target)) return;
  const turnKey = (battle.round ?? 0)+":"+(battle.turn ?? 0);
  let moved = false;
  if (hasFeature(caster,"Repelling Blast") && options.map) {
    moved = forcedMove(battle,target,caster,10,options.map,{mode:"away",random}) > 0;
  }
  // Grasp of Hadar is once per turn; do not stack it with Repelling Blast on the same hit.
  if (!moved && hasFeature(caster,"Grasp of Hadar") && options.map && caster.hadarTurn !== turnKey) {
    caster.hadarTurn = turnKey;
    forcedMove(battle,target,caster,10,options.map,{mode:"toward",random});
  }
  if (hasFeature(caster,"Lance of Lethargy") && caster.lethargyTurn !== turnKey) {
    caster.lethargyTurn = turnKey;
    target.slowedBy = caster.id;
    log(battle,caster.name+" uses Lance of Lethargy: "+target.name+"'s speed drops by 10 ft.");
  }
}

export function seekSpellAttack(battle,caster,result,armor,attempt,random) {
  if (!attempt || attempt.used || result.kept===20 || result.kept!==1 && result.total>=armor ||
      !spendSeekingSpell(battle,caster,log)) return;
  attempt.used = true;
  const old = result.kept;
  const reroll = rollDice("d20",{random,label:"Seeking Spell reroll"}).total;
  const dice = result.dice.rolls.slice();
  dice[dice.indexOf(old)] = reroll;
  result.kept = result.dice.preferHigher ? Math.max(...dice) : Math.min(...dice);
  result.total += result.kept-old;
  result.breakdown += " (Seeking Spell "+old+" → "+reroll+")";
}

function rangedSpellAttack(battle,caster,target,effect,expression,options,random) {
  noteKennelAttack(battle,caster,target);
  const cover=coverBonus(battle,options.map,caster,target,options.cover,options);
  const distance = distanceFt(options.delivery ?? caster,target);
  const mode = attackMode(battle,caster,target,options,!options.delivery,distance);
  mode.advantage ||= hawkAdvantage(battle,caster,target,mode.advantage) || subclassAdvantage(battle,caster,target,true);
  const result = d20(caster.spellAttack,{...mode,actor:caster,random,label:"Spell attack",against:{name:target.name,id:target.id,ac:armorClass(target,battle)+cover}});
  addInspiration(caster,result,random);
  addSpellRollModifiers(caster,result,'attack',random);
  seekSpellAttack(battle,caster,result,armorClass(target,battle)+cover,options.seeking,random);
  if (target.helped?.side === caster.side) delete target.helped;
  breakInvisibility(battle,caster);
  caster.mocked = false;
  const hit = resolveAttackHit(battle,caster,target,result,{cover,map:options.map,spell:true},random);
  endStatuses(target,'onAttacked');
  const critical = hit && criticalLands(target,result.kept === 20 || Boolean(mode.autoCrit));
  log(battle,"Spell attack on "+target.name+" — "+result.breakdown+" = "+result.total+(critical ? ", critical hit." : hit ? ", hit." : ", miss."));
  recordAction(battle,caster,{outcome:critical ? "Critical hit" : hit ? "Hit" : "Miss",roll:result.breakdown,total:result.total});
  if (hit) {
    tryWarEchoes(battle,caster,target,effect.type,options.map,random);
    let damageExpression = expression;
    const savant=savantRollBonus(options.alchemicalSavant,effect.type);
    if (savant) damageExpression+='+'+savant;
    // Agonizing Blast adds the warlock's spellcasting ability modifier to every beam.
    if (effect.beams && hasFeature(caster,"Agonizing Blast") && Number.isFinite(caster.spellAbility)) {
      damageExpression += (caster.spellAbility >= 0 ? "+" : "") + caster.spellAbility;
    }
    // A subclass bonus joins one damage roll of the spell.
    if (options.spellBonus?.left) {
      damageExpression+='+'+options.spellBonus.left;
      options.spellBonus.left=0;
    }
    damageLog(battle,target,damageExpression,effect.type,critical,random,caster,options.empoweredRerolls,{attack:true,map:options.map});
    if (effect.slow && actorIsUp(target)) target.slowedBy = caster.id;
    if (effect.beams) eldritchBlastRiders(battle,caster,target,options,random);
  }
  return hit;
}

export function areaCells(battle, origin, radius, board) {
  const queue = [{...origin,cost:0}];
  const visited = new Set([keyAt(origin.x,origin.y)]);
  const wall = (x,y) => !mapFloor(board,x,y,battle) || battle.terrain[keyAt(x,y)] === "wall";
  for (let i=0;i<queue.length;i++) {
    const {x,y,cost} = queue[i];
    if (cost >= radius) continue;
    for (let dx=-1;dx<=1;dx++) {
      for (let dy=-1;dy<=1;dy++) {
        const col=x+dx, row=y+dy, key=keyAt(col,row);
        if (visited.has(key) || col<0 || row<0 || col>=board.cols || row>=board.rows || wall(col,row)) continue;
        if (crossesMapWall(board,{x,y},{x:col,y:row},battle)) continue;
        if (dx && dy && wall(col,y) && wall(x,row)) continue;
        visited.add(key);
        queue.push({x:col,y:row,cost:cost+5});
      }
    }
  }
  return visited;
}

export function spellCells(battle,caster,square,effect,board,rank = effect.level) {
  square=aimAt(battle,board,caster,square);
  if (!effect.cone) {
    const radius=effect.area+(effect.areaPerSlot ?? 0)*Math.max(0,rank-effect.level);
    return lifted(areaCells(battle,square,radius,board),burstReach(battle,board,square,{shape:'radius',name:effect.name,radius},radius));
  }
  const dx = square.x-caster.x, dy = square.y-caster.y;
  const length = Math.hypot(dx,dy);
  const cells = lifted(new Set(),beamReach(battle,board,caster,square,'cone',effect.cone));
  if (!length) return cells;
  const reach = Math.ceil(effect.cone/5);
  for (let y = Math.max(0,caster.y-reach); y <= Math.min(board.rows-1,caster.y+reach); y++) {
    for (let x = Math.max(0,caster.x-reach); x <= Math.min(board.cols-1,caster.x+reach); x++) {
      const u = x-caster.x, v = y-caster.y;
      const forward = (u*dx+v*dy)/length;
      const side = Math.abs(u*dy-v*dx)/length;
      if (forward > 0 && forward*5 <= effect.cone && side <= forward/2 &&
          mapFloor(board,x,y,battle) && lineClear(battle,caster,{x,y},board)) cells.add(keyAt(x,y));
    }
  }
  return cells;
}

export function fleeFrom(battle,caster,target,board) {
  if (!board || !actorIsUp(target) || !canReact(target)) return;
  target.reactionUsed = true;
  const path = findPath(battle,target,null,null,board,false,{budget:speedOf(target),score:(cell) => distanceFt(cell,caster)});
  if (!path.cost) return;
  battle.movement = {actor:target.id,path:path.path,index:0,passed:[],forced:true};
  log(battle,target.name+" uses its reaction to flee.");
  walkRemaining(battle,target,board);
}

function boltTarget(battle,caster,map) {
  const range = caster.concentration?.boltRange || 30;
  const target = battle.actors.find(({id}) => id === caster.concentration?.bolt);
  return target && occupies(target) && distanceFt(caster,target) <= range && lineClear(battle,caster,target,map) ? target : null;
}

// Melee weapon attack used by Booming Blade–style cantrips: the spell already spent the action.
export function weaponAttackForSpell(battle,attacker,target,weapon,options={},random=Math.random) {
  weapon = weaponProperties(weapon);
  if (!Number.isFinite(weapon.bonus) || !diceTerms(weapon.damage)) error("This cantrip needs a weapon with an attack bonus and damage.");
  if (weapon.normalRange) error("Choose a melee weapon.");
  const distance = distanceFt(attacker,target);
  if (distance > (weapon.reach || 5)) error("The target is out of reach.");
  if (options.cover === "full" || !lineClear(battle,attacker,target,options.map)) error("Full cover blocks the attack.");
  return weaponRoll(battle,attacker,target,weapon,{...options,spellWeapon:true},random);
}

// Mirror Image: chance the attack strikes a duplicate instead of the creature.
function deflectMirrorImage(battle,target,random) {
  const entry = (target.conditions ?? []).find((effect) => (effect.mods?.images ?? effect.images) > 0);
  if (!entry) return false;
  const count = entry.mods?.images ?? entry.images;
  const threshold = count >= 3 ? 6 : count === 2 ? 8 : 11;
  const roll = d20(0,{random,label:"Mirror Image"});
  if (roll.kept < threshold) {log(battle,target.name+"'s mirror image is missed ("+roll.total+" vs "+threshold+").");return false;}
  const next = count - 1;
  if (entry.mods) entry.mods.images = next; else entry.images = next;
  log(battle,"An image of "+target.name+" is destroyed ("+roll.total+").");
  if (next <= 0) removeCondition(target,entry);
  return true;
}

export function checkSpellTethers(battle,map) {
  expireShelters(battle);
  for (const caster of battle.actors) {
    if (caster.concentration?.bolt &&
        (!boltTarget(battle,caster,map) || canTakeTurn(battle,caster) && turnView(battle,caster).action && turnView(battle,caster).action !== "witch-bolt")) {
      endConcentration(battle,caster);
    }
  }
}

export function sustainWitchBolt(battle,caster,map,random = Math.random) {
  battle=turnView(battle,caster);
  const target=boltTarget(battle,caster,map);
  return withActionEvent(battle,caster,{action:"Sustain Witch Bolt",kind:"spell",
    ...spellVisualEvent(customSpellEffect('phb|witch bolt',battle.spellRules)?.definition?.visual??defaultSpellAnimation('witch bolt'),caster,target)},() => resolveWitchBolt(battle,caster,map,random));
}

function resolveWitchBolt(battle,caster,map,random) {
  assertTurn(battle,caster);
  const target = boltTarget(battle,caster,map);
  if (!target || battle.action) error("Witch Bolt’s action is unavailable.");
  battle.action = "witch-bolt";
  log(battle,caster.name+" sustains Witch Bolt on "+target.name+".");
  damageLog(battle,target,caster.concentration?.boltDice||"1d12",caster.concentration?.boltType||"lightning",false,random,caster);
}

export function wakeCreature(battle,actor,target) {
  battle=turnView(battle,actor);
  assertTurn(battle,actor);
  const sleep = condition(target,"Asleep");
  const hypnotic = condition(target,"Hypnotic Pattern");
  if ((!sleep && !hypnotic) || !occupies(target) || distanceFt(actor,target) > 5 || battle.action) error("Choose a sleeping or hypnotized creature within reach and use your action.");
  battle.action = "wake";
  if (sleep) removeCondition(target,sleep);
  if (hypnotic) removeCondition(target,hypnotic);
  log(battle,actor.name+" wakes "+target.name+".");
  recordAction(battle,actor,{action:"Wake "+target.name,kind:"ability"});
}

function areaDamage(battle,caster,source,square,effect,map,dice,random,options={}) {
  const area = spellCells(battle,caster,square,effect,map,options.spellRank);
  const coverSource=effect.cone ? caster : square;
  const roll = rollDice(dice+"d"+effect.faces,{random,selectRerolls:options.empoweredRerolls});
  const bonus=options.spellBonus?.left ?? 0;
  log(battle,effect.name+" damage roll — "+roll.breakdown+(bonus ? " + "+bonus : "")+" = "+(roll.total+bonus)+".");
  const caught=battle.actors.filter((actor) => occupies(actor) && touchesArea(actor,area) &&
      !shelterBlocksPath(battle,map,effect.cone?caster:square,actor,options));
  const spared=options.sculpting ? sculptedFrom(caster,options.sculpting.spell,options.sculpting.rank,caught) : new Set();
  for (const creature of caught) {
    if (spared.has(creature.id)) {
      log(battle,creature.name+" stands untouched, sculpted out of "+effect.name+".");
      continue;
    }
    const save = spellSave(battle,source,creature,effect,{map,coverSource,heightenedTarget:options.heightenedTarget},random);
    const {scale,note} = saveDamageOutcome(creature,effect.save,save,true);
    recordDamage(battle,creature,Math.floor((roll.total+bonus)*scale),effect.type,note || "failed save",false,random,caster,{magical:true,spell:true,spellLevel:effect.level,map});
    if (creature.side === "hostile" && creature.side !== caster.side) joinInitiative(battle,creature,random);
  }
  touchElement(turnRoot(battle),area,effect.type,{sceneKey:map?.key,by:caster.name,random,map});
}

function exhaleBreath(battle,caster,options,random) {
  assertTurn(battle,caster);
  const breath = condition(caster,"Dragon’s Breath");
  const {square,map} = options;
  if (!breath || battle.action) error("The Dragon’s Breath action is unavailable.");
  if (!square || !map || !Number.isInteger(square.x) || !Number.isInteger(square.y) ||
      square.x < 0 || square.y < 0 || square.x >= map.cols || square.y >= map.rows || !distanceFt(caster,square)) {
    error("Choose the direction of the cone.");
  }
  battle.action = "breath";
  const breathName = breath.label ?? "Dragon’s Breath";
  log(battle,caster.name+" exhales "+breath.type+" with "+breathName+".");
  // A pet's own breath is spent until it comes back.
  if (caster.petKind) removeCondition(caster,breath);
  areaDamage(battle,caster,{spellDC:breath.dc},square,{name:breathName,cone:15,save:"dex",faces:6,type:breath.type},map,breath.dice,random);
}

// While a spell (or a lingering spell effect) is resolving, its saves are saves against magic.
let magicDepth=0;
export function withMagic(run) {
  magicDepth++;
  try {return run();} finally {magicDepth--;}
}
export function castSpell(battle,caster,target,spell,slotLevel,options = {},random = Math.random) {
  if (/^wish$/i.test(spell.name) && caster.wishLost) error(caster.name+' can never cast Wish again.');
  if (target && target!==caster && target.antimagic) error(target.name+' is inside an Antimagic Field.');
  return withMagic(()=>duringTimeStop(turnRoot(battle),caster,()=>{
    const strained=caster.wishStrain;
    const result=castSpellNow(battle,caster,target,spell,slotLevel,options,random);
    spellOnSurfaces(battle,caster,spell,slotLevel,options,random);
    // The last charge can take the wand with it.
    if (spell.castUsage?.crumbles && caster.resources?.[spell.castUsage.resource]?.current===0 && Math.floor(random()*20)===0) {
      const {itemId}=spell.castUsage;
      caster.items=caster.items.filter(item=>'wondrous:'+item.wondrous!==itemId);
      caster.spells=caster.spells.filter(entry=>entry.castUsage?.itemId!==itemId);
      caster.rewardsRevision=(caster.rewardsRevision ?? 0)+1;
      log(turnRoot(battle),caster.name+'’s '+spell.grantedBy+' crumbles to ash.');
    }
    if (spell.castUsage?.wish) caster.spells=caster.spells.filter(entry=>entry!==spell && entry.key!==spell.key);
    // The Wish that strains its caster doesn't itself burn; every levelled spell after it does.
    else if (strained) wishStrainDamage(turnRoot(battle),caster,slotLevel,random);
    syncAntimagic(turnRoot(battle));
    return result;
  }));
}
const turnRoot=battle=>viewRoots.get(battle) ?? battle;
/** Fire, lightning and cold reach the floor too, whether or not anybody is standing there. */
function spellOnSurfaces(battle,caster,spell,slotLevel,options,random) {
  const root=turnRoot(battle);
  if(!root.surfaces?.length && !root.spellZones?.length) return;
  strikeFloor(root,caster,spell,slotLevel,options,random);
  // Grease or web laid onto a fire that was already there.
  catchAlight(root,{random,map:options.map});
}
function strikeFloor(root,caster,spell,slotLevel,options,random) {
  const effect=supportedSpell(spell.reference || spell.key,root.spellRules) ?? supportedSpell(spell.name,root.spellRules);
  if(!effect) return;
  const blocks=effect.custom ? effect.definition.effects ?? [] : [];
  const types=new Set([...blocks.flatMap(block=>(block.damage ?? []).map(part=>part.type)),effect.damage?.type,effect.type]
    .filter(type=>['fire','lightning','cold'].includes(type)));
  if(!types.size) return;
  const square=options.square ?? options.guessedSquare ?? options.points?.[0];
  if(!square) return;
  const area=effect.custom ? !['creature','self','target',undefined].includes(effect.definition.shape) : effect.area || effect.cone;
  const cells=!area ? [keyAt(square.x,square.y)] : [...(effect.custom ?
    customSpellCells(effect.definition,caster,square,options.map,{end:options.end,points:options.points}) :
    spellCells(root,caster,square,effect,options.map,slotLevel))];
  for(const type of types) touchElement(root,cells,type,{sceneKey:options.map?.key,by:caster.name,random,map:options.map});
}
function castSpellNow(battle,caster,target,spell,slotLevel,options,random) {
  if (spell.castUsage?.replica) {
    spell={...spell,castUsage:replicaSpellUse(caster,spell,slotLevel)};
    slotLevel=0;
  }
  let passenger, passengerSpot;
  if (spell.stormPower) {
    const config = caster.thundersmith;
    if (!caster.stormforge?.attuned || caster.wildShape || !config?.upgrades.includes(spell.stormPower)) error("Attune a Stormforged Weapon with this upgrade.");
    if (spell.stormPower==="silencer" && slotLevel!==2) error("Silencer requires a 2nd-level spell slot.");
    if (spell.stormPower==="jump") {
      if (slotLevel!==0 || battle.round && !thundermongerReady(caster)) error("Thunder Jump requires a ready Thundermonger charge.");
      if (!options.square || !canSee(battle,caster,options.square,options.map)) error("Choose a destination you can see.");
      if (options.jumpPassenger) {
        passenger=battle.actors.find(actor=>actor.id===options.jumpPassenger && actor!==caster && sameParty(actor,caster) &&
          actorIsUp(actor) && occupies(actor) && distanceFt(actor,caster)<=5 && sizeRank(actor)<=sizeRank(caster));
        if (!passenger) error("Choose an adjacent ally of your size or smaller.");
        const destination={...caster,...options.square};
        const arrived={...battle,actors:battle.actors.map(actor=>actor===caster ? destination : actor)};
        const step=tokenSize(caster);
        const reach=step+tokenSize(passenger);
        for (let y=destination.y-reach; y<destination.y+reach && !passengerSpot; y++) {
          for (let x=destination.x-reach; x<destination.x+reach; x++) {
            const square={...passenger,x,y};
            if (distanceFt(square,destination)<=5 && canStand(arrived,passenger,x,y,options.map)) {passengerSpot={x,y};break;}
          }
        }
        if (!passengerSpot) error("Leave an open space beside the destination for your ally.");
      }
    }
  }
  const shapeReason = spell.key === "exhale dragons breath" && condition(caster,"Dragon’s Breath") ? "" : wildShapeCastReason(caster,spell);
  if (shapeReason) error(shapeReason);
  requireSpellItem(caster,spell,slotLevel);
  if (handsOccupied(caster) && spellNeedsHands(spell) && !hasFeat(caster,'War Caster') && !(options.metamagic === "subtle" && spell.components && !spell.components.m)) error("Dragging occupies your hands. Spells with Somatic or Material components cannot be cast — verbal-only spells still work.");
  battle=turnView(battle,caster);
  const usage = spell.castUsage && slotLevel === 0 ? spell.castUsage : undefined;
  const original = {spellAbility:caster.spellAbility,spellDC:caster.spellDC,spellAttack:caster.spellAttack};
  const ability = caster.ability[spell.castingAbility];
  if (Number.isFinite(ability) && Number.isFinite(caster.proficiency)) {
    caster.spellAbility = ability;
    caster.spellDC = 8+caster.proficiency+ability;
    caster.spellAttack = caster.proficiency+ability;
  }
  if (usage?.dc) caster.spellDC=usage.dc;
  // A gift works for whoever wears it, spellcaster or not.
  if (usage?.itemId?.startsWith('wondrous:')) {
    caster.spellAbility??=0;
    caster.spellDC??=13;
    caster.spellAttack??=5;
  }
  // A scroll brings its own attack bonus; a reader with no casting ability adds nothing of theirs.
  if (usage?.scroll) {
    caster.spellAttack=usage.attack;
    caster.spellAbility??=0;
  }
  const focus=equippedInfusion(caster,'Enhanced Arcane Focus') ?? equippedInfusion(caster,'+1 Wand of the War Mage');
  if (focus && Number.isFinite(caster.spellAttack)) caster.spellAttack+=focus.bonus;
  if (Number.isFinite(caster.spellAttack) && attunedWondrous(caster,'staff-of-the-woodlands')) caster.spellAttack+=2;
  const savant=alchemicalSavant(caster,spell);
  if (savant || focus) options={...options,alchemicalSavant:savant ? {bonus:savant,used:false,efa:Boolean(efaLevel(caster))} : undefined,
    ...(focus ? {ignoreHalfCover:true} : {})};
  try {
    const custom=customSpellEffect(spell.reference ?? spell.key,battle.spellRules);
    const definition=custom?.definition;
    const runtime=custom?.custom?custom:custom?.importedNative?nativeSpellDefinitions[custom.nativeKey]:spellEffects[spell.key];
    const delivery = !options.square && !options.guessedSquare && !options.targets?.some(Boolean) && (definition?.shape === "creature" || !custom?.custom && runtime && !runtime.self && !runtime.area && !runtime.cone && !runtime.teleport)
      ? channelMagicOrigin(battle,caster,target,spell,options.map) : null;
    options = {...options,delivery,...(delivery ? {cover:0} : {})};
    const origin = delivery ?? caster;
    const rank=usage ? usage.rank ?? spell.level : slotLevel;
    const shaped=formRule(definition,options.form);
    const aim=options.square??options.guessedSquare??target;
    const shotFeet=aim&&Number.isFinite(caster.x)&&Number.isFinite(aim.x)?distanceFt(origin,aim):undefined;
    const visual=runtime?.exhale?breathAnimation(condition(caster,"Dragon’s Breath")?.type):
      resolveSpellAnimation(spell.name,shaped,{distanceFt:shotFeet});
    const length=['cone','line','wall'].includes(shaped?.shape)&&shaped.version===2?shaped.length/5:shaped?.shape==='cone'?shaped.radius/5:runtime?.cone?runtime.cone/5:visual?.length;
    const diameter=shaped&&['circle','ring','sphere','movable','aura'].includes(shaped.shape)
      ? Math.max(1,(shaped.radius>0?shaped.radius*2:5)/5)
      : shaped?.shape==='cube' ? Math.max(1,shaped.side/5)
      : runtime?.area&&!custom?.custom?(runtime.area+(runtime.areaPerSlot??0)*Math.max(0,rank-runtime.level))*2/5:undefined;
    const count=runtime?spellTargetCount(runtime,caster.level,rank):1;
    const targets=[...new Set((options.targets??[]).filter(Boolean))].filter(entry=>entry!==target).slice(0,count-1);
    const wallEnd=shaped&&needsEndpoint(shaped)?options.end:undefined;
    const departure = spell.stormPower==="jump" ? {...caster} : null;
    const jumpUses = departure ? caster.resources?.[usage?.resource]?.current : null;
    return withActionEvent(battle,caster,{action:runtime?.exhale?condition(caster,"Dragon’s Breath")?.label ?? "Exhale Dragon’s Breath":spell.name,kind:"spell",target:target?.name,targetActor:target?.id,
      spellLevel:usage || options.ritual ? spell.level : slotLevel,spellReference:spell.reference || spell.key,school:spell.school,
      areaEffect:Boolean(runtime?.area||runtime?.cone||shaped?.shape==='radius'||shaped?.shape==='sphere'),
      ...spellVisualEvent(visual,origin,target,{square:runtime?.self?null:options.square??options.guessedSquare,end:wallEnd,length,diameter,targets}),
      ...(Number.isFinite(shotFeet)?{attackDistance:shotFeet}:{}),
      ...(runtime?.teleport&&visual?.url?{visualDeparture:{x:caster.x,y:caster.y,creatureSize:creatureSize(caster)}}:{})},
      () => {
        const result=withLoreholdSpellRank(caster,spell.level,
          ()=>resolveSpell(battle,caster,target,spell,rank,options,random,usage));
        finishReplicaCast(battle,caster,usage,random);
        markLoreholdCantrip(battle,caster,spell,options);
        if (departure && caster.resources?.[usage?.resource]?.current < jumpUses) {
          if (battle.round) caster.thundermongerSpent=true;
          if (caster.x!==departure.x || caster.y!==departure.y) {
            if (passengerSpot) {
              placeToken(battle,passenger,passengerSpot.x,passengerSpot.y,options.map);
              log(battle,passenger.name+" comes along on Thunder Jump.");
            }
            const nearby=battle.actors.filter(entry=>entry!==caster && actorIsUp(entry) && occupies(entry) &&
              distanceFt(departure,entry)<=10 && !silenceBetween(battle,departure,entry));
            if (nearby.length) {
              const damage=rollDice("3d10",{random,label:"Thunder Jump · departure"});
              for (const entry of nearby) {
                const save=savingThrow(entry,"con",{battle,dc:caster.spellDC,map:options.map,damaging:true,random});
                const {scale,note}=saveDamageOutcome(entry,"con",save,true);
                log(battle,entry.name+" Constitution save "+save.total+" vs DC "+caster.spellDC+".");
                recordDamage(battle,entry,Math.floor(damage.total*scale),
                  "thunder",[damage.breakdown,note].filter(Boolean).join(" · "),false,random,departure,{spell:true,magical:true,map:options.map});
              }
            }
          }
        }
        return result;
      });
  } finally {Object.assign(caster,original);}
}

function resolveSpell(battle,caster,target,spell,slotLevel,options,random,usage) {
  const custom=customSpellEffect(spell.reference ?? spell.key,battle.spellRules);
  if(custom?.custom)return castCustomSpell(battle,caster,target,spell,usage ? 0 : slotLevel,options,random);
  const baseEffect = custom?.importedNative ? nativeSpellDefinitions[custom.nativeKey] : spellEffects[spell.key];
  if (!baseEffect || spell.edition !== "2014" || spell.customUse) error("This spell needs manual adjudication.");
  if (baseEffect.exhale && !options.metamagic) return exhaleBreath(battle,caster,options,random);
  const effect = prepareMetamagic(caster,spell,baseEffect,slotLevel,battle,options.metamagic,options);
  const {level = 0, heal:healing} = effect;
  const spellPath={spellRank:usage?.rank ?? slotLevel};
  const timing = effect.bonus ? "bonus" : "action";
  checkCast(battle,caster,level,slotLevel,timing,usage,options.slotPool);
  const tier = 1 + [5,11,17].filter((threshold) => caster.level >= threshold).length;
  const square = options.square && options.map ? aimAt(battle,options.map,caster,options.square) : options.square;
  if (square!==options.square) options={...options,square};
  const aimed = effect.area || effect.cone || effect.teleport;
  const count = spellTargetCount(effect,caster.level,slotLevel);
  const individual = [target,...(options.targets ?? [])];
  const targets = effect.self ? [caster] : effect.twinned ? [...new Set(individual.filter(Boolean))] : effect.aid || effect.moreTargets ? [...new Set(individual.filter(Boolean))].slice(0,count) :
    effect.beams || effect.missiles ? Array.from({length:count},(_,index) => individual[index] ?? target) : [target];
  if (aimed) {
    if (!square || !options.map || !Number.isInteger(square.x) || !Number.isInteger(square.y) ||
        square.x < 0 || square.y < 0 || square.x >= options.map.cols || square.y >= options.map.rows) {
      error("Choose a square on the map.");
    }
    if (effect.teleport && !canStand(battle,{...caster,onDeck:square.onDeck},square.x,square.y,options.map)) error("Choose an unoccupied destination that fits the caster.");
    if (effect.cone) {
      if (!distanceFt(caster,square)) error("Choose the direction of the cone.");
    } else {
      if (distanceFt(caster,square) > effect.range) error("The selected square is out of range.");
      if (effect.teleport ? !canSee(battle,caster,square,options.map) || shelterBlocksPath(battle,options.map,caster,square,spellPath)
        : !lineClear(battle,caster,square,options.map,spellPath)) {
        error("The spell cannot reach that square.");
      }
    }
  } else {
    if (effect.twinned && targets.length !== 2) error("Choose two different targets for Twinned Spell.");
    if (!targets.length) error("Choose at least one target.");
    for (const creature of targets) {
      validTarget(caster,creature);
      if (effect.humanoid && creature.creatureType && creature.creatureType !== "humanoid") error(creature.name+" is not a humanoid.");
      if ((effect.attack || effect.save || effect.missiles) && charmedBy(caster,creature)) error("This character is charmed by "+creature.name+".");
      const origin = options.delivery ?? caster;
      if (!effect.self && distanceFt(origin,creature) > effect.range) error(creature.name+" is out of range.");
      if (!effect.self && ((!options.delivery && options.cover === "full") || !lineClear(battle,origin,creature,options.map,spellPath))) error("Full cover blocks the spell.");
      if (effect.sight && !canSee(battle,origin,creature,options.map)) error("You must be able to see " + creature.name + ".");
      if (healing && ["undead","construct"].includes(creature.creatureType)) error("This spell cannot heal that target.");
    }
    if (effect.cluster && targets.some((creature) => targets.some((other) => distanceFt(creature,other) > effect.cluster))) {
      error("The targets must be within "+effect.cluster+" ft of each other.");
    }
  }
  if (effect.heightened && aimed) {
    const chosen = battle.actors.find(creature => creature.id === options.heightenedTarget && occupies(creature));
    if (!chosen || !touchesArea(chosen,spellCells(battle,caster,square,effect,options.map,slotLevel))) {
      error("Choose a creature making a save in the spell’s area for Heightened Spell.");
    }
  }
  if (healing && !Number.isFinite(caster.spellAbility)) error("Set the spellcasting ability modifier.");
  if (effect.attack && !Number.isFinite(caster.spellAttack)) error("Set the spell attack bonus.");
  if (effect.save && !Number.isFinite(caster.spellDC)) error("Set the spell save DC.");
  if(effect.objectLight&&target.side!==caster.side)error('Choose a willing creature carrying the object to illuminate.');
  if (effect.breath) {
    if (target.side !== 'party' || caster.side !== 'party' || (target.partyId||'party-1')!==(caster.partyId||'party-1') || !actorIsUp(target) || incapacitated(target)) error("Choose a willing, conscious ally.");
    if (!breathTypes.includes(options.damageType)) error("Choose a damage type for Dragon’s Breath.");
    if (!Number.isFinite(caster.spellDC)) error("Set the spell save DC.");
  }
  spendCast(battle,caster,level,slotLevel,timing,usage,options.slotPool);
  deliverChannelMagic(battle,options.delivery,spell);
  spendMetamagic(battle,caster,options.metamagic,log,slotLevel);
  const rank=usage?.rank ?? slotLevel;
  raiseArcaneWard(battle,caster,spell,rank);
  const added=spellDamageBonus(caster,spell,effect.type);
  options={...options,spellBonus:{left:added},potent:potentCantrip(caster,spell),sculpting:{spell,rank}};
  if (!effect.attack) breakInvisibility(battle,caster);
  if (effect.concentration) startConcentration(battle,caster,spell.name,effect.concentration);
  const destination = aimed ? " at square "+(square.x+1)+", "+(square.y+1) :
    effect.self ? "" : " on "+[...new Set(targets)].map(({name})=>name).join(", ");
  log(battle,caster.name+" casts "+spell.name+destination+(usage ? " · "+(spell.grantedBy ?? "class feature")+"." :
    level ? " · level "+slotLevel+" slot." : "."));
  if (effect.heightened) options = {...options,heightenedTarget:aimed ? options.heightenedTarget : target?.id};
  if (effect.seeking) options = {...options,seeking:{used:false}};
  if (effect.empowered) options = {...options,empoweredRerolls:empoweredRerolls(battle,caster,{used:false},log)};
  if (effect.teleport) {
    caster.x=square.x; caster.y=square.y;
    if (square.onDeck) caster.onDeck=true; else delete caster.onDeck;
    checkSpellTethers(battle,options.map);
  } else if(effect.objectLight){
    const expires=(battle.elapsed??0)+3600;
    for(const actor of battle.actors){
      if(actor.spellLights?.length)actor.spellLights=actor.spellLights.filter(light=>light.caster!==caster.id);
    }
    const dark=darknessTouchesLight(battle,options.map,target,40);
    if(!dark)(target.spellLights??=[]).push({caster:caster.id,bright:20,dim:40,color:'#fbf0d2',expires});
    else log(battle,'The magical darkness dispels Light.');
  } else if(effect.dayLight){
    const cells=[...spellCells(battle,caster,square,effect,options.map,slotLevel)];
    const zone={caster:caster.id,name:'Daylight',sceneKey:options.map.key,square,cells,light:{bright:60,dim:120,color:'#fff1ce'},
      blocksVision:false,concentration:false,expires:(battle.elapsed??0)+3600,lift:areaLift(battle,options.map,square,{shape:'radius'},effect.area)};
    (battle.spellZones??=[]).push(zone);
    settleLightingZone(battle,options.map,zone);
  } else if (effect.zone) {
    const cells = [...spellCells(battle,caster,square,effect,options.map,slotLevel)];
    const zone={caster:caster.id,name:effect.zone,cells,square,rank:slotLevel,sceneKey:options.map?.key,
      lift:areaLift(battle,options.map,square,{shape:'radius'},effect.area ?? effect.cone)};
    (battle.spellZones??=[]).push(zone);
    if(effect.zone==='Darkness')settleLightingZone(battle,options.map,zone);
  } else if (effect.breath) {
    addCondition(battle,target,"Dragon’s Breath",effect.concentration,
      {concentration:caster.id,type:options.damageType,dc:caster.spellDC,dice:3+slotLevel-level});
  } else if (effect.temporary) {
    const amount = effect.retaliation ? slotLevel*5 : rollDice("1d4+"+(4+5*(slotLevel-1)),{random}).total;
    if (!caster.tempHp || !options.keepTemp) {
      caster.tempHp = amount;
      caster.agathys = effect.retaliation ? amount : null;
      caster.tempExpires = (battle.elapsed ?? 0) + 3600;
    }
    log(battle,caster.name+" has "+caster.tempHp+" temporary HP.");
  } else if (effect.aid) {
    for (const creature of targets) {
      const bonus = Math.max(0,5*(slotLevel-1)-(creature.aid ?? 0));
      creature.aid = (creature.aid ?? 0)+bonus;
      creature.maxHp += bonus;
      if (bonus) heal(creature,bonus);
      if (creature.aid === 5*(slotLevel-1)) creature.aidExpires=(battle.elapsed ?? 0)+28800;
      log(battle,creature.name+" gains "+bonus+" current and maximum HP from Aid.");
    }
  } else if (effect.area || effect.cone) {
    if (effect.sleep) {
      const area = spellCells(battle,caster,square,effect,options.map);
      const caught = battle.actors.filter((actor) => occupies(actor) && touchesArea(actor,area) && !shelterBlocksPath(battle,options.map,square,actor,spellPath));
      const roll = rollDice((5+2*(slotLevel-level))+"d8",{random});
      let pool = roll.total;
      log(battle,spell.name+" HP pool — "+roll.breakdown+" = "+pool+".");
      for (const creature of caught.filter((actor) => actorIsUp(actor) && !condition(actor,"Asleep") && !actor.sleepImmune &&
          actor.creatureType !== "undead" && !storedDamageTypes(actor.conditionImmune).includes("charmed")).sort((a,b) => a.hp-b.hp)) {
        if (creature.hp > pool) break;
        pool -= creature.hp;
        addCondition(battle,creature,"Asleep",60);
      }
    } else {
      areaDamage(battle,caster,caster,square,{...effect,name:spell.name},options.map,(effect.dice ?? 8)+slotLevel-level,random,{...options,...spellPath});
    }
  } else if (healing) {
    const modifier = caster.spellAbility + savantRollBonus(options.alchemicalSavant,null,true);
    const amount = rollDice(slotLevel+"d"+effect.faces+(modifier>=0 ? "+" : "")+modifier,{random,label:"Healing"});
    for (const creature of targets) {
      const restored = heal(creature,loreholdHealing(creature,amount.total,random)+healingBonus(caster,rank));
      captureImpact(battle,creature,{amount:restored,healing:true});
      log(battle,creature.name+" regains "+restored+" HP ("+amount.breakdown+").");
    }
    blessedHealer(battle,caster,targets,rank);
    if (slotLevel>0 && !usage) unicornHealing(battle,caster);
  } else if (effect.condition) {
    for (const creature of targets) {
      if (effect.save && spellSave(battle,caster,creature,effect,options,random)?.saved) continue;
      addCondition(battle,creature,effect.condition,effect.duration ?? effect.concentration,
        {source:caster.id,concentration:effect.concentration ? caster.id : null,
          repeatSave:effect.repeat ? effect.save : null,dc:caster.spellDC});
    }
    if (effect.concentration && !battle.actors.some((actor) => actor.conditions?.some((entry) => entry.concentration === caster.id))) {
      endConcentration(battle,caster);
    }
  } else if (effect.missiles) {
    const roll = rollDice("1d4+1",{random,selectRerolls:options.empoweredRerolls});
    // Darts strike together, so group the damage by target.
    for (const creature of new Set(targets)) {
      const darts = targets.filter((entry) => entry === creature).length;
      const bonus=options.spellBonus.left;
      options.spellBonus.left=0;
      recordDamage(battle,creature,darts*roll.total+bonus,effect.type,darts+" darts × "+roll.total+(bonus ? " + "+bonus : ""),false,random,caster);
    }
  } else if (effect.half) {
    const save = condition(target,"Deafened") ? {saved:true} : spellSave(battle,caster,target,effect,options,random);
    const roll = rollDice((effect.dice+slotLevel-level)+"d"+effect.faces,{random,selectRerolls:options.empoweredRerolls});
    const {scale,note} = saveDamageOutcome(target,effect.save,save,true);
    const bonus=options.spellBonus.left;
    recordDamage(battle,target,Math.floor((roll.total+bonus)*scale),effect.type,[roll.breakdown,bonus && "+ "+bonus,note].filter(Boolean).join(" · "),false,random,caster,
      {magical:true,spell:true,spellLevel:level,map:options.map});
    if (effect.flee && !save?.saved) fleeFrom(battle,caster,target,options.map);
  } else if (effect.save) {
    for (const creature of targets) {
      if (effect.mock && condition(creature,"Deafened")) continue;
      const resisted=Boolean(spellSave(battle,caster,creature,effect,options,random)?.saved);
      const expression=tier+"d"+effect.faces+(options.spellBonus.left ? "+"+options.spellBonus.left : "");
      if (resisted && options.potent) {
        const roll=rollDice(expression,{random,selectRerolls:options.empoweredRerolls});
        recordDamage(battle,creature,Math.floor(roll.total/2),effect.type,roll.breakdown+" · Potent Cantrip, half",false,random,caster,{magical:true,spell:true});
      }
      if (!resisted) {
        damageLog(battle,creature,expression,effect.type,false,random,caster,options.empoweredRerolls);
        if (effect.mock && actorIsUp(creature)) creature.mocked = true;
        if (effect.sliver && actorIsUp(creature)) creature.sliver = {caster:caster.id,round:battle.round+1};
      }
    }
  } else {
    if (effect.attack) {
      for (const creature of targets) {
        if (creature.dead) continue;
        const dice = effect.bolt ? slotLevel : effect.beams ? 1 : tier;
        const hit = rangedSpellAttack(battle,caster,creature,effect,dice+"d"+effect.faces,options,random);
        if (effect.bolt && caster.concentration) {
          if (hit && occupies(creature)) {
            caster.concentration.bolt = creature.id;
            battle.action = "witch-bolt";
          } else endConcentration(battle,caster);
        }
      }
    }
  }
}

export function drinkPotion(battle, actor, item, random = Math.random) {
  battle=turnView(battle,actor);
  return withActionEvent(battle,actor,{action:item?.name ?? "Use item",kind:"heal"},() => resolvePotion(battle,actor,item,random));
}

function resolvePotion(battle, actor, item, random) {
  if (battle.round) {
    assertTurn(battle, actor);
    if (battle.action) error("This token has used its action.");
  } else if (!actorIsUp(actor)) error("This token cannot use items at 0 hit points.");
  if (actor.wildShape) error("Your potions are merged into your Wild Shape.");
  if (actor.antimagic) error("A potion is only water inside an Antimagic Field.");
  if (handsOccupied(actor)) error("Dragging occupies your hands. Drop the creature before using items.");
  const drink = item?.drink;
  if (!item || item.quantity <= 0 || !item.formula && !drink) error("Choose an available potion.");
  const amount = item.formula ? rollDice(item.formula, {random}) : null;
  if (battle.round) battle.action = "potion";
  item.quantity -= 1;consumePotionInventory(actor,item);
  if (amount) {
    const restored = heal(actor, amount.total);
    captureImpact(battle,actor,{amount:restored,healing:true});
    log(battle, actor.name + " uses " + item.name + " and regains " + restored + " HP (" + amount.breakdown + ").");
  } else log(battle, actor.name + " drinks " + item.name + ".");
  if (drink) applyDrink(battle, actor, item.name, drink);
}

/** What a potion does besides healing: cures, temporary hit points, and a status that lasts a while. */
function applyDrink(battle, actor, title, drink) {
  for (const name of drink.cure ?? []) {
    const found = condition(actor,name);
    if (found) removeCondition(actor,found);
  }
  if (drink.tempHp) actor.tempHp = Math.max(actor.tempHp ?? 0, drink.tempHp);
  if (drink.seconds) {
    const name = drink.condition ?? title.replace(/^(?:potion|elixir) of /i,'');
    const before = condition(actor,name);
    if (before) removeCondition(actor,before);
    addCondition(battle,actor,name,drink.seconds,{...(drink.mods ? {mods:structuredClone(drink.mods)} : {}),
      ...(drink.scores ? {scores:{...drink.scores}} : {}),potion:true});
  }
  syncStatusHp(actor);
}


// BG3-style Help Up deliberately restores 1 HP rather than stabilizing at zero.
export function helpUp(battle,actor,target,map) {
  battle=turnView(battle,actor);
  if(battle.round) {assertTurn(battle,actor);if(battle.action) error("This token has used its action.");}
  else if(!actorIsUp(actor) || incapacitated(actor)) error("Choose a conscious helper.");
  if (handsOccupied(actor)) error("Dragging occupies your hands. Drop the creature before helping someone up.");
  validTarget(actor,target);
  if(target.side!=='party' || actor.side!=='party' || (target.partyId||'party-1')!==(actor.partyId||'party-1') || target.dead || target.hp!==0) error("Choose a living, unconscious ally.");
  if(distanceFt(actor,target)>5 || !lineClear(battle,actor,target,map)) error("Move within 5 feet of your ally with a clear path.");
  return withActionEvent(battle,actor,{action:"Help Up",kind:"heal",target:target.name,targetActor:target.id},()=>{
    if(battle.round) battle.action="help-up";
    const restored=heal(target,1);target.prone=false;captureImpact(battle,target,{amount:restored,healing:true});
    log(battle,actor.name+" helps "+target.name+" up to 1 HP.");
  });
}

export function throwHealingPotion(battle,actor,target,item,map,random=Math.random) {
  battle=turnView(battle,actor);
  if(battle.round) {assertTurn(battle,actor);if(battle.action) error("This token has used its action.");}
  else if(!actorIsUp(actor) || incapacitated(actor)) error("Choose a conscious thrower.");
  if (actor.wildShape) error("Your potions are merged into your Wild Shape.");
  if (actor.antimagic) error("A potion is only water inside an Antimagic Field.");
  if (handsOccupied(actor)) error("Dragging occupies your hands. Drop the creature before throwing items.");
  validTarget(actor,target);
  if(target.dead) error("Healing cannot revive a dead creature.");
  if(distanceFt(actor,target)>30 || !lineClear(battle,actor,target,map)) error("Choose a target within 30 feet with a clear throwing path.");
  if(!item || !(actor.potions ?? []).includes(item) || item.quantity<=0 || !item.formula) error("Choose an available healing potion.");
  return withActionEvent(battle,actor,{action:"Throw "+item.name,kind:"heal",target:target.name,targetActor:target.id},()=>{
    const amount=rollDice(item.formula,{random});if(battle.round) battle.action="throw-potion";item.quantity--;consumePotionInventory(actor,item);
    const restored=heal(target,amount.total);captureImpact(battle,target,{amount:restored,healing:true});
    log(battle,actor.name+" throws "+item.name+" to "+target.name+", restoring "+restored+" HP ("+amount.breakdown+").");
  });
}


export function spendObjectAction(battle,actor,name){
  battle=turnView(battle,actor);
  if(battle.round){assertTurn(battle,actor);if(battle.action)error("This token has used its action.");battle.action=name;}
  else if(!actorIsUp(actor)||incapacitated(actor))error("Choose a conscious character.");
}
function syncCarriedBody(battle,actor,previousSquare){
  const carried=actor.carrying && battle.actors.find(body=>body.id===actor.carrying);
  if(carried){carried.x=actor.x;carried.y=actor.y;}
  const dragged=actor.dragging && battle.actors.find(body=>body.id===actor.dragging);
  // Dragged bodies stay on the ground one square behind the mover.
  if(dragged && previousSquare && (previousSquare.x!==actor.x || previousSquare.y!==actor.y)){
    dragged.x=previousSquare.x;dragged.y=previousSquare.y;
  }
}

function consumePotionInventory(actor,item){
  const matches=actor.items?.filter(entry=>entry.name.toLowerCase()===item.name.toLowerCase()&&(entry.quantity??1)>0);
  const stored=matches?.find(entry=>entry.delveLoot) ?? matches?.[0];
  if(stored)stored.quantity=Math.max(0,(stored.quantity??1)-1);
}
