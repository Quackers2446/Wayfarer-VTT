// The Driftwood Tavern and the delves that start there.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {exploreToken,makeActor,newBattle,speedOf} from '../dist/combat.mjs';
import {adventureFeatures} from '../dist/adventure-props.mjs';
import {adventurePointCell} from '../dist/adventure-projection.mjs';
import {DIFFICULTIES,canDelveDeeper,cancelDelveCall,deeperDelveMap,delveCall,delveCheck,delveDeparture,delveMap,delvePlan,delveState,delveWaiting,delveWon,isDelve,seedDelve,setDelveReady,setDelveStep} from '../dist/delve.mjs';
import {delveReceipt,delveResult,finishDelve,saveDelveResult,voteToDescend} from '../dist/delve-result.mjs';
import {commitRoomState,compactRoomSnapshot,travelRoom} from '../dist/room-state.mjs';
import {driftwoodMap,DELVE_BOARD,DRIFTWOOD_DOOR} from '../dist/driftwood-tavern.mjs';
import {creatureActor,isBuiltinModule} from '../dist/encounters.mjs';
import {expeditionStateForParties,hubActions,hubPrompts,isYpHub,PORTAL_DOOR,runHubAction,seedYpHubScene,tavernDoor,YP_FIRST,YP_SECOND,ypMapByKey} from '../dist/hub-quests.mjs';
import {performTavernChoice,tavernConversation} from '../dist/tavern-life.mjs';
import {openChest,resolveLootRolls,searchRegion,takeLoot,useFeature} from '../dist/world-interactions.mjs';
import {actorPartyId} from '../dist/parties.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';
import {xpAtLevel} from '../dist/campaign-progression.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:24,maxHp:24,ac:15,x:9,y:12,...extra});
const table=()=>{
  const battle=newBattle();
  battle.actors.push(hero('Aria'),hero('Brom'),hero('Cyn'),hero('Spare'));
  // Ana holds two characters, Ben one; nobody has claimed the fourth.
  battle.controllers={Aria:'ana',Brom:'ana',Cyn:'ben'};
  return battle;
};

// The tavern is a hub of its own, with its people in it.
{
  const battle=table();
  assert.ok(isYpHub(driftwoodMap));
  seedYpHubScene(driftwoodMap,battle);
  assert.equal(hubPrompts(battle,driftwoodMap,'party-1')[0].label,'Plan a delve');
  for(const id of ['roseanne','henry','aneirin','gundren','eldeth','sarith'])
    assert.ok(battle.actors.some(actor=>actor.hubId===id&&actor.side==='neutral'),id+' is in the tavern');
}

// However it is furnished, everyone in it can be walked to from the front door.
{
  const {grid,start,props}=driftwoodMap.pixel,open=(x,z)=>['.','c'].includes(grid[z]?.[x]);
  const reached=new Set([start[0].join()]),queue=[start[0]];
  for(const [x,z] of queue)for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const next=[x+dx,z+dz];
    if(open(...next)&&!reached.has(next.join())){reached.add(next.join());queue.push(next);}
  }
  const battle=table();
  seedYpHubScene(driftwoodMap,battle);
  for(const actor of battle.actors.filter(actor=>actor.hubPatron))assert.ok(reached.has(actor.x+','+actor.y),actor.name+' can be reached');
  for(const [x,z] of start)assert.ok(reached.has(x+','+z),'start square '+x+','+z+' is clear');
  assert.ok(reached.has(DRIFTWOOD_DOOR.x+','+DRIFTWOOD_DOOR.y));
  assert.ok(reached.has(DELVE_BOARD.x+','+(DELVE_BOARD.y+1)),'the delve board can be stood at');
  assert.ok(reached.has(DELVE_BOARD.x+','+DELVE_BOARD.y),'and walked right up under');
  assert.ok(props.filter(prop=>['couch','armchair'].includes(prop.kind)).length>=6);
}

