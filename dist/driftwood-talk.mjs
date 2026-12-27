// What the regulars at the Driftwood will talk about: an opening line, then [question, answer].
const henryIn = battle => battle.story?.driftwood?.henry !== false;

const meelitGreetings = {
  roseanne: {
    opening: "“Meelit, it’s so nice to see you! Pull up a chair. I’ve got supper on, and I’ve been waiting for an excuse to open that bottle of elven wine with you.”",
    topics: {
      supper: ["Make plans for supper", "“There’s mushroom pie by the hearth and warm bread in the kitchen. I’ll bring two plates. Tell me what you’ve been up to while I pour.”"],
      wine: ["Ask about the elven wine", "“It’s a white from an elven vineyard, dry as anything and smells of pears. I’ve already put two glasses out. Stay long enough for a second.”"],
    },
  },
  henry: {
    opening: "“Meelit, it’s so nice to see you! Sit with me a while. I was just thinking about our adventures around Phandelver. I still laugh remembering us in Wave Echo Cave.”",
    topics: {
      cave: ["Reminisce about Wave Echo Cave", "“Remember how we kept stopping to listen for the sea? By the third time I’d started to pretend it was on purpose. I was glad you were there. I don’t think I’d have laughed half as much in that cave without you.”"],
      phandelver: ["Talk about the old Phandelver days", "“I miss coming back to Phandalin with mud up to my knees and a story I couldn’t wait to tell you. We’d sit down for one drink and suddenly someone was sweeping around our boots.”"],
      roseanne: ["Ask about Mme Roseanne", "Henry smiles toward the bar. “She remembers what people like to eat, even if they’ve only been here once. Last week she left a plate by the hearth for me after a late council meeting. She’d gone to bed, but she’d set out the good mustard. I’m very fond of that woman.”"],
    },
  },
};

export const meelitGreeting = (place,actor) =>
  actor?.name?.toLowerCase().includes("meelit") ? meelitGreetings[place] : undefined;

export const driftwoodTalk = {
  roseanne: {
    opening: battle => "“There you are. Sit, eat, and tell me who you are planning to annoy this week.” " +
      (henryIn(battle) ? "She tops up a cup at the end of the bar without looking at it." : "The cup at the end of the bar is clean and turned over."),
    topics: {
      parts: ["Ask what she buys", "“Eyes, silk, claws, fangs, the good crystal. The Guild wants them and I take them in, so bring me what you cut off things. Full price, which is more than any peddler down there will give you.”"],
      house: ["Ask about the Driftwood", "“I built the first table from a wreck that washed up after a bad winter. Salt wood burns blue and green. People stayed to watch it, and some of them never left. So: Driftwood.”"],
      henry: ["Ask about Lord Henry", "“Henry’s family runs Neverwinter. I run this. He does not get a say in my cellar and I do not get one in his council, which is why we are still together.”"],
      delves: ["Ask about the delve board", "“Somebody has to write down who went where, so it may as well be me. Pick how much trouble you want, have your whole party say yes, and off you go. Come back. I mean that.”"],
      patrons: ["Ask who’s who tonight", "“Gundren is the loud one with the mine. Eldeth is the quiet one with the shield. The drow is Sarith; let him have the dark corner. And the pretty one with the lute is Aneirin, who already knows.”"],
    },
  },
  henry: {
    opening: () => "Lord Henry Hastings has hung his coat on the back of a stool and is pretending to be nobody in particular. “Don’t get up. Please. Nobody here does, and I’ve come to like it.”",
    topics: {
      neverwinter: ["Ask about Neverwinter", "“My family has held Neverwinter a long while. Holding it is mostly drains, bridge tolls and people who are cross about both.”"],
      roseanne: ["Ask about Roseanne", "He watches her for a moment before answering. “She asked me what I did, the first night. I told her. She said that was a pity, and gave me soup.”"],
      work: ["Ask whether he has work", "“Not tonight. Officially I am not here. But if you turn up anything in that Keep with a Neverwinter seal on it, I would be grateful, quietly.”"],
    },
  },
  gundren: {
    opening: () => "Gundren Rockseeker has a sheaf of survey sketches under one elbow and a mug under the other. “Sit, sit. Mind the drawings.”",
    topics: {
      cave: ["Ask about Wave Echo Cave", "“My brothers and I found it: the Forge of Spells and the old Phandelver mines. You can hear the sea booming in there with no sea for leagues. It’s ours, and it wants working.”"],
      trouble: ["Ask what worries him", "“Every goblin with a map thinks he’s a prospector. That, and ore wagons that are late. I’ll want steady hands for the road one of these days.”"],
    },
  },
  eldeth: {
    opening: () => "Eldeth Feldrun sits with her back to the wall and her shield against her knee. “Speak up, then.”",
    topics: {
      home: ["Ask about home", "“Gauntlgrym. I was a long time getting out of the dark and I’m not finished getting back. If I ever don’t, my shield goes to my family. Remember that.”"],
      below: ["Ask for advice below ground", "“Count your light. Count your people. Do both again at every door.”"],
    },
  },
  sarith: {
    opening: () => "Sarith Kzekarit has chosen the one seat the lamps don’t quite reach. He looks at you a long while before he looks away. “What.”",
    topics: {
      below: ["Ask about the Underdark", "“You want a story. It is not a story. It is a great deal of dark with things in it that are patient.”"],
      patrol: ["Ask about his days on patrol", "“We marked the turns with chalk, low enough to find by touch. On the way back I’d count the marks to see how close we were to hot food. Some of those tunnels I can still walk in my sleep.”"],
      spores: ["Ask what Zuggtmoy’s spores did to him", "Sarith sets his cup down. “Little white mushrooms started growing under my collar. At night I could hear singing through the stone. One morning I caught myself humming the tune.”"],
      escape: ["Ask how he made it out", "“I remember the last stretch. Someone took my sleeve. There was a draft coming down the tunnel, warm enough that I could feel it on my face. I kept walking toward it.”"],
      daylight: ["Ask what he’s grateful for up here", "“A door I can open from the inside. A hot cup between my hands.” He looks toward the window. “I still wake early enough to watch it get light. I’m glad I lived to see it.”"],
      here: ["Ask why he stays here", "“She did not ask what I was. She asked if I had eaten.” He turns the cup a quarter turn. “Also the roof does not drip.”"],
    },
  },
  aneirin: {
    opening: () => "Aneirin looks up through his hair, lute across his knee, and smiles as though you were the reason he came. “Something sad, something rude, or something about you?”",
    topics: {
      himself: ["Ask who he is", "“A humble player.” A cord of light runs along the strings as he says it, and dies when he notices you noticing. “Mostly humble.”"],
      news: ["Ask for gossip", "“The lord from Neverwinter is learning to wipe tables. The dwarf will tell you about his cave whether or not you ask. And the Keep on that board has been moving its walls again.”"],
    },
  },
};

