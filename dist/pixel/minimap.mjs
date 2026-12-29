// The first-person map, drawn like the world map: inked land on parchment, with what a traveller would
// want marked on it. The land is painted once per floor and kept; people and markers go over it each time.
import {AREAS} from '../wild-areas.mjs';
import {knownGround,SIGHT} from '../explored.mjs';
import {SITES,siteCleared} from '../delve-sites.mjs';
import {TOWN_SHOPS} from '../town-shops.mjs';
import {currentSeason} from './seasons.mjs';

const PAPER='#d3bd8f',INK='#2e2015',GOLD='#e9c477';
const LOOKS={
  meadow:{ground:'#9fb266',rock:'#7d776a',path:'#d8bd87',tree:'#4d7438'},
  snow:{ground:'#e4ebf0',rock:'#7f8b9c',path:'#bcab93',tree:'#4c7161'},
  cave:{ground:'#97897f',rock:'#4a3f48',path:'#c2ab8b',tree:'#5d6b4a'},
  underdark:{ground:'#9287ab',rock:'#3c3055',path:'#bfb0c4',tree:'#4f6d70'},
  ash:{ground:'#948279',rock:'#52393a',path:'#cdb097',tree:'#5a3a30'},
  ruin:{ground:'#a6a576',rock:'#716b64',path:'#cbb78e',tree:'#556b3c'},
  crown:{ground:'#9793a9',rock:'#474259',path:'#6f6a7e',tree:'#514a62'},
  halls:{ground:'#bfae8c',rock:'#54433a',path:'#d3c29c',tree:'#4d7438'},
};
const LAND={water:'#5b8fb0',shallow:'#90bccb',lava:'#dd662a',ice:'#c3e1ea',pit:'#1d1620',planks:'#93683f',
  cobble:'#bcb4a6',stone:'#b2aa9e',sand:'#dcc794',field:'#cdab5c',wall:'#6d6155'};
const ROOFS={red:'#a4463a',orange:'#c47a3a',slate:'#5d6778',green:'#4c7a5c',blue:'#4a6a94',brown:'#7c563a',purple:'#6c4f7e'};
const TREES=new Set(['pine','oak','blossom','willow']),ROCKS=new Set(['boulder','rock','snowrock','menhir','pillar','brokenpillar','stalagmite','statue','grave','cairn']);
const DOTS={glowcap:'#57e0d2',crystal:'#b69bff',vent:'#ff9a3c',campfire:'#ff8a2a',brazier:'#ff8a2a',icespike:'#eef8ff'};
const hash=(x,z,k=0)=>{const n=Math.sin(x*127.1+z*311.7+k*74.7)*43758.5453;return n-Math.floor(n);};

const lookOf=floor=>{
  const wild=floor.wilds;
  if(!wild)return {underdark:'underdark',frost:'snow',forge:'ash',crown:'crown'}[floor.theme]??'halls';
  if(wild.biome)return wild.biome==='frost'?'snow':wild.biome;
  return currentSeason()==='winter'?'snow':'meadow';
};

