// The builder's 2.5D view: the game's own renderer, showing the drawing just as players will see it,
// with the builder's marks laid on the floor. The renderer is shared with the play board, so it is
// borrowed on the way in and handed back on the way out.
import * as scene from './pixel/scene.mjs';
import {clearFigures,moveFigures,syncFigures} from './pixel/figures.mjs';
import {monsterTile} from './pixel/monster-tiles.mjs';
import {releasePixelBoard} from './pixel/view.mjs';
import {CHEST_GRADES,PROPS,TRAPS,dungeonFloor,isFloor,newDungeon,setFloor,startSquare} from './custom-dungeon.mjs';

const {THREE,art,view,lens,camera,renderer}=scene;
const clamp=THREE.MathUtils.clamp;
const statName=name=>name.replace(/ \([^)]*\)$/,'');

const thumbs=new Map();
/** How many squares across each piece's picture takes in, and how high up it is centred. */
const FRAMING={wyrm:[3,.6],elder:[3.6,.8],pillar:[2.2,.9],obelisk:[2.6,1.1],nest:[2.4,.4],fountain:[2,.5],shrine:[2,.6]};

/** A picture of each piece of furniture, taken from the renderer itself: one floor, photographed once. */
export async function propThumbnails(stale=()=>false){
  if(thumbs.size)return thumbs;
  await releasePixelBoard();
  if(stale())return null;
  const across=5,apart=3,kinds=PROPS.map(([kind])=>kind);
  const pictured=kinds.length+CHEST_GRADES.length;
  const sheet=newDungeon(across*apart+4,Math.ceil(pictured/across)*apart+4);
  for(let z=1;z<sheet.rows-1;z++)for(let x=1;x<sheet.cols-1;x++)setFloor(sheet,x,z,true);
  const spot=i=>({x:3+i%across*apart,z:3+Math.floor(i/across)*apart});
  kinds.forEach((kind,i)=>sheet.props.push({kind,...spot(i),mark:'.'}));
  CHEST_GRADES.forEach(([grade],i)=>sheet.chests.push({grade,...spot(kinds.length+i)}));
  clearFigures();
  await scene.build(dungeonFloor(sheet));
  if(stale())return release();
  scene.setSeen(()=>true);
  const size=900;
  scene.resize(size,size);
  view.target.set(sheet.cols/2,0,sheet.rows/2);view.zoom=.7;
  await new Promise(done=>{
    let frames=0;
    scene.start(()=>{
      if(stale()){scene.stop();return done();}
      if(++frames!==4)return;
      // Straight after the frame is drawn, while the canvas still holds it.
      queueMicrotask(()=>{
        const source=renderer.domElement,dots=scene.pixelsPerUnit()*source.width/size;
        [...sheet.props,...sheet.chests.map(chest=>({...chest,kind:'chest-'+chest.grade}))].forEach(({kind,x,z})=>{
          const [wide,up]=FRAMING[kind]??[1.7,.35],at=new THREE.Vector3(x+.5,up,z+.5).project(camera),side=wide*dots;
          const picture=document.createElement('canvas');picture.width=picture.height=Math.round(side);
          picture.getContext('2d').drawImage(source,(at.x+1)/2*source.width-side/2,(1-at.y)/2*source.height-side/2,side,side,0,0,picture.width,picture.height);
          thumbs.set(kind,picture.toDataURL());
        });
        scene.stop();done();
      });
    });
  });
  return thumbs.size?thumbs:null;
}

/** Hand the renderer back, with nothing of the builder's left on it. */
export function release(){
  clearFigures();scene.releaseFloor();
  return null;
}

const faces=new Map();
/** A creature's sprite as the board draws it. Needs the art a first floor build loads. */
export function creatureThumb(name){
  if(faces.has(name))return faces.get(name);
  const actor={name,statName:statName(name),side:'hostile'},tile=monsterTile(actor);
  const base=tile&&art.availableSprite(tile)?tile:art.spriteFor(actor);
  if(!base||!art.availableSprite(base))return null;
  const frame=art.frame(base,false,0),{w,h}=art.size(frame);
  const whole=document.createElement('canvas');whole.width=w;whole.height=h;
  const ink=whole.getContext('2d',{willReadFrequently:true});
  art.tile(ink,frame,0,0);
  // Cut to what is drawn, so a small creature is not a speck in the middle of an empty tile.
  const {data}=ink.getImageData(0,0,w,h);
  let left=w,top=h,right=0,bottom=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>40){
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x+1);bottom=Math.max(bottom,y+1);
  }
  const side=Math.max(right-left,bottom-top,1);
  const picture=document.createElement('canvas');picture.width=picture.height=side;
  // Stood on the bottom edge, as they stand on the floor.
  if(right>left)picture.getContext('2d').drawImage(whole,left,top,right-left,bottom-top,Math.floor((side-(right-left))/2),side-(bottom-top),right-left,bottom-top);
  const url=picture.toDataURL();
  faces.set(name,url);
  return url;
}

/**
 * Put the view in `host`. `overlay(context, squareSize)` draws the builder's marks on the floor and
 * `held` is the set of keys down, for panning and walking.
 */
