// Doors, windows and walls are objects: an armor class, hit points, weaknesses, and a way to be broken.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {barredAgainst,doorBlocksMovement,doorBlocksVision,toggleDoor} from '../dist/map-walls.mjs';
import {delveMap,seedDelve,THEMES} from '../dist/delve.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {castAtStructure,doorStructure,splashStructures,strikeStructure,structureAt,structureById,structureDamage,
  structureSpellMode,structureSummary,wallStructure} from '../dist/structures.mjs';
import {fixed,natural,setup} from './spell-test-kit.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
const sword={name:'Greatsword',bonus:6,damage:'2d6+3',type:'slashing'};
const maul={name:'Maul',bonus:6,damage:'2d6+3',type:'bludgeoning'};
const high=fixed(.99);

// The rules of a plain door: wood, AC 15, 18 hit points, weak to fire, tough against arrows.
{
  const battle=newBattle(),door={id:'d',x1:3,y1:10,x2:3,y2:11,state:'closed'};
  const found=doorStructure(battle,{},door);
  assert.deepEqual([found.material,found.ac,found.max,found.hp],['wood',15,18,18]);
  assert.match(structureSummary(found),/AC 15 · 18\/18 HP · weak to fire · resists cold or piercing/);
  assert.equal(structureDamage(found,'fire',5).amount,10,'wood burns: doubled');
  assert.equal(structureDamage(found,'piercing',5).amount,2,'arrows thud: halved');
  assert.equal(structureDamage(found,'slashing',5).amount,5);
  assert.equal(structureDamage(found,'poison',9).amount,0,'objects are immune to poison');
  assert.equal(structureDamage(found,'psychic',9).amount,0,'and to psychic damage');
  assert.equal(doorStructure(battle,{},{...door,bar:'north',state:'locked'}).max,27,'a barred door is a Large object');
  assert.equal(doorStructure(battle,{pixel:{theme:'underdark'}},door).material,'roots');
  assert.equal(doorStructure(battle,{},{...door,state:'window'}).material,'glass');
  assert.equal(doorStructure(battle,{},{...door,state:'open'}),null,'an open door is not struck');
  assert.equal(doorStructure(battle,{},{...door,state:'secret'}),null,'a hidden door is not there to strike');
}

// Stone: weak to a hammer, shrugs off a blade; a wall with rock behind it takes nothing from anything.
{
  const battle=newBattle(),map={cols:10,rows:10,pixel:{grid:Array.from({length:10},(_,y)=>y<5?'##########':'..........')}};
  const rock=wallStructure(battle,map,{x1:3,y1:2,x2:3,y2:3}),partition=wallStructure(battle,map,{x1:3,y1:7,x2:3,y2:8});
  assert.ok(rock.solid&&rock.name==='Stone wall'&&!partition.solid&&partition.name==='Partition wall');
  assert.equal(partition.ac,17);
  assert.equal(structureDamage(partition,'bludgeoning',8).amount,16,'a hammer doubles, and clears the threshold');
  assert.equal(structureDamage(partition,'slashing',8).amount,0,'a blade is halved and falls under it');
  assert.equal(structureDamage(rock,'bludgeoning',40).amount,0,'solid rock does not give');
  assert.match(structureSummary(rock),/AC 17 · solid · weak to bludgeoning or thunder/);
}

