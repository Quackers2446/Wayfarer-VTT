import {isMeelit} from "./thundersmith-rules.mjs";
import {attackContext} from "./attack-scaling.mjs";
import {openLevelUp} from "./level-up-view.mjs";
import {inventoryKey,manageMagicItem} from "./magic-inventory.mjs";
import {applyEquipmentChange,legacyEquipment,planEquipmentChange} from "./equipment.mjs";
import {cleanLoadout} from "./loadout-state.mjs";
import {characterLevelLimit} from "./multiplayer.mjs";
import {prepareAccountWorkspace,startAccounts,accountLibraryChanged,accountState,captureBetaInvite,commitCampaignLevel} from './account-client.mjs';
import {accountBadge,mountAccountProfile,mountClosedBetaGate} from './account-view.mjs';
import {applyTheme} from './theme.mjs';
applyTheme();
import {dismissOnBackdrop} from './modal-dismiss.mjs';
import './site-search.mjs';
import './custom-select.mjs';
import {attachSuggestions, registerSuggestions} from './search-suggestions.mjs';
import {mountSpellRuleEditor} from './spell-rule-editor.mjs?v=spell-lib-layout';
import {mountHomebrewDesk} from './homebrew-desk.mjs';
import {mountMapStudio} from './map-studio.mjs?v=studio-stair-sync-1';
import {getHomebrew,listHomebrew} from './homebrew-store.mjs?v=species-library';
import {itemToSheetEntry, itemToAttack, featureToSheetEntry} from './homebrew-schema.mjs?v=species-library';
import {mountCharacterBuilder} from './character-builder.mjs';
import {syncCharacterTokenRooms} from "./token-room-sync.mjs";
import {syncActorEconomy} from "./character-sync.mjs";
import {COIN_UNITS, itemKey} from "./item-exchange.mjs";
import {addGold} from "./coin-purse.mjs";
import {addRoomGold, roomSheetStatus, setGamePixelSprite, setGameTokenImage, syncLocalCharacterToken, showPlay, syncAccountCharacters} from "./play.mjs?v=workbook-subclasses";
import {mountPixelSpritePicker,paintBoardPreviews,pixelSpritePickerMarkup} from "./pixel-sprite-picker.mjs";
import {mountPixelTokenEditor,pixelTokenEditorMarkup} from "./pixel-token-editor.mjs";
import {archiveName, attachArchive, formatEntries, fullSpell, hasArchive, loadRules, restoreArchive, spellByKey, spellFacts} from "./rules-library.mjs";
import {characterPage, characterProfile, fillSheetResults, initials, sheetPath} from "./character-view.mjs?v=efa-artificer";
import {sheetEffectsPanel} from "./sheet-effects.mjs";
import {localTokenBlob, paintCharacterPortraits, saveTokenImage, tokenPortrait} from "./character-token.mjs";
import {openTokenMaker} from "./token-maker.mjs";
import {
  openAttackEditor,
  openItemEditor,
  openVitalsEditor,
  openAbilitiesEditor,
  openDetailsEditor,
  openSkillsEditor,
  openSpellEditor,
  openSlotsEditor,
  openSubeditor,
  openDropEditor
} from "./sheet-subeditors.mjs";
import {characterSpeciesSnapshot, enrichCharacter, loadCharacterRules, sheetSkills} from "./character-rules.mjs";
import {addCharacterSpell, storedSpellRows, updateCharacterSpell} from "./character-spells.mjs";
import {readSheetEdits, validateSheetEdits} from "./sheet-editor.mjs";
import {escape, plural, text} from "./format.mjs";
import {readCharacters,savedCharacterRecords} from "./characters.mjs";
import {icon} from "./icons.mjs";

const app = document.querySelector("#app");
const dialog = document.querySelector("#dialog");
const notification = document.querySelector("#notification");
const storageKey = "wayfarer-desk-v1";
const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const navItems = [
  ["overview", "Overview", "home"],
  ["characters", "Character sheets", "users"],
  ["library", "Adventure library", "book"],
  ["spell-library", "Spell library", "sparkles"],
  ["homebrew", "Homebrew", "flame"],
  ["map-studio", "Map Studio", "map"],
  ["play", "Rooms", "dice"],
];
const featured = [
  {id:"LMoP", image:"lmop-cover.webp", detail:"Follow the trail from Phandalin into the wilds of the Sword Coast."},
  {id:"CoS", image:"cos-cover-art.webp", detail:"Venture into mistbound Barovia and face its vampire lord."},
  {id:"ToA", image:"toa-jungle.webp", detail:"Brave the jungles of Chult in search of the source of a death curse."},
];
const groupNames = {
  supplement:"Supplement", "supplement-alt":"Standalone & short adventures", core:"Core rules", setting:"Campaign setting",
  "setting-alt":"Campaign setting", screen:"DM screen", recipe:"Recipe book", other:"Other",
  "organized-play":"Organized play", homecraft:"Homecraft",
};
const byId = (id) => [...catalog.adventures, ...catalog.books].find((entry) => entry.id === id);

function currentRoute(hash = location.hash) {
  const [raw, characterId, section = "overview"] = hash.slice(1).split("/");
  const requested = raw === "spell-rules" ? "spell-library" : raw;
  if (requested === "invite") {
    return {page: "invite", character: null, section: "overview", newRoom: false, roomAdventure: null, hubEntry: false, inviteToken: characterId || ""};
  }
  // #hub is the central tavern entry — not an adventure room.
  if (requested === "hub") {
    return {page: "play", character: null, section: "overview", newRoom: false, roomAdventure: null, hubEntry: true};
  }
  const page = ["game","profile"].includes(requested) || navItems.some(([id]) => id === requested) ? requested : "overview";
  const character = page === "characters" && characterId
    ? state.characters.find((entry) => encodeURIComponent(entry.id) === characterId)
    : null;
  const newRoom = page === "play" && characterId === "new";
  // Legacy #play/new/YPHub redirects into the dedicated hub entry.
  if (newRoom && section === "YPHub") {
    return {page: "play", character: null, section: "overview", newRoom: false, roomAdventure: null, hubEntry: true};
  }
  return {page, character:character ? enrichCharacter(character) : null, section, newRoom, roomAdventure:newRoom && /^[a-z0-9-]+$/i.test(section) && section !== "overview" ? section : null, hubEntry: false};
}

prepareAccountWorkspace();
let state;
try {
  const remembered = JSON.parse(localStorage.getItem(storageKey));
  state = {characters: [], active: null, preferredCharacter: null, ...remembered};
} catch {
  state = {characters: [], active: null, preferredCharacter: null};
}
arrangeCharacters();
let catalog = {adventures: [], books: [], version: null};
let catalogStatus = "loading";
let localSamples = [];
let localArchive = "";
let spellRequest = 0;
let gameSheet;
dismissOnBackdrop(dialog,()=>Boolean(gameSheet));
let builderOpen=false;
let catalogKind = "adventures";
let search = "";
let sort = "featured";
let startLevel = "";
let notificationTimer;
let dialogReturnFocus;

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    accountLibraryChanged();
    return true;
  } catch {
    return false;
  }
}

function notice(message) {
  notification.innerHTML = icon("check", 17) + '<span>' + escape(message) + '</span>';
  notification.hidden = false;
  clearTimeout(notificationTimer);
  notificationTimer = setTimeout(() => {notification.hidden = true;}, 4600);
}

function openHomebrewPicker({kind, title, onPick}) {
  const entries = listHomebrew(kind);
  if (!entries.length) {
    notice("No homebrew " + kind + " yet. Create one under Homebrew.");
    location.hash = "#homebrew";
    return;
  }
  openDialog(title, "Choose a saved homebrew entry for this sheet.", `
    <form id="homebrew-pick-form" class="import-form">
      <label>Entry
        <input name="entry" type="search" placeholder="Search saved homebrew" required autocomplete="off">
      </label>
      <p class="sheet-editor-note" role="status"></p>
      <div class="dialog-actions">
        <button class="button outline" type="button" data-action="close">Cancel</button>
        <button class="button primary" type="submit">Add to sheet</button>
      </div>
    </form>`);
  const picker = dialog.querySelector("#homebrew-pick-form");
  attachSuggestions(picker.elements.entry,{options:()=>entries.map(entry=>({
    label:entry.name,detail:[entry.kind,entry.baseWeapon].filter(Boolean).join(" · "),search:entry.note,
  }))});
  picker.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = String(new FormData(event.target).get("entry") ?? "").trim().toLowerCase();
    const entry = entries.find(item=>item.name.toLowerCase() === name);
    if (!entry) {
      picker.querySelector("[role=status]").textContent = "Choose a result from the saved homebrew.";
      return;
    }
    try {
      onPick(entry);
      dialog.close();
    } catch (error) {
      notice(error.message);
    }
  });
}

function levels(entry) {
  const range = entry.level;
  if (!range?.start) return "";
  const bounds = range.end && range.end !== range.start ? range.start + "–" + range.end : range.start;
  if (range.end && range.end !== range.start) return "Levels " + bounds;
  return "Level " + bounds + (range.end ? "" : "+");
}

function button(label, action, lead, variant = "primary", key = "") {
  return '<button type="button" class="button ' + variant + '" data-action="' + action + '"' +
    (key ? ' data-id="' + escape(key) + '"' : "") + '>' + (lead ? icon(lead, 18) : "") + escape(label) + '</button>';
}

function emptyParty() {
  return `<button type="button" class="import-zone" data-action="upload" data-drop="upload">
    <span class="upload-mark">${icon("upload", 23)}</span>
    <strong>Import a character sheet</strong>
    <span>Drop .xlsx files here or click to browse</span>
    <span class="import-types">${icon("sheet", 14)} Excel <i></i> Google Sheets</span>
  </button>`;
}

function preferredCharacterId() {
  return state.preferredCharacter && state.characters.some((entry) => entry.id === state.preferredCharacter)
    ? state.preferredCharacter
    : null;
}

function characterRecency(character) {
  return Number(character?.updatedAt) || 0;
}

/** Default first, then most recently edited/imported. */
function orderedCharacters(list = state.characters) {
  const preferred = preferredCharacterId();
  return [...list].sort((a, b) => {
    if (a.id === preferred) return -1;
    if (b.id === preferred) return 1;
    return characterRecency(b) - characterRecency(a) || String(a.name || "").localeCompare(String(b.name || ""));
  });
}

function touchCharacter(character) {
  if (character && typeof character === "object") character.updatedAt = Date.now();
  return character;
}

function arrangeCharacters() {
  state.characters = savedCharacterRecords(state.characters);
  state.characters = orderedCharacters(state.characters);
}

function setPreferredCharacter(id) {
  const character = state.characters.find((entry) => entry.id === id);
  if (!character) return false;
  touchCharacter(character);
  state.preferredCharacter = id;
  arrangeCharacters();
  return save();
}

