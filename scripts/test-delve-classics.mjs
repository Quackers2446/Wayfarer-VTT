import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyDamage,currentActor,endTurn,joinInitiative,makeActor,newBattle,rollStrike,startInitiative} from '../dist/combat.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {keep} from '../dist/dungeon-rooms-keep.mjs';
import {underdark} from '../dist/dungeon-rooms-underdark.mjs';
import {forge} from '../dist/dungeon-rooms-forge.mjs';
import {frost} from '../dist/dungeon-frost.mjs';
import {monsterTile} from '../dist/pixel/monster-tiles.mjs';
import {hold} from '../dist/dungeon-hold.mjs';
import {delveMap,seedDelve} from '../dist/delve.mjs';
import {bossesOf} from '../dist/delve-finale-data.mjs';
import {delvePatrol,delveRestPolicy} from '../dist/delve-rest-encounters.mjs';

const {monsters}=JSON.parse(readFileSync(new URL('../dist/rest-encounters.json',import.meta.url)));
const rating=cr=>{const text=String(cr?.cr??cr);const [a,b]=text.split('/');return b?a/b:Number(a);};

// The older delves keep their own tenants: only a few newcomers, and only where they belong.
const NEWCOMERS={keep:['Gelatinous Cube','Black Pudding'],
  underdark:['Gelatinous Cube','Minotaur','Basilisk','Spectator','Black Pudding','Troll','Otyugh'],
  forge:['Earth Elemental'],frost:['Ogre','Troll','Young White Dragon']};
for(const [theme,names] of Object.entries(NEWCOMERS))for(const name of names)
  assert(({keep,underdark,forge,frost})[theme].monsters.some(monster=>monster.name===name),theme+' has '+name);
for(const name of ['Hobgoblin','Bugbear'])assert(!underdark.monsters.some(monster=>monster.name===name),name+' stays out of the Underdark');

// The Broken Hold: the classics, each on a floor that explains them.
for(const theme of [keep,underdark,forge,frost,...hold.storeys]){
  const label=theme.storey??theme.id,names=theme.monsters.map(monster=>monster.name);
  assert.equal(new Set(names).size,names.length,label+' lists nothing twice');
  for(const monster of theme.monsters){
    const data=monsters[monster.name.toLowerCase()+'|mm'];
    assert(data,monster.name+' has a stat block');
    assert.equal(rating(data.cr),monster.cr,monster.name+' rating');
    const size=data.size?.[0];
    assert.equal(monster.size??'M',size==='L'||size==='H'?size:'M',monster.name+' size');
  }
}
for(const storey of hold.storeys){
  const met=new Set();
  for(const level of [1,3,5,7,9])for(let seed=1;seed<=60;seed++)
    for(const foe of generateFloor({theme:storey,seed:seed*7919,levels:[level,level,level,level],step:seed%3}).foes)met.add(foe.name);
  assert.deepEqual(storey.monsters.map(monster=>monster.name).filter(name=>!met.has(name)),[],storey.name+' never fields some of its tenants');
}

// A whole run: three floors of its own, each with its own people, rest wanderers and a named lord at the bottom.
for(const boss of bossesOf('hold'))for(const level of [1,3,6,11]){
  const plan={id:'bbbbbbbb-1111-2222-3333-444444444444',seed:level*131,step:0,theme:'hold',boss:boss.id},levels=Array(4).fill(level);
  let map=delveMap({plan,levels});
  const lords=[];
  for(let depth=1;depth<=3;depth++){
    if(depth>1)map=delveMap({plan,levels,depth,faced:map.delveFaced});
    const storey=hold.storeys[depth-1];
    assert.equal(map.pixel.storey,storey.storey);
    assert.equal(map.delveTheme,'hold');
    assert.equal(map.delveFloors,3);
    assert(map.title.startsWith(storey.name),map.title);
    assert.equal(delveRestPolicy(map).caption,storey.name+' wanderers');
    for(const row of delveRestPolicy(map).rows.filter(row=>row.groups))
      delvePatrol(map,[{level:20},{level:20},{level:20},{level:20}],row);
    lords.push(map.pixel.foes.find(foe=>foe.leader));
  }
  assert.equal(new Set(lords.map(lord=>lord.nickname)).size,3,lords.map(lord=>lord.nickname).join());
  assert.equal(lords[2].nickname,boss.boss);
  const battle=newBattle();
  battle.actors.push(makeActor({id:'a',name:'Aria',side:'party',level,hp:40,maxHp:40,x:1,y:1}));
  await seedDelve(map,battle,monsters);
  assert(battle.actors.some(actor=>actor.delveFinale&&actor.name===boss.boss),boss.boss+' stands at the bottom');
}

