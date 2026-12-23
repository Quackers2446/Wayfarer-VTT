import {coverBonus,createCoverReader,tacticalCover} from './combat-cover.mjs';
import {hasFeat,isRangedWeapon} from './feats.mjs';
import {equippedInfusion} from './equipment.mjs';
export {createCoverReader,tacticalCover};
import {hasHighGround} from './elevation.mjs';
import {sceneLighting,sceneLightReader,perceivedLight} from './adventure-lighting.mjs';
import {damagePills,spellDamage,weaponDamagePreview} from './damage-preview.mjs';
import {carriedLights} from './weapon-effects.mjs';
import {activeHandLight} from './carried-light.mjs';
import {armorClass,attackMode,canSee,diceTerms,distanceFt,exploringMovement,lineClear,moveLeft,previewMovement,
  hasFeature,passesD20,rangedBlockedByZone,rollModifiersFor,savingThrowProfile,spellcastingScores,spellSaveOptions,threatensOpportunity,weaponAttackProfile,zoneAlongLine} from './combat.mjs';
import {activeConditionNames,modsOf} from './conditions.mjs';
import {customSaveOptions} from './custom-spells.mjs';
import {martialArtsWeapon} from './attack-scaling.mjs';
import {weaponProperties} from './weapon-properties.mjs';
import {superiorityFaces} from './class-core.mjs';
import {prepareMetamagic} from './metamagic.mjs';
import {channelMagicOrigin} from './class-companions.mjs';
import {originatesAtCaster,shapeCells} from './spell-shapes.mjs';
import {touchesArea} from './actor-space.mjs';

export function createTacticalCache(limit = 96) {
  let frame;
  const entries = new Map();
  return {
    read(context, key, evaluate) {
      if (!frame || frame.length !== context.length || frame.some((value,index) => value !== context[index])) {
        frame = context;
        entries.clear();
      }
      if (entries.has(key)) return entries.get(key);
      const result = evaluate();
      if (entries.size >= limit) entries.delete(entries.keys().next().value);
      entries.set(key,result);
      return result;
    },
    clear() { frame = undefined; entries.clear(); },
  };
}

const convolve=(first,second)=>{
  const values=new Map();
  for (const [a,p] of first) for (const [b,q] of second) {
    values.set(a+b,(values.get(a+b) ?? 0)+p*q);
  }
  return values;
};
function diceDistribution(formulas) {
  let result=new Map([[0,1]]);
  for (const formula of formulas) for (const term of diceTerms(formula) ?? []) {
    const sides=term.faces ?? 0;
    if (!sides) result=convolve(result,[[term.sign*term.flat,1]]);
    else {
      const die=Array.from({length:sides},(_,i)=>[(i+1)*term.sign,1/sides]);
      for (let i=0;i<term.count;i++) result=convolve(result,die);
    }
  }
  return result;
}

export function d20Odds({bonus,threshold,advantage,disadvantage,modifiers=[],attack=false,save=false,autoCrit=false,
  focusedAim=0,precisionFaces=0,seeking=false,mirror=0}) {
  if (!Number.isFinite(bonus) || !Number.isFinite(threshold)) return null;
  const adjustments=diceDistribution(modifiers);
  const mode=Boolean(advantage)===Boolean(disadvantage) ? 0 : advantage ? 1 : -1;
  const passes=(face,total)=>attack || save ? passesD20(face,total,threshold) : total>=threshold;
  let success=0,crit=0;
  function tally(face,total,weight) {
    if (attack && face!==1 && face!==20 && total<threshold) {
      if (total+focusedAim>=threshold) total=threshold;
      else if (precisionFaces) {
        const good=Math.max(0,precisionFaces-Math.ceil(threshold-total)+1);
        tally(face,threshold,weight*good/precisionFaces);
        return;
      }
    }
    if (!passes(face,total)) return;
    const hitWeight=face===20 ? weight : weight*(1-mirror);
    success+=hitWeight;
    if (attack && (face===20 || autoCrit)) crit+=hitWeight;
  }
  const keep=(a,b)=>mode===1 ? Math.max(a,b) : mode===-1 ? Math.min(a,b) : a;
  for (let face=1;face<=20;face++) for (const [adjustment,probability] of adjustments) {
    const total=face+bonus+adjustment;
    if (seeking && !passes(face,total)) {
      // Seeking replaces the kept die. The other die remains in the roll.
      for (let other=1;other<=(mode ? 20 : 1);other++) {
        if (keep(face,other)!==face) continue;
        const copies=mode && face!==other ? 2 : 1;
        for (let reroll=1;reroll<=20;reroll++) {
          tally(keep(reroll,other),total+reroll-face,probability*copies/(mode ? 8000 : 400));
        }
      }
    } else {
      const weight=mode===1 ? (2*face-1)/400 : mode===-1 ? (41-2*face)/400 : 1/20;
      tally(face,total,weight*probability);
    }
  }
  return {success:Math.min(1,Math.max(0,success)),crit:Math.min(1,Math.max(0,crit))};
}

