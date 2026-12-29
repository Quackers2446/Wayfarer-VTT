import {attackAnimationCatalog} from "./attack-visuals.mjs";
import {loadRules,spellKey} from "./rules-library.mjs";
import {escape} from './format.mjs';
import {DM_CREATURES} from './dm-creatures.mjs';
import {BEAST_ART} from './pixel/beast-art.mjs';
import {icon} from './icons.mjs';
import {damageTypes} from './spell-rule-schema.mjs';
import {
  homebrewSizes, homebrewCreatureTypes, homebrewItemKinds, homebrewRests,
  blankMonster, blankItem, blankFeature, blankSpecies, homebrewId,
  monsterProblems, itemProblems, featureProblems, speciesProblems, magicRarities, magicSlots, magicNumbers, magicFlags,
  monsterStatBlock, itemToSheetEntry, itemToAttack, featureToSheetEntry,
} from './homebrew-schema.mjs?v=species-library';
import {
  loadHomebrew, listHomebrew, saveHomebrewMonster, saveHomebrewItem, saveHomebrewFeature, saveHomebrewSpecies,
  removeHomebrew, importHomebrewPack, exportHomebrewPack,isWeaponPreset,
} from './homebrew-store.mjs?v=species-library';
import {loadSpellRules} from './spell-rule-store.mjs';
import {editSpeciesRows, readSpeciesForm, speciesForm, speciesSizes} from './homebrew-species-editor.mjs';

const draftFactories = {monsters:blankMonster, items:blankItem, features:blankFeature, species:blankSpecies};
const entryTypes = {monsters:'monster', items:'item', features:'feature', species:'species'};

