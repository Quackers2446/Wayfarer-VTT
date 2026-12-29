// The Crystal Hollows: one cave system round a great cylindrical cavern, where a crystal spire and its
// reflection meet at a ruby. The side caves are roamed for resonance shards; the seal on the heart
// cavern opens when enough of them have been found. It returns the same shape as any other floor.
import {GENERATOR_VERSION,column,muster,random,stock} from './dungeon-generator.mjs';
import {chestGrade,seeded} from './delve-loot.mjs';
import {planGuard} from './delve-guards.mjs';
import {planSurge,SURGES} from './dungeon-surges.mjs';
import {furnishing,noise,SHARDS_NEEDED} from './dungeon-open.mjs';

/** Monster Manual stat blocks, and the crystal dragons from Fizban's Treasury. */
export const crystalMonsters=[
  {name:'Kobold',cr:.125,ranged:true},{name:'Winged Kobold',cr:.25,ranged:true},{name:'Flying Sword',cr:.25},
  {name:'Darkmantle',cr:.5},{name:'Piercer',cr:.5},{name:'Dust Mephit',cr:.5},{name:'Cockatrice',cr:.5},
  {name:'Animated Armor',cr:1},{name:'Duergar',cr:1,ranged:true,boss:'The Claim-Jumper'},
  {name:'Gargoyle',cr:2,boss:'The Faceted Sentinel'},{name:"Will-o'-Wisp",cr:2},
  {name:'Crystal Dragon Wyrmling',cr:2,boss:'The Glimmer'},
  {name:'Basilisk',cr:3,boss:'The Stone-Gazer'},{name:'Helmed Horror',cr:4,boss:'The Hollow Knight'},
  {name:'Xorn',cr:5,boss:'The Gem-Glutton'},{name:'Bulette',cr:5,size:'L',boss:'The Delver'},
  {name:'Umber Hulk',cr:5,size:'L',boss:'The Shatterer'},{name:'Earth Elemental',cr:5,size:'L',boss:'The Living Vein'},
  {name:'Roper',cr:5,size:'L',boss:'The False Stalagmite'},{name:'Galeb Duhr',cr:6,boss:'The Chiming Stone'},
  {name:'Young Crystal Dragon',cr:5,size:'L',boss:'The Prism Wyrm',lordOnly:true},
  {name:'Adult Crystal Dragon',cr:12,size:'H',boss:'The Heart Wyrm',lordOnly:true},
];
export const crystalSleepers=[
  {name:'Crystal Dragon Wyrmling',cr:2,nickname:'The Dreaming Wyrmling',upTo:4},
  {name:'Young Crystal Dragon',cr:5,size:'L',nickname:'The Sleeper in the Geode'},
];

const beasts=['Darkmantle','Piercer','Cockatrice','Basilisk','Bulette','Umber Hulk','Xorn','Roper'];
const miners=['Kobold','Winged Kobold','Duergar','Dust Mephit'];
const wardens=['Flying Sword','Animated Armor','Gargoyle','Helmed Horror',"Will-o'-Wisp",'Galeb Duhr'];