// ---------- the land ----------
let painted=null;
/** The whole floor as a picture, `cell` pixels to the square. Squares nobody has seen are left clear. */
function land(floor,seen){
  const {cols,rows,grid,wilds}=floor,look=LOOKS[lookOf(floor)],cell=wilds?8:16;
  const known=new Uint8Array(cols*rows);
  let count=0;
  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(seen(x,z)){known[z*cols+x]=1;count++;}
  const key=[floor.id,floor.revision,lookOf(floor),count].join(':');
  if(painted?.key===key)return painted;
  const canvas=document.createElement('canvas');canvas.width=cols*cell;canvas.height=rows*cell;
  const ink=canvas.getContext('2d');
  const at=(x,z)=>x>=0&&z>=0&&x<cols&&z<rows&&known[z*cols+x];
  const block=(x,z,colour,inset=0)=>{ink.fillStyle=colour;ink.fillRect(x*cell+inset,z*cell+inset,cell-inset*2,cell-inset*2);};
  const disc=(x,z,r,colour)=>{ink.fillStyle=colour;ink.beginPath();ink.arc(x,z,r,0,Math.PI*2);ink.fill();};
  const sets=Object.fromEntries(['water','shallow','planks','path','sand','stone','cobble','field','pit','ice','built','bridges']
    .map(name=>[name,new Set(wilds?.[name]??[])]));
  const rock=(x,z)=>(grid[z]?.[x]??'#')==='#';

  for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
    const id=x+':'+z,mark=grid[z][x];
    if(rock(x,z)){
      // Out in the country rock is land like any other; indoors only the walls round what is seen.
      if(wilds?!at(x,z):![[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]].some(([a,b])=>at(x+a,z+b)&&!rock(x+a,z+b)))continue;
      if(wilds&&sets.built.has(id))continue;
      block(x,z,look.rock);
      // Lit along the top and shaded at the foot, so ridges stand up off the page.
      if(!rock(x,z-1)){ink.fillStyle='#ffffff3c';ink.fillRect(x*cell,z*cell,cell,Math.ceil(cell/4));}
      if(!rock(x,z+1)){ink.fillStyle='#00000055';ink.fillRect(x*cell,(z+1)*cell-Math.ceil(cell/3),cell,Math.ceil(cell/3));}
      else if(hash(x,z,3)<.22){ink.fillStyle=hash(x,z,4)<.5?'#ffffff1c':'#00000026';ink.fillRect(x*cell+cell/4,z*cell+cell/4,cell/2,cell/2);}
      continue;
    }
    if(!at(x,z))continue;
    const colour=sets.planks.has(id)?LAND.planks:sets.pit.has(id)?LAND.pit:mark==='~'||sets.water.has(id)?wilds?.molten?LAND.lava:LAND.water:
      sets.shallow.has(id)?wilds?.molten?LAND.lava:LAND.shallow:sets.ice.has(id)?LAND.ice:sets.cobble.has(id)?LAND.cobble:sets.stone.has(id)?LAND.stone:
      sets.path.has(id)?look.path:sets.sand.has(id)?LAND.sand:sets.field.has(id)?LAND.field:look.ground;
    block(x,z,colour);
    if(colour===look.ground&&hash(x,z)<.16){ink.fillStyle=hash(x,z,1)<.5?'#ffffff1a':'#0000001a';ink.fillRect(x*cell,z*cell,cell,cell);}
    if(!wilds){
      // A drawn plan: a faint grid, and furniture as darker blocks.
      ink.strokeStyle='#2e201522';ink.lineWidth=1;ink.strokeRect(x*cell+.5,z*cell+.5,cell-1,cell-1);
      if('fcp'.includes(mark))block(x,z,'#7a5f45',cell/5);
    }
  }
  // A dark line where the land meets water or a drop.
  if(wilds){
    ink.fillStyle='#2e201555';
    const low=(x,z)=>{const id=x+':'+z;return (sets.water.has(id)||sets.shallow.has(id)||sets.pit.has(id))&&!sets.planks.has(id);};
    for(const list of [sets.water,sets.shallow,sets.pit])for(const id of list){
      const [x,z]=id.split(':').map(Number);
      if(!at(x,z)||sets.planks.has(id))continue;
      if(!low(x,z-1))ink.fillRect(x*cell,z*cell,cell,2);
      if(!low(x,z+1))ink.fillRect(x*cell,(z+1)*cell-2,cell,2);
      if(!low(x-1,z))ink.fillRect(x*cell,z*cell,2,cell);
      if(!low(x+1,z))ink.fillRect((x+1)*cell-2,z*cell,2,cell);
    }
  }
  const scenery=[...wilds?.scenery??[]].sort((a,b)=>a.z-b.z);
  for(const item of scenery){
    const {kind,x,z}=item;if(!at(x,z))continue;
    const cx=x*cell+cell/2+(hash(x,z,7)-.5)*2,cz=z*cell+cell/2+(hash(x,z,8)-.5)*2;
    if(TREES.has(kind)){
      const r=cell*(item.big?.95:.62);
      disc(cx+1,cz+1.5,r,'#0000003a');disc(cx,cz,r,look.tree);disc(cx-r*.3,cz-r*.3,r*.45,lookOf(floor)==='snow'?'#eef4f6':'#ffffff38');
    }else if(ROCKS.has(kind)){disc(cx,cz+1,cell*.34,'#00000040');disc(cx,cz,cell*.32,'#8d877e');disc(cx-1,cz-1,cell*.13,'#cfc9be');}
    else if(kind==='deadtree'){
      ink.strokeStyle=look.tree;ink.lineWidth=1.4;ink.beginPath();
      ink.moveTo(cx,cz+cell*.45);ink.lineTo(cx,cz-cell*.4);ink.moveTo(cx-cell*.4,cz-cell*.3);ink.lineTo(cx,cz);ink.lineTo(cx+cell*.4,cz-cell*.45);ink.stroke();
    }else if(kind==='tent'){
      ink.fillStyle='#8a4b34';ink.beginPath();ink.moveTo(cx-cell,cz+cell*.6);ink.lineTo(cx,cz-cell*.8);ink.lineTo(cx+cell,cz+cell*.6);ink.fill();
    }else if(DOTS[kind]){disc(cx,cz,cell*.55,DOTS[kind]+'55');disc(cx,cz,cell*.28,DOTS[kind]);}
    else if(kind==='wheat'){ink.fillStyle='#a88430';ink.fillRect(cx-1,cz-cell*.35,2,cell*.7);}
    else if(kind==='palisade'||kind==='yardwall')block(x,z,LAND.wall,1);
  }
  for(const house of wilds?.buildings??[]){
    const {x,z,w,d}=house;if(!at(x,z)&&!at(x+w-1,z+d-1))continue;
    const left=x*cell,top=z*cell,width=w*cell,height=d*cell,walls=!ROOFS[house.roof];
    ink.fillStyle='#00000040';ink.fillRect(left+3,top+3,width,height);
    ink.fillStyle=walls?LAND.wall:ROOFS[house.roof];ink.fillRect(left,top,width,height);
    // The ridge of the roof, lit on one side.
    if(!walls){ink.fillStyle='#ffffff33';ink.fillRect(left,top,width,height/2);ink.fillStyle='#2e201588';ink.fillRect(left+2,top+height/2-1,width-4,2);}
    ink.strokeStyle=INK;ink.lineWidth=1.5;ink.strokeRect(left+.5,top+.5,width-1,height-1);
  }
  return painted={key,canvas,cell,count,known};
}

