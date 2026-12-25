// The Frozen Reach: an open floor, its events, and the gate they open.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {canDelveDeeper,delveMap,delveWon,seedDelve,THEMES} from '../dist/delve.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {useFixture,fixtureCard,kindle} from '../dist/delve-objects.mjs';
import {advanceQuest,questView} from '../dist/delve-quest.mjs';
import {toggleDoor} from '../dist/map-walls.mjs';
import {doorStructure} from '../dist/structures.mjs';
import {sceneRestStatus} from '../dist/rest-manager.mjs';
import {commitRoomState,roomBattle} from '../dist/room-state.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
const frost=THEMES.frost;
const SIDES=[[1,0],[-1,0],[0,1],[0,-1]];
const cellsOf=thing=>{const side=thing.size==='H'?3:thing.size==='L'?2:1,cells=[];for(let x=0;x<side;x++)for(let z=0;z<side;z++)cells.push([thing.x+x,thing.z+z]);return cells;};

/** Every square someone can walk to from the start. */
function walk(floor,{gate}){
  // A cabin door opens to anyone; only the Rime Gate keeps people out.
  const warded=new Set(floor.doors.find(door=>door.warded).cells.map(cell=>cell.x+','+cell.z));
  const solid=(x,z)=>{const mark=floor.grid[z]?.[x]??'#';return '#~pf'.includes(mark)||mark==='D'&&!gate&&warded.has(x+','+z);};
  const seen=new Set([floor.start[0].join(',')]),queue=[floor.start[0]];
  for(const [x,z] of queue)for(const [dx,dz] of SIDES){
    const next=[x+dx,z+dz],key=next.join(',');
    if(!seen.has(key)&&!solid(...next)){seen.add(key);queue.push(next);}
  }
  return seen;
}
const beside=(reached,{x,z})=>SIDES.some(([dx,dz])=>reached.has((x+dx)+','+(z+dz)));

