// The open country is made of areas, each its own map: Glasswater Vale with Bellwater in it, the Count's
// country to the east, and the regions beyond (region-*.mjs). Whatever walking, villagers, camps, chests and signposts need to know about an area is
// gathered here, so the rules for them are written once.
import {VALE,VALE_ID,valeMap,valeFloor,boardFloor,valeTerrain,walkable,waterAt,FOLK,TOWNSFOLK,WAYPOSTS,CAMPS,CHESTS,FIRES,FORAGE,WILDLIFE,VALE_FINDS,
  ARRIVAL,EAST_ARRIVAL,EAST_EXIT,EAST_POST,CAVE_ARRIVAL,CAVE_EXIT,CAVE_POST} from './wilds-map.mjs';
import {REGIONS,SITES,siteCleared,isWild,wildLootBlock} from './delve-sites.mjs';
import {ypHubMaps} from './encounters.mjs';
import {MARCH,MARCH_ID,MARCH_ARRIVAL,MARCH_EXIT,MARCH_CAMPS,MARCH_CHESTS,MARCH_FIRES,MARCH_FOLK,MARCH_FINDS,MARCH_FORAGE,MARCH_POSTS,MARCH_SAFE,
  MARCH_WILDLIFE,FORGE_ARRIVAL,FORGE_EXIT,marchBoard,marchFloor,marchMap,marchTerrain,marchWalkable,marchWaterAt} from './march-map.mjs';

const vale={
  key:VALE,world:VALE_ID,title:'Glasswater Vale',journal:'Glasswater Vale',map:valeMap,floor:valeFloor,board:boardFloor,
  terrain:valeTerrain,walkable,waterAt,folk:FOLK,townsfolk:TOWNSFOLK,camps:CAMPS,chests:CHESTS,fires:FIRES,forage:FORAGE,wildlife:WILDLIFE,finds:VALE_FINDS,
  posts:[...WAYPOSTS,EAST_POST,CAVE_POST],arrival:ARRIVAL,
  /** Home ground, on the map from the start: the city. */
  known:[{x:133,z:110,r:48}],
  /** Where nothing comes looking for trouble. */
  safe:[{x:71,z:56,r:12},{x:42,z:46,r:11},{x:17,z:47,r:9},{x:66,z:48,r:7},
    // The whole of the city, and the roofs of the farms.
    {x:133,z:110,r:48},{x:163,z:50,r:12},
    // Thistledown and its fields. The road down to it is not safe.
    {x:128,z:221,r:24}],
  trail:'vale:trail:',reserve:['Wolf','Wolf','Boar','Boar','Bandit','Bandit'],
  rescue:{spots:[[40,48],[41,48],[38,47],[40,49],[41,49],[38,49],[42,48],[37,48]],
    text:'Old Perrin finds you face down in the grass and drags you, one by one, back to his fire.',status:'You wake by Perrin’s fire.'},
  exits:[{action:'walk-march',name:'the east road',label:'East, toward the Count’s Keep',square:EAST_EXIT,to:MARCH,landing:MARCH_ARRIVAL,
    status:'You take the east road, hedges closing in on either side.'},
    {action:'walk-caves',name:'the cave mouth',label:'Down, into the Deep Ways',square:CAVE_EXIT,to:'the-deep-ways',landing:{x:106,y:14},
      needs:['castle'],shut:'Fallen rock chokes the cave a few paces in. Something under the Keep still has its hand on these hills.',
      status:'You duck under the rock and the daylight falls behind you.'}],
};
const march={
  key:MARCH,world:MARCH_ID,title:'The Count’s Country',journal:'the Count’s country',map:marchMap,floor:marchFloor,board:marchBoard,
  terrain:marchTerrain,walkable:marchWalkable,waterAt:marchWaterAt,folk:MARCH_FOLK,townsfolk:MARCH_FOLK,camps:MARCH_CAMPS,chests:MARCH_CHESTS,
  fires:MARCH_FIRES,forage:MARCH_FORAGE,finds:MARCH_FINDS,wildlife:MARCH_WILDLIFE,posts:MARCH_POSTS,arrival:MARCH_ARRIVAL,safe:MARCH_SAFE,
  trail:'march:trail:',reserve:['Wolf','Wolf','Skeleton','Skeleton','Bandit','Bandit'],
  quiet:['A shutter bangs somewhere with no house near it.','Rooks lift off a field all at once and settle again.','The hedges are full of small eyes and no song.',
    'A milk churn stands at a gate, waiting for somebody.','Far off, one tall window is lit, though it is nowhere near dark.'],
  rescue:{spots:[[48,74],[49,74],[51,74],[52,74],[48,75],[49,75],[51,75],[52,75]],
    text:'Old Gil comes out with a lantern and a handcart and brings you, one by one, to the fire in Cresswell.',status:'You wake by the fire in Cresswell.'},
  exits:[{action:'walk-bellwater',name:'the road to Bellwater',label:'West, back to Bellwater',square:MARCH_EXIT,to:VALE,landing:EAST_ARRIVAL,
    status:'You walk back west until the hedges open on Eastwood.'},
    {action:'walk-ash',name:'the forge road',label:'North-east, to the Ashlands',square:FORGE_EXIT,to:'the-ashlands',landing:{x:64,y:97},
      needs:['castle'],shut:'The road north is watched from the tall window. Nobody gets past while the Count is at home.',
      status:'You leave the hedges behind. The grass goes grey, then black.'}],
};

export const AREAS=[vale,march,...REGIONS];
/** The area a map (or a map's key) is, or null indoors and underground. */
export const areaOf=map=>AREAS.find(area=>area.key===(map?.key??map))??null;
export {isWild,wildLootBlock};
/** The area a hero is standing in; a hero with no floor of their own is on `map`. */
export const areaOfActor=(actor,map)=>areaOf(actor?.sceneKey??map?.key);
export const ALL_CAMPS=AREAS.flatMap(area=>area.camps);
export const ALL_POSTS=AREAS.flatMap(area=>area.posts.map(post=>({...post,area})));
// The country's maps are among the tavern's. They are added from here so that the list alone does not build them.
ypHubMaps.push(...AREAS.map(area=>area.map));

/** Why a road out of an area cannot be taken yet, or '' when it can: the region before has to be beaten. */
export const roadShut=(battle,exit)=>(exit.needs??[]).every(id=>!SITES[id]||siteCleared(battle,id))?'':exit.shut;
