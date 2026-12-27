// What the board's own state shows: statuses on tokens, things that changed since the last look (a chest
// opened, a condition gained), zones on the floor and warnings of what is about to land. Pure: it only reads.
import * as M from './pvfx-map.mjs';
import {hazardCues} from './pvfx-cues.mjs';
import {speechOf} from './monster-speech.mjs';
import {effectInfo} from './pvfx.mjs';

const {fxKey}=M;
const placed=thing=>Number.isFinite(thing?.x)&&Number.isFinite(thing?.y);
const spot=thing=>({x:thing.x,y:thing.y,...(thing.creatureSize??thing.size?{creatureSize:thing.creatureSize??thing.size}:{})});
const on=(id,at,extra={})=>({id,at,...extra});
const cellsOf=keys=>(keys??[]).map(key=>{const [x,y]=String(key).split(':').map(Number);return {x,y};}).filter(placed);
const centre=cells=>({x:cells.reduce((sum,cell)=>sum+cell.x,0)/cells.length,y:cells.reduce((sum,cell)=>sum+cell.y,0)/cells.length});

// ---------- E. statuses ----------
export function statusKey(name){
  const key=fxKey(name);
  if(M.STATUSES[key])return key;
  return M.STATUS_ALIASES.find(([pattern])=>pattern.test(key))?.[1]??null;
}
/** Every status a creature is under, strongest claim to a place first. */
export function statusesOf(actor,battle){
  const keys=new Set(),add=name=>{const key=statusKey(name);if(key)keys.add(key);};
  for(const condition of actor.conditions??[])add(condition.name);
  if(actor.concentration?.name&&fxKey(actor.concentration.name)==='spirit guardians')keys.add('spirit guardians');
  if(actor.hp<=0&&!actor.dead){if(actor.stable)keys.add('stable');else if(actor.side==='party')keys.add('dying');}
  if(actor.tempHp>0)keys.add('temporary hit points');
  if(actor.dodging)keys.add('dodging');
  if(actor.disengaged)keys.add('disengaged');
  if(actor.inspiration&&actor.side==='party')keys.add('inspiration');
  if(actor.bladesong)keys.add('bladesong');
  if(actor.mirrorImages>0)keys.add('mirror image');
  if(actor.hp>0&&actor.hp<actor.maxHp&&actor.traits?.some?.(trait=>/^regeneration$/i.test(trait.name)))keys.add('regenerating');
  if(battle?.round&&actor.side==='party'&&actor.classRules?.levels?.Paladin>=6&&actor.hp>0)keys.add('aura of protection');
  return [...keys].sort((a,b)=>M.STATUSES[a].rank-M.STATUSES[b].rank);
}

/** Which creatures a player may see: on the board, on this map, and not in the fog. */
export function visibleActors(battle,{sceneKey,shows=()=>true}={}){
  return (battle?.actors??[]).filter(actor=>placed(actor)&&!actor.escaped&&(actor.sceneKey??sceneKey)===sceneKey&&shows(actor));
}

/** The auras around tokens: two at most each, and never so many that the board is lost under them. */
export function auraCues(battle,options={}){
  const wanted=[];
  for(const actor of visibleActors(battle,options)){
    if(actor.dead)continue;
    let used=0;
    for(const key of statusesOf(actor,battle)){
      const {aura,rank}=M.STATUSES[key];
      const info=aura&&effectInfo(aura);
      if(!info)continue;
      // Art that hangs low in its own frame stands at the feet; small flat art floats over the head.
      const above=info.h<=info.w*.8&&info.py<=info.h*.6&&info.h<=48;
      // The art surrounds the creature; it never swallows it.
      const fit=1.25*({L:2,H:3,G:4}[actor.size]??1);
      wanted.push({rank:rank+used*40,cue:on(aura,spot(actor),{key:'aura:'+actor.id+':'+key,actor:actor.id,anchor:above?'head':undefined,fit,
        alpha:.85,phase:(used*370+actor.id.length*97)%1000,...(key==='aura of protection'&&{alpha:.55})})});
      if(++used===M.MAX_AURAS_PER_TOKEN)break;
    }
  }
  return wanted.sort((a,b)=>a.rank-b.rank).map(entry=>entry.cue);
}

