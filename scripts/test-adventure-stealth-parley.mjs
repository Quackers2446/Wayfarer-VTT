import {buildActionBar} from '../dist/action-bar.mjs';
import assert from 'node:assert/strict';
import {registerAdventureScene} from '../dist/adventure-library/index.mjs';
import {editEncounterPin} from '../dist/encounter-draft.mjs';
import {adventureFeatures} from '../dist/adventure-props.mjs';
import {advanceTime,applyDamage,canSee,condition,exploreToken,makeActor,moveLeft,moveToken,newBattle,speedOf,startInitiative} from '../dist/combat.mjs';
import {addDoor,getWallData,setDoorState} from '../dist/map-walls.mjs';
import {alertedEnemyIds,hideAction,hideDistanceLeft,observeExplorationStep,scopedSightCones} from '../dist/stealth-engine.mjs';
import {enemySpotsExplorer} from '../dist/exploration.mjs';
import {beginParley,chooseParley,nearbyParleys,renderParley,sceneParley} from '../dist/parley-engine.mjs';
import {parleyScope,validParleyRecord} from '../dist/adventure-parley-data.mjs';
import {validEncounterDraft} from '../dist/adventure-schema.mjs';
import {applyStatePatch,computeStatePatch} from '../dist/state-patch.mjs';
import {useFeature} from '../dist/world-interactions.mjs';

const map={module:'LMoP',id:'1ab',key:'cragmaw-qa',width:100,height:100,offsetX:0,offsetY:0,size:10,cols:10,rows:10,regions:[]};
const actor=(id,side,x,y,fields={})=>makeActor({id,name:id,side,x,y,hp:18,maxHp:18,...fields});
const wallData=()=>({manual:true,walls:[],doors:[]});
const hero=actor('hero','party',2,5,{partyId:'party-1'});
const guard=actor('guard','hostile',5,5,{vision:{angle:90,facing:0,range:35},passivePerception:10});
const scout=actor('scout','party',2,6,{partyId:'party-2'});
const battle={...newBattle(),actors:[hero,guard,scout],wallData:wallData()};
assert.equal(buildActionBar(hero,battle,[],{map}).find(entry=>entry.id==='common:hide')?.reason,'');
hideAction(battle,hero,map,()=>0);
assert.equal(condition(hero,'Hidden').stealth,1);
const event=battle.actionEvents.at(-1);
assert.equal(event.action,'Hide');
assert.equal(event.rolls.length,1);
assert.equal(observeExplorationStep(battle,map,hero),null,'A sentry looking the other way does not see the rogue');
Object.assign(hero,{x:9,y:5});
assert.equal(observeExplorationStep(battle,map,hero),guard);
assert.equal(condition(hero,'Hidden'),undefined);
assert.deepEqual(alertedEnemyIds(battle,map,hero),['guard']);
assert.deepEqual(alertedEnemyIds(battle,map,scout),[]);
Object.assign(scout,{x:2,y:6});
hideAction(battle,scout,map,()=>.95);
Object.assign(scout,{x:9,y:6});
assert.equal(observeExplorationStep(battle,map,scout),null);
assert.ok(condition(scout,'Hidden'));

guard.vision.range=25;
Object.assign(hero,{x:9,y:5});
const edge={...newBattle(),actors:[hero,guard],wallData:wallData()};
delete guard.awareness;
Object.assign(hero,{x:5,y:0});
guard.vision.facing=270;
assert.equal(observeExplorationStep(edge,map,hero),null);
assert.equal(guard.awareness['party-1'].state,'suspicious');
assert.equal(observeExplorationStep(edge,map,hero),guard);

