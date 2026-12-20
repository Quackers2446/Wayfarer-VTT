import {escape} from './format.mjs';
import {
  homebrewAbilities, homebrewCreatureTypes, homebrewId, homebrewSpeciesEditions, speciesProblems,
} from './homebrew-schema.mjs?v=species-library';

export const speciesSizes = {T:'Tiny', S:'Small', M:'Medium', L:'Large', H:'Huge', G:'Gargantuan'};
const editionLabels = {both:'2014 and 2024', '2014':'2014 only', '2024':'2024 only'};
const listLabels = {aliases:'Names used on imported sheets', languages:'Languages', skills:'Skill proficiencies',
  tools:'Tool proficiencies', weapons:'Weapon proficiencies', resistances:'Damage resistances'};

const input = (label, name, value, attrs = '') =>
  `<label>${escape(label)}<input name="${name}" value="${escape(value ?? '')}" ${attrs}></label>`;
const select = (label, name, choices, selected) =>
  `<label>${escape(label)}<select name="${name}">${choices.map(([value, label]) =>
    `<option value="${value}"${value === selected ? ' selected' : ''}>${escape(label)}</option>`).join('')}</select></label>`;
const action = (name, label) =>
  `<button type="button" class="button small outline" data-species-action="${name}">${label}</button>`;

function traitFields(trait = {}) {
  return `<div data-species-trait>
    <div class="homebrew-fields">${input('Trait name', 'traitName', trait.name, 'required maxlength="80"')}
      <label class="homebrew-wide">Description<textarea name="traitDescription" rows="2" maxlength="1200" required>${escape(trait.description ?? '')}</textarea></label>
    </div>
    ${action('remove-trait', 'Remove trait')}
  </div>`;
}

function detailFields(entry = {}, collapsed = false) {
  const hasDetails = Object.keys(listLabels).some(key => entry[key]?.length) || Object.keys(entry.abilityBonuses ?? {}).length;
  return `<details${(!collapsed && hasDetails) ? ' open' : ''}>
    <summary>Proficiencies, languages, resistances and aliases</summary>
    <p class="homebrew-hint">Separate entries with commas. Aliases help match the species name on imported sheets.</p>
    <div class="homebrew-fields">${Object.entries(listLabels).map(([key, label]) =>
      input(label, key, entry[key]?.join(', '), key === 'skills' ? 'placeholder="Perception, Stealth"' : '')).join('')}</div>
    <p class="homebrew-hint">Species ability increases apply when building a 2014 character.</p>
    <div class="homebrew-fields homebrew-abilities">${homebrewAbilities.map(ability =>
      input(ability.toUpperCase(), 'ability-' + ability, entry.abilityBonuses?.[ability], 'type="number" min="0" max="3"')).join('')}</div>
  </details>
  <fieldset><legend>Traits</legend>
    <div data-species-traits>${(entry.traits ?? []).map(traitFields).join('')}</div>
    ${action('add-trait', 'Add trait')}
  </fieldset>`;
}

function variantFields(variant = {}, open = false) {
  return `<details data-species-variant${open ? ' open' : ''}>
    <summary>${escape(variant.name || 'New variant')}</summary>
    <div data-species-details>
      ${input('Variant name', 'variantName', variant.name, 'required maxlength="80"')}
      ${detailFields(variant, true)}
      ${action('remove-variant', 'Remove variant')}
    </div>
  </details>`;
}

