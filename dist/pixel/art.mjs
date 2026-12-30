// The pixel art: 0x72's tileset (CC0), plus the few crypt fittings it lacks, painted here to match.
import {SUMMON_ART} from './summon-art.mjs';
import {BEAST_ART,BEAST_FRAMES} from './beast-art.mjs';
import {MOVING,MOVING_FRAMES} from './moving-art.mjs';
import {disguiseSprite} from '../utility-spells.mjs';
import {beastSprite,classPixelSprite,partyPixelSprite} from '../character-sprites.mjs';
import {PIXEL_ART_SIZE} from '../pixel-art-schema.mjs';
import {TOKEN_POSES,composePixelArt,pixelArtKey} from '../pixel-art.mjs';
import {ANCHORS} from '../delve-anchors.mjs';
import {PARTY_DRAWINGS} from '../pixel-party.mjs';
import {HEROES,HERO_COLUMNS,HERO_TILE,isHeroSprite} from '../hero-sprites.mjs';
import {SHEET as MONSTERS,ANIMATED_SHEET,DELVE_SHEET,ANIMATED_COLUMNS,COLUMNS,TILE,animatedMonsterName,delveMonsterName,spriteName} from './monster-tiles.mjs';

export const ART=16;
export const HOLO_TILE=32;
const HOLO_COLUMNS=8,HOLO_FRAMES=48;
const HOLO_ANCHORS={hand:[17,22],belt:[12,24],rake:.8};
const HOLO_WALK_LIFT=[0,1,2,1];
// Sprites from the party sheet, with where each holds and hangs things.
// They are drawn side-on, so a held weapon is raked forward to keep it off the face.
const SHEET={pebbly:{hand:[20,23],belt:[9,22],rake:.8,shield:'spiral',breath:2.5},meelit:{hand:[23,24],belt:[12,23],rake:.8}};
const tiles=new Map();
const picture=url=>new Promise((resolve,reject)=>{
  const next=new Image();
  next.onload=()=>resolve(next);
  next.onerror=()=>reject(Error('The tileset is missing'));
  next.src=url;
});

