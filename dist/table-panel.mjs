// What the DM's sidebar and the players' list say. Markup only: table-screen.mjs keeps the state and does
// what the buttons ask. Everything read out of the room is escaped, since other people in it can write it.
import {escape} from './format.mjs';
import {icon} from './icons.mjs';
import {CR_BANDS,describeCreature,searchCreatures} from './creature-list.mjs';
import {FORMATION,marchOrder,together} from './marching.mjs';
import {canTakeBack,walked} from './turn-move.mjs';
import {AREA_SHAPES,CONDITIONS,conditionsOf,currentEntry,healthWord,inArea,initiativeBonus,nextEntry,out,partySight,viewOf,playerSight} from './table-mode.mjs';

export const signed=value=>value<0 ? '−'+-value : '+'+value;
// The same small pictures the rest of the game puts on its buttons, so a command is found by shape.
const ICONS={damage:'sword',heal:'heart',move:'footprints',find:'search','find-trap':'search',sheet:'sheet',stats:'book','reveal-actor':'eye',
  remove:'trash',start:'sword','game-start':'sword','roll-all':'dice',dice:'dice',end:'flag','game-end':'flag',adding:'plus',join:'plus',hero:'plus',
  screen:'eye','sheet-link':'link','fog-all':'eye','view-mine':'target','view-whole':'fit',march:'footprints','area-hit':'sword','area-off':'trash'};
const VALUE_ICONS={tab:{fight:'sword',monsters:'flame',map:'map',players:'users'},tool:{move:'footprints',point:'target',measure:'fit',note:'edit',fog:'eye',area:'sparkles'}};
const pictured=(label,act,value,kind)=>{
  const name=ICONS[act] ?? VALUE_ICONS[act]?.[value];
  // A button that is only a mark already is its own picture.
  return name && label.length>2 && !kind.includes('tm-square') ? icon(name,kind.includes('tm-small') ? 13 : 16)+'<span>'+label+'</span>' : label;
};
export const button=(label,act,{id,value,pressed,disabled,kind='',title,label:aria}={})=>'<button type="button" class="game-button tm-button '+kind+'" data-tm="'+act+'"'+
  (id===undefined ? '' : ' data-id="'+escape(id)+'"')+(value===undefined ? '' : ' data-value="'+escape(value)+'"')+
  (pressed===undefined ? '' : ' aria-pressed="'+pressed+'"')+(disabled ? ' disabled' : '')+(title ? ' title="'+escape(title)+'"' : '')+
  (aria ? ' aria-label="'+escape(aria)+'"' : '')+'>'+pictured(label,act,value,kind)+'</button>';
const card=(title,body,kind='')=>'<section class="tm-box '+kind+'">'+(title ? '<h3>'+title+'</h3>' : '')+body+'</section>';
const fold=(c,key,title,body)=>'<details class="tm-box" data-key="'+key+'"'+(c.draft.get(key+'-open') ? ' open' : '')+'><summary>'+title+'</summary>'+body+'</details>';
const hint=text=>'<p class="tm-hint">'+text+'</p>';
const options=(list,chosen)=>list.map(([value,label])=>'<option value="'+escape(value)+'"'+(value===chosen ? ' selected' : '')+'>'+escape(label)+'</option>').join('');
const check=(key,label,on)=>'<label class="tm-check"><input type="checkbox" data-key="'+key+'"'+(on ? ' checked' : '')+'><span>'+label+'</span></label>';

const actorOf=(c,id)=>c.model.battle.actors.find(actor=>actor.id===id);
/** Who stands on the map in front of the DM. */
export const onMap=({battle,map})=>battle.actors.filter(actor=>Number.isInteger(actor.x) && (actor.sceneKey ?? map.key)===map.key);
export const hpText=actor=>actor.hp+' / '+actor.maxHp+(actor.tempHp ? ' +'+actor.tempHp : '');

// The creatures that would join a new fight: the party, and whatever it can see.
export function candidates(model){
  const {battle,map}=model,sight=partySight(battle,map);
  // A bystander is left out until the DM ticks them: sometimes the talking stops.
  return onMap(model).filter(actor=>!out(actor)).map(actor=>({actor,
    likely:actor.side==='party' || actor.side!=='neutral' && !actor.unrevealed && sight.has(actor.x+':'+actor.y)}));
}
export const using=(c,{actor,likely})=>c.draft.get('use:'+actor.id) ?? likely;
/** The number in a creature's box: what the DM typed, else what its player sent from their phone. */
export const initOf=(c,id)=>c.draft.get('init:'+id) ?? (c.model.battle.tracker.init?.[id]===undefined ? '' : String(c.model.battle.tracker.init[id]));

