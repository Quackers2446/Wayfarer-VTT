// What can be done in Glasswater Vale: gathering, cooking, trading, errands, camps, the sleeping owlbear,
// rowing, what is met on the trails, and the field journal. Everything kept lives in battle.story.wilds,
// which belongs to the room, so it is the same for the whole table and survives walking back indoors.
import {markSeen} from './explored.mjs';
import {VALE,PEOPLE,HILL,MERE_ISLE,onRiver,ISLE,ARRIVAL} from './wilds-map.mjs';
import {ALL_CAMPS,ALL_POSTS,AREAS,areaOf,areaOfActor} from './wild-areas.mjs';
import {SITES,siteCleared} from './delve-sites.mjs';
import {inColosseum,MASTER} from './colosseum.mjs';
import {recordTale} from './action-events.mjs';
import {noteAnimal,noteFish} from './journal.mjs';
import {isChristmas} from './season.mjs';
import {MEMORY_ASK,christmasMemory,meelitMemory} from './christmas-memories.mjs';
import {boardBoat,boatBeside,boatOf,canGoAshore,goAshore,leaveBoat,tidyBoats} from './wilds-boats.mjs';
import {actorIsUp,canStand,distanceFt,endInitiative,heal,log,makeActor,occupies} from './combat.mjs';
import {creatureActor} from './encounters.mjs';
import {isPlayerCharacter} from './parties.mjs';
import {delveLevel} from './hub-expeditions.mjs';
import {grantInventoryItem,skillModifier,syncRewardSheets} from './world-interactions.mjs';
import {coinValueText,copperBalance,creditCoins,rewardCoins,spendCopper} from './coin-purse.mjs';
import {MEND_COPPER_PER_LEVEL,PIE_COPPER,TOWN_SHOPS} from './town-shops.mjs';
import {chestMarkers,seeded} from './delve-loot.mjs';
import {FINDS,findWords} from './wild-finds.mjs';
import {CAST_RANGE,CREEL,FISH,cheapest,creelWorth,fishName,fishPrice} from './wilds-fishing.mjs';

export const VALE_REVISION=8;
export const REGROW_MS=8*60*1000,CAMP_BACK_MS=30*60*1000,ENCOUNTER_GAP_MS=4*60*1000;
const OWLBEAR_DC=12;
export const FORAGE_NAMES={berries:'berries',mushrooms:'mushrooms',herbs:'herbs',moonberries:'moonberries',apples:'apples',honey:'honey'};
/** How long a find stays searched, picked or chipped. */
export const FIND_AGAIN_MS=30*60*1000;
const ANIMAL_NAMES={deer:'Red deer',rabbit:'Rabbit',fox:'Fox',duck:'Mallard',heron:'Grey heron',frog:'Frog',raccoon:'Raccoon',cub:'Cub',cat:"Sorrel's cat",dog:"Perrin's dog",chicken:'Chickens'};
export const ANIMALS=Object.entries(ANIMAL_NAMES).map(([id,name])=>({id,name}));
export const PLACE_COUNT=AREAS.reduce((sum,area)=>sum+area.floor.rooms.length,0);
/** Every place there is to find, in every area. */
export const ALL_PLACES=AREAS.flatMap(area=>area.floor.rooms);

const today=now=>new Date(now).toDateString();
const heroes=battle=>battle.actors.filter(actor=>isPlayerCharacter(actor)&&!actor.dead);
/** Out in any area of the open country. */
const onVale=(actor,map={key:VALE})=>Boolean(areaOfActor(actor,map));
export const valeHeroes=battle=>heroes(battle).filter(actor=>onVale(actor)&&Number.isInteger(actor.x));
const groundOf=actor=>areaOfActor(actor,{key:VALE})??AREAS[0];
const near=(actor,spot,ft)=>Number.isInteger(actor?.x)&&distanceFt(actor,{x:spot.x,y:spot.y??spot.z})<=ft;
/** Squares between two points, counting a diagonal as one. */
const apart=(a,x,z)=>Math.max(Math.abs(a.x-x),Math.abs(a.y-z));

export function valeState(battle){
  battle.story??={visited:[],rescued:false};
  const state=battle.story.wilds??={};
  state.picked??={};state.found??={};state.built??={};state.bags??={};state.places??=[];state.animals??=[];state.fish??={};state.daily??={};
  state.camps??={};state.errands??={};state.lines??={};state.met??={walked:0,next:0};
  return state;
}
export function bagOf(battle,actor){
  const bag=valeState(battle).bags[actor.id]??={};
  for(const kind of Object.keys(FORAGE_NAMES))bag[kind]??=0;
  bag.fish??=[];
  return bag;
}
const fresh=(list,now,lasts)=>Object.entries(list??{}).filter(([,at])=>now-at<lasts).map(([id])=>id);
/** What the board shows changed: bushes not yet grown back, finds stripped and snowmen standing. */
export const picked=(battle,now=Date.now())=>[...fresh(battle.story?.wilds?.picked,now,REGROW_MS),...fresh(battle.story?.wilds?.found,now,FIND_AGAIN_MS),
  ...Object.keys(battle.story?.wilds?.built??{})];
export const fishingLines=battle=>Object.entries(battle.story?.wilds?.lines??{}).flatMap(([id,line])=>{
  const actor=battle.actors.find(entry=>entry.id===id);
  return actor&&onVale(actor)&&Number.isInteger(actor.x)?[{from:{x:actor.x+.5,z:actor.y+.5},to:{x:line.x+.5,z:line.y+.5},bite:false,actorId:id}]:[];
});

// ---------- putting the vale on the table ----------
/** How strong the party is, for how many stand in a camp: the sum of its levels. */
export const strength=(battle,roster=battle.actors)=>heroes({actors:roster}).reduce((sum,actor)=>sum+delveLevel(actor),0)||1;
/** Who of a camp's full roll turns out against a party of this strength. */
export function campRoll(camp,power){
  const goblins=camp.foes.filter(([name])=>name==='Goblin');
  if(camp.id==='rattletooth')return camp.foes.filter(([name])=>name==='Goblin'?false:name==='Wolf'?power>=4:power>=3)
    .concat(goblins.slice(0,Math.max(1,Math.min(3,1+Math.floor(power/2)))));
  if(camp.id==='tower')return camp.foes.filter(([name],i)=>name==='Bandit'?power>=4:i===0||power>=2);
  // One more turns out for each step the party is stronger.
  if(camp.scales||['thornwood','gibbet','graves'].includes(camp.id))return camp.foes.slice(0,Math.max(1,Math.min(camp.foes.length,Math.ceil(power/2))));
  return camp.foes;
}

