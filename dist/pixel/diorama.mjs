// A painted map stood up: the artwork lies flat as the floor, and walls and furniture rise out of it
// wearing the same paint on top. Plans are measured in artwork pixels at half size, 64 to a square.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {buildLife,stoolAt} from './diorama-life.mjs';

/** Plans are measured on the painting at half size: this many across and down. */
export const PLAN_WIDTH=2240,PLAN_HEIGHT=1792;
export const TALL=1.5,LOW=.26,PARTITION=.48;
const THICK=.14;
/** Which way the light in the paintings falls from, for shading the sides we add. */
const SUN=new THREE.Vector2(-.6,-.8).normalize();

export function inside(points,x,z){
  let found=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,az]=points[i],[bx,bz]=points[j];
    if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)found=!found;
  }
  return found;
}
const circle=(x,z,r,steps=20)=>Array.from({length:steps},(_,i)=>[x+Math.cos(i/steps*Math.PI*2)*r,z+Math.sin(i/steps*Math.PI*2)*r]);
const rectangle=(x1,z1,x2,z2)=>[[x1,z1],[x2,z1],[x2,z2],[x1,z2]];

function canvasTexture(width,height,draw){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  draw(canvas.getContext('2d'));
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  return texture;
}
/** Warm plaster between timbers over a panelled skirt: one square of an inside wall. */
const plaster=()=>canvasTexture(64,96,c=>{
  c.fillStyle='#c79a66';c.fillRect(0,0,64,96);
  for(let i=0;i<150;i++){c.fillStyle=i%2?'#d2a874':'#b98c5a';c.fillRect(i*37%62,i*53%58,2,2);}
  c.fillStyle='#7a4a2c';c.fillRect(0,62,64,34);
  c.fillStyle='#8d5a35';for(let x=2;x<64;x+=13)c.fillRect(x,66,10,28);
  c.fillStyle='#4f2d1b';c.fillRect(0,60,64,4);c.fillRect(0,0,6,96);c.fillRect(0,0,64,7);
});
const masonry=([mortar,light,dark]=['#24201e','#6a5f55','#584f48'])=>canvasTexture(64,64,c=>{
  c.fillStyle=mortar;c.fillRect(0,0,64,64);
  for(let row=0;row<4;row++)for(let i=-1;i<3;i++){
    c.fillStyle=(row+i)%2?light:dark;c.fillRect(i*26+(row%2)*13,row*16+1,23,14);
  }
});
/** The stone of a hearth, in the two colours the paintings use, and the colour of its top. */
const STONES={grey:{courses:['#38322f','#8e8882','#77716b'],top:0x9a948d},cream:{courses:['#6e5640','#d6c09a','#bfa57f'],top:0xe2cfaa}};
const iron=new THREE.Color(0x34302c),brass=new THREE.Color(0xc8962e),wax=new THREE.Color(0xf2e8c8),soot=new THREE.Color(0x1a100b),bone=new THREE.Color(0xe4d6b4);
/** Dots to a square in the picture of the shadows things throw on the floor. */
const SHADE=12;

/** The average colour of the painting under an outline, for the sides of what stands there. */
function sampler(image,[x0,z0,x1,z1]){
  const canvas=document.createElement('canvas');canvas.width=560;canvas.height=448;
  const across=canvas.width/(x1-x0),down=canvas.height/(z1-z0);
  const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0,canvas.width,canvas.height);
  const {data,width,height}=c.getImageData(0,0,canvas.width,canvas.height);
  return points=>{
    const xs=points.map(point=>point[0]),zs=points.map(point=>point[1]);
    const sum=[0,0,0];let n=0;
    for(let z=Math.min(...zs)+.06;z<Math.max(...zs);z+=.125)for(let x=Math.min(...xs)+.06;x<Math.max(...xs);x+=.125){
      if(!inside(points,x,z))continue;
      const at=(Math.max(0,Math.min(height-1,(z-z0)*down|0))*width+Math.max(0,Math.min(width-1,(x-x0)*across|0)))*4;
      sum[0]+=data[at];sum[1]+=data[at+1];sum[2]+=data[at+2];n++;
    }
    const [r,g,b]=n?sum.map(value=>value/n/255):[.45,.3,.2];
    return new THREE.Color().setRGB(r,g,b,THREE.SRGBColorSpace);
  };
}

/**
 * Chairs as they are to stand. Painted ones are pushed in under their tables; stood up, each is drawn
 * out until clear, a little smaller so that neighbouring tables keep room for theirs.
 */
function placeChairs(plan){
  return (plan.chairs??[]).map(([x,y,tx,ty,r=21])=>{
    // Only on floors with bare flagstones to lay where their paint was.
    const away=Math.atan2(y-ty,x-tx),table=plan.flags&&plan.tables?.find(([a,b])=>a===tx&&b===ty),size=r*.86;
    const moved=Boolean(table),far=table&&Math.max(table[2]+size+1,Math.hypot(x-tx,y-ty));
    return moved?{x:tx+Math.cos(away)*far,y:ty+Math.sin(away)*far,r:size,away,moved,from:[x,y]}:{x,y,r,away,moved:false,from:[x,y]};
  });
}

/**
 * The painting with what now stands up, or only cluttered it, painted out. Each patch covers an
 * `outline` or a `circle` (less whatever is in `keep`) with one of: the painting `from` some way off;
 * the clean floor square at `tile` laid again and again; or another round `copy` of a tabletop.
 */
