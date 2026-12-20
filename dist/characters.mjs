import {coinValues,coinsFromCopper} from './coin-purse.mjs';

export function savedCharacterRecords(characters) {
  if (!Array.isArray(characters)) return [];
  return characters.filter(record => typeof record?.id === "string" && record.id.trim());
}

const abilities = [
  ["STR", "Strength"], ["DEX", "Dexterity"], ["CON", "Constitution"],
  ["INT", "Intelligence"], ["WIS", "Wisdom"], ["CHA", "Charisma"],
];
const skillNames = ["Acrobatics","Animal Handling","Arcana","Athletics","Deception","History","Insight","Intimidation",
  "Investigation","Medicine","Nature","Perception","Performance","Persuasion","Religion","Sleight of Hand","Stealth","Survival"];

const clean = (value) => typeof value === "string" ? value.trim() : value;
const asText = (value) => value == null ? "" : String(value).trim();
const normalizeLabel = (value) => asText(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const coinUnits = Object.keys(coinValues);
const coinLabels = Object.fromEntries(coinUnits.map((unit,index)=>{
  const name=['copper','silver','electrum','gold','platinum'][index];
  return [unit,[unit,name,`${name} piece`,`${name} pieces`,`${name} ${unit}`,`${name} pieces ${unit}`]];
}));

function readCurrency(entries) {
  const currency={};
  let change=0;
  for (const [unit,value] of entries) {
    const match=asText(value).match(/^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?:\s+([a-z][a-z\s]*))?$/i);
    if (!match || match[2] && !coinLabels[unit].includes(normalizeLabel(match[2]))) continue;
    const amount=Number(match[1].replaceAll(',',''));
    if (!Number.isSafeInteger(Math.round(amount*coinValues[unit]))) continue;
    currency[unit]=Math.floor(amount);
    change+=Math.round((amount-currency[unit])*coinValues[unit]);
  }
  if (!Object.keys(currency).length) return undefined;
  for (const [unit,amount] of Object.entries(coinsFromCopper(change))) {
    if (amount) currency[unit]=(currency[unit] ?? 0)+amount;
  }
  return currency;
}

function templateCurrency(cell) {
  const row=rowRange(17,180).find(row=>normalizeLabel(cell('D'+row))==='coin');
  if (!row) return undefined;
  // The sheet's five coin boxes start 16 rows above the displayed total.
  const counts=readCurrency(coinUnits.map((unit,index)=>[unit,cell('D'+(row-16+index*3))]));
  const total=counts ?? readCurrency([['gp',cell('E'+row)]]);
  if (!total || !counts && !Object.values(total).some(Boolean)) return undefined;
  return {...Object.fromEntries(coinUnits.map(unit=>[unit,0])),...total};
}

function numeric(value) {
  const match = asText(value).match(/^([+-]?\d+(?:\.\d+)?)(?:\s*(?:ft\.?|feet))?$/i);
  return match ? Number(match[1]) : null;
}

function grid(sheet) {
  const cell = (address) => clean(sheet[address]?.t === "e" ? undefined : sheet[address]?.v);
  cell.link = (address) => sheet[address]?.l?.Target;
  return cell;
}

function rowRange(start, end) {
  return Array.from({length: end - start + 1}, (_, index) => start + index);
}

function readAttacks(cell, start, end, name, bonus, damage) {
  return rowRange(start, end).flatMap(row => {
    const label=asText(cell(name+row));
    if (!label) return [];
    const dice=label.match(/\s*\((\d*d\d+(?:\s*[+-]\s*\d+)?)\)\s*$/i);
    const rawDamage=asText(cell(damage+row)).replace(/\bblud(?:geon)?\.?$/i,'bludgeoning');
    const split=rawDamage.match(/^(bludgeoning|piercing|slashing|acid|cold|fire|force|lightning|necrotic|poison|psychic|radiant|thunder)$/i);
    return [{name:dice ? label.slice(0,dice.index) : label,bonus:cell(bonus+row),
      damage:dice && (split || !rawDamage) ? [dice[1],rawDamage].filter(Boolean).join(' ') : rawDamage,
      ...(dice && split && !/[+-]/.test(dice[1]) ? {separateDamageDice:true} : {})}];
  });
}

function readInventory(cell, layout) {
  let row = rowRange(1, 180).find((i) => /^item$/i.test(asText(cell("J" + i))));
  if (!row) return [];
  const items = [];
  for (row += 1; row < 180 && !/^equipment\s*&\s*treasure$/i.test(asText(cell("I" + row))); row++) {
    for (const [nameColumn, quantityColumn, weightColumn] of layout.inventory) {
      const name = cell(nameColumn + row);
      if (typeof name === "string" && name) {
        items.push({name, quantity: numeric(cell(quantityColumn + row)), weight: numeric(cell(weightColumn + row))});
      }
    }
  }
  return items;
}

