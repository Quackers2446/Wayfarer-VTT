import {THROW_RANGE,flasksHeld} from './surfaces.mjs';
import {keyLabel,keyOf} from './keybinds.mjs';
import {EGG_WINS,eggReady,eggsOf,eggWins,petById,petOut,petsOf} from './pets.mjs';
import {maneuverActions} from './maneuvers.mjs';
import {hasFeat,luckLeft} from './feats.mjs';
import {familiarOf} from "./summons.mjs";
import {replicaSpellRanks} from './efa-artificer.mjs';
import {spellSustainActions,meteorsFree,meteorsThrown} from "./spell-sustain.mjs";
import {stormAmmoCount,stormWeaponReason,thundermongerReady} from "./thundersmith-play.mjs";
import {thundermongerDice} from "./thundersmith-rules.mjs";
import {carriesSpellItem} from "./weapon-effects.mjs";
import {frostCharges,hasSpellSlotCapacity,holdsStaffOfFrost} from "./staff-of-frost.mjs";
import {heldScroll,inventoryQuantity} from "./magic-inventory.mjs";
import {hasLongDeathFeature, longDeathResource, reactionManeuvers} from "./class-core.mjs";
import {canQuicken} from "./metamagic.mjs";
import {wildShapeCastReason} from "./wild-shape.mjs";
import {attacksLeft, turnView, canTakeTurn, actorIsUp, canMoveThisTurn, concentrationRemaining, condition, currentActor, distanceFt, escapeOf, exploringMovement, handsOccupied, hasFeature, incapacitated, moveLeft, speedOf, spellNeedsHands, supportedSpell, swingsOf, weaponTurnReason,JUMP_MOVE_COST,jumpReachFt,jumpReason} from "./combat.mjs";
import {thrallsOf} from "./dominate.mjs";
import {classActions} from "./class-actions.mjs";
import {abilityReason} from "./class-abilities.mjs";
import {escape} from "./format.mjs";
import {icon} from "./icons.mjs";
import {equipmentAllowsBladesong,equipmentDisadvantage,equipmentSlotNames} from "./equipment.mjs";
import {cachedSpell, primeSpells, ruleKey, spellByKey} from "./rules-library.mjs";
import {isArmed, reactionSpells, silveryBarbsRef} from "./reactions.mjs";
import {hasVernalbloom, vernalbloomResources, verdantShotMaximum} from "./vernalbloom.mjs";
import {momentumReady, verdantDC} from "./vernalbloom-combat.mjs";

const timingNames={action:"Action",bonus:"Bonus action",free:"Free",move:"Movement",flurry:"Follow-up",reaction:"Reaction",hit:"On hit"};
const schoolNames={A:"Abjuration",C:"Conjuration",D:"Divination",E:"Enchantment",V:"Evocation",I:"Illusion",N:"Necromancy",T:"Transmutation"};
export const hotbarTabs=[["all","All"],["weapon","Weapons"],["spell","Spells"],["scroll","Spell Scrolls"],["feature","Abilities"],["potion","Items"],["common","Common"],["passive","Passives"]];

const spellStyles={
  attack:{symbol:"target",spellRole:"Attack"},
  area:{symbol:"sparkles",spellRole:"Area of effect"},
  healing:{symbol:"heart",spellRole:"Healing"},
  utility:{symbol:"book",spellRole:"Utility"},
};
const ruleAreaShapes=new Set(["circle","cube","cone","line","wall","ring","aura","movable"]);
const catalogAreaTags=new Set(["C","E","H","L","N","Q","R","S","W","Y"]);
const catalogAreaRanges=new Set(["emanation","line","cone","radius","sphere","hemisphere","cube"]);

function ruleSpellStyle(rule) {
  const blocks=rule.effects ?? [];
  if (blocks.some(block=>block.kind==="healing" || block.kind==="revive" || block.cure?.length || block.cureChoice?.length)) return spellStyles.healing;
  if (ruleAreaShapes.has(rule.shape) || blocks.some(block=>block.splash && !block.splash.single ||
      block.status?.exhale || block.status?.strike==="hail")) return spellStyles.area;
  if (rule.attack || rule.weaponAttack || rule.sustain==="flame-blade" || blocks.some(block=>
      block.damage?.length || block.save || block.status?.strike || block.status?.riders?.length ||
      block.status?.markRiders?.length || block.summon?.attacks?.length)) return spellStyles.attack;
  return spellStyles.utility;
}

function spellStyle(data,source,effect) {
  const rule=effect?.definition;
  const matchesEdition=!rule || !data.edition || data.edition===rule.edition;
  if (rule && !rule.nativeKey && matchesEdition) return ruleSpellStyle(rule);
  const native=matchesEdition && effect;
  if (native?.objectLight) return spellStyles.utility;
  if (native?.heal || source?.miscTags?.includes("HL") || /^(lesser|greater) restoration$/i.test(data.name)) return spellStyles.healing;
  if (native?.area || native?.cone || catalogAreaRanges.has(source?.range?.type) ||
      source?.areaTags?.some(tag=>catalogAreaTags.has(tag))) return spellStyles.area;
  if (native?.attack || native?.save || native?.missiles || source?.damageInflict?.length ||
      source?.spellAttack?.length || source?.savingThrow?.length) return spellStyles.attack;
  return spellStyles.utility;
}

function plain(entries) {
  const strings=[];
  const walk=node=>{
    if(typeof node==="string" && !node.startsWith("{@i ")) strings.push(node);
    else if(Array.isArray(node)) node.forEach(walk);
    else if(node && typeof node==="object") walk(node.entries ?? node.items ?? node.entry);
  };
  walk(entries);
  return strings.join(" ").replace(/\{@\w+ ([^}]+)\}/g,(_,body)=>body.split('|')[0]).replace(/\s+/g," ").trim().slice(0,420);
}

function catalogRange(range) {
  if (!range) return "";
  if (range.type === "special") return "Special";
  const distance = range.distance;
  if (!distance) return range.type || "";
  if (distance.type === "self") return "Self";
  if (distance.type === "touch") return "Touch";
  if (distance.type === "sight") return "Sight";
  if (distance.type === "unlimited") return "Unlimited";
  if (Number.isFinite(distance.amount)) return distance.amount + " ft";
  return distance.type || "";
}

function titleCase(value) {
  return String(value || "").replace(/(^|[\s_-])([a-z])/g, (_, gap, letter) => gap.replace("_", " ") + letter.toUpperCase());
}

function castEffect(definition) {
  return definition?.effects?.find((effect) => (effect.trigger ?? "cast") === "cast") ?? definition?.effects?.[0];
}

/** Mechanical hotbar facts for every catalog spell — not full proprietary spell text. */
function spellHotbarFacts(data, source, definition) {
  const stats = [data.level ? "Level " + data.level + " spell" : "Cantrip"];
  const school = schoolNames[source?.school] || (source?.school?.length > 1 ? source.school : "");
  if (school) stats.push(school);
  const rangeFt = Number.isFinite(definition?.range) && definition.range > 0 ? definition.range + " ft"
    : catalogRange(source?.range);
  if (rangeFt) stats.push("Range " + rangeFt);
  if (definition?.shape && !["creature", "target", "self"].includes(definition.shape)) {
    const size = definition.side || definition.radius || definition.length;
    stats.push(titleCase(definition.shape) + (size ? " " + size + " ft" : ""));
  }
  if (definition?.attack) stats.push((definition.attack === "ranged" ? "Ranged" : "Melee") + " spell attack");
  const effect = castEffect(definition);
  if (effect?.save) {
    stats.push(effect.save.toUpperCase() + " save" + (effect.onSave === "half" ? " (half)" : effect.onSave === "none" ? " (negates)" : ""));
  }
  for (const damage of effect?.damage ?? []) {
    if (!damage?.formula) continue;
    stats.push(damage.formula + (damage.scaleWithCaster ? "+" : "") + " " + damage.type);
  }
  if (effect?.repeatDamage) stats.push(effect.repeatDamage.formula + " " + effect.repeatDamage.type + " on a failed repeat save");
  if (effect?.damage?.some((damage) => damage.scaleWithCaster)) stats.push("Scales with level");
  if (definition?.concentration || source?.duration?.some?.((entry) => entry.concentration)) stats.push("Concentration");
  return stats;
}

