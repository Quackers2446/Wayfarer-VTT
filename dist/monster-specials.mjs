// Signature abilities from the stat blocks that plain attacks can't carry: paralysis, clinging, draining,
// auras that test you as your turn starts, and the odd thing a monster does instead of attacking.
import {
  actorIsUp, addCondition, addSpellRollModifiers, armorClass, breakInvisibility, canSee, castSpell, condition, d20, distanceFt, incapacitated, keyAt, lineClear, log, occupies,
  recordDamage, removeCondition, resolveReactionStrike, rollDice, saveDamageOutcome, savingThrow, startConcentration, supportedSpell,
} from './combat.mjs';
import {autoFailsSave,canReact,conditionTable,modsOf,syncStatusHp} from './conditions.mjs';
import {actorCells, sizeRank} from './actor-space.mjs';
import {areaLift,reachOf} from './area-height.mjs';
import {customSpellCells} from './custom-spells.mjs';
import {settleLightingZone} from './adventure-lighting.mjs';
import {builtinRule} from './spell-library/index.mjs';
import {captureSave,recordAction,withActionEvent} from './action-events.mjs';
import {wildSurgeRetaliates,wildSurgeRetaliation} from './wild-magic-barbarian.mjs';
import {coverBonus,createCoverReader} from './combat-cover.mjs';
import {forcedMove} from './forced-movement.mjs';

const clearOf = (actor, targets, feet) => !targets.some(target => distanceFt(actor, target) <= feet);
// A drow keeps its darkness for when the fight has turned against it.
function hurtAndClear(battle, actor, targets) {return !actor.concentration && actor.hp < actor.maxHp / 2 && clearOf(actor, targets, 15);}

// A yeti's stare is part of its Multiattack, so it claws as well. It saves the turn for its breath when it has one.
const chillingGaze = (dc, damage) => ({name: 'Chilling Gaze', range: 30, save: 'con', dc, damage, type: 'cold', condition: 'Paralyzed', gaze: true,
  inures: 3600, repeat: true, free: true,
  when: (battle, actor, targets) => !(actor.rechargeActions?.some(entry => entry.ready) && targets.some(target => distanceFt(actor, target) <= 30))});