function downloadJSON(value, name) {
  const blob = new Blob([JSON.stringify(value, null, 2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const option = (value, label, selected) =>
  `<option value="${escape(value)}"${selected ? ' selected' : ''}>${escape(label)}</option>`;

function field(label, name, value, attrs = '') {
  return `<label>${escape(label)}<input name="${escape(name)}" value="${escape(value ?? '')}" ${attrs}></label>`;
}

function select(label, name, value, choices) {
  return `<label>${escape(label)}<select name="${escape(name)}">${choices.map(([key, text]) =>
    option(key, text, String(value) === String(key))).join('')}</select></label>`;
}

function area(label, name, value, attrs = '') {
  return `<label class="homebrew-wide">${escape(label)}<textarea name="${escape(name)}" ${attrs}>${escape(value ?? '')}</textarea></label>`;
}

function validation(problems) {
  return `<p class="homebrew-validation" role="status">${problems.length ? escape(problems.join(' ')) : 'Ready to save.'}</p>`;
}

const builtIn = (id) => DM_CREATURES.find((data) => 'dm:' + data.name === id);
const capital = (word) => word[0].toUpperCase() + word.slice(1);
const sizes = {T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan'};
const creatureType = (data) => capital(data.type.type ?? data.type);
/** A stat block's markup, read out as plain words. */
const words = (text) => String(text).replace(/\{@atk mw\}/g, 'Melee Weapon Attack:').replace(/\{@h\}/g, 'Hit: ')
  .replace(/\{@hit (\d+)\}/g, '+$1').replace(/\{@dc (\d+)\}/g, 'DC $1').replace(/\{@recharge (\d)\}/g, '(Recharge $1–6)')
  .replace(/\{@\w+ ([^|}]+)[^}]*\}/g, '$1');
const defences = (list) => (list ?? []).map((entry) => typeof entry === 'string' ? entry
  : (entry.resist ?? entry.immune ?? entry.vulnerable).join(', ') + ' ' + entry.note).join(', ');

/** One of the DM's own creatures, to read. */
function statBlock(data) {
  const key = data.name.toLowerCase(), art = BEAST_ART[key];
  const {walk, fly, swim} = data.speed;
  const line = (label, value) => value ? `<p><b>${label}</b> ${escape(value)}</p>` : '';
  const signed = (entries) => Object.entries(entries ?? {}).map(([name, bonus]) => capital(name) + ' ' + bonus).join(', ');
  const block = (entry) => `<p><b>${escape(words(entry.name))}.</b> ${escape(words(entry.entries.join(' ')))}</p>`;
  const spells = (data.spellcasting ?? []).map((casting) => ({name: casting.name, entries: [...casting.headerEntries,
    ...Object.entries(casting.daily).map(([uses, list]) => parseInt(uses, 10) + '/day' + (uses.endsWith('e') ? ' each: ' : ': ') + list.join(', ') + '.')]}));
  return `<article class="homebrew-statblock">
    <header class="homebrew-selected">
      ${art ? `<span class="homebrew-beast" role="img" aria-label="${escape(data.name)}" style="width:${art.w}px;height:${art.h}px;background-image:url('${new URL('./assets/pixel/' + key + '.png', import.meta.url)}')"></span>` : ''}
      <div><h2>${escape(data.name)}</h2>
        <p>${escape(sizes[data.size[0]] + ' ' + creatureType(data).toLowerCase())} · CR ${escape(data.cr)}</p></div>
    </header>
    ${line('Armor Class', data.ac[0].ac)}
    ${line('Hit points', data.hp.average + ' (' + data.hp.formula + ')')}
    ${line('Speed', [walk + ' ft', fly && 'fly ' + fly.number + ' ft (hover)', swim && 'swim ' + swim + ' ft'].filter(Boolean).join(', '))}
    <dl class="homebrew-scores">${['str', 'dex', 'con', 'int', 'wis', 'cha'].map((ability) =>
      `<div><dt>${ability.toUpperCase()}</dt><dd>${data[ability]} (${data[ability] >= 10 ? '+' : ''}${Math.floor((data[ability] - 10) / 2)})</dd></div>`).join('')}</dl>
    ${line('Saving throws', signed(data.save))}
    ${line('Skills', signed(data.skill))}
    ${line('Vulnerable to', defences(data.vulnerable))}
    ${line('Resists', defences(data.resist))}
    ${line('Immune to', defences(data.immune))}
    ${line('Condition immunities', defences(data.conditionImmune))}
    ${line('Senses', [...(data.senses ?? []), 'passive Perception ' + data.passive].join(', '))}
    ${line('Languages', (data.languages ?? []).join(', '))}
    <h3>Traits</h3>${[...(data.trait ?? []), ...spells].map(block).join('')}
    <h3>Actions</h3>${data.action.map(block).join('')}
    <p class="homebrew-hint">Built into Wayfarer. Place it from the dungeon builder’s creature tool, or by name in DM mode.</p>
  </article>`;
}

export function mountHomebrewDesk(host, {onAddToCharacter} = {}) {
  let tab = 'monsters';
  let selectedId = null;
  let draft = null;
  let statusText = '';
  void loadRules().then(data=>{catalog=data;if(host.isConnected && tab==='items'){const form=host.querySelector('[data-homebrew-form]');if(form)draft=readForm(form);render();}}).catch(()=>{});
  let query = '';
  let catalog;
  const animations = attackAnimationCatalog();

  const setStatus = (text) => { statusText = text; };

  function ensureDraft() {
    if (draft) return draft;
    draft = draftFactories[tab]?.();
    selectedId = null;
    return draft;
  }

  function choose(id) {
    if (builtIn(id)) {
      selectedId = id;
      draft = null;
      render();
      return;
    }
    const entry = listHomebrew(tab).find((item) => item.id === id);
    if (!entry) return;
    selectedId = id;
    draft = structuredClone(entry);
    render();
  }

  function createNew() {
    selectedId = null;
    draft = draftFactories[tab]();
    render();
    host.querySelector('[name=name]')?.focus();
  }

  function readForm(form) {
    if (tab === 'species') return readSpeciesForm(form);
    const data = new FormData(form);
    if (tab === 'monsters') {
      const name = String(data.get('name') || '').trim();
      const attacks = [];
      for (let i = 0; i < 8; i++) {
        const attackName = String(data.get('attack-name-' + i) || '').trim();
        if (!attackName) continue;
        const attack = {
          name: attackName,
          bonus: Number(data.get('attack-bonus-' + i)),
          damage: String(data.get('attack-damage-' + i) || '').trim(),
          type: String(data.get('attack-type-' + i) || 'bludgeoning'),
          reach: Number(data.get('attack-reach-' + i)) || 5,
        };
        const range = Number(data.get('attack-range-' + i));
        if (Number.isFinite(range) && range > 0) {
          attack.normalRange = range;
          attack.longRange = Number(data.get('attack-long-' + i)) || range;
        }
        attacks.push(attack);
      }
      return {
        id: homebrewId(name), name,
        size: String(data.get('size') || 'M'),
        creatureType: String(data.get('creatureType') || 'humanoid'),
        ac: Number(data.get('ac')),
        hp: Number(data.get('hp')),
        speed: Number(data.get('speed')),
        str: Number(data.get('str')), dex: Number(data.get('dex')), con: Number(data.get('con')),
        int: Number(data.get('int')), wis: Number(data.get('wis')), cha: Number(data.get('cha')),
        cr: String(data.get('cr') || '').trim() || null,
        attacks, traits: String(data.get('traits') || ''), notes: String(data.get('notes') || ''),
        side: String(data.get('side') || 'hostile'),
      };
    }
    if (tab === 'items') {
      const name = String(data.get('name') || '').trim();
      const kind = String(data.get('kind') || 'gear');
      const item = {
        id: homebrewId(name), name, kind,
        weight: data.get('weight') === '' ? 0 : Number(data.get('weight')),
        note: String(data.get('note') || ''),
      };
      if (kind === 'potion') item.formula = String(data.get('formula') || '').trim();
      const radius = Number(data.get('lightRadius'));
      if (radius) item.light = {radius,color:String(data.get('lightColor'))};
      item.spellGrants = Array.from({length:4},(_,i) => ({
        reference:String(data.get('spell-'+i) ?? '').trim().toLowerCase(),
        uses:Number(data.get('uses-'+i)),rest:String(data.get('rest-'+i) ?? 'long'),
        ability:String(data.get('ability-'+i) ?? 'int'),
        cost:Number(data.get('cost-'+i)) || undefined,
      })).filter(grant=>grant.reference);
      // A charge spell keeps its name and level, so the sheet can list it without looking it up.
      for (const grant of item.spellGrants) if (grant.cost) {
        const spell = catalog?.spells.find(entry=>spellKey(entry)===grant.reference) ??
          loadSpellRules()[grant.reference] ?? draft?.spellGrants?.find(entry=>entry.reference===grant.reference);
        if (spell?.name) Object.assign(grant,{name:spell.name,level:spell.level});
      }
      const rarity = String(data.get('m-rarity') ?? '');
      if (rarity) {
        item.magic = {rarity, attunement: data.get('m-attune') === 'on', slot: String(data.get('m-slot') ?? '')};
        for (const [key] of magicNumbers) if (data.get('m-'+key)) item.magic[key] = Number(data.get('m-'+key));
        for (const [key] of magicFlags) if (data.get('m-'+key) === 'on') item.magic[key] = true;
        const resist = damageTypes.filter(type=>data.get('m-resist-'+type) === 'on');
        if (resist.length) item.magic.resist = resist;
        if (data.get('m-charges')) item.magic.charges = Number(data.get('m-charges'));
        const recharge = String(data.get('m-recharge') ?? '').trim();
        if (recharge) item.magic.recharge = recharge;
      }
      if (kind === 'weapon') {
        if (data.get('bonus')) item.bonus = Number(data.get('bonus'));
        item.baseWeapon = String(data.get('baseWeapon') ?? '');
        const dice = String(data.get('damage') ?? '').trim();
        if (dice) item.damage = dice;
        const damageType = String(data.get('damageType') ?? '');
        if (damageType) item.damageType = damageType;
        if (data.get('finesse') === 'on') item.finesse = true;
        if (data.get('reach')) item.reach = Number(data.get('reach'));
        if (data.get('normalRange')) item.normalRange = Number(data.get('normalRange'));
        if (data.get('longRange')) item.longRange = Number(data.get('longRange'));
        if (item.baseWeapon || data.get('enhancement')) item.enhancement = Number(data.get('enhancement'));
        item.animation = String(data.get('animation') ?? '');
        item.damageRiders = Array.from({length:4},(_,i) => ({
          formula:String(data.get('damage-'+i) ?? '').trim(),
          type:String(data.get('type-'+i) ?? ''),natural:Number(data.get('natural-'+i)) || undefined,
        })).filter(rider=>rider.formula);
      }
      if (kind === 'gear') {
        const formula = String(data.get('formula') || '').trim();
        if (formula) item.formula = formula;
      }
      return item;
    }
    const name = String(data.get('name') || '').trim();
    const resourceName = String(data.get('resourceName') || '').trim();
    return {
      id: homebrewId(name), name,
      className: String(data.get('className') || '').trim(),
      level: data.get('level') === '' ? null : Number(data.get('level')),
      description: String(data.get('description') || ''),
      resourceName,
      resourceMax: resourceName ? Number(data.get('resourceMax')) : null,
      resourceRest: resourceName ? String(data.get('resourceRest') || 'long') : null,
    };
  }

  function monsterForm(monster) {
    const attacks = [...(monster.attacks ?? [])];
    while (attacks.length < Math.min(8, Math.max(1, attacks.length + 1))) {
      attacks.push({name: '', bonus: 2, damage: '1d4', type: 'bludgeoning', reach: 5});
    }
    return `<form class="homebrew-form" data-homebrew-form>
      <div class="homebrew-fields">
        ${field('Creature name', 'name', monster.name, 'required maxlength="120"')}
        ${select('Size', 'size', monster.size, homebrewSizes.map((size) => [size, size]))}
        ${select('Type', 'creatureType', monster.creatureType, homebrewCreatureTypes.map((type) => [type, type]))}
        ${field('Armor Class', 'ac', monster.ac, 'type="number" min="1" max="40" required')}
        ${field('Hit points', 'hp', monster.hp, 'type="number" min="1" max="2000" required')}
        ${field('Speed (ft)', 'speed', monster.speed, 'type="number" min="0" max="120" required')}
        ${field('CR', 'cr', monster.cr ?? '', 'maxlength="12" placeholder="1/2"')}
        ${select('Default disposition', 'side', monster.side ?? 'hostile', [['hostile', 'Hostile'], ['neutral', 'Neutral']])}
      </div>
      <div class="homebrew-fields homebrew-abilities">
        ${['str', 'dex', 'con', 'int', 'wis', 'cha'].map((ability) =>
          field(ability.toUpperCase(), ability, monster[ability], 'type="number" min="1" max="30" required')).join('')}
      </div>
      <fieldset><legend>Attacks</legend>
        ${attacks.map((attack, index) => `<div class="homebrew-attack">
          ${field('Name', 'attack-name-' + index, attack.name, 'maxlength="80" placeholder="Scimitar"')}
          ${field('Bonus', 'attack-bonus-' + index, attack.bonus ?? 2, 'type="number" min="-10" max="40"')}
          ${field('Damage', 'attack-damage-' + index, attack.damage ?? '1d6', 'placeholder="1d6+2"')}
          ${select('Type', 'attack-type-' + index, attack.type ?? 'slashing', damageTypes.map((type) => [type, type]))}
          ${field('Reach', 'attack-reach-' + index, attack.reach ?? 5, 'type="number" min="5" max="30" step="5"')}
          ${field('Range', 'attack-range-' + index, attack.normalRange ?? '', 'type="number" min="5" max="600" step="5" placeholder="Melee"')}
          ${field('Long range', 'attack-long-' + index, attack.longRange ?? '', 'type="number" min="5" max="1200" step="5"')}
        </div>`).join('')}
        <p class="homebrew-hint">Leave an attack name blank to omit it. Traits and legendary actions still need a table ruling.</p>
      </fieldset>
      ${area('Traits & special abilities', 'traits', monster.traits, 'rows="4" maxlength="4000" placeholder="Pack Tactics. The creature has advantage on attack rolls against a creature if at least one ally is within 5 feet…"')}
      ${area('DM notes', 'notes', monster.notes, 'rows="2" maxlength="1000"')}
      ${validation(monsterProblems(monster))}
      <div class="homebrew-actions">
        <button class="button primary" type="submit">Save creature</button>
        ${selectedId ? '<button class="button outline" type="button" data-homebrew-action="delete">Delete</button>' : ''}
        <button class="button outline" type="button" data-homebrew-action="place-hint">Use in play</button>
      </div>
    </form>`;
  }

  function itemForm(item) {
    const baseWeapons = [...new Set([...(catalog?.weapons ?? []).map(weapon=>weapon.name),item.baseWeapon].filter(Boolean))];
    return `<form class="homebrew-form" data-homebrew-form>
      <div class="homebrew-fields">
        ${field('Item name', 'name', item.name, 'required maxlength="140"')}
        ${select('Kind', 'kind', item.kind, homebrewItemKinds.map((kind) => [kind, kind[0].toUpperCase() + kind.slice(1)]))}
        ${field('Weight (lbs)', 'weight', item.weight ?? 0, 'type="number" min="0" max="99999" step="0.1"')}
      </div>
      ${item.kind === 'potion' || item.kind === 'gear' ? field('Healing / dice formula', 'formula', item.formula ?? '', 'placeholder="2d4+2"') : ''}
      ${item.kind === 'weapon' ? `<fieldset><legend>Weapon</legend><div class="homebrew-fields">
        ${select('Base weapon','baseWeapon',item.baseWeapon ?? '',[['','Custom weapon'],...baseWeapons.map(name=>[name,name])])}
        ${select('Magic enhancement','enhancement',item.enhancement ?? '',[['','None'],[1,'+1'],[2,'+2'],[3,'+3']])}
        ${field('Attack total override','bonus',item.bonus,'type="number" min="-10" max="40" placeholder="Automatic"')}
        ${field('Base damage dice override','damage',item.damage,'placeholder="From base weapon"')}
        ${select('Base damage type','damageType',item.damageType ?? '',[['','From base weapon'],...damageTypes.map(type=>[type,type])])}
        ${field('Reach override (ft)','reach',item.reach,'type="number" min="5" max="30"')}
        ${field('Normal range override (ft)','normalRange',item.normalRange,'type="number" min="5" max="600"')}
        ${field('Long range override (ft)','longRange',item.longRange,'type="number" min="5" max="1200"')}
        <label class="homebrew-check"><input type="checkbox" name="finesse"${item.finesse ? ' checked' : ''}> Add finesse</label>
        ${select('Attack animation','animation',item.animation ?? '',[['','Automatic'],['none','None'],...animations.map(entry=>[entry.clipKey,entry.name])])}
      </div></fieldset>
      <details${item.damageRiders?.length ? ' open' : ''}><summary>Extra damage on hit</summary>
        <div class="homebrew-fields">${Array.from({length:4},(_,i)=>`
          ${field('Damage '+(i+1),'damage-'+i,item.damageRiders?.[i]?.formula,'placeholder="e.g. 2d6"')}
          ${select('Damage type','type-'+i,item.damageRiders?.[i]?.type ?? '',[['','Weapon damage type'],...damageTypes.map(type=>[type,type])])}
          ${select('Natural roll','natural-'+i,item.damageRiders?.[i]?.natural ?? '',[['','Any hit'],...Array.from({length:19},(_,n)=>[n+2,n===18?'20 only':(n+2)+' or higher'])])}`).join('')}</div>
      </details>` : ''}
      <details${item.magic ? ' open' : ''}><summary>Magic item</summary>
        <p class="homebrew-hint">Choose a rarity to make this a magic item. What you fill in here works in play while it is worn or held; anything else, write in Notes.</p>
        <div class="homebrew-fields">
          ${select('Rarity','m-rarity',item.magic?.rarity ?? '',[['','Not magic'],...magicRarities])}
          ${select('Worn on','m-slot',item.magic?.slot ?? '',[['','Held or carried'],...magicSlots])}
          <label class="homebrew-check"><input type="checkbox" name="m-attune"${item.magic?.attunement ? ' checked' : ''}> Needs attunement</label>
          ${magicNumbers.map(([key,label,least,most])=>field(label,'m-'+key,item.magic?.[key],'type="number" min="'+least+'" max="'+most+'"')).join('')}
          ${magicFlags.map(([key,label])=>`<label class="homebrew-check"><input type="checkbox" name="m-${key}"${item.magic?.[key] ? ' checked' : ''}> ${escape(label)}</label>`).join('')}
        </div>
        <p class="homebrew-hint">Resistances</p>
        <div class="homebrew-fields">${damageTypes.map(type=>`<label class="homebrew-check"><input type="checkbox" name="m-resist-${type}"${item.magic?.resist?.includes(type) ? ' checked' : ''}> ${escape(type)}</label>`).join('')}</div>
        <div class="homebrew-fields">
          ${field('Charges','m-charges',item.magic?.charges,'type="number" min="1" max="50" placeholder="None"')}
          ${field('Charges back at dawn','m-recharge',item.magic?.recharge,'placeholder="All, or e.g. 1d6+1"')}
        </div>
      </details>
      <details${item.spellGrants?.length ? ' open' : ''}><summary>Granted spells</summary>
        <p class="homebrew-hint">Choose a spell and its casting ability. Enter 0 uses for at-will casting, or a charge cost to cast it from the item’s charges.</p>
        <datalist id="item-spell-catalog">${[
          ...(catalog?.spells ?? []).filter(spell=>spell.edition==='2014').map(spell=>[spellKey(spell),spell.name]),
          ...Object.values(loadSpellRules()).filter(rule=>rule.reference.startsWith('hb|')).map(rule=>[rule.reference,rule.name]),
        ].map(([id,name])=>`<option value="${escape(id)}">${escape(name)}</option>`).join('')}</datalist>
        <div class="homebrew-fields">${Array.from({length:4},(_,i)=>`
          ${field('Spell '+(i+1),'spell-'+i,item.spellGrants?.[i]?.reference,'list="item-spell-catalog" placeholder="Search spells"')}
          ${field('Uses','uses-'+i,item.spellGrants?.[i]?.uses ?? 0,'type="number" min="0" max="20"')}
          ${field('Charge cost','cost-'+i,item.spellGrants?.[i]?.cost,'type="number" min="1" max="50" placeholder="None"')}
          ${select('Recharge','rest-'+i,item.spellGrants?.[i]?.rest ?? 'long',[['short','Short rest'],['long','Long rest']])}
          ${select('Casting ability','ability-'+i,item.spellGrants?.[i]?.ability ?? 'int',
          [['str','Strength'],['dex','Dexterity'],['con','Constitution'],['int','Intelligence'],['wis','Wisdom'],['cha','Charisma']])}`).join('')}</div>
      </details>
      <details${item.light ? ' open' : ''}><summary>Carried light</summary><div class="homebrew-fields">
        ${field('Glow radius (ft)','lightRadius',item.light?.radius,'type="number" min="5" max="120" placeholder="Off"')}
        ${field('Light color','lightColor',item.light?.color ?? '#ffbc69','type="color"')}
      </div></details>
      ${area('Notes', 'note', item.note, 'rows="3" maxlength="2000"')}
      ${validation(itemProblems(item))}
      <div class="homebrew-actions">
        <button class="button primary" type="submit">Save item</button>
        ${selectedId && !isWeaponPreset(selectedId) ? '<button class="button outline" type="button" data-homebrew-action="delete">Delete</button>' : ''}
        <button class="button outline" type="button" data-homebrew-action="copy-item">Copy for a sheet</button>
      </div>
      <p class="homebrew-hint">Potions with a formula appear under Use item in play. Weapons can also add an attack entry when copied to a sheet.</p>
    </form>`;
  }

  function featureForm(feature) {
    return `<form class="homebrew-form" data-homebrew-form>
      <div class="homebrew-fields">
        ${field('Feature name', 'name', feature.name, 'required maxlength="120"')}
        ${field('Class / subclass (optional)', 'className', feature.className ?? '', 'maxlength="80" placeholder="Fighter · Champion"')}
        ${field('Level', 'level', feature.level ?? '', 'type="number" min="1" max="20"')}
      </div>
      ${area('Description', 'description', feature.description, 'rows="6" maxlength="6000" required')}
      <fieldset><legend>Optional resource pool</legend>
        <div class="homebrew-fields">
          ${field('Resource name', 'resourceName', feature.resourceName ?? '', 'maxlength="80" placeholder="Ki, Rage, Focus…"')}
          ${field('Maximum', 'resourceMax', feature.resourceMax ?? '', 'type="number" min="1" max="99"')}
          ${select('Recovers on', 'resourceRest', feature.resourceRest ?? 'long', homebrewRests.map((rest) => [rest, rest === 'short' ? 'Short or long rest' : 'Long rest']))}
        </div>
        <p class="homebrew-hint">Resource pools track uses on the sheet and in play. Feature effects themselves still need a table ruling unless an existing class action covers them.</p>
      </fieldset>
      ${validation(featureProblems(feature))}
      <div class="homebrew-actions">
        <button class="button primary" type="submit">Save feature</button>
        ${selectedId ? '<button class="button outline" type="button" data-homebrew-action="delete">Delete</button>' : ''}
        <button class="button outline" type="button" data-homebrew-action="copy-feature">Copy for a sheet</button>
      </div>
    </form>`;
  }

  function spellsPanel() {
    const rules = Object.values(loadSpellRules()).filter((rule) => String(rule.source).toUpperCase() === 'HB' || String(rule.reference).startsWith('hb|'));
    return `<div class="homebrew-spells">
      <p>Custom spell automation lives in the <a class="text-link" href="#spell-library">Spell library</a>. Create a homebrew spell there, enable its rules when they are runnable, or leave effects empty and mark casts as manual from the character sheet.</p>
      <div class="homebrew-actions">
        <a class="button primary" href="#spell-library">${icon('sparkles', 16)} Open spell library</a>
        <a class="button outline" href="#spell-library" data-homebrew-create-spell>Create homebrew spell</a>
      </div>
      <h3>Saved homebrew spell rules · ${rules.length}</h3>
      ${rules.length ? `<ul class="homebrew-list">${rules.map((rule) => `<li>
        <strong>${escape(rule.name)}</strong>
        <span>${rule.enabled ? 'Enabled' : 'Draft'} · ${rule.level ? 'L' + rule.level : 'Cantrip'}${ruleProblemsBadge(rule)}</span>
      </li>`).join('')}</ul>` : '<p class="homebrew-hint">No HB-source spell rules saved yet.</p>'}
      <p class="homebrew-hint">Foundry JSON imports already exist on the Spell library page for matching published spells. Fully custom names use source <code>HB</code>.</p>
    </div>`;
  }

  function ruleProblemsBadge(rule) {
    try {
      // Lazy: show enabled/draft only; validation lives in the spell editor.
      return rule.enabled ? '' : ' · review in Spell library';
    } catch {
      return '';
    }
  }

  function listPanel() {
    const own = tab !== 'monsters' ? [] : DM_CREATURES.filter((data) => data.name.toLowerCase().includes(query.toLowerCase()));
    const entries = listHomebrew(tab).filter((entry) =>
      !query || [entry.name, entry.note, entry.className, entry.baseWeapon, tab === 'species' && entry.aliases?.join(' ')].filter(Boolean).join(' ').toLowerCase().includes(query.toLowerCase()));
    const kind = entryTypes[tab];
    return `<div class="homebrew-workspace-tools">
      <label class="search-field homebrew-search-field">${icon('search', 16)}<span class="sr-only">Search homebrew</span>
        <input type="search" class="homebrew-search" value="${escape(query)}" placeholder="Search ${escape(tab)}…"></label>
      <button type="button" class="button primary small" data-homebrew-action="new">${icon('plus', 14)} New ${escape(kind)}</button>
    </div>
    <aside class="homebrew-library" aria-label="Saved ${escape(tab)}">
      <div class="homebrew-entry-list">${own.map((data) => `<button type="button" data-homebrew-select="dm:${escape(data.name)}" aria-pressed="${selectedId === 'dm:' + data.name}">
        <strong>${escape(data.name)}</strong>
        <span>${escape(creatureType(data))} · CR ${escape(data.cr)}</span>
      </button>`).join('')}${entries.map((entry) => `<button type="button" data-homebrew-select="${escape(entry.id)}" aria-pressed="${selectedId === entry.id}">
        <strong>${escape(entry.name)}</strong>
        <span>${tab === 'monsters' ? escape(entry.creatureType) + ' · AC ' + entry.ac
          : tab === 'items' ? escape(entry.kind) : tab === 'species' ? escape(speciesSizes[entry.size]) + ' · ' + entry.speed + ' ft'
          : escape(entry.className || 'Feature')}</span>
      </button>`).join('') || (own.length ? '' : '<p class="homebrew-empty">No matching entries.</p>')}</div>
    </aside>`;
  }

  function render() {
    const pack = loadHomebrew();
    const shown = tab === 'monsters' && builtIn(selectedId);
    if (!shown) ensureDraft();
    host.innerHTML = `<section class="homebrew-desk" aria-label="Homebrew library">
      <header class="homebrew-heading">
        <div>
          <h1>Homebrew</h1>
          <p>Create and share custom species, creatures, items, features and spell rules.</p>
        </div>
        <div class="homebrew-actions">
          <button type="button" class="button outline small" data-homebrew-action="export">${icon('upload', 14)} Export pack</button>
          <button type="button" class="button outline small" data-homebrew-action="import">${icon('file', 14)} Import JSON</button>
          <input type="file" accept="application/json,.json" class="homebrew-import" hidden>
        </div>
      </header>
      <div class="library-tabs" aria-label="Homebrew kind">
        ${[['monsters', 'Creatures', {...pack.monsters, ...Object.fromEntries(DM_CREATURES.map((data) => ['dm:' + data.name, data]))}], ['species', 'Species', pack.species], ['items', 'Items', pack.items], ['features', 'Features', pack.features], ['spells', 'Spells', null]].map(([id, label, group]) =>
          `<button type="button" data-homebrew-tab="${id}" aria-pressed="${tab === id}">${escape(label)}${group ? `<span>${Object.keys(group).length}</span>` : ''}</button>`).join('')}
      </div>
      ${tab === 'spells' ? spellsPanel() : `<div class="homebrew-workspace">
        ${listPanel()}
        <div class="homebrew-editor">
          ${shown ? statBlock(shown) : `<header class="homebrew-selected"><div><h2>${escape(draft.name || 'Untitled')}</h2>
            <p>${selectedId ? 'Editing saved homebrew' : 'New draft · save to keep it in this browser'}</p></div></header>
          ${{monsters:monsterForm, items:itemForm, features:featureForm, species:speciesForm}[tab](draft,selectedId)}`}
        </div>
      </div>`}
      <p class="homebrew-status" role="status">${escape(statusText)}</p>
      <p class="homebrew-hint">Import a Wayfarer pack or a single species JSON file. Species assigned to a character travel with the sheet. Export your library to share it.</p>
    </section>`;
  }

  host.addEventListener('click', (event) => {
    const tabButton = event.target.closest('[data-homebrew-tab]');
    if (tabButton) {
      tab = tabButton.dataset.homebrewTab;
      selectedId = null;
      draft = null;
      query = '';
      render();
      return;
    }
    const selectButton = event.target.closest('[data-homebrew-select]');
    if (selectButton) {
      choose(selectButton.dataset.homebrewSelect);
      return;
    }
    const createSpell = event.target.closest('[data-homebrew-create-spell]');
    if (createSpell) {
      sessionStorage.setItem('wayfarer-create-homebrew-spell', '1');
      return;
    }
    const action = event.target.closest('[data-homebrew-action]')?.dataset.homebrewAction;
    const speciesAction = event.target.closest('[data-species-action]');
    if (!action && !speciesAction) return;
    try {
      if (speciesAction) editSpeciesRows(speciesAction);
      else if (action === 'new') createNew();
      else if (action === 'export') {
        downloadJSON(exportHomebrewPack(), 'wayfarer-homebrew.json');
        setStatus('Homebrew pack exported.');
        host.querySelector('.homebrew-status').textContent = statusText;
      } else if (action === 'export-species') {
        const entry = readForm(host.querySelector('[data-homebrew-form]'));
        const problems = speciesProblems(entry);
        if (problems.length) throw Error(problems.join(' '));
        downloadJSON(entry, (entry.id.slice(3).replaceAll(' ', '-') || 'species') + '.json');
        setStatus('Species exported.');
        host.querySelector('.homebrew-status').textContent = statusText;
      } else if (action === 'import') host.querySelector('.homebrew-import')?.click();
      else if (action === 'delete') {
        if (!selectedId || !window.confirm('Delete this homebrew entry from this browser?')) return;
        removeHomebrew(tab, selectedId);
        selectedId = null;
        draft = null;
        setStatus('Deleted.');
        render();
      } else if (action === 'place-hint') {
        setStatus('In Rooms → open a map → Room panel → choose a Homebrew creature → Add token.');
        host.querySelector('.homebrew-status').textContent = statusText;
      } else if (action === 'copy-item') {
        const item = readForm(host.querySelector('[data-homebrew-form]'));
        const sheetItem = itemToSheetEntry(item);
        const attack = itemToAttack(item);
        if (typeof onAddToCharacter === 'function') {
          const ok = onAddToCharacter({kind: 'item', item: sheetItem, attack});
          setStatus(ok ? 'Choose a character sheet, then use Add from homebrew — or copy succeeded.' : 'Open a character sheet Inventory and use “Add from homebrew”, or save this item and add it there.');
        } else {
          sessionStorage.setItem('wayfarer-homebrew-pending-item', JSON.stringify({item: sheetItem, attack}));
          setStatus('Saved to clipboard buffer. Open a character Inventory and click Add from homebrew.');
        }
        host.querySelector('.homebrew-status').textContent = statusText;
      } else if (action === 'copy-feature') {
        const feature = featureToSheetEntry(readForm(host.querySelector('[data-homebrew-form]')));
        sessionStorage.setItem('wayfarer-homebrew-pending-feature', JSON.stringify(feature));
        setStatus('Saved to clipboard buffer. Open a character sheet and click Add homebrew feature.');
        host.querySelector('.homebrew-status').textContent = statusText;
      }
    } catch (error) {
      setStatus(error.message);
      host.querySelector('.homebrew-status').textContent = statusText;
    }
  });

  host.addEventListener('submit', (event) => {
    const form = event.target.closest('[data-homebrew-form]');
    if (!form) return;
    event.preventDefault();
    try {
      const entry = readForm(form);
      if (tab === 'monsters') {
        monsterStatBlock(entry);
        saveHomebrewMonster(entry);
      } else if (tab === 'items') saveHomebrewItem(entry);
      else if (tab === 'species') saveHomebrewSpecies(entry, selectedId);
      else saveHomebrewFeature(entry);
      selectedId = entry.id;
      draft = structuredClone(entry);
      setStatus('Saved in this browser.');
      render();
    } catch (error) {
      setStatus(error.message);
      host.querySelector('.homebrew-status').textContent = statusText;
    }
  });

  host.addEventListener('change', (event) => {
    if (event.target.matches('.homebrew-import')) {
      void (async () => {
        try {
          const file = event.target.files?.[0];
          if (!file || file.size > 1_500_000) throw Error('Choose a homebrew JSON pack up to 1.5 MB.');
          const data = JSON.parse(await file.text());
          const pack = importHomebrewPack(data);
          selectedId = null;
          draft = null;
          const speciesId = data.version == null ? homebrewId(data.name) : Object.keys(data.species ?? {})[0];
          if (speciesId && Object.hasOwn(pack.species,speciesId)) {
            tab = 'species';
            query = '';
            setStatus(data.version == null ? 'Species imported.' : 'Homebrew pack imported.');
            choose(speciesId);
          } else {
            setStatus('Homebrew pack imported.');
            render();
          }
        } catch (error) {
          setStatus(error.message);
          host.querySelector('.homebrew-status').textContent = statusText;
        } finally {
          event.target.value = '';
        }
      })();
      return;
    }
    if (event.target.name === 'kind') {
      const form = host.querySelector('[data-homebrew-form]');
      if (!form) return;
      const current = readForm(form);
      draft = blankItem(current.name || 'Custom Item', event.target.value);
      if (current.note) draft.note = current.note;
      if (current.weight != null) draft.weight = current.weight;
      if (current.light) draft.light = current.light;
      if (current.spellGrants?.length) draft.spellGrants = current.spellGrants;
      render();
    }
  });

  host.addEventListener('input', (event) => {
    if (!event.target.matches('.homebrew-search')) return;
    query = event.target.value;
    const form = host.querySelector('[data-homebrew-form]');
    if (form) draft = readForm(form);
    render();
    const search = host.querySelector('.homebrew-search');
    if (search) {
      search.focus();
      const end = search.value.length;
      search.setSelectionRange(end, end);
    }
  });

  render();
}
