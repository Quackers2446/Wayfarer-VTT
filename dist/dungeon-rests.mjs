import {restParty,shortRestsLeft} from './class-actions.mjs';
import {advanceTime,d20,rollDice,log,actorIsUp,occupies,canStand,placeToken,startInitiative,distanceFt,lineClear} from './combat.mjs';
import {withActionEvent,recordAction} from './action-events.mjs';
import {creatureActor,regionAt,cellCenter} from './encounters.mjs';
import {cragmawPatrol} from './adventure-library/lmop/cragmaw-hideout.mjs';
import {dungeonLevelWanderers} from './adventure-library/wdmm/dungeon-level.mjs';
import {adventureScene} from './adventure-library/index.mjs';
import {actorPartyId} from './parties.mjs';
import {campKey,campMembers,canWatch,interruptedCamp,restDuration,sceneRestStatus,setCampRations} from './rest-manager.mjs';
import {delvePatrol,delveRestPolicy} from './delve-rest-encounters.mjs';
import {insideShelter,waitingCamp} from './camp-shelter.mjs';
import {actorCells} from './actor-space.mjs';
let database,promise;
const activeRests=new WeakSet();
const authoredTables=new Map([cragmawPatrol,dungeonLevelWanderers].map(table=>[table.id,table]));
export function loadRestEncounters(){return promise??=fetch(new URL('./rest-encounters.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Dungeon encounter tables could not be loaded.');return r.json();}).then(value=>database=value).catch(error=>{promise=null;throw error;});}
export function restTableChoices(map){
 if(sceneRestStatus({},map,null).safe)return {policies:[],selection:null};
 if(!database)return {loading:true,policies:[],selection:null};
 const delve=delveRestPolicy(map);
 if(delve)return {policies:[delve],selection:delve.id};
 const authored=adventureScene(map)?.restEncounter;
 const authoredTable=authored && (database.policies[authored] ?? authoredTables.get(authored));
 if(authoredTable)return {policies:[authoredTable],selection:authored};
 const record=database.maps[map.module.toLowerCase()+'|'+map.id]??database.maps[map.module.toLowerCase()+'|'+map.asset]??{policies:[],selection:null};
 return {...record,policies:record.policies.map(id=>database.policies[id]).filter(Boolean)};
}
export function restPolicy(map,battle){const choices=restTableChoices(map),selected=battle.rest?.tableChoices?.[map.key];return choices.policies.find(p=>p.id===selected)??choices.policies.find(p=>p.id===choices.selection);}
export function restBlocked(battle,long=false,{map,leader,site=map&&sceneRestStatus(battle,map,leader)}={}){
 const heroes=map && leader ? campMembers(battle,map,leader) : battle.actors.filter(a=>a.side==='party');
 if(battle.round||battle.movement||battle.classReaction||battle.playerInspiration) return 'You can only rest out of combat.';
 if(site?.blocked) return site.blocked;
 if(!heroes.some(canWatch)) return 'A conscious party member is required to rest.';
 const camp=map&&interruptedCamp(battle,map,leader);
 const duration=restDuration(long)-(camp?.atCamp && camp.long===long?camp.progress:0);
 if(site?.shelter && site.shelter.expires-(battle.elapsed??0)<duration) return 'Tiny Hut will expire before this rest finishes.';
 if(long && map?.module==='Delve' && !site?.shelter) return 'Take a long rest at Driftwood or gather inside a fresh Tiny Hut.';
 const waiting=map && waitingCamp(battle,map,leader);
 if(!site?.shelter && waiting && insideShelter(waiting.ambush,leader)) return 'Leaving camp may be dangerous. Check the area before resting again.';
 if(!long&&!shortRestsLeft(battle,leader&&actorPartyId(leader))) return 'Both short rests are spent. Take a long rest first.';
 return '';
}
const plain=text=>String(text).replace(/\{@\w+ ([^}]+)\}/g,(_,body)=>body.split('|')[2]||body.split('|')[0]);
export function restRiskSummary(policy,{shelter=false}={}){if(!policy)return 'No applicable random-encounter table for this map.';if(policy.delve)return shelter?'Each check has a 1 in 6 chance of activity outside the hut.':'An exposed short rest has a 1 in 6 chance of a floor event. A watch can spot or avoid a patrol.';const gate=policy.chance?`${policy.chance.max-policy.chance.min+1} in ${policy.chance.faces}${policy.chance.authored?'':' (Wayfarer default)'}`:'source table includes no-encounter results';return `${policy.caption}: checks every ${policy.intervalHours<1?policy.intervalHours*60+' minutes':policy.intervalHours+' hours'}${policy.authoredInterval?'':' (Wayfarer default)'}; ${gate}. ${shelter?'Creatures may wait outside the shelter.':'A triggered encounter interrupts recovery.'}`;}
function applies(policy,map,leader){if(!policy)return false;const region=regionAt(map,...cellCenter(map,leader));if(policy.areaIds&&!policy.areaIds.includes(region?.id))return false;if(policy.minArea){const n=/^(?:area\s*)?(\d+)/i.exec(region?.entry?.name??'')?.[1];if(!n||Number(n)<policy.minArea)return false;}return true;}
export function restTiming(battle,map,leader,long,{site=sceneRestStatus(battle,map,leader),policy=site.safe?null:restPolicy(map,battle)}={}) {
 const camp=interruptedCamp(battle,map,leader);
 const resuming=camp?.atCamp && camp.long===long;
 const rested=resuming?camp.progress:0;
 const duration=restDuration(long)-rested;
 const eligible=Boolean(leader && occupies(leader) && applies(policy,map,leader));
 if(policy?.delve){
  const checks=eligible && duration>0 ? long?Math.ceil(duration/14400):Number(!resuming) : 0;
  return {resuming,rested,duration,eligible,checks};
 }
 const interval=policy?.intervalHours*3600;
 const clockKey=policy && campKey(map,leader)+':'+policy.id;
 const progress=policy?(battle.rest?.encounterProgress?.[clockKey] ?? (site.policy==='legacy'?battle.rest?.encounterProgress?.[policy.id]:0) ?? 0):0;
 const checks=eligible&&duration>0?Math.floor((progress+duration)/interval):0;
 return {resuming,rested,duration,interval,clockKey,progress,eligible,checks};
}
function placeEncounter(battle,map,leader,actors,shelter){
 const origin=shelter?.square??leader;
 const candidates=[];for(let y=Math.max(0,origin.y-12);y<Math.min(map.rows,origin.y+13);y++)for(let x=Math.max(0,origin.x-12);x<Math.min(map.cols,origin.x+13);x++){const dist=distanceFt(origin,{x,y});if(dist>=10&&dist<=60)candidates.push({x,y,dist});}
 candidates.sort((a,b)=>a.dist-b.dist||a.y-b.y||a.x-b.x);
 const occupied={...battle,actors:[...battle.actors]};
 for(const actor of actors){
  const cell=candidates.find(c=>canStand(occupied,actor,c.x,c.y,map) &&
    (!shelter||actorCells({...actor,...c}).every(({x,y})=>!shelter.cells.includes(x+':'+y))) &&
    lineClear(battle,origin,c,map,{ignoreShelter:Boolean(shelter)}));
  if(!cell)return false;
  placeToken(occupied,actor,cell.x,cell.y,map);
  actor.sceneKey=map.key;
  if(Number.isFinite(leader.mapFloor))actor.mapFloor=leader.mapFloor;
  actor.origin='rest:'+map.key;
  occupied.actors.push(actor);
 }
 battle.actors.push(...actors);
 return true;
}
export async function takeDungeonRest(battle,map,long=false,{leaderId,watchId,spendRation=false,confirmed=false,random=Math.random,loadMonster}={}){
 if(activeRests.has(battle))throw Error('A rest is already being resolved.');
 activeRests.add(battle);
 try{return await resolveDungeonRest(battle,map,long,{leaderId,watchId,spendRation,confirmed,random,loadMonster});}
 finally{activeRests.delete(battle);}
}
async function resolveDungeonRest(battle,map,long,{leaderId,watchId,spendRation,confirmed,random,loadMonster}){
 const draft=structuredClone(battle);
 const leader=draft.actors.find(a=>(leaderId==null||a.id===leaderId)&&a.side==='party'&&canWatch(a)&&occupies(a)&&(a.sceneKey??map.key)===map.key);
 if(!leader)throw Error('Place a conscious party member on this map before resting.');
 const site=sceneRestStatus(draft,map,leader),key=campKey(map,leader),partyId=actorPartyId(leader);
 const blocked=restBlocked(draft,long,{map,leader,site});
 if(blocked)throw Error(blocked);
 const shelter=site.shelter;
 if(site.policy==='securedRequired'&&!site.safe&&!shelter&&!confirmed)throw Error('Confirm the unsecured rest before camping.');
 if(!site.safe)await loadRestEncounters();
 const choices=restTableChoices(map),policy=site.safe?null:restPolicy(map,draft);
 if(!site.safe&&choices.policies.length&&!policy)throw Error('Choose the applicable random-encounter table in the Rest panel first.');
 if(site.policy==='securedRequired'&&!site.safe&&!policy)throw Error('This unsecured area needs an authored wandering encounter table before the party can camp here.');
 const party=campMembers(draft,map,leader),watch=party.find(actor=>actor.id===watchId),priorAmbush=waitingCamp(draft,map,leader);
 if(watchId&&!canWatch(watch))throw Error('Choose a conscious party member at camp to keep watch.');
 const {resuming,rested,duration,interval,clockKey,progress,eligible,checks}=restTiming(draft,map,leader,long,{site,policy});
 let elapsed=duration,encounter=null,rolled=[],rolledChecks=0,watchSpotted=null;
 withActionEvent(draft,leader,{action:(long?'Long':'Short')+' rest · encounter checks',kind:'rest'},()=>{
  log(draft,resuming?'The party resumes its interrupted rest.':'The party attempts a '+(long?'long':'short')+' rest.');
  if(spendRation)setCampRations(draft,leader);
  if(watch)log(draft,watch.name+' keeps watch.');

  for(let index=0;index<checks;index++){
   rolledChecks++;
   const at=policy.delve?Math.min(duration,long?14400*(index+1):1800):interval-progress+index*interval;
   if(policy.chance){const gate=rollDice('1d'+policy.chance.faces,{random,label:'Rest encounter check '+(index+1)});log(draft,`Rest check ${index+1}/${checks}: ${gate.total} on d${policy.chance.faces}.`);if(gate.total<policy.chance.min||gate.total>policy.chance.max)continue;}
   const roll=rollDice(policy.dice??'1d'+policy.faces,{random,label:policy.caption});
   const row=policy.rows.find(row=>roll.total>=row.min&&roll.total<=row.max);
   if(!row)throw Error('The source encounter table has an uncovered roll.');
   if(!shelter)log(draft,policy.caption+' · '+roll.total+' — '+plain(row.text));
   if(row.none || row.passes || shelter && (row.hazard || row.neutral || encounter || priorAmbush))continue;
   const refs=row.groups?delvePatrol(map,party,row):row.creatures;
   if(row.groups && !refs.length){if(!shelter)log(draft,'The creatures pass without approaching camp.');continue;}
   if(shelter&&!refs?.length)continue;
   watchSpotted=null;
   if(watch){
    const dc=policy.watchDC??12;
    const result=d20(watch.skillBonuses?.Perception??watch.skillBonuses?.perception??watch.ability?.wis??0,{random,label:watch.name+' · watch (Perception)'});
    watchSpotted=result.total>=dc;
    if(!shelter||watchSpotted)log(draft,watch.name+' rolls '+result.total+' vs DC '+dc+' on watch and '+(watchSpotted?'spots the approaching encounter.':'misses the approaching encounter.'));
   }
   if(!shelter && watchSpotted && row.avoidOnWatch){log(draft,'The party stays quiet and lets the patrol pass.');continue;}
   encounter=row;
   if(!shelter)elapsed=at;
   rolled=(refs??[]).map(ref=>({...ref,count:rollDice(ref.count,{random,label:ref.name+' encounter count',capture:!shelter||watchSpotted===true}).total}));
   if(rolled.some(r=>!Number.isInteger(r.count)||r.count<0)||rolled.reduce((sum,r)=>sum+r.count,0)>40)throw Error('This encounter is too large for the current map. No rest was spent.');
   if(shelter&&!rolled.some(ref=>ref.count>0))encounter=null;
   if(!shelter)break;
  }
 });
 const actors=[];
 if(encounter)for(const ref of rolled){
  if(!ref.count)continue;
  const data=database.monsters[ref.name.toLowerCase()+'|'+ref.source.toLowerCase()];
  const model=loadMonster?await loadMonster(ref):await creatureActor({...ref,data,side:encounter.neutral?'neutral':'hostile'});
  for(let n=0;n<ref.count;n++)actors.push({...structuredClone(model),id:crypto.randomUUID(),name:ref.displayName ?? (ref.count>1?model.name+' '+(n+1):model.name)});
 }
 if(actors.length && !placeEncounter(draft,map,leader,actors,shelter)){
  if(!policy.delve && !shelter)throw Error('There is not enough clear space near the party for this encounter. No rest was spent.');
  actors.length=0;
  encounter=null;
  elapsed=duration;
 }
 draft.rest??={};draft.rest.encounterProgress??={};draft.rest.camps??={};
 if(eligible && clockKey){
  draft.rest.encounterProgress[clockKey]=(progress+elapsed)%interval;
  if(site.policy==='legacy') draft.rest.encounterProgress[policy.id]=draft.rest.encounterProgress[clockKey];
 }
 advanceTime(draft,elapsed);
 const hostile=actors.filter(a=>a.side==='hostile');
 const waiting=Boolean(shelter && hostile.length);
 if(waiting){
  (draft.rest.ambushes??={})[key]={foes:hostile.map(a=>a.id),cells:shelter.cells,shelter:{altitude:shelter.shelter.altitude}};
  if(watchSpotted){
   log(draft,watch.name+' spots creatures waiting outside Tiny Hut.');
   recordAction(draft,leader,{action:'Creatures outside camp',kind:'rest',messages:[draft.log.at(-1)]});
  }
 }
 const interrupted=Boolean(encounter&&!shelter);
 if(interrupted){
  if(site.policy!=='legacy')draft.rest.camps[key]={long,progress:rested+elapsed,x:leader.x,y:leader.y};
  draft.rest.lastEncounter={table:policy.id,description:plain(encounter.text),at:draft.elapsed,watch:watch?.id,watchSpotted};
  log(draft,'Rest interrupted after '+Math.round(elapsed/60)+' minutes. No healing or rest resources were restored.');
  recordAction(draft,leader,{action:'Rest interrupted',kind:'rest',messages:[plain(encounter.text),'No healing or rest resources were restored.']});
  if(hostile.length){
   const participants=new Set([...party,...hostile].map(a=>a.id));
   startInitiative(draft,random,participants,map);
  }
 }else{
  delete draft.rest.camps[key];
  restParty(draft,long,{advance:false,partyId,sceneKey:map.key,random,scoped:true});
  for(const member of party){
   if(!canWatch(member))continue;
   member.campRecovery={sceneKey:map.key,partyId,at:draft.elapsed};
  }
 }
 Object.assign(battle,draft);
 return {completed:!interrupted,checks:rolledChecks,plannedChecks:checks,elapsed,encounter,watchSpotted,waitingSpotted:waiting&&watchSpotted===true,spawned:actors.map(a=>a.id)};
}
