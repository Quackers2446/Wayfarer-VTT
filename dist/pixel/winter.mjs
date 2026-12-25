// A floor under the sky in deep winter: snowbanks and pine forest where another floor has rock walls, log
// cabins and caves with roofs that lift off once their insides are known, and snow coming down.
import {OUT} from '../dungeon-shelters.mjs';
import {fairyLights,festiveArt,FESTIVE_DOTS} from './festive.mjs';
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {roughWalls} from './terrain.mjs';

/** Country is drawn this many squares past the ground the party knows. */
const REACH=4;
const LOG=.2,COURSES=4,EAVE=1.62,RISE=1.3,FLAKES=650,SPAN=34,HIGH=9;

/** A number from 0 to 1 that depends only on the square, so the forest stays put when it is rebuilt. */
const chance=(x,z,n)=>{
  let h=Math.imul(x+101,374761393)^Math.imul(z+53,668265263)^Math.imul(n+7,2246822519);
  h=Math.imul(h^h>>>13,1274126177);
  return((h^h>>>16)>>>0)/4294967296;
};

// ---------- materials ----------
/** `painted(draw,width,height)` is the board's own canvas texture. */
export function winterMaterials(painted){
  const tiled=(draw,size,options={})=>{
    const map=painted(draw,size);
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    return new THREE.MeshLambertMaterial({map,...options});
  };
  const flat=(color,options={})=>new THREE.MeshLambertMaterial({color,...options});
  const bark=tiled(c=>{
    c.fillStyle='#6b4a32';c.fillRect(0,0,16,16);
    for(let i=0;i<34;i++){
      c.fillStyle=chance(i,1,2)<.5?'#4c3222':'#86603f';
      c.fillRect(Math.floor(chance(i,3,4)*16),Math.floor(chance(i,5,6)*16),1,2+Math.floor(chance(i,7,8)*5));
    }
  },16);
  const boards=base=>tiled(c=>{
    c.fillStyle=base;c.fillRect(0,0,32,32);
    for(let row=0;row<4;row++){
      c.fillStyle='#4a2f1d';c.fillRect(0,row*8+7,32,1);c.fillRect((row*13+5)%32,row*8,1,7);
      c.fillStyle='#b58a5c';c.fillRect((row*13+6)%32,row*8,9,1);
    }
  },32);
  // Snow lying on shingles: faint courses show where the roof is under it.
  const thatch=tiled(c=>{
    c.fillStyle='#d3def0';c.fillRect(0,0,32,32);
    for(let row=0;row<4;row++){
      c.fillStyle='#a9b9d6';for(let x=0;x<32;x+=4)c.fillRect(x+(row%2)*2,row*8+6+(chance(x,row,9)<.5?1:0),3,1);
      c.fillStyle='#eef4fd';for(let i=0;i<7;i++)c.fillRect(Math.floor(chance(i,row,11)*31),row*8+Math.floor(chance(i,row,12)*5),2,1);
    }
  },32);
  const logEnd=flat(0xc59a68),timber=boards('#7a5234'),roofSnow=thatch;
  const ghost=material=>{const copy=material.clone();Object.assign(copy,{transparent:true,opacity:.22,depthWrite:false});return copy;};
  // Open snow: soft hollows and the odd glint, nothing like flagstones.
  const snowfield=tiled(c=>{
    c.fillStyle='#a3b6da';c.fillRect(0,0,48,48);
    for(let i=0;i<46;i++){
      c.fillStyle=chance(i,2,51)<.6?'#94a8cf':'#b6c8e6';
      c.fillRect(Math.floor(chance(i,3,52)*46),Math.floor(chance(i,4,53)*47),2+Math.floor(chance(i,5,54)*3),1);
    }
  },48,{vertexColors:true});
  return {
    snowfield,bark,logEnd,timber,roofSnow,plankFloor:boards('#9a6f48'),
    gable:boards('#85603e'),
    drift:flat(0xb3c4e4),needles:flat(0x254a45),needlesPale:flat(0x35655a),trunk:flat(0x4a3022),
    boulder:flat(0x66799a),chimneyStone:flat(0x6d7280),
    pane:new THREE.MeshBasicMaterial({color:0xffbe5c}),icicle:flat(0xbfe6ff,{emissive:0x1d4866}),
    caveGround:flat(0x56617a),caveUnder:flat(0x3f4a66,{side:THREE.BackSide}),
    ghostSnow:ghost(roofSnow),ghostTimber:ghost(timber),
  };
}

