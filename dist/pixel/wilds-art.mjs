// The pictures of the open country: sprites cut from the Ninja Adventure sheets (CC0, see
// assets/pixel/credits.json), and the few things they lack, painted here dot by dot to match.

const SHEETS=['nature','house','ruins','fauna','boat','falltop','fallmid','fallfoot','flag','plant','leaf'];
let loading,sheets=null;
export const loadWildsArt=()=>loading??=Promise.all(SHEETS.map(name=>new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve([name,image]);
  image.onerror=()=>reject(Error('The wilds art is missing'));
  image.src=new URL('../assets/pixel/wilds'+name+'.png',import.meta.url).href;
}))).then(list=>sheets=Object.fromEntries(list)).catch(error=>{loading=null;throw error;});
export const wildsSheet=name=>sheets?.[name];

/** Sprites cut from a sheet: [sheet, x, y, width, height]. */
const CUT={
  oak:['nature',0,0,32,32],pine:['nature',32,0,32,32],dead:['nature',64,0,32,32],blossom:['nature',224,0,32,32],
  willow:['nature',288,0,32,32],pineclump:['nature',0,32,64,48],oakclump:['nature',64,32,64,48],
  bigpink:['nature',0,288,48,48],biggreen:['nature',48,288,48,48],
  boulder:['nature',256,128,32,32],stump:['nature',32,128,32,32],bush:['nature',16,160,16,16],tuft:['nature',64,160,16,16],
  whiteflower:['nature',96,176,16,16],redflower:['nature',48,176,16,16],sunflower:['nature',0,176,16,16],
  shack:['house',0,0,64,48],hidetent:['house',0,120,48,40],strawhut:['house',48,128,48,32],domehut:['house',464,64,48,64],
  watchtower:['house',256,96,48,80],palisade:['house',160,80,16,16],barrel:['house',256,232,16,24],crate:['house',304,224,16,16],
  netrack:['house',224,168,32,24],drying:['house',224,200,32,24],statue:['house',16,304,32,48],
  ruin:['ruins',224,0,48,80],ruinwall:['ruins',128,0,48,48],roundstone:['ruins',112,80,32,32],
};
const FAUNA=['frog','fishred','fishyellow','fishwhite','raccoon','cub','cat','dog','chickenwhite','chickenbrown'];
FAUNA.forEach((name,row)=>{for(const frame of [0,1])CUT[name+frame]=['fauna',frame*16,row*16,16,16];});

