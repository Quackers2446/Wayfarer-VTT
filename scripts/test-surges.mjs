// A restless floor: the squares that erupt are in the room, are never raised ground or doorways, and give a round's warning.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {endTurn,makeActor,newBattle,startInitiative} from '../dist/combat.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {delveMap,seedDelve,THEMES} from '../dist/delve.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';
import {scoreEnemyTile} from '../dist/enemy-ai-roles.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
// Raised above the room's own floor, or on a stair; the floor of a high room is still floor.
const raised=floor=>new Set((floor.platforms??[]).flatMap(platform=>platform.cells
  .filter(cell=>cell.way||cell.ft>(floor.rooms[platform.room]?.base??0)).map(({x,z})=>x+':'+z)));

for(const [key,theme] of Object.entries(THEMES)){
  let rooms=0,bosses=0;
  for(let seed=1;seed<=60;seed++){
    const floor=generateFloor({theme,seed,levels:[3,3,3,3]}),label=key+' '+seed,high=raised(floor);
    const doors=floor.doors.flatMap(door=>door.cells);
    for(const surge of floor.surges??[]){
      rooms++;
      assert.equal(surge.patches.length,3,label);
      const seen=new Set();
      for(const patch of surge.patches){
        assert.ok(patch.length>=3,label+': a patch worth the name');
        for(const cell of patch){
          const [x,z]=cell.split(':').map(Number);
          assert.ok(!seen.has(cell),label+': patches do not overlap');seen.add(cell);
          assert.equal(floor.area[z][x],surge.room,label+': inside its room');
          assert.notEqual(floor.grid[z][x],'#',label);
          assert.ok(!high.has(cell),label+': raised ground is safe');
          assert.ok(doors.every(door=>Math.max(Math.abs(door.x-x),Math.abs(door.z-z))>1),label+': doorways are safe');
        }
      }
      assert.match(floor.rooms[surge.room].text,/glow/,label+': the room says so');
    }
    if(floor.rooms.some(room=>room.type==='boss')&&floor.surges?.some(surge=>floor.rooms[surge.room].type==='boss'))bosses++;
  }
  assert.ok(rooms>20&&bosses>10,key+' has restless rooms and restless bosses: '+[rooms,bosses]);
}

// In a fight: the first patch glows, warns for a round, then goes off on whoever is still standing there.
for(const key of ['forge','underdark','keep']){
  const theme=THEMES[key];
  let seed=1;
  while(!generateFloor({theme,seed,levels:[3,3,3,3]}).surges?.length)seed++;
  const map=delveMap({plan:{id:'00000000-surge',seed,step:0,theme:key},levels:[3,3,3,3]});
  const battle=newBattle();
  const hero=name=>makeActor({id:name,name,side:'party',level:3,hp:200,maxHp:200,ac:30,x:1,y:1});
  battle.actors.push(hero('Aria'),hero('Brom'));
  await seedDelve(map,battle,monsters);
  const floor=map.pixel,surge=floor.surges[0],foe=battle.actors.find(actor=>actor.side==='hostile'&&actor.origin===floor.theme+'-room-'+surge.room);
  assert.ok(foe,'somebody is in the room');
  const [aria,brom]=battle.actors;
  const [fx,fz]=surge.patches[0][0].split(':').map(Number);
  // Aria stands where it will go off; Brom stands on the patch that goes last.
  Object.assign(aria,{x:fx,y:fz});
  const [bx,bz]=surge.patches[2][0].split(':').map(Number);
  Object.assign(brom,{x:bx,y:bz});
  Object.assign(foe,{x:fx,y:fz,hp:9999,maxHp:9999,ac:1,attacks:[],actions:[]});
  startInitiative(battle,()=>.5,null,map);
  assert.equal(battle.round,1);
  runEnemyTurns(battle,map,()=>.5);
  assert.equal(battle.hazardTelegraphs.length,1,'one patch glows');
  assert.deepEqual(battle.hazardTelegraphs[0].cells,surge.patches[0]);
  assert.equal(battle.hazardTelegraphs[0].resolveRound,2,'it goes off next round');
  // A creature with any sense would rather stand off the glowing squares.
  {
    const [x,y]=surge.patches[0][0].split(':').map(Number);
    const score=()=>scoreEnemyTile(battle,map,foe,{x,y,cost:0},[aria],[{name:'Stab',normalRange:0,reach:5,bonus:5}]);
    const lit=score(),saved=battle.hazardTelegraphs;
    battle.hazardTelegraphs=[];
    const plain=score();
    battle.hazardTelegraphs=saved;
    assert.ok(plain-lit>=10,key+': a glowing square counts against standing there');
  }
  const hp=aria.hp;
  for(let guard=0;battle.round<2&&guard<20;guard++){
    const turn=battle.actors.find(actor=>actor.id===battle.order[battle.turn]);
    if(turn.side==='party')endTurn(battle,()=>.5,turn);
    runEnemyTurns(battle,map,()=>.5);
  }
  assert.equal(battle.round,2);
  assert.ok(aria.hp<hp,key+': whoever stayed is hurt');
  if(key==='underdark')assert.ok(aria.conditions?.some(entry=>entry.name==='Poisoned'),'and poisoned by the spores');
  const eruption=battle.actionEvents.findLast(event=>event.kind==='hazard' && event.actor?.startsWith('surge:'));
  assert.ok(eruption?.impacts?.some(impact=>impact.actor===aria.id),'the active patch hit Aria');
  assert.ok(!eruption.impacts.some(impact=>impact.actor===brom.id),'the other patch is not hit yet');
  assert.ok(battle.hazardTelegraphs.every(entry=>entry.resolveRound===3),'the next patch glows');
  assert.deepEqual(battle.hazardTelegraphs[0].cells,surge.patches[1]);
}

