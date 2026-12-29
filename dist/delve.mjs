// A delve: a party picks a difficulty at the tavern, everyone readies up, and one saved floor opens for them all.
import {actorIsUp,log,settleHeights} from './combat.mjs';
import {actorPartyId,isPlayerCharacter} from './parties.mjs';
import {restPet} from './pets.mjs';
import {creatureActor} from './encounters.mjs';
import {isLanternItem,isTorchItem} from './carried-light.mjs';
import {darkvisionRange} from './equipment.mjs';
import {DIFFICULTIES,floorTerrain,generateFloor} from './dungeon-generator.mjs';
import {keep} from './dungeon-rooms-keep.mjs';
import {underdark} from './dungeon-rooms-underdark.mjs';
import {forge} from './dungeon-rooms-forge.mjs';
import {frost} from './dungeon-frost.mjs';
import {crystal} from './dungeon-crystal.mjs';
import {hold} from './dungeon-hold.mjs';
import {putToSleep} from './sleepers.mjs';
import {tell} from './delve-scenes.mjs';
import {addEnvironmentZone} from './custom-spells.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {normalizedMapPoint} from './adventure-projection.mjs';
import {floorMap} from './floor-map.mjs';
import {DRIFTWOOD,delveLevel,delvePartyMembers,delveRoster,hubExpeditionKey,sameDelveRoster} from './hub-expeditions.mjs';
import {delveWon,recordDelveStart} from './delve-result.mjs';
import {chestMarkers,seeded} from './delve-loot.mjs';
import {CROWN_NEEDS,FINALES,bossesOf,finaleBoss,finaleTier,rallyRank,sizeScale,strengthOf} from './delve-finale-data.mjs';
import {delveRecords,delveUnlocked} from './delve-records.mjs';
import {SITES,boonFor,gatherScene} from './delve-sites.mjs';
import {startFinale} from './delve-finale.mjs';
import {monsterLoot} from './delve-objects.mjs';

export const DELVE='Delve';
export const DELVE_FLOORS=3;
export const isDelve=map=>map?.module===DELVE;
export {DIFFICULTIES,delveLevel};
/** Where the board can send you, in the order it offers them. */
/** The last delve is not a place of its own: it goes down through the three it takes to open it. */
const crown={id:'crown',name:'The Hollow Crown',floors:3,stages:CROWN_NEEDS,needs:CROWN_NEEDS};
export const THEMES={keep,underdark,forge,frost,crystal};
export const DESTINATIONS={...THEMES,hold,crown};
/** The floors that belong to one delve only, found again by the name the floor keeps. */
const STOREYS=Object.fromEntries(hold.storeys.map(storey=>[storey.storey,storey]));
/** How many floors a delve in this place goes down. An open one is a single big floor. */
const floorsOf=id=>themeOf(id).floors??DELVE_FLOORS;
/** How deep this saved floor's delve goes. Floors saved before the number was kept still know their place. */
const mapFloors=map=>map.delveFloors??floorsOf(map.delveTheme??map.pixel.theme);
const themeOf=id=>DESTINATIONS[id]??keep;
export {delveWon} from './delve-result.mjs';

/** The living characters of this actor's party: who goes down together. */
export const delveMembers=(battle,actor)=>delvePartyMembers(battle.actors,actorPartyId(actor));

export const delvePlan=(battle,partyId)=>battle.story?.hubExpeditions?.[hubExpeditionKey(DELVE,partyId)]??null;
export const delveState=(battle,partyId)=>battle.story?.delve?.[partyId]??{step:0,ready:[]};

export function delveStayingChoices(battle,actor,{actors=battle.actors,online,shared}={}) {
  const holder=battle.controllers?.[actor.id];
  if (!shared || !holder || !online) return [];
  const partyId=actorPartyId(actor), staying=delveState(battle,partyId).staying ?? [];
  return delvePartyMembers(actors,partyId).filter(member=>{
    const player=battle.controllers?.[member.id];
    return staying.includes(member.id) || Boolean(player && player!==holder && !online.has(player));
  }).map(member=>({id:member.id,name:member.name,staying:staying.includes(member.id)}));
}

