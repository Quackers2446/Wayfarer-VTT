// An open floor: sites scattered over one stretch of snowbound country, joined by trails, with the lord walled
// off behind a gate. Some of the sites are cabins and caves that can be walked into. It returns the same shape as a floor of rooms (each site is a "room", and the country
// between them is cut into patches), so fog, fights, chests and saving work as they do anywhere else.
import {GENERATOR_VERSION,column,muster,random,stock} from './dungeon-generator.mjs';
import {chestGrade,seeded} from './delve-loot.mjs';
import {planGuard} from './delve-guards.mjs';
import {planSurge,SURGES} from './dungeon-surges.mjs';
import {frostEvents,frostShelters} from './dungeon-frost.mjs';
import {cabinDoor,CABIN_SIZES,GROTTO,OUT,planCabin,planCave,raise} from './dungeon-shelters.mjs';

// A four by three spread of places, each with this much country to itself.
const SPAN=22,ACROSS=4,DOWN=3,EDGE=2,PATCH=11,SITE=15;
export const OPEN_COLS=EDGE*2+SPAN*ACROSS,OPEN_ROWS=EDGE*2+SPAN*DOWN;
/** Any three of the five events open the gate. */
export const SHARDS_NEEDED=3;
const SIDES=[[1,0],[-1,0],[0,1],[0,-1]];
const footprint=size=>size==='H'?3:size==='L'?2:1;

/** Smooth noise from 0 to 1, for the lie of the rock. */
export function noise(seed,scale){
  const at=(x,z)=>{const n=Math.sin(x*127.1+z*311.7+seed%9973*74.7)*43758.5453;return n-Math.floor(n);};
  const ease=t=>t*t*(3-2*t);
  return (x,z)=>{
    const u=x/scale,v=z/scale,i=Math.floor(u),j=Math.floor(v),a=ease(u-i),b=ease(v-j);
    return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b;
  };
}

/** The cheapest way between two squares, going round rock where it can and through it where it must. */
export function route(grid,from,to,rough,blocked){
  const cols=grid[0].length,rows=grid.length,id=(x,z)=>z*cols+x,cost=new Float64Array(cols*rows).fill(Infinity),back=new Int32Array(cols*rows).fill(-1);
  const heap=[[0,id(from.x,from.z)]];
  const push=entry=>{heap.push(entry);for(let i=heap.length-1;i>0;){const up=(i-1)>>1;if(heap[up][0]<=heap[i][0])break;[heap[up],heap[i]]=[heap[i],heap[up]];i=up;}};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;for(let i=0;;){let low=i;for(const c of [i*2+1,i*2+2])if(c<heap.length&&heap[c][0]<heap[low][0])low=c;if(low===i)break;[heap[low],heap[i]]=[heap[i],heap[low]];i=low;}}return top;};
  cost[id(from.x,from.z)]=0;
  while(heap.length){
    const [so,here]=pop(),x=here%cols,z=(here-x)/cols;
    if(x===to.x&&z===to.z)break;
    if(so>cost[here])continue;
    for(const [dx,dz] of SIDES){
      const nx=x+dx,nz=z+dz;
      // Trails are two wide, so they stay one square clear of the far edge.
      if(nx<EDGE||nz<EDGE||nx>cols-EDGE-2||nz>rows-EDGE-2||blocked(nx,nz))continue;
      const mark=grid[nz][nx],step=(mark==='#'?5:mark==='~'?6:1)+rough(nx,nz)*3,next=so+step;
      if(next<cost[id(nx,nz)]){cost[id(nx,nz)]=next;back[id(nx,nz)]=here;push([next,id(nx,nz)]);}
    }
  }
  const path=[];
  for(let at=id(to.x,to.z);at>=0;at=back[at])path.push({x:at%cols,z:Math.floor(at/cols)});
  return path;
}

