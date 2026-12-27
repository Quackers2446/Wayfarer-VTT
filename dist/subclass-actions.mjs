// Subclass abilities with a button: Channel Divinity options, a Frenzy or War Priest strike.  The passive
// ones are in subclass-passives.mjs.
import {actorIsUp,addCondition,applyDamage,canSee,distanceFt,heal,log,occupies,recordDamage,rollDice,saveDamageOutcome,savingThrow} from './combat.mjs';
import {captureImpact} from './action-events.mjs';
import {levelOf,isRaging} from './class-core.mjs';
import {allied} from './subclass-passives.mjs';

const channel=(id,name,feature,extra={})=>({id,name,feature,timing:'action',resource:'channelDivinity',cost:1,...extra});

export const subclassDefinitions=[
  channel('preserve-life','Channel Divinity · Preserve Life','Channel Divinity: Preserve Life',{outOfCombat:true}),
  channel('radiance-dawn','Channel Divinity · Radiance of the Dawn','Channel Divinity: Radiance of the Dawn'),
  channel('sacred-weapon','Channel Divinity · Sacred Weapon','Sacred Weapon'),
  channel('turn-unholy','Channel Divinity · Turn the Unholy','Turn the Unholy'),
  channel('turn-faithless','Channel Divinity · Turn the Faithless','Turn the Faithless'),
  channel('natures-wrath','Channel Divinity · Nature’s Wrath',"Nature's Wrath",{target:'enemy'}),
  channel('vow-of-enmity','Channel Divinity · Vow of Enmity','Vow of Enmity',{timing:'bonus',target:'enemy'}),
  {id:'guided-strike',name:'Arm Guided Strike',feature:'Channel Divinity: Guided Strike',timing:'free',outOfCombat:true},
  // These two are attacks: the panel asks for a weapon and a target.
  {id:'frenzy',name:'Frenzy · melee attack',feature:'Frenzy',timing:'bonus',attack:true,weapons:'melee'},
  {id:'war-priest',name:'War Priest · extra attack',feature:'War Priest',timing:'bonus',attack:true,weapons:'any',resource:'warPriest',cost:1},
];
const ids=new Set(subclassDefinitions.map(entry=>entry.id));
const turnKinds={'turn-unholy':['fiend','undead'],'turn-faithless':['fey','fiend']};

const enemies=(battle,actor,feet)=>battle.actors.filter(target=>!allied(actor,target) && target.side!=='neutral' &&
  actorIsUp(target) && occupies(target) && distanceFt(actor,target)<=feet);
const hurtAllies=(battle,actor)=>battle.actors.filter(target=>allied(actor,target) && !target.dead && occupies(target) &&
  distanceFt(actor,target)<=30 && target.hp<Math.floor(target.maxHp/2) &&
  !['undead','construct'].includes(String(target.creatureType ?? '').toLowerCase()));
const turnable=(battle,actor,id)=>enemies(battle,actor,30).filter(target=>turnKinds[id].includes(String(target.creatureType ?? '').toLowerCase()));

export const subclassVisible=definition=>ids.has(definition.id);
/** Only Frenzy waits on something else: the rage. */
export const subclassHidden=(actor,definition)=>definition.id==='frenzy' && !isRaging(actor);

export function subclassReason(actor,battle,definition) {
  if (definition.resource==='channelDivinity' && !(actor.resources?.channelDivinity?.current>0)) return 'No Channel Divinity uses remain.';
  if (definition.id==='preserve-life' && !hurtAllies(battle,actor).length) return 'Nobody within 30 feet is below half their hit points.';
  if (definition.id==='radiance-dawn' && !enemies(battle,actor,30).length) return 'No foe within 30 feet.';
  if (turnKinds[definition.id] && !turnable(battle,actor,definition.id).length) return 'Nothing here to turn within 30 feet.';
  return '';
}

