// A floor drawn as pixel-art isometric: walls, furniture, doors, lamps and the camera.
import {cardBackCell,cardCell} from '../card-faces.mjs';
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import * as art from './art.mjs';
import {BREAKABLE} from '../delve-objects.mjs';
import {pixelSettings} from '../pvfx-settings.mjs';
import {forgetWalls,growth,roughWalls,terrainMaterials} from './terrain.mjs';
import {layWinter,winterMaterials} from './winter.mjs';
import {crystalKeeps,crystalMaterials,crystalProp,layCrystal} from './crystal.mjs';
import {layWilds} from './wilds.mjs';
import {loadWildsArt} from './wilds-art.mjs';
import {boardLight,lightFrom,skyAt} from './sky-cycle.mjs';
import {NOISE,setSky,skyAcross,skyMaterial,skyThroughEyes} from './sky.mjs';
import {OUT} from '../dungeon-shelters.mjs';
import {christmasTree,garland,stockings,wreath} from './festive.mjs';
import {trophy} from './trophies.mjs';
import {isGrown,jungleMaterials,layJungle} from './jungle.mjs';
import {tickWater,waterMaterial,waterMaterials,waterSurface} from './water.mjs';
import {isChristmas} from '../season.mjs';
import {buildDiorama,inside,LOW as PAINTED_LOW,PARTITION,PLAN_HEIGHT,PLAN_WIDTH,TALL} from './diorama.mjs';
import {fitFloor} from './authored-floor.mjs';
import {paintRoundRug} from './rugs.mjs';

export {THREE,art};
import {FOOT,heightIn,reliefOf,decksOf,surfaceFt,tops} from './relief.mjs';
import {climbLinks} from '../climbing.mjs';
/** Rendered pixels to one square; a 16-wide sprite is two thirds of a square. */
export const DOTS=24,CELL=64;
/** The layer for art that skips the pixel finish: the faces of raised tokens. */
export const FACES=1;
/** The shine on unopened loot: drawn last, and behind the shape of the chest it shines from. */
export const LOOT=2;
/** How far the camera looks down. */
export const ELEVATION=THREE.MathUtils.degToRad(42);
const WALL=1.75,LOW=.32,
  /** A wall in front of floor that is only remembered: solid, but still low enough to see the room's shape. */
  MID=WALL*.75,POOL=20,SHADOWED=2;
let seed=11;
const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
const between=(a,b)=>a+(b-a)*rand();

