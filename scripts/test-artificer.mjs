import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadCharacterRules,enrichCharacter} from '../dist/character-rules.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {partyActor} from '../dist/encounters.mjs';
import {abilityFields} from '../dist/class-abilities.mjs';
import {classActions,restParty,useClassAction} from '../dist/class-actions.mjs';
import {activeInfusions,heldElixirs} from '../dist/artificer-play.mjs';
import {infusionLimit,knownInfusions} from '../dist/artificer-rules.mjs';
import {replicaSpells,replicaSpellRanks,updateEfaItems} from '../dist/efa-artificer.mjs';
import {applyEconomy,economyOf} from '../dist/character-sync.mjs';
import {equippedAttacks,equippedInfusion} from '../dist/equipment.mjs';
import {addCondition,applyDamage,armorClass,castSpell,changeActorEquipment,condition,makeActor,moveToken,newBattle,rollStrike,startInitiative} from '../dist/combat.mjs';

globalThis.fetch = async path => new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadCharacterRules(),loadRules()]);
const map={key:'workshop',module:'training',cols:16,rows:16,width:800,height:800,size:50,regions:[]};
const random=()=>.5;
const choices=['enhanced defense','repeating shot','homunculus servant','mind sharpener','resistant armor','spell-refueling ring'];
const key='artificer|tce|Infusions';
const alchemist=(level,names=choices.slice(0,level>=6 ? 6 : 4)) => ({
  id:'alchemist',name:'Alchemist',characterClass:'Artificer (TCE)',level,species:'Human',hp:45,maxHp:45,ac:13,speed:'30',
  abilities:['STR','DEX','CON','INT','WIS','CHA'].map(abbr=>({abbr,score:abbr==='INT' ? 18 : 14})),
  skills:[],attacks:[],spells:[],spellSlots:{},
  items:[{name:"Alchemist's Supplies"},{name:'Flask',quantity:5},{name:'Scale Mail'},{name:'Leather Armor'},
    {name:'Shield'},{name:'Light Crossbow'},{name:'Ring'},{name:'Pearl'},{name:'Boots'}],
  sheetEdits:{subclasses:{'artificer|tce':'alchemist|tce'},featureChoices:{[key]:names.map(name=>name+'|tce')}},
});
function workshop(level,names) {
  const actor=partyActor(alchemist(level,names));
  Object.assign(actor,{x:3,y:3,initiative:20,slots:{1:{current:4,maximum:4},2:{current:3,maximum:3},3:{current:2,maximum:2}}});
  const enemy=makeActor({id:'foe',name:'Target',side:'hostile',hp:100,maxHp:100,ac:10,x:7,y:3});
  const battle={...newBattle(),actors:[actor,enemy]};
  const action=(id,options={})=>useClassAction(battle,actor,id,{map,...options},random);
  const infuse=(name,item,element)=>action('artificer-infuse',{infusion:JSON.stringify([name,item]),element});
  const equip=(slot,item)=>changeActorEquipment(battle,actor,{slot,item:actor.items.find(entry=>entry.name===item)});
  return {actor,enemy,battle,action,infuse,equip};
}

for (const level of [2,3,5,6,9]) {
  const sheet=enrichCharacter(alchemist(level));
  const selection=sheet.rulesDetails.classDetails.choices.find(choice=>choice.id===key);
  assert.equal(selection.count,level>=6 ? 6 : 4);
  assert.ok(selection.options.some(option=>option.name==='Enhanced Defense' && !option.disabled));
  assert.equal(selection.options.some(option=>option.name==='Resistant Armor'),level>=6);
  assert.equal(selection.options.some(option=>option.name==='Replicate Magic Item · Boots of Elvenkind'),level>=6);
  const actor=partyActor(alchemist(level));
  assert.equal(knownInfusions(actor).length,level>=6 ? 6 : 4);
  assert.equal(infusionLimit(actor),level>=6 ? 3 : 2);
  assert.equal(actor.classRules.traits.includes('Experimental Elixir'),level>=3);
  assert.equal(actor.classRules.traits.includes('Alchemical Savant'),level>=5);
  assert.equal(actor.resources.restorativeReagents?.maximum,level===9 ? 4 : undefined);
  if (level===9) assert.ok(actor.spells.some(spell=>spell.name==='Mass Healing Word' && spell.prepared));
}

