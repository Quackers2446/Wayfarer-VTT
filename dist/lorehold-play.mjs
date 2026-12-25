import {actorIsUp,addCondition,approachPath,canSee,canStand,condition,distanceFt,heal,incapacitated,lineClear,
  log,makeActor,moveLeft,moveToken,occupies,placeToken,removeCondition,rollDice,rollStrike,savingThrow,turnAction} from './combat.mjs';
import {autoFailsSave,canReact,syncStatusHp} from './conditions.mjs';
import {hasClassTrait} from './class-core.mjs';
import {sameParty} from './parties.mjs';
import {cellsNearSpawn} from './spawn-points.mjs';

export const loreholdSpirits=['Healer','Sage','Warrior'];
export const historyBenefits=['Luck','Resistance','Swiftness'];
export const loreholdCompanion=(battle,owner)=>battle?.actors.find(actor=>actor.loreholdOwner===owner.id && actorIsUp(actor));
const turnStamp=battle=>[battle.combatId,battle.round,battle.turn].join(':');
const hasLesson=(actor,spirit)=>actor?.loreholdLessons===spirit && hasClassTrait(actor,'Lessons of the Past');
const slotRank=(actor,option)=>option==='pact' ? actor.resources?.pactMagic?.slotLevel : Number(option);
const slotPool=(actor,option)=>option==='pact' ? actor.resources?.pactMagic : actor.slots[option];
const spellRanks=new WeakMap();

export function withLoreholdSpellRank(actor,rank,run) {
  if (!hasLesson(actor,'Sage')) return run();
  const prior=spellRanks.get(actor);
  spellRanks.set(actor,rank);
  try {return run();}
  finally {if (prior==null) spellRanks.delete(actor);else spellRanks.set(actor,prior);}
}

export function loreholdSageDamage(battle,actor,spellLevel,random) {
  if (!hasLesson(actor,'Sage') || !((spellLevel ?? spellRanks.get(actor))>0)) return null;
  const stamp=turnStamp(battle);
  if (battle.round && actor.loreholdSageStamp===stamp) return null;
  actor.loreholdSageStamp=stamp;
  return rollDice('1d8',{random,label:'Lessons of the Past · Sage'});
}

export function markLoreholdCantrip(battle,actor,spell,options) {
  if (battle.round && spell.level===0 && spell.timing==='action' && options.metamagic!=='quickened' &&
      battle.action==='cast' && hasLesson(actor,'Warrior')) actor.loreholdCantrip=turnStamp(battle);
}
export const hasLoreholdStrike=(battle,actor)=>battle.round && hasLesson(actor,'Warrior') &&
  actor.loreholdCantrip===turnStamp(battle);

function loreholdScores(actor) {
  const ability=actor.ability?.[actor.classRules?.lorehold?.ability];
  return {attack:Number.isFinite(ability) ? ability+(actor.proficiency??2) : actor.spellAttack,
    dc:Number.isFinite(ability) ? 8+ability+(actor.proficiency??2) : actor.spellDC};
}

export function dismissLoreholdCompanion(battle,actor) {
  if (actor.loreholdOwner) {
    actor.dismissed=true;
    actor.dead=true;
    actor.hp=0;
    actor.x=actor.y=null;
    log(battle,actor.name+' becomes an inert statue.');
    return;
  }
  for (const ally of battle.actors.filter(entry=>entry.loreholdOwner===actor.id && !entry.dismissed)) dismissLoreholdCompanion(battle,ally);
}

