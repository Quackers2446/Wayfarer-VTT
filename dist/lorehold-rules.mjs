// Mages of Strixhaven, June 2021 Unearthed Arcana.
export const loreholdSource = 'UAMagesOfStrixhaven';
export const loreholdId = 'mage of lorehold|uamagesofstrixhaven';
const schoolRanks = {
  1:['comprehend languages|phb'],
  3:['knock|phb','locate object|phb'],
  5:['speak with dead|phb','spirit guardians|phb'],
  7:['arcane eye|phb','stone shape|phb'],
  9:['destructive wave|phb','legend lore|phb'],
};
const advanced = [
  {uid:'lorehold|war-echoes',name:'War Echoes',entries:[
    'Use a reaction when a visible creature hits. If its target fails a Wisdom save, one damage type from the attack gains vulnerability through the target’s next turn. Uses equal your proficiency bonus per long rest.',
  ]},
  {uid:'lorehold|historys-whims',name:'History’s Whims',entries:[
    'As a bonus action, enter chronal chaos for one minute. Choose Luck, Resistance, or Swiftness on activation and at the start of each turn. Alternate benefits between rounds. Reuse after a long rest or spend a spell slot of at least 4th level.',
  ]},
];

export function withLoreholdSubclasses(data) {
  const levels={Bard:3,Warlock:1,Wizard:2};
  const classes=data.classes.map(rules=>{
    const first=levels[rules.name];
    if (!first || rules.source!=='PHB' || rules.edition!=='2014' ||
        rules.subclasses.some(entry=>entry.source===loreholdSource)) return rules;
    const feature=(id,name,level,entries)=>({id:'lorehold|'+rules.name.toLowerCase()+'|'+id,name,level,source:loreholdSource,entries});
    const featureDetails=[
      feature('spells','Lorehold Spells',first,[
        'Learn Sacred Flame, Comprehend Languages, and additional Lorehold spells as your class level increases. These spells are extra spells known. Wizards add the leveled spells to their spellbook and prepare them normally.',
        {type:'table',colLabels:['Class Level','Spells'],rows:Object.entries(schoolRanks).map(([level,spells])=>
          [level,spells.map(spell=>'{@spell '+spell+'}').join(', ')])},
      ]),
      feature('companion','Ancient Companion',first,[
        'After a completed rest, bond a Healer, Sage, or Warrior spirit to a nearby freestanding Medium statue. In combat your companion acts just after you and Dodges by default. Use a bonus action to command it. Expend a spell slot as an action while within reach to restore 10 HP per slot level.',
      ]),
      feature('lessons','Lessons of the Past',6,[
        'Healer increases your hit point maximum and improves healing you receive from spells. Sage aids knowledge checks and can add force damage to a leveled spell once per turn. Warrior lets you follow an action cantrip with a weapon strike that deals extra radiant damage.',
      ]),
      ...(rules.name==='Bard' ? [feature('advanced','Lorehold advanced lesson',14,[{type:'options',count:1,entries:advanced}])] :
        advanced.map((entry,index)=>feature(entry.uid.split('|')[1],entry.name,index===0 ? 10 : 14,entry.entries))),
    ];
    const spells=Object.fromEntries(Object.entries(schoolRanks).map(([level,list])=>[level,[...list]]));
    (spells[first] ??= []).push('sacred flame|phb');
    const subclass={
      name:'Mage of Lorehold',shortName:'Lorehold',source:loreholdSource,edition:'2014',
      features:featureDetails.map(({level,name})=>[level,name]),featureDetails,
      additionalSpells:rules.name==='Wizard' ? [{known:{[first]:spells[first]},expanded:schoolRanks}] :
        [{known:spells}],
      ...(rules.name==='Wizard' ? {grantedSpellbook:Object.entries(schoolRanks).flatMap(([level,list])=>list.map(reference=>({level:Number(level),reference})))} : {}),
    };
    return {...rules,subclasses:[...rules.subclasses,subclass]};
  });
  return {...data,classes};
}
