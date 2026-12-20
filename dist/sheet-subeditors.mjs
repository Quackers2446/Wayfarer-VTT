import {getHomebrew,homebrewId} from "./homebrew-store.mjs?v=species-library";
import {itemToAttack,itemToSheetEntry} from "./homebrew-schema.mjs?v=species-library";
import {attackContext} from "./attack-scaling.mjs";
import {dismissOnBackdrop} from './modal-dismiss.mjs';
import {initSheetSuggestions} from './sheet-suggestions.mjs';
import {loadRules, matchWeapon} from './rules-library.mjs';
import {catalogWeapon, weaponKindFields, weaponProperties} from './weapon-properties.mjs';
import {escape, signed, text} from "./format.mjs";
import {icon} from "./icons.mjs";

const abilitiesList = [
  ["str", "Strength"], ["dex", "Dexterity"], ["con", "Constitution"],
  ["int", "Intelligence"], ["wis", "Wisdom"], ["cha", "Charisma"]
];

function getSubeditorDialog() {
  let dialog = document.getElementById("sheet-subeditor-dialog");
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "sheet-subeditor-dialog";
    dialog.className = "sheet-subeditor-dialog";
    dialog.setAttribute("aria-labelledby", "sheet-subeditor-title");
    document.body.appendChild(dialog);
    dismissOnBackdrop(dialog);
  }
  return dialog;
}

export function openSubeditor({title, subtitle = "", iconName = "edit", formHtml, onSave, submitLabel = "Save"}) {
  const dialog = getSubeditorDialog();
  dialog.innerHTML = `
    <header class="dialog-header">
      <span class="dialog-icon">${icon(iconName, 22)}</span>
      <div>
        <h2 id="sheet-subeditor-title">${escape(title)}</h2>
        ${subtitle ? `<p>${escape(subtitle)}</p>` : ""}
      </div>
      <button class="icon-button" type="button" data-action="close-subeditor" aria-label="Close">${icon("close", 20)}</button>
    </header>
    <form id="sheet-subeditor-form" class="subeditor-form">
      ${formHtml}
      <div class="subeditor-footer">
        <button type="button" class="button outline" data-action="close-subeditor">Cancel</button>
        <button type="submit" class="button primary">${escape(submitLabel)}</button>
      </div>
    </form>
  `;

  const closeBtn = dialog.querySelector('[data-action="close-subeditor"]');
  const cancelBtn = dialog.querySelector('.subeditor-footer button[data-action="close-subeditor"]');
  const close = () => {
    dialog.close();
  };
  closeBtn?.addEventListener("click", close, {once: true});
  cancelBtn?.addEventListener("click", close, {once: true});

  const form = dialog.querySelector("#sheet-subeditor-form");
  let saving = false;
  dialog.oncancel = event => { if (saving) event.preventDefault(); };
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (saving) return;
    const submit = form.querySelector('[type="submit"]');
    try {
      const result = onSave(new FormData(form));
      if (result && typeof result.then === "function") {
        saving = true;
        submit.disabled = true;
        closeBtn.disabled = cancelBtn.disabled = true;
      }
      if (await result !== false && form.isConnected) dialog.close();
    } catch (error) {
      let errBox = form.querySelector(".subeditor-error");
      if (!errBox) {
        errBox = document.createElement("p");
        errBox.className = "subeditor-error";
        form.prepend(errBox);
      }
      errBox.hidden = false;
      errBox.textContent = error.message || "An error occurred.";
    } finally {
      saving = false;
      submit.disabled = closeBtn.disabled = cancelBtn.disabled = false;
    }
  });

  initSheetSuggestions(dialog);
  if (!dialog.open) {
    dialog.showModal();
  }
  const firstInput = form.querySelector("input:not([type=hidden]), select, textarea");
  firstInput?.focus();
}

