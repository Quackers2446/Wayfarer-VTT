import {GUARD_KINDS,planGuard} from './delve-guards.mjs';
// Strings hand-built rooms into one dungeon floor (see DUNGEON_PLAN.md). The same seed, party and
// difficulty always give the same floor. This only decides what is where; it draws nothing.
import {readRoom,variants,MARKS} from './dungeon-rooms.mjs';
import {chestGrade,seeded} from './delve-loot.mjs';
import {raise,platformBands} from './dungeon-platforms.mjs';
import {planSurge,SURGES} from './dungeon-surges.mjs';

export const DIFFICULTIES=[{step:-2,name:'Gentle'},{step:-1,name:'Easy'},{step:0,name:'Matched'},{step:1,name:'Hard'},{step:2,name:'Brutal'}];
// 2014 DMG: easy, medium, hard and deadly XP for one character of each level.
const THRESHOLDS=[[25,50,75,100],[50,100,150,200],[75,150,225,400],[125,250,375,500],[250,500,750,1100],
  [300,600,900,1400],[350,750,1100,1700],[450,900,1400,2100],[550,1100,1600,2400],[600,1200,1900,2800],
  [800,1600,2400,3600],[1000,2000,3000,4500],[1100,2200,3400,5100],[1250,2500,3800,5700],[1400,2800,4300,6400],
  [1600,3200,4800,7200],[2000,3900,5900,8800],[2100,4200,6300,9500],[2400,4900,7300,10900],[2800,5700,8500,12700]];
const CR_XP={0.125:25,0.25:50,0.5:100,1:200,2:450,3:700,4:1100,5:1800,6:2300,7:2900,8:3900,9:5000,10:5900,11:7200,12:8400,13:10000,14:11500,15:13000};
const MULTIPLIERS=[.5,1,1.5,2,2.5,3,4,5];
/** Raise this whenever the same seed would build a different floor. A saved run keeps its floor, not just its seed. */
export const GENERATOR_VERSION=12;
// Rock between neighbouring rooms' slots: a two-wide passage with a square of wall on each side.
const GAP=4,SIDES=[[1,0],[-1,0],[0,1],[0,-1]];
const SIDE={north:[0,-1],south:[0,1],west:[-1,0],east:[1,0]};
const OPPOSITE={north:'south',south:'north',west:'east',east:'west'};

/** What the whole party's fights are measured against, shifted by the chosen difficulty. */
export function thresholds(levels,step=0){
  const total=[0,0,0,0];
  for(const level of levels){
    const shifted=level+step,scale=shifted>=1?1:shifted===0?.75:.5;
    THRESHOLDS[Math.min(20,Math.max(1,shifted))-1].forEach((xp,i)=>total[i]+=xp*scale);
  }
  return {easy:total[0],medium:total[1],hard:total[2],deadly:total[3]};
}
/** A group's XP as the DMG weighs it: more foes, more danger; a small or large party moves the step. */
export function adjustedXP(crs,partySize){
  if(!crs.length)return 0;
  const count=crs.length,step=count===1?1:count===2?2:count<=6?3:count<=10?4:count<=14?5:6;
  const shifted=step+(partySize<3?1:partySize>=6?-1:0);
  return crs.reduce((sum,cr)=>sum+CR_XP[cr],0)*MULTIPLIERS[shifted];
}