// ---------- the pieces the country is made of, each drawn many times over ----------
let shapes=null;
function prototypes(){
  if(shapes)return shapes;
  const tiers=[[.5,.72,.66],[.4,.66,1.08],[.28,.6,1.48],[.17,.46,1.84]];
  const needles=mergeGeometries(tiers.map(([r,h,y])=>new THREE.ConeGeometry(r,h,7).translate(0,y,0)));
  const laden=mergeGeometries(tiers.map(([r,h,y])=>new THREE.ConeGeometry(r*.6,h*.55,7).translate(0,y+h*.25,0)));
  shapes={
    ground:new THREE.BoxGeometry(1,.2,1).translate(0,-.1,0),
    bank:new THREE.IcosahedronGeometry(.66,1).scale(1,.42,1),
    trunk:new THREE.CylinderGeometry(.08,.13,.5,6).translate(0,.25,0),
    needles,laden,
    rock:new THREE.DodecahedronGeometry(.4).scale(1,.85,1).translate(0,.3,0),
    cap:new THREE.SphereGeometry(.33,7,3,0,Math.PI*2,0,Math.PI/2).scale(1,.5,1).translate(0,.54,0),
    logX:new THREE.CylinderGeometry(LOG,LOG,1,8).rotateZ(Math.PI/2),
    logZ:new THREE.CylinderGeometry(LOG,LOG,1,8).rotateX(Math.PI/2),
  };
  return shapes;
}

/** Gather placements by shape and material, then draw each pair as one mesh of many instances. */
function gathering(){
  const kinds=new Map(),dummy=new THREE.Object3D();
  return {
    put(shape,material,x,y,z,{turn=0,scale=1,sx=scale,sy=scale,sz=scale}={}){
      const key=shape+'|'+[material].flat().map(item=>item.uuid).join();
      if(!kinds.has(key))kinds.set(key,{shape,material,matrices:[]});
      dummy.position.set(x,y,z);dummy.rotation.set(0,turn,0);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();
      kinds.get(key).matrices.push(dummy.matrix.clone());
    },
    into(group){
      for(const {shape,material,matrices} of kinds.values()){
        const item=new THREE.InstancedMesh(prototypes()[shape],material,matrices.length);
        matrices.forEach((matrix,i)=>item.setMatrixAt(i,matrix));
        item.computeBoundingSphere();
        item.castShadow=shape!=='ground';item.receiveShadow=true;
        item.userData.shared=true;
        group.add(item);
      }
    },
  };
}

// ---------- roofs ----------
function solid(geometry,material,parent){
  const item=new THREE.Mesh(geometry,material);
  item.castShadow=true;item.receiveShadow=true;parent.add(item);
  return item;
}

