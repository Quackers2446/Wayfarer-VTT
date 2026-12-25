// The sky over an open floor: sun, moon, stars, northern lights and snow cloud, painted by one shader
// behind everything else. Through a character's eyes it is a dome round them. Behind the board, and in the
// little sky window on it, it is a flat picture with east on the left and west on the right.
import {PEAK} from './sky-cycle.mjs';
import * as THREE from './vendor/three.module.js';

/** How much sky the flat picture shows from bottom to top, as an angle. */
const TALL=.85,FLOOR=-.04;

export const NOISE=`
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float cloudiness(vec2 p){return noise(p)*.55+noise(p*2.1+17.3)*.3+noise(p*4.3+5.1)*.15;}
`;

export const skyMaterial=new THREE.ShaderMaterial({
  depthTest:false,depthWrite:false,
  uniforms:{
    dome:{value:0},look:{value:new THREE.Matrix3()},reach:{value:new THREE.Vector2(1,1)},turn:{value:0},
    grain:{value:.005},time:{value:0},
    zenith:{value:new THREE.Color()},horizon:{value:new THREE.Color()},cloud:{value:new THREE.Color()},shade:{value:new THREE.Color()},
    sunAt:{value:new THREE.Vector2()},moonAt:{value:new THREE.Vector2()},
    stars:{value:0},aurora:{value:0},cover:{value:.5},warmth:{value:0},
  },
  vertexShader:'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform float dome,turn,grain,time,stars,aurora,cover,warmth;uniform mat3 look;uniform vec2 reach,sunAt,moonAt;
    uniform vec3 zenith,horizon,cloud,shade;varying vec2 at;
    ${NOISE}
    /** How far apart two places in the sky look. */
    float apart(vec2 a,vec2 b){
      float across=mod(a.x-b.x+3.14159265,6.2831853)-3.14159265;
      return length(vec2(across*cos(a.y),a.y-b.y));
    }
    void main(){
      vec2 sky;
      if(dome>.5){
        vec3 ray=normalize(look*vec3((at*2.-1.)*reach,-1.));
        sky=vec2(atan(ray.x,-ray.z),asin(clamp(ray.y,-1.,1.)));
      }else sky=vec2(turn+(at.x-.5)*reach.x,${FLOOR}+at.y*${TALL});
      float up=max(sky.y,0.);
      vec3 colour=mix(horizon,zenith,smoothstep(0.,.75,up));
      // Cloud overhead runs away toward the horizon.
      vec2 where=dome>.5?vec2(sin(sky.x),cos(sky.x))/(up+.22)*1.5:vec2(sky.x*2.4,sky.y*6.);
      float thick=cloudiness(where+vec2(time*.035,time*.011));
      float veil=smoothstep(1.-cover-.08,1.-cover+.2,thick);
      veil=floor(veil*4.+.5)/4.;
      // Stars: a few dots of the sky's own grain, some of them twinkling.
      vec2 cell=floor(sky/(grain*2.));
      float chance=hash(cell*.173);
      if(chance>.988){
        float wink=.65+.35*sin(time*(1.+chance*3.)+chance*600.);
        colour+=vec3(.85,.9,1.)*stars*wink*(chance>.997?1.:.45)*smoothstep(.02,.16,up);
      }
      // The northern lights: three hanging curtains, brightest along their lower hem.
      if(aurora>.001){
        vec2 round_=vec2(cos(sky.x),sin(sky.x));
        for(int i=0;i<3;i++){
          float n=float(i);
          float hem=.14+n*.11+.1*(noise(round_*2.3+vec2(n*7.,time*.05))-.5)+.035*sin(sky.x*5.+time*.16+n*2.);
          float above=sky.y-hem;
          float fold=.35+.65*noise(round_*(19.+n*6.)+vec2(time*.22,n*3.));
          float patch_=smoothstep(.28,.62,noise(round_*1.7+vec2(n*11.+time*.025,3.)));
          float light=smoothstep(-.008,.02,above)*exp(-max(above,0.)*(9.-n*1.5))*fold*patch_;
          vec3 tint=mix(vec3(.04,.9,.36),vec3(.3,.12,.75),smoothstep(.02,.2,above));
          colour+=tint*light*aurora*.8;
        }
      }
      // The moon, a fat crescent with a ring of ice round it.
      float size=max(.036,grain*3.5);
      float toMoon=apart(sky,moonAt);
      float bite=apart(sky,moonAt+vec2(size*.75,size*.35));
      if(moonAt.y>-.05){
        colour+=vec3(.2,.28,.45)*exp(-toMoon*11.)*(1.-warmth)*stars;
        colour+=vec3(.12,.17,.26)*smoothstep(size*.6,0.,abs(toMoon-size*3.4))*stars*.6;
        if(toMoon<size&&bite>size*.85)colour=mix(colour,vec3(.82,.86,.95),.35+.65*stars);
      }
      // The sun, pale through the snow and gold near the horizon.
      float toSun=apart(sky,sunAt);
      vec3 sunlight=mix(vec3(1.,.94,.78),vec3(1.,.5,.2),warmth);
      if(sunAt.y>-.08){
        colour+=sunlight*(exp(-toSun*9.)*.35+exp(-toSun*2.6)*.22*warmth);
        if(toSun<size*1.15)colour=mix(colour,sunlight,.95);
      }
      // Cloud goes over all of it, thinner where something bright is behind.
      vec3 fleece=mix(shade,cloud,smoothstep(.35,.8,noise(where*1.7+vec2(time*.05,9.))));
      fleece+=sunlight*exp(-toSun*5.)*.25*step(-.08,sunAt.y)+vec3(.15,.2,.3)*exp(-toMoon*8.)*stars;
      float hide=veil*smoothstep(-.02,.1,sky.y)*.88;
      hide*=1.-.5*exp(-min(toSun,toMoon)*14.);
      colour=mix(colour,fleece,hide);
      // Haze lies along the horizon, the same colour distant ground fades into.
      colour=mix(horizon,colour,smoothstep(0.,.11,sky.y));
      gl_FragColor=vec4(colour,1.);
      #include <colorspace_fragment>
    }`,
});

/** Take on the colours and places of the sky as it is now. `still` holds cloud and lights where they are. */
export function setSky(state,seconds){
  const u=skyMaterial.uniforms;
  for(const key of ['zenith','horizon','cloud','shade'])u[key].value.setHex(state[key]);
  u.stars.value=state.stars;u.aurora.value=state.aurora;u.cover.value=state.cover;
  u.warmth.value=Math.max(0,1-Math.abs(state.sun.elevation)/(PEAK*.55));
  u.time.value=seconds;
}

/** Aim the sky through a character's eyes. */
export function skyThroughEyes(camera,state,dots){
  const u=skyMaterial.uniforms,tall=Math.tan(camera.fov*Math.PI/360);
  u.dome.value=1;u.look.value.setFromMatrix4(camera.matrixWorld);u.reach.value.set(tall*camera.aspect,tall);
  u.grain.value=camera.fov*Math.PI/180/Math.max(1,dots);
  u.sunAt.value.set(state.sun.bearing,state.sun.elevation);
  u.moonAt.value.set(state.moon.bearing,state.moon.elevation);
}

/** Lay the sky out flat, `aspect` wide to tall. `turn` slides stars and cloud as the board is turned. */
export function skyAcross(aspect,turn,state,dots){
  const u=skyMaterial.uniforms,wide=TALL*aspect;
  u.dome.value=0;u.turn.value=turn;u.reach.value.set(wide,1);u.grain.value=TALL/Math.max(1,dots);
  // Each crosses from one side to the other while it is up.
  const place=(into,{across,elevation})=>into.value.set(turn+(Math.min(across,1)-.5)*wide*.8,elevation/PEAK*.6+.03);
  place(u.sunAt,state.sun);place(u.moonAt,state.moon);
}
