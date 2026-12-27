import {catchAlight,surfaceTriggers} from './surfaces.mjs';
import {coverBonus,createCoverReader} from './combat-cover.mjs';
import {settleLightingZone} from './adventure-lighting.mjs';
import {actorPartyId} from './parties.mjs';
import {wildSurgeRetaliates,wildSurgeRetaliation} from './wild-magic-barbarian.mjs';
import {adventureBoard,bindAdventureBoard} from './adventure-triggers.mjs';
import {adventurePointCell} from './adventure-projection.mjs';
import {noteKennelAttack} from './kennel-wolves.mjs';
import {empoweredRerolls,prepareMetamagic,spendMetamagic} from "./metamagic.mjs";
import {deliverChannelMagic} from "./class-companions.mjs";
import {resistKnockdown} from './artificer-play.mjs';
import {savantRollBonus} from './artificer-rules.mjs';
// Data-driven spell engine (rule schema v2).  Pure: no DOM, randomness is injected, all state lives in `battle` (JSON).
// A rule is cast with castCustomSpell(); persistent areas live in battle.spellZones and are driven by customZoneTriggers().
import {resolveSpellAnimation,spellVisualEvent,formRule} from './spell-animation-library.mjs';
import {withMagic,actorIsUp,occupies,incapacitated,canTakeTurn,turnView,distanceFt,lineClear,canStand,rollDice,d20,armorClass,savingThrow,applyDamage,recordDamage,saveDamageOutcome,heal,log,checkCast,spendCast,startConcentration,endConcentration,addCondition,hasFeature,charmedBy,breakInvisibility,advanceTime,spendObjectAction,speedOf,addSpellRollModifiers,addInspiration,seekSpellAttack,resolveAttackHit,considerRiposte,attackMode,canSee,checkSpellTethers,joinInitiative,applyAttackRiders,fleeFrom,condition as getCondition,removeCondition,weaponAttackForSpell,criticalLands,placeToken} from './combat.mjs';
import {isFloatingDisk,hopeful} from './utility-spells.mjs';
import {heldActions} from './held-spells.mjs';
import {ceilingOverActor} from './elevation.mjs';
import {heatMetalEquipment,heatMetalContact,spellSustainActions,meteorsFree} from './spell-sustain.mjs';
import {containsCell,actorCells} from './actor-space.mjs';
import {mapFloor,crossesMapWall} from './map-walls.mjs';
import {captureImpact,captureSave,recordAction,withActionEvent} from './action-events.mjs';
import {customSpellRule} from './spell-rule-store.mjs';
import {migrateRule} from './spell-rule-schema.mjs';
import {shapeCells,lineSquares,isAimed,directional,originatesAtCaster,pointCount,pointsConnected} from './spell-shapes.mjs';
import {aimAt,areaLift,reachOf,lifted,zoneReaches} from './area-height.mjs';
import {scaledTargets,scaledSize,scaledDuration,extraSlots,casterTier} from './spell-scaling.mjs';
import {autoFailsSave,endStatuses,modsOf,syncStatusHp} from './conditions.mjs';
import {fireReactions, silveryBarbsRef, tryCounterspell} from './reactions.mjs';
import {loreholdHealing,tryWarEchoes} from './lorehold-play.mjs';
import {hawkAdvantage,unicornHealing} from './subclass-play.mjs';
import {forcedMove} from './forced-movement.mjs';
import {spawnSummons,summonedBy,summonForms,summonFits,familiarComponents,consumeFamiliarComponents} from './summons.mjs';
import {ruleKey} from './spell-rule-schema.mjs';
import {finishResurrection,specialSpells} from './greater-spells.mjs';
import {expireShelters,hutDuration,makeShelter,shelterBlocksPath,tinyHutRitual} from './camp-shelter.mjs';
import {consumeDiamonds,curableConditions,diamondPayment,resurrectionTarget,reviveInPlace,restoreCondition} from './spell-recovery.mjs';
import {noteLeap} from './vernalbloom-combat.mjs';
import {blessedHealer,healingBonus,potentCantrip,raiseArcaneWard,schoolCode,sculptedFrom,spellDamageBonus} from './subclass-passives.mjs';
import {spellByKey} from './rules-library.mjs';
export {lineSquares};
const key=(x,y)=>x+':'+y;
const isMagicMissile=rule=>ruleKey(rule.name)==='magic missile';

// ───────────── geometry helpers ─────────────
// The rule with radius/side/length grown for the slot actually used.
export function sizedRule(rule,slot){
 if(!rule.scale)return rule;
 const sized={...rule};for(const field of ['radius','side','length'])if(rule[field]!=null)sized[field]=scaledSize(rule,field,slot);return sized;
}
export function customSpellCells(rule,caster,square,map,options={}){return shapeCells(rule.version===2?rule:migrateRule(rule),caster,square,map,options);}
const touches=(actor,cells)=>actorCells(actor).some(cell=>cells.includes?cells.includes(key(cell.x,cell.y)):cells.has(key(cell.x,cell.y)))&&(cells.reaches?.(actor)??true);
// Inside a lasting zone: on one of its squares, at a height it fills.
const within=(battle,map,zone,actor,cells=zone.cells)=>touches(actor,cells)&&zoneReaches(battle,map??adventureBoard(battle),zone,actor);
// The squares of an area, noting which heights on them it reaches.
const areaOf=(battle,map,rule,caster,square,options={})=>lifted(shapeCells(rule,caster,square,map,options),square&&map ? reachOf(battle,map,rule,caster,square,options) : undefined);
const upgradeZone=zone=>{if(zone.rule&&zone.rule.version!==2)zone.rule=migrateRule(zone.rule);return zone.rule;};

// ───────────── formula helpers ─────────────
function stepFormula(base,upcast,count){const term=upcast?.replace(/\s+/g,'').replace(/[−–]/g,'-');return base+(term?Array.from({length:count},()=>/^[+-]/.test(term)?term:'+'+term).join(''):'');}
function componentFormula(component,rule,slot,level,ability){
 const extra=rule.level===0&&component.scaleWithCaster?casterTier(level):Math.floor(extraSlots(rule,slot)/(component.upcastStep??1));
 return stepFormula(component.formula,component.upcast,extra)+(component.addAbility?(ability>=0?'+':'')+ability:'');
}

/** The damage one creature would face from each on-cast damage block of a rule (aim preview; nothing is rolled). */
export function spellDamagePreview(rule,slot,caster,target) {
 const agonizing=ruleKey(rule.name)==='eldritch blast'&&hasFeature(caster,'Agonizing Blast')&&Number.isFinite(caster.spellAbility);
 return (rule.effects??[]).filter(block=>block.damage?.length&&(block.trigger??'cast')==='cast'&&block.kind!=='healing'&&!block.healPool&&!block.sleepPool&&!block.chaos&&!block.prismatic)
  .map(block=>({halfOnSave:block.onSave==='half',save:block.save||'',parts:block.damage.map(component=>{
   if(component.fullHpDie&&target&&target.hp>=target.maxHp)component={...component,
    formula:component.formula.replace(/d\d+/i,'d'+component.fullHpDie),upcast:component.upcast?.replace(/d\d+/i,'d'+component.fullHpDie)};
   return {type:component.type,formula:componentFormula(agonizing?{...component,addAbility:true}:component,rule,slot,caster.level??1,caster.spellAbility)};
  })}));
}

// ───────────── statuses ─────────────
function compileStatus(spec,ctx){
 const {rule,slot,reaction}=ctx,extra=extraSlots(rule,slot),mods={};
 for(const field of ['acBonus','acBase','speedBonus','speedMultiplier','jumpMultiplier','flySpeed','attack','attackedBy','attackedNear','attackedFar','check','save','saveBonus','immune','vulnerable','resistAll','autoFail','noReactions','noOpportunityAttacks','incapacitated','speedZero','negateFall','extraAction','images','exhale','retaliation','blockMagicMissile','regen','noSpells','minSwings','banished','conditionImmune'])if(spec[field]!=null)mods[field]=structuredClone(spec[field]);
 if(spec.maxHpBonus!=null||spec.maxHpBonusPerSlot!=null)mods.maxHpBonus=(spec.maxHpBonus??0)+extra*(spec.maxHpBonusPerSlot??0);
 if(spec.maxHpBonusRoll)mods.maxHpBonus=rollDice(spec.maxHpBonusRoll,{random:ctx.random,label:rule.name+' · maximum HP'}).total;
 if(spec.resist)mods.resist=spec.resist.map(type=>type==='triggering'?reaction?.damageType:type).filter(Boolean);
 for(const field of ['riders','markRiders'])if(spec[field]?.length)mods[field]=spec[field].map(rider=>({formula:stepFormula(rider.formula,rider.upcast,Math.floor(extra/(rider.upcastStep??1))),type:rider.type,when:rider.when??'weapon',consume:Boolean(rider.consume)}));
 return mods;
}
// {when,actor,round}: expire at the start/end of an actor's next turn.  Only meaningful in initiative.
export function untilStamp(battle,until,caster,target){
 if(!until||!battle.round)return undefined;
 const subject=until.startsWith('caster')?caster:target,when=until.endsWith('Start')?'start':'end',current=battle.order.indexOf(battle.order[battle.turn]),mine=battle.order.indexOf(subject.id);
 const later=mine>current;
 return {when,actor:subject.id,round:later?battle.round:battle.round+1};
}
function addStatus(ctx,target,spec){
 const {battle,caster,rule,slot}=ctx,name=spec.name??rule.name,mods=compileStatus(spec,ctx),duration=spec.duration??scaledDuration(rule,slot),props={source:caster.id,concentration:rule.concentration?caster.id:null,spell:rule.reference,spellLevel:rule.level};
 if(Object.keys(mods).length)props.mods=mods;
 if(spec.rollModifiers)props.rollModifiers=structuredClone(spec.rollModifiers);
 if(spec.strike)props.strike={kind:spec.strike,slot,dc:caster.spellDC};
 if(spec.escape){props.escape={...spec.escape,dc:spec.escape.dc??ctx.dc};props.spellName=rule.name;}
 if(spec.goading)props.goading=true;
 if(spec.seeInvisible)props.seeInvisible=true;
 if(spec.moveDamage)props.moveDamage={formula:componentFormula(spec.moveDamage,rule,slot,ctx.level,ctx.ability),type:spec.moveDamage.type};
 if(spec.ends)props.ends=structuredClone(spec.ends);
 if(spec.zone&&ctx.zoneId)props.zoneId=ctx.zoneId;
 if(ctx.reaction?.damageType)props.triggerType=ctx.reaction.damageType;
 const until=untilStamp(battle,spec.until,caster,target);if(until)props.until=until;
 props.statusOnly=!spec.tableCondition;
 if(spec.repeatSave){props.repeatSave=spec.repeatSave;props.repeatWhen='end';props.dc=ctx.dc;props.spellName=rule.name;}
 if(spec.endsSpell)props.endsSpell=true;
 target.conditions=(target.conditions??[]).filter(entry=>!(entry.name===name&&(entry.spell===rule.reference||entry.rollModifiers&&!entry.spell)));
 addCondition(battle,target,name,until?Math.max(duration,12):duration||6,props,
  rule.sustain==='meteors'?caster.concentration.sustain.meteors+' small meteors take up orbit around '+target.name+'.':
  name===rule.name?target.name+' gains '+name+'.':undefined);
}

export function triggerSpellMovement(battle,actor,map,random) {
 for(const entry of [...(actor.conditions ?? [])]) {
  if(!entry.moveDamage || !actorIsUp(actor) || entry.expires<=(battle.elapsed ?? 0))continue;
  removeCondition(actor,entry);
  const source=battle.actors.find(creature=>creature.id===entry.source);
  withActionEvent(battle,source ?? actor,{action:entry.name+' · Movement',kind:'spell',target:actor.name,targetActor:actor.id},()=>{
   const roll=rollDice(entry.moveDamage.formula,{random,label:entry.name+' · movement'});
   const result=applyDamage(battle,actor,roll.total,entry.moveDamage.type,false,random,source,{spell:true,magical:true,map});
   log(battle,actor.name+' takes '+result.damage+' '+entry.moveDamage.type+' damage for moving.');
  });
 }
}