/** A steep snow-laden roof with plank gables, its ridge running from the door to the back wall. */
function cabinRoof({x0,x1,z0,z1,facing},mat,hearth,puffMap,festive){
  // Built with the ridge along x about its own middle, then turned for a door in the north or south wall.
  const turned=facing==='north'||facing==='south',wide=x1-x0+1,deep=z1-z0+1,middleX=x0+wide/2,middleZ=z0+deep/2;
  const long=turned?deep:wide,across=turned?wide:deep;
  const group=new THREE.Group(),roof=new THREE.Group(),skins=[];
  group.position.set(middleX,0,middleZ);roof.rotation.y=turned?Math.PI/2:0;group.add(roof);
  const left=-long/2-.18,right=long/2+.18,front=across/2+.32,back=-across/2-.32,middle=0,half=(front-back)/2;
  const slope=Math.hypot(half,RISE),pitch=Math.atan2(RISE,half);
  const wear=(mesh,worn,ghost)=>{skins.push({mesh,worn,ghost});return mesh;};
  const faces=[mat.timber,mat.timber,mat.roofSnow,mat.timber,mat.roofSnow,mat.roofSnow];
  const thin=[mat.ghostTimber,mat.ghostTimber,mat.ghostSnow,mat.ghostTimber,mat.ghostSnow,mat.ghostSnow];
  for(const side of [1,-1]){
    const slab=new THREE.BoxGeometry(right-left,.16,slope).rotateX(side*pitch)
      .translate((left+right)/2,EAVE+RISE/2,middle+side*half/2);
    const uv=slab.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(right-left)/2,uv.getY(i)*slope/2);
    wear(solid(slab,faces,roof),faces,thin);
    wear(solid(new THREE.BoxGeometry(right-left+.04,.18,.14).translate((left+right)/2,EAVE-.02,middle+side*(half+.01)),mat.timber,roof),mat.timber,mat.ghostTimber);
    // Verge boards up each side of the gable.
    for(const x of [left+.02,right-.02])
      wear(solid(new THREE.BoxGeometry(.12,.2,slope+.06).rotateX(side*pitch).translate(x,EAVE+RISE/2+.02,middle+side*half/2),mat.timber,roof),mat.timber,mat.ghostTimber);
  }
  // The gable ends fill the triangle over each end wall.
  for(const x of [-long/2+.5,long/2-.5]){
    const triangle=new THREE.BufferGeometry();
    triangle.setAttribute('position',new THREE.Float32BufferAttribute([x,EAVE-.05,-across/2+.3, x,EAVE-.05,across/2-.3, x,EAVE+RISE-.1,middle],3));
    triangle.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,half,0,half/2,RISE/1.4],2));
    triangle.computeVertexNormals();
    const worn=mat.gable.clone(),thinned=mat.ghostTimber.clone();
    worn.side=thinned.side=THREE.DoubleSide;
    wear(solid(triangle,worn,roof),worn,thinned);
  }
  wear(solid(new THREE.BoxGeometry(right-left+.1,.14,.22).translate((left+right)/2,EAVE+RISE+.06,middle),mat.roofSnow,roof),mat.roofSnow,mat.ghostSnow);
  // Icicles under both eaves.
  const drips=[];
  for(const z of [back+.06,front-.06])for(let x=left+.2;x<right;x+=.34){
    const long=.08+chance(Math.round(x*9),Math.round(z*9),5)*.26;
    drips.push(new THREE.ConeGeometry(.035,long,4).rotateX(Math.PI).translate(x,EAVE-.06-long/2,z));
  }
  wear(solid(mergeGeometries(drips),mat.icicle,roof),mat.icicle,mat.ghostSnow);
  for(const drip of drips)drip.dispose();
  // The chimney stands over the hearth, a little in from the wall behind it.
  const inward=value=>value*.8,top=EAVE+RISE+.35;
  const dx=hearth?inward(hearth.x+.5-middleX):0,dz=hearth?inward(hearth.z+.5-middleZ):-across/4;
  const [cx,cz]=turned?[-dz,dx]:[dx,dz];
  wear(solid(new THREE.BoxGeometry(.52,top-EAVE,.52).translate(cx,(top+EAVE)/2,cz),mat.chimneyStone,roof),mat.chimneyStone,mat.ghostTimber);
  wear(solid(new THREE.BoxGeometry(.64,.12,.64).translate(cx,top+.04,cz),mat.roofSnow,roof),mat.roofSnow,mat.ghostSnow);
  // Lamps along both eaves; they come off with the roof.
  if(festive)for(const z of [front+.08,back-.08]){
    const lights=fairyLights(Math.max(1,Math.round(long+.2)));
    lights.position.set(-long/2-.1,EAVE-.17,z);roof.add(lights);
  }
  // Smoke hangs outside the turned part, so it drifts the same way on every cabin.
  const puffs=[];
  if(hearth?.lit!==false&&hearth)for(let i=0;i<5;i++){
    const puff=new THREE.Sprite(new THREE.SpriteMaterial({map:puffMap,color:0xc3c9d6,transparent:true,depthWrite:false,opacity:0}));
    puff.userData={x:turned?cz:cx,y:top+.2,z:turned?-cx:cz,phase:i/5};
    group.add(puff);puffs.push(puff);
  }
  return {group,skins,puffs};
}

