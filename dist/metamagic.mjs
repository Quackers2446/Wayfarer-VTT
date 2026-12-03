import {empoweredDiceChoice} from "./inspiration-roll.mjs";
import {hasClassTrait} from "./class-core.mjs";
import {scaledDuration,scaledTargets} from "./spell-scaling.mjs";
import {touchSpellReferences} from "./touch-spells.mjs";

const modes = {
  quickened:{name:"Quickened Spell",cost:2},
  distant:{name:"Distant Spell",cost:1},
  extended:{name:"Extended Spell",cost:1},
  subtle:{name:"Subtle Spell",cost:1},
  heightened:{name:"Heightened Spell",cost:3},
  careful:{name:"Careful Spell",cost:1},
  transmuted:{name:"Transmuted Spell",cost:1},
  twinned:{name:"Twinned Spell",cost:1},
  seeking:{name:"Seeking Spell",cost:2},
  empowered:{name:"Empowered Spell",cost:1},
};

export const transmutableTypes = ["acid","cold","fire","lightning","poison","thunder"];
const touchOrTargetedTwins = new Set([
  "phb|cure wounds","phb|healing word","phb|fire bolt","phb|ray of frost","phb|shocking grasp",
  "phb|chill touch","phb|sacred flame","phb|ray of sickness","phb|hold person","phb|invisibility",
  "phb|haste","phb|fly","phb|polymorph","phb|dominate person","phb|banishment","phb|greater invisibility",
]);
const savingEffects = rule => rule.effects?.some(effect => !effect.trigger && effect.save || effect.trigger === "cast" && effect.save) ?? Boolean(rule.save);
const costOf = (id,rank) => id === "twinned" ? Math.max(1,rank) : modes[id].cost;
const durationOf = (rule,rank) => Number.isFinite(rule.concentration) ? rule.concentration : scaledDuration(rule,rank);
const known = (actor,id) => modes[id] && hasClassTrait(actor,modes[id].name);
const affordable = (actor,id,rank=0) => known(actor,id) && actor.resources?.["sorcery-points"]?.current >= costOf(id,rank);

export function canQuicken(actor,battle,spell,timing) {
  return affordable(actor,"quickened") && spell?.edition === "2014" && timing === "action" &&
    !spell.castUsage?.itemOnly && !battle.bonusUsed && !battle.cast?.level && !battle.cast?.bonus && !battle.cast?.reaction;
}

export function metamagicChoices(actor,spell,rule,rank,battle) {
  if (!spell || spell.edition !== "2014" || !rule || rule.exhale || spell.castUsage?.itemOnly) return [];
  const timing = rule.timing ?? (rule.bonus ? "bonus" : "action");
  const ranged = rule.range >= 5 && !rule.self && !rule.cone && !["self","aura"].includes(rule.shape);
  const available = {
    quickened:canQuicken(actor,battle,spell,timing),
    distant:ranged,
    extended:durationOf(rule,rank) >= 60 && durationOf(rule,rank) < 86400 && !rule.endNextTurn,
    subtle:spell.components && (spell.components.v || spell.components.s),
    seeking:Boolean(rule.attack),
    empowered:Boolean(rule.effects?.some(block=>block.kind!=="healing" && (!block.trigger || block.trigger==="cast") &&
      block.damage?.some(part=>/d\d+/i.test(part.formula))) ?? (rule.type && (rule.faces || rule.missiles))),
    heightened:savingEffects(rule),
    careful:savingEffects(rule) && (rule.shape ? !["self","creature","aura"].includes(rule.shape) : Boolean(rule.area || rule.cone)),
    transmuted:!rule.breath && (transmutableTypes.includes(rule.type) || rule.effects?.some(effect => effect.damage?.some(part=>transmutableTypes.includes(part.type)))),
    twinned:touchOrTargetedTwins.has(spell.reference) && (rule.shape ? rule.shape === "creature" && scaledTargets(rule,actor.level,rank) === 1
      : !rule.self && !rule.area && !rule.cone && (!rule.moreTargets || rank <= rule.level)),
  };
  return Object.entries(available).filter(([id,allowed]) => allowed && affordable(actor,id,rank))
    .map(([id]) => ({id,name:modes[id].name,cost:costOf(id,rank)}));
}