/** Who still has to say yes. Characters nobody has claimed come along without a vote. */
export function delveCheck(battle,actor,{actors=battle.actors,focus=DRIFTWOOD,staying:plannedStaying,voting}={}){
  const partyId=actorPartyId(actor),state=delveState(battle,partyId);
  const all=delvePartyMembers(actors,partyId), excluded=[...(plannedStaying ?? state.staying ?? [])];
  const holder=battle.controllers?.[actor.id];
  if(voting)for(const member of all){
    const controller=battle.controllers?.[member.id];
    if(controller && controller!==holder && !voting.has(controller))excluded.push(member.id);
  }
  const staying=all.filter(member=>excluded.includes(member.id)),members=all.filter(member=>!excluded.includes(member.id));
  // A way down out in the country stands only as long as the question about it does.
  const site=state.site&&state.proposal&&Date.now()-state.proposal.at<=CALL_MS?state.site:null;
  const gather=gatherScene(site,DRIFTWOOD);
  const roster=delveRoster({...battle,actors},partyId,focus,excluded);
  const prior=state.roster?.filter(member=>!excluded.includes(member.id));
  const ready=sameDelveRoster(prior,roster)?state.ready.filter(id=>!excluded.includes(id)):[];
  const away=new Set(roster.filter(entry=>entry.scene!==gather).map(entry=>entry.id));
  return {members,staying,roster,ready,away:members.filter(member=>away.has(member.id)),step:state.step,
    theme:themeOf(site?SITES[site].theme:state.theme).id,...(site&&{site})};
}

export function delveWaiting(battle,actor,scope){
  const {members,ready}=delveCheck(battle,actor,scope);
  const claimed=members.filter(member=>battle.controllers?.[member.id]);
  return (claimed.length?claimed:members).filter(member=>!ready.includes(member.id));
}

/** One row per vote, even when one player controls several characters. */
export function delveReadyPeople(battle,{members,ready,away,staying},players=[]){
  const groups=new Map(),names=new Map(players.map(({id,username})=>[id,username]));
  for(const member of members){
    const holder=battle.controllers?.[member.id],key=holder?'player:'+holder:'character:'+member.id;
    if(!groups.has(key))groups.set(key,{holder,characters:[]});
    groups.get(key).characters.push(member);
  }
  const hasClaims=members.some(member=>battle.controllers?.[member.id]);
  const awayIds=new Set(away.map(member=>member.id)),readyIds=new Set(ready);
  return [
    ...[...groups.values()].map(({holder,characters})=>{
      const label=characters.map(member=>member.name).join(', '),name=names.get(holder);
      const state=characters.some(member=>awayIds.has(member.id))?'away':
        characters.every(member=>readyIds.has(member.id))?'ready':!holder&&hasClaims?'along':'waiting';
      return {name:name||label,characters:name?label:null,state};
    }),
    ...staying.map(member=>({name:member.name,state:'staying'})),
  ];
}

function stateFor(battle,partyId){
  battle.story??={visited:[],rescued:false};
  battle.story.delve??={};
  return battle.story.delve[partyId]??={step:0,ready:[]};
}

/** A ready check nobody has answered in this long is dropped. */
const CALL_MS=10*60*1000;
/** Whoever picks a destination or difficulty, or readies first, puts a question to the whole party. */
function call(state,actor){
  state.proposalSeq=(state.proposalSeq??0)+1;
  state.proposal={id:state.proposalSeq,by:actor.name,at:Date.now()};
}

/** A new difficulty asks everyone again. */
export function setDelveStep(battle,actor,step){
  if(!DIFFICULTIES.some(entry=>entry.step===step))throw Error('Choose a difficulty from the board.');
  const state=stateFor(battle,actorPartyId(actor));
  delete state.site;
  Object.assign(state,{step,ready:[]});
  call(state,actor);
}