const MONSTERS = {
  'yeti|mm': {fearsFire: true, actions: [chillingGaze(13, '3d6')]},
  'abominable yeti|mm': {fearsFire: true, actions: [chillingGaze(18, '6d6')]},
  'young remorhaz|mm': {heated: '2d6'},
  'azer|mm': {heated: '1d10'},
  'fire snake|mm': {heated: '1d6'},
  'magma mephit|mm': {deathBurst: {range: 5, dc: 11, dice: '2d6', half: true, type:'fire'}},
  'magmin|mm': {deathBurst: {range: 10, dc: 11, dice: '2d6', half: true, type:'fire'}},
  'ice mephit|mm': {deathBurst: {range: 5, dc: 10, dice: '1d8', half: true, type:'slashing'}},
  'steam mephit|mm': {deathBurst: {range: 5, dc: 10, dice: '1d8', type:'fire'}},
  'smoke mephit|mm': {deathBurst: {range: 5, smoke:true}},
  'gas spore|mm': {deathBurst: {range: 20, dc: 15, dice: '3d6', save:'con', type:'poison', spores:true},
    hits: {Touch:{damage: '1',type:'poison',bonus:0,reach:5,save:'con',dc:10,spores:true}}},
  'salamander|mm': {heated: '2d6'},
  'darkmantle|mm': {hits: {Crush: {attach: 13}}, actions: [{name: 'Darkness Aura', uses: 1, self: true, aura: 15,
    // Its own eyes are no loss to it; it keeps the dark off its friends.
    when: (battle, actor, targets) => !actor.concentration && !clingingTo(battle, actor) && targets.some(target => distanceFt(actor, target) <= 30) &&
      !battle.actors.some(other => other !== actor && other.side === actor.side && actorIsUp(other) && occupies(other) && distanceFt(actor, other) <= 20)}]},
  'drider|mm': {actions: [
    {name: 'Faerie Fire', spell: 'phb|faerie fire', uses: 1, dc: 13},
    {name: 'Darkness', spell: 'phb|darkness', uses: 1, dc: 13, when: hurtAndClear},
  ]},
  'drow|mm': {hits: {'Hand Crossbow': {save: 'con', dc: 13, condition: 'Poisoned', seconds: 3600, sleepBy: 5}}, actions: [
    {name: 'Faerie Fire', spell: 'phb|faerie fire', uses: 1, dc: 11},
    {name: 'Darkness', spell: 'phb|darkness', uses: 1, dc: 11, when: hurtAndClear},
  ]},
  'duergar|mm': {actions: [
    {name: 'Invisibility', uses: 1, self: true, when: (battle, actor, targets) => !condition(actor, 'Invisible') && clearOf(actor, targets, 5) &&
      (actor.hp < actor.maxHp / 2 || clearOf(actor, targets, 30))},
    // Worth a turn only before anyone is close enough to hit.
    {name: 'Enlarge', uses: 1, self: true, when: (battle, actor, targets, map) => !condition(actor, 'Enlarged') && clearOf(actor, targets, 5) &&
      targets.some(target => distanceFt(actor, target) <= 30 && lineClear(battle, actor, target, map))},
  ]},
  'ghoul|mm': {hits: {Claws: {save: 'con', dc: 10, condition: 'Paralyzed', seconds: 60, repeat: true,
    // Elves (marked on a hero by their immunity to magical sleep) and the undead shrug off ghoul claws.
    sparesElvesAndUndead: true}}},
  'ghast|mm': {hits: {Claws:{save:'con',dc:10,condition:'Paralyzed',seconds:60,repeat:true,sparesUndead:true}},
    auras:[{name:'Stench',range:5,save:'con',dc:10,condition:'Poisoned',inures:86400}]},
  'giant spider|mm': {actions: [{name: 'Web', recharge: 5, range: 30, attack: 5, condition: 'Restrained', escape: {ability: 'str', dc: 12}}]},
  'gibbering mouther|mm': {
    auras: [{name: 'Gibbering', range: 20, save: 'wis', dc: 10, addles: true},
      {name: 'Aberrant Ground', range: 10, save: 'str', dc: 10, condition: 'Mired', mods: {speedZero: true}, grounded: true}],
    actions: [{name: 'Blinding Spittle', recharge: 5, range: 15, burst: 5, save: 'dex', dc: 13, condition: 'Blinded', untilItsNextTurn: true}],
  },
  'grell|mm': {hits: {Tentacles: {hold: 15, reach: 10, restrain: true}}},
  'kuo-toa|mm': {sticky: 11, actions: [{name: 'Net', uses: 1, range: 15, attack: 3, condition: 'Restrained', escape: {ability: 'str', dc: 10}}]},
  'mummy|mm': {
    hits: {'Rotting Fist': {save: 'con', dc: 12, rot: true}},
    actions: [{name: 'Dreadful Glare', range: 60, save: 'wis', dc: 11, glare: true, free: true}],
  },
  'mimic|mm': {hits:{Pseudopod:{adhesive:true}}},
  'myconid adult|mm': {actions: [{name: 'Pacifying Spores', uses: 3, range: 5, save: 'con', dc: 11, condition: 'Stunned', repeat: true, sight:true}]},
  'myconid sovereign|mm': {actions:[
    {name:'Hallucination Spores',range:5,save:'con',dc:12,condition:'Poisoned',mods:{incapacitated:true,noReactions:true},repeat:true,free:true,sight:true},
    {name:'Pacifying Spores',range:5,save:'con',dc:12,condition:'Stunned',repeat:true,free:true,sight:true},
  ]},
  'quaggoth|mm': {fury: {at: 10, dice: '2d6'}},
  'roper|mm': {hits:{Tendril:{damage:'0',type:'bludgeoning',bonus:7,reach:50,hold:15,restrain:true,limit:4}}},
  'shadow|mm': {hits: {'Strength Drain': {sap: '1d4'}}},
  'troglodyte|mm': {auras: [{name: 'Stench', range: 5, save: 'con', dc: 12, condition: 'Poisoned', inures: true}]},
  'umber hulk|mm': {auras: [{name: 'Confusing Gaze', range: 30, save: 'cha', dc: 15, addles: true, sight: true}]},
  'vampire spawn|mm': {hits: {
    Claws: {grab: 13},
    Bite: {heldOnly: true, necrotic: '2d6'},
  }},
  'wight|mm': {hits: {'Life Drain': {save: 'con', dc: 13, drain: true}}},
  'wraith|mm': {hits: {'Life Drain': {save: 'con', dc: 14, drain: true}}},
};

const keyOf = data => (data?.name ?? '').toLowerCase() + '|' + (data?.source ?? '').toLowerCase();
const known = actor => MONSTERS[actor?.special ?? keyOf({name:actor?.statName,source:actor?.source})];
const hitFor = (actor,weapon) => weapon.onHit ?? known(actor)?.hits?.[weapon.name];

/** Attach a stat block's signature abilities to the attacks and routine it was read into. */
export function withSpecials(data, attacks, multiattack) {
  const special = keyOf(data);
  const entry = MONSTERS[special];
  if (!entry) return {attacks, multiattack};
  const missing=Object.entries(entry.hits??{}).filter(([name,hit])=>hit.damage!=null && !attacks.some(attack=>attack.name===name));
  attacks=[...attacks,...missing.map(([name,{damage,type,bonus,reach}])=>({name,damage,type,bonus,reach}))];
  let list = attacks.map(attack => {
    const onHit = entry.hits?.[attack.name];
    if (!onHit) return attack;
    const next = {...attack, onHit};
    // The necrotic bite is rolled with the drain, so it is not also an ordinary rider.
    if (onHit.necrotic) delete next.damageRiders;
    return next;
  });
  let routine = multiattack;
  // "Can use its Life Drain in place of one longsword attack", "can replace one of those attacks with a bite".
  const swap = special === 'wight|mm' ? 'Life Drain' : special === 'drider|mm' ? 'Bite' : null;
  if (swap && routine?.length) routine = [{...routine[0], names: [...new Set([swap, ...(routine[0].names ?? [routine[0].name])])]}, ...routine.slice(1)];
  if (special === 'vampire spawn|mm' && routine) routine = [{name: 'Claws', disadvantage: false}, {name: 'Bite', names: ['Bite', 'Claws'], disadvantage: false}];
  if (special === 'roper|mm') routine=[...Array.from({length:4},()=>({name:'Tendril'})),{name:'Reel',reel:true},{name:'Bite'}];
  if (swap === 'Life Drain' || swap === 'Bite') list = [...list.filter(a => a.name === swap), ...list.filter(a => a.name !== swap)];
  if (special === 'vampire spawn|mm') list = [...list.filter(a => a.name === 'Bite'), ...list.filter(a => a.name !== 'Bite')];
  return {attacks: list, multiattack: routine, special};
}

