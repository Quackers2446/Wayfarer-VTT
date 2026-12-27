// What a monster's attacks do beyond damage, the breath weapons every stat block now keeps, and the
// actions that frighten, stun or charm.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadRules} from '../dist/rules-library.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {addCondition,condition,endInitiative,endTurn,makeActor,newBattle,rollStrike,startInitiative} from '../dist/combat.mjs';
import {monsterAction,readySpecials} from '../dist/monster-specials.mjs';
import {readyRechargeAbility,useRechargeAbility} from '../dist/enemy-ai-roles.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';
import {bindAdventureBoard} from '../dist/adventure-triggers.mjs';

globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await loadRules();
const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));

const map={cols:20,rows:20,size:70,offsetX:0,offsetY:0,width:1400,height:1400,key:'test',module:'training',regions:[]};
const stat=async(id,extra={})=>Object.assign(await creatureActor({name:monsters[id].name,source:monsters[id].source,side:'hostile',
  data:structuredClone(monsters[id])}),{x:3,y:2,initiative:50},extra);
const hero=(extra={})=>makeActor({name:'Hero',side:'party',x:2,y:2,hp:500,maxHp:500,ac:5,initiative:100,creatureSize:'M',...extra});
function fight(...actors) {
  const battle=newBattle();battle.actors=actors;startInitiative(battle,()=>.5);return battle;
}
const low=()=>.001,high=()=>.999,middle=()=>.45;
// A hit, then every later die low so the saving throw fails.
const hitThenFail=()=>{let rolls=0;return ()=>rolls++===0 ? .9 : .001;};
async function strike(id,name,heroExtra,random=hitThenFail()) {
  const monster=await stat(id,{initiative:200}),target=hero(heroExtra),battle=fight(target,monster);
  const weapon=monster.attacks.find(attack=>attack.name.startsWith(name));
  rollStrike(battle,monster,target,weapon,{map},random);
  return {battle,monster,target};
}

