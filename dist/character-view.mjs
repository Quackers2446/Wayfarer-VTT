import {stormUpgrades,stormWeapons,thundermongerDice} from "./thundersmith-rules.mjs";
import {levelUpClasses} from "./character-level-up.mjs";
import {canLevelUp,characterXp,xpAtLevel,xpProgress} from "./campaign-progression.mjs";
import {lightActionForItem} from "./light-items.mjs";
import {itemArt,itemBadge,itemRarity,RARITY_NAMES} from "./item-art.mjs";
import {itemScore, wondrousCatalog} from "./wondrous-items.mjs";
import {attunedGear,gearBonus,inventoryKey,itemIdentity} from "./magic-inventory.mjs";
import {equippedAttacks,equipmentArmorClass,equipmentDefenses,equipmentItem,equipmentSlotNames,itemAttunement,itemAttunedBy,managesWeapons,occupiedEquipmentHands,planEquipmentChange,slotItem,usesEquippedGear} from "./equipment.mjs";
import {equipmentSlots} from "./loadout-state.mjs";
import {hasHestiasFury,hestiaName} from './hestias-fury.mjs';
import {escape, plural, signed, text} from "./format.mjs";
import {icon} from "./icons.mjs";
import {tokenPortrait} from "./character-token.mjs";
import {sheetSkills} from "./character-rules.mjs";
import {sheetEditor} from "./sheet-editor.mjs";
import {sheetEffectsPanel} from "./sheet-effects.mjs";
import {featureRules} from "./class-feature-view.mjs";
import {matchSpell, ruleKey, spellByKey, spellKey} from "./rules-library.mjs";

function homebrewFeaturePanel(character) {
  const features = character.homebrewFeatures ?? [];
  return `<section class="sheet-box" aria-labelledby="homebrew-features-heading">
    <header class="sheet-box-heading">
      <h2 id="homebrew-features-heading">Homebrew features</h2>
      <button class="button small outline" type="button" data-action="add-homebrew-feature">${icon("flame", 14)} Add homebrew feature</button>
    </header>
    <p class="sheet-rules-note">Custom class or subclass features. Resource pools track uses; the effects themselves still need a table ruling unless an existing play control covers them.</p>
    ${features.length ? `<div class="homebrew-feature-list">${features.map((feature) => `<details class="class-feature-rule">
      <summary><strong>${escape(feature.name)}</strong>
        <span>${feature.className ? escape(feature.className) + " · " : ""}${feature.level != null ? "Level " + feature.level + " · " : ""}Manual</span>
        <button type="button" class="icon-button-small delete-btn" data-action="remove-homebrew-feature" data-id="${escape(feature.id)}" aria-label="Remove ${escape(feature.name)}">${icon("trash", 14)}</button>
      </summary>
      <p>${escape(feature.description)}</p>
      ${feature.resource ? `<p class="sheet-rules-note">${escape(feature.resource.name)} · ${feature.resource.unlimited ? "Unlimited" : (feature.resource.current ?? feature.resource.maximum)+" / "+feature.resource.maximum} · ${feature.resource.rest === "short" ? "Short or long rest" : "Long rest"}</p>` : ""}
    </details>`).join("")}</div>` : '<p class="sheet-empty">No homebrew features on this sheet yet.</p>'}
  </section>`;
}

export function sheetPath(character, section = "overview") {
  if (character.dashboardShareId) return dashboardSheetPath(character.dashboardShareId,section);
  return "#characters/" + encodeURIComponent(character.id) + (section === "overview" ? "" : "/" + section);
}

export const dashboardSheetPath = (id,section="overview") => "#characters/shared/"+encodeURIComponent(id)+(section==="overview" ? "" : "/"+section);

export function initials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("");
}

export function characterProfile(character) {
  return [character.species, character.characterClass].filter(Boolean).map(escape).join(" · ");
}

function sections(character, embedded) {
  return [
    ["overview", "Overview"],
    ["actions", "Actions"],
    ["skills", "Skills & Saves"],
    ["inventory", "Inventory"],
    ["spells", "Spells"],
    ...(character.rulesDetails ? [["rules", "Rules"]] : []),
    ...(embedded ? [] : [["edit", "Edit sheet"]]),
  ];
}

const sectionIcons = {overview:"compass",actions:"sword",skills:"dice",inventory:"database",spells:"sparkles",rules:"book",edit:"edit"};

/** Each ability as it stands with what is worn. The sheet's own scores are left as they were written. */
function wornAbilities(character) {
  return character.abilities.map(ability => {
    const score = itemScore(character, ability.abbr.toLowerCase());
    if (score <= (ability.score ?? 0)) return ability;
    const modifier = Math.floor((score - 10) / 2), own = ability.modifier ?? 0;
    return {...ability, score, modifier, fromItem: true, own, ...(ability.save != null && {save: ability.save + modifier - own})};
  });
}

function health(character, compact) {
  let {hp, maxHp, tempHp} = character;
  // A character in a room already carries these hit points; on the desk they are only shown.
  const con = !character.gameActorId && Number.isFinite(maxHp) && wornAbilities(character).find(ability => ability.abbr === "CON" && ability.fromItem);
  const extra = con ? Math.max(0, con.modifier - con.own) * (character.level ?? 1) : 0;
  if (extra) {
    if (hp >= maxHp) hp += extra;
    maxHp += extra;
  }
  const available = Number.isFinite(hp) && Number.isFinite(maxHp) && maxHp > 0;
  const ratio = available ? Math.max(0, Math.min(1, hp / maxHp)) : null;
  return `<div class="sheet-vital health">
    <div class="vital-label">${icon("heart", 17)} Hit points <button type="button" class="vital-edit-btn" data-action="edit-vitals" aria-label="Edit hit points and combat stats" title="Edit stats">${icon("edit", 13)}${compact ? '' : ' Edit'}</button></div>
    <div class="health-values">
      <div><strong>${text(hp)}</strong>${maxHp != null ? `<span aria-label="Maximum hit points"> / ${text(maxHp)}</span>` : ""}</div>
      ${tempHp > 0 ? `<span class="hp-temp">${text(tempHp)} temp HP</span>` : ""}
    </div>
    ${ratio !== null ? `<meter class="health-meter${ratio <= 0.25 ? " health-low" : ""}" min="0" max="${maxHp}"
      value="${Math.max(0, Math.min(hp, maxHp))}" aria-label="Hit points remaining"></meter>` : ""}
  </div>`;
}

