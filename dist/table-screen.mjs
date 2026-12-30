// What table mode puts on the screen: the DM's score sheet, the same list without controls for everyone
// else, names over the tokens and the DM's pinned notes. It keeps its own elements on the page, so a board
// redraw never takes the cursor out of a box the DM is typing in.
import {cellCenter} from './map-grid.mjs';
import {tokenRadius} from './actor-space.mjs';
import {boardProjection} from './board-views.mjs';
import {escape} from './format.mjs';
import {CONDITIONS,NOTE_LENGTH,beginOrder,changeHp,conditionsOf,coverAll,currentEntry,deathSave,endOrder,healthWord,initiativeBonus,
  joinOrder,leaveOrder,nextEntry,notesFor,out,partySight,removeNote,restore,rollInitiative,saveNote,setInitiative,setTableMode,
  shiftOrder,snapshot,stepTurn,toggleCondition} from './table-mode.mjs';

const AUTO='wayfarer-table-roll-monsters';
const signed=value=>value<0 ? '−'+-value : '+'+value;
const button=(label,act,{id,value,pressed,disabled,kind='',title}={})=>'<button type="button" class="tm-button '+kind+'" data-tm="'+act+'"'+
  (id===undefined ? '' : ' data-id="'+escape(id)+'"')+(value===undefined ? '' : ' data-value="'+escape(value)+'"')+
  (pressed===undefined ? '' : ' aria-pressed="'+pressed+'"')+(disabled ? ' disabled' : '')+(title ? ' title="'+escape(title)+'"' : '')+'>'+label+'</button>';

/**
 * `api`: act(change) saves a change to the room and resolves true once it is in; tool(name), find(id),
 * openScreen(), addHero(data), traps(), toggleTrap(id) and statBlock(id).
 */
