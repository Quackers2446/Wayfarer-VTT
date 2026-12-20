import assert from 'node:assert/strict';
import {makeActor,newBattle,castSpell,canSee,advanceTime,attackMode,rollStrike} from '../dist/combat.mjs';
import {sceneLighting,sceneLightSources,perceivedLight} from '../dist/adventure-lighting.mjs';
import {lightMasks,viewerVision} from '../dist/dynamic-fog.mjs';
import {cragmawHideoutMap,ypHubMaps} from '../dist/encounters.mjs';
import {activeHandLight,changeHandLight} from '../dist/carried-light.mjs';
import {commitRoomState,roomBattle} from '../dist/room-state.mjs';
import {scoreEnemyTile} from '../dist/enemy-ai-roles.mjs';
import {aimTactics} from '../dist/tactical-preview.mjs';
import {createBoardEffects} from '../dist/board-effects.mjs';
import {actionSounds} from '../dist/audio-engine.mjs';

const map={module:'QA',key:'dark-qa',title:'Dark room',width:150,height:110,size:10,cols:15,rows:11,offsetX:0,offsetY:0,regions:[]};
const token=(id,side,x,y,extra={})=>makeActor({id,name:id,side,x,y,sceneKey:map.key,hp:18,maxHp:18,...extra});
const spell=(name,level)=>({name,key:name.toLowerCase(),reference:'phb|'+name.toLowerCase(),level,edition:'2014',timing:'action'});
const sword={name:'Greatsword',twoHanded:true,bonus:5,reach:5,damage:'2d6+3',type:'slashing'};
const pistol={name:'Sling',normalRange:30,longRange:120,bonus:5,damage:'1d4+3',type:'bludgeoning'};

// Floors drawn from their own plan (the Driftwood) have no authored lighting to opt into.
for(const authored of [cragmawHideoutMap,...ypHubMaps.filter(floor=>!floor.pixel)]){
  const legacy=commitRoomState(null,authored,newBattle());
  assert.equal(sceneLighting(roomBattle(JSON.parse(JSON.stringify(legacy)),authored),authored).mode,'legacy');
  const fresh=commitRoomState(null,authored,{...newBattle(),authoredLighting:true});
  assert.equal(sceneLighting(roomBattle(fresh,authored),authored).mode,'authored');
}

const caster=token('Caster','party',2,3,{partyId:'party-1',slots:{2:{current:2,maximum:2},3:{current:2,maximum:2}},items:[{name:'Torch',quantity:2}]});
const target=token('Goblin','hostile',5,3,{darkvision:60});
const rival=token('Rival','party',13,3,{darkvision:60,partyId:'party-2'});
const upstairs=token('Upstairs','party',5,3,{darkvision:60,partyId:'party-1',sceneKey:'other-floor'});
const battle={...newBattle(),actors:[caster,target,rival,upstairs],controllers:{Caster:'mine',Rival:'rival'},
  wallData:{manual:true,walls:[],doors:[],sceneLighting:{mode:'authored',ambient:'dark'}}};

assert.equal(canSee(battle,caster,target,map),false);
assert.equal(attackMode(battle,caster,target,{map},true,15).disadvantage,true);
caster.darkvision=60;
assert.equal(viewerVision(battle,map,'mine').dim.has('5:3'),true,'darkvision treats darkness as dim light');
assert.equal(viewerVision(battle,map,'mine').visible.has('14:3'),true);
caster.darkvision=15;
assert.equal(viewerVision(battle,map,'mine').visible.has('13:3'),false,'rival darkvision must never extend this party sight');
assert.equal(canSee(battle,upstairs,target,map),false);
assert.match(aimTactics(battle,map,caster,target,{weapon:pistol,visible:new Set([target.id])}).pills.join(' '),/Dim light/);

