// Builds dist/magic-items.json and dist/magic-findable.mjs from the 5etools item data (../5etools-v2.41.2).
// Run it again after changing a pattern or an override: node scripts/build-magic-items.mjs
//
// The rule this follows: the game does only what a sentence of the item's own text says, matched by one
// of the patterns below (or written by hand in magic-item-overrides.mjs). Every other sentence with rules
// in it is carried along as `manual`, for the table to apply. An item with none left is fully automated.
import {readFile, writeFile} from 'node:fs/promises';
import {overrides} from './magic-item-overrides.mjs';

globalThis.fetch = async path => new Response(await readFile(new URL('../dist/' + path, import.meta.url)));
const {loadRules, spellByKey} = await import('../dist/rules-library.mjs');
const {spellHasAutomation} = await import('../dist/combat.mjs');
const rules = await loadRules();

const root = new URL('../../5etools-v2.41.2/data/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, root), 'utf8'));
const SOURCES = new Set(['DMG', 'XGE', 'TCE']);
const RARITY = {common: 'common', uncommon: 'uncommon', rare: 'rare', 'very rare': 'veryRare', legendary: 'legendary'};
const DAMAGE = 'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder';
const ABILITY = {strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha'};

const plain = text => text.replace(/\{@dc ([^}|]*)[^}]*\}/g, 'DC $1').replace(/\{@hit ([^}|]*)[^}]*\}/g, '+$1')
  .replace(/\{@\w+ ([^}|]*)\|?[^}|]*\|?([^}]*)\}/g, (_, first, shown) => shown && !shown.includes('|') ? shown : first)
  .replace(/\{@\w+ ([^}|]*)[^}]*\}/g, '$1');

