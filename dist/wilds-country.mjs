// The wider country round Glasswater Vale: the city of Bellwater, where the Driftwood stands among its
// neighbours, the Mere it borders, the river Silverrun through it, the Longmeadow plains, the Elderwood and
// Lantern Hill. The old vale keeps its own squares in the north-west; everything here is laid round it.
// Nothing rolls during play.

/** The whole country, and the corner of it the old vale was drawn in. */
import {TOWN_SHOPS} from './town-shops.mjs';
import {colosseumPlan,MASTER} from './colosseum.mjs';
import {SOUTH_FOLK,SOUTH_POST} from './wilds-south.mjs';
export const WORLD_COLS=208,WORLD_ROWS=160;
export const OLD_COLS=80,OLD_ROWS=64;
export const inOldVale=(x,z)=>x<OLD_COLS&&z<OLD_ROWS;

/** The city's bounds, both ends included. */
export const CITY={x0:91,z0:80,x1:176,z1:142};
export const inCity=(x,z)=>x>=CITY.x0&&x<=CITY.x1&&z>=CITY.z0&&z<=CITY.z1;
/** The Driftwood: the house, and the square of street before its door. */
export const TAVERN_HOUSE={x:106,z:109,w:8,d:6};
export const CITY_DOOR={x:109,y:115};
export const CITY_ARRIVAL={x:109,z:116};
export const MERE_ISLE={x:58,z:111,r:4};

const RIVER=[[157,4],[153,15],[143,25],[141,40],[133,54],[135,67],[128,77],[124,89],[117,98],[108,102],[97,104],[87,106]];
/** Squares to the middle of the Silverrun. */
function riverFar(x,z){
  let best=Infinity;
  for(let i=1;i<RIVER.length;i++){
    const [ax,az]=RIVER[i-1],[bx,bz]=RIVER[i],dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    best=Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t));
  }
  return best;
}
export const onRiver=(x,z)=>riverFar(x,z)<3;

export const COUNTRY_PLACES=[
  ['bellwater','Driftwood Lane',109,117,7,'Bellwater at last: red roofs, the smell of bread, and a sign swinging over a door you know. The Driftwood is one house among a hundred, and warmer than most.'],
  ['colosseum','The Colosseum',134,125,7,'Raked sand, tiers of old stone and two banners, one blue, one red. A dwarf with a brass whistle looks you over and asks who you mean to fight.'],
  ['square','Market Square',136,108,8,'Striped awnings crowd round a fountain. Somebody is selling lamp oil and somebody else is swearing it is not.'],
  ['belltower','The Bell Tower',155,108,7,'The bell the city is named for hangs high under a green spire. Its hum is in the cobbles.'],
  ['quay','Lake Quay',92,118,7,'Stone steps go down into the Mere. Boats nudge the piers, and the far shore is all pines.'],
  ['lantern','Lantern Hill',168,132,9,'From up here the whole country is laid out at once: roofs, river, lake, the long green plains, and the white teeth of the mountains behind.'],
  ['bridge','Millbridge',122,94,5,'The Silverrun goes under the arch brown and quick, on its way to the Mere.'],
  ['mere','Bellwater Mere',64,108,22,'A broad bright lake. The city’s roofs stand upside down along its eastern edge.'],
  ['islet','Chapel Isle',MERE_ISLE.x,MERE_ISLE.z,5,'A roofless chapel stands among birches. Somebody still leaves flowers.'],
  ['northroad','The North Road',147,72,7,'Cart ruts run out of the city into grass that goes on until it becomes sky.'],
  ['longmeadow','Longmeadow',108,52,18,'Wheat, pasture and wildflowers in long bands, and the wind going over all of it.'],
  ['windmill','Gannet’s Mill',104,28,7,'The sails turn slowly, grumbling. Flour dusts the grass for twenty paces round.'],
  ['farms','Orchard Farms',166,50,14,'Low red farmhouses among their fields. A dog barks once and thinks better of it.'],
  ['riverhead','Silverrun Head',157,9,8,'The river comes out of the mountain already in a hurry.'],
  ['elderwood','The Elderwood',20,100,18,'Oaks older than the city close overhead. The path is narrow and the light is green.'],
  ['shrine','The Mossy Shrine',18,104,6,'A stone figure with no face holds out both hands. There are coins in them nobody has dared to take.'],
  ['woodcutters','Woodcutters’ Rest',30,132,6,'Stacked logs, a cold saw pit, and a kettle still warm on the stones.'],
  ['hideout','Thornwood Hideout',24,148,8,'Cut brush walls a hollow. The voices inside stop, then start again, lower.'],
  ['eastwood','Eastwood',192,108,18,'Birdsong, bracken, and a cart track nobody has used since spring.'],
];

