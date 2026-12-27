// DM mode: one seat runs the monsters by hand while everyone else plays their own characters.
// battle.dm holds that seat's player id ('solo' on a board nobody shares). Attacks still resolve themselves.
import {actorIsUp,currentActor,incapacitated,log,occupies} from './combat.mjs';
import {dominateSource} from './dominate.mjs';

export const dmRun=battle=>Boolean(battle?.dm);

/** Whether this viewer is the one holding the DM's seat. */
export const isDm=(battle,controller,shared)=>dmRun(battle) && (!shared || battle.dm===controller);

/**
 * Whether the game waits for the DM on this creature's turn. A monster that is down, stunned, running
 * scared or under a player's thumb still resolves itself, as it would without a DM.
 */
export function dmTakesTurn(battle,actor){
  return dmRun(battle) && actor?.side==='hostile' && actorIsUp(actor) && occupies(actor) && !incapacitated(actor) &&
    !actor.escaped && !actor.surrendered && !actor.delveAnchor && !dominateSource(actor) &&
    !actor.conditions?.some(effect=>effect.name==='Turned');
}

/** A creature the DM places can be kept off everyone else's board until it is time. */
export const unrevealed=actor=>Boolean(actor?.unrevealed) && actor.side!=='party';

export function setRevealed(battle,actor,revealed){
  if(revealed){
    delete actor.unrevealed;
    log(battle,actor.name+' appears.');
  }else actor.unrevealed=true;
}

export const dmTurnActor=battle=>{
  const actor=battle.round ? currentActor(battle) : null;
  return actor && dmTakesTurn(battle,actor) ? actor : null;
};
