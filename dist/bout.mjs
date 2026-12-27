// A bout: two sides out of the room's own characters, on a fresh arena. The room is set aside whole while
// it is fought and put back exactly afterwards, so nothing spent, broken or lost in the arena stays so.
// Only the win or loss goes home, in each fighter's Field Journal.
import {BOUT,isBout} from './bout-arena.mjs';
import {canStand,endWildShape,log,startInitiative} from './combat.mjs';
import {restParty} from './class-actions.mjs';
import {commitRoomState,roomBattle} from './room-state.mjs';
import {isPlayerCharacter,MAX_PARTY_SIZE} from './parties.mjs';
import {floorTerrain} from './dungeon-generator.mjs';
import {ensureElevationDefaults} from './elevation.mjs';
import {addEnvironmentZone} from './custom-spells.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {normalizedMapPoint} from './adventure-projection.mjs';
import {noteBet,noteBout} from './journal.mjs';
import {coinsFromCopper,coinValueText,copperBalance,creditCoins,spendCopper} from './coin-purse.mjs';
import {syncRewardSheets} from './world-interactions.mjs';

export {BOUT,isBout};
export const SIDE_NAMES={1:'Blue side',2:'Red side'};
/** How long a challenge waits for everyone to answer. */
export const CALL_MS=3*60*1000;

// ---------- the bet ----------
/** Whose purses a side bets from: the characters someone holds, or every one in a room where no seats are held. */
function backers(battle,sides,side){
  const seats=battle.controllers??{},shared=Object.keys(seats).length>0;
  return battle.actors.filter(actor=>sides[actor.id]===side&&(!shared||seats[actor.id]));
}
/** The most a side can bet, in whole gold pieces. */
export const boutPurse=(battle,sides,side)=>Math.floor(backers(battle,sides,side).reduce((sum,actor)=>sum+copperBalance(actor.currency),0)/100);
/** {1, 2}: the gold each side puts up. */
const bets=stakes=>({1:stakes?.[1]??0,2:stakes?.[2]??0});

/** The loser's bet goes to the winners, shared as evenly as the purses allow. Returns the copper moved. */
function payBet(battle,saved,winner){
  const loser=3-winner,owed=winner?(saved.stakes?.[loser]??0)*100:0;
  if(!owed)return 0;
  const named=ids=>battle.actors.filter(actor=>ids.includes(actor.id));
  // The poorest first, so whatever they cannot cover falls to the others.
  const payers=named(saved.backers[loser]).sort((a,b)=>copperBalance(a.currency)-copperBalance(b.currency));
  const winners=named(saved.backers[winner].length?saved.backers[winner]:Object.keys(saved.sides).filter(id=>saved.sides[id]===winner));
  if(!winners.length)return 0;
  let left=owed;
  payers.forEach((actor,index)=>{
    const paid=Math.min(copperBalance(actor.currency),Math.ceil(left/(payers.length-index)));
    if(!paid)return;
    actor.currency=spendCopper(actor.currency,paid);
    noteBet(actor,-paid);left-=paid;
  });
  const pot=owed-left;
  winners.forEach((actor,index)=>{
    const share=Math.floor(pot/winners.length)+(index<pot%winners.length?1:0);
    if(!share)return;
    creditCoins(actor.currency??={},coinsFromCopper(share));
    noteBet(actor,share);
  });
  return pot;
}

/** `sides` is {actorId: 1 or 2}. Says why it cannot be fought, or nothing. */
export function boutProblem(battle,sides,stakes){
  const counts={1:0,2:0};
  for(const [id,side] of Object.entries(sides??{})){
    const actor=battle.actors.find(entry=>entry.id===id);
    if(!actor||!isPlayerCharacter(actor))return 'Only player characters can fight a bout.';
    if(actor.dead)return actor.name+' has died and cannot fight.';
    if(side!==1&&side!==2)return 'Choose a side for each fighter.';
    counts[side]++;
  }
  if(!counts[1]||!counts[2])return 'Put at least one character on each side.';
  if(counts[1]>MAX_PARTY_SIZE||counts[2]>MAX_PARTY_SIZE)return 'A side holds at most '+MAX_PARTY_SIZE+'.';
  for(const side of [1,2]){
    const stake=bets(stakes)[side];
    if(!Number.isSafeInteger(stake)||stake<0)return 'Bet a whole number of gold pieces.';
    if(stake>boutPurse(battle,sides,side))return SIDE_NAMES[side]+' has only '+boutPurse(battle,sides,side)+' gp to bet.';
  }
  return '';
}

