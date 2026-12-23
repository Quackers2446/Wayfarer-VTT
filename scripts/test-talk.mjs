// Talking a foe down: the weak, the lone and the leaderless will listen; the lord never does.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle,canSee,canStand} from '../dist/combat.mjs';
import {delveMap,seedDelve} from '../dist/delve.mjs';
import {talkReasons,talkDC,talkTargets,talkTo} from '../dist/delve-talk.mjs';
import {maneuverActions,useManeuver} from '../dist/maneuvers.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url)));
const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:30,maxHp:30,ac:15,x:1,y:1,ability:{cha:3},...extra});
async function floor(theme='forge',seed=3){
  const map=delveMap({plan:{id:'0000000'+seed+'-talk',seed,step:0,theme},levels:[3,3,3,3]});
  const battle=newBattle();
  battle.actors.push(hero('Aria'),hero('Brom'));
  await seedDelve(map,battle,monsters);
  for(const door of battle.wallData.doors)door.state='open';
  return {map,battle,aria:battle.actors[0]};
}
// Somewhere within earshot where each can see the other.
function stand(battle,map,aria,foe){
  for(let r=1;r<=4;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
    if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
    const x=foe.x+dx,y=foe.y+dy;
    if(!canStand(battle,aria,x,y,map))continue;
    const was={x:aria.x,y:aria.y};Object.assign(aria,{x,y});
    if(canSee(battle,aria,foe,map)&&canSee(battle,foe,aria,map))return;
    Object.assign(aria,was);
  }
  throw new Error('nowhere to stand by '+foe.name);
}
const calm=(battle,foe)=>{battle.actors.forEach(actor=>{if(actor!==foe&&actor.side==='hostile')actor.sleeper=true;});};

// The lord is never talked down, whatever the odds.
{
  const {map,battle,aria}=await floor();
  const lordId=map.pixel.id+':'+map.pixel.foes.find(foe=>foe.leader).id,lord=battle.actors.find(actor=>actor.id===lordId);
  assert.equal(talkReasons(battle,map,lord,aria),null,'not the lord');
  // A sleeper cannot hear you.
  const sleeper=battle.actors.find(actor=>actor.side==='hostile'&&actor.sleeper);
  if(sleeper)assert.equal(talkReasons(battle,map,sleeper,aria),null,'not a sleeper');
}

// A lone or weak thinker will talk; a stronger one with its band about it will not.
{
  const {map,battle,aria}=await floor();
  const foes=battle.actors.filter(actor=>actor.side==='hostile');
  const kobold=foes.find(actor=>/kobold/i.test(actor.name)&&!actor.sleeper);
  assert.ok(kobold,'a kobold lives here');
  const why=talkReasons(battle,map,kobold,aria);
  assert.ok(why?.includes('weak'),'a kobold is no match for level three');
  // Even a strong creature talks once the lord has fallen.
  const brute=foes.find(actor=>!actor.sleeper&&(actor.cr?.cr??actor.cr)&&!['0','1/8','1/4','1/2'].includes(String(actor.cr?.cr??actor.cr))&&(actor.intelligence??10)>=6&&!['undead','construct','ooze','plant','elemental','beast'].includes(actor.creatureType)&&!actor.id.endsWith(map.pixel.foes.find(foe=>foe.leader).id));
  if(brute){
    const before=talkReasons(battle,map,brute,aria);
    const lord=battle.actors.find(actor=>actor.id===map.pixel.id+':'+map.pixel.foes.find(foe=>foe.leader).id);
    lord.hp=0;lord.dead=true;
    const after=talkReasons(battle,map,brute,aria);
    assert.ok(after?.includes('leaderless'),'a strong one listens once the lord is dead');
    assert.ok(!before?.includes('leaderless'));
    assert.ok(talkDC(battle,brute,after)<talkDC(battle,brute,before??[]),'and it is easier');
    lord.hp=1;lord.dead=false;
  }
}

// A good word ends it; a poor one starts it.
{
  const {map,battle,aria}=await floor();
  const kobold=battle.actors.find(actor=>/kobold/i.test(actor.name)&&actor.side==='hostile'&&!actor.sleeper);
  stand(battle,map,aria,kobold);
  const talk=maneuverActions(battle,aria,{map}).find(action=>action.id==='talk');
  assert.ok(talk&&talk.target&&talk.options.length===2,'Talk is offered, with two ways to go about it');
  const xp=aria.xp??0;
  const result=talkTo(battle,map,aria,kobold,'persuade',()=>.99);
  assert.equal(result.outcome,'won');
  assert.ok(kobold.surrendered&&kobold.side==='neutral','it stands down');
  assert.ok(aria.delvePurse.xp>0,'and the party earns XP in the run');
  assert.equal(aria.xp??0,xp,'earned XP settles when the party leaves');
  assert.equal(battle.round,0,'no fight began');
}
{
  const {map,battle,aria}=await floor();
  const kobold=battle.actors.find(actor=>/kobold/i.test(actor.name)&&actor.side==='hostile'&&!actor.sleeper);
  stand(battle,map,aria,kobold);
  const result=talkTo(battle,map,aria,kobold,'persuade',()=>0);
  assert.equal(result.outcome,'fight');
  assert.ok(battle.round>0,'a botched word starts the fight');
  assert.ok(kobold.talkRefused&&!kobold.surrendered);
}
{
  const {map,battle,aria}=await floor();
  const kobold=battle.actors.find(actor=>/kobold/i.test(actor.name)&&actor.side==='hostile'&&!actor.sleeper);
  stand(battle,map,aria,kobold);
  const result=talkTo(battle,map,aria,kobold,'intimidate',()=>.99);
  assert.equal(result.outcome,'won');
  assert.ok(kobold.escaped,'a fright sends it running');
  const again=useManeuver;assert.ok(again);
}
console.log('test-talk: ok');