/** How a floor out in the open is filled: things set down clear of the trails, and bands to guard them. */
export function furnishing({grid,trail,theme,rng,levels,step,depth}){
  const props=[],fixtures=[],guards=[],chests=[],goals=[],foes=[],fights=[],scenes={},taken=new Set();
  const key=(x,z)=>x+','+z;
  const openAt=(x,z)=>grid[z]?.[x]==='.'&&!taken.has(key(x,z));
  /** A free square near a place, as close to the wished-for offset as there is, with room round it to walk. */
  const spot=(site,dx=0,dz=0,{size=1,clear=true}={})=>{
    const goal={x:site.x+dx,z:site.z+dz};
    const fits=(x,z)=>{
      for(let ox=0;ox<size;ox++)for(let oz=0;oz<size;oz++)if(!openAt(x+ox,z+oz)||trail.has(key(x+ox,z+oz))&&clear)return false;
      return !clear||SIDES.every(([sx,sz])=>!'#~D'.includes(grid[z+sz]?.[x+sx]??'#'));
    };
    for(let reach=0;reach<=10;reach++){
      const ring=[];
      for(let oz=-reach;oz<=reach;oz++)for(let ox=-reach;ox<=reach;ox++)
        if(Math.max(Math.abs(ox),Math.abs(oz))===reach&&fits(goal.x+ox,goal.z+oz))ring.push({x:goal.x+ox,z:goal.z+oz});
      if(ring.length)return rng.pick(ring);
    }
    return clear?spot(site,dx,dz,{size,clear:false}):null;
  };
  const prop=(site,kind,at,mark,extra)=>{
    if(!at)return null;
    const made={kind,x:at.x,z:at.z,room:site.index,...extra};
    props.push(made);taken.add(key(at.x,at.z));
    if(mark)grid[at.z][at.x]=mark;
    return made;
  };
  const fixture=(site,kind,at,extra)=>{
    const made={id:'fx-'+fixtures.length,kind,x:at.x,z:at.z,room:site.index,...extra};
    fixtures.push(made);return made;
  };
  const chest=(site,at,extra)=>{
    grid[at.z][at.x]='C';taken.add(key(at.x,at.z));
    const made={room:site.index,x:at.x,z:at.z,...extra};
    chests.push(made);return made;
  };

  const seen=new Map(),count=new Map();
  const deploy=(site,group,{from,leader=false,scene,within:room})=>{
    const far=cell=>Math.abs(cell.x-from.x)+Math.abs(cell.z-from.z);
    // In a band of three or more, now and then one has nodded off.
    const dozer=scene&&group.length>=3&&rng.next()<.35?group.length-1:-1;
    group.forEach((monster,i)=>{
      const size=footprint(monster.size),open=[];
      for(let z=site.z-5;z<=site.z+5;z++)for(let x=site.x-5;x<=site.x+5;x++){
        let fits=true;
        for(let ox=0;ox<size;ox++)for(let oz=0;oz<size;oz++)if(!openAt(x+ox,z+oz)||room&&!room(x+ox,z+oz))fits=false;
        if(fits)open.push({x,z});
      }
      if(!open.length)return;
      // The front line waits by the middle; those who shoot keep to the far side.
      const middle=cell=>Math.abs(cell.x-site.x)+Math.abs(cell.z-site.z);
      const order=rng.shuffle(open).sort((a,b)=>monster.ranged?far(b)-far(a):middle(a)-middle(b));
      const at=order[Math.min(order.length-1,monster.ranged?0:rng.int(5))];
      for(let ox=0;ox<size;ox++)for(let oz=0;oz<size;oz++)taken.add(key(at.x+ox,at.z+oz));
      const lord=leader&&i===0&&Boolean(monster.boss),number=lord?0:(count.get(monster.name)??0)+1;
      if(number)count.set(monster.name,number);
      foes.push({id:'foe-'+foes.length,name:monster.name,cr:monster.cr,nickname:lord?monster.boss:monster.name+' '+number,room:site.index,x:at.x,z:at.z,leader:lord,
        ...(monster.size&&{size:monster.size}),...(i===dozer?{asleep:true,dozing:true}:scene&&{offGuard:true})});
    });
    for(const name of new Set(group.map(monster=>monster.name)))seen.set(name,(seen.get(name)??0)+1);
  };
  /** A band for this place, from the kinds named if any of them are weak enough to be met here. */
  const band=(site,type,names)=>{
    const cap=Math.max(.25,depth+(type==='boss'?2:1));
    const some=names&&theme.monsters.filter(monster=>names.includes(monster.name)&&monster.cr<=cap);
    const fight=muster({type},some?.length?{...theme,monsters:some}:theme,rng,{levels,step,seen});
    fights.push({room:site.index,target:fight.target,worth:fight.worth});
    // A first-level party meets the lord alone: with anyone beside it, half of them were going down.
    return type==='boss'&&depth<=1?fight.group.slice(0,1):fight.group;
  };
  return {props,fixtures,guards,chests,goals,foes,fights,scenes,taken,key,openAt,spot,prop,fixture,chest,deploy,band};
}

