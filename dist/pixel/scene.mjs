// A floor drawn as pixel-art isometric: walls, furniture, doors, lamps and the camera.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import * as art from './art.mjs';
import {BREAKABLE} from '../delve-objects.mjs';

export {THREE,art};
/** Rendered pixels to one square; a 16-wide sprite is two thirds of a square. */
export const DOTS=24,CELL=64;
/** The layer for art that skips the pixel finish: the faces of raised tokens. */
export const FACES=1;
const WALL=1.75,LOW=.32,ELEVATION=THREE.MathUtils.degToRad(42),POOL=14,SHADOWED=2;
let seed=11;
const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
const between=(a,b)=>a+(b-a)*rand();

// ---------- renderer: render small, then edge and band the colours ----------
export const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate=false;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.75;
export const scene=new THREE.Scene();
scene.background=new THREE.Color(0x07080a);
let shadowsDirty=true;
export const redrawShadows=()=>{shadowsDirty=true;};

export const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,400);
export const view={azimuth:Math.PI/4,goal:Math.PI/4,zoom:1.35,target:new THREE.Vector3(),span:15,width:1,height:1};
export function placeCamera(){
  const aspect=view.width/view.height,half=view.span/2/view.zoom;
  Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
  camera.updateProjectionMatrix();
  camera.position.set(Math.sin(view.azimuth)*Math.cos(ELEVATION),Math.sin(ELEVATION),Math.cos(view.azimuth)*Math.cos(ELEVATION))
    .multiplyScalar(120).add(view.target);
  camera.lookAt(view.target);
  camera.updateMatrixWorld();
  // Move the camera a whole rendered pixel at a time, so edges do not crawl while panning.
  for(const column of [0,1]){
    const axis=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,column),along=view.target.dot(axis);
    camera.position.addScaledVector(axis,Math.round(along*DOTS)/DOTS-along);
  }
  camera.updateMatrixWorld();
}
/** Screen pixels to one square. */
export const pixelsPerUnit=()=>view.height*view.zoom/view.span;
/** Slide the view by screen pixels, keeping the floor under the pointer. */
export function panBy(dx,dy){
  const scale=1/pixelsPerUnit(),sin=Math.sin(view.azimuth),cos=Math.cos(view.azimuth),tilt=1/Math.sin(ELEVATION);
  view.target.x=THREE.MathUtils.clamp(view.target.x-(dx*cos+dy*tilt*sin)*scale,0,floor.cols);
  view.target.z=THREE.MathUtils.clamp(view.target.z-(-dx*sin+dy*tilt*cos)*scale,0,floor.rows);
}

const small=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(1,1)});
const finish=new THREE.ShaderMaterial({
  uniforms:{image:{value:small.texture},depth:{value:small.depthTexture},step:{value:new THREE.Vector2()}},
  vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
  depthFunc:THREE.AlwaysDepth,
  fragmentShader:`uniform sampler2D image,depth;uniform vec2 step;varying vec2 at;
    void main(){
      float here=texture2D(depth,at).x,behind=0.;
      gl_FragDepth=here;
      behind=max(behind,texture2D(depth,at+vec2(step.x,0.)).x-here);behind=max(behind,texture2D(depth,at-vec2(step.x,0.)).x-here);
      behind=max(behind,texture2D(depth,at+vec2(0.,step.y)).x-here);behind=max(behind,texture2D(depth,at-vec2(0.,step.y)).x-here);
      gl_FragColor=vec4(texture2D(image,at).rgb*(behind>.0011?.42:1.),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec2 cell=mod(floor(gl_FragCoord.xy),2.);
      float dither=(cell.x*2.+cell.y*3.-cell.x*cell.y*4.)/4.-.375;
      gl_FragColor.rgb=floor(gl_FragColor.rgb*20.+.5+dither*.45)/20.;
    }`,
});
const flat=new THREE.OrthographicCamera(-1,1,1,-1,0,1),screenScene=new THREE.Scene();
screenScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),finish));
let ratio=0,detail=1;
/** Render finer while something on the board, such as a token's art, needs more than the pixel grid. */
export function setDetail(next){if(next!==detail){detail=next;ratio=0;}}
function matchDots(){
  const next=Math.min(1,detail*DOTS/pixelsPerUnit());
  renderer.setPixelRatio(next);renderer.setSize(view.width,view.height,false);
  const size=renderer.getDrawingBufferSize(new THREE.Vector2());
  small.setSize(size.x,size.y);// Outlines stay one art pixel wide however fine the render.
  const dot=Math.max(1,next*pixelsPerUnit()/DOTS);
  finish.uniforms.step.value.set(dot/size.x,dot/size.y);ratio=next;
}
export function resize(width,height){view.width=Math.max(1,width);view.height=Math.max(1,height);matchDots();}
function draw(){
  if(Math.abs(Math.min(1,detail*DOTS/pixelsPerUnit())-ratio)>1e-4)matchDots();
  renderer.setRenderTarget(small);renderer.render(scene,camera);
  renderer.setRenderTarget(null);renderer.render(screenScene,flat);
  // Token faces go on top, tested against the board's depth so walls and furniture still hide them.
  const {background}=scene;
  scene.background=null;renderer.autoClear=false;camera.layers.set(FACES);
  renderer.render(scene,camera);
  scene.background=background;renderer.autoClear=true;camera.layers.set(0);
}

const sky=new THREE.HemisphereLight(0x6f82b4,0x2a1d12,1.6);
const moon=new THREE.DirectionalLight(0x93a6da,1.1);
moon.position.set(-8,20,6);
scene.add(sky,moon);
// Cold stone underground; a warm room upstairs.
const DAYLIGHT={keep:[0x6f82b4,0x2a1d12,1.6,0x93a6da,1.1],underdark:[0x9ea0c0,0x302630,1.5,0x93a2d0,.7],tavern:[0xd8b48a,0x3a2414,2.1,0xffd9a8,.9]};
/** Everything belonging to the floor on show, so the next one can take its place. */
const world=new THREE.Group();
scene.add(world);

