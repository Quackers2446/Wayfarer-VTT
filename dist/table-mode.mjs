// Table mode: for a session round a real table. Players roll their own dice and the DM keeps score here: the
// order of play, hit points, conditions, and what the players' screen may show. It sits beside the game's own
// combat rather than on it, so nothing moves, attacks or saves by itself.
import {actorCells} from './actor-space.mjs';
import {lineClear,makeActor} from './combat.mjs';
import {diceTerms} from './dice-terms.mjs';
import {hasFeat} from './feats.mjs';
import {mapFloor} from './map-walls.mjs';

export const CONDITIONS=['Blinded','Charmed','Concentrating','Deafened','Exhaustion','Frightened','Grappled','Incapacitated',
  'Invisible','Paralyzed','Petrified','Poisoned','Prone','Restrained','Stunned','Unconscious'];
/** How far the party sees on the players' screen, in squares. Walls and shut doors stop it; darkness does not. */
export const SIGHT=12;

/** Room descriptions out of a book run long. */
export const NOTE_LENGTH=12000;

export const tableOn=battle=>Boolean(battle?.dm && battle.tracker?.on);

export function setTableMode(battle,on){
  battle.tracker={list:[],round:0,turn:0,conditions:{},saves:{},fog:'party',...battle.tracker,on};
  return battle.tracker;
}

const find=(battle,id)=>battle.actors.find(actor=>actor.id===id);
const entry=(battle,id)=>battle.tracker.list.findIndex(item=>item.id===id);

export const initiativeBonus=actor=>(actor.initiative ?? 0)+(hasFeat(actor,'Alert') ? 5 : 0);
export const rollInitiative=(actor,random=Math.random)=>1+Math.floor(random()*20)+initiativeBonus(actor);

export function healthWord(actor){
  if(actor.hp<=0)return actor.side==='party' ? 'Down' : 'Dead';
  return actor.hp*2<=actor.maxHp ? 'Bloodied' : actor.hp<actor.maxHp ? 'Hurt' : 'Healthy';
}

/** Whether the order passes this creature by: a slain monster. A hero at 0 still has death saves to make. */
export const out=actor=>!actor || actor.side!=='party' && (actor.dead || actor.hp<=0);

// Highest first; on a tie the better Dexterity, then the heroes.
const ahead=(battle,a,b)=>b.init-a.init || (find(battle,b.id)?.dex ?? 0)-(find(battle,a.id)?.dex ?? 0) ||
  Number(find(battle,b.id)?.side==='party')-Number(find(battle,a.id)?.side==='party');

export const currentEntry=battle=>battle.tracker?.round ? battle.tracker.list[battle.tracker.turn] : undefined;

/** Who is up after the current creature, wrapping into the next round. */
export function nextEntry(battle){
  const {list,turn,round}=battle.tracker;
  if(!round)return undefined;
  for(let step=1;step<list.length;step++){
    const item=list[(turn+step)%list.length];
    if(!out(find(battle,item.id)))return item;
  }
}

/** Starts the order from `entries`, [{id, init}]. */
export function beginOrder(battle,entries){
  const list=entries.filter(item=>find(battle,item.id) && Number.isFinite(item.init)).map(({id,init})=>({id,init}));
  if(!list.length)throw new Error('Add at least one creature with an initiative.');
  list.sort((a,b)=>ahead(battle,a,b));
  Object.assign(battle.tracker,{list,round:1,turn:Math.max(0,list.findIndex(item=>!out(find(battle,item.id))))});
  delete battle.tracker.init;
  delete battle.tracker.moves;
}

/** A latecomer takes their place by their number; whose turn it is does not change. */
export function joinOrder(battle,id,init){
  if(!find(battle,id) || !Number.isFinite(init) || entry(battle,id)>=0)return;
  const {tracker}=battle,item={id,init};
  let at=tracker.list.findIndex(other=>ahead(battle,item,other)<0);
  if(at<0)at=tracker.list.length;
  tracker.list.splice(at,0,item);
  if(tracker.round && at<=tracker.turn && tracker.list.length>1)tracker.turn++;
}

