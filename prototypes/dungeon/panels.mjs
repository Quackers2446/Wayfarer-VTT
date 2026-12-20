// The prototype's own controls, laid over the board: which floor or room, and when a floor is won.
import {readRoom} from '/dungeon-rooms.mjs';

const add=(parent,tag,className='',text='')=>{const element=document.createElement(tag);element.className=className;element.textContent=text;parent.append(element);return element;};
const go=changes=>{
  const url=new URL(location.href);
  for(const [name,value] of Object.entries(changes))value===null?url.searchParams.delete(name):url.searchParams.set(name,value);
  location.assign(url);
};
function select(parent,label,options,current,onChange){
  const wrap=add(parent,'label','',label+' '),list=add(wrap,'select');
  for(const [value,text] of options){const item=add(list,'option','',text);item.value=value;}
  list.value=current;list.addEventListener('change',()=>onChange(list.value));
  return list;
}

export function floorPanel({floor,step,difficulties,newSeed}){
  let won=false,banner=null,box=null;
  const bosses=floor.foes.filter(foe=>foe.leader).map(foe=>foe.nickname);
  const next=()=>go({seed:newSeed()});
  return {
    panel(frame){
      box=add(frame,'div','dungeon-panel');
      add(box,'strong','',floor.title);
      add(box,'span','',floor.rooms.length+' rooms · floor '+floor.seed);
      select(box,'Difficulty',difficulties.map(({step,name})=>[String(step),name]),String(step),value=>go({step:value,seed:floor.seed}));
      add(box,'button','game-button','New floor').addEventListener('click',next);
      // Top centre over the board, where it cannot be missed.
      banner=add(frame,'div','dungeon-panel dungeon-won');banner.hidden=!won;
      add(banner,'b','',(bosses[0]??'The master of this floor')+' has fallen.');
      add(banner,'span','','Gather what is left, then go on.');
      add(banner,'button','game-button','Next floor').addEventListener('click',next);
      return {remove(){box.remove();banner.remove();}};
    },
    // The floor is won when its last room is: stragglers elsewhere are only optional.
    watch(battle){
      // Make way for the turn order, which takes the top edge in a fight.
      box?.classList.toggle('fighting',Boolean(battle.round));
      const lord=floor.rooms.find(room=>room.type==='boss');
      const left=battle.actors.some(actor=>actor.side!=='party'&&actor.origin==='keep-room-'+lord.index&&!actor.dead&&actor.hp>0);
      won=!left;
      if(banner)banner.hidden=!won;
    },
  };
}

export function roomPanel({theme,choice}){
  const {room,shapes,turn,problems,typed}=choice;
  let box=null;
  return {
    panel(frame){
      box=add(frame,'div','dungeon-panel rooms');
      add(box,'strong','','Room preview');
      const own=typed&&!problems.length;
      select(box,'Room',[...(own?[['','Your room']]:[]),...theme.rooms.map(entry=>[entry.id,entry.name+' · '+entry.type])],own?'':room.id,
        value=>go({room:value,turn:null,grid:null}));
      const read=readRoom(room);
      add(box,'span','',read.cols+' × '+read.rows+' squares · '+read.doors.length+' doors');
      add(box,'button','game-button','Turn or mirror ('+(turn+1)+' of '+shapes.length+')').addEventListener('click',()=>go({turn:turn+1}));
      const details=add(box,'details');details.open=Boolean(typed);
      add(details,'summary','','Try your own');
      add(details,'small','','# wall · . floor · D door · f fire · p pillar · c cover · C chest · S shrine · s strong · m minion · b boss');
      const area=add(details,'textarea');area.rows=Math.min(18,read.rows+1);area.spellcheck=false;
      area.value=typed?typed.split('/').join('\n'):room.grid.join('\n');
      add(details,'button','game-button','Build it').addEventListener('click',()=>go({grid:area.value.trim().split('\n').map(line=>line.trim()).join('/'),turn:null}));
      for(const problem of problems)add(details,'p','',problem);
      return box;
    },
    watch(battle){box?.classList.toggle('fighting',Boolean(battle.round));},
  };
}
