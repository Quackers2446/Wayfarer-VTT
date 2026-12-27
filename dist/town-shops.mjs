// Bellwater's shops: where each stands, who keeps it, and what is on its counter. Trades run through the
// quartermaster's ledger and the same server rules; a shop only narrows what it deals in.

const category=(...names)=>offer=>names.includes(offer.category);
const THROWN=new Set(["alchemist's fire (flask)|phb",'acid (vial)|phb','holy water (flask)|phb']);
const GEMS=new Set(['diamond dust','diamond','familiar components']);

/** `house` is the building (its door faces High Street); `post` is where the keeper stands before it. */
export const TOWN_SHOPS={
  bakery:{name:'Maud’s Bakery',trader:'the bakery',keeper:'bw-maud',house:{x:115,z:111,w:5,d:4,roof:'orange',wall:'cream'},post:[118,115],
    sells:offer=>offer.id==='rations (1 day)|phb',buys:null},
  smithy:{name:'The Ember Anvil',trader:'the smith',keeper:'bw-brannoc',house:{x:124,z:111,w:5,d:4,roof:'slate',wall:'stone'},post:[127,115],
    sells:category('Weapons','Armor','Ammunition'),buys:category('Armor','Ammunition')},
  general:{name:'Rope & Lantern',trader:'the storekeeper',keeper:'bw-pim',house:{x:150,z:111,w:5,d:4,roof:'red',wall:'ochre'},post:[153,115],
    sells:offer=>category('Supplies','Tools')(offer)&&!THROWN.has(offer.id)&&!GEMS.has(offer.id),
    buys:offer=>category('Supplies','Tools','Monster parts')(offer)&&!GEMS.has(offer.id)},
  apothecary:{name:'The Green Phial',trader:'the apothecary',keeper:'bw-nettle',house:{x:156,z:111,w:5,d:4,roof:'green',wall:'white'},post:[159,115],
    sells:offer=>offer.category==='Potions'||THROWN.has(offer.id),
    buys:offer=>category('Potions','Monster parts')(offer)||THROWN.has(offer.id)},
  curios:{name:'The Curiosity Shelf',trader:'the curio seller',keeper:'bw-ysolde',house:{x:162,z:111,w:5,d:4,roof:'slate',wall:'rose'},post:[165,115],
    sells:offer=>category('Spell scrolls','Wondrous items')(offer)||GEMS.has(offer.id),
    buys:offer=>category('Spell scrolls','Wondrous items')(offer)||GEMS.has(offer.id)},
};
export const PIE_COPPER=50,MEND_COPPER_PER_LEVEL=100;
