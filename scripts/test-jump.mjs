// The leap: one arc for a bonus action and 10 ft of movement, over whatever is underneath.
import assert from 'node:assert/strict';
import {makeActor,newBattle,startInitiative,jumpToken,jumpReachFt,jumpReason,jumpLandingCells,previewMovement,
  opportunity,resolveOpportunity,moveLeft,JUMP_MOVE_COST} from '../dist/combat.mjs';
import {buildActionBar} from '../dist/action-bar.mjs';
import {setup,map} from './spell-test-kit.mjs';

const hero=(extra={})=>makeActor({id:'hero',name:'Hero',side:'party',x:5,y:10,hp:40,maxHp:40,speed:30,initiative:20,ability:{str:0},...extra});
const goblin=(x,y,extra={})=>makeActor({id:'gob'+x+'-'+y,name:'Goblin',side:'hostile',x,y,hp:20,maxHp:20,initiative:1,...extra});
function fight(actor,...foes) {
  const battle=newBattle();battle.actors=[actor,...foes];startInitiative(battle,()=>.5);
  return battle;
}

// Distance grows with Strength, never below 15 ft; Athlete and Step of the Wind stretch it.
for (const [str,reach] of [[-4,15],[-1,15],[0,15],[1,20],[2,25],[3,30],[5,30]]) assert.equal(jumpReachFt(hero({ability:{str}})),reach,'STR modifier '+str);
// Real sheets arrive through partyActor with modifiers, not scores.
assert.equal(jumpReachFt(makeActor({strength:16})),30);
assert.equal(jumpReachFt(hero({ability:{str:3},feats:['Athlete']})),45);
assert.equal(jumpReachFt(hero({ability:{str:3},stepOfTheWind:true})),60);

// In combat: bonus action + 10 ft, however far; clears creatures and difficult terrain.
{
  const actor=hero({ability:{str:3}}),battle=fight(actor,goblin(7,10),goblin(9,10));
  for (const x of [6,8,10]) battle.terrain[x+':10']='difficult';
  const preview=previewMovement(battle,actor,11,10,map,{jump:true});
  assert.equal(preview.cost,30);assert.equal(preview.moveCost,JUMP_MOVE_COST);
  jumpToken(battle,actor,11,10,map);
  assert.equal(actor.x,11);
  assert.equal(battle.bonusUsed,true);
  assert.equal(battle.action,null,'the action is still free');
  assert.equal(moveLeft(battle,actor),20);
  const event=battle.actionEvents.at(-1);
  assert.equal(event.kind,'jump');assert.equal(event.distance,30);
  assert.match(battle.log.at(-1),/jumps 30 ft/);
  assert.match(jumpReason(battle,actor),/bonus action/);
  assert.throws(()=>jumpToken(battle,actor,12,10,map),/bonus action/);
}

// Step of the Wind has already paid the bonus action.
{
  const actor=hero(),battle=fight(actor,goblin(20,20));
  actor.stepOfTheWind=true;battle.bonusUsed=true;
  jumpToken(battle,actor,11,10,map);
  assert.equal(actor.x,11);
}

// Walls stop the arc; occupied or too-distant squares are no landing.
{
  const actor=hero(),battle=fight(actor,goblin(7,10));
  battle.terrain['6:10']='wall';
  assert.equal(previewMovement(battle,actor,8,10,map,{jump:true}),null,'no jumping through a solid square');
  assert.equal(previewMovement(battle,actor,7,10,map,{jump:true}),null,'cannot land on a creature');
  assert.equal(previewMovement(battle,actor,5,14,map,{jump:true}),null,'20 ft is past a 15 ft leap');
  assert.ok(previewMovement(battle,actor,5,13,map,{jump:true}));
  const cells=jumpLandingCells(battle,actor,map).map(({x,y})=>x+':'+y);
  assert.ok(cells.includes('5:13') && cells.includes('2:10'));
  assert.ok(!cells.includes('8:10') && !cells.includes('7:10') && !cells.includes('5:10'));
  assert.throws(()=>jumpToken(battle,actor,8,10,map),/out of jump range/);
  assert.ok(!battle.bonusUsed,'a refused jump costs nothing');
}

// No leaping while prone, without 10 ft of movement, or out of turn.
{
  const actor=hero(),battle=fight(actor,goblin(20,20));
  actor.prone=true;assert.match(jumpReason(battle,actor),/Stand up/);
  assert.equal(jumpLandingCells(battle,actor,map).length,0);
  actor.prone=false;battle.spent=25;assert.match(jumpReason(battle,actor),/10 ft of movement/);
  assert.match(jumpReason(battle,battle.actors[1]),/initiative/);
}

// Leaving an enemy's reach provokes; the leap resumes after the reaction, still a jump.
{
  const actor=hero(),battle=fight(actor,goblin(4,10,{attacks:[{name:'Knife',bonus:4,damage:'1d4',reach:5}]}));
  jumpToken(battle,actor,8,10,map);
  assert.ok(opportunity(battle));
  assert.equal(actor.x,5);
  resolveOpportunity(battle,null,()=>0,map);
  assert.equal(actor.x,8);
  assert.equal(moveLeft(battle,actor),20);
  assert.equal(battle.actionEvents.filter(event=>event.kind==='jump').length,1);
}

// Out of combat a leap is free.
{
  const actor=hero(),battle=newBattle();battle.actors=[actor];
  jumpToken(battle,actor,8,10,map);
  assert.equal(actor.x,8);
  assert.ok(!battle.bonusUsed);
  assert.equal(battle.actionEvents.at(-1).kind,'jump');
}

// The Jump spell triples the distance.
{
  const kit=setup('phb|jump',{allies:[{id:'ally',x:3,y:10,ability:{str:0}}]});
  kit.cast(kit.byId.ally,{targets:[]});
  assert.equal(jumpReachFt(kit.byId.ally),45);
}

// The hotbar greys Jump out with the same reason.
{
  const actor=hero(),battle=fight(actor,goblin(20,20));
  const entry=()=>buildActionBar(actor,battle,[],{map}).find(entry=>entry.actionId==='jump');
  assert.equal(entry().reason,'');
  assert.equal(entry().timing,'bonus');
  battle.bonusUsed=true;
  assert.match(entry().reason,/bonus action/);
}

console.log('test-jump: ok');