function strings(entries, out = []) {
  for (const entry of [entries].flat()) {
    if (typeof entry === 'string') out.push(plain(entry));
    else if (entry?.type === 'table') out.push('Roll on the table in the item’s description.');
    else if (entry) strings(entry.entries ?? entry.items ?? entry.entry ?? [], out);
  }
  return out;
}
const sentences = entries => strings(entries).flatMap(text => text.split(/(?<=[.!?])\s+(?=[A-Z"(])/)).map(s => s.trim()).filter(Boolean);
const MECHANICAL = /\d|\b(you|your|can|cannot|can't|damage|action|saving throw|advantage|disadvantage|creature|target|spell|attack|speed|feet|hit points|charges?|until|immun\w*|resist\w*|curse\w*|attun\w*|bonus|roll)\b/i;

// "While wearing this ring, " and friends, which say no more than that the item has to be on.
const WHILE = "(?:(?:while|when) (?:you(?:'re| are)? )?(?:wear|wield|hold|carry|have)(?:s|ing)?(?: on)? [^,]+, |as long as you wear [^,]+, |in addition, |also, |furthermore, )*";
const TAIL = "(?:,? (?:while|as long as) (?:you(?:'re| are)? )?(?:wear|wield|hold|carry)(?:ing)? [^.,]+)?\\.$";
const line = body => new RegExp('^' + WHILE + body + TAIL, 'i');

const BONUS_TARGETS = [[/^ac$/, 'ac'], [/^armor class$/, 'ac'], [/^saving throws?$/, 'saves'], [/^spell attack rolls?$/, 'spellAttack'],
  [/^(?:the )?(?:saving throw dcs of your (?:\w+ )?spells|spell save dcs?|saving throw dc of your spells)$/, 'spellDC'],
  [/^attack(?: rolls)? and damage rolls(?: made with (?:this|the) .*)?$/, 'weapon'], [/^attack rolls and damage rolls(?: made with .*)?$/, 'weapon'],
  [/^(?:your )?armor class$/, 'ac'],
  // The item's own attunement already limits these to that class.
  [/^(?:to )?(?:the )?saving throw dcs? of your \w+(?: and \w+)? spells$/, 'spellDC']];

const spellNamed = (name, source) => {
  const key = name.toLowerCase();
  const found = spellByKey((source ?? 'phb').toLowerCase() + '|' + key) ?? rules.spells.find(spell => spell.name.toLowerCase() === key && spell.edition === '2014');
  return found && found.edition === '2014' ? found : null;
};
function spellEntry(label, extra = {}) {
  const [head, source] = label.split('|'), [name, upcast] = head.split('#');
  const spell = spellNamed(name, source);
  if (!spell) return null;
  const reference = spell.source.toLowerCase() + '|' + spell.name.toLowerCase(), time = spell.time?.[0]?.unit ?? 'action';
  if (!['action', 'bonus', 'reaction'].includes(time)) return null;
  const entry = {key: spell.name.toLowerCase(), name: spell.name, level: spell.level, timing: time, reference, ...extra};
  if (upcast && Number(upcast) > spell.level) entry.rank = Number(upcast);
  return spellHasAutomation({...entry, source: spell.source, edition: '2014', components: {v: true}}) ? entry : null;
}
const castTargets = attached => {
  if (!attached) return [];
  if (Array.isArray(attached)) return attached.map(name => ({name, mode: 'listed'}));
  return Object.entries(attached).flatMap(([mode, value]) => Array.isArray(value) ? value.map(name => ({name, mode})) :
    Object.entries(value ?? {}).flatMap(([cost, names]) => Array.isArray(names) ? names.map(name => ({name, mode, cost: parseInt(cost, 10)})) : []));
};
const number = word => ({one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10})[word] ?? Number(word);

/** Each takes a sentence and the item being built; a true answer means the game now does what it says. */
function matchers(source) {
  const spells = castTargets(source.attachedSpells);
  const dice = String(source.rechargeAmount ?? '').match(/(\d+d\d+)\s*(?:\+\s*(\d+))?/);
  const recharge = dice ? dice[1] + (dice[2] ? '+' + dice[2] : '') : Number(source.rechargeAmount) ? String(source.rechargeAmount) : null;
  const saveDC = strings(source.entries ?? []).join(' ').match(/save DC (?:of )?(\d+)|\(save DC (\d+)\)|DC (\d+) /i);
  const attack = strings(source.entries ?? []).join(' ').match(/attack bonus of \+?(\d+)/i);
  const extra = name => ({
    ...(saveDC && /save DC|\(save|spell save/i.test(strings(source.entries).join(' ')) ? {dc: Number(saveDC[1] ?? saveDC[2] ?? saveDC[3])} : {}),
    ...(attack ? {attack: Number(attack[1])} : {}),
  });
  const effects = item => item.effects;
  const add = (item, key, value) => {(item.effects[key] ??= []).push(...[value].flat().filter(entry => !item.effects[key].includes(entry)));};
  let wanted = 0;
  const addSpell = (item, found) => {
    const list = item.effects.spells ??= [];
    if (!list.some(entry => entry.key === found.key && entry.cost === found.cost && entry.rank === found.rank)) list.push(found);
  };
  return [
    // +N to AC, saves, attacks and so on, and nothing else in the sentence.
    [line("(?:you (?:also )?(?:gain|have|get)|(?:this|the) \\w+ grants you) an? \\+(\\d) bonus to (.+?)(?: while [^.]+)?"), (item, match) => {
      const targets = match[2].toLowerCase().replace(/ (?:made )?(?:with|using) (?:this|the|it)\b.*?(?=,| and |$)/g, match_ => / attack|damage/.test(match_) ? '' : '')
        .split(/,\s*(?:and )?|\s+and (?=saving|spell|ac\b|armor|the |to the )/).map(t => t.trim()).filter(Boolean);
      const keys = targets.map(t => BONUS_TARGETS.find(([pattern]) => pattern.test(t))?.[1]);
      if (!keys.length || keys.some(key => !key)) return false;
      for (const key of keys) {
        if (key === 'weapon') item.enhancement = Number(match[1]);
        else (item.bonuses ??= {})[key] = Number(match[1]);
      }
      return true;
    }],
    [new RegExp('^you (?:gain|have) a \\+(\\d) bonus to attack and damage rolls made with (?:this|the|it)[^.]*\\.$', 'i'),
      (item, match) => (item.enhancement = Number(match[1])) > 0],
    // Damage types shrugged off.
    [line('you (?:have|gain) resistance to (' + DAMAGE + ')(?: and (' + DAMAGE + '))? damage'), (item, match) => {
      add(item, 'resist', match.slice(1).filter(Boolean).map(type => type.toLowerCase())); return true;}],
    [line('you (?:are|become) immune to (' + DAMAGE + ') damage'), (item, match) => {add(item, 'immune', match[1].toLowerCase()); return true;}],
    [line("you (?:are immune to being|can't be) (charmed|frightened|poisoned|paralyzed|restrained|stunned|blinded|deafened)(?: (?:or|and) (charmed|frightened|poisoned|paralyzed|restrained|stunned))?"),
      (item, match) => {add(item, 'conditionImmune', match.slice(1).filter(Boolean).map(type => type.toLowerCase())); return true;}],
    [/^(?:while (?:wearing|holding) [^,]+, )?your (strength|constitution) (?:score )?(?:is|changes to|becomes) (\d+)(?: while [^.]+)?\.$/i, (item, match) => {
      (effects(item).score ??= {})[ABILITY[match[1].toLowerCase()]] = Number(match[2]); return true;}],
    // Said of every score-setting item, and true of how the game reads them.
    [/^(?:the item|it|they|this item)? ?(?:has|have) no effect on you if your (?:strength|constitution)\b[^.]*\.$/i, () => true],
    [line('you (?:have|gain) darkvision (?:out )?(?:to|with) a (?:range|radius) of (\\d+) feet'), (item, match) => (effects(item).darkvision = Number(match[1])) > 0],
    [line('you can see in (?:the )?(?:dark|darkness)[^.]*? (?:out )?to a (?:range|radius) of (\\d+) feet'), (item, match) => (effects(item).darkvision = Number(match[1])) > 0],
    [/^if you already have darkvision, (?:wearing )?[^.]*increases its range by (\d+) feet\.$/i, (item, match) => (effects(item).darkvisionBonus = Number(match[1])) > 0],
    [line('you (?:also )?(?:have|gain) advantage on (?:dexterity \\(stealth\\)|wisdom \\(perception\\)) checks(?: (?:made )?(?:to hide|that rely on [^.]+))?'), (item, match) => {
      add(item, 'advantage', /stealth/i.test(match[0]) ? 'stealth' : 'perception'); return true;}],
    [line('you (?:have|gain) advantage on saving throws against spells(?: and other magical effects)?'), item => {add(item, 'advantage', 'spell-saves'); return true;}],
    [line('you (?:have|gain) advantage on (strength|dexterity|constitution|intelligence|wisdom|charisma) saving throws'), (item, match) => {
      add(item, 'advantage', ABILITY[match[1].toLowerCase()] + '-saves'); return true;}],
    [/^(?:while (?:you're |you are )?wearing [^,]+, )?any critical hit against you becomes a normal hit\.$/i, item => (effects(item).critImmune = true)],
    [line('you (?:have|gain) a (flying|swimming|climbing) speed (?:equal to your walking speed|of (\\d+) feet)'), (item, match) => {
      if (match[1].toLowerCase() !== 'flying') return false;
      effects(item).fly = match[2] ? Number(match[2]) : 'walk'; return true;}],
    [line('your walking speed (?:increases by|is increased by) (\\d+) feet'), (item, match) => (effects(item).speedBonus = Number(match[1])) > 0],
    // Extra damage on a hit.
    [/^(?:in addition, )?when(?:ever)? you hit (an? [\w ]+? |)(?:with (?:an attack (?:using|with) )?(?:this|the) (?:magic )?\w+|with it)(?: using [^,]+)?, (?:the |that )?(?:target|creature|dragon|giant|fiend or undead)?,? ?(?:it )?takes an extra (\d+d\d+|\d+) ?(\w+)? damage(?: of the weapon's type)?\.$/i,
      (item, match) => {
        const kind = match[1].trim().replace(/^an? /i, '').toLowerCase(), type = match[3]?.toLowerCase();
        if (kind && !/^(dragon|giant|fiend|undead|fiend or (?:an )?undead)$/.test(kind)) return false;
        add(item, 'riders', {formula: match[2], ...(type && new RegExp('^(' + DAMAGE + ')$').test(type) ? {type} : {}),
          ...(kind ? {against: kind.split(/ or (?:an )?/)} : {})});
        return true;
      }],
    // Charges, and what they are spent on.
    [/^(?:this|the) [\w ]+? has (\d+|\w+) charges(?: for the following properties)?\.$/i, (item, match) => {
      const max = number(match[1].toLowerCase());
      if (!max) return false;
      wanted = max;
      effects(item).charges = {max, ...(recharge ? {recharge} : {})};
      return true;
    }],
    [/^(?:this|the|it) [\w ]*?regains (?:\d+d\d+(?: ?\+ ?\d+)?|all)(?: of its)?(?: expended)? charges?(?: each day| daily)?(?: at (?:dawn|dusk))?(?: daily| each day)?\.$/i,
      item => Boolean(wanted && recharge || /all/.test(source.rechargeAmount ?? '') || recharge)],
    [/^if you expend the (?:\w+'s )?last charge, roll a d20\.$/i, item => Boolean(wanted)],
    [/^on a 1[,.] (?:the|this) (?:staff|wand|rod) (?![^.]*(?:retains|becomes a nonmagical|transforms))[^.]*(?:destroyed|ashes|dust|lost|forever|cinders)\.$/i, item => {
      if (!item.effects.charges) return false;
      item.effects.charges.crumbles = true; return true;}],
    // "expend 1 of its charges to cast the web spell", one or several spells.
    [/(?:cast|expend) .*\bspell/i, (item, match, sentence) => {
      if (!/\b(?:you can|while)\b/i.test(sentence) || /\bif you\b|\bonly\b|\bbut\b|\bon yourself\b|instead|can't|the target|\bwhile (?:scrying|touching)\b/i.test(sentence)) return false;
      const named = spells.filter(entry => new RegExp('\\b' + entry.name.split(/[#|]/)[0].replace(/[/]/g, '\\/') + '\\b', 'i').test(sentence));
      if (!named.length) return false;
      const spent = sentence.match(/expend (\d+|\w+)(?: (?:or more )?of (?:its|the \w+'s))?(?: (\d+))? charges?/i);
      if (spent?.[2] && !item.effects.charges) item.effects.charges = {max: Number(spent[2])};
      // A spell is at will, spends charges, or comes back at dawn; anything else (gems, beads) stays a ruling.
      const often = /again until (?:the )?next (?:dawn|dusk)|once per day|\/day\b/i.test(strings(source.entries).join(' '));
      const found = named.map(entry => {
        const way = entry.mode === 'will' || /\bat will\b/i.test(sentence) ? {atWill: true} :
          item.effects.charges && ['charges', 'listed'].includes(entry.mode) ? {cost: entry.cost || number(spent?.[1] ?? '1') || 1} :
          ['daily', 'limited', 'rest'].includes(entry.mode) ? {uses: entry.cost || 1} :
          entry.mode === 'listed' && often ? {uses: 1} : null;
        return way && spellEntry(entry.name, {...way, ...extra()});
      });
      if (found.some(entry => !entry)) return false;
      found.forEach(entry => addSpell(item, entry));
      return true;
    }],
    // A list of spells given as a table of costs ("cure wounds (1 charge per spell level, up to 4th), ...").
    [/^(?:while (?:holding|wearing) [^,]+, )?you can use an action to expend (?:1 or more|some) of its charges to cast one of the following spells/i, item => {
      if (!item.effects.charges) return false;
      const found = spells.filter(entry => entry.mode === 'charges').map(entry => spellEntry(entry.name, {cost: entry.cost, ...extra()}));
      if (!found.length || found.some(entry => !entry)) return false;
      found.forEach(entry => addSpell(item, entry));
      return true;
    }],
    // Higher-level castings for more charges.
    [/^for (?:1|one) charge, you cast the (\d)\w\w-level version of the spell\.$/i, item => Boolean(item.effects.spells?.length)],
    [/^you can increase the spell slot level by (?:one|1) for each additional charge you expend\.$/i, item => {
      const [base] = item.effects.spells ?? [], max = item.effects.charges?.max;
      if (!base || !max) return false;
      for (let cost = 2; cost <= 3; cost++) addSpell(item, {...base, cost, rank: (base.rank ?? base.level) + cost - 1});
      return true;
    }],
    [/^(?:this property of the [\w ]+|the [\w ]+|this property|it) (?:can't|cannot) be (?:used|cast)(?: this way)? again until (?:the )?next (?:dawn|dusk)\.$/i,
      item => Boolean(item.effects.spells?.some(entry => entry.uses))],
    [/^once used, (?:this|the) property can't be used again until the next (?:dawn|dusk)\.$/i, item => Boolean(item.effects.spells?.some(entry => entry.uses))],
    // Weapons that double as a focus, and the fine print of spells already read above.
    [/^this (?:staff|rod) can be wielded as a magic quarterstaff that grants a \+(\d) bonus to attack and damage rolls made with it\.$/i,
      (item, match) => (item.enhancement = Number(match[1])) > 0],
    [/^the staff can also be used as a magic quarterstaff\.$/i, () => true],
    [/^when you make the spell's attacks, you do so with an attack bonus of \+?\d+\.$/i, item => Boolean(item.effects.spells?.some(entry => entry.attack))],
    // Drinking.
    [/^you regain (\d+d\d+ ?\+ ?\d+) hit points when you drink (?:this|the) potion\.$/i, (item, match) => {
      item.formula = match[1].replace(/ /g, ''); return true;}],
    [/^the potion's [\w ]+ (?:glimmers|bubbles|is|has|contains)[^.]*\.$/i, () => true],
  ];
}

// Fields of the source data that carry a rule no sentence pattern above speaks for.
const UNHANDLED = ['curse', 'sentient', 'bonusProficiencyBonus', 'bonusAbilityCheck', 'grantsLanguage', 'grantsProficiency', 'vulnerable', 'containerCapacity'];

const weaponKind = source => source.weapon || source.weaponCategory || /^(M|R)(\||$)/.test(source.type ?? '');
function slotOf(name, source) {
  if (/\bring\b/i.test(name) || /^RG(\||$)/.test(source.type ?? '')) return 'ring';
  if (/\b(boots|slippers)\b/i.test(name)) return 'boots';
  if (/\b(cloak|cape|mantle|robe|wings)\b/i.test(name)) return 'cloak';
  if (/\b(gloves|gauntlets|bracers)\b/i.test(name)) return 'gloves';
  if (/\b(helm|hat|circlet|crown|headband|goggles|eyes|mask|cap)\b/i.test(name)) return 'head';
  return null;
}
export const slug = name => name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9+]+/g, '-').replace(/^-|-$/g, '');

// After one of these, what follows applies only once some condition the game cannot check has been met.
const GATE = /^(?:if|when) you (?:help )?(?:slay|kill|defeat)\b|you gain access to the following/i;

export function buildItem(name, source, entries) {
  const potion = source.type?.split('|')[0] === 'P';
  const item = {id: slug(name), name, rarity: RARITY[source.rarity], source: source.source, effects: {}};
  if (source.reqAttune) item.attunement = true;
  const classes = (source.reqAttuneTags ?? []).map(tag => tag.class?.split('|')[0]).filter(Boolean);
  if (classes.length) item.classes = classes.map(value => value[0].toUpperCase() + value.slice(1));
  const patterns = matchers({...source, entries});
  const manual = [], seen = sentences(entries);
  let flavor = '', gated = false;
  for (const sentence of seen) {
    const text = sentence.replace(/’/g, "'");
    let handled = false;
    gated ||= GATE.test(text);
    for (const [pattern, apply] of gated ? [] : potion ? patterns.slice(-2) : patterns) {
      const match = text.match(pattern);
      if (match && apply(item, match, text)) {handled = true; break;}
    }
    if (!handled && MECHANICAL.test(text)) manual.push(sentence);
    else if (!handled) flavor ||= sentence;
  }
  if (source.recharge && item.effects.charges && !item.effects.charges.recharge && /all/i.test(String(source.rechargeAmount ?? ''))) item.effects.charges.recharge = String(item.effects.charges.max);
  for (const field of UNHANDLED) if (source[field] && !manual.length) manual.push('It also has a rule about ' + field.replace(/([A-Z])/g, ' $1').toLowerCase() + '; see its description.');
  if (!item.effects.spells) delete item.effects.charges;
  if (manual.length) item.manual = manual;
  item.description = strings(entries).join(' ').slice(0, 700);
  if (!item.description && flavor) item.description = flavor;
  return item;
}

const automates = item => Boolean(item.builtin || Object.keys(item.effects).length || item.bonuses || item.enhancement || item.formula);
export const coverage = item => !automates(item) ? 'manual' : item.manual?.length ? 'partial' : 'full';

function finish(item) {
  const override = overrides[item.name];
  if (override) {
    unused.delete(item.name);
    const {effects, handled, reset, rewrite, ...fields} = override;
    if (reset) {item.effects = {}; delete item.bonuses; delete item.enhancement;}
    Object.assign(item, fields);
    Object.assign(item.effects, effects);
    // `handled` lists (the start of) sentences the hand-written effects take care of.
    // `rewrite` cuts a half-handled sentence down to the part still left to the table.
    if (rewrite) item.manual = item.manual?.map(sentence => Object.entries(rewrite).find(([start]) => sentence.startsWith(start))?.[1] ?? sentence);
    if (handled === 'all') delete item.manual;
    else if (handled) item.manual = item.manual?.filter(sentence => !handled.some(start => sentence.startsWith(start)));
    if (!item.manual?.length) delete item.manual;
  }
  item.coverage = coverage(item);
  if (!Object.keys(item.effects).length) delete item.effects;
  return item;
}

const {wondrousCatalog} = await import('../dist/wondrous-items.mjs');
const handMade = new Set(Object.values(wondrousCatalog).map(item => item.name.toLowerCase()));
const unused = new Set(Object.keys(overrides));

const {item: all} = await read('items.json');
const {baseitem} = await read('items-base.json');
const {magicvariant} = await read('magicvariants.json');

const items = [];
for (const source of all) {
  // The game's own hand-written items (wondrous-items.mjs) stand in for these.
  if (!SOURCES.has(source.source) || !RARITY[source.rarity] || source.type?.startsWith('SC') || handMade.has(source.name.toLowerCase())) continue;
  let entries = source.entries ?? [];
  // Rings and potions of resistance share one text, filled in per kind.
  if (/\{#itemEntry (Ring|Potion) of Resistance/.test(JSON.stringify(entries))) {
    const type = source.resist?.[0];
    entries = /Ring/.test(JSON.stringify(entries)) ? ['You have resistance to ' + type + ' damage while wearing this ring.'] :
      ['When you drink this potion, you gain resistance to ' + type + ' damage for 1 hour.'];
  }
  if (!entries.length) continue;
  const item = buildItem(source.name, source, entries);
  item.category = source.type?.startsWith('P') ? 'potion' : weaponKind(source) ? 'weapon' : /^(LA|MA|HA|S)(\||$)/.test(source.type ?? '') ? 'armor' : 'wondrous';
  if (item.category === 'weapon') item.base = source.baseItem?.split('|')[0] ?? (source.staff || /staff/i.test(source.name) ? 'quarterstaff' : null);
  if (item.category === 'armor') item.base = source.baseItem?.split('|')[0] ?? (source.type?.startsWith('S') ? 'shield' :
    source.name.match(/studded leather|scale mail|chain mail|chain shirt|half plate|breastplate|splint|leather|plate/i)?.[0]
      .toLowerCase().replace(/^(plate|splint|studded leather|leather)$/, '$1 armor') ?? (/demon armor/i.test(source.name) ? 'plate armor' : null));
  if (item.category === 'wondrous') {const slot = slotOf(source.name, source); if (slot) item.slot = slot;}
  items.push(finish(item));
}

// Enchantments that go on any weapon or armor of the right sort. The bases are chosen when one is made.
const bases = baseitem.filter(base => ['PHB', 'DMG'].includes(base.source) && (base.weaponCategory || /^(LA|MA|HA|S)(\||$)/.test(base.type ?? '')) && !base.age && !base.firearm);
const fits = (base, requirement) => Object.entries(requirement).every(([key, value]) => {
  if (key === 'type') return base.type?.split('|')[0] === value.split('|')[0];
  if (key === 'name') return base.name === value;
  if (key === 'armor') return /^(LA|MA|HA)(\||$)/.test(base.type ?? '');
  if (key === 'weapon') return Boolean(base.weaponCategory);
  if (key === 'dmgType') return base.dmgType === value;
  return Boolean(base[key]) === Boolean(value);
});
const variants = [];
for (const variant of magicvariant) {
  const inherits = variant.inherits ?? {};
  if (!SOURCES.has(inherits.source) || !RARITY[inherits.rarity] || /ammunition|arrow|bolt|no damage|^\+[123] /i.test(variant.name)) continue;
  const matching = bases.filter(base => (variant.requires ?? []).some(requirement => fits(base, requirement)) &&
    !Object.entries(variant.excludes ?? {}).some(([key, value]) => [value].flat().includes(base[key])));
  if (!matching.length) continue;
  let entries = inherits.entries ?? [];
  if (/^Armor of \w+ Resistance$/.test(variant.name)) entries = ['You have resistance to ' + inherits.resist[0] + ' damage while you wear this armor.'];
  const filled = JSON.parse(JSON.stringify(entries).replace(/\{=bonus\w*\}/g, inherits.bonusWeapon ?? inherits.bonusAc ?? ''));
  const item = buildItem(variant.name, {...inherits, curse: inherits.curse}, filled);
  item.category = matching[0].weaponCategory ? 'weapon' : 'armor';
  item.prefix = inherits.namePrefix ?? '';
  item.suffix = inherits.nameSuffix ?? '';
  item.bases = matching.map(base => base.name);
  variants.push(finish(item));
}

if (unused.size) console.log('Overrides matching no item: ' + [...unused].join(', '));
const out = {items, variants};
await writeFile(new URL('../dist/magic-items.json', import.meta.url), JSON.stringify(out));
const count = list => ['full', 'partial', 'manual'].map(kind => list.filter(item => item.coverage === kind).length + ' ' + kind).join(', ');
// Chests hand out only what the game can run by itself. The pool is a module so rolls never wait on a download.
const findable = [...items, ...variants].filter(item => item.coverage === 'full' && !item.builtin && !item.curseBound &&
  // These already have their own places in the chest tables.
  !/^(potion of (greater |superior |supreme )?healing|cloak of protection)$/i.test(item.name))
  .map(({manual, coverage: _, description, ...item}) => ({...item, description: description.slice(0, 220)}));
await writeFile(new URL('../dist/magic-findable.mjs', import.meta.url),
  '// Generated by scripts/build-magic-items.mjs. Do not edit.\nexport const findableItems = ' + JSON.stringify(findable) + ';\n');

console.log(findable.length + ' can turn up in chests\n' + items.length + ' items: ' + count(items) + '\n' + variants.length + ' enchantments: ' + count(variants) +
  '\n' + Math.round(JSON.stringify(out).length / 1024) + ' KB');
