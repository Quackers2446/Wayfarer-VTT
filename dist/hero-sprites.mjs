// Heroes of the classic races and classes, dressed from Dungeon Crawl's paper-doll layers (CC0) and packed in assets/pixel/heroes.png.
// Each has two rows of four frames: standing (a slow breath), then running (a hop with a lean). The order here is the sheet's order.
export const HEROES=Object.freeze([
  ['human_fighter','Human Fighter'],
  ['human_paladin','Human Paladin'],
  ['human_bard','Human Bard'],
  ['human_monk','Human Monk'],
  ['elf_wizard','Elf Wizard'],
  ['elf_ranger','Elf Ranger'],
  ['elf_rogue','Elf Rogue'],
  ['dwarf_fighter','Dwarf Fighter'],
  ['dwarf_cleric','Dwarf Cleric'],
  ['human_barbarian','Human Barbarian'],
  ['dwarf_barbarian','Dwarf Barbarian'],
  ['halfling_rogue','Halfling Rogue'],
  ['gnome_artificer','Gnome Artificer'],
  ['tiefling_warlock','Tiefling Warlock'],
  ['dragonborn_sorcerer','Dragonborn Sorcerer'],
  ['aarakocra_druid','Aarakocra Druid']
].map(([id,label])=>Object.freeze({base:'hero_'+id,label})));
export const HERO_COLUMNS=4,HERO_TILE=32;
export const isHeroSprite=base=>typeof base==='string'&&base.startsWith('hero_');
