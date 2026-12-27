// Plays the PVFX Foundry pixel effects over a board. It only draws: what to play is decided by
// pvfx-cues.mjs from the action log and the board's state, so every player sees the same things.
//
// A cue is {id, at, ...}. `at` and `from` are map cells ({x, y, creatureSize}); the rest is optional:
//   kind    play (default), flight (travels from → at), beam (stretched from → at), aim (turned from → at)
//   anchor  body, ground, head or screen-free 'point'; worked out from the art's pivot when left out
//   delay   ms before it starts       scale  size on top of one art dot to one board dot
//   span    make it this many squares wide (areas)      flip  mirror it left to right
//   fit     no wider than this many squares (auras), still in whole dots
//   key     names a loop so it keeps running between syncs     every  replay a one-shot this often
import {PVFX,PVFX_VARIANTS} from './pvfx-index.mjs';
import {cellCenter} from './map-grid.mjs';
import {boardProjection} from './board-views.mjs';
import {MAX_LOOPS,MAX_SHOTS} from './pvfx-map.mjs';

/** The board draws 24 dots to a square. */
const DOTS=24;
// Shots drawn smaller than their art: a full-size arrow is longer than two creatures are wide.
const TRIM={'projectiles/arrow-flight':.65};
// Through a character's eyes a square is measured MEASURED squares off, and what is farther is drawn smaller.
// A shot is held to EYES of that, and not drawn closer than NEAR squares, where it would fill the screen.
const MEASURED=3,EYES=.6,NEAR=1.3;
const PATH='/assets/pvfx/';
/** The widest a one-shot on a creature may be, in squares, so a swing never covers the whole fight. */
const FIT=2.6;
/** Art with a fitting drawn under it that the board does not want: it is rubbed out, and the pivot raised to suit. */
const BARE={'smoke/steam-vent':{py:56,from:50,fitting:62}};

export function effectInfo(id){
  if(!id)return null;
  const at=id.indexOf('@'),base=at<0?id:id.slice(0,at),entry=PVFX[base];
  if(!entry)return null;
  const [w,h,px,py,frames,ms,loop,impact,tags]=entry;
  // A colour the pack does not have falls back to the effect's own.
  const name=at<0||PVFX_VARIANTS.has(id)?id:base;
  return {id:name,base,url:PATH+name+'.png',w,h,px,py:BARE[base]?.py??py,frames,ms,loop:Boolean(loop),impact:impact<0?null:impact,duration:frames*ms,tags};
}

/** Which frame shows after `elapsed` ms; -1 before it starts or once a one-shot is over. */
export function frameAt(info,elapsed,loop=info.loop){
  if(!(elapsed>=0))return -1;
  const frame=Math.floor(elapsed/info.ms);
  return loop?frame%info.frames:frame<info.frames?frame:-1;
}

/** How an effect with no anchor given sits on a creature: art that stands on its bottom edge goes on the floor. */
export const anchorFor=info=>info.py>info.h*.64?'ground':'body';

export const flightTime=squares=>Math.min(650,Math.max(140,Math.round(squares*55)));
const squaresBetween=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))||0;

/**
 * When the blow of a list of cues lands, in ms: the first cue marked `hit`, a shot's arrival,
 * or else the longest build-up.
 */
export function impactTime(cues){
  let longest=0;
  for(const cue of cues){
    const info=effectInfo(cue.id);
    if(!info)continue;
    const delay=cue.delay??0;
    if(cue.hit)return delay+(info.impact??0);
    longest=Math.max(longest,delay+(cue.kind==='flight'?flightTime(squaresBetween(cue.from,cue.at)):info.impact??Math.min(360,info.duration*.4)));
  }
  return longest;
}

/**
 * Rubs the fitting out from under each frame of a sheet (RGBA bytes, in place). Below row `from`, thin threads go
 * first; then everything from the narrowest point above the fitting, which starts at row `fitting`, downward.
 */
