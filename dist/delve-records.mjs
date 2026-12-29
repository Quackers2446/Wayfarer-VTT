// What the Driftwood remembers of each party's delves, what that opens, and the prize a hero takes from a
// boss's hoard the first time they see that place cleared. Kept in the tavern room's story.
import {CROWN_NEEDS,FINALES,bossNamed,bossesOf} from './delve-finale-data.mjs';
import {DIFFICULTIES} from './dungeon-generator.mjs';
import {SITES} from './delve-sites.mjs';
import {classGifts,createGift,wondrousCatalog} from './wondrous-items.mjs';
import {grantInventoryItem} from './world-interactions.mjs';
import {attunedGear,ATTUNEMENT_LIMIT} from './magic-inventory.mjs';
import {actorPartyId,isPlayerCharacter} from './parties.mjs';

export const PLACE_IDS=['keep','underdark','forge','frost','crystal','hold','crown'];
export const delveRecords=(battle,partyId)=>battle.story?.delveRecords?.[partyId]??null;
export const clearsOf=(battle,partyId,place)=>delveRecords(battle,partyId)?.places?.[place]?.clears??0;

/** Whether this party may set out for this place. Only the Hollow Crown is ever sealed. */
export const delveUnlocked=(battle,partyId,place)=>place!=='crown'||CROWN_NEEDS.every(id=>clearsOf(battle,partyId,id)>0);
export const difficultyName=step=>DIFFICULTIES.find(entry=>entry.step===step)?.name??'Matched';

/** Every place any party at this tavern has cleared: what hangs on the wall. */
export function trophiesOf(battle){
  const all=Object.values(battle.story?.delveRecords??{});
  return PLACE_IDS.filter(place=>all.some(records=>records.places?.[place]?.clears>0));
}

/** Whose head hangs for each cleared place: the boss most recently beaten there. */
export function trophyHeads(battle){
  const all=Object.values(battle.story?.delveRecords??{});
  return Object.fromEntries(trophiesOf(battle).map(place=>[place,
    all.map(records=>records.places?.[place]?.trophy).find(Boolean)??bossesOf(place)[0]?.id??FINALES[place]?.trophy??'winter']));
}

/**
 * Write a finished delve into the tavern's memory, once. Also marks on the result what it changed: who has
 * a prize to take, and whether the last delve has just opened.
 */
export function recordDelve(battle,partyId,result){
  const story=battle.story??={};
  const records=(story.delveRecords??={})[partyId]??={places:{},lords:{},pending:{},claimed:{},seen:[]};
  if(records.seen.includes(result.id))return records;
  records.seen=[...records.seen,result.id].slice(-12);
  if(result.site&&result.status==='cleared'){
    const sites=records.sites??={};
    sites[result.site]=(sites[result.site]??0)+1;
  }
  // A one-floor delve out in the country is not a clearing of the place it takes its look from.
  if(SITES[result.site]?.side){
    for(const lord of result.lords??[])records.lords[lord.name]=(records.lords[lord.name]??0)+1;
    return records;
  }
  const sealed=!delveUnlocked(battle,partyId,'crown');
  const place=records.places[result.theme]??={runs:0,clears:0,best:null,deepest:0};
  place.runs++;
  place.deepest=Math.max(place.deepest,result.depth??1);
  for(const lord of result.lords??[])records.lords[lord.name]=(records.lords[lord.name]??0)+1;
  if(result.status!=='cleared')return records;
  place.clears++;
  const slain=bossNamed((result.lords??[]).find(lord=>lord.finale)?.name);
  if(slain)place.trophy=slain.id;
  place.best=Math.max(place.best??-9,result.step??0);
  if(sealed&&delveUnlocked(battle,partyId,'crown'))result.opened='crown';
  for(const member of result.members??[]){
    if(records.claimed[member.id]?.includes(result.theme))continue;
    const waiting=records.pending[member.id]??=[];
    if(!waiting.some(entry=>entry.place===result.theme))waiting.push({place:result.theme,result:result.id,level:member.level??1});
    member.prize=true;
  }
  return records;
}

/** Prizes waiting for this character, oldest first. */
export const pendingPrizes=(battle,partyId,actorId)=>delveRecords(battle,partyId)?.pending?.[actorId]??[];