export function openAttackEditor({character, attackIndex = -1, onSave}) {
  const isEdit = attackIndex >= 0 && character.attacks?.[attackIndex];
  const attack = isEdit ? character.attacks[attackIndex] : {name: "", bonus: "", damage: "", note: ""};

  // If attack has embedded note in name:
  let rawName = attack.name || "";
  let rawNote = attack.note || "";
  if (!rawNote) {
    for (const match of rawName.matchAll(/\s(?=\(|[-–—]\s)/g)) {
      const note = rawName.slice(match.index + 1);
      if (match.index <= 100 && (note.length >= 100 || (note.startsWith("(") && /^\([^)]{0,70}\)/.test(note)))) {
        rawName = rawName.slice(0, match.index);
        rawNote = note.replace(/^\(|\)$/g, "");
        break;
      }
    }
  }

  const bonusValue = attack.autoWeapon && !attack.bonusOverride ? "" : attack.bonus != null && attack.bonus !== "" ? (typeof attack.bonus === "number" ? signed(attack.bonus) : attack.bonus) : "";
  const properties=weaponProperties(attack);
  const currentKind = attack.baseWeapon || attack.baseName || properties.baseName || "";
  const currentRecord = currentKind ? matchWeapon(currentKind) : null;
  const kindValue = currentRecord ? currentRecord.name : currentKind;
  const kindLabel = (record) => `${record.name} — ${record.weaponCategory}, ${record.type === 'R' ? 'ranged' : 'melee'}${record.range ? `, ${record.range} ft` : ''}`;

  const formHtml = `
    <label>
      Action / Weapon name
      <input type="text" name="name" data-suggest="weapons" value="${escape(rawName)}" placeholder="e.g. Longsword, Fire Bolt, Dagger" required maxlength="120">
    </label>
    <div class="subeditor-grid">
      <label>
        Attack bonus
        <input type="text" name="bonus" value="${escape(bonusValue)}" placeholder="Automatic for weapons">
      </label>
      <label>
        Damage formula &amp; type
        <input type="text" name="damage" value="${escape(attack.autoWeapon && !attack.damageOverride ? "" : attack.damage || "")}" placeholder="Automatic for catalog weapons">
      </label>
    </div>
    <label>
      Weapon kind
      <select name="kind">
        <option value=""${!kindValue ? ' selected' : ''}>Non-weapon action (spell, cantrip, other)</option>
        ${kindValue && !currentRecord ? `<option value="${escape(kindValue)}" selected>Custom weapon: ${escape(kindValue)}</option>` : ''}
        ${kindValue && currentRecord ? `<option value="${escape(kindValue)}" selected>${escape(kindLabel(currentRecord))}</option>` : ''}
        <option value="__loading__" disabled>Loading weapon catalog…</option>
      </select>
      <span class="sheet-editor-detail">The kind drives finesse, melee/ranged and range (shown below); the name above can stay custom. Changing it updates those for you.</span>
    </label>
    <div class="subeditor-grid">
      <label>Attack ability<select name="attackAbility">
        ${[["auto","Automatic"],["fixed","Fixed totals"],["spell","Spellcasting"],...abilitiesList].map(([key,label]) =>
          `<option value="${key}"${(attack.attackAbility ?? "auto") === key ? " selected" : ""}>${label}</option>`).join("")}
      </select></label>
      <label>Weapon proficiency<select name="attackProficient">
        <option value=""${attack.attackProficient == null ? " selected" : ""}>Automatic</option>
        <option value="yes"${attack.attackProficient === true ? " selected" : ""}>Proficient</option>
        <option value="no"${attack.attackProficient === false ? " selected" : ""}>Untrained</option>
      </select></label>
    </div>
    <label class="sheet-editor-check"><input type="checkbox" name="finesse"${properties.finesse?' checked':''}> Finesse weapon (eligible for Sneak Attack)</label>
    <label>
      Notes / Properties
      <textarea name="note" placeholder="Versatile (1d10), Range 20/60 ft, Light, Finesse…">${escape(rawNote)}</textarea>
    </label>
  `;

  openSubeditor({
    title: isEdit ? "Edit action / attack" : "Add action / attack",
    subtitle: isEdit ? `Modify details for ${rawName}` : `Add a weapon or attack to ${character.name}`,
    iconName: "sword",
    formHtml,
    onSave: (data) => {
      const name = data.get("name")?.trim();
      if (!name) throw new Error("Action name is required.");
      const bonusStr = data.get("bonus")?.trim() || "";
      let bonus = bonusStr;
      if (/^[+-]?\d+$/.test(bonusStr)) {
        bonus = Number.parseInt(bonusStr, 10);
      } else if (!bonusStr) {
        bonus = null;
      }
      const damage = data.get("damage")?.trim() || "";
      const note = data.get("note")?.trim() || "";
      const formattedName = note ? `${name} (${note})` : name;
      // Weapon kind: drives baseWeapon, ranged/melee and range. The Finesse box (already synced
      // live when the kind changes) stays the manual override for finesse itself.
      const kind = data.get("kind")?.trim() || "";
      const homebrew = getHomebrew("items",homebrewId(name));
      const preset = homebrew?.kind === "weapon" ? itemToAttack(homebrew) : null;
      const weapon = catalogWeapon({name,baseWeapon:kind});
      const autoWeapon = Boolean(preset?.autoWeapon || weapon && (!bonusStr || !damage || attack.autoWeapon));
      const saved = {
        ...(preset ?? {}),
        name: formattedName,
        bonus:preset && !bonusStr ? preset.bonus : bonus,
        damage:preset && !damage ? preset.damage : damage,
        autoWeapon,bonusOverride:Boolean(bonusStr),damageOverride:Boolean(damage),
        attackAbility:data.get("attackAbility"),
        attackProficient:data.get("attackProficient") ? data.get("attackProficient") === "yes" : null,
        attackBaseline:attackContext(character),
        finesse:data.has('finesse'),weaponPropertiesEdited:true,rangedWeapon:properties.rangedWeapon,
        note,
        ...weaponKindFields(kind || preset?.baseWeapon || weapon?.name || "", attack, properties),
        ...(preset ? {weaponPropertiesEdited:preset.weaponPropertiesEdited, finesse:preset.finesse,
          rangedWeapon:preset.rangedWeapon} : {weaponPropertiesEdited:!weapon || data.has("finesse")}),
        ...(!weapon && !preset ? {} : {baseWeapon:kind || preset?.baseWeapon || weapon?.name})
      };
      return onSave(saved);
    }
  });

  const dialog = document.getElementById("sheet-subeditor-dialog");
  const kindSelect = dialog.querySelector('select[name="kind"]');
  const finesseBox = dialog.querySelector('input[name="finesse"]');
  // Fill the catalog in: replace the placeholder option with every weapon, keeping the current pick.
  loadRules().then((rules) => {
    const chosen = kindSelect.value;
    const loading = kindSelect.querySelector('option[value="__loading__"]');
    const options = rules.weapons.map((record) => {
      const option = document.createElement('option');
      option.value = record.name;
      option.textContent = kindLabel(record);
      if (record.name === chosen) option.selected = true;
      return option;
    });
    kindSelect.replaceChildren(...(kindSelect.querySelector('option[value=""]') ? [kindSelect.querySelector('option[value=""]')] : []),
      ...(kindValue && !currentRecord && kindSelect.querySelector(`option[value="${CSS.escape(kindValue)}"]`) ? [kindSelect.querySelector(`option[value="${CSS.escape(kindValue)}"]`)] : []),
      ...options,
    );
    if (chosen) kindSelect.value = chosen;
    loading?.remove();
  }).catch(() => {});

  // Changing the kind re-syncs the Finesse box from the new weapon's properties.
  kindSelect?.addEventListener('change', () => {
    const record = kindSelect.value ? matchWeapon(kindSelect.value) : null;
    if (record && finesseBox) finesseBox.checked = Boolean(record.property?.includes('F'));
  });
}