// ───────────── block application ─────────────
function relation(caster,target){return target.id===caster.id?'self':target.side===caster.side?'allies':target.side==='neutral'?'neutral':'enemies';}
const allowedByAffects=(caster,target,affects)=>!affects||affects==='all'||(affects==='others'?target.id!==caster.id:affects==='allies'?target.side===caster.side:relation(caster,target)==='enemies');
export function customSaveOptions(battle,target,ability,heightened=false) {
 return {battle,disadvantage:heightened,advantage:ability==='dex'&&target.dodging&&actorIsUp(target),
  autoFail:target.hp===0&&['str','dex'].includes(ability)||autoFailsSave(target,ability)};
}
function resolveSave(ctx,target,{save:ability,disadvantagedTypes,autoSucceedCondition},cacheKey,damaging){
 const {battle,random,dc}=ctx;
 if(cacheKey&&ctx.saves?.has(cacheKey+':'+ability))return ctx.saves.get(cacheKey+':'+ability);
 const heightened = ctx.heightenedTarget === target.id && !ctx.heightenedUsed;
 if (heightened) ctx.heightenedUsed = true;
 const options=customSaveOptions(battle,target,ability,heightened||disadvantagedTypes?.includes(target.creatureType));
 if(ability==='dex'&&!ctx.rule.ignoresCover) {
  const extra=ctx.coverFor?.(target);
  if(extra!=null) options.extra=extra;
  else if(ctx.rule.shape==='creature' && !cacheKey?.includes(':splash') && ctx.coverSource) {
   options.extra=coverBonus(battle,ctx.map,ctx.coverSource,target,target===ctx.coverTarget ? ctx.options?.cover : undefined);
  }
 }
 const automatic=ctx.carefulTargets?.includes(target.id) || Boolean(autoSucceedCondition&&getCondition(target,autoSucceedCondition));
 const save=automatic ? {saved:true} : options.autoFail ? null : savingThrow(target,ability,{...options,dc,map:ctx.map,random,damaging});
 const saved=Boolean(save?.saved);
 if(automatic||options.autoFail)captureSave(battle,target,ability,saved,dc);
 log(battle,target.name+' '+ability.toUpperCase()+' save vs DC '+dc+' · '+(saved?'succeeds':'fails')+(automatic||options.autoFail?' automatically':'')+'.');
 ctx.saves?.set(cacheKey+':'+ability,save);
 return save;
}
function dispelOn(ctx,target,level){
 const {battle,caster,random}=ctx;
 for(const entry of [...(target.conditions??[])].filter(entry=>entry.spell)){
  let ended=entry.spellLevel<=level;
  if(!ended){const check=d20(Number.isFinite(caster.spellAbility)?caster.spellAbility:0,{random,label:'Dispel check'});ended=check.total>=10+entry.spellLevel;log(battle,caster.name+' tries to dispel '+entry.name+' (level '+entry.spellLevel+') — '+check.total+' vs DC '+(10+entry.spellLevel)+(ended?', succeeds.':', fails.'));}
  if(ended){target.conditions=target.conditions.filter(other=>other!==entry);log(battle,entry.name+' ends on '+target.name+'.');}
 }
}
// Eldritch Invocations that ride on a hit from Eldritch Blast.  Repelling Blast applies on every hit;
// Grasp of Hadar and Lance of Lethargy are once on each of the warlock's turns.
function eldritchBlastRiders(battle,caster,target,{map,random}={}){
 if(!actorIsUp(target))return;
 const turnKey=(battle.round??0)+':'+(battle.turn??0);
 let moved=false;
 if(hasFeature(caster,'Repelling Blast')&&map)moved=forcedMove(battle,target,caster,10,map,{mode:'away',random})>0;
 if(!moved&&hasFeature(caster,'Grasp of Hadar')&&map&&caster.graspTurn!==turnKey){
  caster.graspTurn=turnKey;
  forcedMove(battle,target,caster,10,map,{mode:'toward',random});
 }
 if(hasFeature(caster,'Lance of Lethargy')&&caster.lethargyTurn!==turnKey){
  caster.lethargyTurn=turnKey;
  target.slowedBy=caster.id;
  log(battle,caster.name+' uses Lance of Lethargy: '+target.name+"'s speed drops by 10 ft.");
 }
}
export function applyEnvironmentEffects(battle,map,target,origin,rule,dc,random) {
 const caster={id:null,name:rule.name,x:origin.x,y:origin.y,side:'neutral'};
 const ctx={battle,map,caster,rule,slot:0,dc,level:1,ability:0,random,saves:new Map(),environment:true};
 for(const block of rule.effects)applyBlock(ctx,[target],block);
}

// Environmental zones reuse the spell-zone lifecycle without a fake actor in initiative.
export function addEnvironmentZone(battle,map,point,rule,dc,zone,{triggeredBy,partyId=null,cells:fixedCells,random=Math.random}={}) {
  const square=adventurePointCell(map,point);
  const zoneRule={...rule,shape:zone.radius ? 'circle' : 'point',radius:zone.radius,persistent:true,duration:zone.duration};
  bindAdventureBoard(battle,map);
  const cells=fixedCells ? [...fixedCells] : [...shapeCells(zoneRule,square,square,map)];
  if (!cells.length) return null;
  const previous=battle.spellZones?.find(entry=>entry.environment?.sceneKey===map.key && (entry.environment.partyId ?? null)===partyId && entry.rule?.reference===rule.reference &&
    entry.name===rule.name && entry.environment.point.every((value,index)=>value===point[index]));
  const entry={
    id:previous?.id ?? crypto.randomUUID(),custom:true,environment:{point,sceneKey:map.key,...(partyId ? {partyId} : {})},caster:null,
    name:rule.name,rule:zoneRule,slot:0,dc,level:1,ability:0,concentration:false,
    blocksVision:zone.blocksVision===true,difficult:zone.difficult===true,tint:zone.tint ?? '#b07744a6',
    side:'neutral',cells,square,triggered:previous?.triggered ?? {},
    createdElapsed:battle.elapsed ?? 0,expires:(battle.elapsed ?? 0)+zone.duration,
    ...(!fixedCells && {lift:areaLift(battle,map,square,zoneRule)}),
  };
  battle.spellZones=[...(battle.spellZones ?? []).filter(zone=>zone!==previous),entry];
  if (triggeredBy && rule.effects.some(effect=>effect.trigger==='enter')) {
    customZoneTriggers(battle,triggeredBy,'enter',undefined,random,{onlyZone:entry});
  }
  return entry;
}

export function projectEnvironmentZones(battle,map) {
  for (const zone of battle.spellZones ?? []) {
    if (zone.environment?.sceneKey!==map.key) continue;
    const square=adventurePointCell(map,zone.environment.point);
    const cells=zone.environment.fixedCells ? zone.cells : [...shapeCells(zone.rule,square,square,map)];
    Object.assign(zone,{square,cells});
  }
}

function spellBarrierProtects({battle,caster,rule,map,options},target) {
 if(caster.id==null)return null;
 const origin=options?.delivery ?? caster;
 return battle.spellZones?.find(zone=>zone.rule?.spellBarrier!=null &&
  (zone.sceneKey ?? map?.key)===(target.sceneKey ?? map?.key) && zone.expires>(battle.elapsed ?? 0) &&
  rule.level<=zone.rule.spellBarrier+extraSlots(zone.rule,zone.slot) && within(battle,map,zone,target) && !within(battle,map,zone,origin));
}

