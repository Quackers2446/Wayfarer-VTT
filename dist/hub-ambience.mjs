/** Authored patrons, ambient barks, and casual table seating for the Driftwood Tavern and the Yawning Portal. */

import {distanceFt, lineClear, log, makeActor, occupies} from "./combat.mjs";
import {bestiaryTokenPath} from "./rules-library.mjs";
import {DRIFTWOOD} from "./driftwood-tavern.mjs";
import {isChristmas} from "./season.mjs";
import {AREAS} from "./wild-areas.mjs";

const YP_FIRST = "/assets/yawning-portal/1st-floor.webp";
const YP_SECOND = "/assets/yawning-portal/2nd-floor.webp";
const YP_THIRD = "/assets/yawning-portal/3rd-floor.webp";
const YP_CELLAR = "/assets/yawning-portal/cellar.webp";
const isYpHub = (map) => map?.module === "YPHub";

const COMMONER = bestiaryTokenPath({name: "Commoner", source: "MM"});
const NOBLE = bestiaryTokenPath({name: "Noble", source: "MM"});
const GUARD = bestiaryTokenPath({name: "Guard", source: "MM"});
const VETERAN = bestiaryTokenPath({name: "Veteran", source: "MM"});
const ACOLYTE = bestiaryTokenPath({name: "Acolyte", source: "MM"});

/** Table benches the party can sit at (first floor common room). */
export const HUB_TABLES = [
  {id: "table-east", x: 15, y: 17, floor: YP_FIRST, label: "Sit at the east table"},
  {id: "table-south", x: 19, y: 19, floor: YP_FIRST, label: "Sit near the hearth tables"},
  {id: "driftwood-west", x: 4, y: 8, floor: DRIFTWOOD, label: "Pull up a chair"},
  {id: "driftwood-south", x: 10, y: 8, floor: DRIFTWOOD, label: "Sit at the east table"},
];

export const HUB_PATRONS = [
  {
    hubId: "sable", name: "Rook Vell", formerName: "Sable", x: 7, y: 17,
    statName: "Noble", source: "MM", tokenArt: NOBLE,
    lines: ["Twenty-one pays three to two. The wheel has one green zero.", "If it lands on the zero again, it's the wheel's turn to buy a drink."],
    greet: ["Cards or the wheel?"],
  },
  {
    hubId: "mira",
    name: "Mira",
    x: 14, y: 18,
    statName: "Commoner", source: "MM", tokenArt: COMMONER,
    lines: [
      "\"Fresh boots from Waterdeep. Don't ask where I got the leather.\"",
      "\"If you're heading north, stock up before the trail gets mean.\"",
      "\"Heard a caravan never made Phandalin. Bad omen, that.\"",
    ],
    greet: ["\"Looking to trade, or just warm your hands?\""],
  },
  {
    hubId: "torvin",
    name: "Torvin",
    x: 18, y: 16,
    statName: "Veteran", source: "MM", tokenArt: VETERAN,
    lines: [
      "\"Triboar Trail eats soft feet. Pack iron.\"",
      "\"Durnan's seen worse than goblins. Still—watch the hills.\"",
      "\"Another round, and maybe I'll tell you about the well.\"",
    ],
    greet: ["\"Pull up a chair, if you've earned the dust on those boots.\""],
  },
  {
    hubId: "lirael",
    name: "Lirael",
    x: 9, y: 16,
    statName: "Acolyte", source: "MM", tokenArt: ACOLYTE,
    lines: [
      "\"The well listens. Or so the drunks insist.\"",
      "\"Quiet nights are rarer than honest maps.\"",
      "\"May your road be kinder than your last one.\"",
    ],
    greet: ["\"Peace, traveler. The Portal keeps strange company.\""],
  },
  {
    hubId: "cass",
    name: "Cass",
    x: 22, y: 23,
    statName: "Guard", source: "MM", tokenArt: GUARD,
    lines: [
      "\"Keep your steel sheathed indoors. Durnan's rule.\"",
      "\"Board's got fresh ink. Trouble's hiring again.\"",
      "\"Don't lean over the well. Folks disappear that way.\"",
    ],
    greet: ["\"Door's open. Trouble usually walks in on its own.\""],
  },
  {
    hubId: "pell",
    name: "Pell",
    x: 7, y: 12,
    statName: "Noble", source: "MM", tokenArt: NOBLE,
    lines: [
      "\"Waterdeep's finest, reduced to tavern stew. Charming.\"",
      "\"I once funded an Undermountain delve. Never again.\"",
      "\"If you find Gundren, tell him he still owes me a map.\"",
    ],
    greet: ["\"You're not here for the wine. Nobody is.\""],
  },
  {hubId:"nella",name:"Nella Copperpot",x:7,y:7,statName:"Commoner",source:"MM",tokenArt:COMMONER,
    lines:["Taste first. If you need a cleric afterward, it wasn't ready.", "Bram! A tap should hold more ale than it lets out."],
    greet:["Wash your hands if you're staying. Ducks don't count."]},
  {hubId:"threestrings",name:"Threestrings",x:27,y:14,statName:"Bard",source:"VGM",
    tokenArt:bestiaryTokenPath({name:"Bard",source:"VGM"}),
    lines:["The song wants a fourth string. The fourth string wants a wage.", "Play loud near a well and sometimes the echo knows the next verse."],
    greet:["Three strings. Four verses. Tell me which one you came for."]},
];

