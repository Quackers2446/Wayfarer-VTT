import { escape } from "./format.mjs";
import { CARD_SHEET_URL, cardBackCell, cardCell, cardName, cardStyle } from "./card-faces.mjs";
import {coinText,coinValueText as money} from "./coin-purse.mjs";
import { blackjackActive, blackjackCanSplit, blackjackHands, blackjackPair, blackjackValue, rouletteColor, ROULETTE_OUTSIDE, ROULETTE_WHEEL, stakeLabel, TAVERN_STAKES } from "./tavern-games.mjs";

export const ROULETTE_DURATION = 4300;
const step = 360 / ROULETTE_WHEEL.length;
const wheelGradient = "conic-gradient(from " + (-step/2) + "deg," +
  ROULETTE_WHEEL.map((number,index) => "var(--wheel-"+rouletteColor(number)+") "+index*step+"deg "+(index+1)*step+"deg").join(",") + ")";

function tableButton(action,label,disabled = false) {
  return `<button type="button" class="game-button" data-play="tavern-game" data-id="${action}" ${disabled ? "disabled" : ""}>${label}</button>`;
}

const chipColour = {1:"white",2:"red",5:"green",10:"black",50:"blue",100:"purple",250:"orange",500:"gold"};
/** The wager chips, silver to platinum. A chip the purse can't cover is greyed out. */
function chips(stake,disabled,balance = Infinity) {
  return `<div class="casino-chips" role="group" aria-label="Wager">${TAVERN_STAKES.map(value => {
    const [amount,unit] = stakeLabel(value).split(" ");
    return `<button type="button" class="casino-chip casino-chip-${chipColour[value]}" data-play="tavern-stake" data-id="${value}" aria-pressed="${stake===value}" aria-label="${amount} ${unit}" ${disabled || balance < value*10 ? "disabled" : ""}><span>${amount}<small>${unit}</small></span></button>`;
  }).join("")}</div>`;
}

function playingCard(card,hidden,animation = "",delay = 0) {
  const style = cardStyle(hidden ? cardBackCell("red") : cardCell(card)) + (animation ? `;--card-delay:${delay}ms` : "");
  const label = hidden ? "Face-down card" : cardName(card);
  return `<li class="casino-card${hidden ? " casino-card-back" : ""}${animation ? " " + animation : ""}" style="${style}" role="img" aria-label="${label}"></li>`;
}

const clockwiseNumbers = Array.from({length:36},(_,i)=>i+1);
const handOutcomeLabel = {blackjack:"Blackjack",win:"Win",push:"Push",loss:"Loss",bust:"Bust"};
function handStatus(entry,active) {
  if (entry.outcome) return handOutcomeLabel[entry.outcome] ?? entry.outcome;
  if (entry.done) return "Standing";
  return active ? "Playing" : "";
}

/** A hand's total, and "soft" when an ace is still counting as eleven. */
function handTotal(cards) {
  const value = blackjackValue(cards);
  const hard = cards.reduce((sum,card) => {
    const rank = card.slice(0,-1);
    return sum + (rank === "A" ? 1 : ["J","Q","K"].includes(rank) ? 10 : Number(rank));
  },0);
  return value !== hard && value < 21 ? "Soft " + value : String(value);
}

