// The living floor: ways round, a barred shortcut, monsters caught at something, a prisoner, and columns to push over.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {engageEnemy} from '../dist/exploration.mjs';
import {barredAgainst,doorInteractPrompt,toggleDoor} from '../dist/map-walls.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {delveMap,seedDelve,THEMES} from '../dist/delve.mjs';
import {BREAKABLE,fixtureCard,smash,useFixture} from '../dist/delve-objects.mjs';
import {passivePerception} from '../dist/surprise.mjs';
import {tellDelveRoom} from '../dist/delve-scenes.mjs';
import {discoverStory} from '../dist/adventure-story.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
const hero=name=>makeActor({id:name,name,side:'party',level:3,hp:60,maxHp:60,ac:15,x:1,y:1});
const near=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));

for(const [key,theme] of Object.entries(THEMES)){
  let captives=0,columns=0,dozers=0,fights=0,repeats=0;
  const species=new Set(),bosses=new Set();
  for(let seed=1;seed<=120;seed++){
    const floor=generateFloor({theme,seed,levels:[3,3,3,3]}),label=key+' '+seed;
    const rosters=new Set();
    for(const foe of floor.foes){
      species.add(foe.name);
      if(foe.leader)bosses.add(foe.name);
    }
    for(const fight of floor.fights){
      const roster=[...new Set(floor.foes.filter(foe=>foe.room===fight.room).map(foe=>foe.name))].sort().join(',');
      if(rosters.has(roster))repeats++;
      rosters.add(roster);
      fights++;
    }
    const loops=floor.doors.filter(door=>door.loop);
    // An open floor has no doors to loop through; its trails cross instead.
    if(!theme.open){
      assert.ok(loops.length>=1&&loops.length<=2,label+': there is a way round');
      assert.ok(loops.filter(door=>door.barred).length<=1&&!loops[0].barred,label+': the first way round stands open');
    }
    assert.ok(floor.landmark&&floor.grid[floor.landmark.z][floor.landmark.x]==='#',label+': the landmark stands in rock');
    for(const [room,line] of Object.entries(floor.scenes)){
      assert.ok(line&&['fight','elite'].includes(floor.rooms[room].type),label);
      assert.ok(floor.foes.filter(foe=>foe.room===+room).every(foe=>foe.offGuard||foe.dozing),label+': they are busy');
    }
    const held=floor.fixtures.filter(fixture=>fixture.kind==='captive');
    assert.ok(held.length<=1,label);captives+=held.length;
    for(const fixture of held)assert.ok(floor.props.some(prop=>['cage','cocoon'].includes(prop.kind)&&prop.x===fixture.x&&prop.z===fixture.z),label);
    for(const column of floor.props.filter(prop=>BREAKABLE[prop.kind]?.topple)){
      columns++;
      assert.ok(floor.foes.some(foe=>foe.room===column.room&&near(foe,column)<=3),label+': somebody is under it');
    }
    dozers+=floor.foes.filter(foe=>foe.dozing).length;
    for(const foe of floor.foes)assert.ok(floor.foes.every(other=>other===foe||other.x!==foe.x||other.z!==foe.z),label);
  }
  assert.ok(captives&&columns&&dozers,key+' has prisoners, columns and dozers: '+[captives,columns,dozers]);
  assert.ok(species.size>=12 && bosses.size>=2,key+' varies regular creatures and bosses at the same level');
  assert.ok(repeats<fights*.1,key+' rarely repeats the same monster mix within a floor');
}

/** The first seed whose floor will do, opened as a game holds it. */
async function opened(theme,wants){
  let seed=1;
  while(!wants(generateFloor({theme:THEMES[theme],seed,levels:[3,3,3,3]})))seed++;
  const map=delveMap({plan:{id:'00000000-scene',seed,step:0,theme},levels:[3,3,3,3]});
  const battle=newBattle();
  battle.actors.push(hero('Aria'),hero('Brom'));
  await seedDelve(map,battle,monsters);
  return {map,battle,aria:battle.actors[0],floor:map.pixel};
}
const foeIn=(battle,floor,room)=>battle.actors.find(actor=>actor.side==='hostile'&&actor.origin===floor.theme+'-room-'+room&&!actor.sleeper);

