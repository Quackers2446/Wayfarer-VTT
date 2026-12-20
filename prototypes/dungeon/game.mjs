// Opens the real game on a generated floor, or on one room for looking at: same rules, HUD and
// monster turns, drawn as pixel isometric.
//   ?seed=&step=          a floor of the Count's Keep, difficulty -2 to +2
//   ?rooms&room=&turn=    one room on its own; &grid=rows/joined/by/slashes tries your own
import {generateFloor,roomFloor,floorTerrain,floorWalls,DIFFICULTIES} from '/dungeon-generator.mjs';
import {checkRoom,variants} from '/dungeon-rooms.mjs';
import {keep} from '/dungeon-rooms-keep.mjs';
import {registerBoardView} from '/board-views.mjs';
import {chestMarkers} from '/delve-loot.mjs';
import {partyActor,creatureActor} from '/encounters.mjs';
import {loadRules} from '/rules-library.mjs';
import {loadCharacterRules} from '/character-rules.mjs';
import {partyRecords} from '../party.mjs';
import {floorPanel,roomPanel} from './panels.mjs';

const note=text=>{const line=document.querySelector('.boot-loading .map-loading-copy span');if(line)line.textContent=text;};
const params=new URLSearchParams(location.search),preview=params.has('rooms');
const newSeed=()=>1+Math.floor(Math.random()*999999);

/** The room to look at: a shipped one, or typed-in rows, turned as asked. */
function chosenRoom(){
  const typed=params.get('grid')?.split('/');
  const base=keep.rooms.find(room=>room.id===params.get('room'))??keep.rooms.find(room=>room.id==='keep-chapel');
  let room=base,problems=[];
  if(typed){
    // What it holds says what kind of room it is.
    const has=mark=>typed.some(line=>line.includes(mark));
    const type=has('b')?'boss':has('s')||has('m')?'fight':has('C')?'chest':has('S')?'shrine':'entrance';
    room={id:'your-room',name:'Your room',theme:'keep',type,size:'boss',text:'A room of your own.',grid:typed};
    problems=checkRoom(room);
    if(problems.length)return {room:base,shapes:variants(base),turn:0,problems,typed:params.get('grid')};
  }
  const shapes=variants(room),turn=Math.abs(Number(params.get('turn'))||0)%shapes.length;
  return {room:shapes[turn],shapes,turn,problems,typed:typed?params.get('grid'):''};
}

async function main(){
  note('Lighting the lamps…');
  // Heroes are made before the app starts, so load what it would have: spells and class rules.
  await Promise.all([loadRules(),loadCharacterRules()]);
  const records=(await partyRecords()).slice(0,4);
  const levels=records.map(record=>Number(record.level)||1);

  let floor,panel,choice=null;
  if(preview){
    choice=chosenRoom();
    floor=roomFloor({theme:keep,room:choice.room});
    panel=roomPanel({theme:keep,choice});
  }else{
    let seed=Math.floor(Number(params.get('seed')));
    const step=Math.max(-2,Math.min(2,Math.round(Number(params.get('step'))||0)));
    if(!(seed>0)){
      seed=newSeed();
      const url=new URL(location.href);url.searchParams.set('seed',seed);history.replaceState(null,'',url);
    }
    floor=generateFloor({theme:keep,seed,levels,step});
    panel=floorPanel({floor,step,difficulties:DIFFICULTIES,newSeed});
  }

  const scene=await import('/pixel/scene.mjs'),{createBoard}=await import('/pixel/board.mjs');
  await scene.build(floor);

  const heroes=records.slice(0,floor.start.length).map((record,i)=>{
    const [x,y]=floor.start[i];
    return Object.assign(partyActor(record),{x,y,classHint:record.characterClass});
  });
  const {monsters}=await (await fetch('/rest-encounters.json')).json();
  const foes=await Promise.all(floor.foes.map(async({id,name,nickname,room,x,z})=>Object.assign(
    await creatureActor({name,source:'MM',nickname,side:'hostile',data:monsters[name.toLowerCase()+'|mm']}),
    // Those who share a room wake together. Ids come from the floor, so a rebuilt board names them alike.
    {id:floor.id+':'+(id??nickname),x,y:z,origin:'keep-room-'+room})));

  const CELL=scene.CELL,{cols,rows}=floor,wallData=floorWalls(floor);
  const floorRows={};
  floor.grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
    if(mark==='#')return;
    const spans=floorRows[z]??=[];
    if(spans.at(-1)?.[1]===x-1)spans.at(-1)[1]=x;else spans.push([x,x]);
  }));
  const key=floor.id;
  const map={
    // "training" is the game's built-in module: nothing to download, nothing auto-populated.
    module:'training',key,id:key,title:floor.title,
    width:cols*CELL,height:rows*CELL,size:CELL,cols,rows,offsetX:0,offsetY:0,cellWidth:CELL,cellHeight:CELL,floorRows,wallData,
    regions:floor.rooms.map(room=>({id:'room-'+room.index,entry:{name:room.name,entries:[{type:'insetReadaloud',entries:[room.text]}]},
      points:[[room.x*CELL,room.z*CELL],[(room.x+room.w)*CELL,room.z*CELL],[(room.x+room.w)*CELL,(room.z+room.d)*CELL],[room.x*CELL,(room.z+room.d)*CELL]]})),
  };
  const markers=chestMarkers(floor,heroes);

  registerBoardView(key,{
    opening:true,map,createCamera:createBoard(floor,panel),
    setup:battle=>Object.assign(battle,{
      actors:structuredClone([...heroes,...foes]),terrain:floorTerrain(floor),markers:structuredClone(markers),worldLootVersion:1,
      wallData:structuredClone(wallData),wallRevision:1,
      sceneReady:true,fogEnabled:!preview,fogDefaultApplied:true,
    }),
  });
  // Every load is a fresh run: a floor left half-cleared would carry its party into the next.
  localStorage.removeItem('wayfarer-preview-room-v2');
  if(!location.hash||location.hash==='#')history.replaceState(null,'',location.pathname+location.search+'#game');
  await import(document.querySelector('meta[name=app-entry]').content);
}

main().catch(error=>{note(error.message+' — is dist/assets/pixel in place?');console.error(error);});