// ---------- materials, painted at tileset size once the art has loaded ----------
let mat=null;
function painted(draw,width,height=width){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;draw(c);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
  return texture;
}
function stone(draw,width,repeat,options={}){
  const texture=painted(draw,width);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(repeat,repeat);
  return new THREE.MeshLambertMaterial({map:texture,...options});
}
const slabs=(base,light,dark)=>c=>{
  c.fillStyle=base;c.fillRect(0,0,16,16);c.fillStyle=dark;c.fillRect(0,7,16,1);c.fillRect(0,15,16,1);c.fillRect(5,0,1,7);c.fillRect(11,8,1,7);
  c.fillStyle=light;c.fillRect(0,0,5,1);c.fillRect(6,0,10,1);c.fillRect(0,8,11,1);c.fillRect(12,8,4,1);
};
const plain=color=>new THREE.MeshLambertMaterial({color});
const planks=(base,light,dark)=>c=>{
  c.fillStyle=base;c.fillRect(0,0,32,32);
  for(let row=0;row<4;row++){
    c.fillStyle=dark;c.fillRect(0,row*8+7,32,1);c.fillRect((row*13+5)%32,row*8,1,7);c.fillRect((row*13+22)%32,row*8,1,7);
    c.fillStyle=light;c.fillRect((row*13+6)%32,row*8,9,1);c.fillStyle=dark;c.fillRect((row*11+12)%30,row*8+3,2,1);
  }
};
const timbered=c=>{
  c.fillStyle='#b99a72';c.fillRect(0,0,32,32);
  c.fillStyle='#a8875f';for(const [x,y] of [[6,6],[20,10],[26,22],[11,19],[17,27]])c.fillRect(x,y,3,1);
  c.fillStyle='#4a2f1d';c.fillRect(0,0,32,3);c.fillRect(0,28,32,4);c.fillRect(0,0,3,32);c.fillRect(29,0,3,32);
  c.fillStyle='#6b4529';c.fillRect(0,0,32,1);c.fillRect(0,28,32,1);c.fillRect(0,0,1,32);
};
// Rough cave rock: speckled, with a few short cracks. Its own dice, so it never moves the floor's.
const rock=(base,light,dark,size=32)=>c=>{
  let n=size*31+7;const roll=()=>(n=(n*16807)%2147483647)/2147483647,at=()=>Math.floor(roll()*size);
  c.fillStyle=base;c.fillRect(0,0,size,size);
  for(let i=0;i<size*size/16;i++){c.fillStyle=roll()<.55?dark:light;c.fillRect(at(),at(),1+Math.floor(roll()*3),1+Math.floor(roll()*2));}
  c.fillStyle=dark;
  for(let i=0;i<size/8;i++){let x=at(),y=at();for(let step=0;step<7;step++){c.fillRect(x,y,1,1);x+=roll()<.6?1:0;y+=roll()<.6?1:-1;}}
};
function materials(style){
  const made=shared();
  if(style==='underdark')return {...made,
    floor:stone(rock('#5a5660','#6d6875','#423e48',48),48,1,{color:0xf2eef4,vertexColors:true}),
    wall:stone(rock('#514856','#6c6172','#2f2933'),32,1.3),
    cap:stone(rock('#68636f','#827c8a','#48434f'),32,1.4),
    carved:stone(rock('#756e6b','#938b86','#4f4947',16),16,1.4),
  };
  if(style!=='tavern')return made;
  return {...made,
    floor:stone(planks('#9a6b42','#b98a5a','#5b3a22'),32,1,{color:0xfff0dc,vertexColors:true}),
    wall:stone(timbered,32,1.2),
    cap:stone(planks('#6b4529','#83593a','#3d2617'),32,1),
  };
}
/** A web seen from above: spokes and two rings. */
function spun(c){
  c.fillStyle='#b9b5cc';
  for(let i=0;i<16;i++){c.fillRect(i,i,1,1);c.fillRect(15-i,i,1,1);c.fillRect(i,8,1,1);c.fillRect(8,i,1,1);}
  for(const r of [3,6])for(let i=0;i<=r;i++)for(const [x,y] of [[i,r-i],[-i,r-i],[i,i-r],[-i,i-r]])c.fillRect(8+x,8+y,1,1);
}
function shared(){
  return {
    floor:stone(c=>['floor_1','floor_1','floor_2','floor_1','floor_1','floor_3','floor_4','floor_1','floor_1']
      .forEach((name,i)=>art.tile(c,name,i%3*16,Math.floor(i/3)*16)),48,1,{color:0xf4e8da,vertexColors:true}),
    wall:stone(c=>{for(const [x,y] of [[0,0],[16,0],[0,16],[16,16]])art.tile(c,'wall_mid',x,y);},32,1.4,{color:0xf2e6da}),
    cap:stone(slabs('#8d7a72','#b5a095','#4a3c3c'),16,1.4),
    carved:stone(slabs('#8a8590','#aca6b0','#4d4858'),16,1.4),
    iron:plain(0x34302c),wood:plain(0x8a5636),darkWood:plain(0x55341f),bone:plain(0xd4c8a8),gold:new THREE.MeshLambertMaterial({color:0xe0b040,emissive:0x2a1c00}),
    wax:new THREE.MeshLambertMaterial({color:0xe6dbbc,emissive:0x3a2a10}),hollow:new THREE.MeshBasicMaterial({color:0x0a0806}),
    red:plain(0x9c3230),blue:plain(0x3a6ea6),green:plain(0x4f8a4a),
    velvet:plain(0x9a3b36),moss:plain(0x53703c),cushion:plain(0xe0a94a),leaf:plain(0x5d8f42),clay:plain(0xb0603a),
    bread:plain(0xd29a54),cream:plain(0xe8d8b4),night:new THREE.MeshBasicMaterial({color:0x2b4677}),
    deep:plain(0x221c1f),abyss:new THREE.MeshBasicMaterial({color:0x03030a}),stem:plain(0xc9c0ac),root:plain(0x6d5a62),
    capTeal:new THREE.MeshLambertMaterial({color:0x5fd0c0,emissive:0x1d6a60}),capViolet:new THREE.MeshLambertMaterial({color:0xa77ad8,emissive:0x3c2468}),
    crystal:new THREE.MeshLambertMaterial({color:0x8fd8ff,emissive:0x2b6c8c}),puff:new THREE.MeshLambertMaterial({color:0xa8c860,emissive:0x2c4412}),
    web:new THREE.MeshLambertMaterial({map:painted(spun,16),transparent:true,opacity:.55,depthWrite:false}),
  };
}

// ---------- geometry ----------
// Texture coordinates from world position, so neighbouring blocks join without seams.
function worldUV(geometry,tile){
  const position=geometry.attributes.position,normal=geometry.attributes.normal,uv=geometry.attributes.uv;
  for(let i=0;i<position.count;i++){
    const [x,y,z]=[position.getX(i),position.getY(i),position.getZ(i)];
    if(Math.abs(normal.getY(i))>.5)uv.setXY(i,x/tile,z/tile);
    else if(Math.abs(normal.getX(i))>.5)uv.setXY(i,z/tile,y/tile);
    else uv.setXY(i,x/tile,y/tile);
  }
  return geometry;
}
const block=(w,h,d,x,y,z,tile=2)=>worldUV(new THREE.BoxGeometry(w,h,d).translate(x,y+h/2,z),tile);
export function mesh(geometry,material,parent=world,{cast=true,receive=true}={}){
  const item=new THREE.Mesh(geometry,material);
  item.castShadow=cast;item.receiveShadow=receive;
  parent.add(item);
  return item;
}
function tinted(geometry,shade){
  return geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(shade),3));
}

// ---------- flames and lamps ----------
let licks=null,glow=null;
const flames=[],sources=[],standees=[];
function flame(parent,x,y,z,size,hue=0xff8a2a){
  const item=new THREE.Sprite(new THREE.SpriteMaterial({map:licks[0],transparent:true,alphaTest:.5}));
  item.position.set(x,y+.2*size,z);parent.add(item);
  const dots=(size>.3?16:8)/DOTS;
  flames.push({item,w:dots,h:dots,phase:rand()*9});
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:new THREE.Color(hue).multiplyScalar(.7),
    blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:.45}));
  halo.position.set(x,y+.1*size,z);halo.scale.setScalar(size*1.3);parent.add(halo);
}
/** A place light comes from. Only the nearest few get a real lamp, so a big floor stays quick. */
function lamp(area,x,y,z,{color=0xff9a4a,power=9,reach=9,shadow=false,wall=null,holder=null}={}){
  sources.push({area,position:new THREE.Vector3(x,y,z),color:new THREE.Color(color),power,reach,shadow,wall,holder});
}
/** Torches and lanterns in people's hands: lamps that go where their carriers go. */
const carried=new Map();
export function setCarried(spots){
  const here=new Set(spots.map(spot=>spot.id));
  for(const [id,source] of carried){
    if(here.has(id))continue;
    sources.splice(sources.indexOf(source),1);carried.delete(id);sorted=0;
  }
  for(const {id,x,z} of spots){
    let source=carried.get(id);
    if(!source){
      lamp(areaAt(x,z),x+.5,1.5,z+.5,{color:0xffa24a,power:10,reach:8});
      carried.set(id,source=sources.at(-1));sorted=0;
      continue;
    }
    if(source.position.x===x+.5&&source.position.z===z+.5)continue;
    source.area=areaAt(x,z);source.position.set(x+.5,1.5,z+.5);
    for(const slot of pool)if(slot.source===source){slot.light.position.copy(source.position);if(slot.light.castShadow)shadowsDirty=true;}
  }
}
const pool=Array.from({length:POOL},(_,i)=>{
  const light=new THREE.PointLight(0xffffff,0,9,1.7);
  if(i<SHADOWED){light.castShadow=true;light.shadow.mapSize.set(512,512);light.shadow.bias=-.004;light.shadow.normalBias=.03;light.shadow.radius=3;}
  scene.add(light);
  return {light,source:null,fade:0,phase:i*1.7};
});
function assignLamps(){
  const near=sources.filter(source=>shown[source.area]&&!(source.wall&&cut.has(source.wall)))
    .sort((a,b)=>a.position.distanceToSquared(view.target)-b.position.distanceToSquared(view.target));
  const shadowed=[...near.filter(source=>source.shadow),...near.filter(source=>!source.shadow)].slice(0,SHADOWED);
  const rest=near.filter(source=>!shadowed.includes(source)).slice(0,POOL-SHADOWED);
  for(const [slots,wanted] of [[pool.slice(0,SHADOWED),shadowed],[pool.slice(SHADOWED),rest]]){
    const spare=wanted.filter(source=>!slots.some(slot=>slot.source===source));
    for(const slot of slots){
      if(wanted.includes(slot.source))continue;
      const next=spare.shift()??null;
      if(next===slot.source)continue;
      slot.source=next;slot.fade=0;
      if(next){
        slot.light.position.copy(next.position);slot.light.color.copy(next.color);slot.light.distance=next.reach;
      }
      if(slot.light.castShadow)shadowsDirty=true;
    }
  }
}

// ---------- the floor itself ----------
let floor=null,groups=[],shown=[],cells=[];
const walls=new THREE.Group(),cut=new Set();
const open=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#';
const areaAt=(x,z)=>floor.area[z]?.[x]??-1;
/** Set while a breakable is being built: its pieces go into its own group. */
let host=null;
const groupAt=(x,z)=>host??groups[areaAt(Math.floor(x),Math.floor(z))]??world;
const breakables=new Map(),levers=[];
const shownAt=(x,z)=>shown[areaAt(x,z)]===true;
const sconceGroups=[];

