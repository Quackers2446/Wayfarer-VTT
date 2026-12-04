import {ruleProblems} from './spell-rule-schema.mjs';

export const adventureVersion = 1;
const plainRecord = value => value != null && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const only = (object, keys) => plainRecord(object) && Object.keys(object).every(key => keys.includes(key));
const integer = (value,min,max) => Number.isInteger(value) && value >= min && value <= max;
const shortText = (value,max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const propId = value => typeof value === 'string' && /^[a-z][a-z0-9_-]{0,79}$/.test(value) && value !== 'constructor';
const sceneId = value => shortText(value,240) && value===value.trim() && !/[\u0000-\u001f\u007f]/.test(value) &&
  !value.split(/[/:|]/).some(part=>part==='..' || part==='prototype' || Object.hasOwn(Object.prototype,part));
const hookEvents = ['ready','step','approach','actions','use'];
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
function validPayload(prop) {
  if (!integer(prop.dc,1,40) || !Array.isArray(prop.effects) || !prop.effects.length || prop.effects.length>8) return false;
  const effects=prop.effects;
  return effects.every(block=>only(block,['kind','save','onSave','damage','condition','conditionDuration','push']) &&
    (block.kind==null || ['damage','effect'].includes(block.kind)) &&
    (block.damage==null || Array.isArray(block.damage) && block.damage.every(component=>only(component,['formula','type']))) &&
    (block.save!=null || block.onSave==null)) &&
    ruleProblems(environmentRule(prop.id,prop.name,effects)).length===0;
}
function validProp(prop) {
  return only(prop,['id','name','kind','placement','text','discoveryDC','disarmDC','requiresItem','uses','dc','effects','hp','ac','flag']) &&
    propId(prop.id) && shortText(prop.name,120) && kinds.includes(prop.kind) && validPlacement(prop) &&
    (prop.text==null || shortText(prop.text,800)) &&
    (prop.discoveryDC==null || integer(prop.discoveryDC,1,40)) &&
    (prop.disarmDC==null || prop.kind==='trap' && integer(prop.disarmDC,1,40)) &&
    (prop.kind!=='secretDoor' || prop.discoveryDC!=null) &&
    (prop.requiresItem==null || shortText(prop.requiresItem,120) && ['lockedDoor','secretDoor','lever'].includes(prop.kind)) &&
    (prop.uses==null || ['trap','lever'].includes(prop.kind) && integer(prop.uses,1,50)) &&
    (prop.kind==='trap' ? validPayload(prop) : prop.effects==null && prop.dc==null) &&
    (prop.kind==='destructible' ? integer(prop.hp,1,1000) && integer(prop.ac,1,40) : prop.hp==null && prop.ac==null) &&
    (prop.flag==null || only(prop.flag,['key','value']) && propId(prop.flag.key) && flagValue(prop.flag.value));
}

export function adventureProblems(blueprint) {
  if (!only(blueprint,['version','module','scene','mapId','restPolicy','lightingMode','props','hooks']) ||
      blueprint.version!==adventureVersion || !sceneId(blueprint.module) || !sceneId(blueprint.scene) || blueprint.mapId!=null && !sceneId(blueprint.mapId)) return ['Invalid scene blueprint identity.'];
  const problems=[];
  if (blueprint.restPolicy!=null && !['safe','securedRequired','forbidden'].includes(blueprint.restPolicy)) problems.push('Unknown scene rest policy.');
  if (blueprint.lightingMode!=null && !['legacy','authored'].includes(blueprint.lightingMode)) problems.push('Unknown scene lighting mode.');
  if (!Array.isArray(blueprint.props) || blueprint.props.length>128) return [...problems,'Use up to 128 props per scene.'];
  if (blueprint.hooks!=null && (!Array.isArray(blueprint.hooks) || blueprint.hooks.length>32 ||
      blueprint.hooks.some(hook=>!only(hook,['event','handler']) || !hookEvents.includes(hook.event) || !propId(hook.handler)) ||
      new Set(blueprint.hooks.map(hook=>hook.event+':'+hook.handler)).size!==blueprint.hooks.length)) {
    problems.push('Invalid scene lifecycle hooks.');
  }
  const ids=new Set();
  for (const prop of blueprint.props) {
    if (!validProp(prop)) problems.push('Invalid prop '+String(prop?.id ?? '(unnamed)')+'.');
    else if (ids.has(prop.id)) problems.push('Duplicate prop '+prop.id+'.');
    else ids.add(prop.id);
  }
  return problems;
}

export function validAdventureDelta(battle) {
  const {flags,sceneProps}=battle ?? {};
  return (flags==null || plainRecord(flags) && Object.keys(flags).length<=256 &&
    Object.entries(flags).every(([key,value])=>flagId(key) && flagValue(value))) &&
    (sceneProps==null || plainRecord(sceneProps) && Object.keys(sceneProps).length<=128 &&
      Object.entries(sceneProps).every(([scene,props])=>sceneId(scene) && plainRecord(props) && Object.keys(props).length<=128 &&
        Object.entries(props).every(([id,delta])=>propId(id) && only(delta,['state','discovered','usesLeft','hp']) &&
          (delta.state==null || states.includes(delta.state)) &&
          (delta.discovered==null || typeof delta.discovered==='boolean') &&
          (delta.usesLeft==null || integer(delta.usesLeft,0,50)) && (delta.hp==null || integer(delta.hp,0,1000)))));
}

export function setAdventureFlag(battle,key,value,{partyId}={}) {
  const id=partyId ? partyId+':'+key : key;
  if (!propId(key) || !flagId(id) || !flagValue(value)) throw Error('Invalid adventure flag.');
  const flags=battle.flags ??= {};
  if (!Object.hasOwn(flags,id) && Object.keys(flags).length>=256) throw Error('Adventure flag limit reached.');
  flags[id]=value;
}
