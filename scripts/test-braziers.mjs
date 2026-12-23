// Gloom: some rooms stand black until someone lights the cold braziers in them.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle,startInitiative} from '../dist/combat.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {delveMap,seedDelve,THEMES} from '../dist/delve.mjs';
import {burningBrazierAt,coldBrazierAt,kick,kindle} from '../dist/delve-objects.mjs';
import {perceivedLight,sceneLighting} from '../dist/adventure-lighting.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));

for(const key of ['keep','forge'])for(let seed=1;seed<=40;seed++){
  const floor=generateFloor({theme:THEMES[key],seed,levels:[3,3,3,3]}),label=key+' '+seed;
  for(const room of floor.gloom??[]){
    const cold=floor.props.filter(prop=>prop.room===room&&prop.kind==='brazier');
    assert.ok(cold.length>=2&&cold.every(prop=>prop.cold),label+': every brazier in a dark room is cold');
    assert.ok(floor.sconces.every(lamp=>floor.area[lamp.z][lamp.x]!==room),label+': no lamps on its walls');
    assert.match(floor.rooms[room].text,/cold braziers/,label);
  }
  assert.ok(floor.props.filter(prop=>prop.cold).every(prop=>floor.gloom.includes(prop.room)),label+': cold only where it is dark');
}

const hero=name=>makeActor({id:name,name,side:'party',level:3,hp:60,maxHp:60,ac:15,x:1,y:1});
const map=delveMap({plan:{id:'00000000-gloom',seed:2,step:0,theme:'keep'},levels:[3,3,3,3]});
const battle=newBattle();
battle.actors.push(hero('Aria'),hero('Brom'));
await seedDelve(map,battle,monsters);
const [aria]=battle.actors,floor=map.pixel;
const open=(x,z)=>'.c'.includes(floor.grid[z]?.[x]??'#');
const brazier=floor.props.find(prop=>floor.gloom.includes(prop.room)&&prop.kind==='brazier'&&
  [[1,0],[0,1]].some(([dx,dz])=>open(prop.x-dx,prop.z-dz)&&open(prop.x+dx,prop.z+dz)));
assert.ok(brazier,'the fixture needs space on both sides for its coals');
const room=brazier.room;
const [dx,dz]=open(brazier.x-1,brazier.z)&&open(brazier.x+1,brazier.z)?[1,0]:[0,1];
assert.ok(aria.items.some(item=>item.name==='Torch'),'the party is given torches');
assert.equal(sceneLighting(battle,map).regions['room-'+room],'dark');
const where={x:brazier.x,y:brazier.z};
Object.assign(aria,{x:brazier.x+dx,y:brazier.z+dz});
assert.equal(perceivedLight(battle,map,{...aria,x:aria.x+15},where),'dark','a cold room is black');
assert.ok(coldBrazierAt(battle,map,brazier.x,brazier.z));
// Far away, it cannot be lit.
const far=makeActor({id:'Far',name:'Far',side:'party',level:3,hp:20,maxHp:20,ac:10,x:brazier.x+12,y:brazier.z});
assert.throws(()=>kindle(battle,map,far,where),/beside it/);
kindle(battle,map,aria,where);
assert.ok(battle.lit[brazier.x+':'+brazier.z]);
assert.equal(coldBrazierAt(battle,map,brazier.x,brazier.z),null,'it is lit now');
assert.equal(perceivedLight(battle,map,{...aria,x:aria.x+15},where),'bright','and the room is not');
assert.throws(()=>kindle(battle,map,aria,where),/nothing there/);

// Kick it over: the coals fall beyond it, the light goes with it, and it cannot be lit again.
{
  const victim=makeActor({id:'coals-victim',name:'Coals victim',side:'hostile',x:brazier.x-dx,y:brazier.z-dz,hp:100,maxHp:100});
  battle.actors.push(victim);
  const hp=victim.hp;
  assert.ok(burningBrazierAt(battle,map,brazier.x,brazier.z));
  kick(battle,map,aria,where,()=>0);
  assert.ok(battle.kicked[brazier.x+':'+brazier.z]);
  assert.equal(burningBrazierAt(battle,map,brazier.x,brazier.z),null);
  assert.equal(coldBrazierAt(battle,map,brazier.x,brazier.z),null,'and it stays out');
  assert.ok(victim.hp<hp,'the coals burn whoever is beyond it');
  assert.equal(perceivedLight(battle,map,{...aria,x:aria.x+15},where),'dark','the room goes black again');
  assert.ok(battle.spellZones.some(zone=>zone.name==='Burning coals'),'and the coals go on burning');
}

// In a fight, it costs a bonus action.
const second=floor.props.find(prop=>prop.room===room&&prop.kind==='brazier'&&prop.cold&&!battle.lit[prop.x+':'+prop.z]);
const foe=battle.actors.find(actor=>actor.side==='hostile');
Object.assign(aria,{x:second.x+(floor.grid[second.z][second.x+1]==='.'?1:-1),y:second.z});
Object.assign(battle.actors[1],{x:aria.x,y:aria.y+1});
Object.assign(foe,{x:aria.x+3,y:aria.y});
startInitiative(battle,()=>.5,null,map);
const turn=battle.actors.find(actor=>actor.id===battle.order[battle.turn]);
if(turn.side==='party'){
  Object.assign(turn,{x:aria.x,y:aria.y});
  kindle(battle,map,turn,{x:second.x,y:second.z});
  assert.ok(battle.bonusUsed||battle.sharedTurns?.[turn.id]?.bonusUsed,'a bonus action');
}
console.log('test-braziers: ok');