const coverLabels={none:'No cover',half:'+2 Half cover',threeQuarters:'+5 Three-quarters cover',total:'Total cover'};
export function moveTactics(battle,map,actor,x,y,{jump=false,visible}={}) {
  const route=previewMovement(battle,actor,x,y,map,{jump});
  if (!route) return null;
  const exploring=exploringMovement(battle,actor);
  const oaThreats=[],difficult=[];
  let from=actor;
  for (const step of route.path) {
    if (step.difficult) difficult.push(step);
    if (!exploring) for (const foe of battle.actors) {
      if ((!visible || visible.has(foe.id)) && !oaThreats.some(entry=>entry.enemyId===foe.id) &&
          threatensOpportunity(battle,actor,foe,from,step,map)) {
        oaThreats.push({enemyId:foe.id,fromCell:{x:from.x,y:from.y},toCell:{x:step.x,y:step.y}});
      }
    }
    from=step;
  }
  const dest={...actor,x,y,absoluteAltitudeFt:route.path.at(-1)?.absolute ?? actor.absoluteAltitudeFt};
  const authored=sceneLighting(battle,map).mode==='authored';
  const movesLight=authored&&(activeHandLight(actor,battle)||actor.spellLights?.length||carriedLights(actor).length);
  const projected=movesLight?{...battle,actors:battle.actors.map(entry=>entry.id===actor.id?dest:entry)}:battle;
  const read=authored?sceneLightReader(projected,map):undefined;
  const light=authored?perceivedLight(projected,map,dest,dest,read):null;
  const enemies=battle.actors.filter(entry=>entry.side==='hostile' && !entry.dead && entry.x!=null && (entry.sceneKey ?? map.key)===map.key && (!visible || visible.has(entry.id)));
  const cover=enemies.length ? createCoverReader(battle,map,undefined,visible) : null;
  const sightlines=enemies.map(enemy=>({id:enemy.id,visible:canSee(projected,dest,enemy,map,{readLight:read}),
    cover:cover(dest,enemy),destinationCover:cover(enemy,dest)}));
  return {...route,difficult,oaThreats,sightlines,light,remaining:exploring ? null : moveLeft(battle,actor)-(route.moveCost ?? route.cost)};
}

export function enemyDetails(actor) {
  const resistances = [...new Set([...(actor.resist ?? []), ...modsOf(actor).resist])];
  const conditions = activeConditionNames(actor);
  return [actor.hp+'/'+actor.maxHp+' HP',
    'Resistances '+(resistances.join(', ') || 'none'), 'Conditions '+(conditions.join(', ') || 'none')];
}