export function random(seed){
  let state=(seed>>>0)+0x6d2b79f5;
  const next=()=>{
    state=(state+0x6d2b79f5)>>>0;
    let t=Math.imul(state^state>>>15,1|state);
    t=(t+Math.imul(t^t>>>7,61|t))^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
  const int=n=>Math.floor(next()*n);
  const pick=list=>list[int(list.length)];
  const shuffle=list=>{const out=[...list];for(let i=out.length-1;i>0;i--){const j=int(i+1);[out[i],out[j]]=[out[j],out[i]];}return out;};
  return {next,int,pick,shuffle};
}

// ---------- which rooms, and how they join ----------
/** A winding main road from the gate to the boss, with side rooms off it, joined into loops. Slots are a coarse grid. */
function layout(rng,theme){
  const at=new Map(),nodes=[];
  const key=(x,z)=>x+','+z;
  const add=(type,x,z,from,side)=>{
    const node={type,x,z,from,sides:[]};
    at.set(key(x,z),node);nodes.push(node);
    if(from){from.sides.push(side);node.sides.push(OPPOSITE[side]);node.entry=OPPOSITE[side];}
    return node;
  };
  const free=node=>Object.entries(SIDE).filter(([,[dx,dz]])=>!at.has(key(node.x+dx,node.z+dz)));
  const grow=(from,type,way)=>{
    const ways=free(from);
    if(!ways.length)return null;
    const [side,[dx,dz]]=way??rng.pick(ways);
    return add(type,from.x+dx,from.z+dz,from,side);
  };
  for(let attempt=0;attempt<50;attempt++){
    at.clear();nodes.length=0;
    let here=add('entrance',0,0,null);
    const road=[here];
    for(const type of ['fight','fight','elite','boss']){
      here=grow(here,type);
      if(!here)break;
      road.push(here);
    }
    if(!here)continue;
    // Two of the three quiet rooms, so no two delves offer quite the same things to do.
    const extras=[...rng.shuffle(['merchant','puzzle','fountain']).slice(0,2),'shrine','chest',...(rng.next()<.5?['fight']:[])];
    let placed=0,backWay=false;
    for(const [i,type] of extras.entries()){
      // Side rooms hang off the road or each other, never off the gate or behind the boss.
      const hosts=rng.shuffle(nodes.filter(node=>node.type==='fight'||node.type==='elite')).filter(node=>free(node).length);
      // The first goes where it also touches the gate, if it can: a quiet way round the front one.
      const gate=nodes[0];
      const sneak=i===0&&hosts.flatMap(host=>free(host).map(way=>({host,way})))
        .find(({host,way:[,[dx,dz]]})=>Math.abs(host.x+dx-gate.x)+Math.abs(host.z+dz-gate.z)===1);
      if(sneak){grow(sneak.host,type,sneak.way);placed++;backWay=true;}
      else if(hosts.length&&grow(hosts[0],type))placed++;
    }
    if(placed===extras.length&&(backWay||attempt>=40))return {nodes,road,loops:loop(nodes,theme,rng)};
  }
  throw Error('No layout fits');
}

/** The ways a room can be turned so that it has a door on every one of these sides. */
const fitting=(room,joined)=>variants(room).filter(shape=>{
  const sides=new Set(readRoom(shape).doors.map(door=>door.side));
  return joined.every(side=>sides.has(side));
});

/**
 * Up to two passages between neighbouring rooms that are not already joined, so there is a way round.
 * The first, by the gate if it can be, stands open. A second is a shortcut, barred from the deeper end.
 */
function loop(nodes,theme,rng){
  const depth=node=>node.from?depth(node.from)+1:0;
  const takes=(node,side)=>theme.rooms.some(room=>room.type===node.type&&!room.tall&&fitting(room,[...node.sides,side]).length);
  const pairs=[];
  for(const a of nodes)for(const b of nodes){
    const side=['east','south'].find(side=>a.x+SIDE[side][0]===b.x&&a.z+SIDE[side][1]===b.z);
    if(!side||a.from===b||b.from===a)continue;
    pairs.push(depth(a)<=depth(b)?{from:a,to:b,side}:{from:b,to:a,side:OPPOSITE[side]});
  }
  const loops=[],gated=pair=>pair.from.type==='entrance'?0:1;
  for(const pair of rng.shuffle(pairs).sort((a,b)=>gated(a)-gated(b))){
    if(loops.length===2)break;
    const {from,to,side}=pair;
    if(!takes(from,side)||!takes(to,OPPOSITE[side]))continue;
    from.sides.push(side);to.sides.push(OPPOSITE[side]);
    loops.push({...pair,barred:loops.length>0});
  }
  return loops;
}

/** Choose a room, turned so that it has a door on every side it is joined by. */
function furnishSlot(node,theme,rng,used){
  const fits=room=>fitting(room,node.sides);
  const options=rng.shuffle(theme.rooms.filter(room=>room.type===node.type&&!room.tall)).sort((a,b)=>(used.get(a.id)??0)-(used.get(b.id)??0));
  for(const room of options){
    const shapes=fits(room);
    if(!shapes.length)continue;
    used.set(room.id,(used.get(room.id)??0)+1);
    return rng.pick(shapes);
  }
  throw Error('No '+node.type+' room fits');
}

// ---------- how high it all stands ----------
/** At most one tall room a floor: a fight turned into this theme's set piece. */
function setPiece(nodes,theme,rng){
  const tall=theme.rooms.filter(room=>room.tall);
  if(!tall.length||rng.next()>=.6)return;
  for(const node of rng.shuffle(nodes.filter(node=>node.type==='fight'||node.type==='elite'))){
    const shapes=fitting(rng.pick(tall),node.sides);
    if(shapes.length){node.shape=rng.pick(shapes);return;}
  }
}
/**
 * Each room's floor stands 0, 5 or 10 ft up, a step or two from the room before it. No two rooms are
 * ever more than 10 ft apart, so a passage between any of them can be stairs.
 */
function settle(nodes,rng){
  for(const node of nodes){
    const base=node.from?node.from.base+(node.type==='boss'?5:rng.pick([-5,0,5,5])):0;
    // A sunken room's doorways stand above its floor, which cannot go below the ground.
    node.base=Math.max(readRoom(node.shape).doorFt,Math.min(10,Math.max(0,base)));
  }
}
/**
 * The heights along a passage: level with the room at each end, with a square of stair before the turn
 * and after it, as the climb needs. `cells` are its own squares; the doorway beyond stands at `to`.
 */
function slope(from,to,side,cells){
  const [dx,dz]=SIDE[side],axis=dx?'x':'z',sign=dx||dz,further=sign>0?to:from,mid=(dx?further.slotLeft:further.slotTop)-3;
  const rise=to.base-from.base,step=Math.sign(rise)*5;
  const run=keep=>[...new Set(cells.map(cell=>cell[axis]).filter(keep))].sort((a,b)=>sign*(a-b));
  const before=run(u=>sign>0?u<mid:u>mid+1),after=run(u=>sign>0?u>mid+1:u<mid);
  const halfway=list=>list[Math.floor(list.length/2)];
  const flights=!rise?[]:Math.abs(rise)===10?[halfway(before),halfway(after)]:[halfway(after.length>=before.length?after:before)];
  const way=(rise>0?side:OPPOSITE[side])[0];
  return cell=>{
    const at=sign*cell[axis],below=flights.filter(u=>sign*u<at).length,ft=from.base+below*step;
    return flights.includes(cell[axis])?{ft:ft+step/2,way,kind:'stairs'}:{ft};
  };
}

// ---------- putting it on the floor ----------
function place(nodes){
  const xs=[...new Set(nodes.map(node=>node.x))].sort((a,b)=>a-b),zs=[...new Set(nodes.map(node=>node.z))].sort((a,b)=>a-b);
  const widest=xs.map(x=>Math.max(...nodes.filter(node=>node.x===x).map(node=>node.shape.grid[0].length)));
  const deepest=zs.map(z=>Math.max(...nodes.filter(node=>node.z===z).map(node=>node.shape.grid.length)));
  const starts=sizes=>sizes.reduce((list,size)=>[...list,list.at(-1)+size+GAP],[1]);
  const left=starts(widest),top=starts(deepest);
  for(const node of nodes){
    const column=xs.indexOf(node.x),row=zs.indexOf(node.z);
    node.w=node.shape.grid[0].length;node.d=node.shape.grid.length;
    node.left=left[column]+Math.floor((widest[column]-node.w)/2);
    node.top=top[row]+Math.floor((deepest[row]-node.d)/2);
    node.slotLeft=left[column];node.slotTop=top[row];
  }
  return {cols:left.at(-1)-GAP+1,rows:top.at(-1)-GAP+1};
}
const doorOn=(node,side)=>{
  const door=readRoom(node.shape).doors.find(entry=>entry.side===side);
  return {x:node.left+door.x,z:node.top+door.z};
};
/** A doorway's two squares: the one the room marks, and the next along that wall. */
const doorway=(cell,side)=>[cell,side==='north'||side==='south'?{x:cell.x+1,z:cell.z}:{x:cell.x,z:cell.z+1}];
/** The door itself: two squares of edge on the room's side of its doorway, so shutting it closes the room off. */
function doorEdge({x,z},side){
  const [dx,dz]=SIDE[side];
  return dx?{x1:x+(dx<0?1:0),y1:z,x2:x+(dx<0?1:0),y2:z+2}:{x1:x,y1:z+(dz<0?1:0),x2:x+2,y2:z+(dz<0?1:0)};
}
/** The corridor squares from one room's doorway to the next's, two wide: along, across in the gap, along. */
function corridor(from,to,side){
  const a=doorOn(from,side),b=doorOn(to,OPPOSITE[side]),[dx]=SIDE[side],along=dx?'x':'z',across=dx?'z':'x';
  // The middle of the gap between the two slots.
  const further=(dx||SIDE[side][1])>0?to:from,mid=(dx?further.slotLeft:further.slotTop)-3;
  const path=[],here={...a};
  const walk=(axis,goal)=>{while(here[axis]!==goal){here[axis]+=Math.sign(goal-here[axis]);path.push({...here});}};
  walk(along,mid);walk(across,b[across]);walk(along,b[along]);
  const cells=new Map();
  for(const {x,z} of path.slice(0,-1))for(const [ox,oz] of [[0,0],[1,0],[0,1],[1,1]])cells.set((x+ox)+','+(z+oz),{x:x+ox,z:z+oz});
  return [...cells.values()];
}

/** The furniture for a square, in this theme's own terms. */
function propFor(theme,room,is){
  if(is==='cover')return room.props?.c??theme.props?.cover??'rubble';
  const plain={fire:'brazier',pillar:'pillar',shrine:'shrine',hazard:'hazard',web:'web',trader:'trader',lever:'lever',fountain:'fountain',coins:'coins'};
  return plain[is]&&(theme.props?.[is]??plain[is]);
}

/** Where each of a band goes, in order. A Large creature needs four squares together. */
function deploy(group,spots,order=()=>spots,heightOf=()=>0,roams=()=>true){
  const free=new Set(spots.map(spot=>spot.x+','+spot.z));
  return group.map(monster=>{
    const cells=({x,z})=>monster.size==='L'?[[x,z],[x+1,z],[x,z+1],[x+1,z+1]]:[[x,z]];
    // A big one needs all four squares on the same level, somewhere it can walk down from.
    const spot=order(monster).find(spot=>cells(spot).every(square=>free.has(square[0]+','+square[1])&&heightOf(square)===heightOf([spot.x,spot.z])&&
      (monster.size!=='L'||roams(square))));
    if(spot)for(const [x,z] of cells(spot))free.delete(x+','+z);
    return spot;
  });
}

// ---------- who is waiting ----------
export function muster(node,theme,rng,{levels,step,seen,perch=false,lord=null,banned=null}){
  const bars=thresholds(levels,step),size=levels.length;
  const level=Math.max(1,Math.round(levels.reduce((a,b)=>a+b,0)/size)+step);
  // A named boss brings more help when the fight turns, so it starts with less.
  let target=node.type==='boss'?bars.deadly*(lord?.cr?.8:1):node.type==='elite'?bars.hard:bars.medium+(bars.hard-bars.medium)*rng.next()*.5;
  // The last boss has its trick and its reinforcements, so its escort is sized for the party as it really is, not
  // for the deeper floor it stands on.
  if(node.type==='boss'&&lord?.under)target=thresholds(levels.map(level=>Math.max(1,level-lord.under)),step).deadly*(size<2?.5:1);
  const cap=Math.max(.25,level+(node.type==='boss'?2:1));
  const most=Math.min(theme.crowd??8,size*2);
  // A boss room always has its lord: a party too weak for any of them meets the least.
  const fresh=theme.monsters.filter(monster=>monster.boss&&!banned?.has(monster.boss)&&!banned?.has(monster.name));
  const lords=node.type!=='boss'?[]:lord?[lord]:fresh.length?fresh:theme.monsters.filter(monster=>monster.boss);
  // A named boss is chosen by the party's level, so it stands whatever the room's budget says.
  let leaders=lord&&node.type==='boss'?[lord]:lords.filter(monster=>monster.cr<=cap&&adjustedXP([monster.cr],size)<=target);
  const outmatched=lords.length>0&&!leaders.length;
  if(outmatched){const least=Math.min(...lords.map(monster=>monster.cr));leaders=lords.filter(monster=>monster.cr===least);}
  const strongest=Math.max(0,...leaders.map(monster=>monster.cr));
  // Choose among similarly strong bosses before filling the room to its budget.
  const leader=leaders.length?rng.pick(leaders.filter(monster=>CR_XP[monster.cr]>=CR_XP[strongest]*.6)):null;
  const roster=theme.monsters.filter(monster=>!monster.lordOnly && monster.cr<=Math.min(cap,leader?.cr??cap) && monster!==leader && monster.name!==leader?.name);
  const front=roster.filter(monster=>!monster.ranged),back=roster.filter(monster=>monster.ranged);
  let best=null;
  for(let attempt=0;attempt<300;attempt++){
    const count=outmatched||!roster.length?1:1+rng.int(most),group=leader?[leader]:[rng.pick(roster)];
    // A band is mostly one or two kinds, not a zoo, and often one of the two fights from the back.
    const mixed=front.length&&back.length&&rng.next()<.7;
    const kinds=mixed?[rng.pick(front),rng.pick(back)]:[rng.pick(roster),rng.pick(roster)];
    while(group.length<count)group.push(mixed?kinds[group.length%2]:rng.pick(kinds));
    const worth=adjustedXP(group.map(monster=>monster.cr),size);
    const repeats=group.reduce((total,monster)=>total+Math.min(seen.get(monster.name)??0,2),0)/group.length;
    // Shooters who start above the party are worth more than their challenge says: bring a little less.
    const aim=perch&&group.some(monster=>monster.ranged)?target*.9:target;
    const score=Math.abs(worth-aim)/aim+(worth>aim*1.15?1+worth/aim:0)+(group.length>6?.1*(group.length-6):0)+(group.length<2?.2:0)+repeats*.09;
    if(!best||score<best.score)best={score,group,worth};
  }
  return {target:Math.round(target),worth:best.worth,group:best.group.sort((a,b)=>b.cr-a.cr)};
}

/** Squares in a room a creature may start on, those marked for it first, never in a doorway. */
function standing(node,grid,doors){
  const open=(x,z)=>MARKS[grid[z]?.[x]]?.move==='open'&&!'Dh'.includes(grid[z][x]);
  const clear=(x,z)=>open(x,z)&&doors.every(door=>Math.max(Math.abs(door.x-x),Math.abs(door.z-z))>1);
  const {spawns}=readRoom(node.shape);
  const marked=[...spawns.boss,...spawns.strong,...spawns.minion].map(({x,z})=>({x:x+node.left,z:z+node.top}));
  const found=new Map(marked.map(cell=>[cell.x+','+cell.z,cell]));
  const queue=[...found.values()];
  if(!queue.length)queue.push({x:node.left+Math.floor(node.w/2),z:node.top+Math.floor(node.d/2)});
  const seen=new Set(queue.map(cell=>cell.x+','+cell.z));
  for(const from of queue)for(const [dx,dz] of SIDES){
    const x=from.x+dx,z=from.z+dz,id=x+','+z;
    if(seen.has(id)||x<=node.left||z<=node.top||x>=node.left+node.w-1||z>=node.top+node.d-1)continue;
    seen.add(id);queue.push({x,z});
    if(clear(x,z))found.set(id,{x,z});
  }
  return [...found.values()].filter(cell=>open(cell.x,cell.z));
}

/**
 * One floor: `levels` is the party's character levels, `step` the difficulty from -2 to +2.
 * Squares are [x,z]; `grid` rows use the room marks, with '#' for everything solid between rooms.
 */
export function generateFloor({theme,seed=1,levels=[3,3,3,3],step=0,lord=null,banned=null}){
  // An open floor lays itself out its own way; what it returns has the same shape.
  if(theme.generate)return theme.generate({theme,seed,levels,step});
  const rng=random(seed),{nodes,road,loops}=layout(rng,theme),used=new Map();
  for(const node of nodes)node.shape=furnishSlot(node,theme,rng,used);
  // Heights come off their own stream of chance.
  const lie=seeded(seed*31+7),high={next:lie,pick:list=>list[Math.floor(lie()*list.length)],
    shuffle:list=>{const out=[...list];for(let i=out.length-1;i>0;i--){const j=Math.floor(lie()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}};
  setPiece(nodes,theme,high);
  settle(nodes,high);
  const {cols,rows}=place(nodes);
  const grid=Array.from({length:rows},()=>Array(cols).fill('#'));
  /** Which room or corridor each open square belongs to, so it can be shown when first seen. */
  const area=Array.from({length:rows},()=>Array(cols).fill(-1));
  nodes.forEach((node,index)=>{
    node.index=index;
    node.shape.grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
      if(mark==='#'||mark==='D')return;
      // Monster spots are only floor once the monsters have left them.
      grid[node.top+z][node.left+x]='smbz'.includes(mark)?'.':mark;area[node.top+z][node.left+x]=index;
    }));
  });
  const doors=[],halls=[];
  /** Every square that stands above the ground, by 'x,z'. */
  const ground=new Map(),climbs=[],bridges=[];
  const put=(x,z,cell)=>{if(cell.ft||cell.way)ground.set(x+','+z,cell);else ground.delete(x+','+z);};
  const climb=(link,dx=0,dz=0)=>climbs.push({id:link.kind+'-'+climbs.length,kind:link.kind,x:link.x+dx,z:link.z+dz,tx:link.tx+dx,tz:link.tz+dz,
    ...(link.kind==='rock'&&{dc:12})});
  for(const node of nodes){
    const read=readRoom(node.shape);
    for(const cell of read.cells){
      if(cell.is==='wall'||cell.is==='door'||cell.is==='chasm')continue;
      const tier=read.heights.get(cell.x+','+cell.z);
      put(node.left+cell.x,node.top+cell.z,{ft:node.base-read.doorFt+(tier?.ft??0),...(tier?.way&&{way:tier.way,kind:'stairs'})});
    }
    for(const link of read.links)climb(link,node.left,node.top);
    if(read.decks.size)bridges.push({kind:'bridge',name:'a bridge',room:node.index,cells:[...read.decks].map(([key,ft])=>{
      const [x,z]=key.split(',').map(Number);
      return {x:node.left+x,z:node.top+z,ft:node.base-read.doorFt+ft};
    })});
  }
  /** A passage between two rooms, with its door at the far end. */
  const join=(from,to,side,door)=>{
    const hall=nodes.length+halls.length,far=OPPOSITE[side];
    const out=doorway(doorOn(from,side),side),into=doorway(doorOn(to,far),far);
    for(const {x,z} of out){grid[z][x]='.';area[z][x]=from.index;put(x,z,{ft:from.base});}
    const way=corridor(from,to,side).filter(({x,z})=>!out.some(cell=>cell.x===x&&cell.z===z)),heightOf=slope(from,to,side,way);
    const cells=[...way,...into];
    for(const {x,z} of cells){grid[z][x]='.';area[z][x]=hall;}
    for(const cell of way)put(cell.x,cell.z,heightOf(cell));
    for(const {x,z} of into)put(x,z,{ft:to.base});
    halls.push({index:hall,cells});
    for(const {x,z} of into)grid[z][x]='D';
    doors.push({...door,room:to.index,cell:into[0],cells:into,side:far,...doorEdge(into[0],far)});
  };
  for(const node of nodes.filter(node=>node.from))join(node.from,node,OPPOSITE[node.entry],{id:'door-'+node.index});
  loops.forEach(({from,to,side,barred},i)=>join(from,to,side,{id:'door-loop-'+i,loop:true,...(barred&&{barred:true})}));

  const rooms=nodes.map(node=>({index:node.index,type:node.type,id:node.shape.id,name:node.shape.name,text:node.shape.text,
    x:node.left,z:node.top,w:node.w,d:node.d,from:node.from?.index??null,road:road.includes(node),base:node.base,...(node.shape.tall&&{tall:true})}));

  // Cover takes the shape the room names; marks elsewhere are what they say.
  const props=[],chests=[];
  for(const node of nodes){
    const {cells}=readRoom(node.shape);
    for(const cell of cells){
      const x=node.left+cell.x,z=node.top+cell.z;
      const kind=propFor(theme,node.shape,cell.is);
      if(kind)props.push({kind,x,z,room:node.index,...facing(grid,x,z)});
      if(cell.is==='chest')chests.push({room:node.index,x,z});
    }
  }

  // Raised ground: the lord's dais, and now and then a gallery over a fight, so there is high ground to hold.
  const furnished=[],onTop=new Set(),daises=new Set();
  for(const node of nodes){
    if(node.shape.tiers||!['fight','elite','boss'].includes(node.type)||node.type!=='boss'&&rng.next()>=.55)continue;
    const platform=raise(node,{grid,area,doors,rng,theme,entry:doorOn(node,node.entry),boss:node.type==='boss'});
    if(!platform)continue;
    const {climbs:ways=[],...rest}=platform;
    rest.cells=rest.cells.map(cell=>({...cell,ft:node.base+cell.ft}));
    furnished.push(rest);
    for(const {x,z,...cell} of rest.cells){put(x,z,cell);onTop.add(x+','+z);if(rest.kind==='dais')daises.add(x+','+z);}
    for(const link of ways)climb(link);
    rooms[node.index].text+=' There is '+platform.name+' here: climb it, and you hold the high ground.';
  }
  /** Squares that are not simply their room's own floor, where nothing is strewn or set down. */
  const uneven=new Set();
  for(const node of nodes)for(let z=node.top;z<node.top+node.d;z++)for(let x=node.left;x<node.left+node.w;x++){
    const cell=ground.get(x+','+z);
    if(area[z]?.[x]===node.index&&(cell?.way||grid[z][x]!=='~'&&(cell?.ft??0)!==node.base))uneven.add(x+','+z);
  }
  // Nothing is strewn under a bridge either: it would poke up through the planks.
  for(const bridge of bridges)for(const {x,z} of bridge.cells)uneven.add(x+','+z);
  const stair=spot=>Boolean(ground.get(spot.x+','+spot.z)?.way);
  /** How many steps a square stands above its room's floor. */
  const highest=spot=>((ground.get(spot.x+','+spot.z)?.ft??0)-(nodes[area[spot.z][spot.x]]?.base??0))/5;
  // Everything else that is raised: the floors of upper rooms, their tiers, and the stairs between.
  const floors=new Map();
  for(const [key,cell] of ground){
    if(onTop.has(key))continue;
    const [x,z]=key.split(',').map(Number),room=area[z][x];
    if(!floors.has(room))floors.set(room,{kind:'floor',name:'the upper floor',room,cells:[]});
    floors.get(room).cells.push({x,z,...cell});
  }
  const platforms=[...floors.values(),...furnished,...bridges];

  const foes=[],fights=[],count=new Map(),seen=new Map(),scenes={},captives=[];
  for(const node of nodes){
    const spots=standing(node,grid,doors.flatMap(door=>door.cells)).filter(spot=>!stair(spot));
    if(node.type==='boss'){
      // The prize sits at the back, as far from the way in as the room allows.
      const way=doorOn(node,node.entry),far=cell=>Math.abs(cell.x-way.x)+Math.abs(cell.z-way.z);
      const back=[];
      for(let z=node.top+1;z<node.top+node.d-1;z++)for(let x=node.left+1;x<node.left+node.w-1;x++)
        if(grid[z][x]==='.'&&!stair({x,z})&&!spots.slice(0,8).some(spot=>spot.x===x&&spot.z===z))back.push({x,z});
      // On the lord's dais if there is one, else at the very back.
      const prize=back.sort((a,b)=>highest(b)*40+far(b)-highest(a)*40-far(a))[0];
      grid[prize.z][prize.x]='C';chests.push({room:node.index,x:prize.x,z:prize.z,boss:true});
    }
    if(!['fight','elite','boss'].includes(node.type))continue;
    const perch=spots.some(spot=>highest(spot)>0);
    const fight=muster(node,theme,rng,{levels,step,seen,perch,lord,banned});
    for(const name of new Set(fight.group.map(monster=>monster.name)))seen.set(name,(seen.get(name)??0)+1);
    fights.push({room:node.index,target:fight.target,worth:fight.worth});
    // What they are busy with when the party finds them. A lord waits for no one.
    const scene=node.type==='boss'?null:stage(node,fight.group,{theme,grid,doors,props,chests,uneven,rng,captive:!captives.length});
    if(scene){
      scenes[node.index]=scene.line;
      if(scene.captive)captives.push({...scene.pieces[0],room:node.index,style:scene.pieces[0].kind});
    }
    const way=doorOn(node,node.entry),from=cell=>Math.abs(cell.x-way.x)+Math.abs(cell.z-way.z);
    const open=spots.filter(spot=>!'Cc#'.includes(grid[spot.z][spot.x])&&!scene?.pieces.some(piece=>piece.x===spot.x&&piece.z===spot.z));
    // The front line stands by what it was doing; those who shoot keep well back, behind something if they can.
    const near=scene&&[...open].sort((a,b)=>away(a,scene.pieces)-away(b,scene.pieces));
    const behind=spot=>SIDES.some(([dx,dz])=>'cp'.includes(grid[spot.z+dz]?.[spot.x+dx]??' '))?2:0;
    const rear=[...open].sort((a,b)=>from(b)+behind(b)+highest(b)*4-from(a)-behind(a)-highest(a)*4);
    // The lord holds the top of their own dais.
    const throne=node.type==='boss'?[...open].sort((a,b)=>highest(b)-highest(a)):null;
    const places=deploy(fight.group,open,monster=>monster.ranged?rear:monster.boss&&throne&&highest(throne[0])?throne:near??open,
      spot=>ground.get(spot[0]+','+spot[1])?.ft??0,
      // A loft or a gallery on a ladder is a trap for something ten feet across: doorway level, or a stepped dais.
      spot=>(ground.get(spot[0]+','+spot[1])?.ft??0)===node.base||daises.has(spot[0]+','+spot[1]));
    // In a band of three or more, now and then one has nodded off.
    const dozer=scene&&fight.group.length>=3&&rng.next()<.35?fight.group.length-1:-1;
    fight.group.forEach((monster,i)=>{
      const spot=places[i];
      if(!spot)return;
      const leader=node.type==='boss'&&i===0&&Boolean(monster.boss);
      const number=leader?0:(count.get(monster.name)??0)+1;if(number)count.set(monster.name,number);
      foes.push({id:'foe-'+foes.length,name:monster.name,cr:monster.cr,nickname:leader?monster.boss:monster.name+' '+number,room:node.index,x:spot.x,z:spot.z,leader,
        ...(monster.size==='L'&&{size:'L'}),...(i===dozer?{asleep:true,dozing:true}:scene&&{offGuard:true})});
    });
    if(node.type!=='fight'||rng.next()<.5)column(node,{theme,grid,doors,props,chests,uneven,foes,rng});
  }
  const depth=Math.max(1,Math.round(levels.reduce((a,b)=>a+b,0)/levels.length)+step);
  // Whatever sleeps on a hoard is not part of any fight: it is there to be crept past.
  const hoards=new Set();
  for(const node of nodes)for(const cell of readRoom(node.shape).cells.filter(cell=>cell.is==='sleeper')){
    const sleeper=theme.sleepers.find(entry=>depth<=(entry.upTo??Infinity));
    foes.push({id:'foe-'+foes.length,name:sleeper.name,cr:sleeper.cr,nickname:sleeper.nickname,room:node.index,
      x:node.left+cell.x,z:node.top+cell.z,leader:false,asleep:true,...(sleeper.size==='L'&&{size:'L'})});
    hoards.add(node.index);
  }
  // Coin is scarce: five gold to a plain chest for each level of the floor, whatever the party's size.
  // Grades come off their own stream, so they leave the rest of the floor's layout as it was.
  chests.forEach((chest,i)=>Object.assign(chest,{id:'chest-'+i,gp:depth*(chest.boss?10:5),level:depth,
    grade:chest.boss?'lord':hoards.has(chest.room)?'gilded':chestGrade(seeded(seed*7919+i))}));

  // The party gathers in the gatehouse, as far from its way out as four squares allow.
  const gate=nodes[0],way=doorOn(gate,gate.sides[0]);
  const start=[];
  for(let z=gate.top+1;z<gate.top+gate.d-1;z++)for(let x=gate.left+1;x<gate.left+gate.w-1;x++)if(grid[z][x]==='.')start.push([x,z]);
  start.sort((a,b)=>(Math.abs(b[0]-way.x)+Math.abs(b[1]-way.z))-(Math.abs(a[0]-way.x)+Math.abs(a[1]-way.z)));

  const extra=furnishings(nodes,grid,props,{doors,chests,foes,scenes,uneven,start:start.slice(0,Math.max(4,levels.length)),depth,theme,seed});
  // Now and then a plain chest in a treasure room is no chest at all. The lord's, the locked and the hoards never are.
  const lies=seeded(seed*6151+17);
  for(const chest of chests)if(!chest.boss&&!chest.lock&&chest.grade!=='gilded'&&rooms[chest.room].type==='chest'&&lies()<.35)chest.mimic=true;
  for(const {x,z,room,style} of captives)extra.fixtures.push({id:'fx-'+extra.fixtures.length,kind:'captive',style,x,z,room});
  const lair=nodes.find(node=>node.type==='boss'),landmark=theme.landmark&&beacon(lair,grid);
  const strongroom=rooms.find(room=>room.id==='keep-strongroom');
  const strongroomChest=strongroom&&chests.find(chest=>chest.room===strongroom.index);
  const traps=strongroomChest?[{
    id:'strongroom-spike-plate',kind:'trap',name:'Spike pressure plate',
    placement:{kind:'point',point:[(strongroomChest.x-.5)/cols,(strongroomChest.z+.5)/rows],verified:true},
    discoveryDC:12,disarmDC:12,dc:12,uses:1,
    discoveryText:'One floor tile dips slightly. Four metal-lined slots surround the pressure plate.',
    text:'The plate is wedged in place.',
    effects:[{kind:'damage',save:'dex',onSave:'none',damage:[{formula:depth>=5?'2d6':'1d6',type:'piercing'}]}],
  }]:[];
  // Gloom: some rooms with braziers stand black until someone lights them.
  const gloom=[];
  for(const node of nodes){
    if(!['fight','elite','boss'].includes(node.type))continue;
    const braziers=props.filter(prop=>prop.room===node.index&&prop.kind==='brazier');
    if(braziers.length<2||rng.next()>=.7)continue;
    for(const brazier of braziers)brazier.cold=true;
    gloom.push(node.index);
    rooms[node.index].text+=' It is black in here, but '+(braziers.length>2?braziers.length+' cold braziers':'two cold braziers')+' stand ready to be lit.';
  }
  // Some floors will not hold still: a third of the room lights up each round and erupts the round after.
  const surges=[];
  for(const node of nodes){
    if(!['fight','elite','boss'].includes(node.type)||node.type!=='boss'&&rng.next()>=.5)continue;
    const surge=planSurge(node,{grid,area,doors,props,height:uneven,rng,theme});
    if(!surge)continue;
    surges.push(surge);
    rooms[node.index].text+=' '+SURGES[theme.id].warn;
  }
  return {version:GENERATOR_VERSION,id:theme.id+'-'+seed+'-'+step+'-v'+GENERATOR_VERSION,seed,step,theme:theme.id,title:theme.name,cols,rows,grid:grid.map(line=>line.join('')),area,rooms,halls,doors,props,chests,foes,fights,
    start:start.slice(0,Math.max(4,levels.length)),scenes,...(landmark&&{landmark:{...landmark,kind:theme.landmark.kind}}),
    ...(traps.length&&{traps}),...(platforms.length&&{platforms}),...(climbs.length&&{climbs}),...(surges.length&&{surges}),...extra,...(gloom.length&&{gloom}),...dim(levelLitter(dressing(grid,area,rooms,rng,props),uneven),area,gloom)};
}