const conditionChips=(c,id,controls)=>conditionsOf(c.model.battle,id).map(name=>controls
  ? button(escape(name)+' ✕','condition-off',{id,value:name,kind:'tm-chip',title:'Remove '+name})
  : '<span class="tm-chip">'+escape(name)+'</span>').join('');

const meter=actor=>{
  const full=Math.max(0,Math.min(100,100*actor.hp/(actor.maxHp || 1)));
  return '<i class="tm-meter'+(full<=50 ? ' tm-low' : '')+'" aria-hidden="true"><i style="width:'+Math.round(full)+'%"></i></i>';
};

/** Breath weapons, legendary actions and resistances, which are easy to lose count of. */
function tallies(c,actor){
  const tracker=c.model.battle.tracker,used=tracker.legend?.[actor.id] ?? {},spent=tracker.spent?.[actor.id] ?? [];
  const pips=(kind,max,label)=>max ? '<div class="tm-tally"><span>'+label+'</span>'+Array.from({length:Math.min(max,9)},(_,i)=>
    button(i<(used[kind] ?? 0) ? '●' : '○','legend',{id:actor.id,value:kind+':'+(i<(used[kind] ?? 0) ? i : i+1),kind:'tm-pip',label:label+' '+(i+1)+(i<(used[kind] ?? 0) ? ' used' : ' left')})).join('')+'</div>' : '';
  const breaths=(actor.rechargeActions ?? []).map(action=>{
    const gone=spent.includes(action.name);
    return button(escape(action.name)+' · '+(gone ? 'used' : 'ready'),'spent',{id:actor.id,value:action.name,pressed:gone,
      title:'Recharges on '+(action.min ?? 5)+'–6'});
  }).join('');
  const html=pips('a',actor.legendary?.max,'Legendary actions')+pips('r',c.resist(actor),'Legendary resistance')+
    (breaths ? '<div class="tm-row">'+breaths+(spent.length ? button('Roll recharge','recharge',{id:actor.id,kind:'tm-primary'}) : '')+'</div>' : '');
  return html;
}

/** Everything that can be done to one creature. */
export function sheet(c,actor,inOrder){
  const id=actor.id,{battle,table,shared}=c.model,saves=battle.tracker?.saves?.[id] ?? {s:0,f:0};
  const pips=(kind,count)=>[1,2,3].map(n=>button(n<=count ? (kind==='success' ? '✓' : '✗') : '·','death',
    {id,value:kind+':'+(n===count ? n-1 : n),kind:'tm-pip tm-'+kind,title:kind==='success' ? 'Death save passed' : 'Death save failed'})).join('');
  const hp='<div class="tm-row tm-hp"><input type="number" inputmode="numeric" min="0" max="9999" placeholder="HP" aria-label="Hit points to change" data-key="hp:'+escape(id)+'">'+
    button('Damage','damage',{id,kind:'tm-harm'})+button('Heal','heal',{id,kind:'tm-help'})+
    (table ? button('Temp','temp',{id,title:'Temporary hit points'}) : button('Set max','max',{id,title:'Set maximum hit points'}))+
    button('Set','set',{id,title:'Set current hit points'})+'</div>';
  const foe=actor.side!=='party';
  return '<div class="tm-sheet">'+hp+
    (table && !foe && actor.hp<=0 ? '<div class="tm-row tm-deaths"><span>Death saves</span>'+pips('success',saves.s)+pips('failure',saves.f)+'</div>' : '')+
    (table ? '<div class="tm-row">'+conditionChips(c,id,true)+'<select aria-label="Add a condition" data-key="condition:'+escape(id)+'"><option value="">+ Condition</option>'+
      CONDITIONS.filter(name=>!conditionsOf(battle,id).includes(name)).map(name=>'<option>'+name+'</option>').join('')+'</select></div>' : '')+
    (table && foe ? tallies(c,actor) : '')+
    '<div class="tm-row">'+button('Move','move',{id,title:'Then click where it goes'})+button('Find','find',{id})+
      (!foe && !actor.paper && shared ? button('Sheet','sheet',{id}) : '')+
      (foe && actor.statName ? button('Stat block','stats',{id,kind:'tm-primary'}) : '')+
      (foe ? button(actor.unrevealed ? 'Show players' : 'Hide','reveal-actor',{id})+
        button(c.removing===id ? 'Really remove?' : 'Remove','remove',{id,kind:'tm-harm'}) : '')+'</div>'+
    (inOrder && battle.tracker.round ? '<div class="tm-row">'+button('↑ Earlier','up',{id})+button('↓ Later','down',{id})+button('Out of the order','leave',{id})+'</div>' : '')+
  '</div>';
}