function buildWalls(){
  for(const child of [...walls.children]){child.geometry.dispose();walls.remove(child);}
  cut.clear();
  const sx=Math.sign(Math.round(Math.sin(view.goal)*10)),sz=Math.sign(Math.round(Math.cos(view.goal)*10));
  const bodies=[],caps=[],standing=new Set();
  for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
    if(open(x,z))continue;
    let near=false;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)if((dx||dz)&&shownAt(x+dx,z+dz))near=true;
    if(!near)continue;
    // A wall standing between the camera and a shown square is cut down to a kerb.
    const front=shownAt(x-sx,z)||shownAt(x,z-sz)||shownAt(x-sx,z-sz);
    (front?cut:standing).add(x+','+z);
  }
  // A lone tall block, such as the corner of two cut walls, comes down with its neighbours.
  const flanks=new Set(doors.flatMap(door=>door.flanks));
  for(const id of [...standing]){
    const [x,z]=id.split(',').map(Number);
    if(!flanks.has(id)&&![[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>standing.has((x+dx)+','+(z+dz)))){standing.delete(id);cut.add(id);}
  }
  // Every standing wall is the same height, so a run of them reads as one wall.
  for(const [ids,height] of [[standing,WALL],[cut,LOW]])for(const id of ids){
    const [x,z]=id.split(',').map(Number);
    bodies.push(block(1,height,1,x+.5,-.2,z+.5));
    caps.push(block(1.03,.13,1.03,x+.5,height-.2,z+.5,1.4));
  }
  if(bodies.length){
    mesh(mergeGeometries(bodies),mat.wall,walls);mesh(mergeGeometries(caps),mat.cap,walls);
    for(const item of [...bodies,...caps])item.dispose();
  }
  for(const {source,group} of sconceGroups)group.visible=shown[source.area]&&!cut.has(source.wall);
  // A door in a cut-down wall is cut down with it, so it does not hide the room behind.
  for(const door of doors){
    door.cut=door.flanks.every(id=>cut.has(id));
    door.group.scale.y=door.cut?.35:1;
    door.frame.scale.y=door.cut?(LOW-.07)/1.45:1;
    door.lintel.visible=!door.open&&!door.cut;
  }
  shadowsDirty=true;
}

function layFloor(){
  const gridLines=new THREE.LineBasicMaterial({color:0x000000,transparent:true,opacity:.12,depthWrite:false});
  const drop=(x,z)=>floor.grid[z]?.[x]==='~';
  for(const [id,list] of cells.entries()){
    const tiles=[],lines=[];
    for(const [x,z] of list){
      if(drop(x,z)){pit(x,z,groups[id],drop);continue;}
      tiles.push(tinted(block(1,.2,1,x+.5,-.2,z+.5,3),between(.82,1.05)));
      lines.push(x,.008,z,x+1,.008,z, x+1,.008,z,x+1,.008,z+1, x+1,.008,z+1,x,.008,z+1, x,.008,z+1,x,.008,z);
    }
    if(!tiles.length)continue;
    mesh(mergeGeometries(tiles),mat.floor,groups[id],{cast:false});
    groups[id].add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),gridLines));
  }
}

/** A square with nothing in it: rock faces going down into the dark, and a lip where the floor breaks off. */
function pit(x,z,group,drop){
  const quiet={cast:false};
  mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(x+.5,-2,z+.5),mat.abyss,group,{cast:false,receive:false});
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    if(drop(x+dx,z+dz))continue;
    const w=dx?.04:1,d=dx?1:.04,px=x+.5+dx*.48,pz=z+.5+dz*.48;
    mesh(block(w,.85,d,px,-.86,pz,1.3),mat.wall,group,quiet);
    mesh(block(w,1.15,d,px,-2,pz,1.3),mat.deep,group,quiet);
    mesh(block(dx?.09:1,.04,dx?1:.09,x+.5+dx*.46,-.03,z+.5+dz*.46,1.4),mat.cap,group,quiet);
  }
}

