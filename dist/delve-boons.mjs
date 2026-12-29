// What a hero finds on the way down: on each floor below the first, one of three boons. They are the run's
// own and are taken back when it ends.
import {addCondition,log} from './combat.mjs';
import {syncStatusHp} from './conditions.mjs';
import {seeded} from './delve-loot.mjs';
import {isPlayerCharacter} from './parties.mjs';

const FOREVER=31536000;
const WARDS={keep:'necrotic',underdark:'poison',forge:'fire',frost:'cold',crystal:'radiant'};

export const BOONS={
  stew:{name:'Roseanne’s Stew',icon:'🍲',text:actor=>'+'+stewed(actor)+' maximum hit points.',
    effect:actor=>({mods:{maxHpBonus:stewed(actor)}})},
  edge:{name:'Whetted Edge',icon:'⚔',text:()=>'+1 to your attack rolls.',effect:()=>({rollModifiers:{attack:'1'}})},
  aegis:{name:'Warding Knot',icon:'🛡',text:()=>'+1 AC and +1 to saving throws.',effect:()=>({mods:{acBonus:1},rollModifiers:{save:'1'}})},
  boots:{name:'Light Feet',icon:'👣',text:()=>'+10 feet of speed.',effect:()=>({mods:{speedBonus:10}})},
  ward:{name:'Old Ward',icon:'✦',text:(actor,place)=>'Resistance to '+WARDS[place]+' damage, which this floor is full of.',
    effect:(actor,place)=>({mods:{resist:[WARDS[place]]}})},
  breath:{name:'A Quiet Moment',icon:'☾',text:()=>'Heal to full and get your spell slots back.',restore:true},
  flasks:{name:'Cellar Stock',icon:'🧪',text:()=>'Two Potions of Healing for this run.',flasks:2},
};
const stewed=actor=>4+2*(Number(actor.level)||1);
/** The place a floor is drawn from, which on the last delve changes as you go down. */
const placeOf=map=>map.pixel?.theme??'keep';

/** The three put in front of this hero on this floor, the same whoever asks. */
export function boonOffers(map,actor){
  let hash=2166136261;
  for(const letter of String(map.key)+'|'+actor.id)hash=Math.imul(hash^letter.charCodeAt(0),16777619);
  const random=seeded(hash>>>0),pool=Object.keys(BOONS);
  return Array.from({length:3},()=>pool.splice(Math.floor(random()*pool.length),1)[0]).map(id=>({
    id,name:BOONS[id].name,icon:BOONS[id].icon,text:BOONS[id].text(actor,placeOf(map))}));
}

/** Whether this hero has a boon waiting here. */
export function boonPending(battle,map,actor){
  return map?.module==='Delve'&&(map.delveDepth??1)>1&&isPlayerCharacter(actor)&&!actor.dead&&actor.hp>0&&
    !battle.story?.delveRun?.result&&!actor.delveBoons?.some(boon=>boon.floor===map.key);
}

export function takeBoon(battle,map,actor,id){
  if(!boonPending(battle,map,actor))throw Error('There is no boon waiting for '+actor.name+' here.');
  if(!boonOffers(map,actor).some(offer=>offer.id===id))throw Error('That boon is not on offer.');
  const boon=BOONS[id],depth=map.delveDepth;
  if(boon.effect)addCondition(battle,actor,boon.name+(actor.conditions?.some(entry=>entry.name===boon.name)?' '+depth:''),FOREVER,
    {boon:true,...boon.effect(actor,placeOf(map))},actor.name+' takes '+boon.name+'.');
  if(boon.restore){
    actor.hp=actor.maxHp;
    for(const pool of Object.values(actor.slots??{}))if(pool.maximum>0)pool.current=pool.maximum;
    log(battle,actor.name+' takes a quiet moment, and stands up whole.');
  }
  if(boon.flasks){
    (actor.items??=[]).push({name:'Potion of Healing',reference:'dmg|potion of healing',instanceId:'boon-'+map.key+'-'+actor.id,
      magic:true,formula:'2d4+2',quantity:boon.flasks,delveBoon:true});
    (actor.potions??=[]).push({name:'Potion of Healing',formula:'2d4+2',quantity:boon.flasks,delveBoon:true});
    log(battle,actor.name+' finds two potions laid by on the stair.');
  }
  (actor.delveBoons??=[]).push({floor:map.key,id});
  actor.rewardsRevision=(actor.rewardsRevision??0)+1;
}

/** Take the run's boons back off a hero. */
export function endBoons(actor){
  if(actor.conditions?.some(entry=>entry.boon)){
    actor.conditions=actor.conditions.filter(entry=>!entry.boon);
    syncStatusHp(actor);
  }
  if(actor.items?.some(item=>item.delveBoon))actor.items=actor.items.filter(item=>!item.delveBoon);
  if(actor.potions?.some(potion=>potion.delveBoon))actor.potions=actor.potions.filter(potion=>!potion.delveBoon);
  delete actor.delveBoons;
}
