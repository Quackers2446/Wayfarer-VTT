import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {driftwoodMap,driftwoodFloor} from '../dist/driftwood-tavern.mjs';
import {seedYpHubScene} from '../dist/hub-quests.mjs';
import {normalizeRoomState} from '../dist/room-state.mjs';
import {tavernConversation,tavernWallet} from '../dist/tavern-life.mjs';
import {cardBackCell,cardCell,cardName,cardStyle,CARD_HEIGHT,CARD_WIDTH} from '../dist/card-faces.mjs';
import {runTavernGame,stakeLabel,TAVERN_STAKES} from '../dist/tavern-games.mjs';
import {tavernGamesPanel} from '../dist/tavern-games-view.mjs';
import {applyRecordEconomy,mergeEconomy,recordEconomy,stageRoomEconomy,syncActorEconomy} from '../dist/character-sync.mjs';
import {copperBalance} from '../dist/coin-purse.mjs';

// The deck: 52 faces on a 15 x 6 sheet of 56 x 80 cards, plus its backs.
{
  const cells=new Set();
  for(const suit of '♥♠♦♣')for(const rank of ['A','2','3','4','5','6','7','8','9','10','J','Q','K']){
    const [column,row]=cardCell(rank+suit);
    assert.ok(column>=2&&column<=14&&row>=0&&row<=3,rank+suit+' sits on the sheet');
    cells.add(column+','+row);
  }
  assert.equal(cells.size,52,'every card has its own place');
  assert.deepEqual(cardCell('A♥'),[2,0]);
  assert.deepEqual(cardCell('K♣'),[14,3]);
  assert.deepEqual(cardBackCell(),[1,2]);
  assert.equal(cardName('10♠'),'10 of spades');
  assert.throws(()=>cardCell('X♠'));
  const png=await readFile(new URL('../dist/assets/pixel/cards.png',import.meta.url));
  assert.equal(png.readUInt32BE(16),15*CARD_WIDTH);
  assert.equal(png.readUInt32BE(20),6*CARD_HEIGHT);
  const credits=JSON.parse(await readFile(new URL('../dist/assets/pixel/credits.json',import.meta.url),'utf8'));
  const credit=credits.packs.find(pack=>pack.file==='assets/pixel/cards.png');
  assert.equal(credit?.license,'CC0-1.0');
  assert.equal(credit.sha256,createHash('sha256').update(png).digest('hex'),'the credited deck is the deck shipped');
}

// The tables show real card art, and a hand that is sixteen, soft seventeen, or twenty-one reads as such.
{
  const hand=cards=>({id:'h',stake:10,dealer:['K♠','7♦'],active:0,outcome:null,payout:0,totalStake:10,
    hands:[{cards,stake:10,doubled:false,outcome:null,payout:0,done:false}]});
  const panel=cards=>tavernGamesPanel({tab:'blackjack',stake:1,bet:'red',state:{blackjack:hand(cards)},elapsed:null,pending:false,balance:1000,animations:null},false);
  const html=panel(['A♥','6♣']);
  assert.match(html,/assets\/pixel\/cards\.png/);
  assert.ok(html.includes(cardStyle(cardCell('A♥'))),'the ace shows its own card');
  assert.ok(html.includes(cardStyle(cardBackCell())),'the hole card shows a back');
  assert.match(html,/Soft 17/);
  assert.doesNotMatch(panel(['K♥','6♣']),/Soft/);
  assert.match(panel(['A♥','K♣']),/>21</);
}

// The roulette table is laid out like the real one: zero, 36 numbers, dozens, and the even-money bets.
{
  const html=tavernGamesPanel({tab:'roulette',stake:2,bet:17,state:{},elapsed:null,pending:false,balance:1000},false);
  for(let number=0;number<=36;number++)assert.match(html,new RegExp('data-id="'+number+'"'),'bet on '+number);
  for(const bet of ['first','second','third','low','even','red','black','odd','high'])assert.match(html,new RegExp('data-id="'+bet+'"'),bet);
  assert.match(html,/data-id="17" aria-pressed="true"/);
}

