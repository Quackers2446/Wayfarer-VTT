import assert from 'node:assert/strict';
import {adventureProblems,setAdventureFlag,validAdventureDelta,validEncounterDraft} from '../dist/adventure-schema.mjs';
import {adventureScene,registerAdventureScene} from '../dist/adventure-library/index.mjs';
import {adventureFeatures,discoverAdventureProps,fireAdventureTraps,strikeAdventureProp,toggleAdventureDoor,useAdventureProp} from '../dist/adventure-props.mjs';
import {currentActor,distanceFt,newBattle,makeActor,exploreToken,jumpToken,moveToken,startInitiative} from '../dist/combat.mjs';
import {getWallData,crossesMapWall,mapLineClear} from '../dist/map-walls.mjs';
import {viewerVision} from '../dist/dynamic-fog.mjs';
import {applyStatePatch,computeStatePatch} from '../dist/state-patch.mjs';
import {commitRoomState,roomBattle,travelRoom} from '../dist/room-state.mjs';
import {resetSceneBoard} from '../dist/board-reset.mjs';
import {trainingActors,trainingMap} from '../dist/encounters.mjs';
import {applyPassiveFeatureHints,searchRegion,useFeature} from '../dist/world-interactions.mjs';
import {editEncounterPin} from '../dist/encounter-draft.mjs';
import {engageEnemy} from '../dist/exploration.mjs';
import {moveTactics} from '../dist/tactical-preview.mjs';
import {sessionRequest} from '../worker/session.mjs';
import {validAdventureDelta as workerValid} from '../worker/adventure-schema.mjs';

const yard={...newBattle(),actors:[makeActor({id:'hero',side:'party',x:8,y:4,hp:20,maxHp:20})]};
const lever=adventureFeatures(yard,trainingMap)[0];
assert.equal(lever.name,'Practice lever');
useFeature(yard,yard.actors[0],lever,trainingMap);
assert.equal(yard.flags.practice_bell_rung,true);
assert.equal(yard.sceneProps['wayfarer-yard']['practice-lever'].usesLeft,0);
assert.equal(yard.features,undefined);

const map={...trainingMap,module:'QA',key:'adventure-fixture',width:100,height:100,size:10,cols:10,rows:10,
  regions:[{id:'hall',points:[[0,0],[100,0],[100,100],[0,100]],entry:{name:'Hall'}}]};
const pin=(from,to)=>({kind:'wall',from,to,verified:true});
const point=(u,v)=>({kind:'point',point:[u,v],verified:true});
const hazard={version:1,module:'QA',scene:map.key,restPolicy:'securedRequired',lightingMode:'legacy',props:[
  {id:'secret',kind:'secretDoor',name:'Hidden panel',placement:pin([.4,.2],[.4,.4]),discoveryDC:14},
  {id:'lock',kind:'lockedDoor',name:'Locked panel',placement:pin([.8,.2],[.8,.4]),requiresItem:'Panel key'},
  {id:'spikes',kind:'trap',name:'Drop spikes',placement:point(.65,.65),discoveryDC:17,dc:13,disarmDC:14,uses:2,
    effects:[{save:'dex',onSave:'half',damage:[{formula:'8',type:'piercing'}]}]},
  {id:'plate',kind:'trap',name:'Pressure plate',placement:{kind:'polygon',verified:true,points:[[.53,.70],[.80,.70],[.80,.90],[.53,.90]]},
    dc:40,effects:[{kind:'effect',save:'dex',condition:'Prone'}]},
  {id:'crate',kind:'destructible',name:'Practice crate',placement:point(.35,.55),hp:8,ac:10,flag:{key:'crate_broken',value:true}},
]};
assert.deepEqual(adventureProblems(hazard),[]);
assert.ok(adventureProblems({...hazard,props:[...hazard.props,hazard.props[0]]}).length);
const unverified=structuredClone(hazard);
unverified.props[0].placement.verified=false;
assert.ok(adventureProblems(unverified).length);
const invalidPayload=structuredClone(hazard);
invalidPayload.props[2].effects[0].damage[0].formula='untrusted()';
assert.ok(adventureProblems(invalidPayload).length);
registerAdventureScene(hazard);
assert.equal(adventureScene(map).restPolicy,'securedRequired');
const other={...map,key:'adventure-other'};
registerAdventureScene({...hazard,scene:other.key,props:[hazard.props[0]]});