function spellHotbarDescription(source, definition) {
  const prose = plain(source?.entries);
  if (prose) return prose;
  const effect = castEffect(definition);
  const parts = [];
  if (definition?.attack) parts.push((definition.attack === "ranged" ? "Ranged" : "Melee") + " spell attack");
  if (effect?.save) parts.push(effect.save.toUpperCase() + " saving throw");
  for (const damage of effect?.damage ?? []) {
    if (damage?.formula) parts.push(damage.formula + " " + damage.type + " damage" + (damage.scaleWithCaster ? " (scales)" : ""));
  }
  if (effect?.push?.distance) {
    parts.push((effect.push.mode === "toward" ? "Pull" : "Push") + " " + effect.push.distance + " ft");
  }
  if (definition?.shape && !["creature", "target", "self"].includes(definition.shape)) {
    const size = definition.side || definition.radius || definition.length;
    parts.push(titleCase(definition.shape) + (size ? " " + size + " ft" : ""));
  }
  if (parts.length) return parts.join(" · ");
  const range = catalogRange(source?.range);
  const school = schoolNames[source?.school] || "";
  return [school, range && ("Range " + range)].filter(Boolean).join(" · ")
    || definition?.notes || "Attach your 5etools ZIP in Rooms to load this spell’s full entry.";
}

function resolveSpellSource(data) {
  const catalog = data.reference ? spellByKey(data.reference) : null;
  const archived = cachedSpell(data.reference || catalog || {name: data.name, source: data.source || "PHB"});
  if (archived) return {...(catalog ?? {name: data.name, source: data.source, level: data.level}), ...archived};
  return catalog;
}

function featureText(features,name) {
  for(const feature of features ?? []) {
    if(feature.name===name) return plain(feature.entries);
    if(feature && typeof feature==="object") {
      const found=featureText(feature.entries ?? feature.items,name);
      if(found) return found;
    }
  }
  return "";
}

function symbol(name,kind) {
  if(/heal|second wind|restor|lay on hands|recovery/i.test(name)) return "heart";
  if(/rage|reckless|smite/i.test(name)) return "fist";
  if(/turn undead|font of magic/i.test(name)) return "sparkles";
  if(/dash|wind|move|stand/i.test(name)) return "footprints";
  if(/hide|aim|sight/i.test(name)) return "eye";
  if(/defen|dodge|disengage|bladesong/i.test(name)) return "shield";
  if(/flurry|unarmed|martial|astral arms|ki-fueled/i.test(name)) return "fist";
  if(/fire|flame|burning/i.test(name)) return "flame";
  if(/inspir|help/i.test(name)) return "award";
  return kind==="weapon" ? /bow|dart|thrown|sling|crossbow/i.test(name) ? "bow" : "sword" : kind==="potion" ? "potion" : "sparkles";
}

function baseReason(actor,battle,canAct,anyTurn=false) {
  if(!canAct) return "This character is controlled by another player.";
  if(!actorIsUp(actor)) return "This character is unconscious or defeated.";
  if(incapacitated(actor)) return "This character is incapacitated.";
  if(battle.classReaction || battle.movement) return "Resolve the pending reaction first.";
  if(battle.round && !anyTurn && !canTakeTurn(battle,actor)) return "Wait for this character’s action turn.";
  return "";
}

