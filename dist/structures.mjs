// Doors, windows and walls are objects, and swinging at an object is an attack roll against its armor class.
// An object has hit points, is immune to poison and psychic damage, and may be weak to some blows and
// tough against others (wood burns; stone cracks under a hammer and shrugs off a blade).
// Thick masonry also has a damage threshold: a blow below it does nothing at all.
import {actorIsUp,addSpellRollModifiers,breakInvisibility,canTakeTurn,checkCast,d20,incapacitated,log,rollDice,spellCells,spellTargetCount,spendCast,
  supportedSpell,turnView,weaponTurnReason} from './combat.mjs';
import {customSpellCells,sizedRule,spellDamagePreview} from './custom-spells.mjs';
import {lifted,reachOf} from './area-height.mjs';
import {nativeSpellDefinitions} from './native-spell-definitions.mjs';
import {recordAction,withActionEvent} from './action-events.mjs';
import {rummage} from './sleepers.mjs';
import {spendStormAttack} from './thundersmith-play.mjs';
import {spendAmmo} from './survival.mjs';
import {pointToSegmentDistance,segKey} from './map-walls.mjs';
import {CLIMB_NAMES,climbBroken,climbLinks} from './climbing.mjs';
import {setAuthoredPropState} from './adventure-props.mjs';
import {unbarDoor} from './rest-manager.mjs';
import {formRule,resolveSpellAnimation,spellVisualEvent} from './spell-animation-library.mjs';
import {attackVisual} from './attack-visuals.mjs';
import {returningWildSurgeWeapon,surgingWeapon,wildSurgeWeapon} from './wild-magic-barbarian.mjs';

const fail=text=>{throw new Error(text);};
/** The Dungeon Master's Guide: every object is immune to poison and psychic damage. */
const OBJECT_IMMUNE=['poison','psychic'];
export const MATERIALS={
  wood:{name:'wooden',ac:15,vulnerable:['fire'],resist:['cold','piercing']},
  roots:{name:'root-woven',ac:11,vulnerable:['fire','slashing'],resist:['bludgeoning','piercing']},
  iron:{name:'iron',ac:19,vulnerable:['acid','thunder'],resist:['piercing','slashing','fire','cold','lightning']},
  stone:{name:'stone',ac:17,vulnerable:['bludgeoning','thunder'],resist:['piercing','slashing','fire','cold','lightning','acid']},
  glass:{name:'glass',ac:13,vulnerable:['bludgeoning','thunder'],resist:[]},
  rope:{name:'hempen',ac:11,vulnerable:['slashing','fire'],resist:['bludgeoning','piercing']},
};
/** Hit points by size (DMG: Medium 18, Large 27); a plain door is Medium, a barred or locked one Large. */
const DOOR_HP={door:18,heavy:27,roots:9,window:5};
const PARTITION={hp:60,threshold:10};

const midpoint=({x1,y1,x2,y2})=>({x:(x1+x2)/2,y:(y1+y2)/2});
const stored=(battle,id)=>battle.structures?.[id]?.hp;

/** The cells on either side of a wall or door, along its length. */
export function sideCells({x1,y1,x2,y2}){
  const length=Math.hypot(x2-x1,y2-y1)||1,steps=Math.max(1,Math.round(length)),nx=-(y2-y1)/length,ny=(x2-x1)/length,cells=[];
  for(let i=0;i<steps;i++){
    const t=(i+.5)/steps,px=x1+(x2-x1)*t,py=y1+(y2-y1)*t;
    for(const sign of [-1,1])cells.push({x:Math.floor(px+nx*.5*sign),y:Math.floor(py+ny*.5*sign)});
  }
  return cells;
}
const rock=(map,x,y)=>{
  const grid=map?.pixel?.grid;
  if(x<0||y<0||x>=(map?.cols??Infinity)||y>=(map?.rows??Infinity))return true;
  return Boolean(grid)&&'#p'.includes(grid[y]?.[x]??'#');
};

