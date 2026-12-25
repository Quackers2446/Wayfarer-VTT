import {adventurePointCell,adventurePropsFor,propDelta} from './adventure-projection.mjs';
import {adventureScene} from './adventure-library/index.mjs';
import {validAdventureLighting} from './adventure-schema.mjs';
import {distanceFt,hasFeature,occupies} from './combat.mjs';
import {regionAt} from './encounters.mjs';
import {cellCenter} from './map-grid.mjs';
import {mapLineClear} from './map-walls.mjs';
import {activeHandLight} from './carried-light.mjs';
import {darkvisionRange} from './equipment.mjs';
import {creatureSenses,senseReaches} from './creature-senses.mjs';
import {carriedLights} from './weapon-effects.mjs';
import {hasPet} from './pets.mjs';
import {changeStamp} from './change-stamp.mjs';
import {sceneFixtures} from './adventure-library/wdmm/level-1-lights.mjs';
import {EYE_FT,footFt,hasHeights,heightBlocks} from './sight-height.mjs';
import {zoneFills} from './area-height.mjs';

const defaultLighting={mode:'legacy',ambient:'bright',regions:{},sources:[]};
const presets=new WeakMap(),cellCache=new WeakMap(),motionBoards=new WeakMap();
const FLAMING_SPHERE_LIGHT={bright:20,dim:40};
const SPELL_LIGHT_FOOTPRINT={Dawn:'bright',Moonbeam:'dim'};

function zoneLights(battle,map) {
  const sources=[],footprint=new Map();
  for (const zone of battle?.spellZones ?? []) {
    if (!lightingZoneActive(battle,map,zone)) continue;
    const level=Object.hasOwn(SPELL_LIGHT_FOOTPRINT,zone.name) && SPELL_LIGHT_FOOTPRINT[zone.name];
    if (level) for (const key of zone.cells ?? []) {
      if (footprint.get(key)!=='bright') footprint.set(key,level);
    }
    const spec=zone.light ?? (zone.name==='Flaming Sphere' ? FLAMING_SPHERE_LIGHT : null);
    if (!spec) continue;
    const bright=spec.bright ?? 0,dim=spec.dim ?? bright*2;
    if (!(dim>0)) continue;
    const anchor=zone.square ?? zone.origin;
    if (Number.isInteger(anchor?.x) && Number.isInteger(anchor.y)) sources.push({x:anchor.x,y:anchor.y,bright,dim,color:spec.color??'#ffa856',flicker:zone.name==='Flaming Sphere'});
  }
  return {sources,footprint};
}

export function lightingZoneActive(battle,map,zone){
  const scene=zone.sceneKey??zone.environment?.sceneKey;
  return (!map||!scene||scene===map.key) && (zone.expires==null||zone.expires>(battle.elapsed??0));
}

export function sceneLighting(battle,map) {
  if (!map) return defaultLighting;
  const override=(battle?.wallData ?? map?.wallData)?.sceneLighting;
  if (override) return override;
  const blueprint=adventureScene(map);
  if (!blueprint?.lighting) return defaultLighting;
  if (!presets.has(blueprint)) {
    const config={...defaultLighting,...blueprint.lighting};
    presets.set(blueprint,{legacy:config,authored:{...config,mode:blueprint.lightingMode??'legacy'}});
  }
  const optIn=blueprint.module==='YPHub'||blueprint.module==='LMoP'&&blueprint.mapId==='1ab';
  return presets.get(blueprint)[!optIn||battle?.authoredLighting?'authored':'legacy'];
}

/** Light that does not belong to the map itself: hands, gear, spells and things put down. */
export function looseLights(battle,map){
  return [...heldLights(battle,map),...zoneLights(battle,map).sources];
}

