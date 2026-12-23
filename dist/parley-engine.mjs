import {parleyGraphs,parleyNext,parleyScope} from './adventure-parley-data.mjs';
import {adventureScene} from './adventure-library/index.mjs';
import {writeSceneFlag} from './adventure-triggers.mjs';
import {actorIsUp,canSee,d20,distanceFt,incapacitated,log,occupies} from './combat.mjs';
import {actorPartyId,partyMembers} from './parties.mjs';
import {copperBalance,spendCopper} from './coin-purse.mjs';
import {recordAction,withActionEvent} from './action-events.mjs';
import {escape} from './format.mjs';
import {engageEnemy} from './exploration.mjs';

const onScene=(actor,map)=>Boolean(actor && (actor.sceneKey ?? map.key)===map.key);
function authoredNpc(battle,map,graph) {
  return battle.actors.find(actor=>onScene(actor,map) && actorIsUp(actor) && occupies(actor) &&
    !actor.escaped && !actor.surrendered &&
    (actor.statName===graph.npc || actor.name===graph.npc));
}

function withinConversation(battle,map,actor,target) {
  return target && distanceFt(actor,target)<=30 && canSee(battle,actor,target,map);
}

function toll(battle,partyId,choice) {
  return (choice.feePerCharacter ?? 0)*partyMembers(battle,partyId).filter(actor=>!actor.dead).length;
}

export function sceneParley(battle,map,partyId) {
  if (!partyId) return null;
  const entry=battle.parley?.[parleyScope(map.key,partyId)];
  const graph=entry && parleyGraphs[entry.graph];
  return graph ? {entry,graph,node:graph.nodes[entry.node]} : null;
}

const canConverse=(battle,map,actor,npc)=>onScene(actor,map) && actorIsUp(actor) && occupies(actor) &&
  !incapacitated(actor) && withinConversation(battle,map,actor,npc);

function partyInConversation(battle,map,partyId,npc,online) {
  return Boolean(npc && partyMembers(battle,partyId).some(actor=>
    (!online || online.has(battle.controllers?.[actor.id])) && canConverse(battle,map,actor,npc)));
}

/**
 * The conversation whose speaker's people are holding their fire for this party: a demand
 * not yet made, or one still waiting on an answer. Without the first, a guard with keen eyes
 * starts the fight before the speaker is close enough to say anything.
 */
export function holdingParley(battle,map,partyId,online) {
  const current=sceneParley(battle,map,partyId);
  if (current) return current.node.choices &&
    partyInConversation(battle,map,partyId,authoredNpc(battle,map,current.graph),online) ? current.graph : null;
  if (!partyId) return null;
  return (adventureScene(map)?.parleys ?? []).map(id=>parleyGraphs[id]).find(graph=>
    graph.guardOrigins && !battle.flags?.[partyId+':'+graph.foughtFlag] && authoredNpc(battle,map,graph)) ?? null;
}

export function nearbyParleys(battle,map,actor) {
  if (battle.round || !onScene(actor,map) || !actorIsUp(actor) || !occupies(actor) || incapacitated(actor)) return [];
  const party=actorPartyId(actor);
  if (!party) return [];
  const existing=sceneParley(battle,map,party);
  if (existing && !existing.node.choices) return [];
  return (adventureScene(map)?.parleys ?? []).filter(id=>{
    if (existing && existing.entry.graph!==id) return false;
    const target=authoredNpc(battle,map,parleyGraphs[id]);
    return withinConversation(battle,map,actor,target);
  });
}

/** Conversations this party has not finished, whether or not anyone is close enough yet. */
export function parleyPrompts(battle,map,partyId) {
  const current=sceneParley(battle,map,partyId);
  return (adventureScene(map)?.parleys ?? []).flatMap(id=>{
    const graph=parleyGraphs[id], actor=authoredNpc(battle,map,graph);
    if (!actor || current && (current.entry.graph!==id || !current.node.choices || partyInConversation(battle,map,partyId,actor))) return [];
    return [{action:'parley:'+id,name:actor.name,actor,label:'Talk to '+actor.name}];
  });
}

export function parleyForNpc(battle,map,actor,npc) {
  if (!npc) return null;
  return nearbyParleys(battle,map,actor).find(id=>authoredNpc(battle,map,parleyGraphs[id])?.id===npc.id) ?? null;
}

