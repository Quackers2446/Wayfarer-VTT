// Vernal Bloom in combat: Spring's Momentum, Verdant Shot and the per-turn bookkeeping both share.
// Called from combat.mjs weaponRoll (after a hit) and rollStrike (validation); custom-spells.mjs calls noteLeap;
// combat.mjs resetActorTurn calls arrowOfRenewalStart at the start of the caster's turn.
import {actorIsUp,log,keyAt,occupies,rollDice,savingThrow,addCondition,turnView,recordDamage} from './combat.mjs';
import {actorCells} from './actor-space.mjs';
import {zoneReaches} from './area-height.mjs';
import {adventureBoard} from './adventure-triggers.mjs';
import {ruleKey} from './rules-library.mjs';
import {untilStamp} from './custom-spells.mjs';
import {autoFailsSave} from './conditions.mjs';
import {withActionEvent} from './action-events.mjs';
import {resolveSpellAnimation,spellVisualEvent} from './spell-animation-library.mjs';
import {hasVernalbloom,isVernalbloomWeapon,vernalbloomResources} from './vernalbloom.mjs';

// One key per creature per round; stamps on the actor reset themselves when the key changes.
export const turnKey = (battle, actor) => (battle.combatId ? battle.combatId + '|' : '') + battle.round + '|' + actor.id;

/** A leap (Bounding Step) of 10+ ft counts as the movement Spring's Momentum asks for. */
export function noteLeap(battle, actor, feet) {
  if (battle.round && feet >= 10) actor.vbLeap = turnKey(battle, actor);
}

/** True when the next hit with Vernal Bloom gets Spring's Momentum: moved 10+ ft this turn and not yet spent. */
export function momentumReady(battle, actor) {
  if (!battle?.round || !actor || actor.dead || !hasVernalbloom(actor)) return false;
  const key = turnKey(battle, actor);
  if (actor.vbMomentum === key) return false;
  return actor.vbLeap === key || (turnView(battle, actor).spent ?? 0) >= 10;
}

export const verdantDC = actor => 8 + (actor.proficiency ?? 2) + (actor.ability?.dex ?? 0);
export const verdantCharges = actor => actor.resources?.[vernalbloomResources.charges]?.current ?? 0;

/** rollStrike guard: Verdant Shot needs the bow, a ranged attack with it, and a charge. */
export function checkVerdant(attacker, weapon) {
  if (!hasVernalbloom(attacker) || !isVernalbloomWeapon(weapon)) throw new Error('Verdant Shot is fired from Vernal Bloom.');
  if (!(verdantCharges(attacker) > 0)) throw new Error('Vernal Bloom has no charges left for Verdant Shot.');
}

function cue(battle, attacker, target, name, key, run) {
  const visual = resolveSpellAnimation(key);
  return withActionEvent(battle, attacker, {
    action: name, kind: 'spell', target: target.name, targetActor: target.id, spellLevel: 0, spellReference: 'hb|' + key,
    ...spellVisualEvent(visual, attacker, target, {}),
  }, run);
}

export const meadowKey = 'arrow of renewal';

export const inMeadow = (battle, actor) => {
  if (!actor || actor.dead || !occupies(actor)) return false;
  return (battle.spellZones ?? []).some((zone) =>
    ruleKey(zone.rule?.name ?? zone.name ?? '') === meadowKey &&
    (zone.cells ?? []).some((cell) => actorCells(actor).some((c) => cell === keyAt(c.x, c.y))) && zoneReaches(battle, adventureBoard(battle), zone, actor));
};

/** At the start of the caster's turn, allies standing in their Arrow of Renewal meadow heal and shed Poisoned. */
export function arrowOfRenewalStart(battle, actor, random = Math.random) {
  if (!actor) return;
  const zones = (battle.spellZones ?? []).filter((zone) => zone.caster === actor.id && ruleKey(zone.rule?.name ?? zone.name ?? '') === meadowKey);
  for (const zone of zones) {
    for (const ally of battle.actors) {
      if (!ally || ally.dead || ally.side !== actor.side || !inMeadow(battle, ally)) continue;
      if (!ally.conditions?.length && ally.hp >= ally.maxHp) continue;
      const roll = rollDice('3d8', {random, label: 'Arrow of Renewal'});
      ally.hp = Math.min(ally.maxHp, ally.hp + roll.total);
      log(battle, 'Arrow of Renewal blossoms — ' + ally.name + ' regains ' + roll.total + ' hit points at the start of ' + actor.name + '’s turn (' + ally.hp + '/' + ally.maxHp + ').');
      if ((ally.conditions ?? []).some((entry) => entry.name === 'Poisoned')) {
        ally.conditions = ally.conditions.filter((entry) => entry.name !== 'Poisoned');
        log(battle, ally.name + ' is no longer Poisoned.');
      }
    }
  }
}

/** After a Vernal Bloom hit has dealt its damage and ordinary riders. */
export function vernalbloomHit(battle, attacker, target, weapon, {critical = false, options = {}, random = Math.random} = {}) {
  if (!isVernalbloomWeapon(weapon) || !hasVernalbloom(attacker) || options.reaction) return;
  if (battle.round && momentumReady(battle, attacker)) {
    attacker.vbMomentum = turnKey(battle, attacker);
    if (actorIsUp(target)) {
      cue(battle, attacker, target, 'Spring’s Momentum', 'springs momentum', () => {
        const roll = rollDice('1d6', {doubleDice: critical, random, label: 'Spring’s Momentum'});
        log(battle, attacker.name + ' arrives with Spring’s Momentum.');
        recordDamage(battle, target, roll.total, 'radiant', 'Spring’s Momentum ' + roll.breakdown, critical, random, attacker, {magical: true, spell: true, sameHit: true});
      });
    }
  }
  if (options.verdant && actorIsUp(target) && verdantCharges(attacker) > 0) {
    attacker.resources[vernalbloomResources.charges].current -= 1;
    cue(battle, attacker, target, 'Verdant Shot', 'verdant shot', () => {
      const dc = verdantDC(attacker);
      log(battle, attacker.name + ' spends a Vernal Bloom charge (' + verdantCharges(attacker) + ' left); vines and roots erupt around ' + target.name + '.');
      const failed = autoFailsSave(target, 'str') || !savingThrow(target, 'str', {battle,map:options.map,random,dc}).saved;
      log(battle, target.name + ' STR save vs DC ' + dc + ' · ' + (failed ? 'fails' : 'succeeds') + '.');
      const until = untilStamp(battle, 'targetEnd', attacker, target);
      const common = {source: attacker.id, spell: 'hb|verdant shot', spellLevel: 0, ...(until ? {until} : {})};
      if (failed) addCondition(battle, target, 'Restrained', until ? 12 : 6, common);
      else addCondition(battle, target, 'Snared by roots', until ? 12 : 6, {...common, statusOnly: true, mods: {speedBonus: -10}});
    });
  }
}