// ---------- the challenge ----------
/** The other players who must say yes: whoever holds a chosen character, bar the one asking. */
export const boutAsks=(battle,call)=>[...new Set(Object.keys(call.sides).map(id=>battle.controllers?.[id])
  .filter(controller=>controller&&controller!==call.by))];
export function boutCall(battle,now=Date.now()){
  const call=battle.story?.boutCall;
  return call&&now-call.at<CALL_MS?call:null;
}
export const boutReady=(battle,call)=>boutAsks(battle,call).every(controller=>call.accepted.includes(controller));

export function callBout(battle,{sides,theme,seed,stakes},by,name,now=Date.now()){
  const problem=boutProblem(battle,sides,stakes);
  if(problem)throw Error(problem);
  if(battle.round)throw Error('Finish this fight first.');
  const call={id:seed.toString(36)+'-'+now.toString(36),by,name,theme,seed,sides:{...sides},stakes:bets(stakes),accepted:[],at:now};
  (battle.story??={}).boutCall=call;
  return call;
}
/** Returns 'ready' once everyone asked has accepted, 'waiting' until then, or 'declined'. */
export function answerBout(battle,controller,yes,name='A player'){
  const call=boutCall(battle);
  if(!call)throw Error('That challenge has lapsed.');
  if(!boutAsks(battle,call).includes(controller)&&controller!==call.by)throw Error('None of your characters were named.');
  if(!yes){
    delete battle.story.boutCall;
    log(battle,controller===call.by?call.name+' withdraws the challenge.':name+' declines the bout.');
    return 'declined';
  }
  if(!call.accepted.includes(controller))call.accepted.push(controller);
  return boutReady(battle,call)?'ready':'waiting';
}

// ---------- going in ----------
const ownerOf=actor=>actor.summoner??actor.loreholdOwner??actor.homunculusOwner;
/** What each theme's hazard squares do, friend or foe. */
const HAZARDS={
  spores:{name:'Spore puffballs',save:'con',type:'poison',condition:'Poisoned',tint:'#8fd06a55'},
  vent:{name:'Fire vents',save:'dex',type:'fire',tint:'#ff7a2a55'},
};
function hazards(battle,map){
  const floor=map.pixel;
  for(const [kind,{name,save,type,condition,tint}] of Object.entries(HAZARDS)){
    const cells=floor.props.filter(prop=>prop.kind===kind).map(prop=>prop.x+':'+prop.z);
    if(!cells.length)continue;
    const [x,y]=cells[0].split(':').map(Number);
    const rule=environmentRule(floor.id+'-'+kind,name,
      [{kind:'damage',trigger:'enter',save,onSave:'none',damage:[{formula:'1d6',type}],...(condition&&{condition,conditionDuration:6})}]);
    const zone=addEnvironmentZone(battle,map,normalizedMapPoint(map,x+.5,y+.5),rule,12,{duration:31536000,tint},{cells});
    zone.environment.fixedCells=true;
  }
}

/** A fighter as they walk in: rested, clear of every condition, nothing carried over from the room. */
function fresh(actor,side,map){
  for(const field of ['conditions','concentration','wildShape','carrying','dragging','hubSitting','spawnId','altitude','altitudeFt',
    'absoluteAltitude','absoluteAltitudeFt','onDeck','lifted','surrendered','escaped','knockedOut','finalBlow','leftFight'])delete actor[field];
  Object.assign(actor,{partyId:'party-'+side,sceneKey:map.key,conditions:[],hp:actor.maxHp,tempHp:0,dead:false,prone:false,stable:false,
    successes:0,failures:0,x:null,y:null});
}

