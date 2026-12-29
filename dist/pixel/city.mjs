// Bellwater's buildings and street furniture on the pixel board: timber-framed houses under tiled roofs, the
// bell tower, the mill, stalls, the fountain and the stone of the bridges. Everything is painted here.
// Only how the place looks; the squares it fills are settled by the map.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const STOREY=1.15;
const hash=(x,z,n=0)=>{
  let h=Math.imul(x+101,374761393)^Math.imul(z+53,668265263)^Math.imul(n+7,2246822519);
  h=Math.imul(h^h>>>13,1274126177);
  return((h^h>>>16)>>>0)/4294967296;
};

// ---------- textures ----------
/** Snow lying in broken drifts over a roof or an awning, the colour still showing between. */
const underSnow=(draw,name)=>(c,w,h)=>{
  draw(c,w,h);
  const seed=[...name].reduce((sum,letter)=>sum+letter.charCodeAt(0),0);
  for(let row=0;row*8<h;row++)for(let i=0;i*8<w;i++){
    const roll=hash(i,row,seed);
    if(roll>.56)continue;
    c.fillStyle=roll<.2?'#eef3fc':roll<.42?'#dde6f5':'#c9d6ec';
    // Half a tile or a whole one, never to the lip, so each row still reads.
    c.fillRect(i*8+(row%2)*4-1,row*8,roll<.3?10:7,roll<.14?6:4);
  }
};
function painted(draw,width=96,height=width){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return map;
}
const flecks=(c,colour,count,w,h,seed,width=96,height=96)=>{
  c.fillStyle=colour;
  for(let i=0;i<count;i++)c.fillRect(Math.floor(hash(i,seed,1)*width),Math.floor(hash(i,seed,2)*height),w,h);
};
/** One bay of one storey: plaster between dark beams, with a brace in one half. */
const timbered=(base,dark,light)=>(c,w,h)=>{
  c.fillStyle=base;c.fillRect(0,0,w,h);
  flecks(c,dark,70,3,2,3,w,h);flecks(c,light,60,2,2,4,w,h);
  c.fillStyle='#5a3b28';
  c.fillRect(0,0,w,5);c.fillRect(0,h-4,w,4);c.fillRect(0,0,4,h);c.fillRect(w/2+20,0,3,h);
  for(let i=0;i<h-8;i++)c.fillRect(w/2+23+Math.floor(i*(w/2-25)/(h-8)),h-5-i,3,1);
  c.fillStyle='#7a5238';c.fillRect(0,0,w,1);
};
const masonry=(tones,mortar)=>(c,w,h)=>{
  c.fillStyle=mortar;c.fillRect(0,0,w,h);
  for(let row=0;row*12<h;row++)for(let i=-1;i*24<w;i++){
    const x=i*24+(row%2)*12,tone=tones[Math.floor(hash(i,row,5)*tones.length)];
    c.fillStyle=tone;c.fillRect(x+1,row*12+1,22,10);
    c.fillStyle='#ffffff22';c.fillRect(x+1,row*12+1,22,2);
  }
};
const logs=(c,w,h)=>{
  c.fillStyle='#7a5433';c.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=12){c.fillStyle='#96693f';c.fillRect(0,y,w,4);c.fillStyle='#4a301d';c.fillRect(0,y+10,w,2);}
  flecks(c,'#5e3f26',60,7,1,6,w,h);
};
/** Rows of rounded tiles, each row lapping the one below. */
const tiles=(tones,shade,lit)=>(c,w,h)=>{
  c.fillStyle=shade;c.fillRect(0,0,w,h);
  for(let row=0;row*8<h;row++)for(let i=-1;i*8<w;i++){
    const x=i*8+(row%2)*4;
    c.fillStyle=tones[Math.floor(hash((i+12)%12,row,9)*tones.length)];
    c.fillRect(x+1,row*8,6,6);c.fillRect(x+2,row*8+6,4,1);
    c.fillStyle=lit;c.fillRect(x+1,row*8,6,1);
  }
};
const stripes=colour=>(c,w,h)=>{
  c.fillStyle='#f0e6d0';c.fillRect(0,0,w,h);
  c.fillStyle=colour;for(let x=0;x<w;x+=16)c.fillRect(x,0,8,h);
  c.fillStyle='#00000030';c.fillRect(0,h-6,w,6);
};
const WALLS={cream:timbered('#e8d9b4','#d9c79c','#f4e8c8'),white:timbered('#e9e6da','#d8d4c6','#f7f5ec'),
  ochre:timbered('#d9a955','#c59645','#e8bd6c'),rose:timbered('#d8a795','#c89483','#e6bcac'),
  stone:masonry(['#c4b59a','#b9aa90','#cfc0a4'],'#8a7d68'),timber:logs};
const ROOFS={red:tiles(['#b9462f','#a83d29','#c65338'],'#722819','#da6e4c'),orange:tiles(['#d2703a','#c4632f','#dd8148'],'#8a421c','#ee9a5e'),
  slate:tiles(['#4d5666','#444c5a','#586274'],'#2b313c','#6e7a8e'),green:tiles(['#4f7a70','#466e65','#5b887d'],'#2c4a44','#78a498')};
const AWNINGS=['#c8443c','#3f7a5a','#3f6fb0','#d99a2b'];

