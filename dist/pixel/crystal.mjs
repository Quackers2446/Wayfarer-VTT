// Crystal caverns in bloom: faceted floors, walls of standing prisms, flowers cut from crystal in every
// colour, two clusters of prisms meeting at a ruby, nests of eggs and crystal dragons by the hundred. The
// dragons here are scenery; the ones that fight are monsters.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

/** Walls are drawn this many squares past the ground the party knows. */
const REACH=3;
const FLYERS=96,MOTES=420,SPAN=36;
/** How big the ruby is, and how high the roof hangs over a passage and a side cave, in squares. */
const GEM=1.3,PASSAGE=3.2,CHAMBER=4.8,SHAFT=10;

/** A number from 0 to 1 that depends only on the square, so the crystals stay put when rebuilt. */
const chance=(x,z,n)=>{
  let h=Math.imul(x+101,374761393)^Math.imul(z+53,668265263)^Math.imul(n+7,2246822519);
  h=Math.imul(h^h>>>13,1274126177);
  return((h^h>>>16)>>>0)/4294967296;
};
// Cool stones as they come out of the ground: aquamarine, amazonite, fluorite, moss agate, quartz,
// celestite, sapphire, iolite, amethyst and lilac.
const HUES=[0x8ecfd0,0x6fb3a6,0x93bea0,0xa9bfa4,0xdbe8ea,0xa8c6de,0x6489b8,0x7d7fb4,0x9480b4,0xbcb0d4];
const hue=roll=>HUES[Math.floor(roll*HUES.length)%HUES.length];

// ---------- painted facets ----------
/** Cut faces that meet without a seam: each cell of a jittered grid is split into lit and shaded halves. */
const facets=(ramp,edge,glint,cells,seed,accents=[])=>(c,size)=>{
  const points=[];
  for(let j=0;j<cells;j++)for(let i=0;i<cells;i++)points.push([(i+.15+chance(i,j,seed)*.7)*size/cells,(j+.15+chance(i,j,seed+1)*.7)*size/cells,
    chance(i,j,seed+2),chance(i,j,seed+3)*Math.PI*2]);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let first=1e9,second=1e9,best=null,across=0,down=0;
    for(const point of points){
      // The nearest copy of the point, so the tile wraps.
      const dx=((x-point[0])%size+size*1.5)%size-size/2,dy=((y-point[1])%size+size*1.5)%size-size/2,d=Math.hypot(dx,dy);
      if(d<first){second=first;first=d;best=point;across=dx;down=dy;}else if(d<second)second=d;
    }
    const half=Math.cos(Math.atan2(down,across)-best[3])>0;
    const step=Math.min(ramp.length-1,Math.floor(best[2]*(ramp.length-1))+(half?1:0));
    const roll=chance(Math.round(best[0]),Math.round(best[1]),seed+5);
    const stone=accents.length&&roll<.34?accents[Math.floor(roll/.34*accents.length)]:ramp;
    c.fillStyle=second-first<1.1?edge:chance(x,y,seed+4)>.993?glint:stone[step];
    c.fillRect(x,y,1,1);
  }
};

/** The stone of a crystal place. `painted(draw,width,height)` is the board's own canvas texture. */
export function crystalMaterials(painted){
  const cut=(ramp,edge,glint,cells,seed,size,glow,accents,options={})=>{
    const map=painted(c=>facets(ramp,edge,glint,cells,seed,accents)(c,size),size);
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    // Lit a little from within.
    return new THREE.MeshLambertMaterial({map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:glow,...options});
  };
  return {
    // Quiet underfoot, so tokens and the path markings read against it: slate, veined with other minerals.
    floor:cut(['#2f3c46','#35434d','#3b4a53','#41515a'],'#4f626b','#dcf0f2',7,11,48,.1,
      [['#2a403f','#304847','#36504e','#3d5855'],['#39374c','#403e55','#47455e','#4e4c67'],['#35443b','#3c4c42','#435449','#4a5c50']],{vertexColors:true}),
    // Raised ledges are paler than the floor below, so their edges show from above.
    ledge:cut(['#465b63','#50666e','#5a7078','#647b82'],'#7f979c','#dcf0f2',7,17,48,.12,
      [['#43605a','#4c6a63','#56756d','#607f77'],['#53536c','#5d5d77','#676781','#71718c']],{vertexColors:true}),
    wall:cut(['#355260','#436674','#547b87','#69929b'],'#93b4ba','#e8fbff',5,23,32,.16,
      [['#484766','#585779','#69688c','#7c7ba0'],['#38594f','#466c60','#568073','#6a9686']]),
    cap:cut(['#6b8b98','#7c9ca8','#8eaeb8','#a2c0c8'],'#d4ecf0','#ffffff',5,31,32,.16),
    carved:cut(['#52707c','#62828e','#7496a0','#88aab2'],'#c2dee2','#ffffff',4,41,16,.16),
  };
}

