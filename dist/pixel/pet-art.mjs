// The pets, drawn here dot by dot, all facing right.
import {guessParts} from '../pixel-art.mjs';
import {PIXEL_ART_CHARS as CHARS} from '../pixel-art-schema.mjs';
const INK={o:'#d9853b',O:'#a85f24',w:'#f4f1ea',k:'#1c1a22',p:'#e58f9a',b:'#8a5a37',B:'#5c3a22',t:'#c99a6a',
  n:'#2c3550',N:'#46557f',y:'#e8bd4a',g:'#b9e86a',G:'#7fae3e',l:'#e9ffc4',u:'#5fb0d8',U:'#3a7ba6',m:'#d58ad8',M:'#9b56a8',
  r:'#c9372f',R:'#8a2222',h:'#f0c27a',c:'#6fd6b0'};

const SPRITES={
  'tavern-cat':[
    '................',
    '.........o...o..',
    '.........ooooo..',
    '.........okoko..',
    '..o......oowoo..',
    '..o......ooooo..',
    '..o...oooooo....',
    '..oo.ooOooOoo...',
    '...ooooOooOoo...',
    '....ooooooooo...',
    '....oo.oo.oo....',
    '....ww.ww.ww....',
  ],
  hound:[
    '.................',
    '..........bbbb...',
    '.........BBbbbb..',
    '.........BBbkbbk.',
    '.........BBbbttt.',
    '..b.......bbttt..',
    '..bb..bbbbbbbb...',
    '...bbbbbbbbbbb...',
    '....bbbbbbbbbb...',
    '....bbttttbbb....',
    '....bb.bb.bb.....',
    '....tt.tt.tt.....',
  ],
  magpie:[
    '..............',
    '........nnn...',
    '.......nnnwn..',
    '.......nnnnnyy',
    '......nNNnnn..',
    '.....nNNNwww..',
    '...nnNNNNwww..',
    '..nnnnNNwwww..',
    'nnnn..nnwww...',
    'nn.....y.y....',
    '.......y.y....',
  ],
  'glow-moth':[
    '...k.......k...',
    '....k.....k....',
    '.ggg.k...k.ggg.',
    'gllgg.kkk.ggllg',
    'gllllgkykgllllg',
    'ggllggkykggllgg',
    '.gggg.kyk.gggg.',
    '..GgGgkykgGgG..',
    '.GggG..k..GggG.',
    '..GG.......GG..',
  ],
  'faerie-dragon':[
    '..mm.............',
    '.mMMm......c.c...',
    'mMuMMm....cccc...',
    'mMMuMMm..ccckcc..',
    '.mMMMMm..ccccccc.',
    '..mmMMMm.cccww...',
    '....mmMccccc.....',
    '.....ccccccc.....',
    '....cccwwwc......',
    '...cc.cc.cc......',
    '..cc.............',
    '.cc..............',
    '..cc.............',
  ],
  'red-wyrmling':[
    '......................',
    '.............h...h....',
    '..............h..h....',
    '.....R........rrrrr...',
    '....RRr.......rrkrrr..',
    '...RRrr.......rrrrrrrr',
    '..RRrrrr.....rrr.wrwr.',
    '.RRrrrrrr....rr.......',
    'RRRRRrrrrr..rrr.......',
    '.....RRrrrrrrrrh......',
    '..r.....rrrrrrhhh.....',
    '.rr....rrrrrrrhhh.....',
    '.rr...rrrrrrrhhh......',
    '..rrrrrrr.rr.rr.......',
    '...rrrr..rrr.rrr......',
  ],
};
/** Dots to a board square: smaller numbers draw the pet bigger. */
export const PET_DOTS={'tavern-cat':24,hound:23,magpie:24,'glow-moth':26,'faerie-dragon':24,'red-wyrmling':23};
/** How far off the floor the fliers hang, in squares. */
export const PET_HOVER={'glow-moth':.55,'faerie-dragon':.2};
/** The flat board draws a hatched pet's 32-dot picture at this many dots to a square. */
export const OWN_DOTS=40;

function paint(rows,ink=mark=>INK[mark]){
  const canvas=document.createElement('canvas'),width=Math.max(...rows.map(row=>row.length))+2;
  canvas.width=width;canvas.height=rows.length+2;
  const c=canvas.getContext('2d'),at=(x,y)=>ink(rows[y]?.[x]);
  // A one-dot dark line round the outside, so a pet reads against any floor.
  c.fillStyle='#171320';
  for(let y=-1;y<=rows.length;y++)for(let x=-1;x<width-1;x++){
    if(!at(x,y)&&(at(x-1,y)||at(x+1,y)||at(x,y-1)||at(x,y+1)))c.fillRect(x+1,y+1,1,1);
  }
  rows.forEach((row,y)=>[...row].forEach((mark,x)=>{const color=mark&&ink(mark);if(color){c.fillStyle=color;c.fillRect(x+1,y+1,1,1);}}));
  return canvas;
}
const cache=new Map(),drawings=new WeakMap();
/** A hatched pet's drawing, edged the same way as the others. */
function paintOwn({pixels,palette}){
  const rows=Array.from({length:32},(_,y)=>[...pixels.slice(y*32,y*32+32)]);
  return paint(rows,mark=>mark==='.'?null:palette[CHARS.indexOf(mark)]);
}
/** A built-in pet as a drawing the editor can start from, standing on its floor line. */
export function petDrawing(kind){
  const rows=SPRITES[kind],wide=Math.max(...rows.map(row=>row.length)),palette=['#171320'];
  const dots=Array(32*32).fill('.'),left=Math.floor((32-wide)/2),top=30-rows.length;
  rows.forEach((row,y)=>[...row].forEach((mark,x)=>{
    if(!INK[mark])return;
    let at=palette.indexOf(INK[mark].toLowerCase());
    if(at<0)at=palette.push(INK[mark].toLowerCase())-1;
    dots[(top+y)*32+left+x]=CHARS[at];
  }));
  // The dark edge is drawn in, so it can be changed like any other dot.
  const edged=dots.map((dot,i)=>dot!=='.'?dot:[i%32?i-1:-1,i%32<31?i+1:-1,i-32,i+32].some(at=>dots[at]&&dots[at]!=='.')?'0':'.').join('');
  return {v:1,palette,pixels:edged,...guessParts(edged)};
}
export function petArt(kind,drawing){
  if(drawing){
    if(!drawings.has(drawing))drawings.set(drawing,paintOwn(drawing));
    return drawings.get(drawing);
  }
  if(!cache.has(kind))cache.set(kind,paint(SPRITES[kind]??SPRITES['tavern-cat']));
  return cache.get(kind);
}