function feetStat(value) {
  if (value == null || value === "") return "—";
  if (typeof value === "number" && Number.isFinite(value)) return text(value) + " ft";
  return /^\d+(\.\d+)?$/.test(String(value)) ? text(value) + " ft" : text(value);
}

function xpRow(character) {
  if (character.level == null) return "";
  const bar = xpProgress(character.level, character.xp ?? characterXp(character)), count = value => value.toLocaleString("en-US");
  const note = bar.next == null ? "Highest level" : bar.ready ? "Ready for level " + (bar.level + 1)
    : count(bar.next - bar.have) + " more for level " + (bar.level + 1) + (bar.level < 6 ? " · free to level up until level 6" : "");
  return `<div class="sheet-xp${bar.ready ? " is-ready" : ""}">
    <p><strong>Experience</strong><span>${count(bar.have)}${bar.next == null ? "" : " / " + count(bar.next)} XP</span></p>
    <progress max="1" value="${bar.part.toFixed(4)}" aria-label="Experience toward the next level"></progress>
    <small>${note}</small>
  </div>`;
}

function vitals(character, compact = false) {
  const stats = [
    ...(character.tacticalDetails ? [] : [["Armor class", text(character.ac), "shield"]]),
    ["Initiative", signed(character.initiative), "dice"],
    ["Speed", feetStat(character.speed), "footprints"],
    ...(!compact || character.swimSpeed ? [["Swim speed", feetStat(character.swimSpeed), "footprints"]] : []),
    ...(!compact || character.flySpeed ? [["Fly speed", feetStat(character.flySpeed), "footprints"]] : []),
    ["Proficiency", signed(character.proficiency), "award"],
    ["Passive perception", text(character.passivePerception), "eye"],
  ];
  return `<section class="sheet-vitals${compact ? ' sheet-vitals-compact' : ''}" aria-label="Combat stats">${health(character,compact)}
    ${stats.map(([label, value, symbol]) => `<div class="sheet-vital">
      <div class="vital-label">${icon(symbol, 17)} ${label}${compact ? '' : ` <button type="button" class="vital-edit-btn" data-action="edit-vitals" aria-label="Edit ${label}" title="Edit stats">${icon("edit", 12)}</button>`}</div>
      <strong>${value}</strong>
    </div>`).join("")}
  </section>`;
}

function abilityScores(character) {
  return `<section class="sheet-box" aria-labelledby="ability-heading">
    <header class="sheet-box-heading">
      <h2 id="ability-heading">Ability scores</h2>
      <button type="button" class="button small outline" data-action="edit-abilities">${icon("edit", 14)} Edit scores</button>
    </header>
    <dl class="sheet-abilities">${wornAbilities(character).map((ability) => `<div>
      <dt>${escape(ability.label)}</dt>
      <dd><strong aria-label="Modifier ${signed(ability.modifier)}">${signed(ability.modifier)}</strong>
        <span>Score ${text(ability.score)}${ability.fromItem ? " · item" : ""}</span></dd>
    </div>`).join("")}</dl>
  </section>`;
}

function describe(value) {
  // A few supplied workbooks keep long rules excerpts in the name cell.
  for (const match of value.matchAll(/\s(?=\(|[-–—]\s)/g)) {
    const note = value.slice(match.index + 1);
    if (match.index > 100 || note.length < 100) break;
    if (note.startsWith("(") && /^\([^)]{0,70}\)/.test(note)) continue;
    return {name: value.slice(0, match.index), note};
  }
  return {name: value, note: ""};
}

function notes({name, note}) {
  return note ? `<details class="sheet-note"><summary aria-label="Notes for ${escape(name)}">Notes</summary>
    <p>${escape(note)}</p></details>` : "";
}

function attackList(attacks, {editable = true} = {}) {
  if (!attacks.length) {
    return `<p class="sheet-empty">No actions or attacks recorded yet. Click "Add action" above.</p>`;
  }
  return `<ul class="attack-list">${attacks.map((attack, index) => {
    const description = describe(attack.name);
    const sourceIndex = attack.sheetIndex ?? index;
    return `<li data-attack-index="${index}">
      <div class="attack-list-item-header">
        <h3>${escape(description.name)}</h3>
        ${!editable || attack.stormWeapon || attack.stormHarpoon ? "" : `<div class="attack-list-controls">
          <button type="button" class="icon-button-small" data-action="edit-attack" data-index="${sourceIndex}" aria-label="Edit ${escape(description.name)}" title="Edit action">${icon("edit", 14)}</button>
          <button type="button" class="icon-button-small delete-btn" data-action="delete-attack" data-index="${sourceIndex}" aria-label="Delete ${escape(description.name)}" title="Delete action">${icon("trash", 14)}</button>
        </div>`}
      </div>
      ${[attack.bonus, attack.damage].some((value) => value != null && value !== "") ? `<dl>
        ${attack.bonus != null && attack.bonus !== "" ? `<div><dt>Attack</dt><dd>${signed(attack.bonus)}</dd></div>` : ""}
        ${attack.damage ? `<div><dt>Damage</dt><dd>${text(attack.damage)}</dd></div>` : ""}
        ${(attack.damageRiders ?? []).map(rider=>`<div><dt>Extra damage${rider.natural ? " · natural "+text(rider.natural)+(rider.natural<20 ? "+" : "") : ""}</dt>
          <dd>${text(rider.formula)}${rider.type ? " "+text(rider.type) : ""}</dd></div>`).join("")}
      </dl>` : ""}
      ${notes(description)}
    </li>`;
  }).join("")}</ul>`;
}