function applyBlock(ctx,targets,block,{critical=false,multiplier=1,entryKey='',addAbility=false}={}){
 const {battle,caster,rule,slot,dc,random}=ctx,kind=block.kind??'damage',healing=kind==='healing',recipient=block.to??'targets';
 if(recipient==='self')targets=[caster];else if(recipient==='source')targets=ctx.reaction?.source?[ctx.reaction.source]:[];
 targets=targets.filter(target=>{
  const barrier=spellBarrierProtects(ctx,target);
  if(barrier)log(battle,barrier.name+' protects '+target.name+' from '+rule.name+'.');
  if(!ctx.environment && target.antimagic && rule.name!=='Antimagic Field'){log(battle,'The Antimagic Field shields '+target.name+' from '+rule.name+'.');return false;}
  return !barrier;
 });
 targets=targets.filter(target=>!target.dead&&!(block.excludeTypes&&block.excludeTypes.includes(target.creatureType))&&(recipient!=='targets'||allowedByAffects(caster,target,block.affects))&&(target===caster||!modsOf(target).banished));
 // Power words and Divine Word read current hit points; a creature outside the band is simply unaffected.
 if(block.targetHp!=null||block.targetHpAbove!=null)targets=targets.filter(target=>{
  const inside=(block.targetHp==null||target.hp<=block.targetHp)&&(block.targetHpAbove==null||target.hp>block.targetHpAbove);
  if(!inside&&block.targetHpAbove==null&&(block.slay||block.noInitialSave)&&rule.shape==='creature')log(battle,target.name+' has too many hit points for '+rule.name+' — nothing happens.');
  return inside;
 });
 if(block.save&&recipient==='targets'){
  const spared=sculptedFrom(caster,rule,slot,targets);
  if(spared.size){
   log(battle,caster.name+' sculpts '+rule.name+' around '+targets.filter(target=>spared.has(target.id)).map(target=>target.name).join(', ')+'.');
   targets=targets.filter(target=>!spared.has(target.id));
  }
 }
 if(!targets.length)return;
 if(kind==='teleport'||kind==='summon'){return;}
 if(block.cureChoice){
  for(const target of targets){
   const eligible=curableConditions(target,block.cureChoice);
   const entry=eligible.find(effect=>effect.name===ctx.options?.cureCondition) ?? eligible[0];
   if(entry){restoreCondition(target,entry);syncStatusHp(target);log(battle,target.name+' receives relief from '+entry.name+'.');}
  }
  return;
 }
 // Zone statuses (Arrow of Renewal's +2 AC) are applied by syncZoneStatuses once the zone exists, and follow creatures in and out of it.
 if(block.status?.zone&&!ctx.zoneId)return;
 if(kind==='dispel'){for(const target of targets)dispelOn(ctx,target,block.dispel.level);return;}
 if(kind==='sleep'){
  const poolRoll=rollDice(stepFormula(block.sleepPool,block.sleepPoolUpcast,extraSlots(rule,slot)),{random,label:rule.name+' · HP pool'});
  let pool=poolRoll.total;log(battle,rule.name+' HP pool — '+poolRoll.breakdown+' = '+pool+'.');
  const eligible=targets.filter(actor=>actorIsUp(actor)&&(block.sightPool ?
   !getCondition(actor,'Blinded')&&!getCondition(actor,'Asleep')&&!getCondition(actor,'Unconscious')&&!(actor.conditionImmune??[]).includes('blinded') :
   !getCondition(actor,'Asleep')&&!actor.sleepImmune&&!(actor.conditionImmune??[]).map(v=>String(v).toLowerCase()).includes('charmed'))).sort((a,b)=>a.hp-b.hp);
  for(const creature of eligible){
   if(creature.hp>pool)break;
   pool-=creature.hp;
   if(block.sightPool)addStatus(ctx,creature,{name:'Blinded',until:'casterEnd',duration:6,tableCondition:true});
   else addCondition(battle,creature,block.condition||'Asleep',block.conditionDuration||scaledDuration(rule,slot)||60,
    {source:caster.id,concentration:rule.concentration?caster.id:null,spell:rule.reference,spellLevel:rule.level,ends:{onDamaged:true}});
  }
  return;
 }
 if(block.healPool){
  // Mass Heal: one pool of hit points, given to the most badly hurt first.
  let pool=block.damage.reduce((sum,component)=>sum+rollDice(componentFormula(component,rule,slot,ctx.level,ctx.ability),{random,label:rule.name}).total,0);
  for(const target of [...targets].sort((a,b)=>(b.maxHp-b.hp)-(a.maxHp-a.hp))){
   let restored=heal(target,Math.min(pool,target.maxHp-target.hp));pool-=restored;
   if(restored)restored+=heal(target,healingBonus(caster,slot));
   if(restored){captureImpact(battle,target,{amount:restored,healing:true});log(battle,target.name+' regains '+restored+' HP from '+rule.name+'.');}
   for(const entry of curableConditions(target,block.cure??[]))removeCondition(target,entry);
  }
  blessedHealer(battle,caster,targets,slot);
  return;
 }
 const components=addAbility?(block.damage??[]).map(component=>({...component,addAbility:true})):block.damage??[];
 const rolls=components.map(component=>{
  // Toll the Dead: the smaller die against a creature that has not lost any hit points.
  if(component.fullHpDie&&targets[0]&&targets[0].hp>=targets[0].maxHp)component={...component,
   formula:component.formula.replace(/d\d+/i,'d'+component.fullHpDie),upcast:component.upcast?.replace(/d\d+/i,'d'+component.fullHpDie)};
  // Potent Spellcasting, Empowered Evocation and Elemental Affinity each add to one damage roll of a casting.
  const subclass=!healing&&ctx.empower&&!ctx.empower.used ? spellDamageBonus(caster,rule,component.type) : 0;
  if(subclass)ctx.empower.used=true;
  const bonus=savantRollBonus(ctx.options?.alchemicalSavant,component.type,healing)+subclass;
  const result=rollDice(componentFormula(component,rule,slot,ctx.level,ctx.ability)+(bonus ? '+'+bonus : ''),{
   random,doubleDice:critical&&!healing,selectRerolls:healing ? undefined : ctx.empoweredRerolls,
   label:rule.name+' · '+(healing?'healing':block.chaos?'damage':component.type),diceResult:Boolean(block.chaos)
  });
  if (block.chaos) {
   const [first,second]=result.dice.filter(die=>die.faces===8);
   const choices=[chaosTypes[first.value-1],chaosTypes[second.value-1]];
   ctx.bounce=first.value===second.value;
   const type=choices.includes(ctx.options?.chaosType) ? ctx.options.chaosType : choices[0];
   log(battle,rule.name+' rolls '+first.value+' and '+second.value+' on its d8s and deals '+type+' damage.');
   tryWarEchoes(battle,caster,targets[0],type,ctx.map,random);
   component={...component,type};
  }
  return {component,result};
 });
 const tempFormula=block.tempHp?stepFormula(block.tempHp,block.tempHpUpcast,extraSlots(rule,slot)):'';
 const missiles=isMagicMissile(rule);
 const damageByType=new Map();
 if(!healing)for(const {component,result} of rolls){
  damageByType.set(component.type,(damageByType.get(component.type)??0)+Math.max(0,result.total)*multiplier);
 }
 const mixed=damageByType.size>1;
 const rollBreakdown=rolls.map(({component,result})=>result.breakdown+(mixed?' '+component.type:'')).join(' + ');
 for(const target of targets){
  if(missiles&&!healing){
   // 2014 Shield: cast as a reaction when targeted by Magic Missile, then take no damage from it.
   fireReactions(battle,'magicMissile',{reactor:target,source:caster,map:ctx.map},random);
   if(modsOf(target).blockMagicMissile){log(battle,target.name+' takes no damage from Magic Missile (Shield).');continue;}
  }
  if(block.prismatic){prismaticRays(ctx,target,block);continue;}
  const save=block.save&&!block.noInitialSave?resolveSave(ctx,target,block,entryKey+target.id,!healing&&components.length>0):null;
  const saved=save?.saved;
  let dealt=0;
  if(healing){
   let life=healingBonus(caster,slot);
   for(const {result} of rolls){const most=hopeful(target)?result.total+(result.dice??[]).reduce((sum,die)=>sum+die.faces-die.value,0):result.total;const restored=heal(target,loreholdHealing(target,Math.max(0,most),random)+life);life=0;captureImpact(battle,target,{amount:restored,healing:true});log(battle,target.name+' regains '+restored+' HP ('+result.breakdown+').');}
   if (ctx.slottedCast && !ctx.unicornUsed && rolls.some(({result})=>result.total>0)) {
    ctx.unicornUsed=true;
    unicornHealing(battle,caster);
   }
  }else if(damageByType.size){
   const {scale,note}=saveDamageOutcome(target,block.save,save,block.onSave==='half'||Boolean(saved)&&potentCantrip(caster,rule));
   // Round the whole hit once, reserving each type's share for resistances and immunities.
   let rolled=0,applied=0;
   const parts=Array.from(damageByType,([type,amount])=>{
    rolled+=amount;
    const total=Math.floor(rolled*scale),part={type,amount:total-applied};
    applied=total;
    return part;
   });
   const breakdown=(multiplier>1?multiplier+' × ':'')+rollBreakdown+(note?' · '+note:'');
   dealt=recordDamage(battle,target,applied,mixed?null:parts[0].type,breakdown,critical,random,caster,{
    damageParts:mixed?parts:null,spell:caster.id!=null,spellLevel:rule.level,disintegrate:block.disintegrate,
    magical:caster.id!=null,meleeAttack:ctx.meleeTarget===target.id,map:ctx.map,minHp:block.minHp
   }).damage;
  }
  if(rule.sustain==='heat-metal' && dealt>0)ctx.heatedContact=target.id;
  if(rule.reference==='phb|guardian of faith'&&ctx.wardZone&&dealt>0)spendGuardian(battle,ctx.wardZone,dealt);
  if(block.cure?.length&&!saved){
   const ended=curableConditions(target,block.cure);
   for(const entry of ended){removeCondition(target,entry);log(battle,entry.name+' ends on '+target.name+'.');}
   if(ended.length)syncStatusHp(target);
  }
  if(block.healFraction&&dealt>0){const restored=heal(caster,Math.floor(dealt*block.healFraction));if(restored){captureImpact(battle,caster,{amount:restored,healing:true});log(battle,caster.name+' regains '+restored+' HP from '+rule.name+'.');}}
  if(saved){continue;}
  if(block.drainMaxHp&&dealt>0&&!target.dead){
   addCondition(battle,target,rule.name,3600,{source:caster.id,spell:rule.reference,spellLevel:rule.level,disease:true,statusOnly:true,
    mods:{maxHpBonus:-Math.min(dealt,target.maxHp-1)}},target.name+'’s hit point maximum is reduced.');
  }
  // Death without damage: go through the damage pipeline so defeat, XP and concentration all resolve as usual.
  if(block.slay&&!target.dead){
   log(battle,target.name+' is slain by '+rule.name+'.');
   applyDamage(battle,target,4*(target.hp+target.maxHp+(target.tempHp??0)),null,false,random,caster,{magical:true,noReaction:true,map:ctx.map});
   continue;
  }
  if(block.fullHeal){
   const restored=heal(target,target.maxHp-target.hp);target.prone=false;
   if(restored)captureImpact(battle,target,{amount:restored,healing:true});
   log(battle,target.name+' is restored to full health.');
  }
  if(tempFormula&&actorIsUp(target)){
   const roll=rollDice(tempFormula,{random,label:rule.name+' · temporary HP'});
   const keep=ctx.options?.keepTemp&&(target.tempHp??0)>0;
   if(!keep||roll.total>(target.tempHp??0)){
    target.tempHp=roll.total;target.tempExpires=(battle.elapsed??0)+(rule.duration||3600);
    target.agathys=block.retaliation?roll.total:null;
    if(rule.concentration&&target===caster)target.tempConcentration=true;
   }
   log(battle,target.name+' has '+target.tempHp+' temporary HP.');
  }
  if(block.condition){
   if(block.condition==='Prone'){if(!(target.conditionImmune??[]).includes('prone')&&!resistKnockdown(battle,target))target.prone=true;}
   else{
    const extra={source:caster.id,concentration:rule.concentration?caster.id:null,
      ...(!ctx.environment&&{spell:rule.reference,spellLevel:rule.level})};
    if(block.repeatSave){extra.repeatSave=block.save;extra.repeatWhen=block.repeatSave;extra.dc=dc;extra.spellName=rule.name;}
    if(block.tally)extra.tally={...block.tally};
    if(block.banishOnFail)extra.banishOnFail=true;
    if(block.repeatDamage){
     extra.spellName=rule.name;
     extra.repeatDamage={formula:componentFormula(block.repeatDamage,rule,slot,ctx.level,ctx.ability),type:block.repeatDamage.type};
    }
    if(block.escape)extra.escape={...block.escape,dc:block.escape.dc??dc};
    if(block.endsOnDamage)extra.ends={onDamaged:true};
    if(block.dominated)extra.dominated=true;
    const duration=block.conditionDuration||scaledDuration(rule,slot)||6;
    const added=addCondition(battle,target,block.condition,duration,extra);
    if(!added&&block.repeatDamage)addCondition(battle,target,rule.name,duration,{...extra,statusOnly:true});
   }
  }
  if(block.status){
   const spec={...block.status};
   if(spec.exhale){
    if(!ctx.options?.damageType)throw Error('Choose a damage type for '+rule.name+'.');
    addCondition(battle,target,"Dragon’s Breath",scaledDuration(rule,slot)||60,{
     concentration:rule.concentration?caster.id:null,source:caster.id,spell:rule.reference,spellLevel:rule.level,
     type:ctx.options.damageType,dc,dice:3+extraSlots(rule,slot),exhale:spec.exhale,statusOnly:true,
     mods:compileStatus({...spec,exhale:undefined},ctx)
    });
   }else addStatus(ctx,target,spec);
  }
  if(block.images)addStatus(ctx,target,{name:rule.name,images:block.images,duration:scaledDuration(rule,slot)||60});
  if(block.pendingDamage&&actorIsUp(target)){
   const pending={formula:stepFormula(block.pendingDamage.formula,block.pendingDamage.upcast,extraSlots(rule,slot)),type:block.pendingDamage.type};
   const until=untilStamp(battle,'targetEnd',caster,target)??{when:'end',actor:target.id,round:(battle.round||1)+1};
   addCondition(battle,target,rule.name+' · lingering',12,{source:caster.id,concentration:rule.concentration?caster.id:null,spell:rule.reference,spellLevel:rule.level,pendingDamage:pending,until,statusOnly:true});
  }
  if(block.push&&ctx.map&&actorIsUp(target))forcedMove(battle,target,ctx.reaction?.source??caster,block.push.distance,ctx.map,{mode:block.push.mode,maxSize:block.push.maxSize,random});
  if(block.flee&&ctx.map&&actorIsUp(target))fleeFrom(battle,caster,target,ctx.map);
  if(block.tether&&caster.concentration){
   const spec=block.tether===true?{}:block.tether;
   caster.concentration.bolt=target.id;
   caster.concentration.boltDice=spec.formula||((block.damage?.[0]?.formula)||'1d12');
   caster.concentration.boltType=spec.type||block.damage?.[0]?.type||'lightning';
   caster.concentration.boltRange=spec.range||30;
   if(battle.round)battle.action='witch-bolt';
  }
 }
 if(healing)blessedHealer(battle,caster,targets,slot);
}

// Prismatic Spray: each creature is struck by a random ray, or two on an 8.
const prismaticDamage=['fire','acid','lightning','poison','cold'];
function prismaticRays(ctx,target,block){
 const {battle,caster,rule,random,dc}=ctx,die=sides=>1+Math.floor(random()*sides);
 let rays=[die(8)];
 if(rays[0]===8)rays=[1,2].map(()=>die(7));
 const saved=resolveSave(ctx,target,block,'ray'+target.id,true)?.saved;
 const extra={source:caster.id,spell:rule.reference,spellLevel:rule.level,spellName:rule.name,dc};
 for(const ray of rays){
  const colour=['red','orange','yellow','green','blue','indigo','violet'][ray-1];
  log(battle,'A '+colour+' ray strikes '+target.name+'.');
  if(ray<=5){
   const type=prismaticDamage[ray-1],roll=rollDice('10d6',{random,label:rule.name+' · '+colour});
   const {scale,note}=saveDamageOutcome(target,'dex',{saved},true);
   const amount=Math.floor(roll.total*scale);
   recordDamage(battle,target,amount,type,roll.breakdown+(note?' · '+note:''),false,random,caster,{spell:true,magical:true,spellLevel:rule.level,map:ctx.map});
  }else if(!saved&&!target.dead){
   if(ray===6)addCondition(battle,target,'Restrained',86400,{...extra,repeatSave:'con',repeatWhen:'end',tally:{successes:3,failures:3,becomes:'Petrified'}});
   else addCondition(battle,target,'Blinded',86400,{...extra,repeatSave:'wis',repeatWhen:'start',banishOnFail:true});
  }
 }
}

export const chaosTypes=['acid','cold','fire','force','lightning','poison','psychic','thunder'];

function applyImpact(ctx,primary,block,{hit,critical=false,multiplier=1,entryKey='',addAbility=false}) {
 if (!hit && !block.always) {
  if (block.pendingDamage && ruleKey(ctx.rule.name)==='melfs acid arrow') {
   applyBlock(ctx,[primary],{...block,pendingDamage:undefined},{multiplier:.5,entryKey,addAbility});
  }
  return;
 }
 if (!block.splash) {
  applyBlock(ctx,[primary],block,{critical,multiplier,entryKey,addAbility});
  return;
 }
 const {battle,caster,map,options}=ctx,{radius,single,includePrimary}=block.splash;
 const near=battle.actors.filter(actor=>occupies(actor)&&(actor!==primary||includePrimary) &&
  (actor.sceneKey ?? map?.key)===(primary.sceneKey ?? map?.key) && distanceFt(primary,actor)<=radius &&
  lineClear(battle,primary,actor,map));
 const targets=single ? near.filter(actor=>actor.id===options.secondaryTarget&&canSee(battle,caster,actor,map)) : near;
 applyBlock(ctx,targets,block,{entryKey:entryKey+':splash'});
 if (battle.round && caster.side==='party') {
  for (const target of targets.filter(actor=>actor.side==='hostile' && !actor.dead)) joinInitiative(battle,target,ctx.random);
 }
}

