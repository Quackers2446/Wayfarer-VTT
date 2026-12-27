// Walking outside a fight: a body with a little weight that moves freely over the floor. The rules still
// deal in squares, so each frame reports the squares newly reached for the game to act on. Positions are
// on the same footing as actor.x and actor.y: a whole number is the middle of that square.

/** Squares a second at a full walk. */
export const TOP_SPEED=4.6;
/** How quickly speed is gathered and shed, per second. Shedding is slower: that is the glide. */
const START=11,STOP=7.5,STILL=.3;
/** How far from the middle of its square a body gets before something shut beside it stops it. */
export const BODY=.16;
/** Past this far from the middle, a body is on the next square. A little over half, so it cannot flicker. */
const OVER=.55;
const STRIDE=.05;

export function freeWalk(position,square={x:Math.round(position.x),y:Math.round(position.y)}){
  return {x:position.x,y:position.y,vx:0,vy:0,square:{x:square.x,y:square.y}};
}

const along=(square,axis,side)=>({...square,[axis]:square[axis]+side});

/**
 * Move `walk` on by `dt` seconds toward `input`, any length of direction. `open(from,to)` says whether
 * one square leads to the next. Returns the squares entered, in order.
 */
export function walkFrame(walk,input,dt,open){
  const entered=[];
  // A slow frame is walked in short strides, so the pace does not depend on how fast the board draws.
  // After a long stall, only the last of it counts: nobody is flung across the room.
  for(let left=Math.min(dt,.25);left>1e-9;left-=STRIDE)entered.push(...stride(walk,input,Math.min(left,STRIDE),open));
  return entered;
}

function stride(walk,input,dt,open){
  const length=Math.hypot(input.x,input.y),pushing=length>1e-6;
  const keen=1-Math.exp(-(pushing?START:STOP)*dt);
  walk.vx+=((pushing?input.x/length*TOP_SPEED:0)-walk.vx)*keen;
  walk.vy+=((pushing?input.y/length*TOP_SPEED:0)-walk.vy)*keen;
  if(!pushing&&Math.hypot(walk.vx,walk.vy)<STILL)walk.vx=walk.vy=0;
  const entered=[];
  for(const [axis,other,speed] of [['x','y','vx'],['y','x','vy']]){
    const way=Math.sign(walk[speed]);
    if(!way)continue;
    let next=walk[axis]+walk[speed]*dt;
    if((next-walk.square[axis])*way>BODY&&!open(walk.square,along(walk.square,axis,way))){
      // Stop short of it, without yanking back a body that is already further over.
      const limit=walk.square[axis]+way*BODY;
      next=way>0?Math.max(walk[axis],limit):Math.min(walk[axis],limit);
      // Clipping the edge of a doorway or a corner: ease round it instead of standing against it. Only
      // while walking into it: a body coasting to a stop is never pushed off its line.
      const off=walk[other]-walk.square[other],side=Math.sign(off);
      if(pushing&&Math.abs(off)>.08){
        const beside=along(walk.square,other,side);
        if(open(walk.square,beside)&&open(beside,along(beside,axis,way))){
          walk[other]+=side*TOP_SPEED*.6*dt;
          cross(walk,other,open,entered);
        }
      }
      walk[speed]=0;
    }
    walk[axis]=next;
    cross(walk,axis,open,entered);
  }
  // Coasting, it gives way no faster than half the pace it still has, so it never lurches as it stops.
  keepClear(walk,pushing?3*dt:Math.min(3,Math.hypot(walk.vx,walk.vy)/2)*dt,open);
  return entered;
}

/** Far enough over on this axis to be on the next square along it. */
function cross(walk,axis,open,entered){
  const off=walk[axis]-walk.square[axis];
  if(Math.abs(off)<=OVER)return;
  const ahead=along(walk.square,axis,Math.sign(off));
  if(open(walk.square,ahead)){walk.square=ahead;entered.push({...ahead});}
}

/** Slide off anything shut that the body has come to overlap, say by rounding a corner. */
function keepClear(walk,ease,open){
  const off={x:walk.x-walk.square.x,y:walk.y-walk.square.y};
  const pull=axis=>{
    const over=Math.abs(off[axis])-BODY;
    if(over>0)walk[axis]-=Math.sign(off[axis])*Math.min(over,ease);
  };
  const shut=axis=>Math.abs(off[axis])>BODY&&!open(walk.square,along(walk.square,axis,Math.sign(off[axis])));
  const x=shut('x'),y=shut('y');
  if(x)pull('x');
  if(y)pull('y');
  // Open to both sides but not to the corner between them.
  if(!x&&!y&&Math.abs(off.x)>BODY&&Math.abs(off.y)>BODY){
    const side=along(walk.square,'x',Math.sign(off.x));
    if(!open(side,along(side,'y',Math.sign(off.y))))pull(Math.abs(off.x)<Math.abs(off.y)?'x':'y');
  }
}

/** Whether the body has come to rest. */
export const atRest=walk=>!walk.vx&&!walk.vy;
