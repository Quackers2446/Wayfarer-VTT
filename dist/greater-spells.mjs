// The spells that bend the rules around them: Polymorph, Time Stop, Antimagic Field, Wish and the great resurrections.
import {applyDamage, endConcentration, heal, log, rollDice, savingThrow} from './combat.mjs';
import {spaceDistance as distanceFt} from './actor-space.mjs';
import {syncStatusHp} from './conditions.mjs';
import {applyPolymorph} from './wild-shape.mjs';
import {forms} from './wild-shape-forms.mjs';
import {addGold} from './coin-purse.mjs';
import {curableConditions, restoreCondition} from './spell-recovery.mjs';
import {exhaustionLevel, setExhaustion} from './survival.mjs';
import {builtinList, builtinRule} from './spell-library/index.mjs';
import {DISGUISES} from './utility-spells.mjs';
import {eyebite, graspingVine, levitate, telekinesis} from './held-spells.mjs';

const error = message => {throw new Error(message);};
const forever = Number.MAX_SAFE_INTEGER;

// ── Antimagic Field ──
/** Marks everyone standing within 10 ft of an Antimagic Field; modsOf ignores their spell effects while marked. */
export function syncAntimagic(battle) {
  const fields = battle.actors.filter(actor => actor.concentration?.name === 'Antimagic Field' && !actor.dead && actor.x != null);
  for (const actor of battle.actors) {
    const inside = fields.some(field => (field.sceneKey ?? null) === (actor.sceneKey ?? null) && distanceFt(field, actor) <= 10);
    if (inside) actor.antimagic = true;
    else if (actor.antimagic) delete actor.antimagic;
  }
}

/** A magic weapon is only a weapon inside the field. */
export function mundaneWeapon(weapon) {
  const plus = Number(String(weapon.name).match(/\+([1-3])\b/)?.[1] ?? 0);
  if (!plus) return weapon;
  const damage = String(weapon.damage).replace(/\+\s*(\d+)/, (_, flat) => flat - plus > 0 ? '+' + (flat - plus) : '');
  return {...weapon, bonus: weapon.bonus - plus, damage, magical: false};
}

// ── Time Stop ──
const frozen = 'Frozen in time';
const witnessed = (battle, caster) => JSON.stringify(battle.actors.filter(actor => actor !== caster)
  .map(actor => [actor.id, actor.hp, actor.tempHp, actor.dead, actor.prone, actor.x, actor.y, actor.conditions]));

export function endTimeStop(battle) {
  if (!battle.timeStop) return;
  delete battle.timeStop;
  for (const actor of battle.actors) if (actor.conditions) actor.conditions = actor.conditions.filter(entry => entry.name !== frozen);
  log(battle, 'Time starts moving again.');
}

/** Runs one of the stopped caster's deeds; affecting anyone else ends the spell. */
export function duringTimeStop(battle, caster, deed) {
  if (battle.timeStop?.caster !== caster.id) return deed();
  const before = witnessed(battle, caster);
  const known = new Set(battle.actors.map(actor => actor.id));
  const result = deed();
  if (battle.timeStop && witnessed({actors: battle.actors.filter(actor => known.has(actor.id))}, caster) !== before) endTimeStop(battle);
  return result;
}

/** True when the caster's turn simply starts over instead of passing on. */
export function extendTimeStop(battle, actor, restartTurn) {
  const stop = battle.timeStop;
  if (!stop || stop.caster !== actor?.id) return false;
  if (stop.turns <= 0 || !(actor.hp > 0)) {endTimeStop(battle); return false;}
  stop.turns -= 1;
  restartTurn();
  actor.reactionUsed = false;
  log(battle, actor.name + ' takes another turn while time stands still (' + stop.turns + ' more).');
  return true;
}

// ── Polymorph ──
const challenge = value => {
  const text = String(value?.cr ?? value ?? '');
  const [top, bottom] = text.split('/').map(Number);
  return bottom ? top / bottom : Number(text) || 0;
};
export const polymorphLimit = target => target?.side === 'party' || target?.cr == null ? target?.level ?? 1 : challenge(target.cr);
export const beastForms = target => Object.entries(forms)
  .filter(([, form]) => !form.elemental && form.stats.creatureType === 'beast' && form.cr <= (target ? polymorphLimit(target) : 20))
  .sort(([, a], [, b]) => b.cr - a.cr || a.name.localeCompare(b.name));

