// The game's creatures as standing sprites or raised art tokens. Nothing here decides anything: it shows the battle state.
import {THREE,art,DOTS,CELL,FACES,scene,view,lens,mesh,bones,redrawShadows,setDetail,isPainted,isFestive,deckHeight,floorFoot,setBridgeUse,seatOf} from './scene.mjs';
import {paintTokenFace} from '../monster-art.mjs';
import {figureScale,tokenSize} from '../actor-space.mjs';
import {defeatedCreature} from '../grid-view.mjs';
import {altitudeOf} from '../elevation.mjs';
import {FOOT} from './relief.mjs';
import {beastSprite,stockPixelPalette,raisedPortrait} from '../character-sprites.mjs';
import {PIXEL_ART_SIZE} from '../pixel-art-schema.mjs';
import {gearFor,composeToken,paintSpectre} from '../pixel-gear.mjs';
import {isSpectralSummon} from '../combat.mjs';
import {HOVERING,isMonsterAtlasSprite,monsterSprites,monsterTile,SPRAWLED,TILE} from './monster-tiles.mjs';
import {festiveArt,FESTIVE_DOTS} from './festive.mjs';
import {petArt,PET_DOTS,PET_HOVER} from './pet-art.mjs';
import {ledgerCosmetics} from '../login-rewards.mjs';
import {disguiseSprite,sizeShift} from '../utility-spells.mjs';
import {SUMMON_ART} from './summon-art.mjs';
import {cleanView} from '../clean-view.mjs';
import {boardFlair,ITEM_SHAPES} from '../item-art.mjs';

// The camera looks down, so figures are built taller to come out the right shape on screen.
const uprightGeometry=new THREE.PlaneGeometry(1,1).translate(0,.5,0),UPRIGHT=1/Math.cos(THREE.MathUtils.degToRad(42));
const shadowGeometry=new THREE.CircleGeometry(.24,12).rotateX(-Math.PI/2),shadow=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.45,depthWrite:false});
const thinRing=new THREE.RingGeometry(.34,.4,20).rotateX(-Math.PI/2),wideRing=new THREE.RingGeometry(.43,.5,24).rotateX(-Math.PI/2);
const flat=color=>new THREE.MeshBasicMaterial({color});
const partyRing=flat(0x6fb4ff),foeRing=flat(0xe0503c),friendRing=flat(0xe8c06a),selectedRing=flat(0xffe2a0),targetRing=flat(0xff7a63),hoverRing=flat(0xfff7dc);
// A token frame earned from the Ledger colours the rim of a token, or the ring under a figure.
const frameRings=new Map(Object.values(ledgerCosmetics).filter(entry=>entry.slot==='frame').map(entry=>[entry.id,flat(entry.color)]));

