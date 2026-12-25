// Loops that live in the world of the pixel board: billboards on the layer that skips the pixel finish,
// tested against the board's depth, so walls and furniture hide them and they sit at the board's own dot.
import {THREE,DOTS,FACES,LOOT,scene,view,lens,footing} from './scene.mjs';
import {effectInfo,frameAt,sheet} from '../pvfx.mjs';

const ELEVATION=THREE.MathUtils.degToRad(42),MAX_SPRITES=160;
const group=new THREE.Group();
scene.add(group);
const textures=new Map(),sprites=new Map();

function textureOf(info){
  let base=textures.get(info.url);
  const image=sheet(info);
  if(!base&&image.ready){
    base=new THREE.Texture(image);
    base.colorSpace=THREE.SRGBColorSpace;
    base.magFilter=base.minFilter=THREE.NearestFilter;base.generateMipmaps=false;
    base.needsUpdate=true;
    textures.set(info.url,base);
  }
  return base??null;
}

function drop(key){
  const entry=sprites.get(key);
  group.remove(entry.sprite);
  entry.sprite.material.map?.dispose();
  entry.sprite.material.dispose();
  sprites.delete(key);
}

/** The loops that should be running, in floor squares; ones already running keep their place. */
export function setSceneEffects(cues){
  const wanted=new Map();
  for(const cue of cues){
    if(wanted.size>=MAX_SPRITES)break;
    const info=effectInfo(cue.id);
    if(info)wanted.set(cue.key??cue.id+':'+cue.at.x+':'+cue.at.y,{cue,info});
  }
  for(const key of [...sprites.keys()])if(wanted.get(key)?.info.url!==sprites.get(key).info.url)drop(key);
  for(const [key,{cue,info}] of wanted){
    let entry=sprites.get(key);
    if(!entry){
      const material=new THREE.SpriteMaterial({transparent:true,depthWrite:false,toneMapped:false});
      const sprite=new THREE.Sprite(material);
      // Treasure's shine goes behind the chest, so it is drawn apart from the other loops.
      sprite.layers.set(key.startsWith('glint:')?LOOT:FACES);sprite.visible=false;
      sprite.center.set(info.px/info.w,1-info.py/info.h);
      group.add(sprite);
      entry={sprite,start:performance.now()-(cue.phase??0),frame:-2};
      sprites.set(key,entry);
      sheet(info);
    }
    Object.assign(entry,{cue,info});
    entry.sprite.material.opacity=cue.alpha??1;
    entry.sprite.material.color.set(cue.tint??0xffffff);
  }
}

export function clearSceneEffects(){for(const key of [...sprites.keys()])drop(key);}

export function tickSceneEffects(now=performance.now()){
  if(!sprites.size)return;
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const towards=new THREE.Vector3(Math.sin(view.azimuth)*Math.cos(ELEVATION),Math.sin(ELEVATION),Math.cos(view.azimuth)*Math.cos(ELEVATION));
  for(const entry of sprites.values()){
    const {sprite,cue,info}=entry;
    let elapsed=still?0:now-entry.start;
    if(cue.every&&!still)elapsed%=Math.max(cue.every,info.duration);
    // A sustained one-shot flickers on the frames where it stands at its full height.
    const frame=cue.sustain?cue.sustain[0]+Math.floor(elapsed/110)%(cue.sustain[1]-cue.sustain[0]+1):frameAt(info,elapsed,cue.every?false:true);
    const base=textureOf(info);
    // Through a character's eyes, a mote right in front of them would fill the view.
    sprite.visible=frame>=0&&Boolean(base)&&!(lens.first&&Math.hypot(cue.at.x+.5-lens.x,cue.at.y+.5-lens.z)<1.3);
    if(!sprite.visible)continue;
    if(!sprite.material.map){sprite.material.map=base.clone();sprite.material.map.needsUpdate=true;sprite.material.needsUpdate=true;entry.frame=-2;}
    const map=sprite.material.map;
    if(frame!==entry.frame){
      const columns=Math.max(1,Math.round(base.image.width/info.w));
      map.repeat.set(info.w/base.image.width,info.h/base.image.height);
      map.offset.set((frame%columns)*info.w/base.image.width,1-(Math.floor(frame/columns)+1)*info.h/base.image.height);
      entry.frame=frame;
    }
    // Seen from a pace away, art sized for the whole board towers: hold it to a little over half.
    const size=(cue.span?cue.span*DOTS/info.w:cue.scale??1)*(lens.first?.6:1);
    sprite.scale.set(info.w/DOTS*size,info.h/DOTS*size,1);
    const x=cue.at.x+.5,z=cue.at.y+.5;
    sprite.position.set(x,footing(x,z)+(cue.lift??0)+.03,z);
    // Art below the pivot would sink into the floor: bring it toward the eye, which moves nothing on screen.
    // (In perspective that would move it: it stays where it is.)
    if(!lens.first)sprite.position.addScaledVector(towards,(info.h-info.py)/DOTS*size/Math.tan(ELEVATION)+.3);
  }
}
