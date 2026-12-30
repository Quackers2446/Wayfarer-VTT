// The open country on the pixel board: grass, trails and shore; water that moves; the falls; the rock of
// the Greyback; trees and houses standing up toward the eye; and the animals that live among them.
// Only a choice of how the place looks. Nothing here decides anything.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {atlas,drawSprite,spriteSize,wildsSheet} from './wilds-art.mjs';
import {currentSeason,dressSprites} from './seasons.mjs';
import {kindOf,shyness} from '../petting.mjs';
import {NOISE} from './sky.mjs';
import {layCity} from './city.mjs';
import {colosseumArt,COLOSSEUM_CELLS} from './colosseum-art.mjs';

/** Art dots of a sprite to one square, and how much taller it is drawn to make up for the tilt of the view. */
const DOT=16,TALL=1.25;
const APRON=14;
/** Milliseconds a frame may spend putting up more of the country. */
const BUDGET=7;

const hash=(x,z,n=0)=>{
  let h=Math.imul(x+101,374761393)^Math.imul(z+53,668265263)^Math.imul(n+7,2246822519);
  h=Math.imul(h^h>>>13,1274126177);
  return((h^h>>>16)>>>0)/4294967296;
};
/** Smooth noise, for the broad patches of colour in the grass and the roll of the rock. */
const soft=(x,z,scale,n)=>{
  const u=x/scale,v=z/scale,i=Math.floor(u),j=Math.floor(v),ease=t=>t*t*(3-2*t),a=ease(u-i),b=ease(v-j);
  return (hash(i,j,n)*(1-a)+hash(i+1,j,n)*a)*(1-b)+(hash(i,j+1,n)*(1-a)+hash(i+1,j+1,n)*a)*b;
};

// ---------- ground ----------
const speckle=(base,marks,size=96)=>c=>{
  c.fillStyle=base;c.fillRect(0,0,size,size);
  marks.forEach(([colour,count,w,h],m)=>{
    c.fillStyle=colour;
    for(let i=0;i<count;i++)c.fillRect(Math.floor(hash(i,m,1)*(size-w)),Math.floor(hash(i,m,2)*(size-h)),w,h);
  });
};
/** Broken stone: irregular blocks with a dark crack between them and light on their upper edges. Tiles. */
function cracked(c,tones,crack,lit,count,seed){
  const seeds=Array.from({length:count},(_,i)=>[hash(i,seed,21)*96,hash(i,seed,22)*96,Math.floor(hash(i,seed,23)*tones.length)]);
  const owner=(x,y)=>{
    let best=1e9,found=0;
    for(let i=0;i<count;i++){
      let dx=Math.abs(x-seeds[i][0]),dy=Math.abs(y-seeds[i][1]);
      dx=Math.min(dx,96-dx);dy=Math.min(dy,96-dy)*1.5;
      const d=dx*dx+dy*dy;
      if(d<best){best=d;found=i;}
    }
    return found;
  };
  const cells=Array.from({length:96},(_,y)=>Array.from({length:96},(_,x)=>owner(x,y)));
  for(let y=0;y<96;y++)for(let x=0;x<96;x++){
    const here=cells[y][x];
    c.fillStyle=cells[y][(x+1)%96]!==here||cells[(y+1)%96][x]!==here?crack:cells[(y+95)%96][x]!==here?lit:tones[seeds[here][2]];
    c.fillRect(x,y,1,1);
  }
}
/** Grass as little leaves in threes, never a flat wash. */
const grass=c=>{
  speckle('#56803a',[['#4d7534',150,3,2],['#5f8b3e',140,2,2]])(c);
  for(let i=0;i<120;i++){
    const x=Math.floor(hash(i,9,1)*92),y=Math.floor(hash(i,9,2)*92);
    c.fillStyle=hash(i,9,3)<.5?'#6f9c45':'#41682d';
    c.fillRect(x,y+1,1,2);c.fillRect(x+1,y,1,2);c.fillRect(x+2,y+1,1,2);
  }
};
const GROUND={
  grass,
  path:speckle('#9c7a50',[['#8b6a43',120,4,2],['#ad8c60',110,3,2],['#77603e',60,2,2]]),
  sand:speckle('#c6ac77',[['#b59a66',140,3,1],['#d8c08c',120,2,2],['#99825a',30,2,2]]),
  stone:c=>{
    cracked(c,['#7e817a','#777a73','#868981'],'#676a64','#969a91',26,5);
    for(let i=0;i<46;i++){c.fillStyle=hash(i,3,8)<.5?'#5f7a42':'#718c4c';c.fillRect(Math.floor(hash(i,7,1)*93),Math.floor(hash(i,7,2)*94),3,2);}
  },
  cobble:c=>{
    cracked(c,['#b3a78f','#a89c85','#bdb199','#9f947e'],'#7c7262','#d2c6ab',52,13);
  },
  field:c=>{
    c.fillStyle='#b39a52';c.fillRect(0,0,96,96);
    for(let row=0;row<12;row++){c.fillStyle='#8f7638';c.fillRect(0,row*8+6,96,2);c.fillStyle='#cdb565';c.fillRect(0,row*8,96,1);}
    for(let i=0;i<150;i++){c.fillStyle=hash(i,2,19)<.5?'#d8c072':'#9a8244';c.fillRect(Math.floor(hash(i,1,19)*93),Math.floor(hash(i,3,19)*93),3,2);}
  },
  snow:speckle('#c4d0e4',[['#aebcd6',120,6,2],['#dbe4f4',100,4,2],['#8b8f92',24,3,2]]),
  bed:speckle('#86765a',[['#6e624c',130,5,3],['#9b8b6a',90,3,2],['#4f6a4a',60,2,4]]),
  deep:speckle('#2b3c44',[['#243239',100,6,4]]),
  boards:c=>{
    c.fillStyle='#8c6038';c.fillRect(0,0,96,96);
    for(let row=0;row<12;row++){
      c.fillStyle='#5b3a20';c.fillRect(0,row*8+7,96,1);c.fillRect((row*29+11)%96,row*8,1,7);c.fillRect((row*29+59)%96,row*8,1,7);
      c.fillStyle='#ad7c4c';c.fillRect(0,row*8,96,1);
      c.fillStyle='#3d2817';c.fillRect((row*29+13)%96,row*8+3,1,1);c.fillRect((row*29+57)%96,row*8+3,1,1);
    }
  },
  cliff:c=>{
    cracked(c,['#756f64','#6b665d','#817a6d','#625e55'],'#47443d','#9a9383',34,9);
    for(let i=0;i<70;i++){c.fillStyle=hash(i,4,9)<.5?'#4f6b39':'#617f43';c.fillRect(Math.floor(hash(i,8,1)*93),Math.floor(hash(i,8,2)*93),3,2);}
  },
};

// ---------- the ground out of season ----------
/** An uneven heap of dots that carries over the edges, so the picture still tiles. */
const blob=(c,x,y,rx,ry,colour,seed)=>{
  c.fillStyle=colour;
  for(let dy=-ry;dy<=ry;dy+=2)for(let dx=-rx;dx<=rx;dx+=2){
    if((dx/rx)**2+(dy/ry)**2>.7+hash(x+dx,y+dy,seed)*.6)continue;
    c.fillRect((x+dx+96)%96,(y+dy+96)%96,2,2);
  }
};
/** Snow lying in patches over what is already painted. */
const snowed=(draw,count,size,seed,tones=['#dfe7f4','#cdd9ec','#eaf0fa'])=>c=>{
  draw(c);
  for(let i=0;i<count;i++)blob(c,Math.floor(hash(i,seed,1)*48)*2,Math.floor(hash(i,seed,2)*48)*2,
    size+Math.floor(hash(i,seed,3)*size),Math.ceil(size*.6+hash(i,seed,4)*size*.5),tones[i%tones.length],seed+i);
};
/** Small marks strewn over the ground: fallen leaves, blades showing, the first flowers. */
const strewn=(draw,tones,count,w,h,seed)=>c=>{
  draw(c);
  for(let i=0;i<count;i++){
    c.fillStyle=tones[i%tones.length];
    c.fillRect(Math.floor(hash(i,seed,1)*(96-w)),Math.floor(hash(i,seed,2)*(96-h)),w,h);
  }
};
const SEASON_GROUND={
  winter:{
    grass:strewn(speckle('#d5deee',[['#c6d2e8',90,6,3],['#e6ecf8',130,4,2],['#cbd6ea',80,3,2]]),['#99a08c','#8b8f7c'],34,1,3,61),
    // Trodden to slush, so the ways still read.
    path:snowed(speckle('#96877a',[['#857668',120,4,2],['#a99b8d',110,3,2],['#6f6258',60,2,2]]),22,5,62,['#c9d1df','#b9c2d4']),
    sand:snowed(GROUND.sand,34,6,63),
    stone:snowed(GROUND.stone,26,7,64),
    cobble:snowed(GROUND.cobble,30,5,65),
    field:c=>{
      speckle('#d3dcec',[['#c3cee4',90,6,2],['#e4eaf6',100,4,2]])(c);
      for(let row=0;row<12;row++){c.fillStyle='#9a9484';for(let x=0;x<96;x+=3)if(hash(x,row,66)<.6)c.fillRect(x,row*8+6,2,hash(x,row,67)<.3?2:1);}
    },
    boards:snowed(GROUND.boards,14,5,68,['#c9d5e8','#dbe4f3']),
    cliff:strewn(GROUND.cliff,['#dce5f4','#c6d3ea'],90,6,2,69),
  },
  autumn:{
    grass:strewn(speckle('#77762f',[['#6b6a2a',150,3,2],['#8a8638',140,2,2],['#9a7a30',60,4,3]]),['#c4702a','#a8481f','#d29a34','#7d3f1c'],110,3,2,71),
    path:strewn(GROUND.path,['#c4702a','#a8481f','#d29a34'],40,3,2,72),
    cobble:strewn(GROUND.cobble,['#c4702a','#a8481f','#d29a34'],22,3,2,73),
  },
  spring:{
    grass:strewn(grass,['#f4f0d8','#f2cf55','#e7a8c4'],40,2,2,74),
  },
};

// ---------- other kinds of country ----------
/** Frozen water that can be walked on: pale, with long cracks and a little drifted snow. */
const icy=snowed(c=>{
  speckle('#a9cbe4',[['#98bcda',120,7,3],['#c4def0',110,5,2]])(c);
  for(let i=0;i<9;i++){
    let x=Math.floor(hash(i,1,91)*96),y=Math.floor(hash(i,2,91)*96);
    c.fillStyle='#e6f4fc';
    for(let step=0;step<22;step++){c.fillRect(x,y,2,1);x=(x+(hash(i,step,92)<.7?2:0))%96;y=(y+(hash(i,step,93)<.5?1:95))%96;}
  }
},9,5,94);
const rocky=(tones,crack,lit,count,seed)=>c=>cracked(c,tones,crack,lit,count,seed);
/**
 * What makes a region look like itself: its own ground over the usual, one season whatever the calendar says,
 * what hangs in the air, and how its rock and unbuilt distance are coloured.
 */
const BIOMES={
  cave:{season:'summer',weather:null,rockTone:'#201c24',groundTone:'#4a4448',ground:{
    grass:rocky(['#5c555c','#554e55','#645c62','#4e4850'],'#3a343c','#736a70',40,101),
    path:speckle('#7a6a58',[['#6a5b4c',120,4,2],['#8a7964',100,3,2]]),
    cliff:rocky(['#4a434c','#423c45','#524a54','#3a343d'],'#221e26','#655c68',30,103)}},
  underdark:{season:'summer',weather:{count:70,colours:[0x7fe0d0,0xb08ae0],speed:-.1,sway:.5,drift:.15,size:[2,3]},rockTone:'#221d2e',groundTone:'#4d4760',ground:{
    grass:strewn(rocky(['#5a536c','#534c65','#625a74','#4c465e'],'#383248','#6f668a',38,111),['#3f8a80','#56a89a'],26,2,1,112),
    path:speckle('#80758c',[['#6f657c',120,4,2],['#91869c',100,3,2]]),
    cliff:rocky(['#463d58','#3d354e','#4f4563','#353045'],'#1f1a2c','#665a80',30,113)}},
  ash:{season:'summer',weather:{count:110,colours:[0xff8a2a,0xffc04a,0x9a9088],speed:-.35,sway:.6,drift:.4,size:[2,3.2]},rockTone:'#241c1e',groundTone:'#4c4446',ground:{
    grass:strewn(speckle('#564e50',[['#4a4346',150,4,3],['#625a5a',120,3,2]]),['#2e282a','#8a4a2a','#6e6664'],60,2,2,121),
    path:speckle('#857066',[['#746158',120,4,2],['#968078',100,3,2]]),
    cobble:rocky(['#6a5e62','#62565a','#72666a'],'#3a3032','#8a7a7e',30,122),
    cliff:rocky(['#3e3438','#362e32','#483c40','#2e282c'],'#171214','#5e4c4e',30,123),
    bed:speckle('#3a1a10',[['#52220e',110,5,3]]),deep:speckle('#2a100a',[['#3c160c',100,6,4]])}},
  ruin:{ground:{
    grass:speckle('#6f7a4a',[['#65703f',150,3,2],['#7c8654',140,2,2],['#8a7c52',60,4,2]])}},
  frost:{season:'winter'},
  crown:{season:'summer',weather:{count:60,colours:[0xbfa8e8,0x8a90b0],speed:-.14,sway:.4,drift:.2,size:[2,3]},rockTone:'#1c1a24',groundTone:'#43424e',ground:{
    grass:speckle('#4a4a58',[['#40404e',150,3,2],['#545264',130,2,2],['#5a5a52',50,3,2]]),
    path:rocky(['#2c2a34','#26242e','#34323e'],'#121018','#4a4658',44,132),
    cliff:rocky(['#343240','#2c2a36','#3e3c4c'],'#16141e','#55506a',30,133)}},
};