function partyCards(characters) {
  const preferred = preferredCharacterId();
  return '<div class="party-grid">' + characters.map((record, index) => {
    const character = enrichCharacter(record);
    const hp = [character.hp, character.maxHp].every((value) => value == null)
      ? "—" : text(character.hp) + " / " + text(character.maxHp);
    const profile = characterProfile(character);
    const isDefault = preferred === character.id;
    return `<article class="character-card${isDefault ? " is-default" : ""}">
      <a class="character-open" href="${sheetPath(character)}" aria-label="Open character sheet for ${escape(character.name)}">
        <span class="avatar${character.tokenImage ? " has-photo" : ` tone-${index % 4}`}" aria-hidden="true">${tokenPortrait(initials(character.name),character.tokenImage)}</span>
        <span class="character-info"><strong>${escape(character.name)}</strong>${profile ? '<small>' + profile + '</small>' : ""}${isDefault ? '<small class="character-default-tag">Default</small>' : ""}</span>
      </a>
      <span class="card-stats">
        <span title="Armor Class">${icon("shield", 15)} <b>${text(character.ac)}</b> AC</span>
        <span title="Hit Points">${icon("heart", 15)} <b>${hp}</b> HP</span>
        ${character.level != null ? '<span class="card-level">Level ' + text(character.level) + '</span>' : ""}
      </span>
      <button type="button" class="character-default-btn" data-action="prefer-character" data-id="${escape(character.id)}" aria-pressed="${isDefault}">
        ${isDefault ? "Your default character" : "Use as default"}
      </button>
    </article>`;
  }).join("") + '</div>';
}

function adventureCard(entry, feature) {
  const image = feature?.image;
  const level = levels(entry);
  const isAdventure = Boolean(entry.maps);
  return `<button class="adventure-card ${image ? "" : "compact-card"}" type="button" data-action="adventure" data-id="${escape(entry.id)}">
    ${image ? `<span class="card-art"><img src="assets/${image}" alt="" width="760" height="506"></span>`
             : `<span class="cover-mark">${icon(isAdventure ? "compass" : "book", 22)}</span>`}
    <span class="adventure-card-body">
      <strong>${escape(entry.name)}</strong>
      ${feature ? `<span class="card-summary">${escape(feature.detail)}</span>` : ""}
      <span class="card-meta">${level ? '<span class="tag">' + escape(level) + '</span>' : ''}
        <span>${escape(image ? (entry.published ?? "").slice(0,4) : (entry.storyline ?? groupNames[entry.group] ?? ""))}</span>
      </span>
    </span>
  </button>`;
}

function activeAdventure() {
  const entry = state.active && byId(state.active);
  if (entry) {
    return `<div class="active-content">
      <div class="active-mark">${icon("flag", 24)}</div>
      <h3>${escape(entry.name)}</h3>
      <p>${[levels(entry), plural(entry.chapters.length, "chapter")].filter(Boolean).map(escape).join(" · ")}</p>
      ${button("View adventure", "adventure", "book", "outline small", entry.id)}
      <a class="text-link" href="#play">Open adventure rooms</a>
    </div>`;
  }
  return `<div class="active-content">
    <div class="active-mark">${icon("compass", 26)}</div>
    <h3>No adventure selected</h3>
    <p>Choose a module for your party from the library.</p>
    <a class="button outline small" href="#library">${icon("book", 17)}Browse adventures</a>
  </div>`;
}

function archiveDeskPanel() {
  const ready = hasArchive();
  return `<section aria-labelledby="archive-heading" class="panel archive-desk-panel">
    <div class="panel-heading">
      <div>
        <h2 id="archive-heading">5etools ZIP</h2>
        <p>${ready
          ? "Loaded · full spell text and adventure maps use this archive."
          : "Attach your 5etools ZIP for full spell descriptions, maps, and monster blocks."}</p>
      </div>
      ${icon("database", 20)}
    </div>
    <p class="archive-desk-status" role="status">${ready ? escape(archiveName() || "Archive ready") : "No archive in this browser yet."}</p>
    <div class="archive-desk-actions">
      <button type="button" class="button ${ready ? "outline" : "primary"} small" data-action="desk-archive">${ready ? "Change ZIP" : "Choose 5etools ZIP"}</button>
      ${ready ? '<a class="text-link" href="#play">Open Rooms</a>' : ""}
    </div>
    <input type="file" id="desk-archive-file" accept=".zip,application/zip" hidden>
  </section>`;
}

function overview() {
  const picks = featured.map((feature) => [byId(feature.id), feature]).filter(([entry]) => entry);
  return `<section class="hero" aria-labelledby="hero-title">
    <div class="hero-content">
      <h1 id="hero-title">Your next adventure<br>starts here.</h1>
      <p>Step into the Driftwood Tavern, meet your party, and set out into delves and published 5e adventures.</p>
      <div class="hero-actions">
        <a class="button gold" href="#hub">${icon("flag", 18)}Enter a tavern</a>
        <a class="button outline" href="#library">${icon("compass", 18)}Explore the library</a>
      </div>
    </div>
  </section>
  <div class="dashboard-grid">
    <section aria-labelledby="party-heading" class="panel dashboard-party">
      <div class="panel-heading">
        <div><h2 id="party-heading">Your party</h2><p>${state.characters.length ? plural(state.characters.length, "character") : "Add character sheets to assemble your party."}</p></div>
        ${state.characters.length ? button("Add characters", "upload", "plus", "outline small") : ""}
      </div>
      ${state.characters.length ? partyCards(orderedCharacters().slice(0, 2)) + `
        <a class="party-directory" href="#characters">View all characters ${icon("chevron", 16)}</a>` : emptyParty()}
    </section>
    <section aria-labelledby="active-heading" class="panel active-panel">
      <div class="panel-heading">
        <div><h2 id="active-heading">Active adventure</h2><p>Your party’s current module.</p></div>
        ${icon("flag", 20)}
      </div>
      ${activeAdventure()}
    </section>
    ${archiveDeskPanel()}
  </div>
  <section class="featured" aria-labelledby="featured-heading">
    <div class="section-heading"><div><h2 id="featured-heading">Featured adventures</h2>
      <p>${catalogStatus === "ready" ? "Explore " + catalog.adventures.length + " modules from the 5etools archive." : catalogStatus === "loading" ? "Loading the adventure library…" : "The adventure catalog is unavailable."}</p></div>
      <a class="button outline" href="#library">View all adventures</a>
    </div>
    ${picks.length ? '<div class="featured-grid">' + picks.map(([entry, feature]) => adventureCard(entry, feature)).join("") + '</div>' : ""}
  </section>
  <footer><a class="text-link" href="assets/tw-dnd/credits.txt">Icon credits</a></footer>`;
}

function replacementReturn() {
  if (location.hash !== "#characters/create-replacement") return null;
  try {
    const pending=JSON.parse(sessionStorage.getItem("wayfarer-replacement-return"));
    return pending?.route?.startsWith("#game/") ? pending : null;
  } catch { return null; }
}

function charactersPage() {
  if(builderOpen || replacementReturn())return '<div id="character-builder"></div>';
  return `<header class="page-heading"><div><h1>Character sheets</h1>
    <p>${state.characters.length ? plural(state.characters.length, "character") + " in your party." : "Create a character step by step, or import an existing sheet."}</p></div>
    <div class="character-create-actions">${button("Import character", "upload", "upload", "outline")}${localSamples.length ? button("Import supplied sheets", "samples", "sheet", "outline") : ""}</div>
    </header>
    <section class="panel" aria-label="Party character sheets">
    ${state.characters.length ? partyCards(orderedCharacters()) : emptyParty()}
    </section>`;
}

function matchingEntries() {
  const term = search.trim().toLowerCase();
  const level = Number(startLevel);
  const results = catalog[catalogKind].filter((entry) => {
    const searchable = [entry.name, entry.id, entry.source, entry.storyline, entry.author].filter(Boolean).join(" ").toLowerCase();
    const matchesLevel = !level || catalogKind !== "adventures" || (
      entry.level?.start <= level && level <= (entry.level.end ?? 20)
    );
    return searchable.includes(term) && matchesLevel;
  });
  if (sort === "title") results.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "newest") results.sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""));
  return results;
}

function libraryPage() {
  return `<header class="page-heading"><div><h1>Adventure library</h1>
    <p>Browse the 5etools archive and choose the next module for your party.</p></div></header>
    <section class="library-section" aria-label="5etools catalog">
      <div class="library-tabs" aria-label="Collection">
        <button type="button" data-action="kind" data-id="adventures" aria-pressed="${catalogKind === "adventures"}">${icon("compass", 18)} Adventures <span>${catalog.adventures.length}</span></button>
        <button type="button" data-action="kind" data-id="books" aria-pressed="${catalogKind === "books"}">${icon("book", 17)} Sourcebooks <span>${catalog.books.length}</span></button>
      </div>
      <div class="library-toolbar">
        <label class="search-field">${icon("search", 19)}<span class="sr-only">Search the catalog</span>
          <input type="search" id="catalog-search" value="${escape(search)}" placeholder="Search by title, source, or series…"></label>
        ${catalogKind === "adventures" ? `<label class="select-field"><span class="sr-only">Filter by party level</span><select id="level-filter">
          <option value="">Any party level</option>${Array.from({length:20}, (_, n) => '<option value="' + (n+1) + '"' + (String(n+1) === startLevel ? " selected" : "") + '>Party level ' + (n+1) + '</option>').join("")}
        </select>${icon("down", 16)}</label>` : ""}
        <label class="select-field"><span class="sr-only">Sort catalog</span><select id="catalog-sort">
          <option value="featured">Archive order</option>
          <option value="title"${sort === "title" ? " selected" : ""}>Title A–Z</option>
          <option value="newest"${sort === "newest" ? " selected" : ""}>Newest first</option>
        </select>${icon("down", 16)}</label>
      </div>
      <div id="catalog-results" aria-busy="${catalogStatus === "loading"}"></div>
    </section>`;
}

function renderResults() {
  const target = document.querySelector("#catalog-results");
  if (!target) return;
  target.setAttribute("aria-busy", String(catalogStatus === "loading"));
  if (catalogStatus !== "ready") {
    target.innerHTML = '<p class="library-status">' + (catalogStatus === "loading" ? "Loading the catalog…" : "The catalog could not be loaded. Refresh the page to try again.") + '</p>';
    return;
  }
  const results = matchingEntries();
  target.innerHTML = '<p class="library-status" role="status">' +
    plural(results.length, catalogKind === "adventures" ? "adventure" : "sourcebook") + '</p>' +
    (results.length ? '<div class="catalog-grid">' + results.map((entry) => adventureCard(entry)).join("") + '</div>' :
      '<div class="results-empty">' + icon("search", 27) + '<h2>No matching titles</h2><p>Try another search or clear the level filter.</p></div>');
}

