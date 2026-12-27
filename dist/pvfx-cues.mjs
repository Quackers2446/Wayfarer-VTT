// Turns what happened (the shared action log) and how things stand (the board's state) into pixel
// effects. Pure: no page, no rules changes, and the same answer on every player's screen.
import * as M from './pvfx-map.mjs';
import {effectInfo} from './pvfx.mjs';

const {fxKey}=M;
const finite=point=>point&&Number.isFinite(point.x)&&Number.isFinite(point.y);
const spot=point=>({x:point.x,y:point.y,...(point.creatureSize&&{creatureSize:point.creatureSize})});
const actorOf=(battle,id)=>battle?.actors?.find(actor=>actor.id===id);
const big=cell=>({L:1.25,H:1.5,G:1.8})[cell?.creatureSize]??1;
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
/** The same pick on every screen: by the event's number, not by chance. */
const pick=(list,seed)=>list[Math.abs(Number(seed)||0)%list.length];
const first=(table,text)=>table.find(([pattern])=>pattern.test(text))?.[1];

const sourceOf=event=>finite(event.visualFrom)?spot({creatureSize:event.creatureSize,...event.visualFrom}):finite(event)?spot(event):null;
function targetOf(event,battle){
  if(finite(event.visualPoint))return spot(event.visualPoint);
  const actor=actorOf(battle,event.targetActor);
  return finite(actor)?spot({x:actor.x,y:actor.y,creatureSize:actor.creatureSize}):null;
}
const impactSpots=event=>{
  const seen=new Map();
  for(const impact of event.impacts??[])if(finite(impact))seen.set(impact.actor??impact.x+':'+impact.y,spot(impact));
  return [...seen.values()];
};

/** A cue on one square. */
const on=(id,at,extra={})=>({id,at,...extra});
/** A cue turned from one square toward another. */
const toward=(id,from,at,extra={})=>({id,from,at,kind:'aim',anchor:'body',...extra});

// ---------- A and C. weapons ----------
const isRanged=event=>/projectile/.test(event.attackMotion??'')||event.melee===false;

export function weaponEntry(name){
  return first(M.MELEE,fxKey(name))??M.MELEE_DEFAULT;
}
export function rangedEntry(name){
  return first(M.RANGED,fxKey(name))??M.RANGED_DEFAULT;
}

/** The swing or shot itself. `previous` is the attacker's blow just before, for the second of a pair. */
export function attackCues(event,battle,{previous}={}){
  const from=sourceOf(event),to=targetOf(event,battle);
  if(!from||!to)return [];
  const miss=/^miss/i.test(event.outcome??''),name=fxKey(event.action),cues=[];
  if(isRanged(event)||distance(from,to)>2&&!/whip|lash|reach|halberd|glaive|pike/.test(name)){
    const shot=rangedEntry(name);
    // A miss sails on past.
    const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy)||1;
    const end=miss?{x:to.x+dx/length*1.2-dy/length*.6,y:to.y+dy/length*1.2+dx/length*.6}:to;
    let arrive=0;
    if(shot.lob)cues.push(toward(shot.lob,from,end,{scale:Math.max(.8,Math.min(2,length/3))}));
    if(shot.flight){
      cues.push({id:shot.flight,kind:'flight',from,at:end,arc:shot.lob ? .6 : 0});
      arrive=Math.min(650,Math.max(140,Math.round(distance(from,end)*55)));
    }
    else arrive=effectInfo(shot.lob)?.impact??300;
    if(shot.impact&&!miss){
      const info=effectInfo(shot.impact);
      // Arrivals drawn head-first are turned the way the shot was flying.
      cues.push(info&&info.px>info.w*.6?{...toward(shot.impact,from,to),delay:arrive,hit:true}:on(shot.impact,to,{delay:arrive,hit:true}));
    }
    if(distance(from,to)>=8&&!miss)cues.push(on(M.DRAW.glint,from,{}));
    return cues;
  }
  const entry=weaponEntry(name);
  const id=previous&&entry.off?entry.off:entry.id;
  const scale=big(from);
  cues.push(entry.dir?toward(id,from,to,{scale,hit:true}):on(id,to,{scale,from,face:true,hit:true}));
  if(entry.also)cues.push(entry.dir?toward(entry.also,from,to,{scale,delay:120}):on(entry.also,to,{from,face:true,scale,delay:120}));
  return cues;
}

