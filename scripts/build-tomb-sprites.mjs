// Moving pixel sprites for the creatures of the tomb: assets/pixel/tombmonsters.png.
// Some are Dungeon Crawl tiles (CC0, kept in scripts/tomb-tiles/), recoloured and set moving; the rest are
// drawn here shape by shape. A few sprites the board already had still are set moving too.
// Needs ImageMagick. Run after changing anything here: node scripts/build-tomb-sprites.mjs
// It writes the sheet, dist/pixel/moving-art.mjs and the sheet's hash in assets/pixel/credits.json.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const assets=path.join(root,'dist/assets/pixel'),temp=mkdtempSync(path.join(tmpdir(),'tomb-'));
const magick=(...args)=>execFileSync('magick',args,{maxBuffer:64e6});
const FRAMES=8,TAU=Math.PI*2;
const hex=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
const wave=(p,amp=1,lag=0)=>Math.round(Math.sin(p-lag)*amp);

// ---------- pictures ----------
const blank=(w,h=w)=>({w,h,data:Buffer.alloc(w*h*4)});
const inside=(img,x,y)=>x>=0&&y>=0&&x<img.w&&y<img.h;
const get=(img,x,y)=>inside(img,x,y)?img.data.subarray((y*img.w+x)*4,(y*img.w+x)*4+4):null;
const solid=(img,x,y)=>Boolean(get(img,x,y)?.[3]);
function put(img,x,y,color,alpha=255){
  x=Math.round(x);y=Math.round(y);
  if(!inside(img,x,y))return;
  img.data.set([...(typeof color==='string'?hex(color):color.slice(0,3)),alpha],(y*img.w+x)*4);
}
function readTile(name){
  const file=path.join(root,'scripts/tomb-tiles',name+'.png');
  return {w:32,h:32,data:Buffer.from(magick(file,'-depth','8','rgba:-'))};
}
const sheetNames=(await import(pathToFileURL(path.join(root,'dist/pixel/monster-tiles.mjs')).href));
/** A still sprite already packed for the board, to set moving. */
function packed(sheet,index,columns){
  const file=path.join(assets,sheet);
  return {w:32,h:32,data:Buffer.from(magick(file,'-crop',`32x32+${index%columns*32}+${Math.floor(index/columns)*32}`,'+repage','-depth','8','rgba:-'))};
}
const fromCrawl=name=>packed('crawl.png',sheetNames.SHEET.indexOf(name),sheetNames.COLUMNS);
const fromDelve=name=>{
  const row=sheetNames.DELVE_SHEET.findIndex(([entry])=>entry===name)*2,file=path.join(assets,'delvemonsters.png');
  return {w:32,h:32,data:Buffer.from(magick(file,'-crop',`32x32+0+${row*32}`,'+repage','-depth','8','rgba:-'))};
};

/** The painted drop shadow is black with no colour beside it; the outline always has some. The board casts its own. */
function unshadow(img){
  const out={...img,data:Buffer.from(img.data)};
  const black=(x,y)=>{const d=get(img,x,y);return d&&d[3]&&d[0]+d[1]+d[2]<24;};
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++){
    if(!solid(img,x,y)){continue;}
    if(get(img,x,y)[3]<200){out.data[(y*img.w+x)*4+3]=0;continue;}
    if(!black(x,y))continue;
    let coloured=false;
    for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++)if(solid(img,x+dx,y+dy)&&!black(x+dx,y+dy))coloured=true;
    if(!coloured)out.data[(y*img.w+x)*4+3]=0;
  }
  return out;
}

// ---------- recolouring ----------
const light=([r,g,b])=>(r*.3+g*.59+b*.11)/255;
function hsl([r,g,b]){
  r/=255;g/=255;b/=255;
  const max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2,d=max-min;
  if(!d)return [0,0,l];
  const h=(max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4)*60;
  return [h,d/(1-Math.abs(2*l-1)),l];
}
/** Paint with a ramp of colours, darkest first, by how light each dot is. Ink stays ink. */
const ramp=colors=>(color)=>{
  const value=light(color);
  if(value<.06)return color;
  return hex(colors[Math.min(colors.length-1,Math.floor(Math.pow(value,.85)*colors.length))]);
};
/** Repaint only the dots `pick` likes, told as hue, saturation and lightness. */
const where=(pick,paint)=>(color,x,y)=>pick(...hsl(color),x,y)?paint(color,x,y):color;
function recolor(img,...paints){
  const out={...img,data:Buffer.from(img.data)};
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++){
    if(!solid(img,x,y))continue;
    let color=[...get(img,x,y).subarray(0,3)];
    for(const paint of paints)color=paint(color,x,y);
    out.data.set(color,(y*img.w+x)*4);
  }
  return out;
}

// ---------- ways of moving ----------
// Each takes the frame so far and how far round the loop it is, and gives the next.
const moved=(img,from)=>{
  const out=blank(img.w,img.h);
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++){
    const [sx,sy]=from(x,y),d=get(img,sx,sy);
    if(d&&d[3])out.data.set(d,(y*img.w+x)*4);
  }
  return out;
};
/** Head and shoulders sink a dot and rise again. */
const breathe=(waist,lag=0)=>(img,p)=>{
  const down=Math.sin(p-lag)<-.3?1:0;
  return moved(img,(x,y)=>[x,y<=waist?y-down:y]);
};
/** Lifts off the floor and settles. */
const float=(amp=1)=>(img,p)=>{const up=Math.round((1+Math.sin(p))*amp);return moved(img,(x,y)=>[x,y+up]);};
/** Whatever is further than `span` from the middle beats up and down, more the further out. */
const flap=(middle,span,amp=2,below=99)=>(img,p)=>moved(img,(x,y)=>{
  const far=Math.abs(x-middle)-span;
  if(far<=0||y>below)return [x,y];
  return [x,y+Math.round(Math.sin(p)*amp*Math.min(1,far/6))];
});
/** A band of rows slides side to side: tails, coils, hems. */
const sway=(top,bottom,amp=1,twist=.35)=>(img,p)=>moved(img,(x,y)=>[y<top||y>bottom?x:x-Math.round(Math.sin(p+y*twist)*amp),y]);
/** Colours that pulse: eyes, gems, flames. */
const glow=(pick,bright,lag=0)=>(img,p)=>Math.sin(p-lag)>.3?recolor(img,where(pick,()=>hex(bright))):img;
const shimmer=()=>(img,p)=>{
  const out={...img,data:Buffer.from(img.data)};
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++){
    const i=(y*img.w+x)*4+3;
    if(out.data[i])out.data[i]=Math.round(150+65*Math.sin(p+y*.5));
  }
  return out;
};

