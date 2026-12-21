import {hasHighGround} from './elevation.mjs';
import {sceneLighting,sceneLightReader,perceivedLight} from './adventure-lighting.mjs';
import {damagePills,spellDamage,weaponDamagePreview} from './damage-preview.mjs';
import {carriedLights} from './weapon-effects.mjs';
import {activeHandLight} from './carried-light.mjs';
import {armorClass,attackMode,canSee,diceTerms,distanceFt,exploringMovement,lineClear,moveLeft,previewMovement,
  hasFeature,passesD20,rangedBlockedByZone,rollModifiersFor,savingThrowProfile,spellcastingScores,spellSaveOptions,threatensOpportunity,weaponAttackProfile,zoneAlongLine} from './combat.mjs';
import {actorCells,tokenSize} from './actor-space.mjs';
import {blockingSegments} from './dynamic-fog.mjs';
import {getWallData} from './map-walls.mjs';
import {segmentEnds,segmentIntersection} from './wall-geometry.mjs';
import {activeConditionNames,modsOf} from './conditions.mjs';
import {customSaveOptions} from './custom-spells.mjs';
import {martialArtsWeapon} from './attack-scaling.mjs';
import {weaponProperties} from './weapon-properties.mjs';
import {superiorityFaces} from './class-core.mjs';
import {prepareMetamagic} from './metamagic.mjs';
import {channelMagicOrigin} from './class-companions.mjs';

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
function boundsOverlap(a,b) {
  return a.left<=b.right && b.left<=a.right && a.top<=b.bottom && b.top<=a.bottom;
}

function segmentBounds(a,b,padding=0) {
  return {left:Math.min(a.x,b.x)-padding,right:Math.max(a.x,b.x)+padding,
    top:Math.min(a.y,b.y)-padding,bottom:Math.max(a.y,b.y)+padding};
}

/** Geometry shared by all cover queries against one board position. */
export function createCoverReader(battle,map,segments=blockingSegments(battle,map),visible) {
  const walls=segments.map(segment=>{
    const [a,b]=segmentEnds(segment);
    return {a,b,...segmentBounds(a,b)};
  });
  const blockers=battle.actors.filter(actor=>(!visible || visible.has(actor.id)) &&
    (actor.sceneKey ?? map.key)===map.key && !actor.dead && actor.x!=null && actor.y!=null)
    .flatMap(actor=>actorCells(actor).map(cell=>{
      const a={x:cell.x+.12,y:cell.y+.12},b={x:cell.x+.88,y:cell.y+.88};
      const topRight={x:b.x,y:a.y},bottomLeft={x:a.x,y:b.y};
      return {id:actor.id,...segmentBounds(a,b),edges:[[a,topRight],[topRight,b],[b,bottomLeft],[bottomLeft,a]]};
    }));
  // Low furniture a map lists (coffins, tables): half cover for whoever is behind it, never more.
  const low=(getWallData(map,battle)?.cover ?? []).map(({x,y})=>{
    const a={x:x+.12,y:y+.12},b={x:x+.88,y:y+.88},topRight={x:b.x,y:a.y},bottomLeft={x:a.x,y:b.y};
    return {x,y,...segmentBounds(a,b),edges:[[a,topRight],[topRight,b],[b,bottomLeft],[bottomLeft,a]]};
  });
  return (from,to,path)=>{
    if (!lineClear(battle,from,to,map,path)) return 'total';
    const size=tokenSize(to),offset=tokenSize(from)/2;
    const start={x:from.x+offset,y:from.y+offset};
    // Nobody hides behind the thing they are standing on.
    const under=cell=>[from,to].some(actor=>cell.x>=actor.x&&cell.x<actor.x+tokenSize(actor)&&cell.y>=actor.y&&cell.y<actor.y+tokenSize(actor));
    const between=low.filter(cell=>!under(cell));
    let blocked=0,behind=false;
    for (const [x,y] of [[.08,.08],[size-.08,.08],[.08,size-.08],[size-.08,size-.08]]) {
      const end={x:to.x+x,y:to.y+y},ray=segmentBounds(start,end,.001);
      const intersects=(a,b)=>{
        const hit=segmentIntersection(start,end,a,b);
        return hit?.t>0.001 && hit.t<.999;
      };
      behind ||= between.some(cell=>boundsOverlap(ray,cell) && cell.edges.some(([a,b])=>intersects(a,b)));
      if (walls.some(wall=>boundsOverlap(ray,wall) && intersects(wall.a,wall.b)) ||
          blockers.some(blocker=>blocker.id!==from.id && blocker.id!==to.id && boundsOverlap(ray,blocker) &&
            blocker.edges.some(([a,b])=>intersects(a,b)))) {
        if (++blocked===3) return 'threeQuarters';
      }
    }
    return blocked || behind ? 'half' : 'none';
  };
}

