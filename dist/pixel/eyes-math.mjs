// The sums behind the first-person view. Pure, so the tests read the same numbers as the board.
// A yaw is a compass bearing in radians: 0 looks north (-z), a quarter turn looks east (+x).

export const QUARTER=Math.PI/2;
export const forward=yaw=>({x:Math.sin(yaw),z:-Math.cos(yaw)});
/** The nearest of the four ways to face: 0 north, 1 east, 2 south, 3 west. */
export const cardinal=yaw=>((Math.round(yaw/QUARTER)%4)+4)%4;

/** A walk given as seen by the walker ([0,-1] is ahead) turned into a walk on the grid. */
export function turnedStep([dx,dy],yaw){
  for(let i=cardinal(yaw);i>0;i--)[dx,dy]=[-dy,dx];
  return [dx||0,dy||0];
}

/** A direction for walking freely, turned with the eyes by however far they have turned. */
export function turnedWalk([dx,dy],yaw){
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  return [dx*cos-dy*sin,dx*sin+dy*cos];
}

/** How far round to the right something is from straight ahead, from -PI to PI. */
export function bearing(from,to,yaw){
  const turn=Math.atan2(to.x-from.x,-(to.z-from.z))-yaw;
  return Math.atan2(Math.sin(turn),Math.cos(turn));
}

const rock=(grid,x,z)=>(grid[z]?.[x]??'#')==='#';

/** Face the longest straight run of floor from a square, so nobody opens their eyes on a wall. */
export function openFacing(grid,x,z){
  let best=0,longest=-1;
  [[0,-1],[1,0],[0,1],[-1,0]].forEach(([dx,dz],way)=>{
    let run=0;
    while(run<12&&!rock(grid,x+dx*(run+1),z+dz*(run+1)))run++;
    if(run>longest){longest=run;best=way;}
  });
  return best*QUARTER;
}

const side=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
/** Whether nothing stands between two points: no rock, and no shut door (each a segment on the grid). */
export function lineClear(grid,from,to,shut=[]){
  for(const {x1,y1,x2,y2} of shut){
    const a={x:x1,z:y1},b={x:x2,z:y2};
    if(side(from,to,a)*side(from,to,b)<0&&side(a,b,from)*side(a,b,to)<0)return false;
  }
  const steps=Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)*8);
  // The ends are left out: whatever is looked at may itself be set into a wall.
  for(let i=1;i<steps;i++){
    const at=i/steps,x=from.x+(to.x-from.x)*at,z=from.z+(to.z-from.z)*at;
    if(Math.hypot(to.x-x,to.z-z)<.55)break;
    if(rock(grid,Math.floor(x),Math.floor(z)))return false;
  }
  return true;
}

/** A step's worth of walking: a shade longer than the key repeats, so a held key never halts between squares. */
export const STRIDE_SECONDS=.22;
/**
 * Where the eyes are this frame, from where they were (`eye`, or null to start afresh), the square the
 * walker is bound for (`goal`) and where their figure has got to (`figure`). One square straight on is
 * walked at an even pace. The figure eases in and out of every square, which seen from inside is a lurch
 * per step. Anything longer follows the figure, which keeps to the path round corners.
 */
export function walkEye(eye,goal,figure,dt){
  if(!eye)return {x:figure.x,z:figure.z,goal,left:0,pacing:false};
  let {x,z,left,pacing}=eye;
  if(goal.x!==eye.goal.x||goal.z!==eye.goal.z){
    pacing=Math.abs(goal.x-eye.goal.x)+Math.abs(goal.z-eye.goal.z)===1&&Math.hypot(goal.x-x,goal.z-z)<1.6;
    left=pacing?STRIDE_SECONDS:0;
  }
  if(!pacing)return {x:figure.x,z:figure.z,goal,left:0,pacing};
  // A frame that arrives late moves the eyes a twentieth of a second at most, not a leap.
  const slice=Math.min(dt,.05),share=left>slice?slice/left:1;
  return {x:x+(goal.x-x)*share,z:z+(goal.z-z)*share,goal,left:Math.max(0,left-slice),pacing};
}
