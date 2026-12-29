// The boats on Glasswater are real things on the water: climb in, row where you like, step out on any
// shore, and whoever is nearest can take one. Where each lies and who is in it is kept with the room.
import {VALE,BOATS,ISLE_LANDING,valeFloor,walkable,waterAt} from './wilds-map.mjs';
import {actorIsUp,canStand} from './combat.mjs';
import {recordAction} from './action-events.mjs';

/** Where each boat lies until somebody takes it, and drifts back to once nobody is near. */
export const MOORINGS=[...BOATS,{id:'isle',x:ISLE_LANDING.x-2,z:ISLE_LANDING.z+2}];
export const CREW=4;
/** How far a hero may be from a boat to climb in, and from the shore to step out, in squares. */
const REACH=2;
const planks=new Set(valeFloor.wilds.planks);
export const boatable=(x,z)=>waterAt(x,z)&&!planks.has(x+':'+z);
const apart=(x,z,u,v)=>Math.max(Math.abs(x-u),Math.abs(z-v));

const moored=mooring=>({x:mooring.x,z:mooring.z,dx:0,dz:1,crew:[]});
/** Every boat as it lies, without writing anything down. */
export const boatList=battle=>MOORINGS.map(mooring=>({id:mooring.id,...moored(mooring),...battle.story?.wilds?.boats?.[mooring.id]}));
function fleet(battle){
  const boats=((battle.story??={visited:[],rescued:false}).wilds??={}).boats??={};
  for(const mooring of MOORINGS)boats[mooring.id]??=moored(mooring);
  return boats;
}
/** The boat a hero is sitting in, or null. A hero moved off it by anything else is no longer aboard. */
export function boatOf(battle,actor){
  const boat=actor?.aboard&&battle.story?.wilds?.boats?.[actor.aboard];
  return boat&&actor.sceneKey===VALE&&boat.crew.includes(actor.id)&&actor.x===boat.x&&actor.y===boat.z?boat:null;
}
export const crewOf=(battle,boat)=>boat.crew.map(id=>battle.actors.find(actor=>actor.id===id)).filter(Boolean);
/** A boat with a seat free, close enough to climb into. */
export const boatBeside=(battle,actor)=>Number.isInteger(actor?.x)&&(actor.sceneKey??VALE)===VALE?boatList(battle)
  .filter(boat=>boat.crew.length<CREW&&apart(actor.x,actor.y,boat.x,boat.z)<=REACH)
  .sort((a,b)=>apart(actor.x,actor.y,a.x,a.z)-apart(actor.x,actor.y,b.x,b.z))[0]??null:null;

/** `actor` climbs in, and as many of `mates` as there are seats for. Returns who did. */
export function boardBoat(battle,actor,id,mates=[]){
  const boat=fleet(battle)[id];
  if(!boat||apart(actor.x,actor.y,boat.x,boat.z)>REACH)throw Error('Move closer to the boat.');
  const crew=[actor,...mates].filter(one=>!boatOf(battle,one)).slice(0,CREW-boat.crew.length);
  if(!crew.length)throw Error('The boat is full.');
  for(const one of crew){
    Object.assign(one,{aboard:id,x:boat.x,y:boat.z});
    delete one.spawnId;delete one.hubSitting;
    boat.crew.push(one.id);
  }
  return crew;
}
/** Out of whatever boat, without saying where to: for going home, rescue and the like. */
export function leaveBoat(battle,actor){
  const boat=battle.story?.wilds?.boats?.[actor.aboard];
  if(boat)boat.crew=boat.crew.filter(id=>id!==actor.id);
  delete actor.aboard;
}

/** Dry land first, then wading water, within a step or two of the boat; nearest to where they meant. */
function shoreSpots(boat,near){
  const spots=[];
  for(let dx=-REACH;dx<=REACH;dx++)for(let dz=-REACH;dz<=REACH;dz++){
    const x=boat.x+dx,y=boat.z+dz;
    if(walkable(x,y))spots.push({x,y,score:(boatable(x,y)?100:0)+apart(x,y,near.x,near.y)*4+Math.hypot(dx,dz)});
  }
  return spots.sort((a,b)=>a.score-b.score);
}
/** Whether there is dry land to step out on. */
export const canGoAshore=boat=>shoreSpots(boat,{x:boat.x,y:boat.z}).some(spot=>!boatable(spot.x,spot.y));