export const TOWNSFOLK=[
  {hubId:'bw-maud',name:'Maud the Baker',x:118,z:115,sprite:'elf_f',face:[0,1],shop:'bakery',
    lines:['Loaves are two coppers. Gossip is free and fresher.','The Driftwood takes a dozen of mine every morning.','Mind the river steps, they’re slick with flour from the mill.']},
  {hubId:'bw-tobin',name:'Tobin the Ferryman',x:94,z:122,sprite:'dwarf_m',face:[-1,0],
    lines:['Take a boat if you like. She always drifts home.','Chapel Isle’s the quiet place. Nobody goes but me and the herons.','Moonfish rise in the Mere after dark, out where it’s deep.']},
  {hubId:'bw-ilse',name:'Ilse the Lamplighter',x:133,z:112,sprite:'elf_f',face:[1,0],
    lines:['Two hundred lamps, and somebody has to love every one.','Go up Lantern Hill at dusk. You’ll thank me.','I saw lights in the Thornwood again. Not mine.']},
  {hubId:'bw-fenn',name:'Fenn the Crier',x:140,z:104,sprite:'elf_m',face:[0,1],
    lines:['Hear ye! Nothing whatsoever has happened since Tuesday!','Bandits in the Elderwood! Stay to the road!','The bell rings at noon, or when I lose a wager.']},
  // The shopkeepers along High Street, and the healer at the church door (town-shops.mjs).
  {hubId:'bw-brannoc',name:'Brannoc the Smith',x:127,z:115,sprite:'dwarf_m',face:[0,1],shop:'smithy',
    lines:['Mind the sparks. Everything on the rack is true and sharp.','Bring me a dent and I’ll bring you a hammer.','A blade is a promise. I don’t buy other people’s.']},
  {hubId:'bw-pim',name:'Pim the Storekeeper',x:153,z:115,sprite:'elf_m',face:[0,1],shop:'general',
    lines:['Rope, lamps, oil. You never want them until you want them badly.','Monster bits? Round the back. No, here is fine.','Buy two torches. The first always gets wet.']},
  {hubId:'bw-nettle',name:'Nettle the Apothecary',x:159,z:115,sprite:'elf_f',face:[0,1],shop:'apothecary',
    lines:['Red for mending, green for trouble. Don’t mix your pockets.','If it smokes, put it down gently.','Sorrel and I were girls together. She still owes me a jar.']},
  {hubId:'bw-ysolde',name:'Ysolde of the Curios',x:165,z:115,sprite:'elf_f',face:[0,1],shop:'curios',
    lines:['Everything here chose to be here. Some of it may choose you.','No refunds on anything that hums.','I had a second wand like that. Had.']},
  {hubId:'bw-aldous',name:'Brother Aldous',x:158,z:106,sprite:'elf_m',face:[0,1],shop:'chapel',
    lines:['The door is open, and so are the bandages.','Sit a moment. The bell will not mind.','I patch up whoever walks in. Walking in is the hard part.']},
  // The Colosseum's keeper, who takes the challenges (colosseum.mjs).
  {hubId:MASTER.hubId,name:'Varro, Master of Games',x:MASTER.x,z:MASTER.z,sprite:'dwarf_m',face:[0,1],arena:true,
    lines:['Blue gate or red? Name who you mean to fight.','Nobody dies on my sand. Pride is another matter.','Put your coin where your sword is.']},
  // Thistledown, down the south road (wilds-south.mjs).
  ...SOUTH_FOLK,
];

