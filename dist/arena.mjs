// The live arena page: pick a character, walk a delve floor in real time. A test mode - nothing is saved.
import {loadCharacterRules} from './character-rules.mjs';
import {loadRules,restoreArchive} from './rules-library.mjs';
import {loadSpellRules,setSpellRuleContext} from './spell-rule-store.mjs';
import {partyActor} from './encounters.mjs';
import {savedCharacterRecords} from './characters.mjs';
import {newBattle} from './combat.mjs';
import {delveLevel,delveMap,DIFFICULTIES,seedDelve,THEMES} from './delve.mjs';
import {createArena,ROUND} from './arena-sim.mjs';
import {presentActionEvent} from './action-events.mjs';
import {playSound} from './audio-engine.mjs';
import {createSpellVisuals} from './spell-visuals.mjs';
import {createDamageEffects} from './damage-effects.mjs';
import {createZoneVisuals} from './zone-visuals.mjs';
import {monsterArtwork} from './monster-art.mjs';
import {characterTokenArtwork} from './character-token.mjs';
import {drawnTokenArtwork,spriteTokenArtwork} from './pixel-art-token.mjs';
import {escape} from './format.mjs';
import {icon} from './icons.mjs';

const DESK='wayfarer-desk-v1';
const root=document.getElementById('arena');
const add=(parent,tag,className,text='')=>{const element=document.createElement(tag);element.className=className;element.textContent=text;parent.append(element);return element;};
const move=(element,x,y)=>{element.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;};
const chosen={hero:null,theme:'keep',step:-1};
let records=[];

/* ---------- keys ---------- */

const KEYS='wayfarer-arena-keys',WHEEL_SIZE=8;
const KEY_NAMES={mouse1:'LMB',mouse2:'RMB',KeyQ:'Q',KeyE:'E',KeyR:'R',Digit1:'1',Digit2:'2',Digit3:'3',Digit4:'4'};
const SLOT_CODES=Object.keys(KEY_NAMES);
const SKILL_TABS=[['spell','Spells'],['weapon','Weapons'],['ability','Abilities'],['potion','Items']];
const SPELL_ROLES={'Attack':'attack','Area of effect':'area','Healing':'healing','Utility':'utility'};
const TINTS={fire:'#ff7a2f',cold:'#8fd3ff',radiant:'#ffd86b',force:'#b993ff',necrotic:'#b36bd0',lightning:'#7fd0ff',acid:'#a9eb45',poison:'#79d050',thunder:'#a9c4d6',psychic:'#e58ae0'};

const stored=()=>{try{return JSON.parse(localStorage.getItem(KEYS))??{};}catch{return {};}};
const loadKeys=id=>{const saved=stored()[id];return saved?.slots&&Array.isArray(saved.wheel)?saved:null;};
const saveKeys=(id,binds)=>localStorage.setItem(KEYS,JSON.stringify({...stored(),[id]:binds}));
/** A sensible first layout: the best plain attacks on the mouse, then spells and abilities outward from there. */
function defaultKeys(entries,hero){
  const usable=entries.filter(entry=>entry.mode!=='passive'&&entry.mode!=='summon'&&!['dash','dodge'].includes(entry.actionId));
  const weapons=usable.filter(entry=>entry.mode==='weapon'&&entry.timing==='action'&&!/\(thrown\)$/i.test(entry.data.name));
  const weapon=weapons.find(entry=>!entry.data.normalRange)??weapons[0];
  const cantrip=usable.find(entry=>entry.mode==='spell'&&!entry.data.level&&entry.spellRole==='Attack');
  // Whichever of the two is more likely to land goes on the left button.
  const first=cantrip&&(!weapon||(hero.spellAttack??0)>(weapon.data.bonus??0))?cantrip:weapon;
  const second=[cantrip,weapon,...weapons,...usable.filter(entry=>entry.mode==='weapon')].find(entry=>entry&&entry!==first);
  const rank=entry=>entry.mode==='spell'&&entry.data.level?0:entry.mode==='feature'?1:entry.mode==='potion'?2:entry.mode==='spell'?3:4;
  const rest=usable.filter(entry=>entry!==first&&entry!==second&&entry.mode!=='weapon').sort((a,b)=>rank(a)-rank(b));
  const slots={},place=(codes,list)=>codes.forEach((code,i)=>{if(list[i])slots[code]=list[i].id;});
  place(['mouse1','mouse2'],[first,second]);
  place(['KeyQ','KeyE','KeyR'],rest);
  place(['Digit1','Digit2','Digit3','Digit4'],rest.slice(3+WHEEL_SIZE));
  return {slots,wheel:rest.slice(3,3+WHEEL_SIZE).map(entry=>entry.id)};
}

/* ---------- choosing ---------- */

function characters(){
  let desk;
  try{desk=JSON.parse(localStorage.getItem(DESK));}catch{}
  return savedCharacterRecords(desk?.characters).map(record=>{
    try{return {record,actor:partyActor(record)};}
    catch(error){return {record,problem:error?.message||'This character could not be loaded.'};}
  });
}

function setup(){
  records=characters();
  const usable=records.filter(entry=>entry.actor);
  if(!usable.some(entry=>entry.record.id===chosen.hero))chosen.hero=usable[0]?.record.id??null;
  const pick=(group,value,label,note,on,off)=>`<button type="button" class="arena-choice" data-pick="${group}" data-value="${escape(String(value))}" aria-pressed="${on}"${off?' disabled':''}><b>${escape(label)}</b>${note?`<small>${escape(note)}</small>`:''}</button>`;
  root.innerHTML=`<section class="arena-setup">
    <h1>Live arena <small>(test)</small></h1>
    <p>A delve floor with no turns. Walk with WASD, aim with the mouse, and swing or shoot your weapons and spells on cooldowns. Nothing here changes your saved character.</p>
    <div class="arena-heroes">${records.map(entry=>pick('hero',entry.record.id,entry.record.name??'Unnamed',
      entry.problem??`Level ${delveLevel(entry.actor)} · ${entry.actor.maxHp} HP · AC ${entry.actor.ac}`,entry.record.id===chosen.hero,!entry.actor)).join('')}</div>
    ${records.length?'':'<p>No characters here yet. <a href="./">Make or import one</a>, then come back.</p>'}
    <div class="arena-row">${Object.values(THEMES).filter(theme=>!theme.open).map(theme=>pick('theme',theme.id,theme.name,'',theme.id===chosen.theme)).join('')}</div>
    <div class="arena-row">${DIFFICULTIES.map(entry=>pick('step',entry.step,entry.name,'',entry.step===chosen.step)).join('')}</div>
    <button type="button" class="arena-go" data-go${chosen.hero?'':' disabled'}>Enter</button>
    <p class="arena-problem"></p>
  </section>`;
}

