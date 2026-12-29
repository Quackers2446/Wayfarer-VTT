// A preview executes synchronously on a detached battle. Only a validated replay mutates the live room.
import {markRolls,rewindRolls} from './manual-dice.mjs';
let policy;
let replayRandom;
export const scopedRollRandom = () => replayRandom ?? Math.random;
const needed = Symbol("inspiration choice");
const previews = new WeakSet();
export const previewingInspiration = battle => previews.has(battle);

export function inspirationSpendChoice(actor,result,defaultChoice) {
  const question = {kind:"inspiration",die:actor.inspiration,kept:result.kept,breakdown:result.breakdown,faces:actor.inspiration.faces};
  return policy && !actor.inspirationArmed ? policy(actor,question,defaultChoice) : defaultChoice;
}

export function empoweredDiceChoice(actor,dice,maximum) {
  return policy?.(actor,{kind:"empowered",dice,maximum},[]) ?? [];
}

export function createInspirationReplay(actorId,execute,source = Math.random,decisions = []) {
  const tape = [];
  const answers = decisions.slice();
  let offer;
  function run(battle,preview) {
    let draw = 0, roll = 0;
    const random = () => {
      if (draw === tape.length) tape.push(source());
      return tape[draw++];
    };
    const previous = policy,previousRandom=replayRandom;
    replayRandom=random;
    policy = (actor,question,defaultChoice) => {
      const eligible = typeof actorId === "function" ? actorId(actor,battle) : actor.id === actorId;
      if (!eligible) return defaultChoice;
      const current = {actorId:actor.id,...question};
      const answer = answers[roll++];
      if (answer && answer.key === JSON.stringify(current)) return answer.spend;
      if (answer || !preview) throw Error("The roll changed before it could resolve.");
      offer = {...current,key:JSON.stringify(current)};
      throw needed;
    };
    try {
      const value = execute(battle,random);
      if (roll !== answers.length) throw Error("The roll is no longer available.");
      return {value};
    } catch (error) {
      if (error === needed) return {offer};
      throw error;
    } finally {policy = previous;replayRandom=previousRandom;}
  }
  function inspect(battle) {
    const copy = structuredClone(battle);
    previews.add(copy);
    const mark = markRolls();
    try { return run(copy,true); }
    finally { rewindRolls(mark); }
  }
  return {
    inspect,
    decisions: () => answers.slice(),
    answer(spend) {answers.push({key:offer.key,spend});offer=undefined;},
    commit(battle,{validated=false}={}) {
      if (!validated && inspect(battle).offer) throw Error("This roll needs another choice.");
      return run(battle,false).value;
    },
  };
}

export function seededRollRandom(seed) {
  return () => {
    seed = (seed+0x6D2B79F5)|0;
    let value = Math.imul(seed ^ seed >>> 15, 1|seed);
    value ^= value+Math.imul(value ^ value >>> 7,61|value);
    return ((value ^ value >>> 14)>>>0)/4294967296;
  };
}
