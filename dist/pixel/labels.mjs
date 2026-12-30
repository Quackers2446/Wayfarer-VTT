// A board's words, kept as screen-facing page text so they never tilt with the floor or blur.
// Both the 3D and the pixel board use this; the `stage` says where things are on screen:
//   width()            board width in CSS pixels
//   cell()             CSS pixels per square
//   screen(x,up,z)     where a point, in squares, lands
//   ground(x,z)        how high the floor stands there (optional; flat without it)
//   creatures()        [{id, actor, shown, defeated, x, z, top, drop}] (top: head height, drop: tag offset, both in squares)
//   hides(x,z)         whether words about that spot should be left off (optional: behind the eyes, or out of sight)
//   overhead()         whether name tags hang over heads instead of under feet (optional: first person)
import {tokenHealth} from '../token-health.mjs';
import {elevationLabel} from '../elevation.mjs';
import {isSpectralSummon} from '../combat.mjs';
import {slumbers} from '../sleepers.mjs';

const CELL=64;
const move=(element,x,y)=>{const next=`translate(${Math.round(x)}px,${Math.round(y)}px)`;if(element.style.transform!==next)element.style.transform=next;};
const add=(parent,tag,className,text='')=>{const element=document.createElement(tag);element.className=className;element.textContent=text;parent.append(element);return element;};

export function createLabels(surface,stage){
  const layer=add(surface,'div','crypt-labels');layer.setAttribute('aria-hidden','true');
  const plates=new Map();let chips=[],battle=null;

  function plate(id,actor){
    const health=tokenHealth(actor),up=battle?elevationLabel(battle,actor):'',asleep=Boolean(battle&&slumbers(actor));
    const stamp=[actor.name,health.label,actor.side,actor.dead,up,asleep].join('|');
    let entry=plates.get(id);
    if(!entry){entry={element:add(layer,'div','crypt-plate'),stamp:''};plates.set(id,entry);}
    if(entry.stamp!==stamp){
      entry.stamp=stamp;entry.element.replaceChildren();
      add(entry.element,'span','',actor.name);
      // People to talk to keep their names however far out you are, and need no health bar.
      entry.element.classList.toggle('friend',actor.side==='neutral');
      if(!isSpectralSummon(actor)&&actor.side!=='neutral'){
        const bar=add(entry.element,'b','',health.label);
        bar.style.setProperty('--full',health.fraction*100+'%');
        bar.style.setProperty('--tone',actor.side==='party'?(health.fraction<=.25?'#a74334':'#43825c'):'#a6373f');
      }
      if(up)add(entry.element,'i','',up);
      if(asleep)add(entry.element,'i','asleep','Zzz… asleep');
      entry.width=entry.element.offsetWidth;
    }
    return entry;
  }

  return {
    /** The notes the game's last paint asked for. */
    show(words,nextBattle){
      battle=nextBattle??battle;
      // The board repaints many times a step and the notes rarely change. Measuring a new one lays out the
      // whole page, so those already standing are kept.
      const standing=new Map();
      for(const chip of chips)standing.set(chip.stamp,[...standing.get(chip.stamp)??[],chip]);
      chips=words.map(word=>{
        const stamp=JSON.stringify([word.text,word.color,word.card]),kept=standing.get(stamp)?.shift();
        if(kept?.width)return {...word,stamp,element:kept.element,width:kept.width,height:kept.height};
        kept?.element.remove();
        const element=add(layer,'div','crypt-chip',word.text);element.style.color=word.color;
        if(word.card){
          const card=add(element,'dl','chest-odds','');
          add(card,'small','',word.card.title);
          for(const row of word.card.rows){const line=add(card,'div','','');line.dataset.rarity=row.id;add(line,'dt','',row.label);add(line,'dd','',row.chance);}
        }
        return {...word,stamp,element,width:element.offsetWidth,height:element.offsetHeight};});
      for(const left of standing.values())for(const chip of left)chip.element.remove();
      this.place();
    },
    /** Follow the camera and the creatures; call each frame. */
    place(){
      // Far out, full tags would pile up on each other: keep just a small health bar.
      const cell=stage.cell(),far=cell<50;
      if(layer.classList.contains('far')!==far){layer.classList.toggle('far',far);for(const entry of plates.values())entry.stamp='';}
      const shown=new Set(),creatures=stage.creatures(),named=[];
      for(const creature of creatures){
        // Fallen foes need no tag; a downed hero still does.
        if(!creature.shown||creature.defeated&&creature.actor.side!=='party'||stage.hides?.(creature.x,creature.z))continue;
        const entry=plate(creature.id,creature.actor),foot=stage.screen(creature.x,creature.foot??stage.ground?.(creature.x,creature.z)??0,creature.z);
        // With somebody underneath, on a bridge say, tags hung below the feet would cover them: hang these overhead.
        const covering=creatures.some(other=>other.shown&&other.top<creature.top-.5&&Math.hypot(other.x-creature.x,other.z-creature.z)<.6);
        if(covering||stage.overhead?.()){
          const head=stage.screen(creature.x,creature.top,creature.z);
          move(entry.element,head.x-entry.width/2,Math.max(4,head.y-34));
        }else move(entry.element,foot.x-entry.width/2,foot.y+creature.drop*cell);
        // Far out, a crowd of bystanders would print their names over one another: the first keeps its own.
        const x=foot.x-entry.width/2,y=foot.y,crowded=far&&creature.actor.side==='neutral'&&
          named.some(other=>x<other.x+other.width&&other.x<x+entry.width&&Math.abs(other.y-y)<14);
        entry.element.classList.toggle('crowded',crowded);
        if(far&&creature.actor.side==='neutral'&&!crowded)named.push({x,y,width:entry.width});
        shown.add(creature.id);
      }
      for(const [id,entry] of plates)if(!shown.has(id)){entry.element.remove();plates.delete(id);}
      const taken=[];
      for(const chip of chips){
        const creature=chip.actorId&&creatures.find(entry=>entry.id===chip.actorId);
        const point=creature?stage.screen(creature.x,creature.top,creature.z)
          :stage.screen(chip.x/CELL,(chip.up??0)+(stage.ground?.(chip.x/CELL,chip.y/CELL)??0),chip.y/CELL);
        // A chest's name goes with its chest; other notes wait at the edge, pointing the way.
        if(stage.hides?.(creature?.x??chip.x/CELL,creature?.z??chip.y/CELL)||chip.onlyInView&&(point.x<0||point.x>stage.width())){move(chip.element,-9999,-9999);continue;}
        const x=Math.max(4,Math.min(stage.width()-chip.width-4,point.x-chip.width/2));
        // Over a head, or just below the square it is about.
        let y=creature||chip.up?point.y-chip.height-4:point.y+.3*cell;
        for(const other of taken)if(x<other.x+other.width&&other.x<x+chip.width&&y<other.y+other.height&&other.y<y+chip.height)y=other.y-chip.height-2;
        taken.push({x,y,width:chip.width,height:chip.height});
        move(chip.element,x,y);
      }
    },
    destroy(){layer.remove();plates.clear();chips=[];},
  };
}
