// The board with nothing over it, for taking pictures. A class on the page, so it outlasts redraws;
// Escape or H brings everything back, and a small button does the same for anyone without a keyboard.
const HIDDEN='ui-hidden',IDLE_MS=2000;
let button=null,timer=0;

export const cleanView=()=>document.body.classList.contains(HIDDEN);

/** Show the way back for a moment, then take it (and the pointer) out of the picture. */
function wake(){
  clearTimeout(timer);
  document.body.classList.remove('ui-idle');
  timer=setTimeout(()=>document.body.classList.add('ui-idle'),IDLE_MS);
}
function onKey(event){
  if(!cleanView()||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.key!=='Escape'&&event.key.toLowerCase()!=='h')return;
  event.preventDefault();event.stopImmediatePropagation();
  setCleanView(false);
}

export function setCleanView(on){
  if(on===cleanView())return;
  document.body.classList.toggle(HIDDEN,on);
  const listen=on?'addEventListener':'removeEventListener';
  for(const type of ['pointermove','pointerdown'])window[listen](type,wake,true);
  window[listen]('keydown',onKey,true);
  // Leaving the game by the back button must not leave the next page bare.
  window[listen]('hashchange',leave);
  if(!on){clearTimeout(timer);document.body.classList.remove('ui-idle');button?.remove();button=null;return;}
  button=document.createElement('button');
  button.type='button';button.className='ui-show';button.textContent='Show UI (Esc)';
  button.addEventListener('click',()=>setCleanView(false));
  document.body.append(button);
  document.activeElement?.blur?.();
  wake();
}
const leave=()=>setCleanView(false);
