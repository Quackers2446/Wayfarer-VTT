// Cave walls for the delve's floors: smooth natural stone, painted here, on walls with soft edges,
// with moss over their tops and down their faces and fungus growing out of them.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const hex=value=>[1,3,5].map(i=>parseInt(value.slice(i,i+2),16));
/** A steady number from 0 to 1 for a place, so a floor looks the same each time it is built. */
export const chance=(x,z,salt=0)=>{const n=Math.sin(x*127.1+z*311.7+salt*74.7)*43758.5453;return n-Math.floor(n);};

/** Dots along a tile, which covers four squares each way: thirty two to a square. */
const SIZE=128;
/**
 * A tile of cave rock as indexes into a six step ramp from crevice to highlight: rounded faces, `rows`
 * of them down the tile and each about `wide` dots across, lower ones in front, each with a lit crown.
 * It repeats without a seam. Given `relief`, it also says there how far out of the wall each dot stands,
 * from 0 in a crevice to 1: each rock is a dome, and some stand much further out than others.
 */
export function rockDots(rows,wide,seed,relief){
  const tall=SIZE/rows,stones=[];
  for(let r=0;r<rows;r++){
    // Widths are picked until they fill the row, then shared out so the row meets itself.
    const widths=[];for(let total=0,i=0;total<SIZE-wide*.5;i++){const w=wide*(.7+chance(i,r,seed)*.6);widths.push(w);total+=w;}
    const scale=SIZE/widths.reduce((a,b)=>a+b,0);
    let x=chance(r,0,seed+1)*SIZE;
    widths.forEach((w,i)=>{
      const half=w*scale/2;x+=half;
      stones.push({x,y:r*tall+(chance(i,r,seed+2)-.5)*tall*.55,half:half+1,cap:.35+chance(i,r,seed+6)*.55,skew:(chance(i,r,seed+7)-.5)*.7,tone:chance(i,r,seed+3)<.3?2:3,lean:(chance(i,r,seed+4)-.5)*.2,order:r+chance(i,r,seed+5)*.6,id:i+r*31});
      x+=half;
    });
  }
  const dots=new Array(SIZE*SIZE).fill(1);
  const all=[-1,0,1].flatMap(k=>stones.map(s=>({...s,y:s.y+k*SIZE,order:s.order+k*rows}))).sort((a,b)=>a.order-b.order);
  for(const {x,y,half,tone,lean,id,cap:round,skew} of all){
    const cap=half*round,deep=tall*1.5;
    for(let py=Math.floor(y)-1;py<y+deep;py++){
      if(py<0||py>=SIZE)continue;
      for(let ox=-Math.ceil(half)-3;ox<=half+3;ox++){
        const px=Math.floor(x+ox),dy=py+.5-y-Math.sin((px+id*5)*.5)*.9-Math.sin((px+id*3)*.23)*1.3,dx=px+.5-x-lean*dy+Math.sin((py+id*7)*.35)*1.1+Math.sin((py+id)*.13)*1.4;
        // How far inside the outline: round over the top, straight down the sides.
        const over=dy<cap?skew*half*(1-Math.max(0,dy)/cap):0,curve=dy<cap?half*Math.sqrt(Math.max(0,1-((cap-dy)/cap)**2)):half;
        const inside=dy<0?-1:curve-Math.abs(dx-over),at=((px%SIZE)+SIZE)%SIZE+py*SIZE;
        const below=dy<cap?cap*(1-Math.sqrt(Math.max(0,1-((dx-over)/half)**2))):0,crown=dy-below;
        if(inside<0){if(inside>-1.1&&dy>=-.5){dots[at]=1;if(relief)relief[at]=0;}continue;}
        if(relief)relief[at]=(.3+chance(id,seed,12)*.7)*Math.sqrt(Math.min(1,inside/(half*.7))*Math.min(1,(Math.max(0,crown)+1)/8));
        let step=tone;
        if(crown<1.6)step+=2;else if(crown<4.5)step+=1;
        else if(dy>tall*.8+((px+py)%2))step-=1;
        if(inside<1.8&&crown>1.6)step+=dx<0?1:-1;
        dots[at]=Math.max(1,Math.min(5,step));
      }
    }
  }
  // A few short cracks.
  for(let i=0;i<7;i++){
    let px=Math.floor(chance(i,1,seed+9)*SIZE),py=Math.floor(chance(i,2,seed+9)*SIZE);
    for(let n=0;n<4+chance(i,3,seed+9)*5;n++){
      const at=((px%SIZE)+SIZE)%SIZE+((py+n)%SIZE)*SIZE;if(dots[at]>1)dots[at]-=1;
      if(chance(i,n,seed+10)<.3)px+=chance(n,i,seed+11)<.5?-1:1;
    }
  }
  return dots;
}

