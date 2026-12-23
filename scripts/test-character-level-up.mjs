import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {attackContext} from "../dist/attack-scaling.mjs";
import {planLevelUp, levelUpClasses} from "../dist/character-level-up.mjs";
import {enrichCharacter,loadCharacterRules,sheetSkills} from "../dist/character-rules.mjs";
import {partyActor} from "../dist/encounters.mjs";
import {loadRules} from "../dist/rules-library.mjs";
import {readSheetEdits} from "../dist/sheet-editor.mjs";

globalThis.fetch = async path => new Response(await readFile(new URL("../dist/"+path,import.meta.url)));
await Promise.all([loadCharacterRules(),loadRules()]);
const fighter = {
  id:"fighter",name:"Test Fighter",characterClass:"Fighter (Champion)",species:"Human",background:"Soldier",level:3,
  hp:24,maxHp:28,ac:16,speed:"30",proficiency:2,initiative:1,
  abilities:["STR","DEX","CON","INT","WIS","CHA"].map((abbr,index) =>
    ({abbr,score:[16,12,15,14,12,10][index],save:index === 0 ? 5 : undefined})),
  attacks:[
    {name:"Longsword",bonus:5,damage:"1d8+3 slashing"},
    {name:"Longsword +1",bonus:6,damage:"1d8+4 slashing"},
    {name:"Custom polearm",bonus:5,damage:"1d10 + 3 piercing"},
    {name:"Longbow",bonus:3,damage:"1d8+1 piercing",attackProficient:true},
    {name:"Dagger",bonus:5,damage:"1d4+3 piercing"},
    {name:"Flat sniper",baseWeapon:"Longbow",bonus:8,damage:"1d8+4 piercing",attackAbility:"fixed"},
    {name:"Longsword (untrained)",bonus:3,damage:"1d8+3 slashing",attackProficient:false},
  ],
  items:[],spells:[],skills:[{name:"Athletics",bonus:5,base:3},{name:"Perception",bonus:3,base:1}],passivePerception:13,
};
const fields = new FormData();
fields.set("score-str","18");
fields.set("proficiency","2");
fields.set("initiative","1");
fields.set("passivePerception","13");
const edits = readSheetEdits(fields,sheetSkills,enrichCharacter(fighter));
assert.deepEqual(edits,{scores:{str:18}});
const edited = {...fighter,sheetEdits:edits};
const sheet = enrichCharacter(edited);
assert.deepEqual(sheet.attacks.map(attack => attack.bonus),[6,7,6,3,6,8,4]);
assert.equal(sheet.attacks[1].damage,"1d8+5 slashing");
assert.equal(sheet.attacks[2].damage,"1d10+4 piercing");
assert.equal(sheet.abilities[0].save,6);
assert.equal(sheet.skills.find(skill=>skill.name==="Athletics").bonus,6);
assert.equal(partyActor(edited).attacks[0].bonus,6);
assert.equal(fighter.attacks[0].bonus,5);
const higherCon = enrichCharacter({...fighter,sheetEdits:{scores:{con:16}}});
assert.equal(higherCon.maxHp,31);
assert.equal(higherCon.hp,27);
const reenteredAttack = {...sheet.attacks[0],bonus:10,attackBaseline:attackContext(sheet)};
assert.equal(enrichCharacter({...edited,attacks:[reenteredAttack]}).attacks[0].bonus,10);

const fourth = planLevelUp(fighter,{advancement:{id:"asi",first:"str"}});
assert.equal(fourth.after.level,4);
assert.equal(fourth.after.attacks[0].bonus,6);
assert.equal(fourth.after.maxHp,36);
assert.equal(fourth.after.hp,32);
assert.equal(fourth.after.rulesDetails.hitDice[10],4);
const fifth = planLevelUp({...fighter,sheetEdits:fourth.edits});
assert.equal(fifth.after.proficiency,3);
assert.equal(fifth.after.attacks[0].bonus,7);
assert.equal(fifth.after.attacks.at(-1).bonus,4);
assert.equal(fifth.after.abilities[0].save,7);
assert.equal(fifth.after.passivePerception,14);
assert.equal(partyActor({...fighter,sheetEdits:fifth.edits}).swings,2);
assert.ok(fifth.features.some(feature => feature.name === "Extra Attack"));
const sixth = planLevelUp({...fighter,sheetEdits:fifth.edits},{advancement:{id:"asi",first:"str"}});
assert.equal(sixth.after.level,6);
assert.equal(sixth.after.classRules.levels.Fighter,6);
assert.equal(sixth.after.abilities[0].score,20);
assert.equal(sixth.after.maxHp-sixth.after.hp,fighter.maxHp-fighter.hp);
assert.throws(() => planLevelUp({...fighter,sheetEdits:{scores:{str:20}}},{advancement:{id:"asi",first:"str"}}),/cannot exceed 20/);
assert.throws(() => planLevelUp(fighter,{hpRoll:11}),/hit die roll/);