// ---------- furniture ----------
function skull(parent,x,y,z,turn){
  const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=turn;parent.add(g);
  mesh(new THREE.SphereGeometry(.09,7,5).translate(0,.085,0),mat.bone,g);
  mesh(new THREE.BoxGeometry(.09,.045,.07).translate(0,.028,.06),mat.bone,g);
  for(const side of [-1,1])mesh(new THREE.BoxGeometry(.04,.04,.03).translate(side*.035,.09,.085),mat.hollow,g,{cast:false,receive:false});
}
export function bones(x,z,count=7,skulls=2){
  const g=new THREE.Group();
  for(let i=0;i<count;i++){
    const length=between(.16,.34);
    mesh(new THREE.BoxGeometry(length,.04,.045).rotateY(rand()*6).translate(x+between(-.32,.32),.03+i*.006,z+between(-.32,.32)),mat.bone,g);
  }
  for(let i=0;i<skulls;i++)skull(g,x+between(-.3,.3),.02,z+between(-.3,.3),rand()*6);
  groupAt(x,z).add(g);
  return g;
}
function rubble(x,z,count=7,spread=.4){
  const stones=[];
  for(let i=0;i<count;i++){
    const r=between(.03,.11)*(i<2?1.7:1);
    stones.push(new THREE.DodecahedronGeometry(r).scale(1,.65,1).rotateY(rand()*6).translate(x+between(-spread,spread),r*.4,z+between(-spread,spread)));
  }
  mesh(worldUV(mergeGeometries(stones),1.2),mat.carved,groupAt(x,z));
}
function candles(x,z,y,count,spread){
  const g=groupAt(x,z);
  for(let i=0;i<count;i++){
    const h=between(.07,.24),px=x+between(-spread,spread),pz=z+between(-spread,spread);
    mesh(new THREE.CylinderGeometry(.035,.04,h,6).translate(px,y+h/2,pz),mat.wax,g);
    flame(g,px,y+h+.055,pz,.12);
  }
}
const box=(w,h,d,x,y,z)=>new THREE.BoxGeometry(w,h,d).translate(x,y+h/2,z);
/** Pieces modelled facing +z, turned to face [dx,dz] and stood on their square. */
function placed(parts,[dx,dz],x,z,material,parent){
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  return mesh(geometry.rotateY(Math.atan2(dx,dz)).translate(x,0,z),material,parent);
}
/** Supper things on a table top of the given height. */
function setTable(x,z,y,g){
  const at=()=>[x+between(-.22,.22),z+between(-.2,.2)];
  const roll=rand();
  if(roll<.55)candles(x+between(-.1,.1),z,y,2,.06);
  for(let i=0;i<(roll<.3?1:2);i++){
    const [px,pz]=at();
    mesh(new THREE.CylinderGeometry(.055,.05,.12,7).translate(px,y+.06,pz),mat.gold,g,{cast:false});
  }
  if(roll>.35){
    const [px,pz]=at();
    mesh(new THREE.CylinderGeometry(.11,.08,.06,8).translate(px,y+.03,pz),mat.cream,g,{cast:false});
    mesh(box(.14,.08,.09,px,y+.04,pz),mat.bread,g,{cast:false});
  }
}
/** A flat sprite that keeps facing the camera: statues and the like. */
function standee(parent,name,x,y,z){
  const {w,h}=art.size(name),texture=painted(c=>art.tile(c,name,0,0),w,h);
  const item=mesh(new THREE.PlaneGeometry(w/DOTS,h/DOTS/Math.cos(ELEVATION)).translate(0,h/DOTS/Math.cos(ELEVATION)/2,0),
    new THREE.MeshLambertMaterial({map:texture,alphaTest:.5,side:THREE.DoubleSide}),parent);
  item.position.set(x,y,z);standees.push(item);
}
const FURNITURE={
  brazier(x,z,area){
    const g=groupAt(x,z);
    const legs=[0,1,2].map(i=>new THREE.CylinderGeometry(.03,.03,.74,5).rotateZ(.2).translate(.2,.34,0).rotateY(i*Math.PI*2/3));
    mesh(mergeGeometries([...legs,new THREE.CylinderGeometry(.33,.17,.22,10).translate(0,.74,0)]).translate(x,0,z),mat.iron,g);
    for(const [dx,dz] of [[0,0],[.1,.07],[-.1,.04]])flame(g,x+dx,.98+rand()*.07,z+dz,.5);
    lamp(area,x,1.35,z,{power:11,shadow:true});
  },
  pillar(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([block(.82,.2,.82,x,0,z,1.5),block(.64,.14,.64,x,.2,z,1.5),block(.66,.14,.66,x,1.75,z,1.5),block(.86,.2,.86,x,1.89,z,1.5)]),mat.carved,g);
    mesh(new THREE.CylinderGeometry(.24,.29,1.45,8).translate(x,1.04,z),mat.carved,g);
  },
  coffin(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([block(.66,.34,.94,x,0,z,1.4),block(.76,.1,1,x,.34,z,1.2),block(.3,.12,.5,x,.44,z+.08,1.2),block(.22,.14,.2,x,.44,z-.3,1.2)]),mat.carved,g);
  },
  table(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([block(.86,.08,.7,x,.5,z),...[-1,1].flatMap(a=>[-1,1].map(b=>block(.08,.5,.08,x+a*.34,0,z+b*.26)))]),mat.wood,g);
    const roll=rand();
    if(roll<.3)candles(x+.2,z,.58,2,.08);
    else if(roll<.7)mesh(new THREE.CylinderGeometry(.07,.06,.14,6).translate(x-.18,.65,z+.05),mat.gold,g);
  },
  barrel(x,z){
    const g=groupAt(x,z);
    mesh(new THREE.CylinderGeometry(.3,.3,.76,10).translate(x,.38,z),mat.wood,g);
    mesh(mergeGeometries([.16,.6].map(y=>new THREE.CylinderGeometry(.325,.325,.07,10,1,true).translate(x,y,z))),mat.iron,g);
    mesh(new THREE.CylinderGeometry(.25,.25,.02,10).translate(x,.77,z),mat.darkWood,g);
  },
  books(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([block(.92,1.3,.4,x,0,z)]),mat.darkWood,g);
    for(let shelf=0;shelf<3;shelf++)for(let i=0;i<6;i++){
      const height=between(.22,.32),spine=[mat.red,mat.blue,mat.green,mat.gold,mat.bone][Math.floor(rand()*5)];
      // Spines show on both long faces, so the case reads from any side.
      mesh(new THREE.BoxGeometry(.11,height,.46).translate(x-.34+i*.136,.1+shelf*.4+height/2,z),spine,g,{cast:false});
    }
  },
  bones(x,z){bones(x,z,9,2);},
  rubble(x,z){rubble(x,z,10,.36);},
  candles(x,z){candles(x,z,0,4,.24);},
  hazard(x,z){rubble(x,z,14,.45);},
  glowcap(x,z,area){
    const g=groupAt(x,z),teal=rand()<.5,cap=teal?mat.capTeal:mat.capViolet;
    for(const [dx,dz,h,r] of [[-.06,-.06,1.1,.42],[.27,.2,.6,.2],[-.27,.25,.42,.15]]){
      mesh(new THREE.CylinderGeometry(r*.2,r*.32,h,7).translate(x+dx,h/2,z+dz),mat.stem,g);
      mesh(new THREE.SphereGeometry(r,10,5,0,Math.PI*2,0,Math.PI/2).scale(1,.65,1).translate(x+dx,h,z+dz),cap,g);
    }
    lamp(area,x,1.6,z,{color:teal?0x5fe0cc:0xa77aff,power:6.5,reach:7,shadow:true});
  },
  stalagmite(x,z){
    const g=groupAt(x,z);
    const spires=[[0,0,1.8,.4],[.24,.22,.75,.2],[-.28,.14,.5,.17]].map(([dx,dz,h,r])=>new THREE.ConeGeometry(r,h,7).translate(x+dx,h/2,z+dz));
    mesh(worldUV(mergeGeometries(spires),1.2),mat.carved,g);
  },
  mushrooms(x,z){
    const g=groupAt(x,z);
    for(let i=0;i<6;i++){
      const px=x+between(-.34,.34),pz=z+between(-.34,.34),h=between(.14,.42),r=between(.09,.19);
      mesh(new THREE.CylinderGeometry(r*.25,r*.35,h,6).translate(px,h/2,pz),mat.stem,g,{cast:false});
      mesh(new THREE.SphereGeometry(r,8,4,0,Math.PI*2,0,Math.PI/2).scale(1,.7,1).translate(px,h,pz),i%3?mat.clay:mat.capViolet,g);
    }
  },
  boulders(x,z){
    const stones=[[-.14,-.1,.3],[.2,.14,.24],[-.12,.24,.16],[.24,-.22,.13]].map(([dx,dz,r])=>
      new THREE.DodecahedronGeometry(r).scale(1,.8,1).rotateY(rand()*6).translate(x+dx,r*.6,z+dz));
    mesh(worldUV(mergeGeometries(stones),1.2),mat.carved,groupAt(x,z));
  },
  crystals(x,z,area){
    const g=groupAt(x,z);
    rubble(x,z,6,.34);
    const shards=[[0,0,.3,0],[.2,.1,.17,.5],[-.22,.06,.2,-.45],[.04,-.22,.14,.3],[-.1,.24,.12,-.3]].map(([dx,dz,r,lean])=>
      new THREE.OctahedronGeometry(r).scale(.55,2,.55).rotateZ(lean).translate(x+dx,r*1.6,z+dz));
    mesh(mergeGeometries(shards),mat.crystal,g);
    lamp(area,x,1.3,z,{color:0x8fd0ff,power:8,reach:7});
  },
  spores(x,z){
    const g=groupAt(x,z);
    for(let i=0;i<7;i++){
      const r=between(.06,.16),px=x+between(-.34,.34),pz=z+between(-.34,.34);
      mesh(new THREE.SphereGeometry(r,8,6).scale(1,.8,1).translate(px,r*.7,pz),mat.puff,g,{cast:false});
      mesh(new THREE.CircleGeometry(r*.3,6).rotateX(-Math.PI/2).translate(px,r*1.52,pz),mat.hollow,g,{cast:false,receive:false});
    }
  },
  web(x,z){
    const item=mesh(new THREE.PlaneGeometry(1.1,1.1).rotateX(-Math.PI/2),mat.web,groupAt(x,z),{cast:false});
    item.position.set(x,.018,z);item.rotation.y=Math.floor(rand()*4)*Math.PI/2;
  },
  counter(x,z){
    const g=groupAt(x,z);
    mesh(block(.78,.72,1,x,0,z,1.2),mat.darkWood,g);
    mesh(block(.94,.1,1,x,.72,z,1.2),mat.wood,g);
    const roll=rand();
    if(roll<.35)mesh(new THREE.CylinderGeometry(.08,.07,.17,7).translate(x+between(-.15,.15),.9,z+between(-.25,.25)),mat.gold,g);
    else if(roll<.6)candles(x,z,.82,1,.1);
  },
  casks(x,z){
    const g=groupAt(x,z);
    for(const [dx,dz,y] of [[-.05,-.22,0],[-.05,.25,0],[-.05,.02,.56]]){
      mesh(new THREE.CylinderGeometry(.27,.27,.7,10).rotateZ(Math.PI/2).translate(x+dx,y+.29,z+dz),mat.wood,g);
      mesh(mergeGeometries([-.2,.2].map(at=>new THREE.CylinderGeometry(.29,.29,.06,10,1,true).rotateZ(Math.PI/2).translate(x+dx+at,y+.29,z+dz))),mat.iron,g);
    }
  },
  bottles(x,z){
    const g=groupAt(x,z);
    mesh(block(.3,1.25,.96,x-.3,0,z,1),mat.darkWood,g);
    for(let shelf=0;shelf<3;shelf++)for(let i=0;i<5;i++)
      mesh(new THREE.CylinderGeometry(.045,.055,between(.18,.27),6).translate(x-.1,.28+shelf*.4,z-.36+i*.18),[mat.red,mat.green,mat.blue,mat.gold,mat.bone][Math.floor(rand()*5)],g,{cast:false});
  },
  hearth(x,z,area,prop){
    const g=groupAt(x,z);
    mesh(mergeGeometries([block(1,.18,.9,x,0,z,1.2),block(1,1.7,.3,x,0,z-.34,1.4),block(1.02,.14,.62,x,1.16,z-.16,1.2)]),mat.carved,g);
    if(prop.end)mesh(block(.22,1.16,.6,x+prop.end*.4,.18,z-.12,1.2),mat.carved,g);
    for(const dx of [-.22,.2])flame(g,x+dx,.3+rand()*.08,z-.05,.55);
    mesh(block(.7,.12,.14,x,.18,z+.02,1),mat.darkWood,g);
    if(prop.lit){
      // A picture over the fire, a candle either side of it.
      mesh(box(.56,.36,.05,x,1.34,z-.17),mat.gold,g,{cast:false});
      mesh(box(.46,.28,.02,x,1.38,z-.14),mat.moss,g,{cast:false});
      for(const dx of [-.4,.4])candles(x+dx,z-.12,1.3,1,.02);
      lamp(area,x,1,z+.6,{color:0xff8a3a,power:14,reach:11,shadow:true});
    }
  },
  stool(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([new THREE.CylinderGeometry(.2,.2,.08,9).translate(x,.34,z),...[0,1,2].map(i=>new THREE.CylinderGeometry(.03,.03,.34,5).translate(.12,.17,0).rotateY(i*2.1).translate(x,0,z))]),mat.darkWood,g);
  },
  chair(x,z,area,{facing}){
    const g=groupAt(x,z),legs=[-1,1].flatMap(a=>[-1,1].map(b=>box(.06,.3,.06,a*.15,0,b*.15)));
    placed([...legs,box(.42,.07,.42,0,.3,0),box(.42,.46,.07,0,.37,-.2)],facing,x,z,mat.darkWood,g);
    placed([box(.32,.04,.3,0,.37,.03)],facing,x,z,mat.velvet,g);
  },
  armchair(x,z,area,{facing}){
    const g=groupAt(x,z),fabric=rand()<.5?mat.velvet:mat.moss;
    placed([box(.78,.2,.7,0,.06,0),box(.78,.52,.15,0,.26,-.28),box(.13,.18,.56,-.33,.26,.05),box(.13,.18,.56,.33,.26,.05)],facing,x,z,fabric,g);
    placed([box(.5,.1,.5,0,.26,.06)],facing,x,z,mat.cushion,g);
    placed([-1,1].flatMap(a=>[-1,1].map(b=>box(.08,.06,.08,a*.32,0,b*.28))),facing,x,z,mat.darkWood,g);
  },
  couch(x,z,area,{facing,ends}){
    const g=groupAt(x,z),[left,right]=ends;
    // Turned this way, the model's left end points down the row instead of up it.
    const [low,high]=facing[0]-facing[1]>0?[right,left]:[left,right];
    const arms=[low&&box(.14,.36,.74,-.43,.06,0),high&&box(.14,.36,.74,.43,.06,0)].filter(Boolean);
    placed([box(1,.2,.72,0,.06,0),box(1,.3,.14,0,.26,-.29),...arms],facing,x,z,mat.velvet,g);
    placed([box(.8,.11,.52,0,.26,.05)],facing,x,z,mat.cream,g);
    placed([box(.8,.05,.15,0,.56,-.29)],facing,x,z,mat.cushion,g);
    placed([box(.26,.24,.11,between(-.2,.2),.36,-.17)],facing,x,z,rand()<.5?mat.cushion:mat.moss,g);
  },
  roundtable(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([new THREE.CylinderGeometry(.46,.46,.08,12).translate(x,.54,z),new THREE.CylinderGeometry(.09,.11,.5,8).translate(x,.25,z),
      new THREE.CylinderGeometry(.25,.28,.05,10).translate(x,.025,z)]),mat.wood,g);
    setTable(x,z,.58,g);
  },
  longtable(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([box(1.01,.08,.76,x,.5,z),...[-1,1].map(b=>box(.1,.5,.1,x,0,z+b*.28))]),mat.darkWood,g);
    mesh(box(1.01,.02,.34,x,.575,z),mat.cream,g,{cast:false});
    setTable(x,z,.59,g);
  },
  lowtable(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([box(.7,.07,.56,x,.26,z),...[-1,1].flatMap(a=>[-1,1].map(b=>box(.07,.26,.07,x+a*.28,0,z+b*.22)))]),mat.darkWood,g);
    setTable(x,z,.33,g);
  },
  firewood(x,z){
    const g=groupAt(x,z);
    for(const [dx,y] of [[-.24,.1],[0,.1],[.24,.1],[-.12,.3],[.12,.3],[0,.5]]){
      mesh(new THREE.CylinderGeometry(.11,.11,.56,7).rotateX(Math.PI/2).translate(x+dx,y,z-.12),mat.darkWood,g);
      mesh(new THREE.CircleGeometry(.08,7).translate(x+dx,y,z+.165),mat.bread,g,{cast:false});
    }
  },
  plant(x,z){
    const g=groupAt(x,z);
    mesh(new THREE.CylinderGeometry(.2,.14,.32,9).translate(x,.16,z),mat.clay,g);
    mesh(mergeGeometries([[0,.56,0,.22],[-.14,.44,.06,.15],[.13,.46,-.08,.16],[.04,.76,.04,.14]].map(([dx,y,dz,r])=>
      new THREE.IcosahedronGeometry(r,0).translate(x+dx,y,z+dz))),mat.leaf,g);
  },
  cat(x,z){
    // Sitting by the fire, watching the room. Drawn dot by dot: blocks do not make a cat.
    const dots=[
      '.k.....k....',
      '.kk...kk....',
      '.kokkkok....',
      '.koooook....',
      '.kgoogok....',
      '.koccook....',
      '..kkkkk.....',
      '..koccok....',
      '.koccccok...',
      '.koccccok.kk',
      '.kooccookkok',
      '.kcckkccook.',
      '..kkkkkkkk..',
    ];
    const inks={k:'#2a1608',o:'#3d3a3f',c:'#efe6d8',g:'#9fd05a'},w=dots[0].length,h=dots.length;
    const texture=painted(c=>dots.forEach((line,row)=>[...line].forEach((ink,i)=>{if(inks[ink]){c.fillStyle=inks[ink];c.fillRect(i,row,1,1);}})),w,h);
    const tall=h/DOTS/Math.cos(ELEVATION);
    const item=mesh(new THREE.PlaneGeometry(w/DOTS,tall).translate(0,tall/2,0),new THREE.MeshLambertMaterial({map:texture,alphaTest:.5,side:THREE.DoubleSide}),groupAt(x,z));
    item.position.set(x,.02,z);standees.push(item);
  },
  post(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([block(.42,.16,.42,x,0,z,1),block(.26,2,.26,x,.16,z,1),block(.46,.14,.46,x,2,z,1)]),mat.darkWood,g);
  },
  mapboard(x,z,area){
    const g=groupAt(x,z);
    mesh(mergeGeometries([-.4,.4].map(at=>block(.1,1.35,.1,x+at,0,z-.2,1))),mat.darkWood,g);
    mesh(block(1,.78,.08,x,.55,z-.2,1),mat.wood,g);
    mesh(block(.74,.56,.03,x,.66,z-.14,1),mat.wax,g,{cast:false});
    for(const [dx,y,w,h,paint] of [[-.2,1.02,.16,.05,mat.darkWood],[.02,.9,.05,.2,mat.darkWood],[.14,.84,.2,.05,mat.darkWood],[.24,1.0,.08,.08,mat.red],[-.24,.78,.07,.07,mat.green]])
      mesh(new THREE.BoxGeometry(w,h,.02).translate(x+dx,y,z-.115),paint,g,{cast:false});
    lamp(area,x,1.5,z+.5,{color:0xffd27a,power:5,reach:5});
  },
  banner(x,z){standee(groupAt(x,z),'wall_banner_blue',x,.7,z-.42);},
  frontdoor(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([-.48,.48].map(at=>block(.92,.42,.14,x+at,0,z+.56,1.2))),mat.darkWood,g);
    mesh(mergeGeometries([-1.04,1.04].map(at=>block(.18,.55,.3,x+at,0,z+.56,1.2))),mat.iron,g);
    mesh(block(.1,.08,.06,x+.14,.24,z+.47,1),mat.gold,g,{cast:false});
  },
  pot(x,z){
    const g=groupAt(x,z);
    for(const [dx,dz,r] of [[-.1,-.04,.2],[.2,.14,.14]]){
      mesh(new THREE.SphereGeometry(r,9,7).scale(1,1.1,1).translate(x+dx,r*1.05,z+dz),mat.clay,g);
      mesh(new THREE.CylinderGeometry(r*.55,r*.45,r*.5,9).translate(x+dx,r*2.2,z+dz),mat.clay,g);
      mesh(new THREE.CircleGeometry(r*.4,9).rotateX(-Math.PI/2).translate(x+dx,r*2.46,z+dz),mat.hollow,g,{cast:false,receive:false});
    }
  },
  crate(x,z){
    const g=groupAt(x,z);
    mesh(block(.64,.6,.64,x,0,z,.8),mat.wood,g);
    mesh(mergeGeometries([0,.54].flatMap(y=>[-.3,.3].flatMap(at=>[box(.68,.08,.08,x,y,z+at),box(.08,.08,.68,x+at,y,z)]))),mat.darkWood,g);
    mesh(mergeGeometries([-.3,.3].flatMap(a=>[-.3,.3].map(b=>box(.08,.6,.08,x+a,0,z+b)))),mat.darkWood,g);
  },
  keg(x,z){
    const g=groupAt(x,z);
    mesh(new THREE.CylinderGeometry(.25,.25,.62,10).translate(x,.31,z),mat.darkWood,g);
    mesh(mergeGeometries([.08,.48].map(y=>new THREE.CylinderGeometry(.27,.27,.07,10,1,true).translate(x,y,z))),mat.iron,g);
    // A red band and a fuse say what it is.
    mesh(new THREE.CylinderGeometry(.262,.262,.14,10,1,true).translate(x,.3,z),mat.red,g);
    mesh(new THREE.CylinderGeometry(.015,.015,.18,5).rotateZ(-.5).translate(x+.05,.7,z),mat.cream,g,{cast:false});
  },
  eggsac(x,z){
    const g=groupAt(x,z);
    for(const [dx,dz,r] of [[0,-.05,.27],[.25,.18,.17],[-.24,.2,.13]]){
      mesh(new THREE.SphereGeometry(r,9,7).scale(1,1.15,1).translate(x+dx,r,z+dz),mat.cream,g);
      mesh(new THREE.SphereGeometry(r*.22,5,4).translate(x+dx+r*.6,r*1.5,z+dz+r*.6),mat.hollow,g,{cast:false});
    }
    FURNITURE.web(x,z);
  },
  gaspod(x,z){
    const g=groupAt(x,z);
    mesh(new THREE.CylinderGeometry(.06,.1,.22,6).translate(x,.11,z),mat.root,g);
    mesh(new THREE.SphereGeometry(.28,10,8).scale(1,.85,1).translate(x,.45,z),mat.puff,g);
    for(const [dx,dy,dz] of [[.2,.58,.12],[-.18,.6,.1],[.02,.68,-.1],[.16,.38,.22]])
      mesh(new THREE.SphereGeometry(.07,6,5).translate(x+dx,dy,z+dz),mat.capViolet,g,{cast:false});
  },
  ore(x,z){
    const g=groupAt(x,z);
    rubble(x,z,4,.22);
    mesh(mergeGeometries([[0,0,.2,0],[.17,.08,.12,.5],[-.16,.05,.11,-.45]].map(([dx,dz,r,lean])=>
      new THREE.OctahedronGeometry(r).scale(.55,1.7,.55).rotateZ(lean).translate(x+dx,r*1.5,z+dz))),mat.crystal,g);
  },
  trader(x,z,area){
    // A hooded peddler behind a pack of wares.
    const g=groupAt(x,z);
    mesh(block(.6,.04,.44,x,0,z+.14,1),mat.velvet,g);
    for(const [dx,paint] of [[-.18,mat.red],[0,mat.green],[.18,mat.gold]])
      mesh(new THREE.CylinderGeometry(.05,.065,.16,7).translate(x+dx,.12,z+.24),paint,g);
    mesh(new THREE.ConeGeometry(.3,.8,9).translate(x,.4,z-.16),mat.moss,g);
    mesh(new THREE.SphereGeometry(.14,8,6).translate(x,.84,z-.14),mat.cushion,g);
    mesh(new THREE.ConeGeometry(.2,.32,9).translate(x,1.03,z-.18),mat.darkWood,g);
    mesh(block(.3,.4,.24,x+.28,0,z-.24,1),mat.wood,g);
    candles(x-.32,z+.05,0,1,.02);
    lamp(area,x,1.5,z+.4,{color:0xffd27a,power:6,reach:6});
  },
  lever(x,z,area,prop){
    const g=groupAt(x,z),sign={moon:mat.cream,star:mat.gold,sun:mat.red,skull:mat.bone,crown:mat.gold,eye:mat.blue};
    mesh(block(.5,.26,.4,x,0,z,1.2),mat.carved,g);
    mesh(box(.26,.14,.03,x,.07,z+.21),sign[prop.symbol]??mat.blue,g,{cast:false});
    const arm=new THREE.Group();arm.position.set(x,.26,z);arm.rotation.z=.55;g.add(arm);
    mesh(new THREE.CylinderGeometry(.03,.03,.5,6).translate(0,.25,0),mat.iron,arm);
    mesh(new THREE.SphereGeometry(.07,8,6).translate(0,.52,0),sign[prop.symbol]??mat.blue,arm);
    // Its own group, so pulling it moves only the arm.
    arm.userData.moving=true;
    levers.push({arm,room:prop.room,symbol:prop.symbol});
  },
  fountain(x,z,area){
    const g=groupAt(x,z);
    mesh(mergeGeometries([new THREE.CylinderGeometry(.46,.4,.26,12).translate(x,.13,z),new THREE.CylinderGeometry(.09,.13,.56,8).translate(x,.5,z),
      new THREE.CylinderGeometry(.19,.09,.12,10).translate(x,.82,z)]),mat.carved,g);
    mesh(new THREE.CylinderGeometry(.39,.39,.02,12).translate(x,.265,z),mat.crystal,g,{cast:false});
    mesh(new THREE.OctahedronGeometry(.09).translate(x,.98,z),mat.crystal,g,{cast:false});
    lamp(area,x,1.3,z,{color:0x8fd8ff,power:6,reach:6});
  },
  shrine(x,z,area){
    const g=groupAt(x,z);
    mesh(mergeGeometries([block(.82,.14,.82,x,0,z,1.5),block(.56,.36,.56,x,.14,z,1.5)]),mat.carved,g);
    standee(g,art.frame('angel_idle',false,0),x,.5,z);
    flame(g,x-.3,.5,z+.3,.2,0x7fd8ff);flame(g,x+.3,.5,z-.3,.2,0x7fd8ff);
    lamp(area,x,1.5,z,{color:0x8fd0ff,power:6,reach:7});
  },
};
const chestLids=new Map();
// Body, lid, bands and clasp of each grade of chest, so its worth shows from across the room.
const CHESTS={wooden:['wood','darkWood','iron','iron'],iron:['iron','iron','carved','carved'],gilded:['gold','gold','red','red'],lord:['wood','darkWood','gold','gold']};
function chest({id,x,z,boss,grade=boss?'lord':'wooden'}){
  const g=new THREE.Group();g.position.set(x+.5,0,z+.5);g.userData.chest=id;g.scale.setScalar(boss?1.25:1);
  groupAt(x,z).add(g);
  const [body,cover,trim,clasp]=CHESTS[grade].map(name=>mat[name]);
  mesh(block(.62,.3,.44,0,0,0),body,g);
  mesh(mergeGeometries([-.22,.22].map(px=>block(.07,.32,.46,px,0,0))),trim,g);
  const lid=new THREE.Group();lid.position.set(0,.3,-.22);g.add(lid);
  mesh(block(.64,.16,.46,0,0,.22),cover,lid);
  mesh(mergeGeometries([-.22,.22].map(px=>block(.08,.18,.48,px,0,.22))),trim,lid);
  mesh(block(.1,.1,.04,0,-.03,.46),clasp,lid);
  chestLids.set(id,{group:g,lid,open:false});
}
function sconce({x,z,dx,dz}){
  const area=areaAt(x,z),group=new THREE.Group(),px=x+.5+dx*.4,pz=z+.5+dz*.4;
  const wall=(x+dx)+','+(z+dz);
  groups[area].add(group);
  // Underground there are no torches: crystals grow out of the rock and give their own light.
  if(floor.theme==='underdark'){
    for(const [along,h,r] of [[0,1.12,.14],[.17,.92,.09],[-.15,.98,.08]])
      mesh(new THREE.OctahedronGeometry(r).scale(.6,1.6,.6).translate(px+(dx?0:along),h,pz+(dz?0:along)),mat.crystal,group,{cast:false});
    lamp(area,x+.5+dx*.2,1.3,z+.5+dz*.2,{color:0x66d8d0,power:5,reach:6,wall});
    sconceGroups.push({source:sources.at(-1),group});
    return;
  }
  mesh(mergeGeometries([new THREE.BoxGeometry(.09,.3,.09).translate(px,1,pz),new THREE.BoxGeometry(dx?.2:.14,.08,dz?.2:.14).translate(px+dx*.03,1.15,pz+dz*.03)]),mat.iron,group,{cast:false});
  flame(group,px,1.3,pz,.45);
  lamp(area,x+.5+dx*.22,1.55,z+.5+dz*.22,{power:6,reach:7,wall});
  sconceGroups.push({source:sources.at(-1),group});
}
/** A window on the night, or a picture: things that hang on a wall and go when it does. */
const DECOR={
  window(face){
    face(box(.66,.68,.05,0,.56,.025),mat.darkWood);
    face(box(.52,.54,.02,0,.63,.055),mat.night);
    face(mergeGeometries([box(.04,.54,.03,0,.63,.06),box(.52,.04,.03,0,.88,.06)]),mat.darkWood);
    face(mergeGeometries([-.34,.34].map(x=>box(.14,.72,.06,x,.56,.07))),mat.velvet);
    face(box(.86,.05,.08,0,1.27,.06),mat.gold);
  },
  painting(face){
    face(box(.62,.48,.05,0,.66,.025),mat.gold);
    face(box(.5,.36,.02,0,.72,.055),mat.night);
    face(box(.5,.16,.03,0,.72,.06),mat.moss);
    face(box(.09,.09,.03,.13,.95,.06),mat.cream);
  },
};
function decor({kind,x,z,dx,dz}){
  const group=new THREE.Group(),area=areaAt(x,z);
  groups[area].add(group);
  DECOR[kind]((geometry,material)=>mesh(geometry.rotateY(Math.atan2(-dx,-dz)).translate(x+.5+dx*.5,0,z+.5+dz*.5),material,group,{cast:false}));
  sconceGroups.push({source:{area,wall:(x+dx)+','+(z+dz)},group});
}
const TONES={red:['#7c2a2c','#b4493c','#e0b45a'],green:['#35543a','#5d7f4c','#d8c07a'],blue:['#2c3f6b','#48639a','#d8b466'],ochre:['#8a5a28','#b9823a','#e8cf8c']};
/** A woven rug: a border, a band inside it and a diamond in the middle; round ones are rings. */
function rug({x,z,w,d,tone,round},order=0){
  const [ground,field,thread]=TONES[tone],width=w*16,depth=d*16;
  const texture=painted(c=>{
    if(round){
      const ring=(colour,r)=>{c.fillStyle=colour;c.beginPath();c.ellipse(width/2,depth/2,r,r*depth/width,0,0,Math.PI*2);c.fill();};
      [[ground,.48],[thread,.43],[field,.39],[ground,.24],[thread,.12],[field,.08]].forEach(([colour,r])=>ring(colour,r*width));
      return;
    }
    const fill=(colour,inset)=>{c.fillStyle=colour;c.fillRect(inset,inset,width-inset*2,depth-inset*2);};
    fill(ground,1);fill(thread,3);fill(ground,4);fill(field,7);
    c.fillStyle=thread;for(let i=2;i<width-2;i+=3){c.fillRect(i,0,1,1);c.fillRect(i,depth-1,1,1);}
    const cx=width/2,cy=depth/2,reach=Math.min(width,depth)/2-10;
    for(const [colour,r] of [[thread,reach],[ground,reach-2],[thread,reach/3]]){
      c.fillStyle=colour;
      for(let row=-Math.floor(r);row<=r;row++){const half=Math.round(r-Math.abs(row));c.fillRect(cx-half,cy+row,half*2,1);}
    }
  },width,depth);
  const cloth=mesh(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({map:texture,alphaTest:.5}),groupAt(x,z),{cast:false});
  // Each a hair higher than the last: two that overlap lie one on the other instead of flickering.
  cloth.position.set(x+w/2,.016+order*.0003,z+d/2);
}
/** A red runner down the long way of the lord's hall. */
function throneRug(room){
  const long=Math.max(room.w,room.d)-4,turned=room.w>room.d;
  if(long<3)return;
  const texture=painted(c=>art.fittings.rug(c,0,0,48,long*16),48,long*16);
  const cloth=mesh(new THREE.PlaneGeometry(3,long).rotateX(-Math.PI/2).rotateY(turned?Math.PI/2:0),new THREE.MeshLambertMaterial({map:texture}),groups[room.index],{cast:false});
  cloth.position.set(room.x+room.w/2,.016,room.z+room.d/2);
}