const heldBy = (target, actor) => Boolean(target?.conditions?.some(effect => effect.grappler === actor.id || effect.attached === actor.id));
/** Whoever this creature has hold of, by grapple or by clinging to them. */
export const holding = (battle, actor) => battle.actors.find(entry => entry !== actor && heldBy(entry, actor));
/** The one creature a clinging monster may attack. */
export const clingingTo = (battle, actor) => battle.actors.find(entry => entry.conditions?.some(effect => effect.attached === actor.id));
export const holdsAdvantage = (attacker, target) => Boolean(known(attacker)) && heldBy(target, attacker);

/** May this attack be aimed at that creature right now? */
export function canStrike(battle, actor, target, weapon) {
  const hit=hitFor(actor,weapon);
  if (hit?.heldOnly && !(heldBy(target, actor) || incapacitated(target) || condition(target, 'Restrained'))) return false;
  if (hit?.limit) return !heldBy(target,actor) && battle.actors.filter(entry=>heldBy(entry,actor)).length<hit.limit;
  if (!hit?.hold) return true;
  const held = holding(battle, actor);
  return !held || held === target;
}

export function reelRoper(battle,actor,map,random) {
  const held=battle.actors.filter(target=>heldBy(target,actor)&&occupies(target));
  if(!held.length) return;
  withActionEvent(battle,actor,{action:'Reel',kind:'feature'},()=>{
    for(const target of held) {
      const feet=forcedMove(battle,target,actor,Math.min(25,Math.max(0,distanceFt(actor,target)-5)),map,{mode:'toward',random});
      if(feet) log(battle,actor.name+' reels '+target.name+' in '+feet+' ft.');
    }
  });
}

export function mimicAdhesion(battle,mimic,target) {
  if(sizeRank(target)>sizeRank({creatureSize:'H'}) || heldBy(target,mimic)) return;
  return addCondition(battle,target,'Grappled',86400,{source:mimic.id,grappler:mimic.id,
    escape:{ability:'str',chooseAbility:true,dc:13,disadvantage:true}},
  mimic.name+' sticks to '+target.name+' (escape DC 13, with disadvantage).');
}

/** Vampire claws can take hold instead of tearing, which sets up the bite. */
export const grabs = (battle, attacker, target, weapon) => Boolean(weapon.onHit?.grab) && !holding(battle, attacker) &&
  attacker.side === 'hostile' && battle.attacksMade === 1 && !heldBy(target, attacker);

// ── Draining ──
function lifeDrain(battle, target, amount) {
  if (!amount || target.dead) return;
  if (amount >= target.maxHp) {
    target.hp = 0; target.dead = true;
    log(battle, target.name + '’s life is drained away entirely.');
    return;
  }
  let entry = condition(target, 'Life Drained');
  const total = (entry?.drained ?? 0) + amount;
  if (!entry) entry = addCondition(battle, target, 'Life Drained', 2592000, {statusOnly: true, lifts: 'long'},
    target.name + '’s hit point maximum is drained by ' + amount + ' until a long rest.');
  else log(battle, target.name + '’s hit point maximum is drained by another ' + amount + '.');
  if (!entry) return;
  Object.assign(entry, {drained: total, mods: {maxHpBonus: -total}});
  syncStatusHp(target);
}

const modifier = score => Math.floor((score - 10) / 2);
export const strengthPenalty = actor => condition(actor, 'Strength Drained')?.penalty ?? 0;
function sapStrength(battle, target, amount) {
  const score = target.strength ?? 10 + 2 * (target.ability?.str ?? 0);
  let entry = condition(target, 'Strength Drained');
  const sap = (entry?.sap ?? 0) + amount;
  log(battle, target.name + ' loses ' + amount + ' Strength until a rest.');
  if (sap >= score) {
    target.hp = 0; target.dead = true;
    log(battle, target.name + ' has no strength left to live.');
    return;
  }
  entry ??= addCondition(battle, target, 'Strength Drained', 2592000, {statusOnly: true, lifts: 'short'});
  if (!entry) return;
  const penalty = modifier(score) - modifier(score - sap);
  Object.assign(entry, {sap, penalty, mods: {saveBonus: {str: -penalty}}});
}

// ── Fire a yeti cannot bear ──
/** Burned, it swings wild until its next turn is over. */
export function monsterScorched(battle, actor, amount) {
  if (!(amount > 0) || !actorIsUp(actor) || !known(actor)?.fearsFire || condition(actor, 'Fear of Fire')) return;
  const acted = battle.order && battle.order.indexOf(actor.id) <= battle.turn;
  addCondition(battle, actor, 'Fear of Fire', 12, {statusOnly: true, mods: {attackDis: true, checkDis: true},
    until: {when: 'end', actor: actor.id, round: (battle.round ?? 0) + (acted ? 1 : 0)}}, actor.name + ' flinches from the fire.');
}