function build(battle,id,kind,name,material,{max,threshold=0,solid=false,segment,door}){
  const rule=MATERIALS[material],hp=solid?Infinity:Math.min(max,stored(battle,id)??max);
  return {id,kind,name,material,ac:rule.ac,max:solid?Infinity:max,hp,threshold,solid,
    vulnerable:[...rule.vulnerable],resist:[...rule.resist],immune:[...OBJECT_IMMUNE],at:midpoint(segment),segment,door};
}

/** A door or window as a thing that can be struck. Open and broken ones are not. */
export function doorStructure(battle,map,door){
  // A warded gate is not a thing to be chopped down.
  if(!door||door.warded||door.broken||door.state==='open'||door.state==='secret')return null;
  const window=door.state==='window',underdark=map?.pixel?.theme==='underdark';
  const material=window?'glass':MATERIALS[door.material]?door.material:underdark?'roots':'wood';
  const heavy=Boolean(door.bar)||door.state==='locked';
  const max=window?DOOR_HP.window:underdark&&!heavy?DOOR_HP.roots:heavy?DOOR_HP.heavy:DOOR_HP.door;
  const name=door.label||(window?'Window':'Door');
  return build(battle,door.id,window?'window':'door',name,material,{max,segment:door,door});
}

/** One 5-ft stretch of wall. Rock behind it makes it solid: a fortress wall does not come down to a sword. */
export function wallStructure(battle,map,wall){
  if(!wall||wall.kind==='drop'||wall.blocksMovement===false)return null;
  const id='wall:'+segKey(wall),solid=sideCells(wall).some(cell=>rock(map,cell.x,cell.y));
  return build(battle,id,'wall',solid?'Stone wall':'Partition wall','stone',{max:PARTITION.hp,threshold:solid?Infinity:PARTITION.threshold,solid,segment:wall});
}

/** A ladder or rope as a thing that can be burned or cut down. It hangs on the face between its two squares. */
export function climbStructure(battle,link){
  if(!link||link.kind==='rock'||link.kind==='lift'||climbBroken(battle,link))return null;
  const x=Math.max(link.x,link.tx),y=Math.max(link.y,link.ty);
  const segment=link.x===link.tx?{x1:link.x,y1:y,x2:link.x+1,y2:y}:{x1:x,y1:link.y,x2:x,y2:link.y+1};
  return build(battle,'climb:'+link.id,link.kind,CLIMB_NAMES[link.kind],link.kind==='rope'?'rope':'wood',{max:link.kind==='rope'?5:12,segment});
}

/** What is struck by a click on a board point: a door or window first, then a ladder, then the wall under it. */
export function structureAt(battle,map,wallData,gx,gy,{radius=.3,visible=()=>true}={}){
  let best=null,gap=radius;
  for(const door of wallData?.doors??[]){
    const found=doorStructure(battle,map,door);
    if(!found||!visible(door))continue;
    const distance=pointToSegmentDistance(gx,gy,door.x1,door.y1,door.x2,door.y2);
    if(distance<=gap){best=found;gap=distance;}
  }
  if(best)return best;
  for(const link of climbLinks(battle)){
    const found=climbStructure(battle,link);
    if(!found||!visible(found.segment))continue;
    const distance=Math.hypot(gx-found.at.x,gy-found.at.y);
    if(distance<=Math.max(radius,.35))return found;
  }
  gap=Math.min(radius,.22);
  for(const wall of wallData?.walls??[]){
    if(wall.kind==='drop'||wall.blocksMovement===false)continue;
    const distance=pointToSegmentDistance(gx,gy,wall.x1,wall.y1,wall.x2,wall.y2);
    if(distance<=gap&&visible(wall)){best=wall;gap=distance;}
  }
  return best?wallStructure(battle,map,best):null;
}

/** The same door, window or wall again by its id, if it is still standing. */
export function structureById(battle,map,wallData,id){
  const door=wallData?.doors?.find(entry=>entry.id===id);
  if(door)return doorStructure(battle,map,door);
  if(String(id).startsWith('climb:'))return climbStructure(battle,wallData?.climbs?.find(link=>'climb:'+link.id===id));
  return wallStructure(battle,map,wallData?.walls?.find(wall=>'wall:'+segKey(wall)===id));
}

