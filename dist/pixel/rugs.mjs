// The tavern's round rugs, each its own handmade thing: a ship's wheel, a coil of rope, a compass rose and a rag rug.
// Drawn dot by dot so the edge is a little uneven and nothing is a clean machine-made ring.
const hash=(a,b=0)=>{let n=Math.imul(a+1,374761393)^Math.imul(b+1,668265263);n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296;};
const channels=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
const toHex=values=>'#'+values.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
/** A colour made lighter (above 1) or darker (below 1). */
export const shade=(color,by)=>toHex(channels(color).map(v=>by>1?v+(255-v)*(by-1):v*by));
const blend=(a,b,t)=>toHex(channels(a).map((v,i)=>v+(channels(b)[i]-v)*t));

const DESIGNS={
  // A ship's wheel: spokes with handles out past the rim, on a field of its own.
  wheel({rho,turn,x,y,x0,y0},[ground,field,thread]){
    const eighth=(turn*8)%1,off=Math.min(eighth,1-eighth)/8,across=rho*Math.sin(off*Math.PI*2),brass=shade(thread,.8);
    if(rho<.09)return ground;
    if(rho<.17)return thread;
    if(across<.045&&rho<.98&&rho>.17)return rho>.8&&across<.075?brass:thread;
    if(rho>.72&&rho<.8)return thread;
    if(rho>=.8&&rho<.85)return brass;
    if(rho>.89&&rho<.93&&Math.floor(turn*64)%2===0)return thread;
    return rho<.72?field:ground;
  },
  // A coil of rope laid round and round, the twist showing as slanting dashes.
  rope({rho,turn},[ground,field,thread]){
    const phase=rho*5.2+turn,band=Math.floor(phase),inside=phase-band;
    if(inside<.1)return shade(ground,.55);
    if(inside<.28)return thread;
    const twist=Math.floor(turn*(26+band*7)+inside*3.5)%2===0;
    if(inside>.88)return shade(field,.7);
    return twist?field:shade(field,.82);
  },
  // A compass rose: four long points, four short ones and a ring round them.
  compass({rho,x,y},[ground,field,thread]){
    const ax=Math.abs(x),ay=Math.abs(y),u=Math.abs(x+y)/Math.SQRT2,v=Math.abs(x-y)/Math.SQRT2;
    if(rho<.08)return ground;
    const long=ay<(.84-ax)*.22&&ax<.84?(y<0||x<0?thread:shade(thread,.72)):ax<(.84-ay)*.22&&ay<.84?(x<0||y<0?thread:shade(thread,.72)):null;
    // North is the only point in a colour of its own.
    if(y<0&&ax<(.84-ay)*.22&&ay<.84)return '#b4493c';
    if(long)return long;
    const short=v<(.52-u)*.2&&u<.52?ground:u<(.52-v)*.2&&v<.52?ground:null;
    if(short)return shade(field,1.35);
    if(rho>.56&&rho<.6)return thread;
    if(rho>.89&&rho<.93)return thread;
    return rho<.86?field:ground;
  },
  // A rag rug braided from scraps: rings of cloth, each a different leftover.
  rag({rho,turn},[ground,field,thread]){
    const scraps=[ground,field,thread,shade(thread,.7),'#cfc3a4','#7a3b3b',shade(field,1.3)];
    const ring=Math.floor(rho*8.4),inside=rho*8.4-ring;
    if(rho<.1)return thread;
    if(inside<.16)return shade(ground,.6);
    const piece=Math.floor(turn*(9+ring*5)+ring*.41);
    let colour=scraps[Math.floor(hash(piece,ring)*scraps.length)];
    // A worn place where the chairs scrape: the colours have faded and the dots wear thin.
    if(Math.abs(turn-.62)<.07&&rho>.35&&rho<.85&&hash(Math.floor(turn*480),Math.floor(rho*40))<.55)colour=blend(colour,'#cfc3a4',.45);
    return colour;
  },
};

/** Paint a round rug of this design on a canvas of w by h dots; the rest stays clear. */
export function paintRoundRug(c,width,depth,design,palette,seed=1){
  const paint=DESIGNS[design];
  for(let py=0;py<depth;py++)for(let px=0;px<width;px++){
    const x=(px+.5-width/2)/(width/2),y=(py+.5-depth/2)/(depth/2),rho=Math.hypot(x,y),turn=(Math.atan2(y,x)/(Math.PI*2)+1)%1;
    // The edge wobbles a little, as a hand-made one does.
    const edge=.985-.045*hash(Math.floor(turn*44),seed);
    if(rho>edge)continue;
    let colour=paint?paint({rho,turn,x,y},palette):palette[Math.floor(rho*4)%3];
    // A darker line round the edge keeps the rug from melting into the boards.
    if(rho>edge-.06)colour=shade(colour,.62);
    c.fillStyle=colour;c.fillRect(px,py,1,1);
  }
}
export const ROUND_RUG_DESIGNS=Object.keys(DESIGNS);
