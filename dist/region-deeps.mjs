// The Deep Ways: the cave maze under the country west of Bellwater, and the Gnawed Ways off to one side of it.
// Two ways through to the Underdark, by the long drop or through the lower galleries. Names are working names.
import {buildRegion} from './region-map.mjs';

export const DEEPS='the-deep-ways';

const CHAMBERS={
  mouth:[101,14,8,6],crook:[80,20,6,5],gallery:[58,14,11,8],grove:[84,44,10,9],knot:[56,36,6,6],drop:[34,24,10,9],
  blind:[12,12,6,6],warren:[34,54,9,7],fork:[62,62,7,6],gnawed:[94,74,9,8],sump:[18,68,6,6],gate:[12,84,8,6],
  low:[42,80,9,7],cache:[72,86,6,5],
};
// Galleries from chamber to chamber, bent so that none is seen end to end.
const TUNNELS=[
  [[101,14],[92,11],[86,21],[80,20]],[[80,20],[72,11],[58,14]],[[80,20],[89,30],[84,44]],[[58,14],[49,25],[56,36]],
  [[56,36],[48,30],[44,24],[34,24]],[[34,24],[24,19],[12,12]],[[34,24],[23,36],[28,48],[34,54]],
  [[56,36],[66,45],[74,39],[84,44]],[[84,44],[79,57],[62,62]],[[62,62],[52,53],[45,59],[34,54]],
  [[34,54],[23,59],[18,68]],[[18,68],[9,75],[12,84]],[[62,62],[60,74],[50,79],[42,80]],[[42,80],[31,89],[21,83],[12,84]],
  [[84,44],[98,54],[94,74]],[[42,80],[56,90],[72,86]],[[72,86],[82,79],[94,74]],
  // Ways that go nowhere.
  [[62,62],[71,69],[66,75]],[[18,68],[8,57],[6,45]],[[84,44],[104,39],[106,27]],[[56,36],[46,44],[50,50]],
];
/** Round, smooth tunnels that loop back on themselves: something bored these, and still does. */
const BORES=[[100,83,7],[88,66,5],[103,68,6]];

const lay=t=>{
  for(const [x,z,rx,rz] of Object.values(CHAMBERS))t.carve(x,z,rx,rz);
  for(const points of TUNNELS)t.dig(points,3);
  for(const [cx,cz,r] of BORES)t.dig(Array.from({length:13},(_,i)=>[Math.round(cx+Math.cos(i/12*Math.PI*2)*r),Math.round(cz+Math.sin(i/12*Math.PI*2)*r)]),2);
  t.dig([[94,74],[100,83]],2);t.dig([[94,74],[88,66]],2);t.dig([[94,74],[103,68]],2);
  // Out to Bellwater, and down to the Underdark.
  t.dig([[101,14],[110,14]],3);t.dig([[12,84],[2,84]],3);
  t.pool(58,14,8,5);t.pool(42,82,5,3);t.pool(19,70,3,2);
  t.chasm(35,24,4,11);
  // The planks across the flooded gallery and the long drop.
  t.road([[72,11],[58,14],[49,25]]);
  t.road([[46,26],[34,24],[24,19]]);
  t.road([[101,14],[92,11]],{paint:t.path});
  // Somebody's stall by the way in.
  t.stand('tent',98,19,{block:true,over:true});
  for(const [kind,x,z] of [['crate',101,19],['barrel',102,18],['lantern',96,17]])t.stand(kind,x,z,{block:true,shield:true,over:true});
  t.stand('campfire',96,19,{block:true,over:true});
  t.stand('lantern',15,82,{block:true,over:true});
};