// ---------- F. zones ----------
/** `seen(zone)` gives the squares of a zone the player can see, or nothing to fall back on `shows`. */
export function zoneCues(battle,{sceneKey,shows=()=>true,seen,eyes=false}={}){
  const cues=[];
  for(const zone of battle?.spellZones??[]){
    if(zone.sceneKey&&zone.sceneKey!==sceneKey)continue;
    const cells=cellsOf(zone.cells);
    if(!cells.length)continue;
    const listed=seen?.(zone),allowed=listed&&new Set(listed);
    const open=cell=>allowed?allowed.has(cell.x+':'+cell.y):shows(cell);
    if(allowed&&!allowed.size)continue;
    const find=list=>list.find(([pattern])=>pattern.test(fxKey(zone.name)));
    const standing=eyes?find(M.EYES_ZONES):undefined,look=standing?.[2];
    const ids=standing?.[1]??find(M.ZONES)?.[1]??(eyes?['arcane/magic-circle']:undefined);
    if(!ids)continue;
    // A cloud seen from inside the room has a body: not a few loops lying on the floor.
    if(eyes&&M.EYES_CLOUDS.test(fxKey(zone.name))){
      const held=cells.filter(open),stride=Math.max(1,Math.ceil(held.length/24));
      for(let i=0;i<held.length;i+=stride)cues.push(on(ids[0],held[i],{key:'zone:'+zone.id+':'+i,ground:true,
        anchor:'ground',span:2.2,lift:.3,phase:i*230%1400,...look}));
      continue;
    }
    if(M.ZONE_FILLED.test(fxKey(zone.name))){
      // Each square flickers on its own beat, so a line of them does not pulse as one.
      for(const cell of cells.filter(open))cues.push(on(ids[0],cell,{key:'zone:'+zone.id+':'+cell.x+':'+cell.y,ground:true,
        anchor:'ground',span:1.6,phase:Math.abs(cell.x*7+cell.y*13)%16*75}));
      continue;
    }
    // Spread the loops over the area: one for about every six squares, evenly picked.
    const count=Math.max(1,Math.min(7,Math.round(cells.length/6)));
    const sorted=cells.filter(open).sort((a,b)=>a.y-b.y||a.x-b.x);
    if(!sorted.length)continue;
    for(let i=0;i<count;i++){
      const cell=sorted[Math.floor((i+.5)*sorted.length/count)];
      if(!cell)continue;
      const id=ids[i%ids.length];
      cues.push(on(id,count===1?centre(sorted):cell,{key:'zone:'+zone.id+':'+i,ground:true,anchor:'ground',phase:i*230,...look}));
    }
    // The rim of an area that stays. It is drawn flat on the floor, so through a character's eyes, where art
    // stands upright, it would be an arch across the room: the washed squares show the area there.
    if(!eyes&&cells.length>=12){
      const middle=centre(cells),info=effectInfo(M.ZONE_EDGE);
      const wide=Math.max(...cells.map(cell=>cell.x))-Math.min(...cells.map(cell=>cell.x))+1;
      if(info&&open({x:Math.round(middle.x),y:Math.round(middle.y)}))
        cues.push(on(M.ZONE_EDGE,middle,{key:'edge:'+zone.id,ground:true,span:Math.min(10,wide),anchor:'ground'}));
    }
  }
  return cues;
}