const list=types=>types.join(' or ');
/** One line for a hover or a card: what it is, how hard to hit, how much it can take, and what hurts it. */
export function structureSummary(structure){
  const parts=['AC '+structure.ac,structure.solid?'solid':structure.hp+'/'+structure.max+' HP'];
  if(structure.threshold&&!structure.solid)parts.push('threshold '+structure.threshold);
  if(structure.vulnerable.length)parts.push('weak to '+list(structure.vulnerable));
  if(structure.resist.length)parts.push('resists '+list(structure.resist));
  return structure.name+' · '+parts.join(' · ');
}

/** Damage after the object's own defences, with a note saying why. */
export function structureDamage(structure,type,amount){
  if(!(amount>0))return {amount:0,note:''};
  if(type&&structure.immune.includes(type))return {amount:0,note:'objects are immune to '+type};
  let dealt=amount,note='';
  if(type&&structure.resist.includes(type)){dealt=Math.floor(dealt/2);note='the '+structure.name.toLowerCase()+' resists '+type;}
  if(type&&structure.vulnerable.includes(type)){dealt*=2;note=(note?note+', then ':'')+'weak to '+type+', doubled';}
  if(structure.threshold&&dealt<structure.threshold)return {amount:0,note:(note?note+'; ':'')+'under its damage threshold of '+(structure.solid?'solid stone':structure.threshold)};
  return {amount:dealt,note};
}

function ownWalls(battle,map){
  if(!battle.wallData)battle.wallData=structuredClone(map.wallData??{walls:[],doors:[]});
  return battle.wallData;
}

/** Take hit points off, and if that is all of them, bring it down. Returns true when it came down. */
function wear(battle,map,structure,amount,actor,random){
  if(structure.solid||!(amount>0))return false;
  const left=Math.max(0,structure.hp-amount);
  (battle.structures??={})[structure.id]={hp:left};
  structure.hp=left;
  if(left>0)return false;
  const wallData=ownWalls(battle,map);
  if(structure.kind==='ladder'||structure.kind==='rope'){
    log(battle,structure.kind==='rope'?'The rope parts and drops.':'The ladder splinters and comes down.');
  }else if(structure.kind==='wall'){
    wallData.walls=(wallData.walls??[]).filter(wall=>segKey(wall)!==segKey(structure.segment));
    log(battle,'The '+structure.name.toLowerCase()+' crumbles, and the way is open.');
  }else{
    const authored=String(structure.id).startsWith('adventure:');
    if(authored)setAuthoredPropState(battle,map,structure.id,'broken');
    else{
      const door=wallData.doors?.find(entry=>entry.id===structure.id);
      if(door){door.state='open';door.broken=true;delete door.bar;door.label=structure.kind==='window'?'Broken window':'Broken door';}
    }
    unbarDoor(battle,map,structure.id);
    log(battle,'The '+structure.name.toLowerCase()+(structure.kind==='window'?' shatters.':' is smashed in, and the way is open.'));
  }
  battle.wallRevision=(battle.wallRevision??0)+1;
  // A crash like that carries.
  if(actor)rummage(battle,actor,{id:'break:'+structure.id},random);
  return true;
}

/** Apply damage parts to the structure, say what happened, and report whether it fell. */
function inflict(battle,map,structure,parts,actor,random){
  let total=0;const notes=[];
  for(const part of parts){
    const {amount,note}=structureDamage(structure,part.type,part.amount);
    total+=amount;
    notes.push(part.amount+' '+part.type+(note?' ('+note+')':''));
  }
  const left=structure.solid?structure.hp:Math.max(0,structure.hp-total);
  const line=actor.name+' deals '+notes.join(' + ')+' to the '+structure.name.toLowerCase()+
    (structure.solid?': the stone does not so much as chip.':total?' → '+total+' damage, '+left+' HP left.':': no effect.');
  log(battle,line);
  const fell=wear(battle,map,structure,total,actor,random);
  return {total,fell,line};
}

