import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {canLevelFromXp,canLevelUp,levelUpOffered,settleLevelXp,xpAtLevel,xpProgress} from '../dist/campaign-progression.mjs';
import {recordEconomy,syncActorEconomy} from '../dist/character-sync.mjs';
import {mergeWorkspaces} from '../dist/account-merge.mjs';
import {addDelveXp} from '../dist/delve-purse.mjs';
import {planLevelUp,projectLevelOntoActor} from '../dist/character-level-up.mjs';
import {loadCharacterRules} from '../dist/character-rules.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {readSheetEdits} from '../dist/sheet-editor.mjs';
import {chroniclePending,compileSessionChronicle,CHRONICLE_GAP_MS,noteEncounterClear} from '../dist/session-recap.mjs';

const fighter = {
  id:'fighter',name:'Test Fighter',characterClass:'Fighter',species:'Human',background:'Soldier',level:3,
  hp:24,maxHp:28,ac:16,speed:'30',proficiency:2,initiative:1,xp:0,
  abilities:['STR','DEX','CON','INT','WIS','CHA'].map((abbr,index) => ({abbr,score:[16,12,15,14,12,10][index],save:index===0?5:undefined})),
  attacks:[{name:'Longsword',bonus:5,damage:'1d8+3 slashing'}],
  items:[],spells:[],skills:[],passivePerception:13,
};

// A level given by hand brings that level's minimum XP with it, and never takes any away.
assert.equal(xpAtLevel(0,3), 900);
assert.equal(xpAtLevel(1200,3), 1200);
assert.equal(xpAtLevel(undefined,1), 0);
assert.equal(xpAtLevel(0,20), 355000);
assert.equal(canLevelFromXp({level:6,xp:xpAtLevel(0,6)}), false, 'the minimum does not offer another level');
// The XP bar runs from the level's minimum to the next one.
assert.equal(xpProgress(6,14000).part, 0);
assert.equal(xpProgress(6,18500).part, .5);
assert.deepEqual([xpProgress(3,0).part, xpProgress(3,1350).part], [0, .25]);
assert.equal(xpProgress(6,30000).ready, true);
assert.deepEqual([xpProgress(20,400000).next, xpProgress(20,400000).part], [null, 1]);
// A hero levelled before XP came with the level is made whole, once, wherever the old number is held.
const stale = () => ({id:'old', level:6, xp:600, sheetEdits:{xp:600}, items:[], currency:{}});
const made = settleLevelXp(stale());
assert.deepEqual([made.xp, made.sheetEdits.xp, settleLevelXp(made).xp, recordEconomy(stale()).xp], [14000, 14000, 14000, 14000]);
assert.equal(settleLevelXp({level:1}).xp, undefined);
for (const [roomXp, baseXp, recordXp] of [[600,600,600],[600,600,14000],[14000,14000,600],[14000,600,600],[600,undefined,600]]) {
  const actor = {level:6, xp:roomXp, items:[], currency:{}, ...(baseXp && {economyBase:{items:[],currency:{},xp:baseXp}})};
  const record = {...stale(), xp:recordXp, sheetEdits:{xp:recordXp}};
  syncActorEconomy(actor, record);
  assert.deepEqual([actor.xp, actor.economyBase.xp, record.xp, record.sheetEdits.xp], [14000,14000,14000,14000], 'never counted twice');
}
// XP earned by a stale room hero goes on top of the level minimum, and stays there through a sync.
const earner = {level:6, xp:600, items:[], currency:{}, economyBase:{items:[],currency:{},xp:600}}, book = stale();
addDelveXp({}, earner, 450);
syncActorEconomy(earner, book);
assert.deepEqual([earner.xp, book.xp, book.sheetEdits.xp], [14450, 14450, 14450]);
// Making up XP on one device is not an edit that collides with a change made on another.
const merged = mergeWorkspaces({characters:[stale()]}, {characters:[settleLevelXp(stale())]}, {characters:[{...stale(), name:'Renamed'}]});
assert.deepEqual([merged.conflicts.length, merged.workspace.characters[0].name, merged.workspace.characters[0].xp], [0, 'Renamed', 14000]);
assert.equal(canLevelFromXp({level:1,xp:299}), false);
assert.equal(canLevelFromXp({level:1,xp:300}), true);
assert.equal(canLevelFromXp({level:1,xp:300,sheetEdits:{level:2}}), false);
assert.equal(canLevelFromXp({level:4,sheetEdits:{xp:6500}}), true);
assert.equal(levelUpOffered({level:1,xp:300},{}), false);
assert.equal(levelUpOffered({level:1,xp:300},{tavern:true}), true);
assert.equal(levelUpOffered({level:1,xp:300},{rested:true}), true);
assert.equal(levelUpOffered(fighter,{tavern:true}), true, 'a character below level 6 can advance without XP');
assert.equal(levelUpOffered({level:5,xp:0},{rested:true}), true);
assert.equal(levelUpOffered({level:5,xp:0}), false, 'the offer is limited to the tavern or a completed rest');
assert.equal(canLevelUp({level:5,xp:0,sheetEdits:{level:6}}), false, 'after reaching 6 the next level requires XP');
assert.equal(canLevelUp({level:6,xp:22999}), false);
assert.equal(canLevelUp({level:6,xp:23000}), true);
assert.equal(canLevelUp({level:20,xp:355000}), false);
assert.equal(canLevelUp(null), false);