let misted=null;
/** The painted land with everything nobody has seen left off, its edges soft. */
function unfogged(ground,country){
  const key=ground.key+'|'+country.key;
  if(misted?.key===key)return misted.canvas;
  const mask=document.createElement('canvas');mask.width=country.across;mask.height=country.down;
  const pen=mask.getContext('2d');pen.fillStyle='#000';
  for(let v=0;v<country.down;v++)for(let u=0;u<country.across;u++)if(country.tiles[v*country.across+u])pen.fillRect(u,v,1,1);
  const canvas=document.createElement('canvas');canvas.width=ground.canvas.width;canvas.height=ground.canvas.height;
  const ink=canvas.getContext('2d');
  ink.drawImage(ground.canvas,0,0);
  // Stretched up from a dot a tile, the mask blurs itself.
  ink.globalCompositeOperation='destination-in';
  const full=ground.cell*country.size;
  ink.drawImage(mask,0,0,country.across*full,country.down*full);
  misted={key,canvas};
  return canvas;
}

// ---------- what is marked on it ----------
/** The things worth walking to in this country, in squares. */
function points(floor,battle,area){
  if(!area)return [];
  const list=[];
  for(const [id,site] of Object.entries(SITES))if(site.area===area.key)
    list.push({kind:'delve',x:site.x+.5,z:site.z+.5,name:site.name,main:!site.side,done:Boolean(battle&&siteCleared(battle,id))});
  for(const folk of area.townsfolk){
    const name=folk.shop&&TOWN_SHOPS[folk.shop]?.name;
    if(!name)continue;
    const x=folk.x+.5,z=folk.y===undefined?folk.z+.5:folk.y+.5;
    list.push({kind:'store',x,z,name});
    // Until somebody has been there, a town is one mark under its own name.
    const town=smallestRoom(floor,x,z)?.name??name;
    if(!list.some(point=>point.kind==='town'&&point.name===town))list.push({kind:'town',x,z,name:town});
  }
  for(const exit of area.exits??[])list.push({kind:'road',x:exit.square.x+.5,z:exit.square.y+.5,name:exit.label,main:true});
  for(const post of area.posts)list.push({kind:'post',x:post.x+.5,z:post.z+.5,name:post.name});
  return list;
}

