import {restPet} from './pets.mjs';
import {bonusStrikeWeapons} from './feats.mjs';
import {exhaustionLevel,setExhaustion} from './survival.mjs';
import {greaterSpellsLongRest} from './greater-spells.mjs';
import {hideFromEnemies} from './stealth-engine.mjs';
import {stormWeapons} from "./thundersmith-rules.mjs";
import {resolveStormAction,stormActions} from "./thundersmith-play.mjs";
import {martialArtsWeapon} from "./attack-scaling.mjs";
import {equippedAttacks,equippedInfusion,equipmentAllowsBladesong,equipmentDisadvantage,equipmentMonk,managesWeapons} from "./equipment.mjs";
import {itemAdvantage,wondrousBoost} from './wondrous-items.mjs';
import {
  turnView, canTakeTurn, actorIsUp, addCondition, addInspiration, advanceTime, canSee, condition, currentActor, d20, distanceFt, endWildShape, hasFeature, heal, incapacitated,
  log, occupies, rollDice, savingThrow, speedOf, applyDamage,
} from "./combat.mjs";
import {captureImpact, recordAction, withActionEvent} from "./action-events.mjs";
import {druidFeaturePools,pactMagicResource} from "./class-features.mjs";
import {abilityDefinitions, abilityIds, abilityVisible, activeSmiteWindow, resolveAbility} from "./class-abilities.mjs";
import {RAGE, RECKLESS, bolsteringMagicPool, hasClassTrait, hasLongDeathFeature, isRaging, levelOf, longDeathResource, superiorityFaces, superiorityResource} from "./class-core.mjs";
import {returningWildSurgeWeapon,surgeTiming,wildSurgeWeapon} from './wild-magic-barbarian.mjs';
import {sameParty} from "./parties.mjs";
import {weaponProperties} from './weapon-properties.mjs';
import {loreholdCheck,syncLoreholdLessons} from './lorehold-play.mjs';
import {artificerLongRest} from './artificer-play.mjs';
import {efaLevel,hasArtificerFeature} from './artificer-rules.mjs';
import {rechargeEfaItems} from './efa-artificer.mjs';
import {spiritCheck} from './subclass-play.mjs';
import {syncStatusHp} from './conditions.mjs';

export function migratePactResources(actor) {
  if(!actor.classRules?.pact || actor.resources?.pactMagic) return;
  const pool=pactMagicResource(actor.classRules.levels?.Warlock,actor.classRules.edition);
  if(!pool) return;
  const onlyPact=Object.keys(actor.classRules.levels).every(name=>name==="Warlock");
  const remaining=onlyPact ? actor.slots?.[pool.slotLevel]?.current : undefined;
  (actor.resources ??= {}).pactMagic={...pool,current:Math.min(pool.maximum,remaining ?? pool.maximum)};
  if(onlyPact) actor.slots={};
}

export function migrateDruidResources(actor) {
  if (!actor.classRules?.levels || !actor.classRules?.traits) return;
  for (const [key,pool] of Object.entries(druidFeaturePools(actor.classRules))) {
    (actor.resources ??= {})[key] ??= {...pool,current:pool.maximum};
  }
}

export function migrateSubclassResources(actor) {
  if (hasClassTrait(actor,'Bolstering Magic') && actor.proficiency>0) {
    (actor.resources ??= {}).bolsteringMagic ??= {...bolsteringMagicPool(actor.proficiency),current:actor.proficiency};
  }
  if (hasClassTrait(actor,"Combat Superiority")) {
    const pool = superiorityResource(levelOf(actor,"Fighter"));
    (actor.resources ??= {})["superiority-dice"] ??= {...pool,current:pool.maximum};
  }
  if (hasClassTrait(actor,'War Priest')) {
    const maximum=Math.max(1,actor.ability?.wis ?? 0);
    (actor.resources ??= {}).warPriest ??= {name:'War Priest',maximum,current:maximum,rest:'long'};
  }
  if (hasClassTrait(actor,"Dark One's Own Luck")) {
    (actor.resources ??= {}).darkLuck ??= {name:'Dark One’s Own Luck',maximum:1,current:1,rest:'short'};
  }
  if (hasClassTrait(actor,"Wholeness of Body")) {
    (actor.resources ??= {}).wholeness ??= {name:"Wholeness of Body",maximum:1,current:1,rest:"long"};
  }
  if (hasClassTrait(actor,'Restorative Reagents')) {
    const maximum=Math.max(1,actor.ability?.int ?? 0);
    (actor.resources ??= {}).restorativeReagents ??= {name:'Restorative Reagents',maximum,current:maximum,rest:'long'};
  }
  if (hasClassTrait(actor,'Flash of Genius')) {
    const maximum=Math.max(1,actor.ability?.int ?? 0);
    (actor.resources ??= {}).flashOfGenius ??= {name:'Flash of Genius',maximum,current:maximum,rest:'long'};
  }
}

