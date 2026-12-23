const surgeName = 'Wild Surge';
const bolsterName = 'Bolstering Magic';
export const names = ['Shadowy Tendrils','Teleport','Explosive Spirit','Force Weapon','Force Retaliation','Protective Lights','Flowers and Vines','Bolt of Light'];

export const surgeChoices = [
  {roll:1,id:'wild-surge-tendrils',area:30,description:'Choose creatures you can see within 30 ft. Each makes a Constitution save against 1d12 necrotic damage.'},
  {roll:2,id:'wild-surge-teleport',point:true,description:'Choose a visible, unoccupied square within 30 ft.'},
  {roll:3,id:'wild-surge-spirit',target:'creature',point:true,fields:'wild-surge-spirit',description:'Choose a creature, then place the spirit within 5 ft of it. The spirit explodes in a 5-ft radius at the end of your turn.'},
  {roll:4,id:'wild-surge-weapon',fields:'wild-surge-weapon',description:'Choose a weapon you are holding. It deals force damage and gains Light and Thrown (20/60 ft) for this Rage.'},
  {roll:8,id:'wild-surge-bolt',target:'creature',description:'Choose a creature you can see within 30 ft. A failed Constitution save deals 1d6 radiant damage and blinds it until your next turn.'},
].map(entry => ({...entry,feature:surgeName,name:surgeName+' · '+names[entry.roll-1],timing:'bonus'}));

const bolster = {feature:bolsterName,timing:'action',target:'ally-or-self',resource:'bolsteringMagic',cost:1,outOfCombat:true};
export const wildMagicActions = [...surgeChoices,
  {...bolster,id:'bolstering-magic',name:bolsterName+' · Empower',description:'Touch yourself or an ally. For 10 minutes they add 1d3 to attack rolls and ability checks.'},
  {...bolster,id:'bolstering-slots',name:bolsterName+' · Restore slot',description:'Touch yourself or an ally and roll 1d3. They choose one expended spell slot at or below the result.'},
  {id:'claim-bolstered-slot',name:'Choose restored slot',itemAction:true,timing:'free',anyTurn:true,outOfCombat:true,fields:'bolstered-slot',description:'Choose one expended slot at or below the Bolstering Magic roll.'},
];
