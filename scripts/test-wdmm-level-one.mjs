import assert from 'node:assert/strict';
import {test} from 'node:test';
import '../dist/undermountain-opening.mjs';
import {laterSecretDoors,secretDoorSegments} from '../dist/adventure-library/wdmm/level-1-doors.mjs';
import {DEMIPLANE_AREA,undermountainMap as map} from '../dist/adventure-library/wdmm/dungeon-level.mjs';
import {arcaneLanding} from '../dist/adventure-library/wdmm/arcane-landing.mjs';
import {populateUndermountainLevel} from '../dist/adventure-library/wdmm/level-1-defaults.mjs';
import {advanceTime,applyDamage,condition,endInitiative,exploreToken,makeActor,newBattle} from '../dist/combat.mjs';
import {discoverAdventureProps,setAuthoredPropState,toggleAdventureDoor} from '../dist/adventure-props.mjs';
import {runAdventureHooks} from '../dist/adventure-triggers.mjs';
import {adventurePropsFor} from '../dist/adventure-projection.mjs';
import {crossesMapWall,mapFloor,mapLineClear} from '../dist/map-walls.mjs';
import {regionCells} from '../dist/encounters.mjs';
import {commitRoomState,roomBattle,travelRoom} from '../dist/room-state.mjs';
import {searchRegion,takeLoot} from '../dist/world-interactions.mjs';
import {dropItems} from '../dist/item-exchange.mjs';
import {looseLights,sceneLightReader} from '../dist/adventure-lighting.mjs';
import {projectEnvironmentZones} from '../dist/custom-spells.mjs';
import {raiseAlarm} from '../dist/enemy-ai-roles.mjs';
import {takeDungeonRest} from '../dist/dungeon-rests.mjs';
import {sceneRestStatus} from '../dist/rest-manager.mjs';
import {authoredFloor,pixelMapSpace} from '../dist/pixel/authored-floor.mjs';

const spell=(name,level)=>({name,key:name.toLowerCase(),level,reference:'phb|'+name.toLowerCase(),
  edition:'2014',timing:'action',prepared:true});
const scout=(x,y,extra={})=>makeActor({id:'scout',name:'Scout',side:'party',partyId:'party-1',sceneKey:map.key,x,y,
  darkvision:120,hp:180,maxHp:180,skillBonuses:{perception:13,athletics:10},...extra});
const scene=actor=>({...newBattle(),actors:[actor]});
const use=(battle,actor,id,m=map,random=()=>.91)=>runAdventureHooks('use',battle,m,{actor,action:'wdmm:'+id,random})[0];

test('The 2.5D view uses the same Level 1 floor cells and calibrated map coordinates',()=>{
  const floor=authoredFloor(map);
  assert.equal(authoredFloor({...map}),floor,'the renderer can reuse the same floor between updates');
  for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++){
    const open=mapFloor(map,x,y);
    assert.equal(floor.grid[y][x]!== '#',open);
    assert.equal(floor.area[y][x]>=0,open);
  }
  const aligned={...map,offsetX:-18,offsetY:5,cellWidth:14,cellHeight:12};
  const space=pixelMapSpace(aligned);
  const point={x:48.55,y:147.35};
  assert.ok(Math.abs(space.column(space.x(point.x))-point.x)<1e-9);
  assert.ok(Math.abs(space.row(space.y(point.y))-point.y)<1e-9);
  assert.notEqual(space.width,space.height);
  assert.equal(map.pixel,undefined,'the shared adventure map keeps its original format');
});

test('Lit spells and put-down torches are listed for the 2.5D view to glow, apart from the map\'s own lights',()=>{
  const actor=scout(57,107,{spellLights:[{bright:20,dim:40,color:'#7fb8ff',expires:100}]});
  const battle={...scene(actor),markers:[{id:'light:test',x:53,y:107,light:{bright:20,dim:40,expires:100}}]};
  assert.deepEqual(looseLights(battle,map).map(light=>[light.holder??null,light.x,light.y]),[['scout',57,107],[null,53,107]]);
  assert.deepEqual(looseLights(scene(scout(57,107)),map),[]);
});
test('Every printed room is reachable from the winch with its doors open',()=>{
  const battle={...newBattle(),wallData:{...map.wallData,doors:map.wallData.doors.map(door=>({...door,state:'open'}))}};
  for (const prop of adventurePropsFor(map,battle.wallData).filter(prop=>prop.kind==='secretDoor')) {
    setAuthoredPropState(battle,map,prop.id,'open');
  }
  const start={x:86,y:110};
  const queue=[start], visited=new Set(['86:110']);
  for (let i=0;i<queue.length;i++) for (const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
    const from=queue[i],to={x:from.x+dx,y:from.y+dy},key=to.x+':'+to.y;
    if (visited.has(key) || !mapFloor(map,to.x,to.y) || crossesMapWall(map,from,to,battle)) continue;
    visited.add(key);
    queue.push(to);
  }
  for (const region of map.regions) {
    const connected=regionCells(map,region).some(({x,y})=>visited.has(x+':'+y));
    assert.equal(connected,region.id!==DEMIPLANE_AREA,region.entry.name);
  }
  assert.ok(visited.has('84:193'),'The stairs below the king are walkable');
  assert.ok(map.wallData.walls.length<2000);
});

