/** The builder's reader: every class, subclass, species and background written out in full,
 *  so a player can read all about a choice before making it. */
import {escape} from './format.mjs';
import {formatEntries} from './rules-library.mjs';
import {CLASS_GUIDE,SPECIES_GUIDE,BACKGROUND_GUIDE,subclassLine} from './builder-guide.mjs';

const ABILITIES = {str:'Strength',dex:'Dexterity',con:'Constitution',int:'Intelligence',wis:'Wisdom',cha:'Charisma'};
const SIZES = {T:'Tiny',S:'Small',M:'Medium',L:'Large',H:'Huge',G:'Gargantuan'};
const words = value => String(value).split('|')[0].replace(/\b\w/g, letter => letter.toUpperCase());

let lorePromise;
/** The story text is large, so it is only fetched once somebody opens the reader. */
export function loadLore() {
  return lorePromise ??= fetch('origin-lore.json').then(response => {
    if (!response.ok) throw Error('lore');
    return response.json();
  }).catch(() => { lorePromise = null; return {}; });
}

const section = (heading, body) => body ? `<section class="reader-section"><h3>${escape(heading)}</h3>${body}</section>` : '';
const facts = rows => {
  const shown = rows.filter(([, value]) => value);
  return shown.length ? `<dl class="reader-facts">${shown.map(([label, value]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>` : '';
};
const oneLine = text => text ? `<p class="reader-line">${escape(text)}</p>` : '';

// Proficiency lists arrive as names, {choose}, {any: 2} or {"thieves' tools": true}.
export function proficiencyText(list) {
  return (list ?? []).map(entry => {
    if (typeof entry === 'string') return words(entry.replace(/\{@\w+ ([^}|]+)[^}]*\}/g, '$1'));
    if (entry.proficiency) return words(entry.proficiency) + (entry.optional ? ' (optional)' : '');
    return Object.entries(entry).map(([key, value]) => {
      if (key === 'choose') return `choose ${value.count ?? 1} from ${(value.from ?? []).map(words).join(', ') || 'any'}`;
      if (key === 'any') return `any ${value}`;
      if (key === 'anyStandard') return `any ${value} standard`;
      return value === true ? words(key) : `${value} ${words(key)}`;
    }).join(', ');
  }).filter(Boolean).join(' · ');
}

/** 2024 reprints of older subclasses carry no text of their own; borrow it from the 2014 printing. */
export function withReprintedText(db, className, subclass) {
  const details = subclass?.featureDetails ?? [];
  if (details.every(feature => feature.entries?.length)) return details;
  const printed = db.features.classes.filter(record => record.name === className)
    .flatMap(record => record.subclasses ?? [])
    .filter(other => other.shortName === subclass.shortName && other.source === subclass.source)
    .flatMap(other => other.featureDetails ?? []);
  return details.map(feature => feature.entries?.length ? feature :
    {...feature, entries: printed.find(other => other.name === feature.name && other.entries?.length)?.entries});
}

function featuresHTML(details) {
  return [...details].sort((a, b) => a.level - b.level).map(feature => `<section class="reader-feature">
    <h4><span>Level ${feature.level}</span> ${escape(feature.name)}${feature.optional ? ' <em>optional rule</em>' : ''}</h4>
    ${feature.entries?.length ? formatEntries(feature.entries) : '<p>No rules text is included for this feature.</p>'}</section>`).join('');
}

function tableValue(cell) {
  if (cell === 0) return '—';
  if (typeof cell !== 'object' || !cell) return String(cell).replace(/\{@\w+ ([^}|]+)[^}]*\}/g, '$1');
  if (cell.type === 'bonus') return '+' + cell.value;
  if (cell.type === 'bonusSpeed') return cell.value ? `+${cell.value} ft` : '—';
  if (cell.type === 'dice') return (cell.toRoll ?? []).map(die => `${die.number}d${die.faces}`).join(' + ');
  return String(cell.value ?? '');
}

