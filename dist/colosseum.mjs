// The Colosseum in Bellwater, where PvP bouts are called: a walled oval just south of High Street with a sand
// floor, a gate to the street and one behind. Only which squares are what; the art is pixel/colosseum-art.mjs.
export const COLOSSEUM={x:126,z:119,w:17,d:12};
/** Who keeps it, and where they stand on the sand. */
export const MASTER={hubId:'bw-varro',x:134,z:123};
/** The floor reaches this far from the middle towards the edge (1); the stands fill the rest. */
const INNER=.68;

const cx=COLOSSEUM.x+COLOSSEUM.w/2,cz=COLOSSEUM.z+COLOSSEUM.d/2;
/** How far out a square's middle is: 0 in the centre, 1 on the oval's edge. */
const out=(x,z)=>Math.hypot((x+.5-cx)/(COLOSSEUM.w/2),(z+.5-cz)/(COLOSSEUM.d/2));
/** Anywhere within the outer wall, or in one of its gates. */
export const inColosseum=(x,z)=>Number.isInteger(x)&&Number.isInteger(z)&&out(x,z)<=1;

/**
 * {walls, sand, paving}. Each wall square says how tall it stands, in squares: the far side (north and west,
 * away from the usual eye) rises high, the near side stays low so the sand can be seen over it.
 */
export function colosseumPlan(){
  const walls=[],sand=[],paving=[];
  for(let z=COLOSSEUM.z;z<COLOSSEUM.z+COLOSSEUM.d;z++)for(let x=COLOSSEUM.x;x<COLOSSEUM.x+COLOSSEUM.w;x++){
    const far=out(x,z),gate=Math.abs(x+.5-cx)<=1;
    if(far>1){paving.push({x,z});continue;}
    if(far<=INNER||gate){sand.push({x,z,gate:far>INNER});continue;}
    const towards=-((x+.5-cx)/(COLOSSEUM.w/2)+(z+.5-cz)/(COLOSSEUM.d/2));
    const full=towards>.25?2.3:towards>-.45?1.45:.75,step=(far-INNER)/(1-INNER);
    const sides=[[1,0],[-1,0],[0,1],[0,-1]];
    walls.push({x,z,height:Math.round((.3+step*(full-.3))*20)/20,
      // Which faces look out of the building, and which way the floor lies.
      rim:sides.filter(([dx,dz])=>out(x+dx,z+dz)>1),
      floor:sides.filter(([dx,dz])=>out(x+dx,z+dz)<=INNER),
      gatepost:sides.some(([dx,dz])=>Math.abs(x+dx+.5-cx)<=1&&!dz&&out(x+dx,z+dz)>INNER),
      north:z+.5<cz,west:x+.5<cx});
  }
  return {walls,sand,paving};
}