/** A relief tile softened, so a wall's corners, which are further apart than its dots, don't catch spikes. */
function soften(map){
  for(let pass=0;pass<2;pass++){
    const from=map.slice();
    for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
      let sum=0;
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)sum+=from[(x+dx+SIZE)%SIZE+((y+dy+SIZE)%SIZE)*SIZE];
      map[x+y*SIZE]=sum/25;
    }
  }
  return map;
}
/** The relief under a place on a wall, laid out as its picture is: four squares each way. */
function raised(map,a,b){
  const u=(a/4-Math.floor(a/4))*SIZE-.5,v=(1-(b/4-Math.floor(b/4)))*SIZE-.5,x=Math.floor(u),y=Math.floor(v),fx=u-x,fy=v-y;
  const at=(i,j)=>map[(i+SIZE)%SIZE+((j+SIZE)%SIZE)*SIZE];
  return (at(x,y)*(1-fx)+at(x+1,y)*fx)*(1-fy)+(at(x,y+1)*(1-fx)+at(x+1,y+1)*fx)*fy;
}

function texture(canvas){
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return map;
}
/**
 * Moss is worked out in the shader, a dot at a time from where the dot is in the world, so a patch runs
 * from the top of one square onto its neighbour and hangs over the lip between them without a seam.
 * `growthAt` on each corner is how far below the lip it is, whether it is a top, and that it is rock at all.
 */
const MOSS_VERTEX='attribute vec3 growthAt;\nvarying vec3 vGrowthAt;\nvarying vec3 vGrowthPlace;';
const MOSS_FRAGMENT=`
uniform vec3 mossColour[4];
uniform vec3 otherColour[4];
uniform float mossFrom;
uniform float mossGlow;
varying vec3 vGrowthAt;
varying vec3 vGrowthPlace;
float growthHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float growthNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(growthHash(i),growthHash(i+vec2(1.,0.)),f.x),mix(growthHash(i+vec2(0.,1.)),growthHash(i+vec2(1.,1.)),f.x),f.y);
}`;
const MOSS_PAINT=`
vec3 mossLight=vec3(0.);
if(vGrowthAt.z>.5){
  vec3 at=(floor(vGrowthPlace*32.)+.5)/32.;
  float along=at.x+at.z,field=growthNoise(at.xz*.6)*.7+growthNoise(at.xz*1.9+17.)*.3,over=field-mossFrom;
  bool top=vGrowthAt.y>.5;
  // Small rounded leaves, lit and shaded.
  vec2 leaf=top?at.xz:vec2(along,at.y);
  float clump=growthNoise(leaf*9.)*.75+growthHash(floor(leaf*32.))*.25;
  // How far inside the growth this dot is, and whether it lies in its shade.
  float inside,shade=0.;
  if(top)inside=over+(clump-.5)*.14;
  else{
    float below=(floor(vGrowthAt.x*32.)+.5)/32.;
    float tongue=growthNoise(vec2(along*7.,3.))*growthNoise(vec2(along*2.3,9.));
    float hang=over>-.14?(.14+max(over+.08,0.)*2.4)*(.3+tongue*2.6):0.;
    float creep=(growthNoise(at.xz*.8+41.)-mossFrom-.02)*1.5*(.35+growthNoise(vec2(along*8.,5.))*1.3);
    float hanging=hang-below,creeping=creep-at.y+(clump-.5)*.12;
    // And cushions of it spread over the face itself, apart from the lip and the foot.
    float spread=growthNoise(vec2(along*1.1,at.y*1.9)+13.)*.68+growthNoise(vec2(along*3.4,at.y*4.6))*.32;
    float cushion=spread-mossFrom-.07+(clump-.5)*.12;
    inside=max(max(hanging,creeping)*.6,cushion);
    if(inside<=0.&&hanging>-.07&&hang>0.)shade=1.;
  }
  if(inside>0.){
    int step=clump>.74?3:clump>.56?2:clump<.36?0:1;
    if(inside<.025)step=0;
    bool other=growthNoise(at.xz*.45+71.)>.56;
    diffuseColor.rgb=other?otherColour[step]:mossColour[step];
    mossLight=diffuseColor.rgb*mossGlow*(step==3?2.2:.8);
  }else if(top){if(inside>-.03)diffuseColor.rgb*=.7;}
  else diffuseColor.rgb*=1.-shade*.4;
}`;

