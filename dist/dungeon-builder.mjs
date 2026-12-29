// The dungeon builder: paint straight onto the 2.5D board the game draws, or onto a plan seen from above.
import {CHEST_GRADES,MAX_SIDE,PROPS,STYLES,TRAPS,TRAP_DCS,doorSquares,mapLevel,trapDamage,isFloor,monsterCells,newDungeon,removeDungeon,saveDungeon,savedDungeons,startSquare} from './custom-dungeon.mjs';
import {MIN_COLS,MIN_ROWS,STAMPS,applyStamp,autoTorches,brushCells,carve,clearSquare,doorPlan,floorCount,fromFile,hangDoor,inside,
  lineCells,monsterAt,monsterProblem,moveThing,passageCells,placeMonster,placeProp,placeTorch,rectCells,removeThing,resizeDungeon,roundCells,
  stampCells,thingAt,toFile,unreachable,wallsBy,HEIGHTS,fixtureProblem,placeChest,placeStairs,placeTrap,raise,stairPlan} from './dungeon-edit.mjs';
import {FLOOR_TONES,SIDE_TONES,createPlanView,miniature,paintDrawing,paintMarks} from './dungeon-plan.mjs';
import {crystalSanctuary} from './crystal-sanctuary.mjs';
import {THEMES,monsterStats} from './delve.mjs';
import {generateFloor} from './dungeon-generator.mjs';
import {escape} from './format.mjs';
import {listHomebrew} from './homebrew-store.mjs?v=species-library';
import {hasArchive} from './rules-library.mjs';
import {creatureSize} from './actor-space.mjs';
import {DM_CREATURES} from './dm-creatures.mjs';

const RUN_KEY='wayfarer-run-dungeon',VIEW_KEY='wayfarer-builder-view';

