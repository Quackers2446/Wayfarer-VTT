// Dragon's Forge: its rooms, who lives there, the sleeper on the hoard, lava, and fire that answers back.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {applyDamage,condition,enterSquare,makeActor,newBattle} from '../dist/combat.mjs';
import {delveMap,seedDelve} from '../dist/delve.mjs';
import {checkRoom,variants} from '../dist/dungeon-rooms.mjs';
import {forge} from '../dist/dungeon-rooms-forge.mjs';
import {keep} from '../dist/dungeon-rooms-keep.mjs';
import {underdark} from '../dist/dungeon-rooms-underdark.mjs';
import {DIFFICULTIES,floorTerrain,generateFloor,roomFloor} from '../dist/dungeon-generator.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';
import {noticesEnemy} from '../dist/exploration.mjs';
import {forcedMove} from '../dist/forced-movement.mjs';
import {heatedBody} from '../dist/monster-specials.mjs';
import {creep,besideSleeper,rummage,sleeperDC,slumbers} from '../dist/sleepers.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
const rating=cr=>{const [a,b]=String(cr?.cr??cr).split('/');return b?a/b:Number(a);};
// Every room holds up however the generator turns it.
for(const room of forge.rooms)for(const shape of variants(room))assert.deepEqual(checkRoom(shape),[],room.id);
for(const monster of [...forge.monsters,...forge.sleepers]){
  const data=monsters[monster.name.toLowerCase()+'|mm'];
  assert.ok(data,monster.name+' has a stat block');
  assert.equal(rating(data.cr),monster.cr,monster.name+' rating');
}
for(const name of ['magma mephit','hell hound','black dragon wyrmling','red dragon wyrmling','young red dragon'])
  assert.ok(monsters[name+'|mm'].rechargeActions?.length,name+' has its breath');

for(const room of forge.rooms){
  assert.deepEqual(checkRoom(room),[],room.id);
  roomFloor({theme:forge,room});
}

// Every floor has one hoard sleeper (guarded rooms have their own), on open ground in a hoard room with a gilded chest, and in no fight.
const slept=new Set();
for(const level of [1,4,9])for(const {step} of DIFFICULTIES)for(let seed=1;seed<=30;seed++){
  const floor=generateFloor({theme:forge,seed,levels:[level,level,level,level],step}),label=level+'/'+step+'/'+seed;
  const sleepers=floor.foes.filter(foe=>foe.asleep&&!foe.dozing&&floor.rooms[foe.room].type!=='puzzle');
  assert.equal(sleepers.length,1,label);
  const [sleeper]=sleepers,side=sleeper.size==='L'?2:1;
  slept.add(sleeper.name);
  for(let dz=0;dz<side;dz++)for(let dx=0;dx<side;dx++){
    assert.ok('.g'.includes(floor.grid[sleeper.z+dz][sleeper.x+dx]),label+' the sleeper has room');
    assert.equal(floor.area[sleeper.z+dz][sleeper.x+dx],sleeper.room,label);
  }
  assert.equal(floor.chests.find(chest=>chest.room===sleeper.room).grade,'gilded',label);
  assert.ok(!floor.fights.some(fight=>fight.room===sleeper.room),label);
  assert.ok(floor.foes.some(foe=>foe.leader),label+' has a lord');
  assert.ok(Object.values(floorTerrain(floor)).includes('chasm')||!floor.grid.join('').includes('~'));
}
assert.deepEqual([...slept].sort(),['Black Dragon Wyrmling','Red Dragon Wyrmling','Young Red Dragon']);