export function rubOut(data,width,{w,h,frames},{from,fitting}){
  const columns=Math.max(1,Math.round(width/w));
  for(let frame=0;frame<frames;frame++){
    const left=(frame%columns)*w,top=Math.floor(frame/columns)*h;
    const at=(x,y)=>((top+y)*width+left+x)*4+3;
    const wide=[];
    for(let y=from;y<h;y++){
      let run=0;
      wide[y]=0;
      for(let x=0;x<=w;x++){
        if(x<w&&data[at(x,y)]){run++;continue;}
        if(run&&run<=4&&y<fitting)for(let back=x-run;back<x;back++)data[at(back,y)]=0;
        else wide[y]+=run;
        run=0;
      }
    }
    let neck=fitting;
    for(let y=fitting-1;y>=from;y--)if(wide[y]<wide[neck]||neck===fitting)neck=y;
    for(let y=neck;y<h;y++)for(let x=0;x<w;x++)data[at(x,y)]=0;
  }
}
function bare(image,info){
  const canvas=document.createElement('canvas');
  canvas.width=image.width;canvas.height=image.height;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(image,0,0);
  const pixels=context.getImageData(0,0,canvas.width,canvas.height);
  rubOut(pixels.data,canvas.width,info,BARE[info.base]);
  context.putImageData(pixels,0,0);
  canvas.ready=true;
  return canvas;
}

const images=new Map();
const LIMIT=140;
/** A sheet, fetched the first time it is wanted and dropped when it has gone longest unused. */
export function sheet(info){
  let image=images.get(info.url);
  if(image){images.delete(info.url);images.set(info.url,image);return image;}
  // Outside a page (the rules tests) there is nothing to load and nothing to draw.
  if(typeof Image==='undefined')return {ready:false};
  image=new Image();image.decoding='async';
  image.ready=false;
  const loaded=image;
  image.onload=()=>{
    if(BARE[info.base])images.set(info.url,bare(loaded,info));
    else loaded.ready=true;
  };
  image.onerror=()=>{image.failed=true;};
  image.src=info.url;
  images.set(info.url,image);
  if(images.size>LIMIT)images.delete(images.keys().next().value);
  return image;
}
export const preload=ids=>{for(const id of ids){const info=effectInfo(id);if(info)sheet(info);}};

const reducedMotion=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Draw one frame with its pivot at (x, y), `dot` screen pixels to an art pixel. */
export function drawFrame(context,info,image,frame,x,y,dot,{angle=0,flip=false,upend=false,stretch=1,alpha=1}={}){
  const columns=Math.max(1,Math.round(image.width/info.w));
  context.save();
  context.translate(Math.round(x),Math.round(y));
  if(angle)context.rotate(angle);
  if(flip||upend)context.scale(flip?-1:1,upend?-1:1);
  if(alpha!==1)context.globalAlpha=alpha;
  context.drawImage(image,(frame%columns)*info.w,Math.floor(frame/columns)*info.h,info.w,info.h,
    Math.round(-info.px*dot*stretch),Math.round(-info.py*dot),Math.round(info.w*dot*stretch),Math.round(info.h*dot));
  context.restore();
}

/**
 * A canvas over one board. `getView` answers {map, grid, layer, sight, fogEnabled}, as the combat cues hold it.
 */
