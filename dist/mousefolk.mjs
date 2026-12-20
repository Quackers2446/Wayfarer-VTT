// The Mousefolk, a species from the table's own rules. They are added to the generated rules data as it loads.
const source = 'HB';
const note = (name, text) => ({type:'entries', name, entries:[text]});

const base = {
  source, edition:'2014', size:['S'], speed:25,
  skillProficiencies:[{perception:true}],
  weaponProficiencies:[{'rapier|phb':true, 'shortsword|phb':true, 'shortbow|phb':true, 'handaxe|phb':true}],
  languageProficiencies:[{common:true, 'squeak speak':true}],
};
const entries = [
  note('Age','A Mousefolk reaches adulthood at the age of 5 and lives to be about 40 years old.'),
  note('Size','Mousefolk grow between 2 and 2½ feet tall and weigh about 25 pounds. Your size is Small.'),
  note('Keen Senses','You have proficiency in the Perception skill.'),
  note('Mousefolk Weapon Training','You have proficiency with the rapier, shortsword, shortbow, and handaxe.'),
  note('Nimble Dodge','When attacked by an Attack of Opportunity, you may use your reaction to impose disadvantage on that attack.'),
  note('Languages','You can speak, read, and write Common and Squeak Speak.'),
];
const traits = ['Keen Senses','Mousefolk Weapon Training','Nimble Dodge'];

const subraces = [
  {id:'softpaw-mousefolk', name:'Softpaw', source, traits:['Artistry','Squirm'], ability:[{int:1}],
    toolProficiencies:[{anyArtisansTool:1}, {anyMusicalInstrument:1}],
    entries:[
      note('Artistry','You gain proficiency with one type of artisan’s tools or one musical instrument.'),
      note('Squirm','You can move through Tiny sized spaces as if you were Tiny.'),
    ]},
  {id:'meadowgard-mousefolk', name:'Meadowgard', source, traits:['Brave','Speak With Small Beasts'], ability:[{wis:1}],
    entries:[
      note('Brave','You have advantage on saving throws against being frightened.'),
      note('Speak With Small Beasts','Through sounds and gestures, you can communicate simple ideas with Small or smaller beasts.'),
    ]},
];

/** How the character builder offers them: one species with its two families. */
export const mousefolkSpecies = {
  ...base, name:'Mousefolk', ability:[{dex:2}], traits, entries,
  subraces:subraces.map(sub => ({...sub, traits:[...traits,...sub.traits], entries:[...entries,...sub.entries]})),
};

/** What a sheet may call them: plain "Mousefolk", or either family by name. */
const records = [
  {...base, name:'Mousefolk', aliases:['Mouse Folk'], traits},
  ...subraces.map(sub => ({
    ...base, name:sub.name+' Mousefolk', aliases:['Mousefolk '+sub.name, 'Mousefolk ('+sub.name+')', sub.name],
    traits:[...traits,...sub.traits], ...(sub.toolProficiencies && {toolProficiencies:sub.toolProficiencies}),
  })),
];

export const withMousefolk = data => data.species.some(record => record.name === 'Mousefolk') ? data :
  {...data, species:[...data.species,...records]};
