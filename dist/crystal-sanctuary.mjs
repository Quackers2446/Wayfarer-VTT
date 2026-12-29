// The Crystal Dragon Sanctuary: a ready-made map for the DM. A cave system round one great cylindrical
// cavern, where two crystal spires meet at a ruby over the gathering plaza. It is an ordinary dungeon
// drawing, so the builder can change any square of it.

const SIZE=80,MID=40;
/** Squares from the middle: the spire's foot, the plaza floor, then the gallery against the wall. */
const HEART=4.2,PLAZA=15,WALL=19;
/** How high the great cavern's roof hangs, in squares. */
const HEIGHT=12;

const TEXT='The tunnel opens into a vast round shaft of living crystal. Ledge upon ledge climbs its walls, each with a '+
  'crystal dragon watching from it, and hundreds more wheel in the dark above. In the middle of the gathering '+
  'plaza one spire rises from the floor and another hangs from the roof to meet it, and between their points '+
  'burns a ruby the size of a cart.';

// The side caves: where (degrees clockwise from north, and squares out), how wide, and how many feet up.
const CAVES=[
  {id:'gate',name:'Shardfall Gate',bearing:180,out:30,r:5,ft:0},
  {id:'hatchery',name:'The Hatchery',bearing:270,out:29,r:7.2,ft:0},
  {id:'grotto',name:'Elder’s Grotto',bearing:2,out:29,r:7,ft:0},
  {id:'hollows',name:'Sleeping Hollows',bearing:90,out:29,r:6.6,ft:0},
  {id:'choir',name:'Singing Grotto',bearing:45,out:29,r:5.6,ft:10},
  {id:'garden',name:'Gem Garden',bearing:314,out:30,r:5.4,ft:10},
  {id:'den',name:'Moulting Den',bearing:136,out:29,r:5,ft:10},
];