/** The places that hold a shard. A floor has five of these six, and any three break the seal. */
export const crystalEvents=[
  {type:'den',name:'The Gem-Eater’s Burrow',band:beasts,fight:'elite',
    text:'Half-chewed geodes litter the floor, and the walls are scored by something that digs.',
    lead:'Something down there eats gemstones like bread. It will have swallowed a shard without noticing.',
    scene:'They are squabbling over a split geode, crunching what falls out.',won:'Among the broken stone, a singing shard answers your touch.'},
  {type:'caravan',name:'The Trapped Prospectors',band:miners,fight:'fight',
    text:'Picks and lanterns lie dropped about. Someone is still alive in there, and not alone.',
    lead:'Claim-jumpers took a prospecting crew. The foreman had a shard sewn into her coat.',
    scene:'Claim-jumpers are dividing the gems while their prisoner watches from a cage.',won:'The foreman presses a singing shard into your hand.'},
  {type:'beacons',name:'The Three Silent Lamps',band:wardens,fight:'fight',
    text:'Three cold bowls of old bronze stand before a crystal that has stopped singing.',
    lead:'The old keepers lit three lamps to hear the crystal sing. Light all three and it gives up what it holds.',
    scene:'Old guardians stand motionless around lamps that went out long ago.',won:'As the third flame catches, the crystal rings and lets fall a shard.'},
  {type:'watch',name:'The Poachers’ Camp',fight:'puzzle',
    text:'Bedrolls, a low fire, sacks of chipped crystal and a strongbox. Somebody is snoring.',
    lead:'Gem poachers lifted a shard and locked it in their strongbox. They sleep heavily, I hear.',
    won:'Under the lid, wrapped in felt, a singing shard hums in your hand.'},
  {type:'colossus',name:'The Sealed Warden',
    text:'A warden twice your height stands sealed in clear crystal, a shard of light held to its chest.',
    lead:'One warden let the crystal grow over him rather than leave his post. He is still holding his shard.',
    won:'The crystal falls away. The warden’s shard is yours.'},
  {type:'hoard',name:'The Wyrm in the Geode',
    text:'A small dragon of living crystal sleeps curled round a heap of offerings, chiming softly as it breathes.',
    lead:'A young dragon sleeps on an offering pile with a shard in it. Do not wake it unless you mean to.',
    won:'You have the shard. It is still warm from the wyrm.'},
];

export const crystalRoad=[
  {kind:'ambush',name:'Ambush from the roof',band:beasts,text:'What looked like a stalactite moves. Something has been waiting overhead.'},
  {kind:'ambush',name:'Claim-jumpers',band:miners,text:'Lanterns are unshuttered all at once. This gallery is taken, they say.'},
  {kind:'tracks',name:'Scratches in the dust',band:wardens,text:'Something heavy has been dragged through the glittering dust, and not long ago. Its trail leads round the next bend.',
    left:'Whatever made the marks is behind you now.'},
  // The same two troubles as any open country, told the way they happen underground.
  {kind:'blizzard',name:'The song rises',text:'The crystals begin to hum, then to shriek, and the sound is coming down the tunnel toward you.',
    damage:'thunder',cause:'the song',hurt:' is shaken',pushed:['Into the song','You walk into it. '],
    calm:['Out of the din','a fold of dead rock deadens it until the song passes. Nobody is the worse.'],
    poor:['A ringing hour','An hour of it in your teeth and bones. Everyone is shaken.']},
  {kind:'stranger',name:'A lost gem-cutter',text:'Someone sits against the wall with a dead lantern, too turned around to stand but not too turned around to wave.',
    left:'You leave the gem-cutter to the dark.',vague:'The answer goes round in circles, and is no use to anyone.'},
  {kind:'sledge',name:'A half-buried ore cart',text:'The wheel of an ore cart sticks out of a fall of broken crystal. Nobody has come back for it.',
    left:'The cart stays where the fall put it.',
    damage:'piercing',cause:'cut fingers',stuck:'The crystal keeps what it has, and takes the skin off your fingers.'},
];

export const crystal={
  id:'crystal',name:'The Crystal Hollows',open:true,floors:1,generate:generateCrystalFloor,
  crowd:6,
  // What the quest calls its parts.
  words:{shard:'Singing shard',shards:'Singing shards',gate:'The Singing Seal',
    opens:'The shards sing one note together, and the seal cracks from top to bottom. Whatever lives at the heart of the Hollows is awake.',
    sealed:'The Singing Seal is closed. It answers singing shards, not force.',
    warden:{name:'The Sealed Warden',stuff:'crystal',damage:'piercing'}},
  props:{column:'obelisk'},
  rooms:[],monsters:crystalMonsters,sleepers:crystalSleepers,road:crystalRoad,
  watch:{names:['Kobold','Duergar'],line:'Poachers lie snoring round their fire. One sleeps with the strongbox key in their fist.'},
  history:'Crystal dragons grew these caverns, a song at a time. Their keepers sealed the heart of the Hollows when something in it stopped answering, and broke the key into singing shards. Somewhere at the middle of it all, a ruby is still burning.',
};

