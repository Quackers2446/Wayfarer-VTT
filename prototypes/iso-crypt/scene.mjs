// Everything you see of the crypt itself: stone, props, doors, light and the camera.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {COLS,ROWS,CELL,DOORS,at,key,isOpen,roomOf,roomCount} from './plan.mjs';

export {THREE};
/** `?style=isopixel`: the same crypt drawn as pixel art. */
export const PIXEL=new URLSearchParams(location.search).get('style')==='isopixel';
/** Rendered pixels to one square in that look; a 16-wide sprite is two thirds of a square. */
export const DOTS=24;
const art=PIXEL?await import('/prototypes/pixel-crypt/art.mjs'):null;
if(art)await art.load();
const WALL=1.75,LOW=.32,ELEVATION=THREE.MathUtils.degToRad(42);
let seed=11;
const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
const between=(a,b)=>a+(b-a)*rand();
const asset=path=>new URL('./assets/'+path,import.meta.url).href;

// ---------- renderer ----------
export const renderer=new THREE.WebGLRenderer({antialias:!PIXEL,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate=false;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=PIXEL?1.75:1.4;
export const scene=new THREE.Scene();
scene.background=new THREE.Color(0x07080a);
let shadowsDirty=true;
export const redrawShadows=()=>{shadowsDirty=true;};

export const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,200);
export const view={azimuth:Math.PI/4,goal:Math.PI/4,zoom:1,target:new THREE.Vector3(8.5,0,14.5),span:15,width:1,height:1};
export function placeCamera(){
  const aspect=view.width/view.height,half=view.span/2/view.zoom;
  Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
  camera.updateProjectionMatrix();
  camera.position.set(Math.sin(view.azimuth)*Math.cos(ELEVATION),Math.sin(ELEVATION),Math.cos(view.azimuth)*Math.cos(ELEVATION))
    .multiplyScalar(60).add(view.target);
  camera.lookAt(view.target);
  camera.updateMatrixWorld();
  if(PIXEL){
    // Move the camera a whole rendered pixel at a time, so edges do not crawl while panning.
    for(const column of [0,1]){
      const axis=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,column),along=view.target.dot(axis);
      camera.position.addScaledVector(axis,Math.round(along*DOTS)/DOTS-along);
    }
    camera.updateMatrixWorld();
  }
}
/** Screen pixels to one square. */
export const pixelsPerUnit=()=>view.height*view.zoom/view.span;
/** Slide the view by screen pixels, keeping the floor under the pointer. */
export function panBy(dx,dy){
  const scale=1/pixelsPerUnit(),sin=Math.sin(view.azimuth),cos=Math.cos(view.azimuth),tilt=1/Math.sin(ELEVATION);
  view.target.x=THREE.MathUtils.clamp(view.target.x-(dx*cos+dy*tilt*sin)*scale,0,COLS);
  view.target.z=THREE.MathUtils.clamp(view.target.z-(-dx*sin+dy*tilt*cos)*scale,0,ROWS);
}

const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:2}));
composer.addPass(new RenderPass(scene,camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1,1),.55,.45,1.05));
composer.addPass(new OutputPass());
composer.setPixelRatio(renderer.getPixelRatio());
export function resize(width,height){
  view.width=Math.max(1,width);view.height=Math.max(1,height);
  if(PIXEL){matchDots();return;}
  renderer.setSize(view.width,view.height,false);composer.setSize(view.width,view.height);
}

