/** The host's say over who is in the room: pure state edits, shared by the worker and its tests. */
import {characterSheetOwner,isPlayerCharacter} from './parties.mjs';
import {pruneDismissed} from './summons.mjs';
import {endConcentration} from './combat.mjs';

/** Everything a character owns on the board: its companions and summons go with it. */
const followers = (battle, actor) => battle.actors.filter(other =>
  other.summoner===actor.id || other.homunculusOwner===actor.id || other.loreholdOwner===actor.id || other.drakeOwner===actor.id);

/**
 * Take one player character out of its party. Outside combat it is simply gone; in combat it is marked and pruned
 * when the fight ends, so the initiative indices stay valid.
 */
export function removeFromParty(battle, actorId,{delve=false}={}) {
  const actor = battle.actors.find(entry => entry.id === actorId);
  if (!isPlayerCharacter(actor) || actor.removedByHost) return null;
  const owner=characterSheetOwner(battle,actorId);
  if (owner) (battle.sheetOwners ??= {})[actorId]=owner;
  if (delve && battle.story?.delveRun) {
    const run=battle.story.delveRun;
    run.removedCharacters=[...new Set([...(run.removedCharacters ?? []),actorId])];
    if (run.start) delete run.start[actorId];
  }
  const gone = [actor, ...followers(battle, actor)];
  const removed=new Set(gone.map(entry=>entry.id));
  if (removed.has(battle.movement?.actor) || removed.has(battle.movement?.foe)) battle.movement=null;
  if (removed.has(battle.classReaction?.actor) || removed.has(battle.classReaction?.source)) battle.classReaction=null;
  if ([battle.playerInspiration?.recipe?.actorId,battle.playerInspiration?.recipe?.targetId,
    battle.playerInspiration?.offer?.actorId].some(id=>removed.has(id))) delete battle.playerInspiration;
  if (removed.has(battle.enemyInspiration?.offer?.actorId)) delete battle.enemyInspiration;
  if (battle.lootRolls) battle.lootRolls=battle.lootRolls.map(roll=>({...roll,
    claimants:roll.claimants.filter(id=>!removed.has(id)),
  })).filter(roll=>roll.claimants.length);
  for (const entry of gone) {
    delete battle.controllers?.[entry.id];
    delete battle.sheets?.[entry.id];
    delete battle.sheetEditors?.[entry.id];
    delete battle.fogMemoryByActor?.[entry.id];
    delete battle.truceVotes?.[entry.id];
    for (const other of battle.actors) {
      if (other.carriedBy === entry.id) other.carriedBy = null;
      if (other.draggedBy === entry.id) other.draggedBy = null;
    }
    Object.assign(entry, {dismissed: true, removedByHost: true, dead: true, hp: 0, x: null, y: null, conditions: [], carrying: null, dragging: null});
    endConcentration(battle,entry);
  }
  for (const check of Object.values(battle.story?.delve ?? {})) {
    if (Array.isArray(check?.staying)) check.staying=check.staying.filter(id=>!removed.has(id));
    if (Array.isArray(check?.ready)) check.ready=check.ready.filter(id=>!removed.has(id));
  }
  pruneDismissed(battle);
  return actor.name;
}

/** Take every character a player claimed out of their parties. Returns the names removed. */
export function removePlayer(battle, controller,options) {
  const removed=battle.actors.filter(actor=>characterSheetOwner(battle,actor.id)===controller)
    .map(actor=>removeFromParty(battle,actor.id,options)).filter(Boolean);
  for (const [id,seat] of Object.entries(battle.controllers ?? {})) if (seat===controller) delete battle.controllers[id];
  for (const [id,editors] of Object.entries(battle.sheetEditors ?? {})) {
    const remaining=editors.filter(editor=>editor!==controller);
    if (remaining.length) battle.sheetEditors[id]=remaining;
    else delete battle.sheetEditors[id];
  }
  return removed;
}
