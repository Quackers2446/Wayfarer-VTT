import {buildActionBar} from '../dist/action-bar.mjs';
import assert from 'node:assert/strict';
import {registerAdventureScene} from '../dist/adventure-library/index.mjs';
import {editEncounterPin} from '../dist/encounter-draft.mjs';
import {adventureFeatures} from '../dist/adventure-props.mjs';
import {applyDamage,condition,exploreToken,makeActor,newBattle,startInitiative} from '../dist/combat.mjs';
import {addDoor,getWallData,setDoorState} from '../dist/map-walls.mjs';
import {alertedEnemyIds,hideAction,observeExplorationStep,scopedSightCones} from '../dist/stealth-engine.mjs';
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

const speaker=actor('speaker','party',1,2,{partyId:'party-1',skillBonuses:{persuasion:6}});
const teammate=actor('teammate','party',2,3,{partyId:'party-1',skillBonuses:{persuasion:6}});
const other=actor('other','party',2,4,{partyId:'party-2'});
const yeemik=actor('yeemik','hostile',4,2,{name:'Yeemik'});
const talk={...newBattle(),actors:[speaker,teammate,other,yeemik],wallData:wallData(),
  controllers:{speaker:'one',teammate:'two',other:'three'}};
const online=new Set(['one','two','three']);
assert.deepEqual(nearbyParleys(talk,map,speaker,online),['yeemik']);
beginParley(talk,map,speaker,'yeemik','one',online);
assert.throws(()=>beginParley(talk,map,teammate,'yeemik','two',online),/outside combat/);
assert.throws(()=>chooseParley(talk,map,teammate,'offer','two'),/speaker/);
assert.doesNotMatch(renderParley(talk,map,'party-1','two',online),/data-play="parley-choice"/);
assert.equal(renderParley(talk,map,'party-2','three',online),'');
assert.equal(renderParley(talk,{...map,key:'next-floor'},'party-1','one',online),'');
exploreToken(talk,teammate,3,3,map);
assert.equal(teammate.x,3,'A teammate can move during the standoff');
chooseParley(talk,map,speaker,'offer','one');
const before=JSON.parse(JSON.stringify(talk));
online.delete('one');
beginParley(talk,map,teammate,'yeemik','two',online);
chooseParley(talk,map,teammate,'persuade','two',()=>.99);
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
console.log('Adventure Stealth, scoped vision cones, speaker lock and takeover, lifecycle triggers and verified encounter pins passed.');
