// The Frozen Reach over the pass: a lake you can walk on, pine woods, and the hunters' lodges of Hearthholm.
// Snow lies here whatever the season. Names are working names.
import {buildRegion} from './region-map.mjs';

export const REACH='the-frozen-reach';

const lay=t=>{
  t.mound(14,44,8,10);t.mound(112,20,11,9);t.mound(48,18,8,6);t.mound(84,12,7,6);t.mound(116,88,9,9);t.mound(20,94,10,6);t.mound(40,88,6,5);
  t.freeze(64,56,26,18);t.freeze(100,34,9,7);
  // Where the ice is rotten.
  t.pool(54,62,4,3);t.pool(76,52,3,2);t.pool(100,34,3,2);
  t.road([[64,101],[64,82],[80,80],[94,80]]);
  t.road([[64,82],[46,78],[28,76]]);
  t.road([[64,82],[46,76],[34,64],[30,52],[3,50]]);
  t.road([[64,82],[92,72],[96,56],[96,42],[84,28],[64,16]]);
  t.road([[30,52],[28,38],[18,20]]);
  t.road([[96,56],[110,56]]);
  // Hearthholm.
  t.pave(84,82,104,85);
  t.house({x:86,z:74,w:5,d:4,roof:'red',wall:'timber',kind:'shop',shop:'hearth'});
  t.house({x:98,z:74,w:5,d:4,roof:'slate',wall:'timber',kind:'shop',shop:'hearthsmith'});
  for(const [x,z] of [[82,89],[92,90],[102,89]])t.house({x,z,w:6,d:4,roof:'slate',wall:'timber',storeys:1,kind:'cabin'});
  t.stand('campfire',94,84,{block:true,over:true});t.stand('log',92,84,{rough:true,over:true});t.stand('log',96,85,{rough:true,over:true});
  for(const [x,z] of [[84,82],[104,85],[104,79]])t.stand('lantern',x,z,{block:true,over:true});
  t.stand('forge',105,78,{block:true,over:true});t.stand('anvil',104,77,{block:true,over:true});
  t.stand('drying',80,84,{block:true,over:true});
  // Raiders' tents, the yeti's bones.
  for(const [x,z] of [[22,72],[34,72],[24,82]])t.stand('tent',x,z,{block:true,wide:2,over:true});
  t.stand('brazier',28,73,{block:true,over:true});
  for(const [x,z] of [[24,24],[32,27],[29,20]])t.stand('bones',x,z,{rough:true,over:true});
  for(const [x,z] of [[58,14],[70,14],[58,22],[70,22]])t.stand('menhir',x,z,{block:true,over:true});
};

let grove=null;
const scatter=(t,x,z,roll)=>{
  // The lake stays open ice: no woods grow out of it, only the odd spike thrown up.
  if(t.ice.has(x+':'+z)){if(roll<.005)t.stand('icespike',x,z,{block:true,shield:true});return;}
  const n=grove(x,z);
  if(n>.56){
    if(roll<.3)t.stand('pine',x,z,{block:true,big:roll<.04});
    else if(roll<.34)t.stand('bush',x,z,{rough:true,shield:true});
  }else if(roll<.012)t.stand('snowrock',x,z,{block:true,shield:true});
  else if(roll<.018)t.stand('icespike',x,z,{block:true,shield:true});
  else if(roll<.03)t.stand('deadtree',x,z,{block:true});
  else if(roll<.06)t.stand('tuft',x,z);
};