// ---------- shared shapes ----------
let made=null;
/** A hexagonal prism with a point on it, one tall and one wide, standing on the ground. */
function prism(){
  const shaft=new THREE.CylinderGeometry(.5,.56,.74,6,1,true).translate(0,.37,0),tip=new THREE.ConeGeometry(.5,.26,6).translate(0,.87,0);
  const whole=mergeGeometries([shaft.toNonIndexed(),tip.toNonIndexed()]);
  shaft.dispose();tip.dispose();
  whole.computeVertexNormals();
  return whole;
}
/** A six-sided shaft one tall and one wide, standing on the ground: what a wall is made of. */
function column(){
  const shaft=new THREE.CylinderGeometry(.5,.5,1,6).translate(0,.5,0),flat=shaft.toNonIndexed();
  shaft.dispose();flat.computeVertexNormals();
  return flat;
}
/** A flower cut from crystal: seven long petals lying open and five short ones standing inside them. */
function blossom(){
  const petals=[];
  for(const [count,long,wide,up,turn] of [[7,.32,.12,.34,0],[5,.21,.085,1,.45]])for(let i=0;i<count;i++)
    petals.push(new THREE.OctahedronGeometry(1).scale(wide,.03,long/2+.04).translate(0,0,long/2+.02).rotateX(-up).rotateY(turn+i/count*Math.PI*2).translate(0,.04,0));
  const whole=mergeGeometries(petals);
  for(const petal of petals)petal.dispose();
  whole.computeVertexNormals();
  return whole;
}
/** A dragon about a square long, facing +z, standing on the ground: flat facets, with blades down its back. */
function dragonBody(){
  const parts=[
    new THREE.OctahedronGeometry(1).scale(.17,.15,.34).translate(0,.24,0),
    new THREE.CylinderGeometry(.05,.085,.36,5).rotateX(.75).translate(0,.4,.33),
    new THREE.ConeGeometry(.095,.26,5).rotateX(Math.PI/2).translate(0,.53,.52),
    new THREE.ConeGeometry(.085,.62,5).rotateX(-Math.PI/2-.16).translate(0,.2,-.58),
  ];
  for(const side of [-1,1]){
    parts.push(new THREE.ConeGeometry(.025,.19,4).rotateX(-.9).translate(side*.055,.63,.39));
    for(const z of [.17,-.17])parts.push(new THREE.ConeGeometry(.04,.22,4).rotateX(Math.PI).translate(side*.12,.11,z));
  }
  [.19,.04,-.12,-.3].forEach((z,i)=>parts.push(new THREE.ConeGeometry(.04,.17-i*.02,4).rotateX(-.35).translate(0,.41-i*.035,z)));
  const flat=parts.map(part=>part.index?part.toNonIndexed():part);
  const whole=mergeGeometries(flat);
  for(const part of [...parts,...flat])part.dispose();
  whole.computeVertexNormals();
  return whole;
}
/** One wing, spread out toward +x from its shoulder. The other is its mirror. */
function dragonWing(side){
  const shoulder=[0,0,.1],wrist=[.46,.1,.12],tip=[.92,.04,-.12],web=[.52,.02,-.34],hip=[.08,-.02,-.24];
  const faces=[shoulder,wrist,web, wrist,tip,web, shoulder,web,hip];
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(faces.flatMap(([x,y,z])=>[x*side,y,z]),3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(faces.length*2,2));
  geometry.computeVertexNormals();
  return geometry;
}
function shapes(){
  if(made)return made;
  const gleam=(color,glow,options={})=>new THREE.MeshPhongMaterial({color,emissive:glow,specular:0xffffff,shininess:80,flatShading:true,...options});
  made={
    prism:prism(),body:dragonBody(),left:dragonWing(-1),right:dragonWing(1),
    egg:new THREE.SphereGeometry(.12,7,6).scale(1,1.4,1).translate(0,.16,0),
    ring:new THREE.CylinderGeometry(.46,.5,.09,9).translate(0,.045,0),
    column:column(),bloom:blossom(),
    heart:new THREE.IcosahedronGeometry(.075,0).translate(0,.09,0),
    pollen:gleam(0xeef8ff,0x4a7480),
    stem:gleam(0x5f9478,0x0c2a20),
    // White, so each instance's own colour comes through.
    stone:gleam(0xffffff,0x122630),
    // Walls take a dimmer face than what stands in front of them, or a lamp close by bleaches them.
    rock:gleam(0x8ea0a8,0x0a171c,{shininess:40,specular:0x50666e}),hide:gleam(0xffffff,0x12222c),
    petal:gleam(0xffffff,0x14303a,{side:THREE.DoubleSide}),
    web:gleam(0xffffff,0x1a323e,{side:THREE.DoubleSide,transparent:true,opacity:.82}),
    // Scenery stood square by square takes a colour of its own.
    tint:HUES.map(color=>gleam(color,new THREE.Color(color).multiplyScalar(.16))),
    scale:HUES.map(color=>gleam(color,new THREE.Color(color).multiplyScalar(.14))),
    membrane:HUES.map(color=>gleam(color,new THREE.Color(color).multiplyScalar(.2),{side:THREE.DoubleSide})),
    nest:gleam(0x4f6e78,0x0a1c22),egg_:HUES.map(color=>gleam(new THREE.Color(color).lerp(new THREE.Color(0xffffff),.5),new THREE.Color(color).multiplyScalar(.4))),
  };
  return made;
}
/** Materials every floor shares, which taking a floor down must leave alone. */
export const crystalKeeps=()=>made?Object.values(made).flat().filter(item=>item.isMaterial):[];