const svg=paths=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
const ICONS={
  room:svg('<rect x="3.5" y="5.5" width="17" height="13" rx="1"/><path d="M3.5 10h17M9 5.5v13" opacity=".45"/>'),
  brush:svg('<path d="M14 4l6 6-8 8-6-6z"/><path d="M6 12c-3 1-1 5-3 8 3 0 7 0 9-2"/>'),
  passage:svg('<path d="M3 8h10a3 3 0 013 3v10M3 14h7v7"/>'),
  rock:svg('<path d="M4 19l2-9 5-5 7 3 2 8-4 3z"/><path d="M11 5l1 7-6-2M12 12l8 4"/>'),
  door:svg('<path d="M6 21V5a2 2 0 012-2h8a2 2 0 012 2v16M3.5 21h17"/><path d="M14.5 12v1.5"/>'),
  torch:svg('<path d="M12 3c3 3 3.500 6 0 8-3.500-2-3-5 0-8z"/><path d="M9.500 13h5l-1.500 8h-2z"/>'),
  prop:svg('<path d="M7 4h10c2 5 2 11 0 16H7C5 15 5 9 7 4z"/><path d="M6 9h12M6 15h12"/>'),
  monster:svg('<path d="M5 4l3 4h8l3-4v9a7 7 0 01-14 0z"/><path d="M9 13h.01M15 13h.01M10 17h4"/>'),
  stamp:svg('<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><path d="M16.500 13.500v6M13.500 16.500h6"/>'),
  chest:svg('<path d="M4 11V9a5 5 0 015-4h6a5 5 0 015 4v2M4 11h16v8H4zM11 11v3h2v-3"/>'),
  trap:svg('<path d="M3 19h18M5 19l2.500-8 2.500 8 2-11 2 11 2.500-8 2.500 8"/>'),
  raise:svg('<path d="M3 19h18M6 19v-6h12v6M12 3v7M9 6l3-3 3 3"/>'),
  stairs:svg('<path d="M3 20h5v-4h4v-4h4V8h5"/><path d="M3 20h18"/>'),
  start:svg('<path d="M6 21V4M6 5h12l-3 4 3 4H6"/>'),
  move:svg('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
  erase:svg('<path d="M15 4l6 6-9 9H8l-5-5z"/><path d="M9 10l6 6M8 19h13"/>'),
  maps:svg('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>'),
  undo:svg('<path d="M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3"/>'),
  redo:svg('<path d="M16 5l4 4-4 4M20 9H10a6 6 0 000 12h3"/>'),
  eye:svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>'),
  left:svg('<path d="M4 4v6h6M4.500 10a8 8 0 112 8"/>'),
  right:svg('<path d="M20 4v6h-6M19.500 10a8 8 0 10-2 8"/>'),
  plus:svg('<path d="M12 5v14M5 12h14"/>'),
  minus:svg('<path d="M5 12h14"/>'),
  fit:svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  play:svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  close:svg('<path d="M6 6l12 12M18 6L6 18"/>'),
};

/** id, label, key, what it does. */
const TOOLS=[
  ['room','Room','Digit1','Drag from corner to corner to dig out a room.'],
  ['brush','Dig','Digit2','Paint floor freehand.'],
  ['passage','Passage','Digit3','Drag from one place to another to join them.'],
  ['rock','Wall','Digit4','Fill floor back in with rock.'],
  ['door','Door','Digit5','Click a passage two squares wide, or a thin wall between two rooms.'],
  ['torch','Torch','Digit6','Click floor beside a wall. Click again to move it round.'],
  ['prop','Furniture','Digit7','Click or drag to set it down.'],
  ['monster','Monsters','Digit8','Click to stand one on the map. They are there when you run it.'],
  ['chest','Chest','KeyC','Click floor to set one down. A hero opens it for real loot.'],
  ['trap','Trap','KeyT','Click floor to lay a pressure plate. Heroes don’t see it until someone spots it.'],
  ['raise','Raise','KeyH','Drag a rectangle to lift the floor.'],
  ['stairs','Stairs','KeyG','Click the floor just below raised ground. R turns them.'],
  ['stamp','Stamps','Digit9','Ready-made rooms. Click to build one; R turns it.'],
  ['start','Start','Digit0','Where the party comes in.'],
  ['move','Move','KeyV','Drag anything to a new square. Click it for its options.'],
  ['erase','Erase','KeyX','Click or drag to take things away. The floor stays.'],
];
const keyName=code=>code.replace('Digit','').replace('Key','');
const PANS=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE'];
const EFFECT={c:'Gives cover',p:'Blocks the way',f:'Blocks, seen over','.':'Decoration'};
const SIZE_NAMES={T:'Tiny',S:'Small',M:'Medium',L:'Large',H:'Huge',G:'Gargantuan'};
const SIZES=[['Small',24,18],['Medium',32,24],['Large',48,40],['Huge',72,64]];
const clone=value=>structuredClone(value);
const styleName=id=>STYLES.find(([style])=>style===id)?.[1]??id;
const gradeName=id=>CHEST_GRADES.find(([grade])=>grade===id)?.[1]??'Wooden';
const TRAP_SAVES={dex:'Dexterity',con:'Constitution'};

/** A delve floor with its monsters and treasure left out, as something to start from. */
function randomDungeon(style){
  const theme=THEMES[style]??THEMES.keep;
  for(let attempt=0;attempt<6;attempt++){
    const floor=generateFloor({theme,seed:1+Math.floor(Math.random()*2147483000),levels:[3,3,3,3]});
    if(floor.cols>MAX_SIDE||floor.rows>MAX_SIDE)continue;
    return Object.assign(newDungeon(floor.cols,floor.rows),{name:'Random '+styleName(style).toLowerCase(),style,
      grid:floor.grid.map(line=>line.replace(/[^#]/g,'.')),
      // A door is saved by the square just below (or right of) the edge it closes.
      doors:floor.doors.map(door=>({x:door.x1,z:door.y1,turned:door.x1===door.x2})),
      // Furniture keeps what it did to its square, including kinds the palette doesn't offer.
      props:floor.props.filter(item=>floor.grid[item.z]?.[item.x]!=='#').map(({kind,x,z})=>{
        const mark=floor.grid[z][x];
        return {kind,x,z,mark:'cpf'.includes(mark)?mark:'.'};
      }),
      torches:floor.sconces.map(({x,z,dx,dz})=>({x,z,dx,dz})),start:floor.start[0]?[...floor.start[0]]:null});
  }
  return null;
}

/** Maps saved before creatures, chests or traps existed have no list for them. */
function fill(dungeon){
  dungeon.monsters??=[];dungeon.chests??=[];dungeon.traps??=[];
}

function createEditor(){
  const root=document.createElement('div');
  root.className='dbx';
  const button=(act,label,{icon,cls='',title=label,text=true}={})=>
    `<button type="button" class="dbx-btn ${cls}" data-act="${act}" title="${title}" aria-label="${label}">${icon?ICONS[icon]:''}${text?'<span>'+label+'</span>':''}</button>`;
  root.innerHTML=`
    <div class="dbx-bar">
      ${button('library','My maps',{icon:'maps'})}
      <input class="dbx-name" maxlength="60" aria-label="Dungeon name" spellcheck="false">
      <span class="dbx-saved" aria-live="polite"></span>
      <span class="dbx-gap"></span>
      <span class="dbx-group">${button('undo','Undo',{icon:'undo',text:false,title:'Undo (⌘Z)'})}${button('redo','Redo',{icon:'redo',text:false,title:'Redo (⇧⌘Z)'})}</span>
      <span class="dbx-seg" role="group" aria-label="View"><button type="button" data-view="iso">2.5D</button><button type="button" data-view="plan">Plan</button></span>
      ${button('walk','Walk through',{icon:'eye'})}
      ${button('run','Run as DM',{icon:'play',cls:'dbx-primary'})}
    </div>
    <nav class="dbx-tools" aria-label="Building tools">${TOOLS.map(([id,label,code,help])=>
      `<button type="button" data-tool="${id}" title="${escape(label+' ('+keyName(code)+'): '+help)}">${ICONS[id]}<span>${label}</span><kbd>${keyName(code)}</kbd></button>`).join('')}</nav>
    <div class="dbx-stage">
      <div class="dbx-view"></div>
      <div class="dbx-toast" role="status" hidden></div>
      <div class="dbx-tag" hidden></div>
      <canvas class="dbx-mini" aria-label="Whole map. Click to look there."></canvas>
      <div class="dbx-hint"></div>
      <div class="dbx-camera">
        ${button('turn-left','Turn left',{icon:'left',text:false,title:'Turn (Q)'})}${button('turn-right','Turn right',{icon:'right',text:false,title:'Turn (E)'})}
        ${button('zoom-out','Zoom out',{icon:'minus',text:false})}${button('zoom-in','Zoom in',{icon:'plus',text:false})}
        ${button('fit','Show the whole map',{icon:'fit',text:false,title:'Show the whole map (F)'})}
      </div>
      <div class="dbx-walkbar" hidden><p><b>Walking through.</b> W A S D to move, drag to look, Q and E to turn.</p>${button('walk','Back to building',{cls:'dbx-primary'})}</div>
      <div class="dbx-loading">Lighting the torches…</div>
      <div class="dbx-library" hidden></div>
    </div>
    <aside class="dbx-panel"><section class="dbx-tool" aria-live="polite"></section><section class="dbx-map"></section></aside>
    <input type="file" class="dbx-file" accept=".json,application/json" multiple hidden>`;

  const $=selector=>root.querySelector(selector);
  const stage=$('.dbx-view'),mini=$('.dbx-mini'),toast=$('.dbx-toast'),tag=$('.dbx-tag');

  let dungeon=savedDungeons()[0]?clone(savedDungeons()[0]):newDungeon();
  let tool='room',mode='iso',view=null,module=null,pictures=null,starting=0,running=false,timer=0,toastTimer=0;
  let hover=null,stroke=null,drag=null,chosen=null,lost=[],spaceHeld=false,miniBase=null;
  const options={brush:2,rock:1,passage:2,shape:'rect',chest:'wooden',mimic:false,trap:'spikes',dc:13,height:5,stairTurn:0,prop:'barrel',stamp:STAMPS[0].id,turn:0,side:'hostile',hidden:false,creature:null,search:''};
  const held=new Set(),pointers=new Map(),histories=new Map();
  let creatures=null,creatureError='';
  try{if(localStorage.getItem(VIEW_KEY)==='plan')mode='plan';}catch{ /* private browsing */ }

  const history=()=>{
    if(!histories.has(dungeon.id))histories.set(dungeon.id,{undo:[],redo:[]});
    return histories.get(dungeon.id);
  };

  function say(text,kind=''){
    clearTimeout(toastTimer);
    toast.textContent=text;toast.hidden=!text;toast.dataset.kind=kind;
    if(text)toastTimer=setTimeout(()=>{toast.hidden=true;},3800);
  }
  function keep(){
    try{saveDungeon(dungeon);$('.dbx-saved').textContent='Saved';}
    catch{$('.dbx-saved').textContent='Not saved';say('This browser has no room to save the dungeon. Export it from My maps.','bad');}
  }

  // ---------- what is on screen ----------
  const stamp=()=>STAMPS.find(entry=>entry.id===options.stamp)??STAMPS[0];
  const creatureToPlace=(x,z)=>({name:options.creature.name,size:options.creature.size,x,z,side:options.side,hidden:options.hidden&&options.side!=='party'});
  function thingCells(thing){
    if(!thing)return [];
    if(thing.type==='monster')return dungeon.monsters[thing.index]?monsterCells(dungeon.monsters[thing.index]):[];
    if(thing.type==='door')return dungeon.doors[thing.index]?doorSquares(dungeon.doors[thing.index]):[];
    if(thing.type==='start')return dungeon.start?[dungeon.start]:[];
    if(thing.type==='stairs'||thing.type==='raised')return [[thing.x,thing.z]];
    const item={prop:dungeon.props,torch:dungeon.torches,chest:dungeon.chests,trap:dungeon.traps}[thing.type]?.[thing.index];
    return item?[[item.x,item.z]]:[];
  }

  /** The thing the move tool would pick up here: the ground itself stays put. */
  const movable=(x,z)=>{
    const thing=thingAt(dungeon,x,z);
    return thing&&thing.type!=='stairs'&&thing.type!=='raised'?thing:null;
  };
  const floorOnly=cells=>cells.filter(([x,z])=>isFloor(dungeon,x,z));

  /** What a click where the pointer is would do, drawn on the floor before it happens. */
  function ghost(){
    if(!hover||view?.walking())return null;
    const {x,z}=hover,one=[[x,z]];
    if(stroke?.tool==='move'){
      const {thing,offset}=stroke,[a,b]=[x-offset[0],z-offset[1]];
      if(thing.type==='monster'){
        const moved={...dungeon.monsters[thing.index],x:a,z:b};
        return {cells:monsterCells(moved),tone:monsterProblem(dungeon,moved,thing.index)?'bad':'move'};
      }
      return {cells:one,tone:isFloor(dungeon,x,z)||thing.type==='door'?'move':'bad'};
    }
    if(!inside(dungeon,x,z))return null;
    if(tool==='room')return {cells:stroke?(options.shape==='round'?roundCells:rectCells)(stroke.from,[x,z]):one,tone:'add'};
    if(tool==='passage')return {cells:passageCells(stroke?.from??[x,z],[x,z],options.passage),tone:'add'};
    if(tool==='brush')return {cells:brushCells(x,z,options.brush),tone:'add'};
    if(tool==='rock')return {cells:brushCells(x,z,options.rock),tone:'remove'};
    if(tool==='door'){
      const plan=doorPlan(dungeon,x,z);
      return plan?{cells:doorSquares(plan.door),tone:'add',door:plan.door}:{cells:one,tone:'bad'};
    }
    if(tool==='torch')return {cells:one,tone:wallsBy(dungeon,x,z).length?'add':'bad'};
    if(tool==='prop')return {cells:one,tone:isFloor(dungeon,x,z)?'add':'bad'};
    if(tool==='chest'||tool==='trap')return {cells:one,tone:fixtureProblem(dungeon,tool,x,z)?'bad':'add'};
    if(tool==='raise'){
      const cells=floorOnly(stroke?rectCells(stroke.from,[x,z]):one);
      return cells.length?{cells,tone:options.height?'add':'remove'}:{cells:one,tone:'bad'};
    }
    if(tool==='stairs'){
      const plan=stairPlan(dungeon,x,z,options.stairTurn);
      return plan?{cells:plan.cells.map(cell=>[cell.x,cell.z]),stairs:plan.cells,tone:'add'}:{cells:one,tone:'bad'};
    }
    if(tool==='start')return {cells:one,tone:isFloor(dungeon,x,z)?'add':'bad'};
    if(tool==='monster'){
      if(!options.creature||monsterAt(dungeon,x,z)>=0)return null;
      const placed=creatureToPlace(x,z);
      return {cells:monsterCells(placed),tone:monsterProblem(dungeon,placed)?'bad':'add'};
    }
    if(tool==='stamp'){
      const cells=stampCells(stamp(),x,z,options.turn);
      return {cells:cells.filter(cell=>cell.letter!=='#').map(cell=>[cell.x,cell.z]),
        tone:cells.every(cell=>inside(dungeon,cell.x,cell.z))?'add':'bad'};
    }
    if(tool==='erase'){const thing=thingAt(dungeon,x,z);return {cells:thing?thingCells(thing):one,tone:'remove'};}
    const thing=movable(x,z);
    return thing?{cells:thingCells(thing),tone:'move'}:null;
  }
  const marks=()=>({dungeon,ghost:ghost(),lost,chosen:thingCells(chosen)});
  const repaint=()=>view?.repaint();

  function tagPointer(event){
    let text='';
    if(stroke&&(tool==='room'||tool==='passage'||tool==='raise')&&hover){
      const [w,d]=[Math.abs(hover.x-stroke.from[0])+1,Math.abs(hover.z-stroke.from[1])+1];
      text=tool==='passage'?`${(w+d-1)*5} ft long`:`${w} × ${d} · ${w*5} × ${d*5} ft`;
    }
    tag.hidden=!text;
    if(!text)return;
    const box=$('.dbx-stage').getBoundingClientRect();
    tag.textContent=text;tag.style.left=event.clientX-box.left+16+'px';tag.style.top=event.clientY-box.top+16+'px';
  }

  // ---------- changing the drawing ----------
  /** After any change: what can't be reached, the views, the panel and the saved copy. */
  function changed({soon=false,reframe=false,save=true}={}){
    lost=unreachable(dungeon);
    miniBase=null;
    view?.show(dungeon,{soon,reframe});
    repaint();
    if(!soon){
      if(save)keep();
      drawMap();
      if(tool==='monster')drawPlaced();
      $('[data-act=undo]').disabled=!history().undo.length;$('[data-act=redo]').disabled=!history().redo.length;
    }
  }
  /** Make one change that can be undone. `edit` returns whether anything changed. */
  function commit(edit,shape){
    const before=JSON.stringify(dungeon);
    if(!edit())return false;
    const past=history();
    past.undo.push(before);if(past.undo.length>120)past.undo.shift();
    past.redo.length=0;chosen=null;
    changed(shape);drawTool();
    return true;
  }
  function travel(from,to){
    if(stroke)return;
    const past=history();
    if(!past[from].length)return;
    past[to].push(JSON.stringify(dungeon));
    const size=dungeon.cols+':'+dungeon.rows;
    dungeon=JSON.parse(past[from].pop());chosen=null;
    changed({reframe:size!==dungeon.cols+':'+dungeon.rows});
    $('.dbx-name').value=dungeon.name;drawTool();
  }

  function apply(cells){
    if(tool==='brush')return carve(dungeon,cells.flatMap(([x,z])=>brushCells(x,z,options.brush)),true);
    if(tool==='rock')return carve(dungeon,cells.flatMap(([x,z])=>brushCells(x,z,options.rock)),false);
    if(tool==='prop')return cells.reduce((any,[x,z])=>placeProp(dungeon,options.prop,x,z)||any,false);
    // One layer to a square in a stroke, so rubbing back and forth does not flatten what was under a barrel.
    if(tool==='erase')return cells.reduce((any,[x,z])=>{
      if(stroke.wiped.has(x+':'+z))return any;
      const cleared=clearSquare(dungeon,x,z);
      if(cleared)stroke.wiped.add(x+':'+z);
      return cleared||any;
    },false);
    return false;
  }
  const PAINTS=['brush','rock','prop','erase'];

  function press({x,z}){
    if(tool==='move'){
      const thing=movable(x,z);
      if(!thing)return false;
      const item=thing.type==='monster'?dungeon.monsters[thing.index]:null;
      stroke={tool,thing,offset:item?[x-item.x,z-item.z]:[0,0],from:[x,z]};
      chosen=thing;drawTool();
      return true;
    }
    if(!inside(dungeon,x,z))return true;
    if(PAINTS.includes(tool)){
      stroke={tool,from:[x,z],last:[x,z],before:JSON.stringify(dungeon),wiped:new Set()};
      if(apply([[x,z]]))changed({soon:true});
      else if(tool==='prop'&&!isFloor(dungeon,x,z))say('Dig some floor there first.');
      return true;
    }
    if(tool==='room'||tool==='passage'||tool==='raise'){stroke={tool,from:[x,z]};return true;}
    if(tool==='door'){
      if(!commit(()=>hangDoor(dungeon,x,z)))say('A door goes across a passage two squares wide, or through a wall one square thick.');
    }else if(tool==='torch'){
      if(!commit(()=>placeTorch(dungeon,x,z)))say(wallsBy(dungeon,x,z).length?'That square has only the one wall.':'A torch hangs on a wall: click floor beside one.');
    }else if(tool==='chest'||tool==='trap'){
      const problem=fixtureProblem(dungeon,tool,x,z);
      if(problem)say(problem);
      else commit(()=>tool==='chest'?placeChest(dungeon,{x,z,grade:options.chest,mimic:options.mimic}):
        placeTrap(dungeon,{x,z,kind:options.trap,dc:options.dc}));
    }else if(tool==='stairs'){
      const plan=stairPlan(dungeon,x,z,options.stairTurn);
      if(!plan)say('Click the floor square just below raised ground. Use Raise to make some.');
      else if(commit(()=>placeStairs(dungeon,x,z,options.stairTurn))&&plan.short)
        say('That ledge is ten feet up: the stair needs one more square of floor behind it.','bad');
    }else if(tool==='start'){
      if(!isFloor(dungeon,x,z))say('The party needs floor to stand on.');
      else commit(()=>{dungeon.start=[x,z];return true;});
    }else if(tool==='monster'){
      if(!options.creature)return say('Pick a creature from the list first.'),true;
      let problem='';
      commit(()=>!(problem=placeMonster(dungeon,creatureToPlace(x,z))));
      if(problem)say(problem);
    }else if(tool==='stamp'){
      if(!commit(()=>applyStamp(dungeon,stamp(),x,z,options.turn)))say('That room would hang off the edge of the map.');
    }
    return true;
  }
  function drawTo({x,z}){
    if(!stroke||!PAINTS.includes(stroke.tool))return;
    const cells=lineCells(stroke.last,[x,z]).filter(([a,b])=>inside(dungeon,a,b));
    stroke.last=[x,z];
    if(apply(cells))changed({soon:true});
  }
  function release(){
    const done=stroke;stroke=null;tag.hidden=true;
    if(!done)return;
    if(done.tool==='room'||done.tool==='passage'){
      const to=hover?[hover.x,hover.z]:done.from;
      const cells=done.tool==='passage'?passageCells(done.from,to,options.passage):(options.shape==='round'?roundCells:rectCells)(done.from,to);
      commit(()=>carve(dungeon,cells.filter(([x,z])=>inside(dungeon,x,z)),true));
    }else if(done.tool==='raise'){
      const to=hover?[hover.x,hover.z]:done.from;
      const cells=rectCells(done.from,to).filter(([x,z])=>inside(dungeon,x,z));
      if(!commit(()=>raise(dungeon,cells,options.height))&&!floorOnly(cells).length)say('Only floor can be raised. Dig some there first.');
    }else if(done.tool==='move'){
      if(hover&&(hover.x!==done.from[0]||hover.z!==done.from[1])){
        let problem='';
        const thing=done.thing;
        commit(()=>!(problem=moveThing(dungeon,thing,hover.x-done.offset[0],hover.z-done.offset[1])));
        if(problem)say(problem);
        chosen=thing.type==='monster'||thing.type==='start'?thing:movable(hover.x,hover.z);
        drawTool();
      }
    }else if(JSON.stringify(dungeon)!==done.before){
      const past=history();
      past.undo.push(done.before);past.redo.length=0;
      changed();drawTool();
    }
    repaint();
  }
  /** Drop a half-made stroke, putting back what it had painted. */
  function cancel(){
    if(!stroke)return;
    if(stroke.before&&stroke.before!==JSON.stringify(dungeon)){dungeon=JSON.parse(stroke.before);stroke=null;changed();}
    stroke=null;tag.hidden=true;repaint();
  }

  // ---------- the panel ----------
  const segment=(name,value,choices)=>`<div class="dbx-seg dbx-wide" role="group">${choices.map(([id,label])=>
    `<button type="button" data-set="${name}" data-value="${id}" aria-pressed="${String(value)===String(id)}">${label}</button>`).join('')}</div>`;

  function drawTool(){
    for(const item of root.querySelectorAll('[data-tool]'))item.setAttribute('aria-pressed',item.dataset.tool===tool);
    const [,label,,help]=TOOLS.find(([id])=>id===tool);
    const head=`<h2>${label}</h2><p class="dbx-help">${help}</p>`;
    let body='';
    if(tool==='room')body=segment('shape',options.shape,[['rect','Square-cut'],['round','Round']]);
    else if(tool==='brush')body='<h3>Brush</h3>'+segment('brush',options.brush,[[1,'1 × 1'],[2,'2 × 2'],[3,'3 × 3']]);
    else if(tool==='rock')body='<h3>Brush</h3>'+segment('rock',options.rock,[[1,'1 × 1'],[2,'2 × 2'],[3,'3 × 3']]);
    else if(tool==='passage')body='<h3>Width</h3>'+segment('passage',options.passage,[[1,'5 ft'],[2,'10 ft']])+
      '<p class="dbx-help">Doors need a passage 10 ft wide.</p>';
    else if(tool==='torch')body=`<button type="button" class="dbx-btn dbx-block" data-act="light">Light the walls for me</button>
      <button type="button" class="dbx-btn dbx-block" data-act="douse"${dungeon.torches.length?'':' disabled'}>Take down all torches</button>`;
    else if(tool==='prop')body='<div class="dbx-grid">'+PROPS.map(([kind,name,mark])=>
      `<button type="button" class="dbx-card" data-set="prop" data-value="${kind}" aria-pressed="${options.prop===kind}">${pictures?.has(kind)?
        `<img alt="" src="${pictures.get(kind)}">`:'<i>'+name[0]+'</i>'}<b>${name}</b><small>${EFFECT[mark]}</small></button>`).join('')+'</div>';
    else if(tool==='chest')body=`<div class="dbx-grid">${CHEST_GRADES.map(([id,name])=>
      `<button type="button" class="dbx-card" data-set="chest" data-value="${id}" aria-pressed="${options.chest===id}">${pictures?.has('chest-'+id)?
        `<img alt="" src="${pictures.get('chest-'+id)}">`:'<i>'+name[0]+'</i>'}<b>${name}</b></button>`).join('')}</div>
      <label class="dbx-check"><input type="checkbox" data-field="mimic"${options.mimic?' checked':''}> It’s really a mimic</label>
      <p class="dbx-help">Loot is rolled for level ${mapLevel(dungeon)} (set under Map). Iron and gilded chests find rarer things.</p>`;
    else if(tool==='trap')body='<div class="dbx-traps">'+TRAPS.map(trap=>{
      const {formula,type}=trapDamage(trap.id,mapLevel(dungeon));
      return `<button type="button" class="dbx-card" data-set="trap" data-value="${trap.id}" aria-pressed="${options.trap===trap.id}">
        <b>${trap.label}</b><small>${formula} ${type} · ${TRAP_SAVES[trap.save]} save${trap.onSave==='half'?' for half':''}</small></button>`;
    }).join('')+'</div><h3>How hard to spot, disarm and dodge</h3>'+segment('dc',options.dc,TRAP_DCS.map(([dc,label])=>[dc,label+' '+dc]));
    else if(tool==='raise')body='<h3>Height</h3>'+segment('height',options.height,[...HEIGHTS.map(ft=>[ft,ft+' ft up']),[0,'Flat']])+
      '<p class="dbx-help">Five feet is one step up. Ten feet needs stairs.</p>';
    else if(tool==='stairs')body='<button type="button" class="dbx-btn dbx-block" data-act="rotate">Turn them (R)</button><p class="dbx-help">They climb onto whatever is raised beside the square you click, adding a second step where the ledge is ten feet.</p>';
    else if(tool==='monster')body=`<input type="search" class="dbx-search" placeholder="Search creatures…" value="${escape(options.search)}" aria-label="Search creatures">
      ${segment('side',options.side,[['hostile','Monster'],['party','Ally'],['neutral','Bystander']])}
      <label class="dbx-check"${options.side==='party'?' hidden':''}><input type="checkbox" data-field="hidden"${options.hidden?' checked':''}> Hidden until you reveal it</label>
      <div class="dbx-creatures"></div><div class="dbx-placed"></div>`;
    else if(tool==='stamp')body=`<button type="button" class="dbx-btn dbx-block" data-act="rotate">Turn it (R)</button><div class="dbx-grid">${STAMPS.map(entry=>
      `<button type="button" class="dbx-card" data-set="stamp" data-value="${entry.id}" aria-pressed="${options.stamp===entry.id}"><canvas data-stamp="${entry.id}"></canvas><b>${entry.name}</b></button>`).join('')}</div>`;
    else if(tool==='move')body=chosenPanel();
    else if(tool==='erase')body=`<button type="button" class="dbx-btn dbx-block" data-act="clear-monsters"${dungeon.monsters?.length?'':' disabled'}>Remove every creature</button>
      <button type="button" class="dbx-btn dbx-block" data-act="clear-props"${dungeon.props.length?'':' disabled'}>Remove all furniture</button>
      <button type="button" class="dbx-btn dbx-block" data-act="clear-fixtures"${dungeon.chests?.length||dungeon.traps?.length?'':' disabled'}>Remove chests and traps</button>
      <button type="button" class="dbx-btn dbx-block" data-act="flatten"${dungeon.platforms?.length?'':' disabled'}>Flatten all raised ground</button>`;
    const panel=$('.dbx-tool'),top=panel.parentElement.scrollTop;
    panel.innerHTML=head+body;
    panel.parentElement.scrollTop=top;
    if(tool==='monster'){drawCreatures();drawPlaced();void loadCreatures();}
    if(tool==='stamp')for(const canvas of panel.querySelectorAll('canvas[data-stamp]'))drawStamp(canvas,STAMPS.find(entry=>entry.id===canvas.dataset.stamp));
    $('.dbx-hint').textContent=help;
  }

  function chosenPanel(){
    if(!chosen||!thingCells(chosen).length)return '<p class="dbx-help">Nothing picked. Drag empty ground to slide the map.</p>';
    const {type,index}=chosen;
    let name={start:'Party start',torch:'Torch',door:'Door'}[type],extra='';
    if(type==='chest'){
      const chest=dungeon.chests[index];name=gradeName(chest.grade)+' chest';
      extra=segment('chosen-grade',chest.grade,CHEST_GRADES)+
        `<label class="dbx-check"><input type="checkbox" data-field="chosen-mimic"${chest.mimic?' checked':''}> It’s really a mimic</label>`;
    }
    if(type==='trap'){
      const trap=dungeon.traps[index];name=TRAPS.find(entry=>entry.id===trap.kind)?.label??'Trap';
      extra=segment('chosen-kind',trap.kind,TRAPS.map(entry=>[entry.id,entry.label.split(' ')[0]]))+
        segment('chosen-dc',trap.dc,TRAP_DCS);
    }
    if(type==='prop')name=PROPS.find(([kind])=>kind===dungeon.props[index].kind)?.[1]??dungeon.props[index].kind;
    if(type==='monster'){
      const monster=dungeon.monsters[index];name=monster.name;
      extra=segment('chosen-side',monster.side,[['hostile','Monster'],['party','Ally'],['neutral','Bystander']])+
        (monster.side==='party'?'':`<label class="dbx-check"><input type="checkbox" data-field="chosen-hidden"${monster.hidden?' checked':''}> Hidden until you reveal it</label>`);
    }
    return `<div class="dbx-chosen"><b>${escape(name)}</b>${extra}<button type="button" class="dbx-btn dbx-block dbx-danger" data-act="remove">Remove (⌫)</button></div>`;
  }

  function drawStamp(canvas,entry){
    const cells=stampCells(entry,0,0,options.turn);
    const x0=Math.min(...cells.map(cell=>cell.x)),z0=Math.min(...cells.map(cell=>cell.z));
    const w=Math.max(...cells.map(cell=>cell.x))-x0+3,d=Math.max(...cells.map(cell=>cell.z))-z0+3;
    // Built into a little map of its own, so the picture is exactly what a click would make.
    const sample=Object.assign(newDungeon(w,d),{style:dungeon.style});
    applyStamp(sample,entry,1-x0,1-z0,options.turn);
    const s=Math.max(4,Math.min(14,Math.floor(108/Math.max(w,d))));
    canvas.width=w*s;canvas.height=d*s;
    paintDrawing(canvas.getContext('2d'),s,sample);
  }

  async function loadCreatures(){
    if(creatures)return;
    try{
      const stats=await monsterStats(),list=new Map();
      const add=(label,size,cr,own)=>list.set(label.toLowerCase(),{name:label,size:String(size??'M')[0],cr,own});
      if(hasArchive()){
        const books=await fetch(new URL('./monster-search.json',import.meta.url)).then(response=>response.ok?response.json():[]);
        for(const {name,source,cr} of books)add(source==='MM'?name:name+' ('+source+')',creatureSize({name,source}),cr,false);
      }
      for(const data of Object.values(stats))add(data.source==='MM'?data.name:data.name+' ('+data.source+')',
        Array.isArray(data.size)?data.size[0]:data.size,typeof data.cr==='object'?data.cr?.cr:data.cr,true);
      // The DM's own creatures go by their names alone, and are offered first.
      for(const data of DM_CREATURES){add(data.name,data.size[0],data.cr,true);list.get(data.name.toLowerCase()).dm=true;}
      for(const entry of listHomebrew('monsters'))add(entry.name+' (homebrew)',creatureSize({size:entry.size}),entry.cr,true);
      creatures=[...list.values()].sort((a,b)=>a.name.localeCompare(b.name));
      creatureError='';
    }catch{creatureError='The creature list could not be read. Check your connection and pick the tool again.';}
    if(tool==='monster')drawCreatures();
  }
  const COMMON=['Goblin','Kobold','Bandit','Skeleton','Zombie','Orc','Wolf','Giant Rat','Giant Spider','Hobgoblin','Bugbear','Cultist',
    'Ghoul','Ogre','Owlbear','Mimic','Gelatinous Cube','Troll','Minotaur','Wight','Young Green Dragon','Lich','Beholder','Adult Red Dragon'];
  function found(){
    const typed=options.search.trim().toLowerCase();
    if(!typed){
      const by=new Map(creatures.map(entry=>[entry.name,entry]));
      return [...creatures.filter(entry=>entry.dm),...COMMON.map(name=>by.get(name)).filter(Boolean),
        ...creatures.filter(entry=>entry.own&&!entry.dm&&!COMMON.includes(entry.name))].slice(0,40);
    }
    const hits=creatures.filter(entry=>entry.name.toLowerCase().includes(typed));
    const starts=entry=>entry.name.toLowerCase().startsWith(typed);
    return [...hits.filter(starts),...hits.filter(entry=>!starts(entry))].slice(0,40);
  }
  const face=name=>{
    const url=module?.creatureThumb(name);
    return url?`<img alt="" src="${url}">`:'<i>'+escape(name[0])+'</i>';
  };
  function drawCreatures(){
    const list=$('.dbx-creatures');
    if(!list)return;
    if(!creatures){list.innerHTML='<p class="dbx-help">'+(creatureError||'Opening the bestiary…')+'</p>';return;}
    const rows=found();
    list.innerHTML=rows.map(entry=>`<button type="button" class="dbx-creature" data-creature="${escape(entry.name)}" aria-pressed="${options.creature?.name===entry.name}">
      ${face(entry.name)}<span><b>${escape(entry.name)}</b><small>${SIZE_NAMES[entry.size]??''}${entry.cr!=null?' · CR '+escape(entry.cr):''}</small></span></button>`).join('')||
      '<p class="dbx-help">No creature by that name.'+(hasArchive()?'':' Attaching your 5etools archive adds the other books.')+'</p>';
  }
  function drawPlaced(){
    const box=$('.dbx-placed');
    if(!box)return;
    const count=new Map();
    for(const {name} of dungeon.monsters??[])count.set(name,(count.get(name)??0)+1);
    box.innerHTML=count.size?'<h3>On this map</h3><ul>'+[...count].map(([name,n])=>
      `<li><span>${escape(name)} × ${n}</span><button type="button" data-drop="${escape(name)}" aria-label="Remove one ${escape(name)}">${ICONS.minus}</button></li>`).join('')+'</ul>':'';
  }

  function drawMap(){
    const creatureCount=dungeon.monsters?.length??0;
    $('.dbx-map').innerHTML=`<h2>Map</h2>
      <h3>Look</h3><div class="dbx-looks">${STYLES.map(([id,label])=>
        `<button type="button" data-style="${id}" aria-pressed="${dungeon.style===id}"><i style="background:${FLOOR_TONES[id]}"></i>${label}</button>`).join('')}</div>
      <h3>Size in squares</h3><div class="dbx-size">
        <label>Wide <input type="number" data-field="cols" min="${MIN_COLS}" max="${MAX_SIDE}" value="${dungeon.cols}"></label>
        <label>Deep <input type="number" data-field="rows" min="${MIN_ROWS}" max="${MAX_SIDE}" value="${dungeon.rows}"></label></div>
      <div class="dbx-presets">${SIZES.map(([label,cols,rows])=>`<button type="button" data-size="${cols}x${rows}" aria-pressed="${dungeon.cols===cols&&dungeon.rows===rows}">${label}</button>`).join('')}</div>
      <label class="dbx-level">For heroes of level <input type="number" data-field="level" min="1" max="20" value="${mapLevel(dungeon)}"></label>
      <dl class="dbx-facts"><div><dt>Floor</dt><dd>${floorCount(dungeon)} squares</dd></div><div><dt>Creatures</dt><dd>${creatureCount}</dd></div>
        <div><dt>Doors</dt><dd>${dungeon.doors.length}</dd></div><div><dt>Chests</dt><dd>${dungeon.chests?.length??0}</dd></div>
        <div><dt>Traps</dt><dd>${dungeon.traps?.length??0}</dd></div></dl>
      ${lost.length?`<p class="dbx-warn"><b>${lost.length} square${lost.length>1?'s':''} can’t be reached</b> from the party start (shaded red).</p>`:''}
      ${!dungeon.start&&startSquare(dungeon)?'<p class="dbx-help">No party start set, so they arrive at the first square. Use Start to choose.</p>':''}`;
  }

  /** Change one thing about whatever is picked. */
  function change(field,value){
    const picked=chosen,list={monster:'monsters',chest:'chests',trap:'traps'}[picked.type];
    commit(()=>{
      const item=dungeon[list][picked.index];
      item[field]=value;
      if(field==='side'&&value==='party')item.hidden=false;
      return true;
    });
    chosen=picked;drawTool();repaint();
  }

  // ---------- the list of maps ----------
  function openLibrary(){
    const box=$('.dbx-library'),saved=savedDungeons();
    box.hidden=false;
    box.innerHTML=`<header><h2>Your maps</h2><button type="button" class="dbx-btn" data-act="close-library" aria-label="Close">${ICONS.close}</button></header>
      <h3>Start a new one</h3><div class="dbx-new">
        <button type="button" data-new="blank"><b>Blank</b><small>Solid rock to dig into</small></button>
        ${['keep','underdark','forge','frost'].map(id=>`<button type="button" data-new="${id}"><b>Random ${styleName(id).toLowerCase()}</b><small>A full layout to change</small></button>`).join('')}
        <button type="button" data-new="sanctuary"><b>Crystal Dragon Sanctuary</b><small>A great crystal cavern</small></button>
        <button type="button" data-new="import"><b>From a file</b><small>A map someone exported</small></button>
      </div>
      <h3>Saved in this browser</h3><div class="dbx-maps">${saved.map(entry=>`<article data-id="${escape(entry.id)}"${entry.id===dungeon.id?' class="is-open"':''}>
        <button type="button" class="dbx-open" data-map="open" aria-label="Open ${escape(entry.name)}"><canvas></canvas></button>
        <b>${escape(entry.name)}</b><small>${entry.cols} × ${entry.rows} · ${escape(styleName(entry.style))}${entry.monsters?.length?' · '+entry.monsters.length+' creatures':''}</small>
        <span><button type="button" class="dbx-btn" data-map="copy">Copy</button><button type="button" class="dbx-btn" data-map="export">Export</button>
          <button type="button" class="dbx-btn dbx-danger" data-map="delete">Delete</button></span></article>`).join('')||'<p class="dbx-help">Nothing saved yet. Your map saves itself as soon as you change it.</p>'}</div>`;
    for(const card of box.querySelectorAll('article'))miniature(card.querySelector('canvas'),saved.find(entry=>entry.id===card.dataset.id));
  }
  const closeLibrary=()=>{$('.dbx-library').hidden=true;};

  function open(next,{save=false}={}){
    cancel();
    dungeon=next;fill(dungeon);chosen=null;
    $('.dbx-name').value=dungeon.name;$('.dbx-saved').textContent='';
    closeLibrary();
    changed({reframe:true,save});
    drawTool();
  }
  function startFrom(kind){
    if(kind==='import')return $('.dbx-file').click();
    if(kind==='blank')return open(newDungeon());
    if(kind==='sanctuary'){
      // A second press goes back to the copy already saved rather than piling up new ones.
      const kept=savedDungeons().find(entry=>entry.name==='Crystal Dragon Sanctuary');
      return open(kept?clone(kept):crystalSanctuary(),{save:true});
    }
    const made=randomDungeon(kind);
    if(made)open(made,{save:true});
    else say('That layout came out too large. Try again.');
  }
  function download(entry){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([toFile(entry)],{type:'application/json'}));
    link.download=(entry.name.replace(/[^\w ’'-]+/g,'').trim()||'dungeon')+'.wayfarer-dungeon.json';
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  }

  // ---------- views ----------
  async function startView(){
    const turn=++starting,stale=()=>turn!==starting;
    const loading=$('.dbx-loading');
    loading.hidden=false;
    for(const item of root.querySelectorAll('[data-view]'))item.setAttribute('aria-pressed',item.dataset.view===mode);
    view?.destroy();view=null;
    let made=null;
    if(mode==='iso')try{
      module??=await import('./dungeon-view.mjs');
      if(stale())return;
      if(!pictures)pictures=await module.propThumbnails(stale);
      if(stale())return;
      made=await module.createIsoView(stage,{held,overlay:(context,s)=>paintMarks(context,s,marks())});
      if(stale())return made.destroy();
    }catch(error){
      console.error('The 2.5D view could not start.',error);
      if(stale())return;
      mode='plan';say('The 2.5D view can’t run on this device, so here is the plan.','bad');
      for(const item of root.querySelectorAll('[data-view]'))item.setAttribute('aria-pressed',item.dataset.view===mode);
    }
    if(!made){
      made=createPlanView(stage,{held,marks});
    }
    view=made;
    await view.show(dungeon,{reframe:true});
    if(stale())return;
    loading.hidden=true;
    $('[data-act=walk]').hidden=view.kind!=='iso';
    for(const act of ['turn-left','turn-right'])$(`[data-act=${act}]`).hidden=view.kind!=='iso';
    drawTool();
  }
  function walk(on){
    if(!view)return;
    cancel();held.clear();
    const walking=view.walk(on);
    if(on&&!walking)return say('Dig some floor first.');
    root.classList.toggle('is-walking',walking);
    $('.dbx-walkbar').hidden=!walking;tag.hidden=true;
  }

  function drawMini(){
    if(!view||view.walking())return;
    const s=Math.min(172/dungeon.cols,132/dungeon.rows);
    if(!miniBase){
      miniBase=miniature(document.createElement('canvas'),dungeon,172,132);
      const context=miniBase.getContext('2d'),start=startSquare(dungeon);
      if(start){context.fillStyle='#35d07a';context.fillRect(start[0]*s-1,start[1]*s-1,s+2,s+2);}
      mini.width=miniBase.width;mini.height=miniBase.height;
    }
    const context=mini.getContext('2d'),{x,z}=view.center();
    context.clearRect(0,0,mini.width,mini.height);context.drawImage(miniBase,0,0);
    context.strokeStyle='#ffd75e';context.lineWidth=2;context.beginPath();context.arc(x*s,z*s,6,0,Math.PI*2);context.stroke();
  }

  // ---------- input ----------
  root.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if(!target||!root.contains(target))return;
    const {act,tool:picked,view:wanted,set,value,style,size,creature,drop,map,new:fresh}=target.dataset;
    if(picked){cancel();say('');tool=picked;if(tool!=='move')chosen=null;drawTool();repaint();}
    else if(wanted){
      if(wanted===mode)return;
      walk(false);mode=wanted;
      try{localStorage.setItem(VIEW_KEY,mode);}catch{ /* private browsing */ }
      void startView();
    }else if(set?.startsWith('chosen-')&&chosen)change(set.slice(7),set==='chosen-dc'?Number(value):value);
    else if(set){
      options[set]=['brush','rock','passage','dc','height'].includes(set)?Number(value):value;
      drawTool();repaint();
    }else if(style)commit(()=>{if(dungeon.style===style)return false;dungeon.style=style;return true;});
    else if(size){const [cols,rows]=size.split('x').map(Number);commit(()=>resizeDungeon(dungeon,cols,rows),{reframe:true});}
    else if(creature){options.creature=creatures.find(entry=>entry.name===creature);drawCreatures();say('Click the map to place '+creature+'.');}
    else if(drop){
      const index=dungeon.monsters.findLastIndex(monster=>monster.name===drop);
      commit(()=>index>=0&&removeThing(dungeon,{type:'monster',index}));
    }else if(fresh)startFrom(fresh);
    else if(map){
      const id=target.closest('article').dataset.id,entry=savedDungeons().find(other=>other.id===id);
      if(!entry)return openLibrary();
      if(map==='open')open(clone(entry));
      else if(map==='copy'){saveDungeon(Object.assign(clone(entry),{id:crypto.randomUUID(),name:(entry.name+' copy').slice(0,60)}));openLibrary();}
      else if(map==='export')download(entry);
      else if(target.dataset.sure){
        removeDungeon(id);histories.delete(id);
        if(id===dungeon.id){const next=savedDungeons()[0];open(next?clone(next):newDungeon());}
        openLibrary();
      }else{target.dataset.sure='1';target.textContent='Really delete?';}
    }else if(act==='library')$('.dbx-library').hidden?openLibrary():closeLibrary();
    else if(act==='close-library')closeLibrary();
    else if(act==='undo')travel('undo','redo');
    else if(act==='redo')travel('redo','undo');
    else if(act==='walk')walk(!view?.walking());
    else if(act==='turn-left')view?.turn(-1);
    else if(act==='turn-right')view?.turn(1);
    else if(act==='zoom-in'||act==='zoom-out'){
      const box=stage.getBoundingClientRect();
      view?.zoomAt(act==='zoom-in'?1.3:1/1.3,box.left+box.width/2,box.top+box.height/2);
    }else if(act==='fit')view?.fit();
    else if(act==='rotate')rotate();
    else if(act==='light'){
      let added=0;
      commit(()=>(added=autoTorches(dungeon))>0);
      say(added?added+' torches hung.':'There are torches along every wall already.');
    }else if(act==='douse')commit(()=>{dungeon.torches=[];return true;});
    else if(act==='clear-monsters')commit(()=>{dungeon.monsters=[];return true;});
    else if(act==='clear-props')commit(()=>{dungeon.props=[];return true;});
    else if(act==='clear-fixtures')commit(()=>{dungeon.chests=[];dungeon.traps=[];return true;});
    else if(act==='flatten')commit(()=>{delete dungeon.platforms;return true;});
    else if(act==='remove'&&chosen){const thing=chosen;commit(()=>removeThing(dungeon,thing));}
    else if(act==='run'){
      if(!startSquare(dungeon))return say('Dig some floor first.');
      keep();
      sessionStorage.setItem(RUN_KEY,dungeon.id);
      location.hash='#play/new/custom';
    }
  });
  root.addEventListener('input',event=>{
    const target=event.target;
    if(target.classList.contains('dbx-search')){options.search=target.value;drawCreatures();}
    else if(target.classList.contains('dbx-name'))dungeon.name=target.value.trim()||'My dungeon';
  });
  root.addEventListener('change',async event=>{
    const target=event.target,field=target.dataset.field;
    if(target.classList.contains('dbx-name'))keep();
    else if(target.classList.contains('dbx-file')){
      // Last name first, so that the first of them is the one left open and listed at the top.
      const files=[...target.files].sort((a,b)=>b.name.localeCompare(a.name));target.value='';
      if(!files.length)return;
      try{
        for(const file of files){
          if(file.size>2_000_000)throw new Error('That file is too large to be a dungeon.');
          open(fromFile(await file.text()),{save:true});
        }
        say(files.length>1?files.length+' dungeons imported.':dungeon.name+' imported.');
      }catch(error){say(error.message,'bad');}
    }else if(field==='cols'||field==='rows'){
      if(!commit(()=>resizeDungeon(dungeon,field==='cols'?target.value:dungeon.cols,field==='rows'?target.value:dungeon.rows),{reframe:true}))drawMap();
    }else if(field==='hidden'||field==='mimic'){options[field]=target.checked;}
    else if(field==='level'){
      if(!commit(()=>{const level=mapLevel({level:target.value});if(level===mapLevel(dungeon))return false;dungeon.level=level;return true;}))drawMap();
    }else if(field?.startsWith('chosen-')&&chosen)change(field.slice(7),target.checked);
  });

  stage.addEventListener('contextmenu',event=>event.preventDefault());
  stage.addEventListener('pointerdown',event=>{
    if(!view)return;
    event.preventDefault();
    document.activeElement?.blur?.();
    stage.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(pointers.size>1){cancel();drag={kind:'pinch'};return;}
    if(view.walking()){drag={kind:'look'};return;}
    if(event.button!==0||spaceHeld){drag={kind:'pan'};return;}
    hover=view.pick(event.clientX,event.clientY);
    drag=hover&&press(hover)?{kind:'stroke'}:{kind:'pan'};
    tagPointer(event);repaint();
  });
  stage.addEventListener('pointermove',event=>{
    if(!view)return;
    const was=pointers.get(event.pointerId);
    if(was&&drag){
      const dx=event.clientX-was.x,dy=event.clientY-was.y;
      if(drag.kind==='pinch'){
        const [a,b]=[...pointers.values()],other=a===was?b:a;
        if(other){
          const before=Math.hypot(was.x-other.x,was.y-other.y),after=Math.hypot(event.clientX-other.x,event.clientY-other.y);
          if(before>8)view.zoomAt(after/before,(event.clientX+other.x)/2,(event.clientY+other.y)/2);
          view.pan(dx/2,dy/2);
        }
      }else if(drag.kind==='pan')view.pan(dx,dy);
      else if(drag.kind==='look')view.look(dx,dy);
      was.x=event.clientX;was.y=event.clientY;
      if(drag.kind!=='stroke')return;
    }
    if(view.walking())return;
    const next=view.pick(event.clientX,event.clientY);
    const moved=next?.x!==hover?.x||next?.z!==hover?.z;
    hover=next;tagPointer(event);
    if(!moved)return;
    if(next&&drag?.kind==='stroke')drawTo(next);
    repaint();
  });
  const lift=event=>{
    if(!pointers.delete(event.pointerId))return;
    if(event.type==='pointercancel')cancel();
    else if(drag?.kind==='stroke')release();
    if(!pointers.size)drag=null;
  };
  stage.addEventListener('pointerup',lift);stage.addEventListener('pointercancel',lift);
  stage.addEventListener('pointerleave',()=>{if(!drag){hover=null;tag.hidden=true;repaint();}});
  stage.addEventListener('wheel',event=>{
    event.preventDefault();
    if(!view||view.walking())return;
    if(!event.ctrlKey&&Math.abs(event.deltaX)>Math.abs(event.deltaY))return view.pan(-event.deltaX,0);
    view.zoomAt(Math.exp(-Math.max(-120,Math.min(120,event.deltaY))*(event.ctrlKey?.012:.0022)),event.clientX,event.clientY);
  },{passive:false});

  const onMini=event=>{
    if(!view||!(event.buttons&1))return;
    const box=mini.getBoundingClientRect();
    view.lookAt((event.clientX-box.left)/box.width*dungeon.cols,(event.clientY-box.top)/box.height*dungeon.rows);
    drawMini();
  };
  mini.addEventListener('pointerdown',onMini);mini.addEventListener('pointermove',onMini);

  function rotate(){
    if(tool==='stairs')options.stairTurn++;else options.turn=(options.turn+1)%4;
    drawTool();repaint();
  }

  function keydown(event){
    if(!root.isConnected||document.querySelector('dialog[open]'))return;
    const typing=event.target.matches?.('input:not([type=checkbox]),textarea,select,[contenteditable=true]');
    const command=event.metaKey||event.ctrlKey;
    if(event.code==='Escape'){
      if(!$('.dbx-library').hidden)closeLibrary();
      else if(view?.walking())walk(false);
      else if(stroke)cancel();
      else if(chosen){chosen=null;drawTool();repaint();}
      else return;
      return event.preventDefault();
    }
    if(typing)return;
    if(command){
      if(event.code==='KeyZ'){event.preventDefault();travel(...event.shiftKey?['redo','undo']:['undo','redo']);}
      else if(event.code==='KeyY'){event.preventDefault();travel('redo','undo');}
      return;
    }
    if(event.altKey)return;
    if(view?.walking()){
      if(PANS.includes(event.code)){event.preventDefault();held.add(event.code);}
      return;
    }
    if(!$('.dbx-library').hidden)return;
    const picked=TOOLS.find(([,,code])=>code===event.code);
    if(picked){cancel();say('');tool=picked[0];if(tool!=='move')chosen=null;drawTool();repaint();}
    else if(event.code==='KeyQ'||event.code==='KeyE')view?.turn(event.code==='KeyQ'?-1:1);
    else if(PANS.includes(event.code))held.add(event.code);
    else if(event.code==='KeyF')view?.fit();
    else if(event.code==='KeyR'&&(tool==='stamp'||tool==='stairs'))rotate();
    else if(event.code==='BracketLeft'||event.code==='BracketRight'){
      const name={brush:'brush',rock:'rock',passage:'passage'}[tool];
      if(!name)return;
      options[name]=Math.max(1,Math.min(name==='passage'?2:3,options[name]+(event.code==='BracketLeft'?-1:1)));
      drawTool();repaint();
    }else if((event.code==='Delete'||event.code==='Backspace')&&chosen){const thing=chosen;commit(()=>removeThing(dungeon,thing));}
    else if(event.code==='Space'&&!event.target.matches?.('button'))spaceHeld=true;
    else return;
    event.preventDefault();
  }
  function keyup(event){
    held.delete(event.code);
    if(event.code==='Space')spaceHeld=false;
  }
  const blur=()=>{held.clear();spaceHeld=false;};

  function suspend(){
    if(!running)return;
    running=false;starting++;
    clearInterval(timer);
    cancel();
    window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);
    window.removeEventListener('blur',blur);window.removeEventListener('hashchange',left);
    view?.destroy();view=null;module?.release();
    held.clear();pointers.clear();drag=null;hover=null;spaceHeld=false;
    root.classList.remove('is-walking');$('.dbx-walkbar').hidden=true;closeLibrary();say('');
  }
  // The desk redraws the page as soon as the address changes; the board must be handed back before the game asks for it.
  const left=()=>{if(!root.isConnected)suspend();};

  return {
    attach(host){
      host.append(root);
      if(running)return;
      running=true;
      window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);
      window.addEventListener('blur',blur);window.addEventListener('hashchange',left);
      timer=setInterval(()=>{if(!root.isConnected)suspend();else drawMini();},120);
      // It may have been saved over by another tab since this screen was last open.
      const saved=savedDungeons().find(entry=>entry.id===dungeon.id);
      if(saved)dungeon=clone(saved);
      fill(dungeon);
      lost=unreachable(dungeon);miniBase=null;
      $('.dbx-name').value=dungeon.name;
      $('[data-act=undo]').disabled=!history().undo.length;$('[data-act=redo]').disabled=!history().redo.length;
      drawTool();drawMap();
      void startView();
    },
  };
}

let editor=null;
export function mountDungeonBuilder(host){
  if(!host)return;
  editor??=createEditor();
  editor.attach(host);
}
