// The Broken Hold: a delve of the monsters everyone knows, with a few odd ones among them. Each of its three floors
// has its own tenants and borrows the rooms and look of one of the older delves. `boss` is the title one bears when
// it leads the last room, and `size` marks the ones that fill four squares.
import {keep} from './dungeon-rooms-keep.mjs';
import {forge} from './dungeon-rooms-forge.mjs';
import {underdark} from './dungeon-rooms-underdark.mjs';

/** Goblins and whatever will live with goblins. */
export const warrens={...keep,storey:'hold-warrens',name:'The Goblin Warrens',
  monsters:[
    {name:'Giant Rat',cr:.125},{name:'Kobold',cr:.125,ranged:true},{name:'Cultist',cr:.125},{name:'Stirge',cr:.125},
    {name:'Goblin',cr:.25},{name:'Wolf',cr:.25},{name:'Swarm of Rats',cr:.25},{name:'Giant Wolf Spider',cr:.25},{name:'Giant Frog',cr:.25},
    {name:'Hobgoblin',cr:.5},{name:'Worg',cr:.5,size:'L'},{name:'Gray Ooze',cr:.5},{name:'Rust Monster',cr:.5},
    {name:'Goblin Boss',cr:1,boss:'Snik the Spoon King'},{name:'Bugbear',cr:1,boss:'The Sack-Man'},
    {name:'Ogre',cr:2,size:'L',boss:'Big Nugg'},{name:'Hobgoblin Captain',cr:3,boss:'The Slave-Driver'},
    {name:'Ettin',cr:4,size:'L',boss:'Grub and Gob'},{name:'Troll',cr:5,size:'L',boss:'The Pantry Troll'},
  ],
  sleepers:[{name:'Worg',cr:.5,size:'L',nickname:'The Dozing Worg',upTo:2},{name:'Ogre',cr:2,size:'L',nickname:'The Snoring Ogre',upTo:5},
    {name:'Ettin',cr:4,size:'L',nickname:'The Two Snorers'}],
  watch:{names:['Goblin','Kobold','Hobgoblin'],line:'The night watch is asleep round its pot. One of them has the strongbox key on a string.'},
  history:'The hold fell long ago, and goblins found the gate open. Their warrens run through its halls now, and they pay tribute to something further down.',
  landmark:{kind:'statue',line:'Above the warrens a dwarf’s statue still stands, wearing a bucket. The way down is beneath it.'},
  scenes:[
    {for:['Goblin','Goblin Boss','Worg'],pieces:['stool','cookfire','stool'],line:'Goblins are arguing over who turns the spit, and what exactly is on it.'},
    {for:['Goblin','Kobold'],pieces:['stool','dicetable','stool'],line:'Goblins and kobolds are cheating each other at dice, badly.'},
    {for:['Hobgoblin','Hobgoblin Captain'],pieces:['rack','stool','rack'],line:'Hobgoblins stand to their drill in perfect silence, with a captured banner underfoot.'},
    {for:['Bugbear','Goblin','Hobgoblin'],pieces:['cage','candles'],captive:true,line:'A bugbear is poking a stick through the bars at a very tired prisoner.'},
    {for:['Ogre','Ettin','Troll'],pieces:['bones','crate'],line:'Something big has made a nest of the pantry and is still hungry.'},
    {for:['Cultist'],pieces:['candles','coffin','candles'],line:'Hooded figures are asking something under the floor for its favour.'},
    {for:['Giant Rat','Swarm of Rats','Rust Monster','Gray Ooze'],pieces:['bones','rack'],line:'The weapon rack is being eaten, and nobody has stopped it.'},
  ],
};

/** The war camp that arms itself at the old forge. */
export const warForge={...forge,storey:'hold-war',name:'The War Forge',
  monsters:[
    {name:'Goblin',cr:.25,ranged:true},{name:'Tribal Warrior',cr:.125},
    {name:'Orc',cr:.5},{name:'Hobgoblin',cr:.5},{name:'Gnoll',cr:.5},{name:'Worg',cr:.5,size:'L'},{name:'Black Bear',cr:.5},
    {name:'Bugbear',cr:1},{name:'Half-Ogre (Ogrillon)',cr:1,size:'L'},{name:'Harpy',cr:1,boss:'The Camp Singer'},
    {name:'Orog',cr:2,boss:'The Anvil Guard'},{name:'Orc Eye of Gruumsh',cr:2,boss:'The One-Eyed Seer'},
    {name:'Gnoll Pack Lord',cr:2,boss:'Red Grin'},{name:'Ogre',cr:2,size:'L',boss:'The Gatebreaker'},
    {name:'Hobgoblin Captain',cr:3,boss:'The Iron Captain'},{name:'Manticore',cr:3,size:'L',boss:'The Spine Flinger'},
    {name:'Owlbear',cr:3,size:'L',boss:'Old Hooter'},{name:'Orc War Chief',cr:4,boss:'Ushak Bonebreaker'},
    {name:'Ettin',cr:4,size:'L',boss:'The Double Hammer'},{name:'Troll',cr:5,size:'L',boss:'The War Troll'},
  ],
  sleepers:[{name:'Black Bear',cr:.5,nickname:'The Chained Bear',upTo:2},{name:'Owlbear',cr:3,size:'L',nickname:'The Penned Owlbear',upTo:6},
    {name:'Troll',cr:5,size:'L',nickname:'The Slumbering Troll'}],
  watch:{names:['Orc','Gnoll','Hobgoblin'],line:'The sentries have drunk themselves to sleep. One is using the strongbox as a pillow.'},
  history:'Orcs have lit the old forge again and are making spears by the hundred. Gnolls, ogres and worse have come to take their pay.',
  landmark:{kind:'chimney',line:'A chimney is smoking for the first time in an age. Whoever commands this camp stays near its warmth.'},
  scenes:[
    {for:['Orc','Orog','Orc War Chief'],pieces:['rack','anvil','rack'],line:'Orcs are hammering spearheads and fighting over the best of them.'},
    {for:['Orc Eye of Gruumsh','Orc'],pieces:['candles','ingots','candles'],line:'A one-eyed priest is blessing the new spears.'},
    {for:['Hobgoblin','Hobgoblin Captain'],pieces:['ingots','crate','ingots'],line:'Hobgoblins are counting the armoury into crates, in tidy ranks.'},
    {for:['Gnoll','Gnoll Pack Lord'],pieces:['bones','bones'],line:'Gnolls are cracking bones for the marrow, laughing as they do it.'},
    {for:['Ogre','Ettin','Half-Ogre (Ogrillon)','Troll'],pieces:['anvil','orepile'],line:'Something enormous is using an anvil as a stool.'},
    {for:['Worg','Black Bear','Owlbear','Manticore'],pieces:['bones','crate'],line:'The war beasts are penned here, and feeding time is late.'},
    {for:['Orc','Gnoll','Bugbear'],pieces:['cage','anvil'],captive:true,line:'A prisoner is caged beside the anvil while their captors decide what they are worth.'},
    {for:['Harpy'],pieces:['bones','cage'],line:'Somebody is singing. It is very beautiful, and the floor is covered in bones.'},
  ],
};