function polymorph({battle, caster, target, options, random}) {
  if (!target || target.dead || !(target.hp > 0)) error('Polymorph needs a living creature with hit points.');
  if (target.wildShape) error(target.name + ' is already in another shape.');
  if (/shapechanger/i.test(String(target.creatureType)) || (target.traits ?? []).some(trait => /shapechanger/i.test(trait.name))) {
    log(battle, target.name + ' is a shapechanger; Polymorph cannot hold it.');
    return;
  }
  const available = beastForms(target);
  const chosen = options.beast ? available.find(([id]) => id === options.beast) : available[0];
  if (!chosen) error('Choose a beast no stronger than ' + target.name + '.');
  if (target.side !== caster.side && savingThrow(target, 'wis', {battle, dc: caster.spellDC, random}).saved) {
    log(battle, target.name + ' resists the change.');
    return;
  }
  const [id, form] = chosen;
  if (target.concentration) endConcentration(battle, target);
  applyPolymorph(target, id, form, caster.id, (battle.elapsed ?? 0) + 3600);
  log(battle, target.name + ' becomes ' + (/^[aeiou]/i.test(form.name) ? 'an ' : 'a ') + form.name + '.');
}

// ── Wish ──
const wishResistances = ['acid', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'poison', 'psychic', 'radiant', 'thunder'];
export const wishChoices = () => [
  ['heal', 'Restore the whole party'],
  ['wealth', 'Create 25,000 gp of treasure'],
  ...wishResistances.map(type => ['resist:' + type, 'Grant the party resistance to ' + type]),
  ['other', 'Something else (the table decides)'],
  ...builtinList().filter(rule => rule.level <= 8 && rule.edition === '2014')
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
    .map(rule => ['spell:' + rule.reference, 'Duplicate ' + rule.name + ' (level ' + rule.level + ')']),
];

function wish({battle, caster, options, random}) {
  const choice = String(options.wish ?? 'heal');
  const party = battle.actors.filter(actor => actor.side === caster.side && !actor.dead && (actor.sceneKey ?? null) === (caster.sceneKey ?? null));
  if (choice.startsWith('spell:')) {
    const rule = builtinRule(choice.slice(6));
    if (!rule || rule.level > 8) error('Wish duplicates a spell of 8th level or lower.');
    const entry = {name: rule.name, key: 'wish:' + rule.reference, reference: rule.reference, edition: rule.edition, level: rule.level,
      source: rule.source, grantedBy: 'Wish', prepared: true, castUsage: {rank: rule.level, wish: true, atWill: true}};
    caster.spells = [...(caster.spells ?? []).filter(spell => !spell.castUsage?.wish), entry];
    log(battle, caster.name + ' wishes for ' + rule.name + '. Cast it now: it needs no slot, action or materials.');
    return;
  }
  if (choice === 'heal') {
    for (const actor of party.slice(0, 20)) {
      for (const entry of curableConditions(actor, ['Charmed', 'Petrified', 'Curse', 'Ability reduction', 'HP maximum reduction'])) restoreCondition(actor, entry);
      setExhaustion(actor, exhaustionLevel(actor) - 1);
      syncStatusHp(actor);
      heal(actor, actor.maxHp);
    }
    log(battle, 'The wish restores the party to full health.');
  } else if (choice === 'wealth') {
    caster.currency = addGold(caster.currency, 25000);
    caster.rewardsRevision = (caster.rewardsRevision ?? 0) + 1;
    log(battle, '25,000 gp of treasure appears before ' + caster.name + '.');
  } else if (choice.startsWith('resist:') && wishResistances.includes(choice.slice(7))) {
    const type = choice.slice(7), name = 'Wish ward (' + type + ')';
    for (const actor of party.slice(0, 10)) {
      if (!actor.conditions?.some(entry => entry.name === name)) (actor.conditions ??= []).push({name, expires: forever, mods: {resist: [type]}});
    }
    log(battle, 'The party gains lasting resistance to ' + type + ' damage.');
  } else {
    log(battle, caster.name + ' speaks a wish. The table decides how it comes true.');
  }
  // PHB: anything but duplicating a spell strains the caster.
  caster.wishStrain = true;
  if (rollDice('1d3', {random, label: 'Wish · will it ever answer again?'}).total === 1) {
    caster.wishLost = true;
    log(battle, caster.name + ' can never cast Wish again.');
  }
}

/** Until the next long rest, every levelled spell after a straining Wish burns its caster. */
export function wishStrainDamage(battle, caster, level, random) {
  if (!(level > 0)) return;
  const roll = rollDice(level + 'd10', {random, label: caster.name + ' · Wish strain'});
  applyDamage(battle, caster, roll.total, 'necrotic', false, random);
}