function stone(dots,ramp,moss){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
  const c=canvas.getContext('2d'),image=c.createImageData(SIZE,SIZE),colours=ramp.map(hex);
  dots.forEach((step,i)=>image.data.set([...colours[step],255],i*4));
  c.putImageData(image,0,0);
  const material=new THREE.MeshLambertMaterial({map:texture(canvas)});
  const uniforms={
    mossColour:{value:moss.colours.map(value=>new THREE.Color(value))},
    otherColour:{value:moss.other.map(value=>new THREE.Color(value))},
    mossFrom:{value:moss.from},mossGlow:{value:moss.glow},
  };
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+MOSS_VERTEX)
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvGrowthAt=growthAt;vGrowthPlace=(modelMatrix*vec4(transformed,1.)).xyz;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+MOSS_FRAGMENT)
      .replace('#include <map_fragment>','#include <map_fragment>\n'+MOSS_PAINT)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mossLight;');
  };
  return material;
}

const paler=value=>'#'+hex(value).map(n=>Math.min(255,Math.round(n*1.28+12)).toString(16).padStart(2,'0')).join('');

const LOOKS={
  // Warm grey-brown, for the caves under a keep: olive moss, tan shelf fungus, the odd toadstool.
  smooth:{face:['#2e2624','#453b37','#554944','#635650','#736459','#857567'],
    top:['#241d1b','#382f2c','#423936','#4d433e','#584d47','#665950'],
    moss:{colours:['#2b3a22','#435628','#5a7033','#7b8c40'],other:['#33381f','#525a2a','#6c7436','#90954a'],from:.61,glow:0},
    brackets:{share:.04,colours:[[0x6e3a22,0],[0xa9784a,0],[0x7a5526,0],[0xab9058,0]]},toadstools:[[0xa8643f,0],[0xc99a62,0]],fungi:.02},
  // Blue-violet, for the underdark: moss and fungus that give off their own light.
  cave:{face:['#1a1828','#2f2b49','#3c385c','#48446d','#57537f','#696593'],
    top:['#14121f','#242038','#2b2743','#332f4f','#3c375c','#47426b'],
    moss:{colours:['#123437','#1a5152','#247069','#3d9b87'],other:['#2c1c47','#42296a','#5b3a8c','#8259b5'],from:.61,glow:.18},
    brackets:{share:.07,colours:[[0x1f6b66,0x0a2e2b],[0x55b8aa,0x1a5a52],[0x533782,0x1f1040],[0x9a70c8,0x3a2262]]},toadstools:[[0x5fd0c0,0x1d6a60],[0xa77ad8,0x3c2468]],fungi:.07},
  // Blue glacier ice for the Reach, with snow lying over the tops and down the faces.
  ice:{face:['#1d2c44','#35547a','#44688f','#5580a6','#6c9abd','#8fbbd8'],
    top:['#6d7f9c','#a9bbd3','#bccbe0','#cbd9ea','#dae6f2','#ecf4fb'],
    moss:{colours:['#9fb4d0','#c3d3e8','#dfeaf7','#f6fbff'],other:['#93a9c6','#b7c9e0','#d3e2f2','#eaf3fc'],from:.52,glow:.08},
    brackets:{share:0,colours:[]},toadstools:[],fungi:0},
  // Black basalt for the forge. Nothing grows: what creeps over the rock here is embers still alight.
  forge:{face:['#130f12','#221a1e','#2d2327','#382c2f','#45363a','#574447'],
    top:['#0f0c0f','#1c161a','#231c20','#2a2226','#32292c','#3d3235'],
    moss:{colours:['#2a1210','#451810','#6e240c','#b4480e'],other:['#171215','#1d171a','#251d20','#2e2427'],from:.76,glow:.3},
    brackets:{share:0,colours:[]},toadstools:[],fungi:0},
};
/** `base` with this look's stone in place of its own. */
export function terrainMaterials(look,base){
  const {face,top,moss,brackets,toadstools,fungi}=LOOKS[look];
  const relief={face:new Float32Array(SIZE*SIZE),top:new Float32Array(SIZE*SIZE)};
  const walls=[stone(rockDots(4,22,5,relief.face),face,moss)],caps=[stone(rockDots(6,19,11,relief.top),top,moss)];
  soften(relief.face);soften(relief.top);
  // The loose rocks along the foot: a touch paler than the wall, and mostly bare, so they read against it.
  const rubble=[stone(rockDots(3,44,23),face.map(paler),{...moss,from:moss.from+.09})];
  const fungus=([color,emissive])=>new THREE.MeshLambertMaterial({color,emissive});
  return {...base,walls,caps,relief,rubble,wall:walls[0],cap:caps[0],fungi,toadstools:toadstools.map(fungus),
    brackets:brackets.colours.map(fungus),bracketShare:brackets.share};
}