export function leaveOrder(battle,id){
  const {tracker}=battle,at=entry(battle,id);
  if(at<0)return;
  tracker.list.splice(at,1);
  if(at<tracker.turn)tracker.turn--;
  if(tracker.turn>=tracker.list.length)tracker.turn=0;
  delete tracker.saves[id];
}

/** A new number moves the creature to its new place, without handing anyone else the turn. */
export function setInitiative(battle,id,init){
  const at=entry(battle,id);
  if(at<0 || !Number.isFinite(init))return;
  const {tracker}=battle,current=currentEntry(battle)?.id;
  tracker.list[at].init=init;
  tracker.list.sort((a,b)=>ahead(battle,a,b));
  if(current!==undefined)tracker.turn=entry(battle,current);
}

/** Nudges a creature up or down the list, for a readied action or a tie the table settles. */
export function shiftOrder(battle,id,step){
  const {tracker}=battle,at=entry(battle,id),to=at+step;
  if(at<0 || to<0 || to>=tracker.list.length)return;
  const current=currentEntry(battle)?.id;
  [tracker.list[at],tracker.list[to]]=[tracker.list[to],tracker.list[at]];
  if(current!==undefined)tracker.turn=entry(battle,current);
}

export function stepTurn(battle,direction=1){
  const {tracker}=battle,{list}=tracker;
  if(!tracker.round || !list.length)return;
  for(let passed=0,at=tracker.turn,round=tracker.round;passed<list.length;passed++){
    at+=direction;
    if(at>=list.length){at=0;round++;}
    if(at<0){
      if(round===1)return;
      at=list.length-1;round--;
    }
    if(!out(find(battle,list[at].id))){Object.assign(tracker,{turn:at,round});return;}
  }
}

export function endOrder(battle){
  Object.assign(battle.tracker,{list:[],round:0,turn:0,saves:{}});
  delete battle.tracker.init;
  delete battle.tracker.moves;
}

// What the players have seen, the DM's notes, the traps shown and where the players' view is aimed all
// belong to one map.
const PER_MAP=['seen','shown','notes','shownTraps','view','areas','ping'];
/** Puts away what belongs to the map being left and brings back what belongs to the one arrived at. */
export function moveTracker(battle,from,to){
  const {tracker}=battle;
  if(!tracker || from===to)return;
  const maps={...tracker.maps},kept={};
  for(const key of PER_MAP)if(tracker[key]!==undefined){kept[key]=tracker[key];delete tracker[key];}
  maps[from]=kept;
  Object.assign(tracker,maps[to]);
  delete maps[to];
  tracker.maps=maps;
  if(tracker.round)endOrder(battle);
}

export const conditionsOf=(battle,id)=>battle.tracker?.conditions?.[id] ?? [];

export function toggleCondition(battle,id,name,on){
  const list=conditionsOf(battle,id),has=list.includes(name);
  if((on ?? !has)===has)return;
  const next=has ? list.filter(item=>item!==name) : [...list,name];
  if(next.length)battle.tracker.conditions[id]=next;
  else delete battle.tracker.conditions[id];
}

/**
 * Damage, healing, temporary hit points, or a straight correction. Returns the DC of the concentration
 * save now owed, or null.
 */
export function changeHp(battle,id,kind,amount){
  const actor=find(battle,id);
  if(!actor)throw new Error('That creature has left the map.');
  if(!Number.isSafeInteger(amount) || amount<0 || amount>9999)throw new Error('Enter a number from 0 to 9999.');
  const down=actor.hp<=0;
  if(kind==='damage'){
    const soaked=Math.min(actor.tempHp ?? 0,amount);
    actor.tempHp=(actor.tempHp ?? 0)-soaked;
    actor.hp=Math.max(0,actor.hp-(amount-soaked));
  }else if(kind==='heal')actor.hp=Math.min(actor.maxHp,actor.hp+amount);
  else if(kind==='temp')actor.tempHp=Math.max(actor.tempHp ?? 0,amount);
  else if(kind==='set'){
    actor.maxHp=Math.max(actor.maxHp,amount);
    actor.hp=amount;
  }else throw new Error('Unknown hit point change.');

  if(actor.hp<=0 && !down){
    actor.prone=true;
    // A hero lies dying; anything else is finished.
    actor.dead=actor.side!=='party';
    toggleCondition(battle,id,'Concentrating',false);
  }else if(actor.hp>0 && down){
    Object.assign(actor,{dead:false,prone:false,stable:false,successes:0,failures:0});
    delete battle.tracker.saves[id];
  }
  return kind==='damage' && amount>0 && conditionsOf(battle,id).includes('Concentrating') ? Math.max(10,Math.floor(amount/2)) : null;
}

