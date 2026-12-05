// Source positions are on the 35 × 28 printed tavern grid.
const light=(x,y,bright,dim)=>({point:[(x+.5)/35,(y+.5)/28],bright,dim});
const floor=(id,file,ambient,sources,regions={})=>({
  version:1,module:'YPHub',scene:'/assets/yawning-portal/'+file+'.webp',mapId:'yp-'+id,
  lightingMode:'authored',lighting:{ambient,sources,regions},props:[],
});
export default [
  floor('first','1st-floor','dim',[light(20,21,20,40),light(6,7,15,30),light(28,13,15,30),light(7,17,15,30)],
    {entry:'bright',board:'bright',common:'bright',well:'bright'}),
  floor('second','2nd-floor','dim',[light(6,13,15,30),light(21,18,15,30),light(28,17,15,30)],{lodging:'bright'}),
  floor('third','3rd-floor','dim',[light(18,17,15,30),light(25,6,15,30),light(29,13,15,30)],{lodging:'bright'}),
  floor('cellar','cellar','dim',[light(8,5,15,30),light(6,8,15,30),light(6,13,10,20)]),
  floor('roof','roof','bright',[]),
];