const HOARDS={
  keep:{weapon:'Gravebreaker',guard:['The Founder’s Mantle','A grey cloak that has outlasted every lord of the Keep.'],
    wonder:['amulet-of-health','The Count’s Heartstone']},
  underdark:{weapon:'Deepfang',guard:['Ring of the Pale Weaver','Spun silver, warm as a living thing.'],
    wonder:['cloak-of-displacement','Shroud of the Deep']},
  forge:{weapon:'Emberbrand',guard:['Dragonscale Ward','A ring cut from one of Old Smoulder’s own scales.'],
    wonder:['boots-of-speed','Cinderstep Boots']},
  frost:{weapon:'Rimebite',guard:['The Winter Coat','A white cloak that the wind cannot find.'],
    wonder:['mantle-of-spell-resistance','Rimeheart Mantle']},
  crystal:{weapon:'Prismedge',guard:['The Prism Ward','A ring of clear crystal that throws colour on whatever is near.'],
    wonder:['bracers-of-defense','Bracers of the Singing Stone']},
  hold:{weapon:'Holdbreaker',guard:['The Warlord’s Signet','A heavy iron ring with a red hand on it, taken off whoever was in charge.'],
    wonder:['belt-of-hill-giant-strength','Gorrak’s War Belt']},
  crown:{weapon:'Last Light',guard:['Ring of the Broken Crown','One third of the Hollow Crown, bent to fit a finger.'],wonder:null},
};
const CASTERS=['Wizard','Sorcerer','Warlock','Druid'];
// Every ordinary weapon by name. Kept here so the offer reads the same before and after the rules have loaded.
const ARMS=['Greatsword','Greataxe','Greatclub','Glaive','Halberd','Pike','Maul','Lance','Longsword','Shortsword','Scimitar','Rapier',
  'Battleaxe','Handaxe','Warhammer','War Pick','Light Hammer','Morningstar','Flail','Whip','Trident','Mace','Club','Quarterstaff',
  'Spear','Javelin','Dagger','Sickle','Longbow','Shortbow','Heavy Crossbow','Light Crossbow','Hand Crossbow','Sling','Dart'];

/** The weapon this character actually fights with, so a prize blade is one they will use. */
export function favouredWeapon(actor){
  const held=actor.items?.find(item=>item.instanceId&&item.instanceId===actor.loadout?.mainHand);
  // With nothing in hand, what they swing comes before what they shoot.
  const attacks=[...(actor.attacks??[])].sort((a,b)=>Boolean(a.normalRange)-Boolean(b.normalRange));
  for(const entry of [held,...attacks]){
    const name=String(entry?.baseWeapon??entry?.name??'').toLowerCase();
    const found=name&&ARMS.find(weapon=>new RegExp('\\b'+weapon.toLowerCase()+'s?\\b').test(name));
    if(found)return found;
  }
  const classes=Object.keys(actor.classRules?.levels??{});
  return classes.some(name=>CASTERS.includes(name))?'Quarterstaff':classes.includes('Rogue')?'Shortsword':'Longsword';
}

/** The three things on the table for one waiting prize. The same every time it is asked. */
export function prizeOptions(actor,pending){
  const hoard=HOARDS[pending.place]??HOARDS.keep,base=favouredWeapon(actor);
  const plus=pending.place==='crown'||pending.level>=9?2:1;
  const id=index=>'prize-'+pending.result+'-'+actor.id+'-'+index;
  const weapon={name:hoard.weapon,reference:'wayfarer|'+hoard.weapon.toLowerCase(),instanceId:id(0),quantity:1,magic:true,unidentified:false,
    kind:'weapon',weapon:true,baseWeapon:base,enhancement:plus,description:'A +'+plus+' '+base.toLowerCase()+' out of the hoard.'};
  const [guardName,guardText]=hoard.guard;
  const guard={name:guardName,reference:'wayfarer|'+guardName.toLowerCase(),instanceId:id(1),quantity:1,magic:true,unidentified:false,attunement:true,
    type:'RG',bonuses:{ac:1,saves:1},description:guardText+' +1 to AC and saving throws.'};
  // The crown's third prize is the rare thing made for this hero's calling.
  const [gift,title]=hoard.wonder??[classGifts(actor)[0],null];
  const wonder={...createGift(gift,id(2)),...(title&&{name:title}),reference:'wayfarer|'+(title??wondrousCatalog[gift].name).toLowerCase()};
  return [weapon,guard,wonder];
}

/** Take one. It is attuned on the spot when there is room, and goes to hand if it replaces the same weapon. */
export function choosePrize(battle,partyId,actorId,place,index){
  const records=delveRecords(battle,partyId),waiting=records?.pending?.[actorId];
  const pending=waiting?.find(entry=>entry.place===place);
  const actor=battle.actors.find(entry=>entry.id===actorId&&isPlayerCharacter(entry)&&actorPartyId(entry)===partyId);
  if(!pending||!actor)throw Error('That prize has already been taken.');
  const item=prizeOptions(actor,pending)[index];
  if(!item)throw Error('Choose one of the three.');
  let worn=false,held=false;
  if(item.attunement&&attunedGear(actor).length<ATTUNEMENT_LIMIT){
    item.attunedBy=actor.id;item.equippedBy=actor.id;worn=true;
  }
  const main=actor.items?.find(entry=>entry.instanceId&&entry.instanceId===actor.loadout?.mainHand);
  grantInventoryItem(actor,item);
  if(item.weapon&&main&&favouredWeapon(actor)===item.baseWeapon){actor.loadout.mainHand=item.instanceId;held=true;}
  actor.rewardsRevision=(actor.rewardsRevision??0)+1;
  records.pending[actorId]=waiting.filter(entry=>entry!==pending);
  if(!records.pending[actorId].length)delete records.pending[actorId];
  (records.claimed[actorId]??=[]).push(place);
  return {item,worn,held};
}

export const placeName=place=>FINALES[place]?.place??'the delve';
