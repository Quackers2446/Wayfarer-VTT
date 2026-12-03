import {createInspirationReplay,seededRollRandom} from "./inspiration-roll.mjs";
import {enemyTurnPending,runEnemyTurns} from "./enemy-turn.mjs";

const windowMs = 20000;

const eligible = (actor,battle) => actor.side==="party" && !actor.summoner && !actor.kennelAlly &&
  (!battle.controllers || Boolean(battle.controllers[actor.id]));

export function advanceEnemyInspiration(battle,map,{now=Date.now(),answer,seed:initialSeed}={}) {
  const pending=battle.enemyInspiration;
  if (pending && answer===undefined && pending.deadline>now) return "";
  if (!pending && (!enemyTurnPending(battle) || !battle.actors.some(actor=>eligible(actor,battle) && actor.inspiration && !actor.inspirationArmed))) {
    return runEnemyTurns(battle,map);
  }
  const seed=pending?.seed ?? initialSeed ?? crypto.getRandomValues(new Uint32Array(1))[0];
  const replay=createInspirationReplay(eligible,(state,random)=>runEnemyTurns(state,map,random),seededRollRandom(seed),pending?.answers);
  let result;
  try {
    result=replay.inspect(battle);
    if (pending) {
      if (pending.offer.key!==result.offer?.key) throw Error("The pending saving throw changed.");
      replay.answer(answer===true);
      result=replay.inspect(battle);
    }
  } catch (error) {
    if (!pending) throw error;
    delete battle.enemyInspiration;
    return advanceEnemyInspiration(battle,map,{now});
  }
  if (result.offer) {
    battle.enemyInspiration={id:crypto.randomUUID(),seed,answers:replay.decisions(),offer:result.offer,deadline:now+windowMs};
    return "";
  }
  delete battle.enemyInspiration;
  return replay.commit(battle,{validated:true});
}
