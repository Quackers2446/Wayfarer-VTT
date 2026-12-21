// Some treasure-room chests are mimics. The lord's, the locked and the hoards never are; the lid is the tell.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {delveMap,seedDelve,THEMES} from '../dist/delve.mjs';
import {openChest,withinChestReach} from '../dist/world-interactions.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
assert.ok(monsters['mimic|mm'],'the delve knows the mimic');

let found=null,plain=0;
for(const key of ['keep','underdark','forge'])for(let seed=1;seed<=60;seed++){
  const floor=generateFloor({theme:THEMES[key],seed,levels:[3,3,3,3]}),label=key+' '+seed;
  for(const chest of floor.chests){
    if(!chest.mimic){plain++;continue;}
    assert.ok(!chest.boss&&!chest.lock&&chest.grade!=='gilded',label+': only a plain chest lies');
    assert.equal(floor.rooms[chest.room].type,'chest',label+': in a treasure room');
    found??={key,seed};
  }
}
assert.ok(found,'some floor has a mimic');
assert.ok(plain>0);

const map=delveMap({plan:{id:'00000000-mimic',seed:found.seed,step:0,theme:found.key},levels:[3,3,3,3]});
const hero=name=>makeActor({id:name,name,side:'party',level:3,hp:60,maxHp:60,ac:15,x:1,y:1,strength:12});
const battle=newBattle();
battle.actors.push(hero('Aria'),hero('Brom'));
await seedDelve(map,battle,monsters);
const lie=map.pixel.chests.find(chest=>chest.mimic),marker=battle.markers.find(entry=>entry.id===lie.id);
assert.ok(marker.mimic&&marker.mimic.name==='Mimic'&&marker.mimic.side==='hostile','the chest holds a mimic');
assert.equal(battle.markers.filter(entry=>entry.mimic).length,map.pixel.chests.filter(chest=>chest.mimic).length);
assert.ok(!battle.actors.some(actor=>actor.name==='Mimic'),'it is not on the board until opened');

const [aria]=battle.actors;
battle.actors=[aria,battle.actors[1]];
// Beside it, even on a diagonal, is close enough.
Object.assign(aria,{x:lie.x+1,y:lie.z+1,sceneKey:map.key});
Object.assign(aria,{x:lie.x+1,y:lie.z});
for(const door of battle.wallData.doors)door.state='open';
assert.ok(withinChestReach(battle,aria,marker,map),'one step away reaches the chest');
Object.assign(aria,{x:lie.x+4,y:lie.z});
assert.ok(!withinChestReach(battle,aria,marker,map),'four steps away does not');

Object.assign(aria,{x:lie.x+1,y:lie.z});
openChest(battle,aria,marker,map);
const mimic=battle.actors.find(actor=>actor.name==='Mimic');
assert.ok(mimic&&mimic.x===lie.x&&mimic.y===lie.z,'the mimic takes the chest\'s square');
assert.ok(!battle.markers.some(entry=>entry.id===lie.id),'the chest is gone');
assert.ok(aria.conditions?.some(effect=>effect.name==='Grappled'&&effect.grappler===mimic.id),'it holds on to whoever opened it');
assert.ok(battle.round>0&&battle.order.includes(mimic.id)&&battle.order.includes(aria.id),'and the fight is on');
assert.ok(battle.delveNews?.some(news=>news.name==='Mimic!'),'everyone is told');

// An honest chest still just opens.
{
  const honest=map.pixel.chests.find(chest=>!chest.mimic&&!chest.boss&&!chest.lock);
  if(honest){
    const real=battle.markers.find(entry=>entry.id===honest.id);
    const fresh=newBattle();Object.assign(fresh,{wallData:battle.wallData,markers:[real],terrain:battle.terrain,features:[]});
    const brom=hero('Cora');Object.assign(brom,{x:honest.x+1,y:honest.z,sceneKey:map.key});fresh.actors.push(brom);
    openChest(fresh,brom,real,map);
    assert.ok(!real.sealed&&!fresh.actors.some(actor=>actor.name==='Mimic'),'an honest chest opens');
  }
}
console.log('test-mimics: ok');
