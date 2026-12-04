import {adventureScene} from './adventure-library/index.mjs';
import {validAdventureLighting} from './adventure-schema.mjs';
import {distanceFt,hasFeature,occupies} from './combat.mjs';
import {regionAt} from './encounters.mjs';
import {cellAt,cellCenter} from './map-grid.mjs';
import {mapLineClear} from './map-walls.mjs';
import {carriedLights} from './weapon-effects.mjs';

const defaultLighting={mode:'legacy',ambient:'bright',regions:{},sources:[]};
const presets=new WeakMap(), cellCache=new WeakMap();
const FLAMING_SPHERE_LIGHT={bright:20,dim:40};
const SPELL_LIGHT_FOOTPRINT={Dawn:'bright',Moonbeam:'dim'};

function zoneLights(battle,map) {
  const sources=[],footprint=new Map();
  for (const zone of battle?.spellZones ?? []) {
    if (zone.environment?.sceneKey && zone.environment.sceneKey!==map?.key) continue;
    const level=Object.hasOwn(SPELL_LIGHT_FOOTPRINT,zone.name) && SPELL_LIGHT_FOOTPRINT[zone.name];
    if (level) for (const key of zone.cells ?? []) {
      if (footprint.get(key)!=='bright') footprint.set(key,level);
    }
    const spec=zone.light ?? (zone.name==='Flaming Sphere' ? FLAMING_SPHERE_LIGHT : null);
    if (!spec) continue;
    const bright=spec.bright ?? 0,dim=spec.dim ?? bright*2;
    if (!(dim>0)) continue;
    const anchor=zone.square;
    if (Number.isInteger(anchor?.x) && Number.isInteger(anchor.y)) sources.push({x:anchor.x,y:anchor.y,bright,dim});
  }
  return {sources,footprint};
}

export function sceneLighting(battle,map) {
  if (!map) return defaultLighting;
  const override=(battle?.wallData ?? map?.wallData)?.sceneLighting;
  if (override) return override;
  const blueprint=adventureScene(map);
  if (!blueprint?.lighting && blueprint?.lightingMode!=='authored') return defaultLighting;
  if (!presets.has(blueprint)) presets.set(blueprint,{
    ...defaultLighting,...blueprint.lighting,mode:blueprint.lightingMode ?? 'legacy',
  });
  return presets.get(blueprint);
}

export function changeSceneLighting(battle,map,changes) {
  const prior=battle.wallData ?? map.wallData ?? {manual:true,walls:[],doors:[]};
  const next={...sceneLighting(battle,map),...changes};
  if (!validAdventureLighting(next)) throw Error('Check the lighting levels and light ranges.');
  return {...prior,sceneLighting:next};
}

export function lightSignature(battle,map) {
  const config=sceneLighting(battle,map);
  if (config.mode!=='authored') return '';
  const lights=[];
  for (const actor of battle.actors ?? []) {
    if (!occupies(actor) || (actor.sceneKey ?? map.key)!==map.key) continue;
    for (const light of carriedLights(actor)) {
      lights.push([actor.x,actor.y,light.radius,light.dimRadius ?? light.radius*2]);
    }
  }
  const zLights=zoneLights(battle,map);
  return JSON.stringify([map.key,map.offsetX,map.offsetY,map.cellWidth ?? map.size,
    map.cellHeight ?? map.size,battle.wallRevision,config,lights,zLights.sources,[...zLights.footprint]]);
}

function lightingForBoard(battle,map,config) {
  const old=cellCache.get(battle);
  // Invalidate when the state changes, including a door toggled without a revision in a test or old save.
  const walls=battle.wallData ?? map.wallData;
  const sources=(battle.actors ?? []).filter(actor=>!actor.dead && occupies(actor) &&
    (actor.sceneKey ?? map.key)===map.key).flatMap(actor=>carriedLights(actor).map(light=>({
    x:actor.x,y:actor.y,bright:light.radius,dim:light.dimRadius ?? light.radius*2,
  })));
  const zLights=zoneLights(battle,map);
  const signature=JSON.stringify([config,battle.wallRevision,battle.terrain,walls?.doors,sources,zLights.sources,[...zLights.footprint],map.key,
    map.offsetX,map.offsetY,map.cellWidth ?? map.size,map.cellHeight ?? map.size]);
  if (old?.signature===signature && old.walls===walls) return old;
  const fixed=(config.sources ?? []).map(({point,bright,dim})=>({
    ...cellAt(map,point[0]*map.width,point[1]*map.height),bright,dim,
  }));
  const next={signature,walls,sources:[...fixed,...sources,...zLights.sources],footprint:zLights.footprint,cells:new Map()};
  cellCache.set(battle,next);
  return next;
}

// Capture once for a visibility pass. Light rays obey the same wall and closed-door geometry as sight.
export function sceneLightReader(battle,map) {
  const config=sceneLighting(battle,map);
  if (config.mode!=='authored') return ()=>'bright';
  const model=lightingForBoard(battle,map,config);
  return target=>{
    const key=target.x+':'+target.y;
    if (model.cells.has(key)) return model.cells.get(key);
    const region=regionAt(map,...cellCenter(map,target));
    let level=config.regions?.[region?.key] ?? config.regions?.[region?.id] ?? config.ambient ?? 'bright';
    const spellLevel=model.footprint.get(key);
    if (spellLevel==='bright' || spellLevel==='dim' && level==='dark') level=spellLevel;
    if (level!=='bright') {
      for (const light of model.sources) {
        const distance=distanceFt(light,target);
        if (distance>light.dim || !mapLineClear(map,light,target,(x,y)=>battle.terrain?.[x+':'+y]==='wall',true,battle)) continue;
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
  if (distance<=120 && (viewer.astralVisage || hasFeature(viewer,"Devil's Sight")) && level==='dark') return 'bright';
  if (distance<=(viewer.darkvision ?? 0) && viewer.darkvision>0) {
    return level==='dark' ? 'dim' : 'bright';
  }
  return level;
}

export function sightPerceptionPenalty(battle,map,viewer,target) {
  return perceivedLight(battle,map,viewer,target)==='dim' ? 5 : 0;
}

export function darkvisionFromSenses(senses) {
  const lines=Array.isArray(senses) ? senses : [senses ?? ''];
  const range=lines.map(line=>Number(/\bdarkvision\b[^\d]*(\d+)\s*(?:ft\.?|feet)/i.exec(String(line))?.[1]) || 0);
  return Math.max(0,...range);
}