// Both patrons recognize Meelit even after another character has asked the usual questions.
{
  const battle=table(),[aria,meelit]=battle.actors;
  meelit.name='Lady mEeLiT of Phandalin';
  seedYpHubScene(driftwoodMap,battle);
  for (const place of ['roseanne','henry']) {
    const patron=battle.actors.find(actor=>actor.hubId===place);
    for (const actor of [aria,meelit]) Object.assign(actor,{x:patron.x+1,y:patron.y});
    const regularTopic=place==='roseanne'?'henry':'roseanne';
    performTavernChoice(battle,driftwoodMap,aria,place,'ask:'+regularTopic,'Ask about the patron');
    const before=tavernConversation(battle,driftwoodMap,aria,place);
    const personal=tavernConversation(battle,driftwoodMap,meelit,place);
    assert.match(personal.text,/Meelit, it’s so nice to see you!/);
    const topics=place==='roseanne'?[['supper',/mushroom pie/],['wine',/elven vineyard/]]:[
      ['cave',/the sea/],['phandelver',/Phandalin/],['roseanne',/I’m very fond of that woman/],
    ];
    const logLength=battle.log.length;
    for (const [topic,line] of topics) {
      assert.ok(personal.choices.some(choice=>choice.id==='ask:'+topic));
      assert.match(performTavernChoice(battle,driftwoodMap,meelit,place,'ask:'+topic,'Catch up'),line);
    }
    assert.equal(battle.log.length,logLength);
    assert.deepEqual(tavernConversation(battle,driftwoodMap,aria,place),before);
    assert.throws(()=>performTavernChoice(battle,driftwoodMap,aria,place,'ask:'+topics[0][0],'Catch up'),/option is unavailable/);
  }
}

// The floor opens only when every player has said yes.
{
  const battle=table(),[aria,,cyn]=battle.actors;
  assert.equal(setDelveReady(battle,aria,true),null);
  assert.deepEqual(delveWaiting(battle,aria).map(actor=>actor.name),['Cyn'],'one press readies all of a player’s characters');
  assert.equal(setDelveReady(battle,aria,false),null);
  assert.equal(delveState(battle,actorPartyId(aria)).ready.length,0);
  setDelveReady(battle,aria,true);
  // Changing the difficulty asks everyone again.
  setDelveStep(battle,cyn,1);
  assert.equal(delveState(battle,actorPartyId(aria)).ready.length,0);
  assert.throws(()=>setDelveStep(battle,cyn,7));
  setDelveReady(battle,aria,true);
  const plan=setDelveReady(battle,cyn,true,()=>.25);
  assert.equal(plan.step,1);
  assert.equal(delvePlan(battle,plan.partyIds[0]),plan);
  assert.equal(delveState(battle,actorPartyId(aria)).ready.length,0);
  const departure=delveDeparture(battle,aria,plan);
  assert.equal(departure.module,'Delve');
  assert.deepEqual(departure.levels,[3,3,3,3]);
}

// The board shows each player's vote, grouped across the characters they control.
{
  const battle=table(),[aria,,cyn]=battle.actors;
  const scope={shared:true,players:[{id:'ana',username:'Ana'},{id:'ben',username:'Ben'}]};
  seedYpHubScene(driftwoodMap,battle);
  Object.assign(aria,{x:12,y:2});
  const board=()=>tavernConversation(battle,driftwoodMap,aria,'delve-board',scope);
  assert.deepEqual(board().readyPeople,[
    {name:'Ana',characters:'Aria, Brom',state:'waiting'},
    {name:'Ben',characters:'Cyn',state:'waiting'},
    {name:'Spare',characters:null,state:'along'},
  ]);
  assert.equal(performTavernChoice(battle,driftwoodMap,aria,'delve-board','delve-ready','Ready to delve',Math.random,scope),'');
  assert.equal(board().readyPeople[0].state,'ready');
  assert.equal(board().readyPeople[1].state,'waiting');
  assert.deepEqual(delveCall(battle,cyn,scope).people,board().readyPeople);
  setDelveReady(battle,aria,false,Math.random,scope);
  assert.equal(board().readyPeople[0].state,'waiting');
  assert.deepEqual(delveCall(battle,cyn,scope).people,board().readyPeople);
}

// Every difficulty grows a floor whose monsters all have stat blocks and can move.
assert.ok(isBuiltinModule('Delve'));
for(const {step} of DIFFICULTIES)for(let seed=1;seed<=20;seed++){
  const map=delveMap({plan:{id:'00000000-test',seed,step},levels:[3,3,3,3]});
  assert.ok(isDelve(map));
  const battle=table();
  await seedDelve(map,battle,monsters);
  const foes=battle.actors.filter(actor=>actor.side==='hostile');
  assert.equal(foes.length,map.pixel.foes.length);
  for(const foe of foes.filter(foe=>!foe.sleeper))assert.ok(speedOf(foe)>0,foe.name+' can move');
  assert.ok(!delveWon(battle,map));
  for(const foe of foes)foe.hp=0;
  assert.ok(delveWon(battle,map));
}

