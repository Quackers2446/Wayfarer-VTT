// The ring of emotes a player can put over their own character's head.
import {drawFrame,effectInfo,sheet} from './pvfx.mjs';
import {EMOTES} from './pvfx-map.mjs';

const RADIUS=92,HALF=118;

// The art is small inside its frame and fades in and out, so find the frames that read and crop to them.
function readable(info,image){
  const canvas=document.createElement('canvas');
  canvas.width=info.w;canvas.height=info.h;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.imageSmoothingEnabled=false;
  const frames=[];
  for(let frame=0;frame<info.frames;frame++){
    context.clearRect(0,0,info.w,info.h);
    drawFrame(context,info,image,frame,info.px,info.py,1);
    const {data}=context.getImageData(0,0,info.w,info.h);
    const seen={frame,count:0,left:info.w,top:info.h,right:0,bottom:0};
    for(let at=3;at<data.length;at+=4){
      if(data[at]<=90)continue;
      const x=(at>>2)%info.w,y=(at>>2)/info.w|0;
      seen.count++;
      seen.left=Math.min(seen.left,x);seen.right=Math.max(seen.right,x+1);
      seen.top=Math.min(seen.top,y);seen.bottom=Math.max(seen.bottom,y+1);
    }
    frames.push(seen);
  }
  const best=frames.reduce((most,seen)=>seen.count>most.count?seen:most);
  return {best,lively:frames.filter(seen=>seen.count>=best.count*.5),source:canvas,context};
}

/** An emote's picture filling a square: its clearest frame, or a loop of the clear ones. */
export function emoteArt(id,{animate=false}={}){
  const canvas=document.createElement('canvas'),info=effectInfo(id);
  canvas.setAttribute('aria-hidden','true');
  canvas.width=canvas.height=64;
  if(!info)return canvas;
  const image=sheet(info);
  const paint=()=>{
    const {best,lively,source,context}=readable(info,image);
    if(!best.count)return;
    const still=!animate||matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shown=still?[best]:lively;
    const left=Math.min(...shown.map(seen=>seen.left)),top=Math.min(...shown.map(seen=>seen.top));
    const width=Math.max(...shown.map(seen=>seen.right))-left,height=Math.max(...shown.map(seen=>seen.bottom))-top;
    const scale=canvas.width/Math.max(width,height),out=canvas.getContext('2d');
    out.imageSmoothingEnabled=false;
    let step=0,attached=false;
    const draw=()=>{
      context.clearRect(0,0,info.w,info.h);
      drawFrame(context,info,image,shown[step++%shown.length].frame,info.px,info.py,1);
      out.clearRect(0,0,canvas.width,canvas.height);
      out.drawImage(source,left,top,width,height,(canvas.width-width*scale)/2,(canvas.height-height*scale)/2,width*scale,height*scale);
    };
    draw();
    if(shown.length<2)return;
    const timer=setInterval(()=>{
      if(canvas.isConnected)attached=true;
      else if(attached)return clearInterval(timer);
      draw();
    },120);
  };
  if(image.ready)paint();else image.addEventListener('load',paint,{once:true});
  return canvas;
}

export function emoteWheel({onPick}){
  let ring=null,opener=null,listeners=null;

  function close(){
    if(!ring)return;
    const hadFocus=ring.contains(document.activeElement);
    listeners.abort();ring.remove();ring=null;
    opener?.setAttribute('aria-expanded','false');
    if(hadFocus&&opener?.isConnected)opener.focus();
  }

  function open(button){
    close();
    opener=button;listeners=new AbortController();
    const {signal}=listeners;
    ring=document.createElement('div');
    ring.className='pvfx-wheel';ring.setAttribute('role','menu');ring.setAttribute('aria-label','Emotes');
    const name=document.createElement('span');name.className='pvfx-wheel-name';name.textContent='Emote';
    const show=label=>{name.textContent=label;};
    const picks=EMOTES.map(([emote,label,id],index)=>{
      const pick=document.createElement('button');
      pick.type='button';pick.setAttribute('role','menuitem');pick.setAttribute('aria-label',label);pick.title=label;
      const angle=index/EMOTES.length*Math.PI*2-Math.PI/2;
      pick.style.left=(HALF+Math.cos(angle)*RADIUS)+'px';
      pick.style.top=(HALF+Math.sin(angle)*RADIUS)+'px';
      pick.append(emoteArt(id));
      pick.addEventListener('click',()=>{close();onPick(emote);},{signal});
      pick.addEventListener('pointerenter',()=>show(label),{signal});
      pick.addEventListener('focus',()=>show(label),{signal});
      return pick;
    });
    ring.append(name,...picks);
    ring.addEventListener('keydown',event=>{
      const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.key];
      if(event.key==='Escape'||event.key==='Tab'){event.preventDefault();close();}
      else if(step){
        event.preventDefault();
        picks[(picks.indexOf(document.activeElement)+step+picks.length)%picks.length].focus();
      }
      // The ring takes its own keys, so the board's shortcuts do not fire underneath it.
      event.stopPropagation();
    },{signal});
    const outside=event=>{if(!ring.contains(event.target)&&!event.target.closest?.('[data-play="emote-toggle"]'))close();};
    document.addEventListener('pointerdown',outside,{signal,capture:true});
    addEventListener('resize',close,{signal});
    const bounds=button.getBoundingClientRect(),clamp=(value,most)=>Math.max(8,Math.min(value,most-HALF*2-8));
    ring.style.left=clamp(bounds.left+bounds.width/2-HALF,innerWidth)+'px';
    ring.style.top=clamp(bounds.top-HALF*2-6,innerHeight)+'px';
    (button.closest('dialog[open]')??document.body).append(ring);
    button.setAttribute('aria-expanded','true');
    picks[0].focus();
  }

  return {open,close,toggle(button){if(ring)close();else open(button);},get isOpen(){return Boolean(ring);}};
}