function overview(character, embedded) {
  const facts = [
    ["Background", character.background], ["Alignment", character.alignment],
    ["Player", character.player], ["Experience", character.xp == null ? null : xpAtLevel(character.xp, character.level).toLocaleString()],
  ].filter(([, value]) => value != null && value !== "");
  const loadoutActive=!character.wildShape && managesWeapons(character);
  const attacks=loadoutActive ? equippedAttacks(character) : character.attacks;
  return `${embedded && character.gameActorId ? `<div data-sheet-effects>${sheetEffectsPanel(character.activeEffects)}</div>` : ''}
    ${!embedded || character.gameActorId ? equipmentPanel(character,{quickSwap:true}) : ''}
    ${abilityScores(character)}
    <div class="sheet-overview-row">
      <section class="sheet-box" aria-labelledby="quick-actions-heading">
        <header class="sheet-box-heading">
          <h2 id="quick-actions-heading">Quick actions</h2>
          <div style="display:flex; align-items:center; gap:8px;">
            <button class="button small outline" type="button" data-action="add-attack">${icon("plus", 14)} Add action</button>
            ${embedded ? '<button class="button small outline" type="button" data-action="game-sheet-section" data-id="actions">All actions</button>' :
               `<a class="text-link" href="${sheetPath(character, "actions")}">All actions</a>`}
          </div>
        </header>
        ${attackList(attacks.slice(0, 3),{editable:!loadoutActive})}
      </section>
      <section class="sheet-box sheet-profile" aria-labelledby="details-heading">
        <header class="sheet-box-heading">
          <h2 id="details-heading">Character details</h2>
          <button type="button" class="button small outline" data-action="edit-details">${icon("edit", 14)} Edit details</button>
        </header>
        ${facts.length ? `<dl class="profile-facts">${facts.map(([label, value]) =>
          `<div><dt>${label}</dt><dd>${text(value)}</dd></div>`).join("")}</dl>` : ""}
        <div class="sheet-source">
          <span>${icon("sheet", 16)} <span>${escape(character.sourceName || "Imported character")}</span></span>
          ${embedded ? "" : `<button type="button" class="text-link delete-link" data-action="confirm-remove" data-id="${escape(character.id)}">Remove character</button>`}
        </div>
      </section>
    </div>`;
}

function skillContent(character) {
  const saves = wornAbilities(character).filter((ability) => ability.save != null);
  return `<div class="sheet-skill-row">
    ${saves.length ? `<section class="sheet-box" aria-labelledby="saving-throws-heading">
      <header class="sheet-box-heading"><h2 id="saving-throws-heading">Saving throws</h2></header>
      <dl class="modifier-list">${saves.map(({label, save}) =>
        `<div><dt>${escape(label)}</dt><dd>${signed(save)}</dd></div>`).join("")}</dl>
    </section>` : ""}
    <section class="sheet-box" aria-labelledby="skills-heading">
      <header class="sheet-box-heading">
        <h2 id="skills-heading">Skills</h2>
        <button type="button" class="button small outline" data-action="edit-skills">${icon("edit", 14)} Edit training</button>
      </header>
      ${character.skills.length ? `<dl class="modifier-list skill-list">${character.skills.map(({name, bonus, base}) =>
        `<div><dt>${escape(name)}</dt><dd>${bonus == null && base != null ? `<span class="sheet-base-value">Base ${signed(base)}</span>` : signed(bonus)}</dd></div>`).join("")}</dl>` : '<p class="sheet-empty">No skill training recorded.</p>'}
    </section>
  </div>`;
}