/** A lone room with its own door shut, for looking at one before it goes into a floor. */
export function roomFloor({theme,room,seed=1}){
  const rng=random(seed),read=readRoom(room),cols=read.cols+2,rows=read.rows+2;
  const grid=Array.from({length:rows},()=>Array(cols).fill('#')),area=Array.from({length:rows},()=>Array(cols).fill(-1));
  const props=[],chests=[],foes=[],doors=[];
  for(const cell of read.cells){
    const x=cell.x+1,z=cell.z+1;
    if(cell.is!=='wall'&&cell.is!=='door'){grid[z][x]=['strong','minion','boss','sleeper'].includes(cell.is)?'.':cell.mark;area[z][x]=0;}
    const kind=propFor(theme,room,cell.is);
    if(kind)props.push({kind,x,z,room:0,...facing(grid,x,z)});
    if(cell.is==='chest')chests.push({room:0,x,z,id:'chest-'+chests.length,gp:15,level:3});
    if(cell.is==='sleeper'){
      const sleeper=theme.sleepers[0];
      foes.push({name:sleeper.name,cr:sleeper.cr,nickname:sleeper.nickname,room:0,x,z,leader:false,asleep:true});
    }
    if(['strong','minion','boss'].includes(cell.is)){
      const pool=theme.monsters.filter(monster=>cell.is==='boss'?monster.boss:cell.is==='strong'?monster.cr>=.5&&monster.cr<=1:monster.cr<.5);
      const monster=rng.pick(pool);
      foes.push({name:monster.name,cr:monster.cr,nickname:monster.name+' '+(foes.length+1),room:0,x,z,leader:cell.is==='boss'});
    }
    if(cell.is==='door'){
      const {side}=read.doors.find(door=>door.x===cell.x&&door.z===cell.z),cells=doorway({x,z},side);
      for(const square of cells){grid[square.z][square.x]='D';area[square.z][square.x]=0;}
      doors.push({id:'door-'+doors.length,room:0,cell:cells[0],cells,side,...doorEdge(cells[0],side)});
    }
  }
  const start=[];
  for(let z=rows-2;z>0&&start.length<4;z--)for(let x=1;x<cols-1&&start.length<4;x++)
    if(grid[z][x]==='.'&&!foes.some(foe=>foe.x===x&&foe.z===z))start.push([x,z]);
  const rooms=[{index:0,type:room.type,id:room.id,name:room.name,text:room.text,x:1,z:1,w:read.cols,d:read.rows,from:null,road:true}];
  const raised=[...read.heights].map(([key,{ft,way}])=>{const [x,z]=key.split(',').map(Number);return {x:x+1,z:z+1,ft,...(way&&{way,kind:'stairs'})};});
  const climbs=read.links.map((link,i)=>({id:link.kind+'-'+i,kind:link.kind,x:link.x+1,z:link.z+1,tx:link.tx+1,tz:link.tz+1,...(link.kind==='rock'&&{dc:12})}));
  return {version:GENERATOR_VERSION,id:theme.id+'-room',seed,step:0,theme:theme.id,title:room.name,cols,rows,grid:grid.map(line=>line.join('')),area,rooms,halls:[],doors,props,chests,foes,fights:[],start,
    ...(raised.length&&{platforms:[{kind:'floor',name:'the upper floor',room:0,cells:raised}]}),...(climbs.length&&{climbs}),
    ...furnishings([{index:0,left:1,top:1,w:read.cols,d:read.rows,type:room.type}],grid,props,{doors,chests,foes,scenes:{},start,depth:3,theme,seed,dressed:false}),
    ...dressing(grid,area,rooms,rng,props)};
}