function render() {
  const {page, character, section, newRoom, roomAdventure, hubEntry, inviteToken} = currentRoute();
  const account = accountState();
  if (page === "invite") {
    if (inviteToken) {
      void captureBetaInvite(inviteToken).then(() => {
        if (accountState().user) location.hash = "#overview";
        else render();
      });
    } else if (account.user || !account.closedBeta) {
      location.hash = "#overview";
      return;
    }
  }
  // Closed beta: block the desk until an approved Google account is signed in.
  if (account.ready && account.closedBeta && !account.user) {
    app.innerHTML = '<div id="beta-gate-mount"></div>';
    mountClosedBetaGate(document.querySelector("#beta-gate-mount"));
    return;
  }
  if (page === "invite") {
    location.hash = "#overview";
    return;
  }
  if (page === "game") {
    app.innerHTML = '<main id="main" tabindex="-1" class="game-main"><div id="play-mount"></div></main>';
    showPlay({characters:orderedCharacters(), adventures:catalog.adventures, activeAdventure:state.active, preferredCharacter:preferredCharacterId(), localArchive, game:true,
      sessionRoute:location.hash.slice(6)});
    return;
  }
  // Always tear down an active game BEFORE swapping the desk shell. Skipping this on
  // #play left body-mounted overlays (dice theatre, speech, story toasts) covering every page.
  showPlay(null);
  if (page === "map-studio") {
    if (!account.betaAdmin) {
      app.innerHTML = `<div class="shell"><main id="main" tabindex="-1" class="content"><div id="map-studio-mount"></div></main></div>`;
    } else {
      app.innerHTML = '<main id="main" tabindex="-1" class="map-studio-main"><div id="map-studio-mount"></div></main>';
    }
    mountMapStudio(document.querySelector("#map-studio-mount"));
    return;
  }
  const visibleNav = navItems.filter(([id]) => id !== "map-studio" || account.betaAdmin);
  const pageLabel = hubEntry ? "Taverns" : newRoom ? "New room" : page === "profile" ? "Profile" : (visibleNav.find(([id]) => id === page) ?? navItems.find(([id]) => id === page))[1];
  const crumbSep = icon("chevron", 13);
  const crumbPart = (label, target, { current = false } = {}) => current
    ? `<span class="crumb-current" aria-current="page">${escape(label)}</span>`
    : `<button type="button" class="crumb-part" data-action="crumb" data-id="${escape(target)}">${escape(label)}</button>`;
  const breadcrumb = character
    ? `${crumbPart("Workspace", "overview")} ${crumbSep} ${crumbPart("Character sheets", "characters")} ${crumbSep} ${crumbPart(character.name, "", { current: true })}`
    : page === "overview"
      ? crumbPart("Workspace", "overview", { current: true })
      : `${crumbPart("Workspace", "overview")} ${crumbSep} ${crumbPart(pageLabel, hubEntry || newRoom ? "play" : page, { current: true })}`;
  app.innerHTML = `<div class="shell">
    <aside class="sidebar">
      <a class="brand" href="#overview">
        <img src="assets/wayfarer.svg" width="43" height="43" alt="">
        <div><strong>Wayfarer</strong><span>5E CAMPAIGN DESK</span></div>
      </a>
      <span class="nav-label">WORKSPACE</span>
      <nav aria-label="Workspace">${visibleNav.map(([id, label, art]) =>
        '<a class="nav-link' + (id === page ? ' nav-current" aria-current="page"' : '"') + ' href="#' + id + '">' +
        icon(art, 19) + '<span>' + label + '</span></a>').join("")}
        ${local ? '<a class="nav-link" href="arena.html">'+icon("sword",19)+'<span>Arena</span></a>' : ''}
      </nav>
      <div class="sidebar-bottom">
        <button class="source-status" type="button" data-action="source">
          <span class="source-icon">${icon("database", 18)}</span>
          <span><strong>5etools archive</strong><small>${catalog.version ? "Version " + escape(catalog.version) : "Data source"}</small></span>
        </button>
      </div>
    </aside>
    <div class="work-area">
      <div class="topbar${character ? " topbar-sheet" : ""}">
        <nav class="crumb" aria-label="Breadcrumb">${breadcrumb}</nav>
        <div class="account-topbar-actions">${character ? '<a class="button outline" href="#characters">Back to party</a>' :
          page === "play" ? '<a class="button outline" href="#characters">Manage party</a>'
          : page==='spell-library'||page==='homebrew'||page==='map-studio'||page==='profile' ? ''
          : page === "characters" && builderOpen ? button("Import character", "upload", "upload", "outline")
          : button("Create character", "build-character", "plus")} ${accountBadge()}</div>
      </div>
      <main id="main" tabindex="-1" class="content">${character ? characterPage(character, section) : page === "overview" ? overview() : page === "characters" ? charactersPage() : page === "library" ? libraryPage() : page === "profile" ? '<div id="account-profile-mount"></div>' : page === "spell-library" ? '<div id="spell-library-mount"></div>' : page === "homebrew" ? '<div id="homebrew-mount"></div>' : '<div id="play-mount"></div>'}</main>
    </div>
  </div>`;
  if(page==='profile')mountAccountProfile(document.querySelector('#account-profile-mount'));
  if (page === "library") renderResults();
  if(page==='spell-library')void mountSpellRuleEditor(document.querySelector('#spell-library-mount'));
  if(page==='homebrew')mountHomebrewDesk(document.querySelector('#homebrew-mount'));
  const replacement = replacementReturn();
  if(page==='characters' && !character && (builderOpen || replacement)){
    const cap = async () => {
      if (accountState().betaAdmin) return {maxLevel:20,uncapped:true};
      const identity = accountState().user?.id ?? localStorage.getItem("wayfarer-player-v1");
      if (!identity) return {maxLevel:1,uncapped:false};
      try {
        const limit = await characterLevelLimit(identity,replacement?.campaign);
        return {maxLevel:limit.maxLevel,uncapped:Boolean(limit.uncapped)};
      }
      catch(error) { if (error.status===404) return {maxLevel:1,uncapped:false}; throw error; }
    };
    mountCharacterBuilder(document.querySelector('#character-builder'),{
      replacement:Boolean(replacement),levelLimit:cap,
      close:()=>{builderOpen=false;if(replacement)location.hash=replacement.route;else render();},
      create:async record=>{
        const {maxLevel:maximum}=await cap();
        if(record.level>maximum)throw new Error("New characters can start at level "+maximum+" or lower.");
        const previous=state.characters;
        touchCharacter(record);state.characters=[...previous,record];
        if(!state.preferredCharacter)state.preferredCharacter=record.id;
        arrangeCharacters();
        if(!save()){
          state.characters=previous;
          state.preferredCharacter=previous.some(entry=>entry.id===state.preferredCharacter)?state.preferredCharacter:null;
          return false;
        }
        builderOpen=false;
        if (replacement) {
          sessionStorage.setItem("wayfarer-replacement-return",JSON.stringify({...replacement,character:record.id}));
          location.hash=replacement.route;
          notice("Character created. Rejoin your party when you’re ready.");
        } else {
          location.hash=sheetPath(record);
          notice('Character created. Use Party → Add in an adventure room.');
        }
        return true;
      },
    });
  }
  if (page === "play") showPlay({characters:orderedCharacters(), adventures:catalog.adventures,
    activeAdventure:state.active, preferredCharacter:preferredCharacterId(), localArchive, newRoom, roomAdventure, hubEntry});
  if (character) fillSheetResults(character, section);
  paintCharacterPortraits(app);
  if (character) paintBoardPreviews(app,character);
}