/** Marks death saves. Three of either ends it: three failures is a death. */
export function deathSave(battle,id,kind,count){
  const actor=find(battle,id);
  if(!actor || actor.hp>0)return;
  const saves=battle.tracker.saves[id] ??= {s:0,f:0};
  const key=kind==='success' ? 's' : 'f';
  saves[key]=Math.max(0,Math.min(3,count));
  Object.assign(actor,{dead:saves.f>=3,stable:saves.s>=3});
}

// What Undo puts back: the tracker and everyone's hit points.
const KEPT=['hp','maxHp','tempHp','dead','prone','stable'];
export const snapshot=battle=>structuredClone({tracker:battle.tracker,
  actors:battle.actors.map(actor=>[actor.id,Object.fromEntries(KEPT.map(key=>[key,actor[key]]))])});
export function restore(battle,saved){
  // Where the players have been, what the DM uncovered and what their screen is doing are not part of an undo.
  const kept=['seen','shown','view','areas','ping','curtain','march','moves'].filter(key=>battle.tracker[key]!==undefined)
    .map(key=>[key,battle.tracker[key]]);
  battle.tracker={...structuredClone(saved.tracker),...Object.fromEntries(kept)};
  for(const [id,values] of saved.actors){
    const actor=find(battle,id);
    if(actor)Object.assign(actor,values);
  }
}

/** A hero with a paper sheet: just what the table needs to keep track of them. */
export function paperHero({name,hp,ac,initiative}){
  const clean=String(name ?? '').trim().slice(0,40);
  if(!clean)throw new Error('Give the character a name.');
  const max=Number.isSafeInteger(hp)&&hp>0 ? Math.min(9999,hp) : 10;
  return makeActor({name:clean,side:'party',creatureType:'humanoid',hp:max,maxHp:max,
    ac:Number.isFinite(ac) ? ac : 10,initiative:Number.isFinite(initiative) ? initiative : 0,resolveDeath:true,paper:true});
}

// Squares are kept as one bit each, so a whole map is a couple of thousand characters in the room.
export function readCells(saved,cols){
  const cells=new Set();
  if(!saved)return cells;
  const bytes=atob(saved);
  for(let i=0;i<bytes.length;i++)for(let bit=0;bit<8;bit++)
    if(bytes.charCodeAt(i)>>bit&1){const n=i*8+bit;cells.add(n%cols+':'+Math.floor(n/cols));}
  return cells;
}
export function writeCells(cells,cols,rows){
  const bytes=new Uint8Array(Math.ceil(cols*rows/8));
  for(const key of cells){
    const [x,y]=key.split(':').map(Number),n=y*cols+x;
    if(x>=0 && y>=0 && x<cols && y<rows)bytes[n>>3]|=1<<(n&7);
  }
  return btoa(String.fromCharCode(...bytes));
}

/** The floor squares in plain sight of a square, out to `range`. */
export function cellsSeen(battle,map,from,range=SIGHT){
  const seen=new Set(),eye={x:from.x,y:from.y};
  for(let y=Math.max(0,from.y-range);y<=Math.min(map.rows-1,from.y+range);y++)
    for(let x=Math.max(0,from.x-range);x<=Math.min(map.cols-1,from.x+range);x++){
      if(Math.hypot(x-from.x,y-from.y)>range || !mapFloor(map,x,y,battle))continue;
      if(lineClear(battle,eye,{x,y},map,{vision:true,ignoreShelter:true}))seen.add(x+':'+y);
    }
  return seen;
}

const heroes=(battle,map)=>battle.actors.filter(actor=>actor.side==='party' && Number.isInteger(actor.x) &&
  (actor.sceneKey ?? map.key)===map.key);

