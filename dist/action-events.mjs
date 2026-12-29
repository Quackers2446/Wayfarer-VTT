// Presentation records travel with the committed encounter. Dice are rolled once
// by the rules engine; every connected browser displays those same results.
import {creatureSize} from './actor-space.mjs';
let capture;
const presentationListeners=new Set();
export function subscribeActionEvents(listener){
  presentationListeners.add(listener);
  return ()=>presentationListeners.delete(listener);
}
export function presentActionEvent(event,phase){
  for(const listener of presentationListeners)listener(event,phase);
}

function presentationDice(dice,limit=24) {
  const chosen=new Set(),types=new Set();
  for(let i=0;i<dice.length && chosen.size<limit;i++) {const key=dice[i].faces+':'+dice[i].sign;if(!types.has(key)) {types.add(key);chosen.add(i);}}
  for(let i=0;i<dice.length && chosen.size<limit;i++) chosen.add(i);
  return [...chosen].sort((a,b)=>a-b).map(i=>dice[i]);
}
function diceKinds(dice) {
  const kinds=new Map();
  for(const die of dice) {const key=die.faces+':'+(die.sign ?? 1);if(!kinds.has(key)) kinds.set(key,{faces:die.faces,sign:die.sign ?? 1,count:0});kinds.get(key).count++;}
  return [...kinds.values()];
}

/** Who is doing what right now, for a prompt raised in the middle of it. */
export const captureContext = () => ({who:capture?.actor?.name ?? '', by:capture?.actor?.id, action:capture?.details.action ?? ''});

export function captureRoll(result, details) {
  capture?.rolls.push({result,details});
}

export function captureMessage(battle, message) {
  if (capture?.battle === battle) capture.messages.push(message);
}

export function captureImpact(battle, actor, details) {
  if (capture?.battle === battle) capture.impacts.push({actor:actor.id,x:actor.x,y:actor.y,creatureSize:creatureSize(actor),...details});
}

export function captureSave(battle, actor, ability, saved, dc, roll) {
  if (capture?.battle !== battle || !actor) return;
  capture.saves.push({
    actor: actor.id,
    name: actor.name,
    side: actor.side,
    ability,
    saved: Boolean(saved),
    dc,
    ...(roll?.kept != null ? {kept: roll.kept, total: roll.total, modifier: roll.total - roll.kept} : {}),
  });
}

function append(battle, actor, event) {
  if (!actor) return;
  const events = battle.actionEvents ??= [...(battle.monsterEvents ?? [])];
  events.push({id:(events.at(-1)?.id ?? 0)+1,time:Date.now(),actor:actor.id,name:actor.name,side:actor.side,
    x:actor.x,y:actor.y,creatureSize:creatureSize(actor),...event});
  if (events.length > 48) events.splice(0,events.length-48);
  while (events.length>1 && JSON.stringify(events).length>120000) events.shift();
}

export function recordAction(battle, actor, event) {
  if (capture?.battle === battle && capture.actor === actor) {
    Object.assign(capture.details,event);
  } else append(battle,actor,event);
}

/** News for the whole table (a win at the wheel, a fish landed): it shows in the chat as well as the log.
 *  Inside another action the line is already carried by that action's messages. `holdMs` keeps it back
 *  while the player's own screen is still revealing it. */
export function recordTale(battle, actor, action, text, holdMs) {
  if (capture?.battle === battle) return;
  const rest = text.startsWith(actor?.name+' ') ? text.slice(actor.name.length+1) : text;
  append(battle,actor,{action,kind:'tale',messages:[rest.charAt(0).toUpperCase()+rest.slice(1)],
    rolls:[],impacts:[],healthChanges:[],...(holdMs && {holdMs})});
}

export function withActionEvent(battle, actor, details, run) {
  const previous = capture;
  const healthBefore = new Map(battle.actors.map(actor=>[actor.id,healthState(actor)]));
  // pending holds nested events that finished while this action was open. They flush after
  // the parent so dice/cues stack chronologically (attack → damage → concentration, etc.).
  const current = {battle,actor,details:{...details},messages:[],rolls:[],impacts:[],saves:[],pending:[]};
  capture = current;
  const flush = (batch) => {
    if (previous?.battle === battle) previous.pending.push(...batch);
    else for (const entry of batch) append(battle, entry.actor, entry.event);
  };
  try {
    const result = run();
    const rolls = current.rolls.slice(0,24).map(({result,details}) => ({...details,
      dice:presentationDice(details.dice),diceCount:details.dice.length,diceKinds:diceKinds(details.dice),
      total:result.total,breakdown:result.breakdown.slice(0,600),
      ...(result.kept != null ? {kept:result.kept,modifier:result.total-result.kept} : {}),
    }));
    const event = {...current.details,rolls,messages:current.messages.slice(-8).map(message=>message.slice(0,700)),impacts:current.impacts.slice(0,24),...(current.saves.length ? {saves:current.saves.slice(0,24)} : {}),healthChanges:battle.actors.flatMap(actor=>{const before=healthBefore.get(actor.id),after=healthState(actor);return before && JSON.stringify(before)!==JSON.stringify(after) ? [{actor:actor.id,name:actor.name,side:actor.side,x:actor.x,y:actor.y,creatureSize:creatureSize(actor),before,after}] : [];})};
    flush([{actor, event}, ...current.pending]);
    current.pending.length = 0;
    return result;
  } catch (error) {
    // Nested saves that already resolved still surface even if the parent aborts afterward.
    if (current.pending.length) flush(current.pending);
    current.pending.length = 0;
    throw error;
  } finally {capture = previous;}
}

function healthState(actor){return {hp:actor.hp,tempHp:actor.tempHp ?? 0,dead:Boolean(actor.dead),prone:Boolean(actor.prone),stable:Boolean(actor.stable),successes:actor.successes ?? 0,failures:actor.failures ?? 0};}