const UPSTAIRS_PATRONS = [
  {hubId:"sister-bran",name:"Sister Bran",x:8,y:14,statName:"Acolyte",source:"MM",tokenArt:ACOLYTE,
    lines:["Mind the candle by the stairs. It burns for a delver who's still missing.", "Come sit. I'll find a clean bandage."],
    greet:["Show me where it hurts."]},
  {hubId:"osric",name:"Osric",x:11,y:14,statName:"Commoner",source:"MM",tokenArt:COMMONER,
    lines:["The wrong turn is usually the one someone inked in later.", "Don't set your ale on that. It took me three years to draw."],
    greet:["Oil on your fingers? Don't touch the maps."]},
  {hubId:"obaya",name:"Obaya Uday",x:27,y:17,statName:"Priest",source:"MM",
    tokenArt:bestiaryTokenPath({name:"Priest",source:"MM"}),
    lines:["Bring a dry sack for spellbooks. Gold can survive a puddle. Ink can't.", "Waukeen favors a fair price and legible receipts."],
    greet:["I buy magic. You needn't know what it does before you bring it to me."]},
];

const TOP_FLOOR_PATRONS = [
  {hubId:"esvele",name:"Esvele Rosznar",x:18,y:16,statName:"Noble",source:"MM",tokenArt:NOBLE,
    lines:["No, leave the chair where it is. I can see the stairs from here.", "Tell my family I came here for the zzar."],
    greet:["If you have a moment, could we speak away from the rail?"]},
  {hubId:"volo",name:"Volo",x:25,y:6,statName:"Commoner",source:"MM",tokenArt:COMMONER,
    lines:["The first draft said gate. My editor wanted door. Neither of us tried opening it.", "The trick to a good account is knowing where the storyteller was standing."],
    greet:["Volothamp Geddarm. If a book has my name on it, you can safely say I had a hand in it."]},
];

const CELLAR_PATRONS = [
  {hubId:"bram",name:"Bram Stave",x:6,y:9,statName:"Commoner",source:"MM",tokenArt:COMMONER,
    lines:["Three taps means the cask is ready. A fourth means the cooper's late.", "I chalk the wet barrels. If they're all marked, go fetch Nella."],
    greet:["Mind the slick stones on the way in."]},
];

