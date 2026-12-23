import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {characterPage} from "../dist/character-view.mjs";
import {sheetEditor} from "../dist/sheet-editor.mjs";
import {enrichCharacter, loadCharacterRules, sheetSkills} from "../dist/character-rules.mjs";
import {addCharacterSpell, saveSheetSpell, sheetSpellOptions, updateCharacterSpell} from "../dist/character-spells.mjs";
import {partyActor} from "../dist/encounters.mjs";
import {activeSheetEffects} from "../dist/sheet-effects.mjs";
import {advanceTime, applyDamage, castSpell, endConcentration} from "../dist/combat.mjs";
import {addRule, setup} from "./spell-test-kit.mjs";

globalThis.fetch = async (path) => new Response(await readFile(new URL("../dist/" + path, import.meta.url)));
await loadCharacterRules();

const testCharacter = enrichCharacter({
  id: "test-hero-1",
  name: "Althea Brightwood",
  characterClass: "Druid",
  species: "Human",
  level: 3,
  background: "Folk Hero",
  alignment: "Neutral Good",
  player: "Player One",
  xp: 900,
  ac: 14,
  initiative: 2,
  speed: "30",
  hp: 24,
  maxHp: 24,
  tempHp: 0,
  proficiency: 2,
  passivePerception: 15,
  abilities: [
    {abbr: "STR", label: "Strength", score: 10, modifier: 0, save: 0},
    {abbr: "DEX", label: "Dexterity", score: 14, modifier: 2, save: 2},
    {abbr: "CON", label: "Constitution", score: 14, modifier: 2, save: 2},
    {abbr: "INT", label: "Intelligence", score: 12, modifier: 1, save: 1},
    {abbr: "WIS", label: "Wisdom", score: 16, modifier: 3, save: 5},
    {abbr: "CHA", label: "Charisma", score: 10, modifier: 0, save: 0},
  ],
  skills: [
    {name: "Animal Handling", bonus: 5, base: 3},
    {name: "Nature", bonus: 3, base: 1},
    {name: "Perception", bonus: 5, base: 3},
    {name: "Survival", bonus: 5, base: 3},
  ],
  attacks: [
    {name: "Scimitar", bonus: 4, damage: "1d6+2 slashing"},
    {name: "Produce Flame", bonus: 5, damage: "1d8 fire"},
  ],
  items: [
    {name: "Leather Armor", quantity: 1, weight: 10},
    {name: "Wooden Shield", quantity: 1, weight: 6},
    {name: "Druidic Focus (Mistletoe)", quantity: 1, weight: 0},
    {name: "Goodberry", quantity: 10, weight: 0},
  ],
  spells: [
    {name: "Druidcraft", level: 0, prepared: false},
    {name: "Shape Water", level: 0, prepared: false},
    {name: "Entangle", level: 1, prepared: true},
    {name: "Healing Word", level: 1, prepared: true},
    {name: "Pass without Trace", level: 2, prepared: true},
  ],
  spellSlots: {
    "1": {current: 4, maximum: 4},
    "2": {current: 2, maximum: 2},
  },
  spellcastingAbility: "Wisdom",
  spellDC: 13,
  spellAttack: 5,
});

