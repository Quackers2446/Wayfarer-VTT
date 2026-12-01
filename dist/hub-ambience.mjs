/** Authored patrons, ambient barks, and casual table seating for the Yawning Portal. */

import {distanceFt, lineClear, log, makeActor, occupies} from "./combat.mjs";
import {bestiaryTokenPath} from "./rules-library.mjs";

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
  {id: "table-east", x: 15, y: 17, label: "Sit at the east table"},
  {id: "table-south", x: 19, y: 19, label: "Sit near the hearth tables"},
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

const patronsByFloor = {
  [YP_FIRST]: HUB_PATRONS,
  [YP_SECOND]: UPSTAIRS_PATRONS,
  [YP_THIRD]: TOP_FLOOR_PATRONS,
  [YP_CELLAR]: CELLAR_PATRONS,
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
      creatureType: "humanoid",
      hp: 8,
      maxHp: 8,
      ac: 10,
      initiative: 0,
      dex: 10,
      x: spec.x,
      y: spec.y,
      hubId: spec.hubId,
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
    actor.ambientLines ??= spec.lines;
    actor.greetLines ??= spec.greet;
    actor.statName ??= spec.statName;
    actor.source ??= spec.source;
    actor.tokenArt ??= spec.tokenArt;
    if (actor.x == null) { actor.x = spec.x; actor.y = spec.y; }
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
  const patrons = patronsByFloor[map.key] ?? [];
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
  log(battle, actor.name + " sits at a table in the Yawning Portal.");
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