// Nothing is dropped about on its own: what stands along a wall comes as a set that shares it.
for(const theme of [keep,underdark,forge])for(let seed=1;seed<=60;seed++){
  const floor=generateFloor({theme,seed,levels:[3,3,3,3]}),sets=floor.props.filter(prop=>prop.set);
  assert.ok(sets.length,theme.id+' is dressed');
  for(const prop of sets){
    const label=theme.id+'/'+seed+' '+prop.kind;
    assert.equal(floor.grid[prop.z+prop.dz]?.[prop.x+prop.dx]??'#','#',label+' has its back to a wall');
    assert.ok(theme.dress[floor.rooms[prop.room].id].includes(prop.set),label+' belongs in this room');
    assert.ok(sets.some(other=>other!==prop&&other.set===prop.set&&Math.abs(other.x-prop.x)+Math.abs(other.z-prop.z)===1),label+' is not alone');
    assert.ok(!floor.start.some(([x,z])=>x===prop.x&&z===prop.z),label+' leaves the party room');
    assert.ok(prop.kind!=='keg'||floor.rooms[prop.room].type!=='entrance',label+': no powder beside the way in');
  }
}

// Seeded into a game: asleep, unnoticed, and there to be crept past.
const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:60,maxHp:60,ac:15,x:1,y:1,...extra});
// A seed whose floor has a room with fire vents in it.
let seed=1;
while(!generateFloor({theme:forge,seed,levels:[3,3,3,3]}).props.some(prop=>prop.kind==='vent'))seed++;
async function opened(){
  const map=delveMap({plan:{id:'00000000-forge',seed,step:0,theme:'forge'},levels:[3,3,3,3]});
  const battle=newBattle();
  battle.actors.push(hero('Aria'),hero('Brom'));
  await seedDelve(map,battle,monsters);
  const hoard=map.pixel.foes.find(foe=>foe.asleep&&!foe.dozing),sleeper=battle.actors.find(actor=>actor.id===map.pixel.id+':'+hoard.id),[aria,brom]=battle.actors;
  return {map,battle,sleeper,aria,brom};
}
const beside=(hero,sleeper,squares)=>Object.assign(hero,{x:sleeper.x-squares,y:sleeper.y});
const sure=()=>.999,clumsy=()=>0;
{
  const {map,battle,aria}=await opened();
  const vent=map.pixel.props.find(prop=>prop.kind==='vent');
  const hp=aria.hp;
  aria.antimagic=true;
  enterSquare(battle,aria,vent.x,vent.z,map,clumsy);
  assert.ok(aria.hp<hp,'A failed save against a physical fire vent deals damage inside Antimagic Field');
  assert.ok(battle.actionEvents.some(event=>event.kind==='hazard'&&event.action.startsWith('Fire vents')));
}
{
  const {map,battle,sleeper,aria}=await opened();
  assert.ok(slumbers(sleeper));
  assert.ok(battle.spellZones.some(zone=>zone.name==='Fire vents'),'the vents are live');
  // Coins underfoot are tried on their own, below.
  const coins=map.pixel.props.filter(prop=>prop.kind==='coins');
  assert.ok(coins.length);
  map.pixel.props=map.pixel.props.filter(prop=>prop.kind!=='coins');
  beside(aria,sleeper,3);
  assert.ok(!noticesEnemy(battle,map,aria,sleeper),'a sleeper starts no fight');
  assert.equal(creep(battle,map,aria,clumsy),null);
  assert.deepEqual(sleeper.sleeper.heard,[],'three squares off, nothing to hear');
  beside(aria,sleeper,2);
  assert.ok(besideSleeper(battle,aria,{x:aria.x,y:aria.y}));
  assert.equal(creep(battle,map,aria,sure),null);
  assert.ok(slumbers(sleeper));
  const tested=sleeper.sleeper.heard.length;
  creep(battle,map,aria,clumsy);
  assert.equal(sleeper.sleeper.heard.length,tested,'one check for each deed, not one for each look');
  // A lid across the room is heard by one who fumbles it.
  assert.equal(rummage(battle,aria,{id:'chest-x'},clumsy),sleeper);
  assert.ok(!slumbers(sleeper));
  assert.equal(sleeper.sleeper.wokenBy,'Aria');
  assert.match(sleeper.sleeper.news,/Stealth \d+ vs \d+.*wakes/);
  assert.ok(sleeperDC(sleeper)<sleeper.passivePerception);
  assert.ok(noticesEnemy(battle,map,aria,sleeper),'awake, it is a foe like any other');
}
{
  // A slither of coins carries further than a footstep.
  const {map,battle,sleeper,aria}=await opened();
  const far=map.pixel.props.find(prop=>prop.kind==='coins'&&Math.max(Math.abs(prop.x-sleeper.x),Math.abs(prop.z-sleeper.y))>2);
  Object.assign(aria,{x:far.x,y:far.z});
  assert.equal(creep(battle,map,aria,clumsy),sleeper);
}
{
  // Coming close clumsily wakes it too, and a hurt sleeper wakes whatever anyone rolled.
  const {map,battle,sleeper,aria,brom}=await opened();
  beside(brom,sleeper,2);
  assert.equal(creep(battle,map,brom,clumsy),sleeper);
  const second=await opened();
  applyDamage(second.battle,second.sleeper,3,'slashing');
  assert.ok(!condition(second.sleeper,'Asleep'));
}
{
  // Still asleep when its turn comes round: it spends the turn waking.
  const {map,battle,sleeper,aria}=await opened();
  beside(aria,sleeper,1);
  Object.assign(battle,{round:1,turn:0,order:[sleeper.id,aria.id]});
  runEnemyTurns(battle,map,sure);
  assert.ok(!slumbers(sleeper));
  assert.ok(battle.log.some(line=>/wakes to the noise/.test(line)));
  assert.equal(aria.hp,aria.maxHp);
}