let stats=null;
/** Hand in the creatures' sheets where they cannot be fetched. */
export const setValeMonsters=data=>{stats=data&&Promise.resolve(data);};
const monsterStats=()=>stats??=fetch(new URL('./rest-encounters.json',import.meta.url))
  .then(response=>{if(!response.ok)throw Error('The vale’s creatures could not be read.');return response.json();})
  .then(data=>data.monsters)
  .catch(error=>{stats=null;throw error;});

const creature=async(monsters,name,id,extra)=>Object.assign(
  await creatureActor({name,source:'MM',nickname:extra.nickname,side:extra.side??'hostile',data:monsters[name.toLowerCase()+'|mm']}),
  extra,{id,sceneKey:extra.sceneKey??VALE,origin:extra.origin});

/**
 * Lay out the ground: what blocks and slows, and the chests. Safe to run on every visit. `roster` is
 * everyone at the table, for those still on their way down the path.
 */
export function seedValeGround(map,battle,{roster=battle.actors}={}){
  const area=areaOf(map)??AREAS[0];
  valeState(battle);
  if(battle.valeRevision!==VALE_REVISION||!Object.keys(battle.terrain??{}).length){
    battle.wallData=structuredClone(map.wallData);
    battle.wallRevision=(battle.wallRevision??0)+1;
    battle.terrain=area.terrain();
    battle.valeRevision=VALE_REVISION;
    // Somebody standing where a house has since gone up steps out of it.
    for(const actor of battle.actors.filter(actor=>onVale(actor,map)&&Number.isInteger(actor.x)&&!actor.boat&&actor.side==='party')){
      if(area.walkable(actor.x,actor.y))continue;
      for(let ring=1,spot=null;ring<8&&!spot;ring++)for(let dx=-ring;dx<=ring&&!spot;dx++)for(let dy=ring;dy>=-ring&&!spot;dy--)
        if(area.walkable(actor.x+dx,actor.y+dy))Object.assign(actor,spot={x:actor.x+dx,y:actor.y+dy});
    }
  }
  battle.features??=[];battle.markers??=[];
  tidyBoats(battle);
  // Open country under an open sky: nothing is hidden by the dark.
  battle.fogEnabled=false;
  battle.fogDefaultApplied=true;
  battle.sceneReady=true;
  const party=heroes({actors:roster});
  for(const [i,chest] of chestMarkers(area.floor,party).entries()){
    const spot=area.chests[i];
    if(battle.markers.some(marker=>marker.id===chest.id))continue;
    battle.markers.push({...chest,...(spot.camp&&{camp:spot.camp})});
  }
}
/**
 * The ground, and the creatures: camps that have had time to fill are filled again. Nothing already
 * standing there is moved.
 */
export async function seedVale(map,battle,{monsters,now=Date.now(),roster=battle.actors}={}){
  seedValeGround(map,battle,{roster});
  const area=areaOf(map)??AREAS[0],state=valeState(battle),party=heroes({actors:roster});
  monsters??=await monsterStats();
  const power=strength(battle,roster);
  for(const camp of area.camps){
    const record=state.camps[camp.id];
    const present=battle.actors.filter(actor=>actor.origin==='vale-camp-'+camp.id);
    if(record?.cleared){
      if(now-record.cleared<CAMP_BACK_MS)continue;
      // New tenants, and whatever they keep.
      battle.actors=battle.actors.filter(actor=>actor.origin!=='vale-camp-'+camp.id);
      delete state.camps[camp.id];
      battle.markers=battle.markers.filter(marker=>marker.id!=='chest-'+camp.id);
      const index=area.chests.findIndex(chest=>chest.camp===camp.id);
      battle.markers.push({...chestMarkers(area.floor,party)[index],camp:camp.id});
      if(camp.id==='owlbear')delete state.crept;
    }else if(present.length||battle.round)continue;
    const foes=await Promise.all(campRoll(camp,power).map(([name,nickname,x,z],i)=>creature(monsters,name,'vale:'+camp.id+':'+i,
      {nickname,x,y:z,sceneKey:area.key,origin:'vale-camp-'+camp.id,
        // The owlbear is asleep, and no enemy of anybody until it wakes.
        ...(camp.id==='owlbear'&&{side:'neutral',nickname:'Old Scratch (asleep)'})})));
    // Somebody else may have filled it while the sheets were being read.
    if(!battle.actors.some(actor=>actor.origin==='vale-camp-'+camp.id))battle.actors.push(...foes);
  }
  // Creatures kept off the map until a trail meeting calls for them.
  if(!battle.round){
    const local=actor=>(actor.sceneKey??area.key)===area.key;
    battle.actors=battle.actors.filter(actor=>!local(actor)||actor.origin!=='vale-trail'||occupies(actor)&&actorIsUp(actor));
    const have=battle.actors.filter(actor=>local(actor)&&(actor.origin==='vale-trail'||actor.origin==='vale-reserve')).length;
    if(!have){
      const spare=await Promise.all(area.reserve.map((name,i)=>creature(monsters,name,area.trail+i,
        {origin:'vale-reserve',sceneKey:area.key,nickname:name,x:null,y:null})));
      if(!battle.actors.some(actor=>actor.id===area.trail+0))battle.actors.push(...spare);
    }
  }
}

