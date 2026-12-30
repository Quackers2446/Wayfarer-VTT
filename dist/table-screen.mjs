// The DM's sidebar, the same list without controls for everyone else, names over the tokens, the DM's pinned
// notes and what is drawn over the map for them. It keeps its own elements on the page, so a board redraw
// never takes the cursor out of a box the DM is typing in.
import {cellCenter} from './map-grid.mjs';
import {tokenRadius} from './actor-space.mjs';
import {boardProjection} from './board-views.mjs';
import {escape} from './format.mjs';
import {icon} from './icons.mjs';
import {legendaryResistanceMax} from './monster-traits.mjs';
import {NOTE_LENGTH,addArea,aimed,beginOrder,brushCells,changeHp,hideAll,inMap,paintFog,playerSight,roomCells,setWalking,shownTo,currentEntry,deathSave,endOrder,ensureTracker,
  healthWord,inArea,joinOrder,leaveOrder,notesFor,pingAt,removeArea,removeNote,restore,rollFormula,rollInitiative,saveNote,
  setInitiative,setTableMode,setView,shiftOrder,snapshot,stepTurn,toggleCondition,viewOf} from './table-mode.mjs';
import {TABS,button,candidates,initOf,onMap,using,watcherPanel} from './table-panel.mjs';
import {createOverlay} from './table-overlay.mjs';
import {movableIds,setPlace,setTogether} from './marching.mjs';
import {reachable,setDash,takeBack,turnMoves} from './turn-move.mjs';

const AUTO='wayfarer-table-roll-monsters',TAB='wayfarer-dm-tab',FOLDED='wayfarer-dm-folded';
const stored=key=>{try{return localStorage.getItem(key);}catch{return null;}};
const store=(key,value)=>{try{localStorage.setItem(key,value);}catch{/* storage unavailable */}};
const PING_MS=6000;

