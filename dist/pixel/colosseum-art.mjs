// How the Colosseum looks on the pixel board: stepped sandstone, arches round the outside, a lintel over the
// north gate and the two sides' banners. Built a piece of country at a time, like everything round it.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import {colosseumPlan} from '../colosseum.mjs';

export const COLOSSEUM_CELLS=colosseumPlan().walls;
/** The north gate is two posts deep: the arch and its banners stand on the pair nearest the street. */
const STREET_ROW=Math.min(...COLOSSEUM_CELLS.filter(cell=>cell.gatepost&&cell.north).map(cell=>cell.z));

/** Courses of dressed stone. */
function ashlar(tones,mortar){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
  const c=canvas.getContext('2d');
  c.fillStyle=mortar;c.fillRect(0,0,96,96);
  for(let row=0;row<6;row++)for(let i=-1;i<3;i++){
    const x=i*48+(row%2)*24;
    c.fillStyle=tones[(row*3+i+5)%tones.length];c.fillRect(x+2,row*16+2,44,13);
    c.fillStyle='#ffffff2a';c.fillRect(x+2,row*16+2,44,2);
    c.fillStyle='#0000001c';c.fillRect(x+2,row*16+13,44,2);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
  return map;
}

export function colosseumArt(season){
  const skins={
    stone:new THREE.MeshLambertMaterial({map:ashlar(['#cfb183','#c4a576','#d8bc8f'],'#8d7250')}),
    seat:new THREE.MeshLambertMaterial({color:0xdfc79c}),
    trim:new THREE.MeshLambertMaterial({color:0xa8895e}),
    arch:new THREE.MeshLambertMaterial({color:0x3b2c22}),
    snow:new THREE.MeshLambertMaterial({color:0xe9eefb}),
    wood:new THREE.MeshLambertMaterial({color:0x5a3b28}),
    blue:new THREE.MeshLambertMaterial({color:0x2f62c4,side:THREE.DoubleSide}),
    red:new THREE.MeshLambertMaterial({color:0xc23a32,side:THREE.DoubleSide}),
    gold:new THREE.MeshLambertMaterial({color:0xe3b53f}),
  };
  const winter=season==='winter';
  /** The squares of one piece of country, merged by material. */
  function piece(cells){
    const parts=new Map();
    const box=(skin,w,h,d,x,y,z)=>{
      const list=parts.get(skin)??[];
      list.push(new THREE.BoxGeometry(w,h,d).translate(x,y+h/2,z));
      parts.set(skin,list);
    };
    for(const {x,z,height,rim,floor,gatepost,north,west} of cells){
      const mx=x+.5,mz=z+.5;
      box(skins.stone,1,height,1,mx,0,mz);
      // A seat of paler stone on each step, and snow along the back of it.
      box(skins.seat,.98,.07,.98,mx,height,mz);
      if(winter&&(x+z)%3)box(skins.snow,.8,.05,.34,mx,height+.07,mz-.26);
      // The benches' riser, on the side that looks onto the sand.
      for(const [dx,dz] of floor)box(skins.trim,dx?.06:.96,.1,dz?.06:.96,mx+dx*.5,.16,mz+dz*.5);
      for(const [dx,dz] of rim){
        // An arch to each square of the outer wall, taller where the wall is.
        const tall=Math.min(height-.28,.95);
        if(tall>.3){
          box(skins.arch,dx?.05:.46,tall,dz?.05:.46,mx+dx*.5,.02,mz+dz*.5);
          box(skins.arch,dx?.05:.3,.12,dz?.05:.3,mx+dx*.5,tall+.02,mz+dz*.5);
        }
        box(skins.trim,dx?.14:1.04,.1,dz?.14:1.04,mx+dx*.47,height-.04,mz+dz*.47);
        // Merlons along the high wall.
        if(height>1.8)box(skins.stone,dx?.2:.42,.3,dz?.2:.42,mx+dx*.4,height+.07,mz+dz*.4);
      }
      if(gatepost){
        box(skins.trim,.34,height+.55,.34,mx,0,mz);
        box(skins.gold,.2,.18,.2,mx,height+.55,mz);
        // A banner to each gate: blue to the left as you come from the street, red to the right.
        if(z===STREET_ROW){
          box(skins.wood,.06,.9,.06,mx,height+.73,mz);
          box(west?skins.blue:skins.red,.42,.5,.04,mx+(west?-.24:.24),height+1.08,mz);
          box(skins.gold,.42,.06,.05,mx+(west?-.24:.24),height+1.56,mz);
        }
      }
    }
    // One arch over the street gate, from the post on the left to the post on the right.
    for(const left of cells.filter(cell=>cell.gatepost&&cell.z===STREET_ROW&&cell.west)){
      const right=COLOSSEUM_CELLS.find(cell=>cell.gatepost&&cell.z===STREET_ROW&&!cell.west);
      const top=Math.max(left.height,right.height),span=right.x-left.x,middle=(left.x+right.x+1)/2;
      box(skins.stone,span,.34,.4,middle,top+.2,left.z+.5);
      box(skins.seat,span+.3,.09,.5,middle,top+.54,left.z+.5);
      box(skins.gold,.34,.34,.06,middle,top+.2,left.z+.72);
    }
    const group=new THREE.Group();
    for(const [skin,list] of parts){
      const mesh=new THREE.Mesh(mergeGeometries(list),skin);
      mesh.receiveShadow=mesh.castShadow=true;group.add(mesh);
      for(const geometry of list)geometry.dispose();
    }
    return group;
  }
  return {piece,dispose(){for(const material of Object.values(skins)){material.map?.dispose();material.dispose();}}};
}
