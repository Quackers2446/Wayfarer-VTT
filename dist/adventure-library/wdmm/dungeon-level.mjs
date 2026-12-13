import {levelOneFloorRows,levelOneRooms} from './level-1-rooms.mjs';
import {excavationFloor,excavationPassage,traceExcavationBoundary} from './excavation-passage.mjs';
import {dungeonPuzzleProps} from './level-1-puzzles.mjs';
import {floorBoundary,isSchematicDoor,laterDoors,laterSecretDoors,matchesDungeonDoor,secretDoorSegments} from './level-1-doors.mjs';
import {segmentEnds,segmentIntersection} from '../../wall-geometry.mjs';

export const ENTRY_WELL = "wdmm-entry-well";
export const DUNGEON_LEVEL = "wdmm-dungeon-level";
export const DEMIPLANE_AREA = "0a2";
export const WDMM_REFERENCE_MAP = "adventure/WDMM/002-102.webp";
export const WELL_AREA = "035";
export const RELIEFS_AREA = "03b";
export const PILLAR_AREA = "03d";
export const SLANTED_AREA = "040";
export const SWORD_AREA = "044";
export const GRELL_AREA = "047";
export const RIGGED_AREA = "04b";
export const HARRIA_AREA = "05a";
export const UNDERTAKERS_TABLE_AREA = "05d";
export const UNDERTAKERS_WARNED = "wdmm_undertakers_warned";
export const UNDERTAKERS_ALARM = "wdmm_undertakers_plates_broken";
export const WELL_ROPE = {x:86,y:110};
export const PILLAR_EXIT = {x:53,y:121};
export const WDMM_OVERVIEW = "/assets/DungeonOfTheMadMageL1/level-1-overview.webp";
export const WDMM_PLAYER_BOUNDS = Object.freeze({x:150,y:185,width:2175*.9,height:2925*.9});
export const WDMM_ARTWORK = Object.freeze({
  width:4480,height:5916,tileSize:512,scale:35/13,x:-747,y:-1234,
  tiles:"/assets/DungeonOfTheMadMageL1/tiles/",
});

// Archive map add, in 5-foot cells. The artwork can change without rebasing the board.
const width = 2259, height = 3000, size = 13, offsetX = -11, offsetY = -6;
const cellPoint = (x,y) => [offsetX+x*size,offsetY+y*size];
const point = (x,y) => [(offsetX+x*size)/width,(offsetY+y*size)/height];
const rect = (x1,y1,x2,y2) => [[x1,y1],[x2,y1],[x2,y2],[x1,y2]].map(([x,y])=>cellPoint(x,y));
const refugeDoors = [
  {id:"refuge-north",name:"North refuge door",from:[66,64],to:[66,66],discoveryDC:15,obviousFrom:"east",
    text:"A small hole pierces the hidden door just above the floor."},
  {id:"refuge-middle",name:"Lower refuge door",from:[66,72],to:[66,74],discoveryDC:15,obviousFrom:"east",
    text:"The stone panel has a tiny bore close to the ground."},
];