const campFoes=(battle,id)=>battle.actors.filter(actor=>actor.origin==='vale-camp-'+id);
const beaten=actor=>!actorIsUp(actor)||actor.surrendered||actor.escaped;
/** Note any camp whose last defender has fallen. */
export function settleCamps(battle,now=Date.now()){
  const state=valeState(battle),cleared=[];
  for(const camp of ALL_CAMPS){
    const foes=campFoes(battle,camp.id);
    if(!foes.length||state.camps[camp.id]?.cleared||!foes.every(beaten))continue;
    state.camps[camp.id]={cleared:now};
    cleared.push(camp.name);
    log(battle,camp.name+' is quiet.');
  }
  return cleared;
}
// ---------- walking about ----------
const PEACEFUL=[
  'A kingfisher flashes blue along the water and is gone.',
  'Somewhere far up the Greyback a horn sounds once, and nothing answers.',
  'A column of ants is carrying off a crust twice their size.',
  'The wind lays the long grass flat in a wide, slow wave.',
  'An old boot lies by the trail, full of acorns. Somebody has plans.',
  'A hawk hangs overhead, not moving at all, then drops like a stone.',
  'You find a child’s carved wooden fish. Perrin might know whose it is.',
];
const safeGround=actor=>groundOf(actor).safe.some(spot=>apart(actor,spot.x,spot.z)<=spot.r);
/** Open squares some way off for whatever steps out of the trees. */
function ambushSquares(battle,map,actor,foe,count,random){
  const spots=[],{walkable}=groundOf(actor);
  for(let ring=7;ring>=5&&spots.length<count;ring--)for(let tries=0;tries<40&&spots.length<count;tries++){
    const angle=random()*Math.PI*2,x=Math.round(actor.x+Math.cos(angle)*ring),y=Math.round(actor.y+Math.sin(angle)*ring);
    if(walkable(x,y)&&!spots.some(spot=>Math.abs(spot.x-x)+Math.abs(spot.y-y)<2)&&canStand(battle,foe,x,y,map))spots.push({x,y});
  }
  return spots;
}

/** The field journal: the places and animals a hero has come across, standing or passing. Returns new places. */
export function noteVale(battle,actor,path=[]){
  const state=valeState(battle),found=[];
  if(!isPlayerCharacter(actor)||!Number.isInteger(actor.x))return found;
  const area=groundOf(actor);
  // What can be seen from the way walked goes on the map.
  markSeen(state,area,[...path,{x:actor.x,y:actor.y}]);
  for(const at of [...path,{x:actor.x,y:actor.y}]){
    for(const room of area.floor.rooms){
      if(state.places.includes(room.name))continue;
      // Within the heart of the place, not merely its edge.
      const cx=room.x+room.w/2,cz=room.z+room.d/2;
      if(Math.hypot(at.x-cx,at.y-cz)>Math.min(room.w,room.d)/2)continue;
      state.places.push(room.name);found.push({name:room.name,text:room.text});
      log(battle,room.name+'. '+room.text);
      recordTale(battle,actor,'Field journal',actor.name+' finds '+room.name+'.');
      if(area.floor.rooms.every(entry=>state.places.includes(entry.name))){
        const done='The field journal’s map of '+area.journal+' is complete.';
        log(battle,done);recordTale(battle,actor,'Field journal',done);
      }
    }
    for(const herd of area.wildlife)if(apart(at,herd.x,herd.z)<=6){
      noteAnimal(actor,herd.kind);
      if(state.animals.includes(herd.kind))continue;
      state.animals.push(herd.kind);
      const seen=actor.name+' notes a new animal in the field journal: '+ANIMAL_NAMES[herd.kind]+'.';
      log(battle,seen);recordTale(battle,actor,'Field journal',seen);
    }
  }
  return found;
}

/**
 * A hero has walked somewhere. Returns what is new there: places first set foot in, and now and then a
 * meeting on the trail. `squares` is how far they came.
 */
export function valeMoved(battle,map,actor,{now=Date.now(),random=Math.random,path=[],squares=path.length||1,sailing=false}={}){
  const state=valeState(battle),found=[],news={places:found};
  if(!isPlayerCharacter(actor)||!onVale(actor,map)||!Number.isInteger(actor.x))return news;
  if(state.lines[actor.id])delete state.lines[actor.id];
  // Everywhere walked through counts, not only where they stopped.
  found.push(...noteVale(battle,actor,path));
  // Nothing steps out of the trees at a boat.
  if(sailing||boatOf(battle,actor))return news;
  const met=state.met;
  met.walked+=squares;
  if(!found.length&&!battle.round&&met.walked>=18&&now>=met.next&&!safeGround(actor)&&random()<.22){
    met.walked=0;met.next=now+ENCOUNTER_GAP_MS;
    news.meeting=meet(battle,map,actor,random,state.quiet);
  }
  return news;
}
function meet(battle,map,actor,random,quiet){
  const area=groundOf(actor);
  const reserve=battle.actors.filter(entry=>entry.origin==='vale-reserve'&&(entry.sceneKey??area.key)===area.key);
  if(!quiet&&reserve.length&&random()<.45){
    const kind=reserve[Math.floor(random()*reserve.length)].name.replace(/\s\d+$/,'');
    // The longest kind that fits, so a Winter Wolf is not taken for a Wolf.
    const name=[...new Set([...area.reserve,'Wolf','Boar','Skeleton'])].sort((a,b)=>b.length-a.length).find(word=>kind.startsWith(word))??'Bandit';
    const band=reserve.filter(entry=>entry.name.startsWith(name)).slice(0,strength(battle)>=3?2:1);
    const spots=ambushSquares(battle,map,actor,band[0],band.length,random);
    if(spots.length){
      spots.forEach((spot,i)=>Object.assign(band[i],spot,{origin:'vale-trail'}));
      const text={Wolf:'Grey shapes slip between the trunks. Wolves.',Boar:'Something heavy crashes out of the brush, tusks first.',Skeleton:'Something dry and patient climbs up out of the ditch.',Bandit:'“Nice day for it,” says a voice, over the creak of a crossbow.',...area.meetings}[name];
      log(battle,text);
      return {title:'Trouble on the trail',text,fight:true};
    }
  }
  if(random()<.25){
    const copper=2+Math.floor(random()*9);
    creditCoins(actor.currency??={},rewardCoins(copper,random));
    const text=actor.name+' spots '+copper+' copper shining in the dust.';
    log(battle,text);
    recordTale(battle,actor,'A small find',text);
    return {title:'A small find',text};
  }
  const lines=area.quiet??PEACEFUL,text=lines[Math.floor(random()*lines.length)];
  log(battle,text);
  return {title:'On the trail',text};
}

