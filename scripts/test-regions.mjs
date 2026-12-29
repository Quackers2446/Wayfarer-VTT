// The regions beyond the Count's country: every corner can be walked to, the roads open in order, each way
// down grows a floor, and a room that has been everywhere still fits in its save.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {commitRoomState,travelExpedition} from '../dist/room-state.mjs';
import {delveHome,runHubAction,seedYpHubScene,tavernDoors} from '../dist/hub-quests.mjs';
import {AREAS,ALL_POSTS,areaOf,roadShut} from '../dist/wild-areas.mjs';
import {REGIONS,SITES,boonFor} from '../dist/delve-sites.mjs';
import {seedVale,setValeMonsters,valeCard,campRoll} from '../dist/wilds.mjs';
import {delveDeparture,delveMap,seedDelve,setDelveReady,setDelveSite} from '../dist/delve.mjs';
import {finaleBoss} from '../dist/delve-finale-data.mjs';
import {TOWN_SHOPS} from '../dist/town-shops.mjs';
import {driftwoodMap} from '../dist/driftwood-tavern.mjs';
import {worldMapView,gameMap,standing} from '../dist/world-map-view.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
setValeMonsters(monsters);
const area=key=>AREAS.find(entry=>entry.key===key);
const hero=(name,key,x,y,extra={})=>makeActor({id:name,name,side:'party',level:5,hp:40,maxHp:40,ac:16,x,y,sceneKey:key,
  ability:{str:3,dex:2,con:2,int:0,wis:1,cha:0},...extra});
const ids=card=>(card?.actions??[]).map(action=>action.id);
const cleared=(battle,...sites)=>{const records=((battle.story??={}).delveRecords??={})['party-1']??={sites:{}};for(const site of sites)records.sites[site]=1;};
const unique=(list,what)=>assert.equal(new Set(list).size,list.length,what+': '+list.filter((entry,i)=>list.indexOf(entry)!==i));

assert.equal(AREAS.length,2+REGIONS.length);
// ---------- names are not shared between areas ----------
unique(AREAS.flatMap(a=>a.floor.rooms.map(room=>room.name)),'places');
unique(AREAS.flatMap(a=>a.camps.map(camp=>camp.id)),'camps');
unique(AREAS.flatMap(a=>a.floor.chests.map(chest=>chest.id)),'chests');
unique(ALL_POSTS.map(post=>post.id),'signposts');
unique(AREAS.flatMap(a=>a.folk.map(person=>person.hubId)),'people');
for(const post of ALL_POSTS)if(post.place)assert.ok(post.area.floor.rooms.some(room=>room.name===post.place),post.name+' names a place of its area');

