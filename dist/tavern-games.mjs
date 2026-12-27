import { log } from "./combat.mjs";
import {recordTale} from './action-events.mjs';
import { payTavern, tavernWallet } from "./tavern-life.mjs";
import {coinValueText,creditCoins,receiptCoins} from "./coin-purse.mjs";
import { syncRewardSheets } from "./world-interactions.mjs";
import { noteWager } from "./journal.mjs";

export const ROULETTE_WHEEL = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const red = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
export const rouletteColor = number => number === 0 ? "green" : red.has(number) ? "red" : "black";
// Wagers in silver pieces: silver, then gold (10 sp), then platinum (100 sp) in steps.
export const ROULETTE_DURATION = 4300;
export const TAVERN_STAKES = [1,2,5,10,50,100,250,500];
/** A wager as its biggest whole coin: 1 sp, 5 gp, 1 pp. */
export function stakeLabel(silver) {
  return silver % 100 === 0 ? silver / 100 + " pp" : silver % 10 === 0 ? silver / 10 + " gp" : silver + " sp";
}
export const ROULETTE_OUTSIDE = {
  red:"Red", black:"Black", odd:"Odd", even:"Even", low:"1–18", high:"19–36",
  first:"1st dozen", second:"2nd dozen", third:"3rd dozen",
};
const ranks = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const deck = ["♠","♥","♦","♣"].flatMap(suit => ranks.map(rank => rank+suit));

/** Format a signed coin value. */
export function formatCp(cp) {
  const amount = Math.round(Number(cp) || 0);
  return (amount < 0 ? "−" : "") + coinValueText(Math.abs(amount));
}

function randomIndex(length) {
  const buffer = new Uint32Array(1), limit = 2 ** 32 - (2 ** 32 % length);
  do crypto.getRandomValues(buffer); while (buffer[0] >= limit);
  return buffer[0] % length;
}

export function blackjackValue(cards) {
  let value = 0, aces = 0;
  for (const card of cards) {
    const rank = card.slice(0,-1);
    if (rank === "A") { value += 11; aces++; }
    else value += ranks.indexOf(rank) >= 10 ? 10 : Number(rank);
  }
  while (value > 21 && aces) { value -= 10; aces--; }
  return value;
}

const MAX_BLACKJACK_HANDS = 4;
const blackjackPayouts = {blackjack:2.5,win:2,push:1};

function cardRank(card) {
  const rank = card.slice(0,-1);
  return rank === "A" ? 11 : ranks.indexOf(rank) >= 10 ? 10 : Number(rank);
}

/** Legacy saves stored one hand under `player`; expose both shapes to the view and rules. */
export function blackjackHands(hand) {
  if (!hand) return [];
  if (Array.isArray(hand.hands)) return hand.hands;
  return [{
    cards: hand.player ?? [], stake: Number(hand.stake) || 0, doubled: Boolean(hand.doubled),
    outcome: hand.outcome ?? null, payout: Number(hand.payout) || 0, done: Boolean(hand.outcome),
  }];
}

export function blackjackActive(hand) {
  return Boolean(hand && !hand.outcome && !hand.done);
}

function splitProblem(hand,balance) {
  const hands = hand.hands ?? blackjackHands(hand);
  const current = hands[hand.active ?? 0];
  if (!current || current.done || current.outcome || current.doubled) return "Split is only available on the opening two cards.";
  if (current.splitAces) return "Split aces cannot be split again.";
  if (hands.length >= MAX_BLACKJACK_HANDS) return "You can split at most three times.";
  if (current.cards.length !== 2 || cardRank(current.cards[0]) !== cardRank(current.cards[1])) {
    return "Split needs two cards of equal value.";
  }
  if (Number(balance) < Number(current.stake)) return "You don’t have enough coin to match the split wager.";
  return null;
}

export function blackjackPair(hand) {
  return blackjackActive(hand) && splitProblem(hand,Infinity) === null;
}

