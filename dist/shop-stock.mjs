// Mundane PHB prices and DMG item properties come from the bundled 5etools equipment data.
// Unpriced magic items and scrolls use Wayfarer's fixed quartermaster prices.
import {PETS,petItem} from './pets.mjs';
import {foundCatalog} from './wondrous-items.mjs';

const mundane = [
  ['Arrow','Ammunition',5,.05], ['Crossbow Bolt','Ammunition',5,.075],
  ['Torch','Supplies',1,1], ['Lantern','Supplies',5,2], ['Rations (1 day)','Supplies',50,2], ['Oil (flask)','Supplies',10,1],
  ['Hempen Rope (50 feet)','Supplies',100,10],
  // To throw: see surfaces.mjs for what each one does.
  ['Water (flask)','Supplies',2,1], ['Ball Bearings (bag of 1,000)','Supplies',100,2],
  ["Alchemist's Fire (flask)",'Supplies',5000,1], ['Acid (vial)','Supplies',2500,1], ['Holy Water (flask)','Supplies',2500,1], ["Thieves' Tools",'Tools',2500,1],
  ['Leather Armor','Armor',1000,10], ['Studded Leather Armor','Armor',4500,13],
  ['Chain Shirt','Armor',5000,20], ['Scale Mail','Armor',5000,45], ['Breastplate','Armor',40000,20],
  ['Chain Mail','Armor',7500,55], ['Splint Armor','Armor',20000,60], ['Plate Armor','Armor',150000,65],
  ['Shield','Armor',1000,6],
];
const gear = mundane.map(([name,category,buy,weight]) => ({
  id:name.toLowerCase()+'|phb',category,buy,item:{name,weight,reference:name.toLowerCase()+'|phb'},
}));
const magic = [
  {name:'Potion of Healing',buy:5000,category:'Potions',formula:'2d4+2'},
  {name:'Potion of Greater Healing',buy:15000,category:'Potions',formula:'4d4+4'},
  {name:'Cloak of Protection',buy:50000,category:'Wondrous items',attunement:true,bonuses:{ac:1,saves:1}},
  {name:'Ring of Protection',buy:150000,category:'Wondrous items',attunement:true,bonuses:{ac:1,saves:1}},
];
const scrolls = [
  ['Bless',1], ['Cure Wounds',1], ['Magic Missile',1], ['Identify',1],
].map(([name,rank]) => ({
  name:'Spell Scroll of '+name,buy:5000,category:'Spell scrolls',scroll:{name,rank,reference:'phb|'+name.toLowerCase()},
}));
// Pets the tavern sells. The rest are met in delves (pets.mjs).
const pets = Object.entries(PETS).filter(([,pet]) => pet.price).map(([kind,pet]) => ({
  id:'pet|'+kind,category:'Pets',buy:pet.price,available:1,note:pet.perk,item:petItem(kind),
}));
export const shopOffers = [
  ...pets,
  ...gear,
  ...[...magic,...scrolls].map(({name,buy,category,...properties}) => ({
    id:name.toLowerCase()+'|dmg',category,buy,item:{...properties,name,reference:name.toLowerCase()+'|dmg',magic:true},
  })),
  {id:'diamond dust',category:'Supplies',buy:10000,item:{name:'Diamond Dust',valueCp:10000}},
  {id:'diamond',category:'Supplies',buy:30000,item:{name:'Diamond',valueCp:30000}},
  {id:'familiar components',category:'Supplies',buy:1000,item:{name:'Familiar components',weight:1,valueCp:1000}},
  {id:'scrap meat',category:'Supplies',buy:20,item:{name:'Scrap meat',weight:1}},
].map(offer => ({...offer,sell:Math.floor(offer.buy/2)}));

// Bellwater's smith and curio seller stock these too. All of it is buy-only: a price here to sell at would
// turn every blade and scroll already found in a delve into coin.
const weapons = [
  ['Club',10,2], ['Dagger',200,1], ['Handaxe',500,2], ['Javelin',50,2], ['Mace',500,4], ['Quarterstaff',20,4],
  ['Spear',100,3], ['Shortbow',2500,2], ['Light Crossbow',2500,5], ['Shortsword',1000,2], ['Longsword',1500,3],
  ['Rapier',2500,2], ['Scimitar',2500,3], ['Battleaxe',1000,4], ['Warhammer',1500,2], ['Greatsword',5000,6],
  ['Greataxe',3000,7], ['Longbow',5000,2],
].map(([name,buy,weight]) => ({
  id:name.toLowerCase()+'|phb',category:'Weapons',buy,sell:0,
  item:{name,weight,reference:name.toLowerCase()+'|phb',weapon:true,baseWeapon:name},
}));
const rarerScrolls = [['Shield',1,5000], ['Mage Armor',1,5000], ['Lesser Restoration',2,15000], ['Misty Step',2,15000],
  ['Revivify',3,40000]].map(([name,rank,buy]) => ({
  id:'spell scroll of '+name.toLowerCase()+'|dmg',category:'Spell scrolls',buy,sell:0,
  item:{name:'Spell Scroll of '+name,reference:'spell scroll of '+name.toLowerCase()+'|dmg',magic:true,
    scroll:{name,rank,reference:'phb|'+name.toLowerCase()}},
}));
const curios = [['boots-of-elvenkind',30000], ['cloak-of-elvenkind',40000], ['brooch-of-shielding',35000],
  ['periapt-of-wound-closure',35000], ['gauntlets-of-ogre-power',50000], ['wand-of-magic-missiles',50000]].map(([key,buy]) => {
  const entry = foundCatalog[key], reference = 'wayfarer|'+entry.name.toLowerCase();
  return {id:reference,category:'Wondrous items',buy,sell:0,note:entry.description,
    item:{...entry,wondrous:key,reference,unidentified:false}};
});
shopOffers.push(...weapons,...rarerScrolls,...curios);

// What can be cut from a monster or picked out of the wreckage, and what it fetches, in copper.
// Nobody stocks these, so they can only be sold.
export const monsterParts = [
  ['Spider eye',15],['Spider silk',100],['Old bone',5],['Ghoul claw',100],['Shadow residue',150],['Enchanted steel',100],
  ['Grave wrappings',75],['Wight signet',500],['Vampire fang',1250],['Troglodyte gland',50],['Kuo-toa scale',30],
  ['Drow house badge',150],['Myconid spores',75],['Darkmantle hide',200],['Quaggoth pelt',250],['Duergar steel',250],
  ['Grick beak',500],['Mouther eye',100],['Grell beak',750],['Hook horror claw',600],['Umber hulk mandible',1500],
  ['Drider venom sac',2500],['Glowcap',10],['Underdark crystal',75],
  ['Iron ingot',50],['Ember gland',100],['Azer brass',250],['Salamander scale',600],['Dragon scale',750],
].map(([name,sell]) => ({id:name.toLowerCase()+'|wayfarer',category:'Monster parts',buy:0,sell,
  item:{name,reference:name.toLowerCase()+'|wayfarer',weight:.5,valueCp:sell,part:true}}));
shopOffers.push(...monsterParts);
