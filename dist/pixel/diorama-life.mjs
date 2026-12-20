// What makes a painted tavern look lived in: stools, drinkers, mugs and bottles, and a cat.
// All of it is scenery: nothing here blocks a square or can be spoken to.
import * as THREE from './vendor/three.module.js';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';

const WOOD=new THREE.Color(0x8a5636),DARK=new THREE.Color(0x55341f),IRON=new THREE.Color(0x4a4440),STEEL=new THREE.Color(0x9aa0a8),
  FOAM=new THREE.Color(0xf6ecd0),CLAY=new THREE.Color(0xb98a5a),WAX=new THREE.Color(0xf2e8c8);
const GLASS=[0x3f7a4a,0x9a5a24,0x7a2f3a,0x3d5f78].map(hex=>new THREE.Color(hex));
/** Tunic, hair and skin for each sort of drinker. */
const LOOKS=[[0x9b3b32,0x3a2418,0xe8b890],[0x3f6b45,0xb06a2c,0xf0c8a0],[0x3c5a86,0x1e1a18,0xc98d62],
  [0xb5832f,0x8a8580,0xe8b890],[0x6b3f66,0x4a2c1a,0x8d5a3b],[0x3a6b6e,0xd8b056,0xf0c8a0]].map(look=>look.map(hex=>new THREE.Color(hex)));
/** Light falls from the north west and above, as in the paintings. */
const SUN=new THREE.Vector3(-.45,.75,-.5).normalize();

/** A rounded shape in one colour, its shading baked in, since painted floors take no lamps. */
function shaped(geometry,colour){
  const plain=geometry.index?geometry.toNonIndexed():geometry;
  if(plain!==geometry)geometry.dispose();
  const normal=plain.attributes.normal,colours=[],face=new THREE.Vector3();
  for(let i=0;i<normal.count;i++){
    const light=.72+.38*face.fromBufferAttribute(normal,i).dot(SUN);
    colours.push(colour.r*light,colour.g*light,colour.b*light);
  }
  plain.deleteAttribute('normal');plain.deleteAttribute('uv');
  plain.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  return plain;
}
const tube=(top,bottom,height,x,y,z,colour,sides=10)=>shaped(new THREE.CylinderGeometry(top,bottom,height,sides).translate(x,y+height/2,z),colour);
const ball=(r,x,y,z,colour,sx=1,sy=1,sz=1)=>shaped(new THREE.SphereGeometry(r,10,8).scale(sx,sy,sz).translate(x,y,z),colour);
function limb(from,to,thick,colour){
  const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),along=b.clone().sub(a);
  const geometry=new THREE.CylinderGeometry(thick/2,thick/2,along.length(),7);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),along.normalize()));
  return shaped(geometry.translate(...a.add(b).multiplyScalar(.5).toArray()),colour);
}
const merged=(parts,material)=>{
  const item=new THREE.Mesh(mergeGeometries(parts),material);
  for(const part of parts)part.dispose();
  return item;
};
/** A tankard with a head of ale, its handle to one side. */
const mug=(x,y,z)=>[tube(.055,.048,.11,x,y,z,CLAY),tube(.05,.05,.02,x,y+.11,z,FOAM),
  limb([x+.05,y+.09,z],[x+.09,y+.06,z],.022,CLAY),limb([x+.09,y+.06,z],[x+.05,y+.025,z],.022,CLAY)];
const bottle=(x,y,z,colour)=>[tube(.042,.046,.13,x,y,z,colour),tube(.016,.04,.05,x,y+.13,z,colour),
  tube(.016,.016,.05,x,y+.18,z,colour),tube(.02,.02,.018,x,y+.23,z,DARK)];

/** A three-legged stool of radius `r` squares, built from the furniture maker's own tools. */
export function stoolAt({beam,block,cast},x,z,r){
  const round=(size,steps=14)=>Array.from({length:steps},(_,i)=>[x+Math.cos(i/steps*Math.PI*2)*size,z+Math.sin(i/steps*Math.PI*2)*size]);
  for(let i=0;i<3;i++){
    const a=i/3*Math.PI*2+.5,dx=Math.cos(a),dz=Math.sin(a);
    beam([x+dx*r*.85,0,z+dz*r*.85],[x+dx*r*.5,.3,z+dz*r*.5],.05,DARK);
  }
  block(round(r),.28,.36,WOOD,.8);
  block(round(r*.6),.36,.366,new THREE.Color(0xb57c4e));
  cast(round(r*.8,8),.3);
}

/**
 * Seat `plan.patrons` (`[x,y,towardX,towardY,seatHeight,look]`), set out `plan.mugs`, `plan.bottles` and
 * `plan.candles` (`[x,y,height]`), and curl up `plan.cats`. Returns the group with `tick(t)`,
 * `taken(spots)` to clear a seat someone real is using, and `seen(test)` for places not yet seen.
 */