function heldLights(battle,map){
  const list=[];
  for(const actor of battle.actors??[]){
    if(!occupies(actor)||actor.dead||actor.carriedBy||(actor.sceneKey??map.key)!==map.key)continue;
    // A light carried on a bridge or through the air shines from up there.
    const at={x:actor.x,y:actor.y,...(actor.onDeck&&{onDeck:true}),...(actor.altitudeFt>0&&{altitudeFt:actor.altitudeFt})};
    if(!actor.wildShape){
      const curseLight=actor.items?.find(item=>item.lightRadius>0 && item.quantity>0);
      if (curseLight) list.push({holder:actor.id,...at,bright:0,dim:curseLight.lightRadius,color:"#a7aabc"});
      const torch=activeHandLight(actor,battle);
      if(torch)list.push({...torch,holder:actor.id,...at});
      for(const item of carriedLights(actor))list.push({holder:actor.id,...at,bright:item.radius,dim:item.dimRadius??item.radius*2,color:item.color??'#ffa856'});
    }
    if(hasPet(actor,'glow-moth'))list.push({holder:actor.id,...at,bright:10,dim:20,color:'#c9f59a'});
    for(const light of actor.spellLights??[]){
      if(light.expires>(battle.elapsed??0))list.push({...light,holder:actor.id,...at});
    }
  }
  for(const marker of battle.markers??[]){
    if(!marker.looted&&marker.light?.expires>(battle.elapsed??0))list.push({...marker.light,x:marker.x,y:marker.y,...(marker.onDeck&&{onDeck:true})});
  }
  return list;
}

function emitters(battle,map,config){
  const props=adventurePropsFor(map,battle.wallData??map.wallData).filter(prop=>
    prop.light && !['broken','used'].includes(propDelta(battle,map,prop.id).state));
  const fixed=[...(config.sources??[]),...props.map(prop=>({...prop.light,point:prop.placement.point}))]
    .map(({point,bright,dim,color='#ffad61',flicker=true})=>({
      ...adventurePointCell(map,point),bright,dim,color,flicker,
    }));
  return [...fixed,...heldLights(battle,map)];
}

export function changeSceneLighting(battle,map,changes) {
  const prior=battle.wallData ?? map.wallData ?? {manual:true,walls:[],doors:[]};
  const next={...sceneLighting(battle,map),...changes};
  if (!validAdventureLighting(next)) throw Error('Check the lighting levels and light ranges.');
  return {...prior,sceneLighting:next};
}

export function lightSignature(battle,map) {
  const config=sceneLighting(battle,map);
  if(config.mode!=='authored')return '';
  return lightingForBoard(battle,map,config).signature;
}

function lightingForBoard(battle,map,config) {
  const old=cellCache.get(battle);
  const walls=battle.wallData??map.wallData;
  const zLights=zoneLights(battle,map);
  const sources=[...emitters(battle,map,config),...zLights.sources];
  const darkZones=(battle.spellZones??[]).filter(zone=>zone.name==='Darkness'&&lightingZoneActive(battle,map,zone));
  const darkness=darkZones.flatMap(zone=>zone.cells??[]);
  // Walls, doors and terrain are large and rarely change, so they contribute a stamp instead of their text.
  const signature=JSON.stringify([map.key,map.offsetX,map.offsetY,map.cellWidth??map.size,map.cellHeight??map.size,battle.wallRevision,
    changeStamp(config),battle.flags?.wdmm_candles_dispelled,changeStamp(battle.terrain),changeStamp(walls?.walls),changeStamp(walls?.doors),changeStamp(walls?.floorBands),
    sources,darkness,darkZones.map(zone=>zone.lift??null),[...zLights.footprint]]);
  if(old?.signature===signature&&old.walls===walls)return old;
  // A map's own torches never move, so the signature (which names the map) need not list them.
  const lit=sceneFixtures(map).filter(light=>light.dim>0);
  const heights=hasHeights(battle,map);
  const next={signature,walls,heights,sources:(lit.length?[...lit,...sources]:sources).map(light=>heights?{...light,ft:footFt(battle,map,light)}:light),darkness:new Set(darkness),darkZones,footprint:zLights.footprint,cells:new Map()};
  cellCache.set(battle,next);
  return next;
}
// A big floor can hold well over a hundred torches: file them by neighbourhood so a square only asks its neighbours.
const HOOD=8;
function lightsNear(model,{x,y}){
  if(!model.hoods){
    model.hoods=new Map();
    for(const light of model.sources){
      const reach=light.dim/5+4;
      for(let row=Math.floor((light.y-reach)/HOOD);row<=Math.floor((light.y+reach)/HOOD);row++)
        for(let column=Math.floor((light.x-reach)/HOOD);column<=Math.floor((light.x+reach)/HOOD);column++){
          const key=column+':'+row;
          if(!model.hoods.get(key)?.push(light))model.hoods.set(key,[light]);
        }
    }
  }
  return model.hoods.get(Math.floor(x/HOOD)+':'+Math.floor(y/HOOD))??[];
}

