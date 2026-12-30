import assert from 'node:assert/strict';
import {adventureScene} from '../dist/adventure-library/index.mjs';
import {adventureProblems,validAdventureDelta} from '../dist/adventure-schema.mjs';
import {runAdventureHooks} from '../dist/adventure-triggers.mjs';
import {resetSceneBoard} from '../dist/board-reset.mjs';
import {makeActor,newBattle,exploreToken} from '../dist/combat.mjs';
import {printedCell,printedRect} from '../dist/cragmaw-geometry.mjs';
import {cragmawHideoutMap} from '../dist/encounters.mjs';
import {hubActions,runHubAction} from '../dist/hub-quests.mjs';
import {kennelPole,KENNEL_LAYOUT} from '../dist/kennel-wolves.mjs';
import {commitRoomState,roomBattle,travelRoom} from '../dist/room-state.mjs';
import {computeStatePatch,applyStatePatch} from '../dist/state-patch.mjs';

const area=(id,...bounds)=>({id,points:printedRect(...bounds),entry:{name:id}});
const map={...cragmawHideoutMap,regions:[
  area('01b',8,17,12,19),area('021',14,9,19,12),area('025',8,5,11,6),
  area('029',14,3,20,5),area('02f',3,4,6,10),area('034',21,3,28,9),
]};
const other={...map,id:'other',key:'adventure/LMoP/Side Cave.webp'};
const playerMap={...map,key:'adventure/LMoP/Cragmaw Hideout (Player).webp',
  width:4500,height:3136,offsetX:-7*4500/4937,offsetY:-13*3136/3439,
  cellWidth:165*4500/4937,cellHeight:165*3136/3439};
assert.equal(adventureScene(playerMap),adventureScene(map));
assert.deepEqual(printedCell(playerMap,15,4),printedCell(map,15,4));
assert.equal(adventureScene(other),null);
assert.ok(adventureProblems({...adventureScene(map),hooks:[{event:'unknown',handler:'sildar'}]}).length);
assert.ok(validAdventureDelta({sceneProps:{[map.key]:{signal:{state:'used'}}}}));
assert.ok(validAdventureDelta({sceneProps:{[playerMap.key]:{signal:{state:'used'}}}}));

const actor=(id,side,col,row,data={})=>makeActor({
  id,name:id,side,hp:30,maxHp:30,...printedCell(map,col,row),...data,
});
const setup=()=>({...newBattle(),sceneReady:true,fogEnabled:false,fogDefaultApplied:true,
  wallData:{manual:true,walls:[],doors:[]}});
const battle=setup();
const hero=actor('hero','party',15,10,{skillBonuses:{'animal handling':5}});
const wolves=[15,16,17].map((col,i)=>actor('Wolf '+(i+1),'neutral',col,9,{statName:'Wolf',origin:'021'}));
const captive=actor('Sildar Hallwinter','neutral',5,6,{hp:1});
const guard=actor('Yeemik','hostile',6,6,{origin:'02f'});
battle.actors.push(hero,...wolves,captive,guard);
runAdventureHooks('ready',battle,map);
assert.ok(wolves.every(wolf=>wolf.chained));
assert.equal(kennelPole(battle).layout,KENNEL_LAYOUT);
const {x:ropeX,y:ropeY}=kennelPole(battle);
Object.assign(hero,{x:ropeX,y:ropeY});
const actionIds=()=>runAdventureHooks('actions',battle,map,{actor:hero}).flat().map(action=>action.id);
assert.ok(actionIds().includes('kennel-calm'));
runAdventureHooks('use',battle,map,{actor:hero,action:'kennel-calm',random:()=>.99});
assert.equal(battle.flags.cragmaw_wolves_calmed,true);
runAdventureHooks('use',battle,map,{actor:hero,action:'kennel-pet'});
assert.equal(battle.flags.cragmaw_wolves_befriended,true);
assert.ok(wolves.every(wolf=>wolf.kennelAlly));
Object.assign(hero,printedCell(map,4,6));
assert.ok(!actionIds().includes('rescue-sildar'));
assert.throws(()=>runAdventureHooks('use',battle,map,{actor:hero,action:'rescue-sildar'}),/Clear the goblin den/);
guard.hp=0;guard.dead=true;
assert.ok(actionIds().includes('rescue-sildar'));
const beforeRescue=structuredClone(commitRoomState(null,map,battle));
runAdventureHooks('use',battle,map,{actor:hero,action:'rescue-sildar'});
assert.equal(battle.flags.sildar_freed,true);
assert.ok(!actionIds().includes('rescue-sildar'));
assert.ok(hubActions(battle,map,hero).some(action=>action.id==='return-hub'));
assert.ok(hubActions(battle,map,hero).some(action=>action.id==='continue-phandalin'));
const rescued=commitRoomState(beforeRescue,map,battle);
assert.equal(applyStatePatch(structuredClone(beforeRescue),computeStatePatch(beforeRescue,rescued)).battle.flags.sildar_freed,true);
assert.equal(runHubAction('continue-phandalin',battle,map,hero).discovery.name,'On to Phandalin');