const scatter=(t,x,z,roll)=>{
  // Mushrooms that shine gather in damp corners; stone teeth stand anywhere.
  const damp=DAMP(x,z),edge=[[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>t.grid[z+b]?.[x+a]==='#');
  if(edge&&damp>.62&&roll<.16)t.stand('glowcap',x,z,{block:true});
  else if(edge&&roll<.05)t.stand('stalagmite',x,z,{block:true,shield:true});
  else if(roll<.012)t.stand('rubble',x,z,{rough:true,shield:true});
  else if(roll<.017)t.stand('bones',x,z);
  else if(edge&&roll<.2&&damp>.5)t.stand('mushrooms',x,z,{id:'deco-'+x+'-'+z});
};
let damp=null;
const DAMP=(x,z)=>damp(x,z);

export const deeps=buildRegion({
  key:DEEPS,id:'deeps',title:'The Deep Ways',journal:'the Deep Ways',seed:20261301,cols:112,rows:96,base:'rock',
  biome:'cave',underground:true,
  arrival:{x:103,y:14},
  lay:tools=>{damp=tools.noise(5,6);lay(tools);},scatter,
  safe:[{x:100,z:16,r:10}],
  folk:[
    {hubId:'dp-nim',name:'Nim the Delver',x:99,z:17,sprite:'dwarf_m',face:[-1,0],shop:'deeps',
      lines:['Two ways down. The planks over the drop are quick. The low road is wet. Neither is kind.','Buy your rope here. Nobody sells it further on.','Round tunnels, smooth as a pipe? Turn back.'],
      after:['Caravans are asking about the low road again. Good for trade.','You have been all the way down? Sit, sit.']},
    {hubId:'dp-oskar',name:'Oskar Half-Lamp',x:63,z:64,sprite:'elf_m',face:[0,1],
      lines:['I have been lost since spring. I am very good at it now.','Left at the glowing ones. Or was it right.','Something passes under this floor at night. I count to forty and it has gone by.'],
      after:['Still lost. But cheerfully.','I heard the whispering stop. Was that you?']},
  ],
  posts:[
    {id:'cavemouth',name:'The Cave Mouth',x:97,z:11,land:[97,14],place:'The Cave Mouth'},
    {id:'undergate',name:'The Under-gate',x:16,z:81,land:[15,84],place:'The Under-gate'},
  ],
  camps:[
    {id:'warren',name:'The Kobold Warren',place:'warren',scales:true,chest:{x:30,z:51,grade:'wooden',gp:4},
      foes:[['Kobold','Warren Kobold 1',31,55],['Kobold','Warren Kobold 2',37,53],['Kobold','Warren Kobold 3',34,58],['Winged Kobold','Warren Flapper 1',38,57],['Kobold','Warren Kobold 4',29,56],['Winged Kobold','Warren Flapper 2',40,51]]},
    {id:'fungus',name:'The Fungus Grove',place:'grove',scales:true,chest:{x:89,z:50,grade:'wooden',gp:4},
      foes:[['Violet Fungus','Creeping Fungus 1',80,44],['Grick','Grove Grick 1',87,41],['Violet Fungus','Creeping Fungus 2',85,49],['Grick','Grove Grick 2',90,45]]},
    {id:'bores',name:'The Gnawed Ways',place:'gnawed',scales:true,chest:{x:97,z:71,grade:'iron',gp:10},
      foes:[['Carrion Crawler','Bore Crawler 1',92,76],['Grick','Bore Grick',97,77],['Carrion Crawler','Bore Crawler 2',89,72],['Grick Alpha','The Old Borer',99,73]]},
  ],
  chests:[{id:'chest-blind',x:11,z:11,grade:'wooden',gp:5},{id:'chest-cache',x:73,z:87,grade:'wooden',gp:4}],
  sites:{
    gallery:{x:56,z:8,name:'The Flooded Gallery',theme:'underdark',floors:1,side:true,home:'the flooded gallery',
      card:'A flight of steps goes down under the black water and comes up dry somewhere else. One floor.',
      promise:'Clear it: what lives there stops whispering, and it cannot reach into your heads below.',
      done:'The water lies flat. Nothing whispers out of it now.',
      enter:'The steps go down into the water and, against all sense, out into air. Somebody is murmuring ahead.',
      boon:{for:'mind',temp:true,line:'The quiet from the Flooded Gallery goes down with you: temporary hit points for everyone.'}},
    wormholes:{x:101,z:86,name:'The Deep Bore',theme:'underdark',floors:1,side:true,home:'the Gnawed Ways',
      card:'One tunnel goes down instead of round. Its walls are still warm. One floor.',
      promise:'Clear it: the thing below loses the diggers it was using, and is weaker for it.',
      done:'The bore is still. Dust lies on its floor, undisturbed.',
      enter:'The bore drops steeply, round and polished. Whatever cut it was not looking for company.',
      boon:{for:'mind',weaken:.15,line:'Without its diggers the thing below is weaker.'}},
  },
  fires:[{id:'nim',x:96,z:19}],
  wildlife:[{kind:'frog',x:52,z:19,n:4,range:3},{kind:'frog',x:45,z:84,n:3,range:2},{kind:'raccoon',x:66,z:64,n:1,range:3}],
  forage:[['mushrooms',80,50],['mushrooms',90,38],['mushrooms',66,18],['mushrooms',14,88],['mushrooms',48,84],['mushrooms',22,64],['herbs',52,9]],
  places:[
    ['cavemouth','The Cave Mouth',101,14,7,'Cold air comes up out of the dark, steady as breathing.'],
    ['gallery','The Flooded Gallery',58,14,10,'Black water to both walls, and old planks across it.'],
    ['longdrop','The Long Drop',34,24,9,'The floor stops. A plank bridge goes on over nothing you can see the bottom of.'],
    ['grove','The Fungus Grove',84,44,9,'Caps as tall as a child, shining blue. Some of them turn to follow you.'],
    ['warren','The Warren',34,54,8,'Scraps, small fires gone cold, and tripwires at ankle height.'],
    ['gnawed','The Gnawed Ways',96,76,12,'Round tunnels, smooth as the inside of a pipe, looping back on themselves.'],
    ['undergate','The Under-gate',12,84,7,'Two pillars somebody cut long ago. Past them the roof goes up out of sight.'],
  ],
  reserve:['Troglodyte','Troglodyte','Giant Spider','Giant Spider','Kobold','Kobold'],
  meetings:{Troglodyte:'A reek comes round the corner before its owners do. Troglodytes.','Giant Spider':'Silk tightens across the way ahead. Spiders.',Kobold:'Small eyes, many of them, behind the rocks. “Toll!”'},
  quiet:['Water drips somewhere, never quite in time.','A pebble clicks down a shaft and you do not hear it land.','Somebody has chalked an arrow on the wall, then crossed it out.','Far off, stone grinds on stone, and stops.','A draught brings the smell of rain from a long way up.'],
  rescue:{spots:[[98,16],[99,15],[100,16],[101,16],[98,15],[100,15],[101,15],[99,16]],
    text:'Nim finds you by the smell of lamp oil and drags you, one by one, back to the stall.',status:'You wake by Nim’s stall.'},
  exits:[
    {action:'walk-bellwater-caves',name:'the way up',label:'Up, out to Bellwater',square:{x:110,y:14},to:'glasswater-vale',landing:{x:6,y:98},
      status:'You climb toward daylight and come out under the Elderwood.'},
    {action:'walk-underdark',name:'the way down',label:'Down, into the Underdark',square:{x:3,y:84},to:'the-underdark',landing:{x:119,y:52},
      status:'You pass between the cut pillars, and the roof goes up out of sight.'},
  ],
});
