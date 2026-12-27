import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readCharacters,savedCharacterRecords} from '../dist/characters.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';

const xlsx=createRequire(import.meta.url)('../dist/assets/xlsx.full.min.js');
const recoverable={id:'saved',name:'A valid character'};
assert.deepEqual(savedCharacterRecords([null,{},recoverable,{id:' '}]),[recoverable]);
assert.deepEqual(savedCharacterRecords({characters:[recoverable]}),[]);
function imported(sheet) {
  const workbook=xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(workbook,sheet,'Character');
  const bytes=xlsx.write(workbook,{type:'array',bookType:'xlsx'});
  return readCharacters(bytes,xlsx)[0];
}

for (const [levelColumn,coinRow] of [['AL',76],['AM',80],['AL',79]]) {
  const sheet=xlsx.utils.aoa_to_sheet([]);
  xlsx.utils.sheet_add_aoa(sheet,[['LEVEL']],{origin:levelColumn+'5'});
  xlsx.utils.sheet_add_aoa(sheet,[['CLASS'],['Human']],{origin:'T6'});
  xlsx.utils.sheet_add_aoa(sheet,[['Heiter']],{origin:'C6'});
  xlsx.utils.sheet_add_aoa(sheet,[['STR']],{origin:'C12'});
  xlsx.utils.sheet_add_aoa(sheet,[['Coin',99999]],{origin:'D'+coinRow});
  xlsx.utils.sheet_add_aoa(sheet,[[7],[],[],[4],[],[],[2],[],[],['1,250.75'],[],[],[1]],{origin:'D'+(coinRow-16)});
  assert.deepEqual(imported(sheet).currency,{cp:12,sp:11,ep:2,gp:1250,pp:1},'coin counts take precedence over the calculated total');
}

const simple=xlsx.utils.aoa_to_sheet([
  ['Character Name','Class','Level'],['Heiter','Cleric',3],[],['CP','SP','GP'],[2,3,'1,250 gp'],['Platinum pieces: 1'],
]);
assert.deepEqual(imported(simple).currency,{cp:2,sp:3,gp:1250,pp:1});
const vertical=rows=>imported(xlsx.utils.aoa_to_sheet([['Name','Heiter'],['Class','Cleric'],...rows])).currency;
assert.deepEqual(vertical([['Gold (GP)',0]]),{gp:0},'a recorded zero is distinct from a missing coin field');
assert.equal(vertical([['Gold','-7'],['Silver','Unknown']]),undefined);
assert.equal(copperBalance(vertical([['Gold pieces',107.75],['Copper pieces',67],['Silver pieces',3],['Platinum pieces',1]])),11872);

console.log('Google Sheets XLSX templates and simple sheets import gold and other coin balances.');

const {readFile}=await import('node:fs/promises');
const {loadRules}=await import('../dist/rules-library.mjs');
const {loadCharacterRules,enrichCharacter}=await import('../dist/character-rules.mjs');
const {partyActor}=await import('../dist/encounters.mjs');
const {addCondition,applyDamage,castSpell,condition,makeActor,newBattle,savingThrow,savingThrowProfile}=await import('../dist/combat.mjs');
const {useClassAction,classActions,restParty}=await import('../dist/class-actions.mjs');
globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await Promise.all([loadRules(),loadCharacterRules()]);