const aimOf=structure=>({x:structure.at.x-.5,y:structure.at.y-.5,size:'M',name:structure.name,id:structure.id});
export const structureDistance=(actor,structure)=>pointToSegmentDistance(actor.x+.5,actor.y+.5,structure.segment.x1,structure.segment.y1,structure.segment.x2,structure.segment.y2)*5;

function hits(roll,ac){return roll.kept===20||roll.kept!==1&&roll.total>=ac;}

/**
 * Swing a weapon at a door, window or wall. In a fight this is one attack of the Attack action.
 * Returns {hit, critical, total, fell}.
 */
export function strikeStructure(battle,map,actor,structure,weapon,random=Math.random){
  if(!structure)fail('There is nothing there to strike.');
  if(!actorIsUp(actor)||incapacitated(actor)||actor.dragging)fail('Choose a conscious character with a free hand.');
  if(!Number.isFinite(weapon?.bonus)||!weapon.damage)fail('Choose a weapon with an attack bonus and a damage roll.');
  const ranged=Boolean(weapon.normalRange),reach=ranged?weapon.longRange??weapon.normalRange:weapon.reach??5,feet=structureDistance(actor,structure);
  if(feet>reach+1e-6)fail(ranged?'That is out of range.':'Move within reach of it first.');
  const turn=turnView(battle,actor);
  if(battle.round){
    if(!canTakeTurn(battle,actor)||battle.movement||battle.classReaction)fail('Wait for this character’s turn.');
    const blocked=weaponTurnReason(turn,actor,weapon);
    if(blocked)fail(blocked);
  }
  if(returningWildSurgeWeapon(actor,weapon))fail('The infused weapon returns to your hand at the end of the turn.');
  const surge=surgingWeapon(actor,weapon);
  weapon=wildSurgeWeapon(actor,weapon);
  const target=aimOf(structure),type=weapon.type||weapon.damageType||'bludgeoning';
  return withActionEvent(battle,actor,{action:weapon.name,kind:'attack',target:structure.name,melee:!ranged,
    visualFrom:{x:actor.x,y:actor.y},visualPoint:{x:target.x,y:target.y},...attackVisual(weapon,actor,target,feet)},()=>{
    spendStormAttack(actor,weapon);
    if(surge && / \(thrown\)$/i.test(weapon.name))actor.wildSurgeReturningWeapon=surge.weapon;
    if(ranged)spendAmmo(actor,weapon);
    if(battle.round){turn.action='attack';turn.attacksMade+=1;}
    breakInvisibility(battle,actor);
    const roll=addSpellRollModifiers(actor,d20(weapon.bonus,{random,disadvantage:Boolean(weapon.normalRange&&feet>weapon.normalRange),label:weapon.name,actor}),'attack',random);
    const hit=hits(roll,structure.ac),critical=roll.kept===20;
    log(battle,actor.name+' swings the '+weapon.name.toLowerCase()+' at the '+structure.name.toLowerCase()+' (AC '+structure.ac+'): '+roll.total+(hit?', a hit.':', a miss.'));
    let result={hit,critical,total:roll.total,fell:false};
    if(hit){
      const damage=rollDice(weapon.damage,{random,doubleDice:critical,label:'Damage'});
      result={...result,...inflict(battle,map,structure,[{type,amount:damage.total}],actor,random)};
    }
    recordAction(battle,actor,{outcome:result.fell?'Broken':hit?'Hit':'Miss',roll:roll.breakdown,total:roll.total});
    return result;
  });
}

// ---------- spells ----------
const tierOf=caster=>1+[5,11,17].filter(level=>(caster.level??1)>=level).length;

