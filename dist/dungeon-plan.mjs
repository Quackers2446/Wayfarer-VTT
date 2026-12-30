// The dungeon drawn from straight above: the builder's plan view, its small pictures and the marks it
// lays on the floor of the 2.5D view.
import {doorSquares,isFloor,monsterCells,startSquare} from './custom-dungeon.mjs';

export const FLOOR_TONES={keep:'#c9bd9c',underdark:'#a79ab8',forge:'#c89c80',frost:'#b9d2df',crystal:'#b4c2e8',jungle:'#a3bf7e',tavern:'#c6a272'};
export const SIDE_TONES={hostile:'#e0654f',party:'#5aa0ff',neutral:'#c9c4b0'};
const CHEST_TONES={wooden:'#9a6a36',iron:'#7d868c',gilded:'#e0a82e'};
const WAYS={n:[0,-1],e:[1,0],s:[0,1],w:[-1,0]};

/** An arrow across a stair square, pointing the way it climbs. */
function climbArrow(context,s,{x,z,way},tone){
  const [dx,dz]=WAYS[way]??WAYS.n,cx=(x+.5)*s,cz=(z+.5)*s;
  context.strokeStyle=tone;context.lineWidth=Math.max(1.5,s/10);context.beginPath();
  context.moveTo(cx-dx*s*.3,cz-dz*s*.3);context.lineTo(cx+dx*s*.3,cz+dz*s*.3);
  context.moveTo(cx+dx*s*.06-dz*s*.2,cz+dz*s*.06+dx*s*.2);context.lineTo(cx+dx*s*.3,cz+dz*s*.3);
  context.lineTo(cx+dx*s*.06+dz*s*.2,cz+dz*s*.06-dx*s*.2);
  context.stroke();
}

/** A trap is marked wherever the builder looks, since the board only shows players one they have found. */
function trapMark(context,s,{x,z,kind}){
  const tone={flame:'#ff8a3d',poison:'#8ddc5a'}[kind]??'#ff5d5d';
  context.save();
  context.strokeStyle=tone;context.lineWidth=Math.max(1.5,s/12);context.setLineDash([s/6,s/8]);
  context.strokeRect((x+.1)*s,(z+.1)*s,s*.8,s*.8);
  context.setLineDash([]);context.fillStyle=tone;context.beginPath();
  context.moveTo((x+.5)*s,(z+.26)*s);context.lineTo((x+.74)*s,(z+.7)*s);context.lineTo((x+.26)*s,(z+.7)*s);context.fill();
  context.fillStyle='#1b130f';context.fillRect((x+.47)*s,(z+.42)*s,s*.06,s*.15);context.fillRect((x+.47)*s,(z+.61)*s,s*.06,s*.05);
  context.restore();
}

const GHOSTS={add:['#7fe39a55','#9dffb8'],remove:['#ff8a6a55','#ffac8f'],bad:['#ff3b3b66','#ff6b6b'],move:['#ffd75e44','#ffd75e']};

const initials=name=>name.replace(/ \([^)]*\)$/,'').split(/\s+/).map(word=>word[0]).join('').slice(0,2).toUpperCase();

function outline(context,cells,s,width){
  const set=new Set(cells.map(([x,z])=>x+':'+z));
  context.lineWidth=width;context.beginPath();
  for(const [x,z] of cells){
    if(!set.has(x+':'+(z-1))){context.moveTo(x*s,z*s);context.lineTo((x+1)*s,z*s);}
    if(!set.has(x+':'+(z+1))){context.moveTo(x*s,(z+1)*s);context.lineTo((x+1)*s,(z+1)*s);}
    if(!set.has((x-1)+':'+z)){context.moveTo(x*s,z*s);context.lineTo(x*s,(z+1)*s);}
    if(!set.has((x+1)+':'+z)){context.moveTo((x+1)*s,z*s);context.lineTo((x+1)*s,(z+1)*s);}
  }
  context.stroke();
}