// Grapples restrain, respect size, and can stun.
{
  const {target}=await strike('giant constrictor snake|mm','Constrict');
  assert.ok(condition(target,'Grappled')?.mods,'held and restrained');
  assert.equal(condition(target,'Grappled').escape.dc,16);
  assert.ok(!condition((await strike('ice toad|rot','Bite',{creatureSize:'L'})).target,'Grappled'),'too big to swallow up');
  const flayed=(await strike('mind flayer|mm','Tentacles')).target;
  assert.ok(condition(flayed,'Grappled').mods?.incapacitated,'stunned while held');
}
// Knockdowns, poisons, fear and petrification.
{
  assert.equal((await strike('ankylosaurus|mm','Tail')).target.prone,true);
  assert.ok(condition((await strike('scarecrow|mm','Claw')).target,'Frightened'));
  assert.ok(condition((await strike('bearded devil|mm','Beard')).target,'Poisoned')?.noHealing);
  const bitten=(await strike('giant centipede|mm','Bite')).target;
  assert.ok(bitten.hp<500-3,'the venom is extra damage');
  const stone=(await strike('cockatrice|mm','Bite')).target;
  assert.equal(condition(stone,'Restrained')?.tally.becomes,'Petrified');
  const drained=(await strike('clay golem|mm','Slam')).target;
  assert.ok(condition(drained,'Life Drained'));
}
// Every breath weapon is kept, including the ones aimed at a single creature.
for (const [id,name] of [['chimera|mm','Fire Breath'],['ancient white dragon|mm','Cold Breath'],['dragon turtle|mm','Steam Breath'],
  ['spitting mimic|idrotf','Spit Acid']]) {
  assert.ok(monsters[id],id);
  const monster=await stat(id),target=hero(),battle=fight(monster,target);
  assert.ok(readyRechargeAbility(monster,name),id+' has '+name);
  assert.ok(useRechargeAbility(battle,map,monster,[target],low,name),id+' uses it');
  assert.ok(target.hp<500,id+' does damage');
}
{
  // Vrock spores poison, and the poison keeps hurting.
  const vrock=await stat('vrock|mm'),target=hero(),battle=fight(vrock,target);
  useRechargeAbility(battle,map,vrock,[target],low,'Spores');
  assert.ok(condition(target,'Poisoned')?.repeatDamage);
  assert.equal(target.hp,500);
}
// The dread actions take everyone in range at once, and someone who resists is not asked again.
for (const [id,name,state] of [['ancient white dragon|mm','Frightful Presence','Frightened'],['ghost|mm','Horrifying Visage','Frightened'],
  ['vrock|mm','Stunning Screech','Stunned'],['jackalwere|mm','Sleep Gaze','Asleep'],['scarecrow|mm','Terrifying Glare','Paralyzed'],
  ['vampire|mm','Charm','Charmed']]) {
  const monster=await stat(id),near=hero(),other=hero({name:'Other',x:2,y:3}),battle=fight(monster,near,other);
  assert.ok(readySpecials(battle,map,monster,[near,other]).some(action=>action.name===name),id+' offers '+name);
  monsterAction(battle,map,monster,[near,other],low,name);
  assert.ok(condition(near,state),name+' leaves them '+state);
}
{
  const dragon=await stat('ancient white dragon|mm'),stout=hero(),battle=fight(dragon,stout);
  monsterAction(battle,map,dragon,[stout],high,'Frightful Presence');
  assert.ok(!condition(stout,'Frightened') && stout.inured['Frightful Presence']>0);
}
{
  // A vampire has to hold someone before it can bite them.
  const vampire=await stat('vampire|mm'),target=hero(),battle=fight(vampire,target);
  assert.deepEqual(vampire.multiattack.map(step=>step.name),['Unarmed Strike (Vampire Form Only)','Bite (Bat or Vampire Form Only)']);
  assert.ok(vampire.multiattack[1].names.includes('Unarmed Strike (Vampire Form Only)'));
  assert.equal(vampire.attacks.find(attack=>attack.name.startsWith('Unarmed')).onHit.grab,18);
  assert.equal(vampire.attacks.find(attack=>attack.name.startsWith('Bite')).onHit.heldOnly,true);
}
{
  // Played by the computer, it grabs and then bites.
  const vampire=await stat('vampire|mm',{initiative:200}),target=hero({ac:1,initiative:-5}),battle=fight(vampire,target);
  vampire.spentSpecials={Charm:1};
  runEnemyTurns(battle,map,()=>.6);
  assert.ok(condition(target,'Grappled'),'seized');
  assert.ok(condition(target,'Life Drained'),'bitten');
}
{
  // The mouther's mire holds only until a turn comes round, so a finished fight must not leave it on.
  const stuck=async()=>{
    const mouther=await stat('gibbering mouther|mm',{initiative:-5}),target=hero(),battle=fight(target,mouther);
    addCondition(battle,target,'Mired',12,{source:mouther.id,statusOnly:true,mods:{speedZero:true},until:{when:'start',actor:target.id,round:2}});
    addCondition(battle,target,'Blinded',60,{source:mouther.id,until:{when:'end',actor:mouther.id,round:2}});
    return {mouther,target,battle};
  };
  const ended=await stuck();
  ended.target.prone=true;
  endInitiative(ended.battle);
  assert.equal(ended.target.prone,false,'bitten to the floor, they get up');
  assert.ok(!condition(ended.target,'Mired') && !condition(ended.target,'Blinded'),'ending the fight frees them');
  // A dead mouther takes no more turns, so what waits on its turn ends when that turn is skipped.
  const slain=await stuck();
  slain.battle.actors.push(hero({name:'Wolf',side:'hostile',x:9,y:9}));
  slain.battle.order.push(slain.battle.actors.at(-1).id);
  slain.mouther.hp=0;slain.mouther.dead=true;
  endTurn(slain.battle,middle,slain.target);
  assert.ok(!condition(slain.target,'Blinded'));
}
{
  // Gibbering is a save every turn, shown on screen, and a 5 or 6 can carry the hero out of earshot.
  const mouther=await stat('gibbering mouther|mm',{initiative:-5,x:5,y:5}),target=hero({x:8,y:5,speed:30}),battle=fight(target,mouther);
  // A natural 1 also fumbles, so the direction is whatever the later rolls say: low is east.
  const rolls=list=>()=>list.length ? list.shift() : .01;
  bindAdventureBoard(battle,map);
  endTurn(battle,middle,target);
  // Save 1, d8 5, straight east.
  endTurn(battle,rolls([.001,.55]),mouther);
  assert.ok(condition(target,'Confused'));
  assert.equal(target.y,5);
  assert.ok(target.x>=12,'staggered to '+target.x);
  assert.equal(battle.actionEvents.filter(event=>event.saves?.length).at(-1).outcome,'Staggers off');
  assert.ok(battle.actionEvents.some(event=>event.action.startsWith('Staggers ')));
  // Out of range: no more saves, and the turn is the player's again.
  endTurn(battle,middle,target);
  assert.ok(!condition(target,'Confused'));
  const before=battle.log.length;
  endTurn(battle,middle,mouther);
  assert.ok(!condition(target,'Confused'));
  assert.ok(!battle.log.slice(before).some(entry=>/Gibbering/.test(entry.text ?? entry)));
}
