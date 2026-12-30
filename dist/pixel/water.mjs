// Standing water underground and indoors: blocky pixel water with a net of light drifting on it, foam lapping at
// the stone and a deeper middle. It stays a lit surface, so torches and lamps fall on it like on the floor.
// (The open country has its own water, in wilds.mjs, which takes its colour from the sky.)
import * as THREE from './vendor/three.module.js';

// shallow, deep, the net of light, foam, and how much it shows with no lamp near.
const PALETTES={
  keep:[0x1e5263,0x0b1f3d,0x3d8391,0x86aeb8,.1],
  underdark:[0x154246,0x071426,0x2a7d74,0x6fa89e,.14],
  frost:[0x497f9e,0x17365f,0x8dbace,0xcfe4ec,.1],
  forge:[0x2a4143,0x0e171f,0x4f6a66,0x8f8a7e,.07],
  crystal:[0x2a6986,0x1d1c55,0x63b6d4,0xb3acd6,.22],
  jungle:[0x2f7a70,0x10343f,0x66ac96,0xc4d8b4,.12],
};

const clock={value:0};
const made=new Map();

const DECLARE=`
uniform float waterClock,waterGlow;uniform vec3 waterShallow,waterDeep,waterLine,waterFoam;
varying float vDeep;varying vec4 vShore,vNook;varying vec3 vSpot;
float waterHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
// Near nothing on the walls between drifting cells: the bright net seen on shallow water.
float waterNet(vec2 p,float t){
  vec2 i=floor(p),f=fract(p);float a=8.,b=8.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=vec2(float(x),float(y));
    vec2 o=.5+.36*sin(t+6.2831*vec2(waterHash(i+g),waterHash(i+g+19.3)));
    float d=length(g+o-f);
    if(d<a){b=a;a=d;}else if(d<b)b=d;
  }
  return b-a;
}
`;

const PAINT=`
vec3 shine;
{
  // Sixteen dots to the square, as the flagstones are, and eight drawings a second.
  vec2 p=(floor(vSpot.xz*16.)+.5)/16.;
  vec2 s=fract(p);
  float t=floor(waterClock*8.)/8.;
  // How far to the nearest stone, along a side (north, east, south, west) or out from a corner.
  vec4 side=mix(vec4(9.),vec4(s.y,1.-s.x,1.-s.y,s.x),step(vec4(.5),vShore));
  vec4 corner=mix(vec4(9.),vec4(length(s),length(s-vec2(1.,0.)),length(s-vec2(1.)),length(s-vec2(0.,1.))),step(vec4(.5),vNook));
  float edge=min(min(min(side.x,side.y),min(side.z,side.w)),min(min(corner.x,corner.y),min(corner.z,corner.w)));
  float dither=mod(floor(p.x*16.)+floor(p.y*16.),2.)*.25-.125;
  float deep=floor(clamp(vDeep*.75+min(edge,.8)*.5,0.,1.)*3.+.5+dither)/3.;
  vec3 colour=mix(waterShallow,waterDeep,deep);
  vec2 warp=vec2(sin(p.y*3.1+t*1.1),cos(p.x*2.7-t*.9))*.11;
  colour=mix(colour,waterDeep*.55,step(waterNet((p-warp)*.95+vec2(4.2,1.7),-t*.6),.08)*.55);
  // The net shows where a slow swell passes over it, so the surface is never the same all over.
  float swell=.5+.5*sin(p.x*1.1+p.y*.7-t*.9+sin(p.y*1.3+t*.4));
  float lit=step(waterNet((p+warp)*1.35,t*.9),.065);
  colour=mix(colour,waterLine,lit*(.25+.6*step(.55,swell))*(1.-deep*.45));
  // A ripple travelling out from the bank, and the foam breathing against it.
  float out_=fract(t*.3);
  float ring=step(abs(edge-(.15+out_*.36)),.04)*step(.3,waterHash(floor(p*4.)))*(1.-out_);
  float width=.11+.045*sin(t*2.2+(p.x+p.y)*4.)+(waterHash(floor(p*5.)+3.)-.5)*.06;
  colour=mix(colour,waterFoam,max(ring*.45,step(edge,width)*.6));
  // The stone lip, and the squares faintly, so they can still be counted across a pool.
  colour*=1.-.55*step(edge,.045);
  colour*=1.-.14*step(min(s.x,s.y),.05);
  vec2 dot_=floor(p*8.);
  float glint=step(.982,waterHash(dot_+11.))*step(fract(waterHash(dot_)*7.+t*.45),.14);
  diffuseColor.rgb=colour;
  shine=colour*waterGlow+waterFoam*glint*.7;
}
`;

/** The water of one kind of dungeon; every pool of that kind shares it. */
export function waterMaterial(style){
  const kind=PALETTES[style]?style:'keep';
  if(made.has(kind))return made.get(kind);
  const [shallow,deep,line,foam,glow]=PALETTES[kind];
  const colour=hex=>({value:new THREE.Color(hex)});
  const uniforms={waterClock:clock,waterGlow:{value:glow},waterShallow:colour(shallow),waterDeep:colour(deep),waterLine:colour(line),waterFoam:colour(foam)};
  const material=new THREE.MeshLambertMaterial();
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='attribute float deep;attribute vec4 shore,nook;varying float vDeep;varying vec4 vShore,vNook;varying vec3 vSpot;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvDeep=deep;vShore=shore;vNook=nook;vSpot=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader=DECLARE+shader.fragmentShader.replace('#include <map_fragment>',PAINT)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=shine;');
  };
  material.customProgramCacheKey=()=>'dungeon-water';
  made.set(kind,material);
  return material;
}

export const waterMaterials=()=>[...made.values()];

/** Move the water on, in seconds. */
export function tickWater(t){clock.value=t;}

/**
 * The surface over `cells` ([x,z]). `wet(x,z)` says where water is anywhere on the floor, so a pool that runs on
 * into the next room has no bank across it; `lift(x,z)` is how high a square's floor stands.
 */
export function waterSurface(cells,wet,lift=()=>0){
  const position=[],normal=[],deep=[],shore=[],nook=[];
  const around=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
  const inner=(x,z)=>!wet(x,z)?0:around.every(([dx,dz])=>wet(x+dx,z+dz))?1:.2;
  const land=(x,z)=>wet(x,z)?0:1;
  // A bank that only touches at a corner: both sides are water and the square between them is not.
  const tucked=(x,z,dx,dz)=>wet(x+dx,z)&&wet(x,z+dz)&&!wet(x+dx,z+dz)?1:0;
  for(const [x,z] of cells){
    const y=.03+lift(x,z);
    const banks=[land(x,z-1),land(x+1,z),land(x,z+1),land(x-1,z)];
    const corners=[tucked(x,z,-1,-1),tucked(x,z,1,-1),tucked(x,z,1,1),tucked(x,z,-1,1)];
    const points=[[x,z],[x+1,z],[x+1,z+1],[x,z+1]];
    for(const i of [0,2,1,0,3,2]){
      const [u,v]=points[i];
      position.push(u,y,v);normal.push(0,1,0);
      deep.push((inner(u-1,v-1)+inner(u,v-1)+inner(u-1,v)+inner(u,v))/4);
      shore.push(...banks);nook.push(...corners);
    }
  }
  const geometry=new THREE.BufferGeometry();
  for(const [name,data,size] of [['position',position,3],['normal',normal,3],['deep',deep,1],['shore',shore,4],['nook',nook,4]])
    geometry.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
  geometry.computeBoundingSphere();
  return geometry;
}
