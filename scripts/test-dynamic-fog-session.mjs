import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {sessionRequest} from '../worker/session.mjs';
import {trainingMap,trainingActors} from '../dist/encounters.mjs';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {createMovingFog,rememberDynamicVision} from '../dist/dynamic-fog.mjs';
import {hasExplored,saveExplored} from '../dist/fog-memory.mjs';
const db=new DatabaseSync(':memory:');for(const name of ['0000_shared_tables.sql','0001_session_chat.sql','0002_session_players.sql','0003_session_images.sql','0004_room_creator_auth.sql','0005_accounts.sql','0006_profile_photos.sql','0007_session_voice.sql','0008_session_player_auth.sql'])db.exec(await readFile(new URL('../drizzle/'+name,import.meta.url),'utf8'));
const DB={prepare(sql){let args=[];return{bind(...v){args=v;return this;},async first(key){const row=db.prepare(sql).get(...args);return key?row?.[key]??null:row??null;},async all(){return{results:db.prepare(sql).all(...args)};},async run(){return{meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}};},async batch(items){return Promise.all(items.map(x=>x.run()));}};
const origin='https://fog.test',api=(path,method='GET',value)=>sessionRequest(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json'},body:value?JSON.stringify(value):undefined}),{DB});
const battle={...newBattle(),actors:trainingActors(),fogEnabled:true,fogSettings:{sharedVision:false,remember:true,opacity:.9,exploredOpacity:.6,softness:1.5,blockMovement:true},wallData:{manual:true,walls:[{x1:7.24,y1:0,x2:7.24,y2:9}],doors:[{id:'win-1',x1:7.24,y1:2,x2:7.24,y2:3,state:'window',label:'Window'}]},ceilingFt:10,regionCeilings:{}};
battle.actors[0].vision={enabled:true,range:60,angle:270,facing:90};rememberDynamicVision(battle,trainingMap);saveExplored(battle,trainingMap);
const created=await api('/api/sessions','POST',{map:trainingMap,state:{battle,alignment:null}});assert.equal(created.status,201,'sessions with windows and ceilings must share');const {id}=await created.json(),path='/api/sessions/'+id;
const first=await(await api(path)).json();assert.deepEqual(first.state.battle.wallData,battle.wallData);assert.deepEqual(first.state.battle.fogMemoryByActor,battle.fogMemoryByActor);
let state=structuredClone(first.state);state.battle.actors[0].vision.range=45;assert.equal((await api(path,'PUT',{revision:first.revision,state})).status,200);
const resumed=await(await api(path)).json();assert.equal(resumed.state.battle.actors[0].vision.range,45);assert.equal(resumed.state.battle.fogSettings.softness,1.5);
for(const corrupt of [s=>s.battle.actors[0].vision.range=-1,s=>s.battle.wallData.walls[0].x1=null,s=>s.battle.fogSettings.opacity=2,s=>s.battle.fogMemoryByActor={intruder:{cols:1,rows:1,data:'AQ=='}}]){state=structuredClone(resumed.state);corrupt(state);assert.equal((await api(path,'PUT',{revision:resumed.revision,state})).status,400);}
assert.equal((await api(path,'PUT',{revision:first.revision,state:resumed.state})).status,409);
// Saved exploration can reach the destination before a client has drawn the walk there.
const floor={key:'walkway',cols:24,rows:10};
const walker=makeActor({name:'Walker',side:'party',partyId:'party-1',hp:10,x:2,y:4,
  vision:{range:15},sceneKey:floor.key});
const outsider=makeActor({name:'Other party',side:'party',partyId:'party-2',hp:10,x:22,y:8,
  vision:{range:15},sceneKey:floor.key});
const walk={...newBattle(),actors:[walker,outsider],controllers:{[walker.id]:'walker',[outsider.id]:'outsider'},
  wallData:{manual:true,walls:[{x1:0,y1:5,x2:24,y2:5}],doors:[]}};
let time=0,walking=false;
const fog=createMovingFog(()=>time);
const motion={moving:id=>walking && id===walker.id,positions:new Map([[walker.id,{x:2,y:4}]])};
const sight=()=>fog.sample(walk,floor,'walker','room',motion);
rememberDynamicVision(walk,floor);
assert.ok(sight().visible.has('2:4'));
walker.x=15;
rememberDynamicVision(walk,floor,[{actor:walker.id,path:[{x:7,y:4},{x:8,y:4},{x:9,y:4},{x:10,y:4}]}]);
walking=true;
const firstFrame=sight();
assert.ok(firstFrame.visible.has('2:4'));
assert.ok(!firstFrame.visible.has('15:4') && !hasExplored(firstFrame.memory,15,4),
  'The destination is still fully concealed when the walk begins');
time+=50;motion.positions.set(walker.id,{x:8.4,y:4});
const midFrame=sight();
assert.ok(midFrame.visible.has('8:4'));
assert.ok(!midFrame.visible.has('8:5'),'The moving vision still respects the wall');
assert.ok(hasExplored(midFrame.memory,2,4));
assert.ok(!midFrame.visible.has('15:4') && !hasExplored(midFrame.memory,15,4));
assert.ok(!midFrame.visible.has('22:8'),'An unrelated party does not provide sight');
walking=false;
assert.ok(sight().visible.has('15:4'));
assert.ok(hasExplored(sight().memory,8,4),'An explored combat waypoint stays in memory after the animation');
assert.notEqual(fog.sample(walk,{...floor,key:'other-floor'},'walker','room',motion).memory,midFrame.memory,
  'An animated reveal cannot carry over to another floor');
console.log('Shared room wall/vision/memory persistence, geometry and setting validation, and stale-write protection verified.');