/** The room with its fighters carried to the arena and everyone else left where they stood. */
export function startBout(state,map,{sides,stakes,random=Math.random}){
  if(state.bout)throw Error('A bout is already being fought.');
  const problem=boutProblem(state.battle,sides,stakes);
  if(problem)throw Error(problem);
  if(state.battle.round||state.battle.movement||state.battle.classReaction)throw Error('Finish this fight first.');
  const from=state.currentMap,next=structuredClone(state),battle=next.battle;
  delete battle.story?.boutCall;
  next.bout={battle:structuredClone(battle),currentMap:structuredClone(from),alignment:state.alignment??null,
    adventure:state.room?.adventure??from.module,adventureName:state.room?.adventureName??from.title,sides:{...sides},
    // Who the bet comes from is settled now, so letting go of a character later does not dodge it.
    stakes:bets(stakes),backers:{1:backers(state.battle,sides,1).map(actor=>actor.id),2:backers(state.battle,sides,2).map(actor=>actor.id)}};
  // What the fight does not touch is not worth carrying twice.
  for(const field of ['log','actionEvents','monsterEvents','sheets','sheetEditors','sheetOwners'])delete next.bout.battle[field];
  for(const actor of battle.actors)actor.sceneKey??=from.key;
  // Those not fighting are kept in the room, but out of both sides' numbers.
  let bystanders=0;
  const floor=map.pixel;
  for(const actor of battle.actors.filter(entry=>entry.side==='party')){
    const side=sides[actor.id];
    if(!side){actor.partyId='party-'+(3+Math.floor(bystanders++/MAX_PARTY_SIZE));continue;}
    endWildShape(battle,actor);
    fresh(actor,side,map);
  }
  for(const field of ['lootRolls','truceVotes','combatKind','playerInspiration','enemyInspiration','surfaces','spellZones','fogMemory',
    'fogMemoryByActor','explored','fogCleared','fogSettings','delveFixtures','delveQuest','delveRoad','broken','raisedClimbs','lit','kicked',
    'weather','hazardTelegraphs','turnClock','rest','boutResult'])delete battle[field];
  Object.assign(battle,{boutId:map.key,round:0,turn:0,order:[],terrain:floorTerrain(floor),markers:[],features:[],
    wallData:{...structuredClone(map.wallData),sceneLighting:{mode:'authored',ambient:'bright',regions:{},sources:[]}},
    wallRevision:(battle.wallRevision??0)+1,sceneReady:true,worldLootVersion:1,fogEnabled:true,fogDefaultApplied:true,
    log:[...battle.log??[],'A bout in '+floor.title+'.'],
    parties:[{id:'party-1',name:SIDE_NAMES[1]},{id:'party-2',name:SIDE_NAMES[2]},
      ...(bystanders?[{id:'party-3',name:'Watching'}]:[]),...(bystanders>MAX_PARTY_SIZE?[{id:'party-4',name:'Watching too'}]:[])]});
  // A fighter's companions come in with them, on their side.
  const companions=battle.actors.filter(actor=>actor.side==='party'&&!isPlayerCharacter(actor)&&!actor.petKind&&
    sides[ownerOf(actor)]&&!actor.dead&&actor.hp>0);
  for(const actor of companions){
    const side=sides[ownerOf(actor)];
    Object.assign(actor,{partyId:'party-'+side,sceneKey:map.key,x:null,y:null,hp:actor.maxHp});
  }
  const view=roomBattle(next,map);
  restParty(view,true,{sceneKey:map.key,random});
  for(const actor of [...view.actors.filter(entry=>sides[entry.id]),...view.actors.filter(entry=>companions.some(one=>one.id===entry.id))]){
    const side=sides[actor.id]??sides[ownerOf(actor)],spots=floor.starts[side-1];
    const spot=spots.find(([x,y])=>canStand(view,actor,x,y,map));
    if(!spot)throw Error('There is no room for '+actor.name+' to come in.');
    Object.assign(actor,{x:spot[0],y:spot[1]});
  }
  ensureElevationDefaults(view,map);
  hazards(view,map);
  startInitiative(view,random,new Set(view.actors.filter(actor=>actor.side==='party'&&actor.x!=null).map(actor=>actor.id)),map);
  next.battle={...view,actors:battle.actors};
  next.currentMap=structuredClone(map);next.alignment=null;
  if(next.room)next.room={...next.room,adventure:BOUT,adventureName:map.title,updatedAt:Date.now()};
  return commitRoomState(next,map,view,null);
}

