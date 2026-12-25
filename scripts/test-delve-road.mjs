// The open floor's road: ambushes, tracks, weather and travellers met between the places.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {canStand,distanceFt,makeActor,newBattle} from '../dist/combat.mjs';
import {delveMap,seedDelve,THEMES} from '../dist/delve.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {advanceRoad,roadCard,useRoad} from '../dist/delve-road.mjs';
import {engageEnemy} from '../dist/exploration.mjs';
import {commitRoomState,roomBattle} from '../dist/room-state.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
const frost=THEMES.frost,HIGH=()=>.95,LOW=()=>.05;
const KINDS=['ambush','ambush','blizzard','sledge','stranger','tracks'];

// ---------- what a floor carries ----------
const openers=new Set();
for(let seed=1;seed<=120;seed++){
  const level=1+seed%9,floor=generateFloor({theme:frost,seed,levels:Array(4).fill(level),step:seed%5-2});
  assert.deepEqual(floor.road.map(stop=>stop.kind).sort(),KINDS,'seed '+seed);
  assert.notEqual(floor.road[0].kind,'ambush','the road never opens with an ambush');
  openers.add(floor.road[0].kind);
  for(const stop of floor.road.filter(stop=>stop.kind==='ambush'||stop.kind==='tracks'))
    assert.ok(stop.foes.length&&stop.foes.every(foe=>monsters[foe.name.toLowerCase()+'|mm']),'seed '+seed+': somebody is waiting');
}
assert.equal(openers.size,4);

// ---------- walking it ----------
async function start(seed=3,level=3){
  const map=delveMap({plan:{id:'road-'+seed,seed,step:0,theme:'frost'},levels:Array(4).fill(level)});
  const battle={...newBattle(),actors:[0,1,2,3].map(i=>makeActor({id:'h'+i,name:'Hero '+i,side:'party',x:0,y:0,hp:40,maxHp:40,ac:15,speed:30,level,
    ability:{str:2,dex:2,con:1,wis:2,cha:1},items:[]}))};
  await seedDelve(map,battle,monsters);
  return {map,battle};
}
/** Every wild patch of the floor, with somewhere in it to stand. */
function patches(map,battle){
  const found=new Map();
  for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++){
    const area=map.pixel.area[y][x];
    if(area<map.pixel.rooms.length||found.has(area)||!canStand(battle,battle.actors[0],x,y,map))continue;
    // Somewhere clear of the bands that keep the places.
    if(battle.actors.some(foe=>foe.side==='hostile'&&distanceFt(foe,{x,y})<=90))continue;
    found.set(area,{x,y});
  }
  return [...found.values()];
}
const gather=(map,battle,spot)=>battle.actors.filter(actor=>actor.side==='party').forEach((actor,i)=>Object.assign(actor,{x:spot.x+i%2,y:spot.y+(i>>1),sceneKey:map.key}));
/** Walk into new country until something happens. */
function travel(map,battle){
  for(const spot of patches(map,battle)){
    if(battle.delveRoad.seen.includes(map.pixel.area[spot.y][spot.x]))continue;
    gather(map,battle,spot);
    const found=advanceRoad(battle,map,[spot]);
    if(found)return found;
  }
  return null;
}
const stopKinds=map=>map.pixel.road.map(stop=>stop.kind);
/** Put a chosen stop next in line. */
const skipTo=(map,battle,kind)=>{battle.delveRoad.next=stopKinds(map).indexOf(kind);return battle.delveRoad.next;};