/**
 * Move a corner of a wall to where the rock would have worn: in from the floor at its lip, out a
 * little at its foot, and gently uneven. It goes by where the corner is, so neighbours stay joined.
 */
function worn(x,y,z,height,open,relief){
  const top=height-.2;
  // Which way from here is rock, and which is floor.
  let inX=0,inZ=0;
  for(const sx of [-1,1])for(const sz of [-1,1])if(open(Math.floor(x+sx*.03),Math.floor(z+sz*.03))){inX-=sx;inZ-=sz;}
  const reach=Math.hypot(inX,inZ)||1;
  inX/=reach;inZ/=reach;
  const lip=Math.max(0,1-(top-y)/.3)**2,foot=Math.max(0,1-(y+.2)/.45)**2;
  const swell=Math.sin(x*2.3+z*1.1)*.5+Math.sin(z*2.9-x*1.7+y*2.1)*.5;
  // The rocks painted on the face stand out of it. `x+z` runs along a wall whichever way it faces.
  const bulge=relief&&(inX||inZ)?raised(relief.face,x+z,y)*.24:0;
  const move=lip*.13-foot*.07+swell*.05*(inX||inZ?1:0)-bulge;
  const lumpy=relief?raised(relief.top,x,z)*.11*Math.max(0,1-(top-y)/.3):0;
  return [x+inX*move,y-(y>-.19?lip*(inX||inZ?.09:0)-Math.sin(x*1.9)*Math.sin(z*2.2)*.05:0)+lumpy,z+inZ*move];
}
/** Wear a shape into rock, then face it in flat facets, so that the light picks each rock out. */
function wear(geometry,height,open,relief){
  const position=geometry.attributes.position;
  for(let i=0;i<position.count;i++)position.setXYZ(i,...worn(position.getX(i),position.getY(i),position.getZ(i),height,open,relief));
  const faceted=geometry.toNonIndexed();
  geometry.dispose();
  faceted.computeVertexNormals();
  return faceted;
}
/** A face's picture runs along it by `x+z`, so it turns a corner with its rocks still matched to their shape. */
function along(geometry){
  const position=geometry.attributes.position,uv=geometry.attributes.uv;
  for(let i=0;i<position.count;i++)uv.setXY(i,(position.getX(i)+position.getZ(i))/4,position.getY(i)/4);
  return geometry;
}

const OUT=[[1,0],[-1,0],[0,1],[0,-1]];

