// Monsters use their heads without cheating.
import assert from 'node:assert/strict';
import {addCondition,makeActor,newBattle,startInitiative,endTurn,currentActor} from '../dist/combat.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';
import {cunning,rankTargets} from '../dist/enemy-tactics.mjs';
import {map} from './spell-test-kit.mjs';
import {addDoor,addWall,doorAdjacentCells,mapFloor} from '../dist/map-walls.mjs';
import {delveMap} from '../dist/delve.mjs';

const blade={name:'Sword',bonus:6,damage:'1d8+2',type:'slashing',reach:5};
const bow={name:'Bow',bonus:6,damage:'1d6+2',type:'piercing',normalRange:80,longRange:320};
const hero=(id,x,y,extra={})=>makeActor({id,name:id,side:'party',x,y,hp:60,maxHp:60,ac:12,initiative:20,...extra});
const orc=(id,x,y,extra={})=>makeActor({id,name:id,side:'hostile',x,y,hp:30,maxHp:30,ac:12,initiative:5,attacks:[blade],...extra});
// Every hero passes, then the monsters act.
function monstersAct(actors,random=()=>.5,prepare) {
  const battle={...newBattle(),actors,wallData:{manual:true,walls:[],doors:[]}};
  startInitiative(battle,()=>.5,null,map);
  prepare?.(battle);
  while (currentActor(battle)?.side==='party') endTurn(battle,()=>.5,currentActor(battle));
  runEnemyTurns(battle,map,random);
  return battle;
}
const attacksBy=(battle,id)=>battle.actionEvents.filter(event=>event.actor===id&&event.kind==='attack');

assert.equal(cunning(makeActor({ability:{int:-4}})),'instinct');
assert.equal(cunning(makeActor({ability:{int:-2}})),'basic');
assert.equal(cunning(makeActor({ability:{int:0}})),'tactician');

// A beast goes by distance; a thinking foe notices the wounded caster.
{
  const near=hero('near',5,5),hurt=hero('hurt',9,5,{hp:10,concentration:{name:'Bless',expires:600}});
  const battle={...newBattle(),actors:[near,hurt]},none=()=>0;
  const pick=int=>rankTargets(battle,orc('o',4,5,{ability:{int}}),[hurt,near],{attackerCount:none})[0].id;
  assert.equal(pick(-4),'near');
  assert.equal(pick(1),'hurt');
}

// Hidden heroes are not attacked, even when they stand closest.
{
  const sneak=hero('sneak',6,5),loud=hero('loud',9,5);
  const battle=monstersAct([sneak,loud,orc('o',5,5)],undefined,battle=>addCondition(battle,sneak,'Hidden',600,{source:sneak.id}));
  assert.ok(attacksBy(battle,'o').every(event=>event.targetActor==='loud'));
  assert.equal(sneak.hp,60);
}

for (const stealth of [29,30]) {
  const sneak=hero('sneak',6,5), guard=orc('o',5,5);
  const battle=monstersAct([sneak,guard],undefined,state=>addCondition(state,sneak,'Hidden',60,{stealth}));
  assert.equal(attacksBy(battle,'o').some(event=>event.targetActor==='sneak'),stealth===29);
}

// Downed heroes are left alone.
{
  const down=hero('down',6,5,{hp:0}),up=hero('up',8,5);
  const battle=monstersAct([down,up,orc('o',5,5)]);
  assert.equal(down.failures??0,0);
  assert.ok(attacksBy(battle,'o').every(event=>event.targetActor==='up'));
}

// An archer with a foe in its face draws its blade.
{
  const foe=hero('foe',6,5);
  const battle=monstersAct([foe,orc('o',5,5,{aiRole:'artillery',attacks:[bow,blade]})]);
  assert.match(attacksBy(battle,'o')[0].action,/Sword/);
}

// With two attacks and a friend beside the target, the first attack knocks it flat.
{
  const foe=hero('foe',6,5);
  const battle=monstersAct([foe,orc('a',5,5,{swings:2,ability:{str:4,int:0}}),orc('b',7,5,{initiative:4})],()=>.9);
  assert.ok(battle.log.some(line=>/a tries to shove foe/.test(line)));
  assert.ok(battle.actionEvents.some(event=>event.actor==='a'&&event.action==='Shove prone'));
}
// Alone, or slow-witted, it just hits.
for (const extra of [{ability:{str:4,int:0}},{ability:{str:4,int:-4}}]) {
  const foe=hero('foe',6,5);
  const battle=monstersAct([foe,orc('a',5,5,{swings:2,...extra})],()=>.9);
  assert.ok(!battle.log.some(line=>/shove/.test(line)));
}

// Walking cannot get past a line of rough ground this turn, so it leaps.
{
  const foe=hero('foe',11,5);
  const battle=monstersAct([foe,orc('o',5,5,{speed:30,ability:{str:3,int:0}})],undefined,battle=>{
    for (let x=6;x<=9;x++) for (let y=0;y<25;y++) battle.terrain[x+':'+y]='difficult';
  });
  assert.ok(battle.actionEvents.some(event=>event.actor==='o'&&event.kind==='jump'));
  assert.ok(attacksBy(battle,'o').length,'and attacks after landing');
}