root.addEventListener('click',event=>{
  const pick=event.target.closest('[data-pick]');
  if(pick){chosen[pick.dataset.pick]=pick.dataset.pick==='step'?Number(pick.dataset.value):pick.dataset.value;setup();return;}
  const go=event.target.closest('[data-go]');
  if(go){go.disabled=true;go.textContent='Building the floor…';void start().catch(error=>{console.error(error);setup();root.querySelector('.arena-problem').textContent=error.message;});}
});

/* ---------- playing ---------- */

async function start(){
  const hero=partyActor(records.find(entry=>entry.record.id===chosen.hero).record);
  const id=crypto.randomUUID(),seed=1+Math.floor(Math.random()*999999);
  const map=delveMap({plan:{id,seed,step:chosen.step,theme:chosen.theme},levels:[delveLevel(hero)]});
  const battle={...newBattle(),actors:[hero],spellRules:loadSpellRules(),story:{}};
  await seedDelve(map,battle);
  // The renderer and its art are only fetched once a floor is wanted.
  const [scene,figureArt,{createLabels},{load}]=await Promise.all([import('./pixel/scene.mjs'),import('./pixel/figures.mjs'),import('./pixel/labels.mjs'),import('./pixel/art.mjs')]);
  await load();
  figureArt.clearFigures();
  await scene.build(map.pixel);
  play({map,battle,hero,scene,figureArt,createLabels});
}

