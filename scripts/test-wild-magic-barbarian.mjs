import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {loadCharacterRules} from '../dist/character-rules.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {partyActor,trainingMap as map} from '../dist/encounters.mjs';
import {addSpellRollModifiers,advanceTime,armorClass,condition,d20,endInitiative,endTurn,makeActor,newBattle,previewMovement,rollStrike,savingThrow,startInitiative,turnView} from '../dist/combat.mjs';
import {classActions,classWeapons,migrateSubclassResources,restParty,useClassAction} from '../dist/class-actions.mjs';
import {applyReturnedTavernResources,recordTavernReturnResources} from '../dist/character-sync.mjs';

globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadCharacterRules(),loadRules()]);

const axe={name:'Battleaxe',bonus:6,damage:'1d8+3',type:'slashing'};
const barbarian=({level=6,wild=true}={})=>Object.assign(partyActor({id:'wild',name:'Wild',characterClass:wild?'Barbarian (Path of Wild Magic)':'Barbarian',
  rulesEditionOverride:'2014',level,maxHp:65,hp:65,ac:14,speed:'30',
  abilities:['STR','DEX','CON','INT','WIS','CHA'].map(abbr=>({abbr,score:abbr==='STR'?16:14,modifier:abbr==='STR'?3:2})),
  skills:[],items:[],spells:[],attacks:[axe],spellSlots:{}}),{x:3,y:3,initiative:20});
const foe=(extra={})=>makeActor({name:'Foe',x:4,y:3,hp:100,maxHp:100,ac:5,saves:{con:-10,dex:-10},initiative:-5,...extra});
const partner=(extra={})=>foe({name:'Ally',side:'party',x:3,y:4,initiative:10,...extra});
const fight=(...actors)=>{const battle=newBattle();battle.actors=actors;startInitiative(battle,()=>.5,null,map);return battle;};
const die=(face,sides)=>()=> (face-.5)/sides;
const use=(battle,actor,id,options={},random=()=>.4)=>useClassAction(battle,actor,id,{map,...options},random);
const rage=(battle,actor,outcome)=>use(battle,actor,'rage',{},die(outcome,8));
const names=(battle,actor)=>classActions(actor,battle).map(entry=>entry.id);

test('Subclass and level gate the features and old characters gain the correct pool',()=>{
  const hero=barbarian(),other=barbarian({wild:false}),young=barbarian({level:3});
  assert.equal(hero.resources.bolsteringMagic.maximum,3);
  delete hero.resources.bolsteringMagic;
  migrateSubclassResources(hero);
  assert.equal(hero.resources.bolsteringMagic.current,3);
  assert.equal(young.resources.bolsteringMagic,undefined);
  const battle=fight(other,foe());rage(battle,other,5);
  assert.equal(condition(other,'Raging').surge,undefined);
});

test('Shadowy Tendrils picks individual targets and grants temporary HP',()=>{
  const hero=barbarian(),target=foe(),ally=partner(),far=foe({x:11});
  const battle=fight(hero,target,ally,far);
  rage(battle,hero,1);
  assert.ok(hero.tempHp>0);
  assert.throws(()=>use(battle,hero,'wild-surge-tendrils',{targets:[far]}),/within 30 ft/);
  assert.equal(classActions(hero,battle).find(entry=>entry.id==='wild-surge-tendrils').timing,'free');
  use(battle,hero,'wild-surge-tendrils',{targets:[target,target]});
  assert.equal(target.hp,95);
  assert.equal(ally.hp,100);
  assert.ok(!names(battle,hero).includes('wild-surge-tendrils'));
});

test('Teleport validates the destination and uses a bonus action on later turns',()=>{
  const hero=barbarian(),target=foe();
  const battle=fight(hero,target);
  rage(battle,hero,2);
  assert.throws(()=>use(battle,hero,'wild-surge-teleport',{square:target}),/unoccupied/);
  use(battle,hero,'wild-surge-teleport',{square:{x:5,y:3}});
  assert.deepEqual([hero.x,hero.y],[5,3]);
  assert.throws(()=>use(battle,hero,'wild-surge-teleport',{square:{x:7,y:3}}),/bonus action/);
  rollStrike(battle,hero,target,axe,{map},()=>.4);
  endTurn(battle,()=>.4,hero);endTurn(battle,()=>.4,target);
  use(battle,hero,'wild-surge-teleport',{square:{x:6,y:3}});
  assert.ok(turnView(battle,hero).bonusUsed);
});

test('Explosive Spirit waits until the end of the barbarian’s turn and can hit allies',()=>{
  const hero=barbarian(),target=foe(),ally=partner({x:5,y:3});
  const battle=fight(hero,target,ally);
  rage(battle,hero,3);
  use(battle,hero,'wild-surge-spirit',{target,square:{x:4,y:3},spirit:'Pixie'});
  assert.equal(target.hp,100);
  assert.equal(ally.hp,100);
  endTurn(battle,()=>.4,hero);
  assert.equal(target.hp,97);
  assert.equal(ally.hp,97);
  assert.equal(hero.wildSurgeSpirits,undefined);
});

