// The rod as the angler sees it: drawn over the view in the same chunky dots as the world, held low on the
// right, bending toward the float, with the line running out to it. A catch is held up to be looked at.
import {FISH} from '../wilds-fishing.mjs';
import {ART_H,ART_W,drawCatch} from '../wilds-fish-art.mjs';

/** How many screen pixels one drawn dot covers. */
const SCALE=3;
const INK='#14100c',WOOD='#9a6236',SHINE='#c98f55',CORK='#c7a06a',CORK_DARK='#8f6c42',SKIN='#d9a074',SKIN_DARK='#a86f4c',STEEL='#aeb8c4';

/** A right hand closed on the grip: thumb up the rod, four fingers round it. o line, h lit, s skin, d shade. */
const HAND=[
  '.......ooo..............',
  '......ohhso.............',
  '......ohsso.............',
  '.....ohsssoo............',
  '...oooosssso............',
  '..ohhhsosssso...........',
  '.ohsssssosssso..........',
  '.odsssdddosssso.........',
  '..oooooooohsssso........',
  '.ohhhhssssosssso........',
  '.osssssssssosssso.......',
  '.oddddddddossssso.......',
  '..oooooooooossssso......',
  '.ohhhssssssosssssdo.....',
  '.odssssssssosssssddo....',
  '..oddddddddosssssddo....',
  '...ooooooooosssssdddo...',
  '....ohhssssossssssddo...',
  '....oddddddosssssssddo..',
  '.....oooooooossssssdddo.',
  '............osssssssddo.',
  '.............ossssssdddo',
  '..............ooooooooo.',
];
const TONES={o:INK,h:'#f0c196',s:SKIN,d:SKIN_DARK};