export function openItemEditor({character, itemIndex = -1, onSave}) {
  const isEdit = itemIndex >= 0 && character.items?.[itemIndex];
  const item = isEdit ? character.items[itemIndex] : {name: "", quantity: 1, weight: 0, note: "", kind: "gear"};

  let rawName = item.name || "";
  let rawNote = item.note || "";
  if (!rawNote) {
    for (const match of rawName.matchAll(/\s(?=\(|[-–—]\s)/g)) {
      const note = rawName.slice(match.index + 1);
      if (match.index <= 100 && (note.length >= 100 || (note.startsWith("(") && /^\([^)]{0,70}\)/.test(note)))) {
        rawName = rawName.slice(0, match.index);
        rawNote = note.replace(/^\(|\)$/g, "");
        break;
      }
    }
  }

  const kind = item.kind || (item.formula ? "potion" : item.weapon ? "weapon" : "gear");
  const damageMatch = String(item.damage || "").match(/^(.*?)(?:\s+(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder))?$/i);

  const formHtml = `
    <label>
      Item name
      <input type="text" name="name" data-suggest="equipment" value="${escape(rawName)}" placeholder="e.g. Potion of Healing, Rope (50 ft)" required maxlength="140">
    </label>
    <div class="subeditor-grid">
      <label>
        Kind
        <select name="kind">
          <option value="gear"${kind === "gear" ? " selected" : ""}>Gear</option>
          <option value="weapon"${kind === "weapon" ? " selected" : ""}>Weapon</option>
          <option value="potion"${kind === "potion" ? " selected" : ""}>Potion / consumable</option>
        </select>
      </label>
      <label>
        Quantity
        <input type="number" name="quantity" value="${item.quantity != null ? item.quantity : 1}" min="0" max="99999" step="1">
      </label>
      <label>
        Weight (lbs)
        <input type="number" name="weight" value="${item.weight != null ? item.weight : ""}" min="0" max="99999" step="0.1" placeholder="0">
      </label>
      <label>
        Healing / dice formula
        <input type="text" name="formula" value="${escape(item.formula || "")}" placeholder="2d4+2 for potions">
      </label>
      <label>
        Attack bonus override
        <input type="number" name="bonus" value="${item.bonus != null ? item.bonus : ""}" min="-10" max="40" placeholder="Automatic for catalog weapons">
      </label>
      <label>
        Damage dice
        <input type="text" name="damage" value="${escape(damageMatch?.[1] || "")}" placeholder="Automatic for catalog weapons">
      </label>
      <label>
        Damage type
        <select name="damageType">
          <option value="">—</option>
          ${["acid","bludgeoning","cold","fire","force","lightning","necrotic","piercing","poison","psychic","radiant","slashing","thunder"].map((type) =>
            `<option value="${type}"${(damageMatch?.[2] || "").toLowerCase() === type ? " selected" : ""}>${type}</option>`).join("")}
        </select>
      </label>
    </div>
    ${isEdit ? "" : `<label class="sheet-editor-check"><input type="checkbox" name="addAttack" checked> Add weapons to Actions</label>`}
    <label>
      Notes &amp; Details
      <textarea name="note" placeholder="Description, charges, magical properties…">${escape(rawNote)}</textarea>
    </label>
  `;

  openSubeditor({
    title: isEdit ? "Edit inventory item" : "Add inventory item",
    subtitle: isEdit ? `Modify details for ${rawName}` : `Add gear or treasure to ${character.name}`,
    iconName: "sheet",
    formHtml,
    onSave: (data) => {
      const name = data.get("name")?.trim();
      if (!name) throw new Error("Item name is required.");
      const qtyStr = data.get("quantity")?.trim();
      const quantity = qtyStr ? Number.parseInt(qtyStr, 10) : 1;
      const weightStr = data.get("weight")?.trim();
      const weight = weightStr ? Number.parseFloat(weightStr) : null;
      const note = data.get("note")?.trim() || "";
      const homebrew = getHomebrew("items",homebrewId(name));
      const weapon = catalogWeapon({name});
      const kindValue = homebrew?.kind ?? (weapon?.name.toLowerCase() === name.toLowerCase() && data.get("kind") === "gear"
        ? "weapon" : data.get("kind") || "gear");
      const formula = data.get("formula")?.trim() || "";
      const bonusStr = data.get("bonus")?.trim();
      const damage = data.get("damage")?.trim() || "";
      const damageType = data.get("damageType")?.trim() || "";
      const result = {
        ...(homebrew ? itemToSheetEntry(homebrew,quantity) : {}),
        name: note && !isEdit && !homebrew ? `${name} (${note})` : name,
        quantity,
        weight:weight ?? homebrew?.weight ?? null,
        note:note || homebrew?.note || "",
        kind: kindValue,
      };
      if (formula) result.formula = formula;
      if (kindValue === "weapon") {
        result.weapon = true;
        if (weapon && !result.baseWeapon) result.baseWeapon = weapon.name;
        if (bonusStr) result.bonus = Number.parseInt(bonusStr, 10);
        if (damage) result.damage = damage + (damageType ? " " + damageType : "");
      }
      if (kindValue === "potion" && !result.formula) throw new Error("Potions need a healing formula such as 2d4+2.");
      if (!isEdit && data.has("addAttack") && kindValue === "weapon") {
        result.addAttack = true;
        const preset = homebrew ? itemToAttack(homebrew) : null;
        result.attack = {...preset,name,note,
          baseWeapon:preset?.baseWeapon ?? weapon?.name,
          autoWeapon:preset?.autoWeapon ?? Boolean(weapon),
          bonus:bonusStr ? Number.parseInt(bonusStr,10) : preset?.bonus ?? null,
          bonusOverride:Boolean(bonusStr) || preset?.bonusOverride,
          damage:damage ? damage+(damageType ? " "+damageType : "") : preset?.damage ?? "",
          damageOverride:Boolean(damage) || preset?.damageOverride,
        };
      }
      return onSave(result);
    }
  });
}