function entry(c,actor,{init,line,open,extra='',classes=''}){
  return '<li class="tm-entry'+(actor.side==='party' ? ' tm-hero' : ' tm-foe')+(out(actor) ? ' tm-out' : '')+classes+'">'+
    '<div class="tm-line">'+extra+'<button type="button" class="tm-who" data-tm="pick" data-id="'+escape(actor.id)+'" aria-expanded="'+open+'">'+
    '<strong>'+escape(actor.name)+(actor.unrevealed ? ' <em>hidden</em>' : '')+'</strong><span>'+line+'</span>'+meter(actor)+'</button>'+init+'</div>'+
    (open ? sheet(c,actor,Boolean(classes.includes('tm-ordered'))) : '<div class="tm-row tm-tags">'+conditionChips(c,actor.id,false)+'</div>')+'</li>';
}

const initBox=(c,actor,key,value)=>'<input class="tm-init" type="number" placeholder="–" aria-label="Initiative of '+escape(actor.name)+'" data-key="'+key+':'+escape(actor.id)+'" data-value="'+escape(value)+'">';

// ---- the Fight tab ----
function setup(c){
  // The party, then whoever is likely to be in it, then the rest. Ticking a box moves nothing.
  const rank=({actor,likely})=>actor.side==='party' ? 0 : likely ? 1 : 2;
  const rows=candidates(c.model).sort((a,b)=>rank(a)-rank(b)),shown=rows.filter(row=>row.likely || c.showAll || using(c,row));
  if(!rows.length)return card('Initiative',hint('Nobody is on this map yet.')+'<div class="tm-row">'+button('Add monsters','tab',{value:'monsters',kind:'tm-primary'})+button('Add a player','tab',{value:'players'})+'</div>');
  return card('Initiative',hint('Type each player’s total, or let the game roll. Click a creature on the map to add it.')+
    check('auto','Roll the monsters’ initiative for me',c.autoRoll)+
    '<ul class="tm-list">'+shown.map(row=>{const {actor}=row,used=using(c,row);
      return entry(c,actor,{line:escape(hpText(actor))+' HP · '+escape(signed(initiativeBonus(actor)))+' initiative'+
          (c.model.battle.tracker.init?.[actor.id]!==undefined ? ' · sent from phone' : ''),
        open:c.expanded===actor.id,classes:used ? '' : ' tm-unused',
        extra:'<input type="checkbox" aria-label="'+escape(actor.name)+' is in this fight" data-key="use:'+escape(actor.id)+'"'+(used ? ' checked' : '')+'>',
        init:initBox(c,actor,'init',initOf(c,actor.id))+button('🎲','roll',{id:actor.id,kind:'tm-square',title:'Roll d20 '+signed(initiativeBonus(actor)),label:'Roll for '+actor.name})});}).join('')+'</ul>'+
    '<div class="tm-row">'+button('Roll the blank ones','roll-all')+(rows.some(row=>!row.likely) ?
      button(c.showAll ? 'Only creatures in sight' : 'Every creature on the map','show-all') : '')+'</div>'+
    '<div class="tm-row tm-stick">'+button('Start the fight','start',{kind:'tm-primary tm-wide',disabled:!shown.some(row=>using(c,row))})+
      (c.undo ? button('Undo','undo') : '')+'</div>','tm-setup');
}

