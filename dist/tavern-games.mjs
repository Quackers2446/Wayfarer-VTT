import { log } from "./combat.mjs";
import { creditTavern, payTavern, tavernWallet } from "./tavern-life.mjs";
import { syncRewardSheets } from "./world-interactions.mjs";

export const ROULETTE_WHEEL = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const red = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
export const rouletteColor = number => number === 0 ? "green" : red.has(number) ? "red" : "black";
export const TAVERN_STAKES = [1,2,5,10]; // Silver pieces.
export const ROULETTE_OUTSIDE = {
  red:"Red", black:"Black", odd:"Odd", even:"Even", low:"1–18", high:"19–36",
  first:"1st dozen", second:"2nd dozen", third:"3rd dozen",
};
const ranks = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const deck = ["♠","♥","♦","♣"].flatMap(suit => ranks.map(rank => rank+suit));

/** Format copper pieces as the largest whole coin unit (gp / sp / cp). */
export function formatCp(cp) {
  const amount = Math.round(Number(cp) || 0);
  if (amount === 0) return "0 cp";
  const sign = amount < 0 ? "−" : "";
  const abs = Math.abs(amount);
  if (abs % 100 === 0) return sign + (abs / 100) + " gp";
  if (abs % 10 === 0) return sign + (abs / 10) + " sp";
  return sign + abs + " cp";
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

function draw(hand,side,random) {
  const used = new Set([...hand.dealer,...hand.player]);
  const available = deck.filter(card => !used.has(card));
  hand[side].push(available[random(available.length)]);
}

function settleBlackjack(actor,hand) {
  const player = blackjackValue(hand.player), dealer = blackjackValue(hand.dealer);
  const natural = player === 21 && hand.player.length === 2 && !hand.doubled;
  const dealerNatural = dealer === 21 && hand.dealer.length === 2;
  const outcome = player > 21 ? "bust"
    : natural && dealerNatural ? "push"
    : dealerNatural ? "loss"
    : natural ? "blackjack"
    : dealer > 21 || player > dealer ? "win"
    : player === dealer ? "push" : "loss";
  hand.outcome = outcome;
  hand.payout = hand.stake * ({blackjack:2.5,win:2,push:1}[outcome] ?? 0);
  if (hand.payout) creditTavern(actor,"cp",hand.payout);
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

export function runTavernGame(battle,actor,move,{stake,bet} = {},random = randomIndex) {
  const prior = tavernGameState(battle,actor);
  const balance = tavernWallet(actor);
  const hand = prior.blackjack;
  const active = hand && !hand.outcome;
  if (move === "deal" || move === "spin") {
    if (!TAVERN_STAKES.includes(stake)) throw new Error("Choose a wager in silver pieces.");
    if (active) throw new Error("Finish your blackjack hand first.");
  }
  if (move === "spin" && !(Number.isInteger(bet) && bet >= 0 && bet <= 36) && !Object.hasOwn(ROULETTE_OUTSIDE,bet)) {
    throw new Error("Choose a number or outside bet before spinning.");
  }
  if (["hit","stand","double"].includes(move) && !active) throw new Error("Deal a hand first.");
  if (move === "double" && (hand.player.length !== 2 || hand.doubled)) throw new Error("Double down is available on the opening two cards.");

  let result, message;
  switch (move) {
    case "deal": {
      payTavern(actor,stake*10);
      result = {id:crypto.randomUUID(),stake:stake*10,player:[],dealer:[]};
      for (let i=0;i<2;i++) { draw(result,"player",random); draw(result,"dealer",random); }
      if (blackjackValue(result.player)===21 || blackjackValue(result.dealer)===21) settleBlackjack(actor,result);
      break;
    }
    case "hit":
    case "stand":
    case "double": {
      result = structuredClone(hand);
      if (move === "double") {
        payTavern(actor,result.stake);
        result.stake *= 2;
        result.doubled = true;
      }
      if (move !== "stand") draw(result,"player",random);
      const player = blackjackValue(result.player);
      if (player >= 21 || move !== "hit") {
        if (player <= 21) {
          while (blackjackValue(result.dealer)<17) draw(result,"dealer",random);
        }
        settleBlackjack(actor,result);
      }
      break;
    }
    case "spin": {
      payTavern(actor,stake*10);
      const pocket = ROULETTE_WHEEL[random(ROULETTE_WHEEL.length)];
      const payout = stake*10*rouletteMultiplier(bet,pocket);
      if (payout) creditTavern(actor,"cp",payout);
      result = {id:crypto.randomUUID(),bet,stake:stake*10,pocket,payout};
      break;
    }
    default: throw new Error("Choose a table action.");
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
    const stakeText = formatCp(result.stake);
    const label = ({blackjack:"natural twenty-one",win:"hand won",loss:"dealer wins",push:"push",bust:"bust"}[result.outcome]);
    if (result.outcome === "push") {
      message = `pushes blackjack (${label}) — stake ${stakeText} returned.`;
    } else if ((result.payout ?? 0) > result.stake) {
      message = `wins blackjack (${label}) — stake ${stakeText}, payout ${formatCp(result.payout)} (+${formatCp(result.payout - result.stake)}).`;
    } else if ((result.payout ?? 0) === result.stake && result.payout > 0) {
      message = `pushes blackjack (${label}) — stake ${stakeText} returned.`;
    } else {
      message = `loses blackjack (${label}) — lost ${stakeText}.`;
    }
  }
  if (message) log(battle, actor.name + " " + message);
  return result;
}