/** A round clock with its hands at ten past ten. */
const clockFace=c=>{
  c.clearRect(0,0,64,64);
  c.fillStyle='#2a2018';c.beginPath();c.arc(32,32,30,0,7);c.fill();
  c.fillStyle='#f1e7cc';c.beginPath();c.arc(32,32,26,0,7);c.fill();
  c.fillStyle='#2a2018';
  for(let i=0;i<12;i++)c.fillRect(31+Math.round(Math.sin(i*Math.PI/6)*21),31-Math.round(Math.cos(i*Math.PI/6)*21),3,3);
  c.strokeStyle='#2a2018';c.lineWidth=4;c.beginPath();c.moveTo(18,24);c.lineTo(32,32);c.lineTo(48,22);c.stroke();
};
/** The board that swings by the Driftwood's door: a foaming tankard over a length of driftwood. */
const tavernSign=c=>{
  c.fillStyle='#5b3a20';c.fillRect(0,0,64,48);c.fillStyle='#a97a48';c.fillRect(3,3,58,42);
  c.fillStyle='#e8b84a';c.fillRect(20,13,20,22);c.fillStyle='#f7f1e0';c.fillRect(18,8,24,8);c.fillRect(22,5,8,4);
  c.fillStyle='#8a5a20';c.fillRect(40,17,7,3);c.fillRect(44,20,3,9);c.fillRect(40,29,7,3);
  c.fillStyle='#e8d7ae';c.fillRect(10,38,44,4);c.fillRect(8,36,8,3);c.fillRect(48,40,9,3);
};

/** Each shop hangs out a picture of its trade, for those who don't read. */
const SIGNS={
  bakery:c=>{ // a crusty loaf
    c.fillStyle='#b5732f';c.fillRect(12,18,40,18);c.fillRect(16,13,32,6);c.fillStyle='#e0a550';c.fillRect(16,16,32,7);
    c.fillStyle='#7c4a1c';for(const x of [20,30,40])c.fillRect(x,14,4,10);
  },
  smithy:c=>{ // an anvil
    c.fillStyle='#2b2f38';c.fillRect(14,13,34,9);c.fillRect(8,15,8,5);c.fillRect(24,22,14,9);c.fillRect(17,31,28,6);
    c.fillStyle='#9aa4b6';c.fillRect(14,13,34,3);
  },
  general:c=>{ // a lantern
    c.fillStyle='#3a2c1c';c.fillRect(26,6,12,4);c.fillRect(22,10,20,5);c.fillRect(22,33,20,5);c.fillRect(22,15,3,18);c.fillRect(39,15,3,18);
    c.fillStyle='#ffd36a';c.fillRect(25,15,14,18);c.fillStyle='#fff4c8';c.fillRect(29,20,6,9);
  },
  apothecary:c=>{ // a green phial
    c.fillStyle='#8a5a30';c.fillRect(27,6,10,6);c.fillStyle='#dfeee6';c.fillRect(28,12,8,8);c.fillRect(19,20,26,19);
    c.fillStyle='#3fa66a';c.fillRect(21,26,22,11);c.fillStyle='#bdf0cf';c.fillRect(23,28,4,6);
  },
  curios:c=>{ // a star
    c.fillStyle='#f4d66a';c.fillRect(29,7,6,32);c.fillRect(16,20,32,6);c.fillRect(24,15,16,16);
    c.fillStyle='#fff6cf';c.fillRect(29,18,6,10);
  },
};
const shopSign=shop=>c=>{
  c.fillStyle='#5b3a20';c.fillRect(0,0,64,48);c.fillStyle=shop==='curios'?'#4a3670':'#e6d3a6';c.fillRect(3,3,58,42);
  SIGNS[SMITHS.has(shop)?'smithy':{village:'general',march:'apothecary',deeps:'general',glowhollow:'apothecary',cinder:'general',stonewatch:'general',hearth:'general'}[shop]??shop]?.(c);
};
const SMITHS=new Set(['marchsmith','deepsmith','cindersmith','holdsmith','hearthsmith']);
const SHOP_AWNING={bakery:3,smithy:0,general:2,apothecary:1,curios:2,village:0,march:1,marchsmith:0,
  glowhollow:1,deepsmith:2,cinder:0,cindersmith:3,stonewatch:2,holdsmith:0,hearth:3,hearthsmith:0};

/**
 * The city's materials. `uniforms` carries where the heroes stand, so whatever would hide one is thinned.
 */
