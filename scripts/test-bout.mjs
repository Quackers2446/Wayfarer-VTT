// A PvP bout: a fair random floor, sides that cannot see each other, and a room put back exactly afterwards.
import assert from 'node:assert/strict';
import {ARENAS,boutMap,canSpy} from '../dist/bout-arena.mjs';
import {boutStatus,settleBout,startBout,endBout,boutProblem,boutPurse,callBout,answerBout,boutAsks} from '../dist/bout.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';
import {COLOSSEUM,MASTER,colosseumPlan,inColosseum} from '../dist/colosseum.mjs';
import {valeMap,walkable,VALE} from '../dist/wilds-map.mjs';
import {valeCard} from '../dist/wilds.mjs';
import {makeActor,newBattle,endTurn,endInitiative,currentActor,applyDamage,canStand} from '../dist/combat.mjs';
import {commitRoomState,roomBattle} from '../dist/room-state.mjs';
import {driftwoodMap} from '../dist/driftwood-tavern.mjs';
import {viewerVision,visionActors} from '../dist/dynamic-fog.mjs';

const random=(seed=1)=>()=>((seed=(seed*48271)%2147483647)/2147483647);
const hero=(name,x,y,extra={})=>makeActor({id:'party:'+name,name,side:'party',hp:12,maxHp:20,ac:14,speed:30,ability:{str:14,dex:14,con:12,int:10,wis:10,cha:10},
  attacks:[],spells:[],slots:{},x,y,...extra});

function room(names){
  const battle=newBattle();
  const spots=[];
  for(let y=0;y<driftwoodMap.rows&&spots.length<names.length;y++)for(let x=0;x<driftwoodMap.cols&&spots.length<names.length;x++)
    if(canStand(battle,hero('probe',null,null),x,y,driftwoodMap))spots.push([x,y]);
  battle.actors=names.map((name,i)=>hero(name,...spots[i],{items:[{name:'Potion of Healing',quantity:2}]}));
  battle.controllers={};
  battle.log=['The room.'];
  const state=commitRoomState({room:{name:'Driftwood',kind:'hub',adventure:'YPHub',adventureName:'Driftwood Tavern'}},driftwoodMap,battle);
  return state;
}

// Every theme lays a floor nobody can shoot across from the start.
for(const theme of Object.keys(ARENAS))for(let seed=1;seed<=25;seed++){
  const map=boutMap({theme,seed,largest:1+seed%6}),floor=map.pixel;
  assert.equal(map.module,'Bout');
  assert.equal(floor.starts.length,2);
  for(const starts of floor.starts)assert.ok(starts.length>=6,theme+' '+seed+' has room for a side');
  for(const a of floor.starts[0])for(const b of floor.starts[1])assert.ok(!canSpy(floor.grid,a,b),theme+' '+seed+' start squares are hidden');
}

// Six against six, checked against the real fog of war.
const names=['a','b','c','d','e','f','g','h','i','j','k','l','watcher'];
for(const [index,theme] of Object.keys(ARENAS).entries())for(let seed=1;seed<=6;seed++){
  const before=room(names),sides=Object.fromEntries(names.slice(0,12).map((name,i)=>['party:'+name,i<6?1:2]));
  const map=boutMap({theme,seed:seed*7+index,largest:6});
  const state=startBout(before,map,{sides,random:random(seed)});
  const view=roomBattle(state,state.currentMap);
  assert.equal(view.actors.length,12,'only the fighters are on the floor');
  assert.equal(state.battle.actors.length,13,'the one sitting out is kept');
  assert.equal(view.round,1);assert.equal(view.combatKind,'pvp');
  assert.ok(view.actors.every(actor=>actor.hp===actor.maxHp),'everyone comes in rested');
  for(const partyId of ['party-1','party-2']){
    const sight=viewerVision(view,state.currentMap,null,partyId);
    for(const own of view.actors.filter(actor=>actor.partyId===partyId))
      assert.ok(sight.visible.has(own.x+':'+own.y),theme+' '+seed+': '+partyId+' sees its own '+own.name);
    for(const foe of view.actors.filter(actor=>actor.partyId!==partyId))
      assert.ok(!sight.visible.has(foe.x+':'+foe.y),theme+' '+seed+': '+partyId+' cannot see '+foe.name+' at the start');
  }
  // One screen shared by both sides shows only whoever is up.
  const up=currentActor(view);
  assert.ok(visionActors(view,null,state.currentMap).every(actor=>actor.partyId===up.partyId));
}