function attempt({theme,seed,levels,step}){
  const rng=random(seed),cols=OPEN_COLS,rows=OPEN_ROWS;
  const depth=Math.max(1,Math.round(levels.reduce((a,b)=>a+b,0)/levels.length)+step);
  const grid=Array.from({length:rows},()=>Array(cols).fill('.'));
  const inside=(x,z)=>x>=EDGE&&z>=EDGE&&x<cols-EDGE&&z<rows-EDGE;
  const set=(x,z,mark)=>{if(inside(x,z))grid[z][x]=mark;};

  // ---- where everything goes ----
  const flip=rng.next()<.5,across=c=>flip?ACROSS-1-c:c;
  const slot=(c,r,reach=2)=>({c,r,x:EDGE+across(c)*SPAN+Math.floor(SPAN/2)+rng.int(reach*2+1)-reach,z:EDGE+r*SPAN+Math.floor(SPAN/2)+rng.int(reach*2+1)-reach});
  const campRow=rng.int(DOWN),lairRow=rng.int(DOWN);
  const camp={...slot(0,campRow),type:'entrance'},lair={...slot(ACROSS-1,lairRow,0),type:'boss'};
  const free=[];
  for(let c=0;c<ACROSS;c++)for(let r=0;r<DOWN;r++)if(!(c===0&&r===campRow||c===ACROSS-1&&r===lairRow))free.push([c,r]);
  const slots=rng.shuffle(free).map(([c,r])=>slot(c,r));
  const events=rng.shuffle(frostEvents).slice(0,5);
  const boons=rng.shuffle(['merchant','fountain','shrine']).slice(0,2);
  const kinds=[...events.map(event=>({type:'event',event})),...boons.map(type=>({type})),{type:'wild'},{type:'wild'},{type:'lake'}];
  const sites=[camp,...kinds.map((kind,i)=>({...slots[i],...kind})),lair];
  // Between those, in the corners where four stretches of country meet: somewhere to get out of the wind.
  const hearths=rng.shuffle(frostShelters.map(entry=>({...entry}))),corners=[];
  for(let c=1;c<ACROSS;c++)for(let r=1;r<DOWN;r++)corners.push({x:EDGE+c*SPAN,z:EDGE+r*SPAN});
  // The corner itself if it will do, otherwise a few paces to one side of it.
  const plots=rng.shuffle(corners),spots=[0,-4,4].flatMap(dx=>[0,-4,4].flatMap(dz=>plots.map(({x,z})=>({x:x+dx,z:z+dz}))));
  // A den or a hoard is a wide cave: nothing else is built where its rock would run into it.
  const room=(at,site)=>site.event?.type==='den'||site.event?.type==='hoard'?14.5:site.extra?14:12;
  for(const hearth of hearths){
    const at=spots.find(at=>Math.max(Math.abs(at.x-lair.x),Math.abs(at.z-lair.z))>=14&&
      sites.every(site=>Math.hypot(at.x-site.x,at.z-site.z)>=room(at,site)));
    if(at)sites.push({...at,type:hearth.type,extra:hearth});
  }
  sites.forEach((site,index)=>Object.assign(site,{index,left:site.x-7,top:site.z-7,w:SITE,d:SITE}));

  // ---- the lie of the land ----
  const rock=noise(seed,7),fine=noise(seed+1,3),edge=noise(seed+2,5);
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    const rim=Math.min(x,z,cols-1-x,rows-1-z);
    if(rim<EDGE+Math.floor(edge(x,z)*4)||rock(x,z)*.75+fine(x,z)*.25>.61)grid[z][x]='#';
  }
  const near=(x,z,site,reach)=>Math.hypot(x-site.x,z-site.z)<=reach+(fine(x,z)-.5)*3;
  for(const site of sites.filter(site=>site.type!=='boss'))
    for(let z=site.z-8;z<=site.z+8;z++)for(let x=site.x-8;x<=site.x+8;x++)if(near(x,z,site,site.type==='wild'?5.5:6.5))set(x,z,'.');

  // Crevasses wander across the country between places.
  const clearing=(x,z)=>sites.some(site=>Math.hypot(x-site.x,z-site.z)<8.5);
  for(let n=0,cracks=2+rng.int(2);n<cracks;n++){
    const down=rng.next()<.5;
    let x=down?EDGE+SPAN*(1+rng.int(ACROSS-1)):EDGE+rng.int(cols>>1),z=down?EDGE+rng.int(rows>>1):EDGE+SPAN*(1+rng.int(DOWN-1));
    for(let i=0,length=18+rng.int(18);i<length;i++){
      for(const [ox,oz] of [[0,0],[1,0],[0,1],[1,1]])if(!clearing(x+ox,z+oz))set(x+ox,z+oz,'~');
      if(down){z++;x+=rng.int(3)-1;}else{x++;z+=rng.int(3)-1;}
    }
  }
  // The frozen lake, and ice pooled in a few other hollows.
  for(const site of sites.filter(site=>site.type==='lake'))
    for(let z=site.z-7;z<=site.z+7;z++)for(let x=site.x-9;x<=site.x+9;x++)
      if(Math.hypot((x-site.x)/1.4,z-site.z)<=5.5+(fine(x,z)-.5)*3)set(x,z,'i');

  // ---- cabins and caves ----
  // Cave mouths face east, toward the eye as the board first stands. Cabins differ: a floor has a small one, a
  // middling one and a big one, each with its door in another wall, drawn from a stream of their own.
  const jag=noise(seed+4,3),build=random(seed*53+11),used=new Set();
  const take=shelter=>{for(const {x,z} of [...shelter.walls,...shelter.inside,...shelter.door])used.add(x+','+z);raise(shelter,set);return shelter;};
  for(const site of sites){
    const event=site.event?.type;
    if(event==='den'||event==='hoard')site.shelter=take(planCave(site,-1,jag));
    else if(site.extra?.cave)site.shelter=take(planCave(site,-1,jag,GROTTO));
  }
  const facings=build.shuffle(Object.keys(OUT)),tiers=build.shuffle(CABIN_SIZES).map(tier=>build.shuffle(tier));
  // A cabin keeps clear of the rock next door; if the one drawn for it will not, it turns or shrinks.
  const fits=shelter=>[...shelter.walls,...shelter.inside,...shelter.door,...shelter.clear,shelter.approach].every(({x,z})=>inside(x,z)&&!used.has(x+','+z));
  sites.filter(site=>!site.shelter&&(site.type==='merchant'||site.extra)).forEach((site,cabin)=>{
    const turns=facings.map((_,i)=>facings[(cabin+i)%facings.length]);
    const plans=[...tiers[cabin%tiers.length],CABIN_SIZES[0][0]].flatMap(size=>turns.map(facing=>planCabin(site,facing,size)));
    site.shelter=take(plans.find(fits)??planCabin(site));
  });
  const shelters=sites.filter(site=>site.shelter);
  const inShelter=(x,z,margin=0)=>shelters.some(({shelter})=>x>=shelter.x0-margin&&x<=shelter.x1+margin&&z>=shelter.z0-margin&&z<=shelter.z1+margin);
  const logs=new Set(shelters.flatMap(({shelter})=>[...shelter.walls,...shelter.door].map(({x,z})=>x+','+z)));

  // ---- the lord's hold: two squares of wall, one gate ----
  const hold={left:lair.x-9,top:lair.z-9,right:lair.x+8,bottom:lair.z+8};
  const inHold=(x,z)=>x>=hold.left&&x<=hold.right&&z>=hold.top&&z<=hold.bottom;
  const west=!flip,doorX=west?hold.left+1:hold.right-1,outX=west?hold.left-2:hold.right+1,gateZ=lair.z-1;
  for(let z=hold.top-1;z<=hold.bottom+1;z++)for(let x=hold.left-1;x<=hold.right+1;x++){
    if(!inHold(x,z))continue;
    const ring=Math.min(x-hold.left,hold.right-x,z-hold.top,hold.bottom-z);
    set(x,z,ring<2?'#':'.');
  }

  // ---- trails ----
  const rough=noise(seed+3,4),blocked=(x,z)=>x>=hold.left-1&&x<=hold.right&&z>=hold.top-1&&z<=hold.bottom||logs.has(x+','+z);
  const trail=new Set();
  const gatefront={x:west?outX:outX,z:gateZ};
  // A trail ends at a doorway or a cave mouth, never through a wall.
  const places=[...sites.filter(site=>site.type!=='boss').map(site=>site.shelter?.approach??site),gatefront];
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const joined=[places[0]],links=[];
  while(joined.length<places.length){
    let best=null;
    for(const a of joined)for(const b of places)if(!joined.includes(b)&&(!best||gap(a,b)<best.d))best={a,b,d:gap(a,b)};
    joined.push(best.b);links.push([best.a,best.b]);
  }
  // A couple of extra ways round, so there is more than one road to anywhere.
  const spare=[];
  places.forEach((a,i)=>places.slice(i+1).forEach(b=>{if(!links.some(([p,q])=>p===a&&q===b||p===b&&q===a))spare.push([a,b]);}));
  links.push(...rng.shuffle(spare.sort(([a,b],[c,d])=>gap(a,b)-gap(c,d)).slice(0,6)).slice(0,3));
  for(const [a,b] of links)for(const {x,z} of route(grid,a,b,rough,blocked))for(const [ox,oz] of [[0,0],[1,0],[0,1],[1,1]]){
    if(blocked(x+ox,z+oz)||!inside(x+ox,z+oz))continue;
    if(grid[z+oz][x+ox]!=='i')grid[z+oz][x+ox]='.';
    trail.add((x+ox)+','+(z+oz));
  }
  for(const {shelter} of shelters){
    const {approach,out:[ox,oz]}=shelter;
    // Two wide, from the approach back to the doorway or the mouth.
    for(let step=0;step<(shelter.kind==='cabin'?2:4);step++)for(const side of [0,1]){
      const x=approach.x-ox*step-Math.abs(oz)*side,z=approach.z-oz*step-Math.abs(ox)*side;
      if(inside(x,z)&&grid[z][x]!=='D'){grid[z][x]='.';trail.add(x+','+z);}
    }
  }
  // The approach to the gate, and the way through it.
  for(const z of [gateZ,gateZ+1]){
    for(let x=Math.min(outX,doorX);x<=Math.max(outX,doorX);x++){set(x,z,'.');trail.add(x+','+z);}
  }
  const gateCells=[{x:doorX,z:gateZ},{x:doorX,z:gateZ+1}];
  for(const {x,z} of gateCells)grid[z][x]='D';

  // Anything cut off from the camp is filled in.
  const reached=new Set([camp.x+','+camp.z]),queue=[camp];
  for(const from of queue)for(const [dx,dz] of SIDES){
    const x=from.x+dx,z=from.z+dz,key=x+','+z;
    if(!reached.has(key)&&!'#~'.includes(grid[z]?.[x]??'#')){reached.add(key);queue.push({x,z});}
  }
  if(sites.some(site=>!reached.has(site.x+','+site.z)))return null;
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(!'#~'.includes(grid[z][x])&&!reached.has(x+','+z))grid[z][x]='#';

  // ---- what stands there ----
  const {props,fixtures,guards,chests,goals,foes,fights,scenes,taken,key,openAt,spot,prop,fixture,chest,deploy,band}=
    furnishing({grid,trail,theme,rng,levels,step,depth});

  // The camp: a fire, tents, and the scout who knows where to look.
  const way=flip?-1:1;
  prop(camp,'cookfire',spot(camp,0,0),'c');
  for(const [dx,dz] of [[-3*way,-2],[-3*way,2]])prop(camp,'tent',spot(camp,dx,dz),'c');
  const scout=spot(camp,way,-2);
  prop(camp,'guide',scout,'T');fixture(camp,'guide',scout);

  const rooms=[];
  const describe=(site,name,text,type)=>rooms[site.index]={index:site.index,type,id:theme.id+'-'+type+'-'+site.index,name,text,
    x:site.left,z:site.top,w:site.w,d:site.d,from:null,road:false,base:0,...(site===camp&&{safe:true})};

  describe(camp,'The Warden’s Camp','Snow hisses in the fire. Your scout warms her hands and looks out across the Reach.','entrance');
  const within=site=>{const floor=new Set(site.shelter.inside.map(({x,z})=>x+','+z));return (x,z)=>floor.has(x+','+z);};
  /** A square inside a shelter, counted from its middle: `dx` runs away from the way in. */
  const indoors=(site,dx,dz)=>site.shelter.place(dx,dz);
  for(const site of sites.filter(site=>site!==camp&&site!==lair)){
    if(site.type==='merchant'){
      describe(site,'A Trading Post','A cabin with a lamp in it, and a hooded trader with wares laid out by the fire.','merchant');
      rooms[site.index].safe=true;
      const at=indoors(site,0,-1);prop(site,'trader',at,'T');fixture(site,'trader',at,{stock:stock(depth)});
      prop(site,'hearth',indoors(site,-1,-2),'c',{lit:true});
      for(const [kind,dx,dz] of [['barrel',2,-2],['crate',2,0],['crate',2,1],['firewood',-2,-2]])prop(site,kind,indoors(site,dx,dz),'c');
    }else if(site.type==='cabin'){
      const {name,text,safe,furniture,band,loot}=site.extra;
      describe(site,name,text,band?'fight':'cabin');
      if(safe)rooms[site.index].safe=true;
      for(const [kind,dx,dz,extra] of furniture)prop(site,kind,indoors(site,dx,dz),'c',extra);
      chest(site,indoors(site,...loot));
    }else if(site.type==='grotto'){
      describe(site,site.extra.name,site.extra.text,'cave');
      // Small enough that everything has its place: light at the back, the cache between the crystals.
      for(const [dx,dz] of [[2,-1],[2,1],[0,-2]])prop(site,'crystals',indoors(site,dx,dz),'c');
      for(const [dx,dz] of [[1,2],[-1,-2]])prop(site,'stalagmite',indoors(site,dx,dz),'p');
      prop(site,'bones',indoors(site,0,0));
      chest(site,indoors(site,2,0));
    }else if(site.type==='fountain'){
      describe(site,'A Steaming Spring','Warm water rises through the snow into a basin of pale stone.','fountain');
      const at=spot(site,0,0);prop(site,'fountain',at,'W');fixture(site,'fountain',at);
    }else if(site.type==='shrine'){
      describe(site,'The Wayside Shrine','A weathered figure holds out an empty lantern. The wind does not reach here.','shrine');
      rooms[site.index].safe=true;
      const at=spot(site,0,0);prop(site,'shrine',at,'S');fixture(site,'shrine',at);
    }else if(site.type==='lake'){
      describe(site,'The Frozen Mere','Black water sleeps under a skin of ice. Footing here is poor.','hazard');
    }else if(site.type==='wild'){
      describe(site,'A Trampled Hollow','The snow here is churned with fresh tracks.','fight');
    }else{
      const {event}=site;
      describe(site,event.name,event.text,event.fight??'hazard');
      const goal={id:'goal-'+goals.length,type:event.type,room:site.index,name:event.name,lead:event.lead,won:event.won,x:site.x,z:site.z};
      goals.push(goal);
      if(event.type==='den'){
        for(const [dx,dz] of [[-2,-1],[2,1],[0,-3]])prop(site,'bones',spot(site,dx,dz));
        for(const [dx,dz] of [[site.shelter.way*3,3],[site.shelter.way*3,-3]])prop(site,'stalagmite',spot(site,dx,dz),'p');
        chest(site,spot(site,0,-4));
      }else if(event.type==='caravan'){
        const cage=spot(site,0,0);prop(site,'cage',cage,'c');goal.fixture=fixture(site,'captive',cage,{style:'cage'}).id;
        for(const [kind,dx,dz] of [['crate',3,-1],['crate',3,0],['barrel',3,1],['orecart',-3,1]])prop(site,kind,spot(site,dx,dz),'c');
      }else if(event.type==='beacons'){
        for(const [dx,dz] of [[0,-4],[-4,3],[4,3]])prop(site,'brazier',spot(site,dx,dz),'f',{cold:true});
        for(const [dx,dz] of [[-2,0],[2,0]])prop(site,'iceboulder',spot(site,dx,dz),'c');
      }else if(event.type==='watch'){
        // A strongbox in the middle of a camp, and whoever was meant to be guarding it asleep round the fire.
        const at=spot(site,0,0);chest(site,at,{lock:'hoard-'+site.index,grade:'iron'});
        prop(site,'cookfire',spot(site,0,-3),'c');
        const plan=planGuard({kind:'watch',theme,depth,rng,chest:at,free:openAt});
        const keepers=plan.keepers.map(({size,...keeper})=>{
          for(let ox=0;ox<footprint(size);ox++)for(let oz=0;oz<footprint(size);oz++)taken.add(key(keeper.x+ox,keeper.z+oz));
          const foe={id:'foe-'+foes.length,...keeper,room:site.index,leader:false,asleep:true,...(size&&{size})};
          foes.push(foe);return foe.id;
        });
        for(const made of plan.props)prop(site,made.kind,made,made.solid?'c':undefined);
        guards.push({room:site.index,kind:plan.kind,keepers});
        scenes[site.index]=plan.line;
        fixture(site,'hoard',at);
      }else if(event.type==='colossus'){
        const at=spot(site,0,-1);prop(site,'colossus',at,'S');goal.fixture=fixture(site,'omen',at,{dc:11+Math.floor(depth/4)}).id;
        for(const [dx,dz] of [[-3,1],[3,1]])prop(site,'crystals',spot(site,dx,dz),'c');
      }else if(event.type==='hoard'){
        const sleeper=theme.sleepers.find(entry=>depth<=(entry.upTo??Infinity)),size=footprint(sleeper.size);
        const bed=spot(site,0,0,{size});
        for(let ox=0;ox<size;ox++)for(let oz=0;oz<size;oz++)taken.add(key(bed.x+ox,bed.z+oz));
        foes.push({id:'foe-'+foes.length,name:sleeper.name,cr:sleeper.cr,nickname:sleeper.nickname,room:site.index,x:bed.x,z:bed.z,leader:false,asleep:true,
          ...(sleeper.size&&{size:sleeper.size})});
        const at=spot(site,0,3);prop(site,'relic',at,'S');goal.fixture=fixture(site,'relic',at).id;
        chest(site,spot(site,-2,3),{grade:'gilded'});
      }
    }
  }
  describe(lair,'The Rime Hall','Pillars of black ice hold up the dark. The cold here has a heartbeat.','boss');

  for(const site of sites){
    if(site.type==='wild'){
      deploy(site,band(site,'fight'),{from:camp});
      prop(site,'bones',spot(site,1,1));
      chest(site,spot(site,-2,-3));
    }else if(site.type==='event'&&site.event.band){
      const {event}=site;
      scenes[site.index]=event.scene;
      deploy(site,band(site,event.fight,event.band),{from:camp,scene:true,within:site.shelter&&within(site)});
    }else if(site.type==='cabin'&&site.extra.band){
      scenes[site.index]=site.extra.scene;
      // A small room holds a small band.
      deploy(site,band(site,'fight',site.extra.band).slice(0,3),{from:site.shelter.approach,scene:true,within:within(site)});
    }
  }
  // The lord, at the back of the hall, with the prize behind.
  const back=flip?-1:1;
  for(const [dx,dz] of [[-3*back,-4],[-3*back,4],[2*back,-4],[2*back,4]])prop(lair,'pillar',{x:lair.x+dx,z:lair.z+dz},'p');
  chest(lair,{x:lair.x+5*back,z:lair.z},{boss:true});
  deploy({...lair,x:lair.x+back},band(lair,'boss'),{from:gateCells[0],leader:true});

  // A cracked pillar of ice stands over some of the bands, waiting for a shove.
  for(const site of sites.filter(site=>site.shelter?.kind!=='cabin'&&foes.some(foe=>foe.room===site.index)&&!guards.some(guard=>guard.room===site.index&&guard.kind==='guardian')))
    if(site.type==='boss'||rng.next()<.6)column(site,{theme,grid,doors:[{cells:gateCells}],props,chests,uneven:trail,foes,rng});

  // ---- the country itself ----
  // Pines in small stands, boulders under the cliffs, drifts in the open. None of it on a trail.
  const bare=(x,z)=>openAt(x,z)&&!trail.has(key(x,z))&&!inHold(x,z)&&!inShelter(x,z,2)&&!sites.some(site=>Math.hypot(x-site.x,z-site.z)<7);
  const spread=[];
  const apart=(x,z,d)=>spread.every(other=>Math.hypot(x-other.x,z-other.z)>=d);
  const cells=[];
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(bare(x,z))cells.push({x,z});
  const roomy=(x,z)=>[-1,0,1].every(dx=>[-1,0,1].every(dz=>!'#~D'.includes(grid[z+dz]?.[x+dx]??'#')));
  let groves=0,boulders=0,drifts=0;
  const wild=rooms.length;
  for(const {x,z} of rng.shuffle(cells)){
    const beside=SIDES.some(([dx,dz])=>grid[z+dz]?.[x+dx]==='#');
    if(groves<16&&roomy(x,z)&&apart(x,z,9)){
      groves++;spread.push({x,z});
      for(const [dx,dz] of [[0,0],...rng.shuffle([[2,0],[0,2],[-2,1],[1,-2],[2,2]]).slice(0,1+rng.int(3))])
        if(bare(x+dx,z+dz)&&roomy(x+dx,z+dz))prop({index:wild},'pine',{x:x+dx,z:z+dz},'p');
    }else if(boulders<22&&beside&&apart(x,z,6)){boulders++;spread.push({x,z});prop({index:wild},'iceboulder',{x,z},'c');}
    else if(drifts<14&&!beside&&apart(x,z,7)){
      drifts++;spread.push({x,z});
      for(const [dx,dz] of [[0,0],[1,0],[0,1],[-1,0]])if(bare(x+dx,z+dz))grid[z+dz][x+dx]='k';
    }
  }

  // ---- areas: each place is one, and the country between is cut into patches ----
  const area=Array.from({length:rows},()=>Array(cols).fill(-1));
  const patches=new Map(),halls=[];
  const covers=new Map(shelters.map(site=>[site,new Set(site.shelter.inside.map(({x,z})=>x+','+z))]));
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    if(grid[z][x]==='#')continue;
    // A cabin or a cave is its own place, wall to wall; open country belongs to whichever site is near.
    const site=shelters.find(site=>covers.get(site).has(x+','+z))??sites.find(site=>site.shelter?false:site.type==='boss'?
      x>hold.left+1&&x<hold.right-1&&z>hold.top+1&&z<hold.bottom-1:!inHold(x,z)&&Math.hypot(x-site.x,z-site.z)<=7.5);
    if(site&&grid[z][x]!=='D'){area[z][x]=site.index;continue;}
    const patch=Math.floor(x/PATCH)+','+Math.floor(z/PATCH);
    if(!patches.has(patch)){patches.set(patch,sites.length+halls.length);halls.push({index:sites.length+halls.length,cells:[]});}
    area[z][x]=patches.get(patch);
    halls[patches.get(patch)-sites.length].cells.push({x,z});
  }
  // Scenery out in the country belongs to whatever patch it stands in.
  for(const entry of props)if(entry.room===wild)entry.room=area[entry.z][entry.x];

  // Coin is as scarce here as anywhere.
  chests.forEach((entry,i)=>Object.assign(entry,{id:'chest-'+i,gp:depth*(entry.boss?10:5),level:depth,
    grade:entry.boss?'lord':entry.grade??chestGrade(seeded(seed*7919+i))}));

  // ---- what happens on the way ----
  // Its own stream of chance, so the places above come out the same whatever is on the road.
  const chance=random(seed*31+7),stops=chance.shuffle(theme.road??[]);
  const first=stops.findIndex(stop=>stop.kind!=='ambush');
  if(first>0)[stops[0],stops[first]]=[stops[first],stops[0]];
  // A band met on the road is a lighter one than a place keeps: nobody chose to walk into it.
  const road=stops.map((stop,i)=>{
    if(!stop.band)return stop;
    const cap=Math.max(.25,depth),some=theme.monsters.filter(monster=>stop.band.includes(monster.name)&&monster.cr<=cap);
    const {group}=muster({type:'fight'},some.length?{...theme,monsters:some}:theme,chance,{levels,step:step-1,seen:new Map()});
    return {...stop,foes:group.map((monster,n)=>({id:'road-'+i+'-'+n,name:monster.name,cr:monster.cr,nickname:monster.name+' '+(n+1)+' (trail)'}))};
  });

  const [dx]=[west?1:0];
  const doors=[{id:'gate',room:lair.index,cell:gateCells[0],cells:gateCells,side:west?'west':'east',warded:true,label:'The Rime Gate',
    x1:doorX+dx,y1:gateZ,x2:doorX+dx,y2:gateZ+2},
    ...shelters.filter(site=>site.shelter.kind==='cabin').map(site=>cabinDoor(site.shelter,site.index))];

  const start=[];
  for(let z=camp.z-3;z<=camp.z+3;z++)for(let x=camp.x-3;x<=camp.x+3;x++)if(openAt(x,z))start.push([x,z]);
  const mid=([x,z])=>Math.abs(x-camp.x-way)+Math.abs(z-camp.z-1);
  start.sort((a,b)=>mid(a)-mid(b));

  // Blue ice grows out of the rock of the hold and the caves, and lights it. Forest and logs have none.
  const sconces=[];
  const faces=[];
  const rocky=new Set(shelters.filter(site=>site.shelter.kind==='cave').flatMap(({shelter})=>shelter.walls.map(({x,z})=>key(x,z))));
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(grid[z][x]==='.'&&!taken.has(key(x,z))){
    const side=SIDES.find(([ox,oz])=>grid[z+oz]?.[x+ox]==='#'&&(rocky.has(key(x+ox,z+oz))||inHold(x+ox,z+oz)));
    if(side)faces.push({x,z,dx:side[0],dz:side[1]});
  }
  for(const face of rng.shuffle(faces))if(sconces.every(other=>Math.abs(other.x-face.x)+Math.abs(other.z-face.z)>=11))sconces.push(face);
  const litter=rng.shuffle(cells.filter(({x,z})=>openAt(x,z))).slice(0,45).map(({x,z},i)=>({kind:i%3?'rubble':'bones',x,z}));

  const surge=planSurge(lair,{grid,area,doors,props,height:new Set(),rng,theme});
  if(surge)rooms[lair.index].text+=' '+SURGES[theme.id].warn;

  return {version:GENERATOR_VERSION,id:theme.id+'-'+seed+'-'+step+'-v'+GENERATOR_VERSION,seed,step,theme:theme.id,title:theme.name,open:true,
    cols,rows,grid:grid.map(line=>line.join('')),area,rooms,halls,doors,props,chests,foes,fights,fixtures,guards,scenes,sconces,litter,
    start:start.slice(0,Math.max(4,levels.length)),road,
    // Under the sky, not under rock: what the board needs to know to draw it so.
    outdoors:true,hold,shelters:shelters.map(({index,shelter:{kind,facing,walls,inside}})=>
      ({kind,...(facing&&{facing}),room:index,walls:walls.map(({x,z})=>[x,z]),inside:inside.map(({x,z})=>[x,z])})),
    trail:[...trail].filter(cell=>{const [x,z]=cell.split(',').map(Number);return grid[z][x]!=='#';}),
    quest:{need:SHARDS_NEEDED,gate:'gate',goals,camp:{x:camp.x,z:camp.z},lair:{x:doorX,z:gateZ}},
    landmark:{kind:theme.landmark.kind,x:west?hold.right-1:hold.left+1,z:lair.z},
    ...(surge&&{surges:[surge]})};
}

export function generateOpenFloor({theme,seed=1,levels=[3,3,3,3],step=0}){
  // A layout that walls somebody off is thrown away; the next one is drawn from a seed that follows from this one.
  for(let i=0;i<20;i++){
    const floor=attempt({theme,seed:(seed+i*7919)%2147483646,levels,step});
    if(floor)return {...floor,seed,id:theme.id+'-'+seed+'-'+step+'-v'+GENERATOR_VERSION};
  }
  throw Error('No open floor fits');
}