export function speciesForm(species, selectedId) {
  const problems = speciesProblems(species);
  return `<form class="homebrew-form" data-homebrew-form>
    <div class="homebrew-fields">
      ${input('Species name', 'name', species.name, 'required maxlength="80"')}
      ${select('Rules edition', 'edition', homebrewSpeciesEditions.map(edition => [edition, editionLabels[edition]]), species.edition)}
      ${select('Size', 'size', Object.entries(speciesSizes), species.size)}
      ${select('Creature type', 'creatureType', homebrewCreatureTypes.map(type => [type, type]), species.creatureType ?? 'humanoid')}
      ${input('Walking speed (ft)', 'speed', species.speed, 'type="number" min="0" max="120" required')}
      ${input('Swimming speed (ft)', 'swimSpeed', species.swimSpeed, 'type="number" min="0" max="300"')}
      ${input('Flying speed (ft)', 'flySpeed', species.flySpeed, 'type="number" min="0" max="300"')}
      ${input('Darkvision (ft)', 'darkvision', species.darkvision, 'type="number" min="0" max="300"')}
    </div>
    <div data-species-details>${detailFields(species)}</div>
    <fieldset><legend>Variants</legend>
      <p class="homebrew-hint">Variants inherit the species’ size, movement and traits. Add any extra proficiencies, ability increases or traits below.</p>
      <div data-species-variants>${(species.variants ?? []).map(variant => variantFields(variant)).join('')}</div>
      ${action('add-variant', 'Add variant')}
    </fieldset>
    <p class="homebrew-validation" role="status">${problems.length ? escape(problems.join(' ')) : 'Ready to save.'}</p>
    <div class="homebrew-actions">
      <button class="button primary" type="submit">Save species</button>
      ${selectedId ? '<button class="button outline" type="button" data-homebrew-action="export-species">Export species</button><button class="button outline" type="button" data-homebrew-action="delete">Delete</button>' : ''}
    </div>
    <p class="homebrew-hint">Saved species appear in the character builder and sheet editor. Trait descriptions appear under Rules.</p>
  </form>`;
}

function readDetails(container) {
  const value = name => container.querySelector(`[name="${name}"]`)?.value.trim() ?? '';
  const details = Object.fromEntries(Object.entries(listLabels).map(([key]) => {
    const values = value(key).split(',').map(entry => entry.trim()).filter(Boolean);
    return [key, key === 'resistances' ? values.map(entry => entry.toLowerCase()) : values];
  }));
  details.abilityBonuses = Object.fromEntries(homebrewAbilities.flatMap(ability => {
    const bonus = value('ability-' + ability);
    return bonus === '' ? [] : [[ability, Number(bonus)]];
  }));
  details.traits = [...container.querySelectorAll('[data-species-trait]')].map(row => ({
    name: row.querySelector('[name=traitName]').value.trim(),
    description: row.querySelector('[name=traitDescription]').value.trim(),
  }));
  return details;
}

export function readSpeciesForm(form) {
  const data = new FormData(form);
  const name = String(data.get('name')).trim();
  return {
    id: homebrewId(name), name, edition: data.get('edition'), creatureType: data.get('creatureType'),
    size: data.get('size'), speed: Number(data.get('speed')),
    ...Object.fromEntries(['flySpeed', 'swimSpeed', 'darkvision'].flatMap(key => data.get(key) === '' ? [] : [[key, Number(data.get(key))]])),
    ...readDetails(form.querySelector('[data-species-details]')),
    variants: [...form.querySelectorAll('[data-species-variant]')].map(variant => ({
      name: variant.querySelector('[name=variantName]').value.trim(), ...readDetails(variant),
    })),
  };
}

export function editSpeciesRows(button) {
  switch (button.dataset.speciesAction) {
    case 'add-variant': {
      const variants = button.parentElement.querySelector('[data-species-variants]');
      if (variants.children.length >= 8) throw Error('Use up to 8 species variants.');
      variants.insertAdjacentHTML('beforeend', variantFields({}, true));
      variants.lastElementChild.querySelector('input').focus();
      break;
    }
    case 'add-trait': {
      const traits = button.parentElement.querySelector('[data-species-traits]');
      if (traits.children.length >= 12) throw Error('Use up to 12 traits.');
      traits.insertAdjacentHTML('beforeend', traitFields());
      traits.lastElementChild.querySelector('input').focus();
      break;
    }
    case 'remove-variant':
      button.closest('[data-species-variant]').remove();
      break;
    case 'remove-trait':
      button.closest('[data-species-trait]').remove();
      break;
  }
}