export function classWeapons(actor,battle,{strikes=false}={}) {
  battle=turnView(battle,actor);
  const attacks = equippedAttacks(actor).map(weapon=>martialArtsWeapon(actor,weaponProperties(weapon)));
  if (actor.conditions?.some(effect=>effect.elixirForm==='Natural Weapons')) {
    const str=actor.ability?.str ?? 0;
    attacks.push({name:'Transformed Claws',bonus:str+(actor.proficiency ?? 0)+1,
      damage:'1d6'+(str+1>=0 ? '+' : '')+(str+1),type:'slashing',magical:true,unarmed:true,reach:5});
  }
  if (!actor.wildShape && !attacks.some(attack=>attack.name==='Glowing longsword') && actor.items?.some(item=>
    item.reference==='wdmm|glowing longsword' && item.quantity>0 && (!managesWeapons(actor) || item.curseBound))) {
    const strength=actor.ability.str ?? 0;
    const known=actor.attacks.some(attack=>/longsword/i.test(attack.name));
    attacks.push({name:'Glowing longsword',bonus:strength+(known ? actor.proficiency ?? 0 : 0),
      damage:'1d8'+(strength>=0 ? '+' : '')+strength,type:'slashing',reach:5,magical:true});
  }
  if (!actor.wildShape && actor.astralArms && hasFeature(actor,"Arms of the Astral Self")) {
    const wisdom = actor.ability.wis ?? 0;
    attacks.push({name:"Astral Arms",bonus:wisdom+(actor.proficiency ?? 0),
      damage:(actor.classRules.unarmoredMonk ? "1d"+actor.classRules.martialDie : "1")+(wisdom >= 0 ? "+" : "")+wisdom,type:"force",
      reach:currentActor(battle)?.id === actor.id ? 10 : 5,unarmed:true,monkWeapon:true});
    const ordinary=Math.max(actor.ability.str ?? 0,actor.classRules.unarmoredMonk ? actor.ability.dex ?? 0 : -Infinity);
    if(ordinary>wisdom) attacks.push({...attacks.at(-1),name:"Astral Arms (physical ability)",bonus:ordinary+(actor.proficiency ?? 0),
      damage:(actor.classRules.unarmoredMonk ? "1d"+actor.classRules.martialDie : "1")+(ordinary>=0 ? "+" : "")+ordinary});
  }
  const available=attacks.filter(weapon=>!returningWildSurgeWeapon(actor,weapon)).map(weapon=>wildSurgeWeapon(actor,weapon));
  return strikes ? [...available,...bonusStrikeWeapons(actor,battle,available)] : available;
}

export function syncClassResources(actor,source) {
  actor.classRules = source.classRules;
  actor.proficiency = source.proficiency;
  if (!actor.wildShape) actor.skillBonuses = source.skillBonuses;
  actor.proficientSkills = source.proficientSkills;
  const previousResources = actor.resources ?? {};
  actor.resources = {};
  for (const [key,pool] of Object.entries(source.resources ?? {})) {
    const legacyPact=key==="pactMagic" && Object.keys(source.classRules?.levels ?? {}).every(name=>name==="Warlock") && !previousResources.pactMagic;
    const current = previousResources[key]?.current ?? (legacyPact ? actor.slots?.[pool.slotLevel]?.current : undefined) ?? pool.current;
    actor.resources[key] = {...pool,current:Math.min(current,pool.maximum)};
    if(legacyPact && actor.slots) for(const rank of Object.keys(actor.slots)) if(!(source.slots?.[rank]?.maximum>0)) delete actor.slots[rank];
  }
  if (actor.wildShape) return;
  actor.swings = Math.max(1,source.classRules?.swings ?? actor.swings);
  for (const attack of source.attacks.filter((entry) => entry.unarmed)) {
    const existing = actor.attacks.find((entry) => entry.name === attack.name);
    if (!existing) actor.attacks.push(attack);
    else Object.assign(existing,{unarmed:true,monkWeapon:true,type:existing.type ?? attack.type});
  }
}

