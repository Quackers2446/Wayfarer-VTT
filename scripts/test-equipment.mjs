import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {armorClass,changeActorEquipment,endInitiative,endTurn,equipmentChangedThisRound,makeActor,newBattle,savingThrowProfile,speedOf,startInitiative} from '../dist/combat.mjs';
import {classWeapons,useClassAction} from '../dist/class-actions.mjs';
import {abilityReason} from '../dist/class-abilities.mjs';
import {characterPage} from '../dist/character-view.mjs';
import {economyOf,reconcileEconomy,syncActorEconomy} from '../dist/character-sync.mjs';
import {equippedAttacks,equipmentDisadvantage,slotItem} from '../dist/equipment.mjs';
import {partyActor} from '../dist/encounters.mjs';
import {dropItems} from '../dist/item-exchange.mjs';
import {inventoryKey,manageMagicItem} from '../dist/magic-inventory.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {tradeWithQuartermaster} from '../dist/shop-economy.mjs';

const oldFetch=globalThis.fetch;
try {
  globalThis.fetch=async()=>new Response(await readFile(new URL('../dist/rules.json',import.meta.url)));
  await loadRules();
} finally { globalThis.fetch=oldFetch; }

function fighter(overrides={}) {
  return makeActor({id:'party:test',name:'Fighter',side:'party',x:1,y:1,hp:20,ac:16,
    level:4,proficiency:2,ability:{str:3,dex:2,con:2},strength:16,
    classRules:{edition:'2014',levels:{Fighter:4},traits:[]},
    equipmentRules:{armor:'chain-mail',armorTraining:['Light','Medium','Heavy','Shields'],weaponTraining:['Simple','Martial']},
    attacks:[{name:'Battleaxe',baseName:'Battleaxe',bonus:5,damage:'1d8+3'}],
    items:[{name:'Longsword',quantity:2},{name:'Greatsword'},{name:'Dagger'},{name:'Leather Armor'},{name:'Shield'},{name:'Plate Armor'}],
    ...overrides});
}
const equip=(battle,actor,slot,name)=>changeActorEquipment(battle,actor,{slot,item:actor.items.find(item=>item.name===name)});

test('The in-room Overview shows equipped items and offers compatible swaps without opening Inventory',()=>{
  const actor=fighter(),battle={...newBattle(),actors:[actor]};
  equip(battle,actor,'mainHand','Longsword');
  equip(battle,actor,'armor','Leather Armor');
  const character={...actor,gameActorId:actor.id,abilities:[],skills:[],equipmentBaseAC:actor.ac,ac:armorClass(actor),
    handLight:{name:'Torch'}};
  const overview=characterPage(character,'overview',{embedded:true});
  assert.match(overview,/data-equipment-slot="mainHand"[\s\S]*?<strong>Longsword<\/strong>/);
  assert.match(overview,/aria-label="Swap main hand"/);
  assert.match(overview,/data-slot="mainHand">Greatsword<\/button>/);
  assert.match(overview,/data-slot="offHand">Shield<\/button>/);
  assert.match(overview,/data-slot="armor">Plate Armor<\/button>/);
  assert.doesNotMatch(overview,/data-slot="mainHand">Shield<\/button>/);
  assert.match(overview,/Torch lit[\s\S]*?data-light="drop">Set down/);
  assert.match(overview,/<h3>Longsword<\/h3>/,'Quick actions also use the equipped weapon');
  assert.match(overview,/<h3>Battleaxe<\/h3>/,'and a weapon on the sheet stays to hand');
  const used=characterPage({...character,equipmentRound:2,equipmentChangeUsed:true},'overview',{embedded:true});
  assert.match(used,/Equipment change used this round/);
  assert.match(used,/<strong>Longsword<\/strong>/);
  assert.doesNotMatch(used,/data-action="equipment-change"/);
});

