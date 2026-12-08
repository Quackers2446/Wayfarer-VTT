import {diceTerms, rollDice} from "./combat.mjs";
import {ruleKey} from "./rules-library.mjs";
import {normalizeFeature} from "./room-features.mjs";
import {treasureMention} from "./scene-treasure.mjs";

const creatureTags = /\{@creature\s+([^|}]+)(?:\|([^|}]*))?(?:\|([^}]+))?\}/gi;
const markerTags = /\{@(object|trap|hazard)\s+([^|}]+)(?:\|([^|}]*))?(?:\|([^}]+))?\}/gi;
const dcTag = /\{@dc\s+(\d+)\}/gi;
const skillTag = /\{@skill\s+([^}]+)\}/gi;
const excludedSection = /development|reinforcement|random|wandering|tactics|roleplaying|award|experience points|background|history|further encounters/i;
const countWords = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const countPattern = new RegExp("\\b(\\d+|" + countWords.join("|") + "|a|an)\\s+(?:[a-z'-]+\\s+){0,2}$", "i");
const conditional = /\b(?:if|unless|once|after|whenever|summons?|reinforcements?|wandering|for example|might|could)\b/i;
const immediate = /\b(?:occup(?:y|ies|ied)|inhabit\w*|confined|rests?|resting|stationed|stand(?:s|ing)? (?:guard|watch)|guard(?:s|ing)? (?:this|the|here|inside)|live[sd]?|lives?|dwell\w*|lurk\w*|lying|sleep\w*|asleep|wait\w*|hidden among|inside|here|in this (?:room|area|cave|chamber)|are animated|contains?|are trapped|held prisoner|imprisoned|has been praying|prays?|arranged|sit(?:s|ting)?|captive\w*)\b/i;
const ambushPresence = /\b(?:cling\w*|disguis\w*|camouflag\w*|ambush\w*|hid(?:e|es|den|ing)|wait\w*|lurk\w*|perch\w*|blend\w*|masquerad\w*|appear(?:s|ing)? (?:to be|as)|looks like|posing as)\b/i;
const disguise = /\b(?:disguis(?:e[ds]?|ing)|masquerad\w*|pos(?:es|ing) as)\b/i;
const concealment = /\b(?:cling\w*|hidden|hiding|camouflag\w*|waiting to (?:drop|spring|ambush))\b/i;
const inanimateDisguise = /\b(?:chest|door|floor|furniture|pillar|rug|statue|wall|weapon)\b/i;
const sleepQualifier = /^Unless (?:awakened|woken)\b[^,]*,\s*/i;
const personalName = /(?:^|[,:;]\s+)([\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+){1,3})\s*$/u;
const neutral = /\b(?:prisoners?|captives?|hostages?|commoners?|noncombatants?|chained|friendly|harmless|neutral|unless provoked|unless attacked|doesn['’]t attack unless)\b/i;
const secretWords = /\b(?:secret (?:door|doorway|passage|compartment|panel|cache)|hidden (?:door|lever|switch|compartment|cache|alcove)|concealed (?:door|entrance|passage)|false (?:bottom|wall|panel))\b/i;
const trapWords = /\b(?:pressure plate|tripwire|snare|pit trap|poisoned (?:needle|dart)|trapped|the trap)\b/i;

function *sentences(node, mappedIds, headings = []) {
  if (typeof node === "string") {
    const context=/^\s*\{@b (?:Treasure|Loot)\}/i.test(node) ? [...headings,'Treasure'] : headings;
    for (const text of node.match(/(?:\{@[^}]+\}|\d\.\d|[^.!?])+[.!?]?/g) ?? []) yield {text:text.trim(), headings:context};
  } else if (Array.isArray(node)) {
    for (const entry of node) yield *sentences(entry,mappedIds,headings);
  } else if (node && typeof node === "object") {
    if (mappedIds.has(node.id) || ["table","tableGroup","image","gallery","quote","statblock"].includes(node.type) ||
        excludedSection.test(node.name ?? "")) return;
    const next = node.name ? [...headings,node.name] : headings;
    for (const child of [node.entries,node.entry,node.items]) yield *sentences(child,mappedIds,next);
  }
}

function countBefore(prefix) {
  const dice = prefix.match(/\{@dice\s+([^}|]+)(?:\|[^}]+)?\}\s*$/i)?.[1];
  if (dice && diceTerms(dice)) return {formula:dice};
  const plain = prefix.replace(/\{@(?:b|i)\s+([^}]+)\}/g,"$1").trimEnd()+" ";
  const word = plain.match(countPattern)?.[1]?.toLowerCase();
  if (!word) return {};
  if (/^\d+$/.test(word)) return {count:Number(word)};
  return {count:Math.max(1,countWords.indexOf(word)+1)};
}