// Swing at a barred door from the wrong side until it comes down.
const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:60,maxHp:60,ac:15,x:1,y:1,...extra});
{
  let seed=1;
  while(!generateFloor({theme:THEMES.forge,seed,levels:[3,3,3,3]}).doors.some(door=>door.barred))seed++;
  const map=delveMap({plan:{id:'00000000-bash',seed,step:0,theme:'forge'},levels:[3,3,3,3]});
  const battle=newBattle(),aria=hero('Aria');
  battle.actors.push(aria,hero('Brom'));
  await seedDelve(map,battle,monsters);
  const door=battle.wallData.doors.find(door=>door.bar),[dx,dy]={north:[0,1],south:[0,-1],west:[1,0],east:[-1,0]}[door.bar];
  const inside={x:door.x1+(dx<0?-1:0),y:door.y1+(dy<0?-1:0)},outside={x:inside.x-dx,y:inside.y-dy};
  Object.assign(aria,outside);
  assert.ok(barredAgainst(door,aria)&&doorBlocksMovement(door),'it will not lift from this side');
  assert.throws(()=>strikeStructure(battle,map,aria,null,sword),/nothing there/);

  Object.assign(aria,{x:outside.x-dx*3,y:outside.y-dy*3});
  assert.throws(()=>strikeStructure(battle,map,aria,structureById(battle,map,battle.wallData,door.id),sword),/within reach/,'it has to be within reach');
  Object.assign(aria,outside);
  const missed=strikeStructure(battle,map,aria,structureById(battle,map,battle.wallData,door.id),sword,fixed(.02));
  assert.ok(!missed.hit,'a natural 1 misses');
  assert.equal(structureById(battle,map,battle.wallData,door.id).hp,27);

  let blows=0,result;
  while(!result?.fell&&blows<12){
    blows++;
    result=strikeStructure(battle,map,aria,structureById(battle,map,battle.wallData,door.id),sword,high);
  }
  assert.ok(result.fell&&blows<=3,'a greatsword brings down a barred door in a few blows ('+blows+')');
  const broken=battle.wallData.doors.find(entry=>entry.id===door.id);
  assert.deepEqual([broken.state,broken.broken,broken.bar],['open',true,undefined]);
  assert.ok(!doorBlocksMovement(broken)&&!doorBlocksVision(broken)&&!barredAgainst(broken,aria),'the way is open');
  assert.equal(structureById(battle,map,battle.wallData,door.id),null,'there is nothing left to strike');
  assert.equal(toggleDoor(battle.wallData,door.id).broken,true,'it cannot be shut again');
  assert.equal(toggleDoor(battle.wallData,door.id).state,'open');
  assert.ok(battle.log.some(line=>/smashed in/.test(line)));
  assert.ok(battle.wallRevision>0,'the board redraws');
}

// In a fight it costs the Attack action, like any other swing.
{
  const map={key:'room',cols:10,rows:10,width:200,height:200,size:20,offsetX:0,offsetY:0,regions:[]};
  const battle=newBattle(),aria=hero('Aria',{x:2,y:3,initiative:20}),foe=makeActor({id:'foe',name:'Foe',side:'hostile',x:8,y:8,hp:10,maxHp:10,ac:10,initiative:1});
  battle.actors.push(aria,foe);
  battle.wallData={walls:[],doors:[{id:'d',x1:3,y1:3,x2:3,y2:4,state:'closed'}]};
  const {startInitiative,turnView}=await import('../dist/combat.mjs');
  startInitiative(battle,()=>.45);
  const turn=turnView(battle,aria),target=()=>structureById(battle,map,battle.wallData,'d');
  strikeStructure(battle,map,aria,target(),maul,fixed(.02));
  assert.equal(turn.action,'attack');
  assert.equal(turn.attacksMade,1);
}

// Fire does double to wood; the same spell is wasted on a stone wall.
{
  const kit=setup('phb|fire bolt',{combat:false,random:fixed(natural(15)),targets:[{x:20,y:20}]});
  const {battle,caster,map}=kit;
  Object.assign(caster,{spellAttack:7,level:1});
  battle.wallData={walls:[],doors:[{id:'d',x1:3,y1:10,x2:3,y2:11,state:'closed'}]};
  assert.equal(structureSpellMode(battle,caster,kit.spell,0),'attack');
  const door=()=>structureById(battle,map,battle.wallData,'d');
  const hit=castAtStructure(battle,map,caster,door(),kit.spell,0,{map},kit.random);
  assert.ok(hit.hit);
  // At .70 a d10 shows 8; wood is weak to fire.
  assert.equal(door().hp,18-16,'8 fire doubled to 16');
  assert.ok(battle.log.some(line=>/weak to fire, doubled/.test(line)));
  const poor=setup('phb|fire bolt',{combat:false,random:fixed(natural(2))});
  poor.battle.wallData={walls:[],doors:[{id:'d',x1:3,y1:10,x2:3,y2:11,state:'closed'}]};
  const missed=castAtStructure(poor.battle,poor.map,poor.caster,structureById(poor.battle,poor.map,poor.battle.wallData,'d'),poor.spell,0,{map:poor.map},poor.random);
  assert.ok(!missed.hit&&structureById(poor.battle,poor.map,poor.battle.wallData,'d').hp===18,'AC 15 turns a 9 away');
  // Burn it down.
  castAtStructure(battle,map,caster,door(),kit.spell,0,{map},kit.random);
  assert.equal(door(),null,'two bolts and the door is gone');
  assert.equal(battle.wallData.doors[0].broken,true);
}

