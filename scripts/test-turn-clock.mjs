import assert from 'node:assert/strict';
import {endTurn,makeActor,newBattle,startInitiative} from '../dist/combat.mjs';
import {beginTurnClock,extendTurnClock,timeLeftOnTurn} from '../dist/turn-clock.mjs';

const hero = (id,initiative) => makeActor({id,name:id,initiative,side:'party',hp:15,x:initiative,y:1});
const [aria,brom]=[hero('Aria',20),hero('Brom',15)];
const foe=makeActor({id:'foe',name:'Foe',initiative:1,hp:15,x:1,y:1});
const battle={...newBattle(),actors:[aria,brom,foe]};
startInitiative(battle,()=>.5);
beginTurnClock(battle,[aria,brom],1000);
const first=battle.turnClock.id;

assert.equal(timeLeftOnTurn(battle.turnClock,aria.id,1000),60_000);
extendTurnClock(battle.turnClock,aria.id,31_000);
assert.equal(timeLeftOnTurn(battle.turnClock,aria.id,31_000),50_000);
assert.equal(timeLeftOnTurn(battle.turnClock,brom.id,31_000),30_000,'Only the acting character gains time');
extendTurnClock(battle.turnClock,aria.id,31_000);
assert.equal(timeLeftOnTurn(battle.turnClock,aria.id,31_000),60_000,'Time cannot exceed one minute');
endTurn(battle,()=>.5,aria);
assert.equal(battle.turnClock.id,first,'Ending a shared turn leaves the ally’s remaining time intact');
assert.equal(timeLeftOnTurn(battle.turnClock,brom.id,61_000),0);
endTurn(battle,()=>.5,brom);
assert.equal(battle.turnClock,undefined,'Monsters do not use the player clock');
endTurn(battle,()=>.5,foe);
assert.equal(battle.turnClock.round,2);
assert.ok(timeLeftOnTurn(battle.turnClock,aria.id)>59_000,'Next round gives each hero full time');
