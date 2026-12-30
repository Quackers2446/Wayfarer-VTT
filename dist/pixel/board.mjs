// Stands in for the game's flat board: same controls in, same pointer answers out, drawn as pixel isometric.
import {THREE,DOTS,CELL,ELEVATION,renderer,camera,view,resize,placeCamera,pixelsPerUnit,panBy,turn,start,stop,setDoors,setVeil,setTracedGeometry,setChests,setBroken,setBraziers,setDrops,setLevers,setBeacons,setTrophies,setTrapTiles,setFixtures,setPaintedFog,setPaintedSeats,furnitureUnder,chestUnder,setSeen,setOccupants,areaShown,decal,decalWindow,syncDecalWindow,clipDecal,decalChanged,doors,setCarried,footing,pickSurface,setClimbs,isPainted,activeCamera,canStandOn,lens,setFirstPerson,hasChestModel,aimOnBridge,bridgeClickedThrough,setSkyWindow,setForage,setFishingLines,setBoats,setRod,rodFloat,setSkyClock,setFootlockers,setBait,animalUnder,animalNear,animalAt,petAnimal} from './scene.mjs';
import {PET_REACH,animalName} from '../petting.mjs';
import {fishingLines,picked} from '../wilds.mjs';
import {boatList} from '../wilds-boats.mjs';
import {createEyes} from './first-person.mjs';
import {offerMouseLook} from './mouse-look.mjs';
import {createRodHand} from './rod-hand.mjs';
import {provideDiceStage} from '../dice-stage.mjs';
import {CLIMB_NAMES,climbLinks} from '../climbing.mjs';
import {syncFigures,moveFigures,figureUnder,clearFigures,figures,riseAt} from './figures.mjs';
import {notePick} from '../pick.mjs';
import {createLabels} from './labels.mjs';
import {chestChances} from '../delve-loot.mjs';
import {footlockers} from '../footlockers.mjs';
import {hasExplored} from '../fog-memory.mjs';
import {looseLights,sceneLighting} from '../adventure-lighting.mjs';
import {delveLootBlock,delveWon} from '../delve-result.mjs';
import {trophyHeads} from '../delve-records.mjs';
import {lootLying,fixtureName} from '../delve-objects.mjs';
import {petFigures} from '../pet-follow.mjs';
import {PETS} from '../pets.mjs';
import {itemIdentity} from '../magic-inventory.mjs';
import {getWallData} from '../map-walls.mjs';
import {pixelMapSpace} from './authored-floor.mjs';
import {actorCells,figureScale} from '../actor-space.mjs';
import {sceneFixtures} from '../adventure-library/wdmm/level-1-lights.mjs';
import {setSceneEffects,tickSceneEffects,clearSceneEffects} from './pvfx-scene.mjs';
import {atmosphereCues} from '../pvfx-atmosphere.mjs';
import {onPixelSettings,pixelSettings,weatherFor} from '../pvfx-settings.mjs';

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
/** The places an open floor still has a shard at; the gate's own spire marks the way once it opens. */
const openLeads=(map,battle)=>battle.delveQuest?.open?[]:
  (map.pixel?.quest?.goals??[]).filter(goal=>!battle.delveQuest?.done?.includes(goal.id));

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
    const mine=target=>target.closest?.('.map-controls,.dungeon-panel,.eyes-hud,.bridge-aim,.pet-animal');
    // Out in the country, a button rides over the nearest animal to hand; a click on the animal does the same.
    const petButton=floor.wilds?frame.appendChild(document.createElement('button')):null,petRay=new THREE.Raycaster();
    let petTarget=null,said=null;
    const askPet=animal=>Boolean(animal)&&!frame.dispatchEvent(new CustomEvent('pet-wanted',{bubbles:true,cancelable:true,detail:animal}));
    if(petButton){
      petButton.type='button';petButton.className='pet-animal';petButton.hidden=true;
      petButton.addEventListener('click',event=>{event.stopPropagation();askPet(petTarget);},{signal});
    }
    // A see-through bridge is clicked through to the floor. This turns clicks back onto its planks.
    const planksButton=frame.appendChild(document.createElement('button'));
    planksButton.type='button';planksButton.className='bridge-aim';planksButton.hidden=true;
    let planks=false;
    const aimPlanks=on=>{
      planks=on;aimOnBridge(on);
      planksButton.setAttribute('aria-pressed',String(on));
      planksButton.textContent=on?'Clicking on top of the bridge · B to go under':'Clicks pass under the bridge · B to click on top';
    };
    aimPlanks(false);
    planksButton.addEventListener('click',event=>{event.stopPropagation();aimPlanks(!planks);},{signal});
    // First person is offered on floors laid square by square; anywhere else the board is as it was.
    const eyes=canStandOn(floor)?createEyes({floor,frame,battle:()=>current,selected:()=>selected,mine:id=>surface.ownsActor?.(id)??true,
      changed(on,why){
        if(why==='back')frame.dispatchEvent(new CustomEvent('look-ended',{bubbles:true}));
        if(!on&&lens.self){
          const figure=figures.get(lens.self);
          if(figure)view.target.set(figure.group.position.x,0,figure.group.position.z);
        }
        seen='';draw();
      }}):null;
    if(!eyes)setFirstPerson(false);
    const through=()=>Boolean(eyes?.on);
    // From the map, a viewpoint may have a view of its own to show: the play screen claims the key by cancelling.
    const switchEyes=()=>{if(through()||frame.dispatchEvent(new CustomEvent('view-wanted',{bubbles:true,cancelable:true})))eyes.toggle();};
    // Dice are thrown from whoever rolled, onto the floor round them, wherever that roller can be seen.
    if(!floor.authored&&!floor.painted)signal.addEventListener('abort',provideDiceStage(actorId=>{
      if(!frame.isConnected)return null;
      const own=through()&&lens.self===actorId,figure=figures.get(actorId);
      if(!own&&!(figure?.group.visible&&figure.body.visible))return null;
      const x=own?lens.x:figure.group.position.x,z=own?lens.z:figure.group.position.z;
      const column=Math.floor(x),row=Math.floor(z),level=footing(column+.5,row+.5);
      if(!through()){
        const at=new THREE.Vector3(x,level+.3,z).project(camera);
        if(Math.abs(at.x)>.85||Math.abs(at.y)>.8)return null;
      }
      // Walls, furniture, shut doors and any step up or down stop a die.
      const open=(c,r)=>{
        const mark=floor.grid[r]?.[c];
        return mark!==undefined&&!'#fcp'.includes(mark)&&Math.abs(footing(c+.5,r+.5)-level)<.3
          &&!doors.some(door=>!door.open&&door.group.visible&&Math.floor(door.edge.x)===c&&Math.floor(door.edge.z)===r);
      };
      const walls=[];
      for(let dz=-3;dz<=3;dz++)for(let dx=-3;dx<=3;dx++)if((dx||dz)&&!open(column+dx,row+dz))walls.push([dx,dz]);
      // Throw where there is room, leaning toward the viewer on the map and straight ahead through the eyes.
      const ahead=through()?[Math.sin(lens.yaw),-Math.cos(lens.yaw)]:[Math.sin(view.azimuth),Math.cos(view.azimuth)];
      let dir=ahead,best=-Infinity;
      for(let turnBy=0;turnBy<8;turnBy++){
        const way=[Math.cos(turnBy*Math.PI/4),Math.sin(turnBy*Math.PI/4)];
        let room=0;
        while(room<3&&open(column+Math.round(way[0]*(room+1)),row+Math.round(way[1]*(room+1))))room++;
        const score=room+(way[0]*ahead[0]+way[1]*ahead[1])*(through()?3:1.2);
        if(score>best){best=score;dir=way;}
      }
      // Numbers read upright to whoever is looking: their tops point away.
      const up=through()?ahead:[-ahead[0],-ahead[1]];
      return {
        origin:[column+.5,level+.01,row+.5],
        // Through the eyes the dice are close, so smaller and thrown further. On the map the renderer enlarges them as needed.
        room:{walls,dir,up,push:through()?2:1,lane:through()?.85:0,size:through()?.62:1.25},
        wallHeight:through()?1.6:.2,
        view(){
          const element=renderer.domElement;
          if(!element.isConnected)return null;
          const eye=activeCamera();
          return {rect:element.getBoundingClientRect(),projection:eye.projectionMatrix.elements.slice(),world:eye.matrixWorld.elements.slice(),ortho:!lens.first,
            unit:pixelsPerUnit()};
        },
      };
    }));
    // Under an open sky, a small window on it sits in the corner of the map.
    const skyWindow=floor.outdoors&&floor.shelters?frame.appendChild(document.createElement('div')):null;
    if(skyWindow){skyWindow.className='sky-window';skyWindow.setAttribute('aria-hidden','true');setSkyWindow(skyWindow);}

    const local=(x,y)=>{const bounds=surface.getBoundingClientRect();return new THREE.Vector2((x-bounds.left)/bounds.width*2-1,-((y-bounds.top)/bounds.height)*2+1);};
    /** The map pixel a screen point means: a figure, chest or closed door if it is on one, else the floor. */
    function unproject(x,y){
      raycaster.setFromCamera(local(x,y),activeCamera());
      // Which figure or which level was met matters where one creature can stand under another.
      const met=(px,pz,{actor,onDeck}={})=>{
        notePick({x:Math.floor(px),y:Math.floor(pz),actor:actor?.id,onDeck:Boolean(actor ? actor.onDeck : onDeck),altitudeFt:actor?.altitudeFt??0});
        return mapPoint(px,pz);
      };
      if(through()){
        const spot=eyes.pick(raycaster);
        // Empty dark is no square at all.
        if(!spot){notePick(null);return mapPoint(-1,-1);}
        if(spot.actor)return met(spot.x,spot.z,{actor:spot.actor});
        notePick(null);
        return mapPoint(spot.x,spot.z);
      }
      const figure=figureUnder(raycaster);
      if(figure)return met(figure.x/CELL,figure.y/CELL,{actor:figure.actor});
      notePick(null);
      const chest=chestUnder(raycaster),marker=chest&&(floor.chests.find(entry=>entry.id===chest)??lockers.find(entry=>entry.id===chest));
      if(marker)return mapPoint(marker.x+.5,(marker.z??marker.y)+.5);
      let pickedDoor=null,nearestDoor=Infinity;
      for(const door of doors){
        if(!door.group.visible||door.open||door.window)continue;
        const [hit]=raycaster.intersectObject(door.group,true);
        if(hit&&hit.distance<nearestDoor){pickedDoor=door;nearestDoor=hit.distance;}
      }
      if(pickedDoor)return mapPoint(pickedDoor.edge.x,pickedDoor.edge.z);
      const piece=furnitureUnder(raycaster);
      if(piece)return mapPoint(piece.x,piece.z);
      // Where the ground rises, the ray is met by what is drawn there; anything else is the flat floor.
      const surfaced=!isPainted()&&pickSurface(raycaster);
      if(surfaced)return met(surfaced.x,surfaced.z,{onDeck:surfaced.onDeck});
      const point=raycaster.ray.intersectPlane(ground,new THREE.Vector3())??new THREE.Vector3();
      return met(point.x,point.z);
    }
    // Labels hang from the middle of a standing figure, not from its feet.
    // `who` names a creature the thing belongs to, so it flies where they do.
    function point(x,y,up=.5,who){
      const wx=space.column(x),wz=space.row(y);
      return onPage(new THREE.Vector3(wx,up+(isPainted()?0:footing(wx,wz))+(who?figures.get(who)?.rise??0:up>0?riseAt(wx,wz):0),wz));
    }
    /** The head of a creature as it is drawn, on the page; nothing if it has no figure. */
    function head(who){
      const figure=figures.get(who);
      return figure?onPage(new THREE.Vector3(figure.group.position.x,headTop(figure),figure.group.position.z)):null;
    }
    function onPage(at){
      const bounds=surface.getBoundingClientRect();
      // Behind the eyes, a projection comes out mirrored: keep it well off the screen instead.
      if(through()){
        at.applyMatrix4(activeCamera().matrixWorldInverse);
        if(at.z>-.1)return {x:bounds.left+(at.x<0?-400:bounds.width+400),y:bounds.top+bounds.height+400};
        at.applyMatrix4(activeCamera().projectionMatrix);
      }else at.project(camera);
      return {x:bounds.left+(at.x+1)/2*bounds.width,y:bounds.top+(1-at.y)/2*bounds.height};
    }
    // Clips laid on the floor plane are slid this far, in map pixels, to be seen on the raised ground there.
    function lift(x,y){
      if(isPainted()||through())return [0,0];
      const wx=space.column(x),wz=space.row(y),back=footing(wx,wz)/Math.tan(ELEVATION);
      return [space.x(wx-Math.sin(view.azimuth)*back)-x,space.y(wz-Math.cos(view.azimuth)*back)-y];
    }
    // How many squares ahead of the eyes a place on the map is.
    function depth(x,y){
      const wx=space.column(x),wz=space.row(y),at=new THREE.Vector3(wx,.5+(isPainted()?0:footing(wx,wz)),wz);
      return -at.applyMatrix4(activeCamera().matrixWorldInverse).z;
    }
    surface.boardProjection=()=>{
      const unit=through()?eyes.scale():pixelsPerUnit();
      // Through the eyes: whether words about a spot should be left off, as name tags are (far off, or out of sight).
      const unseen=(x,y)=>through()&&eyes.hides(space.column(x),space.row(y));
      return {scaleX:unit/space.width,scaleY:unit/space.height,point,unproject,floor:(x,y,who)=>point(x,y,0,who),lift,firstPerson:through(),depth,unseen,head};
    };
    // The players' view in a DM's room: read where this camera is, aim it, and find its edges on the floor.
    // Squares are floor squares; `across` is how many of them the view takes in from side to side.
    const ground_=(x,y)=>{
      raycaster.setFromCamera(local(x,y),camera);
      const at=raycaster.ray.intersectPlane(ground,new THREE.Vector3())??view.target;
      return {x:at.x,y:at.z};
    };
    const axes=azimuth=>({right:[Math.cos(azimuth),-Math.sin(azimuth)],down:[Math.sin(azimuth),Math.cos(azimuth)],tilt:1/Math.sin(ELEVATION)});
    surface.veil=setVeil;
    surface.pixelView={
      get:(wide=16/9)=>through()?null:{x:view.target.x,y:view.target.z,azimuth:view.goal,across:Math.min(view.width/view.height,wide)*view.span/view.zoom},
      set({x,y,across,azimuth},wide=16/9){
        if(through())return;
        if(Number.isFinite(azimuth))view.azimuth=view.goal=azimuth;
        if(Number.isFinite(x)&&Number.isFinite(y))view.target.set(THREE.MathUtils.clamp(x,0,floor.cols),0,THREE.MathUtils.clamp(y,0,floor.rows));
        // At least that much side to side and the height that goes with it, whatever shape this screen is.
        // A wide view may stand further back than scrolling goes.
        if(across>0)view.zoom=THREE.MathUtils.clamp(Math.min(view.width/view.height,wide)*view.span/across,.05,MAX_ZOOM);
        placeCamera();
      },
      corners({x,y,across,azimuth},wide=16/9){
        const {right,down,tilt}=axes(azimuth??view.goal),w=across/2,h=across/wide/2*tilt;
        return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>point(space.x(x+right[0]*w*a+down[0]*h*b),space.y(y+right[1]*w*a+down[1]*h*b),0));
      },
      at:ground_,
      /** How wide a view centred as this one is must be for a corner of it to reach `at`. */
      acrossTo({x,y,azimuth},at,wide=16/9){
        const {right,down,tilt}=axes(azimuth??view.goal),dx=at.x-x,dy=at.y-y;
        return 2*Math.max(Math.abs(dx*right[0]+dy*right[1]),Math.abs(dx*down[0]+dy*down[1])/tilt*wide);
      },
    };
    // For the menu: switch between the map and the character's eyes, where this floor has both.
    surface.switchView=eyes?switchEyes:undefined;
    // Out in the vale: this player's rod, a view taken from where they are, and the hour it is seen at.
    let angler=null,fishing=null,watched='';
    const rodHand=floor.wilds&&eyes?createRodHand(frame):null,floatAt=new THREE.Vector3();
    /** Through the angler's eyes: turn to each new cast, and draw the rod in their hand. */
    function holdRod(){
      if(!fishing||!through()){rodHand?.hide();watched='';return;}
      const cast=fishing.actorId+':'+fishing.casts;
      if(cast!==watched){watched=cast;eyes.attend(fishing.spot.x+.5,fishing.spot.y+.5);}
      const at=rodFloat();
      let float=null;
      if(at){
        floatAt.copy(at).project(activeCamera());
        if(floatAt.z<1)float={x:(floatAt.x+1)/2*view.width,y:(1-floatAt.y)/2*view.height};
      }
      rodHand.draw(fishing,float);
    }
    if(floor.wilds){
      surface.angle=rod=>{angler=rod?.actorId??null;fishing=rod;setRod(rod);};
      surface.lookOut=eyes?(...where)=>{eyes.lookOut(...where);}:undefined;
      surface.lookBack=eyes?()=>eyes.lookBack():undefined;
      surface.skyClock=setSkyClock;
    }
    // The walking keys mean ahead, back and aside while looking through a character's eyes.
    surface.walkHeading=step=>through()?eyes.step(step):step;
    surface.walkVector=step=>through()?eyes.heading(step):step;
    surface.hop=ms=>through()?eyes.hop(ms):0;
    surface.soar=feet=>eyes?.soar(feet);

    const at3=new THREE.Vector3();
    // How high a creature's head is, in squares: names and markers hang from it.
    const headTop=({actor,body,group,token,flat,headHeight})=>
      // A pet's name clears its own picture, hover and all.
      through()&&actor.petKind?group.position.y+(body.position.y+(headHeight??.6)*body.scale.y)*group.scale.y
        :group.position.y+(through()?token?.group.visible?.68:flat?.3:.82:token?.group.visible||flat?.92:1.6)*group.scale.y*(1+figureScale(actor))/2;
    const labels=createLabels(surface,{
      width:()=>view.width,cell:()=>through()?100:pixelsPerUnit(),
      hides:(x,z)=>through()&&eyes.hides(x,z),
      overhead:through,
      screen(x,up,z){at3.set(x,up,z).project(activeCamera());return {x:(at3.x+1)/2*view.width,y:(1-at3.y)/2*view.height};},
      ground:(x,z)=>isPainted()?0:footing(x,z),
      creatures:()=>[...figures.values()].filter(figure=>!figure.actor.decor).map(figure=>{
        const {id,actor,body,defeated,group,foot}=figure;
        return {id,actor,defeated,shown:body.visible&&group.visible,x:group.position.x,z:group.position.z,
          // A flyer's name goes up with them.
          foot:foot==null?foot:foot+(figures.get(id)?.rise??0),
          // Small folk wear their names lower.
          // (Seen level, heads are where they look to be: no need to clear a figure drawn tall.)
          top:headTop(figure),drop:.17*group.scale.x};}),
    });
    // Loops in the world come from two places: the place itself, and what the fight has put on its floor.
    let air=[],spellLoops=[],airState=null;
    const showLoops=()=>setSceneEffects([...spellLoops,...air]);
    const breathe=()=>{
      if(!airState)return;
      const {battle,key,won}=airState,{ambient}=pixelSettings();
      air=atmosphereCues(floor,{state:battle,shows:(x,z)=>areaShown(x,z),level:ambient,weather:floor.painted?weatherFor(key,battle):undefined,won});
      showLoops();
    };
    surface.pixelEffects={painted:Boolean(floor.painted),set(cues){spellLoops=cues;showLoops();}};
    const stopSettings=onPixelSettings(breathe);

    let seen='';
    function settle(){
      placeCamera();
      const next=[view.azimuth.toFixed(3),view.zoom.toFixed(3),view.target.x.toFixed(2),view.target.z.toFixed(2),view.width,view.height,
        ...through()?[lens.yaw.toFixed(3),lens.pitch.toFixed(3),lens.fov.toFixed(1),lens.y.toFixed(2)]:[]].join();
      if(next===seen)return;
      seen=next;
      // Through the eyes, zooming narrows the view: 100% is the one you start with.
      if(zoomLabel)zoomLabel.textContent=Math.round((through()?64/lens.fov:view.zoom)*100)+'%';
      onView?.();
    }

    // A floor is bigger than the screen: keep whoever is walking in the middle of it.
    let selected=null;
    const petMemory=new Map();
    // A sprung chase: it picks up speed, coasts and settles, rather than jerking off and stopping dead with each step.
    const chase={id:null,x:0,z:0},STIFF=14,DAMP=2*Math.sqrt(STIFF);
    function follow(dt){
      if(through()){chase.id=null;return;}
      const id=current?.round?current.actingActorId??current.order?.[current.turn]:selected,figure=id&&figures.get(id);
      if(chase.id!==null&&chase.id!==id)chase.id=null;
      if(!figure)return;
      const {x,y,z}=figure.group.position,walking=figure.walk||figure.sailing||figure.rising;
      if(chase.id===null){
        if(!walking)return;
        at3.set(x,y+.5,z).project(camera);
        if(Math.abs(at3.x)<.3&&Math.abs(at3.y)<.26)return;
        chase.id=id;chase.x=chase.z=0;
      }
      // Someone high up is drawn where the floor behind them would be, so aim the camera there.
      const back=y/Math.tan(ELEVATION),step=Math.min(.05,dt);
      const gapX=x-Math.sin(view.azimuth)*back-view.target.x,gapZ=z-Math.cos(view.azimuth)*back-view.target.z;
      chase.x+=(gapX*STIFF-chase.x*DAMP)*step;chase.z+=(gapZ*STIFF-chase.z*DAMP)*step;
      view.target.x+=chase.x*step;view.target.z+=chase.z*step;
      if(!walking&&Math.hypot(gapX,gapZ)<.05&&Math.hypot(chase.x,chase.z)<.1)chase.id=null;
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
      // Looking about with the mouse held there is no cursor for the button: F reaches out instead.
      if(petTarget&&!petButton.hidden&&!event.shiftKey&&(event.code==='KeyF'||event.key.toLowerCase()==='f')){
        event.preventDefault();event.stopImmediatePropagation();
        if(!event.repeat)askPet(petTarget);
        return;
      }
      if(eyes&&(event.code==='KeyV'||event.key.toLowerCase()==='v')&&!event.shiftKey){
        event.preventDefault();event.stopImmediatePropagation();
        if(!event.repeat){held.clear();switchEyes();}
        return;
      }
      if(through()&&!event.shiftKey&&(event.code==='KeyM'||event.key.toLowerCase()==='m'||event.key==='Escape'&&eyes.expanded)){
        event.preventDefault();event.stopImmediatePropagation();
        if(!event.repeat)eyes.expand(event.key==='Escape'?false:!eyes.expanded);
        return;
      }
      if(!planksButton.hidden&&event.key.toLowerCase()==='b'&&!event.shiftKey){
        event.preventDefault();event.stopImmediatePropagation();
        if(!event.repeat)aimPlanks(!planks);
        return;
      }
      if(through()){
        // Walking stays with the game; only turning belongs to the view.
        if(swing){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)eyes.turn(swing);}
        return;
      }
      if(!pan&&!swing)return;
      // The game would walk the chosen character with these; here the arrows still do that.
      event.preventDefault();event.stopImmediatePropagation();
      if(pan&&!held.has(pan))frame.dispatchEvent(new CustomEvent('board-pan',{bubbles:true}));
      if(pan)held.add(pan);else if(!event.repeat)turn(swing);
    },{capture:true,signal});
    addEventListener('keyup',event=>held.delete(panCode(event)),{signal});
    addEventListener('blur',()=>held.clear(),{signal});

    let drag=null,dragged=false;
    /** Zooms about a point on the screen: whatever was under it stays under it. */
    function zoomAt(x,y,factor){
      const before=unproject(x,y);
      view.zoom=clampZoom(view.zoom*factor);placeCamera();
      const after=unproject(x,y);
      view.target.x=THREE.MathUtils.clamp(view.target.x+(before.x-after.x)/space.width,0,floor.cols);
      view.target.z=THREE.MathUtils.clamp(view.target.z+(before.y-after.y)/space.height,0,floor.rows);
    }
    // Two fingers pinch to zoom, and slide the map with them.
    const fingers=new Map();
    const pinch=()=>{const [a,b]=[...fingers.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,apart:Math.hypot(a.x-b.x,a.y-b.y)};};
    frame.addEventListener('pointerdown',event=>{
      if(mine(event.target))return;
      if(event.pointerType==='touch'){
        // The first finger down starts afresh, in case one was lifted where nothing heard it.
        if(event.isPrimary)fingers.clear();
        fingers.set(event.pointerId,{x:event.clientX,y:event.clientY});
        if(fingers.size>1){drag=null;dragged=true;return;}
      }
      drag={id:event.pointerId,x:event.clientX,y:event.clientY};dragged=false;
    },{signal});
    addEventListener('pointermove',event=>{
      const finger=fingers.get(event.pointerId);
      if(finger&&fingers.size>1){
        const was=pinch();
        Object.assign(finger,{x:event.clientX,y:event.clientY});
        const now=pinch();
        event.stopPropagation();
        if(through()||!was.apart)return;
        zoomAt(now.x,now.y,now.apart/was.apart);
        panBy(now.x-was.x,now.y-was.y);
        return;
      }
      if(finger)Object.assign(finger,{x:event.clientX,y:event.clientY});
      if(drag?.id!==event.pointerId)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if(!dragged&&Math.hypot(dx,dy)<8)return;
      dragged=true;drag.x=event.clientX;drag.y=event.clientY;
      event.stopPropagation();
      if(through()){eyes.look(dx,dy);frame.dispatchEvent(new CustomEvent('board-pan',{bubbles:true}));}
      else panBy(dx,dy);
    },{capture:true,signal});
    const release=event=>{
      if(fingers.delete(event.pointerId)&&fingers.size===1){
        // The finger left over carries on sliding.
        const [[id,at]]=fingers;drag={id,...at};return;
      }
      if(drag?.id!==event.pointerId&&!(dragged&&!fingers.size))return;
      drag=null;if(dragged)onGestureEnd?.();
    };
    addEventListener('pointerup',release,{capture:true,signal});
    addEventListener('pointercancel',release,{capture:true,signal});
    // A drag must not also count as a click on the square where it ended.
    frame.addEventListener('click',event=>{
      if(dragged){event.preventDefault();event.stopPropagation();dragged=false;}
      else if(!mine(event.target)){
        if(petButton&&event.target===surface){
          petRay.setFromCamera(local(event.clientX,event.clientY),activeCamera());
          // Only an animal within reach is petted: otherwise the click is the walk it always was.
          if(askPet(animalUnder(petRay))){event.preventDefault();event.stopPropagation();return;}
        }
        onTap?.(event);
      }
    },{capture:true,signal});
    frame.addEventListener('contextmenu',event=>{if(dragged)event.preventDefault();},{signal});
    frame.addEventListener('wheel',event=>{
      if(event.target.closest?.('.dungeon-panel'))return;
      event.preventDefault();
      if(through()){eyes.zoom(Math.exp(Math.max(-180,Math.min(180,event.deltaY))*.001));return;}
      zoomAt(event.clientX,event.clientY,Math.exp(-Math.max(-180,Math.min(180,event.deltaY))*.002));
    },{passive:false,signal});

    const fit=()=>{if(frame.clientWidth&&frame.clientHeight){resize(frame.clientWidth,frame.clientHeight);settle();}};
    const observer=new ResizeObserver(fit);observer.observe(frame);fit();
    start((dt,t)=>{
      let right=0,up=0;
      for(const code of held){right+=panKeys[code][0];up+=panKeys[code][1];}
      if(right||up){const step=view.height*.8*dt/Math.hypot(right,up);panBy(right*step,up*step);}
      moveFigures(dt,t);
      eyes?.tick(dt);
      if(rodHand)holdRod();
      tickSceneEffects();
      // Panning by hand takes the camera back.
      if(drag||held.size)chase.id=null;else follow(dt);
      settle();
      const clear=!through()&&bridgeClickedThrough();
      if(planksButton.hidden===clear)planksButton.hidden=!clear;
      if(!clear&&planks)aimPlanks(false);
      if((floor.authored||floor.wilds)&&syncDecalWindow())draw();
      labels.place();
      if(petButton)placePet();
    });
    function placePet(){
      const hero=selected&&figures.get(selected);
      const free=hero&&current&&!current.round&&hero.actor.side==='party'&&(surface.ownsActor?.(selected)??true)&&!(through()&&eyes.expanded);
      // What it made of your hand is said over it for a moment; otherwise the offer to put one out.
      if(said&&performance.now()>said.until)said=null;
      const answer=said&&animalAt(said.herd,said.n);
      const near=!answer&&free?animalNear(Math.floor(hero.group.position.x),Math.floor(hero.group.position.z),PET_REACH):null;
      petTarget=near&&!near.held?near:null;
      const animal=answer??petTarget;
      if(animal)at3.set(animal.x,animal.y+.8,animal.z).project(activeCamera());
      const off=!animal||at3.z>1||Math.abs(at3.x)>.96||Math.abs(at3.y)>.94;
      if(petButton.hidden!==off)petButton.hidden=off;
      if(off)return;
      petButton.classList.toggle('said',Boolean(answer));
      const label=answer?said.text:'♥ Pet the '+animalName(animal.kind)+(matchMedia('(pointer: fine)').matches?' · F':'');
      if(petButton.textContent!==label)petButton.textContent=label;
      petButton.style.left=(at3.x+1)/2*100+'%';petButton.style.top=(1-at3.y)/2*100+'%';
    }
    document.addEventListener('wayfarer:pet',({detail:{herd,n,actorId,line}})=>{
      // Seen through your own eyes it stops a few paces off, where it can be looked at, and you turn to it.
      const mine=Boolean(line),close=mine&&through(),gap=close?1.7:.75,where=()=>figures.get(actorId)?.group.position;
      if(!frame.isConnected||!petAnimal(herd,n,where,gap))return;
      if(!mine)return;
      said={herd,n,text:line,until:performance.now()+3200};
      const animal=animalAt(herd,n),hero=where();
      if(close&&animal&&hero){
        const dx=animal.x-hero.x,dz=animal.z-hero.z,long=Math.hypot(dx,dz)||1;
        eyes.attend(hero.x+dx/long*gap,hero.z+dz/long*gap);
      }
    },{signal});

    let painter=null,current=null,sight=null,sceneryMarkers=null,plates=[];
    // Through the eyes and out of a fight, the mouse turns the head.
    const endMouseLook=eyes?offerMouseLook({frame,surface,
      allowed:()=>through()&&!eyes.expanded&&!current?.round,
      look:(dx,dy)=>{eyes.look(dx,dy);frame.dispatchEvent(new CustomEvent('board-pan',{bubbles:true}));},
      zoom:factor=>eyes.zoom(factor)}):null;
    let lockers=[],ownLocker=null;
    const murk=document.createElement('canvas');
    // In the dark, floor nobody can see goes black and floor seen only by darkvision stays murky.
    const shade=()=>{
      // A painted map dims its own surfaces, furniture and all.
      if(!sight||floor.painted)return;
      const {x,z,w,h}=decalWindow;
      // One dot a square, stretched over the floor in a single draw: thousands of fills stalled every step.
      murk.width=w;murk.height=h;
      const dots=murk.getContext('2d'),image=dots.createImageData(w,h);
      for(let row=z;row<z+h;row++)for(let column=x;column<x+w;column++){
        if(floor.grid[row][column]==='#')continue;
        // A drawn map is dungeon from wall to wall, so it keeps more of what is remembered or murky.
        const key=column+':'+row,depth=!sight.visible.has(key)?floor.authored?.52:.74:sight.dim?.has(key)?floor.authored?.1:.34:0;
        if(!depth)continue;
        image.data.set([3,4,12,Math.round(depth*255)],((row-z)*w+column-x)*4);
      }
      dots.putImageData(image,0,0);
      const ink=decal.getContext('2d');
      ink.save();ink.setTransform(1,0,0,1,0,0);ink.globalCompositeOperation='destination-over';
      ink.imageSmoothingEnabled=false;ink.drawImage(murk,0,0,decal.width,decal.height);
      ink.restore();
    };
    const draw=()=>{
      if(!painter||!frame.isConnected)return;
      const words=[];
      // The marks are painted at the scene's own grain, with lines to match.
      if(floor.authored||floor.wilds)syncDecalWindow();
      const {x,z,w,h}=decalWindow,scaleX=DOTS/space.width,scaleY=DOTS/space.height;
      painter(decal,{x:space.x(x)*scaleX,y:space.y(z)*scaleY,width:w*DOTS,height:h*DOTS,mapWidth:map.width*scaleX,mapHeight:map.height*scaleY,
        ratio:1,backgroundColor:'#000',decal:true,eyes:through(),terrain:Boolean(floor.authored),sceneryMarkers,liftLabel:word=>words.push({...word,x:space.column(word.x)*CELL,y:space.row(word.y)*CELL})});
      // Say what an unopened chest is and how to open it.
      for(const marker of current?.markers??[]){
        if(floor.authored)break;
        if(marker.type!=='treasure'||marker.drop||marker.looted||!areaShown(marker.x,marker.y))continue;
        const near=current.actors.some(actor=>actor.side==='party'&&actor.hp>0&&Math.max(Math.abs(actor.x-marker.x),Math.abs(actor.y-marker.y))<=1);
        const hint=near&&(delveLootBlock(current,map,marker)||'Click it to open.');
        const card=near&&marker.sealed?{title:marker.rolls+' rolls, each:',rows:chestChances(marker)}:null;
        words.push({text:hint?marker.name+' · '+hint:marker.name,color:'#ffd75e',up:card?0:.7,card,onlyInView:true,x:(marker.x+.5)*CELL,y:(marker.y+.5)*CELL});
      }
      // A plate is only a few dots across, so a painted dungeon names it: in full while only the DM knows.
      for(const trap of plates)if(areaShown(trap.x,trap.y))
        words.push({text:trap.unfound?'Hidden trap · '+trap.name:'Trap',color:'#ff9d8a',up:.35,x:(trap.x+.5)*CELL,y:(trap.y+.5)*CELL});
      // Point out the chosen character's chest; a tag on every one would bury them.
      const own=lockers.find(chest=>chest.id===ownLocker);
      if(own&&areaShown(own.x,own.y))words.push({text:'Your chest',color:'#ffd75e',up:.7,x:(own.x+.5)*CELL,y:(own.y+.5)*CELL});
      // Name the ways up, at their feet.
      for(const link of current?climbLinks(current):[]){
        if(!areaShown(link.x,link.y))continue;
        words.push({text:CLIMB_NAMES[link.kind],color:'#e8c98a',up:.5,x:(link.x+.5)*CELL,y:(link.y+.5)*CELL});
      }
      // Name each place still to be found, over its light. Once it is in view, its own things say what it is.
      if(current)for(const lead of openLeads(map,current))if(!areaShown(lead.x,lead.z))
        words.push({text:lead.name,color:'#bfe6ff',up:2.6,x:(lead.x+.5)*CELL,y:(lead.z+.5)*CELL});
      // Name what can be used or picked up, where it is.
      if((map.pixel?.fixtures||map.module==='Delve')&&current){
        for(const fixture of map.pixel.fixtures??[]){
          if(!areaShown(fixture.x,fixture.z))continue;
          // A guarded chest needs no name of its own: the chest and its keeper are both there to see.
          const name=fixture.kind==='stray'?!current.delveFixtures?.[fixture.id]?.taken&&PETS[fixture.pet].name
            :fixture.kind==='guide'?'Your scout':fixtureName(map,fixture.kind);
          if(!name)continue;
          const up={fountain:1.8,trader:1.75,guide:1.5,omen:2.3}[fixture.kind]??1.1;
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
        lockers=footlockers(battle,drawingMap);
        setFootlockers(lockers,options.openFootlocker);
        ownLocker=options.ownFootlocker;
        setBroken(battle.broken);
        setClimbs(battle);
        setBraziers(battle.lit,battle.kicked);
        setDrops(drawingMap.pixel?.fixtures||drawingMap.module==='Delve'?lootLying(battle,drawingMap).map(({id,x,y,onDeck})=>({id,x,z:y,onDeck})):[]);
        setLevers(battle.delveFixtures);
        setBeacons(openLeads(drawingMap,battle));
        setTrophies(trophyHeads(battle));
        sceneryMarkers=setTrapTiles(options.markers);
        plates=drawingMap.module==='custom'?(options.markers??[]).filter(marker=>marker.kind==='trap'&&marker.state==='revealed'):[];
        // A chest standing on the board needs no flat icon under it, which would show faintly through it.
        for(const marker of options.markers??[])if(hasChestModel(marker.id))sceneryMarkers.add(marker.id);
        const fog=options.fog;
        sight=fog&&(floor.authored||sceneLighting(battle,drawingMap).mode==='authored')?fog:null;
        // Down in the caves a soft light goes with each hero, so nobody walks blind.
        setCarried([...looseSpots(battle,drawingMap,options.visible),...floor.wilds?.underground?battle.actors
          .filter(actor=>actor.side==='party'&&(actor.sceneKey??drawingMap.key)===drawingMap.key&&Number.isInteger(actor.x))
          .map(actor=>({id:'walking:'+actor.id,x:actor.x,z:actor.y,color:0xffd9a8,power:7,reach:8})):[]]);
        // Walls stay down in front of what is in sight, and of anyone on the board.
        const stood=new Set(battle.actors.filter(actor=>(actor.sceneKey??drawingMap.key)===drawingMap.key&&Number.isInteger(actor.x)&&
          (!options.visible||options.visible.has(actor.id))).flatMap(actor=>actorCells(actor).map(cell=>cell.x+':'+cell.y)));
        setSeen((x,y)=>!fog||fog.visible.has(x+':'+y)||hasExplored(fog.memory,x,y),(x,y)=>!fog||fog.visible.has(x+':'+y)||stood.has(x+':'+y));
        setOccupants(stood);
        // Out in the vale: which bushes are bare, and whose float is on the water.
        if(floor.wilds){
          setForage(picked(battle));
          // Your own float is drawn by your rod; the rest are as the room has them.
          setFishingLines(fishingLines(battle).filter(line=>line.actorId!==angler));
          setBoats(boatList(battle),id=>figures.get(id)?.base??null);
          // Somebody with food in their bag can get near the wary ones.
          setBait(new Set(battle.actors.filter(actor=>actor.side==='party'&&Number.isInteger(actor.x)&&
            Object.entries(battle.story?.wilds?.bags?.[actor.id]??{}).some(([kind,count])=>kind!=='fish'&&count>0)).map(actor=>actor.x+':'+actor.y)));
        }
        if(floor.painted)setPaintedFog((x,y)=>!sight||sight.visible.has(x+':'+y)?1:hasExplored(sight.memory,x,y)?.3:0);
        if(floor.painted)setPaintedSeats(battle.actors.filter(actor=>(actor.sceneKey??drawingMap.key)===drawingMap.key&&Number.isInteger(actor.x))
          .map(actor=>[actor.x+.5,actor.y+.5]));
        // The candle hall's candles are drawn only while they still float.
        if(floor.authored)setFixtures(sceneFixtures(drawingMap).filter(light=>light.kind!=='candles'||!battle.flags?.wdmm_candles_dispelled));
        // Pets at heel, and any creature waiting to be won over, are drawn beside the rest but are not creatures.
        const pets=petFigures(battle,drawingMap,petMemory).filter(pet=>pet.stray
          ? !fog||fog.visible.has(pet.x+':'+pet.y)
          : !options.visible||options.visible.has(pet.id.slice('petfollow:'.length)));
        // The creature a DM is about to set down is drawn with them, see-through.
        const extra=options.placement?.figure?[...pets,options.placement.figure]:pets;
        syncFigures({map:drawingMap,battle:extra.length?{...battle,actors:[...battle.actors,...extra]}:battle,
          options:options.visible&&extra.length?{...options,visible:new Set([...options.visible,...extra.map(figure=>figure.id)])}:options});
        airState={battle,key:drawingMap.key,won:delveWon(battle,drawingMap)};
        breathe();
        extras.watch(battle);
      },
      paint(next){painter=next;draw();},
      repaint:draw,
      control(action,token){
        if(through()){
          if(action==='in'||action==='out')eyes.zoom(action==='in'?.85:1.18);
          return;
        }
        if(action==='in')view.zoom=clampZoom(view.zoom*1.25);
        if(action==='out')view.zoom=clampZoom(view.zoom/1.25);
        if(action==='fit'){
          view.zoom=MIN_ZOOM;
          if(!floor.authored&&!floor.wilds)view.target.set(floor.cols/2,0,floor.rows/2);
        }
        if(action==='token'&&token)centerOn(token);
      },
      pan(dx,dy){
        if(through())eyes.look(-dx*60,-dy*40);
        else panBy(-dx*view.width/5,-dy*view.height/5);
      },
      reveal({x,y}){
        if(through())return;
        placeCamera();
        const at=point(x*map.width,y*map.height),bounds=surface.getBoundingClientRect(),edge=60;
        const inside={x:Math.max(bounds.left+edge,Math.min(bounds.right-edge,at.x)),y:Math.max(bounds.top+edge,Math.min(bounds.bottom-edge,at.y))};
        panBy(inside.x-at.x,inside.y-at.y);
      },
      destroy(){
        listeners.abort();observer.disconnect();stop();labels.destroy();panel.remove();
        stopSettings();clearSceneEffects();delete surface.pixelEffects;setVeil(null);delete surface.veil;
        delete surface.boardProjection;delete surface.pixelView;delete surface.walkHeading;delete surface.walkVector;delete surface.switchView;
        delete surface.angle;delete surface.lookOut;delete surface.lookBack;delete surface.skyClock;
        rodHand?.destroy();
        endMouseLook?.();
        eyes?.destroy();
        skyWindow?.remove();setSkyWindow(null);
        aimPlanks(false);planksButton.remove();
        frame.classList.remove('iso-board','iso-pixel');
        renderer.domElement.remove();
      },
    };
  };
}