/** Flourishes from what the attack's own notes say, and from how it came about. */
export function attackNotes(event,battle){
  const from=sourceOf(event),to=targetOf(event,battle);
  if(!from||!to)return [];
  const miss=/^miss/i.test(event.outcome??''),crit=/critical/i.test(event.outcome??''),cues=[];
  const notes=[event.action,...(event.messages??[])].join(' · ').toLowerCase();
  if(event.reaction)cues.push(on(M.HIT.counter[0],to,{delay:80}),on(M.HIT.counter[1],to,{delay:0,hold:500}));
  if(miss){
    if(/deflect/.test(notes))cues.push(on(M.HIT.perfectParry,to,{delay:120}));
    else if(event.blocked){
      const armed=actorOf(battle,event.targetActor);
      if(armed?.shield||armed?.shieldBonus)cues.push(on(M.HIT.parried,to,{delay:120,from,face:true}));
      else M.HIT.blocked.forEach((id,i)=>cues.push(on(id,to,{delay:120+i*60})));
    }
    return cues;
  }
  let flourishes=0;
  for(const [pattern,entry] of M.STRIKE_NOTES){
    if(flourishes>=2||!pattern.test(notes))continue;
    const where=entry.at==='actor'?from:to;
    cues.push(on(crit&&entry.crit?entry.crit:entry.id,where,{delay:140+flourishes*90,from,face:entry.at==='target'}));
    if(entry.also)cues.push(on(entry.also,where,{delay:200}));
    flourishes++;
  }
  return cues;
}

// ---------- D. spells ----------
export const spellKey=action=>{
  const key=fxKey(String(action??'').split(' · ')[0]);
  return key==='exhale dragons breath'?'dragons breath':key;
};
const damageTypeOf=event=>event.impacts?.find(impact=>impact.type&&!impact.healing)?.type||event.type||
  (event.impacts?.some(impact=>impact.healing)?'heal':'');
function spellShape(event){
  const kind=event.visual?.kind;
  if(kind==='cone'||kind==='line')return 'cone';
  if(kind==='ray'||event.roll!=null)return 'ray';
  return 'area';
}
/** The table's entry for a spell, or one made from its damage and shape. */
export function spellEntry(event){
  const known=M.SPELLS[spellKey(event.action)];
  if(known)return known;
  const type=damageTypeOf(event),family=M.SPELL_FALLBACK[type]??M.SPELL_FALLBACK.none;
  return {cast:M.ELEMENT_OF_DAMAGE[type]??'arcane',...family[spellShape(event)]};
}

