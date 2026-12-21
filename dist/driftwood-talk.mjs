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
