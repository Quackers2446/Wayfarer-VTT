// Stands where the flat board would for a map that carries its own floor plan (`map.pixel`).
// The 3D code is fetched the first time one opens; if it cannot run, the flat board takes over.
import {createCamera} from '../map-camera.mjs';
import {delveResult,delveWon} from '../delve-result.mjs';

let onShow=null,made=null,queue=Promise.resolve();
/** Fetch the renderer and put up this map's floor, one build at a time. */
function load(map){
  const task=queue.then(async()=>{
    const [{build},{createBoard},{clearFigures}]=await Promise.all([import('./scene.mjs'),import('./board.mjs'),import('./figures.mjs')]);
    if(onShow!==map.key){
      onShow=null;clearFigures();
      await build(map.pixel);
      onShow=map.key;
    }
    return made=createBoard;
  });
  queue=task.catch(()=>{});
  return task;
}

/** The boss is down: say where to go next, over the board. */
function wonBanner(map){
  let box=null,title,words,home;
  return {
    panel(frame){
      box=document.createElement('div');box.className='dungeon-panel pixel-banner';box.hidden=true;
      title=document.createElement('b');
      words=document.createElement('span');
      home=document.createElement('button');
      home.type='button';home.className='button gold small';home.dataset.play='hub-action';home.dataset.id='delve-return';
      box.append(title,words,home);
      frame.append(box);
      return {remove:()=>box.remove()};
    },
    watch(battle){
      const result=delveResult(battle);
      box.hidden=!result&&(Boolean(battle.round)||!delveWon(battle,map));
      if(box.hidden)return;
      const chest=map.pixel.chests.find(entry=>entry.boss);
      const opened=battle.markers?.find(marker=>marker.id===chest?.id)?.looted;
      title.textContent=result?(result.status==='cleared'?'Keep cleared':'Delve ended'):'The lord has fallen';
      words.textContent=result?'Your party’s receipt is at the delve board.':battle.lootRolls?.length?
        'Finish the loot rolls before extracting.':opened?'The party can extract when ready.':
          'The lord’s chest is unlocked. Open it before your party extracts.';
      home.textContent=result?'Return to Driftwood Tavern':'Confirm extraction';
      home.disabled=!result&&Boolean(battle.lootRolls?.length);
    },
  };
}

/** Fetch the renderer and its art ahead of time, so the first room is not waiting on the download. */
export function warmPixelBoard(){
  queue.then(()=>Promise.all([import('./scene.mjs'),import('./board.mjs'),import('./figures.mjs'),import('./art.mjs').then(art=>art.load())])).catch(()=>{});
}

export function createPixelCamera(frame,controls,map,...rest){
  const [saved]=rest;
  let real=null,gone=false,shown=null,painter=null;
  const surface=frame.querySelector('#play-grid'),grid=surface.firstElementChild;
  grid.hidden=true;
  frame.classList.add('iso-board','iso-pixel');
  const plain=()=>{frame.classList.remove('iso-board','iso-pixel');grid.hidden=false;};
  const open=createBoard=>createBoard(map.pixel,map.module==='Delve'?wonBanner(map):undefined)(frame,controls,map,...rest);
  // Until the floor has been drawn once, this says when it will be.
  let drawn=null;
  // The game rebuilds its screen often; once the floor is up, the board must be back before the next frame.
  if(made&&onShow===map.key)real=open(made);
  else drawn=load(map).then(createBoard=>{
    if(gone)return;
    real=open(createBoard);
  }).catch(error=>{
    console.error('The pixel board could not start.',error);
    if(gone)return;
    plain();
    real=createCamera(frame,controls,map,...rest);
  }).then(()=>{
    if(!real)return;
    if(shown)real.scene(...shown);
    if(painter)real.paint(painter);
    // Two frames on, what was just set up is on the screen.
    return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  }).finally(()=>{drawn=null;});
  return {
    waiting:()=>drawn,
    state:()=>real?.state()??saved,
    gesturing:()=>real?.gesturing()??false,
    scene(...args){shown=args;real?.scene(...args);},
    paint(next){painter=next;real?.paint(next);},
    repaint(){real?.repaint?.();},
    control:(...args)=>real?.control(...args),
    pan:(...args)=>real?.pan(...args),
    reveal:(...args)=>real?.reveal(...args),
    destroy(){
      gone=true;
      if(real){real.destroy();return;}
      plain();
    },
  };
}
