// The play screen and the editors are most of Wayfarer's code, so each loads the first time it is
// opened. These stand-ins have the same names, so the desk calls them as before.

function screen(load){
  let pending,module;
  const get=()=>pending??=load().then(loaded=>module=loaded,error=>{pending=undefined;throw error;});
  get.loaded=()=>module;
  return get;
}
const play=screen(()=>import('./play.mjs'));
const studio=screen(()=>import('./map-studio.mjs'));
const spells=screen(()=>import('./spell-rule-editor.mjs'));
const homebrew=screen(()=>import('./homebrew-desk.mjs'));
const builder=screen(()=>import('./character-builder.mjs'));
const dungeons=screen(()=>import('./dungeon-builder.mjs'));

function waiting(element){
  if(element)element.innerHTML='<p class="screen-loading" role="status">Opening…</p>';
}
function failed(element){
  if(!element?.isConnected)return;
  element.innerHTML='<div class="screen-loading" role="alert"><p>This screen did not load. Wayfarer may have been updated, or the connection dropped.</p><button type="button" class="button">Reload</button></div>';
  element.querySelector('button').onclick=()=>location.reload();
}

function mounted(load,name){
  return (element,...args)=>{
    const module=load.loaded();
    if(module)return module[name](element,...args);
    waiting(element);
    // The desk may have moved on while this loaded.
    return load().then(loaded=>{
      if(!element.isConnected)return;
      element.innerHTML='';
      return loaded[name](element,...args);
    },()=>failed(element));
  };
}
export const mountMapStudio=mounted(studio,'mountMapStudio');
export const mountSpellRuleEditor=mounted(spells,'mountSpellRuleEditor');
export const mountHomebrewDesk=mounted(homebrew,'mountHomebrewDesk');
export const mountCharacterBuilder=mounted(builder,'mountCharacterBuilder');
export const mountDungeonBuilder=mounted(dungeons,'mountDungeonBuilder');

// What showPlay was last asked for while the play screen was still loading.
let wanted=null;
export function showPlay(data){
  const module=play.loaded();
  if(module){wanted=null;return module.showPlay(data);}
  wanted=data;
  if(!data)return;
  const element=document.querySelector('#play-mount');
  waiting(element);
  play().then(loaded=>{
    const latest=wanted;
    wanted=null;
    if(latest)loaded.showPlay(latest);
  },()=>failed(element));
}

// Until a room has been opened there is no room sheet to report on.
const NO_ROOM_SHEET=Object.freeze({roomSheetEditable:false,roomInventoryEditable:false,roomSizeEditable:false,roomSheetOwner:false});
export const roomSheetStatus=id=>play.loaded()?.roomSheetStatus(id) ?? NO_ROOM_SHEET;
export const currentRoomSheet=id=>play.loaded()?.currentRoomSheet(id);

const inRoom=name=>(...args)=>{
  const module=play.loaded();
  return module ? module[name](...args) : play().then(loaded=>loaded[name](...args));
};
export const addRoomGold=inRoom('addRoomGold');
export const saveRoomCharacter=inRoom('saveRoomCharacter');
export const setGamePixelSprite=inRoom('setGamePixelSprite');
export const setGameTokenImage=inRoom('setGameTokenImage');
// This also updates the practice room kept in this browser, so it loads the play screen if needed.
export function syncLocalCharacterToken(...args){
  const module=play.loaded();
  if(module)return module.syncLocalCharacterToken(...args);
  play().then(loaded=>loaded.syncLocalCharacterToken(...args)).catch(()=>{});
}
export function syncAccountCharacters(characters){
  const module=play.loaded();
  if(module)return module.syncAccountCharacters(characters);
  if(wanted)wanted.characters=characters;
}

// Start fetching a screen as soon as someone points at the way into it.
const WAYS_IN=[
  ['a[href^="#play"],a[href^="#game"]',play],
  ['a[href="#map-studio"]',studio],
  ['a[href="#spell-library"]',spells],
  ['a[href="#homebrew"]',homebrew],
  ['a[href="#dungeon-builder"]',dungeons],
  ['[data-action="build-character"]',builder],
];
function reachingFor(event){
  for(const [selector,load] of WAYS_IN)if(event.target.closest?.(selector))load().catch(()=>{});
}
document.addEventListener('pointerover',reachingFor,{passive:true});
document.addEventListener('focusin',reachingFor);
// A room should open at once, so fetch the play screen quietly after the desk is up.
addEventListener('load',()=>{
  if(navigator.connection?.saveData)return;
  const idle=window.requestIdleCallback ?? (task=>setTimeout(task,1500));
  idle(()=>play().catch(()=>{}),{timeout:4000});
},{once:true});