// ---------- H. warnings ----------
export function shapeOfCells(cells){
  const xs=cells.map(cell=>cell.x),ys=cells.map(cell=>cell.y);
  const wide=Math.max(...xs)-Math.min(...xs)+1,deep=Math.max(...ys)-Math.min(...ys)+1,fill=cells.length/(wide*deep);
  if(Math.min(wide,deep)<=1.5&&Math.max(wide,deep)>=3)return 'line';
  if(fill>=.7)return 'circle';
  const middle=centre(cells),key=new Set(cells.map(cell=>cell.x+':'+cell.y));
  if(Math.abs(wide-deep)<=1&&!key.has(Math.round(middle.x)+':'+Math.round(middle.y)))return 'ring';
  if(cells.filter(cell=>Math.abs(cell.x-middle.x)<1||Math.abs(cell.y-middle.y)<1).length>cells.length*.75)return 'cross';
  return 'patch';
}
const telegraphsOf=(battle,sceneKey)=>(battle?.hazardTelegraphs??[]).filter(entry=>!entry.sceneKey||entry.sceneKey===sceneKey);
// Warning pictures that read the same from any side. Line and cone art points one way on screen, which says
// nothing about the squares, so every other area only gets cracks.
const SHAPED=new Set(['circle','ring','cross']);
export function warningCues(battle,{sceneKey,eyes=false}={}){
  const cues=[];
  for(const entry of telegraphsOf(battle,sceneKey)){
    const cells=cellsOf(entry.cells);
    if(!cells.length)continue;
    // A restless floor takes a ragged third of a room, already lit square by square: no one shape covers it.
    const shape=String(entry.id).startsWith('surge:')?'patch':shapeOfCells(cells),tint=M.WARN_TINT[entry.type];
    // (Not through a character's eyes, for the same reason as an area's rim above.)
    if(SHAPED.has(shape)&&!eyes){
      const id=M.WARN[shape]+(tint&&shape==='circle'?'@'+tint:'');
      const span=Math.max(1.5,Math.min(8,Math.sqrt(cells.length)*1.2));
      cues.push(on(id,centre(cells),{key:'warn:'+entry.id,ground:true,span,every:1500,anchor:'ground'}));
    }
    // A few of the threatened squares crack, out of step with each other.
    const marks=Math.min(3,cells.length);
    for(let i=0;i<marks;i++)
      cues.push(on(M.WARN.patch,cells[Math.floor((i+.5)*cells.length/marks)],{key:'crack:'+entry.id+':'+i,ground:true,every:2100,phase:i*700,anchor:'ground'}));
  }
  return cues;
}

// ---------- what changed ----------
const coinsOf=source=>Object.values(source??{}).reduce((sum,value)=>sum+(Number(value)||0),0);
const slotsOf=actor=>Object.values(actor.resources??{}).reduce((sum,pool)=>sum+(Number(pool?.current)||0),0);
const itemNames=marker=>(marker.items??marker.loot??[]).map(item=>String(item.name??'')).join(' ').toLowerCase();

/** A small record of what the next look is compared against. */
export function snapshot(battle,{sceneKey}={}){
  if(!battle)return null;
  return {
    sceneKey,combatId:battle.combatId,round:battle.round??0,
    actors:new Map((battle.actors??[]).map(actor=>[actor.id,{
      x:actor.x,y:actor.y,creatureSize:actor.size,side:actor.side,hp:actor.hp,tempHp:actor.tempHp??0,dead:Boolean(actor.dead),
      statuses:statusesOf(actor,battle),xp:(Number(actor.xp)||0)+(Number(actor.delvePurse?.xp)||0),level:actor.level,slots:slotsOf(actor),
      surrendered:Boolean(actor.surrendered),fleeing:Boolean(actor.fleeing),talkRefused:Boolean(actor.talkRefused),
      escaped:Boolean(actor.escaped),rallied:Boolean(actor.rallied),offGuard:Boolean(actor.offGuard),
    }])),
    markers:new Map((battle.markers??[]).map(marker=>[marker.id,{looted:Boolean(marker.looted),state:marker.state,sealed:Boolean(marker.sealed)}])),
    broken:new Set(Object.keys(battle.broken??{})),
    doors:new Map((battle.wallData?.doors??[]).map(door=>[door.id??[door.x1,door.y1,door.x2,door.y2].join(),
      {state:door.state,broken:Boolean(door.broken)}])),
    fixtures:new Map(Object.entries(battle.delveFixtures??{}).map(([id,state])=>[id,JSON.stringify(state)])),
    telegraphs:new Map(telegraphsOf(battle,sceneKey).map(entry=>[entry.id,{cells:cellsOf(entry.cells),type:entry.type,name:entry.name}])),
  };
}

