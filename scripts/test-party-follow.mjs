// Party follow moves only your own characters, and only those travelling with you.
import assert from 'node:assert/strict';
import {addCondition,distanceFt,exploreToken,makeActor,newBattle} from '../dist/combat.mjs';
import {followParty,partyFollowers} from '../dist/party-follow.mjs';
import {map} from './spell-test-kit.mjs';

const hero=(id,x,y,extra={})=>makeActor({id,name:id,side:'party',x,y,hp:30,maxHp:30,...extra});
function party() {
  const battle=newBattle();
  battle.wallData={manual:true,walls:[],doors:[]};
  battle.actors=[hero('lead',5,5),hero('mine',4,5),hero('theirs',5,6),hero('sneak',4,6),hero('far',20,20),hero('down',6,6,{hp:0})];
  return battle;
}
const mine=actor=>actor.id!=='theirs';
const ids=list=>list.map(actor=>actor.id).sort();
const walk=battle=>(follower,spot)=>{exploreToken(battle,follower,spot.x,spot.y,map);return true;};

{
  const battle=party(),lead=battle.actors[0];
  assert.deepEqual(ids(partyFollowers(battle,map,lead,{owns:mine})),['mine','sneak']);
  assert.deepEqual(ids(partyFollowers(battle,map,lead,{owns:mine,staying:actor=>actor.id==='sneak'})),['mine']);
  addCondition(battle,battle.actors[3],'Hidden',600,{source:'sneak'});
  assert.deepEqual(ids(partyFollowers(battle,map,lead,{owns:mine})),['mine'],'a hidden character is not dragged out of cover');
}
// Leading with someone else's character moves nobody of yours.
{
  const battle=party();
  assert.deepEqual(partyFollowers(battle,map,battle.actors[2],{owns:mine}),[]);
}
// In combat there is no following.
{
  const battle=party();battle.round=1;
  assert.deepEqual(partyFollowers(battle,map,battle.actors[0],{owns:mine}),[]);
}
{
  const battle=party(),lead=battle.actors[0];
  exploreToken(battle,lead,15,5,map);
  const trail=battle.actionEvents.at(-1).path;
  const moved=followParty(battle,map,lead,{from:{x:5,y:5},trail,owns:mine,walk:walk(battle)});
  assert.deepEqual(ids(moved),['mine','sneak']);
  for (const actor of moved) assert.ok(distanceFt(actor,lead)<=10,actor.id+' caught up');
  assert.deepEqual([battle.actors[2].x,battle.actors[2].y],[5,6],'the other player stays where they chose to be');
}
// Nobody is led onto a square marked unsafe, and a stop halts everyone behind.
{
  const battle=party(),lead=battle.actors[0];
  exploreToken(battle,lead,15,5,map);
  assert.deepEqual(followParty(battle,map,lead,{from:{x:5,y:5},owns:mine,unsafe:cell=>cell.x===10,walk:walk(battle)}),[]);
  const stopped=followParty(battle,map,lead,{from:{x:5,y:5},owns:mine,walk:(follower,spot)=>{walk(battle)(follower,spot);return false;}});
  assert.equal(stopped.length,1);
}

console.log('test-party-follow: ok');
