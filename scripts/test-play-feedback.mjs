import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadRules} from '../dist/rules-library.mjs';
import {changeAltitude,exploreToken,jumpToken,makeActor,newBattle,startInitiative,rollStrike,rollStrikeAtSquare,rollDice,movementGroup,moveToken,moveLeft,condition} from '../dist/combat.mjs';
import {withActionEvent} from '../dist/action-events.mjs';
import {diceNotation,visualDice} from '../dist/dice-theatre.mjs';
import {createTokenMotion} from '../dist/token-motion.mjs';
import {movementEvent,cueDuration,showsInActivity} from '../dist/combat-cues.mjs';
globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));await loadRules();
const map={cols:20,rows:12,size:70,width:1400,height:840,offsetX:0,offsetY:0,regions:[]};

{
 const scout=makeActor({name:'Scout',side:'party',hp:20,x:1,y:1,strength:14,flySpeed:30,initiative:20});
 const exploration={...newBattle(),actors:[scout]};
 exploreToken(exploration,scout,2,1,map);
 jumpToken(exploration,scout,3,1,map);
 changeAltitude(exploration,scout,5,map);
 assert.deepEqual(exploration.log,[]);
 assert.deepEqual(exploration.actionEvents.map(event=>event.kind),['move','jump','move']);
 assert.ok(exploration.actionEvents.every(event=>!showsInActivity(event)));
 assert.equal(showsInActivity({...exploration.actionEvents[0],rolls:[{label:'Trap save'}]}),true);
 exploration.actors.push(makeActor({name:'Foe',hp:20,x:10,y:1}));
 startInitiative(exploration,()=>.5);
 moveToken(exploration,scout,4,1,map);
 assert.match(exploration.log.at(-1),/Scout moves 5 ft/);
 assert.equal(showsInActivity(exploration.actionEvents.at(-1)),true);
}

