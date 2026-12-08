import {canStand,occupies,placeToken} from '../../combat.mjs';
import {putToStartingSleep} from '../../conditions.mjs';
import {creatureActor,regionAt,regionCells} from '../../encounters.mjs';
import {cellCenter} from '../../map-grid.mjs';
import {mapFloor} from '../../map-walls.mjs';
import {markerFromFeature,normalizeFeature} from '../../room-features.mjs';
import {bestiaryTokenPath} from '../../rules-library.mjs';
import {HARRIA_AREA,isDungeonOpening,UNDERTAKERS_TABLE_AREA} from './dungeon-level.mjs';
import {dungeonLevelMonster} from './level-1-monsters.mjs';

// Each group belongs to the revision that introduced it. Include all starting occupants,
// even when their later behavior is scripted separately.
const startingGroups = [
  ['076','Manticore',3],
  ['080','Troll',1],
  ['08c','Goblin',6],
  ['08e','Bugbear',2],
  ['0a5','Bugbear',2],
  ['0a9','Goblin',6],
  ['0bd','Grick',2],
  ['0bf','Grick',5],
  ['0d1','Bugbear',3],
  ['0d2','Goblin',19],
  ['0d4','Ettin',2,{names:['Krung-Jung','Bokk-Nokkin']}],
  [HARRIA_AREA,'Bandit Captain',1,{since:2,names:['Harria Valashtar'],startsAsleep:true,cells:[[40,65]]}],
  [HARRIA_AREA,'Flesh Golem',1,{since:2,cells:[[40,63]]}],
  [UNDERTAKERS_TABLE_AREA,'Bandit',5,{since:2,names:['Undertaker 1','Undertaker 2','Undertaker 3','Undertaker 4','Undertaker 5'],
    cells:[[41,54],[42,54],[43,54],[41,56],[42,56]]}],
  [UNDERTAKERS_TABLE_AREA,'Doppelganger',1,{since:2,names:['Undertaker 6'],cells:[[43,56]],appearance:'Bandit'}],
];

// The watch-post counts in the parent headings include the occupants of the child rooms.
// Creatures in a concealed encounter stay off the board until its hook places them.
const reviewedGroups = [
  ['wdmm-north-passage','Bandit',1,{names:['Well Lookout'],cells:[[83,105]]}],
  ['04c','Bandit Captain',1,{names:['Uktarl Krannoc']}],
  ['04c','Bandit',2,{names:['Undertaker Guard 1','Undertaker Guard 2']}],
  ['04c','Doppelganger',1,{names:['Undertaker Guard 3'],appearance:'Bandit'}],
  ['04f','Bandit',4,{startsAsleep:true,names:['Undertaker Sleeper 1','Undertaker Sleeper 2','Undertaker Sleeper 3','Undertaker Sleeper 4'],
    cells:[[49,88],[48,90],[54,95],[55,96]]}],
  ['04f','Doppelganger',1,{names:['Undertaker Watcher'],appearance:'Bandit'}],
  ['06f','Sahuagin Baron',1,{encounter:'stone-box'}],
  ['07b','Giant Centipede',2,{encounter:'basilisk-corpse'}],
  ['07d','Black Pudding',1,{hp:120,encounter:'glossy-statue'}],
  ['087','Shadow',2,{encounter:'mirror-shadows',attributes:{creatureType:'construct',rewardXp:0}}],
  ['08e','Intellect Devourer',2,{encounter:'watch-post-devourers'}],
  ['090','Goblin',9,{startsAsleep:true}],
  ['09e','Gelatinous Cube',1,{encounter:'clean-tunnel'}],
  ['0b1','Air Elemental',1],
  ['0b2','Wererat',1,{names:['Giant Rat'],appearance:'Giant Rat',attributes:{creatureSize:'S'}}],
  ['0b9','Giant Rat',10],
  ['0b9','Wererat',1,{names:['Sleeping Rat'],appearance:'Giant Rat',startsAsleep:true,cells:[[121,124]],attributes:{creatureSize:'S'}}],
  ['0bf','Spy',1,{side:'neutral',names:['Kelim the Weasel'],encounter:'kelim-closet'}],
  ['0c2','Grick Alpha',1,{startsAsleep:true,cells:[[122,151]]}],
  ['0c5','Revenant',1,{side:'neutral',names:['Halleth Garke'],encounter:'map-room-pit'}],
  ['0ce','Shrieker',1,{side:'neutral',cells:[[98,184]]}],
  ['0d1','Intellect Devourer',1,{encounter:'big-ears-devourer'}],
  ['0d7','Mimic',1,{hp:75,encounter:'golden-spear',attributes:{creatureSize:'L'}}],
  ['0d9','Stirge',20,{encounter:'ceiling-stirges'}],
];
startingGroups.push(...reviewedGroups.map(([id,name,count,options])=>[id,name,count,{since:3,...options}]));