function cleanedUp(image,patches,across){
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const c=canvas.getContext('2d'),k=image.width/across,square=64*k;
  c.drawImage(image,0,0);
  const path=points=>{points.forEach(([x,y],i)=>i?c.lineTo(x*k,y*k):c.moveTo(x*k,y*k));c.closePath();};
  const probe=document.createElement('canvas');probe.width=probe.height=48;
  const look=probe.getContext('2d',{willReadFrequently:true});
  /** The middling colour of a stretch of the painting, at the points `where` allows. */
  const middling=(x,y,size,where=()=>true)=>{
    look.drawImage(image,x*k,y*k,size*k,size*k,0,0,48,48);
    const data=look.getImageData(0,0,48,48).data,found=[[],[],[]];
    for(let j=0;j<48;j+=2)for(let i=0;i<48;i+=2)if(where(i/47*2-1,j/47*2-1))for(let n=0;n<3;n++)found[n].push(data[(j*48+i)*4+n]);
    return found.map(list=>list.sort((a,b)=>a-b)[list.length>>1]||1);
  };
  for(const {outline,circle:round,keep=[],from,tile,copy} of patches){
    c.save();c.beginPath();
    if(round)c.arc(round[0]*k,round[1]*k,round[2]*k,0,Math.PI*2);else path(outline);
    c.clip();
    for(const points of keep){c.beginPath();c.rect(0,0,canvas.width,canvas.height);path(points);c.clip('evenodd');}
    if(from)c.drawImage(image,-from[0]*k,-from[1]*k);
    else if(tile){
      // Laid from the painting's corner, so the joints line up with the floor around.
      const one=document.createElement('canvas');one.width=one.height=square;
      const laid=one.getContext('2d',{willReadFrequently:true});
      laid.drawImage(image,tile[0]*k,tile[1]*k,square,square,0,0,square,square);
      const xs=outline?.map(point=>point[0]),ys=outline?.map(point=>point[1]);
      const [x,y,r]=round??[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2,Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))/2];
      const around=middling(x-r*1.6,y-r*1.6,r*3.2,(a,b)=>Math.hypot(a,b)>.68),own=middling(...tile,64);
      const data=laid.getImageData(0,0,one.width,one.height),gain=around.map((value,n)=>Math.max(.72,Math.min(1.2,value/own[n])));
      for(let i=0;i<data.data.length;i+=4)for(let n=0;n<3;n++)data.data[i+n]*=gain[n];
      laid.putImageData(data,0,0);
      // A round patch fades out at its edge, so the painting's own light runs on through it.
      const size=Math.ceil(r*2*k),soft=document.createElement('canvas');soft.width=soft.height=size;
      const s=soft.getContext('2d'),left=Math.round((x-r)*k),up=Math.round((y-r)*k);
      s.translate(-left,-up);s.fillStyle=s.createPattern(one,'repeat');s.fillRect(left,up,size,size);s.setTransform(1,0,0,1,0,0);
      if(round){
        const fade=s.createRadialGradient(size/2,size/2,size*.43,size/2,size/2,size/2);
        fade.addColorStop(0,'#000');fade.addColorStop(1,'#0000');
        s.globalCompositeOperation='destination-in';s.fillStyle=fade;s.fillRect(0,0,size,size);
      }
      c.drawImage(soft,left,up);
    }else if(copy){
      const [x,y,r]=round,[sx,sy,sr]=copy;
      c.drawImage(image,(sx-sr)*k,(sy-sr)*k,sr*2*k,sr*2*k,(x-r)*k,(y-r)*k,r*2*k,r*2*k);
    }
    c.restore();
  }
  return canvas;
}

/**
 * Build the standing pieces for `plan` over `image`, which covers `bounds` in squares of a `cols` by `rows` map.
 * `flame(group,x,y,z,size,scale)` lights a candle or fire. Returns the group, the furniture a click can land on,
 * `setWalls(pieces)` for the walls in play, and `setFog(level)` to dim what has not been seen.
 */
