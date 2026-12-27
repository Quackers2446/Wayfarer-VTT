// The opening of a delve's chest: a reel for each roll that runs down to what it gave, then a burst of
// light in the colour of the best thing found. Everyone looking at the floor sees it, whoever opened it.
import {playSound} from './audio-engine.mjs';
import {RARITIES,rollChest,seeded} from './delve-loot.mjs';
import {escape} from './format.mjs';
import {itemArt,itemSVG} from './item-art.mjs';

/** Cards on a reel before the one it stops at, and after. */
export const BEFORE=30;
const AFTER=4,CARD=112,GAP=6;
// Each roll gets its own turn: the next reel only appears once the last has settled.
const INTRO=1100,SPIN=2300,PAUSE=650,LINGER=7000;

const rank=label=>Math.max(0,RARITIES.findIndex(([,name])=>name===label));
/** The key of a rarity's colour, from the name written on an item. */
export const tierOf=label=>RARITIES[rank(label)][0];

/**
 * Note which chests are shut, and give back those that were shut the last time and are open now, as they
 * were while shut (so their contents are there even if somebody has already emptied them).
 */
export function newlyOpened(shut,markers){
  const opened=[];
  for(const marker of markers??[]){
    if(marker.type!=='treasure')continue;
    if(marker.sealed)shut.set(marker.id,structuredClone(marker));
    else if(shut.has(marker.id)){opened.push({...shut.get(marker.id),openedBy:marker.openedBy});shut.delete(marker.id);}
  }
  return opened;
}

/** What each roll gave. A chest saved before the order was kept shows its stacks one by one. */
export const drawnFrom=chest=>chest.drawn??(chest.items??[]).flatMap(item=>
  Array.from({length:item.quantity??1},()=>({name:item.name,rarity:item.rarity}))).slice(0,chest.rolls??4);

/**
 * One reel: the card it stops on at `BEFORE`, the rest rolled from the same chest's own table, so what
 * runs past comes up as often as it really would.
 */
export function reelCards(chest,won,random){
  const cards=[];
  while(cards.length<BEFORE+1+AFTER)cards.push(...rollChest({level:chest.level??1,grade:chest.grade??'wooden',random}).drawn);
  cards.length=BEFORE+1+AFTER;
  cards[BEFORE]=won;
  return cards;
}

// Little eight by eight pictures, one letter to a dot.
const SHADES={o:'#2a1c22',w:'#f4efe0',g:'#b9c0c9',d:'#7a8290',b:'#8a5a34',t:'#c9a66a',r:'#c8434a',y:'#f0c75a',u:'#4f86c6',p:'#9a5fc0'};
const ICONS={
  potion:['   bb   ','   ww   ','  o  o  ',' o    o ','orrrrrro','orwrrrro',' orrrro ','  oooo  '],
  scroll:[' tttttt ','twwwwwwt',' wddddw ',' wwwwww ',' wddddw ',' wwwwww ','twwwwwwt',' tttttt '],
  blade:['      ww','     wgw','    wgd ','   wgd  ','y wgd   ',' ygd    ',' byy    ','bb  y   '],
  bow:['  bb    ','  w bb  ','  w  bb ','ggwgggbw','  w  bb ','  w bb  ','  bb    ','        '],
  shield:['dddddddd','dgggyggd','dggyyygd','dgggyggd','dgggyggd',' dggggd ','  dggd  ','   dd   '],
  armor:['dd    dd','dggddggd','dggggggd',' dgyygd ',' dggggd ',' dgyygd ',' dggggd ',' dddddd '],
  ring:['   uu   ','  uwuu  ','  yuuy  ',' y    y ',' y    y ',' y    y ','  y  y  ','   yy   '],
  cloak:['   yy   ','  pppp  ',' ppwppp ',' pppppp ','pppppppp','pppppppp','ppp  ppp','pp    pp'],
  gem:['        ','  uuuu  ',' uwwuuu ','uwuuuuuu',' uuuuuu ','  uuuu  ','   uu   ','        '],
  tools:['g     g ',' g   g  ','  g g   ','   g    ','  g g   ',' b   b  ','bb   bb ','        '],
  pouch:['  t  t  ','   tt   ','  bbbb  ',' bbbbbb ','bbbyybbb','bbbyybbb','bbbbbbbb',' bbbbbb '],
  egg:['   ww   ','  wwww  ',' wwtwww ',' wwwwtw ','wwtwwwww','wwwwwtww',' wwwwww ','  wwww  '],
};
export function iconFor(name){
  const n=String(name).toLowerCase();
  return /\begg\b/.test(n)?'egg':/potion/.test(n)?'potion':/scroll/.test(n)?'scroll':/shield/.test(n)?'shield':/armor|mail|breastplate|half plate/.test(n)?'armor':
    /^(\+\d )?plate/.test(n)?'armor':/\bring\b/.test(n)?'ring':/cloak/.test(n)?'cloak':/agate|bloodstone|amethyst|diamond/.test(n)?'gem':
    /bow/.test(n)?'bow':/sword|dagger|rapier|mace|hammer|axe|staff/.test(n)?'blade':/tools/.test(n)?'tools':'pouch';
}
const picture=rows=>`<svg viewBox="0 0 8 8" shape-rendering="crispEdges" aria-hidden="true">${rows.map((row,y)=>[...row].map((dot,x)=>
  SHADES[dot]?`<rect x="${x}" y="${y}" width="1" height="1" fill="${SHADES[dot]}"/>`:'').join('')).join('')}</svg>`;

