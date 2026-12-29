// The country of the Broken Hold, reached by the Far Stair: a fortress nobody finished pulling down, an orc
// camp in its yard, and the last of its own people at Stonewatch. Names are working names.
import {buildRegion} from './region-map.mjs';

export const HOLD_LANDS='the-broken-hold';

const lay=t=>{
  t.mound(14,14,10,9);t.mound(100,48,9,14);t.mound(10,46,7,8);t.mound(96,82,11,8);t.mound(32,86,9,6);t.mound(74,8,8,5);t.mound(34,6,9,5);
  t.stream([[0,58],[18,56],[36,62],[46,58]],3);t.stream([[66,76],[86,72],[111,66]],3);
  t.road([[56,93],[56,70],[56,44],[56,32],[56,18],[56,3]]);
  t.road([[56,70],[38,70],[22,70]]);
  t.road([[56,62],[72,60],[88,60]]);
  t.road([[56,32],[72,28],[88,22]]);
  t.road([[56,44],[40,38],[24,30]]);
  // What is left of the walls: long runs with great gaps in them.
  for(const [x,z,w,d] of [[30,46,14,2],[64,46,10,2],[82,46,8,2],[30,14,2,10],[30,30,2,12],[80,32,2,10],[34,24,8,2],[66,12,14,2]])t.raise({x,z,w,d,kind:'rampart',wall:'stone'});
  for(const [x,z] of [[26,46],[90,46],[26,12],[80,12]])t.raise({x,z,w:4,d:4,kind:'turret',wall:'stone'});
  // The Hold's own gate, still standing.
  t.pave(40,22,54,28);
  t.raise({x:42,z:14,w:10,d:5,kind:'donjon',wall:'stone'});
  t.raise({x:43,z:19,w:9,d:3,kind:'gate',wall:'stone'});
  for(const z of [34,42,50,58])for(const x of [52,61])t.stand(z%16===2?'statue':'pillar',x,z,{block:true,shield:true,over:true});
  // Stonewatch, what is left of the Hold's people.
  t.pave(14,70,30,74);
  t.house({x:14,z:64,w:5,d:4,roof:'slate',wall:'stone',kind:'shop',shop:'stonewatch'});
  t.house({x:24,z:64,w:5,d:4,roof:'red',wall:'stone',kind:'shop',shop:'holdsmith'});
  for(const [x,z] of [[13,76],[22,78]])t.house({x,z,w:5,d:3,roof:'slate',wall:'timber',storeys:1,kind:'cabin'});
  t.stand('campfire',20,72,{block:true,over:true});t.stand('well',29,76,{block:true,over:true});
  t.stand('watchtower',8,70,{block:true,over:true});
  t.stand('forge',31,69,{block:true,over:true});t.stand('anvil',30,70,{block:true,over:true});
  // The orcs, in what was a market square.
  t.pave(80,54,96,64);
  for(const [x,z] of [[82,53],[92,53],[94,64]])t.stand('tent',x,z,{block:true,wide:2,over:true});
  t.stand('brazier',87,58,{block:true,over:true});
};

const scatter=(t,x,z,roll)=>{
  if(roll<.012)t.stand('brokenpillar',x,z,{block:true,shield:true});
  else if(roll<.034)t.stand('rubble',x,z,{rough:true,shield:true});
  else if(roll<.046)t.stand('boulder',x,z,{block:true,shield:true});
  else if(roll<.064)t.stand('pine',x,z,{block:true});
  else if(roll<.075)t.stand('deadtree',x,z,{block:true});
  else if(roll<.14)t.stand('tuft',x,z);
};