function spellSlug(value) {
  const match=String(value ?? '').match(/^https?:\/\/dnd5e\.wikidot\.com\/spell(?::|%3a)([a-z0-9-]+)\/?$/i);
  return match?.[1].replace(/-ua$/i,'').replaceAll('-',' ');
}

function readSpells(cell, rightColumn) {
  const cantrips = rowRange(1, 190).find((row) => /^cantrips$/i.test(asText(cell("F" + row))));
  if (!cantrips) return [];
  const bands = [[0,3], [4,5], [10,5], [16,5], [22,4], [27,4], [32,4], [37,3], [41,3], [45,3]];
  const middle = [["N","M"], ["X","W"]];
  const right = [rightColumn, rightColumn === "AI" ? "AH" : "AG"];
  return bands.flatMap(([offset, count], level) => {
    const first = cantrips - 1 + offset;
    const columns = level % 2 ? [["D","C"], ...middle] : [...middle, right];
    return rowRange(first, first + count - 1).flatMap((row) => columns.flatMap(([column, flagColumn]) => {
      const address=column+row;
      const value = cell(address);
      if (typeof value !== "string" || !value || /^\([^)]*\)$/.test(value)) return [];
      const pasted=value.match(/\s+(https?:\/\/\S+)\s*$/i);
      const name=pasted ? value.slice(0,pasted.index).trim() : value;
      const linkedSpell=spellSlug(cell.link(address)) ?? spellSlug(pasted?.[1]);
      const charge=name.match(/^(.+?)\s+(\d+)\s+free charges?$/i);
      const marker = cell(flagColumn + row);
      return [{name:charge?.[1] ?? name, level, workbook:true, prepared: Boolean(marker && marker !== "0" && marker !== "FALSE"),
        ...(linkedSpell ? {linkedSpell} : {}), ...(charge ? {recordedCharges:Number(charge[2])} : {})}];
    }));
  });
}

function readSlots(cell, wide) {
  const origin = rowRange(1, 190).find((row) => /^cantrips$/i.test(asText(cell("F" + row))));
  if (!origin) return {};
  const slots = {};
  [4,10,16,22,27,32,37,41,45].forEach((offset, index) => {
    const row = origin + offset;
    const right = index % 2 === 0;
    const current = numeric(cell((right ? (wide ? "AH" : "AG") : "I") + row));
    const maximum = numeric(cell((right ? (wide ? "AL" : "AK") : "E") + row));
    if (current !== null || maximum !== null) slots[index + 1] = {current, maximum};
  });
  return slots;
}

function uniqueSpells(spells) {
  const known = new Map();
  for (const spell of spells) {
    const key = spell.level + ":" + spell.name.toLowerCase();
    const previous = known.get(key);
    if (previous) previous.prepared ||= spell.prepared;
    else known.set(key, spell);
  }
  return Array.from(known.values());
}

