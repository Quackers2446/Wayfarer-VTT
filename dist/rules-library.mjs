import {escape} from "./format.mjs";
import {vendorScript} from "./vendor-scripts.mjs";

const archiveKey = "wayfarer-data-v1";
let archive = null;
let archiveSource = "";
let rules = {spells: [], weapons: []};
let rulesRequest;
let catalogIndex = new Map();
let spellOptions = [];
let weaponOptions = [];
let archiveRestore;
let archiveRevision = 0;
const opened = new Map();
/** Synced cache of archive-backed spell records (includes non-SRD entries from the user's ZIP). */
const spellEntryCache = new Map();
const spellPrimeInflight = new Map();

export const archiveName = () => archiveSource;
export const hasArchive = () => archive !== null;

export function ruleKey(name) {
  return String(name ?? "").normalize("NFKD").toLowerCase().replace(/[’‘']/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
}

function findByPrefix(records, label) {
  const query = ruleKey(label);
  return records.find(({key}) => query === key) ?? records.find(({key}) => query.startsWith(key + " "));
}

export function loadRules() {
  if (!rulesRequest) rulesRequest = fetch("rules.json").then((response) => {
    if (!response.ok) throw new Error("Rules index unavailable.");
    return response.json();
  }).then((data) => {
    rules = data;
    catalogIndex = new Map(rules.spells.map((spell) => [spellKey(spell), spell]));
    spellOptions = rules.spells.flatMap((spell) => {
      const names = [spell.name, ...(Array.isArray(spell.alias) ? spell.alias : []), spell.srdName].filter(Boolean);
      return names.map((name) => ({spell, key:ruleKey(name)}));
    }).sort((a, b) => b.key.length - a.key.length ||
      Number(b.spell.edition === "2014") - Number(a.spell.edition === "2014") ||
      Number(["PHB","XPHB"].includes(b.spell.source)) - Number(["PHB","XPHB"].includes(a.spell.source)));
    weaponOptions = rules.weapons.map((weapon) => ({key:ruleKey(weapon.name), weapon})).sort((a, b) => b.key.length - a.key.length);
    return data;
  });
  return rulesRequest;
}

export function matchSpell(label) {
  return findByPrefix(spellOptions, ruleKey(label)==='resistence' ? 'resistance' : label)?.spell;
}

export function matchWeapon(label) {
  if (ruleKey(label)==='quaterstaff') label='quarterstaff';
  const exact=findByPrefix(weaponOptions,label)?.weapon;if(exact)return exact;
  // Imported magic weapons often keep their ordinary weapon type in the name.
  const words=' '+ruleKey(String(label??'').split('(')[0])+' ';
  return weaponOptions.find(({key})=>words.includes(' '+key+' ')||words.includes(' '+key+'s '))?.weapon;
}

export function spellByKey(key) {
  return catalogIndex.get(key);
}

export function spellKey(spell) {
  return spell.source.toLowerCase() + "|" + ruleKey(spell.name);
}

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(archiveKey, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function savedArchive(value) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("files", value ? "readwrite" : "readonly");
    const files = tx.objectStore("files");
    const request = value ? files.put(value, "archive") : files.get("archive");
    tx.oncomplete = () => {db.close(); resolve(request.result);};
    tx.onerror = tx.onabort = () => {db.close(); reject(tx.error);};
  });
}

async function parseArchive(blob) {
  const reader = await vendorScript("jszip.min.js", "JSZip");
  const zip = await reader.loadAsync(await blob.arrayBuffer());
  const name = Object.keys(zip.files).find((path) => /(^|\/)data\/adventures\.json$/i.test(path));
  if (!name) throw new Error("Choose a 5etools ZIP that contains data/adventures.json.");
  return {zip, prefix:name.slice(0, -"adventures.json".length)};
}

function setArchive(parsed, name) {
  archive = parsed;
  archiveSource = name;
  opened.clear();
  spellEntryCache.clear();
  spellPrimeInflight.clear();
  document.dispatchEvent(new CustomEvent("wayfarer:archive"));
}

/** Synchronous lookup of a spell enriched from the attached 5etools ZIP, if already primed. */
export function cachedSpell(referenceOrSpell) {
  if (!referenceOrSpell) return null;
  if (typeof referenceOrSpell === "string") return spellEntryCache.get(referenceOrSpell) ?? null;
  const key = spellKey(referenceOrSpell);
  return spellEntryCache.get(key) ?? null;
}

let spellEntriesTimer = 0;
function notifySpellEntries() {
  if (typeof document === "undefined") return;
  clearTimeout(spellEntriesTimer);
  spellEntriesTimer = setTimeout(() => {
    document.dispatchEvent(new CustomEvent("wayfarer:spell-entries"));
  }, 80);
}

function publishSpellEntry(key, spell, hadEntries) {
  spellEntryCache.set(key, spell);
  if (!hadEntries && spell?.entries?.length) notifySpellEntries();
  return spell;
}

