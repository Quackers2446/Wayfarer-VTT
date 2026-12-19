import { escape } from "./format.mjs";
import { blackjackActive, blackjackCanSplit, blackjackHands, blackjackPair, blackjackValue, rouletteColor, ROULETTE_OUTSIDE, ROULETTE_WHEEL, TAVERN_STAKES } from "./tavern-games.mjs";

export const ROULETTE_DURATION = 4300;
const step = 360 / ROULETTE_WHEEL.length;
const wheelGradient = "conic-gradient(from " + (-step/2) + "deg," +
  ROULETTE_WHEEL.map((number,index) => "var(--wheel-"+rouletteColor(number)+") "+index*step+"deg "+(index+1)*step+"deg").join(",") + ")";

function money(copper) {
  return [[Math.floor(copper/100),"gp"],[Math.floor(copper/10)%10,"sp"],[copper%10,"cp"]]
    .filter(([amount]) => amount).map(([amount,unit]) => amount+" "+unit).join(" ") || "0 cp";
}

function tableButton(action,label,disabled = false) {
  return `<button type="button" class="game-button" data-play="tavern-game" data-id="${action}" ${disabled ? "disabled" : ""}>${label}</button>`;
}

function chips(stake,disabled) {
  return `<div class="casino-chips" role="group" aria-label="Wager in silver pieces">${TAVERN_STAKES.map(value =>
    `<button type="button" data-play="tavern-stake" data-id="${value}" aria-pressed="${stake===value}" ${disabled ? "disabled" : ""}>${value} sp</button>`).join("")}</div>`;
}

function playingCard(card,hidden,animation = "",delay = 0) {
  const style = animation ? ` style="--card-delay:${delay}ms"` : "";
  if (hidden) return `<li class="casino-card casino-card-back${animation ? " " + animation : ""}"${style} aria-label="Face-down card">◆</li>`;
  const suit = card.at(-1), rank = card.slice(0,-1);
  const name = {A:"Ace",J:"Jack",Q:"Queen",K:"King"}[rank] ?? rank;
  const suitName = {"♥":"hearts","♦":"diamonds","♣":"clubs","♠":"spades"}[suit];
  return `<li class="casino-card ${/[♥♦]/u.test(suit) ? "casino-card-red" : ""}${animation ? " " + animation : ""}"${style} aria-label="${name} of ${suitName}">
    <span aria-hidden="true">${rank}</span><strong aria-hidden="true">${suit}</strong></li>`;
}