// Their tricks, in a real turn.
const map={module:'training',key:'classics',title:'Classics',cols:14,rows:6,size:70,offsetX:0,offsetY:0,width:980,height:420,regions:[]};
const has=(actor,name)=>actor.conditions?.find(effect=>effect.name===name);
async function fight(name,{x=4}={}){
  const foe=await creatureActor({name,source:'MM',data:monsters[name.toLowerCase()+'|mm'],side:'hostile'});
  Object.assign(foe,{id:'foe',x,y:2,initiative:1,initiativeRoll:1});
  const hero=makeActor({id:'hero',name:'Hero',side:'party',x:3,y:2,hp:300,maxHp:300,ac:10,initiative:20,initiativeRoll:20,speed:30,strength:14,
    ability:{str:2,dex:0,con:0,wis:0,cha:0},attacks:[{name:'Club',bonus:4,damage:'1d4+2',type:'bludgeoning',reach:5}]});
  const battle={...newBattle(),manual:true,walls:[],doors:[],actors:[foe,hero]};
  joinInitiative(battle,foe);joinInitiative(battle,hero);
  startInitiative(battle,()=>.5);
  Object.assign(hero,{conditions:[],inured:{}});
  assert.equal(currentActor(battle).id,'hero');
  const monsterTurn=random=>{endTurn(battle,random);runEnemyTurns(battle,map,random);};
  return {battle,foe,hero,monsterTurn};
}
/** A hit, then a failed save: high for the attack, low for everything after it. */
const hitThenFail=()=>{let n=0;return ()=>n++?.05:.7;};
const logged=(battle,pattern)=>battle.log.some(entry=>pattern.test(entry.text??entry));
const HIT=()=>.7,FAIL=()=>.05;

{
  const {hero,monsterTurn}=await fight('Gelatinous Cube');
  monsterTurn(HIT);
  assert.equal(has(hero,'Grappled')?.escape.dc,12,'the cube engulfs what it strikes');
}
{
  const {battle,hero,monsterTurn}=await fight('Harpy',{x:9});
  monsterTurn(FAIL);
  assert(has(hero,'Charmed')&&logged(battle,/Luring Song/),'the song takes hold');
}
{
  const {hero,monsterTurn,battle}=await fight('Basilisk',{x:8});
  monsterTurn(HIT);
  endTurn(battle,FAIL);runEnemyTurns(battle,map,FAIL);
  assert(logged(battle,/Petrifying Gaze/),'the gaze is rolled at the start of the hero’s turn');
}
{
  const {battle,hero,monsterTurn}=await fight('Spectator',{x:9});
  monsterTurn(FAIL);
  assert(has(hero,'Paralyzed')&&logged(battle,/Paralyzing Ray/),'the first ray holds');
}
{
  const {battle,foe,hero,monsterTurn}=await fight('Spectator',{x:9});
  foe.spentSpecials={'Paralyzing Ray':1,'Fear Ray':1};
  monsterTurn(FAIL);
  assert(logged(battle,/Wounding Ray/)&&hero.hp<hero.maxHp,'then it wounds');
  assert(!hero.conditions?.length,'a wounding ray leaves nothing behind');
  const after=hero.hp;endTurn(battle,FAIL);runEnemyTurns(battle,map,FAIL);
  assert(hero.hp<after,'and keeps wounding');
}
{
  const {battle,foe,hero,monsterTurn}=await fight('Displacer Beast');
  monsterTurn(HIT);
  assert(has(foe,'Displaced'),'it shimmers');
  assert.match(rollStrike(battle,hero,foe,hero.attacks[0],{map},HIT).roll.breakdown,/^\d+\/\d+/,'two dice: blows at it are at a disadvantage');
  applyDamage(battle,foe,3,'bludgeoning',FAIL);
  assert(!has(foe,'Displaced'),'a blow steadies it');
}
for(const name of ['Goblin Boss','Hobgoblin Captain','Bugbear','Owlbear','Gelatinous Cube','Displacer Beast','Troll','Otyugh','Orog','Half-Ogre (Ogrillon)'])
  assert(monsterTile({side:'hostile',name,statName:name}),name+' has a sprite');
console.log('Delve classics: the Broken Hold, the older delves and the new powers pass.');
