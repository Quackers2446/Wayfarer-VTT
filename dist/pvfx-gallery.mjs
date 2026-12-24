// Every pixel effect the game carries, at the board's scale, with the tables that use it. Local only.
import {drawFrame,effectInfo,frameAt,sheet} from './pvfx.mjs';
import {PVFX} from './pvfx-index.mjs';
import * as M from './pvfx-map.mjs';

/** Which table rows name each effect, read from the tables themselves. */
function hooksById(){
  const hooks=new Map();
  const walk=(value,hook)=>{
    if(typeof value==='string'){
      const id=value.split('@')[0];
      if(PVFX[id]){if(!hooks.has(id))hooks.set(id,new Set());hooks.get(id).add(hook);}
    }else if(Array.isArray(value)){
      // A row that starts with a pattern is named by it.
      if(value[0] instanceof RegExp)value.slice(1).forEach(item=>walk(item,hook+' /'+value[0].source.slice(0,28)+'/'));
      else value.forEach(item=>walk(item,hook));
    }else if(value&&typeof value==='object'&&!(value instanceof RegExp)){
      for(const [key,item] of Object.entries(value))walk(item,hook+' '+key);
    }
  };
  for(const [name,table] of Object.entries(M))if(name!=='HELD_BACK')walk(table,name);
  return hooks;
}

const DOTS=24,SIZE=184;
const hooks=hooksById();
const list=document.querySelector('#effects'),search=document.querySelector('#search'),family=document.querySelector('#family'),
  dotChoice=document.querySelector('#dot'),count=document.querySelector('#count');
const cards=[],showing=new Set();

const watch=new IntersectionObserver(entries=>{
  for(const entry of entries){
    const card=entry.target.card;
    if(entry.isIntersecting){showing.add(card);card.start=performance.now();}
    else showing.delete(card);
  }
});

for(const id of Object.keys(PVFX).sort()){
  const info=effectInfo(id),figure=document.createElement('figure'),canvas=document.createElement('canvas');
  const caption=document.createElement('figcaption'),used=[...hooks.get(id)??[]];
  canvas.width=canvas.height=SIZE;
  const name=document.createElement('b'),facts=document.createElement('small'),where=document.createElement('small');
  name.textContent=id;
  facts.textContent=`${info.w}×${info.h} · ${info.frames} frames · ${info.duration} ms${info.loop?' · loop':''}`;
  where.textContent=used.slice(0,4).join(', ')+(used.length>4?` and ${used.length-4} more`:'')||'picked by code';
  caption.append(name,facts,where);
  figure.append(canvas,caption);
  list.append(figure);
  const card={id,info,figure,canvas,start:0,words:(id+' '+used.join(' ')).toLowerCase()};
  figure.card=card;
  figure.addEventListener('click',()=>{card.start=performance.now();});
  cards.push(card);
  watch.observe(figure);
}
for(const name of [...new Set(cards.map(card=>card.id.split('/')[0]))])family.append(new Option(name,name));

function filter(){
  const text=search.value.trim().toLowerCase();
  let shown=0;
  for(const card of cards){
    const match=(!text||card.words.includes(text))&&(!family.value||card.id.startsWith(family.value+'/'));
    card.figure.hidden=!match;
    if(match)shown++;
  }
  count.textContent=shown+' of '+cards.length;
}
search.addEventListener('input',filter);
family.addEventListener('change',filter);
filter();

function paint(now){
  const dot=Number(dotChoice.value),square=DOTS*dot;
  for(const card of showing){
    const {info,canvas}=card,context=canvas.getContext('2d');
    const wide=Math.max(SIZE,info.w*dot),tall=Math.max(SIZE,info.h*dot);
    if(canvas.width!==wide||canvas.height!==tall){canvas.width=wide;canvas.height=tall;}
    context.clearRect(0,0,wide,tall);
    context.imageSmoothingEnabled=false;
    const x=Math.round(wide/2-info.w*dot/2+info.px*dot),y=Math.round(tall/2-info.h*dot/2+info.py*dot);
    context.fillStyle='#3a4a3c';
    context.fillRect(Math.round(x-square/2),Math.round(y-square/2),square,square);
    const image=sheet(info);
    if(!image.ready)continue;
    // One-shots rest a moment, then play again.
    const elapsed=Math.max(0,now-card.start);
    const frame=frameAt(info,info.loop?elapsed:elapsed%(info.duration+700),info.loop);
    if(frame>=0)drawFrame(context,info,image,frame,x,y,dot);
  }
  requestAnimationFrame(paint);
}
requestAnimationFrame(paint);