const item = (name,source='phb',quantity=1) => ({name,reference:source+'|'+name.toLowerCase(),quantity});
const nestCoins={gp:21,sp:14,cp:29};
const nestItems=[item('Chain Shirt'),item('Flail'),{...item('Flute'),valueCp:200},
  {name:'Silver necklace with a bloodstone pendant',quantity:1,valueCp:25000},item('Pouch','phb',2)];
const hidden = {
  state:'hidden',check:{skill:'investigation',dc:10,inferredDC:true},
};
const features = [
  ['049','three-lords','Statue plinths','Chalk crosses out the names Elyndraun, Ruathyndar, and Onthalass. Someone wrote insulting nicknames in Goblin underneath.'],
  ['055','coffin','Wooden coffin','The lid is unlocked. A flask of holy water rests on a thin layer of grave dirt.',{
    ...hidden,kind:'treasure',surfaceText:'A cobwebbed coffin rests on the stone slab.',items:[item('Holy Water (Flask)')],
  }],
  ['061','discarded-armor','Rusting armor','The old suit has collapsed into a pile of rust. Its plates are too far gone to salvage.'],
  ['063','fallen-delver','Fallen adventurer’s gear','The pouch is empty and the leather armor is ruined. The scimitar and light crossbow remain intact.',{
    kind:'treasure',items:[item('Scimitar'),item('Light Crossbow')],
  }],
  ['069','warriors','Granite warriors','The nameplates are chipped or defaced, and many of the carved faces are damaged.'],
  ['06f','stone-box','Stone box','The lid has a keyhole. The statue’s webbed hands hold the box firmly in place.'],
  ['073','embedded-axe','Embedded handaxe','The ordinary handaxe can be pulled free of the door.',{
    kind:'treasure',presentAs:'prop',items:[item('Handaxe')],
  }],
  ['076','nest-treasure','Treasure in the nests','The nests hold a chain shirt, a flail, a flute, a necklace, and two pouches of coins.',{
    ...hidden,kind:'treasure',surfaceText:'Torn cloth and bones fill the nests.',
    items:nestItems,lootCurrency:nestCoins,
  }],
  ['084','tankard','Copper tankard','The tankard has a hinged lid. It is worth 25 gp.',{
    kind:'treasure',items:[{name:'Copper tankard',quantity:1,valueCp:2500}],
  }],
  ['085','dwarf-gear','Dwarf adventurer’s belongings','Her dagger remains intact. The pack lacks its lantern and both oil flasks.',{
    kind:'treasure',items:[item('Dagger')],
  }],
  ['087','mirrors','Oval mirrors','Sixteen oval mirrors face each other from niches along the corridor. Their stone frames are heavy and fixed in place.'],
  ['08c','cleft-shield','Broken shield','The two halves are etched with “Nimr” and “aith.”'],
  ['092','stone-arch','Stone arch','An arch links the two old pillars. Weathered orc bones lie at their feet.'],
  ['094','infernal-message','Bloodstained message','The Infernal inscription reads “TALK TO ME.”'],
  ['099','cobra-head','Buried carving','Clearing the debris reveals the statue’s missing head, a cobra with its fangs bared.',{
    ...hidden,surfaceText:'The headless statue is half buried in rubble.',
  }],
  ['09b','floating-candles','Floating candles','The tallow is warm and the flames produce no smoke. Wax runs down each candle without dripping onto the stone.'],
  ['09f','carved-mirror','Carved mirror','The figure in the stone frame is a human wizard holding up a wand.'],
  ['0a0','harp-inscription','Harp relief','An inscription in Common asks the reader to look upon the carving with a bronze face.'],
  ['0a7','granite-eye','Granite obelisk','A lidless eye is carved into the south face. Old handprints darken the stone below it.'],
  ['0b6','stone-spigot','Stone spigot','A heavy spigot hangs over the sunken basin. The drain can be stopped with the stone plug.',{
    kind:'mechanism',outcomes:[{on:'use',effect:'log',text:'Clean, hot water pours from the spigot into the basin.'}],
  }],
  ['0b8','elf-gear','Elf skeleton’s gear','The skeleton’s hide armor and oak staff are still serviceable.',{
    kind:'treasure',items:[item('Hide Armor'),item('Quarterstaff')],
  }],
  ['0c5','wall-map','Carved map','Waterdeep sits above twenty-three unnamed levels. A flaming skull marks the third, a comet the sixteenth, and a tower the lowest.'],
  ['0d4','forge-sacks','Sacks behind the forge','Two sacks contain coins and iron ingots stamped with a hammer and anvil.',{
    ...hidden,kind:'treasure',surfaceText:'Ash and old tools fill the cold forge.',
    items:[{name:'Iron ingot',quantity:120,valueCp:50}],lootCurrency:{cp:1400,sp:350},
  }],
];