test('Force Weapon is light and thrown, returns at turn end, and leaves the sheet attack intact',()=>{
  const hero=barbarian(),target=foe({x:6});
  const battle=fight(hero,target);
  rage(battle,hero,4);
  use(battle,hero,'wild-surge-weapon',{weapon:'Battleaxe'});
  const infused=classWeapons(hero,battle).find(weapon=>weapon.name==='Battleaxe');
  assert.deepEqual([infused.type,infused.light,infused.thrown],['force',true,{normalRange:20,longRange:60}]);
  rollStrike(battle,hero,target,infused,{map,thrown:true},()=>.7);
  assert.ok(target.hp<100);
  assert.ok(!classWeapons(hero,battle).some(weapon=>weapon.name==='Battleaxe'));
  endTurn(battle,()=>.4,hero);endTurn(battle,()=>.4,target);
  assert.equal(classWeapons(hero,battle).find(weapon=>weapon.name==='Battleaxe').type,'force');
  use(battle,hero,'end-rage');
  assert.equal(classWeapons(hero,battle).find(weapon=>weapon.name==='Battleaxe').type,'slashing');
});

test('Force Retaliation works on a hit and only while raging',()=>{
  const hero=barbarian(),target=foe();
  const battle=fight(hero,target);
  rage(battle,hero,5);
  rollStrike(battle,hero,target,axe,{map},()=>.4);
  const hp=target.hp;
  endTurn(battle,()=>.4,hero);
  rollStrike(battle,target,hero,axe,{map},()=>.75);
  assert.equal(target.hp,hp-5);
});

test('Protective Lights follows the barbarian and affects nearby allies only',()=>{
  const hero=barbarian(),ally=partner(),target=foe();
  const battle=fight(hero,ally,target);
  rage(battle,hero,6);
  assert.equal(armorClass(hero,battle),15);
  assert.equal(armorClass(ally,battle),6);
  assert.equal(armorClass(target,battle),5);
  ally.x=8;
  assert.equal(armorClass(ally,battle),5);
  use(battle,hero,'end-rage');
  assert.equal(armorClass(hero,battle),14);
});

test('Flowers and Vines makes nearby ground difficult for enemies',()=>{
  const hero=barbarian(),ally=partner(),target=foe();
  const battle=fight(hero,ally,target);
  const allyMove=previewMovement(battle,ally,3,5,map).cost;
  rage(battle,hero,7);
  assert.equal(previewMovement(battle,ally,3,5,map).cost,allyMove);
  rollStrike(battle,hero,target,axe,{map},()=>.4);
  endTurn(battle,()=>.4,hero);endTurn(battle,()=>.4,ally);
  const vines=previewMovement(battle,target,5,3,map).cost;
  hero.x=10;
  assert.equal(vines,previewMovement(battle,target,5,3,map).cost+5);
});

test('Bolt of Light blinds on a failed Constitution save until the start of the barbarian’s next turn',()=>{
  const hero=barbarian(),target=foe();
  const battle=fight(hero,target);
  rage(battle,hero,8);
  use(battle,hero,'wild-surge-bolt',{target});
  assert.equal(target.hp,97);
  assert.ok(condition(target,'Blinded'));
  endTurn(battle,()=>.4,hero);endTurn(battle,()=>.4,target);
  assert.equal(condition(target,'Blinded'),undefined);
});

test('Bolstering Magic adds 1d3 to attacks and ability checks, then expires',()=>{
  const hero=barbarian(),ally=partner(),far=partner({id:'far',x:10});
  const battle=newBattle();battle.actors=[hero,ally,far];
  assert.throws(()=>use(battle,hero,'bolstering-magic',{target:far}),/within 5 ft/);
  use(battle,hero,'bolstering-magic',{target:ally},()=>.5);
  assert.equal(hero.resources.bolsteringMagic.current,2);
  assert.equal(d20(0,{actor:ally,check:true,random:()=>.5}).total,13);
  assert.equal(addSpellRollModifiers(ally,{total:11,breakdown:'11'},'attack',()=>.5).total,13);
  assert.equal(savingThrow(ally,'wis',{battle,dc:12,random:()=>.5}).total,11);
  advanceTime(battle,600);
  assert.equal(d20(0,{actor:ally,check:true,random:()=>.5}).total,11);
});

test('A recipient chooses a slot within the roll and can receive this benefit once per long rest',()=>{
  const hero=barbarian(),ally=partner({slots:{1:{current:0,maximum:2},2:{current:0,maximum:1},3:{current:0,maximum:1}}});
  const battle=fight(hero,ally,foe());
  use(battle,hero,'bolstering-slots',{target:ally},die(2,3));
  assert.equal(turnView(battle,hero).action,'feature');
  assert.equal(ally.slots[2].current,0);
  assert.throws(()=>use(battle,ally,'claim-bolstered-slot',{key:'3'}),/rolled limit/);
  use(battle,ally,'claim-bolstered-slot',{key:'2'});
  assert.equal(ally.slots[2].current,1);
  endInitiative(battle);
  restParty(battle,false);
  assert.throws(()=>use(battle,hero,'bolstering-slots',{target:ally}),/can receive/);
  const hubCopy=structuredClone(ally);
  delete hubCopy.bolsteredSlot;
  assert.ok(recordTavernReturnResources(hubCopy,ally,'expedition',1));
  assert.equal(hubCopy.bolsteredSlot,true);
  restParty({...newBattle(),actors:[hubCopy]},true);
  assert.ok(applyReturnedTavernResources(ally,hubCopy,'expedition'));
  assert.equal(ally.bolsteredSlot,undefined);
  restParty(battle,true);
  assert.equal(hero.resources.bolsteringMagic.current,hero.proficiency);
});
