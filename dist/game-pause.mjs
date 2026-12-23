/** Wall-clock time for prompts that should keep their remaining time during a pause. */
export function gameplayTime(battle, now = Date.now()) {
  return (battle?.pausedAt ?? now) - (battle?.pausedMs ?? 0);
}

export function setGameplayPaused(battle, paused, now = Date.now()) {
  if (paused === Boolean(battle.pausedAt)) return false;
  if (paused) {
    battle.pausedAt = now;
    return true;
  }
  const duration = Math.max(0, now - battle.pausedAt);
  delete battle.pausedAt;
  battle.pausedMs = (battle.pausedMs ?? 0) + duration;
  const deadlines = battle.turnClock?.deadlines ?? {};
  for (const id of Object.keys(deadlines)) {
    if (Number.isFinite(deadlines[id])) deadlines[id] += duration;
  }
  for (const offer of [battle.playerInspiration, battle.enemyInspiration]) {
    if (Number.isFinite(offer?.deadline)) offer.deadline += duration;
  }
  return true;
}