function openDialog(title, subtitle, body, lead = "file", wide = false, dialogClass = "") {
  if (!dialog.open) dialogReturnFocus = document.activeElement;
  dialog.className = [wide && "dialog-wide",dialogClass].filter(Boolean).join(" ");
  dialog.innerHTML = `<header class="dialog-header">
    <span class="dialog-icon">${icon(lead, 23)}</span>
    <div><h2 id="dialog-title">${escape(title)}</h2>${subtitle ? '<p>' + escape(subtitle) + '</p>' : ""}</div>
    <button class="icon-button" type="button" data-action="close" aria-label="Close">${icon("close", 21)}</button>
    </header><div class="dialog-content">${body}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector(".icon-button").focus();
}

function importDialog() {
  openDialog("Import character sheets", "Add your characters to the party.", `
    <button type="button" class="import-zone modal-drop" data-action="pick" data-drop="file">
      <span class="upload-mark">${icon("upload", 23)}</span>
      <strong>Choose Excel workbooks</strong>
      <span>Drag and drop one or more .xlsx files here.</span>
    </button>
    <input type="file" id="workbooks" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple hidden>
    ${localSamples.length ? '<div class="sample-actions">' + button("Import " + localSamples.length + " supplied sheets", "samples", "sheet", "outline") + '</div>' : ""}
    <form id="google-form" class="google-form">
      <label for="google-url">${icon("link", 17)} Google Sheets link</label>
      <p id="google-help">Paste a viewable Google Sheets link. For a private sheet, download it as an Excel workbook and upload it above.</p>
      <div class="inline-form"><input id="google-url" type="url" name="url" placeholder="https://docs.google.com/spreadsheets/d/…" aria-describedby="google-help" required>
        <button class="button primary" type="submit">Import sheet</button>
      </div>
    </form><div id="import-message" role="status"></div>`, "upload");
}

function table(headers, rows) {
  return '<div class="table-frame"><table><thead><tr>' +
    headers.map((label) => '<th scope="col">' + escape(label) + '</th>').join("") +
    '</tr></thead><tbody>' + rows.map((row) => '<tr>' + row.map((cell) => '<td>' + cell + '</td>').join("") + '</tr>').join("") +
    '</tbody></table></div>';
}

document.addEventListener("wayfarer:request-level-up", async event => {
  const route=location.hash;
  try {
    await Promise.all([loadCharacterRules(),loadRules()]);
    if(location.hash!==route || document.querySelector('#sheet-subeditor-dialog[open]')) return;
    const raw=state.characters.find(character=>character.id===event.detail?.characterId);
    if(!raw) return;
    openLevelUp(raw, async plan => {
      const {edits,after}=plan;
      if(accountState().user) await commitCampaignLevel(raw.id,plan);
      else {
        const current=state.characters.find(character=>character.id===raw.id);
        if(!current) throw Error('This character is no longer in the library.');
        current.sheetEdits=edits;
        current.sheetUpdatedAt=Date.now();
        touchCharacter(current);
        arrangeCharacters();
        if(!save())throw Error('Browser storage could not save the level-up.');
      }
      document.dispatchEvent(new CustomEvent("wayfarer:character-sheet-updated",{detail:{characterId:raw.id}}));
      notice(after.name+" reached level "+after.level+".");
    },{campaign:true});
  } catch(error) { notice(error.message); }
});

document.addEventListener("wayfarer:actor-items", (event) => {
  if (!dialog.open || gameSheet?.character?.gameActorId !== event.detail?.actorId) return;
  const {items,currency,campRecovery,loadout,ac,handLight}=event.detail;
  showGameSheet({...gameSheet.character,items,currency,campRecovery,loadout,ac,handLight},gameSheet.section);
});

document.addEventListener("wayfarer:marker", (event) => {
  const marker = event.detail;
  const labels = {treasure:"Treasure",trap:"Trap",hazard:"Hazard",object:"Object",creature:"Creature reference"};
  openDialog(marker.name, labels[marker.type] ?? "Room marker", formatEntries(marker.detail), "map");
});

function focusGearSlot(container,slot) {
  const card=container.querySelector(`[data-equipment-slot="${CSS.escape(slot)}"]`);
  (card?.querySelector('summary') ?? card?.querySelector('button') ?? container.querySelector('#equipment-heading'))
    ?.focus({preventScroll:true});
}

function showGameSheet(character, section = "overview") {
  const sameView=dialog.open && gameSheet?.section===section && gameSheet.character.id===character.id;
  const scrollTop=sameView ? dialog.querySelector('.dialog-content').scrollTop : 0;
  const focusedGear=sameView && dialog.contains(document.activeElement) ? document.activeElement.closest('[data-equipment-slot]') : null;
  character={...character,...(character.gameActorId ? roomSheetStatus(character.gameActorId) : {roomInventoryEditable:false})};
  gameSheet = {character,section};
  const subtitle = [character.species,character.characterClass,character.level == null ? "" : "Level " + character.level].filter(Boolean).join(" · ");
  openDialog(character.name, subtitle, (character.tacticalDetails?.length ? '<p class="tactical-inspect-summary">'+character.tacticalDetails.map(value=>escape(value)).join(' · ')+'</p>' : '')+characterPage(character,section,{embedded:true,tokenEditable:Boolean(character.gameActorId),levelEditable:false}), "users", true, "game-sheet-dialog");
  fillSheetResults(character,section);
  paintCharacterPortraits(dialog);
  paintBoardPreviews(dialog,character);
  dialog.querySelector('.dialog-content').scrollTop=scrollTop;
  if (focusedGear) focusGearSlot(dialog,focusedGear.dataset.equipmentSlot);
  else if (section !== "overview") dialog.querySelector('.sheet-tab[aria-current]')?.focus({preventScroll:true});
}

/** The in-room character sheet for a live party/NPC token. */
function gameSheetCharacter(actor) {
  const local = state.characters.find((character) => "party:" + character.id === actor.id);
  const localSheet = local ? enrichCharacter(local) : null;
  const imported = actor.sharedSheet ?? localSheet;
  const potions = new Map((actor.potions ?? []).map(({name,quantity}) => [name,quantity]));
  const abilities = imported?.abilities ?? [["STR","Strength"],["DEX","Dexterity"],["CON","Constitution"],
    ["INT","Intelligence"],["WIS","Wisdom"],["CHA","Charisma"]].map(([abbr,label]) => ({abbr,label}));
  return {
    sourceName:"Game token", characterClass:"", species:"", skills:[], items:[], level:actor.level,
    ...imported, id:imported?.id ?? actor.id, name:actor.name, hp:actor.hp, maxHp:actor.maxHp,
    spells:localSheet?.spells ?? storedSpellRows(imported?.spells ?? actor.spells),
    thundersmith:actor.thundersmith ?? imported?.thundersmith,
    ...(actor.thundersmith && isMeelit(actor) ? {characterClass:"Rogue"} : {}),
    abilities:abilities.map((ability) => ({...ability,modifier:actor.ability?.[ability.abbr.toLowerCase()] ?? ability.modifier,
      save:actor.saves?.[ability.abbr.toLowerCase()] ?? ability.save})),
    ac:actor.ac, equipmentBaseAC:actor.equipmentBaseAC ?? actor.ac, speed:String(actor.speed),tacticalDetails:actor.tacticalDetails,
    swimSpeed:Number.isFinite(actor.swimSpeed) ? actor.swimSpeed : imported?.swimSpeed,
    flySpeed:Number.isFinite(actor.flySpeed) ? actor.flySpeed : imported?.flySpeed,
    initiative:actor.initiative, tempHp:actor.tempHp,
    tokenImage:actor.tokenImage, pixelSprite:actor.pixelSprite,pixelPalette:actor.pixelPalette,pixelArt:actor.pixelArt,
    tokenSession:actor.tokenSession, gameActorId:actor.side === "party" ? actor.id : undefined,
    spellDC:actor.spellDC, spellAttack:actor.spellAttack, spellSlots:actor.slots,
    attacks:actor.attacks,resources:actor.resources,classRules:actor.classRules,
    xp:actor.xp ?? imported?.xp,currency:actor.currency ?? imported?.currency,
    campRecovery:actor.campRecovery,loadout:actor.loadout,wildShape:actor.wildShape,handLight:actor.handLight,
    equipmentRules:actor.equipmentRules ?? (localSheet && legacyEquipment(localSheet)),
    items:(actor.items ?? imported?.items ?? []).map((item) => ({...item,quantity:potions.get(item.name) ?? item.quantity})),
  };
}

document.addEventListener("wayfarer:inspect", (event) => showGameSheet(gameSheetCharacter(event.detail)));

// Save how a character looks on the pixel board, to the room and to the sheet in this browser.
async function keepPixelLook(view,character,returnSheet,sprite,palette,drawing) {
  const id=character.gameActorId, raw=state.characters.find(entry=>id ? id==="party:"+entry.id : entry.id===character.id);
  const pixelArt=drawing ?? character.pixelArt ?? raw?.pixelArt;
  if(id)await setGamePixelSprite(id,sprite,character.tokenSession,palette,sprite==="custom" ? pixelArt : undefined);
  const appearance={pixelSprite:sprite,pixelPalette:palette,...(pixelArt && {pixelArt})};
  if(raw){
    Object.assign(raw,appearance,{sheetUpdatedAt:Date.now()});
    touchCharacter(raw);
    if(!save()){
      if(!id)throw Error("Browser storage could not save your sprite preference.");
      notice("Sprite saved to the room. Browser storage could not save it to your character sheet.");
    }
    if(!id)document.dispatchEvent(new CustomEvent("wayfarer:character-sheet-updated",{detail:{characterId:raw.id}}));
  }
  if(!dialog.open||!view.isConnected)return;
  if(returnSheet)showGameSheet({...returnSheet.character,...appearance},returnSheet.section);
  else{
    dialog.close();
    if(!id)render();
  }
}

function openPixelSpritePicker(character,returnSheet=null) {
  gameSheet=null; // the room must not redraw the sheet over a half-chosen or half-drawn token
  openDialog("Choose a pixel sprite",character.name,pixelSpritePickerMarkup(character),"users",true);
  const form=dialog.querySelector(".pixel-sprite-picker");
  void mountPixelSpritePicker(form,character,
    (sprite,palette)=>keepPixelLook(form,character,returnSheet,sprite,palette),
    ()=>openPixelTokenEditor(character,returnSheet));
}

function openPixelTokenEditor(character,returnSheet) {
  openDialog("Draw your token",character.name,pixelTokenEditorMarkup(character),"users",true,"dialog-token");
  const editor=dialog.querySelector(".token-editor");
  mountPixelTokenEditor(editor,character,{
    onSave:drawing=>keepPixelLook(editor,character,returnSheet,"custom",undefined,drawing),
    onBack:()=>openPixelSpritePicker(character,returnSheet),
  });
}

document.addEventListener("wayfarer:room-sheet-state",()=>{
  const character=gameSheet?.character;
  if (!dialog.open || !character?.gameActorId || !['overview','inventory'].includes(gameSheet.section)) return;
  const {equipmentRound,equipmentTurn,equipmentChangeUsed,roomInventoryEditable,activeEffects}=roomSheetStatus(character.gameActorId);
  if (character.equipmentRound!==equipmentRound || character.equipmentTurn!==equipmentTurn ||
      character.equipmentChangeUsed!==equipmentChangeUsed || character.roomInventoryEditable!==roomInventoryEditable) {
    showGameSheet(character,gameSheet.section);
  } else if (gameSheet.section==='overview' && JSON.stringify(activeEffects)!==JSON.stringify(character.activeEffects)) {
    character.activeEffects=activeEffects;
    const panel=dialog.querySelector('[data-sheet-effects]');
    if (panel) panel.innerHTML=sheetEffectsPanel(activeEffects);
  }
});

// The room changed a character from outside the sheet (a drop, a trade): redraw the open sheet from the live token.
document.addEventListener("wayfarer:room-actor-changed", (event) => {
  const {ok, message, actor} = event.detail ?? {};
  if (message) notice(message);
  if (ok && actor && gameSheet?.character?.gameActorId === actor.id && dialog.open) {
    showGameSheet(gameSheetCharacter(actor), gameSheet.section);
  }
});

function openHotbarDetailDialog(model) {
  if (!model) return;
  const body = `
    <dl class="spell-reference-facts">${model.facts.map(([label, value]) =>
      `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
    ${model.entries ? `<div class="spell-reference-text">${formatEntries(model.entries)}</div>` :
      model.description ? `<div class="spell-reference-text"><p>${escape(model.description)}</p></div>` : ""}
    ${model.reason ? `<p class="play-hint"><em>${escape(model.reason)}</em></p>` : ""}
    <footer class="dialog-footer"><span>Hotbar details · right-click any action for rules</span>
      <a class="text-link" href="assets/srd-attribution.txt">SRD attribution</a></footer>`;
  openDialog(model.name, model.subtitle, body, model.symbol || "book", true);
}

document.addEventListener("wayfarer:hotbar-detail", (event) => {
  const model = event.detail;
  if (!model) return;
  if (model.spellKey && spellByKey(model.spellKey)) {
    spellDialog(model.spellKey);
    return;
  }
  openHotbarDetailDialog(model);
});

let changingToken = false;

async function applyCharacterToken(source, character, image) {
  if (changingToken) return;
  const view = dialog.contains(source) ? gameSheet : currentRoute();
  const sheet = source.closest(".character-sheet");
  const report = (target, message) => {
    const output = target?.querySelector(".sheet-token-status");
    if (output) output.textContent = message;
  };
  changingToken = true;
  report(sheet,"Saving token…");
  try {
    if (character.gameActorId) await setGameTokenImage(character.gameActorId,image,character.tokenSession);
    const local = state.characters.find(({id}) => character.gameActorId ? character.gameActorId === "party:"+id : character.id === id);
    let saved = true;
    if (local) {
      if (image) local.tokenImage = image;
      else delete local.tokenImage;
      touchCharacter(local);
      arrangeCharacters();
      saved = save();
    }
    const tokenCharacterId=character.gameActorId ?? character.id;
    syncLocalCharacterToken(tokenCharacterId,image);
    const tokenSyncFailures=await syncCharacterTokenRooms(tokenCharacterId,image,{exclude:character.tokenSession});
    const syncNote=tokenSyncFailures.length ? " Some rooms could not be reached. Retry the token update to sync them." : " Token synced to your adventure rooms.";
    const message = !saved ? "Token changed for this visit. Browser storage is unavailable." : (image ? "Token saved." : "Token removed.")+syncNote;
    if (character.gameActorId) {
      document.dispatchEvent(new Event("wayfarer:character-token"));
      if (gameSheet === view && dialog.open) {
        showGameSheet({...character,tokenImage:image},view.section);
        dialog.querySelector('[data-action="pick-token"]')?.focus({preventScroll:true});
        report(dialog,message);
      }
    } else if (currentRoute().character?.id === character.id) {
      render();
      app.querySelector('[data-action="pick-token"]')?.focus({preventScroll:true});
      report(app,message);
    }
  } catch (error) {
    report(sheet,error.message);
  } finally {changingToken = false;}
}

async function changeCharacterToken(source, file) {
  const view = dialog.contains(source) ? gameSheet : currentRoute();
  const character = view?.character;
  if (!character || changingToken) return;
  if (!file) {
    await applyCharacterToken(source, character, undefined);
    return;
  }
  try {
    await openTokenMaker({
      file,
      characterName: character.name,
      onSave: async (savedId) => {
        await applyCharacterToken(source, character, savedId);
      }
    });
  } catch (error) {
    const sheet = source.closest(".character-sheet");
    const output = sheet?.querySelector(".sheet-token-status");
    if (output) output.textContent = error.message;
  }
}

async function spellDialog(key) {
  const record = spellByKey(key);
  if (!record) return;
  openDialog(record.name, record.source + " · " + record.edition + " rules", '<p>Loading spell…</p>', "book", true);
  const request = ++spellRequest;
  let spell;
  try {spell = await fullSpell(record);} catch {spell = record;}
  if (request !== spellRequest || !dialog.open || dialog.querySelector("#dialog-title")?.textContent !== record.name) return;
  const facts = spellFacts(spell);
  const material = typeof spell.components?.m === "string" ? spell.components.m : spell.components?.m?.text;
  const content = spell.entries
    ? formatEntries(spell.entries) + formatEntries(spell.entriesHigherLevel)
    : '<p>Attach your 5etools ZIP on the Overview page (or in Rooms) to read this spell’s full entry. <a href="#overview" data-action="close">Go to Overview</a></p>';
  openDialog(spell.name, spell.source + " · " + spell.edition + " rules" + (spell.page ? " · p. " + spell.page : ""), `
    <dl class="spell-reference-facts">${facts.map(([label,value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
    ${material ? '<p class="spell-material"><strong>Materials</strong> ' + escape(material) + '</p>' : ""}
    <div class="spell-reference-text">${content}</div>
    <footer class="dialog-footer"><span>${archiveName() ? escape(archiveName()) : '5etools spell index'}</span>
      ${gameSheet ? '<button type="button" class="button outline small" data-action="game-sheet-back">Back to character</button>' : ""}
      <a class="text-link" href="assets/srd-attribution.txt">SRD attribution</a></footer>`, "book", true);
}

function adventureDialog(entry) {
  if (!entry) return;
  const isAdventure = Boolean(entry.maps);
  const feature = featured.find(({id}) => id === entry.id);
  const facts = [levels(entry), entry.storyline, (entry.published ?? "").slice(0,4), entry.author].filter(Boolean);
  const grids = {square:"Square grid", hexColsOdd:"Hex grid", hexColsEven:"Hex grid", hexRowsOdd:"Hex grid", hexRowsEven:"Hex grid"};
  openDialog(entry.name, facts.join(" · "), `
    ${feature ? '<img class="detail-image" src="assets/' + feature.image + '" alt="">' : ""}
    ${feature ? '<p class="module-description">' + escape(feature.detail) + '</p>' : ""}
    <details open><summary>Chapters <small>${entry.chapters.length}</small></summary>
      <ol class="chapter-list">${entry.chapters.map((chapter) => '<li>' + escape(chapter) + '</li>').join("")}</ol>
    </details>
    ${isAdventure ? `<details><summary>Map index <small>${entry.maps.length}</small></summary>
      ${entry.maps.length ? '<p>Map image files are separate from the supplied archive.</p>' + table(["Map", "Chapter", "Grid"], entry.maps.map((map) => [
        text(map.name) + (map.player && !/player/i.test(map.name) ? ' <span class="tag">Player</span>' : ""),
        text(entry.chapters[map.chapter]), text(grids[map.grid]),
      ])) : '<p>This module has no map entries in the archive.</p>'}
    </details>` : ""}
    <footer class="dialog-footer"><span>5etools · ${escape(entry.source ?? entry.id)}</span>
      ${isAdventure ? button("Create room with this adventure", "select", "flag", "primary", entry.id) : ""}
    </footer>`, isAdventure ? "compass" : "book", true);
}

function sourceDialog() {
  openDialog("5etools archive", catalog.version ? "Version " + catalog.version : "", `
    <div class="source-details">
      <dl class="character-facts">
        <div><dt>Adventure modules</dt><dd>${catalog.adventures.length}</dd></div>
        <div><dt>Sourcebooks</dt><dd>${catalog.books.length}</dd></div>
        <div><dt>Map references</dt><dd>${catalog.adventures.reduce((total, entry) => total + entry.maps.length, 0).toLocaleString()}</dd></div>
      </dl>
      <p>The catalog was built from the supplied 5etools ZIP. It includes chapter titles and a map index. Map images come from the separate 5etools image pack.</p>
      <p>Imported sheets and your active adventure are saved in this browser.</p>
    </div>`, "database");
}

function storeCharacters(characters, name, sourceKey) {
  for (const character of characters) {
    const index = state.characters.findIndex((existing) =>
      ((existing.sourceKey ?? existing.sourceName) === sourceKey && existing.sheetName === character.sheetName) ||
      (existing.name.toLowerCase() === character.name.toLowerCase() &&
        existing.species.toLowerCase() === character.species.toLowerCase()));
    const previous=state.characters[index];
    const id = previous?.id ?? crypto.randomUUID();
    const species = previous?.sheetEdits?.species ?? character.species;
    const homebrewSpecies = characterSpeciesSnapshot(species, previous?.homebrewSpecies);
    const record = touchCharacter({...character, id, sourceName: name, sourceKey,tokenImage:previous?.tokenImage,
      pixelSprite:previous?.pixelSprite,pixelPalette:previous?.pixelPalette,pixelArt:previous?.pixelArt,
      currency:character.currency ? {...previous?.currency,...character.currency} : previous?.currency,
      rulesEditionOverride:previous?.rulesEditionOverride,sheetEdits:previous?.sheetEdits,
      ...(homebrewSpecies && {homebrewSpecies}),
      sheetUpdatedAt:previous?.sheetUpdatedAt,
      spellGrantEdits:previous?.spellGrantEdits,updatedAt:previous?.updatedAt});
    if (homebrewSpecies !== (previous?.homebrewSpecies ?? null)) record.sheetUpdatedAt = Date.now();
    if (index < 0) state.characters.push(record);
    else state.characters[index] = record;
  }
}

document.addEventListener("wayfarer:homebrew-saved", () => {
  void loadCharacterRules().then(() => {
    const changed = state.characters.filter(character => {
      if (character.homebrewSpecies) return false;
      const species = characterSpeciesSnapshot(character.sheetEdits?.species ?? character.species);
      if (!species) return false;
      character.homebrewSpecies = species;
      character.sheetUpdatedAt = Date.now();
      return true;
    });
    if (!changed.length) return;
    save();
    for (const character of changed) document.dispatchEvent(new CustomEvent("wayfarer:character-sheet-updated", {detail:{characterId:character.id}}));
  }).catch(()=>{});
});

function decodeWorkbook(blob) {
  const bytes = new Uint8Array(blob);
  if (bytes.length > 20 * 1024 * 1024) throw new Error("The workbook exceeds 20 MB.");
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error("This file is not an Excel workbook.");
  const result = readCharacters(bytes, window.XLSX);
  if (!result.length) throw new Error("No character sheet recognized. Include a Character Name and a class, species, level, or ability score.");
  return result;
}

let importing = false;
async function runImport(entries) {
  if (importing) return;
  const output = dialog.querySelector("#import-message");
  if (!output) return;
  importing = true;
  dialog.querySelectorAll("button:not(.icon-button), input").forEach((el) => {el.disabled = true;});
  output.innerHTML = '<p class="import-progress">Reading character sheets…</p>';
  let count = 0;
  const errors = [];
  try {
    await loadCharacterRules().catch(()=>{});
    for (const {name, load, sourceKey = name} of entries) {
      try {
        const characters = decodeWorkbook(await load());
        storeCharacters(characters, name, sourceKey);
        count += characters.length;
      } catch (error) {
        errors.push(name + " — " + (error instanceof Error ? error.message : "Import failed."));
      }
    }
    if (count) arrangeCharacters();
    if (count && !preferredCharacterId()) state.preferredCharacter = state.characters[0]?.id ?? null;
    const saved = count ? save() : true;
    if (count) {
      render();
      notice("Imported " + plural(count, "character") + (saved ? "." : ". Browser storage is unavailable."));
    }
    if (output.isConnected && errors.length) {
      output.innerHTML = '<ul class="import-errors">' + errors.map((error) => '<li>' + escape(error) + '</li>').join("") + '</ul>';
    } else if (count && output.isConnected) {
      dialog.close();
      if (!["characters","game","play"].includes(currentRoute().page)) location.hash = "characters";
      else document.querySelector("#main").focus({preventScroll:true});
    }
  } finally {
    importing = false;
    dialog.querySelectorAll("button, input").forEach((el) => {el.disabled = false;});
  }
}

function importFiles(fileList) {
  const files = Array.from(fileList);
  if (!files.length) return;
  if (!dialog.querySelector("#import-message")) importDialog();
  return runImport(files.map((file) => ({
    name:file.name,
    load:async () => {
      if (!/\.xlsx$/i.test(file.name)) throw new Error("Choose an .xlsx workbook.");
      if (file.size > 20 * 1024 * 1024) throw new Error("The workbook exceeds 20 MB.");
      return file.arrayBuffer();
    },
  })));
}

function fetchLocalSamples() {
  const entries = localSamples.map(({name, url}) => ({
    name, load:async () => {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Could not open the supplied workbook.");
      return response.arrayBuffer();
    },
  }));
  if (!dialog.querySelector("#import-message")) importDialog();
  return runImport(entries);
}

function googleExport(value) {
  try {
    const url = new URL(value);
    const match = url.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/);
    if (url.protocol !== "https:" || url.hostname !== "docs.google.com" || !match) return null;
    return "https://docs.google.com/spreadsheets/d/" + match[1] + "/export?format=xlsx";
  } catch {
    return null;
  }
}

document.addEventListener("submit", (event) => {
  if (event.target.id === "character-edit-form") {
    event.preventDefault();
    const {character} = currentRoute();
    const raw = state.characters.find(({id}) => id === character?.id);
    if (!raw) return;
    try {
      const edits = readSheetEdits(new FormData(event.target),sheetSkills,character);
      const homebrewSpecies = characterSpeciesSnapshot(edits.species ?? raw.species,raw.homebrewSpecies);
      validateSheetEdits(enrichCharacter({...raw,sheetEdits:edits,homebrewSpecies}));
      raw.sheetEdits = edits;
      if (homebrewSpecies) raw.homebrewSpecies = homebrewSpecies;
      else delete raw.homebrewSpecies;
      raw.sheetUpdatedAt = Date.now();
      touchCharacter(raw);
      arrangeCharacters();
      const saved = save();
      render();
      const output = app.querySelector("#character-edit-status");
      output.textContent = saved ? "Character sheet saved." : "Updated for this visit. Browser storage is unavailable.";
      output.tabIndex = -1;
      output.focus({preventScroll:false});
    } catch (error) {
      event.target.querySelector("#character-edit-status").textContent = error.message;
    }
    return;
  }
  if (event.target.id !== "google-form") return;
  event.preventDefault();
  const url = googleExport(new FormData(event.target).get("url"));
  if (!url) {
    document.querySelector("#import-message").innerHTML = '<p class="import-errors">Enter a Google Sheets link from docs.google.com.</p>';
    return;
  }
  runImport([{name:"Google Sheets", sourceKey:url, load:async () => {
    try {
      const response = await fetch(url, {credentials:"omit", signal:AbortSignal.timeout(20000)});
      const type = response.headers.get("Content-Type") ?? "";
      if (!response.ok || type.includes("text/html")) throw new Error();
      if (Number(response.headers.get("Content-Length")) > 20 * 1024 * 1024) throw new Error();
      return response.arrayBuffer();
    } catch {
      throw new Error("Could not read this link. Check its sharing permissions or download it as .xlsx and upload it.");
    }
  }}]);
});

function getActiveCharacterView(targetElement) {
  const isDialog = Boolean(dialog && (dialog.contains(targetElement) || (dialog.open && gameSheet)));
  const view = isDialog ? gameSheet : currentRoute();
  const character = view?.character;
  if (!character) return null;
  const raw = state.characters.find(({id}) => character.gameActorId ? character.gameActorId === "party:"+id : character.id === id);
  return {view, character, raw, isGame: Boolean(isDialog && gameSheet)};
}

// A room asks the account record to merge items, gold and XP with its own copy (see character-sync.mjs).
document.addEventListener("wayfarer:character-economy", (event) => {
  const {characterId, actor, dryRun, deferLoadout} = event.detail ?? {};
  const record = state.characters.find(({id}) => id === characterId);
  if (!record || !actor) return;
  const result = syncActorEconomy(actor, record, {dryRun,deferLoadout});
  event.detail.changed = result.actorChanged;
  if (!dryRun && (result.recordChanged || actor.stormforgeStocked && !record.stormforgeStocked)) {
    if (actor.stormforgeStocked) record.stormforgeStocked=true;
    touchCharacter(record);
    save();
  }
});

/** HP, temp HP and spell-slot amounts belong to the room, so the in-room sheet keeps showing the room's values. */
function roomLocalSheetValues(character, enriched) {
  const resources = Object.fromEntries(Object.entries(enriched.resources ?? {}).map(([key, pool]) =>
    [key, character.resources?.[key] ? {...pool, current: character.resources[key].current} : pool]));
  const spellSlots = Object.fromEntries(Object.entries(enriched.spellSlots ?? {}).map(([rank, slot]) =>
    [rank, character.spellSlots?.[rank] ? {...slot, current: character.spellSlots[rank].current} : slot]));
  return {hp: character.hp, tempHp: character.tempHp, resources, spellSlots};
}

/**
 * Push sheet inventory into the live room token.
 * Linked characters merge through economy sync so room-only loot is not wiped.
 * Unlinked game tokens (no local record) replace from the edited sheet snapshot.
 */
function pushRoomInventory(active) {
  const actorId = active?.isGame && active.character?.gameActorId;
  if (!actorId) return;
  if (active.raw) {
    document.dispatchEvent(new CustomEvent("wayfarer:sync-economy", {detail: {actorId}}));
    return;
  }
  document.dispatchEvent(new CustomEvent("wayfarer:room-inventory", {
    detail: {
      actorId,
      items: structuredClone(active.character.items ?? []),
      currency: structuredClone(active.character.currency ?? {}),
    },
  }));
}

function updateActiveCharacter(targetElement, mutator, {syncInventory = false} = {}) {
  const active = getActiveCharacterView(targetElement);
  if (!active) return false;
  const {character, raw, isGame} = active;
  if (raw) {
    mutator(raw);
    if (syncInventory && raw.loadout) raw.loadout=cleanLoadout(raw.loadout,raw.items);
    raw.sheetUpdatedAt = Date.now();
    touchCharacter(raw);
    arrangeCharacters();
    save();
  } else {
    mutator(character);
    if (syncInventory && character.loadout) character.loadout=cleanLoadout(character.loadout,character.items);
  }
  if (isGame && gameSheet) {
    if (raw) {
      const enriched = enrichCharacter(raw);
      gameSheet.character = {...character, ...enriched, ...roomLocalSheetValues(character, enriched)};
    }
    showGameSheet(gameSheet.character, gameSheet.section);
  } else {
    render();
  }
  // Live rooms mirror the token from the sheet, so the battle layer can refresh in-room tokens.
  if (raw) document.dispatchEvent(new CustomEvent("wayfarer:character-sheet-updated", {detail: {characterId: raw.id}}));
  if (syncInventory) pushRoomInventory(getActiveCharacterView(targetElement) ?? active);
  return true;
}

document.addEventListener("click", async (event) => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const {action, id, index} = control.dataset;
  switch (action) {
    case "level-up": {
      const active = getActiveCharacterView(control);
      if (!active?.raw) break;
      openLevelUp(active.raw, ({edits,after}) => {
        updateActiveCharacter(control, character => { character.sheetEdits = edits; });
        notice(after.name + " reached level " + after.level + ".");
      });
      break;
    }
    case "equipment-change": {
      const active=getActiveCharacterView(control);
      if (!active) break;
      const {slot,grip}=control.dataset;
      const index=Number.parseInt(control.dataset.index,10);
      const item=Number.isInteger(index) ? active.character.items?.[index] : undefined;
      if (Number.isInteger(index) && !item) break;
      if (active.isGame && active.character.gameActorId) {
        document.dispatchEvent(new CustomEvent("wayfarer:equipment-change",{detail:{
          actorId:active.character.gameActorId,slot,grip,index,key:item && inventoryKey(item),
        }}));
      } else {
        try {
          const quickSwap=Boolean(control.closest('.equipment-overview'));
          const updated=updateActiveCharacter(control,raw=>{
            const view={...active.character,items:raw.items,loadout:raw.loadout};
            applyEquipmentChange(raw,planEquipmentChange(view,{slot,grip,item:raw.items?.[index]}));
          },{syncInventory:true});
          if (updated && quickSwap) focusGearSlot(app,slot);
        } catch (error) {notice(error.message);}
      }
      break;
    }
    case "magic-item": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      if (active.character?.gameActorId) {
        document.dispatchEvent(new CustomEvent("wayfarer:magic-item", {detail:{
          actorId: active.character.gameActorId,
          id: control.dataset.id+":"+control.dataset.magic,
        }}));
        break;
      }
      try {
        updateActiveCharacter(control, character => {
          manageMagicItem(character, control.dataset.id, control.dataset.magic, {afterRest:Boolean(character.campRecovery)});
        });
      } catch (error) {
        notice(error.message);
      }
      break;
    }
    case "edit-attack": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      const idx = Number.parseInt(index ?? id, 10);
      const displayIndex = active.character.attacks.findIndex((attack,i)=>(attack.sheetIndex ?? i)===idx && !attack.stormWeapon && !attack.stormHarpoon);
      if (displayIndex<0) break;
      openAttackEditor({
        character: active.character,
        attackIndex: displayIndex,
        onSave: (attackData) => {
          updateActiveCharacter(control, (char) => {
            char.attacks = char.attacks || [];
            char.attacks[idx] = {...char.attacks[idx], ...attackData};
          });
        }
      });
      break;
    }
    case "add-attack": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openAttackEditor({
        character: active.character,
        attackIndex: -1,
        onSave: (attackData) => {
          updateActiveCharacter(control, (char) => {
            char.attacks = char.attacks || [];
            char.attacks.push(attackData);
            if (attackData.homebrewId && !(char.items ?? []).some(item=>item.homebrewId===attackData.homebrewId)) {
              const item = getHomebrew("items",attackData.homebrewId);
              if (item) (char.items ??= []).push(itemToSheetEntry(item));
            }
          });
        }
      });
      break;
    }
    case "delete-attack": {
      const idx = Number.parseInt(index ?? id, 10);
      updateActiveCharacter(control, (char) => {
        if (char.attacks) char.attacks.splice(idx, 1);
      });
      break;
    }
    case "drop-item": {
      const active = getActiveCharacterView(control);
      const actorId = active?.isGame && active.character.gameActorId;
      const item = active?.character.items?.[Number.parseInt(index ?? id, 10)];
      if (!actorId || !item) break;
      const have = Math.max(1, item.quantity ?? 1);
      openDropEditor({
        title: "Drop " + item.name,
        subtitle: "Leaves it on the ground where " + active.character.name + " stands. Anyone next to it can pick it up.",
        fields: [{name: "quantity", label: "Quantity", max: have, value: have}],
        onDrop: ({quantity}) => {
          document.dispatchEvent(new CustomEvent("wayfarer:drop-items", {detail: {actorId, bundle: {items: [{key: itemKey(item), quantity}]}}}));
        },
      });
      break;
    }
    case "add-gold": {
      const active = getActiveCharacterView(control);
      const actorId = active?.isGame && active.character.gameActorId;
      const characterId = active?.raw?.id;
      if (!active || active.character.roomInventoryEditable===false || !(actorId || characterId)) break;
      const route = location.hash;
      openSubeditor({
        title: "Add gold", submitLabel: "Add gold", iconName: "plus",
        formHtml: `<div class="subeditor-grid"><label>Gold pieces (GP)<input type="number" name="gp" min="1" step="1" required></label></div>`,
        onSave: async data => {
          if (location.hash!==route) throw Error('Open the character sheet again to add gold.');
          const amount=Number(data.get('gp'));
          if (actorId) await addRoomGold(actorId,amount);
          else {
            const record=state.characters.find(character=>character.id===characterId);
            if (!record) throw Error('This character is no longer in the library.');
            const {currency,updatedAt}=record;
            record.currency=addGold(currency,amount);
            touchCharacter(record);
            if (!save()) {
              record.currency=currency;
              record.updatedAt=updatedAt;
              throw Error('Browser storage could not save the gold.');
            }
            arrangeCharacters();
            render();
          }
          notice(`${amount} GP added to ${active.character.name}.`);
        },
      });
      break;
    }
    case "drop-coins": {
      const active = getActiveCharacterView(control);
      const actorId = active?.isGame && active.character.gameActorId;
      if (!actorId) break;
      const coins = COIN_UNITS.filter((unit) => (active.character.currency?.[unit] ?? 0) > 0);
      if (!coins.length) { notice("No coins to drop."); break; }
      openDropEditor({
        title: "Drop coins",
        subtitle: "Coins land on the ground where " + active.character.name + " stands.",
        fields: coins.map((unit) => ({name: unit, label: unit.toUpperCase(), max: active.character.currency[unit], value: 0})),
        onDrop: (amounts) => {
          document.dispatchEvent(new CustomEvent("wayfarer:drop-items", {detail: {actorId, bundle: {currency: amounts}}}));
        },
      });
      break;
    }
    case "edit-item": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      const idx = Number.parseInt(index ?? id, 10);
      openItemEditor({
        character: active.character,
        itemIndex: idx,
        onSave: (itemData) => {
          updateActiveCharacter(control, (char) => {
            char.items = char.items || [];
            char.items[idx] = {...char.items[idx], ...itemData};
          }, {syncInventory: true});
        }
      });
      break;
    }
    case "add-item": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openItemEditor({
        character: active.character,
        itemIndex: -1,
        onSave: (itemData) => {
          updateActiveCharacter(control, (char) => {
            char.items = char.items || [];
            char.items.push(itemData);
            if (itemData.addAttack && itemData.attack) {
              char.attacks = char.attacks || [];
              char.attacks.push({...itemData.attack,attackBaseline:attackContext(active.character)});
            }
          }, {syncInventory: true});
          notice(itemData.name + " added to inventory.");
        }
      });
      break;
    }
    case "add-homebrew-item": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openHomebrewPicker({
        kind: "items",
        title: "Add homebrew item",
        onPick: (entry) => {
          const itemData = itemToSheetEntry(entry);
          const attack = itemToAttack(entry);
          updateActiveCharacter(control, (char) => {
            char.items = char.items || [];
            const known = char.items.findIndex(item=>item.homebrewId===itemData.homebrewId);
            if (known < 0) char.items.push(itemData);
            else char.items[known] = {...itemData,quantity:char.items[known].quantity};
            if (attack) {
              char.attacks ??= [];
              const index = char.attacks.findIndex(existing=>existing.homebrewId===attack.homebrewId || existing.name===attack.name);
              const saved = {...attack,attackBaseline:attackContext(active.character)};
              if (index < 0) char.attacks.push(saved);
              else char.attacks[index] = saved;
            }
          }, {syncInventory: true});
          notice(entry.name + " added to inventory.");
        },
      });
      break;
    }
    case "light-item": {
      const active = getActiveCharacterView(control);
      const actorId = active?.isGame && active.character.gameActorId;
      const action = control.dataset.light;
      if (!actorId || !action) break;
      document.dispatchEvent(new CustomEvent("wayfarer:manage-light", {detail: {actorId, action}}));
      break;
    }
    case "add-homebrew-feature": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openHomebrewPicker({
        kind: "features",
        title: "Add homebrew feature",
        onPick: (entry) => {
          const feature = featureToSheetEntry(entry);
          updateActiveCharacter(control, (char) => {
            char.homebrewFeatures = char.homebrewFeatures || [];
            if (char.homebrewFeatures.some((item) => item.id === feature.id)) {
              throw new Error(feature.name + " is already on this sheet.");
            }
            char.homebrewFeatures.push(feature);
            if (feature.resource) {
              char.resources = char.resources || {};
              const key = "homebrew:" + feature.id;
              char.resources[key] = {...feature.resource};
            }
          });
          notice(feature.name + " added. Effects need a table ruling unless a resource pool was included.");
        },
      });
      break;
    }
    case "remove-homebrew-feature": {
      const featureId = id;
      updateActiveCharacter(control, (char) => {
        char.homebrewFeatures = (char.homebrewFeatures || []).filter((entry) => entry.id !== featureId);
        if (char.resources) delete char.resources["homebrew:" + featureId];
      });
      break;
    }
    case "delete-item": {
      const idx = Number.parseInt(index ?? id, 10);
      updateActiveCharacter(control, (char) => {
        if (char.items) char.items.splice(idx, 1);
      }, {syncInventory: true});
      break;
    }
    case "inc-item-qty": {
      const idx = Number.parseInt(index ?? id, 10);
      updateActiveCharacter(control, (char) => {
        if (char.items?.[idx]) {
          char.items[idx].quantity = (char.items[idx].quantity || 0) + 1;
        }
      }, {syncInventory: true});
      break;
    }
    case "dec-item-qty": {
      const idx = Number.parseInt(index ?? id, 10);
      updateActiveCharacter(control, (char) => {
        if (char.items?.[idx]) {
          char.items[idx].quantity = Math.max(0, (char.items[idx].quantity || 1) - 1);
        }
      }, {syncInventory: true});
      break;
    }
    case "edit-vitals": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openVitalsEditor({
        character: active.character,
        onSave: (vitals) => {
          // In a room, current HP and temp HP belong to that room's character; the record keeps its own.
          const roomActorId = active.isGame ? active.character.gameActorId : null;
          if (roomActorId) {
            const maxHp = vitals.maxHp ?? active.character.maxHp;
            const hp = vitals.hp == null ? null : Math.min(vitals.hp, maxHp ?? vitals.hp);
            document.dispatchEvent(new CustomEvent("wayfarer:room-vitals", {detail: {actorId: roomActorId, hp, tempHp: vitals.tempHp}}));
            gameSheet.character = {...gameSheet.character, ...(hp == null ? {} : {hp}), tempHp: vitals.tempHp ?? 0};
          }
          updateActiveCharacter(control, (char) => {
            char.sheetEdits = char.sheetEdits || {};
            const con = active.character.abilities.find(ability => ability.abbr?.toLowerCase() === "con")?.modifier;
            if (vitals.hp != null && !roomActorId && vitals.hp !== active.character.hp) {
              char.sheetEdits.hp = vitals.hp;
              if (Number.isFinite(con)) char.sheetEdits.hpCon = con;
            }
            if (vitals.maxHp != null && vitals.maxHp !== active.character.maxHp) {
              char.sheetEdits.maxHp = vitals.maxHp;
              if (Number.isFinite(con)) char.sheetEdits.maxHpCon = con;
            }
            if (vitals.tempHp != null && !roomActorId) { char.tempHp = vitals.tempHp; char.sheetEdits.tempHp = vitals.tempHp; }
            if (vitals.ac != null) { char.ac = vitals.ac; char.sheetEdits.ac = vitals.ac; }
            if (vitals.initiative != null && vitals.initiative !== active.character.initiative) { char.initiative = vitals.initiative; char.sheetEdits.initiative = vitals.initiative; }
            if (vitals.speed != null) { char.speed = String(vitals.speed); char.sheetEdits.speed = String(vitals.speed); }
            if (vitals.swimSpeed != null) { char.swimSpeed = vitals.swimSpeed; char.sheetEdits.swimSpeed = vitals.swimSpeed; }
            else { delete char.swimSpeed; if (char.sheetEdits) delete char.sheetEdits.swimSpeed; }
            if (vitals.flySpeed != null) { char.flySpeed = vitals.flySpeed; char.sheetEdits.flySpeed = vitals.flySpeed; }
            else { delete char.flySpeed; if (char.sheetEdits) delete char.sheetEdits.flySpeed; }
            if (vitals.proficiency != null && vitals.proficiency !== active.character.proficiency) char.sheetEdits.proficiency = vitals.proficiency;
            if (vitals.passivePerception != null && vitals.passivePerception !== active.character.passivePerception) { char.passivePerception = vitals.passivePerception; char.sheetEdits.passivePerception = vitals.passivePerception; }
          });
        }
      });
      break;
    }
    case "edit-abilities": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openAbilitiesEditor({
        character: active.character,
        onSave: (scores) => {
          updateActiveCharacter(control, (char) => {
            char.sheetEdits = char.sheetEdits || {};
            char.sheetEdits.scores = {...(char.sheetEdits.scores || {}), ...scores};
          });
        }
      });
      break;
    }
    case "edit-details": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openDetailsEditor({
        character: active.character,
        onSave: (details) => {
          updateActiveCharacter(control, (char) => {
            char.sheetEdits = char.sheetEdits || {};
            char.name = details.name;
            char.sheetEdits.name = details.name;
            if (details.characterClass) { char.characterClass = details.characterClass; char.sheetEdits.characterClass = details.characterClass; }
            if (details.species) {
              const species = characterSpeciesSnapshot(details.species,char.homebrewSpecies);
              char.species = details.species;
              char.sheetEdits.species = details.species;
              if (species) char.homebrewSpecies = species;
              else delete char.homebrewSpecies;
            }
            if (details.level != null && details.level !== active.character.level) char.sheetEdits.level = details.level;
            if (details.background) { char.background = details.background; char.sheetEdits.background = details.background; }
            if (details.alignment) { char.alignment = details.alignment; char.sheetEdits.alignment = details.alignment; }
            if (details.player) { char.player = details.player; char.sheetEdits.player = details.player; }
            if (details.xp != null) { char.xp = details.xp; char.sheetEdits.xp = details.xp; }
          });
        }
      });
      break;
    }
    case "edit-skills": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openSkillsEditor({
        character: active.character,
        skills: sheetSkills,
        onSave: (training) => {
          updateActiveCharacter(control, (char) => {
            char.sheetEdits = char.sheetEdits || {};
            char.sheetEdits.training = {...(char.sheetEdits.training || {}), ...training};
          });
        }
      });
      break;
    }
    case "toggle-prepared":
    case "delete-spell":
    case "edit-spell": {
      const active = getActiveCharacterView(control);
      const idx = Number.parseInt(index ?? id, 10);
      const spell = active?.character.spells[idx];
      if (!spell || spell.castUsage?.itemOnly) break;
      const saveSpell = changes => updateActiveCharacter(control, char => {
        if (char.id !== active.character.id) throw new Error("Reopen the spell on its character sheet to edit it.");
        if (active.raw) updateCharacterSpell(char, spell, changes);
        else if (changes === null) char.spells.splice(idx, 1);
        else char.spells[idx] = {...spell, ...changes};
      });
      if (action === "edit-spell") openSpellEditor({character: active.character, spellIndex: idx, onSave: saveSpell});
      else saveSpell(action === "delete-spell" ? null : {prepared: !spell.prepared});
      break;
    }
    case "add-spell": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      openSpellEditor({
        character: active.character,
        spellIndex: -1,
        onSave: spellData => updateActiveCharacter(control, char => addCharacterSpell(char, spellData))
      });
      break;
    }
    case "edit-slots": {
      const active = getActiveCharacterView(control);
      if (!active) break;
      // In a room, "remaining" is that room's count; only the maximum is a property of the character.
      const roomActorId = active.isGame ? active.character.gameActorId : null;
      openSlotsEditor({
        character: roomActorId ? {...active.character, sheetEdits: {...active.character.sheetEdits, slots: {}}} : active.character,
        onSave: (slots) => {
          if (roomActorId) {
            document.dispatchEvent(new CustomEvent("wayfarer:room-vitals", {detail: {actorId: roomActorId, slots}}));
            gameSheet.character = {...gameSheet.character, spellSlots: {...gameSheet.character.spellSlots, ...slots}};
          }
          updateActiveCharacter(control, (char) => {
            char.sheetEdits = char.sheetEdits || {};
            const kept = roomActorId
              ? Object.fromEntries(Object.entries(slots).map(([rank, {maximum}]) => [rank,
                {current: Math.min(char.spellSlots?.[rank]?.current ?? maximum, maximum), maximum}]))
              : slots;
            char.sheetEdits.slots = {...(char.sheetEdits.slots || {}), ...kept};
            char.spellSlots = {...(char.spellSlots || {}), ...kept};
          });
        }
      });
      break;
    }
    case "build-character": builderOpen=true;if(currentRoute().page!=="characters")location.hash="#characters";else render();break;
    case "desk-archive": document.querySelector("#desk-archive-file")?.click(); break;
    case "upload": importDialog(); break;
    case "pick": document.querySelector("#workbooks").click(); break;
    case "pick-token": if (!changingToken) control.closest(".character-sheet").querySelector("#character-token-file").click(); break;
    case "customize-pixel-sprite": {
      const active=getActiveCharacterView(control);
      if(active)openPixelSpritePicker(active.character,active.isGame?active.view:null);
      break;
    }
    case "draw-pixel-token": {
      const active=getActiveCharacterView(control);
      if(!active)break;
      gameSheet=null;
      openPixelTokenEditor(active.character,active.isGame?active.view:null);
      break;
    }
    case "edit-token": {
      if (changingToken) break;
      const view = dialog.contains(control) ? gameSheet : currentRoute();
      const character = view?.character;
      if (!character?.tokenImage) break;
      try {
        const blob = await localTokenBlob(character.tokenImage);
        await openTokenMaker({
          imageBlob: blob,
          characterName: character.name,
          onSave: async (savedId) => {
            await applyCharacterToken(control, character, savedId);
          }
        });
      } catch (error) {
        const sheet = control.closest(".character-sheet");
        const output = sheet?.querySelector(".sheet-token-status");
        if (output) output.textContent = error.message;
      }
      break;
    }
    case "clear-token": changeCharacterToken(control); break;
    case "samples": if (localSamples.length) fetchLocalSamples(); break;
    case "crumb": {
      const target = id === "overview" || id === "characters" || id === "play" || id === "library" || id === "profile" || id === "spell-library" || id === "homebrew"
        ? "#" + id
        : id?.startsWith("characters/") ? "#" + id : null;
      if (target) location.hash = target;
      break;
    }
    case "close": dialog.close(); break;
    case "kind": {
      catalogKind = id;
      render();
      document.querySelector('[data-action="kind"][aria-pressed="true"]').focus();
      break;
    }
    case "source": sourceDialog(); break;
    case "adventure": adventureDialog(byId(id)); break;
    case "spell": spellDialog(id); break;
    case "game-sheet-section": if (gameSheet) showGameSheet(gameSheet.character,id); break;
    case "game-sheet-back": if (gameSheet) showGameSheet(gameSheet.character,gameSheet.section); break;
    case "select": {
      if(!byId(id))break;
      dialog.close();
      location.hash = "#play/new/" + encodeURIComponent(id);
      break;
    }
    case "clear": {
      state.active = null;
      const saved = save();
      dialog.close();
      render();
      notice("Active adventure cleared." + (saved ? "" : " Browser storage is unavailable."));
      break;
    }
    case "confirm-remove": {
      const character = state.characters.find((entry) => entry.id === id);
      if (!character) break;
      openDialog("Remove " + character.name + "?", "You can import this workbook again at any time.", '<div class="dialog-footer">' +
        button("Keep character", "close", "", "outline") + button("Remove character", "remove", "", "danger-fill", id) + '</div>', "users");
      break;
    }
    case "remove": {
      const viewing = currentRoute().character?.id === id;
      state.characters = state.characters.filter((entry) => entry.id !== id);
      if (state.preferredCharacter === id) state.preferredCharacter = null;
      arrangeCharacters();
      if (!preferredCharacterId()) state.preferredCharacter = state.characters[0]?.id ?? null;
      const saved = save();
      dialog.close();
      if (viewing) location.hash = "characters";
      else render();
      notice("Character removed." + (saved ? "" : " Browser storage is unavailable."));
      break;
    }
    case "prefer-character": {
      const character = state.characters.find((entry) => entry.id === id);
      if (!character) break;
      const saved = setPreferredCharacter(id);
      render();
      notice((saved ? character.name + " is your default character." : "Could not save default character.") + (saved ? " New rooms and token selection will prefer them." : ""));
      break;
    }
  }
});

