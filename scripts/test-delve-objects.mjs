// What a delve floor offers besides fighting: things to break, parts to sell, and fixtures to use.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {delveMap,seedDelve} from '../dist/delve.mjs';
import {delveLootBlock} from '../dist/delve-result.mjs';
import {BREAKABLE,breakableAt,carriedParts,fixtureCard,gather,lootLying,monsterLoot,part,partsWorth,puzzleSolved,sellParts,smash,useFixture} from '../dist/delve-objects.mjs';
import {shopOffers} from '../dist/shop-stock.mjs';
import {planShopCommit} from '../dist/shop-authority.mjs';
import {performTavernChoice,tavernConversation} from '../dist/tavern-life.mjs';
import {driftwoodMap} from '../dist/driftwood-tavern.mjs';
import {seedYpHubScene} from '../dist/hub-quests.mjs';
import {takeLoot} from '../dist/world-interactions.mjs';
import {vaultControl,vaultMatches} from '../dist/delve-puzzles.mjs';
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
  const {hurt}=smash(battle,map,aria,{x:found.x,y:found.z},{name:'Longsword',reach:5},()=>0);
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

// Each lock has a reachable solution and checks it only when asked.
for(const type of ['balance','circuit','rings']){
  const {map,battle,found}=await find('keep',floor=>floor.puzzles.find(plan=>plan.type===type));
  const aria=battle.actors[0],levers=map.pixel.fixtures.filter(fixture=>fixture.room===found.room&&fixture.kind==='lever');
  const chest=battle.markers.find(marker=>marker.lock==='puzzle-'+found.room);
  assert.ok(chest,'the vault has a locked chest');
  assert.ok(delveLootBlock(battle,map,chest));
  const use=(symbol,choice)=>{
    const lever=levers.find(entry=>entry.symbol===symbol);
    beside(map,battle,aria,lever.x,lever.z);
    useFixture(battle,map,aria,lever.id,choice,()=>0);
  };
  const [first]=found.symbols;
  use(first,'verify');
  assert.ok(aria.hp<24&&!puzzleSolved(battle,found.room));
  const queue=[{values:found.initial,moves:[]}], seen=new Set([found.initial.join()]);
  let solution;
  for(const {values,moves} of queue){
    if(vaultMatches(found,values)){solution=moves;break;}
    for(const symbol of found.symbols){
      const next=vaultControl(found,values,symbol),key=next.join();
      if(seen.has(key))continue;
      seen.add(key);
      queue.push({values:next,moves:[...moves,symbol]});
    }
  }
  assert.ok(solution?.length,`${type} has a reachable, nontrivial solution`);
  for(const symbol of solution)use(symbol,'adjust');
  assert.ok(!puzzleSolved(battle,found.room));
  use(first,'verify');
  assert.ok(puzzleSolved(battle,found.room));
  assert.equal(delveLootBlock(battle,map,chest),'');
}

// A partially pulled lock from an old floor keeps its original rules.
{
  const {map,battle,found}=await find('keep',floor=>floor.puzzles[0]);
  const solution=found.symbols,aria=battle.actors[0];
  map.pixel.puzzles=[{room:found.room,solution}];
  battle.delveFixtures={['puzzle-'+found.room]:{pulled:solution.slice(0,1)}};
  for(const symbol of solution.slice(1)){
    const lever=map.pixel.fixtures.find(entry=>entry.room===found.room&&entry.symbol===symbol);
    beside(map,battle,aria,lever.x,lever.z);
    useFixture(battle,map,aria,lever.id,'pull');
  }
  assert.ok(puzzleSolved(battle,found.room));
}

console.log('delve objects ok');
