// Ruins under the open sky, for maps of the "Jungle ruins" style: grass underfoot, broken mossy masonry where
// the rock is a small block, stepped temples where it is a deep one, and jungle where it runs on to the edge.
// Trees, tents, paving, idols and great bones can stand on a map of any style. The plants and stonework are
// drawn in jungle-art.mjs.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {jungleSprites} from './jungle-art.mjs';
import {billboardMaterial,patch} from './wilds.mjs';

/** What a floor needs the sprites for, whatever its style. Tents are drawn here only among the ruins. */
export const GREENERY=['tree','paving','idol','ribs'];
export const isGrown=floor=>floor.theme==='jungle'||floor.props.some(prop=>GREENERY.includes(prop.kind));

/** A patch of rock this small, clear of the edge, is a ruined building; anything bigger is jungle. */
const RUIN=170;
const CHUNK=8,LOW=.32;

const chance=(x,z,n=0)=>{let h=Math.imul(x+11,374761393)^Math.imul(z+5,668265263)^Math.imul(n+1,2246822519);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296;};

// ---------- ground and masonry ----------
const speckle=(c,size,colours,count,w,h,seed)=>{
  for(let i=0;i<count;i++){c.fillStyle=colours[i%colours.length];c.fillRect(Math.floor(chance(i,seed)*size),Math.floor(chance(seed,i,1)*size),w,h);}
};
const grass=c=>{
  c.fillStyle='#3d5a30';c.fillRect(0,0,48,48);
  // Black earth and leaf litter show through all over.
  for(let i=0;i<11;i++){
    const x=Math.floor(chance(i,21)*48),y=Math.floor(chance(21,i)*48),r=3+Math.floor(chance(i,i,4)*5);
    for(let dy=-r;dy<=r;dy++)for(let dx=-r-2;dx<=r+2;dx++)if((dx*dx)/2+dy*dy<r*r*(.5+chance(x+dx,y+dy,2)*.7)){
      c.fillStyle=chance(x+dx,y+dy,5)<.25?'#5b4a2c':chance(x+dx,y+dy,6)<.4?'#44391f':'#4d4023';c.fillRect((x+dx+48)%48,(y+dy+48)%48,1,1);
    }
  }
  speckle(c,48,['#314b27','#47652f'],110,3,2,3);
  speckle(c,48,['#587a36','#283d21'],80,1,2,7);
  speckle(c,48,['#7a6b35','#8a5a2e'],22,2,1,13);
};
const masonry=(base,light,dark,moss,glyphs)=>c=>{
  c.fillStyle=base;c.fillRect(0,0,32,32);
  for(let row=0;row<4;row++){
    c.fillStyle=dark;c.fillRect(0,row*8+7,32,1);
    for(let i=0;i<3;i++){
      const x=(row*7+i*11)%32;
      c.fillStyle=dark;c.fillRect(x,row*8,1,7);c.fillStyle=light;c.fillRect((x+1)%32,row*8,8,1);
    }
  }
  // A carved band: squared spirals, the work of whoever built the city.
  if(glyphs){
    c.fillStyle=base;c.fillRect(0,8,32,7);c.fillStyle=dark;
    for(let x=0;x<32;x+=8){c.fillRect(x+1,9,6,1);c.fillRect(x+6,9,1,5);c.fillRect(x+3,13,4,1);c.fillRect(x+3,11,1,2);c.fillRect(x+3,11,2,1);}
    c.fillStyle=light;for(let x=0;x<32;x+=8)c.fillRect(x+1,10,5,1);
  }
  speckle(c,32,moss,30,3,2,base.charCodeAt(2));
};
const cobbles=c=>{
  c.fillStyle='#4a4a30';c.fillRect(0,0,48,48);
  for(let row=0;row<4;row++)for(let i=0;i<4;i++){
    const x=(i*12+row%2*6)%48,y=row*12,tone=chance(i,row,4),w=9+Math.floor(chance(row,i,6)*3),h=9+Math.floor(chance(i,row,8)*3);
    c.fillStyle=tone<.33?'#6d6c55':tone<.7?'#7b7a61':'#87856b';c.fillRect(x+1,y+1,w,h);
    c.fillStyle='#9a9879';c.fillRect(x+1,y+1,w,1);c.fillStyle='#55543f';c.fillRect(x+1,y+h,w,1);
    // Cracked and broken at a corner.
    c.fillStyle='#4a4a30';
    if(tone<.6)for(let k=0;k<6;k++)c.fillRect(x+3+k,y+3+Math.floor(k*tone),1,1);
    c.fillRect(x+w-1,y+1,2,2+Math.floor(tone*3));
  }
  speckle(c,48,['#45672f','#557a38'],46,3,2,9);
};