export function spellCues(event,battle){
  const caster=finite(event)?spot(event):sourceOf(event);
  if(!caster)return [];
  const entry=spellEntry(event),cues=[on(M.CAST[entry.cast]??M.CAST.arcane,caster,{anchor:'ground'})];
  const aim=targetOf(event,battle)??(finite(event.visualAim)?spot(event.visualAim):null);
  let targets=impactSpots(event);
  if(!targets.length&&aim)targets=[aim,...(event.visualTargets??[]).filter(finite).map(spot)];
  if(!targets.length)targets=[caster];
  targets=targets.slice(0,7);
  const start=260;
  let landed=start;
  if(entry.fly){
    const shots=(entry.area&&aim?[aim]:targets).filter(to=>distance(caster,to)>0);
    for(const [i,to] of shots.entries()){
      cues.push({id:entry.fly,kind:'flight',from:caster,at:to,delay:start+i*70});
      const arrive=start+i*70+Math.min(650,Math.max(140,Math.round(distance(caster,to)*55)));
      landed=Math.max(landed,arrive);
      if(entry.hit&&!/^miss/i.test(event.outcome??'')){
        const info=effectInfo(entry.hit);
        cues.push(info&&info.px>info.w*.6?{...toward(entry.hit,caster,to),delay:arrive,hit:true}:on(entry.hit,to,{delay:arrive,hit:true}));
      }
    }
  }
  if(entry.beam)for(const [i,to] of targets.entries()){
    if(!distance(caster,to))continue;
    cues.push({id:entry.beam,kind:'beam',anchor:'body',from:caster,at:to,delay:start+i*60,hit:i===0});
    if(entry.hit&&!entry.fly)cues.push(on(entry.hit,to,{delay:start+i*60+80}));
  }
  if(entry.cone){
    const to=aim&&distance(caster,aim)?aim:targets.find(to=>distance(caster,to))??{x:caster.x+(event.side==='party'?1:-1),y:caster.y};
    const length=Number(event.visualLength)||3;
    entry.cone.forEach((id,i)=>{
      const info=effectInfo(id);
      if(info)cues.push(toward(id,caster,to,{delay:start+i*110,span:Math.max(2,Math.min(9,length)),hit:i===0}));
    });
  }
  const area=event.visualDiameter??(spellShape(event)==='area'?M.AREA_DIAMETER_FALLBACK:undefined);
  if(entry.area){
    const where=aim??targets[0];
    entry.area.forEach((id,i)=>{
      const info=effectInfo(id);
      if(!info)return;
      // Small art grows to the spell's size; big art is never shrunk below the board's own dot.
      const span=area>2?Math.max(info.w/24,Math.min(8,area)):undefined;
      cues.push(on(id,where,{delay:landed+i*150,span,anchor:undefined,hit:i===0&&!entry.fly}));
    });
  }
  for(const [i,id] of (entry.at??[]).entries())for(const [n,to] of targets.entries())
    cues.push(on(id,to,{delay:landed+i*140+n*60,hit:i===0&&n===0&&!entry.fly&&!entry.area}));
  const departed=finite(event.visualDeparture)?spot(event.visualDeparture):null;
  for(const [i,id] of (entry.from??[]).entries())cues.push(on(id,departed??caster,{delay:i*100}));
  for(const [i,id] of (entry.self??[]).entries())cues.push(on(id,caster,{delay:start+i*140}));
  return cues;
}

// ---------- M. doors, windows and walls struck ----------
const MATERIAL_WORDS=[[/wood|timber/,'wood'],[/iron|steel|metal/,'iron'],[/stone|brick|masonry|rock/,'stone'],[/glass|window/,'glass'],[/root/,'roots']];
export function structureCues(event,battle){
  const name=String(event.target??'').toLowerCase();
  if(actorOf(battle,event.targetActor)||!/door|window|wall|partition|shutter|gate/.test(name)||/^miss/i.test(event.outcome??''))return [];
  const at=targetOf(event,battle);
  if(!at)return [];
  const fx=M.MATERIAL_FX[first(MATERIAL_WORDS,name)??'wood'],broke=/broken/i.test(event.outcome??'');
  return (broke?fx.broke:[fx.hit]).map((id,i)=>on(id,at,{delay:200+i*130}));
}

// ---------- abilities, monsters and hazards ----------
function placed(parts,event,battle){
  const actor=finite(event)?spot(event):null,cues=[];
  const hurt=impactSpots(event),target=targetOf(event,battle)??hurt[0]??actor;
  if(!actor)return cues;
  for(const [i,id] of (parts.self??[]).entries())cues.push(on(id,actor,{delay:i*120}));
  for(const [i,id] of (parts.target??[]).entries()){
    if(!target)break;
    cues.push(parts.dir?on(id,target,{from:actor,face:true,delay:i*120}):on(id,target,{delay:i*120}));
  }
  const aim=hurt.find(to=>distance(actor,to))??(distance(actor,target)?target:null);
  if(parts.cone&&aim)parts.cone.forEach((id,i)=>cues.push(toward(id,actor,aim,{delay:i*110,span:4,hit:i===0})));
  if(parts.beam&&aim)cues.push({id:parts.beam,kind:'beam',anchor:'body',from:actor,at:aim});
  for(const [i,id] of (parts.area??[]).entries())for(const to of (hurt.length?hurt:[actor]).slice(0,6))cues.push(on(id,to,{delay:180+i*120}));
  return cues;
}

export function hazardCues(name,cells){
  const ids=first(M.HAZARDS,fxKey(name))??M.HAZARD_DEFAULT,cues=[];
  for(const cell of cells.slice(0,8))ids.forEach((id,i)=>cues.push(on(id,cell,{delay:i*160,hit:i===ids.length-1})));
  return cues;
}

