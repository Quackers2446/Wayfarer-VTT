// Stands in for the game's flat board: same controls in, same pointer answers out, drawn in 3D.
import {THREE,PIXEL,DOTS,renderer,camera,view,resize,placeCamera,pixelsPerUnit,panBy,turn,start,stop,setDoors,setSeen,decal,clipDecal,decalChanged,doors} from './scene.mjs';
import {createLabels} from './labels.mjs';
import {syncMinis,moveMinis,miniUnder,clearMinis,minis} from './minis.mjs';
import {CELL,COLS,ROWS} from './plan.mjs';
import {hasExplored} from '/fog-memory.mjs';

const MIN_ZOOM=.55,MAX_ZOOM=3;
const raycaster=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
const clampZoom=zoom=>THREE.MathUtils.clamp(zoom,MIN_ZOOM,MAX_ZOOM);
let battleShown=null;

export function createCryptCamera(frame,controls,map,saved,onView,onTap,onGestureEnd){
  const surface=frame.querySelector('#play-grid'),listeners=new AbortController(),{signal}=listeners;
  surface.firstElementChild.hidden=true;
  frame.classList.add('iso-board');
  frame.classList.toggle('iso-pixel',PIXEL);
  surface.append(renderer.domElement);
  const hint=frame.parentElement?.querySelector('.map-hint');
  if(hint)hint.textContent='WASD or drag to pan · Q/E to turn · scroll to zoom · arrows move your character';
  const zoomLabel=controls?.querySelector('.map-zoom');
  if(saved?.iso){view.zoom=saved.zoom;view.target.set(...saved.target);view.azimuth=view.goal=saved.azimuth;}
  else{if(saved?.center)view.target.set(saved.center.x*COLS,0,saved.center.y*ROWS);view.zoom=1.35;}

  const local=(x,y)=>{const bounds=surface.getBoundingClientRect();return new THREE.Vector2((x-bounds.left)/bounds.width*2-1,-((y-bounds.top)/bounds.height)*2+1);};
  /** The map pixel a screen point means: a miniature or a closed door if it is on one, else the floor. */
  function unproject(x,y){
    raycaster.setFromCamera(local(x,y),camera);
    const mini=miniUnder(raycaster);
    if(mini)return mini;
    const door=doors.find(door=>door.group.visible&&!door.open&&raycaster.intersectObject(door.group,true).length);
    if(door)return {x:(door.x+.5)*CELL,y:door.edge*CELL};
    const point=raycaster.ray.intersectPlane(ground,new THREE.Vector3())??new THREE.Vector3();
    return {x:point.x*CELL,y:point.z*CELL};
  }
  // Labels hang from the middle of a standing miniature, not from its feet.
  function point(x,y){
    const bounds=surface.getBoundingClientRect(),at=new THREE.Vector3(x/CELL,.5,y/CELL).project(camera);
    return {x:bounds.left+(at.x+1)/2*bounds.width,y:bounds.top+(1-at.y)/2*bounds.height};
  }
  surface.boardProjection=()=>{const scale=pixelsPerUnit()/CELL;return {scaleX:scale,scaleY:scale,point,unproject};};

  const at3=new THREE.Vector3();
  const labels=createLabels(surface,{
    width:()=>view.width,cell:pixelsPerUnit,
    screen(x,up,z){at3.set(x,up,z).project(camera);return {x:(at3.x+1)/2*view.width,y:(1-at3.y)/2*view.height};},
    creatures:()=>[...minis.values()].map(({id,actor,body,defeated,group})=>
      ({id,actor,defeated,shown:body.visible,x:group.position.x,z:group.position.z,top:group.position.y+(PIXEL?1.6:1.08)*group.scale.y,drop:.17*group.scale.x})),
  });
  let seen='';
  function settle(){
    placeCamera();
    const next=[view.azimuth.toFixed(3),view.zoom.toFixed(3),view.target.x.toFixed(2),view.target.z.toFixed(2),view.width,view.height].join();
    if(next===seen)return;
    seen=next;
    if(zoomLabel)zoomLabel.textContent=Math.round(view.zoom*100)+'%';
    onView?.();
  }

  // Held keys glide the camera; by physical key, so it works on any keyboard layout.
  const panKeys={KeyW:[0,1],KeyS:[0,-1],KeyA:[1,0],KeyD:[-1,0]},held=new Set();
  // By where the key sits, or by its letter: the game walks on the letter, so both must be caught.
  const panCode=event=>panKeys[event.code]?event.code:/^[wasd]$/i.test(event.key)?'Key'+event.key.toUpperCase():null;
  const busy=target=>target.closest?.('input,select,textarea,[contenteditable="true"],[role="menu"],[role="listbox"]')||document.querySelector('dialog[open]');
  addEventListener('keydown',event=>{
    if(event.metaKey||event.ctrlKey||event.altKey){held.clear();return;}
    if(!frame.isConnected||busy(event.target))return;
    const pan=panCode(event),swing={KeyQ:-1,KeyE:1}[event.code]??{q:-1,e:1}[event.key.toLowerCase()];
    if(!pan&&!swing)return;
    // The game would walk the chosen character with these; here the arrows still do that.
    event.preventDefault();event.stopImmediatePropagation();
    if(pan)held.add(pan);else if(!event.repeat)turn(swing);
  },{capture:true,signal});
  addEventListener('keyup',event=>held.delete(panCode(event)),{signal});
  addEventListener('blur',()=>held.clear(),{signal});

  let drag=null,dragged=false;
  frame.addEventListener('pointerdown',event=>{
    if(event.target.closest?.('.map-controls'))return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};dragged=false;
  },{signal});
  addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!dragged&&Math.hypot(dx,dy)<8)return;
    dragged=true;drag.x=event.clientX;drag.y=event.clientY;
    event.stopPropagation();panBy(dx,dy);
  },{capture:true,signal});
  const release=event=>{if(drag?.id!==event.pointerId)return;drag=null;if(dragged)onGestureEnd?.();};
  addEventListener('pointerup',release,{capture:true,signal});
  addEventListener('pointercancel',release,{capture:true,signal});
  // A drag must not also count as a click on the square where it ended.
  frame.addEventListener('click',event=>{
    if(dragged){event.preventDefault();event.stopPropagation();dragged=false;}
    else if(!event.target.closest?.('.map-controls'))onTap?.(event);
  },{capture:true,signal});
  frame.addEventListener('contextmenu',event=>{if(dragged)event.preventDefault();},{signal});
  frame.addEventListener('wheel',event=>{
    event.preventDefault();
    const before=unproject(event.clientX,event.clientY);
    view.zoom=clampZoom(view.zoom*Math.exp(-Math.max(-180,Math.min(180,event.deltaY))*.002));placeCamera();
    // Keep whatever was under the pointer under it.
    const after=unproject(event.clientX,event.clientY);
    view.target.x+=(before.x-after.x)/CELL;view.target.z+=(before.y-after.y)/CELL;
  },{passive:false,signal});

  const fit=()=>{if(frame.clientWidth&&frame.clientHeight){resize(frame.clientWidth,frame.clientHeight);settle();}};
  const observer=new ResizeObserver(fit);observer.observe(frame);fit();
  start((dt,t)=>{
    let right=0,up=0;
    for(const code of held){right+=panKeys[code][0];up+=panKeys[code][1];}
    if(right||up){const step=view.height*.8*dt/Math.hypot(right,up);panBy(right*step,up*step);}
    moveMinis(dt,t);settle();labels.place();
  });

  let painter=null,current=null;
  const draw=()=>{
    if(!painter||!frame.isConnected)return;
    const words=[];
    // In the pixel look the marks are painted at the scene's own grain, with lines to match.
    const grain=PIXEL?DOTS/CELL:1;
    painter(decal,{x:0,y:0,width:map.width*grain,height:map.height*grain,mapWidth:map.width*grain,mapHeight:map.height*grain,ratio:1,backgroundColor:'#000',decal:true,liftLabel:word=>words.push(word)});
    labels.show(words,current);
    clipDecal();decalChanged();
  };
  return {
    state:()=>({iso:true,zoom:view.zoom,target:view.target.toArray(),azimuth:view.goal,center:{x:view.target.x/COLS,y:view.target.z/ROWS}}),
    gesturing:()=>Boolean(drag&&dragged),
    scene(drawingMap,battle,options){
      current=battle;
      // A reset starts a new fight: sweep away the last one's bones.
      if(battle.combatId!==battleShown&&!battle.round)clearMinis();
      battleShown=battle.combatId;
      setDoors(battle.wallData?.doors);
      const fog=options.fog;
      setSeen((x,y)=>!fog||fog.visible.has(x+':'+y)||hasExplored(fog.memory,x,y));
      syncMinis({map:drawingMap,battle,options});
    },
    paint(next){painter=next;draw();},
    repaint:draw,
    control(action,token){
      if(action==='in')view.zoom=clampZoom(view.zoom*1.25);
      if(action==='out')view.zoom=clampZoom(view.zoom/1.25);
      if(action==='fit'){view.zoom=.75;view.target.set(COLS/2,0,ROWS/2);}
      if(action==='token'&&token)view.target.set(token.x*COLS,0,token.y*ROWS);
    },
    pan(dx,dy){panBy(-dx*view.width/5,-dy*view.height/5);},
    reveal({x,y}){
      placeCamera();
      const at=point(x*map.width,y*map.height),bounds=surface.getBoundingClientRect(),edge=60;
      const inside={x:Math.max(bounds.left+edge,Math.min(bounds.right-edge,at.x)),y:Math.max(bounds.top+edge,Math.min(bounds.bottom-edge,at.y))};
      panBy(inside.x-at.x,inside.y-at.y);
    },
    destroy(){
      listeners.abort();observer.disconnect();stop();labels.destroy();
      delete surface.boardProjection;
      frame.classList.remove('iso-board','iso-pixel');
      renderer.domElement.remove();
    },
  };
}
