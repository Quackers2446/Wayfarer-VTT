// Sprites for the jungle ruins, drawn dot by dot here: palms, tree ferns, cycads, the giants of the canopy,
// vines, old bones and carved stone. Each is a grid of colours (or null), so they can be drawn and checked
// without a browser.

const OUT='#0e1a12';
const LEAF=['#163a24','#21542b','#2f6e32','#4a8f36','#79b044'];
const OLIVE=['#27401c','#3b5a22','#557a2a','#7a9c34','#a9bf52'];
const BARK=['#2c1d13','#4a3220','#6b4a2e','#8d6840'];
const STONE=['#3c4238','#5b6252','#7b8169','#9ca184','#bcbf9e'];
const BONE=['#7d7258','#a99d7c','#d3c9a6','#eee6c8'];

const noise=(a,b,n=0)=>{let h=Math.imul(a+101,374761393)^Math.imul(b+57,668265263)^Math.imul(n+9,2246822519);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296;};

function canvas(w,h){
  const px=new Array(w*h).fill(null);
  const set=(x,y,colour)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<w&&y<h)px[y*w+x]=colour;};
  const block=(x,y,bw,bh,colour)=>{for(let j=0;j<bh;j++)for(let i=0;i<bw;i++)set(x+i,y+j,colour);};
  /** A blob lit from above and to the left, broken up into leaves or grain. */
  const blob=(cx,cy,rx,ry,tones,seed=0,ragged=.16)=>{
    for(let y=Math.floor(cy-ry-1);y<=cy+ry+1;y++)for(let x=Math.floor(cx-rx-1);x<=cx+rx+1;x++){
      const u=(x-cx)/rx,v=(y-cy)/ry,d=u*u+v*v+(noise(x>>1,y>>1,seed)-.5)*ragged*2;
      if(d>1)continue;
      const light=-v*.7-u*.3+(noise(x,y,seed+1)-.5)*.9;
      set(x,y,tones[light>.55?3:light>.1?2:light>-.45?1:0]);
    }
  };
  /** A frond: a stem bent through `mid`, with leaflets that shorten toward the tip. */
  const frond=([ax,ay],[bx,by],[cx,cy],long,tones,droop=.6)=>{
    const steps=Math.ceil(Math.hypot(bx-ax,by-ay)+Math.hypot(cx-bx,cy-by))*2;
    let lx=ax,ly=ay;
    for(let i=1;i<=steps;i++){
      const t=i/steps,x=(1-t)*(1-t)*ax+2*(1-t)*t*bx+t*t*cx,y=(1-t)*(1-t)*ay+2*(1-t)*t*by+t*t*cy;
      const dx=x-lx,dy=y-ly,size=Math.hypot(dx,dy)||1,nx=-dy/size,ny=dx/size;
      if(i%3===0){
        const reach=Math.max(1,long*(1-t*.75));
        for(const side of [-1,1])for(let k=1;k<=reach;k++){
          const fall=droop*(k*k)/(reach+1);
          set(x+nx*side*k+dx/size*k*.5,y+ny*side*k+dy/size*k*.5+fall,tones[ny*side<0?(k>reach*.6?3:2):(k>reach*.6?1:0)]);
        }
      }
      set(x,y,tones[t<.6?3:4]);
      lx=x;ly=y;
    }
  };
  /** A trunk from (x0,y0) up to (x1,y1), bowed by `bow`, ringed like a palm's. */
  const trunk=(x0,y0,x1,y1,wide0,wide1,bow=0,ring=4)=>{
    for(let i=0;i<=Math.abs(y0-y1);i++){
      const t=i/Math.abs(y0-y1),x=x0+(x1-x0)*t+Math.sin(t*Math.PI)*bow,y=y0-i,wide=Math.round(wide0+(wide1-wide0)*t);
      for(let k=0;k<wide;k++)set(x-wide/2+k,y,BARK[k===0?1:k>=wide-1?0:i%ring===0?1:k<wide/2?3:2]);
    }
  };
  const outline=()=>{
    const edge=[];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      if(px[y*w+x])continue;
      if([[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>x+a>=0&&y+b>=0&&x+a<w&&y+b<h&&px[(y+b)*w+x+a]&&px[(y+b)*w+x+a]!==OUT))edge.push(y*w+x);
    }
    for(const i of edge)px[i]=OUT;
  };
  return {w,h,px,set,block,blob,frond,trunk,outline};
}

const draw=(w,h,paint)=>{const c=canvas(w,h);paint(c);c.outline();return {w,h,px:c.px};};