function workbookHero(name,cls,level,entries) {
  const sheet=xlsx.utils.aoa_to_sheet([]);
  const cells={T5:cls,T6:'CLASS',T7:'Human',C6:name,C12:'STR',AL5:'LEVEL',AL6:level,
    R12:14,V12:2,Z12:'30',R17:36,U16:36,H14:3,C15:10,C20:14,C25:14,C30:18,C35:16,C40:16,
    F97:'CANTRIPS',AB93:'SPELL SAVE DC',...entries};
  for (const [origin,value] of Object.entries(cells)) xlsx.utils.sheet_add_aoa(sheet,[[value]],{origin});
  return {...imported(sheet),id:name};
}
const watcher=workbookHero('Watcher','Paladin',6,{
  Z45:'Combat Style (Defense)',AH45:'Lay On Hands (heal 30) used 12',AH46:"Watcher's Will",AH47:'Abjure the Extraplanar',
  N100:'Shield of Fath https://dnd5e.wikidot.com/spell:shield-of-faith',M100:1,N101:'See Invisibility',M101:1,
});
const shepherd=workbookHero('Shepherd','Druid',5,{
  R32:'Scimitar (1d6)',Y32:5,AC32:'Slashing',R33:'Wooly Bash (1d6 -1)',Y33:5,AC33:'Bludgeoning',
  R37:'Wild Shape (Or Wild Companion)',R38:'Druid Circle (Shepherd)',N96:'Resistence',M96:'c',D112:'Conjure Animals',C112:1,
});
const wizard=workbookHero('Chronurgist','Wizard',6,{
  Z45:'Subclass - Chronurgy Magic',Z48:'Arcane Recovery with Arcane Grimoire',V12:7,
  J63:'Item',J64:'Arcane Grimoire',I64:1,I65:'Equipment & Treasure',
  N101:'Id Insinuation',M101:1,AH106:'Gust of wind 1 free charge',AG106:1,
});
assert.equal(enrichCharacter(watcher).rulesDetails.classDetails.classes[0].subclass,'Oath of the Watchers');
assert.equal(enrichCharacter(shepherd).rulesDetails.classDetails.classes[0].subclass,'Circle of the Shepherd');
assert.equal(enrichCharacter(wizard).rulesDetails.classDetails.classes[0].subclass,'Chronurgy Magic');
const pal=partyActor(watcher),druid=partyActor(shepherd),mage=partyActor(wizard);
assert.equal(pal.resources.layOnHands.current,18);
assert.ok(pal.classRules.traits.includes('Defense'));
assert.ok(pal.spells.some(spell=>spell.reference==='phb|shield of faith'));
assert.ok(pal.spells.some(spell=>spell.name==='See Invisibility' && spell.level===2));
assert.match(druid.attacks[0].damage,/1d6\+2/);
assert.match(druid.attacks[1].damage,/1d6\s*-1/);
assert.ok(druid.spells.some(spell=>spell.reference==='phb|resistance'));
assert.equal(mage.initiative,7);
assert.equal(mage.resources.momentaryStasis.current,4);
assert.equal(mage.items[0].arcaneRecoveryBonus,1);
assert.equal(mage.resources['workbook:gust of wind'].current,1);

const map={key:'party-test',cols:20,rows:20,width:1000,height:1000,size:50,regions:[]};
const foe=makeActor({name:'Fey opponent',side:'hostile',creatureType:'fey',hp:50,maxHp:50,x:6,y:6,ac:12});
const battle={...newBattle(),actors:[pal,druid,mage,foe]};
for(const [i,actor] of [pal,druid,mage].entries()) Object.assign(actor,{x:3+i,y:5,sceneKey:map.key});
const act=(actor,id,opts={},random=()=>.3)=>useClassAction(battle,actor,id,{map,...opts},random);
assert.ok(classActions(druid,battle).some(action=>action.id==='wild-companion'));
act(druid,'wild-companion',{form:'owl',square:{x:4,y:4}});
assert.equal(druid.resources.wildShape.current,1);
assert.ok(battle.actors.some(actor=>actor.familiar && actor.summoner===druid.id));
act(druid,'spirit-totem',{spirit:'Bear',square:{x:4,y:6}});
assert.equal(mage.tempHp,10);
assert.equal(savingThrowProfile(mage,'str',{battle}).advantage,true);
act(pal,'watchers-will',{targets:[mage,druid]});
assert.equal(savingThrowProfile(mage,'wis',{battle}).advantage,true);
restParty(battle,true,{advance:false,random:()=>.5});
assert.equal(mage.resources['workbook:gust of wind'].current,1);
act(mage,'chronal-shift');
const roll=[.99,0];
assert.equal(savingThrow(foe,'wis',{battle,map,dc:20,random:()=>roll.shift() ?? .5}).kept,1);
assert.equal(mage.resources.chronalShift.current,1);
battle.round=1;
battle.turn=0;
battle.order=[pal.id,druid.id,mage.id,foe.id];
act(pal,'abjure-extraplanar');
assert.ok(condition(foe,'Turned'));
battle.turn=1;
battle.action=null;
const conjure=druid.spells.find(spell=>spell.key==='conjure animals');
castSpell(battle,druid,null,conjure,3,{map,square:{x:9,y:10},summonForm:'Dire Wolf'},()=>.4);
assert.equal(battle.actors.filter(actor=>actor.summonSpell==='phb|conjure animals').length,2);
battle.turn=battle.order.indexOf(mage.id);
battle.action=null;
act(mage,'momentary-stasis',{target:foe});
assert.ok(condition(foe,'Momentary Stasis'));
applyDamage(battle,foe,3,'fire',false,()=>.5,mage);
assert.equal(condition(foe,'Momentary Stasis'),undefined);
console.log('Workbook subclass, linked spell, damage, charge, and current resources survive import and work on the map.');