function nextChaosTarget(ctx,from,hitTargets) {
 const {battle,caster,map,options}=ctx;
 const eligible=battle.actors.filter(actor=>!hitTargets.has(actor.id) && occupies(actor) &&
  (actor.sceneKey ?? map?.key)===(from.sceneKey ?? map?.key) && distanceFt(from,actor)<=30 &&
  lineClear(battle,from,actor,map) && !charmedBy(caster,actor));
 return eligible.find(actor=>actor.id===options.secondaryTarget) ??
  eligible.filter(actor=>relation(caster,actor)==='enemies').sort((a,b)=>distanceFt(from,a)-distanceFt(from,b))[0];
}

// ───────────── casting ─────────────
// An attack spell loosed at a square on a hunch: whoever stands there is the target, seen or not.
function aimGuess(battle,caster,rule,map,options,spellPath){
 if(!rule.attack||rule.shape!=='creature')throw Error(rule.name+' needs a creature, not a square.');
 const at=options.guessedSquare,origin=options.delivery??caster;
 if(!map||!Number.isInteger(at?.x)||!Number.isInteger(at?.y)||at.x<0||at.y<0||at.x>=map.cols||at.y>=map.rows||containsCell(caster,at.x,at.y))throw Error('Choose a different square on the grid.');
 const square=aimAt(battle,map,caster,at);
 if(distanceFt(origin,square)>rule.range)throw Error('That square is out of range.');
 if(options.cover==='full'||!lineClear(battle,origin,square,map,spellPath))throw Error('Full cover blocks the spell.');
 const creature=battle.actors.find(actor=>actor!==caster&&occupies(actor)&&(actor.sceneKey??map.key)===map.key&&containsCell(actor,at.x,at.y)&&!actor.untargetable&&!modsOf(actor).banished);
 return {square:{...square,sceneKey:map.key},creature};
}
// Nothing there: every bolt still rolls, and misses. A shard that bursts either way bursts where it lands.
function missGuess(ctx,square,blocks,count){
 const {battle,caster,rule,random}=ctx;
 for(let shot=0;shot<count;shot++){
  const roll=d20(caster.spellAttack,{disadvantage:true,actor:caster,random,label:rule.name+' attack'});
  log(battle,'Spell attack on guessed square — '+roll.breakdown+' = '+roll.total+', miss.');
  recordAction(battle,caster,{outcome:'Miss',total:roll.total,roll:roll.breakdown,target:'guessed square'});
 }
 for(const block of blocks.filter(block=>block.splash&&block.always))
  applyImpact(ctx,{...square,id:'guessed-square',side:'neutral'},block,{hit:false,entryKey:'guess'});
}
const hostileBlock=block=>block.kind!=='healing'&&(block.damage?.length||block.save||block.condition&&block.condition!=='Invisible'||block.slay||block.status?.escape);
function targetProblem(caster,chosen,filter){
 if(!filter)return '';
 const type=chosen.creatureType??'humanoid';
 if(filter.side==='ally'&&(chosen.side!==caster.side||filter.self===false&&chosen.id===caster.id))return 'is not an ally';
 if(filter.side==='enemy'&&(chosen.side===caster.side||chosen.side==='neutral'))return 'is not an enemy';
 if(filter.side==='other'&&chosen.id===caster.id)return 'is the caster';
 if(filter.types?.length&&!filter.types.includes(type))return 'is the wrong type of creature';
 if(filter.exclude?.includes(type))return 'is an excluded type of creature';
 if(filter.maxHp!=null&&chosen.hp>filter.maxHp)return 'has too many hit points';
 return '';
}
// A concentration spell whose targets all resisted has nothing to maintain.
const anchored=(battle,caster)=>Boolean(caster.concentration?.bolt || caster.concentration?.sustain)||battle.actors.some(actor=>actor.conditions?.some(entry=>entry.concentration===caster.id)||actor.summoner===caster.id&&actor.summonConcentration&&!actor.dismissed)||battle.spellZones?.some(zone=>zone.caster===caster.id&&zone.concentration)||battle.actors.some(actor=>actor.wildShape?.polymorph===caster.id);
const markedEntries=(battle,caster,rule)=>battle.actors.flatMap(actor=>(actor.conditions??[]).filter(entry=>entry.spell===rule.reference&&entry.source===caster.id).map(entry=>({actor,entry})));