const palm=(lean,height,seed)=>draw(66,height+22,c=>{
  const foot=c.h-2,top=[33+lean,20];
  c.trunk(33,foot,top[0],top[1],6,3,-lean*.5,5);
  const [x,y]=top;
  // The far fronds first, darker; then the near ones over them.
  for(const [mx,my,ex,ey] of [[-12,-15,-22,-4],[13,-15,23,-3],[1,-20,6,-17]])c.frond([x,y],[x+mx,y+my],[x+ex,y+ey],5,[LEAF[0],LEAF[0],LEAF[1],LEAF[2],LEAF[3]],.7);
  for(const [mx,my,ex,ey] of [[-16,-8,-25,12],[16,-9,25,10],[-7,-15,-18,-13],[9,-13,19,-12],[-10,0,-13,17],[11,1,14,16]])
    c.frond([x,y],[x+mx,y+my],[x+ex,y+ey],6,LEAF,.8);
  c.blob(x-2,y+2,3,3,[BARK[0],BARK[1],BARK[2],BARK[3]],seed);c.blob(x+3,y+2,2.5,2.5,[BARK[0],BARK[1],BARK[2],BARK[3]],seed+1);
});

const treefern=draw(48,48,c=>{
  c.trunk(24,46,25,19,5,4,1,3);
  for(let y=22;y<46;y+=3){c.set(21,y,BARK[1]);c.set(28,y+1,BARK[0]);}
  const at=[25,19];
  for(const [mx,my,ex,ey] of [[-9,-15,-17,-9],[10,-15,18,-8],[0,-17,1,-16]])c.frond(at,[25+mx,19+my],[25+ex,19+ey],5,[OLIVE[0],OLIVE[0],OLIVE[1],OLIVE[2],OLIVE[3]],.3);
  for(const [mx,my,ex,ey] of [[-16,-9,-21,8],[16,-10,21,7],[-8,-8,-15,-2],[9,-7,15,0],[-4,4,-7,12],[5,4,8,12]])
    c.frond(at,[25+mx,19+my],[25+ex,19+ey],5,OLIVE,.45);
  // New growth, still curled.
  for(const [x,y] of [[24,14],[24,13],[25,12],[26,12],[27,13],[26,14]])c.set(x,y,OLIVE[4]);
});

/** A giant of the canopy: buttressed roots, a dark crown in layers, and creepers hanging from it. */
const giant=seed=>draw(64,68,c=>{
  c.trunk(32,64,32,30,11,8,seed%2?2:-2,7);
  for(const side of [-1,1])for(let i=0;i<10;i++)c.block(32+side*(5+i*.8)-1,65-Math.max(0,8-i*1.3),2,Math.max(2,9-i),BARK[side<0?2:1]);
  c.trunk(30,40,18,28,4,2,0,6);c.trunk(34,40,46,28,4,2,0,6);
  const dim=[OUT,LEAF[0],LEAF[1],LEAF[2]],mid=[LEAF[0],LEAF[1],LEAF[2],LEAF[3]],bright=[LEAF[1],LEAF[2],LEAF[3],LEAF[4]];
  c.blob(17,29,14,9,dim,seed,.3);c.blob(48,29,14,9,dim,seed+2,.3);c.blob(32,31,16,8,dim,seed+4,.3);
  c.blob(20,22,15,10,mid,seed+6,.28);c.blob(45,21,15,10,mid,seed+8,.28);c.blob(32,15,17,11,mid,seed+10,.26);
  c.blob(25,12,11,7,bright,seed+12,.3);c.blob(41,15,9,6,bright,seed+14,.3);
  for(const [x,y,long] of [[9,33,17],[15,35,9],[24,36,21],[43,35,13],[52,33,19],[57,31,8]]){
    for(let i=0;i<long;i++){const sway=Math.round(Math.sin(i*.45+seed));c.set(x+sway,y+i,i%2?LEAF[2]:LEAF[1]);if(i%4===2)c.set(x+sway+(i%8<4?1:-1),y+i,LEAF[3]);}
  }
});

const cycad=draw(30,26,c=>{
  const at=[15,13];
  for(const [mx,my,ex,ey] of [[-6,-10,-9,-11],[6,-10,10,-10],[0,-9,1,-12]])c.frond(at,[15+mx,13+my],[15+ex,13+ey],3,[OLIVE[0],OLIVE[0],OLIVE[1],OLIVE[2],OLIVE[3]],.1);
  c.blob(15,19,5,6,BARK,3,.1);
  for(let y=15;y<25;y+=3)for(let x=11;x<20;x+=3)c.set(x+(y%2),y,BARK[0]);
  for(const [mx,my,ex,ey] of [[-10,-7,-13,2],[10,-7,13,1],[-7,-9,-12,-6],[7,-8,12,-5]])c.frond(at,[15+mx,13+my],[15+ex,13+ey],3,OLIVE,.15);
  c.blob(15,13,2.5,2.5,['#8a4a1c','#b4682a','#d68c34','#efb04a'],5,.05);
});

