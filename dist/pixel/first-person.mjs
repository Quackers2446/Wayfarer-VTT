// The first-person view of a pixel floor: whose eyes, where they look, what a click lands on, and the
// little map and edge arrows that say what is behind you. Nothing here decides anything: walking,
// fighting and opening still go through the game, which is told the same squares as on the board.
import {CELL,areaShown,castSolid,ceilingAt,doors,footing,lens,setFirstPerson,shutDoorways,rockRoof,underSky,view} from './scene.mjs';
import {figureUnder,figures} from './figures.mjs';
import {chooseFirstPerson,firstPersonChosen} from './eyes-choice.mjs';
import {QUARTER,bearing,forward,lineClear,openFacing,turnedStep,turnedWalk,walkEye} from './eyes-math.mjs';
import {figureScale} from '../actor-space.mjs';
import {altitudeOf} from '../elevation.mjs';
import {FOOT} from './relief.mjs';
import {subscribeActionEvents} from '../action-events.mjs';
import {paintMinimap,sheetSize} from './minimap.mjs';

/** A jump seen from inside: how long it lasts and how high the eyes go, in squares. */
const HOP_MS=420,HOP_HIGH=.4;
/** How long before landing the next jump may be asked for. */
const HOP_EARLY=150;
/** How far off a name can be read, in squares. */
const NAMES=10;
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

// Kept outside any one board: the game rebuilds its screen often, and the eyes must not blink.
const memory={yaw:0,pitch:-.06,fov:64,floor:null,self:null,fighting:false,eye:null,x:0,y:0,z:0,big:false,visit:false,who:null,lift:0};
const element=(parent,tag,className,text='')=>{const made=document.createElement(tag);made.className=className;made.textContent=text;parent.append(made);return made;};

