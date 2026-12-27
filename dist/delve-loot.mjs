import {scrollCastingStats} from './magic-inventory.mjs';
import {rewardCoins} from './coin-purse.mjs';
import {EGG_CHANCE,eggItem} from './pets.mjs';
import {foundCatalog} from './wondrous-items.mjs';
import {findableItems} from './magic-findable.mjs';
import {itemFromRecord} from './magic-item-records.mjs';

// What is in a delve's chests: a few rolls on a rarity table that grows richer with the dungeon's level
// and with the chest's own grade.
// One-use things (potions, scrolls) are the common finds; gear you keep is rare until the deep levels.

export const RARITIES=[['mundane','Supplies'],['common','Common'],['uncommon','Uncommon'],['rare','Rare'],['veryRare','Very rare'],['legendary','Legendary']];
// Chances of each rarity on one roll, in tenths of a percent, and how much of a tier is gear you keep.
// Levels between two rows fall between their chances.
const ANCHORS=[
  {level:1,odds:[300,520,160,19,1,0],keep:.08},
  {level:5,odds:[220,420,280,70,9,1],keep:.18},
  {level:11,odds:[120,280,340,200,52,8],keep:.32},
  {level:17,odds:[60,170,290,290,150,40],keep:.45},
];

/** The chances for one roll of a chest. The lord's chest holds no plain supplies. */
// The two anchor rows a level falls between, and how to blend them.
function between(level){
  const at=Math.min(17,Math.max(1,level)),next=ANCHORS.findIndex(row=>row.level>=at);
  const high=ANCHORS[next],low=ANCHORS[Math.max(0,next-1)],part=high===low?0:(at-low.level)/(high.level-low.level);
  return {low,high,mix:(a,b)=>a+(b-a)*part};
}
/** `boost` is the chest's grade: it finds rarer things, but whether they are yours to keep follows the dungeon. */
export function chestOdds(level,{boss=false,boost=0}={}){
  const {low,high,mix}=between(level+boost);
  const raw=low.odds.map((value,i)=>boss&&i===0?0:mix(value,high.odds[i]));
  const total=raw.reduce((a,b)=>a+b,0),shares=raw.map(value=>value*1000/total),whole=shares.map(Math.floor);
  // Hand the rounded-off tenths to whichever lost the most, so a roll's chances add to exactly 100%.
  shares.map((value,i)=>[value-whole[i],i]).sort((a,b)=>b[0]-a[0]).slice(0,1000-whole.reduce((a,b)=>a+b,0)).forEach(([,i])=>whole[i]++);
  const here=between(level),keep=here.mix(here.low.keep,here.high.keep);
  const tiers=Object.fromEntries(RARITIES.map(([id],i)=>[id,whole[i]]));
  // There is no common gear worth keeping.
  const permanent=Math.round(keep*(tiers.uncommon+tiers.rare+tiers.veryRare+tiers.legendary));
  return {tiers,permanent,keep};
}

// A finer chest rolls its rarity as if the dungeon were `boost` levels deeper, and holds more coin.
export const GRADES={
  wooden:{name:'Wooden chest',boost:0,rolls:2,coins:1},
  iron:{name:'Iron chest',boost:2,rolls:2,coins:1.5},
  gilded:{name:'Gilded chest',boost:4,rolls:3,coins:2},
  // The lord's purse is already doubled where the floor is laid out.
  lord:{name:"The lord's chest",boost:4,rolls:3,coins:1},
};
/** Most chests are wooden, about one in four is iron and one in twelve gilded. */
export const chestGrade=random=>{const roll=random();return roll<.08?'gilded':roll<.35?'iron':'wooden';};
export const chestRolls=({grade='wooden',step=0}={})=>GRADES[grade].rolls+(grade==='lord'&&step>0?1:0);

