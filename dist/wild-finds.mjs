// Small things to come across out in the country: a few pieces that belong together, laid in open ground,
// each with one thing to do. Where they stand comes from the area's seed, so it is the same at every table;
// only what has been used is saved.
import {seeded} from './delve-loot.mjs';

// Pieces are [kind,dx,dz,how]; 'b' stops a walker, 'r' slows one, '' is walked over.
const at=(kind,dx=0,dz=0,how='b')=>[kind,dx,dz,how];

/**
 * `act` is what can be done: search, mine (both give a little, then are spent for a while), gather, read,
 * rest, wish, echo, build. `lines` are what is found, read or heard; one place always says the same one of
 * `words` on its card.
 */
export const FINDS={
  camp:{name:'An abandoned camp',words:['Somebody left in a hurry.','The ashes are cold. The blankets are not folded.'],
    pieces:[at('tent',-1,0),at('crate',0,0),at('log',1,0,'r'),at('barrel',1,-1)],act:'search',label:'Search the packs'},
  wagon:{name:'A broken wagon',words:['One wheel is in the ditch and the load is everywhere.','Deep ruts end here.'],
    pieces:[at('crate',0,0),at('barrel',1,0),at('log',-1,0,'r'),at('rubble',0,1,'r')],act:'search',label:'Search the wreck'},
  hollow:{name:'A hollow stump',words:['Something has been tucked inside.','It is the sort of hole a person hides things in.'],
    pieces:[at('stump'),at('mushrooms',1,0,''),at('mushrooms',-1,1,'')],act:'search',label:'Reach into the hollow'},
  grave:{name:'A lonely grave',words:['Somebody still brings flowers.','The stone leans, but it has been kept clean.'],
    pieces:[at('grave'),at('flowers',0,1,''),at('bush',-1,0,'r')],act:'read',label:'Read the stone',
    lines:['“Here lies Wat, who said the ice would hold.”','“Bess Harrow. She fed whoever knocked.”','“A good dog. The best one.”',
      '“Old Tom. Still owes Hob four coppers.”','“Unknown traveller. We hope you were going somewhere nice.”','“She walked every road there was, and liked this one.”']},
  well:{name:'A wishing well',words:['Coins wink a long way down.','The rope is new. The stones are very old.'],
    pieces:[at('well'),at('flowers',1,1,''),at('flowers',-1,0,''),at('flowers',0,-1,'')],act:'wish',label:'Toss in a copper',
    lines:['Plink. You feel oddly hopeful.','Plink. Somewhere below, something says thank you.','Plink. A frog complains.']},
  hive:{name:'A wild beehive',words:['It hums. There is honey in it, for the bold.'],
    pieces:[at('beehive'),at('flowers',1,0,''),at('flowers',0,1,''),at('flowers',-1,-1,'')],act:'gather',yields:'honey',label:'Take some honey'},
  apples:{name:'An apple tree',words:['Heavy with fruit, and nobody’s.'],
    pieces:[at('appletree'),at('tuft',1,1,''),at('flowers',-1,0,'')],act:'gather',yields:'apples',label:'Pick apples'},
  ring:{name:'A ring of mushrooms',words:['They grow in too neat a circle.'],
    pieces:[at('mushrooms',-1,0,''),at('mushrooms',1,0,''),at('mushrooms',0,-1,''),at('mushrooms',0,1,''),at('mushrooms',0,0,'')],
    act:'gather',yields:'mushrooms',label:'Pick a few'},
  hay:{name:'A haystack',words:['It looks extremely comfortable.'],
    pieces:[at('haystack'),at('haystack',1,0),at('crate',-1,1)],act:'rest',label:'Lie down in the hay'},
  shrine:{name:'A wayside shrine',words:['A small stone, a lantern, and a saucer of rainwater.'],
    pieces:[at('menhir'),at('lantern',1,0),at('flowers',-1,0,''),at('flowers',0,1,'')],act:'rest',label:'Rest a moment'},
  snowman:{name:'A heap of good snow',built:'A snowman',words:['It packs beautifully.'],
    pieces:[at('snowpile'),at('snowrock',-1,-1,'r')],act:'build',label:'Build a snowman',
    lines:['It has a stick for a nose and a very serious face.','It leans a little. It is perfect.','Somebody gives it a scarf.']},
  frozen:{name:'A frozen pack',words:['Half buried, strap still buckled.'],
    pieces:[at('crate'),at('snowrock',1,0),at('bones',-1,1,'')],act:'search',label:'Dig it out'},
  cairn:{name:'A way cairn',words:['Travellers have stacked it higher, one stone each.'],
    pieces:[at('cairn'),at('rock',1,1,'r'),at('rock',-1,0,'r')],act:'read',label:'Read the scratched stone',
    lines:['“Two days to shelter. Do not stop.”','“The lake sings at night. Stay off it.”','“I went on. If you find my mitten, keep it.”',
      '“Turn back.” Under it, newer: “Didn’t.”']},
  seam:{name:'A crystal seam',words:['It gives off a thin cold light.','The rock is split and glittering.'],
    pieces:[at('crystal'),at('crystal',1,0),at('stalagmite',-1,0),at('rubble',0,1,'r')],act:'mine',label:'Chip off a shard'},
  diggings:{name:'Old diggings',words:['A lamp, a crate, and nobody.'],
    pieces:[at('crate'),at('lantern',1,0),at('rubble',-1,0,'r'),at('barrel',0,-1)],act:'search',label:'Go through the gear'},
  glow:{name:'A patch of glowcaps',words:['The small ones under the big ones are good eating.'],
    pieces:[at('glowcap'),at('mushrooms',1,0,''),at('mushrooms',-1,0,''),at('mushrooms',0,1,'')],act:'gather',yields:'mushrooms',label:'Pick mushrooms'},
  shaft:{name:'An echoing shaft',words:['A hole goes down further than the light does.'],
    pieces:[at('stalagmite'),at('rubble',1,0,'r'),at('rubble',-1,0,'r'),at('stalagmite',0,-1)],act:'echo',label:'Call down it',
    lines:['“…hello,” says the dark, a little too late.','Your voice comes back twice, then a third time in somebody else’s.',
      'Far below, a pebble answers.','Nothing. Then, very faintly, humming.']},
  carving:{name:'A carved pillar',words:['Writing runs round it, worn soft.'],
    pieces:[at('pillar'),at('brokenpillar',1,0),at('rubble',-1,1,'r')],act:'read',label:'Make out the writing',
    lines:['“We dug too gladly.”','“The stair was here before we were.”','“Leave a light for whoever comes after.”','A tally of days, hundreds of them, then nothing.']},
  remains:{name:'Old bones',words:['Whoever it was, they were carrying something.'],
    pieces:[at('bones',0,0,''),at('rubble',1,0,'r'),at('rock',-1,-1,'r'),at('bones',-1,1,'')],act:'search',label:'Search among them'},
  greatbones:{name:'The ribs of something vast',words:['Scorched black, and longer than a wagon.'],
    pieces:[at('bones'),at('bones',1,0,''),at('bones',-1,0,''),at('rock',0,-1,'r')],act:'search',label:'Search between the ribs'},
  vent:{name:'A warm vent',words:['Hot air breathes out of the ground.'],
    pieces:[at('vent'),at('rock',1,0,'r'),at('rock',-1,1,'r')],act:'rest',label:'Warm yourself'},
  obsidian:{name:'A black glass outcrop',words:['It has edges like razors.'],
    pieces:[at('crystal'),at('boulder',1,0),at('rubble',0,1,'r')],act:'mine',label:'Break off a piece'},
  statue:{name:'A broken statue',words:['Whoever it was has lost their head.'],
    pieces:[at('statue'),at('rubble',1,0,'r'),at('brokenpillar',-1,0),at('rubble',0,1,'r')],act:'read',label:'Read the plinth',
    lines:['“…who held the gate three nights.”','“Raised by a grateful town.” The town’s name has been chiselled off.','“Look upon…” and the rest is moss.']},
  arms:{name:'A fallen rack of arms',words:['Mostly rust. Mostly.'],
    pieces:[at('rack'),at('crate',1,0),at('rubble',-1,0,'r')],act:'search',label:'Turn it over'},
};

