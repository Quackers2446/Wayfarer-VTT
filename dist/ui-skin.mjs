// A second look for the game's chrome: carved wood, brass corners and parchment, drawn as pixel art.
// The pictures are painted here from the display theme's colours, so every theme keeps its own tint and there
// are no image files to licence. `skin-carved.css` says where each one goes. A trial, chosen per device.
import {readThemePreference} from './theme.mjs';

const KEY='wayfarer-ui-skin';
let chosen=null;
export function skinChosen(){
  if(chosen)return chosen;
  try{return chosen=localStorage.getItem(KEY)==='carved'?'carved':'plain';}catch{return chosen='plain';}
}
export function chooseSkin(next){
  chosen=next==='carved'?'carved':'plain';
  try{localStorage.setItem(KEY,chosen);}catch{}
  wear(readThemePreference().colors);
}

const channels=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
/** `a` with a share `t` of `b` mixed in. */
export const mix=(a,b,t)=>{
  const from=channels(a),to=channels(b);
  return '#'+from.map((v,i)=>Math.round(v+(to[i]-v)*t).toString(16).padStart(2,'0')).join('');
};

export function skinPalette(colors){
  const wood=mix(colors.panel,'#5c3a1c',.76),brass=mix(colors.accent,'#b07a2a',.45),paper=mix('#e6d3a3',colors.accent,.14);
  return {
    wood,woodLight:mix(wood,'#ffe2b0',.24),woodDark:mix(wood,'#0b0502',.46),outline:mix(colors.ground,'#000000',.62),
    brass,brassLight:mix(brass,'#fff4cc',.56),brassDark:mix(brass,'#1c0f02',.52),
    iron:mix(colors.line,'#514c45',.72),leather:mix(wood,'#0b0603',.6),
    paper,paperDark:mix(paper,'#8a6432',.24),ink:mix('#2c1d0e',colors.ground,.2),
    text:mix(colors.text,'#fff1d0',.4),muted:mix(colors.text,wood,.26),wax:mix('#8a2a20',colors.accent,.1),
  };
}

// The same scatter every time, so a repaint does not make the grain crawl.
const scatter=seed=>()=>(seed=(seed*16807)%2147483647)/2147483647;

function picture(width,height,draw){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d'),dot=(colour,x,y,w=1,h=1)=>{c.fillStyle=colour;c.fillRect(x,y,w,h);};
  draw(dot);
  return 'url("'+canvas.toDataURL()+'")';
}

/** One square ring `inset` dots in from the edge: lit along the top and left, shaded along the rest. */
function ring(dot,size,inset,lit,shade=lit){
  const length=size-inset*2,far=size-1-inset;
  dot(shade,inset,far,length,1);dot(shade,far,inset,1,length);
  dot(lit,inset,inset,length-1,1);dot(lit,inset,inset,1,length-1);
}

/** A brass plate in each corner, with a rivet. */
function corners(dot,size,width,p){
  for(const [x,y] of [[1,1],[size-1-width,1],[1,size-1-width],[size-1-width,size-1-width]]){
    dot(p.brassDark,x,y,width,width);
    dot(p.brass,x,y,width-1,width-1);
    dot(p.brassLight,x+(width>3?1:0),y+(width>3?1:0));
  }
}

/** A nine-slice frame: an outline, then the given rings, with the middle left open for the surface under it. */
const frame=(p,size,rings,cornerWidth=0)=>picture(size,size,dot=>{
  ring(dot,size,0,p.outline);
  rings.forEach(([lit,shade],i)=>ring(dot,size,i+1,lit,shade));
  if(cornerWidth)corners(dot,size,cornerWidth,p);
});

function planks(p){
  return picture(64,24,dot=>{
    const roll=scatter(41),grain=[mix(p.wood,p.woodDark,.3),mix(p.wood,p.woodLight,.28)];
    dot(p.wood,0,0,64,24);
    for(let board=0;board<2;board++){
      const top=board*12,joint=board?43:13;
      for(let i=0;i<22;i++){
        const x=Math.floor(roll()*64),y=top+1+Math.floor(roll()*9),long=3+Math.floor(roll()*9),tone=grain[i%3?0:1];
        dot(tone,x,y,Math.min(long,64-x),1);
        if(x+long>64)dot(tone,0,y,x+long-64,1);
      }
      dot(grain[1],0,top,64,1);
      dot(p.woodDark,0,top+11,64,1);
      dot(p.woodDark,joint,top,1,11);dot(grain[1],joint+1,top,1,11);
      dot(p.woodDark,joint+3,top+5);
    }
  });
}

const speckled=(base,tones,seed,count)=>picture(48,48,dot=>{
  const roll=scatter(seed);
  dot(base,0,0,48,48);
  for(let i=0;i<count;i++)dot(tones[i%tones.length],Math.floor(roll()*48),Math.floor(roll()*48),1+(i%5===0),1);
});

function pictures(p){
  const shadow='rgba(0,0,0,.45)',shine='rgba(255,255,255,.09)';
  return {
    planks:planks(p),
    leather:speckled(p.leather,[mix(p.leather,p.wood,.35),mix(p.leather,'#000000',.3)],7,150),
    parchment:speckled(p.paper,[mix(p.paper,p.paperDark,.55),mix(p.paper,'#ffffff',.25)],19,130),
    // Buttons are many and some are tiny, so they get a bare bevel; brass corners are kept for the cards.
    button:frame(p,12,[[p.woodLight,p.woodDark]]),
    pressed:frame(p,12,[[p.woodDark,p.woodLight]]),
    gilt:frame(p,12,[[p.brassLight,p.brassDark]]),
    inset:frame(p,12,[[shadow,shine]]),
    slot:frame(p,12,[[p.brass,p.brassDark],[shadow,shine]]),
    'slot-lit':frame(p,12,[[p.brassLight,p.brass],[shadow,shine]]),
    'slot-on':frame(p,12,[[p.brassLight,p.brassLight],[p.brass,p.brass],[p.brassDark,p.brassDark]]),
    'slot-dull':frame(p,12,[[p.iron,mix(p.iron,'#000000',.4)],[shadow,shine]]),
    panel:frame(p,18,[[p.woodLight,p.woodDark],[p.wood,p.wood],[p.wood,p.wood],[p.woodDark,p.woodLight],[p.outline,p.outline]],5),
  };
}

let painted='';
/** Puts the chosen look on the page, repainting only when the theme's colours change. */
function wear(colors){
  if(typeof document==='undefined')return;
  const root=document.documentElement;
  if(skinChosen()!=='carved'){delete root.dataset.skin;return;}
  const stamp=JSON.stringify(colors);
  if(stamp!==painted){
    painted=stamp;
    const palette=skinPalette(colors);
    for(const [name,value] of Object.entries(palette))
      root.style.setProperty('--skin-'+name.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase()),value);
    for(const [name,value] of Object.entries(pictures(palette)))root.style.setProperty('--skin-'+name+'-art',value);
  }
  root.dataset.skin='carved';
}

export function startSkin(){
  document.addEventListener('wayfarer:theme',event=>wear(event.detail.colors));
  wear(readThemePreference().colors);
}
