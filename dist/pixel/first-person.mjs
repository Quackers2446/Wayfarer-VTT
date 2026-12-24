// The first-person view of a pixel floor: whose eyes, where they look, what a click lands on, and the
// little map and edge arrows that say what is behind you. Nothing here decides anything: walking,
// fighting and opening still go through the game, which is told the same squares as on the board.
import {CELL,areaShown,castSolid,ceilingAt,doors,footing,lens,setFirstPerson,shutDoorways,view} from './scene.mjs';
import {figureUnder,figures} from './figures.mjs';
import {chooseFirstPerson,firstPersonChosen} from './eyes-choice.mjs';
import {QUARTER,bearing,forward,lineClear,openFacing,turnedStep,walkEye} from './eyes-math.mjs';
import {figureScale} from '../actor-space.mjs';
import {altitudeOf} from '../elevation.mjs';

/** How far off a name can be read, in squares. */
const NAMES=10;
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

// Kept outside any one board: the game rebuilds its screen often, and the eyes must not blink.
const memory={yaw:0,pitch:-.06,fov:64,floor:null,self:null,fighting:false,eye:null,x:0,y:0,z:0};
const element=(parent,tag,className,text='')=>{const made=document.createElement(tag);made.className=className;made.textContent=text;parent.append(made);return made;};

/** `battle` and `selected` say how the fight stands now; `changed` hears the view being switched. */
export function createEyes({floor,frame,battle,selected,changed}){
  const hud=element(frame,'div','eyes-hud');
  const map=element(hud,'canvas','eyes-map');map.width=map.height=176;map.setAttribute('aria-label','Map of what your party has seen');
  const help=element(hud,'p','eyes-help','Drag to look · W A S D walk · Q E turn · click to act · V map view');
  const arrows=element(hud,'div','eyes-arrows');
  let drawnAt=0,arrowsShown='';

  function apply(){
    const on=setFirstPerson(firstPersonChosen());
    frame.classList.toggle('eyes',on);
    map.hidden=help.hidden=arrows.hidden=!on;
    return on;
  }

  /** The character you are playing: the chosen one, else whose turn it is, else whoever is up. */
  function whose(){
    const party=[...figures.values()].filter(figure=>figure.actor.side==='party');
    const find=id=>id&&party.find(figure=>figure.id===id);
    const fight=battle(),acting=fight?.round?fight.actingActorId??fight.order?.[fight.turn]:null;
    return find(selected())||find(acting)||find(memory.self)||party.find(figure=>!figure.down)||party[0];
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
    memory.eye=walkEye(fresh||other||!lens.self||reducedMotion?.matches?null:memory.eye,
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
    const ground=footing(x,z)+(actor?Math.min(1.4,Math.max(0,altitudeOf(actor))/15):0);
    const eye=Math.min(ground+tall,ceilingAt(x,z)-.25);
    memory.y=snap?eye:memory.y+(eye-memory.y)*Math.min(1,dt*10);
    // Set a little back in the square, so a neighbour is not pressed against the glass. Not where the
    // ground behind stands higher: the eyes would be inside the rock.
    const ahead=forward(lens.yaw),back=footing(x-ahead.x*.6,z-ahead.z*.6)>ground+.3?0:.32;
    Object.assign(lens,{x:x-ahead.x*back,z:z-ahead.z*back,y:memory.y,pitch:memory.pitch,fov:memory.fov});
    memory.x=x;memory.z=z;
  }

  /** Half the width of the view, as an angle. */
  const reach=()=>Math.atan(Math.tan(lens.fov*Math.PI/360)*view.width/view.height);

  function drawMap(){
    const ink=map.getContext('2d'),dot=8,size=map.width,half=size/2;
    const at=(value,middle)=>Math.round(half+(value-middle)*dot);
    ink.clearRect(0,0,size,size);
    const seen=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#'&&areaShown(x,z);
    for(let z=Math.floor(memory.z-12);z<memory.z+12;z++)for(let x=Math.floor(memory.x-12);x<memory.x+12;x++){
      const open=seen(x,z),edge=!open&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>seen(x+dx,z+dz));
      if(!open&&!edge)continue;
      // Raised ground is paler the higher it stands.
      const high=Math.round(Math.min(2.5,footing(x+.5,z+.5))*26);
      ink.fillStyle=edge?'#9a8f9f':floor.grid[z][x]==='~'?'#1b3448':'rgb('+(74+high)+','+(65+high)+','+(82+high)+')';
      ink.fillRect(at(x,memory.x),at(z,memory.z),dot,dot);
    }
    ink.fillStyle='#ff9d3c';
    for(const {x1,y1,x2,y2,id} of shutDoorways()){
      if(!doors.find(door=>door.id===id)?.group.visible)continue;
      ink.fillRect(at(x1,memory.x)-2,at(y1,memory.z)-2,(x2-x1)*dot+4,(y2-y1)*dot+4);
    }
    const looted=new Set((battle()?.markers??[]).filter(marker=>marker.looted).map(marker=>marker.id));
    ink.fillStyle='#ffd75e';
    for(const chest of floor.chests)if(areaShown(chest.x,chest.z)&&!looted.has(chest.id))ink.fillRect(at(chest.x,memory.x)+2,at(chest.z,memory.z)+2,4,4);
    for(const figure of figures.values()){
      if(figure.id===lens.self||figure.defeated&&figure.actor.side!=='party')continue;
      ink.fillStyle={party:'#6fb4ff',neutral:'#e8c06a'}[figure.actor.side]??'#ff5a46';
      ink.beginPath();ink.arc(at(figure.group.position.x,memory.x),at(figure.group.position.z,memory.z),3.4,0,Math.PI*2);ink.fill();
    }
    // Which way you face.
    ink.save();ink.translate(half,half);ink.rotate(lens.yaw);
    ink.fillStyle='#fff7dc';ink.strokeStyle='#000';ink.lineWidth=1.5;
    ink.beginPath();ink.moveTo(0,-8);ink.lineTo(5.5,6);ink.lineTo(0,3);ink.lineTo(-5.5,6);ink.closePath();ink.fill();ink.stroke();
    ink.restore();
    ink.fillStyle='#cfc4a8';ink.font='10px serif';ink.textAlign='center';ink.fillText('N',half,11);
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

  const eyes={
    get on(){return lens.first;},
    element:hud,apply,
    toggle(){chooseFirstPerson(!lens.first);const on=apply();lens.self=null;if(on)place(0);changed(on);},
    tick(dt,now=performance.now()){
      if(!lens.first)return;
      place(dt);
      if(now-drawnAt<90)return;
      drawnAt=now;drawMap();drawArrows();
    },
    look(dx,dy){
      // Drag the world, as on the board.
      memory.yaw=lens.yaw=lens.yaw-dx*.0052;
      memory.pitch=lens.pitch=clamp(memory.pitch+dy*.0042,-.75,.55);
    },
    turn(direction){memory.yaw=(Math.round(memory.yaw/QUARTER)+direction)*QUARTER;},
    zoom(factor){memory.fov=clamp(memory.fov*factor,44,86);},
    /** A walk as seen by the walker, as a walk on the grid. */
    step:direction=>turnedStep(direction,memory.yaw),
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
        if(!solid||Math.hypot(x-lens.x,z-lens.z)<solid.distance+.8)return {x,z};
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
    destroy(){hud.remove();frame.classList.remove('eyes');},
  };
  apply();
  return eyes;
}