export function buildDiorama(plan,image,{cols,rows,bounds,flame}){
  const [x0,z0,x1,z1]=bounds,[across,down]=plan.size??[PLAN_WIDTH,PLAN_HEIGHT],scale=(x1-x0)/across;
  const px=value=>x0+value*scale,pz=value=>z0+value*(z1-z0)/down,len=value=>value*scale;
  // Sight is painted one dot to a square and multiplied over everything built here.
  const seen=document.createElement('canvas');seen.width=cols;seen.height=rows;
  const ink=seen.getContext('2d');ink.fillStyle='#fff';ink.fillRect(0,0,cols,rows);
  const fogMap=new THREE.CanvasTexture(seen);fogMap.flipY=false;fogMap.generateMipmaps=false;fogMap.minFilter=THREE.LinearFilter;
  const fogged=material=>{
    material.onBeforeCompile=shader=>{
      shader.uniforms.fogMap={value:fogMap};shader.uniforms.fogSize={value:new THREE.Vector2(cols,rows)};
      shader.vertexShader='varying vec2 fogAt;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nfogAt=(modelMatrix*vec4(transformed,1.)).xz;');
      shader.fragmentShader='uniform sampler2D fogMap;uniform vec2 fogSize;varying vec2 fogAt;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>','outgoingLight*=texture2D(fogMap,fogAt/fogSize).r;\n#include <opaque_fragment>');
    };
    return material;
  };
  const group=new THREE.Group(),furniture=new THREE.Group(),walls=new THREE.Group();
  group.add(furniture,walls);
  const chairs=placeChairs(plan);
  const patches=[...plan.patches??[]];
  if(plan.flags){
    const ring=(x,y,r)=>Array.from({length:16},(_,i)=>[x+Math.cos(i/8*Math.PI)*r,y+Math.sin(i/8*Math.PI)*r]);
    const standing=[...(plan.tables??[]).map(([x,y,r])=>ring(x,y,r)),...chairs.filter(chair=>!chair.moved).map(({x,y,r})=>ring(x,y,r+6))];
    for(const {moved,from,r} of chairs)if(moved)patches.push({circle:[...from,r+17],keep:standing,tile:plan.flags});
  }
  const picture=patches.length?cleanedUp(image,patches,across):image;
  const paint=new THREE.Texture(picture);
  paint.colorSpace=THREE.SRGBColorSpace;paint.anisotropy=8;paint.needsUpdate=true;
  // What stands up is a shade brighter than what lies flat, so the two read apart.
  const painted=fogged(new THREE.MeshBasicMaterial({map:paint,color:new THREE.Color().setScalar(1.08)}));
  const ground=fogged(new THREE.MeshBasicMaterial({map:paint,color:new THREE.Color().setScalar(.9)}));
  const flank=fogged(new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  const average=sampler(picture,bounds);
  const tops=[],sides=[],footprints=[],stones=new Map();
  // Soft shadows where things meet the floor, falling away from the painting's light.
  const shade=document.createElement('canvas');shade.width=cols*SHADE;shade.height=rows*SHADE;
  const dusk=shade.getContext('2d');
  const shadeMap=new THREE.CanvasTexture(shade);
  const gloom=new THREE.MeshBasicMaterial({map:shadeMap,transparent:true,opacity:.44,depthWrite:false});
  const shadows=new THREE.Mesh(new THREE.PlaneGeometry(cols,rows).rotateX(-Math.PI/2).translate(cols/2,.004,rows/2),gloom);
  group.add(shadows);
  function drawShadows(more=[]){
    dusk.clearRect(0,0,shade.width,shade.height);
    // Only the blur is wanted: each shape is drawn far off to the left and its shadow thrown back.
    const away=shade.width*2;
    dusk.shadowColor=dusk.fillStyle='#000';dusk.shadowBlur=SHADE*.45;dusk.shadowOffsetX=away;
    for(const {points,height} of [...footprints,...more]){
      const reach=Math.min(.42,height*.3);
      for(const step of [0,.5,1]){
        dusk.beginPath();
        for(const [x,z] of points)dusk.lineTo((x-SUN.x*reach*step)*SHADE-away,(z-SUN.y*reach*step)*SHADE);
        dusk.fill();
      }
    }
    shadeMap.needsUpdate=true;
  }
  const cast=(points,height)=>footprints.push({points,height});
  // Each fire is kept by the square it burns on, so none glows out of a place nobody has seen.
  const fires=[];
  const light=(x,y,z,size,scale)=>{
    const at=new THREE.Group();group.add(at);fires.push({at,x,z});
    flame(at,x,y,z,size,scale);
  };

  /** Lay the painting over a flat or rounded surface, straight down from above. */
  const drape=geometry=>{
    const position=geometry.attributes.position,uv=geometry.attributes.uv;
    for(let i=0;i<position.count;i++)uv.setXY(i,(position.getX(i)-x0)/(x1-x0),1-(position.getZ(i)-z0)/(z1-z0));
    return geometry;
  };
  const flatShape=(points,y,holes=[])=>{
    const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
    for(const hole of holes)shape.holes.push(new THREE.Path(hole.map(([x,z])=>new THREE.Vector2(x,-z))));
    return drape(new THREE.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,y,0));
  };
  /** Upright faces round an outline, lit from the painting's side and darker towards the floor. */
  const skirt=(points,base,top,colour,low=.55)=>{
    const positions=[],colours=[];
    const [cx,cz]=points.reduce(([a,b],[x,z])=>[a+x/points.length,b+z/points.length],[0,0]);
    for(let i=0;i<points.length;i++){
      const [ax,az]=points[i],[bx,bz]=points[(i+1)%points.length];
      let nx=bz-az,nz=ax-bx;const length=Math.hypot(nx,nz)||1;nx/=length;nz/=length;
      if((ax-cx)*nx+(az-cz)*nz<0){nx=-nx;nz=-nz;}
      const light=.58+.28*(nx*SUN.x+nz*SUN.y);
      const upper=colour.clone().multiplyScalar(light),lower=upper.clone().multiplyScalar(low);
      for(const [x,y,z,shade] of [[ax,base,az,lower],[bx,base,bz,lower],[bx,top,bz,upper],[ax,base,az,lower],[bx,top,bz,upper],[ax,top,az,upper]]){
        positions.push(x,y,z);colours.push(shade.r,shade.g,shade.b);
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
    return geometry;
  };
  /** A flat top of one colour. */
  const lid=(points,y,colour)=>{
    const flat=flatShape(points,y),geometry=flat.toNonIndexed(),colours=[];
    flat.dispose();geometry.deleteAttribute('uv');geometry.deleteAttribute('normal');
    for(let i=0;i<geometry.attributes.position.count;i++)colours.push(colour.r,colour.g,colour.b);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
    return geometry;
  };
  /** A plain coloured piece, for what the painting has no top to give. */
  const block=(points,base,top,colour,low=.75)=>{sides.push(skirt(points,base,top,colour,low),lid(points,top,colour));};
  /** A piece of laid stone; a `paved` one shows its courses on top too. */
  const stone=(points,base,top,kind,paved=false)=>{
    const positions=[],colours=[],uvs=[];
    const [cx,cz]=points.reduce(([a,b],[x,z])=>[a+x/points.length,b+z/points.length],[0,0]);
    let along=0;
    for(let i=0;i<points.length;i++){
      const [ax,az]=points[i],[bx,bz]=points[(i+1)%points.length],length=Math.hypot(bx-ax,bz-az)||1;
      let nx=(bz-az)/length,nz=(ax-bx)/length;
      if((ax-cx)*nx+(az-cz)*nz<0){nx=-nx;nz=-nz;}
      const upper=.74+.3*(nx*SUN.x+nz*SUN.y),lower=upper*.68;
      for(const [x,y,z,u,light] of [[ax,base,az,0,lower],[bx,base,bz,length,lower],[bx,top,bz,length,upper],[ax,base,az,0,lower],[bx,top,bz,length,upper],[ax,top,az,0,upper]]){
        positions.push(x,y,z);uvs.push(along+u,y);colours.push(light,light,light);
      }
      along+=length;
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
    if(!stones.has(kind))stones.set(kind,[]);
    stones.get(kind).push(geometry);
    if(paved){
      const flat=flatShape(points,top),slab=flat.toNonIndexed(),at=slab.attributes.position,across=[];
      flat.dispose();slab.deleteAttribute('normal');
      for(let i=0;i<at.count;i++)slab.attributes.uv.setXY(i,at.getX(i),at.getZ(i));
      for(let i=0;i<at.count*3;i++)across.push(.88);
      slab.setAttribute('color',new THREE.Float32BufferAttribute(across,3));
      stones.get(kind).push(slab);
    }else sides.push(lid(points,top,new THREE.Color(STONES[kind].top)));
    if(base<.1)cast(points,top);
  };
  /** A solid piece: its painted top, and sides in its own colour. */
  const solid=(points,height,colour=average(points),base=0)=>{
    if(!base)cast(points,height);
    tops.push(flatShape(points,height));
    sides.push(skirt(points,base,height,colour));
  };
  /** A table or seat: a lit edge, and shadow underneath down to the floor. */
  const onLegs=(points,height,colour=average(points))=>{
    cast(points,height);
    tops.push(flatShape(points,height));
    const lip=Math.max(0,height-.09);
    sides.push(skirt(points,lip,height,colour,.9),skirt(points,0,lip,colour.clone().multiplyScalar(.22),.7));
  };
  const timber=new THREE.Color(0x6a4026);
  /** A straight beam between two points in space. */
  const beam=(from,to,thick,colour=timber)=>{
    const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),along=b.clone().sub(a);
    const geometry=new THREE.BoxGeometry(thick,along.length(),thick).toNonIndexed();
    const normal=geometry.attributes.normal,colours=[];
    const turn=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),along.clone().normalize());
    for(let i=0;i<normal.count;i++){
      const face=new THREE.Vector3().fromBufferAttribute(normal,i).applyQuaternion(turn);
      const shade=colour.clone().multiplyScalar(.7+.3*face.y+.2*(face.x*SUN.x+face.z*SUN.y));
      colours.push(shade.r,shade.g,shade.b);
    }
    geometry.deleteAttribute('normal');geometry.deleteAttribute('uv');
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
    geometry.applyQuaternion(turn).translate(...a.add(b).multiplyScalar(.5).toArray());
    sides.push(geometry);
  };
  const point=([x,z])=>[px(x),pz(z)];
  const holes=(plan.pits??[]).map(({x,y,inner})=>circle(px(x),pz(y),len(inner),48));
  // A gallery's open middle shows the floor below, so it is dropped under the rest.
  const well=plan.sunk?.outline.map(point);
  if(well)holes.push(well);
  group.add(new THREE.Mesh(flatShape(rectangle(x0,z0,x1,z1),0,holes),ground));
  if(well){
    tops.push(flatShape(well,-plan.sunk.depth));
    sides.push(skirt(well,-plan.sunk.depth,0,timber,.3));
  }
  // Columns hold a gallery up from the floor below.
  for(const [x,y,r=13,height=.75] of plan.columns??[])solid(circle(px(x),pz(y),len(r),8),height,timber,-(plan.sunk?.depth??0));
  // Handrails run along a line of points, on a baluster each square.
  for(const line of plan.rails??[])for(let i=1;i<line.length;i++){
    const [ax,az]=point(line[i-1]),[bx,bz]=point(line[i]),steps=Math.max(1,Math.round(Math.hypot(bx-ax,bz-az)));
    beam([ax,.36,az],[bx,.36,bz],.08);
    for(let k=0;k<steps;k++){const x=ax+(bx-ax)*k/steps,z=az+(bz-az)*k/steps;beam([x,0,z],[x,.36,z],.07);}
  }
  // Beds: a low mattress with a board at its head.
  for(const [x1,y1,x2,y2,head] of plan.beds??[]){
    onLegs(rectangle(px(x1),pz(y1),px(x2),pz(y2)),.3);
    const board=head==='n'?[x1,y1,x2,y1+9]:head==='s'?[x1,y2-9,x2,y2]:head==='w'?[x1,y1,x1+9,y2]:[x2-9,y1,x2,y2];
    solid(rectangle(px(board[0]),pz(board[1]),px(board[2]),pz(board[3])),.6,timber,.3);
  }

  for(const [x,y,r,height=.44] of plan.tables??[])onLegs(circle(px(x),pz(y),len(r)),height);
  for(const [x1,y1,x2,y2,height=.44] of plan.benches??[])onLegs(rectangle(px(x1),pz(y1),px(x2),pz(y2)),height);
  // A chair faces its table: a low seat, and a back standing on the far side.
  for(const {x,y,r,away,moved} of chairs){
    const painted=average(circle(px(x),pz(y),len(r),10)),colour=moved?painted.clone().lerp(timber,.55):painted;
    const seat=circle(px(x),pz(y),len(r),10);
    if(moved){
      // Its own paint is gone from under it, so it gets a plain seat with a cushion.
      block(seat,.17,.24,colour,.8);
      sides.push(lid(circle(px(x),pz(y),len(r*.62),10),.246,colour.clone().multiplyScalar(1.35)));
      for(const a of [.8,2.35,3.95,5.5]){const lx=px(x+Math.cos(a)*r*.6),lz=pz(y+Math.sin(a)*r*.6);beam([lx,0,lz],[lx,.18,lz],.06);}
      cast(seat,.24);
    }else onLegs(seat,.24,colour);
    const arc=[];
    for(let i=0;i<=6;i++){const a=away-1+i/3;arc.push([px(x+Math.cos(a)*r),pz(y+Math.sin(a)*r)]);}
    for(let i=6;i>=0;i--){const a=away-1+i/3;arc.push([px(x+Math.cos(a)*(r-7)),pz(y+Math.sin(a)*(r-7))]);}
    tops.push(flatShape(arc,.6));sides.push(skirt(arc,.24,.6,colour.clone().multiplyScalar(.85),.8));
  }
  for(const [x1,y1,x2,y2,height] of plan.boxes??[])solid(rectangle(px(x1),pz(y1),px(x2),pz(y2)),height);
  for(const [height,...points] of plan.shapes??[])solid(points.map(point),height);
  for(const [x,y,r,height] of plan.rounds??[])solid(circle(px(x),pz(y),len(r),14),height);
  for(const [x,y,r=12] of plan.stools??[])stoolAt({beam,block,cast},px(x),pz(y),len(r));
  for(const [x,y,r=13,height=1.3] of plan.posts??[]){
    const foot=circle(px(x),pz(y),len(r),8);
    solid(foot,height,timber);
  }
  // Casks lying on their sides, running east to west.
  for(const [x1,y1,x2,y2,squash=1] of plan.casks??[]){
    const length=len(x2-x1),radius=len(y2-y1)/2,x=px((x1+x2)/2),z=pz((y1+y2)/2);
    const barrel=new THREE.CylinderGeometry(radius,radius,length,14,1,true).rotateZ(Math.PI/2).scale(1,squash,1).translate(x,radius*squash,z);
    tops.push(drape(barrel.toNonIndexed()));barrel.dispose();
    // Each end is a hoop, a head and a bung.
    for(const [end,out] of [[px(x1),-1],[px(x2),1]])for(const [size,shade,proud] of [[1,.45,0],[.84,.95,.004],[.2,.4,.008]]){
      const cap=new THREE.CircleGeometry(radius*size,14).rotateY(out*Math.PI/2).scale(1,squash,1).translate(end+out*proud,radius*squash,z).toNonIndexed();
      const colour=timber.clone().multiplyScalar(shade),colours=[];
      for(let i=0;i<cap.attributes.position.count;i++)colours.push(colour.r,colour.g,colour.b);
      cap.deleteAttribute('normal');cap.deleteAttribute('uv');
      cap.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));sides.push(cap);
    }
  }
  // Flights of steps climbing towards `way`: n, s, e or w.
  for(const [x1,y1,x2,y2,way,rise=1,steps=7] of plan.stairs??[])for(let i=0;i<steps;i++){
    const a=i/steps,b=(i+1)/steps;
    const box=way==='n'?[x1,y2-(y2-y1)*b,x2,y2-(y2-y1)*a]:way==='s'?[x1,y1+(y2-y1)*a,x2,y1+(y2-y1)*b]:
      way==='w'?[x2-(x2-x1)*b,y1,x2-(x2-x1)*a,y2]:[x1+(x2-x1)*a,y1,x1+(x2-x1)*b,y2];
    solid(rectangle(px(box[0]),pz(box[1]),px(box[2]),pz(box[3])),rise*b);
  }
  // Spiral stairs: wedges winding up, round a newel post.
  for(const [x,y,r,from=0,sweep=5.2,rise=1.4] of plan.spirals??[]){
    const colour=average(circle(px(x),pz(y),len(r),12)),steps=11;
    for(let i=0;i<steps;i++){
      const wedge=[[px(x),pz(y)]];
      for(let k=0;k<=3;k++){const a=from+sweep*(i+k/3)/steps;wedge.push([px(x+Math.cos(a)*r),pz(y+Math.sin(a)*r)]);}
      const top=rise*(i+1)/steps;
      tops.push(flatShape(wedge,top));sides.push(skirt(wedge,Math.max(0,top-.2),top,colour.clone().multiplyScalar(.75),.7));
    }
    beam([px(x),0,pz(y)],[px(x),rise+.25,pz(y)],.16);
  }
  for(const [from,to,thick=.12] of plan.beams??[])beam([px(from[0]),from[1],pz(from[2])],[px(to[0]),to[1],pz(to[2])],thick);

  // Hearths, built facing `facing`: u runs along the front and v out into the room.
  for(const {at:[x,y],facing:[fx,fy],width,depth,tall=1.7,apron=0,open=false,flue,trophy,kind='cream'} of plan.fireplaces??[]){
    const face=new THREE.Vector2(fx,fy).normalize(),cx=px(x),cz=pz(y),W=len(width)/2,D=len(depth)/2;
    const place=(u,v)=>[cx-face.y*u+face.x*v,cz+face.x*u+face.y*v];
    const spot=(u,h,v)=>{const [a,b]=place(u,v);return [a,h,b];};
    const rect=(u1,u2,v1,v2)=>[place(u1,v1),place(u2,v1),place(u2,v2),place(u1,v2)];
    const jamb=open?.3:.84,side=.3,wood=new THREE.Color(0x8a5636);
    stone(rect(-W-.12,W+.12,-D,D+len(apron)),0,.05,kind,true);
    sides.push(lid(rect(-W+side,W-side,-D+.18,D),.056,soot));
    stone(rect(-W,W,-D,-D+.18),0,open?.3:jamb,kind);
    stone(rect(-W,-W+side,-D+.18,D),0,jamb,kind);
    stone(rect(W-side,W,-D+.18,D),0,jamb,kind);
    block(rect(-W+side,W-side,-D+.18,-D+.21),0,open?.28:jamb,soot,1);
    if(!open){
      // The shelf stops short of the jambs, so the fire shows under it from above.
      const front=-D+D*1.05,lip=D*.45;
      block(rect(-W-.1,W+.1,-D,lip),jamb,jamb+.14,wood);
      stone(rect(-W+.24,W-.24,-D,front),jamb+.14,tall,kind);
      sides.push(lid(rect(-W+.46,W-.46,-D+.12,front-.14),tall+.006,soot));
      // A mug and a candlestick's worth of clutter on the shelf.
      for(const [u,h,colour] of [[-W+.14,.16,brass],[-W+.34,.1,bone],[W-.2,.2,brass]])block(rect(u-.05,u+.05,lip-.12,lip-.02),jamb+.14,jamb+.14+h,colour);
      const hy=jamb+.62;
      if(trophy==='dragon'){
        const red=new THREE.Color(0xd9482e),deep=new THREE.Color(0xa8301f);
        block(rect(-.3,.3,front,front+.05),hy-.32,hy+.3,brass);
        block(rect(-.24,.24,front+.05,front+.36),hy-.22,hy+.18,red);
        block(rect(-.14,.14,front+.36,front+.72),hy-.22,hy-.01,deep);
        for(const s of [-1,1]){
          block(rect(s*.15-.04,s*.15+.04,front+.36,front+.39),hy+.04,hy+.12,new THREE.Color(0xffd23a),1);
          beam(spot(s*.18,hy+.14,front+.2),spot(s*.52,hy+.42,front+.14),.11,bone);
          beam(spot(s*.52,hy+.42,front+.14),spot(s*.6,hy+.36,front+.54),.075,bone);
          beam(spot(s*.22,hy-.02,front+.14),spot(s*.46,hy+.06,front+.06),.09,red);
        }
      }else if(trophy==='bear'){
        const fur=new THREE.Color(0x8a5c38);
        block(rect(-.26,.26,front,front+.05),hy-.28,hy+.26,wood);
        block(rect(-.2,.2,front+.05,front+.32),hy-.2,hy+.18,fur);
        block(rect(-.1,.1,front+.32,front+.52),hy-.18,hy-.02,new THREE.Color(0xc49a6c));
        block(rect(-.045,.045,front+.52,front+.56),hy-.08,hy-.01,soot);
        for(const s of [-1,1]){
          block(rect(s*.17-.06,s*.17+.06,front+.1,front+.18),hy+.18,hy+.3,fur);
          block(rect(s*.1-.025,s*.1+.025,front+.32,front+.34),hy+.03,hy+.09,soot);
        }
      }
    }
    if(flue){
      const far=-D-len(flue.depth),half=W*.55;
      stone(rect(-half,half,far,-D),0,flue.height,kind);
      sides.push(lid(rect(-half+.22,half-.22,far+.18,-D-.14),flue.height+.006,soot));
    }
    // Two crossed logs on a bed of embers, and the fire over them.
    const log=new THREE.Color(0x5a3620),reach=Math.min(.55,W-side-.08);
    sides.push(lid(rect(-reach,reach,-.08,.2),.062,new THREE.Color(0xc4481a)));
    beam(spot(-reach,.12,-.04),spot(reach*.9,.2,.18),.14,log);
    beam(spot(-reach*.85,.2,.2),spot(reach,.12,-.06),.14,log);
    for(const [u,size] of [[-reach*.55,1.3],[0,1.8],[reach*.55,1.3]]){
      const [a,b]=place(u,open?.08:D*.55);
      light(a,size/3,b,.55,size);
    }
  }
  // Candle wheels: a brass ring on a stem, standing on whatever is under it.
  for(const [x,y,r,base=0] of plan.chandeliers??[]){
    const cx=px(x),cz=pz(y),R=len(r),h=base+(base?.14:.56),count=r>25?6:4;
    block(circle(cx,cz,base?.1:.2,8),base,base+.05,iron);
    beam([cx,base,cz],[cx,h,cz],.07,iron);
    block(circle(cx,cz,.08,8),h-.04,h+.05,brass);
    for(let i=0;i<12;i++){
      const a=i/12*Math.PI*2,b=(i+1)/12*Math.PI*2;
      beam([cx+Math.cos(a)*R,h,cz+Math.sin(a)*R],[cx+Math.cos(b)*R,h,cz+Math.sin(b)*R],.06,brass);
    }
    for(let i=0;i<count;i++){
      const a=(i+.5)/count*Math.PI*2,ax=cx+Math.cos(a)*R,az=cz+Math.sin(a)*R;
      beam([cx,h,cz],[ax,h,az],.035,brass);
      block(circle(ax,az,.045,6),h,h+.17,wax);
      light(ax,h+.31,az,.12);
    }
    if(!base)cast(circle(cx,cz,.22,8),h);
  }
  // Stalagmites and boulders, tapering in three tiers that wear their own paint.
  for(const [x,y,r,height=.8] of plan.rocks??[]){
    const colour=average(circle(px(x),pz(y),len(r),8));
    [1,.68,.38].forEach((size,i)=>solid(circle(px(x),pz(y),len(r)*size,7),height*(i+1)/3,colour,height*i/3));
  }
  // Campfires: a ring of stones round two crossed logs.
  for(const [x,y,r=26] of plan.fires??[]){
    const cx=px(x),cz=pz(y),R=len(r),log=new THREE.Color(0x5a3620);
    sides.push(lid(circle(cx,cz,R*.75,10),.02,new THREE.Color(0x2a140c)));
    for(let i=0;i<9;i++){const a=i/9*Math.PI*2;block(circle(cx+Math.cos(a)*R,cz+Math.sin(a)*R,R*.24,6),0,.1,new THREE.Color(0x6f6a66));}
    for(const turn of [.6,2.3])beam([cx-Math.cos(turn)*R*.7,.07,cz-Math.sin(turn)*R*.7],[cx+Math.cos(turn)*R*.7,.13,cz+Math.sin(turn)*R*.7],.09,log);
    light(cx,.3,cz,.4,1.8);
  }
  // Standing torches where the paintings have lamps along the walls.
  for(const [x,y] of plan.torches??[]){
    const cx=px(x),cz=pz(y),wood=new THREE.Color(0x8a5636);
    block(circle(cx,cz,.17,8),0,.06,iron);
    beam([cx,0,cz],[cx,.74,cz],.11,wood);
    block(circle(cx,cz,.12,8),.68,.79,iron);
    block(circle(cx,cz,.085,8),.79,.87,bone);
    cast(circle(cx,cz,.14,8),.8);
    light(cx,1.05,cz,.2,1.5);
  }
  // Lantern heads for the street lamps, on top of their posts.
  for(const [x,y,h=1.4] of plan.lanterns??[]){
    const cx=px(x),cz=pz(y),square=s=>rectangle(cx-s,cz-s,cx+s,cz+s);
    block(square(.16),h,h+.05,iron);
    block(square(.1),h+.05,h+.3,new THREE.Color(0xffd98a).multiplyScalar(1.6),1);
    for(const a of [-.11,.11])for(const b of [-.11,.11])beam([cx+a,h+.05,cz+b],[cx+a,h+.3,cz+b],.035,iron);
    block(square(.18),h+.3,h+.36,iron);
    block(square(.06),h+.36,h+.43,iron);
    light(cx,h+.1,cz,.55,0);
  }
  // A horse, from its tail to its nose.
  for(const [from,to] of plan.horses??[]){
    const [ax,az]=point(from),[bx,bz]=point(to),length=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/length,uz=(bz-az)/length;
    const at=(along,h,across=0)=>[ax+ux*along*length-uz*across,h,az+uz*along*length+ux*across];
    const hide=new THREE.Color(0x9a6a42),mane=new THREE.Color(0x2e2019),white=new THREE.Color(0xe8ddcc);
    for(const along of [.14,.55])for(const across of [-.14,.14])beam(at(along,0,across),at(along,.5,across),.09,hide);
    beam(at(.08,.6),at(.6,.6),.42,hide);
    beam(at(.1,.62),at(.22,.62),.44,white);
    beam(at(.28,.82),at(.46,.82),.3,new THREE.Color(0x5a3420));
    beam(at(.58,.66),at(.84,.62),.2,hide);
    beam(at(.6,.77),at(.84,.73),.07,mane);
    beam(at(.83,.65),at(1,.36),.17,hide);
    for(const across of [-.07,.07])beam(at(.84,.7,across),at(.82,.84,across),.05,hide);
    beam(at(.08,.66),at(-.08,.24),.1,mane);
    cast([at(0,0,-.22),at(.75,0,-.22),at(.75,0,.22),at(0,0,.22)].map(([x,,z])=>[x,z]),.6);
  }

  // Shafts: a raised stone lip, and the wall of the drop going down into the dark.
  for(const {x,y,inner,outer,lip=.3} of plan.pits??[]){
    const cx=px(x),cz=pz(y),near=len(inner),far=len(outer),depth=7;
    const stone=average(circle(cx,cz-(near+far)/2,(far-near)/3,8));
    tops.push(flatShape(circle(cx,cz,far,48),lip,[circle(cx,cz,near,48)]));
    sides.push(skirt(circle(cx,cz,far,48),0,lip,stone,.75));
    const bricks=masonry();bricks.repeat.set(24,depth*1.4);
    const shaft=new THREE.CylinderGeometry(near,near,depth+lip,48,14,true).translate(cx,(lip-depth)/2,cz).toNonIndexed();
    const position=shaft.attributes.position,colours=new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++){
      const shade=Math.max(0,1+(position.getY(i)-lip)/(depth*.6))**1.6;
      colours.fill(shade,i*3,i*3+3);
    }
    shaft.setAttribute('color',new THREE.BufferAttribute(colours,3));
    group.add(new THREE.Mesh(shaft,fogged(new THREE.MeshBasicMaterial({map:bricks,vertexColors:true,side:THREE.BackSide}))));
    const bottom=new THREE.Mesh(new THREE.CircleGeometry(near,48).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x020203}));
    bottom.position.set(cx,-depth,cz);group.add(bottom);
  }

  for(const [geometries,material] of [[tops,painted],[sides,flank]]){
    if(!geometries.length)continue;
    const loose=geometries.map(geometry=>{
      const plain=geometry.index?geometry.toNonIndexed():geometry;
      if(plain!==geometry)geometry.dispose();
      plain.deleteAttribute('normal');
      return plain;
    });
    furniture.add(new THREE.Mesh(mergeGeometries(loose),material));
    for(const geometry of loose)geometry.dispose();
  }
  for(const [kind,geometries] of stones)furniture.add(new THREE.Mesh(mergeGeometries(geometries),
    fogged(new THREE.MeshBasicMaterial({map:masonry(STONES[kind].courses),vertexColors:true,side:THREE.DoubleSide}))));
  for(const geometries of stones.values())for(const geometry of geometries)geometry.dispose();
  const life=buildLife(plan,{px,pz,cast,light,material:flank});
  group.add(life.group);
  drawShadows();

  // ---- walls ----
  const inner=fogged(new THREE.MeshBasicMaterial({map:plan.stone?masonry():plaster(),vertexColors:true}));
  // A cave or a keep is capped in stone, a house in timber.
  const trim=plan.trim==='stone'?new THREE.Color(0x57514c):timber;
  /** Raise these lengths of wall, each `{ax,az,bx,bz,height}` in squares. */
  function setWalls(pieces){
    for(const child of [...walls.children]){child.geometry.dispose();walls.remove(child);}
    const faces=[],edges=[];
    for(const {ax,az,bx,bz,height} of pieces){
      const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
      if(!height||!length)continue;
      const nx=-dz/length*THICK/2,nz=dx/length*THICK/2,ex=dx/length*THICK/2,ez=dz/length*THICK/2;
      const footprint=[[ax-ex+nx,az-ez+nz],[bx+ex+nx,bz+ez+nz],[bx+ex-nx,bz+ez-nz],[ax-ex-nx,az-ez-nz]];
      edges.push(skirt(footprint,0,height,trim,.8));
      const cap=flatShape(footprint,height),shade=trim.clone().multiplyScalar(1.5),colours=[];
      for(let i=0;i<cap.attributes.position.count;i++)colours.push(shade.r,shade.g,shade.b);
      cap.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
      cap.deleteAttribute('uv');
      const loose=cap.toNonIndexed();cap.dispose();loose.deleteAttribute('normal');edges.push(loose);
      // Both broad faces wear plaster and timber, shaded by which way they look.
      for(const side of [1,-1]){
        const face=new THREE.PlaneGeometry(length,height).toNonIndexed();
        const uv=face.attributes.uv,along=(ax*dx+az*dz)/length;
        for(let i=0;i<uv.count;i++)uv.setXY(i,along+uv.getX(i)*length,uv.getY(i)*(height/TALL));
        const light=.72+.22*(-dz/length*side*SUN.x+dx/length*side*SUN.y);
        face.setAttribute('color',new THREE.Float32BufferAttribute(new Array(face.attributes.position.count*3).fill(light),3));
        face.rotateY(-Math.atan2(dz,dx)+(side<0?Math.PI:0)).translate((ax+bx)/2+nx*side*1.08,height/2,(az+bz)/2+nz*side*1.08);
        face.deleteAttribute('normal');faces.push(face);
      }
    }
    drawShadows(pieces.filter(({ax,az,bx,bz,height})=>height&&Math.hypot(bx-ax,bz-az)).map(({ax,az,bx,bz,height})=>{
      const length=Math.hypot(bx-ax,bz-az),nx=-(bz-az)/length*THICK/2,nz=(bx-ax)/length*THICK/2;
      return {points:[[ax+nx,az+nz],[bx+nx,bz+nz],[bx-nx,bz-nz],[ax-nx,az-nz]],height};
    }));
    for(const [geometries,material] of [[faces,inner],[edges,flank]]){
      if(!geometries.length)continue;
      walls.add(new THREE.Mesh(mergeGeometries(geometries),material));
      for(const geometry of geometries)geometry.dispose();
    }
  }
  /** `level(x,z)` is how brightly a square shows: 1 in sight, less if only remembered, 0 if never seen. */
  let fogStamp='';
  function setFog(level){
    const values=[];
    for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)values.push(Math.round(level(x,z)*255));
    const stamp=values.join();
    if(stamp===fogStamp)return;
    fogStamp=stamp;
    for(const {at,x,z} of fires)at.visible=level(Math.floor(x),Math.floor(z))>0;
    life.seen((x,z)=>level(Math.floor(x),Math.floor(z))>0);
    const data=ink.createImageData(cols,rows);
    for(let i=0;i<values.length;i++){data.data.fill(values[i],i*4,i*4+3);data.data[i*4+3]=255;}
    ink.putImageData(data,0,0);fogMap.needsUpdate=true;
  }
  return {group,furniture,walls,setWalls,setFog,setTaken:life.taken,tick:life.tick,dispose(){fogMap.dispose();shadeMap.dispose();for(const material of [painted,ground,gloom,flank,inner])material.dispose();}};
}