export function openVitalsEditor({character, onSave}) {
  const walking = Number.parseInt(character.speed, 10);
  const speedVal = Number.isFinite(walking) ? walking : character.speed || "";
  const swimVal = Number.isFinite(character.swimSpeed) ? character.swimSpeed : "";
  const flyVal = Number.isFinite(character.flySpeed) ? character.flySpeed : "";

  const formHtml = `
    <div class="subeditor-grid">
      <label>
        Current Hit Points
        <input type="number" name="hp" value="${character.hp != null ? character.hp : ""}" min="0" max="2000" placeholder="0">
      </label>
      <label>
        Maximum Hit Points
        <input type="number" name="maxHp" value="${character.maxHp != null ? character.maxHp : ""}" min="1" max="2000" placeholder="10">
      </label>
      <label>
        Temporary Hit Points
        <input type="number" name="tempHp" value="${character.tempHp != null ? character.tempHp : 0}" min="0" max="2000" placeholder="0">
      </label>
      <label>
        Armor Class (AC)
        <input type="number" name="ac" value="${character.ac != null ? character.ac : ""}" min="0" max="60" placeholder="10">
      </label>
      <label>
        Initiative bonus
        <input type="number" name="initiative" value="${character.initiative != null ? character.initiative : ""}" min="-50" max="50" placeholder="0">
      </label>
      <label>
        Speed (ft)
        <input type="text" name="speed" value="${escape(speedVal)}" placeholder="30">
      </label>
      <label>
        Swim speed (ft)
        <input type="number" name="swimSpeed" value="${escape(swimVal)}" min="0" max="500" step="1" placeholder="0">
      </label>
      <label>
        Fly speed (ft)
        <input type="number" name="flySpeed" value="${escape(flyVal)}" min="0" max="500" step="1" placeholder="0">
      </label>
      <label>
        Proficiency Bonus
        <input type="number" name="proficiency" value="${character.proficiency != null ? character.proficiency : ""}" min="0" max="20" placeholder="2">
      </label>
      <label>
        Passive Perception
        <input type="number" name="passivePerception" value="${character.passivePerception != null ? character.passivePerception : ""}" min="0" max="100" placeholder="10">
      </label>
    </div>
  `;

  openSubeditor({
    title: "Edit combat stats & vitals",
    subtitle: `Update hit points and stats for ${character.name}`,
    iconName: "heart",
    formHtml,
    onSave: (data) => {
      const readNum = (key) => {
        const str = data.get(key)?.trim();
        return str ? Number.parseInt(str, 10) : null;
      };
      const hp = readNum("hp");
      const maxHp = readNum("maxHp");
      const tempHp = readNum("tempHp") ?? 0;
      const ac = readNum("ac");
      const initiative = readNum("initiative");
      const speed = data.get("speed")?.trim() || "30";
      const swimSpeed = readNum("swimSpeed");
      const flySpeed = readNum("flySpeed");
      const proficiency = readNum("proficiency");
      const passivePerception = readNum("passivePerception");

      if (hp != null && maxHp != null && hp > maxHp) {
        throw new Error("Current HP cannot exceed maximum HP.");
      }
      for (const [label, value] of [["Swim speed", swimSpeed], ["Fly speed", flySpeed]]) {
        if (value != null && (!Number.isInteger(value) || value < 0 || value > 500)) {
          throw new Error(label + " must be a whole number from 0 to 500.");
        }
      }

      return onSave({
        hp, maxHp, tempHp, ac, initiative, speed, swimSpeed, flySpeed, proficiency, passivePerception
      });
    }
  });
}