{
  const explorer=actor('stationary','party',6,5);
  const watch=actor('door-watch','hostile',3,5,{vision:{angle:90,facing:180,range:35}});
  const state={...newBattle(),actors:[explorer,watch],wallData:wallData()};
  const door=addDoor(state.wallData,6,5,6,6,'closed','Door');
  assert.equal(observeExplorationStep(state,map,explorer),null,'A closed door breaks the sentry’s line of sight.');
  setDoorState(state.wallData,door.id,'open');
  assert.equal(observeExplorationStep(state,map,explorer),null,'A sentry looking away still misses the explorer when the door opens.');
  watch.vision.facing=0;
  assert.equal(observeExplorationStep(state,map,explorer),watch,'An open door gives a facing sentry sight of a stationary explorer.');
  assert.deepEqual([explorer.x,explorer.y],[6,5]);
}

guard.vision.facing=0;
delete guard.awareness;
const options={roomId:'first-room',sceneKey:map.key,partyId:'party-1',visible:new Set(['5:5','6:5','8:5']),
  visibleActors:new Set(['guard'])};
edge.wallData.walls.push({x1:7,y1:0,x2:7,y2:10});
assert.ok(scopedSightCones(edge,map,options)[0].cells.some(cell=>cell.x===6 && cell.y===5));
assert.ok(!scopedSightCones(edge,map,options)[0].cells.some(cell=>cell.x===8 && cell.y===5));
assert.deepEqual(scopedSightCones(edge,map,{...options,visibleActors:new Set()}),[]);
assert.deepEqual(scopedSightCones(edge,map,{...options,sceneKey:'another-floor'}),[]);
assert.deepEqual(scopedSightCones(edge,map,{...options,partyId:null}),[]);

const openFloor={...map,module:'training',key:'stealth-hall',cols:24,width:240};
{
  const sneaking=actor('Sneaking','party',0,3,{speed:30});
  const sentry=actor('Sentry','hostile',8,3,{passivePerception:12,vision:{facing:180,range:30}});
  const keen=actor('Keen sentry','hostile',7,3,{passivePerception:17});
  const state={...newBattle(),actors:[sneaking,sentry,keen],wallData:wallData()};
  hideAction(state,sneaking,openFloor,()=>.6);
  assert.equal(condition(sneaking,'Hidden').stealth,13);
  assert.equal(speedOf(sneaking),30);
  sneaking.x=2;
  assert.equal(enemySpotsExplorer(state,openFloor,sneaking,sentry),false,'The roll beats the ordinary guard.');
  assert.equal(enemySpotsExplorer(state,openFloor,sneaking,keen),true,'A different guard can see the same scout.');
  sentry.passivePerception=13;
  assert.equal(enemySpotsExplorer(state,openFloor,sneaking,sentry),true,'Matching passive Perception gives away the scout.');
  sentry.passivePerception=12;
  sneaking.x=5;
  assert.equal(enemySpotsExplorer(state,openFloor,sneaking,sentry),false,'The ordinary guard misses the scout at 15 ft.');
  sneaking.x=6;
  assert.equal(enemySpotsExplorer(state,openFloor,sneaking,sentry),true,'The scout enters the guard’s eyeline at 10 ft.');
  sentry.vision.facing=0;
  assert.equal(enemySpotsExplorer(state,openFloor,sneaking,sentry),false,'The same roll works behind the guard.');
}
{
  const sneaking=actor('Sneaking','party',3,3,{skillBonuses:{stealth:9}});
  const sentry=actor('Sentry','hostile',5,3,{passivePerception:12,vision:{facing:180,range:30}});
  const state={...newBattle(),actors:[sneaking,sentry],wallData:wallData()};
  assert.equal(hideAction(state,sneaking,openFloor,()=>.99),29);
  assert.equal(condition(sneaking,'Hidden'),undefined,'29 fails to hide in front of a guard 10 ft away.');
  sneaking.skillBonuses.stealth=10;
  assert.equal(hideAction(state,sneaking,openFloor,()=>.99),30);
  assert.equal(canSee(state,sentry,sneaking,openFloor),false);
}
{
  const sneaking=actor('Sneaking','party',1,3,{sceneKey:openFloor.key,skillBonuses:{stealth:15}});
  const state={...newBattle(),actors:[sneaking],wallData:wallData()};
  hideAction(state,sneaking,openFloor,()=>.99);
  assert.equal(hideDistanceLeft(sneaking),60);
  assert.throws(()=>hideAction(state,sneaking,openFloor),/already hidden/);
  exploreToken(state,sneaking,6,3,openFloor);
  assert.equal(hideDistanceLeft(sneaking),35);
  exploreToken(state,sneaking,20,3,openFloor);
  assert.equal(sneaking.x,13,'A long click stops at the end of the remaining 60 ft of travel.');
  assert.equal(condition(sneaking,'Hidden'),undefined);
  assert.equal(state.actionEvents.at(-1).interrupted,true);
  hideAction(state,sneaking,openFloor,()=>.99);
  advanceTime(state,60);
  assert.equal(condition(sneaking,'Hidden'),undefined,'The current roll also expires after 60 in-game seconds.');
}
{
  const sneaking=actor('Sneaking','party',3,3,{initiative:20,speed:30});
  const sentry=actor('Sentry','hostile',8,3,{initiative:5,passivePerception:12,vision:{facing:180,range:30}});
  const state={...newBattle(),actors:[sneaking,sentry],wallData:wallData()};
  startInitiative(state,()=>.5,null,openFloor);
  hideAction(state,sneaking,openFloor,()=>.99);
  assert.equal(moveLeft(state,sneaking),30,'Hide leaves the normal combat movement budget.');
  moveToken(state,sneaking,6,3,openFloor);
  assert.equal(moveLeft(state,sneaking),15);
  assert.equal(condition(sneaking,'Hidden'),undefined,'Entering the guard’s eyeline breaks an insufficient Hide.');
  assert.ok(state.log.includes('Sentry spots Sneaking.'));
}

