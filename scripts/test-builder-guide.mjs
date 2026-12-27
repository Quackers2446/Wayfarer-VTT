import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
globalThis.fetch = async path => new Response(await readFile(new URL('../dist/' + path, import.meta.url)));
const stored = new Map();
globalThis.localStorage = {getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key)};

const {loadBuilderData, newBuilderDraft, availableBuilderClasses} = await import('../dist/character-builder-rules.mjs');
const {CLASS_GUIDE, SUBCLASS_GUIDE} = await import('../dist/builder-guide.mjs');
const {mountCharacterBuilder} = await import('../dist/character-builder.mjs');
const db = await loadBuilderData();

// Nothing a new player can pick is left unexplained.
const silent = [];
for (const entry of db.features.classes) {
  if (!CLASS_GUIDE[entry.name]) silent.push(entry.name);
  for (const sub of entry.subclasses ?? []) if (!SUBCLASS_GUIDE[entry.name]?.[sub.shortName] && !SUBCLASS_GUIDE[entry.name]?.[sub.name]) silent.push(entry.name + ': ' + sub.name);
}
assert.deepEqual([...new Set(silent)], []);

// The page itself, for a level 3 wizard who has picked the Order of Scribes.
const page = async draft => {
  stored.clear();
  const root = {isConnected: true, dataset: {}, innerHTML: '', addEventListener() {}, contains: () => true,
    querySelector: () => null, querySelectorAll: () => []};
  globalThis.document ??= {activeElement: null, addEventListener() {}};
  localStorage.getItem = () => JSON.stringify(draft);
  await mountCharacterBuilder(root, {create() {}, close() {}, levelLimit: () => 5});
  return root.innerHTML;
};
const wizard = availableBuilderClasses(db, '2014').find(entry => entry.name === 'Wizard');
const draft = {...newBuilderDraft(), step: 1, level: 3, classId: wizard.name.toLowerCase() + '|' + wizard.source.toLowerCase(),
  subclass: ''};
let html = await page(draft);
assert.match(html, /A scholar who learns magic from books/);
for (const kind of ['class', 'subclass', 'species', 'background']) assert.match(html, new RegExp('data-read="' + kind + '"'));
assert.match(html, /Read about every arcane tradition/);
assert.match(html, /What do these words mean\?/);
const scribes = /<option value="([^"]*scribes[^"]*)"/i.exec(html)[1];
html = await page({...draft, subclass: scribes});
assert.match(html, /What it gives you, and when/);
assert.match(html, /Manifest Mind <em>later<\/em>/);
assert.match(html, /poring over tomes/, 'the rules text itself is there to read');

// A subrace renames the species; it is still described.
assert.match(await page({...draft, speciesId: 'elf|phb', subraceId: db.species.find(entry => entry.name === 'Elf' && entry.source === 'PHB').subraces[0].id}), /Graceful, long-lived/);

// Before a subclass unlocks, the choices can still be read.
html = await page({...draft, level: 1});
assert.match(html, /data-read="subclass"/);
assert.doesNotMatch(html, /data-build="subclass"/);

// The ability step says what each score does.
html = await page({...draft, step: 2});
assert.match(html, /more hit points/);
assert.match(html, /Key for your class/);

// The reader writes out every choice in full.
const {classDetailHTML, subclassDetailHTML, speciesDetailHTML, backgroundDetailHTML, withReprintedText} = await import('../dist/origin-reader.mjs');
const {formatEntries} = await import('../dist/rules-library.mjs');
const {availableOrigins} = await import('../dist/character-builder-rules.mjs');
const lore = JSON.parse(await readFile(new URL('../dist/origin-lore.json', import.meta.url)));
const empty = [];
for (const edition of ['2014', '2024']) {
  for (const record of availableBuilderClasses(db, edition)) {
    assert.match(classDetailHTML(db, record, lore), /Level by level/);
    for (const subclass of record.subclasses) {
      for (const feature of withReprintedText(db, record.name, subclass))
        if (!feature.entries?.length) empty.push(record.name + ': ' + subclass.name + ': ' + feature.name);
      assert.match(subclassDetailHTML(db, record, subclass, lore), /What it gives you/);
    }
  }
  for (const species of availableOrigins(db, 'species', edition))
    assert.match(speciesDetailHTML(species, lore), /<h3>Traits/, species.name + ' ' + species.source);
  for (const background of availableOrigins(db, 'backgrounds', edition))
    assert.match(backgroundDetailHTML(db, background, lore), /<h3>/, background.name + ' ' + background.source);
}
assert.deepEqual(empty, [], 'every subclass feature has its text');

const record = availableBuilderClasses(db, '2014').find(entry => entry.name === 'Wizard');
const order = record.subclasses.find(entry => entry.shortName === 'Scribes');
assert.match(subclassDetailHTML(db, record, order, lore), /poring over tomes[\s\S]*One with the Word/, 'later levels are written out too');
assert.match(classDetailHTML(db, record, lore), /Clad in the silver robes/, 'the class story comes from the lore file');
assert.match(formatEntries({type: 'abilityDc', name: 'Spell', attributes: ['int']}), /8 \+ your proficiency bonus \+ your Intelligence/);
assert.match(formatEntries({type: 'table', rows: [[{type: 'cell', roll: {min: 1, max: 3}}]]}), /1–3/);

console.log('builder guide: ok');