export function layCity(uniforms,season='summer'){
  const winter=season==='winter';
  /** Thin out whatever stands between the eye and a hero. */
  const seeThrough=material=>{
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{peek:uniforms.peek,peeks:uniforms.peeks,azimuth:uniforms.azimuth,firstPerson:uniforms.firstPerson});
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 standing;')
        .replace('#include <project_vertex>','#include <project_vertex>\nstanding=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 standing;uniform vec3 peek[8];uniform int peeks;uniform float azimuth,firstPerson;`)
        .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        if(firstPerson<.5){
          vec2 toward=vec2(sin(azimuth),cos(azimuth)),side=vec2(toward.y,-toward.x);
          for(int i=0;i<8;i++){
            if(i>=peeks)break;
            vec2 away=standing.xz-peek[i].xz;
            float front=dot(away,toward),across=abs(dot(away,side)),up=standing.y-peek[i].y;
            if(front>.3&&across<1.7&&up>.3&&up<front*1.2+2.4&&up>front*.55-1.2&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y)*2.,4.)<3.)discard;
          }
        }`);
    };
    material.customProgramCacheKey=()=>'city-see-through';
    return material;
  };
  const skin=(map,extra={})=>seeThrough(new THREE.MeshLambertMaterial({map,vertexColors:true,side:THREE.DoubleSide,...extra}));
  const flat=colour=>seeThrough(new THREE.MeshLambertMaterial({color:colour,vertexColors:true,side:THREE.DoubleSide}));
  const skins=new Map();
  const made=(name,make)=>{if(!skins.has(name))skins.set(name,make());return skins.get(name);};
  const wall=name=>made('wall:'+name,()=>skin(painted(WALLS[name]??WALLS.cream,96,name==='stone'||name==='timber'?96:72)));
  const roof=name=>made('roof:'+name,()=>skin(painted(winter?underSnow(ROOFS[name]??ROOFS.red,name):ROOFS[name]??ROOFS.red,96)));
  const snow=()=>made('snow',()=>flat(0xe8eef9));
  const trim=()=>made('trim',()=>flat(0x5a3b28));
  const wood=()=>made('wood',()=>flat(0x9a6c40));
  const stone=()=>made('stone',()=>skin(painted(masonry(['#b7ad9a','#aaa08e','#c4baa6'],'#7d7464'),96)));
  // Snow along the top of a thing, where it has somewhere to lie.
  const capped=(box,w,d,x,y,z)=>{if(winter)box(snow(),w,.07,d,x,y,z);};
  const straw=()=>made('straw',()=>flat(0xd3b257));
  // The fountain stands frozen.
  const water=()=>made('water',()=>new THREE.MeshLambertMaterial({color:winter?0xbcd6ee:0x4f8fc4,emissive:winter?0x1c2c3c:0x12304a,vertexColors:true}));
  const awning=i=>made('awning:'+i,()=>skin(painted(winter?underSnow(stripes(AWNINGS[i%AWNINGS.length]),'awning'+i):stripes(AWNINGS[i%AWNINGS.length]),64)));
  const clock=()=>made('clock',()=>skin(painted(clockFace,64),{alphaTest:.5}));
  const sign=()=>made('sign',()=>skin(painted(tavernSign,64,48)));
  const shopBoard=shop=>made('shop:'+shop,()=>skin(painted(shopSign(shop),64,48)));
  const colour=hex=>made('colour:'+hex,()=>flat(hex));
  const glow=hex=>made('glow:'+hex,()=>new THREE.MeshBasicMaterial({color:hex,vertexColors:true}));
  // Windows and lamp glass: dull sky by day, candlelight after dark.
  const glass=made('glass',()=>seeThrough(new THREE.MeshBasicMaterial({color:0x40586e,vertexColors:true,side:THREE.DoubleSide})));
  const lampGlass=made('lamp',()=>new THREE.MeshBasicMaterial({color:0xc9b070,vertexColors:true}));
  const day=new THREE.Color(0x40586e),night=new THREE.Color(0xffc86a),dull=new THREE.Color(0xb8a878),bright=new THREE.Color(0xffd98a);

  /** Gathers one piece of the country's buildings, then merges them by material. */
  function piece(){
    const parts=new Map(),movers=[];
    const add=(material,geometry,tone=1)=>{
      const plain=geometry.index?geometry.toNonIndexed():geometry;
      if(plain!==geometry)geometry.dispose();
      const colours=new Float32Array(plain.attributes.position.count*3).fill(tone);
      plain.setAttribute('color',new THREE.BufferAttribute(colours,3));
      if(!parts.has(material))parts.set(material,[]);
      parts.get(material).push(plain);
    };
    /** A flat face through these corners, in order; `uv` gives each corner its place on the picture. */
    const face=(material,corners,uv,tone)=>{
      const order=corners.length===3?[0,1,2]:[0,1,2,0,2,3],position=[],coords=[];
      for(const i of order){position.push(...corners[i]);coords.push(...uv[i]);}
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(coords,2));
      geometry.computeVertexNormals();
      add(material,geometry,tone);
    };
    const box=(material,w,h,d,x,y,z,tone)=>add(material,new THREE.BoxGeometry(w,h,d).translate(x,y+h/2,z),tone);
    const FRONT=[[0,0],[1,0],[1,1],[0,1]];
    /** An upright panel on a wall facing `n` = [nx,nz], `u` along it from its middle. */
    const panel=(material,[cx,cz],[nx,nz],u,y,w,h,out,tone)=>{
      const at=(du,dy)=>[cx+nz*(u+du)+nx*out,y+dy,cz-nx*(u+du)+nz*out];
      face(material,[at(-w/2,0),at(w/2,0),at(w/2,h),at(-w/2,h)],FRONT,tone);
    };
    const pane=(mid,n,u,y,w=.42,h=.5)=>{
      panel(trim(),mid,n,u,y-.05,w+.12,h+.12,.012);
      panel(glass,mid,n,u,y,w,h,.022);
      panel(trim(),mid,n,u,y,.045,h,.03);
      panel(trim(),mid,n,u,y+h/2,w,.045,.03);
      panel(wood(),mid,n,u,y-.08,w+.22,.06,.04);
    };
    /** The four walls of a box of a house, and their middles. */
    const walls=(material,x0,z0,x1,z1,base,top,tone,rows=STOREY)=>{
      const sides=[[[x0,z1],[x1,z1],[0,1]],[[x1,z1],[x1,z0],[1,0]],[[x1,z0],[x0,z0],[0,-1]],[[x0,z0],[x0,z1],[-1,0]]];
      return sides.map(([[ax,az],[bx,bz],n],i)=>{
        const long=Math.hypot(bx-ax,bz-az),u=long/1.5,v=(top-base)/rows;
        // The sides turned from the sun are a little darker.
        face(material,[[ax,base,az],[bx,base,bz],[bx,top,bz],[ax,top,az]],[[0,0],[u,0],[u,v],[0,v]],tone*[1,.9,.82,.86][i]);
        return {n,mid:[(ax+bx)/2,(az+bz)/2],long};
      });
    };
    /** A pitched roof over a box, its ridge along the longer way, with the gable ends filled in. */
    const pitched=(cover,gable,x0,z0,x1,z1,top,rise,tone,over=.24)=>{
      const along=x1-x0>=z1-z0,mx=(x0+x1)/2,mz=(z0+z1)/2;
      const run=Math.hypot((along?z1-z0:x1-x0)/2+over,rise);
      const eave=top-over*rise/((along?z1-z0:x1-x0)/2+over);
      if(along){
        const a=x0-over,b=x1+over,u=(b-a)/2,v=run/2;
        for(const [edge,shade] of [[z1+over,1],[z0-over,.84]])
          face(roof(cover),[[a,eave,edge],[b,eave,edge],[b,top+rise,mz],[a,top+rise,mz]],[[0,0],[u,0],[u,v],[0,v]],tone*shade);
        for(const [end,shade] of [[x0,.86],[x1,.92]])
          face(gable,[[end,top,z0],[end,top,z1],[end,top+rise,mz]],[[0,0],[(z1-z0)/1.5,0],[(z1-z0)/3,rise/STOREY]],shade);
        if(winter)box(snow(),b-a,.11,.3,mx,top+rise-.06,mz);else box(trim(),b-a,.09,.12,mx,top+rise-.05,mz);
      }else{
        const a=z0-over,b=z1+over,u=(b-a)/2,v=run/2;
        for(const [edge,shade] of [[x1+over,.94],[x0-over,.82]])
          face(roof(cover),[[edge,eave,a],[edge,eave,b],[mx,top+rise,b],[mx,top+rise,a]],[[0,0],[u,0],[u,v],[0,v]],tone*shade);
        for(const [end,shade] of [[z0,.82],[z1,1]])
          face(gable,[[x0,top,end],[x1,top,end],[mx,top+rise,end]],[[0,0],[(x1-x0)/1.5,0],[(x1-x0)/3,rise/STOREY]],shade);
        if(winter)box(snow(),.3,.11,b-a,mx,top+rise-.06,mz);else box(trim(),.12,.09,b-a,mx,top+rise-.05,mz);
      }
    };
    const pyramid=(material,x,y,z,radius,height,sides,tone=1,turn=Math.PI/4)=>
      add(material,new THREE.ConeGeometry(radius,height,sides,1,true,turn).translate(x,y+height/2,z),tone);

    function house(b){
      const {x,z,w,d,kind,storeys}=b,x0=x+.07,x1=x+w-.07,z0=z+.07,z1=z+d-.07;
      const church=kind==='church',top=church?2.9:storeys*STOREY+.12;
      const tone=.93+hash(x,z,11)*.14,skin_=wall(b.wall);
      box(stone(),x1-x0+.1,.16,z1-z0+.1,(x0+x1)/2,0,(z0+z1)/2,.85);
      const sides=walls(skin_,x0,z0,x1,z1,.1,top,tone);
      sides.forEach(({n,mid,long},side)=>{
        const bays=Math.max(1,Math.floor(long/1.45)),step=long/bays;
        // The door is on the near face, where the street is seen from.
        const door=side===0?kind==='tavern'||kind==='shop'||church?Math.floor(bays/2):Math.floor(hash(x,z,13)*bays):-1;
        for(let bay=0;bay<bays;bay++){
          const u=(bay+.5)*step-long/2;
          if(church){if(bay!==door)pane(mid,n,u,.7,.36,1.35);continue;}
          for(let floor=0;floor<storeys;floor++){
            if(floor===0&&bay===door)continue;
            pane(mid,n,u,.42+floor*STOREY);
          }
        }
        if(door>=0){
          // The Driftwood's door is where its square is.
          const u=kind==='tavern'?3.5-w/2:(door+.5)*step-long/2;
          panel(trim(),mid,n,u,.05,.76,1.02,.035);
          panel(wood(),mid,n,u,.08,.6,.9,.045);
          panel(glass,mid,n,u+.16,.55,.08,.08,.055);
          box(stone(),.9,.08,.34,mid[0]+u,0,mid[1]+.2);
          // The lintel over the door keeps a line of snow.
          capped(box,.8,.14,mid[0]+u,1.07,mid[1]+.08);
        }
      });
      const rise=church?2.1:Math.min(w,d)*.36+.34;
      pitched(b.roof,skin_,x0,z0,x1,z1,top,rise,.92+hash(x,z,12)*.16);
      if(b.chimney){
        const along=w>=d,at=hash(x,z,14)<.5?.22:.78;
        const cx=along?x0+(x1-x0)*at:(x0+x1)/2+.35,cz=along?(z0+z1)/2-.35:z0+(z1-z0)*at;
        box(stone(),.34,rise*.75+.35,.34,cx,top+rise*.2,cz,.8);
        box(trim(),.42,.09,.42,cx,top+rise*.95+.35,cz);
        capped(box,.36,.36,cx,top+rise*.95+.44,cz);
      }
      if(kind==='tavern'){
        // A second gable over the door, a swinging sign and the eaves hung with a lantern.
        const bx=x+1.6;
        box(trim(),.07,.07,.62,bx,1.95,z1+.3);
        face(sign(),[[bx,1.28,z1+.12],[bx,1.28,z1+.66],[bx,1.86,z1+.66],[bx,1.86,z1+.12]],FRONT);
        face(sign(),[[bx+.95,1.38,z1+.05],[bx+1.7,1.38,z1+.05],[bx+1.7,1.9,z1+.05],[bx+.95,1.9,z1+.05]],FRONT);
        box(lampGlass,.16,.22,.16,x+4.2,1.3,z1+.2);box(trim(),.22,.06,.22,x+4.2,1.52,z1+.2);
        face(awning(3),[[x+2.85,1.34,z1],[x+4.15,1.34,z1],[x+4.15,1.12,z1+.55],[x+2.85,1.12,z1+.55]],[[0,0],[1.4,0],[1.4,1],[0,1]]);
      }
      if(kind==='shop'){
        // An awning over the door and window, and the trade's board hung out both flat and end-on.
        const mx=(x0+x1)/2;
        face(awning(SHOP_AWNING[b.shop]??0),[[mx-1.25,1.36,z1],[mx+1.25,1.36,z1],[mx+1.25,1.14,z1+.55],[mx-1.25,1.14,z1+.55]],[[0,0],[2.5,0],[2.5,1],[0,1]]);
        face(shopBoard(b.shop),[[mx-.48,1.38,z1+.2],[mx+.48,1.38,z1+.2],[mx+.48,2.04,z1+.2],[mx-.48,2.04,z1+.2]],FRONT);
        const bx=x0+.25;
        box(trim(),.07,.07,.7,bx,2.02,z1+.34);
        face(shopBoard(b.shop),[[bx,1.3,z1+.08],[bx,1.3,z1+.68],[bx,1.95,z1+.68],[bx,1.95,z1+.08]],FRONT);
      }
      if(church){
        // The healer's lantern, lit beside the door.
        const lx=(x0+x1)/2+.74+.6;
        box(trim(),.06,.06,.3,lx,1.42,z1+.14);box(lampGlass,.2,.26,.2,lx,1.12,z1+.24);box(trim(),.28,.07,.28,lx,1.38,z1+.24);
        // A little bellcote on the west end of the ridge.
        box(wall('stone'),.7,.8,.7,x0+.7,top+rise-.25,(z0+z1)/2);
        pyramid(roof('slate'),x0+.7,top+rise+.55,(z0+z1)/2,.62,.7,4);
      }
    }
    function tower({x,z,w,d}){
      const x0=x+.12,x1=x+w-.12,z0=z+.12,z1=z+d-.12,top=5.6,mx=(x0+x1)/2,mz=(z0+z1)/2;
      box(stone(),x1-x0+.3,.3,z1-z0+.3,mx,0,mz,.85);
      const sides=walls(wall('stone'),x0,z0,x1,z1,.2,top,1);
      for(const {n,mid} of sides){
        pane(mid,n,0,1.1,.3,.7);
        panel(clock(),mid,n,0,3.05,1.2,1.2,.04);
        for(const u of [-.55,.55]){panel(trim(),mid,n,u,4.45,.6,.9,.02);panel(glass,mid,n,u,4.55,.44,.72,.03);}
      }
      for(const y of [2.6,4.25,top])box(stone(),x1-x0+.22,.14,z1-z0+.22,mx,y-.07,mz,1.1);
      if(winter)for(const y of [2.6,4.25])box(snow(),x1-x0+.24,.06,z1-z0+.24,mx,y+.07,mz);
      pyramid(roof('green'),mx,top,mz,(x1-x0)*.78,3.5,4);
      for(const [px,pz] of [[x0,z0],[x1,z0],[x1,z1],[x0,z1]])pyramid(roof('green'),px,top,pz,.28,.9,4);
      box(trim(),.07,.8,.07,mx,top+3.35,mz);box(lampGlass,.2,.2,.2,mx,top+4.1,mz);
    }
    function mill({x,z,w,d}){
      const mx=x+w/2,mz=z+d/2,top=3.5;
      add(wall('stone'),new THREE.CylinderGeometry(1.35,1.85,top,10).translate(mx,top/2,mz),1.12);
      pyramid(roof('orange'),mx,top,mz,1.6,1.5,10,1,0);
      const front=[mx+Math.SQRT1_2*1.5,mz+Math.SQRT1_2*1.5];
      panel(trim(),[mx,mz],[0,1],0,.05,.8,1.1,1.83);panel(wood(),[mx,mz],[0,1],0,.08,.64,.98,1.84);
      pane([mx,mz],[0,1],0,1.9,.4,.45);
      // The sails turn on a shaft that looks toward the eye.
      const hub=new THREE.Group();hub.position.set(front[0],top-.15,front[1]);hub.rotation.y=Math.PI/4;
      const sails=new THREE.Group();hub.add(sails);
      const arm=new THREE.BoxGeometry(.12,2.9,.08).translate(0,1.45,0),cloth=new THREE.PlaneGeometry(.62,2.2).translate(.36,1.75,0);
      for(let i=0;i<4;i++){
        const blade=new THREE.Group();blade.rotation.z=i*Math.PI/2;
        const spar=new THREE.Mesh(arm,new THREE.MeshLambertMaterial({color:0x5a3b28}));
        const canvas=new THREE.Mesh(cloth,new THREE.MeshLambertMaterial({color:0xefe6cc,side:THREE.DoubleSide}));
        blade.add(spar,canvas);sails.add(blade);
      }
      movers.push({node:hub,tick:t=>{sails.rotation.z=t*.5;}});
    }

    // ---------- the castle ----------
    /** A block of dressed stone, its top paved, with teeth along every edge. */
    function battlements(x0,z0,x1,z1,top,tone=1){
      walls(wall('stone'),x0,z0,x1,z1,0,top,tone);
      const u=(x1-x0)/1.5,v=(z1-z0)/1.5;
      face(wall('stone'),[[x0,top,z1],[x1,top,z1],[x1,top,z0],[x0,top,z0]],[[0,0],[u,0],[u,v],[0,v]],.72);
      box(stone(),x1-x0+.14,.14,z1-z0+.14,(x0+x1)/2,top-.14,(z0+z1)/2,.85);
      const merlon=(mx,mz)=>{box(wall('stone'),.34,.34,.34,mx,top,mz,tone*1.05);capped(box,.36,.36,mx,top+.34,mz);};
      for(let mx=x0+.2;mx<=x1-.15;mx+=.72)for(const mz of [z0+.18,z1-.18])merlon(mx,mz);
      for(let mz=z0+.9;mz<=z1-.8;mz+=.72)for(const mx of [x0+.18,x1-.18])merlon(mx,mz);
    }
    function rampart({x,z,w,d}){battlements(x+.05,z+.05,x+w-.05,z+d-.05,2.3,.96);}
    /** A tower under a sharp slate cap, with a slit of a window on each near face. */
    function spire(x0,z0,x1,z1,top){
      const mx=(x0+x1)/2,mz=(z0+z1)/2;
      walls(wall('stone'),x0,z0,x1,z1,0,top,.94).forEach(({n,mid},side)=>{
        if(side<2)for(const y of [1.1,2.5])if(y+.6<top)pane(mid,n,0,y,.16,.6);
      });
      box(stone(),x1-x0+.24,.18,z1-z0+.24,mx,top-.1,mz,1.05);
      pyramid(roof('slate'),mx,top+.05,mz,(x1-x0)*.8,(x1-x0)*.95,4);
      box(trim(),.07,.6,.07,mx,top+(x1-x0)*.95,mz);
      if(winter)box(snow(),x1-x0+.26,.08,z1-z0+.26,mx,top+.08,mz);
    }
    function turret({x,z,w,d}){spire(x+.3,z+.3,x+w-.3,z+d-.3,3.6);}
    /** The gatehouse: two towers, and between them a doorway with its iron half down. */
    function gate({x,z,w,d}){
      spire(x+.1,z+.1,x+2.9,z+d-.05,3.9);spire(x+w-2.9,z+.1,x+w-.1,z+d-.05,3.9);
      battlements(x+2.9,z+.4,x+w-2.9,z+d-.55,3,.9);
      const mid=[x+w/2,z+d-.55],south=[0,1];
      panel(colour(0x0d0a12),mid,south,0,0,1.9,1.9,.03);
      panel(colour(0x0d0a12),mid,south,0,1.9,1.4,.32,.031);
      for(let u=-.8;u<=.8;u+=.32)panel(colour(0x4a4e5a),mid,south,u,.95,.07,1.2,.05);
      for(const y of [1.15,1.6,2.05])panel(colour(0x4a4e5a),mid,south,0,y,1.8,.07,.055);
      for(const u of [-1.15,1.15])panel(colour(0x7a1f2a),mid,south,u,1.2,.34,1.15,.04);
    }
    /** The great tower: rows of dark windows, and one of them lit. */
    function donjon({x,z,w,d}){
      const x0=x+.4,x1=x+w-.4,z0=z+.4,z1=z+d-.4,top=6.2;
      const sides=walls(wall('stone'),x0,z0,x1,z1,0,top,.86);
      sides.forEach(({n,mid,long},side)=>{
        if(side>1)return;
        const bays=Math.floor(long/2);
        for(let bay=0;bay<bays;bay++)for(const y of [1.5,3.2,4.7]){
          const u=(bay+.5)*long/bays-long/2;
          if(side===0&&bay===Math.floor(bays/2)&&y===4.7){
            panel(trim(),mid,n,u,y-.08,.66,1.16,.02);panel(glow(0xffb347),mid,n,u,y,.5,1,.035);
            panel(trim(),mid,n,u,y,.05,1,.045);
          }else pane(mid,n,u,y,.28,.7);
        }
      });
      pitched('slate',wall('stone'),x0,z0,x1,z1,top,2.6,.9);
      for(const [px,pz] of [[x0,z0],[x1,z0],[x1,z1],[x0,z1]]){
        add(wall('stone'),new THREE.CylinderGeometry(.62,.66,top+1.1,8).translate(px,(top+1.1)/2,pz),.98);
        pyramid(roof('slate'),px,top+1.1,pz,.86,2,8,1,0);
      }
    }
    const CASTLE={rampart,turret,gate,donjon};

    const PROPS={
      /** A tall fungus that gives off its own light. */
      glowcap(x,z){
        const mx=x+.5,mz=z+.55,teal=hash(x,z,61)<.6,cap=glow(teal?0x5ad8c8:0x9a78f0);
        const stems=[[0,0,.95+hash(x,z,62)*.5,.5],[-.26,.16,.45+hash(x,z,63)*.2,.28],[.24,.2,.3+hash(x,z,64)*.2,.2]];
        for(const [dx,dz,h,w] of stems){
          box(colour(0xc8c0d8),w*.24,h,w*.24,mx+dx,0,mz+dz,.8);
          box(cap,w,w*.28,w,mx+dx,h,mz+dz);box(cap,w*.6,w*.18,w*.6,mx+dx,h+w*.28,mz+dz);
        }
      },
      stalagmite(x,z){
        const mx=x+.5,mz=z+.5;
        for(const [dx,dz,r,h] of [[0,0,.3,.9+hash(x,z,65)*.7],[.22,.2,.17,.4+hash(x,z,66)*.3],[-.24,.14,.14,.3+hash(x,z,67)*.3]])
          add(stone(),new THREE.ConeGeometry(r,h,6).translate(mx+dx,h/2,mz+dz),.55);
      },
      crystal(x,z){
        const mx=x+.5,mz=z+.55;
        for(const [dx,dz,h,lean] of [[0,0,.95,0],[-.22,.08,.55,.35],[.22,.1,.45,-.4]]){
          const shard=new THREE.ConeGeometry(.12,h,5).translate(0,h/2,0).rotateZ(lean);
          add(glow(0x8fc4ff),shard.translate(mx+dx,0,mz+dz));
        }
      },
      pillar(x,z){
        const mx=x+.5,mz=z+.5;
        box(stone(),.74,.18,.74,mx,0,mz,.8);box(stone(),.46,1.9,.46,mx,.18,mz,.95);box(stone(),.66,.2,.66,mx,2.08,mz,1.05);
        capped(box,.7,.7,mx,2.28,mz);
      },
      brokenpillar(x,z){
        const mx=x+.5,mz=z+.5,h=.4+hash(x,z,68)*.9;
        box(stone(),.74,.16,.74,mx,0,mz,.75);box(stone(),.46,h,.46,mx,.16,mz,.9);
        box(stone(),.3,.24,.3,mx+.34,0,mz+.26,.8);
        capped(box,.42,.42,mx,h+.16,mz);
      },
      icespike(x,z){
        const mx=x+.5,mz=z+.5;
        for(const [dx,dz,r,h] of [[0,0,.24,1+hash(x,z,69)*.6],[.24,.16,.14,.5],[-.22,.18,.12,.4]])
          add(glow(0x9fd0ee),new THREE.ConeGeometry(r,h,5).translate(mx+dx,h/2,mz+dz));
      },
      /** A crack in the ground with the fire showing through. */
      vent(x,z){
        const mx=x+.5,mz=z+.5;
        for(const [dx,dz,w,d] of [[-.3,0,.3,.56],[.3,.04,.28,.5],[0,-.3,.34,.26],[0,.32,.36,.22]])box(colour(0x2c2426),w,.16+hash(x+dx,z,70)*.12,d,mx+dx,0,mz+dz);
        box(glow(0xff6a1a),.3,.07,.34,mx,0,mz);box(glow(0xffc04a),.12,.1,.14,mx,0,mz);
      },
      /** A churchyard's low wall of stone, one square long. */
      yardwall(x,z){
        const mz=z+.5,h=.4+hash(x,z,19)*.14;
        box(stone(),1,h,.26,x+.5,0,mz,.82);box(stone(),1,.08,.32,x+.5,h,mz,.95);
        capped(box,1,.3,x+.5,h+.08,mz);
      },
      grave(x,z){
        const mx=x+.5,mz=z+.55,tall=.42+hash(x,z,17)*.32,cross=hash(x,z,18)<.28;
        if(cross){box(stone(),.12,tall+.3,.1,mx,0,mz,.85);box(stone(),.42,.1,.1,mx,tall,mz,.85);}
        else{box(stone(),.42,tall,.14,mx,0,mz,.8);box(stone(),.28,.1,.14,mx,tall,mz,.9);}
        box(colour(0x4c4038),.5,.04,.62,mx,0,mz+.34);
        capped(box,.44,.16,mx,tall+.1,mz);
      },
      brazier(x,z){
        const mx=x+.5,mz=z+.5;
        box(trim(),.12,.6,.12,mx,0,mz);box(colour(0x4a5262),.5,.2,.5,mx,.6,mz);
        box(glow(0xff8a2a),.36,.08,.36,mx,.8,mz);box(glow(0xffd25a),.18,.1,.18,mx,.84,mz);
      },
      fountain(x,z){
        const mx=x+1.5,mz=z+1.5;
        add(stone(),new THREE.CylinderGeometry(1.45,1.55,.42,8,1,true).translate(mx,.21,mz),1.1);
        add(stone(),new THREE.RingGeometry(1.18,1.46,8).rotateX(-Math.PI/2).translate(mx,.43,mz),1.2);
        add(water(),new THREE.CircleGeometry(1.2,8).rotateX(-Math.PI/2).translate(mx,.34,mz));
        add(stone(),new THREE.CylinderGeometry(.16,.24,1.3,8).translate(mx,.85,mz),1.1);
        add(stone(),new THREE.CylinderGeometry(.62,.3,.2,8).translate(mx,1.3,mz),1.15);
        add(water(),new THREE.CircleGeometry(.54,8).rotateX(-Math.PI/2).translate(mx,1.405,mz));
        add(water(),new THREE.ConeGeometry(.09,.55,6).translate(mx,1.75,mz));
      },
      stall(x,z,{tone=0}){
        const mx=x+1,mz=z+.5;
        box(wood(),1.86,.56,.66,mx,0,mz);box(trim(),1.94,.07,.74,mx,.56,mz);
        capped(box,.3,.16,mx+.8,.63,mz+.24);
        for(const [dx,dz,h] of [[-.9,-.34,1.6],[.9,-.34,1.6],[-.9,.4,1.3],[.9,.4,1.3]])box(trim(),.08,h,.08,mx+dx,0,mz+dz);
        face(awning(tone),[[mx-1.06,1.3,mz+.56],[mx+1.06,1.3,mz+.56],[mx+1.06,1.66,mz-.42],[mx-1.06,1.66,mz-.42]],[[0,0],[2,0],[2,1],[0,1]]);
        for(let i=0;i<6;i++){
          const goods=[straw(),awning(0),wood(),awning(1)][Math.floor(hash(x+i,z,15)*4)];
          box(goods,.2,.12+hash(x,z+i,16)*.1,.24,mx-.7+i*.28,.62,mz+.08);
        }
      },
      streetlamp(x,z){
        const mx=x+.5,mz=z+.5;
        box(stone(),.26,.12,.26,mx,0,mz,.7);box(trim(),.08,1.6,.08,mx,.1,mz);
        box(lampGlass,.2,.26,.2,mx,1.68,mz);box(trim(),.28,.07,.28,mx,1.94,mz);
        capped(box,.3,.3,mx,2.01,mz);
      },
      breadtable(x,z){
        const mx=x+.5,mz=z+.5;
        box(wood(),.9,.44,.6,mx,0,mz);box(colour(0xf2ecdd),.96,.05,.66,mx,.44,mz);
        for(const [dx,dz] of [[-.28,-.1],[.05,.12],[.3,-.08]]){box(colour(0xc8862f),.24,.13,.2,mx+dx,.49,mz+dz);box(colour(0xe6b25a),.16,.05,.12,mx+dx,.62,mz+dz);}
        capped(box,.3,.14,mx-.3,.49,mz+.24);
      },
      rack(x,z){
        const mx=x+.5,mz=z+.4;
        for(const dx of [-.4,.4])box(trim(),.09,1.05,.09,mx+dx,0,mz);
        for(const y of [.35,.85])box(wood(),.9,.08,.1,mx,y,mz);
        // Two swords and an axe, points down.
        for(const dx of [-.22,.04]){box(colour(0xc7d0e0),.09,.66,.05,mx+dx,.16,mz+.09);box(colour(0x8a6a2a),.24,.05,.07,mx+dx,.82,mz+.09);box(trim(),.07,.2,.07,mx+dx,.87,mz+.09);}
        box(wood(),.07,.9,.06,mx+.28,.08,mz+.09);box(colour(0xaab4c8),.22,.24,.05,mx+.3,.74,mz+.1);
        capped(box,.92,.12,mx,1.05,mz);
      },
      anvil(x,z){
        const mx=x+.5,mz=z+.55;
        box(wood(),.46,.3,.46,mx,0,mz,.85);
        const iron=colour(0x4a5262);
        box(iron,.24,.18,.24,mx,.3,mz);box(iron,.66,.17,.32,mx,.48,mz);box(iron,.22,.1,.18,mx-.43,.52,mz);
        box(colour(0x9aa4b6),.66,.03,.32,mx,.65,mz);
      },
      forge(x,z){
        const mx=x+.5,mz=z+.45;
        box(stone(),.86,.56,.66,mx,0,mz,.8);
        box(glow(0xff7a24),.52,.08,.4,mx,.56,mz);box(glow(0xffd25a),.24,.07,.2,mx+.06,.6,mz);
        box(stone(),.86,.7,.2,mx,.56,mz-.26,.7);box(stone(),.34,.9,.2,mx,1.26,mz-.26,.65);
        capped(box,.36,.22,mx,2.16,mz-.26);
      },
      phials(x,z){
        const mx=x+.5,mz=z+.5;
        for(const y of [.22,.6]){box(wood(),.86,.07,.42,mx,y,mz);}
        for(const dx of [-.4,.4])box(trim(),.07,.7,.4,mx+dx,0,mz);
        [[0x4cc47e,-.24,.67],[0xd2485a,.02,.67],[0x4f8fe0,.26,.67],[0xb06ae0,-.12,.29],[0xe8b84a,.16,.29]].forEach(([tone,dx,y])=>{
          box(glow(tone),.14,.16,.14,mx+dx,y,mz+.06);box(colour(0x8a5a30),.06,.07,.06,mx+dx,y+.16,mz+.06);
        });
      },
      orb(x,z){
        const mx=x+.5,mz=z+.5;
        box(stone(),.4,.14,.4,mx,0,mz,.7);box(trim(),.12,.5,.12,mx,.14,mz);box(colour(0xd9a23b),.36,.06,.36,mx,.64,mz);
        add(glow(0x9ad8ff),new THREE.IcosahedronGeometry(.21,0).translate(mx,.93,mz));
      },
      haystack(x,z){
        add(straw(),new THREE.CylinderGeometry(.44,.5,.5,9).translate(x+.5,.25,z+.5),.95);
        pyramid(straw(),x+.5,.5,z+.5,.54,.6,9,1.08,0);
        if(winter)pyramid(snow(),x+.5,.82,z+.5,.33,.32,9,1,0);
      },
      chapel(x,z){
        // What is left of it: two walls, a gable with its window out, and fallen blocks.
        const skin_=wall('stone');
        for(const [dx,dz,w,h,d] of [[-.9,.5,.3,1.5,1.2],[-.9,-.55,.3,.8,.9],[1.9,.4,.3,1.1,1.4],[1.9,-.6,.3,.5,.8],
          [-.3,-1,.9,2.2,.32],[1.3,-1,.9,1.8,.32],[.5,-1,.7,.6,.32],[.5,-1,.7,.35,.32]])
          box(skin_,w,h,d,x+dx,dx===.5&&h===.35?1.75:0,z+dz,.95);
        pyramid(skin_,x+.5,2.1,z-1,.5,.5,4,1);
        for(const [dx,dz,s] of [[.1,.2,.28],[1.1,.7,.2],[-.5,1.2,.24]])box(stone(),s,s*.7,s,x+dx,0,z+dz,.9);
      },
    };

    return {
      building(b){
        if(CASTLE[b.kind])CASTLE[b.kind](b);else if(b.kind==='tower')tower(b);else if(b.kind==='mill')mill(b);else house(b);
      },
      /** A piece of street furniture, if it is one of the city's. */
      prop(item){
        const make=PROPS[item.kind];
        if(make)make(item.x,item.z,item);
        return Boolean(make);
      },
      /** A low wall of stone along one side of a square: a bridge's parapet, or the lip of the quay. */
      edge(x,z,dx,dz,height,y=0){
        box(stone(),dx?.16:1.02,height,dz?.16:1.02,x+.5+dx*.46,y,z+.5+dz*.46,1.05);
        capped(box,dx?.18:1.02,dz?.18:1.02,x+.5+dx*.46,y+height,z+.5+dz*.46);
      },
      /** Merge what was gathered into `group`. Returns the things in it that move. */
      bake(group){
        for(const [material,list] of parts){
          const mesh=new THREE.Mesh(mergeGeometries(list),material);
          mesh.receiveShadow=mesh.castShadow=true;group.add(mesh);
          for(const geometry of list)geometry.dispose();
        }
        parts.clear();
        for(const {node} of movers)group.add(node);
        return movers;
      },
    };
  }

  return {
    piece,
    /** The hour, for what shines in the windows. */
    tick(daylight){
      const dark=Math.min(1,Math.max(0,(.6-daylight)*2.5));
      glass.color.copy(day).lerp(night,dark);
      lampGlass.color.copy(dull).lerp(bright,dark);
    },
    dispose(){for(const material of skins.values()){material.map?.dispose();material.dispose();}},
  };
}