export function bindLoreholdCompanion(battle,owner,spirit,square,map) {
  if (!owner.loreholdRestReady || battle.round) throw Error('Complete a short or long rest before bonding a companion.');
  if (!loreholdSpirits.includes(spirit)) throw Error('Choose a Healer, Sage, or Warrior spirit.');
  if (!square || !occupies(owner) || !Number.isInteger(square.x) || !Number.isInteger(square.y) ||
      distanceFt(owner,square)>10 || !lineClear(battle,owner,square,map)) {
    throw Error('Choose a freestanding Medium statue within 10 feet.');
  }
  const old=loreholdCompanion(battle,owner);
  const pb=owner.proficiency??2,hp=5+5*owner.classRules.lorehold.level;
  const actor=makeActor({
    name:spirit+' Ancient Companion',id:'lorehold:'+owner.id+':'+crypto.randomUUID(),
    statName:'Ancient Companion',source:'UAMagesOfStrixhaven',side:'party',partyId:owner.partyId,sceneKey:map.key,
    summoner:owner.id,loreholdOwner:owner.id,loreholdSpirit:spirit,creatureType:'construct',
    hp,maxHp:hp,ac:spirit==='Warrior'?16:14,dex:9,strength:14,speed:30,proficiency:pb,
    ability:{str:2,dex:-1,con:2,int:2,wis:2,cha:0},saves:{con:2+pb,int:2+pb,wis:2+pb},
    skillBonuses:{history:2+pb,perception:2+2*pb},passivePerception:12+2*pb,
    immune:['poison'],conditionImmune:['charmed','exhaustion'],
    attacks:[{name:'Spirit Strike',bonus:loreholdScores(owner).attack,reach:5,damage:'1d8+'+(2+pb),type:'force',magical:true}],
  });
  const board=old ? {...battle,actors:battle.actors.filter(creature=>creature!==old)} : battle;
  if (!canStand(board,actor,square.x,square.y,map)) throw Error('The statue must stand on an open square.');
  if (old) dismissLoreholdCompanion(battle,old);
  placeToken(battle,actor,square.x,square.y,map);
  battle.actors.push(actor);
  delete owner.loreholdRestReady;
  owner.loreholdLessons=spirit;
  syncLoreholdLessons(battle,owner);
  log(battle,owner.name+' bonds with a '+spirit+' ancient spirit.');
  return actor;
}

export function syncLoreholdLessons(battle,owner) {
  const bonus=owner.loreholdLessons==='Healer' && hasClassTrait(owner,'Lessons of the Past') ? owner.classRules.lorehold.level : 0;
  const prior=condition(owner,'Lessons of the Past · Healer');
  if (prior?.mods.maxHpBonus===bonus || !prior && !bonus) return;
  if (prior) removeCondition(owner,prior);
  if (bonus) addCondition(battle,owner,'Lessons of the Past · Healer',0,{
    expires:Number.MAX_SAFE_INTEGER,statusOnly:true,mods:{maxHpBonus:bonus},
  });
  else syncStatusHp(owner);
}

export function loreholdHealing(actor,amount,random) {
  return amount>0 && actor.loreholdLessons==='Healer' && hasClassTrait(actor,'Lessons of the Past') ?
    amount+rollDice('1d8',{random,label:'Lessons of the Past · Healer'}).total : amount;
}

export function restoreLoreholdCompanion(battle,owner,option,map) {
  const companion=loreholdCompanion(battle,owner);
  if (!companion || !occupies(companion) || distanceFt(owner,companion)>5 || !lineClear(battle,owner,companion,map)) {
    throw Error('Move within touch reach of your Ancient Companion.');
  }
  const used=slotPool(owner,option),rank=slotRank(owner,option);
  if (!Number.isInteger(rank) || rank<1 || !used?.current) throw Error('Choose a spell slot to expend.');
  used.current--;
  log(battle,companion.name+' regains '+heal(companion,10*rank)+' hit points.');
}

