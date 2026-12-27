// The Frozen Reach: one open floor of snow, rock and crevasse instead of a chain of rooms.
// The layout is made by dungeon-open.mjs; this says who lives there and what there is to find.
import {generateOpenFloor} from './dungeon-open.mjs';

/** Monster Manual stat blocks. `boss` is the title one bears behind the gate; `size` is L (2×2) or H (3×3). */
export const frostMonsters=[
  {name:'Kobold',cr:.125,ranged:true},{name:'Tribal Warrior',cr:.125},
  {name:'Wolf',cr:.25},{name:'Winged Kobold',cr:.25,ranged:true},{name:'Skeleton',cr:.25,ranged:true},{name:'Zombie',cr:.25},
  {name:'Ice Mephit',cr:.5},
  {name:'Dire Wolf',cr:1,size:'L',boss:'Greyfang'},{name:'Specter',cr:1},
  {name:'Berserker',cr:2,boss:'Jarl Hakka the Unthawed'},{name:'Polar Bear',cr:2,size:'L',boss:'Old Snow'},{name:'Saber-Toothed Tiger',cr:2,size:'L'},
  {name:'Yeti',cr:3,size:'L',boss:'Frostbeard'},{name:'Winter Wolf',cr:3,size:'L',boss:'Hoarfang'},
  {name:'Wight',cr:3,ranged:true,boss:'The Rime Knight'},{name:'Werewolf',cr:3,boss:'The Pale Hunter'},
  {name:'Young Remorhaz',cr:5,size:'L',boss:'The Thaw Below'},
  {name:'Mammoth',cr:6,size:'H',boss:'The Elder Tusk'},
  {name:'Frost Giant',cr:8,size:'H',boss:'Thrym’s Last Heir',lordOnly:true},
  {name:'Abominable Yeti',cr:9,size:'H',boss:'The White Hunger',lordOnly:true},
  {name:'Ogre',cr:2,size:'L',boss:'The Toll Taker'},{name:'Troll',cr:5,size:'L',boss:'The Ice Bridge Troll'},
  {name:'Young White Dragon',cr:6,size:'L',boss:'The Rime Wyrm',lordOnly:true},
];
/** What sleeps on the drift hoard: the first whose floor is at most `upTo` levels deep. */
export const frostSleepers=[
  {name:'Dire Wolf',cr:1,size:'L',nickname:'The Dreaming Wolf',upTo:2},
  {name:'Saber-Toothed Tiger',cr:2,size:'L',nickname:'The Sleeping Cat',upTo:4},
  {name:'Young Remorhaz',cr:5,size:'L',nickname:'The Coiled Heat'},
];

const beasts=['Wolf','Dire Wolf','Polar Bear','Saber-Toothed Tiger','Yeti','Winter Wolf','Werewolf','Mammoth','Troll'];
const raiders=['Tribal Warrior','Kobold','Winged Kobold','Berserker','Wolf','Ogre'];
const dead=['Skeleton','Zombie','Specter','Wight'];
const cold=['Ice Mephit','Kobold','Winged Kobold','Winter Wolf'];

/**
 * The things worth finding. A floor holds five of these six and any three open the gate.
 * `band` is who guards it, `lead` what the scout knows, `won` what is said when its shard is taken.
 */