const repeating=(painted,draw,size)=>{
  const texture=painted(draw,size);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  return texture;
};
/** The stone and grass of the style; `painted` is the board's own canvas-to-texture. */
export function jungleMaterials(painted){
  const lambert=(draw,size,repeat,options={})=>{
    const texture=repeating(painted,draw,size);texture.repeat.set(repeat,repeat);
    return new THREE.MeshLambertMaterial({map:texture,...options});
  };
  return {
    floor:lambert(grass,48,1,{vertexColors:true}),
    wall:lambert(masonry('#6f715d','#878970','#3f4236',['#3f6030','#527839'],true),32,1.4),
    cap:lambert(masonry('#85876d','#9fa083','#55574a',['#476a33','#5f8a3e']),32,1.4),
    carved:lambert(masonry('#747562','#909178','#44463a',['#48682f'],true),32,1.4),
  };
}

let cloth=null;
/** The materials every jungle map shares, made once the sprites have loaded. */
function sprites(painted,glow){
  if(cloth)return cloth;
  const drawn=jungleSprites(),places=new Map();
  const size=512,sheet=document.createElement('canvas');sheet.width=sheet.height=size;
  const c=sheet.getContext('2d');c.imageSmoothingEnabled=false;
  let x=1,y=1,shelf=0;
  const room=(name,w,h,paint)=>{
    if(x+w+1>size){x=1;y+=shelf+2;shelf=0;}
    paint(x,y);
    places.set(name,{w,h,uv:[x/size,1-(y+h)/size,(x+w)/size,1-y/size]});
    x+=w+2;shelf=Math.max(shelf,h);
  };
  for(const [name,sprite] of Object.entries(drawn))room(name,sprite.w,sprite.h,(left,top)=>sprite.px.forEach((colour,i)=>{
    if(colour){c.fillStyle=colour;c.fillRect(left+i%sprite.w,top+Math.floor(i/sprite.w),1,1);}
  }));
  const picture=painted(g=>g.drawImage(sheet,0,0),size,size);
  const uniforms={azimuth:{value:Math.PI/4},firstPerson:{value:0},clock:{value:0},peek:{value:Array.from({length:8},()=>new THREE.Vector3())},peeks:{value:0}};
  const paving=repeating(painted,cobbles,48);
  return cloth={
    places,uniforms,
    billboard:billboardMaterial(picture,uniforms),
    lying:new THREE.MeshLambertMaterial({map:picture,alphaTest:.5,side:THREE.DoubleSide}),
    shade:new THREE.MeshBasicMaterial({map:glow,color:0x000000,transparent:true,opacity:.34,depthWrite:false}),
    paving:new THREE.MeshLambertMaterial({map:paving}),
    thicket:new THREE.MeshLambertMaterial({color:0x2c4a26}),
  };
}