{
  const {map,battle}=await start();
  assert.equal(Object.keys(battle.delveRoad.pool).length,3,'two ambushes and the makers of the tracks wait off the board');
  assert.ok(!battle.actors.some(actor=>actor.id.includes(':road-')));
  // Standing still, or walking the same ground, brings nothing.
  const [first]=patches(map,battle);
  gather(map,battle,first);
  for(let i=0;i<20;i++)assert.equal(advanceRoad(battle,map,[first]),null);
  const found=travel(map,battle);
  assert.ok(found?.card,'new country brings the first event');
  const hero=battle.actors.find(actor=>actor.id==='h0');
  const card=roadCard(battle,map,hero);
  assert.ok(card.fixed&&card.actions.length>1,'a card that wants an answer');
  assert.ok(card.actions.every(action=>action.id.startsWith('road|')&&!action.disabled||/rations/.test(action.label)));
  // Nothing else happens while it waits.
  const before=battle.delveRoad.next;
  travel(map,battle);
  assert.ok(battle.delveRoad.next>=before);
}
{
  const {map,battle}=await start();
  const index=skipTo(map,battle,'ambush');
  const found=travel(map,battle);
  assert.ok(found?.ambush,'an ambush starts a fight');
  const band=battle.actors.filter(actor=>actor.id.includes(':road-'));
  assert.equal(band.length,map.pixel.road[index].foes.length);
  assert.ok(band.every(foe=>distanceFt(foe,found.ambush.hero)<=60&&distanceFt(foe,found.ambush.hero)>=15));
  assert.ok(!battle.delveRoad.pool[index],'they are only met once');
  assert.ok(engageEnemy(battle,map,found.ambush.hero,found.ambush.foe,true),'and it can be fought');
  assert.ok(band.every(foe=>battle.order.includes(foe.id)),'the whole band joins');
  assert.equal(advanceRoad(battle,map,patches(map,battle)),null,'nothing more while they fight');
}
for(const [choice,random,expect] of [['slip',HIGH,'gone'],['slip',LOW,'fight'],['strike',HIGH,'surprise'],['strike',LOW,'fight']]){
  const {map,battle}=await start();
  const index=skipTo(map,battle,'tracks');
  assert.ok(travel(map,battle).card);
  const hero=battle.actors.find(actor=>actor.id==='h0');
  const outcome=useRoad(battle,map,hero,choice,random);
  assert.equal(battle.delveRoad.pending,undefined);
  const band=battle.actors.filter(actor=>actor.id.includes(':road-'));
  if(expect==='gone'){assert.equal(outcome,null);assert.equal(band.length,0);assert.ok(!battle.delveRoad.pool[index]);continue;}
  assert.ok(outcome.ambush&&band.length,choice+' ends in a fight');
  assert.equal(Boolean(outcome.ambush.unaware),expect==='surprise');
  assert.equal(band.every(foe=>foe.conditions?.some(effect=>effect.name==='Surprised')),expect==='surprise');
}
{
  const {map,battle}=await start();
  skipTo(map,battle,'blizzard');
  travel(map,battle);
  const hero=battle.actors.find(actor=>actor.id==='h0'),hp=()=>battle.actors.filter(a=>a.side==='party').map(a=>a.hp);
  useRoad(battle,map,hero,'shelter',HIGH);
  assert.deepEqual(hp(),[40,40,40,40]);
  assert.ok(battle.elapsed>=3600,'an hour passes');
}
{
  const {map,battle}=await start();
  skipTo(map,battle,'blizzard');
  travel(map,battle);
  useRoad(battle,map,battle.actors.find(actor=>actor.id==='h0'),'push',LOW);
  assert.ok(battle.actors.filter(a=>a.side==='party').every(a=>a.hp<40),'pushing through can cost everybody');
}
{
  const {map,battle}=await start();
  skipTo(map,battle,'stranger');
  travel(map,battle);
  const hero=battle.actors.find(actor=>actor.id==='h0');
  assert.ok(roadCard(battle,map,hero).actions[0].disabled,'nothing to share');
  assert.throws(()=>useRoad(battle,map,hero,'feed'));
  hero.items.push({name:'Rations (1 day)',reference:'rations (1 day)|phb',quantity:2});
  useRoad(battle,map,hero,'feed');
  assert.equal(hero.items.find(item=>/Rations/.test(item.name)).quantity,1);
  assert.ok(hero.items.some(item=>item.name==='Potion of Healing'));
  assert.ok(battle.delveNews.some(news=>/of here, about \d+ feet/.test(news.text)),'and they point the way');
  assert.throws(()=>useRoad(battle,map,hero,'ask'),'answered once');
}
{
  const {map,battle}=await start();
  skipTo(map,battle,'sledge');
  travel(map,battle);
  const hero=battle.actors.find(actor=>actor.id==='h0'),spot=battle.delveRoad.pending;
  // From far off the card is dead, and further still the thing is left behind.
  hero.x=spot.x>map.cols/2?spot.x-16:spot.x+16;
  assert.ok(roadCard(battle,map,hero).actions.every(action=>action.disabled));
  assert.throws(()=>useRoad(battle,map,hero,'dig'),/Walk back/);
  gather(map,battle,{x:spot.x>map.cols/2?spot.x-40:spot.x+40,y:spot.y});
  advanceRoad(battle,map,[]);
  assert.equal(battle.delveRoad.pending,undefined);
}
{
  // Every player reads the same road from the saved room.
  const {map,battle}=await start();
  travel(map,battle);
  const loaded=roomBattle(JSON.parse(JSON.stringify(commitRoomState(null,map,battle))),map.key);
  assert.deepEqual(loaded.delveRoad,JSON.parse(JSON.stringify(battle.delveRoad)));
}
console.log('delve road: all passed');