/** The marks over either view, at `s` pixels to a square: grid, party start, creatures' bases and the ghost. */
export function paintMarks(context,s,{dungeon,ghost,lost=[],chosen,flat=false}){
  const {cols,rows}=dungeon;
  context.lineWidth=Math.max(1,s/24);
  // Standing up, the grid over undug rock is only a whisper, and the dug floor carries the clear one.
  context.strokeStyle=flat?'#00000026':'#9fc3ae0b';context.beginPath();
  for(let x=0;x<=cols;x++){context.moveTo(x*s,0);context.lineTo(x*s,rows*s);}
  for(let z=0;z<=rows;z++){context.moveTo(0,z*s);context.lineTo(cols*s,z*s);}
  context.stroke();
  if(!flat){
    context.strokeStyle='#9fc3ae1c';context.beginPath();
    for(let z=0;z<rows;z++)for(let x=0;x<cols;x++)if(isFloor(dungeon,x,z))context.rect(x*s,z*s,s,s);
    context.stroke();
  }
  context.strokeStyle='#e8cc8b99';context.lineWidth=Math.max(2,s/10);context.strokeRect(0,0,cols*s,rows*s);

  context.fillStyle='#ff4d4d4d';
  for(const [x,z] of lost)context.fillRect(x*s,z*s,s,s);

  const start=startSquare(dungeon);
  if(start){
    const [x,z]=start;
    context.fillStyle=dungeon.start?'#35d07a66':'#35d07a33';context.strokeStyle='#6dffac';context.lineWidth=Math.max(2,s/10);
    context.beginPath();context.arc((x+.5)*s,(z+.5)*s,s*.4,0,Math.PI*2);context.fill();context.stroke();
    // A pennant, so it reads as where the party comes in.
    context.fillStyle='#eafff2';context.beginPath();
    context.moveTo((x+.38)*s,(z+.24)*s);context.lineTo((x+.75)*s,(z+.38)*s);context.lineTo((x+.38)*s,(z+.52)*s);context.fill();
    context.fillRect((x+.33)*s,(z+.22)*s,s*.08,s*.56);
  }

  for(const monster of dungeon.monsters??[]){
    const wide=Math.sqrt(monsterCells(monster).length),tone=SIDE_TONES[monster.side]??SIDE_TONES.hostile;
    context.save();
    context.strokeStyle=tone;context.fillStyle=tone+(flat?'55':'1f');context.lineWidth=Math.max(1.5,s/14);
    if(monster.hidden)context.setLineDash([s/5,s/7]);
    context.beginPath();context.arc((monster.x+wide/2)*s,(monster.z+wide/2)*s,wide*s*.45,0,Math.PI*2);context.fill();context.stroke();
    if(flat){
      context.fillStyle='#1b130f';context.font='800 '+Math.round(s*wide*.38)+'px system-ui';context.textAlign='center';context.textBaseline='middle';
      context.fillText(initials(monster.name),(monster.x+wide/2)*s,(monster.z+wide/2)*s+s*.02);
    }
    context.restore();
  }

  for(const trap of dungeon.traps??[])trapMark(context,s,trap);

  if(chosen?.length){context.strokeStyle='#ffd75e';outline(context,chosen,s,Math.max(3,s/7));}
  if(ghost?.cells.length){
    const [fill,line]=GHOSTS[ghost.tone]??GHOSTS.add;
    context.fillStyle=fill;
    for(const [x,z] of ghost.cells)context.fillRect(x*s,z*s,s,s);
    context.strokeStyle=line;outline(context,ghost.cells,s,Math.max(2,s/10));
    for(const cell of ghost.stairs??[])climbArrow(context,s,cell,'#0b3b1f');
    if(ghost.door){
      const {x,z,turned}=ghost.door;context.fillStyle=line;
      if(turned)context.fillRect(x*s-s*.12,z*s,s*.24,2*s);else context.fillRect(x*s,z*s-s*.12,2*s,s*.24);
    }
  }
}

/** How each piece looks from above: a shape and its colour, readable when a square is only a few pixels. */
const PIECES={barrel:['disc','#8b5a2b'],crate:['box','#9a6a36'],table:['wide','#7a4a24'],rack:['wide','#5f6b72'],coffin:['long','#5b4a63'],
  pillar:['disc','#6d7672'],brazier:['disc','#f08a24'],fountain:['ring','#3f8fd0'],shrine:['diamond','#4a78c2'],
  nest:['ring','#8a6ad0'],wyrm:['diamond','#cfe8ff'],elder:['diamond','#ffffff'],shards:['diamond','#4fb3b0'],obelisk:['long','#4fb3b0'],
  bones:['dots','#efe8d6'],rubble:['dots','#6b6357'],candles:['dots','#ffd75e'],coins:['dots','#e0a82e'],pot:['disc','#a4553a'],statue:['disc','#9aa39d'],water:['fill','#3d7699'],tree:['disc','#3f7a3a'],tent:['diamond','#c9a56a'],paving:['fill','#9b977f'],idol:['diamond','#7b8169'],ribs:['dots','#d3c9a6'],chasm:['fill','#120d16'],rootstone:['diamond','#b03050']};

