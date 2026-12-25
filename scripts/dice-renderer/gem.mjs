// Glass and cut stone for the dice. Each pixel follows light into the die and off the far faces (a die is a
// convex solid, so the faces are a handful of planes), then looks up what that ray would see in a painted studio.
import {ShaderMaterial,Color,Vector4,Mesh,SphereGeometry,Scene,PMREMGenerator,BackSide,CanvasTexture,MeshBasicMaterial,PlaneGeometry,AdditiveBlending} from 'three';

/** The studio every die reflects: a cool sky, a warm floor, three soft lamps and a few pin lights to glint. */
const SKY=`
vec3 sky(vec3 d){
  vec3 c=mix(vec3(.10,.08,.13),vec3(.50,.58,.74),smoothstep(-.35,.9,d.y));
  c=mix(c,vec3(.36,.22,.13),smoothstep(.05,-.85,d.y));
  // Broad stripes round the room, so neighbouring facets differ and the stone looks cut.
  c*=.72+.56*smoothstep(-.2,.8,sin(atan(d.z,d.x)*5.+d.y*3.));
  c+=vec3(1.,.95,.86)*3.4*smoothstep(.90,.975,dot(d,normalize(vec3(-.55,.62,.56))));
  c+=vec3(.55,.72,1.)*2.2*smoothstep(.88,.965,dot(d,normalize(vec3(.72,.50,-.48))));
  c+=vec3(1.,.60,.30)*1.8*smoothstep(.86,.955,dot(d,normalize(vec3(.35,-.55,.76))));
  c+=vec3(5.)*pow(max(dot(d,normalize(vec3(.30,.80,.52))),0.),420.);
  c+=vec3(4.)*pow(max(dot(d,normalize(vec3(-.74,.28,-.61))),0.),300.);
  c+=vec3(4.)*pow(max(dot(d,normalize(vec3(-.20,-.70,-.68))),0.),220.);
  return c;
}`;

const vertexShader=`
varying vec3 vPos;varying vec3 vNormal;varying vec3 vWorld;varying vec2 vUv;varying mat3 vTurn;
void main(){
  vPos=position;vNormal=normal;vUv=uv;
  vec4 world=modelMatrix*vec4(position,1.);vWorld=world.xyz;
  vTurn=mat3(normalize(modelMatrix[0].xyz),normalize(modelMatrix[1].xyz),normalize(modelMatrix[2].xyz));
  gl_Position=projectionMatrix*viewMatrix*world;
}`;