{
  const {actor,battle,enemy,action,infuse,equip}=workshop(9);
  assert.throws(()=>infuse('Enhanced Defense','scale mail'),/long rest/);
  restParty(battle,true,{advance:false,random});
  assert.equal(heldElixirs(actor).length,2);
  const def=classActions(actor,battle).find(action=>action.id==='artificer-infuse');
  assert.ok(abilityFields(actor,battle,def,map)[0].options.some(option=>option.label.includes('Enhanced Defense · Scale Mail')));
  assert.throws(()=>infuse('Enhanced Defense','light crossbow'),/eligible mundane/);
  infuse('Enhanced Defense','scale mail');
  infuse('Repeating Shot','light crossbow');
  equip('armor','Scale Mail'); equip('mainHand','Light Crossbow');
  assert.equal(armorClass(actor),17);
  const attack=equippedAttacks(actor).find(attack=>attack.name==='Light Crossbow');
  assert.equal(attack.magical,true);
  assert.equal(attack.bonus,7);
  assert.equal(attack.damage,'1d8+3');
  action('homunculus-create',{gem:'pearl'});
  assert.equal(activeInfusions(battle,actor).length,3);
  assert.throws(()=>infuse('Resistant Armor','leather armor','fire'),/free a slot/);

  const portable=JSON.parse(JSON.stringify(battle)).actors[0];
  assert.equal(armorClass(portable),17,'a room reload retains the enchantment');
  const record=economyOf(actor);
  assert.ok(record.items.every(item=>!item.artificerInfusion && !item.experimentalElixir));
  applyEconomy(actor,{...record,xp:9});
  assert.equal(armorClass(actor),17,'an account update retains this room’s enchantment');
  assert.equal(heldElixirs(actor).length,2);
  startInitiative(battle,random,null,map);
  assert.throws(()=>infuse('Enhanced Defense','shield'),/long rest/);
  rollStrike(battle,actor,enemy,equippedAttacks(actor)[0],{map},random);
  assert.ok(enemy.hp<enemy.maxHp);
}

{
  const {actor,battle,action,infuse,equip}=workshop(9);
  restParty(battle,true,{advance:false,random});
  infuse('Resistant Armor','leather armor','fire'); equip('armor','Leather Armor');
  const prior=actor.hp;
  applyDamage(battle,actor,10,'fire',false,random);
  assert.equal(actor.hp,prior-5);
  infuse('Spell-Refueling Ring','ring'); equip('ring1','Ring');
  actor.slots[3].current=0;
  action('artificer-refuel',{rank:'3'});
  assert.equal(actor.slots[3].current,1);
  assert.throws(()=>action('artificer-refuel',{rank:'3'}),/recharges/);
  action('artificer-brew',{rank:'1',elixir:'Healing'});
  assert.equal(actor.slots[1].current,3);
  const potion=heldElixirs(actor).find(item=>item.experimentalElixir.effect==='Healing');
  action('artificer-drink',{item:potion.instanceId,target:actor});
  assert.equal(actor.hp,actor.maxHp);
  assert.equal(actor.tempHp,12);
  assert.ok(!heldElixirs(actor).includes(potion));
  addCondition(battle,actor,'Poisoned',100);
  action('artificer-restore',{target:actor,cure:'Poisoned'});
  assert.ok(!condition(actor,'Poisoned'));
  assert.equal(actor.slots[2].current,3);
  assert.equal(actor.resources.restorativeReagents.current,3);
  restParty(battle,true,{advance:false,random});
  assert.equal(actor.resources.restorativeReagents.current,4);
  assert.equal(equippedInfusion(actor,'Spell-Refueling Ring').charges,1);
}