// ---------- painted here ----------
const INK={
  k:'#141b1b',b:'#8a5a34',B:'#5d3a22',t:'#c99a66',T:'#e8c69a',w:'#f4f1ea',W:'#c9d4e0',g:'#6f9a33',G:'#3f6b2b',l:'#a8c63f',
  r:'#c8363c',R:'#8c2030',o:'#ec8a3a',y:'#f2cf55',s:'#8d9a8c',S:'#5d6b64',d:'#b9c4b4',u:'#4a7fd0',U:'#9fd4ff',p:'#8a5aa8',
  P:'#c79be0',n:'#3a2a22',e:'#e86a4a',
};
/** A sprite drawn as rows of letters, '.' being nothing. */
const art=rows=>({width:Math.max(...rows.map(row=>row.length)),height:rows.length,rows});
const PAINTED={
  deer0:art([
    '..........k..k..','..........kt.tk.','..........ktktk.','...........kbk..','..........kbbbk.','..........kbkbbk',
    '..........kbbbTk','...kkkkkkkkbbkk.','..kwbbbbbbbbbk..','..kwbbbbbbbbbk..','...kbbbbbbbbbk..','...kbbTTTTbbk...',
    '...kbkkkkkbkbk..','...kbk...kbkbk..','...kBk...kBkBk..','...kk....kk.kk..']),
  deer1:art([
    '................','................','..........k..k..','..........kt.tk.','..........ktktk.','...........kbk..',
    '..........kbbk..','...kkkkkkkkbbbk.','..kwbbbbbbbbbbk.','..kwbbbbbbbbkbbk','...kbbbbbbbbkbTk','...kbbTTTTbbkkk.',
    '...kbkkkkkbkbk..','...kbk...kbkbk..','...kBk...kBkBk..','...kk....kk.kk..']),
  rabbit0:art(['........kk..','.......kTk..','......kTk...','......ktkk..','...kkkttttk.','..ktttttkttk','.wwtttttttk.','.wwtTTTttk..','..ktk..ktk..','..kkk..kkk..']),
  rabbit1:art(['.......kk...','......kTkk..','......kTTk..','...kkkttttk.','..ktttttkttk','.wwtttttttk.','wwttTTTttk..','.ktkk.kktk..','kk......kk..','............']),
  fox0:art([
    '...........k.k..','..........kokok.','..........kooook','.ww.......kokook','wwok......koowwk','wooookkkkkkoowk.',
    '.oooooooooooook.','..kkooooooooook.','....koowwwwook..','....kBk...kBkBk.','....kk....kk.kk.']),
  fox1:art([
    '...........k.k..','..........kokok.','..ww......kooook','.wwok.....kokook','.wooo.....koowwk','..ooookkkkkoowk.',
    '..kooooooooooook','....ooooooooook.','....koowwwwook..','....kBkk..kkBk..','...kk.......kk..']),
  duck0:art(['.......kkk..','......kGGGk.','......kGkGoo','......kGGk..','..kk..kwwk..','.kbbkkkbbk..','.kbbttttbbk.','..ktttttttk.','...kkkkkkk..']),
  duck1:art(['............','.......kkk..','......kGGGk.','......kGkGoo','..kk..kGGk..','.kbbkkkwwk..','.kbbttttbbk.','..ktttttttk.','...kkkkkkk..']),
  // Ripe wheat, to stand in the city's fields.
  wheat:art([
    '...y....y...','..yTy..yTy..','...y....y.y.','..yTy..yTyTy','...y.y..y.y.','...yTyT.y..t','..t.y.y.t..t',
    '..t..t..t.t.','...t.t.t..t.','...t.t.t.t..','....ttt.t...','....tt.tt...']),
  heron0:art([
    '.....kkk......','....kWWWk.....','yyyykWkWk.....','....kWWkk.....','.....kWk......','.....kWk......','....kWk.......',
    '....kWWkkkk...','....kWWWWWWkk.','....kWSSSSSSSk','.....kWSSSSkk.','......kkkkk...','.......y.y....','.......y.y....',
    '.......y.y....','......yy.yy...']),
  heron1:art([
    '..............','.....kkk......','....kWWWk.....','yyyykWkWk.....','....kWWkk.....','.....kWk......','....kWk.......',
    '....kWWkkkk...','....kWWWWWWkk.','....kWSSSSSSSk','.....kWSSSSkk.','......kkkkk...','.......y.y....','.......y..y...',
    '.......y......','......yy......']),
  fern:art(['......g.........','..g...g.....g...','...g..gg...g....','.gg.g.lg..gg.g..','..ggggGgggg.gg..','g..ggGGGggggg..g',
    '.gg.gGGGGgg..gg.','..gggGGGGGGggg..','....gGGGGGgg....','......GGGG......']),
  tallgrass:art(['..l.......l.....','..l..l....g..l..','.lg..g.l..gl.g..','.lg.lg.g.lgg.g..','llg.lg.g.lg.lg.l','.gGllGlglGglGg.g',
    '.gGglGggGGggGggg','ggGgGGgGGGgGGgGg','.GGGGGGGGGGGGGG.','..GGGGGGGGGGGG..']),
  reeds:art(['....n.......','....n....n..','.g..n..g.n..','.g..g..g.g..','.g..g..g.g.g','..g.g.g..g.g','..g.gg..g..g',
    '.g.gg.g.g.g.','..gGg.GgGgg.','..GGGGGGGGG.']),
  mushrooms:art(['................','................','......kkkk......','....kkrrrrkk....','...krrwrrrwrk...','..krrrrrwrrrrk..',
    '..kkkkTTTTkkkk..','.....kTTTTk.....','..kkkkTTTTk.....','.keewekTTk......','keeeeeekTkkk....','.kkTTkkkkeekk...',
    '...kTk..kTTk....','....k....kk.....']),
  // Coiled straw on a short stand, with its own bees about it.
  beehive:art(['.......y......','..y...........','.....kkkk.....','...kkyyyykk...','..kyooooooyk..','..kkkkkkkkkk..','.kyyyyyyyyyyk.','.kooooooooook.',
    '.kkkkkkkkkkkk.','.kyyyknnkyyyk.','.koooknnkoook.','..kkkkkkkkkk.y','...kB....Bk...','...kk....kk...']),
  snowpile:art(['......kkkk......','....kkwwwwkk....','...kwwwwwwwwk...','..kwwwwwwwwWWk..','.kwwwwwwwWWWWWk.','kwwwWwwwwwWWWWWk',
    'kWWWWWWWWWWWWWWk','.kkkkkkkkkkkkkk.']),
  snowman:art(['.....kkkk.....','.....knnk.....','...kknnnnkk...','....kwwwwk....','...kwkwwkwk...','...kwwooowk...','....kwwwwk....',
    '...krrrrrrk...','kk.kwwwrwwk.kk','.kkwwwwrwwwkk.','..kwwkwrwwwk..','..kwwwwwwwWk..','.kwwwwwwwwWWk.','.kwwwkwwwwWWk.','kwwwwwwwwwWWWk',
    'kwwwkwwwwwWWWk','kWWWWWWWWWWWWk','.kkkkkkkkkkkk.']),
  heart:art(['.kk...kk.','keek.keek','keeeeeeek','keweeeeek','.keeeeek.','..keeek..','...kek...','....k....']),
  herbs:art(['....w......w....','...wyw....wyw...','....w..P...w....','..l.g.PyP..g.l..','...lg..P..lg.l..','.l..gl.g..g.l...',
    '..llgl.gl.glll..','...gGlgGlgGlg...','....GGGGGGGG....','.....GGGGGG.....']),
  signpost:art(['.....kk.........','kkkkkTTkkkkkkk..','ktttttttttttttk.','ktBtBBtBtBtttk..','kkkkkbbkkkkkkk..','..kkkbbkkkkkkk..',
    '.ktttttttttttk..','ktttBtBBtBtBtk..','.kkkkbbkkkkkkk..','.....bb.........','.....bb.........','.....bb.........',
    '.....BB.........','....gBBg........','..ggGGGGgg......']),
  well:art(['.....kkkkkk.....','...kkrrrrrrkk...','..krrrRrrRrrrk..','.krRrrrrrrrrRrk.','.kkkkkkkkkkkkkk.','...kb...k..bk...',
    '...kb...k..bk...','...kb..ktk.bk...','...kb..kbk.bk...','..kkkkkkkkkkkk..','.kdsdsdsdsdsdsk.','.ksSssSssSssSsk.',
    '.kssdssdssdssdk.','.kSssSssSssSssk.','..kkkkkkkkkkkk..']),
  lantern:art(['...kkk....','...k.k....','..kkkkk...','.kyyyyyk..','.kywyyyk..','.kyyyyyk..','..kkkkk...','...kBk....',
    '....B.....','....B.....','....B.....','....B.....','....B.....','...BBB....','..GGGGG...']),
  cauldron:art(['..w.....w.....','....w..w......','...w..........','..kkkkkkkkkk..','.kSggglgggggSk','..kSSSSSSSSk..',
    '.kSSsSSSSSSSk.','.kSsSSSSSSSSk.','.kSSSSSSSSSSk.','..kSSSSSSSSk..','...kkkkkkkk...','..kk......kk..']),
  menhir:art(['.....kkk....','...kkddsk...','..kddssssk..','..kdsssssk..','..kdssSssk..','.kddsSUSsSk.','.kdsssSsssSk',
    '.kdssUSUssSk','.kdsssSsssSk','.kdssssssSSk','kdsssssssSSk','kdssssssSSSk','kdsssssSSSSk','kssssssSSSSk','.gGGGGGGGGg.']),
  cairn:art(['......kk......','.....kdsk.....','....kkssk.....','....kdssSk....','...kkkkkkkk...','...kddsssSk...',
    '..kkkkkkkkkk..','..kddssssSSk..','.kkkkkkkkkkkk.','.kddsssSsssSk.','kkkkkkkkkkkkkk','kddssSssssSSSk','.kkkkkkkkkkkk.']),
  bones:art(['................','....kkk.........','...kwwwk........','...kwkwk..ww....','...kwwwk.w......','....kWk.w..ww...',
    '.ww...ww..w.....','..wwwww..ww.w...','..ww.wwww...ww..','.ww....ww.......']),
  log:art(['................','.kkkkkkkkkkkkk..','kTTkbbbbbbbbbbk.','kTtTkbBbbbbBbbk.','kTtTkbbbbBbbbbk.','kTTkBBBBBBBBBBk.','.kkkkkkkkkkkkk..']),
  snowrock:art(['.....kkkkk......','...kkwwwwwkk....','..kwwwwwwwwwk...','..kwwWwwwwWWk...','.kWWsWWwsWWWWk..','.kdsssSsssSsSk..',
    'kdsssSsssssSSSk.','kdssssssSssSSSk.','kssSssssssSSSSk.','.kkkkkkkkkkkkk..']),
  whitestone:art(['....kkkk....','..kkwwwwk...','.kwwwwwWWk..','.kwwwwWWWk..','kwwwWWWWWWk.','kwWWWWWWWSk.','.kkkkkkkkk..']),
  rubble:art(['................','.......kkk......','..kk..kddsk.....','.kdsk.ksssSk....','kdssSkkkkkkk.kk.','kkkkk.kdssk.kdsk',
    '.gGg.kdsssSkkSSk','..kkkkkkkkkkkkk.']),
  cave:art(['...............kkkkkkkkkk...............','..........kkkksssssssssssSkkkk..........','.......kkksdddsssssSsssssssSSSkkk.......',
    '.....kksddssssSSssssssssSSsssSSSSkk.....','....ksdssssssssssSsssssssssssssSSSSk....','...ksdsssSsssskkkkkkkkkkksssSsssSSSSk...',
    '..ksdssssssskknnnnnnnnnnnkkssssssSSSSk..','..kddsssSsskknnnnnnnnnnnnnkkssSssssSSk..','.ksdssssssknnnnkkkkkkkkknnnnksssssSSSSk.',
    '.kdsssSssknnnkkkkkkkkkkkkknnnksssSSsSSk.','ksdssssssknnkkkkkkkkkkkkkkknnkssssssSSSk','kddssSssknnkkkkkkkkkkkkkkkkknnksSsssSSSk',
    'kdsssssskkkkkkkkkkkkkkkkkkkkkkksssssSSSk','kdsSssssknkkkkkkkkkkkkkkkkkkknkssSssSSSk','kssssssSkkkkkkkkkkkkkkkkkkkkkkkSssssSSSk',
    'gGgGGgGgGnnnnnnnnnnnnnnnnnnnnnGgGGgGGgGg']),
};
// Berry bushes are the sheet's own bush with fruit on it.
const FRUIT={berries:['r','R'],moonberries:['U','u']};