/** The level-by-level table: what arrives when. */
export function classTableHTML(record) {
  const groups = (record.classTableGroups ?? []).map(group => ({
    labels: group.colLabels.map(label => String(label).replace(/\{@\w+ ([^}|]+)(?:\|[^}]*)?\}/g, '$1')),
    rows: group.rowsSpellProgression ?? group.rows ?? []
  }));
  const rows = Array.from({length: 20}, (_, index) => {
    const level = index + 1;
    const names = (record.features ?? []).filter(([at]) => at === level).map(([, name]) => name);
    return `<tr><th scope="row">${level}</th><td>+${2 + Math.floor(index / 4)}</td><td class="reader-wide">${escape(names.join(', ')) || '—'}</td>${
      groups.map(group => group.labels.map((_, column) => `<td>${escape(tableValue(group.rows[index]?.[column] ?? 0))}</td>`).join('')).join('')}</tr>`;
  }).join('');
  return `<div class="reader-table"><table><thead><tr><th>Level</th><th>Proficiency</th><th>Features</th>${
    groups.flatMap(group => group.labels).map(label => `<th>${escape(label)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function subclassDetailHTML(db, record, subclass, lore = {}) {
  const key = `${record.name}|${subclass.shortName}|${subclass.source}`.toLowerCase();
  return `${oneLine(subclassLine(record.name, subclass))}
    ${lore.subclass?.[key] ? section('Story', formatEntries(lore.subclass[key])) : ''}
    ${section('What it gives you', featuresHTML(withReprintedText(db, record.name, subclass)))}`;
}

export function classDetailHTML(db, record, lore = {}) {
  const [line, about, who] = CLASS_GUIDE[record.name] ?? [];
  const story = lore.class?.[`${record.name}|${record.source}`.toLowerCase()];
  const skills = proficiencyText(record.skills);
  return `${oneLine(line)}${about ? `<p>${escape(about)} <b>Pick it if</b> ${escape(who)}.</p>` : ''}
    ${facts([['Hit die', record.hitDie ? 'd' + record.hitDie : ''], ['Saving throws', (record.proficiency ?? []).map(key => ABILITIES[key]).join(', ')],
      ['Spellcasting ability', ABILITIES[record.spellcastingAbility]], ['Armor', proficiencyText(record.armor)], ['Weapons', proficiencyText(record.weapons)],
      ['Tools', proficiencyText(record.tools ?? record.toolProficiencies)], ['Skills', skills]])}
    ${story ? section('Story', formatEntries(story)) : ''}
    ${section('Level by level', classTableHTML(record))}
    ${section('Features', featuresHTML(record.featureDetails ?? []))}
    ${section((record.subclassTitle ?? 'Subclass') + ' choices', (record.subclasses ?? []).map(subclass =>
      `<details class="reader-more"><summary>${escape(subclass.name)} <small>${escape(subclass.source)}</small></summary>${subclassDetailHTML(db, record, subclass, lore)}</details>`).join(''))}`;
}

const speedText = speed => typeof speed === 'number' ? `${speed} ft` :
  Object.entries(speed ?? {}).map(([kind, value]) => `${kind} ${value === true ? 'equal to walking' : value + ' ft'}`).join(', ');

export function speciesDetailHTML(species, lore = {}, {bonuses = () => '', choose = false} = {}) {
  const key = `${species.name}|${species.source}`.toLowerCase();
  const rules = species.entries?.length ? species.entries : lore.rules?.species?.[key];
  const variants = (species.subraces ?? []).map(sub => `<section class="reader-feature">
    <h4>${escape(sub.name)} <em>${escape(sub.source ?? species.source)}</em></h4>
    ${lore.species?.[`${key}|${sub.id}`] ? `<details class="reader-more"><summary>Story</summary>${formatEntries(lore.species[`${key}|${sub.id}`])}</details>` : ''}
    ${facts([['Ability scores', bonuses(sub)], ['Speed', sub.speed ? speedText(sub.speed) : ''], ['Darkvision', sub.darkvision ? sub.darkvision + ' ft' : '']])}
    ${sub.entries?.length ? formatEntries(sub.entries) : sub.traits?.length ? `<p>${escape(sub.traits.join(', '))}</p>` : ''}
    ${choose ? `<button type="button" class="button small outline" data-reader-variant="${escape(sub.id)}">Choose ${escape(sub.name)}</button>` : ''}</section>`).join('');
  return `${oneLine(SPECIES_GUIDE[species.name] ?? SPECIES_GUIDE[species.name.replace(/\s*\(.*\)$/, '')])}
    ${facts([['Size', (species.size ?? []).map(code => SIZES[code] ?? code).join(' or ')], ['Speed', speedText(species.speed)],
      ['Darkvision', species.darkvision ? species.darkvision + ' ft' : ''], ['Ability scores', bonuses(null)],
      ['Skills', proficiencyText(species.skillProficiencies)], ['Languages', proficiencyText(species.languageProficiencies)]])}
    ${lore.species?.[key] ? section('Story', formatEntries(lore.species[key])) : ''}
    ${section('Traits', rules?.length ? formatEntries(rules) : '')}
    ${section('Subraces and variants', variants)}`;
}

export function backgroundDetailHTML(db, background, lore = {}) {
  const key = `${background.name}|${background.source}`.toLowerCase();
  const rules = background.entries?.length ? background.entries : lore.rules?.background?.[key];
  const feats = (background.feats ?? []).flatMap(group => Object.entries(group).filter(([, value]) => value === true).map(([ref]) => {
    const [name, source] = ref.split('|');
    const base = name.split(';')[0].trim();
    return db.features.feats.find(feat => feat.name.toLowerCase() === base && (!source || feat.source.toLowerCase() === source));
  })).filter(Boolean);
  return `${oneLine(BACKGROUND_GUIDE[background.name] ?? BACKGROUND_GUIDE[background.name.replace(/\s*\(.*\)$/, '')])}
    ${facts([['Skills', proficiencyText(background.skillProficiencies)], ['Tools', proficiencyText(background.toolProficiencies)],
      ['Languages', proficiencyText(background.languageProficiencies)]])}
    ${lore.background?.[key] ? section('Story', formatEntries(lore.background[key])) : ''}
    ${section('Rules', rules?.length ? formatEntries(rules) : '')}
    ${feats.map(feat => section('Feat: ' + feat.name, formatEntries(feat.entries))).join('')}`;
}

/** A full-page window: the choices down one side, the chosen one written out beside them.
 *  items: {id, name, note, line}. render(id) gives the text; choose(id, variant) takes it. */
export function openReader({title, items, selected, render, choose, blocked}) {
  document.querySelector('dialog.origin-reader')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'origin-reader';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `<header><h2>${escape(title)}</h2><button type="button" class="button outline" data-reader-close>Close</button></header>
    <div class="reader-columns"><nav class="reader-list"><input type="search" placeholder="Search" aria-label="Search this list" autocomplete="off">
      <ul>${items.map(item => `<li><button type="button" data-reader-item="${escape(item.id)}"><strong>${escape(item.name)}</strong>${item.note ? ` <small>${escape(item.note)}</small>` : ''}${
        item.line ? `<span>${escape(item.line)}</span>` : ''}</button></li>`).join('')}</ul></nav>
    <article class="reader-page" tabindex="-1"></article></div>`;
  const page = dialog.querySelector('article');
  let shown;
  const show = id => {
    const item = items.find(entry => entry.id === id) ?? items[0];
    if (!item) return;
    shown = item.id;
    for (const button of dialog.querySelectorAll('[data-reader-item]')) button.setAttribute('aria-current', String(button.dataset.readerItem === shown));
    page.innerHTML = `<div class="reader-title"><div><h2>${escape(item.name)}</h2>${item.note ? `<small>${escape(item.note)}</small>` : ''}</div>${
      choose ? `<button type="button" class="button primary" data-reader-choose>${item.id === selected ? 'Keep this one' : 'Choose ' + escape(item.name)}</button>` :
      blocked ? `<p class="reader-blocked">${escape(blocked)}</p>` : ''}</div>${render(item.id)}`;
    page.scrollTop = 0;
  };
  const close = () => { dialog.close(); dialog.remove(); window.removeEventListener('hashchange', close); };
  dialog.addEventListener('click', event => {
    const item = event.target.closest('[data-reader-item]');
    if (item) { show(item.dataset.readerItem); page.focus({preventScroll: true}); return; }
    if (event.target.closest('[data-reader-close]')) { close(); return; }
    const variant = event.target.closest('[data-reader-variant]');
    if (variant || event.target.closest('[data-reader-choose]')) { close(); choose(shown, variant?.dataset.readerVariant); }
  });
  dialog.addEventListener('input', event => {
    if (!event.target.matches('input[type=search]')) return;
    const query = event.target.value.trim().toLowerCase();
    for (const row of dialog.querySelectorAll('.reader-list li')) row.hidden = !row.textContent.toLowerCase().includes(query);
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  window.addEventListener('hashchange', close);
  document.body.append(dialog);
  dialog.showModal();
  show(selected);
  dialog.querySelector('[aria-current="true"]')?.scrollIntoView({block: 'nearest'});
  page.focus({preventScroll: true});
}