/** So does a new destination. */
export function setDelveTheme(battle,actor,theme){
  if(!Object.hasOwn(DESTINATIONS,theme))throw Error('Choose a destination from the board.');
  if(!delveUnlocked(battle,actorPartyId(actor),theme))throw Error(DESTINATIONS[theme].name+' is sealed until the Keep, the Underdark and the Forge have each been cleared.');
  const state=stateFor(battle,actorPartyId(actor));
  delete state.site;
  Object.assign(state,{theme,ready:[]});
  call(state,actor);
}

/** Standing at a way down out in the country: asks the party to go in there. */
export function setDelveSite(battle,actor,site){
  if(!Object.hasOwn(SITES,site))throw Error('There is no way down here.');
  const state=stateFor(battle,actorPartyId(actor));
  Object.assign(state,{site,ready:[]});
  call(state,actor);
}

/** Nobody wants to go after all. */
export function cancelDelveCall(battle,actor){
  const state=stateFor(battle,actorPartyId(actor));
  delete state.site;
  Object.assign(state,{ready:[],staying:[],proposal:null});
}

export function setDelveStaying(battle,actor,id,stay,scope) {
  if (!delveStayingChoices(battle,actor,scope).some(member=>member.id===id && member.staying!==stay)) {
    throw Error('Only a disconnected party member can be left behind.');
  }
  const state=stateFor(battle,actorPartyId(actor)),staying=(state.staying ?? []).filter(member=>member!==id);
  if(stay)staying.push(id);
  Object.assign(state,{staying,ready:[]});
  call(state,actor);
}

/**
 * The ready check as every member of the party sees it, or null when nobody has asked: where to,
 * how hard, and who has said yes. `mine` are the characters this player answers for.
 */
export function delveCall(battle,actor,scope){
  const partyId=actorPartyId(actor),state=delveState(battle,partyId),proposal=state.proposal;
  if(!proposal||Date.now()-proposal.at>CALL_MS)return null;
  const check=delveCheck(battle,actor,scope);
  const levels=check.roster.map(entry=>entry.level),holder=battle.controllers?.[actor.id];
  const mine=check.members.filter(member=>battle.controllers?.[member.id]===holder);
  const avg=Math.max(1,Math.round(levels.reduce((sum,level)=>sum+level,0)/(levels.length||1)));
  const at=Math.max(1,avg+check.step);
  return {key:partyId+':'+proposal.id,by:proposal.by,place:SITES[check.site]?.name??themeOf(check.theme).name,step:check.step,
    difficulty:DIFFICULTIES.find(entry=>entry.step===check.step).name,
    level:at,avgLevel:avg,partySize:levels.length,
    partyLabel:levels.length+' level-'+at+' '+(levels.length===1?'character':'characters'),
    people:delveReadyPeople(battle,check,scope?.players),
    ready:mine.length>0&&mine.every(member=>check.ready.includes(member.id)),
    canVote:!check.away.length&&check.members.some(member=>member.id===actor.id)&&!(scope?.shared&&!holder)};
}

/**
 * Ready (or unready) every character this player holds. When nobody is left to wait for, the delve
 * is settled and returned: who goes, how hard, and the seed the floor grows from.
 */