// Lava: a lesser foe shoved in is gone; a hero drags themself out burned.
{
  const {map,battle,aria}=await opened();
  const [x,y]=Object.entries(battle.terrain).filter(([,value])=>value==='chasm').map(([key])=>key.split(':').map(Number))
    .find(([x,y])=>map.pixel.grid[y][x-1]==='.');
  const kobold=await creatureActor({name:'Kobold',source:'MM',side:'hostile',data:monsters['kobold|mm']});
  Object.assign(kobold,{id:'victim',x:x-1,y,sceneKey:map.key});
  Object.assign(aria,{x:x-2,y});
  battle.actors=[aria,kobold];
  forcedMove(battle,kobold,aria,5,map);
  assert.ok(kobold.dead);
  assert.ok(battle.log.some(line=>/goes into the lava and is gone/.test(line)));
  const hound=await creatureActor({name:'Hell Hound',source:'MM',side:'hostile',data:monsters['hell hound|mm']});
  Object.assign(hound,{id:'hound',x:x-1,y,sceneKey:map.key});
  battle.actors=[aria,hound];
  forcedMove(battle,hound,aria,5,map);
  assert.ok(!hound.dead&&hound.hp===hound.maxHp,'a hell hound swims in it');
  battle.actors=[aria];
  Object.assign(aria,{x:x-1,y,hp:60});
  forcedMove(battle,aria,{x:x-2,y},5,map,{random:()=>.5});
  assert.ok(aria.hp<60&&aria.prone);
  assert.ok(battle.log.some(line=>/goes into the lava and drags themself out/.test(line)));
}

// A magma mephit bursts as it dies; a salamander burns whoever lays a blade on it.
{
  const battle=newBattle(),aria=hero('Aria',{x:4,y:4});
  const made=async(name,id,x)=>Object.assign(await creatureActor({name,source:'MM',side:'hostile',data:monsters[name.toLowerCase()+'|mm']}),{id,x,y:4});
  const mephit=await made('Magma Mephit','mephit',5),snake=await made('Fire Snake','snake',3),far=hero('Brom',{x:12,y:4});
  battle.actors.push(aria,mephit,snake,far);
  applyDamage(battle,mephit,100,'cold',false,()=>0,aria);
  assert.ok(mephit.dead);
  assert.ok(aria.hp<60,'the burst reaches the next square');
  assert.equal(far.hp,60);
  const before=aria.hp;
  heatedBody(battle,aria,snake,{name:'Longsword'},{random:()=>.5});
  assert.ok(aria.hp<before);
  const after=aria.hp;
  heatedBody(battle,aria,snake,{name:'Longbow',normalRange:150},{random:()=>.5});
  assert.equal(aria.hp,after,'an arrow is not a touch');
}
console.log('forge ok');