function setup({ally=true,weapon='Rapier',bonus=10,asleep=false}={}) {
 const rogue=makeActor({name:'Rogue',side:'party',hp:50,maxHp:50,x:4,y:5,initiative:100,swings:2,classRules:{edition:'2014',traits:['Sneak Attack'],sneakDice:3},attacks:[{name:weapon,bonus,damage:'1d8+4',reach:5}]});
 const target=makeActor({name:'Enemy',hp:1000,maxHp:1000,x:5,y:5,ac:5,conditions:asleep?[{name:'Paralyzed',expires:9999}]:[]});
 const friend=makeActor({name:'Friend',side:'party',hp:50,x:6,y:5});
 const b={...newBattle(),actors:[rogue,target,...(ally?[friend]:[])]};startInitiative(b,()=>.5);return {b,rogue,target,friend};
}
let s=setup();rollStrike(s.b,s.rogue,s.target,s.rogue.attacks[0],{map},()=>.5);
assert.equal(s.b.actionEvents.at(-1).outcome,'Hit','A modified total over twenty is not a critical');assert.equal(s.target.hp,979,'Adjacent party member enables 3d6 Sneak Attack with a saved rapier lacking its finesse flag');
assert.ok(s.b.actionEvents.at(-1).rolls.some(r=>r.label==='Sneak Attack'&&r.dice.length===3));
rollStrike(s.b,s.rogue,s.target,s.rogue.attacks[0],{map},()=>.5);assert.equal(s.target.hp,970,'Sneak Attack applies only once per turn');
for(const options of [{ally:false},{weapon:'Longsword'}]) {s=setup(options);rollStrike(s.b,s.rogue,s.target,s.rogue.attacks[0],{map},()=>.5);assert.equal(s.target.hp,991);}
s=setup();s.friend.conditions=[{name:'Paralyzed',expires:9999}];rollStrike(s.b,s.rogue,s.target,s.rogue.attacks[0],{map},()=>.5);assert.equal(s.target.hp,991);
s=setup({ally:false,asleep:true,bonus:30});rollStrike(s.b,s.rogue,s.target,s.rogue.attacks[0],{map},()=>.5);assert.equal(s.b.actionEvents.at(-1).outcome,'Critical hit','A hit from within 5 ft on a paralyzed creature is a critical hit');
s=setup();let first=true;rollStrike(s.b,s.rogue,s.target,s.rogue.attacks[0],{map},()=>{if(first){first=false;return .999;}return .5;});assert.equal(s.b.actionEvents.at(-1).outcome,'Critical hit');assert.equal(s.target.hp,962,'A kept natural twenty doubles damage dice and Sneak Attack dice, not flat bonuses');
s=setup({ally:false});const rolls=[.999,.2];rollStrike(s.b,s.rogue,s.target,s.rogue.attacks[0],{map,mode:'disadvantage'},()=>rolls.length?rolls.shift():.5);assert.equal(s.b.actionEvents.at(-1).outcome,'Hit','A discarded twenty is not a critical');
{
  const weapon={name:'Shortbow',bonus:7,damage:'1d6+3',normalRange:80,longRange:320};
  const archer=makeActor({name:'Archer',side:'party',hp:30,x:1,y:1,initiative:30,swings:2,items:[{name:'Arrows',quantity:3}]});
  const unseen=makeActor({name:'Invisible foe',hp:30,x:6,y:1,ac:10,conditions:[{name:'Invisible'}]});
  const state={...newBattle(),actors:[archer,unseen]};
  startInitiative(state,()=>.5);
  state.terrain['3:2']='wall';
  assert.throws(()=>rollStrikeAtSquare(state,archer,{x:3,y:2},weapon,{map}),/Full cover/);
  assert.equal(archer.items[0].quantity,3,'blocked guesses do not spend ammo');
  assert.equal(rollStrikeAtSquare(state,archer,{x:5,y:1},weapon,{map},()=>.999).hit,false);
  assert.equal(archer.items[0].quantity,2,'an empty guess spends ammunition');
  assert.equal(state.actionEvents.at(-1).outcome,'Miss');
  assert.equal(rollStrikeAtSquare(state,archer,{x:6,y:1},weapon,{map},()=>.5).hit,true);
  const strike=state.actionEvents.at(-1);
  assert.equal(strike.target,'guessed square');
  assert.equal(strike.rolls[0].diceCount,2,'attacking an unseen creature rolls with disadvantage');
  assert.throws(()=>rollStrikeAtSquare(state,archer,{x:5,y:1},weapon,{map}),/used its attacks/);
}
withActionEvent(s.b,s.rogue,{action:'Mixed dice'},()=>rollDice('100d6+1d4+1d8+1d10+1d12+1d20',{random:()=>.5}));
let event=s.b.actionEvents.at(-1);assert.equal(diceNotation(event.rolls[0]),'100d6 + 1d4 + 1d8 + 1d10 + 1d12 + 1d20');assert.deepEqual(new Set(visualDice(event.rolls).map(d=>d.faces)),new Set([4,6,8,10,12,20]));
const a=makeActor({name:'A',side:'party',hp:20,x:1,y:1,initiative:20}),b=makeActor({name:'B',side:'party',hp:20,x:1,y:3,initiative:10}),enemy=makeActor({name:'Foe',hp:20,x:15,y:8,initiative:0}),c=makeActor({name:'C',side:'party',hp:20,x:1,y:5,initiative:-10});
let battle={...newBattle(),actors:[a,b,enemy,c]};startInitiative(battle,()=>.5);assert.deepEqual(movementGroup(battle).map(x=>x.id),[a.id,b.id,c.id]);moveToken(battle,a,2,1,map);moveToken(battle,b,2,3,map);moveToken(battle,c,2,5,map);assert.equal(moveLeft(battle,a),25);assert.equal(moveLeft(battle,b),25);assert.equal(moveLeft(battle,c),25);
let time=0,raf;globalThis.requestAnimationFrame=callback=>{raf=callback;return 1;};globalThis.cancelAnimationFrame=()=>{};
const motion=createTokenMotion(()=>{},()=>time,()=>false),actor=makeActor({name:'Mover',side:'party',hp:20,x:0,y:0});battle={actors:[actor],actionEvents:[]};motion.sync('table',battle);Object.assign(actor,{x:2,y:1});battle.actionEvents=[{id:1,actor:actor.id,kind:'move',action:'Moved 15 ft',distance:15,path:[{x:1,y:0},{x:1,y:1},{x:2,y:1}]}];motion.sync('table',battle);
time=250;raf(time);const during=motion.positions.get(actor.id);assert.equal(during.x,1);assert.ok(during.y>0 && during.y<1,'The curved time progression still follows the corner');assert.equal(actor.x,2,'Visual animation never mutates authoritative state');
Object.assign(actor,{x:3,y:1});battle.actionEvents.push({id:2,actor:actor.id,kind:'move',action:'Moved 5 ft',distance:5,path:[{x:3,y:1}]});motion.sync('table',battle);assert.deepEqual(motion.positions.get(actor.id),during,'Rapid moves continue from the current visual position');time=3000;raf(time);assert.deepEqual(motion.positions.get(actor.id),{x:3,y:1});assert.equal(motion.remaining(actor.id),0);
Object.assign(actor,{x:14,y:1});battle.actionEvents.push({id:3,actor:actor.id,kind:'move',action:'Moved 55 ft',path:[{x:14,y:1}]});
motion.sync('table',battle);
const longDuration=motion.remaining(actor.id);
assert.ok(longDuration>1200,'Long walks have time to show the route');
time+=longDuration/2;raf(time);
assert.ok(Math.abs(motion.positions.get(actor.id).x-8.5)<.01);
time+=longDuration/2;raf(time);
assert.equal(motion.moving(actor.id),false);
const reducedMotion=createTokenMotion(()=>{},()=>time,()=>true);
reducedMotion.sync('table',battle);
actor.x=15;battle.actionEvents.push({id:4,actor:actor.id,kind:'move',x:15,y:1});
reducedMotion.sync('table',battle);
assert.deepEqual(reducedMotion.positions.get(actor.id),{x:15,y:1});
assert.equal(reducedMotion.moving(actor.id),false);
const firstFoe=makeActor({name:'First foe',hp:20,x:0,y:0}),secondFoe=makeActor({name:'Second foe',hp:20,x:0,y:1});
const wave={actors:[secondFoe,firstFoe],actionEvents:[]};
const monsterMotion=createTokenMotion(()=>{},()=>time,()=>false);
monsterMotion.sync('wave',wave);
for(const [index,foe] of [firstFoe,secondFoe].entries()){
  foe.x=3;
  wave.actionEvents.push({id:index+1,actor:foe.id,side:'hostile',kind:'move',x:3,y:foe.y});
}
monsterMotion.sync('wave',wave);
assert.ok(monsterMotion.remaining(firstFoe.id)>=500,'The monster keeps its full stride in a wave');
time+=100;raf(time);
assert.ok(monsterMotion.positions.get(firstFoe.id).x>0);
assert.equal(monsterMotion.positions.get(secondFoe.id).x,0,'Moves start in event order');
assert.equal(secondFoe.x,3,'Both monster moves are already committed');
time+=1000;raf(time);
assert.deepEqual(monsterMotion.positions.get(secondFoe.id),{x:3,y:1});
// A distance label is static once painted; it must not keep the animation loop alive.
let labeledTime=time,labelFrameCount=0,labelFrame;
globalThis.requestAnimationFrame=callback=>{labelFrameCount++;labelFrame=callback;return labelFrameCount;};
let labelPaints=0;
const contacts=[];
const labeled=createTokenMotion((steps=[])=>{labelPaints++;contacts.push(...steps);},()=>labeledTime,()=>false);
const walker=makeActor({name:'Walker',side:'party',hp:20,x:0,y:0}),walkBattle={actors:[walker],actionEvents:[]};
labeled.sync('labels',walkBattle);
Object.assign(walker,{x:2,y:0});
walkBattle.actionEvents=[{id:1,actor:walker.id,kind:'move',action:'Moved 10 ft',distance:10,path:[{x:1,y:0},{x:2,y:0}]}];
labeled.sync('labels',walkBattle);
for(let guard=0;labelFrame&&guard<100;guard++){const callback=labelFrame;labelFrame=undefined;labeledTime+=50;callback(labeledTime);}
assert.equal(labelFrame,undefined,'a visible distance label does not request more animation frames');
assert.equal(labeled.moving(walker.id),false);
assert.equal(labeled.labels.size,1,'the movement label stays while its timer runs');
assert.equal(labelPaints,labelFrameCount,'the board paints once per slide frame, not once per remaining label frame');
assert.equal(contacts.length,2,'the two squares produce two contacts along the walking animation');
assert.equal(contacts[0].actor,walker.id);
assert.ok(contacts[0].point.x>0 && contacts[0].point.x<1 && contacts[1].point.x>1);
walker.x=5;
walkBattle.actionEvents.push({id:2,actor:walker.id,kind:'jump',action:'Jumped 15 ft',path:[{x:5,y:0}]});
labeled.sync('labels',walkBattle);
while(labelFrame){const callback=labelFrame;labelFrame=undefined;labeledTime+=50;callback(labeledTime);}
assert.equal(contacts.length,2,'a jump plays no walking contacts');
assert.equal(cueDuration({kind:'move'}),0);assert.ok(cueDuration({outcome:'Hit',side:'party'})>cueDuration({outcome:'Hit',side:'hostile'}));assert.ok(movementEvent({action:'Moved 10 ft'}));
console.log('Sneak Attack adjacency and once-per-turn costs, natural-twenty crits, all die types, shared movement budgets, path animation, rapid retargeting and message priorities verified.');
