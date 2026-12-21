import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {advanceTime,canStand,castSpell,exploreToken,lineClear,makeActor,newBattle,spellHasAutomation} from '../dist/combat.mjs';
import {insideShelter} from '../dist/camp-shelter.mjs';
import {delveMap} from '../dist/delve.mjs';
import {delvePatrol} from '../dist/delve-rest-encounters.mjs';
import {loadRestEncounters,restPolicy,takeDungeonRest} from '../dist/dungeon-rests.mjs';
import {noticesEnemy} from '../dist/exploration.mjs';
import {sceneRestStatus} from '../dist/rest-manager.mjs';

const source=await readFile(new URL('../dist/rest-encounters.json',import.meta.url));
globalThis.fetch=async()=>new Response(source);
await loadRestEncounters();
const dice=(...values)=>()=>values.shift()??.99;
const spell=edition=>({name:"Leomund's Tiny Hut",key:'leomunds tiny hut',reference:(edition==='2024'?'xphb':'phb')+'|leomunds tiny hut',level:3,edition,prepared:true});
const square={x:6,y:6};
const map={module:'Delve',key:'delve:rest-test',id:'rest-test',width:750,height:750,rows:15,cols:15,size:50,offsetX:0,offsetY:0,regions:[],pixel:{theme:'keep',step:0,rooms:[]}};
function setup(edition='2024',withAlly=true){
  const battle=newBattle();
  const hero=makeActor({id:'hero',name:'Wizard',side:'party',...square,sceneKey:map.key,level:5,hp:7,maxHp:28,
    slots:{3:{current:1,maximum:2}},spells:[spell(edition)],skillBonuses:{perception:4}});
  const ally=makeActor({id:'ally',name:'Ally',side:'party',x:7,y:6,sceneKey:map.key,level:5,hp:12,maxHp:35});
  battle.actors=withAlly?[hero,ally]:[hero];
  return {battle,hero,ally};
}

for(const theme of ['keep','underdark','forge']){
  const floor=delveMap({plan:{theme,step:0,seed:8,id:'rest-tables'},levels:[4,4]});
  const {battle,hero,ally}=setup();
  const policy=restPolicy(floor,battle);
  assert.equal(policy.rows.length,6);
  assert.equal(policy.id,'delve-rest-'+theme);
  for(const row of policy.rows.filter(row=>row.groups)){
    const easy=delvePatrol({...floor,pixel:{...floor.pixel,step:-2}},[{...hero,level:4}],row);
    const hard=delvePatrol({...floor,pixel:{...floor.pixel,step:2}},Array.from({length:4},()=>hero),row);
    assert.notDeepEqual(easy,hard);
    const solo=delvePatrol(floor,[{...hero,level:1}],row);
    assert.equal(solo.length,1,'Each theme supplies a light encounter for a level 1 solo character.');
  }
  const shrine=floor.pixel.rooms.find(room=>room.type==='shrine');
  if(shrine){
    Object.assign(hero,{x:shrine.x+1,y:shrine.z+1,sceneKey:floor.key});
    Object.assign(ally,{x:shrine.x+2,y:shrine.z+1,sceneKey:floor.key});
    assert.equal(sceneRestStatus(battle,floor,hero).safe,true);
    const result=await takeDungeonRest(battle,floor,false,{random:()=>{throw Error('A shrine should not roll for wanderers.');}});
    assert.equal(result.checks,0);
  }
}

{
  const {battle}=setup();
  await assert.rejects(takeDungeonRest(battle,map,true,{confirmed:true}),/Driftwood or gather inside/);
  const patrol=await takeDungeonRest(battle,map,false,{confirmed:true,random:dice(0,0)});
  assert.equal(patrol.completed,false);
  assert.equal(patrol.checks,1);
  assert.equal(patrol.elapsed,1800);
  assert.equal(battle.round,1);
  assert(battle.actors.some(actor=>actor.side==='hostile'));
  battle.actors=battle.actors.filter(actor=>actor.side==='party');
  battle.round=0;
  const resumed=await takeDungeonRest(battle,map,false,{confirmed:true});
  assert.equal(resumed.checks,0);
  assert.equal(resumed.completed,true);
  assert.equal(battle.elapsed,3600);
}