/** A mound of rock and snow over a cave, resting on the tops of its walls. */
function caveRoof({walls,inside},mat){
  const cells=[...walls,...inside],taken=new Set(cells.map(([x,z])=>x+','+z));
  const cx=inside.reduce((sum,[x])=>sum+x+.5,0)/inside.length,cz=inside.reduce((sum,[,z])=>sum+z+.5,0)/inside.length;
  const height=(x,z)=>{
    // The rim sits down on the walls; the middle heaps up.
    const rim=[[0,0],[-1,0],[0,-1],[-1,-1]].some(([dx,dz])=>!taken.has((x+dx)+','+(z+dz)));
    if(rim)return 1.78;
    const out=Math.hypot(x-cx,(z-cz)*1.1)/8.6;
    return 1.95+Math.max(0,1-out*out)*2.1+chance(x,z,31)*.55;
  };
  const position=[],uv=[],index=[],stony=[];
  for(const [x,z] of cells){
    const first=position.length/3;
    for(const [dx,dz] of [[0,0],[1,0],[1,1],[0,1]]){position.push(x+dx,height(x+dx,z+dz),z+dz);uv.push((x+dx)/2,(z+dz)/2);}
    index.push(first,first+3,first+2,first,first+2,first+1);
  }
  let geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  const flat=geometry.toNonIndexed();geometry.dispose();geometry=flat;
  geometry.computeVertexNormals();
  const group=new THREE.Group();
  const top=solid(geometry,mat.roofSnow,group),under=solid(geometry,mat.caveUnder,group);
  under.castShadow=false;
  const skins=[{mesh:top,worn:mat.roofSnow,ghost:mat.ghostSnow},{mesh:under,worn:mat.caveUnder,ghost:mat.ghostSnow,drop:true}];
  // Crags break through the snow, so it reads as a hill of rock and not a lid.
  const crags=[],pines=[],crowns=[];
  for(const [x,z] of cells){
    const roll=chance(x,z,33),y=(height(x,z)+height(x+1,z+1))/2;
    if(roll<.16)crags.push(new THREE.DodecahedronGeometry(.3+chance(x,z,34)*.34).scale(1,.8,1).rotateY(roll*40).translate(x+.5,y,z+.5));
    else if(roll<.23){
      const tall=.6+chance(x,z,35)*.5;
      for(const [r,h,at] of [[.42,.62,.34],[.3,.56,.72],[.18,.46,1.08]]){
        pines.push(new THREE.ConeGeometry(r*tall,h*tall,7).translate(x+.5,y+at*tall,z+.5));
        crowns.push(new THREE.ConeGeometry(r*tall*.6,h*tall*.55,7).translate(x+.5,y+(at+h*.25)*tall,z+.5));
      }
    }
  }
  for(const [parts,worn] of [[crags,mat.boulder],[pines,mat.needles],[crowns,mat.drift]]){
    if(!parts.length)continue;
    const mesh=solid(mergeGeometries(parts),worn,group);
    for(const part of parts)part.dispose();
    skins.push({mesh,worn,ghost:mat.ghostSnow,drop:true});
  }
  return {group,skins,puffs:[]};
}

// ---------- snow in the air ----------
function snowfall(){
  const position=new Float32Array(FLAKES*3),flakes=[];
  for(let i=0;i<FLAKES;i++)flakes.push({x:chance(i,1,41)*SPAN,y:chance(i,2,42)*HIGH,z:chance(i,3,43)*SPAN,
    speed:.45+chance(i,4,44)*.7,sway:chance(i,5,45)*6.3});
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(position,3));
  const points=new THREE.Points(geometry,new THREE.PointsMaterial({color:0xffffff,size:2,sizeAttenuation:false,transparent:true,opacity:.85,depthWrite:false}));
  points.frustumCulled=false;
  return {points,flakes,position,geometry};
}