function paintPiece(context,s,kind,x,z){
  const [shape,tone]=PIECES[kind]??['box','#7a5230'],cx=(x+.5)*s,cz=(z+.5)*s;
  context.fillStyle=context.strokeStyle=tone;context.beginPath();
  if(shape==='fill')context.fillRect(x*s,z*s,s+.5,s+.5);
  else if(shape==='disc'){context.arc(cx,cz,s*.34,0,Math.PI*2);context.fill();}
  else if(shape==='ring'){context.lineWidth=Math.max(1,s*.18);context.arc(cx,cz,s*.3,0,Math.PI*2);context.stroke();}
  else if(shape==='diamond'){context.moveTo(cx,cz-s*.42);context.lineTo(cx+s*.34,cz);context.lineTo(cx,cz+s*.42);context.lineTo(cx-s*.34,cz);context.fill();}
  else if(shape==='dots')for(const [dx,dz] of [[-.2,-.12],[.18,-.02],[-.04,.22]])context.fillRect(cx+dx*s-s*.09,cz+dz*s-s*.09,s*.18,s*.18);
  else{
    const [w,d]={box:[.62,.62],wide:[.84,.52],long:[.46,.86]}[shape];
    context.fillRect(cx-w*s/2,cz-d*s/2,w*s,d*s);
  }
}

/** The drawing itself from above. */
export function paintDrawing(context,s,dungeon){
  context.fillStyle='#141b17';context.fillRect(0,0,dungeon.cols*s,dungeon.rows*s);
  const tone=FLOOR_TONES[dungeon.style]??FLOOR_TONES.keep;
  for(let z=0;z<dungeon.rows;z++)for(let x=0;x<dungeon.cols;x++){
    if(isFloor(dungeon,x,z)){context.fillStyle=tone;context.fillRect(x*s,z*s,s+.5,s+.5);}
    else if([[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]].some(([dx,dz])=>isFloor(dungeon,x+dx,z+dz))){
      context.fillStyle='#4a544c';context.fillRect(x*s,z*s,s+.5,s+.5);
    }
  }
  for(const platform of dungeon.platforms??[]){
    const heights=new Map(platform.cells.map(cell=>[cell.x+':'+cell.z,cell.ft]));
    for(const cell of platform.cells){
      const {x,z,ft,way}=cell;
      context.fillStyle='rgba(74,56,128,'+Math.min(.65,.12+ft/32)+')';context.fillRect(x*s,z*s,s+.5,s+.5);
      // A dark lip along every edge that drops.
      context.fillStyle='#2a1d4d';
      const lip=Math.max(1,s*.1),lower=(a,b)=>(heights.get(a+':'+b)??0)<ft-4;
      if(!way){
        if(lower(x,z+1))context.fillRect(x*s,(z+1)*s-lip,s,lip);
        if(lower(x+1,z))context.fillRect((x+1)*s-lip,z*s,lip,s);
        if(lower(x,z-1))context.fillRect(x*s,z*s,s,lip);
        if(lower(x-1,z))context.fillRect(x*s,z*s,lip,s);
        if(s>=16&&platform.kind!=='bridge'){
          context.fillStyle='#1c1233aa';context.font='700 '+Math.round(s*.34)+'px system-ui';context.textAlign='center';context.textBaseline='middle';
          context.fillText(String(ft),(x+.5)*s,(z+.52)*s);
        }
      }else climbArrow(context,s,cell,'#2a1d4d');
    }
  }
  for(const {x,z,grade,mimic} of dungeon.chests??[]){
    context.fillStyle='#2a1a0c';context.fillRect((x+.14)*s,(z+.24)*s,s*.72,s*.54);
    context.fillStyle=CHEST_TONES[grade]??CHEST_TONES.wooden;context.fillRect((x+.2)*s,(z+.3)*s,s*.6,s*.42);
    context.fillStyle=mimic?'#ff5d5d':'#ffe08a';context.fillRect((x+.44)*s,(z+.42)*s,s*.12,s*.18);
  }
  for(const {kind,x,z} of dungeon.props)paintPiece(context,s,kind,x,z);
  for(const door of dungeon.doors){
    const long=doorSquares(door).length*s;
    context.fillStyle=door.secret?'#c2352b':door.window?'#8fd0ee':'#8a5a2b';
    if(door.turned)context.fillRect(door.x*s-s*.14,door.z*s,s*.28,long);
    else context.fillRect(door.x*s,door.z*s-s*.14,long,s*.28);
    if(door.secret&&s>=10){
      context.fillStyle='#fff';context.font='700 '+Math.round(s*.8)+'px system-ui';context.textAlign='center';context.textBaseline='middle';
      context.fillText('S',door.turned?door.x*s:door.x*s+long/2,door.turned?door.z*s+long/2:door.z*s);
    }
  }
  for(const torch of dungeon.torches){
    context.fillStyle='#ffb347';context.beginPath();
    context.arc((torch.x+.5+torch.dx*.34)*s,(torch.z+.5+torch.dz*.34)*s,s*.17,0,Math.PI*2);context.fill();
  }
}