export function entryReason(actor,battle,entry,canAct=true,map) {
  battle=turnView(battle,actor);
  if(entry.controlZone){const cast=entryReason(actor,battle,{...entry,controlZone:null},canAct,map),control=entryReason(actor,battle,{mode:'common',timing:'bonus',actionId:'control-spell-zone'},canAct,map);return cast&&control?cast:'';}
  if(entry.inspect) return "";
  // Ending concentration is free and may happen on any turn (PHB).
  if(entry.actionId==='end-concentration') {
    if(!canAct) return "This character is controlled by another player.";
    if(!actor.concentration) return "This character is not concentrating.";
    return "";
  }
  if(entry.mode==='dominate') {
    if(!canAct) return "This character is controlled by another player.";
    if(!actorIsUp(actor)) return "This character is unconscious or defeated.";
    if(incapacitated(actor)) return "This character is incapacitated.";
    if(battle.classReaction || battle.movement) return "Resolve the pending reaction first.";
    if(!thrallsOf(battle,actor).some((thrall) => thrall.id === entry.thrallId)) return "That creature is no longer dominated.";
    return "";
  }
  // Jump has its own cost and limits; Move's "any movement left" shortcut must not cover it.
  if(entry.actionId==="jump") return baseReason(actor,battle,canAct) || jumpReason(battle,actor);
  if(entry.mode==='move' && canAct && actorIsUp(actor) && !incapacitated(actor) && !battle.classReaction && !battle.movement && canMoveThisTurn(battle,actor)) return !exploringMovement(battle,actor) && moveLeft(battle,actor)<=0 ? 'No movement remains.' : '';
  const blocked=baseReason(actor,battle,canAct,entry.data?.anyTurn);
  if(blocked) return blocked;
  if(entry.actionId==="hatch") return entry.actionReason;
  if(entry.mode==="move") return battle.round && moveLeft(battle,actor)<=0 ? "No movement remains." : "";
  if(entry.mode==="passive") return entry.resource && !entry.toggled && !(actor.resources?.[entry.resource]?.current>=entry.cost) ? "Not enough "+(actor.resources?.[entry.resource]?.name ?? entry.resource)+" remaining." : "";
  const maneuver=String(entry.actionId??'').startsWith('maneuver:') ? entry.actionId.slice(9) : '';
  if(maneuver) {
    if(entry.timing==="attack") return handsOccupied(actor) ? "Your hands are full." :
      battle.action && battle.action!=="attack" || !attacksLeft(battle,actor) ? "No attacks remain this turn." : "";
    if(maneuver==='talk') return battle.round && battle.action ? "Your action has already been used." : entry.actionReason ?? "";
    if(maneuver.startsWith('ready:') || maneuver==='help') return battle.action ? "Your action has already been used." : "";
    return "";
  }
  if(!battle.round) {
    if(entry.mode==="common" && !["help-up","interact","control-spell-zone","zone-beam","end-concentration","search","investigate","use-feature","jump","hide","sustain-spell","pocket-familiar","recall-familiar","pet","throw-flask"].includes(entry.actionId)) return "No turn budget is needed while exploring.";
    if(entry.mode==="feature" && !entry.data?.outOfCombat) return "Use this class ability during combat.";
  }
  if(entry.mode==="weapon" && stormWeaponReason(actor,entry.data)) return stormWeaponReason(actor,entry.data);
  const bearer=entry.stuckOn && battle.actors.find(other=>other.id===entry.stuckOn);
  if(bearer && distanceFt(actor,bearer)>5) return "Get next to "+bearer.name+" to pull it free.";
  if(entry.mode==="weapon" && battle.round) {
    const reason=weaponTurnReason(battle,actor,entry.data);
    if(reason) return reason;
  } else if(battle.round && entry.timing==="action" && battle.action && !entry.data?.castUsage?.wish && !(entry.mode==="spell" && canQuicken(actor,battle,entry.data,entry.timing))) return "Your action has already been used.";
  if(battle.round && entry.timing==="bonus" && battle.bonusUsed) return "Your bonus action has already been used.";
  if(entry.resource && !actor.resources?.[entry.resource]?.unlimited && !(actor.resources?.[entry.resource]?.current>=entry.cost)) return "Not enough "+(actor.resources?.[entry.resource]?.name ?? entry.resource)+" remaining.";
  if(entry.mode==="feature" && entry.data) {
    const special=abilityReason(actor,battle,entry.data,map);
    if(special) return special;
  }
  if(entry.mode==="feature") {
    if(entry.actionId==="flurry" && !battle.attacksMade) return "Take the Attack action first.";
    if(entry.actionId==="martial-arts" && !battle.martialAttack) return "Attack with an unarmed strike or monk weapon first.";
    if(entry.actionId==="ki-fueled" && !battle.kiAction) return "Spend Ki as part of your action first.";
    if(entry.actionId==="steady-aim" && battle.spent) return "Steady Aim requires that you have not moved.";
    if(entry.actionId==="bladesong" && !equipmentAllowsBladesong(actor)) return "Bladesong requires light or no armor and no shield.";
    if(entry.actionId==="stillness" && !condition(actor,"Charmed") && !condition(actor,"Frightened")) return "You are neither charmed nor frightened.";
    if(entry.actionId==="action-surge" && battle.actionSurged) return "Action Surge has already been used this turn.";
  }
  if(entry.mode==="potion" && actor.wildShape) return "Your potions are merged into your Wild Shape.";
  if(entry.mode==="spell") {
    const spell=entry.data;
    if(!spell.castUsage?.itemPower && equipmentDisadvantage(actor,'cast')) return "This armor or shield requires training to cast spells.";
    const shapeReason=wildShapeCastReason(actor,spell);
    if(shapeReason && spell.key !== "exhale dragons breath") return shapeReason;
    if(spell.prepared===false) return "This spell is not prepared.";
    if(spell.castUsage?.scroll) {
      if(!heldScroll(actor,spell.castUsage.scroll)) return "That scroll has already been used.";
      if(entry.timing==="reaction") return "This reaction scroll requires a table ruling.";
      if(spell.castUsage.identify) {
        if(battle.round) return "Read this scroll outside combat.";
        if(handsOccupied(actor)) return "Free your hands to read the scroll.";
        return actor.items.some(item=>item.unidentified && inventoryQuantity(item)>0) ? "" : "You have no unidentified items.";
      }
    }
    if(spell.castUsage?.itemOnly===frostCharges && !holdsStaffOfFrost(actor)) return "Equip the Staff of Frost to cast this spell.";
    if(spell.castUsage?.itemId && !carriesSpellItem(actor,spell.castUsage.itemId)) return "This spell needs "+spell.grantedBy+".";
    if(!entry.usable && !(entry.manual && spell.importedWorkbook)) return entry.manual ?
      "This spell currently requires a manual ruling. See its rules in your character sheet." :
      "This spell’s effect is not automated yet. See its rules in your character sheet.";
    if(battle.round && spell.castSeconds>0) return "This spell requires time outside combat.";
    if(handsOccupied(actor) && spellNeedsHands(spell)) return "Dragging occupies your hands. Only verbal-only spells can be cast.";
    const revised=actor.classRules?.artificer?.source==='EFA';
    if(!revised && battle.round && entry.timing==="bonus" && !spell.castUsage?.itemPower && (battle.cast?.level || battle.cast?.bonus || battle.cast?.reaction)) return "Another spell has restricted bonus-action casting this turn.";
    if(!revised && battle.round && spell.level>0 && entry.timing!=="bonus" && battle.cast?.bonus) return "After a bonus-action spell, your action can only cast a cantrip.";
    if(spell.stormPower==="jump" && battle.round && !thundermongerReady(actor)) return "Thundermonger has already discharged.";
    if(spell.stormPower==="silencer" && !actor.slots?.[2]?.current && !(actor.resources?.pactMagic?.slotLevel===2 && actor.resources.pactMagic.current)) {
      return "Silencer requires an available 2nd-level spell slot.";
    }
    if(spell.level>0) {
      const usage=spell.castUsage;
      const feature=usage && (usage.atWill || usage.scroll || usage.replica && replicaSpellRanks(actor,spell).length ||
        usage.resource && actor.resources?.[usage.resource]?.current >= (usage.cost ?? 1));
      if (revised && battle.round && battle.cast?.slotSpent && !feature) return "You already spent a spell slot to cast a spell this turn.";
      const ordinary=Object.entries(actor.slots).some(([rank,pool])=>Number(rank)>=spell.level && pool.current>0);
      const pact=actor.resources?.pactMagic;
      if(!feature && (usage?.itemOnly || !ordinary && !(pact?.current>0 && pact.slotLevel>=spell.level))) return "No spell slot or feature use remains for this spell.";
    }
  }
  if(entry.mode==="potion" && handsOccupied(actor)) return "Dragging occupies your hands. Drop the creature first.";
  if(entry.mode==="potion" && !entry.usable) return "This item has no uses left.";
  if(entry.mode==="common" && entry.actionId==="stand" && moveLeft(battle,actor)<speedOf(actor)/2) return "Standing requires half your movement speed.";
  if(entry.actionId==="hide" && condition(actor,"Hidden")) return "This character is already hidden.";
  if(entry.actionId==="hide" && battle.round && battle.action) return "This character has used their action.";
  if(entry.mode==="weapon" && handsOccupied(actor)) return "Dragging occupies your hands. Drop the creature first.";
  if(entry.mode==="weapon" && !entry.usable) return "Complete this weapon’s attack bonus and damage in your sheet.";
  return "";
}