const split = planLevelUp(fighter,{advancement:{id:"asi",first:"dex",second:"con"},hpRoll:10});
assert.equal(split.after.abilities[1].score,13);
assert.equal(split.after.abilities[2].score,16);
assert.equal(split.after.maxHp,44, "Rolled HP and the new Constitution modifier apply to all four levels");
const feat = fourth.improvement.options.find(option => option.name === "Athlete" && option.source === "PHB");
const athlete = planLevelUp(fighter,{advancement:{id:feat.id,featAbilities:["str"]}});
assert.equal(athlete.after.abilities[0].score,17);
assert.ok(athlete.after.rulesDetails.feats.includes("Athlete"));

const levelTwo = {...fighter,level:2,characterClass:"Fighter"};
const archetype = planLevelUp(levelTwo);
assert.ok(archetype.chooseSubclass);
const battleMaster = archetype.cls.subclasses.find(entry => entry.name === "Battle Master");
const specialized = planLevelUp(levelTwo,{subclassId:battleMaster.id});
assert.ok(specialized.features.some(feature => feature.name === "Battle Master"));
assert.ok(specialized.choices.some(choice => /maneuvers/i.test(choice.label)));
assert.equal(specialized.after.resources["superiority-dice"].maximum,4);

const wizard = {
  ...fighter,characterClass:"Wizard (Evocation)",level:2,spellcastingAbility:"Intelligence",spellAttack:4,spellDC:12,
  attacks:[{name:"Fire Bolt",bonus:4,damage:"1d10 fire"}],
  spellSlots:{1:{maximum:3,current:1}},spells:[{name:"Magic Missile",level:1,prepared:true}],
};
const wizardLevel = planLevelUp(wizard);
assert.deepEqual(wizardLevel.after.spellSlots,{1:{maximum:4,current:2},2:{maximum:2,current:2}});
assert.ok(wizardLevel.choices.some(choice => choice.kind === "spellbook" && choice.count === 10));
const mage = enrichCharacter({...wizard,sheetEdits:{scores:{int:16}}});
assert.equal(mage.attacks[0].bonus,5);
assert.equal(mage.attacks[0].damage,"1d10 fire");
assert.equal(mage.spellDC,13);
assert.equal(mage.spellAttack,5);

const warlock = {...wizard,characterClass:"Warlock (The Fiend)",spellSlots:{1:{maximum:2,current:1}}};
const pact = planLevelUp(warlock);
assert.deepEqual(pact.after.spellSlots,{});
assert.equal(pact.after.resources.pactMagic.current,1);
assert.equal(pact.after.resources.pactMagic.slotLevel,2);

const multi = {...fighter,level:4,characterClass:"Fighter 3 / Rogue 1",startingClass:"Fighter"};
const rogue = levelUpClasses(enrichCharacter(multi)).find(cls => cls.name === "Rogue");
const rogueLevel = planLevelUp(multi,{classId:rogue.id});
assert.equal(rogueLevel.after.classRules.levels.Fighter,3);
assert.equal(rogueLevel.after.classRules.levels.Rogue,2);
assert.ok(rogueLevel.after.classRules.traits.includes("Cunning Action"));
assert.equal(rogueLevel.after.proficiency,3);

const revisedFighter={...fighter,rulesEdition:'2024',level:5,proficiency:3};
const revisedSixth=planLevelUp(revisedFighter,{advancement:{id:'asi',first:'str'}});
assert.equal(revisedSixth.after.level,6);
assert.equal(revisedSixth.cls.subclassId,'champion|xphb');
assert.equal(revisedSixth.after.abilities[0].score,18);

const alchemist={...fighter,rulesEditionOverride:'2024',characterClass:'Artificer (Alchemist)',level:5,proficiency:3,
  sheetEdits:{subclasses:{'artificer|tce':'alchemist|tce'}}};
const workshop=planLevelUp(alchemist);
const plans=workshop.choices.find(choice=>choice.kind==='plans');
assert.equal(workshop.after.level,6);
assert.equal(workshop.cls.subclassId,'alchemist|efa');
assert.equal(plans.count,5);
assert.ok(plans.options.some(option=>option.id==='mind sharpener|efa'));
const learned=plans.options.filter(option=>!option.disabled).slice(0,4).map(option=>option.id);
const artPlan=planLevelUp(alchemist,{selections:{featureChoices:{[plans.id]:[...learned,'mind sharpener|efa']}}});
const artActor=partyActor({...alchemist,sheetEdits:artPlan.edits});
assert.equal(artActor.classRules.artificer.itemLimit,3);
assert.ok(artActor.classRules.artificer.plans.some(plan=>plan.id==='mind sharpener|efa'));

const revisedWarlock={...warlock,rulesEdition:'2024',characterClass:'Warlock (Fiend Patron)',level:5,proficiency:3,
  spells:[{name:'Eldritch Blast',level:0,source:'XPHB',prepared:true}]};
const fiend=planLevelUp(revisedWarlock);
assert.equal(fiend.after.level,6);
assert.equal(fiend.cls.subclassId,'fiend patron|xphb');
const invocations=fiend.after.rulesDetails.classDetails.choices.find(choice=>choice.label==='Eldritch Invocations');
assert.ok(invocations.options.some(option=>option.name==='Agonizing Blast' && option.source==='XPHB' && !option.disabled));
console.log("Level-up choices, true attack bonuses, saving throws, skills, HP, slots, and multiclass progression passed.");