// ── Fire that answers back ──
/** Laying a blade or a fist on something this hot burns whoever does it. */
export function heatedBody(battle, attacker, target, weapon, {map, random}) {
  const dice = known(target)?.heated;
  if (!dice || weapon.normalRange || distanceFt(attacker, target) > 5) return;
  const roll = rollDice(dice, {random, label: target.name + ' · heated body'});
  log(battle, attacker.name + ' is burned by the heat of ' + target.name + '.');
  recordDamage(battle, attacker, roll.total, 'fire', roll.breakdown, false, random, target, {map});
}

function infectWithSpores(battle,target,random) {
  if (target.conditions?.some(entry=>entry.gasSpores) ||
      (target.conditionImmune??[]).some(entry=>String(entry).toLowerCase()==='poisoned') ||
      modsOf(target).conditionImmune.includes('poisoned')) return;
  const elapsed=battle.elapsed??0, con=Number(target.constitution)||10+2*(target.ability?.con??0);
  const hours=Math.max(1,con+rollDice('1d12',{random,label:'Spore incubation'}).total);
  addCondition(battle,target,'Gas Spore Infection',hours*3600,
    {disease:true,statusOnly:true,gasSpores:{poisonAt:elapsed+hours*1800}},
    target.name+' is infected by the gas spores. The infection worsens in '+hours/2+' hours.');
}

export function advanceMonsterDisease(battle,actor) {
  if(actor.dead) return;
  const entry=actor.conditions?.find(effect=>effect.gasSpores);
  const elapsed=battle.elapsed??0;
  if(!entry || elapsed<entry.gasSpores.poisonAt) return;
  if(elapsed>=entry.expires) {
    removeCondition(actor,entry);
    recordDamage(battle,actor,10000,'disease','Gas Spore Infection',false,Math.random,null);
  } else if(entry.statusOnly) {
    entry.name='Poisoned';
    delete entry.statusOnly;
    log(battle,actor.name+' is poisoned by the gas spores.');
  }
}

/** Some monsters deal damage or obscure their space when they die. */
export function deathBurst(battle, actor, {map, random}) {
  const burst = known(actor)?.deathBurst;
  if (!burst || actor.x == null) return;
  const sceneKey=actor.sceneKey??map?.key, square={x:actor.x,y:actor.y};
  if(burst.smoke) {
    if(!map) return;
    const cells=around(map,actor,burst.range).filter(cell=>{
      const [x,y]=cell.split(':').map(Number);
      return lineClear(battle,actor,{x,y},map);
    });
    (battle.spellZones??=[]).push({name:'Smoke Cloud',sceneKey,square:{...square,onDeck:Boolean(actor.onDeck)},cells,blocksVision:true,expires:(battle.elapsed??0)+60,
      lift:areaLift(battle,map,actor,{shape:'radius'},burst.range)});
    log(battle,actor.name+' bursts into a dense cloud of smoke!');
    return;
  }
  withActionEvent(battle,actor,{action:'Death Burst',kind:'feature'},()=>{
    log(battle,actor.name+' bursts, dealing '+burst.type+' damage nearby!');
    const ability=burst.save??'dex';
    const reader=map&&ability==='dex' ? createCoverReader(battle,map) : null;
    const victims=battle.actors.filter(other=>other!==actor && !other.dead && occupies(other) &&
      (other.sceneKey??map?.key)===sceneKey && distanceFt(actor,other)<=burst.range && lineClear(battle,actor,other,map));
    if(!victims.length) return;
    const roll=rollDice(burst.dice,{random,label:actor.name+' · death burst'});
    for(const other of victims) {
      const automatic=autoFailsSave(other,ability) || ability==='dex' && other.hp===0;
      const extra=reader ? coverBonus(battle,map,actor,other,undefined,{reader}) : 0;
      const save=automatic ? null : savingThrow(other,ability,{battle,dc:burst.dc,map,random,damaging:true,extra});
      if(automatic) captureSave(battle,other,ability,false,burst.dc);
      log(battle,other.name+' '+ability.toUpperCase()+' save vs DC '+burst.dc+(save?.saved?' succeeds.':' fails.'));
      const {scale}=saveDamageOutcome(other,ability,save,burst.half);
      if(scale) recordDamage(battle,other,Math.floor(roll.total*scale),burst.type,roll.breakdown,false,random,actor,{map});
      if(burst.spores && !save?.saved && !other.dead) infectWithSpores(battle,other,random);
    }
  });
}