test('Slot assignments drive AC, weapon attacks, grip, and distinct copies',()=>{
  const actor=fighter(),battle={...newBattle(),actors:[actor]};
  assert.equal(armorClass(actor),16);
  assert.deepEqual(classWeapons(actor,battle).map(a=>a.name),['Battleaxe']);
  equip(battle,actor,'mainHand','Longsword');
  assert.equal(actor.items.find(item=>item.name==='Longsword').quantity,1);
  assert.equal(classWeapons(actor,battle)[0].bonus,5);
  assert.equal(classWeapons(actor,battle)[0].damage,'1d8+3');
  assert.ok(classWeapons(actor,battle).some(a=>a.name==='Battleaxe'),'the sheet’s own weapon is still to hand');
  equip(battle,actor,'offHand','Longsword');
  assert.notEqual(actor.loadout.mainHand,actor.loadout.offHand);
  equip(battle,actor,'offHand','Shield');
  assert.equal(armorClass(actor),18,'The imported body armor stays active until explicitly replaced');
  assert.throws(()=>equip(battle,actor,'mainHand','Greatsword'),/both hands/);
  assert.throws(()=>changeActorEquipment(battle,actor,{slot:'mainHand',grip:'two'}),/off hand/);
  equip(battle,actor,'armor','Leather Armor');
  assert.equal(armorClass(actor),15);
  assert.equal(battle.elapsed,360,'Replacing chain mail takes five minutes to doff and one to don leather');
  equip(battle,actor,'armor','Plate Armor');
  assert.equal(armorClass(actor),20);
  changeActorEquipment(battle,actor,{slot:'offHand'});
  changeActorEquipment(battle,actor,{slot:'mainHand',grip:'two'});
  assert.equal(classWeapons(actor,battle)[0].damage,'1d10+3');
  assert.equal(classWeapons(actor,battle)[0].twoHanded,true);
  changeActorEquipment(battle,actor,{slot:'mainHand'});
  assert.deepEqual(classWeapons(actor,battle).map(weapon=>weapon.name),['Battleaxe','Unarmed Strike'],'emptied hands leave only the sheet’s own');
});

test('Armor requirements still apply, and changing worn gear spends an action',()=>{
  const actor=fighter({strength:10,equipmentRules:{armorTraining:[],weaponTraining:[]},
    classRules:{edition:'2024',levels:{Fighter:4},traits:[]}});
  const battle={...newBattle(),actors:[actor],order:[actor.id]};
  equip(battle,actor,'armor','Plate Armor');
  assert.equal(speedOf(actor),20);
  assert.match(abilityReason(actor,battle,{id:'rage'}),/heavy armor/);
  assert.equal(equipmentDisadvantage(actor,'cast'),true);
  assert.equal(savingThrowProfile(actor,'dex').disadvantage,true);
  Object.assign(battle,{round:1,action:'attack'});
  assert.throws(()=>equip(battle,actor,'armor','Leather Armor'),/available action/);
  assert.equal(equipmentChangedThisRound(battle,actor),false,'A failed attempt does not use the equipment change');
  battle.action=null;
  equip(battle,actor,'armor','Leather Armor');
  assert.equal(battle.action,'equipment');
  assert.equal(armorClass(actor),13);
  assert.throws(()=>equip(battle,actor,'mainHand','Longsword'),/already changed equipment/);
  battle.round++;
  battle.action=null;
  equip(battle,actor,'offHand','Shield');
  assert.equal(battle.action,'equipment');
  assert.equal(armorClass(actor),13,'An untrained 2024 shield grants no AC');
});