export function blackjackCanSplit(hand,balance = Infinity) {
  return blackjackActive(hand) && splitProblem(hand,balance) === null;
}

function normalizeBlackjack(hand) {
  if (Array.isArray(hand.hands)) {
    hand.active = Number.isInteger(hand.active) ? hand.active : 0;
    hand.hands = hand.hands.map(entry => ({
      ...entry,
      doubled: Boolean(entry.doubled),
      payout: Number(entry.payout) || 0,
      done: Boolean(entry.done || entry.outcome),
    }));
    return hand;
  }
  return {
    ...hand,
    hands: blackjackHands(hand),
    active: 0,
    payout: Number(hand.payout) || 0,
    done: Boolean(hand.outcome),
  };
}

function currentHand(hand) {
  return hand.hands[hand.active ?? 0];
}

function allCards(hand) {
  return [...(hand.dealer ?? []), ...blackjackHands(hand).flatMap(entry => entry.cards ?? [])];
}

function draw(hand,target,random) {
  const used = new Set(allCards(hand));
  const available = deck.filter(card => !used.has(card));
  target.push(available[random(available.length)]);
}

/** A 21 after a split or double is not a natural blackjack. */
const isNatural = (hand) => !hand.split && hand.cards.length === 2 && blackjackValue(hand.cards) === 21 && !hand.doubled;

function settleHand(hand,dealer,dealerNatural) {
  if (hand.outcome) return;
  const player = blackjackValue(hand.cards);
  const natural = isNatural(hand);
  hand.outcome = player > 21 ? "bust"
    : natural && dealerNatural ? "push"
    : dealerNatural ? "loss"
    : natural ? "blackjack"
    : dealer > 21 || player > dealer ? "win"
    : player === dealer ? "push" : "loss";
  hand.payout = hand.stake * (blackjackPayouts[hand.outcome] ?? 0);
  hand.done = true;
}

function aggregateOutcome(hands) {
  if (hands.length === 1) return hands[0].outcome;
  const staked = hands.reduce((sum,entry) => sum + entry.stake,0);
  const paid = hands.reduce((sum,entry) => sum + (entry.payout ?? 0),0);
  if (paid > staked) return "win";
  if (paid === staked) return "push";
  return "loss";
}

function syncLegacy(hand) {
  const current = currentHand(hand) ?? hand.hands.at(-1);
  hand.player = current?.cards ?? [];
  hand.stake = current?.stake ?? hand.stake;
  hand.doubled = Boolean(current?.doubled);
  hand.payout = hand.hands.reduce((sum,entry) => sum + (entry.payout ?? 0),0);
  hand.totalStake = hand.hands.reduce((sum,entry) => sum + entry.stake,0);
}

function settleBlackjack(hand) {
  const dealer = blackjackValue(hand.dealer);
  const dealerNatural = hand.dealer.length === 2 && dealer === 21;
  for (const entry of hand.hands) settleHand(entry,dealer,dealerNatural);
  hand.payout = hand.hands.reduce((sum,entry) => sum + (entry.payout ?? 0),0);
  hand.outcome = aggregateOutcome(hand.hands);
  hand.done = true;
  syncLegacy(hand);
}

function advanceBlackjack(hand) {
  while (hand.active < hand.hands.length && hand.hands[hand.active]?.done) hand.active += 1;
}

function finishBlackjack(hand,random) {
  if (!hand.hands.every(entry => entry.done)) {
    syncLegacy(hand);
    return false;
  }
  // The dealer only plays when a hand is still live: not bust (a doubled bust has no outcome yet,
  // so judge the cards) and not a natural, which the dealer cannot improve on or beat.
  if (hand.hands.some(entry => blackjackValue(entry.cards) <= 21 && !isNatural(entry))) {
    while (blackjackValue(hand.dealer) < 17) draw(hand,hand.dealer,random);
  }
  settleBlackjack(hand);
  return true;
}

