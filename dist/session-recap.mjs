import {escape} from './format.mjs';
import {actorPartyId,isPlayerCharacter} from './parties.mjs';
import {parleyGraphs} from './adventure-parley-data.mjs';
import {isEntryWell} from './adventure-library/wdmm/dungeon-level.mjs';

export const CHRONICLE_GAP_MS = 6 * 60 * 60 * 1000;

export function chroniclePending(state, now = Date.now(), dismissedAt = 0) {
  const last = Number(state?.room?.updatedAt) || 0;
  const seen = Math.max(dismissedAt || 0, Number(state?.battle?.story?.chronicleSeenAt) || 0);
  return last>seen && now-last>CHRONICLE_GAP_MS;
}

function objective(battle, map, partyId) {
  if (isEntryWell(map)) return 'Explore the Entry Well or return to the Yawning Portal by the winch rope.';
  const quest=battle.story?.hubParties?.[partyId] ?? battle.story?.hub;
  if (quest?.quest==='resolved' && !quest.homecoming) return 'Tell Durnan what the trail turned up.';
  if (battle.flags?.sildar_freed || battle.story?.rescued) return 'Sildar is free. Decide whether to return to the Yawning Portal or press on.';
  if (map?.module==='LMoP' && map.id==='1ab') return 'Search Cragmaw Hideout for Sildar and news of Gundren.';
  if (quest?.quest==='accepted' || quest?.quest==='active') return 'Missing Expedition — follow the Triboar Trail.';
  return 'Pick up the expedition where the party left it.';
}
const unique = items => [...new Set(items)];

export function noteEncounterClear(battle, map, actors, roomName) {
  const parties=unique(actors.filter(isPlayerCharacter).map(actorPartyId));
  if(!parties.length)return;
  const bosses=actors.filter(bossDefeated).map(actor=>actor.name);
  battle.story??={visited:[]};
  const clears=battle.story.encounterClears??=[];
  for(const partyId of parties){
    const location=roomName??map.title;
    const existing=clears.find(entry=>entry.partyId===partyId&&entry.sceneKey===map.key&&entry.location===location);
    if(existing)existing.bosses=unique([...existing.bosses,...bosses]);
    else clears.push({partyId,sceneKey:map.key,location,bosses});
  }
  if(clears.length>64)clears.splice(0,clears.length-64);
}

const bossDefeated=actor=>(actor.dead || actor.hp<=0) && actor.side==='hostile' &&
  (actor.boss || actor.leader || actor.aiRole==='support/leader' || /klarg|yeemik/i.test(actor.name ?? ''));

export function compileSessionChronicle(battle, map, {partyId = null} = {}) {
  const story = battle?.story ?? {};
  const actors=battle?.actors??[];
  const visible=entry=>!entry.partyId||entry.partyId===partyId;
  const discoveries=(story.discoveries??[]).filter(entry=>entry?.name&&visible(entry)&&!(story.featureFinds??[]).includes(entry.key));
  const clears=(story.encounterClears??[]).filter(visible);
  const multiParty=unique(actors.filter(isPlayerCharacter).map(actorPartyId)).length>1 || (battle.parties?.length??0)>1;
  const party=actors.filter(actor=>isPlayerCharacter(actor)&&(!partyId?!multiParty:actorPartyId(actor)===partyId));
  const casualties=party.flatMap(actor=>[
    ...(actor.resurrectedAt?[actor.name+' returned']:[]),
    ...(actor.dead?[actor.name+' fell']:[]),
  ]);
  const bosses=unique([...clears.flatMap(entry=>entry.bosses),...(!multiParty?actors.filter(bossDefeated).map(actor=>actor.name):[])]);
  const rescued=unique([
    ...(battle?.flags?.sildar_freed || story.rescued ? ['Sildar Hallwinter'] : []),
    ...(story.rescuedNames??[]).filter(name=>typeof name==='string'&&!multiParty),
  ]);
  const parleys=unique(Object.values(battle.parley??{}).filter(entry=>visible(entry)&&entry.history?.length)
    .map(entry=>parleyGraphs[entry.graph]?.npc).filter(Boolean));
  const milestones=multiParty ? [] : (battle?.log??[]).filter(line=>/defeated|rescued|parley|interrupted/i.test(line)).slice(-6);
  return {location:map?.title||'the expedition',objective:objective(battle??{},map,partyId),rooms:unique(discoveries.map(entry=>entry.name)),
    cleared:unique(clears.map(entry=>entry.location)),bosses,rescued,parleys,casualties,milestones};
}

function list(title, items) {
  if (!items?.length) return '';
  return `<section><h3>${escape(title)}</h3><ul>${items.map(item => `<li>${escape(item)}</li>`).join('')}</ul></section>`;
}

export function chronicleCard(card) {
  if (!card) return '';
  return `<article class="session-chronicle" aria-label="Session chronicle">
    <header><div class="session-chronicle-title"><p>Previously on…</p><h2>${escape(card.location)}</h2></div>
      <button type="button" class="game-button" data-play="dismiss-chronicle" aria-label="Dismiss the session chronicle">Dismiss</button></header>
    <p>${escape(card.objective)}</p>
    ${list('Places explored',card.rooms)}
    ${list('Encounters cleared',card.cleared)}
    ${list('Defeated',card.bosses)}
    ${list('Rescued',card.rescued)}
    ${list('Parleys',card.parleys)}
    ${list('The party',card.casualties)}
    ${list('Still in the log',card.milestones)}
  </article>`;
}
