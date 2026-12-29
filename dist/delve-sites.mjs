// Delves that are entered where they are, out in the country, not picked off the board at the Driftwood. A side
// delve is one floor and leaves the region something lasting; the story delve is the region's own delve, and
// beating its boss changes the country round it. Data only.
import {VALE,MARCH,MARCH_SITES} from './area-keys.mjs';
import {deeps} from './region-deeps.mjs';
import {underdarkArea} from './region-underdark.mjs';
import {ashlands} from './region-forge.mjs';
import {holdLands} from './region-hold.mjs';
import {frozenReach} from './region-frost.mjs';
import {blackTarn} from './region-crown.mjs';

/** The regions beyond the Count's country keep their own ways down (region-*.mjs). */
export const REGIONS=[deeps,underdarkArea,ashlands,holdLands,frozenReach,blackTarn];
const MARCH_DELVES={
  crypt:{name:'The Chapel Crypt',theme:'keep',floors:1,side:true,area:MARCH,...MARCH_SITES.crypt,home:'Cresswell',
    // What clearing it leaves behind for the Keep.
    boon:{for:'castle',temp:true,fewer:1,line:'The chapel’s blessing goes down with you: temporary hit points for everyone.'},
    card:'Steps go down under the burnt altar, and the earth on them is fresh. One floor.',
    promise:'Clear it: the chapel’s blessing goes with you into the Keep, and one of the Count’s coffins burns.',
    done:'The dead lie quiet now. Whatever the Count borrowed from here, he cannot have it back.',
    enter:'Under the altar the air is wax and old earth. Something down here has been getting the dead up.'},
  cellar:{name:'The Mill Cellar',theme:'keep',floors:1,side:true,area:MARCH,...MARCH_SITES.cellar,home:'Cresswell',
    card:'A trapdoor under the dead wheel. The smith’s iron is down there, with whatever moved in. One floor.',
    promise:'Clear it: the smith in Cresswell lights the forge and opens shop.',
    done:'Dry sacks, a swept floor, and nothing breathing. The smith has had their iron back.',
    enter:'Water stands ankle deep between the old stones. Sacks of the smith’s iron are stacked past the dark.'},
  castle:{name:'The Count’s Keep',theme:'keep',floors:3,boss:'count',area:MARCH,...MARCH_SITES.castle,home:'the Keep gate',
    card:'The gate stands open the width of one person. Three floors, and the master of the house at the bottom.',
    promise:'Beat the boss: the Keep falls quiet and the country east of Bellwater changes.',
    done:'The tall window is dark. The gate still stands open, and the Keep has new tenants to clear.',
    enter:''},
};
/** Every way down that is entered where it stands. A story delve has no `side`: beating it changes the country. */
export const SITES={...MARCH_DELVES,...Object.fromEntries(REGIONS.flatMap(area=>
  Object.entries(area.sites).map(([id,site])=>[id,{enter:'',...site,area:area.key}])))};
/** What the side delves already cleared at this table do for the delve called `id`. */
export function boonFor(battle,id){
  const boons=Object.entries(SITES).filter(([other,site])=>site.boon?.for===id&&siteCleared(battle,other)).map(([,site])=>site.boon);
  if(!boons.length)return null;
  return {lines:boons.map(boon=>boon.line),...(boons.some(boon=>boon.temp)&&{temp:true}),
    fewer:boons.reduce((sum,boon)=>sum+(boon.fewer??0),0),weaken:boons.reduce((sum,boon)=>sum+(boon.weaken??0),0)};
}
/** Whether any party at this table has cleared this one. What it leaves behind belongs to the room. */
export const siteCleared=(battle,id)=>Object.values(battle.story?.delveRecords??{}).some(records=>records.sites?.[id]>0);
/** Out in the open country. */
export const isWild=map=>{const key=map?.key??map;return key===VALE||key===MARCH||REGIONS.some(area=>area.key===key);};
/** Why a chest out in the country will not open yet, or '' when it will: its keepers have to be dealt with. */
export function wildLootBlock(battle,source){
  if(!source?.camp)return '';
  const awake=battle.actors.some(actor=>actor.origin==='vale-camp-'+source.camp&&!actor.dead&&actor.hp>0&&!actor.surrendered&&!actor.escaped);
  if(!awake)return '';
  if(source.camp==='owlbear')return battle.story?.wilds?.crept?'':'Old Scratch is curled round it.';
  return 'Its owners are still about.';
}
/** Where a party must be standing to set out: at the site, or at the Driftwood for the board. */
export const gatherScene=(site,fallback)=>SITES[site]?.area??fallback;