// ── On a hit ──
export function monsterHit(battle, attacker, target, weapon, {critical, dealt, advantage, map, random}) {
  if (weapon.euphoria && !target.dead && actorIsUp(target)) {
    const save = savingThrow(target,'wis',{battle,dc:weapon.euphoria,map,random});
    log(battle,target.name+' WIS save '+save.total+' vs DC '+weapon.euphoria+(save.saved ? ', succeeds.' : ', fails and is giddy.'));
    if (!save.saved && !condition(target,'Giddy')) addCondition(battle,target,'Giddy',12,{source:attacker.id,mods:{attackDis:true},
      summary:'Giddy: disadvantage on attacks.'});
    return;
  }
  const hit = hitFor(attacker,weapon);
  if (!hit || target.dead) return;
  if (hit.necrotic) {
    const roll = rollDice(hit.necrotic, {doubleDice: critical, random, label: weapon.name + ' · necrotic'});
    const outcome = recordDamage(battle, target, roll.total, 'necrotic', roll.breakdown, false, random, attacker, {sameHit: true, map});
    lifeDrain(battle, target, outcome?.damage);
    const healed = Math.min(attacker.maxHp - attacker.hp, outcome?.damage ?? 0);
    if (healed > 0) {attacker.hp += healed; log(battle, attacker.name + ' drinks and regains ' + healed + ' HP.');}
    return;
  }
  if (!actorIsUp(target)) return;
  if (hit.adhesive && attacker.mimicDisguised) mimicAdhesion(battle,attacker,target);
  if (hit.sap) sapStrength(battle, target, rollDice(hit.sap, {random, label: 'Strength Drain'}).total);
  if (hit.grab && !holding(battle, attacker) && sizeRank(target) <= sizeRank(attacker) + 1) {
    if (dealt) return;
    addCondition(battle, target, 'Grappled', 86400, {source: attacker.id, grappler: attacker.id, escape: {ability: 'str', dc: hit.grab}},
      attacker.name + ' seizes ' + target.name + ' (escape DC ' + hit.grab + ').');
  }
  if (hit.hold && !heldBy(target, attacker) && (hit.limit ? canStrike(battle,attacker,target,weapon) : !holding(battle,attacker))) {
    const pinned = hit.restrain && (hit.limit || sizeRank(target) <= sizeRank({creatureSize: 'M'}));
    const mods=pinned ? {...conditionTable.Restrained.mods,...(hit.limit ? {save:{...conditionTable.Restrained.mods.save,str:'dis'},strengthCheckDis:true} : {})} : null;
    addCondition(battle, target, 'Grappled', 86400, {source: attacker.id, grappler: attacker.id, reach: hit.reach,
      escape: {ability: 'str', chooseAbility:Boolean(hit.limit), dc: hit.hold}, ...(mods ? {mods} : {})},
      attacker.name + ' wraps up ' + target.name + (pinned ? ', restraining them' : '') + ' (escape DC ' + hit.hold + ').');
  }
  if (hit.attach && !clingingTo(battle, attacker) && distanceFt(attacker, target) <= 5) {
    const engulfs = advantage && sizeRank(target) <= sizeRank({creatureSize: 'M'});
    addCondition(battle, target, 'Darkmantle', 86400, {source: attacker.id, attached: attacker.id, statusOnly: true,
      escape: {ability: 'str', dc: hit.attach}, ...(engulfs ? {mods: conditionTable.Blinded.mods} : {})},
      attacker.name + ' clings to ' + target.name + (engulfs ? '’s head, blinding them' : '') + '. Break free (Strength DC ' + hit.attach + ').');
  }
  const sparesElvesAndUndead=hit.sparesElvesAndUndead ?? known(attacker)?.hits?.[weapon.name]?.sparesElvesAndUndead;
  const undead=/undead/i.test(target.creatureType??'');
  if (!hit.save || hit.sparesUndead && undead || sparesElvesAndUndead && (target.sleepImmune || undead || /elf/i.test(target.species??target.creatureType??''))) return;
  const save = savingThrow(target, hit.save, {battle, dc: hit.dc, map, random, frighten: hit.condition === 'Frightened'});
  log(battle, target.name + ' ' + hit.save.toUpperCase() + ' save ' + save.total + ' vs DC ' + hit.dc + (save.saved ? ', succeeds.' : ', fails.'));
  if (save.saved) return;
  if (hit.spores) infectWithSpores(battle,target,random);
  if (hit.drain) lifeDrain(battle, target, dealt);
  if (hit.rot && !condition(target, 'Mummy Rot')) {
    addCondition(battle, target, 'Mummy Rot', 2592000, {statusOnly: true, noHealing: true, lifts: 'long'},
      target.name + ' is cursed with mummy rot and can’t regain hit points until a long rest.');
  }
  if (hit.condition && !condition(target, hit.condition)) {
    addCondition(battle, target, hit.condition, hit.seconds, {source: attacker.id, ...(hit.repeat ? {repeatSave: hit.save, dc: hit.dc} : {})});
    if (hit.sleepBy && save.total <= hit.dc - hit.sleepBy) {
      addCondition(battle, target, 'Asleep', hit.seconds, {source: attacker.id, ends: {onDamaged: true}},
        target.name + ' slumps unconscious. Damage or a shake wakes them.');
    }
  }
}

// ── Wounded fury and Enlarge ──
export const furious = (actor, weapon) => Boolean(known(actor)?.fury) && actor.hp <= known(actor).fury.at && !weapon.normalRange;
export function specialRiders(actor, weapon) {
  const riders = [];
  if (furious(actor, weapon)) riders.push({formula: known(actor).fury.dice, type: weapon.type});
  const dice = condition(actor, 'Enlarged') && String(weapon.damage).match(/\d*d\d+/i)?.[0];
  if (dice) riders.push({formula: dice, type: weapon.type});
  return riders;
}