export function tacticalCover(battle,map,from,to,segments,visible,path) {
  return createCoverReader(battle,map,segments,visible)(from,to,path);
}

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
  area=false,focusedAim=0,maneuver,metamagic,heightenedTarget,carefulTargets,transmuteType,seekingExtra,empoweredExtra}={}) {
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
  const origin=delivery || actor;
  const tier=tacticalCover(battle,map,origin,target,undefined,visible,spellPath);
  const coverApplies=!delivery && (type==='attack' || ability==='dex' && !def.ignoresCover);
  const manual=cover==='full' ? 'total' : cover==='2' ? 'half' : cover==='5' ? 'threeQuarters' : 'none';
  const bonusCover=coverApplies ? Number(cover)||0 : 0;
  const distance=distanceFt(origin,target);
  const range=weapon ? weapon.longRange || weapon.normalRange || weapon.reach || 5 : def?.range;
  const pills=[];
  if(sceneLighting(battle,map).mode==='authored'){
    const light=perceivedLight(battle,map,origin,target);
    if(light==='dim')pills.push('Dim light · sight Perception disadvantage');
    if(light==='dark')pills.push('Darkness · target unseen');
  }
  if(weapon?.twoHanded&&activeHandLight(actor,battle))return {pills:[...pills,'Set down your light to use both hands']};
  if (tier!=='none' && !area && tier!==manual) {
    pills.push(tier==='total' ? coverLabels.total : coverLabels[tier].replace(/^\+\d /,'')+' available');
  }
  if (manual!=='none' && (coverApplies || manual==='total' && !area && !delivery)) pills.push(coverLabels[manual]);
  if (!area && (tier==='total' || manual==='total' && !delivery ||
      def?.sight && !canSee(battle,origin,target,map) ||
      weapon && zoneAlongLine(battle,actor,target,zone=>zone.blocksMovement))) return {pills:[...pills,'Blocked']};
  if (!area && Number.isFinite(range) && distance>range) return {pills:[...pills,'Out of range']};
  if (weapon?.normalRange && !weapon.spellAttack && rangedBlockedByZone(battle,actor,target)) return {pills:[...pills,'Projectile deflected']};
  const {spellDC,spellAttack}=spellcastingScores(actor,spell);
  const saveOptions=type==='save' ? custom
    ? customSaveOptions(battle,target,ability,Boolean(def.heightened && heightenedTarget===target.id))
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
  const odds=d20Odds({...modes,bonus:profile.bonus,threshold:type==='attack' ? armorClass(target)+bonusCover : spellDC,
    modifiers:mods.map(mod=>mod.formula),attack:type==='attack',save:type==='save',focusedAim:2*ki,precisionFaces:precision,
    seeking:Boolean(def?.seeking),mirror:count>=3 ? .75 : count===2 ? .65 : count===1 ? .5 : 0});
  if (!odds) return null;
  return type==='attack' ? {hitChance:odds.success,critChance:odds.crit,damage,pills} : {saveFailChance:1-odds.success,damage,pills};
}
