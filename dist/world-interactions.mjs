import {EGG_WINS,hasPet} from './pets.mjs';
import {inventoryKey,lootItem,itemIdentity} from "./magic-inventory.mjs";
import {rummage} from './sleepers.mjs';
import {perceivedLight,sightPerceptionPenalty} from "./adventure-lighting.mjs";
import {discoverAdventureProps,useAdventureProp} from "./adventure-props.mjs";
import {previewingInspiration} from "./inspiration-roll.mjs";
import {automaticRoom} from './scene-data.mjs';
import {cellCenter, creatureActor, regionAt, regionCells} from './encounters.mjs';
import {atHeight,standingHeight,WALK_STEP_FT} from './elevation.mjs';
import {mapFloor,crossesMapWall} from './map-walls.mjs';
import {addInspiration,actorIsUp,canTakeTurn,incapacitated,distanceFt,lineClear,canStand,log,occupies,spendObjectAction,rollDice,applyDamage,d20,armorClass,placeToken,keyAt} from './combat.mjs';
import {creatureSize,containsCell,actorCells} from './actor-space.mjs';
import {recordAction,withActionEvent} from './action-events.mjs';
import {actorPartyId,isPlayerCharacter} from './parties.mjs';
import {sweepDroppedBags} from './item-exchange.mjs';
import {FEATURE_STATES, featuresInRegion, setFeatureState, syncMarkerForFeature} from './room-features.mjs';
import {rerollSuccessfulD20} from './reactions.mjs';
import {loreholdCheck} from './lorehold-play.mjs';
import {equippedInfusion} from './equipment.mjs';
import {flashOfGenius,strengthArmorBonus} from './artificer-play.mjs';
import {spiritCheck,tryChronalShift} from './subclass-play.mjs';
import {delveLootBlock} from './delve-result.mjs';
import {activeDelveId,addDelveCoins} from './delve-purse.mjs';
import {addCondition,addSpellRollModifiers} from './combat.mjs';
import {syncCombatStates} from './maneuvers.mjs';
import {engageEnemy} from './exploration.mjs';
import {joinInitiative} from './combat.mjs';
import {mimicAdhesion} from './monster-specials.mjs';
import {tell} from './delve-scenes.mjs';
import {roomSheetEconomy} from './shared-character-sheet.mjs';
import {copperBalance,receiptCoins} from './coin-purse.mjs';
import {interactReach} from './utility-spells.mjs';
const areaKey = (region) => region?.key ?? region?.id;
const fail=message=>{throw Error(message);};
const potionFormula=name=>({'potion of healing':'2d4+2','healing potion':'2d4+2','potion of greater healing':'4d4+4','potion of superior healing':'8d4+8','potion of supreme healing':'10d4+20'})[name.toLowerCase()];
function awake(battle,actor){if(!actorIsUp(actor)||incapacitated(actor))fail('Choose a conscious character.');if(battle.movement||battle.classReaction)fail('Resolve the pending reaction first.');if(battle.round&&!canTakeTurn(battle,actor))fail('Wait for this character’s turn.');}
export function withinReach(battle,actor,object,map,{hand=true}={}){
  return Boolean(object && object.x!=null && object.y!=null && actor?.x!=null &&
    distanceFt(atHeight(battle,actor),atHeight(battle,object))<=(hand ? interactReach(actor) : 5) && lineClear(battle,actor,object,map));
}
/**
 * A chest opens from any square beside it: no more than a step away on the map, however the raised ground
 * or a table corner confuses the line to it, so long as no wall or door stands between.
 */
export function withinChestReach(battle,actor,chest,map){
  if(!chest||chest.x==null||chest.y==null||!actor||actor.x==null)return false;
  if(withinReach(battle,actor,chest,map))return true;
  return Math.max(Math.abs(actor.x-chest.x),Math.abs(actor.y-chest.y))<=1 && !crossesMapWall(map,actor,chest,battle) &&
    // Beside it on the map is not enough from the foot of a ten-foot ledge.
    Math.abs(standingHeight(battle,actor)-standingHeight(battle,chest))<=WALK_STEP_FT;
}
/** The lid snaps shut on a hand: it was a mimic. It grabs the one who touched it, and the fight is on. */
function springMimic(battle,actor,chest,map){
  const mimic=chest.mimic;
  battle.markers=(battle.markers??[]).filter(marker=>marker.id!==chest.id);
  Object.assign(mimic,{x:chest.x,y:chest.y,sceneKey:actor.sceneKey??mimic.sceneKey,mimicDisguised:true});
  battle.actors.push(mimic);
  tell(battle,'Mimic!','The '+chest.name.toLowerCase()+' was a mimic. It grabs '+actor.name+' and will not let go.');
  mimicAdhesion(battle,mimic,actor);
  syncCombatStates(battle);
  if(battle.round)joinInitiative(battle,mimic);
  else engageEnemy(battle,map,actor,mimic,true,Math.random,{surprise:false});
}
export function syncRewardSheets(battle) {
 // Nothing spent or picked up in an arena bout reaches a character sheet.
 if(battle.boutId)return;
 for (const actor of battle.actors.filter(actor=>actor.side==='party')) {
  const sheet=battle.sheets?.[actor.id];
  if (sheet) Object.assign(sheet,structuredClone(roomSheetEconomy(actor)));
 }
}
export function grantInventoryItem(actor,item) {
 const key=inventoryKey(item),quantity=item.quantity ?? 1;
 actor.items ??= [];
 const existing=actor.items.find(entry=>inventoryKey(entry)===key);
 if(existing)existing.quantity=(existing.quantity??1)+quantity;
 else actor.items.push({...item,quantity});
 const formula=item.formula ?? potionFormula(item.name);
 const drink=item.effects?.drink;
 if(!formula&&!drink||item.unidentified)return;
 actor.potions ??= [];
 const potion=actor.potions.find(entry=>entry.name.toLowerCase()===item.name.toLowerCase());
 if(potion)potion.quantity+=quantity;
 else actor.potions.push({name:item.name,...(formula&&{formula}),...(drink&&{drink}),quantity});
}
export function lootContents(source){return {items:(source?.loot ?? source?.items ?? []).filter(item=>item.quantity>0),currency:Object.fromEntries(Object.entries(source?.lootCurrency ?? {}).filter(([,amount])=>amount>0))};}
// Coins are shared out as they are found. Items others could also want wait a few seconds, then are rolled for.
// A bag a player dropped is theirs to hand over, so neither applies to it.
export const LOOT_ROLL_MS=10000;
export const LOOT_AWARD_MS=12000;
const sceneOf=(actor,map)=>actor.sceneKey ?? map?.key;
const lootParty=(battle,actor,map)=>[actor,...battle.actors.filter(other=>other!==actor && isPlayerCharacter(other) && !other.dead &&
 actorPartyId(other)===actorPartyId(actor) && sceneOf(other,map)===sceneOf(actor,map))];
