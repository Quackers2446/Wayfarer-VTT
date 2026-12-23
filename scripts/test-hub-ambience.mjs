import assert from "node:assert/strict";
import {makeActor, newBattle} from "../dist/combat.mjs";
import {moduleMapsOrBuiltin} from "../dist/encounters.mjs";
import {HUB_TABLES, seedHubPatrons, sitAtHubTable, talkToPatron, tickHubAmbience} from "../dist/hub-ambience.mjs";
import {hubActions, runHubAction, seedYpHubScene, YP_FIRST} from "../dist/hub-quests.mjs";

const first = moduleMapsOrBuiltin("YPHub").find((entry) => entry.key === YP_FIRST);
const battle = newBattle();
const hero = makeActor({name: "Hero", side: "party", hp: 20, maxHp: 20, x: 14, y: 17});
battle.actors.push(hero);
seedYpHubScene(first, battle);
seedHubPatrons(first, battle);

assert.ok(battle.actors.some((actor) => actor.hubId === "mira"));
const mira = battle.actors.find((actor) => actor.hubId === "mira");
const talk = talkToPatron(battle, hero, mira);
assert.ok(talk.speech?.actorId === mira.id);

hero.x = HUB_TABLES[0].x; hero.y = HUB_TABLES[0].y;
const actions = hubActions(battle, first, hero);
assert.ok(actions.some((entry) => entry.id.startsWith("sit:")));
const sit = runHubAction(actions.find((entry) => entry.id.startsWith("sit:")).id, battle, first, hero);
assert.equal(hero.hubSitting, HUB_TABLES[0].id);
assert.match(sit.status, /settles/);

battle.story.hub.ambience.nextBark = 0;
const bark = tickHubAmbience(battle, first, [hero], Date.now());
assert.ok(bark?.actorId);
assert.ok(bark.lines?.[0]);
assert.ok(battle.story.hub.ambience.nextBark > Date.now());

// Map Studio used to drop hubId on save — template copies + seed must not duplicate patrons.
{
  const studio = newBattle();
  studio.actors.push(makeActor({
    name: "Mira", side: "neutral", hp: 8, maxHp: 8, x: 3, y: 4,
    // no hubId — as older templates stored them
  }));
  studio.actors.push(makeActor({
    name: "Torvin", side: "neutral", hp: 8, maxHp: 8, x: 6, y: 7,
  }));
  seedHubPatrons(first, studio);
  const miras = studio.actors.filter((actor) => String(actor.name).replace(/\s\d+$/, "") === "Mira");
  const torvins = studio.actors.filter((actor) => String(actor.name).replace(/\s\d+$/, "") === "Torvin");
  assert.equal(miras.length, 1, "Mira must not be duplicated by seed");
  assert.equal(torvins.length, 1, "Torvin must not be duplicated by seed");
  assert.equal(miras[0].x, 3);
  assert.equal(miras[0].y, 4);
  assert.equal(miras[0].hubId, "mira");
  assert.equal(torvins[0].x, 6);
  assert.equal(torvins[0].hubId, "torvin");
}

console.log("Hub ambience: patrons, sit, talk, and ambient barks verified.");