// ---------- camera-facing sprites ----------
/**
 * A flat sprite stood on a point and turned to face the eye, many merged into one. `centre` is where it
 * stands, `corner` how far each of its corners is from there. Whatever would hide a hero is thinned out.
 */
export function billboardMaterial(texture,uniforms){
  const material=new THREE.MeshLambertMaterial({map:texture,alphaTest:.5,side:THREE.DoubleSide});
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute vec3 centre;attribute vec3 corner;
      uniform float azimuth,firstPerson,clock;uniform vec3 peek[8];uniform int peeks;varying float thin;`)
      .replace('#include <begin_vertex>',`
      vec2 side=vec2(cos(azimuth),-sin(azimuth)),toward=vec2(sin(azimuth),cos(azimuth));
      if(firstPerson>.5){
        vec3 base=(modelMatrix*vec4(centre,1.)).xyz;
        toward=normalize(cameraPosition.xz-base.xz+.0001);side=vec2(toward.y,-toward.x);
      }
      float sway=corner.z*sin(clock*1.6+centre.x*1.7+centre.z*1.3)*corner.y*.045;
      vec3 transformed=centre+vec3(side.x*(corner.x+sway),corner.y,side.y*(corner.x+sway));
      thin=0.;
      for(int i=0;i<8;i++){
        if(i>=peeks||firstPerson>.5)break;
        vec3 away=centre-peek[i];
        float front=dot(away.xz,toward),across=abs(dot(away.xz,side));
        // Only what stands between the eye and the hero, and is tall enough to cover them.
        if(front>.25&&front<4.5&&across<1.4&&centre.y+corner.y>peek[i].y+.2&&position.y>.9)thin=1.;
      }`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float thin;')
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
      if(thin>.5&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<1.)discard;`);
  };
  material.customProgramCacheKey=()=>'wilds-billboard';
  return material;
}

/** Gathers sprites and lying quads for one patch, then merges each kind into one mesh. */
export function patch(){
  const up=[],flat=[],shadows=[];
  return {
    /** Stand a sprite: its foot at (x,y,z). `sway` is how much the wind moves its top. */
    stand(place,x,y,z,{scale=1,flip=false,sway=0,dot=DOT}={}){
      const w=place.w/dot*scale,h=place.h/dot*scale*TALL;
      up.push({place,x,y,z,w,h,flip,sway});
    },
    /** Lay a sprite on the ground or the water. */
    lie(place,x,y,z,{scale=1,turn=0,dot=DOT}={}){flat.push({place,x,y,z,w:place.w/dot*scale,d:place.h/dot*scale,turn});},
    shadow(x,y,z,r){shadows.push({x,y,z,r});},
    bake(group,billboard,lying,shade){
      if(up.length){
        const position=[],centre=[],corner=[],uv=[],normal=[],index=[];
        for(const {place,x,y,z,w,h,flip,sway} of up){
          const first=position.length/3,[u0,v0,u1,v1]=place.uv;
          [[-w/2,0],[w/2,0],[w/2,h],[-w/2,h]].forEach(([cx,cy],i)=>{
            // Where the sprite really is, so it is not culled; the shader moves the corners.
            position.push(x+cx,y+cy,z);centre.push(x,y,z);corner.push(cx,cy,sway);normal.push(0,1,0);
            uv.push((i===1||i===2)!==flip?u1:u0,i>1?v1:v0);
          });
          index.push(first,first+1,first+2,first,first+2,first+3);
        }
        const geometry=new THREE.BufferGeometry();
        for(const [name,data,size] of [['position',position,3],['centre',centre,3],['corner',corner,3],['uv',uv,2],['normal',normal,3]])
          geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
        geometry.setIndex(index);geometry.computeBoundingSphere();geometry.boundingSphere.radius+=2;
        const mesh=new THREE.Mesh(geometry,billboard);mesh.receiveShadow=false;group.add(mesh);
      }
      if(flat.length)group.add(new THREE.Mesh(quads(flat),lying));
      if(shadows.length){
        const mesh=new THREE.Mesh(quads(shadows.map(({x,y,z,r})=>({place:{uv:[0,0,1,1]},x,y,z,w:r*2,d:r*1.5,turn:0}))),shade);
        mesh.renderOrder=1;group.add(mesh);
      }
    },
  };
}
/** Flat quads lying level, each with its own piece of the picture. */
function quads(list){
  const position=[],uv=[],normal=[],index=[];
  for(const {place,x,y,z,w,d,turn} of list){
    const first=position.length/3,[u0,v0,u1,v1]=place.uv,cos=Math.cos(turn),sin=Math.sin(turn);
    [[-w/2,-d/2,u0,v1],[w/2,-d/2,u1,v1],[w/2,d/2,u1,v0],[-w/2,d/2,u0,v0]].forEach(([px,pz,u,v])=>{
      position.push(x+px*cos-pz*sin,y,z+px*sin+pz*cos);uv.push(u,v);normal.push(0,1,0);
    });
    index.push(first,first+2,first+1,first,first+3,first+2);
  }
  const geometry=new THREE.BufferGeometry();
  for(const [name,data,size] of [['position',position,3],['uv',uv,2],['normal',normal,3]])geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
  geometry.setIndex(index);geometry.computeBoundingSphere();
  return geometry;
}

// ---------- water ----------
function waterMaterial(){
  return new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},light:{value:1},sheen:{value:new THREE.Color(0xb4c8e4)},glow:{value:0},frozen:{value:0},molten:{value:0}},
    vertexShader:`attribute float deep;attribute vec4 shore;varying float vDeep;varying vec4 vShore;varying vec3 spot;
      void main(){vDeep=deep;vShore=shore;spot=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(spot,1.);}`,
    fragmentShader:`uniform float clock,light,glow,frozen,molten;uniform vec3 sheen;varying float vDeep;varying vec4 vShore;varying vec3 spot;
      ${NOISE}
      void main(){
        // Worked out dot by dot, so the water is as blocky as everything on it.
        vec2 p=floor(spot.xz*12.)/12.;
        float far=floor(vDeep*4.+.5)/4.;
        // Rock that runs: it gives its own light, with a dark skin drifting on it.
        if(molten>.5){
          float flow=noise(vec2(p.x*.9-clock*.11,p.y*.9+clock*.07)),skin=noise(p*1.9+vec2(clock*.05,-clock*.08));
          vec3 melt=mix(vec3(.82,.2,.03),vec3(1.,.64,.1),step(.52,flow));
          melt=mix(melt,vec3(1.,.9,.45),step(.78,flow));
          gl_FragColor=vec4(mix(melt,vec3(.2,.07,.05),step(.62,skin)),1.);
          return;
        }
        vec3 colour=mix(vec3(.13,.42,.45),vec3(.02,.09,.22),far);
        // The sky lies on it in broad slow bands.
        float band=noise(vec2(p.x*.35+clock*.05,p.y*.9-clock*.08));
        colour=mix(colour,sheen*.55,smoothstep(.45,.8,band)*(.35+glow*.45));
        // Ripples: short bright dashes that drift.
        float ripple=noise(vec2(p.x*1.6+clock*.32,p.y*5.-clock*.55));
        colour+=vec3(.12,.2,.24)*step(.74,ripple)*(1.-far*.35);
        colour-=vec3(.015,.03,.04)*step(ripple,.22);
        float glint=hash(floor(spot.xz*8.)+floor(clock*2.3)*.37);
        colour+=vec3(1.,.95,.8)*step(.9965,glint)*(.4+glow);
        colour*=.28+.72*light;
        // Foam along whichever sides of the square meet the land, breathing in and out.
        vec2 inSquare=fract(spot.xz);
        vec4 from=vec4(inSquare.y,1.-inSquare.x,1.-inSquare.y,inSquare.x);
        float width=.1+.05*sin(clock*1.7+p.x*2.3+p.y*1.9)+.1*(noise(p*4.+clock*.4)-.5);
        vec4 close=step(floor(from*12.)/12.,vec4(width))*step(.5,vShore);
        float foam=max(max(close.x,close.y),max(close.z,close.w));
        colour=mix(colour,vec3(.75,.85,.9)*(.3+.7*light),foam*.85);
        // In winter the shallows and the margins are skinned over; the deeps stay open for the boats.
        float ice=0.;
        if(frozen>.5){
          vec4 margin=step(floor(from*12.)/12.,vec4(.3+.4*noise(p*1.7)))*step(.5,vShore);
          float floe=noise(p*.8+4.)*.75+noise(p*2.9)*.35;
          ice=max(step(.5+far*.62,floe),max(max(margin.x,margin.y),max(margin.z,margin.w)));
          vec3 pale=mix(vec3(.62,.74,.86),vec3(.82,.89,.96),step(.55,noise(p*2.2+9.)));
          pale-=vec3(.14,.12,.09)*step(abs(noise(p*1.9+17.)-.5),.018);
          colour=mix(colour,pale*(.3+.7*light),ice);
        }
        gl_FragColor=vec4(colour,max(mix(.72,.94,far)+foam*.06,ice*.97));
      }`,
  });
}

// ---------- what is on the air ----------
// Snow, leaves or petals, falling in a box that goes wherever the eye does. Summer's air is clear.
const WEATHER={
  winter:{count:900,colours:[0xffffff,0xe4eeff],speed:.9,sway:.35,drift:.25,size:[2,3.4]},
  autumn:{count:150,colours:[0xd2772c,0xb0481f,0xdca33a],speed:.6,sway:1,drift:.55,size:[3,4.4]},
  spring:{count:130,colours:[0xf7c9da,0xffffff,0xf0a9c4],speed:.45,sway:.9,drift:.45,size:[2.4,3.4]},
};
function layWeather(kind){
  if(!kind)return null;
  const span=34,tall=9,seed=new Float32Array(kind.count*3),colour=new Float32Array(kind.count*3),tone=new THREE.Color();
  for(let i=0;i<kind.count;i++){
    for(let k=0;k<3;k++)seed[i*3+k]=hash(i,k,131);
    tone.setHex(kind.colours[i%kind.colours.length]);colour.set([tone.r,tone.g,tone.b],i*3);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(seed,3));
  geometry.setAttribute('tone',new THREE.BufferAttribute(colour,3));
  const number=value=>value.toFixed(3);
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},light:{value:1},centre:{value:new THREE.Vector3()}},
    vertexShader:`attribute vec3 tone;uniform float clock;uniform vec3 centre;varying vec3 shade;
      void main(){
        shade=tone;
        float fall=${number(kind.speed)}*(.7+position.x*.6);
        vec2 at=position.xz*${number(span)}+vec2(sin(clock*.7+position.z*40.),cos(clock*.5+position.x*31.))*${number(kind.sway)}+clock*${number(kind.drift)};
        // Wrapped about the eye, so there is always the same weather round it.
        at=mod(at-centre.xz+${number(span/2)},${number(span)})+centre.xz-${number(span/2)};
        float high=centre.y+mod(position.y*${number(tall)}-clock*fall,${number(tall)});
        gl_PointSize=mix(${number(kind.size[0])},${number(kind.size[1])},fract(position.x*7.31));
        gl_Position=projectionMatrix*viewMatrix*vec4(at.x,high,at.y,1.);
      }`,
    fragmentShader:`uniform float light;varying vec3 shade;
      void main(){gl_FragColor=vec4(shade*(.45+.55*light),.92);}`,
  });
  const points=new THREE.Points(geometry,material);
  points.frustumCulled=false;points.renderOrder=3;
  return {
    points,
    tick(clock,at,daylight,moving,rise){
      points.visible=moving&&Boolean(at);
      if(!points.visible)return;
      material.uniforms.clock.value=clock;material.uniforms.light.value=daylight;
      material.uniforms.centre.value.set(at.x,rise(at.x,at.z)||0,at.z);
    },
  };
}

