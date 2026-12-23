// Stands in for the game's flat board: same controls in, same pointer answers out, drawn as pixel isometric.
import {THREE,DOTS,CELL,renderer,camera,view,resize,placeCamera,pixelsPerUnit,panBy,turn,start,stop,setDoors,setTracedGeometry,setChests,setBroken,setBraziers,setDrops,setLevers,setTrapTiles,setFixtures,setPaintedFog,setPaintedSeats,furnitureUnder,chestUnder,setSeen,areaShown,decal,decalWindow,syncDecalWindow,clipDecal,decalChanged,doors,setCarried,footing,raisedHeights,isPainted} from './scene.mjs';
import {syncFigures,moveFigures,figureUnder,clearFigures,figures} from './figures.mjs';
import {createLabels} from './labels.mjs';
import {chestChances} from '../delve-loot.mjs';
import {hasExplored} from '../fog-memory.mjs';
import {looseLights,sceneLighting} from '../adventure-lighting.mjs';
import {delveLootBlock} from '../delve-result.mjs';
import {lootLying} from '../delve-objects.mjs';
import {itemIdentity} from '../magic-inventory.mjs';
import {getWallData} from '../map-walls.mjs';
import {pixelMapSpace} from './authored-floor.mjs';
import {actorCells,figureScale} from '../actor-space.mjs';
import {sceneFixtures} from '../adventure-library/wdmm/level-1-lights.mjs';

const MIN_ZOOM=.45,MAX_ZOOM=3;
const raycaster=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
const clampZoom=zoom=>THREE.MathUtils.clamp(zoom,MIN_ZOOM,MAX_ZOOM);

/** One lamp for each creature or square giving off loose light; the widest wins where several share. */
export function looseSpots(battle,map,visible){
  const spots=new Map();
  for(const {holder,x,y,bright=0,dim=bright*2,color} of looseLights(battle,map)){
    if(!(dim>0)||holder&&visible&&!visible.has(holder))continue;
    const id=holder??x+':'+y;
    if(spots.get(id)?.dim>=dim)continue;
    spots.set(id,{id,x,z:y,dim,color:color??0xffa24a,power:bright>0?10:5,reach:THREE.MathUtils.clamp(dim/5,4,10)});
  }
  return [...spots.values()];
}
let battleShown=null;