/** Is there a second player here who might want it too? */
function defaultLootClaimants(battle,actor,map){
 const seats=new Set([battle.controllers?.[actor.id]]);
 const eligible=lootParty(battle,actor,map).filter(other=>other===actor || battle.controllers?.[other.id]);
 const claimants=[actor.id];
 for(const other of eligible){
  const seat=battle.controllers?.[other.id];
  if(seats.has(seat))continue;
  seats.add(seat);claimants.push(other.id);
 }
 return {claimants,eligible:eligible.map(other=>other.id)};
}
/** Even shares, breaking larger coins down as needed; the last odd coppers go to the first in line. */
export function splitCoins(coins,ways){
 const shares=Array.from({length:ways},()=>({})),carry={};
 for(const [unit,lower,rate] of [['pp','gp',10],['gp','sp',10],['ep','sp',5],['sp','cp',10],['cp',null,0]]){
  const total=(Number(coins[unit])||0)+(carry[unit]||0),each=Math.floor(total/ways),rest=total-each*ways;
  if(each)for(const share of shares)share[unit]=each;
  if(lower)carry[lower]=(carry[lower]||0)+rest*rate;
  else for(let index=0;index<rest;index++)shares[index][unit]=(shares[index][unit]||0)+1;
 }
 return shares;
}
const coinText=coins=>Object.entries(coins).map(([unit,n])=>n+' '+unit).join(', ');
const paid=actor=>{actor.rewardsRevision=(actor.rewardsRevision??0)+1;};
function awardItem(actor,item,newTreasure,runId){
 const treasure=runId ? {...item,delveLoot:runId} : item;
 const first=lootItem(treasure,{newTreasure});
 // Every egg is its own egg: it keeps its own count of delves.
 if(item.egg && !first.instanceId)first.instanceId='egg:'+crypto.randomUUID();
 if(first.attunement && !item.instanceId){
  for(let index=0;index<item.quantity;index++){const copy=index?lootItem(treasure,{newTreasure:true}):first;grantInventoryItem(actor,{...copy,quantity:1});}
 }else grantInventoryItem(actor,first);
 paid(actor);return first;
}
const rollsFor=(battle,source)=>(battle.lootRolls??[]).filter(roll=>roll.sourceId===source.id);
function settleSource(battle,source){
 const left=lootContents(source);
 source.looted=!left.items.length&&!Object.keys(left.currency).length&&!rollsFor(battle,source).length;
 if(source.dropped&&source.looted)sweepDroppedBags(battle);
}
export const lootSource=(battle,id)=>battle.actors.find(actor=>actor.id===id) ?? battle.markers?.find(marker=>marker.id===id) ?? null;