globalThis.fetch = async path => new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadCharacterRules(),loadRules()]);
const saved = structuredClone(fighter);
const fourth = planLevelUp(fighter,{advancement:{id:'asi',first:'str'}});
assert.equal(saved.level,3, 'planning a level does not commit it');
assert.equal(fourth.after.level,4);
assert.equal(fourth.hpGain,8);
assert.equal(fourth.after.maxHp,36);
assert.equal(fourth.after.abilities[0].score,18);
const fifth = planLevelUp({...fighter,sheetEdits:fourth.edits});
assert.equal(fifth.after.proficiency,3);
const feat = fourth.improvement.options.find(option => option.name === 'Athlete' && option.source === 'PHB');
const athlete = planLevelUp(fighter,{advancement:{id:feat.id,featAbilities:['str']}});
assert.ok(athlete.after.rulesDetails.feats.includes('Athlete'));
assert.throws(() => planLevelUp(fighter,{hpRoll:0}), /hit die/);
assert.throws(() => planLevelUp(fighter,{advancement:{id:'asi',first:'str',second:'str'}}), /different abilities|both points/);

const cleric={...fighter,id:'cleric',characterClass:'Cleric',spells:['Guidance','Light','Mending'].map(name=>({name,level:0,prepared:true}))};
const clericPlan=planLevelUp(cleric);
const cantrips=clericPlan.choices.find(choice=>choice.id.endsWith('|cantrips'));
assert.equal(cantrips.selected.length,3);
assert.equal(cantrips.count,4);
const added=cantrips.options.filter(option=>!cantrips.selected.includes(option.id)).slice(0,2);
const choiceForm=selected=>{
  const form=new FormData();
  form.set('choice-present-'+cantrips.id,'1');
  for(const id of selected)form.append('feature-choice-'+cantrips.id,id);
  return form;
};
const readWizardChoices=(selected,plan=clericPlan)=>
  readSheetEdits(choiceForm(selected),[],plan.after,{preserveImportedChoices:false});
const four=[...cantrips.selected,added[0].id];
assert.deepEqual(readWizardChoices(four).featureChoices[cantrips.id],four);
assert.throws(()=>readWizardChoices([...four,added[1].id]),/Cleric cantrips known allows 4 choices/);
const imported=planLevelUp({...cleric,spells:[...cleric.spells,...added.map(({name})=>({name,level:0,prepared:true}))]});
const importedCantrips=imported.choices.find(choice=>choice.id===cantrips.id);
assert.doesNotThrow(()=>readSheetEdits(choiceForm(importedCantrips.selected),[],imported.after));
assert.throws(()=>readWizardChoices(importedCantrips.selected,imported),/allows 4 choices/);

const actor = {hp:10,maxHp:28,level:3,slots:{1:{current:1,maximum:2}},aid:0};
projectLevelOntoActor(actor,{level:4,maxHp:36,slots:{1:{maximum:4}}});
assert.equal(actor.hp,18, 'the new hit points arrive, and damage already taken stays missing');
assert.equal(actor.slots[1].current,3);
assert.equal(actor.maxHp,36);
const fallen = {hp:0,maxHp:28,level:3};
projectLevelOntoActor(fallen,{level:4,maxHp:36,slots:{}});
assert.equal(fallen.hp,0, 'a defeated character keeps the room\'s current HP');

const hour = 60*60*1000;
const room = {room:{updatedAt:Date.now()-CHRONICLE_GAP_MS-1000},battle:{story:{},flags:{sildar_freed:true},actors:[
  {id:'party:hero',name:'Hero',side:'party',hp:4,maxHp:20},
  {name:'Klarg',side:'hostile',dead:true,boss:true,hp:0},
],log:['Klarg is defeated.'],story:{discoveries:[{name:'1. Cave Mouth'}],rescued:true}}};
assert.equal(chroniclePending({room:{updatedAt:Date.now()-CHRONICLE_GAP_MS+hour},battle:{}}), false);
assert.equal(chroniclePending(room), true);
room.battle.story.chronicleSeenAt = room.room.updatedAt;
assert.equal(chroniclePending(room), false);
const card = compileSessionChronicle(room.battle,{title:'Cragmaw Hideout',module:'LMoP'});
assert.ok(card.rooms.includes('1. Cave Mouth'));
assert.ok(card.bosses.includes('Klarg'));
assert.ok(card.rescued.includes('Sildar Hallwinter'));
assert.match(card.objective,/Sildar is free/);
const map={title:'Cragmaw Hideout',module:'LMoP',id:'1ab',key:'cragmaw'};
const ally={id:'party:hero',name:'Hero',side:'party'};
const rival={id:'party:rival',name:'Rival',side:'party',partyId:'party-2',dead:true};
const boss={name:'Klarg',side:'hostile',dead:true,boss:true};
const shared={actors:[ally,rival,boss],story:{discoveries:[{name:'Private chamber',partyId:'party-2'}]},log:['Rival was defeated.']};
noteEncounterClear(shared,map,[ally,boss],'Klarg’s cave');
const chronicle=compileSessionChronicle(shared,map,{partyId:'party-1'});
assert.deepEqual(chronicle.cleared,['Klarg’s cave']);
assert.deepEqual(chronicle.bosses,['Klarg']);
assert.deepEqual(chronicle.casualties,[]);
assert.deepEqual(chronicle.rooms,[]);
assert.deepEqual(chronicle.milestones,[]);
console.log('XP eligibility, tavern and rest offers, level rewards, cancel, and the session chronicle verified.');
