import {captureImpact} from './action-events.mjs';
import {sizeRank} from './actor-space.mjs';
import {canReact} from './conditions.mjs';
import {actorIsUp,addCondition,canSee,canStand,distanceFt,heal,incapacitated,lineClear,log,occupies,rollDice,savingThrow} from './combat.mjs';
import {sameParty} from './parties.mjs';
import {adventureBoard} from './adventure-triggers.mjs';
import {shapeCells} from './spell-shapes.mjs';
import {spawnSummons,summonFits,summonForms} from './summons.mjs';

const extraplanar = new Set(['aberration','celestial','elemental','fey','fiend']);
const spiritTints={Bear:'#c18f5144',Hawk:'#72abd244',Unicorn:'#ac8dd944'};
export const spiritChoices=Object.keys(spiritTints);

export function callWildCompanion(battle,actor,{map,square,form},random) {
  const spec={profile:'familiar',name:'Wild Companion',hp:1,ac:11,speed:10,attacks:[]};
  if (!square || !map || distanceFt(actor,square)>10 || !canSee(battle,actor,square,map) ||
      !summonForms('familiar').includes(form) || !summonFits(battle,spec,square,map,form,1)) {
    throw Error('Choose a familiar form and an unoccupied, visible space within 10 feet.');
  }
  const rule={name:'Wild Companion',reference:'tce|wild companion',level:1,duration:Math.floor(actor.classRules.levels.Druid/2)*3600};
  spawnSummons(battle,actor,rule,spec,square,1,{map,form,type:'fey',canStand,random});
}

const onScene=(first,second,map)=> (first.sceneKey ?? map?.key)===(second.sceneKey ?? map?.key);
const within=(actor,target,feet,map)=>occupies(target) && onScene(actor,target,map) && distanceFt(actor,target)<=feet;
const conscious=(actor)=>actorIsUp(actor) && occupies(actor) && !incapacitated(actor);
const advantageOn=(abilities)=>Object.fromEntries(abilities.map(ability=>[ability,'adv']));

const sensed=new Set(['celestial','fiend','undead']);
export function divineSense(battle,actor,map) {
  const found=battle.actors.filter(target=>target!==actor && !target.dead && within(actor,target,60,map) &&
    sensed.has(String(target.creatureType).toLowerCase()) && lineClear(battle,actor,target,map));
  log(battle,actor.name+' opens their Divine Sense: '+(found.length ? found.map(target=>
    String(target.creatureType).toLowerCase()+' '+distanceFt(actor,target)+' ft away at '+(target.x+1)+', '+(target.y+1)).join('; ') :
    'no celestial, fiend or undead within 60 ft')+'.');
}

export function watchersWill(battle,actor,targets,map) {
  const chosen=[...new Set(targets ?? [])].filter(target=>target!==actor);
  const maximum=Math.max(1,actor.ability?.cha ?? 0);
  if (chosen.length>maximum || chosen.some(target=>!within(actor,target,30,map) || target.dead || !canSee(battle,actor,target,map))) {
    throw Error('Choose up to '+maximum+' visible creatures within 30 feet.');
  }
  for (const target of [actor,...chosen]) addCondition(battle,target,"Watcher's Will",60,{
    source:actor.id,mods:{save:advantageOn(['int','wis','cha'])},statusOnly:true});
  log(battle,actor.name+" invokes Watcher's Will.");
}

export function abjureExtraplanar(battle,actor,map,random) {
  const targets=battle.actors.filter(target=>target!==actor && actorIsUp(target) && within(actor,target,30,map) &&
    extraplanar.has(String(target.creatureType).toLowerCase()) && !target.conditions?.some(effect=>effect.name==='Deafened'));
  if (!targets.length) throw Error('No extraplanar creatures can hear you within 30 feet.');
  log(battle,actor.name+' uses Abjure the Extraplanar.');
  for (const target of targets) {
    if (!savingThrow(target,'wis',{battle,map,random,dc:actor.spellDC}).saved) {
      addCondition(battle,target,'Turned',60,{source:actor.id,ends:{onDamaged:true},mods:{noReactions:true}});
    }
  }
}

export function momentaryStasis(battle,actor,target,map,random) {
  if (!target || !actorIsUp(target) || !within(actor,target,60,map) ||
      sizeRank(target)>sizeRank({creatureSize:'L'}) || !canSee(battle,actor,target,map)) {
    throw Error('Choose a visible Large or smaller creature within 60 feet.');
  }
  const save=savingThrow(target,'con',{battle,map,random,dc:actor.spellDC});
  if (!save.saved) addCondition(battle,target,'Momentary Stasis',12,{source:actor.id,statusOnly:true,
    ...(battle.round ? {until:{when:'end',actor:actor.id,round:battle.round+1}} : {}),
    mods:{incapacitated:true,speedZero:true},ends:{onDamaged:true}});
  log(battle,target.name+(save.saved ? ' resists Momentary Stasis.' : ' is held in Momentary Stasis.'));
}

