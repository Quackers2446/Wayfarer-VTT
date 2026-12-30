// Every creature that can be put on a map, for the dungeon builder and the DM's sidebar alike.
import {creatureSize} from './actor-space.mjs';
import {monsterStats} from './delve.mjs';
import {DM_CREATURES} from './dm-creatures.mjs';
import {listHomebrew} from './homebrew-store.mjs?v=species-library';
import {hasArchive} from './rules-library.mjs';

export const SIZE_NAMES={T:'Tiny',S:'Small',M:'Medium',L:'Large',H:'Huge',G:'Gargantuan'};
export const CR_BANDS=[['','Any challenge'],['0-1','CR 0–1'],['2-4','CR 2–4'],['5-10','CR 5–10'],['11-40','CR 11 and up']];
/** Offered before anything has been typed. */
const COMMON=['Goblin','Kobold','Bandit','Skeleton','Zombie','Orc','Wolf','Giant Rat','Giant Spider','Hobgoblin','Bugbear','Cultist',
  'Ghoul','Ogre','Owlbear','Mimic','Gelatinous Cube','Troll','Minotaur','Wight','Young Green Dragon','Lich','Beholder','Adult Red Dragon'];

let loaded=null,archived=false;
/** [{name, size, cr, own, dm}], by name. `name` is what the game places it by: the book is added for any but the Monster Manual. */
export function loadCreatureList(){
  if(loaded && archived===hasArchive())return loaded;
  archived=hasArchive();
  return loaded=(async()=>{
    const stats=await monsterStats(),list=new Map();
    const add=(label,size,cr,own)=>list.set(label.toLowerCase(),{name:label,size:String(size??'M')[0],cr,own});
    if(archived){
      const response=await fetch(new URL('./monster-search.json',import.meta.url));
      if(!response.ok)throw new Error('The creature list could not be read.');
      for(const {name,source,cr} of await response.json())add(source==='MM'?name:name+' ('+source+')',creatureSize({name,source}),cr,false);
    }
    for(const data of Object.values(stats))add(data.source==='MM'?data.name:data.name+' ('+data.source+')',
      Array.isArray(data.size)?data.size[0]:data.size,typeof data.cr==='object'?data.cr?.cr:data.cr,true);
    // The DM's own creatures go by their names alone, and are offered first.
    for(const data of DM_CREATURES){add(data.name,data.size[0],data.cr,true);list.get(data.name.toLowerCase()).dm=true;}
    for(const entry of listHomebrew('monsters'))add(entry.name+' (homebrew)',creatureSize({size:entry.size}),entry.cr,true);
    return [...list.values()].sort((a,b)=>a.name.localeCompare(b.name));
  })().catch(error=>{loaded=null;throw error;});
}

/** "1/4" is a quarter. */
export const challenge=cr=>{const [top,bottom]=String(cr??'').split('/').map(Number);return bottom?top/bottom:String(cr??'')===''?NaN:top;};

/** What to show for a search. `first` names creatures to put at the head when nothing is being looked for. */
export function searchCreatures(list,{text='',cr='',first=[]}={},limit=60){
  const typed=text.trim().toLowerCase();
  const [low,high]=cr?cr.split('-').map(Number):[];
  const banded=entry=>!cr||challenge(entry.cr)>=(low?low:0)&&challenge(entry.cr)<(high+1);
  if(!typed&&!cr){
    const by=new Map(list.map(entry=>[entry.name,entry]));
    const head=[...first,...list.filter(entry=>entry.dm).map(entry=>entry.name),...COMMON].map(name=>by.get(name)).filter(Boolean);
    return [...new Set([...head,...list.filter(entry=>entry.own)])].slice(0,limit);
  }
  const hits=list.filter(entry=>banded(entry)&&entry.name.toLowerCase().includes(typed));
  const starts=entry=>entry.name.toLowerCase().startsWith(typed);
  const sorted=typed?[...hits.filter(starts),...hits.filter(entry=>!starts(entry))]:
    hits.sort((a,b)=>Number(b.own)-Number(a.own)||challenge(a.cr)-challenge(b.cr)||a.name.localeCompare(b.name));
  return sorted.slice(0,limit);
}

export const describeCreature=entry=>[SIZE_NAMES[entry.size],entry.cr!=null&&'CR '+entry.cr].filter(Boolean).join(' · ');