// ---------- pieces that stand on a square ----------
function stand(parent,geometry,material,x,y,z,{turn=0,lean=0,sx=1,sy=sx,sz=sx}={}){
  const item=new THREE.Mesh(geometry.clone(),material);
  item.position.set(x,y,z);item.rotation.set(lean,turn,0,'YXZ');item.scale.set(sx,sy,sz);
  item.castShadow=item.receiveShadow=true;
  parent.add(item);
  return item;
}
/** An open flower of `size` squares' width or so, with its gold middle. */
function bloom(parent,x,y,z,size,tone,turn=0){
  const art=shapes();
  stand(parent,art.bloom,art.tint[tone%HUES.length],x,y,z,{turn,sx:size*1.5});
  stand(parent,art.heart,art.pollen,x,y,z,{turn,sx:size*1.5});
}
/** A flower held up on a crystal stem, with two leaves. */
function flower(parent,x,z,high,size,tone,turn){
  const art=shapes();
  stand(parent,art.column,art.stem,x,0,z,{sx:.055,sy:high,sz:.055});
  for(const side of [0,Math.PI])stand(parent,art.prism,art.stem,x,high*(side?.3:.45),z,{turn:turn+side,lean:1.05,sx:.075,sy:.22,sz:.03});
  bloom(parent,x,high-.03,z,size,tone,turn);
}
/** A dragon sitting still: wings half raised, or folded flat along its back in sleep. */
function sitting(parent,x,y,z,turn,size,tone,asleep){
  const art=shapes(),dragon=new THREE.Group();
  dragon.position.set(x,y,z);dragon.rotation.y=turn;dragon.scale.set(size,size*(asleep?.72:1),size);
  stand(dragon,art.body,art.scale[tone],0,0,0);
  for(const [geometry,side] of [[art.left,-1],[art.right,1]]){
    const wing=stand(dragon,geometry,art.membrane[tone],side*.1,.3,.06);
    wing.rotation.set(0,side*(asleep?1.3:.95),side*(asleep?.32:.85));
    wing.scale.setScalar(asleep?.78:.92);
  }
  parent.add(dragon);
}

/** Draw one of the crystal kinds of furniture on a square. `toward` is where its dragon looks. */
export function crystalProp(kind,parent,x,z,toward){
  const art=shapes(),col=Math.floor(x),row=Math.floor(z),tone=Math.floor(chance(col,row,3)*HUES.length);
  const turn=Math.atan2(toward[0]-x,toward[1]-z)+(chance(col,row,4)-.5)*1.4;
  /** A spot round the middle of the square, the `i`th of `count`. */
  const round=(i,count,out,from=turn)=>{const way=from+i/count*6.283;return [x+Math.sin(way)*out,z+Math.cos(way)*out,way];};
  if(kind==='shards'){
    for(let i=0;i<4;i++){
      const [px,pz,way]=round(i,4,i?.2:0),tall=(i?.3:.75)+chance(col,row,30+i)*.55;
      stand(parent,art.prism,art.tint[(tone+i*3)%HUES.length],px,-.04,pz,{turn:way,lean:i?.34:0,sx:i?.15:.26,sy:tall,sz:i?.15:.26});
    }
    for(let i=0;i<3;i++){
      const [px,pz,way]=round(i,3,.34,turn+1);
      flower(parent,px,pz,.18+chance(col,row,50+i)*.42,.3+chance(col,row,60+i)*.16,tone+2+i*2,way);
    }
  }else if(kind==='nest'){
    // The eggs lie in the middle of one great open flower.
    stand(parent,art.ring,art.nest,x,0,z);
    bloom(parent,x,.03,z,1.05,tone,turn);
    bloom(parent,x,.07,z,.72,tone+1,turn+.45);
    for(let i=0;i<3+Math.floor(chance(col,row,5)*3);i++){
      const way=i*2.4,out=i?.17:0;
      stand(parent,art.egg,art.egg_[(tone+i*3+2)%HUES.length],x+Math.sin(way)*out,.11,z+Math.cos(way)*out,{turn:way,lean:i?.3:0,sx:.9});
    }
  }else if(kind==='obelisk'){
    bloom(parent,x,.02,z,1.15,tone+5,turn);
    bloom(parent,x,.1,z,.75,tone+1,turn+.4);
    stand(parent,art.prism,art.tint[tone],x,.12,z,{sx:.42,sy:2.3,sz:.42});
    for(let i=0;i<4;i++){const [px,pz,way]=round(i,4,.24);stand(parent,art.prism,art.tint[(tone+2+i*2)%HUES.length],px,.1,pz,{turn:way,lean:.34,sx:.17,sy:.6+i*.14,sz:.17});}
    bloom(parent,x,2.36,z,.55,tone+3,turn);
  }else if(kind==='wyrm'){
    bloom(parent,x,.01,z,.95,tone+4,turn);
    sitting(parent,x,.08,z,turn,.82,tone,chance(col,row,6)<.6);
  }else if(kind==='elder'){
    bloom(parent,x,.02,z,1.7,tone,turn);
    bloom(parent,x,.16,z,1.25,tone+1,turn+.45);
    for(let i=0;i<6;i++){const [px,pz,way]=round(i,6,.5);flower(parent,px,pz,.5+chance(col,row,70+i)*.5,.34,tone+i*2,way);}
    sitting(parent,x,.3,z,Math.atan2(toward[0]-x,toward[1]-z),1.75,tone,false);
  }
}

// ---------- the sanctuary ----------
/** Gather crystals of one shape and draw them all as one mesh. */
function cluster(shape,list){
  const art=shapes(),mesh=new THREE.InstancedMesh(art[shape],art.rock,Math.max(1,list.length));
  const dummy=new THREE.Object3D(),colour=new THREE.Color();
  list.forEach(({x,y,z,turn,tiltX=0,tiltZ=0,wide,tall,tone},i)=>{
    dummy.position.set(x,y,z);dummy.rotation.set(tiltX,turn,tiltZ,'XZY');dummy.scale.set(wide,tall,wide);dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,colour.setHex(tone));
  });
  mesh.count=list.length;
  mesh.computeBoundingSphere();
  mesh.receiveShadow=true;
  mesh.userData.shared=true;
  return mesh;
}