{
  const {battle}=setup();
  const result=await takeDungeonRest(battle,map,false,{confirmed:true,watchId:'hero',random:dice(0,0,.99)});
  assert.equal(result.completed,true);
  assert.equal(result.watchSpotted,true);
  assert.equal(result.spawned.length,0,'A good watch can stay quiet and let a passing patrol go by.');
}

for(const edition of ['2014','2024']){
  const {battle,hero,ally}=setup(edition);
  assert.equal(spellHasAutomation(hero.spells[0]),true);
  castSpell(battle,hero,null,hero.spells[0],0,{map,ritual:true});
  assert.equal(hero.slots[3].current,1);
  assert.equal(battle.elapsed,660);
  const hut=battle.spellZones[0];
  assert.deepEqual(hut.shelter.occupants,['hero','ally']);
  assert.equal(hut.expires-battle.elapsed,28800);
  const outside=makeActor({id:'outside',x:6,y:2});
  assert.equal(canStand(battle,outside,5,6,map),false);
  assert.equal(lineClear(battle,hero,outside,map,{vision:true}),true);
  assert.equal(lineClear(battle,outside,hero,map,{vision:true}),false);
  assert.equal(lineClear(battle,hero,outside,map),false);
  assert.equal(lineClear(battle,hero,outside,map,{spellRank:4}),edition==='2024');
  ally.x=10;
  assert.equal(sceneRestStatus(battle,map,hero).shelter,undefined);
  await assert.rejects(takeDungeonRest(battle,map,true),/gather inside/);
  ally.x=7;
  const rested=await takeDungeonRest(battle,map,false,{watchId:'hero',random:dice(0,.25,.99)});
  assert.equal(rested.completed,true);
  assert.equal(rested.waitingSpotted,true);
  assert.equal(battle.round,0);
  const foes=battle.actors.filter(actor=>actor.side==='hostile');
  assert(foes.length>0);
  assert(foes.every(foe=>!insideShelter(hut,foe)));
  const reloaded=JSON.parse(JSON.stringify(battle));
  const walker=reloaded.actors.find(actor=>actor.id==='ally');
  exploreToken(reloaded,walker,7,7,map);
  assert.equal(reloaded.round,0,'Walking inside does not wake the patrol.');
  exploreToken(reloaded,walker,7,3,map);
  assert.equal(reloaded.round,1,'A party member stepping out starts the encounter even while the caster stays inside.');
  assert(foes.every(foe=>reloaded.order.includes(foe.id)));
  assert.equal(reloaded.order.includes('hero'),false,'Characters behind the barrier stay out of combat until they emerge.');
  assert(reloaded.spellZones.some(zone=>zone.id===hut.id));
}

{
  const {battle,hero}=setup('2024',false);
  castSpell(battle,hero,null,hero.spells[0],3,{map});
  assert.equal(battle.elapsed,60);
  assert.equal(hero.slots[3].current,0);
  const result=await takeDungeonRest(battle,map,true,{random:dice(0,.25,.99)});
  assert.equal(result.checks,2);
  assert.equal(result.completed,true);
  assert.equal(result.waitingSpotted,false);
  const caster=battle.actors[0];
  const foe=battle.actors.find(actor=>actor.side==='hostile');
  assert(foe);
  assert.equal(caster.hp,caster.maxHp);
  assert.equal(caster.slots[3].current,2);
  assert.equal(battle.spellZones.length,0,'The hut expires as the full long rest finishes.');
  assert.equal(noticesEnemy(battle,map,caster,foe),false,'A waiting patrol holds until the caster leaves camp, even after expiration.');
  exploreToken(battle,caster,6,3,map);
  assert.equal(battle.round,1);
}

{
  const {battle,hero}=setup('2014',false);
  castSpell(battle,hero,null,hero.spells[0],3,{map});
  advanceTime(battle,1);
  await assert.rejects(takeDungeonRest(battle,map,true),/expire before this rest finishes/);
  exploreToken(battle,hero,6,3,map);
  assert.equal(battle.spellZones.length,0,'The hut vanishes when its caster walks out early.');
}

console.log('Themed resting tables, respite and interruption, Tiny Hut rituals and duration, shelter coverage, and persistent waiting ambushes verified.');