const fern=draw(34,22,c=>{
  for(const [mx,my,ex,ey] of [[-5,-18,-13,-13],[6,-18,13,-14],[0,-19,2,-18]])c.frond([17,20],[17+mx,20+my],[17+ex,20+ey],4,[LEAF[0],LEAF[0],LEAF[1],LEAF[2],LEAF[3]],.25);
  for(const [mx,my,ex,ey] of [[-10,-16,-16,-1],[10,-16,16,-2],[-4,-12,-10,-4],[5,-11,10,-3]])c.frond([17,20],[17+mx,20+my],[17+ex,20+ey],4,LEAF,.3);
});

/** Broad leaves as big as a shield, on their own stalks. */
const broadleaf=draw(28,24,c=>{
  for(const [x,y,rx,ry,seed] of [[7,11,6,4,1],[21,7,6,5,2],[16,17,8,5,3]]){
    for(let i=0;i<=10;i++){const t=i/10;c.set(14+(x-14)*t,22+(y-22)*t,LEAF[1]);}
    c.blob(x,y,rx,ry,[LEAF[1],LEAF[2],LEAF[3],LEAF[4]],seed,.05);
    for(let i=-rx+2;i<rx-1;i++){c.set(x+i,y+Math.round(i*(x<14?.25:-.25)),LEAF[4]);if(i%3===0){c.set(x+i+1,y+Math.round(i*(x<14?.25:-.25))+2,LEAF[1]);}}
  }
});

const grass=(w,h,tones,seed)=>draw(w,h,c=>{
  for(let i=0;i<w/2+3;i++){
    const x=2+noise(i,seed)*(w-4),tall=h*(.45+noise(seed,i)*.45),lean=(noise(i,seed,2)-.5)*6;
    for(let k=0;k<tall;k++){const t=k/tall;c.set(x+lean*t*t,h-2-k,tones[t>.7?3:t>.35?2:1]);}
  }
});

/** One huge red bloom flat among its leaves. */
const bloom=draw(18,12,c=>{
  c.blob(5,8,5,3,[LEAF[0],LEAF[1],LEAF[2],LEAF[3]],2);c.blob(13,8,5,3,[LEAF[0],LEAF[1],LEAF[2],LEAF[3]],3);
  for(const [x,y] of [[5,5],[9,3],[13,5],[7,8],[11,8]])c.blob(x,y,3,2.4,['#5a1420','#8c2430','#b83a38','#e06a48'],x,.05);
  c.block(8,5,3,2,'#f0c04c');
});

/** A great beast's ribs and skull, picked clean long ago. */
const ribs=draw(60,32,c=>{
  for(let x=12;x<50;x++){const y=13+Math.round(Math.sin((x-12)/38*Math.PI)*-4);c.block(x,y,1,2,BONE[2]);if(x%4===0){c.set(x,y-1,BONE[3]);c.set(x,y+2,BONE[1]);}}
  for(let i=0;i<6;i++){
    const x=19+i*5,top=13+Math.round(Math.sin((x-12)/38*Math.PI)*-4)+2,long=12-Math.abs(i-2)*1.5;
    for(let k=0;k<=long;k++){const t=k/long,bend=Math.round(Math.sin(t*2.4)*5);c.set(x-bend,top+k,BONE[2]);c.set(x-bend+1,top+k,BONE[1]);if(i%2===0&&k<long-2)c.set(x-bend+3,top+k-2,BONE[0]);}
  }
  // The skull lies on its jaw, mouth open.
  c.blob(10,19,8,6,[BONE[0],BONE[1],BONE[2],BONE[3]],4,.04);
  c.block(1,21,9,4,BONE[2]);c.block(2,28,12,2,BONE[1]);c.block(12,24,2,5,BONE[1]);
  for(let x=2;x<11;x+=2){c.set(x,25,BONE[3]);c.set(x+1,27,BONE[3]);}
  c.block(9,16,3,3,OUT);c.set(3,22,OUT);
  for(let i=0;i<9;i++)c.set(49+i,14+Math.round(i*i/8),BONE[i<5?2:1]),c.set(49+i,15+Math.round(i*i/8),BONE[1]);
});