// Round after round a lone foe shares its attention instead of hounding one hero.
{
  const a=hero('a',5,5,{hp:20}),b=hero('b',7,5),battle=monstersAct([a,b,orc('o',6,5)]);
  for (let round=0; round<3; round++) {
    while (currentActor(battle)?.side==='party') endTurn(battle,()=>.5,currentActor(battle));
    runEnemyTurns(battle,map,()=>.5);
  }
  assert.deepEqual(attacksBy(battle,'o').map(event=>event.targetActor),['a','b','a','b']);
}

// A second melee attacker walks around to the hero nobody is on, but never out of another's reach to do it.
{
  const a=hero('a',6,5),b=hero('b',9,5);
  const battle=monstersAct([a,b,orc('first',5,5,{initiative:6}),orc('second',7,4)]);
  assert.equal(attacksBy(battle,'second')[0].targetActor,'b');
}
{
  const a=hero('a',6,5,{attacks:[blade]}),b=hero('b',12,5);
  const battle=monstersAct([a,b,orc('first',5,5,{initiative:6}),orc('second',7,5)]);
  assert.equal(attacksBy(battle,'second')[0].targetActor,'a');
  assert.equal(battle.actors.find(actor=>actor.id==='second').x,7);
}

// A shut door is in the way, not a wall: a thinking foe opens it and comes through. A beast cannot, and a barred one stays shut.
{
  const wall={manual:true,walls:[],doors:[]};
  addWall(wall,6,0,6,5);addWall(wall,6,6,6,25);
  const door=addDoor(wall,6,5,6,6,'closed','Door');
  const run=(foe,state='closed',barricade=false,offset=0)=>{
    const w=structuredClone(wall);w.doors[0].state=state;
    for(const segment of [...w.walls,...w.doors]){segment.x1+=offset;segment.x2+=offset;}
    const prey=hero('prey',9,5),hunter=foe;
    const battle={...newBattle(),actors:[prey,hunter],wallData:w};
    if(barricade)battle.rest={barricades:{[map.key+':party-1']:[door.id]}};
    startInitiative(battle,()=>.5,null,map);
    while (currentActor(battle)?.side==='party') endTurn(battle,()=>.5,currentActor(battle));
    runEnemyTurns(battle,map,()=>.5);
    return {battle,hunter,w};
  };
  const thinker=run(orc('o',3,5,{ability:{int:0}}));
  assert.equal(thinker.w.doors[0].state,'open','it opened the door');
  assert.ok(thinker.hunter.x>=6,'and went through it: '+thinker.hunter.x);
  assert.ok(thinker.battle.log.some(line=>/throws open/.test(line)));
  assert.ok(thinker.battle.actionEvents.some(event=>event.kind==='door'&&event.doorId===door.id&&event.opening),
    'a monster opening a door publishes the same material cue as a player');
  const beast=run(orc('b',3,5,{ability:{int:-4}}));
  assert.equal(beast.w.doors[0].state,'closed','a beast cannot work a latch');
  const locked=run(orc('l',3,5,{ability:{int:0}}),'locked');
  assert.equal(locked.w.doors[0].state,'locked','nor does it break a locked one');
  const barricaded=run(orc('barricade',3,5),'closed',true);
  assert.equal(barricaded.w.doors[0].state,'closed','monsters respect a party’s camp barricade');
  const traced=run(orc('traced',3,5),'closed',false,.2);
  assert.equal(traced.w.doors[0].state,'open');
  assert.ok(traced.hunter.x>=6,'A door traced between grid lines still supports pursuit.');
}

// Generated doors sit on the room edge. The AI can open a floor-plan door and follow a hero into the hall.
{
  const floor=delveMap({plan:{theme:'keep',seed:8,step:0,id:'door-test'},levels:[5]});
  const entry=floor.pixel.doors.find(door=>!door.barred);
  const door=floor.wallData.doors.find(door=>door.id===entry.id);
  const [dx,dy]={north:[0,-1],south:[0,1],west:[-1,0],east:[1,0]}[entry.side];
  const inside=({x,y})=>(x+.5-door.x1)*dx+(y+.5-door.y1)*dy<0;
  const cells=doorAdjacentCells(door);
  const pair=cells.filter(inside).flatMap(from=>cells.filter(to=>!inside(to)&&Math.abs(from.x-to.x)+Math.abs(from.y-to.y)===1)
    .map(to=>({from,hall:{x:2*to.x-from.x,y:2*to.y-from.y}}))).find(({hall})=>mapFloor(floor,hall.x,hall.y));
  assert(pair,'The generated doorway connects to two traversable hallway squares.');
  const hunter=orc('pursuer',pair.from.x,pair.from.y);
  const prey=hero('prey',pair.hall.x,pair.hall.y);
  const battle={...newBattle(),actors:[prey,hunter]};
  startInitiative(battle,()=>.5,null,floor);
  while(currentActor(battle)?.side==='party')endTurn(battle,()=>.5,currentActor(battle));
  runEnemyTurns(battle,floor,()=>.5);
  assert.equal(battle.wallData.doors.find(entry=>entry.id===door.id).state,'open');
  assert.equal(door.state,'closed','Opening a door only updates this battle.');
  assert.equal(inside(hunter),false,'The pursuer crossed into the hall.');
  assert.equal(attacksBy(battle,'pursuer')[0]?.targetActor,prey.id);
}

console.log('test-enemy-tactics: ok');