// ---------- what a room is used for ----------
/** Things too big to step over: standing by one is cover, and walking through it is slow. */
const BULKY=new Set(['crate','keg','barrel','rack','bench','trough','crucible','anvil','orecart','coal','bunk','dicetable','cookfire','cage','cocoon','column','spire']);
const away=(cell,pieces)=>Math.min(...pieces.map(piece=>Math.abs(piece.x-cell.x)+Math.abs(piece.z-cell.z)));
const touching=(list,x,z,reach=1)=>list.some(cell=>Math.max(Math.abs(cell.x-x),Math.abs(cell.z-z))<=reach);
/** Bare floor in this room, clear of its doorways and of anything already there. */
function spare(node,{grid,doors,props,chests,uneven},x,z){
  return !uneven?.has(x+','+z)&&x>node.left&&z>node.top&&x<node.left+node.w-1&&z<node.top+node.d-1&&grid[z][x]==='.'&&
    !touching(doors.flatMap(door=>door.cells),x,z,2)&&!touching(chests,x,z)&&!props.some(prop=>prop.x===x&&prop.z===z);
}

/** What the band was doing: something its leader would do, set out toward the back of the room. */
function stage(node,group,{theme,grid,doors,props,chests,uneven,rng,captive}){
  const known=(theme.scenes??[]).filter(scene=>captive||!scene.captive);
  let fit=known.filter(scene=>scene.for.includes(group[0].name));
  if(!fit.length)fit=known.filter(scene=>group.some(monster=>scene.for.includes(monster.name)));
  if(!fit.length)return null;
  const scene=rng.pick(fit),way=doorOn(node,node.entry),runs=[];
  const free=(x,z)=>spare(node,{grid,doors,props,chests,uneven},x,z);
  for(let z=node.top+1;z<node.top+node.d-1;z++)for(let x=node.left+1;x<node.left+node.w-1;x++)for(const [dx,dz] of [[1,0],[0,1]]){
    const cells=scene.pieces.map((_,i)=>({x:x+dx*i,z:z+dz*i}));
    if(cells.every(cell=>free(cell.x,cell.z)))runs.push({cells,far:Math.abs(x-way.x)+Math.abs(z-way.z),along:dx});
  }
  if(!runs.length)return null;
  const run=rng.pick(runs.sort((a,b)=>b.far-a.far).slice(0,6));
  const pieces=scene.pieces.map((kind,i)=>({kind,...run.cells[i],room:node.index,dx:run.along?0:-1,dz:run.along?-1:0}));
  for(const piece of pieces){props.push(piece);if(BULKY.has(piece.kind))grid[piece.z][piece.x]='c';}
  return {line:scene.line,captive:scene.captive,pieces};
}