// A spell that makes a creature save needs a creature; objects do not save.
{
  const kit=setup('phb|sacred flame',{combat:false});
  kit.battle.wallData={walls:[],doors:[{id:'d',x1:3,y1:10,x2:3,y2:11,state:'closed'}]};
  assert.equal(structureSpellMode(kit.battle,kit.caster,kit.spell,0),null);
  assert.throws(()=>castAtStructure(kit.battle,kit.map,kit.caster,structureById(kit.battle,kit.map,kit.battle.wallData,'d'),kit.spell,0,{map:kit.map}),/needs a creature/);
}

// Magic missile cannot miss; fireball burns the doors in the blast along with whoever it catches.
{
  const kit=setup('phb|magic missile',{combat:false});
  kit.battle.wallData={walls:[],doors:[{id:'d',x1:3,y1:10,x2:3,y2:11,state:'closed'}]};
  assert.equal(structureSpellMode(kit.battle,kit.caster,kit.spell,1),'auto');
  const result=castAtStructure(kit.battle,kit.map,kit.caster,structureById(kit.battle,kit.map,kit.battle.wallData,'d'),kit.spell,1,{map:kit.map},fixed(natural(1)));
  assert.ok(result.hit);
  assert.ok(structureById(kit.battle,kit.map,kit.battle.wallData,'d').hp<18,'force damage lands');
}
{
  const kit=setup('phb|fireball',{combat:false,targets:[{x:8,y:10}]});
  const {battle,caster,map}=kit;
  battle.wallData={walls:[],doors:[{id:'near',x1:8,y1:10,x2:8,y2:11,state:'closed'},{id:'far',x1:30,y1:10,x2:30,y2:11,state:'closed'}]};
  assert.equal(structureSpellMode(battle,caster,kit.spell,3),'area');
  const struck=splashStructures(battle,map,caster,kit.spell,3,{map,square:{x:9,y:10}},kit.random);
  assert.deepEqual(struck,['near'],'only the door inside the blast');
  assert.equal(structureById(battle,map,battle.wallData,'near'),null,'8d6 of fire is more than any door can take');
  assert.equal(structureById(battle,map,battle.wallData,'far').hp,18);
}

// A click finds the door under it before the wall, and only what the pointer is near.
{
  const battle=newBattle(),map={cols:10,rows:10,pixel:{grid:Array.from({length:10},()=>'..........')}};
  const wallData={walls:[{x1:0,y1:5,x2:3,y2:5},{x1:4,y1:5,x2:5,y2:5}],doors:[{id:'d',x1:3,y1:5,x2:4,y2:5,state:'closed',label:'Oak door'}]};
  assert.equal(structureAt(battle,map,wallData,3.5,5.1).name,'Oak door');
  assert.equal(structureAt(battle,map,wallData,1.5,5.1).kind,'wall');
  assert.equal(structureAt(battle,map,wallData,1.5,7),null);
  assert.equal(structureAt(battle,map,wallData,3.5,5.1,{visible:()=>false}),null,'nothing unseen can be picked');
}

console.log('Doors, windows and walls: armor class, hit points, weaknesses, breaking, and spells verified.');
