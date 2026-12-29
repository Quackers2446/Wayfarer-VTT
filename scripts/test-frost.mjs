// Holifer's Freezing Aura and Rebirth in Ice.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+String(path).split('/dist/').pop(),import.meta.url)));
const {creatureActor}=await import('../dist/encounters.mjs');
const {DM_CREATURES}=await import('../dist/dm-creatures.mjs');
const {applyDamage,resolveReactionStrike,endTurn,makeActor,newBattle,startInitiative}=await import('../dist/combat.mjs');
const {regeneratingDown}=await import('../dist/monster-traits.mjs');

const half=()=>.5;
async function fight({gap=1}={}){
  const battle=newBattle();
  const bird=Object.assign(await creatureActor({name:'Holifer',source:'HB',data:DM_CREATURES.find(c=>c.name==='Holifer'),side:'hostile'}),{x:5,y:5,initiative:30});
  const hero=makeActor({id:'party:hero',name:'Hero',side:'party',hp:200,maxHp:200,ac:10,x:7+gap-1,y:5,initiative:-10,
    attacks:[{name:'Sword',bonus:20,damage:'1d4',type:'slashing',reach:5},{name:'Bow',bonus:20,damage:'1d4',type:'piercing',normalRange:80,longRange:320}]});
  battle.actors.push(bird,hero);
  startInitiative(battle,half);
  assert.equal(battle.order[0],bird.id);
  return {battle,bird,hero};
}
const said=(battle,pattern)=>battle.log.some(entry=>pattern.test(entry.text??entry.message??String(entry)));

// Starting a turn beside her is cold; starting one further off is not.
let {battle,bird,hero}=await fight();
endTurn(battle,half);
assert(hero.hp<200,'aura on turn start');
({battle,bird,hero}=await fight({gap:3}));
endTurn(battle,half);
assert.equal(hero.hp,200,'no aura from 15 feet');

// A melee hit from close answers with cold; an arrow doesn't.
({battle,bird,hero}=await fight());
endTurn(battle,half);
let before=hero.hp;
resolveReactionStrike(battle,hero,bird,hero.attacks[0],{},()=>.7);
assert(hero.hp<before,'aura on melee hit');
({battle,bird,hero}=await fight({gap:3}));
endTurn(battle,half);
resolveReactionStrike(battle,hero,bird,hero.attacks[1],{},()=>.7);
assert.equal(hero.hp,200,'no aura on an arrow');

// Brought down without fire: an egg, then 60 HP at her next turn, and only once.
({battle,bird,hero}=await fight({gap:3}));
endTurn(battle,half);
applyDamage(battle,bird,999,'force',false,half,hero);
assert(!bird.dead && bird.hp===0 && regeneratingDown(bird),'frozen, not dead');
applyDamage(battle,bird,20,'force',false,half,hero);
assert(!bird.dead,'the ice holds');
endTurn(battle,half);
assert.equal(bird.hp,60);
assert(!bird.prone && !bird.rebirthPending);
applyDamage(battle,bird,999,'force',false,half,hero);
assert(bird.dead,'once a day');

// Fire in the same turn, before or with the blow or just after, and she stays down.
for(const order of [['fire','force'],['force','fire']]){
  ({battle,bird,hero}=await fight({gap:3}));
  endTurn(battle,half);
  applyDamage(battle,bird,order[0]==='fire'?5:999,order[0],false,half,hero);
  applyDamage(battle,bird,order[1]==='fire'?5:999,order[1],false,half,hero);
  assert(bird.dead,order.join(' then '));
}
// Fire from an earlier turn doesn't count.
({battle,bird,hero}=await fight({gap:3}));
endTurn(battle,half);
applyDamage(battle,bird,5,'fire',false,half,hero);
endTurn(battle,half);
endTurn(battle,half);
applyDamage(battle,bird,999,'force',false,half,hero);
assert(!bird.dead && bird.rebirthPending,'old fire is forgotten');
console.log('frost ok');