/** What a spell would do to an object: attack rolls, darts that cannot miss, or damage to everything in an area. */
function planOf(effect,caster,spell,rank,options={}){
  if(!effect)return null;
  if(effect.custom){
    const rule=effect.definition;
    if(!rule)return null;
    const sized=sizedRule(rule,rank),blocks=spellDamagePreview(sized,rank,caster,null),parts=blocks.flatMap(block=>block.parts);
    if(!parts.length)return null;
    // A blast breaks what it catches, whatever the creatures in it would have saved against.
    if(['circle','cube','cone','line','ring','sphere','wall'].includes(sized.shape))return {mode:'area',range:sized.range??0,parts,timing:sized.timing,rule:sized};
    // Aimed at one thing: roll to hit, or (darts, a beam that cannot miss) just land. A creature's saving throw has no meaning for an object.
    if(sized.shape!=='creature'||blocks.some(block=>block.save))return null;
    const count=spellTargetCount(effect,caster.level,rank);
    if(sized.attack)return {mode:'attack',range:sized.range??5,rolls:Array.from({length:count},()=>parts),timing:sized.timing};
    return {mode:'auto',range:sized.range??5,darts:count,shared:Boolean(sized.targets?.sharedRoll),parts,timing:sized.timing};
  }
  const native=effect.importedNative?nativeSpellDefinitions[effect.nativeKey]:effect;
  if(!native?.type&&!native?.missiles)return null;
  const level=native.level??0;
  if(native.missiles){
    const darts=spellTargetCount(native,caster.level,rank);
    return {mode:'auto',range:native.range,darts,shared:true,parts:[{type:native.type,formula:'1d4+1'}],timing:native.bonus?'bonus':'action'};
  }
  if(native.attack){
    const dice=native.bolt?rank:native.beams?1:tierOf(caster),beams=native.beams?spellTargetCount(native,caster.level,rank):1;
    return {mode:'attack',range:native.range,rolls:Array.from({length:beams},()=>[{type:native.type,formula:dice+'d'+native.faces}]),timing:native.bonus?'bonus':'action'};
  }
  if((native.area||native.cone)&&native.faces&&!native.sleep&&!native.zone){
    return {mode:'area',range:native.cone?0:native.range,native,parts:[{type:native.type,formula:((native.dice??8)+rank-level)+'d'+native.faces}],timing:'action'};
  }
  return null;
}

const effectOf=(battle,spell)=>supportedSpell(spell.reference||spell.key,battle.spellRules);
/** 'attack' or 'auto' when this spell can be loosed at one door or wall; 'area' when it sweeps over them; otherwise null. */
export function structureSpellMode(battle,caster,spell,rank=spell.level??0){
  try{return planOf(effectOf(battle,spell),caster,spell,rank)?.mode??null;}catch{return null;}
}

/** How far a spell loosed at one door or wall can reach, in feet. */
export function structureSpellReach(battle,caster,spell,rank=spell.level??0){
  try{return planOf(effectOf(battle,spell),caster,spell,rank)?.range||5;}catch{return 5;}
}

function spellBonus(caster,spell,usage){
  if(usage?.scroll)return usage.attack;
  const ability=caster.ability?.[spell.castingAbility];
  return Number.isFinite(ability)&&Number.isFinite(caster.proficiency)?caster.proficiency+ability:caster.spellAttack;
}

const formulas=(parts,random,critical)=>parts.map(part=>({type:part.type,amount:rollDice(part.formula,{random,doubleDice:critical,label:'Damage'}).total}));

/**
 * Cast a spell at one door, window or wall: a spell attack roll against its armor class, or darts that cannot miss.
 * Spells that make a creature save need a creature; objects do not save.
 */