export function openAbilitiesEditor({character, onSave}) {
  const currentScores = {};
  for (const {abbr, score} of character.abilities || []) {
    currentScores[abbr.toLowerCase()] = score ?? 10;
  }

  const formHtml = `
    <div class="subeditor-grid" style="grid-template-columns: repeat(2, 1fr);">
      ${abilitiesList.map(([key, label]) => {
        const score = currentScores[key] ?? 10;
        const mod = Math.floor((score - 10) / 2);
        return `
          <label class="ability-score-label">
            <span>${escape(label)} (${key.toUpperCase()})</span>
            <div style="display:flex; align-items:center; gap:8px;">
              <input type="number" name="score-${key}" value="${score}" min="1" max="30" step="1" required data-ability="${key}">
              <span class="tag mod-badge" id="mod-${key}">${signed(mod)}</span>
            </div>
          </label>
        `;
      }).join("")}
    </div>
  `;

  openSubeditor({
    title: "Edit ability scores",
    subtitle: `Adjust base scores for ${character.name}`,
    iconName: "award",
    formHtml,
    onSave: (data) => {
      const scores = {};
      for (const [key] of abilitiesList) {
        const val = data.get("score-" + key)?.trim();
        const num = val ? Number.parseInt(val, 10) : 10;
        if (num < 1 || num > 30) throw new Error("Ability scores must be between 1 and 30.");
        scores[key] = num;
      }
      return onSave(scores);
    }
  });

  // Attach live modifier updates on input
  const dialog = document.getElementById("sheet-subeditor-dialog");
  dialog.querySelectorAll("input[data-ability]").forEach((input) => {
    input.addEventListener("input", () => {
      const key = input.dataset.ability;
      const num = Number.parseInt(input.value, 10);
      const badge = dialog.querySelector("#mod-" + key);
      if (badge && !isNaN(num)) {
        badge.textContent = signed(Math.floor((num - 10) / 2));
      }
    });
  });
}