const hero=makeActor({id:'hero',side:'party',name:'Hero',x:3,y:2,hp:50,maxHp:50,ability:{dex:0},passivePerception:10});
const battle={...newBattle(),actors:[hero],wallData:{manual:true,walls:[
  {x1:4,y1:0,x2:4,y2:2},{x1:4,y1:2,x2:4,y2:4},{x1:4,y1:4,x2:4,y2:10},{x1:8,y1:2,x2:8,y2:4},
],doors:[]}};
const initial=commitRoomState(null,map,battle);
const beyond={x:4,y:2};
assert.equal(getWallData(map,battle).doors.some(door=>door.id==='adventure:secret'),false);
assert.ok(crossesMapWall(map,hero,beyond,battle));
assert.equal(mapLineClear(map,hero,beyond,()=>false,true,battle),false);
assert.ok(!viewerVision(battle,map).visible.has('4:2'));
assert.deepEqual(discoverAdventureProps(battle,map,hero,13),[]);
const walledOff={...battle,wallData:{...battle.wallData,walls:[
  ...battle.wallData.walls,{x1:3,y1:0,x2:3,y2:10},
]}};
assert.deepEqual(discoverAdventureProps(walledOff,map,{...hero,x:2},22,{active:true}),[]);

assert.equal(searchRegion(battle,hero,map,()=>.95).found[0].id,'adventure:secret');
assert.equal(getWallData(map,battle).doors.find(door=>door.id==='adventure:secret').state,'closed');
assert.ok(crossesMapWall(map,hero,beyond,battle));
toggleAdventureDoor(battle,map,hero,'adventure:secret');
assert.equal(crossesMapWall(map,hero,beyond,battle),false);
assert.equal(viewerVision(battle,map).visible.has('4:2'),true);
assert.equal(battle.wallData.doors.length,0);
const regridded={...map,size:5,cols:20,rows:20};
const regridBattle={...battle,wallData:{...battle.wallData,walls:battle.wallData.walls.map(wall=>
  Object.fromEntries(Object.entries(wall).map(([key,value])=>[key,value*2])))}};
assert.equal(getWallData(regridded,regridBattle).doors.find(door=>door.id==='adventure:secret').x1,8);
assert.ok(!getWallData(regridded,battle).doors.some(door=>door.id==='adventure:secret'));

hero.x=7;
assert.throws(()=>toggleAdventureDoor(battle,map,hero,'adventure:lock'),/locked/);
hero.items=[{name:'Panel key',quantity:1}];
useAdventureProp(battle,map,hero,'adventure:lock');
assert.equal(toggleAdventureDoor(battle,map,hero,'adventure:lock').state,'open');

Object.assign(hero,{x:6,y:6,resist:['piercing']});
assert.deepEqual(fireAdventureTraps(battle,map,hero,{x:6,y:5},()=>.94),['spikes']);
assert.equal(hero.hp,48,'A successful save and resistance each halve the trap damage');
assert.deepEqual(fireAdventureTraps(battle,map,hero,{x:6,y:6},()=>0),[]);
hero.y=5;
useAdventureProp(battle,map,hero,'adventure:spikes',()=>.95);
hero.y=6;
assert.deepEqual(fireAdventureTraps(battle,map,hero,{x:6,y:5},()=>0),[]);
// The trap met on the way rolls its own save; pin it to a failure so the result is the same every run.
const realRandom=Math.random;Math.random=()=>0;
exploreToken(battle,hero,6,9,map,()=>false);
Math.random=realRandom;
assert.equal(hero.y,7,'A polygon trap interrupts the remaining route');
assert.equal(hero.prone,true);
assert.ok(battle.actionEvents.some(event=>event.action==='Drop spikes' && event.rolls.length>=2));
Object.assign(hero,{x:3,y:4});
const weapon={name:'Club',bonus:5,damage:'8'};
assert.equal(strikeAdventureProp(battle,map,hero,'adventure:crate',weapon,()=>.75).hp,0);
assert.equal(battle.flags.crate_broken,true);
setAdventureFlag(battle,'alarm',true,{partyId:'party-2'});
assert.equal(battle.flags['party-2:alarm'],true);

