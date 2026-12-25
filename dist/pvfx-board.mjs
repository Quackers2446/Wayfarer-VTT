// The pixel effects of the live board: the lead-in to each event, the blows as they land, what changed
// while nothing was playing, and the loops that stay. It reads the battle and never writes to it.
import {createPvfxStage,preload} from './pvfx.mjs';
import {chosenVisual,eventCues,hitCues,keepsClip,moveCues} from './pvfx-cues.mjs';
import {auraCues,changeCues,promptCues,snapshot,treasureCues,warningCues,zoneCues} from './pvfx-state.mjs';
import {atmosphereCues} from './pvfx-atmosphere.mjs';
import {DAMAGE,EMOTES,KEEP_CLIP_ZONES,UI,ZONES,fxKey} from './pvfx-map.mjs';
import {firstPersonChosen} from './pixel/eyes-choice.mjs';
import {onPixelSettings,pixelReplaces,pixelSettings,weatherFor} from './pvfx-settings.mjs';
import {delveWon} from './delve-result.mjs';
import {visibleZoneCells,zoneLoopVisual} from './zone-visuals.mjs';
import {spellAnimationSuppressed} from './spell-animation-library.mjs';
import {lightingZoneActive} from './adventure-lighting.mjs';

/** The sheets nearly every fight wants, fetched before the first blow. */
const COMBAT_SET=[...new Set([...Object.values(DAMAGE).flatMap(entry=>[entry.hit,entry.big]),
  'melee/quickdraw-slash','melee/dagger-slash','melee/hammer-smash','melee/spear-thrust','melee/dual-claw-rend','projectiles/arrow-flight',
  'projectiles/arrow-impact','impacts/death-poof','impacts/crit-hit','ui/heal-plus'])];