let loading;
export const load=()=>loading??=loadTiles().catch(error=>{loading=null;throw error;});
async function loadTiles(){
  const root=new URL('../assets/pixel/',import.meta.url);
  const [list,image,party,monsters,animated,delveMonsters,heroes,peddler,holo,moving]=await Promise.all([
    fetch(new URL('tiles.txt',root)).then(response=>{if(!response.ok)throw Error('The tileset is missing');return response.text();}),
    picture(new URL('dungeon.png',root)),
    picture(new URL('partysprites.png',root)).catch(()=>null),
    picture(new URL('crawl.png',root)).catch(()=>null),
    picture(new URL('fantasymonsters.png',root)).catch(()=>null),
    picture(new URL('delvemonsters.png',root)).catch(()=>null),
    picture(new URL('heroes.png',root)).catch(()=>null),
    picture(new URL('peddler.png',root)).catch(()=>null),
    picture(new URL('holosprite.png',root)).catch(()=>null),
    picture(new URL('tombmonsters.png',root)).catch(()=>null),
  ]);
  if(monsters)MONSTERS.forEach((tile,i)=>tiles.set(spriteName(tile)+'_idle_anim_f0',[i%COLUMNS*TILE,Math.floor(i/COLUMNS)*TILE,TILE,TILE,monsters]));
  if(animated)ANIMATED_SHEET.forEach((name,index)=>{
    for(const [row,action] of ['idle','run'].entries())for(let frame=0;frame<ANIMATED_COLUMNS;frame++){
      tiles.set(animatedMonsterName(name)+'_'+action+'_anim_f'+frame,[frame*TILE,(index*2+row)*TILE,TILE,TILE,animated]);
    }
  });
  if(delveMonsters)DELVE_SHEET.forEach(([name,idle=ANIMATED_COLUMNS,run=ANIMATED_COLUMNS],index)=>{
    const base=delveMonsterName(name);
    for(const [row,[action,count]] of [['idle',idle],['run',run]].entries())for(let frame=0;frame<count;frame++){
      tiles.set(base+'_'+action+'_anim_f'+frame,[frame*TILE,(index*2+row)*TILE,TILE,TILE,delveMonsters]);
    }
  });
  // Moving monsters have one looping row each. Those the board had still (crawl_, delve_) are replaced.
  if(moving)for(const [base,{y,cell}] of Object.entries(MOVING))for(let frame=0;frame<MOVING_FRAMES;frame++){
    tiles.set(base+'_idle_anim_f'+frame,[frame*cell,y,cell,cell,moving]);
  }
  // Each hero has a row of standing frames and a row of running ones.
  if(heroes)HEROES.forEach(({base},index)=>{
    for(const [row,action] of ['idle','run'].entries())for(let frame=0;frame<HERO_COLUMNS;frame++){
      tiles.set(base+'_'+action+'_anim_f'+frame,[frame*HERO_TILE,(index*2+row)*HERO_TILE,HERO_TILE,HERO_TILE,heroes]);
    }
  });
  // The peddler on a delve floor: one gnome, four standing frames.
  if(peddler)for(let frame=0;frame<HERO_COLUMNS;frame++)tiles.set('npc_peddler_idle_anim_f'+frame,[frame*HERO_TILE,0,HERO_TILE,HERO_TILE,peddler]);
  // Holo's clip plays in both poses, with a small lift added while moving.
  if(holo)for(let frame=0;frame<HOLO_FRAMES;frame++){
    const tile=[frame%HOLO_COLUMNS*HOLO_TILE,Math.floor(frame/HOLO_COLUMNS)*HOLO_TILE,HOLO_TILE,HOLO_TILE,holo];
    tiles.set('holo_idle_anim_f'+frame,tile);
    tiles.set('holo_run_anim_f'+frame,tile);
  }
  for(const line of list.split('\n')){
    const [name,...box]=line.trim().split(/\s+/);
    if(box.length===4)tiles.set(name,[...box.map(Number),image]);
  }
  loadPrisonerFrames();
  // The DM's creatures: standing frames, moving frames, then the strike.
  await Promise.all(Object.entries(BEAST_ART).map(async([name,{w,h}])=>{
    const sheet=await picture(new URL(name+'.png',root)).catch(()=>null);
    if(!sheet)return;
    for(const [row,[pose,count]] of [['idle',BEAST_FRAMES],['run',BEAST_FRAMES],['hit',1]].entries())for(let frame=0;frame<count;frame++){
      tiles.set(name+'_'+pose+'_anim_f'+frame,[frame*w,row*h,w,h,sheet]);
    }
  }));
  // The party sheet has a pair of rows each, idle above run; Pebbly's come first, then Meelit's.
  if(party)Object.keys(SHEET).forEach((name,index)=>{
    for(const [row,action] of ['idle','run'].entries())for(let frame=0;frame<4;frame++){
      tiles.set(name+'_'+action+'_anim_f'+frame,[frame*28,(index*2+row)*28,28,28,party]);
    }
  });
  for(const [name,{drawing}] of Object.entries(PARTY_DRAWINGS))registerDrawing(drawing,name);
}
// ---------- drawn by players ----------
const drawnKeys=new WeakMap(),drawnAnchors=new Map();
const customFrames=new Map(),MAX_CUSTOM_DRAWINGS=48;
/** A frame of a player's own drawing, as a little canvas. */
export function paintDrawing(canvas,cells){
  canvas.width=canvas.height=PIXEL_ART_SIZE;
  const c=canvas.getContext('2d',{willReadFrequently:true});
  cells.forEach((color,i)=>{if(!color)return;c.fillStyle=color;c.fillRect(i%PIXEL_ART_SIZE,Math.floor(i/PIXEL_ART_SIZE),1,1);});
  return canvas;
}
/** Make a player's drawing usable like any other sprite; returns its name. */
export function registerDrawing(drawing,name){
  let key=name??drawnKeys.get(drawing);
  if(!key)drawnKeys.set(drawing,key=pixelArtKey(drawing));
  if(tiles.has(key+'_idle_anim_f0')){
    const frames=customFrames.get(key);
    if(frames){customFrames.delete(key);customFrames.set(key,frames);}
    return key;
  }
  const frames=[];
  for(const [action,pose] of [['idle','idle'],['run','walk'],['hit','attack']])for(let i=0;i<TOKEN_POSES[pose];i++){
    const {cells,hand,belt,lift}=composePixelArt(drawing,pose,i),name=key+'_'+action+'_anim_f'+i;
    tiles.set(name,[0,0,PIXEL_ART_SIZE,PIXEL_ART_SIZE,paintDrawing(document.createElement('canvas'),cells)]);
    drawnAnchors.set(name,{hand,belt,lift});
    frames.push(name);
  }
  if(!name){
    customFrames.set(key,frames);
    if(customFrames.size>MAX_CUSTOM_DRAWINGS){
      const oldest=customFrames.keys().next().value;
      for(const frame of customFrames.get(oldest)){tiles.delete(frame);drawnAnchors.delete(frame);}
      customFrames.delete(oldest);
    }
  }
  return key;
}
export const hasFrame=name=>tiles.has(name);
// ---------- the DM's creatures ----------
export const isBeast=base=>Object.hasOwn(BEAST_ART,base);
/** Dots across the creature's own squares, and how far off the floor it rides. */
export const beastShape=base=>BEAST_ART[base];
export const beastStrike=base=>base+'_hit_anim_f0';
/** Dots across its own squares for a moving monster's frames, once its sheet is in. */
export const movingUnit=base=>Object.hasOwn(MOVING,base)&&tiles.get(base+'_idle_anim_f0')?.[2]===MOVING[base].cell?MOVING[base].unit:null;
/** Whether this sprite was drawn dot by dot, and so has a swing of its own. */
export const isDrawing=base=>drawnAnchors.has(base+'_hit_anim_f0');
/** Whether this sprite has more dots to a square than the board does, and needs the finer render. */
export const isFine=base=>base==='holo'||isBeast(base)||isDrawing(base)||Object.hasOwn(SHEET,base)||isHeroSprite(base);
// Where a sprite holds and hangs things; the tileset's own are all shaped alike.
export function anchorsFor(base,name){
  if(drawnAnchors.has(name))return drawnAnchors.get(name);
  if(base==='holo'){
    const walking=name.startsWith('holo_run_anim_f');
    const lift=walking?HOLO_WALK_LIFT[Number(name.slice('holo_run_anim_f'.length))%HOLO_WALK_LIFT.length]:0;
    return {...HOLO_ANCHORS,lift};
  }
  if(SHEET[base])return SHEET[base];
  const {w,h}=size(name);
  return {hand:[Math.round(w*.78),h-6],belt:[Math.round(w*.25),h-6]};
}
export const size=name=>{const [,,w,h]=tiles.get(name);return {w,h};};
// The height of a frame's middle: the mean row of its dots.
const middles=new Map();
function middle(name){
  if(!middles.has(name)){
    const {w,h}=size(name),canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const c=canvas.getContext('2d',{willReadFrequently:true});tile(c,name,0,0);
    const data=c.getImageData(0,0,w,h).data;
    let sum=0,dots=0;
    for(let i=3;i<data.length;i+=4)if(data[i]){sum+=Math.floor(i/4/w);dots++;}
    middles.set(name,dots?sum/dots:0);
  }
  return middles.get(name);
}
/** How many dots this frame's body has dipped from standing, so what it carries goes with it. */
export function bob(base,name){
  const still=base+'_idle_anim_f0';
  // A player's drawing says where its hand is in every frame already.
  if(drawnAnchors.has(name)||!tiles.has(still))return 0;
  return Math.max(-3,Math.min(3,Math.round(middle(name)-middle(still))));
}
export const availableSprite=base=>tiles.has(base+'_idle_anim_f0')||tiles.has(frame(base,false,0));
export function tile(c,name,x,y,{flip=false,crop=null}={}){
  const found=tiles.get(name);if(!found)return;
  let [sx,sy,w,h,sheet]=found;
  if(crop){sx+=crop[0];sy+=crop[1];w=crop[2];h=crop[3];}
  if(!flip){c.drawImage(sheet,sx,sy,w,h,Math.round(x),Math.round(y),w,h);return;}
  c.save();c.translate(Math.round(x)+w,Math.round(y));c.scale(-1,1);c.drawImage(sheet,sx,sy,w,h,0,0,w,h);c.restore();
}
/** The sprite's frame for now: running if asked and drawn, else standing. */
export function frame(base,running,time){
  if(isBeast(base)){
    const pose=running?'run':'idle';
    return `${base}_${pose}_anim_f${Math.floor(time*BEAST_ART[base].speed[pose])%BEAST_FRAMES}`;
  }
  // Its one loop serves for moving too, a little quicker. Without the sheet, the still picture below does.
  if(movingUnit(base))return `${base}_idle_anim_f${Math.floor(time*MOVING[base].fps*(running?1.5:1))%MOVING_FRAMES}`;
  if(base==='holo'&&tiles.has('holo_idle_anim_f0')){
    const index=Math.floor(time*50/7)%HOLO_FRAMES; // The clip shows a frame every 140 ms.
    return `holo_${running?'run':'idle'}_anim_f${index}`;
  }
  for(const stem of [running?base+'_run_anim_f':'',base+'_idle_anim_f',base+'_anim_f'].filter(Boolean)){
    const found=[0,1,2,3,10].map(i=>stem+i).filter(name=>tiles.has(name));
    // An idle that is only a breath is played slower than one with more going on.
    if(found.length)return found[Math.floor(time*(running?7:SHEET[base]?.breath??(isHeroSprite(base)?2.5:5)))%found.length];
  }
  return base;
}