// Going down, the turn passing over you, winning, and coming home.
{
  const before=room(['ana','bo','cy']),sides={'party:ana':1,'party:bo':2};
  const map=boutMap({theme:'keep',seed:99,largest:1});
  const state=startBout(before,map,{sides,random:random(3)});
  const view=roomBattle(state,state.currentMap);
  const first=currentActor(view),other=view.actors.find(actor=>actor.id!==first.id);
  other.items=[];
  applyDamage(view,other,500,'bludgeoning');
  assert.equal(other.hp,0);assert.equal(other.dead,false,'nobody dies in a bout');assert.equal(other.stable,true);
  assert.deepEqual(boutStatus(view).over,true);
  endTurn(view,random(4));
  assert.equal(currentActor(view).id,first.id,'a downed fighter is passed over');
  const winner=first.partyId==='party-1'?1:2;
  assert.equal(settleBout(view).winner,winner);
  endInitiative(view);
  const fought=commitRoomState(state,state.currentMap,view);
  assert.equal(fought.battle.actors.length,3);
  const home=endBout(fought);
  assert.equal(home.bout,undefined);
  assert.equal(home.currentMap.key,driftwoodMap.key);
  assert.equal(home.room.adventure,'YPHub');assert.equal(home.room.adventureName,'Driftwood Tavern');
  assert.equal(home.world.maps[map.key],undefined);
  assert.equal(home.battle.boutId,undefined);
  for(const actor of before.battle.actors){
    const back=home.battle.actors.find(entry=>entry.id===actor.id);
    for(const field of ['hp','x','y','sceneKey','partyId','items'])assert.deepEqual(back[field],actor[field],actor.name+' '+field+' is as it was');
  }
  const record=id=>home.battle.actors.find(entry=>entry.id===id).journal?.count??{};
  assert.equal(record(first.id)['bout:wins'],1);assert.equal(record(other.id)['bout:losses'],1);
  assert.equal(record('party:cy')['bout:wins'],undefined);
}