// Caught at it: less watchful and slower off the mark, and the party is told what it walked in on.
{
  const {map,battle,aria,floor}=await opened('keep',floor=>Object.keys(floor.scenes).length>0);
  assert.equal(battle.delveNews.length,1,'who built the place, and what to steer by');
  const room=+Object.keys(floor.scenes)[0],foe=foeIn(battle,floor,room);
  assert.equal(passivePerception(foe),passivePerception({...foe,offGuard:false})-5);
  Object.assign(aria,{x:foe.x-1,y:foe.y});
  assert.ok(engageEnemy(battle,map,aria,foe,false,()=>.5));
  assert.ok(!foe.offGuard,'the fight wakes them up');
  assert.equal(battle.delveNews.at(-1).text,floor.scenes[room]);
}

{
  const {map,battle,aria,floor}=await opened('keep',floor=>Object.keys(floor.scenes).some(room=>floor.doors.some(door=>door.room===Number(room))));
  const room=Number(Object.keys(floor.scenes).find(room=>floor.doors.some(door=>door.room===Number(room))));
  const foe=foeIn(battle,floor,room);
  const threshold=floor.doors.find(door=>door.room===room).cells[0];
  Object.assign(aria,{x:threshold.x,y:threshold.z});
  assert.equal(discoverStory(battle,map,aria),null,'The threshold does not reveal the room');
  assert.ok(engageEnemy(battle,map,aria,foe,false,()=>.5));
  assert.equal(battle.delveNews.length,1,'Combat can start at the door without the room narration');
  Object.assign(aria,{x:foe.x,y:foe.y});
  assert.equal(discoverStory(battle,map,aria).name,floor.rooms[room].name);
  tellDelveRoom(battle,map,aria);
  tellDelveRoom(battle,map,aria);
  assert.equal(battle.delveNews.length,2,'Entering plays the narration exactly once');
}

// A barred shortcut lifts only from its own side; the lever works draw it too.
{
  const {battle}=await opened('forge',floor=>floor.doors.some(door=>door.barred));
  const door=battle.wallData.doors.find(door=>door.bar),[dx,dy]={north:[0,1],south:[0,-1],west:[1,0],east:[-1,0]}[door.bar];
  const inside={x:door.x1+(dx<0?-1:0),y:door.y1+(dy<0?-1:0)},outside={x:inside.x-dx,y:inside.y-dy};
  assert.equal(door.state,'locked');
  assert.ok(barredAgainst(door,outside),'barred from the passage');
  assert.ok(!barredAgainst(door,inside),'lifted from the room');
  assert.match(doorInteractPrompt(door),/Unbar/);
  assert.equal(toggleDoor(battle.wallData,door.id).state,'open');
  assert.ok(!barredAgainst(door,outside));
}
{
  const {map,battle,aria,floor}=await opened('keep',floor=>floor.doors.some(door=>door.barred)&&floor.puzzles.length);
  const {room,type,weights,target}=floor.puzzles[0];
  const values=type==='balance' ? weights.map(weight=>Number(weights.reduce((a,b)=>a+b,0)-weight!==target)) : target.slice();
  battle.delveFixtures={...battle.delveFixtures,['puzzle-'+room]:{values}};
  const control=floor.fixtures.find(fixture=>fixture.room===room&&fixture.kind==='lever');
  Object.assign(aria,{x:control.x,y:control.z});
  useFixture(battle,map,aria,control.id,'verify');
  assert.ok(battle.wallData.doors.every(door=>!door.bar),'the bar has dropped');
}

