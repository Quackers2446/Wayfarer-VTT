import assert from 'node:assert/strict';
import {registerAdventureScene} from '../dist/adventure-library/index.mjs';
import {adventureProblems,validEncounterDraft,validAdventureLighting} from '../dist/adventure-schema.mjs';
import {changeSceneLighting,darkvisionFromSenses,perceivedLight,sightPerceptionPenalty} from '../dist/adventure-lighting.mjs';
import {discoverAdventureProps,fireAdventureTraps} from '../dist/adventure-props.mjs';
import {editEncounterPin} from '../dist/encounter-draft.mjs';
import {observeExplorationStep} from '../dist/stealth-engine.mjs';
import {attackMode,canSee,makeActor,newBattle,advanceTime,exploreToken} from '../dist/combat.mjs';
import {customZoneTriggers,projectEnvironmentZones} from '../dist/custom-spells.mjs';
import {viewerVision} from '../dist/dynamic-fog.mjs';
import {commitRoomState,roomBattle,travelRoom} from '../dist/room-state.mjs';
import {cragmawHideoutMap,trainingMap,ypHubMaps} from '../dist/encounters.mjs';
import {validAdventureLighting as validWorkerLighting} from '../worker/adventure-schema.mjs';

const map={module:'QA',key:'light-test',width:100,height:100,size:10,cols:10,rows:10,offsetX:0,offsetY:0,regions:[]};
const token=(id,side,x,y,extra={})=>makeActor({id,name:id,side,x,y,hp:24,maxHp:24,...extra});
const scout=token('Scout','party',2,3);
const foe=token('Goblin','hostile',5,3);
const battle={...newBattle(),actors:[scout,foe],wallData:{manual:true,walls:[],doors:[]}};
assert.ok(canSee(battle,scout,foe,map),'Existing rooms retain legacy sight');
const config={mode:'authored',ambient:'dark',sources:[{point:[.15,.35],bright:5,dim:15}]};
assert.ok(validAdventureLighting(config) && validWorkerLighting(config));
assert.equal(validAdventureLighting({...config,sources:[{point:[.15,.35],bright:15,dim:10}]}),false);
battle.wallData=changeSceneLighting(battle,map,config);
assert.equal(perceivedLight(battle,map,scout,{x:2,y:3}),'bright');
assert.equal(perceivedLight(battle,map,scout,{x:3,y:3}),'dim');
assert.equal(sightPerceptionPenalty(battle,map,scout,{x:3,y:3}),5);
assert.equal(canSee(battle,scout,foe,map),false);
assert.equal(canSee(battle,scout,foe),true,'Queries without a scene retain legacy light');
assert.equal(attackMode(battle,scout,foe,{map},true,15).disadvantage,true);
assert.equal(viewerVision(battle,map,null).visible.has('5:3'),false);
assert.equal(viewerVision(battle,map,null).dim.has('3:3'),true);
scout.darkvision=60;
assert.equal(perceivedLight(battle,map,scout,{x:3,y:3}),'bright');
assert.equal(perceivedLight(battle,map,scout,foe),'dim');
assert.equal(viewerVision(battle,map,null).visible.has('5:3'),true);
assert.equal(viewerVision(battle,map,null).dim.has('5:3'),true);
scout.darkvision=0;
scout.items=[{name:'Lantern',quantity:1,light:{radius:20}}];
assert.equal(canSee(battle,scout,foe,map),true);
battle.wallData.doors.push({x1:4,y1:0,x2:4,y2:10,id:'gate',state:'closed'});
assert.equal(perceivedLight(battle,map,scout,foe),'dark','A closed door stops the lantern');
assert.equal(canSee(battle,scout,foe,map),false);
battle.wallData.doors[0].state='open';
assert.equal(perceivedLight(battle,map,scout,foe),'bright');
assert.equal(darkvisionFromSenses(['{@sense darkvision} 60 ft.','blindsight 10 ft.']),60);

for (const scene of [trainingMap,ypHubMaps[0],cragmawHideoutMap]) {
  const existing={...newBattle(),actors:[scout,foe]};
  assert.equal(perceivedLight(existing,scene,scout,foe),'bright','Old training, tavern and cave rooms stay legacy');
}
const cave={...newBattle(),wallData:changeSceneLighting(newBattle(),cragmawHideoutMap,{mode:'authored'})};
assert.equal(perceivedLight(cave,cragmawHideoutMap,{x:6,y:6},{x:8,y:6}),'dark');

const trap={id:'vent',kind:'trap',name:'Acid vent',dc:13,placement:{kind:'point',point:[.25,.25],verified:true},
  effects:[{damage:[{formula:'2',type:'acid'}]}],
  zone:{radius:10,duration:24,difficult:true,effects:[
    {trigger:'enter',save:'dex',onSave:'half',damage:[{formula:'4',type:'acid'}]},
    {trigger:'start',damage:[{formula:'3',type:'acid'}]},
  ]}};
