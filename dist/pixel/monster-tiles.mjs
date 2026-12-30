// The 2.5D monster sprites, with a per-player portrait option.
export const TILE=32,COLUMNS=8;
/** The sprites on assets/pixel/crawl.png, in the order they are packed. */
export const SHEET=['deep_elf_fighter','deep_elf_knight','deep_elf_mage','deep_elf_priest','deep_dwarf','ghoul','wight','shadow',
  'vampire','skeletal_warrior','mummy_m','spider','wolf_spider','long_sword1','wandering_mushroom','great_orb_of_eyes','deep_troll','guardian_golem','worm',
  'goblin','hobgoblin','kobold','orc','orc_warrior','gnoll','ogre','ettin','lich','wolf','scorpion','ooze',
  'black_bear','polar_bear','giant_frog','anaconda','elephant','wyvern','hydra5','air_elemental','earth_elemental',
  'fire_elemental','water_elemental','iron_golem','ghost','shadow_wraith',
  'manticore','flesh_golem','harpy','hippogriff','hill_giant','stone_giant','cyclops',
  'red_dragon','shadow_dragon','hell_hound','salamander','lava_snake','crimson_imp','red_devil','azer','death_knight','gargoyle',
  'blue_dragon','green_dragon','white_dragon','gold_dragon','silver_dragon','bronze_dragon','copper_dragon','brass_dragon',
  'amethyst_dragon','crystal_dragon','emerald_dragon','sapphire_dragon','topaz_dragon','deep_dragon','moonstone_dragon',
  'gloom_dragon','bone_dragon','spectral_dragon','dragon_turtle','drake','pseudodragon','faerie_dragon',
  'basilisk','troll','minotaur','otyugh','gnoll_sergeant','orc_knight','warg','spectator','bugbear','owlbear','displacer_beast','gelatinous_cube'];
// Each creature in fantasymonsters.png has four idle cels above four movement cels.
export const ANIMATED_SHEET=['rat','bat','mimic','slime','gray_ooze','ochre_jelly','black_pudding'];
export const ANIMATED_COLUMNS=4;
export const animatedMonsterName=tile=>'fantasy_'+tile;
// delvemonsters.png uses the same row layout. Omitted frame counts mean four for that action.
export const DELVE_SHEET=[
  ['Swarm of Rats'],['Minotaur Skeleton'],['Flameskull'],
  ['Stirge',4,0],['Violet Fungus'],['Troglodyte',1],['Kuo-toa'],['Rust Monster',1],['Darkmantle',1,0],
  ['Kuo-toa Whip'],['Carrion Crawler',1],['Hook Horror',1],['Grell',4,0],['Chuul'],['Umber Hulk',1,0],
  ['Cultist',1,0],['Steam Mephit',1,0],['Smoke Mephit',1,0],['Magma Mephit',4,0],['Spined Devil',1,0],
  ['Bearded Devil',1,0],['Barbed Devil',1,0],['Galeb Duhr'],['Efreeti',1,0],
];
export const delveMonsterName=name=>'delve_'+name.toLowerCase().replaceAll(/[ -]/g,'_');
const DELVE_BY_NAME=new Map(DELVE_SHEET.map(([name])=>[name.toLowerCase(),delveMonsterName(name)]));
// Stat blocks by name. Only creatures the art honestly suits; the rest stay as tokens.
const BY_NAME={'drow':'deep_elf_fighter','drow elite warrior':'deep_elf_knight','drow mage':'deep_elf_mage','drow priestess of lolth':'deep_elf_priest',
  'duergar':'deep_dwarf','ghoul':'ghoul','ghast':'ghoul','wight':'wight','shadow':'shadow','vampire spawn':'vampire','mummy':'mummy_m',
  'giant spider':'spider','phase spider':'spider','giant wolf spider':'wolf_spider','flying sword':'long_sword1','myconid adult':'wandering_mushroom',
  'myconid sovereign':'wandering_mushroom','gibbering mouther':'great_orb_of_eyes',
  'quaggoth':'deep_troll','quaggoth spore servant':'deep_troll','animated armor':'guardian_golem','grick':'worm','grick alpha':'worm','hobgoblin':'hobgoblin',
  'kobold':'kobold','orc war chief':'orc_warrior','gnoll':'gnoll','ettin':'ettin','lich':'lich','wolf':'wolf','giant scorpion':'scorpion',
  'black bear':'black_bear','polar bear':'polar_bear','giant frog':'giant_frog','giant constrictor snake':'anaconda','elephant':'elephant',
  'wyvern':'wyvern','hydra':'hydra5','air elemental':'air_elemental','earth elemental':'earth_elemental','fire elemental':'fire_elemental',
  'water elemental':'water_elemental','iron golem':'iron_golem','ghost':'ghost','wraith':'shadow_wraith','specter':'shadow_wraith',
  'manticore':'manticore','flesh golem':'flesh_golem','harpy':'harpy','hippogriff':'hippogriff',
  'hill giant':'hill_giant','stone giant':'stone_giant','cyclops':'cyclops',
  'winged kobold':'kobold','magmin':'red_devil','fire snake':'lava_snake','salamander':'salamander','hell hound':'hell_hound',
  'azer':'azer','gargoyle':'gargoyle','helmed horror':'death_knight',
  'basilisk':'basilisk','troll':'troll','minotaur':'minotaur','otyugh':'otyugh','gnoll pack lord':'gnoll_sergeant','orog':'orc_knight',
  'worg':'warg','spectator':'spectator','bugbear':'bugbear','owlbear':'owlbear','displacer beast':'displacer_beast',
  'gelatinous cube':'gelatinous_cube','half-ogre (ogrillon)':'ogre','hobgoblin captain':'hobgoblin','goblin boss':'goblin'};