const looks=new WeakMap();
/** What the party can see this moment. Worked out again only when somebody or some door has moved. */
export function partySight(battle,map){
  const who=heroes(battle,map);
  const stamp=[map.key,battle.wallRevision ?? 0,...who.map(actor=>actor.x+','+actor.y)].join('|');
  const last=looks.get(battle);
  if(last?.stamp===stamp)return last.cells;
  const cells=new Set();
  for(const actor of who)for(const square of actorCells(actor)){
    for(const key of cellsSeen(battle,map,square))cells.add(key);
    cells.add(square.x+':'+square.y);
  }
  looks.set(battle,{stamp,cells});
  return cells;
}

/** Adds what the party sees now to what the players' screen remembers. */
export function rememberParty(battle,map){
  const {tracker}=battle;
  if(!tracker || tracker.fog!=='party')return;
  const seen=readCells(tracker.seen,map.cols),before=seen.size;
  for(const key of partySight(battle,map))seen.add(key);
  if(seen.size!==before)tracker.seen=writeCells(seen,map.cols,map.rows);
}

// ---------- the DM's fog ----------
const AROUND=[-1,0,1];
/** Whether a square is part of the map at all, as against the rock between rooms. */
export const inMap=(battle,map,x,y)=>x>=0 && y>=0 && x<map.cols && y<map.rows &&
  (map.pixel?.grid ? (map.pixel.grid[y]?.[x] ?? '#')!=='#' : mapFloor(map,x,y,battle));
const through=(battle,map,a,b)=>lineClear(battle,a,b,map,{vision:true,ignoreShelter:true});

/**
 * The room a square is in, or the run of passage. A room is floor wide enough to hold a three by three clear
 * of rock, so a narrow passage or a doorway is where one room ends.
 */
export function roomCells(battle,map,square){
  const inside=(x,y)=>inMap(battle,map,x,y);
  if(!inside(square.x,square.y))return new Set();
  const core=(x,y)=>AROUND.every(dx=>AROUND.every(dy=>inside(x+dx,y+dy)));
  const roomy=(x,y)=>AROUND.some(dx=>AROUND.some(dy=>core(x+dx,y+dy)));
  const flood=(from,fits)=>{
    const found=new Set([from.x+':'+from.y]),queue=[from];
    for(const a of queue)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const b={x:a.x+dx,y:a.y+dy},key=b.x+':'+b.y;
      if(!found.has(key) && inside(b.x,b.y) && fits(b.x,b.y) && through(battle,map,a,b)){found.add(key);queue.push(b);}
    }
    return found;
  };
  if(!roomy(square.x,square.y))return flood(square,(x,y)=>!roomy(x,y));
  let seed=core(square.x,square.y) ? square : null;
  for(const dx of AROUND)for(const dy of AROUND)if(!seed && core(square.x+dx,square.y+dy))seed={x:square.x+dx,y:square.y+dy};
  const cells=new Set();
  const grow=(from,fits)=>{
    for(const key of from){
      const [x,y]=key.split(':').map(Number);
      for(const dx of AROUND)for(const dy of AROUND){
        const b={x:x+dx,y:y+dy};
        if(inside(b.x,b.y) && fits(b.x,b.y) && through(battle,map,{x,y},b))cells.add(b.x+':'+b.y);
      }
    }
  };
  grow(flood(seed,core),()=>true);
  // The ragged edge of a cave, and the mouth of each way out.
  for(let i=0;i<2;i++)grow([...cells],(x,y)=>!roomy(x,y));
  return cells;
}

/** The squares a brush covers as it passes over one: it and those next to it. */
export function brushCells(battle,map,{x,y}){
  const cells=new Set();
  for(const dx of AROUND)for(const dy of AROUND)if(inMap(battle,map,x+dx,y+dy))cells.add((x+dx)+':'+(y+dy));
  return cells;
}

/** Whether the players can see a square this moment. */
export function shownTo(battle,map,{x,y}){
  const {tracker}=battle,key=x+':'+y;
  return tracker.fog==='all' || readCells(tracker.shown,map.cols).has(key) || tracker.fog==='party' && partySight(battle,map).has(key);
}

const everySquare=(battle,map)=>{
  const cells=new Set();
  for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++)if(inMap(battle,map,x,y))cells.add(x+':'+y);
  return cells;
};

