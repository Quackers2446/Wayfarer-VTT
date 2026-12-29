// Who can answer a roll while the DM holds it. A choice made here is not cast on the spot: the action runs
// again and the reaction fires where the rules put it, so a Shield turns the hit before any damage is rolled.
import {armedOf, acGain, manualReactionOptions, reactionSpells, silveryBarbsRef} from './reactions.mjs';
import {canReact} from './conditions.mjs';
import {actorIsUp, canTakeTurn} from './combat.mjs';
import {customSpellRule} from './spell-rule-store.mjs';
import {sameParty} from './parties.mjs';

const foes = (a, b) => Boolean(a && b) && (a.side !== b.side || a.side === 'party' && !sameParty(a, b));
export const choiceKey = choice => choice.actor + '|' + (choice.inspiration ? 'inspiration' : choice.reference);

/** The kept die and whether the roll, as it stands, hits or saves. */
function standing(hold, {mode, dice}) {
  const kept = mode === 'advantage' ? Math.max(...dice) : mode === 'disadvantage' ? Math.min(...dice) : dice[0];
  const total = kept + (hold.modifier ?? 0), {ac, dc} = hold.against ?? {};
  return {kept, total,
    hits: ac != null && kept !== 1 && (kept === 20 || total >= ac),
    saves: dc != null && total >= dc};
}

/**
 * What could be done about `hold` as it stands (`now`), by any creature `canControl` lets through.
 * `when` is 'first' for what has to be chosen before the action starts (Counterspell), else 'roll'.
 */
export function heldReactions(battle, hold, {map, canControl = () => true, now} = {}) {
  if (!battle?.round) return [];
  const find = id => battle.actors.find(actor => actor.id === id);
  const by = find(hold.by), target = find(hold.target), roller = find(hold.roller);
  const offers = [];
  const offer = (actor, entry) => {
    const choice = {actor: actor.id, actorName: actor.name, when: 'roll', ...entry};
    if (!offers.some(other => choiceKey(other) === choiceKey(choice)) && !hold.used?.includes(actor.id)) offers.push(choice);
  };
  const ask = (event, triggers, {only, when = 'roll'} = {}) => {
    for (const option of manualReactionOptions(battle, {actor: hold.by, targetActor: hold.target, ...event}, {canControl, map})) {
      if (!triggers.includes(option.trigger) || only && option.actorId !== only) continue;
      const rule = customSpellRule(option.reference, battle.spellRules);
      offer(find(option.actorId), {reference: option.reference, slot: option.slot, name: option.name, trigger: option.trigger,
        ac: rule ? acGain(rule) : 0, when});
    }
  };
  const d20 = hold.kind === 'd20', roll = d20 ? standing(hold, now ?? hold) : null;

  if (d20 && hold.against?.ac != null && roll.hits && target) {
    ask({kind: 'attack', outcome: roll.kept === 20 ? 'Critical hit' : 'Hit', total: roll.total, rolls: [{kept: roll.kept}]},
      ['hit'], {only: target.id});
  }
  // Damage, or a save against it: what eases the blow or answers it.
  const harm = !d20 && !/heal|temporary/i.test(hold.label) || d20 && hold.save;
  if (harm && target && foes(by, target)) ask({kind: 'attack', outcome: 'Hit'}, ['damage', 'damaged'], {only: target.id});

  // Silvery Barbs answers a foe's success.
  if (d20 && roller && (roll.hits || roll.saves)) {
    for (const actor of battle.actors) {
      if (!canControl(actor) || !foes(actor, roller) || !actorIsUp(actor) || !canReact(actor) || canTakeTurn(battle, actor)) continue;
      const known = reactionSpells(actor, battle.spellRules).find(({spell}) => (spell.reference || spell.key) === silveryBarbsRef);
      if (known) offer(actor, {reference: silveryBarbsRef, name: known.rule.name, trigger: 'success'});
    }
  }
  if (d20 && roller?.inspiration && !roller.inspirationArmed && canControl(roller)) {
    offer(roller, {inspiration: true, name: 'Bardic Inspiration (d' + roller.inspiration.faces + ')'});
  }

  // Only on an action's first roll: these have to be in place before it begins.
  if (!hold.step) {
    const spell = by?.spells?.find(entry => entry.name === hold.action);
    if (spell) ask({kind: 'spell', action: hold.action, spellLevel: spell.level}, ['spellCast'], {when: 'first'});
    if (/magic missile/i.test(hold.action ?? '')) ask({kind: 'spell', action: hold.action}, ['magicMissile'], {when: 'first'});
    if (/falling/i.test(hold.label)) ask({kind: 'fall'}, ['falling'], {when: 'first'});
  }
  return offers;
}

/** Reactions armed beforehand that will raise the target's AC against this hit on their own. */
export function armedShields(battle, hold) {
  const target = battle?.actors.find(actor => actor.id === hold.target);
  if (!target || hold.against?.ac == null || !canReact(target)) return [];
  return armedOf(target).flatMap(entry => {
    const rule = customSpellRule(entry.reference, battle.spellRules);
    const ac = rule?.timing === 'reaction' && [rule.reactionTrigger].flat().includes('hit') ? acGain(rule) : 0;
    return ac ? [{actor: target.id, actorName: target.name, name: rule.name, ac, armed: true}] : [];
  });
}
