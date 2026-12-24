// The ring of emotes a player can put over their own character's head.
import {drawFrame,effectInfo,sheet} from './pvfx.mjs';
import {EMOTES} from './pvfx-map.mjs';

const RADIUS=92,HALF=118;

function icon(id){
  const info=effectInfo(id),canvas=document.createElement('canvas');
  canvas.setAttribute('aria-hidden','true');
  if(!info)return canvas;
  canvas.width=info.w;canvas.height=info.h;
  const image=sheet(info),frame=Math.min(info.frames-1,Math.floor(info.frames/2));
  const paint=()=>{
    const context=canvas.getContext('2d');
    context.imageSmoothingEnabled=false;
    drawFrame(context,info,image,frame,info.px,info.py,1);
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
      pick.append(icon(id));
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
