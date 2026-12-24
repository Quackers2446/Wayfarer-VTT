// A delve: a party picks a difficulty at the tavern, everyone readies up, and one saved floor opens for them all.
import {actorIsUp,log,settleHeights} from './combat.mjs';
import {actorPartyId} from './parties.mjs';
import {creatureActor} from './encounters.mjs';
import {isLanternItem,isTorchItem} from './carried-light.mjs';
import {darkvisionRange} from './equipment.mjs';
import {DIFFICULTIES,floorTerrain,generateFloor} from './dungeon-generator.mjs';
import {keep} from './dungeon-rooms-keep.mjs';
import {underdark} from './dungeon-rooms-underdark.mjs';
import {forge} from './dungeon-rooms-forge.mjs';
import {frost} from './dungeon-frost.mjs';
import {putToSleep} from './sleepers.mjs';
import {tell} from './delve-scenes.mjs';
import {addEnvironmentZone} from './custom-spells.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {normalizedMapPoint} from './adventure-projection.mjs';
import {floorMap} from './floor-map.mjs';
import {DRIFTWOOD,delveLevel,delvePartyMembers,delveRoster,hubExpeditionKey,sameDelveRoster} from './hub-expeditions.mjs';
import {delveWon,recordDelveStart} from './delve-result.mjs';
import {chestMarkers,seeded} from './delve-loot.mjs';
import {monsterLoot} from './delve-objects.mjs';

export const DELVE='Delve';
export const DELVE_FLOORS=3;
export const isDelve=map=>map?.module===DELVE;
export {DIFFICULTIES,delveLevel};
/** Where the board can send you, in the order it offers them. */
export const THEMES={keep,underdark,forge,frost};
/** How many floors a delve in this place goes down. An open one is a single big floor. */
const floorsOf=id=>themeOf(id).floors??DELVE_FLOORS;
const themeOf=id=>THEMES[id]??keep;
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
  const roster=delveRoster({...battle,actors},partyId,focus,excluded);
  const prior=state.roster?.filter(member=>!excluded.includes(member.id));
  const ready=sameDelveRoster(prior,roster)?state.ready.filter(id=>!excluded.includes(id)):[];
  const away=new Set(roster.filter(entry=>entry.scene!==DRIFTWOOD).map(entry=>entry.id));
  return {members,staying,roster,ready,away:members.filter(member=>away.has(member.id)),step:state.step,theme:themeOf(state.theme).id};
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
  Object.assign(state,{step,ready:[]});
  call(state,actor);
}

/** So does a new destination. */
export function setDelveTheme(battle,actor,theme){
  if(!Object.hasOwn(THEMES,theme))throw Error('Choose a destination from the board.');
  const state=stateFor(battle,actorPartyId(actor));
  Object.assign(state,{theme,ready:[]});
  call(state,actor);
}