document.addEventListener("input", (event) => {
  if (event.target.classList.contains("feature-choice-search")) {
    const query = event.target.value.toLowerCase().trim();
    for (const option of event.target.closest(".feature-choice").querySelectorAll(".feature-choice-option")) {
      option.hidden = !option.dataset.choiceName.includes(query);
    }
    for (const option of event.target.closest(".feature-choice").querySelectorAll("option")) {
      option.hidden = !option.textContent.toLowerCase().includes(query);
    }
    return;
  }
  if (event.target.id === "catalog-search") {
    search = event.target.value;
    renderResults();
  }
  if (event.target.id === "sheet-search") {
    const {character, section} = gameSheet ?? currentRoute();
    if (character) fillSheetResults(character, section);
  }
});

document.addEventListener("change", (event) => {
  switch (event.target.id) {
    case "character-rules-edition": {
      const character = state.characters.find(({id}) => id === currentRoute().character?.id);
      if (!character) break;
      if (event.target.value) character.rulesEditionOverride = event.target.value;
      else delete character.rulesEditionOverride;
      touchCharacter(character);
      arrangeCharacters();
      const saved = save();
      render();
      app.querySelector("#character-rules-edition")?.focus({preventScroll:true});
      if (!saved) notice("Rules updated for this visit. Browser storage is unavailable.");
      break;
    }
    case "workbooks": importFiles(event.target.files); event.target.value = ""; break;
    case "character-token-file": {
      const file = event.target.files[0];
      if (file) changeCharacterToken(event.target,file);
      event.target.value = "";
      break;
    }
    case "level-filter": startLevel = event.target.value; renderResults(); break;
    case "catalog-sort": sort = event.target.value; renderResults(); break;
    case "prepared-only": {
      const {character, section} = gameSheet ?? currentRoute();
      if (character) fillSheetResults(character, section);
      break;
    }
  }
});