function rulesContent(character, embedded) {
  const rules = character.rulesDetails;
  const joined = (entries) => Array.isArray(entries) ? entries.join(", ") : "";
  const hitDice = Object.entries(rules.hitDice ?? {}).map(([die, count]) => `${count}d${die}`).join(" + ");
  const sizeChoices=rules.sizeChoices ?? [];
  const chooseSize=sizeChoices.length>1 && (!embedded || character.roomSizeEditable);
  const facts = [
    ["Size", rules.size], ["Darkvision", rules.darkvision ? `${rules.darkvision} ft` : ""],
    ["Other movement", joined(rules.extraSpeeds)], ["Total Hit Dice", hitDice],
    ["Base AC before gear and features", character.tacticalDetails ? null : rules.baseAC],
    ["Base Passive Perception before training", rules.basePerception],
    ["Damage resistances", joined(rules.resistances)], ["Damage immunity", hasHestiasFury(character) ? "Fire · "+hestiaName : ""], ["Trained skills", joined(rules.skillTraining)],
    ["Languages", joined(rules.languages)], ["Tools", joined(rules.tools)],
    ["Armor training", joined(rules.armor)], ["Weapon training", joined(rules.weapons)], ["Feats", joined(rules.feats)],
  ].filter(([,value]) => value != null && value !== "");
  const features = Array.isArray(rules.features) ? rules.features : [];
  const choices = Array.isArray(rules.choices) ? rules.choices : [];
  const speciesSpells = Array.isArray(rules.speciesSpells) ? rules.speciesSpells.filter(Array.isArray) : [];
  const artificer=rules.classDetails?.classes.some(entry=>entry.name==='Artificer');
  const editionLabel=year=>artificer ? (year==='2024' ? 'Eberron · 2024 rules' : 'Tasha’s · 2014 rules') : year+' 5e';
  return `<section class="sheet-box sheet-rules" aria-labelledby="sheet-rules-heading">
    <header class="sheet-box-heading"><h2 id="sheet-rules-heading">Character rules</h2>
      ${embedded ? `<span class="tag">${escape(editionLabel(rules.edition))}</span>` : `<label class="sheet-edition">Rules edition
        <select id="character-rules-edition">
          <option value="">Auto (${escape(artificer ? editionLabel(rules.edition) : rules.edition)})</option>
          ${["2014","2024"].map((year) => `<option value="${year}"${character.rulesEditionOverride === year ? " selected" : ""}>${escape(editionLabel(year))}</option>`).join("")}
        </select>
      </label>`}
    </header>
    ${rules.derived?.length ? `<p class="sheet-rules-note"><strong>Filled from the rules</strong> ${escape(joined(rules.derived))}.</p>` : ""}
    <p class="sheet-rules-note">Blank choices and rolls can still be filled in on your workbook. Base values are shown where equipment or training could change the total.</p>
    ${facts.length ? `<dl class="profile-facts">${facts.map(([label,value]) => label==='Size' && chooseSize ?
      `<div><dt><label for="character-species-size">Size</label></dt><dd class="sheet-size">
        <select id="character-species-size">
          ${rules.sizeCode ? '' : '<option value="" selected disabled>Choose size</option>'}
          ${sizeChoices.map(({code,name})=>`<option value="${escape(code)}"${code===rules.sizeCode ? ' selected' : ''}>${escape(name)}</option>`).join('')}
        </select>
      </dd></div>` : `<div><dt>${label}</dt><dd>${text(value)}</dd></div>`).join("")}</dl>` : ""}
    ${features.length ? `<div class="sheet-rule-groups">${features.map(({name,entries}) =>
      `<div><h3>${escape(name)}</h3><p>${escape(joined(entries))}</p></div>`).join("")}</div>` : ""}
    ${rules.speciesNotes?.length ? `<div class="sheet-rule-groups sheet-species-traits">${rules.speciesNotes.map(({name,description}) =>
      `<div><h3>${escape(name)}</h3><p>${escape(description)}</p></div>`).join("")}</div>` : ""}
    ${speciesSpells.length ? `<div class="sheet-rule-groups"><div><h3>Spells granted by species</h3><ul>${speciesSpells.map(([level,name,source,usage]) => {
      const spell = source ? spellByKey(String(source).toLowerCase()+"|"+ruleKey(name)) : matchSpell(name);
      const label = spell ? `<button type="button" class="spell-link" data-action="spell" data-id="${escape(spellKey(spell))}">${escape(spell.name)}</button>` : text(name);
      return `<li>${label} · From level ${text(level)}${usage ? " · " + escape(usage) : ""}</li>`;
    }).join("")}</ul></div></div>` : ""}
    ${choices.length ? `<div class="sheet-rule-groups"><div><h3>Options in the rules</h3><ul>${choices.map((choice) => `<li>${escape(choice)}</li>`).join("")}</ul></div></div>` : ""}
    ${rules.sources?.length ? `<p class="sheet-rules-note"><strong>Sources</strong> ${escape(joined(rules.sources))}.</p>` : ""}
  </section>${featureRules(character)}`;
}

function searchField(label) {
  return `<label class="search-field sheet-search">${icon("search", 18)}<span class="sr-only">${label}</span>
    <input type="search" id="sheet-search" placeholder="${label}…"></label>`;
}

function attunementTracker(character) {
  const items = character.items ?? [];
  const bound = attunedGear({...character,id:character.gameActorId ?? character.id});
  const shown = bound;
  const slots = shown.length;
  return `<section class="attunement-tracker" aria-label="Attunement"><h3>Attunement ${slots}/3</h3>
    <p>${shown.length ? shown.map(item => escape(item.name)+(item.equippedBy || usesEquippedGear(character,item) ? " · equipped" : "")).join(", ") : "No attuned items."}</p>
    <ul class="shop-list">${items.filter(item => (item.quantity??1)>0 && (item.unidentified || itemAttunement(item) || item.wondrous && item.effects && !item.formula && !item.effects.drink && !equipmentItem(item))).map(item => {
      const key = inventoryKey(item);
      const name = itemIdentity(item);
      const actions = [
        item.unidentified ? `<button type="button" class="button outline small" data-action="magic-item" data-magic="identify" data-id="${escape(key)}">Identify</button>` : "",
        !item.unidentified && itemAttunement(item) && itemAttunedBy(item) !== (character.gameActorId ?? character.id) ? `<button type="button" class="button outline small" data-action="magic-item" data-magic="attune" data-id="${escape(key)}">Attune</button>` : "",
        itemAttunedBy(item) ? `<button type="button" class="button outline small" data-action="magic-item" data-magic="unattune" data-id="${escape(key)}">End attunement</button>` : "",
        !equipmentItem(item) && (item.attunedBy || item.wondrous && !itemAttunement(item) && !item.unidentified) && item.equippedBy !== (character.gameActorId ?? character.id) ? `<button type="button" class="button outline small" data-action="magic-item" data-magic="equip" data-id="${escape(key)}">Equip</button>` : "",
        item.equippedBy ? `<button type="button" class="button outline small" data-action="magic-item" data-magic="unequip" data-id="${escape(key)}">Unequip</button>` : "",
      ].filter(Boolean).join("");
      return `<li class="shop-row"><span>${itemBadge(item,'small')} ${escape(name)}</span><span class="shop-row-trade">${actions}</span></li>`;
    }).join("")}</ul></section>`;
}

const slotIcons={mainHand:'sword',offHand:'hand',armor:'shield',cloak:'shieldCheck',ring1:'hand',ring2:'hand',boots:'footprints',head:'eye',gloves:'hand'};

