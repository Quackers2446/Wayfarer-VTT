import {cleanPixelArt} from './pixel-art-schema.mjs';
import {HEROES} from './hero-sprites.mjs';

export const PIXEL_SPRITES = Object.freeze({
  pebbly: "Pebbly",
  meelit: "Meelit",
  azuros: "Azuros",
  holo: "Holo",
  kaira: "Kaira",
  holifer: "Holifer",
  akoya: "Akoya",
  ...Object.fromEntries(HEROES.map(({base,label})=>[base,label])),
});

// The two ramps map from the darkest color to the brightest. Outlines stay intact.
export const STOCK_PIXEL_SPRITES = Object.freeze({
  knight_m: {name:"Knight", main:["417089","72d6ce"], accent:["da4e38","ee8e2e"]},
  knight_f: {name:"Plumed knight", main:["417089","72d6ce"], accent:["dc4a7b","f78697"]},
  elf_m: {name:"Elf scout", main:["314152","3d734f","4ba747"], accent:["ee8e2e","facb3e"]},
  elf_f: {name:"Elf adventurer", main:["3d734f","4ba747"], accent:["ee8e2e","facb3e"]},
  dwarf_m: {name:"Bearded dwarf", main:["da4e38","e46e33"], accent:["775c55","7b8994"]},
  dwarf_f: {name:"Dwarf adventurer", main:["ee8e2e","facb3e"], accent:["9f294e","dc4a7b"]},
  wizzard_m: {name:"Wizard", main:["5956bd","5698cc"], accent:["d3bfa9","fdf7ed"]},
  wizzard_f: {name:"Witch", main:["5956bd","5698cc"], accent:["d3bfa9","fdf7ed"]},
  lizard_m: {name:"Dragonkin warrior", main:["314152","3d734f","4ba747"], accent:["483b3a","775c55"]},
  lizard_f: {name:"Dragonkin scout", main:["314152","417089","49a790"], accent:["62232f","9f294e","da4e38"]},
  orc_warrior: {name:"Orc warrior", main:["314152","3d734f"], accent:["62232f","8f4029"]},
  orc_shaman: {name:"Orc shaman", main:["314152","3d734f"], accent:["62232f","8f4029","d44e52"]},
});

export const PIXEL_COLOR_PRESETS = Object.freeze({
  Forest: {main:"#51956a",accent:"#e6bf70"},
  Ember: {main:"#c95844",accent:"#f2ae59"},
  Tide: {main:"#4d9bc3",accent:"#a6e4dd"},
  Dusk: {main:"#926fc2",accent:"#e0a7c6"},
  Steel: {main:"#8f9fb3",accent:"#dbad59"},
});

const CLASS_SPRITES={fighter:'knight_m',barbarian:'lizard_m',paladin:'knight_f',cleric:'dwarf_m',rogue:'elf_f',ranger:'elf_m',bard:'elf_m',
  wizard:'wizzard_m',sorcerer:'wizzard_f',warlock:'wizzard_f',druid:'lizard_f',monk:'dwarf_f',artificer:'dwarf_f'};

export const validPixelSprite = value => value === "auto" || value === "class" || value === "custom" || value === "portrait" ||
  Object.hasOwn(PIXEL_SPRITES,value) || Object.hasOwn(STOCK_PIXEL_SPRITES,value);

export const pixelSpriteLabel = sprite => sprite === "custom" ? "My drawing" : sprite === "portrait" ? "Raised token" : Object.hasOwn(STOCK_PIXEL_SPRITES,sprite) ? STOCK_PIXEL_SPRITES[sprite].name :
  Object.hasOwn(PIXEL_SPRITES,sprite) ? PIXEL_SPRITES[sprite] : "";

export function classPixelSprite(actor) {
  const called=actor.classHint??Object.keys(actor.classRules?.levels??{})[0]??actor.characterClass??"";
  const key=String(called).trim().split(/[ /]/)[0].toLowerCase();
  return Object.hasOwn(CLASS_SPRITES,key)?CLASS_SPRITES[key]:"knight_f";
}

export function cleanPixelPalette(value) {
  const color = hex => typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : undefined;
  const main=color(value?.main),accent=color(value?.accent);
  return main || accent ? {...(main&&{main}),...(accent&&{accent})} : undefined;
}

export function stockPixelPalette(sprite,value) {
  if (!Object.hasOwn(STOCK_PIXEL_SPRITES,sprite)) return;
  const palette=cleanPixelPalette(value);
  if (!palette) return;
  const stock=STOCK_PIXEL_SPRITES[sprite];
  const swap={};
  for(const channel of ["main","accent"]){
    const chosen=palette[channel];
    if(!chosen||chosen==="#"+stock[channel].at(-1))continue;
    const rgb=chosen.slice(1).match(/../g).map(part=>parseInt(part,16));
    stock[channel].forEach((color,index,colors)=>{
      const shade=1-(colors.length-index-1)*.22;
      swap[color]=rgb.map(part=>Math.round(part*shade).toString(16).padStart(2,"0")).join("");
    });
  }
  return Object.keys(swap).length?{swap}:undefined;
}

export function partyPixelSprite(actor) {
  // A hatched pet is summoned into a fight, but it still looks the way its owner drew it.
  if (actor.side !== "party" || actor.summoner && !(actor.petKind && actor.pixelArt) || actor.wildShape) return;
  if (actor.pixelSprite === "class") return;
  if (actor.pixelSprite === "custom" && cleanPixelArt(actor.pixelArt)) return "custom";
  if (Object.hasOwn(PIXEL_SPRITES,actor.pixelSprite) || Object.hasOwn(STOCK_PIXEL_SPRITES,actor.pixelSprite)) return actor.pixelSprite;
  return String(actor.name ?? "").toLowerCase().match(/\b(pebbly|meelit|azuros|holo|kaira|holifer|akoya)\b/)?.[1];
}

/** The DM's own creatures wear their sprite on either side of a fight, when called by exactly their name. */
export const beastSprite = actor => String(actor?.name ?? "").toLowerCase().match(/^(kaira|holifer|akoya)(?: \d+)?$/)?.[1];

export const needsPixelSprite = actor => (!actor.pixelSprite || actor.pixelSprite === "auto") && !partyPixelSprite(actor);

/** A hero stands as their picture on a raised token unless a custom look has been chosen for them. */
export const raisedPortrait = actor => actor.pixelSprite === "portrait" || needsPixelSprite(actor);