/** Flowers drawn together. Each lies with its face along `up`, spun by `turn`. */
function garden(list){
  const art=shapes(),meshes=[[art.bloom,art.petal],[art.heart,art.pollen]].map(([shape,material])=>new THREE.InstancedMesh(shape,material,Math.max(1,list.length)));
  const dummy=new THREE.Object3D(),colour=new THREE.Color(),sky=new THREE.Vector3(0,1,0),face=new THREE.Vector3(),spin=new THREE.Quaternion();
  list.forEach(({x,y,z,up,turn=0,size,tone},i)=>{
    dummy.position.set(x,y,z);
    dummy.quaternion.setFromUnitVectors(sky,up?face.set(...up).normalize():sky).multiply(spin.setFromAxisAngle(sky,turn));
    dummy.scale.setScalar(size*1.5);dummy.updateMatrix();
    for(const mesh of meshes)mesh.setMatrixAt(i,dummy.matrix);
    meshes[0].setColorAt(i,colour.setHex(tone));
  });
  for(const mesh of meshes){mesh.count=list.length;mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.userData.shared=true;}
  return meshes;
}

/** The dragons perched along the cliffs, as one mesh each of bodies and wings. */
function perched(list){
  const art=shapes(),meshes=[[art.body,art.hide],[art.left,art.web],[art.right,art.web]].map(([geometry,material])=>new THREE.InstancedMesh(geometry,material,Math.max(1,list.length)));
  const body=new THREE.Object3D(),wing=new THREE.Object3D(),matrix=new THREE.Matrix4(),colour=new THREE.Color();
  list.forEach(({x,y,z,turn,size,tone},i)=>{
    body.position.set(x,y,z);body.rotation.set(0,turn,0);body.scale.setScalar(size);body.updateMatrix();
    meshes[0].setMatrixAt(i,body.matrix);
    for(const side of [-1,1]){
      wing.position.set(side*.1,.3,.06);wing.rotation.set(0,side*.95,side*.85);wing.scale.setScalar(.92);wing.updateMatrix();
      meshes[side<0?1:2].setMatrixAt(i,matrix.multiplyMatrices(body.matrix,wing.matrix));
    }
    for(const mesh of meshes)mesh.setColorAt(i,colour.setHex(tone));
  });
  for(const mesh of meshes){mesh.count=list.length;mesh.computeBoundingSphere();mesh.userData.shared=true;}
  return meshes;
}

/** The flock overhead, each on its own ring round the spire, inside a shaft `radius` wide and `height` high. */
function flock(heart,radius,height){
  const art=shapes(),meshes=[[art.body,art.hide],[art.left,art.web],[art.right,art.web]].map(([geometry,material])=>{
    const mesh=new THREE.InstancedMesh(geometry,material,FLYERS);
    mesh.frustumCulled=false;
    return mesh;
  });
  const colour=new THREE.Color(),flyers=[];
  for(let i=0;i<FLYERS;i++){
    const out=6+chance(i,1,71)*Math.max(2,radius-8);
    flyers.push({out,high:3.4+chance(i,2,72)*Math.max(1,height-5),
      from:chance(i,3,73)*6.283,speed:(.6+chance(i,4,74)*1.5)/out*(chance(i,5,75)<.8?1:-1),
      size:.5+chance(i,6,76)**2*.9,beat:3+chance(i,7,77)*3,phase:chance(i,8,78)*6.283});
    for(const mesh of meshes)mesh.setColorAt(i,colour.setHex(hue(chance(i,9,79))));
  }
  const body=new THREE.Object3D(),wing=new THREE.Object3D(),matrix=new THREE.Matrix4();
  const fly=t=>{
    flyers.forEach(({out,high,from,speed,size,beat,phase},i)=>{
      const angle=from+speed*t,way=Math.sign(speed);
      body.position.set(heart.x+Math.sin(angle)*out,high+Math.sin(t*.7+phase)*.35,heart.z+Math.cos(angle)*out);
      body.rotation.set(0,Math.atan2(Math.cos(angle)*way,-Math.sin(angle)*way),.28*way,'YXZ');
      body.scale.setScalar(size);body.updateMatrix();
      meshes[0].setMatrixAt(i,body.matrix);
      // A few beats, then a glide.
      const lift=Math.sin(t*beat+phase)*.75*Math.min(1,Math.max(0,Math.sin(t*.35+phase*3)+.6));
      for(const side of [-1,1]){
        wing.position.set(side*.1,.3,.06);wing.rotation.set(0,0,side*(lift+.12));wing.updateMatrix();
        meshes[side<0?1:2].setMatrixAt(i,matrix.multiplyMatrices(body.matrix,wing.matrix));
      }
    });
    for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;
  };
  fly(0);
  return {meshes,fly};
}

/**
 * Prisms rooted across a disc of `radius` at height `base`, all leaning in to meet at `point`: the middle
 * ones reach it and the outer ones fall short, so together they taper like a cone.
 */
function bundle(radius,base,point,salt){
  const list=[],count=74,up=new THREE.Vector3(0,1,0),reach=new THREE.Vector3();
  for(let i=0;i<count;i++){
    // A sunflower's spiral, so the roots fill the disc evenly.
    const out=i?Math.sqrt((i+.5)/count):0,way=i*2.39996;
    const x=Math.sin(way)*out*radius,z=Math.cos(way)*out*radius;
    reach.set(-x*(.9-out*.12),point-base,-z*(.9-out*.12));
    const long=reach.length()*(i?1-out*.72+(chance(i,salt,91)-.5)*.26:1);
    const wide=i?.38+(1-out)*.34+chance(i,salt,92)*.34:1.15;
    list.push({x,y:base,z,quaternion:new THREE.Quaternion().setFromUnitVectors(up,reach.normalize()),wide,long,
      tone:HUES[(Math.floor(out*7)+Math.floor(chance(i,salt,93)*3)+salt)%HUES.length]});
  }
  return list;
}
function bundled(list,material){
  const mesh=new THREE.InstancedMesh(shapes().prism,material,list.length);
  const matrix=new THREE.Matrix4(),at=new THREE.Vector3(),scale=new THREE.Vector3(),colour=new THREE.Color();
  list.forEach(({x,y,z,quaternion,wide,long,tone},i)=>{
    mesh.setMatrixAt(i,matrix.compose(at.set(x,y,z),quaternion,scale.set(wide,long,wide)));
    mesh.setColorAt(i,colour.setHex(tone));
  });
  mesh.computeBoundingSphere();
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.userData.shared=true;
  return mesh;
}

