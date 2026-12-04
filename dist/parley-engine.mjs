import {parleyGraphs,parleyNext,parleyScope} from './adventure-parley-data.mjs';
import {adventureScene} from './adventure-library/index.mjs';
import {writeSceneFlag} from './adventure-triggers.mjs';
import {actorIsUp,canSee,d20,distanceFt,log,occupies} from './combat.mjs';
import {actorPartyId} from './parties.mjs';
import {recordAction,withActionEvent} from './action-events.mjs';
import {escape} from './format.mjs';

const onScene=(actor,map)=>Boolean(actor && (actor.sceneKey ?? map.key)===map.key);
function authoredNpc(battle,map,graph) {
  return battle.actors.find(actor=>onScene(actor,map) && actorIsUp(actor) && occupies(actor) &&
    (actor.statName===graph.npc || actor.name===graph.npc));
}

export function sceneParley(battle,map,partyId) {
  if (!partyId) return null;
  const entry=battle.parley?.[parleyScope(map.key,partyId)];
  const graph=entry && parleyGraphs[entry.graph];
  return graph ? {entry,graph,node:graph.nodes[entry.node]} : null;
}

export function speakerPresent(battle,map,entry,online) {
  const actor=battle.actors.find(actor=>actor.id===entry.actorId);
  return onScene(actor,map) && actorIsUp(actor) && (!online ||
    online.has(entry.speaker) && battle.controllers?.[actor.id]===entry.speaker);
}

export function nearbyParleys(battle,map,actor,online) {
  if (battle.round || !onScene(actor,map) || !actorIsUp(actor) || !occupies(actor)) return [];
  const party=actorPartyId(actor);
  if (!party) return [];
  const existing=sceneParley(battle,map,party);
  if (existing && (!existing.node.choices || speakerPresent(battle,map,existing.entry,online))) return [];
  return (adventureScene(map)?.parleys ?? []).filter(id=>{
    if (existing && existing.entry.graph!==id) return false;
    const target=authoredNpc(battle,map,parleyGraphs[id]);
    return target && distanceFt(actor,target)<=30 && canSee(battle,actor,target,map);
  });
}

export function parleyForNpc(battle,map,actor,npc,online) {
  if (!npc) return null;
  return nearbyParleys(battle,map,actor,online).find(id=>authoredNpc(battle,map,parleyGraphs[id])?.id===npc.id) ?? null;
}

export function beginParley(battle,map,actor,graphId,speaker='local',online) {
  if (!nearbyParleys(battle,map,actor,online).includes(graphId)) throw Error('Move within sight of the speaker, outside combat.');
  if (online && battle.controllers?.[actor.id]!==speaker) throw Error('Claim this character to speak for the party.');
  const partyId=actorPartyId(actor),key=parleyScope(map.key,partyId),graph=parleyGraphs[graphId];
  const previous=battle.parley?.[key];
  const entry={...(previous ?? {graph:graphId,sceneKey:map.key,partyId,node:graph.first,history:[]}),actorId:actor.id,speaker};
  battle.parley={...battle.parley,[key]:entry};
  if (!battle.controllers) log(battle,actor.name+' speaks with '+graph.npc+'.');
  return entry;
}

export function chooseParley(battle,map,actor,choiceId,speaker='local',random=Math.random) {
  const current=sceneParley(battle,map,actorPartyId(actor));
  if (!current || current.entry.speaker!==speaker || current.entry.actorId!==actor.id || !onScene(actor,map) ||
      !actorIsUp(actor) || battle.round || !authoredNpc(battle,map,current.graph)) throw Error('Only the current speaker can choose a reply.');
  const {entry,graph,node}=current;
  const choice=node.choices?.find(choice=>choice.id===choiceId);
  if (!choice) throw Error('That reply is no longer available.');
  const apply=()=>{
    const total=choice.skill ? d20(actor.skillBonuses?.[choice.skill] ?? actor.ability?.cha ?? 0,
      {random,label:choice.skill}).total : null;
    const next=parleyNext(graph,entry.node,choiceId,total);
    if (!next) throw Error('That reply is no longer available.');
    const key=parleyScope(map.key,entry.partyId);
    battle.parley={...battle.parley,[key]:{...entry,node:next,history:[...entry.history,{node:entry.node,choice:choiceId,total}]}};
    if (graph.nodes[next].flag) writeSceneFlag(battle,map,graph.nodes[next].flag,true,{partyId:entry.partyId,actor,random});
    if (!battle.controllers) log(battle,actor.name+' · '+choice.label+(total==null ? '.' : ' · '+total+' vs DC '+choice.dc+'.'));
    recordAction(battle,actor,{outcome:total==null?'Reply':total>=choice.dc?'Success':'Failure',total,dc:choice.dc});
  };
  return withActionEvent(battle,actor,{kind:'check',action:choice.label,target:graph.npc,
    adventureScope:{sceneKey:map.key,partyId:entry.partyId}},apply);
}

export function renderParley(battle,map,partyId,speaker,online) {
  const current=sceneParley(battle,map,partyId);
  if (!current) return '';
  const {entry,graph,node}=current, latest=entry.history.at(-1);
  const actor=battle.actors.find(actor=>actor.id===entry.actorId);
  const available=speakerPresent(battle,map,entry,online);
  const controls=available && entry.speaker===speaker && !battle.round;
  const choice=latest && graph.nodes[latest.node]?.choices?.find(choice=>choice.id===latest.choice);
  return `<aside class="game-parley" aria-label="Parley"><details open><summary>${escape(graph.npc)}</summary>
    ${choice ? `<p class="game-parley-reply">${escape(choice.label)}${latest.total!=null ? ' · '+latest.total+' vs DC '+choice.dc : ''}</p>` : ''}
    <p>${escape(node.line)}</p>
    ${node.choices && controls ? node.choices.map(choice=>
      `<button type="button" class="game-button" data-play="parley-choice" data-id="${choice.id}">${escape(choice.label)}</button>`).join('') :
      node.choices ? `<small>${available ? escape(actor?.name ?? 'A teammate')+' is speaking' : 'Waiting for a new speaker'}</small>` : ''}
    </details></aside>`;
}