export function recentLootAwards(battle,partyId,sceneKey,now=Date.now()) {
 if(!partyId)return [];
 return (battle.actionEvents ?? []).filter(event=>event.kind==='loot-award' && event.adventureScope?.partyId===partyId &&
  (!event.adventureScope.sceneKey || event.adventureScope.sceneKey===sceneKey) && event.time+LOOT_AWARD_MS>now);
}
export function openChest(battle,actor,source,map){
 awake(battle,actor);if(!source?.sealed)fail('That is already open.');
 const blocked=delveLootBlock(battle,map,source);if(blocked)fail(blocked);
 if(!withinChestReach(battle,actor,source,map))fail('Move next to the chest to open it.');
 return withActionEvent(battle,actor,{action:'Open '+source.name,kind:'loot',target:source.name},()=>{
  if(source.mimic)return springMimic(battle,actor,source,map);
  const {items,currency:storedCoins}=lootContents(source);
  let currency=storedCoins;
  if(items.length||Object.keys(currency).length){
   if(actor.dragging)fail('Drop the dragged body before looting with your hands.');
   spendObjectAction(battle,actor,'loot');
  }
  // Older saved delve chests stored their whole purse in gold. Convert it once on opening.
  if(storedCoins.gp&&Object.keys(storedCoins).length===1&&map?.module==='Delve'&&map.pixel?.chests?.some(chest=>chest.id===source.id)){
   currency=receiptCoins(copperBalance(storedCoins),map.key+':'+source.id);
   source.lootCurrency={...currency};
  }
  // A magpie finds what the others miss.
  if(hasPet(actor,'magpie'))currency={...currency,sp:(currency.sp??0)+1+Math.floor(Math.random()*6)};
  delete source.sealed;
  source.openedBy=actor.name;
  const found=[...items.map(item=>item.name+(item.quantity>1?' × '+item.quantity:'')+(item.rarity&&item.rarity!=='Supplies'?' ('+item.rarity.toLowerCase()+')':'')),
   ...Object.entries(currency).map(([unit,n])=>n+' '+unit)];
  log(battle,actor.name+' opens '+source.name+': '+(found.join(', ')||'nothing')+'.');
  if(items.some(item=>item.egg))log(battle,'There is an egg in it! Carry it through '+EGG_WINS+' won delves and it will hatch.');
  rummage(battle,actor,source);
  if(items.length||Object.keys(currency).length)collectLoot(battle,actor,source,map,items,currency);
 });
}
export function takeLoot(battle,actor,source,map,index=null){
 awake(battle,actor);if(!source || source.side && !source.dead)fail('Loot is available on defeated creatures.');
 const blocked=delveLootBlock(battle,map,source);if(blocked)fail(blocked);
 if(source.sealed)fail('Open the chest first.');
 if(source.carriedBy && source.carriedBy!==actor.id)fail('Another character is carrying this body.');
 if(source.draggedBy && source.draggedBy!==actor.id)fail('Another character is dragging this body.');
 if(actor.dragging)fail('Drop the dragged body before looting with your hands.');
 if(!(source.type==='treasure' ? withinChestReach : withinReach)(battle,actor,source,map))fail('Move within 5 feet of the loot with a clear path.');
 if(source.hidden&&!source.revealed)fail('Discover this treasure before collecting it.');
 const contents=lootContents(source),items=index==null?contents.items:contents.items.filter(item=>(source.loot ?? source.items).indexOf(item)===index);
 const coins=index==null?contents.currency:{};if(!items.length&&!Object.keys(coins).length)fail('Nothing remains to take.');
 return withActionEvent(battle,actor,{action:'Loot '+source.name,kind:'loot',target:source.name},()=>{
  spendObjectAction(battle,actor,'loot');
  collectLoot(battle,actor,source,map,items,coins);
 });
}

function collectLoot(battle,actor,source,map,items,coins){
  const sharers=source.dropped?[actor]:lootParty(battle,actor,map);
  const {claimants,eligible}=defaultLootClaimants(battle,actor,map);
  const runId=!source.dropped && map?.module==='Delve' ? activeDelveId(battle) : null;
  const received=[],reached=[];
  for(const item of items){
   if(!source.dropped&&claimants.length>1){
    const at=(source.loot ?? source.items).indexOf(item);
    (battle.lootRolls??=[]).push({id:crypto.randomUUID(),sourceId:source.id,source:source.name,index:at,item:structuredClone(item),claimants:[...claimants],
     eligible,runId,partyId:actorPartyId(actor),sceneKey:sceneOf(actor,map)});
    reached.push(itemIdentity(item));
   }else received.push(itemIdentity(awardItem(actor,item,!source.dropped,runId)));
   item.quantity=0;
  }
  const shares=Object.keys(coins).length?splitCoins(coins,sharers.length):[];
  shares.forEach((share,i)=>{
   const member=sharers[i];addDelveCoins(member,share,Boolean(runId));
   if(Object.keys(share).length)paid(member);
  });
  for(const unit of Object.keys(coins))source.lootCurrency[unit]=0;
  settleSource(battle,source);syncRewardSheets(battle);
  if(shares.length>1)log(battle,actor.name+' finds '+coinText(coins)+' on '+source.name+'. Split between '+
   sharers.map((member,i)=>member.name+' ('+(coinText(shares[i])||'nothing')+')').join(', ')+'.');
  const own=[...received,...(shares.length===1?[coinText(shares[0])]:[])];
  if(own.length)log(battle,actor.name+' collects '+own.join(', ')+' from '+source.name+'.');
  if(reached.length)log(battle,'Rolling for '+reached.join(', ')+'. Pass if you don’t want the item.');
}
/** Add this character to a pending roll. A player gets one entry however many characters they run. */
export function joinLootRoll(battle,actor,rollId,map){
 const roll=battle.lootRolls?.find(entry=>entry.id===rollId);if(!roll)fail('That has already been handed out.');
 if(roll.eligible){
  if(!roll.eligible.includes(actor.id)||actor.dead||sceneOf(actor,map)!==roll.sceneKey)fail('This is another party’s roll.');
  const player=battle.controllers?.[actor.id];
  if(roll.claimants.includes(actor.id))fail(actor.name+' is already in the roll.');
  roll.claimants=[...roll.claimants.filter(id=>!player||battle.controllers[id]!==player),actor.id];
  log(battle,actor.name+' wants '+itemIdentity(roll.item)+'.');
  return;
 }
 awake(battle,actor);
 const source=lootSource(battle,roll.sourceId);
 if(!withinReach(battle,actor,source,map))fail('Move within 5 feet of the loot with a clear path.');
 if(roll.claimants.includes(actor.id))fail(actor.name+' is already in the roll.');
 const player=battle.controllers?.[actor.id];
 return withActionEvent(battle,actor,{action:'Claim '+roll.item.name,kind:'loot',target:roll.source},()=>{
  spendObjectAction(battle,actor,'loot');
  roll.claimants=[...roll.claimants.filter(id=>!player||battle.controllers[id]!==player),actor.id];
  log(battle,actor.name+' also wants '+itemIdentity(roll.item)+'.');
 });
}