{
  const {actor,battle}=workshop(5);
  const healingWord=actor.spells.find(spell=>spell.name==='Healing Word');
  actor.hp=10;
  castSpell(battle,actor,actor,healingWord,1,{map},random);
  assert.equal(actor.hp,21,'Healing Word adds INT once for the spell and once for Alchemical Savant');
}

{
  const {actor,battle,action,infuse,equip}=workshop(6,['boots of the winding path','mind sharpener']);
  restParty(battle,true,{advance:false,random});
  infuse('Boots of the Winding Path','boots'); equip('boots','Boots');
  infuse('Mind Sharpener','scale mail'); equip('armor','Scale Mail');
  actor.concentration={name:'Bless',expires:60};
  applyDamage(battle,actor,5,'fire',false,()=>.01);
  assert.equal(actor.concentration.name,'Bless');
  assert.equal(equippedInfusion(actor,'Mind Sharpener').charges,3);
  startInitiative(battle,random,null,map);
  moveToken(battle,actor,4,3,map);
  action('artificer-winding-path',{item:'3:3'});
  assert.deepEqual([actor.x,actor.y,battle.spent,battle.bonusUsed],[3,3,5,true]);
}

console.log('Alchemist progression, infusion caps, equipment, rests, elixirs, Savant and Restorative Reagents verified.');

{
  const raw={...alchemist(6),characterClass:'Artificer (Alchemist)',rulesEdition:'5e'};
  const sheet=enrichCharacter(raw);
  assert.equal(sheet.rulesDetails.edition,'2024');
  assert.equal(sheet.rulesDetails.classDetails.classes[0].subclassId,'alchemist|efa');
  assert.equal(partyActor(raw).classRules.artificer.source,'EFA');
  assert.ok(sheet.rulesDetails.classDetails.choices.some(choice=>choice.id==='artificer|efa|plans'));
  assert.equal(enrichCharacter({...raw,rulesEdition:'2014'}).rulesDetails.classDetails.classes[0].source,'TCE');
  assert.equal(enrichCharacter({...raw,characterClass:'Artificer [tce]'}).rulesDetails.classDetails.classes[0].source,'TCE');
  const mixed=enrichCharacter({...raw,level:7,characterClass:'Artificer / Fighter 1',
    sheetEdits:{...raw.sheetEdits,classLevels:{'artificer|tce':6}}});
  assert.equal(mixed.rulesDetails.classDetails.classes[0].level,6);
}

const efaSheet=(level,plans)=>({
  ...alchemist(level),rulesEditionOverride:'2024',
  items:[{name:"Alchemist's Supplies"},{name:"Tinker's Tools"}],
  sheetEdits:{subclasses:{'artificer|tce':'alchemist|tce'},featureChoices:{
    'artificer|efa|plans':plans ?? ['+1 shield|xdmg','goggles of night|xdmg','repeating shot|efa','wand of secrets|xdmg',
      'mind sharpener|efa','wand of web|xdmg'],
    'artificer|efa|prepared':['cure wounds|xphb'],
  }},
});
function efaWorkshop(level=9,plans) {
  const actor=partyActor(efaSheet(level,plans));
  Object.assign(actor,{x:3,y:3,initiative:20});
  const ally=makeActor({id:'ally',name:'Ally',side:'party',hp:12,maxHp:100,ac:12,x:4,y:3});
  const battle={...newBattle(),actors:[actor,ally]};
  const action=(id,options={},rng=random)=>useClassAction(battle,actor,id,{map,...options},rng);
  const rest=(rng=random)=>restParty(battle,true,{advance:false,random:rng});
  const replicate=(id,base)=>action('efa-replicate',{plan:JSON.stringify(base ? [id,base] : [id])});
  return {actor,ally,battle,action,rest,replicate};
}

