import {actorPartyId} from './parties.mjs';
import {actorIsUp, distanceFt, lineClear, occupies} from "./combat.mjs";
import {cellCenter, regionAt} from "./encounters.mjs";
import {escape} from "./format.mjs";
import {formatEntries} from "./rules-library.mjs";
import {cragmawProgress, markCragmawProgress} from './cragmaw-progress.mjs';
import {rescuedPassage, SILDAR_DEN_REGION, SILDAR_REACH_FT} from './adventure-library/lmop/cragmaw-hideout.mjs';
import {isEntryWell} from './adventure-library/wdmm/dungeon-level.mjs';
import {hubName,isDriftwood} from './driftwood-tavern.mjs';
import {delveRoomInside} from './delve-scenes.mjs';

const hideout = (map) => map.module === "LMoP" && map.id === "1ab";
const practice = (map) => map.module === "training";
const tavern = (map) => map.module === "YPHub";
const intro = (map) => hideout(map)
  ? "The goblin trail ends at a cave. Sildar and Gundren never reached Phandalin. Search the hideout for them and find out where the goblins took Gundren."
  : isEntryWell(map) ? "Search the landing for signs of earlier delvers. The winch rope leads back to the Yawning Portal."
  : practice(map)
    ? "Cross the yard to challenge the guard. When combat starts, choose your actions on the bottom bar. The guard acts automatically on its initiative."
    : isDriftwood(map)
      ? "Say hello to Mme Roseanne, look over the delve board when your party is ready for trouble, or walk on to the Yawning Portal."
    : tavern(map)
      ? "The street noticeboard has work on the Triboar Trail. For Undermountain leads, ask Durnan about the well and speak to the guests upstairs. The kitchen stairs lead to the cellar."
      : "Explore the map with your party. New places announce themselves as you enter; this journal keeps the record.";


/** Plain text for toasts / cues from journal entry bodies. */
export function storyEntryText(entries) {
  if (!entries) return "";
  if (Array.isArray(entries) && entries.every((line) => typeof line === "string" || line == null)) {
    return entries.filter((line) => typeof line === "string" && line.trim()).join(" ").trim();
  }
  const host = document.createElement("div");
  host.innerHTML = formatEntries(entries);
  return (host.textContent || "").replace(/\s+/g, " ").trim();
}

export function discoverStory(battle, map, actor) {
  battle.story ??= {visited:[], rescued:false};
  battle.story.visited ??= [];
  if (!actorIsUp(actor) || actor.side !== "party" || !occupies(actor)) return null;
  const region = map.module==='Delve' ? map.regions.find(region=>region.id==='room-'+delveRoomInside(map,actor)) :
    regionAt(map,...cellCenter(map,actor));
  battle.story.discoveries ??= (battle.story.visited ?? []).map(id=>map.regions.find(region=>region.id===id)).filter(Boolean).map(region=>({key:map.key+':'+region.id,map:map.title,name:region.entry?.name ?? region.id,entries:region.entry?.entries?.find(entry=>entry?.type==='insetReadaloud')?.entries}));
  if(region && !battle.story.discoveries.some(entry=>entry.key===map.key+':'+region.id)){
    const entry = {key:map.key+':'+region.id,map:map.title,name:region.entry?.name ?? region.id,entries:region.entry?.entries?.find(entry=>entry?.type==='insetReadaloud')?.entries};
    battle.story.visited.push(region.id);
    battle.story.discoveries.push(entry);
    return entry;
  }
  return null;
}

export function storyVersion(battle) {
  const story = battle.story;
  return story ? 1 + (story.visited?.length ?? 0) + (story.discoveries?.length ?? 0) + Number(cragmawProgress(battle,"sildar_freed")) + (story.featureFinds?.length ?? 0) : 0;
}