/** Two clusters, one growing up and one hanging down, with the ruby held in a flower between their points. */
function heartSpire(heart,height,glowMap){
  const art=shapes(),group=new THREE.Group(),upper=new THREE.Group();
  group.position.set(heart.x,0,heart.z);
  const gleam=(color,glow,options={})=>new THREE.MeshPhongMaterial({color,emissive:glow,specular:0xffffff,shininess:90,flatShading:true,...options});
  const RUBY=height/2,wide=heart.r;
  const stone=gleam(0xc4dae0,0x163440);
  group.add(bundled(bundle(wide*.92,-.15,RUBY-GEM*.55,0),stone));
  // Shuffled, so that the few drawn from above are spread all round.
  const hanging=bundle(wide*1.02,height+.15,RUBY+GEM*.55,4).map((entry,i)=>[chance(i,6,94),entry]).sort((a,b)=>a[0]-b[0]).map(([,entry])=>entry);
  const roof=bundled(hanging,stone);upper.add(roof);
  // Flowers at the foot of the lower cluster, and growing out along its sides.
  const low=[],high=[];
  for(let i=0;i<20;i++){
    const way=i/20*6.283+chance(i,1,95)*.2,out=wide*(.86+chance(i,2,95)*.12);
    low.push({x:Math.sin(way)*out,y:.05+chance(i,3,95)*.2,z:Math.cos(way)*out,up:[Math.sin(way)*.5,1,Math.cos(way)*.5],turn:way,size:.55+chance(i,4,95)*.6,tone:hue(chance(i,5,95))});
  }
  for(let i=0;i<26;i++){
    const t=.12+chance(i,1,96)*.62,way=i*2.39996,out=wide*.82*(1-t),under=i%2;
    const y=under?t*(RUBY-GEM):height-t*(RUBY-GEM);
    (under?low:high).push({x:Math.sin(way)*out,y,z:Math.cos(way)*out,up:[Math.sin(way),under?.6:-.6,Math.cos(way)],turn:way,size:.3+chance(i,2,96)*.4,tone:hue(chance(i,3,96))});
  }
  group.add(...garden(low));
  const above=garden(high);upper.add(...above);
  const ruby=new THREE.Mesh(new THREE.OctahedronGeometry(GEM,1).scale(1,1.12,1),gleam(0xff1f45,0x9c0a24,{shininess:140}));
  ruby.castShadow=ruby.receiveShadow=true;ruby.position.y=RUBY;group.add(ruby);
  // Two great flowers cup it, one opening up to it and one down.
  const cup=(y,up,tone,size,turn)=>({x:0,y,z:0,up:[0,up,0],turn,size,tone});
  group.add(...garden([cup(RUBY-GEM*1.22,1,HUES[0],2.6,0),cup(RUBY-GEM*1.08,1,HUES[2],1.85,.45)]));
  const lid=garden([cup(RUBY+GEM*1.22,-1,HUES[9],2.6,.2),cup(RUBY+GEM*1.08,-1,HUES[1],1.85,.65)]);
  upper.add(...lid);
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:0xff3a50,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:.55}));
  halo.position.y=RUBY;halo.scale.setScalar(GEM*5.4);group.add(halo);
  const sparks=[];
  for(let i=0;i<14;i++){
    const spark=new THREE.Sprite(new THREE.SpriteMaterial({map:glowMap,color:hue(i/14),blending:THREE.AdditiveBlending,depthWrite:false,transparent:true}));
    spark.scale.setScalar(.22+chance(i,1,85)*.18);group.add(spark);sparks.push(spark);
  }
  group.add(upper);
  // Seen from above, the hanging cluster would hide the ruby and half the plaza, so a few ghosts of it stay.
  const ghost=stone.clone();
  Object.assign(ghost,{transparent:true,opacity:.13,depthWrite:false});
  let thinned=null;
  return {
    group,ruby:RUBY,
    thin(on){
      if(on===thinned)return;
      thinned=on;
      roof.material=on?ghost:stone;roof.castShadow=!on;roof.count=on?16:hanging.length;
      for(const mesh of [...above,...lid])mesh.visible=!on;
    },
    tick(t){
      ruby.rotation.y=t*.35;
      halo.material.opacity=.48+Math.sin(t*1.7)*.14;
      sparks.forEach((spark,i)=>{
        const angle=t*(.5+i*.05)+i*.7,out=GEM*(1.5+(i%3)*.25);
        spark.position.set(Math.sin(angle)*out,RUBY+Math.sin(t*1.1+i*2)*1.3,Math.cos(angle)*out);
        spark.material.opacity=.45+.55*Math.max(0,Math.sin(t*3+i*1.9));
      });
    },
  };
}