export function openDetailsEditor({character, onSave}) {
  const formHtml = `
    <div class="subeditor-grid">
      <label style="grid-column: 1 / -1;">
        Character name
        <input type="text" name="name" value="${escape(character.name || "")}" required maxlength="120">
      </label>
      <label>
        Class &amp; Subclass
        <input type="text" name="characterClass" data-suggest="classes" value="${escape(character.characterClass || "")}" placeholder="e.g. Druid, Fighter" maxlength="120">
      </label>
      <label>
        Species / Lineage
        <input type="text" name="species" data-suggest="species" value="${escape(character.species || "")}" placeholder="Search species or homebrew" maxlength="170">
      </label>
      <label>
        Level
        <input type="number" name="level" value="${character.level != null ? character.level : 1}" min="1" max="20" required>
      </label>
      <label>
        Background
        <input type="text" name="background" data-suggest="backgrounds" value="${escape(character.background || "")}" placeholder="e.g. Folk Hero, Acolyte" maxlength="120">
      </label>
      <label>
        Alignment
        <input type="text" name="alignment" value="${escape(character.alignment || "")}" placeholder="e.g. Neutral Good" maxlength="60">
      </label>
      <label>
        Player name
        <input type="text" name="player" value="${escape(character.player || "")}" placeholder="Player name" maxlength="100">
      </label>
      <label>
        Experience points (XP)
        <input type="number" name="xp" value="${character.xp != null ? character.xp : ""}" min="0" placeholder="0">
      </label>
    </div>
  `;

  openSubeditor({
    title: "Edit character details",
    subtitle: `Update identity and profile for ${character.name}`,
    iconName: "users",
    formHtml,
    onSave: (data) => {
      const name = data.get("name")?.trim();
      if (!name) throw new Error("Character name is required.");
      const characterClass = data.get("characterClass")?.trim() || "";
      const species = data.get("species")?.trim() || "";
      const levelStr = data.get("level")?.trim();
      const level = levelStr ? Number.parseInt(levelStr, 10) : 1;
      const background = data.get("background")?.trim() || "";
      const alignment = data.get("alignment")?.trim() || "";
      const player = data.get("player")?.trim() || "";
      const xpStr = data.get("xp")?.trim();
      const xp = xpStr ? Number.parseInt(xpStr, 10) : null;

      return onSave({
        name, characterClass, species, level, background, alignment, player, xp
      });
    }
  });
}