const plan={version:1,module:map.module,scene:map.key,props:[trap]};
assert.deepEqual(adventureProblems(plan),[]);
assert.ok(adventureProblems({...plan,props:[{...trap,zone:{...trap.zone,duration:-1}}]}).length);
assert.ok(validEncounterDraft({version:1,module:map.module,scene:map.key,candidates:[trap]}));
registerAdventureScene(plan);
const zoneOnlyMap={...map,key:'zone-only'};
registerAdventureScene({...plan,scene:zoneOnlyMap.key,props:[{...trap,effects:undefined}]});
const initialEntrant=token('Entrant','party',2,2,{sceneKey:zoneOnlyMap.key});
const loneZone={...newBattle(),actors:[initialEntrant],wallData:{manual:true,walls:[],doors:[]}};
fireAdventureTraps(loneZone,zoneOnlyMap,initialEntrant,{x:2,y:1},()=>0);
assert.equal(initialEntrant.hp,20,'Entering a zone-only trap applies the zone’s first entry effect');
const hero=token('Hero','party',2,2,{sceneKey:map.key});
const ally=token('Ally','party',5,2,{sceneKey:map.key,resist:['acid']});
const hazard={...newBattle(),actors:[hero,ally],wallData:{manual:true,walls:[],doors:[]}};
assert.deepEqual(fireAdventureTraps(hazard,map,hero,{x:2,y:1},()=>0),['vent']);
assert.equal(hero.hp,22,'The immediate effect applies without also repeating the zone’s entry damage');
assert.equal(hazard.spellZones[0].caster,null);
assert.ok(hazard.spellZones[0].difficult);
customZoneTriggers(hazard,hero,'start',undefined,()=>0);
customZoneTriggers(hazard,hero,'start',undefined,()=>0);
assert.equal(hero.hp,19,'Zone hits once at the start of the same turn');
const stored=JSON.parse(JSON.stringify(commitRoomState(null,map,hazard)));
const reloaded=roomBattle(stored,map);
const loadedAlly=reloaded.actors.find(actor=>actor.id===ally.id);
Object.assign(loadedAlly,{x:4,y:2});
customZoneTriggers(reloaded,loadedAlly,'enter',{x:5,y:2},()=>0);
assert.equal(loadedAlly.hp,22,'The saved zone applies the enter effect and resistance');
assert.ok(reloaded.actionEvents.some(event=>event.kind==='hazard' && /entered area/.test(event.action)));
const shifted={...map,offsetX:-10};
projectEnvironmentZones(reloaded,shifted);
assert.equal(reloaded.spellZones[0].square.x,3,'The persistent zone follows the normalized map anchor');
const other={...map,key:'side-map'};
const applied=commitRoomState(stored,map,reloaded);
const away=travelRoom(applied,other);
assert.equal(away.battle.spellZones.length,0);
const returned=travelRoom(away,map);
assert.equal(returned.battle.spellZones.length,1);
advanceTime(returned.battle,24);
assert.equal(returned.battle.spellZones.length,0);
const rebuilt=roomBattle(commitRoomState(applied,map,returned.battle),map);
const finalHp=rebuilt.actors[0].hp;
exploreToken(rebuilt,rebuilt.actors[0],3,2,map);
assert.equal(rebuilt.actors[0].hp,finalHp,'An expended trap and expired zone never replay');

// Spell-zone lighting (Flaming Sphere / Moonbeam), dark vs lit wall-door discovery, dim stealth, and zone-only traps.
const spellLightMap={module:'QA',key:'spell-light-test',width:100,height:100,size:10,cols:10,rows:10,offsetX:0,offsetY:0,regions:[]};
const observer=token('Observer','party',2,3);
const target=token('Target','hostile',5,3);
const spellBoard={...newBattle(),actors:[observer,target],
  wallData:{manual:true,walls:[],doors:[],sceneLighting:{mode:'authored',ambient:'dark',regions:{},sources:[]}},
  spellZones:[{id:'sphere',custom:true,name:'Flaming Sphere',square:{x:5,y:3},cells:['5:3']}]};