export function createBoardPixels(getView,{onSettled,onBoard}={}){
  // Two canvases: the fight's own, which the turn waits for, and the world's, which it does not.
  const fight=createPvfxStage(getView,{className:'pvfx-stage pvfx-fight',onSettled});
  const world=createPvfxStage(getView,{className:'pvfx-stage pvfx-world'});
  let before=null,scope=null,visibleIds=null,markerIds=null,won=false,warmed=false,heldScene=null;
  const previousBlow=new Map();

  const shows=view=>cell=>!view.fogEnabled||!view.sight||view.sight.has(Math.round(cell.x)+':'+Math.round(cell.y));
  const sceneKey=view=>view.map?.key;
  const board=view=>view?.grid?.pixelEffects??null;
  // Asked of the player's choice, not the board: areas are worked out before a rebuilt board has its camera.
  const eyes=view=>firstPersonChosen()&&Boolean(view?.map?.pixel&&!view.map.pixel.authored&&!view.map.pixel.painted);
  const isWater=view=>(x,y,actor)=>Boolean(view.isWater?.(x,y,actor));

  /** An area shows as pixel loops or as its video, never both: the video wherever it is the better picture. */
  const pixelZone=zone=>{
    if(zone.actor||spellAnimationSuppressed(zone.rule))return false;
    // Through a character's eyes a flat clip cannot be shown, so every area stands as loops.
    // Webs have no loop that reads as web: their strands are painted on the floor instead.
    if(eyes(getView()))return !/web/.test(fxKey(zone.name));
    if(!ZONES.some(([pattern])=>pattern.test(fxKey(zone.name))))return false;
    return pixelReplaces(board(getView()))&&!zone.rule?.visual?.url&&!KEEP_CLIP_ZONES.has(fxKey(zone.name))||!zoneLoopVisual(zone)?.url;
  };

  function loops(view){
    const battle=view.battle,see=shows(view),key=sceneKey(view);
    const options={sceneKey:key,shows:actor=>visibleIds?visibleIds.has(actor.id):see(actor)};
    const marker=entry=>see(entry)&&entry.state!=='hidden'&&(!markerIds||markerIds.has(entry.id));
    // Areas follow the same sight as the zone clips they stand in for: a cloud does not hide itself.
    const area=shows({fogEnabled:view.fogEnabled,sight:view.zoneSight??view.sight});
    const ground=[...warningCues(battle,{sceneKey:key}).filter(cue=>area({x:Math.round(cue.at.x),y:Math.round(cue.at.y)})),
      ...zoneCues(battle,{sceneKey:key,shows:area,eyes:eyes(view),
        // Exactly the squares the zone clips would show, the near face of a cloud included.
        // A zone that light or daylight has put out, or another party's scenery, shows nothing.
        seen:zone=>!pixelZone(zone)||!lightingZoneActive(battle,view.map,zone)||zone.environment?.partyId&&zone.environment.partyId!==view.partyId?
          []:visibleZoneCells(zone,view)}),...treasureCues(battle,{sceneKey:key,shows:marker})];
    const over=[...auraCues(battle,options),
      ...promptCues(battle,{actor:battle.actors.find(actor=>actor.id===view.selected),floor:view.map.pixel,shows:see})];
    const scene=board(view);
    if(scene){
      scene.set(ground);
      world.setLoops(over);
    }else{
      // A flat board has no world to put them in: they lie over it, under the tokens' auras, with the weather.
      const level=pixelSettings().ambient,weather=weatherFor(key,battle);
      const air=weather&&level!=='off'?atmosphereCues({painted:true,cols:view.map.cols,rows:view.map.rows,props:[]},{weather,level:'low',shows:(x,y)=>area({x,y})}):[];
      world.setLoops([...over,...ground,...air.slice(0,8)]);
    }
    const arrived=scene&&scene!==heldScene;
    heldScene=scene;
    // A board that loaded after the zone clips were laid can now take them over.
    if(arrived)onBoard?.();
  }

  /** What changed since the last quiet moment, and the loops as they now stand. */
  function state(view=getView()){
    if(!view?.battle||!view.map)return;
    const battle=view.battle,key=sceneKey(view);
    if(before){
      const cues=changeCues(before,battle,{sceneKey:key,floor:view.map.pixel,shows:shows(view)});
      const wonNow=delveWon(battle,view.map);
      if(wonNow&&!won&&before.sceneKey===key){
        const party=battle.actors.filter(actor=>actor.side==='party'&&Number.isFinite(actor.x)).slice(0,6);
        party.forEach((actor,i)=>cues.push({id:UI.fireworks,at:{x:actor.x,y:actor.y},anchor:'head',delay:500+i*260}));
        if(party[0])cues.push({id:UI.quest,at:{x:party[0].x,y:party[0].y},anchor:'head',delay:300});
      }
      won=wonNow;
      if(cues.length)world.play(cues);
    }else won=delveWon(battle,view.map);
    before=snapshot(battle,{sceneKey:key});
    loops(view);
    if(!warmed&&battle.round){warmed=true;preload(COMBAT_SET);}
  }

  const stop=onPixelSettings(()=>{const view=getView();if(view?.battle)loops(view);});

  return {
    /** Whether pixel effects stand in for the clips here; for one event, unless it keeps its clip. */
    replaces:event=>pixelReplaces(board(getView()))&&!(event&&keepsClip(event,getView()?.battle)),
    /** Play what leads up to an event's numbers; answers with how long until the blow lands. */
    lead(event,{rate=1}={}){
      const view=getView();
      if(!view?.battle)return 0;
      let wait=0;
      // Several initiative rolls read as one event: each still glints.
      for(const entry of event.partyEvents??[event]){
        const replace=pixelReplaces(board(view))&&!keepsClip(entry,view.battle)&&chosenVisual(entry,view.battle)!=='none';
        const cues=eventCues(entry,view.battle,{replace,previous:previousBlow.get(entry.actor)===entry.id-1});
        if(entry.kind==='attack')previousBlow.set(entry.actor,entry.id);
        if(cues.length)wait=Math.max(wait,fight.play(cues,{rate}));
      }
      return Math.min(1400,wait);
    },
    /** A spell zone the pixel loops show, so its video loop can stay away. */
    coversZone:pixelZone,
    hits(event,impacts){
      const view=getView();
      // Without pixel effects only what the clips never showed is added: falls, deaths, recoveries.
      if(view?.battle)fight.play(hitCues(event,pixelReplaces(board(view))?impacts:[],view.battle));
    },
    moved(event){
      const view=getView();
      if(!view?.battle||event.visible===false)return;
      const see=shows(view),end=event.pushTo??event.path?.at(-1)??event;
      if(!Number.isFinite(end?.x)||event.side!=='party'&&!see(end))return;
      const cues=moveCues(event,view.battle,{isWater:isWater(view)});
      if(event.side==='party'&&/^(moved|jumped)/i.test(event.action??''))cues.push({id:UI.click,at:{x:end.x,y:end.y},anchor:'ground'});
      world.play(cues);
    },
    emote(actorId,emote){
      const view=getView(),entry=EMOTES.find(([name])=>name===emote);
      const actor=view?.battle?.actors.find(actor=>actor.id===actorId);
      if(!entry||!actor||!Number.isFinite(actor.x))return;
      if(visibleIds&&!visibleIds.has(actorId)&&!shows(view)(actor))return;
      world.play([{id:entry[2],at:{x:actor.x,y:actor.y,creatureSize:actor.size},anchor:'head',hold:2200}]);
    },
    /** Who and what the player can see now, so nothing is given away by an effect. */
    sight(actors,markers){visibleIds=actors??null;markerIds=markers??null;},
    state,
    refresh(){const view=getView();if(view?.battle)loops(view);},
    scope(next){
      if(next===scope)return;
      scope=next;before=null;warmed=false;previousBlow.clear();
    },
    place(){
      const view=getView();
      // A board that has just finished loading has a world to put the ground loops in.
      if(view?.battle&&board(view)!==heldScene)loops(view);
      fight.place();world.place();
    },
    reset(){
      fight.reset();world.reset();heldScene?.set([]);
      before=null;scope=null;heldScene=null;visibleIds=markerIds=null;previousBlow.clear();
    },
    get active(){return fight.active;},
    destroy(){stop();this.reset();},
  };
}