// A hovering thing flies where others walk; things that only swim stay put.
{
  const made=name=>creatureActor({name,source:'MM',side:'hostile',data:monsters[name.toLowerCase()+'|mm']});
  assert.equal(speedOf(await made('Flying Sword')),50);
  assert.equal(speedOf(await made('Ghost')),40);
  assert.equal(speedOf(await made('Swarm of Quippers')),0);
}

// The strongroom plate is found by Search, or revealed by stepping on it once.
{
  const map=delveMap({plan:{id:'11111111-spikes',seed:1,step:1,theme:'keep'},levels:[3,3,3,3]});
  const [trap]=map.pixel.traps,at=adventurePointCell(map,trap.placement.point);
  const fresh=async()=>{
    const battle=newBattle();
    await seedDelve(map,battle,monsters);
    const actor=hero('Aria',{x:at.x-1,y:at.y,passivePerception:10,sceneKey:map.key});
    battle.actors=[actor];
    return {battle,actor};
  };
  const unseen=await fresh();
  assert.deepEqual(adventureFeatures(unseen.battle,map),[]);
  exploreToken(unseen.battle,unseen.actor,at.x,at.y,map);
  assert.equal(adventureFeatures(unseen.battle,map)[0]?.state,'triggered');
  exploreToken(unseen.battle,unseen.actor,at.x-1,at.y,map);
  exploreToken(unseen.battle,unseen.actor,at.x,at.y,map);
  assert.equal(unseen.battle.log.filter(line=>line.includes('triggers Spike pressure plate')).length,1);

  const {battle,actor}=await fresh();
  assert.ok(searchRegion(battle,actor,map,()=>.95).found.some(feature=>feature.id==='adventure:'+trap.id));
  const [revealed]=adventureFeatures(battle,map);
  assert.equal(revealed.state,'revealed');
  assert.equal(useFeature(battle,actor,revealed,map,()=>.95).success,true);
  exploreToken(battle,actor,at.x,at.y,map);
  assert.equal(adventureFeatures(battle,map)[0].state,'resolved');
  assert.equal(actor.hp,actor.maxHp);
}

// A split party cannot start a floor. Changing the roster or level expires a ready check.
{
  const battle=table(),[aria,,cyn,spare]=battle.actors;
  seedYpHubScene(driftwoodMap,battle);
  Object.assign(aria,{x:DELVE_BOARD.x,y:DELVE_BOARD.y+1});
  const scope={actors:[...battle.actors],shared:true};
  cyn.sceneKey='elsewhere';
  const board=tavernConversation(battle,driftwoodMap,aria,'delve-board',scope);
  assert.match(board.text,/Return to Driftwood before departing: Cyn/);
  assert.ok(!board.choices.some(({id})=>id==='delve-ready'));
  assert.throws(()=>setDelveReady(battle,aria,true,Math.random,scope),/Gather the whole party/);
  cyn.sceneKey=driftwoodMap.key;
  setDelveReady(battle,aria,true,Math.random,scope);
  spare.level=7;
  assert.deepEqual(delveCheck(battle,cyn,scope).ready,[]);
  assert.equal(setDelveReady(battle,cyn,true,Math.random,scope),null);
  const plan=setDelveReady(battle,aria,true,Math.random,scope);
  assert.deepEqual(delveDeparture(battle,aria,plan).levels,[3,3,3,7]);
  assert.equal(setDelveReady(battle,aria,true),null,'an open delve does not stop a new ready check');
  assert.equal(tavernConversation(battle,driftwoodMap,aria,'delve-board',scope).choices[0].id,'delve-rejoin');
  assert.equal(expeditionStateForParties({battle,currentMap:driftwoodMap},plan,'Delve').battle.actors.length,4);
  cyn.sceneKey='elsewhere';
  assert.throws(()=>expeditionStateForParties({battle,currentMap:driftwoodMap},plan,'Delve'),/Reset the ready check/);
  assert.equal(tavernConversation(battle,driftwoodMap,aria,'delve-board',scope).choices[0].id,'delve-reset');
}

// From the entrance one online player can withdraw when the other player is away.
{
  const map=delveMap({plan:{id:'11111111-test',seed:4,step:0},levels:[3]}),battle=table();
  await seedDelve(map,battle,monsters);
  const aria=battle.actors[0];
  assert.ok(hubActions(battle,map,aria).some(action=>action.id==='delve-return'));
  assert.equal(runHubAction('delve-return',battle,map,aria,{online:new Set(['ana'])}).travelExpedition.key,driftwoodMap.key);
  assert.equal(delveResult(battle).status,'withdrawn');
}

