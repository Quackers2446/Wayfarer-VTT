// When nerve breaks: those who speak Common plead and bargain; the rest gabble or screech, and run for another room.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {approachPath,canStand,endTurn,makeActor,newBattle,startInitiative} from '../dist/combat.mjs';
import {delveMap,seedDelve} from '../dist/delve.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';
import {applyMoraleOutcome,checkMorale,raiseAlarm} from '../dist/enemy-ai-roles.mjs';
import {fleeingCry,noiseOf,pleaOf,purseOf,speechOf} from '../dist/monster-speech.mjs';
import {regionAt,regionCells} from '../dist/encounters.mjs';
import {putToSleep,slumbers} from '../dist/sleepers.mjs';
import {cellCenter} from '../dist/map-grid.mjs';
import {actorCells} from '../dist/actor-space.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';

const kind=(name,type)=>speechOf({name,creatureType:type}).kind;
assert.equal(kind('Goblin','humanoid'),'common');
assert.equal(kind('Bandit Captain','humanoid'),'common');
assert.equal(kind('Hobgoblin 2','humanoid'),'common');
assert.equal(kind('Imp','fiend'),'common');
assert.equal(kind('Ghoul','undead'),'common');
assert.equal(kind('Green Hag','fey'),'common');
assert.equal(kind('Custom thing',undefined),'common','an untyped custom creature is somebody’s NPC');
assert.deepEqual(speechOf({name:'Gnoll',creatureType:'humanoid'}),{kind:'tongue',tongue:'Gnoll'});
assert.equal(speechOf({name:'Lizardfolk',creatureType:'humanoid'}).tongue,'Draconic');
assert.equal(speechOf({name:'Troll',creatureType:'giant'}).tongue,'Giant');
assert.equal(kind('Giant Spider','beast'),'beast','"giant" in the name does not make it a giant');
assert.equal(kind('Winter Wolf','monstrosity'),'beast');
assert.equal(kind('Skeleton','undead'),'beast','the dead that never spoke only rattle');
assert.equal(kind('Frost Giant Skeleton','undead'),'beast');
assert.equal(kind('Hell Hound','fiend'),'beast');
assert.equal(kind('Gray Ooze','ooze'),'beast');

// What they say.
const walk=values=>{const queue=[...values];return ()=>queue.length?queue.shift():.5;};
assert.match(fleeingCry({name:'Gnoll 1',creatureType:'humanoid'},()=>.1),/Gnoll 1 yammers “[^”]+” in Gnoll — none of it is a word you know — and bolts for another room/);
assert.match(fleeingCry({name:'Giant Spider',creatureType:'beast'},()=>.1),/Giant Spider chitters and hisses and bolts for another room/);
assert.match(fleeingCry({name:'Hook Horror',creatureType:'monstrosity'},()=>.1),/screeches and bolts/);
assert.match(noiseOf({name:'Winter Wolf 2',creatureType:'monstrosity'},()=>.1),/yelps/,'a wolf yelps, whatever its type');
assert.match(noiseOf({name:'Displacer Beast',creatureType:'monstrosity'},()=>.1),/screeches/,'and an unnamed monstrosity screeches');
assert.match(fleeingCry({name:'Goblin',creatureType:'humanoid'}),/cries out/);

const goblin={name:'Goblin',creatureType:'humanoid',cr:'1/4'};
assert.equal(pleaOf(goblin,()=>.1).offer,'purse');
assert.equal(pleaOf(goblin,()=>.5).offer,'secret');
assert.equal(pleaOf(goblin,()=>.9).offer,null);
assert.match(pleaOf(goblin,()=>.9).line,/No kill|Spare|Yield/);
assert.match(pleaOf({name:'Barbed Devil',creatureType:'fiend'},()=>.9).line,/terms|bargain/i);
assert.equal(copperBalance(purseOf({cr:'1/4'},()=>0)),10);
assert.equal(copperBalance(purseOf({cr:5},()=>0)),30,'a small purse that grows a little with the foe');