// ── Turn-start auras ──
function addle(battle, actor, source, map, random) {
  const roll = rollDice('1d8', {random, label: source}).total;
  // 1–6 loses the turn (the wandering on a 5 or 6 is left to stillness); 7–8 lashes out at whoever is near.
  if (roll >= 7) {
    const near = battle.actors.filter(entry => entry !== actor && actorIsUp(entry) && occupies(entry) && distanceFt(actor, entry) <= 5 && lineClear(battle, actor, entry, map));
    const weapon = (actor.attacks ?? []).find(entry => !entry.normalRange && Number.isFinite(entry.bonus));
    const victim = near[Math.floor(random() * near.length)];
    if (victim && weapon) {
      log(battle, actor.name + ' lashes out wildly at ' + victim.name + '.');
      resolveReactionStrike(battle, actor, victim, weapon, {reaction: true, map}, random);
    }
  }
  addCondition(battle, actor, 'Confused', 12, {mods: {incapacitated: true, noReactions: true}, until: {when: 'end', actor: actor.id, round: battle.round}},
    actor.name + ' is confused and loses this turn (rolled ' + roll + ').');
}

/** Called as a creature's turn begins: everything hostile and close enough to trouble it. */
export function monsterAuras(battle, actor, map, random) {
  if (!battle.round || !actorIsUp(actor) || !occupies(actor)) return;
  for (const source of battle.actors) {
    const auras = known(source)?.auras;
    if (!auras || source.side === actor.side || !actorIsUp(source) || !occupies(source) || incapacitated(source)) continue;
    for (const aura of auras) {
      if (distanceFt(source, actor) > aura.range || !lineClear(battle, source, actor, map)) continue;
      if (aura.sight && !canSee(battle, actor, source, map)) continue;
      if (aura.name === 'Gibbering' && condition(actor, 'Deafened')) continue;
      if (aura.grounded && actor.flySpeed) continue;
      const immunityKey=aura.inures===86400 ? aura.name+':'+source.id : aura.name;
      if ((actor.inured?.[immunityKey] ?? -1) > (battle.elapsed ?? 0)) continue;
      const save = savingThrow(actor, aura.save, {battle, dc: aura.dc, map, random, frighten: aura.condition === 'Frightened'});
      log(battle, source.name + '’s ' + aura.name + ': ' + actor.name + ' ' + aura.save.toUpperCase() + ' save ' + save.total + ' vs DC ' + aura.dc +
        (save.saved ? ', succeeds.' : ', fails.'));
      if (save.saved) {
        if (aura.inures) (actor.inured ??= {})[immunityKey] = (battle.elapsed ?? 0) + (aura.inures===true ? 3600 : aura.inures);
      } else if (aura.addles) {
        addle(battle, actor, aura.name, map, random);
      } else {
        addCondition(battle, actor, aura.condition, 12, {source: source.id, ...(aura.mods ? {mods: aura.mods, statusOnly: true} : {}),
          until: {when: 'start', actor: actor.id, round: battle.round + 1}});
      }
    }
  }
}

// ── Things done instead of, or before, attacking ──
function victimsFor(battle, map, actor, action, targets) {
  const inRange = targets.filter(target => actorIsUp(target) && distanceFt(actor, target) <= action.range &&
    lineClear(battle, actor, target, map) && (!action.sight || canSee(battle,actor,target,map)));
  // A glare or a gaze only takes someone who can see it, and nobody who has already shaken it off.
  if (action.glare || action.gaze) return inRange.filter(target => canSee(battle, target, actor, map) && !condition(target, action.condition) &&
    !((target.inured?.[action.name] ?? -1) > (battle.elapsed ?? 0))).slice(0, 1);
  const fresh = inRange.filter(target => !condition(target, action.condition));
  if (!action.burst) return fresh.slice(0, 1);
  // Catch as many foes as possible without splashing a friend.
  const caught = centre => battle.actors.filter(entry => entry !== actor && actorIsUp(entry) && occupies(entry) && distanceFt(centre, entry) <= action.burst);
  return fresh.map(caught).filter(group => group.every(entry => entry.side !== actor.side && entry.side !== 'neutral'))
    .sort((a, b) => b.length - a.length)[0] ?? [];
}

// The squares within a distance of a creature, for an aura that travels with it.
function around(map, actor, feet) {
  const cells = [], reach = feet / 5 + 1;
  for (let y = actor.y - reach; y <= actor.y + reach; y++) {
    for (let x = actor.x - reach; x <= actor.x + reach; x++) {
      if (x >= 0 && y >= 0 && x < map.cols && y < map.rows && distanceFt(actor, {x, y}) <= feet) cells.push(keyAt(x, y));
    }
  }
  return cells;
}
/** Carry each monster's travelling darkness along with it, however it was moved. */
export function followMonsterZones(battle, map) {
  if (!map) return;
  for (const zone of battle.spellZones ?? []) {
    if (!zone.follows) continue;
    const owner = battle.actors.find(actor => actor.id === zone.follows);
    if (!owner || owner.x === zone.square.x && owner.y === zone.square.y && Boolean(owner.onDeck) === Boolean(zone.square.onDeck)) continue;
    zone.square = {x: owner.x, y: owner.y, onDeck: Boolean(owner.onDeck)};
    zone.lift = areaLift(battle, map, owner, {shape: 'radius'}, zone.feet);
    zone.cells = around(map, owner, zone.feet);
  }
}