// Give up from deep in the dungeon during combat after both online players agree.
{
  const map=delveMap({plan:{id:'33333333-test',seed:4,step:0},levels:[3]}),battle=table();
  await seedDelve(map,battle,monsters);
  const [aria,,cyn,spare]=battle.actors;
  const far=map.pixel.rooms.at(-1);
  Object.assign(aria,{x:far.x,y:far.z,hp:8,currency:{gp:5},delvePurse:{currency:{gp:5},xp:35},
    items:[{name:'Rope',quantity:1},{name:'Dagger',quantity:1,delveLoot:'33333333-test'}]});
  Object.assign(battle,{round:2,order:[aria.id,cyn.id],movement:{actor:aria.id},classReaction:{actor:cyn.id}});
  const online=new Set(['ana','ben']);
  assert.throws(()=>runHubAction('delve-withdraw',battle,map,spare,{online}),/claimed/);
  assert.match(runHubAction('delve-withdraw',battle,map,aria,{online}).status,/Waiting for Cyn/);
  assert.equal(delveResult(battle),undefined);
  assert.equal(battle.round,2);
  assert.equal(runHubAction('delve-withdraw',battle,map,cyn,{online}).travelExpedition.key,driftwoodMap.key);
  assert.equal(delveResult(battle).status,'withdrawn');
  // Giving up loses what the delve paid, keeps the XP, and leaves what was brought along.
  const gaveUp=delveResult(battle).members.find(member=>member.id===aria.id);
  assert.deepEqual([gaveUp.copper,gaveUp.xp,gaveUp.items,gaveUp.lostCopper,gaveUp.lostItems],[0,35,[],500,[['Dagger',1]]]);
  assert.deepEqual(battle.story.delveRun.payout[aria.id],{currency:{},items:[],xp:35});
  assert.deepEqual(aria.items.map(item=>item.name),['Rope']);
  assert.match(delveReceipt(delveResult(battle)).rows.find(row=>row.name===aria.name).summary,/\+35 XP, Run gold and items lost/);
  assert.equal(aria.hp,8);
  assert.deepEqual(aria.currency,{gp:5});
  assert.equal(battle.round,0);
  assert.equal(battle.movement,null);
  assert.equal(battle.classReaction,null);
  assert.equal(battle.story.delveRun.extraction,undefined);
}

// Win, claim the unlocked chest, and save a single outcome for the run.
{
  const hub=table(),[leader,,partner]=hub.actors;
  setDelveReady(hub,leader,true);
  const plan=setDelveReady(hub,partner,true,()=>.27);
  const map=delveMap(delveDeparture(hub,leader,plan)),battle=structuredClone(hub);
  await seedDelve(map,battle,monsters);
  const [aria,,cyn]=battle.actors;
  const chest=battle.markers.find(marker=>marker.name==="The lord's chest");
  Object.assign(aria,{x:chest.x,y:chest.y});
  const gold=copperBalance(chest.lootCurrency)/100;
  chest.lootCurrency={gp:gold}; // Legacy saved, sealed chest.
  assert.throws(()=>takeLoot(battle,aria,chest,map),/Defeat the lord/);
  assert.equal(chest.lootCurrency.gp,gold);
  for (const foe of battle.actors.filter(actor=>actor.side==='hostile')) foe.hp=0;
  assert.throws(()=>takeLoot(battle,aria,chest,map),/Open the chest first/);
  const found=chest.items.map(item=>item.name);
  assert.ok(found.length,'the lord’s chest holds more than coins');
  openChest(battle,aria,chest,map);
  const foundCoins=aria.delvePurse.currency;
  assert.ok(foundCoins.gp>0);
  assert.ok(Object.keys(foundCoins).length>1,'a saved chest pays out mixed coins when opened');
  assert.equal(battle.actors.filter(actor=>actor.side==='party')
    .reduce((sum,actor)=>sum+copperBalance(actor.delvePurse?.currency),0),gold*100);
  assert.doesNotMatch(battle.log.find(line=>line.includes(' finds '))??'',/\b0 (?:pp|gp|ep|sp|cp)\b/);
  assert.equal(aria.currency?.gp??0,0);
  assert.ok(battle.lootRolls.length);
  assert.throws(()=>runHubAction('delve-return',battle,map,aria),/Finish the pending loot/);
  resolveLootRolls(battle,battle.lootRolls.map(roll=>roll.id),()=>.5);
  assert.match(runHubAction('delve-return',battle,map,aria).status,/Waiting for Cyn/);
  assert.equal(delveResult(battle),undefined);
  assert.equal(runHubAction('delve-return',battle,map,cyn).travelExpedition.key,driftwoodMap.key);
  const result=delveResult(battle);
  // The first floor's lord pays out, but there are floors below: that is the spoils, not the place cleared.
  assert.equal(result.status,'spoils');
  assert.equal(result.members[0].copper,copperBalance(foundCoins));
  const hauled=result.members.flatMap(member=>(member.items??[]).map(([name])=>name));
  assert.ok(found.every(name=>hauled.includes(name)||hauled.includes('Unidentified magic item')),hauled.join(', '));
  assert.equal(finishDelve(battle,map,'withdrawn'),result);
  assert.throws(()=>takeLoot(battle,aria,chest,map),/delve has ended/);
  const payout=battle.story.delveRun.payout;
  assert.equal(saveDelveResult(hub,'party-1',plan.id,result,payout),true);
  assert.equal(saveDelveResult(hub,'party-1',plan.id,result,payout),false);
  assert.deepEqual(leader.currency,foundCoins);
  assert.ok(hub.actors.filter(actor=>actor.side==='party').some(actor=>actor.items?.some(item=>!item.delveLoot)));
  assert.equal(delvePlan(hub,'party-1'),null);
  assert.match(delveReceipt(delveState(hub,'party-1').lastResult).rows[0].summary,/^\+/);
  setDelveReady(hub,leader,true);
  assert.notEqual(setDelveReady(hub,partner,true).id,plan.id);
  assert.equal(saveDelveResult(hub,'party-1',plan.id,result),false);
}