/** A small picture of a whole dungeon, for the list of maps. */
export function miniature(canvas,dungeon,width=200,height=130){
  const s=Math.min(width/dungeon.cols,height/dungeon.rows);
  canvas.width=Math.round(dungeon.cols*s);canvas.height=Math.round(dungeon.rows*s);
  const context=canvas.getContext('2d');
  paintDrawing(context,s,dungeon);
  for(const chest of dungeon.chests??[]){
    context.fillStyle='#ffd75e';context.fillRect(chest.x*s,chest.z*s,Math.max(2,s),Math.max(2,s));
  }
  for(const monster of dungeon.monsters??[]){
    context.fillStyle=SIDE_TONES[monster.side]??SIDE_TONES.hostile;
    context.fillRect(monster.x*s,monster.z*s,Math.max(2,s),Math.max(2,s));
  }
  return canvas;
}

/** The same controls as the 2.5D view, on a plain canvas. */
export function createPlanView(host,{marks,held}){
  const canvas=document.createElement('canvas');canvas.className='dbx-canvas';
  host.prepend(canvas);
  let dungeon=null,cx=0,cz=0,scale=22,alive=true,frame=0,last=performance.now();
  const width=()=>host.clientWidth,height=()=>host.clientHeight;
  function repaint(){
    if(!alive||!dungeon)return;
    const ratio=devicePixelRatio||1;
    if(canvas.width!==Math.round(width()*ratio)||canvas.height!==Math.round(height()*ratio)){
      canvas.width=Math.round(width()*ratio);canvas.height=Math.round(height()*ratio);
    }
    const context=canvas.getContext('2d');
    context.setTransform(ratio,0,0,ratio,0,0);context.clearRect(0,0,width(),height());
    context.translate(width()/2-cx*scale,height()/2-cz*scale);
    context.imageSmoothingEnabled=false;
    paintDrawing(context,scale,dungeon);
    paintMarks(context,scale,{...marks(),flat:true});
  }
  function fit(){
    if(!dungeon)return;
    scale=Math.max(5,Math.min(40,Math.min(width()/(dungeon.cols+2),height()/(dungeon.rows+2))));
    cx=dungeon.cols/2;cz=dungeon.rows/2;repaint();
  }
  const observer=new ResizeObserver(repaint);observer.observe(host);
  const point=(clientX,clientY)=>{
    const box=canvas.getBoundingClientRect();
    return [cx+(clientX-box.left-box.width/2)/scale,cz+(clientY-box.top-box.height/2)/scale];
  };
  const down=(...codes)=>codes.some(code=>held.has(code));
  function tick(now){
    if(!alive)return;
    const dt=Math.min(.05,(now-last)/1000);last=now;
    const right=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'),lower=down('KeyS','ArrowDown')-down('KeyW','ArrowUp');
    if(right||lower){cx+=right*600*dt/scale;cz+=lower*600*dt/scale;repaint();}
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
  return {
    kind:'plan',repaint,fit,
    show(next,{reframe=false}={}){const first=!dungeon;dungeon=next;if(first||reframe)fit();else repaint();return Promise.resolve();},
    pick(clientX,clientY){const [x,z]=point(clientX,clientY);return {x:Math.floor(x),z:Math.floor(z)};},
    pan(dx,dy){cx-=dx/scale;cz-=dy/scale;repaint();},
    zoomAt(factor,clientX,clientY){
      const [x,z]=point(clientX,clientY);
      const next=Math.max(4,Math.min(80,scale*factor)),kept=scale/next;
      cx=x+(cx-x)*kept;cz=z+(cz-z)*kept;scale=next;repaint();
    },
    turn(){},walk:()=>false,walking:()=>false,look(){},
    center:()=>({x:cx,z:cz,zoom:scale}),
    lookAt(x,z){cx=x;cz=z;repaint();},
    destroy(){alive=false;cancelAnimationFrame(frame);observer.disconnect();canvas.remove();},
  };
}
