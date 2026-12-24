// A hand-built room for looking at raised ground: a gallery with a stair, a dais with a ramp, a mound
// with a steep scramble up it, and a shelf of rock with no way up yet. The same shape as a generated floor.
const COLS=16,ROWS=13;

const block=(x0,x1,z0,z1,cell)=>{
  const cells=[];
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)cells.push({x,z,...cell});
  return cells;
};

export function heightTestFloor(){
  const open=(x,z)=>x>0&&z>0&&x<COLS-1&&z<ROWS-1;
  const braziers=[[13,1],[2,3]];
  const grid=Array.from({length:ROWS},(_,z)=>Array.from({length:COLS},(_,x)=>
    !open(x,z)?'#':braziers.some(([bx,bz])=>bx===x&&bz===z)?'f':'.').join(''));
  return {
    id:'height-test',theme:'keep',seed:7,step:0,title:'Height test room',cols:COLS,rows:ROWS,grid,
    area:Array.from({length:ROWS},(_,z)=>Array.from({length:COLS},(_,x)=>open(x,z)?0:-1)),
    rooms:[{index:0,type:'fight',id:'height-hall',name:'The Tiered Hall',
      text:'A gallery runs along the far wall, a dais stands to one side, and a mound of broken stone rises in the corner.',
      x:1,z:1,w:COLS-2,d:ROWS-2,from:null,road:true}],
    halls:[],doors:[],
    props:braziers.map(([x,z])=>({kind:'brazier',x,z,room:0})),
    chests:[{id:'shelf-chest',room:0,x:14,z:4,gp:12,level:1}],
    climbs:[
      {id:'ladder',kind:'ladder',x:13,z:6,tx:13,tz:5},
      {id:'rope',kind:'rope',x:10,z:3,tx:10,tz:2},
      {id:'rock',kind:'rock',x:2,z:11,tx:2,tz:10,dc:10},
    ],
    foes:[
      {id:'gallery-skeleton',name:'Skeleton',cr:.25,nickname:'Gallery skeleton',room:0,x:11,z:2,leader:false},
      {id:'dais-zombie',name:'Zombie',cr:.25,nickname:'Dais zombie',room:0,x:10,z:7,leader:false},
    ],
    fights:[],start:[[8,10],[9,10],[7,10],[8,11]],scenes:[],
    platforms:[
      {kind:'gallery',name:'the gallery',room:0,cells:[
        ...block(4,14,1,2,{ft:10}),
        ...block(6,7,4,4,{ft:2.5,way:'n',kind:'stairs'}),
        ...block(6,7,3,3,{ft:7.5,way:'n',kind:'stairs'}),
      ]},
      {kind:'dais',name:'the dais',room:0,cells:[
        ...block(9,11,6,8,{ft:5}),
        ...block(8,8,7,7,{ft:2.5,way:'e',kind:'ramp'}),
      ]},
      {kind:'mound',name:'the mound',room:0,cells:[
        ...block(2,3,8,10,{ft:10}),
        ...block(4,4,9,9,{ft:7.5,way:'w',kind:'ramp',steep:true}),
        ...block(5,5,9,9,{ft:2.5,way:'w',kind:'ramp',steep:true}),
      ]},
      {kind:'shelf',name:'the rock shelf',room:0,cells:block(13,14,4,5,{ft:10})},
    ],
    sconces:[
      {x:2,z:1,dx:0,dz:-1},{x:9,z:1,dx:0,dz:-1},{x:1,z:6,dx:-1,dz:0},
      {x:14,z:8,dx:1,dz:0},{x:7,z:11,dx:0,dz:1},
    ],
    litter:[],
  };
}