// Wiping costs the unbanked haul and keeps earned XP and the supplies the party brought.
{
  const hub=table(),[leader,,partner]=hub.actors;
  setDelveReady(hub,leader,true);
  const plan=setDelveReady(hub,partner,true);
  const map=delveMap(delveDeparture(hub,leader,plan)),battle=structuredClone(hub);
  await seedDelve(map,battle,monsters);
  const [aria]=battle.actors;
  Object.assign(aria,{hp:0,dead:true,delvePurse:{currency:{gp:12},xp:25},currency:{gp:4},
    items:[{name:'Rope',quantity:1},{name:'Dagger',quantity:1,delveLoot:plan.id}]});
  const result=finishDelve(battle,map,'defeated');
  assert.equal(aria.hp,1);
  assert.equal(aria.dead,false);
  assert.deepEqual(aria.currency,{gp:4});
  assert.deepEqual(aria.items.map(item=>item.name),['Rope']);
  assert.equal(result.members[0].lostCopper,1200);
  const payout=battle.story.delveRun.payout;
  assert.equal(saveDelveResult(hub,'party-1',plan.id,result,payout),true);
  assert.equal(saveDelveResult(hub,'party-1',plan.id,result,payout),false);
  // A hero short of their level's minimum is made up to it, and the run's XP goes on top.
  assert.equal(leader.xp,xpAtLevel(0,leader.level)+25);
  assert.equal(leader.currency?.gp??0,0);
}

// Both living players agree and advance the same run without refreshing resources or keeping obsolete scenery.
{
  const plan={id:'44444444-test',seed:4,step:0},map=delveMap({plan,levels:[3]}),battle=table();
  await seedDelve(map,battle,monsters);
  const [aria,,cyn]=battle.actors;
  assert.equal(canDelveDeeper(battle,map),false);
  for(const foe of battle.actors.filter(actor=>actor.side==='hostile'))foe.hp=0;
  battle.markers.find(marker=>marker.name==="The lord's chest").looted=true;
  assert.equal(canDelveDeeper(battle,map),true);
  assert.equal(voteToDescend(battle,map,aria,new Set(['ana','ben'])),false);
  assert.equal(voteToDescend(battle,map,cyn,new Set(['ana','ben'])),true);
  Object.assign(aria,{hp:9,slots:{1:{current:0,maximum:2}},delvePurse:{currency:{gp:3},xp:4}});
  const current=compactRoomSnapshot(commitRoomState({},map,battle));
  assert.equal(current.world.maps[map.key].map,undefined);
  assert.equal(current.currentMap.pixel.version,map.pixel.version);
  const deeper=deeperDelveMap(battle,map),next=travelRoom(current,deeper);
  assert.equal(deeper.key,`delve-${plan.id}-floor-2`);
  assert.equal(next.world.maps[map.key],undefined);
  await seedDelve(deeper,next.battle,monsters);
  assert.equal(next.battle.story.delveRun.id,plan.id);
  const moved=next.battle.actors.find(actor=>actor.id===aria.id);
  assert.equal(moved.hp,9);
  assert.equal(moved.slots[1].current,0);
  assert.deepEqual(moved.delvePurse,aria.delvePurse);
  assert.equal(next.battle.actors.some(actor=>actor.sceneKey===map.key),false);
}

