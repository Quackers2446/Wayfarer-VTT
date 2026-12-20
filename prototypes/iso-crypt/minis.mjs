// The game's creatures as standing miniatures. Nothing here decides anything: it shows the battle state.
import {THREE,PIXEL,DOTS,scene,view,mesh,bones,redrawShadows} from './scene.mjs';
import {CELL} from './plan.mjs';
import {dndPaths} from '/assets/tw-dnd/paths.mjs';
import {drawMonsterArtwork} from '/monster-art.mjs';
import {tokenSize} from '/actor-space.mjs';
import {defeatedCreature} from '/grid-view.mjs';

const iron=new THREE.MeshStandardMaterial({color:0x2a2724,roughness:.55,metalness:.75});
const rim=(color,emissive)=>new THREE.MeshStandardMaterial({color,metalness:.7,roughness:.35,emissive});
const rimParty=rim(0xc9a35a,0x2a1d05),rimFoe=rim(0x9c2f27,0x300806);
const glowing=color=>new THREE.MeshBasicMaterial({color});
const selectedRing=glowing(new THREE.Color(0xffe2a0).multiplyScalar(2)),targetRing=glowing(new THREE.Color(0xff7a63).multiplyScalar(1.6)),hoverRing=glowing(0xfff7dc);
const ringGeometry=new THREE.TorusGeometry(.46,.025,8,40).rotateX(Math.PI/2);
const baseGeometry=new THREE.CylinderGeometry(.34,.38,.1,24).translate(0,.05,0);
const rimGeometry=new THREE.TorusGeometry(.355,.028,8,32).rotateX(Math.PI/2).translate(0,.09,0);
const cardGeometry=new THREE.PlaneGeometry(.7,.96).translate(0,.58,0);
const SHADES={fighter:['#41628f','#1c2a45'],cleric:['#8a6a2f','#3d2c12'],rogue:['#3f7a52','#16331f'],wizard:['#6c4691','#271842'],foe:['#6e2b26','#2a0f0d'],party:['#41628f','#1c2a45']};
const EMBLEMS={fighter:'weapon/sword',cleric:'weapon/hammer',rogue:'weapon/bow',wizard:'damage/fire'};

function emblem(c,icon,x,y,size,color){
  if(!dndPaths[icon])return;
  c.save();c.translate(x-size/2,y-size/2);c.scale(size/116,size/116);c.translate(8,8);c.fillStyle=color;c.fill(new Path2D(dndPaths[icon]));c.restore();
}
const classOf=actor=>String(actor.classHint??'').split(/[ /]/)[0].toLowerCase();
function paintCard(canvas,actor,foe,portrait){
  const c=canvas.getContext('2d');c.clearRect(0,0,256,352);
  const arch=inset=>{c.beginPath();c.moveTo(inset,352-inset);c.lineTo(inset,128);c.arc(128,128,128-inset,Math.PI,0);c.lineTo(256-inset,352-inset);c.closePath();};
  c.save();arch(10);c.clip();
  const shade=SHADES[foe?'foe':classOf(actor)]??SHADES.party;
  const g=c.createLinearGradient(0,0,0,352);g.addColorStop(0,shade[0]);g.addColorStop(1,shade[1]);
  c.fillStyle=g;c.fillRect(0,0,256,352);
  // Name and health live on the upright tag under the base, where they stay legible.
  if(portrait)drawMonsterArtwork(c,portrait,128,192,264);
  else emblem(c,foe?(String(actor.creatureType).includes('undead')?'monster/undead':'game/monster'):EMBLEMS[classOf(actor)]??'weapon/sword',128,188,196,'#f4ead2');
  c.restore();
  arch(6);c.lineWidth=12;c.strokeStyle=foe?'#8d2f27':'#c9a35a';c.stroke();
}