function running(c){
  const {battle}=c.model,next=nextEntry(battle),current=currentEntry(battle)?.id;
  const waiting=candidates(c.model).filter(({actor})=>!battle.tracker.list.some(item=>item.id===actor.id))
    .sort((a,b)=>Number(b.likely)-Number(a.likely));
  const pick=c.draft.get('join') ?? waiting.find(row=>row.actor.id===c.model.selectedId)?.actor.id ?? waiting[0]?.actor.id;
  return '<div class="tm-turns">'+button('◀ Back','back',{title:'Previous turn'})+button('Next turn ▶','next',{kind:'tm-primary'})+
    (next ? '<p class="tm-hint">Next up: <strong>'+escape(actorOf(c,next.id)?.name ?? '')+'</strong></p>' : '')+'</div>'+
    // A player who walked from their phone, and a way to put them back.
    (walked(battle,current) ? '<div class="tm-walked" role="status"><span><strong>'+escape(actorOf(c,current)?.name ?? '')+'</strong> moved '+escape(walked(battle,current))+' ft</span>'+
      (canTakeBack(battle,current) ? button('Take it back','move-back',{id:current,kind:'tm-small'}) : '')+'</div>' : '')+
    card('Order of play','<ul class="tm-list">'+battle.tracker.list.map(item=>{
      const actor=actorOf(c,item.id);
      if(!actor)return '';
      return entry(c,actor,{line:escape(hpText(actor))+' HP · AC '+escape(actor.ac)+(actor.hp<=0 ? ' · '+(actor.dead ? 'Dead' : actor.stable ? 'Stable' : 'Down') : ''),
        open:c.expanded===actor.id,classes:' tm-ordered'+(current===actor.id ? ' tm-current' : ''),init:initBox(c,actor,'order',item.init)});
    }).join('')+'</ul>'+
    (c.adding && waiting.length ? '<div class="tm-row tm-join"><select aria-label="Creature to add" data-key="join">'+
        options(waiting.map(({actor})=>[actor.id,actor.name]),pick)+'</select>'+
      '<input class="tm-init" type="number" placeholder="roll" aria-label="Their initiative" data-key="join-init">'+button('Add','join',{kind:'tm-primary'})+
      hint('Leave the number blank to roll it.')+'</div>' : '')+
    '<div class="tm-row">'+(waiting.length ? button('Add to the fight','adding',{pressed:c.adding}) : '')+
      button('Undo','undo',{disabled:!c.undo})+button('End the fight','end',{kind:'tm-harm'})+'</div>');
}

/** Fireball and the like: one number, everyone who was caught, half for those who saved. */
function areaDamage(c){
  // Those in the fight come first, in its order.
  const order=new Map((c.model.battle.tracker.list ?? []).map((item,i)=>[item.id,i]));
  const list=onMap(c.model).filter(actor=>!out(actor)).sort((a,b)=>(order.get(a.id) ?? 1e4)-(order.get(b.id) ?? 1e4));
  if(!list.length)return '';
  const ticked=list.filter(actor=>c.hits.has(actor.id));
  return fold(c,'aoe','Damage several at once'+(ticked.length ? ' ('+ticked.length+')' : ''),
    hint('Tick who was caught. Mark “saved” to halve it for them.')+
    '<div class="tm-row tm-hp"><input type="number" min="0" max="9999" placeholder="Damage" aria-label="Damage to each" data-key="aoe-amount">'+
      button('Damage '+(ticked.length || '')+'','aoe',{kind:'tm-harm',disabled:!ticked.length})+
      (ticked.length ? button('Clear','aoe-clear') : '')+'</div>'+
    '<ul class="tm-picks">'+list.map(actor=>'<li>'+check('aoe:'+escape(actor.id),escape(actor.name)+' <small>'+escape(hpText(actor))+'</small>',c.hits.has(actor.id))+
      (c.hits.has(actor.id) ? button('Saved','aoe-saved',{id:actor.id,pressed:c.saved.has(actor.id),kind:'tm-small'}) : '')+'</li>').join('')+'</ul>');
}

const dice=c=>card('Your dice','<div class="tm-dice">'+[4,6,8,10,12,20,100].map(faces=>button('d'+faces,'die',{value:'d'+faces})).join('')+'</div>'+
  '<div class="tm-row tm-hp"><input type="text" placeholder="2d6+3" aria-label="Dice to roll" data-key="dice" maxlength="40">'+button('Roll','dice')+'</div>'+
  (c.rolls.length ? '<ul class="tm-rolls" aria-live="polite">'+c.rolls.map(roll=>'<li><b>'+escape(roll.total)+'</b><span>'+escape(roll.label)+' · '+escape(roll.detail)+'</span></li>').join('')+'</ul>' : hint('Only you see these.')));