export function setDelveReady(battle,actor,ready,random=Math.random,scope){
  const partyId=actorPartyId(actor),state=stateFor(battle,partyId);
  const check=delveCheck(battle,actor,scope);
  if(check.away.length)throw Error('Gather the whole party '+(check.site?'here':'at Driftwood')+' before readying.');
  if(!check.roster.some(member=>member.id===actor.id))throw Error('Choose a character in this party.');
  const holder=battle.controllers?.[actor.id];
  if(scope?.shared&&!holder)throw Error('Claim a character before readying.');
  const mine=check.members.filter(member=>battle.controllers?.[member.id]===holder).map(member=>member.id);
  state.roster=check.roster;
  state.ready=check.ready.filter(id=>!mine.includes(id));
  if(!ready)return null;
  if(!state.proposal)call(state,actor);
  state.ready.push(...mine);
  if(delveWaiting(battle,actor,scope).length)return null;
  const seed=1+Math.floor(random()*999999);
  const {site}=check,side=Boolean(SITES[site]?.side);
  // A side delve's gift goes to its story delve, and to the board's delve of the same place.
  const boonId=site??Object.keys(SITES).find(id=>!SITES[id].side&&SITES[id].theme===check.theme);
  const boon=side?null:boonFor(battle,boonId);
  const plan={mode:'separate',id:crypto.randomUUID(),partyIds:[partyId],roster:check.roster,step:state.step,theme:check.theme,seed,
    ...(site&&{site}),...(!side&&chooseBosses(battle,partyId,check.theme,seed)),
    // A region's own delve has one master, whoever the board might send.
    ...(!side&&SITES[site]?.boss&&{boss:SITES[site].boss}),...(boon&&{boon}),
    ...(check.staying.length && {staying:check.staying.map(member=>member.id)})};
  (battle.story.hubExpeditions??={})[hubExpeditionKey(DELVE,partyId)]=plan;
  state.ready=[];state.staying=[];state.proposal=null;delete state.site;
  // Lord Henry comes and goes: decided now, seen when the party gets back.
  (battle.story.driftwood??={}).henry=random()<.5;
  return plan;
}

/** What the tavern hands the game to open: the floor itself is grown when the room is made. */
export const delveDeparture=(battle,actor,plan)=>({
  module:DELVE,key:'delve-'+plan.id,title:SITES[plan.site]?.name??themeOf(plan.theme).name,
  plan:{id:plan.id,seed:plan.seed,step:plan.step,theme:themeOf(plan.theme).id,
    ...(plan.site&&{site:plan.site}),...(plan.boon&&{boon:plan.boon}),
    ...(plan.boss&&{boss:plan.boss}),...(plan.returned&&{returned:plan.returned})},levels:plan.roster?.map(entry=>entry.level)??delveMembers(battle,actor).map(delveLevel),
});

/**
 * Who waits at the bottom this time: one the party has not beaten yet, while there are any. On the way down the
 * Hollow Crown, each place sends back the lord that hangs on the wall for it.
 */
function chooseBosses(battle,partyId,place,seed){
  const records=delveRecords(battle,partyId),all=bossesOf(place);
  if(!all.length)return {};
  const fresh=all.filter(boss=>!records?.lords?.[boss.boss]),pool=fresh.length?fresh:all;
  const returned=themeOf(place).stages&&Object.fromEntries(themeOf(place).stages
    .map(stage=>[stage,records?.places?.[stage]?.trophy??bossesOf(stage)[0].id]));
  return {boss:pool[seed%pool.length].id,...(returned&&{returned})};
}

/** The boss this floor's lord room is built for, if it has one by name. */
function bossFor(theme,depth,level,{boss,returned}={}){
  const stage=theme.stages?.[depth-1];
  if(depth===floorsOf(theme.id)){
    const entry=finaleBoss(theme.id,boss);
    return entry?{...finaleTier(theme.id,level,entry.id),boss:entry.boss,under:depth-1}:null;
  }
  // On the way down to the Hollow King, the lords already beaten are sent back.
  if(!stage)return null;
  const entry=finaleBoss(stage,returned?.[stage]);
  return {...finaleTier(stage,level,entry.id),boss:entry.boss+', Returned'};
}

