// The Driftwood Tavern: the party's home between delves.
import {floorMap} from './floor-map.mjs';
import {DRIFTWOOD} from './hub-expeditions.mjs';

export {DRIFTWOOD};
export const DRIFTWOOD_ID='driftwood';
export const isDriftwood=map=>map?.key===DRIFTWOOD;
export const hubName=map=>isDriftwood(map)?'Driftwood Tavern':'Yawning Portal';

// Back walls (top row and left column) carry the tall things; the front is kept low so the room reads.
//   K casks   S bottle shelf   B bar counter   H hearth (h its lamp)   M delve board   O bookcase
//   F firewood   N potted plant   Q the cat   P post
//   T square table   R round table   L long table   k low table   C chair (faces its table)   s bar stool
//   > < ^ v armchair facing that way   = couch facing the back wall   | couch facing left
const PLAN=[
  '#################',
  '#S....FHhHF.M..N#',
  '#K.B.....Q......#',
  '#K.Bs.>.k.<.....#',
  '#K.B.......CLLC.#',
  '#K.Bs..===..CC..#',
  '#K.B..P....P....#',
  '#S...C.....C..v|#',
  '#...CRC...CRC.k|#',
  '#O...C.....C..^|#',
  '#O.v............#',
  '#O>k<......CRC..#',
  '#N..............#',
  '#K....N...N...KK#',
  '#################',
];

const cols=PLAN[0].length,rows=PLAN.length;
const props=[],grid=[],area=[];
const KINDS={K:'casks',S:'bottles',B:'counter',H:'hearth',h:'hearth',M:'mapboard',O:'books',F:'firewood',N:'plant',Q:'cat',P:'post',
  T:'table',R:'roundtable',L:'longtable',k:'lowtable',C:'chair',s:'stool','>':'armchair','<':'armchair','^':'armchair',v:'armchair','=':'couch','|':'couch'};
// What a mark does to movement and sight, in the dungeon generator's own marks.
const RULES={K:'f',S:'f',B:'f',H:'f',h:'f',M:'f',O:'f',F:'f',N:'f','>':'f','<':'f','^':'f',v:'f','=':'f','|':'f',T:'c',R:'c',L:'c',k:'c',P:'p'};
const FACING={'>':[1,0],'<':[-1,0],'^':[0,-1],v:[0,1],'=':[0,-1],'|':[-1,0]};
const TABLES='TRLk';
PLAN.forEach((line,z)=>{
  grid.push([...line].map(mark=>mark==='#'?'#':RULES[mark]??'.').join(''));
  area.push([...line].map(mark=>mark==='#'?-1:0));
  [...line].forEach((mark,x)=>{
    const kind=KINDS[mark];
    if(!kind)return;
    const prop={kind,x,z};
    // The hearth is three squares wide: a stone cheek at each outer end, the lamp in the middle.
    if(kind==='hearth')Object.assign(prop,{end:/h/i.test(line[x-1])?/h/i.test(line[x+1])?0:1:-1,lit:mark==='h'});
    if(FACING[mark])prop.facing=FACING[mark];
    // A couch is one piece of furniture across several squares: arms only where it stops.
    if(kind==='couch'){
      const [dx,dz]=FACING[mark],same=side=>PLAN[z+side*Math.abs(dx)]?.[x+side*Math.abs(dz)]===mark;
      prop.ends=[!same(-1),!same(1)];
    }
    if(kind==='chair')prop.facing=[[0,-1],[0,1],[-1,0],[1,0]].find(([dx,dz])=>TABLES.includes(PLAN[z+dz][x+dx]))??[0,1];
    props.push(prop);
  });
});
props.push({kind:'frontdoor',x:8,z:13});

export const driftwoodFloor={
  version:1,id:DRIFTWOOD,style:'tavern',seed:77,theme:'tavern',title:'Driftwood Tavern',cols,rows,grid,area,
  rooms:[{index:0,type:'entrance',name:'Driftwood Tavern',x:1,z:1,w:cols-2,d:rows-2,
    text:'Woodsmoke, lute strings and the smell of fresh bread. A brown-haired elf looks up from behind the bar and smiles as if she has been expecting you.'}],
  halls:[],doors:[],props,chests:[],foes:[],fights:[],litter:[],
  rugs:[
    {x:6,z:2,w:5,d:3,tone:'red'},{x:2,z:10,w:4,d:3,tone:'green'},{x:13,z:1,w:3,d:3,tone:'blue',round:true},
    {x:4,z:7,w:3,d:3,tone:'ochre',round:true},{x:10,z:7,w:3,d:3,tone:'ochre',round:true},{x:13,z:7,w:3,d:3,tone:'red'},
    {x:7,z:12,w:3,d:2,tone:'ochre'},{x:11,z:4,w:4,d:2,tone:'blue'},{x:11,z:10,w:3,d:3,tone:'green',round:true},
  ],
  sconces:[{x:5,z:1,dx:0,dz:-1},{x:11,z:1,dx:0,dz:-1},{x:1,z:8,dx:-1,dz:0},{x:5,z:13,dx:0,dz:1},{x:11,z:13,dx:0,dz:1},{x:15,z:5,dx:1,dz:0},{x:15,z:11,dx:1,dz:0},{x:1,z:12,dx:-1,dz:0}],
  // Hung on the walls, and taken down with them when the camera looks past.
  decor:[
    {kind:'window',x:3,z:1,dx:0,dz:-1},{kind:'window',x:14,z:1,dx:0,dz:-1},{kind:'painting',x:4,z:1,dx:0,dz:-1},
    {kind:'window',x:1,z:3,dx:-1,dz:0},{kind:'window',x:1,z:5,dx:-1,dz:0},{kind:'painting',x:1,z:9,dx:-1,dz:0},
    {kind:'window',x:15,z:3,dx:1,dz:0},{kind:'window',x:15,z:9,dx:1,dz:0},{kind:'window',x:3,z:13,dx:0,dz:1},{kind:'window',x:13,z:13,dx:0,dz:1},
  ],
  start:[[8,12],[7,12],[9,12],[6,12],[10,12],[8,11],[7,11],[9,11]],
};

export const driftwoodMap=floorMap(driftwoodFloor,{
  module:'YPHub',key:DRIFTWOOD,id:DRIFTWOOD_ID,sceneId:'hub:driftwood',title:'Driftwood Tavern',caption:'Driftwood Tavern',
});

/** Where the delve board stands, and the front door out to the city. */
export const DELVE_BOARD={x:12,y:1};
export const DRIFTWOOD_DOOR={x:8,y:13};