// ---------- the pixel look: dark edges and a short run of colours ----------
const small=PIXEL?new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthTexture:new THREE.DepthTexture(1,1)}):null;
const finish=PIXEL?new THREE.ShaderMaterial({
  uniforms:{image:{value:small.texture},depth:{value:small.depthTexture},step:{value:new THREE.Vector2()}},
  vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D image,depth;uniform vec2 step;varying vec2 at;
    void main(){
      float here=texture2D(depth,at).x,behind=0.;
      behind=max(behind,texture2D(depth,at+vec2(step.x,0.)).x-here);behind=max(behind,texture2D(depth,at-vec2(step.x,0.)).x-here);
      behind=max(behind,texture2D(depth,at+vec2(0.,step.y)).x-here);behind=max(behind,texture2D(depth,at-vec2(0.,step.y)).x-here);
      gl_FragColor=vec4(texture2D(image,at).rgb*(behind>.0022?.42:1.),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec2 cell=mod(floor(gl_FragCoord.xy),2.);
      float dither=(cell.x*2.+cell.y*3.-cell.x*cell.y*4.)/4.-.375;
      gl_FragColor.rgb=floor(gl_FragColor.rgb*20.+.5+dither*.45)/20.;
    }`,
}):null;
const flat=new THREE.OrthographicCamera(-1,1,1,-1,0,1),screenScene=new THREE.Scene();
if(PIXEL)screenScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),finish));
let ratio=0;
/** Keep the render at DOTS pixels a square whatever the zoom. */
function matchDots(){
  const next=Math.min(1,DOTS/pixelsPerUnit());
  renderer.setPixelRatio(next);renderer.setSize(view.width,view.height,false);
  const size=renderer.getDrawingBufferSize(new THREE.Vector2());
  small.setSize(size.x,size.y);finish.uniforms.step.value.set(1/size.x,1/size.y);ratio=next;
}
function drawPixels(){
  if(Math.abs(Math.min(1,DOTS/pixelsPerUnit())-ratio)>1e-4)matchDots();
  renderer.setRenderTarget(small);renderer.render(scene,camera);
  renderer.setRenderTarget(null);renderer.render(screenScene,flat);
}

scene.add(new THREE.HemisphereLight(0x6f82b4,0x2a1d12,1.5));
const moon=new THREE.DirectionalLight(0x93a6da,1.1);
moon.position.set(-8,20,6);
scene.add(moon);

// ---------- loading ----------
const manager=new THREE.LoadingManager();
let progress=()=>{};
manager.onProgress=(_,done,total)=>progress(done/total);
const loaded=new Promise((resolve,reject)=>{manager.onLoad=resolve;manager.onError=url=>reject(Error('Could not load '+url));});
const textureLoader=new THREE.TextureLoader(manager),gltfLoader=new GLTFLoader(manager);

function surface(name,{tint=0xffffff,roughness=1,vertexColors=false}={}){
  const load=(file,colour)=>{
    const texture=textureLoader.load(asset('textures/'+name+'/'+file+'.jpg'));
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.anisotropy=8;
    if(colour)texture.colorSpace=THREE.SRGBColorSpace;
    return texture;
  };
  const arm=load('arm');
  return new THREE.MeshStandardMaterial({map:load('color',true),normalMap:load('normal'),aoMap:arm,roughnessMap:arm,
    color:tint,roughness,metalness:0,vertexColors});
}
/** A stone painted at tileset size, shown with hard edges. */
function stone(draw,width,repeat,{tint=0xffffff,vertexColors=false}={}){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=width;
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;draw(c);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;texture.repeat.set(repeat,repeat);
  return new THREE.MeshLambertMaterial({map:texture,color:tint,vertexColors});
}
const slabs=(base,light,dark)=>c=>{
  c.fillStyle=base;c.fillRect(0,0,16,16);c.fillStyle=dark;c.fillRect(0,7,16,1);c.fillRect(0,15,16,1);c.fillRect(5,0,1,7);c.fillRect(11,8,1,7);
  c.fillStyle=light;c.fillRect(0,0,5,1);c.fillRect(6,0,10,1);c.fillRect(0,8,11,1);c.fillRect(12,8,4,1);
};
const floorStone=PIXEL?stone(c=>{['floor_1','floor_1','floor_2','floor_1','floor_1','floor_3','floor_4','floor_1','floor_1']
    .forEach((name,i)=>art.tile(c,name,i%3*16,Math.floor(i/3)*16));},48,1,{tint:0xf4e8da,vertexColors:true}):surface('monastery_stone_floor',{tint:0xd8d2c8,vertexColors:true});
const wallStone=PIXEL?stone(c=>{for(const [x,y] of [[0,0],[16,0],[0,16],[16,16]])art.tile(c,'wall_mid',x,y);},32,1.4,{tint:0xf2e6da}):surface('medieval_blocks_05',{tint:0xcfc8bc});
const capStone=PIXEL?stone(slabs('#8d7a72','#b5a095','#4a3c3c'),16,1.4):surface('castle_wall_slates',{tint:0x8d8880});
const carved=PIXEL?stone(slabs('#8a8590','#aca6b0','#4d4858'),16,1.4):surface('rock_pitted_mossy',{tint:0xb9b4a8});
const iron=new THREE.MeshStandardMaterial({color:0x2a2724,roughness:.55,metalness:.75});
const wood=new THREE.MeshStandardMaterial({color:0x5a3a22,roughness:.8});
const bone=new THREE.MeshStandardMaterial({color:0xc9bd9f,roughness:.75});
const wax=new THREE.MeshStandardMaterial({color:0xd9cdae,roughness:.6,emissive:0x3a2a10});
const hollow=new THREE.MeshBasicMaterial({color:0x0a0806});

const modelNames=['wine_barrel_01','wooden_crate_01','wooden_crate_02','treasure_chest',
  'brass_candleholders','wooden_candlestick','wooden_lantern_01','brass_goblets','brass_pot_01','antique_ceramic_vase_01',
  'ceramic_vase_02','jug_01','wooden_table_02','round_wooden_table_01','wooden_stool_01','wooden_bookshelf_worn',
  'kite_shield','antique_estoc','wooden_axe_03','gothic_statue','marble_bust_01','stone_fire_pit','wooden_bucket_01'];
const models={};
for(const name of modelNames)gltfLoader.load(asset('models/'+name+'/model.gltf'),gltf=>{
  const object=gltf.scene;
  object.traverse(node=>{if(node.isMesh){node.castShadow=node.receiveShadow=true;}});
  const box=new THREE.Box3().setFromObject(object),centre=box.getCenter(new THREE.Vector3());
  object.position.set(-centre.x,-box.min.y,-centre.z);
  const holder=new THREE.Group();
  holder.add(object);
  holder.userData.size=box.getSize(new THREE.Vector3());
  models[name]=holder;
});

// ---------- rooms ----------
const rooms=Array.from({length:roomCount},()=>{const group=new THREE.Group();group.visible=false;scene.add(group);return {group,shown:false,fade:0};});
const roomAt=(x,z)=>rooms[roomOf.get(key(x,z))];
const groupAt=(x,z)=>roomAt(Math.floor(x),Math.floor(z))?.group??scene;
const floorHeight=()=>0;

// ---------- geometry helpers ----------
// Texture coordinates from world position, so neighbouring tiles join without seams.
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
export function mesh(geometry,material,parent=scene,{cast=true,receive=true}={}){
  const item=new THREE.Mesh(geometry,material);
  item.castShadow=cast;item.receiveShadow=receive;
  parent.add(item);
  return item;
}
function tinted(geometry,shade){
  const colours=new Float32Array(geometry.attributes.position.count*3).fill(shade);
  return geometry.setAttribute('color',new THREE.BufferAttribute(colours,3));
}

// ---------- floor ----------
for(const [id,room] of rooms.entries()){
  const tiles=[],lines=[];
  for(const [cell,owner] of roomOf){
    if(owner!==id)continue;
    const [x,z]=cell.split(',').map(Number),y=floorHeight(x,z);
    tiles.push(tinted(block(1,.2,1,x+.5,y-.2,z+.5,3),between(.82,1.05)));
    lines.push(x,y+.008,z,x+1,y+.008,z, x+1,y+.008,z,x+1,y+.008,z+1, x+1,y+.008,z+1,x,y+.008,z+1, x,y+.008,z+1,x,y+.008,z);
  }
  mesh(mergeGeometries(tiles),floorStone,room.group,{cast:false});
  const grid=new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),
    new THREE.LineBasicMaterial({color:0x000000,transparent:true,opacity:PIXEL?.12:.28,depthWrite:false}));
  room.group.add(grid);
}

// ---------- walls (cut away on the side facing the camera) ----------
const walls=new THREE.Group();
scene.add(walls);
const jitter=new Map();
function buildWalls(){
  for(const child of [...walls.children]){child.geometry.dispose();walls.remove(child);}
  const sx=Math.sign(Math.round(Math.sin(view.goal)*10)),sz=Math.sign(Math.round(Math.cos(view.goal)*10));
  const shown=(x,z)=>at(x,z)==='D'?[[x,z-1],[x,z+1],[x-1,z],[x+1,z]].some(([a,b])=>roomAt(a,b)?.shown):roomAt(x,z)?.shown;
  const bodies=[],caps=[];
  for(let z=0;z<ROWS;z++)for(let x=0;x<COLS;x++){
    if(at(x,z)!=='#')continue;
    let near=false;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)if((dx||dz)&&isOpen(x+dx,z+dz)&&shown(x+dx,z+dz))near=true;
    if(!near)continue;
    const front=[[x-sx,z],[x,z-sz],[x-sx,z-sz]].some(([a,b])=>isOpen(a,b)&&shown(a,b));
    if(!jitter.has(key(x,z)))jitter.set(key(x,z),between(-.07,.07));
    const height=front?LOW:WALL+jitter.get(key(x,z));
    bodies.push(block(1,height,1,x+.5,-.2,z+.5));
    caps.push(block(1.03,.13,1.03,x+.5,height-.2,z+.5,1.4));
    // A shallow pilaster breaks up long runs of full-height wall.
    if(!front&&(x+z)%4===0)for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
      if(!isOpen(x+dx,z+dz)||at(x+dx,z+dz)==='D'||!shown(x+dx,z+dz))continue;
      bodies.push(block(dx?.2:.46,height-.1,dz?.2:.46,x+.5+dx*.58,0,z+.5+dz*.58));
      caps.push(block(dx?.3:.58,.14,dz?.3:.58,x+.5+dx*.6,height-.15,z+.5+dz*.6,1.4));
    }
  }
  if(bodies.length){mesh(mergeGeometries(bodies),wallStone,walls);mesh(mergeGeometries(caps),capStone,walls);}
  shadowsDirty=true;
}

// ---------- flames and light ----------
function paint(size,draw){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  draw(canvas.getContext('2d'),size);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}
const glow=paint(64,(c,s)=>{const g=c.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);g.addColorStop(0,'#fff');g.addColorStop(.35,'#ffffffaa');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,s,s);});
const flames=[],lights=[];
const sprite=(color,boost,opacity=1)=>new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:new THREE.Color(color).multiplyScalar(boost),
  blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity}));
// Three hand-drawn flickers for the pixel look.
const licks=PIXEL?[0,1,2].map(i=>{
  const texture=paint(16,c=>art.flame(c,8,15,i/9));
  texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;return texture;
}):null;
function flame(parent,x,y,z,size,hue=0xff8a2a){
  if(PIXEL){
    const item=new THREE.Sprite(new THREE.SpriteMaterial({map:licks[0],transparent:true,alphaTest:.5}));
    item.position.set(x,y+.2*size,z);parent.add(item);
    const dots=(size>.3?16:8)/DOTS;
    flames.push({item,w:dots,h:dots,phase:rand()*9,licks});
    const halo=sprite(hue,.7,.45);halo.position.set(x,y+.1*size,z);halo.scale.setScalar(size*1.3);parent.add(halo);
    return;
  }
  for(const [color,boost,scale,lift] of [[hue,2.4,1,0],[0xffd27a,3.2,.55,-.02]]){
    const item=sprite(color,boost);
    item.position.set(x,y+lift*size,z);
    parent.add(item);
    flames.push({item,w:size*.5*scale,h:size*scale,phase:rand()*9});
  }
}
function light(x,y,z,{color=0xff9a4a,power=9,reach=9,shadow=false}={}){
  const item=new THREE.PointLight(color,0,reach,1.7);
  item.position.set(x,y,z);
  if(shadow){item.castShadow=true;item.shadow.mapSize.set(512,512);item.shadow.bias=-.004;item.shadow.normalBias=.03;item.shadow.radius=3;}
  scene.add(item);
  const entry={item,power,phase:rand()*9,room:roomAt(Math.floor(x),Math.floor(z))};
  lights.push(entry);
}

// ---------- hand-built scenery ----------
export const solid=new Set(),rough=new Set();
const block_=(x,z)=>solid.add(key(Math.floor(x),Math.floor(z)));
function pillar(x,z){
  const g=groupAt(x,z),y=floorHeight(x-.5,z-.5);
  mesh(mergeGeometries([block(.82,.2,.82,x,y,z,1.5),block(.64,.14,.64,x,y+.2,z,1.5),block(.66,.14,.66,x,y+1.75,z,1.5),block(.86,.2,.86,x,y+1.89,z,1.5)]),carved,g);
  mesh(new THREE.CylinderGeometry(.24,.29,1.45,10).translate(x,y+1.04,z),carved,g);
  block_(x,z);
}
function sarcophagus(x,z,turn=0,ajar=0){
  rough.add(key(Math.floor(x),Math.floor(z-.5)));rough.add(key(Math.floor(x),Math.floor(z+.5)));
  const g=new THREE.Group();
  g.position.set(x,floorHeight(Math.floor(x),Math.floor(z)),z);g.rotation.y=turn;
  groupAt(x,z).add(g);
  mesh(mergeGeometries([block(1,.14,1.95,0,0,0,1.4),block(.84,.42,1.78,0,.14,0,1.4)]),carved,g);
  const lid=new THREE.Group();lid.position.set(ajar*.2,.56,ajar*.06);lid.rotation.y=ajar*.13;g.add(lid);
  mesh(block(.98,.12,1.92,0,0,0,1.2),carved,lid);
  // A plain stone effigy lying on the lid.
  mesh(new THREE.CapsuleGeometry(.17,.85,4,10).rotateX(Math.PI/2).scale(1.15,.6,1).translate(0,.2,.1),carved,lid);
  mesh(new THREE.SphereGeometry(.14,12,9).translate(0,.24,-.68),carved,lid);
  if(ajar)mesh(new THREE.BoxGeometry(.6,.02,1.5).translate(0,.555,0),hollow,g,{cast:false});
}
function skull(parent,x,y,z,turn,size=1){
  const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=turn;g.scale.setScalar(size);parent.add(g);
  mesh(new THREE.SphereGeometry(.085,12,9).scale(1,.92,1.08).translate(0,.085,0),bone,g);
  mesh(new THREE.BoxGeometry(.09,.045,.07).translate(0,.028,.06),bone,g);
  for(const side of [-1,1])mesh(new THREE.SphereGeometry(.024,8,6).translate(side*.033,.088,.085),hollow,g,{cast:false,receive:false});
}
export function bones(x,z,count=7,skulls=2){
  const g=new THREE.Group(),y=floorHeight(Math.floor(x),Math.floor(z));
  for(let i=0;i<count;i++){
    const length=between(.16,.34),px=x+between(-.32,.32),pz=z+between(-.32,.32);
    const shaft=mergeGeometries([new THREE.CylinderGeometry(.018,.018,length,6),
      new THREE.SphereGeometry(.033,7,5).translate(0,length/2,0),new THREE.SphereGeometry(.033,7,5).translate(0,-length/2,0)]);
    mesh(shaft.rotateZ(Math.PI/2).rotateY(rand()*6).translate(px,y+.03+i*.006,pz),bone,g);
  }
  for(let i=0;i<skulls;i++)skull(g,x+between(-.3,.3),y+.02,z+between(-.3,.3),rand()*6,between(.9,1.15));
  groupAt(x,z).add(g);
  return g;
}
function rubble(x,z,count=12,spread=.45){
  const g=groupAt(x,z),stones=[];
  for(let i=0;i<count;i++){
    const r=between(.025,.11)*(i<2?1.8:1);
    stones.push(new THREE.DodecahedronGeometry(r).scale(1,.65,1).rotateY(rand()*6).translate(x+between(-spread,spread),r*.4,z+between(-spread,spread)));
  }
  mesh(worldUV(mergeGeometries(stones),1.2),carved,g);
}
function candles(x,z,y,count=5,spread=.22){
  const g=groupAt(x,z);
  for(let i=0;i<count;i++){
    const h=between(.07,.24),px=x+between(-spread,spread),pz=z+between(-spread,spread);
    mesh(new THREE.CylinderGeometry(.028,.033,h,8).translate(px,y+h/2,pz),wax,g);
    flame(g,px,y+h+.055,pz,.12);
  }
}
function torchStand(x,z,options){
  const g=groupAt(x,z);
  mesh(mergeGeometries([new THREE.CylinderGeometry(.16,.2,.07,10).translate(0,.035,0),
    new THREE.CylinderGeometry(.025,.035,1.25,8).translate(0,.68,0),
    new THREE.CylinderGeometry(.11,.055,.14,10).translate(0,1.36,0)]).translate(x,0,z),iron,g);
  flame(g,x,1.62,z,.55);
  light(x,1.72,z,options);
}
function brazier(x,z,options){
  const g=groupAt(x,z),y=floorHeight(Math.floor(x),Math.floor(z));
  const legs=[0,1,2].map(i=>new THREE.CylinderGeometry(.025,.025,.74,6).rotateZ(.2).translate(.2,.34,0).rotateY(i*Math.PI*2/3));
  mesh(mergeGeometries([...legs,new THREE.CylinderGeometry(.33,.17,.22,14,1,true).translate(0,.74,0),
    new THREE.CylinderGeometry(.17,.17,.03,14).translate(0,.64,0),new THREE.TorusGeometry(.33,.028,6,20).rotateX(Math.PI/2).translate(0,.85,0)])
    .translate(x,y,z),iron,g);
  for(const [dx,dz] of [[0,0],[.1,.07],[-.1,.04],[.02,-.1]])flame(g,x+dx,y+.98+rand()*.07,z+dz,.5);
  light(x,y+1.35,z,{power:11,...options});
  block_(x,z);
}
function cobweb(x,z,turn){
  const texture=cobweb.texture??=paint(256,(c,s)=>{
    c.strokeStyle='#ffffff';c.lineWidth=1.2;
    const rays=8;
    for(let i=0;i<=rays;i++){const a=i/rays*Math.PI/2;c.globalAlpha=.55;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*s,Math.sin(a)*s);c.stroke();}
    for(let r=26;r<s;r+=24){c.globalAlpha=.4;c.beginPath();for(let i=0;i<rays;i++){const a=i/rays*Math.PI/2,b=(i+1)/rays*Math.PI/2;
      c.moveTo(Math.cos(a)*r,Math.sin(a)*r);c.quadraticCurveTo(Math.cos((a+b)/2)*r*.86,Math.sin((a+b)/2)*r*.86,Math.cos(b)*r,Math.sin(b)*r);}c.stroke();}
  });
  const web=new THREE.Mesh(new THREE.PlaneGeometry(.9,.9).translate(.45,-.45,0),
    new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:.34,side:THREE.DoubleSide,depthWrite:false,color:0x9a9488}));
  web.position.set(x,1.45,z);web.rotation.set(0,turn,0);
  // The corner itself is on a wall line, so look to each side of it for the room it hangs in.
  const home=[[.3,.3],[-.3,.3],[.3,-.3],[-.3,-.3]].map(([dx,dz])=>groupAt(x+dx,z+dz)).find(group=>group!==scene);
  home?.add(web);
}
function rug(x,z,w,d){
  const texture=paint(512,(c,s)=>{
    c.fillStyle='#4a1114';c.fillRect(0,0,s,s);
    c.strokeStyle='#a8844a';c.lineWidth=14;c.strokeRect(34,14,s-68,s-28);
    c.lineWidth=4;c.strokeRect(62,36,s-124,s-72);
    c.fillStyle='#8c6a3a';
    for(let y=70;y<s-40;y+=62){c.save();c.translate(s/2,y);c.rotate(Math.PI/4);c.fillRect(-13,-13,26,26);c.restore();}
    for(let i=0;i<9000;i++){c.fillStyle=rand()<.5?'#00000024':'#ffffff0c';c.fillRect(rand()*s,rand()*s,between(1,5),between(1,4));}
  });
  const cloth=mesh(new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({map:texture,roughness:.95}),groupAt(x,z),{cast:false});
  cloth.position.set(x,.018,z);
}
const UNIT=1/1.524;
function prop(name,x,z,{turn=0,scale=1,y=null,blocks=true,tilt=0}={}){
  const item=models[name].clone(true);
  item.scale.setScalar(UNIT*scale);
  item.position.set(x,y??floorHeight(Math.floor(x),Math.floor(z)),z);
  item.rotation.set(tilt,turn,0,'YXZ');
  groupAt(x,z).add(item);
  if(blocks&&y===null)block_(x,z);
  return item;
}
const topOf=(name,scale=1)=>models[name].userData.size.y*UNIT*scale;

function furnish(){
  // Entry hall
  torchStand(5.4,14.45,{shadow:true});torchStand(11.6,16.55,{power:7});
  prop('wine_barrel_01',5.45,16.5);prop('wine_barrel_01',6.35,16.55,{turn:1.2,scale:.85});prop('wooden_crate_01',11.4,14.45,{turn:.2});
  prop('wooden_bucket_01',5.4,15.5,{blocks:false});rubble(9.5,16.6,14);bones(10.7,16.4,5,1);cobweb(5,14,0);

  // Chapel
  rug(8.5,11.6,1,2.6);
  for(const x of [7.5,15.5])for(const z of [6.5,11.5])pillar(x,z);
  sarcophagus(11.5,9,0,1);sarcophagus(9.7,9,0);sarcophagus(13.3,9,0);
  candles(10.6,10.55,.14,7);candles(12.4,10.55,.14,6);candles(11.5,7.35,.14,9,.45);
  for(const x of [8.5,14.5])for(const z of [7.5,10.5])brazier(x,z,{shadow:z>9});
  prop('gothic_statue',5.75,8.7,{turn:Math.PI/2,scale:.95});
  prop('marble_bust_01',9.6,5.45,{y:.62,scale:1.1});mesh(block(.6,.62,.6,9.6,0,5.45,1.2),carved,groupAt(9.6,5.5));block_(9.6,5.45);
  prop('marble_bust_01',14.6,5.45,{y:.62,scale:1.1,turn:.2});mesh(block(.6,.62,.6,14.6,0,5.45,1.2),carved,groupAt(14.6,5.5));block_(14.6,5.45);
  prop('antique_ceramic_vase_01',5.4,5.45,{blocks:false});prop('ceramic_vase_02',6.1,5.35,{turn:1,blocks:false});prop('antique_ceramic_vase_01',17.55,12.5,{scale:1.2,blocks:false});
  prop('kite_shield',7,5.14,{tilt:-.13,blocks:false});prop('antique_estoc',16.4,5.14,{tilt:-.1,blocks:false});
  bones(5.6,12.4,10,3);bones(17.4,5.6,6,2);rubble(16.6,11.7,18,.6);rubble(5.6,10.5,8);rubble(12.8,12.6,6);
  cobweb(5,5,0);cobweb(18,5,-Math.PI/2);cobweb(5,13,Math.PI/2);

  // Store room off the chapel
  prop('wooden_bookshelf_worn',20.6,9.3,{scale:.95});prop('wooden_bookshelf_worn',21.7,9.3,{scale:.95});
  prop('wine_barrel_01',23.45,9.55,{turn:.4});prop('wine_barrel_01',23.45,10.55,{turn:2});prop('wine_barrel_01',23.45,11.6,{turn:1,scale:.85});
  prop('wooden_crate_02',19.75,12.45,{turn:.1});prop('wooden_crate_01',21.1,12.5,{turn:-.3});
  prop('wooden_table_02',21.5,11,{scale:1.05,blocks:false});rough.add(key(21,11));const top=topOf('wooden_table_02',1.05);
  prop('brass_goblets',21.3,11,{y:top,turn:.5});prop('jug_01',21.85,10.95,{y:top});prop('wooden_lantern_01',21.6,11.15,{y:top,scale:.8});
  flame(groupAt(21.6,11.15),21.6,top+.17,11.15,.16);light(21.6,top+.75,11.15,{power:3.5,reach:7});
  prop('wooden_stool_01',20.6,11.3,{turn:.8,blocks:false});prop('wooden_stool_01',22.4,10.6,{turn:2.2,blocks:false});
  prop('brass_pot_01',23.4,12.5,{blocks:false});prop('wooden_axe_03',19.2,9.2,{tilt:-.25,blocks:false});
  {const g=groupAt(23.45,7.45);mesh(mergeGeometries([new THREE.CylinderGeometry(.16,.2,.07,10).translate(0,.035,0),new THREE.CylinderGeometry(.025,.035,1.25,8).translate(0,.68,0),new THREE.CylinderGeometry(.11,.055,.14,10).translate(0,1.36,0)]).translate(23.45,0,7.45),iron,g);flame(g,23.45,1.62,7.45,.55);}cobweb(24,7,Math.PI);

  // Vault
  mesh(block(2.6,.12,1.4,12.5,0,1.8,1.5),carved,groupAt(12.5,1.8));
  prop('treasure_chest',12.5,1.75,{y:.12,scale:1.25});block_(12.5,1.75);
  prop('brass_candleholders',10.2,1.45,{scale:1.1,blocks:false});prop('brass_candleholders',14.9,1.45,{scale:1.1,blocks:false});
  for(const x of [10.2,14.9])flame(groupAt(x,1.45),x,.66,1.45,.2);
  light(12.5,1.5,2.2,{power:9,reach:8,color:0xffb45a});
  const coin=new THREE.MeshStandardMaterial({color:0xd9a93a,metalness:.95,roughness:.3});
  for(let i=0;i<130;i++){
    const a=rand()*6.28,r=Math.sqrt(rand()),px=12.5+Math.cos(a)*r*1.5,pz=2.55+Math.sin(a)*r*.55;
    mesh(new THREE.CylinderGeometry(.045,.045,.014,10).rotateX(between(-.25,.25)).translate(px,.012+rand()*.03*(1-r),pz),coin,groupAt(px,pz),{cast:false});
  }
  prop('brass_goblets',13.9,2.6,{blocks:false,turn:2});prop('antique_ceramic_vase_01',15.5,3.45,{blocks:false});prop('ceramic_vase_02',9.5,3.4,{blocks:false});
  bones(9.7,1.5,8,2);cobweb(9,1,0);cobweb(16,1,-Math.PI/2);
}

// ---------- batching ----------
/** One draw per material per room. Every light redraws the scene six ways for its shadows. */
function bake(group){
  group.updateMatrixWorld(true);
  const batches=new Map(),spent=[];
  group.traverse(node=>{
    if(!node.isMesh||Array.isArray(node.material)||node.material.transparent||node.material.alphaTest)return;
    const source=node.geometry,geometry=new THREE.BufferGeometry();
    const names=['position','normal','uv',...(node.material.vertexColors?['color']:[])];
    for(const name of names){
      const from=source.attributes[name],size=name==='uv'?2:3,values=new Float32Array(source.attributes.position.count*size);
      if(from)for(let i=0;i<from.count;i++)for(let c=0;c<size;c++)values[i*size+c]=from.getComponent(i,c);
      geometry.setAttribute(name,new THREE.BufferAttribute(values,size));
    }
    geometry.setIndex(source.index?Array.from(source.index.array):Array.from({length:source.attributes.position.count},(_,i)=>i));
    geometry.applyMatrix4(node.matrixWorld);
    const id=node.material.uuid+':'+node.castShadow;
    if(!batches.has(id))batches.set(id,{material:node.material,cast:node.castShadow,parts:[]});
    batches.get(id).parts.push(geometry);spent.push(node);
  });
  for(const node of spent)node.removeFromParent();
  for(const {material,cast,parts} of batches.values())mesh(mergeGeometries(parts),material,group,{cast});
}

// ---------- doors ----------
export const doors=DOORS.map(({id,x,z,edge})=>{
  const middle=edge,g=new THREE.Group(),frame=new THREE.Group();g.position.set(x+.5,0,middle);scene.add(g,frame);
  const leaves=[-1,1].map(side=>{
    const hinge=new THREE.Group();hinge.position.x=side*.5;g.add(hinge);
    for(let i=0;i<3;i++)mesh(new THREE.BoxGeometry(.158,1.45,.11).translate(-side*(.084+i*.165),.725,0),wood,hinge);
    for(const y of [.3,1.15])mesh(new THREE.BoxGeometry(.48,.09,.14).translate(-side*.25,y,0),iron,hinge);
    mesh(new THREE.TorusGeometry(.055,.012,6,14).translate(-side*.4,.74,.08),iron,hinge);
    return {hinge,side};
  });
  mesh(mergeGeometries([-1,1].map(side=>block(.17,1.5,.4,x+.5+side*.58,0,middle,1.4))),capStone,frame);
  const lintel=mesh(block(1.34,.22,.46,x+.5,1.5,middle,1.4),capStone,frame);
  g.visible=frame.visible=false;
  return {id,x,z,edge,group:g,frame,lintel,leaves,open:false,swing:0};
});
/** Open or shut each door as the game's walls say. */
export function setDoors(states=[]){
  for(const door of doors){
    const open=states.find(entry=>entry.id===door.id)?.state==='open';
    if(open!==door.open){door.open=open;door.lintel.visible=!open;shadowsDirty=true;}
  }
}

// ---------- what the party knows ----------
/** Show the rooms with a square the game says has been seen; hide the rest. */
// Flat marks (cursor, previews) must not hang in the dark beyond the rooms on show.
export function clipDecal(){
  const g=decal.getContext('2d');g.save();g.setTransform(decal.width/(COLS*CELL),0,0,decal.height/(ROWS*CELL),0,0);
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)if(!rooms[roomOf.get(x+','+y)]?.shown)g.clearRect(x*CELL,y*CELL,CELL,CELL);
  g.restore();
}
export function setSeen(seen){
  let changed=false;
  for(const [id,room] of rooms.entries()){
    const shown=[...roomOf].some(([cell,owner])=>owner===id&&seen(...cell.split(',').map(Number)));
    if(shown===room.shown)continue;
    room.shown=shown;room.group.visible=shown;if(!shown)room.fade=0;changed=true;
  }
  if(!changed)return;
  for(const door of doors){
    const known=[[0,1],[0,-1],[1,0],[-1,0]].some(([dx,dz])=>roomAt(door.x+dx,door.z+dz)?.shown);
    door.group.visible=door.frame.visible=known;
  }
  buildWalls();
}
export function turn(direction){view.goal+=direction*Math.PI/2;buildWalls();}

// ---------- markings on the floor ----------
/** The game paints paths, spell areas and the like onto a flat canvas; this lays it on the floor. */
export const decal=document.createElement('canvas');
decal.width=COLS*CELL;decal.height=ROWS*CELL;
const decalTexture=new THREE.CanvasTexture(decal);
decalTexture.colorSpace=THREE.SRGBColorSpace;
if(PIXEL){decalTexture.magFilter=decalTexture.minFilter=THREE.NearestFilter;decalTexture.generateMipmaps=false;}
const decalMesh=new THREE.Mesh(new THREE.PlaneGeometry(COLS,ROWS).rotateX(-Math.PI/2).translate(COLS/2,.03,ROWS/2),
  new THREE.MeshBasicMaterial({map:decalTexture,transparent:true,depthWrite:false}));
scene.add(decalMesh);
// A faint second pass where furniture or a wall is in the way, so a marked square is never swallowed.
const decalGhost=new THREE.Mesh(decalMesh.geometry,new THREE.MeshBasicMaterial({map:decalTexture,transparent:true,opacity:.4,depthFunc:THREE.GreaterDepth,depthWrite:false}));
decalGhost.renderOrder=4;scene.add(decalGhost);
export function decalChanged(){
  if(decalTexture.image.width!==decal.width||decalTexture.image.height!==decal.height)decalTexture.dispose();
  decalTexture.needsUpdate=true;
}

// ---------- dust ----------
const dusts=rooms.map((room,id)=>{
  const cells=[...roomOf].filter(([,owner])=>owner===id).map(([cell])=>cell.split(',').map(Number));
  const points=new Float32Array(cells.length*2*3);
  for(let i=0;i<cells.length*2;i++){const [x,z]=cells[i%cells.length];points.set([x+rand(),between(.1,1.8),z+rand()],i*3);}
  const cloud=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(points,3)),
    new THREE.PointsMaterial({color:0xffc890,size:1.6,sizeAttenuation:false,transparent:true,opacity:.22,blending:THREE.AdditiveBlending,depthWrite:false}));
  cloud.visible=!PIXEL;room.group.add(cloud);
  return cloud;
});

// ---------- loop ----------
let last=performance.now(),frames=0,since=last,slow=0,running=0,tick=null;
const steps=[()=>setRatio(1),()=>setRatio(.8)];
function setRatio(ratio){
  const value=Math.min(devicePixelRatio,ratio);
  renderer.setPixelRatio(value);composer.setPixelRatio(value);resize(view.width,view.height);
}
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
  for(const f of flames){
    if(f.licks){f.item.material.map=f.licks[Math.floor(t*9+f.phase)%3];f.item.scale.set(f.w,f.h,1);continue;}
    const k=1+Math.sin(t*11+f.phase)*.12+Math.sin(t*23+f.phase*2)*.08;
    f.item.scale.set(f.w*(2-k),f.h*k,1);
  }
  for(const entry of lights){
    if(entry.room?.shown)entry.room.fade=Math.min(1,entry.room.fade+dt*.6);
    entry.item.intensity=(entry.room?entry.room.fade:1)*entry.power*(1+Math.sin(t*9+entry.phase)*.06+Math.sin(t*17+entry.phase*3)*.045);
  }
  for(const cloud of dusts){
    const position=cloud.geometry.attributes.position;
    for(let i=0;i<position.count;i++){
      const y=position.getY(i)+dt*.04;
      position.setXY(i,position.getX(i)+Math.sin(t*.4+i)*dt*.03,y>1.8?.1:y);
    }
    position.needsUpdate=true;
  }
  if(shadowsDirty){renderer.shadowMap.needsUpdate=true;shadowsDirty=false;}
  if(PIXEL)drawPixels();else composer.render();
  frames++;
  if(now-since>1000){
    slow=!PIXEL&&frames*1000/(now-since)<45&&!document.hidden?slow+1:0;
    if(slow>=3&&steps.length){steps.shift()();slow=0;}
    frames=0;since=now;
  }
}
/** Draw until stopped, calling `each` before every frame. */
export function start(each){
  tick=each;shadowsDirty=true;
  if(!running){last=since=performance.now();frames=0;running=requestAnimationFrame(frame);}
}
export function stop(){cancelAnimationFrame(running);running=0;tick=null;}

/** Load the art and build the crypt. */
export async function build(onProgress=()=>{}){
  progress=onProgress;
  await loaded;
  furnish();
  for(const room of rooms)bake(room.group);
}