caster.darkvision=0;
changeHandLight(battle,map,caster,'torch');
assert.equal(caster.items[0].quantity,1);
assert.equal(perceivedLight(battle,map,caster,target),'bright');
const blindGoblin={...target,darkvision:0};
const from={x:5,y:3};
const visibleTarget=scoreEnemyTile(battle,map,blindGoblin,from,[caster],[pistol]);
const originalLight=caster.handLight;
delete caster.handLight;
const hiddenTarget=scoreEnemyTile(battle,map,blindGoblin,from,[caster],[pistol]);
assert.ok(visibleTarget>hiddenTarget,'monster position scoring prefers a target it can see');
caster.handLight=originalLight;
battle.wallData.doors=[{id:'door',state:'closed',x1:4,y1:0,x2:4,y2:11}];
assert.equal(perceivedLight(battle,map,caster,target),'dark');
assert.ok(lightMasks(battle,map)[0].points.every(point=>point.x<=4+1e-5));
battle.wallData.doors[0].state='open';
assert.equal(perceivedLight(battle,map,caster,target),'bright');
assert.match(aimTactics(battle,map,caster,target,{weapon:sword,visible:new Set([target.id])}).pills.join(' '),/both hands/);
battle.round=1;battle.order=['Caster','Goblin'];
assert.throws(()=>rollStrike(battle,caster,target,sword,{map},()=>.5),/two-handed/);
battle.round=0;
const dropped=changeHandLight(battle,map,caster,'drop');
assert.equal(activeHandLight(caster,battle),null);
assert.equal(dropped.x,2);
assert.equal(sceneLightSources(battle,map)[0].bright,20);
const reloaded=roomBattle(JSON.parse(JSON.stringify(commitRoomState(null,map,battle))),map);
assert.equal(sceneLightSources(reloaded,map)[0].x,2);
advanceTime(battle,3600);
assert.equal(sceneLightSources(battle,map).length,0);
assert.equal(battle.markers.length,0);

castSpell(battle,caster,caster,spell('Light',0),0,{map});
assert.equal(perceivedLight(battle,map,caster,target),'bright');
castSpell(battle,caster,null,spell('Darkness',2),2,{map,square:{x:5,y:3}});
assert.equal(caster.spellLights.length,0,'overlapping Darkness dispels the cantrip');
target.darkvision=60;
assert.equal(perceivedLight(battle,map,target,target),'dark');
target.classRules={edition:'2014',traits:["Devil's Sight"]};
assert.equal(perceivedLight(battle,map,target,target),'bright');
assert.equal(canSee(battle,target,caster,map),true);
assert.equal(canSee(battle,caster,target,map),false);
castSpell(battle,caster,null,spell('Daylight',3),3,{map,square:{x:5,y:3}});
assert.equal(battle.spellZones.some(zone=>zone.name==='Darkness'),false);
assert.equal(perceivedLight(battle,map,caster,target),'bright');
advanceTime(battle,3600);
assert.equal(perceivedLight(battle,map,caster,target),'dark');
assert.equal(battle.spellZones.some(zone=>zone.name==='Daylight'),false);

let time=0,scheduled;
const animated=createBoardEffects(()=>{}, {now:()=>time,animate:callback=>{scheduled=callback;return 1;},cancel:()=>{}});
animated.sync('room:floor','one');
animated.start({kind:'attack',melee:true,actor:'Caster'},Boolean,caster,target);
time=60;assert.ok(animated.offset('Caster').x>.2);
animated.reveal({kind:'spell',areaEffect:true,impacts:[{x:5,y:3,amount:12,critical:true}],type:'fire'},Boolean,caster);
assert.equal(animated.decals.length,1);
const point={x:2,y:3};
assert.equal(animated.position('Caster',point),point);
assert.equal(animated.position('Caster',{x:4,y:3}),point);
time=150;scheduled();assert.equal(animated.offset('Caster'),null);
animated.sync('room:other-floor','one');assert.equal(animated.decals.length,0);
const motionPreference=globalThis.matchMedia;
globalThis.matchMedia=()=>({matches:true});
animated.start({kind:'attack',melee:true,actor:'Caster'},Boolean,caster,target);
assert.equal(animated.offset('Caster'),null);
animated.reveal({kind:'spell',areaEffect:true,type:'cold',impacts:[{x:5,y:3,actor:'Goblin',critical:true,amount:15}]},Boolean,caster,
  {animate:()=>assert.fail('Reduced motion disables camera shake.')});
assert.equal(animated.offset('Goblin'),null);
assert.equal(animated.decals.length,1,'reduced motion still shows static aftermath');
globalThis.matchMedia=motionPreference;

assert.deepEqual(actionSounds({kind:'attack',outcome:'Critical hit'},'reveal'),['critical']);
assert.deepEqual(actionSounds({kind:'spell',type:'cold'},'reveal'),['frost']);
assert.deepEqual(actionSounds({kind:'lockpick'},'reveal'),['lock']);
assert.deepEqual(actionSounds({kind:'attack'},'start'),['swing']);
console.log('Scene opt-in and reload, wall-clipped light, party and floor sight, torch economy, spell light and magical darkness, and sensory cues passed.');
