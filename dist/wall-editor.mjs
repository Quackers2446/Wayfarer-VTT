import {cleanPoint,samePoint,nearestVertex,nearestWall,moveVertex,splitWall,wallVertices} from './wall-geometry.mjs';
import {gridPosition} from './grid-view.mjs';

const PLACE_MODES = new Set(["draw", "drop", "door", "window"]);

export function createWallEditor({state,commit,change}) {
  let mode='',anchor=null,hover=null,drag=null,preview=null,selection=null,busy=false,scope='',undo=[],redo=[];
  // Tap tracking: drawing and erasing place on pointerup (Chromium drops `click` after pointerdown.preventDefault).
  let press=null,tapHandled=false;
  const data=()=>state().battle.wallData ?? state().map.wallData ?? {manual:true,walls:[],doors:[]};
  const clone=x=>structuredClone(x);
  function reset(){anchor=hover=drag=preview=selection=press=null;tapHandled=false;}
  function sync(){const s=state(),key=s.scope;if(scope!==key){scope=key;mode='';reset();undo=[];redo=[];}}
  function setMode(value){sync();mode=value;reset();change();}
  /** Re-arm the placement mode after Done without a full change cycle (safe during panel paint). */
  function ensureMode(value = "draw") {
    sync();
    if (!mode) { mode = value; reset(); }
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
    return mode === "drop" ? {...wall, blocksVision: false, blocksMovement: true} : wall;
  }
  async function placeAt(e){
    if(busy || !mode || mode==='edit')return;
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
  document.addEventListener('pointerdown',e=>{sync();if(!mode || !onGrid(e) || e.button!==0)return;
    // Claim the gesture so the camera does not pan; do not preventDefault (that kills click in Chromium).
    e.stopImmediatePropagation();
    if(busy)return;
    const p=position(e); if(!p)return;
    hover=p;tapHandled=false;
    if(mode==='edit'){
      e.preventDefault();
      const vertex=nearestVertex(data(),p.raw,p.sx,p.sy);
      if(vertex){drag={from:vertex,to:vertex,pointer:e.pointerId,before:clone(data())};preview=clone(data());}
      else selection=nearestWall(data(),p.raw,p.sx,p.sy);
      change();
      return;
    }
    press={pointer:e.pointerId,x:e.clientX,y:e.clientY};
    change({hover:true});
  },true);
  document.addEventListener('pointermove',e=>{if(!mode || (!onGrid(e) && !drag && !press))return;if(drag){e.preventDefault();e.stopImmediatePropagation();}const p=position(e);if(!p)return;hover=p;if(drag){drag.to=p.point;preview=moveVertex(clone(drag.before),drag.from,p.point);change({hover:true});}else change({hover:true});},true);
  document.addEventListener('pointerup',async e=>{
    if(drag && e.pointerId===drag.pointer){
      e.preventDefault();e.stopImmediatePropagation();
      const next=preview,before=drag.before,changed=!samePoint(drag.from,drag.to);
      drag=preview=null;
      if(changed)await save(next,true,before);
      change();
      return;
    }
    if(!press || e.pointerId!==press.pointer)return;
    const moved=Math.hypot(e.clientX-press.x,e.clientY-press.y)>8;
    press=null;
    if(moved || !mode || mode==='edit'){change({hover:true});return;}
    // Place from the press coordinates even if pointerup retargeted off #play-grid.
    e.preventDefault();e.stopImmediatePropagation();
    tapHandled=true;
    await placeAt(e);
  },true);
  document.addEventListener('pointercancel',()=>{drag=preview=press=null;change();},true);
  document.addEventListener('click',async e=>{if(!mode || !onGrid(e))return;e.preventDefault();e.stopImmediatePropagation();if(busy || mode==='edit' || tapHandled){tapHandled=false;return;}await placeAt(e);},true);
  document.addEventListener('dblclick',e=>{if(mode && onGrid(e)){e.preventDefault();e.stopImmediatePropagation();anchor=null;change();}},true);
  document.addEventListener('contextmenu',e=>{if(mode && onGrid(e)){e.preventDefault();anchor=null;drag=preview=press=null;change();}},true);
  document.addEventListener('keydown',e=>{if(!mode || e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;if(['Escape','Enter','Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Delete' || e.key==='Backspace')void action('delete');else {anchor=null;drag=preview=press=null;change();}}else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d'].includes(e.key)){e.stopImmediatePropagation();}},true);
  async function action(name){
    if(busy)return;
    if(PLACE_MODES.has(name) || ['edit','delete-mode'].includes(name)){
      setMode(name==='delete-mode'?'delete':name);
      return;
    }
    if(name==='done'){setMode('');return;}
    if(name==='finish'){anchor=null;change();return;}
    if(selection && JSON.stringify(data()[selection.type]?.[selection.index])!==JSON.stringify(selection.segment)){selection=null;change();return;}
    if(name==='split' && selection){const next=clone(data());splitWall(next,selection);selection=null;await save(next);}
    if(name==='delete' && selection){const next=clone(data());next[selection.type].splice(selection.index,1);selection=null;await save(next);}
    if(name==='undo' || name==='redo'){
      const from=name==='undo'?undo:redo,to=name==='undo'?redo:undo,item=from.at(-1);
      if(!item)return;
      const expected=name==='undo'?item.after:item.before;
      if(JSON.stringify(data())!==JSON.stringify(expected)){undo=[];redo=[];change();return;}
      if(await save(clone(name==='undo'?item.before:item.after),false)){from.pop();to.push(item);anchor=null;change();}
    }
  }
  function hint(){
    if(busy) return 'Saving walls…';
    if(mode==='edit') return 'Drag a vertex. Click a line to select it.';
    if(mode==='delete') return 'Click a segment to erase it.';
    if(mode==='door') return 'Door: click two points. Closed door blocks vision and movement (click in play to open/close).';
    if(mode==='window') return 'Window: click two points. See-through, but blocks movement.';
    if(mode==='drop') return 'Drop edge: click points along the ledge. Blocks movement and lets players see across. Escape finishes the line.';
    return 'Wall: click two points. Escape / right-click finishes. Snap: nearby vertices; Alt bypasses. Middle-drag to pan.';
  }
  function toolbar(){
    sync();
    if(!mode)return '';
    const button=(name,label,disabled=false)=>`<button type="button" data-wall-editor="${name}" ${disabled||busy?'disabled':''} aria-pressed="${mode===(name==='delete-mode'?'delete':name)}">${label}</button>`;
    return `<div class="wall-editor-bar" role="toolbar" aria-label="Wall editor"><strong>Walls &amp; edges</strong><div>${button('draw','Wall')}${button('drop','Drop edge')}${button('door','Door')}${button('window','Window')}${button('edit','Edit')}${button('delete-mode','Erase')}${button('finish','Finish chain',!anchor)}${button('split','Add vertex',!selection)}${button('delete','Delete selected',!selection)}${button('undo','Undo',!undo.length)}${button('redo','Redo',!redo.length)}${button('done','Done')}</div><small>${hint()}</small></div>`;
  }
  function strokeForDoor(door){
    if(door.state==='window') return '#7ec8e3';
    if(door.state==='secret') return '#b347d9';
    if(door.state==='open') return '#c4a35a88';
    return '#f5b54c';
  }
  function draw(c,map,scaleX,scaleY){
    if(!mode)return;
    const cw=map.cellWidth??map.size,ch=map.cellHeight??map.size,ox=map.offsetX??0,oy=map.offsetY??0;
    const p=v=>[ox+v.x*cw,oy+v.y*ch];
    c.save();
    c.lineWidth=3/scaleX;
    for(const s of (preview??data()).walls??[]){
      const transparent=s.blocksVision===false;
      c.strokeStyle=transparent?'#e4a5f1':'#75e2df';
      if(transparent) c.setLineDash([6/scaleX,4/scaleX]);
      c.beginPath();c.moveTo(...p({x:s.x1,y:s.y1}));c.lineTo(...p({x:s.x2,y:s.y2}));c.stroke();
      if(transparent) c.setLineDash([]);
    }
    for(const s of (preview??data()).doors??[]){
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
    for(const v of wallVertices(preview??data())){
      c.beginPath();c.ellipse(...p(v),5/scaleX,5/scaleY,0,0,Math.PI*2);
      c.fillStyle='#10292b';c.fill();c.strokeStyle='#a5ffed';c.stroke();
    }
    if(hover?.snap){
      c.beginPath();c.ellipse(...p(hover.snap),9/scaleX,9/scaleY,0,0,Math.PI*2);
      c.strokeStyle='#fff3a0';c.stroke();
    }
    if(selection){
      c.strokeStyle='#fff3a0';c.lineWidth=5/scaleX;
      c.beginPath();
      c.moveTo(...p({x:selection.segment.x1,y:selection.segment.y1}));
      c.lineTo(...p({x:selection.segment.x2,y:selection.segment.y2}));
      c.stroke();
    }
    c.restore();
  }
  return {replace:next=>{sync();return save(next);},setMode,ensureMode,action,toolbar,draw,get active(){sync();return Boolean(mode);}};
}