// The pixel look: the tileset's own figures, drawn square-on. The camera looks down, so they are
// built taller to come out the right shape on screen.
const art=PIXEL?await import('/prototypes/pixel-crypt/art.mjs'):null;
const uprightGeometry=new THREE.PlaneGeometry(1,1).translate(0,.5,0),UPRIGHT=1/Math.cos(THREE.MathUtils.degToRad(42));
const shadowGeometry=new THREE.CircleGeometry(.24,12).rotateX(-Math.PI/2),shadow=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.45,depthWrite:false});
const thinRing=new THREE.RingGeometry(.34,.4,20).rotateX(-Math.PI/2);
const partyRing=new THREE.MeshBasicMaterial({color:0x6fb4ff}),foeRing=new THREE.MeshBasicMaterial({color:0xe0503c});
function createFigure(id){
  const group=new THREE.Group(),body=new THREE.Group();
  const blob=mesh(shadowGeometry,shadow,group,{cast:false,receive:false});blob.position.y=.015;
  const edge=mesh(thinRing,partyRing,group,{cast:false,receive:false});edge.position.y=.02;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=16;
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
  const material=new THREE.MeshBasicMaterial({map:texture,alphaTest:.5,side:THREE.DoubleSide});
  const card=mesh(uprightGeometry,material,body,{receive:false});
  const hidden=new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:.35,alphaTest:.1,side:THREE.DoubleSide,depthFunc:THREE.GreaterDepth,depthWrite:false});
  const ghost=mesh(uprightGeometry,hidden,body,{cast:false,receive:false});ghost.renderOrder=5;
  const ring=mesh(ringGeometry,selectedRing,group,{cast:false,receive:false});ring.position.y=.05;ring.visible=false;
  group.add(body);scene.add(group);card.userData.id=id;
  return {id,group,body,card,ghost,edge,canvas,texture,material,hidden,ring,painted:'',fall:0,hurt:0,hp:null,crumbled:null,walk:0};
}
/** Show this frame of the figure's animation. */
function animate(mini,t){
  const name=art.frame(art.spriteFor(mini.actor),mini.walk>0,mini.down?0:t+mini.id.length*.37);
  if(name===mini.painted)return;
  mini.painted=name;
  const {w,h}=art.size(name);
  if(mini.canvas.width!==w||mini.canvas.height!==h){mini.canvas.width=w;mini.canvas.height=h;mini.texture.dispose();}
  const c=mini.canvas.getContext('2d');c.clearRect(0,0,w,h);art.tile(c,name,0,0);
  mini.texture.needsUpdate=true;
  for(const sheet of [mini.card,mini.ghost])sheet.scale.set(w/DOTS,h/DOTS*UPRIGHT,1);
}

export const minis=new Map();
function createMini(id){
  const group=new THREE.Group(),body=new THREE.Group();
  mesh(baseGeometry,iron,group);const edge=mesh(rimGeometry,rimParty,group);
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=352;
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
  const material=new THREE.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:0xffffff,emissiveIntensity:.3,alphaTest:.5,side:THREE.DoubleSide,roughness:.9});
  const card=mesh(cardGeometry,material,body,{receive:false});
  // A faint copy drawn only where something stands in front, so nobody is lost behind a pillar or door.
  const hidden=new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:.3,alphaTest:.1,side:THREE.DoubleSide,depthFunc:THREE.GreaterDepth,depthWrite:false});
  const ghost=mesh(cardGeometry,hidden,body,{cast:false,receive:false});ghost.renderOrder=5;
  const ring=mesh(ringGeometry,selectedRing,group,{cast:false,receive:false});ring.position.y=.05;ring.visible=false;
  group.add(body);scene.add(group);
  card.userData.id=id;
  return {id,group,body,card,edge,canvas,texture,material,hidden,ring,painted:'',fall:0,hurt:0,hp:null,crumbled:null};
}
function remove(mini){
  mini.group.removeFromParent();mini.crumbled?.removeFromParent();mini.texture.dispose();mini.material.dispose();mini.hidden.dispose();minis.delete(mini.id);redrawShadows();
}
export function clearMinis(){for(const mini of [...minis.values()])remove(mini);}

