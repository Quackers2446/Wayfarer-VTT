import {canStand,occupies,placeToken} from '../../combat.mjs';
import {creatureActor,regionAt,regionCells} from '../../encounters.mjs';
import {cellCenter} from '../../map-grid.mjs';
import {mapFloor} from '../../map-walls.mjs';
import {markerFromFeature,normalizeFeature} from '../../room-features.mjs';
import {isDungeonOpening} from './dungeon-level.mjs';
import {dungeonLevelMonster} from './level-1-monsters.mjs';

// Starting groups that can run with ordinary combat. Conditional encounters, disguises,
// and named NPC scenes are kept out of the starting roster until their triggers are authored.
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
  ['0d4','Ettin',2,['Krung-Jung','Bokk-Nokkin']],
];

const item = (name,source='phb',quantity=1) => ({name,reference:source+'|'+name.toLowerCase(),quantity});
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
    items:[item('Chain Shirt'),item('Flail'),item('Flute'),{name:'Silver necklace with a bloodstone pendant',quantity:1}],
    lootCurrency:{gp:21,sp:14,cp:29},
  }],
  ['084','tankard','Copper tankard','The tankard has a hinged lid. It is worth 25 gp.',{
    kind:'treasure',items:[{name:'Copper tankard',quantity:1}],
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
    items:[{name:'Iron ingot',quantity:120}],lootCurrency:{cp:1400,sp:350},
  }],
];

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
  if (!battle._fromTemplate?.wdmmActors) {
    const models=new Map();
    for (const [id,name,count,nicknames] of startingGroups) {
      const existing=battle.actors.filter(actor=>actor.side!=='party' && actor.statName===name &&
        (actor.origin ?? (occupies(actor) ? regionAt(map,...cellCenter(map,actor))?.id : null))===id);
      const missing=Math.max(0,count-existing.length);
      if (!missing) continue;
      if (!models.has(name)) models.set(name,await creatureActor({name,source:'MM',data:dungeonLevelMonster(name,'MM')}));
      const base=models.get(name);
      for (let index=0,placed=0;index<count && placed<missing;index++) {
        const actorId='wdmm:'+id+':'+name.toLowerCase()+':'+(index+1);
        const nickname=nicknames?.[index];
        if (battle.actors.some(actor=>actor.id===actorId) || nickname && existing.some(actor=>actor.name===nickname)) continue;
        const actor={...structuredClone(base),id:actorId,origin:id,sceneKey:map.key,
          name:nickname ?? (count===1 ? name : name+' '+(index+1))};
        const cell=cellsFor(id).find(({x,y})=>canStand(battle,actor,x,y,map));
        if (!cell) {
          battle.unplacedScene ??= {};
          battle.unplacedScene[id]=(battle.unplacedScene[id] ?? 0)+missing-placed;
          break;
        }
        placeToken(battle,actor,cell.x,cell.y,map);
        battle.actors.push(actor);
        placed++;
      }
    }
  }

  if (!battle._fromTemplate?.wdmmFeatures) {
    battle.features ??= [];
    battle.markers ??= [];
    for (const [regionId,key,name,truthText,options] of features) {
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

  battle.wdmmPopulationVersion=map.roomContentVersion;
  return true;
}