const danger=setup();
const walker=actor('walker','party',8,6,{weight:160});
danger.actors.push(walker);
runAdventureHooks('ready',danger,map);
// A walk past goes round the rubble, so this one heads onto it.
exploreToken(danger,walker,11,6,map);
assert.equal(danger.flags.cragmaw_ledge_collapsed,true);
const lookout=actor('Lookout','hostile',15,4,{origin:'029',altitudeFt:20});
danger.actors.push(lookout);
Object.assign(walker,printedCell(map,12,9));
const [signal]=runAdventureHooks('approach',danger,map,{actor:walker,random:()=>0});
assert.equal(signal.kind,'flood');
assert.equal(signal.result.spotted.id,walker.id);
assert.equal(danger.flags.cragmaw_flood_released,true);
const events=danger.actionEvents.length;
assert.deepEqual(runAdventureHooks('approach',danger,map,{actor:walker}),[]);
const pool=printedCell(map,25,5);
assert.equal(danger.terrain[pool.x+':'+pool.y],'water');
const rebuilt=await resetSceneBoard(danger,map,{populate:()=>{}});
assert.equal(rebuilt.terrain[pool.x+':'+pool.y],'water');
assert.equal(rebuilt.actionEvents.length,events,'Board reset restores water without replaying the surge');

const legacy=setup();
legacy.story={visited:['021'],rescued:true,flood:{released:true,at:100},
  westernPassage:{seeded:true,collapsed:true,at:200},kennel:{layout:KENNEL_LAYOUT,befriended:true,calmed:true,freed:true}};
legacy.actors.push(actor('legacy','party',9,18),actor('Wolf 1','party',16,11,{
  origin:'021',kennelWolf:true,kennelAlly:true,chained:false,hp:5,
}),actor('Wolf 2','hostile',17,11,{origin:'021',kennelWolf:true,chained:false,hp:0,dead:true}));
legacy.terrain[pool.x+':'+pool.y]='water';
const baseline=JSON.parse(JSON.stringify(commitRoomState(null,map,legacy)));
const reopened=roomBattle(baseline);
const savedActors=structuredClone(reopened.actors);
const savedStory=structuredClone(reopened.story);
runAdventureHooks('ready',reopened,map);
assert.deepEqual(reopened.actors,savedActors);
assert.deepEqual(reopened.story,savedStory);
for (const flag of ['sildar_freed','cragmaw_flood_released','cragmaw_ledge_collapsed','cragmaw_wolves_befriended','cragmaw_wolves_freed']) {
  assert.equal(reopened.flags[flag],true);
}
assert.deepEqual(reopened.log,[]);
assert.equal(reopened.fogEnabled,false);
const next=commitRoomState(baseline,map,reopened);
const returned=travelRoom(travelRoom(next,other),map);
const back=roomBattle(returned);
runAdventureHooks('ready',back,map);
assert.deepEqual(back.flags,reopened.flags);
assert.deepEqual(back.log,[]);
assert.equal(back.terrain[pool.x+':'+pool.y],'water');
assert.equal(back.actors.find(a=>a.id==='Wolf 1').hp,5);
assert.ok(back.actors.find(a=>a.id==='Wolf 2').dead);
assert.deepEqual(runAdventureHooks('actions',back,other,{actor:back.actors[0]}),[]);
assert.equal(setup().flags,undefined,'A second expedition starts without the first expedition’s flags');
console.log('Cragmaw blueprint lifecycle, Sildar quest progression, hazards, legacy save migration, travel and reset passed.');
