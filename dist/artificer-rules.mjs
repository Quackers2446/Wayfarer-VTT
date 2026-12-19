export const infusions = {
  'Armor of Magical Strength': {level:2, vessel:'armor', attunement:true, charges:6},
  'Enhanced Arcane Focus': {level:2, vessel:'focus', attunement:true},
  'Enhanced Defense': {level:2, vessel:'defense'},
  'Enhanced Weapon': {level:2, vessel:'weapon'},
  'Homunculus Servant': {level:2},
  'Mind Sharpener': {level:2, vessel:'robes', charges:4},
  'Repeating Shot': {level:2, vessel:'ammunition', attunement:true},
  'Returning Weapon': {level:2, vessel:'thrown'},
  'Boots of the Winding Path': {level:6, vessel:'boots', attunement:true},
  'Radiant Weapon': {level:6, vessel:'weapon', attunement:true, charges:4},
  'Repulsion Shield': {level:6, vessel:'shield', attunement:true, charges:4},
  'Resistant Armor': {level:6, vessel:'armor', attunement:true},
  'Spell-Refueling Ring': {level:6, vessel:'ring', attunement:true, charges:1},
};

const replicas = [
  [2,'Alchemy Jug','jug'], [2,'Bag of Holding','bag'], [2,'Cap of Water Breathing','head'],
  [2,'Goggles of Night','head'], [2,'Rope of Climbing','rope'], [2,'Sending Stones','stone'],
  [2,'Wand of Magic Detection','wand'], [2,'Wand of Secrets','wand'],
  [6,'Boots of Elvenkind','boots'], [6,'Cloak of Elvenkind','cloak',true], [6,'Cloak of the Manta Ray','cloak'],
  [6,'Eyes of Charming','head',true], [6,'Gloves of Thievery','gloves'], [6,'Lantern of Revealing','lantern'],
  [6,'Pipes of Haunting','pipes'], [6,'Ring of Water Walking','ring'],
];
export const replicationOptions = replicas.map(([level,item,vessel,attunement]) => ({
  level,item,vessel,attunement,name:`Replicate Magic Item · ${item}`,
}));
for (const recipe of replicationOptions) infusions[recipe.name]=recipe;

export const infusionResistanceTypes = ['acid','cold','fire','force','lightning','necrotic','poison','psychic','radiant','thunder'];
export const elixirs = ['Healing','Swiftness','Resilience','Boldness','Flight','Transformation'];
export const efaElixirs = elixirs.slice(0,5);
export const efaPlanChoice = 'artificer|efa|plans';
export const tinkersGear = ['Ball Bearings','Basket','Bedroll','Bell','Blanket','Block and Tackle','Glass Bottle','Bucket',
  'Caltrops','Candle','Crowbar','Flask','Grappling Hook','Hunting Trap','Jug','Lamp','Manacles','Net','Oil','Paper',
  'Parchment','Pole','Pouch','Rope','Sack','Shovel','Iron Spikes','String','Tinderbox','Torch','Vial'];

export const artificerLevel = actor => actor.classRules?.edition==='2014' ? actor.classRules.levels?.Artificer ?? 0 : 0;
export const efaLevel = actor => actor.classRules?.artificer?.source==='EFA' ? actor.classRules.levels.Artificer : 0;
export const hasArtificerFeature = (actor,trait) => (artificerLevel(actor)>0 || efaLevel(actor)>0) &&
  actor.classRules.traits.includes(trait);
export const infusionLimit = actor => {
  const level=artificerLevel(actor);
  return level<2 ? 0 : level<6 ? 2 : level<10 ? 3 : level<14 ? 4 : level<18 ? 5 : 6;
};
export const knownInfusions = actor => (actor.classRules?.traits ?? []).filter(name=>
  Object.hasOwn(infusions,name) && artificerLevel(actor)>=infusions[name].level);

export function suppliesHeld(actor) {
  return !actor.wildShape && (actor.items ?? []).some(item=>(item.quantity ?? 1)>0 &&
    /^alchemist['’]s supplies$/i.test(item.name.trim()));
}

export function alchemicalSavant(actor,spell) {
  const rules=actor.classRules;
  const artificerSpell=spell.artificerSpell || Object.keys(rules?.levels ?? {}).every(name=>name==='Artificer');
  return artificerSpell && !spell.castUsage?.itemId && !spell.castUsage?.itemPower &&
    hasArtificerFeature(actor,'Alchemical Savant') && suppliesHeld(actor) ? Math.max(1,actor.ability?.int ?? 0) : 0;
}

export function savantRollBonus(cast,type,healing=false) {
  if (!cast || cast.used || !healing && !['acid','fire','poison',...(cast.efa ? [] : ['necrotic'])].includes(type)) return 0;
  cast.used=true;
  return cast.bonus;
}