export function buildActionBar(actor,battle,list,{canAct=true,features=[],filter="",map}={}) {
  battle=turnView(battle,actor);
  if(!actor) return [];
  const entries=[{id:"common:move",name:"Move",mode:"move",tab:"common",timing:"move",symbol:"footprints",
    description:"Select a square on the map. Movement is free outside combat; in combat, your path shows the distance and movement remaining."},
    // mode "move" so explore/combat movement gates match Move; actionId still selects jump aiming.
    {id:"common:jump",actionId:"jump",name:"Jump",mode:"move",tab:"common",timing:actor.stepOfTheWind ? "move" : "bonus",instant:false,symbol:"jump",
    description:"Leap up to "+jumpReachFt(actor)+" ft in one arc, over creatures, rough ground and hazards. In combat: "+(actor.stepOfTheWind ? "" : "a bonus action and ")+JUMP_MOVE_COST+" ft of movement; leaving an enemy's reach still provokes. Walls stop you, and some ledges make you fall."}];
  entries.push({id:"common:hide",actionId:"hide",name:"Hide",mode:"common",tab:"common",timing:"action",
    instant:true,symbol:"eye",description:"Beat each observing enemy’s passive Perception. Within 10 ft in their eyeline, you also need at least 30. Hide lasts for 60 ft of travel or 1 in-game minute."});
  const flasks=flasksHeld(actor,battle);
  if(flasks.length)entries.push({id:'common:throw-flask',actionId:'throw-flask',name:'Throw',mode:'common',tab:'potion',timing:'action',instant:false,symbol:'potion',flasks,
    stats:flasks.map(flask=>flask.label+' ×'+flask.quantity),
    description:'Throw something from your pack: oil, fire, acid and the rest. Choose which, then a square within '+THROW_RANGE+' feet.'});
  const staffPowers=new Set(list.filter(entry=>entry.mode==="spell" && entry.data.castUsage?.itemOnly===frostCharges)
    .map(entry=>ruleKey(entry.data.name)));
  for(const [index,entry] of list.entries()) {
    if(entry.mode==="custom") continue;
    const data=entry.data;
    if(entry.mode==="spell" && (data.prepared===false ||
        !data.castUsage && staffPowers.has(ruleKey(data.name)) && !hasSpellSlotCapacity(actor,data.level))) continue;
    const spellEffect=entry.mode==="spell" ? supportedSpell(data.reference || data.key,battle.spellRules) : null;
    const timing=entry.mode==="spell" ? data.timing ?? (spellEffect?.bonus ? "bonus" : "action") : data.bonusAttack ? "bonus" : "action";
    const scroll=data.castUsage?.scroll && heldScroll(actor,data.castUsage.scroll);
    const staffCast=data.castUsage?.itemOnly===frostCharges;
    const itemId=data.castUsage?.itemId ?? data.castUsage?.replica ?? data.castUsage?.scroll ?? (staffCast?frostCharges:null);
    const id=entry.mode+":"+(entry.mode==="spell" ? (data.reference || data.key)+(itemId ? ":"+itemId : "")+(data.label ? ":"+data.label : "") :
      data.name+(data.equipmentId ? ":"+data.equipmentId : "")+(entry.thrown ? ":throw" : ""));
    const source=entry.mode==="spell" ? resolveSpellSource(data) : null;
    const definition=spellEffect?.definition;
    const style=entry.mode==="spell" ? spellStyle(data,source,spellEffect) : {symbol:symbol(data.name,entry.mode)};
    const stats=entry.mode==="weapon" ? [data.damage+(data.type ? " "+data.type : "")+" damage",
      "Attack "+(data.bonus>=0 ? "+" : "")+data.bonus,
      ...(data.equipmentSlot ? [equipmentSlotNames[data.equipmentSlot]] : []),
      ...(data.damageRiders ?? []).map(rider=>"+"+rider.formula+(rider.type ? " "+rider.type : "")+
        (rider.natural ? " on natural "+rider.natural+(rider.natural<20 ? "+" : "") : "")),
      ...(data.stormAmmo ? [stormAmmoCount(actor)+" rounds"] : []),
      data.normalRange ? "Range "+data.normalRange+"/"+(data.longRange || data.normalRange)+" ft" : "Reach "+(data.reach || 5)+" ft"] :
      entry.mode==="potion" ? [...(data.formula ? [data.formula+" healing"] : []),...(entry.thrown ? ["Range 30 ft"] : []),data.quantity+" remaining"] :
      entry.mode==="spell" ? [...spellHotbarFacts(data, source, definition),...(itemId ? [data.grantedBy] : [])] : [];
    if(scroll)stats.push(inventoryQuantity(scroll)+" remaining");
    entries.push({...entry,id,index,name:entry.thrown ? "Throw "+data.name : data.castUsage?.replica || data.label ? entry.name : data.name,tab:scroll ? "scroll" : entry.mode,timing,...style,stats,
      ...(scroll && {quantity:inventoryQuantity(scroll)}),
      description:entry.mode==="spell" ? spellHotbarDescription(source, definition) : entry.mode==="potion" ? entry.thrown ? "Use your action to throw this potion to a creature within 30 feet along a clear path. Consumes one potion and rolls its normal healing." : data.formula ? "Restore hit points with this item." : "Drink it to take on its effect." : "Select this attack, then choose a target on the map.",
      resource:data.castUsage?.resource,cost:data.castUsage?.cost ?? (data.castUsage?.maximum ? 1 : undefined),
      level:data.level ?? 0});
  }
  const toPrime = entries.filter((entry) => entry.mode === "spell" && (entry.data?.reference || entry.data?.name) && !cachedSpell(entry.data.reference)?.entries?.length)
    .map((entry) => {
      const fromCatalog = entry.data.reference && spellByKey(entry.data.reference);
      if (fromCatalog) return fromCatalog;
      const source = String(entry.data.reference || "").split("|")[0]?.toUpperCase() || entry.data.source || "PHB";
      return {name: entry.data.name, source};
    });
  if (toPrime.length) void primeSpells(toPrime);
  entries.push({id:'common:interact',actionId:'interact',name:actor.carrying?'Carrying body':actor.dragging?'Dragging body':'Interact',mode:'common',tab:'common',timing:'free',instant:false,symbol:'hand',description:'Select a body or treasure. Loot, carry, drag, place, drop, throw, or help from one contextual menu.'});
  entries.push({id:'common:search',actionId:'search',name:'Search',mode:'common',tab:'common',timing:'action',instant:true,symbol:'search',description:'Search the room for traps, secrets, hidden creatures, and concealed loot. Always reports what you find — or that nothing stands out.'});
  entries.push({id:'common:investigate',actionId:'investigate',name:'Investigate',mode:'common',tab:'common',timing:'action',instant:false,symbol:'search',description:'Choose a hinted or suspicious feature for a closer look. May require a skill check.'});
  entries.push({id:'common:use-feature',actionId:'use-feature',name:'Use',mode:'common',tab:'common',timing:'action',instant:false,symbol:'hand',description:'Use a revealed mechanism, lever, keyhole, or interactive object. Some uses need a matching item.'});
  for(const zone of battle.spellZones??[])if(zone.custom&&zone.caster===actor.id&&['sphere','movable'].includes(zone.rule.shape)){
    const spell=entries.find(entry=>entry.mode==='spell'&&supportedSpell(entry.data.reference||entry.data.key,battle.spellRules)?.definition?.reference===zone.rule.reference);
    if(spell){spell.controlZone=zone.id;spell.stats=[...(spell.stats??[]),'Active sphere · control with a bonus action'];}
    else entries.push({id:'zone:'+zone.id,actionId:'control-spell-zone',zoneId:zone.id,name:zone.name+' · Control',mode:'common',tab:'spell',timing:'bonus',instant:false,...ruleSpellStyle(zone.rule),description:'Move up to '+zone.rule.move+' ft or ram a creature. Uses a bonus action, without another spell slot.'});
  }
  for(const zone of battle.spellZones??[]){
    if(!zone.custom||zone.caster!==actor.id||!zone.rule?.effects?.some(block=>(block.trigger??'cast')==='beam'))continue;
    entries.push({id:'zone-beam:'+zone.id,actionId:'zone-beam',zoneId:zone.id,name:zone.name+' · Beam',mode:'common',tab:'spell',timing:'action',instant:false,...spellStyles.attack,
      description:'Launch a beam of radiance from the wall at a creature you can see within 60 feet of it. Uses your action; ranged spell attack.'});
  }
  for(const action of classActions(actor,battle)) entries.push({id:"feature:"+action.id,name:action.name,actionId:action.id,mode:"feature",tab:"feature",
    timing:action.timing,resource:action.resource,cost:action.cost,symbol:symbol(action.name,"feature"),data:action,
    description:action.description ?? featureText(features,action.feature),contextual:action.timing==="flurry" || action.roll && action.timing==='free' || action.id==='claim-bolstered-slot',stats:action.timing==="flurry" ? [battle.flurry+" unarmed strikes remaining"] : [],
    instant:action.instant ?? (!action.attack && !action.target && !action.point && !action.area && !action.fields)});
  for(const [id,name,description] of [["dash","Dash","Gain another movement allowance equal to your speed. This uses your action."],
    ["dodge","Dodge","Focus on avoiding attacks until your next turn."],["disengage","Disengage","Avoid opportunity attacks for the rest of this turn."]]) {
    entries.push({id:"common:"+id,actionId:id,name,mode:"common",tab:"common",timing:"action",instant:true,symbol:symbol(name,"common"),description});
  }
  for(const action of maneuverActions(battle,actor,{weapons:list.filter(entry=>entry.mode==="weapon"&&!entry.thrown).map(entry=>entry.data),map})) {
    entries.push({id:"common:maneuver:"+action.id,actionId:"maneuver:"+action.id,name:action.name,mode:"common",tab:"common",timing:action.timing,
      instant:!action.target&&!action.options,options:action.options,aimed:Boolean(action.target),symbol:symbol(action.name,"common"),description:action.description,actionReason:action.reason});
  }
  if(list.some(entry=>entry.mode==="weapon"&&!entry.data.normalRange)) entries.push({id:"passive:nonlethal",actionId:"arm-nonlethal",name:"Knock out",mode:"passive",tab:"passive",timing:"free",instant:true,toggled:Boolean(actor.nonlethal),symbol:"fist",
    description:"When a melee attack would kill a creature, knock it out instead."});
  // Which of your pets walks with you, changed between fights.
  if(!battle.round && !actor.summoner) for(const kind of petsOf(actor)) {
    const out=petOut(actor)===kind, pet=petById(actor,kind);
    entries.push({id:"common:pet:"+kind,actionId:"pet",petKind:out?null:kind,name:(out?"Send home ":"Call ")+pet.short,mode:"common",tab:"common",timing:"free",instant:true,toggled:out,symbol:"heart",
      description:pet.perk+(pet.fights && actor.petDown ? " Too hurt to fight until you rest." : "")});
  }
  if(!battle.round && !actor.summoner) for(const egg of eggsOf(actor)) {
    const ready=eggReady(egg), left=EGG_WINS-eggWins(egg);
    const waiting=ready?"":egg.delveLoot?"Yours once you get out of this delve. It starts warming on your next one.":
      "Hatches after "+left+" more won delve"+(left===1?"":"s")+".";
    entries.push({id:"common:egg:"+egg.instanceId,actionId:"hatch",eggId:egg.instanceId,name:ready?"Hatch egg":"Speckled egg",mode:"common",tab:"common",timing:"free",instant:true,symbol:"heart",
      description:ready?"Draw what comes out of it, name it and choose what it can do.":waiting,actionReason:waiting});
  }
  if(actor.prone) entries.push({id:"common:stand",actionId:"stand",name:"Stand up",mode:"common",tab:"common",timing:"move",instant:true,symbol:"footprints",description:"Stand from prone by spending half your speed."});
  for(const target of battle.actors.filter(target=>target.side===actor.side && target.x!=null && target.y!=null && !target.dead && target.hp===0 && Math.max(Math.abs(target.x-actor.x),Math.abs(target.y-actor.y))<=1)) {
    entries.push({id:"common:help-up:"+target.id,actionId:"help-up",targetId:target.id,name:"Help Up "+target.name,mode:"common",tab:"common",timing:"action",instant:true,symbol:"heart",description:"Use your action to restore this adjacent unconscious ally to 1 HP."});
  }
  for(const target of battle.actors.filter(target=>target.side===actor.side && target.x!=null && target.y!=null && !target.dead && (condition(target,"Asleep")||condition(target,"Hypnotic Pattern")) && Math.max(Math.abs(target.x-actor.x),Math.abs(target.y-actor.y))<=1)) {
    entries.push({id:"common:wake:"+target.id,actionId:"wake",targetId:target.id,name:"Wake "+target.name,mode:"common",tab:"common",timing:"action",instant:true,symbol:"heart",description:"Use your action to shake this adjacent ally awake."});
  }
  if(actor.nimbleEscape && !hasFeature(actor,"Cunning Action")) entries.push({id:"common:bonus-disengage",actionId:"bonus-disengage",name:"Disengage",mode:"common",tab:"common",timing:"bonus",instant:true,symbol:"shield",description:"Use a bonus action to avoid opportunity attacks."});
  if(actor.concentration) {
    const left=concentrationRemaining(battle,actor);
    const rounds=left?.rounds;
    entries.push({id:"common:end-concentration",actionId:"end-concentration",name:"End Concentration",mode:"common",tab:"spell",timing:"free",instant:true,symbol:"sparkles",
      stats:[actor.concentration.name, rounds!=null ? rounds+(rounds===1?" round left":" rounds left") : null].filter(Boolean),
      description:"Drop concentration on "+actor.concentration.name+" (no action required). The spell ends immediately, along with any zones or conditions it maintains."});
  }
  const familiar=familiarOf(battle,actor);
  if(familiar)entries.push({id:"common:familiar",actionId:familiar.pocketed?"recall-familiar":"pocket-familiar",
    name:familiar.pocketed?"Recall Familiar":"Dismiss Familiar",mode:"common",tab:"spell",timing:"action",instant:!familiar.pocketed,
    symbol:"sparkles",description:familiar.pocketed?"Bring back your familiar in an unoccupied space within 30 feet.":"Send your familiar to its pocket dimension."});
  if(actor.familiar && battle.round)entries.push({id:"common:familiar-help",actionId:"familiar-help",name:"Help attack",mode:"common",
    tab:"common",timing:"action",instant:false,symbol:"hand",description:"Distract an adjacent enemy so your ally has advantage on its next attack."});
  const escapeEffect=escapeOf(actor);
  if(escapeEffect && battle.round)entries.push({id:"common:escape",actionId:"escape",name:escapeEffect.extinguish||escapeEffect.name==="Burning"?"Extinguish flames":
    escapeEffect.phantasm?"Investigate illusion":escapeEffect.stuckOn?"Pull weapon free":"Break free",mode:"common",tab:"common",timing:"action",instant:true,symbol:"hand",
    ...(escapeEffect.stuckOn && {stuckOn:escapeEffect.stuckOn}),
    description:escapeEffect.stuckOn?"Use your action next to the shield bearer: a Strength check to get your "+escapeEffect.stuck+" back.":"Use your action to end or attempt to break this effect."});
  if(battle.round && actor.conditions?.some(entry=>entry.stuck && entry.grappler))entries.push({id:"common:let-go",actionId:"let-go",name:"Let go",
    mode:"common",tab:"common",timing:"free",instant:true,symbol:"hand",
    description:"Leave your weapon on the shield and move freely. Pull it free later, or collect it when the bearer drops."});
  const sustain=actor.concentration?.sustain;
  const sustainAction=spellSustainActions[sustain?.mode];
  if(sustainAction && !sustain.equipment?.dropped && !meteorsThrown(battle,sustain) && (sustain.mode!=='heat-metal' || !battle.round || sustain.round!==battle.round || sustain.combat!==battle.combatId))
    entries.push({id:"common:sustain-spell",actionId:"sustain-spell",...sustainAction,mode:"common",tab:"spell",instant:!sustainAction.aim,
      ...(sustain.rule ? ruleSpellStyle(sustain.rule) : spellStyles.attack),description:"Use the active spell without spending another slot.",
      ...(sustain.mode==='meteors' && {timing:meteorsFree(battle,sustain)?'free':'bonus',
        description:sustain.meteors+" meteors circling. Hurl one or two: each bursts for 2d6 fire within 5 ft (Dex save halves)."})});
  if(actor.concentration?.bolt) entries.push({id:"common:witch-bolt",actionId:"witch-bolt",name:"Sustain Witch Bolt",mode:"common",tab:"spell",timing:"action",instant:true,...spellStyles.attack,description:"Deal the sustained damage of your current Witch Bolt without spending another spell slot."});
  for(const thrall of thrallsOf(battle,actor)) {
    const controlled=thrall.dominateControl?.from===actor.id;
    entries.push({id:"dominate:"+thrall.id,actionId:"dominate-command",thrallId:thrall.id,name:"Command "+thrall.name,mode:"dominate",tab:"spell",timing:"free",instant:false,symbol:"sparkles",
      stats:[controlled?"Total control active":"Telepathic link",thrall.dominateOrder?"Order pending":"No standing order"],
      description:"Issue a free telepathic command (Attack, Approach, Flee, Dodge, or Dash). The thrall obeys on its turn. Total control spends your action and lasts until the end of your next turn."});
  }
  if(hasFeature(actor,"Stunning Strike")) entries.push({id:"passive:stunning-strike",actionId:"arm-stun",name:"Stunning Strike",mode:"passive",tab:"feature",timing:"hit",resource:"ki",cost:1,instant:true,toggled:Boolean(actor.stunArmed),symbol:"fist",description:"Toggle Stunning Strike for melee hits, including bonus strikes. Toggling costs nothing; each eligible hit spends 1 Ki to force a Constitution save against being stunned."});
  if(hasLongDeathFeature(actor,"Mastery of Death")) entries.push({id:"passive:mastery-of-death",actionId:"arm-mastery-of-death",name:"Mastery of Death",
    mode:"passive",tab:"feature",timing:"free",instant:true,toggled:actor.masteryOfDeathArmed!==false,symbol:"shield",
    description:"Automatically spend "+(longDeathResource(actor)==="ki" ? "1 Ki" : "1 Focus Point")+" to stay at 1 HP when damage would drop you to 0 HP. Toggle off to save the point."});
  if(hasVernalbloom(actor)) {
    const pool=actor.resources?.[vernalbloomResources.charges];
    entries.push({id:"passive:verdant-shot",actionId:"arm-verdant",name:"Verdant Shot",mode:"passive",tab:"feature",timing:"hit",resource:vernalbloomResources.charges,cost:1,instant:true,toggled:Boolean(actor.verdantArmed),symbol:"sparkles",
      stats:[(pool?.current??0)+" / "+(pool?.maximum??verdantShotMaximum)+" charges","DC "+verdantDC(actor)+" Strength",momentumReady(battle,actor)?"Spring’s Momentum ready (+1d6 radiant)":"Spring’s Momentum: move 10+ ft first"],
      description:"Toggle Verdant Shot for Vernal Bloom. Each hit spends 1 charge (regained 1d3 at dawn): vines and roots erupt and the target makes a Strength save (DC 8 + proficiency + Dexterity) or is Restrained until the end of its next turn; on a success its speed drops by 10 ft until then. Spring’s Momentum is automatic: after you move 10+ feet on your turn, your first Vernal Bloom hit deals an extra 1d6 radiant damage."});
  }
  if(hasFeature(actor,"Deflect Missiles")) entries.push({id:"passive:deflect-hand",actionId:"deflect-hand",name:"Free hand",mode:"passive",tab:"passive",timing:"free",instant:true,toggled:Boolean(actor.freeHand),symbol:"fist",description:"Keep a hand free to catch a missile reduced to zero damage by Deflect Missiles."});
  if(hasFeature(actor,"Cutting Words")) entries.push({id:"passive:cutting-words",actionId:"cutting-words",name:"Cutting Words",mode:"passive",tab:"passive",timing:"reaction",instant:true,toggled:Boolean(actor.cuttingWords),symbol:"award",description:"Toggle automatic Cutting Words reactions. Each use spends one Bardic Inspiration die and your reaction."});
  if(hasFeature(actor,"War Echoes")) entries.push({id:"passive:war-echoes",actionId:"war-echoes",name:"War Echoes",mode:"passive",
    tab:"passive",timing:"reaction",instant:true,toggled:Boolean(actor.warEchoesArmed),symbol:"award",
    description:"Arm War Echoes to react when a visible ally hits a foe. The foe makes a Wisdom save against vulnerability to the attack’s primary damage type."});
  const reactionRules = new Map(reactionSpells(actor,battle.spellRules).map(({rule})=>[rule.reference,rule]));
  for(const rule of reactionRules.values()) {
    const ref=rule.reference,armed=isArmed(actor,ref);
    entries.push({id:"passive:reaction:"+ref,actionId:armed?"disarm-reaction":"arm-reaction",reactionRef:ref,name:rule.name,mode:"passive",tab:"passive",timing:"reaction",instant:true,toggled:armed,...ruleSpellStyle(rule),
      description:ref===silveryBarbsRef ? "Arm to reroll a visible foe’s successful attack, check, or save within 60 feet. Choose the advantage recipient in Checks." :
        "Arm this reaction spell so it fires automatically when its trigger happens."});
  }
  for (const maneuver of reactionManeuvers.filter(({name})=>hasFeature(actor,name))) {
    entries.push({id:"passive:maneuver-"+maneuver.id,actionId:"maneuver-"+maneuver.id,name:maneuver.name,mode:"passive",tab:"passive",
      timing:"reaction",instant:true,toggled:Boolean(actor.maneuverReactions?.[maneuver.id]),symbol:"shield",
      resource:"superiority-dice",cost:1,description:maneuver.description});
  }
  if(hasFeature(actor,"Deflect Energy")) entries.push({id:"passive:deflect-energy",actionId:"deflect-energy",name:"Deflect Energy",mode:"passive",tab:"passive",timing:"reaction",instant:true,toggled:Boolean(actor.deflectEnergyArmed),symbol:"shield",description:"Use your reaction to reduce eligible elemental damage while Astral Body is active."});
  if(hasFeature(actor,"Song of Defense")) entries.push({id:"passive:song-defense",actionId:"song-defense",name:"Song of Defense",mode:"passive",tab:"passive",timing:"reaction",instant:true,toggled:Boolean(actor.songDefenseArmed),symbol:"shield",description:"While Bladesong is active, use your reaction and the smallest slot that can absorb the damage. If none can, use the largest available."});
  if(actor.thundersmith?.level>=3) entries.push({id:"passive:thundermonger",actionId:"arm-thundermonger",
    name:"Thundermonger",mode:"passive",tab:"passive",timing:"hit",instant:true,toggled:actor.thundermongerArmed!==false,symbol:"sparkles",
    description:thundermongerDice(actor.thundersmith.level)+"d6 once before the start of your next turn. Toggle off to save the charge."});
  if(actor.thundersmith?.level>=5) entries.push({id:"passive:devastating-blasts",actionId:"arm-devastating",
    name:"Devastating Blasts",mode:"passive",tab:"passive",timing:"hit",instant:true,toggled:actor.devastatingBlastsArmed!==false,
    symbol:"sparkles",description:"On a miss, spend the Thundermonger charge to deal half its rolled damage."});
  if(hasFeat(actor,'Great Weapon Master') || hasFeat(actor,'Sharpshooter')) entries.push({id:"passive:power-attack",actionId:"arm-power",name:"Power attack",mode:"passive",tab:"passive",timing:"free",instant:true,toggled:Boolean(actor.powerAttackArmed),symbol:"sparkles",
    description:"Great Weapon Master (heavy melee weapons) or Sharpshooter (ranged weapons): take −5 to hit for +10 damage."});
  if(luckLeft(actor)) entries.push({id:"passive:lucky",actionId:"arm-luck",name:"Lucky · "+luckLeft(actor),mode:"passive",tab:"passive",timing:"free",instant:true,toggled:Boolean(actor.luckArmed),symbol:"award",
    description:"Spend a luck point on your next d20 roll: roll an extra die and keep the best. Three per long rest."});
  if(actor.inspiration) entries.push({id:"passive:arm-inspiration",actionId:"arm-inspiration",name:"Use Inspiration",mode:"passive",tab:"passive",timing:"free",instant:true,toggled:Boolean(actor.inspirationArmed),symbol:"award",description:"Add your Bardic Inspiration die to your next supported attack, save, or skill check."});
  entries.push({id:"reference:features",name:"Feature rules",mode:"reference",tab:"passive",timing:"free",symbol:"book",inspect:true,description:"Open your character sheet to read all unlocked features and any choices still to record."});
  const filters=parseHotbarFilters(filter);
  for(const entry of entries) {
    entry.reason=entryReason(actor,battle,entry,canAct,map);
    if(!entry.reason && entry.mode==="spell" && entry.level>0) {
      const slotFilters=filters.filter(part=>part.startsWith("slot:"));
      const pactFilters=filters.filter(part=>part.startsWith("pact:"));
      if(slotFilters.length) {
        const match=slotFilters.find(part=>Number(part.slice(5))===entry.level);
        if(match && !(actor.slots[entry.level]?.current>0)) entry.reason="No level "+entry.level+" spell slots remain. Choose another slot filter.";
      }
      if(!entry.reason && pactFilters.some(part=>Number(part.slice(5))===entry.level) && !(actor.resources?.pactMagic?.current>0)) entry.reason="No Pact Magic slots remain. Choose another slot filter.";
    }
  }
  return entries;
}