// ---------- drawing from scratch ----------
const INK=hex('#140f1c');
/** Fill the dots `test` likes, lit from the top left, with an ink edge round them. */
function part(img,test,[dark,mid,pale],{edge=true}={}){
  const mask=(x,y)=>test(x+.5,y+.5);
  const found=[];
  for(let y=0;y<img.h;y++)for(let x=0;x<img.w;x++)if(mask(x,y))found.push([x,y]);
  if(edge)for(const [x,y] of found)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(!mask(x+dx,y+dy))put(img,x+dx,y+dy,INK);
  for(const [x,y] of found){
    const lit=!mask(x-1,y-2)||!mask(x-2,y-1),shade=!mask(x+1,y+2)||!mask(x+2,y+1);
    put(img,x,y,shade?dark:lit?pale:mid);
  }
}
const oval=(img,cx,cy,rx,ry,colors,options)=>part(img,(x,y)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1,colors,options);
const poly=(img,points,colors,options)=>part(img,(x,y)=>{
  let within=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,ay]=points[i],[bx,by]=points[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)within=!within;
  }
  return within;
},colors,options);
/** A limb, tail or neck: a run of [x, y, thickness] joints. */
const limb=(img,joints,colors,options)=>part(img,(x,y)=>joints.slice(1).some(([bx,by,br],i)=>{
  const [ax,ay,ar]=joints[i],dx=bx-ax,dy=by-ay;
  const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
  return (x-ax-dx*t)**2+(y-ay-dy*t)**2<=(ar+(br-ar)*t)**2;
}),colors,options);
const dots=(img,color,...list)=>list.forEach(([x,y])=>put(img,x,y,color));
function line(img,[ax,ay],[bx,by],color){
  const steps=Math.max(Math.abs(bx-ax),Math.abs(by-ay),1);
  for(let i=0;i<=steps;i++)put(img,ax+(bx-ax)*i/steps,ay+(by-ay)*i/steps,color);
}
/** An eye: white or coloured ball with a pupil, shut when `shut`. */
function eye(img,x,y,r,iris,{shut=false,look=0,lid='#3a2a3a'}={}){
  if(shut){oval(img,x,y,r,r,[lid,lid,lid]);line(img,[x-r+1,y],[x+r-1,y],INK);return;}
  oval(img,x,y,r,r,['#c9bfa8','#f2ead2','#ffffff']);
  const inner=Math.max(1,r*.6);
  oval(img,x+look,y,inner,inner,[iris,iris,iris],{edge:false});
  if(r>2){line(img,[x+look,y-Math.round(inner*.6)],[x+look,y+Math.round(inner*.6)],INK);put(img,x+look-1,y-Math.round(inner*.6),'#ffffff');}
  else put(img,x+look,y,INK);
}

// The great lizard, living and dead. Faces right.
function theropod(img,p,{hide,belly,claw,eyeColor,crest,rot}){
  const breath=wave(p,1),jaw=Math.max(0,wave(p,2,1.2)),tail=Math.sin(p)*2.5;
  const far=hide.map((color,i)=>hide[Math.max(0,i-1)]);
  // Far leg and arm first.
  limb(img,[[18,30,4],[23,37,2.6],[20,44,1.8]],far);
  limb(img,[[20,45,1.2],[25,45,1]],far);
  limb(img,[[19,29,6],[10,27+tail*.4,4],[2,21+tail,1.2]],hide);
  if(crest)for(const [i,[x,y]] of [[3,20],[7,23],[11,24],[15,23],[19,21],[23,19],[27,15],[31,10]].entries()){
    const flick=wave(p,1,i*.7),shift=i<3?Math.round(tail*(1-i*.3)):i<6?0:breath;
    poly(img,[[x-2,y+4+shift],[x-4+flick,y-5+shift],[x+1,y-1+shift],[x+2,y+4+shift]],crest[i%crest.length]);
  }
  oval(img,21,28+breath*.5,10,8,hide);
  // Neck and head.
  limb(img,[[26,26+breath,6],[33,17+breath,4.5]],hide);
  const hy=15+breath;
  poly(img,[[31,hy-5],[39,hy-6],[47,hy-2],[47,hy+1],[36,hy+2],[31,hy+2]],hide);
  poly(img,[[33,hy+2],[45,hy+2+jaw],[44,hy+4+jaw],[35,hy+6],[32,hy+4]],hide);
  if(jaw){
    poly(img,[[35,hy+2],[45,hy+2],[44,hy+1+jaw],[36,hy+2+jaw*.6]],['#5a1420','#8a2030','#b83848'],{edge:false});
  }
  for(let x=37;x<46;x+=2){put(img,x,hy+2,'#fdf6de');if(jaw>1)put(img,x-1,hy+1+jaw,'#fdf6de');}
  put(img,45,hy-2,INK);
  oval(img,36,hy-3,2,1.6,[eyeColor,eyeColor,eyeColor]);put(img,37,hy-3,INK);
  line(img,[33,hy-6],[39,hy-5],INK);
  // Belly scales, then the near leg and little arm.
  for(let i=0;i<5;i++)line(img,[24+i,32+breath-i*.4],[27+i,29+breath-i],belly);
  limb(img,[[25,30,4.6],[31,37,3],[28,44,2]],hide);
  limb(img,[[28,45,1.6],[35,45,1.2]],hide);
  dots(img,claw,[36,45],[34,46],[25,46],[27,46]);
  const reach=wave(p,1,2);
  limb(img,[[29,26+breath,2],[33,30+breath,1.4],[36,29+breath+reach,1]],hide);
  dots(img,claw,[37,29+breath+reach],[36,31+breath+reach]);
  if(crest){
    for(const [i,[x,y]] of [[30,23],[32,26],[13,29]].entries()){
      const flick=wave(p,1,i+2);
      poly(img,[[x,y+breath-2],[x-5+flick,y+breath+3],[x-1,y+breath+1],[x-2+flick,y+breath+6],[x+2,y+breath+1]],crest[(i+1)%crest.length]);
    }
    poly(img,[[31,hy-4],[24,hy-11+wave(p,1)],[33,hy-7]],crest[0]);
    poly(img,[[34,hy-5],[30,hy-13+wave(p,1,1)],[37,hy-6]],crest[1]);
  }
  for(const [x,y,w] of rot??[]){
    oval(img,x,y+breath*.5,w,2.4,['#2a1a20','#4a2a2e','#6a3a3a'],{edge:false});
    for(let i=-w+1;i<w;i+=2)line(img,[x+i,y-1+breath*.5],[x+i,y+1+breath*.5],'#d8d0b0');
  }
}

/** Where each of `count` small fliers is now, each going round its own loop. */
const swarm=(count,p)=>Array.from({length:count},(_,i)=>{
  const turn=(i*2.399)%TAU,reach=4+(i*5)%11;
  return [16+Math.cos(turn)*reach+Math.cos(p+turn*2)*2.2,15+Math.sin(turn*1.7)*reach*.7+Math.sin(p*(i%2?1:2)+turn)*2.2,i];
}).sort((a,b)=>a[1]-b[1]);