/** One draw per material per area. */
function bake(group){
  group.updateMatrixWorld(true);
  const batches=new Map(),spent=[];
  const walk=node=>{
    // Chests open and lamps hide, so their parts stay their own.
    if(node!==group&&(node.userData.chest||node.userData.breakable||node.userData.moving)||sconceGroups.some(entry=>entry.group===node))return;
    for(const child of node.children)walk(child);
    if(!node.isMesh||standees.includes(node)||node.material.transparent||node.material.alphaTest)return;
    const source=node.geometry,geometry=new THREE.BufferGeometry();
    for(const name of ['position','normal','uv',...(node.material.vertexColors?['color']:[])]){
      const from=source.attributes[name],size=name==='uv'?2:3,values=new Float32Array(source.attributes.position.count*size);
      if(from)for(let i=0;i<from.count;i++)for(let c=0;c<size;c++)values[i*size+c]=from.getComponent(i,c);
      geometry.setAttribute(name,new THREE.BufferAttribute(values,size));
    }
    geometry.setIndex(source.index?Array.from(source.index.array):Array.from({length:source.attributes.position.count},(_,i)=>i));
    geometry.applyMatrix4(node.matrixWorld);
    const id=node.material.uuid+':'+node.castShadow;
    if(!batches.has(id))batches.set(id,{material:node.material,cast:node.castShadow,parts:[]});
    batches.get(id).parts.push(geometry);spent.push(node);
  };
  walk(group);
  for(const node of spent){node.removeFromParent();node.geometry.dispose();}
  for(const {material,cast,parts} of batches.values())mesh(mergeGeometries(parts),material,group,{cast});
}