const {blackjackCanSplit,blackjackHands,blackjackValue,prepareTavernGame,rouletteMultiplier,ROULETTE_WHEEL,runTavernGame,tavernGameState} = await import("../dist/tavern-games.mjs");
const {tavernWallet} = await import("../dist/tavern-life.mjs");
assert.equal(blackjackValue(["A♥","A♣","9♠"]),21);
assert.equal(blackjackValue(["K♥","Q♣","2♠"]),22);
assert.equal(rouletteMultiplier(0,0),36);
assert.equal(rouletteMultiplier("even",0),0);
assert.equal(rouletteMultiplier("second",24),3);
assert.equal(new Set(ROULETTE_WHEEL).size,37);
const casino = newBattle();
const bettor = makeActor({id:"bettor",name:"Gambler",side:"party",currency:{gp:10}});
casino.actors.push(bettor);
const opening = runTavernGame(casino,bettor,"deal",{stake:1},()=>1);
assert.equal(opening.player.length,2);
assert.ok(!opening.outcome);
assert.equal(tavernWallet(bettor),990);
assert.throws(()=>runTavernGame(casino,bettor,"spin",{stake:1,bet:0}),/Finish/);
const settled = runTavernGame(casino,bettor,"double",{},()=>1);
assert.equal(settled.player.length,3);
assert.equal(settled.stake,20);
assert.ok(settled.outcome);
assert.throws(()=>runTavernGame(casino,bettor,"stand"),/Deal/);
const preSpin=tavernWallet(bettor);
const result=runTavernGame(casino,bettor,"spin",{stake:1,bet:0},()=>0);
assert.equal(result.pocket,0);
assert.equal(tavernWallet(bettor),preSpin+350);
assert.ok(casino.log.some(line=>/wins roulette.*pocket 0 green.*\+3 gp 5 sp/i.test(line)), "roulette win logs stake and payout");
assert.ok(casino.log.some(line=>/blackjack/i.test(line)), "blackjack settlement is logged");
assert.throws(()=>runTavernGame(casino,bettor,"spin",{stake:1000,bet:0}),/wager/);
console.log("Blackjack dealing, double down, roulette zero, and saved wagers verified.");

{
  const first=makeActor({name:'First player',side:'party',currency:{sp:5}});
  const second=makeActor({name:'Second player',side:'party',currency:{sp:5}});
  const room={...newBattle(),actors:[first,second]};
  const pending=prepareTavernGame(room,second,'deal',{stake:1},()=>1);
  const prediction=structuredClone(room);
  const predicted=pending.run(prediction,prediction.actors[1]);
  const firstHand=runTavernGame(room,first,'deal',{stake:2},()=>1);
  assert.equal(pending.matches(room,second),true,'another player’s hand does not invalidate the deal');
  const secondHand=pending.run(room,second);
  assert.deepEqual(secondHand.player,predicted.player);
  assert.deepEqual(secondHand.dealer,predicted.dealer);
  assert.equal(tavernGameState(room,first).blackjack.id,firstHand.id);
  assert.equal(tavernGameState(room,second).blackjack.id,secondHand.id);
  assert.equal(first.currency.sp,3);
  assert.equal(second.currency.sp,4);
  assert.throws(()=>pending.run(room,second),/hand or purse changed/,'a stale same-character action cannot charge twice');
}