const fragmentShader=`
uniform vec4 uPlanes[20];uniform int uCount;
uniform vec3 uTint;uniform float uIor,uSplit,uDensity,uCloud,uGlow,uAlpha,uDim,uInked,uCut;
uniform sampler2D uInk;
varying vec3 vPos;varying vec3 vNormal;varying vec3 vWorld;varying vec2 vUv;varying mat3 vTurn;
${SKY}
float hash(vec3 p){return fract(sin(dot(p,vec3(17.3,59.4,113.7)))*43758.5453);}
float noise(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float a=mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y);
  float b=mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y);
  return mix(a,b,f.z);
}
// How far a ray inside the die travels before it meets a face, and which face.
float far(vec3 p,vec3 r,out vec3 n,out float depth){
  float best=4.;n=r;depth=1.;
  for(int i=0;i<20;i++){
    if(i>=uCount)break;
    vec4 plane=uPlanes[i];float facing=dot(plane.xyz,r);
    if(facing>1e-3){float t=(plane.w-dot(plane.xyz,p))/facing;if(t<best){best=t;n=plane.xyz;depth=plane.w;}}
  }
  return max(best,0.);
}
// The back of a cut stone is many small facets, not one flat face: lean the mirror by where the ray lands on it.
vec3 facet(vec3 p,vec3 n,float depth){
  vec3 across=p-n*depth;
  vec3 a=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0))),b=cross(n,a);
  float x=dot(across,a),y=dot(across,b),ring=step(.26,length(across));
  float middle=(floor(atan(y,x)/6.2831853*6.+ring*.5)+.5-ring*.5)/6.*6.2831853;
  return normalize(n+(a*cos(middle)+b*sin(middle))*mix(-.17,.3,ring)*uCut);
}
vec3 leave(vec3 r,vec3 n,float ior){
  vec3 o=refract(r,-n,ior);
  return dot(o,o)>0.?o:reflect(r,n);
}
void main(){
  vec3 eye=isOrthographic?normalize(vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])):normalize(cameraPosition-vWorld);
  vec3 view=transpose(vTurn)*eye,normal=normalize(vNormal);
  if(dot(normal,view)<0.)normal=-normal;
  float base=pow((uIor-1.)/(uIor+1.),2.);
  float fresnel=base+(1.-base)*pow(1.-max(dot(normal,view),0.),5.);
  vec3 bounced=vTurn*reflect(-view,normal);

  vec3 inside=vec3(0.),p=vPos,r=refract(-view,normal,1./uIor),n;
  float keep=1.,travelled=0.;
  // Veins and colour zones, read once from the middle of the die's near half.
  float veil=noise((p+r*.6)*2.6)*.65+noise((p+r*1.1)*6.)*.35;
  float thick=uDensity*(1.+uCloud*(veil-.5)*2.2);
  vec3 through=vec3(1.);
  for(int bounce=0;bounce<3;bounce++){
    float depth,t=far(p,r,n,depth);p+=r*t;travelled+=t;
    n=facet(p,n,depth);
    through=pow(uTint,vec3(travelled*thick));
    vec3 out1=refract(r,-n,uIor);
    if(dot(out1,out1)>0.){
      // Each colour leaves at its own angle: the fire in a stone.
      vec3 seen=vec3(sky(vTurn*leave(r,n,uIor-uSplit)).r,sky(vTurn*out1).g,sky(vTurn*leave(r,n,uIor+uSplit)).b);
      float back=base+(1.-base)*pow(1.-max(dot(r,n),0.),5.);
      inside+=keep*(1.-back)*seen*through;
      keep*=max(back,.3);
    }
    r=reflect(r,n);
  }
  inside+=keep*through*sky(vTurn*r)*.7;
  // A little light of its own, so deep colour never goes to black on a dark floor.
  inside+=uTint*uGlow*(.55+.9*veil);

  vec3 colour=inside*(1.-fresnel)+sky(bounced)*min(fresnel*1.6,1.);
  // Edges and corners catch a hard white flash as they turn past a lamp.
  float flash=pow(max(dot(bounced,normalize(vec3(-.55,.62,.56))),0.),90.)+pow(max(dot(bounced,normalize(vec3(.72,.50,-.48))),0.),120.);
  colour+=vec3(1.6)*flash*(.35+.65*hash(floor(vPos*5.)));
  float alpha=clamp(uAlpha+fresnel+dot(colour,vec3(.1)),0.,1.);
  if(uInked>.5){
    vec4 ink=texture2D(uInk,vUv);
    // The numbers are gilding laid on the face: they catch the same lamps.
    colour=mix(colour,ink.rgb*(.9+.35*min(sky(bounced).g,1.5)),ink.a);
    alpha=max(alpha,ink.a);
  }
  gl_FragColor=vec4(colour*uDim,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// tint: the colour light takes on inside. density: how fast it takes it. split: how far colours part.
const stone=(tint,{ior=1.7,split=.035,density=1.05,cloud=.25,glow=.07,alpha=.94,cut=1,second,ink='#ffe7ae',outline='#1c0a14'}={})=>
  ({tint,second:second??tint,ior,split,density,cloud,glow,alpha,cut,ink,outline});
const STONES={
  glass:stone('#b9e2f2',{cut:0,ior:1.5,split:.02,density:.5,cloud:0,glow:.03,alpha:.42,second:'#cfd4ff',ink:'#ffffff',outline:'#0e2a3c'}),
  diamond:stone('#eef4ff',{ior:2.2,split:.11,density:.3,cloud:0,glow:.04,alpha:.7,second:'#fdf0ff',ink:'#ffffff',outline:'#1a2238'}),
  amethyst:stone('#a65cf0',{ior:1.55,cloud:.6,second:'#7d6cff'}),
  ruby:stone('#f0163a',{ior:1.77,density:.9,cloud:.2,second:'#ff4a2a',outline:'#2a0006'}),
  emerald:stone('#14cf74',{ior:1.58,split:.02,cloud:.55,second:'#8fd61c',outline:'#00200f'}),
  sapphire:stone('#2a63f5',{ior:1.77,density:.9,cloud:.2,second:'#17b9e6',outline:'#04102e'}),
  topaz:stone('#ffab1f',{ior:1.63,cloud:.2,second:'#ff7a3d',outline:'#2c1400'}),
};
/** What a style is cut from, or nothing for the dice that are painted rather than clear. */
export function stoneFor(finish,colors,group){
  const known=STONES[finish.id];
  if(known)return {...known,tint:group>0?known.second:known.tint};
  // Dice won from the Ledger say only that they are a gem or crystal: cut them from their own colour.
  if(finish.pattern==='gem')return stone(colors.highlight,{density:1.1,outline:colors.shade});
  if(finish.pattern==='crystal')return stone(colors.highlight,{ior:1.5,density:.6,cloud:0,alpha:.55,ink:'#ffffff',outline:colors.shade});
  return null;
}
export function stoneMaterial(model,cut,ink){
  const planes=Array.from({length:20},(_,i)=>{
    const face=model.faces[i];
    return face?new Vector4(...face.normal,face.distance):new Vector4(0,1,0,9);
  });
  return new ShaderMaterial({
    vertexShader,fragmentShader,transparent:true,depthWrite:true,
    uniforms:{uPlanes:{value:planes},uCount:{value:model.faces.length},uTint:{value:new Color(cut.tint)},uIor:{value:cut.ior},uSplit:{value:cut.split},
      uDensity:{value:cut.density},uCloud:{value:cut.cloud},uGlow:{value:cut.glow},uAlpha:{value:cut.alpha},uDim:{value:1},uInked:{value:ink?1:0},uInk:{value:ink??null},uCut:{value:cut.cut}},
  });
}

/** The same studio as a reflection map, for the painted dice. */
export function studioEnvironment(renderer){
  const room=new Scene(),pmrem=new PMREMGenerator(renderer);
  const ball=new Mesh(new SphereGeometry(10,48,24),new ShaderMaterial({side:BackSide,
    vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 v;'+SKY+'void main(){gl_FragColor=vec4(sky(normalize(v)),1.);}'}));
  room.add(ball);
  const target=pmrem.fromScene(room,.02);
  ball.geometry.dispose();ball.material.dispose();pmrem.dispose();
  return target;
}

let spot;
/** The pool of coloured light a clear die throws on whatever it rests on. */
export function glowUnder(tint){
  if(!spot){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const c=canvas.getContext('2d'),fade=c.createRadialGradient(32,32,2,32,32,32);
    fade.addColorStop(0,'rgba(255,255,255,1)');fade.addColorStop(.45,'rgba(255,255,255,.45)');fade.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=fade;c.fillRect(0,0,64,64);
    spot=new CanvasTexture(canvas);
  }
  const pool=new Mesh(new PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new MeshBasicMaterial({map:spot,color:new Color(tint),transparent:true,opacity:.5,depthWrite:false,blending:AdditiveBlending}));
  pool.renderOrder=-1;
  return pool;
}
