// A locked chest with something dozing beside it. There is no right order of things to do: ease the key off
// its holder, pick the lock, force the lid, lull the sleepers deeper, or simply fight. Creeping up on them,
// kicking coins and the creak of the lid are all heard the way they are anywhere else (sleepers.mjs).
import {actorIsUp,addInspiration,d20,distanceFt,log} from './combat.mjs';
import {atHeight} from './elevation.mjs';
import {rummage,slumbers,wake} from './sleepers.mjs';
import {skillModifier} from './world-interactions.mjs';

const fail=message=>{throw Error(message);};
const planOf=(map,room)=>map?.pixel?.guards?.find(guard=>guard.room===room);
const stateOf=(battle,room)=>battle.delveFixtures?.['hoard-'+room]??{};
const touch=(battle,room)=>((battle.delveFixtures??={})['hoard-'+room]??={});
export const hoardOpen=(battle,room)=>Boolean(stateOf(battle,room).solved);

function openLock(battle,state){
  state.solved=true;
  // Whoever set this lock ran their barred doors off it too.
  for(const door of battle.wallData?.doors??[]){
    if(!door.bar||door.state!=='locked')continue;
    door.state='closed';delete door.bar;battle.wallRevision=(battle.wallRevision??0)+1;
    log(battle,'Somewhere far off a heavy bar crashes down. A way has opened.');
  }
}

/** Who is still about, and what this character can reach. */
function around(battle,map,actor,fixture){
  const plan=planOf(map,fixture.room);
  if(!plan)return null;
  const here=plan.keepers.map(id=>battle.actors.find(entry=>entry.id===map.pixel.id+':'+id));
  const captain=here[0],keepers=here.filter(Boolean);
  const up=keepers.filter(entry=>actorIsUp(entry)&&!entry.escaped&&!entry.surrendered);
  // Both at the height they really stand: a gallery is not within reach of the floor under it.
  const reach=thing=>distanceFt(atHeight(battle,actor),atHeight(battle,thing))<=5;
  const dozing=up.filter(slumbers),close=entry=>Boolean(entry)&&!entry.escaped&&reach(entry);
  const atChest=reach({x:fixture.x,y:fixture.z}),atCaptain=close(captain);
  return {plan,captain,up,dozing,atChest,atCaptain,near:atChest||atCaptain||up.some(close)};
}

const levelOf=map=>Math.max(1,...(map.pixel.chests??[]).map(chest=>chest.level??1));
const calming=captain=>/beast|dragon|monstrosity/i.test(captain?.creatureType??'')?'Animal Handling':'Performance';

/** The choices open to this character here, as [choice, label, disabled]. */
function choices(battle,map,actor,fixture,found){
  const {captain,up,dozing,atChest,atCaptain,near}=found,state=stateOf(battle,fixture.room),list=[];
  if(!near||state.solved)return list;
  const tried=kind=>Boolean(state[kind]?.includes(actor.id));
  if(!state.key&&atCaptain&&captain){
    if(slumbers(captain)&&actorIsUp(captain))list.push(['lift','Ease the key loose (Sleight of Hand)']);
    else if(!actorIsUp(captain)||captain.surrendered)list.push(['lift','Take the key']);
  }
  if(atChest){
    if(state.key)list.push(['unlock','Unlock it with the key']);
    else if(!up.length)list.push(['force','Break it open']);
    else{
      list.push(['pick','Pick the lock (Sleight of Hand)',tried('picked')]);
      list.push(['force','Force the lid (Athletics · loud)',tried('forced')]);
    }
  }
  const them=dozing.length>1?'them':'it';
  if(dozing.length)list.push(['soothe',(calming(captain)==='Performance'?'Hum '+them+' deeper asleep':'Calm '+them+' deeper asleep')+' ('+calming(captain)+')',tried('soothed')]);
  return list;
}

