import {hasClassTrait,levelOf} from "./class-core.mjs";
import {skillAbilities} from "./class-choice-rules.mjs";
import {syncStatusHp} from "./conditions.mjs";
import {forms} from "./wild-shape-forms.mjs";
import {senseKeys} from "./creature-senses.mjs";

const physical = ["str","dex","con"];
const formFields = ["statName","source","tokenArt","creatureType","creatureSize","speed","swimSpeed","flySpeed",
  "strength","dex","ability","saves","resist","immune","vulnerable","conditionImmune","packTactics","ac","maxHp","hp",
  "attacks",...senseKeys,"skillBonuses","swings","maxHpBonusApplied","sleepImmune","beastMultiattack"];

export function eligibleWildShapes(actor,elemental = false) {
  const level = levelOf(actor,"Druid");
  if (!hasClassTrait(actor,"Wild Shape") || level < 2) return [];
  if (elemental && !hasClassTrait(actor,"Elemental Wild Shape")) return [];
  const maxCR = hasClassTrait(actor,"Circle Forms") ? Math.max(1,Math.floor(level/3)) : level >= 8 ? 1 : level >= 4 ? .5 : .25;
  return Object.entries(forms).filter(([,form]) => form.elemental === elemental && (elemental ||
    form.cr <= maxCR && (level >= 4 || !form.stats.swimSpeed) && (level >= 8 || !form.stats.flySpeed)));
}

export const beastChoiceSorts = [['cr:desc','Highest CR'],['hp:desc','Most HP'],['speed:desc','Fastest']];

export function beastChoice([value,{name,cr,stats}]) {
  const {maxHp,ac,speed,flySpeed,swimSpeed,climbSpeed,burrowSpeed,creatureSize}=stats;
  const sizes={T:'Tiny',S:'Small',M:'Medium',L:'Large',H:'Huge',G:'Gargantuan'};
  const movement=[[flySpeed,'Fly'],[swimSpeed,'Swim'],[climbSpeed,'Climb'],[burrowSpeed,'Burrow'],[speed,'Walk']]
    .filter(([feet])=>feet>0).map(([feet,mode])=>`${mode} ${feet} ft`);
  const senses=senseKeys.filter(key=>Number.isFinite(stats[key])).map(key=>`${key} ${stats[key]} ft`);
  const rating=({0.125:'1/8',0.25:'1/4',0.5:'1/2'})[cr] ?? cr;
  return {value,label:[name,`CR ${rating}`,`${maxHp} HP`,...movement].join(' · '),
    search:`${sizes[creatureSize]??''} AC ${ac} CR ${cr} ${flySpeed ? 'flying' : ''} ${swimSpeed ? 'swimming' : ''} ${senses.join(' ')}`,
    metrics:{cr,hp:maxHp,speed:Math.max(speed??0,flySpeed??0,swimSpeed??0,climbSpeed??0,burrowSpeed??0)}};
}

const betterBonuses = (character,form) => {
  const combined = {...character};
  for (const [key,value] of Object.entries(form)) combined[key] = Math.max(combined[key] ?? -Infinity,value);
  return combined;
};

export function applyWildShape(actor,id,form,elapsed) {
  const normal = actor.wildShape?.normal ?? Object.fromEntries(formFields.filter((key) => actor[key] !== undefined).map((key) => [key,actor[key]]));
  const stats = structuredClone(form.stats);
  const ability = {...normal.ability};
  for (const key of physical) ability[key] = stats.ability[key];
  const saves = {...normal.saves};
  for (const key of physical) {
    if (Number.isFinite(saves[key])) saves[key] += (ability[key] ?? 0)-(normal.ability[key] ?? 0);
  }
  const skills = {...normal.skillBonuses};
  for (const [skill,key] of Object.entries(skillAbilities)) {
    if (physical.includes(key) && Number.isFinite(skills[skill])) skills[skill] += (ability[key] ?? 0)-(normal.ability[key] ?? 0);
  }
  Object.assign(stats,{hp:stats.maxHp,ability,saves:betterBonuses(saves,stats.saves),
    skillBonuses:betterBonuses(skills,stats.skillBonuses)});
  if (actor.aid) { stats.hp += actor.aid; stats.maxHp += actor.aid; }
  if (hasClassTrait(actor,"Primal Strike")) stats.attacks = stats.attacks.map((attack) => ({...attack,magical:true}));
  for (const key of formFields) {
    if (stats[key] === undefined) delete actor[key];
    else actor[key] = stats[key];
  }
  actor.wildShape = {id,name:form.name,normal,expires:elapsed+Math.floor(levelOf(actor,"Druid")/2)*3600};
  syncStatusHp(actor);
}

// Polymorph replaces mental scores, class features and every special ability as well as the body.
const polymorphFields = [...formFields,"classRules","spells","feats","traits","trait","legendary","lairActions","rechargeActions",
  "rechargeReady","multiattack","slots","resources","level","proficiency","magicResistance","spellcasting"];

export function applyPolymorph(actor,id,form,caster,expires) {
  const normal = Object.fromEntries(polymorphFields.filter((key) => actor[key] !== undefined).map((key) => [key,actor[key]]));
  const stats = structuredClone(form.stats);
  for (const key of polymorphFields) delete actor[key];
  Object.assign(actor,stats,{hp:stats.maxHp,saves:stats.saves ?? {},spells:[],slots:{},resources:{},feats:[]});
  // A character keeps an empty class record so that sheet code finds no features rather than nothing at all.
  if (normal.classRules) actor.classRules = {edition:normal.classRules.edition,traits:[],levels:{}};
  actor.wildShape = {id,name:form.name,normal,expires,polymorph:caster,fields:polymorphFields};
}

export function revertWildShape(actor) {
  const form = actor.wildShape;
  if (!form) return null;
  for (const key of new Set([...(form.fields ?? formFields),...senseKeys])) {
    if (form.normal[key] === undefined) delete actor[key];
    else actor[key] = form.normal[key];
  }
  delete actor.wildShape;
  syncStatusHp(actor);
  return form;
}

// Aid is shared across bodies. If it expires in a form, the normal body's saved HP also loses the bonus.
export function expireWildShapeAid(actor) {
  const normal = actor.wildShape?.normal;
  if (!normal || !actor.aid) return;
  normal.maxHp -= actor.aid;
  normal.hp = Math.max(1,normal.hp-actor.aid);
}

export function wildShapeCastReason(actor,spell) {
  if (!actor.wildShape) return "";
  if (spell?.castUsage?.itemPower) return "Your equipment is merged into your Wild Shape.";
  if (!hasClassTrait(actor,"Beast Spells")) return "You cannot cast spells while in Wild Shape.";
  const druidOnly = Object.keys(actor.classRules.levels).every((name) => name === "Druid");
  if (spell?.castingClass !== "Druid" && !(druidOnly && !spell?.castUsage)) return "Beast Spells applies to your druid spells.";
  if (!spell?.components) return "This spell has no verified component data for Beast Spells.";
  const material = spell.components.m;
  if (material && (!hasClassTrait(actor,"Archdruid") || material.cost || material.consume)) {
    return "You cannot provide this spell’s material components in Wild Shape.";
  }
  return "";
}
