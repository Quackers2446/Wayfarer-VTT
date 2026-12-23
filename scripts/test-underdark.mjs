// The Underdark: its rooms, its drops and spores, and picking it at the delve board.
import assert from 'node:assert/strict';
import {sceneLighting,sceneLightSources} from '../dist/adventure-lighting.mjs';
import {validAdventureLighting} from '../dist/adventure-schema.mjs';
import {noticesEnemy} from '../dist/exploration.mjs';
import {readFile} from 'node:fs/promises';
import {canStand,exploreToken,makeActor,newBattle,previewMovement} from '../dist/combat.mjs';
import {checkRoom,variants} from '../dist/dungeon-rooms.mjs';
import {underdark} from '../dist/dungeon-rooms-underdark.mjs';
import {adjustedXP,floorTerrain,generateFloor,roomFloor,DIFFICULTIES} from '../dist/dungeon-generator.mjs';
import {floorMap} from '../dist/floor-map.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {forcedMove} from '../dist/forced-movement.mjs';
import {crossesMapWall} from '../dist/map-walls.mjs';
import {delveDeparture,delveMap,delveState,seedDelve,setDelveReady} from '../dist/delve.mjs';
import {delveReceipt,finishDelve,saveDelveResult} from '../dist/delve-result.mjs';
import {driftwoodMap} from '../dist/driftwood-tavern.mjs';
import {seedYpHubScene} from '../dist/hub-quests.mjs';
import {performTavernChoice,tavernConversation} from '../dist/tavern-life.mjs';
import {actorPartyId} from '../dist/parties.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:24,maxHp:24,ac:15,x:1,y:1,...extra});

// Every room is usable however it is turned, and every kind the generator asks for exists.
for(const room of underdark.rooms)for(const shape of variants(room))assert.deepEqual(checkRoom(shape),[],room.id);
assert.equal(new Set(underdark.rooms.map(room=>room.id)).size,underdark.rooms.length,'ids are unique');
for(const type of ['entrance','fight','elite','chest','shrine','boss'])assert.ok(underdark.rooms.some(room=>room.type===type),type);

// Monsters are ones the game can field, at the rating and size the generator believes.
for(const monster of underdark.monsters){
  const data=monsters[monster.name.toLowerCase()+'|mm'];
  assert.ok(data,monster.name+' has a stat block');
  const [a,b]=String(data.cr?.cr??data.cr).split('/');
  assert.equal(b?a/b:Number(a),monster.cr,monster.name+' rating');
  assert.equal(data.size.includes('L'),monster.size==='L',monster.name+' size');
  const actor=await creatureActor({name:monster.name,source:'MM',data});
  assert.ok(actor.attacks.length,monster.name+' can attack after its stat block is loaded');
}

/** A floor as the game holds it, every door open. */
function played(floor){
  const map=floorMap(floor,{module:'Delve',key:floor.id,id:floor.id}),wallData=structuredClone(map.wallData);
  for(const door of wallData.doors)door.state='open';
  const battle=Object.assign(newBattle(),{terrain:floorTerrain(floor),wallData});
  return {map,battle};
}

// Fights stay near their budget, as the Keep's do.
for(let seed=1;seed<=400;seed++){
  const levels=Array(2+seed%5).fill(1+seed%9),floor=generateFloor({theme:underdark,seed,levels,step:seed%5-2});
  for(const {room,target} of floor.fights){
    const worth=adjustedXP(floor.foes.filter(foe=>foe.room===room).map(foe=>foe.cr),levels.length);
    assert.ok(worth<target*1.6,'seed '+seed+': a fight worth '+worth+' against a budget of '+target);
  }
}

