// What gets thrown, what it leaves on the floor, and what sets what off: oil and grease catch, water carries
// lightning and freezes, a soaked creature takes the cold harder. Everything is in `battle.surfaces`, so the
// whole table sees the same floor. Friend and foe are caught alike.
import {actorIsUp,addCondition,condition,distanceFt,endConcentration,incapacitated,keyAt,lineClear,log,occupies,recordDamage,
  removeCondition,rollDice,savingThrow,spendObjectAction} from './combat.mjs';
import {actorCells} from './actor-space.mjs';
import {captureImpact,withActionEvent} from './action-events.mjs';
import {modsOf} from './conditions.mjs';
import {mapFloor} from './map-walls.mjs';
import {syncRewardSheets} from './world-interactions.mjs';

export const THROW_RANGE=30;
/** Longest first where names overlap: "holy water" is not water. */
export const FLASKS={
  holy:{label:'Holy Water',match:/holy water/i,damage:'2d6',type:'radiant',only:['undead','fiend'],
    hint:'2d6 radiant to an undead or fiend (Dex save).'},
  fire:{label:'Alchemist’s Fire',match:/alchemist['’]?s fire/i,damage:'1d4',type:'fire',status:'Burning',
    hint:'1d4 fire and sets them alight (Dex save). Lights oil and grease.'},
  acid:{label:'Acid',match:/^(vial of acid|flask of acid|acid( \((vial|flask)\))?)$/i,damage:'2d6',type:'acid',status:'Corroded',
    hint:'2d6 acid and -2 AC for two rounds (Dex save).'},
  oil:{label:'Oil',match:/^(oil( \(flask\))?|flask of oil|lamp oil)$/i,patch:'oil',
    hint:'Soaks a 15 ft square. Any fire sets it off.'},
  water:{label:'Water',match:/^(water \(flask\)|flask of water|waterskin)$/i,patch:'water',
    hint:'Soaks a 15 ft square and puts out flames. Wet things take double lightning and cold.'},
  bearings:{label:'Ball Bearings',match:/^ball bearings/i,patch:'bearings',
    hint:'Covers a 15 ft square. Anyone walking in may fall (Dex DC 10).'},
};
const LASTS={oil:60,water:60,bearings:600,fire:12,ice:60};
const ON_FIRE={oil:{damage:'5',by:'The oil'},grease:{damage:'2d4',by:'The grease'},web:{damage:'2d4',by:'The web'}};

const kindOf=name=>Object.keys(FLASKS).find(kind=>FLASKS[kind].match.test(String(name??'').trim()));
/** What this creature carries that can be thrown, one entry per kind. */
export function flasksHeld(actor,battle){
  const held=new Map();
  // Before a hero's first action their pack is still only on the sheet.
  for(const item of actor?.items??battle?.sheets?.[actor?.id]?.items??[]){
    const kind=(item.quantity??1)>0&&kindOf(item.name);
    if(kind)held.set(kind,(held.get(kind)??0)+(item.quantity??1));
  }
  return Object.keys(FLASKS).filter(kind=>held.has(kind)).map(kind=>({kind,quantity:held.get(kind),...FLASKS[kind]}));
}

const here=(entry,sceneKey)=>entry.sceneKey==null||sceneKey==null||entry.sceneKey===sceneKey;
const live=(battle,sceneKey)=>(battle.surfaces??[]).filter(surface=>surface.expires>(battle.elapsed??0)&&surface.cells.length&&here(surface,sceneKey));
export const surfacesAt=live;
const cellsOf=actor=>actorCells(actor).map(({x,y})=>keyAt(x,y));
const standingIn=(battle,cells,sceneKey)=>{
  const set=new Set(cells);
  // The regulars at a tavern are left out of it.
  return battle.actors.filter(actor=>occupies(actor)&&actorIsUp(actor)&&!actor.hubId&&here({sceneKey:actor.sceneKey},sceneKey)&&
    cellsOf(actor).some(key=>set.has(key)));
};
const prune=battle=>{battle.surfaces=live(battle);};
function lay(battle,kind,cells,sceneKey,by){
  prune(battle);
  // New liquid replaces whatever lay on those squares.
  for(const other of battle.surfaces)if(here(other,sceneKey))other.cells=other.cells.filter(key=>!cells.includes(key));
  battle.surfaces=battle.surfaces.filter(other=>other.cells.length);
  const surface={id:crypto.randomUUID(),kind,cells,sceneKey,by,expires:(battle.elapsed??0)+LASTS[kind],triggered:{}};
  battle.surfaces.push(surface);
  return surface;
}

/** The squares a flask covers when aimed at `square`. Liquid does not soak through walls. */
export function flaskCells(battle,kind,square,map){
  if(!FLASKS[kind]?.patch)return [keyAt(square.x,square.y)];
  const cells=[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const cell={x:square.x+dx,y:square.y+dy};
    if(cell.x<0||cell.y<0||map&&!mapFloor(map,cell.x,cell.y,battle))continue;
    if((dx||dy)&&!lineClear(battle,square,cell,map))continue;
    cells.push(keyAt(cell.x,cell.y));
  }
  return cells;
}

function soak(battle,actor,name,seconds,message,properties={}){
  const old=condition(actor,name);
  if(old)removeCondition(actor,old);
  addCondition(battle,actor,name,seconds,properties,message);
}
const douse=(battle,actor)=>{const burning=condition(actor,'Burning');if(burning){removeCondition(actor,burning);log(battle,actor.name+'’s flames go out.');}};
function topple(battle,actor,dc,random,map,what){
  if(actor.prone||modsOf(actor).conditionImmune.includes('prone'))return;
  const save=savingThrow(actor,'dex',{battle,random,dc,map});
  log(battle,actor.name+' '+(save.saved?'keeps their footing on ':'slips on ')+what+' — Dex '+save.total+' vs DC '+dc+'.');
  if(!save.saved)actor.prone=true;
}
/** What a surface does to someone who is in it. */
function touch(battle,surface,actor,random,map){
  if(surface.kind==='oil'&&!condition(actor,'Oiled'))soak(battle,actor,'Oiled',60,actor.name+' is soaked in oil.');
  if(surface.kind==='water'){douse(battle,actor);if(!condition(actor,'Wet'))soak(battle,actor,'Wet',60,actor.name+' is soaked through.');}
  if(surface.kind==='bearings')topple(battle,actor,10,random,map,'the ball bearings');
  if(surface.kind==='ice')topple(battle,actor,10,random,map,'the ice');
  if(surface.kind==='fire')burn(battle,actor,'5','the flames',surface.by,random);
}
function burn(battle,actor,formula,what,by,random){
  const roll=rollDice(formula,{random});
  recordDamage(battle,actor,roll.total,'fire',(by?by+'’s ':'')+what,false,random,undefined,{magical:false});
}

/** A patch of something that burns goes up. It is taken off the floor first, so it only goes up once. */
function ignite(battle,fuel,cells,sceneKey,by,lighter,random){
  const {damage,by:name}=ON_FIRE[fuel];
  const fire=lay(battle,'fire',cells,sceneKey,by);
  const caught=standingIn(battle,cells,sceneKey);
  log(battle,name+' catches fire'+(by&&lighter&&by!==lighter?' — '+by+'’s '+fuel+', lit by '+lighter+'!':'!'));
  for(const actor of caught){
    const turn=stampOf(battle);
    fire.triggered[actor.id+':enter']=turn;
    captureImpact(battle,actor,{amount:0,type:'fire'});
    burn(battle,actor,damage,fuel==='oil'?'burning oil':'burning '+fuel,by,random);
  }
  // Anything else flammable on those squares goes with it.
  touchElement(battle,cells,'fire',{sceneKey,by:lighter,random});
}

/**
 * Something of one element reaches these squares: a spell's area, a thrown flask, or a creature being hit.
 * Fire lights oil, grease and web. Lightning runs through water. Cold freezes it, and fire thaws ice.
 */
export function touchElement(battle,cells,type,{sceneKey,by,random=Math.random,except,map}={}){
  const hit=new Set(cells);
  if(!hit.size||!['fire','lightning','cold'].includes(type))return;
  const meets=surface=>surface.cells.some(key=>hit.has(key));
  if(type==='fire'){
    for(const surface of live(battle,sceneKey).filter(meets)){
      // A chain reaction may have taken it already.
      if(!battle.surfaces.includes(surface))continue;
      if(surface.kind==='oil'){battle.surfaces=battle.surfaces.filter(other=>other!==surface);ignite(battle,'oil',surface.cells,surface.sceneKey,surface.by,by,random);}
      else if(surface.kind==='ice'){surface.kind='water';surface.expires=(battle.elapsed??0)+LASTS.water;log(battle,'The ice melts.');}
    }
    for(const zone of [...battle.spellZones??[]]){
      const fuel=String(zone.rule?.name??zone.name??'').toLowerCase();
      if(!battle.spellZones.includes(zone)||!ON_FIRE[fuel]||!here(zone,sceneKey)||!zone.cells?.some(key=>hit.has(key)))continue;
      const caster=battle.actors.find(actor=>actor.id===zone.caster);
      battle.spellZones=battle.spellZones.filter(other=>other!==zone);
      if(caster&&caster.concentration?.name===zone.rule?.name)endConcentration(battle,caster);
      ignite(battle,fuel,zone.cells,zone.sceneKey,caster?.name,by,random);
    }
    return;
  }
  for(const surface of live(battle,sceneKey).filter(meets)){
    if(surface.kind!=='water')continue;
    if(type==='cold'){
      surface.kind='ice';surface.expires=(battle.elapsed??0)+LASTS.ice;surface.triggered={};
      log(battle,'The water freezes over!');
      for(const actor of standingIn(battle,surface.cells,surface.sceneKey))topple(battle,actor,10,random,map,'the sudden ice');
      continue;
    }
    // One jolt a turn, or each creature shocked would shock the puddle again.
    if(surface.shocked===stampOf(battle))continue;
    surface.shocked=stampOf(battle);
    const others=standingIn(battle,surface.cells,surface.sceneKey).filter(actor=>actor.id!==except);
    if(others.length)log(battle,'Lightning races through the water'+(surface.by&&by&&surface.by!==by?' — '+surface.by+'’s puddle, '+by+'’s spark':'')+'!');
    for(const actor of others){
      const roll=rollDice('1d8',{random});
      recordDamage(battle,actor,roll.total,'lightning','electrified water',false,random,undefined,{magical:false});
    }
  }
}
// A spell area or scattered coals that go on burning after the moment they arrive.
const lingers=(battle,zone)=>!(zone.expires<=(battle.elapsed??0))&&zone.rule?.effects?.some(effect=>
  (effect.trigger??'cast')!=='cast'&&effect.damage?.some(part=>part.type==='fire'));
/** Anything flammable lying against a fire goes up, whichever of the two got there second. */
export function catchAlight(battle,{random=Math.random,map}={}){
  const fires=[...live(battle).filter(surface=>surface.kind==='fire'),...(battle.spellZones??[]).filter(zone=>lingers(battle,zone))];
  for(const fire of fires)touchElement(battle,fire.cells,'fire',{sceneKey:fire.sceneKey??fire.environment?.sceneKey,
    by:fire.by??battle.actors.find(actor=>actor.id===fire.caster)?.name,random,map});
}
const stampOf=battle=>battle.round?(battle.combatId??'')+':'+battle.round+':'+battle.turn:'t'+Math.floor((battle.elapsed??0)/6);

/** Oil on the skin: the next fire does 5 more, once. Called before resistances. */
export function oilFlare(battle,actor,amounts){
  const oiled=condition(actor,'Oiled');
  if(!oiled||!(amounts.get('fire')>0))return;
  removeCondition(actor,oiled);
  amounts.set('fire',amounts.get('fire')+5);
  log(battle,'The oil on '+actor.name+' flares: 5 more fire damage.');
}

/** After a creature is struck: fire dries them off, and whatever they stand in answers the blow. */
export function surfaceStruck(battle,actor,types,{source,random=Math.random,map}={}){
  if(types.includes('fire')&&condition(actor,'Wet'))removeCondition(actor,condition(actor,'Wet'));
  if(!battle.surfaces?.length&&!battle.spellZones?.length||!occupies(actor))return;
  for(const type of new Set(types))
    touchElement(battle,cellsOf(actor),type,{sceneKey:actor.sceneKey??map?.key,by:source?.name,random,except:actor.id,map});
}

/** Walking, starting a turn and ending one. Run beside the spell zones' own triggers. */
export function surfaceTriggers(battle,actor,phase,from,random=Math.random,map){
  if(!actor||actor.hubId||!occupies(actor)||!actorIsUp(actor))return;
  if(phase==='start'&&condition(actor,'Burning')){
    const roll=rollDice('1d4',{random});
    recordDamage(battle,actor,roll.total,'fire','still burning',false,random,undefined,{magical:false});
  }
  if(!battle.surfaces?.length)return;
  const cells=cellsOf(actor),before=from?cellsOf({...actor,...from}):[];
  for(const surface of live(battle,actor.sceneKey??map?.key)){
    if(!surface.cells.some(key=>cells.includes(key)))continue;
    // Stepping from one square of a patch to the next is not walking into it again.
    if(phase==='enter'&&surface.cells.some(key=>before.includes(key)))continue;
    if(phase!=='enter'&&!(phase==='end'&&surface.kind==='fire'))continue;
    const stamp=actor.id+':'+phase,turn=stampOf(battle);
    if((surface.triggered??={})[stamp]===turn)continue;
    surface.triggered[stamp]=turn;
    touch(battle,surface,actor,random,map);
  }
}

/** Ice is slow going. */
export const slickAt=(battle,key,sceneKey)=>live(battle,sceneKey).some(surface=>surface.kind==='ice'&&surface.cells.includes(key));
/** Squares anyone with sense walks round. */
export const burningCells=(battle,sceneKey)=>new Set(live(battle,sceneKey).filter(surface=>surface.kind==='fire').flatMap(surface=>surface.cells));

const saveDC=actor=>8+2+Math.floor(((actor.level??1)-1)/4)+(actor.ability?.dex??0);

/** Why this square can't be thrown at, or '' when it can. */
export function throwReason(battle,actor,square,map){
  if(!actorIsUp(actor)||incapacitated(actor))return 'Choose a conscious thrower.';
  if(actor.wildShape)return 'Your pack is merged into your Wild Shape.';
  if(actor.dragging||actor.carrying)return 'Your hands are full. Put the body down first.';
  if(distanceFt(actor,square)>THROW_RANGE||!lineClear(battle,actor,square,map))return 'Throw within '+THROW_RANGE+' feet, with a clear path.';
  return '';
}

export function throwFlask(battle,actor,kind,square,map,random=Math.random){
  const flask=FLASKS[kind],item=(actor.items??[]).find(entry=>(entry.quantity??1)>0&&kindOf(entry.name)===kind);
  if(!flask||!item)throw Error('You have none of those left.');
  const reason=throwReason(battle,actor,square,map);
  if(reason)throw Error(reason);
  const sceneKey=map?.key,cells=flaskCells(battle,kind,square,map);
  const target=flask.patch?null:standingIn(battle,cells,sceneKey)[0];
  return withActionEvent(battle,actor,{action:'Throw '+flask.label,kind:'check',...(target&&{target:target.name,targetActor:target.id})},()=>{
    spendObjectAction(battle,actor,'throw-flask');
    item.quantity=(item.quantity??1)-1;
    log(battle,actor.name+' throws '+flask.label+(target?' at '+target.name:'')+'.');
    if(flask.patch){
      // Water on a fire puts it out before the puddle settles; oil on a fire goes straight up.
      const alight=live(battle,sceneKey).some(surface=>surface.kind==='fire'&&surface.cells.some(key=>cells.includes(key)));
      const surface=lay(battle,flask.patch,cells,sceneKey,actor.name);
      for(const creature of standingIn(battle,cells,sceneKey)){
        surface.triggered[creature.id+':enter']=stampOf(battle);
        touch(battle,surface,creature,random,map);
      }
      if(alight&&kind==='oil')touchElement(battle,cells,'fire',{sceneKey,by:actor.name,random,map});
      if(alight&&kind==='water')log(battle,'The flames hiss out.');
      catchAlight(battle,{random,map});
    } else {
      const holy=flask.only;
      if(target&&(!holy||holy.includes(target.creatureType))){
        const dc=saveDC(actor),save=savingThrow(target,'dex',{battle,random,dc,map,damaging:true});
        log(battle,target.name+' Dex save '+save.total+' vs DC '+dc+(save.saved?' — dodges it.':' — hit.'));
        if(!save.saved){
          const roll=rollDice(flask.damage,{random});
          recordDamage(battle,target,roll.total,flask.type,roll.breakdown,false,random,actor,{magical:false});
          if(flask.status==='Burning'&&actorIsUp(target))
            soak(battle,target,'Burning',60,target.name+' is on fire!',{escape:{ability:'dex',save:true,dc:10}});
          if(flask.status==='Corroded'&&actorIsUp(target))soak(battle,target,'Corroded',12,'Acid eats into '+target.name+'’s armor.');
        }
      } else if(target)log(battle,'It runs off '+target.name+' and does nothing.');
      // The flask breaks on the floor either way.
      if(flask.type==='fire')touchElement(battle,cells,'fire',{sceneKey,by:actor.name,random,map});
    }
    syncRewardSheets(battle);
  });
}
