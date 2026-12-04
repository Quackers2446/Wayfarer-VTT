import assert from 'node:assert/strict';
import {makeActor,moveToken,newBattle,previewMovement,threatensOpportunity} from '../dist/combat.mjs';
import {commitRoomState} from '../dist/room-state.mjs';
import {aimTactics,createTacticalCache,d20Odds,moveTactics,tacticalCover} from '../dist/tactical-preview.mjs';
import {safeMoveEvidence,undoCommittedMove} from '../dist/movement-undo.mjs';
import {createTacticalOverlays,visibleTacticalCells} from '../dist/tactical-overlays.mjs';
import {RoomSync} from '../worker/room-sync.mjs';
import {YP_SECOND,ypDefaultMap,ypMapByKey} from '../dist/hub-quests.mjs';

const map={key:'test-floor',module:'training',title:'Test Floor',cols:20,rows:15,width:1000,height:750,
  size:50,offsetX:0,offsetY:0,regions:[]};
const pc=(id,x,y,options={})=>makeActor({id,name:id,side:'party',hp:18,maxHp:18,x,y,absoluteAltitudeFt:0,...options});
const foe=(id,x,y,options={})=>makeActor({id,name:id,hp:20,maxHp:20,x,y,absoluteAltitudeFt:0,...options});
const board=(actors,options={})=>({...newBattle(),actors,round:1,order:actors.map(entry=>entry.id),sharedEnded:{},...options});
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);

const attack={bonus:5,threshold:15,attack:true};
const normal=d20Odds(attack);
close(normal.success,.55);
close(normal.crit,.05);
const advantage=d20Odds({...attack,advantage:true});
close(advantage.success,.7975);
close(advantage.crit,.0975);
const disadvantage=d20Odds({...attack,disadvantage:true});
close(disadvantage.success,.3025);
close(disadvantage.crit,.0025);
close(d20Odds({...attack,advantage:true,disadvantage:true}).success,.55);
close(d20Odds({...attack,modifiers:['1d4']}).success,.675);
close(d20Odds({...attack,modifiers:['-1d4']}).success,.425);
close(d20Odds({...attack,modifiers:['+1d4','-1d4']}).success,.55);
close(d20Odds({...attack,modifiers:['+2']}).success,.65);
close(d20Odds({...attack,seeking:true}).success,1-.45*.45);
close(d20Odds({...attack,autoCrit:true}).crit,.55);
close(d20Odds({...attack,mirror:.75}).success,.05+.50*.25);
close(d20Odds({bonus:0,threshold:1}).success,1);
close(d20Odds({bonus:0,threshold:20}).success,.05);

const mover=pc('Mover',5,5);
const ogre=foe('Ogre',2,5,{creatureSize:'L',ac:15,attacks:[{name:'Long spear',bonus:4,damage:'1d6',reach:10}]});
const battle=board([mover,ogre]);
battle.terrain['7:5']='difficult';
const visible=new Set([mover.id,ogre.id]);
const movement=moveTactics(battle,map,mover,7,5,{visible});
assert.deepEqual(movement.oaThreats,[{enemyId:ogre.id,fromCell:{x:5,y:5},toCell:{x:6,y:5}}]);
assert.deepEqual(movement.difficult.map(({x,y})=>[x,y]),[[7,5]]);
assert.equal(movement.remaining,15);
assert.equal(threatensOpportunity(battle,mover,ogre,mover,{x:6,y:5},map),true);
mover.disengaged=true;
assert.equal(moveTactics(battle,map,mover,7,5,{visible}).oaThreats.length,0);
delete mover.disengaged;
ogre.sceneKey='another-floor';
assert.equal(moveTactics(battle,map,mover,7,5,{visible}).oaThreats.length,0);
delete ogre.sceneKey;
assert.equal(moveTactics(battle,map,mover,7,5,{visible:new Set([mover.id])}).oaThreats.length,0);
ogre.attacks[0].reach=5;
mover.creatureSize='L';
assert.equal(threatensOpportunity(battle,mover,ogre,{x:4,y:5},{x:5,y:5},map),true);
mover.creatureSize='M';

const origin=pc('Origin',1,4), target=foe('Target',6,4,{ac:15,saves:{dex:2},
  conditions:[{name:'Bane',rollModifiers:{save:'-1d4'}}]});