// The game running the fight itself: the DM's turns, and creatures picked out to be set right.
function gameFight(c){
  const {game={}}=c.model,picked=c.model.selectedId ? actorOf(c,c.model.selectedId) : null;
  return (game.turn ? card(escape(game.turn)+'’s turn',hint('Move and attack with the bar below the map, then End turn.')+
      (game.abilities?.length ? '<div class="tm-row">'+game.abilities.map(ability=>button(escape(ability.name),'ability',{id:ability.id,disabled:game.busy})).join('')+'</div>' : ''),'tm-now') : '')+
    card('The fight','<div class="tm-row">'+(game.fighting ? button('End the fight','game-end',{kind:'tm-harm tm-wide',disabled:game.busy}) :
        button('Start the fight','game-start',{kind:'tm-primary tm-wide',disabled:game.busy || !game.canStart}))+'</div>'+
      check('paced','Stop on each roll for me',game.paced)+check('typing','Type rolls from real dice',game.typing)+
      (game.fighting || game.canStart ? '' : hint('A fight needs someone from the party and a monster on the map.')))+
    (picked && picked.side!=='party' ? card(escape(picked.name),'<p class="tm-hint">'+escape(hpText(picked))+' HP · AC '+escape(picked.ac)+(picked.unrevealed ? ' · hidden' : '')+'</p>'+sheet(c,picked,false),'tm-picked') :
      hint('Click a creature on the map to change its hit points, hide it or remove it.'));
}

export function fightTab(c){
  const {battle,table,selectedId}=c.model;
  if(!table)return gameFight(c)+dice(c);
  const round=battle.tracker.round;
  const loose=selectedId && c.expanded!==selectedId && (round ? !battle.tracker.list.some(item=>item.id===selectedId)
    : !candidates(c.model).some(row=>row.actor.id===selectedId));
  const picked=loose || selectedId && round && !battle.tracker.list.some(item=>item.id===selectedId) ? actorOf(c,selectedId) : null;
  return (picked ? card(escape(picked.name),'<p class="tm-hint">'+escape(hpText(picked))+' HP · AC '+escape(picked.ac)+'</p>'+sheet(c,picked,false),'tm-picked') : '')+
    (round ? running(c) : setup(c))+areaDamage(c)+dice(c);
}

// ---- the Monsters tab ----
export function monsterTab(c){
  const {model}=c,side=model.side ?? 'hostile';
  const face=name=>{const url=c.thumb(name);return url ? '<img alt="" src="'+escape(url)+'">' : '<i aria-hidden="true">'+escape(name[0])+'</i>';};
  const rows=c.creatures ? searchCreatures(c.creatures,{text:c.draft.get('m-search') ?? '',cr:c.draft.get('m-cr') ?? '',first:c.first}) : [];
  const choosing=model.dmTool==='place' ? model.pick : '';
  const here=onMap(model).filter(actor=>actor.side!=='party');
  return card('Add to the map','<input type="search" class="tm-search" data-key="m-search" placeholder="Search creatures…" aria-label="Search creatures">'+
      '<select data-key="m-cr" aria-label="Challenge rating">'+options(CR_BANDS,c.draft.get('m-cr') ?? '')+'</select>'+
      '<div class="tm-seg" role="group" aria-label="Whose side">'+[['hostile','Monster'],['party','Ally'],['neutral','Bystander']]
        .map(([value,label])=>button(label,'side',{value,pressed:side===value})).join('')+'</div>'+
      (side==='party' ? '' : check('unseen','Hidden until you show it',model.unseen))+
      (c.creatures ? '<ul class="tm-creatures" data-scroll-inner="creatures">'+(rows.map(entry=>'<li><button type="button" class="tm-creature" data-tm="choose" data-value="'+escape(entry.name)+'" aria-pressed="'+(choosing===entry.name)+'">'+
          face(entry.name)+'<span><strong>'+escape(entry.name)+'</strong><small>'+escape(describeCreature(entry))+'</small></span></button></li>').join('') ||
          '<li class="tm-hint">No creature by that name.'+(c.archive ? '' : ' Attaching your 5etools archive adds the other books.')+'</li>')+'</ul>'
        : hint(escape(c.creatureError || 'Opening the bestiary…')))+
      hint(choosing ? 'Now click the map. Click again for another.' : 'Pick a creature, then click the map.'))+
    (here.length ? card('On this map · '+here.length,'<ul class="tm-placed">'+here.map(actor=>'<li class="'+(out(actor) ? 'tm-out' : '')+'">'+face(actor.statName ?? actor.name)+
      '<button type="button" class="tm-who" data-tm="find-pick" data-id="'+escape(actor.id)+'"><strong>'+escape(actor.name)+'</strong><span>'+escape(hpText(actor))+' HP'+(actor.unrevealed ? ' · hidden' : '')+'</span></button>'+
      button(actor.unrevealed ? 'Show' : 'Hide','reveal-actor',{id:actor.id,kind:'tm-small'})+
      button(c.removing===actor.id ? 'Sure?' : '✕','remove',{id:actor.id,kind:'tm-small tm-harm',label:'Remove '+actor.name})+'</li>').join('')+'</ul>') : '');
}