const BRASS=['#6b4a22','#a8792f','#e0b552'],COPPER=['#5e2f20','#98512e','#d08250'],STONE=['#43404d','#6f6b78','#a29da8'];
// Creatures drawn here: [cell, draw]. `i` is the frame, `p` how far round the loop.
const DRAWN={
  king_of_feathers:[48,(img,i,p)=>theropod(img,p,{hide:['#17514a','#22806a','#3fae7c'],belly:'#e3d27a',claw:'#f4ecd2',eyeColor:'#ffcf2e',
    crest:[['#8f1630','#d22b3c','#ff6a4d'],['#b25a10','#ef8f1d','#ffd23f'],['#1d4f9c','#2f7fd6','#62c4f0']]})],
  tyrannosaurus_zombie:[48,(img,i,p)=>theropod(img,p,{hide:['#3c4436','#5d6650','#848a68'],belly:'#9a9678',claw:'#c8c0a0',eyeColor:'#d8f6c0',
    rot:[[18,27,4],[9,27,2]]})],
  beholder:[48,(img,i,p)=>{
    const bob=wave(p,1),skin=['#4a2150','#73346e','#a45590'];
    // Eyestalks behind, each waving in its own time.
    for(const [k,[bx,by,tx,ty]] of [[14,18,3,12],[17,14,9,4],[22,12,18,2],[27,12,31,2],[32,14,40,5],[35,19,45,13],[12,24,2,24],[37,25,46,25]].entries()){
      const x=tx+wave(p,2,k*.9),y=ty+bob+wave(p,1,k*1.7);
      limb(img,[[bx,by+bob,2.6],[(bx+x)/2+wave(p,1,k),(by+y)/2+bob-2,1.6],[x,y,1.4]],skin);
      eye(img,x,y,2.6,'#d9861f',{shut:(i+k*3)%FRAMES===0});
    }
    oval(img,24,28+bob,15,14,skin);
    for(const [x,y] of [[14,24],[34,30],[17,37],[32,39],[13,32]])dots(img,'#4a2150',[x,y+bob],[x+1,y+bob]);
    const shut=i===6;
    eye(img,25,24+bob,7,'#3aa04a',{shut,look:wave(p,2),lid:'#73346e'});
    line(img,[17,16+bob],[33,16+bob],INK);
    const gape=i>3?4:3;
    oval(img,25,36+bob,8,gape,['#3a0c18','#5c1424','#7c2030']);
    for(let x=19;x<=31;x+=3){poly(img,[[x-1,36+bob-gape],[x+1,36+bob-gape],[x,36+bob-gape+3]],['#e8dfc0','#fbf5dc','#ffffff'],{edge:false});put(img,x+1,36+bob+gape-1,'#fbf5dc');}
  }],
  atropal:[48,(img,i,p)=>{
    const bob=wave(p,1.5),skin=['#77687a','#a898a4','#d3c6c8'],dim=['#544a5c','#77687a','#9a8a9a'];
    // Motes of spent life, rising.
    for(let k=0;k<12;k++){
      const rise=(i/FRAMES+k*.17)%1,x=4+(k*11)%40+wave(p,1,k),y=45-rise*42;
      put(img,x,y,k%3?'#4a2a6a':'#8a52c8');if(k%4===0)put(img,x,y+1,'#2c1840');
    }
    limb(img,[[24,33+bob,1.8],[31,37+bob,1.6],[34+wave(p,3,1),43,1.4],[29+wave(p,4,2),46,1]],['#6a3448','#8a4a5c','#b06a74']);
    limb(img,[[28,28+bob,3],[34,32+bob,2],[36,28+bob+wave(p,1,1),1.3]],dim);
    limb(img,[[20,35+bob,3.4],[13,39+bob,2.4],[17,43+bob+wave(p,1,2),1.6]],dim);
    oval(img,23,30+bob,8,9,skin);
    limb(img,[[26,36+bob,3.4],[32,39+bob,2.4],[28,44+bob-wave(p,1),1.6]],skin);
    limb(img,[[18,28+bob,3],[11,31+bob,2],[12,26+bob+wave(p,1,3),1.3]],skin);
    for(let k=0;k<3;k++)line(img,[20,28+k*3+bob],[27,28+k*3+bob],'#77687a');
    oval(img,26,14+bob,13,12,skin);
    line(img,[20,5+bob],[24,9+bob],'#77687a');line(img,[24,9+bob],[22,12+bob],'#77687a');line(img,[31,4+bob],[30,8+bob],'#77687a');
    const lit=i>1&&i<6?'#f4ffd8':'#9ed06a';
    for(const x of [22,32]){oval(img,x,17+bob,3,2.6,['#0c0812','#0c0812','#1c1024']);dots(img,lit,[x,17+bob],[x+1,17+bob]);}
    oval(img,28,23+bob,3,i>3?2:1.3,['#1c0c18','#2c1424','#3c1c30']);
  }],
  aboleth:[48,(img,i,p)=>{
    const bob=wave(p,1),skin=['#1d3f3c','#2f6458','#4f9274'],fin=['#2a2a50','#44447c','#6a68ac'];
    for(const [k,[x,y,reach]] of [[30,32,1],[35,31,0],[20,34,2]].entries()){
      const w=wave(p,3,k*1.6);
      limb(img,[[x,y+bob,2.4],[x+w,39+reach,1.6],[x-w+3,45,.9]],['#4a2c40','#754a5c','#a57078']);
    }
    poly(img,[[11,24+bob],[1,14+bob+wave(p,2)],[5,26+bob],[1,37+bob+wave(p,2,1)],[11,31+bob]],fin);
    poly(img,[[17,18+bob],[24,8+bob+wave(p,1,1)],[31,17+bob]],fin);
    oval(img,26,27+bob,18,10,skin);
    oval(img,37,27+bob,10,9,skin);
    for(let k=0;k<6;k++)line(img,[13+k*3,32+bob+(k%2)],[14+k*3,34+bob],'#8ab890');
    // Its three eyes, one above another.
    for(const [k,y] of [20,25,30].entries()){
      oval(img,40,y+bob,3,2.2,['#8a1020','#d02030','#ff5848']);
      if((i+k*2)%FRAMES<2)put(img,40,y+bob,'#ffe8b0');else put(img,41,y+bob,INK);
    }
    line(img,[41,33+bob],[46,32+bob],INK);
    const lash=wave(p,3);
    limb(img,[[42,34+bob,1.8],[45,40+lash,1.2],[41,44,.8]],['#4a2c40','#754a5c','#a57078']);
    for(const [k,[x,y]] of [[9,40],[44,10],[4,7]].entries()){const up=((i+k*3)%FRAMES);oval(img,x,y-up,1.4,1.4,['#3a7a9a','#6ab4d0','#c0ecf8'],{edge:false});}
  }],
  bone_devil:[48,(img,i,p)=>{
    const bone=['#8a7a5a','#c2b28a','#efe4bc'],shade=['#6a5a42','#8a7a5a','#c2b28a'],bob=wave(p,1),sting=wave(p,3);
    // The tail arches over its head.
    limb(img,[[18,32,3],[7,28,2.6],[5,16+bob,2.2],[11,6+bob,1.8],[22,4+bob+sting*.3,1.8],[28,7+bob+sting,2.2]],bone);
    for(const [x,y] of [[7,27],[5,19],[7,11],[14,5],[21,4]])line(img,[x-2,y+bob],[x+2,y+bob],INK);
    poly(img,[[27,7+bob+sting],[33,11+bob+sting],[28,11+bob+sting]],['#5a1a20','#96282c','#d04838']);
    for(const side of [-1,1])poly(img,[[24+side*4,20+bob],[24+side*17,11+bob+wave(p,2)],[24+side*13,19+bob],[24+side*16,24+bob],[24+side*6,26+bob]],['#3a1c28','#5e2c38','#84404a']);
    for(const side of [-1,1]){limb(img,[[24+side*3,32,2.2],[24+side*8,37,1.6],[24+side*5,45,1.2]],shade);limb(img,[[24+side*5,45,1.2],[24+side*10,46,1]],shade);}
    limb(img,[[24,22+bob,2.4],[24,33,2]],bone);
    for(let k=0;k<4;k++){const y=21+k*3+bob,w=7-k;line(img,[24-w,y+1],[24,y-1],'#efe4bc');line(img,[24,y-1],[24+w,y+1],'#c2b28a');line(img,[24-w,y+2],[24,y],INK);line(img,[24,y],[24+w,y+2],INK);}
    for(const side of [-1,1]){
      const reach=wave(p,2,side);
      limb(img,[[24+side*5,21+bob,1.8],[24+side*12,28+bob,1.4],[24+side*13,35+reach,1.1]],bone);
      dots(img,'#efe4bc',[24+side*12,37+reach],[24+side*14,37+reach],[24+side*15,36+reach]);
    }
    for(const side of [-1,1])poly(img,[[24+side*3,11+bob],[24+side*10,5+bob],[24+side*6,14+bob]],shade);
    poly(img,[[19,10+bob],[29,10+bob],[29,16+bob],[26,20+bob],[22,20+bob],[19,16+bob]],bone);
    const lit=i>3?'#ffd23f':'#ff6a20';
    for(const x of [21,26]){dots(img,INK,[x,13+bob],[x+1,13+bob],[x,14+bob],[x+1,14+bob]);put(img,x+(x<24?1:0),14+bob,lit);}
    for(let x=21;x<28;x+=2)put(img,x,18+bob,INK);
  }],
  crawling_claw:[32,(img,i,p)=>{
    const flesh=['#5c6a54','#8a967a','#b8c0a0'],tap=k=>Math.max(0,wave(p,3,k*1.3));
    // Fingers drum in turn as it creeps.
    for(const [k,[bx,mx,tx]] of [[13,8,6],[16,13,12],[19,20,21],[21,25,28]].entries()){
      limb(img,[[bx,23,2.4],[mx,18-tap(k),1.8],[tx,29-tap(k),1.2]],flesh);
      put(img,tx,30-tap(k),'#3a3030');
    }
    oval(img,15,23,6,4.4,flesh);
    limb(img,[[11,23,3],[5,21,2.8]],flesh);
    oval(img,4,21,2.2,2.8,['#4a1c20','#7a2c30','#a84840']);dots(img,'#e8e0c0',[4,21],[3,22]);
    limb(img,[[17,25,2],[22,28-Math.max(0,wave(p,2)),1.4],[25,29,1]],flesh);
    for(let x=12;x<19;x+=2)put(img,x,22,'#5c6a54');
  }],
  monodrone:[32,(img,i,p)=>{
    const bob=wave(p,1),step=wave(p,1);
    for(const side of [-1,1])poly(img,[[16+side*6,13+bob],[16+side*14,7+bob+wave(p,3)],[16+side*13,16+bob+wave(p,2)],[16+side*7,18+bob]],['#7a7f8c','#aab0bc','#dfe4ea']);
    for(const side of [-1,1]){const x=16+side*4,up=side*step>0?1:0;limb(img,[[x,22+bob,1.3],[x+side,29-up,1.2]],BRASS);limb(img,[[x-1,30-up,1.2],[x+3,30-up,1.2]],BRASS);}
    oval(img,16,16+bob,9,9,COPPER);
    eye(img,17,15+bob,5,'#2a6ad0',{shut:i===5,lid:'#98512e',look:wave(p,1,1)});
    line(img,[13,23+bob],[20,23+bob],INK);
    for(const x of [10,22])put(img,x,19+bob,'#f0d890');
  }],
  quadrone:[32,(img,i,p)=>{
    const bob=wave(p,1),arm=wave(p,2);
    for(const side of [-1,1])poly(img,[[16+side*6,10+bob],[16+side*15,3+bob+wave(p,2)],[16+side*13,12+bob]],['#7a7f8c','#aab0bc','#dfe4ea']);
    for(const x of [11,21])limb(img,[[x,22,1.4],[x,29,1.3]],BRASS),limb(img,[[x-1,30,1.3],[x+2,30,1.3]],BRASS);
    for(const side of [-1,1]){
      limb(img,[[16+side*7,13+bob,1.3],[16+side*11,13+bob-arm*side,1.2],[16+side*13,9+bob-arm*side,1.1]],BRASS);
      limb(img,[[16+side*7,19+bob,1.3],[16+side*11,22+bob+arm*side,1.2],[16+side*13,25+bob+arm*side,1.1]],BRASS);
    }
    poly(img,[[8,9+bob],[11,6+bob],[27,6+bob],[24,9+bob]],['#a8792f','#e0b552','#f6da8c']);
    poly(img,[[24,9+bob],[27,6+bob],[27,21+bob],[24,24+bob]],['#4a3216','#6b4a22','#8a6128']);
    poly(img,[[8,9+bob],[24,9+bob],[24,24+bob],[8,24+bob]],BRASS);
    for(const x of [12,20])eye(img,x,14+bob,3,'#2a6ad0',{shut:i===3,lid:'#a8792f'});
    line(img,[12,20+bob],[20,20+bob],INK);put(img,13,21+bob,INK);put(img,19,21+bob,INK);
    dots(img,'#f6da8c',[10,11+bob],[22,11+bob],[10,22+bob],[22,22+bob]);
  }],
  pentadrone:[48,(img,i,p)=>{
    const bob=wave(p,1),skin=['#2e5c60','#43888a','#6cbcb0'];
    // Five arms round a mouth, turning a little.
    for(let k=0;k<5;k++){
      const a=-Math.PI/2+k*TAU/5+Math.sin(p)*.09,far=18+wave(p,1,k*1.2);
      const x=24+Math.cos(a)*far,y=23+bob+Math.sin(a)*far;
      limb(img,[[24+Math.cos(a)*7,23+bob+Math.sin(a)*7,4.6],[x,y,2.4]],k>1&&k<4?BRASS:skin);
      dots(img,'#f4ecd2',[x+Math.cos(a)*3,y+Math.sin(a)*3]);
      for(const along of [9,13])oval(img,24+Math.cos(a)*along,23+bob+Math.sin(a)*along,1.2,1.2,COPPER,{edge:false});
    }
    oval(img,24,23+bob,10,10,skin);
    for(const x of [20,28])eye(img,x,19+bob,3,'#e0a020',{shut:i===6,lid:'#43888a'});
    const gape=2+Math.max(0,wave(p,2));
    oval(img,24,27+bob,5,gape,['#1c0c18','#3a1028','#5a1c3a']);
    for(let x=21;x<28;x+=2)put(img,x,28-gape+bob,'#f4ecd2');
  }],
  nothic:[32,(img,i,p)=>{
    const breath=wave(p,1),skin=['#4c4258','#73667c','#a0929e'],swipe=wave(p,2,1);
    for(const [x,f] of [[11,7],[20,23]]){limb(img,[[x,22,2.6],[f,26,1.8],[x+(x<16?-1:1),30,1.4]],skin);dots(img,'#e8e0c0',[x+(x<16?-3:3),31],[x+(x<16?-1:1),31]);}
    oval(img,13,19+breath,8,8,skin);
    for(const [x,y] of [[6,14],[9,11],[13,10]])poly(img,[[x,y+breath+2],[x-1,y+breath-2],[x+3,y+breath+1]],['#2c2438','#443a50','#5c5066']);
    limb(img,[[10,19+breath,2],[6,26+swipe,1.6],[10,29+swipe,1.1]],skin);
    oval(img,20,14+breath,8,8,skin);
    limb(img,[[22,21+breath,2],[27,25-swipe,1.6],[27,29-swipe,1.1]],skin);
    dots(img,'#e8e0c0',[26,31-swipe],[28,31-swipe],[29,30-swipe],[9,31+swipe],[11,31+swipe]);
    // The one great eye looks about and blinks.
    eye(img,22,13+breath,5,'#38c060',{shut:i===7,look:wave(p,2),lid:'#73667c'});
    line(img,[18,20+breath],[25,20+breath],INK);dots(img,'#f4ecd2',[20,21+breath],[23,21+breath]);
  }],
  stone_juggernaut:[48,(img,i,p)=>{
    const shake=i%2&&i>3?1:0,y0=shake;
    // A great stone roller: its studs come round as if it were grinding forward.
    part(img,(x,y)=>x>=6&&x<=42&&y>=10+y0&&y<=44+y0&&(x>=9&&x<=39||((x-(x<24?9:39))/3.4)**2+((y-27-y0)/17.4)**2<=1),STONE);
    for(const x of [6,42])oval(img,x,27+y0,4,17,['#2c2a36','#4a4756','#716d7c']);
    for(let row=0;row<4;row++){
      const at=((row+i/FRAMES)/4)%1,y=13+y0+Math.round((1-Math.cos(at*Math.PI))*15);
      line(img,[11,y],[37,y],'#43404d');line(img,[11,y+1],[37,y+1],'#a29da8');
      for(const x of [13,24,35])poly(img,[[x-2.5,y+1],[x,y-4],[x+2.5,y+1]],['#6a6a72','#b8b8c0','#f0f0f4']);
    }
    // The face that watches the way it rolls.
    oval(img,24,26+y0,9,10,['#56525f','#827d8a','#b4aeb8']);
    const lit=i>3?'#ff7a20':'#d8301c';
    for(const x of [20,28]){oval(img,x,23+y0,2.6,2,['#140c10','#140c10','#1c1014']);dots(img,lit,[x,23+y0],[x-1,23+y0]);}
    line(img,[17,19+y0],[22,21+y0],INK);line(img,[31,19+y0],[26,21+y0],INK);
    poly(img,[[19,29+y0],[29,29+y0],[27,33+y0],[21,33+y0]],['#140c10','#241418','#341c20']);
    for(let x=21;x<28;x+=2){put(img,x,29+y0,'#d8d4dc');put(img,x,32+y0,'#d8d4dc');}
    for(let k=0;k<6;k++){const d=(i+k*3)%FRAMES;if(d<4){put(img,4+(k*9)%42-d*(k%2?1:-1),46-d,'#8a8076');}}
  }],
  will_o_wisp:[32,(img,i,p)=>{
    const bob=wave(p,2),r=5+Math.max(0,Math.sin(p*2))*1.2,x=16+wave(p,2,Math.PI/2),y=14+bob;
    // Haze first, then the core.
    for(let py=0;py<32;py++)for(let px=0;px<32;px++){
      const d=Math.hypot(px-x,py-y);
      if(d>r&&d<r+4&&(px+py)%2===0)put(img,px,py,d<r+2?'#4ae0c0':'#1c7a8a',d<r+2?190:120);
    }
    oval(img,x,y,r,r,['#2aa8a8','#6cf0cc','#d8fff0'],{edge:false});
    oval(img,x,y,r*.5,r*.5,['#d8fff0','#ffffff','#ffffff'],{edge:false});
    for(let k=0;k<5;k++){const d=(i+k*2)%FRAMES;put(img,x-6+k*3+wave(p,1,k),y+5+d*1.6,d<4?'#9cffe0':'#2aa8a8',255-d*22);}
  }],
  swarm_of_insects:[32,(img,i,p)=>{
    for(const [x,y,k] of swarm(13,p)){
      const beat=(i+k)%2;
      dots(img,'#f0f4ff',[x,y-1-beat],[x+1,y-1-beat]);
      dots(img,INK,[x-2,y],[x,y],[x+2,y],[x-1,y+1],[x+1,y+1]);
      dots(img,'#ffcc24',[x-1,y],[x+1,y]);
    }
  }],
  swarm_of_bats:[32,(img,i,p)=>{
    for(const [x,y,k] of swarm(7,p)){
      const lift=wave(p*2,2,k),wing=['#2a1c34','#48304e','#6a4a70'];
      for(const side of [-1,1])poly(img,[[x+side,y],[x+side*6,y-1-lift],[x+side*5,y+2-lift*.4],[x+side*3,y+1],[x+side,y+3]],wing);
      oval(img,x,y+1,1.8,2.2,wing);
      dots(img,'#ff5a3c',[x-1,y],[x+1,y]);
    }
  }],
  wereboar:[32,(img,i,p)=>{
    const breath=wave(p,1),fur=['#4a2c20','#77472e','#a56c45'],cloth=['#2c3040','#434a60','#606a84'];
    for(const x of [11,20]){limb(img,[[x,23,2.8],[x+(x<16?-1:1),29,2]],cloth);limb(img,[[x+(x<16?-2:1),30,1.6],[x+(x<16?0:4),30,1.4]],fur);}
    limb(img,[[9,15+breath,3],[5,21+breath,2.6],[6,26+breath,2]],fur);
    poly(img,[[9,12+breath],[22,12+breath],[21,23],[11,23]],fur);
    poly(img,[[10,21],[22,21],[23,25],[9,25]],cloth);
    for(const [x,y] of [[9,11],[11,8],[13,6],[15,5]])poly(img,[[x,y+breath+4],[x-1,y+breath-1],[x+3,y+breath+3]],['#1c100c','#2e1c14','#44281c']);
    limb(img,[[18,17+breath,3],[23,22+breath,2.6],[24,26+breath,2]],fur);
    dots(img,'#f6eed2',[23,28+breath],[25,28+breath],[5,28+breath],[7,28+breath]);
    oval(img,19,10+breath,6.4,6.2,fur);
    poly(img,[[15,6+breath],[14,0+breath],[20,5+breath]],fur);
    put(img,16,3+breath,'#b8746a');
    oval(img,25,12+breath,4.6,3.6,['#8a5048','#b8746a','#dc9c8c']);
    dots(img,INK,[27,11+breath],[27,13+breath]);
    line(img,[18,6+breath],[22,8+breath],INK);
    dots(img,'#ff4a28',[20,8+breath],[21,8+breath]);
    for(const [x,y] of [[22,16],[23,16],[23,15],[27,16],[28,15],[28,14]])put(img,x,y+breath,'#f6eed2');
    if(i===2||i===3){const d=i-2;dots(img,'#d8d8e0',[30+d,11+breath-d],[30+d,13+breath]);}
  }],
  mister_threadneedle:[32,(img,i,p)=>{
    // A gaunt gentleman, as the party first meets him: the stitches are there for those who look.
    const tilt=i>4?1:0,breath=wave(p,1),coat=['#17131f','#2b2538','#433a54'],skin=['#8a7864','#c0ac90','#e4d4b4'];
    for(const x of [13,18]){limb(img,[[x,20,1.4],[x+(x<16?-1:1),29,1.2]],coat);limb(img,[[x+(x<16?-1:1),30,1.2],[x+(x<16?1:3),30,1.1]],['#0c0810','#18121e','#2c2434']);}
    limb(img,[[12,13+breath,1.5],[9,19+breath,1.3],[9,24+breath+wave(p,1,1),1]],coat);
    poly(img,[[12,11+breath],[20,11+breath],[21,21],[20,25],[16,21],[12,25],[11,21]],coat);
    poly(img,[[15,11+breath],[17,11+breath],[16,17+breath]],['#c8c4bc','#ece8e0','#ffffff'],{edge:false});
    dots(img,'#9a2230',[16,12+breath],[16,13+breath]);
    limb(img,[[20,13+breath,1.5],[23,18+breath,1.3],[20,19+breath,1.1]],coat);
    dots(img,'#e4d4b4',[19,19+breath],[18,19+breath],[9,26+breath+wave(p,1,1)]);
    oval(img,16+tilt,7+breath,3.4,4,skin);
    dots(img,INK,[15+tilt,6+breath],[18+tilt,6+breath]);
    for(let x=14;x<19;x++)put(img,x+tilt,9+breath,x%2?'#2a1c14':'#8a7864');
    poly(img,[[11+tilt,4+breath],[21+tilt,4+breath],[21+tilt,3+breath],[19+tilt,3+breath],[19+tilt,0+breath],[13+tilt,0+breath],[13+tilt,3+breath],[11+tilt,3+breath]],coat,{edge:true});
    line(img,[13+tilt,2+breath],[18+tilt,2+breath],'#9a2230');
  }],
  four_armed_gargoyle:[48,(img,i,p)=>{
    const breath=wave(p,1),beat=wave(p,3),hide=['#4a4854','#74707e','#a8a2ac'],back=['#33313c','#4f4c59','#716d7a'];
    for(const side of [-1,1]){
      const x=n=>24+side*n;
      poly(img,[[x(5),18+breath],[x(14),3+beat],[x(23),6+beat],[x(20),14+beat*.6],[x(22),22+beat*.4],[x(16),21],[x(13),27],[x(8),23+breath]],back);
      line(img,[x(6),18+breath],[x(14),4+beat],'#a8a2ac');line(img,[x(14),4+beat],[x(19),13+beat],'#716d7a');line(img,[x(14),4+beat],[x(15),20],'#716d7a');
    }
    limb(img,[[24,32,2.6],[34,40,2],[40,36+breath,1.2],[44,39+wave(p,2),1]],back);
    for(const side of [-1,1]){const x=n=>24+side*n;limb(img,[[x(5),32,4],[x(10),38,2.6],[x(7),45,2]],hide);limb(img,[[x(5),45,1.6],[x(12),45,1.4]],hide);dots(img,'#efe8d0',[x(13),46],[x(10),46]);}
    for(const side of [-1,1]){const x=n=>24+side*n,reach=wave(p,2,side*1.5);
      limb(img,[[x(6),26+breath,2.6],[x(14),30+breath,2],[x(15),38+reach,1.6]],hide);dots(img,'#efe8d0',[x(14),40+reach],[x(16),40+reach],[x(17),39+reach]);}
    poly(img,[[15,18+breath],[33,18+breath],[30,33],[18,33]],hide);
    line(img,[24,21+breath],[24,29+breath],'#4a4854');line(img,[19,23+breath],[23,25+breath],'#4a4854');line(img,[29,23+breath],[25,25+breath],'#4a4854');
    for(const side of [-1,1]){const x=n=>24+side*n,reach=wave(p,2,side*1.5+2);
      limb(img,[[x(8),20+breath,2.8],[x(17),17+breath,2.2],[x(19),10+reach,1.7]],hide);dots(img,'#efe8d0',[x(18),8+reach],[x(20),8+reach],[x(21),9+reach]);}
    for(const side of [-1,1])poly(img,[[24+side*4,9+breath],[24+side*9,2+breath],[24+side*8,11+breath]],['#8a8272','#c0b8a0','#efe8d0']);
    oval(img,24,13+breath,6.4,6,hide);
    const lit=i>3?'#ff9a20':'#e83818';
    dots(img,lit,[21,12+breath],[22,12+breath],[26,12+breath],[27,12+breath]);
    line(img,[20,10+breath],[23,11+breath],INK);line(img,[28,10+breath],[25,11+breath],INK);
    line(img,[21,16+breath],[27,16+breath],INK);dots(img,'#efe8d0',[22,17+breath],[26,17+breath]);
  }],
  nalfeshnee:[48,(img,i,p)=>{
    const breath=wave(p,1),hide=['#4c3428','#7a5238','#a87650'],belly=['#7a5248','#a87868','#d0a08c'],beat=wave(p*2,3);
    // Wings too small for it, beating hard.
    for(const side of [-1,1]){const x=n=>24+side*n;poly(img,[[x(9),16+breath],[x(20),7+beat],[x(23),12+beat],[x(18),15+beat*.5],[x(19),21],[x(10),22+breath]],['#3a1420','#62222e','#8c3840']);}
    for(const side of [-1,1]){const x=n=>24+side*n;limb(img,[[x(6),36,4.4],[x(9),41,3],[x(8),45,2.4]],hide);limb(img,[[x(6),46,1.6],[x(13),46,1.4]],hide);}
    oval(img,24,29,14,13,hide);
    oval(img,24,32+breath*.5,9,8,belly);
    for(let y=28;y<39;y+=3)line(img,[20,y+breath*.5],[28,y+breath*.5],'#7a5248');
    for(const side of [-1,1]){const x=n=>24+side*n,reach=wave(p,2,side);
      limb(img,[[x(11),22+breath,3.6],[x(18),29+breath,3],[x(17),36+reach,2.6]],hide);dots(img,'#efe4c0',[x(15),39+reach],[x(17),40+reach],[x(19),39+reach]);}
    for(const side of [-1,1])poly(img,[[24+side*5,10+breath],[24+side*13,6+breath],[24+side*9,15+breath]],hide);
    oval(img,24,16+breath,9,8,hide);
    for(const [x,y] of [[19,9],[22,7],[25,7],[28,9]])line(img,[x,y+breath],[x+1,y-3+breath],'#241410');
    oval(img,24,20+breath,5.4,4,belly);
    dots(img,INK,[22,20+breath],[26,20+breath],[22,21+breath],[26,21+breath]);
    const lit=i>4?'#ffe040':'#ff8020';
    dots(img,lit,[19,14+breath],[20,14+breath],[28,14+breath],[29,14+breath]);
    line(img,[18,12+breath],[21,13+breath],INK);line(img,[30,12+breath],[27,13+breath],INK);
    for(const side of [-1,1])limb(img,[[24+side*4,23+breath,1.4],[24+side*8,22+breath,1.1],[24+side*9,17+breath,.8]],['#a89c78','#e0d4a8','#fff6d4']);
  }],
};