export function openSkillsEditor({character, skills, onSave}) {
  const currentSkill = new Map((character.skills || []).map((s) => [s.name.toLowerCase(), s]));
  const edits = character.sheetEdits?.training || {};

  const formHtml = `
    <div class="subeditor-grid" style="grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));">
      ${skills.map(([name, label]) => {
        const skill = currentSkill.get(name);
        const currentRank = edits[name] ?? (
          character.rulesDetails?.skillTraining?.some((s) => s.toLowerCase() === name.toLowerCase()) ? 1 :
          (skill?.bonus != null && character.proficiency && skill.base != null && skill.bonus === skill.base + 2 * character.proficiency) ? 2 :
          (skill?.bonus != null && character.proficiency && skill.base != null && skill.bonus === skill.base + character.proficiency) ? 1 :
          0
        );
        return `
          <label>
            ${escape(label)}
            <select name="skill-${escape(name)}">
              <option value="0"${currentRank === 0 ? " selected" : ""}>Untrained</option>
              <option value="1"${currentRank === 1 ? " selected" : ""}>Proficient</option>
              <option value="2"${currentRank === 2 ? " selected" : ""}>Expertise</option>
            </select>
          </label>
        `;
      }).join("")}
    </div>
  `;

  openSubeditor({
    title: "Edit skill proficiencies",
    subtitle: `Update trained skills and expertise for ${character.name}`,
    iconName: "award",
    formHtml,
    onSave: (data) => {
      const training = {};
      for (const [name] of skills) {
        const rank = data.get("skill-" + name);
        if (["0", "1", "2"].includes(rank)) {
          training[name] = Number.parseInt(rank, 10);
        }
      }
      return onSave(training);
    }
  });
}

export function openSpellEditor({character, spellIndex = -1, onSave}) {
  const isEdit = spellIndex >= 0 && character.spells?.[spellIndex];
  const spell = isEdit ? character.spells[spellIndex] : {name: "", level: 0, prepared: false, note: ""};

  let rawName = spell.name || "";
  let rawNote = spell.note || "";
  if (rawNote && rawName.endsWith(` (${rawNote})`)) rawName = rawName.slice(0, -rawNote.length - 3);
  if (!rawNote) {
    for (const match of rawName.matchAll(/\s(?=\(|[-–—]\s)/g)) {
      const note = rawName.slice(match.index + 1);
      if (match.index <= 100 && (note.length >= 100 || (note.startsWith("(") && /^\([^)]{0,70}\)/.test(note)))) {
        rawName = rawName.slice(0, match.index);
        rawNote = note.replace(/^\(|\)$/g, "");
        break;
      }
    }
  }

  const levels = [
    [0, "Cantrip"], [1, "1st Level"], [2, "2nd Level"], [3, "3rd Level"],
    [4, "4th Level"], [5, "5th Level"], [6, "6th Level"], [7, "7th Level"],
    [8, "8th Level"], [9, "9th Level"]
  ];

  const formHtml = `
    <label>
      Spell name
      <input type="text" name="name" data-suggest="spells" value="${escape(rawName)}" placeholder="e.g. Cure Wounds, Shield, Fireball" required maxlength="120">
    </label>
    <div class="subeditor-grid">
      <label>
        Spell level
        <select name="level">
          ${levels.map(([lvl, lbl]) => `<option value="${lvl}"${spell.level === lvl ? " selected" : ""}>${lbl}</option>`).join("")}
        </select>
      </label>
      <label>
        Source
        <input type="text" name="source" value="${escape(spell.source??'')}" placeholder="PHB, XGE, or HB for homebrew" maxlength="12">
      </label>
      <label class="sheet-editor-check subeditor-prepared">
        <input type="checkbox" name="prepared"${spell.prepared ? " checked" : ""}>
        <span>Prepared spell</span>
      </label>
    </div>
    <label>
      Notes / Casting description
      <textarea name="note" placeholder="Components, casting time, range, saving throw…">${escape(rawNote)}</textarea>
    </label>
    <p class="sheet-editor-detail">Use source <strong>HB</strong> to bind a homebrew spell rule from the Spell library. Without a matching enabled rule, casts stay manual.</p>
  `;

  openSubeditor({
    title: isEdit ? "Edit spell" : "Add spell",
    subtitle: isEdit ? `Modify details for ${rawName}` : `Add a spell to ${character.name}`,
    iconName: "sparkles",
    formHtml,
    onSave: (data) => {
      const name = data.get("name")?.trim();
      if (!name) throw new Error("Spell name is required.");
      const level = Number.parseInt(data.get("level") || "0", 10);
      const prepared = data.has("prepared");
      const note = data.get("note")?.trim() || "";
      const formattedName = note ? `${name} (${note})` : name;
      const source = data.get("source")?.trim() || null;
      return onSave({
        name: formattedName,
        level,
        prepared,
        source,
        note
      });
    }
  });
}

