// Strings hand-built rooms into one dungeon floor (see DUNGEON_PLAN.md). The same seed, party and
// difficulty always give the same floor. This only decides what is where; it draws nothing.
import {readRoom,variants,MARKS} from './dungeon-rooms.mjs';
import {chestGrade,seeded} from './delve-loot.mjs';

export const DIFFICULTIES=[{step:-2,name:'Gentle'},{step:-1,name:'Easy'},{step:0,name:'Matched'},{step:1,name:'Hard'},{step:2,name:'Brutal'}];
// 2014 DMG: easy, medium, hard and deadly XP for one character of each level.
const THRESHOLDS=[[25,50,75,100],[50,100,150,200],[75,150,225,400],[125,250,375,500],[250,500,750,1100],
  [300,600,900,1400],[350,750,1100,1700],[450,900,1400,2100],[550,1100,1600,2400],[600,1200,1900,2800],
  [800,1600,2400,3600],[1000,2000,3000,4500],[1100,2200,3400,5100],[1250,2500,3800,5700],[1400,2800,4300,6400],
  [1600,3200,4800,7200],[2000,3900,5900,8800],[2100,4200,6300,9500],[2400,4900,7300,10900],[2800,5700,8500,12700]];
const CR_XP={0.125:25,0.25:50,0.5:100,1:200,2:450,3:700,4:1100,5:1800,6:2300,7:2900,8:3900};
const MULTIPLIERS=[.5,1,1.5,2,2.5,3,4,5];
/** Raise this whenever the same seed would build a different floor. A saved run keeps its floor, not just its seed. */
export const GENERATOR_VERSION=3;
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

