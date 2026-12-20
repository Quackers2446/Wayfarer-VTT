// The game's creatures as standing sprites or raised art tokens. Nothing here decides anything: it shows the battle state.
import {THREE,art,DOTS,CELL,FACES,scene,view,mesh,bones,redrawShadows,setDetail} from './scene.mjs';
import {paintTokenFace} from '../monster-art.mjs';
import {tokenSize} from '../actor-space.mjs';
import {defeatedCreature} from '../grid-view.mjs';
import {stockPixelPalette,raisedPortrait} from '../character-sprites.mjs';
import {PIXEL_ART_SIZE} from '../pixel-art-schema.mjs';
import {gearFor,composeToken} from '../pixel-gear.mjs';
import {monsterSprites,monsterTile,TILE,SPRAWLED} from './monster-tiles.mjs';

// The camera looks down, so figures are built taller to come out the right shape on screen.
const uprightGeometry=new THREE.PlaneGeometry(1,1).translate(0,.5,0),UPRIGHT=1/Math.cos(THREE.MathUtils.degToRad(42));
const shadowGeometry=new THREE.CircleGeometry(.24,12).rotateX(-Math.PI/2),shadow=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.45,depthWrite:false});
const thinRing=new THREE.RingGeometry(.34,.4,20).rotateX(-Math.PI/2),wideRing=new THREE.RingGeometry(.43,.5,24).rotateX(-Math.PI/2);
const flat=color=>new THREE.MeshBasicMaterial({color});
const partyRing=flat(0x6fb4ff),foeRing=flat(0xe0503c),friendRing=flat(0xe8c06a),selectedRing=flat(0xffe2a0),targetRing=flat(0xff7a63),hoverRing=flat(0xfff7dc);

// Creatures that borrow another's sprite are told apart by colour; a loose sword hangs in the air.
const TINTS=[[/shadow/i,[.1,.07,.22]],[/animated armor/i,[.16,.2,.3]],[/ghoul/i,[.75,.4,.38]]];
export const figures=new Map();
function create(id){
  const group=new THREE.Group(),body=new THREE.Group();
  mesh(shadowGeometry,shadow,group,{cast:false,receive:false}).position.y=.015;
  const edge=mesh(thinRing,partyRing,group,{cast:false,receive:false});edge.position.y=.02;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=16;
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
  const material=new THREE.MeshBasicMaterial({map:texture,alphaTest:.5,side:THREE.DoubleSide});
  const card=mesh(uprightGeometry,material,body,{receive:false});
  // A faint copy drawn only where something stands in front, so nobody is lost behind a wall or door.
  const hidden=new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:.35,alphaTest:.1,side:THREE.DoubleSide,depthFunc:THREE.GreaterDepth,depthWrite:false});
  const ghost=mesh(uprightGeometry,hidden,body,{cast:false,receive:false});ghost.renderOrder=5;
  const ring=mesh(wideRing,selectedRing,group,{cast:false,receive:false});ring.position.y=.025;ring.visible=false;
  group.add(body);scene.add(group);card.userData.id=id;
  return {id,group,body,card,ghost,edge,canvas,texture,material,hidden,ring,painted:'',fall:0,hurt:0,hp:null,crumbled:null,walk:0};
}
// A thick round token bearing the creature's own art: what monsters stand as, and heroes without a custom look.
const THICK=.16,RIMS={party:0x3d6f9f,hostile:0x8f3a2e,neutral:0x9a7a42};
const RADIUS=.46,discGeometry=new THREE.CylinderGeometry(RADIUS-.02,RADIUS,THICK,32).translate(0,THICK/2,0);
const faceGeometry=new THREE.CircleGeometry(RADIUS-.055,48).rotateX(-Math.PI/2).translate(0,THICK+.01,0);
// Tipped back to square up to the camera, so a picture reads as a circle instead of a squashed oval.
const TILT=THREE.MathUtils.degToRad(90-42),REST=RADIUS*Math.sin(TILT);
// The people of the tavern, and heroes given a custom look, keep their sprites.
const monster=actor=>actor.side!=='party'?!actor.hubId&&!actor.hubPatron:Boolean(actor.summoner||actor.wildShape);
function tokenArt(actor,picture){
  if(monster(actor))return picture??null;
  if(actor.side!=='party'||actor.hubId||actor.hubPatron||!raisedPortrait(actor))return null;
  return picture??{path:'initial:'+actor.name};
}
function createToken(figure){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  // Faces are drawn after the pixel finish (see scene.mjs), so a picture keeps its own colours.
  const face=new THREE.MeshBasicMaterial({map:texture,transparent:true,toneMapped:false}),side=new THREE.MeshBasicMaterial();
  const through=new THREE.MeshBasicMaterial({map:texture,transparent:true,opacity:.35,depthFunc:THREE.GreaterDepth,depthWrite:false});
  const group=new THREE.Group();
  mesh(discGeometry,side,group,{receive:false});
  mesh(faceGeometry,face,group,{cast:false,receive:false}).layers.set(FACES);
  mesh(faceGeometry,through,group,{cast:false,receive:false}).renderOrder=5;
  for(const part of group.children)part.userData.id=figure.id;
  figure.body.add(group);
  return {group,canvas,texture,face,side,through,painted:null};
}
function setToken(figure,picture){
  if(picture){
    const token=figure.token??=createToken(figure);
    if(token.painted!==picture.path){
      token.painted=picture.path;
      paintTokenFace(token.canvas.getContext('2d'),256,picture.image?picture:null,figure.actor.name);
      token.texture.needsUpdate=true;
    }
    token.side.color.set(RIMS[figure.actor.side]??RIMS.hostile);
  }
  const shown=Boolean(picture);
  if(figure.card.visible!==shown)return;
  figure.card.visible=figure.ghost.visible=!shown;
  if(figure.token)figure.token.group.visible=shown;
  redrawShadows();
}

