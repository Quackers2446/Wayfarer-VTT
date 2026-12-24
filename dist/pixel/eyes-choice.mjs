// Whether this player looks through their character's eyes on floors that allow it. Kept apart from the
// renderer, so the game's menu can read and set it without one.
const KEY='wayfarer-first-person';
let on=null;const listeners=new Set();

export function firstPersonChosen(){
  if(on!==null)return on;
  try{return on=localStorage.getItem(KEY)==='1';}catch{return on=false;}
}
export function chooseFirstPerson(next){
  next=Boolean(next);
  const was=firstPersonChosen();
  on=next;try{localStorage.setItem(KEY,next?'1':'0');}catch{}
  if(was!==next)for(const listener of listeners)listener(next);
}
export const onFirstPersonChange=listener=>{listeners.add(listener);};