const handOutcomeLabel = {blackjack:"Blackjack",win:"Win",push:"Push",loss:"Loss",bust:"Bust"};
function handStatus(entry,active) {
  if (entry.outcome) return handOutcomeLabel[entry.outcome] ?? entry.outcome;
  if (entry.done) return "Standing";
  return active ? "Playing" : "";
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
    {label:"Dealer",cards:hand.dealer ?? [],total:active ? "One card hidden" : blackjackValue(hand.dealer),dealer:true},
    ...hands.map((entry,index)=>({
      label:hands.length>1 ? `Hand ${index+1}` : "Your hand",cards:entry.cards,total:blackjackValue(entry.cards),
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
  return `<div class="casino-blackjack">
    <p class="casino-rule">Dealer stands on 17, including soft 17. Blackjack pays 3:2. Split pairs up to four hands; split aces take one card each.</p>
    <div class="casino-felt">${rows.map(({label,cards,total,dealer,entry,active:isActive}) => `<div class="casino-hand${isActive ? " casino-hand-active" : ""}">
      <p><strong>${label}</strong><span>${total}${entry ? " · " + handStatus(entry,isActive) : ""}${hands.length > 1 && entry?.stake ? " · " + money(entry.stake) : ""}</span></p>
      <ul aria-label="${label} cards">${cards.map((card,index)=>cardView(card,dealer ? "dealer" : "player",index,dealer && index === 1 && active)).join("")}</ul>
    </div>`).join("") || '<p>Select a stake to deal the first hand.</p>'}</div>
    <p class="casino-outcome" role="status">${text ? escape(text) + (hand.payout ? " Returned "+money(hand.payout)+"." : "") : active ? (hands.length > 1 ? `Hand ${activeIndex+1} of ${hands.length} · ` : "") + "Stake "+money(totalStake) : ""}</p>
    ${active ? `<div class="casino-controls">
      ${tableButton("hit","Hit",busy)}${tableButton("stand","Stand",busy)}
      ${pair ? tableButton("split","Split",busy || !blackjackCanSplit(hand,balance)) : ""}
      ${current?.cards.length === 2 ? tableButton("double","Double down",busy || !canDouble) : ""}
    </div>` : `${chips(stake,busy)}${tableButton("deal","Deal",busy || balance < stake*10)}`}
  </div>`;
}

const clockwiseNumbers = Array.from({length:36},(_,i)=>i+1);
const outsideHelp = "Straight up pays 35:1, dozens 2:1, and outside pairs 1:1.";
function roulette(result,stake,bet,balance,elapsed,pending,busy) {
  const spinning = elapsed != null && elapsed < ROULETTE_DURATION;
  const locked = busy || spinning || pending;
  const pocket = pending ? null : result?.pocket;
  const stop = pocket == null ? 0 : 1440 - step*ROULETTE_WHEEL.indexOf(pocket);
  const rotation = spinning ? stop : stop % 360;
  const style = `--wheel-fill:${wheelGradient};--wheel-stop:${rotation}deg;--wheel-delay:-${Math.floor(elapsed ?? 0)}ms;--wheel-duration:${ROULETTE_DURATION}ms`;
  const betButton = (id,label,color) => `<button type="button" class="${color ? "casino-bet-"+color : ""}"
    data-play="tavern-bet" data-id="${id}" aria-pressed="${bet===id}" ${locked ? "disabled" : ""}>${label}</button>`;
  return `<div class="casino-roulette">
    <div class="roulette-visual">
      <div class="roulette-wheel${spinning ? " is-spinning" : ""}" style="${style}" aria-hidden="true">
        <div class="roulette-rotor">${ROULETTE_WHEEL.map((number,index) =>
          `<span class="roulette-label" style="--pocket-angle:${index*step}deg">${number}</span>`).join("")}
          <div class="roulette-hub"></div>
        </div>
        ${pocket == null ? "" : '<div class="roulette-ball-orbit"><i class="roulette-ball"></i></div>'}
        <span class="roulette-pointer"></span>
      </div>
      <p class="casino-outcome" role="status">${spinning || pending ? "Wheel spinning…" : pocket == null ? "The wheel is ready." :
        `${pocket} ${rouletteColor(pocket)} · ${result.payout ? "Returned "+money(result.payout) : "No payout"}`}</p>
    </div>
    <div class="roulette-betting">
      <p class="casino-rule">${outsideHelp}</p>
      <div class="roulette-numbers" role="group" aria-label="Bet on a number">
        ${betButton(0,"0","green")}${clockwiseNumbers.map(number=>betButton(number,number,rouletteColor(number))).join("")}
      </div>
      <div class="roulette-outside" role="group" aria-label="Outside bets">
        ${Object.entries(ROULETTE_OUTSIDE).map(([id,label])=>betButton(id,label,id==="red"||id==="black"?id:"")).join("")}
      </div>
      ${chips(stake,locked)}
      ${tableButton("spin","Spin wheel",locked||balance<stake*10)}
    </div>
  </div>`;
}

export function tavernGamesPanel(model,busy) {
  const {tab,stake,bet,state,elapsed,pending,balance,animations} = model;
  busy ||= model.pendingAction;
  const activeHand = Boolean(state.blackjack && !state.blackjack.outcome);
  const spinning = pending || (elapsed != null && elapsed < ROULETTE_DURATION);
  const tabButton = (id,label,locked) => `<button class="game-button" type="button" data-play="tavern-game-tab"
    data-id="${id}" aria-pressed="${tab===id}" ${locked || busy ? "disabled" : ""}>${label}</button>`;
  const visibleBalance = pending?.balance ?? (spinning ? balance - (state.roulette?.payout ?? 0) : balance);
  return `<div class="tavern-casino">
    <div class="casino-menu">
      <div role="group" aria-label="Choose a game">${tabButton("blackjack","Blackjack",spinning)}${tabButton("roulette","Roulette",activeHand||spinning)}</div>
      <span aria-label="Character coin">${money(Math.max(0,visibleBalance))}</span>
    </div>
    ${tab==="roulette" ? roulette(state.roulette,stake,bet,balance,elapsed,pending,busy) : blackjack(state.blackjack,stake,balance,busy,animations)}
  </div>`;
}