// ---- the Map tab ----
/** The formation the party walks in, drawn on a grid, and sending them on. */
function marching(c){
  const {battle,map,table}=c.model,list=marchOrder(battle,map),fighting=Boolean(table && battle.tracker.round || c.model.game?.fighting);
  if(!list.length)return '';
  const at=new Map(list.map(entry=>[entry.col+','+entry.row,entry.actor]));
  const token=actor=>'<button type="button" class="game-button tm-button tm-marcher" draggable="true" data-march="'+escape(actor.id)+'" data-tm="march-pick" data-id="'+escape(actor.id)+
    '" aria-pressed="'+c.picked.has(actor.id)+'" title="'+escape(actor.name)+(actor.dead || actor.hp<=0 ? ' (down)' : '')+'"'+(actor.dead || actor.hp<=0 ? ' data-down' : '')+'>'+
    escape([...actor.name].slice(0,3).join(''))+'</button>';
  const squares=Array.from({length:FORMATION*FORMATION},(_,i)=>{
    const col=i%FORMATION,row=Math.floor(i/FORMATION),actor=at.get(col+','+row);
    return '<div data-square="'+col+','+row+'">'+(actor ? token(actor) : '')+'</div>';
  }).join('');
  const picked=list.filter(entry=>c.picked.has(entry.actor.id)).map(entry=>entry.actor.name);
  const send=!picked.length ? 'Move everyone' : 'Move '+(picked.length>3 ? picked.length+' heroes' : picked.map(escape).join(picked.length>2 ? ', ' : ' and '));
  return card('Formation','<p class="tm-ahead">▲ the way they’re heading</p><div class="tm-formation" style="--squares:'+FORMATION+'">'+squares+'</div>'+
    '<div class="tm-row">'+button(send,'march',{kind:'tm-primary tm-wide',disabled:fighting})+'</div>'+
    check('together','Clicking one brings those nearby',together(battle))+
    hint(fighting ? 'In a fight each moves alone.' : 'Drag heroes to draw the formation. Click heroes to send only them.'));
}

