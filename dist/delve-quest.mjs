// What an open floor asks of the party: take enough rime shards from the places out on the floor, and the
// gate to the lord's hall opens. Also the three things only such a floor has to use: the scout who knows
// the country, the frozen warden, and the shard beside a sleeper.
import {actorIsUp,addInspiration,d20,distanceFt,log,recordDamage,rollDice} from './combat.mjs';
import {slumbers,sleeperDC,wake} from './sleepers.mjs';
import {equipmentDisadvantage} from './equipment.mjs';
import {stealthModifier} from './surprise.mjs';
import {skillModifier} from './world-interactions.mjs';
import {tell} from './delve-scenes.mjs';
import {hoardOpen} from './delve-hoard.mjs';

const fail=message=>{throw Error(message);};
const questOf=map=>map?.pixel?.quest??null;
/** What a floor calls the parts of its quest. The Frozen Reach came first, and is the default. */
const FROST={shard:'Rime shard',shards:'Rime shards',gate:'The Rime Gate',
  opens:'The shards fly together and the ice groans apart. Whatever the wardens shut away is waiting in the hall beyond.',
  warden:{name:'The Frozen Warden',stuff:'ice',damage:'cold'}};
export const questWords=map=>questOf(map)?.words??FROST;
const stateOf=(battle,id)=>battle.delveFixtures?.[id]??{};
const touch=(battle,id)=>((battle.delveFixtures??={})[id]??={});

/** Dead, run off or given up: no longer standing between the party and anything. */
const out=(battle,map,foe)=>{
  const actor=battle.actors.find(entry=>entry.id===map.pixel.id+':'+foe.id);
  return !actor||actor.dead||actor.hp<=0||Boolean(actor.escaped||actor.surrendered);
};

/** Whether what this place asks has been done. */
function met(battle,map,goal){
  const floor=map.pixel;
  if(goal.type==='den'){
    const band=floor.foes.filter(foe=>foe.room===goal.room);
    return band.every(foe=>out(battle,map,foe));
  }
  if(goal.type==='caravan')return Boolean(stateOf(battle,goal.fixture).freed);
  if(goal.type==='beacons'){
    const fires=floor.props.filter(prop=>prop.kind==='brazier'&&prop.room===goal.room);
    return fires.length>0&&fires.every(prop=>battle.lit?.[prop.x+':'+prop.z]);
  }
  if(goal.type==='watch')return hoardOpen(battle,goal.room);
  if(goal.type==='colossus')return Boolean(stateOf(battle,goal.fixture).won);
  return Boolean(stateOf(battle,goal.fixture).taken);
}

export const questDone=(battle,goal)=>Boolean(battle.delveQuest?.done?.includes(goal.id));
export const gateOpen=battle=>Boolean(battle.delveQuest?.open);

/**
 * Count any place newly finished, and open the gate once there are shards enough. Safe to call after
 * anything: each shard and the gate are counted once. Returns whether something changed.
 */
export function advanceQuest(battle,map){
  const quest=questOf(map);
  if(!quest||!battle.sceneReady)return false;
  const state=battle.delveQuest??={done:[]};
  let changed=false;
  for(const goal of quest.goals){
    if(state.done.includes(goal.id)||!met(battle,map,goal))continue;
    state.done.push(goal.id);changed=true;
    const have=state.done.length,left=quest.need-have;
    tell(battle,have<=quest.need?questWords(map).shard+' '+have+' of '+quest.need:'A shard to spare',
      goal.won+(left>0?' '+left+' more and the gate will open.':''));
  }
  if(!state.open&&state.done.length>=quest.need){
    state.open=true;changed=true;
    const gate=battle.wallData?.doors?.find(door=>door.id===quest.gate);
    if(gate){gate.state='open';delete gate.warded;battle.wallRevision=(battle.wallRevision??0)+1;}
    tell(battle,questWords(map).gate+' opens',questWords(map).opens);
  }
  return changed;
}

// ---------- which way ----------
const POINTS=['east','south-east','south','south-west','west','north-west','north','north-east'];
export const bearing=(from,to)=>POINTS[(Math.round(Math.atan2(to.z-from.z,to.x-from.x)/(Math.PI/4))+8)%8];
const feet=(from,to)=>Math.round(Math.max(Math.abs(to.x-from.x),Math.abs(to.z-from.z))*5/10)*10;

/** The strip across the top of the board: shards held, the gate, and where there is still something to do. */
export function questView(battle,map,actor){
  const quest=questOf(map);
  if(!quest)return null;
  const from=actor?.x!=null&&(actor.sceneKey??map.key)===map.key?{x:actor.x,z:actor.y}:quest.camp;
  const open=gateOpen(battle),have=battle.delveQuest?.done?.length??0;
  const words=questWords(map);
  const leads=open?[{id:'lair',name:words.gate,x:quest.lair.x,z:quest.lair.z}]
    :quest.goals.filter(goal=>!questDone(battle,goal));
  // In a fight the strip shrinks to the count; there is nowhere to wander off to.
  return {have:Math.min(have,quest.need),need:quest.need,open,fighting:Boolean(battle.round),shards:words.shards,gate:words.gate,
    leads:leads.map(({id,name,x,z})=>({id,name,x,z,dir:bearing(from,{x,z}),ft:feet(from,{x,z})}))
      .sort((a,b)=>a.ft-b.ft)};
}