/** Everyone in the vale is down: Perrin finds them and hauls them back to his fire. */
export const valeWiped=battle=>{
  const here=valeHeroes(battle);
  return here.length>0&&!here.some(actorIsUp);
};
export function rescue(battle,map,random=Math.random){
  if(!valeWiped(battle))throw Error('Somebody is still standing.');
  if(battle.round)endInitiative(battle,random);
  const taken=new Set(),area=areaOf(map)??AREAS[0];
  for(const actor of valeHeroes(battle)){
    const spot=area.rescue.spots.find(([x,z])=>!taken.has(x+':'+z)&&area.walkable(x,z));
    if(!spot)break;
    taken.add(spot[0]+':'+spot[1]);
    leaveBoat(battle,actor);
    Object.assign(actor,{x:spot[0],y:spot[1],hp:1,stable:false,successes:0,failures:0,prone:true});
    actor.conditions=(actor.conditions??[]).filter(effect=>effect.name!=='Unconscious');
  }
  // Whatever came out of the trees has gone back into them.
  battle.actors=battle.actors.filter(actor=>actor.origin!=='vale-trail');
  log(battle,area.rescue.text);
}

// ---------- what is beside you ----------
const person=(battle,hubId)=>battle.actors.find(actor=>actor.hubId===hubId&&onVale(actor)&&occupies(actor));
const forageHere=(battle,actor,now)=>{
  const gone=new Set(picked(battle,now));
  return groundOf(actor).forage.find(item=>!gone.has(item.id)&&apart(actor,item.x,item.z)<=1);
};
/** The nearest open water within casting reach of a hero standing at its edge, or null. */
export function castSpot(actor){
  if(!Number.isInteger(actor?.x))return null;
  const {waterAt}=groundOf(actor);
  if(![-1,0,1].some(dx=>[-1,0,1].some(dz=>waterAt(actor.x+dx,actor.y+dz))))return null;
  let best=null;
  for(let dx=-4;dx<=4;dx++)for(let dz=-4;dz<=4;dz++){
    const x=actor.x+dx,z=actor.y+dz,far=Math.hypot(dx,dz);
    if(far<1.5||far>4.2||!waterAt(x,z))continue;
    // Open water, well out, with water on every side of it.
    const open=[[1,0],[-1,0],[0,1],[0,-1]].filter(([a,b])=>waterAt(x+a,z+b)).length;
    const score=open*2+far;
    if(!best||score>best.score)best={x,y:z,score};
  }
  return best&&{x:best.x,y:best.y};
}
/** Whether a hero could drop a float on that square from where they are. */
export const canCast=(actor,spot)=>Boolean(spot&&castSpot(actor)&&groundOf(actor).waterAt(spot.x,spot.y)&&!groundOf(actor).walkable(spot.x,spot.y)&&
  Math.hypot(spot.x-actor.x,spot.y-actor.y)<=CAST_RANGE);
/** Every square of water within a cast of a hero. */
export function castCells(actor){
  const cells=[],reach=Math.ceil(CAST_RANGE);
  for(let dx=-reach;dx<=reach;dx++)for(let dz=-reach;dz<=reach;dz++){
    const spot={x:actor.x+dx,y:actor.y+dz};
    if(Math.hypot(dx,dz)>=1.4&&canCast(actor,spot))cells.push(spot);
  }
  return cells;
}
/** Which water a hero is fishing, for what lives in it. */
export const watersAt=(x,z,scene=VALE)=>scene!==VALE?'beck':Math.hypot(x-28.5,z-7.5)<5?'falls':z<28&&x<34||x<31&&z<34||x>86&&onRiver(x,z)?'beck':
  Math.hypot(x-ISLE.x,z-ISLE.z)<8||x<88&&Math.hypot(x-63,z-108)<16&&Math.hypot(x-MERE_ISLE.x,z-MERE_ISLE.z)>6?'deep':'shore';

const usedToday=(battle,actor,what,now)=>valeState(battle).daily[actor.id+':'+what]===today(now);
const useToday=(battle,actor,what,now)=>{valeState(battle).daily[actor.id+':'+what]=today(now);};
const forageCount=bag=>Object.keys(FORAGE_NAMES).reduce((sum,kind)=>sum+bag[kind],0);
const takeForage=(bag,count)=>{
  for(const kind of ['berries','apples','mushrooms','herbs','honey','moonberries'])while(count&&bag[kind]){bag[kind]--;count--;}
};

/**
 * The card for whatever a hero is standing beside: {seat,title,text,actions:[{id,label,disabled}]} or null.
 * Action ids are 'vale|verb|arg'.
 */