const LIFTED=new Set(['paralyzed','stunned','poisoned','frightened','restrained','cursed','blinded','charmed','petrified','confused','burning','slowed']);
const SPEECH={common:M.MOOD.plead,tongue:M.MOOD.gibber,beast:M.MOOD.screech};

/**
 * Effects for everything that changed between two looks at one board.
 * `floor` is the map's generated plan (for what broke), `won` whether its lord is down.
 */
export function changeCues(before,battle,{sceneKey,floor,shows=()=>true}={}){
  if(!before||!battle||before.sceneKey!==sceneKey)return [];
  const after=snapshot(battle,{sceneKey}),cues=[];
  const seen=thing=>placed(thing)&&shows(thing);
  const here=visibleActors(battle,{sceneKey,shows});
  const newFight=after.round&&!before.round;
  for(const actor of here){
    const was=before.actors.get(actor.id),now=after.actors.get(actor.id),at=spot(actor);
    if(!was){
      // Something that was not there at all: called up, raised, or come running.
      if(!before.actors.size)continue;
      const undead=/undead/i.test(actor.creatureType??'')||/skeleton|zombie|ghoul/i.test(actor.name??'');
      if(actor.summoner||actor.homunculusOwner){
        cues.push(on(undead?M.MOOD.undeadRise:actor.side==='party'?M.MOOD.summon:M.MOOD.arrive,at,{anchor:'ground'}));
        if(/spirit|ghost|echo/i.test(actor.name??''))cues.push(on(M.MOOD.spiritArrive,at,{delay:300,hold:1400}));
      }else if(actor.side==='hostile'&&after.round)cues.push(on(M.MOOD.notice,at,{anchor:'head'}));
      continue;
    }
    if(actor.dead)continue;
    let gains=0;
    for(const key of now.statuses){
      if(was.statuses.includes(key))continue;
      const {gain}=M.STATUSES[key];
      if(gain&&gains<2){cues.push(on(gain,at,{delay:250+gains*200}));gains++;}
    }
    if(was.statuses.some(key=>LIFTED.has(key)&&!now.statuses.includes(key)))cues.push(on(M.UI.cleanse,at,{delay:200}));
    if(was.statuses.includes('hidden')&&!now.statuses.includes('hidden'))cues.push(on('smoke/dust-puff',at));
    if(now.tempHp>was.tempHp)cues.push(on(M.UI.shield,at,{delay:150}));
    if(now.xp>was.xp&&actor.side==='party')cues.push(on(M.UI.xp,at,{delay:700}));
    if(was.level&&now.level>was.level)cues.push(on(M.UI.levelUp,at,{delay:200}),on(M.UI.fireworks,at,{delay:700,anchor:'head'}));
    if(now.slots>was.slots&&actor.side==='party')cues.push(on(M.UI.mana,at,{delay:300}));
    const voice=()=>SPEECH[speechOf(actor).kind];
    if(now.surrendered&&!was.surrendered)M.MOOD.plead.forEach((id,i)=>cues.push(on(id,at,{delay:300+i*600,anchor:'head'})));
    else if(now.fleeing&&!was.fleeing)voice().forEach((id,i)=>cues.push(on(id,at,{delay:300+i*600,anchor:'head',hold:1200})));
    if(now.talkRefused&&!was.talkRefused)cues.push(on(M.MOOD.talkLost,at,{anchor:'head',hold:1200}));
    if(now.rallied&&!was.rallied)M.MOOD.alarm.forEach((id,i)=>cues.push(on(id,at,{delay:i*200,anchor:'head',hold:1600})));
    if(newFight&&actor.side==='hostile'&&was.offGuard!==true&&cues.length<12)cues.push(on(M.MOOD.notice,at,{delay:150,anchor:'head'}));
  }
  // Gone from the board without dying: fled.
  for(const [id,was] of before.actors){
    const now=after.actors.get(id);
    if(now?.escaped&&!was.escaped&&seen(was))cues.push(on('smoke/dust-puff',spot(was)),on(M.MOOD.screech[0],spot(was),{anchor:'head'}));
  }

  for(const marker of battle.markers??[]){
    if(!seen(marker))continue;
    const was=before.markers.get(marker.id),now=after.markers.get(marker.id),at=spot(marker);
    if(marker.type==='treasure'){
      if(!was){if(marker.drop&&before.actors.size)cues.push(on(M.UI.drop,at,{delay:300}));continue;}
      if(now.looted&&!was.looted){
        const names=itemNames(marker);
        if(!marker.drop){
          cues.push(on(M.UI.chestOpen,at,{anchor:'ground'}));
          const rarity=marker.sealed||marker.boss?'legendary':marker.rarity;
          cues.push(on(M.UI.beam+(M.RARITY[rarity]??M.RARITY.common),at,{delay:350,hold:1800,anchor:'ground'}));
        }
        if(coinsOf(marker.lootCurrency)||marker.gp||!names)cues.push(on(M.UI.coin,at,{delay:250,anchor:'head'}));
        if(/\b(gem|jewel|ruby|diamond|pearl|garnet|sapphire|emerald|agate|quartz|opal)/.test(names))cues.push(on(M.UI.gem,at,{delay:450,anchor:'head'}));
        if(/\bkey\b/.test(names))cues.push(on(M.UI.key,at,{delay:600,anchor:'head'}));
        if(/potion/.test(names))cues.push(on(M.UI.item,at,{delay:500}));
        if(marker.drop&&names&&!/gem|key|potion/.test(names))cues.push(on(M.UI.item,at,{delay:200}));
      }
    }else if((marker.kind??marker.type)==='trap'&&was&&now.state!==was.state){
      if(now.state==='triggered')cues.push(...hazardCues(marker.name,[at]));
      else if(now.state==='revealed')cues.push(on(M.MOOD.alarm[1],at,{anchor:'head'}));
      else if(now.state==='disarmed')cues.push(on(M.UI.unlock,at));
    }
  }

  for(const key of after.broken){
    if(before.broken.has(key))continue;
    const [at]=cellsOf([key]);
    if(!at||!seen(at))continue;
    const prop=floor?.props?.find(prop=>prop.x===at.x&&prop.z===at.y);
    const ids=M.PROP_FX.find(([pattern])=>pattern.test(prop?.kind??''))?.[1]??M.PROP_DEFAULT;
    ids.forEach((id,i)=>cues.push(on(id,at,{delay:i*140})));
    const fall=battle.broken[key]?.fall;
    if(fall)M.TOPPLE.forEach((id,i)=>cues.push(on(id,at,{delay:350+i*150,hold:600})));
  }

  for(const door of battle.wallData?.doors??[]){
    const id=door.id??[door.x1,door.y1,door.x2,door.y2].join(),was=before.doors.get(id),now=after.doors.get(id);
    if(!was||![door.x1,door.y1,door.x2,door.y2].every(Number.isFinite))continue;
    const at={x:Math.floor((door.x1+door.x2)/2-.001),y:Math.floor((door.y1+door.y2)/2-.001)};
    const beside={x:(door.x1+door.x2)/2-.5,y:(door.y1+door.y2)/2-.5};
    if(!shows(at)&&!shows({x:at.x+1,y:at.y})&&!shows({x:at.x,y:at.y+1}))continue;
    if(now.broken&&!was.broken)cues.push(on('explosions/shrapnel-blast',beside),on('hazards/crumbling-tile-dust',beside,{delay:150}));
    else if(was.state==='locked'&&now.state!=='locked')cues.push(on(M.UI.unlock,beside));
    else if(was.state==='closed'&&now.state==='open')cues.push(on('smoke/dust-puff',beside,{anchor:'ground'}));
  }

  for(const fixture of floor?.fixtures??[]){
    const was=before.fixtures.get(fixture.id),now=after.fixtures.get(fixture.id);
    const at={x:fixture.x,y:fixture.z};
    if(was===now||!seen(at))continue;
    const ids={shrine:['holy/blessing-beam','status/power-up-aura'],fountain:['nature/healing-spring','crafting/watering-splash','water/water-splash'],
      lever:['hazards/pressure-plate-click'],captive:['emotes/happy-sparkles','impacts/armor-break-shards'],trader:['ui/coin-pickup']}[fixture.kind]??[];
    ids.forEach((id,i)=>cues.push(on(id,at,{delay:i*180,hold:900})));
  }

  // A warning that has gone has landed.
  for(const [id,entry] of before.telegraphs){
    if(after.telegraphs.has(id)||!entry.cells.length)continue;
    const ids=M.LANDING[entry.type]??M.HAZARD_DEFAULT;
    const step=Math.max(1,Math.floor(entry.cells.length/5));
    entry.cells.filter((cell,i)=>i%step===0&&shows(cell)).slice(0,6).forEach((cell,n)=>
      ids.forEach((fx,i)=>cues.push(on(fx,cell,{delay:n*70+i*120,hold:900,anchor:'ground'}))));
  }
  // A board that has changed all at once (a reload, a reset) is not an event.
  return cues.length>60?[]:cues;
}