/** The card for a guarded chest within reach, or null. */
export function hoardCard(battle,map,actor){
  if(battle.round)return null;
  for(const fixture of map.pixel.fixtures?.filter(entry=>entry.kind==='hoard')??[]){
    const found=around(battle,map,actor,fixture);
    if(!found)continue;
    const list=choices(battle,map,actor,fixture,found);
    if(!list.length)continue;
    const {captain,up,dozing}=found,state=stateOf(battle,fixture.room);
    const who=found.plan.kind==='watch'?'The keyholder':captain?.name??'The guard';
    const text=!up.length?'Nothing is left to stop you.'
      :state.key?'You have the key. '+(dozing.length?'Nobody has woken.':'')
      :dozing.length?who+' sleeps with the key to this chest. Take it however you like, or leave it be.'
      :'They are awake, and the key is not yours yet.';
    return {seat:actor.id+':'+fixture.id+':'+list.map(([choice])=>choice).join(),
      title:dozing.length?'Let sleeping things lie':'A locked chest',text,
      actions:list.map(([choice,label,disabled])=>({id:fixture.id+'|'+choice,label,disabled:Boolean(disabled)}))};
  }
  return null;
}

export function useHoard(battle,map,actor,fixture,choice,random=Math.random){
  const found=around(battle,map,actor,fixture);
  if(!found)fail('There is no lock here.');
  const offer=choices(battle,map,actor,fixture,found).find(([id])=>id===choice);
  if(!offer)fail(hoardOpen(battle,fixture.room)?'The lock is already open.':'Stand beside it first.');
  if(offer[2])fail(actor.name+' has already tried that.');
  const state=touch(battle,fixture.room),{captain,up,dozing}=found,level=levelOf(map);
  const once=kind=>(state[kind]??=[]).push(actor.id);
  const roll=(skill,dc,advantage=false)=>{
    const rolled=d20(skillModifier(actor,skill),{actor,check:true,advantage,random,label:actor.name+' '+skill});
    addInspiration(actor,rolled,random);
    return {win:rolled.total>=dc,say:'('+skill+' '+rolled.total+' vs '+dc+')'};
  };
  /** Everything dozing here wakes, and the fight starts from this character. */
  const rouse=(news,who=dozing)=>{
    for(const sleeper of who)wake(battle,sleeper);
    const first=who[0];
    if(first?.sleeper){first.sleeper.news=news;first.sleeper.wokenBy=actor.id;}
    log(battle,news);
  };
  if(choice==='unlock'){openLock(battle,state);log(battle,actor.name+' turns the key. The lock gives.');}
  else if(choice==='lift'){
    if(!(slumbers(captain)&&actorIsUp(captain))){state.key=true;log(battle,actor.name+' takes the key.');return;}
    // A hand at its throat is harder to sleep through than a footstep, unless it has been lulled.
    const {win,say}=roll('Sleight of Hand',11+Math.floor(level/4)+(captain.sleeper.stir??0));
    if(win){state.key=true;log(battle,actor.name+' eases the key loose '+say+'. Nobody stirs.');}
    else rouse(actor.name+' tugs the thong and it snags '+say+'. '+captain.name+' wakes!',[captain]);
  }else if(choice==='pick'){
    once('picked');
    const tools=(actor.items??[]).some(item=>/thieves.? tools/i.test(item.name)&&item.quantity!==0);
    const {win,say}=roll('Sleight of Hand',12+Math.floor(level/4),tools);
    if(win){openLock(battle,state);log(battle,actor.name+' picks the lock '+say+' without a sound.');}
    else{
      log(battle,actor.name+' slips, and the lock clacks '+say+'.');
      rummage(battle,actor,{id:'pick:'+fixture.room},random);
    }
  }else if(choice==='force'){
    if(!up.length){openLock(battle,state);log(battle,actor.name+' breaks the lock at their leisure.');return;}
    once('forced');
    const {win,say}=roll('Athletics',13+Math.floor(level/4));
    if(win)openLock(battle,state);
    const news=actor.name+(win?' wrenches the lid free ':' heaves at the lid and it holds ')+say+'.';
    if(dozing.length)rouse(news+' The noise wakes them!');else log(battle,news);
  }else if(choice==='soothe'){
    once('soothed');
    const skill=calming(captain),{win,say}=roll(skill,11+Math.floor(level/4));
    for(const sleeper of dozing)sleeper.sleeper.stir=win?-5:(sleeper.sleeper.stir??0)+2;
    log(battle,actor.name+(win?' settles them into a deeper sleep ':' only makes them restless ')+say+'.');
  }
}