// Disguise Self: the face chosen in the casting form, worn until the spell ends.
function disguise({battle, caster, options}) {
  const look = DISGUISES.find(entry => entry.id === options.disguise) ?? DISGUISES[0];
  caster.conditions = (caster.conditions ?? []).filter(entry => entry.spell !== 'phb|disguise self');
  caster.conditions.push({name: 'Disguise Self', spell: 'phb|disguise self', source: caster.id, disguise: look.id, expires: (battle.elapsed ?? 0) + 3600});
  log(battle, caster.name + ' now looks like a ' + look.label.toLowerCase() + '.');
}

// Enlarge/Reduce: an unwilling creature saves; the form says which way, or allies grow and foes shrink.
function resize({battle, caster, target, options, random, map}) {
  if (!target || target.dead) error('Enlarge/Reduce needs a creature.');
  const shift = options.resize === 'reduce' ? -1 : options.resize === 'enlarge' ? 1 : target.side === caster.side ? 1 : -1;
  const word = shift > 0 ? 'Enlarged' : 'Reduced';
  if (target.side !== caster.side && savingThrow(target, 'con', {battle, dc: caster.spellDC, map, random}).saved) {
    log(battle, target.name + ' resists Enlarge/Reduce.');
    return;
  }
  (target.conditions ??= []).push({name: word, spell: 'phb|enlarge reduce', source: caster.id, concentration: caster.id,
    sizeShift: shift, expires: (battle.elapsed ?? 0) + 60,
    mods: shift > 0 ? {save: {str: 'adv'}, strengthCheckAdv: true} : {save: {str: 'dis'}, strengthCheckDis: true}});
  log(battle, target.name + ' is ' + word.toLowerCase() + '.');
}

// Spare the Dying: a dying creature stops slipping away, and stays down.
function stabilize({battle, caster, target}) {
  if (!target || target.dead || target.hp > 0) error('Spare the Dying needs a creature at 0 hit points.');
  target.stable = true;
  log(battle, caster.name + ' stabilizes ' + target.name + '.');
}

export const specialSpells = {
  levitate,
  telekinesis,
  eyebite,
  'grasping-vine': graspingVine,
  stabilize,
  disguise,
  resize,
  polymorph,
  wish,
  'time-stop': ({battle, caster, random}) => {
    if (!battle.round) {log(battle, 'Time holds still for a moment. Outside combat there is nothing to race.'); return;}
    const turns = rollDice('1d4', {random, label: 'Time Stop'}).total + 1;
    battle.timeStop = {caster: caster.id, turns};
    for (const actor of battle.actors) if (actor !== caster) (actor.conditions ??= []).push({name: frozen, expires: forever, mods: {noReactions: true}});
    log(battle, 'Time stops for everyone but ' + caster.name + ': ' + turns + ' extra turns.');
  },
  antimagic: ({battle, caster}) => {
    syncAntimagic(battle);
    log(battle, 'Magic goes quiet within 10 feet of ' + caster.name + '.');
  },
};

// ── Coming back ──
const returned = 'Returned from the Dead';
const penalty = value => ({name: returned, penalty: value, expires: forever, rollModifiers: {attack: '-' + value, save: '-' + value, check: '-' + value},
  summary: '−' + value + ' to attacks, saves and checks; one less after each long rest.'});

/** The extras Raise Dead and its bigger siblings add on top of standing the creature back up. */
export function finishResurrection(actor, revival) {
  if (exhaustionLevel(actor) >= 6) setExhaustion(actor, 5);
  if (revival.fullHp) {
    actor.conditions = (actor.conditions ?? []).filter(entry => !entry.disease && !entry.poison && !/^(poisoned|diseased?)$/i.test(entry.name));
    syncStatusHp(actor);
    actor.hp = actor.maxHp;
  }
  if (revival.penalty) actor.conditions = [...(actor.conditions ?? []).filter(entry => entry.name !== returned), penalty(revival.penalty)];
}

export function greaterSpellsLongRest(actor) {
  delete actor.wishStrain;
  if (actor.spells?.some(spell => spell.castUsage?.wish)) actor.spells = actor.spells.filter(spell => !spell.castUsage?.wish);
  const entry = actor.conditions?.find(condition => condition.name === returned);
  if (!entry) return;
  actor.conditions = actor.conditions.filter(condition => condition !== entry);
  if (entry.penalty > 1) actor.conditions.push(penalty(entry.penalty - 1));
}