// Sheet features that need their own handling in play: armor properties, thrown weapons, a wand named only in the
// features box, Divine Sense, and spells that used to be manual.
const {distanceFt,attackMode,rollStrike,canSee,startInitiative,endTurn}=await import('../dist/combat.mjs');
const {builtinRule}=await import('../dist/spell-library/index.mjs');
const {ruleProblems,migrateRule}=await import('../dist/spell-rule-schema.mjs');
for (const ref of ['phb|compelled duel','phb|see invisibility','phb|prayer of healing','phb|gust of wind','scc|vortex warp','xge|toll the dead','hb|cone of fear','hb|command grovel','hb|command flee']) {
  assert.deepEqual(ruleProblems(migrateRule(builtinRule(ref))),[],ref);
}
const guard=workbookHero('Guard','Paladin',6,{AI33:'Adamantine armor',R32:'Javelin',Y32:5,AC32:'1d6 +2 Piercing'});
const caster=workbookHero('Warper','Wizard',6,{
  Z45:'Wand of Fear 7 charges - Fear or Grovel 1 - Cone of Fear 2',N100:'Toll the Dead',M100:1,
  N101:'Gust of Wind',M101:1,N102:'Vortex Warp',M102:1,E107:3,I107:3,
});
function table(fight=true) {
  const tank=partyActor(guard),wizardActor=partyActor(caster);
  Object.assign(tank,{x:3,y:5,sceneKey:map.key,initiative:20});
  Object.assign(wizardActor,{x:5,y:12,sceneKey:map.key,initiative:30});
  const enemy=makeActor({id:'enemy',name:'Enemy',side:'hostile',hp:80,maxHp:80,x:8,y:12,ac:10,initiative:1,
    attacks:[{name:'Claw',bonus:5,damage:'1d6',type:'slashing',reach:60}]});
  const state={...newBattle(),actors:[tank,wizardActor,enemy]};
  if (fight) startInitiative(state,()=>.45);
  const cast=(name,target,opts={},slot,random=()=>.05)=>{
    const spell=wizardActor.spells.find(entry=>entry.name===name);
    return castSpell(state,wizardActor,target,spell,slot ?? spell.level,{map,...opts},random);
  };
  return {state,tank,mage:wizardActor,enemy,cast};
}
{const {tank}=table();
  assert.deepEqual(tank.attacks[0].thrown,{normalRange:30,longRange:120});
  assert.equal(tank.adamantineArmor,true);
  const t=table();t.state.turn=t.state.order.indexOf('enemy');
  const hit=rollStrike(t.state,t.enemy,t.tank,t.enemy.attacks[0],{map},()=>.999);
  assert.equal(hit.hit,true);
  assert.equal(hit.critical,false,'adamantine armor stops the critical');}
{const t=table();t.enemy.creatureType='undead';t.state.turn=t.state.order.indexOf(t.tank.id);
  useClassAction(t.state,t.tank,'divine-sense',{map},()=>.3);
  assert.equal(t.tank.resources.divineSense.current,t.tank.resources.divineSense.maximum-1);
  assert.match(t.state.log.at(-1),/undead/);}
{const t=table();t.cast('Cone of Fear',null,{square:{x:8,y:12}},0);
  assert.ok(condition(t.enemy,'Frightened'));
  assert.equal(t.mage.resources['wand-of-fear'].current,5);
  t.state.round=0;restParty(t.state,true,{advance:false,random:()=>.99});
  assert.equal(t.mage.resources['wand-of-fear'].current,7);}
{const t=table();t.cast('Toll the Dead',t.enemy,{},0);assert.match(t.state.log.at(-1),/1d8.*1d8/);
  const hurt=table();hurt.enemy.hp--;hurt.cast('Toll the Dead',hurt.enemy,{},0);assert.match(hurt.state.log.at(-1),/1d12.*1d12/);}
{const t=table();t.cast('Vortex Warp',null,{square:{x:8,y:12},end:{x:12,y:12}},2);
  assert.deepEqual([t.enemy.x,t.enemy.y],[12,12]);
  const miss=table();assert.throws(()=>miss.cast('Vortex Warp',null,{square:{x:15,y:2},end:{x:12,y:12}},2),/another creature/);
  assert.equal(miss.mage.slots[2].current,3,'a bad target costs nothing');}
{const t=table();const from=t.enemy.x;t.cast('Gust of Wind',null,{square:{x:10,y:12}},2);
  for (let turn=0;turn<6 && t.enemy.x===from;turn++) endTurn(t.state,()=>.05);
  assert.ok(t.enemy.x>from,'a creature starting its turn in the wind is pushed away');}
console.log('Armor properties, thrown weapons, the wand, Divine Sense and the newly automated spells work in play.');

