// The quiet loops of a place. Kept to what has a reason and is not already drawn by the board itself:
// a tavern's lit hearth, embers over a brazier, spilt coals, steam from a floor vent, a shrine that can be used,
// lava, the way out, and chosen weather.
// Pure: a floor in, cues out. Cells are the floor's own squares; `lift` is how high in squares.
import * as M from './pvfx-map.mjs';
import {effectInfo} from './pvfx.mjs';

const MAX_AIR=36,SHRINE=/shrine|altar|idol/;
const seeded=(x,z)=>Math.abs(Math.imul(x*73856093^z*19349663,2654435761))>>>8;

/**
 * `shows(x, z)` says whether a square has been seen. `state` is the battle (what is lit, kicked or broken).
 * `level` is 'off' or anything else; `weather` a key of WEATHER for painted maps.
 */
export function atmosphereCues(floor,{state={},shows=()=>true,level='on',weather,won=false}={}){
  if(!floor||level==='off')return [];
  const cues=[];
  const add=list=>{for(const cue of list)if(shows(Math.floor(cue.at.x+.5),Math.floor(cue.at.y+.5)))cues.push(cue);};
  const broken=(x,z)=>state.broken?.[x+':'+z];
  const shrine=({x,z})=>{
    const variants=['','@spirit','@solar'];
    add([{id:'ambient/magic-motes'+variants[seeded(x,z)%variants.length],at:{x,y:z},key:'shrine:'+x+','+z,lift:.7,phase:seeded(x,z)%1500}]);
  };

  for(const prop of floor.props??[]){
    const {kind,x,z}=prop;
    if(broken(x,z))continue;
    const key=x+':'+z;
    if(kind==='brazier'){
      if(state.kicked?.[key])add([{id:'fire/ground-flames',at:{x,y:z},key:'spilt:'+key},{id:'smoke/oil-smoke',at:{x,y:z},key:'smoke:'+key,lift:.3,alpha:.7}]);
      else if(!prop.cold||state.lit?.[key])add([{id:'ambient/rising-embers',at:{x,y:z},key:'embers:'+key,lift:.6,phase:seeded(x,z)%1500}]);
    }
    else if(kind==='vent')add([{id:'smoke/steam-vent',at:{x,y:z},key:'vent:'+key,phase:seeded(x,z)%1500}]);
    else if(kind==='hearth'&&floor.style==='tavern'&&prop.lit)add([{id:'fire/campfire',at:{x,y:z},key:'hearth',lift:.1}]);
    else if(SHRINE.test(kind))shrine(prop);
  }
  for(const fixture of floor.fixtures??[])if(SHRINE.test(fixture.kind))shrine(fixture);
  // Lava.
  let pools=0;
  if(floor.theme==='forge')floor.grid?.forEach((line,z)=>[...line].forEach((mark,x)=>{
    if(mark!=='~'||pools>=8||seeded(x,z)%3)return;
    pools++;add([{id:'ambient/lava-bubbles',at:{x,y:z},key:'pool:'+x+','+z,phase:seeded(x,z)%1500}]);
  }));

  // The way out, once the lord has fallen.
  if(won&&floor.start?.[0]){
    const [x,z]=floor.start[0];
    add([{id:'ambient/portal-idle',at:{x,y:z},key:'exit'},{id:'ui/waypoint-beacon',at:{x,y:z},key:'exit:beacon',lift:.6}]);
  }

  const sky=weather&&M.WEATHER[weather]?.[1];
  if(sky&&effectInfo(sky)){
    // Laid across the whole floor, a tile at a time, out of step with each other.
    const info=effectInfo(sky),step=Math.max(3,Math.round(info.w/24*1.6));
    const wide=weather==='falls'||weather==='sun'?step*3:step;
    let n=0;
    for(let z=Math.floor(wide/2);z<(floor.rows??0)&&n<24;z+=wide)for(let x=Math.floor(wide/2);x<(floor.cols??0)&&n<24;x+=wide){
      // Nothing falls on ground nobody has seen.
      if(!shows(x,z))continue;
      cues.push({id:sky,at:{x,y:z},key:'sky:'+x+','+z,lift:1.2,phase:(n++*370)%2400,alpha:.7,scale:1.6,sky:true});
    }
  }
  return [...cues.filter(cue=>!cue.sky).slice(0,MAX_AIR),...cues.filter(cue=>cue.sky)];
}