test('Each character gets one equipment change per combat round, even after Action Surge or rejoining',()=>{
  const actor=fighter({classRules:{edition:'2014',levels:{Fighter:4},traits:['Action Surge']},
    resources:{actionSurge:{current:1,maximum:1}}});
  const companion=fighter({id:'party:companion',name:'Companion',x:2});
  const enemy=makeActor({id:'opponent',name:'Opponent',x:5,y:5});
  const battle={...newBattle(),actors:[actor,companion,enemy],round:1,order:[actor.id,companion.id,enemy.id]};
  const random=()=>.6;
  equip(battle,actor,'mainHand','Longsword');
  assert.equal(battle.action,null,'One weapon change can be made without spending the action');
  assert.throws(()=>changeActorEquipment(battle,actor,{slot:'mainHand',grip:'two'}),/already changed equipment/);
  useClassAction(battle,actor,'action-surge');
  assert.throws(()=>equip(battle,actor,'offHand','Shield'),/already changed equipment/);
  equip(battle,companion,'offHand','Dagger');
  assert.equal(equipmentChangedThisRound(battle,companion),true,'Shared initiative still gives each character its own change');

  const saved=JSON.parse(JSON.stringify(battle)),rejoined=saved.actors[0],partner=saved.actors[1];
  assert.throws(()=>equip(saved,rejoined,'mainHand','Greatsword'),/already changed equipment/);
  endTurn(saved,random,rejoined);
  endTurn(saved,random,partner);
  endTurn(saved,random,enemy);
  assert.equal(saved.round,2);
  equip(saved,rejoined,'mainHand','Greatsword');
  assert.throws(()=>changeActorEquipment(saved,rejoined,{slot:'mainHand'}),/already changed equipment/);
  endInitiative(saved);
  changeActorEquipment(saved,rejoined,{slot:'mainHand'});
  startInitiative(saved,random);
  const active=saved.actors.find(entry=>entry.id===actor.id);
  equip(saved,active,'mainHand','Longsword');
  assert.equal(saved.round,1);
});

test('Account edits sync the backpack without bypassing the live combat loadout',()=>{
  const actor=fighter(),battle={...newBattle(),actors:[actor]};
  equip(battle,actor,'mainHand','Longsword');
  const record=structuredClone(actor);
  actor.economyBase=economyOf(record);
  equip(newBattle(),record,'mainHand','Greatsword');
  record.currency={gp:15};
  syncActorEconomy(actor,record,{deferLoadout:true});
  assert.equal(slotItem(actor,'mainHand').name,'Longsword');
  assert.equal(actor.currency.gp,15);
  assert.equal(slotItem(record,'mainHand').name,'Greatsword');
  assert.equal(syncActorEconomy(actor,record,{deferLoadout:true,dryRun:true}).actorChanged,false);
  syncActorEconomy(actor,record);
  assert.equal(slotItem(actor,'mainHand').name,'Greatsword');
});

test('Attunement, drop, sale, and economy sync retain only equipment the character owns',()=>{
  const actor=fighter({items:[...fighter().items,{name:'Cloak of Protection',instanceId:'cloak',attunement:true,bonuses:{ac:1,saves:1}}]});
  const battle={...newBattle(),actors:[actor]};
  const record={id:'test',...economyOf(actor)};
  actor.economyBase=economyOf(record);
  assert.throws(()=>equip(battle,actor,'cloak','Cloak of Protection'),/Attune/);
  manageMagicItem(actor,'cloak','attune',{afterRest:true});
  equip(battle,actor,'cloak','Cloak of Protection');
  assert.equal(armorClass(actor),17);
  equip(battle,actor,'armor','Leather Armor');
  equip(battle,actor,'mainHand','Longsword');
  syncActorEconomy(actor,record);
  assert.deepEqual(record.loadout,actor.loadout);
  const sword=slotItem(actor,'mainHand');
  const saved=structuredClone(actor);
  dropItems(battle,actor,{items:[{key:inventoryKey(sword),quantity:1}]});
  assert.equal(actor.loadout.mainHand,null);
  assert.ok(slotItem(saved,'mainHand'));
  assert.equal(syncActorEconomy(actor,record).recordChanged,true);
  assert.equal(record.loadout.mainHand,null);
  const armor=slotItem(actor,'armor');
  const sale=tradeWithQuartermaster(record,{kind:'sell',key:inventoryKey(armor),quantity:1},'sale-armor');
  assert.equal(sale.economy.loadout.armor,null);
  manageMagicItem(actor,'cloak','unattune',{afterRest:true});
  assert.equal(actor.loadout.cloak,null);
  assert.equal(armorClass(actor),13);
});