const ICONS={town:['#7a3f2c','Town'],delve:['#4a2637','Delve'],store:['#8a5a22','Store'],road:['#2f6650','Road'],post:['#6b4b30','Signpost'],chest:['#7a5a1c','Chest']};
/** A round badge with its sign on it, `r` across the middle. */
function badge(ink,kind,x,z,r,{done=false,angle=0}={}){
  ink.save();ink.translate(x,z);
  // A chest is a little box of its own, so it is never taken for a door.
  if(kind==='chest'){
    const w=r*1.9,h=r*1.45;
    ink.fillStyle='#00000055';ink.fillRect(-w/2+1,-h/2+2,w,h);
    ink.fillStyle='#c8912f';ink.fillRect(-w/2,-h/2,w,h);ink.fillStyle='#e7bb55';ink.fillRect(-w/2,-h/2,w,h*.4);
    ink.strokeStyle=INK;ink.lineWidth=1.3;ink.strokeRect(-w/2,-h/2,w,h);ink.beginPath();ink.moveTo(-w/2,-h*.1);ink.lineTo(w/2,-h*.1);ink.stroke();
    ink.fillStyle=INK;ink.fillRect(-1.5,-h*.2,3,h*.35);
    ink.restore();return;
  }
  ink.fillStyle='#00000055';ink.beginPath();ink.arc(0,r*.18,r,0,Math.PI*2);ink.fill();
  ink.fillStyle=ICONS[kind][0];ink.strokeStyle=done?'#8fd18a':GOLD;ink.lineWidth=Math.max(1,r*.2);
  ink.beginPath();ink.arc(0,0,r,0,Math.PI*2);ink.fill();ink.stroke();
  ink.fillStyle=ink.strokeStyle='#fff3d6';ink.lineWidth=Math.max(1,r*.22);ink.lineCap=ink.lineJoin='round';
  const s=r*.55;
  ink.beginPath();
  if(kind==='delve'&&done){ink.moveTo(-s*.8,0);ink.lineTo(-s*.2,s*.6);ink.lineTo(s*.85,-s*.6);ink.stroke();}
  else if(kind==='delve'){
    ink.moveTo(-s*.75,s*.8);ink.lineTo(-s*.75,-s*.1);ink.arc(0,-s*.1,s*.75,Math.PI,0);ink.lineTo(s*.75,s*.8);ink.closePath();ink.fill();
  }else if(kind==='town'){
    ink.moveTo(-s*.9,0);ink.lineTo(0,-s*.85);ink.lineTo(s*.9,0);ink.lineTo(s*.6,0);ink.lineTo(s*.6,s*.75);ink.lineTo(-s*.6,s*.75);ink.lineTo(-s*.6,0);ink.closePath();ink.fill();
  }else if(kind==='store'){ink.arc(0,0,s*.85,0,Math.PI*2);ink.stroke();ink.beginPath();ink.arc(0,0,s*.25,0,Math.PI*2);ink.fill();}
  else if(kind==='road'){ink.rotate(angle);ink.moveTo(0,-s);ink.lineTo(s*.85,s*.55);ink.lineTo(0,s*.15);ink.lineTo(-s*.85,s*.55);ink.closePath();ink.fill();}
  else if(kind==='post'){ink.moveTo(0,s);ink.lineTo(0,-s);ink.moveTo(0,-s*.6);ink.lineTo(s*.85,-s*.6);ink.moveTo(0,s*.05);ink.lineTo(-s*.85,s*.05);ink.stroke();}
  ink.restore();
}

