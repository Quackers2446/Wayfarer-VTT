// South of Bellwater: the road down through the trees and the little town at the end of it. It is laid after
// the rest of the country, in rows of its own and with its own draw of numbers, so nothing north of it moves.

export const SOUTH_ROWS=80;
export const THISTLEDOWN={x:128,z:221};

export const SOUTH_PLACES=[
  ['southroad','The South Road',146,161,5,'The city’s last lamps fall behind. The road drops away south through the trees.'],
  ['wagon','The Broken Wagon',141,177,5,'A carter’s wagon lies split on the verge, its load half gone. The mud is full of small bare footprints.'],
  ['fairyring','The Fairy Ring',120,188,5,'Red caps stand in a ring in the grass. Nothing inside it casts quite the right shadow.'],
  ['thistledown','Thistledown',THISTLEDOWN.x,THISTLEDOWN.z,13,'A handful of roofs round a green, a well, and smoke going straight up. Small, and glad of company.'],
];

export const SOUTH_FOLK=[
  {hubId:'th-berta',name:'Berta',x:139,z:222,sprite:'elf_f',face:[0,1],shop:'village',
    lines:['It isn’t Bellwater, but I’ve rope, bread and a kettle on.','The carts come less than they did. Ask me what I’m low on.','Mind the wagon on the way up. Nobody has gone back for it.']},
  {hubId:'th-wil',name:'Wil the Farmer',x:123,z:224,sprite:'dwarf_m',face:[1,0],
    lines:['You’re walking to the city? Keep to the road, then.','My nan said never step inside the red caps. So I never have.','Something had three hens off me. Left the gate shut, too.']},
  {hubId:'th-oda',name:'Oda of the Well',x:130,z:219,sprite:'elf_f',face:[-1,0],
    lines:['Drink first. Everybody talks better after.','On a clear day you can see the Crown from the top field. I don’t look.','Folk leave from here. A few of them come back with stories.']},
];

export const SOUTH_POST={id:'thistledown',name:'Thistledown',x:131,z:215,land:[129,216],place:'Thistledown'};
export const SOUTH_CHESTS=[{id:'chest-wagon',x:141,z:177,grade:'wooden',gp:2}];
export const SOUTH_WILDLIFE=[
  {kind:'duck',x:104,z:204,n:3,range:2,swims:true},{kind:'chicken',x:120,z:228,n:4,range:3},{kind:'cat',x:127,z:223,n:1,range:3},
  {kind:'dog',x:133,z:225,n:1,range:4},{kind:'rabbit',x:152,z:196,n:3,range:6},{kind:'deer',x:96,z:182,n:3,range:6},
];

/** The road, from the city's own southern track to the green. */
const ROAD=[[146,149],[146,161],[141,168],[136,173],[136,183],[130,191],[127,201],[128,210],[128,215]];
const HOUSES=[
  {x:115,z:210,w:6,d:4,roof:'orange',wall:'cream'},{x:134,z:208,w:5,d:4,roof:'slate',wall:'timber'},
  {x:113,z:218,w:5,d:4,roof:'red',wall:'white'},{x:113,z:231,w:5,d:3,roof:'slate',wall:'timber',storeys:1,kind:'cabin'},
  {x:123,z:232,w:5,d:3,roof:'orange',wall:'cream'},{x:134,z:231,w:6,d:4,roof:'red',wall:'white',kind:'farm'},
];

/** Squares to the middle of the road. */
function roadFar(x,z){
  let best=Infinity;
  for(let i=1;i<ROAD.length;i++){
    const [ax,az]=ROAD[i-1],[bx,bz]=ROAD[i],dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    best=Math.min(best,Math.hypot(x-ax-dx*t,z-az-dz*t));
  }
  return best;
}