// Floors: everything can be walked to without jumping, and big creatures have their four squares.
for(let seed=1;seed<=200;seed++){
  const levels=Array(2+seed%5).fill(1+seed%9),step=seed%5-2,label='seed '+seed;
  const floor=generateFloor({theme:underdark,seed,levels,step}),{map,battle}=played(floor);
  assert.equal(floor.theme,'underdark');
  assert.equal(floor.foes.filter(foe=>foe.leader).length,1,label+': one lord');
  const walker=hero('walker'),seen=new Set([floor.start[0].join()]),queue=[floor.start[0]];
  for(const [x,y] of queue)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const next=[x+dx,y+dy];
    if(seen.has(next.join())||!canStand(battle,walker,...next,map)||crossesMapWall(map,{x,y},{x:next[0],y:next[1]},battle))continue;
    seen.add(next.join());queue.push(next);
  }
  const taken=new Set(floor.start.map(cell=>cell.join()));
  for(const foe of floor.foes){
    const side=foe.size==='L'?2:1;
    assert.ok(seen.has(foe.x+','+foe.z),label+': '+foe.nickname+' is cut off');
    for(let dx=0;dx<side;dx++)for(let dz=0;dz<side;dz++){
      const x=foe.x+dx,z=foe.z+dz,id=x+','+z;
      assert.ok(!taken.has(id),label+': two creatures on '+id);taken.add(id);
      assert.ok(floor.grid[z][x]==='.'||floor.grid[z][x]==='c',label+': '+foe.nickname+' stands in '+floor.grid[z][x]);
      assert.equal(floor.area[z][x],foe.room,label+': '+foe.nickname+' is in its room');
    }
  }
  for(const chest of floor.chests)assert.ok([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>seen.has((chest.x+dx)+','+(chest.z+dz))),label+': chest out of reach');
}
for(let level=1;level<=20;level+=3)for(const {step} of DIFFICULTIES)
  assert.equal(generateFloor({theme:underdark,seed:level*10+step,levels:[level,level,level],step}).foes.filter(foe=>foe.leader).length,1);

// The drop itself: not walked into, leapt over, and deadly to be shoved into.
{
  const room={id:'rift',name:'Rift',theme:'underdark',type:'fight',size:'medium',text:'',grid:[
    '#########',
    '#...~...#',
    '#...~...#',
    'D.......D',
    '#########']};
  const floor=roomFloor({theme:underdark,room}),{map,battle}=played(floor);
  // Room squares sit one in from the floor's edge: the drop is at x 5, y 2 and 3.
  assert.equal(floor.grid[2][5],'~');assert.equal(battle.terrain['5:2'],'chasm');
  const aria=hero('Aria',{x:4,y:2,ability:{str:2}});
  battle.actors.push(aria);
  assert.equal(canStand(battle,aria,5,2,map),false,'nobody stands on air');
  assert.equal(previewMovement(battle,aria,5,2,map),null);
  assert.equal(previewMovement(battle,aria,5,2,map,{jump:true}),null,'nor lands on it');
  assert.ok(previewMovement(battle,aria,6,2,map,{jump:true}),'but leaps across');
  assert.ok(previewMovement(battle,aria,6,2,map).cost>10,'walking goes round');
  assert.ok(canStand(battle,{...aria,flySpeed:30},5,2,map),'a flyer hangs over it');

  const foe=(id,extra)=>makeActor({id,name:id,side:'hostile',hp:40,maxHp:40,ac:12,x:4,y:3,cr:1,...extra});
  const push=target=>{
    battle.actors=[aria,target];Object.assign(aria,{x:3,y:3,xp:0});
    Object.assign(battle,{round:1,turn:0,order:['Aria',target.id],encounterParticipants:['Aria',target.id]});
    return forcedMove(battle,target,aria,5,map,{random:()=>.5});
  };
  const minion=foe('minion');
  assert.equal(push(minion),5);
  assert.ok(minion.dead&&minion.x===null,'gone into the dark');
  assert.ok(aria.xp>0,'and it counts as a kill');
  for(const [who,target] of [['a lord',foe('lord',{catchesLedges:true})],['a hero',hero('Brom',{x:4,y:3})]]){
    assert.equal(push(target),5,who);
    assert.ok(!target.dead&&target.hp<target.maxHp&&target.prone,who+' catches the ledge, hurt');
    assert.deepEqual([target.x,target.y],[4,3]);
  }
  const bat=foe('bat',{flySpeed:30});
  push(bat);
  assert.deepEqual([bat.x,bat.y,bat.hp],[5,3,40],'a flyer is only moved');
}