export function parseHotbarFilters(filter="") {
  return String(filter || "").split(",").map(part=>part.trim()).filter(Boolean);
}

export function toggleHotbarFilter(current="",id="") {
  if(!id) return "";
  const parts=parseHotbarFilters(current);
  if(/^(slot|pact):/.test(id)) {
    const levels=parts.filter(part=>/^(slot|pact):/.test(part));
    const next=levels.includes(id) ? levels.filter(part=>part!==id) : [...levels,id];
    return next.join(",");
  }
  return parts.length===1 && parts[0]===id ? "" : id;
}

export function filterActionBar(entries,tab="all",filter="",query="") {
  const filters=parseHotbarFilters(filter);
  const levels=new Set(filters.filter(part=>/^(slot|pact):/.test(part)).map(part=>Number(part.slice(part.indexOf(":")+1))).filter(Number.isFinite));
  const exclusive=filters.find(part=>!/^(slot|pact):/.test(part)) || "";
  const needle=String(query || "").trim().toLowerCase();
  return entries.filter(entry=>{
    if(entry.contextual) return false;
    if(tab!=="all" && entry.tab!==tab) return false;
    if(tab==="all" && (entry.tab==="passive" || entry.tab==="scroll" || entry.inspect)) return false;
    if(needle && !entry.name.toLowerCase().includes(needle)) return false;
    if(!filters.length) return true;
    if(levels.size) return entry.mode==="spell" && entry.level>0 && levels.has(entry.level);
    if(exclusive==="action") return entry.timing==="action";
    if(exclusive==="bonus") return entry.timing==="bonus" || entry.timing==="flurry";
    if(exclusive==="move") return entry.timing==="move" || /dash|step of the wind/i.test(entry.name);
    if(exclusive.startsWith("resource:")) return entry.resource===exclusive.slice(9);
    return true;
  });
}