// The rescuer keeps the potion. Another party member can ask for the captive’s help after a reload.
{
  const {map,battle,aria,floor}=await opened('underdark',floor=>floor.fixtures.some(fixture=>fixture.kind==='captive'));
  const captive=floor.fixtures.find(fixture=>fixture.kind==='captive');
  Object.assign(aria,{x:captive.x,y:captive.z});
  assert.equal(fixtureCard(battle,map,aria).actions[0].label,'Cut them loose');
  assert.throws(()=>useFixture(battle,map,aria,captive.id,'ask-scout'),/nothing to say/);
  useFixture(battle,map,aria,captive.id,'free');
  assert.equal(aria.items.find(item=>item.name==='Potion of Healing').delveLoot,battle.story.delveRun.id);
  assert.equal(fixtureCard(battle,map,aria).title,'Tavi');
  assert.match(fixtureCard(battle,map,aria).text,/guide mushroom pickers/);
  assert.throws(()=>useFixture(battle,map,aria,captive.id,'free'),/already free/);
  const saved=JSON.parse(JSON.stringify(battle)),partner=saved.actors.find(actor=>actor.id==='Brom');
  Object.assign(partner,{x:captive.x,y:captive.z});
  assert.equal(fixtureCard(saved,map,partner).actions.length,2);
  useFixture(saved,map,partner,captive.id,'ask-scout');
  assert.match(saved.delveNews.at(-1).text,/I saw .+ guard.* in .+, to the (north|east|south|west) of here/);
  assert.equal(saved.delveFixtures[captive.id].freed,true);
  assert.equal(saved.delveFixtures[captive.id].awaitingThanks,undefined);
  assert.throws(()=>useFixture(saved,map,partner,captive.id,'ask-aid'),/nothing to say/);
  assert.equal(partner.tempHp??0,0);
  assert.equal(saved.actors.find(actor=>actor.id==='Aria').items.filter(item=>item.name==='Potion of Healing').length,1);
}

// The aid branch has a distinct outcome and previously freed prisoners cannot give it again.
{
  const {map,battle,aria,floor}=await opened('forge',floor=>floor.fixtures.some(fixture=>fixture.kind==='captive'));
  const captive=floor.fixtures.find(fixture=>fixture.kind==='captive');
  Object.assign(aria,{x:captive.x,y:captive.z,tempHp:2});
  useFixture(battle,map,aria,captive.id,'free');
  assert.equal(fixtureCard(battle,map,aria).title,'Orin');
  useFixture(battle,map,aria,captive.id,'ask-aid');
  assert.equal(aria.tempHp,4);
  assert.match(battle.delveNews.at(-1).text,/Orin heads for the way out/);
  assert.deepEqual(battle.delveFixtures[captive.id],{freed:true});
  assert.throws(()=>useFixture(battle,map,aria,captive.id,'ask-scout'),/nothing to say/);
}

// Push a column over, away from yourself, onto whoever is beyond it.
{
  const clear=(floor,x,z)=>floor.grid[z]?.[x]==='.';
  let push=null;
  const {map,battle,aria,floor}=await opened('keep',floor=>{
    for(const column of floor.props.filter(prop=>prop.kind==='column'))for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])
      if(clear(floor,column.x-dx,column.z-dz)&&clear(floor,column.x+dx,column.z+dz)&&!floor.foes.some(foe=>foe.x===column.x-dx&&foe.z===column.z-dz)){push={column,dx,dz};return true;}
    return false;
  });
  const {column,dx,dz}=push;
  const foe=makeActor({id:'falling-column-target',name:'Guard',side:'hostile',x:column.x+dx,y:column.z+dz,
    sceneKey:map.key,hp:40,maxHp:40});
  battle.actors.push(foe);
  Object.assign(aria,{x:column.x-dx,y:column.z-dz});
  const result=smash(battle,map,aria,{x:column.x,y:column.z},null,()=>0);
  assert.ok(result.hurt.includes(foe.id)&&!result.hurt.includes(aria.id));
  assert.ok(foe.hp<40&&foe.prone,'crushed and knocked flat');
  assert.deepEqual(battle.broken[column.x+':'+column.z].fall,[dx,dz]);
  assert.equal(battle.terrain[(column.x+dx)+':'+(column.z+dz)],'difficult','rubble where it fell');
}
console.log('test-delve-scenes: ok');