/** Prefetch full spell text from the attached archive into the sync cache. */
export function primeSpell(spellOrReference) {
  if (!archive || !spellOrReference) return Promise.resolve(null);
  const base = typeof spellOrReference === "string" ? spellByKey(spellOrReference) : spellOrReference;
  if (!base?.name || !base?.source) return Promise.resolve(null);
  const key = spellKey(base);
  if (spellEntryCache.has(key) && spellEntryCache.get(key)?.entries?.length) return Promise.resolve(spellEntryCache.get(key));
  if (spellPrimeInflight.has(key)) return spellPrimeInflight.get(key);
  const hadEntries = Boolean(base.entries?.length || spellEntryCache.get(key)?.entries?.length);
  const request = fullSpell(base).then((spell) => publishSpellEntry(key, spell, hadEntries)).finally(() => spellPrimeInflight.delete(key));
  spellPrimeInflight.set(key, request);
  return request;
}

export function primeSpells(spells) {
  const list = (spells ?? []).filter(Boolean);
  if (!archive || !list.length) return Promise.resolve([]);
  return Promise.all(list.map((spell) => primeSpell(spell)));
}

export function restoreArchive() {
  if (!archiveRestore) {
    const initialRevision = archiveRevision;
    archiveRestore = savedArchive().then(async (file) => {
      if (!file || initialRevision !== archiveRevision) return;
      const parsed = await parseArchive(file.blob);
      if (initialRevision === archiveRevision) setArchive(parsed, file.name);
    }).catch(() => {});
  }
  return archiveRestore;
}

export async function attachArchive(blob, name) {
  const revision = ++archiveRevision;
  const parsed = await parseArchive(blob);
  if (revision !== archiveRevision) return {saved:false};
  setArchive(parsed, name);
  const saved = await savedArchive({blob, name}).then(() => true, () => false);
  return {saved};
}

export function readArchive(path) {
  if (!archive) return Promise.resolve(null);
  if (!opened.has(path)) {
    const file = archive.zip.file(archive.prefix + path);
    opened.set(path, file ? file.async("string").then(JSON.parse) : Promise.resolve(null));
  }
  return opened.get(path);
}

export function mapImage(path) {
  if (!archive || !path) return Promise.resolve(null);
  const file = archive.zip.file(archive.prefix.slice(0,-"data/".length) + "img/" + path);
  return file?.async("blob") ?? Promise.resolve(null);
}

export async function hostedMapImage(path, signal) {
  const parts = typeof path === "string" ? path.split("/") : [];
  if (!parts.length || parts.some((part) => !part || part === "." || part === ".." || part.includes("\\"))) return null;
  const encodedPath = parts.map(encodeURIComponent).join("/");
  const providers = [
    "https://cdn.5e.tools/2024/img/",
    "https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/",
  ];
  for (const root of providers) {
    if (signal.aborted) break;
    try {
      const response = await fetch(root + encodedPath, {signal, credentials:"omit", referrerPolicy:"no-referrer"});
      if (response.ok && response.headers.get("Content-Type")?.startsWith("image/")) return await response.blob();
      await response.body?.cancel();
    } catch {
      // Try the next image host if a network request fails.
    }
  }
  return null;
}

async function sourcedRecord(kind, recordType, source, name, indexFile = "index.json") {
  const index = await readArchive(kind + "/" + indexFile);
  const code = Object.keys(index ?? {}).find((entry) => entry.toLowerCase() === source.toLowerCase());
  if (!code) return null;
  const content = await readArchive(kind + "/" + index[code]);
  return content?.[recordType]?.find((entry) => ruleKey(entry.name) === ruleKey(name)) ?? null;
}

export async function fullSpell(spell) {
  if (!spell) return spell;
  const key = spellKey(spell);
  if (!archive) {
    if (spell.entries?.length) spellEntryCache.set(key, spell);
    return spell;
  }
  const cached = spellEntryCache.get(key);
  if (cached?.entries?.length) return cached;
  const entry = await sourcedRecord("spells", "spell", spell.source, spell.name);
  const merged = entry ? {...spell, ...entry} : spell;
  spellEntryCache.set(key, merged);
  return merged;
}

export async function monsterLegendaryGroup(reference) {
  const file = await readArchive("bestiary/legendarygroups.json");
  return file?.legendaryGroup?.find(entry => ruleKey(entry.name) === ruleKey(reference.name) && entry.source === reference.source) ?? null;
}

export async function monsterRecord(name, source = "MM") {
  return sourcedRecord("bestiary", "monster", source, name);
}

export function bestiaryTokenPath({name,source}) {
  const ascii = name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/Æ/g,"AE").replace(/æ/g,"ae").replace(/"/g,"");
  return "bestiary/tokens/"+source+"/"+ascii+".webp";
}