/** A great flower of light set into the plaza floor. */
function inlay(heart){
  const group=new THREE.Group();
  const lights=[0x86cfc4,0xaecbea,0xac9fd4].map(color=>new THREE.MeshBasicMaterial({color,transparent:true,opacity:.45,depthWrite:false,side:THREE.DoubleSide}));
  // The flower fills the floor it is set in; `ring` is how far out that reaches, in squares.
  const reach=heart.ring??13.1;
  for(const [r,thick,tone] of [[heart.r+.7,.16,0],[reach,.2,1]]){
    const ring=new THREE.Mesh(new THREE.RingGeometry(r-thick/2,r+thick/2,96).rotateX(-Math.PI/2),lights[tone]);
    ring.position.set(heart.x,.014,heart.z);group.add(ring);
  }
  /** A petal's outline: two curves from `from` out to `to`, bowing `bow` radians either side of `way`. */
  const petal=(way,from,to,bow,thick,material,y)=>{
    for(const side of [-1,1]){
      const position=[],index=[],steps=26;
      for(let i=0;i<=steps;i++){
        const t=i/steps,r=from+(to-from)*t,angle=way+side*bow*Math.sin(Math.PI*t)**.8;
        for(const edge of [-thick/2,thick/2])position.push(heart.x+Math.sin(angle)*(r+edge),y,heart.z+Math.cos(angle)*(r+edge));
        // Widened across as well, so a curve running outward is as heavy as one running round.
        const at=position.length-6,across=thick/2;
        position[at+0]-=Math.cos(angle)*across;position[at+2]+=Math.sin(angle)*across;
        position[at+3]+=Math.cos(angle)*across;position[at+5]-=Math.sin(angle)*across;
        if(i<steps)index.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
      }
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));geometry.setIndex(index);
      group.add(new THREE.Mesh(geometry,material));
    }
  };
  for(let i=0;i<8;i++){
    const way=i/8*6.283;
    petal(way,heart.r+.7,reach-.1,.36,.09,lights[i%2],.014);
    petal(way+6.283/16,heart.r+.7,reach*.73,.27,.08,lights[2],.013);
  }
  return group;
}

/** Crystal petals drifting down through the air. */
function motes(HIGH){
  const position=new Float32Array(MOTES*3),colour=new Float32Array(MOTES*3),list=[],tint=new THREE.Color();
  for(let i=0;i<MOTES;i++){
    list.push({x:chance(i,1,91)*SPAN,y:chance(i,2,92)*HIGH,z:chance(i,3,93)*SPAN,speed:.18+chance(i,4,94)*.34,sway:chance(i,5,95)*6.3});
    tint.setHex(hue(chance(i,6,96))).toArray(colour,i*3);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(position,3));
  geometry.setAttribute('color',new THREE.BufferAttribute(colour,3));
  const points=new THREE.Points(geometry,new THREE.PointsMaterial({size:3,sizeAttenuation:false,vertexColors:true,transparent:true,opacity:.9,depthWrite:false}));
  points.frustumCulled=false;
  return {points,list,position,geometry,HIGH};
}

const wrap=value=>((value%SPAN)+SPAN)%SPAN;

/** A flat four-cornered face with its picture laid by where it is in the world. */
function panel(out,corners,uvs){
  for(const i of [0,1,2,0,2,3]){out.position.push(...corners[i]);out.uv.push(...uvs[i]);}
}
function sheet(data,material){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.position,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(data.uv,2));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry,material);
}

/**
 * Stand a crystal floor up. The spire, inlay, flock and dust go straight into `world`; the walls and roof
 * are built by `walls` whenever more of the floor is known.
 */
