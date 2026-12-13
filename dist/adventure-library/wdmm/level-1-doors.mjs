// Map 1 door symbols, in canonical five-foot cells.
export const laterSecretDoors = [
  {id:'acid-east',name:'Acid dome’s east door',from:[82,42],to:[82,44]},
  {id:'grick-west',name:'West watch-post panel',from:[88,134],to:[90,134]},
  {id:'grick-east',name:'East watch-post panel',from:[106,134],to:[108,134]},
  {id:'elemental-secret',name:'Guard room panel',from:[130,121],to:[130,123]},
  {id:'delvers-secret',name:'Panel behind the dwarf',from:[130,127],to:[130,129],obviousFrom:'east'},
  {id:'inverted-throne-door',name:'Northeast stone panel',from:[128,145],to:[130,145]},
  {id:'map-room-secret',name:'Map Room’s south door',from:[88,174],to:[90,174]},
  {id:'king-secret',name:'King’s Hall west door',from:[86,189],to:[86,191],obviousFrom:'west'},
].map(door=>({discoveryDC:15,text:'A fine seam outlines a hinged stone panel.',...door}));

export const laterDoors = [
  ['pillared-table','Door to the stone table',40,52,42,52],
  ['table-throne','Stone door',46,56,48,56],
  ['heroes-throne','Stone door',50,54,52,54],
  ['skull-door','Skull closet door',36,70,38,70],
  ['empty-thirteen','Stone door',59,62,61,62],
  ['acid-approach','Stone door',66,49,68,49],
  ['armory-entry','Armory door',74,54,76,54],
  ['axe-door','Door with an embedded axe',80,64,82,64],
  ['manticore-doors','Double doors',87,50,87,54],
  ['nimraith-west','Stone door',37,122,39,122],
  ['worg-post','Stone door',42,120,42,122],
  ['old-gate-north','Stone door',30,142,32,142],
  ['old-gate-east','Stone door',34,144,34,146],
  ['mage-east','Stone door',41,156,41,158],
  ['dig-west','Stone door',53,156,53,158],
  ['dig-east','Double doors',58,156,58,160],
  ['candle-closet','Closet door',39,164,41,164],
  ['elemental-west','West zigzag door',108,120,108,122],
  ['elemental-east','East zigzag door',136,118,136,120],
  ['grick-interior','Stone door',96,140,96,142],
  ['map-room-north','Stone door',86,164,88,164],
  ['map-room-east','Stone door',94,168,96,168],
  ['mimic-north','Stone door',111,166,113,166],
  ['mimic-west','Stone door',107,176,107,178],
  ['mimic-east','Stone door',117,176,117,178],
  ['stirge-door','Stone door',121,194,121,196],
].map(([key,label,x1,y1,x2,y2])=>({id:'wdmm-'+key,label,x1,y1,x2,y2,state:'closed'}));

export function secretDoorSegments(doors) {
  return doors.map(({from:[x1,y1],to:[x2,y2]})=>({x1,y1,x2,y2}));
}

// Merge collinear rock edges. Long faces need one sight segment even when
// many individual cells use the same edge for movement.
export function floorBoundary(rows,cols,height,doors) {
  const floor=(x,y)=>rows[y]?.some(([first,last])=>x>=first && x<=last) ?? false;
  const walls=[];
  const add=(vertical,edge,limit)=>{
    const pinned=doors.filter(door=>vertical ? door.x1===edge && door.x2===edge : door.y1===edge && door.y2===edge);
    let start=null;
    for (let i=0;i<=limit;i++) {
      const rock=i<limit && (vertical ? floor(edge-1,i)!==floor(edge,i) : floor(i,edge-1)!==floor(i,edge));
      const doorway=pinned.some(door=>vertical ? i>=door.y1 && i<door.y2 : i>=door.x1 && i<door.x2);
      if (rock && !doorway) start ??= i;
      else if (start!==null) {
        walls.push(vertical ? {x1:edge,y1:start,x2:edge,y2:i} : {x1:start,y1:edge,x2:i,y2:edge});
        start=null;
      }
    }
  };
  for (let x=0;x<=cols;x++) add(true,x,height);
  for (let y=0;y<=height;y++) add(false,y,cols);
  return walls;
}
