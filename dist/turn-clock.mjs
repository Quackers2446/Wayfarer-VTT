export const TURN_START_MS=60_000;
export const TURN_ACTION_MS=20_000;

export function beginTurnClock(battle,actors,now=Date.now()) {
  if(!actors.length){delete battle.turnClock;return;}
  battle.turnClock={round:battle.round,id:[battle.combatId,battle.round,battle.turn,now].join(':'),
    deadlines:Object.fromEntries(actors.map(actor=>[actor.id,now+TURN_START_MS]))};
}

export function extendTurnClock(clock,actorId,now=Date.now()) {
  const deadline=clock?.deadlines[actorId];
  if(!Number.isFinite(deadline))return;
  clock.deadlines[actorId]=Math.min(now+TURN_START_MS,Math.max(deadline,now)+TURN_ACTION_MS);
}

export function timeLeftOnTurn(clock,actorId,now=Date.now()) {
  const deadline=clock?.deadlines[actorId];
  return Number.isFinite(deadline) ? Math.max(0,deadline-now) : null;
}