export function actionCues(event,battle){
  const actor=finite(event)?spot(event):null;
  if(!actor)return [];
  if(event.kind==='hazard')return hazardCues(event.action,impactSpots(event).length?impactSpots(event):[actor]);
  const name=fxKey(event.action),cues=[],outcome=String(event.outcome??'').toLowerCase();
  const monster=event.side==='hostile'&&event.kind!=='check'&&first(M.MONSTER_ACTIONS,name);
  const parts=monster||first(M.ACTIONS,name)||(event.kind==='ability'||event.kind==='recharge'?first(M.MONSTER_ACTIONS,name):null);
  if(parts)cues.push(...placed(parts,event,battle));
  const after=first(M.OUTCOMES,outcome);
  if(after)after.forEach((id,i)=>cues.push(on(id,actor,{delay:200+i*120})));
  if(event.kind==='save'&&!after&&outcome)cues.push(on(M.HIT.stagger,actor));
  if(event.kind==='rest')cues.push(on(M.UI.rest,actor,{delay:200,key:'rest'}));
  if(event.kind==='heal'&&!parts)cues.push(on(M.UI.heal,targetOf(event,battle)??actor));
  if(event.kind==='door')cues.push(on('smoke/dust-puff',targetOf(event,battle)??actor,{delay:150}));
  if(event.kind==='lockpick')cues.push(on(M.UI.unlock,actor));
  if(event.kind==='dominate')cues.push(on('emotes/heart-pop',actor));
  if(event.kind==='chat-roll'){
    const d20=event.rolls?.flatMap(roll=>roll.dice??[]).find(die=>die.faces===20);
    if(d20?.value===20)cues.push(on(M.UI.fireworks,actor,{anchor:'head'}));
    if(d20?.value===1)cues.push(on('emotes/sweat-drop',actor,{anchor:'head'}));
  }
  return cues;
}

// ---------- B. blows landing ----------
/** What shows as an event's numbers appear: each blow, and each creature it felled, floored or healed. */
export function hitCues(event,impacts,battle){
  const cues=[],types=new Map();
  for(const impact of impacts){
    if(!finite(impact))continue;
    const at=spot(impact),actor=actorOf(battle,impact.actor),who=impact.actor??impact.x+':'+impact.y;
    if(impact.healing){
      if(impact.amount>0){
        cues.push(on(M.UI.heal,at));
        if(actor&&impact.amount>=actor.maxHp/2)cues.push(on(M.UI.hpFull,at,{delay:180}));
      }
      continue;
    }
    if(!(impact.amount>0)&&!impact.absorbed)continue;
    const type=Object.hasOwn(M.DAMAGE,impact.type)?impact.type:'bludgeoning';
    const seen=types.get(who)??new Set();
    if(seen.has(type)||seen.size>=3)continue;
    const delay=seen.size*130;
    seen.add(type);types.set(who,seen);
    const entry=M.DAMAGE[type],heavy=impact.critical||impact.amount>=M.BIG_HIT;
    if(impact.amount>0)cues.push(on(heavy?entry.big:entry.hit,at,{delay,scale:big(at)}));
    if(impact.critical)M.HIT.crit.forEach((id,i)=>cues.push(on(id,at,{delay:delay+i*110,anchor:i?'head':'body'})));
    if(entry.after&&heavy)cues.push(on(entry.after,at,{delay:delay+260}));
    if(type==='fire'&&actor?.conditions?.some(c=>/wet|soaked/i.test(c.name)))cues.push(on('smoke/steam-burst',at,{delay:delay+120}));
    if([actor?.resist,actor?.immune].some(list=>list&&JSON.stringify(list).toLowerCase().includes('"'+type+'"')))
      cues.push(on(M.HIT.resisted,at,{delay:delay+100}));
    // A heavy blow through someone's guard.
    if(actor?.dodging&&heavy&&impact.amount>0)cues.push(on(M.HIT.guardBroken,at,{delay:delay+90}));
    if(impact.absorbed){
      cues.push(on(M.HIT.absorbed,at,{delay}));
      if(actor&&!actor.tempHp)cues.push(on(M.HIT.wardBroken,at,{delay:delay+200}),on(M.UI.shieldGone,at,{delay:delay+320}));
    }
    if(actor&&impact.amount>=Math.max(8,actor.maxHp/2)&&actor.hp>0&&!impact.critical)cues.push(on(M.HIT.stagger,at,{delay:delay+160}));
  }
  for(const change of event.healthChanges??[]){
    const {before,after}=change;
    if(!finite(change))continue;
    const at=spot(change),actor=actorOf(battle,change.actor);
    if(!before.dead&&after.dead){
      if(change.side==='party')M.HERO_FALLS.forEach((id,i)=>cues.push(on(id,at,{delay:220+i*180})));
      else{
        const words=fxKey([actor?.statName,change.name,actor?.creatureType].filter(Boolean).join(' '));
        const found=M.DEATHS.find(([pattern])=>pattern.test(words));
        const ids=found?found.slice(1):[M.DEATH_DEFAULT];
        ids.forEach((id,i)=>cues.push(on(id,at,{delay:260+i*200,scale:big(at)})));
      }
    }else if(before.hp>0&&after.hp===0&&!after.dead){
      cues.push(on(M.HIT.knockout,at,{delay:200}));
    }else if(before.dead&&!after.dead){
      cues.push(on(M.UI.revive,at,{delay:200}),on(M.UI.respawn,at,{delay:420}));
    }else if(!before.prone&&after.prone){
      cues.push(on(M.HIT.prone,at,{delay:220}));
    }
    if(after.successes>before.successes)cues.push(on(M.UI.heart,at,{delay:200,anchor:'head'}));
    if(after.failures>before.failures&&!after.dead)cues.push(on(M.UI.debuff,at,{delay:200,anchor:'head'}));
  }
  return cues;
}