test('Concurrent copies from one backpack stack do not duplicate or delete weapons',()=>{
  const starting=fighter(),base=economyOf(starting);
  const room=structuredClone(starting),account=structuredClone(starting);
  equip(newBattle(),room,'mainHand','Longsword');
  equip(newBattle(),account,'offHand','Longsword');
  const merged=reconcileEconomy(base,room,account).merged;
  assert.equal(merged.items.filter(item=>item.name==='Longsword').reduce((sum,item)=>sum+(item.quantity ?? 1),0),2);
  assert.notEqual(merged.loadout.mainHand,merged.loadout.offHand);
  const left=structuredClone(starting),right=structuredClone(starting);
  equip(newBattle(),left,'mainHand','Greatsword');
  equip(newBattle(),right,'offHand','Shield');
  const resolved=reconcileEconomy(base,left,right).merged;
  assert.equal(resolved.loadout.offHand,null);
  assert.equal(resolved.items.find(item=>item.instanceId===resolved.loadout.mainHand).name,'Greatsword');
  assert.ok(resolved.items.some(item=>item.name==='Shield'),'The shield returns to the backpack');
});

test('A sheet weapon can be used whether or not the pack holds it, and without equipping it',()=>{
  const sheet=items=>({id:'s',name:'Suraya',characterClass:'Ranger',level:5,species:'Elf',background:'Outlander',hp:40,maxHp:40,ac:15,speed:'30',proficiency:3,
    abilities:[['STR',10],['DEX',18],['CON',12],['INT',10],['WIS',12],['CHA',10]].map(([abbr,score])=>({abbr,score,modifier:Math.floor((score-10)/2),save:null})),
    skills:[],spells:[],items,attacks:[{name:'Shortsword',bonus:7,damage:'1d6+4',damageType:'piercing'}],spellSlots:{}});
  const bare=partyActor(sheet([]));
  bare.loadout={mainHand:null,offHand:null};
  assert.equal(equippedAttacks(bare).filter(attack=>attack.name==='Shortsword').length,1);
  const packed=partyActor(sheet([{name:'Shortsword',quantity:1,reference:'phb|shortsword'}]));
  packed.loadout={mainHand:null,offHand:null};
  assert.equal(equippedAttacks(packed).filter(attack=>attack.name==='Shortsword').length,1,'listed once, with no need to equip it');
});

test('A bow and a pair of swords are both to hand whatever is slotted, and the sheet’s bracketed dice roll',()=>{
  const sheet={id:'s',name:'Suraya',characterClass:'Ranger',level:5,species:'Elf',background:'Outlander',hp:40,maxHp:40,ac:15,speed:'30',proficiency:3,
    abilities:[['STR',10],['DEX',16],['CON',12],['INT',10],['WIS',12],['CHA',10]].map(([abbr,score])=>({abbr,score,modifier:Math.floor((score-10)/2),save:null})),
    skills:[],spells:[],spellSlots:{},
    items:[{name:'Vernalbloom',quantity:1,reference:'phb|longbow',baseItem:'longbow'},{name:'Shortsword',quantity:1,reference:'phb|shortsword'}],
    attacks:[{name:'Vernalbloom',bonus:7,damage:'d8 + (d6) + 3'},{name:'Shortswords',bonus:5,damage:'(2)d6 + 3'}]};
  const hero=partyActor(sheet);
  const bow=hero.items.find(item=>item.name==='Vernalbloom');
  changeActorEquipment(newBattle(),hero,{slot:'mainHand',item:bow});
  const weapons=classWeapons(hero,newBattle(),{strikes:true}).filter(weapon=>!weapon.unarmed);
  assert.deepEqual(weapons.map(weapon=>[weapon.name,weapon.damage]),[['Vernalbloom','d8 + 3'],['Shortsword','d6 + 3']]);
  assert.ok(weapons[1].pair,'two swords, so the off hand can follow up');
  assert.ok(!weapons[1].equipmentId,'drawn as needed, not tied to a slot');
});