// ---------- doors ----------
export let doors=[];
function hang({id,x1,y1,x2,y2,cell,room,side:wallSide}){
  // A door spans two squares; each leaf is one.
  const flanks=x1===x2?[cell.x+','+(cell.z-1),cell.x+','+(cell.z+2)]:[(cell.x-1)+','+cell.z,(cell.x+2)+','+cell.z];
  const g=new THREE.Group(),frame=new THREE.Group(),turned=x1===x2;
  for(const item of [g,frame]){item.position.set((x1+x2)/2,0,(y1+y2)/2);item.rotation.y=turned?Math.PI/2:0;world.add(item);}
  // The doorway square is part of the wall: this is which way into it the door's own edge looks.
  const into={north:-1,south:1,west:-1,east:1}[wallSide]??0;
  const leaves=[-1,1].map(side=>{
    const hinge=new THREE.Group();hinge.position.set(side*.88,0,into*.08);hinge.scale.x=.88;g.add(hinge);
    if(floor.theme==='underdark'){
      // A curtain of hanging roots, ragged at the hem, that parts when pushed.
      for(let i=0;i<8;i++){
        const hang=1.45-((i*5+side+7)%4)*.07;
        mesh(new THREE.BoxGeometry(.115,hang,.07+(i%2)*.04).translate(-side*(.062+i*.125),1.45-hang/2,(i%3-1)*.03),i%3===1?mat.moss:mat.root,hinge);
      }
      for(const i of [1,4,6])mesh(new THREE.SphereGeometry(.05,6,4).translate(-side*(.062+i*.125),.45+(i%3)*.3,.08),mat.capTeal,hinge,{cast:false});
    }else{
      for(let i=0;i<6;i++)mesh(new THREE.BoxGeometry(.158,1.45,.11).translate(-side*(.084+i*.165),.725,0),i%3===1?mat.darkWood:mat.wood,hinge);
      for(const y of [.3,1.15])mesh(new THREE.BoxGeometry(.98,.09,.14).translate(-side*.5,y,0),mat.iron,hinge);
      mesh(new THREE.BoxGeometry(.07,.12,.16).translate(-side*.9,.74,0),mat.gold,hinge);
    }
    return {hinge,side};
  });
  // Stone posts just inside the opening, and over it the wall carries straight on.
  mesh(mergeGeometries([-1,1].map(side=>block(.12,1.45,.16,side*.94,0,into*.06,1.4))),mat.cap,frame);
  const lintel=new THREE.Group();frame.add(lintel);
  mesh(block(2,.1,1,0,WALL-.3,into*.5,1.4),mat.wall,lintel);
  mesh(block(2,.13,1.03,0,WALL-.2,into*.5,1.4),mat.cap,lintel);
  g.visible=frame.visible=false;
  return {id,flanks,edge:{x:(x1+x2)/2,z:(y1+y2)/2},areas:[areaAt(cell.x,cell.z),room],group:g,frame,lintel,leaves,open:false,cut:false,swing:0};
}
/** Open or shut each door as the game's walls say. */
export function setDoors(states=[]){
  for(const door of doors){
    const isOpen=states.find(entry=>entry.id===door.id)?.state==='open';
    if(isOpen!==door.open){door.open=isOpen;door.lintel.visible=!isOpen&&!door.cut;shadowsDirty=true;}
  }
}
/** Raise the lids of emptied chests. */
export function setChests(markers=[]){
  for(const [id,entry] of chestLids){
    const open=Boolean(markers.find(marker=>marker.id===id)?.looted);
    if(open!==entry.open){entry.open=open;entry.lid.rotation.x=open?-1.9:0;shadowsDirty=true;}
  }
}
/** Take away what has been smashed, leaving its pieces; a fresh delve puts it all back. */
export function setBroken(broken={}){
  for(const [key,entry] of breakables){
    const gone=Boolean(broken[key]);
    if(gone!==entry.group.visible)continue;
    entry.group.visible=!gone;shadowsDirty=true;
    if(gone&&!entry.litter){
      const parent=groups[areaAt(entry.x,entry.z)];
      entry.litter=new THREE.Group();parent.add(entry.litter);
      host=entry.litter;rubble(entry.x+.5,entry.z+.5,7,.3);host=null;
    }else if(!gone&&entry.litter){
      entry.litter.traverse(node=>node.geometry?.dispose());entry.litter.removeFromParent();entry.litter=null;
    }
  }
}
/** A bright speck over each thing lying on the floor, so spills are not missed. */
const glints=new Map();
export function setDrops(spots=[]){
  const here=new Set(spots.map(spot=>spot.id));
  for(const [id,item] of glints)if(!here.has(id)){item.geometry.dispose();item.removeFromParent();glints.delete(id);}
  for(const {id,x,z} of spots){
    if(glints.has(id)||areaAt(x,z)<0)continue;
    const item=mesh(new THREE.OctahedronGeometry(.09),mat.gold,groups[areaAt(x,z)],{cast:false});
    item.position.set(x+.5,.34,z+.5);item.userData.moving=true;glints.set(id,item);
  }
}
/** Levers that have been pulled lean the other way. */
export function setLevers(states={}){
  for(const {arm,room,symbol} of levers){
    const tilt=states['puzzle-'+room]?.pulled?.includes(symbol)?-.55:.55;
    if(arm.rotation.z!==tilt){arm.rotation.z=tilt;shadowsDirty=true;}
  }
}
/** The chest under a ray, if any. */
export function chestUnder(raycaster){
  for(const [id,{group}] of chestLids)if(shown[areaAt(Math.floor(group.position.x),Math.floor(group.position.z))]&&raycaster.intersectObject(group,true).length)return id;
  return null;
}