export function castCustomSpell(battle,caster,target,spell,slot,options={},random=Math.random){
 if(caster.dragging){
  const components=spell?.components;
  if(!components||typeof components!=='object'||components.m||components.s&&options.metamagic!=='subtle')throw Error('Dragging occupies your hands. Spells with Somatic or Material components cannot be cast — verbal-only spells still work.');
 }
 const baseRule=customSpellRule(spell.reference ?? spell.key,battle.spellRules);if(!baseRule)throw Error('This spell has no enabled rules in this room.');
 if(baseRule.level!==spell.level||baseRule.edition!==spell.edition)throw Error('The automation must match this spell’s source level and edition.');
 const hut=baseRule.effects.some(block=>block.special==='tiny-hut');
 const ritual=options.ritual && hut && slot===0 && !spell.castUsage && tinyHutRitual(caster)?.edition===spell.edition;
 if(options.ritual&&!ritual)throw Error('This character cannot cast Tiny Hut as a ritual.');
 const reaction=options.reaction,usage=ritual?{ritual:true,rank:3}:spell.castUsage&&slot===0?spell.castUsage:undefined,
  effectiveSlot=usage ? usage.rank ?? baseRule.level : slot,map=options.map;
 const spellPath={spellRank:effectiveSlot};
 if(map){
  // Where a bridge or a flyer is concerned a square is more than one place.
  const aim=point=>aimAt(battle,map,caster,point);
  options={...options,...(options.square&&{square:aim(options.square)}),...(options.end&&{end:aim(options.end)}),...(options.points&&{points:options.points.map(aim)})};
 }
 if (baseRule.reactionTrigger==='falling' && reaction?.trigger!=='falling') throw Error('Arm this spell to cast it when a creature falls.');
 if (baseRule.reference===silveryBarbsRef && !reaction?.silveryBarbs) throw Error('Arm Silvery Barbs to use it when a foe succeeds on a roll.');
 const prepared=prepareMetamagic(caster,spell,formRule(baseRule,options.form),effectiveSlot,battle,options.metamagic,options);
 // The school travels with the rule, so areas and sustained spells still know it later.
 const school=schoolCode(prepared.school ?? spell.school ?? spellByKey(spell.reference ?? spell.key)?.school);
 const rule=school ? {...prepared,school} : prepared;
 if(options.cover==='full'&&(rule.shape==='creature'||rule.attack))throw Error('Full cover blocks the spell.');
 if(rule.hearing&&[target,...(options.targets??[])].some(chosen=>chosen&&(chosen.conditions??[]).some(entry=>entry.name==='Deafened')))throw Error('That creature cannot hear you.');
 const guess=options.guessedSquare?aimGuess(battle,caster,rule,map,options,spellPath):null;
 if(guess){target=guess.creature;options={...options,targets:[]};}
 if(rule.shape==='creature'&&rule.effects.some(hostileBlock)&&charmedBy(caster,target))throw Error('This character is charmed by the target.');
 // Hex / Hunter's Mark style spells: once the marked creature is down, recasting moves the mark for a bonus action and no slot.
 const marks=rule.transfer&&caster.concentration?.name===rule.name?markedEntries(battle,caster,rule):[];
 const transferring=marks.length>0&&marks.every(({actor})=>actor.dead||actor.hp===0)&&target&&!marks.some(({actor})=>actor===target);
 if(transferring&&(options.metamagic||options.empoweredExtra||options.seekingExtra))throw Error('Metamagic applies when you cast the spell.');
 if(transferring)checkCast(battle,caster,0,0,'bonus');
 else checkCast(battle,caster,rule.level,effectiveSlot,rule.timing,usage,options.slotPool,{falling:reaction?.trigger==='falling'});
 const spec=rule.targets,count=scaledTargets(rule,caster.level,effectiveSlot),given=[target,...(options.targets??[])].filter(Boolean);
 const individual=[target,...(options.targets??[])],entries=rule.shape==='creature'?(spec?.repeat?Array.from({length:count},(_,index)=>individual[index]??target).filter(Boolean):[...new Set(given)]):[];
 const chosenTargets=[...new Set(entries)];
 let equipment;
 if(rule.sustain==='heat-metal'){
  const choices=heatMetalEquipment(target,battle);
  equipment=options.equipment ? choices.find(item=>item.id===options.equipment) : choices[0];
  if(!equipment)throw Error('Choose a visible piece of metal equipment.');
 }
 if(rule.sustain==='call-lightning' && ceilingOverActor(battle,map,caster)<20)
  throw Error('The ceiling is too low for a storm cloud.');
 if((['heat-metal','eyebite','grasping-vine'].includes(rule.sustain)||rule.effects.some(block=>block.special==='levitate'))&&!Number.isFinite(caster.spellDC))throw Error('Set this character’s spell save DC first.');
 if(rule.sustain==='flame-blade'&&!Number.isFinite(caster.spellAttack))throw Error('Set this character’s spell attack bonus first.');
 const revival=rule.effects.find(block=>block.kind==='revive')?.revive;
 const cureBlock=rule.effects.find(block=>block.cureChoice);
 const cure=cureBlock?.cureChoice;
 let payment;
 if(revival){
  if(chosenTargets.length!==1||!resurrectionTarget(battle,target,map,revival.within))
   throw Error('Choose a recently fallen creature with room to stand.');
  payment=diamondPayment(caster,revival.materialCp);
  if(!payment)throw Error('This spell requires diamonds worth at least '+revival.materialCp/100+' gp.');
 }
 if(cure && chosenTargets.some(chosen=>!curableConditions(chosen,cure).some(entry=>!options.cureCondition || entry.name===options.cureCondition)))
  throw Error('Choose an eligible condition to end.');
 if(cureBlock?.cureDustCp) {
  payment=diamondPayment(caster,cureBlock.cureDustCp,{dust:true});
  if(!payment)throw Error('This spell requires diamond dust worth at least '+cureBlock.cureDustCp/100+' gp.');
 }

 if(rule.twinned&&chosenTargets.length!==2)throw Error('Choose two different targets for Twinned Spell.');
 if(!spec?.repeat&&chosenTargets.length>count)throw Error('Too many spell targets for this slot.');
 const points=pointCount(rule) ? (options.points?.length ? options.points : [options.square]).filter(Boolean) : null;
 const aimed=isAimed(rule),square=['self','aura'].includes(rule.shape)?{x:caster.x,y:caster.y}:points ? points[0] : options.square,sized=sizedRule(rule,effectiveSlot);
 if(points){
  if(points.length>rule.points.count)throw Error('Choose at most '+rule.points.count+' points for '+rule.name+'.');
  for(const point of points)if(!Number.isInteger(point.x)||!Number.isInteger(point.y)||point.x<0||point.y<0||point.x>=map?.cols||point.y>=map?.rows||
   distanceFt(caster,point)>rule.range||!lineClear(battle,caster,point,map,spellPath))throw Error('Choose points in range with a clear path.');
  if(!pointsConnected(rule,points))throw Error('Each square of '+rule.name+' must share a side with another.');
  options={...options,points};
 }
 if(aimed&&rule.shape!=='aura'){
  if(!square||!Number.isInteger(square.x)||!Number.isInteger(square.y)||square.x<0||square.y<0||square.x>=map?.cols||square.y>=map?.rows)throw Error('Choose a point on the map.');
  if(directional(rule)){if(!distanceFt(caster,square))throw Error('Choose the direction of the effect.');}
  else if(distanceFt(caster,square)>rule.range||!lineClear(battle,caster,square,map,spellPath)||rule.sight&&!canSee(battle,caster,square,map))throw Error('Choose a point in range with a clear path.');
  if(rule.shape==='wall'&&(!options.end||!Number.isInteger(options.end.x)||!Number.isInteger(options.end.y)||options.end.x<0||options.end.y<0||options.end.x>=map.cols||options.end.y>=map.rows||distanceFt(square,options.end)>sized.length-5||!lineClear(battle,square,options.end,map,spellPath)))throw Error('Choose a clear wall endpoint within its length.');
  if(rule.shape==='movable'&&!canStand(battle,{id:'spell-sphere'},square.x,square.y,map))throw Error('Place the sphere in an unoccupied square.');
 }else if(rule.shape==='creature'){
  if(!chosenTargets.length&&!guess)throw Error('Choose a creature in range with a clear path.');
  if(spec?.cluster && chosenTargets.some(chosen=>chosenTargets.some(other=>distanceFt(chosen,other)>spec.cluster))) {
   throw Error('The targets must be within '+spec.cluster+' ft of each other.');
  }
  for(const chosen of chosenTargets){
   const chained=spec?.chain && chosen!==target;
   const origin=chained?target:options.delivery??caster;
   const range=chained?spec.chain:rule.range;
   if(!battle.actors.includes(chosen)||(map?.key && (chosen.sceneKey ?? map.key)!==map.key)||chosen.dead&&!revival||chosen.x==null||distanceFt(origin,chosen)>range||!lineClear(battle,origin,chosen,map,spellPath)||!chained&&rule.sight&&!canSee(battle,origin,chosen,map)&&!reaction)throw Error('Choose a creature in range with a clear path and required sight.');
   if(chosen!==caster&&modsOf(chosen).banished)throw Error(chosen.name+' is on another plane.');
   const problem=targetProblem(caster,chosen,spec);if(problem)throw Error(chosen.name+' '+problem+'.');
   if(rule.effects.some(hostileBlock)&&charmedBy(caster,chosen))throw Error('This character is charmed by a target.');
  }
 }
 const summon=rule.effects.find(block=>block.kind==='summon')?.summon;
 const forms=summonForms(summon?.profile);
 const summonForm=options.summonForm ?? forms[0];
 const summonType=options.summonType ?? 'fey';
 let familiarPayment;
 if(forms.length && (!forms.includes(summonForm) || !summonFits(battle,summon,square,map,summonForm,effectiveSlot)))
  throw Error('Choose a summon form and an unoccupied space it fits in.');
 if(summon?.profile==='familiar') {
  if(battle.round)throw Error('Find Familiar requires an hour outside combat.');
  if(!['fey','celestial','fiend'].includes(summonType))throw Error('Choose a creature type for the familiar.');
  familiarPayment=familiarComponents(caster);
  if(!familiarPayment)throw Error('Find Familiar consumes a set of familiar components worth 10 gp.');
 }
 const heightenedTarget=rule.heightened ? (aimed ? options.heightenedTarget : target?.id) : null;
 if(rule.heightened&&aimed) {
  const chosen=battle.actors.find(actor=>actor.id===heightenedTarget&&occupies(actor));
  const origin=originatesAtCaster(rule)?caster:square;
  const hasSave=chosen&&lineClear(battle,origin,chosen,map)&&rule.effects.some(block=>
    (block.trigger??'cast')==='cast'&&block.save&&touches(chosen,areaOf(battle,map,sized,caster,square,{...options,area:block.area})));
  if(!hasSave)throw Error("Choose a creature making a save in the spell’s area for Heightened Spell.");
 }
 const teleport=rule.effects.find(block=>block.kind==='teleport');
 let warped;
 if(teleport?.teleport.who==='target'){
  warped=battle.actors.find(actor=>actor!==caster&&occupies(actor)&&(!map?.key||(actor.sceneKey??map.key)===map.key)&&containsCell(actor,square.x,square.y));
  if(!warped||!canSee(battle,caster,warped,map))throw Error('Choose another creature you can see.');
  const end=options.end;
  if(!end||distanceFt(caster,end)>rule.range||!canSee(battle,caster,end,map)||!canStand(battle,{...warped,onDeck:end.onDeck},end.x,end.y,map))throw Error('Choose a visible, unoccupied destination in range.');
 }else if(teleport){
  if(!canStand(battle,{...caster,onDeck:square.onDeck},square.x,square.y,map))throw Error('Choose an unoccupied destination that fits the caster.');
  if(teleport.teleport.sight!==false&&!canSee(battle,caster,square,map))throw Error('You must be able to see the destination.');
 }
 if(rule.effects.some(block=>block.status?.moveDamage?.addAbility||block.repeatDamage?.addAbility||block.damage?.some(component=>component.addAbility)||block.summon?.attacks?.some(attack=>attack.addAbility))&&!Number.isFinite(caster.spellAbility))throw Error('Set the spellcasting ability modifier first.');
 if(rule.shape==='creature'&&chosenTargets.length&&rule.effects.every(block=>block.excludeTypes&&chosenTargets.some(chosen=>block.excludeTypes.includes(chosen.creatureType))))throw Error('This spell excludes that kind of creature.');
 if(rule.effects.some(block=>block.save||block.escape||block.status?.strike)&&!Number.isFinite(caster.spellDC))throw Error('Set this character’s spell save DC first.');
 if((rule.attack||rule.effects.some(block=>block.summon?.attacks?.some(attack=>attack.bonus==='spell')))&&!Number.isFinite(caster.spellAttack))throw Error('Set this character’s spell attack bonus first.');
 if(rule.weaponAttack){const weapon=options.weapon;if(!weapon||weapon.normalRange||!Number.isFinite(weapon.bonus))throw Error('Choose a melee weapon for '+rule.name+'.');}
 if(rule.castSeconds&&battle.round)throw Error(rule.name+' takes too long to cast during combat.');
 if(hut){
  if(!map?.key)throw Error('Choose a place on the map to cast Tiny Hut.');
  const cells=[...shapeCells({shape:'circle',radius:10},caster,caster,map)].filter(key=>{
   const [x,y]=key.split(':').map(Number);
   return mapFloor(map,x,y,battle) && lineClear(battle,caster,{x,y},map,{ignoreShelter:true});
  });
  const shelter=makeShelter(battle,caster,map,rule,cells);
  spendCast(battle,caster,rule.level,slot,rule.timing,usage,options.slotPool);
  advanceTime(battle,rule.castSeconds+(ritual?600:0));
  breakInvisibility(battle,caster);
  shelter.createdElapsed=battle.elapsed;
  shelter.expires=battle.elapsed+hutDuration;
  battle.spellZones=[...(battle.spellZones??[]).filter(zone=>!zone.shelter || zone.caster!==caster.id),shelter];
  log(battle,caster.name+' casts '+rule.name+(ritual?' as a ritual.':'.')+' The hut shelters the creatures inside when it appears.');
  return;
 }
 if(!transferring&&!reaction&&!rule.subtleWithoutMaterial&&tryCounterspell(battle,caster,rule,effectiveSlot,map,random)){
  spendCast(battle,caster,rule.level,slot,rule.timing,usage,options.slotPool);
  spendMetamagic(battle,caster,options.metamagic,log,effectiveSlot);
  log(battle,caster.name+' casts '+rule.name+' · the spell is countered.');
  return;
 }
 if(transferring)spendCast(battle,caster,0,0,'bonus');else spendCast(battle,caster,rule.level,slot,rule.timing,usage,options.slotPool);
 if(familiarPayment){
  consumeFamiliarComponents(caster,familiarPayment);
  advanceTime(battle,3600,random);
 }
 if(rule.castSeconds)advanceTime(battle,rule.castSeconds,random);
 if(rule.persistent)bindAdventureBoard(battle,map);
 deliverChannelMagic(battle,options.delivery,spell);
 if(!transferring)raiseArcaneWard(battle,caster,rule,effectiveSlot);
 spendMetamagic(battle,caster,options.metamagic,log,effectiveSlot);
 if(!rule.attack)breakInvisibility(battle,caster);
 const duration=scaledDuration(rule,effectiveSlot);
 if(rule.concentration&&!transferring)startConcentration(battle,caster,rule.name,duration);
 log(battle,caster.name+' casts '+rule.name+(transferring?' · moves the mark.':usage?' · '+(spell.grantedBy??'class feature')+'.':rule.level?' · level '+slot+' slot.':'.'));
 if(revival && spellBarrierProtects({battle,caster,rule,map,options},target)){
  log(battle,target.name+' is protected from '+rule.name+'.');
  return;
 }
 if(payment)consumeDiamonds(caster,payment);
 if(revival){
  reviveInPlace(battle,target,map,random);
  captureImpact(battle,target,{amount:1,healing:true});
  finishResurrection(target,revival);
  log(battle,caster.name+' consumes the diamonds. '+target.name+' returns to life with '+target.hp+' HP.');
  return;
 }
 if (reaction?.silveryBarbs && reaction.skipBuff) return;
 const ctx={battle,caster,coverTarget:options.delivery ? null : target,coverSource:options.delivery??caster,rule:transferring?{...rule,duration:Math.max(6,(caster.concentration?.expires??0)-(battle.elapsed??0))}:rule,slot:effectiveSlot,dc:caster.spellDC,level:caster.level??1,ability:caster.spellAbility,random,map,reaction,options,saves:new Map(),heightenedTarget,carefulTargets:rule.carefulTargets,empoweredRerolls:empoweredRerolls(battle,caster,rule.empowered?{used:false}:null,log),
  slottedCast:rule.level>0 && !usage && !transferring,empower:{used:false}};
 const castBlocks=rule.effects.filter(block=>(block.trigger??'cast')==='cast'&&!['teleport','summon','special'].includes(block.kind??'damage'));
 const once=block=>['self','source'].includes(block.to??'targets');
 const seeking=rule.seeking ? {used:false} : null;
 if(rule.sustain){
  if (rule.sustain==='flame-blade' || rule.sustain==='sunbeam') {
   const bright=rule.sustain==='sunbeam'?30:10;
   (caster.spellLights ??= []).push({caster:caster.id,concentration:caster.id,bright,dim:bright*2,
    color:rule.sustain==='sunbeam'?'#fff2c1':'#ff9d57',expires:caster.concentration.expires});
  }
  caster.concentration.sustain={mode:rule.sustain,rule:structuredClone(sized),slot:effectiveSlot,dc:ctx.dc,ability:ctx.ability,
   attack:caster.spellAttack,sceneKey:map?.key,origin:{x:caster.x,y:caster.y},targetId:target?.id,equipment,
   ...(rule.sustain==='call-lightning' && map?.weather==='storm' ? {storm:true} : {}),
   ...(rule.sustain==='meteors' && {meteors:6+2*extraSlots(rule,effectiveSlot),free:true}),round:battle.round,combat:battle.combatId};
 }
 let anyHit=!rule.attack,volleyIndex=0;
 const runArea=()=>{
  const origins=points ?? [originatesAtCaster(rule) ? caster : square];
  let coverReader;
  for(const block of castBlocks){
   const cells=aimed?areaOf(battle,map,sized,caster,square,{...options,area:block.area}):null;
   // Cones, lines and auras start at the caster; the caster is not in their own area.
   // An area spreads from its origin; with several points, any burst that reaches the creature counts (once).
   const pointAreas=points?.map(origin=>areaOf(battle,map,sized,caster,origin,{area:block.area}));
   const reached=new Map();
   const affected=aimed ? battle.actors.filter(actor=>{
    if(!occupies(actor)||(actor.sceneKey??map?.key)!==map?.key||!touches(actor,cells)||originatesAtCaster(rule)&&actor.id===caster.id) return false;
    const paths=origins.filter((origin,index)=>(!points||touches(actor,pointAreas[index]))&&lineClear(battle,origin,actor,map,spellPath));
    if(!paths.length) return false;
    reached.set(actor,paths);
    return true;
   }) : rule.shape==='self'?[caster]:[];
   const coverFor=aimed ? actor=>{
    const paths=reached.get(actor);
    if(!map || !paths?.length) return 0;
    coverReader??=createCoverReader(battle,map);
    return Math.min(...paths.map(origin=>coverBonus(battle,map,origin,actor,undefined,{reader:coverReader,path:spellPath})));
   } : null;
   applyBlock({...ctx,coverFor},affected,stormBolt(ctx,block),{entryKey:'area'+(volleyIndex)});
   // As with the native area spells, hostile creatures caught in a hostile area join an active combat.
   if(battle.round&&hostileBlock(block))for(const actor of affected)if(actor.side==='hostile'&&caster.side!=='hostile'&&!actor.dead)joinInitiative(battle,actor,random);
  }
 };
 if(rule.weaponAttack&&rule.shape==='creature'){
  const weapon=options.weapon;
  const foe=chosenTargets[0];if(!foe)throw Error('Choose a creature in reach.');
  const strike=weaponAttackForSpell(battle,caster,foe,weapon,options,random);
  anyHit=strike.hit;volleyIndex=0;
  if(strike.hit){
   for(const block of castBlocks.filter(block=>!once(block))) applyImpact(ctx,foe,block,{hit:true,critical:strike.critical,entryKey:'weapon'});
  }
  for(const block of castBlocks.filter(once))if(anyHit||block.always)applyBlock(ctx,[caster],block);
 }else if(rule.shape==='creature'&&(rule.attack||spec?.repeat)){
  // One independent roll per beam / dart / target: Scorching Ray, Eldritch Blast, Magic Missile.
  const eldritch=ruleKey(rule.name)==='eldritch blast';
  const agonizing=eldritch&&hasFeature(caster,'Agonizing Blast')&&Number.isFinite(caster.spellAbility);
  const groups=spec?.sharedRoll?[...new Set(entries)].map(creature=>({creature,count:entries.filter(entry=>entry===creature).length})):entries.map(creature=>({creature,count:1}));
  const chaos=castBlocks.some(block=>block.chaos), hitTargets=new Set();
  if(guess&&!chosenTargets.length)missGuess(ctx,guess.square,castBlocks,count);
  for(const [index,{creature,count:multiplier}] of groups.entries()){
   if(creature.dead)continue;
   let critical=false,hit=true,diverted=false;
   if(rule.attack){
    noteKennelAttack(battle,caster,creature);
    const distance=distanceFt(groups[index].bounceFrom ?? options.delivery ?? caster,creature),mode=attackMode(battle,caster,creature,options,rule.attack==='ranged',distance);
    mode.advantage ||= hawkAdvantage(battle,caster,creature,mode.advantage);
    const roll=d20(caster.spellAttack,{...mode,actor:caster,random,label:rule.name+' attack'});addInspiration(caster,roll,random);addSpellRollModifiers(caster,roll,'attack',random);
    if(creature.helped?.side===caster.side)delete creature.helped;
    const cover=coverBonus(battle,map,groups[index].bounceFrom ?? options.delivery ?? caster,creature,
      groups[index].bounceFrom || options.delivery || creature!==target ? undefined : options.cover,options);
    seekSpellAttack(battle,caster,roll,armorClass(creature,battle)+cover,seeking,random);
    hit=resolveAttackHit(battle,caster,creature,roll,{cover,map,spell:true},random);
    if(hit&&roll.kept!==20){
     const image=(creature.conditions??[]).find(entry=>(entry.mods?.images??entry.images)>0);
     if(image){const count=image.mods?.images??image.images,threshold=count>=3?6:count===2?8:11,check=d20(0,{random,label:'Mirror Image'});
      if(check.kept>=threshold){const next=count-1;if(image.mods)image.mods.images=next;else image.images=next;log(battle,'An image of '+creature.name+' is destroyed ('+check.total+').');if(next<=0)removeCondition(creature,image);hit=false;diverted=true;}
      else log(battle,creature.name+"'s mirror image is missed ("+check.total+' vs '+threshold+').');}
    }
    critical=hit&&criticalLands(creature,roll.kept===20||Boolean(mode.autoCrit));
    endStatuses(creature,'onAttacked');endStatuses(caster,'onAttack');caster.mocked=false;
    const label=guess?'guessed square':creature.name;
    log(battle,'Spell attack on '+label+' — '+roll.breakdown+' = '+roll.total+(critical?', critical hit.':hit?', hit.':', miss.'));
    recordAction(battle,caster,{outcome:critical?'Critical hit':hit?'Hit':'Miss',total:roll.total,roll:roll.breakdown,target:label,targetActor:guess?undefined:creature.id});
    if(guess&&hit&&battle.round&&creature.side==='hostile'&&caster.side!=='hostile')joinInitiative(battle,creature,random);
   }
   anyHit||=hit;volleyIndex=index;
   const retaliates=hit && rule.attack && wildSurgeRetaliates(creature);
   if(!hit && rule.attack==="melee" && !diverted)considerRiposte(battle,creature,caster,map,random);
   ctx.meleeTarget=rule.attack==="melee"?creature.id:null;
   if(hit && rule.attack && !chaos)tryWarEchoes(battle,caster,creature,castBlocks.find(block=>block.damage?.length)?.damage[0].type,map,random);
   ctx.bounce=false;
   for(const block of castBlocks.filter(block=>!once(block))) applyImpact(ctx,creature,block,{hit,critical,multiplier,entryKey:'entry'+index,addAbility:agonizing});
   if(retaliates)wildSurgeRetaliation(battle,creature,caster,map,random);
   ctx.meleeTarget=null;
   if(!hit)continue;
   if(rule.attack)applyAttackRiders(battle,caster,creature,{ranged:rule.attack==='ranged',spell:true},critical,random);
   if(chaos){
    hitTargets.add(creature.id);
    const next=ctx.bounce && nextChaosTarget(ctx,creature,hitTargets);
    if(next){log(battle,rule.name+' leaps to '+next.name+'.');groups.push({creature:next,count:1,bounceFrom:creature});}
    if(battle.round && creature.side==='hostile' && !creature.dead)joinInitiative(battle,creature,random);
   }
   if(eldritch)eldritchBlastRiders(battle,caster,creature,{map,random});
  }
  for(const block of castBlocks.filter(once))if(anyHit||block.always)applyBlock(ctx,[caster],block);
  if(rule.attack)breakInvisibility(battle,caster);
 }else if(rule.shape==='creature'){
  for(const block of castBlocks)applyBlock(ctx,chosenTargets,block,{entryKey:'cast'});
 }else if(rule.shape==='self'&&!aimed){
  for(const block of castBlocks)applyBlock(ctx,[caster],block,{entryKey:'cast'});
 }else runArea();
 if(rule.sustain==='heat-metal') heatMetalContact(ctx,target,equipment,addStatus);
 if(rule.sustain==='phantasmal-force') {
  const illusion=target?.conditions?.find(entry=>entry.spell===rule.reference && entry.source===caster.id);
  if(illusion){
   illusion.phantasm={x:target.x,y:target.y,hazard:options.illusion!=='harmless'};
   illusion.escape={ability:'int',skill:'investigation',dc:ctx.dc};
   illusion.spellName=rule.name;
   triggerPhantasm(battle,caster,map,random);
  }else endConcentration(battle,caster);
 }
 // Cast-time one-off blocks: teleport, summon, dispel on a point.
 for(const block of rule.effects.filter(block=>(block.trigger??'cast')==='cast')){
  if(block.kind==='teleport'&&block.teleport.who==='target'){
   if(warped.side!==caster.side&&resolveSave(ctx,warped,block,'warp'+warped.id)?.saved){log(battle,warped.name+' resists '+rule.name+'.');continue;}
   warped.x=options.end.x;warped.y=options.end.y;if(options.end.onDeck)warped.onDeck=true;else delete warped.onDeck;log(battle,warped.name+' is teleported to '+(warped.x+1)+', '+(warped.y+1)+'.');
   checkSpellTethers(battle,map);customZoneTriggers(battle,warped,'enter',undefined,random);refreshFollowZones(battle,warped,map);
  }else if(block.kind==='teleport'){
   const from={x:caster.x,y:caster.y},hop=distanceFt(from,square);
   caster.x=square.x;caster.y=square.y;if(square.onDeck)caster.onDeck=true;else delete caster.onDeck;
   log(battle,caster.name+(block.teleport.leap?' leaps to ':' teleports to ')+(square.x+1)+', '+(square.y+1)+'.');
   // A leap is movement the board can animate (and Spring's Momentum counts it); a teleport simply appears.
   if(block.teleport.leap){noteLeap(battle,caster,hop);withActionEvent(battle,caster,{action:'Leaped '+hop+' ft',kind:'move',distance:hop,from,path:[{x:square.x,y:square.y}],leap:true},()=>{});}
   checkSpellTethers(battle,map);customZoneTriggers(battle,caster,'enter',undefined,random);refreshFollowZones(battle,caster,map);
  }else if(block.kind==='special'){
   specialSpells[block.special]({battle,caster,target,options,random,map,rule});
  }else if(block.kind==='summon'){
   spawnSummons(battle,caster,rule,block.summon,square,effectiveSlot,{map,canStand,form:summonForm,type:summonType,random});
  }
 }
 if(rule.concentration&&!transferring&&caster.concentration?.name===rule.name&&!rule.persistent&&!anchored(battle,caster))endConcentration(battle,caster);
 if(rule.persistent&&(!rule.concentration||caster.concentration?.name===rule.name)){
  const zoneRule=structuredClone(sized),cells=shapeCells(zoneRule,caster,square??caster,map,options),effectCells=zoneRule.effects.map(effect=>[...shapeCells(zoneRule,caster,square??caster,map,{...options,area:effect.area})]);
  const zone={id:crypto.randomUUID(),custom:true,caster:caster.id,name:rule.zoneName||rule.name,sceneKey:map?.key,rule:zoneRule,slot:effectiveSlot,dc:caster.spellDC,level:caster.level??1,ability:caster.spellAbility,concentration:rule.concentration,blocksVision:rule.blocksVision===true,blocksRanged:rule.blocksRanged,blocksMovement:rule.blocksMovement,difficult:rule.difficult,difficultFor:rule.difficultFor,tint:rule.tint,side:caster.side,cells:[...cells],effectCells,square:square??{x:caster.x,y:caster.y},end:options.end,hotSide:options.hotSide??'left',triggered:{},createdElapsed:battle.elapsed??0,expires:rule.endNextTurn?(battle.round?null:(battle.elapsed??0)+6):(battle.elapsed??0)+duration,endRound:rule.endNextTurn?battle.round+1:null};
  if(map){
   const centred=originatesAtCaster(rule)||!square;
   if(centred)zone.square={...zone.square,onDeck:Boolean(caster.onDeck),altitudeFt:caster.altitudeFt??0};
   zone.lift=areaLift(battle,map,centred?caster:square,zoneRule);
  }
  if (options.alchemicalSavant && !options.alchemicalSavant.used) zone.alchemicalSavant=options.alchemicalSavant;
  if(rule.shape==='aura'&&rule.spellBarrier==null)zone.follow=true;
  battle.spellZones=[...(battle.spellZones??[]),zone];
  if(map)settleLightingZone(battle,map,zone);
  syncZoneStatuses(battle,random);
 }
}