export function createPvfxStage(getView,{className='pvfx-stage',onSettled}={}){
  const shots=new Set();
  let loops=new Map();
  let canvas=null,context=null,frameRequest=0,busy=false;

  function ensureCanvas(view){
    if(!canvas){
      canvas=document.createElement('canvas');canvas.className=className;canvas.setAttribute('aria-hidden','true');
      context=canvas.getContext('2d');
    }
    if(canvas.parentElement!==view.layer)view.layer.prepend(canvas);
    return canvas;
  }

  function paint(now){
    frameRequest=0;
    const view=getView();
    for(const shot of shots){
      const elapsed=now-shot.start;
      if(elapsed>=shot.length)shots.delete(shot);
    }
    if(!view?.layer?.isConnected){
      // The board is being rebuilt: keep the clock running and try again.
      if(shots.size||loops.size)request();
      else settle();
      return;
    }
    ensureCanvas(view);
    const {map,grid,layer}=view;
    const origin=layer.getBoundingClientRect(),bounds=grid.getBoundingClientRect();
    const ratio=Math.min(devicePixelRatio||1,2);
    const width=Math.max(1,Math.round(origin.width*ratio)),height=Math.max(1,Math.round(origin.height*ratio));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    context.clearRect(0,0,width,height);
    context.imageSmoothingEnabled=false;
    const projection=boardProjection(grid,map,bounds),square=map.size*projection.scaleX*ratio;
    const seen=cell=>!view.fogEnabled||!view.sight||view.sight.has(Math.round(cell.x)+':'+Math.round(cell.y));
    // How large something at this square is drawn beside a square near the eyes; a flat or tilted board has one size.
    const shrink=cell=>projection.firstPerson?MEASURED/Math.max(MEASURED,projection.depth(...cellCenter(map,cell))):1;
    const spot=(cell,anchor,who)=>{
      const [mx,my]=cellCenter(map,cell);
      const ground=projection.floor?.(mx,my,who),body=projection.point(mx,my,undefined,who);
      let at=anchor==='ground'?ground??body:body;
      const size={S:1,M:1,L:2,H:3,G:4}[cell.creatureSize]??1;
      const x=(at.x-origin.left)*ratio,y=(at.y-origin.top)*ratio;
      // Just over the top of the token.
      if(anchor==='head')return {x,y:y-square*shrink(cell)*(.1+.45*size)};
      // A flat board has no floor under the body, so art that stands on its feet starts below the middle.
      if(anchor==='ground'&&!ground)return {x,y:y+square*.32*size};
      return {x,y};
    };
    const dotFor=(info,cue,unit=square)=>{
      const wanted=(cue.span?cue.span*unit/info.w:unit/DOTS*(cue.scale??1))*(TRIM[cue.id]??1);
      const dot=Math.max(1,Math.round(wanted));
      return cue.fit?Math.max(1,Math.min(dot,Math.floor(cue.fit*unit/info.w+.25))):dot;
    };

    const draw=(cue,info,frame,progress)=>{
      const image=sheet(info);
      if(!image.ready)return;
      const anchor=cue.anchor??anchorFor(info);
      if(cue.kind==='flight'||cue.kind==='beam'||cue.kind==='aim'){
        const from=spot(cue.from,cue.kind==='flight'?'body':anchor),to=spot(cue.at,cue.kind==='flight'?'body':anchor);
        const angle=Math.atan2(to.y-from.y,to.x-from.x),upend=Math.abs(angle)>Math.PI/2;
        if(cue.kind==='flight'){
          const cell={x:cue.from.x+(cue.at.x-cue.from.x)*progress,y:cue.from.y+(cue.at.y-cue.from.y)*progress};
          let at={x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress},size=dotFor(info,cue),near=1;
          if(projection.firstPerson){
            if(projection.depth(...cellCenter(map,cell))<NEAR)return;
            near=shrink(cell);
            size=Math.max(1,Math.round(size*EYES*near));
            // Placed where it is in the room, so it shrinks and travels together.
            at=spot(cell,'body');
          }
          const lift=cue.arc?Math.sin(Math.PI*progress)*square*near*cue.arc:0;
          if(seen(cell))drawFrame(context,info,image,frame,at.x,at.y-lift,size,{angle,upend});
          return;
        }
        if(!seen(cue.at)||!seen(cue.from))return;
        const dot=dotFor(info,cue,square*shrink(cue.at));
        const length=Math.hypot(to.x-from.x,to.y-from.y);
        const stretch=cue.kind==='beam'?Math.max(.3,length/Math.max(1,(info.w-info.px)*dot)):1;
        drawFrame(context,info,image,frame,from.x,from.y,dot,{angle,upend,stretch});
        return;
      }
      if(!seen(cue.at))return;
      const at=spot(cue.at,anchor,cue.actor),unit=square*shrink(cue.at);
      let flip=cue.flip;
      if(flip==null&&cue.face&&cue.from)flip=spot(cue.from,'body').x>at.x+1;
      drawFrame(context,info,image,frame,at.x+(cue.dx??0)*unit,at.y+(cue.dy??0)*unit,dotFor(info,cue,unit),{flip,alpha:cue.alpha});
    };

    for(const loop of loops.values()){
      const {cue,info,start}=loop;
      let elapsed=now-start;
      if(reducedMotion())elapsed=0;
      else if(cue.every)elapsed%=Math.max(cue.every,info.duration);
      const frame=frameAt(info,elapsed,cue.every?false:true);
      if(frame>=0)draw(cue,info,frame,0);
    }
    // Ten one-shots on screen at once: in a bigger pile-up the newest are the ones seen.
    for(const shot of [...shots].filter(shot=>now>=shot.start).slice(-MAX_SHOTS)){
      const {cue,info}=shot,elapsed=now-shot.start;
      if(shot.still){draw(cue,info,Math.min(info.frames-1,Math.floor((info.impact??info.duration*.4)/info.ms)),1);continue;}
      if(cue.kind==='flight'){
        draw(cue,info,frameAt(info,elapsed,true),Math.min(1,elapsed/shot.length));
        continue;
      }
      const frame=frameAt(info,elapsed,info.loop);
      if(frame>=0)draw(cue,info,frame,0);
    }
    if(shots.size||loops.size)request();
    else settle();
  }

  function request(){if(!frameRequest)frameRequest=requestAnimationFrame(paint);}
  function settle(){
    canvas?.remove();
    if(busy){busy=false;onSettled?.();}
  }

  /** Play a list of one-shots and flights; answers with how long until the blow lands. */
  function play(cues,{rate=1}={}){
    const now=performance.now(),still=reducedMotion();
    let count=0;
    for(const cue of cues){
      const info=effectInfo(cue.id);
      if(!info||cue.kind==='flight'&&still)continue;
      // Bound the work of a big fight: the oldest make way.
      if(shots.size>=MAX_SHOTS*4)shots.delete(shots.values().next().value);
      sheet(info);
      const length=still?420:cue.kind==='flight'?flightTime(squaresBetween(cue.from,cue.at))*rate:
        info.loop?(cue.hold??1100)*rate:info.duration;
      // Areas say how wide they are; everything else is kept to the size of whoever it happens to.
      const sized=cue.span||cue.fit?cue:{...cue,fit:FIT*({L:2,H:3,G:4}[cue.at.creatureSize]??1)};
      shots.add({cue:sized,info,start:now+(still?0:(cue.delay??0)*rate),length,still});
      count++;
    }
    if(count){busy=true;request();}
    return still?0:impactTime(cues)*rate;
  }

  /** The loops that should be running now; ones already running keep their place. */
  function setLoops(cues){
    const next=new Map(),now=performance.now();
    for(const cue of cues){
      if(next.size>=MAX_LOOPS)break;
      const info=effectInfo(cue.id);
      if(!info)continue;
      const key=cue.key??cue.id+':'+cue.at.x+':'+cue.at.y;
      sheet(info);
      next.set(key,{cue,info,start:loops.get(key)?.start??now-(cue.phase??0)});
    }
    loops=next;
    if(loops.size||shots.size)request();
  }

  return {
    play,setLoops,
    place(){if(shots.size||loops.size){cancelAnimationFrame(frameRequest);frameRequest=0;paint(performance.now());}},
    reset(){shots.clear();loops.clear();cancelAnimationFrame(frameRequest);frameRequest=0;busy=false;canvas?.remove();},
    get active(){return [...shots].some(shot=>!shot.info.loop);},
    get size(){return {shots:shots.size,loops:loops.size};},
  };
}