// ---------- prompts ----------
/** "You can use this": over the doors, chests and fixtures beside the chosen character. */
export function promptCues(battle,{actor,floor,shows=()=>true}={}){
  if(!actor||!placed(actor)||actor.hp<=0)return [];
  const near=thing=>Math.max(Math.abs(thing.x-actor.x),Math.abs(thing.y-actor.y))<=1;
  const cues=[];
  const prompt=(key,at,anchor='body')=>{if(shows(at))cues.push(on(M.UI.prompt,at,{key:'use:'+key,anchor:'head',phase:cues.length*200}));};
  for(const marker of battle.markers??[])
    if(marker.type==='treasure'&&!marker.looted&&placed(marker)&&near(marker))prompt(marker.id,spot(marker));
  for(const door of battle.wallData?.doors??[]){
    if(door.state==='open'||door.state==='secret'||door.state==='window'||door.broken||![door.x1,door.y1,door.x2,door.y2].every(Number.isFinite))continue;
    const at={x:(door.x1+door.x2)/2-.5,y:(door.y1+door.y2)/2-.5};
    if(Math.max(Math.abs(at.x-actor.x),Math.abs(at.y-actor.y))<=1)prompt(door.id??at.x+','+at.y,at);
  }
  for(const fixture of floor?.fixtures??[]){
    const at={x:fixture.x,y:fixture.z};
    if(near(at))prompt(fixture.id,at);
  }
  return cues.slice(0,4);
}

/** Idle shine on treasure nobody has opened. */
export function treasureCues(battle,{sceneKey,shows=()=>true}={}){
  return (battle?.markers??[]).filter(marker=>marker.type==='treasure'&&!marker.looted&&placed(marker)&&
    (marker.sceneKey??sceneKey)===sceneKey&&shows(marker)).slice(0,5)
    .map((marker,i)=>on(marker.sealed||marker.boss?M.UI.beam+M.RARITY.legendary:M.UI.glint,spot(marker),
      {key:'glint:'+marker.id,anchor:'ground',ground:true,phase:i*410,every:marker.sealed||marker.boss?undefined:2600,
        alpha:marker.sealed||marker.boss ? .7 : undefined}));
}
