// Reading a 5etools stat block: the traits, legendary and lair actions and spell lists that
// combat.mjs and monster-actions.mjs act on.  Parsing only; nothing here changes a battle.
import {builtinRule} from './spell-library/index.mjs';

const text = value => typeof value === 'string' ? value : Array.isArray(value) ? value.map(text).join(' ') :
  value ? text([value.entries, value.items, value.entry]) : '';
const plain = value => text(value).replace(/\{@(?:dc) (\d+)[^}]*\}/g, 'DC $1').replace(/\{@hit \+?(\d+)[^}]*\}/g, '+$1')
  .replace(/\{@\w+ ([^|}]+)[^}]*\}/g, '$1').replace(/\{@\w+\}/g, '');
const abilities = {strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha'};
const damageTypes = 'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder';
const conditions = 'blinded|charmed|deafened|frightened|grappled|paralyzed|poisoned|prone|restrained|stunned';

// ── Traits, read on demand so creatures already standing in a saved room have them too ──
const trait = (actor, pattern) => (actor?.traits ?? actor?.trait ?? []).find?.(entry => pattern.test(entry?.name ?? ''));

/** What an attack's own wording does beyond damage: grapples, knockdowns, poisons, draining and petrifying.
 *  `onHit` is resolved by monsterHit; a knockdown uses the attack's proneDC. */
export function attackEffect(action, reach = 5) {
  const written = (action.entries ?? []).filter(entry => typeof entry === 'string').join(' ');
  const body = plain(written.split('{@h}')[1] ?? '');
  const onHit = {};
  const proneDC = Number(body.match(/DC (\d+) Strength saving throw or be (?:[^.]*? and )?knocked prone/i)?.[1]) || null;

  // A grapple the creature may choose in place of damage is left to whoever runs it.
  const grapple = !/instead of (?:dealing|de)/i.test(body) && body.match(/(?:target|it) is grappled \(escape DC (\d+)\)/i);
  if (grapple) {
    Object.assign(onHit, {hold: Number(grapple[1]), reach, maxSize: body.match(/(Medium|Large) or smaller/i)?.[1][0].toUpperCase() ?? 'G'});
    if (/restrained/i.test(body)) onHit.restrain = true;
    const stuns = body.match(/DC (\d+) Intelligence saving throw or be stunned until this grapple ends/i);
    if (stuns) onHit.holdStuns = Number(stuns[1]);
  }

  const drinks = body.match(/plus \d+ \((\d+d\d+)\) necrotic damage\. The target's hit point maximum is reduced by an amount equal to the necrotic damage/i);
  if (drinks) Object.assign(onHit, {necrotic: drinks[1], feeds: /regains hit points equal/i.test(body)});

  const save = body.match(/DC (\d+) (Strength|Dexterity|Constitution|Wisdom) saving throw/i);
  if (save) {
    const rest = body.slice(save.index);
    const effect = {};
    const state = rest.match(/(?:or be|and become) (?:magically )?(poisoned|paralyzed|frightened)(?: for (\d+) (minute|hour)| until the end of [^.]*?next turn)/i);
    // Poison that also paralyzes is read as poisonParalysisDC.
    if (state && !/poisoned for 1 minute\.[^.]{0,40}(?:target|creature) is (?:also )?paralyzed/i.test(rest)) {
      effect.condition = state[1][0].toUpperCase() + state[1].slice(1).toLowerCase();
      if (state[2]) effect.seconds = Number(state[2]) * (state[3].toLowerCase() === 'hour' ? 3600 : 60);
      else effect.untilNextTurn = true;
      if (/repeat the saving throw/i.test(rest)) effect.repeat = true;
      if (/can't regain hit points/i.test(rest)) effect.noHealing = true;
      if (/fails by 5 or more[^.]*unconscious/i.test(rest)) effect.sleepBy = 5;
      if (/other than an elf or undead/i.test(body)) effect.sparesElvesAndUndead = true;
    }
    // "or take 10 (3d6) poison damage"; the half-on-a-save venoms are read as poisonSave.
    const hurt = rest.match(/or take \d+ \((\d+d\d+(?: ?\+ ?\d+)?)\) (\w+) damage/i);
    if (hurt) Object.assign(effect, {saveDamage: hurt[1], saveType: hurt[2].toLowerCase()});
    if (/(?:have its )?hit point maximum (?:is )?reduced by an amount equal to the damage/i.test(rest)) effect.drain = true;
    if (/against being magically petrified/i.test(rest)) effect.petrify = true;
    if (Object.keys(effect).length) Object.assign(onHit, effect, {save: save[2].slice(0, 3).toLowerCase(), dc: Number(save[1])});
  }
  return {proneDC, ...(Object.keys(onHit).length ? {onHit} : {})};
}

export const hasMagicResistance = actor => Boolean(actor?.magicResistance || trait(actor, /^Magic Resistance$/i));
export const hasUndeadFortitude = actor => Boolean(trait(actor, /^Undead Fortitude$/i));

export function legendaryResistanceMax(actor) {
  if (Number.isFinite(actor?.legendaryResistance)) return actor.legendaryResistance;
  const entry = trait(actor, /^Legendary Resistance/i);
  return entry ? Number(entry.name.match(/\((\d+)\/Day/i)?.[1] ?? 3) : 0;
}

export function regeneration(actor) {
  const entry = trait(actor, /^Regeneration$/i);
  if (!entry) return null;
  const body = plain(entry.entries);
  const amount = Number(body.match(/regains (\d+) hit points/i)?.[1]);
  if (!amount) return null;
  const stops = body.match(/takes ((?:(?:acid|cold|fire|lightning|necrotic|radiant|thunder)(?:,? or |, )?)+) damage/i)?.[1] ?? '';
  return {amount, stoppedBy: stops.toLowerCase().match(new RegExp(damageTypes, 'g')) ?? [],
    // A troll keeps coming back from 0; most others need a hit point left.
    fromZero: /dies only if it starts its turn with 0 hit points/i.test(body)};
}

/** At 0 hit points but not finished: it will stand up on its turn unless the right damage stopped it. */
export const regeneratingDown = actor => Boolean(actor && !actor.dead && actor.hp === 0 && !actor.knockedOut &&
  (actor.rebirthPending || !actor.regenStopped && regeneration(actor)?.fromZero));

// ── Area effects written as prose (legendary and lair actions) ──
export function parseBlast(body) {
  const save = body.match(/DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i);
  if (!save) return null;
  const damage = body.match(new RegExp('\\((\\d+d\\d+(?: ?[+−-] ?\\d+)?)\\) (' + damageTypes + ')', 'i'));
  const condition = body.match(new RegExp('\\b(?:be|is|become|becomes|be knocked|knocked) (' + conditions + ')\\b', 'i'))?.[1];
  if (!damage && !condition) return null;
  const range = Number(body.match(/within (\d+) feet of (?:it|the)\b/i)?.[1] ?? body.match(/(\d+)-foot[- ]radius/i)?.[1] ?? 15);
  return {
    dc: Number(save[1]), save: abilities[save[2].toLowerCase()], radius: range,
    // "a point it can see within 120 feet": the blast is placed, not centred on the creature.
    reach: Number(body.match(/(?:see|point)[^.]*?within (\d+) feet/i)?.[1]) || 0,
    ...(damage ? {damage: damage[1].replace(/\s/g, '').replace('−', '-'), type: damage[2].toLowerCase()} : {}),
    ...(condition ? {condition: condition[0].toUpperCase() + condition.slice(1).toLowerCase()} : {}),
    half: /half as much/i.test(body),
  };
}

// "The lich uses its Paralyzing Touch": the legendary entry borrows one of the creature's ordinary actions.
function borrowed(body, actions, parseAttack) {
  const lower = body.toLowerCase();
  const found = actions.filter(action => action.name && !/^multiattack/i.test(action.name))
    .find(action => new RegExp('\\b(?:uses?|makes?) (?:its |an? |one |the )?' + plain(action.name).replace(/\s*\(.*$/, '').toLowerCase().replace(/[^a-z' ]/g, '') + '\\b').test(lower));
  if (!found) return null;
  if (/\{@atk/.test(text(found.entries))) {
    const weapon = parseAttack?.(found)?.[0];
    return weapon ? {kind: 'attack', weapon} : null;
  }
  const blast = parseBlast(plain(found.entries));
  return blast ? {kind: 'blast', ...blast} : null;
}

function legendaryAction(entry, parseAttack, actions) {
  const name = String(entry.name ?? '').replace(/\s*\(Costs[^)]*\)/i, '').trim();
  const cost = Number(String(entry.name ?? '').match(/\(Costs (\d+)/i)?.[1] ?? 1);
  const raw = text(entry.entries), body = plain(entry.entries);
  if (/^cantrip|casts? a cantrip/i.test(name + ' ' + body)) return {name, cost, kind: 'cantrip'};
  if (/\{@atk/.test(raw)) {
    const weapon = parseAttack?.(entry)?.[0];
    if (weapon) return {name, cost, kind: 'attack', weapon: {...weapon, name}};
  }
  const blast = parseBlast(body);
  if (blast) return {name, cost, kind: 'blast', ...blast, flies: /fly up to|flying speed/i.test(body)};
  const swing = body.match(/makes (?:a|an|one) ([\w' ]+?) attack/i)?.[1] ?? name.match(/^(.+?) Attack$/i)?.[1];
  if (swing) return {name, cost, kind: 'attack', uses: swing};
  const other = borrowed(body, actions, parseAttack);
  if (other) return {name, cost, ...other};
  if (/\bcasts? (?:a|one of its) (?:prepared )?spells?\b/i.test(body)) return {name, cost, kind: 'spell'};
  if (/\b(?:moves?|flies) up to\b/i.test(body)) return {name, cost, kind: 'move'};
  return null;
}

// ── Spellcasting ──
const spellName = value => String(value).match(/\{@spell ([^|}]+)/i)?.[1] ?? String(value).replace(/\*/g, '').trim();
const ruleFor = name => ['phb', 'xge', 'tce'].map(source => builtinRule(source + '|' + name.toLowerCase())).find(Boolean);

export function parseSpellcasting(blocks = []) {
  const spells = new Map(), slots = {}, resources = {};
  let dc, attack, level;
  const add = (raw, rank, castUsage) => {
    const name = spellName(raw), rule = ruleFor(name);
    if (!rule) return;
    const key = rule.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!spells.has(key)) spells.set(key, {name: rule.name, key, reference: rule.reference, edition: rule.edition ?? '2014',
      source: rule.source, level: rule.level, timing: rule.timing, ...(castUsage ? {castUsage: {...castUsage, rank: rank || rule.level}} : {})});
  };
  for (const block of blocks) {
    const header = text(block.headerEntries);
    dc ??= Number(header.match(/\{@dc (\d+)/)?.[1]) || undefined;
    attack ??= Number(header.match(/\{@hit \+?(\d+)/)?.[1]) || undefined;
    level ??= Number(header.match(/(\d+)(?:st|nd|rd|th)-level spellcaster/i)?.[1]) || undefined;
    for (const [rank, group] of Object.entries(block.spells ?? {})) {
      if (group.slots) slots[rank] = {current: group.slots, maximum: group.slots};
      for (const raw of group.spells ?? []) add(raw, Number(rank));
    }
    for (const raw of block.will ?? []) add(typeof raw === 'string' ? raw : raw.entry, 0, {atWill: true});
    for (const [uses, list] of Object.entries(block.daily ?? {})) {
      const count = Number.parseInt(uses, 10), each = uses.endsWith('e');
      list.forEach(raw => {
        const entry = typeof raw === 'string' ? raw : raw.entry;
        const resource = 'innate:' + (each ? spellName(entry).toLowerCase() : 'daily-' + uses);
        const rule = ruleFor(spellName(entry));
        if (!rule) return;
        resources[resource] = {name: each ? rule.name : count + '/day spells', current: count, maximum: count, rest: 'long'};
        add(entry, 0, rule.level ? {resource, cost: 1} : {atWill: true});
      });
    }
  }
  return {spells: [...spells.values()], slots, resources, dc, attack, level};
}

/** Fields a freshly placed monster needs beyond its basic stat block. */
export function monsterTraitFields(data, {parseAttack, lair = []} = {}) {
  const fields = {};
  const legendary = (data.legendary ?? []).map(entry => legendaryAction(entry, parseAttack, data.action ?? [])).filter(Boolean);
  if (legendary.length) {
    const max = Number(data.legendaryActions ?? 3);
    fields.legendary = {actions: legendary, points: max, max};
  }
  const casting = data.spellcasting?.length ? parseSpellcasting(data.spellcasting) : null;
  if (casting?.spells.length) {
    const ability = casting.attack != null && casting.level ? casting.attack - Math.ceil(casting.level / 4) - 1 : 3;
    Object.assign(fields, {spells: casting.spells, slots: casting.slots, resources: casting.resources,
      spellDC: casting.dc ?? 13, spellAttack: casting.attack ?? 5, spellAbility: ability, level: casting.level ?? 5,
      // Monsters take their reaction spells whenever the trigger comes.
      reactions: casting.spells.filter(spell => spell.timing === 'reaction').map(spell => ({reference: spell.reference}))});
  }
  const lairActions = lair.map(entry => parseBlast(plain(entry))).filter(Boolean);
  if (lairActions.length) Object.assign(fields, {lairActions, inLair: true});
  return fields;
}

/** The list of lair options inside a 5etools legendary group. */
export const lairOptions = group => (group?.lairActions ?? []).flatMap(entry => entry?.items ?? (entry?.type === 'entries' ? lairOptions({lairActions: entry.entries}) : []));