// Who may fight, and who must agree.
{
  const {battle}=room(['ana','bo']);
  assert.match(boutProblem(battle,{'party:ana':1}),/each side/);
  battle.controllers={'party:ana':'p1','party:bo':'p2'};
  callBout(battle,{sides:{'party:ana':1,'party:bo':2},theme:'keep',seed:5},'p1','Ana');
  assert.deepEqual(boutAsks(battle,battle.story.boutCall),['p2']);
  assert.throws(()=>answerBout(battle,'p3',true));
  assert.equal(answerBout(battle,'p2',true),'ready');
  assert.equal(answerBout(battle,'p2',false,'Bo'),'declined');
  assert.equal(battle.story.boutCall,undefined);
}
// Bets: the loser's gold goes to the winners, a draw moves nothing, and nobody bets what they lack.
{
  const before=room(['ana','bo','cy','di']),sides={'party:ana':1,'party:bo':1,'party:cy':2,'party:di':2};
  const purse={'party:ana':{gp:50},'party:bo':{gp:5},'party:cy':{gp:3,sp:5},'party:di':{gp:30}};
  for(const actor of before.battle.actors)actor.currency={...purse[actor.id]};
  const total=actor=>copperBalance(actor.currency);
  assert.equal(boutPurse(before.battle,sides,2),33);
  assert.match(boutProblem(before.battle,sides,{1:0,2:34}),/only 33 gp/);
  assert.match(boutProblem(before.battle,sides,{1:-1,2:0}),/whole number/);
  assert.match(boutProblem(before.battle,sides,{1:1.5,2:0}),/whole number/);
  const fight=(winner,stakes)=>{
    const state=startBout(before,boutMap({theme:'forge',seed:11,largest:2}),{sides,stakes,random:random(5)});
    const view=roomBattle(state,state.currentMap);
    if(winner){view.boutYield=3-winner;assert.equal(settleBout(view).winner,winner);}
    endInitiative(view);
    const home=endBout(commitRoomState(state,state.currentMap,view));
    return Object.fromEntries(home.battle.actors.map(actor=>[actor.id.slice(6),actor]));
  };
  // Red loses 20 gp: the one with 3 gp 5 sp pays all of it and the other makes up the rest.
  let after=fight(1,{1:12,2:20});
  assert.deepEqual([after.cy,after.di].map(total),[0,1350]);
  assert.deepEqual([after.ana,after.bo].map(total),[6000,1500]);
  assert.equal(after.ana.journal.count['bout:coinWon'],1000);
  assert.equal(after.cy.journal.count['bout:coinLost'],350);
  after=fight(2,{1:12,2:20});
  assert.deepEqual([after.ana,after.bo].map(total),[4300,0]);
  assert.deepEqual([after.cy,after.di].map(total),[950,3600]);
  after=fight(0,{1:12,2:20});
  for(const actor of Object.values(after))assert.deepEqual(actor.currency,purse[actor.id],'a draw moves nothing');
  // At a shared table only held characters have their gold bet, and letting go afterwards does not dodge it.
  before.battle.controllers={'party:ana':'p1','party:cy':'p2'};
  assert.equal(boutPurse(before.battle,sides,1),50);
  const state=startBout(before,boutMap({theme:'keep',seed:4,largest:2}),{sides,stakes:{1:10,2:0},random:random(6)});
  delete state.battle.controllers['party:ana'];
  const view=roomBattle(state,state.currentMap);view.boutYield=1;settleBout(view);endInitiative(view);
  const home=endBout(commitRoomState(state,state.currentMap,view));
  assert.deepEqual(home.battle.actors.map(total),[4000,500,1350,3000]);
  // The bet travels with the challenge, so a changed one is a new challenge to answer.
  callBout(before.battle,{sides,theme:'keep',seed:5,stakes:{1:10,2:3}},'p1','Ana',Date.now()-2);
  const first=before.battle.story.boutCall;
  assert.deepEqual(first.stakes,{1:10,2:3});
  answerBout({story:before.battle.story,controllers:before.battle.controllers,log:[]},'p2',true);
  callBout(before.battle,{...first,stakes:{1:10,2:2}},'p2','Cy',Date.now()-1);
  const second=before.battle.story.boutCall;
  assert.notEqual(second.id,first.id);assert.deepEqual(second.accepted,[]);
  assert.deepEqual(boutAsks(before.battle,second),['p1']);
}
// Bouts are called at the Colosseum: walled, open to the street, and only its Master's card offers one.
{
  const {walls,sand}=colosseumPlan(),street=[131,118];
  const seen=new Set([street.join()]),queue=[street];
  while(queue.length){
    const [x,z]=queue.shift();
    for(const [u,v] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]])
      if(u>=COLOSSEUM.x-4&&u<COLOSSEUM.x+COLOSSEUM.w+4&&v>=116&&v<=132&&!seen.has(u+','+v)&&walkable(u,v)){seen.add(u+','+v);queue.push([u,v]);}
  }
  assert.ok(seen.has(MASTER.x+','+MASTER.z),'the Master can be walked up to from High Street');
  assert.ok(walls.length>30&&walls.every(({x,z})=>!walkable(x,z)));
  assert.ok(sand.every(({x,z})=>walkable(x,z)&&inColosseum(x,z)));
  const battle=newBattle();
  const at=(name,x,y)=>hero(name,x,y,{sceneKey:VALE});
  const master=makeActor({id:'master',name:'Varro',side:'neutral',hubId:MASTER.hubId,hp:4,maxHp:4,speed:30,x:MASTER.x,y:MASTER.z,sceneKey:VALE});
  battle.actors=[at('ana',133,126),at('bo',109,116),master];
  const offered=actor=>valeCard(battle,valeMap,actor)?.actions.find(action=>action.id==='vale|bouts');
  assert.equal(offered(battle.actors[0]).disabled,false);
  assert.equal(offered(battle.actors[1]),undefined,'not from the street');
  battle.actors.splice(1,1);
  assert.equal(offered(battle.actors[0]).disabled,true,'it takes two');
}
console.log('bout tests passed');