export function castAtStructure(battle,map,caster,structure,spell,slotLevel,options={},random=Math.random){
  if(!structure)fail('There is nothing there to target.');
  const effect=effectOf(battle,spell);
  if(!effect||spell.customUse)fail('This spell needs manual adjudication.');
  const usage=spell.castUsage&&slotLevel===0?spell.castUsage:undefined,rank=usage?usage.rank??spell.level:slotLevel;
  const plan=planOf(effect,caster,spell,rank,options);
  if(!plan||plan.mode==='area')fail(plan?'Aim that spell at a square, not at the door.':'That spell needs a creature to target.');
  const feet=structureDistance(caster,structure);
  if(feet>(plan.range||5)+1e-6)fail('The '+structure.name.toLowerCase()+' is out of range.');
  checkCast(battle,caster,spell.level,rank,plan.timing??'action',usage,options.slotPool);
  const shaped=effect.custom?formRule(effect.definition,options.form):undefined;
  const visual=resolveSpellAnimation(spell.name,shaped,{distanceFt:feet}),target=aimOf(structure);
  return withActionEvent(battle,caster,{action:spell.name,kind:'spell',target:structure.name,spellLevel:usage?spell.level:slotLevel,
    spellReference:spell.reference||spell.key,school:spell.school,attackDistance:feet,...spellVisualEvent(visual,caster,target,{})},()=>{
    spendCast(battle,caster,spell.level,rank,plan.timing??'action',usage,options.slotPool);
    breakInvisibility(battle,caster);
    log(battle,caster.name+' casts '+spell.name+' at the '+structure.name.toLowerCase()+(usage?'.':spell.level?' with a level '+slotLevel+' slot.':'.'));
    const result={hit:false,fell:false,total:0};
    if(plan.mode==='auto'){
      // Darts always land: one roll shared by all of them, or one each.
      const once=plan.shared?formulas(plan.parts,random,false):null;
      const parts=once?once.map(part=>({type:part.type,amount:part.amount*plan.darts})):
        Array.from({length:plan.darts},()=>formulas(plan.parts,random,false)).flat();
      Object.assign(result,{hit:true},inflict(battle,map,structure,parts,caster,random));
    }else{
      const bonus=spellBonus(caster,spell,usage);
      if(!Number.isFinite(bonus))fail(caster.name+' has no spell attack bonus.');
      for(const parts of plan.rolls){
        if(structure.hp<=0&&!structure.solid)break;
        const roll=addSpellRollModifiers(caster,d20(bonus,{random,label:spell.name,actor:caster}),'attack',random);
        const hit=hits(roll,structure.ac),critical=roll.kept===20;
        log(battle,spell.name+' vs the '+structure.name.toLowerCase()+' (AC '+structure.ac+'): '+roll.total+(hit?', a hit.':', a miss.'));
        result.total=roll.total;
        if(!hit)continue;
        Object.assign(result,{hit:true,critical},inflict(battle,map,structure,formulas(parts,random,critical),caster,random));
        if(result.fell)break;
      }
    }
    recordAction(battle,caster,{outcome:result.fell?'Broken':result.hit?'Hit':'Miss',total:result.total});
    return result;
  });
}

/** The doors and windows an area of effect reaches: any with a side in the area. */
function reached(battle,map,cells,wallData){
  return (wallData?.doors??[]).map(door=>doorStructure(battle,map,door)).filter(found=>found&&sideCells(found.segment).some(cell=>cells.has(cell.x+':'+cell.y)&&(cells.reaches?.(cell)??true)));
}

/** A burst that is not a cast of its own: doors and windows standing in these squares take it. */
export function burstStructures(battle,map,caster,cells,parts,random=Math.random){
  const wallData=battle.wallData??map.wallData;
  if(!wallData?.doors?.length)return [];
  return reached(battle,map,cells,wallData).map(structure=>{
    inflict(battle,map,structure,formulas(parts,random,false),caster,random);
    return structure.id;
  });
}

/**
 * After an area spell has gone off, whatever doors and windows stood in it take the damage too.
 * They make no saves; this is not a cast of its own and spends nothing.
 */
export function splashStructures(battle,map,caster,spell,slotLevel,options={},random=Math.random){
  const effect=effectOf(battle,spell);
  const usage=spell.castUsage&&slotLevel===0?spell.castUsage:undefined,rank=usage?usage.rank??spell.level:slotLevel;
  const plan=planOf(effect,caster,spell,rank,options);
  if(plan?.mode!=='area'||!options.square)return [];
  const wallData=battle.wallData??map.wallData;
  if(!wallData?.doors?.length)return [];
  let cells;
  try{
    cells=plan.rule
      ?lifted(new Set(customSpellCells(plan.rule,caster,options.square,map,options)),reachOf(battle,map,plan.rule,caster,options.square,options))
      :spellCells(battle,caster,options.square,plan.native,map,rank);
  }catch{return [];}
  const struck=[];
  for(const structure of reached(battle,map,cells,wallData)){
    const parts=formulas(plan.parts,random,false);
    inflict(battle,map,structure,parts,caster,random);
    struck.push(structure.id);
  }
  return struck;
}