export function movingLightBoard(battle,map,positions){
  if(!positions?.size||sceneLighting(battle,map).mode!=='authored')return battle;
  const changed=new Map();
  for(const actor of battle.actors){
    const position=positions.get(actor.id);
    if(!position||(actor.sceneKey??map.key)!==map.key||
      !(activeHandLight(actor,battle)||actor.spellLights?.some(light=>light.expires>(battle.elapsed??0))||carriedLights(actor).length))continue;
    const x=Math.round(position.x),y=Math.round(position.y);
    if(actor.x!==x||actor.y!==y)changed.set(actor.id,{...actor,x,y});
  }
  if(!changed.size)return battle;
  const key=JSON.stringify([...changed.values()].map(actor=>[actor.id,actor.x,actor.y]));
  const cached=motionBoards.get(battle);
  if(cached?.key===key)return cached.board;
  const board={...battle,actors:battle.actors.map(actor=>changed.get(actor.id)??actor)};
  motionBoards.set(battle,{key,board});
  return board;
}

export function sceneLightSources(battle,map){
  const config=sceneLighting(battle,map);
  return config.mode==='authored'?lightingForBoard(battle,map,config).sources:[];
}

const flat=thing=>({...thing,altitudeFt:0,absoluteAltitudeFt:0});
// Capture once for a visibility pass. Light rays obey the same wall and closed-door geometry as sight.
export function sceneLightReader(battle,map) {
  const config=sceneLighting(battle,map);
  if (config.mode!=='authored') return ()=>'bright';
  const model=lightingForBoard(battle,map,config);
  return target=>{
    const square=target.x+':'+target.y;
    // A square on a ledge or a bridge is lit apart from the ground under it.
    const up=model.heights ? footFt(battle,map,target) : 0,key=up ? square+'@'+up : square;
    if(model.darkness.has(square)&&model.darkZones.some(zone=>zone.cells?.includes(square)&&zoneFills(battle,map,zone,target,up+EYE_FT)))return 'magicalDark';
    if (model.cells.has(key)) return model.cells.get(key);
    const region=regionAt(map,...cellCenter(map,target));
    const candleHall=map.module==='WDMM' && region?.id==='09b' && battle.flags?.wdmm_candles_dispelled;
    let level=candleHall ? 'dark' : config.regions?.[region?.key] ?? config.regions?.[region?.id] ?? config.ambient ?? 'bright';
    const spellLevel=model.footprint.get(square);
    if (spellLevel==='bright' || spellLevel==='dim' && level==='dark') level=spellLevel;
    if (level!=='bright') {
      for (const light of lightsNear(model,target)) {
        // Up and down count as far as along: a lantern at the foot of a tall ledge may not reach its top.
        const distance=model.heights
          ? Math.max(distanceFt(flat(light),flat(target)),Math.abs(light.ft-up))
          : distanceFt(light,target);
        // Once a square is dimly lit, only a light that would make it bright is worth tracing.
        if (distance>light.dim || level==='dim' && !(light.bright>0 && distance<=light.bright) || !mapLineClear(map,light,target,(x,y)=>battle.terrain?.[x+':'+y]==='wall',true,battle)) continue;
        // Ledges and bridges cast shadows.
        if (model.heights && heightBlocks(battle,map,light,target,light.ft+EYE_FT,up+EYE_FT)) continue;
        if (light.bright>0 && distance<=light.bright) {level='bright';break;}
        level='dim';
      }
    }
    model.cells.set(key,level);
    return level;
  };
}