// ---------- the scout, the warden and the sleeper's hoard ----------
/** The ways to get at the warden's shard. Each can be tried once. */
export const APPROACHES=[
  ['Athletics','Break the ice'],
  ['Religion','Speak the old rite'],
  ['Arcana','Read the runes'],
];

/** The card for one of these, or null if the fixture is not one of them. */
export function questCard(battle,map,actor,fixture,action){
  const state=stateOf(battle,fixture.id),quest=questOf(map);
  if(fixture.kind==='guide'){
    if(gateOpen(battle))return {title:'Your scout',text:'“The gate is open. Whatever you mean to do in there, do it rested.”',actions:[]};
    return {title:'Your scout',text:'“'+quest.need+' shards will open the gate, and I know of '+quest.goals.length+' places to look. Ask, and I will tell you.”',
      actions:quest.goals.filter(goal=>!questDone(battle,goal)).map(goal=>action(fixture,goal.id,goal.name))};
  }
  if(fixture.kind==='omen'){
    const {name,stuff}=questWords(map).warden;
    if(state.won)return {title:'The empty '+stuff,text:'The warden has given up its shard.',actions:[]};
    const tried=state.tried??[];
    return {title:name,text:'A shard glows against its chest, under a hand’s depth of '+stuff+'.'+
      (tried.length?' The '+stuff+' is webbed with cracks.':' Each way can be tried once, and a mistake hurts.'),
      actions:APPROACHES.map(([skill,label])=>action(fixture,skill.toLowerCase(),label.replace('ice',stuff)+' ('+skill+')',tried.includes(skill.toLowerCase())))};
  }
  if(fixture.kind==='relic'){
    if(state.taken)return {title:'The offering pile',text:'Nothing left but old coin frozen fast.',actions:[]};
    const asleep=guardOf(battle,map,fixture);
    return {title:'A '+questWords(map).shard.toLowerCase(),text:asleep?'It lies within reach of something breathing. A clumsy hand will wake it.':'It is yours for the taking.',
      actions:[action(fixture,'take',asleep?'Ease it free (Stealth)':'Take the shard')]};
  }
  return null;
}

const guardOf=(battle,map,fixture)=>map.pixel.foes.filter(foe=>foe.room===fixture.room)
  .map(foe=>battle.actors.find(actor=>actor.id===map.pixel.id+':'+foe.id)).find(actor=>actor&&actorIsUp(actor)&&slumbers(actor))??null;

const bite=(battle,actor,dice,why,type,random)=>recordDamage(battle,actor,rollDice(dice,{random}).total,type,why,false,random);

export function useQuestFixture(battle,map,actor,fixture,choice,random=Math.random){
  const quest=questOf(map),level=Math.max(1,...map.pixel.chests.map(chest=>chest.level??1));
  if(fixture.kind==='guide'){
    const goal=quest.goals.find(goal=>goal.id===choice);
    if(!goal)fail('The scout knows nothing of that.');
    const here={x:fixture.x,z:fixture.z};
    tell(battle,goal.name,'“'+goal.lead+'” It lies to the '+bearing(here,goal)+', about '+feet(here,goal)+' feet.');
    return;
  }
  const state=touch(battle,fixture.id);
  if(fixture.kind==='omen'){
    if(state.won)fail('The shard is already taken.');
    const approach=APPROACHES.find(([skill])=>skill.toLowerCase()===choice);
    if(!approach)fail('Choose how to get at the shard.');
    const tried=state.tried??=[];
    if(tried.includes(choice))fail('That has been tried.');
    tried.push(choice);
    const {stuff,damage}=questWords(map).warden;
    const [skill]=approach,roll=d20(skillModifier(actor,skill),{random,label:skill+' check',actor,check:true});
    addInspiration(actor,roll,random);
    const win=roll.total>=fixture.dc,line=actor.name+' tries the '+stuff+' ('+skill+' '+roll.total+' vs DC '+fixture.dc+')';
    if(win){state.won=true;log(battle,line+': it splits cleanly.');return;}
    if(tried.length<APPROACHES.length){
      log(battle,line+': the '+stuff+' bites back.');
      bite(battle,actor,level>=5?'2d6':'1d6','the '+stuff+' bites back',damage,random);
      return;
    }
    // Nobody is shut out for rolling badly: the ice gives way at last, and takes its price.
    state.won=true;
    log(battle,line+': the whole block bursts apart!');
    for(const hero of battle.actors.filter(entry=>entry.side==='party'&&actorIsUp(entry)&&distanceFt(entry,{x:fixture.x,y:fixture.z})<=15))
      bite(battle,hero,level>=5?'3d6':'1d6','the '+stuff+' bursts',damage,random);
    return;
  }
  if(state.taken)fail('The shard is already taken.');
  const sleeper=guardOf(battle,map,fixture);
  state.taken=true;
  if(!sleeper){log(battle,actor.name+' takes the shard.');return;}
  const dc=sleeperDC(sleeper),
    check=d20(stealthModifier(actor),{disadvantage:equipmentDisadvantage(actor,'dex',{stealth:true}),actor,check:true,random,label:actor.name+' Stealth'}),
    quiet=check.total>=dc;
  const news=actor.name+' eases the shard free'+(quiet?' without a sound':' and it scrapes')+' (Stealth '+check.total+' vs '+dc+'). '+
    sleeper.name+(quiet?' sleeps on.':' wakes!');
  log(battle,news);
  // Left on the sleeper for the screen to show and to start the fight, as any other noise would be.
  sleeper.sleeper.news=news;
  if(!quiet){wake(battle,sleeper);sleeper.sleeper.wokenBy=actor.id;}
}