export function passLootRoll(battle,actor,id){
 const roll=battle.lootRolls?.find(entry=>entry.id===id);
 if(!roll?.claimants.includes(actor.id))fail('This character is not in that loot roll.');
 roll.claimants=roll.claimants.filter(claimant=>claimant!==actor.id);
 log(battle,actor.name+' passes on '+itemIdentity(roll.item)+'.');
 if(!roll.claimants.length)resolveLootRolls(battle,[id]);
}
/** Roll off the listed claims. A stack is dealt out one at a time, highest roll first. */
export function resolveLootRolls(battle,ids,random=Math.random){
 for(const roll of (battle.lootRolls??[]).filter(entry=>ids.includes(entry.id))){
  battle.lootRolls=battle.lootRolls.filter(entry=>entry!==roll);
  const source=lootSource(battle,roll.sourceId);
  const claimants=roll.claimants.map(id=>battle.actors.find(actor=>actor.id===id)).filter(actor=>actor && !actor.dead);
  if(!claimants.length){
   const item=source && (source.loot ?? source.items)?.[roll.index];
   // Put back, and remembered, so that walking past does not pick it straight up again.
   if(item){item.quantity=roll.item.quantity;source.looted=false;(source.passed??=[]).push(roll.index);}
   continue;
  }
  const taken=new Set();
  const order=claimants.map(actor=>{
   let value=1+Math.floor(random()*100);while(taken.has(value))value=value%100+1;
   taken.add(value);return {actor,value};
  }).sort((a,b)=>b.value-a.value);
  const quantity=roll.item.quantity,winners=order.slice(0,quantity);
  const recipients=winners.map(({actor},i)=>{
   const count=Math.floor(quantity/winners.length)+(i<quantity%winners.length?1:0);
   awardItem(actor,{...roll.item,quantity:count},true,roll.runId ?? (String(roll.sceneKey).startsWith('delve-') ? activeDelveId(battle) : null));
   return {name:actor.name,quantity:count};
  });
  const name=itemIdentity(roll.item);
  const awarded=recipients.map(entry=>entry.name+' receives '+(quantity>1?entry.quantity+' × ':'')+name).join(', ')+'.';
  log(battle,(order.length===1?'':'Loot roll for '+name+': '+order.map(entry=>entry.actor.name+' '+entry.value).join(', ')+'. ')+awarded);
  recordAction(battle,winners[0].actor,{action:'Loot awarded',kind:'loot-award',target:roll.source,
   lootAward:{id:roll.id,name,quantity,recipients},
   adventureScope:{partyId:roll.partyId ?? actorPartyId(claimants[0]),sceneKey:roll.sceneKey ?? source?.sceneKey ?? claimants[0].sceneKey}});
  if(source)settleSource(battle,source);
 }
 if(!battle.lootRolls?.length)delete battle.lootRolls;
 syncRewardSheets(battle);
}
export const bodyWeight=body=>Number.isFinite(body.weight)?Math.max(1,body.weight):({T:5,S:40,M:150,L:600,H:2400,G:10000})[creatureSize(body)];
export function carryingCapacity(actor){return Math.max(1,actor.strength ?? 10+2*(actor.ability?.str??0))*15*({T:.5,S:1,M:1,L:2,H:4,G:8})[creatureSize(actor)];}
export function carryBody(battle,actor,body,map){
 awake(battle,actor);if(!body || body.id===actor.id || !(body.dead||body.hp===0))fail('Choose a dead or unconscious creature.');
 if(body.carriedBy||body.draggedBy||actor.carrying||actor.dragging)fail('Only one character can carry or drag a body, and only one body at a time.');
 if(!withinReach(battle,actor,body,map,{hand:false}))fail('Move within 5 feet of the body with a clear path.');
 const load=bodyWeight(body)+(actor.items??[]).reduce((n,item)=>n+(Number(item.weight)||0)*(Number(item.quantity)||0),0);
 if(load>carryingCapacity(actor))fail('This body is too heavy for your carrying capacity. Use Drag instead.');
 return withActionEvent(battle,actor,{action:'Pick up '+body.name,kind:'ability',target:body.name},()=>{spendObjectAction(battle,actor,'carry-body');actor.carrying=body.id;body.carriedBy=actor.id;body.x=actor.x;body.y=actor.y;log(battle,actor.name+' picks up '+body.name+'. Carrying a body halves movement speed.');});
}
/** Drag a dead/unconscious creature along the ground — no carrying-capacity check; hands stay occupied. */
export function dragBody(battle,actor,body,map){
 awake(battle,actor);if(!body || body.id===actor.id || !(body.dead||body.hp===0))fail('Choose a dead or unconscious creature.');
 if(body.carriedBy||body.draggedBy||actor.carrying||actor.dragging)fail('Only one character can carry or drag a body, and only one body at a time.');
 if(!withinReach(battle,actor,body,map,{hand:false}))fail('Move within 5 feet of the body with a clear path.');
 return withActionEvent(battle,actor,{action:'Drag '+body.name,kind:'ability',target:body.name},()=>{
  // Leave the body on its square — it trails one step behind as you move.
  spendObjectAction(battle,actor,'drag-body');actor.dragging=body.id;body.draggedBy=actor.id;
  log(battle,actor.name+' starts dragging '+body.name+'. Dragging halves movement speed and occupies both hands.');
 });
}
const adjacentCells=(origin)=>[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]].map(([dx,dy])=>({x:origin.x+dx,y:origin.y+dy}));
export function dropBody(battle,actor,body,map){
 awake(battle,actor);if(!body || actor.dragging!==body.id || body.draggedBy!==actor.id)fail('Drag this body first.');
 const landing={...body,draggedBy:null,carriedBy:null};
 const trailed=body.x!=null && body.y!=null && (body.x!==actor.x || body.y!==actor.y) &&
  canStand(battle,landing,body.x,body.y,map) && lineClear(battle,actor,body,map);
 const destination=trailed ? {x:body.x,y:body.y}
  : adjacentCells(actor).find(cell=>canStand(battle,landing,cell.x,cell.y,map)&&lineClear(battle,actor,cell,map))
  ?? (canStand(battle,landing,actor.x,actor.y,map)?{x:actor.x,y:actor.y}:null);
 if(!destination)fail('No open square is available to drop the body.');
 return withActionEvent(battle,actor,{action:'Drop '+body.name,kind:'ability',target:body.name,targetActor:body.id},()=>{
  body.draggedBy=null;actor.dragging=null;body.x=destination.x;body.y=destination.y;
  log(battle,actor.name+' drops '+body.name+' at square '+(destination.x+1)+', '+(destination.y+1)+'.');
 });
}
export function placeBody(battle,actor,body,square,map,{thrown=false}={},random=Math.random){
 awake(battle,actor);if(!body || actor.carrying!==body.id || body.carriedBy!==actor.id)fail('Pick up this body first.');
 if(!Number.isInteger(square?.x)||!Number.isInteger(square?.y)||square.x<0||square.y<0||square.x>=map.cols||square.y>=map.rows)fail('Choose a square on the map.');
 if(distanceFt(actor,square)>(thrown?20:5)||!lineClear(battle,actor,square,map))fail(thrown?'Choose a clear throwing destination within 20 feet.':'Place the body within 5 feet with a clear path.');
 const landing={...body,carriedBy:null};
 const target=thrown && battle.actors.find(target=>target.id!==actor.id && target.id!==body.id && !target.dead && !target.carriedBy && !target.draggedBy && target.x!=null && containsCell(target,square.x,square.y));
 let destination=square;
 if(target){destination=adjacentCells(square).find(cell=>canStand(battle,landing,cell.x,cell.y,map)&&lineClear(battle,actor,cell,map));}
 if(!destination || !canStand(battle,landing,destination.x,destination.y,map))fail('The body needs an unoccupied, open landing space.');
 return withActionEvent(battle,actor,{action:(thrown?'Throw ':'Place ')+body.name,kind:thrown?'attack':'ability',target:target?.name ?? body.name,targetActor:target?.id ?? body.id},()=>{
  if(thrown)spendObjectAction(battle,actor,'throw-body');
  body.carriedBy=null;actor.carrying=null;const from={x:actor.x,y:actor.y};body.x=destination.x;body.y=destination.y;
  if(thrown && target){
    const attack=addSpellRollModifiers(actor,d20(actor.ability?.str??0,{actor,random,label:'Improvised body throw'}),'attack',random);
    const ac=armorClass(target,battle),critical=attack.kept===20,hit=critical||attack.kept!==1&&attack.total>=ac;
    recordAction(battle,actor,{outcome:critical?'Critical hit':hit?'Hit':'Miss',roll:attack.kept,total:attack.total,type:'bludgeoning'});
    if(hit){const damage=rollDice('1d4'+((actor.ability?.str??0)>=0?'+':'')+(actor.ability?.str??0),{random,doubleDice:critical,label:'Body throw damage'});applyDamage(battle,target,damage.total,'bludgeoning',critical,random,actor,{attack:true,map});}
    log(battle,actor.name+' throws '+body.name+' at '+target.name+' — d20 '+attack.kept+' = '+attack.total+' vs AC '+ac+': '+(critical?'Critical hit':hit?'Hit':'Miss')+'.');
  }
  if(thrown){const damage=rollDice('1d4' ,{random,label:'Thrown body impact'});applyDamage(battle,body,damage.total,'bludgeoning',false,random,actor);}
  log(battle,actor.name+(thrown?' throws ':' places ')+body.name+' at square '+(square.x+1)+', '+(square.y+1)+(thrown?'. The body takes impact damage.':'.'));
 });
}