/** A cracked column standing where it can be pushed over onto somebody. */
export function column(node,{theme,grid,doors,props,chests,uneven,foes,rng}){
  const kind=theme.props?.column??'column',mine=foes.filter(foe=>foe.room===node.index);
  const inside=(x,z)=>grid[z]?.[x]!==undefined&&!'#p'.includes(grid[z][x]);
  const held=(x,z)=>mine.some(foe=>{const side=foe.size==='H'?2:foe.size==='L'?1:0;return x>=foe.x&&x<=foe.x+side&&z>=foe.z&&z<=foe.z+side;});
  const spots=[];
  for(let z=node.top+1;z<node.top+node.d-1;z++)for(let x=node.left+1;x<node.left+node.w-1;x++){
    if(!spare(node,{grid,doors,props,chests,uneven},x,z)||held(x,z)||SIDES.some(([dx,dz])=>!inside(x+dx,z+dz)))continue;
    // Room to stand behind it, and someone in front who would be under it.
    if(SIDES.some(([dx,dz])=>grid[z-dz][x-dx]==='.'&&!held(x-dx,z-dz)&&inside(x+dx*2,z+dz*2)&&(held(x+dx,z+dz)||held(x+dx*2,z+dz*2))))spots.push({x,z});
  }
  if(!spots.length)return;
  const {x,z}=rng.pick(spots);
  props.push({kind,x,z,room:node.index});grid[z][x]='c';
}

