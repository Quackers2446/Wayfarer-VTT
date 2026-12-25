// What monsters do beyond swinging: choosing spells, legendary actions and lair actions.
import {crowding, noteTarget, noticed, spreadOrder} from './enemy-tactics.mjs';
import {
  actorIsUp, addCondition, canSee, castSpell, distanceFt, incapacitated, log, occupies, recordDamage, resolveReactionStrike,
  rollDice, saveDamageOutcome, savingThrow, supportedSpell, lineClear, keyAt, diceTerms,
} from './combat.mjs';
import {customSpellCells} from './custom-spells.mjs';
import {actorCells} from './actor-space.mjs';
import {reachOf,lifted} from './area-height.mjs';
import {recordAction, withActionEvent} from './action-events.mjs';
import {coverBonus,createCoverReader} from './combat-cover.mjs';

const foesOf = (battle, map, actor) => battle.actors.filter(entry => entry.side !== actor.side && entry.side !== 'neutral' &&
  actorIsUp(entry) && occupies(entry) && !entry.untargetable && !entry.escaped && noticed(battle,map,actor,entry));
const friendsOf = (battle, actor) => battle.actors.filter(entry => entry !== actor && entry.side === actor.side && actorIsUp(entry) && occupies(entry));

const average = formula => (diceTerms(String(formula ?? '').replace(/[a-z]+$/i, '').trim()) ?? [])
  .reduce((sum, term) => sum + term.sign * (term.faces ? term.count * (term.faces + 1) / 2 : term.flat), 0);

// ── Spellcasting ──
function slotFor(actor, spell) {
  if (spell.castUsage) {
    const pool = spell.castUsage.resource && actor.resources?.[spell.castUsage.resource];
    return !spell.castUsage.resource || pool?.current >= (spell.castUsage.cost ?? 1) ? 0 : null;
  }
  if (!spell.level) return 0;
  const rank = Object.entries(actor.slots ?? {}).map(([key, pool]) => [Number(key), pool])
    .filter(([key, pool]) => key >= spell.level && pool.current > 0).sort((a, b) => a[0] - b[0])[0]?.[0];
  return rank ?? null;
}

const touching = (cells, actor) => actorCells(actor).some(cell => cells.has(keyAt(cell.x, cell.y))) && (cells.reaches?.(actor) ?? true);
// Where a creature is, for aiming at: its square, and its level on a bridge or in the air.
const spotOf = creature => ({x: creature.x, y: creature.y, onDeck: Boolean(creature.onDeck), altitudeFt: creature.altitudeFt ?? 0});

/** Every reasonable way to use one spell right now, scored by what it would likely achieve. */
function plans(battle, map, actor, spell, slot) {
  const runtime = supportedSpell(spell.reference, battle.spellRules);
  const rule = runtime?.definition;
  if (!rule || rule.timing === 'reaction' || rule.timing === 'bonus' || rule.weaponAttack) return [];
  if (rule.concentration && actor.concentration) return [];
  const kinds = new Set(rule.effects.map(block => block.kind));
  const rank = spell.castUsage?.rank ?? (slot || spell.level);
  const damage = rule.effects.reduce((sum, block) => sum + (block.kind === 'damage' ?
    (block.damage ?? []).reduce((total, part) => total + average(part.formula), 0) : 0), 0);
  const worth = (damage || (kinds.has('effect') ? 7 * (rank + 1) : 0)) + (rank - spell.level) * 3;
  const foes = foesOf(battle, map, actor), friends = friendsOf(battle, actor);
  const out = [];
  if (kinds.has('healing')) {
    for (const ally of [actor, ...friends]) {
      const missing = ally.maxHp - ally.hp;
      if (ally.hp < ally.maxHp / 2 && distanceFt(actor, ally) <= Math.max(5, rule.range)) out.push({score: missing, target: ally});
    }
    return out;
  }
  if (!worth) return [];
  if (rule.shape === 'self') {
    // Only self spells that matter in a scrap.
    if (/mirror image|blur|fire shield/i.test(rule.name) && !actor.conditions?.some(effect => effect.spellName === rule.name) &&
        foes.some(foe => distanceFt(actor, foe) <= 10)) out.push({score: 6 * (rank + 1), target: actor});
    return out;
  }
  if (rule.shape === 'creature') {
    const attackers = crowding(battle, actor);
    for (const foe of foes) {
      if (distanceFt(actor, foe) > Math.max(5, rule.range) || !canSee(battle, actor, foe, map) || !lineClear(battle, actor, foe, map)) continue;
      if (foe.conditions?.some(effect => effect.spellName === rule.name)) continue;
      // Finishing someone off, or breaking their concentration, is worth a little extra.
      // Those extras only apply to someone the others have left alone, so casters do not join a pile-on.
      const taken = attackers(foe);
      const extra = taken ? -2 * taken : (foe.hp <= damage ? 8 : 0) + (foe.concentration && damage ? 5 : 0);
      out.push({score: Math.max(1, worth + extra), target: foe, hostile: true});
    }
    return out;
  }
  if (!map) return out;
  const aims = rule.shape === 'aura' ? [spotOf(actor)] : foes.map(spotOf);
  for (const square of aims) {
    if (rule.range > 0 && distanceFt(actor, square) > rule.range) continue;
    let cells;
    try {cells = lifted(customSpellCells(rule, actor, square, map), reachOf(battle, map, rule, actor, square));} catch {continue;}
    const hit = foes.filter(foe => touching(cells, foe)).length;
    if (!hit) continue;
    const harmed = friends.filter(friend => touching(cells, friend)).length + Number(rule.shape !== 'aura' && touching(cells, actor));
    out.push({score: worth * (hit - 1.5 * harmed), square});
  }
  return out;
}