export function initializeTreasure(battle,map){
 if(map && battle.worldLootVersion!==1){
  battle.markers ??= [];const mapped=new Set(map.regions.map(region=>region.id));
  for(const region of map.regions){if(region.key && region.key!==region.id)continue;const result=automaticRoom(region,mapped);
   for(const [index,marker] of result.markers.entries()){
    if(!marker.lootCurrency && marker.name!=='Valuables')continue;
    const origin=region.key ?? region.id;
    if(battle.markers.some(existing=>existing.origin===origin && existing.detail===marker.detail && (existing.lootCurrency || existing.name===marker.name)))continue;
    const cell=regionCells(map,region).find(cell=>mapFloor(map,cell.x,cell.y,battle));if(!cell)continue;
    battle.markers.push({...marker,...cell,origin,id:'loot:'+map.key+':'+origin+':'+index});
   }
  }
  battle.worldLootVersion=1;
 }
 for(const marker of battle.markers ?? []){
  if(marker.type!=='treasure'||marker.lootInitialized)continue;
  if(!marker.items && !marker.looted){marker.items=[];for(const match of String(marker.detail??'').matchAll(/\{@item\s+([^|}]+)(?:\|([^|}]*))?(?:\|([^}]+))?\}/gi)){
    const before=marker.detail.slice(Math.max(0,match.index-40),match.index),count=before.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*$/i)?.[1]?.toLowerCase();
    marker.items.push({name:match[3]||match[1],reference:(match[2]||'DMG').toLowerCase()+'|'+match[1].toLowerCase(),quantity:count?Number(count)||['','one','two','three','four','five','six','seven','eight','nine','ten'].indexOf(count):1});
  }}
  marker.lootInitialized=true;
 }
}
export function releaseRevivedBodies(battle,map){
 for(const body of battle.actors){
  if(!actorIsUp(body))continue;
  if(body.carriedBy){
   const carrier=battle.actors.find(actor=>actor.id===body.carriedBy);
   if(!carrier){body.carriedBy=null;continue;}
   const destination=adjacentCells(carrier).find(cell=>canStand(battle,{...body,carriedBy:null},cell.x,cell.y,map)&&lineClear(battle,carrier,cell,map));
   if(destination){body.carriedBy=null;carrier.carrying=null;body.x=destination.x;body.y=destination.y;}
  }
  if(body.draggedBy){
   const dragger=battle.actors.find(actor=>actor.id===body.draggedBy);
   if(!dragger){body.draggedBy=null;continue;}
   const destination=adjacentCells(dragger).find(cell=>canStand(battle,{...body,draggedBy:null},cell.x,cell.y,map)&&lineClear(battle,dragger,cell,map));
   if(destination){body.draggedBy=null;dragger.dragging=null;body.x=destination.x;body.y=destination.y;}
  }
 }
}