export const frostEvents=[
  {type:'den',name:'The Yeti’s Larder',band:beasts,fight:'elite',
    text:'Tracks as wide as shields lead to a hollow stacked with frozen meat. Something has been collecting.',
    lead:'Something big has been dragging kills off to its larder. It swallowed a shard along with my mule.',
    scene:'They are squabbling over a frozen carcass, breath smoking.',won:'Among the bones, a shard of blue ice hums in your hand.'},
  {type:'caravan',name:'The Lost Caravan',band:raiders,fight:'fight',
    text:'Broken sledges lie half buried. Someone is still alive among them, and not alone.',
    lead:'Raiders took the caravan I was guiding. The quartermaster had a shard sewn into her coat.',
    scene:'Raiders are picking through the sledges while their prisoner shivers in a cage.',won:'The survivor presses a shard of blue ice into your hand.'},
  {type:'beacons',name:'The Three Signal Fires',band:dead,fight:'fight',
    text:'Three cold iron braziers ring a circle of old stones. Frost lies thick in the bowls.',
    lead:'The old wardens kept three signal fires. Light all three and, the story goes, the ice gives back what it took.',
    scene:'The frozen dead stand watch round fires that went out long ago.',won:'As the third flame catches, the ice at the centre splits and yields a shard.'},
  {type:'watch',name:'The Raiders’ Camp',fight:'puzzle',
    text:'A fire burned low, bedrolls, an empty keg, and a strongbox in the middle of it all. Somebody is snoring.',
    lead:'The raiders lifted a shard and locked it in their strongbox. They drink themselves to sleep, I hear.',
    won:'Under the lid, wrapped in sacking, a shard of blue ice hums in your hand.'},
  {type:'colossus',name:'The Frozen Warden',
    text:'A warden twice your height stands sealed in clear ice, a shard of blue light clutched to its chest.',
    lead:'One warden never left his post. He is still holding his shard, ice and all.',
    won:'The ice falls away. The warden’s shard is yours.'},
  {type:'hoard',name:'The Sleeper Under Snow',
    text:'Something large sleeps curled round a heap of frozen offerings. Its breath melts the snow in a slow ring.',
    lead:'A beast sleeps on an old offering pile with a shard in it. Do not wake it unless you mean to.',
    won:'You have the shard. Its cold bites through your glove.'},
];

/**
 * What waits between those places. A floor uses all of them once, shuffled, though never an ambush first.
 * `band` is who does the ambushing; `left` is said when the party walks away instead of answering.
 */
export const frostRoad=[
  {kind:'ambush',name:'Ambush on the trail',band:beasts,text:'The snow ahead stands up and growls. Something has been keeping pace with you.'},
  {kind:'ambush',name:'Ambush from the drifts',band:raiders,text:'Shapes burst out of the drifts on either side. They were waiting for the next fool along this trail.'},
  {kind:'tracks',name:'Fresh tracks',band:dead,text:'A line of dragging footprints crosses your path, too fresh for the wind to have filled. Whatever made them is close.',
    left:'The tracks and whatever made them are behind you now.'},
  {kind:'blizzard',name:'The wind rises',text:'The far wall of the cavern vanishes in white, and the white is coming this way.'},
  {kind:'stranger',name:'A stranded traveller',text:'Someone sits hunched in the lee of a rock, frost in their beard, too cold to stand but not too cold to wave.',
    left:'You leave the traveller to the cold.'},
  {kind:'sledge',name:'A buried sledge',text:'The curve of a sledge runner sticks out of a drift. Nobody has come back for it.',
    left:'The sledge stays where the snow put it.'},
];

/**
 * The places to shelter in that hold no shard: each floor has as many as there is room for, of these.
 * Furniture is [kind, squares away from the door, squares north or south, extra]; `loot` is where the chest is.
 */
export const frostShelters=[
  {type:'cabin',name:'A Hunter’s Cabin',safe:true,loot:[2,1],
    text:'Somebody banked the fire before they left. Pelts, a bunk, and a door that shuts the wind out.',
    furniture:[['hearth',0,-2,{lit:true}],['bunk',2,-2],['table',1,1],['stool',0,1],['firewood',-2,-2]]},
  {type:'cabin',name:'The Silent Homestead',loot:[2,1],band:['Zombie','Skeleton','Specter'],
    text:'Frost has grown across the inside of everything. The table is still laid.',
    scene:'The family sits where the cold found them, and turn their heads together.',
    furniture:[['table',0,0],['bunk',2,-2],['barrel',-2,1],['stool',1,0],['bones',1,1]]},
  {type:'grotto',cave:true,name:'An Ice Grotto',text:'The wind stops at the mouth. Blue light comes off the walls, and something was cached here.'},
];

export const frost={
  id:'frost',name:'The Frozen Reach',open:true,floors:1,generate:generateOpenFloor,
  // Smaller bands than the default eight: with this much ground to cross, a fight shouldn't drag.
  crowd:6,
  props:{column:'spire'},
  rooms:[],monsters:frostMonsters,sleepers:frostSleepers,road:frostRoad,
  watch:{names:['Tribal Warrior','Berserker'],line:'Raiders lie snoring round their fire. One sleeps with the strongbox key in their fist.'},
  history:'The wardens of the Reach sealed their last lord behind the Rime Gate and broke the key into shards. The cold has been looking after them ever since.',
  landmark:{kind:'spire',line:'Across the snow a spire of black ice catches the light. The Rime Gate stands beneath it.'},
};