const gp=amount=>amount*100;
// Something to throw. Not magic, but worth finding.
const flask=(name,weight=1)=>({weight,item:{name,reference:name.toLowerCase().replaceAll("'",'’')+'|phb',weight:1}});
const potion=(name,formula,weight=1)=>({weight,item:{name,reference:'dmg|'+name.toLowerCase(),magic:true,formula}});
// Spells the game can resolve by itself; a name ending in * is cast as a bonus action.
export const SCROLL_SPELLS=[
  ['Fire Bolt','Ray of Frost','Sacred Flame'],
  ['Magic Missile','Cure Wounds','Bless','Healing Word*','Burning Hands','Thunderwave','Guiding Bolt','Shield of Faith*'],
  ['Scorching Ray','Misty Step*','Shatter','Hold Person','Aid','Lesser Restoration','Invisibility','Spiritual Weapon*'],
  ['Fireball','Lightning Bolt','Haste','Spirit Guardians','Mass Healing Word*','Fly','Dispel Magic'],
  ['Ice Storm','Greater Invisibility','Wall of Fire','Banishment','Death Ward','Polymorph'],
  ['Cone of Cold','Mass Cure Wounds','Hold Monster','Wall of Force'],
  ['Chain Lightning','Heal','Disintegrate','Sunbeam'],
  ['Finger of Death','Fire Storm'],
  ['Sunburst'],
  ['Meteor Swarm'],
];
function scroll(rank,entry){
  const name=entry.replace('*',''),level=rank===0?'cantrip':'level '+rank;
  return {name:'Spell Scroll of '+name,reference:'dmg|spell scroll of '+name.toLowerCase(),magic:true,
    scroll:{name,rank,reference:'phb|'+name.toLowerCase(),timing:entry.endsWith('*')?'bonus':'action',...scrollCastingStats(rank)},
    detail:'One use · '+level};
}
const scrolls=(rank,weight)=>({weight,pick:pick=>scroll(rank,pick(SCROLL_SPELLS[rank]))});

export const WEAPONS=['Longsword','Shortsword','Dagger','Rapier','Mace','Warhammer','Greatsword','Greataxe','Longbow','Shortbow','Light Crossbow','Quarterstaff'];
export const ARMOR=['Leather Armor','Studded Leather Armor','Chain Shirt','Scale Mail','Breastplate','Half Plate','Chain Mail','Splint Armor','Plate Armor'];
const enchanted=(bonus,base)=>({name:'+'+bonus+' '+base,reference:'dmg|+'+bonus+' '+base.toLowerCase(),magic:true});
// Gear someone in the party already uses comes up far more often than gear nobody would.
const used=(list,names)=>list.filter(base=>names.some(name=>name.toLowerCase().includes(base.toLowerCase().replace(/ armor$/,''))));
const gear=(bonus,kind,weight)=>({weight,pick:(pick,random,party)=>{
  const list=kind==='weapon'?WEAPONS:ARMOR,theirs=used(list,party[kind]);
  return enchanted(bonus,pick(theirs.length&&random()<.7?theirs:list));
}});
const fixed=(name,weight,extra)=>({weight,item:{name,reference:'dmg|'+name.toLowerCase(),magic:true,...extra}});

// The named things, one of each rarity's worth in that tier's keepers.
const found=rarity=>Object.entries(foundCatalog).filter(([,item])=>item.rarity===rarity).map(([id,item])=>
  ({weight:1,item:{...item,wondrous:id,reference:'wayfarer|'+item.name.toLowerCase(),unidentified:false}}));

// The library finds (magic-findable.mjs) share one place in each tier's table, so they do not crowd out plain +N gear.
const library=(rarity,potions,weight)=>{
  const list=findableItems.filter(record=>record.rarity===rarity && (record.category==='potion')===potions);
  return !list.length ? [] : [{weight,pick:(pick,random,party)=>{
    const record=pick(list);
    if(!record.bases) return itemFromRecord(record);
    const kind=record.category==='weapon' ? 'weapon' : 'armor';
    const theirs=used(record.bases,party[kind]);
    return itemFromRecord(record,pick(theirs.length&&random()<.7 ? theirs : record.bases));
  }}];
};

const jewel=(name,value)=>({weight:2,item:{name,valueCp:gp(value)}});
const supplies=level=>[
  level<5?jewel('Moss Agate',10):level<11?jewel('Bloodstone',50):jewel('Amethyst',100),
  {weight:2,item:{name:'Familiar components',valueCp:gp(10),weight:1}},
  {weight:1,item:{name:"Thieves' Tools",reference:"phb|thieves' tools",weight:1}},
  // Dear enough to sell that they wait for the levels whose spells burn them.
  ...(level<5?[]:[{weight:2,item:{name:'Diamond Dust',valueCp:gp(100)}},{weight:2,item:{name:'Diamond',valueCp:gp(300)}}]),
];
const TABLE={
  common:{once:[potion('Potion of Healing','2d4+2',5),scrolls(0,1),scrolls(1,4),flask("Alchemist's Fire (flask)",2),flask('Acid (vial)',2),flask('Holy Water (flask)',1)]},
  uncommon:{once:[potion('Potion of Greater Healing','4d4+4',5),scrolls(2,3),scrolls(3,2),...library('uncommon',true,3)],
    keep:[gear(1,'weapon',5),fixed('+1 Shield',2),fixed('Cloak of Protection',2,{attunement:true,bonuses:{ac:1,saves:1}}),...found('uncommon'),...library('uncommon',false,6)]},
  rare:{once:[potion('Potion of Superior Healing','8d4+8',4),scrolls(4,3),scrolls(5,2),...library('rare',true,3)],
    keep:[gear(2,'weapon',3),gear(1,'armor',3),fixed('+2 Shield',1),fixed('Ring of Protection',2,{attunement:true,bonuses:{ac:1,saves:1}}),...found('rare'),...library('rare',false,5)]},
  veryRare:{once:[potion('Potion of Supreme Healing','10d4+20',3),scrolls(6,3),scrolls(7,2),scrolls(8,1),...library('veryRare',true,2)],
    keep:[gear(3,'weapon',2),gear(2,'armor',2),fixed('+3 Shield',1),...found('veryRare'),...library('veryRare',false,4)]},
  legendary:{once:[scrolls(9,1)],keep:[gear(3,'armor',1),...found('legendary'),...library('legendary',false,3)]},
};