// Creatures that borrow another's sprite are told apart by colour; a loose sword hangs in the air.
const TINTS=[[/shadow/i,[.1,.07,.22]],[/animated armor/i,[.16,.2,.3]],[/ghoul/i,[.75,.4,.38]]];
export const figures=new Map();
const SWING=[0,.2,0,-.2];
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
// A Medium hero stands about this many squares tall. Smaller folk are held to their share of it,
// however big their art was drawn; art already that small is left as it is.
const MEDIUM_TALL=.85;
/** How big a hatched pet is drawn, next to a person. */
const PET_SHARE=.75;
/** How many rows of dots a sprite's idle pose really covers. */
function inkHeight(figure,base){
  if(figure.inkBase!==base){
    const name=art.frame(base,false,0),{w,h}=art.size(name),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const c=canvas.getContext('2d',{willReadFrequently:true});art.tile(c,name,0,0);
    const dots=c.getImageData(0,0,w,h).data;
    let first=h,last=-1;
    for(let i=3;i<dots.length;i+=4)if(dots[i]>128){
      const row=Math.floor(i/4/w);
      if(first===h)first=row;
      last=row;
    }
    figure.inkBase=base;figure.inkHeight=last<0?h:last-first+1;
  }
  return figure.inkHeight;
}
// How high a frame's head reaches, in dots above its bottom row. Only the middle counts, so a raised staff is not a head.
const crowns=new Map();
function crown(name){
  if(!crowns.has(name)){
    const {w,h}=art.size(name),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const c=canvas.getContext('2d',{willReadFrequently:true});art.tile(c,name,0,0);
    const dots=c.getImageData(0,0,w,h).data,left=Math.floor(w/4),right=Math.ceil(w*3/4);
    let top=0;
    while(top<h){
      let x=left;
      while(x<right&&dots[(top*w+x)*4+3]<=128)x++;
      if(x<right)break;
      top++;
    }
    crowns.set(name,h-top);
  }
  return crowns.get(name);
}
function create(id){
  const group=new THREE.Group(),body=new THREE.Group();
  const blob=mesh(shadowGeometry,shadow,group,{cast:false,receive:false});blob.position.y=.015;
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
  return {id,group,body,blob,card,ghost,edge,canvas,texture,material,hidden,ring,painted:'',fall:0,hurt:0,hp:null,crumbled:null,walk:0,frameLift:0};
}
// A thick round token bearing the creature's own art: what monsters stand as, and heroes without a custom look.
const THICK=.16,RIMS={party:0x3d6f9f,hostile:0x8f3a2e,neutral:0x9a7a42};
const RADIUS=.46,discGeometry=new THREE.CylinderGeometry(RADIUS-.02,RADIUS,THICK,32).translate(0,THICK/2,0);
const faceGeometry=new THREE.CircleGeometry(RADIUS-.055,48).rotateX(-Math.PI/2).translate(0,THICK+.01,0);
// Tipped back to square up to the camera, so a picture reads as a circle instead of a squashed oval.
const TILT=THREE.MathUtils.degToRad(90-42),REST=RADIUS*Math.sin(TILT);
// The people of the tavern, and heroes given a custom look, keep their sprites.
const monster=actor=>actor.petKind?false:actor.side!=='party'?!actor.hubId&&!actor.hubPatron:Boolean(actor.summoner||actor.wildShape);
const VISITORS={santa:'santa',comet:'reindeer'};
function tokenArt(actor,picture){
  if(VISITORS[actor.hubId]||actor.petKind||actor.delveAnchor)return null;
  // Conjured helpers and disguises have a standing sprite of their own.
  if(actor.summoner&&SUMMON_ART[actor.name]||disguiseSprite(actor))return null;
  if(monster(actor))return beastSprite(actor)?null:picture??null;
  // A patron nobody has drawn is a raised token, not one more copy of the same stock figure.
  if((actor.hubPatron||actor.hubId)&&!art.person(actor))return picture??{path:'initial:'+actor.name};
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
    token.side.color.set(frameRings.get(figure.actor.frame)?.color ?? RIMS[figure.actor.side]??RIMS.hostile);
  }
  const shown=Boolean(picture);
  if(figure.card.visible!==shown)return;
  figure.card.visible=figure.ghost.visible=!shown;
  if(figure.token)figure.token.group.visible=shown;
  redrawShadows();
}

/** A creature not yet set down: its own materials, so fading them fades nobody else. */
function seeThrough(figure){
  for(const material of [figure.material,figure.token?.face,figure.token?.side]){
    if(!material||material.opacity===.55)continue;
    Object.assign(material,{transparent:true,opacity:.55,alphaTest:material===figure.material?.25:0});
    material.needsUpdate=true;
  }
}

