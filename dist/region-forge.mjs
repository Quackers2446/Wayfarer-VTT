// The Ashlands round Dragon's Forge, north-east of the Keep: black ground, rivers of fire with stone bridges,
// the dwarves' camp at Cinder Rest and the mountain the Forge is cut into. Names are working names.
import {buildRegion} from './region-map.mjs';

export const ASHLANDS='the-ashlands';

const lay=t=>{
  // The mountain the Forge is in, and lesser heaps of slag.
  t.mound(104,16,20,12);t.mound(16,20,12,9);t.mound(118,70,8,12);t.mound(12,58,7,9);t.mound(84,90,9,5);t.mound(44,28,6,4);
  t.carve(100,28,9,7);
  t.stream([[0,44],[24,50],[52,46],[78,52],[104,46],[126,54]],4);
  t.stream([[74,48],[80,32],[74,18],[82,0]],3);
  t.pool(26,26,9,6,false);t.pool(104,86,8,5,false);t.pool(46,70,4,3,false);
  t.road([[64,101],[64,82],[60,62],[56,46],[50,32],[40,18],[40,3]]);
  t.road([[64,82],[46,82],[30,80]]);
  t.road([[64,82],[82,74],[96,70]]);
  t.road([[56,46],[58,30],[78,34],[90,30],[100,29]]);
  t.road([[50,32],[34,32],[22,40],[16,58]]);
  t.road([[96,70],[106,60],[110,44]]);
  // The Forge's doorway in the mountain.
  t.pave(94,28,106,34);
  for(const [x,w] of [[91,4],[105,4]])t.raise({x,z:21,w,d:4,kind:'turret',wall:'stone'});
  t.raise({x:95,z:21,w:10,d:4,kind:'gate',wall:'stone'});
  for(const x of [95,104])t.stand('brazier',x,29,{block:true,over:true});
  // Cinder Rest.
  t.pave(22,76,42,84);
  t.house({x:24,z:70,w:5,d:4,roof:'slate',wall:'stone',kind:'shop',shop:'cinder'});
  t.house({x:36,z:70,w:5,d:4,roof:'red',wall:'stone',kind:'shop',shop:'cindersmith'});
  for(const [x,z] of [[18,82],[24,88],[34,88]])t.house({x,z,w:5,d:3,roof:'slate',wall:'stone',storeys:1,kind:'cabin'});
  t.stand('forge',42,77,{block:true,over:true});t.stand('anvil',41,78,{block:true,over:true});
  t.stand('campfire',31,81,{block:true,over:true});t.stand('log',29,81,{rough:true,over:true});
  for(const [x,z] of [[22,76],[42,84],[22,84]])t.stand('lantern',x,z,{block:true,over:true});
  // The hobgoblin war camp.
  for(const [x,z] of [[92,66],[101,66],[101,75]])t.stand('tent',x,z,{block:true,wide:2,over:true});
  for(let x=89;x<=104;x+=1)if(x<93||x>99)t.stand('palisade',x,77,{block:true,shield:true,over:true});
  t.stand('brazier',96,68,{block:true,over:true});
};

const scatter=(t,x,z,roll)=>{
  if(roll<.01)t.stand('vent',x,z,{block:true});
  else if(roll<.028)t.stand('boulder',x,z,{block:true,shield:true});
  else if(roll<.038)t.stand('deadtree',x,z,{block:true});
  else if(roll<.06)t.stand('rubble',x,z,{rough:true,shield:true});
  else if(roll<.066)t.stand('bones',x,z);
};