export function prepareMetamagic(actor,spell,rule,rank,battle,id,options={}) {
  const selected=[...new Set([id,options.empoweredExtra&&"empowered",options.seekingExtra&&"seeking"].filter(Boolean))];
  if (!selected.length) return rule;
  const choices=metamagicChoices(actor,spell,rule,rank,battle);
  if (selected.some(mode=>!choices.some(option=>option.id===mode))) {
    throw Error("This spell cannot use that Metamagic option right now.");
  }
  if (selected.reduce((sum,mode)=>sum+costOf(mode,rank),0)>actor.resources["sorcery-points"].current) {
    throw Error("There are not enough sorcery points for these Metamagic options.");
  }
  if (selected.includes("empowered")) rule={...rule,empowered:true};
  if (selected.includes("seeking")) rule={...rule,seeking:true};
  if (!id || id==="empowered" || id==="seeking") return rule;
  if (id === "quickened") return {...rule,bonus:true,timing:"bonus"};
  if (id === "distant") return {...rule,range:touchSpellReferences.has(spell.reference) ? 30 : rule.range*2};
  if (id === "extended") {
    const doubled = seconds => Math.min(86400,seconds*2);
    if (Number.isFinite(rule.concentration)) return {...rule,concentration:doubled(rule.concentration)};
    return {...rule,duration:doubled(durationOf(rule,rank)),scale:{...rule.scale,duration:0},
      ...(rule.effects ? {effects:rule.effects.map(block => block.status?.duration >= 60
        ? {...block,status:{...block.status,duration:doubled(block.status.duration)}} : block)} : {})};
  }
  if (id === "heightened") return {...rule,heightened:true};
  if (id === "careful") {
    const carefulTargets = [...new Set(options.carefulTargets ?? [])];
    if (!carefulTargets.length || carefulTargets.length > Math.max(1,actor.ability.cha ?? 0) ||
        carefulTargets.some(id=>!battle.actors.some(creature=>creature.id === id && !creature.dead && creature.x!=null))) {
      throw Error("Choose living creatures on this map up to your Charisma modifier.");
    }
    return {...rule,carefulTargets};
  }
  if (id === "transmuted") {
    const type = options.transmuteType;
    if (!transmutableTypes.includes(type)) throw Error("Choose the spell’s new damage type.");
    return {...rule,...(transmutableTypes.includes(rule.type) ? {type} : {}),
      ...(rule.effects ? {effects:rule.effects.map(effect=>effect.damage ? {...effect,damage:effect.damage.map(part=>
        transmutableTypes.includes(part.type) ? {...part,type} : part)} : effect)} : {})};
  }
  if (id === "twinned") return {...rule,twinned:true,targets:{...rule.targets,base:2,perSlot:0,perTier:0}};
  return {...rule,subtleWithoutMaterial:!spell.components.m};
}

export function spendMetamagic(battle,caster,id,log,rank=0) {
  if (!id || id === "seeking" || id === "empowered") return;
  const cost = costOf(id,rank);
  caster.resources["sorcery-points"].current -= cost;
  log(battle,caster.name+" uses "+modes[id].name+" ("+cost+" sorcery "+(cost===1?"point":"points")+").");
}


export function spendSeekingSpell(battle,caster,log) {
  const points=caster.resources?.["sorcery-points"];
  if (!(points?.current >= 2)) return false;
  points.current -= 2;
  log(battle,caster.name+" spends 2 sorcery points to reroll the spell attack with Seeking Spell.");
  return true;
}


export function empoweredRerolls(battle,caster,attempt,log) {
  if (!attempt) return;
  return dice => {
    if (attempt.used || !dice.length || !(caster.resources?.["sorcery-points"]?.current > 0)) return [];
    const maximum=Math.min(dice.length,Math.max(1,caster.ability.cha ?? 0));
    const chosen=[...new Set(empoweredDiceChoice(caster,dice,maximum))];
    if (chosen.length>maximum || chosen.some(index=>!Number.isInteger(index) || !dice[index])) throw Error("Choose up to "+maximum+" damage dice.");
    if (chosen.length) {
      attempt.used=true;
      caster.resources["sorcery-points"].current-=1;
      log(battle,caster.name+" rerolls "+chosen.length+" damage "+(chosen.length===1?"die":"dice")+" with Empowered Spell.");
    }
    return chosen;
  };
}