/** Show this frame of the figure's animation. */
function animate(figure,t){
  const base=figure.tile??art.spriteFor(figure.actor), palette=figure.actor.wildShape?undefined:figure.actor.pixelPalette;
  // A player's drawing has its own swing; it shows while the token lunges.
  const strike=figure.striking&&!figure.down&&art.isDrawing(base);
  figure.drawn=art.isDrawing(base);
  const name=strike?base+'_hit_anim_f0':art.frame(base,figure.walk>0,figure.down?0:t+figure.id.length*.37);
  const paletteKey=base+':'+(palette?.main??'')+':'+(palette?.accent??'');
  // Weapons are in hand in a fight and put away otherwise; the fallen drop them out of sight.
  const gear=figure.down?null:figure.gear, inHand=Boolean(state?.battle.round);
  const carried=gear?JSON.stringify(gear)+inHand+Boolean(figure.striking):'';
  if(name===figure.painted&&paletteKey===figure.paletteKey&&carried===figure.carried)return;
  if(paletteKey!==figure.paletteKey){
    figure.paletteKey=paletteKey;
    figure.look=art.person(figure.actor)??stockPixelPalette(base,palette);
  }
  figure.painted=name;figure.carried=carried;
  const {w,h}=art.size(name);
  const sprite=figure.sprite??=document.createElement('canvas');sprite.width=w;sprite.height=h;
  const s=sprite.getContext('2d',{willReadFrequently:true});art.tile(s,name,0,0);
  if(figure.look)art.dress(s,figure.look,w,h);
  const {width,height}=figure.canvas;
  composeToken(figure.canvas,sprite,gear,art.anchorsFor(base,name),{inHand,attacking:figure.striking});
  if(figure.canvas.width!==width||figure.canvas.height!==height)figure.texture.dispose();
  figure.texture.needsUpdate=true;
  // Drawings are bigger pictures than the tileset's: a whole one spans a square, so small folk stay small.
  const unit=figure.tile?TILE:figure.drawn?PIXEL_ART_SIZE:DOTS;
  const scale=base==='meelit' ? .78 : 1;
  const wide=figure.canvas.width/unit*scale,tall=figure.canvas.height/unit*scale;
  figure.flat=SPRAWLED.has(base);
  for(const sheet of [figure.card,figure.ghost]){
    sheet.scale.set(wide,figure.flat?tall:tall*UPRIGHT,1);
    // Lying flat, centred on its square.
    sheet.rotation.x=figure.flat?-Math.PI/2:0;
    sheet.position.set(0,figure.flat?.04:0,figure.flat?tall/2:0);
  }
}
function remove(figure){
  figure.group.removeFromParent();figure.crumbled?.removeFromParent();figure.texture.dispose();figure.material.dispose();figure.hidden.dispose();
  const {token}=figure;
  if(token)for(const part of [token.texture,token.face,token.side,token.through])part.dispose();
  figures.delete(figure.id);redrawShadows();
}
export function clearFigures(){for(const figure of [...figures.values()])remove(figure);}

