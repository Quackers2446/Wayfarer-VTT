import {actorPartyId,isPlayerCharacter} from './parties.mjs';

export const WELL_FARE = 100;
export const DRIFTWOOD = 'driftwood-tavern';
export const DELVE_DISCONNECT_MS = 120000;
export const delvePresentPlayers = players => new Set((players??[]).filter(player=>player.delveOnline ?? player.online).map(player=>player.id));

export const delveLevel = actor => Math.max(1, Number(actor.level) ||
  Object.values(actor.classRules?.levels ?? {}).reduce((sum, level) => sum + (Number(level) || 0), 0) || 1);

export const delvePartyMembers = (actors, partyId) => actors.filter(actor =>
  isPlayerCharacter(actor) && !actor.dead && actorPartyId(actor) === partyId);

export function delveRoster(battle, partyId, focus = DRIFTWOOD, staying = []) {
  return delvePartyMembers(battle.actors, partyId).filter(actor=>!staying.includes(actor.id)).map(actor => ({
    id: actor.id, level: delveLevel(actor), controller: battle.controllers?.[actor.id] ?? null,
    scene: actor.sceneKey ?? focus,
  })).sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
}

export function sameDelveRoster(first, second) {
  return Array.isArray(first) && first.length === second.length && first.every((entry, index) => {
    const other = second[index];
    return entry?.id === other.id && entry.level === other.level && entry.controller === other.controller && entry.scene === other.scene;
  });
}

export function hubExpeditionKey(adventure, partyId) {
  return adventure === "LMoP" || !adventure ? partyId : adventure + ":" + partyId;
}

export function hubExpeditionsForParty(battle, partyId) {
  const plans = battle.story?.hubExpeditions;
  return ["LMoP","WDMM","Delve"].map(adventure => plans?.[hubExpeditionKey(adventure,partyId)]).filter(plan => plan?.id);
}