export function rouletteMultiplier(bet,number) {
  if (typeof bet === "number") return bet === number ? 36 : 0;
  if (number === 0) return 0;
  const wins = {
    red:rouletteColor(number)==="red", black:rouletteColor(number)==="black",
    odd:number%2===1, even:number%2===0, low:number<=18, high:number>=19,
    first:number<=12, second:number>=13&&number<=24, third:number>=25,
  };
  return wins[bet] ? (["first","second","third"].includes(bet) ? 3 : 2) : 0;
}

export function tavernGameState(battle,actor) {
  return battle.story?.tavernGames?.[actor.id] ?? {};
}

export function prepareTavernGame(battle,actor,move,{stake,bet},random=randomIndex) {
  const snapshot=(room,player)=>JSON.stringify([tavernGameState(room,player),tavernWallet(player)]);
  const before=snapshot(battle,actor), actorId=actor.id;
  const draws=[];
  const matches=(room,player)=>player?.id===actorId && snapshot(room,player)===before;
  return {
    matches,
    run(room,player) {
      if (!matches(room,player)) throw new Error("Your hand or purse changed. Review the table before playing again.");
      // A save conflict can replay this click, with the same draws, against a newer room revision.
      let index=0;
      return runTavernGame(room,player,move,{stake,bet},length=>draws[index++] ??= random(length));
    },
  };
}

