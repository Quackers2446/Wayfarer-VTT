// Table mode: for a session round a real table. Players roll their own dice and the DM keeps score here: the
// order of play, hit points, conditions, and what the players' screen may show. It sits beside the game's own
// combat rather than on it, so nothing moves, attacks or saves by itself.
import {actorCells} from './actor-space.mjs';
import {lineClear,makeActor} from './combat.mjs';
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
  // Where the players have been and what the DM uncovered is not part of an undo.
  const {seen,shown,focus}=battle.tracker;
  battle.tracker={...structuredClone(saved.tracker),...(seen&&{seen}),...(shown&&{shown}),...(focus&&{focus})};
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
  if(!tracker?.on || tracker.fog!=='party')return;
  const seen=readCells(tracker.seen,map.cols),before=seen.size;
  for(const key of partySight(battle,map))seen.add(key);
  if(seen.size!==before)tracker.seen=writeCells(seen,map.cols,map.rows);
}

/** The DM uncovers what can be seen from a square, or covers it again. */
export function reveal(battle,map,square,open){
  if(!mapFloor(map,square.x,square.y,battle))throw new Error('Click a square of floor.');
  const {tracker}=battle,cells=cellsSeen(battle,map,square);
  cells.add(square.x+':'+square.y);
  for(const key of ['shown','seen']){
    const saved=readCells(tracker[key],map.cols);
    for(const cell of cells)if(open && key==='shown')saved.add(cell);else if(!open)saved.delete(cell);
    tracker[key]=writeCells(saved,map.cols,map.rows);
  }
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
