import {adventurePropsFor,normalizedMapPoint,projectAdventureProp} from './adventure-projection.mjs';
import {validEncounterDraft} from './adventure-schema.mjs';
import {segKey} from './map-walls.mjs';
import {cleanPoint,moveVertex,samePoint,segmentEnds} from './wall-geometry.mjs';

export function sceneDraft(map,wallData) {
  const draft=wallData.encounterDraft;
  return draft && draft.scene===map.key && draft.module===map.module ? draft :
    {version:1,module:map.module,scene:map.key,candidates:[]};
}

export function encounterWallPins(map,wallData) {
  const pins=new Map();
  const props=[...adventurePropsFor(map,wallData),...sceneDraft(map,wallData).candidates.filter(prop=>!prop.placement.verified)];
  for (const prop of props) {
    if (prop.placement.kind!=='wall') continue;
    const wall=projectAdventureProp(prop,map,wallData)?.wall;
    if (wall && !pins.has(wall)) pins.set(wall,prop);
  }
  return pins;
}

export function moveEncounterVertex(map,wallData,from,to) {
  const next=structuredClone(wallData);
  const candidates=next.encounterDraft?.candidates;
  const movedPins=[];
  for (const [wall,prop] of encounterWallPins(map,wallData)) {
    const ends=segmentEnds(wall);
    if (!ends.some(end=>samePoint(end,from))) continue;
    const [a,b]=ends.map(end=>samePoint(end,from) ? cleanPoint(to) : end);
    // A secret door needs two distinct endpoints.
    if (samePoint(a,b)) return wallData;
    movedPins.push(prop.id);
    next.walls[wallData.walls.indexOf(wall)].adventurePropId=prop.id;
    const candidate=candidates?.find(entry=>entry.id===prop.id);
    if (candidate) {
      candidate.placement.from=normalizedMapPoint(map,a.x,a.y);
      candidate.placement.to=normalizedMapPoint(map,b.x,b.y);
    }
  }
  moveVertex(next,from,to);
  return movedPins.every(id=>next.walls.some(wall=>wall.adventurePropId===id)) ? next : wallData;
}

function secretDoorRules(form,old) {
  const optional=(key)=>String(form?.[key] ?? old?.[key] ?? '').trim() || undefined;
  return {name:optional('name') ?? 'Secret door',discoveryDC:Number(form?.discoveryDC ?? old?.discoveryDC ?? 15),
    discoverySkill:optional('discoverySkill') ?? 'perception',hint:optional('hint'),discoveryText:optional('discoveryText')};
}

export function editEncounterPin(map,wallData,{kind,point,segment,index,bucket,id,form}) {
  const next=structuredClone(wallData);
  const draft=sceneDraft(map,next);
  next.encounterDraft=draft;
  const old=draft.candidates.find(candidate=>candidate.id===id);
  if (kind==='trap') {
    const pin={kind:'point',verified:Boolean(form),point:point ?? old?.placement.point};
    const prop={id,kind,name:form?.name || old?.name || 'Trap',placement:pin};
    if (form) {
      prop.dc=Number(form.dc);
      prop.discoveryDC=Number(form.discoveryDC);
      prop.disarmDC=Number(form.disarmDC);
      const damage=String(form.damage ?? '').trim();
      const save=String(form.save ?? 'dex').trim() || 'dex';
      if (damage) prop.effects=[{save,onSave:'half',damage:[{formula:damage,type:form.type}]}];
      if (form.zoneDuration) {
        const difficult=(form.zoneDifficult ?? old?.zone?.difficult)===true || form.zoneDifficult==='true';
        prop.zone={
          radius:Number(form.zoneRadius),duration:Number(form.zoneDuration),
          ...(difficult ? {difficult:true} : {}),
          ...(old?.zone?.blocksVision!=null ? {blocksVision:old.zone.blocksVision} : {}),
          ...(old?.zone?.tint ? {tint:old.zone.tint} : {}),
          effects:[{save,onSave:'half',trigger:form.zoneTrigger || 'enter',
            damage:[{formula:String(form.zoneDamage || damage).trim(),type:form.type}]}],
        };
      }
    }
    draft.candidates=draft.candidates.filter(candidate=>candidate.id!==id);
    draft.candidates.push(prop);
  } else if (kind==='secretDoor' && !segment && old?.kind==='secretDoor') {
    Object.assign(old,secretDoorRules(form,old));
  } else {
    if (!segment || segment.blocksVision===false || segment.blocksMovement===false) throw Error('Choose a solid segment.');
    const from=normalizedMapPoint(map,segment.x1,segment.y1),to=normalizedMapPoint(map,segment.x2,segment.y2);
    const base={x1:segment.x1,y1:segment.y1,x2:segment.x2,y2:segment.y2};
    const atSamePin=candidate=>candidate.placement.kind==='wall' &&
      (candidate.id===segment.adventurePropId ||
      JSON.stringify(candidate.placement.from)===JSON.stringify(from) && JSON.stringify(candidate.placement.to)===JSON.stringify(to) ||
      JSON.stringify(candidate.placement.from)===JSON.stringify(to) && JSON.stringify(candidate.placement.to)===JSON.stringify(from));
    draft.candidates=draft.candidates.filter(candidate=>candidate.id!==id && !atSamePin(candidate));
    next[bucket].splice(index,1);
    const result=kind==='door' ? {...base,id,state:'closed',label:'Door'} :
      kind==='secretDoor' ? {...base,adventurePropId:id} : base;
    const dest=kind==='door' ? 'doors' : 'walls';
    next[dest] ??= [];
    if (!next[dest].some(entry=>segKey(entry)===segKey(base))) next[dest].push(result);
    if (kind==='secretDoor' || kind==='lockedDoor') {
      draft.candidates.push({id,kind,name:kind==='secretDoor' ? 'Secret door' : 'Locked door',
        placement:{kind:'wall',verified:true,from,to},...(kind==='secretDoor' ? secretDoorRules(form) : {})});
    }
  }
  if (!validEncounterDraft(draft)) throw Error('Check the pin, difficulty classes and damage formula.');
  return next;
}