const DRIFTWOOD_PATRONS = [
  {hubId:"roseanne",name:"Mme Roseanne",x:2,y:4,face:[1,0],statName:"Noble",source:"MM",tokenArt:NOBLE,
    lines:["Sit, sit. Nobody plans anything sensible on an empty stomach.", "I kept your chair. I keep everyone's chair.",
      "If the floor below wants you back, tell it you have a tab here first."],
    greet:["Welcome to the Driftwood, darling. I'm Sylvia Roseanne. Everyone who matters calls me Roseanne."]},
  {hubId:"henry",name:"Lord Henry Hastings",x:5,y:4,statName:"Noble",source:"MM",tokenArt:NOBLE,
    lines:["In Neverwinter they stand when I come in. Here I'm told to mind the wet floor.", "Don't tell the council where I am. They'll only want something signed.",
      "She says I hover. I call it standing watch."],
    greet:["Henry, please. The title stays at the door; she insists."]},
  {hubId:"aneirin",name:"Aneirin",x:14,y:2,statName:"Bard",source:"VGM",tokenArt:bestiaryTokenPath({name:"Bard",source:"VGM"}),
    lines:["\u266a Driftwood burns in colours, love, that no dry timber knows \u266a", "\u266a And every road that took you out will bring you to her door \u266a",
      "\u266a ...a lord came down from Neverwinter, and stayed to dry his boots \u266a"],
    greet:["A request? I take coin, compliments and very good gossip."]},
  {hubId:"gundren",name:"Gundren Rockseeker",x:11,y:4,statName:"Commoner",source:"MM",tokenArt:COMMONER,
    lines:["Wave Echo Cave. Say it slow. Hear that? That's a dwarf's fortune.", "My brothers think I drink too much here. My brothers are not here.",
      "Good stone rings when you tap it. Bad stone lies to you."],
    greet:["Gundren Rockseeker. If you're any good in the dark, we should talk."]},
  {hubId:"eldeth",name:"Eldeth Feldrun",x:14,y:4,statName:"Veteran",source:"MM",tokenArt:VETERAN,
    lines:["Gauntlgrym ale had more bite. Don't tell the elf.", "Keep your shield side to the unknown. Every time.",
      "I'll see my own halls again. Until then this one will do."],
    greet:["Feldrun. Sit, if you don't talk too much."]},
  {hubId:"rook",name:"Rook Vell",x:12,y:13,face:[0,-1],statName:"Noble",source:"MM",tokenArt:NOBLE,
    lines:["Twenty-one pays three to two. The wheel has one green zero.", "Mme Roseanne takes her cut in good manners, and I pay it.",
      "A hot streak is only a cold one that hasn't met you yet."],
    greet:["Cards or the wheel?"]},
  {hubId:"sarith",name:"Sarith Kzekarit",x:3,y:12,statName:"Drow",source:"MM",tokenArt:bestiaryTokenPath({name:"Drow",source:"MM"}),
    lines:["Too bright in here. I will not complain to her twice.", "You stamp when you walk. Below, that is how you die.",
      "...Did you hear something growing?"],
    greet:["You want something. Surface people always open with their names first."]},
];

// Visitors who only drop in for Christmas, and leave when the decorations come down.
export const CHRISTMAS_PATRONS = [
  {hubId:"santa",name:"Santa",x:12,y:2,face:[0,1],statName:"Commoner",source:"MM",tokenArt:COMMONER,
    lines:["Ho, ho, ho. Is that stew? That is stew.", "I checked the list twice. Somebody here has been bringing home mimic teeth.",
      "Chimneys are easy. It’s the thirty-foot drop to your cellar I object to."],
    greet:["Come here, then. Have you been good?"]},
  {hubId:"comet",name:"Comet",x:12,y:10,face:[-1,0],creatureType:"beast",statName:"Elk",source:"MM",tokenArt:bestiaryTokenPath({name:"Elk",source:"MM"}),
    lines:["Comet snorts and steals a sprig of holly.", "Bells jingle as Comet shakes off the last of the snow."],
    greet:["Comet noses your pockets for carrots."]},
];

const patronsByFloor = {
  [YP_FIRST]: HUB_PATRONS,
  [YP_SECOND]: UPSTAIRS_PATRONS,
  [YP_THIRD]: TOP_FLOOR_PATRONS,
  [YP_CELLAR]: CELLAR_PATRONS,
  [DRIFTWOOD]: DRIFTWOOD_PATRONS,
  ...Object.fromEntries(AREAS.map(area => [area.key, area.folk.map(({hubId,name,x,z,face,lines,shop,arena})=>({hubId,name,x,y:z,face,post:Boolean(shop||arena),statName:"Commoner",source:"MM",tokenArt:COMMONER,lines,greet:[lines[0]]}))])),
};

function matchesPatron(actor, spec) {
  const name = patronName(actor);
  return name === spec.name || name === spec.formerName;
}

function patronName(actor) {
  return String(actor?.name || "").replace(/\s\d+$/, "").trim();
}

