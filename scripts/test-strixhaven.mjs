import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {addCondition,advanceTime,applyDamage,castSpell,condition,d20,endInitiative,escapeCondition,makeActor,
  newBattle,rollStrike,savingThrow,speedOf,startInitiative,threatensOpportunity} from '../dist/combat.mjs';
import {loadCharacterRules,enrichCharacter} from '../dist/character-rules.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {loreholdId} from '../dist/lorehold-rules.mjs';
import {loreholdCompanion,runLoreholdCompanionTurn} from '../dist/lorehold-play.mjs';
import {restParty,useClassAction} from '../dist/class-actions.mjs';
import {armReaction,silveryBarbsRef} from '../dist/reactions.mjs';
import {builtinRule} from '../dist/spell-library/index.mjs';
import {ruleProblems} from '../dist/spell-rule-schema.mjs';
import {map,setup,natural,sequence,passUntil,spellObject} from './spell-test-kit.mjs';

const rule=builtinRule(silveryBarbsRef);
assert.deepEqual(ruleProblems(rule),[]);
const barbs={...spellObject(rule),timing:'reaction',components:{v:true}};
const sword={name:'Sword',bonus:5,damage:'1d8+3',type:'slashing',reach:5};

{
  const {battle,caster,targets:[enemy],allies:[ally]}=setup('phb|sacred flame',{
    caster:{spells:[barbs]},targets:[{x:3,y:10}],allies:[{x:4,y:10}],
  });
  armReaction(caster,silveryBarbsRef,{beneficiaryId:ally.id});
  passUntil({battle,targets:[enemy]},enemy.id);
  const before=caster.hp;
  const hit=rollStrike(battle,enemy,caster,sword,{map},sequence([natural(20),natural(1)]));
  assert.equal(hit.hit,false);
  assert.equal(hit.critical,false);
  assert.equal(caster.hp,before);
  assert.equal(caster.slots[1].current,3);
  assert.ok(caster.reactionUsed);
  assert.equal(condition(ally,'Silvery Barbs').expires,battle.elapsed+60);
  assert.equal(d20(0,{actor:ally,random:sequence([natural(3),natural(18)])}).kept,18);
  assert.equal(condition(ally,'Silvery Barbs'),undefined);
  assert.equal(d20(0,{actor:ally,random:sequence([natural(3),natural(18)])}).kept,3);
}
{
  const kit=setup('phb|sacred flame',{caster:{spells:[barbs]},random:sequence([.5,.5,natural(19),natural(2)])});
  armReaction(kit.caster,silveryBarbsRef);
  kit.cast(kit.targets[0],{keepTurn:true});
  assert.ok(kit.targets[0].hp<kit.targets[0].maxHp,'A successful save rerolls before spell damage');
  assert.equal(kit.caster.slots[1].current,3,'Silvery Barbs can react on its caster’s turn');
  assert.equal(kit.battle.actionEvents.find(event=>event.action==='Sacred Flame').saves[0].saved,false);
  advanceTime(kit.battle,60);
  assert.equal(condition(kit.caster,'Silvery Barbs'),undefined);
}
{
  const {battle,caster,targets:[enemy]}=setup('phb|sacred flame',{caster:{spells:[barbs]}});
  const blocked={...map,wallData:{manual:true,walls:[{x1:5,y1:0,x2:5,y2:25}],doors:[]}};
  armReaction(caster,silveryBarbsRef);
  const saved=savingThrow(enemy,'wis',{battle,dc:12,map:blocked,random:sequence([natural(19),natural(1)])});
  assert.equal(saved.total,19);
  assert.equal(caster.slots[1].current,4);
  addCondition(battle,enemy,'Restrained',60,{escape:{ability:'str',dc:11}});
  assert.equal(escapeCondition(battle,enemy,sequence([natural(17),natural(4)])),false);
  assert.equal(caster.slots[1].current,3);
}
{
  const kit=setup('phb|sacred flame',{caster:{spells:[barbs],slots:{},resources:{pactMagic:{slotLevel:2,current:1,maximum:1}}}});
  armReaction(kit.caster,silveryBarbsRef);
  const rerolled=savingThrow(kit.targets[0],'wis',{battle:kit.battle,dc:25,map,
    random:sequence([natural(20),natural(1)])});
  assert.equal(rerolled.kept,1,'the natural 20 triggers the reaction even below the DC');
  assert.equal(rerolled.saved,false);
  assert.ok(condition(kit.targets[0],'Off Balance'),'only the final kept face determines the fumble');
  assert.equal(kit.caster.resources.pactMagic.current,0);
}

globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadRules(),loadCharacterRules()]);
const sheet=(className,level,extra={})=>({
  id:className,name:className,characterClass:className+' (PHB)',level,species:'Human',background:'Sage',
  hp:35,maxHp:35,ac:13,speed:'30',rulesEditionOverride:'2014',spells:[],skills:[],items:[],attacks:[],spellSlots:{},
  abilities:['STR','DEX','CON','INT','WIS','CHA'].map(abbr=>({abbr,score:16,modifier:3})),
  sheetEdits:{subclasses:{[className.toLowerCase()+'|phb']:loreholdId},featureChoices:{},...extra},
});
const wizard=enrichCharacter(sheet('Wizard',5));
const wizardSpells=Object.fromEntries(wizard.spells.map(spell=>[spell.name,spell]));
assert.equal(wizardSpells['Sacred Flame'].prepared,true);
assert.equal(wizardSpells['Comprehend Languages'].prepared,false);
assert.equal(wizardSpells['Spirit Guardians'].prepared,false);
assert.ok(wizard.rulesDetails.classDetails.choices.find(choice=>choice.kind==='prepared').options.some(spell=>spell.name==='Spirit Guardians'));
assert.equal(enrichCharacter(sheet('Wizard',1)).classRules.lorehold,undefined);
assert.equal(enrichCharacter({...sheet('Wizard',14),rulesEditionOverride:'2024'}).classRules.lorehold,undefined);
const warlock=enrichCharacter(sheet('Warlock',1));
assert.equal(warlock.spells.find(spell=>spell.name==='Comprehend Languages').prepared,true);
assert.equal(warlock.classRules.lorehold.ability,'cha');
const bard=enrichCharacter(sheet('Bard',14));
assert.ok(bard.spells.some(spell=>spell.name==='Comprehend Languages'));
assert.ok(bard.spells.some(spell=>spell.name==='Knock'));
const option=bard.rulesDetails.classDetails.choices.find(choice=>choice.label==='Lorehold advanced lesson');
assert.deepEqual(option.options.map(choice=>choice.name),['War Echoes','History’s Whims']);
const advancedBard=enrichCharacter(sheet('Bard',14,{featureChoices:{[option.id]:['lorehold|war-echoes']}}));
assert.equal(advancedBard.resources.warEchoes.maximum,5);
assert.equal(advancedBard.resources.historyWhims,undefined);
const caster=enrichCharacter(sheet('Wizard',14));
assert.ok(caster.rulesDetails.classDetails.choices.find(choice=>choice.kind==='prepared')
  .options.some(spell=>spell.name==='Silvery Barbs'&&spell.source==='SCC'));

const mage=makeActor({...caster,id:'mage',name:'Lorehold Wizard',side:'party',x:5,y:5,sceneKey:map.key,
  initiative:100,speed:30,ability:{int:3},attacks:[sword],slots:{1:{current:2,maximum:2},4:{current:1,maximum:1}}});
const enemy=makeActor({id:'orc',name:'Orc',x:6,y:5,sceneKey:map.key,hp:100,maxHp:100,ac:12,attacks:[sword]});
const battle=newBattle();
battle.actors=[mage,enemy];
assert.throws(()=>useClassAction(battle,mage,'lorehold-bind',{spirit:'Warrior',square:{x:4,y:5},map}),/rest/i);
restParty(battle,true);
assert.throws(()=>useClassAction(battle,mage,'lorehold-bind',{spirit:'Warrior',square:{x:2,y:5},map}),/within 10/);
useClassAction(battle,mage,'lorehold-bind',{spirit:'Warrior',square:{x:4,y:5},map});
const warrior=loreholdCompanion(battle,mage);
assert.equal(warrior.maxHp,75);
assert.equal(warrior.ac,16);
assert.equal(warrior.attacks[0].bonus,8);
startInitiative(battle,()=>.7,new Set([mage.id,enemy.id]),map);
assert.ok(battle.order.indexOf(warrior.id)===battle.order.indexOf(mage.id)+1);
assert.equal(warrior.initiativeRoll,mage.initiativeRoll);
assert.equal(savingThrow(mage,'dex',{battle,random:sequence([natural(10),.99])}).total,14);
assert.ok(warrior.reactionUsed);
warrior.hp=1;
applyDamage(battle,warrior,2,'bludgeoning',false,()=>.95);
assert.equal(warrior.hp,1,'Ancient Fortitude can leave the companion standing');

const cantrip={...spellObject(builtinRule('phb|sacred flame')),timing:'action'};
castSpell(battle,mage,enemy,cantrip,0,{map},()=>.99);
useClassAction(battle,mage,'lorehold-strike',{target:enemy,weapon:'0',map},sequence([natural(15),0,0]));
assert.equal(enemy.hp,95,'Warrior’s extra weapon strike deals an extra d8 radiant damage');
assert.throws(()=>useClassAction(battle,mage,'lorehold-strike',{target:enemy,weapon:'0',map}),/cantrip/);
useClassAction(battle,mage,'lorehold-order',{order:'strike',target:enemy,map});
battle.turn=battle.order.indexOf(warrior.id);
battle.action=null;
runLoreholdCompanionTurn(battle,map,warrior,()=>.8);
assert.ok(enemy.hp<95);
endInitiative(battle);

restParty(battle,true);
useClassAction(battle,mage,'lorehold-bind',{spirit:'Healer',square:{x:4,y:5},map});
const healer=loreholdCompanion(battle,mage);
assert.equal(mage.maxHp,49);
healer.hp-=15;
useClassAction(battle,mage,'lorehold-restore',{rank:'1',map});
assert.equal(healer.hp,70);
assert.equal(mage.slots[1].current,1);
restParty(battle,true);
useClassAction(battle,mage,'lorehold-bind',{spirit:'Sage',square:{x:4,y:5},map});
assert.equal(mage.maxHp,35,'Replacing the Healer restores the prior HP maximum');
mage.warEchoesArmed=true;
startInitiative(battle,()=>.7,null,map);
rollStrike(battle,mage,enemy,sword,{map},sequence([natural(15),natural(1),0]));
assert.ok(condition(enemy,'War Echoes').mods.vulnerable.includes('slashing'));
assert.equal(mage.resources.warEchoes.current,4);
useClassAction(battle,mage,'lorehold-history',{benefit:'Swiftness',map});
assert.equal(speedOf(mage),45);
assert.equal(threatensOpportunity(battle,mage,enemy,{x:5,y:5},{x:3,y:5},map),false);
assert.throws(()=>useClassAction(battle,mage,'lorehold-history-renew',{benefit:'Luck',map}),/next turn/);

console.log('Strixhaven reactions, class progression, spell grants, companion lifecycle, and Lorehold combat features passed.');