export const CRYSTAL_SIZE=88;
const MID=CRYSTAL_SIZE/2,SITE=15,PATCH=11;
/** Squares from the middle: the heart cavern, the rock round it, the gallery outside that, and the side caves. */
const HALL=13,SHELL=16,GALLERY=20,CAVES=32,HEART=3.2,HEIGHT=12;
const SIDES=[[1,0],[-1,0],[0,1],[0,-1]];
/** The four ways the seal can face: the step outward from the middle. */
const FACES={west:[-1,0],east:[1,0],north:[0,-1],south:[0,1]};

function attempt({theme,seed,levels,step}){
  const rng=random(seed),cols=CRYSTAL_SIZE,rows=CRYSTAL_SIZE;
  const depth=Math.max(1,Math.round(levels.reduce((a,b)=>a+b,0)/levels.length)+step);
  const grid=Array.from({length:rows},()=>Array(cols).fill('#'));
  const inside=(x,z)=>x>0&&z>0&&x<cols-1&&z<rows-1;
  const out=(x,z)=>Math.hypot(x+.5-MID,z+.5-MID);
  /** Open a square, but never one that belongs to the heart cavern or the rock that shuts it in. */
  const dig=(x,z)=>{if(inside(x,z)&&out(x,z)>SHELL)grid[z][x]='.';};
  const key=(x,z)=>x+','+z;

  // ---- the heart cavern and the gallery round it ----
  const wall=noise(seed,4),jag=noise(seed+2,3);
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    const r=out(x,z);
    if(r<=HALL)grid[z][x]='.';
    else if(r<=GALLERY+(wall(x,z)-.5)*3)dig(x,z);
  }

  // ---- ten caves round it ----
  const turn=rng.next()*Math.PI*2;
  const places=Array.from({length:10},(_,i)=>{
    const angle=turn+i*Math.PI/5+(rng.next()-.5)*.12,far=CAVES+rng.int(3)-1;
    return {angle,x:Math.floor(MID+Math.cos(angle)*far),z:Math.floor(MID+Math.sin(angle)*far),r:6.5+rng.next()};
  });
  for(const [n,cave] of places.entries())for(let z=cave.z-10;z<=cave.z+10;z++)for(let x=cave.x-10;x<=cave.x+10;x++){
    const dx=x-cave.x,dz=z-cave.z,way=Math.atan2(dz,dx);
    if(Math.hypot(dx,dz)<=cave.r*(1+.13*Math.sin(3*way+n*2)+.09*Math.sin(5*way+n*5))+(jag(x,z)-.5))dig(x,z);
  }
  /** A winding passage, two or three squares wide. */
  const trail=new Set();
  const tunnel=(from,to,half=1.4,bow=0)=>{
    const length=Math.hypot(to.x-from.x,to.z-from.z),along=Math.atan2(to.z-from.z,to.x-from.x),steps=Math.ceil(length*3);
    for(let i=0;i<=steps;i++){
      const t=i/steps,wander=Math.sin(t*Math.PI)*bow+Math.sin(t*Math.PI*3)*.9*Math.sin(t*Math.PI);
      const px=from.x+.5+(to.x-from.x)*t-Math.sin(along)*wander,pz=from.z+.5+(to.z-from.z)*t+Math.cos(along)*wander;
      for(let z=Math.floor(pz-half);z<=pz+half;z++)for(let x=Math.floor(px-half);x<=px+half;x++){
        if(Math.hypot(x+.5-px,z+.5-pz)>half)continue;
        dig(x,z);
        if(Math.hypot(x+.5-px,z+.5-pz)<=1&&inside(x,z)&&grid[z][x]==='.')trail.add(key(x,z));
      }
    }
  };
  const gallery=angle=>({x:Math.floor(MID+Math.cos(angle)*18),z:Math.floor(MID+Math.sin(angle)*18)});
  places.forEach(place=>tunnel(place,gallery(place.angle),1.5,rng.int(5)-2));
  // Some neighbours are joined behind, so there is more than one way to anywhere.
  for(const i of rng.shuffle([0,1,2,3,4,5,6,7,8,9]).slice(0,5))tunnel(places[i],places[(i+1)%10],1.3,rng.int(3)-1);

  // ---- which cave is what ----
  const events=rng.shuffle(crystalEvents).slice(0,5);
  const boons=rng.shuffle(['merchant','fountain','shrine']).slice(0,2);
  const [camp,...others]=places;
  const kinds=rng.shuffle([...events.map(event=>({type:'event',event})),...boons.map(type=>({type})),{type:'wild'},{type:'wild'}]);
  const lair={x:MID,z:MID,r:HALL,type:'boss'};
  const sites=[Object.assign(camp,{type:'entrance'}),...others.slice(0,9).map((place,i)=>Object.assign(place,kinds[i])),lair];
  sites.forEach((site,index)=>Object.assign(site,{index,left:site.x-7,top:site.z-7,w:SITE,d:SITE}));
  Object.assign(lair,{left:MID-HALL,top:MID-HALL,w:HALL*2,d:HALL*2});

  // ---- the seal: a way through the rock, on the side facing away from the camp ----
  const facing=Object.entries(FACES).sort(([,[ax,az]],[,[bx,bz]])=>(ax*(camp.x-MID)+az*(camp.z-MID))-(bx*(camp.x-MID)+bz*(camp.z-MID)))[rng.int(2)];
  const [face,[fx,fz]]=facing;
  /** A square on the way through: `far` squares out from the middle, in one of its two lanes. */
  const through=(far,lane)=>fx?{x:fx<0?MID-far:MID+far-1,z:MID-1+lane}:{x:MID-1+lane,z:fz<0?MID-far:MID+far-1};
  for(let far=HALL-1;far<=GALLERY;far++)for(const lane of [0,1]){
    const {x,z}=through(far,lane);
    grid[z][x]='.';trail.add(key(x,z));
  }
  // The door stands in the innermost ring of rock.
  const gateCells=[0,1].map(lane=>through(HALL+1,lane));
  for(const {x,z} of gateCells)grid[z][x]='D';
  const {x:gx,z:gz}=gateCells[0];
  const edge=fx?{x1:gx+(fx<0?1:0),y1:gz,x2:gx+(fx<0?1:0),y2:gz+2}:{x1:gx,y1:gz+(fz<0?1:0),x2:gx+2,y2:gz+(fz<0?1:0)};
  const gatefront=through(GALLERY-1,0);

  // Anything cut off from the camp is filled in.
  const reached=new Set([key(camp.x,camp.z)]),queue=[camp];
  for(const from of queue)for(const [dx,dz] of SIDES){
    const x=from.x+dx,z=from.z+dz;
    if(!reached.has(key(x,z))&&(grid[z]?.[x]??'#')!=='#'){reached.add(key(x,z));queue.push({x,z});}
  }
  if(sites.some(site=>site!==lair&&!reached.has(key(site.x,site.z)))||!reached.has(key(gatefront.x,gatefront.z)))return null;
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(grid[z][x]!=='#'&&!reached.has(key(x,z)))grid[z][x]='#';

  // ---- what stands there ----
  const {props,fixtures,guards,chests,goals,foes,fights,scenes,taken,openAt,spot,prop,fixture,chest,deploy,band}=
    furnishing({grid,trail,theme,rng,levels,step,depth});

  // The ruby spire's foot.
  for(let z=MID-4;z<=MID+4;z++)for(let x=MID-4;x<=MID+4;x++)if(out(x,z)<=HEART)prop(lair,'rootstone',{x,z},'p');

  const way=camp.x<MID?1:-1;
  prop(camp,'cookfire',spot(camp,0,0),'c');
  for(const [dx,dz] of [[-3*way,-2],[-3*way,2]])prop(camp,'tent',spot(camp,dx,dz),'c');
  const scout=spot(camp,way,-2);
  prop(camp,'guide',scout,'T');fixture(camp,'guide',scout);

  const rooms=[];
  const describe=(site,name,text,type)=>rooms[site.index]={index:site.index,type,id:theme.id+'-'+type+'-'+site.index,name,text,
    x:site.left,z:site.top,w:site.w,d:site.d,from:null,road:false,base:0,...(site===camp&&{safe:true})};
  describe(camp,'The Gemcutters’ Camp','A fire, two tents and a thousand points of light on the walls. Your scout is listening to the stone.','entrance');

  for(const site of sites.filter(site=>site!==camp&&site!==lair)){
    if(site.type==='merchant'){
      describe(site,'A Gem Trader’s Nook','A hooded trader has spread a cloth between two great crystals, and lit a lamp.','merchant');
      rooms[site.index].safe=true;
      const at=spot(site,0,0);prop(site,'trader',at,'T');fixture(site,'trader',at,{stock:stock(depth)});
      for(const [kind,dx,dz] of [['barrel',2,-2],['crate',2,0],['crate',2,1]])prop(site,kind,spot(site,dx,dz),'c');
    }else if(site.type==='fountain'){
      describe(site,'A Still Pool','Water drips from a crystal into a basin it has worn over a very long time.','fountain');
      const at=spot(site,0,0);prop(site,'fountain',at,'W');fixture(site,'fountain',at);
    }else if(site.type==='shrine'){
      describe(site,'A Shrine of Clear Stone','A figure cut from a single crystal holds out its hands. The singing is very quiet here.','shrine');
      rooms[site.index].safe=true;
      const at=spot(site,0,0);prop(site,'shrine',at,'S');fixture(site,'shrine',at);
    }else if(site.type==='wild'){
      describe(site,'A Glittering Hollow','The crystal dust on the floor is churned with fresh tracks.','fight');
    }else{
      const {event}=site;
      describe(site,event.name,event.text,event.fight??'hazard');
      const goal={id:'goal-'+goals.length,type:event.type,room:site.index,name:event.name,lead:event.lead,won:event.won,x:site.x,z:site.z};
      goals.push(goal);
      if(event.type==='den'){
        for(const [dx,dz] of [[-2,-1],[2,1],[0,-3]])prop(site,'bones',spot(site,dx,dz));
        chest(site,spot(site,0,-4));
      }else if(event.type==='caravan'){
        const cage=spot(site,0,0);prop(site,'cage',cage,'c');goal.fixture=fixture(site,'captive',cage,{style:'cage'}).id;
        for(const [kind,dx,dz] of [['crate',3,-1],['crate',3,0],['barrel',3,1],['orecart',-3,1]])prop(site,kind,spot(site,dx,dz),'c');
      }else if(event.type==='beacons'){
        for(const [dx,dz] of [[0,-4],[-4,3],[4,3]])prop(site,'brazier',spot(site,dx,dz),'f',{cold:true});
        prop(site,'elder',spot(site,0,0),'f');
      }else if(event.type==='watch'){
        const at=spot(site,0,0);chest(site,at,{lock:'hoard-'+site.index,grade:'iron'});
        prop(site,'cookfire',spot(site,0,-3),'c');
        const plan=planGuard({kind:'watch',theme,depth,rng,chest:at,free:openAt});
        const keepers=plan.keepers.map(({size,...keeper})=>{
          const side=size==='H'?3:size==='L'?2:1;
          for(let ox=0;ox<side;ox++)for(let oz=0;oz<side;oz++)taken.add(key(keeper.x+ox,keeper.z+oz));
          const foe={id:'foe-'+foes.length,...keeper,room:site.index,leader:false,asleep:true,...(size&&{size})};
          foes.push(foe);return foe.id;
        });
        for(const made of plan.props)prop(site,made.kind,made,made.solid?'c':undefined);
        guards.push({room:site.index,kind:plan.kind,keepers});
        scenes[site.index]=plan.line;
        fixture(site,'hoard',at);
      }else if(event.type==='colossus'){
        const at=spot(site,0,-1);prop(site,'colossus',at,'S');goal.fixture=fixture(site,'omen',at,{dc:11+Math.floor(depth/4)}).id;
      }else if(event.type==='hoard'){
        const sleeper=theme.sleepers.find(entry=>depth<=(entry.upTo??Infinity)),size=sleeper.size==='L'?2:1;
        const bed=spot(site,0,0,{size});
        for(let ox=0;ox<size;ox++)for(let oz=0;oz<size;oz++)taken.add(key(bed.x+ox,bed.z+oz));
        foes.push({id:'foe-'+foes.length,name:sleeper.name,cr:sleeper.cr,nickname:sleeper.nickname,room:site.index,x:bed.x,z:bed.z,leader:false,asleep:true,
          ...(sleeper.size&&{size:sleeper.size})});
        for(const [dx,dz] of [[-3,-2],[3,-1]])prop(site,'nest',spot(site,dx,dz),'c');
        const at=spot(site,0,3);prop(site,'relic',at,'S');goal.fixture=fixture(site,'relic',at).id;
        chest(site,spot(site,-2,3),{grade:'gilded'});
      }
    }
  }
  describe(lair,'The Heart Cavern','A vast round shaft of living crystal. One spire rises from the floor, another hangs to meet it, and between their points burns a ruby.','boss');

  // ---- who is waiting ----
  for(const site of sites){
    if(site.type==='wild'){
      deploy(site,band(site,'fight'),{from:camp});
      chest(site,spot(site,-2,-3));
    }else if(site.type==='event'&&site.event.band){
      scenes[site.index]=site.event.scene;
      deploy(site,band(site,site.event.fight,site.event.band),{from:camp,scene:true});
    }
  }
  // The lord waits past the spire from the seal, with its hoard at its back.
  const beyond=far=>({x:MID-fx*far-(fx>0?1:0),z:MID-fz*far-(fz>0?1:0)});
  chest(lair,beyond(HALL-2),{boss:true});
  deploy({...lair,...beyond(7)},band(lair,'boss'),{from:gateCells[0],leader:true});

  // A cracked crystal pillar stands over some of the bands, waiting for a shove.
  for(const site of sites.filter(site=>foes.some(foe=>foe.room===site.index)&&!guards.some(guard=>guard.room===site.index)))
    if(site.type==='boss'||rng.next()<.6)column(site,{theme,grid,doors:[{cells:gateCells}],props,chests,uneven:trail,foes,rng});

  // ---- outcrops along the walls, and nothing on a path ----
  const scenery=sites.length+1000,spread=[];
  const apart=(x,z,d)=>spread.every(other=>Math.hypot(x-other.x,z-other.z)>=d);
  const cells=[];
  for(let z=1;z<rows-1;z++)for(let x=1;x<cols-1;x++){
    if(!openAt(x,z)||trail.has(key(x,z))||out(x,z)<=HALL-3)continue;
    // Against the wall with room to walk past on the other side.
    if(SIDES.some(([dx,dz])=>grid[z+dz][x+dx]==='#'&&grid[z-dz][x-dx]==='.'&&grid[z-dz*2]?.[x-dx*2]==='.'))cells.push({x,z});
  }
  for(const {x,z} of rng.shuffle(cells))if(spread.length<60&&apart(x,z,5)){spread.push({x,z});prop({index:scenery},'shards',{x,z},'c');}

  // ---- areas: each cave and the heart cavern is one, and the passages between are cut into patches ----
  const area=Array.from({length:rows},()=>Array(cols).fill(-1));
  const patches=new Map(),halls=[];
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    if(grid[z][x]==='#')continue;
    const site=out(x,z)<=HALL?lair:sites.find(site=>site!==lair&&out(x,z)>GALLERY&&Math.hypot(x-site.x,z-site.z)<=site.r+1);
    if(site&&grid[z][x]!=='D'){area[z][x]=site.index;continue;}
    const patch=Math.floor(x/PATCH)+','+Math.floor(z/PATCH);
    if(!patches.has(patch)){patches.set(patch,sites.length+halls.length);halls.push({index:sites.length+halls.length,cells:[]});}
    area[z][x]=patches.get(patch);
    halls[patches.get(patch)-sites.length].cells.push({x,z});
  }
  for(const entry of props)if(entry.room===scenery)entry.room=area[entry.z][entry.x];

  chests.forEach((entry,i)=>Object.assign(entry,{id:'chest-'+i,gp:depth*(entry.boss?10:5),level:depth,
    grade:entry.boss?'lord':entry.grade??chestGrade(seeded(seed*7919+i))}));

  // ---- what happens on the way ----
  const chance=random(seed*31+7),stops=chance.shuffle(theme.road??[]);
  const first=stops.findIndex(stop=>stop.kind!=='ambush');
  if(first>0)[stops[0],stops[first]]=[stops[first],stops[0]];
  const road=stops.map((stop,i)=>{
    if(!stop.band)return stop;
    const cap=Math.max(.25,depth),some=theme.monsters.filter(monster=>stop.band.includes(monster.name)&&monster.cr<=cap);
    const {group}=muster({type:'fight'},some.length?{...theme,monsters:some}:theme,chance,{levels,step:step-1,seen:new Map()});
    return {...stop,foes:group.map((monster,n)=>({id:'road-'+i+'-'+n,name:monster.name,cr:monster.cr,nickname:monster.name+' '+(n+1)+' (tunnel)'}))};
  });

  const start=[];
  for(let z=camp.z-3;z<=camp.z+3;z++)for(let x=camp.x-3;x<=camp.x+3;x++)if(openAt(x,z))start.push([x,z]);
  const mid=([x,z])=>Math.abs(x-camp.x-way)+Math.abs(z-camp.z-1);
  start.sort((a,b)=>mid(a)-mid(b));
  const litter=rng.shuffle(cells.filter(({x,z})=>openAt(x,z))).slice(0,40).map(({x,z},i)=>({kind:i%3?'rubble':'bones',x,z}));

  const surge=planSurge(lair,{grid,area,doors:[{cells:gateCells}],props,height:new Set(),rng,theme});
  if(surge)rooms[lair.index].text+=' '+SURGES[theme.id].warn;

  const doors=[{id:'gate',room:lair.index,cell:gateCells[0],cells:gateCells,side:face,warded:true,label:theme.words.gate,...edge}];
  return {version:GENERATOR_VERSION,id:theme.id+'-'+seed+'-'+step+'-v'+GENERATOR_VERSION,seed,step,theme:theme.id,title:theme.name,open:true,
    cols,rows,grid:grid.map(line=>line.join('')),area,rooms,halls,doors,props,chests,foes,fights,fixtures,guards,scenes,sconces:[],litter,
    start:start.slice(0,Math.max(4,levels.length)),road,shelters:[],
    trail:[...trail].filter(cell=>{const [x,z]=cell.split(',').map(Number);return grid[z][x]!=='#';}),
    quest:{need:SHARDS_NEEDED,gate:'gate',goals,camp:{x:camp.x,z:camp.z},lair:{x:gatefront.x,z:gatefront.z},words:theme.words},
    // What the board needs to stand the cavern up: the great shaft, the spire in it and the caves round it.
    cavern:{x:MID,z:MID,r:HALL,height:HEIGHT},heart:{x:MID,z:MID,r:HEART,ring:HALL-1},
    caves:places.map(({x,z,r})=>({x,z,r})),
    ...(surge&&{surges:[surge]})};
}

export function generateCrystalFloor({theme,seed=1,levels=[3,3,3,3],step=0}){
  for(let i=0;i<20;i++){
    const floor=attempt({theme,seed:(seed+i*7919)%2147483646,levels,step});
    if(floor)return {...floor,seed,id:theme.id+'-'+seed+'-'+step+'-v'+GENERATOR_VERSION};
  }
  throw Error('No open floor fits');
}