// A delve with a chest to tell of, and somewhere to run to.
const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
const map=delveMap({plan:{id:'00000000-speech',seed:3,step:0,theme:'keep'},levels:[3,3,3,3]});
const battle=newBattle(),hero=makeActor({id:'Aria',name:'Aria',side:'party',level:3,hp:60,maxHp:60,ac:15,x:1,y:1,initiative:20});
battle.actors.push(hero);
await seedDelve(map,battle,monsters);
const foes=battle.actors.filter(actor=>actor.side==='hostile'&&!actor.sleeper);
// Somewhere a creature two squares across can stand and leave: not a loft, not the tall room.
const at=foes.find(actor=>!map.pixel.rooms[map.pixel.area[actor.y][actor.x]]?.tall&&
  canStand({...battle,actors:[]},makeActor({id:'bulk',name:'Bulk',side:'hostile',creatureSize:'L'}),actor.x,actor.y,map))??foes[0];
const spot={x:at.x,y:at.y};
const mk=(id,name,type)=>makeActor({id,name,side:'hostile',creatureType:type,hp:5,maxHp:20,ac:10,x:spot.x,y:spot.y,sceneKey:map.key,intelligence:10,cr:'1/4'});

// A goblin that breaks throws down its weapon and begs; sometimes there is a purse, sometimes a secret.
{
  const pleader=mk('plead','Goblin','humanoid');
  battle.actors.push(pleader);
  applyMoraleOutcome(battle,map,pleader,'surrender',()=>.1);
  assert.ok(pleader.surrendered&&pleader.side==='neutral');
  assert.ok(battle.log.some(line=>/Goblin drops its weapon: “[^”]+” “Take my purse/.test(line)));
  const purse=battle.markers.find(marker=>marker.id==='purse-plead');
  assert.deepEqual([purse.x,purse.y,purse.type,Object.keys(purse.lootCurrency)],[spot.x,spot.y,'treasure',['sp']]);
  const talker=mk('talk','Goblin 2','humanoid');
  battle.actors.push(talker);
  applyMoraleOutcome(battle,map,talker,'surrender',()=>.5);
  assert.match(battle.delveNews.at(-1).text,/There’s a chest in the /);
  const quiet=mk('quiet','Goblin 3','humanoid');
  battle.actors.push(quiet);
  const before=battle.markers.length;
  applyMoraleOutcome(battle,map,quiet,'surrender',()=>.9,{plea:false});
  assert.equal(battle.markers.length,before,'talked down, there is nothing more to offer');
  assert.ok(battle.log.at(-1)==='Goblin 3 surrenders.');
}

// Low-Intelligence animals can break morale, but they flee without pleading or rallying another room.
{
  const wolf=mk('wolf','Wolf','beast'),leader=mk('alpha','Wolf','beast');
  Object.assign(wolf,{intelligence:3,aiSurrender:true,aiMoraleGroup:'wolves'});
  Object.assign(leader,{hp:0,dead:true,packLeader:true,aiMoraleGroup:'wolves'});
  const battle={...newBattle(),actors:[wolf,leader]};
  assert.equal(checkMorale(battle,null,wolf,()=>.01)?.outcome,'flee');
  raiseAlarm(battle,map,wolf,()=>.01);
  assert.equal(wolf.escaped,true);
  assert.equal(wolf.rallied,undefined);
  assert.equal(wolf.surrendered,undefined);
}