/** Everyone in the hero's boat steps out, as near `near` as there is room. */
export function goAshore(battle,map,actor,near={x:actor.x,y:actor.y}){
  if(!boatOf(battle,actor))throw Error('You are not in a boat.');
  const boat=fleet(battle)[actor.aboard],spots=shoreSpots(boat,near);
  const out=[];
  for(const one of [actor,...crewOf(battle,boat).filter(one=>one!==actor)]){
    const spot=spots.find(spot=>canStand(battle,one,spot.x,spot.y,map));
    if(!spot){
      if(one===actor)throw Error('There is nowhere to step ashore here. Row closer to land.');
      continue;
    }
    const from={x:one.x,y:one.y};
    leaveBoat(battle,one);
    Object.assign(one,{x:spot.x,y:spot.y});
    recordAction(battle,one,{kind:'move',action:'Stepped ashore',distance:5,from,path:[{x:spot.x,y:spot.y}],sailing:true});
    out.push(one);
  }
  return out;
}

const WAYS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
/** Every square of water a boat can be rowed to from where it lies, and the way there. */
function reachable(battle,boat){
  const taken=new Set(boatList(battle).filter(other=>other.x!==boat.x||other.z!==boat.z).map(other=>other.x+':'+other.z));
  const start={x:boat.x,z:boat.z,from:null,far:0},seen=new Map([[start.x+':'+start.z,start]]),queue=[start];
  for(let i=0;i<queue.length;i++){
    const at=queue[i];
    for(const [dx,dz] of WAYS){
      const x=at.x+dx,z=at.z+dz,id=x+':'+z;
      // Never cutting across the corner of a bank.
      if(seen.has(id)||taken.has(id)||!boatable(x,z)||dx&&dz&&!(boatable(at.x+dx,at.z)&&boatable(at.x,at.z+dz)))continue;
      const next={x,z,from:at,far:at.far+1};
      seen.set(id,next);queue.push(next);
    }
  }
  return seen;
}
/**
 * Row the hero's boat toward `target`. Water is rowed to; land is rowed up to and stepped out on.
 * Returns {moved,ashore,short}: squares rowed, whether they got out, and whether they could get no nearer.
 */
export function sail(battle,map,actor,target){
  if(!boatOf(battle,actor))throw Error('You are not in a boat.');
  if(battle.round)throw Error('Not while there is a fight on.');
  const boat=fleet(battle)[actor.aboard],seen=reachable(battle,boat);
  let end=boatable(target.x,target.y)?seen.get(target.x+':'+target.y):null;
  const water=Boolean(end);
  // The water nearest the spot, and of those the shortest row.
  end??=[...seen.values()].sort((a,b)=>Math.hypot(a.x-target.x,a.z-target.y)-Math.hypot(b.x-target.x,b.z-target.y)||a.far-b.far)[0];
  const path=[];
  for(let at=end;at.from;at=at.from)path.unshift({x:at.x,y:at.z});
  const ashore=!water&&walkable(target.x,target.y)&&apart(end.x,end.z,target.x,target.y)<=REACH;
  if(path.length){
    const last=path.at(-1),before=path.at(-2)??{x:boat.x,y:boat.z};
    Object.assign(boat,{x:end.x,z:end.z,dx:last.x-before.x,dz:last.y-before.y});
    for(const one of crewOf(battle,boat)){
      const from={x:one.x,y:one.y};
      Object.assign(one,{x:end.x,y:end.z});
      recordAction(battle,one,{kind:'move',action:'Rowed '+path.length*5+' ft',distance:path.length*5,from,path,sailing:true});
    }
  }
  if(ashore)goAshore(battle,map,actor,target);
  return {moved:path.length,ashore,short:!water&&!ashore};
}

/** Forget crew who are somewhere else, and send empty boats with nobody near them back to their moorings. */
export function tidyBoats(battle){
  const boats=battle.story?.wilds?.boats;
  if(!boats)return;
  for(const mooring of MOORINGS){
    const boat=boats[mooring.id];
    if(!boat)continue;
    boat.crew=boat.crew.filter(id=>{
      const one=battle.actors.find(actor=>actor.id===id);
      return one&&one.aboard===mooring.id&&boatOf(battle,one)===boat;
    });
    const watched=()=>battle.actors.some(one=>one.side==='party'&&one.sceneKey===VALE&&actorIsUp(one)&&apart(one.x,one.y,boat.x,boat.z)<=6);
    if(!boat.crew.length&&(boat.x!==mooring.x||boat.z!==mooring.z)&&!watched())boats[mooring.id]=moored(mooring);
  }
  for(const actor of battle.actors)if(actor.aboard&&!boatOf(battle,actor))delete actor.aboard;
}
