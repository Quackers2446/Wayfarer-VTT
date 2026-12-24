// How this player likes the board's effects. Kept in the browser: it changes nothing anyone else sees.
const KEY='wayfarer-pixel-effects';
const DEFAULTS={effects:'auto',ambient:'on',weather:{}};
let current=null;
const listeners=new Set();

function read(){
  try{return {...DEFAULTS,...JSON.parse(globalThis.localStorage?.getItem(KEY)??'{}')};}
  catch{return {...DEFAULTS};}
}
export const pixelSettings=()=>current??=read();
export function setPixelSettings(patch){
  current={...pixelSettings(),...patch};
  try{globalThis.localStorage?.setItem(KEY,JSON.stringify(current));}catch{/* private browsing keeps it for the visit */}
  for(const listener of listeners)listener(current);
}
export function onPixelSettings(listener){listeners.add(listener);return ()=>listeners.delete(listener);}

export const EFFECT_MODES=['auto','pixel','cinematic'],AMBIENT_LEVELS=['on','off'];
/** The weather to draw on a map: this player's choice for it, else what the map was made with. */
export function weatherFor(key,battle){
  const chosen=pixelSettings().weather[key]??battle?.weather;
  return chosen==='off'?undefined:chosen;
}
export const nextOf=(list,value)=>list[(list.indexOf(value)+1)%list.length];
/** Whether pixel effects stand in for the video clips on a board. `board` is its pixel view, if it has one. */
export const pixelReplaces=(board,mode=pixelSettings().effects)=>mode==='pixel'||mode==='auto'&&Boolean(board)&&!board.painted;