/** A square of rock behind the lord's room, for something tall enough to be seen across the dark. */
function beacon(node,grid){
  const far=OPPOSITE[node.entry],[dx,dz]=SIDE[far],across=dx?node.d:node.w;
  for(let off=0;off<across/2;off++)for(const sign of [1,-1]){
    const along=Math.floor(across/2)+off*sign;
    const x=node.left+(dx?dx>0?node.w-1:0:along),z=node.top+(dz?dz>0?node.d-1:0:along);
    if(grid[z]?.[x]==='#')return {x,z};
  }
  return null;
}
/** The way from a square to the wall beside it, for anything that stands with its back to one. */
function facing(grid,x,z){
  const side=SIDES.find(([dx,dz])=>(grid[z+dz]?.[x+dx]??'#')==='#');
  return side&&{dx:side[0],dz:side[1]};
}

/**
 * Each set a room names is a few things that belong together (a smith's corner, a cart beside its ore),
 * stood side by side along one wall, in a corner where there is one. A room with no room for them goes bare.
 */
function dressRooms(nodes,grid,props,{doors,chests,fixtures,foes,start,uneven,theme,rng}){
  const near=(list,x,z,reach=1)=>list.some(cell=>Math.max(Math.abs(cell.x-x),Math.abs(cell.z-z))<=reach);
  const kept=[...chests,...fixtures],ways=doors.flatMap(door=>door.cells),placed=[];
  const wall=(x,z)=>(grid[z]?.[x]??'#')==='#';
  for(const node of nodes){
    for(const name of theme.dress?.[node.shape.id]??[]){
      const pieces=theme.sets[name];
      const free=(x,z)=>grid[z]?.[x]==='.'&&!uneven?.has(x+','+z)&&!near(ways,x,z)&&!near(kept,x,z)&&!near(placed,x,z)&&
        !foes.some(foe=>foe.x===x&&foe.z===z||foe.size==='L'&&x-foe.x>=0&&x-foe.x<2&&z-foe.z>=0&&z-foe.z<2)&&
        !start.some(([sx,sz])=>sx===x&&sz===z)&&!props.some(prop=>prop.x===x&&prop.z===z);
      let run=null;
      for(let length=pieces.length;length>1&&!run;length--){
        const runs=[];
        for(let z=node.top+1;z<node.top+node.d-1;z++)for(let x=node.left+1;x<node.left+node.w-1;x++)for(const [dx,dz] of SIDES){
          const cells=Array.from({length},(_,i)=>({x:x+(dz?i:0),z:z+(dx?i:0),dx,dz}));
          if(!cells.every(cell=>cell.x<node.left+node.w-1&&cell.z<node.top+node.d-1&&free(cell.x,cell.z)&&wall(cell.x+dx,cell.z+dz)))continue;
          const first=cells[0],last=cells[length-1],along=dz?[1,0]:[0,1];
          const cornered=wall(first.x-along[0],first.z-along[1])||wall(last.x+along[0],last.z+along[1]);
          runs.push({cells,cornered});
        }
        const corners=runs.filter(entry=>entry.cornered);
        if(runs.length)run=rng.pick(corners.length?corners:runs).cells;
      }
      for(const [i,{x,z,dx,dz}] of (run??[]).entries()){
        const prop={kind:pieces[i],x,z,room:node.index,dx,dz,set:name};
        props.push(prop);placed.push(prop);
        if(BULKY.has(prop.kind))grid[z][x]='c';
      }
    }
  }
}