const {frostCharges}=await import('../dist/staff-of-frost.mjs');
const {syncItemSpells}=await import('../dist/weapon-effects.mjs');
const {spellHasAutomation,damageAfterDefences}=await import('../dist/combat.mjs');
const {buildActionBar}=await import('../dist/action-bar.mjs');
const frostSheet=workbookHero('Frost Mage','Wizard',3,{
  J63:'Item',J64:'Staff of Frost',I64:1,R32:'Staff of Frost',Y32:5,AC32:'1d6+2 Bludgeoning',
  N118:'Ice Storm (4 charges)',M118:1,N123:'Cone of Cold (5 charges)',M123:1,N128:'Wall of Ice (4 charges)',M128:1,
});
for(const edition of ['2014','2024']){
  const frost=partyActor({...frostSheet,rulesEditionOverride:edition});
  Object.assign(frost,{x:3,y:10,sceneKey:map.key});
  const hit=makeActor({id:'ice-target',name:'Target',x:7,y:10,sceneKey:map.key,hp:150,maxHp:150});
  const state={...newBattle(),actors:[frost,hit]};
  const staffSpells=frost.spells.filter(spell=>spell.castUsage?.itemOnly===frostCharges);
  assert.deepEqual(staffSpells.map(spell=>spell.name),['Fog Cloud','Ice Storm','Cone of Cold','Wall of Ice']);
  assert.ok(staffSpells.every(spell=>spell.edition===edition&&spellHasAutomation(spell,{})));
  // Older saves can have plain spell rows alongside the staff's charge-based copies.
  // The hotbar still needs to show a learned spell if an eligible slot exists, even if it is spent.
  const legacyRows=staffSpells.map(({castUsage,grantedBy,...spell})=>spell);
  const hotbar=()=>buildActionBar(frost,state,[...legacyRows,...staffSpells].map(data=>({mode:'spell',data,usable:true})))
    .filter(entry=>entry.mode==='spell');
  assert.deepEqual(hotbar().map(entry=>entry.index),[0,4,5,6,7]);
  frost.slots[4]={maximum:1,current:0};
  assert.deepEqual(hotbar().map(entry=>entry.index),[0,1,4,5,6,7]);
  delete frost.slots[4];
  const ice=staffSpells.find(spell=>spell.name==='Ice Storm'),cone=staffSpells.find(spell=>spell.name==='Cone of Cold'),wall=staffSpells.find(spell=>spell.name==='Wall of Ice');
  const slots=structuredClone(frost.slots);
  const cast=(spell,opts)=>castSpell(state,frost,null,spell,0,{map,...opts},()=>.15);
  assert.equal(damageAfterDefences(frost,'cold',10),5);
  cast(ice,{square:{x:7,y:10}});
  assert.equal(frost.resources[frostCharges].current,6);
  assert.ok(state.spellZones.some(zone=>zone.difficult));
  cast(cone,{square:{x:10,y:10}});
  assert.ok(hit.hp<150);
  assert.equal(frost.resources[frostCharges].current,1);
  assert.throws(()=>cast(wall,{square:{x:7,y:9},end:{x:7,y:11}}),/expended/);
  assert.deepEqual(frost.slots,slots,'Staff casts leave class slots alone.');
  restParty(state,true,{advance:false,random:()=>.15});
  assert.equal(frost.resources[frostCharges].current,6,'The charge pool rolls its dawn recharge.');
  frost.loadout={mainHand:null};
  const entry=buildActionBar(frost,state,[{mode:'spell',name:wall.name,data:wall,usable:true}],{map})
    .find(spell=>spell.data===wall);
  assert.match(entry.reason,/Equip the Staff/);
  assert.throws(()=>cast(wall,{square:{x:7,y:9},end:{x:7,y:11}}),/Hold the Staff/);
  assert.equal(frost.resources[frostCharges].current,6);
  delete frost.loadout;
  syncItemSpells(frost);
  assert.equal(frost.resources[frostCharges].current,6,'Reloading the item preserves the remaining charges.');
  cast(wall,{square:{x:7,y:9},end:{x:7,y:11}});
  assert.ok(state.spellZones.some(zone=>zone.name==='Wall of Ice'&&zone.blocksMovement));
  assert.equal(frost.resources[frostCharges].current,2,'Wall of Ice costs four charges.');
}
assert.equal(spellHasAutomation({name:'Legend Lore',source:'PHB',edition:'2014',level:5},{}),false);
assert.equal(spellHasAutomation({name:'Fireball',source:'XPHB',edition:'2024',level:3},{}),false);
assert.equal(builtinRule('xphb|ice storm').effects[0].damage[0].formula,'2d10');
console.log('The Staff of Frost powers use one charge pool in both editions.');

// A blank "slots" box means none are spent, including a level the class table doesn't give.
const blank={...workbookHero('blank-slots','Wizard',3,{AK101:4,E107:2,AK113:2})};
const blankSlots=enrichCharacter(blank).spellSlots;
assert.deepEqual(blankSlots[1],{current:4,maximum:4});
assert.deepEqual(blankSlots[3],{current:2,maximum:2},'a level 3 wizard with two level 3 slots written in');
assert.deepEqual(partyActor(enrichCharacter(blank),0,0).slots[3],{current:2,maximum:2});
console.log('Blank spell slot boxes count as unspent.');