export function createTableScreen(api){
  let model=null,panel=null,card=null,labels=null,drawn='',cardDrawn='',expanded=null,lastSelected=null,showAll=false,adding=false;
  let error='',owed=[],noteDraft=null,collapsed=false,autoRoll=false,stats='',removing='';
  const draft=new Map(),undo=[];
  try{autoRoll=localStorage.getItem(AUTO)==='1';}catch{/* storage unavailable */}

  function mount(){
    if(panel?.isConnected)return;
    panel=Object.assign(document.createElement('aside'),{className:'tm-panel'});
    card=Object.assign(document.createElement('div'),{className:'tm-card-host'});
    labels=Object.assign(document.createElement('div'),{className:'tm-labels'});
    for(const node of [panel,card])node.addEventListener('click',click);
    for(const node of [panel,card]){
      node.addEventListener('input',input);
      node.addEventListener('change',changed);
      node.addEventListener('keydown',key);
    }
    labels.addEventListener('click',event=>{
      const pin=event.target.closest('[data-note]');
      if(pin)openNote(pin.dataset.note);
    });
    document.body.append(labels,panel,card);
    drawn=cardDrawn='';
  }

  function close(){
    panel?.remove();card?.remove();labels?.remove();
    panel=card=labels=null;
    document.body.classList.remove('tm-open','tm-players','tm-folded');
    model=null;draft.clear();undo.length=0;owed=[];noteDraft=null;expanded=null;error='';stats='';removing='';
  }

  const actorOf=id=>model.battle.actors.find(actor=>actor.id===id);

  /** Runs a change to the tracker, keeping what it replaced for Undo. */
  async function change(run,{undoable=true}={}){
    let before;
    error='';
    const ok=await api.act(battle=>{
      if(undoable && battle.tracker)before=snapshot(battle);
      run(battle);
    },message=>{error=message;});
    if(ok && before){undo.push(before);if(undo.length>30)undo.shift();}
    render();
    return ok;
  }

  // The creatures that would join a new fight: the party, and whatever it can see.
  function candidates(){
    const {battle,map}=model,sight=partySight(battle,map);
    const here=battle.actors.filter(actor=>Number.isInteger(actor.x) && (actor.sceneKey ?? map.key)===map.key &&
      !out(actor));
    // A bystander is left out until the DM ticks them: sometimes the talking stops.
    return here.map(actor=>({actor,likely:actor.side==='party' || actor.side!=='neutral' && !actor.unrevealed && sight.has(actor.x+':'+actor.y)}));
  }
  const using=({actor,likely})=>draft.get('use:'+actor.id) ?? likely;
  const rollFor=actor=>draft.set('init:'+actor.id,String(rollInitiative(actor)));

  // ---- the DM's panel ----
  const conditionChips=(id,controls)=>conditionsOf(model.battle,id).map(name=>controls
    ? button(escape(name)+' ✕','condition-off',{id,value:name,kind:'tm-chip',title:'Remove '+name})
    : '<span class="tm-chip">'+escape(name)+'</span>').join('');

  const hpText=actor=>actor.hp+' / '+actor.maxHp+(actor.tempHp ? ' +'+actor.tempHp : '');

  function sheet(actor,inOrder){
    const id=actor.id,saves=model.battle.tracker.saves?.[id] ?? {s:0,f:0};
    const pips=(kind,count)=>[1,2,3].map(n=>button(n<=count ? (kind==='success' ? '✓' : '✗') : '·','death',
      {id,value:kind+':'+(n===count ? n-1 : n),kind:'tm-pip tm-'+kind,title:kind==='success' ? 'Death save passed' : 'Death save failed'})).join('');
    return '<div class="tm-sheet">'+
      '<div class="tm-row">'+button('Move on the map','move',{id})+button('Find','find',{id})+
        (actor.side!=='party' && actor.statName ? button('Stat block','stats',{id,kind:'tm-primary'}) : '')+'</div>'+
      '<div class="tm-row tm-hp"><input type="number" inputmode="numeric" min="0" max="9999" placeholder="HP" aria-label="Hit points to change" data-key="hp:'+escape(id)+'">'+
        button('Damage','damage',{id,kind:'tm-harm'})+button('Heal','heal',{id,kind:'tm-help'})+button('Temp','temp',{id,title:'Temporary hit points'})+
        button('Set','set',{id,title:'Set current hit points'})+'</div>'+
      (actor.side==='party' && actor.hp<=0 ? '<div class="tm-row tm-deaths"><span>Death saves</span>'+pips('success',saves.s)+pips('failure',saves.f)+'</div>' : '')+
      '<div class="tm-row">'+conditionChips(id,true)+'<select aria-label="Add a condition" data-key="condition:'+escape(id)+'"><option value="">+ Condition</option>'+
        CONDITIONS.filter(name=>!conditionsOf(model.battle,id).includes(name)).map(name=>'<option>'+name+'</option>').join('')+'</select></div>'+
      '<div class="tm-row">'+(inOrder && model.battle.tracker.round ? button('↑','up',{id,title:'Act earlier'})+button('↓','down',{id,title:'Act later'})+
        button('Take out of the order','leave',{id}) : '')+
        (actor.side!=='party' ? button(actor.unrevealed ? 'Show to players' : 'Hide from players','reveal-actor',{id})+
          button(removing===id ? 'Really remove?' : 'Remove','remove',{id,kind:'tm-harm'}) : '')+'</div>'+
    '</div>';
  }

  function dmRow(item){
    const actor=actorOf(item.id);
    if(!actor)return '';
    const current=currentEntry(model.battle)?.id===actor.id,open=expanded===actor.id;
    return '<li class="tm-entry'+(current ? ' tm-current' : '')+(out(actor) ? ' tm-out' : '')+(actor.side==='party' ? ' tm-hero' : ' tm-foe')+'">'+
      '<div class="tm-line"><input class="tm-init" type="number" aria-label="Initiative of '+escape(actor.name)+'" data-key="order:'+escape(actor.id)+'" data-value="'+escape(item.init)+'">'+
      '<button type="button" class="tm-who" data-tm="pick" data-id="'+escape(actor.id)+'" aria-expanded="'+open+'"><strong>'+escape(actor.name)+
        (actor.unrevealed ? ' <em>hidden</em>' : '')+'</strong><span>'+escape(hpText(actor))+' HP · AC '+escape(actor.ac)+
        (actor.hp<=0 ? ' · '+(actor.dead ? 'Dead' : actor.stable ? 'Stable' : 'Down') : '')+'</span></button></div>'+
      (open ? sheet(actor,true) : '<div class="tm-row tm-tags">'+conditionChips(actor.id,false)+'</div>')+'</li>';
  }

  function setup(){
    const rows=candidates(),shown=rows.filter(row=>row.likely || showAll || using(row));
    if(autoRoll)for(const row of shown)if(row.actor.side!=='party' && using(row) && !draft.get('init:'+row.actor.id))rollFor(row.actor);
    return '<p class="tm-hint">Type each player’s total, or let the game roll. Click a creature on the map to add it.</p>'+
      '<label class="tm-check"><input type="checkbox" data-key="auto"'+(autoRoll ? ' checked' : '')+'> Roll the monsters’ initiative for me</label>'+
      '<ul class="tm-list">'+shown.map(row=>{const {actor}=row,used=using(row);
        return '<li class="tm-entry '+(actor.side==='party' ? 'tm-hero' : 'tm-foe')+(used ? '' : ' tm-unused')+'"><div class="tm-line">'+
          '<input type="checkbox" aria-label="'+escape(actor.name)+' is in this fight" data-key="use:'+escape(actor.id)+'"'+(used ? ' checked' : '')+'>'+
          '<button type="button" class="tm-who" data-tm="pick" data-id="'+escape(actor.id)+'" aria-expanded="'+(expanded===actor.id)+'"><strong>'+escape(actor.name)+
            (actor.unrevealed ? ' <em>hidden</em>' : '')+'</strong><span>'+
          escape(hpText(actor))+' HP · '+escape(signed(initiativeBonus(actor)))+' initiative</span></button>'+
          '<input class="tm-init" type="number" placeholder="–" aria-label="Initiative of '+escape(actor.name)+'" data-key="init:'+escape(actor.id)+'">'+
          button('🎲','roll',{id:actor.id,title:'Roll d20 '+signed(initiativeBonus(actor))})+'</div>'+
          (expanded===actor.id ? sheet(actor,false) : '')+'</li>';}).join('')+'</ul>'+
      '<div class="tm-row">'+button('Roll the blank ones','roll-all')+(rows.some(row=>!row.likely) ?
        button(showAll ? 'Only creatures in sight' : 'Every creature on the map','show-all') : '')+'</div>'+
      '<div class="tm-row">'+button('Start the fight','start',{kind:'tm-primary',disabled:!shown.some(using)})+
        (undo.length ? button('Undo','undo') : '')+'</div>';
  }

  function running(){
    const {battle}=model,next=nextEntry(battle);
    const outside=model.selectedId && !battle.tracker.list.some(item=>item.id===model.selectedId) ? actorOf(model.selectedId) : null;
    const waiting=candidates().filter(({actor})=>!battle.tracker.list.some(item=>item.id===actor.id))
      .sort((a,b)=>Number(b.likely)-Number(a.likely));
    const pick=draft.get('join') ?? waiting.find(row=>row.actor.id===outside?.id)?.actor.id ?? waiting[0]?.actor.id;
    return '<div class="tm-turns">'+button('◀ Back','back',{title:'Previous turn'})+button('Next turn ▶','next',{kind:'tm-primary'})+'</div>'+
      (next ? '<p class="tm-hint">Next: <strong>'+escape(actorOf(next.id)?.name ?? '')+'</strong></p>' : '')+
      '<ul class="tm-list">'+battle.tracker.list.map(dmRow).join('')+'</ul>'+
      (adding && waiting.length ? '<div class="tm-row tm-join"><select aria-label="Creature to add" data-key="join">'+waiting.map(({actor})=>
          '<option value="'+escape(actor.id)+'"'+(actor.id===pick ? ' selected' : '')+'>'+escape(actor.name)+'</option>').join('')+'</select>'+
        '<input class="tm-init" type="number" placeholder="roll" aria-label="Their initiative" data-key="join-init">'+button('Add','join',{kind:'tm-primary'})+
        '<p class="tm-hint">Leave the number blank to roll it.</p></div>' : '')+
      '<div class="tm-row">'+(waiting.length ? button('Add to the fight','adding',{pressed:adding}) : '')+
        button('Undo','undo',{disabled:!undo.length})+button('End the fight','end')+'</div>';
  }

  function tools(){
    const {battle,dmTool}=model,fog=battle.tracker.fog ?? 'party',traps=api.traps();
    const option=(value,label)=>'<option value="'+value+'"'+(fog===value ? ' selected' : '')+'>'+label+'</option>';
    return '<section class="tm-section"><h3>On the map</h3><div class="tm-row">'+
        button('Move','tool',{value:'move',pressed:dmTool==='move',title:'Click a creature, then where it goes'})+
        button('Add monsters','tool',{value:'place',pressed:dmTool==='place'})+
        button('Pin a note','tool',{value:'note',pressed:dmTool==='note',title:'Only you see notes'})+'</div></section>'+
      '<section class="tm-section"><h3>Players see</h3><select aria-label="What the players’ screen shows" data-key="fog">'+
        option('party','What the party has walked past')+option('manual','Only what I uncover')+option('all','The whole map')+'</select>'+
        (fog==='all' ? '' : '<div class="tm-row">'+button('Uncover','tool',{value:'reveal',pressed:dmTool==='reveal',title:'Click a square to show all that can be seen from it'})+
          button('Cover','tool',{value:'cover',pressed:dmTool==='cover',title:'Click a square to hide what can be seen from it'})+
          button('Cover all','cover-all')+'</div>')+'</section>'+
      (traps.length ? '<details class="tm-section" data-key="traps"'+(draft.get('traps-open') ? ' open' : '')+'><summary>Traps ('+traps.length+')</summary><ul class="tm-traps">'+
        traps.map(trap=>'<li><span>'+escape(trap.label)+'</span>'+button('Find','find-trap',{id:trap.id})+
          button(trap.shown ? 'Hide' : 'Show players','trap',{id:trap.id,pressed:trap.shown})+'</li>').join('')+'</ul></details>' : '')+
      '<details class="tm-section" data-key="hero"'+(draft.get('hero-open') ? ' open' : '')+'><summary>Add a player on paper</summary>'+
        '<p class="tm-hint">For someone whose character sheet isn’t in Wayfarer.</p><div class="tm-form">'+
        '<input data-key="hero-name" placeholder="Name" aria-label="Character name" maxlength="40">'+
        '<input data-key="hero-hp" type="number" min="1" placeholder="Max HP" aria-label="Maximum hit points">'+
        '<input data-key="hero-ac" type="number" min="1" placeholder="AC" aria-label="Armour class">'+
        '<input data-key="hero-init" type="number" placeholder="Init +" aria-label="Initiative bonus">'+
        button('Add to the map','hero',{kind:'tm-primary'})+'</div></details>'+
      '<section class="tm-section"><div class="tm-row">'+button('Leave table mode','off')+'</div></section>';
  }

  function dmHtml(){
    const {battle}=model,round=battle.tracker.round;
    const outside=model.selectedId && round && !battle.tracker.list.some(item=>item.id===model.selectedId) ? actorOf(model.selectedId) : null;
    const loose=!round && model.selectedId && expanded!==model.selectedId && !candidates().some(row=>row.actor.id===model.selectedId) ? actorOf(model.selectedId) : null;
    const picked=outside ?? loose;
    return '<header><h2>'+(round ? 'Round '+escape(round) : 'Initiative')+'</h2>'+button('Players’ screen ⧉','screen',{disabled:!model.shared,title:model.shared ? 'Open the view your players watch' : 'Open a room first'})+
        button(collapsed ? '‹' : '›','fold',{title:collapsed ? 'Show the tracker' : 'Fold the tracker away'})+'</header>'+
      '<div class="tm-body" data-scroll>'+(error ? '<p class="tm-error" role="alert">'+escape(error)+'</p>' : '')+
      (picked ? '<div class="tm-entry tm-picked"><div class="tm-line"><span class="tm-who"><strong>'+escape(picked.name)+'</strong><span>'+escape(hpText(picked))+' HP · AC '+escape(picked.ac)+'</span></span></div>'+sheet(picked,false)+'</div>' : '')+
      (round ? running() : setup())+tools()+'</div>';
  }

  // ---- everyone else ----
  function watcherHtml(){
    const {battle,visible}=model,round=battle.tracker.round,current=currentEntry(battle)?.id,next=round ? nextEntry(battle)?.id : null;
    const items=round ? battle.tracker.list.map(item=>({item,actor:actorOf(item.id)})) :
      battle.actors.filter(actor=>actor.side==='party').map(actor=>({actor}));
    return '<header><h2>'+(round ? 'Round '+escape(round) : 'The party')+'</h2></header><div class="tm-body" data-scroll><ul class="tm-list">'+
      items.map(({item,actor})=>{
        if(!actor || actor.side!=='party' && actor.unrevealed)return '';
        const seen=actor.side==='party' || !visible || visible.has(actor.id);
        if(!seen && !item)return '';
        return '<li class="tm-entry'+(actor.id===current ? ' tm-current' : '')+(out(actor) ? ' tm-out' : '')+(actor.side==='party' ? ' tm-hero' : ' tm-foe')+'">'+
          '<div class="tm-line">'+(item ? '<b class="tm-init">'+escape(item.init)+'</b>' : '')+'<span class="tm-who"><strong>'+escape(seen ? actor.name : 'Something unseen')+
          (actor.id===next ? ' <em>next</em>' : '')+'</strong><span>'+(!seen ? '' : actor.side==='party' ? escape(hpText(actor))+' HP' : healthWord(actor))+'</span></span></div>'+
          (seen ? '<div class="tm-row tm-tags">'+conditionChips(actor.id,false)+'</div>' : '')+'</li>';}).join('')+'</ul></div>';
  }

  // ---- cards over the top of the board ----
  function cardHtml(){
    const {battle,role,dmTool,moving}=model;
    if(noteDraft && role==='dm')return '<form class="tm-card tm-note" aria-label="Note"><input data-key="note-title" placeholder="Title" aria-label="Note title" maxlength="80">'+
      '<textarea data-key="note-text" rows="18" placeholder="Only you see this." aria-label="Note text" maxlength="'+NOTE_LENGTH+'"></textarea>'+
      '<div class="tm-row">'+button('Save','note-save',{kind:'tm-primary'})+button('Close','note-close')+(noteDraft.id ? button('Delete','note-delete') : '')+'</div></form>';
    if(owed.length && role==='dm'){
      const {id,dc}=owed[0],actor=actorOf(id);
      if(actor)return '<div class="tm-card tm-ask" role="alertdialog" aria-label="Concentration"><p><strong>'+escape(actor.name)+'</strong> is concentrating: Constitution save, <strong>DC '+dc+'</strong>.</p>'+
        '<div class="tm-row">'+button('Kept it','owed-kept',{kind:'tm-primary'})+button('Lost it','owed-lost',{kind:'tm-harm'})+'</div></div>';
    }
    if(stats && role==='dm')return '<div class="tm-card tm-stats" role="dialog" aria-label="Stat block"><div data-scroll>'+stats+'</div>'+
      '<div class="tm-row">'+button('Close','stats-close',{kind:'tm-primary'})+'</div></div>';
    // What the next click on the map will do, said where it cannot be missed.
    const hint=role!=='dm' ? '' : moving ? 'Click where <strong>'+escape(actorOf(moving)?.name ?? '')+'</strong> should go.' :
      dmTool==='note' ? 'Click the square to pin a note on.' : dmTool==='reveal' ? 'Click a square: players see everything visible from it.' :
      dmTool==='cover' ? 'Click a square to hide everything visible from it.' : dmTool==='place' ? 'Click the map to put the creature down.' : '';
    if(hint)return '<div class="tm-prompt" role="status"><span>'+hint+'</span>'+button(moving ? 'Cancel' : 'Done','tool-off')+'</div>';
    if(role!=='dm' && battle.tracker.round){
      const item=currentEntry(battle),actor=item && actorOf(item.id);
      if(actor)return '<div class="tm-banner" role="status">'+(actor.side!=='party' && (actor.unrevealed || model.visible && !model.visible.has(actor.id))
        ? 'The DM’s turn' : escape(actor.name)+'’s turn')+'</div>';
    }
    return '';
  }

  // Redraws a container only when what it says has changed, and leaves the box being typed in as it was.
  function paint(host,html){
    const active=host.contains(document.activeElement) ? document.activeElement : null;
    const key=active?.dataset.key ?? null,caret=active && ['text','textarea'].includes(active.type) ? [active.selectionStart,active.selectionEnd] : null;
    const scroll=host.querySelector('[data-scroll]')?.scrollTop ?? 0;
    host.innerHTML=html;
    for(const field of host.querySelectorAll('input:not([type=checkbox]),textarea')){
      const value=draft.get(field.dataset.key) ?? field.dataset.value;
      if(value!==undefined)field.value=value;
    }
    const body=host.querySelector('[data-scroll]');
    if(body)body.scrollTop=scroll;
    if(key){
      const again=host.querySelector('[data-key="'+CSS.escape(key)+'"]');
      again?.focus({preventScroll:true});
      if(again && caret)again.setSelectionRange(...caret);
    }
  }

  function render(){
    if(!model || !panel)return;
    const html=model.role==='dm' ? dmHtml() : watcherHtml();
    if(html!==drawn)paint(panel,drawn=html);
    const over=cardHtml();
    if(over!==cardDrawn)paint(card,cardDrawn=over);
    document.body.classList.add('tm-open');
    document.body.classList.toggle('tm-players',model.role==='screen');
    document.body.classList.toggle('tm-folded',collapsed && model.role==='dm');
    place();
  }

  // ---- names and notes on the map ----
  function marks(){
    const {battle,map,role,visible}=model,current=currentEntry(battle)?.id,out_=[];
    const listed=new Set(battle.tracker.list.map(item=>item.id));
    // Close in, the board's own plates already name everyone, so only whose turn it is needs saying.
    const plated=Boolean(document.querySelector('.board-frame .crypt-labels:not(.far)'));
    for(const actor of battle.actors){
      if(plated && actor.id!==current)continue;
      if(!Number.isInteger(actor.x) || (actor.sceneKey ?? map.key)!==map.key)continue;
      if(!listed.has(actor.id) && actor.side!=='party' && actor.id!==model.selectedId)continue;
      if(role!=='dm' && (actor.side!=='party' && (actor.unrevealed || visible && !visible.has(actor.id))))continue;
      const state=role==='dm' ? actor.hp+'/'+actor.maxHp : actor.side==='party' ? '' : healthWord(actor);
      out_.push({key:actor.id,actor,current:actor.id===current,hero:actor.side==='party',text:actor.name,state});
    }
    if(role==='dm')for(const note of notesFor(battle,map))out_.push({key:'note:'+note.id,square:{x:note.x,y:note.y},note:note.id,text:note.title});
    return out_;
  }

  const shown=new Map();
  function place(){
    if(!model || !labels)return;
    const {map}=model,surface=document.querySelector('#play-grid');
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
    cardDrawn='';render();
  }
  function newNote(square){
    noteDraft={x:square.x,y:square.y};
    draft.delete('note-title');draft.delete('note-text');
    cardDrawn='';render();
    card.querySelector('[data-key="note-title"]')?.focus();
  }
  const closeNote=()=>{noteDraft=null;draft.delete('note-title');draft.delete('note-text');render();};

  function amountFor(id){
    const value=draft.get('hp:'+id);
    return value===undefined || value==='' ? NaN : Number(value);
  }
  async function hurt(id,kind){
    const amount=amountFor(id);
    if(!Number.isSafeInteger(amount)){error='Type a number first.';return render();}
    let dc=null;
    if(await change(battle=>{dc=changeHp(battle,id,kind,amount);})){
      draft.delete('hp:'+id);
      if(dc)owed.push({id,dc});
      drawn='';render();
    }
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
    switch(act){
      case 'fold': collapsed=!collapsed;render();break;
      case 'screen': api.openScreen();break;
      case 'pick': expanded=expanded===id ? null : id;lastSelected=id;api.find(id);render();break;
      case 'tool': api.tool(value);break;
      case 'move': api.move(id);break;
      case 'tool-off': api.cancel();break;
      case 'find': api.find(id);break;
      case 'roll': rollFor(actorOf(id));draft.set('use:'+id,true);drawn='';render();break;
      case 'roll-all':
        for(const row of candidates())if(using(row) && !draft.get('init:'+row.actor.id) && (row.likely || showAll || draft.get('use:'+row.actor.id)))rollFor(row.actor);
        drawn='';render();break;
      case 'show-all': showAll=!showAll;render();break;
      case 'start': {
        const rows=candidates().filter(row=>using(row) && (row.likely || showAll || draft.get('use:'+row.actor.id)));
        const blank=rows.filter(row=>!draft.get('init:'+row.actor.id));
        if(blank.length){error='Still waiting on '+blank.map(row=>row.actor.name).join(', ')+'.';return render();}
        const entries=rows.map(({actor})=>({id:actor.id,init:Number(draft.get('init:'+actor.id))}));
        if(await change(battle=>beginOrder(battle,entries))){
          for(const name of [...draft.keys()])if(/^(init|use):/.test(name))draft.delete(name);
          expanded=null;showAll=false;
          api.find(currentEntry(model.battle)?.id);render();
        }
        break;
      }
      case 'next':case 'back':
        if(await change(battle=>stepTurn(battle,act==='next' ? 1 : -1))){
          expanded=null;lastSelected=currentEntry(model.battle)?.id;
          api.find(lastSelected);render();
        }
        break;
      case 'end': if(await change(battle=>endOrder(battle))){adding=false;render();}break;
      case 'adding': adding=!adding;render();break;
      case 'join': {
        const chosen=panel.querySelector('[data-key="join"]')?.value,typed=draft.get('join-init'),actor=actorOf(chosen);
        if(!actor)break;
        const init=typed ? Number(typed) : rollInitiative(actor);
        if(await change(battle=>joinOrder(battle,chosen,init))){draft.delete('join');draft.delete('join-init');adding=false;render();}
        break;
      }
      case 'leave': await change(battle=>leaveOrder(battle,id));break;
      case 'up':case 'down': await change(battle=>shiftOrder(battle,id,act==='up' ? -1 : 1));break;
      case 'stats': try{stats=await api.statBlock(id);error='';}catch(failure){error=failure.message;}render();break;
      case 'stats-close': stats='';render();break;
      case 'remove':
        if(removing!==id){removing=id;render();break;}
        removing='';
        await change(battle=>{leaveOrder(battle,id);battle.actors=battle.actors.filter(item=>item.id!==id);},{undoable:false});
        break;
      case 'reveal-actor': await change(battle=>{
        const actor=battle.actors.find(item=>item.id===id);
        if(!actor)return;
        if(actor.unrevealed)delete actor.unrevealed;else actor.unrevealed=true;
      },{undoable:false});break;
      case 'damage':case 'heal':case 'temp':case 'set': await hurt(id,act);break;
      case 'condition-off': await change(battle=>toggleCondition(battle,id,value,false));break;
      case 'death': {
        const [kind,count]=value.split(':');
        await change(battle=>deathSave(battle,id,kind,Number(count)));break;
      }
      case 'undo': {
        const saved=undo.pop();
        if(saved){owed=[];await change(battle=>restore(battle,saved),{undoable:false});}
        break;
      }
      case 'cover-all': await change(battle=>coverAll(battle),{undoable:false});break;
      case 'trap': await api.toggleTrap(id);render();break;
      case 'find-trap': api.find(id);break;
      case 'hero': {
        const hero={name:draft.get('hero-name'),hp:Number(draft.get('hero-hp')),ac:Number(draft.get('hero-ac') || 10),initiative:Number(draft.get('hero-init') || 0)};
        error='';
        if(await api.addHero(hero,message=>{error=message;}))for(const name of ['hero-name','hero-hp','hero-ac','hero-init'])draft.delete(name);
        drawn='';render();break;
      }
      case 'off': await change(battle=>setTableMode(battle,false),{undoable:false});break;
      case 'owed-kept': owed.shift();render();break;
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

  function input(event){
    const {key:name}=event.target.dataset;
    if(name && event.target.type!=='checkbox' && event.target.tagName!=='SELECT')draft.set(name,event.target.value);
  }

  async function changed(event){
    const field=event.target,name=field.dataset.key;
    if(!name)return;
    if(name==='auto'){
      autoRoll=field.checked;
      try{localStorage.setItem(AUTO,autoRoll ? '1' : '0');}catch{/* storage unavailable */}
    }else if(name.startsWith('use:'))draft.set(name,field.checked);
    else if(name==='join')draft.set(name,field.value);
    else if(name==='fog')await change(battle=>{battle.tracker.fog=field.value;},{undoable:false});
    else if(name.startsWith('condition:')){
      if(field.value)await change(battle=>toggleCondition(battle,name.slice(10),field.value,true));
    }else if(name.startsWith('order:')){
      const value=Number(field.value);
      draft.delete(name);
      if(field.value!=='')await change(battle=>setInitiative(battle,name.slice(6),value));
      drawn='';
    }else return;
    render();
  }

  function key(event){
    // Nothing typed here is meant for the board behind it.
    event.stopPropagation();
    if(event.key!=='Enter' || event.target.tagName!=='INPUT')return;
    event.preventDefault();
    const name=event.target.dataset.key ?? '';
    if(name.startsWith('hp:'))void hurt(name.slice(3),'damage');
    else if(name.startsWith('init:')){
      const boxes=[...panel.querySelectorAll('[data-key^="init:"]')];
      boxes[boxes.indexOf(event.target)+1]?.focus();
    }else if(name.startsWith('order:'))event.target.blur();
  }

  return {
    /** next: {battle, map, role: 'dm'|'player'|'screen', selectedId, dmTool, visible, shared} */
    sync(next){
      if(!next){close();return;}
      mount();
      // Whatever happened to be selected when the sheet first opens was not picked by the DM.
      if(!model)lastSelected=next.selectedId;
      const fresh=model?.battle!==next.battle;
      model=next;
      // A creature clicked on the map opens its row, and joins the fight being set up.
      if(next.selectedId && next.selectedId!==lastSelected){
        lastSelected=next.selectedId;
        if(next.role==='dm'){
          expanded=next.selectedId;
          if(!next.battle.tracker.round && next.battle.actors.find(actor=>actor.id===next.selectedId)?.side!=='neutral')draft.set('use:'+next.selectedId,true);
        }
      }
      if(fresh)drawn=cardDrawn='';
      render();
    },
    place,
    newNote,
  };
}