const costQuantity = entry => entry.data?.maxCost ? entry.cost+"–"+entry.data.maxCost : entry.cost;

function costs(entry,actor) {
  const values=[timingNames[entry.timing] ?? entry.timing];
  if(entry.tab==="scroll") values.push("1 scroll");
  else if(entry.resource && entry.cost) values.push(costQuantity(entry)+" "+(actor.resources?.[entry.resource]?.name ?? entry.resource));
  else if(entry.mode==="spell" && entry.level>0) values.push(entry.data.castUsage?.atWill ? "At will" : "Spell slot / feature use");
  return values;
}

const kindLabels={weapon:"Weapon",spell:"Spell",potion:"Item",feature:"Ability",passive:"Passive",
  common:"Action",move:"Movement",dominate:"Dominate",reference:"Reference"};

function pushFact(facts,label,value) {
  if(value==null || value==="") return;
  facts.push([label,String(value)]);
}

/** Structured detail payload for hotbar right-click inspect dialogs. */
export function hotbarDetailModel(entry,actor={},extras={}) {
  if(!entry) return null;
  const data=entry.data ?? {};
  const facts=[];
  pushFact(facts,"Type",kindLabels[entry.mode] ?? titleCase(entry.mode));
  pushFact(facts,"Spell role",entry.spellRole);
  pushFact(facts,"Timing",timingNames[entry.timing] ?? entry.timing);
  if(entry.resource && entry.cost) {
    pushFact(facts,"Cost",costQuantity(entry)+" "+(actor.resources?.[entry.resource]?.name ?? entry.resource));
  }
  if(entry.toggled!=null) pushFact(facts,"Armed",entry.toggled ? "On" : "Off");

  if(entry.mode==="weapon") {
    pushFact(facts,"Attack",(data.bonus>=0 ? "+" : "")+(data.bonus ?? ""));
    pushFact(facts,"Damage",[data.damage,data.type].filter(Boolean).join(" "));
    if(data.normalRange) pushFact(facts,"Range",data.normalRange+"/"+(data.longRange || data.normalRange)+" ft");
    else pushFact(facts,"Reach",(data.reach || 5)+" ft");
    const traits=[data.finesse && "Finesse",data.rangedWeapon && "Ranged",data.monkWeapon && "Monk weapon",
      data.unarmed && "Unarmed",data.spellAttack && "Spell attack"].filter(Boolean);
    if(traits.length) pushFact(facts,"Properties",traits.join(", "));
    if(data.note) pushFact(facts,"Note",data.note);
  } else if(entry.mode==="spell") {
    pushFact(facts,"Level",entry.level ? "Level "+entry.level : "Cantrip");
    if(entry.tab==="scroll") pushFact(facts,"Scrolls left",entry.quantity);
    for(const stat of entry.stats ?? []) {
      if(/^(level \d|cantrip)/i.test(stat)) continue;
      const range=/^Range\s+(.+)$/i.exec(stat);
      if(range){pushFact(facts,"Range",range[1]);continue;}
      if(Object.values(schoolNames).includes(stat)){pushFact(facts,"School",stat);continue;}
      if(/spell attack/i.test(stat)){pushFact(facts,"Attack",stat);continue;}
      if(/\bsave\b/i.test(stat)){pushFact(facts,"Save",stat);continue;}
      if(/concentration/i.test(stat)){pushFact(facts,"Duration","Concentration");continue;}
      if(/scales with level/i.test(stat)){pushFact(facts,"Scaling","Scales with level");continue;}
      if(/\d+d\d|\bdamage\b|\b\w+ (acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)\b/i.test(stat)){
        pushFact(facts,"Damage",stat);continue;
      }
      pushFact(facts,"Detail",stat);
    }
    if(data.castUsage?.atWill) pushFact(facts,"Uses","At will");
    else if(data.castUsage?.resource) pushFact(facts,"Uses",
      (data.castUsage.cost ?? 1)+" "+(actor.resources?.[data.castUsage.resource]?.name ?? data.castUsage.resource));
  } else if(entry.mode==="potion") {
    if(data.formula) pushFact(facts,"Healing",data.formula);
    pushFact(facts,"Quantity",data.quantity);
    if(entry.thrown) pushFact(facts,"Range","30 ft");
  } else if(entry.mode==="feature") {
    if(data.feature) pushFact(facts,"Feature",data.feature);
    if(data.attack) pushFact(facts,"Attack","Makes an attack");
    if(data.target) pushFact(facts,"Target",titleCase(data.target));
    if(data.area) pushFact(facts,"Area",data.area+" ft");
  } else if(entry.mode==="dominate") {
    for(const stat of entry.stats ?? []) pushFact(facts,"Status",stat);
  } else {
    for(const stat of entry.stats ?? []) pushFact(facts,"Detail",stat);
  }

  // Collapse repeated Detail rows into unique values while preserving labeled facts.
  const seen=new Set();
  const compact=[];
  for(const [label,value] of facts) {
    const key=label+"|"+value;
    if(seen.has(key)) continue;
    seen.add(key);
    compact.push([label,value]);
  }

  const spellKey=entry.mode==="spell" ? (data.reference || null) :
    entry.reactionRef || null;
  const featureName=entry.mode==="feature" ? (data.feature || entry.name) :
    entry.mode==="passive" ? (data.feature || entry.name) : null;

  return {
    id:entry.id,
    mode:entry.mode,
    name:entry.name,
    symbol:entry.symbol || "book",
    inspect:Boolean(entry.inspect),
    spellKey,
    featureName,
    subtitle:[kindLabels[entry.mode] ?? titleCase(entry.mode), timingNames[entry.timing] ?? entry.timing]
      .filter(Boolean).join(" · "),
    facts:compact,
    description:entry.description || "",
    entries:extras.entries ?? null,
    reason:entry.reason || "",
  };
}

