import assert from 'node:assert/strict';
import {canSee,condition,makeActor,newBattle} from '../dist/combat.mjs';
import {doorwayEncounter,listenAtDoor} from '../dist/door-scouting.mjs';
import {noticesEnemy} from '../dist/exploration.mjs';
import {addDoor,addWall,setDoorState} from '../dist/map-walls.mjs';
import {putToSleep,slumbers} from '../dist/sleepers.mjs';
import {hideAction} from '../dist/stealth-engine.mjs';

const floor=module=>({module,id:'1ab',key:'scouting-floor',cols:18,rows:12,width:900,height:600,size:50,offsetX:0,offsetY:0,regions:[]});
const token=(id,side,x,y,extra={})=>makeActor({id,name:id,side,x,y,hp:20,passivePerception:12,...extra});
function setup(map=floor('Delve')){
  const scout=token('Scout','party',5,5);
  const sentry=token('Sentry','hostile',7,5,{vision:{facing:180,range:30,angle:90}});
  const wallData={manual:true,walls:[],doors:[]};
  addWall(wallData,6,0,6,5);
  addWall(wallData,6,7,6,12);
  const door=addDoor(wallData,6,5,6,7,'closed','Oak door');
  return {map,scout,sentry,door,battle:{...newBattle(),actors:[scout,sentry],wallData}};
}

{
  const {battle,map,scout,sentry,door}=setup();
  const backRoom=token('Back room','hostile',10,5);
  const closeElsewhere=token('Same hall','hostile',4,5);
  battle.actors.push(backRoom,closeElsewhere,token('Dead','hostile',7,6,{dead:true}));
  addWall(battle.wallData,8,0,8,5);
  addWall(battle.wallData,8,6,8,12);
  addDoor(battle.wallData,8,5,8,6,'closed','Inner door');
  let heardMovement=false;
  assert.equal(listenAtDoor(battle,map,scout,door,()=>.99,()=>{heardMovement=true;}),'You hear one creature moving beyond the door.');
  assert.equal(heardMovement,true);
  assert.equal(door.state,'closed');
  assert.equal(canSee(battle,scout,sentry,map),false);
  assert.equal(battle.round,0);
  const after=JSON.parse(JSON.stringify(battle));
  assert.equal(listenAtDoor(after,map,after.actors[0],door,()=>{throw Error('Repeated listening rerolled.');}),
    'You hear one creature moving beyond the door.');
  assert.equal(after.actionEvents.length,1);
  assert.equal(after.actionEvents[0].rolls.length,1);
  assert(!JSON.stringify(after.actionEvents[0]).includes('Sentry'),'The check does not name hidden creatures.');
}

{
  const {battle,map,scout,door}=setup();
  assert.equal(listenAtDoor(battle,map,scout,door,()=>0,()=>{throw Error('A failed check must stay quiet.');}),
    'You hear nothing distinct through the door.');
}

for(const module of ['Delve','LMoP']){
  const {battle,map,scout,sentry,door}=setup(floor(module));
  const ally=token('Companion','party',5,6);
  scout.skillBonuses={stealth:10};
  hideAction(battle,scout,map,()=>.99);
  setDoorState(battle.wallData,door.id,'open');
  assert.equal(doorwayEncounter(battle,map,scout,door,{quiet:true}),null);
  assert(canSee(battle,scout,sentry,map));
  assert.equal(noticesEnemy(battle,map,scout,sentry),false,'A hidden scout sees the room without starting a fight.');
  battle.actors.push(ally);
  const exposed=doorwayEncounter(battle,map,scout,door,{quiet:true});
  assert.equal(exposed?.actor,ally,'The exposed companion gives the party away.');
  assert.equal(exposed?.enemy,sentry);
  assert(condition(scout,'Hidden'),'The opening does not remove the scout’s own Hide.');
}

{
  const {battle,map,scout,sentry,door}=setup();
  scout.skillBonuses={stealth:9};
  assert.equal(hideAction(battle,scout,map,()=>.99),29);
  assert.ok(condition(scout,'Hidden'),'The closed door keeps the guard from spotting the Scout.');
  setDoorState(battle.wallData,door.id,'open');
  assert.equal(doorwayEncounter(battle,map,scout,door,{quiet:true})?.enemy,sentry);
  assert.equal(condition(scout,'Hidden'),undefined,'Even a 29 can fail at 10 ft in the guard’s eyeline.');
}

{
  const {battle,map,scout,sentry,door}=setup();
  sentry.x=6;
  putToSleep(battle,sentry);
  hideAction(battle,scout,map,()=>.99);
  assert.equal(listenAtDoor(battle,map,scout,door,()=>.99,()=>{throw Error('A sleeper does not make footsteps.');}),
    'You hear faint breathing beyond the door.');
  setDoorState(battle.wallData,door.id,'open');
  assert.equal(doorwayEncounter(battle,map,scout,door,{quiet:true}),null);
  assert(slumbers(sentry));
  assert.equal(doorwayEncounter(battle,map,scout,door)?.enemy,sentry);
  assert.equal(slumbers(sentry),false,'A normal opening can wake a sleeper beside the doorway.');
}

console.log('Listening, quiet entry, sleeper noise and individual doorway detection verified.');