// ---------- the ground of each region ----------
for(const region of REGIONS){
  const reached=region.reach(),at=(x,z)=>reached.has(x+':'+z),name=region.title;
  const beside=(x,z)=>[[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>at(x+a,z+b));
  for(const person of region.folk)assert.ok(beside(person.x,person.z),name+': '+person.name+' can be walked to');
  for(const chest of region.chests)assert.ok(beside(chest.x,chest.z),name+': '+chest.id+' can be opened');
  for(const post of region.posts)assert.ok(at(...post.land),name+': '+post.name+' can be landed at');
  for(const camp of region.camps)for(const [,foe,x,z] of camp.foes)assert.ok(at(x,z),name+': '+foe+' stands on open ground');
  for(const [id,site] of Object.entries(region.sites))assert.ok(at(site.x,site.z),name+': the way down at '+id+' is open');
  for(const [x,z] of region.rescue.spots)assert.ok(region.walkable(x,z),name+': somewhere to wake at '+x+','+z);
  for(const item of region.forage)assert.ok(beside(item.x,item.z),name+': '+item.id+' can be gathered');
  for(const room of region.floor.rooms){
    const cx=room.x+room.w/2,cz=room.z+room.d/2,far=Math.min(room.w,room.d)/2;
    assert.ok([...reached].some(key=>{const [x,z]=key.split(':').map(Number);return Math.hypot(x-cx,z-cz)<=far;}),name+': '+room.name+' can be found');
  }
  assert.ok(region.map.wallData.walls.length<2000,name+': walls fit in a room');
  assert.ok(JSON.stringify(region.map).length<200_000&&JSON.stringify(region.terrain()).length<200_000,name+' stays light');
}

// ---------- the roads ----------
for(const from of AREAS)for(const exit of from.exits){
  const to=area(exit.to);
  assert.ok(to,exit.action+' leads somewhere');
  assert.ok(from.walkable(exit.square.x,exit.square.y),exit.action+' can be stood at');
  assert.ok(to.walkable(exit.landing.x,exit.landing.y),exit.action+' lands on open ground');
  assert.ok(to.exits.every(other=>other.square.x!==exit.landing.x||other.square.y!==exit.landing.y),exit.action+' does not land on the way back');
  assert.ok(to.exits.some(other=>other.to===from.key),to.title+' has a way back to '+from.title);
  assert.equal(Boolean(exit.needs),Boolean(exit.shut),exit.action+' says why it is shut');
}
const walk=(battle,fromKey,action)=>{
  const from=area(fromKey),exit=from.exits.find(entry=>entry.action===action),actor=battle.actors[0];
  Object.assign(actor,{sceneKey:from.key,x:exit.square.x,y:exit.square.y});
  return runHubAction(action,battle,from.map,actor);
};
{
  const battle=newBattle();
  battle.actors.push(hero('Aria','glasswater-vale',5,97));
  // In the order a party comes to them: each road is shut until what is before it is beaten.
  for(const [from,action,needs] of [
    ['glasswater-vale','walk-caves',['castle']],['the-deep-ways','walk-underdark',[]],['counts-march','walk-ash',['castle']],
    ['the-underdark','walk-hold',['mind']],['the-ashlands','walk-frost',['forge']],
    ['the-broken-hold','walk-crown-hold',['castle','mind','forge','hold','frost']],['the-frozen-reach','walk-crown-frost',['castle','mind','forge','hold','frost']],
  ]){
    delete battle.story?.delveRecords;
    assert.ok(tavernDoors(area(from).map).some(door=>door.action===action),action+' is marked on the board');
    if(needs.length){
      const shut=walk(battle,from,action);
      assert.ok(!shut.travelActor&&shut.status,action+' is shut at first');
      cleared(battle,...needs.slice(0,-1));
      assert.ok(!walk(battle,from,action).travelActor,action+' wants all of '+needs);
      cleared(battle,...needs);
    }
    const open=walk(battle,from,action);
    assert.ok(open.travelActor&&open.together,action+' opens');
    assert.ok(areaOf(open.travelActor));
  }
}

// ---------- who is there ----------
const arrive=async region=>{
  const battle=newBattle(),{x,y}=region.arrival;
  battle.actors.push(hero('Aria',region.key,x,y),hero('Brom',region.key,x+1,y));
  await seedVale(region.map,battle,{now:1_000_000});
  seedYpHubScene(region.map,battle);
  return battle;
};
for(const region of REGIONS){
  const battle=await arrive(region),aria=battle.actors[0];
  for(const person of region.folk){
    assert.ok(battle.actors.some(actor=>actor.hubId===person.hubId),person.name+' is about');
    Object.assign(aria,{x:person.x,y:person.z+1});
    const card=valeCard(battle,region.map,aria);
    assert.ok(ids(card).includes('vale|talk|'+person.hubId),person.name+' can be talked to');
    if(person.shop){
      assert.equal(TOWN_SHOPS[person.shop].keeper,person.hubId,person.shop+' is kept by '+person.name);
      assert.equal(ids(card).includes('vale|shop|'+person.shop),!person.site,person.name+(person.site?' is shut at first':' trades'));
      if(person.site){
        assert.ok(SITES[person.site]?.side,person.name+' waits on a side delve');
        cleared(battle,person.site);
        assert.ok(ids(valeCard(battle,region.map,aria)).includes('vale|shop|'+person.shop),person.name+' opens shop');
      }
    }
  }
  for(const camp of region.camps){
    assert.ok(campRoll(camp,40).length===camp.foes.length&&campRoll(camp,2).length===1,camp.name+' scales with the party');
    assert.ok(battle.actors.some(actor=>actor.origin==='vale-camp-'+camp.id),camp.name+' is held');
  }
  assert.equal(battle.markers.filter(marker=>marker.id.startsWith('chest-')).length,region.chests.length,region.title+' has its chests');
}

// ---------- every way down ----------
for(const [id,site] of Object.entries(SITES)){
  const home=area(site.area);
  assert.ok(home,id+' is somewhere');
  const battle=newBattle();
  battle.actors.push(hero('Aria',home.key,site.x,site.z));
  const aria=battle.actors[0];
  assert.ok(ids(valeCard(battle,home.map,aria)).includes('vale|delve|'+id),id+' can be gone down');
  // With everything that helps it already done.
  cleared(battle,...Object.entries(SITES).filter(([,other])=>other.boon?.for===id).map(([other])=>other));
  setDelveSite(battle,aria,id);
  const plan=setDelveReady(battle,aria,true,()=>.4);
  assert.equal(plan.site,id);assert.equal(plan.theme,site.theme,id);
  if(site.boss){assert.equal(plan.boss,site.boss,id+' has its own master');assert.equal(finaleBoss(site.theme,site.boss).id,site.boss);}
  assert.deepEqual(plan.boon??null,site.side?null:boonFor(battle,id));
  const departure=delveDeparture(battle,aria,plan),depth=site.side||site.floors===1?1:site.floors;
  const floor=delveMap({plan:departure.plan,levels:departure.levels,depth});
  assert.equal(floor.delveFloors,site.floors,id+' floors');
  assert.equal(Boolean(floor.pixel.finale),!site.side,id+' ends as it should');
  const run=newBattle();
  run.story={delveRun:{id:plan.id,purseVersion:1,start:{}}};
  run.actors.push(structuredClone(aria));run.actors[0].sceneKey=floor.key;
  await seedDelve(floor,run,monsters);
  assert.ok(run.actors.some(actor=>actor.side==='hostile'),id+' is not empty');
  assert.equal(delveHome(floor).key,home.key,id+' lets out where it was entered');
}
// A side delve's help takes something off the boss.
{
  const bottom=weaken=>delveMap({plan:{id:'w'+weaken,seed:9,step:0,theme:'forge',site:'forge',boss:'dragon',...(weaken&&{boon:{lines:[],fewer:0,weaken}})},levels:[6,6,6],depth:3});
  const hp=[];
  for(const weaken of [0,.15]){
    const floor=bottom(weaken),battle=newBattle();
    battle.actors.push(hero('A',floor.key,0,0,{level:6}));
    await seedDelve(floor,battle,monsters);
    hp.push(battle.actors.find(actor=>actor.delveFinale&&actor.delveLord).maxHp);
  }
  assert.ok(hp[1]<hp[0],'the dragon is weaker without its clutch: '+hp);
}

// ---------- a room that has been everywhere ----------
{
  const battle=newBattle();
  battle.actors.push(...['A','B','C','D','E','F'].map(name=>hero(name,'glasswater-vale',140,110)));
  let room=null;
  for(const each of [...AREAS,...AREAS.slice().reverse()]){
    if(!room){await seedVale(each.map,battle,{now:1});room=commitRoomState({},each.map,battle);continue;}
    if(room.currentMap.key===each.key)continue;
    room=travelExpedition(room,structuredClone(each.map));
    const here=room.battle.actors.filter(actor=>actor.side==='party');
    here.forEach((actor,i)=>Object.assign(actor,{x:each.arrival.x+i%3,y:each.arrival.y+Math.floor(i/3)}));
    await seedVale(each.map,room.battle,{now:1});
    room=commitRoomState(room,each.map,room.battle);
  }
  room=travelExpedition(room,structuredClone(driftwoodMap));
  const size=new TextEncoder().encode(JSON.stringify(room)).length;
  console.log('a room that has been everywhere saves as',Math.round(size/1024),'KB');
  assert.ok(size<900*1024,'well under the 1,280 KB a room may weigh');
}

// ---------- the world map ----------
{
  const vale={key:'glasswater-vale'};
  assert.ok(gameMap().items.every(item=>!['cave','darkgate','volcano','ruin','spires'].includes(item.kind)));
  const open=places=>gameMap(places).paths.filter(path=>path.kind==='open').length;
  assert.equal(open([]),2);
  assert.ok(open(['The Ash Road'])>2&&open(['The Snow Road'])>2&&open(['The Stair Head'])>2);
  for(const region of REGIONS){
    const spot=standing({name:'a',x:region.arrival.x,y:region.arrival.y,sceneKey:region.key},vale);
    assert.ok(spot?.where,region.title+' is on the map');
    const entry=region.floor.rooms[0].name;
    assert.doesNotThrow(()=>worldMapView({map:vale,places:[entry]}));
  }
  assert.doesNotMatch(worldMapView({map:vale,places:['The Ash Road','The Snow Road','The Stair Head','The Under Way']}).markup,/not yet walked/);
}
console.log('regions ok');

// The map only shows what has been walked near: a fresh room knows little, and walking opens it up.
{
  const {markSeen,knownGround,SIGHT}=await import('../dist/explored.mjs');
  const {AREAS}=await import('../dist/wild-areas.mjs');
  const state={places:[]};
  for(const area of AREAS){
    const fresh=knownGround(state,area);
    if(!area.known)assert.equal(fresh.tiles.some(Boolean),false,area.key+' starts unexplored');
  }
  const under=AREAS.find(area=>area.key==='the-underdark'),{x,y}=under.arrival;
  markSeen(state,under,[{x,y}]);
  const walked=knownGround(state,under);
  assert.ok(walked.at(x,y)&&walked.at(x-SIGHT+3,y),'what is close by is seen');
  assert.equal(walked.at(x-SIGHT*3,y),false,'what is far off is not');
  const kept=state.seen[under.key];
  markSeen(state,under,[{x,y}]);
  assert.equal(state.seen[under.key],kept,'standing still changes nothing');
  assert.ok(kept.length<300,'an area costs little to save');
  // A place already in the journal is on the map, for rooms that walked it before the map kept track.
  const room=under.floor.rooms.at(-1);
  assert.ok(knownGround({places:[room.name]},under).at(Math.floor(room.x+room.w/2),Math.floor(room.z+room.d/2)),'journal places show');
  const vale=AREAS[0];
  assert.ok(knownGround(state,vale).at(vale.arrival.x,vale.arrival.z),'the city is known from the start');
  console.log('explored ground ok');
}

// Small finds are laid over every area, never wall anything off, and each does its one thing.
{
  const {AREAS}=await import('../dist/wild-areas.mjs');
  const {FINDS}=await import('../dist/wild-finds.mjs');
  const {valeCard,valeUse,picked,FIND_AGAIN_MS}=await import('../dist/wilds.mjs');
  const {tacticalPayload}=await import('../worker/tactical-relay.mjs');
  const {shyness}=await import('../dist/petting.mjs');
  let used=0;
  for(const area of AREAS){
    assert.ok(area.finds.length>=10,area.key+' has plenty to come across');
    for(const find of area.finds){
      const actor={id:'h',name:'Ada',side:'party',kind:'character',sceneKey:area.key,hp:10,maxHp:10,level:3,currency:{cp:5},conditions:[],items:[]};
      const battle={actors:[actor],story:{visited:[]},log:[],markers:[],terrain:{},features:[],controllers:{}};
      for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(actor.x===undefined&&(dx||dz)&&area.walkable(find.x+dx,find.z+dz))Object.assign(actor,{x:find.x+dx,y:find.z+dz});
      assert.notEqual(actor.x,undefined,area.key+' '+find.type+' can be walked up to');
      const offered=()=>valeCard(battle,area.map,actor,{now:1e9})?.actions.find(entry=>entry.id==='vale|find|'+find.id);
      assert.ok(offered(),find.type+' offers something');
      assert.ok(valeUse(battle,area.map,actor,'find',find.id,{now:1e9}).status);
      const {act}=FINDS[find.type];
      if(['search','mine','gather'].includes(act)){
        assert.ok(offered().disabled,find.type+' is spent for a while');
        assert.ok(picked(battle,1e9).includes(find.id));
        assert.equal(picked(battle,1e9+FIND_AGAIN_MS).includes(find.id),false,'and comes back');
      }
      if(act==='build')assert.ok(!offered()&&picked(battle,9e9).includes(find.id),'a snowman stays built');
      used++;
    }
  }
  // Petting is passed round the table like a wave, and only for an animal that could exist.
  const meta={controller:'c',sessionId:'s',tacticalRevision:4,tactical:{actorId:'h',sceneKey:'glasswater-vale',partyId:'p',cols:208,rows:240}};
  assert.equal(tacticalPayload({type:'pet',actorId:'h',herd:3,n:1,revision:1},meta).herd,3);
  assert.equal(tacticalPayload({type:'pet',actorId:'h',herd:-1,n:1},meta),null);
  assert.equal(tacticalPayload({type:'pet',actorId:'someone',herd:3,n:1},meta),null);
  assert.ok(shyness('rabbit',false)<2.3&&shyness('cat',false)===0,'small things let a hand reach them');
  assert.ok(shyness('deer',false)>2.3&&shyness('deer',true)<2.3,'a deer comes only to food');
  console.log('finds and petting ok ('+used+' finds)');
}