/** Writes `text` beside a point wherever there is room for it, or not at all. */
function label(ink,taken,bounds,text,x,z,gap,{size=12,italic=false,colour=INK}={}){
  ink.font=(italic?'italic ':'bold ')+size+'px Georgia, serif';
  const width=ink.measureText(text).width+4,height=size+3;
  const side=gap+width/2,off=gap+height/2;
  // Under, over, beside, and failing those off a corner.
  for(const [dx,dz] of [[0,off],[0,-off],[side,0],[-side,0],[side*.6,off],[-side*.6,off],[side*.6,-off],[-side*.6,-off]]){
    const box={x:x+dx-width/2,z:z+dz-height/2,w:width,h:height};
    if(box.x<bounds.x||box.z<bounds.z||box.x+box.w>bounds.x+bounds.w||box.z+box.h>bounds.z+bounds.h)continue;
    if(taken.some(other=>box.x<other.x+other.w&&box.x+box.w>other.x&&box.z<other.z+other.h&&box.z+box.h>other.z))continue;
    taken.push(box);
    ink.textAlign='center';ink.textBaseline='middle';ink.lineJoin='round';
    ink.strokeStyle='#f1e2bcee';ink.lineWidth=3.5;ink.strokeText(text,x+dx,z+dz);
    ink.fillStyle=colour;ink.fillText(text,x+dx,z+dz);
    return true;
  }
  // Crowded: try once more in smaller letters.
  return size>10&&label(ink,taken,bounds,text,x,z,gap,{size:10,italic,colour});
}

/** The margins of the big sheet, for its title above and its signs below. */
const SHEET={head:44,foot:34,edge:16};
/** How big to make the big sheet: the shape of a whole country, or square for what has been found indoors. */
export function sheetSize(floor,room,high){
  const across=room-SHEET.edge*2,down=high-SHEET.head-SHEET.foot;
  if(!floor.wilds){const side=Math.max(240,Math.floor(Math.min(room,high,760)));return [side,side];}
  const dot=Math.min(across/floor.cols,down/floor.rows);
  return [Math.max(Math.min(room,420),Math.round(floor.cols*dot)+SHEET.edge*2),Math.round(floor.rows*dot)+SHEET.head+SHEET.foot];
}

let paper=null;
function parchment(ink,side,tall){
  if(!paper){
    paper=document.createElement('canvas');paper.width=paper.height=128;
    const c=paper.getContext('2d');c.fillStyle=PAPER;c.fillRect(0,0,128,128);
    for(let i=0;i<900;i++){c.fillStyle=hash(i,1)<.5?'#fff5d422':'#6b4a2018';c.fillRect(hash(i,2)*128,hash(i,3)*128,1+hash(i,4)*2,1+hash(i,5)*2);}
  }
  ink.fillStyle=ink.createPattern(paper,'repeat');ink.fillRect(0,0,side,tall);
  const long=Math.max(side,tall),shade=ink.createRadialGradient(side/2,tall/2,long*.35,side/2,tall/2,long*.75);
  shade.addColorStop(0,'#0000');shade.addColorStop(1,'#4a2e1055');
  ink.fillStyle=shade;ink.fillRect(0,0,side,tall);
}