const secretDoors = [
  ...refugeDoors,
  ...laterSecretDoors,
  {id:"north-stonework",name:"One-way well door",from:[82,106],to:[84,106],discoveryDC:15,opensFrom:"north",
    text:"There is a small listening hole in the stone. The latch is on the north side."},
  {id:"nalfeshnee-door",name:"Nalfeshnee relief",from:[62,118],to:[64,118],discoveryDC:15,
    text:"The relief pivots on a stone hinge. Beyond it, a narrow passage slopes downward."},
  {id:"dretch-door",name:"Dretch relief",from:[66,114],to:[68,114],discoveryDC:15,obviousFrom:"north",
    text:"The eyes are bored through the stone. A narrow seam runs around the relief."},
  {id:"undertakers-rigged-door",name:"Concealed stone door",from:[80,98],to:[80,99],discoveryDC:15,
    text:"A shallow groove around the stone marks the edge of a concealed door."},
];
const openings = {
  90:[[24,25]], 91:[[24,25]], 92:[[24,31]], 93:[[24,31]],
  94:[[24,33]], 95:[[24,33],[76,77]], 96:[[24,31],[76,77]],
  97:[[24,31],[76,77]], 98:[[24,31],[76,81]], 99:[[24,31],[80,81]],
  100:[[30,73],[80,81]], 101:[[30,73],[80,81]], 102:[[52,53],[72,83]],
  103:[[52,53],[72,83]], 104:[[52,53],[82,83]], 105:[[52,53],[82,83]],
  106:[[52,67],[82,89]], 107:[[52,67],[82,89]],
  108:[[52,53],[58,67],[82,89]], 109:[[52,53],[58,67],[82,89]],
  110:[[52,53],[58,67],[80,89]], 111:[[51,54],[58,67],[80,89]],
  112:[[50,55],[66,67],[80,89]], 113:[[49,57],[66,67],[80,89]],
  114:[[48,73],[80,81]], 115:[[48,73],[80,81]], 116:[[48,73],[80,81]],
  117:[[48,73],[80,81]], 118:[[49,57],[62,63],[72,81]], 119:[[50,55],[62,64],[72,81]],
  120:[[52,53],[64,67]], 121:[[52,53],[67,69]], 122:[[69,70]], 123:[[70,71]],
  124:[[71,71]], 125:[[71,71]], 126:[[64,67],[71,71]], 127:[[64,67],[71,71]],
  128:[[62,73]], 129:[[62,73]], 130:[[62,73]], 131:[[62,73]], 132:[[62,63]], 133:[[62,63]],
};
const pillars = new Set([
  "26:93","30:93","28:95","26:97","30:97",
  "50:114","52:115","54:114","52:116","55:117","50:117",
]);
const floorCells = new Set(Object.entries(openings).flatMap(([y,spans])=>
  spans.flatMap(([first,last])=>Array.from({length:last-first+1},(_,i)=>(first+i)+":"+y))).filter(key=>!pillars.has(key)));
const floorRows = {};
const roughPassageCells=new Set(["110:137","111:137","110:138","111:138","113:141","115:149","118:149"]);
const demiplane={left:145,top:176,right:151,bottom:182};
// Keep the reviewed opening cells and pillars while enabling the rest of the registered floor.
for (let y=0;y<232;y++) for (let x=0;x<175;x++) {
  const key=x+':'+y;
  // The scribed junctions at both Watch Post doors touch the parallel curved passage on paper.
  const stackedPassage=y>=131 && y<137 && (x===90 || x===105);
  const hiddenRoom=x>=demiplane.left && x<demiplane.right && y>=demiplane.top && y<demiplane.bottom;
  const surveyed=excavationFloor(x,y);
  if (!(surveyed ?? (hiddenRoom || roughPassageCells.has(key) ||
    !pillars.has(key) && !stackedPassage && (floorCells.has(key) || levelOneFloorRows[y]?.some(([a,b])=>x>=a && x<=b))))) continue;
  const spans=floorRows[y] ??= [];
  const last=spans.at(-1);
  if (last?.[1]===x-1) last[1]=x;
  else spans.push([x,x]);
}

const doorPins=secretDoorSegments(secretDoors).map((segment,index)=>({...segment,adventurePropId:secretDoors[index].id}));
const previousPins=new Map(secretDoors.filter(door=>door.previousRow!=null).map(door=>[
  door.id, {x1:door.from[0],y1:door.previousRow,x2:door.to[0],y2:door.previousRow},
]));
const doors=[
  {id:"wdmm-sword-room-door",label:"Stone door",x1:58,y1:106,x2:58,y2:108,state:"closed"},
  ...laterDoors,
];
const walls=[...traceExcavationBoundary(floorBoundary(floorRows,175,232,[...doorPins,...doors])),...doorPins];

const wallKey=({x1,y1,x2,y2})=>[`${x1}:${y1}`,`${x2}:${y2}`].sort().join('/');
const schematicWallKeys=new Set(walls.map(wallKey));
const secretPinKeys=new Set([...doorPins,...previousPins.values()].map(wallKey));
const usesSchematicWalls=keys=>[...schematicWallKeys].filter(key=>keys.has(key)).length>=schematicWallKeys.size*.9;