/** Sildar, once this party is able to free him. */
function captiveToFree(battle, map, partyId) {
  if (!hideout(map) || battle.round || cragmawProgress(battle,"sildar_freed")) return null;
  const captive = battle.actors.find((entry) => entry.side === "neutral" &&
    /\bsildar\b/i.test(entry.statName ?? entry.name) && actorIsUp(entry) && occupies(entry));
  if (!captive) return null;
  const guarded = !battle.flags?.[partyId+':yeemik_bargain'] && battle.actors.some((enemy) => enemy.side === "hostile" &&
    actorIsUp(enemy) && occupies(enemy) && regionAt(map,...cellCenter(map,enemy))?.id === SILDAR_DEN_REGION);
  return guarded ? null : captive;
}

export function canRescue(battle, map, actor) {
  if (!actorIsUp(actor) || actor.side !== "party" || !occupies(actor)) return false;
  const captive = captiveToFree(battle, map, actorPartyId(actor));
  return Boolean(captive && distanceFt(actor,captive) <= SILDAR_REACH_FT && lineClear(battle,actor,captive,map,{vision:true}));
}

export function rescuePrompts(battle, map, partyId) {
  const captive = captiveToFree(battle, map, partyId);
  return captive ? [{action: "rescue-sildar", name: captive.name, actor: captive, label: "Free " + captive.name}] : [];
}

export function rescueSildar(battle, map, actor) {
  if (!canRescue(battle,map,actor)) throw new Error("Clear the goblin den and move next to Sildar to free him.");
  discoverStory(battle,map,actor);
  markCragmawProgress(battle,"sildar_freed");
}

function tavernJournalPanel(entries) {
  if (!entries) return "";
  if (!entries.length) return `<section class="tavern-journal"><h3>Tavern leads</h3>
    <p>Ask Cass about the missing supplies or speak with Lirael about the well. Mira sells supplies, Torvin runs the dice table, and upstairs Sister Bran tends to wounds.</p></section>`;
  return `<section class="tavern-journal"><h3>Tavern leads</h3>
    ${entries.map(({title,text}) => `<h4>${escape(title)}</h4><p>${escape(text)}</p>`).join("")}</section>`;
}

export function storyPanel(battle, map, tavernEntries = null, partyId = null) {
  const story = battle.story;
  const findKeys = new Set(story?.featureFinds ?? []);
  const allDiscoveries = story?.discoveries?.slice().reverse() ?? (story?.visited ?? []).slice().reverse().map(id=>map.regions.find(region=>region.id===id)).filter(Boolean).map(region=>({name:region.entry?.name,entries:region.entry?.entries?.find(entry=>entry?.type==='insetReadaloud')?.entries}));
  const visibleDiscoveries=allDiscoveries.filter(entry=>!entry.partyId || entry.partyId===partyId);
  const featureDiscoveries = visibleDiscoveries.filter((entry) => entry.key && findKeys.has(entry.key));
  const roomDiscoveries = visibleDiscoveries.filter((entry) => !(entry.key && findKeys.has(entry.key)));
  return `<div class="story-heading"><h2>Story journal</h2>
    <button type="button" class="game-button" data-play="session-chronicle">Previously on…</button>
    <button type="button" class="game-button" data-play="game-story">Close</button></div>
    <p class="story-journal-note">A record of what the party has already uncovered. New places still announce themselves as you explore.</p>
  ${tavernJournalPanel(tavernEntries)}
    ${cragmawProgress(battle,"sildar_freed") ? `<section><h3>${escape(rescuedPassage.name)}</h3><p>${escape(rescuedPassage.entries[0])}</p></section>` : ""}
    ${featureDiscoveries.length ? `<section><h3>Secrets &amp; finds</h3>${featureDiscoveries.map((entry) =>
      `<article class="story-find"><strong>${escape(entry.name ?? "Discovery")}</strong>${
        Array.isArray(entry.entries) ? entry.entries.map((line) => typeof line === "string" ? `<p>${escape(line)}</p>` : "").join("") : ""
      }</article>`).join("")}</section>` : ""}
    ${roomDiscoveries.map((region) => `<section><h3>${escape(region.name ?? "Discovered area")}</h3>
      ${Array.isArray(region.entries) && typeof region.entries[0] === "string" && !region.entries[0]?.type
        ? region.entries.map((line) => `<p>${escape(line)}</p>`).join("")
        : formatEntries(region.entries)}</section>`).join("")}
    <section><h3>${hideout(map) ? "Follow the goblin trail" : practice(map) ? "Challenge the guard" : tavern(map) ? hubName(map) : "Explore the area"}</h3><p>${intro(map)}${findKeys.size ? " Search, Investigate, and Use uncover traps, secrets, and mechanisms recorded above." : ""}</p></section>`;
}