let state=null;
/** Take the latest battle from the game. */
export function syncMinis(next){
  state=next;
  const {battle,options}=next,shown=options.visible;
  const present=new Set();
  for(const actor of battle.actors){
    if(actor.carriedBy||!Number.isFinite(actor.x)||shown&&!shown.has(actor.id))continue;
    present.add(actor.id);
    let mini=minis.get(actor.id);
    if(!mini){mini=(PIXEL?createFigure:createMini)(actor.id);minis.set(actor.id,mini);redrawShadows();}
    const foe=actor.side!=='party',down=actor.hp<=0||actor.dead;
    mini.actor=actor;mini.down=down;mini.defeated=defeatedCreature(actor);
    mini.edge.material=PIXEL?foe?foeRing:partyRing:foe?rimFoe:rimParty;
    if(mini.hp!==null&&actor.hp<mini.hp)mini.hurt=1;
    mini.hp=actor.hp;
    const portrait=options.tokenImages?.get(actor.id);
    const stamp=[foe,classOf(actor),portrait?.path??portrait?.image?.src??Boolean(portrait)].join('|');
    if(PIXEL){if(!mini.painted)animate(mini,0);}
    else if(stamp!==mini.painted){paintCard(mini.canvas,actor,foe,portrait);mini.texture.needsUpdate=true;mini.painted=stamp;}
    const ring=options.selected===actor.id?selectedRing:options.target===actor.id?targetRing:options.hovered===actor.id?hoverRing:null;
    mini.ring.visible=Boolean(ring);if(ring)mini.ring.material=ring;
  }
  for(const mini of [...minis.values()])if(!present.has(mini.id))remove(mini);
}
/** Where a creature stands right now, part way through a step or a lunge. */
function standing(actor){
  const {options}=state;
  const moving=options.tokenPositions?.get(actor.id)??actor;
  const shown=options.boardEffects?.position(actor.id,moving)??moving;
  const offset=options.boardEffects?.offset(actor.id),span=tokenSize(actor);
  return {x:shown.x+(offset?.x??0)+span/2,z:shown.y+(offset?.y??0)+span/2,span};
}
export function moveMinis(dt,t){
  if(!state)return;
  for(const mini of minis.values()){
    const at=standing(mini.actor),{position}=mini.group;
    // A token between squares is mid-step, so give it a little hop.
    const part=value=>Math.abs(value-Math.round(value-.5)-.5);
    const hop=Math.sin(Math.min(1,Math.max(part(at.x-at.span/2+.5),part(at.z-at.span/2+.5)))*Math.PI)*.16;
    const stepping=Math.abs(position.x-at.x)>1e-4||Math.abs(position.z-at.z)>1e-4;
    if(stepping){
      redrawShadows();
      // Face the way it is going, as seen from the camera.
      const side=(at.x-position.x)*Math.cos(view.azimuth)-(at.z-position.z)*Math.sin(view.azimuth);
      if(PIXEL&&Math.abs(side)>1e-4){mini.texture.repeat.x=side<0?-1:1;mini.texture.offset.x=side<0?1:0;}
    }
    mini.walk=stepping?.15:Math.max(0,mini.walk-dt);
    if(PIXEL)animate(mini,t);
    position.set(at.x,hop,at.z);
    mini.group.scale.setScalar(PIXEL?at.span:Math.max(.8,at.span)*(mini.actor.name==='The Warden'?1.3:1));
    mini.body.rotation.y=view.azimuth;
    const fallen=mini.down?1:0;
    if(mini.fall!==fallen){mini.fall=THREE.MathUtils.clamp(mini.fall+Math.sign(fallen-mini.fall)*dt*1.8,0,1);redrawShadows();}
    mini.hurt=Math.max(0,mini.hurt-dt*2.5);
    (PIXEL?mini.material.color:mini.material.emissive).setRGB(1,1-mini.hurt,1-mini.hurt);
    mini.body.rotation.z=mini.fall*mini.fall*1.45+Math.sin(t*50)*.12*mini.hurt;
    // The restless dead fall apart instead of lying there.
    const crumbles=mini.defeated&&mini.fall>=1&&String(mini.actor.creatureType).includes('undead');
    if(crumbles&&!mini.crumbled){mini.crumbled=bones(at.x,at.z,9,1);redrawShadows();}
    if(mini.crumbled)mini.crumbled.visible=crumbles;
    mini.body.visible=!crumbles;
    if(mini.ring.visible)mini.ring.scale.setScalar(1+Math.sin(t*4)*.035);
  }
}
/** The miniature under a ray, if any: the game then treats the click as that creature's square. */
export function miniUnder(raycaster){
  // A pixel figure's sheet has empty space around it; a click there goes to whatever is behind.
  const solid=({object,uv})=>{
    const found=PIXEL&&minis.get(object.userData.id);
    if(!found)return true;
    const {canvas,texture}=found,x=Math.floor((texture.repeat.x<0?1-uv.x:uv.x)*canvas.width),y=Math.floor((1-uv.y)*canvas.height);
    return canvas.getContext('2d').getImageData(Math.max(0,x-1),Math.max(0,y-1),3,3).data.some((value,i)=>i%4===3&&value>128);
  };
  const hit=raycaster.intersectObjects([...minis.values()].filter(mini=>mini.body.visible).map(mini=>mini.card),false).find(solid);
  const mini=hit&&minis.get(hit.object.userData.id);
  if(!mini)return null;
  const span=tokenSize(mini.actor);
  return {x:(mini.actor.x+span/2)*CELL,y:(mini.actor.y+span/2)*CELL};
}
