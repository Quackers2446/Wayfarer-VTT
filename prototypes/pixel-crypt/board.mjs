// The game drawn as pixel art, seen from above and a little to the south. Same controls in,
// same pointer answers out as the other boards; nothing here decides anything.
import {ART,load,size,tile,frame,flame,fittings,spriteFor} from './art.mjs';
import {PLAN,COLS,ROWS,CELL,DOORS,at,isOpen,roomOf,roomCount} from '/prototypes/iso-crypt/plan.mjs';
import {createLabels} from '/prototypes/iso-crypt/labels.mjs';
import {hasExplored} from '/fog-memory.mjs';
import {tokenSize} from '/actor-space.mjs';
import {defeatedCreature} from '/grid-view.mjs';

const PAD=32,WIDE=COLS*ART+PAD*2,HIGH=ROWS*ART+PAD*2,VOID='#130f1a';

// ---------- furniture ----------
// Squares match the 3D crypt's, so both looks play the same.
const many=(kind,fill,cells)=>cells.map(([x,z])=>({kind,fill,x,z}));
const PROPS=[
  ...many('column','wall',[[7,6],[15,6],[7,11],[15,11]]),...many('brazier','wall',[[8,7],[8,10],[14,7],[14,10]]),
  ...many('sarcophagus','difficult',[[9,8],[11,8],[13,8]]),
  ...many('barrel','wall',[[5,16],[6,16],[23,9],[23,10],[23,11]]),...many('crate','wall',[[11,14],[19,12],[21,12]]),
  ...many('statue','wall',[[5,8]]),...many('bust','wall',[[9,5],[14,5]]),...many('bookshelf','wall',[[20,9],[21,9]]),
  ...many('table','difficult',[[21,11]]),...many('chest','wall',[[12,1]]),...many('torch',null,[[5,14],[11,16]]),
  ...many('candles',null,[[10,10],[12,10],[11,7]]),
];
export const solid=new Set(),rough=new Set();
for(const prop of PROPS){
  const set=prop.fill==='wall'?solid:prop.fill==='difficult'?rough:null;
  set?.add(prop.x+','+prop.z);
  if(prop.kind==='sarcophagus')set.add(prop.x+','+(prop.z+1));
}
const FLAT=[['bones',5,12],['bones',17,5],['bones',10,16],['bones',5,13],['bones',9,1],['rubble',9,16],['rubble',16,11],['rubble',12,12],['rubble',5,10]];
const COINS=[[10,2],[11,2],[13,2],[14,2],[12,2],[11,3],[13,3],[14,3],[10,3]];
// Where light comes from, in squares, and how far it reaches.
const LIGHTS=[[5.5,14.3,3.6],[11.5,16.3,3.6],[8.5,7.5,4],[8.5,10.5,4],[14.5,7.5,4],[14.5,10.5,4],[21.7,11.2,3.8],[12.5,2,3.4],[23.5,7.5,3]];
let statue=null;
export async function build(){
  await load();
  // A stone angel: the angel sprite drained of colour.
  statue=document.createElement('canvas');statue.width=statue.height=16;
  const c=statue.getContext('2d');tile(c,'angel_idle_anim_f0',0,0);
  const pixels=c.getImageData(0,0,16,16);
  for(let i=0;i<pixels.data.length;i+=4){const grey=pixels.data[i]*.3+pixels.data[i+1]*.5+pixels.data[i+2]*.2;pixels.data.set([grey*.72+18,grey*.7+14,grey*.75+22],i);}
  c.putImageData(pixels,0,0);
}

const layer=()=>{const canvas=document.createElement('canvas');canvas.width=WIDE;canvas.height=HIGH;const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;return {canvas,c};};
const chance=(x,z)=>{const n=Math.sin(x*127.1+z*311.7)*43758.5453;return n-Math.floor(n);};