function ensurePatron(battle, map, spec) {
  // Prefer hubId; otherwise adopt a Map Studio / template copy that lost hubId on an older save.
  const onFloor = (entry) => (entry.sceneKey ?? map.key) === map.key;
  let actor = battle.actors.find((entry) => entry.hubId === spec.hubId && onFloor(entry));
  if (!actor) {
    actor = battle.actors.find((entry) =>
      entry.side !== "party" &&
      !entry.hubId &&
      onFloor(entry) && matchesPatron(entry,spec));
  }
  if (!actor) {
    actor = makeActor({
      name: spec.name,
      side: "neutral",
      creatureType: spec.creatureType ?? "humanoid",
      hp: 8,
      maxHp: 8,
      ac: 10,
      initiative: 0,
      dex: 10,
      x: spec.x,
      y: spec.y,
      hubId: spec.hubId,
      hubFacing: spec.face,
      hubPatron: true,
      ambientLines: spec.lines,
      greetLines: spec.greet,
      statName: spec.statName,
      source: spec.source,
      tokenArt: spec.tokenArt,
      attacks: [],
    });
    actor.sceneKey = map.key;
    battle.actors.push(actor);
  } else {
    actor.hubId = spec.hubId;
    if (patronName(actor) === spec.formerName) actor.name = spec.name;
    actor.sceneKey ??= map.key;
    actor.hubPatron = true;
    if (spec.face) actor.hubFacing = spec.face;
    actor.ambientLines ??= spec.lines;
    actor.greetLines ??= spec.greet;
    actor.statName ??= spec.statName;
    actor.source ??= spec.source;
    actor.tokenArt ??= spec.tokenArt;
    // A keeper stands at their own door, wherever an older save left them.
    if (actor.x == null || spec.post) { actor.x = spec.x; actor.y = spec.y; }
  }
  // Drop duplicate copies (template at saved seat + seed at default seat).
  battle.actors = battle.actors.filter((entry) => {
    if (entry === actor || !onFloor(entry)) return true;
    if (entry.hubId === spec.hubId) return false;
    if (entry.side !== "party" && matchesPatron(entry,spec) && (entry.hubPatron || !entry.hubId)) return false;
    return true;
  });
  return actor;
}

/** Place authored patrons while keeping positions from Map Studio. */
export function seedHubPatrons(map, battle) {
  if (!isYpHub(map)) return;
  // Lord Henry only drops in: whether he is at the bar is settled each time a party sets out.
  const away = map.key === DRIFTWOOD && battle.story?.driftwood?.henry === false;
  if (away) battle.actors = battle.actors.filter(actor => actor.hubId !== "henry");
  const festive = map.key === DRIFTWOOD && isChristmas();
  if (!festive) battle.actors = battle.actors.filter(actor => !CHRISTMAS_PATRONS.some(spec => spec.hubId === actor.hubId));
  const patrons = [...(patronsByFloor[map.key] ?? []).filter(spec => !(away && spec.hubId === "henry")), ...(festive ? CHRISTMAS_PATRONS : [])];
  const foreignIds = new Set(Object.entries(patronsByFloor)
    .filter(([key]) => key !== map.key).flatMap(([, specs]) => specs.map(spec => spec.hubId)));
  battle.actors = battle.actors.filter(actor=>!foreignIds.has(actor.hubId) ||
    (actor.sceneKey && actor.sceneKey!==map.key));
  if (!patrons.length) return;
  for (const spec of patrons) ensurePatron(battle, map, spec);
  battle.story ??= {visited: [], rescued: false};
  battle.story.hub ??= {};
  battle.story.hub.ambience ??= {nextBark: Date.now() + 5500, lastSpeaker: ""};
}

const exchanges = [
  ["roseanne","henry","You\u2019re early. The council can\u2019t have finished with you.",
    "They haven\u2019t. I finished with them."],
  ["gundren","eldeth","My cave has a forge older than your grandmother.",
    "Then somebody should have cleaned it by now."],
  ["mira","torvin","I sold you fifty feet of rope. You came back with twelve.",
    "A fair trade. The other thirty-eight are holding up a bridge."],
  ["lirael","pell","There’s a copper for the missing on the rim. Leave it there.",
    "I know. I put it there."],
  ["sister-bran","osric","The candle’s gone out by the landing.",
    "Take mine. I can draw the way home from memory."],
];

function pickLine(lines, avoid = "") {
  const choices = (lines ?? []).filter((line) => line && line !== avoid);
  if (!choices.length) return null;
  return choices[Math.floor(Math.random() * choices.length)];
}

/**
 * Occasional ambient speech from patrons near the party.
 * Returns { actorId, name, lines } or null.
 */
