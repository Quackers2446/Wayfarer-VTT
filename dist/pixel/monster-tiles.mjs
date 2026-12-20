// Front-facing monster sprites from the Dungeon Crawl tiles (CC0), a choice each player can make
// in place of the round portrait tokens. Nothing with a look of its own is ever redrawn.
export const TILE=32,COLUMNS=8;
/** The sprites on assets/pixel/crawl.png, in the order they are packed. */
export const SHEET=['deep_elf_fighter','deep_elf_knight','deep_elf_mage','deep_elf_priest','deep_dwarf','ghoul','wight','shadow',
  'vampire','skeletal_warrior','mummy_m','spider','wolf_spider','long_sword1','wandering_mushroom','great_orb_of_eyes','deep_troll','guardian_golem','worm',
  'goblin','hobgoblin','kobold','orc','orc_warrior','gnoll','ogre','ettin','lich','wolf','scorpion','ooze'];
// Stat blocks by name. Only creatures the art honestly suits; the rest stay as tokens.
const BY_NAME={'drow':'deep_elf_fighter','drow elite warrior':'deep_elf_knight','drow mage':'deep_elf_mage','drow priestess of lolth':'deep_elf_priest',
  'duergar':'deep_dwarf','ghoul':'ghoul','ghast':'ghoul','wight':'wight','shadow':'shadow','vampire spawn':'vampire','skeleton':'skeletal_warrior','mummy':'mummy_m',
  'giant spider':'spider','giant wolf spider':'wolf_spider','flying sword':'long_sword1','myconid adult':'wandering_mushroom','gibbering mouther':'great_orb_of_eyes',
  'quaggoth':'deep_troll','quaggoth spore servant':'deep_troll','animated armor':'guardian_golem','grick':'worm','goblin':'goblin','hobgoblin':'hobgoblin',
  'kobold':'kobold','orc':'orc','orc war chief':'orc_warrior','gnoll':'gnoll','ogre':'ogre','ettin':'ettin','lich':'lich','wolf':'wolf','giant scorpion':'scorpion','gray ooze':'ooze'};
export const spriteName=tile=>'crawl_'+tile;
/** Drawn from above, so they lie on the floor; stood upright they seem to hang in the air. */
export const SPRAWLED=new Set(['spider','wolf_spider','scorpion'].map(spriteName));

/** The sprite that may stand in for this creature's token, if there is one. */
export function monsterTile(actor){
  if(actor.side==='party'&&!actor.summoner||actor.hubId||actor.hubPatron)return null;
  // An uploaded picture, a drawing or a chosen look is somebody's choice, and stays.
  if(actor.tokenImage||actor.pixelArt||actor.pixelSprite&&actor.pixelSprite!=='auto')return null;
  const tile=BY_NAME[String(actor.statName??actor.name).toLowerCase()];
  return tile?spriteName(tile):null;
}

const KEY='wayfarer-monster-sprites-v1';
let chosen;
export function monsterSprites(){
  if(chosen===undefined)try{chosen=localStorage.getItem(KEY)==='1';}catch{chosen=false;}
  return chosen;
}
export function setMonsterSprites(on){
  chosen=Boolean(on);
  try{localStorage.setItem(KEY,chosen?'1':'0');}catch{ /* private browsing: the choice lasts the visit */ }
}
