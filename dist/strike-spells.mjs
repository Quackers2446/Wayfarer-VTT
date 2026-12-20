import {addCondition,actorIsUp,autoFailsSave,distanceFt,endConcentration,joinInitiative,lineClear,log,occupies,recordDamage,removeCondition,rollDice,saveDamageOutcome,savingThrow} from './combat.mjs';
import {sizeRank} from './actor-space.mjs';
import {forcedMove} from './forced-movement.mjs';
import {adventureBoard} from './adventure-triggers.mjs';
import {captureSave} from './action-events.mjs';

const impactDice={
  searing: slot=>[slot+'d6','fire'],
  thunderous: ()=>['2d6','thunder'],
  wrathful: ()=>['1d6','psychic'],
};

function damage(battle,source,target,name,formula,type,map,random,critical=false) {
  const roll=rollDice(formula,{random,doubleDice:critical,label:name+' damage'});
  recordDamage(battle,target,roll.total,type,name+' '+roll.breakdown,critical,random,source,{magical:true,spell:true,map});
}

function strikeSave(battle,target,ability,dc,map,random,options={}) {
  const automatic=autoFailsSave(target,ability) || target.hp===0 && ['str','dex'].includes(ability);
  const save=automatic ? null : savingThrow(target,ability,{battle,dc,map,random,...options});
  if (automatic) captureSave(battle,target,ability,false,dc);
  log(battle,target.name+' '+ability.toUpperCase()+' save vs DC '+dc+' · '+(save?.saved?'succeeds.':'fails.'));
  return save;
}

function endStrike(battle,caster,effect) {
  if (caster?.concentration?.name===effect.spellName) endConcentration(battle,caster);
}

export function applyStrikeSpell(battle,caster,target,ranged,critical,map,random) {
  const effect=caster.conditions?.find(entry=>entry.strike);
  if (!effect) return;
  const {kind,slot,dc}=effect.strike;
  if ((kind==='hail' && !ranged) || (['searing','thunderous','wrathful'].includes(kind) && ranged)) return;
  removeCondition(caster,effect);
  map ??= adventureBoard(battle);
  const spellName=effect.name;
  const ongoing={source:caster.id,concentration:caster.id,spell:effect.spell,spellName,spellLevel:effect.spellLevel};
  const duration=Math.max(1,effect.expires-(battle.elapsed ?? 0));
  const impact=impactDice[kind]?.(slot);
  if (impact && !target.dead) damage(battle,caster,target,spellName,...impact,map,random,critical);

  if (kind==='hail') {
    const roll=rollDice(Math.min(6,slot)+'d10',{random,label:spellName+' damage'});
    for (const creature of battle.actors.filter(actor=>occupies(actor) && (actor.sceneKey ?? map?.key)===(target.sceneKey ?? map?.key) &&
      distanceFt(target,actor)<=5 && lineClear(battle,target,actor,map))) {
      const save=strikeSave(battle,creature,'dex',dc,map,random,{damaging:true});
      const {scale,note}=saveDamageOutcome(creature,'dex',save,true);
      recordDamage(battle,creature,Math.floor(roll.total*scale),'piercing',[spellName+' '+roll.breakdown,note].filter(Boolean).join(' · '),false,random,caster,{magical:true,spell:true,map});
      if (battle.round && caster.side==='party' && creature.side==='hostile' && !creature.dead) joinInitiative(battle,creature,random);
    }
  } else if (actorIsUp(target)) {
    if (kind==='searing') {
      addCondition(battle,target,spellName,duration,{...ongoing,statusOnly:true,escape:{},extinguish:true,strikeTick:{save:'con',dc,formula:'1d6',type:'fire'}});
      return;
    }
    if (kind==='thunderous' && !strikeSave(battle,target,'str',dc,map,random)?.saved) {
      if (map) forcedMove(battle,target,caster,10,map,{mode:'away',random});
      if (!(target.conditionImmune ?? []).includes('prone')) target.prone=true;
    }
    if (kind==='wrathful' && !strikeSave(battle,target,'wis',dc,map,random,{frighten:true})?.saved &&
      addCondition(battle,target,'Frightened',duration,{...ongoing,escape:{ability:'wis',dc}})) return;
    if (kind==='ensnaring' && !strikeSave(battle,target,'str',dc,map,random,{advantage:sizeRank(target)>=3})?.saved &&
      addCondition(battle,target,'Restrained',duration,{...ongoing,escape:{ability:'str',dc},strikeTick:{formula:slot+'d6',type:'piercing'}})) return;
  }
  endStrike(battle,caster,ongoing);
}

export function resolveStrikeTurn(battle,target,random) {
  const map=adventureBoard(battle);
  for (const effect of [...(target.conditions ?? [])]) {
    if (!effect.strikeTick || !actorIsUp(target)) continue;
    const source=battle.actors.find(actor=>actor.id===effect.source);
    if (source?.concentration?.name!==effect.spellName) continue;
    const {save,dc,formula,type}=effect.strikeTick;
    if (save && strikeSave(battle,target,save,dc,map,random,{damaging:true})?.saved) endStrike(battle,source,effect);
    else damage(battle,source,target,effect.spellName,formula,type,map,random);
  }
}
