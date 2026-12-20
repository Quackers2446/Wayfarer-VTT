/** PHB surprise — Stealth vs passive Perception when one side sees the other first. */

import {hasFeat} from './feats.mjs';
import { addCondition, actorIsUp, canSee, condition, d20, distanceFt, log, occupies } from "./combat.mjs";
import { actorPartyId } from "./parties.mjs";

const SURPRISE_DURATION = 6; // one combat round (advanceTime 6s)

/** Somebody busy with dice or supper notices less. */
export function passivePerception(actor) {
  return alertness(actor) - (actor?.offGuard ? 5 : 0);
}

function alertness(actor) {
  if (Number.isFinite(actor?.passivePerception)) return actor.passivePerception;
  const wis = actor?.ability?.wis ?? 0;
  const bonus = actor?.skillBonuses?.perception ?? actor?.skillBonuses?.Perception ?? wis;
  return 10 + (Number.isFinite(bonus) ? bonus : 0);
}

export function stealthModifier(actor) {
  const skill = actor?.skillBonuses?.stealth ?? actor?.skillBonuses?.Stealth;
  if (Number.isFinite(skill)) return skill;
  if (Number.isFinite(actor?.ability?.dex)) return actor.ability.dex;
  if (Number.isFinite(actor?.dex) && actor.dex >= 1 && actor.dex <= 30) {
    return Math.floor((actor.dex - 10) / 2);
  }
  return Number.isFinite(actor?.dex) ? actor.dex : 0;
}

function concealed(actor) {
  return Boolean(condition(actor, "Hidden") || condition(actor, "Invisible"));
}

/** Observer can already see the target (not hidden/invisible to them). */
export function visuallyAware(battle, map, observer, target, rangeFt = 60) {
  if (!actorIsUp(observer) || !occupies(observer) || !actorIsUp(target) || !occupies(target)) return false;
  if (concealed(target)) return false;
  if (distanceFt(observer, target) > rangeFt) return false;
  return canSee(battle, observer, target, map);
}

function factionKey(actor) {
  if (actor.side === "hostile") return "hostile";
  if (actor.side === "party") return "party:" + actorPartyId(actor);
  return actor.side + ":" + actor.id;
}

/**
 * One group Stealth total for ambushers.
 * Prefers the worst stored Hide total when every ambusher has one; otherwise rolls once
 * with the lowest Stealth modifier in the group (PHB group check).
 */
export function groupStealthCheck(battle, ambushers, random = Math.random, label = "Group Stealth") {
  const live = ambushers.filter((actor) => actorIsUp(actor) && occupies(actor));
  if (!live.length) return { total: 0, breakdown: "—", kept: 0 };
  const stored = live.map((actor) => {
    const hidden = condition(actor, "Hidden");
    const invisible = condition(actor, "Invisible");
    const total = hidden?.stealth ?? invisible?.stealth;
    return Number.isFinite(total) ? total : null;
  });
  if (stored.every((value) => value != null)) {
    const total = Math.min(...stored);
    log(battle, label + " " + total + " (from Hide).");
    return { total, breakdown: String(total), kept: total };
  }
  const bonus = Math.min(...live.map(stealthModifier));
  const check = d20(bonus, { random, label });
  log(battle, label + " " + check.breakdown + " = " + check.total + " (one check for the group).");
  return check;
}

function applySurpriseTo(battle, victims, stealthTotal, awareIds) {
  const surprised = [];
  const surprisedIds = [];
  for (const actor of victims) {
    if (awareIds.has(actor.id)) {
      log(battle, actor.name + " is not surprised (already aware of the threat).");
      continue;
    }
    const passive = passivePerception(actor);
    if (hasFeat(actor,'Alert')) {
      log(battle, actor.name + " is not surprised (Alert).");
    } else if (passive < stealthTotal) {
      addCondition(battle, actor, "Surprised", SURPRISE_DURATION);
      surprised.push(actor.name + " (passive " + passive + ")");
      surprisedIds.push(actor.id);
    } else {
      log(battle, actor.name + " is not surprised (passive Perception " + passive + " ≥ " + stealthTotal + ").");
    }
  }
  if (surprised.length) {
    log(battle, "Surprised: " + surprised.join(", ") + " — they lose their first turn.");
  }
  return surprisedIds;
}