// 1. Verify sheetEditor autofills current values in value attributes
const editorHtml = sheetEditor(testCharacter, sheetSkills);
// Workbooks can supply a numeric casting modifier instead of an ability name.
for (const spellcastingAbility of [3, 0, -1, null, undefined]) {
  const numericEditor = characterPage({...testCharacter, spellcastingAbility}, "edit");
  assert.match(numericEditor, /id="character-edit-form"/, "Imported numeric casting modifiers must not prevent editing");
  assert.match(numericEditor, /<option value="" selected>Use sheet or class/, "Keep imported modifier unless the player chooses an ability");
}
assert.match(editorHtml, /<option value="wis" selected>Wisdom<\/option>/, "Select the named casting ability");
assert.match(sheetEditor({...testCharacter, sheetEdits:{spellcastingAbility:"int"}}, sheetSkills), /<option value="int" selected>Intelligence<\/option>/, "Respect an explicitly chosen casting ability");
assert.match(editorHtml, /name="characterClass"[^>]*value="Druid"/, "Class is autofilled in value");
assert.match(editorHtml, /name="species"[^>]*value="Human"/, "Species is autofilled in value");
assert.match(editorHtml, /name="level"[^>]*value="3"/, "Level is autofilled in value");
assert.match(editorHtml, /name="ac"[^>]*value="14"/, "AC is autofilled in value");
assert.match(editorHtml, /name="maxHp"[^>]*value="24"/, "Max HP is autofilled in value");
assert.match(editorHtml, /name="hp"[^>]*value="24"/, "HP is autofilled in value");
assert.match(editorHtml, /name="initiative"[^>]*value="2"/, "Initiative is autofilled in value");
assert.match(editorHtml, /name="swimSpeed"/, "Swim speed field is present");
assert.match(editorHtml, /name="flySpeed"/, "Fly speed field is present");
assert.match(editorHtml, /name="score-wis"[^>]*value="16"/, "Wisdom score is autofilled in value");
assert.match(editorHtml, /name="score-dex"[^>]*value="14"/, "Dexterity score is autofilled in value");
assert.match(editorHtml, /name="maximum-1"[^>]*value="4"/, "Level 1 max spell slots autofilled");
assert.match(editorHtml, /name="current-1"[^>]*value="4"/, "Level 1 current spell slots autofilled");
assert.match(editorHtml, /name="maximum-2"[^>]*value="2"/, "Level 2 max spell slots autofilled");

// 1b. Species traits auto-populate swim / fly speeds when the sheet leaves them blank
const aarakocra = enrichCharacter({
  ...testCharacter,
  id: "flyer-1",
  name: "Sky Runner",
  species: "Aarakocra (EEPC)",
  speed: "",
  flySpeed: undefined,
  swimSpeed: undefined,
  sheetEdits: {},
});
assert.equal(aarakocra.flySpeed, 50, "Aarakocra (EEPC) rules fill fly speed 50");
assert.equal(aarakocra.speed, "25", "Aarakocra (EEPC) rules fill walking speed");
assert.match(sheetEditor(aarakocra, sheetSkills), /name="flySpeed"[^>]*value="50"/, "Derived fly speed shows in the editor");

const flyEqualsWalk = enrichCharacter({
  ...testCharacter,
  id: "flyer-2",
  name: "Winged Kin",
  species: "Aarakocra",
  speed: "",
  flySpeed: undefined,
  sheetEdits: {},
});
assert.equal(flyEqualsWalk.flySpeed, 30, "MPMM Aarakocra fly:true resolves to walking speed");

const lizardfolk = enrichCharacter({
  ...testCharacter,
  id: "swimmer-1",
  name: "Marsh Walker",
  species: "Lizardfolk",
  speed: "",
  flySpeed: undefined,
  swimSpeed: undefined,
  sheetEdits: {},
});
assert.equal(lizardfolk.swimSpeed, 30, "Lizardfolk rules fill swim speed");
assert.match(characterPage(lizardfolk, "overview"), /Swim speed[\s\S]*30 ft/, "Overview shows swim speed");
assert.match(characterPage(aarakocra, "overview"), /Fly speed[\s\S]*50 ft/, "Overview shows fly speed");

const flyOverride = enrichCharacter({
  ...aarakocra,
  sheetEdits: {flySpeed: 40},
});
assert.equal(flyOverride.flySpeed, 40, "Sheet edits override species fly speed");

