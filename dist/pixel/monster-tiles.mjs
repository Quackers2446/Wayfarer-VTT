// The 2.5D monster sprites, with a per-player portrait option.
export const TILE=32,COLUMNS=8;
/** The sprites on assets/pixel/crawl.png, in the order they are packed. */
export const SHEET=['deep_elf_fighter','deep_elf_knight','deep_elf_mage','deep_elf_priest','deep_dwarf','ghoul','wight','shadow',
  'vampire','skeletal_warrior','mummy_m','spider','wolf_spider','long_sword1','wandering_mushroom','great_orb_of_eyes','deep_troll','guardian_golem','worm',
  'goblin','hobgoblin','kobold','orc','orc_warrior','gnoll','ogre','ettin','lich','wolf','scorpion','ooze',
  'black_bear','polar_bear','giant_frog','anaconda','elephant','wyvern','hydra5','air_elemental','earth_elemental',
  'fire_elemental','water_elemental','iron_golem','ghost','shadow_wraith',
  'manticore','flesh_golem','harpy','hippogriff','hill_giant','stone_giant','cyclops',
  'red_dragon','shadow_dragon','hell_hound','salamander','lava_snake','crimson_imp','red_devil','azer','death_knight','gargoyle'];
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
  'azer':'azer','gargoyle':'gargoyle','helmed horror':'death_knight','red dragon wyrmling':'red_dragon','young red dragon':'red_dragon','black dragon wyrmling':'shadow_dragon'};
const ANIMATED_BY_NAME={
  'rat':'rat','giant rat':'rat','bat':'bat','giant bat':'bat','mimic':'mimic','slime':'slime','green slime':'slime',
  'gray ooze':'gray_ooze','psychic gray ooze':'gray_ooze','ochre jelly':'ochre_jelly','black pudding':'black_pudding',
};
const TILESET_BY_NAME={goblin:'goblin',skeleton:'skelet',orc:'orc_warrior',ogre:'ogre',
  zombie:'zombie','ogre zombie':'big_zombie',imp:'imp','orc eye of gruumsh':'orc_shaman'};
export const spriteName=tile=>'crawl_'+tile;
/** Drawn from above, so they lie on the floor; stood upright they seem to hang in the air. */
export const SPRAWLED=new Set(['spider','wolf_spider','scorpion'].map(spriteName));
export const HOVERING=new Set([animatedMonsterName('bat'),...['air_elemental','ghost','shadow_wraith'].map(spriteName),
  ...['Flameskull','Stirge','Darkmantle','Grell','Steam Mephit','Smoke Mephit','Magma Mephit','Efreeti'].map(delveMonsterName)]);
// Heroes (hero_…) are packed at the same 32 dots to a square.
export const isMonsterAtlasSprite=base=>base.startsWith('crawl_')||base.startsWith('fantasy_')||base.startsWith('delve_')||base.startsWith('hero_');

/** The sprite that may stand in for this creature's token, if there is one. */
export function monsterTile(actor){
  if(actor.side==='party'&&!actor.summoner||actor.hubId||actor.hubPatron)return null;
  // An uploaded picture, a drawing or a chosen look is somebody's choice, and stays.
  if(actor.tokenImage||actor.pixelArt||actor.pixelSprite&&actor.pixelSprite!=='auto')return null;
  const name=String(actor.statName??actor.name).trim().toLowerCase();
  if(DELVE_BY_NAME.has(name))return DELVE_BY_NAME.get(name);
  if(Object.hasOwn(ANIMATED_BY_NAME,name))return animatedMonsterName(ANIMATED_BY_NAME[name]);
  if(Object.hasOwn(TILESET_BY_NAME,name))return TILESET_BY_NAME[name];
  return Object.hasOwn(BY_NAME,name)?spriteName(BY_NAME[name]):null;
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