// A sprite a colour, whatever the age: the board already draws the older ones bigger.
// The black dragon's is packed as shadow_dragon; a true shadow dragon takes gloom_dragon.
const HUES={red:'red_dragon',black:'shadow_dragon',blue:'blue_dragon',green:'green_dragon',white:'white_dragon',
  gold:'gold_dragon',silver:'silver_dragon',bronze:'bronze_dragon',copper:'copper_dragon',brass:'brass_dragon',
  amethyst:'amethyst_dragon',crystal:'crystal_dragon',emerald:'emerald_dragon',sapphire:'sapphire_dragon',topaz:'topaz_dragon',
  deep:'deep_dragon',moonstone:'moonstone_dragon',chromatic:'red_dragon',metallic:'gold_dragon',gem:'amethyst_dragon'};
const HUE=Object.keys(HUES).join('|');
const TRUE_DRAGON=new RegExp('^(?:(?:young|adult|ancient) )?('+HUE+') (?:dragon(?: wyrmling)?|greatwyrm)$');
/** Kinds of dragon that are told by more than a colour, tried in order. */
const DRAGON_KINDS=[[/dracolich$|^(?:bone|skeletal) dragon$/,'bone_dragon'],[/shadow dragon(?: wyrmling)?$/,'gloom_dragon'],
  [/^(?:ghost|spectral) dragon$/,'spectral_dragon'],[/dragon turtle(?: wyrmling)?$/,'dragon_turtle'],[/^pseudodragon$/,'pseudodragon'],
  [/^(?:faerie|fairy) dragon\b/,'faerie_dragon'],[/(?:guard|ambush) drake$|^drake companion$/,'drake'],[/^draconic spirit$/,'crystal_dragon']];
const dragonTile=name=>DRAGON_KINDS.find(([pattern])=>pattern.test(name))?.[1]??HUES[TRUE_DRAGON.exec(name)?.[1]]??null;
const ANIMATED_BY_NAME={
  'rat':'rat','giant rat':'rat','bat':'bat','giant bat':'bat','mimic':'mimic','slime':'slime','green slime':'slime',
  'gray ooze':'gray_ooze','psychic gray ooze':'gray_ooze','ochre jelly':'ochre_jelly','black pudding':'black_pudding',
};
const TILESET_BY_NAME={goblin:'goblin',skeleton:'skelet',orc:'orc_warrior',ogre:'ogre',
  zombie:'zombie','ogre zombie':'big_zombie',imp:'imp','orc eye of gruumsh':'orc_shaman'};
