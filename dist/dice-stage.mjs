// Where a roll can land. The board on screen offers its floor; without one the dice use the open table.
const KEY='wayfarer-dice-world';
let provider=null,chosen=null;

export function diceInWorld(){
  if(chosen!==null)return chosen;
  try{return chosen=localStorage.getItem(KEY)!=='off';}catch{return chosen=true;}
}
export function setDiceInWorld(on){
  chosen=Boolean(on);
  try{localStorage.setItem(KEY,chosen?'on':'off');}catch{}
}
/** `next(actorId)` answers with a stage, or null where that roller cannot be seen. Returns how to withdraw it. */
export function provideDiceStage(next){
  provider=next;
  return ()=>{if(provider===next)provider=null;};
}
export function diceStageFor(actorId){
  if(!diceInWorld())return null;
  try{return provider?.(actorId)??null;}catch{return null;}
}
