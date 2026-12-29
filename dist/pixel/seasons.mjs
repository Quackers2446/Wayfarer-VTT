// The season out of doors, by the calendar. It is paint and nothing else: no rule knows what month it is.
export const SEASONS=['winter','spring','summer','autumn'];
export const seasonOf=(date=new Date())=>SEASONS[Math.floor((date.getMonth()+1)%12/3)];
/** This screen's season: the calendar's, unless somebody asked for another to look at. */
export function currentSeason(){
  try{
    const asked=globalThis.localStorage?.getItem('wayfarer-season');
    if(SEASONS.includes(asked))return asked;
  }catch{}
  return seasonOf();
}

const dot=(x,y,n=0)=>{
  let h=Math.imul(x+11,374761393)^Math.imul(y+29,668265263)^Math.imul(n+3,2246822519);
  h=Math.imul(h^h>>>13,1274126177);
  return((h^h>>>16)>>>0)/4294967296;
};

// What the sprites are, for dressing. Anything not named here or among the living takes a cap of snow.
// The apple tree keeps its leaves, so that its fruit still shows against something in the snow.
const EVERGREEN=new Set(['pine','pineclump','appletree']);
const BROADLEAF=new Set(['oak','oakclump','biggreen','willow','blossom','bigpink']);
const PINK=new Set(['blossom','bigpink']);
const ROOFED=new Set(['shack','hidetent','strawhut','domehut','watchtower']);
const LOW=new Set(['bush','tuft','fern','tallgrass','reeds','pickedbush']);
const GATHERED=new Set(['berries','moonberries','herbs','mushrooms']);
const LIVING=/^(deer|rabbit|fox|duck|heron|frog|fish|raccoon|cub|cat|dog|chicken)|flower$|^wheat$|^snow(man|pile)$|^heart$/;
// Where autumn turns each kind of leaf, as a hue.
const TURNED={oak:28,oakclump:18,biggreen:42,willow:49,blossom:8,bigpink:14,bush:12,tuft:44,fern:24,tallgrass:46,pickedbush:12};

function toHsl(r,g,b){
  r/=255;g/=255;b/=255;
  const high=Math.max(r,g,b),low=Math.min(r,g,b),l=(high+low)/2,d=high-low;
  if(!d)return [0,0,l];
  const s=d/(1-Math.abs(2*l-1));
  const h=high===r?((g-b)/d+6)%6:high===g?(b-r)/d+2:(r-g)/d+4;
  return [h*60,s,l];
}
function toRgb(h,s,l){
  const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs(h/60%2-1)),m=l-c/2;
  const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
  return [(r+m)*255,(g+m)*255,(b+m)*255];
}
const leaf=(h,s)=>s>.18&&h>55&&h<170;
// The blossom sheets run from rose to peach, well clear of their trunks in lightness.
const petal=(h,s,l)=>s>.25&&(l>.62||(h>320||h<8)&&l>.35);

/** Paint one sprite's dots, (w × h × rgba), for the season. */
export function dressPixels(data,w,h,name,season){
  if(season==='summer'||LIVING.test(name))return;
  const solid=(x,y)=>y>=0&&data[(y*w+x)*4+3]>127;
  // Read where the edges are before anything is painted over them.
  const rim=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(solid(x,y))rim[y*w+x]=!solid(x,y-1)?2:!solid(x,y-2)?1:0;
  // How close under the edge of a tier each light dot lies, for the pines.
  const under=new Uint8Array(w*h);
  if(season==='winter'&&EVERGREEN.has(name)){
    const light=(x,y)=>solid(x,y)&&toHsl(data[(y*w+x)*4],data[(y*w+x)*4+1],data[(y*w+x)*4+2])[2]>.36;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)under[y*w+x]=!light(x,y-1)||!light(x,y-2)?2:!light(x,y-3)&&dot(x>>1,y,5)<.6?1:0;
  }
  const put=(i,[r,g,b])=>{data[i]=r;data[i+1]=g;data[i+2]=b;};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    if(data[i+3]<128)continue;
    const [hue,s,l]=toHsl(data[i],data[i+1],data[i+2]);
    const green=leaf(hue,s),pink=PINK.has(name)&&petal(hue,s,l),foliage=green||pink;
    if(season==='autumn'){
      if(foliage&&!EVERGREEN.has(name)&&!GATHERED.has(name))
        put(i,toRgb((TURNED[name]??32)+(dot(x>>2,y>>2)-.5)*16,Math.min(1,s*1.25+.1),Math.min(.72,l*(PINK.has(name)?.84:1.08)+.02)));
      continue;
    }
    if(season==='spring'){
      if(green&&!EVERGREEN.has(name))put(i,toRgb(hue-12,s,Math.min(.8,l*1.12)));
      continue;
    }
    // Winter.
    const clump=dot(x>>1,y>>1,7);
    if(foliage&&BROADLEAF.has(name)){
      // Snow heaped on the crown, and bare grey twigs under it.
      const lip=h*.42+(dot(x>>2,0,9)-.5)*h*.22;
      if(y<lip)put(i,y>lip-2||l<.36?[190,206,232]:clump<.22?[222,231,247]:[240,245,253]);
      else if(dot(x>>1,y>>1,11)<.1)put(i,[214,224,242]);
      else put(i,l<.3?[88,76,78]:dot(x,y>>2,13)<.42?[112,96,94]:[150,134,130]);
    }else if(foliage&&EVERGREEN.has(name)){
      // Snow lies along the top of every tier, where something darker or the sky is just above the light green.
      if(l>.36&&(under[y*w+x]||dot(x>>2,y>>1,15)<.2))put(i,under[y*w+x]>1?[236,242,252]:[188,206,230]);
      else put(i,toRgb(hue+30,s*.55,l*.82));
    }else if(foliage&&!GATHERED.has(name))put(i,toRgb(42,s*.42,Math.min(.78,l*1.18+.1)));
    // Snow lies deep on a roof, down as far as the eaves will hold it.
    if((ROOFED.has(name)||name==='boulder'||name==='snowrock')&&y<h*.5&&l>.3&&dot(x>>1,y>>1,5)<.85-y/h)put(i,l>.55?[236,242,252]:[192,208,232]);
    // Low growth is half buried: straw where it shows, and no hard dark line to make a stone of it.
    if(LOW.has(name)){
      if(l<.22)put(i,[140,128,112]);
      else if(y<h*.55&&clump<.62)put(i,[226,234,248]);
    }
    const edge=rim[y*w+x];
    if(edge===2&&!(GATHERED.has(name)&&clump<.45))put(i,[244,248,255]);
    else if(edge===1&&(LOW.has(name)||GATHERED.has(name)?clump<.35:clump<.75))put(i,[206,220,242]);
  }
}

/** Repaint every sprite on a sheet for the season. */
export function dressSprites(context,places,season){
  if(season==='summer')return;
  for(const [name,{x,y,w,h}] of places){
    const image=context.getImageData(x,y,w,h);
    dressPixels(image.data,w,h,name,season);
    context.putImageData(image,x,y);
  }
}