/** Floating read-aloud toasts for newly entered areas / finds (journal stays a record). */
export function createStoryToasts(onLayout = () => {}) {
  const host = document.createElement("div");
  host.className = "story-toast-hud";
  host.hidden = true;
  host.setAttribute("aria-live", "polite");
  host.setAttribute("aria-label", "Story");
  const seen = new Set();
  const timers = new Map();

  function dismiss(card, { immediate = false } = {}) {
    const timer = timers.get(card);
    if (timer) clearTimeout(timer);
    timers.delete(card);
    if (!card.isConnected) return;
    if (immediate) {
      card.remove();
      onLayout();
      return;
    }
    card.classList.add("is-leaving");
    setTimeout(() => { card.remove(); onLayout(); }, 240);
  }

  function clear({ immediate = false } = {}) {
    for (const card of [...host.children]) dismiss(card, { immediate });
  }

  function remember(battle,partyId) {
    for (const entry of battle?.story?.discoveries ?? []) {
      if (entry?.key && (!entry.partyId || entry.partyId===partyId)) seen.add(entry.key);
    }
    if (battle && cragmawProgress(battle,"sildar_freed")) seen.add(rescuedPassage.key);
  }

  function show(entry, { duration = 9000, force = false, action } = {}) {
    if (!entry?.key) return false;
    if (seen.has(entry.key) && !force) return false;
    seen.add(entry.key);
    const text = storyEntryText(entry.entries);
    if (!entry.name && !text) return false;
    // One story card at a time — new discovery replaces the previous toast.
    clear({ immediate: true });
    const card = document.createElement("article");
    card.className = "story-toast-card";
    card.dataset.story = entry.key;
    card.innerHTML = `<header><span class="story-toast-label">${escape(entry.label || "Story")}</span><strong>${escape(entry.name || "Discovered area")}</strong>
      <button type="button" class="story-toast-dismiss" aria-label="Dismiss story">×</button></header>
      ${text ? `<p>${escape(text)}</p>` : ""}`;
    card.querySelector(".story-toast-dismiss")?.addEventListener("click", () => dismiss(card));
    if (action) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "game-button";
      button.textContent = action.label;
      button.addEventListener("click", () => { dismiss(card); action.run(); });
      card.append(button);
    }
    // Stay on body so map redraws do not remount/re-animate the card.
    if (!host.isConnected) document.body.append(host);
    host.hidden = false;
    host.append(card);
    onLayout();
    const settle = () => card.classList.add("is-settled");
    card.addEventListener("animationend", settle, { once: true });
    timers.set(card, setTimeout(() => dismiss(card), duration));
    return true;
  }

  function reveal(battle,partyId) {
    if (battle?.round) return;
    for (const entry of battle?.story?.discoveries ?? []) if (!entry.partyId || entry.partyId===partyId) show(entry);
    if (battle && cragmawProgress(battle,"sildar_freed")) show(rescuedPassage, { duration: 11000 });
  }

  return {
    mount(stage) {
      // Keep the HUD outside #play-mount so movement redraws do not detach it.
      if (!host.isConnected) document.body.append(host);
      host.hidden = !stage;
      if (!stage) clear({ immediate: true });
    },
    remember,
    reveal,
    show,
    clear,
    destroy() {
      clear();
      host.remove();
      seen.clear();
    },
  };
}
