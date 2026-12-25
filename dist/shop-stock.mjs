// Mundane PHB prices and DMG item properties come from the bundled 5etools equipment data.
// Unpriced magic items and scrolls use Wayfarer's fixed quartermaster prices.
import {PETS,petItem} from './pets.mjs';

const mundane = [
  ['Arrow','Ammunition',5,.05], ['Crossbow Bolt','Ammunition',5,.075],
  ['Torch','Supplies',1,1], ['Lantern','Supplies',5,2], ['Rations (1 day)','Supplies',50,2], ['Oil (flask)','Supplies',10,1],
  ['Hempen Rope (50 feet)','Supplies',100,10], ["Thieves' Tools",'Tools',2500,1],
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