export function delveMap({plan,levels,depth=1,faced=[]}){
  const theme=themeOf(plan.theme),place=theme.storeys?.[depth-1]??(theme.stages?themeOf(theme.stages[depth-1]):theme);
  const seed=depth===1 ? plan.seed : (plan.seed+(depth-1)*982451653)%2147483646;
  // What the party really is, which is what its boss is chosen for: the floor itself is built deeper.
  const level=Math.max(1,Math.round(levels.reduce((a,b)=>a+b,0)/levels.length)+plan.step);
  const strength=strengthOf(level,levels.length);
  const site=SITES[plan.site],side=Boolean(site?.side),floors=site?.floors??floorsOf(theme.id);
  const lord=place.generate||side?null:bossFor(theme,depth,strength,plan);
  // Nobody leads twice in a run, and the boss at the bottom is never met on the way there.
  const last=theme.stages||side?null:finaleTier(theme.id,strength,plan.boss);
  const banned=new Set([...faced,...(last?[last.name,...bossesOf(theme.id).map(boss=>boss.boss)]:[])]);
  const floor=generateFloor({theme:place,seed,levels:levels.map(level=>level+depth-1),step:plan.step,lord,banned});
  if(place.storey)floor.storey=place.storey;
  // Ids carry the plan's own id, so two delves from the same seed never share creatures or fog.
  floor.id+='-'+plan.id.slice(0,8);
  const bottom=depth===floors;
  if(bottom&&!side&&FINALES[theme.id])floor.finale=true;
  const key='delve-'+plan.id+(depth===1?'':'-floor-'+depth);
  const leader=floor.foes.find(foe=>foe.leader);
  const named=site?.name??(theme.stages?theme.name:floor.title);
  return floorMap(floor,{module:DELVE,key,id:key,title:depth===1?named:named+' · Floor '+depth,
    ...(plan.site&&{delveSite:plan.site}),...(plan.boon&&{delveBoon:plan.boon}),
    delveDepth:depth,delveSeed:plan.seed,delveFloors:floors,delveTheme:theme.id,delveLevel:level,delveSize:levels.length,
    delveFaced:[...faced,...(leader?[leader.nickname]:[])],
    ...(plan.boss&&{delveBoss:plan.boss}),...(plan.returned&&{delveReturned:plan.returned})});
}

export function deeperDelveMap(battle,map){
  const depth=(map.delveDepth??1)+1;
  if(depth>mapFloors(map))throw Error('This is the last floor of the delve.');
  const floor=map.pixel,id=battle.story?.delveRun?.id??map.key.replace(/^delve-/,'');
  const levels=battle.actors.filter(actor=>actor.side==='party'&&!actor.removedByHost).map(delveLevel);
  const plan={id,seed:map.delveSeed??floor.seed,step:floor.step,theme:map.delveTheme??floor.theme,boss:map.delveBoss,returned:map.delveReturned,
    site:map.delveSite,boon:map.delveBoon};
  return delveMap({plan,levels,depth,faced:map.delveFaced});
}

export const STAIRS_REST='Half of lost HP and spent spell slots come back on the stairs.';
/**
 * The stairs are a breather, not a night's sleep: half of the HP lost and of the spell slots spent comes
 * back, rounded up, and everything else is carried down as it is. A fallen hero gets up; the dead do not.
 * Call it before the new floor is seeded, so whoever gets up is placed with the rest.
 */
export function stairsRest(battle){
  const back=(current,full)=>current+Math.ceil(Math.max(0,full-current)/2);
  for(const actor of battle.actors){
    if(actor.side!=='party'||actor.dead||actor.removedByHost||actor.hp<=0&&!isPlayerCharacter(actor))continue;
    if(actor.hp<=0){
      Object.assign(actor,{stable:false,successes:0,failures:0,prone:false});
      actor.conditions=(actor.conditions??[]).filter(effect=>effect.name!=='Unconscious');
    }
    actor.hp=back(Math.max(0,actor.hp),actor.maxHp);
    for(const pool of [...Object.values(actor.slots??{}),actor.resources?.pactMagic])
      if(Number.isFinite(pool?.maximum))pool.current=back(pool.current??0,pool.maximum);
    restPet(actor);
  }
  log(battle,'The party catches its breath on the stairs. '+STAIRS_REST.replace(' on the stairs',''));
}

export function canDelveDeeper(battle,map){
  if(!isDelve(map)||!map.pixel||battle.pausedAt||battle.round||battle.movement||battle.classReaction||
      battle.playerInspiration||battle.enemyInspiration||battle.story?.delveRun?.result||battle.lootRolls?.length||
      (map.delveDepth??1)>=mapFloors(map)||!delveWon(battle,map))return false;
  const boss=map.pixel.chests.find(chest=>chest.boss);
  return !boss||Boolean(battle.markers?.find(marker=>marker.id===boss.id)?.looted);
}