// The corner has a blackjack table, a roulette table and a dealer who can be reached and talked to.
{
  const props=driftwoodFloor.props;
  assert.equal(props.filter(prop=>prop.kind==='cardtable').length,3);
  assert.equal(props.filter(prop=>prop.kind==='roulette').length,3);
  const battle=newBattle();
  const hero=makeActor({id:'p',name:'Aria',side:'party',hp:20,maxHp:20,currency:{gp:2}});
  battle.actors.push(hero);
  seedYpHubScene(driftwoodMap,battle);
  const dealer=battle.actors.find(actor=>actor.hubId==='rook');
  assert.ok(dealer,'Rook Vell deals at the Driftwood');
  assert.ok(['.','c'].includes(driftwoodFloor.grid[dealer.y][dealer.x]),'and stands on open floor');
  Object.assign(hero,{x:dealer.x-1,y:dealer.y-1});
  const talk=tavernConversation(battle,driftwoodMap,hero,'rook');
  assert.equal(talk?.casino,true,'talking to the dealer opens the tables');
  assert.match(talk.role,/card corner/);
}
// A room saved before the refurnishing is brought up to date: new plan, new ground, the dealer, and no one stuck in a table.
{
  const staleMap=()=>{const map=structuredClone(driftwoodMap);delete map.pixel.revision;map.pixel.props=map.pixel.props.filter(prop=>prop.kind!=='cardtable');return map;};
  const battle=newBattle();
  const hero=makeActor({id:'p',name:'Aria',side:'party',hp:20,maxHp:20,x:15,y:13,sceneKey:driftwoodMap.key});
  battle.actors.push(hero);
  battle.terrain={};battle.wallData={walls:[],doors:[]};
  const state=normalizeRoomState({world:{version:1,maps:{[driftwoodMap.key]:{map:staleMap()}}},currentMap:staleMap(),battle},driftwoodMap);
  assert.equal(state.currentMap.pixel.revision,driftwoodMap.pixel.revision);
  assert.equal(state.world.maps[driftwoodMap.key].map.pixel.props.filter(prop=>prop.kind==='cardtable').length,3);
  seedYpHubScene(state.currentMap,battle);
  assert.ok(battle.actors.some(actor=>actor.hubId==='rook'),'the dealer arrives');
  assert.equal(battle.terrain['12:12'],'difficult','the new table slows movement');
  assert.notDeepEqual([hero.x,hero.y],[15,13],'someone standing in a cask is moved out');
  assert.ok(['.','c'].includes(driftwoodFloor.grid[hero.y][hero.x]),'and nobody is left inside furniture');
  const settled={...battle.terrain};seedYpHubScene(state.currentMap,battle);
  assert.deepEqual(battle.terrain,settled,'seeding again changes nothing');
}
// Wagers run from silver through gold to platinum.
{
  assert.deepEqual(TAVERN_STAKES.map(stakeLabel),['1 sp','2 sp','5 sp','1 gp','5 gp','1 pp','25 gp','5 pp']);
  assert.equal(stakeLabel(10),'1 gp');assert.equal(stakeLabel(50),'5 gp');assert.equal(stakeLabel(100),'1 pp');assert.equal(stakeLabel(250),'25 gp');assert.equal(stakeLabel(500),'5 pp');
  const battle=newBattle();
  const rich=makeActor({id:'r',name:'Rich',side:'party',currency:{pp:6}});
  battle.actors.push(rich);
  const spin=runTavernGame(battle,rich,'spin',{stake:500,bet:'red'},()=>0);
  assert.equal(spin.stake,5000,'five platinum is five thousand copper');
  assert.equal(tavernWallet(rich),6000-5000+spin.payout);
  const poor=makeActor({id:'q',name:'Poor',side:'party',currency:{gp:4}});
  assert.throws(()=>runTavernGame(newBattle(),poor,'spin',{stake:100,bet:'red'},()=>0),/enough coin/);
  const html=tavernGamesPanel({tab:'blackjack',stake:1,bet:'red',state:{},elapsed:null,pending:false,balance:400},false);
  assert.match(html,/data-id="10"[^>]*>/);
  assert.match(html,/data-id="50"[^>]*disabled/,'a chip the purse cannot cover is greyed out');
  assert.doesNotMatch(html,/data-id="5" aria-pressed="false" aria-label="5 sp" disabled/);
}
// A wager already recorded on the sheet must be charged only once when the room settles.
{
  const balance={gp:2,sp:7,cp:2};
  const record={currency:balance,items:[]};
  const battle=newBattle();
  const hero=makeActor({id:'p',name:'Aria',side:'party',currency:{...balance}});
  hero.economyBase=recordEconomy({currency:{...balance,gp:12}});
  battle.actors.push(hero);
  battle.story={tavernGames:{p:{blackjack:{id:'hand',stake:1000,totalStake:1000,active:0,
    dealer:['K♠','6♦'],hands:[{cards:['9♣','8♥'],stake:1000}]}}}};
  const finish=stageRoomEconomy(hero,record);
  const result=runTavernGame(battle,hero,'stand',{},length=>length-1);
  assert.equal(result.payout,2000);
  assert.equal(copperBalance(result.paidCoins),2000);
  assert.ok(Object.keys(result.paidCoins).length>1);
  const {before,after}=finish();
  assert.equal(tavernWallet(record),272,'the sheet waits for the room commit');
  assert.equal(tavernWallet(hero),2272);
  assert.equal(tavernWallet(hero.economyBase),272);
  const interruptedRecord=structuredClone(record);
  syncActorEconomy(structuredClone(hero),interruptedRecord);
  assert.equal(tavernWallet(interruptedRecord),2272,'reconnecting before the sheet saves recovers the payout');
  applyRecordEconomy(record,mergeEconomy(before,after,recordEconomy(record)));
  assert.equal(tavernWallet(record),2272);
  assert.equal(syncActorEconomy(structuredClone(hero),record).recordChanged,false,'reopening the room keeps the payout');
  const html=tavernGamesPanel({tab:'blackjack',stake:100,bet:'red',state:{blackjack:result},elapsed:null,pending:false,
    balance:tavernWallet(hero),animations:null},false);
  assert.match(html,/Wager 10 gp · Payout 20 gp · Net \+10 gp/);
}
// The dealer stands behind his table, two squares left of where he began.
{
  const battle=newBattle();battle.actors.push(makeActor({id:'p',name:'Aria',side:'party',hp:20,maxHp:20}));
  seedYpHubScene(driftwoodMap,battle);
  const dealer=battle.actors.find(actor=>actor.hubId==='rook');
  assert.deepEqual([dealer.x,dealer.y],[12,13]);
  assert.deepEqual(dealer.hubFacing,[0,-1],'he faces his table');
  // A room that saw him in the old place moves him when the tavern is refreshed.
  Object.assign(dealer,{x:14,y:13});delete battle.driftwoodRevision;
  seedYpHubScene(driftwoodMap,battle);
  assert.deepEqual([dealer.x,dealer.y],[12,13]);
}
console.log('Card art, table layouts and the Driftwood card corner verified.');
