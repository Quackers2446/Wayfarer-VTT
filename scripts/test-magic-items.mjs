// The magic items delve chests hold: each does what it says, can be put on, and has a picture.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadRules} from '../dist/rules-library.mjs';
import {applyDamage,makeActor,newBattle,rollStrike,savingThrow,startInitiative,spellHasAutomation,criticalLands} from '../dist/combat.mjs';
import {attunedWondrous,createGift,foundCatalog,wondrousCatalog,wondrousBoost,wondrousSpells,classGifts} from '../dist/wondrous-items.mjs';
import {applyEquipmentChange,equipmentItem,planEquipmentChange,equippedAttacks} from '../dist/equipment.mjs';
import {manageMagicItem} from '../dist/magic-inventory.mjs';
import {modsOf} from '../dist/conditions.mjs';
import {boardFlair,itemArt,ITEM_SHAPES} from '../dist/item-art.mjs';
import {rollChest,seeded} from '../dist/delve-loot.mjs';

globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+path,import.meta.url)));
await loadRules();
const map={cols:20,rows:20,size:70,offsetX:0,offsetY:0,width:1400,height:1400,key:'test',module:'training',regions:[]};
const hero=(extra={})=>makeActor({id:'h',name:'Hero',side:'party',x:2,y:2,hp:200,maxHp:200,ac:12,ability:{str:1,wis:0},items:[],...extra});
/** A hero wearing or wielding these. */
function wearing(ids,extra={}) {
  const actor=hero(extra);
  for(const id of ids) {
    const item={...createGift(id,id),attunedBy:'h'};
    actor.items.push(item);
    const slot=equipmentItem(item)?.slots[0];
    if(slot) (actor.loadout??={})[slot]=id; else item.equippedBy='h';
  }
  return actor;
}

for(const [name,rows] of Object.entries(ITEM_SHAPES)) assert.ok(rows.length===12 && rows.every(row=>row.length===12),name+' is 12 by 12');
for(const [id,item] of Object.entries(wondrousCatalog)) assert.ok(itemArt({...item,wondrous:id}),id+' has a picture');
// Everything worn can be put on: in a slot, or once attuned.
for(const [id,item] of Object.entries(foundCatalog)) {
  const gift=createGift(id,id);
  if(equipmentItem(gift)) {
    const actor=hero({items:[{...gift,attunedBy:'h'}]}),slot=equipmentItem(gift).slots[0];
    applyEquipmentChange(actor,planEquipmentChange(actor,{slot,item:actor.items[0]}));
    assert.equal(actor.loadout[slot],id,id);
  } else assert.ok(item.attunement || id.startsWith('wand-'),id+' has no way to be put on');
}

assert.equal(wondrousBoost(wearing(['gauntlets-of-ogre-power']),'str'),3,'19 Strength');
assert.equal(wondrousBoost(wearing(['belt-of-fire-giant-strength','gauntlets-of-ogre-power']),'str'),6,'the belt is the stronger');
assert.deepEqual(modsOf(wearing(['brooch-of-shielding','ring-of-warmth'])).resist.sort(),['cold','force']);
assert.ok(modsOf(wearing(['frost-brand'])).resist.includes('fire'));
assert.equal(modsOf(wearing(['winged-boots'],{wingedFlight:true,speed:30})).flySpeed,30);
assert.equal(criticalLands(wearing(['adamantine-armor']),true),false);

// Weapon riders: dragons, giants, and the two that wake on a natural 20.
const strike=(id,foeExtra,random=()=>.999)=>{
  const attacker=wearing([id],{initiative:100}),foe=makeActor({id:'f',name:'Foe',side:'hostile',x:3,y:2,hp:400,maxHp:400,ac:5,initiative:1,...foeExtra});
  const battle=newBattle();battle.actors=[attacker,foe];startInitiative(battle,()=>.5);
  const weapon=equippedAttacks(attacker).find(attack=>attack.wondrous===id);
  assert.ok(weapon,id+' is in hand');
  rollStrike(battle,attacker,foe,weapon,{map},random);
  return {attacker,foe,dealt:400-foe.hp};
};
assert.ok(strike('dragon-slayer',{creatureType:'dragon'}).dealt>strike('dragon-slayer',{creatureType:'beast'}).dealt);
assert.ok(strike('frost-brand',{}).dealt>strike('frost-brand',{immune:['cold']}).dealt);
assert.equal(strike('sword-of-life-stealing',{creatureType:'humanoid'}).attacker.tempHp,10);
assert.equal(strike('sword-of-life-stealing',{creatureType:'undead'}).attacker.tempHp,0);

// Charged items give real spells.
for(const id of ['wand-of-magic-missiles','wand-of-lightning-bolts','circlet-of-blasting','cape-of-the-mountebank','staff-of-healing','staff-of-fire']) {
  const {spells,resources}=wondrousSpells(wearing([id]));
  assert.ok(spells.length,id);
  for(const spell of spells) {
    assert.ok(spellHasAutomation(spell),id+': '+spell.name+' can be cast');
    assert.ok(resources[spell.castUsage.resource]?.current>=spell.castUsage.cost,id+': '+spell.name+' is charged');
  }
}
{
  const actor=hero({classRules:{levels:{Wizard:3}},items:[createGift('holy-avenger','a')]});
  assert.throws(()=>manageMagicItem(actor,'a','attune',{afterRest:true}),/Only a paladin/);
  actor.classRules.levels={Paladin:3};
  manageMagicItem(actor,'a','attune',{afterRest:true});
  assert.ok(attunedWondrous(actor,'holy-avenger'));
}
// A character with no known class is still offered only Santa's gifts.
assert.ok(!classGifts(hero()).some(id=>foundCatalog[id]));

// The board shows the finest thing worn, and a Flame Tongue glows only when lit.
assert.equal(boardFlair(hero()),null);
assert.equal(boardFlair(wearing(['ring-of-warmth','holy-avenger'])).color,'#ffa62b');
assert.equal(boardFlair(wearing(['frost-brand'])).weapon.shape,'sword');
assert.equal(boardFlair(wearing(['flame-tongue'],{flameLit:true})).weapon.lit,true);

// Chests can turn them up.
const seen=new Set(),random=seeded(7);
for(let i=0;i<6000;i++) for(const item of rollChest({level:17,grade:'gilded',random}).items) if(item.wondrous) seen.add(item.wondrous);
assert.deepEqual(Object.keys(foundCatalog).filter(id=>!seen.has(id)),[]);