function stormBolt(ctx,block) {
 if (!ctx.caster.concentration?.sustain?.storm || ctx.rule.sustain!=='call-lightning' || !block.damage) return block;
 return {...block,damage:block.damage.map(component=>({...component,formula:component.formula+'+1d10'}))};
}

export function triggerPhantasm(battle,caster,map,random) {
 const sustain=caster.concentration?.sustain;
 if(sustain?.mode!=='phantasmal-force')return;
 const target=battle.actors.find(actor=>actor.id===sustain.targetId);
 const effect=target?.conditions?.find(entry=>entry.phantasm && entry.source===caster.id);
 if (!actorIsUp(target) || !effect || (target.sceneKey ?? map?.key ?? sustain.sceneKey)!==sustain.sceneKey) {
  endConcentration(battle,caster);
  return;
 }
 if (!effect.phantasm.hazard || distanceFt(effect.phantasm,target)>10)return;
 withActionEvent(battle,caster,{action:'Phantasmal Force · Illusion',kind:'spell',target:target.name,targetActor:target.id},()=>{
  const roll=rollDice('1d6',{random,label:'Phantasmal Force damage'});
  const outcome=applyDamage(battle,target,roll.total,'psychic',false,random,caster,{spell:true,magical:true,map});
  log(battle,target.name+' takes '+outcome.damage+' psychic damage from the illusion.');
 });
}