/** Shows the players these squares, or takes them away again. */
export function paintFog(battle,map,cells,open){
  const {tracker}=battle;
  if(tracker.fog==='all'){
    if(open)return;
    setWalking(battle,map,true);
  }
  for(const key of ['shown','seen']){
    const saved=readCells(tracker[key],map.cols);
    for(const cell of cells)if(!open)saved.delete(cell);else saved.add(cell);
    tracker[key]=writeCells(saved,map.cols,map.rows);
  }
}

/** Whether what the heroes can see is uncovered as they go. Nothing on show is lost by changing it. */
export function setWalking(battle,map,walking){
  const {tracker}=battle;
  if(tracker.fog==='all'){
    const all=writeCells(everySquare(battle,map),map.cols,map.rows);
    tracker.shown=tracker.seen=all;
  }else if(!walking && tracker.fog==='party'){
    // What they have walked past stays theirs.
    const shown=readCells(tracker.shown,map.cols);
    for(const key of [...readCells(tracker.seen,map.cols),...partySight(battle,map)])shown.add(key);
    tracker.shown=writeCells(shown,map.cols,map.rows);
  }
  tracker.fog=walking ? 'party' : 'manual';
}

export function hideAll(battle){
  coverAll(battle);
  if(battle.tracker.fog==='all')battle.tracker.fog='party';
}

/** The box round everything the players know of, to point their screen at when there is no hero to follow. */
export function knownBounds(battle,map){
  const sight=battle.tracker ? playerSight(battle,map) : null;
  const cells=sight ? new Set([...sight.visible,...sight.remembered]) : everySquare(battle,map);
  if(!cells.size)return null;
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const key of cells){
    const [x,y]=key.split(':').map(Number);
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);
  }
  return {x0,y0,x1,y1};
}

/** Puts one square on the players' screen, for something the DM wants them to see there. */
export function uncoverSquare(battle,map,{x,y}){
  const cells=readCells(battle.tracker.shown,map.cols).add(x+':'+y);
  battle.tracker.shown=writeCells(cells,map.cols,map.rows);
}

export const coverAll=battle=>{delete battle.tracker.shown;delete battle.tracker.seen;};

/** The players' screen: what is lit now, and what is remembered. `null` means the whole map. */
export function playerSight(battle,map){
  const {tracker}=battle;
  if(tracker.fog==='all')return null;
  const shown=readCells(tracker.shown,map.cols),seen=readCells(tracker.seen,map.cols);
  const visible=tracker.fog==='party' ? new Set([...partySight(battle,map),...shown]) : shown;
  return {visible,remembered:seen};
}

/** The DM's notes: the ones the map came with until the first change. */
export const notesFor=(battle,map)=>battle.tracker?.notes ??
  (map.pixel?.notes ?? []).map((note,i)=>({id:'map-'+i,x:note.x,y:note.z,title:note.title,text:note.text}));

export function saveNote(battle,map,note){
  const list=notesFor(battle,map).map(item=>({...item})),at=list.findIndex(item=>item.id===note.id);
  const clean={id:note.id ?? crypto.randomUUID(),x:note.x,y:note.y,title:String(note.title ?? '').trim().slice(0,80) || 'Note',
    text:String(note.text ?? '').slice(0,NOTE_LENGTH)};
  if(at<0)list.push(clean);else list[at]=clean;
  battle.tracker={...(battle.tracker ?? {on:false,list:[],round:0,turn:0,conditions:{},saves:{},fog:'party'}),notes:list};
  return clean;
}

export function removeNote(battle,map,id){
  battle.tracker={...(battle.tracker ?? {on:false,list:[],round:0,turn:0,conditions:{},saves:{},fog:'party'}),
    notes:notesFor(battle,map).filter(item=>item.id!==id)};
}

/** The room's table state, made if this is the first time it is wanted; table mode stays as it was. */
export const ensureTracker=battle=>setTableMode(battle,Boolean(battle.tracker?.on));

/** A total a player sends from their phone, waiting for the DM to start the fight. */
export function offerInitiative(battle,id,value){
  if(!find(battle,id))throw new Error('That character has left the map.');
  if(value!==null && !(Number.isSafeInteger(value) && value>=-20 && value<=60))throw new Error('Enter your initiative total.');
  const init={...ensureTracker(battle).init};
  if(value===null)delete init[id];else init[id]=value;
  battle.tracker.init=init;
}