const types=new Set();
const facings=new Set(),sizes=new Set();
for(let seed=1;seed<=250;seed++){
  const level=1+seed%9,floor=generateFloor({theme:frost,seed,levels:Array(4).fill(level),step:seed%5-2});
  const say='seed '+seed+': ';
  assert.equal(floor.quest.goals.length,5,say+'five places to find');
  assert.ok(floor.quest.need<floor.quest.goals.length,say+'there is a choice');
  floor.quest.goals.forEach(goal=>types.add(goal.type));
  for(const goal of floor.quest.goals.filter(goal=>goal.type==='beacons'))
    assert.equal(floor.props.filter(prop=>prop.kind==='brazier'&&prop.room===goal.room).length,3,say+'all three fires belong to their place');
  assert.ok(floor.start.length>=4,say+'room for the party');
  assert.ok(floor.foes.some(foe=>foe.leader),say+'there is a lord');
  const shut=walk(floor,{gate:false}),open=walk(floor,{gate:true});
  const lair=floor.rooms.find(room=>room.type==='boss').index;
  for(const foe of floor.foes){
    for(const [x,z] of cellsOf(foe))assert.ok(!'#~pf'.includes(floor.grid[z][x]),say+foe.name+' stands on open ground');
    const from=foe.room===lair?open:shut;
    assert.ok(cellsOf(foe).some(([x,z])=>from.has(x+','+z)),say+foe.name+' can be walked to');
    if(foe.room===lair)assert.ok(!cellsOf(foe).some(([x,z])=>shut.has(x+','+z)),say+'the gate shuts '+foe.name+' away');
  }
  for(const thing of [...floor.fixtures,...floor.chests.filter(chest=>!chest.boss)])assert.ok(beside(shut,thing),say+(thing.kind??thing.id)+' can be reached');
  for(const prop of floor.props.filter(prop=>prop.kind==='brazier'))assert.ok(beside(shut,prop),say+'the signal fires can be reached');
  const boss=floor.chests.find(chest=>chest.boss);
  assert.ok(beside(open,boss)&&!beside(shut,boss),say+'the lord’s chest is behind the gate');
  const taken=new Set();
  for(const foe of floor.foes)for(const [x,z] of cellsOf(foe)){assert.ok(!taken.has(x+','+z),say+'no two share a square');taken.add(x+','+z);}

  // Under the open sky, with cabins and caves to go into.
  assert.equal(floor.outdoors,true,say+'there is no roof over the country');
  const cabins=floor.shelters.filter(shelter=>shelter.kind==='cabin'),caves=floor.shelters.filter(shelter=>shelter.kind==='cave');
  assert.ok(cabins.length>=2&&caves.length>=2,say+'there are cabins and caves');
  // No two cabins alike: each its own size, with its door in another wall.
  const shape=cabin=>[0,1].map(axis=>new Set(cabin.inside.map(cell=>cell[axis])).size).join('x');
  assert.equal(new Set(cabins.map(shape)).size,cabins.length,say+'no two cabins are the same shape');
  assert.equal(new Set(cabins.map(cabin=>cabin.facing)).size,cabins.length,say+'no two cabins face the same way');
  for(const cabin of cabins){
    const door=floor.doors.find(door=>door.id==='cabin-'+cabin.room),[x,z]=[door.cell.x,door.cell.z];
    assert.equal(door.side,cabin.facing,say+'the door is in the wall the cabin faces');
    const [dx,dz]={east:[1,0],south:[0,1],west:[-1,0],north:[0,-1]}[cabin.facing];
    assert.notEqual(floor.grid[z+dz][x+dx],'#',say+'there is room to step out of the door');
    facings.add(cabin.facing);sizes.add(shape(cabin));
  }
  for(const shelter of floor.shelters){
    const within=new Set(shelter.inside.map(cell=>cell.join(','))),name=say+floor.rooms[shelter.room].name+': ';
    for(const [x,z] of shelter.walls)assert.equal(floor.grid[z][x],'#',name+'its walls are whole');
    for(const [x,z] of shelter.inside)assert.notEqual(floor.grid[z][x],'#',name+'nothing fills it');
    assert.ok(shelter.inside.some(cell=>shut.has(cell.join(','))),name+'it can be walked into');
    for(const thing of [...floor.props,...floor.chests].filter(thing=>thing.room===shelter.room))
      assert.ok(within.has(thing.x+','+thing.z),name+(thing.kind??thing.id)+' is indoors');
    for(const foe of floor.foes.filter(foe=>foe.room===shelter.room))
      assert.ok(cellsOf(foe).every(cell=>within.has(cell.join(','))),name+foe.name+' is indoors');
    const door=floor.doors.find(door=>door.id==='cabin-'+shelter.room);
    assert.equal(Boolean(door),shelter.kind==='cabin',name+'cabins have doors, caves have mouths');
    if(!door)continue;
    // The door is the only way in.
    const sealed={...floor,doors:[{warded:true,cells:door.cells}]};
    assert.ok(!shelter.inside.some(cell=>walk(sealed,{gate:false}).has(cell.join(','))),name+'no other way in');
  }
}
assert.equal(types.size,6,'every event turns up');
assert.equal(facings.size,4,'doors face every way');
assert.ok(sizes.size>=6,'cabins come in many sizes');