// ---------- the tiles from the Dungeon Crawl, and how each moves ----------
const hue=(from,to,min=.2)=>(h,s,l)=>s>min&&l>.08&&(from<=to?h>=from&&h<=to:h>=from||h<=to);
const any=(h,s,l)=>l>.08;
const red=hue(345,20,.45),bright=(h,s,l)=>l>.55&&s>.5;
const TILED={
  acererak:['ancient_lich',[],[breathe(20),glow(hue(35,60,.5),'#7dff7a'),glow(red,'#d8ffb0',1.5)]],
  arcanaloth:['anubis_guard',[],[breathe(19),glow(hue(200,240,.4),'#9fd8ff')]],
  bodak:['necrophage',[where(any,ramp(['#2b2a33','#4a4954','#6d6c78','#93929c','#bdbcc4','#e4e2e8']))],[breathe(18),glow((h,s,l)=>l>.8,'#d8b8ff')]],
  bone_naga:['skeleton_naga',[],[breathe(14),sway(22,31,1),glow(red,'#ffb0a0')]],
  clay_golem:['clay_golem',[where(any,ramp(['#3c2016','#66361f','#8e4e2b','#b46c3c','#cf8c54','#e8b07a']))],[breathe(19)]],
  commoner:['slave_freed',[],[breathe(19)]],
  dao:['efreet',[where(any,ramp(['#32220f','#5c3f1c','#8a6028','#b88a3a','#dcb45a','#f6de94']))],[float(1),sway(20,31,1)]],
  doppelganger:['shapeshifter',[where(any,ramp(['#5a5864','#7c7a88','#9e9caa','#bebcc8','#d8d6e0','#f0eef6']))],[sway(0,31,1,.5)]],
  dust_mephit:['white_imp',[where((h,s,l)=>l>.2&&!(s>.5&&(h<20||h>340)),ramp(['#4a3a22','#6c5630','#927844','#b89c60','#d8c084','#f0e0ac']))],[flap(16,4,2),float(1)]],
  erinyes:['daeva',[where((h,s,l)=>l>.08&&s<.25,ramp(['#0e0c14','#1c1826','#2a2438','#3a3250','#4e4468','#6a5e88'])),
    where(hue(20,65,.3),ramp(['#2c0810','#541018','#7c1822','#a82830','#cc4440','#e87860'])),where(hue(170,220,.3),()=>hex('#ff3820'))],[flap(16,6,2,26),breathe(17)]],
  fenthaza:['naga_ritualist',[where(hue(5,45,.15),ramp(['#1a1430','#2c2454','#43387c','#6450a4','#8a74c4','#b8a4e4']))],[breathe(15),sway(21,31,1),glow(hue(40,65,.6),'#fff6a0')]],
  gray_slaad:['snorg',[where((h,s,l)=>l>.08&&h>55&&h<170,ramp(['#2e3038','#4a4e58','#696e7a','#8c919c','#b0b4bc','#d4d8dc']))],[breathe(18),glow(red,'#ffe060')]],
  horned_devil:['balrug',[where(hue(330,20,.3),ramp(['#120a0c','#24121a','#3a1c24','#542a2e','#74403a','#a06048']))],[flap(15,7,2,24),breathe(17),glow(hue(40,65,.6),'#fff6a0')]],
  invisible_stalker:['phantom',[where(any,ramp(['#8ea8c4','#a8c0d8','#c0d6e8','#d6e8f4','#eaf6fc','#ffffff']))],[shimmer(),float(1),sway(0,31,1,.45)]],
  lizard:['iguana',[],[breathe(17),sway(22,31,1)]],
  mage:['hellbinder',[],[breathe(19),glow(hue(35,65,.4),'#fff2a0')]],
  mezzoloth:['tormentor',[where(hue(25,70,.3),ramp(['#1a0e22','#2e1838','#482656','#663878','#8a54a0','#b47cc8']))],[breathe(18),glow(red,'#ffd040')]],
  nycaloth:['ynoxinul',[where(hue(160,215,.2),ramp(['#14240e','#243c16','#385a20','#527c2c','#74a23c','#a2c860']))],[flap(16,6,2,24),breathe(19)]],
  ras_nsi:['naga_warrior',[where(hue(220,265,.3),ramp(['#0c2418','#143c26','#1e5c36','#2c8048','#48a85c','#80d080'])),
    where((h,s,l)=>s<.18&&l>.25,ramp(['#4a3410','#6e4e16','#946c20','#bc902c','#dcb440','#f8da70']))],[breathe(15),sway(21,31,1),flameSword]],
  shadow_demon:['shadow_fiend',[where(any,ramp(['#0a0612','#150c24','#22143a','#321e54','#4a2e74','#6c4a98']))],[float(1),sway(19,31,1,.8),glow((h,s,l)=>l>.3&&h>240&&h<300&&s>.3,'#8a5cc0')],{eyes:true}],
  shambling_mound:['bog_body',[],[breathe(20),sway(0,12,1,.7)]],
  thug:['joseph',[],[breathe(20)]],
  tomb_guardian:['ushabti',[],[breathe(13),glow(hue(190,235,.4),'#a8ecff')]],
  water_weird:['shock_serpent',[where(any,ramp(['#0c2c5a','#124a8c','#1c70b8','#349cd8','#68c8ec','#c4f0fc']))],[sway(0,31,2,.3),float(1)]],
  withers:['eidolon',[],[float(1),sway(22,31,1),glow(hue(35,65,.5),'#b8ff90')]],
  night_hag:['erolcha',[where(hue(0,45,.15),ramp(['#14101e','#261e3a','#3a2e58','#544478','#72609a','#9a88bc'])),
    where(hue(195,235,.3),ramp(['#100c14','#1c1620','#2a222e','#3a303e','#4e4252','#665a6a']))],[breathe(18),glow(hue(275,330,.4),'#ff9cf8')]],
  yuan_ti_pureblood:['jessica',[where(hue(0,40,.2),ramp(['#1c2c10','#30461a','#486426','#688434','#8ca648','#b4cc6c'])),
    where((h,s,l)=>l>.3&&s<.35&&h>180&&h<290,ramp(['#10241c','#183828','#224e36','#2e6644','#3e8256','#56a06c']))],[breathe(18),glow(hue(280,340,.4),'#f8e040')]],
  yuan_ti_malison:['naga',[],[breathe(15),sway(21,31,1)]],
  yuan_ti_broodguard:['necrophage',[where(any,ramp(['#10201a','#1c3828','#2c5236','#427044','#649452','#90bc6c']))],[breathe(18,2),glow((h,s,l)=>l>.75,'#f8e040')]],
};
/** Ras Nsi's burning blade, in his right hand. */
function flameSword(img,p){
  const out={...img,data:Buffer.from(img.data)},lick=k=>Math.round(Math.sin(p*2+k*1.7));
  for(let k=0;k<11;k++){
    const x=7-Math.round(k*.35),y=17-k;
    put(out,x,y,'#ffe070');put(out,x+1,y,'#ff8c20');
    if(k>1&&(k+Math.round(p/TAU*FRAMES))%3!==0){put(out,x-1+Math.min(0,lick(k)),y,'#e23418');put(out,x+2+Math.max(0,lick(k+1)),y-1,'#e23418');}
  }
  put(out,7,18,'#e0b552');put(out,6,18,'#e0b552');put(out,8,18,'#e0b552');put(out,9,18,'#e0b552');put(out,8,19,'#6b4a22');
  return out;
}