for (const [level,count,limit,elixirCount] of [[1,0,0,0],[2,4,2,0],[3,4,2,2],[5,4,2,3],[6,5,3,3],[7,5,3,3],[9,5,3,4]]) {
  const sheet=enrichCharacter(efaSheet(level));
  const details=sheet.rulesDetails.classDetails;
  assert.equal(details.classes[0].source,'EFA');
  assert.equal(details.classes[0].subclassId,'alchemist|efa');
  assert.equal(details.choices.find(choice=>choice.id==='artificer|efa|plans')?.count ?? 0,count);
  assert.equal(details.mechanics.artificer.itemLimit,limit);
  assert.equal(details.choices.find(choice=>choice.id==='artificer|efa|plans')?.options.some(plan=>plan.id==='mind sharpener|efa') ?? false,level>=6);
  assert.equal(details.choices.find(choice=>choice.id==='artificer|efa|prepared').count,[2,3,4,5,6,6,7,7,9][level-1]);
  const {actor,battle,rest}=efaWorkshop(level);
  assert.ok(actor.spells.some(spell=>spell.name==='Mending' && spell.edition==='2024'));
  assert.equal(classActions(actor,battle).some(action=>action.id==='artificer-infuse'),false);
  assert.equal(classActions(actor,battle).some(action=>action.id==='efa-transmute'),level>=6);
  assert.equal(actor.resources.flashOfGenius?.maximum,level>=7 ? 4 : undefined);
  rest();
  assert.equal(heldElixirs(actor).length,elixirCount);
}