function equipmentPanel(character,{quickSwap=false}={}) {
  const {armor,shield}=equipmentDefenses(character);
  const gear=(character.items ?? []).map((item,index)=>({item,index,rule:equipmentItem(item)})).filter(entry=>entry.rule);
  const slots=equipmentSlots.filter((slot,index)=>index<3 || gear.some(({rule})=>rule.slots.includes(slot)) || slotItem(character,slot));
  const attacks=managesWeapons(character) ? equippedAttacks(character) : [];
  const main=equipmentItem(slotItem(character,'mainHand'));
  const usingBoth=Boolean(main?.props?.twoHanded || character.loadout?.grip==='two');
  const canChange=character.roomSheetEditable!==false && !character.wildShape && !character.equipmentChangeUsed && character.equipmentTurn!==false;
  const roundMessage=character.equipmentChangeUsed ? 'Equipment change used this round.' :
    character.equipmentTurn===false ? 'Change equipment on your turn.' : 'One equipment change available this round.';
  return `<aside class="equipment-panel${quickSwap ? ' sheet-box equipment-overview' : ''}" aria-labelledby="equipment-heading">
    <header><h3 id="equipment-heading" tabindex="-1">Equipped</h3>${!quickSwap && character.ac!=null ? `<span>${icon('shield',16)} <strong>${text(character.ac)}</strong> AC</span>` : ''}</header>
    ${character.wildShape ? '<p>Equipment is unavailable in Wild Shape.</p>' : ''}
    ${character.equipmentRound ? `<p aria-live="polite">${roundMessage}</p>` : ''}
    <ul>${slots.map(slot=>{
      const item=slotItem(character,slot);
      const imported=slot==='armor' ? armor : slot==='offHand' ? shield : null;
      const name=itemIdentity(item) ?? imported?.name ?? (slot==='offHand' && usingBoth ? 'Holding main weapon' :
        slot==='mainHand' && !managesWeapons(character) && character.attacks?.length ? 'Uses sheet attacks' :
          slot==='armor' ? 'Unarmored' : 'Empty');
      const attack=attacks.find(entry=>entry.equipmentSlot===slot);
      const info=equipmentItem(item);
      const itemLabel=imported && !item ? 'From sheet' : attack?.damage ? `${signed(attack.bonus)} to hit · ${attack.damage}` :
        info?.kind==='shield' ? '+'+info.ac+' AC' : '';
      const candidates=quickSwap && canChange ? gear.filter(entry=>entry.item!==item && entry.rule.slots.includes(slot)) : [];
      const art=itemArt(item);
      return `<li class="equipment-slot${item || imported ? ' occupied' : ''}" data-equipment-slot="${slot}"${art?.rarity ? ` data-rarity="${art.rarity}" style="--rarity:${art.color}"` : ''}>
        ${art ? itemBadge(item) : `<div class="equipment-slot-icon">${icon(slotIcons[slot],20)}</div>`}
        <div class="equipment-slot-body"><span>${equipmentSlotNames[slot]}</span><strong>${escape(name)}</strong>
          ${item?.artificerInfusion ? `<small>${escape(item.artificerInfusion.name)}${item.artificerInfusion.maximum ? ' · '+item.artificerInfusion.charges+'/'+item.artificerInfusion.maximum+' charges' : ''}</small>` : ''}
          ${itemLabel ? `<small>${escape(itemLabel)}</small>` : ''}</div>
        ${canChange && (item || imported) ? `<button type="button" class="icon-button-small" data-action="equipment-change"
          data-slot="${slot}" title="Unequip ${escape(name)}" aria-label="Unequip ${escape(name)}">${icon('close',13)}</button>` : ''}
        ${canChange && slot==='mainHand' && info?.props?.versatile ? `<button type="button" class="button outline small equipment-grip"
          data-action="equipment-change" data-slot="mainHand" data-grip="${usingBoth ? 'one' : 'two'}">${usingBoth ? 'Use one hand' : 'Use both hands'}</button>` : ''}
        ${candidates.length ? `<details class="equipment-swap" name="overview-equipment">
          <summary aria-label="${item || imported ? 'Swap' : 'Equip'} ${equipmentSlotNames[slot].toLowerCase()}">${item || imported ? 'Swap' : 'Equip'} ${icon('down',14)}</summary>
          <div class="equipment-options">${candidates.map(({item,index,rule})=>equipmentChoice(character,index,slot,rule,item.name)).join('')}</div>
        </details>` : ''}
      </li>`;
    }).join('')}</ul>${handheldLightControls(character,quickSwap)}
  </aside>`;
}

function handheldLightControls(character,quickSwap) {
  if (!character.gameActorId || character.wildShape) return '';
  const light=character.handLight;
  if (light) return `<div class="equipment-light">
    <strong>${icon('flame',16)} ${escape(light.name)} lit</strong>
    <button type="button" class="button outline small" data-action="light-item" data-light="drop">Set down</button>
    <button type="button" class="button outline small" data-action="light-item" data-light="extinguish">Extinguish</button>
  </div>`;
  if (!quickSwap) return '';
  const choices=new Set(character.items.map(item=>lightActionForItem(character,item)).filter(Boolean));
  if (!choices.size) return '';
  const handsFull=occupiedEquipmentHands(character)===2;
  return `<div class="equipment-light">
    ${[...choices].map(kind=>`<button type="button" class="button outline small" data-action="light-item"
      data-light="${kind}" ${handsFull ? 'disabled' : ''}>${icon('flame',14)} Light ${kind}</button>`).join('')}
    ${handsFull ? '<small>Free a hand to hold a light.</small>' : ''}
  </div>`;
}

function equipmentPicker(character,index) {
  const item=character.items[index], rule=equipmentItem(item);
  if (!rule || character.wildShape) return '';
  const worn=equipmentSlots.find(slot=>slotItem(character,slot)===item);
  if (character.equipmentChangeUsed || character.equipmentTurn===false) return worn ? '<small class="equipment-worn">Equipped</small>' : '';
  const labels=rule.slots.filter(slot=>slot!==worn);
  if (!labels.length) return '<small class="equipment-worn">Equipped</small>';
  return `<details class="equipment-picker"><summary>${worn ? 'Move to slot' : 'Equip'}</summary>
    <div class="equipment-options">${labels.map(slot=>equipmentChoice(character,index,slot,rule,equipmentSlotNames[slot])).join('')}</div></details>`;
}