let state=null;
/** Take the latest battle from the game. */
export function syncFigures(next){
  state=next;
  const {battle,options}=next,shown=options.visible,present=new Set();
  for(const actor of battle.actors){
    if(actor.carriedBy||!Number.isFinite(actor.x)||shown&&!shown.has(actor.id))continue;
    present.add(actor.id);
    let figure=figures.get(actor.id);
    if(!figure){figure=create(actor.id);figures.set(actor.id,figure);redrawShadows();}
    figure.actor=actor;
    const tile=monsterSprites()?monsterTile(actor):null;
    figure.tile=tile&&art.availableSprite(tile)?tile:null;
    figure.gear=figure.tile?null:gearFor(actor);
    const kind=String(actor.statName??actor.name);
    figure.tint=!figure.tile&&TINTS.find(([pattern])=>pattern.test(kind))?.[1]||[1,1,1];
    figure.lift=/flying sword/i.test(kind)?.4:0;figure.down=actor.hp<=0||actor.dead;figure.defeated=defeatedCreature(actor);
    figure.edge.material=actor.side==='party'?partyRing:actor.side==='neutral'?friendRing:foeRing;
    if(figure.hp!==null&&actor.hp<figure.hp)figure.hurt=1;
    figure.hp=actor.hp;
    setToken(figure,figure.tile?null:tokenArt(actor,options.tokenImages?.get(actor.id)));
    if(!figure.painted)animate(figure,0);
    const ring=options.selected===actor.id?selectedRing:options.target===actor.id?targetRing:options.hovered===actor.id?hoverRing:null;
    figure.ring.visible=Boolean(ring);if(ring)figure.ring.material=ring;
  }
  for(const figure of [...figures.values()])if(!present.has(figure.id))remove(figure);
  // Token art, drawings and monster sprites have finer dots than the board; four render dots to one of its own fit them.
  setDetail([...figures.values()].some(figure=>figure.drawn||figure.tile||figure.token?.group.visible)?4:1);
}
/** Where a creature stands right now, part way through a step or a lunge. */
function standing(actor){
  const {options}=state;
  const moving=options.tokenPositions?.get(actor.id)??actor;
  const shown=options.boardEffects?.position(actor.id,moving)??moving;
  const offset=options.boardEffects?.offset(actor.id),span=tokenSize(actor);
  return {x:shown.x+(offset?.x??0)+span/2,z:shown.y+(offset?.y??0)+span/2,span};
}
export function moveFigures(dt,t){
  if(!state)return;
  for(const figure of figures.values()){
    const at=standing(figure.actor),{position}=figure.group;
    // A token between squares is mid-step, so give it a little hop.
    const part=value=>Math.abs(value-Math.round(value-.5)-.5);
    const hop=Math.sin(Math.min(1,Math.max(part(at.x-at.span/2+.5),part(at.z-at.span/2+.5)))*Math.PI)*.16;
    const stepping=Math.abs(position.x-at.x)>1e-4||Math.abs(position.z-at.z)>1e-4;
    if(stepping){
      redrawShadows();
      // Face the way it is going, as seen from the camera.
      const side=(at.x-position.x)*Math.cos(view.azimuth)-(at.z-position.z)*Math.sin(view.azimuth);
      if(Math.abs(side)>1e-4){figure.texture.repeat.x=side<0?-1:1;figure.texture.offset.x=side<0?1:0;}
    }
    figure.walk=stepping?.15:Math.max(0,figure.walk-dt);
    figure.striking=Boolean(state.options.boardEffects?.striking?.(figure.actor.id));
    const token=figure.token?.group.visible?figure.token:null;
    if(!token)animate(figure,t);
    position.set(at.x,hop,at.z);
    figure.body.position.y=figure.down||token?0:figure.lift&&figure.lift+Math.sin(t*3+figure.id.length)*.08;
    figure.group.scale.setScalar(at.span);
    figure.body.rotation.y=view.azimuth;
    const fallen=figure.down?1:0;
    if(figure.fall!==fallen){figure.fall=THREE.MathUtils.clamp(figure.fall+Math.sign(fallen-figure.fall)*dt*1.8,0,1);redrawShadows();}
    figure.hurt=Math.max(0,figure.hurt-dt*2.5);
    const [red,green,blue]=figure.tint;
    // The board's exposure bleaches fine colours, and a drawing's colours were chosen dot by dot.
    const shade=figure.drawn?.4:1;
    // Something already flat can't topple, so the dead just go dark.
    const dim=shade*(figure.flat?1-figure.fall*.6:1);
    figure.material.color.setRGB(red*dim,green*dim*(1-figure.hurt),blue*dim*(1-figure.hurt));
    // A token stands on its rim; the fallen drop flat and dim.
    if(token){
      const lit=1-figure.fall*.6,up=1-figure.fall;
      token.face.color.setRGB(lit,lit*(1-figure.hurt),lit*(1-figure.hurt));
      token.group.rotation.x=TILT*up;token.group.position.y=REST*up;
    }
    figure.body.rotation.z=(token||figure.flat?0:figure.fall*figure.fall*1.45)+Math.sin(t*50)*(token?.05:.12)*figure.hurt;
    // The restless dead fall apart instead of lying there.
    const crumbles=figure.defeated&&figure.fall>=1&&String(figure.actor.creatureType).includes('undead');
    if(crumbles&&!figure.crumbled){figure.crumbled=bones(at.x,at.z,9,1);redrawShadows();}
    if(figure.crumbled)figure.crumbled.visible=crumbles;
    figure.body.visible=!crumbles;
    if(figure.ring.visible)figure.ring.scale.setScalar(1+Math.sin(t*4)*.035);
  }
}
/** The figure under a ray, if any: the game then treats the click as that creature's square. */
export function figureUnder(raycaster){
  // A sprite's sheet has empty space around it; a click there goes to whatever is behind.
  const solid=({object,uv})=>{
    const found=figures.get(object.userData.id);
    if(!found||found.token?.group.visible)return true;
    const {canvas,texture}=found,x=Math.floor((texture.repeat.x<0?1-uv.x:uv.x)*canvas.width),y=Math.floor((1-uv.y)*canvas.height);
    return canvas.getContext('2d').getImageData(Math.max(0,x-1),Math.max(0,y-1),3,3).data.some((value,i)=>i%4===3&&value>128);
  };
  const targets=[...figures.values()].filter(figure=>figure.body.visible).map(figure=>figure.token?.group.visible?figure.token.group:figure.card);
  const hit=raycaster.intersectObjects(targets,true).find(solid);
  const figure=hit&&figures.get(hit.object.userData.id);
  if(!figure)return null;
  const span=tokenSize(figure.actor);
  return {x:(figure.actor.x+span/2)*CELL,y:(figure.actor.y+span/2)*CELL};
}