export function layCrystal({floor,mat,world,areaAt,rise,lamp,glow}){
  const open=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#';
  const heart=floor.heart??null,cavern=floor.cavern??null,caves=floor.caves??[];
  const middle=cavern??heart??{x:floor.cols/2,z:floor.rows/2};
  const height=cavern?.height??SHAFT;
  const fromMiddle=(x,z)=>Math.hypot(x+.5-middle.x,z+.5-middle.z);
  const inShaft=(x,z)=>Boolean(cavern)&&fromMiddle(x,z)<=cavern.r+.01;
  /** How high the roof is over a square of floor: the great shaft, a side cave, or a passage. */
  const roof=(x,z)=>{
    if(!cavern)return rise(x+.5,z+.5)+CHAMBER;
    if(inShaft(x,z))return height;
    const chamber=caves.some(cave=>Math.hypot(x-cave.x,z-cave.z)<=cave.r*1.25);
    return rise(x+.5,z+.5)+(chamber?CHAMBER:PASSAGE);
  };
  const spire=heart&&heartSpire(heart,height,glow),rings=heart&&inlay(heart);
  const wings=flock(middle,cavern?.r??12,height),dust=motes(height);
  if(spire)world.add(spire.group,rings);
  world.add(...wings.meshes,dust.points);
  const rock=mat.wall.clone();
  Object.assign(rock,{emissiveIntensity:.1,side:THREE.DoubleSide});
  rock.color.setHex(0x7f9aa8);

  // Lamps: the ruby over everything, and light rising from the outcrops and the obelisks.
  const lit=floor.props.filter(prop=>['shards','obelisk','elder','nest'].includes(prop.kind));
  lit.forEach((prop,i)=>{
    if(prop.kind==='nest'&&i%2)return;
    lamp(areaAt(prop.x,prop.z),prop.x+.5,rise(prop.x+.5,prop.z+.5)+1.2,prop.z+.5,{color:hue(chance(prop.x,prop.z,3)),power:2,reach:5.5});
  });
  if(heart){
    // On the plaza beside the spire, which is known sooner than anything inside its foot.
    const near=areaAt(Math.floor(heart.x),Math.floor(heart.z+heart.r+1));
    // The ruby is the one warm thing here, so its light stays close about it.
    for(const side of [-1,1])lamp(near,heart.x+side*1.8,spire.ruby,heart.z+side*1.8,{color:0xff3a4e,power:24,reach:14});
    // A cool glow low on the plaza, as if the flowers gave it off.
    for(const side of [-1,1])lamp(near,heart.x+side*8,2.2,heart.z-side*5,{color:0x8fd8d0,power:8,reach:11});
  }

  const taken=new Set(floor.props.map(prop=>prop.x+','+prop.z));
  return {
    ceiling:(x,z)=>open(x,z)?roof(x,z):height,
    /** Fill `into` with the walls round the known ground, and from inside, the roof. `sx,sz` point toward the eye. */
    walls({into,shownAt,first,sx,sz}){
      const reach=new Uint8Array(floor.cols*floor.rows),seen=(x,z)=>open(x,z)&&shownAt(x,z);
      let known=false;
      for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
        if(!seen(x,z))continue;
        if(!cavern||inShaft(x,z))known=true;
        for(let dz=-REACH;dz<=REACH;dz++)for(let dx=-REACH;dx<=REACH;dx++){
          const nx=x+dx,nz=z+dz;
          if(nx<0||nz<0||nx>=floor.cols||nz>=floor.rows)continue;
          const near=REACH+1-Math.max(Math.abs(dx),Math.abs(dz));
          if(near>reach[nz*floor.cols+nx])reach[nz*floor.cols+nx]=near;
        }
      }
      // The great spire and its flock wait until the cavern itself has been found.
      if(spire)spire.group.visible=rings.visible=known;
      for(const mesh of wings.meshes)mesh.visible=known;
      const posts=[],points=[],dragons=[],blooms=[];
      for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
        if(!reach[z*floor.cols+x]||open(x,z))continue;
        // How high the roof stands beside this square, and the highest floor there.
        let top=0,foot=0,beside=false,shaft=false;
        for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)if(open(x+dx,z+dz)){
          beside=true;top=Math.max(top,roof(x+dx,z+dz));foot=Math.max(foot,rise(x+dx+.5,z+dz+.5));
          shaft||=inShaft(x+dx,z+dz);
        }
        const tone=hue(chance(Math.floor(x/3),Math.floor(z/3),2)+chance(x,z,9)*.18);
        if(!beside){
          // Behind the face, seen only from above: the broken tops of the rock.
          if(!first&&chance(x,z,1)<.55)points.push({x:x+.5,y:-.2,z:z+.5,turn:chance(x,z,4)*6.3,wide:.8+chance(x,z,5)*.5,tall:.4+chance(x,z,7)*.7,tone});
          continue;
        }
        // In the great shaft the columns stand on a true circle, so the wall comes out round.
        const out=fromMiddle(x,z),round=shaft&&out<cavern.r+1.6,away=Math.atan2(x+.5-middle.x,z+.5-middle.z);
        const px=round?middle.x+Math.sin(away)*(cavern.r+.7):x+.5,pz=round?middle.z+Math.cos(away)*(cavern.r+.7):z+.5;
        let tall=top+.3;
        if(!first){
          // Seen from above, a wall stands only as high as it can without hiding the ground behind it.
          let gap=0;
          for(let k=1;k<=5&&!gap;k++)if(seen(x-k*sx,z-k*sz)||sx&&sz&&(seen(x-k*sx,z-(k-1)*sz)||seen(x-(k-1)*sx,z-k*sz)))gap=k;
          tall=Math.min(shaft?4.4:2.4,gap?(gap-1)*.95+.35:9)+(gap?foot:0)*(gap>1?1:.5);
          tall=Math.max(tall,foot+.3)+chance(x,z,6)*.25;
        }
        posts.push({x:px,y:-.2,z:pz,turn:chance(x,z,4)*.5,wide:1.2+chance(x,z,8)*.25,tall:tall+.2,tone});
        // Points growing from the wall, leaning out over the floor beside it.
        const facing=[[0,1],[1,0],[0,-1],[-1,0]].find(([dx,dz])=>open(x+dx,z+dz));
        const inward=round?away+Math.PI:facing?Math.atan2(facing[0],facing[1]):null;
        if(!first)points.push({x:px,y:tall-.15,z:pz,turn:chance(x,z,11)*6.3,wide:.55+chance(x,z,12)*.4,tall:.35+chance(x,z,13)*.5,tone});
        // Flowers open on the cut tops of the walls.
        if(!first&&chance(x,z,60)<.34)blooms.push({x:px+(chance(x,z,61)-.5)*.5,y:tall+.18,z:pz+(chance(x,z,62)-.5)*.5,
          up:[(chance(x,z,63)-.5)*.9,1,(chance(x,z,64)-.5)*.9],turn:chance(x,z,65)*6.3,size:.5+chance(x,z,66)*.55,tone:hue(chance(x,z,67))});
        if(inward===null)continue;
        const ix=Math.sin(inward),iz=Math.cos(inward);
        // Flowers on the face of the wall, and clustered at its foot.
        for(let i=0;i<(shaft?4:2);i++){
          if(chance(x,z,70+i)>(shaft?.42:.3))continue;
          const y=foot+.25+chance(x,z,74+i)**(first?1.3:1)*Math.max(.1,tall-foot-.5),side=(chance(x,z,78+i)-.5)*.8;
          blooms.push({x:px+ix*.62+iz*side,y,z:pz+iz*.62-ix*side,up:[ix,.25+chance(x,z,82+i)*.5,iz],turn:chance(x,z,86+i)*6.3,
            size:.35+chance(x,z,90+i)**2*.8,tone:hue(chance(x,z,94+i))});
        }
        if(facing&&chance(x,z,99)<.42){
          const [dx,dz]=facing,ground=rise(x+dx+.5,z+dz+.5);
          for(let i=0;i<3;i++){
            const side=(i-1)*.3+(chance(x,z,100+i)-.5)*.2;
            blooms.push({x:x+.5+dx*.68+dz*side,y:ground+.02+chance(x,z,104+i)*.1,z:z+.5+dz*.68+dx*side,up:[dx*.4,1,dz*.4],
              turn:chance(x,z,108+i)*6.3,size:.2+chance(x,z,112+i)*.28,tone:hue(chance(x,z,116+i))});
          }
        }
        for(let i=0;i<(shaft?3:1);i++){
          const y=foot+.1+chance(x,z,14+i)*(tall-foot)*.95;
          if(chance(x,z,17+i)>.55)continue;
          points.push({x:px+ix*.4,y,z:pz+iz*.4,turn:0,tiltX:iz*.85,tiltZ:-ix*.85,wide:.22+chance(x,z,20+i)*.3,tall:.55+chance(x,z,23+i)*.9,tone:hue(chance(x,z,26+i))});
        }
        // Ledges up the walls, each with its dragon.
        const ledges=shaft?2:1;
        for(let i=0;i<ledges;i++){
          if(chance(x,z,30+i)>(shaft?.62:.14))continue;
          const from=foot+(shaft?2.1:1.9),span=(shaft?(height-from-1)/ledges:1);
          const y=from+(shaft?i*span:0)+chance(x,z,33+i)*span;
          if(y>tall-.4)continue;
          const jut=shaft?.75:.55;
          points.push({x:px+ix*.2,y:y-.05,z:pz+iz*.2,turn:0,tiltX:iz*1.5,tiltZ:-ix*1.5,wide:.75,tall:jut+.25,tone});
          dragons.push({x:px+ix*jut,y:y+.2,z:pz+iz*jut,turn:inward+(chance(x,z,36+i)-.5)*.9,size:.55+chance(x,z,39+i)*.55,tone:hue(chance(x,z,42+i))});
          if(chance(x,z,45+i)<.5)blooms.push({x:px+ix*.55,y:y+.14,z:pz+iz*.55,turn:chance(x,z,46+i)*6.3,size:.75,tone:hue(chance(x,z,47+i))});
        }
      }
      // A few small ones scattered across open floor, too low to be mistaken for anything.
      for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
        if(!seen(x,z)||chance(x,z,120)>.075||taken.has(x+','+z))continue;
        blooms.push({x:x+.15+chance(x,z,121)*.7,y:rise(x+.5,z+.5)+.012,z:z+.15+chance(x,z,122)*.7,turn:chance(x,z,123)*6.3,
          size:.13+chance(x,z,124)*.14,tone:hue(chance(x,z,125))});
      }
      into.add(cluster('column',posts),cluster('prism',points),...perched(dragons));
      if(!first){if(blooms.length)into.add(...garden(blooms));return;}
      // The roof, the faces where a high roof meets a low one, and what hangs from it.
      const panes={position:[],uv:[]},hung=[];
      for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
        if(!seen(x,z))continue;
        const high=roof(x,z);
        panel(panes,[[x,high,z],[x+1,high,z],[x+1,high,z+1],[x,high,z+1]],[[x,z],[x+1,z],[x+1,z+1],[x,z+1]].map(([u,v])=>[u/1.6,v/1.6]));
        for(const [dx,dz,[ax,az],[bx,bz]] of [[1,0,[1,0],[1,1]],[-1,0,[0,1],[0,0]],[0,1,[1,1],[0,1]],[0,-1,[0,0],[1,0]]]){
          if(!open(x+dx,z+dz))continue;
          const low=roof(x+dx,z+dz);
          if(low>=high-.01)continue;
          panel(panes,[[x+ax,low,z+az],[x+bx,low,z+bz],[x+bx,high,z+bz],[x+ax,high,z+az]],
            [[0,low],[1,low],[1,high],[0,high]].map(([u,v])=>[u/1.6,v/1.6]));
        }
        const deep=inShaft(x,z),roll=chance(x,z,51);
        if(roll<(deep?.16:.09)&&!(heart&&fromMiddle(x,z)<heart.r+1.6)){
          const long=deep?.7+chance(x,z,52)**3*3.4:.3+chance(x,z,52)*.7;
          hung.push({x:x+.5,y:high+.05,z:z+.5,turn:chance(x,z,53)*6.3,tiltX:Math.PI,wide:.3+long*.14,tall:long,tone:hue(chance(x,z,54))});
        }else if(roll>.9&&!(heart&&fromMiddle(x,z)<heart.r+1.6))
          blooms.push({x:x+.5,y:high-.1,z:z+.5,up:[0,-1,0],turn:chance(x,z,55)*6.3,size:(deep?.7:.45)+chance(x,z,56)*.8,tone:hue(chance(x,z,57))});
      }
      if(panes.position.length)into.add(sheet(panes,rock),cluster('prism',hung));
      if(blooms.length)into.add(...garden(blooms));
    },
    /** `first` is through a character's eyes; `still` holds everything for players who ask for less motion. */
    tick(dt,t,center,{first,still}){
      spire?.thin(!first);
      // From above, a full flock would hide the tokens.
      for(const mesh of wings.meshes)mesh.count=first?FLYERS:FLYERS/3;
      spire?.tick(still?0:t);
      if(!still)wings.fly(t);
      dust.points.visible=!still;
      if(still)return;
      const {list,position,HIGH}=dust,half=SPAN/2;
      list.forEach((mote,i)=>{
        mote.y-=mote.speed*dt;
        if(mote.y<0)mote.y+=HIGH;
        position[i*3]=center.x+wrap(mote.x+Math.sin(t*.9+mote.sway)*.7-center.x+half)-half;
        position[i*3+1]=mote.y;
        position[i*3+2]=center.z+wrap(mote.z+Math.cos(t*.3+mote.sway)*.5-center.z+half)-half;
      });
      dust.geometry.attributes.position.needsUpdate=true;
    },
  };
}