function equipmentChoice(character,index,slot,rule,label) {
  const item=character.items[index];
  try {
    const change=planEquipmentChange(character,{slot,item});
    const next={...character,loadout:change.loadout,items:change.items};
    const before=equipmentArmorClass(character), after=equipmentArmorClass(next);
    const currentAC=character.ac ?? (before!=null ? before+gearBonus(character,'ac') : null);
    const updatedAC=after==null ? null : currentAC==null ? after+gearBonus(next,'ac') :
      currentAC+after-(before ?? 0)+gearBonus(next,'ac')-gearBonus(character,'ac');
    const attack=rule.kind==='weapon' && equippedAttacks(next).find(entry=>entry.equipmentId===change.item.instanceId);
    const oldAttack=attack && equippedAttacks(character).find(entry=>entry.equipmentSlot===slot);
    const attackChange=attack?.damage ? (oldAttack?.damage ?
      signed(oldAttack.bonus)+' · '+oldAttack.damage+' → '+signed(attack.bonus)+' · '+attack.damage :
      signed(attack.bonus)+' to hit · '+attack.damage) : null;
    const facts=[change.previous ? 'Replaces '+change.previous.name : null,
      Number.isFinite(updatedAC) && updatedAC!==currentAC ? (currentAC==null ? updatedAC+' AC' : currentAC+' → '+updatedAC+' AC') : null,
      attackChange].filter(Boolean);
    return `<div><button type="button" class="button outline small" data-action="equipment-change" data-index="${index}"
      data-slot="${slot}">${escape(label)}</button>${facts.length ? '<small>'+escape(facts.join(' · '))+'</small>' : ''}</div>`;
  } catch (error) {
    return `<div><button type="button" class="button outline small" disabled>${escape(label)}</button>
      <small>${escape(error.message)}</small></div>`;
  }
}

function inventoryContent() {
  return `<section class="sheet-box" aria-labelledby="inventory-heading">
    <header class="sheet-box-heading">
      <h2 id="inventory-heading">Inventory</h2>
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <button class="button small outline" type="button" data-action="add-item">${icon("plus", 14)} Add item</button>
        <button class="button small outline" type="button" data-action="add-homebrew-item">${icon("flame", 14)} Add from homebrew</button>
        ${searchField("Search items")}
      </div>
    </header>
    <div id="sheet-results"></div>
  </section>`;
}

function spellContent(character) {
  const canFilterPrepared = character.spells.some((spell) => spell.prepared) && character.spells.some((spell) => !spell.prepared);
  return `<section class="sheet-box" data-spell-sheet="${escape(character.id)}" aria-labelledby="spells-heading">
    <header class="sheet-box-heading spell-heading">
      <h2 id="spells-heading">Spells</h2>
      <div style="display:flex; align-items:center; gap:8px;">
        <button class="button small outline" type="button" data-action="add-spell">${icon("plus", 14)} Add spell</button>
        <div class="spell-stats">
          ${character.spellDC != null ? `<span>Save DC <strong>${text(character.spellDC)}</strong></span>` : ""}
          ${character.spellAttack != null ? `<span>Spell attack <strong>${signed(character.spellAttack)}</strong></span>` : ""}
        </div>
      </div>
    </header>
    <div class="sheet-slots-wrapper" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; padding:8px 17px; border-bottom:1px solid var(--sheet-border);">
      ${Object.keys(character.spellSlots ?? {}).length ? `<dl class="sheet-slot-summary" style="margin:0;">${Object.entries(character.spellSlots).map(([level,{current,maximum}]) =>
        `<div><dt>Level ${text(level)} slots</dt><dd>${text(current)} / ${text(maximum)}</dd></div>`).join("")}</dl>` : `<span style="color:var(--muted); font-size:.86rem;">No spell slots recorded</span>`}
      <button class="button small outline" type="button" data-action="edit-slots">${icon("edit", 14)} Edit slots</button>
    </div>
    ${character.resources?.pactMagic ? `<dl class="sheet-slot-summary"><div><dt>Pact Magic · level ${character.resources.pactMagic.slotLevel}</dt>
      <dd>${character.resources.pactMagic.current} / ${character.resources.pactMagic.maximum}</dd><small>Short or long rest</small></div></dl>` : ""}
    <div class="sheet-filters">${searchField("Search spells")}
      ${canFilterPrepared ? `<label class="prepared-filter"><input id="prepared-only" type="checkbox"> Prepared only</label>` : ""}
    </div>
    <div id="sheet-results"></div>
  </section>`;
}