// ---------- renderer: render small, then edge and band the colours ----------
export const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.shadowMap.enabled=true;
// Lets a swimmer be cut off at the water's surface.
renderer.localClippingEnabled=true;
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
  if(lens.first){placeEyes();return;}
  const aspect=view.width/view.height,half=view.span/2/view.zoom;
  Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
  camera.updateProjectionMatrix();
  camera.position.set(Math.sin(view.azimuth)*Math.cos(ELEVATION),Math.sin(ELEVATION),Math.cos(view.azimuth)*Math.cos(ELEVATION))
    .multiplyScalar(120).add(view.target);
  camera.lookAt(view.target);
  camera.updateMatrixWorld();
  // Move the camera a whole rendered pixel at a time, so edges do not crawl while panning. Not while it is
  // turning: the axes it rounds along move every frame then, and the picture shakes by up to half a pixel.
  const grain=floor?.painted?256:DOTS;
  if(view.azimuth===view.goal)for(const column of [0,1]){
    const axis=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,column),along=view.target.dot(axis);
    camera.position.addScaledVector(axis,Math.round(along*grain)/grain-along);
  }
  camera.updateMatrixWorld();
}
// ---------- first person ----------
/** The same floor through a character's eyes. A choice of view only: nothing in the game reads it. */
export const eyesCamera=new THREE.PerspectiveCamera(64,1,.05,60);
eyesCamera.rotation.order='YXZ';
/** Where the eyes are, in squares, and which way they look (`yaw` is a compass bearing). `self` is whose they are. */
export const lens={first:false,x:0,y:.8,z:0,yaw:0,pitch:0,fov:64,self:null};
export const activeCamera=()=>lens.first?eyesCamera:camera;
/** Rows of dots drawn through the eyes; the screen scales them up, hard-edged. */
const LINES=300;
function placeEyes(){
  Object.assign(eyesCamera,{fov:lens.fov,aspect:view.width/view.height});
  eyesCamera.updateProjectionMatrix();
  eyesCamera.position.set(lens.x,lens.y,lens.z);
  eyesCamera.rotation.set(lens.pitch,-lens.yaw,0);
  eyesCamera.updateMatrixWorld();
  // The lamps nearest the eyes are the ones worth lighting.
  view.target.set(lens.x,0,lens.z);
}
/** Only floors laid square by square have walls fit to stand among. */
export const canStandOn=plan=>Boolean(plan&&!plan.authored&&!plan.painted);
export function setFirstPerson(on){
  on=Boolean(on&&canStandOn(floor));
  if(on===lens.first)return on;
  lens.first=on;ratio=0;sorted=0;
  // Under the open sky the finish pass fades the distance instead, into the very colour of the horizon.
  // A great cavern is seen across, where a passage closes in.
  scene.fog=on&&!heavens?new THREE.Fog(scene.background.getHex(),...crystal?[14,62]:[5,22]):null;
  finish.uniforms.persp.value=on?1:0;
  // Cut-down walls go back up, and the ceiling goes on.
  buildWalls();
  return on;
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
  uniforms:{image:{value:small.texture},depth:{value:small.depthTexture},step:{value:new THREE.Vector2()},natural:{value:0},persp:{value:0},
    // All for floors under the open sky; `open` is 0 everywhere else, and none of it is read.
    open:{value:0},fade:{value:new THREE.Vector2(8,34)},unproject:{value:new THREE.Matrix4()},eye:{value:new THREE.Vector3()},haze:{value:new THREE.Color()},
    drift:{value:0},overcast:{value:0},glimmer:{value:0},roofs:{value:Array.from({length:16},()=>new THREE.Vector4())},
    // The veil of a DM's room (see setVeil).
    veiled:{value:0},veil:{value:null},veilSize:{value:new THREE.Vector2(1,1)},veilDim:{value:0},veilShade:{value:new THREE.Color(0,0,0)},veilTint:{value:new THREE.Color(0,0,0)}},
  vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
  depthFunc:THREE.AlwaysDepth,
  fragmentShader:`uniform sampler2D image,depth;uniform vec2 step;uniform float natural,persp,open,drift,overcast,glimmer;varying vec2 at;
    uniform mat4 unproject;uniform vec2 fade;uniform vec3 eye,haze;uniform vec4 roofs[16];
    uniform float veiled,veilDim;uniform sampler2D veil;uniform vec2 veilSize;uniform vec3 veilShade,veilTint;
    ${NOISE}
    void main(){
      float here=texture2D(depth,at).x,behind=0.;
      gl_FragDepth=here;
      behind=max(behind,texture2D(depth,at+vec2(step.x,0.)).x-here);behind=max(behind,texture2D(depth,at-vec2(step.x,0.)).x-here);
      behind=max(behind,texture2D(depth,at+vec2(0.,step.y)).x-here);behind=max(behind,texture2D(depth,at-vec2(0.,step.y)).x-here);
      bool edge=behind>mix(.0011,.00055,natural);
      // Seen in perspective, a flat surface changes depth evenly from dot to dot: only a break in that is an edge.
      // (60./59.95 is far/(far-near) of the first-person camera.)
      if(persp>.5){
        float over=texture2D(depth,at+vec2(step.x,0.)).x+texture2D(depth,at-vec2(step.x,0.)).x-2.*here;
        float up=texture2D(depth,at+vec2(0.,step.y)).x+texture2D(depth,at-vec2(0.,step.y)).x-2.*here;
        edge=max(over,up)>.07*(60./59.95-here);
      }
      gl_FragColor=vec4(texture2D(image,at).rgb*(edge?mix(.42,.46,natural):1.),1.);
      // Where nothing stands, the sky shows: it is painted in its final colours already.
      bool void_=open>.5&&here>.999999;
      // Outdoor ground, by where each dot of it is in the world.
      vec4 spot=unproject*vec4(at*2.-1.,here*2.-1.,1.);
      vec3 world_=spot.xyz/spot.w;
      bool outside=open>.5&&!void_;
      for(int i=0;i<16;i++)if(world_.y<2.6&&all(greaterThan(world_.xz,roofs[i].xy))&&all(lessThan(world_.xz,roofs[i].zw)))outside=false;
      if(outside){
        // Clouds drag their shadows over the snow.
        float cloud_=smoothstep(.46,.68,cloudiness(world_.xz*.09+vec2(drift*.11,drift*.04)));
        gl_FragColor.rgb*=1.-overcast*cloud_;
        // The northern lights wash across it in slow bands.
        float wave=noise(world_.xz*.06+vec2(drift*.07,-drift*.03));
        float band=pow(.5+.5*sin(world_.x*.19+world_.z*.13+wave*7.+drift*.35),3.);
        vec3 tint=mix(vec3(.02,.55,.25),vec3(.2,.08,.5),noise(world_.xz*.045+31.+drift*.02));
        gl_FragColor.rgb+=tint*band*glimmer*(.3+gl_FragColor.rgb*2.5);
      }
      // A painting already has the colours it should have: no film curve, no banding.
      if(natural<.5&&!void_){
        #include <tonemapping_fragment>
      }
      // Seen through a character's eyes, far ground fades into the horizon.
      if(open>.5&&persp>.5&&!void_){
        float gone=smoothstep(fade.x,fade.y,distance(world_,eye));
        // Across a whole country the mountains still stand on the horizon, faint.
        if(fade.y>50.)gone*=1.-.3*smoothstep(5.,12.,world_.y);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,gone);
      }
      #include <colorspace_fragment>
      // What the players have not been shown, square by square, by where each dot of it is in the world.
      if(veiled>.5&&persp<.5&&here<.999999){
        float known=texture2D(veil,world_.xz/veilSize).r;
        gl_FragColor.rgb=mix(gl_FragColor.rgb*veilDim+veilShade,gl_FragColor.rgb+veilTint,known);
      }
      if(natural>.5)return;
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
/** Render dots to one of the board's; a painting is drawn as finely as the screen allows. */
const fineness=()=>floor?.painted?Math.max(detail,8):detail;
const grain=()=>lens.first?Math.min(1,LINES/view.height):Math.min(1,fineness()*DOTS/pixelsPerUnit());
function matchDots(){
  const next=grain();
  renderer.setPixelRatio(next);renderer.setSize(view.width,view.height,false);
  const size=renderer.getDrawingBufferSize(new THREE.Vector2());
  small.setSize(size.x,size.y);// Outlines stay one art pixel wide however fine the render.
  const dot=floor?.painted||lens.first?1:Math.max(1,next*pixelsPerUnit()/DOTS);
  finish.uniforms.step.value.set(dot/size.x,dot/size.y);ratio=next;
}
export function resize(width,height){view.width=Math.max(1,width);view.height=Math.max(1,height);matchDots();}
function draw(){
  if(Math.abs(grain()-ratio)>1e-4)matchDots();
  const eye=activeCamera();
  renderer.setRenderTarget(small);
  if(heavens){
    // The sky first, then the floor over it without clearing it away.
    paintSky(eye);
    const behind=scene.background;
    scene.background=null;renderer.autoClear=false;renderer.render(scene,eye);
    scene.background=behind;renderer.autoClear=true;
    finish.uniforms.unproject.value.multiplyMatrices(eye.matrixWorld,eye.projectionMatrixInverse);
    finish.uniforms.eye.value.copy(eye.position);
  }else{
    renderer.render(scene,eye);
    if(veil)finish.uniforms.unproject.value.multiplyMatrices(eye.matrixWorld,eye.projectionMatrixInverse);
  }
  renderer.setRenderTarget(null);renderer.render(screenScene,flat);
  // Token faces go on top, tested against the board's depth so walls and furniture still hide them.
  const {background}=scene;
  scene.background=null;renderer.autoClear=false;eye.layers.set(FACES);
  renderer.render(scene,eye);
  // Nothing has moved since the pass above, so the matrices are left as they are.
  lootMask.uniforms.nearer.value=lens.first?0:5;
  eye.layers.set(LOOT);scene.matrixWorldAutoUpdate=false;
  renderer.render(scene,eye);
  scene.matrixWorldAutoUpdate=true;
  scene.background=background;renderer.autoClear=true;eye.layers.set(0);
  if(heavens&&!lens.first)drawSkyWindow();
}
// The shine stands a little toward the eye, clear of the floor, which would put it over the chest. So the
// chest's shape is written into the depth alone, nearer still. Seen square on, that moves nothing on screen.
const lootMask=new THREE.ShaderMaterial({
  colorWrite:false,uniforms:{nearer:{value:0}},
  vertexShader:'uniform float nearer;void main(){vec4 seen=modelViewMatrix*vec4(position,1.);seen.z+=nearer;gl_Position=projectionMatrix*seen;}',
  fragmentShader:'void main(){gl_FragColor=vec4(0.);}',
});

const sky=new THREE.HemisphereLight(0x6f82b4,0x2a1d12,1.6);
const moon=new THREE.DirectionalLight(0x93a6da,1.1);
moon.position.set(-8,20,6);
scene.add(sky,moon);
// Cold stone underground; a warm room upstairs.
const DAYLIGHT={cave:[0x8a96bc,0x2e2630,1.55,0x98a8cc,.6],painted:[0xfff4e4,0xb89878,2.7,0xffe8c8,.8],authored:[0xb4bfe4,0x6a5442,3.3,0xd2d8f0,1.6],keep:[0x6f82b4,0x2a1d12,1.6,0x93a6da,1.1],underdark:[0x9ea0c0,0x302630,1.5,0x93a2d0,.7],frost:[0xb8ccf0,0x3a4660,1.7,0xcfdcff,1.1],forge:[0x8c8290,0x7a3416,1.6,0xd0a08a,.9],tavern:[0xd8b48a,0x3a2414,2.1,0xffd9a8,.9],crystal:[0xb4d0dc,0x1e2e36,1.5,0xdceef4,.85],jungle:[0xb4c6dc,0x34422a,1.9,0xffd8a4,1.05]};
// ---------- the open sky ----------
/** The sky as it stands, on a floor that has one over it. */
let heavens=null,skyWindow=null;
const skyScene=new THREE.Scene();
skyScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),skyMaterial));
function paintSky(eye){
  const dots=small.height;
  if(lens.first)skyThroughEyes(eye,heavens,dots);
  else skyAcross(view.width/view.height,-view.azimuth,heavens,dots);
  renderer.render(skyScene,flat);
}
/** Where on the board to leave a window on the sky: the floor usually covers what lies behind it. */
export function setSkyWindow(element){skyWindow=element;}
function drawSkyWindow(){
  if(!skyWindow?.isConnected)return;
  const box=skyWindow.getBoundingClientRect(),whole=renderer.domElement.getBoundingClientRect();
  const left=box.left-whole.left+1,bottom=whole.bottom-box.bottom+1,width=box.width-2,height=box.height-2;
  if(width<=0||height<=0)return;
  skyAcross(width/height,-view.azimuth,heavens,height*ratio);
  renderer.autoClear=false;renderer.setScissorTest(true);
  renderer.setScissor(left,bottom,width,height);renderer.setViewport(left,bottom,width,height);
  renderer.render(skyScene,flat);
  renderer.setScissorTest(false);renderer.setViewport(0,0,view.width,view.height);renderer.autoClear=true;
  if(skyWindow.dataset.phase!==heavens.phase)skyWindow.dataset.phase=heavens.phase;
}
// Burnt and blighted ground is too dark to read by moonlight: these places keep a glow of their own.
const NIGHT_GLOW={ash:[0xe0a890,0x6a3420,3.4],crown:[0xbab0e8,0x46405c,3.6],ruin:[0x9aa8dc,0x46402e,2.4]};
const glowTint=new THREE.Color();
/** Move the sun and moon on and set the light by them. `still` holds the cloud and the lights. */
function tendSky(t,still){
  heavens=skyAt(skyClock?skyClock():Date.now());
  // The vale is in high summer: no northern lights, and fewer clouds.
  if(floor?.wilds){heavens.aurora=0;heavens.cover=Math.max(.18,heavens.cover-.22);}
  if(!lens.first)Object.assign(heavens,boardLight(heavens));
  const drift=still?0:t%3600;
  setSky(heavens,drift);
  sky.color.setHex(heavens.above);sky.groundColor.setHex(heavens.below);sky.intensity=heavens.fill;
  moon.color.setHex(heavens.direct);moon.intensity=heavens.strength;
  moon.position.set(...lightFrom(heavens)).multiplyScalar(22);
  const lit=floor?.wilds&&NIGHT_GLOW[floor.wilds.biome],dark=1-heavens.daylight;
  if(lit&&dark>0){
    sky.color.lerp(glowTint.setHex(lit[0]),dark);sky.groundColor.lerp(glowTint.setHex(lit[1]),dark);
    sky.intensity=Math.max(sky.intensity,lit[2]*dark);
  }
  scene.background.setHex(heavens.horizon);
  const u=finish.uniforms;
  u.drift.value=drift;u.haze.value.setHex(heavens.horizon);
  u.overcast.value=.12+.2*heavens.daylight;u.glimmer.value=heavens.aurora*.16;
}
function closeSky(){
  heavens=null;finish.uniforms.open.value=0;
  moon.position.set(-8,20,6);
}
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
// Narrow boards, each its own length and shade, with the joints staggered row to row.
const floorboards=(base,light,dark)=>c=>{
  const mix=(a,b,t)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
  const pick=(a,b)=>{let n=Math.imul(a+3,374761393)^Math.imul(b+7,668265263);n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296;};
  for(let row=0;row<8;row++){
    const start=Math.floor(pick(row,1)*11),y=row*4;
    for(let piece=0;piece<3;piece++){
      const x=start+piece*11,length=piece===2?10:11,tone=pick(row,piece+5);
      c.fillStyle=tone<.3?mix(base,light,.4):tone>.72?mix(base,dark,.28):base;
      for(let i=0;i<length;i++)c.fillRect((x+i)%32,y,1,3);
      c.fillStyle=dark;c.fillRect(x%32,y,1,3);
      c.fillStyle=mix(base,light,.55);for(let i=1;i<length-1;i++)c.fillRect((x+i)%32,y,1,1);
      // A line of grain, and now and then a knot.
      c.fillStyle=mix(base,dark,.35);c.fillRect((x+2+Math.floor(pick(row,piece+9)*4))%32,y+1,3,1);
      if(pick(row*3,piece)<.16){c.fillStyle=dark;c.fillRect((x+5)%32,y+1,1,1);}
    }
    c.fillStyle=dark;c.fillRect(0,y+3,32,1);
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
  if(style==='forge')return {...made,
    // Cut black basalt, lit from below.
    floor:stone(slabs('#4a4248','#5d535a','#241e22'),16,3,{color:0xf2e8e4,vertexColors:true}),
    wall:stone(rock('#41363a','#56474a','#261e22'),32,1.3),
    cap:stone(rock('#574a4c','#6e5d5c','#352b2e'),32,1.4),
    carved:stone(slabs('#6d5f5c','#8d7b73','#332a2a'),16,1.4),
    lava:new THREE.MeshBasicMaterial({map:molten()}),
  };
  if(style==='frost')return {...made,
    // Trodden snow underfoot.
    floor:stone(rock('#b4c3d8','#cdd9e8','#9cadc6',48),48,1,{color:0xf4f7ff,vertexColors:true}),
    wall:stone(rock('#4d6a90','#7596b8','#2f4466'),32,1.3),
    cap:stone(rock('#c4d2e6','#e4eefa','#9fb0cb'),32,1.4),
    carved:stone(rock('#7d8aa0','#9daabf','#555f76',16),16,1.4),
    ice:new THREE.MeshLambertMaterial({color:0x8fc4e8,emissive:0x12304a,map:painted(rock('#cfe8fa','#ffffff','#9cc8e8',32),32)}),
    snow:new THREE.MeshLambertMaterial({color:0xe8f0fb}),
    pine:new THREE.MeshLambertMaterial({color:0x2f5a52}),
    hide:new THREE.MeshLambertMaterial({color:0x8a6a4e}),
    shard:new THREE.MeshBasicMaterial({color:0x9fe8ff}),
    block:new THREE.MeshLambertMaterial({color:0xa8dcf8,emissive:0x17405c,transparent:true,opacity:.5,depthWrite:false}),
  };
  if(style==='crystal')return {...made,...crystalMaterials(painted),
    // The camp, the sealed warden and the offering pile are built as the Frozen Reach's are, in cave colours.
    hide:plain(0x8a6a4e),snow:plain(0xb08d66),
    ice:new THREE.MeshLambertMaterial({color:0x7fb8b4,emissive:0x123a3c}),
    shard:new THREE.MeshBasicMaterial({color:0xbff6ee}),
    block:new THREE.MeshLambertMaterial({color:0x8cd0c6,emissive:0x0c2a2c,transparent:true,opacity:.34,depthWrite:false}),
  };
  if(style==='jungle')return {...made,...jungleMaterials(painted)};
  if(style!=='tavern')return made;
  return {...made,
    floor:stone(floorboards('#9a6b42','#b98a5a','#4a2e1b'),32,1,{color:0xfff0dc,vertexColors:true}),
    wall:stone(timbered,32,1.2),
    cap:stone(planks('#6b4529','#83593a','#3d2617'),32,1),
  };
}
/** Lava seen from above: bright veins between rafts of crust, meeting itself on every side. */
function molten(){
  const size=64,texture=painted(c=>{
    const turn=Math.PI*2/size,ramp=['#2b0f0a','#451509','#73200a','#b23c0a','#e8690f','#ffb02e'];
    const wave=(x,y,p,q,shift)=>Math.sin((x*p+y*q)*turn+shift);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      // Rafts of crust: warped waves, none of them a whole number of squares apart, so no square repeats.
      const a=x+4*wave(x,y,1,2,0),b=y+4*wave(x,y,3,1,2);
      const field=Math.abs(wave(a,b,2,1,0)+wave(a,b,-1,3,1)+wave(a,b,3,-2,4))/3;
      c.fillStyle=ramp[field<.035?5:field<.09?4:field<.17?3:field<.32?2:field<.6?1:0];
      c.fillRect(x,y,1,1);
    }
  },size);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  return texture;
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
    iron:plain(0x34302c),wood:plain(0x8a5636),
    // Ways up are lit a little from within, so they read against dark stone.
    ladder:new THREE.MeshLambertMaterial({color:0xd09650,emissive:0x4a2c0c}),hemp:new THREE.MeshLambertMaterial({color:0xe0c88c,emissive:0x4a3a14}),darkWood:plain(0x55341f),bone:plain(0xd4c8a8),gold:new THREE.MeshLambertMaterial({color:0xe0b040,emissive:0x2a1c00}),
    wax:new THREE.MeshLambertMaterial({color:0xe6dbbc,emissive:0x3a2a10}),hollow:new THREE.MeshBasicMaterial({color:0x0a0806}),
    red:plain(0x9c3230),blue:plain(0x3a6ea6),green:plain(0x4f8a4a),
    velvet:plain(0x9a3b36),moss:plain(0x53703c),cushion:plain(0xe0a94a),leaf:plain(0x5d8f42),clay:plain(0xb0603a),
    bread:plain(0xd29a54),cream:plain(0xe8d8b4),night:new THREE.MeshBasicMaterial({color:0x2b4677}),
    brass:new THREE.MeshLambertMaterial({color:0xc9923a,emissive:0x2e1c06}),glow:new THREE.MeshBasicMaterial({color:0xffc66e}),
    cloth:plain(0xece0c4),wine:plain(0x5a1634),cheese:plain(0xe8c24a),ham:plain(0xa4503a),glass:new THREE.MeshLambertMaterial({color:0x4fa59a,emissive:0x12403c}),
    felt:plain(0x1f6a48),chipWhite:plain(0xe9e1cf),chipRed:plain(0xb73a42),chipGreen:plain(0x2a8a5d),chipBlack:plain(0x2a2827),
    foam:plain(0xf4eedc),ale:new THREE.MeshLambertMaterial({color:0xc98a2c,emissive:0x2a1804}),
    ember:new THREE.MeshBasicMaterial({color:0xd8480c}),copper:plain(0xa86a38),steel:plain(0x9aa0a8),water:plain(0x2f5a78),coal:plain(0x1b1619),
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
function tinted(geometry,shade,wash){
  const colours=new Float32Array(geometry.attributes.position.count*3).fill(shade);
  if(wash)for(let i=0;i<colours.length;i++)colours[i]*=wash[i%3];
  return geometry.setAttribute('color',new THREE.BufferAttribute(colours,3));
}

// ---------- flames and lamps ----------
let licks=null,glow=null;
/** Braziers that start cold, by square: the fire to show and the lamp to switch on. */
const braziers=new Map();
const flames=[],sources=[],standees=[],spinners=[];
const tileTextures=new Map(),springs=[],idlers=[],trapTiles=new Map();
const SPIKE_FRAMES=['floor_spikes_anim_f0','floor_spikes_anim_f1','floor_spikes_anim_f2','floor_spikes_anim_f3'];
const SPIKE_MOTION=[1,2,3,3,3,2,1,0];
let trapsSynced=false;
function flame(parent,x,y,z,size,hue=0xff8a2a,set,scale=1){
  const item=new THREE.Sprite(new THREE.SpriteMaterial({map:licks[0],transparent:true,alphaTest:.5}));
  item.position.set(x,y+.2*size,z);parent.add(item);
  const dots=(size>.3?16:8)/DOTS*scale;
  flames.push({item,w:dots,h:dots,phase:rand()*9,set});
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:new THREE.Color(hue).multiplyScalar(.7),
    blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:.45}));
  halo.position.set(x,y+.1*size,z);halo.scale.setScalar(size*1.3);parent.add(halo);
}
/** A place light comes from. Only the nearest few get a real lamp, so a big floor stays quick. */
function lamp(area,x,y,z,{color=0xff9a4a,power=9,reach=9,shadow=false,wall=null,holder=null}={}){
  sources.push({area,position:new THREE.Vector3(x,y,z),color:new THREE.Color(color),power,reach,shadow,wall,holder});
}
/** Torches in hands, lit spells and things put down: lamps that go where their carriers go. */
const carried=new Map();
export function setCarried(spots){
  const here=new Set(spots.map(spot=>spot.id));
  for(const [id,source] of carried){
    if(here.has(id))continue;
    sources.splice(sources.indexOf(source),1);carried.delete(id);sorted=0;
  }
  for(const {id,x,z,color=0xffa24a,power=10,reach=8} of spots){
    let source=carried.get(id);
    if(!source){
      lamp(areaAt(x,z),x+.5,rise(x+.5,z+.5)+1.5,z+.5,{color,power,reach});
      carried.set(id,source=sources.at(-1));sorted=0;
      continue;
    }
    source.color.set(color);source.power=power;source.reach=reach;
    for(const slot of pool)if(slot.source===source){slot.light.color.copy(source.color);slot.light.distance=reach;}
    if(source.position.x===x+.5&&source.position.z===z+.5)continue;
    source.area=areaAt(x,z);source.position.set(x+.5,rise(x+.5,z+.5)+1.5,z+.5);
    for(const slot of pool)if(slot.source===source){slot.light.position.copy(source.position);if(slot.light.castShadow)shadowsDirty=true;}
  }
}
const pool=Array.from({length:POOL},(_,i)=>{
  const light=new THREE.PointLight(0xffffff,0,9,1.7);
  if(i<SHADOWED){light.castShadow=true;light.shadow.mapSize.set(512,512);light.shadow.bias=-.004;light.shadow.normalBias=.03;light.shadow.radius=3;}
  scene.add(light);
  return {light,source:null,fade:0,phase:i*1.7};
});
// Every drawing pass sees the same lights, even the unlit ones for faces and loot. Otherwise three.js
// takes each pass for a change of lighting and re-prepares every lit material on every frame.
for(const light of [sky,moon,...pool.map(slot=>slot.light)])light.layers.enableAll();
function assignLamps(){
  const near=sources.filter(source=>shown[source.area]&&!source.hidden&&!(source.wall&&cut.has(source.wall)))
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
/** Raised ground: each square's height in feet, and how tall a step looks. A five-foot rise is a little over a third of a square. */
let heights=new Map();
const rise=(x,z)=>surfaceFt(heights,x,z)*FOOT;
/** Bridges: planks in the air with the floor still under them. `aloft` is where someone stands on the planks. */
let decks=new Map();
const spans=[],aloft=new Set();
/** Squares with something lying on the planks: those are clicked even through a see-through bridge. */
const strewn=new Set();
/** Set while the player wants their clicks on the planks of a see-through bridge, not under it. */
let onPlanks=false;
export const aimOnBridge=on=>{onPlanks=Boolean(on);};
/** Whether some bridge in view is being clicked through. */
export const bridgeClickedThrough=()=>spans.some(span=>!span.pickable&&span.group.parent?.visible);
/** How high the planks over a point are drawn, or null where there is no bridge. */
export const deckHeight=(x,z)=>{const ft=decks.get(Math.floor(x)+':'+Math.floor(z));return ft===undefined?null:ft*FOOT+.01;};
/** The floor itself at a point, whatever hangs over it. */
export const floorFoot=(x,z)=>painting?footing(x,z):floor?rise(x,z):0;
/** The meshes of raised ground, for picking a square by its top or its face. */
const raised=[];
/** The highest the ground stands beside a square of rock, so the wall there still rises above it. */
function banked(x,z){
  let top=0;
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
    const cell=heights.get((x+dx)+':'+(z+dz));
    if(cell)top=Math.max(top,...tops(cell).flatMap(piece=>piece.ft));
  }
  return top*FOOT;
}
/** A four-cornered face, turned to look toward `out`. */
function quad(points,out){
  const [a,b,c]=points.map(point=>new THREE.Vector3(...point));
  const d=new THREE.Vector3(...points[3]),normal=new THREE.Vector3().subVectors(c,a).cross(new THREE.Vector3().subVectors(d,b));
  const order=normal.dot(new THREE.Vector3(...out))<0?[...points].reverse():points;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(order.flat(),3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(8,2));
  geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
  return geometry;
}
/** A raised square: its top (flat, sloping or stepped), and rock faces down to whatever lies lower beside it. */
function raisedSquare(x,z,cell){
  const up=[],faces=[],lines=[],base=.008;
  for(const {x0,z0,x1,z1,ft} of tops(cell)){
    const h=ft.map(value=>base+value*FOOT),at=[[x+x0,h[0],z+z0],[x+x1,h[1],z+z0],[x+x1,h[2],z+z1],[x+x0,h[3],z+z1]];
    up.push(quad(at,[0,1,0]));
    at.forEach((point,i)=>lines.push(...point,...at[(i+1)%4]));
    // Each side of the piece: down to the neighbouring ground, or to the tread below within the square.
    [[0,1,[0,0,-1],z0===0],[1,2,[1,0,0],x1===1],[2,3,[0,0,1],z1===1],[3,0,[-1,0,0],x0===0]].forEach(([i,j,[dx,,dz],outer])=>{
      const [nx,nz]=outer?[x+dx,z+dz]:[x,z];
      if(outer&&(floor.grid[nz]?.[nx]??'#')==='#')return;
      // The ground just across the edge, at each end of it.
      const low=[at[i],at[j]].map(([px,,pz])=>{
        const fx=Math.min(.999,Math.max(.001,px-nx+dx*.002)),fz=Math.min(.999,Math.max(.001,pz-nz+dz*.002));
        if(outer)return base+heightIn(heights.get(nx+':'+nz),fx,fz)*FOOT;
        const below=tops(cell).find(piece=>fx>=piece.x0&&fx<=piece.x1&&fz>=piece.z0&&fz<=piece.z1);
        return below?base+below.ft[0]*FOOT:base;
      });
      if(low[0]>=at[i][1]-.001&&low[1]>=at[j][1]-.001)return;
      faces.push(quad([at[i],at[j],[at[j][0],Math.min(low[1],at[j][1]),at[j][2]],[at[i][0],Math.min(low[0],at[i][1]),at[i][2]]],[dx,0,dz]));
    });
  }
  return {up,faces,lines};
}
let painting=null,paintedOutline=[],paintedWalls=null;
/** Set on a floor under a winter sky (see winter.mjs), with the squares of those standing on it. */
let winter=null,jungle=null,occupied=new Set(),occupiedStamp='';
/** Set on a crystal sanctuary (see crystal.mjs). */
let crystal=null;
/** Set on the open country (see wilds.mjs); what has been picked there and who has a line in the water. */
let wild=null,picked=new Set(),fishing=[];
export function setForage(ids){picked=new Set(ids);wild?.setForage(picked);}
export function setFishingLines(list){fishing=list;wild?.setLines(list);}
/** The animals out there: who carries food, which is under the pointer or to hand, and a fuss made of one. */
export function setBait(squares){wild?.setBait(squares);}
export function animalUnder(raycaster){return wild?.animalUnder(raycaster)??null;}
export function animalNear(x,z,reach){return wild?.animalNear(x,z,reach)??null;}
export function petAnimal(herd,n,from,gap){return wild?.pet(herd,n,from,gap)??false;}
export function animalAt(herd,n){return wild?.animalAt(herd,n)??null;}
/** The boats of the vale, where this player's rod is, and where in a boat somebody sits. */
export function setBoats(list,find){wild?.setBoats(list,find);}
export function setRod(rod){wild?.setRod(rod);}
export const rodFloat=()=>wild?.rodFloat()??null;
export const seatOf=id=>wild?.seat(id)??null;
/** Look at the sky by another clock than the wall's: this player's own, for watching a sunset. */
let skyClock=null;
export function setSkyClock(clock){skyClock=clock;}
/** Under the sky or under ground: what shows where nothing has been drawn. */
const NIGHT=0x07080a;
const walls=new THREE.Group(),cut=new Set();
const authoredCells=new Set(),authoredFloors=new Map();
/** Squares in view right now (or with a creature on them), as against merely remembered. */
const litCells=new Set();
let litStamp='';
/** Traced walls are merged in patches of this many squares, so a wall can move without rebuilding the floor's worth. */
const PATCH=8,wallPatches=new Map(),sliding=new Set();
let tracedWalls=[],tracedKeys='',tracedData=null,tracedRevision=null;
/** The floor cut to the walls in play (see fitFloor); until there are walls it is laid in whole squares. */
let fitted=null,fitting=0;
const open=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#';
const areaAt=(x,z)=>floor.area[z]?.[x]??-1;
/** Set while a breakable is being built: its pieces go into its own group. */
let host=null;
const groupAt=(x,z)=>host??groups[areaAt(Math.floor(x),Math.floor(z))]??world;
const breakables=new Map(),captives=new Map();
const shownAt=(x,z)=>shown[areaAt(x,z)]===true;
const sconceGroups=[];

function buildWalls(){
  if(floor.authored){buildTracedWalls();return;}
  // The open country's rock stands where it is, however the view is turned.
  if(floor.wilds){shadowsDirty=true;return;}
  for(const child of [...walls.children]){
    // Pine, boulder, log and crystal shapes are shared by every square that has one; only their placings go.
    if(child.userData.shared)child.dispose();else child.geometry.dispose();
    walls.remove(child);
  }
  cut.clear();
  const sx=Math.sign(Math.round(Math.sin(view.goal)*10)),sz=Math.sign(Math.round(Math.cos(view.goal)*10));
  if(crystal){
    crystal.walls({into:walls,shownAt,first:lens.first,sx,sz});
    fitDoors();
    shadowsDirty=true;
    return;
  }
  if(jungle?.walled){
    jungle.walls({into:walls,shownAt,first:lens.first,sx,sz,worldUV});
    fitDoors();
    shadowsDirty=true;
    return;
  }
  if(winter){
    for(const id of winter.walls({into:walls,shownAt,first:lens.first,sx,sz,occupied,worldUV}))cut.add(id);
    // A cabin that stands has its door in it, whether or not anyone has been that side.
    for(const door of doors)if(winter.stands(door.id))door.group.visible=door.frame.visible=true;
    fitDoors();
    shadowsDirty=true;
    return;
  }
  const bodies=[],caps=[],standing=new Set();
  for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
    if(open(x,z))continue;
    let near=false;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)if((dx||dz)&&shownAt(x+dx,z+dz))near=true;
    if(!near)continue;
    // A wall standing between the camera and a shown square is cut down to a kerb.
    const front=!lens.first&&(shownAt(x-sx,z)||shownAt(x,z-sz)||shownAt(x-sx,z-sz));
    (front?cut:standing).add(x+','+z);
  }
  // A lone tall block, such as the corner of two cut walls, comes down with its neighbours.
  const flanks=new Set(doors.flatMap(door=>door.flanks));
  for(const id of lens.first?[]:[...standing]){
    const [x,z]=id.split(',').map(Number);
    if(!flanks.has(id)&&![[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>standing.has((x+dx)+','+(z+dz)))){standing.delete(id);cut.add(id);}
  }
  // Every standing wall is the same height, so a run of them reads as one wall.
  // From inside, each wall reaches the highest ceiling beside it.
  const above=lens.first&&ceilingHeights(),beside=(x,z)=>Math.max(WALL,...[-1,0,1].flatMap(dx=>[-1,0,1].map(dz=>above(x+dx,z+dz))));
  // Through the ceiling a little, so the rounded lip of a rock wall leaves no slit under it.
  const tall=(x,z,height)=>above?beside(x,z)+.32:height+banked(x,z);
  if(mat.walls){
    const blocks=[[standing,WALL],[cut,LOW]].flatMap(([ids,height])=>[...ids].map(id=>{const [x,z]=id.split(',').map(Number);return [x,z,tall(x,z,height)];}));
    for(const [geometry,material] of roughWalls(blocks,open,mat,worldUV))mesh(geometry,material,walls);
  }else for(const [ids,base] of [[standing,WALL],[cut,LOW]])for(const id of ids){
    const [x,z]=id.split(',').map(Number),height=tall(x,z,base);
    bodies.push(block(1,height,1,x+.5,-.2,z+.5));
    caps.push(block(1.03,.13,1.03,x+.5,height-.2,z+.5,1.4));
  }
  if(bodies.length){
    mesh(mergeGeometries(bodies),mat.wall,walls);mesh(mergeGeometries(caps),mat.cap,walls);
    for(const item of [...bodies,...caps])item.dispose();
  }
  for(const {source,group} of sconceGroups)group.visible=shown[source.area]&&!cut.has(source.wall);
  fitDoors();
  if(above)roofOver(above);
  shadowsDirty=true;
}
/** A door in a cut-down wall is cut down with it, so it does not hide the room behind. */
function fitDoors(){
  for(const door of doors){
    door.cut=door.flanks.every(id=>cut.has(id));
    door.group.scale.y=door.cut?.35:1;
    door.frame.scale.y=door.cut?(LOW-.07)/1.45:1;
    door.lintel.visible=(lens.first||!door.open)&&!door.cut;
  }
}
/** Who stands where on the board. A roof that would hide one of them turns to a ghost of itself. */
export function setOccupants(squares){
  const stamp=[...squares].sort().join();
  if(stamp===occupiedStamp)return;
  occupied=new Set(squares);occupiedStamp=stamp;
  wild?.setOccupants(occupied);
  if(winter&&!lens.first)buildWalls();
}
/** How high the ceiling is over a square, seen from inside: clear of the highest ground in its room or passage. */
function ceilingHeights(){
  const rises=new Map();
  for(const [key,cell] of heights){
    const [x,z]=key.split(':').map(Number),area=areaAt(x,z);
    rises.set(area,Math.max(rises.get(area)??0,...tops(cell).flatMap(piece=>piece.ft).map(ft=>ft*FOOT)));
  }
  return (x,z)=>open(x,z)?WALL+(rises.get(areaAt(x,z))??0):0;
}
// Asked every frame from inside, and working it out reads every raised square: kept until the ground changes.
let lid;
export function ceilingAt(x,z){
  if(!floor)return WALL;
  if(crystal)return crystal.ceiling(Math.floor(x),Math.floor(z));
  if(lid?.floor!==floor||lid.heights!==heights)lid={floor,heights,over:ceilingHeights()};
  return lid.over(Math.floor(x),Math.floor(z))||WALL;
}
const ceilings=new WeakMap();
/** A lid on the squares the party knows, with the wall carried up wherever one ceiling meets a lower one. */
function roofOver(above){
  const panes=[],risers=[],flats=[];
  for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
    if(!open(x,z)||!shownAt(x,z))continue;
    const high=above(x,z),under=high-.09;
    panes.push(worldUV(quad([[x,under,z],[x+1,under,z],[x+1,under,z+1],[x,under,z+1]],[0,-1,0]),1.6));
    for(const [dx,dz,[ax,az],[bx,bz]] of [[1,0,[1,0],[1,1]],[-1,0,[0,1],[0,0]],[0,1,[1,1],[0,1]],[0,-1,[0,0],[1,0]]]){
      const low=above(x+dx,z+dz);
      if(!low||low>=high)continue;
      risers.push(worldUV(quad([[x+ax,low-.09,z+az],[x+bx,low-.09,z+bz],[x+bx,under,z+bz],[x+ax,under,z+az]],[-dx,0,-dz]),1.3));
    }
  }
  if(panes.length){
    let dark=ceilings.get(mat.wall);
    if(!dark){
      dark=mat.wall.clone();dark.vertexColors=false;dark.color.multiplyScalar(.6);
      ceilings.set(mat.wall,dark);
    }
    flats.push(mesh(mergeGeometries(panes),dark,walls,{cast:false}));
    flats[0].userData.ceiling=true;
    if(risers.length)mesh(mergeGeometries(risers),mat.wall,walls,{cast:false});
    for(const piece of [...panes,...risers])piece.dispose();
  }
  for(const door of doors){
    if(!door.group.visible)continue;
    const {x,z}=door.edge,base=door.group.position.y+WALL-.07;
    const gap=Math.max(...[-.5,.5].flatMap(dx=>[-.5,.5].map(dz=>above(Math.floor(x+dx),Math.floor(z+dz)))))-.09-base;
    if(gap<=.01)continue;
    const over=mesh(block(2,gap,1,0,WALL-.07,door.into*.5,1.4),mat.wall,walls);
    over.position.set(x,door.group.position.y,z);over.rotation.y=door.group.rotation.y;
  }
}

/** Plank bridges, stone arches and iron catwalks: thin, with the floor showing under them. */
function layBridges(){
  const todo=new Set(decks.keys()),SIDES=[[1,0],[-1,0],[0,1],[0,-1]];
  const stone=floor.theme==='underdark',metal=floor.theme==='forge';
  while(todo.size){
    const [first]=todo,ft=decks.get(first),keys=new Set([first]),queue=[first];todo.delete(first);
    for(const key of queue){
      const [x,z]=key.split(':').map(Number);
      for(const [dx,dz] of SIDES){
        const next=(x+dx)+':'+(z+dz);
        if(todo.has(next)&&decks.get(next)===ft){todo.delete(next);keys.add(next);queue.push(next);}
      }
    }
    const cells=queue.map(key=>key.split(':').map(Number)),area=areaAt(...cells[0]);
    if(area<0)continue;
    // Each bridge owns its materials, so it can turn see-through on its own.
    const [deckMat,railMat]=(stone?[mat.carved,mat.carved]:metal?[mat.iron,mat.iron]:[mat.ladder,mat.ladder]).map(source=>{
      const copy=source.clone();copy.userData.borrowed=true;
      // Paler than the cave floor it crosses, or a see-through arch is lost against it.
      if(stone)copy.color.multiplyScalar(1.7);
      // Black iron would vanish over the forge's black floor: worn, warm steel reads.
      if(metal){copy.color.set(0xb49a88);copy.emissive?.set(0x2a1a10);}
      return copy;
    });
    const planks=[],rails=[],lines=[],top=ft*FOOT;
    for(const [x,z] of cells){
      const along=keys.has((x+1)+':'+z)||keys.has((x-1)+':'+z)?'x':keys.has(x+':'+(z+1))||keys.has(x+':'+(z-1))?'z':'x';
      /** A box placed by how far along and across the span it is. */
      const board=(u,v,y,length,width,thick)=>new THREE.BoxGeometry(along==='x'?length:width,thick,along==='x'?width:length)
        .translate(x+(along==='x'?u:v),y,z+(along==='x'?v:u));
      if(stone){
        // Deep where it springs from the ledges, thin over the middle.
        const values=cells.map(cell=>cell[along==='x'?0:1]),low=Math.min(...values),long=Math.max(...values)-low;
        const thick=.16+.42*(long?((2*((along==='x'?x:z)-low)/long)-1)**2:0);
        planks.push(board(.5,.5,top-thick/2,1.02,.96,thick));
      }
      else{
        for(let i=0;i<4;i++)planks.push(board(.125+i*.25,.5,top-.035,.21,.98,.07));
        for(const v of [.12,.88])planks.push(board(.5,v,top-.11,1.02,.09,.09));
      }
      for(const [dx,dz] of SIDES){
        // A rail wherever the next step would be a fall.
        const beside=(x+dx)+':'+(z+dz);
        if(keys.has(beside)||surfaceFt(heights,x+dx+.5,z+dz+.5)===ft)continue;
        const flat=dz!==0,ex=x+.5+dx*.46,ez=z+.5+dz*.46;
        if(stone){
          for(const [t,r] of [[-.32,.11],[.02,.07],[.31,.13]])rails.push(new THREE.DodecahedronGeometry(r).translate(ex+(flat?t:0),top+.02,ez+(flat?0:t)));
          continue;
        }
        for(const t of [-.46,.46])rails.push(new THREE.BoxGeometry(.07,.36,.07).translate(ex+(flat?t:0),top+.18,ez+(flat?0:t)));
        rails.push(new THREE.BoxGeometry(flat?1:.05,.05,flat?.05:1).translate(ex,top+.34,ez));
      }
      lines.push(x,top+.004,z,x+1,top+.004,z, x+1,top+.004,z,x+1,top+.004,z+1, x+1,top+.004,z+1,x,top+.004,z+1, x,top+.004,z+1,x,top+.004,z);
    }
    const group=new THREE.Group();group.userData.moving=true;groups[area].add(group);
    const nodes=[[planks,deckMat],[rails,railMat]].filter(([parts])=>parts.length).map(([parts,material])=>{
      // Boxes and boulders are built differently; make them alike before joining them.
      const alike=parts.map(part=>part.index?part.toNonIndexed():part);
      const node=mesh(mergeGeometries(alike),material,group);
      for(const part of new Set([...parts,...alike]))part.dispose();
      return node;
    });
    const gridLine=new THREE.LineBasicMaterial({color:0x000000,transparent:true,opacity:.3,depthWrite:false});
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),gridLine));
    spans.push({ft,keys,cells,group,nodes,materials:[deckMat,railMat],faded:false,pickable:true});
  }
}
/**
 * Who is where about the bridges: `over` the squares with someone up on the planks, `under` those with
 * someone beneath, and `chosen` the selected character. A bridge turns see-through while it hides someone.
 */
export function setBridgeUse(over,under,chosen){
  aloft.clear();for(const key of over)aloft.add(key);
  for(const span of spans){
    const high=Boolean(chosen)&&chosen.foot>=span.ft*FOOT-.5;
    const near=Boolean(chosen)&&!high&&span.cells.some(([x,z])=>Math.max(Math.abs(chosen.x-x-.5),Math.abs(chosen.z-z-.5))<=3);
    const faded=near||span.cells.some(([x,z])=>under.has(x+':'+z));
    // Whoever is up at its height can always click the planks; from below, a see-through one is clicked through.
    span.pickable=high||!faded;
    if(span.faded===faded)continue;
    span.faded=faded;
    for(const material of span.materials){material.transparent=faded;material.opacity=faded?.45:1;material.depthWrite=!faded;material.needsUpdate=true;}
    for(const node of span.nodes)node.castShadow=!faded;
    shadowsDirty=true;
  }
}

function layFloor(){
  if(floor.wilds)return;
  const gridLines=new THREE.LineBasicMaterial({color:0x000000,transparent:true,opacity:.12,depthWrite:false});
  if(floor.authored){
    authoredGridLines=gridLines;
    paleFloor??=Object.assign(mat.floor.clone(),{color:mat.floor.color.clone().multiplyScalar(1.5)});
    return;
  }
  const drop=(x,z)=>floor.grid[z]?.[x]==='~';
  const trodden=new Set(floor.trail);
  for(const [id,list] of cells.entries()){
    const tiles=[],lines=[],ledges=[],cliffs=[],frozen=[],drifts=[];
    for(const [x,z] of list){
      if(drop(x,z)){pit(x,z,groups[id],drop);continue;}
      if(mat.ice&&floor.grid[z][x]==='i'){
        frozen.push(worldUV(new THREE.BoxGeometry(1,.2,1).translate(x+.5,-.1,z+.5),3));
        lines.push(x,.008,z,x+1,.008,z, x+1,.008,z,x+1,.008,z+1, x+1,.008,z+1,x,.008,z+1, x,.008,z+1,x,.008,z);
        continue;
      }
      // Deep snow lies in low heaps that a token still stands clear of.
      if(mat.snow&&floor.grid[z][x]==='k')for(const [dx,dz,r] of [[.3,.34,.27],[.68,.6,.31],[.62,.22,.2]])
        drifts.push(new THREE.SphereGeometry(r,7,4,0,Math.PI*2,0,Math.PI/2).scale(1,.42,1).translate(x+dx,0,z+dz));
      const cell=heights.get(x+':'+z),top=.008;
      // Under raised ground the floor still runs, so nothing shows through at its foot.
      // Open snow under the sky lies evener than a cave floor.
      tiles.push(tinted(block(1,.2,1,x+.5,-.2,z+.5,3),mat.snowfield&&floor.outdoors?between(.97,1.02):floor.theme==='jungle'?between(.93,1.04):between(.82,1.05)));
      // Where feet have packed it, the snow is greyer.
      if(trodden.has(x+','+z))tinted(tiles.at(-1),between(.74,.8),[1,.97,.94]);
      if(!cell){lines.push(x,top,z,x+1,top,z, x+1,top,z,x+1,top,z+1, x+1,top,z+1,x,top,z+1, x,top,z+1,x,top,z);continue;}
      const piece=raisedSquare(x,z,cell),shade=between(.98,1.12);
      ledges.push(...piece.up.map(geometry=>tinted(worldUV(geometry,3),shade)));
      cliffs.push(...piece.faces.map(geometry=>tinted(worldUV(geometry,1.3),.92)));
      lines.push(...piece.lines);
    }
    for(const [parts,material] of [[frozen,mat.ice],[drifts,mat.snow]])if(parts.length){
      mesh(mergeGeometries(parts),material,groups[id],{cast:false});
      for(const part of parts)part.dispose();
    }
    if(!tiles.length){
      if(lines.length)groups[id].add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),gridLines));
      continue;
    }
    mesh(mergeGeometries(tiles),floor.outdoors&&mat.snowfield||mat.floor,groups[id],{cast:false});
    if(ledges.length)raised.push(mesh(mergeGeometries(ledges),mat.ledge??mat.floor,groups[id]));
    if(cliffs.length)raised.push(mesh(mergeGeometries(cliffs),mat.wall??mat.floor,groups[id]));
    for(const item of [...tiles,...ledges,...cliffs])item.dispose();
    groups[id].add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),gridLines));
  }
}

let authoredGridLines=null;
/** A drawn map has no soft lamp over each room, so its flagstones are paler to begin with. */
let paleFloor=null;
/** Draw only the explored cells of each chunk. Newly explored cells only rebuild their own chunk. */
function setAuthoredSeen(seen,lit){
  let changed=false;
  const inView=[];
  const ink=mask.getContext('2d');ink.fillStyle='#fff';
  authoredCells.clear();
  for(const [id,list] of cells.entries()){
    const visible=list.filter(([x,z])=>seen(x,z));
    for(const [x,z] of visible){authoredCells.add(x+':'+z);if(lit(x,z))inView.push(x+':'+z);}
    const stamp=fitting+'|'+visible.map(point=>point.join(':')).join(',');
    let entry=authoredFloors.get(id);
    if(entry?.stamp===stamp)continue;
    if(!entry){
      entry={group:new THREE.Group()};
      groups[id].add(entry.group);authoredFloors.set(id,entry);
    }
    entry.stamp=stamp;changed=true;
    const {group}=entry;
    for(const item of [...group.children]){item.geometry.dispose();group.remove(item);}
    for(const [x,z] of list)ink.clearRect(x,z,1,1);
    shown[id]=groups[id].visible=Boolean(visible.length);
    if(!visible.length)continue;
    // The painting is the floor; only the marks on it need to know what is in sight.
    if(floor.painted){for(const [x,z] of visible)ink.fillRect(x,z,1,1);continue;}
    const tiles=[],lines=[];
    for(const [x,z] of visible){
      ink.fillRect(x,z,1,1);
      const shade=.87+((x*13+z*17)%9)*.015;
      for(const [left,top,w,d] of fitted?fitted.get(z*floor.cols+x)??[]:[[x,z,1,1]]){
        tiles.push(tinted(block(w,.16,d,left+w/2,-.16,top+d/2,3),shade,floor.tint?.[z]?.[x]));
        if(Number.isInteger(top))lines.push(left,.008,top,left+w,.008,top);
        if(Number.isInteger(left))lines.push(left,.008,top,left,.008,top+d);
      }
    }
    if(!tiles.length)continue;
    mesh(mergeGeometries(tiles),paleFloor,group,{cast:false});
    for(const tile of tiles)tile.dispose();
    group.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),authoredGridLines));
  }
  const looking=inView.join();
  if(looking!==litStamp){
    litStamp=looking;litCells.clear();
    for(const key of inView)litCells.add(key);
    changed=true;
  }
  if(changed)buildWalls();
}

const tracedSegmentKey=({x1,y1,x2,y2})=>[x1,y1,x2,y2].join(':');
const nearAuthoredCell=(x,z)=>authoredCells.has(Math.floor(x)+':'+Math.floor(z));
function tracedSideSeen(segment,side){
  const {x1,y1,x2,y2}=segment,dx=x2-x1,dz=y2-y1,length=Math.hypot(dx,dz);
  const nx=-dz/length*side,nz=dx/length*side;
  for(const at of [.2,.5,.8])for(const distance of [.14,.43]){
    if(nearAuthoredCell(x1+dx*at+nx*distance,y1+dz*at+nz*distance))return true;
  }
  return false;
}
/**
 * A full wall covers nearly two squares of whatever lies behind it. It stands full only over rock, part way
 * over floor that is just remembered, and is cut right down where someone can see what is behind.
 */
function standsOver({x1,y1,x2,y2}){
  const ax=-Math.sin(view.goal),az=-Math.cos(view.goal);
  let height=WALL;
  for(const at of [.15,.5,.85])for(const far of [.2,.65,1.1,1.55,1.9]){
    const x=x1+(x2-x1)*at+ax*far,z=y1+(y2-y1)*at+az*far;
    if(!nearAuthoredCell(x,z))continue;
    if(litCells.has(Math.floor(x)+':'+Math.floor(z)))return LOW;
    height=MID;
  }
  return height;
}
/** Round a painted building, only the wall at the back stands tall: nothing of the room lies behind it. */
function paintedWallHeight({x1,y1,x2,y2,low}){
  if(low)return PAINTED_LOW;
  const ax=-Math.sin(view.goal),az=-Math.cos(view.goal),x=(x1+x2)/2,z=(y1+y2)/2;
  const within=way=>[.35,1,1.7].some(far=>inside(paintedOutline,x+ax*far*way,z+az*far*way));
  const behind=within(1),before=within(-1);
  return before&&!behind?TALL:behind&&!before?PAINTED_LOW:PARTITION;
}
/** A converted map (its plan gives a size) that is not a building seen from outside. */
const wallsBySight=()=>Boolean(floor.painted.plan.size)&&!paintedOutline.length;
function tracedWallHeight(segment){
  if(!tracedSideSeen(segment,1)&&!tracedSideSeen(segment,-1))return 0;
  if(!floor.painted)return segment.low?LOW:standsOver(segment);
  if(!wallsBySight())return paintedWallHeight(segment);
  // With no building outline to go by, a converted dungeon stands its walls by what is in sight.
  return segment.low?PAINTED_LOW:Math.max(PARTITION,standsOver(segment));
}
/** A stretch of full wall under two squares reads as a stray post, so it is cut down with the rest. */
function lowerStubs(){
  const tall=tracedWalls.filter(segment=>segment.height>LOW),meeting=new Map();
  const ends=({x1,y1,x2,y2})=>[x1.toFixed(1)+','+y1.toFixed(1),x2.toFixed(1)+','+y2.toFixed(1)];
  for(const segment of tall)for(const end of ends(segment))(meeting.get(end)??meeting.set(end,[]).get(end)).push(segment);
  const seen=new Set();
  for(const first of tall){
    if(seen.has(first))continue;
    const stretch=[first];seen.add(first);let length=0;
    for(const segment of stretch){
      length+=Math.hypot(segment.x2-segment.x1,segment.y2-segment.y1);
      for(const end of ends(segment))for(const other of meeting.get(end))if(!seen.has(other)){seen.add(other);stretch.push(other);}
    }
    if(length<1.9)for(const segment of stretch)segment.height=LOW;
  }
}
/** The patches the traced walls are merged in, made afresh whenever the walls themselves change. */
function patchWalls(){
  for(const patch of wallPatches.values())for(const item of patch.meshes){item.geometry.dispose();walls.remove(item);}
  wallPatches.clear();sliding.clear();
  for(const segment of tracedWalls){
    const key=Math.floor((segment.x1+segment.x2)/2/PATCH)+':'+Math.floor((segment.y1+segment.y2)/2/PATCH);
    let patch=wallPatches.get(key);
    if(!patch)wallPatches.set(key,patch={segments:[],meshes:[],stamp:''});
    patch.segments.push(segment);segment.patch=patch;
  }
}
/** Rebuild whichever of these patches has a wall standing differently from before. */
function raiseWalls(patches){
  for(const patch of patches){
    const stamp=patch.segments.map(segment=>segment.drawn||0).join();
    if(stamp===patch.stamp)continue;
    patch.stamp=stamp;
    for(const item of patch.meshes){item.geometry.dispose();walls.remove(item);}
    patch.meshes=[];
    const bodies=[],caps=[];
    for(const {x1,y1,x2,y2,drawn:height} of patch.segments){
      if(!height)continue;
      const dx=x2-x1,dz=y2-y1,length=Math.hypot(dx,dz),angle=Math.atan2(dz,dx),x=(x1+x2)/2,z=(y1+y2)/2;
      bodies.push(block(length+.04,height,.12,0,-.12,0,1.2).rotateY(-angle).translate(x,0,z));
      caps.push(block(length+.045,.055,.15,0,height-.12,0,1.2).rotateY(-angle).translate(x,0,z));
    }
    if(!bodies.length)continue;
    patch.meshes=[mesh(mergeGeometries(bodies),mat.wall,walls),mesh(mergeGeometries(caps),mat.cap,walls)];
    for(const part of [...bodies,...caps])part.dispose();
  }
}
/** Ease walls up or down, a third of a second from cut to full. */
function slideWalls(dt){
  if(!sliding.size)return;
  const moved=new Set(),step=(WALL-LOW)*dt*3;
  for(const segment of sliding){
    const gap=segment.height-segment.drawn;
    if(Math.abs(gap)<=step){segment.drawn=segment.height;sliding.delete(segment);}
    else segment.drawn+=Math.sign(gap)*step;
    moved.add(segment.patch);
  }
  raiseWalls(moved);
  // Shadows are dear, so they catch up once the walls have settled.
  if(!sliding.size)shadowsDirty=true;
}
function buildTracedWalls(){
  const bodies=[],caps=[];
  for(const segment of tracedWalls)segment.height=tracedWallHeight(segment);
  if(floor.painted){
    painting?.setWalls(tracedWalls.map(({x1,y1,x2,y2,height})=>({ax:x1,az:y1,bx:x2,bz:y2,height})));
    for(const door of doors){
      const height=tracedWallHeight(door.segment);
      door.group.visible=Boolean(height);
      door.group.scale.y=!wallsBySight()?(height===TALL?1:.55):height===WALL?1:height===MID?.86:.62;
    }
    return;
  }
  lowerStubs();
  sliding.clear();
  for(const segment of tracedWalls){
    // A wall newly come to light is simply there; one already standing slides to its new height.
    if(!segment.drawn||!segment.height)segment.drawn=segment.height;
    else if(segment.drawn!==segment.height)sliding.add(segment);
  }
  raiseWalls(wallPatches.values());
  for(const door of doors){
    const height=tracedWallHeight(door.segment);
    door.group.visible=Boolean(height);
    // A door is something to click, so it keeps most of its height even where the walls are cut.
    door.group.scale.y=height===LOW?.62:height===MID?.86:1;
  }
  placeFixtures();
  shadowsDirty=true;
}

// ---------- torches and other lights on an authored map ----------
const fixtureNodes=new Map(),tintedLicks=new Map();
let fixtures=[],fixtureStamp='';
const FIXTURE_LAMPS={torch:[13,10],lantern:[12,9],candles:[5,5],glow:[6,5.5],sword:[4,4.5],forge:[10,8]};
/** The flame strip recoloured, keeping its light and shade. */
function lickSet(color){
  if(!color||color==='#ffad61')return null;
  if(!tintedLicks.has(color))tintedLicks.set(color,[0,1,2].map(i=>painted(c=>{
    art.flame(c,8,15,i/9);
    const shape=document.createElement('canvas');shape.width=c.canvas.width;shape.height=c.canvas.height;
    shape.getContext('2d').drawImage(c.canvas,0,0);
    c.globalCompositeOperation='color';c.fillStyle=color;c.fillRect(0,0,shape.width,shape.height);
    c.globalCompositeOperation='destination-in';c.drawImage(shape,0,0);
  },16)));
  return tintedLicks.get(color);
}
function fixtureNode({x,y,kind,color}){
  const group=new THREE.Group(),post=new THREE.Group();
  group.userData.moving=true;group.add(post);
  groups[areaAt(x,y)].add(group);
  const hue=new THREE.Color(color).getHex(),set=lickSet(color),quiet={cast:false};
  const lit=()=>new THREE.MeshBasicMaterial({color:hue});
  const halo=(px,py,pz,size,opacity)=>{
    const item=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:new THREE.Color(hue),blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity}));
    item.position.set(px,py,pz);item.scale.setScalar(size);group.add(item);
  };
  const part=(w,h,d,px,py,pz)=>new THREE.BoxGeometry(w,h,d).translate(px,py,pz);
  let height=1.55;
  if(kind==='torch'){
    mesh(part(.13,.52,.13,0,.96,0),mat.darkWood,group,quiet);
    mesh(mergeGeometries([part(.2,.08,.2,0,1.2,0),part(.06,.06,.16,0,.94,-.08)]),mat.iron,group,quiet);
    mesh(part(.15,.1,.15,0,1.29,0),mat.bone,group,quiet);
    mesh(part(.12,.75,.12,0,.375,0),mat.darkWood,post,quiet);
    mesh(part(.32,.07,.32,0,.385,0),mat.iron,post,quiet);
    flame(group,0,1.56,.05,.8,hue,set,1.35);
  }else if(kind==='lantern'){
    mesh(mergeGeometries([part(.22,.04,.22,0,.88,.1),part(.16,.04,.16,0,1.17,.1),part(.03,.08,.03,0,1.22,.1),
      ...[-.1,.1].flatMap(a=>[-.1,.1].map(b=>part(.018,.27,.018,a,1.02,.1+b)))]),mat.iron,group,quiet);
    mesh(part(.16,.24,.16,0,1.02,.1),lit(),group,quiet);
    halo(0,1.02,.1,1.1,.55);height=1.35;
  }else if(kind==='candles'){
    mesh(part(.6,.05,.22,0,.62,.08),mat.iron,group,quiet);
    for(const [px,tall,pz] of [[-.18,.16,.08],[.02,.26,.1],[.2,.11,.07]]){
      mesh(new THREE.CylinderGeometry(.045,.05,tall,7).translate(px,.65+tall/2,pz),mat.wax,group,quiet);
      flame(group,px,.67+tall,pz,.17,hue);
    }
    height=1.15;
  }else if(kind==='sword'){
    mesh(mergeGeometries([-.2,.2].map(px=>part(.08,.62,.08,px,.31,0)).concat(part(.5,.07,.1,0,.62,0))),mat.darkWood,group);
    mesh(mergeGeometries([part(.07,.72,.03,0,.62,.08),part(.26,.05,.05,0,.99,.08)]),lit(),group,quiet);
    halo(0,.7,.1,1.6,.5);height=1.1;
  }else if(kind==='forge'){
    mesh(part(.9,.42,.46,0,.21,.16),mat.carved,group);
    mesh(part(.62,.05,.28,0,.44,.18),lit(),group,quiet);
    for(const px of [-.16,.14])flame(group,px,.44,.18,.28,hue,set);
    height=1.1;
  }else{
    for(const [px,pz,size] of [[-.16,.05,.13],[.14,-.08,.09],[.06,.17,.07]])
      mesh(new THREE.OctahedronGeometry(size).scale(.7,1.4,.7).translate(px,size,pz),lit(),group,quiet);
    halo(0,.3,0,1.2,.32);height=1;
  }
  const [power,reach]=FIXTURE_LAMPS[kind]??FIXTURE_LAMPS.torch;
  lamp(areaAt(x,y),x+.5,height,y+.5,{color:hue,power,reach});
  return {x,y,kind,group,post,height,source:sources.at(-1)};
}
/** The nearest stretch of wall to a square's middle, if the square stands against one. */
function mountFor(x,z){
  let best=null,gap=1.05;
  for(const segment of tracedWalls){
    const {x1,y1,x2,y2}=segment,dx=x2-x1,dz=y2-y1,along=THREE.MathUtils.clamp(((x-x1)*dx+(z-y1)*dz)/(dx*dx+dz*dz),0,1);
    const px=x1+dx*along,pz=y1+dz*along,far=Math.hypot(x-px,z-pz);
    if(far<gap){gap=far;best={segment,x:px,z:pz,nx:(x-px)/(far||1),nz:(z-pz)/(far||1)};}
  }
  return best;
}
/** Hang each light on its wall, lowered with a cut-away wall, and keep the unexplored ones out. */
function placeFixtures(){
  for(const node of fixtureNodes.values()){
    const seen=node.wanted&&authoredCells.has(node.x+':'+node.y);
    node.group.visible=seen;node.source.hidden=!seen;
    if(!seen)continue;
    const cx=node.x+.5,cz=node.y+.5,mount=node.kind==='glow'||node.kind==='sword'?null:mountFor(cx,cz);
    let px=cx,pz=cz,drop=0,nx=0,nz=1,stands=!mount;
    if(mount){
      ({nx,nz}=mount);px=mount.x+nx*.11;pz=mount.z+nz*.11;
      if(mount.segment.height===LOW&&node.kind!=='forge')drop=node.kind==='candles'?-.34:-.72;
      // On a wall part way up, a light hangs that much lower.
      else if(mount.segment.height===MID&&node.kind!=='forge')drop=MID-WALL;
      // A torch by a cut-away wall stands on its own stake.
      if(mount.segment.height===LOW&&node.kind==='torch'){drop=-.35;stands=true;}
    }
    node.group.position.set(px,drop,pz);node.group.rotation.y=Math.atan2(nx,nz);
    node.post.visible=stands;
    node.source.position.set(px+(mount?nx*.3:0),node.height+drop*.5,pz+(mount?nz*.3:0));
    for(const slot of pool)if(slot.source===node.source)slot.light.position.copy(node.source.position);
  }
  sorted=0;shadowsDirty=true;
}
/** Show a living figure inside the cage or above the tied silk. */
function held(x,z,parent,prop,{wrapped=false,door=null}={}){
  const who=new THREE.Group();
  who.position.set(x,wrapped ? .015 : .08,z);
  who.userData.moving=true;
  if(prop.id)who.name=prop.id;
  parent.add(who);
  const frames=wrapped?art.cocoonFrames:art.prisonerFrames;
  const tile=sceneryTile(who,frames[0],0,0,0,{scale:.78});
  const idle={tile,frames,phase:0};
  idlers.push(idle);
  if(prop.id)captives.set(prop.id,{who,idle,wrapped,door,x,z,exit:door?awayFrom(prop):null,freed:false});
}
/** Something tall in the rock behind the lord's room, lit from itself: it shows however dark the way there is. */
function landmark({x,z,kind}){
  const g=new THREE.Group();world.add(g);
  // Built about its own foot, then stood up larger than anything near it.
  g.position.set(x+.5,0,z+.5);g.scale.setScalar(1.5);
  const px=0,pz=0,glow=color=>new THREE.MeshBasicMaterial({color});
  if(kind==='statue'){
    mesh(mergeGeometries([block(.9,1.6,.9,px,0,pz,1.4),block(1.05,.18,1.05,px,1.6,pz,1.4)]),mat.carved,g);
    mesh(mergeGeometries([new THREE.ConeGeometry(.42,1.5,8).translate(px,2.5,pz),new THREE.SphereGeometry(.2,8,6).translate(px,3.36,pz),
      new THREE.BoxGeometry(.08,.9,.08).translate(px+.34,3.25,pz)]),mat.carved,g);
    mesh(new THREE.OctahedronGeometry(.2).translate(px+.34,3.86,pz),glow(0x8fd8ff),g,{cast:false,receive:false});
  }else if(kind==='spire'&&mat.shard){
    mesh(mergeGeometries([[0,0,.36,2.1,0],[.34,.12,.18,1.1,.32],[-.34,-.1,.22,1.4,-.28]].map(([dx,dz,r,h,lean])=>
      new THREE.OctahedronGeometry(r).scale(1,h/r,1).rotateZ(lean).translate(px+dx,h,pz+dz))),mat.ice,g,{cast:false,receive:false});
    mesh(new THREE.OctahedronGeometry(.17).translate(px,4.5,pz),mat.shard,g,{cast:false,receive:false});
  }else if(kind==='spire'){
    mesh(mergeGeometries([[0,0,.34,1.8,0],[.3,.1,.18,1,.35],[-.3,-.1,.2,1.2,-.3]].map(([dx,dz,r,h,lean])=>
      new THREE.OctahedronGeometry(r).scale(1,h/r,1).rotateZ(lean).translate(px+dx,h,pz+dz))),glow(0x8f7aff),g,{cast:false,receive:false});
  }else{
    mesh(mergeGeometries([block(1,2.6,1,px,0,pz,1.4),block(1.16,.22,1.16,px,2.6,pz,1.4)]),mat.carved,g);
    mesh(new THREE.BoxGeometry(.7,.06,.7).translate(px,2.85,pz),glow(0xd8480c),g,{cast:false,receive:false});
    for(const [dx,dz] of [[0,0],[.16,.12],[-.14,.08]])flame(g,px+dx,3.15,pz+dz,.9);
  }
}
/** A column of pale light over each place still worth finding, so there is something to walk toward across the dark. */
const beacons=new Map();
// The tavern's back wall, one place to each trophy: the column, how far out from the wall and how high.
// Each takes down what hung there (the net, the painting, the shield, the herbs); the crown goes over the fire.
const TROPHY_SPOTS={keep:[2,0,.86],underdark:[4,0,.86],forge:[13,0,.86],frost:[6,0,.86],hold:[10,0,.86],crystal:[12,0,.86],crown:[8,.32,1.68]};
// What the floor hung on that wall, by column.
const backWall=new Map();
const trophyWall=new Map();
/** Hang a trophy for every place the tavern has seen beaten. */
export function setTrophies(heads={}){
  if(!floor||floor.style!=='tavern'||floor.authored||floor.painted)return;
  for(const [place,head] of Object.entries(heads)){
    const spot=TROPHY_SPOTS[place],hung=trophyWall.get(place);
    if(!spot||hung?.head===head)continue;
    const [x,out,y]=spot,area=areaAt(x,1);
    if(area<0)continue;
    // A newer head from the same place takes the old one's spot.
    if(hung){hung.group.removeFromParent();sconceGroups.splice(sconceGroups.indexOf(hung),1);}
    const group=trophy(head,y);
    backWall.get(x)?.removeFromParent();
    group.position.set(x+.5,0,1+out);
    groups[area].add(group);
    const entry={source:{area,wall:x+',0'},group,head};
    group.visible=!cut.has(entry.source.wall);
    sconceGroups.push(entry);trophyWall.set(place,entry);
    shadowsDirty=true;
  }
}
export function setBeacons(list=[]){
  if(!floor)return;
  const wanted=new Set(list.map(entry=>entry.id));
  for(const [id,group] of beacons)if(!wanted.has(id)){
    group.traverse(item=>{item.geometry?.dispose();item.material?.dispose();});
    group.removeFromParent();beacons.delete(id);
  }
  for(const {id,x,z} of list){
    if(beacons.has(id))continue;
    const group=new THREE.Group();world.add(group);beacons.set(id,group);
    for(const [radius,opacity] of [[.07,.34],[.24,.1]])
      mesh(new THREE.CylinderGeometry(radius*.4,radius,6,8,1,true).translate(x+.5,3,z+.5),
        new THREE.MeshBasicMaterial({color:0x9fdcff,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}),group,{cast:false,receive:false});
  }
}
export function setFixtures(list){
  if(!floor.authored)return;
  const stamp=list.map(light=>light.id).join();
  if(stamp===fixtureStamp)return;
  fixtureStamp=stamp;fixtures=list;
  const wanted=new Set(list.map(light=>light.id));
  for(const light of fixtures)if(!fixtureNodes.has(light.id)&&areaAt(light.x,light.y)>=0)fixtureNodes.set(light.id,fixtureNode(light));
  for(const [id,node] of fixtureNodes)node.wanted=wanted.has(id);
  placeFixtures();
}

/** The effective map walls already include discoveries, edits, locks and open doors. */
export function setTracedGeometry(data,revision){
  if(!floor.authored)return;
  // A painted map nobody has walled yet borrows the walls traced in its plan.
  if(floor.painted&&!data?.walls?.length&&!data?.doors?.length){data=paintedWalls;revision=0;}
  if(!data)return;
  if(tracedData===data&&tracedRevision===revision){setDoors(data.doors);return;}
  tracedData=data;tracedRevision=revision;
  const shownDoors=(data.doors??[]).filter(door=>door.state!=='secret'&&Math.hypot(door.x2-door.x1,door.y2-door.y1)>.001);
  const solid=[...(data.walls??[]).filter(wall=>wall.blocksVision!==false||wall.blocksMovement!==false),
    ...(data.doors??[]).filter(door=>door.state==='secret')].filter(seg=>Math.hypot(seg.x2-seg.x1,seg.y2-seg.y1)>.001);
  const signature=solid.map(wall=>tracedSegmentKey(wall)+':'+(wall.blocksVision===false)).join(',')+'|'+
    shownDoors.map(door=>door.id+':'+tracedSegmentKey(door)+':'+(door.state==='window')).join(',');
  if(signature!==tracedKeys){
    tracedKeys=signature;
    // Split long runs along their original line so fog reveals just the portion the party has reached.
    tracedWalls=solid.flatMap(({x1,y1,x2,y2,blocksVision},run)=>{
      const dx=x2-x1,dz=y2-y1,count=Math.ceil(Math.hypot(dx,dz));
      return Array.from({length:count},(_,i)=>({x1:x1+dx*i/count,y1:y1+dz*i/count,x2:x1+dx*(i+1)/count,y2:y1+dz*(i+1)/count,
        low:blocksVision===false,run}));
    });
    patchWalls();
    const existing=new Map(doors.map(door=>[door.id,door]));
    doors=shownDoors.map(segment=>{
      const door=existing.get(segment.id);
      if(door&&tracedSegmentKey(segment)===tracedSegmentKey(door.segment)&&door.window===(segment.state==='window')){
        existing.delete(segment.id);return door;
      }
      return hangTraced(segment);
    });
    for(const {group} of existing.values()){
      group.traverse(item=>item.geometry?.dispose());group.removeFromParent();
    }
    if(!floor.painted){fitted=solid.length?fitFloor(open,floor.cols,floor.rows,solid):null;fitting++;}
    buildWalls();
  }
  setDoors(shownDoors);
}

/** A square with nothing in it: rock faces going down into the dark, and a lip where the floor breaks off. */
function pit(x,z,group,drop){
  const quiet={cast:false};
  if(mat.lava){
    mesh(worldUV(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(x+.5,-.2,z+.5),4),mat.lava,group,{cast:false,receive:false});
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(drop(x+dx,z+dz))continue;
      mesh(block(dx?.1:1,.22,dx?1:.1,x+.5+dx*.45,-.21,z+.5+dz*.45,1.4),mat.cap,group,quiet);
    }
    return;
  }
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
/** A tankard: dark wood with a head of foam, or empty. */
function tankard(g,px,y,pz,full=true){
  mesh(new THREE.CylinderGeometry(.045,.04,.1,7).translate(px,y+.05,pz),mat.darkWood,g,{cast:false});
  mesh(new THREE.CylinderGeometry(.047,.047,.012,7).translate(px,y+.1,pz),full?mat.foam:mat.iron,g,{cast:false});
  mesh(new THREE.TorusGeometry(.03,.007,4,6).rotateY(Math.PI/2).translate(px+.05,y+.055,pz),mat.iron,g,{cast:false});
}
/** A plate with something good on it. */
function platter(g,px,y,pz,food){
  mesh(new THREE.CylinderGeometry(.12,.1,.02,10).translate(px,y+.01,pz),mat.cream,g,{cast:false});
  if(food==='bread')for(const dx of [-.04,.05])mesh(new THREE.SphereGeometry(.05,6,4).scale(1.3,.8,1).translate(px+dx,y+.05,pz+dx*.4),mat.bread,g,{cast:false});
  else if(food==='cheese')mesh(new THREE.CylinderGeometry(.07,.07,.05,3).translate(px,y+.045,pz),mat.cheese,g,{cast:false});
  else if(food==='roast'){
    mesh(new THREE.SphereGeometry(.07,7,5).scale(1.4,.8,1).translate(px,y+.07,pz),mat.ham,g,{cast:false});
    mesh(new THREE.CylinderGeometry(.015,.015,.1,5).rotateZ(Math.PI/2).translate(px+.1,y+.07,pz),mat.bone,g,{cast:false});
  }else for(const [dx,dz] of [[-.04,0],[.04,.02],[0,-.04]])mesh(new THREE.SphereGeometry(.035,6,4).translate(px+dx,y+.05,pz+dz),mat.red,g,{cast:false});
}
/** A wine bottle and two goblets. */
function wineSet(g,px,y,pz){
  mesh(new THREE.CylinderGeometry(.04,.045,.2,7).translate(px,y+.1,pz),mat.wine,g,{cast:false});
  mesh(new THREE.CylinderGeometry(.015,.025,.09,6).translate(px,y+.24,pz),mat.wine,g,{cast:false});
  for(const dx of [.11,.17])mesh(new THREE.CylinderGeometry(.03,.012,.07,6).translate(px+dx,y+.04,pz+.04),mat.glass,g,{cast:false});
}
/** Supper things on a table top of the given height: a cloth, a light, and something to eat and drink. */
function setTable(x,z,y,g,{area,cloth,wide=.46,deep=.4}={}){
  const roll=rand(),at=(spread=.7)=>[x+between(-wide,wide)*spread,z+between(-deep,deep)*spread];
  if(cloth)mesh(box(cloth.w,.012,cloth.d,x,y-.005,z),cloth.colour??mat.cloth,g,{cast:false});
  // A hanging-lantern glow in glass, or a pair of candles.
  if(roll<.5){
    const [px,pz]=at(.3);
    mesh(mergeGeometries([box(.1,.025,.1,px,y,pz),box(.025,.14,.025,px-.04,y,pz-.04),box(.025,.14,.025,px+.04,y,pz+.04)]),mat.brass,g,{cast:false});
    mesh(box(.08,.12,.08,px,y+.015,pz),mat.glow,g,{cast:false});
    flame(g,px,y+.1,pz,.2);
    if(area!=null)lamp(area,px,y+.6,pz,{power:4,reach:4.5});
  }else candles(x+between(-.1,.1),z,y,2,.06);
  const dishes=['bread','cheese','roast','fruit'];
  const [ax,az]=at();platter(g,ax,y,az,dishes[Math.floor(rand()*dishes.length)]);
  const [bx,bz]=at();
  if(roll>.75)wineSet(g,bx,y,bz);else{tankard(g,bx,y,bz,rand()<.7);if(rand()<.6)tankard(g,bx+.1,y,bz+.06,rand()<.5);}
}
/** A flat sprite that keeps facing the camera: statues and the like. */
function standee(parent,name,x,y,z){
  return sceneryTile(parent,name,x,y,z,{cast:true});
}
function tileTexture(name){
  if(!tileTextures.has(name)){
    const {w,h}=art.size(name);
    tileTextures.set(name,painted(c=>art.tile(c,name,0,0),w,h));
  }
  return tileTextures.get(name);
}
function sceneryTile(parent,name,x,y,z,{ground=false,scale=1,cast=false}={}){
  const {w,h}=art.size(name),width=w/DOTS*scale,height=h/DOTS*scale/(ground?1:Math.cos(ELEVATION));
  const geometry=new THREE.PlaneGeometry(width,height);
  if(ground)geometry.rotateX(-Math.PI/2);
  else geometry.translate(0,height/2,0);
  const item=mesh(geometry,new THREE.MeshLambertMaterial({map:tileTexture(name),alphaTest:.5,side:THREE.DoubleSide}),parent,{cast});
  item.position.set(x,y,z);
  if(!ground)standees.push(item);
  return item;
}
/** Which way a thing with its back to a wall faces: out into the room. */
/** The map pinned to the delve board: the keep's rooms in ink, the way in dotted to a red cross. Mid tones, since the board's light lifts them. */
function keepMap(c){
  const dot=(ink,x,y,w=1,h=1)=>{c.fillStyle=ink;c.fillRect(x,y,w,h);};
  const paper='#8e7048',shade='#775b37',floor='#ab9263',ink='#3b2412',red='#8c2317',brass='#d9a93f';
  dot(paper,0,0,64,48);
  for(let i=0;i<110;i++)dot(shade,(i*37+i*i*5)%64,(i*23+i*i*11)%48);
  dot(shade,0,0,64,2);dot(shade,0,46,64,2);dot(shade,0,0,2,48);dot(shade,62,0,2,48);
  // Halls first, then rooms over them, so each doorway reads as open.
  const halls=[[14,34,3,6],[14,33,15,3],[26,24,3,12],[11,21,18,3],[11,13,3,10],[29,26,12,3],[38,18,3,11],[24,11,3,13]];
  const rooms=[[9,38,13,7],[5,7,14,9],[22,20,11,9],[35,30,15,11],[33,10,13,10],[20,4,11,8]];
  for(const [x,y,w,h] of halls)dot(ink,x-1,y-1,w+2,h+2);
  for(const [x,y,w,h] of rooms)dot(ink,x-1,y-1,w+2,h+2);
  for(const [x,y,w,h] of [...halls,...rooms])dot(floor,x,y,w,h);
  for(const [x,y] of [[15,39],[15,36],[18,34],[22,34],[26,34],[27,30],[27,26],[31,27],[35,27],[39,25],[39,21]])dot(red,x,y,2,1);
  for(let i=-2;i<=2;i++){dot(red,39+i,15+i,2,1);dot(red,39+i,15-i,2,1);}
  // The compass, a few lines of writing and the guild's seal.
  dot(ink,55,5,1,9);dot(ink,51,9,9,1);dot(red,55,4,1,4);dot(brass,55,9);
  for(const [x,y,w] of [[50,22,10],[50,25,8],[50,28,11],[4,24,4],[4,27,5],[4,30,3]])dot(ink,x,y,w,1);
  dot(red,53,37,6,6);dot(red,52,38,8,4);dot('#c4533a',54,39,3,2);
  for(const [x,y] of [[2,2],[60,2],[2,44],[60,44]]){dot(ink,x+1,y+1,2,2);dot(brass,x,y,2,2);}
}
const awayFrom=prop=>[0-(prop?.dx??0),0-(prop?.dz??-1)];
// ---------- the card corner ----------
const cardSheet=new Image();
cardSheet.src=new URL('../assets/pixel/cards.png',import.meta.url).href;
/** One card of the CC0 pixel deck (or its back), painted on a small texture as soon as the sheet has loaded. */
function cardMaterial(card){
  const [column,row]=card==='back'?cardBackCell('red'):cardCell(card);
  const canvas=document.createElement('canvas');canvas.width=56;canvas.height=80;
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const paint=()=>{
    const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
    c.drawImage(cardSheet,column*56,row*80,56,80,0,0,56,80);texture.needsUpdate=true;
  };
  if(cardSheet.complete&&cardSheet.naturalWidth)paint();else cardSheet.addEventListener('load',paint,{once:true});
  return new THREE.MeshLambertMaterial({map:texture});
}
/** A card lying face up on a table, upright for the players on the north side: its top edge points south (+z). */
function cardOnTable(g,card,x,y,z,turn=0,size=.2){
  const item=mesh(new THREE.PlaneGeometry(size,size*80/56).rotateX(-Math.PI/2),cardMaterial(card),g,{cast:false});
  item.position.set(x,y,z);item.rotation.y=turn+Math.PI;
  return item;
}
const CHIPS=['chipWhite','chipRed','chipGreen','chipBlack'];
/** A short stack of chips. */
function chipStack(g,x,y,z,count,kind=CHIPS[Math.floor(rand()*CHIPS.length)]){
  for(let i=0;i<count;i++)mesh(new THREE.CylinderGeometry(.052,.052,.02,10).translate(x,y+.01+i*.021,z),mat[kind],g,{cast:false});
}
/** A banker's lamp: a brass stem under a green glass shade, giving the table its warm pool of light. */
function bankersLamp(g,area,x,y,z){
  mesh(mergeGeometries([new THREE.CylinderGeometry(.05,.06,.02,8).translate(x,y+.01,z),new THREE.CylinderGeometry(.01,.01,.17,5).translate(x,y+.095,z)]),mat.brass,g,{cast:false});
  mesh(new THREE.CylinderGeometry(.045,.1,.07,8).translate(x,y+.2,z),mat.capTeal,g,{cast:false});
  mesh(new THREE.CylinderGeometry(.09,.09,.01,8).translate(x,y+.162,z),mat.glow,g,{cast:false});
  if(area!=null)lamp(area,x,y+.45,z,{color:0xffd49a,power:6,reach:5});
}
const feltTexture=draw=>{
  const texture=painted(draw,48,40);
  return new THREE.MeshLambertMaterial({map:texture,transparent:true,depthWrite:false});
};
/** The wheel seen from above: pockets, a wooden cone, spokes and a brass hub. */
function wheelTexture(){
  return painted(c=>{
    const mid=32,wedge=Math.PI*2/37;
    c.fillStyle='#4a2d18';c.beginPath();c.arc(mid,mid,32,0,Math.PI*2);c.fill();
    c.fillStyle='#d8a85a';c.beginPath();c.arc(mid,mid,29,0,Math.PI*2);c.fill();
    for(let i=0;i<37;i++){
      c.fillStyle=i===0?'#1f8059':i%2?'#a8323b':'#1e1c19';
      c.beginPath();c.moveTo(mid,mid);c.arc(mid,mid,27,i*wedge,(i+1)*wedge+.02);c.closePath();c.fill();
    }
    c.fillStyle='#8a5a31';c.beginPath();c.arc(mid,mid,16,0,Math.PI*2);c.fill();
    c.fillStyle='#d8a85a';c.beginPath();c.arc(mid,mid,15,0,Math.PI*2);c.fill();
    c.fillStyle='#6b4326';c.beginPath();c.arc(mid,mid,13,0,Math.PI*2);c.fill();
    c.fillStyle='#d8a85a';c.fillRect(mid-1,mid-13,2,26);c.fillRect(mid-13,mid-1,26,2);
    c.fillStyle='#f6e2a0';c.beginPath();c.arc(mid,mid,4,0,Math.PI*2);c.fill();
  },64);
}

const crystalPiece=kind=>(x,z)=>crystalProp(kind,groupAt(x,z),x,z,floor.heart?[floor.heart.x,floor.heart.z]:[floor.cols/2,floor.rows/2]);
const FURNITURE={
  nest:crystalPiece('nest'),wyrm:crystalPiece('wyrm'),elder:crystalPiece('elder'),shards:crystalPiece('shards'),obelisk:crystalPiece('obelisk'),
  brazier(x,z,area,prop){
    const g=groupAt(x,z);
    const legs=[0,1,2].map(i=>new THREE.CylinderGeometry(.03,.03,.74,5).rotateZ(.2).translate(.2,.34,0).rotateY(i*Math.PI*2/3));
    mesh(mergeGeometries([...legs,new THREE.CylinderGeometry(.33,.17,.22,10).translate(0,.74,0)]).translate(x,0,z),mat.iron,g);
    // The fire sits in its own group, so a cold brazier can be lit later.
    const fire=new THREE.Group();g.add(fire);
    for(const [dx,dz] of [[0,0],[.1,.07],[-.1,.04]])flame(fire,x+dx,.98+rand()*.07,z+dz,.5);
    lamp(area,x,1.35,z,{power:11,shadow:true});
    if(prop){
      const source=sources.at(-1);
      braziers.set(prop.x+':'+prop.z,{fire,source,cold:Boolean(prop.cold)});
      // Cold coals, and a lamp that stays out until it is lit.
      if(prop.cold){mesh(new THREE.CylinderGeometry(.28,.2,.04,10).translate(x,.84,z),mat.iron,g);source.hidden=true;fire.visible=false;}
    }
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
  statue(x,z){
    const g=groupAt(x,z);
    mesh(block(.7,.34,.7,x,0,z),mat.carved,g);
    mesh(new THREE.CylinderGeometry(.14,.26,.7,7).translate(x,.69,z),mat.cap,g);
    mesh(block(.5,.11,.16,x,.86,z),mat.cap,g);
    mesh(new THREE.SphereGeometry(.16,8,6).translate(x,1.2,z),mat.cap,g);
  },
  // Standing water is laid all at once when the floor is built (see layPools); an open drop is floor left out.
  water(){},
  // Trees, idols, bones and paving are sprites and slabs, laid all at once (see jungle.mjs).
  tree(){},paving(){},idol(){},ribs(){},
  chasm(){},
  rubble(x,z){rubble(x,z,10,.36);},
  candles(x,z){candles(x,z,0,4,.24);},
  hazard(x,z){rubble(x,z,14,.45);},
  // Things with a front and a back: built facing +z, then turned with their backs to the wall.
  rack(x,z,area,prop){
    const g=groupAt(x,z),out=awayFrom(prop),blades=[-.24,0];
    placed([-.4,.4].map(at=>box(.08,.95,.08,at,0,-.3)).concat([.3,.78].map(y=>box(.88,.07,.06,0,y,-.3))),out,x,z,mat.wood,g);
    placed(blades.map(at=>box(.07,.6,.03,at,.14,-.24)).concat(new THREE.ConeGeometry(.06,.18,4).translate(.24,1.14,-.24)),out,x,z,mat.steel,g);
    placed(blades.flatMap(at=>[box(.2,.05,.05,at,.74,-.24),box(.05,.2,.05,at,.79,-.24)]).concat(box(.04,1.05,.04,.24,0,-.24)),out,x,z,mat.wood,g);
  },
  bunk(x,z,area,prop){
    const g=groupAt(x,z),out=awayFrom(prop);
    placed([box(.96,.22,.56,0,0,-.18)],out,x,z,mat.carved,g);
    placed([box(.62,.08,.52,.15,.22,-.18)],out,x,z,mat.red,g);
    placed([box(.22,.1,.42,-.33,.22,-.18)],out,x,z,mat.cream,g);
  },
  bench(x,z,area,prop){
    const g=groupAt(x,z),out=awayFrom(prop);
    placed([box(.96,.09,.46,0,.5,-.22)],out,x,z,mat.wood,g);
    placed([-.4,.4].flatMap(at=>[-.4,-.05].map(back=>box(.09,.5,.09,at,0,back))),out,x,z,mat.darkWood,g);
    placed([box(.18,.09,.1,-.22,.59,-.18),box(.24,.03,.03,.12,.59,-.3)],out,x,z,mat.iron,g);
    placed([box(.04,.04,.24,-.22,.59,-.04)],out,x,z,mat.darkWood,g);
    placed([box(.2,.08,.11,.26,.59,-.1),box(.2,.08,.11,.3,.67,-.11)],out,x,z,mat.copper,g);
  },
  trough(x,z,area,prop){
    const g=groupAt(x,z),out=awayFrom(prop);
    placed([box(.9,.12,.48,0,0,-.18),box(.9,.28,.09,0,.12,-.375),box(.9,.28,.09,0,.12,.015),
      ...[-.405,.405].map(at=>box(.09,.28,.3,at,.12,-.18))],out,x,z,mat.carved,g);
    placed([box(.72,.02,.3,0,.3,-.18)],out,x,z,mat.water,g);
  },
  moulds(x,z,area,prop){
    const g=groupAt(x,z),out=awayFrom(prop),at=[-.3,0,.3];
    placed(at.map(x=>box(.25,.08,.56,x,0,-.1)),out,x,z,mat.iron,g);
    placed([box(.15,.02,.44,0,.075,-.1)],out,x,z,mat.ember,g);
    placed([box(.15,.02,.44,.3,.075,-.1)],out,x,z,mat.copper,g);
  },
  crucible(x,z){
    const g=groupAt(x,z);
    for(const turn of [0,2.1,4.2])mesh(block(.16,.16,.16,x+Math.cos(turn)*.24,0,z+Math.sin(turn)*.24,1),mat.carved,g);
    mesh(new THREE.CylinderGeometry(.3,.2,.38,10,1,true).translate(x,.35,z),mat.iron,g);
    mesh(new THREE.TorusGeometry(.3,.035,4,12).rotateX(Math.PI/2).translate(x,.54,z),mat.iron,g);
    mesh(new THREE.CircleGeometry(.27,10).rotateX(-Math.PI/2).translate(x,.5,z),mat.ember,g,{cast:false,receive:false});
  },
  orecart(x,z,area,prop){
    // It stands on its own bit of rail, run along the wall.
    const g=groupAt(x,z),out=awayFrom(prop);
    placed([-.3,.1].map(back=>box(1,.035,.05,0,0,back)),out,x,z,mat.steel,g);
    placed([box(.64,.3,.46,0,.17,-.1)],out,x,z,mat.wood,g);
    placed([-.22,.22].flatMap(at=>[-.34,.14].map(back=>new THREE.CylinderGeometry(.11,.11,.05,9).rotateX(Math.PI/2).translate(at,.13,back)))
      .concat([-.33,.33].map(at=>box(.05,.34,.48,at,.16,-.1))),out,x,z,mat.iron,g);
    placed([[-.18,-.14,.14],[.08,-.04,.16],[.2,-.18,.11],[-.04,-.2,.12]].map(([at,back,r])=>new THREE.DodecahedronGeometry(r).translate(at,.49,back)),out,x,z,mat.carved,g);
    placed([[-.1,-.06],[.17,-.12]].map(([at,back])=>new THREE.OctahedronGeometry(.08).translate(at,.65,back)),out,x,z,mat.gold,g);
  },
  orepile(x,z){
    const g=groupAt(x,z),lump=(r,dx,y,dz)=>new THREE.DodecahedronGeometry(r).rotateY(rand()*6).translate(x+dx,y,z+dz);
    mesh(mergeGeometries([[.2,0,.13,0],[.16,.23,.1,.12],[.14,-.22,.09,.1],[.12,-.02,.08,-.24],[.11,.02,.3,0]].map(([r,dx,y,dz])=>lump(r,dx,y,dz))),mat.carved,g);
    mesh(mergeGeometries([[.05,.1,.3,.08],[.04,-.2,.19,.14],[.045,.26,.21,.02]].map(([r,dx,y,dz])=>lump(r,dx,y,dz))),mat.copper,g,{cast:false});
  },
  coal(x,z,area,prop){
    const g=groupAt(x,z),lumps=[];
    placed([box(.86,.34,.07,0,0,-.4),...[-.4,.4].map(at=>box(.07,.24,.62,at,0,-.07))],awayFrom(prop),x,z,mat.wood,g);
    for(let i=0;i<14;i++){
      const reach=Math.sqrt(rand())*.34,turn=rand()*6.3,r=between(.07,.13);
      lumps.push(new THREE.DodecahedronGeometry(r).translate(x+Math.cos(turn)*reach,r*.6+Math.max(0,.3-reach)*.55,z+Math.sin(turn)*reach));
    }
    mesh(mergeGeometries(lumps),mat.coal,g);
    // The shovel is where somebody left it, stuck in the heap.
    mesh(new THREE.CylinderGeometry(.025,.025,.6,6).rotateZ(-.7).translate(x+.22,.44,z+.06),mat.wood,g);
    mesh(new THREE.BoxGeometry(.16,.03,.13).rotateZ(-.7).translate(x+.02,.24,z+.06),mat.iron,g);
  },
  anvil(x,z){
    const g=groupAt(x,z);
    mesh(new THREE.CylinderGeometry(.24,.29,.34,9).translate(x,.17,z),mat.darkWood,g);
    mesh(mergeGeometries([box(.42,.08,.26,x,.34,z),box(.18,.14,.16,x,.42,z),box(.54,.14,.28,x-.04,.56,z),
      new THREE.ConeGeometry(.11,.28,8).rotateZ(-Math.PI/2).translate(x+.37,.63,z)]),mat.iron,g);
  },
  vent(x,z){
    // An iron grate with the fire showing through it.
    const g=groupAt(x,z);
    mesh(new THREE.CircleGeometry(.34,12).rotateX(-Math.PI/2).translate(x,.012,z),mat.ember,g,{cast:false,receive:false});
    mesh(mergeGeometries([...[-.2,-.07,.07,.2].map(at=>box(.05,.04,.66,x+at,0,z)),
      new THREE.TorusGeometry(.34,.045,4,14).rotateX(Math.PI/2).translate(x,.03,z)]),mat.iron,g,{cast:false});
    flame(g,x,.2,z,.3);
  },
  coins(x,z){
    const g=groupAt(x,z),piles=[[],[]];
    mesh(new THREE.ConeGeometry(.34,.13,9).translate(x,.065,z),mat.copper,g,{cast:false});
    for(let i=0;i<30;i++){
      const reach=Math.sqrt(rand())*.46,turn=rand()*Math.PI*2,px=x+Math.cos(turn)*reach,pz=z+Math.sin(turn)*reach;
      piles[i%3?0:1].push(new THREE.CylinderGeometry(.055,.055,.022,6).rotateZ(between(-.4,.4)).translate(px,.015+Math.max(0,.34-reach)*.4*(.6+rand()*.4),pz));
    }
    piles.forEach((coins,i)=>mesh(mergeGeometries(coins),i?mat.gold:mat.copper,g,{cast:false}));
  },
  ingots(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([[-.17,0,-.1],[.17,0,-.1],[0,0,.18],[0,.13,-.04]].map(([dx,y,dz],i)=>box(i===3?.18:.3,.13,i===3?.34:.17,x+dx,y,z+dz))),mat.copper,g);
  },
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
    // Brass along the top edge and a rail to rest a boot on, down the side the drinkers stand.
    mesh(box(.04,.035,1,x+.46,.8,z),mat.brass,g,{cast:false});
    mesh(new THREE.CylinderGeometry(.022,.022,1,6).rotateX(Math.PI/2).translate(x+.46,.13,z),mat.brass,g,{cast:false});
    for(const dz of [-.4,.4])mesh(box(.04,.13,.04,x+.46,0,z+dz),mat.brass,g,{cast:false});
    // Panels on the front.
    mesh(box(.02,.34,.8,x+.4,.2,z),mat.carved,g,{cast:false});
    mesh(box(.02,.04,.8,x+.401,.36,z),mat.brass,g,{cast:false});
    // What stands on it depends on the square: a bar is never bare.
    const top=.82,spot=((Math.round(z)%5)+5)%5;
    if(spot===0){for(const [dx,dz] of [[-.15,-.2],[.05,-.12],[-.1,.15],[.12,.2]])tankard(g,x+dx,top,z+dz,dz>0);}
    else if(spot===1){
      mesh(box(.5,.02,.34,x,top,z),mat.wood,g,{cast:false});
      mesh(new THREE.CylinderGeometry(.11,.11,.07,10).translate(x-.1,top+.055,z),mat.cheese,g,{cast:false});
      for(const dz of [-.1,.08])mesh(new THREE.SphereGeometry(.06,6,4).scale(1.3,.8,1).translate(x+.14,top+.07,z+dz),mat.bread,g,{cast:false});
    }
    else if(spot===2){
      // Beer taps on a brass tower, with a drip tray.
      mesh(mergeGeometries([box(.12,.3,.5,x-.12,top,z),...[-.14,0,.14].map(dz=>box(.03,.05,.1,x-.03,top+.17,z+dz))]),mat.brass,g,{cast:false});
      mesh(box(.2,.015,.46,x+.05,top,z),mat.iron,g,{cast:false});
      for(const dz of [-.16,.16])tankard(g,x+.12,top,z+dz,false);
    }
    else if(spot===3){
      // The ledger, open, with a quill and a little pile of coins.
      mesh(mergeGeometries([box(.26,.03,.32,x-.1,top,z),box(.24,.01,.14,x-.1,top+.03,z-.08)]),mat.cream,g,{cast:false});
      mesh(box(.28,.012,.34,x-.1,top-.012,z),mat.red,g,{cast:false});
      mesh(new THREE.CylinderGeometry(.012,.004,.22,4).rotateZ(1.2).translate(x+.1,top+.04,z+.12),mat.bone,g,{cast:false});
      for(let i=0;i<4;i++)mesh(new THREE.CylinderGeometry(.03,.03,.012,7).translate(x+.12,top+.007+i*.012,z-.12),mat.gold,g,{cast:false});
    }
    else{
      // Bottles, and a lantern left burning.
      for(const [dx,dz,c] of [[-.18,-.18,mat.red],[-.08,-.28,mat.green],[-.2,-.04,mat.wine]])
        mesh(new THREE.CylinderGeometry(.04,.045,.22,6).translate(x+dx,top+.11,z+dz),c,g,{cast:false});
      mesh(mergeGeometries([box(.12,.02,.12,x+.1,top,z+.12),box(.12,.02,.12,x+.1,top+.2,z+.12)]),mat.iron,g,{cast:false});
      mesh(box(.1,.18,.1,x+.1,top+.02,z+.12),mat.glow,g,{cast:false});
      flame(g,x+.1,top+.12,z+.12,.2);
    }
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
  roundtable(x,z,area){
    const g=groupAt(x,z);
    mesh(mergeGeometries([new THREE.CylinderGeometry(.46,.46,.08,12).translate(x,.54,z),new THREE.CylinderGeometry(.09,.11,.5,8).translate(x,.25,z),
      new THREE.CylinderGeometry(.25,.28,.05,10).translate(x,.025,z)]),mat.wood,g);
    // A cloth with a drape, over the top.
    mesh(new THREE.CylinderGeometry(.5,.52,.02,14).translate(x,.585,z),rand()<.5?mat.red:mat.cloth,g,{cast:false});
    setTable(x,z,.6,g,{area,wide:.4,deep:.36});
  },
  longtable(x,z,area){
    const g=groupAt(x,z);
    mesh(mergeGeometries([box(1.01,.08,.76,x,.5,z),...[-1,1].map(b=>box(.1,.5,.1,x,0,z+b*.28))]),mat.darkWood,g);
    mesh(box(1.01,.02,.4,x,.575,z),mat.cream,g,{cast:false});
    mesh(box(1.01,.022,.12,x,.585,z),mat.velvet,g,{cast:false});
    setTable(x,z,.6,g,{area,wide:.42,deep:.3});
  },
  lowtable(x,z,area,prop){
    const g=groupAt(x,z),[l,r]=prop?.join?.x??[false,false],[u,d]=prop?.join?.z??[false,false];
    // Neighbouring squares of low table are one long table: it runs to the edge where another follows.
    const x0=x-(l?.5:.44),x1=x+(r?.5:.44),z0=z-(u?.5:.36),z1=z+(d?.5:.36),cx=(x0+x1)/2,cz=(z0+z1)/2,w=x1-x0,dp=z1-z0;
    mesh(box(w,.07,dp,cx,.27,cz),mat.darkWood,g);
    mesh(box(w-.1,.014,dp-.1,cx,.34,cz),mat.copper,g,{cast:false});
    mesh(box(w+(l||r?0:-.04),.018,.22,cx,.345,cz),mat.velvet,g,{cast:false});
    for(const [ex,ez,free] of [[x0+.07,z0+.07,!l&&!u],[x1-.07,z0+.07,!r&&!u],[x0+.07,z1-.07,!l&&!d],[x1-.07,z1-.07,!r&&!d]])
      if(free)mesh(box(.08,.27,.08,ex,0,ez),mat.darkWood,g);
    // A bowl of fruit, a candle, a jug: whatever this square of it holds.
    const turn=(Math.round(x)+Math.round(z)*2)%3;
    if(turn===0){platter(g,x,.36,z,'fruit');tankard(g,x+.22,.36,z+.05);}
    else if(turn===1){candles(x,z,.36,3,.08);platter(g,x+.2,.36,z-.03,'bread');}
    else{wineSet(g,x-.12,.36,z);platter(g,x+.2,.36,z+.02,'cheese');}
    if(area!=null&&!l)lamp(area,x,1,z,{power:5,reach:5});
  },
  // Blackjack: a felt table, players along the north side and the dealer opposite.
  cardtable(x,z,area,prop){
    const g=groupAt(x,z),[l,r]=prop?.join?.x??[false,false],middle=l&&r;
    const x0=x-(l?.5:.46),x1=x+(r?.5:.46),w=x1-x0,cx=(x0+x1)/2,d=.9;
    mesh(box(w-.1,.5,d-.2,cx,0,z),mat.darkWood,g);
    mesh(box(w,.06,d,cx,.5,z),mat.wood,g);
    mesh(box(w-.12,.012,d-.12,cx,.56,z),mat.felt,g,{cast:false});
    mesh(box(w,.05,.1,cx,.56,z-d/2+.05),mat.velvet,g,{cast:false});
    mesh(box(w-.04,.01,.015,cx,.565,z+d/2-.04),mat.brass,g,{cast:false});
    // Gilt lines of the betting arc and a ring where each player puts their stake.
    const lines=feltTexture(c=>{
      c.strokeStyle='#e6c987';c.lineWidth=1;c.beginPath();c.arc(24,-14,38,.35,Math.PI-.35);c.stroke();
      c.beginPath();c.arc(24,22,6,0,Math.PI*2);c.stroke();
      c.fillStyle='#e6c987';c.fillRect(22,10,4,1);
    });
    const plane=mesh(new THREE.PlaneGeometry(w-.14,d-.14).rotateX(-Math.PI/2),lines,g,{cast:false});
    plane.position.set(cx,.5735,z);plane.renderOrder=1;
    // Chips and cards, as if a hand were in progress.
    if(rand()<.85)chipStack(g,x-.02,.57,z-.17,1+Math.floor(rand()*4));
    if(rand()<.5)chipStack(g,x+.2,.57,z-.2,1+Math.floor(rand()*3));
    if(middle){
      cardOnTable(g,'K♠',x-.1,.575,z+.2,.12+rand()*.1,.19);
      cardOnTable(g,'back',x+.1,.5755,z+.2,-.1,.19);
    }
    for(const [card,dx] of [[['7♥','10♣','9♦','Q♥','A♣','5♠'][Math.floor(rand()*6)],-.07],[['8♠','J♦','6♣','4♥','K♣','3♦'][Math.floor(rand()*6)],.05]])
      if(rand()<.8)cardOnTable(g,card,x+dx*1.6,.575+dx*.01,z-.02,(rand()-.5)*.5,.19);
    if(!r)bankersLamp(g,area,x+.28,.57,z+.22);
    if(middle)mesh(new THREE.CylinderGeometry(.015,.015,.14,5).translate(x-.3,.64,z+.33),mat.iron,g,{cast:false});
  },
  // Roulette: a wheel in the middle and a betting layout either side, along the east wall.
  roulette(x,z,area,prop){
    const g=groupAt(x,z),[u,d]=prop?.join?.z??[false,false],wheel=u&&d;
    const z0=z-(u?.5:.46),z1=z+(d?.5:.46),dp=z1-z0,cz=(z0+z1)/2,wide=.9;
    mesh(box(wide-.2,.5,dp-.1,x,0,cz),mat.darkWood,g);
    mesh(box(wide,.06,dp,x,.5,cz),mat.wood,g);
    mesh(box(wide-.12,.012,dp-.1,x,.56,cz),mat.felt,g,{cast:false});
    mesh(box(.1,.05,dp,x-wide/2+.05,.56,cz),mat.velvet,g,{cast:false});
    if(wheel){
      mesh(mergeGeometries([new THREE.CylinderGeometry(.4,.43,.1,20).translate(x,.57,z),new THREE.CylinderGeometry(.1,.14,.06,10).translate(x,.55,z)]),mat.darkWood,g);
      mesh(new THREE.TorusGeometry(.4,.018,5,24).rotateX(Math.PI/2).translate(x,.625,z),mat.brass,g,{cast:false});
      const rotor=mesh(new THREE.CircleGeometry(.34,28).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({map:wheelTexture(),emissive:0x1a1208}),g,{cast:false});
      rotor.position.set(x,.628,z);
      spinners.push({item:rotor,speed:.9});
      mesh(new THREE.CylinderGeometry(.012,.012,.1,5).translate(x,.66,z),mat.brass,g,{cast:false});
      mesh(new THREE.SphereGeometry(.05,8,6).translate(x,.71,z),mat.gold,g,{cast:false});
      mesh(new THREE.SphereGeometry(.017,6,5).translate(x-.22,.635,z+.08),mat.cream,g,{cast:false});
      lamp(area,x-.1,1.25,z,{color:0xffd49a,power:7,reach:5.5});
    }else{
      const top=!u;
      const layout=feltTexture(c=>{
        c.fillStyle='#164733';c.fillRect(0,0,48,40);
        for(let row=0;row<4;row++)for(let col=0;col<3;col++){
          const n=row*3+col+(top?1:13),red=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36].includes(n);
          c.fillStyle=top&&n===1?'#a8323b':red?'#a8323b':'#1e1c19';
          c.fillRect(6+col*12,2+row*9,11,8);
        }
        c.strokeStyle='#e6c987';c.strokeRect(5.5,1.5,37,36);
        c.fillStyle='#e6c987';for(const gy of [11,20,29])c.fillRect(6,gy,36,1);
        for(const gx of [18,30])c.fillRect(gx,2,1,35);
      });
      const plane=mesh(new THREE.PlaneGeometry(.78,dp-.12).rotateX(-Math.PI/2).rotateY(Math.PI/2),layout,g,{cast:false});
      plane.position.set(x+.02,.5735,cz);plane.renderOrder=1;
      chipStack(g,x-.1,.57,cz-.15+(top?0:.1),1+Math.floor(rand()*5));
      chipStack(g,x+.12,.57,cz+.12,1+Math.floor(rand()*3));
      if(top)tankard(g,x+.3,.56,z-.3,true);else platter(g,x+.28,.56,cz+.25,'fruit');
    }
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
    const g=groupAt(x,z),wall=z-.5;   // flat on the wall behind, so whoever stands in the square can see all of it
    mesh(mergeGeometries([-.44,.44].map(at=>block(.1,1.4,.1,x+at,0,wall+.05,1))),mat.darkWood,g);
    mesh(block(.98,.76,.05,x,.56,wall+.035,1),mat.wood,g);
    // The keep's map, painted dot by dot, in a frame with a little cornice over it.
    mesh(new THREE.PlaneGeometry(.86,.645).translate(x,.94,wall+.064),new THREE.MeshLambertMaterial({map:painted(keepMap,64,48)}),g,{cast:false});
    mesh(mergeGeometries([box(1,.07,.09,x,.55,wall+.06),box(1,.07,.09,x,1.26,wall+.06),box(.07,.64,.09,x-.465,.62,wall+.06),box(.07,.64,.09,x+.465,.62,wall+.06),
      box(1.12,.07,.16,x,1.33,wall+.08)]),mat.darkWood,g);
    lamp(area,x,1.7,z+.6,{color:0xffd27a,power:1.6,reach:5});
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
  dicetable(x,z){
    const g=groupAt(x,z);
    mesh(mergeGeometries([block(.82,.08,.7,x,.46,z),...[-1,1].flatMap(a=>[-1,1].map(b=>block(.08,.46,.08,x+a*.32,0,z+b*.26)))]),mat.wood,g);
    mesh(mergeGeometries([[-.14,.02],[.06,-.12],[.12,.1]].map(([dx,dz])=>box(.08,.08,.08,x+dx,.54,z+dz).rotateY(0))),mat.bone,g,{cast:false});
    mesh(mergeGeometries([[-.28,-.2],[-.22,-.14],[.26,.18],[.3,-.2]].map(([dx,dz])=>new THREE.CylinderGeometry(.05,.05,.025,6).translate(x+dx,.555,z+dz))),mat.gold,g,{cast:false});
    mesh(new THREE.CylinderGeometry(.07,.06,.16,6).translate(x+.24,.62,z-.02),mat.clay,g);
  },
  cookfire(x,z,area){
    // A ring of stones, a fire, and a black pot slung over it.
    const g=groupAt(x,z);
    mesh(mergeGeometries([0,1,2,3,4,5,6].map(i=>new THREE.DodecahedronGeometry(.11).translate(x+Math.cos(i*.9)*.34,.07,z+Math.sin(i*.9)*.34))),mat.carved,g);
    for(const [dx,dz] of [[-.08,0],[.09,.05]])flame(g,x+dx,.14,z+dz,.36);
    mesh(mergeGeometries([-.4,.4].map(at=>box(.06,.8,.06,x+at,0,z)).concat(box(.86,.05,.05,x,.78,z))),mat.darkWood,g);
    mesh(new THREE.SphereGeometry(.2,9,6,0,Math.PI*2,Math.PI/2,Math.PI/2).translate(x,.62,z),mat.iron,g);
    mesh(new THREE.CylinderGeometry(.012,.012,.18,4).translate(x,.7,z),mat.iron,g,{cast:false});
    lamp(area,x,1,z,{power:7,reach:6});
  },
  cage(x,z,area,prop){
    const room=groupAt(x,z),cage=new THREE.Group(),door=new THREE.Group(),posts=[];
    const [dx,dz]=awayFrom(prop);
    cage.position.set(x,0,z);cage.rotation.y=Math.atan2(dx,dz);room.add(cage);
    for(const side of [-.38,.38]){
      for(const along of [-.38,0,.38])posts.push(box(.05,1.05,.05,side,.08,along));
      posts.push(box(.82,.06,.06,0,1.13,side),box(.06,.06,.82,side,1.13,0));
    }
    posts.push(box(.05,1.05,.05,0,.08,-.38),box(.86,.08,.86,0,0,0));
    mesh(mergeGeometries(posts),mat.steel,cage);
    door.position.set(-.38,.08,.38);door.userData.moving=true;cage.add(door);
    mesh(mergeGeometries([.17,.38,.59].map(at=>box(.034,1.02,.034,at,0,0))
      .concat(box(.72,.045,.04,.38,.17,0),box(.72,.045,.04,.38,.87,0))),mat.steel,door);
    held(x+.12,z-.05,room,prop,{door});
  },
  cocoon(x,z,area,prop){
    const g=groupAt(x,z);
    mesh(new THREE.CircleGeometry(.44,10).rotateX(-Math.PI/2).translate(x,.014,z),mat.web,g,{cast:false});
    held(x,z,g,prop,{wrapped:true});
  },
  column(x,z){
    // Leaning, split, and its foot half gone: it would not take much.
    const g=groupAt(x,z);
    mesh(block(.7,.2,.7,x,0,z,1.4),mat.carved,g);
    mesh(new THREE.CylinderGeometry(.19,.25,.62,8).translate(x,.51,z),mat.carved,g);
    mesh(new THREE.CylinderGeometry(.22,.2,1,8).translate(0,.5,0).rotateZ(.16).translate(x+.05,.86,z),mat.carved,g);
    mesh(block(.52,.14,.52,x-.14,1.82,z,1.2),mat.carved,g);
    // The break: a gap clean through, and a crack running up out of it.
    mesh(new THREE.CylinderGeometry(.235,.235,.09,8).translate(x+.03,.87,z),mat.hollow,g,{cast:false});
    mesh(mergeGeometries([[-.04,1.02,.22,.6],[.03,1.2,.22,-.6],[-.03,.68,.23,.5]].map(([dx,y,dz,tilt])=>new THREE.BoxGeometry(.06,.28,.05).rotateZ(tilt).translate(x+dx,y,z+dz))),mat.hollow,g,{cast:false});
    mesh(new THREE.DodecahedronGeometry(.17).translate(x+.34,.14,z+.28),mat.carved,g);
    rubble(x,z,6,.4);
  },
  spire(x,z){
    const g=groupAt(x,z);
    mesh(worldUV(new THREE.CylinderGeometry(.13,.2,.5,7).translate(x,.25,z),1.2),mat.carved,g);
    mesh(worldUV(new THREE.ConeGeometry(.34,1.5,7).rotateZ(-.08).translate(x-.02,1.2,z),1.2),mat.carved,g);
    mesh(new THREE.BoxGeometry(.4,.04,.4).rotateZ(.2).translate(x,.5,z),mat.hollow,g,{cast:false});
    rubble(x,z,7,.42);
  },
  trader(x,z,area){
    // A hooded peddler behind a pack of wares.
    const g=groupAt(x,z);
    mesh(block(.6,.04,.44,x,0,z+.14,1),mat.velvet,g);
    for(const [dx,paint] of [[-.18,mat.red],[0,mat.green],[.18,mat.gold]])
      mesh(new THREE.CylinderGeometry(.05,.065,.16,7).translate(x+dx,.12,z+.24),paint,g);
    // A little gnome with a staff, breathing behind his wares.
    const frames=[0,1,2,3].map(i=>'npc_peddler_idle_anim_f'+i);
    const tile=sceneryTile(g,frames[0],x,-.03,z-.16,{scale:.8,cast:true});
    idlers.push({tile,frames,phase:rand()*4});
    mesh(block(.3,.4,.24,x+.28,0,z-.24,1),mat.wood,g);
    candles(x-.32,z+.05,0,1,.02);
    lamp(area,x,1.5,z+.4,{color:0xffd27a,power:6,reach:6});
  },
  lever(x,z,area,prop){
    const g=groupAt(x,z),sign={moon:mat.cream,star:mat.gold,sun:mat.red,skull:mat.bone,crown:mat.gold,eye:mat.blue};
    mesh(block(.5,.26,.4,x,0,z,1.2),mat.carved,g);
    mesh(box(.26,.14,.03,x,.07,z+.21),sign[prop.symbol?.toLowerCase()]??mat.blue,g,{cast:false});
    const tile=sceneryTile(g,'lever_left',x,.24,z,{scale:.85});
  },
  fountain(x,z,area){
    const room=groupAt(x,z),g=new THREE.Group(),waterMotion=new THREE.Group();
    room.add(g);g.add(waterMotion);waterMotion.userData.moving=true;
    mesh(new THREE.CylinderGeometry(.44,.34,.22,10).translate(x,.11,z),mat.carved,g);
    mesh(new THREE.TorusGeometry(.389,.044,4,10).rotateX(-Math.PI/2).translate(x,.23,z),mat.carved,g);
    mesh(new THREE.CircleGeometry(.37,10).rotateX(-Math.PI/2).translate(x,.225,z),mat.water,g,{cast:false});
    mesh(new THREE.CylinderGeometry(.063,.093,.16,7).translate(x,.3,z),mat.carved,g);
    const water=new THREE.MeshBasicMaterial({color:0x81c7e8});
    const ripple=mesh(new THREE.RingGeometry(.84,1,12).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:0x85ddf4,transparent:true,depthWrite:false}),waterMotion,{cast:false,receive:false});
    ripple.position.set(x,.229,z);
    const dropShape=new THREE.OctahedronGeometry(.021);
    const drops=Array.from({length:6},()=>mesh(dropShape,water,waterMotion,{cast:false,receive:false}));
    springs.push({room,x,z,ripple,drops});
    lamp(area,x,1.35,z,{color:0x8fd8ff,power:6,reach:6});
  },
  pine(x,z){
    const g=groupAt(x,z),tall=between(.85,1.2);
    mesh(new THREE.CylinderGeometry(.09,.13,.4,6).translate(x,.2,z),mat.darkWood,g);
    const tiers=[[.46,.7,.62],[.36,.62,1.02],[.25,.55,1.4]];
    mesh(mergeGeometries(tiers.map(([r,h,y])=>new THREE.ConeGeometry(r,h,7).translate(x,y*tall,z))),mat.pine,g);
    // Snow sits on the top of every tier.
    mesh(mergeGeometries(tiers.map(([r,h,y])=>new THREE.ConeGeometry(r*.55,h*.5,7).translate(x,y*tall+h*.27,z))),mat.snow,g);
  },
  iceboulder(x,z){
    const g=groupAt(x,z);
    const lumps=[[-.12,.06,.3],[.2,-.12,.21],[.12,.22,.15]];
    mesh(mergeGeometries(lumps.map(([dx,dz,r])=>new THREE.DodecahedronGeometry(r).scale(1,.85,1).translate(x+dx,r*.7,z+dz))),mat.wall,g);
    mesh(mergeGeometries(lumps.map(([dx,dz,r])=>new THREE.SphereGeometry(r*.72,6,3,0,Math.PI*2,0,Math.PI/2).scale(1,.45,1).translate(x+dx,r*1.3,z+dz))),mat.snow,g);
  },
  tent(x,z){
    // Among the jungle ruins it is a canvas sprite instead (see jungle.mjs).
    if(floor.theme==='jungle')return;
    const g=groupAt(x,z);
    mesh(new THREE.ConeGeometry(.66,.85,4).rotateY(Math.PI/4).translate(x,.42,z),mat.hide,g);
    mesh(new THREE.ConeGeometry(.3,.38,4).rotateY(Math.PI/4).translate(x,.68,z),mat.snow,g);
    mesh(new THREE.ConeGeometry(.2,.42,3).translate(x,.2,z+.42),mat.hollow,g,{cast:false});
  },
  guide(x,z,area){
    const g=groupAt(x,z);
    const frames=[0,1,2,3].map(i=>'npc_peddler_idle_anim_f'+i);
    const tile=sceneryTile(g,frames[0],x,-.03,z,{scale:.85,cast:true});
    idlers.push({tile,frames,phase:rand()*4});
    mesh(box(.04,1,.04,x+.34,0,z),mat.darkWood,g);
    mesh(box(.26,.18,.02,x+.47,.8,z),mat.red,g,{cast:false});
    lamp(area,x,1.5,z+.4,{color:0xffd27a,power:6,reach:6});
  },
  colossus(x,z,area){
    // A warden in armour, taller than anyone, inside a block of clear ice with a shard at its chest.
    const g=groupAt(x,z);
    mesh(block(.9,.16,.9,x,0,z,1.4),mat.carved,g);
    mesh(mergeGeometries([block(.44,.8,.28,x,.16,z,1.4),block(.62,.44,.34,x,.96,z,1.4),new THREE.SphereGeometry(.17,8,6).translate(x,1.56,z),
      new THREE.BoxGeometry(.08,1.6,.08).translate(x+.36,.96,z)]),mat.carved,g);
    mesh(new THREE.OctahedronGeometry(.13).scale(.8,1.5,.8).translate(x,1.16,z+.24),mat.shard,g,{cast:false});
    mesh(new THREE.BoxGeometry(.94,1.9,.7).translate(x,1.11,z),mat.block,g,{cast:false,receive:false});
    // The cave is already lit from every wall, so the warden needs less of a lamp there than on the open snow.
    lamp(area,x,1.6,z+.7,{color:0x8fd8ff,power:floor.theme==='crystal'?2.5:7,reach:7});
  },
  relic(x,z,area){
    // Old coin and antler heaped round a shard stood on end.
    const g=groupAt(x,z);
    mesh(mergeGeometries([0,1,2,3,4,5].map(i=>new THREE.DodecahedronGeometry(.1).scale(1,.6,1).translate(x+Math.cos(i*1.05)*.28,.06,z+Math.sin(i*1.05)*.28))),mat.gold,g);
    mesh(new THREE.OctahedronGeometry(.16).scale(.7,1.9,.7).translate(x,.38,z),mat.shard,g,{cast:false});
    lamp(area,x,1,z,{color:0x8fd8ff,power:5,reach:5});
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
// Each character's own chest in the tavern, kept apart from the floor's treasure.
const lockerLids=new Map();
// Body, lid, bands and clasp of each grade of chest, so its worth shows from across the room.
const CHESTS={wooden:['wood','darkWood','iron','iron'],iron:['iron','iron','carved','carved'],gilded:['gold','gold','red','red'],lord:['wood','darkWood','gold','gold'],locker:['darkWood','wood','iron','gold']};
function chest({id,x,z,boss,grade=boss?'lord':'wooden'}){
  const g=new THREE.Group();g.position.set(x+.5,rise(x+.5,z+.5),z+.5);g.userData.chest=id;g.scale.setScalar(boss?1.25:1);
  groupAt(x,z).add(g);
  const [body,cover,trim,clasp]=CHESTS[grade].map(name=>mat[name]);
  mesh(block(.62,.3,.44,0,0,0),body,g);
  mesh(mergeGeometries([-.22,.22].map(px=>block(.07,.32,.46,px,0,0))),trim,g);
  const lid=new THREE.Group();lid.position.set(0,.3,-.22);g.add(lid);
  mesh(block(.64,.16,.46,0,0,.22),cover,lid);
  mesh(mergeGeometries([-.22,.22].map(px=>block(.08,.18,.48,px,0,.22))),trim,lid);
  mesh(block(.1,.1,.04,0,-.03,.46),clasp,lid);
  const parts=[];g.traverse(part=>{if(part.isMesh)parts.push(part);});
  for(const part of parts){
    const mask=new THREE.Mesh(part.geometry,lootMask);
    mask.layers.set(LOOT);part.add(mask);
  }
  chestLids.set(id,{group:g,lid,open:false});
}
function sconce({x,z,dx,dz}){
  const area=areaAt(x,z),group=new THREE.Group(),px=x+.5+dx*.4,pz=z+.5+dz*.4;
  const wall=(x+dx)+','+(z+dz);
  groups[area].add(group);
  // Underground there are no torches: crystals grow out of the rock and give their own light.
  if(floor.theme==='underdark'||floor.theme==='frost'){
    for(const [along,h,r] of [[0,1.12,.14],[.17,.92,.09],[-.15,.98,.08]])
      mesh(new THREE.OctahedronGeometry(r).scale(.6,1.6,.6).translate(px+(dx?0:along),h,pz+(dz?0:along)),mat.crystal,group,{cast:false});
    lamp(area,x+.5+dx*.2,1.3,z+.5+dz*.2,{color:floor.theme==='frost'?0x8fc8ff:0x66d8d0,power:5,reach:6,wall});
    sconceGroups.push({source:sources.at(-1),group});
    return;
  }
  mesh(new THREE.BoxGeometry(.12,.46,.12).translate(px,.96,pz),mat.darkWood,group,{cast:false});
  mesh(mergeGeometries([new THREE.BoxGeometry(.19,.08,.19).translate(px,1.18,pz),new THREE.BoxGeometry(dx?.16:.05,.05,dz?.16:.05).translate(px+dx*.09,.9,pz+dz*.09)]),mat.iron,group,{cast:false});
  mesh(new THREE.BoxGeometry(.14,.09,.14).translate(px,1.26,pz),mat.bone,group,{cast:false});
  flame(group,px,1.5,pz,.45,undefined,undefined,1.25);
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
  // A fishing net hung to dry, with its glass floats.
  net(face){
    face(box(.92,.04,.05,0,1.0,.03),mat.darkWood);
    const rope=[];
    for(let i=0;i<6;i++)rope.push(box(.9,.012,.012,0,.4+i*.1,.05));
    for(let i=0;i<10;i++)rope.push(box(.012,.62,.012,-.4+i*.09,.4,.05));
    face(mergeGeometries(rope),mat.bone);
    face(mergeGeometries([-.34,-.12,.12,.34].map(dx=>new THREE.SphereGeometry(.06,8,6).translate(dx,.5+Math.abs(dx),.07))),mat.glass);
    face(new THREE.SphereGeometry(.05,7,5).scale(1.4,.8,.8).translate(.1,.55,.07),mat.clay);
  },
  // Herbs, chillies and a ham hung from the beams.
  herbs(face){
    face(box(.9,.045,.06,0,1.18,.04),mat.darkWood);
    for(const [dx,length,colour] of [[-.3,.34,mat.leaf],[-.12,.3,mat.red],[.06,.36,mat.gold],[.24,.3,mat.leaf]]){
      face(box(.012,.14,.012,dx,1.05,.05),mat.bone);
      face(new THREE.CylinderGeometry(.02,.07,length,6).translate(dx,1.04-length/2,.06),colour);
    }
    face(new THREE.SphereGeometry(.13,8,6).scale(.9,1.3,.9).translate(.38,.78,.08),mat.ham);
    face(box(.012,.3,.012,.38,1.04,.06),mat.bone);
  },
  // A ship's wheel off some wreck, for the name over the door.
  wheel(face){
    face(new THREE.TorusGeometry(.3,.028,6,18).translate(0,.85,.06),mat.wood);
    face(new THREE.TorusGeometry(.17,.016,5,14).translate(0,.85,.06),mat.darkWood);
    face(mergeGeometries([0,1,2,3].map(i=>box(.6,.03,.03,0,0,0).rotateZ(i*Math.PI/4).translate(0,.85,.06))),mat.darkWood);
    face(mergeGeometries([0,1,2,3,4,5,6,7].map(i=>new THREE.SphereGeometry(.035,6,5).translate(Math.cos(i*Math.PI/4)*.36,.85+Math.sin(i*Math.PI/4)*.36,.06))),mat.brass);
    face(new THREE.CylinderGeometry(.06,.06,.06,8).rotateX(Math.PI/2).translate(0,.85,.07),mat.brass);
  },
  // A round shield with two swords crossed behind it.
  shield(face){
    for(const turn of [.75,-.75])face(box(.7,.04,.025,0,0,0).rotateZ(turn).translate(0,.85,.05),mat.steel);
    face(new THREE.CylinderGeometry(.22,.22,.05,14).rotateX(Math.PI/2).translate(0,.85,.08),mat.red);
    face(new THREE.TorusGeometry(.22,.02,5,14).translate(0,.85,.1),mat.brass);
    face(mergeGeometries([box(.06,.4,.02,0,.65,.11),box(.4,.06,.02,0,.82,.11)]),mat.cream);
    face(new THREE.SphereGeometry(.05,7,5).translate(0,.85,.12),mat.brass);
  },
  // A hung sign for the card corner: four aces fanned on a dark board.
  cardsign(face){
    face(box(.9,.5,.04,0,.5,.02),mat.darkWood);
    face(box(.84,.02,.045,0,.99,.02),mat.brass);
    for(const [card,turn,dx] of [['A♥',.36,-.27],['A♠',.12,-.09],['A♦',-.12,.09],['A♣',-.36,.27]]){
      face(new THREE.PlaneGeometry(.16,.224).rotateZ(turn).translate(dx,.75-Math.abs(dx)*.12,.06),cardMaterial(card));
    }
    face(new THREE.CylinderGeometry(.04,.04,.015,10).rotateX(Math.PI/2).translate(0,.62,.07),mat.gold);
  },
  // A lantern on a bracket, burning.
  lantern(face){
    face(mergeGeometries([box(.04,.04,.28,0,1.1,.12),box(.04,.3,.04,0,.82,.24)]),mat.iron);
    face(mergeGeometries([box(.14,.025,.14,0,.8,.24),box(.14,.025,.14,0,.99,.24)]),mat.iron);
    face(box(.11,.18,.11,0,.82,.24),mat.glow);
    face(new THREE.ConeGeometry(.1,.08,4).translate(0,1.04,.24),mat.iron);
  },
  painting(face){
    face(box(.62,.48,.05,0,.66,.025),mat.gold);
    face(box(.5,.36,.02,0,.72,.055),mat.night);
    face(box(.5,.16,.03,0,.72,.06),mat.moss);
    face(box(.09,.09,.03,.13,.95,.06),mat.cream);
  },
};
// Christmas dressing for the tavern: wreaths and strung greenery on the walls, stockings by the fire.
let festiveFloor=false;
/** Whether the floor now up is dressed for Christmas, hats and all. */
export const isFestive=()=>festiveFloor;
function deckHalls(){
  const hang=(x,z,dx,dz,piece)=>{
    const area=areaAt(x,z),group=new THREE.Group();
    piece.rotation.y=Math.atan2(-dx,-dz);piece.position.set(x+.5+dx*.5,0,z+.5+dz*.5);
    group.add(piece);groups[area].add(group);
    sconceGroups.push({source:{area,wall:(x+dx)+','+(z+dz)},group});
  };
  for(let x=1;x<floor.cols-1;x++)hang(x,1,0,-1,garland(x));
  for(let z=1;z<floor.rows-1;z++)hang(1,z,-1,0,garland(z+2));
  for(let z=2;z<floor.rows-1;z+=3)hang(floor.cols-2,z,1,0,garland(z));
  for(const [x,z,dx,dz] of [[5,1,0,-1],[11,1,0,-1],[1,6,-1,0],[1,10,-1,0],[15,7,1,0],[15,13,1,0],[5,13,0,1],[11,13,0,1]])hang(x,z,dx,dz,wreath());
  hang(8,1,0,-1,stockings());
}
function decor({kind,x,z,dx,dz}){
  const group=new THREE.Group(),area=areaAt(x,z);
  groups[area].add(group);
  DECOR[kind]((geometry,material)=>mesh(geometry.rotateY(Math.atan2(-dx,-dz)).translate(x+.5+dx*.5,0,z+.5+dz*.5),material,group,{cast:false}));
  sconceGroups.push({source:{area,wall:(x+dx)+','+(z+dz)},group});
  if(z===1&&dz===-1)backWall.set(x,group);
}
const TONES={red:['#7c2a2c','#b4493c','#e0b45a'],green:['#35543a','#5d7f4c','#d8c07a'],blue:['#2c3f6b','#48639a','#d8b466'],ochre:['#8a5a28','#b9823a','#e8cf8c']};
/** A woven rug: a border, a band inside it and a diamond in the middle; round ones are each their own handmade thing. */
function rug({x,z,w,d,tone,round,design},order=0){
  const [ground,field,thread]=TONES[tone],width=w*16,depth=d*16;
  const texture=painted(c=>{
    if(round){paintRoundRug(c,width,depth,design,[ground,field,thread],x*31+z);return;}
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
    if(!node.isMesh||standees.includes(node)||raised.includes(node)||node.material.transparent||node.material.alphaTest)return;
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

// ---------- water ----------
// One surface for each room's water, so each square knows where its banks are.
function layPools(style){
  const pools=floor.props.filter(prop=>prop.kind==='water');
  const wet=new Set(pools.map(prop=>prop.x+':'+prop.z)),rooms=new Map();
  for(const {x,z} of pools){
    const group=groupAt(x,z);
    if(!rooms.has(group))rooms.set(group,[]);
    rooms.get(group).push([x,z]);
  }
  for(const [group,squares] of rooms)
    mesh(waterSurface(squares,(x,z)=>wet.has(x+':'+z),(x,z)=>rise(x+.5,z+.5)),waterMaterial(style),group,{cast:false});
}

// ---------- doors ----------
export let doors=[];
function hang({id,x1,y1,x2,y2,cell,room,side:wallSide,barred,narrow,secret,window:glazed}){
  // A door spans two squares, one leaf each; a narrow one is a single leaf.
  const wide=narrow?1:2,half=wide/2;
  const flanks=x1===x2?[cell.x+','+(cell.z-1),cell.x+','+(cell.z+wide)]:[(cell.x-1)+','+cell.z,(cell.x+wide)+','+cell.z];
  const g=new THREE.Group(),frame=new THREE.Group(),turned=x1===x2;
  // A door stands on the floor of its doorway, which may be up a flight.
  // A cabin's door hangs in the middle of its log wall, and is made of the same wood.
  const cabin=id.startsWith('cabin');
  for(const item of [g,frame]){item.position.set(cabin&&turned?cell.x+.5:(x1+x2)/2,rise(cell.x+.5,cell.z+.5),cabin&&!turned?cell.z+.5:(y1+y2)/2);item.rotation.y=turned?Math.PI/2:0;world.add(item);}
  // The doorway square is part of the wall: this is which way into it the door's own edge looks.
  const into={north:-1,south:1,west:-1,east:1}[wallSide]??0;
  const leaves=(narrow?[-1]:[-1,1]).map(side=>{
    const hinge=new THREE.Group();hinge.position.set(side*(secret?half:.88*half),0,secret?0:into*.08);if(!secret)hinge.scale.x=.88;g.add(hinge);
    if(secret){
      // It passes for a stretch of the wall until it swings.
      mesh(block(1,WALL-.2,.3,-side*.5,0,0,1.4),mat.wall,hinge);
      mesh(block(1,.13,.33,-side*.5,WALL-.2,0,1.4),mat.cap,hinge);
    }else if(glazed){
      for(const at of [.17,.5,.83])mesh(new THREE.BoxGeometry(.07,1.45,.09).translate(-side*at,.725,0),mat.iron,hinge);
      for(const y of [.25,1.2])mesh(new THREE.BoxGeometry(.98,.07,.11).translate(-side*.5,y,0),mat.iron,hinge);
    }else if(floor.theme==='frost'&&!cabin){
      // Two slabs of clouded ice, ridged, with a rune burning in each.
      mesh(new THREE.BoxGeometry(.98,1.7,.22).translate(-side*.5,.85,0),mat.ice,hinge);
      for(const [at,tall] of [[.18,1.95],[.5,2.1],[.82,1.9]])
        mesh(new THREE.ConeGeometry(.11,tall-1.55,5).translate(-side*at,1.7+(tall-1.55)/2,0),mat.ice,hinge);
      mesh(new THREE.OctahedronGeometry(.14).scale(.8,1.5,.4).translate(-side*.55,.95,.13),mat.shard,hinge,{cast:false});
    }else if(floor.theme==='crystal'){
      // Grown shut: a palisade of crystal points, with a light held in the middle of each leaf.
      [1.62,1.95,1.74,2.08].forEach((tall,i)=>{
        const at=-side*(.13+i*.25),deep=(i%2)*.07;
        mesh(mergeGeometries([new THREE.CylinderGeometry(.14,.15,tall-.24,6).translate(at,(tall-.24)/2,deep),
          new THREE.ConeGeometry(.14,.24,6).translate(at,tall-.12,deep)]),i%2?mat.ice:mat.carved,hinge);
      });
      mesh(new THREE.OctahedronGeometry(.16).scale(.8,1.6,.5).translate(-side*.62,.95,.24),mat.shard,hinge,{cast:false});
      mesh(new THREE.OctahedronGeometry(.16).scale(.8,1.6,.5).translate(-side*.62,.95,-.24),mat.shard,hinge,{cast:false});
    }else if(floor.theme==='underdark'){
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
  // Stone posts just inside the opening, and over it the wall carries straight on. A secret door shows neither.
  if(!secret)mesh(mergeGeometries([-1,1].map(side=>block(.12,1.45,.16,side*.94*half,0,into*.06,1.4))),cabin?mat.darkWood:mat.cap,frame);
  const lintel=new THREE.Group();frame.add(lintel);
  if(cabin)mesh(block(2.1,.18,.42,0,1.45,0,1),mat.bark,lintel);
  else if(!secret){
    mesh(block(wide,.1,1,0,WALL-.3,into*.5,1.4),mat.wall,lintel);
    mesh(block(wide,.13,1.03,0,WALL-.2,into*.5,1.4),mat.cap,lintel);
  }
  // The bar is on the room's side, where only someone in the room can lift it.
  const bar=barred?mesh(new THREE.BoxGeometry(1.9,.14,.1).translate(0,.78,-into*.2),floor.theme==='underdark'?mat.root:mat.iron,frame):null;
  g.visible=frame.visible=false;
  return {id,bar,into,flanks,edge:{x:(x1+x2)/2,z:(y1+y2)/2},areas:[areaAt(cell.x,cell.z),room],group:g,frame,lintel,leaves,open:false,cut:false,swing:0};
}

function hangTraced(segment){
  const {id,x1,y1,x2,y2,state}=segment;
  const dx=x2-x1,dz=y2-y1,width=Math.hypot(dx,dz),edge={x:(x1+x2)/2,z:(y1+y2)/2};
  const group=new THREE.Group();
  group.position.set(edge.x,0,edge.z);group.rotation.y=-Math.atan2(dz,dx);world.add(group);
  group.visible=false;
  const lintel=mesh(block(width,.1,.19,0,1.45,0),mat.cap,group);
  for(const side of [-1,1])mesh(block(.07,1.45,.17,side*width/2,0,0),mat.cap,group);
  const two=width>=1.45,leafWidth=two?width/2:width;
  const leaves=(two?[-1,1]:[-1]).map(side=>{
    const hinge=new THREE.Group();hinge.position.x=side*width/2;group.add(hinge);
    const middle=-side*leafWidth/2;
    if(state==='window'){
      for(const offset of [-.33,0,.33])mesh(block(.05,1.37,.075,middle+offset*leafWidth,0,0),mat.iron,hinge);
    }else mesh(block(leafWidth*.97,1.37,.075,middle,0,0),mat.wood,hinge);
    for(const y of [.25,1.12])mesh(block(leafWidth*.97,.062,.1,middle,y,0),mat.iron,hinge);
    return {hinge,side};
  });
  return {id,segment:{...segment},edge,group,lintel,leaves,open:false,swing:0,window:state==='window'};
}
/** Open or shut each door as the game's walls say. */
export function setDoors(states=[]){
  for(const door of doors){
    const entry=states.find(found=>found.id===door.id),state=entry?.state,isOpen=state==='open',broken=Boolean(entry?.broken);
    // A smashed door has no leaves left to swing.
    if(Boolean(door.broken)!==broken){door.broken=broken;for(const {hinge} of door.leaves)hinge.visible=!broken;shadowsDirty=true;}
    if(door.bar&&state&&door.bar.visible!==(state==='locked')){door.bar.visible=state==='locked';shadowsDirty=true;}
    if(isOpen!==door.open){door.open=isOpen;door.lintel.visible=(lens.first||!isOpen)&&!door.cut;shadowsDirty=true;}
  }
}
/** Stand a chest for each entry, and lift the lid of the one being looked into. */
export function setFootlockers(list=[],openId=null){
  if(!floor)return;
  for(const [id,entry] of lockerLids)if(!list.some(chest=>chest.id===id)){entry.group.removeFromParent();lockerLids.delete(id);shadowsDirty=true;}
  for(const {id,x,y} of list){
    let entry=lockerLids.get(id);
    if(entry&&(entry.x!==x||entry.z!==y)){entry.group.removeFromParent();lockerLids.delete(id);entry=null;}
    if(!entry){
      chest({id,x,z:y,grade:'locker'});
      entry={...chestLids.get(id),x,z:y};
      chestLids.delete(id);lockerLids.set(id,entry);shadowsDirty=true;
    }
    const open=id===openId;
    if(open!==entry.open){entry.open=open;entry.lid.rotation.x=open?-1.9:0;shadowsDirty=true;}
  }
}
/** Raise the lids of emptied chests. */
export const hasChestModel=id=>chestLids.has(id);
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
      host=entry.litter;rubble(entry.x+.5,entry.z+.5,7,.3);
      entry.litter.position.y=rise(entry.x+.5,entry.z+.5);
      const {fall,length}=broken[key];
      // A toppled column lies in pieces the way it was pushed.
      for(let i=0;i<(fall?length:0);i++){
        const x=entry.x+.5+fall[0]*i,z=entry.z+.5+fall[1]*i;
        mesh(new THREE.CylinderGeometry(.2,.22,.7,8).rotateZ(Math.PI/2).rotateY(fall[0]?0:Math.PI/2).rotateY((rand()-.5)*.4).translate(x,.2,z),mat.carved,entry.litter);
        if(i)rubble(x,z,5,.4);
      }
      host=null;
    }else if(!gone&&entry.litter){
      entry.litter.traverse(node=>node.geometry?.dispose());entry.litter.removeFromParent();entry.litter=null;
    }
  }
}
/** Light the braziers that have been lit, and put out the ones that were kicked over. */
export function setBraziers(lit={},kicked={}){
  for(const [key,entry] of braziers){
    const on=!kicked[key]&&(!entry.cold||Boolean(lit[key]));
    if(on===entry.fire.visible)continue;
    entry.fire.visible=on;entry.source.hidden=!on;sorted=0;shadowsDirty=true;
  }
}
/** Ladders, ropes and handholds on the faces they climb, by link id. One burned or cut down goes. */
const climbNodes=new Map();
export function setClimbs(battle){
  const links=battle?.wallData?.climbs??[],standing=new Set(climbLinks(battle).map(link=>link.id));
  for(const link of links){
    if(climbNodes.has(link.id)||areaAt(link.x,link.y)<0)continue;
    const node=climbMesh(link);climbNodes.set(link.id,node);groups[areaAt(link.x,link.y)].add(node);shadowsDirty=true;
  }
  for(const [id,node] of climbNodes)if(node.visible!==standing.has(id)){node.visible=standing.has(id);shadowsDirty=true;}
}
function climbMesh({kind,x,y,tx,ty}){
  const node=new THREE.Group(),dx=tx-x,dz=ty-y;
  node.userData.moving=true;
  // The middle of the face between the two squares, a little out from the stone.
  node.position.set(x+.5+dx*.44,0,y+.5+dz*.44);node.rotation.y=Math.atan2(-dx,-dz);
  const foot=rise(x+.5,y+.5),head=rise(tx+.5,ty+.5),height=head-foot;
  if(kind==='lift'){
    // A plank deck at the foot, hung on two chains from a beam above the top.
    mesh(new THREE.BoxGeometry(.86,.07,.46).translate(0,foot+.05,.22),mat.ladder,node);
    for(const side of [-.4,.4]){
      mesh(new THREE.BoxGeometry(.06,height+.5,.06).translate(side,foot+(height+.5)/2,.02),mat.iron,node);
      for(let h=.14;h<height+.45;h+=.16)mesh(new THREE.BoxGeometry(.1,.05,.1).translate(side,foot+h,.02),mat.iron,node);
    }
    mesh(new THREE.BoxGeometry(.96,.09,.12).translate(0,head+.52,0),mat.ladder,node);
  }else if(kind==='rope'){
    mesh(new THREE.CylinderGeometry(.055,.055,height+.2,6).translate(0,foot+(height+.2)/2,0),mat.hemp,node);
    for(let h=.25;h<height;h+=.25)mesh(new THREE.BoxGeometry(.15,.08,.15).translate(0,foot+h,0),mat.hemp,node);
  }else if(kind==='ladder'){
    // The rails stand proud of the top, so a ladder on a face turned away still shows.
    for(const side of [-.22,.22])mesh(new THREE.BoxGeometry(.09,height+.34,.09).translate(side,foot+(height+.34)/2,0),mat.ladder,node);
    for(let h=.16;h<height+.05;h+=.2)mesh(new THREE.BoxGeometry(.44,.07,.07).translate(0,foot+h,0),mat.ladder,node);
  }else{
    for(let h=.12,i=0;h<height;h+=.17,i++)
      mesh(new THREE.DodecahedronGeometry(.07).scale(1.5,.6,.8).translate(i%2?.14:-.12,foot+h,.02),mat.carved,node);
  }
  return node;
}
/** A bright speck over each thing lying on the floor, so spills are not missed. */
const glints=new Map();
export function setDrops(spots=[]){
  const here=new Set(spots.map(spot=>spot.id));
  strewn.clear();for(const {x,z,onDeck} of spots)if(onDeck)strewn.add(x+':'+z);
  for(const [id,item] of glints)if(!here.has(id)){item.geometry.dispose();item.removeFromParent();glints.delete(id);}
  for(const {id,x,z,onDeck} of spots){
    if(glints.has(id)||areaAt(x,z)<0)continue;
    const item=mesh(new THREE.OctahedronGeometry(.09),mat.gold,groups[areaAt(x,z)],{cast:false});
    item.position.set(x+.5,(onDeck&&deckHeight(x,z)||rise(x+.5,z+.5))+.34,z+.5);item.userData.moving=true;glints.set(id,item);
  }
}
/** A freed prisoner steps out of the cage or the silk. */
export function setLevers(states={}){
  for(const [id,captive] of captives){
    const {who,idle,wrapped,door,x,z,exit}=captive;
    const {freed=false,awaitingThanks=false}=states[id]??{};
    const here=!freed||awaitingThanks;
    if(who.visible===here&&captive.freed===freed)continue;
    who.visible=here;captive.freed=freed;
    if(wrapped){
      idle.frames=freed?art.prisonerFrames:art.cocoonFrames;
      idle.tile.material.map=tileTexture(idle.frames[0]);
    }
    if(door){
      door.rotation.y=freed?-Math.PI/2:0;
      who.position.x=x+(freed?exit[0]*.48:0);
      who.position.z=z+(freed?exit[1]*.48:0);
    }
    shadowsDirty=true;
  }
}

/** Use the already-visible trap markers so sprites respect discovery, disarming and fog. */
export function setTrapTiles(markers=[]){
  const shown=new Set();
  for(const marker of markers){
    if((marker.kind??marker.type)!=='trap'||!['revealed','triggered'].includes(marker.state))continue;
    const pressure=/\bpressure plate\b/i.test(marker.name),spiked=/\bspike[ds]?\b/i.test(marker.name);
    if((!pressure&&!spiked)||areaAt(marker.x,marker.y)<0)continue;
    const x=marker.x+.5,z=marker.y+.5;
    let trap=trapTiles.get(marker.id);
    if(!trap){
      const group=new THREE.Group();
      groupAt(x,z).add(group);group.position.set(x,rise(x,z),z);
      const spikes=spiked&&sceneryTile(group,SPIKE_FRAMES[0],0,.017,0,{ground:true,scale:1.22});
      const plate=pressure&&sceneryTile(group,'button_red_up',0,.024,spikes ? .32 : 0,{ground:true,scale:spikes ? .48 : .8});
      trap={group,spikes,plate,triggered:false,started:null};trapTiles.set(marker.id,trap);
    }else if(trap.group.position.x!==x||trap.group.position.z!==z){
      groupAt(x,z).add(trap.group);trap.group.position.set(x,0,z);
    }
    const triggered=marker.state==='triggered';
    if(triggered&&!trap.triggered&&trapsSynced)trap.started=performance.now();
    if(!triggered&&trap.triggered){
      trap.started=null;
      if(trap.spikes)trap.spikes.material.map=tileTexture(SPIKE_FRAMES[0]);
    }
    trap.triggered=triggered;
    if(trap.plate)trap.plate.material.map=tileTexture(triggered?'button_red_down':'button_red_up');
    trap.group.visible=true;shown.add(marker.id);
  }
  for(const [id,trap] of trapTiles)if(!shown.has(id))trap.group.visible=false;
  trapsSynced=true;
  return shown;
}
/** The chest under a ray, if any. */
export function chestUnder(raycaster){
  for(const [id,{group}] of [...chestLids,...lockerLids])if(shown[areaAt(Math.floor(group.position.x),Math.floor(group.position.z))]&&raycaster.intersectObject(group,true).length)return id;
  return null;
}

/** The nearest solid thing of the floor's along a ray: wall, ground, door or furniture. */
export function castSolid(raycaster){
  const solid=[];
  world.traverseVisible(node=>{if(node.isMesh&&node!==decalSheet&&node!==decalDepth)solid.push(node);});
  return raycaster.intersectObjects(solid,false)[0]??null;
}
/** The doorways nobody can see through, each a line on the grid. */
export const shutDoorways=()=>(floor?.doors??[]).filter(door=>{
  const hung=doors.find(entry=>entry.id===door.id);
  return hung&&!hung.open&&!hung.broken;
});

// ---------- what the party knows ----------
let mask=null;
/** Show each room and passage once the game says one of its squares has been seen. */
/** `lit` says what is in view right now; without it, everything seen counts. */
export function setSeen(seen,lit=seen){
  if(floor.authored){setAuthoredSeen(seen,lit);return;}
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
let decalSheet=null,decalDepth=null;
export let decalWindow=null;
function placeDecal(x,z,w,h){
  decalWindow={x,z,w,h};
  const center=[x+w/2,.03,z+h/2];
  for(const item of [decalSheet,decalDepth]){item.position.set(...center);item.scale.set(w,1,h);}
}
/** A floor too wide to mark all at once: its overlay is a window that keeps to the camera. */
const windowed=()=>Boolean(floor.authored||floor.wilds);
function layDecal(){
  decal.width=windowed()?1:floor.cols*DOTS;decal.height=windowed()?1:floor.rows*DOTS;
  decalSheet=new THREE.Mesh(heights.size&&!floor.wilds?drapedSheet():new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({map:decalTexture,transparent:true,depthWrite:false}));
  world.add(decalSheet);
  // A faint second pass where furniture or a wall is in the way, so a marked square is never swallowed.
  decalDepth=new THREE.Mesh(decalSheet.geometry,new THREE.MeshBasicMaterial({map:decalTexture,transparent:true,opacity:.4,depthFunc:THREE.GreaterDepth,depthWrite:false}));
  decalDepth.renderOrder=4;world.add(decalDepth);
  placeDecal(0,0,windowed()?1:floor.cols,windowed()?1:floor.rows);
}
/** The overlay laid over raised ground: a unit sheet like the flat one, lifted square by square. */
function drapedSheet(left=0,top=0,cols=floor.cols,rows=floor.rows){
  const position=[],uv=[],index=[];
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    const sx=left+x,sz=top+z;
    if((floor.grid[sz]?.[sx]??'#')==='#')continue;
    for(const {x0,z0,x1,z1,ft} of tops(heights.get(sx+':'+sz))){
      const first=position.length/3;
      [[x0,z0],[x1,z0],[x1,z1],[x0,z1]].forEach(([fx,fz],i)=>{
        position.push((x+fx)/cols-.5,ft[i]*FOOT,(z+fz)/rows-.5);uv.push((x+fx)/cols,1-(z+fz)/rows);
      });
      index.push(first,first+3,first+2,first,first+2,first+1);
    }
    // The same again on the planks of a bridge, so what is marked on the square shows up there too.
    const deck=decks.get(sx+':'+sz);
    if(deck===undefined)continue;
    const first=position.length/3;
    [[0,0],[1,0],[1,1],[0,1]].forEach(([fx,fz])=>{
      position.push((x+fx)/cols-.5,deck*FOOT+.012,(z+fz)/rows-.5);uv.push((x+fx)/cols,1-(z+fz)/rows);
    });
    index.push(first,first+3,first+2,first,first+2,first+1);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);geometry.computeBoundingSphere();
  return geometry;
}
/** The point of the floor a ray meets when the ground is not all level: a top, or the face of a ledge. */
export function pickSurface(raycaster){
  if(!heights.size&&!decks.size||!decalSheet)return null;
  decalSheet.updateMatrixWorld();
  const planks=spans.flatMap(span=>span.group.parent?.visible?span.nodes:[]);
  // A see-through bridge is clicked through, to the floor under it.
  const hit=raycaster.intersectObjects([decalSheet,...raised.filter(item=>item.parent?.visible),...planks],false).find(({point})=>{
    const key=Math.floor(point.x)+':'+Math.floor(point.z),span=spans.find(entry=>entry.keys.has(key));
    return !span||span.pickable||onPlanks||strewn.has(key)||point.y<span.ft*FOOT-.3;
  });
  if(!hit)return null;
  const normal=hit.face?.normal;
  // A face belongs to the square behind it.
  if(normal&&Math.abs(normal.y)<.5)hit.point.addScaledVector(normal,-.02);
  // On the planks of a bridge, or on whatever is below them.
  const key=Math.floor(hit.point.x)+':'+Math.floor(hit.point.z),over=spans.some(span=>span.keys.has(key)&&hit.point.y>=span.ft*FOOT-.3);
  return {x:hit.point.x,z:hit.point.z,onDeck:over};
}
/** Keep the floor overlay around the camera, with a buffer so panning can reuse it. */
export function syncDecalWindow(){
  if(!windowed())return false;
  const half=view.span/(2*view.zoom)*(view.width/view.height+1/Math.sin(ELEVATION));
  const extent=Math.ceil((half+2)/8)*8;
  const [x,z]=[Math.floor(view.target.x/8)*8,Math.floor(view.target.z/8)*8];
  const left=Math.max(0,x-extent),top=Math.max(0,z-extent);
  const width=Math.min(floor.cols,x+extent+8)-left,height=Math.min(floor.rows,z+extent+8)-top;
  if(decalWindow.x===left&&decalWindow.z===top&&decalWindow.w===width&&decalWindow.h===height)return false;
  placeDecal(left,top,width,height);
  if(floor.wilds&&heights.size){
    decalSheet.geometry.dispose();
    decalSheet.geometry=decalDepth.geometry=drapedSheet(left,top,width,height);
  }
  return true;
}
// Flat marks must not hang in the dark beyond what is on show.
export function clipDecal(){
  const {x,z,w,h}=decalWindow;
  const g=decal.getContext('2d');g.save();g.setTransform(1,0,0,1,0,0);
  g.imageSmoothingEnabled=false;g.globalCompositeOperation='destination-in';g.drawImage(mask,x,z,w,h,0,0,decal.width,decal.height);
  g.restore();
}
let decalSize='';
export function decalChanged(){
  const size=decal.width+'x'+decal.height;
  if(size!==decalSize){decalTexture.dispose();decalSize=size;}
  decalTexture.needsUpdate=true;
}

// ---------- the veil ----------
// In a DM's room the players see only what they have been shown, to the square, with a soft edge that fades
// as it changes. On the DM's own screen the same veil dims what the players cannot see.
let veil=null,veilWanted=null;
/** level(x,z): 0 hidden to 1 in sight, made by `make` only when `stamp` changes. look: what hidden squares keep of
 * their own colour (dim) and take on (shade), and what shown squares take on (tint). */
export function setVeil(stamp,make,look){veilWanted=stamp===null?null:{stamp,make,look};}
function liftVeil(){
  veil?.texture.dispose();veil=null;
  finish.uniforms.veiled.value=0;finish.uniforms.veil.value=null;
}
function tendVeil(dt){
  if(!veilWanted||!floor||floor.painted||floor.authored||floor.wilds){if(veil)liftVeil();return;}
  const {cols,rows,grid}=floor;
  if(veil&&(veil.cols!==cols||veil.rows!==rows))liftVeil();
  const first=!veil;
  if(first){
    const data=new Uint8Array(cols*rows);
    const texture=new THREE.DataTexture(data,cols,rows,THREE.RedFormat,THREE.UnsignedByteType);
    texture.unpackAlignment=1;texture.magFilter=texture.minFilter=THREE.LinearFilter;
    veil={cols,rows,data,texture,now:new Float32Array(cols*rows),target:new Float32Array(cols*rows),stamp:null,moving:false};
    finish.uniforms.veil.value=texture;finish.uniforms.veilSize.value.set(cols,rows);finish.uniforms.veiled.value=1;
  }
  const {stamp,make,look}=veilWanted;
  finish.uniforms.veilDim.value=look.dim;finish.uniforms.veilShade.value.setRGB(...look.shade);finish.uniforms.veilTint.value.setRGB(...look.tint);
  if(veil.stamp!==stamp){
    veil.stamp=stamp;
    const level=make(),open=(x,z)=>grid[z]?.[x]!==undefined&&grid[z][x]!=='#';
    for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
      let value=0;
      if(open(x,z))value=level(x,z);
      // Rock goes with whatever floor it walls in, corners and all.
      else for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)if(open(x+dx,z+dz))value=Math.max(value,level(x+dx,z+dz));
      veil.target[z*cols+x]=value;
    }
    veil.moving=true;
    if(first)veil.now.set(veil.target);
  }
  if(!veil.moving)return;
  const step=Math.min(1,dt*7);
  let moving=false;
  for(let i=0;i<veil.now.length;i++){
    let value=veil.now[i];
    if(value!==veil.target[i]){
      value+=(veil.target[i]-value)*step;
      if(Math.abs(value-veil.target[i])<.01)value=veil.target[i];else moving=true;
      veil.now[i]=value;
    }
    veil.data[i]=Math.round(value*255);
  }
  veil.moving=moving;veil.texture.needsUpdate=true;
}

// ---------- loop ----------
let last=performance.now(),running=0,tick=null,sorted=0;
const calm=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
function frame(now){
  running=requestAnimationFrame(frame);
  // A frame stamped before a long floor build finished must not run time backwards.
  const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;
  const t=now/1000;
  view.azimuth+=(view.goal-view.azimuth)*Math.min(1,dt*9);
  // Easing never quite arrives by itself.
  if(Math.abs(view.goal-view.azimuth)<.002)view.azimuth=view.goal;
  tick?.(dt,t);
  placeCamera();
  const still=calm?.matches||pixelSettings().ambient==='off';
  if(heavens)tendSky(t,still);
  for(const door of doors){
    const goal=door.open?1:0;
    if(door.swing!==goal){
      door.swing=THREE.MathUtils.clamp(door.swing+Math.sign(goal-door.swing)*dt*1.5,0,1);
      for(const {hinge,side} of door.leaves)hinge.rotation.y=-side*door.swing*1.7;
      shadowsDirty=true;
    }
  }
  for(const f of flames){f.item.material.map=(f.set??licks)[Math.floor(t*9+f.phase)%3];f.item.scale.set(f.w,f.h,1);}
  for(const item of standees){
    item.rotation.y=lens.first?Math.atan2(lens.x-item.position.x,lens.z-item.position.z):view.azimuth;
    // A lever or the like on your own square would be flat against your eyes.
    const underfoot=lens.first&&Math.hypot(lens.x-item.position.x,lens.z-item.position.z)<.7;
    if(underfoot!==Boolean(item.userData.underfoot)){item.userData.underfoot=underfoot;item.visible=!underfoot;}
  }
  for(const {item,speed} of spinners)item.rotation.y=t*speed;
  painting?.tick(t);
  crystal?.tick(dt,t,view.target,{first:lens.first,still});
  jungle?.tick({azimuth:view.azimuth,first:lens.first,clock:still?0:t,occupied});
  winter?.tick(dt,t,view.target,still,at=>lens.first?Math.atan2(lens.x-at.x,lens.z-at.z):view.azimuth,heavens?.daylight);
  // How far from the middle of the view the ground can be seen, so no more of the country is built than that.
  const reach=lens.first?52:Math.hypot(view.span*view.width/view.height,view.span/Math.sin(ELEVATION))/(2*view.zoom)+7;
  if(wild?.tick(dt,t,{azimuth:view.azimuth,first:lens.first,eye:lens,still,sky:heavens,occupied,target:view.target,reach}))shadowsDirty=true;
  if(!still)tickWater(t);
  tendVeil(dt);
  mat?.lava?.map.offset.set(t*.025%1,Math.sin(t*.4)*.04);
  slideWalls(dt);
  for(const {room,x,z,ripple,drops} of springs)if(room.visible){
    const flow=t*1.5;
    const wave=flow%1;
    ripple.scale.setScalar(.07+.27*wave);
    ripple.material.opacity=.7*(1-wave);
    drops.forEach((drop,index)=>{
      const phase=(flow+index/drops.length)%1,angle=index*2.4;
      const spread=.24*phase;
      drop.position.set(x+Math.cos(angle)*spread,.38-.15*phase+.95*phase*(1-phase),z+Math.sin(angle)*spread);
    });
  }
  for(const {tile,frames,phase} of idlers)if(tile.parent.visible)tile.material.map=tileTexture(frames[Math.floor(t*2.5+phase)%frames.length]);
  for(const trap of trapTiles.values()){
    if(!trap.spikes||trap.started===null)continue;
    const index=Math.max(0,Math.floor((now-trap.started)/110));
    trap.spikes.material.map=tileTexture(SPIKE_FRAMES[SPIKE_MOTION[index]??0]);
    if(index>=SPIKE_MOTION.length-1)trap.started=null;
  }
  for(const item of glints.values()){item.rotation.y=t*2;item.position.y=.34+Math.sin(t*3+item.position.x)*.06;}
  if(now-sorted>150){sorted=now;assignLamps();}
  for(const slot of pool){
    slot.fade=Math.min(1,slot.fade+dt*2.5);
    slot.light.intensity=slot.source?(heavens?.lamps??1)*slot.fade*slot.source.power*(1+Math.sin(t*9+slot.phase)*.06+Math.sin(t*17+slot.phase*3)*.045):0;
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
  const made=new Set([...Object.values(mat??{}).flat(),...crystalKeeps(),...waterMaterials(),paleFloor,authoredGridLines]);
  const shared=new Set([...licks,...[...tintedLicks.values()].flat(),...tileTextures.values(),glow,decalTexture]);
  world.traverse(node=>{
    if(node.isInstancedMesh)node.dispose();
    node.geometry?.dispose();
    for(const material of [node.material].flat())if(material&&!made.has(material)){
      if(material.map&&!material.userData.borrowed&&!shared.has(material.map))material.map.dispose();
      material.dispose();
    }
  });
  wild?.dispose();wild=null;
  liftVeil();
  world.clear();walls.clear();forgetWalls();
  winter=null;crystal=null;jungle=null;occupied=new Set();occupiedStamp='';closeSky();
  painting?.dispose();painting=null;paintedOutline=[];paintedWalls=null;finish.uniforms.natural.value=0;ratio=0;
  fixtureNodes.clear();fixtures=[];fixtureStamp='';
  authoredCells.clear();authoredFloors.clear();authoredGridLines?.dispose();authoredGridLines=null;fitted=null;
  litCells.clear();litStamp='';wallPatches.clear();sliding.clear();
  tracedWalls=[];tracedData=null;tracedRevision=null;tracedKeys='';
  for(const texture of tileTextures.values())texture.dispose();
  tileTextures.clear();trapTiles.clear();trapsSynced=false;
  for(const list of [flames,sources,standees,sconceGroups,springs,idlers,spinners,raised])list.length=0;
  trophyWall.clear();backWall.clear();
  climbNodes.clear();spans.length=0;aloft.clear();strewn.clear();
  chestLids.clear();lockerLids.clear();cut.clear();carried.clear();
  beacons.clear();breakables.clear();braziers.clear();captives.clear();glints.clear();host=null;
  doors=[];
  for(const slot of pool){slot.source=null;slot.fade=0;slot.light.intensity=0;}
}

/** Release the floor and its buffers when the player leaves the pixel board. */
export function releaseFloor(){
  stop();
  if(!floor)return;
  clear();
  lens.first=false;scene.fog=null;scene.background.set(NIGHT);finish.uniforms.persp.value=0;
  floor=null;groups=[];shown=[];cells=[];mask=null;heights.clear();
  decalSheet=decalDepth=decalWindow=null;
  decalTexture.dispose();decal.width=decal.height=1;
  detail=1;sorted=0;
  small.setSize(1,1);
  renderer.setPixelRatio(1);renderer.setSize(1,1,false);
  renderer.renderLists.dispose();
}

const loadPicture=source=>typeof source!=='string'?Promise.resolve(source):new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);image.onerror=()=>reject(Error('The map painting did not load: '+source));
  image.src=source;
});
function raisePainting(picture){
  const {plan,bounds}=floor.painted,[x0,z0,x1,z1]=bounds,[across,down]=plan.size??[PLAN_WIDTH,PLAN_HEIGHT];
  const px=value=>x0+value*(x1-x0)/across,pz=value=>z0+value*(z1-z0)/down;
  paintedOutline=(plan.outline??[]).map(([x,y])=>[px(x),pz(y)]);
  paintedWalls={walls:(plan.walls??[]).map(([ax,ay,bx,by,kind])=>({x1:px(ax),y1:pz(ay),x2:px(bx),y2:pz(by),blocksVision:kind!=='fence'})),doors:[]};
  painting=buildDiorama(plan,picture,{cols:floor.cols,rows:floor.rows,bounds,flame:(group,x,y,z,size,scale)=>flame(group,x,y,z,size,undefined,undefined,scale)});
  world.add(painting.group);
  finish.uniforms.natural.value=1;ratio=0;
}
/** How brightly each square of a painted map shows. */
export function setPaintedFog(level){painting?.setFog(level);}
/** Where real people stand, in squares, so the tavern's own drinkers make room for them. */
export function setPaintedSeats(spots){painting?.setTaken(spots);}
/** The square under a ray that meets a piece of painted furniture, which stands above its floor. */
export function furnitureUnder(raycaster){
  const hit=painting&&raycaster.intersectObject(painting.furniture,true)[0];
  return hit?{x:hit.point.x,z:hit.point.z}:null;
}
export const isPainted=()=>Boolean(floor?.painted);
/** Whether this floor has no roof at all. */
export const underSky=()=>Boolean(floor?.outdoors);
/** A roof of real rock, as high as it is drawn. Elsewhere the lid is only a lid, well under the rules' ceiling. */
export const rockRoof=()=>Boolean(crystal);
/** How far off the ground someone stands on a painted walkway or stage. */
export function footing(x,z){
  if(!painting)return floor?aloft.has(Math.floor(x)+':'+Math.floor(z))?deckHeight(x,z):rise(x,z):0;
  const [x0,z0,x1,z1]=floor.painted.bounds,[across,down]=floor.painted.plan.size??[PLAN_WIDTH,PLAN_HEIGHT];
  const u=(x-x0)/(x1-x0)*across,v=(z-z0)/(z1-z0)*down;
  return floor.painted.plan.raised?.find(([ax,ay,bx,by])=>u>=ax&&u<=bx&&v>=ay&&v<=by)?.[4]??0;
}

let loaded=null;
const painted_=new Map();
/** Put up a floor: a generated one, or a place drawn by hand in the same shape. */
export async function build(next,{delveExit=false}={}){
  await (loaded??=art.load().catch(error=>{loaded=null;throw error;}));
  if(!licks){
    licks=[0,1,2].map(i=>painted(c=>art.flame(c,8,15,i/9),16));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const c=canvas.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#fff');g.addColorStop(.35,'#ffffffaa');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,64,64);
    glow=new THREE.CanvasTexture(canvas);
  }
  const picture=next.painted?await loadPicture(next.painted.asset):null;
  if(next.wilds)await loadWildsArt();
  // Indoors and under snow the distance closes in; out in the vale you can see the mountain across the lake.
  finish.uniforms.fade.value.set(...next.wilds?[24,110]:[8,34]);
  eyesCamera.far=next.wilds?420:next.theme==='crystal'?140:60;
  if(floor)clear();
  floor=next;seed=(floor.seed%2147483000)+11;
  festiveFloor=isChristmas()&&!floor.authored&&!floor.painted&&!floor.wilds&&(floor.style==='tavern'||Boolean(floor.outdoors&&floor.shelters));
  heights=reliefOf(floor.platforms);decks=decksOf(floor.platforms);
  const style=floor.style==='tavern'?'tavern':['underdark','forge','frost','crystal','jungle'].includes(floor.theme)?floor.theme:'keep';
  // The delve's floors are natural stone; taverns and drawn maps keep what they had.
  const look=floor.authored||floor.painted||style==='tavern'||style==='crystal'||style==='jungle'?null:floor.look??({underdark:'cave',forge:'forge',frost:'ice'}[style]??'smooth');
  const key=look??style;
  if(!painted_.has(key))painted_.set(key,look?terrainMaterials(look,materials(style)):materials(style));
  mat=painted_.get(key);
  const outdoors=Boolean(floor.outdoors&&floor.shelters&&!floor.authored&&!floor.painted);
  const snowbound=outdoors&&!floor.wilds;
  if(snowbound&&!mat.roofSnow)Object.assign(mat,winterMaterials(painted));
  scene.background.set(style==='crystal'?0x0c181e:style==='jungle'?0x0d170f:NIGHT);
  if(outdoors){
    // A floor under the sky is lit by the hour (see tendSky); roofed squares are left out of the weather.
    finish.uniforms.open.value=1;tendSky(0,true);
    finish.uniforms.roofs.value.forEach((roof,i)=>{
      const walls_=floor.shelters[i]?.walls,xs=walls_?.map(([x])=>x),zs=walls_?.map(([,z])=>z);
      if(walls_)roof.set(Math.min(...xs),Math.min(...zs),Math.max(...xs)+1,Math.max(...zs)+1);
      else roof.set(0,0,0,0);
    });
  }else{
    const [above,below,fill,colour,strength]=DAYLIGHT[floor.painted?'painted':floor.authored?'authored':floor.wilds?.underground?floor.wilds.biome:style];
    sky.color.set(above);sky.groundColor.set(below);sky.intensity=fill;moon.color.set(colour);moon.intensity=strength;
  }
  world.add(walls);
  const count=Math.max(...floor.area.flat())+1;
  cells=Array.from({length:count},()=>[]);
  floor.area.forEach((line,z)=>line.forEach((area,x)=>{if(area>=0)cells[area].push([x,z]);}));
  groups=cells.map(()=>{const group=new THREE.Group();group.visible=false;world.add(group);return group;});
  shown=cells.map(()=>false);
  mask=document.createElement('canvas');mask.width=floor.cols;mask.height=floor.rows;
  decalSize='';
  layFloor();layBridges();layDecal();
  if(floor.painted)raisePainting(picture);
  if(delveExit&&floor.start[0]){
    const [x,z]=floor.start[0],tile=floor.theme==='underdark'?'floor_ladder':'floor_stairs';
    sceneryTile(groupAt(x,z),tile,x+.5,.016,z+.5,{ground:true,scale:1.5});
  }
  for(const prop of floor.props){
    const key=prop.x+':'+prop.z;
    if(floor.fixtures&&BREAKABLE[prop.kind]){
      host=new THREE.Group();host.userData.breakable=key;
      groups[areaAt(prop.x,prop.z)].add(host);
      breakables.set(key,{group:host,x:prop.x,z:prop.z,litter:null});
    }
    // A lever's symbol is written on its fixture.
    const fixture=floor.fixtures?.find(entry=>entry.x===prop.x&&entry.z===prop.z);
    const group=groups[areaAt(prop.x,prop.z)],before=group?.children.length??0,lamps=sources.length;
    // The pot plant in the back corner gives up its place to the tree.
    if(festiveFloor&&floor.style==='tavern'&&prop.kind==='plant'&&prop.z===1){
      const tree=christmasTree();tree.position.set(prop.x+.5,0,prop.z+.5);group?.add(tree);
      lamp(areaAt(prop.x,prop.z),prop.x+.2,1.3,prop.z+1.1,{color:0xffc46b,power:5,reach:5});
    }else FURNITURE[prop.kind]?.(prop.x+.5,prop.z+.5,areaAt(prop.x,prop.z),fixture?{...prop,...fixture}:prop);
    // Whatever stands on raised ground stands on top of it.
    const up=rise(prop.x+.5,prop.z+.5);
    if(up){
      if(host)host.position.y+=up;else if(group)for(const child of group.children.slice(before))child.position.y+=up;
      for(const source of sources.slice(lamps))source.position.y+=up;
    }
    host=null;
  }
  /** Move whatever `make` puts in a group, and any lamp it lights, up to `up`. */
  const raisedBy=(up,group,make)=>{
    const before=group?.children.length??0,lamps=sources.length;make();
    if(!up)return;
    for(const child of group?.children.slice(before)??[])child.position.y+=up;
    for(const source of sources.slice(lamps))source.position.y+=up;
  };
  // The beacon stands on the rock behind the lord's room, above whatever floor is raised beside it.
  if(floor.landmark)raisedBy(banked(floor.landmark.x,floor.landmark.z),world,()=>landmark(floor.landmark));
  for(const entry of floor.chests)chest(entry);
  for(const entry of floor.sconces){
    const group=groups[areaAt(entry.x,entry.z)],before=group?.children.length??0,lamps=sources.length;
    sconce(entry);
    const up=rise(entry.x+.5,entry.z+.5);
    if(up){
      for(const child of group?.children.slice(before)??[])child.position.y+=up;
      for(const source of sources.slice(lamps))source.position.y+=up;
    }
  }
  for(const {kind,x,z} of floor.litter){
    const group=groupAt(x,z),before=group.children.length;
    if(kind==='bones')bones(x+.5,z+.5,5,1);
    else rubble(x+.5,z+.5,kind==='cobweb'?4:7);
    const up=rise(x+.5,z+.5);
    if(up)for(const child of group.children.slice(before))child.position.y+=up;
  }
  for(const room of floor.rooms)if(room.type==='boss'&&style==='keep')raisedBy((room.base??0)*FOOT,groups[room.index],()=>throneRug(room));
  if(mat.walls&&!floor.wilds){
    const grown=new Map(),taken=new Set(floor.props.map(prop=>prop.x+':'+prop.z));
    growth(floor,mat,taken,(x,z,geometry,material)=>{
      const key=areaAt(x,z)+'|'+material.uuid;
      if(!grown.has(key))grown.set(key,{group:groupAt(x,z),material,parts:[]});
      grown.get(key).parts.push(geometry.translate(0,rise(x+.5,z+.5),0));
    });
    for(const {group,material,parts} of grown.values()){
      mesh(mergeGeometries(parts),material,group,{cast:false});
      for(const part of parts)part.dispose();
    }
  }
  (floor.rugs??[]).forEach((entry,i)=>raisedBy(rise(entry.x+entry.w/2,entry.z+entry.d/2),groupAt(entry.x,entry.z),()=>rug(entry,i)));
  for(const entry of floor.decor??[])raisedBy(rise(entry.x+.5,entry.z+.5),groups[areaAt(entry.x,entry.z)],()=>decor(entry));
  // The garlands hang where the Driftwood Tavern's walls are; a tavern drawn in the builder has its own.
  if(festiveFloor&&floor.style==='tavern'&&!String(floor.id).startsWith('custom-'))deckHalls();
  // A soft fill over each room, so one whose lamps all hang on the near walls is not left black.
  const soft={underdark:0xc9b8cc,forge:0xff9a62,frost:0xbcd4ff,crystal:0xc8b8ff}[style]??0xffc596;
  const glowing={underdark:14,forge:11,frost:6}[style]??9;
  // Each room with lava in it is lit from where the lava lies.
  if(mat.lava)for(const room of floor.rooms){
    const molten=(cells[room.index]??[]).filter(([x,z])=>floor.grid[z][x]==='~');
    if(molten.length)lamp(room.index,molten.reduce((sum,[x])=>sum+x+.5,0)/molten.length,(room.base??0)*FOOT+.5,molten.reduce((sum,[,z])=>sum+z+.5,0)/molten.length,
      {color:0xff6a1a,power:10,reach:7});
  }
  // Under an open sky only the insides of cabins and caves need a fill of their own.
  const indoors=floor.outdoors&&new Set(floor.shelters.map(shelter=>shelter.room));
  for(const room of floor.rooms)if(!floor.wilds&&style!=='crystal'&&style!=='jungle'&&(!indoors||indoors.has(room.index)))
    lamp(room.index,room.x+room.w/2,(room.base??0)*FOOT+2.6,room.z+room.d/2,{color:soft,power:glowing,reach:Math.max(room.w,room.d)});
  for(const {group} of breakables.values())bake(group);
  for(const group of groups)bake(group);
  layPools(style);
  doors=floor.doors.map(hang);
  if(floor.wilds){
    wild=layWilds({floor,world,groups,areaAt,rise,ledge:(x,z)=>heights.get(x+':'+z),raisedSquare,raised,flame,lamp,glow});
    wild.setForage(picked);wild.setLines(fishing);
  }
  if(style==='crystal')crystal=layCrystal({floor,mat,world,areaAt,rise,lamp,glow});
  if(isGrown(floor))jungle=layJungle({floor,mat,world,groups,areaAt,rise,painted,glow});
  if(snowbound){
    winter=layWinter({floor,mat,world,groups,puffMap:glow,areaAt,festive:festiveFloor});
    // A lantern's worth of warmth at each cabin door.
    for(const door of floor.doors)if(door.id.startsWith('cabin')){
      const [ox,oz]=OUT[door.side],[a,b]=door.cells,x=(a.x+b.x+1)/2+ox*1.2,z=(a.z+b.z+1)/2+oz*1.2;
      lamp(areaAt(Math.floor(x),Math.floor(z)),x,1.35,z,{color:0xffa652,power:5,reach:5});
    }
  }
  view.azimuth=view.goal=Math.PI/4;view.zoom=floor.wilds?1.15:floor.theme==='crystal'?1:1.35;
  // The sanctuary is seen looking up its great stair toward the ruby.
  if(floor.theme==='crystal')view.azimuth=view.goal=0;
  // A lone room is shown whole; a floor opens on its party.
  const lone=floor.rooms.length===1&&floor.rooms[0];
  if(lone){view.target.set(lone.x+lone.w/2,0,lone.z+lone.d/2);view.zoom=Math.min(1.35,15/Math.max(lone.w,lone.d));}
  else if(floor.start[0])view.target.set(floor.start[0][0]+.5,0,floor.start[0][1]+.5);
  else view.target.set(floor.cols/2,0,floor.rows/2);
}