/** Casts the most useful spell available.  Returns false when nothing is worth casting from here. */
export function castBestSpell(battle, map, actor, random = Math.random, {cantripsOnly = false, between = false} = {}) {
  if (!actor.spells?.length || incapacitated(actor)) return false;
  const options = [];
  for (const spell of actor.spells) {
    if (cantripsOnly && spell.level) continue;
    const slot = slotFor(actor, spell);
    if (slot == null) continue;
    for (const plan of plans(battle, map, actor, spell, slot)) if (plan.score > 0) options.push({...plan, spell, slot});
  }
  const spread = spreadOrder(crowding(battle, actor));
  options.sort((a, b) => b.score - a.score || b.spell.level - a.spell.level || (a.hostile && b.hostile ? spread(a.target, b.target) : 0));
  for (const {spell, slot, target, square, hostile} of options.slice(0, 6)) {
    try {
      if (between) battle.legendaryCast = actor.id;
      castSpell(battle, actor, target ?? null, spell, slot, {map, ...(square ? {square} : {})}, random);
      if (hostile) noteTarget(battle, actor, target, {ownTurn: !between});
      return true;
    } catch { /* The rule refused this aim; try the next best. */ } finally {
      delete battle.legendaryCast;
    }
  }
  return false;
}

// ── Prose blasts ──
function blast(battle, actor, action, map, random) {
  const foes = foesOf(battle, map, actor);
  let centre = actor;
  if (action.reach) {
    const within = foes.filter(foe => distanceFt(actor, foe) <= action.reach);
    if (!within.length) return 0;
    centre = within.map(foe => ({foe, near: within.filter(other => distanceFt(foe, other) <= action.radius).length}))
      .sort((a, b) => b.near - a.near)[0].foe;
  }
  const caught = foes.filter(foe => distanceFt(centre, foe) <= action.radius && lineClear(battle,centre,foe,map));
  if (!caught.length) return 0;
  const rolled = action.damage ? rollDice(action.damage, {random, label: action.name ?? actor.name}) : null;
  const reader=map && action.save==='dex' ? createCoverReader(battle,map) : null;
  for (const target of caught) {
    const extra=reader ? coverBonus(battle,map,centre,target,undefined,{reader}) : 0;
    const save = savingThrow(target, action.save, {battle, dc: action.dc, map, random, extra, damaging: Boolean(rolled), frighten: action.condition === 'Frightened'});
    log(battle, target.name + ' ' + action.save.toUpperCase() + ' save ' + save.total + ' vs DC ' + action.dc + (save.saved ? ', succeeds.' : ', fails.'));
    if (rolled) {
      const {scale} = saveDamageOutcome(target, action.save, save, action.half);
      if (scale) recordDamage(battle, target, Math.floor(rolled.total * scale), action.type, rolled.breakdown, false, random, actor, {magical: true, map});
    }
    if (action.condition && !save.saved && actorIsUp(target)) {
      if (action.condition === 'Prone') target.prone = true;
      else addCondition(battle, target, action.condition, 12, {source: actor.id, repeatSave: action.save, dc: action.dc});
    }
  }
  return caught.length;
}

// ── Legendary actions ──
function legendaryOption(battle, actor, action, map) {
  if (action.cost > actor.legendary.points) return null;
  const foes = foesOf(battle, map, actor);
  if (action.kind === 'blast') {
    const hit = foes.filter(foe => distanceFt(actor, foe) <= (action.reach || action.radius)).length;
    return hit ? {action, score: (hit >= 2 ? 3 * hit : 1) / action.cost} : null;
  }
  if (action.kind === 'cantrip') return actor.spells?.some(spell => !spell.level) ? {action, score: 1.5} : null;
  if (action.kind === 'spell') return actor.spells?.length && foes.length ? {action, score: 4 / action.cost} : null;
  if (action.kind === 'attack') {
    const weapon = action.weapon ?? actor.attacks.find(entry => entry.name.toLowerCase() === String(action.uses).toLowerCase());
    if (!weapon) return null;
    const range = weapon.normalRange || weapon.reach || 5;
    const target = foes.filter(foe => distanceFt(actor, foe) <= range && lineClear(battle, actor, foe, map))
      .sort(spreadOrder(crowding(battle, actor, {includeSelf: true})))[0];
    return target ? {action, target, weapon, score: 2 / action.cost} : null;
  }
  return null;
}

