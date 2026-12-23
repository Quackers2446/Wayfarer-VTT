import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import '../dist/undermountain-opening.mjs';
import {undermountainMap as map} from '../dist/adventure-library/wdmm/dungeon-level.mjs';
import {populateUndermountainLevel} from '../dist/adventure-library/wdmm/level-1-defaults.mjs';
import {distanceFt,exploreToken,makeActor,newBattle} from '../dist/combat.mjs';
import {engageEnemy} from '../dist/exploration.mjs';
import {observeExplorationStep} from '../dist/stealth-engine.mjs';
import {chooseParley,holdingParley,renderParley,sceneParley} from '../dist/parley-engine.mjs';
import {prepareUndermountainSentries} from '../dist/undermountain-opening.mjs';
import {runAdventureHooks} from '../dist/adventure-triggers.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {crossesMapWall,getWallData,mapFloor,toggleDoor} from '../dist/map-walls.mjs';

async function arrive() {
  const previous=globalThis.fetch;
  globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
  const battle={...newBattle(),sceneReady:true,controllers:{aria:'u1'},actors:[makeActor({id:'aria',name:'Aria',side:'party',partyId:'party-1',
    sceneKey:map.key,x:86,y:110,hp:30,maxHp:30,darkvision:60,currency:{gp:30}})]};
  try {await loadRules();await populateUndermountainLevel(map,battle);}
  finally {globalThis.fetch=previous;}
  prepareUndermountainSentries(map,battle);
  runAdventureHooks('ready',battle,map,{});
  return battle;
}
// The same rule play.mjs applies on every step of a walk.
const spotted=(battle,actor)=>observeExplorationStep(battle,map,actor,
  {ignore:holdingParley(battle,map,actor.partyId)});
// Walks from the winch toward Uktarl, opening doors on the way, until someone speaks or swings.
function walkToUktarl(battle) {
  const aria=battle.actors[0],uktarl=()=>battle.actors.find(actor=>actor.name==='Uktarl Krannoc');
  const doorsOpen=(walls,id)=>({...walls,doors:walls.doors.map(door=>!id || door.id===id ? {...door,state:'open'} : door)});
  for (let guard=0;guard<80 && !battle.round && !sceneParley(battle,map,'party-1');guard++) {
    const through={...newBattle(),wallData:doorsOpen(map.wallData)};
    const previous=new Map([[aria.x+':'+aria.y,null]]),queue=[{x:aria.x,y:aria.y}];
    let end;
    for (let i=0;i<queue.length && !end;i++) for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const from=queue[i],to={x:from.x+dx,y:from.y+dy},key=to.x+':'+to.y;
      if (previous.has(key) || !mapFloor(map,to.x,to.y) || crossesMapWall(map,from,to,through)) continue;
      previous.set(key,from.x+':'+from.y);queue.push(to);
      if (distanceFt({...aria,...to},uktarl())<=5) {end=key;break;}
    }
    const path=[];
    for (let key=end;key;key=previous.get(key)) {const [x,y]=key.split(':').map(Number);path.unshift({x,y});}
    const [from,to]=path;
    if (crossesMapWall(map,from,to,battle)) {
      const walls=getWallData(map,battle);
      const door=walls.doors.find(door=>door.state!=='open' && !crossesMapWall(map,from,to,{...battle,wallData:doorsOpen(walls,door.id)}));
      assert.ok(door,'a door on the way');
      battle.wallData??=structuredClone(map.wallData);
      toggleDoor(battle.wallData,door.id);
    }
    exploreToken(battle,aria,to.x,to.y,map,moving=>{
      const watcher=spotted(battle,moving);
      if (watcher) engageEnemy(battle,map,moving,watcher,true,()=>.5);
      return Boolean(battle.round);
    });
  }
  return aria;
}

test('The Undertakers hold their fire until their toll has been demanded and answered',async()=>{
  const battle=await arrive(),aria=walkToUktarl(battle);
  assert.equal(battle.round,0);
  assert.equal(sceneParley(battle,map,'party-1')?.entry.node,'demand');
  assert.ok(distanceFt(aria,battle.actors.find(actor=>actor.name==='Uktarl Krannoc'))<=30);
  assert.match(renderParley(battle,map,'party-1','u1',aria),/data-id="pay"/);
  chooseParley(battle,map,aria,'pay','u1');
  assert.equal(spotted(battle,aria),null);
  assert.equal(battle.round,0);
});

test('A fight ends the talk: no panel, and the guards stop waiting',async()=>{
  const battle=await arrive(),aria=walkToUktarl(battle);
  chooseParley(battle,map,aria,'refuse','u1',()=>.5);
  assert.ok(battle.round);
  assert.equal(renderParley(battle,map,'party-1','u1',aria),'');
  assert.equal(holdingParley(battle,map,'party-1'),null);
  for (const actor of battle.actors) if (actor.name==='Uktarl Krannoc') Object.assign(actor,{hp:0,dead:true});
  Object.assign(battle,{round:0,order:[]});
  assert.equal(renderParley(battle,map,'party-1','u1',aria),'');
});