/** What the dwarves locked away underneath, and what has moved in with it. */
export const vaults={...underdark,storey:'hold-vaults',name:'The Old Vaults',
  monsters:[
    {name:'Giant Rat',cr:.125},{name:'Skeleton',cr:.25,ranged:true},{name:'Darkmantle',cr:.5},{name:'Rust Monster',cr:.5},
    {name:'Ghoul',cr:1},{name:'Animated Armor',cr:1},
    {name:'Gelatinous Cube',cr:2,size:'L',boss:'The Clean Floor'},{name:'Ochre Jelly',cr:2,size:'L'},{name:'Carrion Crawler',cr:2,size:'L'},
    {name:'Gargoyle',cr:2},{name:'Grick',cr:2},{name:'Gibbering Mouther',cr:2},
    {name:'Minotaur',cr:3,size:'L',boss:'The Maze Keeper'},{name:'Basilisk',cr:3,boss:'The Stone Gardener'},
    {name:'Displacer Beast',cr:3,size:'L',boss:'The Cat That Isn’t There'},{name:'Spectator',cr:3,boss:'The Unblinking',ranged:true},
    {name:'Grell',cr:3},{name:'Phase Spider',cr:3,size:'L'},{name:'Black Pudding',cr:4,size:'L'},
    {name:'Troll',cr:5,size:'L',boss:'The Bridge Tenant'},{name:'Otyugh',cr:5,size:'L',boss:'The Midden Lord'},
    {name:'Umber Hulk',cr:5,size:'L',boss:'The Burrower'},
  ],
  sleepers:[{name:'Ghoul',cr:1,nickname:'The Gorged Ghoul',upTo:2},{name:'Carrion Crawler',cr:2,size:'L',nickname:'The Curled Crawler',upTo:4},
    {name:'Otyugh',cr:5,size:'L',nickname:'The Sleeping Heap'}],
  watch:{names:['Skeleton','Ghoul','Animated Armor'],line:'The vault’s old guardians stand slumped. A key still hangs at one of their belts.'},
  history:'Below the forge are the vaults the dwarves sealed. The seals are broken, and it is very dark down here.',
  landmark:{kind:'spire',line:'A cold light stands far off in the dark. The master of the hold has made its lair beneath it.'},
  scenes:[
    {for:['Gelatinous Cube','Black Pudding','Ochre Jelly'],pieces:['pot','bones'],line:'This floor is suspiciously clean. A helmet hangs, motionless, in mid-air.'},
    {for:['Minotaur'],pieces:['rack','bones'],line:'Scratches count off the days on every wall. Something is sharpening its axe on the last of them.'},
    {for:['Basilisk'],pieces:['rubble','bones','rubble'],line:'The vault is full of very lifelike statues. All of them are running.'},
    {for:['Spectator'],pieces:['candles','crate','candles'],line:'One great eye floats over a chest it was once told to guard, muttering to itself.'},
    {for:['Displacer Beast'],pieces:['bones','bones'],line:'A six-legged shape lies gnawing a boot. Or is it a yard to the left of where it seems to be?'},
    {for:['Otyugh','Carrion Crawler'],pieces:['bones','crate','bones'],line:'A heap of refuse heaves and sighs. Something in it looks up.'},
    {for:['Troll'],pieces:['stool','cookfire','bones'],line:'Supper is boiling, and it was evidently wearing boots.'},
    {for:['Skeleton','Ghoul','Animated Armor','Gargoyle'],pieces:['candles','coffin','candles'],line:'The dead and the stone are still keeping their watch.'},
  ],
};

export const hold={id:'hold',name:'The Broken Hold',floors:3,storeys:[warrens,warForge,vaults]};
