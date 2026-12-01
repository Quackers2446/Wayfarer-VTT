import {cleanPoint,samePoint,nearestVertex,nearestWall,moveVertex,splitWall,wallVertices,connectedSegments,segmentEnds,cellsBetweenDropChains} from './wall-geometry.mjs';
import {gridPosition} from './grid-view.mjs';
<<<<<<< Updated upstream
export function createWallEditor({state,commit,change}) {
  let mode='',anchor=null,hover=null,drag=null,preview=null,selection=null,busy=false,scope='',undo=[],redo=[];
  const data=()=>state().battle.wallData ?? state().map.wallData ?? {manual:true,walls:[],doors:[]};
  const clone=x=>structuredClone(x);
  function reset(){anchor=hover=drag=preview=selection=null;}
  function sync(){const s=state(),key=s.scope;if(scope!==key){scope=key;mode='';reset();undo=[];redo=[];}}
  function setMode(value){sync();mode=value;reset();change();}
  async function save(next,record=true,original){if(busy)return false;const before=clone(original??data());next.manual=true;busy=true;change();try {const ok=await commit(before,next);if(ok && record){undo.push({before,after:clone(next)});redo=[];}return ok;} finally {busy=false;change();}}
  function position(e){const {map,surface}=state(),p=gridPosition(map,surface,e),rect=surface.getBoundingClientRect();const sx=rect.width/map.width*(map.cellWidth??map.size),sy=rect.height/map.height*(map.cellHeight??map.size);const raw=cleanPoint({x:Math.max(0,Math.min(map.cols,p.gx)),y:Math.max(0,Math.min(map.rows,p.gy))});const snap=e.altKey ? null : nearestVertex(data(),raw,sx,sy,12,drag?.from);return {point:snap??raw,snap,raw,sx,sy};}
  const onGrid=e=>e.target?.id==='play-grid';
  document.addEventListener('pointerdown',e=>{sync();if(!mode || !onGrid(e) || e.button!==0)return;e.preventDefault();e.stopImmediatePropagation();if(busy)return;const p=position(e);hover=p;
    if(mode==='edit'){const vertex=nearestVertex(data(),p.raw,p.sx,p.sy);if(vertex){drag={from:vertex,to:vertex,pointer:e.pointerId,before:clone(data())};preview=clone(data());}else selection=nearestWall(data(),p.raw,p.sx,p.sy);change();}
  },true);
  document.addEventListener('pointermove',e=>{if(!mode || (!onGrid(e) && !drag))return;if(drag){e.preventDefault();e.stopImmediatePropagation();}const p=position(e);hover=p;if(drag){drag.to=p.point;preview=moveVertex(clone(drag.before),drag.from,p.point);}change();},true);
  document.addEventListener('pointerup',async e=>{if(!drag || e.pointerId!==drag.pointer)return;e.preventDefault();e.stopImmediatePropagation();const next=preview,before=drag.before,changed=!samePoint(drag.from,drag.to);drag=preview=null;if(changed)await save(next,true,before);change();},true);
  document.addEventListener('pointercancel',()=>{drag=preview=null;change();},true);
  document.addEventListener('click',async e=>{if(!mode || !onGrid(e))return;e.preventDefault();e.stopImmediatePropagation();if(busy || mode==='edit')return;const p=position(e);
    if(mode==='delete'){const found=nearestWall(data(),p.raw,p.sx,p.sy);if(found){const next=clone(data());next[found.type].splice(found.index,1);await save(next);}return;}
    if(!anchor){anchor=p.point;change();return;}
    if(samePoint(anchor,p.point))return;const next=clone(data()),type=mode==='door'?'doors':'walls';next[type]??=[];next[type].push({x1:anchor.x,y1:anchor.y,x2:p.point.x,y2:p.point.y,...(type==='doors'?{id:crypto.randomUUID(),state:'closed'}:{})});if(await save(next))anchor=p.snap?null:p.point;change();
  },true);
  document.addEventListener('dblclick',e=>{if(mode && onGrid(e)){e.preventDefault();e.stopImmediatePropagation();anchor=null;change();}},true);
  document.addEventListener('contextmenu',e=>{if(mode && onGrid(e)){e.preventDefault();anchor=null;drag=preview=null;change();}},true);
  document.addEventListener('keydown',e=>{if(!mode || e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;if(['Escape','Enter','Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Delete' || e.key==='Backspace')void action('delete');else {anchor=null;drag=preview=null;change();}}else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)){e.stopImmediatePropagation();}},true);
  async function action(name){if(busy)return;if(['draw','edit','door','delete-mode'].includes(name)){setMode(name==='delete-mode'?'delete':name);return;}if(name==='done'){setMode('');return;}if(name==='finish'){anchor=null;change();return;}if(selection && JSON.stringify(data()[selection.type]?.[selection.index])!==JSON.stringify(selection.segment)){selection=null;change();return;}if(name==='split' && selection){const next=clone(data());splitWall(next,selection);selection=null;await save(next);}if(name==='delete' && selection){const next=clone(data());next[selection.type].splice(selection.index,1);selection=null;await save(next);}if(name==='undo' || name==='redo'){const from=name==='undo'?undo:redo,to=name==='undo'?redo:undo,item=from.at(-1);if(!item)return;const expected=name==='undo'?item.after:item.before;if(JSON.stringify(data())!==JSON.stringify(expected)){undo=[];redo=[];change();return;}if(await save(clone(name==='undo'?item.before:item.after),false)){from.pop();to.push(item);anchor=null;change();}}}
  function toolbar(){sync();if(!mode)return '';const button=(name,label,disabled=false)=>`<button type="button" data-wall-editor="${name}" ${disabled||busy?'disabled':''} aria-pressed="${mode===(name==='delete-mode'?'delete':name)}">${label}</button>`;return `<div class="wall-editor-bar" role="toolbar" aria-label="Wall editor"><strong>Walls · map revealed only for you</strong><div>${button('draw','Draw')}${button('edit','Edit')}${button('door','Door')}${button('delete-mode','Erase')}${button('finish','Finish chain',!anchor)}${button('split','Add vertex',!selection)}${button('delete','Delete selected',!selection)}${button('undo','Undo',!undo.length)}${button('redo','Redo',!redo.length)}${button('done','Done')}</div><small>${busy?'Saving walls…':mode==='edit'?'Drag a vertex. Click a line to select it.':mode==='delete'?'Click a segment to erase it.':'Click points to draw. Escape / right-click finishes. Snap: nearby vertices; Alt bypasses.'} Middle-drag to pan.</small></div>`;}
  function draw(c,map,scaleX,scaleY){if(!mode)return;const cw=map.cellWidth??map.size,ch=map.cellHeight??map.size,ox=map.offsetX??0,oy=map.offsetY??0;const p=v=>[ox+v.x*cw,oy+v.y*ch];c.save();c.lineWidth=3/scaleX;for(const [type,segments] of [['walls',(preview??data()).walls??[]],['doors',(preview??data()).doors??[]]])for(const s of segments){c.strokeStyle=type==='doors'?'#f5b54c':'#75e2df';c.beginPath();c.moveTo(...p({x:s.x1,y:s.y1}));c.lineTo(...p({x:s.x2,y:s.y2}));c.stroke();}if(anchor&&hover){c.strokeStyle='#fff3a0';c.setLineDash([6/scaleX,4/scaleX]);c.beginPath();c.moveTo(...p(anchor));c.lineTo(...p(hover.point));c.stroke();c.setLineDash([]);}for(const v of wallVertices(preview??data())){c.beginPath();c.ellipse(...p(v),5/scaleX,5/scaleY,0,0,Math.PI*2);c.fillStyle='#10292b';c.fill();c.strokeStyle='#a5ffed';c.stroke();}if(hover?.snap){c.beginPath();c.ellipse(...p(hover.snap),9/scaleX,9/scaleY,0,0,Math.PI*2);c.strokeStyle='#fff3a0';c.stroke();}if(selection){c.strokeStyle='#fff3a0';c.lineWidth=5/scaleX;c.beginPath();c.moveTo(...p({x:selection.segment.x1,y:selection.segment.y1}));c.lineTo(...p({x:selection.segment.x2,y:selection.segment.y2}));c.stroke();}c.restore();}
  return {replace:next=>{sync();return save(next);},setMode,action,toolbar,draw,get active(){sync();return Boolean(mode);}};