const reviewedFeatures = [
  ['07d','petrified-victims','Petrified figures','There are five adventurers, two kobolds, three goblins, and a carrion crawler. Even their clothing and equipment have turned to stone.'],
];

const reviewedTreasure = [
  ['04c','card-table-loot','Coins on the card table','Coins and an engraved silver ring are scattered across the card table.',{
    kind:'treasure',items:[{name:'Engraved silver ring',quantity:1,valueCp:2500}],lootCurrency:{cp:220,sp:91,gp:85},
  }],
  ['05a','painted-trunk-loot','Painted trunk','The unlocked trunk contains a disguise kit and theatrical costumes and props.',{
    kind:'treasure',items:[item('Disguise Kit'),{name:'Theater costumes and props',quantity:1}],
  }],
  ['05d','undertaker-supplies','Supplies on the stone table','Three disguise kits and three backpacks are laid out on the table.',{
    kind:'treasure',items:[item('Disguise Kit','phb',3),item('Backpack','phb',3),item('Rations (1 day)','phb',33)],
  }],
  ['07d','malachite-crown','Malachite crown','A copper crown with six malachite spires hangs from the petrified crawler.',{
    kind:'treasure',items:[{name:'Copper crown with malachite spires',quantity:1,valueCp:7500}],
  }],
  ['0b1','guard-room-sword','Rusty longsword','A longsword lies among the broken gear on the floor.',{
    kind:'treasure',items:[item('Longsword')],
  }],
];

export function revealBasiliskGlobe(battle) {
  const id='wdmm:07b:driftglobe';
  battle.features ??= [];
  battle.markers ??= [];
  const existing=[...battle.features,...battle.markers].some(entry=>entry.id===id ||
    entry.origin==='07b' && entry.items?.some(item=>item.reference==='dmg|driftglobe'));
  if (existing) return;
  const feature=normalizeFeature({id,regionId:'07b',x:96,y:75,kind:'treasure',state:'revealed',
    name:'Driftglobe',surfaceText:'A clear orb lies free of the basilisk’s claw.',items:[{...item('Driftglobe','dmg'),magic:true}]});
  battle.features.push(feature);
  battle.markers.push(markerFromFeature(feature));
}

function updateTreasureValues(battle) {
  for (const id of ['wdmm:076:nest-treasure','wdmm:084:tankard','wdmm:0d4:forge-sacks']) {
    const feature=battle.features?.find(entry=>entry.id===id);
    const marker=battle.markers?.find(entry=>entry.id===id);
    const items=marker?.items ?? feature?.items;
    const definition=features.find(([area,key])=>'wdmm:'+area+':'+key===id)?.[4];
    if (!items || !definition?.items) continue;
    for (const entry of items) {
      const source=definition.items.find(item=>item.name===entry.name);
      if (entry.valueCp==null && source?.valueCp!=null) entry.valueCp=source.valueCp;
    }
    // Two empty pouches are present in the source. Only add them to a wholly untouched nest.
    if (id==='wdmm:076:nest-treasure' && marker && !marker.looted && items.length===nestItems.length-1 &&
        items.every(entry=>entry.quantity===1 && nestItems.slice(0,-1).some(item=>item.name===entry.name)) &&
        Object.entries(nestCoins).every(([unit,amount])=>marker.lootCurrency?.[unit]===amount)) {
      items.push(structuredClone(nestItems.at(-1)));
    }
    if (feature) feature.items=structuredClone(items);
  }
}