function blackjack(hand,stake,balance,busy,animations) {
  const hands = blackjackHands(hand);
  const active = blackjackActive(hand);
  const activeIndex = hand?.active ?? 0;
  const totalStake = hands.reduce((sum,entry)=>sum+entry.stake,0);
  const dealt = new Map((animations?.dealt ?? []).map((card,index)=>[card,index*45]));
  const cardView = (card,side,index,hidden) => {
    const revealed = Boolean(animations?.revealDealer && side === "dealer" && index === 1);
    const animation = revealed ? "casino-card-revealed" : dealt.has(card) ? "casino-card-dealt" : "";
    return playingCard(card,hidden,animation,revealed ? 0 : (dealt.get(card) ?? 0));
  };
  const rows = hand ? [
    {label:"Dealer",cards:hand.dealer ?? [],total:active ? "One card hidden" : handTotal(hand.dealer),dealer:true},
    ...hands.map((entry,index)=>({
      label:hands.length>1 ? `Hand ${index+1}` : "Your hand",cards:entry.cards,total:handTotal(entry.cards),
      entry,index,active:active && index === activeIndex,
    })),
  ] : [];
  const text = hand?.outcome ? (hands.length > 1
    ? hands.map((entry,index)=>`Hand ${index+1}: ${handStatus(entry,false)}`).join(" · ")
    : ({blackjack:"Blackjack! Natural 21.",win:"You win.",loss:"The dealer wins.",push:"Push. Your stake is returned.",bust:"Bust. The hand is over."}[hand.outcome]))
    : null;
  const current = hands[activeIndex];
  const canDouble = active && current?.cards.length === 2 && !current.doubled && !current.splitAces && balance >= current.stake;
  const pair = blackjackPair(hand);
  const verdict = hand?.outcome ? (hand.payout > totalStake ? "won" : hand.payout === totalStake ? "push" : "lost") : "";
  const net = (hand?.payout ?? 0) - totalStake;
  const receipt = hand?.outcome ? `Wager ${money(totalStake)} · Payout ${money(hand.payout ?? 0)} · Net ${net > 0 ? "+" : net < 0 ? "−" : ""}${money(Math.abs(net))}` : "";
  return `<div class="casino-blackjack">
    <div class="casino-felt${hand ? "" : " casino-felt-empty"}">
      <p class="casino-felt-rule" aria-hidden="true">Blackjack pays 3 to 2</p>
      ${rows.map(({label,cards,total,dealer,entry,active:isActive}) => `<div class="casino-hand${dealer ? " casino-hand-dealer" : ""}${isActive ? " casino-hand-active" : ""}">
      <p><strong>${label}</strong><span class="casino-total">${total}</span>${entry ? `<em>${handStatus(entry,isActive)}</em>` : ""}${hands.length > 1 && entry?.stake ? `<small>${money(entry.stake)}</small>` : ""}</p>
      <ul aria-label="${label} cards">${cards.map((card,index)=>cardView(card,dealer ? "dealer" : "player",index,dealer && index === 1 && active)).join("")}</ul>
    </div>`).join("") || '<p class="casino-felt-empty-note">Pick a wager and deal the first hand.</p>'}
    </div>
    <p class="casino-outcome${verdict ? " casino-outcome-" + verdict : ""}" role="status">${text ? `${escape(text)} <span class="casino-receipt">${escape(receipt)}</span>` : active ? (hands.length > 1 ? `Hand ${activeIndex+1} of ${hands.length} · ` : "") + "Stake "+money(totalStake) : ""}</p>
    ${hand?.paidCoins ? `<p class="casino-rule">Coins paid · ${escape(coinText(hand.paidCoins))}</p>` : ""}
    <p class="casino-rule">Dealer stands on all 17s. Split pairs up to four hands; split aces take one card each.</p>
    ${active ? `<div class="casino-controls">
      ${tableButton("hit","Hit",busy)}${tableButton("stand","Stand",busy)}
      ${pair ? tableButton("split","Split",busy || !blackjackCanSplit(hand,balance)) : ""}
      ${current?.cards.length === 2 ? tableButton("double","Double down",busy || !canDouble) : ""}
    </div>` : `<div class="casino-controls casino-controls-deal">${chips(stake,busy,balance)}${tableButton("deal","Deal · "+stakeLabel(stake),busy || balance < stake*10)}</div>`}
  </div>`;
}