// ---------- things to use and things to break ----------
/** What a peddler has in the pack: more, and better, the deeper the floor. */
export function stock(depth){
  const potion=(name,formula,price,quantity)=>({name,price,quantity,item:{name,reference:'dmg|'+name.toLowerCase(),magic:true,formula}});
  return [potion('Potion of Healing','2d4+2',5000,3),...(depth>=3?[potion('Potion of Greater Healing','4d4+4',15000,1)]:[]),
    {name:'Torch',price:2,quantity:6,item:{name:'Torch',reference:'phb|torch',weight:1,valueCp:1}},
    {name:'Rations (1 day)',price:50,quantity:6,item:{name:'Rations (1 day)',reference:'rations (1 day)|phb',weight:2}}];
}

/** Lock a room's chest and lay something to sleep beside it. */
function standGuard(node,chest,{grid,doors,props,chests,uneven,foes,scenes,theme,depth,rng}){
  const ways=doors.flatMap(door=>door.cells);
  const free=(x,z)=>x>node.left&&z>node.top&&x<node.left+node.w-1&&z<node.top+node.d-1&&grid[z][x]==='.'&&!uneven?.has(x+','+z)&&
    !touching(ways,x,z)&&!props.some(prop=>prop.x===x&&prop.z===z)&&!foes.some(foe=>foe.x===x&&foe.z===z);
  const plan=planGuard({kind:rng.pick(GUARD_KINDS),theme,depth,rng,chest,free});
  if(!plan)return null;
  const keepers=plan.keepers.map(({size,...keeper})=>{
    const foe={id:'foe-'+foes.length,...keeper,room:node.index,leader:false,asleep:true,...(size&&{size})};
    foes.push(foe);return foe.id;
  });
  for(const {kind,x,z,solid} of plan.props){props.push({kind,x,z,room:node.index});if(solid)grid[z][x]='c';}
  // A cracked column, for anyone who would rather open with a crash.
  column(node,{theme,grid,doors,props,chests,uneven,foes,rng});
  Object.assign(chest,{lock:'hoard-'+node.index,grade:chest.grade==='gilded'||plan.kind==='guardian'?'gilded':'iron'});
  scenes[node.index]=plan.line;
  return {room:node.index,kind:plan.kind,keepers};
}