const scene=board([origin,target]);
const eyes=new Set([origin.id,target.id]);
assert.equal(tacticalCover(scene,map,origin,target,[],eyes),'none');
const partial={x1:5,y1:4,x2:5,y2:4.4};
const threeQuarters=[{x1:5,y1:4,x2:5,y2:4.49},{x1:5,y1:4.65,x2:5,y2:5}];
assert.equal(tacticalCover(scene,map,origin,target,[partial],eyes),'half');
assert.equal(tacticalCover(scene,map,origin,target,threeQuarters,eyes),'threeQuarters');
scene.wallData={manual:true,walls:[{x1:5,y1:3,x2:5,y2:6}],doors:[]};
assert.equal(tacticalCover(scene,map,origin,target,undefined,eyes),'total');
delete scene.wallData;
origin.conditions=[{name:'Bless',rollModifiers:{attack:'1d4'}}];
const bow={name:'Test Bow',bonus:5,normalRange:30,damage:'1d6'};
close(aimTactics(scene,map,origin,target,{weapon:bow,visible:eyes}).hitChance,.675);
close(aimTactics(scene,map,origin,target,{weapon:bow,visible:eyes,cover:'2'}).hitChance,.575);
origin.ability.wis=3;origin.proficiency=3;origin.spellDC=9;
const spell={castingAbility:'wis'};
close(aimTactics(scene,map,origin,target,{spell,effect:{save:'dex',range:60},visible:eyes}).saveFailChance,.675);
close(aimTactics(scene,map,origin,target,{spell,effect:{save:'dex',range:60},visible:eyes,cover:'2'}).saveFailChance,.575);
close(aimTactics(scene,map,origin,target,{spell,effect:{save:'dex',ignoresCover:true,range:60},visible:eyes,cover:'2'}).saveFailChance,.675);
assert.equal(aimTactics(scene,map,origin,target,{weapon:bow,visible:new Set()}),null);

const ally=pc('Ally',3,3);
const shared=board([origin,ally,target]);
const sharedBefore=structuredClone(shared);
assert.ok(previewMovement(shared,ally,4,3,map));
assert.deepEqual(shared,sharedBefore,'preview does not initialize an ally’s committed budget');
const cache=createTacticalCache();
let calculations=0;
const read=(state,sight)=>cache.read([state,map,sight],'4:3:move',()=>++calculations);
assert.equal(read(shared,eyes),1);
assert.equal(read(shared,eyes),1);
assert.equal(read(structuredClone(shared),eyes),2,'stationary pointer refreshes on a new committed snapshot');
const replacementSight=new Set(eyes);
assert.equal(read(shared,replacementSight),3,'a different visibility set invalidates the result');

const seat=crypto.randomUUID();
const undoActor=pc('Undo hero',2,2,{sceneKey:map.key});
const undoState=commitRoomState(null,map,board([undoActor,foe('Far foe',12,9)],{controllers:{[undoActor.id]:seat},fogEnabled:false}));
const movedState=structuredClone(undoState);
moveToken(movedState.battle,movedState.battle.actors[0],3,2,map);
movedState.world.maps[map.key].partyPositions[undoActor.id]={x:3,y:2};
const intent={action:'move',actor:undoActor.id,x:3,y:2};
const evidence=safeMoveEvidence(undoState,movedState,intent,seat,{fog:false});
assert.deepEqual(evidence,[2,2,1,0,null]);
const restored=undoCommittedMove(movedState,intent,evidence,seat,1);
assert.equal(restored.battle.actors[0].x,2);
assert.equal(restored.battle.spent,0);
assert.equal(restored.battle.actionEvents.at(-1).action,'Undo Move');
assert.deepEqual(restored.world.maps[map.key].partyPositions[undoActor.id],{x:2,y:2});
for(const guard of [
  state=>{state.battle.round++;},
  state=>{state.battle.turn++;},
  state=>{state.battle.log.push('A trap triggers.');},
  state=>{state.battle.movement={foe:'Far foe'};},
  state=>{state.battle.actionEvents[0].interrupted=true;},
  state=>{state.battle.actionEvents[0].rolls=[{total:3}];},
  state=>{state.battle.actionEvents.push({id:2,kind:'spell'});},
  state=>{state.battle.actors[0].hp--;},
  state=>{state.battle.controllers[undoActor.id]='another';},
]) {
  const unsafe=structuredClone(movedState);
  guard(unsafe);
  assert.equal(safeMoveEvidence(undoState,unsafe,intent,seat,{fog:false}),null,guard.toString());
}
const fogBefore=structuredClone(undoState), fogAfter=structuredClone(movedState);
fogBefore.battle.fogEnabled=true;fogAfter.battle.fogEnabled=true;
fogAfter.battle.fogMemory={cols:20,rows:15,data:'AQ=='};
assert.equal(safeMoveEvidence(fogBefore,fogAfter,intent,seat),null,'new fog is irreversible');