const outsideRows = {
  first:{column:"2 / span 4",row:4}, second:{column:"6 / span 4",row:4}, third:{column:"10 / span 4",row:4},
  low:{column:"2 / span 2",row:5}, even:{column:"4 / span 2",row:5}, red:{column:"6 / span 2",row:5},
  black:{column:"8 / span 2",row:5}, odd:{column:"10 / span 2",row:5}, high:{column:"12 / span 2",row:5},
};
const outsideHelp = "Straight up pays 35 to 1, dozens 2 to 1, everything else 1 to 1. The zero beats every outside bet.";
function roulette(result,stake,bet,balance,elapsed,pending,busy) {
  const spinning = elapsed != null && elapsed < ROULETTE_DURATION;
  const locked = busy || spinning || pending;
  const pocket = pending ? null : result?.pocket;
  const stop = pocket == null ? 0 : 1440 - step*ROULETTE_WHEEL.indexOf(pocket);
  const rotation = spinning ? stop : stop % 360;
  const style = `--wheel-fill:${wheelGradient};--wheel-stop:${rotation}deg;--wheel-delay:-${Math.floor(elapsed ?? 0)}ms;--wheel-duration:${ROULETTE_DURATION}ms`;
  const betButton = (id,label,colour,place = "") => `<button type="button" class="${colour ? "casino-bet-"+colour : "casino-bet-outside"}"
    ${place ? `style="${place}"` : ""} data-play="tavern-bet" data-id="${id}" aria-pressed="${bet===id}" ${locked ? "disabled" : ""}>${label}</button>`;
  const numberPlace = number => `grid-column:${Math.ceil(number/3)+1};grid-row:${3-((number-1)%3)}`;
  const settled = !spinning && !pending && pocket != null;
  const landed = settled ? `<span class="roulette-landed roulette-landed-${rouletteColor(pocket)}">${pocket}</span>` : "";
  return `<div class="casino-roulette">
    <div class="roulette-visual">
      <div class="roulette-wheel${spinning ? " is-spinning" : ""}" style="${style}" aria-hidden="true">
        <div class="roulette-rotor">${ROULETTE_WHEEL.map((number,index) =>
          `<span class="roulette-label" style="--pocket-angle:${index*step}deg">${number}</span>`).join("")}
          <div class="roulette-hub"><i></i></div>
        </div>
        ${pocket == null ? "" : '<div class="roulette-ball-orbit"><i class="roulette-ball"></i></div>'}
        <span class="roulette-pointer"></span>
      </div>
    </div>
    <div class="roulette-readout">
      ${landed}
      <p class="casino-outcome${settled ? (result.payout > result.stake ? " casino-outcome-won" : result.payout === result.stake ? " casino-outcome-push" : " casino-outcome-lost") : ""}" role="status">${spinning || pending ? "Wheel spinning…" : pocket == null ? "Place a bet and spin the wheel." :
        `${pocket} ${rouletteColor(pocket)} · ${result.payout ? "Payout "+money(result.payout) : "No payout"}`}</p>
      ${settled && result.paidCoins ? `<p class="casino-rule">Coins paid · ${escape(coinText(result.paidCoins))}</p>` : ""}
      <p class="casino-rule">${outsideHelp}</p>
    </div>
    <div class="roulette-betting" role="group" aria-label="Roulette layout">
      <div class="roulette-layout">
        ${betButton(0,"0","green","grid-column:1;grid-row:1 / span 3")}
        ${clockwiseNumbers.map(number=>betButton(number,number,rouletteColor(number),numberPlace(number))).join("")}
        ${Object.entries(ROULETTE_OUTSIDE).map(([id,label])=>betButton(id,label,id==="red"||id==="black"?id:"",`grid-column:${outsideRows[id].column};grid-row:${outsideRows[id].row}`)).join("")}
      </div>
      <div class="casino-controls casino-controls-deal">${chips(stake,locked,balance)}${tableButton("spin","Spin · "+stakeLabel(stake),locked||balance<stake*10)}</div>
    </div>
  </div>`;
}

export function tavernGamesPanel(model,busy) {
  const {tab,stake,bet,state,elapsed,pending,balance,animations} = model;
  busy ||= model.pendingAction;
  const activeHand = Boolean(state.blackjack && !state.blackjack.outcome);
  const spinning = pending || (elapsed != null && elapsed < ROULETTE_DURATION);
  const tabButton = (id,label,glyph,locked) => `<button class="game-button casino-tab" type="button" data-play="tavern-game-tab"
    data-id="${id}" aria-pressed="${tab===id}" ${locked || busy ? "disabled" : ""}><span aria-hidden="true">${glyph}</span> ${label}</button>`;
  const visibleBalance = pending?.balance ?? (spinning ? balance - (state.roulette?.payout ?? 0) : balance);
  return `<div class="tavern-casino" style="--card-sheet:url('${CARD_SHEET_URL}')">
    <div class="casino-menu">
      <div role="group" aria-label="Choose a game">${tabButton("blackjack","Blackjack","♠",spinning)}${tabButton("roulette","Roulette","◉",activeHand||spinning)}</div>
      <span class="casino-purse" aria-label="Character coin">${money(Math.max(0,visibleBalance))}</span>
    </div>
    ${tab==="roulette" ? roulette(state.roulette,stake,bet,balance,elapsed,pending,busy) : blackjack(state.blackjack,stake,balance,busy,animations)}
  </div>`;
}