for (const eventName of ["dragenter", "dragover", "dragleave", "drop"]) {
  document.addEventListener(eventName, (event) => {
    const zone = event.target.closest("[data-drop]");
    if (!zone || (eventName !== "drop" && !event.dataTransfer?.types.includes("Files"))) return;
    event.preventDefault();
    if (eventName === "dragleave" && zone.contains(event.relatedTarget)) return;
    zone.classList.toggle("drag-over", eventName === "dragenter" || eventName === "dragover");
    if (eventName === "drop") importFiles(event.dataTransfer.files);
  });
}
document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  document.querySelector("#main").focus();
});
dialog.addEventListener("close", () => {
  gameSheet = null;
  if (dialogReturnFocus?.isConnected) dialogReturnFocus.focus({preventScroll:true});
});
window.addEventListener("hashchange", (event) => {
  // Legacy room-create deep link for the tavern → dedicated hub entry.
  if (/^#play\/new\/YPHub\b/i.test(location.hash)) {
    location.replace("#hub");
    return;
  }
  // oldURL can be missing/invalid in some embeds — never let that skip desk render (Rooms would
  // update the hash while the game shell stayed on screen until refresh).
  let previousHash = "";
  try { previousHash = event.oldURL ? new URL(event.oldURL).hash : ""; } catch { /* ignore */ }
  const previous = currentRoute(previousHash);
  const next = currentRoute();
  render();
  const sameSheet = next.character && next.character.id === previous.character?.id;
  const focus = sameSheet ? document.querySelector(".sheet-tab[aria-current]") : document.querySelector("#main");
  if (!sameSheet) window.scrollTo({top:0, behavior:"instant"});
  focus?.focus({preventScroll:!sameSheet});
});