let stats=null;
export const monsterStats=()=>stats??=fetch(new URL('./rest-encounters.json',import.meta.url))
  .then(response=>{if(!response.ok)throw Error('The delve’s monsters could not be read.');return response.json();})
  .then(data=>data.monsters)
  .catch(error=>{stats=null;throw error;});

/** A delve's stat block by name: the Monster Manual's, or Fizban's for the crystal dragons it lacks. */
const statsFor=(monsters,name)=>{
  const id=name.toLowerCase(),data=monsters[id+'|mm']??monsters[id+'|ftd'];
  return {source:data?.source??'MM',data};
};
/** Put the monsters, chests and party on a fresh floor. Runs once; the room keeps what it made. */
export async function seedDelve(map,battle,monsters){
  if(battle.sceneReady)return;
  const floor=map.pixel;
  monsters??=await monsterStats();
  const foes=await Promise.all(floor.foes.map(async({id,name,nickname,room,x,z,leader,cr,offGuard},i)=>{
    const actor=await creatureActor({name,...statsFor(monsters,name),nickname,side:'hostile'});
    // Those who share a room wake together. Ids come from the floor, so every player names them alike.
    return Object.assign(actor,{id:floor.id+':'+id,x,y:z,origin:floor.theme+'-room-'+room,sceneKey:map.key,...(leader&&{catchesLedges:true}),...(offGuard&&{offGuard:true}),
      // What it carried, and what can be cut from it once it is dead.
      loot:[...(actor.loot??[]),...monsterLoot(name,{cr,leader,random:seeded(floor.seed*101+i)})]});
  }));
  // A mimic waits inside its chest until somebody opens the lid.
  const lurkers=await Promise.all(floor.chests.map(chest=>chest.mimic&&monsters['mimic|mm']?
    creatureActor({name:'Mimic',source:'MM',side:'hostile',data:monsters['mimic|mm']}).then(actor=>Object.assign(actor,{id:floor.id+':mimic-'+chest.id,sceneKey:map.key})):null));
  if(battle.sceneReady)return;
  // Bands that are met on the road wait off the board until the party walks into them.
  const waiting=await Promise.all((floor.road??[]).map((stop,index)=>Promise.all((stop.foes??[]).map(async({id,name,nickname,cr},i)=>{
    const actor=await creatureActor({name,...statsFor(monsters,name),nickname,side:'hostile'});
    return Object.assign(actor,{id:floor.id+':'+id,origin:floor.theme+'-road-'+index,sceneKey:map.key,
      loot:[...(actor.loot??[]),...monsterLoot(name,{cr,random:seeded(floor.seed*103+index*11+i)})]});
  }))));
  if(battle.sceneReady)return;
  // The lord: marked for the run's record, and a named boss fitted to the size of the party facing it.
  const theme=themeOf(map.delveTheme??floor.theme),depth=map.delveDepth??1;
  const size=map.delveSize??battle.actors.filter(actor=>actor.side==='party').length;
  const strength=strengthOf(map.delveLevel??1,size);
  const boss=floor.generate?null:bossFor(theme,depth,strength,{boss:map.delveBoss,returned:map.delveReturned});
  floor.foes.forEach((foe,i)=>{
    if(!foe.leader)return;
    Object.assign(foes[i],{delveLord:true,...(floor.finale&&{delveFinale:true})});
    if(boss&&foe.name===boss.name){
      fitBoss(foes[i],boss,size);
      // What the side delves took from it.
      if(floor.finale&&map.delveBoon?.weaken)foes[i].maxHp=foes[i].hp=Math.max(1,Math.round(foes[i].maxHp*(1-map.delveBoon.weaken)));
    }
  });
  // Its help is made now, so every player has the same creatures, and waits until the fight turns.
  const place=floor.finale?theme.id:null,named=place?finaleBoss(place,map.delveBoss):null;
  const lair=floor.foes.find(foe=>foe.leader);
  const muster=(count,pick,id,title,extra)=>Promise.all(Array.from({length:count},async(_,i)=>{
    const name=pick(i);
    const actor=await creatureActor({name,...statsFor(monsters,name),nickname:title(name,i),side:'hostile'});
    return Object.assign(actor,{id:floor.id+':'+id+'-'+i,origin:floor.theme+'-room-'+lair?.room,sceneKey:map.key,...extra,
      loot:[...(actor.loot??[]),...monsterLoot(name,{cr:actor.cr,random:seeded(floor.seed*107+i)})]});
  }));
  const adds=place&&(named??FINALES[place])?.adds?.[rallyRank(strength)];
  const pool=adds?await muster(strength<=2?1:Math.max(1,Math.ceil(size/2)),i=>adds[i%adds.length],'rally',(name,i)=>'Risen '+name+' '+(i+1)):[];
  const spawn=named?.spawn?.[rallyRank(strength)];
  const brood=spawn?await muster(8,()=>spawn,'brood',(name,i)=>'Hatchling '+(i+1),{delveBrood:true}):[];
  if(battle.sceneReady)return;
  floor.foes.forEach((foe,i)=>{if(foe.asleep)putToSleep(battle,foes[i]);});
  battle.actors=[...battle.actors.filter(actor=>actor.side==='party'),...foes];
  battle.actors.filter(actor=>actor.side==='party'&&actorIsUp(actor)).forEach((actor,i)=>{
    const spot=floor.start[i];
    // Whatever height they carried from the last floor stays behind with it.
    if(spot){for(const key of ['altitudeFt','absoluteAltitudeFt','onDeck'])delete actor[key];Object.assign(actor,{x:spot[0],y:spot[1],sceneKey:map.key});}
  });
  Object.assign(battle,{
    terrain:floorTerrain(floor),
    markers:chestMarkers(floor,battle.actors.filter(actor=>actor.side==='party')).map((marker,i)=>lurkers[i]?{...marker,mimic:lurkers[i]}:marker),
    features:[],worldLootVersion:1,wallData:structuredClone(map.wallData),wallRevision:1,sceneReady:true,fogEnabled:true,fogDefaultApplied:true,
  });
  if(floor.road)battle.delveRoad={seen:[],since:0,next:0,pool:Object.fromEntries(waiting.map((band,i)=>[i,band]).filter(([,band])=>band.length))};
  hazards(battle,map);
  darkness(battle,map);
  settleHeights(battle);
  const {history,landmark}=STOREYS[floor.storey]??themeOf(floor.theme);
  // Who built the place, what to steer by, and word of who waits at the bottom: one card, not three.
  // A one-floor side delve has its own way in, and none of the lord below to warn of.
  const entry=SITES[map.delveSite]?.side?SITES[map.delveSite].enter:null;
  const omen=entry?null:finaleBoss(theme.id,map.delveBoss)?.omens?.[floor.finale?2:depth-1];
  // The history is told on the way in. Below that only the warning is new (the open Reach has none to give).
  const arrived=entry?[entry]:omen&&depth>1||omen&&floor.finale?[omen]:[history,floor.landmark?landmark.line:'',omen];
  if(history)tell(battle,map.title??floor.title,arrived.filter(Boolean).join(' '));
  const boon=map.delveBoon;
  if(boon&&depth===1){
    if(boon.temp)for(const hero of battle.actors.filter(actor=>actor.side==='party'&&actorIsUp(actor)))hero.tempHp=Math.max(hero.tempHp??0,3+delveLevel(hero));
    for(const line of boon.lines)log(battle,line);
  }
  if(pool.length){
    battle.delveFinale={floor:floor.id,place,boss:named?.id,strength,size,pool,brood,...(boon?.fewer&&{fewer:boon.fewer})};
    startFinale(battle,map);
  }else delete battle.delveFinale;
  recordDelveStart(battle,map.key.replace(/^delve-/,''));
}