function templateCharacter(cell, sheetName, additional) {
  const wide = cell("AM5") === "LEVEL";
  const layout = wide
    ? {level:"AM", player:"AF", alignment:"AA", speed:"AA", damage:"AD",
       spellRight:"AI", spellDC:"AC", spellAttack:"AJ", inventory:[["J","I","U"],["AB","AA","AM"]]}
    : {level:"AL", player:"AE", alignment:"Z", speed:"Z", damage:"AC",
       spellRight:"AH", spellDC:"AB", spellAttack:"AI", inventory:[["J","I","U"],["AA","Z","AL"]]};
  const name = asText(cell("C6"));
  if (!name || /^character name$/i.test(name)) return null;
  const spells = readSpells(cell, layout.spellRight);
  const attacks = readAttacks(cell, 32, 42, "R", "Y", layout.damage);
  if (additional) {
    spells.push(...readSpells(additional, "AH"));
    attacks.push(...readAttacks(additional, 3, 13, "B", "I", "M"));
    attacks.push(...readAttacks(additional, 3, 13, "W", "AD", "AH"));
  }
  const spellLabels = rowRange(1, 190).find((row) => /^(?:spell save dc|save dc)$/i.test(asText(cell(layout.spellDC + row))));
  const notes = [
    ...rowRange(45,55).flatMap(row=>[layout.alignment,layout.spellRight].map(column=>asText(cell(column+row)))),
    ...attacks.filter(attack=>attack.bonus==null && !attack.damage).map(attack=>attack.name),
  ].filter(Boolean);
  // The "Weapons & armor" box sits under the attack-bonus column; only properties that change play are kept.
  notes.push(...rowRange(31,42).map(row=>asText(cell(layout.spellAttack+row))).filter(value=>/adamantine/i.test(value)));
  const weapons=attacks.filter(attack=>attack.bonus!=null || attack.damage);
  const layOnHands=notes.map(note=>note.match(/^lay on hands.*?heal\s+(\d+)\).*?used\s+(\d+)/i)).find(Boolean);
  const items=readInventory(cell,layout);
  // A wand described only in the features box is still carried.
  if (notes.some(note=>/^wand of fear\b/i.test(note)) && !items.some(item=>/^wand of fear\b/i.test(item.name))) {
    items.push({name:'Wand of Fear',quantity:1,weight:1});
  }
  if (notes.some(note=>/arcane recovery.*\barcane grimoire\b/i.test(note))) {
    const grimoire=items.find(item=>/\barcane grimoire\b/i.test(item.name));
    if (grimoire) grimoire.arcaneRecoveryBonus=1;
  }
  return {
    sheetName, name,
    characterClass: asText(cell("T5")),
    species: asText(cell("T7")),
    level: numeric(cell(layout.level + "6")),
    background: asText(cell("Z5")),
    player: asText(cell(layout.player + "5")),
    alignment: asText(cell(layout.alignment + "7")),
    xp: numeric(cell(layout.player + "7")),
    currency: templateCurrency(cell),
    ac: numeric(cell("R12")),
    initiative: numeric(cell("V12")),
    speed: asText(cell(layout.speed + "12")),
    hp: numeric(cell("R17")), maxHp: numeric(cell("U16")), tempHp: numeric(cell("R21")),
    proficiency: numeric(cell("H14")),
    passivePerception: numeric(cell("C45")),
    abilities: abilities.map(([abbr, label], index) => ({
      abbr, label,
      score: numeric(cell("C" + (15 + index * 5))),
      modifier: numeric(cell("C" + (13 + index * 5))),
      save: numeric(cell("I" + (17 + index))),
    })),
    skills: rowRange(25, 42).map((row) => ({
      name: asText(cell("J" + row)), bonus: numeric(cell("I" + row)),
    })).filter((skill) => skill.name && skill.bonus !== null),
    attacks:weapons,
    importedFeatures:[...new Set(notes)],
    ...(layOnHands ? {importedResources:{layOnHands:Math.max(0,Number(layOnHands[1])-Number(layOnHands[2]))}} : {}),
    languages:rowRange(45,48).map(row=>asText(cell('R'+row))).filter(Boolean),
    items,
    spells: uniqueSpells(spells),
    spellSlots: readSlots(cell, wide),
    spellcastingAbility: spellLabels ? cell("U" + (spellLabels - 2)) : null,
    spellDC: spellLabels ? numeric(cell(layout.spellDC + (spellLabels - 2))) : null,
    spellAttack: spellLabels ? numeric(cell(layout.spellAttack + (spellLabels - 2))) : null,
  };
}

const simpleLabels = {
  name: ["character name", "name"], characterClass: ["class", "character class", "class and level", "class level"],
  species: ["species", "race", "ancestry", "lineage"], level: ["level", "character level"],
  background: ["background"], player: ["player", "player name"], alignment: ["alignment"],
  xp: ["xp", "experience points"], ac: ["armor class", "ac"], initiative: ["initiative"],
  speed: ["speed", "movement speed", "walking speed"],
  swimSpeed: ["swim speed", "swimming speed"], flySpeed: ["fly speed", "flying speed"],
  hp: ["current hp", "hit points", "hp", "current hit points"],
  maxHp: ["max hp", "maximum hp", "max hit points", "hit point maximum", "maximum hit points"],
  tempHp: ["temporary hp", "temp hp", "temporary hit points"],
  proficiency: ["proficiency", "proficiency bonus"], passivePerception: ["passive perception"],
  rulesEdition: ["rules edition", "edition", "rules version"], startingClass: ["starting class", "first class"],
  spellcastingAbility: ["spellcasting ability"], spellDC: ["spell save dc", "spell dc"], spellAttack: ["spell attack bonus", "spell attack"],
  languages: ["languages"], resistances: ["damage resistances", "resistances"], feats: ["feats"],
  skillProficiencies: ["skill proficiencies", "trained skills"],
};
const list = (value) => asText(value).split(/[,;\n]/).map((entry) => entry.trim()).filter(Boolean);

function abilityLabels(abbr, label, suffix = "") {
  return [abbr,label].map((name) => normalizeLabel(name + suffix));
}