export async function createIsoView(host,{overlay,held}){
  await releasePixelBoard();
  const canvas=renderer.domElement;
  const raycaster=new THREE.Raycaster(),ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  let floor=null,dungeon=null,wanted=null,building=false,timer=0,builtAt=0,cost=0,alive=true,walking=null;
  const size=()=>{if(alive&&host.clientWidth&&host.clientHeight)scene.resize(host.clientWidth,host.clientHeight);};
  const observer=new ResizeObserver(size);
  canvas.classList.add('dbx-canvas');
  // Brighter than the table while building, so bare rooms can be worked in. Walking through shows the real light.
  const exposure=renderer.toneMappingExposure;
  renderer.toneMappingExposure=exposure*1.6;

  const viewpoint=()=>({x:view.target.x,z:view.target.z,zoom:view.zoom,azimuth:view.goal});
  function restore({x,z,zoom,azimuth}){view.target.set(x,0,z);view.zoom=zoom;view.azimuth=view.goal=azimuth;}

  /** Show the whole of what has been drawn; an empty map opens on its middle. */
  function fit(){
    if(!dungeon)return;
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
    for(let z=0;z<dungeon.rows;z++)for(let x=0;x<dungeon.cols;x++)if(isFloor(dungeon,x,z)){
      x0=Math.min(x0,x);z0=Math.min(z0,z);x1=Math.max(x1,x+1);z1=Math.max(z1,z+1);
    }
    // Nothing dug yet: the whole sheet, so its edges show.
    if(!Number.isFinite(x0)){x0=0;z0=0;x1=dungeon.cols;z1=dungeon.rows;}
    const sin=Math.abs(Math.sin(view.goal)),cos=Math.abs(Math.cos(view.goal)),w=x1-x0,d=z1-z0;
    const wide=w*cos+d*sin,tall=(w*sin+d*cos)*Math.sin(scene.ELEVATION);
    view.zoom=clamp(Math.min(view.span*view.width/view.height/(wide+3),view.span/(tall+4)),.15,1.8);
    view.target.set((x0+x1)/2,0,(z0+z1)/2);
  }

  function standCreatures(){
    clearFigures();
    const actors=(dungeon.monsters??[]).map((monster,i)=>({id:'placed-'+i,name:monster.name,statName:statName(monster.name),
      side:monster.side,x:monster.x,y:monster.z,hp:1,maxHp:1,size:monster.size}));
    syncFigures({map:{cols:dungeon.cols,rows:dungeon.rows},battle:{actors},options:{tokenImages:new Map()}});
  }

  /** The plates, drawn as the board draws one that has been found. */
  const layTraps=()=>scene.setTrapTiles((walking?[]:dungeon.traps??[]).map(({x,z,kind})=>({id:'laid-'+x+'-'+z+'-'+kind,type:'trap',
    name:(TRAPS.find(trap=>trap.id===kind)??TRAPS[0]).name,x,y:z,state:'revealed'})));

  function repaint(){
    if(!floor||!alive)return;
    const context=scene.decal.getContext('2d');
    context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,scene.decal.width,scene.decal.height);
    if(!walking)overlay(context,scene.decal.width/floor.cols);
    scene.decalChanged();
  }

  async function rebuild(){
    timer=0;
    if(building)return;
    building=true;
    while(wanted&&alive){
      const next=wanted;wanted=null;
      const keep=floor&&!next.reframe?viewpoint():null,began=performance.now(),made=dungeonFloor(next.dungeon);
      await scene.build(made);
      if(!alive)break;
      floor=made;dungeon=next.dungeon;
      scene.setSeen(()=>true);scene.setDoors([]);layTraps();
      if(keep)restore(keep);else{view.azimuth=view.goal=Math.PI/4;fit();}
      standCreatures();repaint();
      builtAt=performance.now();cost=builtAt-began;
    }
    building=false;
  }

  /** Stand the drawing up again. While a stroke is going on, no faster than the last build allows. */
  function show(next,{reframe=false,soon=false}={}){
    wanted={dungeon:next,reframe:reframe||Boolean(wanted?.reframe)};
    if(soon){
      if(!timer)timer=setTimeout(rebuild,Math.max(0,builtAt+Math.max(90,cost*1.8)-performance.now()));
      return Promise.resolve();
    }
    clearTimeout(timer);
    return rebuild();
  }

  function aim(clientX,clientY){
    const box=canvas.getBoundingClientRect();
    raycaster.setFromCamera({x:(clientX-box.left)/box.width*2-1,y:1-(clientY-box.top)/box.height*2},camera);
  }
  const onGround=()=>raycaster.ray.intersectPlane(ground,new THREE.Vector3());
  function pick(clientX,clientY){
    if(!floor)return null;
    aim(clientX,clientY);
    const hit=scene.pickSurface(raycaster)??onGround();
    return hit&&{x:Math.floor(hit.x),z:Math.floor(hit.z)};
  }

  function bound(){
    view.target.x=clamp(view.target.x,0,dungeon.cols);view.target.z=clamp(view.target.z,0,dungeon.rows);
  }
  function zoomAt(factor,clientX,clientY){
    if(!floor)return;
    aim(clientX,clientY);const before=onGround();
    view.zoom=clamp(view.zoom*factor,.15,3.5);scene.placeCamera();
    aim(clientX,clientY);const after=onGround();
    if(before&&after){view.target.x+=before.x-after.x;view.target.z+=before.z-after.z;bound();scene.placeCamera();}
  }

  // ---------- walking through ----------
  const blocked=(x,z)=>{
    const mark=floor.grid[Math.floor(z)]?.[Math.floor(x)];
    return mark===undefined||'#pfc'.includes(mark);
  };
  const free=(x,z)=>[[-.22,-.22],[.22,-.22],[-.22,.22],[.22,.22]].every(([dx,dz])=>!blocked(x+dx,z+dz));
  function walk(on){
    if(!floor||on===Boolean(walking))return Boolean(walking);
    if(on){
      let start=startSquare(dungeon);
      if(!start)return false;
      if(blocked(start[0]+.5,start[1]+.5))for(let z=0;z<floor.rows;z++){
        const x=[...floor.grid[z]].indexOf('.');
        if(x>=0){start=[x,z];break;}
      }
      // Face down whichever way has the most room.
      const run=([dx,dz])=>{let n=0;while(n<20&&!blocked(start[0]+.5+dx*(n+1),start[1]+.5+dz*(n+1)))n++;return n;};
      const ways=[[0,[0,-1]],[Math.PI/2,[1,0]],[Math.PI,[0,1]],[-Math.PI/2,[-1,0]]];
      const [yaw]=ways.reduce((best,way)=>run(way[1])>run(best[1])?way:best);
      walking={back:viewpoint()};
      Object.assign(lens,{x:start[0]+.5,z:start[1]+.5,yaw,pitch:-.06,fov:70,self:null});
      lens.y=.8+scene.footing(lens.x,lens.z);
      scene.setFirstPerson(true);renderer.toneMappingExposure=exposure;
    }else{
      scene.setFirstPerson(false);renderer.toneMappingExposure=exposure*1.6;
      restore({...walking.back,x:lens.x,z:lens.z});
      walking=null;scene.setDoors([]);
    }
    // Walking through shows the room as heroes find it.
    layTraps();repaint();
    return Boolean(walking);
  }
  function look(dx,dy){
    lens.yaw+=dx*.005;lens.pitch=clamp(lens.pitch-dy*.004,-.9,.7);
  }

  const down=(...codes)=>codes.some(code=>held.has(code));
  function tick(dt,t){
    if(walking){
      const ahead=down('KeyW','ArrowUp')-down('KeyS','ArrowDown'),across=down('KeyD')-down('KeyA');
      lens.yaw+=(down('KeyE','ArrowRight')-down('KeyQ','ArrowLeft'))*2.2*dt;
      if(ahead||across){
        const pace=3.6*dt/Math.hypot(ahead,across),sin=Math.sin(lens.yaw),cos=Math.cos(lens.yaw);
        const dx=(sin*ahead+cos*across)*pace,dz=(-cos*ahead+sin*across)*pace;
        // A step is five feet; a taller ledge is a wall to walk into.
        const reach=(x,z)=>free(x,z)&&Math.abs(scene.footing(x,z)-scene.footing(lens.x,lens.z))<=.55;
        if(reach(lens.x+dx,lens.z))lens.x+=dx;
        if(reach(lens.x,lens.z+dz))lens.z+=dz;
      }
      lens.y+=(.8+scene.footing(lens.x,lens.z)-lens.y)*Math.min(1,dt*12);
      // Doors swing open as you come up to them.
      scene.setDoors(floor.doors.map(door=>({id:door.id,
        state:Math.hypot(lens.x-(door.x1+door.x2)/2,lens.z-(door.y1+door.y2)/2)<1.7?'open':'closed'})));
    }else if(floor){
      const right=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),up=down('KeyS','ArrowDown')-down('KeyW','ArrowUp');
      if(right||up){const step=view.height*.9*dt/Math.hypot(right,up);scene.panBy(-right*step,-up*step);}
    }
    moveFigures(dt,t);
  }

  host.prepend(canvas);
  observer.observe(host);
  size();
  scene.start(tick);
  return {
    kind:'iso',show,pick,repaint,zoomAt,walk,look,
    walking:()=>Boolean(walking),
    pan:(dx,dy)=>{if(floor)scene.panBy(dx,dy);},
    turn:direction=>{if(floor)scene.turn(direction);},
    fit:()=>{fit();scene.placeCamera();},
    center:()=>({x:view.target.x,z:view.target.z,zoom:view.zoom}),
    lookAt:(x,z)=>{view.target.set(x,0,z);if(dungeon)bound();},
    destroy(){
      if(!alive)return;
      alive=false;wanted=null;clearTimeout(timer);observer.disconnect();
      renderer.toneMappingExposure=exposure;
      release();
      canvas.classList.remove('dbx-canvas');canvas.remove();
    },
  };
}
