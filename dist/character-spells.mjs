import {ruleKey} from "./rules-library.mjs";

const storedSpell = Symbol("storedSpell");
const spellGrant = Symbol("spellGrant");

const isSpell = spell => typeof spell?.name === "string" && Boolean(spell.name.trim());
const spellList = spells => Array.isArray(spells) ? spells : [];

export function storedSpellRows(spells) {
  // Older spell edits could leave empty slots in the saved list. Keep each valid row's original position.
  return spellList(spells).flatMap((spell, index) => isSpell(spell) ? [{...spell, [storedSpell]: {index, spell}}] : []);
}

function grantKey(spell) {
  return JSON.stringify([spell.stormPower ?? spell.grantedBy ?? "class", spell.source ?? "", ruleKey(spell.name)]);
}

export function applySpellGrantEdits(spells, edits) {
  if (!edits) return spells;
  return spells.flatMap(spell => {
    if (spell[storedSpell] || spell.castUsage?.itemOnly) return [spell];
    const key = grantKey(spell);
    const edit = edits[key];
    return edit === null ? [] : [edit ? {...spell, ...edit, [spellGrant]: key} : spell];
  });
}

export function addCharacterSpell(record, spell) {
  record.spells = [...spellList(record.spells).filter(isSpell), spell];
}

export function updateCharacterSpell(record, spell, changes) {
  const backing = spell[storedSpell];
  if (backing) {
    const rows = spellList(record.spells);
    const current = rows[backing.index];
    if (current?.name !== backing.spell.name || current?.source !== backing.spell.source || current?.level !== backing.spell.level) {
      throw new Error("This spell changed while the editor was open. Reopen it to try again.");
    }
    record.spells = rows.flatMap((row, index) => {
      if (index === backing.index) return changes === null ? [] : [{...row, ...changes}];
      return isSpell(row) ? [row] : [];
    });
    return;
  }
  // A grant is generated again on every render. Save just the edits under its original identity.
  const key = spell[spellGrant] ?? grantKey(spell);
  const edits = record.spellGrantEdits ?? {};
  record.spells = spellList(record.spells).filter(isSpell);
  record.spellGrantEdits = {...edits, [key]: changes === null ? null : {...edits[key], ...changes}};
}