const wrap=value=>((value%SPAN)+SPAN)%SPAN;

/**
 * Stand a winter floor up. Roofs and falling snow go straight into `world`; boards and cave floors join the
 * group of the room they are in, so they show with it. The walls are built by `walls`, whenever they must be.
 */
/** Reindeer standing about in the snow beside the paths, where nobody can walk into them. */
function herd(floor,world,taken){
  const open=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#',[sx,sz]=floor.start?.[0]??[0,0],spots=[];
  for(let z=1;z<floor.rows-1;z++)for(let x=1;x<floor.cols-1;x++){
    if(open(x,z)||taken(x,z))continue;
    const beside=[[1,0],[-1,0],[0,1],[0,-1]].filter(([dx,dz])=>open(x+dx,z+dz));
    if(beside.length)spots.push({x,z,beside});
  }
  // The first stands near the camp, so the party meets one straight away; the rest are spread about.
  const away=spot=>Math.hypot(spot.x-sx,spot.z-sz);
  const nearCamp=spots.filter(spot=>away(spot)>=3&&away(spot)<9).sort((a,b)=>away(a)-away(b))[0];
  const chosen=nearCamp?[nearCamp]:[];
  for(const spot of spots.sort((a,b)=>chance(a.x,a.z,61)-chance(b.x,b.z,61))){
    if(chosen.length>=9)break;
    if(chosen.every(other=>Math.hypot(other.x-spot.x,other.z-spot.z)>=11))chosen.push(spot);
  }
  return chosen.map((spot,i)=>{
    const textures=['reindeer','grazing'].map(name=>{
      const texture=new THREE.CanvasTexture(festiveArt(name));
      texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
      return texture;
    });
    const art=festiveArt('reindeer'),wide=art.width/FESTIVE_DOTS.reindeer,tall=art.height/FESTIVE_DOTS.reindeer*1.35;
    const item=new THREE.Mesh(new THREE.PlaneGeometry(wide,tall).translate(0,tall/2,0),
      new THREE.MeshBasicMaterial({map:textures[0],alphaTest:.5,side:THREE.DoubleSide,color:0xb4b4b4}));
    item.position.set(spot.x+.5,.02,spot.z+.5);item.visible=false;item.userData.flip=i%2?-1:1;item.scale.x=item.userData.flip;
    world.add(item);
    return {...spot,item,textures,phase:chance(spot.x,spot.z,62)*9};
  });
}