/** Dice and attack bonuses in a stat block become buttons that roll them. */
export const rollable=html=>html.split(/(<[^>]*>)/).map((part,i)=>i%2 ? part :
  part.replace(/\b\d{0,3}d\d{1,3}(?:\s?[+−–-]\s?\d{1,3}\b(?!d))?|[+−–-]\d{1,2}(?=\s+to hit)/g,found=>
    '<button type="button" class="tm-inline" data-tm="stat-roll" data-value="'+found.replace(/"/g,'')+'">'+found+'</button>')).join('');

/**
 * `api`: act(change) saves a change to the room and resolves true once it is in; tool(name), find(id),
 * move(id, going), moveAlone(), openScreen(), addHero(data), traps(), toggleTrap(id), statBlock(id), creatures(), thumb(name),
 * choose({pick,side,unseen}), play(action, id, amount) for what the game itself does, and camera().
 */
// How the veil looks. On the players' screen nothing shows through. The DM's is see-through: blue over what is
// hidden and warm over what is on show, which tells apart better than light and dark on a map this dim.
const PLAYER_VEIL={dim:0,shade:[0,0,0],tint:[0,0,0]},DM_VEIL={dim:.75,shade:[.02,.045,.12],tint:[.16,.11,.02]};

export function createTableScreen(api){
  let model=null,panel=null,card=null,labels=null,drawn=null,cardDrawn=null,lastSelected=null,error='',owed=[],noteDraft=null,stats='',linked='';
  let framed=false,creatures=null,creatureError='',loading=false,ruler=null,areaFrom=null,pingSeen=null,pingUntil=0,pingTimer=0,statRoll='';
  const ui={tab:stored(TAB) ?? 'fight',expanded:null,showAll:false,adding:false,removing:'',hits:new Set(),saved:new Set(),rolls:[],
    picked:new Set(),autoRoll:stored(AUTO)==='1',collapsed:stored(FOLDED)==='1' || stored(FOLDED)===null && globalThis.innerWidth<=760,
    order:false,myTurn:''};
  const draft=new Map(),undo=[];
  const overlay=createOverlay(view=>void change(battle=>setView(battle,{follow:false,x:view.x,y:view.y,across:view.across,azimuth:view.azimuth}),{undoable:false}));

  function mount(){
    if(panel?.isConnected)return;
    panel=Object.assign(document.createElement('aside'),{className:'tm-panel'});
    card=Object.assign(document.createElement('div'),{className:'tm-card-host'});
    labels=Object.assign(document.createElement('div'),{className:'tm-labels'});
    for(const node of [panel,card]){
      node.addEventListener('click',click);
      node.addEventListener('input',input);
      node.addEventListener('change',changed);
      node.addEventListener('keydown',key);
    }
    panel.addEventListener('dragstart',dragStart);
    panel.addEventListener('dragover',dragOver);
    panel.addEventListener('drop',drop);
    labels.addEventListener('click',event=>{
      const pin=event.target.closest('[data-note]');
      if(pin)openNote(pin.dataset.note);
    });
    document.body.append(labels,panel,card);
    for(const [type,listen] of WATCHED)globalThis.addEventListener?.(type,listen,true);
    drawn=cardDrawn=null;
  }

  function close(){
    for(const [type,listen] of WATCHED)globalThis.removeEventListener?.(type,listen,true);
    document.querySelector('#play-grid')?.veil?.(null);
    panel?.remove();card?.remove();labels?.remove();overlay.close();
    panel=card=labels=null;
    document.body.classList.remove('tm-open','tm-players','tm-folded','tm-table','tm-dm','tm-aiming','tm-fogging','tm-map');
    model=null;draft.clear();undo.length=0;clearMap();linked='';error='';
  }
  // What was being done on one map means nothing on the next.
  function clearMap(){
    stroke=hover=null;
    owed=[];noteDraft=null;stats='';ruler=areaFrom=null;pingSeen=null;pingUntil=0;
    Object.assign(ui,{expanded:null,showAll:false,adding:false,removing:''});
    ui.hits.clear();ui.saved.clear();ui.picked.clear();
  }

  const actorOf=id=>model.battle.actors.find(actor=>actor.id===id);

  /** Runs a change to the tracker, keeping what it replaced for Undo. */
  async function change(run,{undoable=true}={}){
    let before;
    error='';
    const ok=await api.act(battle=>{
      ensureTracker(battle);
      if(undoable)before=snapshot(battle);
      run(battle);
    },message=>{error=message;});
    if(ok && before){undo.push(before);if(undo.length>30)undo.shift();}
    redraw();
    return ok;
  }

  const redraw=()=>{drawn=cardDrawn=null;render();};
  const setTab=tab=>{
    ui.tab=tab;ui.collapsed=false;ui.removing='';
    // The brush belongs to the Players tab, where what it does can be seen.
    if(tab!=='players' && painting())api.cancel();
    store(TAB,tab);store(FOLDED,'0');
    redraw();
  };
  function loadCreatures(){
    if(creatures || loading || !api.creatures)return;
    loading=true;
    api.creatures().then(list=>{creatures=list;creatureError='';},failure=>{creatureError=failure.message;})
      .finally(()=>{loading=false;redraw();});
  }

  // What table-panel.mjs draws from.
  const context=()=>({model,draft,expanded:ui.expanded,showAll:ui.showAll,adding:ui.adding,removing:ui.removing,hits:ui.hits,saved:ui.saved,picked:ui.picked,
    rolls:ui.rolls,autoRoll:ui.autoRoll,undo:undo.length,creatures,creatureError,first:api.first?.() ?? [],archive:api.archive?.() ?? false,
    thumb:name=>api.thumb?.(name) ?? null,maps:api.maps?.() ?? [],traps:api.traps?.() ?? [],framed:framed=Boolean(api.camera?.()),
    resist:actor=>legendaryResistanceMax(actor)});

  // ---- the panel ----
  function dmHtml(){
    const {battle,table,map,shared}=model,round=table && battle.tracker.round;
    const c=context(),[,,content]=TABS.find(([id])=>id===ui.tab) ?? TABS[0];
    const head='<header class="tm-head">'+(ui.collapsed ? '' : '<div><h2>'+(round ? 'Round '+escape(round) : 'Dungeon Master')+'</h2><small>'+escape(map.title ?? '')+'</small></div>'+
      button('TV ⧉','screen',{disabled:!shared,title:shared ? 'Open the view your players watch' : 'Open a room first'}))+
      button(ui.collapsed ? '‹' : '›','fold',{title:ui.collapsed ? 'Show the DM panel' : 'Fold the panel away',label:ui.collapsed ? 'Show the DM panel' : 'Fold the DM panel away'})+'</header>';
    if(ui.collapsed)return head;
    return head+'<nav class="tm-tabs" aria-label="DM panel">'+TABS.map(([id,label])=>button(label,'tab',{value:id,pressed:ui.tab===id})).join('')+'</nav>'+
      '<div class="tm-body" data-scroll>'+(error ? '<p class="tm-error" role="alert">'+escape(error)+'</p>' : '')+content(c)+'</div>'+
      '<footer class="tm-foot"><label class="tm-switch"><input type="checkbox" data-key="table-mode"'+(table ? ' checked' : '')+(!table && model.game?.fighting ? ' disabled' : '')+'>'+
        '<span><strong>Table mode</strong><small>'+(table ? 'Players roll real dice; you keep score.' : 'The game runs the rules.')+'</small></span></label></footer>';
  }

  // ---- cards over the top of the board ----
  function cardHtml(){
    const {battle,role,dmTool,moving,table}=model,dm=role==='dm',curtain=battle.tracker?.curtain;
    if(!dm && curtain?.on)return '<div class="tm-curtain" role="status"><p>'+escape(curtain.text || 'One moment…')+'</p></div>';
    if(noteDraft && dm)return '<form class="tm-card tm-note" aria-label="Note"><input data-key="note-title" placeholder="Title" aria-label="Note title" maxlength="80">'+
      '<textarea data-key="note-text" rows="18" placeholder="Only you see this." aria-label="Note text" maxlength="'+NOTE_LENGTH+'"></textarea>'+
      '<div class="tm-row">'+button('Save','note-save',{kind:'tm-primary'})+button('Close','note-close')+(noteDraft.id ? button('Delete','note-delete',{kind:'tm-harm'}) : '')+'</div></form>';
    if(owed.length && dm){
      const {id,dc}=owed[0],actor=actorOf(id);
      if(actor)return '<div class="tm-card tm-ask" role="alertdialog" aria-label="Concentration"><p><strong>'+escape(actor.name)+'</strong> is concentrating: Constitution save, <strong>DC '+dc+'</strong>.</p>'+
        '<div class="tm-row">'+button('Kept it','owed-kept',{kind:'tm-primary'})+button('Lost it','owed-lost',{kind:'tm-harm'})+'</div></div>';
    }
    if(linked && dm)return '<div class="tm-card tm-ask" role="dialog" aria-label="Players’ sheet link"><p><strong>Send this to your players.</strong> It’s copied. Each one signs in and picks their character.</p>'+
      '<input readonly data-key="link" data-value="'+escape(linked)+'" aria-label="Players’ sheet link"><div class="tm-row">'+button('Close','link-close',{kind:'tm-primary'})+'</div></div>';
    if(stats && dm)return '<div class="tm-card tm-stats" role="dialog" aria-label="Stat block">'+(statRoll ? '<p class="tm-rolled" role="status">'+escape(statRoll)+'</p>' : '')+
      '<div data-scroll>'+stats+'</div><div class="tm-row">'+button('Close','stats-close',{kind:'tm-primary'})+'<span class="tm-hint">Press a number to roll it.</span></div></div>';
    // What the next click on the map will do, said where it cannot be missed.
    const going=moving && model.going?.length>1 ? model.going.map(id=>actorOf(id)?.name).filter(Boolean) : [];
    const who=going.length ? going.slice(0,-1).join(', ')+' and '+going.at(-1) : actorOf(moving)?.name ?? '';
    const hint=!dm ? '' : moving ? 'Click where <strong>'+escape(who)+'</strong> should go.' :
      dmTool==='note' ? 'Click the square to pin a note on.' : dmTool==='fog' ? 'Click a room to show or hide it. Drag to paint.' : dmTool==='point' ? 'Click the spot to flash on the players’ screen.' :
      dmTool==='measure' ? (ruler?.length===1 ? 'Now click the other end.' : 'Click the two squares to measure between.') :
      dmTool==='area' ? (areaFrom ? 'Now click towards where it goes.' : 'Click where the area '+(aimed(draft.get('area-shape')) ? 'starts.' : 'is centred.')) :
      dmTool==='place' ? (model.pick ? 'Click the map to put down <strong>'+escape(model.pick)+'</strong>.' : 'Pick a creature in the Monsters tab.') : '';
    if(hint)return '<div class="tm-prompt" role="status"><span>'+hint+'</span>'+(going.length ? button('Just '+escape(actorOf(moving)?.name ?? ''),'move-alone') : '')+
      button(moving ? 'Cancel' : 'Done','tool-off')+'</div>';
    if(!dm && model.dark)return '<div class="tm-banner tm-waiting" role="status">The DM is setting the scene…</div>';
    if(!dm && table && battle.tracker.round){
      const item=currentEntry(battle),actor=item && actorOf(item.id);
      if(actor){
        const yours=model.mine?.includes(actor.id);
        // On a computer or tablet the board itself is where they walk, so what is left is said here.
        const moves=yours && !dm ? turnMoves(battle,model.map,actor.id) : null;
        if(moves)return '<div class="tm-banner tm-mine" role="status"><strong>'+icon('sword',22)+' Your turn, '+escape(actor.name)+'</strong>'+
          '<small>'+icon('footprints',15)+'<span>'+(moves.held ? 'You can’t move while '+escape(moves.held.toLowerCase()) : '<b>'+escape(moves.left)+' ft</b> left · '+(moves.left<5 ? 'no movement left' : 'tap a lit square to move'))+'</span></small>'+
          '<div class="tm-row">'+button('Dash','dash',{id:actor.id,pressed:moves.dash,disabled:!moves.speed})+(moves.from ? button('Take it back','move-back',{id:actor.id}) : '')+'</div></div>';
        return '<div class="tm-banner'+(yours ? ' tm-yours' : '')+'" role="status">'+(yours ? 'Your turn, '+escape(actor.name) : actor.side!=='party' && (actor.unrevealed || model.visible && !model.visible.has(actor.id))
          ? 'The DM’s turn' : escape(actor.name)+'’s turn')+'</div>';
      }
    }
    return '';
  }

  // Redraws a container only when what it says has changed, and leaves the box being typed in as it was.
  function paint(host,html){
    const active=host.contains(document.activeElement) ? document.activeElement : null;
    const key=active?.dataset.key ?? null,caret=active && ['text','textarea','search'].includes(active.type) ? [active.selectionStart,active.selectionEnd] : null;
    const scrolls=['[data-scroll]','[data-scroll-inner]','.tm-picks'].map(query=>[query,host.querySelector(query)?.scrollTop ?? 0]);
    host.innerHTML=html;
    for(const field of host.querySelectorAll('input:not([type=checkbox]),textarea')){
      const value=draft.get(field.dataset.key) ?? field.dataset.value;
      if(value!==undefined)field.value=value;
    }
    for(const [query,top] of scrolls){
      const body=host.querySelector(query);
      if(body)body.scrollTop=top;
    }
    if(key){
      const again=host.querySelector('[data-key="'+CSS.escape(key)+'"]');
      again?.focus({preventScroll:true});
      if(again && caret)again.setSelectionRange(...caret);
    }
  }

  function render(){
    if(!model || !panel)return;
    const dm=model.role==='dm';
    if(dm && ui.tab==='monsters')loadCreatures();
    const html=dm ? dmHtml() : model.role==='screen' || model.table ? watcherPanel(context()) : '';
    if(html!==drawn)paint(panel,drawn=html);
    panel.hidden=!html;
    const over=cardHtml();
    if(over!==cardDrawn)paint(card,cardDrawn=over);
    document.body.classList.toggle('tm-open',Boolean(html));
    document.body.classList.toggle('tm-dm',dm);
    document.body.classList.toggle('tm-table',Boolean(model.table));
    document.body.classList.toggle('tm-players',model.role==='screen');
    document.body.classList.toggle('tm-folded',dm && ui.collapsed);
    // While a click on the map is spoken for, the note pins let it through.
    document.body.classList.toggle('tm-aiming',dm && !['','move'].includes(model.dmTool ?? ''));
    document.body.classList.toggle('tm-fogging',painting());
    // The order a player called up is put away when their turn comes: the map is wanted then.
    const up=model.table && model.battle.tracker?.round ? currentEntry(model.battle)?.id : null,myTurn=up && model.mine?.includes(up) ? up : '';
    if(myTurn && myTurn!==ui.myTurn)ui.order=false;
    ui.myTurn=myTurn;
    document.body.classList.toggle('tm-map',model.role==='player' && Boolean(model.table) && !ui.order);
    place();
  }

  // ---- names, notes and drawings on the map ----
  function marks(){
    const {battle,map,role,visible,table}=model,current=table ? currentEntry(battle)?.id : null,found=[];
    const listed=new Set(battle.tracker?.list?.map(item=>item.id));
    // Close in, the board's own plates already name everyone, so only whose turn it is needs saying.
    const plated=Boolean(document.querySelector('.board-frame .crypt-labels:not(.far)'));
    for(const actor of table || role==='screen' ? battle.actors : []){
      if(plated && actor.id!==current)continue;
      if(!Number.isInteger(actor.x) || (actor.sceneKey ?? map.key)!==map.key)continue;
      if(!listed.has(actor.id) && actor.side!=='party' && actor.id!==model.selectedId)continue;
      if(role!=='dm' && (actor.side!=='party' && (actor.unrevealed || visible && !visible.has(actor.id))))continue;
      const state=role==='dm' ? actor.hp+'/'+actor.maxHp : actor.side==='party' ? '' : healthWord(actor);
      found.push({key:actor.id,actor,current:actor.id===current,hero:actor.side==='party',text:actor.name,state});
    }
    if(role==='dm')for(const note of notesFor(battle,map))found.push({key:'note:'+note.id,square:{x:note.x,y:note.y},note:note.id,text:note.title});
    return found;
  }

  function drawOverlay(surface){
    if(!overlay || !model || !document.createElementNS)return;
    const {battle,map,role}=model,tracker=battle.tracker,curtained=role!=='dm' && tracker?.curtain?.on;
    const view=viewOf(battle);
    // The frame is the DM's to move while they are looking after the players' screen.
    const framed=role==='dm' && !ui.collapsed && ui.tab==='players' && !model.moving && !['fog','point','place'].includes(model.dmTool);
    const live=view.follow || view.x===undefined ? api.camera?.()?.suggest?.(view) : view;
    const sight=role!=='dm' && model.fogged && tracker ? playerSight(battle,map) : null;
    overlay.draw({surface,map,known:sight && ((x,y)=>sight.visible.has(x+':'+y) || sight.remembered.has(x+':'+y)),areas:curtained ? [] : tracker?.areas,ping:Date.now()<pingUntil ? tracker?.ping : null,
      ruler:role==='dm' ? ruler : null,frame:framed ? live : null,brush:painting() ? stroke ?? hover : walkable()});
  }

  const shown=new Map();
  function place(){
    if(!model || !labels)return;
    const {map}=model,surface=document.querySelector('#play-grid');
    // The panel was drawn before the board was up: now that the camera can be aimed, say so.
    if(model.role==='dm' && ui.tab==='players' && !ui.collapsed && framed!==Boolean(api.camera?.()))return void render();
    if(!overlay.dragging)drawOverlay(surface);
    drawVeil(surface);
    const bounds=surface?.getBoundingClientRect(),frame=surface?.closest('.board-frame')?.getBoundingClientRect();
    const wanted=new Map(bounds && frame && bounds.width>1 ? marks().map(mark=>[mark.key,mark]) : []);
    for(const [key,el] of shown)if(!wanted.has(key) || !el.isConnected){el.remove();shown.delete(key);}
    if(!wanted.size)return;
    const projection=boardProjection(surface,map,bounds);
    const names=[];
    for(const [key,mark] of wanted){
      let el=shown.get(key);
      if(!el){
        el=document.createElement(mark.note ? 'button' : 'span');
        if(mark.note){el.type='button';el.dataset.note=mark.note;}
        labels.append(el);shown.set(key,el);
      }
      // A note named like a room in the book, "16. Wongo's Tomb", is pinned by its number.
      const number=mark.note ? /^\d+[A-Z]?(?=\.)/.exec(mark.text)?.[0] : null;
      const markup=mark.note ? '<i aria-hidden="true">'+(number ?? '✎')+'</i><span>'+escape(mark.text)+'</span>'
        : '<strong>'+escape(mark.text)+'</strong>'+(mark.state ? '<small>'+escape(mark.state)+'</small>' : '');
      if(el.dataset.markup!==markup){el.innerHTML=markup;el.dataset.markup=markup;}
      el.className=mark.note ? 'tm-pin' : 'tm-name'+(mark.current ? ' tm-current' : '')+(mark.hero ? ' tm-hero' : ' tm-foe');
      const [cx,cy]=cellCenter(map,mark.actor ?? mark.square),at=projection.point(cx,cy);
      const lift=mark.actor ? tokenRadius(map,mark.actor)*projection.scaleY : 0;
      const x=at.x,y=at.y-lift;
      el.hidden=x<frame.left || x>frame.right || y<frame.top || y>frame.bottom;
      el.style.left=x+'px';el.style.top=y+'px';
      if(!el.hidden && !mark.note)names.push({el,x,y,current:mark.current});
    }
    // Creatures standing together have their names stacked, the one whose turn it is nearest its own head.
    const placed=[];
    for(const name of names.sort((a,b)=>Number(b.current)-Number(a.current) || b.y-a.y)){
      const wide=name.el.offsetWidth,high=name.el.offsetHeight;
      let y=name.y,hit;
      while((hit=placed.find(other=>Math.abs(other.x-name.x)<(other.wide+wide)/2 && y>other.y-other.high && y-high<other.y)))y=hit.y-hit.high-2;
      name.el.style.top=y+'px';
      placed.push({x:name.x,y,wide,high});
    }
  }

  // ---- what the DM does ----
  function openNote(id){
    const note=notesFor(model.battle,model.map).find(item=>item.id===id);
    if(!note)return;
    noteDraft=note;
    draft.set('note-title',note.title);draft.set('note-text',note.text);
    redraw();
  }
  function newNote(square){
    noteDraft={x:square.x,y:square.y};
    draft.delete('note-title');draft.delete('note-text');
    redraw();
    card.querySelector('[data-key="note-title"]')?.focus();
  }
  const closeNote=()=>{noteDraft=null;draft.delete('note-title');draft.delete('note-text');redraw();};

  // ---- the fog ----
  // The players' screen is veiled to the square. The DM sees the same veil, thinly, while looking after it.
  function drawVeil(surface){
    if(!surface?.veil || !model)return;
    const {battle,map,role,dmTool}=model,dm=role==='dm',tracker=battle.tracker;
    const wanted=dm ? !ui.collapsed && ui.tab==='players' || dmTool==='fog' : model.fogged;
    if(!wanted || !tracker || tracker.fog==='all')return void surface.veil(null);
    const stamp=[role,map.key,tracker.fog,tracker.seen,tracker.shown,battle.wallRevision ?? 0,
      ...battle.actors.filter(actor=>actor.side==='party').map(actor=>actor.x+','+actor.y)].join('|');
    surface.veil(stamp,()=>{
      const {visible,remembered}=playerSight(battle,map);
      return (x,y)=>visible.has(x+':'+y) ? 1 : remembered.has(x+':'+y) ? (dm ? .7 : .45) : 0;
    },dm ? DM_VEIL : PLAYER_VEIL);
  }

  // On their own turn, a player sees on the board where their character can walk. Worked out once a move.
  let lit={stamp:'',brush:null};
  function walkable(){
    const {battle,map,role,table,mine}=model,up=role!=='dm' && table && battle.tracker?.round ? currentEntry(battle)?.id : null;
    if(!up || !mine?.includes(up))return null;
    const {tracker}=battle,stamp=[map.key,tracker.round,up,JSON.stringify(tracker.moves?.[up] ?? 0),tracker.seen,tracker.shown,tracker.fog,
      battle.wallRevision ?? 0,JSON.stringify(tracker.conditions?.[up] ?? 0),...battle.actors.map(actor=>actor.x+','+actor.y+','+actor.hp)].join('|');
    if(stamp!==lit.stamp){
      const cells=new Set(reachable(battle,map,up).keys());
      lit={stamp,brush:cells.size ? {cells,reach:true} : null};
    }
    return lit.brush;
  }

  // Click a room to show or hide it; drag to paint. What the first square was decides which.
  let stroke=null,hover=null;
  const painting=()=>model?.role==='dm' && model.dmTool==='fog';
  /** The square of floor under the pointer, if it is over the board at all; a wall means the floor beside it. */
  function underPointer(event){
    const surface=document.querySelector('#play-grid'),frame=surface?.closest('.board-frame') ?? surface;
    if(!surface?.pixelView || !frame.contains(event.target) || event.target.closest?.('button,input,select,.map-controls'))return null;
    const at=surface.pixelView.at(event.clientX,event.clientY),x=Math.floor(at.x),y=Math.floor(at.y);
    for(const [dx,dy] of [[0,0],[0,1],[1,0],[0,-1],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]])
      if(inMap(model.battle,model.map,x+dx,y+dy))return {x:x+dx,y:y+dy};
    return null;
  }
  const brush=(cells,open)=>change(battle=>paintFog(battle,model.map,cells,open),{undoable:false});
  function fogDown(event){
    if(!painting() || event.button!==0)return;
    const square=underPointer(event);
    // A drag that starts out in the dark still slides the map.
    if(!square)return;
    event.preventDefault();event.stopPropagation();
    stroke={pointer:event.pointerId,from:square,last:square,open:!shownTo(model.battle,model.map,square),cells:new Set(),dragged:false};
  }
  function fogMove(event){
    if(!painting())return;
    const square=underPointer(event);
    if(!stroke){
      if(!square){if(hover){hover=null;place();}return;}
      const open=!shownTo(model.battle,model.map,square);
      if(hover?.open===open && hover.cells.has(square.x+':'+square.y))return;
      hover={cells:roomCells(model.battle,model.map,square),open};
      return void place();
    }
    if(event.pointerId!==stroke.pointer)return;
    event.stopPropagation();
    const {last}=stroke;
    if(!square || square.x===last.x && square.y===last.y)return;
    // Every square on the way, so that a quick sweep leaves no gaps.
    const steps=Math.max(Math.abs(square.x-last.x),Math.abs(square.y-last.y));
    for(let i=0;i<=steps;i++)for(const cell of brushCells(model.battle,model.map,
      {x:Math.round(last.x+(square.x-last.x)*i/steps),y:Math.round(last.y+(square.y-last.y)*i/steps)}))stroke.cells.add(cell);
    stroke.last=square;stroke.dragged=true;
    place();
  }
  async function fogUp(event){
    if(!stroke || event.pointerId!==stroke.pointer)return;
    event.stopPropagation();
    const {open,cells,dragged,from}=stroke;
    stroke=hover=null;
    if(event.type==='pointercancel')return place();
    await brush(dragged ? cells : roomCells(model.battle,model.map,from),open);
    place();
  }
  // The click that follows a press on the board is spoken for too.
  function fogClick(event){
    if(painting() && underPointer(event)){event.preventDefault();event.stopPropagation();}
  }
  function fogKey(event){
    if(painting() && event.key==='Escape'){stroke=hover=null;api.cancel();}
  }
  const WATCHED=[['pointerdown',fogDown],['pointermove',fogMove],['pointerup',fogUp],['pointercancel',fogUp],['click',fogClick],['keydown',fogKey]];

  /** The map tools that belong to the panel: pointing, measuring, drawing areas and, on a flat board, fog. */
  async function mapClick(tool,square){
    if(tool==='fog')return void await brush(roomCells(model.battle,model.map,square),!shownTo(model.battle,model.map,square));
    if(tool==='point')return void await change(battle=>pingAt(battle,square),{undoable:false});
    if(tool==='measure'){ruler=ruler?.length===1 ? [ruler[0],square] : [square];redraw();return;}
    if(tool!=='area')return;
    const shape=draft.get('area-shape') ?? 'circle',size=Number(draft.get('area-size') ?? 20);
    if(aimed(shape) && !areaFrom){areaFrom=square;redraw();return;}
    const from=areaFrom ?? square;
    if(aimed(shape) && from.x===square.x && from.y===square.y)return;
    areaFrom=null;
    await change(battle=>addArea(battle,{shape,size,x:from.x,y:from.y,...(aimed(shape) && {tx:square.x,ty:square.y})}),{undoable:false});
  }

  const rolled=(label,expression)=>{
    const result=rollFormula(expression);
    if(!result){error='Write dice like 2d6+3.';return null;}
    ui.rolls.unshift({label,...result});ui.rolls.length=Math.min(ui.rolls.length,6);
    return result;
  };

  async function hurt(id,kind){
    const value=draft.get('hp:'+id),amount=value===undefined || value==='' ? NaN : Number(value);
    if(!Number.isSafeInteger(amount)){error='Type a number first.';return redraw();}
    if(!model.table){
      draft.delete('hp:'+id);
      api.play({damage:'dm-damage',heal:'dm-heal',set:'dm-set-hp',max:'dm-max-hp'}[kind],id,amount);
      return;
    }
    let dc=null;
    if(await change(battle=>{dc=changeHp(battle,id,kind,amount);})){
      draft.delete('hp:'+id);
      if(dc)owed.push({id,dc});
      redraw();
    }
  }

  /** Where the players' view would sit if the DM took it as it is. */
  const viewNow=()=>{
    const view=viewOf(model.battle),camera=api.camera?.();
    return view.follow || view.x===undefined ? camera?.suggest?.(view) : view;
  };
  async function aim(patch){
    await change(battle=>setView(battle,patch),{undoable:false});
  }

  async function click(event){
    const target=event.target.closest('[data-tm]');
    if(!target){
      const summary=event.target.closest('summary');
      if(summary)draft.set(summary.parentElement.dataset.key+'-open',!summary.parentElement.open);
      return;
    }
    event.preventDefault();
    const {tm:act,id,value}=target.dataset;
    if(act!=='remove')ui.removing='';
    error='';
    switch(act){
      case 'fold': ui.collapsed=!ui.collapsed;store(FOLDED,ui.collapsed ? '1' : '0');redraw();break;
      case 'order': ui.order=!ui.order;redraw();break;
      case 'tab': setTab(value);break;
      case 'screen': api.openScreen();break;
      case 'pick': ui.expanded=ui.expanded===id ? null : id;lastSelected=id;api.find(id);redraw();break;
      case 'find-pick': lastSelected=null;api.find(id);break;
      case 'tool': ruler=areaFrom=null;api.tool(value);break;
      case 'move': api.move(id);break;
      case 'move-alone': api.moveAlone();break;
      case 'dash': await change(battle=>setDash(battle,model.map,id,!turnMoves(battle,model.map,id)?.dash),{undoable:false});break;
      case 'move-back': await change(battle=>takeBack(battle,model.map,id),{undoable:false});break;
      case 'march-pick': ui.picked.has(id) ? ui.picked.delete(id) : ui.picked.add(id);redraw();break;
      // Sending those picked out, or everyone, is asking where to.
      case 'march': {
        const able=movableIds(model.battle,model.map),going=ui.picked.size ? able.filter(who=>ui.picked.has(who)) : able;
        if(!going.length)break;
        ui.picked.clear();api.move(going[0],going);redraw();
        break;
      }
      case 'tool-off': ruler=areaFrom=null;api.cancel();break;
      case 'find': api.find(id);break;
      case 'choose': api.choose({pick:value});break;
      case 'side': api.choose({side:value,keep:true});break;
      case 'roll': draft.set('init:'+id,String(rollInitiative(actorOf(id))));draft.set('use:'+id,true);redraw();break;
      case 'roll-all':
        for(const row of candidates(model))if(using(context(),row) && !initOf(context(),row.actor.id))draft.set('init:'+row.actor.id,String(rollInitiative(row.actor)));
        redraw();break;
      case 'show-all': ui.showAll=!ui.showAll;redraw();break;
      case 'start': {
        const c=context(),rows=candidates(model).filter(row=>using(c,row) && (row.likely || ui.showAll || draft.get('use:'+row.actor.id)));
        const blank=rows.filter(row=>!initOf(c,row.actor.id));
        if(blank.length){error='Still waiting on '+blank.map(row=>row.actor.name).join(', ')+'.';return redraw();}
        const entries=rows.map(({actor})=>({id:actor.id,init:Number(initOf(c,actor.id))}));
        if(await change(battle=>beginOrder(battle,entries))){
          for(const name of [...draft.keys()])if(/^(init|use):/.test(name))draft.delete(name);
          ui.expanded=null;ui.showAll=false;
          api.find(currentEntry(model.battle)?.id);redraw();
        }
        break;
      }
      case 'next':case 'back':
        if(await change(battle=>stepTurn(battle,act==='next' ? 1 : -1))){
          ui.expanded=null;lastSelected=currentEntry(model.battle)?.id;
          api.find(lastSelected);redraw();
        }
        break;
      case 'end': if(await change(battle=>endOrder(battle))){ui.adding=false;redraw();}break;
      case 'adding': ui.adding=!ui.adding;redraw();break;
      case 'join': {
        const chosen=panel.querySelector('[data-key="join"]')?.value,typed=draft.get('join-init'),actor=actorOf(chosen);
        if(!actor)break;
        const init=typed ? Number(typed) : rollInitiative(actor);
        if(await change(battle=>joinOrder(battle,chosen,init))){draft.delete('join');draft.delete('join-init');ui.adding=false;redraw();}
        break;
      }
      case 'leave': await change(battle=>leaveOrder(battle,id));break;
      case 'up':case 'down': await change(battle=>shiftOrder(battle,id,act==='up' ? -1 : 1));break;
      case 'stats': try{const html=await api.statBlock(id);stats=html && rollable(html);statRoll='';}catch(failure){error=failure.message;}redraw();break;
      case 'stats-close': stats='';redraw();break;
      case 'stat-roll': {
        const attack=/^[+−–-]/.test(value),result=rolled(attack ? 'To hit' : 'Damage',attack ? '1d20'+value.replace(/\s/g,'') : value);
        if(result)statRoll=(attack ? 'To hit: ' : value+': ')+result.total+'   ('+result.detail+')';
        redraw();break;
      }
      case 'die':case 'dice': {
        const expression=act==='die' ? value : draft.get('dice') ?? '';
        rolled(expression,expression);redraw();break;
      }
      case 'sheet': api.openSheet(id);break;
      case 'sheet-link': linked=api.sheetLink();redraw();card.querySelector('input')?.select();break;
      case 'link-close': linked='';redraw();break;
      case 'remove':
        if(ui.removing!==id){ui.removing=id;redraw();break;}
        ui.removing='';
        if(!model.table){api.play('dm-remove',id);break;}
        await change(battle=>{leaveOrder(battle,id);battle.actors=battle.actors.filter(item=>item.id!==id);},{undoable:false});
        break;
      case 'reveal-actor':
        if(!model.table){api.play('dm-reveal',id);break;}
        await change(battle=>{
          const actor=battle.actors.find(item=>item.id===id);
          if(!actor)return;
          if(actor.unrevealed)delete actor.unrevealed;else actor.unrevealed=true;
        },{undoable:false});
        break;
      case 'damage':case 'heal':case 'temp':case 'set':case 'max': await hurt(id,act);break;
      case 'condition-off': await change(battle=>toggleCondition(battle,id,value,false));break;
      case 'death': {
        const [kind,count]=value.split(':');
        await change(battle=>deathSave(battle,id,kind,Number(count)));break;
      }
      case 'legend': {
        const [kind,count]=value.split(':');
        await change(battle=>{((battle.tracker.legend??={})[id]??={})[kind]=Number(count);});
        break;
      }
      case 'spent': await change(battle=>{
        const spent=battle.tracker.spent??={},list=spent[id]??[];
        spent[id]=list.includes(value) ? list.filter(name=>name!==value) : [...list,value];
      });break;
      case 'recharge': {
        const actor=actorOf(id),gone=model.battle.tracker.spent?.[id] ?? [];
        const roll=1+Math.floor(Math.random()*6),back=(actor?.rechargeActions ?? []).filter(action=>gone.includes(action.name) && roll>=(action.min ?? 5)).map(action=>action.name);
        ui.rolls.unshift({label:actor?.name+' recharge',total:roll,detail:back.length ? back.join(', ')+' is ready again' : 'still spent'});
        await change(battle=>{const spent=battle.tracker.spent??={};spent[id]=(spent[id] ?? []).filter(name=>!back.includes(name));});
        break;
      }
      case 'undo': {
        const saved=undo.pop();
        if(saved){owed=[];await change(battle=>restore(battle,saved),{undoable:false});}
        break;
      }
      case 'aoe-saved': ui.saved.has(id) ? ui.saved.delete(id) : ui.saved.add(id);redraw();break;
      case 'aoe-clear': ui.hits.clear();ui.saved.clear();redraw();break;
      case 'aoe': {
        const amount=Number(draft.get('aoe-amount')),list=[...ui.hits];
        if(!draft.get('aoe-amount') || !Number.isSafeInteger(amount)){error='Type the damage first.';redraw();break;}
        const due=[];
        if(await change(battle=>{
          due.length=0;
          for(const who of list){
            if(!battle.actors.some(actor=>actor.id===who))continue;
            const dc=changeHp(battle,who,'damage',ui.saved.has(who) ? Math.floor(amount/2) : amount);
            if(dc)due.push({id:who,dc});
          }
        })){owed.push(...due);ui.hits.clear();ui.saved.clear();draft.delete('aoe-amount');draft.set('aoe-open',false);redraw();}
        break;
      }
      case 'area-hit': {
        const area=model.battle.tracker.areas?.find(item=>item.id===id);
        if(!area)break;
        ui.hits.clear();ui.saved.clear();
        for(const actor of inArea(model.battle,model.map,area))ui.hits.add(actor.id);
        draft.set('aoe-open',true);setTab('fight');
        panel.querySelector('[data-key="aoe-amount"]')?.focus();
        break;
      }
      case 'area-off': await change(battle=>removeArea(battle,id),{undoable:false});break;
      case 'follow': await aim({follow:true,across:undefined,azimuth:undefined,x:undefined,y:undefined});break;
      case 'aim':case 'view-mine': {
        const view=act==='view-mine' ? api.camera?.()?.mine() : viewNow();
        if(view)await aim({follow:false,...view});
        break;
      }
      case 'view-whole': await aim({follow:false,...api.camera?.()?.whole()});break;
      case 'curtain': await change(battle=>{
        battle.tracker.curtain={on:!battle.tracker.curtain?.on,text:String(draft.get('curtain-text') ?? battle.tracker.curtain?.text ?? '').slice(0,80)};
      },{undoable:false});break;
      case 'fog-all': await change(battle=>{battle.tracker.fog='all';},{undoable:false});break;
      case 'cover-all': await change(battle=>hideAll(battle),{undoable:false});break;
      case 'trap': await api.toggleTrap(id);redraw();break;
      case 'find-trap': api.find(id);break;
      case 'hero': {
        const hero={name:draft.get('hero-name'),hp:Number(draft.get('hero-hp')),ac:Number(draft.get('hero-ac') || 10),initiative:Number(draft.get('hero-init') || 0)};
        if(await api.addHero(hero,message=>{error=message;}))for(const name of ['hero-name','hero-hp','hero-ac','hero-init'])draft.delete(name);
        redraw();break;
      }
      case 'ability': api.play('dm-ability',id);break;
      case 'game-start': api.play('start');break;
      case 'game-end': api.play('end-initiative');break;
      case 'owed-kept': owed.shift();redraw();break;
      case 'owed-lost': {
        const {id:who}=owed.shift();
        await change(battle=>toggleCondition(battle,who,'Concentrating',false));break;
      }
      case 'note-close': closeNote();break;
      case 'note-delete': {
        const note=noteDraft;
        if(await change(battle=>removeNote(battle,model.map,note.id),{undoable:false}))closeNote();
        break;
      }
      case 'note-save': {
        const note={...noteDraft,title:draft.get('note-title') ?? '',text:draft.get('note-text') ?? ''};
        if(await change(battle=>saveNote(battle,model.map,note),{undoable:false}))closeNote();
        break;
      }
    }
  }

  // Heroes are dragged about the formation grid.
  let carried='';
  function dragStart(event){
    const token=event.target.closest?.('[data-march]');
    carried=token?.dataset.march ?? '';
    if(carried)event.dataTransfer?.setData('text/plain',carried);
  }
  function dragOver(event){
    if(carried && event.target.closest?.('[data-square]'))event.preventDefault();
  }
  async function drop(event){
    const square=carried && event.target.closest?.('[data-square]');
    if(!square)return;
    event.preventDefault();
    const id=carried,[col,row]=square.dataset.square.split(',').map(Number);
    carried='';
    await change(battle=>setPlace(battle,model.map,id,col,row),{undoable:false});
  }

  function input(event){
    const {key:name}=event.target.dataset;
    if(!name || event.target.type==='checkbox' || event.target.tagName==='SELECT')return;
    draft.set(name,event.target.value);
    if(name==='m-search')redraw();
  }

  async function changed(event){
    const field=event.target,name=field.dataset.key;
    if(!name)return;
    if(name==='auto'){
      ui.autoRoll=field.checked;
      store(AUTO,ui.autoRoll ? '1' : '0');
      if(ui.autoRoll)autoRoll();
    }else if(name==='table-mode'){
      if(!model.table)api.play('table-mode');
      else await change(battle=>setTableMode(battle,false),{undoable:false});
    }else if(name==='unseen')api.choose({unseen:field.checked,keep:true});
    else if(name==='paced')api.play('dm-pace');
    else if(name==='typing')api.play('manual-dice');
    else if(name.startsWith('use:')){draft.set(name,field.checked);if(ui.autoRoll)autoRoll();}
    else if(name.startsWith('aoe:')){
      const id=name.slice(4);
      if(field.checked)ui.hits.add(id);else{ui.hits.delete(id);ui.saved.delete(id);}
    }else if(['join','m-cr','area-shape'].includes(name))draft.set(name,field.value);
    else if(name==='map'){drawn=null;api.goToMap(field.value);}
    else if(name==='walking')await change(battle=>setWalking(battle,model.map,field.checked),{undoable:false});
    else if(name==='together')await change(battle=>setTogether(battle,field.checked),{undoable:false});
    else if(name.startsWith('condition:')){
      if(field.value)await change(battle=>toggleCondition(battle,name.slice(10),field.value,true));
    }else if(name.startsWith('order:')){
      const value=Number(field.value);
      draft.delete(name);
      if(field.value!=='')await change(battle=>setInitiative(battle,name.slice(6),value));
    }else return;
    redraw();
  }

  // With the box ticked, each monster in the fight being set up has a number as soon as it is listed.
  function autoRoll(){
    if(!model?.table || model.role!=='dm' || model.battle.tracker.round)return false;
    const c=context();
    let added=false;
    for(const row of candidates(model))if(row.actor.side!=='party' && (row.likely || ui.showAll || draft.get('use:'+row.actor.id)) && using(c,row) && !initOf(c,row.actor.id)){
      draft.set('init:'+row.actor.id,String(rollInitiative(row.actor)));added=true;
    }
    return added;
  }

  function key(event){
    // Nothing typed here is meant for the board behind it.
    event.stopPropagation();
    if(event.key!=='Enter' || event.target.tagName!=='INPUT')return;
    event.preventDefault();
    const name=event.target.dataset.key ?? '';
    const press=act=>panel.querySelector('[data-tm="'+act+'"]')?.click();
    if(name.startsWith('hp:'))void hurt(name.slice(3),'damage');
    else if(name.startsWith('init:')){
      const boxes=[...panel.querySelectorAll('[data-key^="init:"]')];
      boxes[boxes.indexOf(event.target)+1]?.focus();
    }else if(name.startsWith('order:'))event.target.blur();
    else if(name==='dice')press('dice');
    else if(name==='aoe-amount')press('aoe');
    else if(name==='join-init')press('join');
    else if(name==='m-search')panel.querySelector('[data-tm="choose"]')?.click();
  }

  return {
    /**
     * next: {battle, map, role: 'dm'|'player'|'screen', table, selectedId, dmTool, moving, visible, shared,
     * dark, mine, pick, side, unseen, game}
     */
    sync(next){
      if(!next){close();return;}
      mount();
      // What could be undone, or was being asked, was about the map just left.
      if(model && model.map.key!==next.map.key){undo.length=0;clearMap();draft.clear();drawn=cardDrawn=null;}
      // Whatever happened to be selected when the sheet first opens was not picked by the DM.
      if(!model)lastSelected=next.selectedId;
      const fresh=model?.battle!==next.battle;
      if(next.dmTool!==model?.dmTool){if(next.dmTool!=='measure')ruler=null;if(next.dmTool!=='area')areaFrom=null;}
      model=next;
      // A creature clicked on the map opens its row, and joins the fight being set up.
      if(next.selectedId && next.selectedId!==lastSelected){
        lastSelected=next.selectedId;
        if(next.role==='dm'){
          ui.expanded=next.selectedId;
          if(next.table && !next.battle.tracker.round && next.battle.actors.find(actor=>actor.id===next.selectedId)?.side!=='neutral')draft.set('use:'+next.selectedId,true);
        }
      }
      // A new pointing shows for a few seconds; one already there when the screen opens does not.
      const ping=next.battle.tracker?.ping?.n ?? 0;
      if(pingSeen!==null && ping>pingSeen){
        pingUntil=Date.now()+PING_MS;
        clearTimeout(pingTimer);
        pingTimer=setTimeout(()=>place(),PING_MS+50);
      }
      pingSeen=ping;
      if(fresh)drawn=cardDrawn=null;
      if(ui.autoRoll && next.role==='dm' && autoRoll())drawn=null;
      render();
    },
    place,
    newNote,
    mapClick,
  };
}