/** Add the new defaults once. Older room saves and walls-only templates keep their own edits. */
export async function populateUndermountainLevel(map,battle) {
  if (!isDungeonOpening(map) || !map.roomContentVersion || battle.wdmmPopulationVersion>=map.roomContentVersion ||
      battle.round || battle.movement || battle.classReaction) return false;

  const cellsByArea=new Map();
  const cellsFor=id=>{
    if (!cellsByArea.has(id)) cellsByArea.set(id,map.regions.filter(region=>region.id===id)
      .flatMap(region=>regionCells(map,region)).filter(({x,y})=>
        mapFloor(map,x,y,battle) && regionAt(map,...cellCenter(map,{x,y}))?.id===id && battle.terrain[x+':'+y]!=='wall'));
    return cellsByArea.get(id);
  };
  const previousVersion=battle.wdmmPopulationVersion ?? 0;
  const actorVersion=Math.max(previousVersion,battle._fromTemplate?.wdmmActorVersion ?? 0);
  const featureVersion=Math.max(previousVersion,battle._fromTemplate?.wdmmFeatureVersion ?? 0);
  const models=new Map();
  for (const [id,name,count,{since=1,names,startsAsleep,cells,appearance,hp,side,encounter,attributes}={}] of startingGroups) {
    // Studio templates describe placed tokens. The scene owns its concealed roster.
    if (since<=(encounter ? previousVersion : actorVersion) || since>map.roomContentVersion) continue;
    const existing=battle.actors.filter(actor=>actor.side!=='party' && (actor.sceneKey ?? map.key)===map.key &&
      (actor.statName===name || !actor.statName && names?.includes(actor.name)) &&
      (actor.origin ?? (occupies(actor) ? regionAt(map,...cellCenter(map,actor))?.id : null))===id);
    const missing=Math.max(0,count-existing.length);
    if (!missing) continue;
    if (!models.has(name)) models.set(name,await creatureActor({name,source:'MM',data:dungeonLevelMonster(name,'MM')}));
    const base=models.get(name);
    const tokenArt=appearance ? bestiaryTokenPath({name:appearance,source:'MM'}) : base.tokenArt;
    const roomCells=encounter ? [] : cellsFor(id);
    for (let index=0,placed=0;index<count && placed<missing;index++) {
      const actorId='wdmm:'+id+':'+name.toLowerCase()+':'+(index+1);
      const nickname=names?.[index];
      if (battle.actors.some(actor=>actor.id===actorId) || nickname && existing.some(actor=>actor.name===nickname)) continue;
      const actor={...structuredClone(base),id:actorId,origin:id,sceneKey:map.key,
        name:nickname ?? (count===1 ? name : name+' '+(index+1)),tokenArt,...attributes};
      if (side) actor.side=side;
      if (hp) actor.hp=actor.maxHp=hp;
      if (appearance) actor.disguised=true;
      if (encounter) {
        actor.wdmmEncounter=encounter;
        battle.actors.push(actor);
        placed++;
        continue;
      }
      const [column,row]=cells?.[index] ?? [];
      const preferred=column==null ? null : roomCells.find(({x,y})=>x===column && y===row);
      const cell=preferred && canStand(battle,actor,preferred.x,preferred.y,map) ? preferred :
        roomCells.find(({x,y})=>canStand(battle,actor,x,y,map));
      if (!cell) {
        battle.unplacedScene ??= {};
        battle.unplacedScene[id]=(battle.unplacedScene[id] ?? 0)+missing-placed;
        break;
      }
      placeToken(battle,actor,cell.x,cell.y,map);
      if (startsAsleep) putToStartingSleep(battle,actor);
      battle.actors.push(actor);
      placed++;
    }
  }

  const importTreasure=featureVersion<4 && map.roomContentVersion>=4;
  const newFeatures=[...(featureVersion<1 ? features : []),...(featureVersion<3 && map.roomContentVersion>=3 ? reviewedFeatures : []),
    ...(importTreasure ? reviewedTreasure : [])];
  if (newFeatures.length) {
    battle.features ??= [];
    battle.markers ??= [];
    for (const [regionId,key,name,truthText,options] of newFeatures) {
      const id='wdmm:'+regionId+':'+key;
      if (battle.features.some(feature=>feature.id===id || feature.regionId===regionId && feature.name===name) ||
          battle.markers.some(marker=>marker.id===id || marker.origin===regionId && marker.name===name)) continue;
      const cells=cellsFor(regionId);
      const cell=cells.find(({x,y})=>!battle.markers.some(marker=>marker.x===x && marker.y===y)) ?? cells[0];
      if (!cell) continue;
      const feature=normalizeFeature({
        id,regionId,name,surfaceText:truthText,truthText,kind:'object',state:'revealed',...options,...cell,
      });
      battle.features.push(feature);
      battle.markers.push(markerFromFeature(feature));
    }
  }
  if (importTreasure) {
    updateTreasureValues(battle);
    if (battle.actors.some(actor=>actor.wdmmEncounter==='basilisk-corpse' && actor.x!=null)) revealBasiliskGlobe(battle);
  }

  battle.wdmmPopulationVersion=map.roomContentVersion;
  return true;
}