/** Lay the south into the vale's grids. `kit` is the vale's ground, the country's sets and the tools. */
export function laySouth(kit,{top,cols,rows,shop}){
  const {grid,water,shallow,path,sand,solid,slow,cover,taken,keep,scenery,cobble,field,built,buildings,random,grove,cellKey,each,stand,clearing,dry,forage}=kit;

  /** Take back a square the woods have already had. */
  const cleared=new Set();
  const clear=(x,z)=>{
    const id=cellKey(x,z);
    if(!grid[z]?.[x])return;
    cleared.add(id);grid[z][x]='.';
    for(const set of [solid,slow,cover,taken,water,shallow,sand])set.delete(id);
  };
  // The road first, with a verge either side.
  for(let z=149;z<=THISTLEDOWN.z;z++)for(let x=112;x<=160;x++){
    const far=roadFar(x+.5-.5,z);
    if(far>2.4)continue;
    clear(x,z);keep.add(cellKey(x,z));
    if(far<=1)path.add(cellKey(x,z));
  }
  for(let i=scenery.length-1;i>=0;i--)if(cleared.has(cellKey(scenery[i].x,scenery[i].z)))scenery.splice(i,1);

  // ---------- the pond ----------
  each(98,198,112,210,(x,z)=>{
    const far=Math.hypot((x-104)/4.6,(z-204)/3.6);
    if(far<1){(far<.6?water:shallow).add(cellKey(x,z));keep.add(cellKey(x,z));}
  });
  for(const id of shallow){
    const [x,z]=id.split(':').map(Number);
    if(z>=top&&random()<.3)scenery.push({kind:random()<.7?'reeds':'lily',x,z});
  }

  // ---------- the town ----------
  const lane=(x0,z0,x1,z1)=>each(x0,z0,x1,z1,(x,z)=>{const id=cellKey(x,z);clear(x,z);path.delete(id);cobble.add(id);keep.add(id);});
  lane(121,214,135,215);lane(121,226,135,227);lane(121,216,122,225);lane(134,216,135,225);
  lane(112,223,120,224);lane(136,223,144,224);lane(127,228,128,230);lane(110,229,142,229);
  /** Stand a house: its squares are walls, to feet and to sight. */
  const build=entry=>{
    const {x,z,w,d}=entry;
    each(x,z,x+w-1,z+d-1,(u,v)=>{const id=cellKey(u,v);clear(u,v);grid[v][u]='#';built.add(id);taken.add(id);keep.delete(id);path.delete(id);cobble.delete(id);});
    buildings.push({storeys:2,kind:'house',chimney:true,...entry});
  };
  for(const house of HOUSES)build(house);
  build({...shop.house,kind:'shop',shop:'village'});
  for(const person of SOUTH_FOLK)clearing(person.x,person.z,1);
  clearing(THISTLEDOWN.x,THISTLEDOWN.z,3);clearing(SOUTH_POST.x,SOUTH_POST.z,1);
  stand('well',THISTLEDOWN.x,THISTLEDOWN.z,{block:true,over:true});
  scenery.push({kind:'signpost',x:SOUTH_POST.x,z:SOUTH_POST.z});solid.add(cellKey(SOUTH_POST.x,SOUTH_POST.z));taken.add(cellKey(SOUTH_POST.x,SOUTH_POST.z));
  stand('blossom',124,218,{block:true,over:true});stand('log',126,224,{rough:true,over:true});stand('log',131,224,{rough:true,over:true});
  for(let i=0;i<22;i++)stand('flowers',123+Math.floor(random()*11),216+Math.floor(random()*10));
  for(const [x,z] of [[137,222],[141,222]])stand(x<139?'crate':'barrel',x,z,{block:true,shield:true,over:true});
  for(const [x,z] of [[121,213],[135,213],[121,228],[135,228]])stand('lantern',x,z,{block:true,over:true});
  stand('campfire',119,227,{block:true,over:true});

  // ---------- finds along the road ----------
  clearing(141,177,3);clearing(120,188,4);
  for(const [kind,x,z] of [['crate',139,176],['crate',143,178],['barrel',143,175],['barrel',139,179]])stand(kind,x,z,{block:true,shield:true,over:true});
  for(const [kind,x,z] of [['log',140,175],['log',142,176],['rubble',142,179],['bones',139,174]])stand(kind,x,z,{rough:true,over:true});
  for(const [dx,dz] of [[3,0],[2,2],[0,3],[-2,2],[-3,0],[-2,-2],[0,-3],[2,-2]])forage('mushrooms',120+dx,188+dz);
  for(const [x,z] of [[119,187],[121,188],[120,189]])stand('flowers',x,z,{over:true});
  for(const [x,z] of [[149,157],[144,167],[139,184],[133,193],[131,206]])stand('lantern',x,z,{block:true});

  // ---------- fields ----------
  for(const [x0,z0,x1,z1,crop] of [[90,214,106,232,'wheat'],[150,210,166,226,'furrow']]){
    each(x0,z0,x1,z1,(x,z)=>{
      const id=cellKey(x,z);
      if(!dry(x,z)||keep.has(id)||taken.has(id))return;
      field.add(id);taken.add(id);
      if(crop==='wheat'&&random()<.85)scenery.push({kind:'wheat',x,z});
    });
    for(let x=x0-1;x<=x1;x++)if(random()<.6)stand('bush',x,z0-1,{rough:true,shield:true});
    for(let z=z0;z<=z1;z++)if(random()<.6)stand('bush',x0-1,z,{rough:true,shield:true});
  }
  stand('haystack',108,218,{block:true,shield:true});stand('haystack',147,214,{block:true,shield:true});

  // ---------- woods and grass ----------
  each(0,top,cols-1,rows-1,(x,z)=>{
    const id=cellKey(x,z);
    if(!dry(x,z)||keep.has(id)||taken.has(id)||sand.has(id)||cobble.has(id)||field.has(id))return;
    const rim=Math.min(x,cols-1-x,rows-1-z),n=grove(x,z),roll=random(),low=rim<7;
    if(rim<2||rim<4&&roll<.6){stand(roll<.5?'pine':'oak',x,z,{block:true,big:false,low});return;}
    const far=roadFar(x,z),home=Math.hypot(x-THISTLEDOWN.x,z-THISTLEDOWN.z);
    if(x<82||x>178||far>11&&home>30&&n>.48){
      if(n>.4&&roll<.42)stand(roll<.24?'pine':'oak',x,z,{block:true,big:roll<.07,low});
      else if(roll<.06)stand(roll<.03?'bush':'fern',x,z,{rough:true,shield:roll<.03});
      else if(roll<.075)stand('stump',x,z,{rough:true});
      else if(roll<.16)stand('tuft',x,z);
    }else{
      if(n>.76&&roll<.22&&far>5&&home>22)stand(roll<.14?'oak':'blossom',x,z,{block:true,big:roll<.05});
      else if(roll<.006&&far>3)stand('boulder',x,z,{block:true,shield:true});
      else if(roll<.016&&far>3)stand('bush',x,z,{rough:true,shield:true});
      else if(n<.34&&roll<.13)stand('flowers',x,z);
      else if(roll<.09)stand('tuft',x,z);
    }
  });
}