export function aimTactics(battle,map,actor,target,{weapon,effect,spell,rank,cover='',mode:rollMode,visible,
  area=false,square,points,focusedAim=0,maneuver,metamagic,heightenedTarget,carefulTargets,transmuteType,seekingExtra,empoweredExtra}={}) {
  if (!actor || !target || !visible?.has(target.id)) return null;
  const custom=Boolean(effect?.custom);
  let def=custom ? effect.definition : effect;
  const options={map,mode:rollMode,heightenedTarget,carefulTargets,transmuteType,seekingExtra,empoweredExtra};
  if (def && spell) {
    try {
      def=prepareMetamagic(actor,spell,def,rank ?? spell.level,battle,metamagic,options);
    } catch (error) { return {pills:[error.message]}; }
  }
  const ability=def?.save ?? def?.effects?.find(block=>block.save)?.save;
  if (weapon) weapon=weaponProperties(martialArtsWeapon(actor,weapon));
  const type=weapon || def?.attack ? 'attack' : ability ? 'save' : null;
  const spellHit=custom && spell ? spellDamage(actor,target,def,rank ?? spell.level) : null;
  const spellPath=spell?{spellRank:rank || spell.level}:undefined;
  // Magic Missile and the like need no roll, but the damage is still worth showing.
  if (!type) return spellHit && !area && distanceFt(actor,target) <= (def.range ?? Infinity) && lineClear(battle,actor,target,map,spellPath)
    ? {damage:spellHit,pills:damagePills(spellHit,target)} : null;
  const delivery=!area && spell && channelMagicOrigin(battle,actor,target,spell,map);
  const fromActor=custom ? originatesAtCaster(def) : Boolean(def?.cone);
  const origin=area && square && !fromActor ? square : delivery || actor;
  const readCover=createCoverReader(battle,map,undefined,visible);
  const tier=points?.length && area && def?.points
    ? points.filter(point=>touchesArea(target,shapeCells(def,actor,point,map))).map(point=>readCover(point,target,spellPath))
      .sort((a,b)=>['none','half','threeQuarters','total'].indexOf(a)-['none','half','threeQuarters','total'].indexOf(b))[0] ?? 'total'
    : readCover(origin,target,spellPath);
  const coverApplies=type==='attack' || ability==='dex' && !def.ignoresCover;
  const ignoreCover=weapon?.normalRange && isRangedWeapon(weapon) && hasFeat(actor,'Sharpshooter');
  const ignoreHalfCover=spell && (equippedInfusion(actor,'Enhanced Arcane Focus') ?? equippedInfusion(actor,'+1 Wand of the War Mage'));
  const bonusCover=coverApplies && !ignoreCover ? coverBonus(battle,map,origin,target,area || delivery ? undefined : cover,{tier,ignoreHalfCover:type==='attack'&&ignoreHalfCover}) : 0;
  const distance=distanceFt(origin,target);
  const range=weapon ? weapon.longRange || weapon.normalRange || weapon.reach || 5 : def?.range;
  const pills=[];
  if(sceneLighting(battle,map).mode==='authored'){
    const light=perceivedLight(battle,map,origin,target);
    if(light==='dim')pills.push('Dim light · sight Perception disadvantage');
    if(light==='dark')pills.push('Darkness · target unseen');
  }
  if(weapon?.twoHanded&&activeHandLight(actor,battle))return {pills:[...pills,'Set down your light to use both hands']};
  const fullCover=tier==='total' && (!area || custom) || cover==='full' && !area && !delivery;
  if (fullCover) pills.push(coverLabels.total);
  else if (bonusCover) pills.push(coverLabels[bonusCover===2?'half':'threeQuarters']);
  if (fullCover || !area && (
      def?.sight && !canSee(battle,origin,target,map) ||
      weapon && zoneAlongLine(battle,actor,target,zone=>zone.blocksMovement))) return {pills:[...pills,'Blocked']};
  if (!area && Number.isFinite(range) && distance>range) return {pills:[...pills,'Out of range']};
  if (weapon?.normalRange && !weapon.spellAttack && rangedBlockedByZone(battle,actor,target)) return {pills:[...pills,'Projectile deflected']};
  const {spellDC,spellAttack}=spellcastingScores(actor,spell);
  const saveOptions=type==='save' ? custom
    ? {...customSaveOptions(battle,target,ability,Boolean(def.heightened && heightenedTarget===target.id)),extra:bonusCover}
    : spellSaveOptions(battle,actor,target,def,options,bonusCover) : null;
  const profile=type==='save' ? savingThrowProfile(target,ability,saveOptions) : weapon
    ? weaponAttackProfile(battle,actor,target,weapon,options)
    : {bonus:spellAttack,mode:attackMode(battle,actor,target,options,custom ? def.attack==='ranged' : !delivery,distance)};
  const modes=profile.mode ?? profile,source=type==='attack' ? actor : target;
  const mods=rollModifiersFor(source,type);
  if (source.inspirationArmed && source.inspiration?.faces) mods.push({name:'Bardic Inspiration',formula:'1d'+source.inspiration.faces});
  else if (source.inspiration?.faces) pills.push('Bardic Inspiration available');
  if (type==='save' && target.sliver) mods.push({name:'Mind Sliver',formula:'-1d4'});
  if (modes.advantage) pills.push('Advantage'+(type==='attack' && target.prone && distance<=5 ? ' · Prone' : type==='attack' && hasHighGround(battle,actor,target) ? ' · High ground' : ''));
  if (modes.disadvantage) pills.push('Disadvantage'+(type==='attack' && target.prone && distance>5 ? ' · Prone' : ''));
  pills.push(...mods.map(({name,formula})=>name+' '+(/^[+−–-]/.test(formula)?'':'+')+formula));
  if (def?.carefulTargets?.includes(target.id)) return {saveFailChance:0,pills:[...pills,'Careful Spell']};
  if (saveOptions?.autoFail) return {saveFailChance:1,pills:[...pills,'Automatic failure']};
  const damage=weapon ? weaponDamagePreview(battle,actor,target,weapon,{mode:modes,maneuver,map}) : spellHit;
  const damagePill=damagePills(damage,target,{save:type==='save'});
  pills.unshift(...damagePill);
  const images=type==='attack' && (weapon || custom) && (target.conditions ?? []).find(entry=>(entry.mods?.images ?? entry.images)>0);
  const count=images ? images.mods?.images ?? images.images : 0;
  if (count) pills.push('Mirror Image');
  const ki=weapon && hasFeature(actor,'Focused Aim') ? Math.min(3,focusedAim,actor.resources?.ki?.current ?? 0) : 0;
  const precision=weapon && maneuver==='precision' ? superiorityFaces(actor) : 0;
  if (ki) pills.push('Focused Aim');
  if (precision) pills.push('Precision Attack');
  if (def?.seeking) pills.push('Seeking Spell');
  const odds=d20Odds({...modes,bonus:profile.bonus,threshold:type==='attack' ? armorClass(target,battle)+bonusCover : spellDC,
    modifiers:mods.map(mod=>mod.formula),attack:type==='attack',save:type==='save',focusedAim:2*ki,precisionFaces:precision,
    seeking:Boolean(def?.seeking),mirror:count>=3 ? .75 : count===2 ? .65 : count===1 ? .5 : 0});
  if (!odds) return null;
  return type==='attack' ? {hitChance:odds.success,critChance:odds.crit,damage,pills} : {saveFailChance:1-odds.success,damage,pills};
}