export function crystalSanctuary(){
  const key=(x,z)=>x+','+z,split=id=>id.split(',').map(Number);
  const level=new Map(),props=new Map(),stairs=new Map(),passages=new Set();
  const distance=(x,z)=>Math.hypot(x+.5-MID,z+.5-MID);
  const inside=(x,z)=>x>0&&z>0&&x<SIZE-1&&z<SIZE-1;
  /** The point at a compass bearing and distance from a place. */
  const polar=(bearing,r,cx=MID,cz=MID)=>{const turn=bearing*Math.PI/180;return [cx+Math.sin(turn)*r,cz-Math.cos(turn)*r];};
  const at=(bearing,r,cx,cz)=>polar(bearing,r,cx,cz).map(Math.floor);
  const caves=CAVES.map(cave=>{const [x,z]=polar(cave.bearing,cave.out);return {...cave,x,z};});

  // The great cavern: the plaza, with a gallery ten feet up all round against the wall.
  for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++){
    const r=distance(x,z);
    if(r<=WALL)level.set(key(x,z),r<=PLAZA?0:10);
  }
  // The side caves, their walls wandering in and out.
  caves.forEach((cave,n)=>{
    for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++){
      const dx=x+.5-cave.x,dz=z+.5-cave.z,turn=Math.atan2(dz,dx);
      if(inside(x,z)&&Math.hypot(dx,dz)<=cave.r*(1+.17*Math.sin(3*turn+n*2)+.11*Math.sin(5*turn+n*5)))level.set(key(x,z),cave.ft);
    }
  });

  /** A winding passage along a curve. One on the plaza's level cuts through the gallery. */
  const tunnel=([ax,az],[cx,cz],[bx,bz],ft,half=1.6)=>{
    for(let i=0;i<=120;i++){
      const t=i/120,u=1-t,wander=Math.sin(t*Math.PI*3)*1.1*Math.sin(t*Math.PI);
      const along=Math.atan2(bz-az,bx-ax);
      const px=u*u*ax+2*u*t*cx+t*t*bx-Math.sin(along)*wander,pz=u*u*az+2*u*t*cz+t*t*bz+Math.cos(along)*wander;
      for(let z=Math.floor(pz-half);z<=pz+half;z++)for(let x=Math.floor(px-half);x<=px+half;x++){
        if(!inside(x,z)||Math.hypot(x+.5-px,z+.5-pz)>half)continue;
        const id=key(x,z),was=level.get(id);
        // An upper passage never digs into ground already laid lower down.
        if(ft===0||was===undefined)level.set(id,ft);
        passages.add(id);
      }
    }
  };
  const middle=(a,b,bow=0)=>[(a[0]+b[0])/2+bow,(a[1]+b[1])/2-bow];
  const cave=id=>caves.find(entry=>entry.id===id),centre=id=>[cave(id).x,cave(id).z];
  for(const {bearing,id,ft} of caves){
    const from=polar(bearing,ft?WALL-2:PLAZA-1);
    tunnel(from,middle(from,centre(id),ft?1.5:2),centre(id),ft,ft?1.7:2);
  }
  // The back way from the gate to the hatchery, round behind the cavern.
  tunnel(centre('gate'),[13,69],centre('hatchery'),0,1.5);
  // The way in, from the south edge of the map.
  tunnel([MID,SIZE-2],[MID+2,SIZE-5],centre('gate'),0,1.9);
  for(let z=SIZE-4;z<SIZE-1;z++)for(let x=MID-2;x<MID+2;x++)level.set(key(x,z),0);

  /** A flight up onto the gallery: two squares of stair in each column. */
  const flight=(way,offset,wide)=>{
    const [dx,dz]={n:[0,-1],s:[0,1],e:[1,0],w:[-1,0]}[way];
    for(let i=0;i<wide;i++){
      let x=dz?MID+offset+i:MID,z=dx?MID+offset+i:MID;
      // The first square outward that belongs to the gallery.
      while(distance(x,z)<=PLAZA){x+=dx;z+=dz;}
      for(const [back,ft] of [[1,7.5],[2,2.5]])stairs.set(key(x-dx*back,z-dz*back),{ft,way});
      level.set(key(x,z),10);
    }
  };
  flight('n',6,3);flight('e',6,3);flight('s',-10,3);flight('w',-10,3);
  for(const id of stairs.keys())if(!level.has(id))level.set(id,0);

  /** Whether a square can take a piece: open ground, off every passage and clear of every stair. */
  const clear=(x,z)=>level.has(key(x,z))&&!props.has(key(x,z))&&!passages.has(key(x,z))&&
    ![-2,-1,0,1,2].some(dx=>[-2,-1,0,1,2].some(dz=>stairs.has(key(x+dx,z+dz))));
  const put=(kind,x,z,mark)=>props.set(key(x,z),{kind,x,z,mark});
  const place=(kind,[x,z],mark)=>{if(clear(x,z))put(kind,x,z,mark);};
  const ring=(kind,mark,count,r,from=0,cx=MID,cz=MID)=>{for(let i=0;i<count;i++)place(kind,at(from+i*360/count,r,cx,cz),mark);};

  // The foot of the lower spire.
  for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++)if(distance(x,z)<=HEART)put('rootstone',x,z,'p');
  // The plaza: eight obelisks in a ring, and four seats for the eldest.
  ring('obelisk','p',8,9.5,22.5);
  ring('elder','f',4,11.8,45);
  // The gallery: nests, most with a parent curled up beside the eggs.
  for(let i=0;i<22;i++){
    const bearing=9+i*360/22,[x,z]=at(bearing,17.2);
    if(!clear(x,z))continue;
    put('nest',x,z,'c');
    if(i%3!==2)place('wyrm',at(bearing+(i%2?7:-7),17.4),'f');
  }
  ring('shards','c',24,14.2,7);

  const inCave=(id,kind,mark,count,part,from=0)=>ring(kind,mark,count,cave(id).r*part,from,cave(id).x,cave(id).z);
  // Each side cave has its own business.
  inCave('hatchery','nest','c',7,.66,20);inCave('hatchery','nest','c',3,.28,70);inCave('hatchery','wyrm','f',3,.82,50);
  place('elder',[Math.floor(cave('grotto').x),Math.floor(cave('grotto').z-3)],'f');
  inCave('grotto','coins','.',9,.4,10);inCave('grotto','obelisk','p',2,.7,70);inCave('grotto','shards','c',5,.82,300);
  inCave('hollows','wyrm','f',6,.62,15);inCave('hollows','nest','c',2,.25,100);
  inCave('choir','obelisk','p',6,.6,30);inCave('choir','wyrm','f',1,0);
  inCave('garden','shards','c',9,.68,5);inCave('garden','shards','c',3,.3,60);
  inCave('den','bones','.',5,.55,40);inCave('den','nest','c',2,.3,10);inCave('den','wyrm','f',3,.75,200);
  inCave('gate','shards','c',6,.78,45);
  // Outcrops along the walls of every side cave.
  for(const {id} of caves)inCave(id,'shards','c',6,.9,25);

  const platforms=[];
  const raised=(name,kind,cells)=>cells.length&&platforms.push({name,...(kind&&{kind}),cells});
  raised('a crystal ledge',null,[...level].filter(([id,ft])=>ft&&!stairs.has(id)).map(([id,ft])=>{const [x,z]=split(id);return {x,z,ft};}));
  raised('a crystal stair','stairs',[...stairs].map(([id,{ft,way}])=>{const [x,z]=split(id);return {x,z,ft,way,kind:'stairs'};}));

  return {
    id:crypto.randomUUID(),name:'Crystal Dragon Sanctuary',style:'crystal',cols:SIZE,rows:SIZE,
    grid:Array.from({length:SIZE},(_,z)=>Array.from({length:SIZE},(_,x)=>level.has(key(x,z))?'.':'#').join('')),
    doors:[],props:[...props.values()],torches:[],platforms,
    heart:{x:MID,z:MID,r:HEART},cavern:{x:MID,z:MID,r:WALL,height:HEIGHT},
    caves:caves.map(({name,x,z,r})=>({name,x:Math.floor(x),z:Math.floor(z),r})),text:TEXT,
    // The party arrives at the gate.
    start:[Math.floor(cave('gate').x),Math.floor(cave('gate').z)+1],
  };
}