export function sustainCustomSpell(battle,caster,aim,map,random=Math.random,options={}) {
 const sustain=caster.concentration?.sustain;
 const action=spellSustainActions[sustain?.mode];
 if(!action||sustain.sceneKey!==map?.key)throw Error('There is no active spell to sustain here.');
 const {rule,slot,dc,ability}=sustain;
 const target=battle.actors.find(actor=>actor.id===sustain.targetId);
 const view=turnView(battle,caster);
 if(Object.hasOwn(heldActions,sustain.mode))return sustainHeld(battle,caster,aim,map,random,options);
 if(action.timing==='bonus'){
  const active=target && occupies(target) && (target.sceneKey ?? map?.key)===map?.key &&
   !sustain.equipment?.dropped && heatMetalEquipment(target,battle).some(item=>item.id===sustain.equipment?.id);
  if(!active)throw Error('No creature is currently holding or wearing the heated object.');
  if(battle.round && sustain.round===battle.round && sustain.combat===battle.combatId)throw Error('Heat Metal can pulse again on your next turn.');
  checkCast(view,caster,0,0,'bonus',{itemPower:true});
  if(battle.round)view.bonusUsed=true;
 } else {
  if(action.aim==='creature'){
   if(aim?.id ? !actorIsUp(aim)||!occupies(aim) : !Number.isInteger(aim?.x)||!Number.isInteger(aim?.y)||containsCell(caster,aim.x,aim.y))
    throw Error('Choose a creature or a square in reach of Flame Blade.');
   if(distanceFt(caster,aim)>5||!lineClear(battle,caster,aim,map))throw Error('That is out of Flame Blade’s reach.');
  } else {
   if(!Number.isInteger(aim?.x)||!Number.isInteger(aim?.y)||aim.x<0||aim.y<0||aim.x>=map?.cols||aim.y>=map?.rows||
    !canSee(battle,caster,aim,map)||sustain.mode==='call-lightning'&&distanceFt(sustain.origin,aim)>60||
    sustain.mode==='sunbeam'&&!distanceFt(caster,aim))throw Error('Choose a visible point within the spell’s area.');
  }
  spendObjectAction(battle,caster,action.name);
 }
 sustain.round=battle.round;
 sustain.combat=battle.combatId;
 const ctx={battle,caster,map,random,rule,slot,options:{},dc,ability,level:caster.level ?? 1,saves:new Map()};
 return withActionEvent(battle,caster,{action:action.name,kind:'spell',target:aim?.name,targetActor:aim?.id},()=>{
  if(sustain.mode==='heat-metal'){
   for(const block of rule.effects)applyBlock(ctx,[target],block);
   heatMetalContact(ctx,target,sustain.equipment,addStatus);
  } else if(sustain.mode==='flame-blade'){
   const guessedSquare=aim.id?undefined:aim;
   if(guessedSquare){
    aim=battle.actors.find(actor=>actor!==caster&&occupies(actor)&&(actor.sceneKey??map.key)===map.key&&containsCell(actor,guessedSquare.x,guessedSquare.y)&&!actor.untargetable&&!modsOf(actor).banished);
    if(!aim){
     const miss=d20(sustain.attack,{disadvantage:true,actor:caster,random,label:'Flame Blade attack'});
     log(battle,'Flame Blade attack on guessed square · '+miss.total+' misses.');
     return;
    }
   }
   const label=guessedSquare?'guessed square':aim.name;
   const mode=attackMode(battle,caster,aim,{guessedSquare,map},false,distanceFt(caster,aim));
   const roll=d20(sustain.attack,{...mode,actor:caster,random,label:'Flame Blade attack'});
   addInspiration(caster,roll,random);
   addSpellRollModifiers(caster,roll,'attack',random);
   const hit=resolveAttackHit(battle,caster,aim,roll,{map,spell:true},random);
   const critical=hit&&criticalLands(aim,roll.kept===20||mode.autoCrit);
   log(battle,'Flame Blade attack on '+label+' · '+roll.total+(hit?' hits.':' misses.'));
   if(hit){
    const retaliates=wildSurgeRetaliates(aim);
    applyBlock(ctx,[aim],{kind:'damage',damage:[{formula:'3d6',type:'fire',upcast:'1d6',upcastStep:2}]},{critical});
    if(retaliates)wildSurgeRetaliation(battle,aim,caster,map,random);
   }
  } else {
   for(const block of rule.effects){
    const cells=areaOf(battle,map,rule,caster,aim,{area:block.area});
    const origin=sustain.mode==='call-lightning'?aim:caster;
    const affected=battle.actors.filter(actor=>occupies(actor)&&(actor.sceneKey ?? map?.key)===map?.key&&touches(actor,cells)&&lineClear(battle,origin,actor,map)&&(sustain.mode!=='sunbeam'||actor!==caster));
    let coverReader;
    const coverFor=actor=>coverBonus(battle,map,origin,actor,undefined,{reader:coverReader??=createCoverReader(battle,map)});
    applyBlock({...ctx,coverFor},affected,stormBolt(ctx,block),{entryKey:"sustain"});
    if(battle.round&&caster.side==='party')for(const actor of affected)if(actor.side==='hostile'&&!actor.dead)joinInitiative(battle,actor,random);
   }
  }
 });
}

// The deed is chosen and checked first, so a bad aim spends nothing.
function sustainHeld(battle,caster,aim,map,random,options){
 const sustain=caster.concentration.sustain,{rule,slot,dc,ability}=sustain,action=spellSustainActions[sustain.mode];
 if(!actorIsUp(caster)||incapacitated(caster))throw Error('Choose a conscious character.');
 const ctx={battle,caster,map,random,rule,slot,options:{},dc,ability,level:caster.level??1,saves:new Map()};
 const heal=target=>applyBlock(ctx,[target],{kind:'healing',trigger:'cast',damage:[{formula:'2d6',type:'healing'}]},{entryKey:'sustain'});
 // Each meteor is a blast of its own: everyone within 5 feet of where it lands saves.
 const burst=spot=>{
  const cells=areaOf(battle,map,{...rule,shape:'circle',radius:5},caster,spot),parts=[{formula:'2d6',type:'fire'}];
  const visual=resolveSpellAnimation(rule.name,rule,{distanceFt:distanceFt(caster,spot)});
  withActionEvent(battle,caster,{action:rule.name+' · Meteor',kind:'spell',...spellVisualEvent(visual,caster,null,{square:spot,diameter:3})},()=>{
   const affected=battle.actors.filter(actor=>occupies(actor)&&(actor.sceneKey??map?.key)===map?.key&&touches(actor,cells)&&lineClear(battle,spot,actor,map));
   let coverReader;
   const coverFor=actor=>coverBonus(battle,map,spot,actor,undefined,{reader:coverReader??=createCoverReader(battle,map)});
   log(battle,caster.name+' hurls a meteor.');
   applyBlock({...ctx,coverFor,saves:new Map()},affected,{kind:'damage',save:'dex',onSave:'half',damage:parts},{entryKey:'sustain'});
   if(battle.round&&caster.side==='party')for(const actor of affected)if(actor.side==='hostile'&&!actor.dead)joinInitiative(battle,actor,random);
  });
  options.blasted?.(cells,parts);
  catchAlight(battle,{random,map});
 };
 const free=meteorsFree(battle,sustain);
 if(free && battle.round && !canTakeTurn(battle,caster))throw Error('Wait for your turn.');
 const deed=heldActions[sustain.mode](ctx,aim,{choice:options.choice,points:options.points,speedOf,heal,burst});
 if(free){ /* It came with the casting. */ }
 else if(action.timing==='bonus'){
  const view=turnView(battle,caster);
  checkCast(view,caster,0,0,'bonus',{itemPower:true});
  if(battle.round)view.bonusUsed=true;
 }else spendObjectAction(battle,caster,action.name);
 sustain.round=battle.round;
 sustain.combat=battle.combatId;
 return withActionEvent(battle,caster,{action:action.name,kind:'spell',target:aim?.name,targetActor:aim?.id},()=>withMagic(deed));
}

// ───────────── zones ─────────────
// A `status.zone` block grants its status to eligible creatures standing in the zone and takes it away when they leave
// or the zone ends (Arrow of Renewal: allies in the meadow have +2 AC).
function dropOrphanZoneStatuses(battle){
 const live=new Set((battle.spellZones??[]).map(zone=>zone.id));
 for(const actor of battle.actors)if(actor.conditions?.some(entry=>entry.zoneId&&!live.has(entry.zoneId))){
  actor.conditions=actor.conditions.filter(entry=>!entry.zoneId||live.has(entry.zoneId));
 }
}
export function syncZoneStatuses(battle,random=Math.random){
 if(!battle.spellZones?.some(zone=>zone.custom&&zone.rule?.effects?.some(block=>block.status?.zone))){dropOrphanZoneStatuses(battle);return;}
 for(const zone of battle.spellZones){
  if(!zone.custom)continue;
  const rule=upgradeZone(zone),caster=battle.actors.find(actor=>actor.id===zone.caster);
  if(!caster)continue;
  for(const block of rule.effects){
   if(!block.status?.zone)continue;
   for(const actor of battle.actors){
    if(actor.dead)continue;
    const inside=occupies(actor)&&within(battle,undefined,zone,actor)&&allowedByAffects(caster,actor,block.affects)&&!(block.excludeTypes&&block.excludeTypes.includes(actor.creatureType));
    const entry=(actor.conditions??[]).find(candidate=>candidate.zoneId===zone.id);
    if(inside&&!entry){
     const remaining=zone.expires!=null?Math.max(1,zone.expires-(battle.elapsed??0)):undefined;
     addStatus({...zoneContext(battle,zone,caster,random),zoneId:zone.id},actor,{...block.status,...(remaining?{duration:remaining}:{})});
    }else if(!inside&&entry){
     actor.conditions=actor.conditions.filter(candidate=>candidate!==entry);
     log(battle,entry.name+' ends on '+actor.name+' (left '+(zone.name||rule.name)+').');
    }
   }
  }
 }
 dropOrphanZoneStatuses(battle);
}
export function expireCustomZones(battle){const before=battle.spellZones?.length??0;expireShelters(battle);battle.spellZones=(battle.spellZones??[]).filter(zone=>{if(!zone.custom)return true;upgradeZone(zone);if(!battle.round&&zone.endRound!=null&&(battle.elapsed??0)>=(zone.createdElapsed??0)+6)return false;if(zone.expires!=null&&zone.expires<=(battle.elapsed??0))return false;if(zone.endRound!=null && (battle.round>zone.endRound || battle.actors.find(actor=>actor.id===zone.caster)?.dead && battle.round===zone.endRound && battle.turn>battle.order.indexOf(zone.caster)))return false;return true;});if(before!==battle.spellZones.length)dropOrphanZoneStatuses(battle);}
function zoneContext(battle,zone,caster,random){return {battle,caster,rule:zone.rule,slot:zone.slot,dc:zone.dc,level:zone.level??caster.level??1,ability:zone.ability??caster.spellAbility,random,saves:new Map(),options:{alchemicalSavant:zone.alchemicalSavant},wardZone:zone.id};}
function runZoneBlock(battle,zone,caster,actor,index,label,random,map){
 const block=zone.rule.effects[index];
 const resolve=()=>applyBlock({...zoneContext(battle,zone,caster,random),map:map??adventureBoard(battle),environment:Boolean(zone.environment)},
  [actor],block,{entryKey:'zone'+index});
 withActionEvent(battle,zone.environment ? actor : caster,{action:zone.name+' · '+label,kind:zone.environment ? 'hazard' : 'spell',
  target:actor.name,targetActor:actor.id},()=>zone.environment ? resolve() : withMagic(resolve));
 // Cordon of Arrows: each firing uses up one of the planted arrows.
 if(zone.rule.charges&&(zone.spent=(zone.spent??0)+1)>=zone.rule.charges+(zone.rule.chargesPerSlot??0)*Math.max(0,zone.slot-zone.rule.level)){
  battle.spellZones=battle.spellZones.filter(entry=>entry!==zone);
  log(battle,'The '+zone.name+' has no arrows left.');
 }
}
export function customZoneTriggers(battle,actor,phase,from,random=Math.random,options={}){
 // Whatever is lying on the floor acts at the same moments the spell areas do.
 if(!options.onlyZone)surfaceTriggers(battle,actor,phase,from,random);
 const {onlyZone}=options;
 expireCustomZones(battle);syncZoneStatuses(battle,random);if(!actor||!occupies(actor))return;
 for(const zone of (onlyZone ? [onlyZone] : [...(battle.spellZones??[])])){
  if(!zone?.custom||actor.antimagic&&!zone.environment)continue;
  if (zone.environment?.drainPerMinute &&
      (actor.altitudeFt ?? 0)>=Math.ceil((zone.expires-(battle.elapsed ?? 0))/60)*zone.environment.drainPerMinute) continue;
  const caster=zone.environment ? {id:null,name:zone.name,...zone.square,side:'neutral'} :
   battle.actors.find(actor=>actor.id===zone.caster);
  if(!caster || zone.environment && actor.sceneKey && actor.sceneKey!==zone.environment.sceneKey)continue;
  if(!zone.environment && !zone.shelter && shelterBlocksPath(battle,adventureBoard(battle),zone.square??caster,actor,{spellRank:zone.slot}))continue;
  if(zone.environment?.partyId && actor.side==='party' && actorPartyId(actor)!==zone.environment.partyId)continue;
  for(const [i,block] of zone.rule.effects.entries()){
   const trigger=block.trigger??'cast',stepping=phase==='enter'&&trigger==='step';
   if(trigger!==phase&&!stepping)continue;
   const cells=zone.environment ? zone.cells : zone.effectCells[i];
   if(!within(battle,undefined,zone,actor,cells))continue;
   if(phase==='enter'&&!stepping&&from&&within(battle,undefined,zone,{...actor,...from},cells))continue;
   if(!stepping){
    const turn=battle.round?battle.round+':'+battle.order?.[battle.turn]:Math.floor((battle.elapsed??0)/6),stamp=actor.id+':'+phase+':'+i;
    if(zone.triggered[stamp]===turn)continue;zone.triggered[stamp]=turn;
   }
   runZoneBlock(battle,zone,caster,actor,i,({enter:'entered area',start:'start of turn',end:'end of turn',step:'moved through'}[phase]??phase),random,zone.environment ? adventureBoard(battle) : undefined);
  }
 }
 if(phase==='end')battle.spellZones=(battle.spellZones??[]).filter(zone=>!zone.custom||zone.endRound==null||zone.caster!==actor.id||battle.round<zone.endRound);
}
// Auras follow their caster.  Creatures newly inside trigger the aura's `enter` blocks.
function spendGuardian(battle,zoneId,dealt){
 const zone=(battle.spellZones??[]).find(entry=>entry.id===zoneId);
 if(!zone||(zone.spent=(zone.spent??0)+dealt)<60)return;
 battle.spellZones=battle.spellZones.filter(entry=>entry!==zone);
 log(battle,'The Guardian of Faith is spent and fades.');
}