{
  const {actor,ally,battle,action,rest,replicate}=efaWorkshop(9,[
    '+1 shield|xdmg','goggles of night|xdmg','repeating shot|efa','wand of secrets|xdmg','mind sharpener|efa',
  ]);
  assert.throws(()=>replicate('+1 shield|xdmg'),/long rest/);
  rest(()=>.95);
  assert.equal(actor.efaElixirChoices,4);
  action('efa-rest-elixir',{elixir:'Healing'});
  assert.equal(actor.efaElixirChoices,3);
  const brew=classActions(actor,battle).find(action=>action.id==='artificer-brew');
  assert.equal(abilityFields(actor,battle,brew,map)[0].options.some(option=>option.value==='Transformation'),false);
  replicate('+1 shield|xdmg');
  replicate('repeating shot|efa','Light Crossbow');
  replicate('wand of secrets|xdmg');
  assert.throws(()=>replicate('goggles of night|xdmg'),/long rest/);
  const crossbow=actor.items.find(item=>item.artificerInfusion?.name==='Repeating Shot');
  assert.equal(crossbow.attunedBy,actor.id);
  changeActorEquipment(battle,actor,{slot:'mainHand',item:crossbow});
  assert.ok(equippedAttacks(actor).some(attack=>attack.infusion==='Repeating Shot' && attack.magical));
  assert.equal(economyOf(actor).items.some(item=>item.efaReplica),false);
  applyEconomy(actor,economyOf(actor));
  assert.equal(actor.loadout.mainHand,crossbow.instanceId);
  const wand=actor.items.find(item=>item.artificerInfusion?.name==='Wand of Secrets');
  wand.artificerInfusion.charges=1;
  action('efa-charge',{item:wand.instanceId,rank:'2'});
  assert.equal(wand.artificerInfusion.charges,3);
  const full=actor.slots[2].maximum;
  action('efa-drain',{item:wand.instanceId});
  assert.equal(actor.slots[2].maximum,full+1);
  assert.throws(()=>action('efa-drain',{item:crossbow.instanceId}),/long rest/);
  action('efa-transmute',{item:crossbow.instanceId,plan:JSON.stringify(['mind sharpener|efa'])});
  assert.equal(actor.items.some(item=>item===crossbow),false);
  assert.equal(actor.loadout.mainHand,null);
  assert.ok(actor.items.some(item=>item.artificerInfusion?.name==='Mind Sharpener'));
  const tinker=classActions(actor,battle).find(action=>action.id==='efa-tinker');
  const [gear,positions]=abilityFields(actor,battle,tinker,map);
  assert.ok(gear.options.some(option=>option.value==='Torch'));
  action('efa-tinker',{item:'Torch',square:positions.options[0].value});
  assert.ok(battle.markers.some(marker=>marker.items?.some(item=>item.efaGear===actor.id)));
  assert.equal(actor.resources.tinkersMagic.current,3);
  rest();
  assert.equal(actor.slots[2].maximum,full);
  assert.equal(battle.markers.some(marker=>marker.items?.some(item=>item.efaGear===actor.id)),false);
  assert.equal(actor.efaElixirChoices,undefined);

  action('artificer-brew',{elixir:'Healing',rank:'1'});
  const potion=heldElixirs(actor).find(item=>item.experimentalElixir.effect==='Healing');
  ally.hp=12;
  battle.round=1; battle.order=[actor.id,ally.id]; battle.turn=0;
  action('efa-drink',{item:potion.instanceId,target:ally});
  assert.equal(ally.hp,31);
  assert.equal(ally.tempHp ?? 0,0);
  assert.equal(battle.bonusUsed,true);
  assert.equal(battle.action,null);
  battle.bonusUsed=false;
  addCondition(battle,ally,'Poisoned',60);
  const slots=actor.slots[2].current;
  action('artificer-restore',{target:ally,cure:'Poisoned'});
  assert.equal(battle.bonusUsed,true);
  assert.equal(condition(ally,'Poisoned'),undefined);
  assert.equal(actor.slots[2].current,slots);
  assert.equal(actor.resources.restorativeReagents.current,3);
  battle.bonusUsed=false;
  const word=actor.spells.find(spell=>spell.name==='Healing Word');
  castSpell(battle,actor,ally,word,1,{map},random);
  assert.equal(ally.hp,45);
  const cure=actor.spells.find(spell=>spell.name==='Cure Wounds');
  assert.throws(()=>castSpell(battle,actor,ally,cure,1,{map},random),/one spell slot/);
}
console.log('Eberron Alchemist levels 1–9, plan actions, improved elixirs, inventory sync, and revised spellcasting verified.');

{
  const {actor,ally,battle,rest,replicate}=efaWorkshop(9,[
    'wand of magic missiles|xdmg','wand of web|xdmg','+1 shield|xdmg','goggles of night|xdmg','repeating shot|efa',
  ]);
  rest();
  replicate('wand of magic missiles|xdmg');
  replicate('wand of web|xdmg');
  const missileWand=actor.items.find(item=>item.name==='Wand of Magic Missiles');
  const webWand=actor.items.find(item=>item.name==='Wand of Web');
  changeActorEquipment(battle,actor,{slot:'mainHand',item:missileWand});
  changeActorEquipment(battle,actor,{slot:'offHand',item:webWand});
  const [missile,web]=replicaSpells(actor);
  assert.deepEqual(replicaSpellRanks(actor,missile).map(({rank})=>rank),[1,2,3]);
  const slots=structuredClone(actor.slots);
  castSpell(battle,actor,ally,missile,3,{map},random);
  assert.equal(missileWand.artificerInfusion.charges,4);
  assert.equal(ally.hp,80);
  castSpell(battle,actor,null,web,2,{map,square:{x:7,y:6}},random);
  assert.equal(webWand.artificerInfusion.charges,6);
  assert.equal(battle.spellZones.find(zone=>zone.name==='Web').dc,13);
  assert.deepEqual(actor.slots,slots);
  actor.classRules.artificer.plans=actor.classRules.artificer.plans.filter(plan=>plan.name!==webWand.name);
  updateEfaItems(battle,actor);
  assert.equal(actor.loadout.offHand,null);
}