export const frozenReach=buildRegion({
  key:REACH,id:'reach',title:'The Frozen Reach',journal:'the Frozen Reach',seed:20261305,cols:128,rows:104,
  biome:'frost',
  arrival:{x:64,y:97},
  lay:tools=>{grove=tools.noise(23,8);lay(tools);},scatter,
  safe:[{x:94,z:82,r:17},{x:64,z:97,r:7}],
  folk:[
    {hubId:'fr-sela',name:'Sela of Hearthholm',x:88,z:79,sprite:'elf_f',face:[0,1],shop:'hearth',
      lines:['Stew, rope, lamp oil. Nobody leaves without all three.','The ice on the lake is thick. In the middle. Mostly.','The storm has a middle, and something sits in it.'],
      after:['I saw blue sky. I had forgotten the colour.','The traders will come over the pass in spring.']},
    {hubId:'fr-gunnar',name:'Gunnar Ironfrost',x:100,z:79,sprite:'dwarf_m',face:[0,1],shop:'hearthsmith',site:'icecave',
      lines:['My whole winter’s work is frozen into the cave past the lake. So is whatever took it.'],
      open:['Thawed, oiled and ready. Look for yourself.','Cold steel. I mean that as praise.'],
      after:['You broke the storm. I will not charge you extra for a week.']},
    {hubId:'fr-yrsa',name:'Yrsa the Old',x:96,z:86,sprite:'elf_f',face:[0,-1],
      lines:['My grandfather lies in the barrow to the north-west. He will lend you his warmth, if you put him to rest.','Three signal fires were lit once, to bring the lost home.'],
      after:['The old man sleeps. So shall I, soon enough, and gladly.']},
  ],
  posts:[
    {id:'snowroad',name:'The Snow Road',x:61,z:95,land:[64,95],place:'The Snow Road'},
    {id:'hearthholm',name:'Hearthholm',x:80,z:78,land:[80,81],place:'Hearthholm'},
    {id:'whiteroad',name:'The White Road',x:67,z:18,land:[64,18],place:'The White Road'},
    {id:'tarnroad',name:'The Tarn Road',x:10,z:47,land:[10,50],place:'The Tarn Road'},
  ],
  camps:[
    {id:'raiders',name:'The Raiders’ Tents',place:'raiders',scales:true,chest:{x:20,z:82,grade:'iron',gp:16},
      foes:[['Tribal Warrior','Reach Raider 1',26,74],['Tribal Warrior','Reach Raider 2',31,76],['Berserker','Reach Berserker 1',28,80],['Berserker','Reach Berserker 2',33,80],['Berserker','Jarl Ulfa',29,68]]},
    {id:'yeti',name:'The Yeti Den',place:'den',scales:true,chest:{x:22,z:26,grade:'iron',gp:18},
      foes:[['Yeti','Den Yeti 1',28,26],['Winter Wolf','Den Wolf',33,32],['Yeti','Den Yeti 2',25,30]]},
    {id:'pack',name:'The White Pack',place:'pack',scales:true,chest:{x:108,z:44,grade:'wooden',gp:12},
      foes:[['Wolf','White Pack 1',102,44],['Wolf','White Pack 2',106,48],['Winter Wolf','Pack Leader',105,41],['Winter Wolf','Pack Mother',109,50]]},
  ],
  chests:[{id:'chest-floe',x:63,z:52,grade:'iron',gp:11},{id:'chest-pines',x:44,z:92,grade:'wooden',gp:9}],
  sites:{
    icecave:{x:112,z:56,name:'The Ice Cave',theme:'underdark',floors:1,side:true,home:'the ice cave',
      card:'A blue mouth in the ice, with a cart track going into it. One floor.',
      promise:'Clear it: Gunnar gets his winter’s work back and opens shop.',
      done:'Meltwater drips. The cave is only cold now.',
      enter:'Blue light through the walls, and a cart frozen to the floor. Something has made its home by it.'},
    barrow:{x:18,z:18,name:'The Hunter’s Barrow',theme:'keep',floors:1,side:true,home:'the barrow',
      card:'A low green door in a hill of snow, standing open. One floor.',
      promise:'Put the dead to rest: their warmth goes with you into the storm.',
      done:'The barrow door is shut, and the snow over it undisturbed.',
      enter:'It is colder inside than out. Old hunters are standing up from their benches.',
      boon:{for:'frost',temp:true,line:'The old hunters’ warmth goes with you: temporary hit points for everyone.'}},
    frost:{x:64,z:15,name:'The Frozen Reach',theme:'frost',floors:1,home:'the standing stones',
      card:'Past the stones the snow goes sideways and does not stop. One great open floor.',
      promise:'Break the storm: the Reach clears, and the road to the Crown is one lock nearer open.',
      done:'The stones stand in clear air.'},
  },
  fires:[{id:'hearthholm',x:94,z:84}],
  wildlife:[{kind:'deer',x:50,z:36,n:4,range:8},{kind:'deer',x:116,z:68,n:2,range:5},{kind:'fox',x:40,z:44,n:2,range:6},{kind:'rabbit',x:76,z:30,n:4,range:7},{kind:'dog',x:92,z:80,n:2,range:4}],
  forage:[['berries',48,88],['berries',49,89],['herbs',12,62],['herbs',118,72],['mushrooms',52,30],['mushrooms',76,44]],
  places:[
    ['snowroad','The Snow Road',64,95,6,'Snow to the knee, and a line of poles to show where the road is.'],
    ['hearthholm','Hearthholm',94,82,14,'Long roofs, smoke, dogs, and light in every window.'],
    ['lake','The Glass Lake',64,56,20,'You can see down a long way through it. Something down there is not a fish.'],
    ['raiders','The Raiders’ Tents',28,76,10,'Hide tents and a great deal of other people’s furniture.'],
    ['den','The Yeti Den',28,26,9,'Bones stacked neatly by size.'],
    ['pack','The White Pack',106,45,9,'Tracks, many, going round you.'],
    ['barrow','The Barrow',18,19,7,'A round hill too round to be a hill.'],
    ['whiteroad','The White Road',64,18,9,'Standing stones march into a wall of blowing snow.'],
    ['tarnroad','The Tarn Road',8,50,7,'A road of black setts runs west. No snow lies on it.'],
  ],
  reserve:['Wolf','Wolf','Winter Wolf','Winter Wolf','Berserker','Berserker'],
  meetings:{Wolf:'White shapes on white snow. Wolves.','Winter Wolf':'The air goes brittle. Something big and pale is watching from the trees.',Berserker:'A horn, a shout, and somebody running at you through the snow.'},
  quiet:['Snow slides off a bough with a soft thump.','The lake booms once, deep under your feet.','Your breath freezes on your collar.','Far off, the storm turns like a slow wheel.','Fox tracks cross yours, and cross back.'],
  rescue:{spots:[[90,83],[91,82],[92,82],[96,82],[97,83],[90,81],[95,81],[98,82]],
    text:'The dogs find you first. Hearthholm hauls you in on a sled, one by one.',status:'You wake by the fire at Hearthholm.'},
  exits:[
    {action:'walk-ash',name:'the pass south',label:'South, down to the Ashlands',square:{x:64,y:101},to:'the-ashlands',landing:{x:40,y:7},
      status:'You drop back over the snow line into ash.'},
    {action:'walk-crown-frost',name:'the tarn road',label:'West, to Black Tarn',square:{x:3,y:50},to:'black-tarn',landing:{x:87,y:84},
      needs:['castle','mind','forge','hold','frost'],shut:'The road ends at a wall of cold that no one can push through. The five places are not all quiet yet.',
      status:'The cold lets you by. The road runs on down to black water.'},
  ],
});