// Sprites the board already had, standing still: the same pictures, now breathing.
const STILL={
  crawl_wight:[fromCrawl('wight'),[breathe(19)]],
  crawl_ghoul:[fromCrawl('ghoul'),[breathe(18)]],
  crawl_mummy_m:[fromCrawl('mummy_m'),[breathe(19),sway(0,9,1,.6)]],
  crawl_gargoyle:[fromCrawl('gargoyle'),[flap(16,6,2,24),breathe(19)]],
  crawl_guardian_golem:[fromCrawl('guardian_golem'),[breathe(17)]],
  crawl_air_elemental:[unshadow(fromCrawl('air_elemental')),[sway(0,31,2,.45)]],
  crawl_otyugh:[fromCrawl('otyugh'),[breathe(19),sway(0,10,1,.8)]],
  crawl_troll:[fromCrawl('troll'),[breathe(19)]],
  crawl_shadow_wraith:[fromCrawl('shadow_wraith'),[float(1),sway(18,31,1)]],
  crawl_orc_warrior:[fromCrawl('orc_warrior'),[breathe(19)]],
  delve_spined_devil:[fromDelve('Spined Devil'),[flap(16,6,2,22),float(1)]],
  delve_bearded_devil:[fromDelve('Bearded Devil'),[breathe(18)]],
  delve_barbed_devil:[fromDelve('Barbed Devil'),[breathe(18)]],
};