/** A small seeded stream, so a floor's chests are the same however often they are asked for. */
export function seeded(seed){
  let state=(seed>>>0)+0x6d2b79f5;
  return ()=>{
    state=(state+0x6d2b79f5)>>>0;
    let t=Math.imul(state^state>>>15,1|state);
    t=(t+Math.imul(t^t>>>7,61|t))^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
}

/** Roll one chest. `party` is the actors going down, to lean gear toward what they carry. */
export function rollChest({level,grade='wooden',step=0,random=Math.random,party=[]}){
  const {boost}=GRADES[grade],depth=level+boost;
  const odds=chestOdds(level,{boss:grade==='lord',boost}),rolls=chestRolls({grade,step});
  const carried={
    weapon:party.flatMap(actor=>(actor.attacks??[]).map(attack=>String(attack.name??''))),
    armor:party.flatMap(actor=>(actor.items??[]).map(item=>String(item.name??''))),
  };
  const pick=list=>list[Math.floor(random()*list.length)];
  const weighted=list=>{
    let at=random()*list.reduce((sum,entry)=>sum+entry.weight,0);
    return list.find(entry=>(at-=entry.weight)<0)??list.at(-1);
  };
  // `drawn` is what each roll gave, in order, before like finds are stacked: it is what the opening shows.
  const items=[],drawn=[];
  for(let roll=0;roll<rolls;roll++){
    let at=random()*1000;
    const [rarity,label]=RARITIES.find(([id])=>(at-=odds.tiers[id])<0)??RARITIES[1];
    const table=TABLE[rarity];
    const keeper=table?.keep&&random()<odds.keep;
    const entry=weighted(rarity==='mundane'?supplies(depth):keeper?table.keep:table.once);
    const item={...(entry.item??entry.pick(pick,random,carried)),rarity:label};
    drawn.push({name:item.name,rarity:label});
    const same=!keeper&&items.find(other=>other.name===item.name);
    if(same)same.quantity++;else items.push({...item,quantity:1});
  }
  return {level,rolls,odds:{tiers:odds.tiers,permanent:odds.permanent},items,drawn};
}

export const percent=tenths=>(tenths/10).toFixed(tenths%10?1:0)+'%';
/** The chest's card: each rarity it can give, with its chance on one roll. */
export const chestChances=marker=>marker?.odds?[
  ...RARITIES.filter(([id])=>marker.odds.tiers[id]>0).map(([id,label])=>({id,label,chance:percent(marker.odds.tiers[id])})),
  {id:'permanent',label:'Gear to keep',chance:percent(marker.odds.permanent)},
  ...(marker.eggChance?[{id:'egg',label:'Pet egg, once',chance:percent(marker.eggChance*1000)}]:[]),
]:[];

/** A floor's chests as the game's treasure markers: shut, showing their chances, until somebody opens one. */
export const chestMarkers=(floor,party=[])=>floor.chests.map((chest,i)=>{
  const grade=chest.boss?'lord':chest.grade??'wooden';
  const marker={id:chest.id,type:'treasure',name:GRADES[grade].name,grade,x:chest.x,y:chest.z,...(chest.lock&&{lock:chest.lock}),
    lootInitialized:true,sealed:true,lootCurrency:rewardCoins(100*Math.round(chest.gp*GRADES[grade].coins),seeded(floor.seed*41+i)),
    ...rollChest({level:chest.level??1,grade,step:floor.step,random:seeded(floor.seed*31+i),party})};
  if(!chest.boss)return marker;
  // A lord's chest may hold an egg as well. Rolled on its own, so the rest of the chest is as it was.
  marker.eggChance=EGG_CHANCE;
  if(seeded(floor.seed*53+i)()<EGG_CHANCE){
    marker.items.push({...eggItem(),rarity:'Rare'});
    marker.drawn.push({name:eggItem().name,rarity:'Rare'});
  }
  return marker;
});