const saved=commitRoomState(initial,map,battle);
const portable=JSON.parse(JSON.stringify(saved));
assert.equal(portable.battle.sceneProps[map.key].secret.state,'open');
assert.ok(!JSON.stringify(portable.battle.sceneProps).includes('Hidden panel'));
assert.ok(!Object.hasOwn(portable.world.maps[map.key].environment,'sceneProps'));
const reloaded=travelRoom(travelRoom(portable,other),map);
assert.equal(getWallData(map,roomBattle(reloaded)).doors.find(door=>door.id==='adventure:secret').state,'open');
assert.equal(reloaded.battle.sceneProps[other.key],undefined);
const reset=await resetSceneBoard(roomBattle(reloaded),map,{populate:()=>{},training:trainingActors});
assert.equal(reset.sceneProps[map.key],undefined);
assert.equal(reset.flags.crate_broken,true);
const patchState=structuredClone(portable);
patchState.battle.flags.alarm=true;
patchState.battle.sceneProps[map.key].lock.state='closed';
const patch=computeStatePatch(portable,patchState);
assert.equal(applyStatePatch(structuredClone(portable),patch).battle.sceneProps[map.key].lock.state,'closed');
assert.equal(applyStatePatch(structuredClone(portable),patch).battle.flags.alarm,true);

const combatMap={...map,key:'adventure-combat'};
registerAdventureScene({...hazard,scene:combatMap.key,props:[hazard.props[2]]});
const runner=makeActor({id:'runner',side:'party',name:'Runner',x:6,y:5,hp:30,maxHp:30,initiative:20});
const foe=makeActor({id:'foe',side:'hostile',name:'Foe',x:1,y:1,hp:30});
const combat={...newBattle(),actors:[runner,foe]};
startInitiative(combat,()=>.5);
moveToken(combat,runner,6,8,combatMap);
assert.equal(runner.y,6);
assert.equal(combat.spent,5);

const leapMap={...map,key:'adventure-leap'};
const landingTrap={...hazard.props[2],id:'landing',placement:point(.65,.75)};
registerAdventureScene({...hazard,scene:leapMap.key,props:[hazard.props[2],landingTrap]});
const jumper=makeActor({id:'jumper',side:'party',name:'Jumper',x:6,y:5,hp:30,maxHp:30,ability:{str:10,dex:0}});
const leap={...newBattle(),actors:[jumper]};
jumpToken(leap,jumper,6,7,leapMap);
assert.equal(jumper.y,7);
assert.equal(leap.sceneProps[leapMap.key].spikes,undefined,'A jump clears the trap in the intermediate square');
assert.equal(leap.sceneProps[leapMap.key].landing.state,'triggered');

// Map Studio can turn an existing door or solid wall into a searchable door, even in an untagged corridor.
const studioMap={...map,key:'studio-corridor',regions:[]};
const ordinaryDoor={id:'ordinary-door',state:'closed',x1:4,y1:2,x2:4,y2:4};
const plainWall={x1:6,y1:2,x2:6,y2:4};
let studioWalls=editEncounterPin(studioMap,{manual:true,walls:[plainWall],doors:[ordinaryDoor]},{
  kind:'secretDoor',id:'hidden-panel',segment:ordinaryDoor,index:0,bucket:'doors',
});
studioWalls=editEncounterPin(studioMap,studioWalls,{
  kind:'secretDoor',id:'hidden-panel',form:{name:'Rune panel',discoverySkill:'arcana',discoveryDC:16,
    hint:'Faint lines catch the light.',discoveryText:'The runes outline a hinged panel.'},
});
studioWalls=editEncounterPin(studioMap,studioWalls,{
  kind:'secretDoor',id:'floor-latch',segment:plainWall,index:0,bucket:'walls',
  form:{name:'Floor latch',discoverySkill:'investigation',discoveryDC:14},
});
assert.ok(validEncounterDraft(studioWalls.encounterDraft));
assert.equal(studioWalls.doors.length,0);
assert.equal(studioWalls.walls.length,2);
assert.throws(()=>editEncounterPin(studioMap,studioWalls,{
  kind:'secretDoor',id:'hidden-panel',form:{discoveryDC:41},
}),/difficulty classes/);
const scholar=makeActor({id:'scholar',name:'Scholar',side:'party',x:1,y:2,hp:10,passivePerception:30,
  skillBonuses:{arcana:5,investigation:0,perception:-5}});