export const spriteName=tile=>'crawl_'+tile;
// Creatures with a moving sprite of their own on tombmonsters.png (scripts/build-tomb-sprites.mjs).
export const TOMB_SHEET=['King of Feathers','Tyrannosaurus Zombie','Beholder','Atropal','Aboleth','Bone Devil','Crawling Claw',
  'Monodrone','Quadrone','Pentadrone','Nothic','Stone Juggernaut','Will-o\'-Wisp','Swarm of Insects','Swarm of Bats','Wereboar',
  'Mister Threadneedle','Giant Four-Armed Gargoyle','Nalfeshnee','Acererak','Arcanaloth','Bodak','Bone Naga','Clay Golem','Commoner',
  'Dao','Doppelganger','Dust Mephit','Erinyes','Fenthaza','Gray Slaad','Horned Devil','Invisible Stalker','Lizard','Mage','Mezzoloth',
  'Nycaloth','Ras Nsi','Shadow Demon','Shambling Mound','Thug','Tomb Guardian','Water Weird','Withers','Night Hag',
  'Yuan-ti Pureblood','Yuan-ti Malison','Yuan-ti Broodguard'];
const TOMB_KEYS={'Will-o\'-Wisp':'will_o_wisp','Giant Four-Armed Gargoyle':'four_armed_gargoyle'};
export const tombMonsterName=name=>'tomb_'+(TOMB_KEYS[name]??name.toLowerCase().replaceAll(/[ -]/g,'_'));
const TOMB_BY_NAME=new Map(TOMB_SHEET.map(name=>[name.toLowerCase(),tombMonsterName(name)]));
/** Drawn from above, so they lie on the floor; stood upright they seem to hang in the air. */
export const SPRAWLED=new Set(['spider','wolf_spider','scorpion'].map(spriteName));
export const HOVERING=new Set([animatedMonsterName('bat'),...['air_elemental','ghost','shadow_wraith'].map(spriteName),
  ...['Flameskull','Stirge','Darkmantle','Grell','Steam Mephit','Smoke Mephit','Magma Mephit','Efreeti'].map(delveMonsterName),
  // The wisp and the swarms are drawn in the air already.
  ...['Beholder','Atropal','Shadow Demon','Dust Mephit','Invisible Stalker'].map(tombMonsterName)]);
// Heroes (hero_…) are packed at the same 32 dots to a square.
export const isMonsterAtlasSprite=base=>base.startsWith('crawl_')||base.startsWith('fantasy_')||base.startsWith('delve_')||base.startsWith('tomb_')||base.startsWith('hero_');

/** The sprite that may stand in for this creature's token, if there is one. */
export function monsterTile(actor){
  if(actor.side==='party'&&!actor.summoner||actor.hubId||actor.hubPatron)return null;
  // An uploaded picture, a drawing or a chosen look is somebody's choice, and stays.
  if(actor.tokenImage||actor.pixelArt||actor.pixelSprite&&actor.pixelSprite!=='auto')return null;
  const name=String(actor.statName??actor.name).trim().toLowerCase();
  if(DELVE_BY_NAME.has(name))return DELVE_BY_NAME.get(name);
  if(Object.hasOwn(ANIMATED_BY_NAME,name))return animatedMonsterName(ANIMATED_BY_NAME[name]);
  if(Object.hasOwn(TILESET_BY_NAME,name))return TILESET_BY_NAME[name];
  const tile=Object.hasOwn(BY_NAME,name)?BY_NAME[name]:dragonTile(name);
  // A book's tag or a variant in brackets does not change the creature: "Bodak (VGM)".
  return tile?spriteName(tile):TOMB_BY_NAME.get(name.replace(/\s*\([^)]*\)$/,''))??null;
}

const KEY='wayfarer-monster-sprites-v1';
let chosen;
export function monsterSprites(){
  if(chosen===undefined)try{chosen=localStorage.getItem(KEY)!=='0';}catch{chosen=true;}
  return chosen;
}
export function setMonsterSprites(on){
  chosen=Boolean(on);
  try{localStorage.setItem(KEY,chosen?'1':'0');}catch{ /* private browsing: the choice lasts the visit */ }
}