export function layWinter({floor,mat,world,groups,puffMap,areaAt,festive=false}){
  const key=(x,z)=>x+','+z;
  const shelters=floor.shelters.map(shelter=>{
    const xs=shelter.walls.map(([x])=>x),zs=shelter.walls.map(([,z])=>z);
    return {...shelter,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs),
      wall:new Set(shelter.walls.map(([x,z])=>key(x,z))),within:new Set(shelter.inside.map(([x,z])=>key(x,z)))};
  });
  const doorways=new Set(floor.doors.flatMap(door=>door.id.startsWith('cabin')?door.cells.map(({x,z})=>key(x,z)):[]));
  for(const shelter of shelters){
    const material=shelter.kind==='cabin'?mat.plankFloor:mat.caveGround;
    // The threshold is boarded too, so no hole shows under a door that has never been opened.
    const sill=floor.doors.find(door=>door.room===shelter.room&&door.id.startsWith('cabin'))?.cells.map(({x,z})=>[x,z])??[];
    const tiles=[...shelter.inside,...sill].map(([x,z])=>new THREE.BoxGeometry(1,.02,1).translate(x+.5,-.006,z+.5));
    const item=new THREE.Mesh(mergeGeometries(tiles),material);
    item.receiveShadow=true;groups[areaAt(...shelter.inside[0])]?.add(item);
    for(const tile of tiles)tile.dispose();
    const hearth=floor.props.find(prop=>prop.kind==='hearth'&&prop.room===shelter.room);
    shelter.roof=shelter.kind==='cabin'?cabinRoof(shelter,mat,hearth,puffMap,festive):caveRoof(shelter,mat);
    shelter.roof.group.visible=false;shelter.state='none';
    world.add(shelter.roof.group);
  }
  const snow=snowfall();
  world.add(snow.points);

  const inHold=(x,z)=>x>=floor.hold.left&&x<=floor.hold.right&&z>=floor.hold.top&&z<=floor.hold.bottom;
  const open=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#';
  const shelterWalls=new Set(shelters.flatMap(shelter=>[...shelter.wall]));

  const deer=festive?herd(floor,world,(x,z)=>inHold(x,z)||shelterWalls.has(key(x,z))):[];
  const deerAt=new Set(deer.map(({x,z})=>key(x,z)));

  /** One log wall square: courses of logs along the wall, crossing and running past at the corners. */
  function logs(set,shelter,x,z,low){
    const eastWest=z===shelter.z0||z===shelter.z1,northSouth=x===shelter.x0||x===shelter.x1,corner=eastWest&&northSouth;
    set.put('ground',mat.drift,x+.5,0,z+.5);
    // Boards run right up to the logs on the inner side; the snow stays outside.
    const inward=[[1,0],[-1,0],[0,1],[0,-1]].find(([dx,dz])=>shelter.within.has(key(x+dx,z+dz)));
    if(inward){const [dx,dz]=inward;set.put('ground',mat.plankFloor,x+.5+dx*.25,.012,z+.5+dz*.25,{sx:dx?.5:1,sy:1,sz:dz?.5:1});}
    const wood=[mat.bark,mat.logEnd,mat.logEnd],courses=low?1:COURSES;
    for(let i=0;i<courses;i++){
      const y=LOG+i*LOG*2;
      if(eastWest)set.put('logX',wood,x+.5,y,z+.5,{sx:corner?1.28:1,sy:1,sz:1});
      if(northSouth&&!(corner&&low))set.put('logZ',wood,x+.5,y+(corner?LOG:0),z+.5,{sx:1,sy:1,sz:corner?1.28:1});
    }
    if(low||corner||doorways.has(key(x,z)))return;
    // Warm windows: two to a side wall, one in the end without the door.
    const lit=shelter.facing==='north'||shelter.facing==='south'
      ?(northSouth&&(z===shelter.z0+2||z===shelter.z1-2))||(eastWest&&x===shelter.x1-2)
      :(eastWest&&(x===shelter.x0+2||x===shelter.x1-2))||(northSouth&&z===shelter.z1-2);
    if(!lit)return;
    for(const out of [1,-1]){
      const [dx,dz]=eastWest?[0,out*(LOG+.025)]:[out*(LOG+.025),0],wide=eastWest?[.46,.05]:[.05,.46];
      const frame=new THREE.Mesh(new THREE.BoxGeometry(wide[0]+(eastWest?.1:0),.46,wide[1]+(eastWest?0:.1)),mat.timber);
      frame.position.set(x+.5+dx*.94,1,z+.5+dz*.94);
      const pane=new THREE.Mesh(new THREE.BoxGeometry(wide[0]-(eastWest?.08:0),.32,wide[1]-(eastWest?0:.08)),mat.pane);
      pane.position.set(x+.5+dx*1.12,1,z+.5+dz*1.12);
      set.extra.push(frame,pane);
    }
  }

  /** Country that cannot be walked: a bank of snow, with pines and boulders where they hide nothing. */
  function country(set,x,z,edge,front){
    set.put('ground',mat.drift,x+.5,0,z+.5);
    const turn=chance(x,z,1)*6.3,dx=(chance(x,z,2)-.5)*.3,dz=(chance(x,z,3)-.5)*.3,roll=chance(x,z,4);
    if(edge)set.put('bank',mat.drift,x+.5,0,z+.5,{turn,scale:.9+chance(x,z,5)*.3});
    else if(roll>.8)set.put('bank',mat.drift,x+.5+dx,-.05,z+.5+dz,{turn,scale:.7+chance(x,z,5)*.5});
    if(front){
      // Only what stays low: the odd stone or sapling.
      if(roll<.08)set.put('rock',mat.boulder,x+.5+dx,.05,z+.5+dz,{turn,scale:.55});
      else if(roll<.3){
        const scale=.32+chance(x,z,6)*.16,at=[x+.5+dx,edge?.12:0,z+.5+dz];
        set.put('needles',mat.needles,...at,{turn,scale});set.put('laden',mat.drift,...at,{turn,scale});
      }
      return;
    }
    if(roll<(edge?.46:.58)){
      const scale=.72+chance(x,z,6)*.62,green=chance(x,z,7)<.6?mat.needles:mat.needlesPale,at=[x+.5+dx,edge?.12:0,z+.5+dz];
      set.put('trunk',mat.trunk,...at,{turn,scale});
      set.put('needles',green,...at,{turn,scale});
      set.put('laden',mat.drift,...at,{turn,scale});
    }else if(roll<(edge?.6:.63)){
      const scale=.7+chance(x,z,8)*.6;
      set.put('rock',mat.boulder,x+.5+dx,.08,z+.5+dz,{turn,scale});
      set.put('cap',mat.drift,x+.5+dx,.08,z+.5+dz,{turn,scale});
    }
  }

  return {
    /** Whether the cabin this door belongs to is drawn. */
    stands:id=>shelters.some(shelter=>shelter.state!=='none'&&id==='cabin-'+shelter.room),
    /**
     * Fill `into` with everything that stands where the floor cannot be walked. `sx,sz` point toward the eye;
     * `occupied` holds "x:z" of those standing on the board. Returns the squares cut down to let the eye in.
     */
    walls({into,shownAt,first,sx,sz,occupied,worldUV}){
      const cut=new Set(),set=gathering();set.extra=[];
      const reach=new Uint8Array(floor.cols*floor.rows);
      const seen=(x,z)=>open(x,z)&&shownAt(x,z);
      for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
        if(!seen(x,z))continue;
        for(let dz=-REACH;dz<=REACH;dz++)for(let dx=-REACH;dx<=REACH;dx++){
          const nx=x+dx,nz=z+dz;
          if(nx<0||nz<0||nx>=floor.cols||nz>=floor.rows)continue;
          const near=REACH+1-Math.max(Math.abs(dx),Math.abs(dz));
          if(near>reach[nz*floor.cols+nx])reach[nz*floor.cols+nx]=near;
        }
      }
      const rock=[],behind=(shelter)=>[...occupied].some(spot=>{
        const [x,z]=spot.split(':').map(Number);
        for(let k=1;k<=3;k++){const at=key(x+k*sx,z+k*sz);if(shelter.wall.has(at)||shelter.within.has(at))return true;}
        return false;
      });
      for(const shelter of shelters){
        const present=shelter.walls.some(([x,z])=>reach[z*floor.cols+x]===REACH+1||reach[z*floor.cols+x]===REACH);
        const known=shelter.inside.some(([x,z])=>shownAt(x,z));
        // Through a character's eyes the roof is the ceiling, and stays on.
        const state=!present?'none':first?'on':known?'off':behind(shelter)?'ghost':'on';
        if(state!==shelter.state){
          shelter.state=state;
          shelter.roof.group.visible=state==='on'||state==='ghost';
          for(const {mesh,worn,ghost,drop} of shelter.roof.skins){mesh.material=state==='ghost'?ghost:worn;mesh.visible=!(drop&&state==='ghost');mesh.castShadow=state==='on'&&!drop;}
        }
        if(!present)continue;
        // With the roof off, whatever stands between the eye and the inside is cut down. Rock is two or
        // three squares thick, so for a cave that means looking further than the next square.
        const deep=shelter.kind==='cave'?3:1,nearSide=[];
        for(let i=0;i<=deep;i++)for(let j=0;j<=deep;j++)if((i||j)&&Math.abs(i-j)<2)nearSide.push([i*sx,j*sz]);
        // A door round the back would still be hidden by the near logs, so those come down too.
        const [ox,oz]=OUT[shelter.facing]??[0,0],round=state==='ghost'&&ox*sx+oz*sz<0;
        for(const [x,z] of shelter.walls){
          const low=(state==='off'||round)&&nearSide.some(([dx,dz])=>shelter.within.has(key(x-dx,z-dz)));
          if(low)cut.add(key(x,z));
          if(shelter.kind==='cabin')logs(set,shelter,x,z,low);
          else rock.push([x,z,low?.42:1.8]);
        }
      }
      // Once any of the lord's hold is in sight, the whole of its wall stands up: it is what the party is heading for.
      const {left,top,right,bottom}=floor.hold;
      let looming=false;
      for(let z=top;z<=bottom&&!looming;z++)for(let x=left;x<=right&&!looming;x++)looming=!open(x,z)&&reach[z*floor.cols+x]>=REACH-1;
      for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
        const near=reach[z*floor.cols+x],held=inHold(x,z);
        if(!near&&!(held&&looming)||open(x,z)||shelterWalls.has(key(x,z)))continue;
        const edge=near>=REACH;
        if(held){
          // The hold stays a fortress of blue ice.
          set.put('ground',mat.drift,x+.5,0,z+.5);
          const low=!first&&(seen(x-sx,z)||seen(x,z-sz)||seen(x-sx,z-sz));
          if(low)cut.add(key(x,z));
          rock.push([x,z,low?.32:first?2.1:1.75]);
          continue;
        }
        // Anything tall up to two squares on the near side of known ground would stand in front of it.
        let front=false;
        for(let i=0;i<3&&!front&&!first;i++)for(let j=0;j<3&&!front;j++)if((i||j)&&Math.abs(i-j)<2)front=seen(x-i*sx,z-j*sz);
        // A reindeer's own patch is left clear.
        if(deerAt.has(key(x,z)))set.put('ground',mat.drift,x+.5,0,z+.5);
        else country(set,x,z,edge,front);
      }
      for(const {item,beside,x,z} of deer)item.visible=beside.some(([dx,dz])=>seen(x+dx,z+dz));
      set.into(into);
      for(const item of set.extra)into.add(item);
      if(rock.length)for(const [geometry,material] of roughWalls(rock,open,mat,worldUV)){
        const item=new THREE.Mesh(geometry,material);item.castShadow=item.receiveShadow=true;into.add(item);
      }
      return cut;
    },
    /** Move the snow and the chimney smoke. `still` holds them for players who have asked for less motion. */
    tick(dt,t,center,still,faceEye,daylight=1){
      // Flakes are only as white as the light on them.
      snow.points.material.color.setRGB(.42+.58*daylight,.5+.5*daylight,.72+.28*daylight,THREE.SRGBColorSpace);
      for(const {item,textures,phase} of deer){
        if(faceEye)item.rotation.y=faceEye(item.position);
        item.material.map=textures[!still&&(t*.11+phase)%1>.62?1:0];
      }
      snow.points.visible=!still;
      if(still){for(const shelter of shelters)for(const puff of shelter.roof.puffs)puff.material.opacity=0;return;}
      const {flakes,position}=snow,half=SPAN/2;
      flakes.forEach((flake,i)=>{
        flake.y-=flake.speed*dt;
        if(flake.y<0)flake.y+=HIGH;
        const x=center.x+wrap(flake.x+Math.sin(t*.7+flake.sway)*.4+t*.25-center.x+half)-half;
        const z=center.z+wrap(flake.z+Math.cos(t*.5+flake.sway)*.4-center.z+half)-half;
        // It does not snow indoors.
        const roofed=flake.y<EAVE+RISE&&shelters.some(shelter=>shelter.within.has(Math.floor(x)+','+Math.floor(z)));
        position[i*3]=x;position[i*3+1]=roofed?-50:flake.y;position[i*3+2]=z;
      });
      snow.geometry.attributes.position.needsUpdate=true;
      for(const shelter of shelters)for(const puff of shelter.roof.puffs){
        const {x,y,z,phase}=puff.userData,age=(t*.16+phase)%1;
        puff.position.set(x+age*.9,y+age*1.5,z-age*.2);
        puff.scale.setScalar(.35+age*.8);
        puff.material.opacity=.55*(1-age)*Math.min(1,age*6);
      }
    },
  };
}
