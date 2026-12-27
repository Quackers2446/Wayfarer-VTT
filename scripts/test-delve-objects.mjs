// What a delve floor offers besides fighting: things to break, parts to sell, and fixtures to use.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {delveMap,seedDelve,THEMES} from '../dist/delve.mjs';
import {delveLootBlock} from '../dist/delve-result.mjs';
import {BREAKABLE,breakableAt,carriedParts,fixtureCard,gather,lootLying,monsterLoot,part,partsWorth,sellParts,smash,useFixture} from '../dist/delve-objects.mjs';
import {shopOffers} from '../dist/shop-stock.mjs';
import {planShopCommit} from '../dist/shop-authority.mjs';
import {performTavernChoice,tavernConversation} from '../dist/tavern-life.mjs';
import {driftwoodMap} from '../dist/driftwood-tavern.mjs';
import {seedYpHubScene} from '../dist/hub-quests.mjs';
import {takeLoot} from '../dist/world-interactions.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {slumbers,sleeperDC} from '../dist/sleepers.mjs';
import {coinText,copperBalance} from '../dist/coin-purse.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
const hero=(name,extra={})=>makeActor({id:name,name,side:'party',level:3,hp:24,maxHp:24,ac:15,x:1,y:1,...extra});
const delve=async(seed,theme='keep')=>{
  const map=delveMap({plan:{id:'00000000-test',seed,step:0,theme},levels:[3,3]});
  const battle=newBattle();
  battle.actors.push(hero('Aria',{items:[],currency:{gp:200}}),hero('Brom',{items:[],currency:{}}));
  await seedDelve(map,battle,monsters);
  return {map,battle};
};
// Stand someone beside a square and take the walls and monsters out of the question.
const beside=(map,battle,actor,x,z)=>{
  battle.actors=battle.actors.filter(entry=>entry.side==='party');
  battle.wallData={...battle.wallData,walls:[],doors:[]};
  map.wallData={...map.wallData,walls:[],doors:[]};
  Object.assign(actor,{x:x+1,y:z,sceneKey:map.key});
};
/** The first floor, over seeds, that has what is asked for. */
const find=async(theme,pick)=>{
  for(let seed=1;seed<200;seed++){
    const made=await delve(seed,theme),found=pick(made.map.pixel);
    if(found)return {...made,found};
  }
  assert.fail('no floor in '+theme+' has that');
};

// Parts: known creatures give them, others nothing; a lord gives twice; every part has a price.
{
  assert.deepEqual(monsterLoot('Commoner'),[]);
  assert.deepEqual(monsterLoot('Giant Spider',{cr:1,random:()=>0}).map(item=>[item.name,item.quantity]),[['Spider eye',2],['Spider silk',1]]);
  assert.equal(monsterLoot('Giant Spider',{cr:1,leader:true,random:()=>0})[0].quantity,4);
  assert.deepEqual(monsterLoot('Skeleton',{cr:.25,random:()=>.9}),[],'small fry are not always worth cutting up');
  for(const offer of shopOffers.filter(offer=>offer.item.part))assert.ok(offer.sell>0&&!offer.buy,offer.id);
}

// The Guild buys parts but never hands them out.
{
  const character=hero('Aria',{items:[part('Spider eye',3)],currency:{}}),purse={gold_cp:0,revision:0};
  const commit=kind=>planShopCommit({character,purse,workspaceRevision:1,receiptId:'receipt-'+kind,command:{kind,offerId:'spider eye|wayfarer',key:'spider eye|wayfarer',quantity:1,characterId:'Aria'}});
  assert.throws(()=>commit('buy'),/not in stock/);
  assert.equal(commit('sell').proceeds,15);
  assert.deepEqual(sellParts(character,undefined,()=>0),{sp:4,cp:5});
  assert.deepEqual(carriedParts(character),[]);
  assert.equal(character.currency.sp,4);
  assert.equal(character.currency.cp,5);
  assert.throws(()=>sellParts(character),/no monster parts/);
}

// Mme Roseanne pays full price for them.
{
  const battle=newBattle();
  battle.actors.push(hero('Aria',{items:[part('Grick beak')],currency:{},x:9,y:12}));
  seedYpHubScene(driftwoodMap,battle);
  const patron=battle.actors.find(actor=>actor.hubId==='roseanne'),aria=battle.actors.find(actor=>actor.id==='Aria');
  Object.assign(aria,{x:patron.x+1,y:patron.y});
  assert.ok(tavernConversation(battle,driftwoodMap,aria,'roseanne').choices.some(choice=>choice.id==='sell-parts'));
  const paid=performTavernChoice(battle,driftwoodMap,aria,'roseanne','sell-parts','Sell');
  assert.equal(copperBalance(aria.currency),500);
  assert.ok(paid.includes(coinText(aria.currency)));
  assert.ok(!tavernConversation(battle,driftwoodMap,aria,'roseanne').choices.some(choice=>choice.id==='sell-parts'));
}