const definitions = [
  {id:"cunning-dash",name:"Cunning Action · Dash",feature:"Cunning Action",timing:"bonus"},
  {id:"cunning-disengage",name:"Cunning Action · Disengage",feature:"Cunning Action",timing:"bonus"},
  {id:"cunning-hide",name:"Cunning Action · Hide",feature:"Cunning Action",timing:"bonus"},
  {id:"martial-arts",name:"Martial Arts · bonus strike",feature:"Martial Arts",timing:"bonus",attack:true},
  {id:"flurry",name:"Flurry of Blows",feature:"Flurry of Blows",timing:"bonus",resource:"ki",cost:1},
  {id:"flurry-strike",name:"Flurry · unarmed strike",feature:"Flurry of Blows",timing:"flurry",attack:true},
  {id:"ki-fueled",name:"Ki-Fueled Attack",feature:"Ki-Fueled Attack",timing:"bonus",attack:true,monkWeapon:true},
  {id:"quickened-healing",name:"Quickened Healing",feature:"Quickened Healing",timing:"action",resource:"ki",cost:2},
  {id:"patient-defense",name:"Patient Defense",feature:"Patient Defense",timing:"bonus",resource:"ki",cost:1},
  {id:"step-dash",name:"Step of the Wind · Dash",feature:"Step of the Wind",timing:"bonus",resource:"ki",cost:1},
  {id:"step-disengage",name:"Step of the Wind · Disengage",feature:"Step of the Wind",timing:"bonus",resource:"ki",cost:1},
  {id:"astral-arms",name:"Summon Astral Arms",feature:"Arms of the Astral Self",timing:"bonus",resource:"ki",cost:1,area:10},
  {id:"astral-visage",name:"Summon Astral Visage",feature:"Visage of the Astral Self",timing:"bonus",resource:"ki",cost:1},
  {id:"astral-both",name:"Summon Astral Arms and Visage",feature:"Visage of the Astral Self",timing:"bonus",resource:"ki",cost:2,area:10},
  {id:"astral-body",name:"Manifest Astral Body",feature:"Body of the Astral Self",timing:"free",outOfCombat:true},
  {id:"astral-awaken",name:"Awaken Astral Self",feature:"Awakened Astral Self",timing:"bonus",resource:"ki",cost:5,area:10},
  {id:"stillness",name:"Stillness of Mind",feature:"Stillness of Mind",timing:"action"},
  {id:"wholeness",name:"Wholeness of Body",feature:"Wholeness of Body",timing:"action",resource:"wholeness",cost:1,outOfCombat:true},
  {id:"second-wind",name:"Second Wind",feature:"Second Wind",timing:"bonus",resource:"secondWind",cost:1},
  {id:"action-surge",name:"Action Surge",feature:"Action Surge",timing:"free",resource:"actionSurge",cost:1},
  {id:"rally",name:"Rally",feature:"Rally",timing:"bonus",resource:"superiority-dice",cost:1,target:"ally",outOfCombat:true},
  {id:"inspire",name:"Bardic Inspiration",feature:"Bardic Inspiration",timing:"bonus",resource:"inspiration",cost:1,target:"ally",outOfCombat:true},
  {id:"master-help",name:"Master of Tactics · Help",feature:"Master of Tactics",timing:"bonus",target:"enemy"},
  {id:"steady-aim",name:"Steady Aim",feature:"Steady Aim",timing:"bonus"},
  {id:"bladesong",name:"Bladesong",feature:"Bladesong",timing:"bonus",resource:"bladesong",cost:1},
];