/** A few lumps of rock, each knocked out of round in its own way. Corners that meet move together. */
const ROCKS=[1,2,3,4,5].map(seed=>{
  const rock=new THREE.IcosahedronGeometry(1,0),position=rock.attributes.position;
  for(let i=0;i<position.count;i++){
    const at=[position.getX(i),position.getY(i),position.getZ(i)];
    const reach=.72+chance(Math.round(at[0]*7),Math.round(at[1]*7)+Math.round(at[2]*7)*31,seed)*.56;
    position.setXYZ(i,...at.map(n=>n*reach));
  }
  rock.computeVertexNormals();
  // Kept as a bare shape, which is far quicker to copy than the solid it was cut from.
  const bare=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(rock.attributes))bare.setAttribute(name,attribute);
  return bare;
});

/** The little rocks lying against the bottom of the faces of one square that look onto the floor. */
function fallen(x,z,height,faces,open,relief){
  const out=[];
  for(const [dx,dz] of faces){
    if(!open(x+dx,z+dz))continue;
    const side=100+(dx*3+dz*5+8)*40,turn=Math.atan2(dx,dz);
    const many=1+Math.floor(chance(x,z,side)*2.7);
    for(let n=0;n<many;n++){
      const roll=i=>chance(x,z,side+n*9+i),span=(low,high,i)=>low+roll(i)*(high-low);
      // Mostly pebbles, now and then one worth the name of a rock. These are half widths.
      const wide=roll(1)<.35?span(.16,.23,2):span(.08,.13,2),tall=wide*span(.65,.85,3),deep=wide*span(.8,1,4);
      const along=(n+.5)/many-.5+(roll(5)-.5)*.24;
      // Against the rock as it stands at that height, which bulges more in some places than others.
      const [px,,pz]=worn(x+.5+dx*.5+(dz?along:0),tall*.5,z+.5+dz*.5+(dx?along:0),height,open,relief);
      out.push(ROCKS[Math.floor(roll(6)*ROCKS.length)].clone().scale(wide,tall,deep)
        .rotateZ((roll(7)-.5)*.6).rotateY(turn+(roll(8)-.5)*.7)
        .translate(px+dx*deep*.95,tall*.6,pz+dz*deep*.95));
    }
  }
  return out;
}
/** Each block's shape, kept once worked out: walls are raised again whenever more of a floor is seen. */
const shaped=new Map();
export function forgetWalls(){for(const pieces of shaped.values())for(const [,geometry] of pieces)geometry.dispose();shaped.clear();}

/** Note on every corner how far below the lip it is, for the moss. */
function mossed(geometry,top,cap){
  const position=geometry.attributes.position,at=new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++)at.set([cap?0:top-position.getY(i),cap?1:0,1],i*3);
  geometry.setAttribute('growthAt',new THREE.BufferAttribute(at,3));
  return geometry;
}

/** Shelf fungus stepping up a face: a few half discs, each a darker cap inside a pale rim. */
function shelves(x,z,height,[dx,dz],open,mat){
  const salt=dx*3+dz*5,many=2+Math.floor(chance(x,z,salt+51)*2),out=[];
  // One of the two kinds to a cluster.
  const kind=chance(x,z,salt+50)<.5?0:2;
  const middle=(chance(x,z,salt+52)-.5)*.3,foot=.2+chance(x,z,salt+53)*.2,high=Math.min(height-.55,.95);
  for(let n=0;n<many;n++){
    // Left and right by turns, so each one shows.
    const r=.23-n*.03+chance(x,z,salt+54+n)*.06,along=middle+(n%2?.15:-.11)+(chance(x,z,salt+60+n)-.5)*.08;
    const level=Math.min(high,foot+n*.24),[sx,y,sz]=worn(x+.5+dx*.5+(dz?along:0),level,z+.5+dz*.5+(dx?along:0),height,open,mat.relief);
    const px=sx-dx*.03,pz=sz-dz*.03;
    const half=(top,bottom,thick,up)=>new THREE.CylinderGeometry(top,bottom,thick,9,1,false,-Math.PI/2,Math.PI)
      .rotateY(Math.atan2(dx,dz)).translate(px,y+up,pz);
    out.push([mat.brackets[kind+1],half(r,r*.45,.06,0)],[mat.brackets[kind],half(r*.66,r*.72,.025,.042)]);
  }
  return out;
}