export function orderLoreholdCompanion(battle,owner,order,target) {
  const companion=loreholdCompanion(battle,owner);
  if (!companion) throw Error('Bond with an Ancient Companion before commanding it.');
  if (order==='light' && (companion.loreholdSpirit!=='Healer' || !target || !sameParty(companion,target))) {
    throw Error('Choose someone to receive the Healer’s Light.');
  }
  if (order==='strike' && (!target || sameParty(companion,target) || target.side==='neutral')) throw Error('Choose an enemy for Spirit Strike.');
  if (!['strike','light','dash','disengage','dodge'].includes(order)) throw Error('Choose a companion command.');
  companion.loreholdOrder={order,target:target?.id,round:battle.round};
  log(battle,owner.name+' commands '+companion.name+'.');
}

export function followLoreholdCompanions(battle,map) {
  for (const companion of battle.actors.filter(actor=>actor.loreholdOwner && actorIsUp(actor))) {
    const owner=battle.actors.find(actor=>actor.id===companion.loreholdOwner);
    if (!owner || !occupies(owner) || distanceFt(owner,companion)<=10) continue;
    const spot=cellsNearSpawn(owner,map,cell=>canStand(battle,companion,cell.x,cell.y,map) &&
      lineClear(battle,owner,cell,map) && (!occupies(companion) || lineClear(battle,companion,cell,map)),2);
    if (spot) placeToken(battle,companion,spot.x,spot.y,map);
  }
}

export function runLoreholdCompanionTurn(battle,map,actor,random) {
  if (!actorIsUp(actor) || !occupies(actor) || incapacitated(actor) || battle.action) return;
  const owner=battle.actors.find(entry=>entry.id===actor.loreholdOwner);
  const command=actor.loreholdOrder?.round===battle.round ? actor.loreholdOrder : null;
  const order=command?.order ?? (owner && (!actorIsUp(owner) || incapacitated(owner)) ? 'strike' : 'dodge');
  const target=command?.target ? battle.actors.find(entry=>entry.id===command.target && actorIsUp(entry) && occupies(entry)) :
    order==='strike' ? battle.actors.find(entry=>entry.side==='hostile' && actorIsUp(entry) && occupies(entry) && battle.order.includes(entry.id)) : owner;
  if (target && occupies(target)) {
    const range=order==='light' ? 15 : 5;
    const reached=cell=>distanceFt(cell,target)<=range && canSee(battle,cell,target,map);
    if (!reached(actor) && moveLeft(battle,actor)) {
      const path=approachPath(battle,actor,map,cell=>reached({...actor,...cell}));
      const step=path?.path.findLast(cell=>cell.cost<=moveLeft(battle,actor) && canStand(battle,{...actor,onDeck:cell.onDeck},cell.x,cell.y,map));
      if (step) moveToken(battle,actor,step.x,step.y,map,{over:step.onDeck});
      if (battle.movement || battle.classReaction) return;
    }
    if (reached(actor) && order==='strike') {
      rollStrike(battle,actor,target,actor.attacks[0],{map},random);
      return;
    }
    if (reached(actor) && order==='light') {
      const amount=rollDice('1d8+'+actor.proficiency,{random,label:'Healer’s Light'}).total;
      if (amount>(target.tempHp??0)) {
        target.tempHp=amount;
        delete target.tempExpires;
        delete target.agathys;
      }
      battle.action='feature';
      log(battle,target.name+' gains '+amount+' temporary hit points from Healer’s Light.');
      return;
    }
  }
  turnAction(battle,actor,order==='dash' || order==='disengage' ? order : 'dodge');
}

const knowledge=new Set(['arcana','history','nature','religion']);
const wisdomSkills=new Set(['animal handling','insight','medicine','perception','survival']);
export function loreholdCheck(battle,actor,skill) {
  const sage=(battle?.actors ?? []).some(ally=>ally.loreholdSpirit==='Sage' && actorIsUp(ally) &&
    occupies(ally) && occupies(actor) && sameParty(ally,actor) && distanceFt(actor,ally)<=15);
  return {bonus:sage && (knowledge.has(skill) || wisdomSkills.has(skill) || ['int','wis','investigation'].includes(skill)) ? 2 : 0,
    advantage:actor.loreholdLessons==='Sage' && hasClassTrait(actor,'Lessons of the Past') && knowledge.has(skill)};
}