// Playing on the schematic can produce a saved wall override just by opening a door.
// Keep that geometry. For an independent trace, remove the old injected copies.
export function cleanDungeonDoors(wallData) {
  const doors=wallData?.doors;
  if (!doors?.some(isSchematicDoor)) return wallData;
  const studioDoors=doors.filter(door=>!isSchematicDoor(door));
  const wallKeys=new Set((wallData.walls ?? []).map(wallKey));
  const usesSchematic=usesSchematicWalls(wallKeys);
  const cleaned=usesSchematic ? doors.filter(door=>!isSchematicDoor(door) ||
    !studioDoors.some(studioDoor=>matchesDungeonDoor(studioDoor,door.id))) : studioDoors;
  return cleaned.length===doors.length ? wallData : {...wallData,doors:cleaned};
}

function tracedSecretPin(pin,walls,doors) {
  const vertical=pin.x1===pin.x2;
  const axis=vertical ? 'x' : 'y', along=vertical ? 'y' : 'x';
  const expected=segmentEnds(pin);
  const solids=walls.filter(wall=>!wall.adventurePropId && wall.blocksVision!==false && wall.blocksMovement!==false);
  const candidates=[...solids,...doors.filter(door=>door.state==='secret')].filter(segment=>{
    if (secretPinKeys.has(wallKey(segment))) return false;
    const ends=segmentEnds(segment).sort((a,b)=>a[along]-b[along]);
    if (Math.abs(ends[0][axis]-ends[1][axis])>.3 || !ends.every((end,i)=>
      Math.abs(end[along]-expected[i][along])<=.45 && Math.abs(end[axis]-expected[i][axis])<=1.25)) return false;
    if (segment.state==='secret') return true;
    // Use a traced wall only if both ends meet the traced boundary.
    return ends.every(end=>solids.some(wall=>wall!==segment && !secretPinKeys.has(wallKey(wall)) &&
      segmentIntersection({x:end.x-.025,y:end.y-.025},{x:end.x+.025,y:end.y+.025},...segmentEnds(wall))));
  });
  return candidates.length===1 ? candidates[0] : null;
}

export function alignDungeonSecretDoorPins(wallData,{fillMissing=false}={}) {
  if (!wallData) return wallData;
  const original=wallData.walls ?? [], originalDoors=wallData.doors ?? [];
  const schematic=usesSchematicWalls(new Set(original.map(wallKey)));
  let walls=original,doors=originalDoors;
  for (const pin of doorPins) {
    if (walls.some(wall=>wall.adventurePropId===pin.adventurePropId)) continue;
    const key=wallKey(pin);
    const previous=previousPins.get(pin.adventurePropId);
    const oldKey=previous && wallKey(previous);
    const at=(segment,k)=>wallKey(segment)===k && !segment.adventurePropId &&
      segment.blocksMovement!==false && segment.blocksVision!==false;
    const old=walls.find(wall=>at(wall,oldKey));
    const exact=walls.find(wall=>at(wall,key)) ?? doors.find(door=>door.state==='secret' && at(door,key));
    const traced=schematic || exact?.state==='secret' ? null : tracedSecretPin(pin,walls,doors);
    const chosen=traced ?? exact;
    if (!old && !chosen && !fillMissing) continue;
    if (!chosen && doors.some(door=>wallKey(door)===key)) continue;
    const wasDoor=chosen && originalDoors.includes(chosen);
    if (wasDoor) doors=doors.filter(door=>door!==chosen);
    walls=walls.filter(wall=>wall!==old && wall!==chosen && (!traced || wall!==exact));
    const {x1,y1,x2,y2}=chosen ?? pin;
    walls.push({...(!wasDoor && chosen),x1,y1,x2,y2,adventurePropId:pin.adventurePropId});
  }
  return walls===original && doors===originalDoors ? wallData : {...wallData,walls,doors};
}

function area(id,name,points,readAloud) {
  return {id,key:id,points,entry:{name,entries:[{type:"insetReadaloud",entries:[readAloud]}]}};
}
const landing = "The rope comes to rest in a chamber far below the taproom. Sand crunches underfoot. Old shields hang from the stone, and the tavern sounds have faded to a faint murmur overhead.";