function useSelf(battle, map, actor, action, random) {
  battle.action = 'special';
  if (action.name === 'Invisibility') {
    startConcentration(battle, actor, 'Invisibility', 3600);
    addCondition(battle, actor, 'Invisible', 3600, {concentration: actor.id}, actor.name + ' fades from sight.');
  } else if (action.name === 'Enlarge') {
    breakInvisibility(battle, actor);
    addCondition(battle, actor, 'Enlarged', 60, {statusOnly: true}, actor.name + ' swells to twice the size; its weapons hit far harder.');
  } else {
    startConcentration(battle, actor, 'Darkness', 600);
    const zone = {caster: actor.id, follows: actor.id, name: 'Darkness', feet: action.aura, rank: 2, slot: 2, sceneKey: map.key,
      square: {x: actor.x, y: actor.y, onDeck: Boolean(actor.onDeck)}, cells: around(map, actor, action.aura), expires: (battle.elapsed ?? 0) + 600,
      lift: areaLift(battle, map, actor, {shape: 'radius'}, action.aura)};
    (battle.spellZones ??= []).push(zone);
    log(battle, 'Darkness pours out of ' + actor.name + '.');
    settleLightingZone(battle, map, zone);
  }
}

/** Where to put an innate spell: the most foes and no friends. Null when it would catch nobody. */
function aimSpell(battle, map, actor, rule, targets) {
  const friends = battle.actors.filter(entry => entry.side === actor.side && actorIsUp(entry) && occupies(entry));
  const fresh = targets.filter(target => actorIsUp(target) && !target.conditions?.some(effect => effect.spellName === rule.name));
  let best = null;
  for (const foe of fresh) {
    const square = {x: foe.x, y: foe.y, onDeck: Boolean(foe.onDeck), altitudeFt: foe.altitudeFt ?? 0};
    if (distanceFt(actor, square) > rule.range || !canSee(battle, actor, foe, map)) continue;
    let cells;
    try {cells = customSpellCells(rule, actor, square, map);} catch {continue;}
    const reaches = reachOf(battle, map, rule, actor, square);
    const touched = creature => actorCells(creature).some(cell => cells.has(keyAt(cell.x, cell.y))) && reaches(creature);
    if (friends.some(touched)) continue;
    const count = fresh.filter(touched).length;
    if (count > (best?.count ?? 0)) best = {square, count, foe};
  }
  return best;
}
function innateSpell(battle, map, actor, action, targets, random) {
  const rule = supportedSpell(action.spell, battle.spellRules)?.definition;
  const known = builtinRule(action.spell);
  const aim = rule && known && aimSpell(battle, map, actor, rule, targets);
  if (!aim) return false;
  actor.spellDC = action.dc;
  actor.spellAbility ??= 2;
  const spell = {name: rule.name, key: rule.name.toLowerCase(), reference: action.spell, level: rule.level, edition: rule.edition, timing: 'action',
    castUsage: {atWill: true, rank: rule.level}};
  // The rules may refuse an aim (no line to it, say); that is not worth losing the turn over.
  try {castSpell(battle, actor, null, spell, 0, {map, square: aim.square}, random);} catch {return false;}
  return true;
}

/** Use one signature action if the moment is right. Returns true when nothing is left for the turn. */
export function monsterAction(battle, map, actor, targets, random) {
  const actions = known(actor)?.actions;
  if (!actions || battle.action || actor.side !== 'hostile') return false;
  const spent = actor.spentSpecials ??= {};
  for (const action of actions) {
    if (action.recharge && spent[action.name] && actor.rechargedRound !== battle.round) {
      actor.rechargedRound = battle.round;
      if (rollDice('1d6', {random, label: action.name + ' recharge'}).total >= action.recharge) delete spent[action.name];
    }
    if (action.recharge ? spent[action.name] : action.uses && (spent[action.name] ?? 0) >= action.uses) continue;
    if (action.free && actor.freeActionRound === battle.round) continue;
    if (action.when && !action.when(battle, actor, targets, map)) continue;
    if (action.spell) {
      if (!innateSpell(battle, map, actor, action, targets, random)) continue;
      spent[action.name] = (spent[action.name] ?? 0) + 1;
      return true;
    }
    if (action.self) {
      // The creature can still walk afterwards, so the turn goes on.
      withActionEvent(battle, actor, {action: action.name, kind: 'feature'}, () => {
        spent[action.name] = 1;
        useSelf(battle, map, actor, action, random);
        recordAction(battle, actor, {action: action.name});
      });
      return false;
    }
    const victims = victimsFor(battle, map, actor, action, targets);
    if (!victims.length) continue;
    withActionEvent(battle, actor, {action: action.name, kind: 'feature', target: victims[0].name}, () => {
      if (action.recharge) spent[action.name] = true;
      else if (action.uses) spent[action.name] = (spent[action.name] ?? 0) + 1;
      if (action.free) actor.freeActionRound = battle.round;
      else battle.action = 'special';
      log(battle, actor.name + ' uses ' + action.name + ' on ' + victims.map(entry => entry.name).join(', ') + '.');
      for (const target of victims) resolveAction(battle, actor, target, action, map, random);
      recordAction(battle, actor, {action: action.name, target: victims[0].name});
    });
    if (!action.free) return true;
  }
  return false;
}