/** One wall square: its top, the sides in `faces`, and what grows out of those that look onto the floor. */
function shapeBlock(x,z,height,faces,open,mat,worldUV){
  const rise=Math.max(3,Math.round(height*7)),parts=6,top=height-.2;
  const sides=faces.map(([dx,dz])=>along(new THREE.PlaneGeometry(1,height,parts,rise)
    .rotateY(Math.atan2(dx,dz)).translate(x+.5+dx*.5,height/2-.2,z+.5+dz*.5)));
  const cap=worldUV(new THREE.PlaneGeometry(1,1,parts,parts).rotateX(-Math.PI/2).translate(x+.5,height-.2,z+.5),4);
  const pieces=[[mat.caps[0],wear(mossed(cap,top,true),height,open,mat.relief)]];
  for(const side of sides)pieces.push([mat.walls[0],wear(mossed(side,top,false),height,open,mat.relief)]);
  if(mat.rubble)for(const rock of fallen(x,z,height,faces,open,mat.relief))
    pieces.push([mat.rubble[0],mossed(worldUV(rock,4),top,false)]);
  // A wall cut down to a kerb has no room for shelves.
  if(mat.brackets&&height>.8)for(const [dx,dz] of faces)
    if(open(x+dx,z+dz)&&chance(x,z,40+dx*3+dz*5)<mat.bracketShare)pieces.push(...shelves(x,z,height,[dx,dz],open,mat));
  return pieces;
}

/** The walls on the squares in `blocks` (`[x,z,height]`), as one shape to each material. `open(x,z)` says where the floor is. */
export function roughWalls(blocks,open,mat,worldUV){
  const made=new Map(),standing=new Map(blocks.map(([x,z,height])=>[x+','+z,height]));
  for(const [x,z,height] of blocks){
    // A side up against a wall as tall as this one is never seen.
    const faces=OUT.filter(([dx,dz])=>!(standing.get((x+dx)+','+(z+dz))>=height));
    const key=x+','+z+','+height+','+faces.join(';');
    if(!shaped.has(key))shaped.set(key,shapeBlock(x,z,height,faces,open,mat,worldUV));
    for(const [material,geometry] of shaped.get(key)){
      if(!made.has(material))made.set(material,[]);
      made.get(material).push(geometry);
    }
  }
  return [...made].map(([material,geometries])=>[mergeGeometries(geometries),material]);
}

/**
 * The mushrooms along the foot of the walls on a generated floor. `put(x,z,geometry,material)` sets a
 * piece down on a square; squares in `taken` already hold something.
 */
export function growth(floor,mat,taken,put){
  if(!mat.fungi)return;
  const solid=(x,z)=>(floor.grid[z]?.[x]??'#')==='#';
  for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
    if(solid(x,z)||floor.grid[z][x]==='~'||taken.has(x+':'+z)||chance(x,z,11)>mat.fungi)continue;
    const walls=OUT.filter(([dx,dz])=>solid(x+dx,z+dz));
    if(!walls.length)continue;
    const [dx,dz]=walls[Math.floor(chance(x,z,12)*walls.length)],cap=mat.toadstools[chance(x,z,13)<.5?0:1];
    for(let n=0;n<3;n++){
      // Hug the foot of the wall, so nothing looks like it is in the way.
      const along=(chance(x,z,14+n)-.5)*.6,out=.3+chance(x,z,18+n)*.06,tall=.08+chance(x,z,22+n)*.18,r=.04+tall*.28;
      const px=x+.5+dx*out+(dz?along:0),pz=z+.5+dz*out+(dx?along:0);
      put(x,z,new THREE.CylinderGeometry(r*.22,r*.3,tall,6).translate(px,tall/2,pz),mat.stem);
      put(x,z,new THREE.SphereGeometry(r,8,4,0,Math.PI*2,0,Math.PI/2).scale(1,.75,1).translate(px,tall,pz),cap);
    }
  }
}