function random(seed){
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
/** A winding main road from the gate to the boss, with side rooms off it. Slots are a coarse grid. */
function layout(rng){
  const at=new Map(),nodes=[];
  const key=(x,z)=>x+','+z;
  const add=(type,x,z,from,side)=>{
    const node={type,x,z,from,sides:[]};
    at.set(key(x,z),node);nodes.push(node);
    if(from){from.sides.push(side);node.sides.push(OPPOSITE[side]);node.entry=OPPOSITE[side];}
    return node;
  };
  const free=node=>Object.entries(SIDE).filter(([,[dx,dz]])=>!at.has(key(node.x+dx,node.z+dz)));
  const grow=(from,type)=>{
    const ways=free(from);
    if(!ways.length)return null;
    const [side,[dx,dz]]=rng.pick(ways);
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
    const extras=['chest','shrine',...rng.shuffle(['merchant','puzzle','fountain']).slice(0,2),...(rng.next()<.5?['fight']:[])];
    let placed=0;
    for(const type of extras){
      // Side rooms hang off the road or each other, never off the gate or behind the boss.
      const hosts=rng.shuffle(nodes.filter(node=>node.type==='fight'||node.type==='elite')).filter(node=>free(node).length);
      if(hosts.length&&grow(hosts[0],type))placed++;
    }
    if(placed===extras.length)return {nodes,road};
  }
  throw Error('No layout fits');
}

/** Choose a room, turned so that it has a door on every side it is joined by. */
function furnishSlot(node,theme,rng,used){
  const fits=room=>variants(room).filter(shape=>{
    const sides=new Set(readRoom(shape).doors.map(door=>door.side));
    return node.sides.every(side=>sides.has(side));
  });
  const options=rng.shuffle(theme.rooms.filter(room=>room.type===node.type)).sort((a,b)=>(used.get(a.id)??0)-(used.get(b.id)??0));
  for(const room of options){
    const shapes=fits(room);
    if(!shapes.length)continue;
    used.set(room.id,(used.get(room.id)??0)+1);
    return rng.pick(shapes);
  }
  throw Error('No '+node.type+' room fits');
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
  const plain={fire:'brazier',pillar:'pillar',shrine:'shrine',hazard:'hazard',web:'web',trader:'trader',lever:'lever',fountain:'fountain'};
  return plain[is]&&(theme.props?.[is]??plain[is]);
}

/** Where each of a band goes, in order. A Large creature needs four squares together. */
function deploy(group,spots){
  const free=new Set(spots.map(spot=>spot.x+','+spot.z));
  return group.map(monster=>{
    const cells=({x,z})=>monster.size==='L'?[[x,z],[x+1,z],[x,z+1],[x+1,z+1]]:[[x,z]];
    const spot=spots.find(spot=>cells(spot).every(([x,z])=>free.has(x+','+z)));
    if(spot)for(const [x,z] of cells(spot))free.delete(x+','+z);
    return spot;
  });
}

// ---------- who is waiting ----------
function muster(node,theme,rng,{levels,step}){
  const bars=thresholds(levels,step),size=levels.length;
  const level=Math.max(1,Math.round(levels.reduce((a,b)=>a+b,0)/size)+step);
  const target=node.type==='boss'?bars.deadly:node.type==='elite'?bars.hard:bars.medium+(bars.hard-bars.medium)*rng.next()*.5;
  const cap=Math.max(.25,level+(node.type==='boss'?2:1));
  const roster=theme.monsters.filter(monster=>monster.cr<=cap);
  const most=Math.min(8,size*2);
  // A boss room always has its lord: a party too weak for any of them meets the least.
  const lords=node.type==='boss'?theme.monsters.filter(monster=>monster.boss):[];
  let leaders=lords.filter(monster=>monster.cr<=cap&&adjustedXP([monster.cr],size)<=target);
  const outmatched=lords.length>0&&!leaders.length;
  if(outmatched){const least=Math.min(...lords.map(monster=>monster.cr));leaders=lords.filter(monster=>monster.cr===least);}
  const strongest=Math.max(0,...leaders.map(monster=>monster.cr));
  let best=null;
  for(let attempt=0;attempt<300;attempt++){
    const leader=leaders.length?rng.pick(leaders.filter(monster=>monster.cr===strongest)):null;
    const count=outmatched?1:1+rng.int(most),group=leader?[leader]:[rng.pick(roster)];
    // A band is mostly one or two kinds, not a zoo.
    const kinds=[rng.pick(roster),rng.pick(roster)];
    while(group.length<count)group.push(rng.pick(kinds));
    const worth=adjustedXP(group.map(monster=>monster.cr),size);
    const score=Math.abs(worth-target)/target+(worth>target*1.15?1+worth/target:0)+(group.length>6?.1*(group.length-6):0)+(group.length<2?.2:0);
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
export function generateFloor({theme,seed=1,levels=[3,3,3,3],step=0}){
  const rng=random(seed),{nodes,road}=layout(rng),used=new Map();
  for(const node of nodes)node.shape=furnishSlot(node,theme,rng,used);
  const {cols,rows}=place(nodes);
  const grid=Array.from({length:rows},()=>Array(cols).fill('#'));
  /** Which room or corridor each open square belongs to, so it can be shown when first seen. */
  const area=Array.from({length:rows},()=>Array(cols).fill(-1));
  nodes.forEach((node,index)=>{
    node.index=index;
    node.shape.grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
      if(mark==='#'||mark==='D')return;
      // Monster spots are only floor once the monsters have left them.
      grid[node.top+z][node.left+x]='smb'.includes(mark)?'.':mark;area[node.top+z][node.left+x]=index;
    }));
  });
  const doors=[],halls=[];
  for(const node of nodes.filter(node=>node.from)){
    const side=OPPOSITE[node.entry],parent=node.from.index,hall=nodes.length+halls.length;
    const out=doorway(doorOn(node.from,side),side),into=doorway(doorOn(node,node.entry),node.entry);
    for(const {x,z} of out){grid[z][x]='.';area[z][x]=parent;}
    const cells=[...corridor(node.from,node,side),...into].filter(({x,z})=>!out.some(cell=>cell.x===x&&cell.z===z));
    for(const {x,z} of cells){grid[z][x]='.';area[z][x]=hall;}
    halls.push({index:hall,cells});
    for(const {x,z} of into)grid[z][x]='D';
    doors.push({id:'door-'+node.index,room:node.index,cell:into[0],cells:into,side:node.entry,...doorEdge(into[0],node.entry)});
  }

  const rooms=nodes.map(node=>({index:node.index,type:node.type,id:node.shape.id,name:node.shape.name,text:node.shape.text,
    x:node.left,z:node.top,w:node.w,d:node.d,from:node.from?.index??null,road:road.includes(node)}));

  // Cover takes the shape the room names; marks elsewhere are what they say.
  const props=[],chests=[];
  for(const node of nodes){
    const {cells}=readRoom(node.shape);
    for(const cell of cells){
      const x=node.left+cell.x,z=node.top+cell.z;
      const kind=propFor(theme,node.shape,cell.is);
      if(kind)props.push({kind,x,z,room:node.index});
      if(cell.is==='chest')chests.push({room:node.index,x,z});
    }
  }

  const bars=thresholds(levels,step),coins=Math.max(5,Math.round(bars.deadly/50)*5);
  const foes=[],fights=[],count=new Map();
  for(const node of nodes){
    const spots=standing(node,grid,doors.flatMap(door=>door.cells));
    if(node.type==='boss'){
      // The prize sits at the back, as far from the way in as the room allows.
      const way=doorOn(node,node.entry),far=cell=>Math.abs(cell.x-way.x)+Math.abs(cell.z-way.z);
      const back=[];
      for(let z=node.top+1;z<node.top+node.d-1;z++)for(let x=node.left+1;x<node.left+node.w-1;x++)
        if(grid[z][x]==='.'&&!spots.slice(0,8).some(spot=>spot.x===x&&spot.z===z))back.push({x,z});
      const prize=back.sort((a,b)=>far(b)-far(a))[0];
      grid[prize.z][prize.x]='C';chests.push({room:node.index,x:prize.x,z:prize.z,boss:true});
    }
    if(!['fight','elite','boss'].includes(node.type))continue;
    const fight=muster(node,theme,rng,{levels,step});
    const open=spots.filter(spot=>grid[spot.z][spot.x]!=='C');
    fights.push({room:node.index,target:fight.target,worth:fight.worth});
    const places=deploy(fight.group,open);
    fight.group.forEach((monster,i)=>{
      const spot=places[i];
      if(!spot)return;
      const leader=node.type==='boss'&&i===0&&Boolean(monster.boss);
      const number=leader?0:(count.get(monster.name)??0)+1;if(number)count.set(monster.name,number);
      foes.push({id:'foe-'+foes.length,name:monster.name,cr:monster.cr,nickname:leader?monster.boss:monster.name+' '+number,room:node.index,x:spot.x,z:spot.z,leader,...(monster.size==='L'&&{size:'L'})});
    });
  }
  const depth=Math.max(1,Math.round(levels.reduce((a,b)=>a+b,0)/levels.length)+step);
  // Grades come off their own stream, so they leave the rest of the floor's layout as it was.
  chests.forEach((chest,i)=>Object.assign(chest,{id:'chest-'+i,gp:chest.boss?coins*2:coins,level:depth,
    grade:chest.boss?'lord':chestGrade(seeded(seed*7919+i))}));

  // The party gathers in the gatehouse, as far from its way out as four squares allow.
  const gate=nodes[0],way=doorOn(gate,gate.sides[0]);
  const start=[];
  for(let z=gate.top+1;z<gate.top+gate.d-1;z++)for(let x=gate.left+1;x<gate.left+gate.w-1;x++)if(grid[z][x]==='.')start.push([x,z]);
  start.sort((a,b)=>(Math.abs(b[0]-way.x)+Math.abs(b[1]-way.z))-(Math.abs(a[0]-way.x)+Math.abs(a[1]-way.z)));

  const extra=furnishings(nodes,grid,props,{doors,chests,foes,start,depth,theme,seed});
  return {version:GENERATOR_VERSION,id:theme.id+'-'+seed+'-'+step+'-v'+GENERATOR_VERSION,seed,step,theme:theme.id,title:theme.name,cols,rows,grid:grid.map(line=>line.join('')),area,rooms,halls,doors,props,chests,foes,fights,
    start:start.slice(0,Math.max(4,levels.length)),...extra,...dressing(grid,area,rooms,rng,props)};
}