const speaker=actor('speaker','party',1,2,{partyId:'party-1',skillBonuses:{persuasion:6}});
const teammate=actor('teammate','party',2,3,{partyId:'party-1',skillBonuses:{persuasion:6}});
const other=actor('other','party',2,4,{partyId:'party-2'});
const yeemik=actor('yeemik','hostile',4,2,{name:'Yeemik'});
const talk={...newBattle(),actors:[speaker,teammate,other,yeemik],wallData:wallData(),
  controllers:{speaker:'one',teammate:'two',other:'three'}};
assert.deepEqual(nearbyParleys(talk,map,speaker),['yeemik']);
const opened=beginParley(talk,map,speaker,'yeemik','one');
assert.equal(beginParley(talk,map,teammate,'yeemik','two'),opened,'Speaking to the same NPC opens the existing conversation');
assert.throws(()=>chooseParley(talk,map,teammate,'offer','one'),/Claim this character/);
assert.match(renderParley(talk,map,'party-1','one',speaker),/data-play="parley-choice"/);
assert.match(renderParley(talk,map,'party-1','two',teammate),/data-play="parley-choice"/);
assert.doesNotMatch(renderParley(talk,map,'party-1','three',teammate),/data-play="parley-choice"/);
assert.equal(renderParley(talk,map,'party-2','three',other),'');
assert.equal(renderParley(talk,{...map,key:'next-floor'},'party-1','one',speaker),'');
exploreToken(talk,teammate,3,3,map);
assert.equal(teammate.x,3,'A teammate can move during the standoff');
chooseParley(talk,map,teammate,'offer','two');
assert.equal(sceneParley(talk,map,'party-1').entry.actorId,teammate.id);
const before=JSON.parse(JSON.stringify(talk));
chooseParley(talk,map,speaker,'persuade','one',()=>.99);
const deal=sceneParley(talk,map,'party-1');
assert.equal(deal.entry.node,'deal');
assert.equal(talk.flags['party-1:yeemik_bargain'],true);
assert.equal(talk.flags['party-2:yeemik_bargain'],undefined);
assert.equal(validParleyRecord(parleyScope(map.key,'party-1'),deal.entry),true);
assert.equal(validParleyRecord(parleyScope(map.key,'party-1'),{...deal.entry,history:[...deal.entry.history,deal.entry.history.at(-1)]}),false);
const old={battle:before,currentMap:map};
const next={battle:talk,currentMap:map};
assert.ok(applyStatePatch(structuredClone(old),computeStatePatch(old,next)).battle.flags['party-1:yeemik_bargain']);