/**
 * Lay out the country. `groups` are the floor's areas; `rise` is how high the ground stands at a point;
 * `raised` collects what a ray may hit on the way to a square of the mountain.
 */
export function layWilds({floor,world,groups,areaAt,rise,ledge,raisedSquare,raised,flame,lamp,glow}){
  const country=floor.wilds,{cols,rows}=floor;
  const biome=BIOMES[country.biome]??{},under=Boolean(country.underground);
  const season=biome.season??currentSeason(),winter=season==='winter';
  // Nothing green grows underground, on burnt ground or by the Black Tarn.
  const verdant=!under&&country.biome!=='ash'&&country.biome!=='crown';
  // Glasswater has land of its own kind, and the only Colosseum.
  const vale=floor.id==='glasswater-vale';
  const sets=Object.fromEntries(['water','shallow','planks','path','sand','stone','cobble','field','built','bridges','pit','ice'].map(name=>[name,new Set(country[name]??[])]));
  const key=(x,z)=>x+':'+z;
  const rock=(x,z)=>(floor.grid[z]?.[x]??null)==='#'&&!sets.built.has(key(x,z));
  const size=country.chunk??16,across=Math.ceil(cols/size);
  const wet=(x,z)=>sets.water.has(key(x,z))||sets.shallow.has(key(x,z))||sets.planks.has(key(x,z))&&
    [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>sets.water.has(key(x+dx,z+dz))||sets.shallow.has(key(x+dx,z+dz)));

  const tiled=(draw,squares=4)=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
    const c=canvas.getContext('2d');draw(c);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    return new THREE.MeshLambertMaterial({map,vertexColors:true,userData:{squares}});
  };
  const ground=Object.fromEntries(Object.entries({...GROUND,ice:icy,void:speckle('#0b0a10',[['#14121c',60,6,4]]),...SEASON_GROUND[season],...biome.ground}).map(([name,draw])=>[name,tiled(draw)]));

  const sheet=atlas();
  dressSprites(sheet.canvas.getContext('2d'),sheet.places,season);
  const picture=new THREE.CanvasTexture(sheet.canvas);
  picture.colorSpace=THREE.SRGBColorSpace;picture.magFilter=picture.minFilter=THREE.NearestFilter;picture.generateMipmaps=false;
  const uniforms={azimuth:{value:Math.PI/4},firstPerson:{value:0},clock:{value:0},peek:{value:Array.from({length:8},()=>new THREE.Vector3())},peeks:{value:0}};
  const billboard=billboardMaterial(picture,uniforms);
  const lying=new THREE.MeshLambertMaterial({map:picture,alphaTest:.5,side:THREE.DoubleSide});
  const shade=new THREE.MeshBasicMaterial({map:glow,color:0x000000,transparent:true,opacity:.38,depthWrite:false});
  const grid=new THREE.LineBasicMaterial({color:0x000000,transparent:true,opacity:.09,depthWrite:false});
  const water=waterMaterial();
  water.uniforms.frozen.value=winter?1:0;
  water.uniforms.molten.value=country.molten?1:0;
  const at=name=>sheet.places.get(name);

  /** Texture by where a point is in the world, so neighbouring squares carry on from each other. */
  const worldUV=(geometry,squares=4)=>{
    const position=geometry.attributes.position,normal=geometry.attributes.normal,uv=geometry.attributes.uv;
    for(let i=0;i<position.count;i++){
      const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i));
      uv.setXY(i,(ny>.5?position.getX(i):nx>.5?position.getZ(i):position.getX(i))/squares,
        (ny>.5?-position.getZ(i):position.getY(i))/squares);
    }
    return geometry;
  };
  const tint=(geometry,r,g=r,b=r)=>{
    const colours=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<colours.length;i+=3){colours[i]=r;colours[i+1]=g;colours[i+2]=b;}
    return geometry.setAttribute('color',new THREE.BufferAttribute(colours,3));
  };
  /** Ground colour drifts over the country: deep under the pines, warm and pale in the meadow. */
  const wash=(x,z)=>{
    const broad=soft(x,z,9,3),fine=soft(x,z,3,4),shadeBy=.9+broad*.22+fine*.08;
    // Snow takes no colour from the land under it, only a little shade from the drifts and the pines.
    if(winter){const lie=.93+broad*.1+fine*.03;return [lie*.98,lie,lie*1.02];}
    if(!vale){
      // Country under a bad sky goes grey toward whatever is spoiling it.
      let red=shadeBy,green=shadeBy,blue=shadeBy*.96;
      for(const spot of country.gloom??[]){
        const near=Math.max(0,1-Math.hypot(x-spot.x,z-spot.z)/spot.r);
        red*=1-near*.34;green*=1-near*.36;blue*=1-near*.14;
      }
      return [red,green,blue];
    }
    const pines=Math.max(0,1-Math.hypot(x-16,z-42)/18),meadow=Math.max(0,1-Math.hypot(x-66,z-40)/17);
    let red=shadeBy*(1-pines*.24+meadow*.16),green=shadeBy*(1-pines*.14+meadow*.06),blue=shadeBy*(1-pines*.06-meadow*.14);
    if(x>=80&&z<80){
      // The plains lie in long bands, gold and green.
      const band=Math.sin(z*.34+x*.09+soft(x,z,14,12)*5);
      if(band>.4){red*=1.16;green*=1.08;blue*=.8;}else if(band<-.55){red*=.88;green*=.98;blue*=.94;}else{red*=1.03;green*=1.04;blue*=.9;}
    }else if(x<44&&z>=64||z>=146){red*=.74;green*=.84;blue*=.9;}
    return [red,green,blue];
  };

  // ---------- the rock of the mountain and the north wall of the vale ----------
  /**
   * How high the rock of a square stands: higher farther back, never so high in front of ground someone
   * walks on that they are lost behind it (the eye looks north-west and down).
   */
  const heights=new Map();
  const rockHeight=(x,z)=>{
    const id=key(x,z);
    if(heights.has(id))return heights.get(id);
    const north=vale?Math.max(0,(22-z)/22):0,west=vale?Math.max(0,(30-x)/30):0;
    let h=1.3+soft(x,z,3,8)*1.5+north*west*4.2+(z<4?1:0);
    if(vale&&x>=80&&z<10)h+=(10-z)/10*soft(x,z,9,60)*4.6;
    for(let k=1;k<=6;k++)for(const [dx,dz] of [[k,k],[k-1,k],[k,k-1]]){
      const u=x-dx,v=z-dz;
      if(u>=0&&v>=0&&!rock(u,v))h=Math.min(h,rise(u+.5,v+.5)+.35+(k-1)*1.15);
    }
    // The falls come off a face of their own height.
    const falls=country.falls;
    if(falls&&x>=falls.x-2&&x<=falls.x+2&&z<=falls.z&&z>=falls.z-2)h=falls.tall+(x===falls.x-2||x===falls.x+2?.5:0);
    heights.set(id,Math.max(.4,h));
    return heights.get(id);
  };
  /** A corner of rock, shifted the same way for every square that shares it, so the face holds together. */
  const corner=(x,z)=>[x+(hash(x,z,31)-.5)*.42,z+(hash(x,z,32)-.5)*.42];
  function column(x,z,h,parts){
    const snowy=h>4.4,tall=(u,v)=>rock(u,v)?rockHeight(u,v):u<0||v<0||u>=cols||v>=rows?0:rise(u+.5,v+.5);
    const points=[corner(x,z),corner(x+1,z),corner(x+1,z+1),corner(x,z+1)];
    if(under)h=Math.min(h,2.1);
    const face=(vertices,into,shadeBy)=>{
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Array(8).fill(0),2));
      geometry.setIndex([0,2,1,0,3,2]);geometry.computeVertexNormals();
      parts[into].push(tint(worldUV(geometry,3),shadeBy));
    };
    face(points.map(([px,pz],i)=>[px,h+(hash(x+(i===1||i===2),z+(i>1),33)-.5)*.3,pz]),under||country.biome==='ash'||country.biome==='crown'?'cliff':snowy||winter&&!vale?'snow':h>2.2?'stone':'grass',
      (under?.52:.9)+hash(x,z,34)*.2);
    // Each side that stands above its neighbour.
    [[0,1,0,-1],[1,2,1,0],[2,3,0,1],[3,0,-1,0]].forEach(([i,j,dx,dz])=>{
      const low=tall(x+dx,z+dz)-.3;
      if(low>=h-.3)return;
      const a=points[i],b=points[j],base=Math.max(0,low);
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute([a[0],h+.05,a[1], b[0],h+.05,b[1], b[0],base,b[1], a[0],base,a[1]],3));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Array(8).fill(0),2));
      geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
      parts.cliff.push(tint(worldUV(geometry,3),.85+hash(x+dx,z+dz,35)*.2));
    });
  }

  // ---------- the country, a piece at a time ----------
  // Only the pieces near the eye are built; the rest are let go of. Each is one area of the floor.
  const squares=groups.map(()=>[]),things=groups.map(()=>[]),houses=groups.map(()=>[]);
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)squares[areaAt(x,z)]?.push([x,z]);
  for(const item of country.scenery)things[areaAt(item.x,item.z)]?.push(item);
  for(const entry of country.buildings)houses[areaAt(entry.x,entry.z)]?.push(entry);
  const stands=groups.map(()=>[]),colosseum=colosseumArt(season);
  if(vale)for(const cell of COLOSSEUM_CELLS)stands[areaAt(cell.x,cell.z)]?.push(cell);
  const forage=new Map(),boats=[],flows=[],fires=[],live=new Map();
  let stripped=new Set();
  const shown=(id,{full,bare})=>{const gone=stripped.has(id);full.visible=!gone;if(bare)bare.visible=gone;};
  const city=layCity(uniforms,season);
  const flagTexture=new THREE.CanvasTexture(wildsSheet('flag'));
  flagTexture.colorSpace=THREE.SRGBColorSpace;flagTexture.magFilter=flagTexture.minFilter=THREE.NearestFilter;flagTexture.generateMipmaps=false;
  flagTexture.repeat.set(.25,1);
  const flagSkin=new THREE.MeshLambertMaterial({map:flagTexture,alphaTest:.5,side:THREE.DoubleSide});

  // Fires, lamps and boats are few, and are up from the start wherever they are.
  for(const item of country.scenery){
    const {kind,x,z}=item,area=areaAt(x,z),y=rise(x+.5,z+.5),cx=x+.5,cz=z+.55;
    if(kind==='campfire'){
      const hearth=new THREE.Group();groups[area].add(hearth);
      flame(hearth,x+.5,y+.14,z+.5,.7,0xff8a2a,undefined,1.7);flame(hearth,x+.34,y+.08,z+.62,.34);flame(hearth,x+.68,y+.08,z+.56,.3);
      lamp(area,x+.5,y+.9,z+.5,{color:0xff8a30,power:11,reach:8});
      fires.push({area,x:x+.5,y,z:z+.5});
    }else if(kind==='brazier')lamp(area,x+.5,y+1.2,z+.5,{color:0xff8a30,power:9,reach:7});
    else if(kind==='lantern')lamp(area,cx,y+1.3,cz+.3,{color:0xffc46b,power:6,reach:6});
    else if(kind==='glowcap')lamp(area,cx,y+1.1,cz,{color:hash(x,z,61)<.6?0x62e0d0:0xa884ff,power:under?6:3,reach:6});
    else if(kind==='crystal')lamp(area,cx,y+1,cz,{color:0x8ab8ff,power:5,reach:5});
    else if(kind==='vent')lamp(area,cx,y+.7,cz,{color:0xff6a20,power:6,reach:5});
    else if(kind==='streetlamp')lamp(area,cx,y+1.8,cz,{color:0xffc46b,power:6,reach:6});
    else if(kind==='shack')lamp(area,x+1.5,.9,z+2.4,{color:0xffa652,power:5,reach:5});
    else if(kind==='hut')lamp(area,x+.5,.9,z+1.6,{color:0xffa652,power:5,reach:5});
    else if(kind==='boat')boats.push({area,x:x+.5,z:z+.5,id:item.id,phase:hash(x,z,40)*6});
  }
  // Running rock lights its own banks, here and there along its length.
  if(country.molten)for(const id of country.water){
    const [x,z]=id.split(':').map(Number);
    if(hash(x,z,71)<.045)lamp(areaAt(x,z),x+.5,.6,z+.5,{color:0xff6a1a,power:8,reach:7});
  }
  for(const entry of country.buildings)if(entry.kind==='tavern')
    lamp(areaAt(entry.x,entry.z),entry.x+3.5,1.5,entry.z+entry.d+.5,{color:0xffb052,power:8,reach:7});

  function build(area){
    const group=new THREE.Group(),list=squares[area],patch_=patch(),town=city.piece();
    const parts=Object.fromEntries(['cliff','ice','void',...Object.keys(GROUND)].map(name=>[name,[]])),lines=[],faces=[],hills=[],wave={position:[],deep:[],shore:[]};
    const flags=[],bushes=[],tops=[];
    for(const [x,z] of list){
      const id=key(x,z);
      if(rock(x,z)){
        column(x,z,rockHeight(x,z),parts);
        parts.grass.push(tint(worldUV(new THREE.BoxGeometry(1,.2,1).translate(x+.5,-.11,z+.5)),...wash(x,z)));
        // Something growing on the tops, so the mountain is not bare stone.
        const h=rockHeight(x,z),roll=hash(x,z,37);
        if(verdant&&h<4.4&&roll<.16)patch_.stand(at(roll<.04?'pine':'tuft'),x+.5,h-.05,z+.6,{scale:roll<.04?.62:.55,sway:.4});
        else if(roll>.95)patch_.stand(at('boulder'),x+.5,h-.1,z+.6,{scale:.4});
        continue;
      }
      // Under a house there is only the earth it stands on.
      if(sets.built.has(id)){parts.grass.push(tint(worldUV(new THREE.BoxGeometry(1,.2,1).translate(x+.5,-.11,z+.5)),...wash(x,z)));continue;}
      // A crack in the world: far down, dark, with rock sides.
      if(sets.pit.has(id)){
        if(sets.planks.has(id)){
          parts.boards.push(tint(worldUV(new THREE.BoxGeometry(1,.09,1).translate(x+.5,.005,z+.5)),1.05));
          lines.push(x,.055,z,x+1,.055,z, x,.055,z,x,.055,z+1);
        }
        parts.void.push(tint(worldUV(new THREE.BoxGeometry(1,.05,1).translate(x+.5,-.76,z+.5)),1));
        for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(!sets.pit.has(key(x+dx,z+dz))&&!rock(x+dx,z+dz))
          parts.cliff.push(tint(worldUV(new THREE.BoxGeometry(dx?.08:1,.74,dz?.08:1).translate(x+.5+dx*.46,-.38,z+.5+dz*.46),3),.62));
        continue;
      }
      const cell=wet(x,z),height=rise(x+.5,z+.5);
      if(cell){
        // The bed under the water, lower the deeper it is.
        const deep=sets.water.has(id),bed=deep?-.42:-.16;
        parts[deep?'deep':'bed'].push(tint(worldUV(new THREE.BoxGeometry(1,.2,1).translate(x+.5,bed-.1,z+.5)),deep?.8:.95));
        const corners=[[x,z],[x+1,z],[x+1,z+1],[x,z+1]].map(([u,v])=>{
          const around=[[u-1,v-1],[u,v-1],[u-1,v],[u,v]];
          const depth=around.reduce((sum,[a,b])=>sum+(sets.water.has(key(a,b))?1:sets.shallow.has(key(a,b))||sets.planks.has(key(a,b))?.3:0),0)/4;
          return {u,v,depth};
        });
        // North, east, south, west: whether the land begins there.
        const shore=[[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dz])=>wet(x+dx,z+dz)||sets.planks.has(key(x+dx,z+dz))||rock(x+dx,z+dz)?0:1);
        for(const i of [0,2,1,0,3,2]){const c=corners[i];wave.position.push(c.u,-.03,c.v);wave.deep.push(c.depth);wave.shore.push(...shore);}
        if(sets.bridges.has(id)){
          // A stone bridge: cobbles over the water, with a parapet where there is a drop.
          parts.cobble.push(tint(worldUV(new THREE.BoxGeometry(1,.14,1).translate(x+.5,-.02,z+.5)),1.04));
          for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(!sets.planks.has(key(x+dx,z+dz))&&wet(x+dx,z+dz))town.edge(x,z,dx,dz,.34,-.08);
          lines.push(x,.056,z,x+1,.056,z, x,.056,z,x,.056,z+1);
        }else if(sets.planks.has(id)){
          parts.boards.push(tint(worldUV(new THREE.BoxGeometry(1,.09,1).translate(x+.5,.005,z+.5)),1.12));
          // Posts down into the water at the edges.
          for(const [dx,dz] of [[0,0],[1,0],[0,1],[1,1]])if((x+dx+z+dz)%2===0&&(sets.water.has(key(x+dx*2-1,z))||sets.water.has(key(x,z+dz*2-1))))
            parts.boards.push(tint(worldUV(new THREE.BoxGeometry(.13,.7,.13).translate(x+.08+dx*.84,-.25,z+.08+dz*.84),1),.7));
          lines.push(x,.055,z,x+1,.055,z, x,.055,z,x,.055,z+1);
        }else lines.push(x,.004,z,x+1,.004,z, x,.004,z,x,.004,z+1);
        continue;
      }
      if(sets.planks.has(id)){
        parts.boards.push(tint(worldUV(new THREE.BoxGeometry(1,.09,1).translate(x+.5,.005,z+.5)),1.12));
        parts.grass.push(tint(worldUV(new THREE.BoxGeometry(1,.2,1).translate(x+.5,-.11,z+.5)),...wash(x,z)));
        lines.push(x,.055,z,x+1,.055,z, x,.055,z,x,.055,z+1);
        continue;
      }
      const type=sets.ice.has(id)?'ice':sets.stone.has(id)?height>2.6?'snow':'stone':sets.cobble.has(id)?'cobble':sets.path.has(id)?'path':sets.sand.has(id)?'sand':
        sets.field.has(id)?'field':'grass';
      const colour=type==='grass'?wash(x,z):type==='ice'?[.94+soft(x,z,5,7)*.1]:type==='path'?[.94+soft(x,z,4,6)*.14]:type==='cobble'?[.95+soft(x,z,3,6)*.1]:[.92+hash(x,z,2)*.14];
      parts[type==='snow'?'stone':type].push(tint(worldUV(new THREE.BoxGeometry(1,.2,1).translate(x+.5,-.1,z+.5)),...colour));
      // The city's edge along the water is faced with stone.
      if(type==='cobble')for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])if(wet(x+dx,z+dz)&&!sets.planks.has(key(x+dx,z+dz)))town.edge(x,z,dx,dz,.14,-.06);
      const step=ledge(x,z),piece=step?raisedSquare(x,z,step):null;
      if(piece){
        // A grassy top stays grass; the old ledges and every flight are stone.
        const into=type==='grass'?hills:tops;
        into.push(...piece.up.map(geometry=>tint(worldUV(geometry),...(type==='snow'?[1.02]:type==='grass'?wash(x,z):[.95+hash(x,z,2)*.14]))));
        faces.push(...piece.faces.map(geometry=>tint(worldUV(geometry,3),.9)));
        lines.push(...piece.lines);
        if(type==='snow')parts.snow.push(...into.splice(-piece.up.length));
      }else lines.push(x,.008,z,x+1,.008,z, x,.008,z,x,.008,z+1);
      // Grass creeps over the edge of a trail, so it does not end in a ruler's line.
      if(verdant&&!winter&&(type==='path'||type==='sand'))for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const next=key(x+dx,z+dz);
        if(sets.path.has(next)||sets.sand.has(next)||sets.stone.has(next)||sets.cobble.has(next)||sets.built.has(next)||wet(x+dx,z+dz)||rock(x+dx,z+dz))continue;
        for(let i=0;i<3;i++){
          if(hash(x*4+dx+i,z*4+dz,12)<.35)continue;
          const along=(i+.5)/3-.5,px=x+.5+dx*.46+dz*along,pz=z+.5+dz*.46+dx*along;
          patch_.lie({uv:at('tuft').uv,w:16,h:16},px,.02,pz,{scale:.42+hash(x+i,z,13)*.2,turn:hash(x,z+i,14)*6});
        }
      }
    }
    for(const [name,geometries] of Object.entries(parts))if(geometries.length){
      const merged=mergeGeometries(geometries.map(geometry=>geometry.index?geometry.toNonIndexed():geometry));
      const mesh=new THREE.Mesh(merged,ground[name]);mesh.receiveShadow=true;mesh.castShadow=name==='cliff';group.add(mesh);
      for(const geometry of geometries)geometry.dispose();
    }
    const lifted=[];
    for(const [geometries,material] of [[tops,ground.stone],[hills,ground.grass],[faces,ground.cliff]])if(geometries.length){
      const mesh=new THREE.Mesh(mergeGeometries(geometries),material);mesh.receiveShadow=mesh.castShadow=true;group.add(mesh);lifted.push(mesh);
      for(const geometry of geometries)geometry.dispose();
    }
    raised.push(...lifted);
    if(lines.length)group.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),grid));
    if(wave.position.length){
      const geometry=new THREE.BufferGeometry();
      for(const [name,data,length] of [['position',wave.position,3],['deep',wave.deep,1],['shore',wave.shore,4]])
        geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,length));
      geometry.computeBoundingSphere();
      const mesh=new THREE.Mesh(geometry,water);mesh.renderOrder=1;group.add(mesh);
    }
    for(const entry of houses[area])town.building(entry);
    if(stands[area].length)group.add(colosseum.piece(stands[area]));
    stand(area,group,patch_,town,flags,bushes);
    patch_.bake(group,billboard,lying,shade);
    const movers=town.bake(group);
    groups[area].add(group);
    live.set(area,{group,lifted,flags,bushes,movers});
  }

  /** What stands on one piece. */
  function stand(area,group,into,town,flags,bushes){
    const loose=(name,x,y,z,options)=>{
      const one=patch();one.stand(at(name),x,y,z,options);
      const holder=new THREE.Group();one.bake(holder,billboard,lying,shade);group.add(holder);
      return holder;
    };
    for(const item of things[area]){
      const {kind,x,z}=item;
      if(town.prop(item))continue;
      const y=rise(x+.5,z+.5),r=hash(x,z,40),s=hash(x,z,41),flip=hash(x,z,42)<.5;
      // Set a little off the middle of its square, so nothing grows in rows.
      const cx=x+.5+(r-.5)*.28,cz=z+.55+(s-.5)*.22;
      const big=.9+hash(x,z,43)*.28;
      const tree=(name,scale,width=.7,sway=.35)=>{into.shadow(cx,y+.02,cz,width*scale);into.stand(at(name),cx,y,cz,{scale:scale*big,flip,sway});};
      const prop=(name,scale=1,{width=.45,dx=cx,dz=cz,...more}={})=>{if(width)into.shadow(dx,y+.02,dz,width);into.stand(at(name),dx,y,dz,{scale,...more});};
      const tufts=(name,count,scale,sway)=>{
        for(let i=0;i<count;i++)into.stand(at(name),x+.15+hash(x,z,50+i)*.7,y,z+.15+hash(x,z,60+i)*.7,{scale:scale*(.8+hash(x,z,70+i)*.4),flip:hash(x,z,80+i)<.5,sway});
      };
      switch(kind){
        case 'pine':item.low?tree('pine',.68,.5):item.big?tree('pineclump',.9,1.5,.2):tree('pine',1.08,.75);break;
        case 'oak':item.low?tree('oak',.66,.5):item.big?tree('biggreen',.95,1.1,.3):tree('oak',1.05,.75);break;
        case 'blossom':item.big?tree('bigpink',.9,1.1,.3):tree('blossom',.95,.7);break;
        case 'deadtree':tree('dead',.95,.55,.12);break;
        case 'willow':into.shadow(x+.5,y+.02,z+.6,1.3);into.stand(at('willow'),x+.5,y,z+.6,{scale:1.7,sway:.6});break;
        case 'bush':prop('bush',1.1*big,{sway:.3,flip});break;
        case 'fern':prop('fern',.85*big,{width:0,sway:.6,flip});break;
        case 'tuft':tufts('tuft',winter?1:2,.55,.9);break;
        case 'flowers':{
          if(winter)break;
          const flower=['whiteflower','redflower','sunflower'][Math.floor(soft(x,z,4,9)*2.99)];
          tufts(flower,3,.5,.8);break;
        }
        case 'tallgrass':tufts('tallgrass',3,.75,1);break;
        // Cut and gone by winter, but for the odd dry tuft.
        case 'wheat':if(winter)tufts('tuft',1,.4,.3);else tufts('wheat',3,.8,1);break;
        case 'reeds':tufts('reeds',2,.9,1);break;
        case 'lily':{
          if(winter)break;
          for(let i=0;i<2+Math.floor(r*2);i++){
            const px=x+.2+hash(x,z,90+i)*.6,pz=z+.2+hash(x,z,95+i)*.6;
            into.lie({uv:at('bush').uv,w:16,h:16},px,-.015,pz,{scale:.36+hash(x,z,97+i)*.18,turn:hash(x,z,98+i)*6});
            if(i===0&&s<.5)into.stand(at('whiteflower'),px,-.02,pz,{scale:.36});
          }
          break;
        }
        case 'boulder':prop('boulder',.85*big,{width:.65,flip});break;
        case 'rock':prop('boulder',.45*big,{width:.3,flip});break;
        case 'snowrock':prop('snowrock',.95*big,{flip});break;
        case 'stump':prop('stump',.6,{width:.4,flip});break;
        case 'log':prop('log',1,{width:.5,flip});break;
        case 'whitestone':prop('whitestone',.9,{width:.35});break;
        case 'beehive':prop('beehive',1,{width:.4});break;
        // What a find changes shows as it does for a bush: the apples go, the heap becomes a snowman.
        case 'appletree':case 'snowpile':{
          const tree=kind==='appletree';
          const full=loose(tree?'appletree':'snowpile',x+.5,y,z+.6,{scale:tree?1.05:1.35,sway:tree?.3:0});
          const bare=loose(tree?'oak':'snowman',x+.5,y,z+.6,{scale:tree?1.05:1.15,sway:tree?.3:0});
          bare.visible=false;
          into.shadow(x+.5,y+.02,z+.6,tree?.75:.5);
          const entry={full,bare,x:x+.5,y,z:z+.6};
          forage.set(item.id,entry);bushes.push(item.id);shown(item.id,entry);break;
        }
        case 'garden':
          into.lie({uv:at('stump').uv,w:16,h:16},x+.5,.014,z+.5,{scale:1.05});
          tufts(r<.5?'herbs':'tuft',3,.55,.7);break;
        case 'mushrooms':case 'herbs':case 'berries':case 'moonberries':{
          const bush=kind==='berries'||kind==='moonberries';
          const full=loose(kind,cx,y,cz,{scale:bush?1.15:.8,sway:kind==='mushrooms'?0:.4});
          const bare=bush?loose('pickedbush',cx,y,cz,{scale:1.15,sway:.4}):null;
          if(bare)bare.visible=false;
          into.shadow(cx,y+.02,cz,.45);
          const entry={full,bare,x:cx,y,z:cz};
          forage.set(item.id,entry);bushes.push(item.id);shown(item.id,entry);break;
        }
        case 'signpost':prop('signpost',1,{width:.4});break;
        case 'well':prop('well',1.15,{width:.8,dx:x+.5,dz:z+.6});break;
        case 'lantern':prop('lantern',1,{width:.25});break;
        case 'shack':into.shadow(x+1.5,.02,z+1.7,2.1);into.stand(at('shack'),x+1.5,y,z+1.75,{scale:.95,dot:17});break;
        case 'hut':into.shadow(x+.5,.02,z+.8,1.6);into.stand(at('domehut'),x+.5,y,z+.95,{scale:1,dot:17});break;
        case 'tent':{
          const wide=item.wide===2,px=wide?x+1:x+.5;
          into.shadow(px,y+.02,z+.7,wide?1.3:.85);into.stand(at(hash(x,z,44)<.5?'hidetent':'strawhut'),px,y,z+.85,{scale:wide?.92:.62,flip});break;
        }
        case 'watchtower':into.shadow(cx,y+.02,z+.6,1.3);into.stand(at('watchtower'),x+.5,y,z+.7,{scale:1,dot:17});break;
        case 'ruin':into.shadow(x+.5,.02,z+.7,1.8);into.stand(at('ruin'),x+.5,y,z+.8,{scale:1.15});
          into.stand(at('ruinwall'),x-.9,y,z+.7,{scale:.75});break;
        case 'rubble':prop('rubble',1,{width:.4,flip});break;
        case 'statue':prop('statue',.72,{width:.55,dx:x+.5,dz:z+.6});break;
        case 'palisade':into.stand(at('palisade'),x+.5,y,z+.5,{scale:1.4});into.shadow(x+.5,y+.02,z+.55,.6);break;
        case 'netrack':prop('netrack',.8,{width:.6});break;
        case 'drying':prop('drying',.8,{width:.6});break;
        case 'net':into.lie({uv:at('roundstone').uv,w:16,h:16},x+.5,.016,z+.5,{scale:.95});break;
        case 'crate':prop('crate',.85,{flip});break;
        case 'barrel':prop('barrel',.85,{width:.35});break;
        case 'cauldron':prop('cauldron',.9);break;
        case 'campfire':
          for(let i=0;i<9;i++){const a=i/9*Math.PI*2;into.stand(at('boulder'),x+.5+Math.cos(a)*.4,y,z+.5+Math.sin(a)*.4,{scale:.14});}
          break;
        case 'menhir':prop('menhir',1.15*big,{width:.5,flip});break;
        case 'altar':into.lie({uv:at('roundstone').uv,w:16,h:16},x+.5,.02,z+.5,{scale:1.5});break;
        case 'cave':
          // A hump of boulders with a black mouth in it.
          for(const [dx,dz,scale] of [[-1.3,.1,1],[1.4,0,1.15],[-.5,-.7,1.3],[.7,-.8,1.2],[.1,-1.2,1.5]])into.stand(at('boulder'),x+.5+dx,y,z+.7+dz,{scale,flip:dx>0});
          into.stand(at('cave'),x+.5,y,z+.98,{scale:1.5});into.shadow(x+.5,.02,z+.9,2.4);break;
        case 'bones':into.lie({uv:at('bones').uv,w:16,h:10},x+.5,.016,z+.5,{scale:.85,turn:r*6});break;
        case 'cairn':prop('cairn',1.1,{width:.5});break;
        case 'flag':{
          const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.1,1.1*TALL).translate(0,.55*TALL,0),flagSkin);
          mesh.position.set(x+.5,y,z+.5);group.add(mesh);flags.push(mesh);break;
        }
      }
    }
  }

  function drop(area){
    const {group,lifted,bushes}=live.get(area);
    live.delete(area);
    // Skins are shared with the pieces still standing: only the shapes go.
    group.traverse(node=>node.geometry?.dispose());
    group.removeFromParent();
    for(const mesh of lifted){const i=raised.indexOf(mesh);if(i>=0)raised.splice(i,1);}
    for(const id of bushes)forage.delete(id);
  }

  /** Put up what is within `reach` squares of the eye's ground, nearest first, and let go of what is far. */
  let started=false;
  function stream(target,reach){
    if(!target)return false;
    const wanted=[];
    let changed=false;
    for(let area=0;area<groups.length;area++){
      const x=(area%across)*size,z=Math.floor(area/across)*size;
      const far=Math.hypot(Math.max(x-target.x,0,target.x-x-size),Math.max(z-target.z,0,target.z-z-size));
      if(far<=reach){if(!live.has(area))wanted.push({area,far});}
      else if(far>reach+size*1.5&&live.has(area)){drop(area);changed=true;}
    }
    const until=performance.now()+(started?BUDGET:Infinity);
    for(const {area} of wanted.sort((a,b)=>a.far-b.far)){
      build(area);changed=true;
      if(performance.now()>=until)break;
    }
    started=true;
    return changed;
  }

  // ---------- the whole country, roughly ----------
  // A flat picture of every square under it all, so ground not yet built is never a hole.
  {
    const canvas=document.createElement('canvas');canvas.width=cols;canvas.height=rows;
    const c=canvas.getContext('2d');
    const green=new Set(country.scenery.filter(({kind})=>['pine','oak','blossom','deadtree','willow'].includes(kind)).map(({x,z})=>key(x,z)));
    for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
      const id=key(x,z),[r,g,b]=wash(x,z);
      const open=season==='autumn'?[124,116,52]:[96,140,66];
      c.fillStyle=sets.pit.has(id)?'#0b0a10':sets.ice.has(id)?'#a9cbe4':country.molten&&(sets.water.has(id)||sets.shallow.has(id))?'#d2561a':
        rock(x,z)?biome.rockTone??(z<5||winter?'#c4d0e4':'#77756a'):biome.groundTone&&!sets.built.has(id)&&!sets.water.has(id)&&!sets.shallow.has(id)?biome.groundTone:sets.built.has(id)?winter?'#c3b0ae':'#9a4a36':sets.water.has(id)?'#2f5f8c':sets.shallow.has(id)?winter?'#a9c3da':'#4d86a8':
        sets.cobble.has(id)?winter?'#c3c3c8':'#a89c85':sets.path.has(id)?winter?'#a39a94':'#94744c':sets.field.has(id)?winter?'#c9d2e2':'#b39a52':
        green.has(id)?winter?'#8ea0b0':season==='autumn'?'#8a5a2c':'#3f6436':
        winter?'rgb('+Math.round(213*r)+','+Math.round(222*g)+','+Math.round(236*b)+')':'rgb('+Math.round(open[0]*r)+','+Math.round(open[1]*g)+','+Math.round(open[2]*b)+')';
      c.fillRect(x,z,1,1);
    }
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
    const sheet_=new THREE.Mesh(new THREE.PlaneGeometry(cols,rows).rotateX(-Math.PI/2),new THREE.MeshLambertMaterial({map}));
    sheet_.position.set(cols/2,-.8,rows/2);world.add(sheet_);
  }

  // ---------- what stands on it ----------
  // ---------- boats, lying on the water ----------
  const boatTexture=new THREE.CanvasTexture(wildsSheet('boat'));
  boatTexture.colorSpace=THREE.SRGBColorSpace;boatTexture.magFilter=boatTexture.minFilter=THREE.NearestFilter;boatTexture.generateMipmaps=false;
  const boatSkin=new THREE.MeshLambertMaterial({map:boatTexture,alphaTest:.5,side:THREE.DoubleSide});
  const wood=new THREE.MeshLambertMaterial({color:0x8a5530});
  for(const boat of boats){
    const hull=new THREE.Group();hull.position.set(boat.x,.06,boat.z);
    // Drawn from above with its bow to one side; turned to lie north and south beside the dock.
    const top=new THREE.Mesh(new THREE.PlaneGeometry(2.4,.96).rotateX(-Math.PI/2),boatSkin);
    top.position.y=.1;top.rotation.y=Math.PI/2;
    const keel=new THREE.Mesh(new THREE.BoxGeometry(.66,.16,1.7),wood);keel.position.y=.01;
    hull.add(keel,top);
    // Oars, shipped until somebody is aboard.
    boat.oars=[-1,1].map(side=>{
      const pivot=new THREE.Group();pivot.position.set(side*.42,.17,0);
      const shaft=new THREE.Mesh(new THREE.BoxGeometry(.72,.035,.05),wood),blade=new THREE.Mesh(new THREE.BoxGeometry(.24,.03,.14),wood);
      shaft.position.x=side*.3;blade.position.x=side*.74;pivot.add(shaft,blade);pivot.visible=false;hull.add(pivot);
      return {pivot,side};
    });
    // Out on the whole lake now, so it belongs to no one corner of the vale.
    world.add(hull);Object.assign(boat,{hull,yaw:0,stroke:0,moving:0,mx:boat.x,mz:boat.z});
  }
  let fleet=[],where=()=>null;
  const SEATS=[[0],[.55,-.55],[.85,0,-.85],[1.05,.35,-.35,-1.05]];
  // What a rowed boat leaves behind it.
  const foam=new THREE.MeshBasicMaterial({color:0xdff2ff,transparent:true,depthWrite:false,opacity:.55});
  const wake=Array.from({length:18},()=>{const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.34,.07).rotateX(-Math.PI/2),foam.clone());mesh.visible=false;world.add(mesh);return {mesh,age:9};});
  let wakeNext=0,wakeDue=0;

  // ---------- the falls ----------
  if(country.falls){
    const {x,z,tall}=country.falls,group=groups[areaAt(x,z+1)];
    const strip=(name,frames)=>{
      const texture=new THREE.CanvasTexture(wildsSheet(name));
      texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(1/frames,1);
      return texture;
    };
    const face=z+1.32;
    const sheetOf=(name,frames,height,y,width,lift=0)=>{
      for(let i=0;i<width;i++){
        const texture=strip(name,frames);
        const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1,height),new THREE.MeshLambertMaterial({map:texture,emissive:0x1a3040,side:THREE.DoubleSide}));
        mesh.position.set(x-width/2+i+.5,y,face+lift);group.add(mesh);flows.push({texture,frames,offset:i*2,speed:name==='fallfoot'?6:9});
      }
    };
    for(let row=0;row<Math.ceil(tall)-1;row++)sheetOf('fallmid',5,1,row+.55,3);
    sheetOf('falltop',5,1,tall-.4,3,.02);
    sheetOf('fallfoot',3,.9,.32,4,.08);
    fires.push({area:areaAt(x,z+1),x,y:.1,z:face+.5,spray:true});
  }

  // ---------- beyond the edge: the country goes on ----------
  const beyond=new THREE.Group(),peaks=new THREE.Group();world.add(beyond);
  {
    const around=patch(),parts={grass:[],cliff:[],stone:[],snow:[]};
    const mass=(x0,z0,x1,z1,[r,g,b])=>parts.grass.push(tint(worldUV(new THREE.BoxGeometry(x1-x0,.2,z1-z0).translate((x0+x1)/2,-.1,(z0+z1)/2)),r,g,b));
    // Underground there is only more rock: high behind, low in front so it never hides the floor.
    const solid=(x0,z0,x1,z1,h)=>parts.cliff.push(tint(worldUV(new THREE.BoxGeometry(x1-x0,h,z1-z0).translate((x0+x1)/2,h/2-.1,(z0+z1)/2),3),.4));
    if(under){
      solid(-APRON,-APRON,0,rows+APRON,2.1);solid(0,-APRON,cols,0,2.1);
      solid(cols,-APRON,cols+APRON,rows+APRON,.7);solid(0,rows,cols,rows+APRON,.7);
    }else{
      mass(-APRON,-APRON,0,rows+APRON,[.8,.86,.9]);mass(cols,-APRON,cols+APRON,rows+APRON,[.95,.93,.85]);
      mass(0,rows,cols,rows+APRON,[.9,.9,.88]);mass(0,-APRON,cols,0,[.8,.86,.9]);
    }
    for(let z=-APRON+1;!under&&z<rows+APRON;z+=2)for(let x=-APRON+1;x<cols+APRON;x+=2){
      if(x>=0&&x<cols&&z>=0&&z<rows||z<-1||hash(x,z,71)<.12)continue;
      const px=x+hash(x,z,72)*1.2,pz=z+hash(x,z,73)*1.2;
      if(px>-.6&&px<cols+.6&&pz>-.6&&pz<rows+.6)continue;
      // Low in front, so they never stand between the eye and the vale.
      const front=x>=cols||z>=rows;
      around.stand(at(!verdant?'dead':hash(x,z,74)<.75?'pine':'oak'),px,0,pz,{scale:(front?.66:1)+hash(x,z,75)*(front?.2:.35),flip:hash(x,z,76)<.5,sway:.2});
    }
    // The hills beyond the north rim, higher behind the mountain.
    for(let z=-9;!under&&z<0;z+=1)for(let x=-APRON;x<cols+APRON;x+=1){
      const h=1.6+soft(x,z,5,81)*2.6+Math.max(0,(34-x)/34)*3.4-z*.28;
      const [x0,z0]=corner(x,z),[x1,z1]=corner(x+1,z+1),top=verdant&&h>4.6?'snow':'stone';
      parts[top].push(tint(worldUV(new THREE.BoxGeometry(x1-x0,.2,z1-z0).translate((x0+x1)/2,h-.1,(z0+z1)/2),3),.9+hash(x,z,82)*.2));
      const front=new THREE.PlaneGeometry(x1-x0,h).translate((x0+x1)/2,h/2,z1);
      parts.cliff.push(tint(worldUV(front,3),.8+hash(x,z,83)*.2));
      const side=new THREE.PlaneGeometry(z1-z0,h).rotateY(Math.PI/2).translate(x1,h/2,(z0+z1)/2);
      parts.cliff.push(tint(worldUV(side,3),.7+hash(x,z,84)*.2));
    }
    for(const [name,geometries] of Object.entries(parts))if(geometries.length){
      const mesh=new THREE.Mesh(mergeGeometries(geometries.map(geometry=>geometry.index?geometry.toNonIndexed():geometry)),ground[name]);
      mesh.receiveShadow=true;beyond.add(mesh);
      for(const geometry of geometries)geometry.dispose();
    }
    around.bake(beyond,billboard,lying,shade);
    // The Greyback proper, and its shoulders, standing far off behind the corner of the vale. Seen only
    // through someone's eyes: from above they would sit on top of the board.
    peaks.visible=false;beyond.add(peaks);
    const rock_=new THREE.MeshLambertMaterial({color:0x6d7392,flatShading:true}),snow=new THREE.MeshLambertMaterial({color:0xe9eefc,flatShading:true});
    const jagged=(radius,height,sides,rings,seed,from=0)=>{
      const geometry=new THREE.ConeGeometry(radius,height,sides,rings,true),position=geometry.attributes.position;
      for(let i=0;i<position.count;i++){
        const px=position.getX(i),py=position.getY(i),pz=position.getZ(i),low=(py+height/2)/height;
        if(low>.98)continue;
        const push=1+(hash(Math.round(px*3),Math.round(pz*3),seed+Math.round(py))-.5)*(from?.12:.42);
        position.setXYZ(i,px*push,py+(hash(Math.round(pz*3),Math.round(px*3),seed+1)-.5)*(from?1.1:.9),pz*push);
      }
      geometry.computeVertexNormals();
      return geometry;
    };
    for(const [x,z,radius,height,seed] of [[-9,-7,15,28,91],[10,-15,12,17,95],[-16,11,11,14,99],
      [52,-18,14,20,103],[96,-22,20,30,107],[132,-16,13,19,111],[176,-24,22,33,115],[216,-8,15,22,119]]){
      const body=new THREE.Mesh(jagged(radius,height,11,6,seed),rock_);body.position.set(x,height/2-.6,z);
      const top=height*.36,hat=new THREE.Mesh(jagged(radius*.37,top,11,3,seed,1),snow);hat.position.set(x,height-top/2-.55,z);
      peaks.add(body);if(verdant)peaks.add(hat);
    }
  }

  // ---------- animals ----------
  const skins=new Map();
  const skin=name=>{
    if(!skins.has(name)){
      const [w,h]=spriteSize(name),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      drawSprite(canvas.getContext('2d'),name,0,0);
      const map=new THREE.CanvasTexture(canvas);
      map.colorSpace=THREE.SRGBColorSpace;map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
      skins.set(name,{map,w,h});
    }
    return skins.get(name);
  };
  const quad=()=>{
    const geometry=new THREE.PlaneGeometry(1,1).translate(0,.5,0),normal=geometry.attributes.normal;
    for(let i=0;i<normal.count;i++)normal.setXYZ(i,0,1,0);
    return geometry;
  };
  const DRAWN_AT={deer:17,rabbit:21,fox:19,duck:20,heron:18,frog:28,raccoon:21,cub:19,cat:34,dog:28,chickenwhite:23,chickenbrown:23};
  const dryLand=(x,z)=>{
    const u=Math.floor(x),v=Math.floor(z);
    return u>=0&&v>=0&&u<cols&&v<rows&&!rock(u,v)&&!wet(u,v);
  };
  const animals=[];
  country.wildlife.forEach((herd,h)=>{
    // Frogs sleep the winter through.
    if(winter&&herd.kind==='frog')return;
    for(let i=0;i<herd.n;i++){
      const kind=herd.kind==='chicken'?i%2?'chickenbrown':'chickenwhite':herd.kind;
      const home={x:herd.x+.5,z:herd.z+.5};
      const spot={x:home.x+(hash(h,i,101)-.5)*herd.range,z:home.z+(hash(h,i,102)-.5)*herd.range};
      const mesh=new THREE.Mesh(quad(),new THREE.MeshLambertMaterial({map:skin(kind+'0').map,alphaTest:.5,side:THREE.DoubleSide}));
      groups[areaAt(herd.x,herd.z)].add(mesh);
      animals.push({herd:h,n:i,held:0,area:areaAt(herd.x,herd.z),kind,mesh,home,range:herd.range,swims:Boolean(herd.swims),...spot,to:null,wait:hash(h,i,103)*4,face:1,clock:hash(h,i,104)*3});
    }
  });
  // Fuss made of them: they come to the hand, hearts go up, and a dog tags along for a while.
  const hearts=[];
  let bait=new Set();
  const seen=animal=>live.has(animal.area)&&animal.mesh.visible&&animal.mesh.parent?.visible;
  const told=animal=>({herd:animal.herd,n:animal.n,kind:animal.kind,x:animal.x,z:animal.z,y:animal.mesh.position.y,held:animal.held>0});
  function pet(herd,n,from,gap=.75){
    const animal=animals.find(entry=>entry.herd===herd&&entry.n===n);
    if(!animal)return false;
    const at=from();
    if(!at)return false;
    // Another player's copy of it may be anywhere in its patch: bring it to whoever has a hand out.
    const dx=animal.x-at.x,dz=animal.z-at.z,long=Math.hypot(dx,dz)||1;
    if(long>3)Object.assign(animal,{x:at.x+dx/long*gap,z:at.z+dz/long*gap,to:null});
    else if(Math.abs(long-gap)>.25&&!animal.swims){
      const to={x:at.x+dx/long*gap,z:at.z+dz/long*gap};
      animal.to=fits(animal,to.x,to.z)?{...to,speed:2.4}:null;
    }else animal.to=null;
    animal.held=4;animal.heading={x:-dx/long,z:-dz/long};
    animal.tag=kindOf(animal.kind)==='dog'?{from,left:30}:null;
    for(let i=0;i<3;i++){
      const mesh=new THREE.Mesh(quad(),new THREE.MeshBasicMaterial({map:skin('heart').map,alphaTest:.3,transparent:true,side:THREE.DoubleSide}));
      mesh.visible=false;world.add(mesh);
      hearts.push({mesh,animal,age:-i*.28,drift:(i-1)*.16});
    }
    return true;
  }
  function tickHearts(dt,facing){
    for(let i=hearts.length-1;i>=0;i--){
      const heart=hearts[i];
      heart.age+=dt;
      const u=heart.age/1.3,{animal,mesh}=heart;
      if(u>=1){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();hearts.splice(i,1);continue;}
      mesh.visible=u>0;
      if(u<=0)continue;
      mesh.position.set(animal.x+heart.drift+Math.sin(u*6+i)*.05,animal.mesh.position.y+.55+u*.7,animal.z);
      mesh.rotation.y=facing(mesh.position);
      mesh.scale.set(.17,.155,1);mesh.material.opacity=u<.7?1:(1-u)/.3;
    }
  }
  /** Where an animal may go: swimmers on water, the rest on dry ground. */
  const fits=(animal,x,z)=>animal.swims?sets.water.has(key(Math.floor(x),Math.floor(z)))||sets.shallow.has(key(Math.floor(x),Math.floor(z)))
    :animal.kind==='heron'||animal.kind==='frog'?dryLand(x,z)||sets.shallow.has(key(Math.floor(x),Math.floor(z))):dryLand(x,z);
  // A fish now and then leaps clear of the lake.
  const fish=new THREE.Mesh(quad(),new THREE.MeshLambertMaterial({map:skin('fishwhite0').map,alphaTest:.5,side:THREE.DoubleSide}));
  const splash=new THREE.Mesh(new THREE.RingGeometry(.16,.24,12).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:0xcfeaff,transparent:true,depthWrite:false}));
  fish.visible=splash.visible=false;world.add(fish,splash);
  const open=country.water.map(id=>id.split(':').map(Number));
  let leap=null,nextLeap=2;

  // ---------- small things in the air ----------
  const motes=(count,colour,size)=>{
    const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));
    const points=new THREE.Points(geometry,new THREE.PointsMaterial({color:colour,size,sizeAttenuation:false,transparent:true,depthWrite:false}));
    points.frustumCulled=false;world.add(points);
    return points;
  };
  const fireflies=motes(90,0xd8ff7a,3),butterflies=motes(36,0xfff2a8,3),smoke=motes(60,0xb8bcc4,4);
  butterflies.material.vertexColors=false;
  const weather=layWeather(biome.weather!==undefined?biome.weather:WEATHER[season]);
  if(weather)world.add(weather.points);

  // ---------- the fishing floats of whoever has a line out ----------
  const floats=new THREE.Group();world.add(floats);
  const red=new THREE.MeshBasicMaterial({color:0xd6323c}),white=new THREE.MeshBasicMaterial({color:0xf4f1ea}),twine=new THREE.LineBasicMaterial({color:0xf4f1ea,transparent:true,opacity:.7});
  let lines=[];

  // ---------- this player's own rod ----------
  const tackle=new THREE.Group();tackle.visible=false;world.add(tackle);
  const stick=new THREE.Mesh(new THREE.CylinderGeometry(.028,.05,1,5).translate(0,.5,0),new THREE.MeshBasicMaterial({color:0x8a5530}));
  const cord=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(17*3),3)),twine);
  cord.frustumCulled=false;
  const bob=new THREE.Group(),cap=new THREE.Mesh(new THREE.SphereGeometry(.15,8,6),red),base=new THREE.Mesh(new THREE.SphereGeometry(.125,8,6),white);
  cap.position.y=.085;bob.add(cap,base);
  const ripple=new THREE.Mesh(new THREE.RingGeometry(.17,.23,18).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xe8f6ff,transparent:true,depthWrite:false}));
  /** A small picture that always faces the eye and is never hidden. */
  const card=(width,height,w,h)=>{
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,depthTest:false,depthWrite:false,fog:false}));
    sprite.scale.set(w,h,1);sprite.renderOrder=8;sprite.center.set(.5,0);
    return {sprite,map,ink:canvas.getContext('2d')};
  };
  const shout=card(12,20,.36,.6);
  {
    const c=shout.ink;c.fillStyle='#1a0a0a';c.fillRect(1,0,10,13);c.fillRect(1,13,10,7);
    c.fillStyle='#ffd75e';c.fillRect(3,2,6,9);c.fillRect(4,11,4,1);c.fillRect(3,14,6,4);
  }
  const leaper=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({alphaTest:.5,side:THREE.DoubleSide,transparent:true}));
  // Fish seen from above: a dark body and a tail, with a pale edge so it shows on black night water too.
  const silhouette=document.createElement('canvas');silhouette.width=24;silhouette.height=12;
  {
    const c=silhouette.getContext('2d'),body=(grow,fill)=>{
      c.fillStyle=fill;
      c.beginPath();c.ellipse(14,6,8.4+grow,3.6+grow,0,0,Math.PI*2);c.fill();
      c.beginPath();c.moveTo(8,6);c.lineTo(1-grow,1.6-grow);c.lineTo(3-grow,6);c.lineTo(1-grow,10.4+grow);c.closePath();c.fill();
    };
    body(1.1,'rgba(196,232,255,.34)');body(0,'rgba(6,14,26,.96)');
  }
  const shadeMap=new THREE.CanvasTexture(silhouette);shadeMap.magFilter=shadeMap.minFilter=THREE.NearestFilter;shadeMap.generateMipmaps=false;shadeMap.colorSpace=THREE.SRGBColorSpace;
  const shadePaint=new THREE.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false,opacity:.86});
  const flat=new THREE.PlaneGeometry(1,.5).rotateX(-Math.PI/2);
  // The water is painted late: anything lying on it has to be painted later still.
  ripple.renderOrder=2;
  const swimmers=Array.from({length:8},()=>{const mesh=new THREE.Mesh(flat,shadePaint);mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=2;return mesh;});
  // Water thrown up by the float, a fish taking it, or a run.
  const drops=Array.from({length:14},()=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(.06,.06,.06),new THREE.MeshBasicMaterial({color:0xdff1ff}));
    mesh.visible=false;return {mesh,vx:0,vy:0,vz:0};
  });
  let splashed=0;
  tackle.add(stick,cord,bob,ripple,shout.sprite,leaper,...swimmers,...drops.map(drop=>drop.mesh));
  let rod=null;
  const UP=new THREE.Vector3(0,1,0),hand=new THREE.Vector3(),tip=new THREE.Vector3(),mark=new THREE.Vector3(),way=new THREE.Vector3();
  function drawShadows(t){
    swimmers.forEach((mesh,i)=>{
      const fish=rod.shadows?.[i];
      mesh.visible=Boolean(fish);
      if(!fish)return;
      const size=.55+fish.size*1.15;
      mesh.position.set(fish.x,.006,fish.z);
      mesh.rotation.y=-fish.heading+Math.sin(t*(fish.quick?22:6)+i*2)*.16;
      mesh.scale.set(size,1,size);
    });
  }
  function spray(at,many){
    for(const drop of drops.slice(0,many)){
      const turn=Math.random()*Math.PI*2,out=.3+Math.random()*.7;
      drop.mesh.visible=true;drop.mesh.position.set(at.x,.05,at.z);
      drop.vx=Math.cos(turn)*out;drop.vz=Math.sin(turn)*out;drop.vy=1.1+Math.random()*1.3;
    }
  }
  function drawRod(dt,t,facing,first){
    const at=rod&&where(rod.actorId);
    tackle.visible=Boolean(at);
    // The room knows of your float too; your own rod already draws it.
    for(const child of floats.children)child.visible=!at||child.userData.actorId!==rod.actorId;
    if(!at){splashed=0;return;}
    drawShadows(t);
    // Through the angler's own eyes the rod is drawn in hand, over the view (rod-hand.mjs).
    stick.visible=!first;bob.scale.setScalar(first?.55:1);
    const tx=rod.spot.x+.5,tz=rod.spot.y+.5,dx=tx-at.x,dz=tz-at.z,long=Math.hypot(dx,dz)||1,ux=dx/long,uz=dz/long;
    const fight=rod.state==='fight',out=rod.state!=='idle';
    hand.set(at.x+ux*.22,at.y+.62,at.z+uz*.22);
    tip.set(at.x+ux*(.95+(fight?Math.sin(t*13)*rod.strain*.08:0)),at.y+1.55-(fight?rod.strain*.45:rod.state==='bite'?.2:0),at.z+uz*.95);
    way.copy(tip).sub(hand);stick.position.copy(hand);stick.scale.y=way.length();stick.quaternion.setFromUnitVectors(UP,way.normalize());
    // Where the float is.
    let y=.02+Math.sin(t*2.1)*.012;
    mark.set(tx,0,tz);
    if(rod.state==='flying'){mark.lerpVectors(tip,mark.set(tx,0,tz),rod.t);y=tip.y*(1-rod.t)+Math.sin(rod.t*Math.PI)*1.3;}
    else if(rod.state==='bite')y=-.05+Math.abs(Math.sin(t*12))*.1;
    else if(fight){
      // It comes in as line is won, darting from side to side when it runs.
      // Not so close, seen from the bank, that it goes under the angler's feet and out of sight.
      const pull=rod.line*(first?.3:.7),swing=Math.sin(t*(rod.run?9:3))*(rod.run?.55:.14);
      mark.set(tx-ux*long*pull-uz*swing,0,tz-uz*long*pull+ux*swing);y=.01+Math.sin(t*9)*.03;
    }else y-=rod.dip>0?.09:0;
    mark.y=y;
    bob.visible=out&&rod.state!=='landed';bob.position.copy(mark);
    cord.visible=bob.visible&&!first;
    // The fish on the hook thrashes about under the float.
    if(rod.hooked){
      const mesh=swimmers[swimmers.length-1],size=.55+rod.hooked.size*1.15;
      mesh.visible=true;mesh.position.set(mark.x-ux*.3,.006,mark.z-uz*.3);
      mesh.rotation.y=-Math.atan2(uz,ux)+Math.sin(t*(rod.run?19:8))*(rod.run?.7:.3);mesh.scale.set(size,1,size);
    }
    if(rod.splash!==splashed){splashed=rod.splash;spray(mark,rod.state==='fight'?14:9);}
    for(const drop of drops)if(drop.mesh.visible){
      drop.vy-=dt*7;drop.mesh.position.x+=drop.vx*dt;drop.mesh.position.y+=drop.vy*dt;drop.mesh.position.z+=drop.vz*dt;
      if(drop.mesh.position.y<0)drop.mesh.visible=false;
    }
    if(out){
      const position=cord.geometry.attributes.position,sag=fight?.02:rod.state==='flying'?-.1:.45;
      for(let i=0;i<17;i++){
        const u=i/16;
        position.setXYZ(i,tip.x+(mark.x-tip.x)*u,Math.max(0,tip.y+(mark.y+.08-tip.y)*u-Math.sin(u*Math.PI)*sag),tip.z+(mark.z-tip.z)*u);
      }
      position.needsUpdate=true;
    }
    const ring=out&&rod.state!=='flying'&&rod.state!=='landed';
    ripple.visible=ring;
    if(ring){
      const busy=fight||rod.state==='bite'||rod.dip>0,u=(t*(busy?2.6:.6))%1;
      ripple.position.set(mark.x,.008,mark.z);ripple.scale.setScalar((first?.55:.7)+u*(busy?2.6:1.5));ripple.material.opacity=.85*(1-u);
    }
    shout.sprite.visible=rod.state==='bite'&&!first;
    shout.sprite.position.set(mark.x,.42+Math.abs(Math.sin(t*9))*.14,mark.z);
    // What was caught, leaping up out of the water into your hands.
    leaper.visible=Boolean(rod.leap)&&!first;
    if(rod.leap){
      const u=Math.min(1,rod.leap.age/.9),kind={perch:'fishyellow',carp:'fishyellow',trout:'fishred',char:'fishred',crayfish:'fishred'}[rod.leap.id]??'fishwhite';
      const {map,w,h}=skin(kind+'0');
      if(leaper.material.map!==map){leaper.material.map=map;leaper.material.needsUpdate=true;}
      const from=1-u;
      leaper.position.set(at.x+(tx-at.x)*from*.7,.1+u*(at.y+.9)+Math.sin(u*Math.PI)*1.1,at.z+(tz-at.z)*from*.7);
      leaper.scale.set(w/13,h/13,1);leaper.rotation.set(0,facing(leaper.position),Math.sin(u*9)*.6);
    }
  }

  return {
    /** The boats as they stand with the room, and how to find where a rower is drawn just now. */
    setBoats(list,find){fleet=list;where=find;},
    /** Where in its boat somebody sits, or null when they are not in one. */
    seat(id){
      for(const state of fleet){
        const i=state.crew.indexOf(id);
        if(i<0)continue;
        const boat=boats.find(entry=>entry.id===state.id),along=SEATS[Math.min(4,state.crew.length)-1][i]??0;
        return boat&&{x:Math.sin(boat.yaw)*along,z:Math.cos(boat.yaw)*along,y:.16+boat.hull.position.y-.05};
      }
      return null;
    },
    /** This player's rod and line, or null to put them away. */
    setRod(next){rod=next;},
    /** Where this player's float is just now, or null when it is not out. */
    rodFloat:()=>tackle.visible&&bob.visible?bob.position:null,
    /** What is left on the bushes: ids already picked show bare. */
    setForage(picked){
      stripped=picked;
      for(const [id,bush] of forage)shown(id,bush);
    },
    /** Lines out on the water: {from:{x,z},to:{x,z},bite}. */
    setBait(squares){bait=squares;},
    pet,
    animalAt(herd,n){
      const animal=animals.find(entry=>entry.herd===herd&&entry.n===n);
      return animal&&seen(animal)?told(animal):null;
    },
    /** The animal a ray from the eye lands on, or null. */
    animalUnder(raycaster){
      const [hit]=raycaster.intersectObjects(animals.filter(seen).map(animal=>animal.mesh),false);
      const animal=hit&&animals.find(entry=>entry.mesh===hit.object);
      return animal?told(animal):null;
    },
    /** The nearest animal within `reach` squares of a square's middle, or null. */
    animalNear(x,z,reach){
      let best=null,near=reach;
      for(const animal of animals){
        if(!seen(animal))continue;
        const far=Math.hypot(animal.x-x-.5,animal.z-z-.5);
        if(far<=near){near=far;best=animal;}
      }
      return best&&told(best);
    },
    setLines(list){
      if(JSON.stringify(list)===JSON.stringify(lines))return;
      lines=list;
      for(const child of [...floats.children]){child.geometry.dispose();floats.remove(child);}
      for(const {from,to,bite,actorId} of list){
        const height=rise(from.x,from.z);
        const top=new THREE.Mesh(new THREE.SphereGeometry(.09,8,5),red),bottom=new THREE.Mesh(new THREE.SphereGeometry(.075,8,5),white);
        const float=new THREE.Group();float.position.set(to.x,.02,to.z);top.position.y=.07;float.add(top,bottom);
        const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(from.x,height+.85,from.z),
          new THREE.Vector3((from.x+to.x)/2,height+1.1,(from.z+to.z)/2),new THREE.Vector3(to.x,.12,to.z));
        const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(16)),twine);
        line.userData={actorId};floats.add(line);
        float.userData={bite,z:.02,actorId};
        // A group has no geometry of its own to let go of.
        float.geometry={dispose:()=>{top.geometry.dispose();bottom.geometry.dispose();}};
        floats.add(float);
      }
    },
    /** Who is standing where, so that trees in front of them thin out. */
    setOccupants(squares){
      const list=[...squares].slice(0,8);
      list.forEach((id,i)=>{const [x,z]=id.split(',').join(':').split(':').map(Number);uniforms.peek.value[i].set(x+.5,rise(x+.5,z+.5),z+.5);});
      uniforms.peeks.value=list.length;
    },
    /** Returns whether more of the country went up or came down, so shadows can be drawn afresh. */
    tick(dt,t,{azimuth,first,eye,still,sky,occupied=[],target,reach}){
      const clock=still?0:t%3600,daylight=sky?.daylight??1;
      const changed=stream(first?eye:target,reach);
      city.tick(daylight);
      if(!still)for(const {movers} of live.values())for(const mover of movers)mover.tick(clock);
      peaks.visible=first&&!under;
      uniforms.azimuth.value=azimuth;uniforms.firstPerson.value=first?1:0;uniforms.clock.value=clock;
      water.uniforms.clock.value=clock;water.uniforms.light.value=daylight;
      if(sky){
        water.uniforms.sheen.value.setHex(sky.horizon);
        water.uniforms.glow.value=Math.max(0,1-Math.abs(sky.sun.elevation)/.3);
      }
      const facing=at=>first&&eye?Math.atan2(eye.x-at.x,eye.z-at.z):azimuth;
      for(const {texture,frames,offset,speed} of flows)texture.offset.x=(Math.floor(clock*speed+offset)%frames)/frames;
      flagTexture.offset.x=(Math.floor(clock*6)%4)/4;
      for(const {flags} of live.values())for(const flag of flags)flag.rotation.y=facing(flag.position);
      wakeDue-=dt;
      for(const boat of boats)if(boat.hull){
        const state=fleet.find(entry=>entry.id===boat.id),crewed=Boolean(state?.crew.length);
        // A crewed boat goes where its first rower has got to; an empty one lies where it was left.
        const rower=crewed&&where(state.crew[0]);
        const x=rower?rower.x:(state?.x??boat.x-.5)+.5,z=rower?rower.z:(state?.z??boat.z-.5)+.5;
        const dx=x-boat.mx,dz=z-boat.mz,far=Math.hypot(dx,dz);
        boat.mx=x;boat.mz=z;
        const rowing=far>.002&&far<1.5;
        boat.moving=rowing?.25:Math.max(0,boat.moving-dt);
        const heading=rowing?Math.atan2(dx,dz):crewed||state&&(state.dx||state.dz!==1)?Math.atan2(state.dx,state.dz):0;
        // A boat looks much the same either way round: turn whichever way is shorter.
        let turn=heading-boat.yaw;turn=Math.atan2(Math.sin(turn),Math.cos(turn));
        boat.yaw+=far>=1.5?turn:turn*Math.min(1,dt*7);
        boat.hull.position.set(x,.05+Math.sin(clock*1.3+boat.phase)*.018,z);
        // Drawn up to take whoever is in it.
        boat.hull.scale.setScalar(crewed?1.3:1);
        boat.hull.rotation.set(0,boat.yaw,Math.sin(clock*.9+boat.phase)*(crewed?.02:.035),'YXZ');
        if(boat.moving)boat.stroke+=dt*5.5;
        for(const {pivot,side} of boat.oars){
          pivot.visible=crewed;
          pivot.rotation.set(0,boat.moving?Math.sin(boat.stroke)*.55*side:-.9*side,(boat.moving?-.16+Math.max(0,Math.cos(boat.stroke))*-.2:-.05)*side);
        }
        if(rowing&&wakeDue<=0&&!still){
          wakeDue=.09;
          for(const side of [-1,1]){
            const drop=wake[wakeNext=(wakeNext+1)%wake.length];
            drop.age=0;drop.mesh.visible=true;
            drop.mesh.position.set(x-Math.sin(boat.yaw)*1.15+Math.cos(boat.yaw)*.34*side,.012,z-Math.cos(boat.yaw)*1.15-Math.sin(boat.yaw)*.34*side);
            drop.mesh.rotation.y=boat.yaw+Math.PI/2-.35*side;
          }
        }
      }
      for(const drop of wake)if(drop.mesh.visible){
        drop.age+=dt;drop.mesh.scale.set(1+drop.age*1.6,1,1);drop.mesh.material.opacity=.6*(1-drop.age/1.1);
        if(drop.age>1.1)drop.mesh.visible=false;
      }
      drawRod(dt,t,facing,first);
      for(const float of floats.children)if(float.userData.bite!==undefined){
        const bite=float.userData.bite;
        float.position.y=bite?-.07+Math.abs(Math.sin(t*11))*.09:.02+Math.sin(t*2.1)*.012;
      }
      // Animals graze, wander, and make off when someone comes close.
      const feet=[...occupied].map(id=>id.split(/[,:]/).map(Number));
      for(const animal of animals){
        animal.mesh.visible=live.has(animal.area);
        if(!animal.mesh.visible||!animal.mesh.parent.visible)continue;
        animal.clock+=dt;
        if(animal.held>0)animal.held-=dt;
        // A dog that has been made a friend trots at its friend's heel until it loses interest.
        const tag=animal.held<=0&&animal.tag;
        if(tag){
          const at=tag.from(),far=at&&Math.hypot(at.x-animal.x,at.z-animal.z);
          if(!at||(tag.left-=dt)<=0||far>12)animal.tag=null;
          else if(far>1.6){
            const to={x:at.x+(animal.x-at.x)/far*1.1,z:at.z+(animal.z-at.z)/far*1.1};
            if(fits(animal,to.x,to.z))animal.to={...to,speed:3.6};
          }
        }
        const near=animal.held<=0&&!animal.tag&&feet.find(([x,z])=>Math.hypot(animal.x-x-.5,animal.z-z-.5)<shyness(animal.kind,bait.has(x+':'+z)));
        if(near&&!still){
          const dx=animal.x-near[0]-.5,dz=animal.z-near[1]-.5,long=Math.hypot(dx,dz)||1;
          for(const turn of [0,.8,-.8,1.6,-1.6]){
            const cos=Math.cos(turn),sin=Math.sin(turn);
            const to={x:animal.x+(dx*cos-dz*sin)/long*2.2,z:animal.z+(dx*sin+dz*cos)/long*2.2};
            if(fits(animal,to.x,to.z)){animal.to={...to,speed:animal.swims?2:3.4};animal.wait=0;break;}
          }
        }
        if(!animal.to&&!still&&animal.held<=0&&!animal.tag&&(animal.wait-=dt)<=0){
          const to={x:animal.home.x+(Math.random()-.5)*animal.range*1.6,z:animal.home.z+(Math.random()-.5)*animal.range*1.6};
          if(fits(animal,to.x,to.z))animal.to={...to,speed:animal.swims?.45:animal.kind==='frog'?1.6:.8};
          animal.wait=1.5+Math.random()*5;
        }
        let moving=false;
        if(animal.to&&!still){
          const dx=animal.to.x-animal.x,dz=animal.to.z-animal.z,long=Math.hypot(dx,dz),step=animal.to.speed*dt;
          if(long<=step){animal.x=animal.to.x;animal.z=animal.to.z;animal.to=null;}
          else{
            const nx=animal.x+dx/long*step,nz=animal.z+dz/long*step;
            if(!fits(animal,nx,nz))animal.to=null;
            else{
              animal.x=nx;animal.z=nz;moving=true;
              animal.heading={x:dx/long,z:dz/long};
            }
          }
        }
        const frame=moving?Math.floor(animal.clock*(animal.swims?2:6))%2:Math.floor(animal.clock*.45)%4===0?1:0;
        const {map,w,h}=skin(animal.kind+frame),dot=DRAWN_AT[animal.kind]??20;
        if(animal.mesh.material.map!==map)animal.mesh.material.map=map;
        const hop=moving&&(animal.kind==='rabbit'||animal.kind==='frog')?Math.abs(Math.sin(animal.clock*9))*.18:0;
        animal.mesh.position.set(animal.x,(animal.swims?-.1+Math.sin(clock*2+animal.home.x)*.015:rise(animal.x,animal.z))+hop,animal.z);
        const toward=facing(animal.mesh.position);
        animal.mesh.rotation.y=toward;
        // Which way it is headed belongs to the country, not the screen: read it against the view every
        // frame, so it still leads with its head as the board is turned or the eyes move round it.
        if(animal.heading){
          const across=animal.heading.x*Math.cos(toward)-animal.heading.z*Math.sin(toward);
          if(Math.abs(across)>.15)animal.face=across<0?-1:1;
        }
        // All of them are drawn looking right but the heron.
        animal.mesh.scale.set(w/dot*animal.face*(animal.kind==='heron'?-1:1),h/dot*TALL,1);
      }
      tickHearts(dt,facing);
      // A leaping fish.
      if(!still&&open.length){
        if(!leap&&(nextLeap-=dt)<=0){
          const [x,z]=open[Math.floor(Math.random()*open.length)];
          leap={x:x+.5,z:z+.5,age:0,kind:['fishwhite','fishred','fishyellow'][Math.floor(Math.random()*3)],way:Math.random()<.5?-1:1};
          nextLeap=1.5+Math.random()*4;
        }
        if(leap){
          leap.age+=dt;
          const u=leap.age/.8;
          fish.visible=u<1;
          if(fish.visible){
            fish.material.map=skin(leap.kind+'0').map;
            const toward=facing({x:leap.x,z:leap.z});
            fish.position.set(leap.x+(u-.5)*.9*leap.way*Math.cos(toward),Math.sin(u*Math.PI)*.85-.15,leap.z-(u-.5)*.9*leap.way*Math.sin(toward));
            // The fish are drawn looking left, so one crossing to the right is turned over.
            fish.scale.set(-.6*leap.way,.6,1);fish.rotation.set(0,facing(fish.position),(.5-u)*1.6*leap.way);
          }
          const ring=leap.age-.75;
          splash.visible=ring>0&&ring<.8;
          if(splash.visible){
            const toward=facing({x:leap.x,z:leap.z});
            splash.position.set(leap.x+.45*leap.way*Math.cos(toward),-.01,leap.z-.45*leap.way*Math.sin(toward));
            splash.scale.setScalar(.6+ring*3);splash.material.opacity=.8*(1-ring/.8);
          }
          if(leap.age>1.6)leap=null;
        }
      }
      // Fireflies after dark, over the water's edge and the glade; butterflies by day in the meadow.
      const wander=(points,count,homes,height,spread,speed,lift)=>{
        const position=points.geometry.attributes.position;
        for(let i=0;i<count;i++){
          const [hx,hz]=homes[i%homes.length],a=hash(i,1,111)*6.28+clock*speed*(hash(i,2,111)+.5);
          position.setXYZ(i,hx+Math.cos(a)*spread*(hash(i,3,111)+.2)+Math.sin(clock*.7+i)*.4,
            height+Math.sin(a*2.3+i)*lift,hz+Math.sin(a*1.3)*spread*(hash(i,4,111)+.2));
        }
        position.needsUpdate=true;
      };
      fireflies.visible=verdant&&daylight<.45&&!winter;butterflies.visible=verdant&&daylight>.55&&!still&&(season==='summer'||season==='spring');
      weather?.tick(clock,first?eye:target,daylight,!still,rise);
      if(fireflies.visible){
        fireflies.material.opacity=Math.min(1,(.45-daylight)*3)*(.6+.4*Math.sin(t*2.6));
        wander(fireflies,90,[[34,32],[11,35],[28,10],[45,30],[88,90],[92,126],[17,48],[104,100],[24,40],[58,111],[18,104],[110,106]],.6,2.6,.5,.35);
      }
      if(butterflies.visible)wander(butterflies,36,[[66,40],[62,44],[104,50],[168,131],[17,49],[174,136],[120,36],[96,68]],.7,3,.8,.3);
      // Smoke from the fires, spray at the foot of the falls.
      const position=smoke.geometry.attributes.position;
      for(let i=0;i<60;i++){
        const source=fires[i%fires.length];
        if(!source){position.setXYZ(i,0,-9,0);continue;}
        const u=((clock*(source.spray?.9:.32)+hash(i,5,112))%1);
        position.setXYZ(i,source.x+(hash(i,6,112)-.5)*(source.spray?3:.2)+Math.sin(u*5+i)*u*.35,
          source.y+(source.spray?Math.sin(u*Math.PI)*.8:.6+u*2.6),source.z+(hash(i,7,112)-.5)*(source.spray?.9:.2)-(source.spray?0:u*.5));
      }
      position.needsUpdate=true;smoke.material.opacity=.45;smoke.visible=!still;
      return changed;
    },
    /** Let go of what is not hung in the floor's own groups. */
    dispose(){
      for(const {map} of skins.values())map.dispose();
      for(const area of [...live.keys()])drop(area);
      // Shared skins that no piece now standing may be wearing.
      city.dispose();colosseum.dispose();picture.dispose();flagTexture.dispose();
    },
    areaOfForage:id=>forage.get(id),
    /** How many pieces of the country are up. */
    standing:()=>live.size,
  };
}