export function beginParley(battle,map,actor,graphId,speaker='local') {
  if (!nearbyParleys(battle,map,actor).includes(graphId)) throw Error('Move within sight of the speaker, outside combat.');
  if (speaker!=='local' && battle.controllers?.[actor.id]!==speaker) throw Error('Claim this character to join the conversation.');
  const partyId=actorPartyId(actor),key=parleyScope(map.key,partyId),graph=parleyGraphs[graphId];
  const previous=battle.parley?.[key];
  if (previous) return previous;
  const entry={graph:graphId,sceneKey:map.key,partyId,node:graph.first,history:[],actorId:actor.id,speaker};
  battle.parley={...battle.parley,[key]:entry};
  if (!battle.controllers) log(battle,actor.name+' speaks with '+graph.npc+'.');
  return entry;
}

export function chooseParley(battle,map,actor,choiceId,speaker='local',random=Math.random) {
  const current=sceneParley(battle,map,actorPartyId(actor));
  if (!current || battle.round) throw Error('This conversation is no longer available.');
  if (speaker!=='local' && battle.controllers?.[actor.id]!==speaker) throw Error('Claim this character to reply.');
  const {entry,graph,node}=current;
  const target=authoredNpc(battle,map,graph);
  if (!canConverse(battle,map,actor,target)) throw Error('Move within sight of '+graph.npc+' before replying.');
  const choice=node.choices?.find(choice=>choice.id===choiceId);
  if (!choice) throw Error('That reply is no longer available.');
  const fee=toll(battle,entry.partyId,choice);
  const payment=fee ? spendCopper(actor.currency,fee) : null;
  const apply=()=>{
    const total=choice.skill ? d20(actor.skillBonuses?.[choice.skill] ?? actor.ability?.cha ?? 0,
      {actor,check:true,random,label:choice.skill}).total : null;
    const next=parleyNext(graph,entry.node,choiceId,total);
    if (!next) throw Error('That reply is no longer available.');
    if (payment) actor.currency=payment;
    const key=parleyScope(map.key,entry.partyId);
    battle.parley={...battle.parley,[key]:{...entry,actorId:actor.id,speaker,node:next,history:[...entry.history,{node:entry.node,choice:choiceId,total}]}};
    if (graph.nodes[next].flag) writeSceneFlag(battle,map,graph.nodes[next].flag,true,{partyId:entry.partyId,actor,random});
    if (!battle.controllers) log(battle,actor.name+' · '+choice.label+(total==null ? '.' : ' · '+total+' vs DC '+choice.dc+'.'));
    recordAction(battle,actor,{outcome:fee ? 'Paid '+fee/100+' gp' : total==null?'Reply':total>=choice.dc?'Success':'Failure',total,dc:choice.dc});
    return graph.nodes[next];
  };
  const result=withActionEvent(battle,actor,{kind:'check',action:choice.label,target:graph.npc,
    adventureScope:{sceneKey:map.key,partyId:entry.partyId}},apply);
  if (result.fight) {
    const started=engageEnemy(battle,map,actor,target,false,random,{surprise:false});
    if (started) log(battle,started);
  }
  return result;
}

export function renderParley(battle,map,partyId,speaker,actor) {
  const current=sceneParley(battle,map,partyId);
  if (!current) return '';
  const {entry,graph,node}=current, latest=entry.history.at(-1);
  const npc=authoredNpc(battle,map,graph);
  const inReach=actorPartyId(actor)===partyId && canConverse(battle,map,actor,npc);
  if (battle.round || !npc || !node.choices && !inReach) return '';
  const controls=inReach && (speaker==='local' || battle.controllers?.[actor.id]===speaker);
  const choice=latest && graph.nodes[latest.node]?.choices?.find(choice=>choice.id===latest.choice);
  return `<aside class="game-parley" aria-label="Parley"><details open><summary>${escape(graph.npc)}</summary>
    ${choice ? `<p class="game-parley-reply">${escape(choice.label)}${latest.total!=null ? ' · '+latest.total+' vs DC '+choice.dc : ''}</p>` : ''}
    <p>${escape(node.line)}</p>
    ${node.choices && controls ? node.choices.map(choice=>{
      const fee=toll(battle,partyId,choice);
      return `<button type="button" class="game-button" data-play="parley-choice" data-id="${choice.id}"${fee>copperBalance(actor.currency) ? ' disabled' : ''}>${escape(choice.label)}${fee ? ' · '+fee/100+' gp' : ''}</button>`;
    }).join('') : node.choices ? `<small>${inReach ? 'Claim your character to reply.' : 'Move within sight of '+escape(graph.npc)+' to reply.'}</small>` : ''}
    </details></aside>`;
}
