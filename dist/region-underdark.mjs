// The Underdark: great caverns under the mountains, a chasm down the middle of them, and Glowhollow, where
// deep gnomes and the mushroom folk hold on. Names are working names.
import {buildRegion} from './region-map.mjs';

export const UNDERDARK='the-underdark';

const lay=t=>{
  for(const [x,z,rx,rz] of [[96,52,25,19],[62,42,20,17],[30,40,19,15],[72,80,24,15],[30,82,21,15],[20,18,13,11],[98,17,19,11],[58,14,11,8],[16,57,9,8]])t.carve(x,z,rx,rz);
  for(const points of [[[96,52],[62,42],[30,40],[20,18]],[[96,52],[98,17]],[[96,52],[72,80],[30,82]],[[62,42],[58,14],[98,17]],[[30,40],[16,57]],[[30,82],[30,40]],[[96,52],[126,52]],[[20,18],[20,6]]])t.dig(points,6);
  // Pillars the roof rests on.
  for(const [x,z,r] of [[86,40,3],[108,60,3],[104,40,2],[68,34,3],[56,50,2],[36,32,2],[22,44,3],[84,86,3],[60,74,2],[20,88,3],[40,76,2],[92,14,2],[110,20,2]])t.mound(x,z,r);
  t.chasm(47,58,4,30);t.chasm(46,28,3,8);
  t.pool(74,85,13,8);t.pool(108,14,6,4);
  // The ways across, on planks where the floor is gone.
  t.road([[126,52],[96,52],[72,46],[54,42],[30,40],[21,30],[20,18],[20,6]]);
  t.road([[96,52],[99,32],[98,17]]);
  t.road([[96,52],[82,68],[68,70],[46,68],[32,76],[30,82]]);
  t.road([[30,40],[18,50],[16,56]]);
  // Glowhollow.
  t.house({x:96,z:40,w:5,d:4,roof:'green',wall:'stone',kind:'shop',shop:'glowhollow'});
  t.house({x:106,z:42,w:5,d:4,roof:'slate',wall:'stone',kind:'shop',shop:'deepsmith'});
  for(const [x,z,w,d] of [[86,60,4,3],[100,62,5,3],[112,56,4,3]])t.house({x,z,w,d,roof:'green',wall:'stone',storeys:1,kind:'cabin'});
  t.stand('well',94,56,{block:true,over:true});t.stand('campfire',92,58,{block:true,over:true});
  for(const [x,z] of [[90,48],[104,48],[90,62],[108,55]])t.stand('glowcap',x,z,{block:true,over:true});
  t.stand('forge',111,47,{block:true,over:true});t.stand('anvil',110,48,{block:true,over:true});
  for(const [x,z] of [[80,64],[79,66],[82,66],[81,62]])t.stand('garden',x,z,{rough:true,over:true});
  // The Drow have a watch post, the duergar their pens.
  t.stand('tent',28,32,{block:true,over:true});t.stand('brazier',34,31,{block:true,over:true});
  for(const x of [22,24,26,28])t.stand('palisade',x,90,{block:true,shield:true,over:true});
  t.stand('brazier',28,86,{block:true,over:true});
  for(const [x,z] of [[13,53],[19,53]])t.stand('statue',x,z,{block:true,over:true});
};