test('The printed secret doors block movement and sight after discovery until opened',()=>{
  for (const [index,wall] of secretDoorSegments(laterSecretDoors).entries()) {
    const {id}=laterSecretDoors[index];
    const from={x:wall.x1-(wall.x1===wall.x2 ? 1 : 0), y:wall.y1-(wall.y1===wall.y2 ? 1 : 0)};
    const to={x:wall.x1,y:wall.y1};
    const actor=scout(from.x,from.y),battle=scene(actor);
    assert.ok(mapFloor(map,from.x,from.y) && mapFloor(map,to.x,to.y),id);
    assert.equal(mapLineClear(map,from,to,null,true,battle),false,id);
    assert.ok(discoverAdventureProps(battle,map,actor,0,{active:true,check:()=>20}).some(prop=>prop.id==='adventure:'+id),id);
    assert.equal(crossesMapWall(map,from,to,battle),true,id);
    toggleAdventureDoor(battle,map,actor,'adventure:'+id);
    assert.equal(crossesMapWall(map,from,to,battle),false,id);
    assert.equal(mapLineClear(map,from,to,null,true,battle),true,id);
  }
});

test('The fresco key bypasses the acid. Knock spends a slot and creates a draining hazard',()=>{
  const actor=scout(59,82,{spells:[spell('Knock',2)],slots:{2:{current:1,maximum:1}}});
  const battle=scene(actor);
  assert.match(use(battle,actor,'search-fresco').status,/stone key/);
  takeLoot(battle,actor,battle.markers[0],map);
  Object.assign(actor,{x:79,y:44});
  assert.match(use(battle,actor,'unlock-heart').status,/key turns/);
  assert.ok(battle.markers.some(marker=>marker.id==='wdmm:06f:heart'));
  assert.equal(battle.spellZones?.length ?? 0,0);

  const caster=scout(79,44,{spells:[spell('Knock',2)],slots:{2:{current:1,maximum:1}}});
  const peril=scene(caster);
  assert.match(use(peril,caster,'knock-heart').status,/acid crashes down/);
  assert.equal(caster.slots[2].current,0);
  assert.equal(caster.hp,160);
  assert.equal(peril.spellZones[0].expires,300);
  const cells=[...peril.spellZones[0].cells];
  assert.ok(cells.includes('79:44'));
  const reloaded=roomBattle(JSON.parse(JSON.stringify(commitRoomState(null,map,peril))));
  projectEnvironmentZones(reloaded,map);
  assert.deepEqual(reloaded.spellZones[0].cells,cells);
  advanceTime(reloaded,6);
  runAdventureHooks('step',reloaded,map,{actor:reloaded.actors[0],random:()=>.01});
  assert.equal(reloaded.actors[0].hp,158);
  advanceTime(reloaded,294);
  assert.equal(reloaded.spellZones.length,0);
});

test('An expendable wand finds a secret, and the bronze mask opens the demiplane to its wearer',()=>{
  const nearDoor=scout(81,42,{items:[{name:'Wand of Secrets',reference:'dmg|wand of secrets',quantity:1,charges:3}]});
  const battle=scene(nearDoor);
  assert.match(use(battle,nearDoor,'wand-of-secrets').status,/dome.*east door/);
  assert.equal(nearDoor.items[0].charges,2);
  assert.equal(battle.sceneProps[map.key]['acid-east'].state,'closed');

  const caster=scout(45,116,{spells:[spell('Dispel Magic',3)],slots:{3:{current:1,maximum:1}}});
  const friend=makeActor({id:'friend',side:'party',hp:20,maxHp:20,x:74,y:150});
  const masked=scene(caster);
  masked.actors.push(friend);
  assert.match(use(masked,caster,'mirror-2').status,/bronze mask/);
  takeLoot(masked,caster,masked.markers[0],map);
  Object.assign(caster,{x:75,y:149});
  assert.match(use(masked,caster,'wear-mask').status,/three answers/);
  assert.deepEqual([caster.x,caster.y],[147,181]);
  assert.deepEqual([friend.x,friend.y],[74,150]);
  exploreToken(masked,caster,148,178,map);
  assert.match(use(masked,caster,'ask-lower').status,/green door/);
  assert.match(use(masked,caster,'ask-gates').status,/charged wand/);
  assert.match(use(masked,caster,'ask-guild').status,/slush/);
  assert.equal(use(masked,caster,'ask-heart'),undefined);
  exploreToken(masked,caster,147,180,map);
  assert.match(use(masked,caster,'return-through-mist').status,/harp alcove/);
});

