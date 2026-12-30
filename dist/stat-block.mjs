// A creature's stat block as the DM reads it at the table, from the same record the game plays it by.
import {formatEntries} from './rules-library.mjs';

const escape = text => String(text ?? '').replace(/[&<>"]/g, mark => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[mark]);
const sizes = {T:'Tiny',S:'Small',M:'Medium',L:'Large',H:'Huge',G:'Gargantuan'};
const abilities = ['str','dex','con','int','wis','cha'];
const title = word => word[0].toUpperCase() + word.slice(1);
const modifier = score => (score >= 10 ? '+' : '') + Math.floor((score - 10) / 2);
// Text with the books' {@marks} read, without the paragraph around it.
const inline = text => formatEntries(String(text)).replace(/^<p>|<\/p>$/g, '');

/** "cold, fire; bludgeoning (from nonmagical attacks)", however deeply the book nests it. */
const listed = value => (value ?? []).map(item => typeof item === 'string' ? item :
  item.special ?? [item.preNote, listed(item.resist ?? item.immune ?? item.vulnerable ?? item.conditionImmune), item.note].filter(Boolean).join(' ')).join(', ');

const armour = ac => (ac ?? []).map(item => typeof item === 'number' ? String(item) :
  item.ac + (item.from ? ' (' + item.from.map(inline).join(', ') + ')' : '')).join(', ');

const line = (label, html) => html ? '<p><strong>' + label + '</strong> ' + html + '</p>' : '';

const blocks = (heading, entries) => entries?.length ? '<h4>' + heading + '</h4>' + entries.map(entry =>
  '<div class="stat-entry">' + (entry.name ? '<strong>' + inline(entry.name) + '.</strong> ' : '') + formatEntries(entry.entries) + '</div>').join('') : '';

function spells(casting) {
  const rows = [];
  const names = list => (list ?? []).map(spell => inline(typeof spell === 'string' ? spell : spell.entry ?? '')).join(', ');
  if (casting.will) rows.push(line('At will:', names(casting.will)));
  for (const [key, list] of Object.entries(casting.daily ?? {})) rows.push(line(parseInt(key, 10) + '/day' + (key.endsWith('e') ? ' each' : '') + ':', names(list)));
  for (const [level, group] of Object.entries(casting.spells ?? {}))
    rows.push(line(level === '0' ? 'Cantrips:' : 'Level ' + level + (group.slots ? ' (' + group.slots + ' slots)' : '') + ':', names(group.spells)));
  return '<div class="stat-entry"><strong>' + inline(casting.name ?? 'Spellcasting') + '.</strong> ' +
    formatEntries(casting.headerEntries ?? []) + rows.join('') + formatEntries(casting.footerEntries ?? []) + '</div>';
}

/** "mw,rw" as the books print it, so a DM can see at a glance how an attack is made. */
const attackKind = codes => codes.split(',').map(code => (code.startsWith('r') ? 'Ranged ' : 'Melee ') +
  (code.endsWith('s') ? 'spell' : 'weapon')).join(' or ') + ' attack:';
// The marks the shared reader drops or leaves as they are.
const spelled = data => JSON.parse(JSON.stringify(data)
  .replace(/\{@atkr? ([mrsw,]+)\}/g, (_, codes) => attackKind(codes))
  .replace(/\{@h\}/g, 'Hit: ')
  .replace(/\{@recharge(?: (\d))?\}/g, (_, low) => '(recharge ' + (low && low !== '6' ? low + '–6' : '6') + ')'));

export function statBlockHtml(record, name = record?.name) {
  if (!record) return '';
  const data = spelled(record);
  const type = typeof data.type === 'string' ? data.type : data.type?.type?.choose?.join(' or ') ?? data.type?.type ?? '';
  const speed = Object.entries(data.speed ?? {}).filter(([mode]) => ['walk','fly','swim','climb','burrow'].includes(mode))
    .map(([mode, value]) => (mode === 'walk' ? '' : mode + ' ') + (value?.number ?? value) + ' ft.' + (value?.condition ? ' ' + escape(value.condition) : '')).join(', ');
  const bonuses = map => Object.entries(map ?? {}).filter(([, value]) => typeof value === 'string')
    .map(([key, value]) => title(key) + ' ' + escape(value)).join(', ');
  const hp = data.hp?.special ? inline(data.hp.special) : data.hp ? data.hp.average + ' (' + escape(data.hp.formula) + ')' : '';
  const casting = data.spellcasting ?? [];
  const traits = blocks('Traits', data.trait);
  const spellsHtml = casting.length ? (traits ? '' : '<h4>Traits</h4>') + casting.map(spells).join('') : '';
  return '<article class="stat-block"><h3>' + escape(name) + '</h3><p class="stat-kind">' +
    escape([(data.size ?? []).map(code => sizes[code] ?? code).join(' or '), type].filter(Boolean).join(' ')) + '</p>' +
    line('AC', armour(data.ac)) + line('HP', hp) + line('Speed', speed) +
    '<table><tr>' + abilities.map(key => '<th>' + key.toUpperCase() + '</th>').join('') + '</tr><tr>' +
    abilities.map(key => '<td>' + (Number.isFinite(data[key]) ? data[key] + ' (' + modifier(data[key]) + ')' : '—') + '</td>').join('') + '</tr></table>' +
    line('Saves', bonuses(data.save)) + line('Skills', bonuses(data.skill)) +
    line('Vulnerable', inline(listed(data.vulnerable))) + line('Resists', inline(listed(data.resist))) +
    line('Immune', inline(listed(data.immune))) + line('Condition immunities', inline(listed(data.conditionImmune))) +
    line('Senses', inline([...(data.senses ?? []), data.passive ? 'passive Perception ' + data.passive : ''].filter(Boolean).join(', '))) +
    line('Languages', inline((data.languages ?? []).join(', '))) + line('CR', escape(data.cr?.cr ?? data.cr)) +
    traits + spellsHtml + blocks('Actions', data.action) + blocks('Bonus actions', data.bonus) +
    blocks('Reactions', data.reaction) +
    (data.legendary?.length ? blocks('Legendary actions', data.legendary) : '') + '</article>';
}