// How fast each loop plays, in frames a second, where eight is not right.
const SPEED={swarm_of_insects:16,swarm_of_bats:14,will_o_wisp:9,king_of_feathers:7,tyrannosaurus_zombie:4,stone_juggernaut:9,
  atropal:5,aboleth:6,beholder:7,shambling_mound:4,clay_golem:4,tomb_guardian:4,yuan_ti_pureblood:5,commoner:5,thug:5,mage:5};
const STILL_SPEED=5;

/** A 32-dot tile in a roomier cell, centred with its feet where they were, so wings and hovering have space. */
const CELL=36;
function roomy(img){
  const out=blank(CELL);
  for(let y=0;y<32;y++)for(let x=0;x<32;x++){const d=get(img,x,y);if(d[3])out.data.set(d,((y+CELL-32)*CELL+x+(CELL-32)/2)*4);}
  return out;
}
function animate(still,moves){
  return Array.from({length:FRAMES},(_,i)=>{
    const p=i/FRAMES*TAU;
    return roomy(moves.reduce((img,move)=>move(img,p),still));
  });
}

const rows=[];
for(const [name,[cell,draw]] of Object.entries(DRAWN)){
  rows.push({base:'tomb_'+name,cell,unit:cell,fps:SPEED[name]??8,frames:Array.from({length:FRAMES},(_,i)=>{
    const img=blank(cell);draw(img,i,i/FRAMES*TAU);return img;
  })});
}
for(const [name,[tile,paints,moves,options]] of Object.entries(TILED)){
  let still=unshadow(readTile(tile));
  // The shadow demon keeps its red eyes through the repaint.
  still=options?.eyes?recolor(still,(color,x,y)=>{const [h,s,l]=hsl(color);return s>.6&&(h<20||h>340)&&l>.3?color:paints[0](color,x,y);}):recolor(still,...paints);
  rows.push({base:'tomb_'+name,cell:CELL,unit:32,fps:SPEED[name]??6,frames:animate(still,moves)});
}
for(const [base,[still,moves]] of Object.entries(STILL))rows.push({base,cell:CELL,unit:32,fps:STILL_SPEED,frames:animate(still,moves)});