function compass(ink,x,z,r){
  ink.fillStyle='#f1e2bc';ink.strokeStyle=INK;ink.lineWidth=1.2;
  ink.beginPath();ink.arc(x,z,r,0,Math.PI*2);ink.fill();ink.stroke();
  ink.fillStyle='#a33a2a';ink.beginPath();ink.moveTo(x,z-r+2);ink.lineTo(x+r*.28,z-r*.3);ink.lineTo(x-r*.28,z-r*.3);ink.fill();
  ink.fillStyle=INK;ink.font='bold '+Math.round(r*1.05)+'px Georgia, serif';ink.textAlign='center';ink.textBaseline='middle';
  ink.fillText('N',x,z+r*.28);
}

/** The tightest named place round a spot. */
function smallestRoom(floor,x,z,only){
  let best=null;
  for(const room of floor.rooms??[]){
    if(!room.name||x<room.x||z<room.z||x>room.x+room.w||z>room.z+room.d||only&&!only.has(room.name))continue;
    if(!best||room.w*room.d<best.w*best.d)best=room;
  }
  return best;
}

/** The place a walker is in, by name once it has been walked into. */
function placeName(floor,battle,x,z){
  return smallestRoom(floor,x,z,new Set(battle?.story?.wilds?.places??[]))?.name??floor.title??'';
}

/**
 * Draws the map on a canvas `side` wide and `tall` high (in CSS pixels; `ratio` device pixels to each).
 * `me` is {x,z,yaw,fov}; `figures` are {x,z,side,name,shown}; `seen(x,z)` what the party knows;
 * `doors` the shut ones as {x1,y1,x2,y2}.
 */