/**
 * Resolve surprise for an encounter that is about to start (or just started).
 * A faction that is concealed (Hidden/Invisible) and unseen can surprise the other;
 * creatures who already noticed the threat (or had clear visual) are not surprised.
 *
 * @returns {{surprised: boolean, surprisedIds: string[], checks: object[]}}
 */
export function resolveEncounterSurprise(battle, map, participantIds, {
  random = Math.random,
  noticed = false,
  initiator = null,
  awareIds = null,
  denySurpriseFrom = null,
} = {}) {
  const ids = participantIds instanceof Set ? participantIds : new Set(participantIds ?? []);
  const actors = (battle.actors ?? []).filter((actor) => ids.has(actor.id) && occupies(actor) && actorIsUp(actor));
  if (actors.length < 2) return { surprised: false, surprisedIds: [], checks: [] };

  const aware = new Set(awareIds ?? []);
  if (map?.key==='wdmm-dungeon-level') {
    for (const actor of actors) {
      const warnedWatch=battle.flags?.wdmm_worgs_eye_alerted && ['08c','08e','090'].includes(actor.origin);
      const alertedPost=battle.flags?.wdmm_big_ears_alerted && ['0d1','0d2','0d4'].includes(actor.origin);
      const sensesIntent=actor.statName==='Bugbear' && (actor.wdmmSentry || actor.origin==='08e' ||
        actor.origin==='0d1' && actor===battle.actors.find(entry=>entry.origin==='0d1' && entry.statName==='Bugbear'));
      if (warnedWatch || alertedPost || sensesIntent) aware.add(actor.id);
    }
  }
  if (noticed && initiator) {
    // Engaging party already spotted the foes.
    for (const actor of actors) {
      if (actor.side === initiator.side && actorPartyId(actor) === actorPartyId(initiator)) aware.add(actor.id);
    }
  }

  const factions = new Map();
  for (const actor of actors) {
    const key = factionKey(actor);
    if (!factions.has(key)) factions.set(key, []);
    factions.get(key).push(actor);
  }
  const keys = [...factions.keys()];
  const checks = [];
  const surprisedIds = [];
  const deny = denySurpriseFrom instanceof Set ? denySurpriseFrom : new Set(denySurpriseFrom ?? []);

  for (const key of keys) {
    if (deny.has(key) || (key.startsWith("party:") && deny.has("party")) || (key === "hostile" && deny.has("hostile"))) {
      continue;
    }
    const ambushers = factions.get(key);
    const concealedHere = ambushers.filter(concealed);
    if (!concealedHere.length) continue;

    for (const otherKey of keys) {
      if (otherKey === key) continue;
      const victims = factions.get(otherKey);
      // Already have clear visual on a revealed member of the ambushing side?
      const sawOpen = victims.some((viewer) =>
        ambushers.some((foe) => visuallyAware(battle, map, viewer, foe)));
      if (sawOpen) continue;
      // Any victim already marked aware (spotted the ambush earlier)?
      const unaware = victims.filter((victim) => !aware.has(victim.id));
      if (!unaware.length) continue;

      const label = (ambushers[0]?.side === "hostile" ? "Enemy" : ambushers[0]?.name || "Ally") + " Stealth";
      const check = groupStealthCheck(battle, concealedHere.length ? concealedHere : ambushers, random, label);
      checks.push({ from: key, against: otherKey, total: check.total });
      surprisedIds.push(...applySurpriseTo(battle, unaware, check.total, aware));
    }
  }

  if (!checks.length) {
    // Quiet on ordinary open fights; only note when a Hide was broken before the drop.
    if (actors.some(concealed)) log(battle, "No surprise — the ambush was already compromised.");
  } else if (!surprisedIds.length) {
    log(battle, "No one is surprised.");
  }

  return { surprised: surprisedIds.length > 0, surprisedIds, checks };
}