/** A one-off effect over part of the page, such as a card turning. No element means the middle of the window. */
export function burstOn(element,id,{scale=2,at=[.5,.5]}={}){
  const info=effectInfo(id);
  if(!info||element===undefined||element&&!element.isConnected||reducedMotion())return;
  const bounds=element?element.getBoundingClientRect():{left:0,top:0,width:innerWidth,height:innerHeight};
  if(!bounds.width)return;
  const canvas=document.createElement('canvas');
  canvas.className='pvfx-burst';canvas.setAttribute('aria-hidden','true');
  canvas.width=info.w*scale;canvas.height=info.h*scale;
  canvas.style.width=canvas.width+'px';canvas.style.height=canvas.height+'px';
  canvas.style.left=(bounds.left+bounds.width*at[0]-info.px*scale)+'px';
  canvas.style.top=(bounds.top+bounds.height*at[1]-info.py*scale)+'px';
  // Inside an open modal, or it would be drawn underneath it.
  (element?element.closest('dialog[open]')??document.body:document.querySelector('dialog[open]')??document.body).append(canvas);
  const context=canvas.getContext('2d'),image=sheet(info),start=performance.now();
  context.imageSmoothingEnabled=false;
  (function tick(now){
    const frame=frameAt(info,Math.max(0,now-start),false);
    if(frame<0||now-start>4000){canvas.remove();return;}
    context.clearRect(0,0,canvas.width,canvas.height);
    if(image.ready)drawFrame(context,info,image,frame,info.px*scale,info.py*scale,scale);
    requestAnimationFrame(tick);
  })(start);
}