const BY_BIOME={
  meadow:['camp','wagon','hollow','grave','well','hive','apples','ring','hay','shrine'],
  frost:['frozen','snowman','snowman','cairn','camp','grave','shrine'],
  ash:['wagon','greatbones','vent','obsidian','grave','remains'],
  cave:['seam','diggings','glow','shaft','carving','remains','camp'],
  underdark:['seam','glow','ring','shaft','carving','remains','diggings'],
  ruin:['statue','arms','grave','carving','camp','well','hollow'],
  crown:['cairn','grave','remains','statue','carving'],
};
/** What lives round about, a few of them near some of the finds. */
const LIFE={
  meadow:['rabbit','rabbit','cat','dog','duck','fox','deer'],frost:['rabbit','dog','fox','deer'],ash:['raccoon','dog'],
  cave:['frog','raccoon','cat'],underdark:['frog','frog','rabbit','cat'],ruin:['rabbit','cat','dog','chicken','fox'],crown:['frog','cat'],
};
const HERD={rabbit:[2,4],frog:[2,4],duck:[2,2],chicken:[3,2],deer:[2,4]};

/** What may be cleared away to make room: what grew or fell there by itself. */
const NATURAL=new Set(['pine','oak','blossom','deadtree','willow','bush','fern','tuft','flowers','tallgrass','boulder','rock','snowrock','stump',
  'log','mushrooms','stalagmite','crystal','glowcap','icespike','rubble','bones','reeds','whitestone','vent']);