export function buildLife(plan,{px,pz,cast,light,material}){
  const group=new THREE.Group(),still=[],patrons=[],cats=[];
  for(const [x,y,height] of plan.mugs??[])still.push(...mug(px(x),height,pz(y)));
  for(const [i,[x,y,height]] of (plan.bottles??[]).entries())still.push(...bottle(px(x),height,pz(y),GLASS[i%GLASS.length]));
  for(const [x,y,height] of plan.candles??[]){
    const cx=px(x),cz=pz(y);
    still.push(tube(.07,.08,.025,cx,height,cz,IRON),tube(.028,.032,.11,cx,height+.025,cz,WAX,7));
    light(cx,height+.27,cz,.12);
  }
  // A suit of armour on its stand.
  for(const [x,y] of plan.armour??[]){
    const cx=px(x),cz=pz(y);
    still.push(tube(.22,.25,.06,cx,0,cz,DARK),
      ...[-.08,.08].flatMap(a=>[tube(.06,.05,.34,cx+a,.06,cz,STEEL,8),ball(.06,cx+a,.09,cz+.04,IRON,1,.7,1.5),
        limb([cx+a*2.3,.7,cz],[cx+a*2.6,.42,cz+.03],.075,STEEL),ball(.095,cx+a*2.1,.73,cz,STEEL)]),
      tube(.14,.12,.09,cx,.4,cz,IRON),tube(.19,.13,.28,cx,.48,cz,STEEL),
      ball(.115,cx,.88,cz,STEEL,1,1.15,1),limb([cx-.06,.89,cz+.105],[cx+.06,.89,cz+.105],.025,IRON),
      tube(.012,.035,.09,cx,.99,cz,new THREE.Color(0xb33a2c)));
    cast([[cx-.2,cz-.2],[cx+.2,cz-.2],[cx+.2,cz+.2],[cx-.2,cz+.2]],.9);
  }
  if(still.length)group.add(merged(still,material));

  for(const [i,[x,y,tx,ty,seat=.36,look=i]] of (plan.patrons??[]).entries()){
    const body=new THREE.Group(),head=new THREE.Group(),arm=new THREE.Group(),[tunic,hair,skin]=LOOKS[look%LOOKS.length];
    // Built facing +z and turned to face what they are sitting up to.
    body.position.set(px(x),0,pz(y));body.rotation.y=Math.atan2(tx-x,ty-y);
    const hips=seat+.02,shoulders=seat+.3;
    body.add(merged([tube(.115,.15,.3,0,hips,0,tunic),ball(.115,0,shoulders,0,tunic,1,.7,1),
      ...[-.07,.07].flatMap(a=>[limb([a,hips+.03,0],[a,hips+.01,.19],.09,DARK),limb([a,hips+.01,.19],[a,.05,.21],.08,DARK)]),
      limb([-.13,shoulders-.02,0],[-.15,seat+.14,.1],.065,tunic),limb([-.15,seat+.14,.1],[-.07,seat+.19,.2],.055,tunic),ball(.035,-.07,seat+.19,.21,skin)],material));
    head.position.y=shoulders+.16;
    head.add(merged([ball(.105,0,0,0,skin),ball(.118,0,.028,-.022,hair,1,.92,1),
      ball(.017,-.038,.002,.1,DARK),ball(.017,.038,.002,.1,DARK),
      ...(look%3===2?[tube(.05,.15,.09,0,.07,0,tunic)]:look%3===1?[ball(.07,0,-.07,.055,hair,1,1,.6)]:[])],material));
    arm.position.set(.13,shoulders-.02,0);
    arm.add(merged([limb([0,0,0],[.03,-.14,.09],.065,tunic),limb([.03,-.14,.09],[-.03,-.09,.2],.055,tunic),
      ball(.035,-.04,-.085,.21,skin),...mug(-.07,-.13,.23)],material));
    body.add(head,arm);group.add(body);
    patrons.push({body,head,arm,x:px(x),z:pz(y),phase:i*2.3,free:true,shown:true});
  }

  for(const [x,y,height] of plan.cats??[]){
    const cat=new THREE.Group(),tail=new THREE.Group(),fur=new THREE.Color(0x2f2b33);
    cat.position.set(px(x),height,pz(y));cat.rotation.y=.6;
    cat.add(merged([ball(.11,0,.07,0,fur,1,.68,1.35),ball(.07,0,.13,.14,fur),
      ...[-.038,.038].flatMap(a=>[shaped(new THREE.ConeGeometry(.025,.06,6).translate(a,.21,.14),fur),
        ball(.012,a*.7,.14,.205,new THREE.Color(0xe8c23a))])],material));
    tail.position.set(0,.05,-.13);
    tail.add(merged([limb([0,0,0],[.06,0,-.1],.04,fur),limb([.06,0,-.1],[.16,.02,-.08],.034,fur)],material));
    cat.add(tail);group.add(cat);cats.push({cat,tail,x:px(x),z:pz(y)});
  }

  const show=patron=>{patron.body.visible=patron.free&&patron.shown;};
  return {
    group,
    taken(spots){for(const patron of patrons){patron.free=!spots.some(([x,z])=>Math.hypot(x-patron.x,z-patron.z)<.85);show(patron);}},
    seen(test){
      for(const patron of patrons){patron.shown=test(patron.x,patron.z);show(patron);}
      for(const {cat,x,z} of cats)cat.visible=test(x,z);
    },
    /** Breathing, glances about, and now and then a pull at the tankard. Each in their own time. */
    tick(t){
      for(const {body,head,arm,phase} of patrons){
        body.position.y=Math.sin(t*1.7+phase)*.006;
        head.rotation.y=Math.sin(t*.43+phase)*Math.sin(t*.91+phase*2)*.8;
        const sip=Math.max(0,Math.sin(t*.8+phase*1.9)-.72)/.28;
        arm.rotation.x=-sip*.95;arm.rotation.z=sip*.12;head.rotation.x=-sip*.22;
      }
      for(const {tail} of cats)tail.rotation.y=Math.sin(t*1.3)*.5;
    },
  };
}