/** Nobody wants to go after all. */
export function cancelDelveCall(battle,actor){
  Object.assign(stateFor(battle,actorPartyId(actor)),{ready:[],staying:[],proposal:null});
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
  return {key:partyId+':'+proposal.id,by:proposal.by,place:themeOf(check.theme).name,step:check.step,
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
  if(check.away.length)throw Error('Gather the whole party at Driftwood before readying.');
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
  const plan={mode:'separate',id:crypto.randomUUID(),partyIds:[partyId],roster:check.roster,step:state.step,theme:check.theme,seed:1+Math.floor(random()*999999),
    ...(check.staying.length && {staying:check.staying.map(member=>member.id)})};
  (battle.story.hubExpeditions??={})[hubExpeditionKey(DELVE,partyId)]=plan;
  state.ready=[];state.staying=[];state.proposal=null;
  // Lord Henry comes and goes: decided now, seen when the party gets back.
  (battle.story.driftwood??={}).henry=random()<.5;
  return plan;
}

/** What the tavern hands the game to open: the floor itself is grown when the room is made. */
export const delveDeparture=(battle,actor,plan)=>({
  module:DELVE,key:'delve-'+plan.id,title:themeOf(plan.theme).name,
  plan:{id:plan.id,seed:plan.seed,step:plan.step,theme:themeOf(plan.theme).id},levels:plan.roster?.map(entry=>entry.level)??delveMembers(battle,actor).map(delveLevel),
});

export function delveMap({plan,levels,depth=1}){
  const seed=depth===1 ? plan.seed : (plan.seed+(depth-1)*982451653)%2147483646;
  const floor=generateFloor({theme:themeOf(plan.theme),seed,levels:levels.map(level=>level+depth-1),step:plan.step});
  // Ids carry the plan's own id, so two delves from the same seed never share creatures or fog.
  floor.id+='-'+plan.id.slice(0,8);
  const key='delve-'+plan.id+(depth===1?'':'-floor-'+depth);
  return floorMap(floor,{module:DELVE,key,id:key,title:depth===1?floor.title:floor.title+' · Floor '+depth,
    delveDepth:depth,delveSeed:plan.seed});
}

export function deeperDelveMap(battle,map){
  const depth=(map.delveDepth??1)+1;
  if(depth>floorsOf(map.pixel.theme))throw Error('This is the last floor of the delve.');
  const floor=map.pixel,id=battle.story?.delveRun?.id??map.key.replace(/^delve-/,'');
  const levels=battle.actors.filter(actor=>actor.side==='party'&&!actor.removedByHost).map(delveLevel);
  return delveMap({plan:{id,seed:map.delveSeed??floor.seed,step:floor.step,theme:floor.theme},levels,depth});
}

export function canDelveDeeper(battle,map){
  if(!isDelve(map)||!map.pixel||battle.pausedAt||battle.round||battle.movement||battle.classReaction||
      battle.playerInspiration||battle.enemyInspiration||battle.story?.delveRun?.result||battle.lootRolls?.length||
      (map.delveDepth??1)>=floorsOf(map.pixel.theme)||!delveWon(battle,map))return false;
  const boss=map.pixel.chests.find(chest=>chest.boss);
  return !boss||Boolean(battle.markers?.find(marker=>marker.id===boss.id)?.looted);
}

let stats=null;
const monsterStats=()=>stats??=fetch(new URL('./rest-encounters.json',import.meta.url))
  .then(response=>{if(!response.ok)throw Error('The delve’s monsters could not be read.');return response.json();})
  .then(data=>data.monsters)
  .catch(error=>{stats=null;throw error;});

/** Put the monsters, chests and party on a fresh floor. Runs once; the room keeps what it made. */
export async function seedDelve(map,battle,monsters){
  if(battle.sceneReady)return;
  const floor=map.pixel;
  monsters??=await monsterStats();
  const foes=await Promise.all(floor.foes.map(async({id,name,nickname,room,x,z,leader,cr,offGuard},i)=>{
    const actor=await creatureActor({name,source:'MM',nickname,side:'hostile',data:monsters[name.toLowerCase()+'|mm']});
    // Those who share a room wake together. Ids come from the floor, so every player names them alike.
    return Object.assign(actor,{id:floor.id+':'+id,x,y:z,origin:floor.theme+'-room-'+room,sceneKey:map.key,...(leader&&{catchesLedges:true}),...(offGuard&&{offGuard:true}),
      // What it carried, and what can be cut from it once it is dead.
      loot:[...(actor.loot??[]),...monsterLoot(name,{cr,leader,random:seeded(floor.seed*101+i)})]});
  }));
  // A mimic waits inside its chest until somebody opens the lid.
  const lurkers=await Promise.all(floor.chests.map(chest=>chest.mimic&&monsters['mimic|mm']?
    creatureActor({name:'Mimic',source:'MM',side:'hostile',data:monsters['mimic|mm']}).then(actor=>Object.assign(actor,{id:floor.id+':mimic-'+chest.id,sceneKey:map.key})):null));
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
  hazards(battle,map);
  darkness(battle,map);
  settleHeights(battle);
  // Who built the place, who has it now, and the thing to steer by.
  const {history,landmark}=themeOf(floor.theme);
  if(history)tell(battle,floor.title,history+(floor.landmark?' '+landmark.line:''));
  recordDelveStart(battle,map.key.replace(/^delve-/,''));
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
    log(battle,'Mme Roseanne presses three torches into '+actor.name+'’s hands. '+(under?'It is black down there.':'Some rooms down there are kept dark.'));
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
