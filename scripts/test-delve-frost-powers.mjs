// The Frozen Reach's monsters use what their stat blocks give them: breath, gaze, heat, and a fear of fire.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyDamage,currentActor,endTurn,joinInitiative,makeActor,newBattle,rollStrike,startInitiative} from '../dist/combat.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';

const {monsters}=JSON.parse(readFileSync(new URL('../dist/rest-encounters.json',import.meta.url)));
const map={module:'training',key:'frost-powers',title:'Powers',cols:16,rows:8,size:70,offsetX:0,offsetY:0,width:1120,height:560,regions:[]};
const HIT=()=>.7;
const has=(actor,name)=>actor.conditions?.find(effect=>effect.name===name);
const logged=(battle,pattern)=>battle.log.some(entry=>pattern.test(entry.text??entry));

async function fight(id,{x=4,hero:extra}={}){
  const [name,source]=id.split('|');
  const foe=await creatureActor({name,source,data:monsters[id],side:'hostile'});
  Object.assign(foe,{id:'foe',x,y:3,initiative:1,initiativeRoll:1});
  const hero=makeActor({id:'hero',name:'Hero',side:'party',x:3,y:3,hp:300,maxHp:300,ac:10,initiative:20,initiativeRoll:20,speed:30,
    strength:14,ability:{str:2,dex:0,con:0,wis:0,cha:0},attacks:[{name:'Club',bonus:14,damage:'1d4+2',type:'bludgeoning',reach:5}],...extra});
  const battle={...newBattle(),manual:true,walls:[],doors:[],actors:[foe,hero]};
  joinInitiative(battle,foe);
  joinInitiative(battle,hero);
  startInitiative(battle,()=>.5);
  Object.assign(hero,{conditions:[],inured:{}});
  assert.equal(currentActor(battle).id,'hero');
  const monsterTurn=(random=HIT)=>{endTurn(battle,random);runEnemyTurns(battle,map,random);};
  return {battle,foe,hero,monsterTurn};
}
/** Low rolls: every save fails, and nothing recharges. */
const LOW=()=>.05;

for(const [id,breath] of [['winter wolf|mm','Cold Breath'],['abominable yeti|mm','Cold Breath'],['ice mephit|mm','Frost Breath']]){
  const {battle,hero,monsterTurn}=await fight(id);
  monsterTurn(LOW);
  assert.ok(logged(battle,new RegExp('uses '+breath)),id+' breathes');
  assert.ok(hero.hp<hero.maxHp,id+' breath hurts');
}
{
  const {battle,hero,monsterTurn}=await fight('yeti|mm');
  monsterTurn(LOW);
  assert.ok(logged(battle,/uses Chilling Gaze/));
  assert.ok(has(hero,'Paralyzed'),'a failed save freezes them');
}
{
  const {hero,monsterTurn,battle}=await fight('yeti|mm');
  monsterTurn(()=>.95);
  assert.ok(!has(hero,'Paralyzed'));
  assert.ok(hero.inured['Chilling Gaze']>(battle.elapsed??0),'shaken off for an hour');
}
{
  const {hero,monsterTurn}=await fight('yeti|mm',{hero:{immune:['cold']}});
  monsterTurn(LOW);
  assert.ok(!has(hero,'Paralyzed'),'cold that does nothing freezes nobody');
}
{
  // With breath to hand, the big one breathes instead of staring.
  const {battle,monsterTurn}=await fight('abominable yeti|mm');
  monsterTurn(LOW);
  assert.ok(!logged(battle,/uses Chilling Gaze/));
}
{
  const {battle,foe,hero}=await fight('yeti|mm');
  applyDamage(battle,foe,5,'cold',false,HIT,hero,{map});
  assert.ok(!has(foe,'Fear of Fire'));
  applyDamage(battle,foe,5,'fire',false,HIT,hero,{map});
  assert.ok(has(foe,'Fear of Fire')?.mods.attackDis,'fire unnerves it');
  // It lasts through the yeti's own turn, then passes.
  endTurn(battle,HIT);
  assert.equal(currentActor(battle).id,'foe');
  assert.ok(has(foe,'Fear of Fire'));
  endTurn(battle,HIT);
  assert.ok(!has(foe,'Fear of Fire'));
}
{
  const {battle,foe,hero}=await fight('young remorhaz|mm');
  rollStrike(battle,hero,foe,hero.attacks[0],{map},HIT);
  assert.ok(logged(battle,/burned by the heat/),'touching it burns');
  assert.ok(hero.hp<hero.maxHp);
}
{
  // Two of a kind each keep their own breath.
  const [first,second]=await Promise.all([1,2].map(()=>creatureActor({name:'winter wolf',source:'mm',data:monsters['winter wolf|mm'],side:'hostile'})));
  first.rechargeActions[0].ready=false;
  assert.equal(second.rechargeActions[0].ready,true);
}
console.log('frost powers: all passed');