export function openSlotsEditor({character, onSave}) {
  const currentSlots = character.spellSlots || {};
  const edits = character.sheetEdits?.slots || {};

  const formHtml = `
    <div class="subeditor-grid" style="grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));">
      ${Array.from({length: 9}, (_, i) => i + 1).map((rank) => {
        const slot = currentSlots[rank] || {};
        const editSlot = edits[rank] || {};
        const max = editSlot.maximum ?? slot.maximum ?? "";
        const cur = editSlot.current ?? slot.current ?? "";
        return `
          <div style="border: 1px solid var(--border); border-radius: 8px; padding: 10px;">
            <strong style="display:block; margin-bottom:6px; font-size:.92rem;">Level ${rank}</strong>
            <div style="display:flex; gap:8px;">
              <label style="font-size:.78rem;">Remaining
                <input type="number" name="current-${rank}" value="${cur}" min="0" max="20" placeholder="0">
              </label>
              <label style="font-size:.78rem;">Maximum
                <input type="number" name="maximum-${rank}" value="${max}" min="0" max="20" placeholder="0">
              </label>
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;

  openSubeditor({
    title: "Edit spell slots",
    subtitle: `Adjust slot counts for ${character.name}`,
    iconName: "sparkles",
    formHtml,
    onSave: (data) => {
      const slots = {};
      for (let rank = 1; rank <= 9; rank++) {
        const curStr = data.get(`current-${rank}`)?.trim();
        const maxStr = data.get(`maximum-${rank}`)?.trim();
        if (curStr || maxStr) {
          const current = curStr ? Number.parseInt(curStr, 10) : 0;
          const maximum = maxStr ? Number.parseInt(maxStr, 10) : current;
          if (current > maximum) {
            throw new Error(`Level ${rank} remaining slots cannot exceed maximum.`);
          }
          slots[rank] = {current, maximum};
        }
      }
      return onSave(slots);
    }
  });
}

/** Ask how much of something to leave on the ground. `fields` are `{name, label, max, value}` whole-number inputs. */
export function openDropEditor({title, subtitle = "", fields, onDrop}) {
  const formHtml = `<div class="subeditor-grid">${fields.map(({name, label, max, value = 0}) => `
      <label>${escape(label)} <small>(have ${text(max)})</small>
        <input type="number" name="${escape(name)}" value="${Number(value)}" min="0" max="${Number(max)}" step="1">
      </label>`).join("")}</div>`;
  openSubeditor({
    title, subtitle, iconName: "trash", formHtml, submitLabel: "Drop",
    onSave: (data) => {
      const amounts = Object.fromEntries(fields.map(({name, max}) => [name, Math.min(Number(max), Math.max(0, Math.trunc(Number(data.get(name))) || 0))]));
      if (!Object.values(amounts).some(Boolean)) throw new Error("Choose how much to drop.");
      return onDrop(amounts);
    },
  });
}
