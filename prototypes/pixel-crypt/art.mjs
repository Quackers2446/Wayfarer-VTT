// The pixel art: 0x72's tileset (CC0), plus the few crypt fittings it lacks, painted here to match.
export const ART=16;
const tiles=new Map();
let sheet=null;

export async function load(){
  const root=new URL('./assets/',import.meta.url);
  const [list,image]=await Promise.all([
    fetch(new URL('tiles.txt',root)).then(response=>{if(!response.ok)throw Error('The tileset is missing');return response.text();}),
    new Promise((resolve,reject)=>{const next=new Image();next.onload=()=>resolve(next);next.onerror=()=>reject(Error('The tileset is missing'));next.src=new URL('dungeon.png',root);}),
  ]);
  for(const line of list.split('\n')){const [name,...box]=line.trim().split(/\s+/);if(box.length===4)tiles.set(name,box.map(Number));}
  sheet=image;
}
export const size=name=>{const [,,w,h]=tiles.get(name);return {w,h};};
export function tile(c,name,x,y,{flip=false,crop=null}={}){
  const found=tiles.get(name);if(!found)return;
  let [sx,sy,w,h]=found;
  if(crop){sx+=crop[0];sy+=crop[1];w=crop[2];h=crop[3];}
  if(!flip){c.drawImage(sheet,sx,sy,w,h,Math.round(x),Math.round(y),w,h);return;}
  c.save();c.translate(Math.round(x)+w,Math.round(y));c.scale(-1,1);c.drawImage(sheet,sx,sy,w,h,0,0,w,h);c.restore();
}
/** The sprite's frame for now: running if asked and drawn, else standing. */
export function frame(base,running,time){
  for(const stem of [running?base+'_run_anim_f':'',base+'_idle_anim_f',base+'_anim_f'].filter(Boolean)){
    const found=[0,1,2,3,10].map(i=>stem+i).filter(name=>tiles.has(name));
    if(found.length)return found[Math.floor(time*(running?10:5))%found.length];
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

// ---------- who looks like what ----------
const CLASS_SPRITES={fighter:'knight_m',barbarian:'lizard_m',paladin:'knight_f',cleric:'dwarf_m',rogue:'elf_f',ranger:'elf_m',bard:'elf_m',
  wizard:'wizzard_m',sorcerer:'wizzard_f',warlock:'wizzard_f',druid:'lizard_f',monk:'dwarf_f',artificer:'dwarf_f'};
export function spriteFor(actor){
  if(actor.side==='party')return CLASS_SPRITES[String(actor.classHint??'').split(/[ /]/)[0].toLowerCase()]??'knight_f';
  const name=String(actor.statName??actor.name).toLowerCase(),type=String(actor.creatureType??'');
  const byName=[[/skeleton|shadow/,'skelet'],[/flying sword/,'weapon_knight_sword'],[/animated armor/,'knight_m'],[/mummy/,'big_zombie'],[/vampire/,'wogol'],[/wight|wraith|lich|mage|necro|cult/,'necromancer'],[/mimic/,'chest_mimic_open'],[/goblin/,'goblin'],[/ogre|giant|troll/,'ogre'],
    [/shaman/,'orc_shaman'],[/orc|hobgoblin|bugbear/,'orc_warrior'],[/zombie|ghoul|ghast/,'zombie'],[/ooze|pudding|jelly|cube/,'muddy'],[/imp|quasit/,'imp']].find(([pattern])=>pattern.test(name));
  return byName?.[1]??({undead:'skelet',fiend:'chort',ooze:'swampy',beast:'slug'}[type]??'masked_orc');
}