const triggerMap={...map,module:'QA',id:'trigger',key:'trigger-fixture',
  regions:[{id:'test',points:[[0,0],[100,0],[100,100],[0,100]],entry:{name:'Test'}}]};
registerAdventureScene({version:1,module:'QA',scene:triggerMap.key,props:[
  {id:'switch',kind:'lever',name:'Switch',placement:{kind:'point',point:[.35,.25],verified:true}},
],triggers:[
  {id:'enter',once:true,when:{event:'onEnterZone',zone:[[.2,.1],[.4,.1],[.4,.4],[.2,.4]]},do:[
    {type:'setFlag',key:'entered',value:true},{type:'toastStory',title:'Signal',text:'A bell sounds.'}]},
  {id:'flag',when:{event:'onFlagChanged',flag:'entered'},do:[{type:'setFlag',key:'echo',value:true}]},
  {id:'switch',when:{event:'onPropUsed',prop:'switch'},ifFlags:{echo:true},do:[
    {type:'spawnReinforcements',actorId:'reserve',point:[.65,.65]}]},
  {id:'round',when:{event:'onRoundStart',round:1},do:[{type:'setFlag',key:'combat_began',value:true}]},
  {id:'defeated',when:{event:'onActorDefeated',actorId:'reserve'},do:[{type:'setFlag',key:'reserve_defeated',value:true}]},
]});
const runner=actor('runner','party',1,2);
const reserve=actor('reserve','hostile',null,null);
const state={...newBattle(),actors:[runner,reserve],wallData:wallData()};
exploreToken(state,runner,3,2,triggerMap);
assert.ok(state.flags.entered && state.flags.echo);
assert.equal(state.story.discoveries[0].name,'Signal');
useFeature(state,runner,adventureFeatures(state,triggerMap)[0],triggerMap);
assert.equal(reserve.x,6);
startInitiative(state,()=>0,null,triggerMap);
assert.equal(state.flags.combat_began,true);
applyDamage(state,reserve,99,'slashing',false,()=>0,runner);
assert.equal(state.flags.reserve_defeated,true);

const editor=wallData();
editor.walls.push({x1:4,y1:2,x2:4,y2:4});
const secret=editEncounterPin(map,editor,{id:'draft-wall',kind:'secretDoor',segment:editor.walls[0],index:0,bucket:'walls',form:{discoveryDC:12}});
assert.ok(validEncounterDraft(secret.encounterDraft));
assert.equal(getWallData(map,{...battle,wallData:secret}).doors.length,0);
assert.equal(getWallData(map,{...battle,wallData:secret,sceneProps:{[map.key]:{'draft-wall':{discovered:true}}}}).doors[0].id,'adventure:draft-wall');
const draft=editEncounterPin(map,secret,{id:'draft-trap',kind:'trap',point:[.65,.65]});
assert.ok(!adventureFeatures({...battle,wallData:draft},map).some(prop=>prop.id==='adventure:draft-trap'));
const verified=editEncounterPin(map,draft,{id:'draft-trap',kind:'trap',
  form:{name:'Pit',dc:13,discoveryDC:14,disarmDC:14,save:'dex',damage:'2d6',type:'bludgeoning'}});
assert.ok(validEncounterDraft(verified.encounterDraft));
assert.ok(adventureFeatures({...battle,wallData:verified,sceneProps:{[map.key]:{'draft-trap':{discovered:true}}}},map)
  .some(prop=>prop.id==='adventure:draft-trap'));
console.log('Adventure Stealth, scoped vision cones, shared parley replies, lifecycle triggers and verified encounter pins passed.');