export function perceivedLight(battle,map,viewer,target,read) {
  if (sceneLighting(battle,map).mode!=='authored') return 'bright';
  const level=(read ?? sceneLightReader(battle,map))(target),distance=distanceFt(viewer,target);
  if(senseReaches(viewer,target,'blindsight') || senseReaches(viewer,target,'truesight')) return 'bright';
  const magicalSight=distance<=120&&(viewer.astralVisage||hasFeature(viewer,"Devil's Sight"));
  if(level==='magicalDark')return magicalSight?'bright':'dark';
  if(magicalSight&&level==='dark')return 'bright';
  const darkvision=darkvisionRange(viewer);
  if (distance<=darkvision && darkvision>0) {
    return level==='dark' ? 'dim' : 'bright';
  }
  return level;
}

export function sightPerceptionPenalty(battle,map,viewer,target) {
  return perceivedLight(battle,map,viewer,target)==='dim' ? 5 : 0;
}

export const darkvisionFromSenses = senses => creatureSenses(senses).darkvision ?? 0;

export function lightOverlaps(battle,map,anchor,radius,cells){
  if(!anchor||!Number.isInteger(anchor.x)||!Number.isInteger(anchor.y))return false;
  return cells.some(key=>{
    const [x,y]=key.split(':').map(Number);
    const point={x,y};
    return distanceFt(anchor,point)<=radius&&mapLineClear(map,anchor,point,(col,row)=>battle.terrain?.[col+':'+row]==='wall',true,battle);
  });
}

export function darknessTouchesLight(battle,map,position,radius){
  return (battle.spellZones??[]).some(zone=>zone.name==='Darkness'&&lightingZoneActive(battle,map,zone)&&
    lightOverlaps(battle,map,position,radius,zone.cells??[]));
}

export function clearLightingZone(battle,zone){
  battle.spellZones=(battle.spellZones??[]).filter(entry=>entry!==zone);
  const caster=battle.actors.find(actor=>actor.id===zone.caster);
  if(zone.concentration!==false&&caster?.concentration?.name===zone.name)delete caster.concentration;
}

export function settleLightingZone(battle,map,zone){
  if(zone.name==='Daylight'){
    for(const dark of battle.spellZones??[]){
      if(dark.name==='Darkness'&&lightingZoneActive(battle,map,dark)&&(dark.slot??dark.rank??2)<=3&&
          lightOverlaps(battle,map,zone.square,120,dark.cells??[]))clearLightingZone(battle,dark);
    }
  }else if(zone.name==='Darkness'){
    const daylight=(battle.spellZones??[]).some(light=>light.name==='Daylight'&&lightingZoneActive(battle,map,light)&&
      (zone.slot??zone.rank??2)<=3&&lightOverlaps(battle,map,light.square,120,zone.cells??[]));
    if(daylight){clearLightingZone(battle,zone);return;}
    for(const actor of battle.actors){
      if((actor.sceneKey??map.key)!==map.key||!actor.spellLights?.length)continue;
      actor.spellLights=actor.spellLights.filter(light=>!lightOverlaps(battle,map,actor,light.dim,zone.cells??[]));
    }
    for(const light of battle.spellZones??[]){
      if(light.name==='Flaming Sphere'&&lightingZoneActive(battle,map,light)&&(light.slot??2)<=2&&
        lightOverlaps(battle,map,light.square,40,zone.cells??[]))clearLightingZone(battle,light);
    }
  }else if(zone.name==='Flaming Sphere'&&(zone.slot??2)<=2&&darknessTouchesLight(battle,map,zone.square,40)){
    clearLightingZone(battle,zone);
  }
}
