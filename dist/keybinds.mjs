// Your own keys for actions and a few commands, kept on this device. A key you set wins over the
// built-in one; everything left alone works as it always has.
const STORE='wayfarer-keybinds';
export const WALKS={'walk-up':[0,-1],'walk-down':[0,1],'walk-left':[-1,0],'walk-right':[1,0]};
export const GENERAL=[['walk-up','Walk up','W or ↑'],['walk-down','Walk down','S or ↓'],['walk-left','Walk left','A or ←'],
  ['walk-right','Walk right','D or →'],['end-turn','End turn','Space'],['hide-ui','Hide UI for a picture','H'],
  ['fly-up','Fly up 5 ft','R'],['fly-down','Fly down 5 ft','F']];
/** Keys that keep their one job everywhere. */
const KEPT=new Set(['Escape','Tab','Enter','Backspace','Delete','Shift','Control','Alt','Meta','CapsLock']);
let cache=null;

function read(){
  if(cache)return cache;
  try{cache=JSON.parse(localStorage.getItem(STORE))??{};}catch{cache={};}
  return cache;
}
function save(){try{localStorage.setItem(STORE,JSON.stringify(cache));}catch{/* kept for this visit only */}}

/** The name of the key pressed, with Shift if held; nothing for keys that cannot be bound. */
export function combo(event){
  if(event.ctrlKey||event.metaKey||event.altKey||KEPT.has(event.key))return '';
  const digit=/^(?:Digit|Numpad)(\d)$/.exec(event.code??'')?.[1];
  const name=digit??(event.key.length===1?event.key.toLowerCase():event.key);
  return (event.shiftKey?'Shift+':'')+name;
}
const SHOWN={' ':'Space',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'};
export const keyLabel=key=>key?key.replace(/^(Shift\+)?(.*)$/,(_,shift,name)=>(shift??'')+(SHOWN[name]??(name.length===1?name.toUpperCase():name))):'';
export const keyOf=id=>read()[id]??'';
/** Which of these commands the key is set to. */
export const commandFor=(key,ids)=>key?ids.find(id=>read()[id]===key):undefined;
/** Give a command this key, taking it from whatever else here had it. */
export function bind(id,key,here=[]){
  const map=read();
  for(const other of [...here,...GENERAL.map(([name])=>name)])if(map[other]===key)delete map[other];
  map[id]=key;save();
}
export function unbind(id){delete read()[id];save();}
export function resetKeybinds(){cache={};save();}

const add=(parent,tag,className,text)=>{const element=document.createElement(tag);if(className)element.className=className;if(text)element.textContent=text;parent.append(element);return element;};

/** The settings sheet. `actions` are what the chosen character can do: [{id,name}]. */
export function openKeybinds({who,actions=[],onClose}){
  document.querySelector('dialog.keybinds')?.remove();
  const dialog=add(document.body,'dialog','keybinds');
  dialog.setAttribute('aria-label','Keyboard shortcuts');
  const here=actions.map(action=>action.id);
  let waiting='';
  const draw=()=>{
    const scroll=dialog.querySelector('.keybinds-list')?.scrollTop??0;
    dialog.replaceChildren();
    const head=add(dialog,'header');
    add(head,'h2','','Keyboard shortcuts');
    add(head,'button','keybinds-close','Done').addEventListener('click',()=>dialog.close());
    add(dialog,'p','','Choose a button, then press the key you want. Shift works too. Esc cancels.');
    const list=add(dialog,'div','keybinds-list');
    const row=(id,name,fallback)=>{
      const line=add(list,'div','keybinds-row');
      add(line,'span','',name);
      const own=keyOf(id);
      const set=add(line,'button','keybinds-key'+(own?' set':''),waiting===id?'Press a key…':keyLabel(own)||fallback||'Set key');
      set.dataset.id=id;
      set.addEventListener('click',()=>{waiting=id;draw();});
      const clear=add(line,'button','keybinds-clear','×');
      clear.setAttribute('aria-label','Clear the key for '+name);
      clear.disabled=!own;
      clear.addEventListener('click',()=>{unbind(id);waiting='';draw();});
    };
    add(list,'h3','',who?who+' can':'Actions');
    if(!actions.length)add(list,'p','','Choose a character first to set keys for their attacks and moves.');
    for(const action of actions)row(action.id,action.name);
    add(list,'h3','','General');
    for(const [id,name,fallback] of GENERAL)row(id,name,fallback);
    add(dialog,'button','keybinds-reset','Clear all my keys').addEventListener('click',()=>{resetKeybinds();waiting='';draw();});
    list.scrollTop=scroll;
    if(waiting)dialog.querySelector(`[data-id="${CSS.escape(waiting)}"]`)?.focus({preventScroll:true});
  };
  dialog.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(!waiting)return;
    if(event.key==='Escape'){event.preventDefault();waiting='';draw();return;}
    const key=combo(event);
    if(!key)return;
    event.preventDefault();
    bind(waiting,key,here);waiting='';draw();
  });
  // A space being bound must not also press the button it was waiting on.
  dialog.addEventListener('keyup',event=>{if(event.key===' ')event.preventDefault();});
  dialog.addEventListener('close',()=>{dialog.remove();onClose?.();});
  draw();
  dialog.showModal();
}