const width=Math.max(...rows.map(row=>row.cell))*FRAMES,height=rows.reduce((sum,row)=>sum+row.cell,0);
const sheet=blank(width,height),table={};
let top=0;
for(const row of rows){
  row.frames.forEach((frame,i)=>{
    for(let y=0;y<row.cell;y++)frame.data.copy(sheet.data,((top+y)*width+i*row.cell)*4,y*row.cell*4,(y+1)*row.cell*4);
  });
  table[row.base]={y:top,cell:row.cell,unit:row.unit,fps:row.fps};
  top+=row.cell;
}
const raw=path.join(temp,'sheet.rgba'),out=path.join(assets,'tombmonsters.png');
writeFileSync(raw,sheet.data);
magick('-size',width+'x'+height,'-depth','8','rgba:'+raw,'-strip','PNG32:'+out);
rmSync(temp,{recursive:true,force:true});

writeFileSync(path.join(root,'dist/pixel/moving-art.mjs'),`// Written by scripts/build-tomb-sprites.mjs: where each moving sprite sits on assets/pixel/tombmonsters.png.
// \`cell\` is a frame's size, \`unit\` how many of its dots span the creature's own squares, \`fps\` frames a second.
export const MOVING_FRAMES=${FRAMES};
export const MOVING=Object.freeze({
${Object.entries(table).map(([base,entry])=>`  ${base}:{y:${entry.y},cell:${entry.cell},unit:${entry.unit},fps:${entry.fps}},`).join('\n')}
});
`);

// The build refuses artwork whose hash is not the one credited.
const credits=path.join(assets,'credits.json');
const hash=createHash('sha256').update(readFileSync(out)).digest('hex');
let text=readFileSync(credits,'utf8');
if(text.includes('"assets/pixel/tombmonsters.png"'))
  text=text.replace(/("assets\/pixel\/tombmonsters\.png",\s*"sha256": ")[0-9a-f]+/,'$1'+hash);
else{
  // Added by hand, at the head of the packs, so the rest of the file stays as it was written.
  const entry={file:'assets/pixel/tombmonsters.png',sha256:hash,
    pack:'Wayfarer moving creatures (Dungeon Crawl tiles recoloured and animated by scripts/build-tomb-sprites.mjs, and creatures drawn for Wayfarer)',
    author:'Dungeon Crawl Stone Soup artists; Wayfarer',license:'CC0-1.0',
    source:'https://github.com/crawl/tiles/tree/master/releases'};
  text=text.replace('"packs": [\n',()=>'"packs": [\n'+JSON.stringify(entry,null,2).replace(/^/gm,'    ')+',\n');
}
writeFileSync(credits,text);
console.log(rows.length+' sprites, '+width+'×'+height);