export const holdLands=buildRegion({
  key:HOLD_LANDS,id:'holdlands',title:'The Broken Hold',journal:'the Broken Hold',seed:20261304,cols:112,rows:96,
  biome:'ruin',gloom:[{x:48,z:20,r:40}],
  arrival:{x:56,y:88},
  lay,scatter,
  safe:[{x:22,z:72,r:15},{x:56,z:88,r:7}],
  folk:[
    {hubId:'hd-dagna',name:'Dagna of Stonewatch',x:16,z:69,sprite:'dwarf_f',face:[0,1],shop:'stonewatch',
      lines:['Count your arrows. Then count them again.','That gate has not opened to us in ten winters.','The warlord takes a toll of one in three. He cannot count, so it is one in two.'],
      after:['I walked through my own front gate today. I had to sit down.','We are fetching the others home.']},
    {hubId:'hd-orrin',name:'Orrin Halfhammer',x:26,z:69,sprite:'dwarf_m',face:[0,1],shop:'holdsmith',site:'vaults',
      lines:['My masters’ tools are in the toll vaults under the west wall. Without them I am a man with a rock.'],
      open:['The good tongs! Sit, I will have the fire up in a moment.','Hold steel. Nothing like it, and I have the marks to prove it.'],
      after:['I am rehanging the great gate. It will take a year. Good.']},
    {hubId:'hd-bell',name:'Old Bell the Watcher',x:12,z:73,sprite:'elf_m',face:[1,0],
      lines:['He lights the beacon to call more of them in. Put it out and see how lonely he gets.','I have watched that gate ten winters. Somebody had to.'],
      after:['I have nothing to watch. It is dreadful. I love it.']},
  ],
  posts:[
    {id:'stairhead',name:'The Stair Head',x:59,z:86,land:[56,86],place:'The Stair Head'},
    {id:'stonewatch',name:'Stonewatch',x:33,z:72,land:[33,70],place:'Stonewatch'},
    {id:'holdgate',name:'The Hold Gate',x:59,z:28,land:[56,28],place:'The Hold Gate'},
    {id:'crownroad',name:'The Crown Road',x:59,z:8,land:[56,8],place:'The Crown Road'},
  ],
  camps:[
    {id:'market',name:'The Orc Market',place:'market',scales:true,chest:{x:96,z:56,grade:'iron',gp:15},
      foes:[['Orc','Market Orc 1',84,57],['Orc','Market Orc 2',90,57],['Orc','Market Orc 3',86,62],['Orog','Market Orog',91,61],['Orc War Chief','Chief Harrag',88,55]]},
    {id:'court',name:'The Gargoyle Court',place:'court',scales:true,chest:{x:68,z:38,grade:'iron',gp:13},
      foes:[['Gargoyle','Court Gargoyle 1',66,40],['Gargoyle','Court Gargoyle 2',70,35],['Gargoyle','Court Gargoyle 3',72,40]]},
    {id:'yard',name:'The Ogre Yard',place:'yard',scales:true,chest:{x:14,z:28,grade:'wooden',gp:10},
      foes:[['Ogre','Yard Ogre 1',20,30],['Ogre','Yard Ogre 2',24,26],['Ogre','Yard Ogre 3',18,35]]},
  ],
  chests:[{id:'chest-rubble',x:96,z:18,grade:'wooden',gp:9},{id:'chest-stream',x:12,z:52,grade:'wooden',gp:8}],
  sites:{
    vaults:{x:20,z:42,name:'The Toll Vaults',theme:'keep',floors:1,side:true,home:'Stonewatch',
      card:'A grate under the west wall, levered up and never put back. One floor.',
      promise:'Clear it: Orrin gets his masters’ tools and opens shop.',
      done:'Empty shelves and a swept floor.',
      enter:'Sacks, strongboxes and tally sticks, and somebody very keen that none of it leaves.'},
    beacon:{x:90,z:20,name:'The Signal Tower',theme:'keep',floors:1,side:true,home:'the east wall',
      card:'The beacon tower’s stair goes down as well as up. One floor.',
      promise:'Put it out: no more orcs answer the warlord, and he fights the worse for it.',
      done:'The beacon is cold.',
      enter:'Tar, pitch and stacked wood. Whoever tends the fire is at home.',
      boon:{for:'hold',weaken:.15,line:'Nobody answers the warlord’s beacon now, and he is weaker for it.'}},
    hold:{x:48,z:24,name:'The Broken Hold',theme:'hold',floors:3,boss:'warlord',home:'the Hold gate',
      card:'The great gate is off one hinge. Three floors up to the warlord’s hall.',
      promise:'Beat the boss: Stonewatch comes home, and the road to the Crown is one lock nearer open.',
      done:'The gate is being mended, slowly, by people who remember how it went.'},
  },
  fires:[{id:'stonewatch',x:20,z:72}],
  wildlife:[{kind:'rabbit',x:72,z:84,n:4,range:7},{kind:'fox',x:12,z:34,n:1,range:5},{kind:'deer',x:40,z:84,n:2,range:5},{kind:'chicken',x:18,z:75,n:3,range:3}],
  forage:[['berries',70,86],['berries',71,87],['herbs',8,62],['herbs',100,28],['mushrooms',34,54],['mushrooms',76,20]],
  places:[
    ['stairhead','The Stair Head',56,88,6,'Daylight, wind, and broken towers against it.'],
    ['stonewatch','Stonewatch',22,72,13,'Huts in the shelter of a fallen wall, and a fire that is never let out.'],
    ['avenue','The Avenue of Kings',56,48,9,'Statues in two lines, most of them without heads.'],
    ['market','The Orc Market',88,59,11,'Stalls of other people’s things, and a drum.'],
    ['court','The Gargoyle Court',69,38,8,'Stone faces on every ledge. One has moved.'],
    ['yard','The Ogre Yard',20,31,9,'Bones, barrels and a very large chair.'],
    ['holdgate','The Hold Gate',48,26,9,'The gate hangs by one hinge. Behind it, firelight and laughing.'],
    ['crownroad','The Crown Road',56,8,7,'A road of black setts runs on north. Nothing grows beside it.'],
  ],
  reserve:['Orc','Orc','Wolf','Wolf','Ogre','Ogre'],
  meetings:{Orc:'“Toll!” Orcs, rising from behind a fallen wall.',Wolf:'Grey shapes slip between the stones. Wolves.',Ogre:'Something very large stands up from what you took for rubble.'},
  quiet:['The wind finds every gap in the walls and plays them.','A raven on a headless statue watches you all the way past.','You step over a shield, rusted thin as a leaf.','Somewhere a stone lets go and falls a long way.','A child’s wooden horse sits on a windowsill with no house round it.'],
  rescue:{spots:[[18,72],[19,71],[21,70],[22,71],[18,74],[21,74],[22,73],[23,72]],
    text:'Old Bell sees you from the tower and Stonewatch comes out to carry you in.',status:'You wake by the fire at Stonewatch.'},
  exits:[
    {action:'walk-farstair',name:'the far stair',label:'Down the Far Stair',square:{x:56,y:93},to:'the-underdark',landing:{x:20,y:11},
      status:'You go down into the dark again.'},
    {action:'walk-crown-hold',name:'the crown road',label:'North, to Black Tarn',square:{x:56,y:3},to:'black-tarn',landing:{x:48,y:103},
      needs:['castle','mind','forge','hold','frost'],shut:'The road ends at a wall of cold that no one can push through. The five places are not all quiet yet.',
      status:'The cold lets you by. The road runs on down to black water.'},
  ],
});