export const undermountainMap = {
  key:DUNGEON_LEVEL,id:DUNGEON_LEVEL,module:"WDMM",title:"Dungeon Level",layoutVersion:7,
  roomContentVersion:5,
  caption:"Waterdeep: Dungeon of the Mad Mage",
  width,height,size,cellWidth:size,cellHeight:size,offsetX,offsetY,cols:175,rows:232,
  fogDefault:true,floorRows,tightPassages:[excavationPassage],wallData:{manual:true,walls,doors},
  playerAsset:"adventure/WDMM/003-103.webp",
  schematicRooms:[demiplane],
  regions:[
    area(WELL_AREA,"1. Entry Well",rect(82,106,90,114),landing),
    area(RELIEFS_AREA,"2a. Demon Reliefs",rect(60,114,74,118),
      "Carved faces loom on both sides of the passage. Beyond them, the floor steps down toward rows of pillars."),
    area(PILLAR_AREA,"2b. Pillar Forest",rect(48,111,60,120),
      "Stone pillars disappear into the dark. Dry bones cling to one column, and a rough arrow points south."),
    area(SLANTED_AREA,"3. Slanted Room",rect(62,126,74,134),
      "Sewer water pools at the low end of a sloping chamber. A purple glow outlines a one-armed statue in an alcove."),
    area(SWORD_AREA,"4. With Sword in Hand",rect(58,106,68,112),
      "A faintly glowing longsword stands in a wooden frame. A skeletal hand lies at its base."),
    area(GRELL_AREA,"5. Bone Pillars",
      [[24,90],[26,90],[26,92],[32,92],[32,94],[34,94],[34,96],[32,96],[32,100],[24,100]].map(([x,y])=>cellPoint(x,y)),
      "The hall ends at a chamber with five blackened columns. Deep alcoves break up the north and east walls."),
    area("wdmm-west-passage","West passage",rect(30,100,52,102),
      "A long stone passage runs west, then bends out of sight."),
    area("wdmm-north-passage","North passage",rect(72,100,84,106),
      "A low corridor winds south beneath slabs of dark stone."),
    area(RIGGED_AREA,"6b. Concealed Passage",rect(76,98,82,99),
      "The short stone passage turns toward a narrow recess."),
    ...levelOneRooms.flatMap(([id,name,text,polygons])=>polygons.map((points,index)=>({
      ...area(id,name,points,text),key:index ? id+':'+(index+1) : id,
    }))),
    area(DEMIPLANE_AREA,"The Harpist’s Demiplane",rect(demiplane.left,demiplane.top,demiplane.right,demiplane.bottom),
      "Mist hangs in an open doorway. Half a broken pole lies beneath it. An upside-down portrait watches over a high-backed chair."),
  ],
};

// Opening schematic for the Entry Well, area 035 on archive map add.
const oldSize = 60;
const oldWidth = 8 * oldSize;
export const undermountainEntryMap = {
  key:ENTRY_WELL,id:ENTRY_WELL,module:"WDMM",title:"Dungeon Level · Entry Well",
  caption:"Waterdeep: Dungeon of the Mad Mage",
  width:oldWidth,height:oldWidth,size:oldSize,offsetX:0,offsetY:0,cols:8,rows:8,fogDefault:true,
  regions:[area(WELL_AREA,"1. Entry Well",[[0,0],[oldWidth,0],[oldWidth,oldWidth],[0,oldWidth]],landing)],
};

export const isLegacyEntryWell = map => map?.module === "WDMM" && map.id === ENTRY_WELL;
export const isDungeonOpening = map => map?.module === "WDMM" && map.key === DUNGEON_LEVEL;
export const isEntryWell = map => isLegacyEntryWell(map) || isDungeonOpening(map);
export const wellRope = map => isLegacyEntryWell(map) ? {x:4,y:4} : WELL_ROPE;

const defaultAlignment = {width:size,height:size,x:offsetX,y:offsetY};

