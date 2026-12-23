const storageKey='wayfarer-message-panels-v2';
const clamp=(value,min,max)=>Math.max(min,Math.min(value,Math.max(min,max)));
export function createFloatingPanels(){
  let saved={};try{const value=JSON.parse(localStorage.getItem(storageKey));if(value && typeof value==='object' && !Array.isArray(value))saved=value;}catch{}
  let screen,dock,stage,observer,gesture;
  const panels=new Map(),visibility=new Map(),surfaces=new Map();let front="chat",stageOrder=[];
  function stageInfo(panel){
    const has=name=>panel.classList?.contains(name);
    if(has('delve-board-panel'))return {kind:'delve-board',name:'delve board'};
    if(has('tavern-casino-panel'))return {kind:'casino',name:'gambling panel'};
    if(has('tavern-conversation'))return {kind:'conversation',name:'tavern conversation'};
    if(has('game-parley'))return {kind:'parley',name:'parley'};
    if(has('session-chronicle'))return {kind:'chronicle',name:'session chronicle'};
    if(has('story-flyout'))return {kind:'story',name:'story journal'};
    if(has('shop-flyout'))return {kind:'shop',name:'quartermaster'};
    if(has('rest-flyout'))return {kind:'rest',name:'party rest'};
    if(has('party-flyout'))return {kind:'party',name:'party management'};
    if(has('session-panel'))return {kind:'session',name:'multiplayer'};
    if(has('tools-flyout'))return {kind:'tools',name:'table tools'};
    if(has('game-flyout'))return {kind:'flyout',name:'panel'};
    return null;
  }
  function raise(kind){
    if(!panels.has(kind))return;
    front=kind;
    if(surfaces.get(kind)==='stage'){stageOrder=stageOrder.filter(key=>key!==kind&&panels.has(key));stageOrder.push(kind);}
    for(const [key,panel] of panels){
      if(surfaces.get(key)==='stage'){
        if(!stageOrder.includes(key))stageOrder.push(key);
        panel.style.zIndex=String(10+stageOrder.indexOf(key));
      }else panel.style.zIndex=key===kind?"2":"1";
    }
  }
  const persist=()=>{try{localStorage.setItem(storageKey,JSON.stringify(saved));}catch{}};
  function state(kind){const value=saved[kind];return value && typeof value==='object' ? value : (saved[kind]={});}
  function visible(panel){return panel && getComputedStyle(panel).display!=='none';}
  const surface=kind=>surfaces.get(kind)==='stage'?stage:dock;
  function defaultStage(kind,w,h,width,height){
    if(kind==='chronicle')return {x:12,y:12};
    if(kind==='parley')return {x:(width-w)/2,y:clamp(56,8,Math.max(8,height-h-8))};
    if(kind==='delve-board')return {x:(width-w)/2,y:Math.max(8,(height-h)/2)};
    if(kind==='conversation'||kind==='casino')return {x:12,y:Math.max(8,height-h-44)};
    return {x:width-w-10,y:8};
  }
  function layoutStage(){
    if(!stage?.isConnected)return;
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!width || !height)return;
    for(const [kind,panel] of panels){
      if(surfaces.get(kind)!=='stage'||!panel.isConnected)continue;
      const value=state(kind);
      if(Number.isFinite(value.width))panel.style.width=clamp(value.width,Math.min(220,width),Math.max(120,width-8))+'px';
      else panel.style.removeProperty('width');
      if(Number.isFinite(value.height))panel.style.height=clamp(value.height,Math.min(80,height),Math.max(80,height-8))+'px';
      else panel.style.removeProperty('height');
      panel.style.setProperty('--panel-max-height',Math.max(80,height-8)+'px');
      const w=Math.min(panel.offsetWidth||parseFloat(getComputedStyle(panel).width)||320,width);
      const h=panel.offsetHeight||0;
      const fallback=defaultStage(kind,w,h,width,height);
      const x=clamp(Number.isFinite(value.x)?value.x:fallback.x,0,Math.max(0,width-w));
      const y=clamp(Number.isFinite(value.y)?value.y:fallback.y,0,Math.max(0,height-h));
      panel.style.left=x+'px';panel.style.top=y+'px';
      panel.style.setProperty('--panel-left',x+'px');
      panel.style.setProperty('--panel-top',y+'px');
      panel.style.setProperty('--panel-max-height',Math.max(80,height-y-8)+'px');
    }
  }
  function layout(){
    layoutStage();
    if(!dock?.isConnected)return;
    const width=dock.clientWidth,height=dock.clientHeight;
    if(!width || !height)return;
    const chatVisible=visible(panels.get('chat'));
    for(const [kind,panel] of panels){
      if(surfaces.get(kind)==='stage')continue;
      const value=state(kind),minWidth=Math.min(240,width),minHeight=Math.min(kind==='chat'?180:100,height);
      const panelWidth=Math.min(parseFloat(getComputedStyle(screen).getPropertyValue('--game-panel-width')) || 330,width-(width<600?63:0));
      const defaultHeight=kind==='chat'
        ? Math.min(panel.classList.contains('chat-with-activity')?560:420,height)
        : Math.min(panel.dataset.logMode==='expanded'?520:240,height);
      const w=clamp(Number.isFinite(value.width)?value.width:panelWidth,minWidth,width);
      const h=clamp(Number.isFinite(value.height)?value.height:defaultHeight,minHeight,height);
      // Fresh panels open on the right; stacked log sits just left of chat when both fit.
      const defaultX=kind==='log' && chatVisible && width>=w*2+8 ? width-w*2-8 : width-w;
      const x=clamp(Number.isFinite(value.x)?value.x:defaultX,0,width-w);
      const y=clamp(Number.isFinite(value.y)?value.y:kind==='chat'?0:height-h,0,height-h);
      for(const [key,value] of Object.entries({left:x,top:y,width:w,height:h}))panel.style.setProperty('--panel-'+key,value+'px');
      panel.style.setProperty('--panel-right','auto');
    }
    // Keep the camera controls reachable beside panels that cover their corner.
    const controls=screen.querySelector('.map-controls'),middle=screen.querySelector('.game-middle');
    if(controls && middle){
      const bounds=middle.getBoundingClientRect(),c=controls.getBoundingClientRect();let edge=bounds.right-8;
      for(const [kind,panel] of panels){if(visible(panel)){const p=panel.getBoundingClientRect();if(p.bottom>c.top && p.top<c.bottom && p.left<bounds.right && p.right>bounds.left)edge=Math.min(edge,p.left-8);}}
      const right=edge-bounds.left>=c.width+78 ? bounds.right-edge-8 : 0;
      screen.style.setProperty('--message-controls-right',right+'px');
    }
  }
  function rect(kind){const panel=panels.get(kind),r=panel.getBoundingClientRect(),d=surface(kind).getBoundingClientRect();return {x:r.left-d.left,y:r.top-d.top,width:r.width,height:r.height};}
  function panelKind(target){
    const panel=target?.closest?.('[data-floating-panel]'),kind=panel?.dataset.floatingPanel;
    return kind && panels.get(kind)===panel ? kind : null;
  }
  function addChrome(row,kind,name,surfaceKind){
    if(!row || row.querySelector('[data-panel-move]'))return;
    const grip=document.createElement('button');grip.type='button';grip.id='panel-move-'+kind;grip.className='panel-move';grip.dataset.panelMove='';grip.setAttribute('aria-label','Move '+name);grip.title='Drag to move; arrow keys also move this panel';grip.textContent='⠿';
    const reset=document.createElement('button');reset.type='button';reset.id='panel-reset-'+kind;reset.className='panel-reset';reset.dataset.panelReset='';reset.setAttribute('aria-label','Reset '+name+' layout');reset.title=surfaceKind==='stage'?'Reset position':'Reset position and size';reset.textContent='↺';
    row.prepend(grip);row.append(reset);
  }
  function ensureSheetHeader(panel,title){
    let header=panel.querySelector(':scope > .panel-sheet-header');
    if(header)return header;
    header=document.createElement('header');header.className='panel-sheet-header';
    const label=document.createElement('h2');label.className='panel-sheet-title';label.textContent=title;
    header.append(label);panel.prepend(header);return header;
  }
  function panelHeaderRow(panel,kind){
    const pick=selector=>panel.querySelector(selector);
    if(kind==='story')return pick(':scope > .story-heading')||pick(':scope > header');
    if(kind==='shop')return pick('.shop-ledger > .shop-header > .shop-heading')||pick('.shop-heading')||pick('header');
    if(kind==='rest')return pick(':scope > .rest-panel-heading')||pick(':scope > header');
    if(kind==='delve-board')return pick(':scope > .delve-board-header')||pick(':scope > header');
    if(kind==='conversation'||kind==='casino'||kind==='chronicle')return pick(':scope > header')||pick('header');
    if(kind==='parley')return ensureSheetHeader(panel,'Parley');
    const existing=pick(':scope > .panel-sheet-header');
    if(existing)return existing;
    const heading=pick(':scope > h2');
    if(heading){
      const header=document.createElement('header');header.className='panel-sheet-header';
      heading.before(header);header.append(heading);return header;
    }
    return pick(':scope > header')||ensureSheetHeader(panel,panel.getAttribute('aria-label')||'Panel');
  }
  function decorate(panel,kind,name,surfaceKind){
    panel.dataset.floatingPanel=kind;
    if(surfaceKind==='dock'){
      const header=panel.querySelector('header');
      if(header)addChrome(header,kind,name,surfaceKind);
      if(!panel.querySelector('[data-panel-resize]'))for(const edge of ['top','corner']){
        const resize=document.createElement('button');resize.type='button';resize.id='panel-resize-'+kind+'-'+edge;resize.className='panel-resize panel-resize-'+edge;resize.dataset.panelResize=edge;resize.setAttribute('aria-label',edge==='top'?'Resize '+name+' height':'Resize '+name);resize.title='Drag to resize; arrow keys also resize this panel';panel.append(resize);
      }
    }else{
      const row=panelHeaderRow(panel,kind);
      if(row)addChrome(row,kind,name,surfaceKind);
    }
  }
  function register(kind,panel,surfaceKind,name,seen){
    if(!panel)return;
    seen.add(kind);panels.set(kind,panel);surfaces.set(kind,surfaceKind);
    if(surfaceKind==='dock'&&kind==='log'){
      const value=state(kind);
      if(value.mode && value.mode!==panel.dataset.logMode && panel.dataset.logMode!=='collapsed'){value.height=panel.dataset.logMode==='expanded'?null:240;value.y=null;}
      if(panel.dataset.logMode!=='collapsed')value.mode=panel.dataset.logMode;
    }
    decorate(panel,kind,name,surfaceKind);
  }
  function scan(){
    if(!screen?.isConnected){panels.clear();surfaces.clear();stageOrder=[];return;}
    const seen=new Set();
    if(dock){
      register('chat',dock.querySelector('.game-chat-slot'),'dock','party chat',seen);
      register('log',dock.querySelector('.game-event-slot'),'dock','activity log',seen);
    }
    if(stage){
      for(const panel of stage.children){
        const info=stageInfo(panel);
        if(info)register(info.kind,panel,'stage',info.name,seen);
      }
    }
    for(const kind of [...panels.keys()])if(!seen.has(kind)){panels.delete(kind);surfaces.delete(kind);}
    stageOrder=stageOrder.filter(kind=>panels.has(kind)&&surfaces.get(kind)==='stage');
    for(const [kind,panel] of panels){
      const next=surfaces.get(kind)==='stage'
        ? (visible(panel)?'open':'hidden')
        : (visible(panel)?panel.dataset.logMode??"open":"hidden");
      if(next!=='hidden' && visibility.get(kind)!==next)front=kind;
      visibility.set(kind,next);
    }
    raise(front);
  }
  function handle(event){
    const kind=panelKind(event.target);
    if(!kind)return;
    raise(kind);
    const control=event.target.closest?.('[data-panel-move],[data-panel-resize]');
    if(!control || event.button!==0)return;
    const panel=panels.get(kind);
    event.preventDefault();event.stopPropagation();
    control.setPointerCapture?.(event.pointerId);
    gesture={kind,pointer:event.pointerId,resize:control.dataset.panelResize,startX:event.clientX,startY:event.clientY,...rect(kind)};
    panel.classList.add('panel-interacting');
  }
  function move(event){
    if(!gesture || event.pointerId!==gesture.pointer)return;
    const area=surface(gesture.kind);
    if(!area?.isConnected || !panels.has(gesture.kind)){gesture=null;return;}
    event.preventDefault();event.stopImmediatePropagation();const g=gesture,value=state(g.kind),dx=event.clientX-g.startX,dy=event.clientY-g.startY;
    if(surfaces.get(g.kind)==='stage'){
      Object.assign(value,{x:clamp(g.x+dx,0,area.clientWidth-g.width),y:clamp(g.y+dy,0,area.clientHeight-g.height)});
      layout();return;
    }
    const minH=Math.min(g.kind==='chat'?180:100,dock.clientHeight);
    if(g.resize==='top'){
      const top=clamp(g.y+dy,0,g.y+g.height-minH);Object.assign(value,{x:g.x,y:top,width:g.width,height:g.height+g.y-top});
    }else if(g.resize){Object.assign(value,{x:g.x,y:g.y,width:clamp(g.width+dx,Math.min(240,dock.clientWidth),dock.clientWidth-g.x),height:clamp(g.height+dy,minH,dock.clientHeight-g.y)});}
    else Object.assign(value,{x:clamp(g.x+dx,0,dock.clientWidth-g.width),y:clamp(g.y+dy,0,dock.clientHeight-g.height),width:g.width,height:g.height});
    layout();
  }
  function end(event){if(!gesture || event.pointerId!==gesture.pointer)return;panels.get(gesture.kind)?.classList.remove('panel-interacting');gesture=null;persist();}
  document.addEventListener('pointerdown',handle);
  document.addEventListener('pointermove',move,{passive:false});
  document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
  document.addEventListener('keydown',event=>{
    const control=event.target.closest?.('[data-panel-move],[data-panel-resize]'),kind=panelKind(control);
    if(!kind || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();event.stopImmediatePropagation();const value=state(kind),r=rect(kind),step=event.shiftKey?48:16;
    const dx=event.key==='ArrowLeft'?-step:event.key==='ArrowRight'?step:0,dy=event.key==='ArrowUp'?-step:event.key==='ArrowDown'?step:0;
    if(control.hasAttribute('data-panel-resize')){Object.assign(value,r);value.width+=dx;value.height+=dy;}
    else if(surfaces.get(kind)==='stage'){value.x=r.x+dx;value.y=r.y+dy;}
    else Object.assign(value,{...r,x:r.x+dx,y:r.y+dy});
    layout();persist();
  });
  document.addEventListener('click',event=>{
    const reset=event.target.closest?.('[data-panel-reset]');const kind=panelKind(reset);if(!kind)return;
    event.preventDefault();delete saved[kind];const panel=panels.get(kind);
    if(panel){panel.style.removeProperty('width');panel.style.removeProperty('height');}
    layout();persist();
  });
  function refresh(){
    if(!screen?.isConnected)return;
    scan();layout();
  }
  return {mount(element){
    observer?.disconnect();screen=element;dock=screen?.querySelector('.game-social-dock');stage=screen?.querySelector('.game-stage');
    if(!screen || !dock){panels.clear();surfaces.clear();visibility.clear();stageOrder=[];front='chat';return;}
    scan();
    observer=new ResizeObserver(layout);observer.observe(dock);
    if(stage){
      observer.observe(stage);
      const voice=stage.querySelector('.game-voice-channel');
      if(voice)observer.observe(voice);
    }
    layout();
  },refresh};
}