export const ashlands=buildRegion({
  key:ASHLANDS,id:'ashlands',title:'The Ashlands',journal:'the Ashlands',seed:20261303,cols:128,rows:104,
  biome:'ash',molten:true,
  arrival:{x:64,y:97},
  lay,scatter,
  safe:[{x:32,z:80,r:17},{x:64,z:97,r:7}],
  folk:[
    {hubId:'fg-hulda',name:'Hulda Ashbeard',x:26,z:75,sprite:'dwarf_f',face:[0,1],shop:'cinder',
      lines:['Water. Buy water first. Everything else is second.','The mountain used to be ours. We are waiting. We are very patient.','Do not stand where the ground ticks.'],
      after:['The smoke is white this morning. First time in years.','We are walking home. Come and see it when it is swept.']},
    {hubId:'fg-torvin',name:'Torvin Coalhand',x:38,z:75,sprite:'dwarf_m',face:[0,1],shop:'cindersmith',site:'shaft',
      lines:['No coal, no forge. The cold shaft has coal and things that like the dark.'],
      open:['Coal! Real coal. Now we can talk about steel.','Bring me anything you want made to hold an edge.'],
      after:['Old Smoulder, gone. My father said it could not be done. I wish he had lived to be wrong.']},
    {hubId:'fg-ember',name:'Mother Ember',x:30,z:84,sprite:'dwarf_f',face:[0,-1],
      lines:['It has eggs below the east ridge. Break the clutch and see how it fights then.','I have seen the dragon once. I closed my eyes for the rest.'],
      after:['I sat outside all night to look at the mountain. It stayed quiet.']},
  ],
  posts:[
    {id:'ashroad',name:'The Ash Road',x:61,z:95,land:[64,95],place:'The Ash Road'},
    {id:'cinder',name:'Cinder Rest',x:45,z:79,land:[45,82],place:'Cinder Rest'},
    {id:'forgegate',name:'The Forge Door',x:88,z:33,land:[91,32],place:'The Forge Door'},
    {id:'snowline',name:'The Snow Line',x:43,z:8,land:[40,9],place:'The Snow Line'},
  ],
  camps:[
    {id:'warcamp',name:'The War Camp',place:'warcamp',scales:true,chest:{x:104,z:68,grade:'iron',gp:14},
      foes:[['Hobgoblin','War Camp Spear 1',94,70],['Hobgoblin','War Camp Spear 2',99,71],['Hobgoblin','War Camp Archer 1',97,66],['Hobgoblin','War Camp Archer 2',93,74],['Hobgoblin Captain','Captain Vosk',99,74]]},
    {id:'vents',name:'The Steam Vents',place:'vents',scales:true,chest:{x:14,z:34,grade:'wooden',gp:10},
      foes:[['Magma Mephit','Vent Mephit 1',18,36],['Magmin','Vent Magmin 1',21,39],['Magma Mephit','Vent Mephit 2',16,39],['Fire Elemental','The Vent Flame',21,34]]},
    {id:'salamanders',name:'The Salamander Nest',place:'nest',scales:true,chest:{x:66,z:12,grade:'iron',gp:14},
      foes:[['Magmin','Nest Magmin',66,18],['Salamander','Nest Salamander 1',62,16],['Magma Mephit','Nest Mephit',69,22],['Salamander','Nest Salamander 2',60,22]]},
  ],
  chests:[{id:'chest-slagheap',x:110,z:78,grade:'wooden',gp:9},{id:'chest-bridge',x:66,z:56,grade:'wooden',gp:8}],
  sites:{
    shaft:{x:16,z:61,name:'The Cold Shaft',theme:'keep',floors:1,side:true,home:'Cinder Rest',
      card:'An old mine shaft, the ladder still sound. No heat comes up it at all. One floor.',
      promise:'Clear it: Torvin gets coal, lights his forge and opens shop.',
      done:'The baskets go up and down again.',
      enter:'It is cold down here, and black with good coal. Something has been sleeping on it.'},
    hatchery:{x:110,z:41,name:'The Hatchery',theme:'forge',floors:1,side:true,home:'the east ridge',
      card:'A crack in the ridge breathes warm and slow. One floor.',
      promise:'Clear it: the dragon loses its clutch, and fights the worse for its grief.',
      done:'Broken shell, gone cold.',
      enter:'Warm sand, and the smell of struck matches. Somebody is guarding the nest.',
      boon:{for:'forge',weaken:.15,line:'With its clutch gone the dragon fights wildly, and is weaker for it.'}},
    forge:{x:100,z:27,name:'Dragon’s Forge',theme:'forge',floors:3,boss:'dragon',home:'the Forge door',
      card:'The door in the mountain is taller than any house, and hot to the touch. Three floors.',
      promise:'Beat the boss: the dwarves get their mountain back, and the pass north clears.',
      done:'The great chimney is cold, and then, slowly, somebody lights it again.'},
  },
  fires:[{id:'cinder',x:31,z:81}],
  wildlife:[{kind:'raccoon',x:44,z:88,n:1,range:4},{kind:'dog',x:30,z:78,n:1,range:4}],
  forage:[['mushrooms',10,70],['mushrooms',74,90],['herbs',48,92],['herbs',120,30]],
  places:[
    ['ashroad','The Ash Road',64,95,6,'The grass stops in a line. Past it everything is grey, and the air tastes of coins.'],
    ['cinder','Cinder Rest',32,80,13,'Stone huts round a fire that is not the mountain’s. Somebody is singing, badly.'],
    ['river','The Burning River',58,48,9,'Rock runs like slow water under an old stone span.'],
    ['warcamp','The War Camp',96,70,11,'Sharpened stakes, a drum, and boots by the dozen.'],
    ['vents','The Steam Vents',18,37,9,'The ground ticks, hisses and spits.'],
    ['nest','The Salamander Nest',66,18,8,'Glass underfoot, melted and set again in coils.'],
    ['forgegate','The Forge Door',100,31,9,'A door in the mountain, taller than any house. The stone round it is too hot to lean on.'],
    ['snowline','The Snow Line',40,8,7,'The ash turns grey, then white. Your breath shows again.'],
  ],
  reserve:['Hell Hound','Hell Hound','Hobgoblin','Hobgoblin','Magma Mephit','Magma Mephit'],
  meetings:{'Hell Hound':'A low growl, and two coals open in the smoke. Hell hounds.',Hobgoblin:'“Halt. Papers, or blood.” A hobgoblin patrol.','Magma Mephit':'Something small and glowing hauls itself out of a crack, giggling.'},
  quiet:['Ash falls like a slow grey snow.','The mountain coughs, and every stone on the road jumps.','A vent sighs out steam and falls quiet.','Far off, a great shape crosses the smoke, and is gone.','An iron pot lies by the road, split by heat long ago.'],
  rescue:{spots:[[28,80],[29,79],[33,81],[34,81],[28,82],[30,79],[33,79],[34,79]],
    text:'Hulda finds you with her water barrow and wheels you, one by one, to the fire at Cinder Rest.',status:'You wake by the fire at Cinder Rest.'},
  exits:[
    {action:'walk-march-back',name:'the road south',label:'South, back to the Keep',square:{x:64,y:101},to:'counts-march',landing:{x:127,y:29},
      status:'You leave the ash behind and come down to grass again.'},
    {action:'walk-frost',name:'the pass north',label:'North, over the snow line',square:{x:40,y:3},to:'the-frozen-reach',landing:{x:64,y:97},
      needs:['forge'],shut:'The pass is under the dragon’s shadow. Nothing gets through while it flies.',
      status:'You climb out of the ash into clean, biting snow.'},
  ],
});
