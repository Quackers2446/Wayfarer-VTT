// Animated sprite sheets for Kaira, Holifer and Akoya, made from the DM's art in scripts/beasts/.
// Each frame bends the full-size picture a little (wings, tail, head, legs), then redraws it as chunky pixel art:
// few dots, a small flat palette, hard edges and a one-dot ink outline.
// Needs ImageMagick. Run after changing the art: node scripts/build-beast-sprites.mjs, then copy the sizes it
// prints into dist/pixel/beast-art.mjs.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url)),SIZE=1024,TAU=Math.PI*2;
const out=path.join(root,'dist/assets/pixel'),temp=mkdtempSync(path.join(tmpdir(),'beasts-'));
const magick=(...args)=>execFileSync('magick',args,{maxBuffer:64e6});

const ramp=(from,to,value)=>{const t=Math.max(0,Math.min(1,(value-from)/(to-from)));return t*t*(3-2*t);};
/** One inside the box, fading to nothing over `soft` dots outside it. */
const within=(x,y,[x0,y0,x1,y1],soft=60)=>ramp(x0-soft,x0,x)*(1-ramp(x1,x1+soft,x))*ramp(y0-soft,y0,y)*(1-ramp(y1,y1+soft,y));
/** Where a dot came from if it swung by `angle` about a joint, by as much as `weight` says. */
function turn([x,y],[px,py],angle,weight){
  const a=-angle*weight,dx=x-px,dy=y-py;
  return [px+dx*Math.cos(a)-dy*Math.sin(a),py+dx*Math.sin(a)+dy*Math.cos(a)];
}

// Each `warp` answers: for this dot of the finished frame, which dot of the art belongs here?
// Coordinates are those of the 1024-dot art; `p` runs once round the loop.
const BEASTS={
  // Flying to the right: both wings beat from the shoulders and the tail streams after.
  holifer:{width:74,colors:14,eye:[637,276],stamp:[[0,0,'#0b1a4a'],[1,0,'#0b1a4a'],[0,-1,'#ffffff']],mirror:false,warp(x,y,pose,p){
    const beat=pose==='hit'?-.2:Math.sin(p)*(pose==='run'?.2:.1);
    const lift=pose==='run'?Math.cos(p)*16:Math.cos(p)*7;
    let at=[x,y+lift];
    const low=1-ramp(500,610,y);
    at=turn(at,[500,450],beat,ramp(0,230,500-x)*low);
    at=turn(at,[640,420],-beat,ramp(0,170,x-640)*low);
    const trail=ramp(610,860,y);
    at[0]-=Math.sin(p-(y-600)/130)*(pose==='run'?30:18)*trail;
    if(pose==='hit'){const head=within(x,y,[470,130,720,420],90);at[0]-=34*head;at[1]-=22*head;}
    return at;
  }},
  // Body facing right, looking back over her shoulder.
  akoya:{width:42,colors:16,eye:[672,352],stamp:[[0,-1,'#ffffff'],[1,-1,'#1c0f3a'],[0,0,'#1c0f3a'],[1,0,'#1c0f3a'],[0,1,'#8a3fc0'],[1,1,'#1c0f3a']],mirror:false,warp(x,y,pose,p){
    const walk=pose==='run';
    const hop=walk?Math.abs(Math.sin(p))*36:0;
    let at=[x,y+hop];
    if(!walk)at[1]-=(900-y)*.014*Math.sin(p)*(y<900);
    const flap=pose==='hit'?.16:Math.sin(p+.6)*(walk?.17:.09);
    at=turn(at,[540,540],flap,within(x,y,[40,260,430,500],110));
    at=turn(at,[800,500],-flap,within(x,y,[860,340,1010,460],60));
    at[1]-=Math.sin(p+1.4)*26*within(x,y,[20,480,170,640],120);
    const head=within(x,y,[560,140,880,450],90);
    at[1]-=Math.sin(p+1)*(walk?6:10)*head;
    if(walk){
      at[1]+=Math.max(0,Math.sin(p))*44*within(x,y,[560,830,720,930],40);
      at[1]+=Math.max(0,-Math.sin(p))*44*within(x,y,[320,820,450,920],40);
    }
    if(pose==='hit'){at[0]-=34*head;at[1]-=22*head;}
    return at;
  }},
  // Standing, facing left, so mirrored afterwards.
  kaira:{width:70,colors:16,eye:[255,295],stamp:[[0,0,'#f6e2ff'],[1,0,'#d27cff'],[0,-1,'#140d22'],[1,-1,'#140d22']],mirror:true,warp(x,y,pose,p){
    const walk=pose==='run';
    let at=[x,y+(walk?Math.abs(Math.sin(p))*14:0)];
    if(!walk&&y<880)at[1]-=(880-y)*.011*Math.sin(p);
    const flap=pose==='hit'?.1:Math.sin(p-.7)*(walk?.07:.04);
    at=turn(at,[600,500],flap,within(x,y,[660,110,980,520],100));
    const head=within(x,y,[150,80,420,380],90);
    at[0]-=Math.sin(p+1.2)*(walk?5:9)*head;at[1]-=Math.sin(p+1.2)*(walk?8:11)*head;
    at[1]-=Math.sin(p+2.4)*16*within(x,y,[640,850,800,970],90);
    if(walk){
      at[1]+=Math.max(0,Math.sin(p))*36*within(x,y,[200,740,330,840],60);
      at[1]+=Math.max(0,-Math.sin(p))*36*within(x,y,[380,800,500,910],60);
      at[1]+=Math.max(0,Math.sin(p+1.6))*30*within(x,y,[610,740,720,840],50);
    }
    if(pose==='hit'){const neck=within(x,y,[150,80,400,390],170);at[0]+=34*neck;at[1]-=30*neck;}
    return at;
  }},
};