assert.equal(perceivedLight(spellBoard,spellLightMap,observer,target),'bright','Flaming Sphere illuminates its square and 20 ft bright radius');
assert.equal(canSee(spellBoard,observer,target,spellLightMap),true,'A saved sphere with no obscuration flag does not hide its own square');
spellBoard.wallData.walls.push({x1:4,y1:0,x2:4,y2:10});
assert.equal(canSee(spellBoard,observer,target,spellLightMap),false);
spellBoard.spellZones=[{id:'moon',custom:true,name:'Moonbeam',square:{x:2,y:3},cells:['2:3'],blocksVision:false}];
assert.equal(perceivedLight(spellBoard,spellLightMap,observer,{x:2,y:3}),'dim','Moonbeam casts dim light on its square');
assert.equal(perceivedLight(spellBoard,spellLightMap,observer,{x:3,y:3}),'dark','Moonbeam light stays inside the beam');
spellBoard.spellZones=[{id:'dawn',name:'Dawn',cells:['2:3'],blocksVision:false}];
assert.equal(perceivedLight(spellBoard,spellLightMap,observer,{x:2,y:3}),'bright');
assert.equal(perceivedLight(spellBoard,spellLightMap,observer,{x:3,y:3}),'dark','Dawn lights its cylinder');

const doorSecretMap={module:'QA',key:'door-light-test',width:100,height:100,size:10,cols:10,rows:10,offsetX:0,offsetY:0,regions:[]};
const zoneTrapPin={id:'spore-cloud',kind:'trap',name:'Spore Cloud',dc:14,discoveryDC:14,disarmDC:13,
  placement:{kind:'point',point:[.65,.55],verified:true},
  zone:{radius:10,duration:18,difficult:true,effects:[{trigger:'enter',save:'con',onSave:'half',damage:[{formula:'5',type:'poison'}]}]}};
registerAdventureScene({version:1,module:'QA',scene:doorSecretMap.key,stealth:true,
  lightingMode:'authored',lighting:{ambient:'dark',sources:[{point:[.25,.55],bright:15,dim:30}]},
  props:[
    {id:'split-secret',kind:'secretDoor',name:'Wall secret',placement:{kind:'wall',from:[.4,.4],to:[.4,.6],verified:true},discoveryDC:12},
    zoneTrapPin,
  ]});
const seeker=token('Seeker','party',3,5,{sceneKey:doorSecretMap.key});
const secretBoard={...newBattle(),actors:[seeker],wallData:{manual:true,walls:[
  {x1:4,y1:0,x2:4,y2:4},{x1:4,y1:4,x2:4,y2:6},{x1:4,y1:6,x2:4,y2:10},
],doors:[]}};
assert.equal(discoverAdventureProps(secretBoard,doorSecretMap,seeker,12).length,1,'Secret door is discoverable from the lit side of a wall bordering darkness');
Object.assign(seeker,{x:6,y:5});
assert.equal(discoverAdventureProps(secretBoard,doorSecretMap,seeker,20,{active:true}).length,0,'Trap underfoot in total darkness is unseen without darkvision or light');
assert.deepEqual(fireAdventureTraps(secretBoard,doorSecretMap,seeker,{x:5,y:5},()=>0),['spore-cloud']);
assert.equal(seeker.hp,19,'Zone-only trap applies its enter effect on trigger step');
assert.equal(secretBoard.spellZones[0].difficult,true);

const stealthDimMap={module:'QA',key:'stealth-dim-test',width:100,height:100,size:10,cols:10,rows:10,offsetX:0,offsetY:0,regions:[]};
registerAdventureScene({version:1,module:'QA',scene:stealthDimMap.key,stealth:true,
  lightingMode:'authored',lighting:{ambient:'dim',sources:[]},props:[]});
const rogue=token('Rogue','party',2,5,{partyId:'party-1',x:2,y:5});
const sentry=token('Sentry','hostile',5,5,{vision:{angle:120,facing:180,range:40},passivePerception:13});
const dimStealth={...newBattle(),actors:[rogue,sentry],wallData:{manual:true,walls:[],doors:[]}};
assert.equal(observeExplorationStep(dimStealth,stealthDimMap,rogue),null,'First sighting in dim light starts suspicious rather than immediate alert');
assert.equal(sentry.awareness['party-1'].state,'suspicious');

const edited=editEncounterPin(doorSecretMap,{manual:true,walls:[],doors:[]},{
  id:'zone-only-pin',kind:'trap',point:[.65,.55],
  form:{name:'Spore Vent',dc:13,discoveryDC:14,disarmDC:14,save:'con',damage:'',type:'poison',zoneDuration:'24',zoneRadius:'10',zoneDamage:'2d6',zoneTrigger:'enter',zoneDifficult:true},
});
assert.ok(validEncounterDraft(edited.encounterDraft));
assert.equal(edited.encounterDraft.candidates[0].effects,undefined);
assert.equal(edited.encounterDraft.candidates[0].zone.difficult,true);
console.log('Authored light, darkvision, carried lights, closed doors, legacy rooms, spell lights, stealth dim penalties and persistent trap-zone timing, travel and expiry passed.');
