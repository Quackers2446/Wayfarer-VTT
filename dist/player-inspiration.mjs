import {castSpell,joinInitiative,rollStrike,rollStrikeAtSquare} from "./combat.mjs";
import {useClassAction} from "./class-actions.mjs";
import {createInspirationReplay,seededRollRandom} from "./inspiration-roll.mjs";
import {isCombatFoe} from "./parties.mjs";
import {splashStructures} from "./structures.mjs";

const windowMs = 20000;

export function playerRollRecipe(kind,actor,target,payload,options) {
  const {map,targets,...details} = options;
  return {kind,actorId:actor.id,targetId:target?.id,payload,options:details,targetIds:targets?.map(entry=>entry?.id)};
}

export function executePlayerRoll(battle,map,recipe,random) {
  const find = id => battle.actors.find(actor=>actor.id===id);
  const actor = find(recipe.actorId),target = find(recipe.targetId);
  if (!actor || recipe.targetId && !target) throw Error("The character or target for this roll is no longer available.");
  const options = {...recipe.options,map,targets:recipe.targetIds?.map(find)};
  if (recipe.kind === "strike") {
    if (options.guessedSquare) return rollStrikeAtSquare(battle,actor,options.guessedSquare,recipe.payload,options,random);
    const result = rollStrike(battle,actor,target,recipe.payload,options,random);
    if (isCombatFoe(actor,target)) joinInitiative(battle,target,random);
    return result;
  }
  if (recipe.kind === "spell") {
    const {spell,slot} = recipe.payload;
    const cast = castSpell(battle,actor,target,spell,slot,options,random);
    // Doors and windows in the blast take it too.
    splashStructures(battle,map,actor,spell,slot,options,random);
    return cast;
  }
  if (recipe.kind === "class") return useClassAction(battle,actor,recipe.payload,{...options,target,targets:options.targets ?? []},random);
  throw Error("This action cannot resolve a shared roll.");
}

export function hasRemoteInspiration(battle,actor) {
  const initiatingSeat = battle.controllers?.[actor.id];
  return Boolean(initiatingSeat && battle.actors.some(other=>{
    const seat = battle.controllers?.[other.id];
    return seat && seat!==initiatingSeat && !other.dead && other.inspiration && !other.inspirationArmed;
  }));
}

function makeReplay(battle,map,recipe,seed,answers) {
  const eligible = (actor,state) => Boolean(state.controllers?.[actor.id]);
  return createInspirationReplay(eligible,(state,random)=>executePlayerRoll(state,map,recipe,random),seededRollRandom(seed),answers);
}

function finishOrOffer(battle,map,replay,recipe,seed,now,preview) {
  if (preview.offer) {
    battle.playerInspiration = {id:crypto.randomUUID(),seed,recipe,answers:replay.decisions(),offer:preview.offer,
      mapKey:map.key,combatId:battle.combatId ?? null,round:battle.round,originSeat:battle.controllers?.[recipe.actorId],deadline:now+windowMs};
    return false;
  }
  delete battle.playerInspiration;
  replay.commit(battle,{validated:true});
  return true;
}

export function startPlayerInspiration(battle,map,recipe,{now=Date.now(),seed=crypto.getRandomValues(new Uint32Array(1))[0]}={}) {
  if (battle.playerInspiration) throw Error("Finish the current roll first.");
  const replay = makeReplay(battle,map,recipe,seed);
  return finishOrOffer(battle,map,replay,recipe,seed,now,replay.inspect(battle));
}

export function answerPlayerInspiration(battle,map,{answer,seat,now=Date.now()}={}) {
  const pending = battle.playerInspiration;
  if (!pending || answer===undefined && now<pending.deadline) return false;
  if (answer!==undefined && battle.controllers?.[pending.offer.actorId]!==seat) throw Error("This roll belongs to another player.");
  const {recipe,seed} = pending;
  if (pending.mapKey!==map.key || pending.round!==battle.round || pending.combatId!==(battle.combatId ?? null) ||
      pending.originSeat!==battle.controllers?.[recipe.actorId]) {
    delete battle.playerInspiration;
    return false;
  }
  const replay = makeReplay(battle,map,recipe,seed,pending.answers);
  let after;
  try {
    const preview = replay.inspect(battle);
    if (preview.offer?.key!==pending.offer.key) throw Error("The pending roll changed. Choose the action again.");
    replay.answer(now<pending.deadline && answer!==undefined ? answer : pending.offer.kind==="empowered" ? [] : false);
    after = replay.inspect(battle);
  } catch {
    delete battle.playerInspiration;
    return false;
  }
  return finishOrOffer(battle,map,replay,recipe,seed,now,after);
}