export function skillModifier(actor, skill) {
  const key = String(skill || "investigation").toLowerCase();
  const bonus = actor.skillBonuses?.[key];
  const gloves=key.replace(/\s+/g,'')==='sleightofhand' && equippedInfusion(actor,'Replicate Magic Item · Gloves of Thievery') ? 5 : 0;
  if (Number.isFinite(bonus)) return bonus+gloves;
  const ability = ({athletics:"str",acrobatics:"dex",sleightofhand:"dex",stealth:"dex",arcana:"int",history:"int",investigation:"int",nature:"int",religion:"int",animalhandling:"wis",insight:"wis",medicine:"wis",perception:"wis",survival:"wis",deception:"cha",intimidation:"cha",performance:"cha",persuasion:"cha"})[key.replace(/\s+/g,"")];
  return (actor.ability?.[ability] ?? 0)+gloves;
}

function rollFeatureCheck(battle, actor, feature, random, map) {
  const skill = feature.check?.skill || "investigation";
  const dc = feature.check?.dc ?? 13;
  const modifier = skillModifier(actor, skill);
  const target=Number.isInteger(feature.x)?feature:actor;
  const disadvantage=skill.toLowerCase()==='perception'&&perceivedLight(battle,map,actor,target)==='dim';
  const lorehold=loreholdCheck(battle,actor,skill.toLowerCase());
  const advantage=lorehold.advantage || skill.toLowerCase()==='perception' && spiritCheck(battle,actor,'Hawk') ||
    skill.toLowerCase()==='athletics' && spiritCheck(battle,actor,'Bear');
  const result = d20(modifier+lorehold.bonus, { actor,check:true,random,advantage,disadvantage,label:skill+" check" });
  addInspiration(actor,result,random);
  if (skill.toLowerCase()==='athletics') strengthArmorBonus(battle,actor,result,dc);
  tryChronalShift(battle,actor,result,result.total>=dc,map,random);
  if (result.total>=dc) rerollSuccessfulD20(battle,actor,result,'checkSuccess',map,random);
  flashOfGenius(battle,actor,result,dc,map);
  log(battle, actor.name + " " + skill + " check (DC " + dc + ") — " + result.breakdown + " = " + result.total + ".");
  return { ...result, skill, dc, success: result.total >= dc };
}

async function applyFeatureOutcomes(battle, actor, feature, map, when, random) {
  const notes = [];
  for (const outcome of feature.outcomes ?? []) {
    if (outcome.on !== when) continue;
    if (outcome.effect === "reveal") {
      setFeatureState(feature, "revealed");
      syncMarkerForFeature(battle, feature);
      notes.push(feature.truthText || ("You discover " + feature.name + "."));
      recordFeatureDiscovery(battle, map, feature);
    } else if (outcome.effect === "log" && outcome.text) {
      notes.push(outcome.text);
    } else if (outcome.effect === "set_state") {
      const next = outcome.state || (FEATURE_STATES.includes(outcome.text) ? outcome.text : null);
      if (next) {
        setFeatureState(feature, next);
        syncMarkerForFeature(battle, feature);
      }
    } else if (outcome.effect === "loot") {
      setFeatureState(feature, "revealed");
      syncMarkerForFeature(battle, feature);
      notes.push("You can collect what you found.");
    } else if (outcome.effect === "spawn_creature" && outcome.creature) {
      if (!previewingInspiration(battle)) await spawnFeatureCreature(battle, map, feature, outcome, random);
      notes.push((outcome.creature) + " is revealed!");
      setFeatureState(feature, "triggered");
      syncMarkerForFeature(battle, feature);
    } else if (outcome.effect === "unlock" && outcome.targetFeatureId) {
      const target = (battle.features ?? []).find((entry) => entry.id === outcome.targetFeatureId);
      if (target) {
        setFeatureState(target, "revealed");
        syncMarkerForFeature(battle, target);
        notes.push("That reveals " + target.name + ".");
      }
    }
  }
  if (!notes.length && when === "success") {
    setFeatureState(feature, "revealed");
    syncMarkerForFeature(battle, feature);
    notes.push(feature.truthText || ("You discover " + feature.name + "."));
    recordFeatureDiscovery(battle, map, feature);
  }
  for (const note of notes) log(battle, note);
  return notes;
}