// Every floor scatters things to break, and its monsters carry parts.
{
  for(const theme of ['keep','underdark']){
    const {map,battle}=await delve(3,theme);
    assert.ok(map.pixel.props.filter(prop=>BREAKABLE[prop.kind]).length>=8,theme+' has things to break');
    assert.ok(battle.actors.some(actor=>actor.side==='hostile'&&actor.loot?.some(item=>item.part)),theme+' has parts to take');
  }
}

// Smashing: it goes, it stops giving cover, it may spill, and whoever stands there picks that up.
{
  const {map,battle,found}=await find('underdark',floor=>floor.props.find(prop=>prop.kind==='eggsac'));
  const aria=battle.actors[0];
  beside(map,battle,aria,found.x,found.z);
  assert.ok(breakableAt(battle,map,found.x,found.z));
  smash(battle,map,aria,{x:found.x,y:found.z},null,()=>0);
  assert.equal(breakableAt(battle,map,found.x,found.z),null);
  assert.throws(()=>smash(battle,map,aria,{x:found.x,y:found.z}),/nothing there/);
  assert.equal(lootLying(battle,map).length,1);
  assert.equal(gather(battle,map,aria),1);
  assert.equal(carriedParts(aria)[0][0].item.name,'Spider eye');
  assert.equal(lootLying(battle,map).length,0);
}

// A keg bursts on those beside it; in a fight breaking things costs an attack and needs a weapon.
{
  const {map,battle,found}=await find('keep',floor=>floor.props.find(prop=>prop.kind==='keg'));
  const aria=battle.actors[0];
  beside(map,battle,aria,found.x,found.z);
  battle.round=1;battle.turn=0;battle.order=['Aria'];
  assert.throws(()=>smash(battle,map,aria,{x:found.x,y:found.z}),/Choose a weapon/);
  battle.surfaces=[{id:'spill',kind:'oil',cells:[(found.x+1)+':'+found.z],sceneKey:map.key,expires:60,triggered:{}}];
  const {hurt}=smash(battle,map,aria,{x:found.x,y:found.z},{name:'Longsword',reach:5},()=>0);
  assert.equal(battle.surfaces[0].kind,'fire','the blast lights oil beside it');
  assert.deepEqual(hurt,['Aria']);
  assert.ok(aria.hp<24);
  assert.equal(gather(battle,map,aria),0,'no picking up mid-fight');
}

// The peddler sells a little and buys for less than Roseanne.
{
  const {map,battle,found}=await find('keep',floor=>floor.fixtures.find(fixture=>fixture.kind==='trader'));
  const aria=battle.actors[0];
  beside(map,battle,aria,found.x,found.z);
  aria.items=[part('Spider eye',2)];
  assert.equal(partsWorth(aria),30);
  assert.ok(fixtureCard(battle,map,aria).actions.some(action=>action.id===found.id+'|sell'));
  useFixture(battle,map,aria,found.id,'sell');
  assert.deepEqual(carriedParts(aria),[]);
  const before=aria.currency.gp;
  useFixture(battle,map,aria,found.id,'buy-0');
  assert.ok(aria.currency.gp<before&&aria.items.some(item=>item.name===found.stock[0].name));
  Object.assign(aria,{x:found.x+4});
  assert.throws(()=>useFixture(battle,map,aria,found.id,'buy-0'),/beside/);
}

// Shrines and springs serve each character once.
for(const [kind,choice] of [['shrine','ward'],['fountain','drink']]){
  const {map,battle,found}=await find('keep',floor=>floor.fixtures.find(fixture=>fixture.kind===kind));
  const aria=battle.actors[0];
  beside(map,battle,aria,found.x,found.z);
  useFixture(battle,map,aria,found.id,choice,()=>.6);
  if(kind==='shrine')assert.ok(aria.tempHp>0);
  assert.throws(()=>useFixture(battle,map,aria,found.id,choice),/already had/);
  assert.deepEqual(fixtureCard(battle,map,aria).actions,[]);
}

// Every guarded room has something asleep beside a locked chest, and both kinds of guard turn up.
for(const theme of ['keep','forge','underdark']){
  const kinds={guardian:0,watch:0};
  for(let seed=1;seed<=80;seed++){
    const floor=generateFloor({theme:THEMES[theme],seed,levels:[3,3,3,3]});
    for(const room of floor.rooms.filter(room=>room.type==='puzzle')){
      const say=theme+' '+seed+': ',guard=floor.guards.find(entry=>entry.room===room.index);
      assert.ok(guard,say+'the room is guarded');kinds[guard.kind]++;
      const chest=floor.chests.find(chest=>chest.room===room.index);
      assert.equal(chest.lock,'hoard-'+room.index,say+'its chest is locked');
      assert.ok(floor.fixtures.some(fixture=>fixture.kind==='hoard'&&fixture.x===chest.x&&fixture.z===chest.z),say+'the lock can be worked');
      const taken=new Set([chest.x+','+chest.z,...floor.props.filter(prop=>prop.kind!=='coins').map(prop=>prop.x+','+prop.z)]);
      for(const id of guard.keepers){
        const foe=floor.foes.find(foe=>foe.id===id),side=foe.size==='L'?2:1;
        assert.ok(foe.asleep&&foe.room===room.index,say+'its keepers sleep');
        for(let dx=0;dx<side;dx++)for(let dz=0;dz<side;dz++){
          const cell=(foe.x+dx)+','+(foe.z+dz);
          assert.ok(floor.grid[foe.z+dz][foe.x+dx]!=='#'&&!taken.has(cell),say+foe.name+' has its own square');
          taken.add(cell);
        }
      }
    }
  }
  assert.ok(kinds.guardian&&kinds.watch,theme+' has guardians and sleeping watches');
}