// ---------- who is winning ----------
const standing=actor=>!actor.dead&&actor.hp>0&&!actor.surrendered&&!actor.escaped;
/** {counts, over, winner}: winner is 1 or 2, or 0 when nobody is left on either side. */
export function boutStatus(battle){
  const counts={1:{up:0,of:0},2:{up:0,of:0}};
  for(const actor of battle.actors){
    const side=actor.partyId==='party-1'?1:actor.partyId==='party-2'?2:0;
    if(!side||!isPlayerCharacter(actor)||actor.sceneKey!==undefined&&actor.sceneKey!==battle.boutId)continue;
    counts[side].of++;
    if(standing(actor)&&battle.boutYield!==side)counts[side].up++;
  }
  const over=!counts[1].up||!counts[2].up;
  return {counts,over,winner:!over?null:counts[1].up?1:counts[2].up?2:0};
}
/** Mark the bout decided, once. */
export function settleBout(battle){
  const status=boutStatus(battle);
  if(!status.over||battle.boutResult)return battle.boutResult??null;
  battle.boutResult={winner:status.winner};
  log(battle,status.winner?SIDE_NAMES[status.winner]+' wins the bout.':'The bout ends with nobody standing.');
  return battle.boutResult;
}

// ---------- coming home ----------
/** Put the room back as it was. The fight must be over or agreed off first. */
export function endBout(state){
  const saved=state.bout;
  if(!saved)throw Error('There is no bout to leave.');
  if(state.battle.round)throw Error('The bout is still being fought.');
  const current=state.battle,arena=state.currentMap.key,next=structuredClone(state);
  delete next.bout;
  const battle=structuredClone(saved.battle),winner=current.boutResult?.winner;
  // Anyone who joined the room meanwhile stays in it.
  for(const actor of current.actors)if(!battle.actors.some(entry=>entry.id===actor.id)&&actor.side==='party'&&actor.sceneKey!==arena)
    battle.actors.push({...structuredClone(actor),x:null,y:null});
  // Seats and sharing are as players left them, not as they were.
  battle.controllers=Object.fromEntries(Object.entries(current.controllers??{}).filter(([id])=>battle.actors.some(actor=>actor.id===id)));
  for(const field of ['sheets','sheetEditors','sheetOwners','parley','actionEvents','monsterEvents'])if(current[field]!==undefined)battle[field]=structuredClone(current[field]);
  for(const [id,side] of Object.entries(saved.sides)){
    const actor=battle.actors.find(entry=>entry.id===id);
    if(actor)noteBout(actor,winner ? (winner===side?'wins':'losses') : 'draws');
  }
  if(battle.story)delete battle.story.boutCall;
  const pot=payBet(battle,saved,winner);
  battle.log=[...current.log??[],winner?SIDE_NAMES[winner]+' won the bout in the arena'+(pot?' and took '+coinValueText(pot):'')+'.':'The bout in the arena ended without a winner.'];
  syncRewardSheets(battle);
  next.battle=battle;
  if(next.world?.maps)delete next.world.maps[arena];
  next.currentMap=structuredClone(saved.currentMap);next.alignment=saved.alignment;
  if(next.room)next.room={...next.room,adventure:saved.adventure,adventureName:saved.adventureName,updatedAt:Date.now()};
  return next;
}
