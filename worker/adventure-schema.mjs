import {ruleProblems} from './spell-rule-schema.mjs';

export const adventureVersion = 1;
const plainRecord = value => value != null && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const only = (object, keys) => plainRecord(object) && Object.keys(object).every(key => keys.includes(key));
const integer = (value,min,max) => Number.isInteger(value) && value >= min && value <= max;
const shortText = (value,max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const propId = value => typeof value === 'string' && /^[a-z][a-z0-9_-]{0,79}$/.test(value) && value !== 'constructor';
const sceneId = value => shortText(value,240) && value===value.trim() && !/[\u0000-\u001f\u007f]/.test(value) &&
  !value.split(/[/:|]/).some(part=>part==='..' || part==='prototype' || Object.hasOwn(Object.prototype,part));
const hookEvents = ['ready','step','approach','actions','use','defeated','combatStart','doorOpened','damaged','retreat','altitude','combatEnd'];
const flagId = value => typeof value === 'string' && /^(?:party-\d{1,3}:)?[a-z][a-z0-9_-]{0,79}$/.test(value) &&
  !value.endsWith(':constructor') && value!=='constructor';
const flagValue = value => typeof value === 'boolean' || integer(value,-1_000_000,1_000_000);
const normalized = value => Number.isFinite(value) && value>=0 && value<=1;
const unitPoint = point => Array.isArray(point) && point.length===2 && point.every(normalized);
const pointsDiffer = (a,b) => a[0]!==b[0] || a[1]!==b[1];
const validPolygon = points => Array.isArray(points) && points.length>=3 && points.length<=32 &&
  points.every(unitPoint) && Math.abs(points.reduce((area,[x,y],i)=>{
    const [nx,ny]=points[(i+1)%points.length];
    return area+x*ny-y*nx;
  },0))>1e-8;
const kinds = ['secretDoor','lockedDoor','trap','lever','destructible','inspection'];
const doorKinds = ['secretDoor','lockedDoor'];
const doorSides = ['north','south','east','west'];
const states = ['hidden','visible','disarmed','triggered','open','closed','locked','broken','used'];

export function environmentRule(id,name,effects) {
  return {version:2,source:'HB',reference:'hb|'+id.replace(/[-_]/g,' '),edition:'2014',name,
    level:0,shape:'point',timing:'action',range:0,enabled:true,effects};
}

function validPlacement(prop) {
  const placement=prop.placement;
  if (!plainRecord(placement)) return false;
  if (doorKinds.includes(prop.kind)) return only(placement,['kind','from','to','verified']) &&
    placement.kind==='wall' && placement.verified===true && unitPoint(placement.from) && unitPoint(placement.to) &&
    pointsDiffer(placement.from,placement.to);
  if (placement.kind==='room') return only(placement,['kind','regionId']) && sceneId(placement.regionId) &&
    !['trap','destructible'].includes(prop.kind);
  if (placement.verified!==true) return false;
  if (placement.kind==='point') return only(placement,['kind','point','verified']) && unitPoint(placement.point);
  return placement.kind==='polygon' && prop.kind==='trap' && only(placement,['kind','points','verified']) &&
    validPolygon(placement.points);
}
function validPayload(prop,phases=false) {
  if (!integer(prop.dc,1,40) || !Array.isArray(prop.effects) || !prop.effects.length || prop.effects.length>8) return false;
  const effects=prop.effects;
  return effects.every(block=>only(block,['kind','save','onSave','damage','condition','conditionDuration','push',...(phases ? ['trigger'] : [])]) &&
    (!phases || ['enter','start','end','step'].includes(block.trigger)) &&
    (block.kind==null || ['damage','effect'].includes(block.kind)) &&
    (block.damage==null || Array.isArray(block.damage) && block.damage.every(component=>only(component,['formula','type']))) &&
    (block.save!=null || block.onSave==null)) &&
    ruleProblems({...environmentRule(prop.id,prop.name,effects),
      ...(phases ? {shape:prop.zone.radius ? 'circle' : 'point',persistent:true,radius:prop.zone.radius,duration:prop.zone.duration} : {})}).length===0;
}
function validTrapZone(prop) {
  const zone=prop.zone;
  return only(zone,['radius','duration','effects','difficult','blocksVision','tint']) &&
    integer(zone.radius,0,60) && integer(zone.duration,6,3600) &&
    (zone.difficult==null || typeof zone.difficult==='boolean') &&
    (zone.blocksVision==null || typeof zone.blocksVision==='boolean') &&
    (zone.tint==null || typeof zone.tint==='string' && /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(zone.tint)) &&
    validPayload({...prop,effects:zone.effects},true);
}

const lightLevels=['bright','dim','dark'];
export function validAdventureLighting(settings) {
  return only(settings,['mode','ambient','regions','sources']) && ['legacy','authored'].includes(settings.mode) &&
    (settings.ambient==null || lightLevels.includes(settings.ambient)) &&
    (settings.regions==null || plainRecord(settings.regions) && Object.entries(settings.regions).length<=128 &&
      Object.entries(settings.regions).every(([id,level])=>sceneId(id) && lightLevels.includes(level))) &&
    (settings.sources==null || Array.isArray(settings.sources) && settings.sources.length<=32 && settings.sources.every(light=>
      only(light,['point','bright','dim']) && unitPoint(light.point) && integer(light.bright,0,120) &&
      integer(light.dim,light.bright,180) && light.dim>0));
}

function validProp(prop) {
  return only(prop,['id','name','kind','placement','text','discoveryDC','discoverySkill','hint','discoveryText','disarmDC','requiresItem','uses','dc','effects','zone','hp','ac','flag','light','opensFrom','obviousFrom']) &&
    propId(prop.id) && shortText(prop.name,120) && kinds.includes(prop.kind) && validPlacement(prop) &&
    (prop.text==null || shortText(prop.text,800)) &&
    (prop.light==null || prop.placement.kind==='point' && only(prop.light,['bright','dim','color','flicker']) &&
      integer(prop.light.bright,0,120) && integer(prop.light.dim,Math.max(1,prop.light.bright),180) &&
      (prop.light.color==null || /^#[0-9a-f]{6}$/i.test(prop.light.color)) &&
      (prop.light.flicker==null || typeof prop.light.flicker==='boolean')) &&
    (prop.discoveryDC==null || integer(prop.discoveryDC,1,40)) &&
    (prop.discoverySkill==null || prop.kind==='secretDoor' && ['perception','investigation','arcana'].includes(prop.discoverySkill)) &&
    (prop.hint==null || prop.kind==='secretDoor' && shortText(prop.hint,800)) &&
    (prop.discoveryText==null || prop.kind==='secretDoor' && shortText(prop.discoveryText,800)) &&
    (prop.disarmDC==null || prop.kind==='trap' && integer(prop.disarmDC,1,40)) &&
    (prop.kind!=='secretDoor' || prop.discoveryDC!=null) &&
    (prop.opensFrom==null || doorKinds.includes(prop.kind) && doorSides.includes(prop.opensFrom)) &&
    (prop.obviousFrom==null || prop.kind==='secretDoor' && doorSides.includes(prop.obviousFrom)) &&
    (prop.requiresItem==null || shortText(prop.requiresItem,120) && ['lockedDoor','secretDoor','lever'].includes(prop.kind)) &&
    (prop.uses==null || ['trap','lever'].includes(prop.kind) && integer(prop.uses,1,50)) &&
    (prop.kind==='trap' ? (prop.effects==null ? prop.zone!=null : validPayload(prop)) &&
      (prop.zone==null || validTrapZone(prop)) : prop.effects==null && prop.zone==null && prop.dc==null) &&
    (prop.kind==='destructible' ? integer(prop.hp,1,1000) && integer(prop.ac,1,40) : prop.hp==null && prop.ac==null) &&
    (prop.flag==null || only(prop.flag,['key','value']) && propId(prop.flag.key) && flagValue(prop.flag.value));
}

const adventureEvents=['onEnterZone','onPropUsed','onActorDefeated','onFlagChanged','onRoundStart'];

function validTriggerAction(action) {
  if (!plainRecord(action)) return false;
  const {type}=action;
  if (type==='setFlag') return only(action,['type','key','value']) && propId(action.key) && flagValue(action.value);
  if (type==='spawnReinforcements') return only(action,['type','actorId','point']) &&
    shortText(action.actorId,120) && unitPoint(action.point);
  if (type==='openParley') return only(action,['type','graph']) && propId(action.graph);
  if (type==='setPropState') return only(action,['type','prop','state']) && propId(action.prop) && states.includes(action.state);
  if (type==='toastStory') return only(action,['type','title','text']) && shortText(action.title,120) && shortText(action.text,800);
  if (type==='fireEffect') {
    const effect={...action,id:'trigger-effect'};
    return only(action,['type','name','effects','dc','zone','delay']) && shortText(action.name,120) &&
      (action.delay==null || integer(action.delay,1,10)) &&
      (action.effects==null ? action.zone!=null : validPayload(effect)) &&
      (action.zone==null || validTrapZone(effect));
  }
  return false;
}

function validTrigger(trigger) {
  if (!only(trigger,['id','when','ifFlags','do','once','scope']) || !propId(trigger.id) || trigger.id.length>40 ||
      !only(trigger.when,['event','prop','actorId','flag','round','zone'])) return false;
  const when=trigger.when;
  return adventureEvents.includes(when.event) &&
    (when.event==='onEnterZone' ? validPolygon(when.zone) : when.zone==null) &&
    (when.prop==null || when.event==='onPropUsed' && propId(when.prop)) &&
    (when.actorId==null || when.event==='onActorDefeated' && shortText(when.actorId,120)) &&
    (when.flag==null || when.event==='onFlagChanged' && propId(when.flag)) &&
    (when.round==null || when.event==='onRoundStart' && integer(when.round,1,1000)) &&
    (trigger.scope==null || ['scene','party'].includes(trigger.scope)) &&
    (trigger.once==null || typeof trigger.once==='boolean') &&
    (trigger.ifFlags==null || plainRecord(trigger.ifFlags) && Object.entries(trigger.ifFlags).length<=12 &&
      Object.entries(trigger.ifFlags).every(([id,value])=>propId(id) && flagValue(value))) &&
    Array.isArray(trigger.do) && trigger.do.length>0 && trigger.do.length<=12 && trigger.do.every(validTriggerAction);
}

export function adventureProblems(blueprint) {
  if (!only(blueprint,['version','module','scene','mapId','restPolicy','restSpots','restEncounter','lightingMode','lighting','stealth','playable','props','hooks','parleys','triggers','sentryFacings']) ||
      blueprint.version!==adventureVersion || !sceneId(blueprint.module) || !sceneId(blueprint.scene) || blueprint.mapId!=null && !sceneId(blueprint.mapId)) return ['Invalid scene blueprint identity.'];
  const problems=[];
  if (blueprint.sentryFacings!=null && (!plainRecord(blueprint.sentryFacings) ||
      Object.entries(blueprint.sentryFacings).length>64 || !Object.entries(blueprint.sentryFacings).every(([id,value])=>
        sceneId(id) && integer(value,0,359)))) problems.push('Invalid sentry facing.');
  if (blueprint.playable!=null && typeof blueprint.playable!=='boolean') problems.push('Invalid playability setting.');
  if (blueprint.stealth!=null && typeof blueprint.stealth!=='boolean') problems.push('Invalid scene stealth setting.');
  if (blueprint.restPolicy!=null && !['safe','securedRequired','forbidden'].includes(blueprint.restPolicy)) problems.push('Unknown scene rest policy.');
  if (blueprint.restEncounter!=null && !sceneId(blueprint.restEncounter)) problems.push('Invalid wandering encounter table.');
  if (blueprint.restSpots!=null && (!Array.isArray(blueprint.restSpots) || blueprint.restSpots.length>32 ||
      !blueprint.restSpots.every(sceneId))) problems.push('Invalid safe resting spots.');
  if (blueprint.lighting!=null && !validAdventureLighting({...blueprint.lighting,mode:blueprint.lightingMode ?? 'legacy'})) problems.push('Invalid scene lighting.');
  if (blueprint.lightingMode!=null && !['legacy','authored'].includes(blueprint.lightingMode)) problems.push('Unknown scene lighting mode.');
  if (!Array.isArray(blueprint.props) || blueprint.props.length>128) return [...problems,'Use up to 128 props per scene.'];
  if (blueprint.hooks!=null && (!Array.isArray(blueprint.hooks) || blueprint.hooks.length>32 ||
      blueprint.hooks.some(hook=>!only(hook,['event','handler']) || !hookEvents.includes(hook.event) || !propId(hook.handler)) ||
      new Set(blueprint.hooks.map(hook=>hook.event+':'+hook.handler)).size!==blueprint.hooks.length)) {
    problems.push('Invalid scene lifecycle hooks.');
  }
  if (blueprint.parleys!=null && (!Array.isArray(blueprint.parleys) || blueprint.parleys.length>16 ||
      !blueprint.parleys.every(propId))) problems.push('Invalid scene parleys.');
  if (blueprint.triggers!=null && (!Array.isArray(blueprint.triggers) || blueprint.triggers.length>64 ||
      !blueprint.triggers.every(validTrigger) || new Set(blueprint.triggers.map(trigger=>trigger.id)).size!==blueprint.triggers.length)) {
    problems.push('Invalid scene triggers.');
  }
  const ids=new Set();
  for (const prop of blueprint.props) {
    if (!validProp(prop)) problems.push('Invalid prop '+String(prop?.id ?? '(unnamed)')+'.');
    else if (ids.has(prop.id)) problems.push('Duplicate prop '+prop.id+'.');
    else ids.add(prop.id);
  }
  return problems;
}

export function validEncounterDraft(draft) {
  return only(draft,['version','module','scene','candidates']) && draft.version===1 && sceneId(draft.module) &&
    sceneId(draft.scene) && Array.isArray(draft.candidates) && draft.candidates.length<=96 &&
    draft.candidates.every(prop=>{
      if (!plainRecord(prop) || !['secretDoor','lockedDoor','trap'].includes(prop.kind)) return false;
      if (prop.placement?.verified===true) return validProp(prop);
      if (!only(prop,['id','kind','name','text','placement']) || !propId(prop.id) || !shortText(prop.name,120) ||
          prop.text!=null && !shortText(prop.text,800) || prop.placement?.verified!==false) return false;
      const pin=prop.placement;
      return prop.kind==='trap' ? only(pin,['kind','point','verified']) && pin.kind==='point' && unitPoint(pin.point) :
        only(pin,['kind','from','to','verified']) && pin.kind==='wall' && unitPoint(pin.from) && unitPoint(pin.to) &&
          pointsDiffer(pin.from,pin.to);
    }) && new Set(draft.candidates.map(prop=>prop.id)).size===draft.candidates.length;
}

export function validAdventureDelta(battle) {
  const {flags,sceneProps}=battle ?? {};
  return (flags==null || plainRecord(flags) && Object.keys(flags).length<=256 &&
    Object.entries(flags).every(([key,value])=>flagId(key) && flagValue(value))) &&
    (sceneProps==null || plainRecord(sceneProps) && Object.keys(sceneProps).length<=128 &&
      Object.entries(sceneProps).every(([scene,props])=>sceneId(scene) && plainRecord(props) && Object.keys(props).length<=128 &&
        Object.entries(props).every(([id,delta])=>propId(id) && only(delta,['state','discovered','hinted','usesLeft','hp']) &&
          (delta.state==null || states.includes(delta.state)) &&
          (delta.discovered==null || typeof delta.discovered==='boolean') &&
          (delta.hinted==null || typeof delta.hinted==='boolean') &&
          (delta.usesLeft==null || integer(delta.usesLeft,0,50)) && (delta.hp==null || integer(delta.hp,0,1000)))));
}

export function setAdventureFlag(battle,key,value,{partyId}={}) {
  const id=partyId ? partyId+':'+key : key;
  if (!propId(key) || !flagId(id) || !flagValue(value)) throw Error('Invalid adventure flag.');
  const flags=battle.flags ??= {};
  if (!Object.hasOwn(flags,id) && Object.keys(flags).length>=256) throw Error('Adventure flag limit reached.');
  flags[id]=value;
}