/** The art with its painted shadow taken away: the board casts its own. */
function load(name){
  const source=path.join(root,'scripts/beasts',name+'.png');
  const rgba=magick(source,'-depth','8','rgba:-');
  // Solid dots only, and none of the one-dot chequer some shadows are dithered with.
  const solid=magick(source,'-alpha','extract','-threshold','62%','-morphology','Open','Square:1','-depth','8','gray:-');
  for(let i=0;i<SIZE*SIZE;i++)rgba[i*4+3]=solid[i]>127?255:0;
  return rgba;
}
function frame(art,warp,pose,p){
  const data=Buffer.alloc(SIZE*SIZE*4);
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
    const [sx,sy]=warp(x,y,pose,p).map(Math.round);
    if(sx<0||sy<0||sx>=SIZE||sy>=SIZE)continue;
    const from=(sy*SIZE+sx)*4;
    if(art[from+3])art.copy(data,(y*SIZE+x)*4,from,from+4);
  }
  return data;
}

/** The art's own colours, cut down to a few flat ones. */
function palette(art,colors){
  const solid=[];
  for(let i=0;i<SIZE*SIZE;i++)if(art[i*4+3])solid.push(art[i*4],art[i*4+1],art[i*4+2]);
  const raw=path.join(temp,'solid.rgb'),across=1024,rows=Math.floor(solid.length/3/across);
  writeFileSync(raw,Buffer.from(solid.slice(0,across*rows*3)));
  const list=magick('-size',across+'x'+rows,'-depth','8','rgb:'+raw,'-dither','None','-colors',String(colors),'-unique-colors','-depth','8','rgb:-');
  return Array.from({length:list.length/3},(_,i)=>[list[i*3],list[i*3+1],list[i*3+2]]);
}
const distance=(a,b)=>(a[0]-b[0])**2*2+(a[1]-b[1])**2*4+(a[2]-b[2])**2*3;
/** One frame as pixel art: each dot takes the commonest colour of its patch, then the whole is edged in ink. */
function pixels(data,box,colors,w,h,mirror,eye,stamp){
  const cells=Array(w*h).fill(-1),step=box.w/w;
  for(let cy=0;cy<h;cy++)for(let cx=0;cx<w;cx++){
    const votes=Array(colors.length).fill(0);
    let solid=0,all=0;
    for(let y=Math.floor(cy*step);y<(cy+1)*step&&y<box.h;y++)for(let x=Math.floor(cx*step);x<(cx+1)*step&&x<box.w;x++){
      const i=((box.top+y)*SIZE+box.left+x)*4;
      all++;
      if(!data[i+3])continue;
      solid++;
      const color=[data[i],data[i+1],data[i+2]];
      let best=0;
      for(let k=1;k<colors.length;k++)if(distance(color,colors[k])<distance(color,colors[best]))best=k;
      votes[best]++;
    }
    if(solid>all*.42)cells[cy*w+(mirror?w-1-cx:cx)]=votes.indexOf(Math.max(...votes));
  }
  // Tidy as a pixel artist would: drop lone dots, and settle a stray colour into its neighbours'.
  const flat=cells.slice();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const own=flat[y*w+x];
    if(own<0)continue;
    const near=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>x+dx>=0&&y+dy>=0&&x+dx<w&&y+dy<h?flat[(y+dy)*w+x+dx]:-1);
    const solid=near.filter(color=>color>=0);
    if(!solid.length)cells[y*w+x]=-1;
    else if(!solid.includes(own)){
      const common=solid.find(color=>solid.filter(other=>other===color).length>=3);
      // Small bright or dark accents (eyes, claws, glints) stay: only near shades are settled.
      if(common!==undefined&&distance(colors[own],colors[common])<14000)cells[y*w+x]=common;
    }
  }
  // A ring of ink one dot wide, so the frame is two dots bigger each way.
  const W=w+2,H=h+2,dots=Buffer.alloc(W*H*4),at=(x,y)=>x>=0&&y>=0&&x<w&&y<h?cells[y*w+x]:-1;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const own=at(x-1,y-1),edge=own<0&&[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>at(x-1+dx,y-1+dy)>=0);
    if(own<0&&!edge)continue;
    const i=(y*W+x)*4;
    dots.set(own<0?[20,13,34]:colors[own],i);dots[i+3]=255;
  }
  const ex=Math.floor((eye[0]-box.left)/step),ey=Math.floor((eye[1]-box.top)/step);
  for(const [dx,dy,color] of stamp){
    // The stamp is written as it should look; only the eye's place is mirrored.
    const x=(mirror?w-1-ex:ex)+dx+1,y=ey+dy+1,i=(y*W+x)*4;
    dots.set([1,3,5].map(k=>parseInt(color.slice(k,k+2),16)),i);dots[i+3]=255;
  }
  return dots;
}