export function valeCard(battle,map,actor,{now=Date.now()}={}){
  const area=actor&&areaOfActor(actor,map);
  if(!area)return null;
  const home=area.key===VALE;
  if(valeWiped(battle))return {seat:'vale:wiped',title:'Everyone is down',text:'Somebody will have to come looking.',
    actions:[{id:'vale|rescue',label:'Wait for help'}],fixed:true};
  const boat=boatOf(battle,actor);
  if(!actorIsUp(actor)||!Number.isInteger(actor.x)||battle.round&&!boat)return null;
  const state=valeState(battle),bag=bagOf(battle,actor),actions=[];
  // `view` names what there is to look at from here: V shows it, so it needs no button.
  let title='',words='',view=null,at=null;
  const offer=(spot,heading,text,...list)=>{
    // The card is headed, described and marked on the board by the nearest thing to hand.
    if(!title){title=heading;words=text;at=spot;}
    actions.push(...list);
  };
  // Where the marker for a thing hangs: over somebody, or over a square.
  const over=who=>({actor:who}),square=(x,y)=>({square:{x,y}});
  const act=(verb,arg,label,disabled=false)=>({id:['vale',verb,arg].filter(Boolean).join('|'),label,disabled});
  const festive=who=>isChristmas()?[act('memory',who,MEMORY_ASK)]:[];
  const seated=()=>({seat:actor.id+':vale:'+actor.x+':'+actor.y,title,text:words,actions,view,at});

  // In a boat there is only the water, and the way off it.
  if(boat){
    offer(over(actor),'In the boat',battle.round?'A fight has broken out ashore.':'Click the water to row there, or the shore to step out.',
      ...!battle.round&&castSpot(actor)?[act('fish','','Cast a line')]:[],
      ...canGoAshore(boat)?[act('ashore','','Step ashore')]:[]);
    if(!battle.round)view='sunset';
    return seated();
  }

  if(near(actor,person(battle,'perrin')??{x:-99,y:-99},10)){
    const done=state.errands.perrin,has=bag.fish.some(fish=>fish.id==='trout');
    offer(over(person(battle,'perrin')),'Old Perrin',done?'“Cast long, and keep your shadow off the water.”':
      '“Bring me a Glasswater trout and I’ll make it worth your while. They like the beck.”',
      act('talk','perrin','Talk'),...festive('perrin'),...done?[]:[act('errand','perrin','Give him a trout',!has)]);
  }
  if(near(actor,person(battle,'sorrel')??{x:-99,y:-99},10)){
    const done=state.errands.sorrel,used=usedToday(battle,actor,'brew',now);
    offer(over(person(battle,'sorrel')),'Mother Sorrel',done?'“Three sprigs of herb and two mushrooms, and I’ll brew you something for the road.”':
      '“A moonberry, from high on the Greyback. Bring me one and you’ll not regret it.”',
      act('talk','sorrel','Talk'),...festive('sorrel'),...done?[]:[act('errand','sorrel','Give her a moonberry',!bag.moonberries)],
      act('brew','',used?'Brewed for you today':'Brew a healing potion (3 herbs, 2 mushrooms)',used||bag.herbs<3||bag.mushrooms<2));
  }
  if(near(actor,person(battle,'wilds-hob')??{x:-99,y:-99},10)){
    const done=state.errands.hob,cleared=Boolean(state.camps.rattletooth?.cleared);
    const worth=creelWorth(bag.fish)+forageCount(bag);
    offer(over(person(battle,'wilds-hob')),'Hob the Peddler',(done?'“Fish, fruit, fungus. I buy the lot.”':
      '“Those Rattletooth goblins have my whole mule-load. Send them packing and there’s gold in it.”')+creelLine(bag.fish),
      act('talk','wilds-hob','Talk'),...festive('wilds-hob'),act('sell','',worth?'Sell your catch ('+coinValueText(worth)+')':'Nothing to sell',!worth),
      ...done?[]:[act('errand','hob','Tell him the camp is cleared',!cleared)]);
  }
  // Anywhere inside the Colosseum, its Master will take a challenge.
  const master=person(battle,MASTER.hubId);
  if(master&&inColosseum(actor.x,actor.y)){
    const alone=battle.actors.filter(entry=>isPlayerCharacter(entry)&&!entry.dead&&!entry.removedByHost).length<2;
    offer(over(master),'The Colosseum','“'+area.folk.find(entry=>entry.hubId===MASTER.hubId).lines[0]+'”',
      act('bouts','',alone?'A bout needs a second character':'Arrange a PvP bout',alone),act('talk',MASTER.hubId,'Talk'));
  }
  for(const folk of area.townsfolk)if(!folk.arena&&near(actor,person(battle,folk.hubId)??{x:-99,y:-99},10)){
    // A trader who is waiting on something has nothing on the counter until it is done.
    const shop=folk.site&&!siteCleared(battle,folk.site)?null:TOWN_SHOPS[folk.shop],here=[];
    if(shop)here.push(act('shop',folk.shop,shop.buys?'Trade':'Buy rations'));
    if(folk.shop==='bakery'){
      const had=usedToday(battle,actor,'pie',now),amount=pieHp(actor);
      here.push(act('pie','',had?'You have had today’s pie':'A hot pie ('+coinValueText(PIE_COPPER)+', '+amount+' temporary HP)',
        had||(actor.tempHp??0)>=amount||copperBalance(actor.currency)<PIE_COPPER));
    }
    if(folk.shop==='chapel'){
      const hurt=wounded(battle,actor),price=mendPrice(hurt);
      here.push(act('mend','',hurt.length?'Heal '+(hurt.length>1?'the '+hurt.length+' of you':hurt[0]===actor?'me':hurt[0].name)+' ('+coinValueText(price)+')':'Nobody here needs healing',
        !hurt.length||copperBalance(actor.currency)<price));
    }
    offer(over(person(battle,folk.hubId)),shop?.name??(folk.shop==='chapel'?'The Lantern Chapel':folk.name),'“'+folkLines(battle,folk)[0]+'”',
      ...here,act('talk',folk.hubId,'Talk'));
  }
  const owlbear=campFoes(battle,'owlbear')[0];
  if(owlbear&&owlbear.side==='neutral'&&actorIsUp(owlbear)&&apart(actor,owlbear.x,owlbear.y)<=7){
    offer(over(owlbear),'A sleeping owlbear','Feathers rise and fall. Behind it, the glint of something it has dragged home.',
      ...state.crept?[]:[act('creep','','Creep past to its hoard (Stealth '+OWLBEAR_DC+')')],act('wake','','Wake it'));
  }
  const bush=forageHere(battle,actor,now);
  if(bush)offer(square(bush.x,bush.z),{berries:'A berry bush',mushrooms:'Mushrooms',herbs:'Wild herbs',moonberries:'Moonberries'}[bush.kind],'',
    act('pick',bush.id,'Gather '+FORAGE_NAMES[bush.kind]));
  const find=area.finds.find(entry=>apart(actor,entry.x,entry.z)<=2);
  if(find){
    const kind=FINDS[find.type],stands=findState(battle,actor,find,now);
    offer(square(find.x,find.z),kind.built&&state.built[find.id]?kind.built:kind.name,findWords(find),
      ...stands.done?[]:[act('find',find.id,stands.label,stands.disabled)]);
  }
  // The way down into a delve that is out here. The whole party is asked before anyone goes.
  for(const [id,site] of Object.entries(SITES))if(site.area===area.key&&apart(actor,site.x,site.z)<=3&&!battle.round){
    offer(square(site.x,site.z),site.name,siteCleared(battle,id)?site.done:site.card+' '+site.promise,
      act('delve',id,site.floors>1?'Go in ('+site.floors+' floors)':'Go down (one floor)'));
  }
  const fire=area.fires.find(entry=>apart(actor,entry.x,entry.z)<=2);
  if(fire&&!(owlbear&&apart(actor,owlbear.x,owlbear.y)<=7)){
    offer(square(fire.x,fire.z),'A campfire','Something hot would do everyone good.',
      act('cook','stew','Cook a stew (2 foraged)',forageCount(bag)<2),
      act('cook','fish','Grill a fish',!bag.fish.length));
  }
  if(home&&apart(actor,69,35)<=1){
    const used=usedToday(battle,actor,'stones',now);
    offer(square(69,35),'The Standing Stones','The altar stone is warm, though the sun is not on it.',act('stones','',used?'The stones are silent today':'Sit among the stones',used));
  }
  if(home&&apart(actor,6,4)<=2){
    offer(square(6,4),'The summit cairn','Every traveller adds a stone.',
      act('cairn','',usedToday(battle,actor,'cairn',now)?'Your stone is on the pile':'Add a stone',usedToday(battle,actor,'cairn',now)));
    view='summit';
  }
  const beside=boatBeside(battle,actor);
  if(beside)offer(square(beside.x,beside.z),beside.crew.length?'A boat with room in it':'A rowing boat',
    'Perrin lends them to anybody who brings them back.',act('board',beside.id,'Get in the boat'));
  const cast=castSpot(actor);
  if(cast){
    offer(square(cast.x,cast.y),'The water’s edge','Something turns over, out past the reeds.',act('fish','','Cast a line'));
    view??='sunset';
  }
  // A signpost takes a hero to anywhere already found.
  const post=area.posts.find(entry=>apart(actor,entry.x,entry.z)<=2);
  if(post&&!battle.round){
    const known=ALL_POSTS.filter(entry=>entry.id!==post.id&&(!entry.place||state.places.includes(entry.place)));
    offer(square(post.x,post.z),'The signpost',known.length>1?'Fingers point every way. You know these roads.':'Places you have found will be painted here.',
      ...known.map(entry=>act('travel',entry.id,'Walk to '+entry.name.replace(/^The /,'the '))));
  }
  if(home&&actor.x>=HILL.x0&&actor.x<=HILL.x1&&actor.y>=HILL.z0&&actor.y<=HILL.z1){
    offer(over(actor),'Lantern Hill','Roofs, river, lake, the long green plains, and the mountains behind.');
    view='overlook';
  }

  if(!actions.length&&!view)return null;
  return seated();
}