function inParentheses(prefix) {
  return prefix.lastIndexOf("(")>prefix.lastIndexOf(")");
}

/** Parenthetical span containing the match, for ambush / inset creature text. */
function parentheticalContext(text, index) {
  const open = text.lastIndexOf("(", index);
  const close = text.indexOf(")", index);
  if (open < 0 || close < 0 || open > index) return "";
  return text.slice(open, close + 1);
}

function parseCheck(text) {
  const dcs = [...text.matchAll(dcTag)].map((match) => Number(match[1]));
  const skills = [...text.matchAll(skillTag)].map((match) => match[1].trim().toLowerCase());
  if (!dcs.length && !skills.length) return null;
  return {
    skill: skills[0] || (/search|hidden|secret|conceal/i.test(text) ? "investigation" : "perception"),
    dc: dcs[0] ?? 13,
    inferredDC: !dcs.length,
  };
}

function creatureMentions(snippet, title) {
  const {text,headings} = snippet;
  const mentions = [];
  const area = headings.join(" ") + " " + title;
  let previousStartEnd = null;
  for (const match of text.matchAll(creatureTags)) {
    const [tag,name,source,display] = match;
    const before = text.slice(0,match.index);
    const after = text.slice(match.index+tag.length);
    const description = before.slice(-95) + " " + after.slice(0,190);
    const paren = inParentheses(before);
    const parenText = paren ? parentheticalContext(text, match.index) : "";
    const amount = countBefore(before);
    const costume = after.match(/^\s*\(([^()]*)\)/);
    const afterParenthesis = paren ? text.slice(before.lastIndexOf("(")+parenText.length) : after.slice(costume?.[0].length ?? 0);
    const qualifier = costume?.[1] ?? "";
    const disguised = disguise.test(qualifier);
    const concealed = concealment.test(qualifier) || disguised && inanimateDisguise.test(qualifier);
    const asleep = /^\s*(?:is asleep|sleeps?|is sleeping)\b/i.test(afterParenthesis);
    const prefix = asleep ? before.replace(sleepQualifier, "") : before;
    const outsidePresence = asleep || /^\s*(?:stands?|sits?|waits?|rests?|lies|guards?|lives?|is stationed)\b/i.test(afterParenthesis);
    const person = paren && outsidePresence && prefix.slice(0,prefix.lastIndexOf("(")).match(personalName)?.[1];
    const tail = previousStartEnd == null ? "" : before.slice(previousStartEnd).replace(/^\s*\([^()]*\)/,"");
    // A comma or conjunction can extend an already established list of occupants.
    const sameGroup = !paren && Boolean(amount.count || amount.formula) &&
      /^\s*(?:,\s*(?:and\s+)?|and\s+)(?:\d+|[a-z-]+)(?:\s+[a-z-]+){0,2}\s*$/i.test(tail);
    const remote = /^\s*(?:from|in|at)\s+(?:\{@area|(?:area|room)\s+[A-Z]?\d)/i.test(after);
    const remains = /\b(?:dead|slain)\s+(?:[a-z'-]+\s+){0,2}$/i.test(before) ||
      /^\s*(?:(?:'s|’s)\s+(?:corpse|remains|bones|skeleton)|(?:is|lies)\s+dead)\b/i.test(afterParenthesis);
    const named = /^[A-Z]/.test(name) && Boolean(source) && !["MM","XMM"].includes(source);
    const local = person || sameGroup || (paren ? !ambushPresence.test(parenText) && immediate.test(parenText) : immediate.test(description));
    const counted = person || amount.count || amount.formula || named && before.length<=60 && !/\{@creature/.test(before);
    const mention = {index:match.index,name,source:source || "MM"};
    mentions.push(mention);
    if (conditional.test(prefix) || remote || remains || concealed || !local || !counted) continue;
    previousStartEnd=match.index+tag.length;
    const placement = before.slice(-65) + " " + after.split(/\b(?:though|but|while)\b/i)[0].slice(0,145);
    const disarmed = /\b(?:bound|chained|unarmed|imprisoned|prisoner|captive)\b/i.test(placement);
    mention.starting={
      name,source:mention.source,count:amount.count ?? 1,formula:amount.formula,
      side:neutral.test(placement) || neutral.test(display ?? name) || /\b(?:prisoners|captives)\b/i.test(area) ? "neutral" : undefined,
      named,disarmed,perPolygon:/\beach (?:of these|of the|room)\b/i.test(description),detail:text,
      nickname:person || (named && display && !amount.formula && (amount.count ?? 1)===1 ? display : undefined),
      ...(asleep ? {startsAsleep:true} : {}),
      ...(disguised ? {disguised:true} : {}),
    };
  }
  return mentions;
}

function markerSpecs(snippet) {
  const {text,headings} = snippet;
  const markers = [];
  for (const match of text.matchAll(markerTags)) {
    const [tag,kind,name,,display] = match;
    const before = text.slice(0,match.index);
    const after = text.slice(match.index+tag.length);
    if (/\b(?:see|in|at|from)\s+(?:the\s+)?(?:area\s+\w+|\{@area)\b/i.test(before) ||
        /^\s*(?:in|at|from)\s+(?:area\s+|\{@area)/i.test(after)) continue;
    if (!/\b(?:in this room|here|contains?|trap|hazard|room|floor|door|fil(?:l|led)|coats?|cover\w*|stands?|lurks?|locked|sits?|hidden|attack\w*|animatronic|statue|mounted|bolted|set into)\b/i.test(text)) continue;
    const hidden = kind==="trap" || /\b(?:hidden|concealed|secret|locked|buried|search)\b/i.test(text+" "+headings.join(" "));
    markers.push({type:kind,name:display || name,detail:text,hidden});
  }
  return markers;
}

function creatureHintFeatures(snippet, regionId, startingIndexes) {
  const {text, headings} = snippet;
  const features = [];
  for (const match of text.matchAll(creatureTags)) {
    if (startingIndexes.has(match.index)) continue;
    const [tag, name, source, display] = match;
    const before = text.slice(0, match.index);
    if (!inParentheses(before) && !ambushPresence.test(before.slice(-80) + text.slice(match.index, match.index + 120))) continue;
    const parenText = parentheticalContext(text, match.index) || text.slice(Math.max(0, match.index - 80), match.index + tag.length + 80);
    if (!(ambushPresence.test(parenText) || immediate.test(parenText))) continue;
    if (conditional.test(before) && !ambushPresence.test(parenText)) continue;
    const label = display || name;
    const check = parseCheck(parenText) || { skill: "perception", dc: 13, inferredDC: true };
    features.push(normalizeFeature({
      kind: "creature_hint",
      name: label,
      regionId,
      state: "hidden",
      surfaceText: "Something about the room feels watched.",
      truthText: parenText.replace(/^\(|\)$/g, "").trim() || text,
      check,
      inferredDC: check.inferredDC,
      passivePerceptionDC: check.dc,
      sourceExcerpt: parenText.slice(0, 280),
      outcomes: [
        { on: "success", effect: "reveal" },
        { on: "success", effect: "spawn_creature", creature: name, source: source || "MM" },
        { on: "trigger", effect: "spawn_creature", creature: name, source: source || "MM" },
      ],
    }, { regionId }));
  }
  return features;
}

function proseFeatures(snippet, regionId) {
  const {text, headings} = snippet;
  const features = [];
  const heading = headings[headings.length - 1] || "";
  const check = parseCheck(text);
  const treasureSection = /treasure|loot/i.test(heading);
  const trapSection = /trap/i.test(heading);
  const secretSection = /secret/i.test(heading);

  if (secretWords.test(text) || secretSection) {
    features.push(normalizeFeature({
      kind: "secret",
      name: heading && secretSection ? heading : "Secret",
      regionId,
      state: "hidden",
      surfaceText: "The walls and furnishings look ordinary.",
      truthText: text,
      check: check || { skill: "investigation", dc: 15, inferredDC: true },
      inferredDC: !(check && !check.inferredDC),
      passivePerceptionDC: (check || { dc: 15 }).dc,
      sourceExcerpt: text.slice(0, 280),
    }, { regionId }));
  }

  if (trapWords.test(text) || trapSection) {
    features.push(normalizeFeature({
      kind: "trap",
      name: heading && trapSection ? heading : "Trap",
      regionId,
      state: "hidden",
      surfaceText: "The floor and fittings look routine.",
      truthText: text,
      check: check || { skill: "perception", dc: 13, inferredDC: true },
      inferredDC: !(check && !check.inferredDC),
      passivePerceptionDC: (check || { dc: 13 }).dc,
      sourceExcerpt: text.slice(0, 280),
    }, { regionId }));
  }

  if (check && /\b(?:notice|spot|find|discover|search|detect|reveal)\b/i.test(text) && !features.length) {
    features.push(normalizeFeature({
      kind: treasureSection ? "treasure" : "lore",
      name: heading || "Hidden detail",
      regionId,
      state: "hidden",
      surfaceText: "Nothing stands out until you look more carefully.",
      truthText: text,
      check,
      inferredDC: check.inferredDC,
      passivePerceptionDC: check.dc,
      sourceExcerpt: text.slice(0, 280),
    }, { regionId }));
  }

  return features;
}

function featuresFromMarkers(markers, regionId) {
  return markers.map((marker) => normalizeFeature({
    kind: marker.type === "treasure" ? "treasure" : marker.type === "trap" ? "trap" : marker.type === "hazard" ? "hazard" : "object",
    name: marker.name,
    regionId,
    state: marker.hidden ? "hidden" : "revealed",
    surfaceText: marker.hidden
      ? (marker.type === "trap" ? "Something about this spot looks wrong." : "Something here invites a closer look.")
      : (marker.detail || marker.name),
    truthText: marker.detail || marker.name,
    items: marker.items,
    lootCurrency: marker.lootCurrency,
    sourceExcerpt: marker.detail,
    check: marker.hidden ? marker.check ?? { skill: marker.type === "trap" ? "perception" : "investigation", dc: 13, inferredDC: true } : undefined,
    inferredDC: marker.hidden && (marker.check?.inferredDC ?? true),
  }, { regionId }));
}

export function automaticRoom(region, mappedIds, {equipment}={}) {
  const creatures = new Map();
  const markers = new Map();
  const featureMap = new Map();
  const unresolvedCreatures = new Map();
  const treasure=[];
  const unresolvedTreasure=[];
  const treasureText=new Set();
  const treasureNames=new Map();
  const regionId = region.key ?? region.id;
  for (const snippet of sentences(region.entry?.entries,mappedIds)) {
    const startingIndexes = new Set();
    for (const {index,name,source,starting:spec} of creatureMentions(snippet,region.entry?.name ?? "")) {
      const type = ruleKey(name)+"|"+source.toLowerCase();
      if (!spec) {
        unresolvedCreatures.set(type+"|"+snippet.text,{name,source,detail:snippet.text});
        continue;
      }
      startingIndexes.add(index);
      const key = type+"|"+ruleKey(spec.nickname ?? "");
      const previous = creatures.get(key);
      if (!previous || spec.count>previous.count) creatures.set(key,spec);
    }
    const explicit=snippet.headings.some(heading=>/\b(?:treasure|loot)\b/i.test(heading));
    const {marker:stash,unresolved}=treasureMention(snippet.text,{explicit,equipment});
    if (unresolved && !unresolvedTreasure.some(entry=>entry.detail===unresolved.detail)) unresolvedTreasure.push(unresolved);
    if (stash && !treasureText.has(stash.detail)) {
      treasureText.add(stash.detail);
      const key=ruleKey(stash.name);
      const instance=(treasureNames.get(key) ?? 0)+1;
      treasureNames.set(key,instance);
      if (instance>1) stash.name+=' '+instance;
      if (stash.hidden) stash.check=parseCheck(snippet.text) ?? undefined;
      treasure.push(stash);
    }
    for (const marker of markerSpecs(snippet)) {
      const key = marker.type+"|"+ruleKey(marker.name);
      const previous = markers.get(key);
      markers.set(key,previous ? {...previous, detail:previous.detail.includes(marker.detail)
        ? previous.detail : previous.detail+" "+marker.detail, hidden:previous.hidden || marker.hidden} : marker);
    }
    for (const feature of [...creatureHintFeatures(snippet, regionId, startingIndexes), ...proseFeatures(snippet, regionId)]) {
      if (feature.kind==='treasure' && (stash || unresolved)) continue;
      const key = feature.kind + "|" + ruleKey(feature.name) + "|" + (feature.sourceExcerpt || feature.truthText).slice(0, 48);
      if (!featureMap.has(key)) featureMap.set(key, feature);
    }
  }
  const markerList = [...markers.values(),...treasure];
  for (const feature of featuresFromMarkers(markerList, regionId)) {
    const key = feature.kind + "|" + ruleKey(feature.name);
    if (!featureMap.has(key)) featureMap.set(key, feature);
  }
  return {creatures:[...creatures.values()],unresolvedCreatures:[...unresolvedCreatures.values()],treasure,unresolvedTreasure,
    markers:markerList,features:[...featureMap.values()]};
}

/** Deterministic feature extraction for a region (used by populate + offline compiler fallback). */
export function extractRegionFeatures(region, mappedIds = new Set()) {
  return automaticRoom(region, mappedIds).features;
}

export function startingCount(record, random) {
  const amount = record.formula ? rollDice(record.formula,{random}).total : record.count;
  return Number.isInteger(amount) && amount>0 && amount<=60 ? amount : 0;
}