function unavailableLabel(reason) {
  if (/inventory|not equipped|free hand|hands|both hands/i.test(reason)) return 'Gear needed';
  if (/attack bonus|damage in your sheet/i.test(reason)) return 'Sheet incomplete';
  if (/slots? remain/i.test(reason)) return 'No slots';
  if (/wait for.*turn/i.test(reason)) return 'Wait your turn';
  if (/already been used|no attacks remain/i.test(reason)) return 'Already used';
  if (/will not listen|hear you|within 30 feet/i.test(reason)) return 'No listener';
  return 'Unavailable';
}

export function renderActionTile(entry,actor,selected,shortcut) {
  // Your own key is what the tile shows; its number only while that number still does the same thing.
  const own=keyOf('action:'+entry.id),shown=own ? keyLabel(own) : shortcut;
  const cost=costs(entry,actor),id="hotbar-tip-"+(shortcut ?? entry.id.replace(/[^a-z\d]/gi,'-'));
  return `<button type="button" id="${escape('hotbar-tile-'+entry.id)}" class="hotbar-tile tone-${entry.mode}${entry.reason ? " unavailable" : ""}${entry.contextual ? " contextual" : ""}"
    data-play="hotbar-select" data-id="${escape(entry.id)}"${entry.spellRole ? ' data-spell-role="'+escape(entry.spellRole)+'"' : ''}${shortcut!=null ? ' data-hotbar-shortcut="'+shortcut+'"' : ''}
    aria-label="${escape(entry.name+' · '+cost.join(' + '))}" aria-pressed="${selected===entry.id || entry.toggled ? 'true' : 'false'}"
    aria-disabled="${Boolean(entry.reason)}" aria-describedby="${escape(id)}">
    ${shown!=null && shown!=='' ? '<kbd>'+escape(String(shown))+'</kbd>' : ''}${entry.cost && entry.resource ? '<span class="hotbar-charge">'+costQuantity(entry)+' '+escape(entry.resource===frostCharges ? 'ch.' : entry.resource==='focus-points' ? 'Focus' : actor.resources[entry.resource]?.name==='Ki' ? 'Ki' : 'use')+'</span>' : entry.tab==='scroll' || entry.mode==='potion' ? '<span class="hotbar-charge">×'+(entry.quantity ?? entry.data.quantity)+'</span>' : entry.mode==='spell' ? '<span class="hotbar-charge">'+(entry.level ? 'L'+entry.level : 'C')+'</span>' : ''}
    <span class="hotbar-glyph">${icon(entry.symbol,27)}</span><span class="hotbar-name">${escape(entry.name.replace(/^Cunning Action · /,''))}</span>
    ${entry.reason ? `<span class="hotbar-cost hotbar-unavailable-reason">${escape(unavailableLabel(entry.reason))}</span>` :
      `<span class="hotbar-cost timing-${entry.timing}"><i></i>${escape(entry.toggled!=null ? entry.toggled ? 'On' : 'Off' : timingNames[entry.timing] ?? entry.timing)}</span>`}
    <span class="hotbar-tooltip" id="${escape(id)}" role="tooltip"><strong>${escape(entry.name)}</strong><span class="hotbar-tooltip-cost">${escape(cost.join(' + '))}</span>
      ${entry.spellRole ? "<span>"+escape(entry.spellRole)+"</span>" : ""}
      ${(entry.stats ?? []).map(stat=>'<span>'+escape(stat)+'</span>').join('')}<span>${escape(entry.description)}</span>
      ${entry.reason ? '<em>'+escape(entry.reason)+'</em>' : '<em>Click to '+(entry.inspect ? 'open your sheet' : entry.instant ? 'use' : 'select')+'.</em>'}</span>
  </button>`;
}