export function fillSheetResults(character, section) {
  const target = document.querySelector("#sheet-results");
  const query = document.querySelector("#sheet-search")?.value.trim().toLowerCase() ?? "";
  if (!target) return;
  if (section === "inventory") {
    const items = character.items.map((item, index) => ({...item, originalIndex: index}))
      .filter((item) => itemIdentity(item).toLowerCase().includes(query));
    target.innerHTML = `<div class="equipment-inventory">${equipmentPanel(character)}<div class="equipment-backpack">`+attunementTracker(character)+`
      <dl class="sheet-slot-summary sheet-currency" aria-label="Coins">${["cp","sp","ep","gp","pp"].map(unit=>`<div><dt>${unit.toUpperCase()}</dt><dd>${text(character.currency?.[unit] ?? 0)}</dd></div>`).join("")}</dl>
      ${character.delvePurse ? `<dl class="sheet-slot-summary" aria-label="Run purse">
        <div><dt>Run purse</dt><dd>${Object.entries(character.delvePurse.currency??{}).filter(([,quantity])=>quantity>0).map(([unit,quantity])=>`${text(quantity)} ${text(unit)}`).join(" · ")||"0 gp"}</dd></div>
        <div><dt>Run XP</dt><dd>${text(character.delvePurse.xp??0)}</dd></div>
      </dl>` : ""}
      ${character.roomInventoryEditable!==false ? `<div class="sheet-coin-actions">
        <button type="button" class="button outline small" data-action="add-gold">${icon("plus",14)} Add gold</button>
        ${character.gameActorId ? `<button type="button" class="button outline small" data-action="drop-coins">Drop coins</button>` : ""}
      </div>` : ""}<p class="sheet-result-count" role="status">Backpack · ${plural(items.length, "item")}</p>` +
      (items.length ? `<table class="inventory-table">
        <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Weight</th><th scope="col" style="min-width:75px; text-align:center;">Actions</th></tr></thead>
        <tbody>${items.map((item) => {
          const description = describe(itemIdentity(item));
          const art = itemArt(item), rarity = art && itemRarity(item);
          const about = item.unidentified ? "" : item.description ?? wondrousCatalog[item.wondrous]?.description ?? "";
          // Rules the game does not run for this item, so the table knows to.
          const manual = item.unidentified || !item.manual?.length ? "" :
            `<details class="item-manual"><summary>Rules for the table (${item.manual.length})</summary><ul>${item.manual.map(line=>`<li>${escape(line)}</li>`).join("")}</ul></details>`;
          // A long description folds away so the pack stays a list.
          const summary = !about ? "" : about.length <= 180 ? `<small class="item-about">${escape(about)}</small>` :
            `<details class="item-manual"><summary>Description</summary><p>${escape(about)}</p></details>`;
          return `<tr>
            <td><div class="inventory-item">${itemBadge(item)}<div>${text(description.name)}${rarity ? `<span class="item-rarity" style="--rarity:${art.color}">${RARITY_NAMES[rarity]}</span>` : ""}${summary}${manual}${notes(description)}${item.delveLoot ? '<small class="equipment-worn">Run loot</small>' : ''}${item.artificerInfusion ? `<small class="equipment-worn">${escape(item.artificerInfusion.name)}</small>` : ''}${equipmentPicker(character,item.originalIndex)}</div></div></td>
            <td>
              <span class="qty-control">
                <button type="button" class="qty-btn" data-action="dec-item-qty" data-index="${item.originalIndex}" aria-label="Decrease quantity">−</button>
                <strong>${text(item.quantity ?? 1)}</strong>
                <button type="button" class="qty-btn" data-action="inc-item-qty" data-index="${item.originalIndex}" aria-label="Increase quantity">+</button>
              </span>
            </td>
            <td>${text(item.weight)}</td>
            <td style="text-align:center;">
              <span class="inventory-actions">
                ${character.gameActorId && lightActionForItem(character, item) ? `<button type="button" class="button outline small" data-action="light-item" data-index="${item.originalIndex}" data-light="${escape(lightActionForItem(character, item))}" aria-label="Light ${escape(description.name)}" title="Light this">Light</button>` : ""}
                ${character.gameActorId ? `<button type="button" class="button outline small" data-action="drop-item" data-index="${item.originalIndex}" aria-label="Drop ${escape(description.name)}" title="Drop on the ground">Drop</button>` : ""}
                <button type="button" class="icon-button-small" data-action="edit-item" data-index="${item.originalIndex}" aria-label="Edit ${escape(description.name)}" title="Edit item">${icon("edit", 14)}</button>
                <button type="button" class="icon-button-small delete-btn" data-action="delete-item" data-index="${item.originalIndex}" aria-label="Delete ${escape(description.name)}" title="Delete item">${icon("trash", 18)}</button>
              </span>
            </td>
          </tr>`;
        }).join("")}</tbody>
      </table>` : '<p class="sheet-empty">No matching items. Click "Add item" to add gear.</p>')+'</div></div>';
    return;
  }
  const preparedOnly = document.querySelector("#prepared-only")?.checked;
  const spellsWithIndex = character.spells.map((spell, index) => ({...spell, originalIndex: index}));
  const spells = spellsWithIndex.filter((spell) => (!preparedOnly || spell.prepared) && spell.name.toLowerCase().includes(query));
  const levels = [...new Set(spells.map((spell) => spell.level))].sort((a, b) => a - b);
  target.innerHTML = `<p class="sheet-result-count" role="status">${plural(spells.length, "spell")}</p>` +
    (spells.length ? `<div class="spell-groups">${levels.map((level) => `<section aria-label="${level === 0 ? "Cantrips" : "Level " + level}">
      <h3>${level === 0 ? "Cantrips" : "Level " + level}</h3>
      <ul>${spells.filter((spell) => spell.level === level).map((spell) => {
        const description = describe(spell.name);
        const bareName = spell.name.split(" (")[0];
        const homebrewSource = spell.source && (/^HB$/i.test(String(spell.source)) || /^hb\|/i.test(String(spell.source)));
        const keyed = spell.source && spellByKey(String(spell.source).toLowerCase()+"|"+ruleKey(bareName));
        const reference = spellByKey(spell.reference) || keyed || (homebrewSource ? null : matchSpell(spell.name));
        const spellName = reference ? `<button type="button" class="spell-link" data-action="spell" data-id="${escape(spellKey(reference))}"
            aria-label="View 5e spell ${escape(reference.name)}">${text(description.name)}</button>` : text(description.name);
        const sourceLabel = reference ? reference.source : (homebrewSource ? "HB" : "");
        return `<li><div>${spellName}${sourceLabel ? `<small class="spell-source">${escape(sourceLabel)}${reference && spell.level !== reference.level ? " · Reference level " + reference.level : ""}</small>` : ""}
          ${spell.castUsage?.itemOnly?`<small class="spell-source">${escape(spell.grantedBy)} · ${spell.castUsage.atWill?'At will':spell.castUsage.itemId?.startsWith('wondrous:')?'Costs '+spell.castUsage.cost+' of '+spell.castUsage.maximum+', back at dawn':spell.castUsage.maximum+(spell.castUsage.rest==='short'?' per short rest':' per long rest')}</small>`:''}
          ${notes(description)}</div>
          ${spell.castUsage?.itemOnly?'':`<div class="spell-row-actions">
            <button type="button" class="tag ${spell.prepared ? 'tag-prepared' : 'tag-unprepared'}" data-action="toggle-prepared" data-index="${spell.originalIndex}" aria-label="Toggle prepared status for ${escape(description.name)}">${spell.prepared ? "Prepared" : "Unprepared"}</button>
            <button type="button" class="icon-button-small" data-action="edit-spell" data-index="${spell.originalIndex}" aria-label="Edit ${escape(description.name)}" title="Edit spell">${icon("edit", 13)}</button>
            <button type="button" class="icon-button-small delete-btn" data-action="delete-spell" data-index="${spell.originalIndex}" aria-label="Delete ${escape(description.name)}" title="Delete spell">${icon("trash", 13)}</button>
          </div>`}
        </li>`;
      }).join("")}</ul>
    </section>`).join("")}</div>` : '<p class="sheet-empty">No matching spells. Click "Add spell" to add one.</p>');
}