export function monsterFluff(name, source) {
  return sourcedRecord("bestiary","monsterFluff",source,name,"fluff-index.json");
}

export function markedText(value) {
  let current = String(value ?? "");
  let previous;
  do {
    previous = current;
    current = current.replace(/\{@(\w+)\s+([^{}]+)\}/g, (_, tag, body) => {
      const [primary, secondary, printed] = body.split("|");
      if (tag === "dc") return "DC " + primary;
      if (tag === "hit") return (primary.startsWith("-") ? "" : "+") + primary;
      if (tag === "atk" || tag === "atkr" || tag === "h") return "";
      if (tag === "recharge") return "Recharge " + primary;
      if (tag === "damage" || tag === "dice" || tag === "scaledice" || tag === "scaledamage") return primary;
      return printed || (["quickref","area","skill","variantrule"].includes(tag) ? primary : primary || secondary);
    });
  } while (previous !== current);
  return escape(current).replace(/\s+([.,;])/g, "$1");
}

const abilityWords = {str:"Strength", dex:"Dexterity", con:"Constitution", int:"Intelligence", wis:"Wisdom", cha:"Charisma"};
function tableCell(cell) {
  if (typeof cell !== "object" || !cell) return markedText(cell);
  if (cell.roll) return markedText(cell.roll.exact ?? cell.roll.min + "\u2013" + cell.roll.max);
  return formatEntries(cell.entry ?? cell.entries);
}

export function formatEntries(entries) {
  if (typeof entries === "string" || typeof entries === "number") return "<p>" + markedText(entries) + "</p>";
  if (Array.isArray(entries)) return entries.map(formatEntries).join("");
  if (!entries || typeof entries !== "object") return "";
  if (entries.type === "abilityDc" || entries.type === "abilityAttackMod") {
    const ability = (entries.attributes ?? []).map((key) => abilityWords[key] ?? key).join(" or ");
    return "<p><strong>" + markedText(entries.name) + (entries.type === "abilityDc" ? " save DC</strong> = 8 + " : " attack modifier</strong> = ") +
      "your proficiency bonus + your " + escape(ability) + " modifier</p>";
  }
  if (entries.type === "quote") return "<blockquote>" + formatEntries(entries.entries) +
    (entries.by ? "<p>\u2014 " + markedText(entries.by) + "</p>" : "") + "</blockquote>";
  if (entries.type === "refFeat") return "<p>Feat: " + markedText(String(entries.feat).split("|")[0]) + "</p>";
  if (entries.type === "statblock") return "<p><em>Stat block: " + markedText(entries.name) + "</em></p>";
  const title = entries.name ? "<h3>" + markedText(entries.name) + "</h3>" : "";
  if (entries.type === "list") return title + "<ul>" + (entries.items ?? []).map((item) =>
    "<li>" + formatEntries(item) + "</li>").join("") + "</ul>";
  if (entries.type === "table" && entries.rows) {
    return title + '<div class="table-frame"><table>' + (entries.caption ? "<caption>" + markedText(entries.caption) + "</caption>" : "") + '<thead><tr>' +
      (entries.colLabels ?? []).map((cell) => "<th>" + markedText(cell) + "</th>").join("") +
      "</tr></thead><tbody>" + entries.rows.map((row) => "<tr>" +
      (Array.isArray(row) ? row : row.row ?? []).map((cell) => "<td>" + tableCell(cell) + "</td>").join("") +
      "</tr>").join("") + "</tbody></table></div>";
  }
  return title + formatEntries(entries.entry ?? entries.entries ?? entries.items);
}

export function spellFacts(spell) {
  const schools = {A:"Abjuration", C:"Conjuration", D:"Divination", E:"Enchantment", V:"Evocation",
    I:"Illusion", N:"Necromancy", T:"Transmutation"};
  const ranges = spell.range?.distance;
  const range = ranges?.amount ? ranges.amount + " " + ranges.type : ranges?.type ?? spell.range?.type;
  return [
    ["Level", spell.level === 0 ? "Cantrip" : String(spell.level)],
    ["School", schools[spell.school]],
    ["Casting time", spell.time?.map(({number, unit, condition}) =>
      [number, unit, condition ? "(" + condition + ")" : ""].filter(Boolean).join(" ")).join(" or ")],
    ["Range", range ? range.charAt(0).toUpperCase() + range.slice(1) : ""],
    ["Components", ["v","s","m"].filter((key) => spell.components?.[key]).map((key) => key.toUpperCase()).join(", ")],
    ["Duration", spell.duration?.map(({type,duration,concentration}) => {
      if (type === "instant") return "Instantaneous";
      if (!duration) return type === "permanent" ? "Until dispelled" : type;
      const amount = duration.amount + " " + duration.type + (duration.amount === 1 ? "" : "s");
      return concentration ? "Concentration, up to " + amount : amount;
    }).join(" or ")],
  ].filter(([,value]) => value);
}