export function paintMinimap(canvas,{floor,battle,big,side,tall=side,ratio,me,figures,seen,doors}){
  const ink=canvas.getContext('2d'),ground=land(floor,seen),small=side<150;
  ink.setTransform(ratio,0,0,ratio,0,0);
  ink.clearRect(0,0,side,tall);
  parchment(ink,side,tall);

  // The corner map stays around you; the big one holds everything known, under its title.
  const head=big?SHEET.head:0,foot=big?SHEET.foot:0,edge=big?SHEET.edge:0;
  const view={x:edge,z:head,w:side-edge*2,h:tall-head-foot};
  let dot,cx=me.x,cz=me.z;
  if(big){
    let x0=floor.cols,x1=0,z0=floor.rows,z1=0;
    if(floor.wilds){x0=0;z0=0;x1=floor.cols;z1=floor.rows;}
    else{
      for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++)if(ground.known[z*floor.cols+x]){
        x0=Math.min(x0,x);x1=Math.max(x1,x+1);z0=Math.min(z0,z);z1=Math.max(z1,z+1);
      }
      if(x1<=x0){x0=me.x-5;x1=me.x+5;z0=me.z-5;z1=me.z+5;}
      x0-=1;z0-=1;x1+=1;z1+=1;
    }
    cx=(x0+x1)/2;cz=(z0+z1)/2;
    dot=Math.min(30,view.w/Math.max(10,x1-x0),view.h/Math.max(10,z1-z0));
  }else dot=side/(floor.wilds?30:24);
  const midX=view.x+view.w/2,midZ=view.z+view.h/2;
  const px=x=>midX+(x-cx)*dot,pz=z=>midZ+(z-cz)*dot;

  ink.save();
  ink.beginPath();ink.rect(view.x,view.z,view.w,view.h);ink.clip();
  const area=AREAS.find(entry=>entry.floor.id===floor.id);
  // Whatever the party can see from where it stands is on the map, walked there just now or not.
  const around=[me,...figures.filter(figure=>figure.side==='party')].map(({x,z})=>({x,z,r:SIGHT}));
  const country=floor.wilds&&area?knownGround(battle?.story?.wilds,area,around):null;
  const knows=(x,z)=>country?country.at(x,z):seen(x,z);
  ink.imageSmoothingEnabled=dot<ground.cell;
  ink.drawImage(country?unfogged(ground,country):ground.canvas,px(0),pz(0),floor.cols*dot,floor.rows*dot);
  ink.lineCap='round';
  for(const {x1,y1,x2,y2} of doors){
    ink.strokeStyle=INK;ink.lineWidth=Math.max(4,dot*.4);ink.beginPath();ink.moveTo(px(x1),pz(y1));ink.lineTo(px(x2),pz(y2));ink.stroke();
    ink.strokeStyle='#e08a3c';ink.lineWidth=Math.max(2,dot*.22);ink.stroke();
  }
  ink.restore();
  if(big){ink.strokeStyle='#2e201599';ink.lineWidth=1;ink.strokeRect(view.x-.5,view.z-.5,view.w+1,view.h+1);}

  // Which way you face, and about how much of it you can see.
  const mx=px(me.x),mz=pz(me.z),half=(me.fov??64)*Math.PI/360*1.25,reach=big?46:side*.3;
  const cone=ink.createRadialGradient(mx,mz,0,mx,mz,reach);
  cone.addColorStop(0,'#fff7d0b0');cone.addColorStop(1,'#fff7d000');
  ink.fillStyle=cone;ink.beginPath();ink.moveTo(mx,mz);ink.arc(mx,mz,reach,me.yaw-Math.PI/2-half,me.yaw-Math.PI/2+half);ink.closePath();ink.fill();

  // Icons first, so that no name is written over one.
  const taken=[],r=big?Math.max(7,Math.min(10,side/70)):small?5:7,marked=[];
  const looted=new Set((battle?.markers??[]).filter(marker=>marker.looted).map(marker=>marker.id));
  // Roads, the great delve and where the towns lie are known from the start; the rest must be found.
  const marks=points(floor,battle,area).filter(point=>{
    const there=knows(Math.floor(point.x),Math.floor(point.z));
    return point.kind==='town'?!there:point.main||there;
  });
  const all=[...marks,...floor.chests.filter(chest=>knows(chest.x,chest.z)&&!looted.has(chest.id))
    .map(chest=>({kind:'chest',x:chest.x+.5,z:chest.z+.5}))];
  const order={chest:0,post:1,store:2,town:2,road:3,delve:4};
  for(const point of all.sort((a,b)=>order[a.kind]-order[b.kind])){
    let x=px(point.x),z=pz(point.z),size=point.kind==='chest'||point.kind==='post'?r*.8:r;
    const out=x<view.x||z<view.z||x>view.x+view.w||z>view.z+view.h;
    if(out){
      // Off the corner map, the roads, delves and towns wait at its rim to show the way.
      if(big||point.kind!=='road'&&point.kind!=='delve'&&point.kind!=='town')continue;
      const dx=x-midX,dz=z-midZ,scale=(side/2-r-4)/Math.max(Math.abs(dx),Math.abs(dz));
      x=midX+dx*scale;z=midZ+dz*scale;size=r*.75;
    }else{
      // A road that leaves by the very edge is drawn just inside it.
      x=Math.max(view.x+size,Math.min(view.x+view.w-size,x));z=Math.max(view.z+size,Math.min(view.z+view.h-size,z));
    }
    const angle=point.kind==='road'?Math.atan2(point.x-floor.cols/2,-(point.z-floor.rows/2)):0;
    badge(ink,point.kind,x,z,size,{done:point.done,angle});
    marked.push({...point,sx:x,sz:z,size,out});
    taken.push({x:x-size,z:z-size,w:size*2,h:size*2});
  }

  const tones={party:'#2f7fd6',neutral:'#d79b2c'},names=[],fighting=Boolean(battle?.round);
  for(const figure of figures){
    const x=px(figure.x),z=pz(figure.z),dotR=big?4.5:4;
    if(x<view.x||z<view.z||x>view.x+view.w||z>view.z+view.h)continue;
    // Whoever is off in unexplored country is not on the map.
    if(country&&figure.side!=='party'&&!country.at(Math.floor(figure.x),Math.floor(figure.z)))continue;
    // A keeper at their own counter is already marked as the store.
    if(figure.side==='neutral'&&marked.some(point=>point.kind==='store'&&Math.hypot(point.x-figure.x,point.z-figure.z)<.8))continue;
    const tone=tones[figure.side]??'#c2382a';
    ink.fillStyle=tone;ink.strokeStyle='#fff3d6';ink.lineWidth=1.5;
    ink.beginPath();ink.arc(x,z,dotR,0,Math.PI*2);ink.fill();ink.stroke();
    // Foes are named only once there is a fight; until then a red dot says enough.
    if(big&&figure.shown&&(figure.side==='party'||fighting&&figure.side!=='neutral'))names.push({name:figure.name,x,z,tone:figure.side==='party'?'#1c558f':'#8f241a'});
  }

  ink.save();ink.translate(mx,mz);ink.rotate(me.yaw);
  const s=big?1.25:small?.8:1;ink.scale(s,s);
  ink.fillStyle='#fff7dc';ink.strokeStyle=INK;ink.lineWidth=2;ink.lineJoin='round';
  ink.beginPath();ink.moveTo(0,-9);ink.lineTo(6.5,7);ink.lineTo(0,3.5);ink.lineTo(-6.5,7);ink.closePath();ink.fill();ink.stroke();
  ink.restore();
  taken.push({x:mx-9,z:mz-9,w:18,h:18});

  if(big){
    const bounds={x:view.x+2,z:view.z+2,w:view.w-4,h:view.h-4};
    for(const entry of names)label(ink,taken,bounds,entry.name,entry.x,entry.z,7,{size:12,colour:entry.tone});
    for(const kind of ['delve','town','road','store'])for(const point of marked.filter(point=>point.kind===kind))
      label(ink,taken,bounds,point.name,point.sx,point.sz,point.size+1,{size:side<460?10:12});
    const walked=new Set(battle?.story?.wilds?.places??[]);
    for(const room of floor.wilds?floor.rooms:[])if(walked.has(room.name))
      label(ink,taken,bounds,room.name,px(room.x+room.w/2),pz(room.z+room.d/2),0,{size:side<460?10:12,italic:true,colour:'#4a3622'});

    ink.textAlign='center';ink.textBaseline='middle';ink.fillStyle=INK;
    ink.font='bold '+(side<420?16:21)+'px Georgia, serif';ink.fillText(floor.title??'Map',side/2,24);
    // What the signs mean: only those on this map.
    const kinds=Object.keys(ICONS).filter(kind=>marked.some(point=>point.kind===kind));
    ink.font='12px Georgia, serif';ink.textAlign='left';
    const widths=kinds.map(kind=>ink.measureText(ICONS[kind][1]).width+36);
    let x=side/2-widths.reduce((sum,width)=>sum+width,0)/2;
    kinds.forEach((kind,i)=>{
      badge(ink,kind,x+9,tall-17,7);ink.fillStyle=INK;ink.textAlign='left';ink.fillText(ICONS[kind][1],x+20,tall-16);x+=widths[i];
    });
    compass(ink,30,26,13);
    return;
  }

  // The corner map says where you are along its foot.
  const name=placeName(floor,battle,me.x,me.z);
  if(name&&!small){
    ink.fillStyle='#2a1c10e6';ink.fillRect(0,side-24,side,24);
    ink.fillStyle=GOLD;ink.fillRect(0,side-25,side,1);
    ink.font='bold 12px Georgia, serif';ink.textAlign='center';ink.textBaseline='middle';ink.fillStyle='#f6e7c2';
    ink.fillText(name,side/2,side-11.5,side-16);
  }
  compass(ink,small?11:15,small?11:15,small?8:11);
  // A corner arrow says the little map opens up.
  const k=side-7,t=7;
  ink.lineCap=ink.lineJoin='round';
  for(const [colour,width] of [['#f1e2bc',4],[INK,1.8]]){
    ink.strokeStyle=colour;ink.lineWidth=width;ink.beginPath();
    ink.moveTo(k-9,t);ink.lineTo(k,t);ink.lineTo(k,t+9);ink.moveTo(k,t);ink.lineTo(k-9,t+9);ink.stroke();
  }
}