/** A lone room with its own door shut, for looking at one before it goes into a floor. */
export function roomFloor({theme,room,seed=1}){
  const rng=random(seed),read=readRoom(room),cols=read.cols+2,rows=read.rows+2;
  const grid=Array.from({length:rows},()=>Array(cols).fill('#')),area=Array.from({length:rows},()=>Array(cols).fill(-1));
  const props=[],chests=[],foes=[],doors=[];
  for(const cell of read.cells){
    const x=cell.x+1,z=cell.z+1;
    if(cell.is!=='wall'&&cell.is!=='door'){grid[z][x]=['strong','minion','boss'].includes(cell.is)?'.':cell.mark;area[z][x]=0;}
    const kind=propFor(theme,room,cell.is);
    if(kind)props.push({kind,x,z,room:0});
    if(cell.is==='chest')chests.push({room:0,x,z,id:'chest-'+chests.length,gp:100,level:3});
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
  return {version:GENERATOR_VERSION,id:theme.id+'-room',seed,step:0,theme:theme.id,title:room.name,cols,rows,grid:grid.map(line=>line.join('')),area,rooms,halls:[],doors,props,chests,foes,fights:[],start,
    ...furnishings([{index:0,left:1,top:1,w:read.cols,d:read.rows,type:room.type}],grid,props,{doors,chests,foes,start,depth:3,theme,seed,scatter:false}),
    ...dressing(grid,area,rooms,rng,props)};
}

// ---------- things to use and things to break ----------
const LEVERS=['Moon','Sun','Star'];
/** What a peddler has in the pack: more, and better, the deeper the floor. */
function stock(depth){
  const potion=(name,formula,price,quantity)=>({name,price,quantity,item:{name,reference:'dmg|'+name.toLowerCase(),magic:true,formula}});
  return [potion('Potion of Healing','2d4+2',5000,3),...(depth>=3?[potion('Potion of Greater Healing','4d4+4',15000,1)]:[]),
    {name:'Torch',price:2,quantity:6,item:{name:'Torch',reference:'phb|torch',weight:1,valueCp:1}},
    {name:'Rations (1 day)',price:50,quantity:6,item:{name:'Rations (1 day)',reference:'rations (1 day)|phb',weight:2}}];
}

/** Fixtures for the quiet rooms, the lever locks, and loose things along the walls. Its own stream of chance. */
function furnishings(nodes,grid,props,{doors,chests,foes,start,depth,theme,seed,scatter=true}){
  const rng=random(seed*13+5),fixtures=[],puzzles=[];
  for(const prop of props){
    if(!['shrine','crystals','trader','lever','fountain'].includes(prop.kind))continue;
    const node=nodes.find(node=>node.index===prop.room),mark=grid[prop.z][prop.x];
    const kind={S:'shrine',T:'trader',L:'lever',W:'fountain'}[mark];
    if(!kind)continue;
    fixtures.push({id:'fx-'+fixtures.length,kind,x:prop.x,z:prop.z,room:node.index,...(kind==='trader'&&{stock:stock(depth)})});
  }
  for(const room of new Set(fixtures.filter(entry=>entry.kind==='lever').map(entry=>entry.room))){
    const levers=fixtures.filter(entry=>entry.kind==='lever'&&entry.room===room),names=rng.shuffle(LEVERS);
    levers.forEach((lever,i)=>lever.symbol=names[i%3]);
    puzzles.push({room,solution:rng.shuffle(LEVERS)});
    // The levers hold this room's chest shut, and it is a better chest for it.
    for(const chest of chests.filter(chest=>chest.room===room))Object.assign(chest,{lock:'puzzle-'+room,grade:chest.grade==='gilded'?'gilded':'iron'});
  }
  if(!scatter||!theme.scatter)return {fixtures,puzzles};
  const near=(list,x,z,reach=1)=>list.some(cell=>Math.max(Math.abs(cell.x-x),Math.abs(cell.z-z))<=reach);
  const kept=[...chests,...fixtures],ways=doors.flatMap(door=>door.cells);
  for(const node of nodes.filter(node=>node.type!=='entrance')){
    const spots=[];
    for(let z=node.top+1;z<node.top+node.d-1;z++)for(let x=node.left+1;x<node.left+node.w-1;x++){
      if(grid[z][x]!=='.'||near(ways,x,z)||near(kept,x,z)||foes.some(foe=>foe.x===x&&foe.z===z||foe.size==='L'&&x-foe.x>=0&&x-foe.x<2&&z-foe.z>=0&&z-foe.z<2))continue;
      if(start.some(([sx,sz])=>sx===x&&sz===z)||props.some(prop=>prop.x===x&&prop.z===z))continue;
      if(SIDES.some(([dx,dz])=>grid[z+dz]?.[x+dx]==='#'))spots.push({x,z});
    }
    const count=node.type==='boss'?5:['fight','elite'].includes(node.type)?3+rng.int(2):2;
    for(const {x,z} of rng.shuffle(spots).slice(0,count)){
      const kind=rng.pick(theme.scatter);
      props.push({kind,x,z,room:node.index});
      // A crate or keg is big enough to crouch behind; a pot or an egg sac is not.
      if(kind==='crate'||kind==='keg')grid[z][x]='c';
    }
  }
  return {fixtures,puzzles};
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

/** The floor's solid and slow squares, as the game's terrain records them. */
export function floorTerrain({grid}){
  const terrain={};
  grid.forEach((line,z)=>[...line].forEach((mark,x)=>{
    // Only a pillar is solid through and through. A brazier can be seen over (see floorWalls), and a
    // chest or shrine must stay in reach, so those only slow.
    if(mark==='p')terrain[x+':'+z]='wall';
    else if(mark==='~')terrain[x+':'+z]='chasm';
    else if('cCSTLWw'.includes(mark))terrain[x+':'+z]='difficult';
  }));
  return terrain;
}

/**
 * The game's wall data: edges between floor and rock, the doors, what a pillar or brazier stops,
 * and the low furniture that gives cover. Every board reads the same squares.
 */
export function floorWalls({grid,doors,cols,rows}){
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
  return {manual:true,walls,cover,doors:doors.map(({id,x1,y1,x2,y2})=>({id,x1,y1,x2,y2,state:'closed'}))};
}