export const COUNTRY_CAMPS=[
  {id:'thornwood',name:'Thornwood Hideout',place:'hideout',chest:{x:19,z:151,grade:'wooden',gp:4},
    foes:[['Bandit','Thornwood Lookout',24,146],['Bandit','Thornwood Cutpurse',21,148],['Wolf','Thornwood Hound',26,149],['Bandit','Thornwood Bowman',22,151]]},
];
export const COUNTRY_CHESTS=[{id:'chest-chapel',x:MERE_ISLE.x,z:MERE_ISLE.z-2,grade:'wooden',gp:3}];
export const COUNTRY_FIRES=[{id:'woodcutters',x:31,z:134},{id:'hideout',x:23,z:149}];
export const COUNTRY_BOATS=[{id:'quay-a',x:82,z:119},{id:'quay-b',x:81,z:122},{id:'quay-c',x:85,z:94}];

export const COUNTRY_WILDLIFE=[
  {kind:'duck',x:84,z:100,n:4,range:4,swims:true},{kind:'duck',x:66,z:118,n:3,range:4,swims:true},{kind:'duck',x:120,z:94,n:2,range:2,swims:true},
  {kind:'heron',x:MERE_ISLE.x+2,z:MERE_ISLE.z+2,n:1,range:1},
  {kind:'frog',x:88,z:90,n:3,range:3},{kind:'frog',x:139,z:35,n:2,range:3},
  {kind:'deer',x:96,z:36,n:4,range:8},{kind:'deer',x:186,z:62,n:3,range:6},{kind:'deer',x:32,z:92,n:3,range:5},{kind:'deer',x:196,z:126,n:2,range:5},
  {kind:'rabbit',x:118,z:56,n:4,range:8},{kind:'rabbit',x:172,z:28,n:4,range:8},{kind:'rabbit',x:120,z:150,n:3,range:5},
  {kind:'fox',x:30,z:118,n:1,range:6},{kind:'fox',x:190,z:36,n:1,range:6},{kind:'raccoon',x:28,z:134,n:2,range:4},
  {kind:'cat',x:118,z:120,n:1,range:2},{kind:'cat',x:152,z:112,n:1,range:4},{kind:'dog',x:134,z:116,n:1,range:5},{kind:'dog',x:96,z:125,n:1,range:3},
  {kind:'chicken',x:112,z:46,n:4,range:3},{kind:'chicken',x:164,z:52,n:3,range:3},{kind:'chicken',x:128,z:136,n:3,range:2},
];

/** Where a signpost can take a hero: its post, the squares they arrive about, and the place to have found first. */
export const WAYPOSTS=[
  {id:'driftwood',name:'the Driftwood',x:112,z:115,land:[110,116]},
  // Only the Driftwood is known from the start: anywhere else is painted on once somebody has walked there.
  {id:'square',name:'Market Square',x:131,z:112,land:[132,111],place:'Market Square'},
  {id:'colosseum',name:'the Colosseum',x:129,z:119,land:[131,118],place:'The Colosseum'},
  {id:'lantern',name:'Lantern Hill',x:162,z:130,land:[161,132],place:'Lantern Hill'},
  {id:'quay',name:'Lake Quay',x:93,z:115,land:[93,117],place:'Lake Quay'},
  {id:'mill',name:'Gannet’s Mill',x:108,z:34,land:[108,35],place:'Gannet’s Mill'},
  {id:'trailhead',name:'the Trailhead',x:73,z:54,land:[72,55],place:'The Trailhead'},
  {id:'landing',name:"Perrin's Landing",x:36,z:49,land:[37,49],place:"Perrin's Landing"},
  {id:'woods',name:'Woodcutters’ Rest',x:27,z:130,land:[28,130],place:'Woodcutters’ Rest'},
  SOUTH_POST,
];

/** Where the hill with the view stands, how high, and its two flights. */
export const HILL={x0:160,z0:124,x1:176,z1:140,ft:10};

const PINE_WALL=3;

/**
 * Lay the country out into the vale's own grids. `kit` is the vale's ground and the tools it was made with.
 */
