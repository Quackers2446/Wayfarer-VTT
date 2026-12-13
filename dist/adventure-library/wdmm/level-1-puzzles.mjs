// Point placements refer to the five-foot grid on Map 1.
export const dungeonObjects={
  sand:[86,110,'Disturbed sand','Metal glints just below some scuffed footprints.'],
  staff:[68,93,'Broken white staff','Two broken lengths of pale wood lie among the hobgoblin’s bones.'],
  fresco:[59,82,'Mountain fresco','Tiny dwarves work inside the caverns carved into the mountain.'],
  tub:[59,83,'Recessed stone tub','A bedroll lies inside the shallow tub.'],
  sword:[62,109,'Glowing longsword','The sword is wedged in a wooden stand. A severed hand lies below it.'],
  copperThrone:[45,75,'Copper throne and helm','The helm’s green patina matches the throne. Its visor is intact.'],
  falseMirrors:[{x:37,y:115},{x:43,y:118},{x:45,y:115}],
  stoneBox:[79,45,'Stone lockbox','A keyhole is cut into the lid. The statue keeps a tight grip on the box.'],
  deadMage:[39,148,'Manacled skeleton','The bloodstained words above the skeleton ask passersby to speak to it.'],
  arch:[30,144,'Ruined gate','The arch stands between a pair of pillars. Purple sparks are caught in cracks in the stone.'],
  mirrorGate:[83,164,'Wand-bearer mirror','The wizard on the frame points a wand toward the glass.'],
  harp:[75,149,'Harp carving','An inscription asks the reader to approach the harp with a face of bronze.'],
  portal:[147,181,'Misty doorway','The mist opens back onto the stone alcove.'],
  simulacrum:[148,177,'Halaster’s chair','An upside-down portrait of a wizard hangs above the high-backed chair.'],
  obelisk:[98,135,'Obelisk of the Eye','Old handprints cover the lower half of this carved stone.'],
  pit:[98,148,'Uneven floor','A hairline gap traces the edge of a square section of stone.'],
  throneAbove:[122,151,'Inverted throne','An axe rests beside the mummified figure. Gemstones catch the light in its eyes.'],
  wallMap:[86,166,'Undermountain relief','Three carved symbols stand out from the map: a flame-wreathed skull, a comet, and a tower.'],
  king:[91,191,'Two-Headed King','The dwarf king holds the haft of a stone warhammer. A second head protrudes from his shoulder.'],
  stairs:[84,193,'Stairs to the Arcane Chambers','Stone steps descend beneath the hall.'],
};

export function dungeonPuzzleProps(point) {
  const concealed={pit:15};
  const points=Object.entries(dungeonObjects).filter(([key])=>key!=='falseMirrors').map(([id,[x,y,name,text]])=>({
    id:id.replace(/[A-Z]/g,char=>'-'+char.toLowerCase()),name,text,kind:'inspection',
    placement:{kind:'point',point:point(x+.5,y+.5),verified:true},discoveryDC:concealed[id],
    ...(id==='sword' ? {light:{bright:0,dim:10}} : {}),
  }));
  return points;
}