// 2. Verify Overview section has quick-edit buttons
const overviewHtml = characterPage(testCharacter, "overview");
assert.match(overviewHtml, /data-action="edit-vitals"/, "Vitals have edit button");
assert.match(overviewHtml, /Swim speed/, "Vitals list swim speed");
assert.match(overviewHtml, /Fly speed/, "Vitals list fly speed");
assert.match(overviewHtml, /data-action="edit-abilities"/, "Ability scores have edit button");
assert.match(overviewHtml, /data-action="edit-details"/, "Character details have edit button");
assert.match(overviewHtml, /data-action="add-attack"/, "Quick actions have add action button");
assert.match(overviewHtml, /data-action="edit-attack"/, "Attacks have edit action button");
assert.match(overviewHtml, /data-action="delete-attack"/, "Attacks have delete action button");

{
  const kit = setup('phb|armor of agathys');
  const {battle, caster, map, random} = kit;
  kit.cast(null, {}, 2);
  kit.fresh();
  castSpell(battle, caster, caster, {name:'Light', key:'light', level:0, edition:'2014'}, 0, {map}, random);
  addRule(kit, 'phb|bless').cast(caster);
  const current = () => activeSheetEffects(battle, caster);
  const html = characterPage({...testCharacter,gameActorId:caster.id,activeEffects:current()}, 'overview', {embedded:true});
  assert.match(html, /Active effects/);
  assert.match(html, /Armor of Agathys[\s\S]*Deals 10 cold damage/);
  assert.match(html, /Light[\s\S]*Bright to 20 ft · dim to 40 ft/);
  assert.match(html, /Bless[\s\S]*Concentrating · 10 rounds left/);
  assert.equal(current().filter(({name}) => name === 'Bless').length, 1, 'Self-applied concentration effects appear once');
  endConcentration(battle, caster);
  applyDamage(battle, caster, 10, 'slashing');
  assert.deepEqual(current().map(({name}) => name), ['Light'], 'Broken concentration and depleted spell armor disappear');
  advanceTime(battle, 3600);
  assert.deepEqual(current(), [], 'Expired Light disappears');
}

// 3. Verify Actions section has edit and delete controls
const actionsHtml = characterPage(testCharacter, "actions");
assert.match(actionsHtml, /data-action="add-attack"/, "Actions section has add attack button");
assert.match(actionsHtml, /data-action="edit-attack"[^>]*data-index="0"/, "First attack has edit control");
assert.match(actionsHtml, /data-action="delete-attack"[^>]*data-index="0"/, "First attack has delete control");

// 4. Verify Skills & Saves section has edit training button
const skillsHtml = characterPage(testCharacter, "skills");
assert.match(skillsHtml, /data-action="edit-skills"/, "Skills section has edit training button");

// 5. Verify Inventory section has Add item button
const inventoryHtml = characterPage(testCharacter, "inventory");
assert.match(inventoryHtml, /data-action="add-item"/, "Inventory section has add item button");

// 6. Verify Spells section has Add spell and Edit slots buttons
const spellsHtml = characterPage(testCharacter, "spells");
assert.match(spellsHtml, /data-action="add-spell"/, "Spells section has add spell button");
assert.match(spellsHtml, /data-action="edit-slots"/, "Spells section has edit slots button");