export function mapTab(c){
  const {model}=c,{battle,map,dmTool,table}=model,maps=c.maps,round=table && battle.tracker.round || model.game?.fighting;
  const tool=(label,value,title)=>button(label,'tool',{value,pressed:dmTool===value,title});
  const areas=battle.tracker?.areas ?? [],traps=c.traps;
  return (maps.length ? card('Map everyone is on','<select aria-label="Map everyone is on" data-key="map"'+(round ? ' disabled' : '')+'>'+
        maps.map(entry=>'<option value="'+escape(entry.key)+'"'+(entry.current ? ' selected' : '')+'>'+escape(entry.title)+'</option>').join('')+'</select>'+
        (round ? hint('End the fight to move on.') : '')) : '')+
    card('On the map','<div class="tm-grid">'+tool('Move creatures','move','Click a creature, then where it goes')+tool('Measure','measure','Click two squares to see how far apart they are')+
      tool('Pin a note','note','Only you see notes')+tool('Point at a spot','point','It flashes on the players’ screen')+'</div>')+
    marching(c)+
    card('Spell areas','<div class="tm-row tm-area"><select data-key="area-shape" aria-label="Shape">'+options(Object.entries(AREA_SHAPES),c.draft.get('area-shape') ?? 'circle')+'</select>'+
      '<input type="number" min="5" max="300" step="5" data-key="area-size" data-value="20" aria-label="Size in feet"><span>ft</span></div>'+
      '<div class="tm-row">'+button('Draw it on the map','tool',{value:'area',pressed:dmTool==='area',kind:'tm-wide'})+'</div>'+
      (areas.length ? '<ul class="tm-areas">'+areas.map(area=>{const caught=inArea(battle,map,area);
        return '<li><p><strong>'+escape(area.size)+' ft '+escape(String(area.shape))+'</strong> '+
          (caught.length ? escape(caught.map(actor=>actor.name).join(', ')) : 'nobody inside')+'</p><div class="tm-row">'+
          (caught.length && table ? button('Damage them','area-hit',{id:area.id,kind:'tm-small tm-harm'}) : '')+button('Remove','area-off',{id:area.id,kind:'tm-small'})+'</div></li>';}).join('')+'</ul>'
        : hint('Players see the areas you draw.')))+
    (traps.length ? card('Traps','<ul class="tm-traps">'+traps.map(trap=>'<li><span>'+escape(trap.label)+'</span>'+button('Find','find-trap',{id:trap.id,kind:'tm-small'})+
      button(trap.shown ? 'Hide' : 'Show players','trap',{id:trap.id,pressed:trap.shown,kind:'tm-small'})+'</li>').join('')+'</ul>') : '');
}

// ---- the Players tab ----
export function playerTab(c){
  const {model}=c,{battle,map,dmTool,shared}=model,view=viewOf(battle),fog=battle.tracker?.fog ?? 'party',curtain=battle.tracker?.curtain;
  const heroes=battle.actors.filter(actor=>actor.side==='party');
  const painting=dmTool==='fog',sight=fog==='all' ? null : playerSight(battle,map);
  return card('Players’ screen','<div class="tm-row">'+button('Open it on the TV ⧉','screen',{kind:'tm-primary tm-wide',disabled:!shared,title:shared ? 'Opens in a new window: drag it onto the TV' : 'Open a room first'})+'</div>'+
      (shared ? '<div class="tm-row">'+button('Copy the phone sheet link','sheet-link',{kind:'tm-wide',title:'Each player opens this to see their own sheet'})+'</div>' : hint('Start a room to open a screen for your players.')))+
    card('What players see',(sight && !sight.visible.size && !curtain?.on ? '<p class="tm-warn" role="status">Right now they see only darkness.</p>' : '')+
      '<div class="tm-row">'+button(painting ? 'Done' : 'Show or hide rooms','tool',{value:'fog',pressed:painting,kind:'tm-primary tm-wide'})+'</div>'+
      (painting ? hint('Click a room to show or hide it. Drag to paint. Dimmed squares are hidden from them.') : '')+
      check('walking','Heroes uncover as they walk',fog!=='manual')+
      '<div class="tm-grid">'+button('Show all','fog-all',{pressed:fog==='all'})+button('Hide all','cover-all')+'</div>')+
    card('Where their screen looks',(c.framed ? '<div class="tm-seg" role="group" aria-label="Who aims the players’ view">'+
        button('Follows the turn','follow',{pressed:view.follow})+button('I aim it','aim',{pressed:!view.follow})+'</div>'+
        '<div class="tm-grid">'+button('Whole map','view-whole')+button('Match my view','view-mine',{title:'Show them what you are looking at'})+'</div>'+
        hint('Drag the gold frame on your map to move it, or a corner to resize it.')
      : hint('This map can’t be framed from here. The players’ screen follows the party.')))+
    card('Cover their screen',(curtain?.on ? hint('Their screens are covered now.') : '')+
      '<input type="text" data-key="curtain-text" maxlength="80" data-value="'+escape(curtain?.text ?? '')+'" placeholder="Words to show, e.g. Back in ten minutes" aria-label="Words to show on the cover">'+
      '<div class="tm-row">'+button(curtain?.on ? 'Show the map again' : 'Cover their screen','curtain',{kind:'tm-wide'+(curtain?.on ? ' tm-primary' : ''),pressed:Boolean(curtain?.on)})+'</div>')+
    card('Party','<ul class="tm-party">'+(heroes.map(actor=>'<li><button type="button" class="tm-who" data-tm="find-pick" data-id="'+escape(actor.id)+'"><strong>'+escape(actor.name)+'</strong><span>'+
        escape(hpText(actor))+' HP · AC '+escape(actor.ac)+' · '+(actor.paper ? 'on paper' : battle.controllers?.[actor.id] ? 'on a phone' : 'not picked up yet')+
        (!Number.isInteger(actor.x) || (actor.sceneKey ?? map.key)!==map.key ? ' · not on this map' : '')+'</span></button>'+
        (!actor.paper && shared ? button('Sheet','sheet',{id:actor.id,kind:'tm-small'}) : '')+'</li>').join('') || '<li class="tm-hint">Nobody yet.</li>')+'</ul>')+
    fold(c,'hero','Add a player on paper',hint('For someone whose character sheet isn’t in Wayfarer.')+'<div class="tm-form">'+
      '<input data-key="hero-name" placeholder="Name" aria-label="Character name" maxlength="40">'+
      '<input data-key="hero-hp" type="number" min="1" placeholder="Max HP" aria-label="Maximum hit points">'+
      '<input data-key="hero-ac" type="number" min="1" placeholder="AC" aria-label="Armour class">'+
      '<input data-key="hero-init" type="number" placeholder="Init +" aria-label="Initiative bonus">'+
      button('Add to the map','hero',{kind:'tm-primary tm-wide'})+'</div>');
}