export function recordFeatureDiscovery(battle, map, feature) {
  battle.story ??= { visited: [], rescued: false, discoveries: [] };
  battle.story.featureFinds ??= [];
  const key = (map?.key || "") + ":" + feature.id;
  if (battle.story.featureFinds.includes(key)) return;
  battle.story.featureFinds.push(key);
  battle.story.discoveries ??= [];
  battle.story.discoveries.push({
    key,
    map: map?.title,
    name: feature.name,
    entries: [feature.truthText || feature.surfaceText],
  });
}

async function spawnFeatureCreature(battle, map, feature, outcome, random) {
  const existing = battle.actors.some((actor) =>
    actor.origin === feature.regionId && ruleName(actor) === String(outcome.creature).toLowerCase());
  if (existing) return;
  let model;
  try {
    model = await creatureActor({ name: outcome.creature, source: outcome.source || "MM" });
  } catch {
    battle.markers ??= [];
    battle.markers.push({
      id: "spawn:" + feature.id,
      type: "creature",
      name: outcome.creature,
      detail: "Revealed by investigation",
      hidden: false,
      revealed: true,
      x: feature.x,
      y: feature.y,
      origin: feature.regionId,
    });
    return;
  }
  const actor = structuredClone(model);
  actor.id = "scene:feature:" + feature.id;
  actor.origin = feature.regionId;
  actor.side = "hostile";
  const cells = regionCells(map, map.regions.find((region) => areaKey(region) === feature.regionId || region.id === feature.regionId) || { points: [] })
    .filter((cell) => mapFloor(map, cell.x, cell.y) && battle.terrain[keyAt(cell.x, cell.y)] !== "wall");
  const occupied = new Set(battle.actors.filter((entry) => entry.x != null).flatMap((entry) => actorCells(entry).map((cell) => keyAt(cell.x, cell.y))));
  const cell = (Number.isInteger(feature.x) ? [{ x: feature.x, y: feature.y }, ...cells] : cells)
    .find((spot) => canStand(battle, actor, spot.x, spot.y, map) && !occupied.has(keyAt(spot.x, spot.y)));
  if (!cell) return;
  placeToken(battle, actor, cell.x, cell.y, map);
  battle.actors.push(actor);
}

function ruleName(actor) {
  return String(actor.statName || actor.name || "").replace(/\s\d+$/, "").toLowerCase();
}

/** Passive Perception hints when entering / searching a region. */
export function applyPassiveFeatureHints(battle, map, actor, onHint) {
  if (!actor || actor.side !== "party") return [];
  const region = regionAt(map, ...cellCenter(map, actor));
  const passive = Number.isFinite(actor.passivePerception) ? actor.passivePerception
    : 10 + skillModifier(actor, "perception");
  const hinted = discoverAdventureProps(battle,map,actor,passive,{onHint});
  if (!region) return hinted;
  for (const feature of featuresInRegion(battle, areaKey(region))) {
    if (feature.state !== "hidden") continue;
    const dc = feature.passivePerceptionDC ?? feature.check?.dc;
    const target=Number.isInteger(feature.x) ? feature : actor;
    if (!Number.isFinite(dc) || perceivedLight(battle,map,actor,target)==='dark' ||
        passive-sightPerceptionPenalty(battle,map,actor,target)<dc) continue;
    setFeatureState(feature, "hinted");
    syncMarkerForFeature(battle, feature);
    hinted.push(feature);
  }
  return hinted;
}

/**
 * Search nearby adventure props and features in the character's current region.
 */
export function searchRegion(battle, actor, map, random = Math.random) {
  awake(battle, actor);
  if (!occupies(actor)) fail('Choose a character on the map.');
  const region = regionAt(map, ...cellCenter(map, actor));
  const area=region?.entry?.name || region?.id || "the area";
  return withActionEvent(battle, actor, { action: "Search", kind: "check", target: area }, () => {
    spendObjectAction(battle, actor, "search");
    const hinted=applyPassiveFeatureHints(battle, map, actor);
    const found=hinted.filter(entry=>entry.id.startsWith("adventure:"));
    const rolls=new Map();
    const check=(skill,dim,dc)=>{
      if (!rolls.has(skill)) {
        const lorehold=loreholdCheck(battle,actor,skill);
        const roll=d20(skillModifier(actor,skill)+lorehold.bonus,{actor,check:true,advantage:lorehold.advantage,
          random,label:skill[0].toUpperCase()+skill.slice(1)+' check'});
        addInspiration(actor,roll,random);
        rolls.set(skill,roll);
      }
      const roll=rolls.get(skill);
      if (!dim && roll.total>=dc) rerollSuccessfulD20(battle,actor,roll,'checkSuccess',map,random);
      if (!dim) return roll.total;
      if (!roll.dimRoll) {
        const kept=roll.dice.preferHigher ? roll.dice.rolls[0] :
          Math.min(roll.kept,d20(0,{random,label:'Dim light · second Perception die'}).kept);
        roll.dimRoll={kept,total:roll.total+kept-roll.kept,breakdown:roll.breakdown,barbed:roll.barbed};
      }
      if (roll.dimRoll.total>=dc) rerollSuccessfulD20(battle,actor,roll.dimRoll,'checkSuccess',map,random);
      return roll.dimRoll.total;
    };
    found.push(...discoverAdventureProps(battle,map,actor,0,{active:true,check}));
    const regionFeatures = (region ? featuresInRegion(battle, areaKey(region)) : [])
      .filter((feature) => feature.state === "hidden" || feature.state === "hinted");
    if (!regionFeatures.length) {
      if (found.length) return {found,empty:false};
      log(battle, actor.name + " searches " + area + " and finds nothing of note.");
      return { found: [], empty: true };
    }
    for (const feature of regionFeatures) {
      const position=Number.isInteger(feature.x)?feature:actor;
      if(feature.check?.skill?.toLowerCase()==='perception'&&perceivedLight(battle,map,actor,position)==='dark')continue;
      const check = rollFeatureCheck(battle, actor, feature, random,map);
      if (check.success) {
        found.push(feature);
        // Fire sync outcomes without awaiting spawn in the sync path; spawn is best-effort.
        void applyFeatureOutcomes(battle, actor, feature, map, "success", random);
      } else if (feature.state === "hidden" && check.total >= (feature.check?.dc ?? 13) - 5) {
        setFeatureState(feature, "hinted");
        syncMarkerForFeature(battle, feature);
        log(battle, actor.name + " notices something odd near " + feature.name + ", but cannot make it out yet.");
      }
    }
    if (!found.length) {
      log(battle, actor.name + " searches carefully but turns up nothing conclusive.");
    }
    return { found, empty: false };
  });
}