=======
import {DROP_JUMP_OUTCOMES, isDropEdge, normalizeDropEdge, normalizeFloorBands} from './map-walls.mjs';

const PLACE_MODES = new Set(["draw", "drop", "door", "window"]);
const selectionKey = (entry) => entry.type + ":" + entry.index;

export function createWallEditor({state,commit,change}) {
  let mode='',anchor=null,hover=null,drag=null,preview=null,selections=[],busy=false,scope='',undo=[],redo=[];
  // Tap tracking: drawing and erasing place on pointerup (Chromium drops `click` after pointerdown.preventDefault).
  let press=null,tapHandled=false;
  let floorPaint={name:'Floor',groundFt:0,passUnder:false,erase:false};
  let floorStroke=null; // {before, cells:Set, erase}
  const data=()=>state().battle.wallData ?? state().map.wallData ?? {manual:true,walls:[],doors:[]};
  const clone=x=>structuredClone(x);
  function reset(){anchor=hover=drag=preview=press=null;selections=[];tapHandled=false;floorStroke=null;}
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
  async function placeAt(e){
    if(busy || !mode || mode==='edit' || mode==='floor')return;
    const p=position(e); if(!p)return;
    hover=p;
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
  document.addEventListener('pointerdown',e=>{sync();if(!mode || !onGrid(e) || e.button!==0)return;
    // Claim the gesture so the camera does not pan; do not preventDefault (that kills click in Chromium).
    e.stopImmediatePropagation();
    if(busy)return;
    const p=position(e); if(!p)return;
    hover=p;tapHandled=false;
    if(mode==='edit'){
      e.preventDefault();
      const vertex=nearestVertex(data(),p.raw,p.sx,p.sy);
      if(vertex && !e.shiftKey){drag={from:vertex,to:vertex,pointer:e.pointerId,before:clone(data())};preview=clone(data());}
      else setSelection(nearestWall(data(),p.raw,p.sx,p.sy),{additive:e.shiftKey});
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
    if(drag || floorStroke){e.preventDefault();e.stopImmediatePropagation();}
    const p=position(e);if(!p)return;hover=p;
    if(drag){drag.to=p.point;preview=moveVertex(clone(drag.before),drag.from,p.point);change({hover:true});}
    else if(floorStroke && press?.floor){paintFloorCell(e);}
    else change({hover:true});
  },true);
  document.addEventListener('pointerup',async e=>{
    if(drag && e.pointerId===drag.pointer){
      e.preventDefault();e.stopImmediatePropagation();
      const next=preview,before=drag.before,changed=!samePoint(drag.from,drag.to);
      drag=preview=null;
      if(changed)await save(next,true,before);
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
    if(!e.target?.closest?.('[data-wall-floor]')) return;
    if(mode==='floor' || e.target.closest?.('.wall-floor-between')) readFloorPaintForm();
  },true);
  document.addEventListener('click',async e=>{if(!mode || !onGrid(e))return;e.preventDefault();e.stopImmediatePropagation();if(busy || mode==='edit' || mode==='floor' || tapHandled){tapHandled=false;return;}await placeAt(e);},true);
  document.addEventListener('dblclick',e=>{if(mode && onGrid(e)){e.preventDefault();e.stopImmediatePropagation();anchor=null;change();}},true);
  document.addEventListener('contextmenu',e=>{if(mode && onGrid(e)){e.preventDefault();anchor=null;drag=preview=press=null;change();}},true);
  document.addEventListener('keydown',e=>{if(!mode || e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;if(['Escape','Enter','Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Delete' || e.key==='Backspace')void action('delete');else {anchor=null;drag=preview=press=null;if(mode==='edit')selections=[];change();}}else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)){e.stopImmediatePropagation();}},true);
  async function action(name){
    if(busy)return;
    if(PLACE_MODES.has(name) || ['edit','delete-mode','floor'].includes(name)){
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
      if(!selection?.point || selections.length!==1)return;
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
      if(selections.length) return `${selections.length} selected · Shift-click adds/removes · Select connected expands the chain · Esc clears.`;
      return 'Drag a vertex. Click a line to select it; Shift-click for multi-select. Select connected grabs the whole chain.';
    }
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
  function toolbar(){
    sync();
    refreshSelections();
    if(!mode)return '';
    const button=(name,label,disabled=false,pressed)=>`<button type="button" data-wall-editor="${name}" ${disabled||busy?'disabled':''} aria-pressed="${pressed ?? (mode===(name==='delete-mode'?'delete':name))}">${label}</button>`;
    const hasSelection=selections.length>0;
    const canSplit=selections.length===1 && Boolean(primarySelection()?.point) &&
      !segmentEnds(primarySelection().segment).some((end)=>samePoint(end,primarySelection().point));
    return `<div class="wall-editor-bar" role="toolbar" aria-label="Wall editor"><strong>Walls &amp; edges</strong><div>${button('draw','Wall')}${button('drop','Drop edge')}${button('door','Door')}${button('window','Window')}${button('floor','Floor area')}${button('edit','Edit')}${button('delete-mode','Erase')}${button('finish','Finish chain',!anchor||mode==='floor')}${button('select-connected','Select connected',!hasSelection)}${button('clear-selection','Clear selection',!hasSelection)}${button('split','Add vertex',!canSplit)}${button('delete','Delete selected',!hasSelection)}${button('undo','Undo',!undo.length)}${button('redo','Redo',!redo.length)}${button('done','Done')}</div><small>${hint()}</small>${floorPaintInspector()}${dropInspector()}</div>`;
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
    for(const band of wallData.floorBands??[]){
      c.fillStyle=band.passUnder ? 'rgba(120,180,255,0.28)' : 'rgba(255,200,80,0.28)';
      for(const key of band.cells??[]){
        const [cx,cy]=key.split(':').map(Number);
        if(!Number.isInteger(cx) || !Number.isInteger(cy)) continue;
        c.fillRect(ox+cx*cw, oy+cy*ch, cw, ch);
      }
    }
    c.lineWidth=3/scaleX;
    for(const s of wallData.walls??[]){
      const transparent=s.blocksVision===false;
      c.strokeStyle=transparent?'#e4a5f1':'#75e2df';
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
>>>>>>> Stashed changes
}
