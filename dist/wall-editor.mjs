import {changeSceneLighting,sceneLighting} from './adventure-lighting.mjs';
import {editEncounterPin,encounterWallPins,moveEncounterVertex,sceneDraft} from './encounter-draft.mjs';
import {gridUnits,normalizedMapPoint,projectAdventureProp} from './adventure-projection.mjs';
import {validEncounterDraft} from './adventure-schema.mjs';
import {escape} from './format.mjs';
import {cleanPoint,samePoint,nearestVertex,nearestWall,splitWall,wallVertices,connectedSegments,segmentEnds,cellsBetweenDropChains} from './wall-geometry.mjs';
import {gridPosition} from './grid-view.mjs';
import {DROP_JUMP_OUTCOMES, isDropEdge, normalizeDropEdge, normalizeFloorBands} from './map-walls.mjs';

const PLACE_MODES = new Set(["draw", "drop", "door", "window"]);
const selectionKey = (entry) => entry.type + ":" + entry.index;

export function createWallEditor({state,commit,change}) {
  let mode='',anchor=null,hover=null,drag=null,preview=null,selections=[],busy=false,scope='',undo=[],redo=[];
  // Tap tracking: drawing and erasing place on pointerup (Chromium drops `click` after pointerdown.preventDefault).
  let press=null,tapHandled=false;
  let encounterTool='secretDoor',encounterId='',encounterMessage='',encounterFieldsDraft=null;
  let lightMessage='',lightDraft=null;
  let floorPaint={name:'Floor',groundFt:0,passUnder:false,erase:false};
  let floorStroke=null; // {before, cells:Set, erase}
  const data=()=>state().battle.wallData ?? state().map.wallData ?? {manual:true,walls:[],doors:[]};
  const clone=x=>structuredClone(x);
  function reset(){encounterId=encounterMessage=lightMessage='';encounterFieldsDraft=null;lightDraft=null;anchor=hover=drag=preview=press=null;selections=[];tapHandled=false;floorStroke=null;}
  function sync(){const s=state(),key=s.scope;if(scope!==key){scope=key;mode='';reset();undo=[];redo=[];}}
  function setMode(value){sync();mode=value;reset();change();}
  /** Re-arm the placement mode after Done without a full change cycle (safe during panel paint). */
  function ensureMode(value = "draw") {
    sync();
    if (!mode) { mode = value; reset(); }
  }
  function readFloorPaintForm(){
    const hosts=typeof document!=='undefined' ? [...document.querySelectorAll('.wall-floor-paint,.wall-floor-between')] : [];
    const host=hosts.find((node)=>node.querySelector?.('[data-wall-floor="name"]')) ?? hosts[0];
    if(!host) return floorPaint;
    const name=host.querySelector?.('[data-wall-floor="name"]')?.value;
    const ground=host.querySelector?.('[data-wall-floor="groundFt"]')?.value;
    const passUnder=host.querySelector?.('[data-wall-floor="passUnder"]')?.checked;
    const erase=host.querySelector?.('[data-wall-floor="erase"]')?.checked;
    floorPaint={
      name:String(name??floorPaint.name).trim().slice(0,40)||'Floor',
      groundFt:Number(ground),
      passUnder:Boolean(passUnder),
      erase:Boolean(erase),
    };
    return floorPaint;
  }
  function cellKeyFromEvent(e){
    const map=state().map;
    if(!map) return null;
    const p=position(e); if(!p) return null;
    const x=Math.floor(p.raw.x), y=Math.floor(p.raw.y);
    if(x<0 || y<0 || x>=map.cols || y>=map.rows) return null;
    return `${x}:${y}`;
  }
  function applyFloorStrokeCells(wallData, keys, {name,groundFt,passUnder,erase}){
    const bands=[...(wallData.floorBands??[])];
    const index=bands.findIndex((band)=>band.name===name);
    const existing=index>=0 ? bands[index] : null;
    const cellSet=new Set(existing?.cells??[]);
    for(const key of keys){
      if(erase) cellSet.delete(key);
      else cellSet.add(key);
    }
    if(!cellSet.size){
      wallData.floorBands=normalizeFloorBands(bands.filter((_,i)=>i!==index));
      if(!wallData.floorBands.length) delete wallData.floorBands;
      return;
    }
    const nextBand={
      id:existing?.id ?? (crypto.randomUUID?.() ?? `band-${Date.now()}`),
      name,
      groundFt:Number.isFinite(Number(groundFt)) ? Number(groundFt) : (existing?.groundFt ?? 0),
      cells:[...cellSet],
    };
    if(erase ? existing?.passUnder : passUnder) nextBand.passUnder=true;
    const merged=index>=0
      ? bands.map((band,i)=>i===index ? nextBand : band)
      : [...bands, nextBand];
    wallData.floorBands=normalizeFloorBands(merged);
    if(!wallData.floorBands.length) delete wallData.floorBands;
  }
  async function finishFloorStroke(){
    if(!floorStroke || busy){floorStroke=null;return;}
    const stroke=floorStroke; floorStroke=null;
    if(!stroke.cells.size){change();return;}
    const next=clone(stroke.before);
    applyFloorStrokeCells(next, stroke.cells, stroke);
    await save(next,true,stroke.before);
    change();
  }
  async function save(next,record=true,original){if(busy)return false;const before=clone(original??data());next.manual=true;busy=true;change();try {const ok=await commit(before,next);if(ok && record){undo.push({before,after:clone(next)});redo=[];}return ok;} finally {busy=false;change();}}
  function position(e){
    const {map,surface}=state();
    if(!map || !surface?.isConnected) return null;
    const p=gridPosition(map,surface,e),rect=surface.getBoundingClientRect();
    if(!rect.width || !rect.height) return null;
    const sx=rect.width/map.width*(map.cellWidth??map.size),sy=rect.height/map.height*(map.cellHeight??map.size);
    const raw=cleanPoint({x:Math.max(0,Math.min(map.cols,p.gx)),y:Math.max(0,Math.min(map.rows,p.gy))});
    const snap=e.altKey ? null : nearestVertex(data(),raw,sx,sy,12,drag?.from);
    return {point:snap??raw,snap,raw,sx,sy};
  }
  /** Only this editor's live #play-grid — play + Map Studio both listen on document. */
  function onGrid(e){
    const surface=state().surface;
    if(!surface?.isConnected) return false;
    // Toolbar / inspector / rail clicks are never map taps.
    if(e.target?.closest?.('.wall-editor-host,.wall-editor-bar,.map-studio-rail,.map-studio-inspector,.map-studio-top,.map-controls')) return false;
    const t=e.target;
    if(t===surface || surface.contains?.(t)) return true;
    // During a gesture the event target can leave the grid; hit-test by point.
    if(press || drag || e.type==='pointerup' || e.type==='pointermove'){
      const r=surface.getBoundingClientRect();
      return e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom;
    }
    return false;
  }
  function liveSelection(entry){
    const segment=data()[entry.type]?.[entry.index];
    if(!segment) return null;
    return {...entry,segment};
  }
  function refreshSelections(){
    selections=selections.map(liveSelection).filter(Boolean);
  }
  function toggleSelection(entry){
    const key=selectionKey(entry);
    const index=selections.findIndex((item)=>selectionKey(item)===key);
    if(index>=0) selections=selections.filter((_,i)=>i!==index);
    else selections=[...selections,entry];
  }
  function setSelection(entry,{additive=false}={}){
    if(!entry){
      if(!additive) selections=[];
      return;
    }
    if(additive) toggleSelection(entry);
    else selections=[entry];
  }
  function selectionAtVertex(vertex){
    const wallData=data();
    for(const type of ['walls','doors']){
      const segments=wallData[type] ?? [];
      const index=segments.findIndex(segment=>segmentEnds(segment).some(end=>samePoint(end,vertex)));
      if(index>=0) return {type,index,segment:segments[index],point:vertex};
    }
    return null;
  }
  function primarySelection(){
    refreshSelections();
    return selections.at(-1) ?? null;
  }
  function selectedDrops(){
    refreshSelections();
    return selections
      .filter((entry)=>entry.type==='walls')
      .map((entry)=>{
        const segment=data().walls?.[entry.index];
        return segment && isDropEdge(segment) ? {index:entry.index,segment} : null;
      })
      .filter(Boolean);
  }
  function segmentForMode(from, to) {
    if (mode === "door") {
      return { x1: from.x, y1: from.y, x2: to.x, y2: to.y, id: crypto.randomUUID(), state: "closed", label: "Door" };
    }
    if (mode === "window") {
      return {
        x1: from.x, y1: from.y, x2: to.x, y2: to.y,
        id: crypto.randomUUID(), state: "window", label: "Window",
        blocksVision: false, blocksMovement: true,
      };
    }
    const wall={ x1: from.x, y1: from.y, x2: to.x, y2: to.y };
    return mode === "drop" ? normalizeDropEdge(wall) : wall;
  }
  function readFields(selector,bar) {
    const panels=[bar?.querySelector?.(selector),...document.querySelectorAll(selector)].filter(Boolean);
    const panel=panels.find(node=>node.contains(document.activeElement)) ?? panels[0];
    if (!panel) return null;
    return Object.fromEntries([...panel.querySelectorAll('[data-encounter-field],[data-lighting-field]')].map(field=>
      [field.dataset.encounterField ?? field.dataset.lightingField,field.type==='checkbox' ? field.checked : field.value]));
  }
  function encounterForm(bar) {
    return readFields('.wall-encounter-inspector',bar) ?? (encounterFieldsDraft ? {...encounterFieldsDraft} : null);
  }
  async function editEncounter(point,verify=false,bar=null) {
    const map=state().map,wallData=data();
    const candidates=sceneDraft(map,wallData).candidates;
    const candidate=candidates.find(entry=>entry.id===encounterId);
    const id=(verify || encounterTool==='trap' ? encounterId : '') || 'pin-'+crypto.randomUUID().slice(0,12);
    try {
      if (!candidate && verify) return;
      const hit=point && encounterTool!=='trap' ? nearestWall(wallData,point.raw,point.sx,point.sy) : null;
      if (hit && encounterTool==='secretDoor') {
        const existing=candidates.find(entry=>entry.kind==='secretDoor' && projectAdventureProp(entry,map,wallData)?.wall===hit.segment);
        if (existing) {
          encounterId=existing.id;encounterFieldsDraft=null;encounterMessage='Edit the discovery rules for this secret door.';
          change();
          return;
        }
        const authored=encounterWallPins(map,wallData).get(hit.segment);
        if (authored) {
          encounterMessage=authored.name+' can be moved by dragging its endpoints in Edit.';
          change();
          return;
        }
      }
      const form=verify || encounterTool!=='trap' && !candidate ? encounterForm(bar) : null;
      const next=editEncounterPin(map,wallData,{
        kind:encounterTool,id,point:point ? normalizedMapPoint(map,point.raw.x,point.raw.y) : undefined,
        segment:hit?.segment,index:hit?.index,bucket:hit?.type,form,
      });
      encounterId=encounterTool==='wall' || encounterTool==='door' ? '' : id;
      encounterFieldsDraft=null;
      encounterMessage=encounterTool==='trap' && !verify ? 'Trap pin placed. Enter its rules, then verify it.' :
        encounterTool==='secretDoor' && !verify ? 'Secret door placed. Edit and save its discovery rules.' : 'Encounter placement saved.';
      await save(next);
    } catch (error) {
      encounterMessage=error.message;
      change();
    }
  }
  function lightingForm(bar) {
    const live=readFields('.wall-lighting-inspector',bar);
    return {...lightDraft,...live};
  }
  async function editLighting(action,point,bar=null) {
    const {map,battle}=state(),form=lightingForm(bar),lighting=sceneLighting(battle,map);
    const changes={mode:form.mode ?? lighting.mode,ambient:form.ambient ?? lighting.ambient};
    const sources=[...lighting.sources ?? []];
    if (action==='remove') sources.pop();
    if (point) sources.push({point:normalizedMapPoint(map,point.raw.x,point.raw.y),
      bright:Number(form.bright ?? 20),dim:Number(form.dim ?? 40)});
    const regions={...lighting.regions};
    if (form.region) {
      if (form.regionLight) regions[form.region]=form.regionLight;
      else delete regions[form.region];
    }
    try {
      const next=changeSceneLighting(battle,map,{...changes,regions,sources});
      lightMessage='Lighting saved for this scene.';
      lightDraft=null;
      await save(next);
    } catch (error) {lightMessage=error.message;change();}
  }
  async function placeAt(e){
    if(busy || !mode || mode==='edit' || mode==='floor')return;
    const p=position(e); if(!p)return;
    hover=p;
    if(mode==='encounters') return editEncounter(p);
    if(mode==='lighting') return editLighting('place',p);
    if(mode==='delete'){
      const found=nearestWall(data(),p.raw,p.sx,p.sy);
      if(found){const next=clone(data());next[found.type].splice(found.index,1);await save(next);}
      else change();
      return;
    }
    if(!PLACE_MODES.has(mode)) return;
    if(!anchor){anchor=p.point;change();return;}
    if(samePoint(anchor,p.point))return;
    const next=clone(data());
    const bucket = mode === "door" || mode === "window" ? "doors" : "walls";
    next[bucket] ??= [];
    next[bucket].push(segmentForMode(anchor, p.point));
    if(await save(next))anchor=p.snap?null:p.point;
    change();
  }
  function paintFloorCell(e){
    const key=cellKeyFromEvent(e);
    if(!key || !floorStroke) return false;
    if(floorStroke.cells.has(key)) return false;
    floorStroke.cells.add(key);
    const next=clone(floorStroke.before);
    applyFloorStrokeCells(next, floorStroke.cells, floorStroke);
    preview=next;
    change({hover:true});
    return true;
  }
  function updateVertexDrag(e,p){
    const threshold=e.pointerType==='touch' ? 8 : 4;
    if(!p || !drag.before && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<threshold) return;
    drag.before ??= clone(data());
    drag.to=p.point;
    preview=moveEncounterVertex(state().map,drag.before,drag.from,p.point);
  }
  document.addEventListener('pointerdown',e=>{sync();if(!mode || !onGrid(e) || e.button!==0)return;
    // Claim the gesture so the camera does not pan; do not preventDefault (that kills click in Chromium).
    e.stopImmediatePropagation();
    if(busy || drag)return;
    const p=position(e); if(!p)return;
    hover=p;tapHandled=false;
    if(mode==='edit'){
      e.preventDefault();
      const vertex=p.snap ?? nearestVertex(data(),p.raw,p.sx,p.sy);
      if(vertex && !e.shiftKey){
        drag={from:vertex,to:vertex,pointer:e.pointerId,x:e.clientX,y:e.clientY,before:null};
        change({hover:true});
        return;
      }
      setSelection(vertex ? selectionAtVertex(vertex) : nearestWall(data(),p.raw,p.sx,p.sy),{additive:e.shiftKey});
      change();
      return;
    }
    if(mode==='floor'){
      e.preventDefault();
      const form=readFloorPaintForm();
      floorStroke={before:clone(data()),cells:new Set(),erase:form.erase,name:form.name,groundFt:form.groundFt,passUnder:form.passUnder};
      paintFloorCell(e);
      press={pointer:e.pointerId,x:e.clientX,y:e.clientY,floor:true};
      return;
    }
    press={pointer:e.pointerId,x:e.clientX,y:e.clientY};
    change({hover:true});
  },true);
  document.addEventListener('pointermove',e=>{
    if(!mode || (!onGrid(e) && !drag && !press && !floorStroke))return;
    if(drag && e.pointerId!==drag.pointer)return;
    if(drag || floorStroke){e.preventDefault();e.stopImmediatePropagation();}
    const p=position(e);if(!p)return;hover=p;
    if(drag){updateVertexDrag(e,p);change({hover:true});}
    else if(floorStroke && press?.floor){paintFloorCell(e);}
    else change({hover:true});
  },true);
  document.addEventListener('pointerup',async e=>{
    if(drag && e.pointerId===drag.pointer){
      e.preventDefault();e.stopImmediatePropagation();
      updateVertexDrag(e,position(e));
      const next=preview,{before,from,to}=drag;
      drag=preview=null;
      if(!before) setSelection(selectionAtVertex(from));
      else if(next!==before && !samePoint(from,to)) await save(next,true,before);
      change();
      return;
    }
    if(floorStroke && press?.floor && e.pointerId===press.pointer){
      e.preventDefault();e.stopImmediatePropagation();
      press=null;tapHandled=true;preview=null;
      await finishFloorStroke();
      return;
    }
    if(!press || e.pointerId!==press.pointer)return;
    const moved=Math.hypot(e.clientX-press.x,e.clientY-press.y)>8;
    press=null;
    if(moved || !mode || mode==='edit' || mode==='floor'){change({hover:true});return;}
    // Place from the press coordinates even if pointerup retargeted off #play-grid.
    e.preventDefault();e.stopImmediatePropagation();
    tapHandled=true;
    await placeAt(e);
  },true);
  document.addEventListener('pointercancel',()=>{
    if(floorStroke){preview=null;void finishFloorStroke();return;}
    drag=preview=press=null;change();
  },true);
  document.addEventListener('input',e=>{
    const field=e.target;
    if (field?.matches?.('[data-encounter-field]')) {
      const key=field.dataset.encounterField,value=field.type==='checkbox' ? field.checked : field.value;
      encounterFieldsDraft={...encounterFieldsDraft,[key]:value};
      for (const copy of document.querySelectorAll(`[data-encounter-field="${key}"]`)) {
        if (copy===field) continue;
        if (copy.type==='checkbox') copy.checked=Boolean(value);
        else copy.value=value;
      }
      return;
    }
    if (field?.matches?.('[data-lighting-field]')) {
      const key=field.dataset.lightingField,value=field.value;
      lightDraft={...lightDraft,[key]:value};
      for (const copy of document.querySelectorAll(`[data-lighting-field="${key}"]`)) {
        if (copy!==field) copy.value=value;
      }
      return;
    }
    if(!field?.closest?.('[data-wall-floor]')) return;
    if(mode==='floor' || field.closest?.('.wall-floor-between')) readFloorPaintForm();
  },true);
  document.addEventListener('change',async event=>{
    const field=event.target;
    if (mode==='lighting' && field?.matches?.('[data-lighting-field]')) {
      const key=field.dataset.lightingField,value=field.value;
      lightDraft={...lightDraft,[key]:value};
      if (key==='region') {
        const {map,battle}=state(),lighting=sceneLighting(battle,map);
        lightDraft.regionLight=value ? (lighting.regions?.[value] ?? '') : '';
        for (const copy of document.querySelectorAll('[data-lighting-field="regionLight"]')) copy.value=lightDraft.regionLight;
      }
      for (const copy of document.querySelectorAll(`[data-lighting-field="${key}"]`)) {
        if (copy!==field) copy.value=value;
      }
      return;
    }
    if (mode!=='encounters') return;
    if (field?.matches?.('[data-encounter-field]')) {
      const key=field.dataset.encounterField,value=field.type==='checkbox' ? field.checked : field.value;
      encounterFieldsDraft={...encounterFieldsDraft,[key]:value};
      for (const copy of document.querySelectorAll(`[data-encounter-field="${key}"]`)) {
        if (copy===field) continue;
        if (copy.type==='checkbox') copy.checked=Boolean(value);
        else copy.value=value;
      }
      return;
    }
    if (field.matches?.('[data-encounter-select]')) {
      encounterId=field.value;
      encounterFieldsDraft=null;
      const selected=sceneDraft(state().map,data()).candidates.find(entry=>entry.id===encounterId);
      if (selected) encounterTool=selected.kind;
      encounterMessage='';
      change();
    }
    if (field.matches?.('[data-encounter-import]') && field.files?.[0]) {
      try {
        if (field.files[0].size>256000) throw Error('The draft is too large.');
        const draft=JSON.parse(await field.files[0].text());
        const {map}=state();
        if (!validEncounterDraft(draft) || draft.scene!==map.key || draft.module!==map.module) {
          throw Error('Choose a valid draft for this map.');
        }
        const current=structuredClone(sceneDraft(map,data()));
        const ids=new Set(current.candidates.map(candidate=>candidate.id));
        current.candidates=[...current.candidates,...draft.candidates.filter(candidate=>!ids.has(candidate.id))];
        if (!validEncounterDraft(current)) throw Error('This map has too many encounter pins.');
        encounterMessage='Draft imported. Check candidate placements on the map before verifying.';
        await save({...data(),encounterDraft:current});
      } catch (error) {
        encounterMessage=error.message;
        change();
      }
    }
  },true);
  document.addEventListener('click',async e=>{if(!mode || !onGrid(e))return;e.preventDefault();e.stopImmediatePropagation();if(busy || mode==='edit' || mode==='floor' || tapHandled){tapHandled=false;return;}await placeAt(e);},true);
  document.addEventListener('dblclick',e=>{if(mode && onGrid(e)){e.preventDefault();e.stopImmediatePropagation();anchor=null;change();}},true);
  document.addEventListener('contextmenu',e=>{if(mode && onGrid(e)){e.preventDefault();anchor=null;drag=preview=press=null;change();}},true);
  document.addEventListener('keydown',e=>{
    if(!mode || !state().surface?.isConnected || e.isComposing || e.target.closest?.('input,select,textarea,[contenteditable]:not([contenteditable=false])'))return;
    if(e.metaKey || e.ctrlKey || e.altKey)return;
    const shortcut=mode==='edit' && e.key.toLowerCase()==='c' ? 'select-connected' :
      ['Delete','Backspace'].includes(e.key) ? 'delete' : null;
    if(shortcut){
      if(!selections.length || busy || drag)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat) return action(shortcut);
      return;
    }
    if(e.key==='Escape' || e.key==='Enter' && onGrid(e)){
      e.preventDefault();e.stopImmediatePropagation();
      anchor=null;drag=preview=press=null;
      if(mode==='edit')selections=[];
      change();
    }else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key))e.stopImmediatePropagation();
  },true);
  async function action(name,bar=null){
    if(busy)return;
    if (name==='secret-door') {encounterTool='secretDoor';setMode('encounters');return;}
    if (name.startsWith('enc-kind-')) {
      encounterTool=name.slice(9);encounterId='';encounterFieldsDraft=null;encounterMessage='';change();return;
    }
    if (name==='lighting-save' || name==='lighting-remove') return editLighting(name==='lighting-remove' ? 'remove' : 'save',null,bar);
    if (name==='enc-verify') return editEncounter(null,true,bar);
    if (name==='enc-remove') {
      const next=clone(data());
      next.encounterDraft=sceneDraft(state().map,next);
      next.encounterDraft.candidates=next.encounterDraft.candidates.filter(candidate=>candidate.id!==encounterId);
      for (const wall of next.walls ?? []) if (wall.adventurePropId===encounterId) delete wall.adventurePropId;
      encounterId='';encounterFieldsDraft=null;
      return save(next);
    }
    if(PLACE_MODES.has(name) || ['edit','delete-mode','floor','encounters','lighting'].includes(name)){
      setMode(name==='delete-mode'?'delete':name);
      return;
    }
    if(name==='done'){setMode('');return;}
    if(name==='finish'){anchor=null;change();return;}
    refreshSelections();
    if(name==='select-connected'){
      if(!selections.length)return;
      selections=connectedSegments(data(),selections);
      change();
      return;
    }
    if(name==='floor-between'){
      const hosts=typeof document!=='undefined' ? [...document.querySelectorAll('.wall-drop-inspector')] : [];
      const host=hosts.find((node)=>node.querySelector?.('[data-wall-floor="name"]')) ?? hosts[0];
      const nameInput=host?.querySelector?.('[data-wall-floor="name"]');
      const groundInput=host?.querySelector?.('[data-wall-floor="groundFt"]');
      const passUnder=host?.querySelector?.('[data-wall-floor="passUnder"]')?.checked;
      await applyFloorBetween({name:nameInput?.value,groundFt:groundInput?.value,passUnder});
      change();
      return;
    }
    if(name==='clear-selection'){
      selections=[];
      change();
      return;
    }
    if(name==='split'){
      const selection=primarySelection();
      if(!canSplitSelection(selection))return;
      const next=clone(data());splitWall(next,selection);selections=[];await save(next);
      return;
    }
    if(name==='delete' && selections.length){
      const next=clone(data());
      const remove=new Map();
      for(const entry of selections){
        const list=remove.get(entry.type) ?? new Set();
        list.add(entry.index);
        remove.set(entry.type,list);
      }
      for(const [type,indexes] of remove){
        next[type]=(next[type]??[]).filter((_,index)=>!indexes.has(index));
      }
      selections=[];
      await save(next);
      return;
    }
    if(name==='undo' || name==='redo'){
      const from=name==='undo'?undo:redo,to=name==='undo'?redo:undo,item=from.at(-1);
      if(!item)return;
      const expected=name==='undo'?item.after:item.before;
      if(JSON.stringify(data())!==JSON.stringify(expected)){undo=[];redo=[];change();return;}
      if(await save(clone(name==='undo'?item.before:item.after),false)){from.pop();to.push(item);anchor=null;selections=[];change();}
    }
  }
  async function patchSelectedDrop(patch){
    const drops=selectedDrops();
    if(!drops.length || busy) return false;
    const next=clone(data());
    for(const drop of drops) next.walls[drop.index]=normalizeDropEdge(next.walls[drop.index],patch);
    const ok=await save(next);
    if(ok) refreshSelections();
    return ok;
  }
  async function applyFloorBetween({name,groundFt,passUnder}={}){
    const drops=selectedDrops();
    if(drops.length<2 || busy) return false;
    const map=state().map;
    const cells=cellsBetweenDropChains(map,drops.map((drop)=>({segment:drop.segment,type:'walls',index:drop.index})));
    if(!cells.length) return false;
    const next=clone(data());
    const band={
      id:crypto.randomUUID?.() ?? `band-${Date.now()}`,
      name:String(name||'Floor').trim().slice(0,40)||'Floor',
      groundFt:Number(groundFt),
      cells,
      ...(passUnder ? {passUnder:true} : {}),
    };
    next.floorBands=normalizeFloorBands([...(next.floorBands??[]).filter((entry)=>entry.name!==band.name),band]);
    return save(next);
  }
  function hint(){
    if(busy) return 'Saving walls…';
    if(mode==='edit') {
      if(selections.length) return `${selections.length} selected · C selects connected · Delete or Backspace deletes · Esc clears.`;
      return 'Drag an endpoint to move a wall or door. Shift-click to select multiple segments.';
    }
    if(mode==='lighting') return 'Select Authored lighting to apply light levels. Click the map to place a light.';
    if(mode==='encounters') return encounterTool==='secretDoor' ? 'Click a wall or door to make it secret. Draw a door across a gap first.' : 'Choose a segment for a door, or place a trap pin on the map.';
    if(mode==='floor') return 'Paint floor cells by dragging. Set name / altitude first. Erase removes cells from that named band. Pass under = bridge deck.';
    if(mode==='delete') return 'Click a segment to erase it.';
    if(mode==='door') return 'Door: click two points. Closed door blocks vision and movement (click in play to open/close).';
    if(mode==='window') return 'Window: click two points. See-through, but blocks movement.';
    if(mode==='drop') return 'Drop edge: click points along the ledge. Blocks walking while preserving sight. Set jump outcome after selecting the edge in Edit.';
    return 'Wall: click two points. Escape / right-click finishes. Snap: nearby vertices; Alt bypasses. Middle-drag to pan.';
  }
  function floorPaintInspector(){
    if(mode!=='floor') return '';
    const form=floorPaint;
    return `<div class="wall-floor-paint" role="group" aria-label="Paint floor area">
      <strong>Paint floor area</strong>
      <label>Name<input data-wall-floor="name" type="text" maxlength="40" value="${form.name.replace(/"/g,'&quot;')}"${busy?' disabled':''}></label>
      <label>Ground altitude (ft)<input data-wall-floor="groundFt" type="number" min="-10000" max="10000" step="5" value="${Number.isFinite(form.groundFt)?form.groundFt:0}"${busy?' disabled':''}></label>
      <label class="builder-check"><input data-wall-floor="passUnder" type="checkbox"${form.passUnder?' checked':''}${busy?' disabled':''}> Pass under (bridge / walkway)</label>
      <label class="builder-check"><input data-wall-floor="erase" type="checkbox"${form.erase?' checked':''}${busy?' disabled':''}> Erase cells</label>
      <p class="map-studio-hint">Drag across squares to paint. Same name updates that band. Use Pass under for bridge decks you can walk beneath.</p>
    </div>`;
  }
  function dropInspector(){
    const drops=selectedDrops();
    if(!drops.length) return '';
    const onJumps=new Set(drops.map((drop)=>drop.segment.onJump ?? 'fall'));
    const fallValues=new Set(drops.map((drop)=>Number.isFinite(Number(drop.segment.fallFt)) ? Number(drop.segment.fallFt) : 10));
    const landValues=new Set(drops.map((drop)=>Number.isFinite(Number(drop.segment.landAltitudeFt)) ? Number(drop.segment.landAltitudeFt) : ''));
    const onJump=onJumps.size===1 ? [...onJumps][0] : '';
    const fallFt=fallValues.size===1 ? [...fallValues][0] : '';
    const landAltitudeFt=landValues.size===1 ? [...landValues][0] : '';
    const labels={fall:'Fall (take falling damage)',block:'Block jump (cannot cross)',cross:'Cross safely (no fall)'};
    const title=drops.length===1 ? 'If jumped past' : `If jumped past · ${drops.length} drop edges`;
    const showLand=onJump==='fall' || onJump==='cross' || onJump==='';
    const between=drops.length>=2;
    return `<div class="wall-drop-inspector" role="group" aria-label="Drop edge jump outcome">
      <strong>${title}</strong>
      <label>Outcome
        <select data-wall-drop="onJump"${busy?' disabled':''}>
          ${onJump?'':`<option value="" selected>Mixed…</option>`}
          ${DROP_JUMP_OUTCOMES.map(value=>`<option value="${value}"${value===onJump?' selected':''}>${labels[value]}</option>`).join('')}
        </select>
      </label>
      <label${onJump==='fall' || onJump===''?'':' hidden'}>Fall height (ft)
        <input data-wall-drop="fallFt" type="number" min="0" max="10000" step="5" value="${fallFt}" placeholder="${onJump===''?'mixed':''}"${busy?' disabled':''}>
      </label>
      <label${showLand?'':' hidden'}>Land altitude (ft)
        <input data-wall-drop="landAltitudeFt" type="number" min="-10000" max="10000" step="5" value="${landAltitudeFt}" placeholder="blank = no change"${busy?' disabled':''}>
      </label>
      <p class="map-studio-hint">Walking still stops at these edges. Jump uses this outcome; land altitude is where the creature stands after crossing (e.g. rim at 0 after a 25 ft fall).</p>
      ${between ? `<div class="wall-floor-between" role="group" aria-label="Floor between drop edges">
        <strong>Floor between edges</strong>
        <label>Name<input data-wall-floor="name" type="text" maxlength="40" value="First floor"${busy?' disabled':''}></label>
        <label>Ground altitude (ft)<input data-wall-floor="groundFt" type="number" min="-10000" max="10000" step="5" value="0"${busy?' disabled':''}></label>
        <label class="builder-check"><input data-wall-floor="passUnder" type="checkbox"${busy?' disabled':''}> Pass under (bridge / walkway)</label>
        <button type="button" data-wall-editor="floor-between"${busy?' disabled':''}>Mark floor between</button>
        <p class="map-studio-hint">Fills cells between the selected drop chains. Solid bands raise the floor for everyone; Pass under keeps a lower walkway beneath a deck you reach by walking from matching height, jump, or flight.</p>
      </div>` : ''}
    </div>`;
  }
  function encounterInspector(button) {
    if (mode!=='encounters') return '';
    const draft=sceneDraft(state().map,data());
    const chosen=draft.candidates.find(entry=>entry.id===encounterId);
    const effect=chosen?.effects?.[0],damage=effect?.damage?.[0];
    const zoneEffect=chosen?.zone?.effects?.[0],zoneDamage=zoneEffect?.damage?.[0];
    const f=encounterFieldsDraft ?? {};
    const val=(key,fallback)=>Object.hasOwn(f,key) ? f[key] : fallback;
    const control=(name,label,value,type='text')=>`<label>${label}<input data-encounter-field="${name}" type="${type}" value="${escape(String(val(name,value)))}"></label>`;
    const difficult=Boolean(val('zoneDifficult',chosen?.zone?.difficult ?? false));
    const trigger=val('zoneTrigger',zoneEffect?.trigger ?? 'enter');
    return `<div class="wall-encounter-inspector" role="group" aria-label="Encounter pins">
      <div>${[['wall','Wall'],['door','Door'],['secretDoor','Secret door'],['lockedDoor','Locked door'],['trap','Trap']].map(([kind,label])=>
        button('enc-kind-'+kind,label,false,encounterTool===kind)).join('')}</div>
      <label>Import draft<input type="file" data-encounter-import accept=".json,application/json"></label>
      <label>Candidate <select data-encounter-select><option value="">New pin</option>
        ${draft.candidates.map(entry=>`<option value="${entry.id}"${entry===chosen?' selected':''}>${escape(entry.name)}
          · ${entry.placement.verified?'Verified':'Draft'}</option>`).join('')}</select></label>
      ${encounterTool==='secretDoor' ? `<div class="wall-encounter-fields wall-secret-fields">
        ${control('name','Door name',chosen?.name ?? 'Secret door')}
        <label>Discovery check<select data-encounter-field="discoverySkill">${[['perception','Perception'],['investigation','Investigation'],['arcana','Arcana']].map(([id,label])=>
          `<option value="${id}"${val('discoverySkill',chosen?.discoverySkill ?? 'perception')===id ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
        <label>Discovery DC<input type="number" min="1" max="40" data-encounter-field="discoveryDC" value="${escape(String(val('discoveryDC',chosen?.discoveryDC ?? 15)))}"></label>
        <label>Nearby hint<textarea data-encounter-field="hint" maxlength="800" rows="2">${escape(val('hint',chosen?.hint ?? ''))}</textarea></label>
        <label>Discovery message<textarea data-encounter-field="discoveryText" maxlength="800" rows="2">${escape(val('discoveryText',chosen?.discoveryText ?? ''))}</textarea></label>
        ${chosen ? button('enc-verify','Save discovery rules') : ''}</div>` : ''}
      ${encounterTool==='trap' && chosen ? `<div class="wall-encounter-fields">
        ${control('name','Trap name',chosen.name)}${control('dc','Save DC',chosen.dc ?? 13,'number')}
        ${control('discoveryDC','Discovery DC',chosen.discoveryDC ?? 13,'number')}
        ${control('disarmDC','Disarm DC',chosen.disarmDC ?? 13,'number')}
        ${control('save','Saving throw',effect?.save ?? zoneEffect?.save ?? 'dex')}${control('damage','Damage dice',damage?.formula ?? '')}
        ${control('type','Damage type',damage?.type ?? zoneDamage?.type ?? '')}
        ${control('zoneDuration','Zone duration in seconds',chosen.zone?.duration ?? '', 'number')}
        ${control('zoneRadius','Zone radius in feet',chosen.zone?.radius ?? 5, 'number')}
        ${control('zoneDamage','Zone damage dice',zoneDamage?.formula ?? '')}
        <label>Zone triggers<select data-encounter-field="zoneTrigger">${[['enter','On entry'],['start','Start of turn'],['end','End of turn'],['step','Each step']].map(([id,label])=>
          `<option value="${id}"${trigger===id?' selected':''}>${label}</option>`).join('')}</select></label>
        <label class="builder-check"><input type="checkbox" data-encounter-field="zoneDifficult"${difficult?' checked':''}> Difficult terrain</label></div>${button('enc-verify','Verify trap')}` : ''}
      ${chosen ? button('enc-remove','Remove pin') : ''}
      <small aria-live="polite">${escape(encounterMessage || (draft.candidates.length && draft.candidates.every(entry=>entry.placement.verified) ? "All encounter pins verified." : ""))}</small>
    </div>`;
  }
  function lightingInspector(button) {
    if (mode!=='lighting') return '';
    const {map,battle}=state(),lighting=sceneLighting(battle,map);
    const draft=lightDraft ?? {};
    const cur=(key,fallback)=>Object.hasOwn(draft,key) ? draft[key] : fallback;
    const levels=[['bright','Bright'],['dim','Dim'],['dark','Dark']];
    const options=(list,selected)=>list.map(([id,label])=>
      `<option value="${escape(id)}"${id===selected?' selected':''}>${escape(label)}</option>`).join('');
    const regions=(map.regions ?? []).map(region=>{
      const id=region.key ?? region.id;
      const existing=lighting.regions?.[id];
      return [id,(region.entry?.name ?? id)+(existing ? ' · '+existing : '')];
    });
    const selectedRegion=cur('region','');
    const regionLevel=Object.hasOwn(draft,'regionLight') ? draft.regionLight : (selectedRegion ? (lighting.regions?.[selectedRegion] ?? '') : '');
    return `<div class="wall-lighting-inspector wall-encounter-fields" role="group" aria-label="Scene lighting">
      <label>Mode<select data-lighting-field="mode">${options([['legacy','Legacy'],['authored','Authored']],cur('mode',lighting.mode))}</select></label>
      <label>Ambient light<select data-lighting-field="ambient">${options(levels,cur('ambient',lighting.ambient))}</select></label>
      <label>Map area<select data-lighting-field="region">${options([['','Choose an area'],...regions],selectedRegion)}</select></label>
      <label>Area light<select data-lighting-field="regionLight">${options([['','Use ambient'],...levels],regionLevel)}</select></label>
      <label>Bright radius (ft)<input type="number" min="0" max="120" data-lighting-field="bright" value="${escape(String(cur('bright',20)))}"></label>
      <label>Dim radius (ft)<input type="number" min="5" max="180" data-lighting-field="dim" value="${escape(String(cur('dim',40)))}"></label>
      ${button('lighting-save','Save lighting')}${button('lighting-remove','Remove last light',!lighting.sources?.length)}
      <small aria-live="polite">${escape(lightMessage || `${lighting.sources?.length ?? 0} placed light${lighting.sources?.length===1?'':'s'}`)}</small>
    </div>`;
  }
  function canSplitSelection(selection) {
    return selections.length===1 && Boolean(selection?.point) &&
      !segmentEnds(selection.segment).some(end=>samePoint(end,selection.point)) &&
      !encounterWallPins(state().map,data()).has(selection.segment);
  }
  function toolbar(){
    sync();
    refreshSelections();
    if(!mode)return '';
    const shortcuts={'select-connected':'C',delete:'Delete Backspace'};
    const button=(name,label,disabled=false,pressed)=>`<button type="button" data-wall-editor="${name}" ${disabled||busy?'disabled':''} aria-pressed="${pressed ?? (mode===(name==='delete-mode'?'delete':name))}"${shortcuts[name] ? ` aria-keyshortcuts="${shortcuts[name]}"` : ''}>${label}</button>`;
    const hasSelection=selections.length>0;
    const canSplit=canSplitSelection(primarySelection());
    return `<div class="wall-editor-bar" role="toolbar" aria-label="Wall editor"><strong>Walls &amp; edges</strong><div>${button('draw','Wall')}${button('drop','Drop edge')}${button('door','Door')}${button('secret-door','Secret door',false,mode==='encounters' && encounterTool==='secretDoor')}${button('window','Window')}${button('floor','Floor area')}${button('edit','Edit')}${button('encounters','Encounters')}${button('lighting','Lighting')}${button('delete-mode','Erase')}${button('finish','Finish chain',!anchor||mode==='floor')}${button('select-connected','Select connected',!hasSelection)}${button('clear-selection','Clear selection',!hasSelection)}${button('split','Add vertex',!canSplit)}${button('delete','Delete selected',!hasSelection)}${button('undo','Undo',!undo.length)}${button('redo','Redo',!redo.length)}${button('done','Done')}</div><small>${hint()}</small>${floorPaintInspector()}${dropInspector()}${encounterInspector(button)}${lightingInspector(button)}</div>`;
  }
  function strokeForDoor(door){
    if(door.state==='window') return '#7ec8e3';
    if(door.state==='secret') return '#b347d9';
    if(door.state==='open') return '#c4a35a88';
    return '#f5b54c';
  }
  function draw(c,map,scaleX,scaleY){
    if(!mode)return;
    refreshSelections();
    const cw=map.cellWidth??map.size,ch=map.cellHeight??map.size,ox=map.offsetX??0,oy=map.offsetY??0;
    const p=v=>[ox+v.x*cw,oy+v.y*ch];
    c.save();
    const wallData=preview??data();
    if (mode==='lighting') for (const light of sceneLighting(state().battle,map).sources ?? []) {
      const [px,py]=p(gridUnits(map,light.point));
      c.fillStyle='#ffe598';c.beginPath();c.arc(px,py,6/scaleX,0,Math.PI*2);c.fill();
    }
    if (mode==='encounters') for (const entry of sceneDraft(map,wallData).candidates) {
      const pin=entry.placement,point=pin.point ?? pin.from.map((value,i)=>(value+pin.to[i])/2);
      const [px,py]=p(gridUnits(map,point)),r=7/scaleX;
      c.fillStyle=entry.id===encounterId ? '#ffe5a2' : pin.verified ? '#75e2df' : '#f5b54c';
      c.strokeStyle='#172a22';
      c.lineWidth=2/scaleX;
      c.beginPath();c.arc(px,py,r,0,Math.PI*2);c.fill();c.stroke();
    }
    for(const band of wallData.floorBands??[]){
      c.fillStyle=band.passUnder ? 'rgba(120,180,255,0.28)' : 'rgba(255,200,80,0.28)';
      for(const key of band.cells??[]){
        const [cx,cy]=key.split(':').map(Number);
        if(!Number.isInteger(cx) || !Number.isInteger(cy)) continue;
        c.fillRect(ox+cx*cw, oy+cy*ch, cw, ch);
      }
    }
    c.lineWidth=3/scaleX;
    const pins=encounterWallPins(map,wallData);
    for(const s of wallData.walls??[]){
      const transparent=s.blocksVision===false;
      c.strokeStyle=pins.has(s)?'#b347d9':transparent?'#e4a5f1':'#75e2df';
      if(transparent) c.setLineDash([6/scaleX,4/scaleX]);
      c.beginPath();c.moveTo(...p({x:s.x1,y:s.y1}));c.lineTo(...p({x:s.x2,y:s.y2}));c.stroke();
      if(transparent) c.setLineDash([]);
    }
    for(const s of wallData.doors??[]){
      c.strokeStyle=strokeForDoor(s);
      if(s.state==='window') c.setLineDash([6/scaleX,4/scaleX]);
      c.beginPath();c.moveTo(...p({x:s.x1,y:s.y1}));c.lineTo(...p({x:s.x2,y:s.y2}));c.stroke();
      c.setLineDash([]);
    }
    if(anchor&&hover){
      c.strokeStyle=mode==='drop'?'#e4a5f1':mode==='window'?'#7ec8e3':mode==='door'?'#f5b54c':'#fff3a0';
      c.setLineDash([6/scaleX,4/scaleX]);
      c.beginPath();c.moveTo(...p(anchor));c.lineTo(...p(hover.point));c.stroke();
      c.setLineDash([]);
    }
    for(const v of wallVertices(wallData)){
      c.beginPath();c.ellipse(...p(v),5/scaleX,5/scaleY,0,0,Math.PI*2);
      c.fillStyle='#10292b';c.fill();c.strokeStyle='#a5ffed';c.stroke();
    }
    if(hover?.snap){
      c.beginPath();c.ellipse(...p(hover.snap),9/scaleX,9/scaleY,0,0,Math.PI*2);
      c.strokeStyle='#fff3a0';c.stroke();
    }
    if(selections.length){
      c.strokeStyle='#fff3a0';c.lineWidth=5/scaleX;
      for(const entry of selections){
        const s=entry.segment;
        c.beginPath();
        c.moveTo(...p({x:s.x1,y:s.y1}));
        c.lineTo(...p({x:s.x2,y:s.y2}));
        c.stroke();
      }
      for(const {point,segment} of selections){
        if(!point || !segmentEnds(segment).some(end=>samePoint(end,point))) continue;
        c.beginPath();c.ellipse(...p(point),5/scaleX,5/scaleY,0,0,Math.PI*2);
        c.fillStyle='#fff3a0';c.fill();
      }
    }
    c.restore();
  }
  return {
    replace:next=>{sync();return save(next);},
    setMode,ensureMode,action,toolbar,draw,patchSelectedDrop,applyFloorBetween,
    get selection(){sync();return primarySelection();},
    get selections(){sync();refreshSelections();return selections.slice();},
    get selectedDrop(){sync();return selectedDrops()[0] ?? null;},
    get active(){sync();return Boolean(mode);},
  };
}
