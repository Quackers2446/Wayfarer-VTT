import { actorIsUp, canStand, distanceFt, heal, joinInitiative, lineClear, log, occupies, placeToken } from "./combat.mjs";
import { startingRegion, regionCells } from "./encounters.mjs";
import { actorPartyId, assignParty, isPlayerCharacter } from "./parties.mjs";
import { cellsNearSpawn, defaultSpawn } from "./spawn-points.mjs";

export function fallenSeats(battle, controller, shared = true) {
  return battle.actors.filter(actor => isPlayerCharacter(actor) && actor.dead && !actor.replacedBy &&
    (!shared || battle.controllers?.[actor.id] === controller));
}

export function partyHasRecoveryTurn(battle, partyId) {
  return battle.actors.some(actor => isPlayerCharacter(actor) && actorPartyId(actor) === partyId &&
    !actor.dead && (actorIsUp(actor) || !actor.stable && actor.resolveDeath && battle.round && battle.order.includes(actor.id)));
}

export function canWithdrawDefeatedParty(battle, actor, controller, shared = true) {
  return Boolean(isPlayerCharacter(actor) && (!shared || battle.controllers?.[actor.id] === controller) &&
    !battle.actors.some(member => isPlayerCharacter(member) && actorPartyId(member) === actorPartyId(actor) && actorIsUp(member)));
}

function recoverySpawn(battle,map,actor,partyId) {
  const allies = battle.actors.filter(actor => isPlayerCharacter(actor) && actorPartyId(actor) === partyId &&
    actorIsUp(actor) && occupies(actor) && (actor.sceneKey ?? map.key) === map.key);
  const hostiles = battle.actors.filter(actor => actor.side === "hostile" && actorIsUp(actor) && occupies(actor));
  const stand = spot => canStand(battle,actor,spot.x,spot.y,map);
  const safe = spot => stand(spot) && hostiles.every(hostile => distanceFt(spot,hostile) > 5);
  const byParty = allies.map(ally => cellsNearSpawn(ally,map,spot => safe(spot) && lineClear(battle,ally,spot,map,{vision:true}),3)).find(Boolean);
  const region = startingRegion(map);
  const arrival = defaultSpawn(battle) ?? (region && regionCells(map,region).find(safe));
  let entrance = arrival && cellsNearSpawn(arrival,map,safe);
  if (!entrance && !allies.length) {
    for (let y=0; y<map.rows && !entrance; y++) {
      for (let x=0; x<map.cols; x++) if (safe({x,y})) { entrance={x,y}; break; }
    }
  }
  const spawn = byParty ?? entrance ??
    (allies.length ? cellsNearSpawn(allies[0],map,stand,3) : null);
  if (!spawn) throw new Error("There’s no safe place to rejoin here. Return to the tavern to regroup.");

  return spawn;
}

function joinAfterRecovery(battle,actor,random) {
  if (!battle.round) return;
  joinInitiative(battle,actor,random);
  (battle.sharedEnded ??= {})[actor.id] = true;
}

/** Free resurrection for the demo. Keeps the original character and room ledger. */
export function resurrectFallenCharacter(battle,map,fallenId,{controller,shared=true,random=Math.random}={}) {
  const fallen = fallenSeats(battle,controller,shared).find(actor=>actor.id===fallenId);
  if (!fallen) throw new Error("Only the player who holds this fallen character’s seat can resurrect them.");
  if (battle.movement || battle.classReaction) throw new Error("Finish the pending reaction before resurrecting.");
  const spawn = recoverySpawn(battle,map,fallen,actorPartyId(fallen));
  for (const carrier of battle.actors) {
    if (carrier.carrying===fallen.id) carrier.carrying=null;
    if (carrier.dragging===fallen.id) carrier.dragging=null;
  }
  Object.assign(fallen,{dead:false,carriedBy:null,draggedBy:null,prone:false,sceneKey:map.key});
  delete fallen.altitudeFt;
  delete fallen.absoluteAltitudeFt;
  delete fallen.onDeck;
  delete fallen.finalBlow;
  heal(fallen,fallen.maxHp);
  placeToken(battle,fallen,spawn.x,spawn.y,map);
  fallen.resurrectedAt = Math.max(Date.now(),(fallen.defeatedAt ?? 0)+1);
  joinAfterRecovery(battle,fallen,random);
  log(battle,fallen.name+" returns to life.");
  return fallen;
}

export function replaceFallenCharacter(battle, map, fallenId, replacement, {controller, shared = true, random = Math.random} = {}) {
  const fallen = fallenSeats(battle,controller,shared).find(actor=>actor.id===fallenId);
  if (!fallen) throw new Error("That character’s seat has already been filled or belongs to someone else.");
  if (!actorIsUp(replacement) || !isPlayerCharacter(replacement) || battle.actors.some(actor=>actor.id===replacement.id)) {
    throw new Error("Choose a living character who is available to join.");
  }
  if (battle.movement || battle.classReaction) throw new Error("Finish the pending reaction before rejoining.");

  const partyId = actorPartyId(fallen);
  const spawn = recoverySpawn(battle,map,replacement,partyId);
  assignParty(replacement,partyId);
  replacement.sceneKey = map.key;
  placeToken(battle,replacement,spawn.x,spawn.y,map);
  replacement.replacementFor = fallen.id;
  fallen.replacedBy = replacement.id;
  if (shared) {
    fallen.fallenController = controller;
    delete battle.controllers[fallen.id];
    battle.controllers[replacement.id] = controller;
  }
  battle.actors.push(replacement);
  joinAfterRecovery(battle,replacement,random);
  log(battle,replacement.name + " joins the party after " + fallen.name + "’s death.");
  return replacement;
}