// Moving around the room does not make them all pile on one hero: each picks someone different where it can.
{
  const theme=THEMES.keep;
  let seed=1,room;
  const crowded=floor=>{
    for(const [index] of floor.rooms.entries()){
      const here=floor.foes.filter(foe=>foe.room===index&&!foe.asleep&&!foe.dozing);
      if(here.length>=3&&floor.rooms[index].type!=='boss'){room=index;return true;}
    }
    return false;
  };
  while(!crowded(generateFloor({theme,seed,levels:[3,3,3,3]})))seed++;
  const map=delveMap({plan:{id:'00000000-spread',seed,step:0,theme:'keep'},levels:[3,3,3,3]});
  const battle=newBattle();
  const hero=name=>makeActor({id:name,name,side:'party',level:3,hp:300,maxHp:300,ac:12,x:1,y:1});
  battle.actors.push(hero('Aria'),hero('Brom'),hero('Cade'));
  await seedDelve(map,battle,monsters);
  const floor=map.pixel,foes=battle.actors.filter(actor=>actor.side==='hostile'&&actor.origin===floor.theme+'-room-'+room&&!actor.sleeper);
  const heroes=battle.actors.filter(actor=>actor.side==='party');
  const middle=foes[Math.floor(foes.length/2)];
  // Three heroes in a row beside the middle foe, all within reach of everyone.
  const spots=[[0,-1],[1,0],[0,1],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]].map(([dx,dz])=>({x:middle.x+dx,y:middle.y+dz}))
    .filter(spot=>floor.grid[spot.y]?.[spot.x]==='.'&&!foes.some(foe=>foe.x===spot.x&&foe.y===spot.y));
  heroes.forEach((actor,i)=>{Object.assign(actor,spots[i%spots.length],{ac:12,hp:300,maxHp:300});});
  for(const foe of foes)Object.assign(foe,{offGuard:false,hp:Math.max(foe.hp,20)});
  startInitiative(battle,()=>.5,null,map);
  for(let guard=0;battle.round<2&&guard<40;guard++){
    const turn=battle.actors.find(actor=>actor.id===battle.order[battle.turn]);
    if(turn.side==='party')endTurn(battle,()=>.5,turn);
    runEnemyTurns(battle,map,()=>.5);
  }
  const picked=new Set(foes.map(foe=>foe.enemyTarget?.id).filter(Boolean));
  assert.ok(foes.length>=3);
  assert.ok(picked.size>=2,'they split up: '+[...picked]);
}
console.log('test-surges: ok');