// Wood or metal, and its bands.
const CHESTS={wooden:['#8a5a34','#6b4326','#8d929c'],iron:['#6f7885','#525a66','#c3cad4'],gilded:['#d9a93f','#a87c27','#fff0b0'],lord:['#8e2f3a','#641f2a','#f0c75a']};
function chestPicture(grade){
  const [body,shade,band]=CHESTS[grade]??CHESTS.wooden,box=(x,y,w,h,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
  return `<svg class="chest-art" viewBox="0 0 24 20" shape-rendering="crispEdges" aria-hidden="true">
    <g class="chest-base">${box(2,9,20,10,'#1d1216')}${box(3,10,18,8,body)}${box(3,15,18,3,shade)}${box(5,10,2,8,band)}${box(17,10,2,8,band)}</g>
    <g class="chest-lid">${box(2,3,20,7,'#1d1216')}${box(3,4,18,5,body)}${box(4,4,16,1,band)}${box(5,4,2,5,band)}${box(17,4,2,5,band)}${box(10,7,4,5,'#1d1216')}${box(11,8,2,3,'#f0c75a')}</g>
  </svg>`;
}

// Magic gear has its own drawing; supplies, potions and scrolls use the small ones above.
const cardPicture=(name,rarity)=>{
  const art=rarity&&rarity!=='Supplies'?itemArt({name,rarity,magic:true}):null;
  return art?itemSVG(art):picture(ICONS[iconFor(name)]);
};
const card=({name,rarity})=>`<div class="chest-card" data-rarity="${tierOf(rarity)}">${cardPicture(name,rarity)}<span>${escape(name)}</span><small>${escape(rarity??'')}</small></div>`;

/** “Aria opens the iron chest”. */
export const headline=({name,openedBy})=>openedBy?openedBy+' opens '+(name.startsWith('The ')?'t'+name.slice(1):'the '+name[0].toLowerCase()+name.slice(1)):name;

export function createChestReveals({play=playSound}={}){
  let scope,shut=new Map(),queue=[],current=null;
  const played=new Set();

  function sync(next,markers){
    if(next!==scope){scope=next;shut=new Map();queue=[];close();}
    if(scope==null)return;
    for(const chest of newlyOpened(shut,markers)){
      const key=scope+'|'+chest.id;
      if(!played.has(key)){played.add(key);queue.push(chest);}
    }
    if(!current)nextUp();
  }

  function nextUp(){
    const chest=queue.shift();
    if(chest)show(chest);
  }

  function show(chest){
    const drawn=drawnFrom(chest),coins=Object.entries(chest.lootCurrency??{}).filter(([,n])=>n>0);
    const best=drawn.reduce((top,item)=>rank(item.rarity)>rank(top)?item.rarity:top,drawn[0]?.rarity);
    const random=seeded([...String(chest.id)].reduce((sum,ch)=>sum*31+ch.charCodeAt(0)|0,7));
    const node=document.createElement('div');
    node.className='chest-reveal';
    node.setAttribute('role','dialog');
    node.setAttribute('aria-label',chest.name);
    node.innerHTML=`<div class="chest-stage">
      <h2>${escape(headline(chest))}</h2>
      <div class="chest-burst"><i class="chest-rays"></i><i class="chest-beam"></i>${chestPicture(chest.grade)}</div>
      <div class="chest-reels">${drawn.map(won=>`<div class="chest-reel"><div class="chest-strip">${reelCards(chest,won,random).map(card).join('')}</div></div>`).join('')}</div>
      <p class="chest-coins">${coins.map(([unit,n])=>`<b data-count="${n}">0</b> ${escape(unit)}`).join(' · ')}</p>
      <button type="button" class="chest-skip">Skip</button>
    </div>`;
    document.body.append(node);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const state={node,done:false,timers:[],frame:0};
    current=state;

    const reels=[...node.querySelectorAll('.chest-reel')].map((reel,i)=>{
      // Stop somewhere on the card, not always dead on its middle.
      const off=(random()-.5)*CARD*.7;
      return {reel,strip:reel.firstElementChild,won:drawn[i],time:SPIN,start:i*(SPIN+PAUSE),off,end:BEFORE*(CARD+GAP)+CARD/2+off,passed:0,landed:false};
    });
    const place=(entry,at)=>{entry.strip.style.transform=`translateX(${entry.reel.clientWidth/2-at}px)`;};

    function land(entry,quiet){
      if(entry.landed)return;
      entry.landed=true;
      place(entry,entry.end);
      entry.reel.dataset.landed=tierOf(entry.won.rarity);
      entry.strip.children[BEFORE].classList.add('won');
      if(!quiet)void play(rank(entry.won.rarity)>=rank('Rare')?'critical':'lock',{volume:.7});
    }

    function finish(quiet=false){
      if(state.done)return;
      state.done=true;
      cancelAnimationFrame(state.frame);
      for(const entry of reels){entry.reel.dataset.live='';land(entry,quiet);}
      // The light stays plain until every reel has stopped, so its colour gives nothing away.
      node.dataset.best=tierOf(best);
      node.classList.add('open','spinning','done');
      for(const value of node.querySelectorAll('[data-count]'))value.textContent=value.dataset.count;
      node.querySelector('.chest-skip').textContent='Continue';
      if(coins.length)void play('coins');
      state.timers.push(setTimeout(()=>{close();nextUp();},LINGER));
    }

    function spin(){
      node.classList.add('spinning');
      const began=performance.now();
      const step=now=>{
        for(const entry of reels){
          if(entry.landed)continue;
          const waited=now-began-entry.start;
          if(waited<0)continue;
          if(entry.reel.dataset.live==null)entry.reel.dataset.live='';
          const t=Math.min(1,waited/entry.time),at=CARD/2+(entry.end-CARD/2)*(1-(1-t)**4);
          place(entry,at);
          // A click for each card that goes under the pointer.
          const passed=Math.floor(at/(CARD+GAP));
          if(passed!==entry.passed){entry.passed=passed;void play('dice-b',{rate:1.7,volume:.22});}
          if(t===1)land(entry);
        }
        if(reels.every(entry=>entry.landed))finish(true);
        else state.frame=requestAnimationFrame(step);
      };
      state.frame=requestAnimationFrame(step);
    }

    const advance=()=>{if(state.done){close();nextUp();}else finish();};
    node.addEventListener('click',advance);
    // Nothing else hears the keys while this is up, so nobody walks off behind it.
    state.keys=event=>{
      if(event.ctrlKey||event.metaKey||event.altKey||event.key==='Tab')return;
      event.stopImmediatePropagation();
      if(!['Escape','Enter',' '].includes(event.key))return;
      event.preventDefault();
      if(!event.repeat)advance();
    };
    window.addEventListener('keydown',state.keys,true);
    node.querySelector('.chest-skip').focus({preventScroll:true});
    for(const entry of reels)place(entry,CARD/2);
    void play('door',{volume:.8});
    if(reduced)finish();
    else state.timers.push(setTimeout(()=>node.classList.add('open'),INTRO*.55),setTimeout(spin,INTRO));
  }

  function close(){
    if(!current)return;
    const {node,timers,frame,keys}=current;
    current=null;
    timers.forEach(clearTimeout);
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown',keys,true);
    node.remove();
  }

  return {sync,close,get showing(){return Boolean(current);}};
}