/** How a find stands for one hero: what its button says, and whether it can be pressed. */
function findState(battle,actor,find,now){
  const kind=FINDS[find.type],state=valeState(battle);
  if(kind.act==='build')return {label:kind.label,done:Boolean(state.built[find.id])};
  if(['search','mine','gather'].includes(kind.act)&&now-state.found[find.id]<FIND_AGAIN_MS)
    return {label:kind.act==='gather'?'Nothing ripe just now':'Nothing more here for now',disabled:true};
  if(kind.act==='rest'&&usedToday(battle,actor,'rest',now))return {label:'You have rested today',disabled:true};
  if(kind.act==='wish'&&copperBalance(actor.currency)<1)return {label:kind.label,disabled:true};
  return {label:kind.label};
}
/** Do the one thing a find offers. */
function useFind(battle,actor,find,{now,random}){
  const kind=FINDS[find.type],state=valeState(battle),bag=bagOf(battle,actor),one=list=>list[Math.floor(random()*list.length)];
  const spend=()=>{
    for(const [id,at] of Object.entries(state.found))if(now-at>=FIND_AGAIN_MS)delete state.found[id];
    state.found[find.id]=now;
  };
  const told=text=>{log(battle,text);return {status:text,title:kind.name};};
  const won=text=>{recordTale(battle,actor,'A find',text);return told(text);};
  const coins=copper=>{reward(battle,actor,copper,random);return coinValueText(copper);};
  switch(kind.act){
    case 'search':{
      spend();
      const roll=random();
      if(roll<.45)return won(actor.name+' turns up '+coins(3+Math.floor(random()*9))+'.');
      if(roll<.65){
        const food=one(['berries','mushrooms','herbs','apples']);
        bag[food]++;
        return won(actor.name+' finds a handful of '+FORAGE_NAMES[food]+', still good.');
      }
      return told(actor.name+' '+one(['finds a single boot, and no other.','finds a letter gone to pulp.','finds nothing anyone would carry home.',
        'finds a wooden horse, somebody’s toy, and puts it back.','finds a very offended beetle.']));
    }
    case 'mine':spend();return won(actor.name+' chips off a bright sliver worth '+coins(3+Math.floor(random()*9))+'.');
    case 'gather':{
      spend();
      const count=1+Math.floor(random()*2);
      bag[kind.yields]+=count;
      const what={honey:count>1?'two combs of honey':'a comb of honey',apples:count>1?'two armfuls of apples':'a few apples'}[kind.yields]
        ??(count>1?count+' handfuls of ':'a handful of ')+FORAGE_NAMES[kind.yields];
      return won(actor.name+' gathers '+what+'.');
    }
    case 'read':return told(kind.lines[(find.x*5+find.z*3)%kind.lines.length]);
    case 'echo':return told(one(kind.lines));
    case 'wish':{
      charge(battle,actor,1);
      if(random()<1/12)return won(one(kind.lines)+' Something bright bobs up: '+coins(8)+'.');
      return told(one(kind.lines));
    }
    case 'rest':{
      useToday(battle,actor,'rest',now);
      const amount=2+delveLevel(actor);
      actor.tempHp=Math.max(actor.tempHp??0,amount);
      return told(actor.name+' rests a while and has '+actor.tempHp+' temporary hit points.');
    }
    case 'build':state.built[find.id]=true;return won(actor.name+' builds a snowman. '+one(kind.lines));
  }
  throw Error('That can’t be done here.');
}

