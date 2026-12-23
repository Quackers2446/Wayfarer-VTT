import {dndPaths, upcastArrow} from "./assets/tw-dnd/paths.mjs";

const viewBox = "-8 -8 116 116";

function path(source) {
  return `<path d="${dndPaths[source]}"/>`;
}

function arrow(angle) {
  return `<path d="${upcastArrow}" transform="rotate(${angle} 50 50)"/>`;
}

const icons = {
  sword: path("weapon/sword"),
  bow: path("weapon/bow"),
  hand: path("target/touch"),
  fist: path("weapon/strike"),
  flame: path("damage/fire"),
  potion: path("entity/potion"),
  home: path("util/home"),
  users: path("game/party"),
  book: path("entity/book"),
  chat: path("util/bubble"),
  database: path("entity/archive"),
  minus: path("attribute/penalty"),
  plus: path("attribute/bonus"),
  chevron: arrow(90),
  down: arrow(180),
  upload: path("spell/upcast"),
  file: path("entity/scroll"),
  sheet: path("target/wall"),
  compass: path("game/explore"),
  clock: '<circle cx="50" cy="50" r="36" fill="none" stroke="currentColor" stroke-width="8"/><path d="M50 27v24l16 11" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/>',
  shield: path("attribute/ac"),
  shieldCheck: path("game/campaign"),
  heart: path("hp/full"),
  map: path("entity/map"),
  fit: path("attribute/range"),
  target: path("combat/target"),
  mountain: path("location/mountain"),
  jump: path("skill/acrobatics"),
  search: path("util/search"),
  close: path("util/cross"),
  check: path("util/tick"),
  link: path("target/line"),
  flag: path("entity/location"),
  footprints: path("movement/walking"),
  door: path("location/dungeon"),
  doorEnter: path("location/dungeon"),
  doorExit: path("location/portal"),
  award: path("util/star"),
  eye: path("attribute/vision"),
  sparkles: path("damage/radiant"),
  dice: path("dice/roll"),
  edit: path("util/build"),
  trash: '<path fill-rule="evenodd" d="M38 13h24l4 8h21v9H13v-9h21l4-8ZM20 37h60l-5 50H25l-5-50Zm19 9h-7l3 31h7l-3-31Zm14 0h-7v31h7V46Zm15 0h-7l-3 31h7l3-31Z"/>',
  mic: path("spell/vocal"),
  micOff: path("condition/silenced"),
  headphones: path("game/social"),
  deafOff: path("condition/deafened"),
  phoneOff: path("location/portal"),
};

function iconBody(name) {
  return Object.hasOwn(icons, name) ? icons[name] : icons.file;
}

export function icon(name, size = 19) {
  return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="${viewBox}" fill="currentColor">${iconBody(name)}</svg>`;
}

export function conditionIcon(name, size = 19) {
  const source = 'condition/' + (name === 'Asleep' ? 'sleep' : name.toLowerCase());
  if (!Object.hasOwn(dndPaths, source)) {
    return icon(({Hidden:'eye',Bless:'plus',Bane:'minus',Hasted:'footprints',Slowed:'mountain',
      Overextended:'sword','Lost Aim':'bow','Arcane Backlash':'sparkles','Off Balance':'jump'})[name] ?? 'sparkles', size);
  }
  return `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="${viewBox}" fill="currentColor">${path(source)}</svg>`;
}

/** CSS cursor using an action glyph (hotspot near top-left of the icon). */
export function iconCursor(name, { color = "#e8d48a", size = 28, hotspot = 4 } = {}) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${viewBox}" fill="${color}">${iconBody(name)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspot} ${hotspot}, crosshair`;
}