export function loreholdSaveBonus(battle,actor,ability,damaging,random) {
  let extra=0;
  if (damaging && condition(actor,'History’s Whims')?.historyBenefit==='Luck') extra+=rollDice('1d6',{random,label:'History’s Whims · Luck'}).total;
  if (['str','dex'].includes(ability) && occupies(actor)) {
    const warrior=(battle?.actors ?? []).find(ally=>ally.loreholdSpirit==='Warrior' &&
      actorIsUp(ally) && occupies(ally) && sameParty(ally,actor) && canReact(ally) && distanceFt(ally,actor)<=5);
    if (warrior) {
      if (battle.round) warrior.reactionUsed=true;
      extra+=rollDice('1d4',{random,label:'Warrior’s Protection'}).total;
    }
  }
  return extra;
}

export function tryWarEchoes(battle,attacker,target,damageType,map,random) {
  if (!damageType || !battle.round || target.side==='neutral') return;
  const stamp=turnStamp(battle);
  const mage=battle.actors.find(actor=>actor.warEchoesArmed && actor.warEchoStamp!==stamp &&
    actor.resources?.warEchoes?.current>0 && hasClassTrait(actor,'War Echoes') && actorIsUp(actor) &&
    canReact(actor) && sameParty(actor,attacker) && !sameParty(actor,target) && canSee(battle,actor,attacker,map));
  if (!mage) return;
  const {dc}=loreholdScores(mage);
  if (!Number.isFinite(dc)) return;
  mage.reactionUsed=true;
  mage.warEchoStamp=stamp;
  mage.resources.warEchoes.current--;
  const saved=!autoFailsSave(target,'wis') && savingThrow(target,'wis',{battle,map,random,dc}).saved;
  log(battle,mage.name+' invokes War Echoes. '+target.name+(saved ? ' resists.' : ' is vulnerable to '+damageType+'.'));
  if (!saved) {
    removeCondition(target,condition(target,'War Echoes'));
    const round=battle.order.indexOf(target.id)>battle.turn ? battle.round : battle.round+1;
    addCondition(battle,target,'War Echoes',12,{statusOnly:true,source:mage.id,mods:{vulnerable:[damageType]},
      until:{actor:target.id,when:'end',round}});
  }
}

export function useHistoryWhims(battle,actor,benefit,slot,{renew=false}={}) {
  if (!historyBenefits.includes(benefit)) throw Error('Choose a History’s Whims benefit.');
  const state=actor.historyWhims;
  const active=state?.expires>(battle.elapsed??0);
  const stamp=turnStamp(battle);
  if (renew) {
    if (!active || state.turn===stamp || state.benefit===benefit) throw Error('Choose a different benefit on your next turn.');
  } else {
    if (active) throw Error('History’s Whims is already active.');
    const pool=actor.resources?.historyWhims;
    if (pool?.current>0) pool.current--;
    else {
      const used=slotPool(actor,slot);
      if (!(slotRank(actor,slot)>=4) || !used?.current) throw Error('Use a spell slot of level 4 or higher, or finish a long rest.');
      used.current--;
    }
  }
  actor.historyWhims={expires:renew ? state.expires : (battle.elapsed??0)+60,turn:stamp,benefit};
  removeCondition(actor,condition(actor,'History’s Whims'));
  const mods=benefit==='Resistance' ? {resist:['bludgeoning','piercing','slashing']} :
    benefit==='Swiftness' ? {speedBonus:15,noOpportunityAttacks:true} : {};
  addCondition(battle,actor,'History’s Whims',actor.historyWhims.expires-(battle.elapsed??0),{
    statusOnly:true,historyBenefit:benefit,mods,until:{actor:actor.id,round:battle.round+1,when:'start'},
  });
  log(battle,actor.name+' chooses '+benefit+' for History’s Whims.');
}