/** A stat block made to stand as this party's boss. */
function fitBoss(actor,boss,size){
  const scale=(boss.hp??1)*sizeScale(size);
  actor.maxHp=actor.hp=Math.max(1,Math.round(actor.maxHp*scale));
  if(boss.ac)actor.ac=boss.ac;
  // A young party has no magic weapons yet: its ghost can be struck with plain ones.
  if(boss.solid)actor.resist=(actor.resist??[]).filter(entry=>typeof entry==='string');
  if(boss.breath)for(const action of actor.rechargeActions??[])
    if(action.damage)action.damage=boss.breath;
}

// What grows down there gives off its own light; everything else is black.
const GLOWS={glowcap:{bright:10,dim:20},crystals:{bright:10,dim:20}},SEAM={bright:5,dim:15};

/**
 * The Underdark has no daylight: darkvision, a torch or a lit patch of fungus is all there is to see by.
 * Elsewhere a few rooms are kept black, with braziers waiting to be lit.
 */
function darkness(battle,map){
  const floor=map.pixel,under=floor.theme==='underdark',gloom=floor.gloom??[];
  if(!under&&!gloom.length)return;
  const at=({x,z},glow)=>({point:normalizedMapPoint(map,x+.5,z+.5),...glow});
  battle.wallData.sceneLighting=under?{mode:'authored',ambient:'dark',regions:{},sources:[
    ...floor.props.filter(prop=>GLOWS[prop.kind]).map(prop=>at(prop,GLOWS[prop.kind])),
    ...floor.sconces.map(seam=>at(seam,SEAM)),
  // A room keeps at most 32 standing lights; the fungus and crystals come first.
  ].slice(0,32)}:{mode:'authored',ambient:'bright',regions:Object.fromEntries(gloom.map(room=>['room-'+room,'dark'])),sources:[]};
  // Nobody is sent down blind: a hero who needs light and has none is handed torches.
  for(const actor of battle.actors.filter(actor=>actor.side==='party'&&actorIsUp(actor))){
    if(darkvisionRange(actor)>0||actor.items?.some(item=>isTorchItem(item)||isLanternItem(item)))continue;
    (actor.items??=[]).push({name:'Torch',reference:'phb|torch',quantity:3,weight:1,valueCp:1});
    actor.rewardsRevision=(actor.rewardsRevision??0)+1;
    // At a door out in the country there is no landlady to hand them over.
    log(battle,(map.delveSite?actor.name+' digs three torches out of the party’s packs. ':'Mme Roseanne presses three torches into '+actor.name+'’s hands. ')+(under?'It is black down there.':'Some rooms down there are kept dark.'));
  }
}