export function classActions(actor,battle) {
  battle=turnView(battle,actor);
  const available = [...definitions,...abilityDefinitions].filter((entry) => (entry.itemAction || hasFeature(actor,entry.feature) ||
      entry.longDeath && hasLongDeathFeature(actor,entry.feature) ||
      entry.id.startsWith('artificer-') && hasArtificerFeature(actor,entry.feature)) &&
    (!abilityIds.has(entry.id) || abilityVisible(actor,entry)) &&
    (entry.id !== "martial-arts" || equipmentMonk(actor)) &&
    (entry.id !== "flurry-strike" || battle.flurry > 0)).map(entry=>({...entry,
      resource:entry.longDeath && entry.resource ? longDeathResource(actor) : entry.resource,
      name:entry.id === "end-wild-shape" ? "Revert · "+actor.wildShape.name :
        entry.id==='chronal-shift' && actor.chronalShiftArmed ? 'Disarm Chronal Shift' :
        entry.id==='artificer-flash' ? (actor.flashOfGeniusArmed ? 'Disarm' : 'Arm')+' Flash of Genius' : entry.name,
      timing:entry.id === "wild-shape" && hasClassTrait(actor,"Combat Wild Shape") ||
        entry.id==='artificer-restore' && efaLevel(actor) || entry.id==='artificer-refuel' &&
        equippedInfusion(actor,'Spell-Refueling Ring')?.source==='EFA' ? "bonus" : surgeTiming(actor,entry),
      cost:entry.id === "astral-both" ? (actor.classRules?.featureCosts?.["Arms of the Astral Self"]?.cost ?? 1)+(actor.classRules?.featureCosts?.["Visage of the Astral Self"]?.cost ?? 1) :
        actor.classRules?.featureCosts?.[entry.feature]?.cost ?? entry.cost}));
  return [...available,...stormActions(actor,battle)];
}

function requireAction(battle,actor,definition) {
  // Abilities flagged `outOfCombat` (Lay on Hands, Font of Magic, Arcane Recovery) work while exploring; riders such as Divine Smite
  // ("hit" timing) follow an attack rather than a turn budget.
  const exploring = !battle.round && definition.outOfCombat;
  if (!actorIsUp(actor) || incapacitated(actor) || !exploring && !definition.anyTurn && definition.timing !== "hit" && !canTakeTurn(battle,actor)) {
    throw new Error("Use this ability on this character’s turn.");
  }
  if (battle.movement || battle.classReaction) throw new Error("Resolve the pending reaction first.");
  if (!exploring) {
    if (definition.timing === "action" && battle.action) throw new Error("This character has used their action.");
    if (definition.timing === "bonus" && battle.bonusUsed) throw new Error("This character has used their bonus action.");
  }
  if (definition.id === "wholeness" && actor.hp >= actor.maxHp) throw Error("This character is already at full hit points.");
  const resource = definition.resource && actor.resources?.[definition.resource];
  if (definition.resource && !resource?.unlimited && !(resource?.current >= definition.cost)) {
    throw new Error("Not enough "+(resource?.name ?? definition.resource)+" remaining.");
  }
}

export function inspirationTarget(actor,target) {
  return target && target.id !== actor.id && sameParty(actor,target) && actorIsUp(target) &&
    occupies(actor) && occupies(target) && distanceFt(actor,target) <= 60 && !condition(target,"Deafened") && !target.inspiration;
}

export function useClassAction(battle,actor,id,options = {},random = Math.random) {
  battle=turnView(battle,actor);
  const definition = classActions(actor,battle).find((entry) => entry.id === id);
  if (id === "divine-smite" && !options.target) options = {...options,target:activeSmiteWindow(battle,actor)?.creature};
  return withActionEvent(battle,actor,{action:definition?.name ?? id,kind:"ability",target:options.target?.name},
    () => resolveClassAction(battle,actor,id,options,random));
}