globalThis.WebSocketRequestResponsePair=class {};
const roomId=crypto.randomUUID(), anotherRoom=crypto.randomUUID();
const downstairs=ypDefaultMap(), upstairs=ypMapByKey(YP_SECOND);
const sockets=[];
const binding={setWebSocketAutoResponse(){},getWebSockets:()=>sockets};
const DB={prepare(){assert.fail('Ephemeral messages must not touch D1');}};
const relay=new RoomSync(binding,{DB});
const players=Array.from({length:6},(_,index)=>pc('PC '+index,2+index,2,{sceneKey:downstairs.key}));
const outsider=pc('Other party',9,2,{sceneKey:downstairs.key,partyId:'party-2'});
const upstairsPlayer=pc('Other floor',10,2,{sceneKey:upstairs.key});
const ledger=board([...players,outsider,upstairsPlayer]);
ledger.controllers={};
const state={battle:ledger,currentMap:downstairs,world:{maps:{[upstairs.key]:{map:upstairs}}}};
function socketFor(actor,sessionId=roomId) {
  const controller=crypto.randomUUID();
  if (actor) ledger.controllers[actor.id]=controller;
  let attachment={sessionId,controller};
  const received=[];
  const socket={received,serializeAttachment:value=>{attachment=structuredClone(value);},
    deserializeAttachment:()=>structuredClone(attachment),send:value=>received.push(JSON.parse(value))};
  sockets.push(socket);
  return socket;
}
const team=players.map(player=>socketFor(player));
const otherParty=socketFor(outsider), otherFloor=socketFor(upstairsPlayer), spectator=socketFor(null), foreign=socketFor(null,anotherRoom);
await relay.broadcastCommittedState(roomId,{state,revision:10,hasArtwork:false});
foreign.serializeAttachment({...team[0].deserializeAttachment(),sessionId:anotherRoom});
for (const ws of sockets) ws.received.length=0;
const leader=team[0], leaderId=players[0].id;
const packet={type:'ping',kind:'alert',x:5,y:5,actorId:leaderId,revision:10};
const send=(ws,msg,instance=relay)=>instance.webSocketMessage(ws,JSON.stringify(msg));
await send(leader,{...packet,by:'spoof',partyId:'party-2',sceneKey:upstairs.key,roomId:anotherRoom,color:'#000',ttlMs:99999});
for (const ws of team) {
  const ping=ws.received[0];
  assert.equal(ping.kind,'alert');
  assert.equal(ping.by,leader.deserializeAttachment().controller);
  assert.equal(ping.sceneKey,downstairs.key);
  assert.equal(ping.ttlMs,3000);
}
for (const ws of [otherParty,otherFloor,spectator,foreign]) assert.equal(ws.received.length,0);
await send(leader,packet);
await send(spectator,packet);
await send(leader,{...packet,actorId:outsider.id});
await send(leader,{...packet,x:-1});
assert.equal(team[1].received.length,1);
const ghost={type:'intent',mode:'aoe',actorId:leaderId,revision:10,cells:[[4,4],[5,4]]};
await send(leader,{...ghost,cells:Array.from({length:257},()=>[4,4])});
await send(leader,{...ghost,padding:'z'.repeat(9000)});
assert.equal(team[1].received.length,1);
const hibernated=new RoomSync(binding,{DB});
await send(leader,ghost,hibernated);
for (const ws of team.slice(1)) assert.deepEqual(ws.received.at(-1).cells,ghost.cells);
assert.equal(hibernated._lastBroadcastRevision,null,'transient relay does not bump the revision');
assert.deepEqual(visibleTacticalCells(ghost.cells,new Set(['5:4'])),[[5,4]]);
assert.deepEqual(visibleTacticalCells(ghost.cells,new Set(['4:4'])),[[4,4]]);
await hibernated.webSocketClose(leader);
assert.equal(team[1].received.at(-1).mode,'clear');
const second=team[1];
await send(second,{type:'intent',mode:'move',actorId:players[1].id,revision:10,path:[[4,2],[4,3]]});
delete ledger.controllers[players[1].id];
await relay.broadcastCommittedState(roomId,{state,revision:11,hasArtwork:false});
assert.ok(team[2].received.some(msg=>msg.mode==='clear' && msg.actorId===players[1].id));
assert.equal(second.deserializeAttachment().tactical,null,'claim loss removes relay scope');
assert.equal(relay._lastBroadcastRevision,11);
assert.ok(otherParty.received.every(msg=>!['ping','intent'].includes(msg.type)));
assert.ok(otherFloor.received.every(msg=>!['ping','intent'].includes(msg.type)));
players[2].sceneKey=upstairs.key;
await relay.broadcastCommittedState(roomId,{state,revision:12,hasArtwork:false});
await send(team[2],{...packet,actorId:players[2].id,revision:11});
await send(team[2],{...packet,actorId:players[2].id,revision:12});
assert.equal(otherFloor.received.at(-1).type,'ping');
assert.equal(otherFloor.received.at(-1).sceneKey,upstairs.key);
assert.notEqual(team[3].received.at(-1).type,'ping');


let clock=0;
const overlays=createTacticalOverlays(()=>clock);
const scope={roomId,sceneKey:downstairs.key,partyId:'party-1'};
overlays.scope(scope);
overlays.receive({...packet,...scope});
overlays.receive({...ghost,...scope,source:'ally'});
assert.equal(overlays.frame(new Set(['5:5','4:4'])).pings.length,1);
assert.deepEqual(overlays.frame(new Set(['5:4'])).ghosts[0].tiles,[[5,4]]);
clock=3000;
assert.equal(overlays.frame(new Set(['5:5'])).active,false);
overlays.scope({...scope,sceneKey:upstairs.key});
assert.equal(overlays.frame(new Set(['5:4'])).ghosts.length,0);

console.log('Tactical movement, exact roll profiles, undo guards, LOS clipping, and six-player ephemeral relay verified.');