function filterNote(filter,actor) {
  const filters=parseHotbarFilters(filter);if(!filters.length) return "";
  const levels=filters.filter(part=>/^(slot|pact):/.test(part)).map(part=>part.startsWith('pact:') ? 'Pact '+part.slice(5) : 'Level '+part.slice(5));
  if(levels.length) return levels.join(' · ');
  const exclusive=filters[0];
  return exclusive==='bonus' ? 'Bonus' : exclusive==='action' ? 'Action' : exclusive==='move' ? 'Movement' : exclusive.startsWith('resource:') ? actor.resources[exclusive.slice(9)]?.name ?? 'Resource' : exclusive;
}

export function renderActionBar(entries,actor,{tab="all",filter="",query="",selected="",expanded=false,utilitiesOpen=false}={}) {
  const hasScrolls=entries.some(entry=>entry.tab==="scroll");
  if(tab==="scroll" && !hasScrolls)tab="all";
  const shown=filterActionBar(entries,tab,filter,query);
  const followups=entries.filter(entry=>entry.contextual);
  const taken=new Set(entries.map(entry=>keyOf('action:'+entry.id)).filter(Boolean));
  return `<section class="game-hotbar${expanded ? ' expanded' : ''}" aria-label="Character hotbar" data-hotbar-view="${escape([actor.id,tab,filter,query,expanded].join('|'))}">
    <div class="hotbar-toolbar"><nav class="hotbar-tabs" aria-label="Action categories">${hotbarTabs.filter(([id])=>id!=="scroll" || hasScrolls).map(([id,name])=>
      `<button type="button" data-play="hotbar-tab" data-id="${id}" class="hotbar-tab" aria-pressed="${tab===id}">${name}</button>`).join('')}</nav>
    ${filter ? `<div class="hotbar-filter-note"><span>${escape(filterNote(filter,actor))}</span>
      <button type="button" data-play="hotbar-filter" data-id="" aria-label="Clear action filter">${icon('close',13)}</button></div>` : ''}
      <label class="hotbar-search"><span class="sr-only">Search actions</span><input id="hotbar-search" type="search" data-play="hotbar-search" value="${escape(query)}" placeholder="Search" aria-label="Search weapons and spells"></label>
      <button type="button" class="hotbar-tab hotbar-tools" data-play="hotbar-tools" aria-pressed="${utilitiesOpen}" aria-label="Checks and resting">Checks</button>
      <button type="button" class="hotbar-expand hotbar-scroll" data-play="hotbar-scroll" data-id="back" aria-label="Scroll actions left">‹</button>
      <button type="button" class="hotbar-expand hotbar-scroll" data-play="hotbar-scroll" data-id="next" aria-label="Scroll actions right">›</button>
      <button type="button" class="hotbar-expand" data-play="hotbar-expand" aria-label="${expanded ? 'Collapse' : 'Expand'} hotbar" aria-expanded="${expanded}">${icon(expanded ? 'down' : 'plus',15)}</button></div>
    <div class="hotbar-action-row">${followups.length ? '<div class="hotbar-followups"><span>'+ (followups.some(entry=>entry.mode==='feature' && entry.timing==='free') ? 'Follow-up actions' : 'Follow-up strikes')+'</span>'+followups.map(entry=>renderActionTile(entry,actor,selected)).join('')+'</div>' : ''}
      <div class="hotbar-grid" role="group" aria-label="Available actions">${shown.map((entry,index)=>renderActionTile(entry,actor,selected,index<10 && !taken.has(String((index+1)%10)) ? (index+1)%10 : undefined)).join('') ||
      '<p class="hotbar-empty">No actions match. Clear the filter or choose All.</p>'}</div></div>
  </section>`;
}

export function renderActionResources(actor,battle,filter="") {
  battle=turnView(battle,actor);
  if(!actor) return "";
  const active=new Set(parseHotbarFilters(filter));
  const chip=(id,label,tone,used=false)=>`<button type="button" class="hotbar-resource resource-${tone}${used ? ' spent' : ''}" data-play="hotbar-filter" data-id="${escape(id)}" aria-pressed="${active.has(id)}" aria-label="Filter ${escape(label)}"><i></i><span>${escape(label)}</span></button>`;
  const attacks=battle.action==="attack" ? Math.max(0,swingsOf(actor)-battle.attacksMade) : 0;
  return `<div class="hotbar-resources game-class-resources" aria-label="Action economy and resources">
    ${chip('action',battle.round ? battle.action ? attacks ? attacks+' attack'+(attacks===1 ? '' : 's')+' left' : 'Action spent' : 'Action ready' : 'Actions','action',battle.round && Boolean(battle.action) && !attacks)}
    ${chip('bonus',battle.round ? battle.bonusUsed ? 'Bonus spent' : 'Bonus ready' : 'Bonus actions','bonus',battle.round && battle.bonusUsed)}
    ${Object.entries(actor.resources ?? {}).map(([id,pool])=>chip(pool.slotLevel ? 'pact:'+pool.slotLevel : 'resource:'+id,
      pool.unlimited ? pool.name+' · unlimited' : pool.name+' '+pool.current+'/'+pool.maximum,pool.slotLevel ? 'spell' : 'class',!pool.unlimited && pool.current<=0)).join('')}
    ${Object.entries(actor.slots).filter(([,pool])=>pool.maximum>0).map(([rank,pool])=>chip('slot:'+rank,'Level '+rank+' · '+pool.current+'/'+pool.maximum,'spell',pool.current<=0)).join('')}
  </div>`;
}