function resolveClassAction(battle,actor,id,options,random) {
  // Abilities hidden from the hotbar (Rage while raging) still answer with their own reason instead of "no such feature".
  const definition = classActions(actor,battle).find((entry) => entry.id === id) ??
    abilityDefinitions.find((entry) => entry.id === id && hasFeature(actor,entry.feature));
  if (!definition) throw new Error("This character does not have that feature.");
  requireAction(battle,actor,definition);
  if (resolveStormAction(battle,actor,definition,options,random) || resolveAbility(battle,actor,definition,options,random)) return;
  if (definition.attack) throw new Error("Choose a target for the unarmed strike.");
  const target = options.target;
  if (id === "flurry" && !battle.attacksMade) throw new Error("Take the Attack action first.");
  if (id === "steady-aim" && battle.spent) throw new Error("Steady Aim requires that you have not moved this turn.");
  if (id === "action-surge" && battle.actionSurged) throw new Error("Action Surge is already used this turn.");
  if (id === "astral-body" && (!actor.astralArms || !actor.astralVisage)) throw Error("Summon both your astral arms and visage first.");
  if (id === "bladesong" && actor.bladesong) throw Error("Bladesong is already active.");
  if (id === "bladesong" && !equipmentAllowsBladesong(actor)) throw new Error("Bladesong requires light armor or no armor and no shield.");
  if (id === "rally" && (!target || target === actor || !sameParty(actor,target) || !actorIsUp(target) ||
      !occupies(target) || !occupies(actor) || condition(target,"Deafened") && !canSee(battle,target,actor,options.map))) {
    throw Error("Choose another party member who can see or hear you.");
  }
  if (id === "inspire" && !inspirationTarget(actor,target)) {
    throw new Error("Choose an ally within 60 ft who can hear you and has no Bardic Inspiration die.");
  }
  if (id === "master-help" && (!target || target.side === actor.side || !actorIsUp(target) ||
      distanceFt(actor,target) > 30 || !canSee(battle,actor,target,options.map))) {
    throw new Error("Choose a visible enemy within 30 ft.");
  }
  if (id === "stillness" && !condition(actor,"Charmed") && !condition(actor,"Frightened")) {
    throw new Error("This character is neither charmed nor frightened.");
  }
  if (id === "cunning-hide") hideFromEnemies(battle,actor,options.map,random);
  if (definition.resource) actor.resources[definition.resource].current -= definition.cost;
  if (definition.resource === "ki" && definition.timing === "action") battle.kiAction = true;
  if (definition.timing === "action") battle.action = "feature";
  if (battle.round && definition.timing === "bonus") battle.bonusUsed = true;

  if (id === "cunning-dash" || id === "step-dash") battle.dash += speedOf(actor);
  if (id === "cunning-disengage" || id === "step-disengage") actor.disengaged = true;
  if (id === "step-dash" || id === "step-disengage") actor.stepOfTheWind = true;
  if (id === "patient-defense") actor.dodging = true;
  if (id === "flurry") battle.flurry = 2;
  if (id === "quickened-healing") {
    const roll=rollDice("1d"+actor.classRules.martialDie+"+"+actor.proficiency,{random,label:"Quickened Healing"});
    const restored=heal(actor,roll.total);
    captureImpact(battle,actor,{amount:restored,healing:true});
    log(battle,actor.name+" regains "+restored+" HP with Quickened Healing ("+roll.breakdown+").");
  }
  if (id.startsWith("astral-")) {
    if (["astral-arms","astral-both","astral-awaken"].includes(id)) {
      actor.astralArms = {expires:(battle.elapsed ?? 0)+600};
      for (const enemy of options.targets ?? []) {
        if (!actorIsUp(enemy) || !occupies(enemy) || enemy.id === actor.id || distanceFt(actor,enemy) > 10 ||
            !canSee(battle,actor,enemy,options.map)) continue;
        const dc = actor.classRules.kiDC;
        const save = savingThrow(enemy,"dex",{battle,map:options.map,random,dc});
        log(battle,enemy.name+" Dexterity save "+save.total+" vs Ki DC "+dc+".");
        if (!save.saved) {
          const damage = rollDice("2d"+actor.classRules.martialDie,{random});
          const result = applyDamage(battle,enemy,damage.total,"force",false,random,actor);
          log(battle,enemy.name+" takes "+result.damage+" force damage from Astral Arms ("+damage.breakdown+").");
        }
      }
    }
    if (["astral-visage","astral-both","astral-awaken"].includes(id)) actor.astralVisage = {expires:(battle.elapsed ?? 0)+600};
    if (id === "astral-body" || id === "astral-awaken") actor.astralBody = true;
    if (id === "astral-awaken") actor.astralAwakened = {expires:(battle.elapsed ?? 0)+600};

  }
  if (id === "stillness") actor.conditions = (actor.conditions ?? []).filter((entry) => !["Charmed","Frightened"].includes(entry.name));
  if (id === "wholeness") {
    const restored = heal(actor,3*levelOf(actor,"Monk"));
    captureImpact(battle,actor,{amount:restored,healing:true});
    log(battle,actor.name+" regains "+restored+" HP with Wholeness of Body.");
  }
  if (id === "second-wind") {
    const restored = heal(actor,rollDice("1d10+"+actor.classRules.levels.Fighter,{random,label:"Second Wind"}).total);
    captureImpact(battle,actor,{amount:restored,healing:true});
    log(battle,actor.name+" regains "+restored+" HP with Second Wind.");
  }
  if (id === "action-surge") {
    battle.action = null;
    battle.attacksMade = 0;
    battle.actionSurged = true;
    battle.astralOnly = true;
    battle.beastMultiattack = false;
  }
  if (id === "rally") {
    const amount = rollDice("1d"+superiorityFaces(actor),{random,label:"Rally"}).total+(actor.ability.cha ?? 0);
    if (amount > (target.tempHp ?? 0)) {
      target.tempHp = amount;
      target.agathys = null;
      delete target.tempExpires;
    }
    log(battle,target.name+" has "+target.tempHp+" temporary HP after Rally.");
  }
  if (id === "inspire") target.inspiration = {id:globalThis.crypto.randomUUID(),faces:actor.classRules.inspirationDie,expires:(battle.elapsed ?? 0)+600};
  if (id === "master-help") target.helped = {side:actor.side,helper:actor.id,expiresRound:battle.round+1};
  if (id === "steady-aim") actor.steadyAim = true;
  if (id === "bladesong") actor.bladesong = {expires:(battle.elapsed ?? 0)+60};
  log(battle,actor.name+" uses "+definition.name+(target ? " on "+target.name : "")+".");
}