// A saved edit to a granted spell used to create null rows before the edited spell.
{
  const cleric = {
    ...testCharacter, characterClass: "Cleric (Life Domain)", spells: [],
    id: "cleric", name: "Cora", sheetEdits: {featureChoices: {"cleric|phb|cantrips": ["light|phb"]}},
  };
  const savedSpell = {name: "Spiritual Weapon (Mark the target)", level: 2, prepared: true, note: "Mark the target"};
  const legacy = JSON.parse(JSON.stringify({...cleric, spells: [null, null, null, savedSpell]}));
  const recovered = enrichCharacter(legacy);
  assert.match(characterPage(recovered, "overview"), /Cora/);
  assert.match(characterPage(recovered, "spells"), /Spells/);
  const recoveredSpell = recovered.spells.find(spell => spell.name === savedSpell.name);
  assert.equal(recoveredSpell.note, savedSpell.note);
  updateCharacterSpell(legacy, recoveredSpell, {note: "New note"});
  assert.deepEqual(legacy.spells, [{...savedSpell, note: "New note"}], "Repair keeps the valid edited spell");

  const granted = enrichCharacter(cleric).spells.find(spell => spell.name === "Spiritual Weapon");
  updateCharacterSpell(cleric, granted, {name: "Spirit Blade", note: "Mark the target"});
  assert.deepEqual(cleric.spells, [], "Editing a grant does not write a sparse stored array");
  const reloaded = JSON.parse(JSON.stringify(cleric));
  const reloadedGrant = enrichCharacter(reloaded).spells.find(spell => spell.name === "Spirit Blade");
  assert.equal(reloadedGrant.note, "Mark the target");
  assert.equal(reloadedGrant.grantedBy, "Life Domain", "Editing keeps the grant's rule metadata");
  updateCharacterSpell(reloaded, reloadedGrant, {prepared: false});
  const toggledGrant = enrichCharacter(reloaded).spells.find(spell => spell.name === "Spirit Blade");
  assert.equal(toggledGrant.prepared, false, "A renamed grant still has the same backing identity");
  updateCharacterSpell(reloaded, toggledGrant, null);
  assert.ok(!enrichCharacter(reloaded).spells.some(spell => /Spirit Blade|Spiritual Weapon/.test(spell.name)));

  const guidance = {name: "Guidance", level: 0, prepared: true};
  const customSpell = {name: "Custom Flame", level: 0, prepared: false};
  const filtered = {...cleric, spells: [guidance, customSpell]};
  const visible = enrichCharacter(filtered).spells;
  assert.equal(visible[0].name, customSpell.name, "Class choices filter the first stored row out of the sheet");
  updateCharacterSpell(filtered, visible[0], {prepared: true});
  assert.deepEqual(filtered.spells, [guidance, {...customSpell, prepared: true}]);
  updateCharacterSpell(filtered, enrichCharacter(filtered).spells[0], null);
  assert.deepEqual(filtered.spells, [guidance], "Deleting a visible row keeps the preceding filtered row");
  addCharacterSpell(legacy, customSpell);
  assert.deepEqual(legacy.spells.map(spell => spell.name), [savedSpell.name, customSpell.name]);
}

{
  const warlock = {
    ...testCharacter, id: "warlock", characterClass: "Warlock: The Fiend", level: 8, spells: [],
    sheetEdits: {featureChoices: {"warlock|phb|Eldritch Invocations": ["mire the mind|phb"]}},
  };
  const slow = enrichCharacter(warlock).spells.find(spell => spell.name === "Slow");
  updateCharacterSpell(warlock, slow, {name: "Bramble Mire", source: "HB"});
  const actor = partyActor(warlock);
  const edited = actor.spells.find(spell => spell.name === "Bramble Mire");
  assert.equal(edited.reference, "hb|bramble mire");
  assert.equal(actor.resources[edited.castUsage.resource].maximum, 1, "A renamed limited-use grant can still load in a room");
}

console.log("All sheet editor autofill and section direct-edit verification tests passed successfully!");