test('Pits trigger, climbing or wedging works, and the candle hall can go dark',()=>{
  const actor=scout(98,146);
  const battle=scene(actor);
  assert.ok(searchRegion(battle,actor,map,()=>.9).found.some(entry=>entry.id==='adventure:pit'));
  exploreToken(battle,actor,98,147,map);
  assert.equal(condition(actor,'Restrained').wdmmPit,'spiked');
  assert.ok(actor.hp<180);
  assert.match(use(battle,actor,'climb-from-pit').status,/climbs out/);
  assert.equal(condition(actor,'Restrained'),undefined);
  const equipped=scout(98,146,{items:[{name:'Iron Spikes',quantity:2}]});
  const safe=scene(equipped);
  searchRegion(safe,equipped,map,()=>.9);
  assert.match(use(safe,equipped,'wedge-pit').status,/holds/);
  exploreToken(safe,equipped,98,148,map);
  assert.equal(equipped.hp,180);
  assert.equal(equipped.items[0].quantity,1);

  const candleCaster=scout(50,164,{spells:[spell('Dispel Magic',3)],slots:{3:{current:1,maximum:1}}});
  const candles=scene(candleCaster);
  assert.equal(sceneLightReader(candles,map)(candleCaster),'bright');
  assert.match(use(candles,candleCaster,'dispel-candles').status,/fall/);
  assert.equal(sceneLightReader(candles,map)(candleCaster),'dark');
});

test('The sword curse follows its wielder, and twisting the hammer reveals one circlet',()=>{
  const actor=scout(62,109,{spells:[spell('Remove Curse',3)],slots:{3:{current:1,maximum:1}}});
  const battle=scene(actor);
  assert.match(use(battle,actor,'draw-sword').status,/refuses/);
  const sword={items:[{key:'wdmm|glowing longsword',quantity:1}]};
  assert.throws(()=>dropItems(battle,actor,sword),/cursed sword/);
  assert.match(use(battle,actor,'lift-sword-curse').status,/loosen/);
  assert.equal(dropItems(battle,actor,sword).items[0].name,'Glowing longsword');

  Object.assign(actor,{x:92,y:191});
  assert.match(use(battle,actor,'inspect-hammer').status,/handle can be turned/);
  assert.match(use(battle,actor,'turn-hammer').status,/gold circlet/);
  takeLoot(battle,actor,battle.markers.find(marker=>marker.id==='wdmm:0ce:king-circlet'),map);
  assert.equal(use(battle,actor,'turn-hammer'),undefined);
});

test('Retreating crews and the elemental use their existing actors and persist placements',async()=>{
  const actor=scout(67,91);
  const battle=scene(actor);
  await populateUndermountainLevel(map,battle);
  runAdventureHooks('ready',battle,map);
  const captain=battle.actors.find(entry=>entry.name==='Uktarl Krannoc');
  applyDamage(battle,captain,1,'force',false,()=>.5,actor,{map});
  assert.equal(captain.wdmmRetreat.destination,'053');
  raiseAlarm(battle,map,captain);
  assert.equal(captain.escaped,true);
  endInitiative(battle);
  assert.equal(captain.escaped,false);
  assert.equal(captain.wdmmRetreated.destination,'053');
  const elemental=battle.actors.find(entry=>entry.statName==='Air Elemental');
  Object.assign(actor,{x:107,y:120});
  runAdventureHooks('doorOpened',battle,map,{actor,door:map.wallData.doors.find(entry=>entry.id==='wdmm-elemental-west'),random:()=>.5});
  assert.ok(battle.order.includes(elemental.id));
  assert.ok(battle.flags.wdmm_elemental_alerted);
});

test('The staircase adds a landing in the same save and restores the existing first floor on return',()=>{
  const actor=scout(84,193);
  const battle=scene(actor);
  const friend=makeActor({id:'friend',side:'party',x:84,y:194,hp:20,maxHp:20});
  battle.actors.push(friend);
  battle.flags={wdmm_population_test:true};
  const room={name:'Undermountain',hubSession:crypto.randomUUID()};
  const before=commitRoomState({room},map,battle);
  const result=use(battle,actor,'descend-stairs');
  assert.equal(result.travel.key,arcaneLanding.key);
  const below=travelRoom(before,result.travel);
  const active=roomBattle(below);
  const entered=active.actors.find(entry=>entry.id===actor.id);
  assert.equal(entered.sceneKey,arcaneLanding.key);
  const up=use(active,entered,'return-stairs',arcaneLanding);
  assert.equal(up.travel.key,map.key);
  const after=travelRoom(below,up.travel);
  assert.equal(after.currentMap.key,map.key);
  assert.deepEqual(after.room,room);
  assert.ok(after.battle.flags.wdmm_population_test);
  assert.deepEqual(after.battle.actors.map(({x,y})=>[x,y]),[[84,193],[84,194]]);
  assert.ok(Buffer.byteLength(JSON.stringify(after))<768*1024);
});

test('The abandoned camp supports short rests without rolling for wanderers',async()=>{
  const actor=scout(45,111,{hp:115,maxHp:180});
  const battle=scene(actor);
  assert.equal(sceneRestStatus(battle,map,actor).safe,true);
  const rest=await takeDungeonRest(battle,map,false,{leaderId:actor.id,random:()=>.5});
  assert.equal(rest.completed,true);
  assert.equal(rest.checks,0);
  assert.equal(battle.actors[0].campRecovery.sceneKey,map.key);
});