// The board sends a party either way, and remembers which.
const hub=()=>{
  const battle=newBattle();
  battle.actors.push(hero('Aria',{x:12,y:2}),hero('Brom',{x:11,y:2}));
  battle.controllers={Aria:'ana',Brom:'ben'};
  seedYpHubScene(driftwoodMap,battle);
  return battle;
};
{
  const battle=hub(),[aria,brom]=battle.actors;
  const before=tavernConversation(battle,driftwoodMap,aria,'delve-board');
  assert.ok(before.choices.some(choice=>choice.id==='delve-theme:underdark'&&choice.label==='Delve the Underdark instead'));
  setDelveReady(battle,aria,true);
  performTavernChoice(battle,driftwoodMap,brom,'delve-board','delve-theme:underdark','Delve the Underdark instead');
  assert.equal(delveState(battle,actorPartyId(aria)).ready.length,0,'a new destination asks everyone again');
  const after=tavernConversation(battle,driftwoodMap,aria,'delve-board');
  assert.match(after.text,/^The Underdark/);
  assert.ok(after.choices.some(choice=>choice.label==='Delve the Count’s Keep instead'));
  setDelveReady(battle,aria,true);
  const plan=setDelveReady(battle,brom,true,()=>.4),departure=delveDeparture(battle,aria,plan);
  assert.equal(departure.title,'The Underdark');
  assert.match(tavernConversation(battle,driftwoodMap,aria,'delve-board').text,/the Underdark/);
  const map=delveMap(departure),below=structuredClone(battle);
  assert.equal(map.pixel.theme,'underdark');
  await seedDelve(map,below,monsters);
  const lord=map.pixel.foes.find(foe=>foe.leader);
  assert.deepEqual(below.actors.filter(actor=>actor.catchesLedges).map(actor=>actor.id),[map.pixel.id+':'+lord.id]);
  for(const actor of below.actors)assert.ok(canStand(below,actor,actor.x,actor.y,map),actor.name+' has room');
  const result=finishDelve(below,map,'withdrawn');
  assert.equal(delveReceipt(result).title,'The party withdrew from the Underdark.');
  saveDelveResult(battle,actorPartyId(aria),plan.id,result);
  assert.equal(delveState(battle,actorPartyId(aria)).theme,'underdark');
}

// Spores burst under whoever walks into them.
{
  let seed=1,map;
  for(;;seed++){map=delveMap({plan:{id:'spores00',seed,step:0,theme:'underdark'},levels:[3]});if(map.pixel.props.some(prop=>prop.kind==='spores'))break;}
  const battle=newBattle();battle.actors.push(hero('Aria'));
  await seedDelve(map,battle,monsters);
  const aria=battle.actors[0];
  assert.ok(battle.spellZones.some(zone=>zone.name==='Spore puffballs'));
  const {grid,props}=map.pixel;
  let from,into;
  for(const {kind,x,z} of props){
    if(kind!=='spores'||into)continue;
    const beside=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>[x+dx,z+dz]).find(([a,b])=>grid[b][a]==='.');
    if(beside){into=[x,z];from=beside;}
  }
  // Alone in the room, so that no fight starts; she fails her save.
  battle.actors=[aria];Object.assign(aria,{x:from[0],y:from[1]});
  const random=Math.random;Math.random=()=>0;
  try{exploreToken(battle,aria,...into,map);}finally{Math.random=random;}
  assert.ok(aria.hp<24,'poisoned by the burst, hp '+aria.hp);
}
console.log('test-underdark: ok');

// --- Darkness: you see what glows, what darkvision reaches, and what you bring; a flame is seen from further off ---
{
  const map=delveMap({plan:{id:'dark0000',seed:7,step:0,theme:'underdark'},levels:[3]});
  const battle=newBattle();battle.actors.push(hero('Human'),hero('Dwarf',{darkvision:60}));
  await seedDelve(map,battle,monsters);
  const [human,dwarf]=battle.actors;
  assert.equal(sceneLighting(battle,map).ambient,'dark');
  assert.ok(validAdventureLighting(battle.wallData.sceneLighting),'the lighting the delve writes is valid');
  assert.equal(human.items.find(item=>item.name==='Torch')?.quantity,3,'a hero without darkvision is handed torches');
  assert.ok(!dwarf.items?.some(item=>item.name==='Torch'));
  assert.ok(sceneLightSources(battle,map).length>=4,'the caverns have some light of their own');
  assert.ok(battle.actors.filter(actor=>actor.side==='hostile').every(foe=>foe.darkvision>0||foe.blindsight>0),'every monster down there can find you');

  // A bare hall, so only range and light decide what is noticed.
  const hall={...map,cols:30,rows:5,width:30*64,height:5*64,regions:[],pixel:undefined,wallData:{manual:true,walls:[],doors:[]}};
  const board=Object.assign(newBattle(),{terrain:{},wallData:{manual:true,walls:[],doors:[],sceneLighting:{mode:'authored',ambient:'dark',regions:{},sources:[]}}});
  const sneak=hero('Sneak',{x:2,y:2});
  const foe=makeActor({id:'foe',name:'Foe',side:'hostile',hp:20,maxHp:20,ac:12,x:11,y:2,darkvision:120});
  board.actors.push(sneak,foe);
  const noticed=()=>noticesEnemy(board,hall,sneak,foe);
  assert.equal(noticed(),false,'45 ft off in the dark, without a light, nothing happens');
  sneak.handLight={name:'Torch',bright:20,dim:40,expires:3600};
  assert.equal(noticed(),true,'the torch is seen from 45 ft');
  delete sneak.handLight;
  foe.x=7;
  assert.equal(noticed(),true,'at 25 ft its own eyes are enough');
}