// Old saves can close, but only newly seeded floors have a starting haul snapshot.
{
  const map=delveMap({plan:{id:'22222222-test',seed:4,step:0},levels:[3]}),battle=table();
  await seedDelve(map,battle,monsters);
  delete battle.story.delveRun;
  assert.equal(delveReceipt(finishDelve(battle,map,'defeated')).rows[0].summary,'Haul unavailable');
}

// And walk between the two taverns.
{
  const battle=table(),[aria]=battle.actors;
  seedYpHubScene(driftwoodMap,battle);
  Object.assign(aria,{x:DRIFTWOOD_DOOR.x,y:DRIFTWOOD_DOOR.y});
  assert.ok(runHubAction('walk-portal',battle,driftwoodMap,aria).travelActor);
}

// Each tavern marks its door to the other, and the marker works even if walls keep you from reaching it.
{
  const portal=ypMapByKey(YP_FIRST),battle=table(),[aria]=battle.actors;
  assert.deepEqual(tavernDoor(driftwoodMap).square,DRIFTWOOD_DOOR);
  assert.deepEqual(tavernDoor(portal).square,PORTAL_DOOR);
  assert.equal(tavernDoor(ypMapByKey(YP_SECOND)),null);
  Object.assign(aria,{x:30,y:3});
  const over=runHubAction(tavernDoor(portal).action,battle,portal,aria);
  assert.equal(over.together,true);
  assert.equal(over.travelActor.key,driftwoodMap.key);
  const back=runHubAction(tavernDoor(driftwoodMap).action,battle,driftwoodMap,aria);
  assert.deepEqual(back.landing,PORTAL_DOOR);
  // Only that floor's own door, and never for someone who is down.
  assert.throws(()=>runHubAction('walk-portal',battle,portal,aria),/Move closer/);
  aria.hp=0;
  assert.throws(()=>runHubAction('walk-driftwood',battle,portal,aria),/Move closer/);
}

// Choosing where to go, or readying first, puts a ready check in front of the whole party.
{
  const battle=table(),[aria,,cyn]=battle.actors;
  seedYpHubScene(driftwoodMap,battle);
  assert.equal(delveCall(battle,cyn),null,'nobody has asked yet');
  setDelveStep(battle,aria,1);
  const asked=delveCall(battle,cyn);
  assert.equal(asked.by,'Aria');
  assert.equal(asked.difficulty,'Hard');
  assert.ok(asked.people.every(person=>person.state!=='ready'));
  setDelveReady(battle,cyn,true);
  const answered=delveCall(battle,aria);
  assert.equal(answered.key,asked.key,'readying does not ask again');
  assert.ok(answered.people.some(person=>person.state==='ready'&&person.name==='Cyn'));
  setDelveStep(battle,aria,2);
  assert.notEqual(delveCall(battle,cyn).key,asked.key,'a new choice is a new question');
  assert.ok(delveCall(battle,cyn).people.every(person=>person.state!=='ready'),'and everyone answers it again');
  cancelDelveCall(battle,aria);
  assert.equal(delveCall(battle,cyn),null);
  // Whoever readies first asks, and the last to ready ends the question.
  const solo=table();
  seedYpHubScene(driftwoodMap,solo);
  setDelveReady(solo,solo.actors[0],true);
  assert.ok(delveCall(solo,solo.actors[2]));
  setDelveReady(solo,solo.actors[2],true,()=>.3);
  assert.equal(delveCall(solo,solo.actors[2]),null);
  // A delve left open can be replaced.
  const open=delvePlan(solo,'party-1');
  setDelveReady(solo,solo.actors[0],true);
  const fresh=setDelveReady(solo,solo.actors[2],true,()=>.7);
  assert.ok(fresh&&fresh.id!==open.id);
  assert.equal(delvePlan(solo,'party-1').id,fresh.id);
}