export function createPixelCamera(frameElement,controls,map,saved,onView,onTap,onGestureEnd){
  const surface=frameElement.querySelector('#play-grid'),listeners=new AbortController(),{signal}=listeners;
  surface.firstElementChild.hidden=true;
  frameElement.classList.add('iso-board','pixel-board');
  const screen=document.createElement('canvas'),out=screen.getContext('2d');surface.append(screen);
  const hint=frameElement.parentElement?.querySelector('.map-hint');
  if(hint)hint.textContent='WASD or drag to pan · scroll to zoom · arrows move your character';
  const zoomLabel=controls?.querySelector('.map-zoom');

  const floor=layer(),sprites=layer(),dark=layer();
  const decal=document.createElement('canvas');decal.width=COLS*CELL;decal.height=ROWS*CELL;
  const density=Math.min(2,devicePixelRatio||1),home=Math.max(2,Math.round(56*density/ART));
  // `scale` is whole screen pixels per art pixel, so the art never smears.
  const view={scale:saved?.pixel?saved.scale:home,x:(saved?.pixel?saved.center.x:8.5/COLS)*COLS*ART,y:(saved?.pixel?saved.center.y:13.5/ROWS)*ROWS*ART,width:1,height:1};
  const clampScale=scale=>Math.max(1,Math.min(home*3,Math.round(scale)));
  const clamp=()=>{view.x=Math.max(0,Math.min(COLS*ART,view.x));view.y=Math.max(0,Math.min(ROWS*ART,view.y));};

  // Art pixels ↔ CSS pixels on the board.
  const css=()=>view.scale/density;
  const origin=()=>({x:Math.round(view.width*density/2-view.x*view.scale)/density,y:Math.round(view.height*density/2-view.y*view.scale)/density});
  const toBoard=(x,y)=>{const o=origin();return {x:o.x+x*css(),y:o.y+y*css()};};
  const toArt=(clientX,clientY)=>{const bounds=surface.getBoundingClientRect(),o=origin();return {x:(clientX-bounds.left-o.x)/css(),y:(clientY-bounds.top-o.y)/css()};};

  // ---------- what the party knows ----------
  let rooms=Array(roomCount).fill(false),seenStamp='',doorState={},creatures=[],battle=null,options={},painter=null;
  const roomShown=(x,z)=>at(x,z)==='.'&&rooms[roomOf.get(x+','+z)];
  const shown=(x,z)=>at(x,z)==='D'?[[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dz])=>roomShown(x+dx,z+dz)):roomShown(x,z);

  function paintFloor(){
    const {c}=floor;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,WIDE,HIGH);c.translate(PAD,PAD);
    for(let z=0;z<ROWS;z++)for(let x=0;x<COLS;x++)if(shown(x,z)){
      const odd=chance(x,z);tile(c,'floor_'+(odd>.78?2+Math.floor((odd-.78)*31):1),x*ART,z*ART);
    }
    if(shown(8,11))fittings.rug(c,8*ART+1,10*ART+4,14,42);
    for(const [kind,x,z] of FLAT)if(shown(x,z))fittings[kind](c,x*ART,z*ART);
    for(const [x,z] of [[10,16],[17,5],[9,1]])if(shown(x,z))tile(c,'skull',x*ART,z*ART-2);
    for(const [x,z] of COINS)if(shown(x,z))for(let i=0;i<5;i++)tile(c,'coin_anim_f'+(i%4),x*ART+chance(x+i,z)*10,z*ART+chance(x,z+i)*9);
    // Walls, front to back: the south-facing stone, then its pale cap one square up.
    for(let z=-1;z<=ROWS;z++)for(let x=-1;x<=COLS;x++){
      if(isOpen(x,z))continue;
      const down=shown(x,z+1),up=shown(x,z-1),left=shown(x-1,z),right=shown(x+1,z),px=x*ART,py=z*ART;
      if(down||up){tile(c,'wall_mid',px,py);tile(c,'wall_top_mid',px,py-ART);}
      if(right)tile(c,'wall_outer_mid_left',px,py);
      if(left)tile(c,'wall_outer_mid_right',px,py);
      if(!down&&!up&&!left&&!right){
        if(shown(x+1,z+1)){tile(c,'wall_outer_mid_left',px,py);tile(c,'wall_outer_top_left',px,py-ART);}
        if(shown(x-1,z+1)){tile(c,'wall_outer_mid_right',px,py);tile(c,'wall_outer_top_right',px,py-ART);}
        if(shown(x+1,z-1))tile(c,'wall_outer_front_left',px,py);
        if(shown(x-1,z-1))tile(c,'wall_outer_front_right',px,py);
      }
    }
    for(const x of [7,10,13,16])if(shown(x,5))tile(c,'wall_banner_red',x*ART,4*ART);
    for(const x of [6,10])if(shown(x,14))tile(c,'wall_banner_blue',x*ART,13*ART);
    for(const [x,z,side] of [[5,5,1],[17,5,-1],[9,1,1],[15,1,-1],[5,14,1],[23,7,-1]])if(shown(x,z))fittings.cobweb(c,x*ART,z*ART,side);
  }

  // ---------- creatures ----------
  const memory=new Map();
  function creature(actor,time,dt){
    const moving=options.tokenPositions?.get(actor.id)??actor;
    const place=options.boardEffects?.position(actor.id,moving)??moving,nudge=options.boardEffects?.offset(actor.id),span=tokenSize(actor);
    const x=place.x+(nudge?.x??0)+span/2,z=place.y+(nudge?.y??0)+span/2;
    let past=memory.get(actor.id);
    if(!past){past={x,z,flip:actor.side!=='party',hp:actor.hp,hurt:0,walk:0};memory.set(actor.id,past);}
    if(Math.abs(x-past.x)>.01)past.flip=x<past.x;
    past.walk=Math.abs(x-past.x)+Math.abs(z-past.z)>.001?.15:Math.max(0,past.walk-dt);
    if(actor.hp<past.hp)past.hurt=.5;
    past.hurt=Math.max(0,past.hurt-dt);past.x=x;past.z=z;past.hp=actor.hp;
    const down=actor.hp<=0||actor.dead,sprite=spriteFor(actor);
    const name=frame(sprite,past.walk>0,down?0:time+chance(actor.id.length,x|0)),{w,h}=size(name);
    const footX=x*ART,footY=(z+span/2)*ART-2;
    return {id:actor.id,actor,x,z,span,down,defeated:defeatedCreature(actor),name,w,h,footX,footY,flip:past.flip,hurt:past.hurt};
  }
  function ring(c,x,y,rx,color){
    c.fillStyle=color;
    for(let i=0;i<48;i++){const a=i/48*Math.PI*2;c.fillRect(Math.round(x+Math.cos(a)*rx),Math.round(y+Math.sin(a)*rx*.45),1,1);}
  }
  function drawCreature(c,it,time){
    const mark=options.selected===it.id?'#ffe27a':options.target===it.id?'#ff6b52':options.hovered===it.id?'#ffffff':'';
    if(!it.down){c.fillStyle='#0006';c.fillRect(it.footX-5,it.footY-2,10,3);c.fillRect(it.footX-3,it.footY-3,6,5);}
    ring(c,it.footX,it.footY-1,8*it.span,mark||(it.actor.side==='party'?'#8fc9ff80':'#e0605080'));
    if(mark)ring(c,it.footX,it.footY-1,8*it.span+1,mark);
    if(it.defeated&&String(it.actor.creatureType).includes('undead')){fittings.bones(c,it.footX-8,it.footY-14);tile(c,'skull',it.footX-8,it.footY-14);return;}
    if(it.down){
      c.save();c.translate(it.footX,it.footY-5);c.rotate(Math.PI/2);tile(c,it.name,-it.w/2,-it.h/2);c.restore();return;
    }
    // A hurt creature blinks.
    if(it.hurt&&Math.floor(time*14)%2)return;
    tile(c,it.name,it.footX-it.w/2,it.footY-it.h,{flip:it.flip});
  }

  // ---------- each frame ----------
  function drawProp(c,prop,time){
    const x=prop.x*ART,y=prop.z*ART;
    if(prop.kind==='column')tile(c,'column',x,y+ART-48);
    else if(prop.kind==='crate')tile(c,'crate',x,y-8);
    else if(prop.kind==='chest')tile(c,'chest_full_open_anim_f0',x,y-2);
    else if(prop.kind==='statue'){fittings.plinth(c,x,y);c.drawImage(statue,x,y-7);}
    else if(prop.kind==='bust'){fittings.plinth(c,x,y);tile(c,'skull',x,y-7);}
    else fittings[prop.kind](c,x,y,time);
  }
  const doorRect=door=>({x:door.x*ART,y:door.z*ART-8,w:ART,h:ART+8});
  // A door fills the wall's face, with the same pale cap over it.
  function drawDoor(c,door){
    const x=door.x*ART,y=door.z*ART-4;
    if(doorState[door.id]!=='open'){tile(c,'doors_leaf_closed',x,y,{crop:[9,12,16,20]});tile(c,'wall_top_mid',x,y+4-ART);return;}
    tile(c,'doors_leaf_open',x-1,y,{crop:[0,12,4,20]});tile(c,'doors_leaf_open',x+13,y,{crop:[28,12,4,20]});
  }
  let list=[],last=0,running=0;
  function render(now){
    const time=now/1000,dt=Math.min(.05,time-last);last=time;
    let right=0,up=0;
    for(const code of held){right+=panKeys[code][0];up+=panKeys[code][1];}
    if(right||up){const step=view.height/css()*.8*dt/Math.hypot(right,up);view.x+=right*step;view.y-=up*step;clamp();settle();}

    list=creatures.map(actor=>creature(actor,time,dt));
    const {c}=sprites;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,WIDE,HIGH);c.translate(PAD,PAD);
    const items=[
      ...PROPS.filter(prop=>shown(prop.x,prop.z)).map(prop=>({order:(prop.z+(prop.kind==='sarcophagus'?2:1))*ART-1,draw:()=>drawProp(c,prop,time)})),
      ...DOORS.filter(door=>shown(door.x,door.z)).map(door=>({order:door.edge*ART,draw:()=>drawDoor(c,door)})),
      ...list.map(it=>({order:it.footY,draw:()=>drawCreature(c,it,time)})),
    ].sort((a,b)=>a.order-b.order);
    for(const item of items)item.draw();
    if(shown(23,7)){fittings.torch(c,23*ART,7*ART,time);}

    const shade=dark.c;shade.setTransform(1,0,0,1,0,0);shade.globalCompositeOperation='source-over';
    shade.clearRect(0,0,WIDE,HIGH);shade.fillStyle='#0c0818a8';shade.fillRect(0,0,WIDE,HIGH);shade.translate(PAD,PAD);shade.globalCompositeOperation='destination-out';
    const lit=[...LIGHTS.filter(([x,z])=>shown(Math.floor(x),Math.floor(z))),...list.filter(it=>it.actor.side==='party').map(it=>[it.x,it.z,2.4])];
    for(const [x,z,reach] of lit){
      const flicker=Math.floor(time*7+x*5)%3;
      for(const [share,strength] of [[1,.34],[.7,.34],[.42,.45]]){
        shade.fillStyle='rgba(0,0,0,'+strength+')';shade.beginPath();shade.arc(Math.round(x*ART),Math.round(z*ART),reach*ART*share+flicker,0,Math.PI*2);shade.fill();
      }
    }

    // Only stone gets darker; the empty black around it stays even.
    shade.setTransform(1,0,0,1,0,0);shade.globalCompositeOperation='destination-in';shade.drawImage(floor.canvas,0,0);

    const o=origin(),s=view.scale;
    out.setTransform(1,0,0,1,0,0);out.imageSmoothingEnabled=false;out.fillStyle=VOID;out.fillRect(0,0,screen.width,screen.height);
    const left=Math.round((o.x*density)-PAD*s),top=Math.round((o.y*density)-PAD*s);
    const stamp=canvas=>out.drawImage(canvas,left,top,WIDE*s,HIGH*s);
    stamp(floor.canvas);stamp(dark.canvas);
    // The game's own path, area and cursor marks, lying on the floor under everyone's feet.
    out.imageSmoothingEnabled=true;out.drawImage(decal,o.x*density,o.y*density,COLS*ART*s,ROWS*ART*s);out.imageSmoothingEnabled=false;
    stamp(sprites.canvas);
    // Once more, faintly, so a marked square behind furniture is still found.
    out.globalAlpha=.3;out.drawImage(decal,o.x*density,o.y*density,COLS*ART*s,ROWS*ART*s);out.globalAlpha=1;
    out.globalCompositeOperation='lighter';
    for(const [x,z] of LIGHTS.filter(([x,z])=>shown(Math.floor(x),Math.floor(z)))){
      const p=toBoard(x*ART,z*ART-4),r=ART*1.3*s;
      const glow=out.createRadialGradient(p.x*density,p.y*density,0,p.x*density,p.y*density,r);
      glow.addColorStop(0,'#ff8a2a40');glow.addColorStop(1,'#ff8a2a00');out.fillStyle=glow;out.fillRect(p.x*density-r,p.y*density-r,r*2,r*2);
    }
    out.globalCompositeOperation='source-over';
    labels.place();
    running=requestAnimationFrame(render);
  }

  // ---------- pointer and keys ----------
  /** The map pixel a screen point means: a creature or a shut door if it is on one, else the floor. */
  function unproject(clientX,clientY){
    const p=toArt(clientX,clientY);
    const hit=[...list].sort((a,b)=>b.footY-a.footY).find(it=>Math.abs(p.x-it.footX)<=it.w/2-1&&p.y<=it.footY&&p.y>=it.footY-it.h+6);
    if(hit)return {x:(hit.actor.x+hit.span/2)*CELL,y:(hit.actor.y+hit.span/2)*CELL};
    const door=DOORS.find(door=>{const r=doorRect(door);return doorState[door.id]!=='open'&&shown(door.x,door.z)&&p.x>=r.x&&p.x<r.x+r.w&&p.y>=r.y&&p.y<r.y+r.h;});
    if(door)return {x:(door.x+.5)*CELL,y:door.edge*CELL};
    return {x:p.x/ART*CELL,y:p.y/ART*CELL};
  }
  // Labels hang from the middle of a standing figure, not from its feet.
  const point=(x,y)=>{const bounds=surface.getBoundingClientRect(),p=toBoard(x/CELL*ART,(y/CELL-.4)*ART);return {x:bounds.left+p.x,y:bounds.top+p.y};};
  surface.boardProjection=()=>{const scale=css()*ART/CELL;return {scaleX:scale,scaleY:scale,point,unproject};};
  const labels=createLabels(surface,{
    width:()=>view.width,cell:()=>ART*css(),
    screen:(x,up,z)=>toBoard(x*ART,(z-up)*ART),
    creatures:()=>list.map(it=>({id:it.id,actor:it.actor,defeated:it.defeated,shown:true,x:it.x,z:it.z,top:it.h/ART-it.span/2,drop:it.span*.42})),
  });

  let told='';
  function settle(){
    if(zoomLabel)zoomLabel.textContent=Math.round(view.scale/home*100)+'%';
    const next=[view.scale,view.x.toFixed(1),view.y.toFixed(1),view.width,view.height].join();
    if(next===told)return;
    told=next;onView?.();
  }
  function zoomAt(scale,clientX,clientY){
    const before=toArt(clientX,clientY);view.scale=clampScale(scale);
    const after=toArt(clientX,clientY);view.x+=before.x-after.x;view.y+=before.y-after.y;clamp();settle();
  }

  const panKeys={KeyW:[0,1],KeyS:[0,-1],KeyA:[-1,0],KeyD:[1,0]},held=new Set();
  // By where the key sits, or by its letter: the game walks on the letter, so both must be caught.
  const panCode=event=>panKeys[event.code]?event.code:/^[wasd]$/i.test(event.key)?'Key'+event.key.toUpperCase():null;
  const busy=target=>target.closest?.('input,select,textarea,[contenteditable="true"],[role="menu"],[role="listbox"]')||document.querySelector('dialog[open]');
  addEventListener('keydown',event=>{
    if(event.metaKey||event.ctrlKey||event.altKey){held.clear();return;}
    if(!frameElement.isConnected||busy(event.target))return;
    const pan=panCode(event);if(!pan)return;
    event.preventDefault();event.stopImmediatePropagation();held.add(pan);
  },{capture:true,signal});
  addEventListener('keyup',event=>held.delete(panCode(event)),{signal});
  addEventListener('blur',()=>held.clear(),{signal});

  let drag=null,dragged=false,wheel=0;
  frameElement.addEventListener('pointerdown',event=>{
    if(event.target.closest?.('.map-controls'))return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};dragged=false;
  },{signal});
  addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!dragged&&Math.hypot(dx,dy)<8)return;
    dragged=true;drag.x=event.clientX;drag.y=event.clientY;
    event.stopPropagation();view.x-=dx/css();view.y-=dy/css();clamp();settle();
  },{capture:true,signal});
  const release=event=>{if(drag?.id!==event.pointerId)return;drag=null;if(dragged)onGestureEnd?.();};
  addEventListener('pointerup',release,{capture:true,signal});
  addEventListener('pointercancel',release,{capture:true,signal});
  frameElement.addEventListener('click',event=>{
    if(dragged){event.preventDefault();event.stopPropagation();dragged=false;}
    else if(!event.target.closest?.('.map-controls'))onTap?.(event);
  },{capture:true,signal});
  frameElement.addEventListener('contextmenu',event=>{if(dragged)event.preventDefault();},{signal});
  frameElement.addEventListener('wheel',event=>{
    event.preventDefault();wheel+=event.deltaY;
    if(Math.abs(wheel)<40)return;
    zoomAt(view.scale-Math.sign(wheel),event.clientX,event.clientY);wheel=0;
  },{passive:false,signal});

  const fit=()=>{
    if(!frameElement.clientWidth||!frameElement.clientHeight)return;
    view.width=frameElement.clientWidth;view.height=frameElement.clientHeight;
    screen.width=Math.round(view.width*density);screen.height=Math.round(view.height*density);settle();
  };
  const observer=new ResizeObserver(fit);observer.observe(frameElement);fit();

  function draw(){
    if(!painter||!frameElement.isConnected)return;
    const words=[];
    painter(decal,{x:0,y:0,width:map.width,height:map.height,mapWidth:map.width,mapHeight:map.height,ratio:1,backgroundColor:'#000',decal:true,liftLabel:word=>words.push(word)});
    const marks=decal.getContext('2d');marks.save();marks.setTransform(1,0,0,1,0,0);
    for(let z=0;z<ROWS;z++)for(let x=0;x<COLS;x++)if(!shown(x,z))marks.clearRect(x*CELL,z*CELL,CELL,CELL);
    marks.restore();
    labels.show(words,battle);
  }
  running=requestAnimationFrame(render);
  return {
    state:()=>({pixel:true,scale:view.scale,center:{x:view.x/(COLS*ART),y:view.y/(ROWS*ART)}}),
    gesturing:()=>Boolean(drag&&dragged),
    scene(drawingMap,nextBattle,nextOptions){
      battle=nextBattle;options=nextOptions;
      doorState=Object.fromEntries((battle.wallData?.doors??[]).map(door=>[door.id,door.state]));
      const fog=options.fog,next=Array(roomCount).fill(false);
      for(const [cell,room] of roomOf)if(!next[room]){const [x,z]=cell.split(',').map(Number);next[room]=!fog||fog.visible.has(x+':'+z)||hasExplored(fog.memory,x,z);}
      rooms=next;
      const stamp=next.join();
      if(stamp!==seenStamp){seenStamp=stamp;paintFloor();}
      creatures=battle.actors.filter(actor=>!actor.carriedBy&&Number.isFinite(actor.x)&&(!options.visible||options.visible.has(actor.id)));
    },
    paint(next){painter=next;draw();},
    repaint:draw,
    control(action,token){
      if(action==='in')view.scale=clampScale(view.scale+1);
      if(action==='out')view.scale=clampScale(view.scale-1);
      if(action==='fit'){view.scale=clampScale(Math.floor(Math.min(view.width/(COLS*ART),view.height/(ROWS*ART))*density));view.x=COLS*ART/2;view.y=ROWS*ART/2;}
      if(action==='token'&&token){view.x=token.x*COLS*ART;view.y=token.y*ROWS*ART;}
      clamp();settle();
    },
    pan(dx,dy){view.x+=dx*view.width/css()/5;view.y+=dy*view.height/css()/5;clamp();settle();},
    reveal({x,y}){
      const p=toBoard(x*COLS*ART,y*ROWS*ART),edge=60;
      view.x-=(Math.max(edge,Math.min(view.width-edge,p.x))-p.x)/css();view.y-=(Math.max(edge,Math.min(view.height-edge,p.y))-p.y)/css();clamp();settle();
    },
    destroy(){
      listeners.abort();observer.disconnect();cancelAnimationFrame(running);labels.destroy();screen.remove();
      delete surface.boardProjection;frameElement.classList.remove('iso-board','pixel-board');
    },
  };
}