function thundersmithPanel(config) {
  if (!config) return "";
  const dice=thundermongerDice(config.level);
  return `<section class="sheet-box"><header class="sheet-box-heading">
    <h2>Thundersmith · Level ${config.level}</h2></header>
    <p>${escape(stormWeapons[config.weapon].name)} · Tinker’s tools and smith’s tools proficiency</p>
    ${dice ? `<p>Thundermonger · ${dice}d6 once until the start of your next turn.</p>` : ""}
    ${config.level>=5 ? "<p>Devastating Blasts · Roll Thundermonger and halve the result on a miss.</p>" : ""}
    <p>Upgrades selected · ${config.upgrades.length} / ${dice}</p>
    <ul>${stormUpgrades.filter(([id])=>config.upgrades.includes(id)).map(([,name])=>`<li>${escape(name)}</li>`).join("")}</ul>
    <p>Forge ammunition and change attunement during a long rest. Forging a new weapon takes three days and 200 gp.</p>
    <p class="sheet-editor-detail">Manage the specialization and its upgrades in Edit sheet.</p>
  </section>`;
}
export function characterPage(character, requestedSection, {embedded = false, tokenEditable = !embedded, levelEditable = !embedded, shareable = false} = {}) {
  const nav = sections(character,embedded);
  const profile = characterProfile(character);
  const section = nav.some(([key]) => key === requestedSection) ? requestedSection : "overview";
  const panels = {
    overview: () => overview(character,embedded),
    actions: () => `<section class="sheet-box" aria-labelledby="actions-heading">
      <header class="sheet-box-heading">
        <h2 id="actions-heading">Actions</h2>
        <button class="button small outline" type="button" data-action="add-attack">${icon("plus", 14)} Add action</button>
      </header>
      ${attackList(character.attacks)}
      </section>${thundersmithPanel(character.thundersmith)}${homebrewFeaturePanel(character)}${featureRules(character)}`,
    skills: () => skillContent(character),
    inventory: inventoryContent,
    spells: () => spellContent(character),
    rules: () => rulesContent(character,embedded),
    edit: () => sheetEditor(character,sheetSkills),
  };
  const levelUp = levelEditable && levelUpClasses(character).length && (!character.gameActorId || canLevelUp(character)) ?
    '<button class="button small outline" type="button" data-action="level-up">'+icon("plus",14)+' Level up</button>' : "";
  const portrait = `<div class="sheet-avatar${character.tokenImage ? " has-photo" : ""}" aria-hidden="true">${tokenPortrait(initials(character.name),character.tokenImage,character.tokenSession)}</div>`;
  const lookable = tokenEditable && (!embedded || character.roomInventoryEditable);
  // What stands on the 2.5D board; the preview is painted once the page is up.
  const boardToken = lookable ? `<section class="sheet-board-token" aria-label="Board token">
    <canvas data-board-preview width="128" height="128" role="img" aria-label="How this character looks on the board"></canvas>
    <p><strong>Board token</strong><span data-board-label></span></p>
    <button type="button" class="game-button" data-action="customize-pixel-sprite">Change</button>
    <button type="button" class="game-button" data-action="draw-pixel-token">${character.pixelArt ? "Edit my drawing" : "Draw my own"}</button>
  </section>` : "";
  const tokenControls = tokenEditable ? `<div class="sheet-token-controls">
    <button type="button" class="game-button" data-action="pick-token">${character.tokenImage ? "Replace token" : "Upload token"}</button>
    ${character.tokenImage ? '<button type="button" class="game-button" data-action="edit-token">Edit token</button>' : ""}
    ${character.tokenImage ? '<button type="button" class="game-button" data-action="clear-token">Remove token</button>' : ""}
    <input id="character-token-file" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Character token image" hidden>
    <p class="sheet-token-status" role="status"></p>
  </div>` : "";
  return `<article class="character-sheet">
    ${embedded ? tokenEditable && section!=="inventory" ? `<details class="sheet-appearance">
      <summary>${icon('edit',15)} <span>Token appearance</span>${icon('down',14)}</summary>
      <div class="sheet-token-bar">${tokenControls}${levelUp}</div>${boardToken}
    </details>` : "" : `<header class="sheet-hero">
      ${portrait}
      <div><h1>${escape(character.name)}</h1>
        ${profile ? `<p>${profile}</p>` : ""}
        ${tokenControls}
      </div>
      ${character.level != null || shareable ? `<div class="sheet-level-control">${character.level==null ? "" : `<span class="level-badge">Level ${text(character.level)}</span>`}${levelUp}
        ${shareable ? `<button class="button small outline" type="button" data-action="share-dashboard-sheet">${icon("users",14)} Share sheet</button>` : ""}</div>` : ""}
    </header>${section==="inventory" ? "" : boardToken}`}
    ${section==="inventory" ? "" : xpRow(character)+vitals(character,embedded)}
    <nav class="sheet-nav" aria-label="Character sheet sections">
      ${nav.map(([key,label]) => {
        const current = key === section ? ' aria-current="page"' : "";
        return embedded
          ? `<button class="sheet-tab" type="button" data-action="game-sheet-section" data-id="${key}"${current}>${icon(sectionIcons[key],16)}<span>${label}</span></button>`
          : `<a class="sheet-tab" href="${sheetPath(character,key)}"${current}>${icon(sectionIcons[key],16)}<span>${label}</span></a>`;
      }).join("")}
    </nav>
    <div class="sheet-panel">${panels[section]()}</div>
  </article>`;
}