const POSES=[['idle',8],['run',8],['hit',1]],sheets={};
for(const [name,{width,colors,mirror,warp,eye,stamp}] of Object.entries(BEASTS)){
  const art=load(name),flat=palette(art,colors);
  const moves=POSES.flatMap(([pose,count])=>Array.from({length:count},(_,i)=>[pose,i/count*TAU]));
  const frames=moves.map(([pose,p])=>frame(art,warp,pose,p));
  // Where the eye has got to in a frame: the warp says where a dot came from, so step back against it.
  const eyeAt=([pose,p])=>{let at=eye;for(let n=0;n<3;n++){const from=warp(...at,pose,p);at=[at[0]+eye[0]-from[0],at[1]+eye[1]-from[1]];}return at;};
  // One box round every frame, so the creature never jumps about, with its lowest dot on the floor.
  let left=SIZE,right=0,top=SIZE,bottom=0;
  for(const data of frames)for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(data[(y*SIZE+x)*4+3]){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  const box={left,top,w:right-left+1,h:bottom-top+1},inner=Math.round(box.h*width/box.w),w=width+2,h=inner+2;
  const small=frames.map((data,index)=>{
    const raw=path.join(temp,name+'-'+index+'.rgba'),png=path.join(temp,name+'-'+index+'.png');
    writeFileSync(raw,pixels(data,box,flat,width,inner,mirror,eyeAt(moves[index]),stamp));
    magick('-size',w+'x'+h,'-depth','8','rgba:'+raw,png);
    return png;
  });
  // Eight across, the strike on a row of its own.
  magick('montage','-background','none',...small,'-tile','8x','-geometry',w+'x'+h+'+0+0','-strip','PNG32:'+path.join(out,name+'.png'));
  sheets[name]={w,h};
}
rmSync(temp,{recursive:true,force:true});

// The build refuses artwork whose hash is not the one credited.
const credits=path.join(out,'credits.json');
let listed=readFileSync(credits,'utf8');
for(const name of Object.keys(sheets)){
  const hash=createHash('sha256').update(readFileSync(path.join(out,name+'.png'))).digest('hex');
  listed=listed.replace(new RegExp('("assets/pixel/'+name+'\\.png",\\s*"sha256": ")[0-9a-f]+'),'$1'+hash);
}
writeFileSync(credits,listed);
console.log(JSON.stringify(sheets));