export function validUndermountainAlignment(alignment) {
  if (!alignment) return false;
  const {width:cellWidth,height:cellHeight,x,y} = alignment;
  return Number.isFinite(cellWidth) && cellWidth >= 1 && cellWidth <= width &&
    Number.isFinite(cellHeight) && cellHeight >= 1 && cellHeight <= height &&
    Number.isFinite(x) && Math.abs(x) <= width && Number.isFinite(y) && Math.abs(y) <= height;
}

export function sameUndermountainGrid(a,b) {
  return a.offsetX === b.offsetX && a.offsetY === b.offsetY &&
    a.cellWidth === b.cellWidth && a.cellHeight === b.cellHeight;
}

export function alignUndermountainGrid(map,alignment) {
  const {width:cellWidth,height:cellHeight,x,y} = validUndermountainAlignment(alignment) ? alignment : defaultAlignment;
  const grid = {size:Math.min(cellWidth,cellHeight),cellWidth,cellHeight,offsetX:x,offsetY:y};
  if (sameUndermountainGrid(map,grid)) return map;
  // Authored cell indices stay fixed. Region outlines are the map data stored in pixels.
  const scaleX=cellWidth/(map.cellWidth ?? map.size), scaleY=cellHeight/(map.cellHeight ?? map.size);
  const regions=map.regions.map(region=>({...region,points:region.points.map(([px,py])=>[
    x+(px-map.offsetX)*scaleX,y+(py-map.offsetY)*scaleY,
  ])}));
  return {...map,...grid,regions};
}

export function refreshUndermountainRooms(map) {
  if (!isDungeonOpening(map) || map.roomContentVersion>=undermountainMap.roomContentVersion) return map;
  const alignment={width:map.cellWidth ?? map.size,height:map.cellHeight ?? map.size,x:map.offsetX,y:map.offsetY};
  const {roomContentVersion,regions,floorRows}=alignUndermountainGrid(undermountainMap,alignment);
  return {...map,roomContentVersion,regions,floorRows};
}

export const legacyBlueprint = {
  version:1,module:"WDMM",scene:ENTRY_WELL,mapId:ENTRY_WELL,
  lightingMode:"authored",lighting:{ambient:"dark"},restPolicy:"forbidden",
  props:[
    {
      id:"well-rope",kind:"inspection",name:"Winch rope",
      placement:{kind:"point",verified:true,point:[4.5/8,4.5/8]},
      text:"Tie the bucket to the rope with a gold piece inside and signal Durnan for a lift.",
    },
    {
      id:"discarded-gear",kind:"inspection",name:"Tracks in the sand",
      placement:{kind:"point",verified:true,point:[.31,.69]},discoveryDC:10,
      text:"Someone dropped iron spikes and an empty wineskin in their hurry to reach the rope.",
    },
    {
      id:"old-shields",kind:"inspection",name:"Rows of shields",
      placement:{kind:"point",verified:true,point:[.81,.31]},discoveryDC:12,
      text:"Behind the crumbling shields, an old warning points past a forest of pillars toward Halaster’s gates.",
    },
    {
      id:"north-stonework",kind:"inspection",name:"Seam in the north wall",
      placement:{kind:"point",verified:true,point:[.44,.06]},discoveryDC:15,
      text:"A narrow seam and a small hole give away a concealed door. Its latch lies on the far side.",
    },
  ],
};