/** Investigate a specific feature (Feature Card path). */
export function investigateFeature(battle, actor, feature, map, random = Math.random) {
  awake(battle, actor);
  if (!feature) fail("Choose something to investigate.");
  if (feature.state === "resolved" || feature.state === "triggered") fail("That has already been resolved.");
  if (Number.isInteger(feature.x) && !withinReach(battle, actor, feature, map) && distanceFt(actor, feature) > 10) {
    fail("Move closer to investigate that.");
  }
  return withActionEvent(battle, actor, { action: "Investigate " + feature.name, kind: "check", target: feature.name }, () => {
    spendObjectAction(battle, actor, "investigate");
    log(battle, actor.name + " investigates " + feature.name + ".");
    if (feature.state === "revealed") {
      log(battle, feature.truthText || feature.surfaceText);
      return { success: true, feature };
    }
    const check = rollFeatureCheck(battle, actor, feature, random,map);
    if (check.success) {
      void applyFeatureOutcomes(battle, actor, feature, map, "success", random);
      return { success: true, feature };
    }
    log(battle, actor.name + " cannot make sense of it yet.");
    if (feature.state === "hidden") {
      setFeatureState(feature, "hinted");
      syncMarkerForFeature(battle, feature);
    }
    return { success: false, feature };
  });
}

/** Use a revealed mechanism / item-gated feature. */
export function useFeature(battle, actor, feature, map, random = Math.random) {
  awake(battle, actor);
  if (!feature) fail("Choose something to use.");
  if (feature.adventureKind) return useAdventureProp(battle,map,actor,feature.id,random);
  if (feature.state !== "revealed" && feature.state !== "triggered") {
    fail("Reveal this fully before using it. Search or Investigate first.");
  }
  if (Number.isInteger(feature.x) && !withinReach(battle, actor, feature, map)) {
    fail("Move within 5 feet with a clear path.");
  }
  if (feature.requiresItem) {
    const needle = feature.requiresItem.toLowerCase();
    const has = (actor.items ?? []).some((item) => String(item.name).toLowerCase().includes(needle));
    if (!has) fail("You need " + feature.requiresItem + " to use this.");
  }
  return withActionEvent(battle, actor, { action: "Use " + feature.name, kind: "ability", target: feature.name }, () => {
    spendObjectAction(battle, actor, "use-feature");
    log(battle, actor.name + " uses " + feature.name + ".");
    void applyFeatureOutcomes(battle, actor, feature, map, "use", random);
    if (feature.kind === "treasure" && feature.state === "revealed") {
      // Treasure use reveals loot; actual take still goes through takeLoot.
      log(battle, actor.name + " examines " + feature.name + ".");
    }
    return { feature };
  });
}

/**
 * Fire trap/hazard outcomes when a party member steps on the feature cell.
 * Returns the features that fired (movement should usually stop).
 */
export function triggerFeaturesAt(battle, actor, map, random = Math.random) {
  if (!actor || actor.side !== "party" || actor.x == null) return [];
  const live = (battle.features ?? []).filter((feature) =>
    (feature.kind === "trap" || feature.kind === "hazard") &&
    Number.isInteger(feature.x) && feature.x === actor.x && feature.y === actor.y &&
    (feature.state === "hidden" || feature.state === "hinted" || feature.state === "revealed"));
  const fired = [];
  for (const feature of live) {
    const discovered = feature.state === "hidden" || feature.state === "hinted";
    void applyFeatureOutcomes(battle, actor, feature, map, "trigger", random);
    setFeatureState(feature, "triggered");
    syncMarkerForFeature(battle, feature);
    if (discovered) recordFeatureDiscovery(battle, map, feature);
    fired.push(feature);
  }
  return fired;
}

export function featureCardModel(feature) {
  if (!feature) return null;
  const known = feature.state === "revealed" || feature.state === "resolved" || feature.state === "triggered";
  return {
    id: feature.id,
    name: feature.name,
    kind: feature.kind,
    state: feature.state,
    // Spoiler-safe: surface copy until fully revealed.
    text: known ? (feature.truthText || feature.surfaceText) : feature.surfaceText,
    surfaceText: feature.surfaceText,
    canInvestigate: feature.state === "hinted" || feature.state === "revealed",
    canUse: feature.state === "revealed" || feature.state === "triggered",
    // Hide DC meta until the feature is known.
    check: known ? feature.check : undefined,
    requiresItem: known ? feature.requiresItem : undefined,
  };
}

