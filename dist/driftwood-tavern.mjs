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
//   J blackjack table   W roulette table
//   > < ^ v armchair facing that way   = couch facing the back wall   | couch facing left
const PLAN=[
  '#################',
  '#S....FHhHF.M..N#',
  '#K.B.....Q......#',
  '#S.Bs.>kkk<.....#',
  '#K.B.......CLLC.#',
  '#S.Bs..===..CC..#',
  '#K.B..P....P....#',
  '#S...C.....C..v|#',
  '#...CRC...CRC.k|#',
  '#O...C.....C..^|#',
  '#O.v..........sW#',
  '#O>k<......sss.W#',
  '#N.........JJJsW#',
  '#K....N...N....K#',
  '#################',
];

const cols=PLAN[0].length,rows=PLAN.length;
const props=[],grid=[],area=[];
const KINDS={K:'casks',S:'bottles',B:'counter',H:'hearth',h:'hearth',M:'mapboard',O:'books',F:'firewood',N:'plant',Q:'cat',P:'post',
  T:'table',J:'cardtable',W:'roulette',R:'roundtable',L:'longtable',k:'lowtable',C:'chair',s:'stool','>':'armchair','<':'armchair','^':'armchair',v:'armchair','=':'couch','|':'couch'};
// What a mark does to movement and sight, in the dungeon generator's own marks. The delve board hangs flat on the wall: its square stays walkable.
const RULES={K:'f',S:'f',B:'f',H:'f',h:'f',O:'f',F:'f',N:'f','>':'f','<':'f','^':'f',v:'f','=':'f','|':'f',T:'c',J:'c',W:'c',R:'c',L:'c',k:'c',P:'p'};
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
    // Low tables set side by side are one table.
    if(kind==='lowtable')prop.join={x:[PLAN[z][x-1]==='k',PLAN[z][x+1]==='k'],z:[PLAN[z-1]?.[x]==='k',PLAN[z+1]?.[x]==='k']};
    // Blackjack and roulette tables are each one long table.
    if(kind==='cardtable')prop.join={x:[PLAN[z][x-1]==='J',PLAN[z][x+1]==='J']};
    if(kind==='roulette')prop.join={z:[PLAN[z-1]?.[x]==='W',PLAN[z+1]?.[x]==='W']};
    // A couch is one piece of furniture across several squares: arms only where it stops.
    if(kind==='couch'){
      const [dx,dz]=FACING[mark],same=side=>PLAN[z+side*Math.abs(dx)]?.[x+side*Math.abs(dz)]===mark;
      prop.ends=[!same(-1),!same(1)];
    }
    if(kind==='chair')prop.facing=[[0,-1],[0,1],[-1,0],[1,0]].find(([dx,dz])=>TABLES.includes(PLAN[z+dz][x+dx]))??[0,1];
    props.push(prop);
  });
});
props.push({kind:'frontdoor',x:8,z:13},{kind:'frontdoor',x:4,z:13});

export const driftwoodFloor={
  version:1,revision:6,id:DRIFTWOOD,style:'tavern',seed:77,theme:'tavern',title:'Driftwood Tavern',cols,rows,grid,area,
  rooms:[{index:0,type:'entrance',name:'Driftwood Tavern',x:1,z:1,w:cols-2,d:rows-2,
    text:'Woodsmoke, lute strings and the smell of fresh bread. A brown-haired elf looks up from behind the bar and smiles as if she has been expecting you.'}],
  halls:[],doors:[],props,chests:[],foes:[],fights:[],litter:[],
  rugs:[
    {x:6,z:2,w:5,d:3,tone:'red'},{x:2,z:10,w:4,d:3,tone:'green'},{x:13,z:1,w:3,d:3,tone:'blue',round:true,design:'wheel'},
    {x:4,z:7,w:3,d:3,tone:'ochre',round:true,design:'rope'},{x:10,z:7,w:3,d:3,tone:'green',round:true,design:'compass'},{x:13,z:7,w:3,d:3,tone:'red'},
    {x:7,z:12,w:3,d:2,tone:'ochre'},{x:7,z:7,w:3,d:3,tone:'red',round:true,design:'rag'},{x:11,z:4,w:4,d:2,tone:'blue'},{x:10,z:10,w:6,d:3,tone:'green'},
  ],
  sconces:[{x:5,z:1,dx:0,dz:-1},{x:11,z:1,dx:0,dz:-1},{x:1,z:8,dx:-1,dz:0},{x:5,z:13,dx:0,dz:1},{x:11,z:13,dx:0,dz:1},{x:15,z:5,dx:1,dz:0},{x:15,z:11,dx:1,dz:0},{x:1,z:12,dx:-1,dz:0}],
  // Hung on the walls, and taken down with them when the camera looks past.
  decor:[
    {kind:'window',x:3,z:1,dx:0,dz:-1},{kind:'window',x:14,z:1,dx:0,dz:-1},{kind:'painting',x:4,z:1,dx:0,dz:-1},
    {kind:'net',x:2,z:1,dx:0,dz:-1},{kind:'shield',x:13,z:1,dx:0,dz:-1},{kind:'herbs',x:6,z:1,dx:0,dz:-1},{kind:'herbs',x:10,z:1,dx:0,dz:-1},{kind:'wheel',x:15,z:1,dx:0,dz:-1},
    {kind:'herbs',x:1,z:2,dx:-1,dz:0},{kind:'herbs',x:1,z:6,dx:-1,dz:0},{kind:'lantern',x:1,z:4,dx:-1,dz:0},{kind:'lantern',x:1,z:7,dx:-1,dz:0},{kind:'lantern',x:1,z:11,dx:-1,dz:0},{kind:'shield',x:1,z:12,dx:-1,dz:0},
    {kind:'window',x:1,z:3,dx:-1,dz:0},{kind:'window',x:1,z:5,dx:-1,dz:0},{kind:'painting',x:1,z:9,dx:-1,dz:0},
    {kind:'window',x:15,z:3,dx:1,dz:0},{kind:'window',x:15,z:9,dx:1,dz:0},{kind:'window',x:3,z:13,dx:0,dz:1},{kind:'window',x:13,z:13,dx:0,dz:1},{kind:'cardsign',x:12,z:13,dx:0,dz:1},
  ],
  start:[[8,12],[7,12],[9,12],[6,12],[10,12],[8,11],[7,11],[9,11]],
};

export const driftwoodMap=floorMap(driftwoodFloor,{
  module:'YPHub',key:DRIFTWOOD,id:DRIFTWOOD_ID,sceneId:'hub:driftwood',title:'Driftwood Tavern',caption:'Driftwood Tavern',
});

/** Where the delve board stands, and the front door out to the city. */
export const DELVE_BOARD={x:12,y:1};
/** The open book on the bar counter: the Ledger, the daily login calendar. */
export const BAR_LEDGER={x:3,y:3};
export const DRIFTWOOD_DOOR={x:8,y:13};
/** The back way out, down to Glasswater Vale. */
export const VALE_DOOR={x:4,y:13};