let damp=null;
const scatter=(t,x,z,roll)=>{
  const wet=damp(x,z),edge=[[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>t.grid[z+b]?.[x+a]==='#');
  if(wet>.68&&roll<.09)t.stand('glowcap',x,z,{block:true});
  else if(edge&&roll<.08)t.stand(roll<.03?'crystal':'stalagmite',x,z,{block:true,shield:true});
  else if(roll<.01)t.stand('boulder',x,z,{block:true,shield:true});
  else if(wet>.55&&roll<.08)t.stand('mushrooms',x,z,{id:'deco-'+x+'-'+z});
  else if(roll<.016)t.stand('rubble',x,z,{rough:true,shield:true});
};

export const underdarkArea=buildRegion({
  key:UNDERDARK,id:'underdark',title:'The Underdark',journal:'the Underdark',seed:20261302,cols:128,rows:104,base:'rock',
  biome:'underdark',underground:true,
  arrival:{x:119,y:52},
  lay:tools=>{damp=tools.noise(11,7);lay(tools);},scatter,
  safe:[{x:99,z:52,r:16},{x:119,z:52,r:7}],
  folk:[
    {hubId:'ud-pib',name:'Pib Candlewick',x:98,z:45,sprite:'dwarf_m',face:[0,1],shop:'glowhollow',
      lines:['Surface folk! Do you still have a sun? Is it well?','Everything here is for sale except the lamp. The lamp is family.','Something down the west road talks inside your head. Do not answer it.'],
      after:['I slept a whole night without dreaming somebody else’s dream.','Trade is good. Trade is very good.']},
    {hubId:'ud-brakka',name:'Brakka Ironmoss',x:108,z:47,sprite:'dwarf_f',face:[0,1],shop:'deepsmith',site:'pens',
      lines:['The grey dwarves took my tools and my apprentices to their pens. Until they are back I mend nothing.'],
      open:['Tools home, apprentices home. Look at the rack and be quick about it.','Good steel. Do not thank me, pay me.'],
      after:['Quiet in my head for once. I might even sing.','You went west and came back. Huh.']},
    {hubId:'ud-mossk',name:'Sovereign Mossk',x:84,z:66,sprite:'elf_m',face:[0,-1],
      lines:['(A cloud of spores. The words arrive slowly.) The garden rots. Something feeds in it.','We remember everyone who was kind. It is a short list. There is room.'],
      after:['(Spores, bright as pollen.) We are dreaming our own dreams again.']},
  ],
  posts:[
    {id:'underway',name:'The Under Way',x:116,z:49,land:[116,52],place:'The Under Way'},
    {id:'glowhollow',name:'Glowhollow',x:90,z:46,land:[90,50],place:'Glowhollow'},
    {id:'stairfoot',name:'The Far Stair',x:24,z:14,land:[21,14],place:'The Far Stair'},
  ],
  camps:[
    {id:'drow',name:'The Drow Watch',place:'watch',scales:true,chest:{x:26,z:34,grade:'iron',gp:12},
      foes:[['Drow','Drow Watcher 1',31,36],['Drow','Drow Watcher 2',36,37],['Giant Spider','Watch Spider',33,43],['Drow','Drow Watcher 3',27,42],['Drow Elite Warrior','The Watch Captain',31,30]]},
    {id:'hooks',name:'The Hook Horror Den',place:'den',scales:true,chest:{x:103,z:9,grade:'iron',gp:10},
      foes:[['Hook Horror','Hook Horror 1',96,18],['Giant Spider','Den Spider',102,20],['Hook Horror','Hook Horror 2',93,12]]},
    {id:'duergar',name:'The Duergar Camp',place:'pens',scales:true,chest:{x:36,z:88,grade:'iron',gp:12},
      foes:[['Duergar','Grey Overseer 1',30,80],['Duergar','Grey Overseer 2',35,83],['Duergar','Grey Overseer 3',27,78],['Duergar','Grey Overseer 4',38,78]]},
  ],
  chests:[{id:'chest-highshelf',x:62,z:9,grade:'wooden',gp:6},{id:'chest-shore',x:58,z:84,grade:'wooden',gp:6}],
  sites:{
    pens:{x:22,z:86,name:'The Slaver Pens',theme:'keep',floors:1,side:true,home:'the duergar camp',
      card:'A cut stair goes down behind the palisade, with chain rattling at the bottom. One floor.',
      promise:'Clear it: Brakka gets her tools and her people back, and opens her forge.',
      done:'The pens stand open and empty.',
      enter:'Iron bars, iron buckets and the smell of a forge run too long. The overseers have not heard you yet.'},
    garden:{x:88,z:70,name:'The Rotting Garden',theme:'underdark',floors:1,side:true,home:'Glowhollow',
      card:'Behind the Sovereign’s garden a burrow goes down, soft at the edges. One floor.',
      promise:'Clear it: the mushroom folk can dream together again, and their dreams weigh on the thing below.',
      done:'The rot has stopped. New caps are coming up.',
      enter:'The air is sweet and wrong. The soft floor gives under your boots.',
      boon:{for:'mind',weaken:.15,line:'The mushroom folk dream against it, and the thing below is weaker.'}},
    mind:{x:16,z:56,name:'The Mind Below',theme:'underdark',floors:3,boss:'mind',home:'the whispering stair',
      card:'Two faceless statues and a stair between them. The whispering is loudest here. Three floors.',
      promise:'Beat the boss: the Far Stair up to the Broken Hold is yours.',
      done:'The statues are only stone. Nothing speaks that you did not ask to.'},
  },
  fires:[{id:'glowhollow',x:92,z:58}],
  wildlife:[{kind:'frog',x:66,z:76,n:5,range:5},{kind:'frog',x:104,z:18,n:3,range:2},{kind:'rabbit',x:100,z:56,n:2,range:4}],
  forage:[['mushrooms',76,64],['mushrooms',60,88],['mushrooms',24,48],['mushrooms',90,26],['mushrooms',64,30],['herbs',114,62],['herbs',82,90],['moonberries',56,10]],
  places:[
    ['underway','The Under Way',119,52,6,'A road wider than any in the city, and nobody on it.'],
    ['glowhollow','Glowhollow',99,52,15,'Small houses cut into the stone, lamps of fungus, and somebody frying something.'],
    ['chasm','The Rift',47,56,8,'A crack runs from wall to wall. Warm air rises out of it, and once, a voice.'],
    ['mere','The Still Mere',74,84,11,'Water so flat the roof hangs in it twice.'],
    ['watch','The Drow Watch',31,36,8,'A tent the colour of the dark, and a brazier burning violet.'],
    ['den','The Hook Horror Den',98,17,9,'Deep scores in the rock at head height. Clicking, somewhere above.'],
    ['pens','The Pens',30,82,10,'A palisade of black iron and the ring of a hammer.'],
    ['farstair','The Far Stair',20,15,8,'Steps older than the gnomes climb into the roof. Cold air comes down them.'],
  ],
  reserve:['Giant Spider','Giant Spider','Drow','Drow','Hook Horror','Hook Horror'],
  meetings:{'Giant Spider':'Silk tightens across the way ahead. Spiders.',Drow:'A violet flame snaps out. Drow, and they have seen you first.','Hook Horror':'Clicking overhead, then a great weight dropping. Hook horrors.'},
  quiet:['A cloud of spores drifts past, humming.','Far above, water has been falling for a very long time.','A myconid watches you go by, and waves a little late.','Your shadow moves a moment before you do, or you imagine it.','Somewhere a bell rings once. There are no bells down here.'],
  rescue:{spots:[[93,55],[94,55],[95,56],[96,56],[93,56],[94,57],[95,57],[96,55]],
    text:'Pib and a line of mushroom folk carry you, one by one, to the fire in Glowhollow.',status:'You wake by the fire in Glowhollow.'},
  exits:[
    {action:'walk-deeps',name:'the way back',label:'Back to the Deep Ways',square:{x:124,y:52},to:'the-deep-ways',landing:{x:7,y:84},
      status:'You go back between the cut pillars into the caves.'},
    {action:'walk-hold',name:'the far stair',label:'Up the Far Stair',square:{x:20,y:7},to:'the-broken-hold',landing:{x:56,y:88},
      needs:['mind'],shut:'The stair is choked with something that whispers. Whatever waits below the statues must be beaten first.',
      status:'You climb until your legs ache and come out under broken towers.'},
  ],
});
