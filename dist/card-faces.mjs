// Playing cards from KereneL's CC0 pixel-art deck, packed in assets/pixel/cards.png.
// The sheet is 15 columns by 6 rows of 56x80 cards: column 0 holds the jokers and Bianca, column 1 the
// card backs, and columns 2-14 run Ace to King for hearts, spades, diamonds, clubs, then the two
// colour-blind decks (orange diamonds and blue clubs), which are not used here.
export const CARD_WIDTH=56, CARD_HEIGHT=80;
export const CARD_SHEET_URL=new URL('assets/pixel/cards.png',import.meta.url).href;

const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const SUITS={'♥':0,'♠':1,'♦':2,'♣':3};
const BACKS={red:[1,2],blue:[1,3],orange:[1,4],green:[1,5]};

/** Where a card such as "10♠" sits on the sheet, as [column, row]. */
export function cardCell(card){
  const suit=SUITS[card.at(-1)],rank=RANKS.indexOf(card.slice(0,-1));
  if(suit==null||rank<0)throw Error('Not a playing card: '+card);
  return [rank+2,suit];
}
export const cardBackCell=(back='red')=>BACKS[back]??BACKS.red;

/** The style that shows one cell of the sheet at CARD_WIDTH x CARD_HEIGHT. */
export const cardStyle=([column,row])=>`--card-x:${-column*CARD_WIDTH}px;--card-y:${-row*CARD_HEIGHT}px`;

export const cardName=card=>{
  const rank=card.slice(0,-1),suit=card.at(-1);
  return ({A:'Ace',J:'Jack',Q:'Queen',K:'King'}[rank]??rank)+' of '+({'♥':'hearts','♦':'diamonds','♣':'clubs','♠':'spades'}[suit]);
};