// Play one through. Find a seed for each way of earning a shard.
const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:30,maxHp:30,ac:15,x:9,y:12,...extra});
const played=new Set();
for(let seed=1;seed<=60&&played.size<6;seed++){
  const map=delveMap({plan:{id:'frosttest-'+seed,seed,step:0,theme:'frost'},levels:[3,3]}),floor=map.pixel;
  const battle=newBattle();
  battle.actors.push(hero('Aria'),hero('Brom'));
  await seedDelve(map,battle,monsters);
  const [aria]=battle.actors;
  const stand=({x,z})=>{
    const [dx,dz]=SIDES.find(([dx,dz])=>!'#~pfD'.includes(floor.grid[z+dz]?.[x+dx]??'#'));
    Object.assign(aria,{x:x+dx,y:z+dz,hp:30});
  };
  const slay=list=>{for(const foe of list){const actor=battle.actors.find(actor=>actor.id===floor.id+':'+foe.id);Object.assign(actor,{hp:0,dead:true});}};
  const gate=battle.wallData.doors.find(door=>door.id==='gate');
  assert.equal(gate.state,'locked');
  assert.equal(toggleDoor(battle.wallData,'gate').state,'locked','a hand cannot open it');
  assert.equal(doorStructure(battle,map,gate),null,'nor can a weapon');
  assert.equal(advanceQuest(battle,map),false,'nothing is done yet');
  assert.equal(sceneRestStatus(battle,map,aria).safe,true,'the camp is safe to rest at');

  const guide=floor.fixtures.find(entry=>entry.kind==='guide');
  stand(guide);
  const card=fixtureCard(battle,map,aria);
  assert.equal(card.actions.length,5,'the scout names all five');
  useFixture(battle,map,aria,guide.id,floor.quest.goals[0].id,()=>.5);
  assert.match(battle.delveNews.at(-1).text,/lies to the/);

  let done=0;
  for(const goal of floor.quest.goals){
    if(goal.type==='den')slay(floor.foes.filter(foe=>foe.room===goal.room));
    else if(goal.type==='caravan'){const cage=floor.fixtures.find(entry=>entry.id===goal.fixture);stand(cage);useFixture(battle,map,aria,cage.id,'free');}
    else if(goal.type==='beacons')for(const prop of floor.props.filter(prop=>prop.kind==='brazier'&&prop.room===goal.room)){stand(prop);kindle(battle,map,aria,{x:prop.x,y:prop.z});}
    else if(goal.type==='watch'){
      const lock=floor.fixtures.find(entry=>entry.kind==='hoard'&&entry.room===goal.room);
      assert.ok(lock,'the camp has its strongbox');
      stand(lock);useFixture(battle,map,aria,lock.id,'force',()=>.99);
    }else if(goal.type==='colossus'){
      const statue=floor.fixtures.find(entry=>entry.id===goal.fixture);
      // Every roll a 1: the ice still gives way on the third try.
      for(const way of ['athletics','religion','arcana']){stand(statue);useFixture(battle,map,aria,statue.id,way,()=>0);}
      assert.ok(battle.delveFixtures[statue.id].won);
    }else{
      const relic=floor.fixtures.find(entry=>entry.id===goal.fixture);stand(relic);
      useFixture(battle,map,aria,relic.id,'take',()=>.99);
    }
    advanceQuest(battle,map);
    done++;played.add(goal.type);
    assert.equal(battle.delveQuest.done.length,done,goal.type+' counts, once');
    assert.equal(advanceQuest(battle,map),false,'and only once');
    const view=questView(battle,map,aria);
    assert.equal(view.have,Math.min(done,3));
    assert.equal(view.open,done>=3);
    assert.equal(gate.state,done>=3?'open':'locked','the gate answers to three');
    if(done>=3)assert.deepEqual(view.leads.map(lead=>lead.id),['lair']);
  }
  assert.ok(!delveWon(battle,map));
  // Shards are saved with the floor they were won on.
  const saved=commitRoomState(null,map,battle);
  assert.deepEqual(roomBattle(saved,map.key).delveQuest,battle.delveQuest,'the shards survive a reload');
  slay(floor.foes.filter(foe=>foe.leader));
  assert.ok(delveWon(battle,map),'the lord’s fall wins it');
  assert.equal(canDelveDeeper(battle,map),false,'there is nothing below');
}
assert.equal(played.size,5+1,'each kind of event was played');
console.log('test-delve-frost: ok');