export function classSkillCheck(battle,actor,name,map,random = Math.random,inspirationChoice) {
  return withActionEvent(battle,actor,{action:name+" check",kind:"check"},() => {
    const result = rollClassSkillCheck(actor,name,random,battle);
    addInspiration(actor,result,random,inspirationChoice);
    log(battle,actor.name+" "+name+" check — "+result.breakdown+" = "+result.total+".");
    return result;
  });
}

export function rollClassSkillCheck(actor,name,random = Math.random,battle) {
  if (!actorIsUp(actor) || incapacitated(actor)) throw new Error("This character cannot make this check.");
  let modifier = actor.skillBonuses?.[name];
  if (!Number.isFinite(modifier)) throw new Error("Complete this skill’s modifier on the character sheet.");
  if(name === "athletics" && actor.astralArms) modifier+=Math.max(0,(actor.ability.wis ?? 0)-(actor.ability.str ?? 0));
  if(name === "athletics") modifier+=wondrousBoost(actor,'str');
  const astral = actor.astralVisage && ["insight","intimidation"].includes(name);
  const acrobatics = actor.bladesong && name === "acrobatics";
  const raging = name === "athletics" && isRaging(actor);
  const lorehold=loreholdCheck(battle,actor,name);
  const physical=name==='athletics' ? 'str' : ['acrobatics','stealth','sleight of hand'].includes(name) ? 'dex' : null;
  const spirit=name==='athletics' && spiritCheck(battle,actor,'Bear') || name==='perception' && spiritCheck(battle,actor,'Hawk');
  const result = d20(modifier+lorehold.bonus,{actor,check:true,ability:physical,battle,advantage:Boolean(astral || acrobatics || raging || lorehold.advantage || spirit || ['stealth','perception'].includes(name) && itemAdvantage(actor,name)),
    disadvantage:equipmentDisadvantage(actor,physical,{stealth:name==='stealth'}),
    random,label:name+" check"});
  // Indomitable Might: a Strength check total below your Strength score becomes that score.
  if (name === "athletics" && hasClassTrait(actor,"Indomitable Might") && Number.isFinite(actor.strength) && result.total < actor.strength) {
    result.total = actor.strength;
    result.breakdown += " (Indomitable Might minimum "+actor.strength+")";
  }
  if (hasFeature(actor,"Reliable Talent") && actor.proficientSkills?.includes(name) && result.kept < 10) {
    result.total += 10-result.kept;
    result.breakdown += " (Reliable Talent minimum 10)";
  }
  return result;
}

/** Hit dice by size, largest first.  A sheet without recorded classes counts as one d8 per level. */
export function hitDicePool(actor) {
  const dice=Object.keys(actor?.hitDice ?? {}).length ? actor.hitDice : {8:Math.max(1,actor?.level ?? 1)};
  return Object.entries(dice).map(([die,max])=>({die:Number(die),max,left:Math.max(0,max-(actor.hitDiceSpent?.[die] ?? 0))}))
    .sort((a,b)=>b.die-a.die);
}