let corridor={...newBattle(),actors:[scholar],wallData:studioWalls};
const hints=[];
assert.deepEqual(applyPassiveFeatureHints(corridor,studioMap,scholar,hint=>hints.push(hint)),[]);
applyPassiveFeatureHints(corridor,studioMap,scholar,hint=>hints.push(hint));
assert.deepEqual(hints,['Faint lines catch the light.']);
assert.equal(corridor.sceneProps[studioMap.key]['hidden-panel'].hinted,true);
assert.ok(validAdventureDelta(corridor) && workerValid(corridor));
scholar.x=3;
assert.ok(crossesMapWall(studioMap,scholar,{x:4,y:2},corridor));
assert.equal(getWallData(studioMap,corridor).doors.length,0);
assert.equal(searchRegion(corridor,scholar,studioMap,()=>0).empty,true);
assert.equal(corridor.log.includes('The runes outline a hinged panel.'),false);
assert.deepEqual(searchRegion(corridor,scholar,studioMap,()=>.6).found.map(prop=>prop.id),['adventure:hidden-panel']);
assert.equal(corridor.log.at(-1),'The runes outline a hinged panel.');
corridor=JSON.parse(JSON.stringify(corridor));
assert.equal(getWallData(studioMap,corridor).doors.find(door=>door.id==='adventure:hidden-panel').state,'closed');
assert.ok(crossesMapWall(studioMap,scholar,{x:4,y:2},corridor));
assert.equal(toggleAdventureDoor(corridor,studioMap,corridor.actors[0],'adventure:hidden-panel').state,'open');
assert.equal(crossesMapWall(studioMap,scholar,{x:4,y:2},corridor),false);
corridor.actors[0].x=5;
assert.deepEqual(searchRegion(corridor,corridor.actors[0],studioMap,()=>.95).found.map(prop=>prop.id),['adventure:floor-latch']);

// Nearby movement joins the fight at the first clear square within 60 feet.
const field={...map,key:'split-party',cols:45,width:450,regions:[],
  wallData:{manual:true,walls:[{x1:0,y1:6,x2:45,y2:6}],doors:[]}};
const fieldActor=(id,x,y,record={})=>makeActor({id,name:id,side:'party',x,y,sceneKey:field.key,hp:15,...record});
const vanguard=fieldActor('Vanguard',4,4);
const guard=fieldActor('Guard',5,4,{side:'hostile',initiative:30});
const scout=fieldActor('Scout',41,4,{initiative:50});
const behindWall=fieldActor('Behind the wall',12,7);
const otherFloor=fieldActor('Other floor',12,4,{sceneKey:'other-floor'});
const jumperOutside=fieldActor('Jumper outside',19,2);
const split={...newBattle(),actors:[vanguard,guard,scout,behindWall,otherFloor,jumperOutside]};
assert.ok(engageEnemy(split,field,vanguard,guard,false,()=>.2,{surprise:false}));
assert.deepEqual(split.order,[guard.id,vanguard.id]);
split.spent=5;
const elapsed=split.elapsed;
assert.equal(moveTactics(split,field,scout,30,4).remaining,null);
moveToken(split,scout,30,4,field);
assert.equal(scout.x,30);
assert.equal(split.order.includes(scout.id),false);
moveToken(split,behindWall,10,7,field);
assert.equal(behindWall.x,10);
assert.equal(split.order.includes(behindWall.id),false);
split.classReaction={actor:vanguard.id};
assert.throws(()=>moveToken(split,scout,15,4,field),/pending reaction/);
delete split.classReaction;
moveToken(split,scout,15,4,field);
assert.equal(distanceFt(scout,guard),60);
assert.ok(split.order.includes(scout.id));
assert.ok(split.encounterParticipants.includes(scout.id));
assert.equal(currentActor(split),guard,'Inserting a higher initiative roll preserves the current turn');
assert.equal(split.spent,5);
assert.equal(split.elapsed,elapsed);
assert.throws(()=>moveToken(split,scout,15,4,field),/current initiative/);
jumpToken(split,jumperOutside,17,2,field);
assert.equal(jumperOutside.x,17);
assert.ok(split.order.includes(jumperOutside.id));

assert.equal(validAdventureDelta({}),true);
assert.equal(validAdventureDelta(portable.battle),true);
assert.equal(workerValid(portable.battle),true);
const invalid=structuredClone(portable);
invalid.battle.sceneProps[map.key].secret.extra='Static data';
assert.equal(validAdventureDelta(invalid.battle),false);
assert.equal(workerValid(invalid.battle),false);
const origin='https://test.example';
const response=await sessionRequest(new Request(origin+'/api/sessions',{method:'POST',
  headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({map,state:invalid})}),{DB:{}});
assert.equal(response.status,400);
console.log('Adventure blueprints, sight-safe doors, trap effects, props, travel, reset, patches, and Worker validation passed.');
