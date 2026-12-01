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

const {blackjackValue,rouletteMultiplier,ROULETTE_WHEEL,runTavernGame} = await import("../dist/tavern-games.mjs");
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
assert.ok(casino.log.some(line=>/wins roulette.*pocket 0 green.*\+35 sp/i.test(line)), "roulette win logs stake and payout");
assert.ok(casino.log.some(line=>/blackjack/i.test(line)), "blackjack settlement is logged");
assert.throws(()=>runTavernGame(casino,bettor,"spin",{stake:1000,bet:0}),/wager/);
console.log("Blackjack dealing, double down, roulette zero, and saved wagers verified.");