{
  const record={id:'wizard-qa',name:'Wizard QA',characterClass:'Wizard (Evocation)',level:5,hp:20,maxHp:30,ac:13,speed:'30',spells:[],items:[],
    abilities:['STR','DEX','CON','INT','WIS','CHA'].map(abbr=>({abbr,score:14})),
    sheetEdits:{featureChoices:{'wizard|phb|spellbook':['magic missile|phb'],'wizard|phb|prepared':['magic missile|phb']}}};
  const options=(sheet,previous)=>sheetSpellOptions(sheet,previous).flatMap(group=>group.spells);
  const available=(sheet,id,previous)=>options(sheet,previous).find(option=>option.id===id)?.value;
  let sheet=enrichCharacter(record);
  assert.ok(available(sheet,'fireball|phb'));
  assert.equal(available(sheet,'cure wounds|phb'),undefined);
  assert.equal(available(sheet,'wall of force|phb'),undefined);
  assert.equal(available({...sheet,spellSlots:{5:{maximum:1,current:1}}},'wall of force|phb'),undefined);
  assert.throws(()=>saveSheetSpell(record,sheet,undefined,{selection:JSON.stringify(['wizard|phb|spellbook','cure wounds|phb'])}),/available spell/);

  saveSheetSpell(record,sheet,undefined,{selection:available(sheet,'fireball|phb'),prepared:true,note:'Keep clear'});
  sheet=enrichCharacter(record);
  const fireball=sheet.spells.find(spell=>spell.source==='PHB' && spell.name.includes('Fireball'));
  assert.equal(fireball.level,3);
  assert.equal(fireball.prepared,true);
  assert.equal(fireball.note,'Keep clear');
  assert.equal(available(sheet,'fireball|phb'),undefined,'a learned spell is not offered again');

  const missile=sheet.spells.find(spell=>spell.name==='Magic Missile');
  assert.ok(missile.grantedByClass);
  assert.equal(available(sheet,'light|phb',missile),undefined,'a leveled spell cannot be replaced by a cantrip');
  saveSheetSpell(record,sheet,missile,{selection:available(sheet,'fly|phb',missile),prepared:true});
  sheet=enrichCharacter(record);
  assert.deepEqual(record.sheetEdits.featureChoices['wizard|phb|spellbook'],['fireball|phb','fly|phb']);
  assert.deepEqual(record.sheetEdits.featureChoices['wizard|phb|prepared'],['fireball|phb','fly|phb']);
  assert.ok(!sheet.spells.some(spell=>spell.name==='Magic Missile'));
  assert.equal(partyActor(record).spells.find(spell=>spell.name==='Fly')?.reference,'phb|fly');
  saveSheetSpell(record,sheet,sheet.spells.find(spell=>spell.name==='Fly'),{prepared:false});
  assert.equal(enrichCharacter(record).spells.find(spell=>spell.name==='Fly').prepared,false);
  sheet=enrichCharacter(record);
  saveSheetSpell(record,sheet,sheet.spells.find(spell=>spell.name==='Fly'),{remove:true});
  assert.ok(available(enrichCharacter(record),'fly|phb'),'removing a class choice lets it be added again');

  const multiclass=enrichCharacter({...record,characterClass:'Wizard 4 / Cleric 4',level:8,sheetEdits:{},spells:[]});
  assert.ok(available(multiclass,'cure wounds|phb'));
  assert.ok(available(multiclass,'misty step|phb'));
  assert.equal(available(multiclass,'fireball|phb'),undefined,'combined multiclass slots do not qualify either class for new spell ranks');
  const pureFighter=enrichCharacter({...record,characterClass:'Fighter',sheetEdits:{},spells:[]});
  assert.deepEqual(sheetSpellOptions(pureFighter),[]);

  const lifeCleric=enrichCharacter({...record,characterClass:'Cleric (Life Domain)',sheetEdits:{},spells:[]});
  assert.ok(available(lifeCleric,'aid|phb'));
  assert.equal(available(lifeCleric,'fireball|phb'),undefined);
  assert.deepEqual(sheetSpellOptions(lifeCleric,lifeCleric.spells.find(spell=>spell.name==='Spiritual Weapon')),[]);

  const revised={...record,rulesEdition:'2024',characterClass:'Wizard',spells:[],sheetEdits:{}};
  const revisedSheet=enrichCharacter(revised);
  const jump=options(revisedSheet).filter(spell=>spell.name==='Jump');
  assert.deepEqual(jump.map(spell=>spell.id),['jump|phb'],'the sheet offers one version, preferring PHB');
  assert.throws(()=>saveSheetSpell(revised,revisedSheet,undefined,{
    selection:JSON.stringify(['wizard|xphb|spellbook','jump|xphb']),
  }),/available spell/);
  saveSheetSpell(revised,revisedSheet,undefined,{selection:jump[0].value,prepared:true});
  assert.deepEqual(enrichCharacter(revised).spells.filter(spell=>spell.name==='Jump').map(spell=>spell.reference),['phb|jump']);
  assert.deepEqual(options(enrichCharacter({...revised,characterClass:'Artificer',spells:[],sheetEdits:{}}))
    .filter(spell=>spell.name==='Jump').map(spell=>spell.id),['jump|xphb'],'an eligible revised version is used when PHB is unavailable');
}