// Only a Common speaker is ever allowed to surrender through morale; the rest run, however low the roll.
for(const [name,type,expected] of [['Goblin','humanoid','surrender'],['Gnoll','humanoid','flee'],['Hook Horror','monstrosity','flee'],['Hell Hound','fiend','flee']]){
  const pack=battle.actors;
  const leader=mk('boss-'+name,'Boss','humanoid'),weak=mk('weak-'+name,name,type);
  Object.assign(leader,{hp:0,dead:true,packLeader:true,aiMoraleGroup:name});
  Object.assign(weak,{aiMoraleGroup:name,aiMorale:true,intelligence:10});
  delete weak.mindless;
  pack.push(leader,weak);
  const result=checkMorale(battle,null,weak,()=>.01);
  assert.equal(result?.outcome,expected,name+' '+type);
}
assert.ok(battle.log.some(line=>/Gnoll yammers/.test(line))&&battle.log.some(line=>/Hook Horror screeches/.test(line)),'what they said went in the log');

// A runner leaves the room it broke in for one where its own kind are, and brings that room into the fight.
{
  const key=region=>region?.key??region?.id;
  const room=key(regionAt(map,...cellCenter(map,spot)));
  const there=map.regions.filter(region=>key(region)!==room&&region.points?.length>=3)
    .map(region=>({region,cell:regionCells(map,region).find(cell=>map.pixel.grid[cell.y]?.[cell.x]==='.')})).filter(entry=>entry.cell).sort((a,b)=>Math.hypot(a.cell.x-spot.x,a.cell.y-spot.y)-Math.hypot(b.cell.x-spot.x,b.cell.y-spot.y))
    // A runner wrenches open one door, so the room it makes for has to be a neighbour on this floor plan.
    .find(entry=>battle.wallData.doors.some(door=>{
      const was=door.state,probe=mk('probe','Goblin','humanoid');
      door.state='open';battle.wallRevision=(battle.wallRevision??0)+1;
      const found=approachPath(battle,probe,map,cell=>cell.x===entry.cell.x&&cell.y===entry.cell.y,{budget:Infinity});
      door.state=was;battle.wallRevision++;
      return Boolean(found);
    }));
  assert.ok(there,'a neighbouring room to run to');
  const runner=mk('runner','Hook Horror','monstrosity'),sleeper=mk('sleeper','Goblin','humanoid'),waiting=mk('waiting','Goblin 2','humanoid');
  Object.assign(runner,{hp:20,speed:40});
  Object.assign(sleeper,{x:there.cell.x,y:there.cell.y,hp:20});
  putToSleep(battle,sleeper);
  const other=regionCells(map,there.region).find(cell=>map.pixel.grid[cell.y]?.[cell.x]==='.'&&(cell.x!==sleeper.x||cell.y!==sleeper.y));
  Object.assign(waiting,{x:other.x,y:other.y,hp:20});
  battle.actors=[hero,runner,sleeper,waiting];
  const free=map.pixel.start?.[0];
  Object.assign(hero,{x:free[0],y:free[1]});
  startInitiative(battle,()=>.45);
  battle.order=battle.order.filter(id=>!['sleeper','waiting'].includes(id));
  // Morale is tested on the creature's own turn; here it is already running when that turn comes.
  Object.assign(runner,{fleeing:true,fleeFromRegion:room});
  let arrived=false;
  for(let round=0;round<14&&!arrived;round++){
    runEnemyTurns(battle,map,()=>.5);
    arrived=runner.rallied;
    if(!arrived&&battle.round)endTurn(battle,()=>.5);
  }
  assert.ok(arrived,'it ran for another room instead of standing there');
  // Any part of it counts: something two squares across stops with its near edge through the door.
  assert.ok(actorCells(runner).some(cell=>key(regionAt(map,...cellCenter(map,{x:cell.x,y:cell.y})))===key(there.region)),'the room with friends in it');
  assert.ok(!runner.escaped&&!runner.fleeing&&runner.side==='hostile'&&runner.hp>0,'and it is still in the fight');
  assert.ok(!slumbers(sleeper)&&battle.order.includes('sleeper')&&battle.order.includes('waiting'),'the room wakes and joins');
  assert.ok(battle.log.some(line=>/Hook Horror crashes in, crying out in the .*, and the room stirs!/.test(line)));
}

console.log('Monsters that break: Common speakers plead and bargain; the rest gabble or screech, and run.');