// ---------- K. movement ----------
// `arrive` is how long until the token gets there: what it kicks up at the far end waits for it.
export function moveCues(event,battle,{isWater=()=>false,arrive=0}={}){
  const path=event.path??[],end=finite(event.pushTo)?spot({creatureSize:event.creatureSize,...event.pushTo}):
    finite(path.at(-1))?spot({creatureSize:event.creatureSize,...path.at(-1)}):finite(event)?spot(event):null;
  const from=finite(event.from)?spot({creatureSize:event.creatureSize,...event.from}):finite(event)?spot(event):null;
  if(!end||!from)return [];
  const cues=[],action=String(event.action??''),actor=actorOf(battle,event.actor);
  const names=(actor?.conditions??[]).map(condition=>condition.name.toLowerCase()).join(' ');
  const wet=isWater(end.x,end.y,actor);
  if(event.kind==='jump'||/^(jumped|leaped)/i.test(action)){
    const far=distance(from,end)>=4;
    const touch=arrive||320;
    cues.push(on(far?M.MOVES.launch:M.MOVES.hop,from,{anchor:'ground'}),on(M.MOVES.land,end,{delay:touch}));
    if(actor?.speciesTraits?.length||far)cues.push(on(M.MOVES.ledge,end,{delay:Math.max(0,touch-60)}));
    if(wet)cues.push(on(M.MOVES.dive,end,{delay:Math.max(0,touch-20)}),on(M.MOVES.ripple,end,{delay:touch+130,hold:1200}));
  }else if(event.kind==='forced-move'){
    const slide={from,at:end,kind:'flight',id:M.MOVES.knock};
    if(distance(from,end))cues.push(slide,on(M.MOVES.skid,end,{delay:220,from,face:true,hold:600}));
    if(/edge|ledge/i.test(action))cues.push(on(M.MOVES.scrape,end,{hold:700}),on(M.MOVES.fall,end,{delay:420}));
    else if(actor?.prone)cues.push(on(M.MOVES.slide,end,{delay:200,from,face:true,hold:700}));
    if(event.blockedByWall)cues.push(on(M.HIT.wall,end,{delay:200,from,face:true}));
    else cues.push(on(M.HIT.launched,from,{anchor:'ground'}));
    if(wet)cues.push(on(M.MOVES.dive,end,{delay:300}));
  }else if(event.kind==='fall'||/^fall/i.test(action)){
    const height=Number(action.match(/(\d+)\s*ft/)?.[1])||10;
    cues.push(on(M.MOVES.fall,end),on(M.MOVES.land,end,{delay:80}));
    if(height>=20)cues.push(on(M.MOVES.crater,end,{delay:120}));
    if(wet)cues.push(on(M.MOVES.dive,end));
  }else if(/altitude/i.test(action)){
    cues.push(on('wind/updraft',end,{hold:700}));
  }else if(/^moved/i.test(action)){
    const feet=event.distance??distance(from,end)*5;
    if(wet)cues.push(on(M.MOVES.swim,end,{delay:Math.max(200,arrive-100)}),on(M.MOVES.drip,from),on(M.MOVES.ripple,end,{delay:Math.max(300,arrive),hold:1200}));
    else if(feet>=15){
      cues.push(on(M.MOVES.step,from,{anchor:'ground',from:end,face:true}));
      if(feet>actor?.speed||feet>=35)cues.push(on(M.MOVES.run,from,{delay:90,from:end,face:true}));
    }
    if(/haste|longstrider|dash/.test(names)&&feet>=10)cues.push(on(M.MOVES.speed,end,{delay:Math.max(120,arrive-150),hold:600,from,face:true}));
    if(/burn|fire/.test(names))cues.push({id:M.MOVES.fireDash,kind:'aim',anchor:'body',from,at:end});
    if(/storm|overcharg/.test(names))cues.push({id:M.MOVES.stormDash,kind:'flight',from,at:end});
    if(event.interrupted)cues.push(on(M.MOVES.skid,end,{delay:Math.max(250,arrive-80),hold:500}));
  }
  return cues;
}