export function layCountry(kit){
  const {grid,water,shallow,planks,path,sand,solid,slow,cover,taken,keep,scenery,platforms,random,ragged,grove,cellKey,each,stand,clearing,dry}=kit;
  const COLS=WORLD_COLS,ROWS=WORLD_ROWS;
  const cobble=new Set(),field=new Set(),built=new Set(),bridges=new Set(),buildings=[];
  const inside=(x,z)=>x>=0&&z>=0&&x<COLS&&z<ROWS;
  const rock=(x,z)=>grid[z]?.[x]==='#';
  const wet=id=>water.has(id)||shallow.has(id);

  // The northern range stands higher east of the old vale.
  each(OLD_COLS,0,COLS-1,12,(x,z)=>{if(z<2+Math.floor(ragged(x*2,z)*3)+Math.floor(ragged(x,z+40)*3))grid[z][x]='#';});

  // ---------- water ----------
  const mere=(x,z)=>Math.min(Math.hypot((x-63)/25,(z-108)/20),Math.hypot((x-80)/10,(z-101)/9))+(ragged(x,z)-.5)*.2;
  const isle=(x,z)=>Math.hypot(x-MERE_ISLE.x,z-MERE_ISLE.z)+(ragged(x*3,z*3)-.5)*1.4<MERE_ISLE.r;
  each(36,82,CITY.x0-1,132,(x,z)=>{
    const far=mere(x,z);
    if(far<1&&!isle(x,z))(far<.86?water:shallow).add(cellKey(x,z));
  });
  each(MERE_ISLE.x-7,MERE_ISLE.z-7,MERE_ISLE.x+7,MERE_ISLE.z+7,(x,z)=>{
    const id=cellKey(x,z);
    if(isle(x,z)||!water.has(id))return;
    if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>isle(x+dx,z+dz))){water.delete(id);shallow.add(id);}
  });
  each(80,2,162,112,(x,z)=>{
    const far=riverFar(x,z),id=cellKey(x,z);
    if(far>=2.9+(ragged(x*2,z*2)-.5)*.7)return;
    if(z<6&&far>2)return;
    grid[z][x]='.';
    if(far<1.7){shallow.delete(id);water.add(id);}else if(!water.has(id))shallow.add(id);
  });
  // Sand along the banks outside the city.
  each(0,0,COLS-1,ROWS-1,(x,z)=>{
    const id=cellKey(x,z);
    if(rock(x,z)||wet(id)||inOldVale(x,z)||inCity(x,z))return;
    if([[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dz])=>shallow.has(cellKey(x+dx,z+dz))))sand.add(id);
  });

  /** A square of street or road; over water it becomes a bridge. */
  const pave=(x,z,set)=>{
    if(!inside(x,z)||rock(x,z))return;
    const id=cellKey(x,z);
    sand.delete(id);keep.add(id);
    if(wet(id)){water.delete(id);shallow.delete(id);planks.add(id);bridges.add(id);cobble.add(id);return;}
    set.add(id);
  };
  const street=(x0,z0,x1,z1)=>each(x0,z0,x1,z1,(x,z)=>pave(x,z,cobble));

  // ---------- the city's streets ----------
  street(91,116,176,118);   // High Street
  street(91,93,176,95);     // Mill Street, over Millbridge
  street(91,131,157,132);   // South Street
  street(91,84,93,138);     // the quay
  street(100,84,101,140);   // West Walk
  street(122,110,123,142);  // Baker's Alley
  street(146,78,148,142);   // Gate Street
  street(129,101,143,115);  // the market
  street(149,108,160,110);  // the church walk

  // Piers out into the Mere.
  const pier=(x0,z0,x1,z1)=>each(x0,z0,x1,z1,(x,z)=>{
    const id=cellKey(x,z);
    if(wet(id)){water.delete(id);shallow.delete(id);planks.add(id);}else cobble.add(id);
    keep.add(id);sand.delete(id);
  });
  pier(80,120,90,121);pier(83,96,90,97);

  // ---------- the roads and trails ----------
  const road=(width,set,...points)=>{
    for(let i=1;i<points.length;i++){
      let [x,z]=points[i-1];const [bx,bz]=points[i];
      while(x!==bx||z!==bz){
        const dx=Math.sign(bx-x),dz=Math.sign(bz-z),ax=Math.abs(bx-x),az=Math.abs(bz-z);
        if(dx&&(!dz||random()<ax/(ax+az)))x+=dx;else z+=dz;
        each(x,z,x+width-1,z+width-1,(u,v)=>pave(u,v,set));
      }
    }
  };
  road(2,path,[146,79],[141,66],[124,60],[104,59],[90,58],[78,57],[71,56]);   // the North Road, to the old vale
  road(2,path,[104,59],[103,44],[106,34]);                                     // to the mill
  road(2,path,[141,66],[158,58],[166,48],[178,36],[196,30]);                   // to the farms
  road(2,path,[141,66],[146,46],[150,30],[154,14]);                            // up to the river's head
  road(2,path,[176,117],[190,116],[198,104],[194,90],[186,62]);                // Eastwood
  road(2,path,[147,142],[146,150],[120,152],[92,150],[60,148],[40,142],[30,134],[24,147]);  // round the south
  road(2,path,[30,134],[22,122],[18,108],[24,90],[18,74],[12,60],[11,55]);     // through the Elderwood

  // ---------- houses ----------
  const clear=(x,z)=>{
    const id=cellKey(x,z);
    return inside(x,z)&&grid[z][x]==='.'&&!wet(id)&&!cobble.has(id)&&!path.has(id)&&!planks.has(id)&&!taken.has(id)&&!keep.has(id)&&
      !(x>=HILL.x0-3&&x<=HILL.x1&&z>=HILL.z0-3&&z<=HILL.z1);
  };
  const fits=(x,z,w,d)=>{
    for(let v=z;v<z+d;v++)for(let u=x;u<x+w;u++)if(!clear(u,v))return false;
    for(let v=z-1;v<=z+d;v++)for(let u=x-1;u<=x+w;u++)if(built.has(cellKey(u,v)))return false;
    return true;
  };
  /** Stand a building: its squares are walls, to feet and to sight. */
  const build=entry=>{
    const {x,z,w,d}=entry;
    each(x,z,x+w-1,z+d-1,(u,v)=>{const id=cellKey(u,v);grid[v][u]='#';built.add(id);taken.add(id);keep.delete(id);sand.delete(id);});
    buildings.push({storeys:2,roof:'red',wall:'cream',kind:'house',chimney:true,...entry});
  };
  // The landmarks first.
  build({...TAVERN_HOUSE,kind:'tavern',roof:'red',wall:'ochre'});
  build({x:152,z:99,w:9,d:7,kind:'church',roof:'slate',wall:'stone',chimney:false});
  build({x:162,z:101,w:3,d:3,kind:'tower',roof:'green',wall:'stone',chimney:false});
  // High Street's shops, and what stands out front of each to say what it is.
  for(const [shop,{house}] of Object.entries(TOWN_SHOPS))if(house&&house.z<ROWS)build({...house,kind:'shop',shop});
  for(const [kind,x,z] of [['breadtable',115,115],['rack',124,115],['anvil',125,115],['forge',128,115],['barrel',150,115],['crate',151,115],
    ['phials',156,115],['orb',162,115]])stand(kind,x,z,{block:true,over:true});
  build({x:102,z:25,w:4,d:4,kind:'mill',roof:'orange',wall:'white',chimney:false});
  for(const [x,z,w,d,roof] of [[110,40,5,3,'red'],[117,44,4,3,'orange'],[161,44,6,4,'red'],[170,54,4,3,'orange'],
    [156,58,5,3,'red'],[184,26,5,4,'red'],[190,34,4,3,'slate']])build({x,z,w,d,roof,wall:'white',storeys:1,kind:'farm'});
  build({x:32,z:127,w:5,d:3,roof:'slate',wall:'timber',storeys:1,kind:'cabin'});
  // Room before the Driftwood's door, and for the people who stand about.
  clearing(CITY_ARRIVAL.x,CITY_ARRIVAL.z+1,3);
  for(const person of TOWNSFOLK)if(!person.arena)clearing(person.x,person.z,1);
  for(const post of WAYPOSTS)if(post.id!=='colosseum')clearing(post.x,post.z,1);
  // Then the town: houses wherever one fits beside a street, and a second row behind.
  const touches=(x,z,w,d,reach)=>{
    for(let v=z-reach;v<z+d+reach;v++)for(let u=x-reach;u<x+w+reach;u++)if(cobble.has(cellKey(u,v)))return true;
    return false;
  };
  const roofs=['red','red','red','orange','orange','slate','slate'],walls=['cream','cream','white','ochre','rose','stone'];
  const pick=list=>list[Math.floor(random()*list.length)];
  for(const [reach,tries] of [[1,2600],[3,900]])for(let i=0;i<tries;i++){
    const x=CITY.x0+Math.floor(random()*(CITY.x1-CITY.x0-4)),z=CITY.z0+4+Math.floor(random()*(CITY.z1-CITY.z0-8));
    const long=4+Math.floor(random()*3),short=3+Math.floor(random()*2),turned=random()<.3;
    const w=turned?short:long,d=turned?long:short;
    if(!fits(x,z,w,d)||!touches(x,z,w,d,reach))continue;
    build({x,z,w,d,roof:pick(roofs),wall:pick(walls),storeys:random()<.35?1:2,chimney:random()<.7});
  }

  // ---------- what stands in the city ----------
  const block=(kind,x,z,w,d,extra={})=>{
    if(!stand(kind,x,z,{block:true,over:true,...extra}))return;
    each(x,z,x+w-1,z+d-1,(u,v)=>{solid.add(cellKey(u,v));taken.add(cellKey(u,v));});
  };
  block('fountain',135,107,3,3);
  for(const [x,z,tone] of [[130,103,0],[134,102,1],[139,102,2],[141,107,3],[130,108,2],[139,113,0]])block('stall',x,z,2,1,{tone,wide:2});
  for(const [x,z] of [[132,103],[141,103],[132,108]])stand('crate',x,z,{block:true,shield:true,over:true});
  for(const [x,z] of [[136,102],[142,108],[141,113]])stand('barrel',x,z,{block:true,shield:true,over:true});
  // The Driftwood's own casks, by its door.
  for(const [x,z] of [[106,115],[107,115],[113,115]])stand('barrel',x,z,{block:true,shield:true,over:true});
  // Lamps along the streets, on the pavement's edge.
  for(let x=CITY.x0+6;x<CITY.x1;x+=9)for(const z of [115,119,92,96,130]){
    if(clear(x,z))stand('streetlamp',x,z,{block:true});
  }
  for(let z=CITY.z0+6;z<CITY.z1;z+=10)for(const x of [99,145,149]){
    if(clear(x,z))stand('streetlamp',x,z,{block:true});
  }
  for(const [x,z] of [[94,89],[94,104],[94,128]])stand('streetlamp',x,z,{block:true,over:true});
  // The trailhead keeps the old vale's own signpost.
  for(const post of WAYPOSTS)if(post.id!=='trailhead'&&post.id!=='colosseum'&&post.z<ROWS){
    const id=cellKey(post.x,post.z);
    scenery.push({kind:'signpost',x:post.x,z:post.z});solid.add(id);taken.add(id);
  }

  // ---------- Lantern Hill ----------
  const hill=[],flights=[
    // Climbing south up its north face, and east up its west.
    {x:165,z:122,way:'s',cells:[[165,122,2.5],[166,122,2.5],[165,123,7.5],[166,123,7.5]]},
    {x:158,z:131,way:'e',cells:[[158,131,2.5],[158,132,2.5],[159,131,7.5],[159,132,7.5]]},
  ];
  const lift=(x,z,entry)=>{const id=cellKey(x,z);grid[z][x]='.';hill.push({x,z,...entry});taken.add(id);sand.delete(id);};
  each(HILL.x0,HILL.z0,HILL.x1,HILL.z1,(x,z)=>{
    // The corners are rounded off.
    const cx=Math.min(x-HILL.x0,HILL.x1-x),cz=Math.min(z-HILL.z0,HILL.z1-z);
    if(cx+cz<2)return;
    lift(x,z,{ft:HILL.ft});keep.add(cellKey(x,z));
    if(!solid.has(cellKey(x,z)))taken.delete(cellKey(x,z));
  });
  for(const flight of flights)for(const [x,z,ft] of flight.cells){
    lift(x,z,{ft,way:flight.way,kind:'stairs'});cobble.add(cellKey(x,z));
  }
  for(const flight of flights){
    const [first]=flight.cells,back=flight.way==='s'?[0,-1]:[-1,0];
    for(let k=1;k<=2;k++)for(const [x,z] of flight.cells){
      const u=(flight.way==='s'?x:first[0])+back[0]*k,v=(flight.way==='s'?first[1]:z)+back[1]*k;
      keep.add(cellKey(u,v));
    }
  }
  platforms.push({kind:'floor',name:'the top of Lantern Hill',cells:hill});
  for(const [x,z] of [[164,127],[170,126],[174,131]])stand('lantern',x,z,{block:true,over:true});
  for(const [x,z] of [[163,129],[163,133],[167,126]])stand('log',x,z,{rough:true,over:true});
  for(const [x,z] of [[173,137],[171,138],[175,135],[170,128],[174,127]])stand('blossom',x,z,{block:true,over:true});
  for(let i=0;i<40;i++){
    const x=HILL.x0+1+Math.floor(random()*15),z=HILL.z0+1+Math.floor(random()*15);
    if(!taken.has(cellKey(x,z)))stand('flowers',x,z,{over:true});
  }

  // ---------- the isle, the shrine, the camps ----------
  block('chapel',MERE_ISLE.x-1,MERE_ISLE.z,1,1);
  for(const [x,z] of [[MERE_ISLE.x-3,MERE_ISLE.z],[MERE_ISLE.x+2,MERE_ISLE.z-1],[MERE_ISLE.x+1,MERE_ISLE.z+2]])stand('blossom',x,z,{block:true});
  clearing(18,104,3);clearing(30,132,4);clearing(24,148,5);
  stand('statue',18,102,{block:true,over:true});
  for(const [x,z] of [[15,102],[21,102],[15,106],[21,106]])stand('menhir',x,z,{block:true,shield:true});
  for(const [x,z] of [[27,133],[28,133],[36,131],[36,132]])stand('log',x,z,{rough:true,shield:true,over:true});
  for(const [x,z] of [[26,136],[34,136],[38,128]])stand('stump',x,z,{rough:true,over:true});
  stand('campfire',31,134,{block:true,over:true});
  stand('campfire',23,149,{block:true,over:true});
  for(const [x,z] of [[18,146],[27,152]])stand('tent',x,z,{block:true,over:true});
  for(const [x,z] of [[21,145],[28,147],[26,153]])stand('crate',x,z,{block:true,shield:true,over:true});

  // ---------- the plains' fields ----------
  for(const [x0,z0,x1,z1,crop] of [[108,45,125,55,'wheat'],[84,30,96,44,'wheat'],[150,34,162,42,'wheat'],[168,58,184,70,'wheat'],
    [176,40,192,48,'furrow'],[112,22,128,34,'furrow'],[86,66,104,76,'wheat']]){
    each(x0,z0,x1,z1,(x,z)=>{
      const id=cellKey(x,z);
      if(!clear(x,z)||sand.has(id))return;
      field.add(id);
      if(crop==='wheat'&&random()<.85)scenery.push({kind:'wheat',x,z});
      taken.add(id);
    });
    // Hedges along the north and west of each.
    for(let x=x0-1;x<=x1;x++)if(random()<.7&&clear(x,z0-1))stand('bush',x,z0-1,{rough:true,shield:true});
    for(let z=z0;z<=z1;z++)if(random()<.7&&clear(x0-1,z))stand('bush',x0-1,z,{rough:true,shield:true});
  }
  for(const [x,z] of [[127,47],[127,49],[165,38],[97,40]])stand('haystack',x,z,{block:true,shield:true});

  // ---------- woods, grass and stones ----------
  const near=(x,z,cx,cz,rx,rz=rx)=>Math.hypot((x-cx)/rx,(z-cz)/rz)<1;
  const wooded=(x,z)=>x<44&&z>=OLD_ROWS||z>=147&&!inCity(x,z)||x>=182&&z>=78||near(x,z,54,140,30,16)||near(x,z,194,104,24,34)||
    near(x,z,60,74,14,10)||near(x,z,190,16,22,11);
  each(0,0,COLS-1,ROWS-1,(x,z)=>{
    const id=cellKey(x,z);
    if(inOldVale(x,z)||!dry(x,z)||keep.has(id)||taken.has(id)||sand.has(id)||cobble.has(id)||field.has(id))return;
    const rim=Math.min(x,COLS-1-x,ROWS-1-z),n=grove(x,z),roll=random();
    const low=x>COLS-7||z>ROWS-7;
    if(rim<2||rim<PINE_WALL+1&&roll<.6){stand(roll<.5?'pine':'oak',x,z,{block:true,big:!low&&roll<.3,low});return;}
    if(inCity(x,z)){
      // Yards and gardens: flowers and the odd tree, never so thick as to close a way.
      const lonely=[[1,0],[-1,0],[0,1],[0,-1]].every(([dx,dz])=>!built.has(cellKey(x+dx,z+dz))&&!cobble.has(cellKey(x+dx,z+dz)));
      if(lonely&&roll<.07)stand(roll<.04?'blossom':'oak',x,z,{block:true});
      else if(roll<.15)stand('flowers',x,z);else if(roll<.19)stand('bush',x,z,{rough:true,shield:true});else if(roll<.3)stand('tuft',x,z);
    }else if(wooded(x,z)){
      if(n>.4&&roll<.45)stand(roll<.25?'pine':'oak',x,z,{block:true,big:roll<.08,low:x>COLS-20||z>ROWS-10});
      else if(roll<.06)stand(roll<.03?'bush':'fern',x,z,{rough:true,shield:roll<.03});
      else if(roll<.075)stand('stump',x,z,{rough:true});
      else if(roll<.085)stand('boulder',x,z,{block:true,shield:true});
      else if(roll<.16)stand('tuft',x,z);
    }else if(z<22){
      // Foothills.
      if(n>.55&&roll<.25)stand(roll<.18?'pine':'deadtree',x,z,{block:true});
      else if(roll<.06)stand('boulder',x,z,{block:true,shield:true});
      else if(roll<.14)stand('tuft',x,z);
    }else{
      // Open grass, in drifts of flowers, with copses and the grey stones the slopes are strewn with.
      if(n>.74&&roll<.28)stand(roll<.18?'oak':roll<.24?'pine':'blossom',x,z,{block:true,big:roll<.06});
      else if(roll<.008)stand('boulder',x,z,{block:true,shield:true});
      else if(roll<.02)stand('bush',x,z,{rough:true,shield:true});
      else if(n<.34&&roll<.14)stand('flowers',x,z);
      else if(roll<.1)stand('tuft',x,z);
    }
  });

  // ---------- the Colosseum ----------
  // Laid last, over whatever had gone up there, so that the rest of the town and country stay where they were.
  // It is walls to feet and to sight like a house, but it is drawn by colosseum-art.mjs.
  const arena=colosseumPlan(),site=new Set([...arena.walls,...arena.sand,...arena.paving].map(({x,z})=>cellKey(x,z)));
  for(let i=buildings.length-1;i>=0;i--){
    const {x,z,w,d}=buildings[i];
    let near=false;
    each(x-1,z-1,x+w,z+d,(u,v)=>{near||=site.has(cellKey(u,v));});
    if(!near)continue;
    each(x,z,x+w-1,z+d-1,(u,v)=>{const id=cellKey(u,v);grid[v][u]='.';built.delete(id);taken.delete(id);});
    buildings.splice(i,1);
  }
  for(let i=scenery.length-1;i>=0;i--)if(site.has(cellKey(scenery[i].x,scenery[i].z)))scenery.splice(i,1);
  for(const id of site){for(const set of [solid,slow,cover,sand,cobble])set.delete(id);taken.add(id);}
  for(const {x,z} of arena.walls){grid[z][x]='#';built.add(cellKey(x,z));}
  for(const {x,z} of arena.sand)sand.add(cellKey(x,z));
  for(const {x,z} of arena.paving)cobble.add(cellKey(x,z));
  const post=WAYPOSTS.find(entry=>entry.id==='colosseum');
  scenery.push({kind:'signpost',x:post.x,z:post.z});solid.add(cellKey(post.x,post.z));

  const forage=[['berries',96,62],['berries',97,63],['berries',40,88],['berries',41,89],['berries',184,96],['berries',122,148],['berries',123,149],
    ['mushrooms',14,92],['mushrooms',15,93],['mushrooms',33,112],['mushrooms',196,132],['mushrooms',52,140],
    ['herbs',98,20],['herbs',146,26],['herbs',21,118],['herbs',188,74],['herbs',MERE_ISLE.x+1,MERE_ISLE.z-2]];
  return {cobble,field,built,bridges,buildings,forage};
}