export function tryChronalShift(battle,roller,roll,succeeded,map,random) {
  if (!battle || !occupies(roller) || roll.chronalShift) return;
  map??=adventureBoard(battle);
  const wizard=battle.actors.find(actor=>actor.chronalShiftArmed && actor.resources?.chronalShift?.current>0 &&
    actor.classRules?.traits?.includes('Chronal Shift') && conscious(actor) && canReact(actor) &&
    (actor===roller || map && within(actor,roller,30,map) && canSee(battle,actor,roller,map)) &&
    (sameParty(actor,roller) ? !succeeded : succeeded && roller.side!=='neutral'));
  if (!wizard) return;
  wizard.resources.chronalShift.current--;
  wizard.chronalShiftArmed=false;
  if (battle.round) wizard.reactionUsed=true;
  const prior=roll.kept;
  const {value}=rerollCheck(roll,random);
  roll.chronalShift=true;
  roll.breakdown+=' (Chronal Shift '+prior+' → '+value+')';
  log(battle,wizard.name+' uses Chronal Shift on '+roller.name+'.');
}

function rerollCheck(roll,random) {
  const count=roll.dice?.rolls.length ?? 1;
  const faces=Array.from({length:count},()=>rollDice('1d20',{random,label:'Chronal Shift'}).total);
  const value=roll.dice?.preferHigher ? Math.max(...faces) : Math.min(...faces);
  const floor=roll.dice?.abilityFloor ?? 0;
  roll.total+=Math.max(value,floor)-Math.max(roll.kept,floor);
  roll.kept=value;
  return {value};
}

const activeSpirit=(battle,zone)=>zone.spirit && zone.expires>(battle.elapsed ?? 0) &&
  battle.actors.some(actor=>actor.id===zone.caster && conscious(actor) && (actor.sceneKey ?? zone.sceneKey)===zone.sceneKey);
export const ownedSpirit=(battle,actor)=>battle.spellZones?.find(zone=>zone.caster===actor.id && activeSpirit(battle,zone));

export function clearLostSpirits(battle) {
  if (battle.spellZones?.some(zone=>zone.spirit && !activeSpirit(battle,zone))) {
    battle.spellZones=battle.spellZones.filter(zone=>!zone.spirit || activeSpirit(battle,zone));
  }
}

export function placeSpirit(battle,actor,spirit,square,map,moving=false) {
  const previous=ownedSpirit(battle,actor);
  const origin=moving ? previous?.square : actor;
  if (!origin || !square || !map || !Number.isInteger(square.x) || !Number.isInteger(square.y) ||
      square.x<0 || square.y<0 || square.x>=map.cols || square.y>=map.rows ||
      distanceFt(origin,square)>60 || !canSee(battle,actor,square,map)) {
    throw Error('Choose a visible point within 60 feet.');
  }
  const kind=moving ? previous.spirit : spirit;
  if (!spiritChoices.includes(kind)) throw Error('Choose Bear, Hawk, or Unicorn.');
  const cells=[...shapeCells({shape:'circle',radius:30},square,square,map)];
  const zone={id:'spirit-totem:'+actor.id,caster:actor.id,name:kind+' Spirit',spirit:kind,sceneKey:map.key,
    expires:moving ? previous.expires : (battle.elapsed ?? 0)+60,square,cells,tint:spiritTints[kind],blocksVision:false};
  battle.spellZones=[...(battle.spellZones ?? []).filter(entry=>entry.id!==zone.id),zone];
  if (!moving && kind==='Bear') for (const ally of battle.actors) {
    if (!ally.dead && sameParty(ally,actor) && inSpirit(zone,ally) && (ally.tempHp ?? 0)<5+actor.classRules.levels.Druid) {
      ally.tempHp=5+actor.classRules.levels.Druid;
      delete ally.tempExpires;
      delete ally.agathys;
    }
  }
  log(battle,actor.name+(moving ? ' moves the ' : ' summons the ')+zone.name+'.');
}

const inSpirit=(zone,actor)=>occupies(actor) && (actor.sceneKey ?? zone.sceneKey)===zone.sceneKey && distanceFt(zone.square,actor)<=30;
export function spiritCheck(battle,actor,spirit) {
  return Boolean(battle?.spellZones?.some(zone=>zone.spirit===spirit && activeSpirit(battle,zone) && inSpirit(zone,actor) &&
    sameParty(actor,battle.actors.find(owner=>owner.id===zone.caster))));
}

export function hawkAdvantage(battle,attacker,target,alreadyAdvantaged) {
  if (alreadyAdvantaged) return false;
  const zone=battle.spellZones?.find(entry=>entry.spirit==='Hawk' && activeSpirit(battle,entry) && inSpirit(entry,target) &&
    battle.actors.some(owner=>owner.id===entry.caster && sameParty(attacker,owner) && canReact(owner)));
  if (!zone) return false;
  const druid=battle.actors.find(owner=>owner.id===zone.caster);
  if (battle.round) druid.reactionUsed=true;
  log(battle,druid.name+' grants advantage with Hawk Spirit.');
  return true;
}

export function unicornHealing(battle,caster) {
  const zone=ownedSpirit(battle,caster);
  if (zone?.spirit!=='Unicorn') return;
  for (const target of battle.actors.filter(actor=>!actor.dead && sameParty(actor,caster) && inSpirit(zone,actor))) {
    const amount=heal(target,caster.classRules.levels.Druid);
    if (!amount) continue;
    captureImpact(battle,target,{amount,healing:true});
    log(battle,target.name+' regains '+amount+' HP from Unicorn Spirit.');
  }
}