/** A summoned weapon has nobody holding it: it hangs in the air, swinging, for as long as it lasts. */
function animateSpectre(figure,t){
  const angle=Math.round((.45+Math.sin(t*2.2)*.35)*12)/12,name=figure.spectre+':'+angle;
  figure.drawn=true;figure.fine=false;figure.flat=false;figure.frameLift=0;
  if(name===figure.painted)return;
  figure.painted=name;
  paintSpectre(figure.canvas,figure.spectre,angle);
  figure.texture.needsUpdate=true;
  // Larger than a carried weapon: it is a thing of its own.
  for(const sheet of [figure.card,figure.ghost]){
    sheet.scale.set(figure.canvas.width/DOTS*1.2,figure.canvas.height/DOTS*1.2*UPRIGHT,1);
    sheet.rotation.x=0;sheet.position.set(0,0,0);
  }
}
function animateVisitor(figure,t){
  const pet=figure.actor.petKind;
  // Comet puts their head down now and then.
  const name=!pet&&figure.visitor==='reindeer'&&!reducedMotion?.matches&&(t*.13)%1>.66?'grazing':figure.visitor;
  figure.drawn=true;figure.fine=true;figure.flat=false;
  // A pet shifts its weight where it stands, so it reads as alive.
  figure.frameLift=pet&&!reducedMotion?.matches?Math.abs(Math.sin(t*2.2+figure.id.length))*.035:0;
  if(name===figure.painted)return;
  figure.painted=name;
  const drawing=pet?petArt(pet):festiveArt(name),dots=pet?PET_DOTS[pet]:FESTIVE_DOTS[name];
  figure.canvas.width=drawing.width;figure.canvas.height=drawing.height;
  figure.canvas.getContext('2d').drawImage(drawing,0,0);
  figure.texture.dispose();figure.texture.needsUpdate=true;
  if(pet)figure.headHeight=drawing.height/dots*UPRIGHT;
  for(const sheet of [figure.card,figure.ghost]){
    sheet.scale.set(drawing.width/dots,drawing.height/dots*UPRIGHT,1);
    sheet.rotation.x=0;sheet.position.set(0,0,0);
  }
}
/** Show this frame of the figure's animation. */
function animate(figure,t){
  if(figure.spectre)return animateSpectre(figure,t);
  if(figure.visitor)return animateVisitor(figure,t);
  const worn=disguiseSprite(figure.actor),base=(worn?null:figure.tile)??art.spriteFor(figure.actor), palette=figure.actor.wildShape?undefined:figure.actor.pixelPalette;
  // A player's drawing has its own swing; it shows while the token lunges.
  const strike=figure.striking&&!figure.down&&(art.isDrawing(base)||art.isBeast(base));
  figure.drawn=art.isDrawing(base);
  figure.beast=art.isBeast(base);
  figure.hoverLift=art.beastShape(base)?.hover??0;
  figure.fine=art.isFine(base);
  const name=strike?(art.isBeast(base)?art.beastStrike(base):base+'_hit_anim_f0'):art.frame(base,figure.walk>0,figure.down?0:t+figure.id.length*.37);
  const paletteKey=base+':'+(palette?.main??'')+':'+(palette?.accent??'');
  // Weapons are in hand in a fight and put away otherwise; the fallen drop them out of sight.
  const gear=figure.down||base.startsWith('hero_')||figure.beast?null:figure.gear, inHand=Boolean(state?.battle.round||state?.options.armed);
  const carried=gear?JSON.stringify(gear)+inHand+Boolean(figure.striking):'';
  figure.holds=Boolean(gear);
  const share=figure.drawnPet?PET_SHARE:figureScale(figure.actor),grown=growth(figure.actor);
  if(name===figure.painted&&paletteKey===figure.paletteKey&&carried===figure.carried&&share===figure.share&&grown===figure.grown)return;
  if(paletteKey!==figure.paletteKey){
    figure.paletteKey=paletteKey;
    figure.look=art.person(figure.actor)??stockPixelPalette(base,palette);
  }
  figure.painted=name;figure.carried=carried;figure.share=share;figure.grown=grown;
  const {w,h}=art.size(name);
  const sprite=figure.sprite??=document.createElement('canvas');sprite.width=w;sprite.height=h;
  const s=sprite.getContext('2d',{willReadFrequently:true});art.tile(s,name,0,0);
  if(figure.look)art.dress(s,figure.look,w,h);
  const {width,height}=figure.canvas;
  // Carried things dip with the body, and swing with the stride.
  const sway=name.includes('_run_anim_f')?SWING[Number(name.slice(name.lastIndexOf('f')+1))%SWING.length]:0;
  const anchors=art.anchorsFor(base,name);
  composeToken(figure.canvas,sprite,gear,anchors,{inHand,attacking:figure.striking,bob:gear?art.bob(base,name):0,sway});
  if(figure.canvas.width!==width||figure.canvas.height!==height)figure.texture.dispose();
  figure.texture.needsUpdate=true;
  // Drawings are bigger pictures than the tileset's: a whole one spans a square, so small folk stay small.
  const unit=figure.beast?art.beastShape(base).unit:art.movingUnit(base)??(isMonsterAtlasSprite(base)?TILE:base==='holo'?art.HOLO_TILE:figure.drawn?PIXEL_ART_SIZE:DOTS);
  const scale=(share<1?Math.min(1,MEDIUM_TALL*share*unit/inkHeight(figure,base)):1)*grown;
  const wide=figure.canvas.width/unit*scale,tall=figure.canvas.height/unit*scale;
  figure.frameLift=(anchors.lift ?? 0)*scale/unit*UPRIGHT;
  figure.headHeight=inkHeight(figure,base)*scale/unit*UPRIGHT;
  // How far this frame's head has risen or dipped from standing, for whatever is perched on it.
  figure.headBob=(crown(name)-crown(art.frame(base,false,0)))*scale/unit*UPRIGHT;
  figure.flat=SPRAWLED.has(base);
  for(const sheet of [figure.card,figure.ghost]){
    sheet.scale.set(wide,figure.flat?tall:tall*UPRIGHT,1);
    // Lying flat, centred on its square.
    sheet.rotation.x=figure.flat?-Math.PI/2:0;
    sheet.position.set(0,figure.flat?.04:0,figure.flat?tall/2:0);
  }
}
// Enlarge/Reduce, as it shows on the board.
const growth=actor=>[.7,1,1.35][sizeShift(actor)+1];
// At Christmas everyone standing gets a hat, perched on the head or on the rim of a token.
let hatParts=null;
function hatFor(figure){
  if(!hatParts){
    const drawing=festiveArt('hat'),texture=new THREE.CanvasTexture(drawing);
    texture.colorSpace=THREE.SRGBColorSpace;texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
    hatParts={geometry:new THREE.PlaneGeometry(1,drawing.height/drawing.width).translate(0,drawing.height/drawing.width/2,0),
      material:new THREE.MeshBasicMaterial({map:texture,alphaTest:.5,side:THREE.DoubleSide,toneMapped:false})};
  }
  if(!figure.hat){
    figure.hat=mesh(hatParts.geometry,hatParts.material,figure.body,{cast:false,receive:false});
    // Drawn with the token faces, after the pixel finish, so a face never paints over its own hat.
    figure.hat.layers.set(FACES);
    redrawShadows();
  }
  return figure.hat;
}
function wearHat(figure,token){
  const bare=!isFestive()||figure.down||figure.beast||figure.spectre||figure.visitor||figure.actor.petKind||figure.flat||figure.actor.summoner&&SUMMON_ART[figure.actor.name];
  if(bare){if(figure.hat)figure.hat.visible=false;return;}
  const hat=hatFor(figure),share=figureScale(figure.actor)*growth(figure.actor),wide=.4*Math.max(.7,share);
  hat.visible=true;
  hat.scale.set(wide,wide*(lens.first?1:UPRIGHT),1);
  if(token){
    const width=lens.first?share*.66:share;
    hat.position.set(-.2*width,lens.first?(2*RADIUS+.3)*width-.1:2*REST*width-.14,lens.first?.02:-RADIUS*Math.cos(TILT)*width+.05);
    hat.rotation.z=.28;
  }else{
    // The body already carries any hover or lift; only the head's own movement within the frame is added.
    hat.position.set(0,(figure.headHeight??1)+(figure.headBob??0)-.16*wide*2,.02);
    hat.rotation.z=0;
  }
}
function clearBones(figure){
  if(!figure.crumbled)return;
  figure.crumbled.traverse(node=>node.geometry?.dispose());
  figure.crumbled.removeFromParent();figure.crumbled=null;
}
function remove(figure){
  clearFlair(figure);figure.group.removeFromParent();clearBones(figure);figure.texture.dispose();figure.material.dispose();figure.hidden.dispose();
  const {token}=figure;
  if(token)for(const part of [token.texture,token.face,token.side,token.through])part.dispose();
  figures.delete(figure.id);redrawShadows();
}
let state=null;
export function clearFigures(){
  for(const figure of figures.values())remove(figure);
  state=null;
}
// Worn magic: a ring of its rarity's light underfoot, and the finest weapon hanging at the shoulder.
const flairRing=new THREE.RingGeometry(.4,.62,40).rotateX(-Math.PI/2),flairSheet=new THREE.PlaneGeometry(1,1);
function weaponTexture(colors,shape){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=14;
  const c=canvas.getContext('2d');
  const rows=ITEM_SHAPES[shape],paint=(dx,dy,color)=>rows.forEach((row,y)=>[...row].forEach((dot,x)=>{
    if(!colors[dot])return;
    c.fillStyle=color??colors[dot];c.fillRect(x+1+dx,y+1+dy,1,1);
  }));
  // A dark rim keeps a pale blade readable over a pale floor.
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]])paint(dx,dy,'#100c18');
  paint(0,0);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
  return texture;
}
function clearFlair(figure){
  const {flair}=figure;
  if(!flair)return;
  flair.ring.removeFromParent();flair.ring.material.dispose();
  if(flair.blade){flair.blade.removeFromParent();flair.blade.material.map.dispose();flair.blade.material.dispose();}
  figure.flair=null;
}
function setFlair(figure,worn){
  // A sprite that holds its weapon already needs no second one in the air.
  const weapon=worn?.weapon&&!(figure.holds&&!figure.token?.group.visible)?worn.weapon:null;
  const key=worn?JSON.stringify([worn.color,worn.rank,weapon?.shape,weapon?.colors,weapon?.lit]):'';
  if((figure.flair?.key??'')===key)return;
  clearFlair(figure);
  if(!worn)return;
  const ring=mesh(flairRing,new THREE.MeshBasicMaterial({color:worn.color,transparent:true,opacity:.45,
    depthWrite:false,toneMapped:false}),figure.group,{cast:false,receive:false});
  // With the token faces, after the pixel finish, so the rarity's colour is not bleached out.
  ring.position.y=.022;ring.layers.set(FACES);
  let blade=null;
  if(weapon){
    blade=mesh(flairSheet,new THREE.MeshBasicMaterial({map:weaponTexture(weapon.colors,weapon.shape),transparent:true,alphaTest:.1,toneMapped:false}),
      figure.body,{cast:false,receive:false});
    blade.layers.set(FACES);blade.scale.setScalar(.64);
  }
  figure.flair={key,ring,blade,rank:worn.rank,lit:Boolean(weapon?.lit)};
}
function moveFlair(figure,t,still,hidden){
  const {flair}=figure;
  if(!flair)return;
  const phase=t*(flair.lit?5:1.8)+figure.id.length,pulse=still?0:Math.sin(phase);
  flair.ring.visible=!hidden;
  flair.ring.material.opacity=Math.min(1,.66+flair.rank*.08+pulse*(.1+flair.rank*.025));
  flair.ring.scale.setScalar(1+pulse*.03);
  if(flair.blade){
    flair.blade.visible=!hidden;
    flair.blade.position.set(.46,.62+(still?0:Math.sin(t*2.1+figure.id.length)*.05),.12);
  }
}