const dcOf=actor=>{
  if (!Number.isFinite(actor.spellDC)) throw Error('Complete this character’s spell save DC on the sheet.');
  return actor.spellDC;
};
function inReach(battle,actor,target,map) {
  if (!target || allied(actor,target) || !actorIsUp(target) || !occupies(target) || distanceFt(actor,target)>10 ||
      !canSee(battle,actor,target,map)) throw Error('Choose a foe you can see within 10 feet.');
}

/** Run a button ability.  Returns false when the id belongs elsewhere. */
export function useSubclassAbility(battle,actor,definition,options,random) {
  const {id}=definition,{map,target}=options;
  if (!ids.has(id) || definition.attack) return false;
  if (id==='guided-strike') {
    actor.guidedStrikeArmed=!actor.guidedStrikeArmed;
    log(battle,actor.name+(actor.guidedStrikeArmed ? ' readies' : ' sets aside')+' Guided Strike.');
    return true;
  }
  const reason=subclassReason(actor,battle,definition);
  if (reason) throw Error(reason);
  if (definition.target) inReach(battle,actor,target,map);
  const dc=['radiance-dawn','natures-wrath'].includes(id) || turnKinds[id] ? dcOf(actor) : null;
  actor.resources.channelDivinity.current-=1;
  if (battle.round) {
    if (definition.timing==='action') battle.action='feature';
    else battle.bonusUsed=true;
  }
  log(battle,actor.name+' uses '+definition.name.replace('Channel Divinity · ','Channel Divinity: ')+(target && definition.target ? ' on '+target.name : '')+'.');

  if (id==='preserve-life') {
    // Five hit points a cleric level, to whoever is worst off, none past half.
    let left=5*levelOf(actor,'Cleric');
    for (const creature of hurtAllies(battle,actor).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)) {
      const restored=heal(creature,Math.min(left,Math.floor(creature.maxHp/2)-creature.hp));
      if (!restored) continue;
      left-=restored;
      captureImpact(battle,creature,{amount:restored,healing:true});
      log(battle,creature.name+' regains '+restored+' HP.');
      if (left<=0) break;
    }
  } else if (id==='radiance-dawn') {
    const roll=rollDice('2d10+'+levelOf(actor,'Cleric'),{random,label:'Radiance of the Dawn'});
    for (const creature of enemies(battle,actor,30)) {
      const save=savingThrow(creature,'con',{battle,map,random,dc});
      const {scale,note}=saveDamageOutcome(creature,'con',save,true);
      recordDamage(battle,creature,Math.floor(roll.total*scale),'radiant',[roll.breakdown,note].filter(Boolean).join(' · '),false,random,actor,{magical:true,map});
    }
  } else if (id==='sacred-weapon') {
    addCondition(battle,actor,'Sacred Weapon',60,{source:actor.id,statusOnly:true});
  } else if (turnKinds[id]) {
    for (const creature of turnable(battle,actor,id)) {
      if (savingThrow(creature,'wis',{battle,map,random,dc}).saved) {
        log(battle,creature.name+' resists.');
        continue;
      }
      addCondition(battle,creature,'Turned',60,{source:actor.id,ends:{onDamaged:true},mods:{noReactions:true},
        summary:'Turned: flees, takes only the Dash or Dodge action, no reactions. Ends if it takes damage.'});
    }
  } else if (id==='natures-wrath') {
    const ability=(target.saves?.str ?? target.ability?.str ?? 0)>=(target.saves?.dex ?? target.ability?.dex ?? 0) ? 'str' : 'dex';
    if (!savingThrow(target,ability,{battle,map,random,dc}).saved) {
      addCondition(battle,target,'Restrained',60,{source:actor.id,repeatSave:ability,dc});
    }
  } else if (id==='vow-of-enmity') {
    addCondition(battle,actor,'Vow of Enmity',60,{source:actor.id,statusOnly:true,vow:target.id});
  }
  return true;
}