// Hit dice are spent as a short rest ends; the chance passes with a fight or after ten minutes.
export const hitDiceOpen=(battle,actor)=>Boolean(actor?.hitDiceReady && !battle.round && !actor.dead &&
  (battle.elapsed ?? 0)-actor.hitDiceReady.at<600);

/** Spends one die: roll + Constitution (never below 0), plus a Bard's Song of Rest on the first. */
export function spendHitDie(battle,actor,die,random=Math.random) {
  if(!hitDiceOpen(battle,actor)) throw new Error('Hit dice are spent at the end of a short rest.');
  if(actor.hp>=actor.maxHp) throw new Error(actor.name+' is already at full health.');
  const pool=hitDicePool(actor).find(entry=>entry.die===Number(die));
  if(!pool?.left) throw new Error('No hit dice of that size are left.');
  withActionEvent(battle,actor,{action:'Hit die · d'+pool.die,kind:'heal'},()=>{
    const before=actor.hp;
    let amount=Math.max(0,rollDice('1d'+pool.die,{random,label:actor.name+' · hit die'}).total+(actor.ability?.con ?? 0));
    const song=actor.hitDiceReady.song;
    if(song) {
      amount+=rollDice('1d'+song,{random,label:'Song of Rest'}).total;
      delete actor.hitDiceReady.song;
    }
    heal(actor,amount);
    (actor.hitDiceSpent ??= {})[pool.die]=(actor.hitDiceSpent[pool.die] ?? 0)+1;
    if(actor.hp>0) actor.prone=false;
    log(battle,actor.name+' spends a d'+pool.die+' and recovers '+(actor.hp-before)+' HP ('+(pool.left-1)+' left).');
  });
}

/** A long rest returns half of a character's total hit dice (at least one), largest first. */
function recoverHitDice(actor) {
  if(!actor.hitDiceSpent) return;
  const pool=hitDicePool(actor);
  let back=Math.max(1,Math.floor(pool.reduce((sum,entry)=>sum+entry.max,0)/2));
  for(const {die} of pool) {
    const restored=Math.min(back,actor.hitDiceSpent[die] ?? 0);
    if(restored) {actor.hitDiceSpent[die]-=restored;back-=restored;}
    if(!actor.hitDiceSpent[die]) delete actor.hitDiceSpent[die];
  }
  if(!Object.keys(actor.hitDiceSpent).length) delete actor.hitDiceSpent;
}

/** Song of Rest: a Bard who is up adds one die to the healing of everyone who spends hit dice. */
function songOfRest(heroes) {
  return Math.max(0,...heroes.filter(actorIsUp).flatMap(bard=>(bard.classRules?.traits??[])
    .map(name=>/^Song of Rest(?: \(d(\d+)\))?$/.exec(name)).filter(Boolean).map(match=>Number(match[1]??6))));
}