function play({map,battle,hero,scene,figureArt,createLabels}){
  const {THREE,CELL,renderer,camera,view,resize,placeCamera,pixelsPerUnit,turn}=scene;
  const {figures,syncFigures,moveFigures,clearFigures}=figureArt;
  const game=createArena({map,battle,heroId:hero.id});
  const listeners=new AbortController(),{signal}=listeners;

  root.innerHTML=`<div class="board-frame iso-board iso-pixel arena-stage"><div id="play-grid"></div>
    <div class="arena-hud">
      <svg class="arena-marks"></svg>
      <div class="arena-status-stack"><div class="arena-panel arena-hero"></div><div class="arena-panel arena-log"></div></div>
      <div class="arena-panel arena-top"><span></span><button type="button" data-do="skills">Loadout <kbd>Tab</kbd></button><button type="button" data-do="pause">Pause</button><button type="button" data-do="leave">Leave</button></div>
      <div class="arena-toast" role="status"></div>
      <div class="arena-panel arena-help"><span>WASD move · mouse aim</span><span>Hold F for the skill wheel</span><span>Space dodge · Shift dash · X cast options</span><span>Z/C turn · scroll zoom · Esc pause</span></div>
      <div class="arena-panel arena-bar"></div>
      <div class="arena-wheel" hidden></div>
      <section class="arena-panel arena-loadout" aria-labelledby="arena-loadout-title" hidden>
        <header class="arena-loadout-header"><h2 id="arena-loadout-title">Loadout</h2><button type="button" data-do="skills">Done</button></header>
        <div class="arena-loadout-tools">
          <nav class="arena-loadout-tabs" aria-label="Loadout category">${SKILL_TABS.map(([id,label])=>`<button type="button" data-skill-tab="${id}" aria-pressed="false">${label}</button>`).join('')}</nav>
          <input class="arena-skill-search" type="search" aria-label="Search loadout" placeholder="Find a skill" autocomplete="off">
        </div>
        <div class="arena-loadout-body">
          <div class="arena-skill-list"></div>
          <aside class="arena-skill-details" aria-label="Selected skill"></aside>
        </div>
        <footer class="arena-loadout-footer"><small>Pick a skill, then assign a key or add it to the wheel.</small><button type="button" data-do="defaults">Reset bindings</button></footer>
      </section>
      <div class="arena-panel arena-banner" hidden><b></b><span></span><div class="arena-row"></div></div>
    </div></div>`;
  const frame=root.firstElementChild,surface=frame.querySelector('#play-grid'),hud=frame.querySelector('.arena-hud');
  const find=name=>hud.querySelector('.arena-'+name);
  const heroPanel=find('hero'),count=find('top').querySelector('span'),toast=find('toast'),logPanel=find('log'),bar=find('bar'),banner=find('banner');
  const svg=find('marks'),wheelBox=find('wheel'),loadout=find('loadout');
  surface.append(renderer.domElement);
  const fx=add(surface,'div','arena-fx');

  const at3=new THREE.Vector3();
  const screen=(x,up,z)=>{at3.set(x,up,z).project(camera);return {x:(at3.x+1)/2*view.width,y:(1-at3.y)/2*view.height};};
  const raycaster=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  function floorUnder(x,y){
    const bounds=surface.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2((x-bounds.left)/bounds.width*2-1,-((y-bounds.top)/bounds.height)*2+1),camera);
    return raycaster.ray.intersectPlane(ground,new THREE.Vector3())??new THREE.Vector3();
  }
  // What the game's effects ask of a board: where a point of the map is on screen.
  const point=(x,y,up=.5)=>{const bounds=surface.getBoundingClientRect(),at=screen(x/CELL,up,y/CELL);return {x:bounds.left+at.x,y:bounds.top+at.y};};
  surface.boardProjection=()=>{const scale=pixelsPerUnit()/CELL;return {scaleX:scale,scaleY:scale,point,floor:(x,y)=>point(x,y,0),
    unproject:(x,y)=>{const at=floorUnder(x,y);return {x:at.x*CELL,y:at.z*CELL};}};};
  const effectView={map,layer:fx,grid:surface,battle,fogEnabled:false,sight:new Set(),motion:{positions:game.positions}};
  const spells=createSpellVisuals(()=>effectView),damage=createDamageEffects(()=>effectView),zones=createZoneVisuals(()=>effectView);
  const labels=createLabels(surface,{
    width:()=>view.width,cell:pixelsPerUnit,screen,
    creatures:()=>[...figures.values()].map(({id,actor,body,defeated,group,token,flat})=>
      ({id,actor,defeated,shown:body.visible,x:group.position.x,z:group.position.z,top:group.position.y+(token?.group.visible||flat?.92:1.6)*group.scale.y,drop:.17*group.scale.x})),
  });

  /* ----- what is on which key ----- */
  const binds=loadKeys(chosen.hero)??defaultKeys(game.actions(),hero);
  const keep=()=>saveKeys(chosen.hero,binds);
  const spellTab=entry=>entry.mode==='spell'||entry.reactionRef||entry.tab==='spell';
  const roleClass=entry=>entry.spellRole?' arena-role-'+SPELL_ROLES[entry.spellRole]:'';
  const paymentName=payment=>{
    if(!payment)return 'Expended';
    switch(payment.kind){
      case 'cantrip':return 'Cantrip';
      case 'at-will':return 'At will';
      case 'scroll':return 'Scroll';
      case 'charges':return payment.cost+' charge'+(payment.cost===1?'':'s');
      case 'uses':return payment.remaining+' left';
      case 'pact':return 'Pact '+payment.rank;
      default:return 'L'+payment.rank+' slot';
    }
  };
  const spellBadge=entry=>{
    const payment=game.slotFor(entry.data);
    return payment?.kind==='cantrip'?'C':payment?.kind==='slot'?'L'+payment.rank:paymentName(payment);
  };
  function badge(entry){
    if(entry.mode==='spell')return spellBadge(entry);
    if(entry.mode==='potion')return '×'+entry.data.quantity;
    const pool=entry.resource&&hero.resources?.[entry.resource];
    return pool&&!pool.unlimited?String(pool.current):'';
  }
  const empty=entry=>entry?.mode==='spell'&&!game.slotFor(entry.data);
  const titleFor=entry=>[entry.name,entry.spellRole,...(entry.stats??[])].filter(Boolean).join(' · ');
  const castOptionCount=()=>Math.max(1,...game.actions().filter(entry=>entry.mode==='spell').map(entry=>game.spellPayments(entry.data).length));
  function cycleCastOption(){
    const count=castOptionCount();
    game.state.upcast=(Math.min(game.state.upcast,count-1)+1)%count;
    if(count>1)say(game.state.upcast?'Cast option '+(game.state.upcast+1)+' of '+count:'Default cast options');
    if(!loadout.hidden)drawLoadout();
  }
  const inside=(entry,key)=>{
    const note=badge(entry);
    return (key?`<kbd>${key}</kbd>`:'')+(note?`<small>${escape(note)}</small>`:'')+icon(entry.symbol??'sparkles',16)+`<span>${escape(entry.name)}</span><i></i>`;
  };

  /* ----- input ----- */
  const held=new Set(),pressed=new Set();
  let pointer={x:innerWidth/2,y:innerHeight/2},paused=false,wheel=null,hovered=null,queued=null,toastUntil=0;
  const lunges=new Map(),floats=[],warnings=new Map(),swings=[],bursts=[],flying=new Set();

  /** The spot the mouse points at, at chest height so that pointing at a body aims at it. */
  const chest=new THREE.Plane(new THREE.Vector3(0,1,0),-.5);
  function aim(){
    const bounds=surface.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2((pointer.x-bounds.left)/bounds.width*2-1,-((pointer.y-bounds.top)/bounds.height)*2+1),camera);
    const at=raycaster.ray.intersectPlane(chest,new THREE.Vector3())??new THREE.Vector3();
    return {x:at.x-.5,y:at.z-.5};
  }
  function say(text,bad=false){
    if(!text)return;
    toast.textContent=text;toast.classList.toggle('bad',bad);toastUntil=performance.now()+2600;
  }
  const busy=()=>paused||!loadout.hidden||game.state.status!=='playing';
  function fire(id,where){
    if(busy())return;
    const entry=game.current(id);
    if(!entry){say('That is not available right now.',true);return;}
    const result=game.use(id,where??aim());
    queued=null;
    if(result.ok){say(result.message);return;}
    if(!result.waiting){say(result.message,true);return;}
    // Pressed a moment early: it goes as soon as it can, ahead of anything held down.
    const {left}=game.cooldown(entry);
    if(left<=ROUND)queued={id,where};
    else say(entry.name+' is ready in '+Math.ceil(left)+'s',true);
  }
  function press(code,first){
    const id=binds.slots[code];
    if(!id){say('Nothing on '+KEY_NAMES[code]+' yet. Press Tab to put a skill there.');return;}
    if(first){pressed.add(code);fire(id);}
  }
  /** Weapons and cantrips keep going while the key is down; spells that cost a slot fire once. */
  function repeat(){
    if(queued){const entry=game.current(queued.id);if(!entry)queued=null;else if(!game.cooldown(entry).left)fire(queued.id,queued.where);else return;}
    for(const code of pressed){
      const entry=game.current(binds.slots[code]);
      if(!entry||!(entry.mode==='weapon'||entry.mode==='summon'||entry.mode==='spell'&&!entry.data.level)||game.cooldown(entry).left)continue;
      const result=game.use(binds.slots[code],aim());
      if(!result.ok&&!result.waiting){say(result.message,true);pressed.delete(code);}
      else say(result.message);
    }
  }
  const byAction=id=>game.actions().find(entry=>entry.actionId===id);

  /* ----- the wheel: hold F, move toward a skill, let go ----- */
  function openWheel(){
    const entries=binds.wheel.map(id=>game.current(id)).map((entry,i)=>entry&&{entry,id:binds.wheel[i]}).filter(Boolean);
    if(!entries.length){say('The wheel is empty. Press Tab, hover a skill and press F.');return;}
    // It remembers where you were aiming, so choosing does not move the shot.
    wheel={from:{...pointer},where:aim(),entries,pick:null};
    pressed.clear();
    const centre={x:Math.max(170,Math.min(innerWidth-170,pointer.x)),y:Math.max(170,Math.min(innerHeight-190,pointer.y))};
    wheelBox.style.left=centre.x+'px';wheelBox.style.top=centre.y+'px';
    wheelBox.replaceChildren(...entries.map(({entry},i)=>{
      const angle=i/entries.length*Math.PI*2-Math.PI/2,item=document.createElement('div');
      item.className='arena-skill'+roleClass(entry)+(empty(entry)?' empty':'');
      item.style.left=Math.cos(angle)*112+'px';item.style.top=Math.sin(angle)*112+'px';
      const left=game.cooldown(entry).left;
      item.innerHTML=inside(entry,left>.05?Math.ceil(left)+'s':'');
      return item;
    }));
    wheelBox.hidden=false;
  }
  function turnWheel(){
    const x=pointer.x-wheel.from.x,y=pointer.y-wheel.from.y,count=wheel.entries.length;
    wheel.pick=Math.hypot(x,y)<26?null:((Math.round((Math.atan2(y,x)+Math.PI/2)/(Math.PI*2)*count)%count)+count)%count;
    [...wheelBox.children].forEach((item,i)=>item.classList.toggle('right',i===wheel.pick));
  }
  function closeWheel(cast){
    const {pick,entries,where}=wheel;
    wheel=null;wheelBox.hidden=true;
    if(cast&&pick!=null)fire(entries[pick].id,where);
  }

  /* ----- choosing what goes where ----- */
  const search=loadout.querySelector('.arena-skill-search'),list=loadout.querySelector('.arena-skill-list'),details=loadout.querySelector('.arena-skill-details');
  let selectedSkill=null,skillTab=game.actions().some(spellTab)?'spell':'weapon';
  const tags=id=>[...SLOT_CODES.filter(code=>binds.slots[code]===id).map(code=>KEY_NAMES[code]),...(binds.wheel.includes(id)?['Wheel']:[])];
  const tabFor=entry=>spellTab(entry)?'spell':entry.mode==='weapon'?'weapon':entry.mode==='potion'?'potion':'ability';
  const spellGroup=entry=>entry.reactionRef?'Reactions':entry.mode!=='spell'?'Spell actions':entry.level?'Level '+entry.level:'Cantrips';
  function costFor(entry){
    if(entry.reactionRef)return entry.toggled?'Armed':'Reaction';
    if(entry.mode!=='spell')return '';
    if(game.current(entry.id)?.mode!=='spell')return 'Bonus action';
    return paymentName(game.slotFor(entry.data));
  }
  function drawLoadout(){
    const query=search.value.trim().toLowerCase(),focus=document.activeElement?.dataset.skill;
    const entries=game.actions().filter(entry=>entry.mode!=='summon'&&tabFor(entry)===skillTab&&titleFor(entry).toLowerCase().includes(query));
    const order=entry=>entry.reactionRef?11:entry.mode==='spell'?entry.level:10;
    const sorted=entries.sort((a,b)=>order(a)-order(b)||a.name.localeCompare(b.name));
    const entry=sorted.find(entry=>entry.id===selectedSkill)??sorted[0];
    selectedSkill=entry?.id??null;
    for(const button of loadout.querySelectorAll('[data-skill-tab]'))button.setAttribute('aria-pressed',String(button.dataset.skillTab===skillTab));
    const groups=new Map();
    for(const skill of sorted){
      const group=skillTab==='spell'?spellGroup(skill):'';
      if(!groups.has(group))groups.set(group,[]);
      groups.get(group).push(skill);
    }
    list.innerHTML=[...groups].map(([name,skills])=>`<section class="arena-skill-group">
      ${name?`<h3>${escape(name)}</h3>`:''}
      ${skills.map(skill=>`<button type="button" class="arena-skill-row${roleClass(skill)}" data-skill="${escape(skill.id)}" aria-pressed="${skill.id===selectedSkill}">
        ${icon(skill.symbol??'sparkles',19)}<span><strong>${escape(skill.name)}</strong>${skill.spellRole?`<small>${escape(skill.spellRole)}</small>`:''}</span>
        <span class="arena-skill-row-meta"><small>${escape(costFor(skill))}</small>${tags(skill.id).map(key=>`<kbd>${escape(key)}</kbd>`).join(' ')}</span>
      </button>`).join('')}</section>`).join('')||'<p class="arena-skill-none">No matching skills.</p>';
    if(focus)[...list.querySelectorAll('[data-skill]')].find(button=>button.dataset.skill===focus)?.focus({preventScroll:true});
    details.innerHTML=entry?`<h3>${escape(entry.name)}</h3>
      <p class="arena-skill-summary">${[entry.spellRole,entry.timing==='bonus'?'Bonus action':'',costFor(entry)].filter(Boolean).map(escape).join(' · ')}</p>
      ${entry.stats?.some(Boolean)?`<ul>${[...new Set(entry.stats.filter(stat=>stat&&stat!==costFor(entry)))].map(stat=>`<li>${escape(stat)}</li>`).join('')}</ul>`:''}
      ${entry.mode!=='weapon'&&entry.description&&!entry.description.startsWith('Attach your')?`<p class="arena-skill-description">${escape(entry.description)}</p>`:''}
      ${entry.mode==='passive'?`<button type="button" data-bind="toggle">${entry.reactionRef?(entry.toggled?'Disarm reaction':'Arm reaction'):(entry.toggled?'Turn off':'Turn on')}</button>`:
        `<div class="arena-bindings" aria-label="Assign a key">
          ${SLOT_CODES.map(code=>`<button type="button" data-bind="${code}" aria-pressed="${binds.slots[code]===entry.id}"
            title="${escape(game.current(binds.slots[code])?.name??'Unassigned')}">${KEY_NAMES[code]}</button>`).join('')}
          <button type="button" data-bind="wheel" aria-pressed="${binds.wheel.includes(entry.id)}">Wheel ${binds.wheel.length}/${WHEEL_SIZE}</button>
          <button type="button" data-bind="clear"${tags(entry.id).length?'':' disabled'}>Clear</button>
        </div>`}
      <p class="arena-binding-status" role="status"></p>`:'';
  }
  function showLoadout(open,entry){
    loadout.hidden=!open;hovered=null;pressed.clear();held.clear();queued=null;
    if(wheel)closeWheel(false);
    if(entry){skillTab=tabFor(entry);selectedSkill=entry.id;search.value='';}
    if(open){drawLoadout();loadout.querySelector('[data-do=skills]').focus({preventScroll:true});}
  }
  function assign(code,id){
    const entry=game.actions().find(skill=>skill.id===id);
    if(!entry)return;
    selectedSkill=id;
    let message='';
    const focus=document.activeElement?.dataset.bind;
    if(code==='toggle')game.use(id);
    else if(entry.mode==='passive')return;
    else if(code==='wheel'){
      const at=binds.wheel.indexOf(id);
      if(at>=0)binds.wheel.splice(at,1);
      else if(binds.wheel.length<WHEEL_SIZE)binds.wheel.push(id);
      else message='The wheel is full.';
    } else if(code==='clear'){
      for(const slot of SLOT_CODES)if(binds.slots[slot]===id)delete binds.slots[slot];
      binds.wheel=binds.wheel.filter(skill=>skill!==id);
    } else binds.slots[code]=id;
    keep();drawLoadout();
    details.querySelector('.arena-binding-status').textContent=message;
    if(focus)details.querySelector(`[data-bind="${focus}"]:enabled`)?.focus({preventScroll:true});
  }
  loadout.addEventListener('pointerover',event=>{hovered=event.target.closest('[data-skill]')?.dataset.skill??null;},{signal});
  loadout.addEventListener('pointerleave',()=>{hovered=null;},{signal});
  loadout.addEventListener('pointerdown',event=>{
    const id=event.target.closest('[data-skill]')?.dataset.skill;
    if(id&&event.button===2){event.preventDefault();assign('mouse2',id);}
  },{signal});
  loadout.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(button?.dataset.skillTab){skillTab=button.dataset.skillTab;selectedSkill=null;hovered=null;list.scrollTop=0;drawLoadout();}
    else if(button?.dataset.skill){selectedSkill=button.dataset.skill;drawLoadout();}
    else if(button?.dataset.bind)assign(button.dataset.bind,selectedSkill);
  },{signal});
  search.addEventListener('input',()=>{hovered=null;list.scrollTop=0;drawLoadout();},{signal});

  addEventListener('keydown',event=>{
    if(event.metaKey||event.ctrlKey||event.altKey){held.clear();pressed.clear();return;}
    if(!loadout.hidden){
      if(event.code==='Escape'){event.preventDefault();showLoadout(false);return;}
      if(event.target===search||event.repeat)return;
      const code=SLOT_CODES.includes(event.code)?event.code:event.code==='KeyF'?'wheel':event.code==='Delete'||event.code==='Backspace'?'clear':null;
      if(code){event.preventDefault();assign(code,hovered??selectedSkill);}
      return;
    }
    if(event.code==='Tab'){event.preventDefault();if(!event.repeat)showLoadout(true);return;}
    if(/^(Key[WASD]|Arrow)/.test(event.code)){held.add(event.code);event.preventDefault();return;}
    if(event.code==='Escape'||event.code==='KeyP'){
      if(wheel){closeWheel(false);return;}
      paused=!paused;held.clear();pressed.clear();return;
    }
    if(event.code==='KeyZ'||event.code==='KeyC'){if(!event.repeat)turn(event.code==='KeyZ'?-1:1);return;}
    if(busy())return;
    if(event.code==='Space'){event.preventDefault();const dodge=byAction('dodge');if(dodge&&!event.repeat)fire(dodge.id);return;}
    if(event.key==='Shift'){const dash=byAction('cunning-dash')??byAction('dash');if(dash&&!event.repeat)fire(dash.id);return;}
    if(event.code==='KeyF'){if(!event.repeat&&!wheel)openWheel();return;}
    if(event.code==='KeyX'&&!event.repeat){
      cycleCastOption();
      return;
    }
    if(SLOT_CODES.includes(event.code)&&!wheel)press(event.code,!event.repeat);
  },{signal});
  addEventListener('keyup',event=>{
    held.delete(event.code);pressed.delete(event.code);
    if(event.code==='KeyF'&&wheel)closeWheel(true);
  },{signal});
  addEventListener('blur',()=>{held.clear();pressed.clear();if(wheel)closeWheel(false);},{signal});
  addEventListener('pointermove',event=>{pointer={x:event.clientX,y:event.clientY};if(wheel)turnWheel();},{signal});
  addEventListener('pointerup',event=>{pressed.delete(event.button===2?'mouse2':'mouse1');},{signal});
  surface.addEventListener('pointerdown',event=>{
    pointer={x:event.clientX,y:event.clientY};
    if(wheel||busy()||event.button!==0&&event.button!==2)return;
    press(event.button===2?'mouse2':'mouse1',true);
  },{signal});
  frame.addEventListener('contextmenu',event=>event.preventDefault(),{signal});
  frame.addEventListener('wheel',event=>{
    if(event.target.closest('.arena-loadout'))return;
    event.preventDefault();
    view.zoom=THREE.MathUtils.clamp(view.zoom*Math.exp(-Math.max(-180,Math.min(180,event.deltaY))*.002),.6,8);
  },{passive:false,signal});
  hud.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    const what=button.dataset.do;
    if(!what&&!button.dataset.slot)return;
    button.blur();
    if(what==='pause')paused=!paused;
    else if(what==='leave'){stop();setup();}
    else if(what==='again'){stop();void start().catch(error=>{console.error(error);setup();});}
    else if(what==='defaults'){Object.assign(binds,defaultKeys(game.actions(),hero));keep();drawLoadout();}
    else if(what==='skills')showLoadout(loadout.hidden);
    else if(what==='upcast')cycleCastOption();
    else if(button.dataset.slot)showLoadout(true,game.actions().find(entry=>entry.id===binds.slots[button.dataset.slot]));
  },{signal});

  /* ----- the keys along the bottom ----- */
  let barStamp='';
  function drawBar(){
    const cells=[...SLOT_CODES.map(code=>({code,entry:binds.slots[code]&&game.current(binds.slots[code])}))];
    const stamp=cells.map(({code,entry})=>code+(entry?entry.id+badge(entry)+(entry.toggled?'!':''):'')).join('|')+binds.wheel.length;
    if(stamp===barStamp)return;
    barStamp=stamp;
    bar.replaceChildren(...cells.map(({code,entry})=>{
      const button=document.createElement('button');
      button.type='button';button.dataset.slot=code;
      button.className='arena-skill'+(entry?roleClass(entry):' vacant')+(entry?.toggled?' on':'')+(empty(entry)?' empty':'')+(entry?.mode==='spell'?' arena-spell-key':'');
      button.title=entry?titleFor(entry):'Choose a skill for '+KEY_NAMES[code];
      button.setAttribute('aria-label',KEY_NAMES[code]+' · '+(entry?.name??'Unassigned'));
      button.innerHTML=entry?inside(entry,KEY_NAMES[code]):`<kbd>${KEY_NAMES[code]}</kbd><span>—</span><i></i>`;
      return button;
    }));
    const ring=document.createElement('button');
    ring.type='button';ring.dataset.slot='wheel';ring.className='arena-skill';
    ring.innerHTML=`<kbd>F</kbd>${icon('sparkles',16)}<span>Wheel (${binds.wheel.length})</span><i></i>`;
    bar.append(ring);
  }
  function coolBar(){
    for(const button of bar.children){
      const id=binds.slots[button.dataset.slot],entry=id&&game.current(id);
      const {left,total}=!entry||entry.mode==='passive'?{left:0,total:1}:game.cooldown(entry);
      button.lastElementChild.style.height=Math.min(100,100*left/total)+'%';
      button.classList.toggle('queued',Boolean(id)&&queued?.id===id);
    }
  }
  let heroStamp='';
  function drawHero(){
    const chips=[...(hero.conditions??[]).map(entry=>({text:entry.name,bad:!entry.buff})),...(hero.prone?[{text:'Prone',bad:true}]:[]),
      ...(hero.dodging?[{text:'Dodging'}]:[]),...(game.state.time<game.state.dashUntil?[{text:'Dashing'}]:[]),
      ...(hero.concentration?[{text:'Concentrating: '+hero.concentration.name}]:[])];
    const slots=Object.entries(hero.slots??{}).filter(([,pool])=>pool.maximum>0)
      .map(([level,pool])=>({label:'L'+level,level,...pool}));
    const pact=hero.resources?.pactMagic;
    if(pact?.maximum>0)slots.push({label:'Pact '+pact.slotLevel,level:pact.slotLevel,...pact});
    const options=castOptionCount(),option=Math.min(game.state.upcast,options-1);
    const stamp=JSON.stringify([hero.hp,hero.maxHp,hero.tempHp,hero.ac,chips,slots,option,options]);
    if(stamp!==heroStamp){
      heroStamp=stamp;
      heroPanel.innerHTML=`<b>${escape(hero.name)}</b><div class="arena-health"><i style="width:${Math.max(0,100*hero.hp/hero.maxHp)}%"></i><span>${hero.hp} / ${hero.maxHp}${hero.tempHp?' +'+hero.tempHp:''} HP</span></div>
        <span>AC ${hero.ac}</span>
        ${slots.length?`<div class="arena-slot-pools" aria-label="Spell slots">${slots.map(pool=>`<span class="${pool.current?'':'spent'}" title="${escape(pool.label)} spell slots"><b>${escape(pool.label)}</b> ${pool.current}/${pool.maximum}</span>`).join('')}</div>`:''}
        ${options>1?`<button class="arena-cast-option" type="button" data-do="upcast">${option?'Cast option '+(option+1)+'/'+options:'Default cast options'} <kbd>X</kbd></button>`:''}
        ${chips.length?`<div class="arena-chips">${chips.map(chip=>`<em class="${chip.bad?'bad':''}">${escape(chip.text)}</em>`).join('')}</div>`:''}`;
    }
    const left=game.foes().length;
    count.textContent=left+(left===1?' foe':' foes')+' left';
  }
  let logged='';
  function drawLog(){
    const lines=battle.log.filter(line=>!line.includes('initiative')).slice(-5),stamp=lines.join('\n');
    if(stamp===logged)return;
    logged=stamp;
    logPanel.replaceChildren(...lines.map(line=>{const row=document.createElement('span');row.textContent=line;return row;}));
  }
  let bannerStamp='';
  function drawBanner(){
    const {status}=game.state;
    const [title,words,buttons]=status==='won'?['Floor cleared','Every foe is down.',['again','leave']]:
      status==='fallen'?[hero.name+' has fallen','',['again','leave']]:
      paused?['Paused','',['pause','leave']]:
      hero.hp===0?['You are down','Death saves roll on their own: '+hero.successes+' success · '+hero.failures+' failure',[]]:['','',[]];
    const stamp=title+words;
    if(stamp===bannerStamp)return;
    bannerStamp=stamp;
    banner.hidden=!title;
    banner.querySelector('b').textContent=title;
    banner.querySelector('span').textContent=words;
    banner.querySelector('.arena-row').innerHTML=buttons.map(name=>`<button type="button" data-do="${name}">${{again:'New floor',leave:'Change character',pause:'Resume'}[name]}</button>`).join('');
  }

  /* ----- showing what happened ----- */
  function float(actorId,text,color,delay){floats.push({actorId,text,color,at:performance.now()+delay,element:null});}
  function present(events){
    let delay=0;
    for(const event of events){
      if(event.kind==='move'||event.kind==='jump')continue;
      // What flew here has been seen on the way; only its landing is left to show.
      const flown=game.state.flown.has(event.id);
      presentActionEvent(event,'start');presentActionEvent(event,'reveal');
      if(event.visual&&!flown)spells.play(event,()=>{});
      if(event.impacts?.length)damage.play(event.impacts);
      for(const [i,impact] of (event.impacts??[]).entries())if(impact.amount>0)
        float(impact.actor,(impact.healing?'+':'−')+impact.amount,impact.healing?'#8ff0a0':impact.actor===hero.id?'#ff8d76':'#ffe08a',delay+i*90);
      if(event.targetActor&&/^miss/i.test(event.outcome??''))float(event.targetActor,'miss','#c9d4cd',delay);
      // Those in reach of their mark lean into the blow.
      const from=game.positions.get(event.actor),to=event.targetActor&&game.positions.get(event.targetActor);
      if(!flown&&from&&to&&Math.hypot(to.x-from.x,to.y-from.y)<=2.3)lunges.set(event.actor,{x:to.x-from.x,y:to.y-from.y,at:performance.now()+delay});
      // Blows from one monster's flurry land one after another.
      delay+=130;
    }
  }
  /** Swings, bursts and the sound of something leaving the hand. */
  function listen(now){
    for(const mark of game.drawn()){
      if(mark.kind==='burst'){bursts.push({...mark,at:now});continue;}
      swings.push({...mark,at:now});
      lunges.set(hero.id,{x:mark.dx,y:mark.dy,at:now});
      // A blow that lands is heard as an attack; one that does not still whistles.
      if(!mark.hit)void playSound('swing');
    }
    for(const shot of game.shots)if(!flying.has(shot.id)){
      flying.add(shot.id);
      lunges.set(hero.id,{x:shot.dx*.6,y:shot.dy*.6,at:now});
      void playSound(shot.kind!=='spell'?'swing':({fire:'flame',cold:'frost',thunder:'thunder',lightning:'thunder'})[shot.type]??'arcane');
    }
    if(game.state.notice){say(game.state.notice,true);game.state.notice='';}
  }
  const shape=(tag,attributes)=>{const element=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [name,value] of Object.entries(attributes))element.setAttribute(name,value);return element;};
  const tint=type=>TINTS[type]??'#e8dcc0';
  function drawMarks(now){
    const shapes=[];
    // Heights above the floor, in squares.
    const spot=(x,y,up)=>screen(x+.5,up,y+.5),line=(a,b,colour,width,opacity=1)=>shape('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:colour,'stroke-width':width,'stroke-linecap':'round',opacity});
    const me=game.positions.get(hero.id),unit=pixelsPerUnit();
    if(me&&game.state.status==='playing'){
      const at=aim(),length=Math.hypot(at.x-me.x,at.y-me.y)||1,x=(at.x-me.x)/length,y=(at.y-me.y)/length;
      const tip=spot(me.x+x*1.25,me.y+y*1.25,.05),left=spot(me.x+x*.95-y*.18,me.y+y*.95+x*.18,.05),right=spot(me.x+x*.95+y*.18,me.y+y*.95-x*.18,.05);
      shapes.push(shape('polyline',{points:[left,tip,right].map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:'#fff7dc','stroke-width':3,opacity:.75}));
    }
    for(let i=swings.length-1;i>=0;i--){
      const swing=swings[i],age=(now-swing.at)/220;
      if(age>1){swings.splice(i,1);continue;}
      const middle=Math.atan2(swing.dy,swing.dx),points=[];
      for(let step=0;step<=10;step++){const angle=middle-swing.arc+swing.arc*2*step/10;points.push(spot(swing.x+Math.cos(angle)*swing.reach,swing.y+Math.sin(angle)*swing.reach,.3));}
      const inner=spot(swing.x,swing.y,.3);
      shapes.push(shape('polygon',{points:[inner,...points].map(p=>p.x+','+p.y).join(' '),fill:'#fff3cf',opacity:.22*(1-age)}),
        shape('polyline',{points:points.map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:'#fffaf0','stroke-width':Math.max(2,unit*.07),'stroke-linecap':'round',opacity:1-age}));
    }
    for(const shot of game.shots){
      const count=Math.min(4,shot.count??1);
      for(let i=0;i<count;i++){
        // Several darts or rays fly side by side.
        const side=(i-(count-1)/2)*.22,x=shot.x-shot.dy*side,y=shot.y+shot.dx*side,head=spot(x,y,.55);
        const tail=length=>spot(x-shot.dx*length,y-shot.dy*length,.55);
        if(shot.kind==='arrow')shapes.push(line(tail(.6),head,'#2a1d12',5),line(tail(.6),head,'#d9b98a',2.5),line(tail(.14),head,'#f4f6f8',4));
        else if(shot.kind==='thrown')shapes.push(line(tail(.35),head,'#c8d0d8',4,.6),shape('circle',{cx:head.x,cy:head.y,r:unit*.09,fill:'#eef2f5',stroke:'#3a3f45','stroke-width':1.5}));
        else shapes.push(line(tail(.8),head,tint(shot.type),unit*.1,.35),line(tail(.4),head,tint(shot.type),unit*.16,.6),
          shape('circle',{cx:head.x,cy:head.y,r:unit*.13,fill:tint(shot.type),class:'arena-glow',style:'color:'+tint(shot.type)}),shape('circle',{cx:head.x,cy:head.y,r:unit*.06,fill:'#fff'}));
      }
    }
    for(let i=bursts.length-1;i>=0;i--){
      const burst=bursts[i],age=(now-burst.at)/260;
      if(age>1){bursts.splice(i,1);continue;}
      const at=spot(burst.x,burst.y,.55);
      shapes.push(shape('circle',{cx:at.x,cy:at.y,r:unit*(.12+age*(burst.hit?.4:.22)),fill:'none',stroke:tint(burst.type),'stroke-width':3,opacity:1-age}));
    }
    svg.replaceChildren(...shapes);
  }
  function placeFloats(now){
    for(let i=floats.length-1;i>=0;i--){
      const entry=floats[i];
      if(now<entry.at)continue;
      if(now>entry.at+900){entry.element?.remove();floats.splice(i,1);continue;}
      if(!entry.element){
        const spot=game.positions.get(entry.actorId);
        if(!spot){floats.splice(i,1);continue;}
        entry.spot={x:spot.x,y:spot.y};
        entry.element=add(hud,'div','arena-float');
        const words=add(entry.element,'span','',entry.text);words.style.color=entry.color;
      }
      const where=screen(entry.spot.x+.5,1.3,entry.spot.y+.5);move(entry.element,where.x,where.y);
    }
  }
  function placeWarnings(){
    for(const foe of game.foes()){
      const winding=game.windup(foe.id)>0&&figures.has(foe.id);
      let mark=warnings.get(foe.id);
      if(!winding){mark?.remove();warnings.delete(foe.id);continue;}
      if(!mark){mark=add(hud,'div','arena-warning','!');warnings.set(foe.id,mark);}
      const at=game.positions.get(foe.id),where=screen(at.x+.5,1.7,at.y+.5);move(mark,where.x,where.y);
    }
    for(const [id,mark] of warnings)if(!game.foes().some(foe=>foe.id===id)){mark.remove();warnings.delete(id);}
  }
  const boardEffects={
    position:(_,at)=>at,
    offset(id){
      const lunge=lunges.get(id);if(!lunge)return;
      const t=(performance.now()-lunge.at)/240;
      if(t>1){lunges.delete(id);return;}
      if(t<0)return;
      const reach=Math.sin(t*Math.PI)*.34/(Math.hypot(lunge.x,lunge.y)||1);
      return {x:lunge.x*reach,y:lunge.y*reach};
    },
    striking:id=>{const lunge=lunges.get(id);return Boolean(lunge&&performance.now()>=lunge.at);},
  };

  const images=new Map();
  function artwork(actor){
    if(actor.spectralWeapon)return;
    const art=actor.side==='party'?actor.tokenImage&&characterTokenArtwork(actor.tokenImage,undefined,()=>{})||drawnTokenArtwork(actor)||spriteTokenArtwork(actor,()=>{}):monsterArtwork(actor,map,()=>{});
    if(art)images.set(actor.id,art);
  }

  let visible=new Set(),lookAt=0;
  function sync(now){
    if(now>=lookAt){lookAt=now+120;visible=new Set(battle.actors.filter(game.visible).map(actor=>actor.id));for(const actor of battle.actors)if(visible.has(actor.id))artwork(actor);}
    if(game.state.doorsChanged){game.state.doorsChanged=false;scene.setDoors(battle.wallData.doors);}
    if(game.state.seenChanged){game.state.seenChanged=false;scene.setSeen((x,y)=>game.seen.has(x+':'+y));}
    scene.setChests(battle.markers);scene.setBroken(battle.broken);
    syncFigures({map,battle,options:{visible,tokenImages:images,tokenPositions:game.positions,boardEffects,free:true,armed:true,hasSummonAnimation:zones.hasSummonAnimation,selected:hero.id}});
  }

  /* ----- the loop ----- */
  const fit=()=>{if(frame.clientWidth&&frame.clientHeight){resize(frame.clientWidth,frame.clientHeight);placeCamera();}};
  const observer=new ResizeObserver(fit);observer.observe(frame);fit();
  view.zoom=THREE.MathUtils.clamp(70*view.span/view.height,.6,8);
  view.target.set(hero.x+.5,0,hero.y+.5);
  sync(0);

  scene.start((dt,t)=>{
    const now=performance.now(),step=Math.min(dt,.1),frozen=paused||!loadout.hidden;
    if(!frozen){
      // WASD is relative to the screen, so turn it to the floor.
      const right=(held.has('KeyD')||held.has('ArrowRight')?1:0)-(held.has('KeyA')||held.has('ArrowLeft')?1:0);
      const up=(held.has('KeyW')||held.has('ArrowUp')?1:0)-(held.has('KeyS')||held.has('ArrowDown')?1:0);
      const sin=Math.sin(view.azimuth),cos=Math.cos(view.azimuth);
      game.update(step,{x:right*cos-up*sin,y:-right*sin-up*cos});
      repeat();
      present(game.events());
    }
    const me=game.positions.get(hero.id);
    if(me){
      const ease=Math.min(1,dt*5);
      view.target.x+=(me.x+.5-view.target.x)*ease;view.target.z+=(me.y+.5-view.target.z)*ease;
    }
    placeCamera();
    listen(now);
    sync(now);
    moveFigures(frozen?0:dt,t);
    placeCamera();
    labels.show([],battle);
    spells.place();damage.place();zones.sync(battle);
    placeFloats(now);placeWarnings();
    drawMarks(now);drawBar();coolBar();drawHero();drawLog();drawBanner();
    if(now>toastUntil&&toast.textContent)toast.textContent='';
  });

  function stop(){
    listeners.abort();observer.disconnect();scene.stop();spells.stop();
    // With no battle, the zone player takes its videos down.
    zones.reset();damage.reset();labels.destroy();clearFigures();scene.releaseFloor();
    renderer.domElement.remove();
    if(window.arena?.game===game)delete window.arena;
  }
  // For looking at a run from the console.
  window.arena={game,battle,map};
}

/* ---------- opening ---------- */

export async function openArena(){
  await Promise.all([loadRules(),loadCharacterRules()]);
  setSpellRuleContext(loadSpellRules());
  setup();
  void restoreArchive();
}