/** `extras` adds the prototype's own panel to the board and hears how the fight stands. */
export function createBoard(floor,extras={panel:()=>({remove(){}}),watch(){}}){
  return function createDungeonCamera(frame,controls,map,saved,onView,onTap,onGestureEnd){
    const space=pixelMapSpace(map);
    const mapPoint=(x,z)=>({x:space.x(x),y:space.y(z)});
    const centerOn=({x,y})=>view.target.set(
      THREE.MathUtils.clamp(space.column(x*map.width),0,floor.cols),0,
      THREE.MathUtils.clamp(space.row(y*map.height),0,floor.rows));
    const surface=frame.querySelector('#play-grid'),listeners=new AbortController(),{signal}=listeners;
    surface.firstElementChild.hidden=true;
    frame.classList.add('iso-board','iso-pixel');
    surface.append(renderer.domElement);
    const hint=frame.parentElement?.querySelector('.map-hint');
    if(hint)hint.textContent='WASD or drag to pan · Q/E to turn · scroll to zoom · arrows move your character';
    const zoomLabel=controls?.querySelector('.map-zoom');
    if(floor.authored){
      const fit=controls?.querySelector('[data-camera="fit"]');
      if(fit){fit.title='Zoom out around this area';fit.setAttribute('aria-label',fit.title);}
    }
    if(saved?.iso){view.zoom=saved.zoom;view.target.set(...saved.target);view.azimuth=view.goal=saved.azimuth;}
    else {
      if(floor.authored){view.zoom=1.35;view.azimuth=view.goal=Math.PI/4;}
      if(saved?.center)centerOn(saved.center);
    }
    const panel=extras.panel(frame);
    const mine=target=>target.closest?.('.map-controls,.dungeon-panel');

    const local=(x,y)=>{const bounds=surface.getBoundingClientRect();return new THREE.Vector2((x-bounds.left)/bounds.width*2-1,-((y-bounds.top)/bounds.height)*2+1);};
    /** The map pixel a screen point means: a figure, chest or closed door if it is on one, else the floor. */
    function unproject(x,y){
      raycaster.setFromCamera(local(x,y),camera);
      const figure=figureUnder(raycaster);
      if(figure)return mapPoint(figure.x/CELL,figure.y/CELL);
      const chest=chestUnder(raycaster),marker=chest&&floor.chests.find(entry=>entry.id===chest);
      if(marker)return mapPoint(marker.x+.5,marker.z+.5);
      let pickedDoor=null,nearestDoor=Infinity;
      for(const door of doors){
        if(!door.group.visible||door.open||door.window)continue;
        const [hit]=raycaster.intersectObject(door.group,true);
        if(hit&&hit.distance<nearestDoor){pickedDoor=door;nearestDoor=hit.distance;}
      }
      if(pickedDoor)return mapPoint(pickedDoor.edge.x,pickedDoor.edge.z);
      const piece=furnitureUnder(raycaster);
      if(piece)return mapPoint(piece.x,piece.z);
      // Raised ground is picked on its own top, tallest first; anything else is the floor.
      if(!isPainted())for(const height of raisedHeights()){
        const top=raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-height),new THREE.Vector3());
        if(top&&footing(top.x,top.z)>=height-.01)return mapPoint(top.x,top.z);
      }
      const point=raycaster.ray.intersectPlane(ground,new THREE.Vector3())??new THREE.Vector3();
      return mapPoint(point.x,point.z);
    }
    // Labels hang from the middle of a standing figure, not from its feet.
    function point(x,y,up=.5){
      const bounds=surface.getBoundingClientRect(),wx=space.column(x),wz=space.row(y),at=new THREE.Vector3(wx,up+(isPainted()?0:footing(wx,wz)),wz).project(camera);
      return {x:bounds.left+(at.x+1)/2*bounds.width,y:bounds.top+(1-at.y)/2*bounds.height};
    }
    surface.boardProjection=()=>({scaleX:pixelsPerUnit()/space.width,scaleY:pixelsPerUnit()/space.height,point,unproject,floor:(x,y)=>point(x,y,0)});

    const at3=new THREE.Vector3();
    const labels=createLabels(surface,{
      width:()=>view.width,cell:pixelsPerUnit,
      screen(x,up,z){at3.set(x,up,z).project(camera);return {x:(at3.x+1)/2*view.width,y:(1-at3.y)/2*view.height};},
      creatures:()=>[...figures.values()].map(({id,actor,body,defeated,group,token,flat})=>
        ({id,actor,defeated,shown:body.visible,x:group.position.x,z:group.position.z,
          // Small folk wear their names lower.
          top:group.position.y+(token?.group.visible||flat?.92:1.6)*group.scale.y*(1+figureScale(actor))/2,drop:.17*group.scale.x})),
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

    // A floor is bigger than the screen: keep whoever is walking in the middle of it.
    let selected=null;
    function follow(dt){
      const id=current?.round?current.actingActorId??current.order?.[current.turn]:selected,figure=id&&figures.get(id);
      if(!figure?.walk)return;
      at3.set(figure.group.position.x,.5,figure.group.position.z).project(camera);
      if(Math.abs(at3.x)<.4&&Math.abs(at3.y)<.35)return;
      const ease=Math.min(1,dt*3);
      view.target.x+=(figure.group.position.x-view.target.x)*ease;view.target.z+=(figure.group.position.z-view.target.z)*ease;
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
      if(pan&&!held.has(pan))frame.dispatchEvent(new CustomEvent('board-pan',{bubbles:true}));
      if(pan)held.add(pan);else if(!event.repeat)turn(swing);
    },{capture:true,signal});
    addEventListener('keyup',event=>held.delete(panCode(event)),{signal});
    addEventListener('blur',()=>held.clear(),{signal});

    let drag=null,dragged=false;
    frame.addEventListener('pointerdown',event=>{
      if(mine(event.target))return;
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
      else if(!mine(event.target))onTap?.(event);
    },{capture:true,signal});
    frame.addEventListener('contextmenu',event=>{if(dragged)event.preventDefault();},{signal});
    frame.addEventListener('wheel',event=>{
      if(event.target.closest?.('.dungeon-panel'))return;
      event.preventDefault();
      const before=unproject(event.clientX,event.clientY);
      view.zoom=clampZoom(view.zoom*Math.exp(-Math.max(-180,Math.min(180,event.deltaY))*.002));placeCamera();
      // Keep whatever was under the pointer under it.
      const after=unproject(event.clientX,event.clientY);
      view.target.x=THREE.MathUtils.clamp(view.target.x+(before.x-after.x)/space.width,0,floor.cols);
      view.target.z=THREE.MathUtils.clamp(view.target.z+(before.y-after.y)/space.height,0,floor.rows);
    },{passive:false,signal});

    const fit=()=>{if(frame.clientWidth&&frame.clientHeight){resize(frame.clientWidth,frame.clientHeight);settle();}};
    const observer=new ResizeObserver(fit);observer.observe(frame);fit();
    start((dt,t)=>{
      let right=0,up=0;
      for(const code of held){right+=panKeys[code][0];up+=panKeys[code][1];}
      if(right||up){const step=view.height*.8*dt/Math.hypot(right,up);panBy(right*step,up*step);}
      moveFigures(dt,t);
      if(!drag&&!held.size)follow(dt);
      settle();
      if(floor.authored&&syncDecalWindow())draw();
      labels.place();
    });

    let painter=null,current=null,sight=null,sceneryMarkers=null;
    // In the dark, floor nobody can see goes black and floor seen only by darkvision stays murky.
    const shade=()=>{
      // A painted map dims its own surfaces, furniture and all.
      if(!sight||floor.painted)return;
      const ink=decal.getContext('2d');
      ink.save();ink.setTransform(1,0,0,1,0,0);ink.globalCompositeOperation='destination-over';
      const {x,z,w,h}=decalWindow,px=decal.width/w,py=decal.height/h;
      for(let row=z;row<z+h;row++)for(let column=x;column<x+w;column++){
        if(floor.grid[row][column]==='#')continue;
        // A drawn map is dungeon from wall to wall, so it keeps more of what is remembered or murky.
        const key=column+':'+row,depth=!sight.visible.has(key)?floor.authored?.52:.74:sight.dim?.has(key)?floor.authored?.1:.34:0;
        if(!depth)continue;
        ink.fillStyle='rgba(3,4,12,'+depth+')';ink.fillRect((column-x)*px,(row-z)*py,px,py);
      }
      ink.restore();
    };
    const draw=()=>{
      if(!painter||!frame.isConnected)return;
      const words=[];
      // The marks are painted at the scene's own grain, with lines to match.
      if(floor.authored)syncDecalWindow();
      const {x,z,w,h}=decalWindow,scaleX=DOTS/space.width,scaleY=DOTS/space.height;
      painter(decal,{x:space.x(x)*scaleX,y:space.y(z)*scaleY,width:w*DOTS,height:h*DOTS,mapWidth:map.width*scaleX,mapHeight:map.height*scaleY,
        ratio:1,backgroundColor:'#000',decal:true,terrain:Boolean(floor.authored),sceneryMarkers,liftLabel:word=>words.push({...word,x:space.column(word.x)*CELL,y:space.row(word.y)*CELL})});
      // Say what an unopened chest is and how to open it.
      for(const marker of current?.markers??[]){
        if(floor.authored)break;
        if(marker.type!=='treasure'||marker.drop||marker.looted||!areaShown(marker.x,marker.y))continue;
        const near=current.actors.some(actor=>actor.side==='party'&&actor.hp>0&&Math.max(Math.abs(actor.x-marker.x),Math.abs(actor.y-marker.y))<=1);
        const hint=near&&(delveLootBlock(current,map,marker)||'Step on it, then click it.');
        const card=near&&marker.sealed?{title:marker.rolls+' rolls, each:',rows:chestChances(marker)}:null;
        words.push({text:hint?marker.name+' · '+hint:marker.name,color:'#ffd75e',up:card?0:.7,card,x:(marker.x+.5)*CELL,y:(marker.y+.5)*CELL});
      }
      // Name what can be used or picked up, where it is.
      if(map.pixel?.fixtures&&current){
        for(const fixture of map.pixel.fixtures){
          if(!areaShown(fixture.x,fixture.z))continue;
          const name={shrine:'Shrine',fountain:'Spring',trader:'Peddler',lever:fixture.symbol}[fixture.kind];
          const up={lever:1,fountain:1.8,trader:1.75}[fixture.kind]??1.1;
          words.push({text:name,color:'#8fe3ff',up,x:(fixture.x+.5)*CELL,y:(fixture.z+.5)*CELL});
        }
        for(const source of lootLying(current,map)){
          if(!areaShown(source.x,source.y))continue;
          const held=(source.items??source.loot??[]).filter(item=>item.quantity>0).map(item=>(item.quantity>1?item.quantity+' × ':'')+itemIdentity(item));
          words.push({text:held.join(', ')||'Coins',color:'#c8f08f',up:.45,x:(source.x+.5)*CELL,y:(source.y+.5)*CELL});
        }
      }
      labels.show(words,current);
      shade();clipDecal();decalChanged();
    };
    return {
      state:()=>({iso:true,zoom:view.zoom,flatZoom:saved?.flatZoom??saved?.zoom,target:view.target.toArray(),azimuth:view.goal,
        center:{x:space.x(view.target.x)/map.width,y:space.y(view.target.z)/map.height}}),
      gesturing:()=>Boolean(drag&&dragged),
      scene(drawingMap,battle,options){
        current=battle;selected=options.selected;
        // A reset starts a new fight: sweep away the last one's bones.
        if(battle.combatId!==battleShown&&!battle.round)clearFigures();
        battleShown=battle.combatId;
        if(floor.authored)setTracedGeometry(getWallData(drawingMap,battle),battle.wallRevision);
        else setDoors(battle.wallData?.doors);
        setChests(battle.markers);
        setBroken(battle.broken);
        setBraziers(battle.lit,battle.kicked);
        setDrops(drawingMap.pixel?.fixtures?lootLying(battle,drawingMap).map(({id,x,y})=>({id,x,z:y})):[]);
        setLevers(battle.delveFixtures);
        sceneryMarkers=setTrapTiles(options.markers);
        const fog=options.fog;
        sight=fog&&(floor.authored||sceneLighting(battle,drawingMap).mode==='authored')?fog:null;
        setCarried(looseSpots(battle,drawingMap,options.visible));
        // Walls stay down in front of what is in sight, and of anyone on the board.
        const stood=new Set(battle.actors.filter(actor=>(actor.sceneKey??drawingMap.key)===drawingMap.key&&Number.isInteger(actor.x)&&
          (!options.visible||options.visible.has(actor.id))).flatMap(actor=>actorCells(actor).map(cell=>cell.x+':'+cell.y)));
        setSeen((x,y)=>!fog||fog.visible.has(x+':'+y)||hasExplored(fog.memory,x,y),(x,y)=>!fog||fog.visible.has(x+':'+y)||stood.has(x+':'+y));
        if(floor.painted)setPaintedFog((x,y)=>!sight||sight.visible.has(x+':'+y)?1:hasExplored(sight.memory,x,y)?.3:0);
        if(floor.painted)setPaintedSeats(battle.actors.filter(actor=>(actor.sceneKey??drawingMap.key)===drawingMap.key&&Number.isInteger(actor.x))
          .map(actor=>[actor.x+.5,actor.y+.5]));
        // The candle hall's candles are drawn only while they still float.
        if(floor.authored)setFixtures(sceneFixtures(drawingMap).filter(light=>light.kind!=='candles'||!battle.flags?.wdmm_candles_dispelled));
        syncFigures({map:drawingMap,battle,options});
        extras.watch(battle);
      },
      paint(next){painter=next;draw();},
      repaint:draw,
      control(action,token){
        if(action==='in')view.zoom=clampZoom(view.zoom*1.25);
        if(action==='out')view.zoom=clampZoom(view.zoom/1.25);
        if(action==='fit'){
          view.zoom=MIN_ZOOM;
          if(!floor.authored)view.target.set(floor.cols/2,0,floor.rows/2);
        }
        if(action==='token'&&token)centerOn(token);
      },
      pan(dx,dy){panBy(-dx*view.width/5,-dy*view.height/5);},
      reveal({x,y}){
        placeCamera();
        const at=point(x*map.width,y*map.height),bounds=surface.getBoundingClientRect(),edge=60;
        const inside={x:Math.max(bounds.left+edge,Math.min(bounds.right-edge,at.x)),y:Math.max(bounds.top+edge,Math.min(bounds.bottom-edge,at.y))};
        panBy(inside.x-at.x,inside.y-at.y);
      },
      destroy(){
        listeners.abort();observer.disconnect();stop();labels.destroy();panel.remove();
        delete surface.boardProjection;
        frame.classList.remove('iso-board','iso-pixel');
        renderer.domElement.remove();
      },
    };
  };
}
