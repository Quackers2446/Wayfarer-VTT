// Out in the country, what the party has walked near enough to see: one bit for every four squares by four,
// kept as hex in the room's story, so a whole vale costs under a thousand characters.
const TILE=4;
/** How far off the ground is taken in by someone passing, in squares. */
export const SIGHT=12;

const shape=area=>({across:Math.ceil(area.floor.cols/TILE),down:Math.ceil(area.floor.rows/TILE)});

/** Marks the ground round each of `spots` ({x,y}) as seen. `state` is the room's story.wilds. */
export function markSeen(state,area,spots){
  const {across,down}=shape(area),length=Math.ceil(across*down/4);
  const kept=(state.seen??={})[area.key];
  const nibbles=Array.from({length},(_,i)=>parseInt(kept?.[i]??'0',16)||0);
  let fresh=false;
  for(const {x,y} of spots){
    if(!Number.isFinite(x)||!Number.isFinite(y))continue;
    const reach=Math.ceil(SIGHT/TILE),tx=Math.floor(x/TILE),tz=Math.floor(y/TILE);
    for(let v=Math.max(0,tz-reach);v<=Math.min(down-1,tz+reach);v++)for(let u=Math.max(0,tx-reach);u<=Math.min(across-1,tx+reach);u++){
      if(Math.hypot((u+.5)*TILE-x-.5,(v+.5)*TILE-y-.5)>SIGHT)continue;
      const at=v*across+u,bit=1<<(at%4);
      if(!(nibbles[at>>2]&bit)){nibbles[at>>2]|=bit;fresh=true;}
    }
  }
  if(fresh)state.seen[area.key]=nibbles.map(value=>value.toString(16)).join('');
}

/**
 * The ground of an area the party knows, as tiles: {across,down,size,has(u,v),at(x,z),key}. Besides what has
 * been walked, it takes in the home ground everyone knows (`area.known`), the places already in the journal,
 * and `around`: circles ({x,z,r}) somebody is looking over right now.
 */
export function knownGround(state,area,around=[]){
  const {across,down}=shape(area),kept=state?.seen?.[area.key]??'';
  const walked=new Set(state?.places??[]);
  const circles=[...area.known??[],...around,...area.floor.rooms.filter(room=>walked.has(room.name))
    .map(room=>({x:room.x+room.w/2,z:room.z+room.d/2,r:Math.min(room.w,room.d)/2+4}))];
  const tiles=new Uint8Array(across*down);
  for(let v=0;v<down;v++)for(let u=0;u<across;u++){
    const at=v*across+u,x=(u+.5)*TILE,z=(v+.5)*TILE;
    if((parseInt(kept[at>>2]??'0',16)>>(at%4)&1)||circles.some(spot=>Math.hypot(x-spot.x,z-spot.z)<=spot.r))tiles[at]=1;
  }
  return {across,down,size:TILE,tiles,key:kept+':'+circles.map(spot=>Math.round(spot.x/TILE)+','+Math.round(spot.z/TILE)).join(' '),
    at:(x,z)=>x>=0&&z>=0&&x<area.floor.cols&&z<area.floor.rows&&tiles[Math.floor(z/TILE)*across+Math.floor(x/TILE)]===1};
}