// The disk stays within a step of its caster, wherever they end up.
function followDisk(battle,mover,map){
 for(const disk of battle.actors){
  if(!isFloatingDisk(disk)||disk.summoner!==mover.id||disk.dismissed||!occupies(mover)||disk.x!=null&&distanceFt(disk,mover)<=5)continue;
  const spot=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]].map(([dx,dy])=>({x:mover.x+dx,y:mover.y+dy}))
   .find(cell=>canStand(battle,disk,cell.x,cell.y,map));
  if(!spot)continue;
  disk.sceneKey=mover.sceneKey??map.key;
  placeToken(battle,disk,spot.x,spot.y,map);
 }
}

export function refreshFollowZones(battle,mover,map,random=Math.random){
 if(!map)return;
 followDisk(battle,mover,map);
 expireShelters(battle);
 for(const zone of battle.spellZones??[]){
  if(!zone.custom||!zone.follow||zone.caster!==mover.id||!occupies(mover))continue;
  upgradeZone(zone);
  if(zone.rule.barsLiving){
   const next=new Set(shapeCells(zone.rule,mover,mover,map));
   const forced=battle.actors.some(creature=>creature.id!==mover.id&&creature.summoner!==mover.id&&occupies(creature)&&!creature.dead&&(creature.sceneKey??map.key)===map.key&&
    !['undead','construct'].includes(creature.creatureType)&&actorCells(creature).some(cell=>next.has(key(cell.x,cell.y)))&&!actorCells(creature).some(cell=>zone.cells.includes(key(cell.x,cell.y))));
   if(forced){log(battle,zone.name+' is pushed against the living and breaks.');endConcentration(battle,mover);continue;}
  }
  const before=zone.effectCells;
  // Who was inside has to be asked before the zone moves.
  const were=new Set(battle.actors.flatMap(creature=>zone.rule.effects.map((block,i)=>
   within(battle,map,zone,creature,before[i]??[]) ? creature.id+':'+i : null)));
  zone.square={x:mover.x,y:mover.y,onDeck:Boolean(mover.onDeck),altitudeFt:mover.altitudeFt??0};
  zone.lift=areaLift(battle,map,mover,zone.rule);
  zone.cells=[...shapeCells(zone.rule,mover,mover,map)];
  zone.effectCells=zone.rule.effects.map(effect=>[...shapeCells(zone.rule,mover,mover,map,{area:effect.area})]);
  for(const creature of battle.actors){
   if(creature.id===mover.id||!occupies(creature)||creature.dead)continue;
   for(const [i,block] of zone.rule.effects.entries()){
    if(!['enter','step'].includes(block.trigger??'cast')||were.has(creature.id+':'+i)||!within(battle,map,zone,creature,zone.effectCells[i]))continue;
    const turn=battle.round?battle.round+':'+battle.order?.[battle.turn]:Math.floor((battle.elapsed??0)/6),stamp=creature.id+':enter:'+i;
    if(block.trigger==='enter'){if(zone.triggered[stamp]===turn)continue;zone.triggered[stamp]=turn;}
    runZoneBlock(battle,zone,mover,creature,i,'entered area',random,map);
   }
  }
 }
}
export function moveCustomSphere(battle,caster,zoneId,square,map,random=Math.random){
 battle=turnView(battle,caster);const zone=battle.spellZones?.find(zone=>zone.id===zoneId&&zone.caster===caster.id&&['movable','sphere'].includes(upgradeZone(zone)?.shape));
 if(!zone||!actorIsUp(caster)||incapacitated(caster)||battle.movement||battle.classReaction)throw Error('This sphere cannot be controlled now.');
 if(battle.round&&(!canTakeTurn(battle,caster)||battle.bonusUsed))throw Error('This character’s bonus action is unavailable.');
 if(!Number.isInteger(square?.x)||!Number.isInteger(square?.y)||square.x<0||square.y<0||square.x>=map.cols||square.y>=map.rows||distanceFt(zone.square,square)>zone.rule.move)throw Error('Choose a sphere destination within '+zone.rule.move+' feet.');
 const prior={x:zone.square.x,y:zone.square.y};
 const path=lineSquares(prior,square);
 let destination=prior,target,contact;
 for(const step of path.slice(1)){
  const cell=key(step.x,step.y);
  if(!mapFloor(map,step.x,step.y,battle)||battle.terrain[cell]==='wall'||crossesMapWall(map,destination,step,battle)||
     battle.spellZones?.some(zone=>zone.blocksMovement&&zone.cells?.includes(cell)))throw Error('A wall blocks the sphere’s path.');
  target=battle.actors.find(actor=>occupies(actor)&&!actor.untargetable&&
    (actor.sceneKey??map.key)===map.key&&actorCells(actor).some(cell=>cell.x===step.x&&cell.y===step.y));
  if(target){contact=step;break;}
  destination=step;
 }
 if(!contact&&destination===prior)throw Error('Choose a square to move the sphere into.');
 if(destination!==prior&&!canStand(battle,{id:'spell-sphere'},destination.x,destination.y,map))throw Error('The sphere needs an open stopping square.');
 const diameter=Math.max(1,(zone.rule.radius>0?zone.rule.radius*2:5)/5);
 const travel=distanceFt(prior,destination);
 return withActionEvent(battle,caster,{action:zone.name+(target?' · Ram':' · Move'),kind:'spell',target:target?.name,targetActor:target?.id,
  ...spellVisualEvent(resolveSpellAnimation(zone.name,zone.rule,{distanceFt:travel}),caster,target,{square:contact??destination,diameter,from:prior}),
  attackDistance:travel},()=>{
  if(battle.round)battle.bonusUsed=true;zone.square=destination;zone.cells=[...shapeCells(zone.rule,caster,destination,map)];zone.effectCells=zone.rule.effects.map(effect=>[...shapeCells(zone.rule,caster,destination,map,{area:effect.area})]);
 settleLightingZone(battle,map,zone);
  if(target)withMagic(()=>{
   const context={...zoneContext(battle,zone,caster,random),map};
   for(const block of zone.rule.effects.filter(block=>block.trigger==='ram'))applyBlock(context,[target],block);
  });
  catchAlight(battle,{random,map});
  log(battle,caster.name+' moves '+zone.name+(target?' into '+target.name:'')+'.');if(!battle.round)advanceTime(battle,6);
 });
}

/** Wall of Light follow-up: action to fire a radiant beam at a creature within 60 ft of the wall. */
export function fireZoneBeam(battle,caster,zoneId,target,map,random=Math.random){
 battle=turnView(battle,caster);
 const zone=battle.spellZones?.find(entry=>entry.id===zoneId&&entry.caster===caster.id);
 if(!zone?.custom||!upgradeZone(zone))throw Error('That wall is gone.');
 const beams=zone.rule.effects.filter(block=>(block.trigger??'cast')==='beam');
 if(!beams.length)throw Error('This wall has no beam action.');
 if(!actorIsUp(caster)||incapacitated(caster)||battle.movement||battle.classReaction)throw Error('The beam action is unavailable.');
 if(battle.round&&(!canTakeTurn(battle,caster)||battle.action))throw Error('This character’s action is unavailable.');
 if(!target||!battle.actors.includes(target)||!occupies(target)||target.dead)throw Error('Choose a creature for the beam.');
 const nearWall=zone.cells?.some(cell=>{const [x,y]=String(cell).split(':').map(Number);return Number.isFinite(x)&&distanceFt({x,y},target)<=60;});
 if(!nearWall||!canSee(battle,caster,target,map))throw Error('Choose a creature you can see within 60 feet of the wall.');
 if(charmedBy(caster,target))throw Error('This character is charmed by the target.');
 const distance=distanceFt(caster,target);
 return withActionEvent(battle,caster,{action:zone.name+' · Beam',kind:'spell',target:target.name,targetActor:target.id,
  ...spellVisualEvent(resolveSpellAnimation(zone.name,zone.rule,{distanceFt:distance}),caster,target,{square:target})},()=>{
  if(battle.round)battle.action='spell';
  breakInvisibility(battle,caster);
  const mode=attackMode(battle,caster,target,{map},true,distance);
  const roll=d20(caster.spellAttack,{...mode,actor:caster,random,label:zone.name+' beam'});
  addInspiration(caster,roll,random);addSpellRollModifiers(caster,roll,'attack',random);
  const hit=resolveAttackHit(battle,caster,target,roll,{map,spell:true},random);
  const critical=hit&&criticalLands(target,roll.kept===20||Boolean(mode.autoCrit));
  endStatuses(target,'onAttacked');endStatuses(caster,'onAttack');
  log(battle,caster.name+' launches a beam from '+zone.name+' at '+target.name+' — '+roll.breakdown+' = '+roll.total+(critical?', critical hit.':hit?', hit.':', miss.'));
  recordAction(battle,caster,{outcome:critical?'Critical hit':hit?'Hit':'Miss',total:roll.total,roll:roll.breakdown,target:target.name,targetActor:target.id});
  if(hit){
   const retaliates=wildSurgeRetaliates(target);
   tryWarEchoes(battle,caster,target,beams.find(block=>block.damage?.length)?.damage[0].type,map,random);
   for(const [index,block] of beams.entries())applyBlock({...zoneContext(battle,zone,caster,random),map},[target],block,{critical,entryKey:'beam'+index});
   if(retaliates)wildSurgeRetaliation(battle,target,caster,map,random);
   applyAttackRiders(battle,caster,target,{ranged:true,spell:true},critical,random);
  }
  if(!battle.round)advanceTime(battle,6);
 });
}
export const spellSummons=summonedBy;

// Apply lingering / delayed damage when a status's `until` stamp is reached, then drop the status.
export function flushPendingDamage(battle,subject,when,random=Math.random){
 const round=battle.round||0;
 for(const actor of battle.actors){
  const ending=(actor.conditions??[]).filter(entry=>entry.pendingDamage&&entry.until&&entry.until.actor===subject.id&&entry.until.when===when&&round>=entry.until.round);
  if(!ending.length)continue;
  actor.conditions=actor.conditions.filter(entry=>!ending.includes(entry));
  for(const entry of ending){
   if(!actorIsUp(actor))continue;
   const roll=rollDice(entry.pendingDamage.formula,{random,label:(entry.name||'Lingering')+' damage'});
   const outcome=applyDamage(battle,actor,roll.total,entry.pendingDamage.type,false,random,battle.actors.find(a=>a.id===entry.source),{spell:true,magical:true});
   log(battle,actor.name+' takes '+outcome.damage+' '+entry.pendingDamage.type+' damage from '+entry.name+' ('+roll.breakdown+').');
  }
 }
}