// ---------- when the video clip plays instead ----------
/** What a player chose in the editor for this spell or weapon: 'clip' for a clip of their own, 'none', or nothing. */
export function chosenVisual(event,battle){
  if(event.kind==='attack'){
    const name=String(event.action??'').replace(/ \(thrown\)$/i,'');
    const chosen=actorOf(battle,event.actor)?.attacks?.find(weapon=>weapon.name===name)?.animation;
    return chosen?(chosen==='none'?'none':'clip'):null;
  }
  if(event.kind!=='spell')return null;
  const key=spellKey(event.action);
  // Only a player's own rules are kept with the battle, so a picture in one of them was picked on purpose.
  const visual=Object.values(battle?.spellRules??{}).find(rule=>rule.enabled&&fxKey(rule.name)===key)?.visual;
  return visual?(visual.url||visual.builtin?'clip':'none'):null;
}
/** Whether this event keeps its clip on a pixel board: the pack has no close match, or a player picked the clip. */
export function keepsClip(event,battle){
  if(!event.visual)return false;
  const chosen=chosenVisual(event,battle),video=Boolean(event.visual.url);
  if(chosen==='clip')return video||Boolean(event.visual.builtin||event.attackProjectile);
  if(chosen||!video)return false;
  if(event.kind==='attack')return !first(isRanged(event)?M.RANGED:M.MELEE,fxKey(event.action));
  if(event.kind!=='spell')return false;
  // A sphere or whirlwind sent across the floor shows itself travelling.
  if(/ · (move|ram)$/i.test(event.action))return true;
  if(/ · (beam|movement)$/i.test(event.action)||/sustain|total control|command ancient/.test(fxKey(event.action)))return false;
  const key=spellKey(event.action);
  return M.KEEP_CLIP.has(key)||!M.SPELLS[key];
}

// ---------- everything an event shows before its numbers ----------
export function isAttackEvent(event){return event.kind==='attack';}
export function isSpellEvent(event){return event.kind==='spell';}

/**
 * The lead-in to one event. `replace` is true when pixel effects stand in for the video clips; when it
 * is false the clips play and only the additions they never had are returned.
 */
export function eventCues(event,battle,{replace=true,previous}={}){
  if(event.visible===false)return [];
  if(isAttackEvent(event))return [...(replace?attackCues(event,battle,{previous}):[]),...attackNotes(event,battle),...structureCues(event,battle)];
  if(isSpellEvent(event)){
    const named=fxKey(event.action);
    // A zone's later turns ("Moonbeam · Beam") and saves repeated against a spell are not a fresh casting.
    // The ring stands in for a travelling clip, so it stays away when the clip plays.
    if(/ · (move|ram)$/i.test(event.action))return replace?actionCues(event,battle):[];
    if(/ · (beam|movement)$/i.test(event.action)||/sustain|total control|command /.test(named))return actionCues(event,battle);
    return [...(replace?spellCues(event,battle):[]),...structureCues(event,battle)];
  }
  return actionCues(event,battle);
}