// Splitting: pairs of equal value only, matching wager charged, one card per new hand.
{
  const hand = cards => ({
    outcome:null,active:0,hands:[{cards,stake:10,doubled:false,outcome:null,payout:0,done:false}],
  });
  assert.equal(blackjackCanSplit(null), false);
  assert.equal(blackjackCanSplit(hand(["K♥","9♣"]), 100), false, "mixed ranks cannot split");
  assert.ok(blackjackCanSplit(hand(["K♥","10♣"]), 100), "ten-value pairs can split");
  assert.equal(blackjackCanSplit(hand(["8♥","8♣"]), 5), false, "split needs a matching wager");
  const capped = hand(["8♥","8♣"]);
  capped.hands.push(...Array.from({length:3},() => ({
    cards:["2♥","3♣"],stake:10,doubled:false,outcome:null,payout:0,done:false,
  })));
  assert.equal(blackjackCanSplit(capped, 100), false, "four hands is the cap");

  const splitBattle = newBattle();
  const splitter = makeActor({id:"splitter",name:"Splitter",side:"party",currency:{gp:10}});
  splitBattle.actors.push(splitter);
  splitBattle.story = {tavernGames:{[splitter.id]:{blackjack:{
    id:"split-1",stake:10,dealer:["K♠","7♦"],active:0,outcome:null,payout:0,totalStake:10,
    hands:[{cards:["8♥","8♣"],stake:10,doubled:false,outcome:null,payout:0,done:false}],
  }}}};
  const beforeSplit = tavernWallet(splitter);
  const split = runTavernGame(splitBattle,splitter,"split",{},()=>0);
  assert.equal(split.hands.length, 2);
  assert.equal(split.active, 0);
  assert.deepEqual(split.hands.map(entry => entry.cards.length), [2,2]);
  assert.equal(split.hands[0].stake, 10);
  assert.equal(tavernWallet(splitter), beforeSplit - 10, "split charges a second wager");
  assert.equal(split.outcome, null);
  assert.deepEqual(blackjackHands(split).map(entry => entry.cards.length), [2,2]);
  const standing = runTavernGame(splitBattle,splitter,"stand",{},()=>0);
  assert.equal(standing.active, 1);
  assert.equal(standing.hands[0].done, true);
  assert.equal(standing.outcome, null);
  const splitSettled = runTavernGame(splitBattle,splitter,"stand",{},()=>0);
  assert.ok(splitSettled.outcome);
  assert.ok(splitSettled.hands.every(entry => entry.done && entry.outcome));
  assert.equal(splitSettled.hands[0].outcome, "win");
  assert.equal(splitSettled.hands[1].outcome, "loss");
  assert.equal(splitSettled.payout, 20);
  assert.equal(tavernWallet(splitter), beforeSplit - 10 + splitSettled.payout);
}

// Split aces take exactly one card each, stand automatically, and never pay a natural.
{
  const aceBattle = newBattle();
  const acer = makeActor({id:"acer",name:"Ace",side:"party",currency:{gp:10}});
  aceBattle.actors.push(acer);
  aceBattle.story = {tavernGames:{[acer.id]:{blackjack:{
    id:"split-aces",stake:10,dealer:["K♠","7♦"],active:0,outcome:null,payout:0,totalStake:10,
    hands:[{cards:["A♥","A♣"],stake:10,doubled:false,outcome:null,payout:0,done:false}],
  }}}};
  const beforeAces = tavernWallet(acer);
  // Split draws 10♠ then 2♠: the first ace hand hits 21 but is not a natural.
  const acePicks = [9,1];
  const aces = runTavernGame(aceBattle,acer,"split",{},()=>acePicks.shift());
  assert.equal(aces.hands.length, 2);
  assert.ok(aces.hands.every(entry => entry.splitAces && entry.done));
  assert.deepEqual(aces.hands.map(entry => entry.cards.length), [2,2]);
  const [first,second] = aces.hands;
  assert.equal(blackjackValue(first.cards), 21);
  assert.equal(first.outcome, "win");
  assert.equal(first.payout, 20, "a 21 after a split is not a natural blackjack");
  assert.equal(blackjackValue(second.cards), 13);
  assert.equal(second.outcome, "loss");
  assert.equal(tavernWallet(acer), beforeAces - 10 + aces.payout);
  assert.throws(()=>runTavernGame(aceBattle,acer,"split",{},()=>0), /Deal/, "settled split aces cannot be split again");
}

// Natural blackjack still pays 3:2 (stake returned plus 1.5x).
{
  const naturalBattle = newBattle();
  const lucky = makeActor({id:"lucky",name:"Lucky",side:"party",currency:{gp:10}});
  naturalBattle.actors.push(lucky);
  const beforeNatural = tavernWallet(lucky);
  // Deal order P, D, P, D: A♠, 9♦, K♠, 7♦.
  const picks = [0,33,11,30];
  const natural = runTavernGame(naturalBattle,lucky,"deal",{stake:1},()=>picks.shift());
  assert.deepEqual(natural.hands[0].cards, ["A♠","K♠"]);
  assert.deepEqual(natural.dealer, ["9♦","7♦"]);
  assert.equal(natural.outcome, "blackjack");
  assert.equal(natural.payout, 25);
  assert.equal(tavernWallet(lucky), beforeNatural - 10 + 25);
}