/** A carved head, half taken by moss. */
const idol=draw(28,36,c=>{
  c.block(4,30,20,5,STONE[1]);c.block(4,30,20,1,STONE[3]);
  c.block(6,8,16,22,STONE[2]);c.block(6,8,3,22,STONE[3]);c.block(19,8,3,22,STONE[1]);
  c.block(3,3,22,6,STONE[2]);c.block(3,3,22,1,STONE[4]);c.block(3,8,22,1,STONE[0]);
  for(let x=5;x<23;x+=4){c.block(x,5,2,2,STONE[0]);c.set(x+2,0+2,STONE[3]);c.block(x,1,2,2,STONE[2]);}
  // Heavy brow, hollow eyes with a little green fire in them, a broad nose and bared teeth.
  c.block(7,13,14,2,STONE[4]);
  for(const x of [8,16]){c.block(x,15,4,3,STONE[0]);c.block(x+1,16,2,1,'#8cf0a0');}
  c.block(12,14,4,8,STONE[3]);c.block(11,20,6,2,STONE[3]);c.set(11,22,STONE[0]);c.set(16,22,STONE[0]);
  c.block(8,24,12,4,STONE[0]);for(let x=9;x<20;x+=2){c.set(x,24,STONE[4]);c.set(x+1,27,STONE[4]);}
  c.block(2,11,3,9,STONE[1]);c.block(23,11,3,9,STONE[1]);
  c.blob(7,6,6,3,[LEAF[0],LEAF[1],LEAF[2],LEAF[3]],7,.4);c.blob(20,29,6,3,[LEAF[0],LEAF[1],LEAF[2],LEAF[3]],9,.4);
  for(let i=0;i<9;i++)c.set(6+(i>4?1:0),8+i,LEAF[2]);
});

/** Creepers to hang down a wall. */
const vine=seed=>draw(16,20,c=>{
  c.block(1,1,14,2,LEAF[1]);
  for(let s=0;s<4;s++){
    const x=2+s*4+Math.floor(noise(seed,s)*2),long=6+Math.floor(noise(s,seed)*12);
    for(let i=0;i<long;i++){
      const at=x+Math.round(Math.sin(i*.6+s+seed));
      c.set(at,2+i,LEAF[2]);
      if(i%3===1)c.set(at+(i%6<3?1:-1),2+i,LEAF[3+(noise(at,i)<.2?1:0)]);
    }
  }
});

/** A weathered canvas ridge tent: the gable turned this way, its flap tied back. */
const tent=draw(48,36,c=>{
  const CANVAS=['#56432c','#7d6541','#a98c5e','#cbb080'];
  // Fill between two edges, row by row.
  const slope=(y,[ax,ay],[bx,by])=>ax+(bx-ax)*(y-ay)/(by-ay);
  for(let y=4;y<=33;y++){
    const left=slope(y,[17,4],[2,33]),right=slope(y,[17,4],[30,33]);
    for(let x=Math.round(left);x<=right;x++)c.set(x,y,CANVAS[x<left+2?3:noise(x>>1,y>>2,31)<.12?1:2]);
  }
  // The long side runs back from the ridge, in shade.
  for(let x=17;x<=46;x++){
    const top=x<=36?4+(x-17)*4/19+Math.sin((x-17)/19*Math.PI)*1.6:slope(x,[8,36],[29,46]);
    const foot=x<=30?slope(x,[4,17],[33,30]):33-(x-30)*4/16;
    for(let y=Math.round(top);y<=foot;y++)c.set(x,y,CANVAS[y<=top+1?2:(x+Math.floor(y/3))%9===0||noise(x>>2,y>>2,32)<.14?0:1]);
  }
  for(let y=4;y<=33;y++)c.set(slope(y,[17,4],[30,33]),y,CANVAS[0]);
  for(let y=14;y<=33;y++){
    const half=(y-14)*.33;
    for(let x=Math.round(16.5-half);x<=16.5+half;x++)c.set(x,y,'#1c1410');
    c.set(16.5+half+1,y,CANVAS[3]);c.set(16.5+half+2,y,CANVAS[1]);
  }
  // Poles, a red pennant and the hem.
  c.block(16,0,2,6,BARK[2]);c.block(18,0,7,2,'#b33a34');c.block(18,2,4,1,'#8a2a28');
  c.block(36,6,2,4,BARK[1]);
  c.block(2,33,29,1,CANVAS[0]);
});

let made=null;
export function jungleSprites(){
  return made??={
    palm:palm(7,40,1),palmtall:palm(-5,50,2),treefern,giant:giant(1),giant2:giant(4),cycad,fern,broadleaf,
    tallgrass:grass(18,16,OLIVE,3),tuft:grass(12,10,LEAF,8),bloom,ribs,idol,tent,vine:vine(1),vine2:vine(5),
  };
}
