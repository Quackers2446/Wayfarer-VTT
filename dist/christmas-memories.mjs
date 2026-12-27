// What everyone remembers at Christmas. Each has an old memory of their own, and some go on to
// something the party really did: heads on the wall, a job finished, an errand run.

export const MEMORY_ASK = 'Ask about Christmases past';

/**
 * `told` is what this party has done: the wall's heads, the tavern's jobs, the quest home, and
 * whether this hero has had a present. Each line only speaks of what is true.
 */
const MEMORIES = {
  // ---------- The Driftwood ----------
  roseanne: told => '“My first Christmas here I had one table, one pot and no chairs. Six fishermen ate standing up and told me it was the best night of their winter. I bought chairs the next week so they could never leave.”' +
    (told.heads.length ? ' She glances at the back wall. “And I remember when that was bare. I had no idea how much dusting you’d bring me.”' : ''),
  henry: told => '“At home, Christmas was forty courses and a seating plan. I was eight before I found out it was possible to enjoy one. The first year here she handed me a ladle and told me to make myself useful. I was insufferably happy.”' +
    (told.heads.includes('count') ? ' He lowers his voice. “And this year nobody is writing to me about that Keep. Best present I’ve had. Thank you.”' : ''),
  aneirin: told => '“I used to sing for my supper on Christmas Eve, door to door, one carol and a hopeful face. A baker once paid me in a whole goose to stop. I’ve never been so proud of a performance.”' +
    (told.heads.length ? ' He plucks a string. “These days I sing about you. It pays worse, but nobody asks me to stop.”' : ''),
  gundren: told => '“When we were lads, Nundro got the bigger honey cake every Christmas because he was smallest. Tharden and I measured. Every year. We’ve still not settled it.”' +
    (told.home ? ' He is quiet a moment. “There was a while I thought I’d not sit down to another. You came looking. I don’t forget that.”' : ''),
  eldeth: told => '“In Gauntlgrym we banked the forges on the longest night, and the oldest of us said the names. All of them. I was small and thought it would never end. In the dark below I said them to myself, to be sure I still had them.”' +
    (told.heads.length ? ' She moves her mug an inch towards you. “This year there are people to sit with after. Keep coming back up.”' : ''),
  sarith: told => '“There is no Christmas where I come from. My first one here, she put a parcel in front of me. I waited an hour for the trick. It was socks.” He looks at his feet. “I still have them.”' +
    (told.heads.includes('mind') ? ' “Last winter I did not sleep through a single night. This one is quiet. You did that.”' : ''),
  rook: told => '“One Christmas a paladin lost his boots to me on the wheel and walked home through the snow rather than take them back. Said a bet is a bet. I gave them to Mme Roseanne. She gave them to him with soup in one.”',
  santa: told => '“Ho! I remember my first time down that chimney. She had the fire lit. We have had words about it every year since, and every year there is a mince pie waiting by way of apology.”' +
    (told.present ? ' He eyes you up and down. “And you’re wearing your present well. I do like to see that.”' : ' “Now, ask me what’s in the sack.”'),
  comet: () => 'Comet rests their chin on your shoulder and gazes at the fire, apparently remembering a great many rooftops. Then they sneeze on you.',

  // ---------- The Yawning Portal ----------
  durnan: told => '“First Christmas after I came up out of that hole, I sat on the well cover all night with a sword on my knees. Couldn’t believe nothing was following me. Somebody brought me a plate. I took that as a reason to open a tavern.”' +
    (told.home ? ' “Same as the night your lot walked back in with news. Poured the good barrel for that.”' : ''),
  nella: told => '“My gran made the Christmas stew in a copper you could bath a halfling in. I know, because she did. Never the same day, mind.”' +
    (told.cask === 'done' || told.cask === 'patched' ? ' “And this year’s has ale in it, thanks to whoever stopped that leak.” She looks very hard at you and smiles.' : ''),
  bram: told => '“My old master opened one cask a year, on Christmas night, and made me guess what was in it. I guessed wrong eleven years running. Turns out he didn’t know either.”' +
    (told.cask === 'done' || told.cask === 'patched' ? ' “That stave you wedged is still holding. I look in on it every morning, like a sick friend.”' : ''),
  threestrings: () => '“Had four strings once. One Christmas I traded the fourth for a hot meal and a bed by a fire. Ask me if I’d do it again.” They play a chord with a gap in it. “Every time.”',
  obaya: () => '“In Chult there was no snow, only rain, and my mother hung coins in the doorway so Waukeen could find the house. The year I left, she gave me one. I have never spent it. Please do not tell the other priests.”',
  esvele: told => '“Kressando could never wait. He opened every present early, tied it up again badly, and then acted astonished on the day. I used to be so cross.” She turns her cup. “I have wrapped one for him anyway.”' +
    (told.leads.esvele ? ' “You said you would look. I have thought of that every night this week.”' : ''),
  volo: () => '“Snowed in at a roadhouse outside Baldur’s Gate, one Christmas, with a mimic disguised as the pudding. I wrote eleven pages. My editor cut ten and said nobody would believe a mimic would choose pudding.”',
  cass: told => '“Watch draws lots for the Christmas night shift. I drew it three years running. The third, Durnan sent a pie out to the step and didn’t say a word. Best shift I ever had.”' +
    (told.tally === 'reported' ? ' “And the families had their supplies by midwinter. That was your doing.”' : told.tally === 'settled' ? ' “Heard some families had an unexpectedly good winter. I haven’t asked why.”' : ''),
  mira: told => '“First winter with the stall I sold one torch between Christmas and thaw. One. I wrapped the unsold rope and gave it to my sister as a joke, and she still uses it.”' +
    (told.tally === 'settled' ? ' “This year I’ve a stall to wrap presents on, and I know who to thank for that.”' : told.tally === 'reported' ? ' “This year the Watch counts my ribbon. I suppose I’ve earned that.”' : ''),
  torvin: () => '“Spent one Christmas on the third level. No fire, half a sausage between five of us, and Old Hemmet insisting we sing. Something came to listen. It left during the second verse.” He smiles. “Miss that idiot.”',
  pell: told => '“I used to send every expedition a hamper at Christmas. Very handsome hampers. I never once asked how many people came back to open them. I ask now.”' +
    (told.tally === 'settled' ? ' “And thanks to you there were some I could still take round myself.”' : ''),
  lirael: told => '“My first Christmas keeping the vigil, nobody came. I read the names to an empty room and the well, and somewhere far down, something let me finish.”' +
    (told.bells === 'names' ? ' “This year the room will be full. You gave them that.”' : told.bells === 'quiet' ? ' “This year the families have their names at home, by their own candles.”' : ''),
  'sister-bran': () => '“One Christmas a candle I had lit for a lost delver was still burning when she walked in, thinner and very rude about my bandaging. I let her blow it out herself. I hope for that every year.”',
  osric: told => '“My daughter’s first Christmas, I drew her a map of the house with where every present was hidden. She has asked for a map every year since, and every year she complains it is too easy.”' +
    (told.bells === 'quiet' || told.bells === 'names' ? ' “I haven’t heard three bells since you saw to them. I keep listening for it, out of habit.”' : ''),

  // ---------- Glasswater Vale ----------
  perrin: told => '“Sixty winters on this water. One Christmas it froze so hard I walked to the isle and found a heron stood there, furious. We looked at each other a long while.”' +
    (told.errand ? ' “Still think about that trout you brought me. Had it for two suppers and a breakfast.”' : ''),
  sorrel: told => '“When I was small, the first snow meant mother let the fire talk and we didn’t. We listened till the logs fell. You would be surprised what a house says.”' +
    (told.errand ? ' “Your moonberry is in a jar on the sill. It catches the light of a morning.”' : ''),
  'wilds-hob': told => '“Christmas is the one night I don’t sell anything. Tried once. Sold my own stocking to a goblin and had cold feet till spring.”' +
    (told.errand ? ' “Got my mule-load back this year. You’ve no idea what that does for a man’s mood.”' : ''),
};
// Rook also deals at the Yawning Portal.
MEMORIES.sable = MEMORIES.rook;

// Meelit and these three go back a long way.
const FOR_MEELIT = {
  roseanne: '“Meelit, do you remember your first Christmas back from Phandalin? You fell asleep by the hearth with your boots on and a heel of bread in your hand. I put a blanket over you. I didn’t have the heart to take the bread.”',
  henry: '“Meelit! Remember that first winter after Wave Echo Cave? So glad of the open sky that we stood in the snow grinning at nothing until neither of us could feel our ears. I’d do it again tonight, if you asked.”',
  gundren: '“Wheatloaf! Remember the night we drank to the Forge of Spells and it was so cold the toast froze in the mugs? You said it was an omen. I said it was the ale. We were both very sure.”',
};

export const hasChristmasMemory = place => Object.hasOwn(MEMORIES, place);
export const meelitMemory = (place, actor) => actor?.name?.toLowerCase().includes('meelit') ? FOR_MEELIT[place] : undefined;
export function christmasMemory(place, told = {}) {
  // A second thought with nothing done between carries on the same speech.
  return MEMORIES[place]?.({heads: [], leads: {}, ...told}).replace(/” “/g, ' ');
}