/** Now and then a creature waits in a quiet corner that will come along if treated well. Its own stream of chance. */
function strayPet(nodes,grid,props,{doors,chests,fixtures,foes,start,uneven,seed}){
  const rng=random(seed*31+11);
  if(rng.next()>=.3)return;
  const roll=rng.next(),pet=roll<.6?'glow-moth':roll<.9?'faerie-dragon':'red-wyrmling';
  const ways=doors.flatMap(door=>door.cells),taken=[...props,...chests,...fixtures,...foes];
  const spots=nodes.flatMap(node=>{
    const free=[];
    for(let z=node.top+1;z<node.top+node.d-1;z++)for(let x=node.left+1;x<node.left+node.w-1;x++)
      if(grid[z]?.[x]==='.'&&!uneven?.has(x+','+z)&&!touching(ways,x,z)&&!taken.some(thing=>thing.x===x&&thing.z===z)&&
        !start?.some(([sx,sz])=>Math.abs(sx-x)<5&&Math.abs(sz-z)<5))free.push({x,z,room:node.index});
    return free;
  });
  if(spots.length)fixtures.push({id:'fx-'+fixtures.length,kind:'stray',pet,...spots[Math.floor(rng.next()*spots.length)]});
}

/** Fixtures for the quiet rooms, the guarded chests, and loose things along the walls. Its own stream of chance. */
function furnishings(nodes,grid,props,{doors,chests,foes,scenes,start,uneven,depth,theme,seed,dressed=true}){
  const rng=random(seed*13+5),fixtures=[],guards=[];
  for(const prop of props){
    if(!['shrine','crystals','trader','fountain'].includes(prop.kind))continue;
    const node=nodes.find(node=>node.index===prop.room),mark=grid[prop.z][prop.x];
    const kind={S:'shrine',T:'trader',W:'fountain'}[mark];
    if(!kind)continue;
    fixtures.push({id:'fx-'+fixtures.length,kind,x:prop.x,z:prop.z,room:node.index,...(kind==='trader'&&{stock:stock(depth)})});
  }
  for(const node of nodes.filter(node=>node.type==='puzzle')){
    const chest=chests.find(chest=>chest.room===node.index);
    const guard=chest&&standGuard(node,chest,{grid,doors,props,chests,uneven,foes,scenes,theme,depth,rng});
    if(!guard)continue;
    guards.push(guard);
    fixtures.push({id:'fx-'+fixtures.length,kind:'hoard',x:chest.x,z:chest.z,room:node.index});
  }
  if(dressed&&theme.sets)dressRooms(nodes,grid,props,{doors,chests,fixtures,foes,start,uneven,theme,rng});
  if(dressed)strayPet(nodes,grid,props,{doors,chests,fixtures,foes,start,uneven,seed});
  return {fixtures,guards};
}

/** Wall lamps and litter. Neither gets in anyone's way. */
function dressing(grid,area,rooms,rng,props=[]){
  const sconces=[],litter=[];
  const wall=(x,z)=>(grid[z]?.[x]??'#')==='#';
  const spaced=(x,z,gap)=>sconces.every(other=>Math.abs(other.x-x)+Math.abs(other.z-z)>=gap);
  const cells=[];
  grid.forEach((line,z)=>line.forEach((mark,x)=>{if(mark==='.'&&!props.some(prop=>prop.x===x&&prop.z===z))cells.push({x,z});}));
  for(const {x,z} of rng.shuffle(cells)){
    const beside=SIDES.filter(([dx,dz])=>wall(x+dx,z+dz));
    const inRoom=area[z][x]<rooms.length;
    if(beside.length&&spaced(x,z,inRoom?5:7)){const [dx,dz]=rng.pick(beside);sconces.push({x,z,dx,dz});continue;}
    const roll=rng.next();
    if(roll<.035)litter.push({kind:'bones',x,z});
    else if(roll<.075)litter.push({kind:'rubble',x,z});
    else if(beside.length>1&&roll<.3&&beside.some(([dx])=>dx)&&beside.some(([,dz])=>dz))
      litter.push({kind:'cobweb',x,z,dx:beside.find(([dx])=>dx)[0],dz:beside.find(([,dz])=>dz)[1]});
  }
  return {sconces,litter};
}

/** A room kept in the dark has no lamps on its walls. */
const dim=(found,area,gloom)=>({...found,sconces:found.sconces.filter(lamp=>!gloom.includes(area[lamp.z][lamp.x]))});

/** Nothing is strewn on raised ground: it would be buried in the step. */
const levelLitter=(found,height)=>({...found,litter:found.litter.filter(piece=>!height.has(piece.x+','+piece.z))});

/** The floor's solid and slow squares, as the game's terrain records them. */
export function floorTerrain({grid}){
  const terrain={};
  grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
    // Only a pillar is solid through and through. A brazier can be seen over (see floorWalls), and a
    // chest or shrine must stay in reach, so those only slow.
    if(mark==='p')terrain[x+':'+z]='wall';
    else if(mark==='~')terrain[x+':'+z]='chasm';
    else if('cCSTLWwik'.includes(mark))terrain[x+':'+z]='difficult';
  }));
  return terrain;
}

/**
 * The game's wall data: edges between floor and rock, the doors, what a pillar or brazier stops,
 * and the low furniture that gives cover. Every board reads the same squares.
 */
export function floorWalls({id:floorId,grid,doors,cols,rows,platforms,climbs}){
  const open=(x,z)=>x>=0&&z>=0&&x<cols&&z<rows&&grid[z][x]!=='#',walls=[],cover=[];
  const around=(x,z)=>[{x1:x,y1:z,x2:x,y2:z+1},{x1:x+1,y1:z,x2:x+1,y2:z+1},{x1:x,y1:z,x2:x+1,y2:z},{x1:x,y1:z+1,x2:x+1,y2:z+1}];
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    if(!open(x,z))continue;
    const [west,east,north,south]=around(x,z);
    if(!open(x-1,z))walls.push(west);
    if(!open(x+1,z))walls.push(east);
    if(!open(x,z-1))walls.push(north);
    if(!open(x,z+1))walls.push(south);
    const mark=grid[z][x];
    if(mark==='p')walls.push(...around(x,z));
    // Like a window: nobody walks through, anybody sees over.
    if(mark==='f')walls.push(...around(x,z).map(edge=>({...edge,blocksVision:false})));
    if(mark==='c')cover.push({x,y:z});
  }
  // A barred door remembers which side of it the bar is on: the side of the room it shuts.
  const floorBands=platformBands(platforms);
  // Ids carry the floor's, so a ladder burned on one floor is not burned on the next.
  const links=climbs?.map(({id,kind,x,z,tx,tz,dc})=>({id:floorId+':'+id,kind,x,y:z,tx,ty:tz,...(dc&&{dc})}));
  return {manual:true,walls,cover,...(floorBands.length&&{floorBands}),...(links?.length&&{climbs:links}),doors:doors.map(({id,x1,y1,x2,y2,side,barred,warded,secret,window,label})=>
    ({id,x1,y1,x2,y2,state:barred||warded?'locked':secret?'secret':window?'window':'closed',...(barred&&{bar:side,label:'Barred door'}),...(warded&&{warded:true,label})}))};
}