/** `battle` and `selected` say how the fight stands now; `changed` hears the view being switched. */
export function createEyes({floor,frame,battle,selected,changed,mine=()=>true}){
  const hud=element(frame,'div','eyes-hud');
  const map=element(hud,'canvas','eyes-map');map.width=map.height=208;map.tabIndex=0;map.setAttribute('role','button');
  const close=element(hud,'button','eyes-map-close','✕');close.type='button';close.setAttribute('aria-label','Close the big map');
  const help=element(hud,'p','eyes-help','Mouse or drag to look · W A S D walk · Q E turn · Space jump (hold to fly) · click to act · F use · C sheet · J journal · Enter chat · M map · V board view');
  const arrows=element(hud,'div','eyes-arrows');
  let drawnAt=0,arrowsShown='',mapSide=208,mapTall=208,mapRatio=1;

  function apply(){
    // A visit is a look around from where you stand, without changing how you like to play.
    const on=setFirstPerson(memory.visit||firstPersonChosen());
    frame.classList.toggle('eyes',on);
    map.hidden=help.hidden=arrows.hidden=!on||memory.visit;
    if(!on)memory.big=false;
    size();
    return on;
  }

  /** The little map in the corner, or the whole of what has been seen across the middle of the screen. */
  function size(){
    const big=memory.big&&!map.hidden;
    map.classList.toggle('big',big);
    const [wide,high]=big?sheetSize(floor,Math.min(hud.clientWidth-24,900),hud.clientHeight-24):[0,0];
    map.style.width=big?wide+'px':'';map.style.height=big?high+'px':'';
    if(big){hud.style.setProperty('--map-width',wide+'px');hud.style.setProperty('--map-height',high+'px');}
    const side=big?wide:map.clientWidth||208,tall=big?high:side,ratio=Math.min(2,globalThis.devicePixelRatio||1);
    mapSide=side;mapTall=tall;mapRatio=ratio;
    // Drawn at the screen's own sharpness, so the names can be read.
    if(map.width!==Math.round(side*ratio)||map.height!==Math.round(tall*ratio)){map.width=Math.round(side*ratio);map.height=Math.round(tall*ratio);}
    close.hidden=!big;
    const label=big?'Close the big map (M)':'Open the big map (M)';
    if(map.title!==label){map.title=label;map.setAttribute('aria-label','Map of what your party has seen. '+label);}
  }
  function expand(next=!memory.big){
    if(!lens.first||memory.big===Boolean(next))return;
    memory.big=Boolean(next);size();drawMap();
  }
  map.addEventListener('click',()=>expand());
  map.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();expand();}});
  close.addEventListener('click',()=>expand(false));

  /** The character you are playing: the chosen one, else whose turn it is, else whoever is up. In a shared
   *  room these are your own; another player's eyes only when you have nobody of your own to look through. */
  function whose(){
    const party=[...figures.values()].filter(figure=>figure.actor.side==='party');
    const own=party.filter(figure=>mine(figure.id)),held=own.length?own:party;
    const find=id=>id&&held.find(figure=>figure.id===id);
    if(memory.visit&&find(memory.who))return find(memory.who);
    const fight=battle(),acting=fight?.round?fight.actingActorId??fight.order?.[fight.turn]:null;
    return find(selected())||find(acting)||find(memory.self)||held.find(figure=>!figure.down)||held[0];
  }

  /** Taking over a character's eyes: toward the nearest foe they can see, else away from any wall close ahead. */
  function face(x,z){
    let near=null,reachOf=Infinity;
    if(battle()?.round)for(const figure of figures.values()){
      if(figure.actor.side!=='hostile'||figure.defeated)continue;
      const to=figure.group.position,far=Math.hypot(to.x-x,to.z-z);
      if(far<reachOf&&lineClear(floor.grid,{x,z},to,shutDoorways())){near=to;reachOf=far;}
    }
    if(near)return Math.atan2(near.x-x,-(near.z-z));
    const ahead=forward(memory.yaw);
    const walled=[1,2].some(far=>(floor.grid[Math.floor(z+ahead.z*far)]?.[Math.floor(x+ahead.x*far)]??'#')==='#');
    return walled?openFacing(floor.grid,Math.floor(x),Math.floor(z)):memory.yaw;
  }

  function place(dt){
    const figure=whose(),start=floor.start[0]??[floor.cols/2,floor.rows/2];
    const actor=figure?.actor,span=figure?.group.scale.x??1;
    const at=figure?.group.position??{x:start[0]+.5,z:start[1]+.5};
    const fresh=memory.floor!==floor.id,other=figure?.id!==memory.self;
    // Walked freely by hand, the eyes go exactly where the body is, with no squares to pace between.
    memory.eye=walkEye(fresh||other||!lens.self||figure?.free||reducedMotion?.matches?null:memory.eye,
      actor?{x:actor.x+span/2,z:actor.y+span/2}:{x:at.x,z:at.z},at,dt);
    const {x,z}=memory.eye;
    if(fresh){memory.floor=floor.id;memory.yaw=lens.yaw=openFacing(floor.grid,Math.floor(x),Math.floor(z));}
    const snap=fresh||reducedMotion?.matches||!lens.self;
    // A new pair of eyes, or the first blow of a fight, is worth turning for.
    const round=Boolean(battle()?.round);
    if(figure&&(figure.id!==memory.self||round&&!memory.fighting))memory.yaw=face(x,z);
    memory.fighting=round;
    lens.self=memory.self=figure?.id??null;
    const off=Math.atan2(Math.sin(memory.yaw-lens.yaw),Math.cos(memory.yaw-lens.yaw));
    lens.yaw+=snap?off:off*Math.min(1,dt*14);
    // Eye height goes by size; the fallen see from the floor. No head bob: the walking hop is left out.
    const tall=figure?.down?.2:Math.min(1.45,.84*(actor?figureScale(actor):1)*span);
    // Climbing on a held key, the eyes follow the key, a step ahead of what has been saved.
    const aloft=memory.soar??(actor?altitudeOf(actor):0),ground=footing(x,z)+aloft*FOOT;
    // Up in the air you may rise past a room's lid and see over its walls.
    const roofed=!underSky()&&(rockRoof()||!aloft);
    // A look from a high place may be taken from a little higher still, clear of what crowds it.
    const eye=memory.visit&&memory.lift?ground+tall+memory.lift:Math.min(ground+tall,roofed?ceilingAt(x,z)-.25:Infinity);
    memory.y=snap||memory.soar!=null?eye:memory.y+(eye-memory.y)*Math.min(1,dt*10);
    // Set a little back in the square, so a neighbour is not pressed against the glass. Not where the
    // ground behind stands higher: the eyes would be inside the rock.
    const ahead=forward(lens.yaw),back=footing(x-ahead.x*.6,z-ahead.z*.6)>ground+.3?0:.32;
    const air=memory.hop?(performance.now()-memory.hop)/memory.hopFor:1;
    // A jump asked for just before landing goes off as the feet touch.
    if(air>=1){memory.hop=memory.again?performance.now():0;memory.hopFor=HOP_MS;memory.again=false;}
    const high=memory.y+(air<1?4*HOP_HIGH*air*(1-air):0);
    Object.assign(lens,{x:x-ahead.x*back,z:z-ahead.z*back,y:!roofed||air>=1?high:Math.min(high,ceilingAt(x,z)-.12),pitch:memory.pitch,fov:memory.fov});
    memory.x=x;memory.z=z;
  }

  /** Half the width of the view, as an angle. */
  const reach=()=>Math.atan(Math.tan(lens.fov*Math.PI/360)*view.width/view.height);

  function drawMap(){
    size();
    const seen=(x,z)=>areaShown(x,z);
    const others=[...figures.values()].filter(figure=>figure.id!==lens.self&&!figure.actor.decor&&!(figure.defeated&&figure.actor.side!=='party'))
      .map(figure=>({x:figure.group.position.x,z:figure.group.position.z,side:figure.actor.side,name:figure.actor.name,shown:figure.group.visible}));
    paintMinimap(map,{floor,battle:battle(),big:memory.big,side:mapSide,tall:mapTall,ratio:mapRatio,figures:others,seen,
      me:{x:memory.x,z:memory.z,yaw:lens.yaw,fov:lens.fov},
      doors:shutDoorways().filter(({id})=>doors.find(door=>door.id===id)?.group.visible)});
  }

  /** Name the foes you are not looking at, on the side to turn to. */
  function drawArrows(){
    const sides={left:[],right:[]};
    for(const figure of figures.values()){
      if(figure.actor.side!=='hostile'||figure.defeated)continue;
      const {x,z}=figure.group.position,turn=bearing({x:lens.x,z:lens.z},{x,z},lens.yaw);
      if(Math.abs(turn)<reach()-.08)continue;
      const feet=Math.round(Math.max(Math.abs(x-memory.x),Math.abs(z-memory.z)))*5;
      if(feet<=60)sides[turn<0?'left':'right'].push([feet,figure.actor.name]);
    }
    const words=Object.entries(sides).map(([side,list])=>[side,list.sort((a,b)=>a[0]-b[0]).slice(0,4)
      .map(([feet,name])=>(side==='left'?'◀ ':'')+name+' · '+feet+' ft'+(side==='right'?' ▶':''))]);
    const stamp=JSON.stringify(words);
    if(stamp===arrowsShown)return;
    arrowsShown=stamp;arrows.replaceChildren();
    for(const [side,list] of words){
      const column=element(arrows,'div','eyes-'+side);
      for(const text of list)element(column,'span','',text);
    }
  }

  /** A foe striking from outside the view is worth turning to see; a drag afterwards is yours to keep. */
  const unwatch=subscribeActionEvents((event,phase)=>{
    if(phase!=='start'||!lens.first||event.side!=='hostile'||event.visible===false||!['attack','spell'].includes(event.kind))return;
    const figure=figures.get(event.actor),to=figure?.group.position??{x:event.x+.5,z:event.y+.5},from={x:memory.x,z:memory.z};
    if(!lineClear(floor.grid,from,to,shutDoorways())||Math.abs(bearing({x:lens.x,z:lens.z},to,memory.yaw))<reach()-.12)return;
    memory.yaw=Math.atan2(to.x-from.x,-(to.z-from.z));
  });

  const eyes={
    get on(){return lens.first;},
    element:hud,apply,
    expand,
    get expanded(){return lens.first&&memory.big;},
    lookOut(yaw,pitch,actorId,lift=0){
      memory.visit=true;memory.who=actorId;memory.lift=lift;memory.self=null;apply();lens.self=null;place(0);
      memory.yaw=lens.yaw=yaw;memory.pitch=lens.pitch=pitch;changed(lens.first);
    },
    lookBack(){
      if(!memory.visit)return;
      memory.visit=false;memory.pitch=-.06;lens.self=null;const on=apply();if(on)place(0);changed(on,'back');
    },
    get visiting(){return memory.visit;},
    toggle(){if(memory.visit)return this.lookBack();chooseFirstPerson(!lens.first);const on=apply();lens.self=null;if(on)place(0);changed(on);},
    tick(dt,now=performance.now()){
      if(!lens.first)return;
      place(dt);
      if(now-drawnAt<90)return;
      drawnAt=now;drawMap();drawArrows();
    },
    look(dx,dy){
      // Drag the world, as on the board.
      memory.yaw=lens.yaw=lens.yaw-dx*.0052;
      // Under a high roof there is more above to look at.
      memory.pitch=lens.pitch=clamp(memory.pitch+dy*.0042,-.75,ceilingAt(lens.x,lens.z)>5?1:.55);
    },
    turn(direction){memory.yaw=(Math.round(memory.yaw/QUARTER)+direction)*QUARTER;},
    /** Turn to watch a spot on the floor, such as a float out on the water. */
    attend(x,z){
      const dx=x-memory.x,dz=z-memory.z;
      memory.yaw=Math.atan2(dx,-dz);
      memory.pitch=clamp(-Math.atan2(memory.y,Math.hypot(dx,dz))*.7,-.6,.05);
    },
    zoom(factor){memory.fov=clamp(memory.fov*factor,44,86);},
    /** Leave the ground for `ms`; how long until the feet are down, or 0 if nothing came of it (already
     *  well off it, or motion turned down). */
    hop(ms=HOP_MS){
      if(!lens.first||reducedMotion?.matches)return 0;
      if(!memory.hop){memory.hop=performance.now();memory.hopFor=ms;return ms;}
      const left=memory.hop+memory.hopFor-performance.now();
      if(memory.again||left>HOP_EARLY)return 0;
      memory.again=true;return left+HOP_MS;
    },
    /** How high the eyes are held in feet while climbing by hand; null to go by the rules again. */
    soar(feet){memory.soar=feet;},
    /** A walk as seen by the walker, as a walk on the grid. */
    step:direction=>turnedStep(direction,memory.yaw),
    heading:direction=>turnedWalk(direction,memory.yaw),
    /** How many screen pixels a square covers a few paces off: the size to draw effects at. */
    scale:()=>view.height/(2*Math.tan(lens.fov*Math.PI/360)*3),
    /** Whether something at a spot should go without its name: behind you, far off, or out of sight. */
    hides(x,z){
      const to={x,z},from={x:lens.x,z:lens.z};
      return Math.hypot(x-lens.x,z-lens.z)>NAMES||Math.abs(bearing(from,to,lens.yaw))>reach()||!lineClear(floor.grid,from,to,shutDoorways());
    },
    /** The spot, in squares, that a ray from the eyes means; nothing for empty dark. */
    pick(raycaster){
      const solid=castSolid(raycaster),figure=figureUnder(raycaster);
      if(figure){
        const x=figure.x/CELL,z=figure.y/CELL;
        // A figure is only picked if no wall stands well in front of it.
        if(!solid||Math.hypot(x-lens.x,z-lens.z)<solid.distance+.8)return {x,z,actor:figure.actor};
      }
      if(!solid||solid.object.userData.ceiling)return null;
      for(const door of doors){
        if(!door.group.visible||door.open)continue;
        for(let node=solid.object;node;node=node.parent)if(node===door.group)return door.edge;
      }
      // Just inside what was struck: a wall's face belongs to the square behind it.
      const at=solid.point.clone().addScaledVector(raycaster.ray.direction,.04);
      return {x:at.x,z:at.z};
    },
    destroy(){unwatch();hud.remove();frame.classList.remove('eyes');},
  };
  apply();
  return eyes;
}