// There is more than one way into a guarded chest, and no way to be shut out of it for good.
for(const kind of ['guardian','watch']){
  let seed=1;
  while(generateFloor({theme:THEMES.keep,seed,levels:[3,3]}).guards[0]?.kind!==kind)seed++;
  const open=async()=>{
    const {map,battle}=await delve(seed),floor=map.pixel,guard=floor.guards[0];
    const keepers=guard.keepers.map(id=>battle.actors.find(actor=>actor.id===floor.id+':'+id));
    const lock=floor.fixtures.find(fixture=>fixture.kind==='hoard'&&fixture.room===guard.room);
    const chest=battle.markers.find(marker=>marker.lock==='hoard-'+guard.room);
    const [aria,brom]=battle.actors;
    const stand=(who,{x,y,z})=>Object.assign(who,{x:x-1,y:z??y});
    const use=(who,choice,roll=.99)=>useFixture(battle,map,who,lock.id,choice,()=>roll);
    const offers=who=>(fixtureCard(battle,map,who)?.actions??[]).map(action=>action.id.split('|')[1]);
    return {map,battle,guard,keepers,captain:keepers[0],lock,chest,aria,brom,stand,use,offers};
  };
  {
    // Ease the key off its holder, then turn it.
    const {map,battle,captain,lock,chest,aria,stand,use,offers}=await open();
    assert.equal(delveLootBlock(battle,map,chest),'It is locked.');
    aria.x=aria.y=0;
    assert.throws(()=>use(aria,'pick'),/Stand beside/);
    stand(aria,captain);
    assert.ok(offers(aria).includes('lift'));
    use(aria,'lift');
    assert.ok(slumbers(captain),'a light hand wakes nobody');
    stand(aria,lock);use(aria,'unlock');
    assert.equal(delveLootBlock(battle,map,chest),'');
    assert.equal(fixtureCard(battle,map,aria),null,'the chest speaks for itself now');
  }
  {
    // A clumsy hand wakes its holder, and the fight knows who did it.
    const {battle,captain,aria,stand,use}=await open();
    stand(aria,captain);use(aria,'lift',0);
    assert.ok(!slumbers(captain));
    assert.equal(captain.sleeper.wokenBy,aria.id);
    assert.match(captain.sleeper.news,/wakes/);
    assert.ok(!battle.delveFixtures['hoard-'+captain.origin.split('-').at(-1)]?.key);
  }
  {
    // Pick it quietly; each character has one go.
    const {map,battle,keepers,lock,chest,aria,brom,stand,use}=await open();
    stand(aria,lock);stand(brom,lock);use(aria,'pick',0);
    assert.ok(delveLootBlock(battle,map,chest));
    assert.throws(()=>use(aria,'pick'),/already tried/);
    use(brom,'pick');
    assert.equal(delveLootBlock(battle,map,chest),'');
    assert.ok(keepers.every(keeper=>!keeper.sleeper.wokenBy||keeper.sleeper.wokenBy===aria.id));
  }
  {
    // Force it: quick, and loud.
    const {map,battle,keepers,lock,chest,aria,stand,use}=await open();
    stand(aria,lock);use(aria,'force');
    assert.equal(delveLootBlock(battle,map,chest),'');
    assert.ok(keepers.every(keeper=>!slumbers(keeper)),'everything wakes');
  }
  {
    // Lulled deeper, they hear less.
    const {captain,lock,aria,stand,use}=await open();
    const before=sleeperDC(captain);
    stand(aria,lock);use(aria,'soothe');
    assert.equal(sleeperDC(captain),Math.max(2,before-5));
    assert.throws(()=>use(aria,'soothe'),/already tried/);
  }
  {
    // With the guard gone, the key is free for the taking and the lock can simply be broken.
    const {map,battle,keepers,captain,lock,chest,aria,stand,use,offers}=await open();
    for(const keeper of keepers)Object.assign(keeper,{hp:0,dead:true});
    stand(aria,captain);
    assert.ok(offers(aria).includes('lift'));
    stand(aria,lock);
    assert.deepEqual(offers(aria).filter(choice=>choice!=='lift'),['force']);
    use(aria,'force',0);
    assert.equal(delveLootBlock(battle,map,chest),'');
  }
}

console.log('delve objects ok');