// Flight: the shadow stays on the floor, with a ring there and a dashed line up to whoever is in the air.
const flightRing=new THREE.RingGeometry(.3,.42,28).rotateX(-Math.PI/2),flightDash=new THREE.BoxGeometry(.07,.32,.07).translate(0,.16,0);
const flightPaint=new THREE.MeshBasicMaterial({color:0xbfe0ff,transparent:true,opacity:.9,depthWrite:false,toneMapped:false});
/** One dash to every five feet, so the height can be counted. */
const DASH=5*FOOT;
// How far below the surface a swimmer rides.
const SWIM_DEPTH=.42;
const WATERLINE=[new THREE.Plane(new THREE.Vector3(0,1,0),.03)];
/** Hides whatever of a figure is below the surface, and floats its rings on it. */
function dunk(figure,under){
  const wet=under>.02;
  if(!wet&&!figure.clipped)return;
  figure.clipped=wet;
  for(const root of [figure.body,figure.token?.group])root?.traverse(part=>{if(part.material)part.material.clippingPlanes=wet?WATERLINE:null;});
  const lift=wet?under/figure.group.scale.y:0;
  figure.edge.position.y=.02+lift;figure.ring.position.y=.025+lift;
}
function moveFlight(figure,rise,scale){
  figure.blob.position.y=.015-rise/scale;
  const dashes=rise<.05?0:Math.min(60,Math.max(1,Math.floor(rise/DASH+.05)));
  if((figure.flight?.userData.dashes??0)!==dashes){
    figure.flight?.removeFromParent();figure.flight=null;
    if(dashes){
      const flight=figure.flight=new THREE.Group();flight.userData.dashes=dashes;figure.group.add(flight);
      const ring=mesh(flightRing,flightPaint,flight,{cast:false,receive:false});ring.position.y=.03;ring.layers.set(FACES);
      for(let i=0;i<dashes;i++){const dash=mesh(flightDash,flightPaint,flight,{cast:false,receive:false});dash.position.y=i*DASH+.08;dash.layers.set(FACES);}
    }
  }
  // Undo the figure's own size, so the line is measured in squares of the floor.
  if(figure.flight){figure.flight.position.y=-rise/scale;figure.flight.scale.setScalar(1/scale);}
}
/** How far above the floor the flyer over a point is drawn, so effects aimed at a creature find it up there. */
export function riseAt(x,z){
  let rise=0;
  for(const figure of figures.values()){
    const {position,scale}=figure.group,half=scale.x/2;
    if(Math.abs(position.x-x)>=half||Math.abs(position.z-z)>=half)continue;
    // Someone standing underneath keeps the effect on the ground.
    if(!figure.rise)return 0;
    rise=Math.max(rise,figure.rise);
  }
  return rise;
}