function simpleCharacter(sheet, sheetName, utils) {
  const rows = utils.sheet_to_json(sheet, {header: 1, blankrows: false, raw: true, defval: null, range: 0});
  const labels = new Set([...Object.values(simpleLabels).flat(),...skillNames.map(normalizeLabel),
    ...abilities.flatMap(([abbr,label]) => [""," save"," saving throw"," modifier"].flatMap((suffix) => abilityLabels(abbr,label,suffix)))]);
  const currencyLabels = new Set(Object.values(coinLabels).flat());
  const known = key => labels.has(key) || currencyLabels.has(key);
  const fields = new Map();
  const inline = /^([^:\n]+):\s*(.+)$/;
  const horizontal = rows.findIndex((row) => row.filter((value) => labels.has(normalizeLabel(value))).length >= 3);
  const coinHeader = rows.findIndex(row=>row.filter(value=>currencyLabels.has(normalizeLabel(value))).length>=2 &&
    row.every(value=>!asText(value) || known(normalizeLabel(value))));
  for (const index of [horizontal,coinHeader]) if (index>=0 && rows[index+1]) {
    rows[index].forEach((title, column) => {
      const label=normalizeLabel(title), value=rows[index+1][column];
      if (known(label) && asText(value) && !fields.has(label)) fields.set(label,value);
    });
  }
  for (const row of rows) {
    row.forEach((value, index) => {
      const parts = typeof value === "string" ? value.match(inline) : null;
      const key = normalizeLabel(parts?.[1] ?? value);
      if (!known(key) || fields.has(key)) return;
      const next = parts?.[2] ?? row.slice(index + 1).find((entry) => asText(entry));
      if (asText(next) && !known(normalizeLabel(next))) fields.set(key, next);
    });
  }
  const read = (keys) => keys.map((key) => fields.get(key)).find((value) => value != null);
  const source = Object.fromEntries(Object.entries(simpleLabels).map(([field, keys]) => [field, read(keys)]));
  if (!source.name || (!source.characterClass && !source.species && !source.level &&
      !source.ac && !source.hp && !abilities.some(([abbr, label]) => read([normalizeLabel(abbr), normalizeLabel(label)])))) {
    return null;
  }
  const classText = asText(source.characterClass);
  const classLevel = /[/+|,]|\sand\s/i.test(classText) ? null : classText.match(/^(.+?)\s+(?:level\s+)?(\d+)$/i);
  return {
    sheetName,
    name: asText(source.name),
    characterClass: classLevel?.[1] ?? classText,
    species: asText(source.species), level: numeric(source.level ?? classLevel?.[2]),
    background: asText(source.background), player: asText(source.player), alignment: asText(source.alignment),
    currency: readCurrency(coinUnits.map(unit=>[unit,read(coinLabels[unit])])),
    speed: asText(source.speed),
    rulesEdition:asText(source.rulesEdition), startingClass:asText(source.startingClass),
    spellcastingAbility:numeric(source.spellcastingAbility) ?? asText(source.spellcastingAbility),
    ...Object.fromEntries(["languages","resistances","feats","skillProficiencies"].map((key) => [key,list(source[key])])),
    ...Object.fromEntries(["xp","ac","initiative","hp","maxHp","tempHp","proficiency","passivePerception","spellDC","spellAttack","swimSpeed","flySpeed"]
      .map((key) => [key, numeric(source[key])])),
    abilities: abilities.map(([abbr, label]) => {
      const score = numeric(read(abilityLabels(abbr,label)));
      const modifier = numeric(read(abilityLabels(abbr,label," modifier")));
      const save = numeric(read([...abilityLabels(abbr,label," save"),...abilityLabels(abbr,label," saving throw")]));
      return {abbr,label,score,modifier,save};
    }),
    skills:skillNames.map((name) => ({name,bonus:numeric(read([normalizeLabel(name)]))})).filter(({bonus}) => bonus !== null),
    attacks: [], items: [], spells: [],
  };
}

export function readCharacters(bytes, workbookFiles) {
  const workbook = workbookFiles.read(bytes, {type: "array"});
  const candidates = workbook.SheetNames.filter((_, index) => !workbook.Workbook?.Sheets?.[index]?.Hidden);
  const isTemplate = (cell) => cell("T6") === "CLASS" && cell("C12") === "STR" &&
    (cell("AL5") === "LEVEL" || cell("AM5") === "LEVEL");
  const templateSheets = candidates.filter((name) => isTemplate(grid(workbook.Sheets[name])));
  if (templateSheets.length) {
    const extra = workbook.SheetNames.find((name) => /^additional$/i.test(name));
    const additional = templateSheets.length === 1 && extra ? grid(workbook.Sheets[extra]) : null;
    return templateSheets.map((name) => templateCharacter(grid(workbook.Sheets[name]), name, additional)).filter(Boolean);
  }
  return candidates.map((name) => simpleCharacter(workbook.Sheets[name], name, workbookFiles.utils)).filter(Boolean);
}