/**
 * Where the players' view is aimed. While `follow` is on it goes after whoever's turn it is; otherwise
 * it holds the square (x, y) with `across` squares from side to side, turned to `azimuth`.
 */
export const viewOf=battle=>({follow:true,...battle.tracker?.view});
export function setView(battle,patch){
  const view={...viewOf(battle),...patch};
  if(view.across!==undefined)view.across=Math.max(MIN_ACROSS,Math.min(MAX_ACROSS,view.across));
  ensureTracker(battle).view=view;
  return view;
}
export const MIN_ACROSS=6,MAX_ACROSS=120;

/** A spot the DM points at: it flashes on the players' view. */
export function pingAt(battle,{x,y}){
  const n=(ensureTracker(battle).ping?.n ?? 0)+1;
  battle.tracker.ping={x,y,n};
}

export const AREA_SHAPES={circle:'Circle (radius)',cone:'Cone',line:'Line (5 ft wide)',square:'Cube (side)'};
/** Cones and lines are drawn from where they start towards a second square. */
export const aimed=shape=>shape==='cone' || shape==='line';

/** The squares a spell or breath covers, by its shape and length in feet. Walls are left to the DM. */
export function templateCells(map,area){
  const reach=area.size/5,cells=[];
  const dx=(area.tx ?? area.x+1)-area.x,dy=(area.ty ?? area.y)-area.y,length=Math.hypot(dx,dy) || 1;
  const span=Math.ceil(reach);
  for(let y=Math.max(0,area.y-span);y<=Math.min(map.rows-1,area.y+span);y++)
    for(let x=Math.max(0,area.x-span);x<=Math.min(map.cols-1,area.x+span);x++){
      const u=x-area.x,v=y-area.y,forward=(u*dx+v*dy)/length,side=Math.abs(u*dy-v*dx)/length;
      const inside=area.shape==='circle' ? Math.hypot(u,v)<=reach+.25 :
        area.shape==='square' ? Math.max(Math.abs(u),Math.abs(v))<=reach/2 :
        area.shape==='cone' ? forward>0 && forward<=reach && side<=forward/2 :
        forward>0 && forward<=reach && side<.5;
      if(inside)cells.push({x,y});
    }
  return cells;
}

/** Who on this map is standing in an area. */
export function inArea(battle,map,area){
  const cells=new Set(templateCells(map,area).map(cell=>cell.x+':'+cell.y));
  return battle.actors.filter(actor=>Number.isInteger(actor.x) && (actor.sceneKey ?? map.key)===map.key && !out(actor) &&
    actorCells(actor).some(cell=>cells.has(cell.x+':'+cell.y)));
}

export function addArea(battle,area){
  if(!AREA_SHAPES[area.shape])throw new Error('Choose a shape.');
  if(!(area.size>=5 && area.size<=300))throw new Error('Give a size from 5 to 300 feet.');
  const list=(ensureTracker(battle).areas ?? []).slice(-7);
  battle.tracker.areas=[...list,{...area,id:crypto.randomUUID()}];
}
export function removeArea(battle,id){
  const list=(battle.tracker?.areas ?? []).filter(area=>area.id!==id);
  if(list.length)battle.tracker.areas=list;else delete battle.tracker?.areas;
}

/** A private roll for the DM: "2d6+3" gives {total, detail}; anything else gives null. */
export function rollFormula(expression,random=Math.random){
  const terms=diceTerms(expression);
  if(!terms || terms.reduce((sum,term)=>sum+(term.count ?? 0),0)>200)return null;
  let total=0;
  const detail=terms.map(({sign,count,faces,flat},index)=>{
    const values=faces ? Array.from({length:count},()=>1+Math.floor(random()*faces)) : null;
    const part=values ? values.reduce((sum,value)=>sum+value,0) : flat;
    total+=sign*part;
    return (sign<0 ? '− ' : index ? '+ ' : '')+(values ? count+'d'+faces+' ['+values.join(', ')+']' : flat);
  }).join(' ');
  return {total,detail};
}