export function layJungle({floor,mat,world,groups,areaAt,rise,painted,glow}){
  const art=sprites(painted,glow),walled=floor.theme==='jungle';
  const {cols,rows}=floor;
  const open=(x,z)=>(floor.grid[z]?.[x]??'#')!=='#';
  const inside=(x,z)=>x>=0&&z>=0&&x<cols&&z<rows;
  const taken=new Set(floor.props.map(prop=>prop.x+','+prop.z));

  // Which rock is a building and which is jungle.
  const wild=new Uint8Array(cols*rows),sorted=new Uint8Array(cols*rows);
  if(walled)for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    if(open(x,z)||sorted[z*cols+x])continue;
    const blob=[[x,z]];sorted[z*cols+x]=1;
    let edge=false;
    for(const [ax,az] of blob){
      if(!ax||!az||ax===cols-1||az===rows-1)edge=true;
      for(const [bx,bz] of [[ax-1,az],[ax+1,az],[ax,az-1],[ax,az+1]])
        if(inside(bx,bz)&&!open(bx,bz)&&!sorted[bz*cols+bx]){sorted[bz*cols+bx]=1;blob.push([bx,bz]);}
    }
    if(edge||blob.length>RUIN)for(const [ax,az] of blob)wild[az*cols+ax]=1;
  }
  const near=(x,z,reach)=>{
    for(let dz=-reach;dz<=reach;dz++)for(let dx=-reach;dx<=reach;dx++)if(open(x+dx,z+dz))return true;
    return false;
  };

  // How far in from open ground each square of a building lies: a deep block is raised in steps, as a temple.
  const depth=new Uint8Array(cols*rows);
  if(walled){
    let edge=[];
    for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)
      if(!open(x,z)&&!wild[z*cols+x]&&[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]].some(([a,b])=>open(x+a,z+b))){depth[z*cols+x]=1;edge.push([x,z]);}
    for(let step=2;edge.length&&step<9;step++){
      const next=[];
      for(const [x,z] of edge)for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const bx=x+a,bz=z+b;
        if(inside(bx,bz)&&!open(bx,bz)&&!wild[bz*cols+bx]&&!depth[bz*cols+bx]){depth[bz*cols+bx]=step;next.push([bx,bz]);}
      }
      edge=next;
    }
  }

  // The jungle itself never turns with the view, so it is grown once, a patch at a time.
  const thickets=[];
  if(walled)for(let cz=0;cz<rows;cz+=CHUNK)for(let cx=0;cx<cols;cx+=CHUNK){
    const growth=patch(),ground=[],group=new THREE.Group();
    for(let z=cz;z<Math.min(rows,cz+CHUNK);z++)for(let x=cx;x<Math.min(cols,cx+CHUNK);x++){
      if(!wild[z*cols+x]||!near(x,z,7))continue;
      ground.push(new THREE.BoxGeometry(1,.3,1).translate(x+.5,-.05,z+.5));
      const jitter=n=>(chance(x,z,n)-.5)*.6,sx=x+.5+jitter(1),sz=z+.5+jitter(2),pick=chance(x,z,3);
      // Undergrowth beside the open ground, so no crown stands over a square that is played on.
      if(near(x,z,1)){
        if(pick<.85)growth.stand(art.places.get(pick<.3?'fern':pick<.45?'broadleaf':pick<.55?'cycad':pick<.8?'tallgrass':pick<.82?'bloom':'fern'),sx,.1,sz,{scale:.75+chance(x,z,4)*.35,flip:chance(x,z,14)<.5,sway:1});
      }else if((x+z*3)%3===0||pick<.14){
        const name=pick<.34?'giant':pick<.58?'giant2':pick<.72?'palmtall':pick<.86?'palm':'treefern';
        growth.stand(art.places.get(name),sx,.1,sz,{scale:.7+chance(x,z,4)*.3,flip:chance(x,z,5)<.5,sway:.6});
      }else if(pick<.62)growth.stand(art.places.get(pick<.4?'broadleaf':pick<.52?'fern':'treefern'),sx,.1,sz,{scale:pick<.52?1.2:.8,flip:pick<.2,sway:.5});
    }
    if(!ground.length)continue;
    const bed=new THREE.Mesh(mergeGeometries(ground),art.thicket);bed.receiveShadow=true;group.add(bed);
    for(const part of ground)part.dispose();
    growth.bake(group,art.billboard,art.lying,art.shade);
    world.add(group);
    thickets.push({group,cx,cz});
  }

  // What stands or lies on the map, and a scatter of weeds on the open ground; each in its own area's fog.
  const byArea=new Map();
  const spot=(x,z)=>{
    const area=areaAt(x,z);
    if(!byArea.has(area))byArea.set(area,{growth:patch(),stones:[]});
    return byArea.get(area);
  };
  for(const {kind,x,z} of floor.props){
    if(!(GREENERY.includes(kind)||walled&&kind==='tent')||areaAt(x,z)<0)continue;
    const {growth,stones}=spot(x,z),y=rise(x+.5,z+.5);
    if(kind==='paving'){
      const slab=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(x+.5,y+.012,z+.5),position=slab.attributes.position,uv=slab.attributes.uv;
      for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/3,position.getZ(i)/3);
      stones.push(slab);
    }else if(kind==='tree'){
      const pick=chance(x,z,6);
      growth.shadow(x+.5,y+.02,z+.5,.75);
      growth.stand(art.places.get(pick<.3?'palm':pick<.5?'palmtall':pick<.82?'treefern':'giant'),x+.5,y,z+.55,{scale:pick<.82?.72:.58,flip:chance(x,z,15)<.5,sway:.6});
    }else if(kind==='tent'){
      growth.shadow(x+.5,y+.02,z+.5,.95);
      growth.stand(art.places.get('tent'),x+.5,y,z+.6,{scale:.95,flip:chance(x,z,7)<.5});
    }else if(kind==='idol'){
      growth.shadow(x+.5,y+.02,z+.5,.75);
      growth.stand(art.places.get('idol'),x+.5,y,z+.55,{scale:.82});
    }else{
      growth.shadow(x+.5,y+.02,z+.5,1.5);
      growth.stand(art.places.get('ribs'),x+.5,y,z+.55,{scale:.85,flip:chance(x,z,16)<.5});
    }
  }
  if(walled)for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    if(floor.grid[z][x]!=='.'||taken.has(x+','+z)||areaAt(x,z)<0)continue;
    const pick=chance(x,z,8);
    if(pick<.09)spot(x,z).growth.stand(art.places.get(pick<.06?'tuft':pick<.075?'tallgrass':pick<.085?'fern':'bloom'),x+.2+chance(x,z,9)*.6,rise(x+.5,z+.5),z+.2+chance(x,z,10)*.6,{scale:pick<.06?.7:.45,sway:pick<.085?1:0});
  }
  for(const [area,{growth,stones}] of byArea){
    if(stones.length){
      const slabs=new THREE.Mesh(mergeGeometries(stones),art.paving);slabs.receiveShadow=true;groups[area].add(slabs);
      for(const part of stones)part.dispose();
    }
    growth.bake(groups[area],art.billboard,art.lying,art.shade);
  }

  return {
    walled,
    /** Fill `into` with the broken walls round the known ground, and show the jungle beside it. */
    walls({into,shownAt,first,sx,sz,worldUV}){
      for(const {group,cx,cz} of thickets){
        let seen=false;
        for(let z=cz-3;z<cz+CHUNK+3&&!seen;z++)for(let x=cx-3;x<cx+CHUNK+3;x++)if(open(x,z)&&shownAt(x,z)){seen=true;break;}
        group.visible=seen;
      }
      const bodies=[],caps=[],vines=[],tufts=patch();
      const block=(w,h,d,x,y,z)=>worldUV(new THREE.BoxGeometry(w,h,d).translate(x,y+h/2,z),1.4);
      for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
        if(open(x,z)||wild[z*cols+x])continue;
        // The middle of a temple is further from the ground than a wall is.
        let known=false;const reach=Math.max(2,depth[z*cols+x]);
        for(let dz=-reach;dz<=reach&&!known;dz++)for(let dx=-reach;dx<=reach;dx++)if(open(x+dx,z+dz)&&shownAt(x+dx,z+dz)){known=true;break;}
        if(!known)continue;
        // Between the eye and known ground a wall comes down to a kerb.
        const front=!first&&((open(x-sx,z)&&shownAt(x-sx,z))||(open(x,z-sz)&&shownAt(x,z-sz))||(open(x-sx,z-sz)&&shownAt(x-sx,z-sz)));
        const broken=chance(x,z,11),deep=depth[z*cols+x];
        const height=front&&deep<2?LOW:deep>1?.62+(deep-1)*.62:broken<.66?1.08:broken<.86?.72:1.42;
        bodies.push(block(1,height,1,x+.5,-.2,z+.5));
        caps.push(block(1.02,.1,1.02,x+.5,height-.2,z+.5));
        if(!front&&chance(x,z,12)<.14)tufts.stand(art.places.get(chance(x,z,13)<.6?'fern':'tallgrass'),x+.5,height-.14,z+.5,{scale:.55,sway:1});
        // Creepers hang down the faces that are turned to the eye.
        if(front||first)continue;
        for(const [ox,oz,turn] of [[sx,0,sx*Math.PI/2],[0,sz,sz>0?0:Math.PI]]){
          if(!open(x+ox,z+oz)||chance(x+ox,z+oz,17)>.36)continue;
          const place=art.places.get(chance(x,z,18)<.5?'vine':'vine2'),w=.86,h=Math.min(height+.1,w*place.h/place.w);
          const sheet=new THREE.PlaneGeometry(w,h).rotateY(turn).translate(x+.5+ox*.525,height-.1-h/2,z+.5+oz*.525),uv=sheet.attributes.uv,[u0,v0,u1,v1]=place.uv;
          for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)?u1:u0,uv.getY(i)?v1:v1-(v1-v0)*h/(w*place.h/place.w));
          vines.push(sheet);
        }
      }
      if(bodies.length){
        for(const [parts,material] of [[bodies,mat.wall],[caps,mat.cap]]){
          const item=new THREE.Mesh(mergeGeometries(parts),material);item.castShadow=item.receiveShadow=true;into.add(item);
          for(const part of parts)part.dispose();
        }
        tufts.bake(into,art.billboard,art.lying,art.shade);
        if(vines.length){
          into.add(new THREE.Mesh(mergeGeometries(vines),art.lying));
          for(const part of vines)part.dispose();
        }
      }
    },
    /** Keep the sprites facing the eye, swaying, and thinned where they would hide someone. */
    tick({azimuth,first,clock,occupied=[]}){
      art.uniforms.azimuth.value=azimuth;art.uniforms.firstPerson.value=first?1:0;art.uniforms.clock.value=clock;
      const list=[...occupied].slice(0,8);
      list.forEach((id,i)=>{const [x,z]=String(id).split(/[,:]/).map(Number);art.uniforms.peek.value[i].set(x+.5,rise(x+.5,z+.5),z+.5);});
      art.uniforms.peeks.value=list.length;
    },
  };
}