export function runTavernGame(battle,actor,move,{stake,bet} = {},random = randomIndex) {
  const prior = tavernGameState(battle,actor);
  const balance = tavernWallet(actor);
  const hand = prior.blackjack && normalizeBlackjack(structuredClone(prior.blackjack));
  const active = blackjackActive(hand);
  const current = active ? currentHand(hand) : null;
  if (move === "deal" || move === "spin") {
    if (!TAVERN_STAKES.includes(stake)) throw new Error("Choose a wager in silver pieces.");
    if (active) throw new Error("Finish your blackjack hand first.");
  }
  if (move === "spin" && !(Number.isInteger(bet) && bet >= 0 && bet <= 36) && !Object.hasOwn(ROULETTE_OUTSIDE,bet)) {
    throw new Error("Choose a number or outside bet before spinning.");
  }
  if (["hit","stand","double","split"].includes(move) && !active) throw new Error("Deal a hand first.");
  if (move === "double" && (current.cards.length !== 2 || current.doubled || current.splitAces)) {
    throw new Error("Double down is available on the opening two cards, and not on split aces.");
  }
  if (move === "split") {
    const problem = splitProblem(hand,balance);
    if (problem) throw new Error(problem);
  }

  let result, message;
  switch (move) {
    case "deal": {
      payTavern(actor,stake*10);
      result = {
        id:crypto.randomUUID(),stake:stake*10,dealer:[],
        hands:[{cards:[],stake:stake*10,doubled:false,outcome:null,payout:0,done:false}],
        active:0,outcome:null,payout:0,totalStake:stake*10,
      };
      for (let i=0;i<2;i++) { draw(result,currentHand(result).cards,random); draw(result,result.dealer,random); }
      syncLegacy(result);
      if (blackjackValue(result.player)===21 || blackjackValue(result.dealer)===21) settleBlackjack(result);
      break;
    }
    case "hit":
    case "stand":
    case "double":
    case "split": {
      result = hand;
      const playing = currentHand(result);
      if (move === "double") {
        payTavern(actor,playing.stake);
        playing.stake *= 2;
        playing.doubled = true;
      }
      if (move === "split") {
        const splitStake = playing.stake;
        payTavern(actor,splitStake);
        const [first,second] = playing.cards;
        const splitAces = cardRank(first) === 11;
        const make = card => ({
          cards:[card],stake:splitStake,doubled:false,outcome:null,payout:0,split:true,splitAces,done:false,
        });
        const left = make(first), right = make(second);
        result.hands.splice(result.active,1,left,right);
        draw(result,left.cards,random);
        draw(result,right.cards,random);
        // Split aces receive one card each and stand; other split hands play normally.
        if (splitAces) { left.done = true; right.done = true; }
        else {
          if (blackjackValue(left.cards) >= 21) left.done = true;
          if (blackjackValue(right.cards) >= 21) right.done = true;
        }
      } else {
        if (move !== "stand") draw(result,playing.cards,random);
        if (move === "double" || move === "stand") playing.done = true;
        if (move === "hit") {
          const value = blackjackValue(playing.cards);
          if (value > 21) { playing.outcome = "bust"; playing.payout = 0; playing.done = true; }
          else if (value === 21) playing.done = true;
        }
      }
      advanceBlackjack(result);
      finishBlackjack(result,random);
      break;
    }
    case "spin": {
      payTavern(actor,stake*10);
      const pocket = ROULETTE_WHEEL[random(ROULETTE_WHEEL.length)];
      const payout = stake*10*rouletteMultiplier(bet,pocket);
      result = {id:crypto.randomUUID(),bet,stake:stake*10,pocket,payout};
      break;
    }
    default: throw new Error("Choose a table action.");
  }
  if (result.payout && (move === "spin" || result.outcome)) {
    result.paidCoins = receiptCoins(result.payout,result.id);
    creditCoins(actor.currency ??= {},result.paidCoins);
  }
  battle.story ??= {};
  battle.story.tavernGames ??= {};
  battle.story.tavernGames[actor.id] = {...prior,[move==="spin"?"roulette":"blackjack"]:result};
  if (balance !== tavernWallet(actor)) actor.tavernUpdate = crypto.randomUUID();
  syncRewardSheets(battle);
  if (move === "spin") {
    const betLabel = typeof result.bet === "number" ? String(result.bet) : (ROULETTE_OUTSIDE[result.bet] ?? result.bet);
    const color = rouletteColor(result.pocket);
    const stakeText = formatCp(result.stake);
    if (result.payout > result.stake) {
      message = `wins roulette (bet ${betLabel}, pocket ${result.pocket} ${color}) — stake ${stakeText}, payout ${formatCp(result.payout)} (+${formatCp(result.payout - result.stake)}).`;
    } else if (result.payout === result.stake && result.payout > 0) {
      message = `pushes roulette (bet ${betLabel}, pocket ${result.pocket} ${color}) — stake ${stakeText} returned.`;
    } else {
      message = `loses roulette (bet ${betLabel}, pocket ${result.pocket} ${color}) — lost ${stakeText}.`;
    }
  } else if (result.outcome) {
    const stakeText = formatCp(result.totalStake ?? result.stake);
    const handLabel = outcome => ({blackjack:"natural twenty-one",win:"hand won",loss:"dealer wins",push:"push",bust:"bust"}[outcome]);
    const payout = result.payout ?? 0;
    const net = payout - (result.totalStake ?? result.stake);
    const split = (result.hands?.length ?? 0) > 1;
    const label = split
      ? result.hands.map((entry,index) => `hand ${index+1} ${handLabel(entry.outcome)}`).join(", ")
      : handLabel(result.outcome);
    if (net > 0) {
      message = `wins blackjack (${label}) — stake ${stakeText}, payout ${formatCp(payout)} (+${formatCp(net)}).`;
    } else if (net === 0) {
      message = `pushes blackjack (${label}) — stake ${stakeText} returned.`;
    } else if (payout > 0) {
      message = `loses blackjack (${label}) — stake ${stakeText}, payout ${formatCp(payout)} (−${formatCp(-net)}).`;
    } else {
      message = `loses blackjack (${label}) — lost ${stakeText}.`;
    }
  }
  if (message) {
    noteWager(actor, move === "spin" ? "roulette" : "blackjack", result.totalStake ?? result.stake, result.payout ?? 0);
    log(battle, actor.name + " " + message);
    recordTale(battle, actor, move === "spin" ? "Roulette" : "Blackjack", actor.name + " " + message,
      move === "spin" ? ROULETTE_DURATION : 1200);
  }
  return result;
}