export default {
  ...legacyBlueprint,scene:DUNGEON_LEVEL,mapId:DUNGEON_LEVEL,stealth:true,playable:true,
  parleys:["undertakers"],restPolicy:"securedRequired",restSpots:["08a"],restEncounter:"wayfarer-wdmm-wanderers",
  lighting:{...legacyBlueprint.lighting,regions:{"04f":"dim","04f:2":"dim","05a":"dim","05d":"dim","09b":"bright"}},
  props:[
    ...legacyBlueprint.props.filter(prop=>prop.id!=="north-stonework").map(prop=>({...prop,placement:{...prop.placement,
      point:point(82+prop.placement.point[0]*8,106+prop.placement.point[1]*8)}})),
    ...dungeonPuzzleProps(point),
    ...secretDoors.map(({from,to,previousRow,...door})=>({...door,kind:"secretDoor",
      placement:{kind:"wall",verified:true,from:point(...from),to:point(...to)}})),
    {id:"demon-reliefs",kind:"inspection",name:"Carved demons",
      placement:{kind:"point",verified:true,point:point(65.5,114.5)},
      text:"The carvings depict different kinds of demons. Their eyes face the passage rather than each other."},
    {id:"reliefs-skeleton",kind:"inspection",name:"Kenku skeleton",
      placement:{kind:"point",verified:true,point:point(63.5,117.5)},
      text:"The skeleton's outstretched arm points to the nalfeshnee carving on the south wall."},
    {id:"slanted-statue",kind:"inspection",name:"Sahuagin statue",
      placement:{kind:"point",verified:true,point:point(65.5,127.5)},light:{bright:0,dim:10,color:"#a567cd"},
      text:"The statue's head has been partly unscrewed. Wax is visible in a hollow beneath it."},
    {id:"slanted-water",kind:"inspection",name:"Standing water",placement:{kind:"room",regionId:SLANTED_AREA},
      text:"The foul water deepens toward the west end of the chamber."},
    {id:"pillar-warning",kind:"inspection",name:"Scored warning",
      placement:{kind:"point",verified:true,point:point(53.5,119.5)},
      text:"Someone carved a warning into the stone and pointed it toward the southern passage."},
    {id:"grell-bones",kind:"inspection",name:"Gnawed bones",placement:{kind:"room",regionId:GRELL_AREA},
      text:"Gnawed bones fill the alcoves. Some match goblins, while others look like the remains of gricks."},
    {id:"refuge-coffin",kind:"inspection",name:"Cobwebbed coffin",
      placement:{kind:"point",verified:true,point:point(74.5,81.5)},
      text:"A wooden coffin sits on a stone slab. There’s a small hole in the footboard, and the lid has no lock."},
    {id:"bone-throne",kind:"inspection",name:"Bone throne",
      placement:{kind:"point",verified:true,point:point(51.5,66.5)},
      text:"Carved snakes form the armrests. The velvet seat has a hinge along its back edge."},
  ],
  hooks:[
    {event:"ready",handler:"undermountain-sentries"},
    {event:"ready",handler:"undermountain-floor-one"},
    {event:"combatStart",handler:"undermountain-sentries"},
    {event:"combatStart",handler:"undermountain-floor-one"},
    {event:"step",handler:"undermountain-grells"},
    {event:"approach",handler:"undermountain-sentries"},
    {event:"actions",handler:"undermountain-floor-one"},
    ...['actions','use','step','doorOpened','altitude'].map(event=>({event,handler:'undermountain-puzzles'})),
    {event:"step",handler:"undermountain-floor-one"},
    {event:"use",handler:"undermountain-floor-one"},
    {event:"defeated",handler:"undermountain-sentries"},
    {event:"defeated",handler:"undermountain-floor-one"},
    ...['ready','step','actions','use','damaged','defeated','doorOpened','combatStart','retreat','combatEnd']
      .map(event=>({event,handler:'undermountain-factions'})),
  ],
  triggers:[
    {id:"undertakers-plates",once:true,when:{event:"onPropUsed",prop:"undertakers-rigged-door"},do:[
      {type:"setFlag",key:UNDERTAKERS_ALARM,value:true},
      {type:"toastStory",title:"Breaking pottery",text:"A stack of old plates falls and shatters beyond the door."},
    ]},
  ],
};

// The chapter leaves wandering checks to the DM. The camp loop uses these
// two encounters from the chapter, with an hourly one-in-six check.
export const dungeonLevelWanderers={
  id:'wayfarer-wdmm-wanderers',caption:'Dungeon Level wanderers',intervalHours:1,faces:6,watchDC:13,
  chance:{faces:6,min:1,max:1},
  rows:[
    {min:1,max:3,text:'Three carrion crawlers approach the camp.',
      creatures:[{name:'Carrion Crawler',source:'MM',count:'3'}]},
    {min:4,max:6,text:'Two bickering goblins are looking for skulls.',neutral:true,
      creatures:[{name:'Goblin',source:'MM',count:'1',displayName:'Pibble'},
        {name:'Goblin',source:'MM',count:'1',displayName:'Groin'}]},
  ],
};
