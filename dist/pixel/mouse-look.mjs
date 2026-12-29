// First person out of a fight: the mouse turns your head, a crosshair says what a click means, and Tab
// gives the cursor back for the hotbar. The capture is held by the page itself, so it outlives the
// board being rebuilt. A click while captured is passed on as a click on the middle of the view.
// Anything that needs the cursor borrows it, and the view takes the mouse back once that is gone.

/** Radians per pixel are the drag rate times this: a looking hand moves further than a dragging one. */
const EASE=.5;
/** Anything that needs the cursor: while one of these is up, the mouse is let go. */
const NEEDS_CURSOR=['dialog[open]','[role="dialog"]:not(.dm-roll)',
  // A held roll only wants the cursor from someone with something to press on it.
  '.dm-roll:has(.dm-roll-next,.dm-roll-react)','.game-boons','[role="alertdialog"]','.game-top-menu[open]',
  'aside.tavern-conversation','aside.game-parley','aside.game-flyout','aside.equipment-panel','.delve-board-layout','.delve-summary',
  '.game-delve-call','.game-loot-roll:not(.game-loot-awarded)','.dice-reaction-panel','.trade-panel','.rest-panel-body',
  '.chest-reveal','.game-defeated-card'].join();

/** Quiet this long before the mouse is taken back, so one card following another does not flicker. */
const SETTLE_MS=350;
// `lent`: the cursor went to something on screen, not by the player's choice, so it is owed back.
let board=null,freed=false,lent=false,clearAt=0,watching=false,note=null,watchTimer=0;

const captured=()=>document.pointerLockElement===document.body;
const fine=()=>globalThis.matchMedia?.('(pointer: fine)').matches;
const shown=element=>Boolean(element.getClientRects().length);
const blocked=()=>[...document.querySelectorAll(NEEDS_CURSOR)].some(shown);
const allowed=()=>Boolean(board?.frame.isConnected&&fine()&&board.allowed()&&!blocked());
const typing=target=>target?.closest?.('input,select,textarea,[contenteditable="true"]');

function capture(){
  if(!allowed()||captured())return;
  // Some browsers answer with a promise that rejects if asked too soon after letting go.
  try{document.body.requestPointerLock()?.catch?.(()=>{});}catch{/* the next click tries again */}
}
function release(){if(captured())document.exitPointerLock();}

/** Where a captured click lands: the middle of the view. */
function middle(){
  const {left,top,width,height}=board.surface.getBoundingClientRect();
  return {clientX:left+width/2,clientY:top+height/2};
}
function pass(type,event){
  const Kind=type==='pointermove'?PointerEvent:MouseEvent;
  board.surface.dispatchEvent(new Kind(type,{bubbles:true,cancelable:true,pointerType:'mouse',...middle(),
    shiftKey:event.shiftKey,button:0}));
}

function describe(){
  if(!note)return;
  const on=captured(),usable=allowed();
  note.hidden=!usable&&!on;
  note.classList.toggle('captured',on);
  note.lastElementChild.textContent=on?'Click to act · Tab for the cursor':freed?'Tab to look around again':'Click the view to look around';
}

function watch(){
  if(watching)return;
  watching=true;
  let hover=0;
  addEventListener('mousemove',event=>{
    if(!captured()||!board)return;
    board.look(-event.movementX*EASE,-event.movementY*EASE);
    // What is under the crosshair changes as the head turns: tell the game as if the mouse had gone there.
    if(!hover)hover=requestAnimationFrame(()=>{hover=0;if(captured()&&board)pass('pointermove',event);});
  },true);
  addEventListener('wheel',event=>{
    if(!captured()||!board)return;
    event.preventDefault();event.stopPropagation();
    board.zoom(Math.exp(Math.max(-180,Math.min(180,event.deltaY))*.001));
  },{capture:true,passive:false});
  addEventListener('click',event=>{
    if(!event.isTrusted||!board)return;
    if(captured()){event.preventDefault();event.stopPropagation();pass('click',event);return;}
    // The first click on the view takes the mouse rather than walking; after Tab the cursor is meant.
    if(freed||event.target!==board.surface||!allowed())return;
    event.preventDefault();event.stopPropagation();
    capture();
  },true);
  addEventListener('keydown',event=>{
    if(event.key!=='Tab'||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||typing(event.target))return;
    if(captured()){event.preventDefault();freed=true;lent=false;release();}
    else if((freed||lent)&&allowed()){event.preventDefault();freed=lent=false;capture();}
  },true);
  document.addEventListener('pointerlockchange',describe);
}

/** Cards and fights take the cursor without being told to, and hand it back the same way. */
function tend(){
  const free=allowed();
  if(captured()){
    lent=false;
    if(!free){lent=true;release();}
  }else if(board?.frame.isConnected&&!free&&freed&&blocked()){
    // Tab, then something opened with the cursor: closing that goes back to looking.
    freed=false;lent=true;
  }
  if(!free||captured())clearAt=0;
  else if(lent){
    clearAt||=Date.now();
    // A browser that wants a click first says no; the next click on the view takes the mouse as ever.
    if(Date.now()-clearAt>=SETTLE_MS){lent=false;capture();}
  }
  describe();
  if(!board?.frame.isConnected){clearInterval(watchTimer);watchTimer=0;freed=lent=false;release();}
}

/**
 * Offer mouse look on this board. `allowed` says whether now is a time for it (through someone's eyes,
 * out of a fight), `look` and `zoom` turn and narrow the view. Returns the way to withdraw.
 */
export function offerMouseLook({frame,surface,allowed:may,look,zoom}){
  watch();
  const mine=board={frame,surface,allowed:may,look,zoom};
  note=document.createElement('div');note.className='eyes-aim';note.hidden=true;
  note.append(document.createElement('i'),document.createElement('span'));
  frame.append(note);
  const made=note;
  watchTimer||=setInterval(tend,200);
  describe();
  return ()=>{
    made.remove();
    // A rebuilt board takes over at once; only a board that is truly gone lets the mouse go.
    if(board===mine)queueMicrotask(()=>{if(board===mine){board=null;release();}});
  };
}