/** Finds keep this far from each other, in squares. */
const APART=13;

/**
 * Lay an area's finds. `open(x,z)` says a square is bare dry ground off the ways; `reached` holds the
 * squares a walker can get to; `avoid` is [{x,z,r}] to stay clear of. Writes into the area's scenery and
 * sets, and returns {finds:[{id,type,x,z}],wildlife:[…]}.
 */
export function layFinds({seed,cols,rows,biome='meadow',count,open,reached,avoid=[],scenery,solid,slow,cover,taken,cellKey,area='',tight=false}){
  const random=seeded(seed+977),types=BY_BIOME[biome]??BY_BIOME.meadow,life=LIFE[biome]??LIFE.meadow;
  const standing=new Map();
  for(const item of scenery){const id=cellKey(item.x,item.z);if(!standing.has(id))standing.set(id,[]);standing.get(id).push(item);}
  const movable=item=>NATURAL.has(item.kind)&&(!item.id||String(item.id).startsWith('deco-'));
  // A clear round two squares out means the things in the middle can never shut a way. In narrow caves one
  // square has to do, and then only the middle piece may stop a walker.
  const round=tight?1:2;
  const fits=(cx,cz)=>{
    if(cx<4||cz<4||cx>=cols-4||cz>=rows-4)return false;
    if(avoid.some(spot=>Math.hypot(cx-spot.x,cz-spot.z)<spot.r))return false;
    let joined=false;
    for(let dz=-round;dz<=round;dz++)for(let dx=-round;dx<=round;dx++){
      const id=cellKey(cx+dx,cz+dz);
      if(!open(cx+dx,cz+dz))return false;
      const there=standing.get(id);
      if(there?there.some(item=>!movable(item)):taken.has(id))return false;
      if(reached.has(id))joined=true;
    }
    return joined;
  };
  const spots=[],step=Math.max(APART,Math.floor(Math.sqrt(cols*rows/(count*1.6))));
  for(let top=0;top<rows;top+=step)for(let left=0;left<cols;left+=step){
    for(let tries=0;tries<50;tries++){
      const x=left+Math.floor(random()*step),z=top+Math.floor(random()*step);
      if(!fits(x,z)||spots.some(spot=>Math.hypot(spot.x-x,spot.z-z)<APART))continue;
      spots.push({x,z,order:random()});break;
    }
  }
  const chosen=spots.sort((a,b)=>a.order-b.order).slice(0,count);
  const gone=new Set(),finds=[],wildlife=[];
  // Deal the kinds round so that an area has a bit of everything.
  const deck=[];
  while(deck.length<chosen.length)deck.push(...[...types].map(type=>({type,order:random()})).sort((a,b)=>a.order-b.order).map(entry=>entry.type));
  chosen.forEach(({x,z},i)=>{
    const type=deck[i],id='find-'+area+x+'-'+z;
    for(let dz=-round;dz<=round;dz++)for(let dx=-round;dx<=round;dx++){
      const cell=cellKey(x+dx,z+dz);
      for(const item of standing.get(cell)??[])gone.add(item);
      for(const set of [solid,slow,cover,taken])set.delete(cell);
    }
    for(const [kind,dx,dz,stops] of FINDS[type].pieces){
      const how=tight&&(dx||dz)&&stops==='b'?'r':stops;
      const cell=cellKey(x+dx,z+dz);
      scenery.push({kind,x:x+dx,z:z+dz,...!dx&&!dz&&{id}});
      taken.add(cell);
      if(how==='b'){solid.add(cell);cover.add(cell);}
      else if(how==='r')slow.add(cell);
    }
    finds.push({id,type,x,z});
    if(random()<.55){
      const kind=life[Math.floor(random()*life.length)],[n,range]=HERD[kind]??[1,3];
      wildlife.push({kind,x,z:z+2,n,range});
    }
  });
  for(let i=scenery.length-1;i>=0;i--)if(gone.has(scenery[i]))scenery.splice(i,1);
  return {finds,wildlife};
}

/** The line a find always shows on its card. */
export const findWords=find=>{
  const words=FINDS[find.type].words;
  return words[(find.x*7+find.z*13)%words.length];
};