// What the regulars make of the heads on the back wall: each speaks of the beaten bosses they care about.
const TROPHY_TALK={
  roseanne:{
    count:"“The Count, over my own bar. He’d hate it, which is the only reason he’s still up there.”",
    mind:"“That thing with the feelers put two of my regulars off calamari. Worth it.”",
    dragon:"“Old Smoulder. I had to move a lantern, and I don’t move lanterns for just anybody.”",
    winter:"“The white one drips when the hearth is high. I’ve put a bowl under it and I’m calling that a feature.”",
    crown:"She stops wiping the cup. “I said no heads in my house. I’ve made my peace. You came back, every one of you, and that goes on the wall too.”",
    castellan:"“An empty helmet. Easiest guest I’ve ever had: no tab, no opinions.”",
    widow:"“I hung her veil where the draught doesn’t reach. She’s cried enough without me helping.”",
    brood:"“Eight eyes, and every one of them on my pies. Nobody sits under that one twice.”",
    tremor:"“That mouth took two men and a ladder to hang. The floor has been very polite since.”",
    tyrant:"“Still warm. I dry dishcloths under it and I won’t be taking questions.”",
    warden:"“You brought me an anvil. To hang. On my wall. I checked the beams twice.”",
  },
  aneirin:{
    count:"He strikes a chord. “Oh, the Count of the Keep had a very fine collar, and now he has nothing below it. I’m still working on the second verse.”",
    mind:"“I tried to write about the Mind Below and kept losing the thought. I think that may be the song.”",
    dragon:"“Old Smoulder rhymes with nothing but shoulder. You could have chosen a more considerate dragon.”",
    winter:"“A winter ballad, at last. Everyone cries, nobody has to mean it.”",
    crown:"He sets the lute aside, which you have not seen him do. “That one I’ll play without the lights.”",
    castellan:"“A knight with nobody inside. I’ve played to rooms like that.”",
    widow:"He plays three slow notes. “That’s as much of hers as I’ll borrow. She’d want the rest left alone.”",
    brood:"“The Brood Queen wants a skipping rhyme, and I refuse to teach children that one.”",
    warlord:"“Gorrak. I’ve got him rhyming with ‘war rack’. He can’t complain.”",
    watcher:"“Don’t hang it facing the stage. I mean it. It had too many opinions when it was alive.”",
    wyrm:"“A green dragon! They lie beautifully, you know. Professionally, I’m a little sorry.”",
    tremor:"“Old Tremor! Finally, a monster that keeps time. Badly.”",
    tyrant:"“The Slag Tyrant rhymes with ‘fire ant’ if you drink first. I have.”",
    warden:"“A hammer that never stopped for anyone. I know a drummer like that.”",
  },
  henry:{
    count:"“There was a Neverwinter seal in that Keep, you know. I’m told its owner no longer objects to anything. Thank you. Quietly.”",
    crown:"“My family has held Neverwinter a long while, and none of us ever hung a king on a tavern wall. I’m a little jealous.”",
  },
  gundren:{
    dragon:"“A dragon’s head! D’you know what a forge like that is worth with nobody breathing on it?”",
    mind:"“My brothers would pay good coin to know that thing’s off the deep road.”",
  },
  eldeth:{
    count:"“Good. The dead should stay where they are put.”",
    dragon:"“Old Smoulder. My mother’s people kept that name on a list. You may strike it off.” She looks at the wall a long while.",
    crown:"She raises her mug an inch, to you. It is the most you have seen her do for anyone.",
  },
  sarith:{
    mind:"“It is quiet down there now.” He turns the cup. “I slept the whole night. I had forgotten that a person can.”",
    crown:"“I have seen what stands on things that are patient. You took it off the board. I did not think that was done.”",
  },
};
/** [question, answer] about the newest-weighted trophy this patron has a view on, or null. */
export function trophyTalk(place,heads){
  const said=["crown","wyrm","watcher","warlord","warden","tyrant","dragon","tremor","brood","mind","widow","castellan","count","winter"]
    .find(id=>heads.includes(id)&&TROPHY_TALK[place]?.[id]);
  return said?["Ask about the wall",TROPHY_TALK[place][said]]:null;
}