/** After another creature's turn, each legendary creature may spend one of its actions. */
export function runLegendaryActions(battle, justActed, map, random = Math.random) {
  if (!battle.round) return;
  for (const actor of battle.actors) {
    if (actor === justActed || !actor.legendary?.points || !actorIsUp(actor) || !occupies(actor) || incapacitated(actor) || actor.surrendered) continue;
    if (!battle.order.includes(actor.id)) continue;
    const best = actor.legendary.actions.map(action => legendaryOption(battle, actor, action, map)).filter(Boolean)
      .sort((a, b) => b.score - a.score)[0];
    if (!best) continue;
    const {action, target, weapon} = best;
    actor.legendary.points -= action.cost;
    log(battle, actor.name + ' uses a legendary action: ' + action.name + '.');
    if (action.kind === 'attack') {
      noteTarget(battle, actor, target, {ownTurn: false});
      resolveReactionStrike(battle, actor, target, weapon, {reaction: true, map}, random);
    } else if (action.kind === 'cantrip') rollLegendaryCantrip(battle, actor, map, random);
    else if (action.kind === 'spell') {
      // A spell cast between turns costs legendary points, not the creature's action or reaction.
      if (!castBestSpell(battle, map, actor, random, {between: true})) actor.legendary.points += action.cost;
    }
    else withActionEvent(battle, actor, {action: action.name, kind: 'ability'}, () => blast(battle, actor, action, map, random));
  }
}

function rollLegendaryCantrip(battle, actor, map, random) {
  const foes = foesOf(battle, map, actor);
  for (const spell of actor.spells.filter(entry => !entry.level)) {
    const rule = supportedSpell(spell.reference, battle.spellRules)?.definition;
    const block = rule?.effects.find(entry => entry.kind === 'damage');
    const part = block?.damage?.[0];
    if (!part) continue;
    const target = foes.filter(foe => distanceFt(actor, foe) <= Math.max(5, rule.range) && lineClear(battle, actor, foe, map))
      .sort(spreadOrder(crowding(battle, actor, {includeSelf: true})))[0];
    if (!target) continue;
    noteTarget(battle, actor, target, {ownTurn: false});
    const dice = (actor.level >= 17 ? 4 : actor.level >= 11 ? 3 : actor.level >= 5 ? 2 : 1);
    const formula = part.scaleWithCaster ? String(part.formula).replace(/^\d*d/i, dice + 'd') : part.formula;
    if (block.save) {
      const extra=block.save==='dex' && !rule.ignoresCover ? coverBonus(battle,map,actor,target) : 0;
      const save = savingThrow(target, block.save, {battle, dc: actor.spellDC, map, random, extra, damaging: true});
      if (!save.saved) {
        const roll = rollDice(formula, {random, label: rule.name});
        recordDamage(battle, target, roll.total, part.type, roll.breakdown, false, random, actor, {magical: true, spell: true, map});
      }
      log(battle, target.name + ' ' + (save.saved ? 'resists ' : 'is struck by ') + rule.name + '.');
    } else resolveReactionStrike(battle, actor, target, {name: rule.name, bonus: actor.spellAttack, damage: formula, type: part.type,
      normalRange: rule.range, longRange: rule.range, spellAttack: true, magical: true}, {reaction: true, map}, random);
    return;
  }
}

// ── Lair actions ──
/** Initiative count 20, taken here at the top of each round; the same effect never twice running. */
export function runLairActions(battle, map, random = Math.random) {
  for (const actor of battle.actors) {
    if (!actor.lairActions?.length || !actor.inLair || !actorIsUp(actor) || !occupies(actor) || incapacitated(actor) || !battle.order.includes(actor.id)) continue;
    const choices = actor.lairActions.map((action, index) => ({action, index})).filter(entry => entry.index !== actor.lastLair || actor.lairActions.length === 1);
    const start = Math.floor(random() * choices.length);
    for (let step = 0; step < choices.length; step++) {
      const {action, index} = choices[(start + step) % choices.length];
      const reach = action.reach || Math.max(action.radius, 30);
      if (!foesOf(battle, map, actor).some(foe => distanceFt(actor, foe) <= reach)) continue;
      log(battle, actor.name + '’s lair stirs.');
      recordAction(battle, actor, {action: 'Lair action'});
      blast(battle, actor, {...action, name: 'Lair action', reach}, map, random);
      actor.lastLair = index;
      break;
    }
  }
}