// ── Weapon kind for attacks (Action Edit screen) ──
{
  const {loadRules} = await import("../dist/rules-library.mjs");
  const {weaponKindFields, weaponProperties} = await import("../dist/weapon-properties.mjs");
  await loadRules();
  const bow = {name: "My Bow", bonus: 7, damage: "1d8+4 piercing", baseWeapon: "Longbow",
    weaponPropertiesEdited: true, finesse: false, rangedWeapon: true, normalRange: 150, longRange: 600};
  const bowProps = weaponProperties(bow);
  assert.equal(bowProps.baseName, "Longbow");

  // Switching to a melee kind flips ranged off and clears the range — normalRange is what
  // makes an attack ranged in combat, so a stale 150 ft would let a sword shoot at a distance.
  const toSword = weaponKindFields("Longsword", bow, bowProps);
  assert.equal(toSword.baseWeapon, "Longsword");
  assert.equal(toSword.rangedWeapon, false);
  assert.equal(toSword.normalRange, undefined, 'Melee kind clears the old range');
  assert.equal(toSword.longRange, undefined);
  const sword = weaponProperties({...bow, ...toSword});
  assert.equal(sword.baseName, "Longsword");
  assert.equal(sword.rangedWeapon, false);
  assert.equal(sword.normalRange, undefined, 'Resolved sword is melee in combat');

  // A thrown melee kind stays melee (thrown ranges live in the separate `thrown` field).
  const toDagger = weaponKindFields("Dagger", bow, bowProps);
  assert.equal(toDagger.baseWeapon, "Dagger");
  assert.equal(toDagger.rangedWeapon, false);
  assert.equal(toDagger.normalRange, undefined, 'Thrown weapons do not gain normalRange');
  // Switching to a ranged kind gains the catalog range.
  assert.ok(true);
  const toBow = weaponKindFields("Shortbow", {...bow, ...toSword}, sword);
  assert.equal(toBow.normalRange, 80);
  assert.equal(toBow.longRange, 320);
  assert.equal(toBow.rangedWeapon, true);

  // Saving without changing the kind preserves custom ranges.
  const unchanged = weaponKindFields("Longbow", bow, bowProps);
  assert.equal(unchanged.normalRange, undefined, 'Unchanged kind keeps custom ranges');
  assert.equal(unchanged.baseWeapon, "Longbow");

  // A same-kind attack with no stored ranges gets them hydrated.
  const bare = {name: "Longbow", bonus: 7, damage: "1d8+4 piercing"};
  const bareProps = weaponProperties(bare);
  assert.equal(bareProps.baseName, "Longbow");
  assert.equal(bareProps.rangedWeapon, true);
  const hydrated = weaponKindFields("Longbow", bare, bareProps);
  assert.equal(hydrated.normalRange, 150);
  assert.equal(hydrated.longRange, 600);

  // Non-weapon actions clear the kind but keep everything else.
  assert.deepEqual(weaponKindFields("", bow, bowProps), {baseWeapon: null});

  // A kind outside the catalog is a custom weapon: preserved, ranges untouched.
  const custom = weaponKindFields("Shadowblade", bow, bowProps);
  assert.deepEqual(custom, {baseWeapon: "Shadowblade", rangedWeapon: true});
}
console.log("Weapon kind (baseWeapon / ranged / range) tests passed!");