// ---------- doing it ----------
function nearOrFail(battle,map,actor,verb,arg,now){
  const card=valeCard(battle,map,actor,{now}),id=['vale',verb,arg].filter(Boolean).join('|');
  const action=card?.actions.find(entry=>entry.id===id);
  if(!action)throw Error('Move closer to do that.');
  if(action.disabled)throw Error('That can’t be done just now.');
}
const reward=(battle,actor,copper,random)=>{creditCoins(actor.currency??={},rewardCoins(copper,random));syncRewardSheets(battle);};
// What is in the creel and what it would fetch, said by whoever is buying.
function creelLine(fish){
  if(!fish.length)return '';
  const best=fish.reduce((top,one)=>fishPrice(one.id,one.cm)>fishPrice(top.id,top.cm)?one:top);
  return ' In your creel: '+fish.length+' fish worth '+coinValueText(creelWorth(fish))+(fish.length>1?', the best a '+best.cm+' cm '+fishName(best.id).toLowerCase()+' at '+coinValueText(fishPrice(best.id,best.cm))+'.':'.');
}
const pieHp=actor=>3+delveLevel(actor);
/** What somebody has to say, which changes with what the party has done for them. */
const folkLines=(battle,folk)=>folk.after&&siteCleared(battle,'castle')?folk.after:folk.open&&siteCleared(battle,folk.site)?folk.open:folk.lines;
/** Heroes within reach of the chapel door who are short of hit points, the fallen among them. */
const wounded=(battle,asker)=>valeHeroes(battle).filter(actor=>actor.hp<actor.maxHp&&distanceFt(actor,asker)<=15);
const mendPrice=hurt=>hurt.reduce((sum,actor)=>sum+MEND_COPPER_PER_LEVEL*delveLevel(actor),0);
function charge(battle,actor,copper){
  actor.currency=spendCopper(actor.currency??{},copper);
  actor.rewardsRevision=(actor.rewardsRevision??0)+1;
  syncRewardSheets(battle);
}
const BREW={name:'Potion of Healing',reference:'dmg|potion of healing',magic:true,formula:'2d4+2',quantity:1};
// Temporary hit points never add together, so a meal only feeds those it would raise.
const hungry=(battle,cook,amount)=>valeHeroes(battle).filter(actor=>actorIsUp(actor)&&distanceFt(actor,cook)<=15&&(actor.tempHp??0)<amount);
/**
 * Carry out one thing from a vale card. Returns {status,fight,moved,speech,home}. Casting a line and looking
 * around are not here: they are on one player's screen, and only the float is told to the table (setLine).
 */
export function valeUse(battle,map,actor,verb,arg='',{now=Date.now(),random=Math.random,followers=[]}={}){
  const state=valeState(battle);
  if(verb==='rescue'){rescue(battle,map,random);return {status:'You wake by Perrin’s fire.'};}
  if(!actor||!actorIsUp(actor))throw Error('Choose a character who is on their feet.');
  nearOrFail(battle,map,actor,verb,arg,now);
  // Foraging, errands, sales and cooking are news; the rest is only for the log.
  const news={pick:'Foraging',errand:'Errand done',brew:'Brewing',sell:'Sold',cook:'Cooking',pie:'A hot pie',mend:'Healed'}[verb];
  const bag=bagOf(battle,actor),say=text=>{log(battle,text);if(news)recordTale(battle,actor,news,text);return {status:text};};
  switch(verb){
    case 'pick':{
      const item=groundOf(actor).forage.find(entry=>entry.id===arg),count=item.kind==='moonberries'?1:1+Math.floor(random()*2);
      state.picked[item.id]=now;
      bag[item.kind]+=count;
      return say(actor.name+' gathers '+(count>1?count+' handfuls of ':'a handful of ')+FORAGE_NAMES[item.kind]+'.');
    }
    case 'find':return useFind(battle,actor,groundOf(actor).finds.find(entry=>entry.id===arg),{now,random});
    case 'travel':{
      const post=ALL_POSTS.find(entry=>entry.id===arg),gone=[],{walkable}=post.area,here=areaOfActor(actor,map);
      // A signpost in another area: the whole party is moved there by the table, which knows how to change maps.
      if(post.area!==here){
        const status=actor.name+' takes the road to '+post.name.replace(/^The /,'the ')+'.';
        log(battle,status);
        return {status,go:{map:post.area.map,landing:{x:post.land[0],y:post.land[1]}}};
      }
      for(const one of [actor,...followers]){
        const [x,y]=post.land;
        let spot=null;
        for(let ring=0;ring<6&&!spot;ring++)for(let dx=-ring;dx<=ring&&!spot;dx++)for(let dy=-ring;dy<=ring&&!spot;dy++)
          if(Math.max(Math.abs(dx),Math.abs(dy))===ring&&walkable(x+dx,y+dy)&&canStand(battle,one,x+dx,y+dy,map))spot={x:x+dx,y:y+dy};
        if(!spot)continue;
        leaveBoat(battle,one);
        Object.assign(one,spot);delete one.spawnId;delete one.hubSitting;
        gone.push(one);
      }
      if(!gone.length)throw Error('There is no room to stand there.');
      noteVale(battle,actor);
      return {...say((gone.length>1?actor.name+' and '+(gone.length-1)+' more walk':actor.name+' walks')+' to '+post.name+'.'),moved:true};
    }
    case 'talk':{
      const who=groundOf(actor).folk.find(entry=>entry.hubId===arg),lines=folkLines(battle,who),line=lines[Math.floor(random()*lines.length)];
      const speaker=person(battle,arg);
      log(battle,who.name+': '+line);
      return {status:who.name+' answers.',speech:speaker&&{actorId:speaker.id,name:who.name,lines:[line]}};
    }
    case 'memory':{
      const who=PEOPLE.find(entry=>entry.hubId===arg);
      const words=meelitMemory(arg,actor)??christmasMemory(arg,{errand:Boolean(state.errands[arg==='wilds-hob'?'hob':arg])});
      log(battle,who.name+': '+words);
      // Too long for a bubble: the card that asked shows it.
      return {status:'',memory:{who:who.name,words}};
    }
    case 'errand':{
      if(arg==='perrin'){
        bag.fish.splice(cheapest(bag.fish,'trout'),1);
        state.errands.perrin=true;reward(battle,actor,200,random);
        return say('Perrin weighs the trout, grins, and pays '+actor.name+' 2 gold. “Now that is a fish.”');
      }
      if(arg==='sorrel'){
        bag.moonberries--;state.errands.sorrel=true;grantInventoryItem(actor,{...BREW,quantity:2});
        return say('Mother Sorrel takes the moonberry as if it were a jewel, and gives '+actor.name+' two potions of healing.');
      }
      state.errands.hob=true;reward(battle,actor,500,random);
      return say('Hob whoops, shakes everyone’s hand twice and pays '+actor.name+' 5 gold.');
    }
    case 'brew':
      bag.herbs-=3;bag.mushrooms-=2;useToday(battle,actor,'brew',now);grantInventoryItem(actor,{...BREW});
      return say('Mother Sorrel brews '+actor.name+' a potion of healing.');
    case 'sell':{
      const copper=creelWorth(bag.fish)+forageCount(bag);
      bag.fish=[];for(const kind of Object.keys(FORAGE_NAMES))bag[kind]=0;
      reward(battle,actor,copper,random);
      return say('Hob counts '+coinValueText(copper)+' into '+actor.name+'’s palm.');
    }
    case 'cook':{
      const amount=(arg==='fish'?4:3)+delveLevel(actor),fed=hungry(battle,actor,amount);
      // Nothing is used up on a meal that would do nobody any good.
      if(!fed.length)throw Error('Nobody here would gain anything: temporary hit points don’t add up, and everyone already has '+amount+' or more.');
      let what;
      if(arg==='fish'){what='grills a '+fishName(bag.fish.splice(cheapest(bag.fish),1)[0].id).toLowerCase();}
      else{takeForage(bag,2);what='cooks a foraged stew';}
      for(const eater of fed)eater.tempHp=amount;
      return say(actor.name+' '+what+'. '+(fed.length>1?fed.length+' of you now have ':fed[0].name+' now has ')+amount+' temporary hit points.');
    }
    case 'pie':{
      charge(battle,actor,PIE_COPPER);useToday(battle,actor,'pie',now);
      actor.tempHp=pieHp(actor);
      return say(actor.name+' burns their tongue on one of Maud’s pies and has '+actor.tempHp+' temporary hit points.');
    }
    case 'mend':{
      const hurt=wounded(battle,actor);
      charge(battle,actor,mendPrice(hurt));
      for(const one of hurt){
        heal(one,one.maxHp);
        if(one.hp>0)one.conditions=(one.conditions??[]).filter(effect=>effect.name!=='Unconscious');
      }
      return say('Brother Aldous binds, murmurs and sends '+(hurt.length>1?'all '+hurt.length+' away':hurt[0].name+' away')+' whole.');
    }
    case 'stones':{
      useToday(battle,actor,'stones',now);
      actor.tempHp=Math.max(actor.tempHp??0,4+delveLevel(actor));
      const hint=battle.markers.some(marker=>marker.id==='chest-isle'&&marker.looted)?'The stones hum a tune you almost know.':'You see, for a heartbeat, white stones round a willow, and something buried beneath them.';
      return say(actor.name+' sits among the stones. '+hint);
    }
    case 'cairn':useToday(battle,actor,'cairn',now);return say(actor.name+' adds a stone to the cairn.');
    case 'creep':{
      const owlbear=campFoes(battle,'owlbear')[0];
      const die=1+Math.floor(random()*20),total=die+skillModifier(actor,'stealth');
      if(total>=OWLBEAR_DC){
        state.crept=true;
        return say(actor.name+' creeps past Old Scratch without a sound ('+total+').');
      }
      wake(owlbear);
      return {...say(actor.name+' steps on a bone ('+total+'). Old Scratch opens one enormous eye.'),fight:true};
    }
    case 'wake':wake(campFoes(battle,'owlbear')[0]);return {...say(actor.name+' wakes the owlbear. It is not pleased.'),fight:true};
    case 'board':{
      const crew=boardBoat(battle,actor,arg,followers);
      return {...say(crew.length>1?actor.name+' and '+(crew.length-1)+' more climb into the boat.':actor.name+' climbs into the boat.'),moved:true};
    }
    case 'ashore':goAshore(battle,map,actor);return {...say(actor.name+' steps ashore.'),moved:true};
  }
  throw Error('That can’t be done here.');
}
function wake(owlbear){owlbear.side='hostile';owlbear.name='Old Scratch';}