export const TABS=[['fight','Fight',fightTab],['monsters','Monsters',monsterTab],['map','Map',mapTab],['players','Players',playerTab]];

// ---- everyone else ----
export function watcherPanel(c){
  const {battle,visible,table,mine}=c.model,round=table && battle.tracker.round,current=table ? currentEntry(battle)?.id : null,next=round ? nextEntry(battle)?.id : null;
  const items=round ? battle.tracker.list.map(item=>({item,actor:actorOf(c,item.id)})) :
    battle.actors.filter(actor=>actor.side==='party').map(actor=>({actor}));
  // On a phone a player has the whole screen for the map, and calls the order up over it when wanted.
  const own=c.model.role==='player';
  return (own ? button(icon('users',17)+' '+(round ? 'Turn order' : 'The party'),'order',{kind:'tm-peek'}) : '')+
    '<header class="tm-head"><h2>'+(round ? 'Round '+escape(round) : 'The party')+'</h2>'+
    (own ? button(icon('close',15)+' Map','order',{kind:'tm-phone'}) : '')+'</header><div class="tm-body" data-scroll><ul class="tm-list">'+
    items.map(({item,actor})=>{
      if(!actor || actor.side!=='party' && actor.unrevealed)return '';
      const seen=actor.side==='party' || !visible || visible.has(actor.id);
      if(!seen && !item)return '';
      const saves=actor.side==='party' && actor.hp<=0 && !actor.dead ? battle.tracker?.saves?.[actor.id] ?? {s:0,f:0} : null;
      return '<li class="tm-entry'+(actor.id===current ? ' tm-current' : '')+(out(actor) ? ' tm-out' : '')+(actor.side==='party' ? ' tm-hero' : ' tm-foe')+'">'+
        '<div class="tm-line">'+(item ? '<b class="tm-init">'+escape(item.init)+'</b>' : '')+'<span class="tm-who"><strong>'+escape(seen ? actor.name : 'Something unseen')+
        (mine?.includes(actor.id) ? ' <em>you</em>' : '')+(actor.id===next ? ' <em>next</em>' : '')+'</strong><span>'+(!seen ? '' : actor.side==='party' ? escape(hpText(actor))+' HP' : healthWord(actor))+'</span>'+
        (seen && actor.side==='party' ? meter(actor) : '')+'</span></div>'+
        (saves ? '<p class="tm-saves">Death saves <span aria-label="'+escape(saves.s)+' passed">'+'✓'.repeat(Math.min(3,saves.s>>>0))+'·'.repeat(3-Math.min(3,saves.s>>>0))+'</span> <span aria-label="'+escape(saves.f)+' failed">'+'✗'.repeat(Math.min(3,saves.f>>>0))+'·'.repeat(3-Math.min(3,saves.f>>>0))+'</span></p>' : '')+
        (seen && table ? '<div class="tm-row tm-tags">'+conditionChips(c,actor.id,false)+'</div>' : '')+'</li>';}).join('')+'</ul></div>';
}