// ---------- what the party knows ----------
let mask=null;
/** Show each room and passage once the game says one of its squares has been seen. */
export function setSeen(seen){
  let changed=false;
  for(const [id,list] of cells.entries()){
    const next=list.some(([x,z])=>seen(x,z));
    if(next===shown[id])continue;
    shown[id]=next;groups[id].visible=next;changed=true;
  }
  if(!changed)return;
  for(const door of doors)door.group.visible=door.frame.visible=door.areas.some(area=>shown[area]);
  const c=mask.getContext('2d');c.clearRect(0,0,mask.width,mask.height);c.fillStyle='#000';
  for(const [id,list] of cells.entries())if(shown[id])for(const [x,z] of list)c.fillRect(x,z,1,1);
  buildWalls();
}
export const areaShown=(x,z)=>shownAt(Math.floor(x),Math.floor(z));
export function turn(direction){view.goal+=direction*Math.PI/2;buildWalls();}

// ---------- markings on the floor ----------
/** The game paints paths, spell areas and the like onto a flat canvas; this lays it on the floor. */
export const decal=document.createElement('canvas');
const decalTexture=new THREE.CanvasTexture(decal);
decalTexture.colorSpace=THREE.SRGBColorSpace;
decalTexture.magFilter=decalTexture.minFilter=THREE.NearestFilter;decalTexture.generateMipmaps=false;
function layDecal(){
  decal.width=floor.cols*DOTS;decal.height=floor.rows*DOTS;
  const sheet=new THREE.Mesh(new THREE.PlaneGeometry(floor.cols,floor.rows).rotateX(-Math.PI/2).translate(floor.cols/2,.03,floor.rows/2),
    new THREE.MeshBasicMaterial({map:decalTexture,transparent:true,depthWrite:false}));
  world.add(sheet);
  // A faint second pass where furniture or a wall is in the way, so a marked square is never swallowed.
  const ghost=new THREE.Mesh(sheet.geometry,new THREE.MeshBasicMaterial({map:decalTexture,transparent:true,opacity:.4,depthFunc:THREE.GreaterDepth,depthWrite:false}));
  ghost.renderOrder=4;world.add(ghost);
}
// Flat marks must not hang in the dark beyond what is on show.
export function clipDecal(){
  const g=decal.getContext('2d');g.save();g.setTransform(1,0,0,1,0,0);
  g.imageSmoothingEnabled=false;g.globalCompositeOperation='destination-in';g.drawImage(mask,0,0,decal.width,decal.height);
  g.restore();
}
let decalSize='';
export function decalChanged(){
  const size=decal.width+'x'+decal.height;
  if(size!==decalSize){decalTexture.dispose();decalSize=size;}
  decalTexture.needsUpdate=true;
}