if (/^#play\/new\/YPHub\b/i.test(location.hash)) location.replace("#hub");
else render();
const requests = [fetch("catalog.json").then((response) => {
  if (!response.ok) throw new Error("Catalog unavailable");
  return response.json();
}), Promise.allSettled([loadRules(),loadCharacterRules()])];
if (local) {
  requests.push(fetch("local-sheets").then((response) => response.ok ? response.json() : []));
  requests.push(fetch("local-archive", {method:"HEAD"}).then((response) => response.ok ? response.headers.get("X-Archive-Name") : ""));
}
restoreArchive();
document.addEventListener("wayfarer:archive", () => {
  if (["overview", "library", "spell-library"].includes(currentRoute().page) && !dialog.open && !builderOpen) render();
});
document.addEventListener("change", async (event) => {
  const input = event.target.closest?.("#desk-archive-file");
  if (!input?.files?.[0]) return;
  const file = input.files[0];
  input.value = "";
  try {
    const result = await attachArchive(file, file.name);
    notice(result.saved
      ? "5etools archive saved in this browser. Spell tips and adventure maps can use it."
      : "Archive loaded for this session. Browser storage is unavailable.");
    render();
  } catch (error) {
    notice(error instanceof Error ? error.message : "Could not read that ZIP.");
  }
});
Promise.allSettled(requests).then(([index, , samples, archive]) => {
  if (index.status === "fulfilled") {
    catalog = index.value;
    catalogStatus = "ready";
  } else {
    catalogStatus = "failed";
  }
  if (samples?.status === "fulfilled" && Array.isArray(samples.value)) localSamples = samples.value;
  if (archive?.status === "fulfilled" && archive.value) localArchive = archive.value;
  // Background catalog loading must not replace an editor the user has already opened.
  if (currentRoute().page === "spell-library" && document.querySelector(".spell-rule-desk")) return;
  if (currentRoute().page === "homebrew" && document.querySelector(".homebrew-desk")) return;
  const searchHasFocus = document.activeElement?.id === "catalog-search";
  render();
  if (searchHasFocus) document.querySelector("#catalog-search")?.focus();
});

registerSuggestions('#catalog-search',{options:()=>catalog[catalogKind].filter(entry=>!Number(startLevel)||catalogKind!=='adventures'||entry.level?.start<=Number(startLevel)&&Number(startLevel)<=(entry.level.end??20)).map(entry=>({label:entry.name,search:[entry.id,entry.author,entry.source].filter(Boolean).join(' '),detail:[entry.source??entry.id,entry.level?'Levels '+entry.level.start+'–'+(entry.level.end??20):'',entry.storyline].filter(Boolean).join(' · ')}))});
registerSuggestions('#sheet-search',{options:()=>{const route=gameSheet??currentRoute(),character=route.character;if(!character)return [];const inventory=route.section==='inventory',prepared=document.querySelector('#prepared-only')?.checked;return (inventory?character.items:character.spells).filter(record=>inventory||!prepared||record.prepared).map(record=>({label:record.name.split(' (')[0],search:record.name,detail:inventory?'Inventory · '+(record.quantity??1)+' owned':(record.level?'Level '+record.level:'Cantrip')+(record.source?' · '+record.source:'')}));}});

document.addEventListener('wayfarer:cloud-workspace',event=>{state={characters:[],active:null,preferredCharacter:null,...event.detail};arrangeCharacters();if(currentRoute().page==='game'){syncAccountCharacters(orderedCharacters());return;}if(!dialog.open&&!builderOpen&&!document.querySelector('.homebrew-desk')&&!document.activeElement?.matches('input,textarea,select'))render();});
document.addEventListener('wayfarer:prefer-character',event=>{
  const id = event.detail?.id;
  if (!id || !state.characters.some((entry) => entry.id === id) || state.preferredCharacter === id) return;
  setPreferredCharacter(id);
});
document.addEventListener('wayfarer:pending-characters',event=>{
  const characters=event.detail?.characters??[];
  if(!characters.length)return;
  state={...state,characters:readDeskCharacters()};
  arrangeCharacters();
  const focus=characters[0];
  if(focus?.id)location.hash=sheetPath(focus);
  notice(focus?.name ? focus.name+' added to your party.' : 'Test character added.');
  render();
});
function readDeskCharacters(){
  try{return JSON.parse(localStorage.getItem(storageKey))?.characters??state.characters;}catch{return state.characters;}
}
document.addEventListener('wayfarer:account-status',()=>{
 const account=accountState();
 if(account.ready&&account.closedBeta&&!account.user){render();return;}
 const gate=document.querySelector('#beta-gate-mount');
 if(gate){render();return;}
 const host=document.querySelector('#account-profile-mount');if(host)mountAccountProfile(host);for(const badge of document.querySelectorAll('.account-badge')){
 const markup=accountBadge();
 if(badge.outerHTML===markup)continue;
 const focused=document.activeElement===badge,parent=badge.parentElement;
 badge.outerHTML=markup;
 if(focused)parent.querySelector('.account-badge')?.focus({preventScroll:true});
}});
void startAccounts().then(()=>{if(!document.querySelector('.homebrew-desk'))render();});