// ---------- hand-painted fittings ----------
const box=(c,color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
const INK='#222034',STONE='#6f6673',STONE_LIGHT='#9a919c',STONE_DARK='#4a434f',WOOD='#8a4f2d',WOOD_DARK='#5b3120',GOLD='#d9a441';
const outlined=(c,color,x,y,w,h)=>{box(c,INK,x-1,y-1,w+2,h+2);box(c,color,x,y,w,h);};

export function flame(c,x,y,time,big=1){
  const f=Math.floor(time*9+x*3+y)%3,lean=f-1;
  box(c,'#d9462b',x-2*big,y-3*big,5*big,3*big);
  box(c,'#f08a24',x-1*big+lean,y-5*big,3*big,4*big);
  box(c,'#ffd75e',x+lean,y-4*big+f%2,big,3*big);
  box(c,'#f08a24',x+lean,y-7*big+(f===1?big:0),big,big);
}
// Each takes the top-left of its square.
export const fittings={
  brazier(c,x,y,time){
    box(c,INK,x+4,y+8,1,7);box(c,INK,x+11,y+8,1,7);box(c,INK,x+7,y+9,2,6);
    outlined(c,STONE_DARK,x+4,y+5,8,4);box(c,STONE_LIGHT,x+4,y+5,8,1);
    flame(c,x+8,y+6,time);flame(c,x+6,y+6,time+.4);flame(c,x+10,y+6,time+.7);
  },
  torch(c,x,y,time){
    box(c,INK,x+6,y+13,5,2);box(c,STONE_DARK,x+7,y-2,2,15);outlined(c,WOOD,x+6,y-4,4,3);
    flame(c,x+8,y-4,time);
  },
  sarcophagus(c,x,y){
    // Lies along two squares; y is the top of the far one.
    outlined(c,STONE_DARK,x+2,y+4,12,26);box(c,STONE,x+2,y+2,12,23);box(c,INK,x+1,y+1,14,1);box(c,INK,x+1,y+2,1,23);box(c,INK,x+14,y+2,1,23);
    box(c,STONE_LIGHT,x+3,y+3,10,1);
    outlined(c,STONE_LIGHT,x+6,y+5,4,4);box(c,STONE_DARK,x+7,y+6,1,1);box(c,STONE_DARK,x+9,y+6,1,1);
    box(c,STONE_LIGHT,x+5,y+10,6,9);box(c,STONE_DARK,x+7,y+12,2,5);box(c,STONE_DARK,x+5,y+13,6,1);box(c,STONE_LIGHT,x+6,y+19,4,4);
  },
  barrel(c,x,y){
    outlined(c,WOOD,x+3,y+1,10,13);box(c,WOOD_DARK,x+5,y+1,1,13);box(c,WOOD_DARK,x+10,y+1,1,13);
    box(c,STONE_DARK,x+3,y+3,10,2);box(c,STONE_DARK,x+3,y+10,10,2);outlined(c,'#b0673a',x+4,y,8,1);
  },
  bookshelf(c,x,y){
    outlined(c,WOOD_DARK,x+1,y-7,14,21);
    const spines=['#a63a3a','#3a6ea6','#4f8a4a',GOLD,'#7a4a8a','#b8b0a0'];
    for(let shelf=0;shelf<3;shelf++){
      box(c,WOOD,x+1,y-1+shelf*7,14,1);
      for(let i=0;i<6;i++)box(c,spines[(i*2+shelf*5+x)%spines.length],x+2+i*2,y-5+shelf*7+(i+shelf)%3%2,2,4-(i+shelf)%3%2);
    }
  },
  table(c,x,y,time){
    box(c,INK,x+2,y+9,3,6);box(c,INK,x+11,y+9,3,6);outlined(c,WOOD,x+1,y+4,14,6);box(c,'#b0673a',x+1,y+4,14,1);
    box(c,GOLD,x+4,y+4,2,2);box(c,'#e8dfc0',x+10,y+2,2,4);flame(c,x+11,y+2,time);
  },
  plinth(c,x,y){outlined(c,STONE,x+3,y+7,10,7);box(c,STONE_LIGHT,x+3,y+7,10,2);},
  rug(c,x,y,w,h){
    box(c,'#4f1620',x,y,w,h);box(c,GOLD,x+1,y+1,w-2,1);box(c,GOLD,x+1,y+h-2,w-2,1);box(c,GOLD,x+1,y+1,1,h-2);box(c,GOLD,x+w-2,y+1,1,h-2);
    for(let i=6;i<h-6;i+=8){box(c,'#8c5a34',x+w/2-2,y+i+1,4,2);box(c,'#8c5a34',x+w/2-1,y+i,2,4);}
  },
  candles(c,x,y,time){
    for(const [dx,dy,h] of [[3,10,4],[7,8,6],[11,11,3],[9,13,2]]){box(c,INK,x+dx-1,y+dy-1,3,h+2);box(c,'#e8dfc0',x+dx,y+dy,1,h);box(c,(Math.floor(time*8+dx)%3)?'#ffd75e':'#f08a24',x+dx,y+dy-2,1,2);}
  },
  bones(c,x,y){
    for(const [dx,dy,w,h] of [[2,11,6,1],[9,13,5,1],[11,5,1,4],[4,6,3,1]]){box(c,'#d8cfb8',x+dx,y+dy,w,h);box(c,'#f1ead6',x+dx,y+dy,1,1);box(c,'#f1ead6',x+dx+w-1,y+dy+h-1,1,1);}
  },
  rubble(c,x,y){for(const [dx,dy,w] of [[2,12,3],[6,13,2],[10,11,4],[12,14,2],[4,9,2]]){box(c,INK,x+dx,y+dy,w+1,3);box(c,STONE,x+dx,y+dy,w,2);box(c,STONE_LIGHT,x+dx,y+dy,w,1);}},
  cobweb(c,x,y,side){
    c.fillStyle='#d8d4e04d';
    const at=(dx,dy)=>c.fillRect(side<0?x+15-dx:x+dx,y+dy,1,1);
    for(let i=0;i<12;i++){at(i,0);at(0,i);at(i,i);at(i,Math.floor(i/2));at(Math.floor(i/2),i);}
    for(const r of [5,9])for(let i=0;i<=r;i++)at(i,r-i);
  },
};

// ---------- people we know by sight ----------
// A stock sprite in their own colours (tileset hex → theirs); `human` trims the elf ears, `lute` hands them one.
const PEOPLE={
  roseanne:{base:'elf_f',swap:{ee8e2e:'5a3019',facb3e:'8b552d','3d734f':'5e1f36','4ba747':'9c3b57'}},
  henry:{base:'elf_m',human:true,swap:{ee8e2e:'3a2b26',facb3e:'6d5a50','314152':'1f2a52','4ba747':'31488c','3d734f':'d9a441'}},
  aneirin:{base:'elf_m',lute:true,swap:{ee8e2e:'d99a2b',facb3e:'ffe488','314152':'3b2a57','4ba747':'2f9c95','3d734f':'226d70'}},
  gundren:{base:'dwarf_m',swap:{da4e38:'6b3a1f',e46e33:'93582c','7b8994':'8a6a45','775c55':'4e3a2c'}},
  eldeth:{base:'dwarf_f',swap:{dc4a7b:'7d8aa0','9f294e':'4a5468',facb3e:'e8a24a',ee8e2e:'b8692a'}},
  // The dealer: slicked-back dark hair, a crimson waistcoat with gold trim, and a hand of cards.
  rook:{base:'elf_m',human:true,cards:true,swap:{ee8e2e:'1c1a22',facb3e:'4a4452','314152':'15131a','4ba747':'a8323b','3d734f':'e0b552'}},
  sarith:{base:'elf_m',swap:{ee8e2e:'aab2c6',facb3e:'eef1fa',fccba3:'6a5a80',e2b694:'51446a','314152':'1d1a26','4ba747':'3a3448','3d734f':'2a2536','5698cc':'e0607a'}},
  // Glasswater Vale: the old boatman, the hedge-woman and the peddler on the road.
  perrin:{base:'dwarf_m',swap:{da4e38:'c9ced8',e46e33:'eef1f6','7b8994':'3f6b5a','775c55':'2f4a40'}},
  sorrel:{base:'elf_f',swap:{ee8e2e:'b9bfcc',facb3e:'eceff6','3d734f':'3d2f52','4ba747':'6e5390'}},
  'wilds-hob':{base:'npc_peddler',swap:{}},
  // Bellwater: the baker, the ferryman, the lamplighter and the crier.
  'bw-maud':{base:'elf_f',human:true,swap:{ee8e2e:'a4562a',facb3e:'d07c3c','3d734f':'d9d2c0','4ba747':'f2ecdd'}},
  'bw-tobin':{base:'dwarf_m',swap:{da4e38:'4a3526',e46e33:'6d5038','7b8994':'2f5478','775c55':'24405c'}},
  'bw-ilse':{base:'elf_f',swap:{ee8e2e:'2a2430',facb3e:'4a4458','3d734f':'8a6a1f','4ba747':'d9a441'}},
  'bw-fenn':{base:'elf_m',human:true,swap:{ee8e2e:'c9ced8',facb3e:'eef1f6','314152':'3a1a22','4ba747':'a8323b','3d734f':'e0b552'}},
  // High Street's smith, storekeeper, apothecary and curio seller, and the chapel's healer.
  'bw-brannoc':{base:'dwarf_m',swap:{da4e38:'2a211c',e46e33:'473529','7b8994':'7a4a2c','775c55':'51301c'}},
  'bw-pim':{base:'elf_m',human:true,swap:{ee8e2e:'7a5a30',facb3e:'a8834a','314152':'2c3a2c','4ba747':'c9a23a','3d734f':'8a6a24'}},
  'bw-nettle':{base:'elf_f',swap:{ee8e2e:'3f6a3a',facb3e:'6a9a55','3d734f':'2a4f44','4ba747':'3f8a70'}},
  'bw-ysolde':{base:'elf_f',swap:{ee8e2e:'6a4aa8',facb3e:'a886e0','3d734f':'24204a','4ba747':'3d3580'}},
  // The Colosseum's Master of Games: a grey beard, a red sash and a blue coat.
  'bw-varro':{base:'dwarf_m',swap:{da4e38:'c9ced8',e46e33:'eef1f6','7b8994':'8a2f2a','775c55':'26406e'}},
  'th-berta':{base:'elf_f',swap:{ee8e2e:'5a4634',facb3e:'8a6c4c','3d734f':'7a3b2e','4ba747':'b4593c'}},
  'th-wil':{base:'dwarf_m',swap:{da4e38:'b98a3a',e46e33:'d9ad55','7b8994':'5a6b3a','775c55':'3f4d28'}},
  'th-oda':{base:'elf_f',swap:{ee8e2e:'c9ced8',facb3e:'eef1f6','3d734f':'3b4f6a','4ba747':'6b86a8'}},
  'bw-aldous':{base:'elf_m',human:true,swap:{ee8e2e:'8a6a50',facb3e:'b8987a','314152':'9a9488','4ba747':'f2ecdd','3d734f':'d9a441'}},
};
const prisonerLook={base:'elf_m',human:true,swap:{
  ee8e2e:'644839',facb3e:'9b7654','314152':'504248','3d734f':'775f52','4ba747':'b99a75',
}};
export const prisonerFrames=[0,1,2,3].map(i=>'npc_prisoner_idle_anim_f'+i);
export const cocoonFrames=prisonerFrames.map(name=>name.replace('prisoner','cocoon'));

function loadPrisonerFrames(){
  for(const [index,name] of prisonerFrames.entries()){
    const original=prisonerLook.base+'_idle_anim_f'+index;
    const {w,h}=size(original),canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    tile(context,original,0,0);
    dress(context,prisonerLook,w,h);
    tiles.set(name,[0,0,w,h,canvas]);
    tiles.set(cocoonFrames[index],[0,0,w,h,wrapPrisoner(canvas,w,h)]);
  }
}

function wrapPrisoner(sprite,w,h){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(sprite,0,0);
  const {data}=context.getImageData(0,0,w,h);
  let last=data.length-1;
  while(last>3&&!data[last])last-=4;
  const bottom=Math.floor(last/4/w);
  // Draw the bundled silk below the face, on the same cutout as the prisoner.
  const silk=[
    '.ddddddd..',
    'dmmmmhmmdd',
    'dmmhhmmmmd',
    'dhhmmmhmmd',
    'dmmmhhmmmd',
    'dmhhmmmmd.',
    '.dhmmhmmd.',
    '.dmmhmd...',
    '..dddd....',
  ];
  const inks={d:'#6d6470',m:'#b0a2ae',h:'#e1d4cf'};
  const top=bottom-silk.length+1;
  context.clearRect(0,top,w,h-top);
  silk.forEach((line,y)=>[...line].forEach((mark,x)=>{
    if(inks[mark])box(context,inks[mark],x+3,y+top,1,1);
  }));
  return canvas;
}

export const person=actor=>PEOPLE[actor.hubId];
const hex=(r,g,b)=>((r<<16)|(g<<8)|b).toString(16).padStart(6,'0');
/** Repaint a just-drawn frame as this person. */
export function dress(c,look,w,h){
  const image=c.getImageData(0,0,w,h),data=image.data;
  for(let i=0;i<data.length;i+=4){
    if(!data[i+3])continue;
    const from=hex(data[i],data[i+1],data[i+2]),to=look.swap[from];
    // Elf ears stick out past the face on the left.
    if(look.human&&from==='fccba3'&&(i/4)%w<3&&(i/4)/w<h-10){data[i+3]=0;continue;}
    if(to)for(let k=0;k<3;k++)data[i+k]=parseInt(to.slice(k*2,k*2+2),16);
  }
  c.putImageData(image,0,0);
  if(look.cards){
    // Three cards fanned in the off hand.
    const x=w-8,y=h-10;
    for(const [dx,dy,pip] of [[0,2,'#1c1a22'],[2,1,'#a8323b'],[4,0,'#1c1a22']]){box(c,INK,x+dx,y+dy,4,6);box(c,'#f4ecd8',x+dx+1,y+dy+1,2,4);box(c,pip,x+dx+1,y+dy+2,2,2);}
    return;
  }
  if(!look.lute)return;
  const x=w-9,y=h-9;
  box(c,INK,x,y,7,7);box(c,'#b0673a',x+1,y+1,5,5);box(c,'#d99155',x+1,y+1,2,2);box(c,INK,x+3,y+3,2,2);
  for(let i=0;i<5;i++){box(c,INK,x+5+i,y-i,2,2);box(c,WOOD_DARK,x+5+i,y-i,1,1);}
}

// ---------- who looks like what ----------
export function spriteFor(actor){
  if(person(actor))return person(actor).base;
  if(actor.delveAnchor)return registerDrawing(ANCHORS[actor.delveAnchor].art,'anchor-'+actor.delveAnchor);
  if(actor.summoner&&SUMMON_ART[actor.name])return registerDrawing(SUMMON_ART[actor.name],'summon-'+actor.name);
  const disguise=disguiseSprite(actor);
  if(disguise&&availableSprite(disguise))return disguise;
  if(actor.side==='party'){
    const custom=partyPixelSprite(actor);
    if(custom==='custom')return registerDrawing(actor.pixelArt);
    return custom&&availableSprite(custom)?custom:classPixelSprite(actor);
  }
  if(actor.hubPatron||actor.hubId)return actor.creatureType==='humanoid'?'dwarf_m':'knight_m';
  const beast=beastSprite(actor);
  if(beast&&availableSprite(beast))return beast;
  const name=String(actor.statName??actor.name).toLowerCase(),type=String(actor.creatureType??'');
  const byName=[[/skeleton|shadow/,'skelet'],[/flying sword/,'weapon_knight_sword'],[/animated armor/,'knight_m'],[/mummy/,'big_zombie'],[/vampire/,'wogol'],[/wight|wraith|lich|mage|necro|cult/,'necromancer'],[/mimic/,'chest_mimic_open'],[/goblin/,'goblin'],[/ogre|giant|troll/,'ogre'],
    [/shaman/,'orc_shaman'],[/orc|hobgoblin|bugbear/,'orc_warrior'],[/zombie|ghoul|ghast/,'zombie'],[/ooze|pudding|jelly|cube/,'muddy'],[/imp|quasit/,'imp']].find(([pattern])=>pattern.test(name));
  return byName?.[1]??({undead:'skelet',fiend:'chort',ooze:'swampy',beast:'slug'}[type]??'masked_orc');
}