// ── Terrain and reactions ──
/** The mouther turns the floor around it to dough. */
export const doughy = (battle, mover, cell) => !mover.flySpeed && battle.actors.some(source => source.id !== mover.id &&
  source.special === 'gibbering mouther|mm' && actorIsUp(source) && occupies(source) && distanceFt(source, cell) <= 10);

export const stuckFast = (actor, weapon) => Boolean(actor?.conditions?.some(effect => effect.stuck &&
  effect.stuck === weapon?.name?.replace(/ \(thrown\)$/i, '')));

const shieldTaken = (battle, target) => battle.actors.some(actor => actor.conditions?.some(effect => effect.stuckOn === target.id));

/** Gives up the weapon to get out of the grapple. It stays on the shield until pulled off or the kuo-toa drops. */
export function letGo(battle, actor) {
  const held = actor.conditions?.find(effect => effect.stuck && effect.grappler);
  if (!held) throw new Error('No weapon is stuck.');
  const holder = battle.actors.find(entry => entry.id === held.grappler);
  actor.conditions = actor.conditions.filter(effect => effect !== held);
  addCondition(battle, actor, 'Weapon stuck', 86400, {stuck: held.stuck, stuckOn: held.grappler, escape: held.escape, statusOnly: true, lifts: 'short'},
    actor.name + ' lets go of the ' + held.stuck + ', leaving it on ' + (holder?.name ?? 'the') + '’s shield.');
}

/** A kuo-toa catches a blade that misses on its sticky shield. */
export function monsterMiss(battle, attacker, target, weapon, {map, random}) {
  const dc = known(target)?.sticky;
  if (!dc || weapon.normalRange || weapon.unarmed || weapon.spellAttack || !actorIsUp(target) || !canReact(target) ||
      holding(battle, target) || shieldTaken(battle, target) || distanceFt(attacker, target) > 5) return;
  target.reactionUsed = true;
  const save = savingThrow(attacker, 'str', {battle, dc, map, random});
  log(battle, target.name + '’s sticky shield: ' + attacker.name + ' STR save ' + save.total + ' vs DC ' + dc + (save.saved ? ', succeeds.' : ', fails.'));
  if (save.saved) return;
  addCondition(battle, attacker, 'Grappled', 86400, {source: target.id, grappler: target.id, stuck: weapon.name.replace(/ \(thrown\)$/i, ''),
    escape: {ability: 'str', dc}}, attacker.name + '’s ' + weapon.name + ' is stuck fast to the shield, and they will not let go of it (escape DC ' + dc + ').');
}

function resolveAction(battle, actor, target, action, map, random) {
  const until = action.untilItsNextTurn || action.glare ? {until: {when: 'end', actor: actor.id, round: battle.round + 1}} : {};
  if (action.attack != null) {
    const roll = addSpellRollModifiers(actor,d20(action.attack, {actor, random, label: action.name}),'attack',random);
    const cover=coverBonus(battle,map,actor,target);
    const hit = roll.kept === 20 || roll.kept !== 1 && roll.total >= armorClass(target,battle)+cover;
    log(battle, action.name + ' vs ' + target.name + ' — ' + roll.total + (hit ? ', hit.' : ', miss.'));
    if (hit) {
      const retaliates=wildSurgeRetaliates(target);
      addCondition(battle,target,action.condition,3600,{source:actor.id,escape:action.escape});
      if (retaliates) wildSurgeRetaliation(battle,target,actor,map,random);
    }
    return;
  }
  const extra=action.save==='dex' ? coverBonus(battle,map,actor,target) : 0;
  const save = savingThrow(target, action.save, {battle, dc: action.dc, map, random, extra, frighten: action.condition === 'Frightened' || Boolean(action.glare)});
  log(battle, target.name + ' ' + action.save.toUpperCase() + ' save ' + save.total + ' vs DC ' + action.dc + (save.saved ? ', succeeds.' : ', fails.'));
  if (action.glare) {
    if (save.saved) {(target.inured ??= {})[action.name] = (battle.elapsed ?? 0) + 86400; return;}
    addCondition(battle, target, 'Frightened', 12, {source: actor.id, ...until});
    if (save.total <= action.dc - 5) addCondition(battle, target, 'Paralyzed', 12, {source: actor.id, ...until});
    return;
  }
  if (save.saved && action.inures) (target.inured ??= {})[action.name] = (battle.elapsed ?? 0) + action.inures;
  if (!save.saved && action.damage) {
    const roll = rollDice(action.damage, {random, label: actor.name + ' · ' + action.name});
    recordDamage(battle, target, roll.total, action.type, roll.breakdown, false, random, actor, {map});
    // Something that doesn't feel the cold isn't frozen by it.
    if ((target.immune ?? []).includes(action.type) || !actorIsUp(target)) return;
  }
  if (!save.saved) addCondition(battle, target, action.condition, 60, {source: actor.id, ...until, ...(action.mods ? {mods:action.mods} : {}),
    ...(action.repeat ? {repeatSave: action.save, dc: action.dc} : {})});
}