export function shortRestsLeft(battle,partyId){
  const used=battle.rest?.shortUsedByParty?.[partyId ?? 'party-1'];
  return Math.max(0,2-(used ?? battle.rest?.shortUsed ?? 0));
}
export function restParty(battle,long = false,{advance=true,partyId,sceneKey,random=Math.random,scoped=false}={}) {
  if (battle.round || battle.movement) throw new Error("Finish combat before resting.");
  if(!long&&!shortRestsLeft(battle,scoped?partyId:undefined))throw new Error('Both short rests are spent. Take a long rest first.');
  const heroes = battle.actors.filter((actor) => actor.side === "party" && !actor.dead &&
    (partyId == null || (actor.partyId || 'party-1') === partyId) &&
    (sceneKey == null || (actor.sceneKey ?? sceneKey) === sceneKey));
  if(!heroes.some(actorIsUp))throw new Error('A conscious party member is required to rest.');
  if (long) rechargeEfaItems(battle,random);
  battle.rest??={};
  const used=long?0:3-shortRestsLeft(battle,scoped?partyId:undefined);
  if(scoped&&partyId)(battle.rest.shortUsedByParty??={})[partyId]=used;
  else battle.rest.shortUsed=used;
  for (const actor of heroes) {
    withActionEvent(battle,actor,{action:long ? "Long rest · 8 hours" : "Short rest · 1 hour",kind:"rest"},()=>{
    if (actor.wildShape && (long || actor.wildShape.expires <= (battle.elapsed ?? 0)+3600)) endWildShape(battle,actor);
    restPet(actor);
    if (long) delete actor.arcaneWard;
    delete actor.relentlessSpent;
    if (hasClassTrait(actor,"Ancient Companion")) {
      actor.loreholdRestReady=true;
      syncLoreholdLessons(battle,actor);
    }
    // Drains and curses that a rest lifts go first, so healing can reach the full total.
    if (actor.conditions?.some(effect=>effect.lifts)) {
      actor.conditions=actor.conditions.filter(effect=>!(effect.lifts==='short' || long && effect.lifts==='long'));
      syncStatusHp(actor);
    }
    const beforeHp=actor.hp;
    for (const pool of Object.values(actor.resources ?? {})) {
      // Dawn pools (item charges) regain their recharge roll (default 1d3) per long rest instead of refilling.
      if (pool.rest === "dawn") {
        if (long && pool.current < pool.maximum) {
          const gained = rollDice(pool.recharge ?? "1d3",{random,label:pool.name+" · dawn recharge"}).total;
          pool.current = Math.min(pool.maximum,(pool.current ?? 0)+gained);
        }
      } else if (pool.rest!=="manual" && (long || pool.rest === "short")) pool.current = pool.maximum;
    }
    if (long) {
      // A night's rest (with food and drink) removes one level of exhaustion.
      if (exhaustionLevel(actor)) setExhaustion(actor,exhaustionLevel(actor)-1);
      greaterSpellsLongRest(actor);
      if (actor.stormforge && actor.thundersmith) {
        actor.stormforge.restCraft=actor.attacks.some(attack=>attack.stormAmmo) ||
          actor.stormforge.owned.some(id=>stormWeapons[id]?.range) ? 50 : 0;
        actor.stormforge.restAttune=true;
      }
      heal(actor,actor.maxHp);
      delete actor.luckSpent;delete actor.luckArmed;
      delete actor.bolsteredSlot;
      if (hasClassTrait(actor,"Homunculus Servant")) actor.homunculusInfusionReady = true;
      artificerLongRest(battle,actor,random);
      actor.tempHp=0;
      for (const pool of Object.values(actor.slots)) if (Number.isFinite(pool.maximum)) pool.current = pool.maximum;
    } else if (actor.classRules?.pact && !actor.resources?.pactMagic) {
      for (const pool of Object.values(actor.slots)) if (Number.isFinite(pool.maximum)) pool.current = pool.maximum;
    }
    if (!long && hasClassTrait(actor,"Sorcerous Restoration")) {
      const sorcery = actor.resources?.["sorcery-points"];
      if (sorcery) sorcery.current = Math.min(sorcery.maximum,sorcery.current+4);
    }
    delete actor.hitDiceReady;
    delete actor.bolsteringSlotOffer;
    if(long) recoverHitDice(actor);
    if(actor.hp>0)actor.prone=false;
    actor.reactionUsed = false;
    delete actor.astralArms;
    delete actor.astralVisage;
    delete actor.astralBody;
    delete actor.astralAwakened;
    delete actor.astralEmpoweredTurn;
    delete actor.bladesong;
    delete actor.sneakTurn;
    delete actor.thundermongerSpent;
    delete actor.relentlessUses;
    delete actor.stepOfTheWind;
    delete actor.smiteWindow;
    actor.conditions=(actor.conditions??[]).filter(effect=>effect.name!==RAGE && effect.name!==RECKLESS && effect.name!=='Bolstering Magic');
    // Arcane Recovery is spent when a short rest finishes; a long rest refills the pool and closes the window.
    if(long) delete actor.arcaneRecoveryReady;
    else if(hasClassTrait(actor,"Arcane Recovery") && actor.resources?.arcaneRecovery?.current>0) actor.arcaneRecoveryReady=true;
    if(long) delete actor.naturalRecoveryReady;
    else if(hasClassTrait(actor,"Natural Recovery") && actor.resources?.naturalRecovery?.current>0) actor.naturalRecoveryReady=true;
    log(battle,actor.name+(long ? ' recovers '+(actor.hp-beforeHp)+' HP; long' : ': short')+'-rest resources refreshed.');
    });
  }
  if(advance)advanceTime(battle,long ? 28800 : 3600);
  if(!long) {
    const song=songOfRest(heroes);
    for(const actor of heroes) actor.hitDiceReady={at:battle.elapsed ?? 0,...(song ? {song} : {})};
  }
  log(battle,"The party finishes a "+(long ? "long" : "short")+" rest.");
}