// ---------- loop ----------
let last=performance.now(),running=0,tick=null,sorted=0;
function frame(now){
  running=requestAnimationFrame(frame);
  const dt=Math.min(.05,(now-last)/1000);last=now;
  const t=now/1000;
  view.azimuth+=(view.goal-view.azimuth)*Math.min(1,dt*9);
  tick?.(dt,t);
  placeCamera();
  for(const door of doors){
    const goal=door.open?1:0;
    if(door.swing!==goal){
      door.swing=THREE.MathUtils.clamp(door.swing+Math.sign(goal-door.swing)*dt*1.5,0,1);
      for(const {hinge,side} of door.leaves)hinge.rotation.y=-side*door.swing*1.7;
      shadowsDirty=true;
    }
  }
  for(const f of flames){f.item.material.map=licks[Math.floor(t*9+f.phase)%3];f.item.scale.set(f.w,f.h,1);}
  for(const item of standees)item.rotation.y=view.azimuth;
  for(const item of glints.values()){item.rotation.y=t*2;item.position.y=.34+Math.sin(t*3+item.position.x)*.06;}
  if(now-sorted>150){sorted=now;assignLamps();}
  for(const slot of pool){
    slot.fade=Math.min(1,slot.fade+dt*2.5);
    slot.light.intensity=slot.source?slot.fade*slot.source.power*(1+Math.sin(t*9+slot.phase)*.06+Math.sin(t*17+slot.phase*3)*.045):0;
  }
  if(shadowsDirty){renderer.shadowMap.needsUpdate=true;shadowsDirty=false;}
  draw();
}
/** Draw until stopped, calling `each` before every frame. */
export function start(each){
  tick=each;shadowsDirty=true;
  if(!running){last=performance.now();running=requestAnimationFrame(frame);}
}
export function stop(){cancelAnimationFrame(running);running=0;tick=null;}

/** Take down the floor on show. Shared art and materials stay. */
function clear(){
  const made=new Set(Object.values(mat??{}));
  world.traverse(node=>{
    node.geometry?.dispose();
    for(const material of [node.material].flat())if(material&&!made.has(material)){
      if(material.map&&!licks.includes(material.map)&&material.map!==glow&&material.map!==decalTexture)material.map.dispose();
      material.dispose();
    }
  });
  world.clear();walls.clear();
  for(const list of [flames,sources,standees,sconceGroups])list.length=0;
  chestLids.clear();cut.clear();carried.clear();
  breakables.clear();levers.length=0;glints.clear();host=null;
  doors=[];
  for(const slot of pool){slot.source=null;slot.fade=0;slot.light.intensity=0;}
}

let loaded=null;
const painted_=new Map();
/** Put up a floor: a generated one, or a place drawn by hand in the same shape. */
export async function build(next){
  await (loaded??=art.load().catch(error=>{loaded=null;throw error;}));
  if(!licks){
    licks=[0,1,2].map(i=>painted(c=>art.flame(c,8,15,i/9),16));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#fff');g.addColorStop(.35,'#ffffffaa');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,64,64);
    glow=new THREE.CanvasTexture(canvas);
  }
  if(floor)clear();
  floor=next;seed=(floor.seed%2147483000)+11;
  const style=floor.style==='tavern'?'tavern':floor.theme==='underdark'?'underdark':'keep';
  if(!painted_.has(style))painted_.set(style,materials(style));
  mat=painted_.get(style);
  const [above,below,fill,colour,strength]=DAYLIGHT[style];
  sky.color.set(above);sky.groundColor.set(below);sky.intensity=fill;moon.color.set(colour);moon.intensity=strength;
  world.add(walls);
  const count=Math.max(...floor.area.flat())+1;
  cells=Array.from({length:count},()=>[]);
  floor.area.forEach((line,z)=>line.forEach((area,x)=>{if(area>=0)cells[area].push([x,z]);}));
  groups=cells.map(()=>{const group=new THREE.Group();group.visible=false;world.add(group);return group;});
  shown=cells.map(()=>false);
  mask=document.createElement('canvas');mask.width=floor.cols;mask.height=floor.rows;
  decalSize='';
  layFloor();layDecal();
  for(const prop of floor.props){
    const key=prop.x+':'+prop.z;
    if(floor.fixtures&&BREAKABLE[prop.kind]){
      host=new THREE.Group();host.userData.breakable=key;
      groups[areaAt(prop.x,prop.z)].add(host);
      breakables.set(key,{group:host,x:prop.x,z:prop.z,litter:null});
    }
    // A lever's symbol is written on its fixture.
    const fixture=floor.fixtures?.find(entry=>entry.x===prop.x&&entry.z===prop.z);
    FURNITURE[prop.kind]?.(prop.x+.5,prop.z+.5,areaAt(prop.x,prop.z),fixture?{...prop,...fixture}:prop);
    host=null;
  }
  for(const entry of floor.chests)chest(entry);
  for(const entry of floor.sconces)sconce(entry);
  for(const {kind,x,z} of floor.litter){
    if(kind==='bones')bones(x+.5,z+.5,5,1);
    else rubble(x+.5,z+.5,kind==='cobweb'?4:7);
  }
  for(const room of floor.rooms)if(room.type==='boss'&&style==='keep')throneRug(room);
  (floor.rugs??[]).forEach(rug);
  for(const entry of floor.decor??[])decor(entry);
  // A soft fill over each room, so one whose lamps all hang on the near walls is not left black.
  const soft=style==='underdark'?0xc9b8cc:0xffc596;
  const glowing=style==='underdark'?14:9;
  for(const room of floor.rooms)lamp(room.index,room.x+room.w/2,2.6,room.z+room.d/2,{color:soft,power:glowing,reach:Math.max(room.w,room.d)});
  for(const {group} of breakables.values())bake(group);
  for(const group of groups)bake(group);
  doors=floor.doors.map(hang);
  view.azimuth=view.goal=Math.PI/4;view.zoom=1.35;
  // A lone room is shown whole; a floor opens on its party.
  const lone=floor.rooms.length===1&&floor.rooms[0];
  if(lone){view.target.set(lone.x+lone.w/2,0,lone.z+lone.d/2);view.zoom=Math.min(1.35,15/Math.max(lone.w,lone.d));}
  else view.target.set(floor.start[0][0]+.5,0,floor.start[0][1]+.5);
}