/** Take the latest battle from the game. */
export function syncFigures(next){
  state=next;
  const {battle,options}=next,shown=options.visible,present=new Set();
  for(const actor of battle.actors){
    if(actor.carriedBy||!Number.isFinite(actor.x)||shown&&!shown.has(actor.id))continue;
    present.add(actor.id);
    let figure=figures.get(actor.id);
    if(!figure){
      figure=create(actor.id);figures.set(actor.id,figure);redrawShadows();
      // Coming into view already down, it is found lying there: the fall is for those seen to drop.
      figure.fall=actor.hp<=0||actor.dead?1:0;
    }
    figure.actor=actor;
    figure.spectre=isSpectralSummon(actor)?(/sword/i.test(actor.summonSpell??'')?'greatsword':'maul'):null;
    const tile=!figure.spectre&&monsterSprites()?monsterTile(actor):null;
    // A pet hatched from an egg is its owner's drawing, and moves like any drawn token.
    figure.visitor=actor.petKind?actor.pixelArt?null:'pet:'+actor.petKind:VISITORS[actor.hubId]??null;
    figure.tile=!figure.visitor&&!beastSprite(actor)&&tile&&art.availableSprite(tile)?tile:null;
    figure.gear=figure.tile||figure.spectre||figure.visitor||actor.petKind?null:gearFor(actor);
    const kind=String(actor.statName??actor.name);
    figure.tint=!figure.tile&&TINTS.find(([pattern])=>pattern.test(kind))?.[1]||[1,1,1];
    figure.lift=PET_HOVER[actor.petKind]??(actor.petKind&&actor.floats?.35:figure.spectre?.35:/flying sword/i.test(kind)?.4:HOVERING.has(figure.tile)?.26:0);
    figure.drawnPet=Boolean(actor.petKind&&actor.pixelArt);
    figure.down=actor.hp<=0||actor.dead;figure.defeated=defeatedCreature(actor);
    figure.edge.visible=!actor.decor;
    figure.edge.material=frameRings.get(actor.frame) ?? (actor.side==='party'?partyRing:actor.side==='neutral'?friendRing:foeRing);
    if(figure.hp!==null&&actor.hp<figure.hp)figure.hurt=1;
    figure.hp=actor.hp;
    setToken(figure,figure.tile||figure.spectre?null:tokenArt(actor,options.tokenImages?.get(actor.id)));
    if(!figure.painted)animate(figure,0);
    if(actor.placing)seeThrough(figure);
    setFlair(figure,actor.side==='party'&&!actor.wildShape&&!figure.down&&!figure.visitor&&!cleanView()?boardFlair(actor):null);
    const ring=options.selected===actor.id?selectedRing:options.target===actor.id?targetRing:options.hovered===actor.id?hoverRing:null;
    figure.ring.visible=Boolean(ring)&&!cleanView();if(ring)figure.ring.material=ring;
  }
  for(const figure of [...figures.values()])if(!present.has(figure.id))remove(figure);
  // Token art, drawings, the party's sprites and monster sprites have finer dots than the board; four render dots to one of its own fit them.
  setDetail([...figures.values()].some(figure=>figure.fine||figure.tile||figure.token?.group.visible)?4:1);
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
  const animateLift=!reducedMotion?.matches;
  for(const figure of figures.values()){
    const at=standing(figure.actor),{position}=figure.group;
    // Walked by hand, it goes anywhere on the floor, so there is no step between squares to hop.
    figure.free=Boolean(state.options.tokenPositions?.get(figure.id)?.free);
    // A token between squares is mid-step, so give it a little hop.
    const part=value=>Math.abs(value-Math.round(value-.5)-.5);
    // A live fight moves freely, so there are no steps to hop between.
    // Sitting in a boat, a figure is carried: no steps, and its own place along the planks.
    const seat=figure.actor.aboard?seatOf(figure.id):null;
    // Height above the floor, drawn to the same scale as ledges, and climbed to rather than jumped to.
    const wanted=seat?0:altitudeOf(figure.actor)*FOOT;
    figure.rise??=wanted;
    const climb=wanted-figure.rise;
    figure.rising=Math.abs(climb)>.01;
    figure.rise=figure.rising&&animateLift?figure.rise+climb*Math.min(1,dt*5):wanted;
    if(figure.rising)redrawShadows();
    // Flyers glide, with no steps to hop between.
    const hop=state.options.free||figure.free||seat||figure.rise?0:Math.sin(Math.min(1,Math.max(part(at.x-at.span/2+.5),part(at.z-at.span/2+.5)))*Math.PI)*.1;
    // A figure that has only just appeared starts where it stands, not at the corner of the board.
    if(!figure.placed){position.x=at.x;position.z=at.z;figure.placed=true;}
    const was=seat&&figure.base?figure.base:position;
    const stepping=Math.abs(was.x-at.x)>1e-4||Math.abs(was.z-at.z)>1e-4;
    if(stepping){
      redrawShadows();
      figure.heading={x:at.x-was.x,z:at.z-was.z};
    }
    // Which way they face belongs to the room, not the screen: it is read against the camera every frame,
    // so a figure keeps looking at what it was looking at when the board is turned.
    figure.heading??=figure.actor.hubFacing?{x:figure.actor.hubFacing[0],z:figure.actor.hubFacing[1]}:{x:Math.cos(view.azimuth),z:-Math.sin(view.azimuth)};
    // The way round to the viewer: the board's camera, or the eyes standing on the floor.
    const facing=lens.first?Math.atan2(lens.x-position.x,lens.z-position.z):view.azimuth;
    const side=figure.heading.x*Math.cos(facing)-figure.heading.z*Math.sin(facing);
    // Nobody sees their own token from inside it.
    figure.group.visible=!(lens.first&&figure.id===lens.self);
    // Sprites are drawn tall for a camera looking down; level eyes see them at their true height. Tokens are round.
    figure.body.scale.y=lens.first&&!figure.flat&&!figure.token?.group.visible?1/UPRIGHT:1;
    if(Math.abs(side)>1e-4){figure.texture.repeat.x=side<0?-1:1;figure.texture.offset.x=side<0?1:0;}
    figure.walk=stepping&&!seat?.15:Math.max(0,figure.walk-dt);
    figure.sailing=Boolean(seat&&stepping);
    figure.striking=Boolean(state.options.boardEffects?.striking?.(figure.actor.id));
    const token=figure.token?.group.visible?figure.token:null;
    if(!token)animate(figure,t);
    // The spell's own looping clip stands in for the drawn weapon once it is playing.
    if(figure.spectre)figure.material.visible=figure.hidden.visible=!state.options.hasSummonAnimation?.(figure.actor.id);
    // Anyone flying, levitating or up on something is drawn that much off the floor.
    // On a bridge or under it: a step keeps the level it came from, and someone at rest is where the rules say.
    const planks=deckHeight(at.x,at.z);
    const up=planks!=null&&(stepping&&figure.foot!=null?figure.foot>=planks-.5:Boolean(figure.actor.onDeck));
    figure.foot=up?planks:floorFoot(at.x,at.z);figure.aloft=up;
    // Where it would stand, without the seat: the boat is drawn under that.
    (figure.base??=new THREE.Vector3()).set(at.x,0,at.z);
    const bob=figure.rise&&animateLift&&!figure.actor.dead?Math.sin(t*2.2+figure.id.length)*.05:0;
    // In deep water a swimmer rides low, the surface across their middle.
    const swims=!seat&&!up&&!figure.rise&&state.battle?.terrain?.[Math.floor(at.x)+':'+Math.floor(at.z)]==='deep';
    figure.sunk=(figure.sunk??0)+((swims?1:0)-(figure.sunk??0))*Math.min(1,dt*9);
    figure.blob.visible=!swims;
    const under=figure.sunk*(SWIM_DEPTH-(animateLift&&swims?Math.sin(t*3+figure.id.length)*.04:0));
    position.set(at.x+(seat?.x??0),seat?seat.y:hop*(1-figure.sunk)+figure.foot+figure.rise+bob-under,at.z+(seat?.z??0));
    const lift=figure.lift||figure.hoverLift||0;
    const hover=lift && lift+Math.sin(t*3+figure.id.length)*.08;
    figure.body.position.y=figure.down||token?0:hover+(animateLift ? figure.frameLift : 0);
    // A pet underfoot would fill the view from the eyes, so it draws in as it gets close.
    const underfoot=lens.first&&figure.actor.petKind?THREE.MathUtils.clamp(Math.hypot(position.x-lens.x,position.z-lens.z)/2.4,.4,1):1;
    figure.group.scale.setScalar(at.span*underfoot);
    moveFlight(figure,figure.rise?figure.rise+bob:0,at.span*underfoot);
    const share=figureScale(figure.actor)*growth(figure.actor);figure.blob.scale.setScalar(share);
    figure.body.rotation.y=facing;
    const fallen=figure.down?1:0;
    if(figure.fall!==fallen){figure.fall=THREE.MathUtils.clamp(figure.fall+Math.sign(fallen-figure.fall)*dt*1.8,0,1);redrawShadows();}
    figure.hurt=Math.max(0,figure.hurt-dt*2.5);
    const [red,green,blue]=figure.tint;
    // The board's exposure bleaches fine colours, and a drawing's colours were chosen dot by dot.
    const shade=figure.drawn&&!isPainted()?.4:1;
    // Something already flat can't topple, so the dead just go dark.
    const dim=shade*(figure.flat?1-figure.fall*.6:1);
    figure.material.color.setRGB(red*dim,green*dim*(1-figure.hurt),blue*dim*(1-figure.hurt));
    // A token stands on its rim; the fallen drop flat and dim.
    if(token){
      const lit=1-figure.fall*.6,up=1-figure.fall;
      token.face.color.setRGB(lit,lit*(1-figure.hurt),lit*(1-figure.hurt));
      // Seen level, a token stands upright on its rim, and smaller: at full width it fills the view from a square away.
      // A friend a pace ahead would hide the room: their token draws in as they get close.
      const near=lens.first&&figure.actor.side==='party'?THREE.MathUtils.clamp(Math.hypot(position.x-lens.x,position.z-lens.z)/2.4,.55,1):1;
      const width=lens.first?share*.66*near:share;
      token.group.rotation.x=(lens.first?Math.PI/2:TILT)*up;token.group.scale.setScalar(width);
      token.group.position.y=(lens.first?RADIUS+.3:REST)*width*up;
    }
    figure.body.rotation.z=(token||figure.flat?0:figure.fall*figure.fall*1.45)+Math.sin(t*50)*(token?.05:.12)*figure.hurt;
    // The restless dead fall apart instead of lying there.
    const crumbles=figure.defeated&&figure.fall>=1&&String(figure.actor.creatureType).includes('undead');
    if(crumbles&&!figure.crumbled){figure.crumbled=bones(at.x,at.z,9,1);figure.crumbled.position.y=figure.foot;redrawShadows();}
    if(!crumbles&&figure.crumbled){clearBones(figure);redrawShadows();}
    figure.body.visible=!crumbles;
    wearHat(figure,token);
    dunk(figure,under);
    moveFlair(figure,t,!animateLift,figure.down||lens.first&&figure.id===lens.self);
    if(figure.ring.visible)figure.ring.scale.setScalar(1+Math.sin(t*4)*.035);
  }
  const over=new Set(),under=new Set();let chosen=null;
  for(const figure of figures.values()){
    const {x,z}=figure.group.position;
    (figure.aloft?over:under).add(Math.floor(x)+':'+Math.floor(z));
    if(figure.id===state.options.selected)chosen={x,z,foot:figure.foot};
  }
  setBridgeUse(over,under,chosen);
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
  // A pet at heel is only for show: a click goes to whatever is behind it.
  const targets=[...figures.values()].filter(figure=>figure.body.visible&&figure.group.visible&&!figure.actor.decor).map(figure=>figure.token?.group.visible?figure.token.group:figure.card);
  const hit=raycaster.intersectObjects(targets,true).find(solid);
  const figure=hit&&figures.get(hit.object.userData.id);
  if(!figure)return null;
  const span=tokenSize(figure.actor);
  return {x:(figure.actor.x+span/2)*CELL,y:(figure.actor.y+span/2)*CELL,actor:figure.actor};
}