/** Put a hero's float out where the table can see it, or take it in. */
export function setLine(battle,actor,out,at){
  const spot=out&&(canCast(actor,at)?{x:at.x,y:at.y}:castSpot(actor)),lines=valeState(battle).lines;
  if(spot)lines[actor.id]=spot;else delete lines[actor.id];
}

/** The line comes in, with or without something on it. */
export function reelIn(battle,actor,catchOf,{random=Math.random}={}){
  const state=valeState(battle);
  delete state.lines[actor.id];
  if(!catchOf)return '';
  const entry=FISH[catchOf.id];
  if(!entry)throw Error('That does not live in this lake.');
  const bag=bagOf(battle,actor);
  let text;
  if(entry.junk){
    noteFish(actor,catchOf.id,0);
    if(catchOf.id==='bottle'&&!state.errands.bottle){
      state.errands.bottle=true;reward(battle,actor,300,random);
      text=actor.name+' fishes up a corked bottle. Inside: 3 gold wrapped in a note that says “Sorry about the boat.”';
    }else text=actor.name+' reels in '+entry.junk+'.';
  }else{
    const cm=Math.round(Math.min(entry.max,Math.max(entry.min,Number(catchOf.cm)||entry.min)));
    noteFish(actor,catchOf.id,cm);
    text=actor.name+' lands a '+entry.name.toLowerCase()+', '+cm+' cm.';
    // A full creel keeps whichever fish are worth most.
    const least=bag.fish.length>=CREEL?cheapest(bag.fish):-1;
    if(least<0)bag.fish.push({id:catchOf.id,cm});
    else if(fishPrice(catchOf.id,cm)>fishPrice(bag.fish[least].id,bag.fish[least].cm)){
      const [out]=bag.fish.splice(least,1,{id:catchOf.id,cm});
      text+=' The creel is full, so a '+fishName(out.id).toLowerCase()+' goes back.';
    }else text=actor.name+' catches a '+entry.name.toLowerCase()+' ('+cm+' cm) and lets it go: the creel is full of better fish.';
    if(!(state.fish[catchOf.id]>=cm)){
      text+=state.fish[catchOf.id]?' A new record!':' New in the field journal.';
      state.fish[catchOf.id]=cm;
    }
  }
  log(battle,text);
  recordTale(battle,actor,'Fishing',text);
  return text;
}
export {ARRIVAL};