export const spriteSize=name=>{
  // An apple tree is the oak with fruit on it.
  if(name==='appletree')return [32,32];
  if(CUT[name])return [CUT[name][3],CUT[name][4]];
  if(FRUIT[name]||name==='pickedbush')return [16,16];
  return [PAINTED[name].width,PAINTED[name].height];
};
/** Draw one sprite with its top left at (x,y). */
export function drawSprite(c,name,x,y){
  if(name==='appletree'){
    drawSprite(c,'oak',x,y);
    for(const [ax,ay] of [[9,8],[18,5],[22,11],[13,13],[7,16],[19,17],[24,18],[12,20]]){
      c.fillStyle=INK.r;c.fillRect(x+ax,y+ay,3,3);c.fillStyle=INK.R;c.fillRect(x+ax+2,y+ay+2,1,1);
      c.fillStyle=INK.w;c.fillRect(x+ax,y+ay,1,1);
    }
    return;
  }
  if(CUT[name]){
    const [sheet,sx,sy,w,h]=CUT[name];
    c.drawImage(sheets[sheet],sx,sy,w,h,x,y,w,h);return;
  }
  if(FRUIT[name]||name==='pickedbush'){
    drawSprite(c,'bush',x,y);
    if(!FRUIT[name])return;
    const [body,shade]=FRUIT[name];
    for(const [bx,by] of [[4,6],[9,5],[12,8],[6,10],[10,11],[3,10],[8,8]]){
      c.fillStyle=body;c.fillRect(x+bx,y+by,2,2);c.fillStyle=shade;c.fillRect(x+bx+1,y+by+1,1,1);
      c.fillStyle='#ffffff';c.fillRect(x+bx,y+by,1,1);
    }
    return;
  }
  PAINTED[name].rows.forEach((line,row)=>{for(let i=0;i<line.length;i++)if(INK[line[i]]){c.fillStyle=INK[line[i]];c.fillRect(x+i,y+row,1,1);}});
}
export const spriteNames=()=>[...Object.keys(CUT),...Object.keys(PAINTED),...Object.keys(FRUIT),'pickedbush','appletree'];

/** Every sprite on one canvas, so a patch of country is drawn in one go. */
export function atlas(){
  const size=1024,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const c=canvas.getContext('2d');c.imageSmoothingEnabled=false;
  const places=new Map();
  let x=1,y=1,shelf=0;
  for(const name of spriteNames().sort((a,b)=>spriteSize(b)[1]-spriteSize(a)[1])){
    const [w,h]=spriteSize(name);
    if(x+w+1>size){x=1;y+=shelf+2;shelf=0;}
    drawSprite(c,name,x,y);
    places.set(name,{x,y,w,h,uv:[x/size,1-(y+h)/size,(x+w)/size,1-y/size]});
    x+=w+2;shelf=Math.max(shelf,h);
  }
  return {canvas,places};
}