/** What each theme's hazard squares do to whoever steps on them, friend or foe. */
const HAZARDS={
  spores:{name:'Spore puffballs',save:'con',type:'poison',condition:'Poisoned',tint:'#8fd06a55'},
  vent:{name:'Fire vents',save:'dex',type:'fire',tint:'#ff7a2a55'},
};

/** One zone for each room that has any hazard squares. */
function hazards(battle,map){
  const floor=map.pixel,dice=Math.max(1,...floor.chests.map(chest=>chest.level))>=5?'2d6':'1d6';
  for(const [kind,{name,save,type,condition,tint}] of Object.entries(HAZARDS)){
    const rooms=new Map();
    for(const prop of floor.props)if(prop.kind===kind)(rooms.get(prop.room)??rooms.set(prop.room,[]).get(prop.room)).push(prop.x+':'+prop.z);
    for(const [room,cells] of rooms){
      const [x,y]=cells[0].split(':').map(Number);
      const rule=environmentRule(floor.id+'-'+kind+'-'+room,name,[
        {kind:'damage',trigger:'enter',save,onSave:'none',damage:[{formula:dice,type}],...(condition&&{condition,conditionDuration:6})}]);
      const zone=addEnvironmentZone(battle,map,normalizedMapPoint(map,x+.5,y+.5),rule,12,{duration:31536000,tint},{cells});
      zone.environment.fixedCells=true;
    }
  }
}