export function tickHubAmbience(battle, map, party = [], now = Date.now()) {
  if (!isYpHub(map) || !patronsByFloor[map.key] || battle.round) return null;
  if (!battle.story?.hub?.ambience) seedHubPatrons(map, battle);
  const ambience = battle.story.hub.ambience;
  if (now < (ambience.nextBark ?? 0)) return null;

  const onFloor = (actor) => (actor.sceneKey ?? map.key) === map.key;
  const heroes = party.filter((actor) => actor.side === "party" && occupies(actor) && onFloor(actor));
  const hears = (hero, patron, reach) => distanceFt(hero,patron) <= reach && lineClear(battle,hero,patron,map,{vision:true});
  const patrons = battle.actors.filter(actor =>
    actor.hubPatron && occupies(actor) && onFloor(actor) && actor.hubId !== ambience.lastSpeaker);
  if (!patrons.length) {
    ambience.nextBark = now + 8000;
    return null;
  }

  const exchange = exchanges.find(([speaker,partner]) => {
    const first = patrons.find(patron => patron.hubId === speaker);
    const second = patrons.find(patron => patron.hubId === partner);
    return first && second && heroes.some(hero => hears(hero,first,25) && hears(hero,second,25));
  });
  if (exchange && Math.random() < .25) {
    const [speaker,partner,line,reply] = exchange;
    const first = patrons.find(actor => actor.hubId === speaker);
    const second = patrons.find(actor => actor.hubId === partner);
    ambience.lastSpeaker = speaker;
    ambience.nextBark = now + 22000;
    return {actorId:first.id,name:first.name,lines:[line],reply:{actorId:second.id,name:second.name,lines:[reply]}};
  }

  const scored = patrons.map((patron) => {
    const near = heroes.length
      ? Math.min(...heroes.map((hero) => distanceFt(hero, patron)))
      : 40;
    return {patron, near};
  }).sort((a, b) => a.near - b.near);

  const nearby = scored.filter(({patron}) => heroes.some(hero => hears(hero,patron,40)));
  if (!nearby.length) {
    ambience.nextBark = now + 6000;
    return null;
  }
  const pick = nearby[Math.floor(Math.random() * Math.min(3, nearby.length))];
  const line = pickLine(pick.patron.ambientLines);
  if (!line) {
    ambience.nextBark = now + 10000;
    return null;
  }

  ambience.lastSpeaker = pick.patron.hubId;
  ambience.nextBark = now + 14000 + Math.floor(Math.random() * 12000);
  return {actorId: pick.patron.id, name: pick.patron.name, lines: [line]};
}

export function nearHubTable(actor, table, reach = 10) {
  if (!occupies(actor)) return false;
  const dx = Math.abs((actor.x ?? 0) - table.x);
  const dy = Math.abs((actor.y ?? 0) - table.y);
  return Math.max(dx, dy) * 5 <= reach;
}

export function sitAtHubTable(battle, actor, table) {
  if (!table || !occupies(actor)) throw new Error("Choose a table nearby.");
  actor.x = table.x;
  actor.y = table.y;
  actor.hubSitting = table.id;
  log(battle, actor.name + " sits at a table in the " + (table.floor === DRIFTWOOD ? "Driftwood Tavern." : "Yawning Portal."));
  const floor = actor.sceneKey ?? null;
  const neighbor = battle.actors.find((entry) =>
    entry.hubPatron && occupies(entry) &&
    (floor == null || (entry.sceneKey ?? floor) === floor) &&
    distanceFt(actor, entry) <= 15);
  const reply = neighbor ? pickLine(neighbor.ambientLines ?? neighbor.greetLines) : null;
  return {
    status: actor.name + " settles onto the bench.",
    speech: reply && neighbor ? {actorId: neighbor.id, name: neighbor.name, lines: [reply]} : null,
  };
}

export function talkToPatron(battle, actor, patron) {
  if (!patron?.hubPatron) throw new Error("Choose a patron to talk to.");
  const line = pickLine(patron.greetLines) ?? pickLine(patron.ambientLines);
  if (!line) throw new Error("They have nothing to say right now.");
  log(battle, patron.name + ": " + line);
  return {
    status: patron.name + " answers.",
    speech: {actorId: patron.id, name: patron.name, lines: [line]},
  };
}
