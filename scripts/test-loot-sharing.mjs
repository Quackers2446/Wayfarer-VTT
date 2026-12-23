// Coins are split on pickup; items other players could want are rolled for after a moment.
import assert from 'node:assert/strict';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {LOOT_AWARD_MS,joinLootRoll,openChest,passLootRoll,recentLootAwards,resolveLootRolls,splitCoins,takeLoot} from '../dist/world-interactions.mjs';
import {renderLootNotice} from '../dist/game-screen.mjs';
import {map,sequence} from './spell-test-kit.mjs';

const copper=share=>(share.pp??0)*1000+(share.gp??0)*100+(share.ep??0)*50+(share.sp??0)*10+(share.cp??0);
for (const [coins,ways] of [[{gp:10},3],[{pp:1,ep:1,cp:7},4],[{gp:30},3],[{cp:2},3]]) {
  const shares=splitCoins(coins,ways);
  assert.equal(shares.reduce((sum,share)=>sum+copper(share),0),copper(coins),'no coin is lost or minted');
  assert.ok(Math.max(...shares.map(copper))-Math.min(...shares.map(copper))<=1,'shares are even');
}
assert.deepEqual(splitCoins({gp:30},3),[{gp:10},{gp:10},{gp:10}]);

const hero=(id,x,extra={})=>makeActor({id,name:id,side:'party',x,y:5,hp:20,maxHp:20,currency:{},items:[],...extra});
function table({controllers,dropped}={}) {
  const chest={id:'chest',name:'Chest',type:'treasure',x:6,y:5,lootCurrency:{gp:31},items:[{name:'Longsword',quantity:1}],dropped};
  const actors=[hero('ann',5),hero('ben',7),hero('cal',20),hero('gone',8,{dead:true,hp:0}),hero('other',9,{partyId:'party-2'})];
  const battle={...newBattle(),actors,markers:[chest]};
  if (controllers) battle.controllers=controllers;
  return {battle,chest,who:id=>actors.find(actor=>actor.id===id)};
}
const has=(actor,name)=>actor.items.some(item=>item.name===name);

// One player: coins still split across the living party, items go straight to whoever took them.
{
  const {battle,chest,who}=table();
  takeLoot(battle,who('ann'),chest,map);
  assert.deepEqual(['ann','ben','cal'].map(id=>copper(who(id).currency)),[1034,1033,1033]);
  assert.equal(copper(who('gone').currency),0);
  assert.equal(copper(who('other').currency),0,'another party gets nothing');
  assert.ok(has(who('ann'),'Longsword'));
  assert.equal(battle.lootRolls,undefined);
  assert.equal(chest.looted,true);
  assert.equal(who('ben').rewardsRevision,1,'their saved sheet hears about it');
}

// Two players: both enter automatically, with a single entry per player.
{
  const {battle,chest,who}=table({controllers:{ann:'p1',ben:'p2',cal:'p2'}});
  takeLoot(battle,who('ann'),chest,map);
  const [roll]=battle.lootRolls;
  assert.ok(!has(who('ann'),'Longsword'));
  assert.equal(chest.looted,false,'still on the map while it can be claimed');
  assert.throws(()=>takeLoot(battle,who('ben'),chest,map),/Nothing remains/);
  assert.deepEqual(roll.claimants,['ann','ben']);
  assert.throws(()=>joinLootRoll(battle,who('ben'),roll.id,map),/already/);
  assert.throws(()=>joinLootRoll(battle,who('other'),roll.id,map),/another party/);
  joinLootRoll(battle,who('cal'),roll.id,map);
  assert.deepEqual(roll.claimants,['ann','cal'],'the same player can choose a different receiving character');
  joinLootRoll(battle,who('ben'),roll.id,map);
  resolveLootRolls(battle,[roll.id],sequence([.1,.9]));
  assert.ok(has(who('ben'),'Longsword') && !has(who('ann'),'Longsword'));
  assert.match(battle.log.at(-1),/Loot roll for Longsword: ben \d+, ann \d+/);
  const [award]=recentLootAwards(battle,'party-1',map.key);
  assert.deepEqual(award.lootAward.recipients,[{name:'ben',quantity:1}]);
  assert.match(renderLootNotice(award.lootAward),/Received by ben/);
  assert.doesNotMatch(renderLootNotice(award.lootAward),/Me too/);
  assert.deepEqual(recentLootAwards(battle,'party-2',map.key),[]);
  assert.deepEqual(recentLootAwards(battle,'party-1','other-floor'),[]);
  assert.deepEqual(recentLootAwards(battle,'party-1',map.key,award.time+LOOT_AWARD_MS),[]);
  assert.equal(battle.lootRolls,undefined);
  assert.equal(chest.looted,true);
  resolveLootRolls(battle,[roll.id]);
  assert.equal(who('ben').items.length,1,'resolving twice awards nothing more');
  assert.equal(recentLootAwards(battle,'party-1',map.key).length,1);
}

{
  const {battle,chest,who}=table({controllers:{ann:'p1',ben:'p2'}});
  chest.items=[{name:'Potion of Healing',quantity:3}];
  takeLoot(battle,who('ann'),chest,map);
  const [roll]=battle.lootRolls;
  assert.deepEqual(roll.claimants,['ann','ben']);
  resolveLootRolls(battle,[roll.id],sequence([.1,.9]));
  const [award]=recentLootAwards(battle,'party-1',map.key);
  assert.deepEqual(award.lootAward.recipients,[{name:'ben',quantity:2},{name:'ann',quantity:1}]);
  assert.match(renderLootNotice(award.lootAward),/Received by ben × 2, ann × 1/);
  assert.match(battle.log.at(-1),/ben receives 2 × Potion of Healing, ann receives 1 × Potion of Healing/);
}

// Nobody else claims: the first hand gets it. A dropped bag is handed over with no split or wait.
{
  const {battle,chest,who}=table({controllers:{ann:'p1',ben:'p2'}});
  takeLoot(battle,who('ann'),chest,map);
  passLootRoll(battle,who('ben'),battle.lootRolls[0].id,map);
  resolveLootRolls(battle,battle.lootRolls.map(roll=>roll.id));
  assert.ok(has(who('ann'),'Longsword'));
  const dropped=table({controllers:{ann:'p1',ben:'p2'},dropped:true});
  takeLoot(dropped.battle,dropped.who('ann'),dropped.chest,map);
  assert.equal(copper(dropped.who('ann').currency),3100);
  assert.equal(copper(dropped.who('ben').currency),0);
  assert.ok(has(dropped.who('ann'),'Longsword'));
}

// Opening an elevated chest uses the same reach rule as grabbing its contents.
{
  const {battle,chest,who}=table({controllers:{ann:'p1',ben:'p2'}});
  Object.assign(chest,{sealed:true,absoluteAltitudeFt:10});
  openChest(battle,who('ann'),chest,map);
  assert.equal(chest.sealed,undefined);
  assert.equal(copper(who('ann').currency),1034);
  const [roll]=battle.lootRolls;
  assert.deepEqual(roll.claimants,['ann','ben']);
  passLootRoll(battle,who('ben'),roll.id,map);
  joinLootRoll(battle,who('ben'),roll.id,map);
  passLootRoll(battle,who('ann'),roll.id,map);
  passLootRoll(battle,who('ben'),roll.id,map);
  assert.equal(battle.lootRolls,undefined);
  assert.equal(chest.looted,false);
  assert.equal(chest.items[0].name,'Longsword');
}

console.log('test-loot-sharing: ok');