export function createRodHand(frame){
  const canvas=document.createElement('canvas');canvas.className='eyes-rod';canvas.setAttribute('aria-hidden','true');canvas.hidden=true;
  frame.append(canvas);
  const fish=document.createElement('canvas');fish.width=ART_W;fish.height=ART_H;
  let fishId='',spin=0,last=0;

  /** `float` is where it shows on screen, in board pixels; `rod` is what the line is doing. */
  function draw(rod,float,now=performance.now()){
    const width=Math.max(1,Math.ceil(frame.clientWidth/SCALE)),height=Math.max(1,Math.ceil(frame.clientHeight/SCALE));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    canvas.hidden=false;
    const ink=canvas.getContext('2d'),dt=Math.min(.05,(now-last)/1000||0),t=now/1000;last=now;
    ink.clearRect(0,0,width,height);
    const block=(x,y,fill,w=1,h=w)=>{ink.fillStyle=fill;ink.fillRect(Math.round(x-w/2),Math.round(y-h/2),Math.round(w),Math.round(h));};
    // Everything about the rod is sized by the height of the view, so it sits the same on any screen.
    const unit=Math.min(height,width*.9)/100;
    const {state,strain=0,run,side=1,held}=rod,fight=state==='fight';
    if(held&&fight)spin+=dt*14;
    // On a tall screen the board's buttons run along the foot: hold the rod above them.
    const lift=height>width?30*unit:0;
    const butt={x:width*.5+(lift?44:52)*unit,y:height+10*unit},grip={x:width*.5+(lift?24:38)*unit,y:height-14*unit-lift};
    const aim=float?{x:float.x/SCALE,y:float.y/SCALE}:{x:width*.5,y:height*.5};
    const rest={x:width*.5+13*unit,y:height-60*unit};
    let tip={...rest};
    if(state==='flying'){
      // Drawn back over the shoulder, then whipped forward.
      const u=Math.min(1,(rod.t??0)*2.2),ease=1-(1-u)*(1-u);
      tip={x:rest.x+(1-ease)*34*unit,y:rest.y-(1-ease)*22*unit+Math.sin(ease*Math.PI)*8*unit};
    }else if(fight){
      const bend=.18+strain*.34;
      tip={x:rest.x+(aim.x-rest.x)*bend+(run?side*7*unit+Math.sin(t*31)*strain*2*unit:Math.sin(t*9)*unit*.6),y:rest.y+(aim.y-rest.y)*bend+strain*9*unit};
    }else if(state==='bite'){
      tip={x:rest.x+(aim.x-rest.x)*.14+Math.sin(t*38)*unit*.8,y:rest.y+(aim.y-rest.y)*.22};
    }else tip={x:rest.x+Math.sin(t*1.3)*unit*.7,y:rest.y+Math.sin(t*2.1)*unit*.8};
    // The blank carries straight on from the hand before it gives to the pull.
    const bow={x:grip.x+(rest.x-grip.x)*.62,y:grip.y+(rest.y-grip.y)*.62};
    const along=u=>({x:(1-u)*(1-u)*grip.x+2*(1-u)*u*bow.x+u*u*tip.x,y:(1-u)*(1-u)*grip.y+2*(1-u)*u*bow.y+u*u*tip.y});
    const steps=Math.ceil(120*unit)+40;
    for(const [grow,fill] of [[2,INK],[0,WOOD]])for(let i=0;i<=steps;i++){
      const u=i/steps,p=along(u);
      block(p.x,p.y,fill,Math.max(1,(1-u)*3.4*unit+1)+grow);
    }
    for(let i=0;i<=steps;i++){const u=i/steps,p=along(u);if(u<.8)block(p.x-(1-u)*unit,p.y,SHINE,1);}
    for(const u of [.3,.55,.78,.98]){const p=along(u);block(p.x-2*unit,p.y,INK,Math.max(3,2.4*unit*(1.2-u))+1);block(p.x-2*unit,p.y,STEEL,Math.max(1,2.4*unit*(1.2-u))-1);}
    // The line: taut when something is on it, hanging slack otherwise.
    if(float&&state!=='idle'&&state!=='landed'){
      const sag=fight||state==='bite'?0:state==='flying'?-6*unit:9*unit,long=Math.hypot(aim.x-tip.x,aim.y-tip.y),count=Math.ceil(long)+1;
      for(let i=0;i<=count;i++){
        const u=i/count;
        block(tip.x+(aim.x-tip.x)*u,tip.y+(aim.y-tip.y)*u+Math.sin(u*Math.PI)*sag,fight&&strain>.7?'#ff6a5a':'#f4f1ea',1);
      }
    }
    // Cork grip from the butt to the hand.
    for(const [grow,fill] of [[2,INK],[0,CORK]])for(let i=0;i<=40;i++){
      const u=i/40;block(butt.x+(grip.x-butt.x)*u,butt.y+(grip.y-butt.y)*u,fill,6.5*unit+grow);
    }
    for(let i=1;i<7;i++){const u=i/7;block(butt.x+(grip.x-butt.x)*u,butt.y+(grip.y-butt.y)*u,CORK_DARK,4*unit,1);}
    // The reel hangs under the grip, and its handle goes round while you wind.
    const reel={x:grip.x-8*unit,y:grip.y+4*unit},disc=(x,y,r,fill)=>{ink.fillStyle=fill;for(let dy=-r;dy<=r;dy++){const w=Math.sqrt(r*r-dy*dy);ink.fillRect(Math.round(x-w),Math.round(y+dy),Math.round(w*2),1);}};
    disc(reel.x,reel.y,Math.round(6.5*unit)+1,INK);disc(reel.x,reel.y,Math.round(6.5*unit),STEEL);disc(reel.x,reel.y,Math.round(3*unit),'#5c6672');
    const knob={x:reel.x+Math.cos(spin)*5*unit,y:reel.y+Math.sin(spin)*5*unit};
    for(let i=0;i<=8;i++)block(reel.x+(knob.x-reel.x)*i/8,reel.y+(knob.y-reel.y)*i/8,INK,2);
    block(knob.x,knob.y,INK,4*unit+2);block(knob.x,knob.y,'#d6323c',4*unit);
    // The hand round the grip, and a sleeve running off the bottom of the view.
    const dot=Math.max(1,Math.round(unit*1.15)),left=Math.round(grip.x-9*dot),top=Math.round(grip.y-3*dot);
    for(let i=0;i<=10;i++)block(left+(20+i*1.9)*dot,top+(22+i*2.2)*dot,i?'#3f5a3a':'#2c402a',(9+i*.8)*dot);
    HAND.forEach((row,y)=>{for(let x=0;x<row.length;x++){const fill=TONES[row[x]];if(fill){ink.fillStyle=fill;ink.fillRect(left+x*dot,top+y*dot,dot,dot);}}});
    if(state==='bite'&&float){
      const x=aim.x,y=aim.y-12*unit-Math.abs(Math.sin(t*9))*3*unit;
      block(x,y,INK,5*unit,9*unit);block(x,y,'#ffd75e',3*unit,7*unit);
      block(x,y+7*unit,INK,5*unit,4.4*unit);block(x,y+7*unit,'#ffd75e',3*unit,2.6*unit);
    }
    // The catch, lifted out of the water and held up.
    if(rod.caught){
      const {id,age=0}=rod.caught;
      if(fishId!==id){fishId=id;drawCatch(fish.getContext('2d'),id,FISH[id]?.colour);}
      const u=Math.min(1,age/.6),ease=1-(1-u)**3,wide=Math.min(width*.62,62*unit),tall=wide*ART_H/ART_W;
      const x=width*.5,y=height+(height*.5-height)*ease+(age<2?Math.sin(age*11)*(2-age)*unit*2:0);
      for(let i=0;i<=20;i++)block(x+wide*.38+(tip.x-x-wide*.38)*i/20,y+(tip.y-y)*i/20,'#f4f1ea',1);
      ink.imageSmoothingEnabled=false;ink.drawImage(fish,Math.round(x-wide/2),Math.round(y-tall/2),Math.round(wide),Math.round(tall));
    }
  }
  return {
    draw,
    hide(){if(!canvas.hidden)canvas.hidden=true;},
    destroy(){canvas.remove();},
  };
}