// Table view wires Split for pairs, gates it on the wallet, and animates first-seen cards.
{
  const {tavernGamesPanel} = await import("../dist/tavern-games-view.mjs");
  const pairHand = {
    id:"ui-split",stake:10,dealer:["K♠","7♦"],active:0,outcome:null,payout:0,totalStake:10,
    hands:[{cards:["8♥","8♠"],stake:10,doubled:false,outcome:null,payout:0,done:false}],
  };
  const panel = (balance,animations = null) => tavernGamesPanel({
    tab:"blackjack",stake:1,bet:"red",state:{blackjack:pairHand},elapsed:null,pending:false,balance,animations,
  },false);
  assert.match(panel(1000), /data-id="split"/, "pairs offer Split");
  assert.match(panel(5), /data-id="split" disabled/, "Split waits for the matching wager");
  assert.match(panel(1000,{dealt:["8♥"],revealDealer:false}), /casino-card-dealt/, "new cards animate in");
}


// A doubled hand that busts is already lost, so the dealer does not draw for it.
{
  const bustBattle = newBattle();
  const busty = makeActor({id:"busty",name:"Busty",side:"party",currency:{gp:10}});
  bustBattle.actors.push(busty);
  bustBattle.story = {tavernGames:{[busty.id]:{blackjack:{
    id:"double-bust",stake:10,dealer:["5♦","6♣"],active:0,outcome:null,payout:0,totalStake:10,
    hands:[{cards:["K♥","Q♣"],stake:10,doubled:false,outcome:null,payout:0,done:false}],
  }}}};
  const beforeBust = tavernWallet(busty);
  const picks = [12]; // K♠
  const busted = runTavernGame(bustBattle,busty,"double",{},()=>picks.shift());
  assert.equal(blackjackValue(busted.hands[0].cards), 30);
  assert.equal(busted.hands[0].outcome, "bust");
  assert.equal(busted.dealer.length, 2, "the dealer does not draw against a hand that already busted");
  assert.equal(busted.payout, 0);
  assert.equal(tavernWallet(busty), beforeBust - 10, "the doubled wager is lost");
}

// Paying in coin keeps what you hold: no platinum, no electrum change.
{
  const {payTavern} = await import("../dist/tavern-life.mjs");
  const purse = {currency:{gp:10}};
  payTavern(purse,10);
  assert.deepEqual({gp:purse.currency.gp,sp:purse.currency.sp,ep:purse.currency.ep,cp:purse.currency.cp,pp:purse.currency.pp},{gp:9,sp:9,ep:0,cp:0,pp:0}, "1 sp from 10 gp leaves 9 gp 9 sp");
  const mixed = {currency:{gp:25,sp:3}};
  payTavern(mixed,1);
  assert.deepEqual({gp:mixed.currency.gp,sp:mixed.currency.sp,cp:mixed.currency.cp,pp:mixed.currency.pp,ep:mixed.currency.ep},{gp:25,sp:2,cp:9,pp:0,ep:0}, "gold stays gold when a copper is spent");
  const small = {currency:{cp:5,sp:2,gp:1}};
  payTavern(small,25);
  assert.equal(tavernWallet(small),100+20+5-25);
  assert.equal(small.currency.pp,0);
  assert.equal(small.currency.ep,0);
  const rich = {currency:{pp:1}};
  payTavern(rich,10);
  assert.deepEqual({pp:rich.currency.pp,gp:rich.currency.gp,sp:rich.currency.sp},{pp:0,gp:9,sp:9}, "breaking platinum gives gold and silver back");
  assert.throws(()=>payTavern({currency:{cp:3}},4),/enough coin/);
}

console.log("Blackjack splits, split aces, natural 3:2 payout, and table UI verified.");
