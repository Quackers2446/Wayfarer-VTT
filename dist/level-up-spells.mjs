import {escape} from './format.mjs';
import {cachedSpell,formatEntries,hasArchive,primeSpell,restoreArchive,spellByKey,spellFacts,spellKey} from './rules-library.mjs';
import {choiceFeedback,choiceToolbar} from './choice-picker.mjs';

const spellKinds = new Set(['spells','spellbook','prepared','cantrips','granted-spells']);
export const isLevelSpellChoice = choice => spellKinds.has(choice.kind);

export function levelSpellChoiceFields(choice, open=true) {
  const selected = new Set(choice.selected);
  return `<details class="feature-choice level-spell-choice" data-feature-choice-id="${escape(choice.id)}" data-level-spell-choice="${choice.kind}" data-choice-picker="${escape(choice.id)}"${open ? ' open' : ''}>
    <summary>${escape(choice.label)} <span data-feature-choice-count>${selected.size} / ${choice.count}${choice.minimum ? '+' : ''}${choice.optional ? ' optional' : ''}</span></summary>
    <input type="hidden" name="choice-present-${escape(choice.id)}" value="1">
    ${choice.instruction ? `<p class="sheet-editor-detail">${escape(choice.instruction)}</p>` : ''}
    ${choiceToolbar('Spells',{placeholder:'Search by name, level, or source',sorts:[['level','Spell level']]})}
    ${choiceFeedback}
    <div class="feature-choice-options" data-choice-list>
      ${choice.options.map(spell => {
        const checked = selected.has(spell.id);
        const reference = spellKey(spell);
        const level = spell.level ? `Level ${spell.level}` : 'Cantrip';
        return `<div class="feature-choice-option level-spell-option" data-choice-name="${escape(spell.name)}" data-choice-search-text="${level} ${escape(spell.source)}" data-choice-level="${spell.level ?? 0}">
          <label class="sheet-editor-check"><input type="checkbox" name="feature-choice-${escape(choice.id)}" value="${escape(spell.id)}"${checked ? ' checked' : spell.disabled ? ' disabled' : ''}>
            <span><strong>${escape(spell.name)}</strong><small>${level} · ${escape(spell.source)}</small></span>
          </label>
          ${spell.requires ? `<small>Requires ${escape(spell.requires)}.</small>` : ''}
          <details data-level-spell-reference="${escape(reference)}" data-spell-name="${escape(spell.name)}" data-spell-source="${escape(spell.source)}" data-spell-level="${spell.level}">
            <summary aria-label="Read about ${escape(spell.name)}">Spell details</summary>
            <div data-level-spell-description></div>
          </details>
        </div>`;
      }).join('')}
      ${choice.options.length ? '' : '<p>No spells available.</p>'}
    </div>
  </details>`;
}

function describeSpell(spell,text) {
  const facts = spellFacts(spell);
  if(spell.damageInflict?.length) facts.push(['Damage',spell.damageInflict.join(', ')]);
  if(spell.savingThrow?.length) facts.push(['Saving throw',spell.savingThrow.join(', ')]);
  return `<dl class="spell-reference-facts">${facts.map(([label,value])=>
    `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>${text}`;
}

async function showSpellDescription(details) {
  if(!details.open || details.dataset.spellLoaded || details.dataset.spellLoading) return;
  const body = details.querySelector('[data-level-spell-description]');
  const {levelSpellReference:reference,spellName:name,spellSource:source,spellLevel:level} = details.dataset;
  const spell = cachedSpell(reference) ?? spellByKey(reference) ?? {name,source,level:Number(level)};
  const render = record => {
    body.innerHTML = describeSpell(record,formatEntries(record.entries)+formatEntries(record.entriesHigherLevel));
    details.dataset.spellLoaded = 'true';
  };
  if(spell.entries?.length) { render(spell); return; }

  details.dataset.spellLoading = 'true';
  body.setAttribute('aria-busy','true');
  body.innerHTML = describeSpell(spell,'<p>Loading spell description…</p>');
  try {
    if(!hasArchive()) await restoreArchive();
    const full = await primeSpell(spell);
    if(!body.isConnected) return;
    if(full?.entries?.length) render(full);
    else body.innerHTML = describeSpell(spell,hasArchive() ? '<p>The attached archive has no description for this spell.</p>' :
      '<p>Attach your 5etools archive from the Overview to read this spell’s full description.</p>');
  } catch {
    body.innerHTML = describeSpell(spell,'<p>Could not load the full description from the attached archive.</p>');
  } finally {
    delete details.dataset.spellLoading;
    body.removeAttribute('aria-busy');
  }
}

export function bindLevelSpellChoices(fields) {
  fields.addEventListener('toggle',event=>{
    if(event.target.matches('[data-level-spell-reference]')) void showSpellDescription(event.target);
  },true);
}
