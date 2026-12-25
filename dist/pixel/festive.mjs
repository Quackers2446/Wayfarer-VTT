// Christmas pixel art, drawn here dot by dot: Santa, a reindeer off duty, and the hat everyone else borrows.
import * as THREE from './vendor/three.module.js';
const INK={r:'#c22f33',R:'#8f1f2a',w:'#f4f1ea',W:'#cfd3dc',s:'#eab08a',S:'#d8805f',k:'#1c1a22',g:'#e8bd4a',G:'#2f7a4c',
  b:'#8a5a37',B:'#60391f',t:'#c99a6a',c:'#e6d3b1',a:'#a8804a',A:'#7c5c34',n:'#3a2620'};

const SANTA=[
  '............ww............',
  '...........wwww...........',
  '..........rrww............',
  '........rrrrrr............',
  '......rrrrrrrrrr..........',
  '.....rrrrrrrrrrrr.........',
  '.....wwwwwwwwwwwwww.......',
  '.....WwwwwwwwwwwwwW.......',
  '......ssssssssssss....bb..',
  '......sksssssssksss..bbbb.',
  '.....wsSsssSSssssSw.bbbbbb',
  '.....wwwwwssSsswwwwbbbbbbb',
  '....wwwwwwwwwwwwwwwwbbbbbb',
  '...rwwwwwwwSSwwwwwwwrbbbbb',
  '..rrrwwwwwwwwwwwwwwrrrbbbb',
  '.rrrrRwwwwwwwwwwwwRrrrrbbb',
  '.rrrrRrwwwwwwwwwwrRrrrrbbb',
  '.rrrRrrrwwwwwwwwrrrRrrrBbb',
  '.wwwRrrrrwwwwwwrrrrRwwwBbb',
  '.GGGRrrrrrwwwwrrrrrRGGGBB.',
  '.GGGRrrrrrwwwwrrrrrRGGG...',
  '....kkkkkkkggkkkkkkk......',
  '....kkkkkkgkkgkkkkkk......',
  '....rrrrrrrwwrrrrrrr......',
  '....wwwwwwwwwwwwwwww......',
  '.....rrrrrr..rrrrrr.......',
  '.....rrrrrr..rrrrrr.......',
  '.....kkkkkk..kkkkkk.......',
  '....kkkkkkk..kkkkkkk......',
];
// Seen from the side, facing right. The second frame lowers the head to nose at the snow.
const DEER_UP=[
  '....................a...a.....',
  '...................a.a.a.a....',
  '...................a..a..a....',
  '....................aaaaa.....',
  '......................a.......',
  '.....................bAbb.....',
  '....................bbbbbb....',
  '....................bbbkbbb...',
  '...................bbbbbbbbbb.',
  '...................bbbbbcccnn.',
  '..................rbbbbccccn..',
  '..ww..............rrbbb.......',
  '.wwbbbbbbbbbbbbbbbbrrbc.......',
  '.wbbbbbbbbbbbbbbbbbbgrcc......',
  '..bbbbbbbbbbbbbbbbbbbgcc......',
  '..bbbbbbbbbbbbbbbbbbbccc......',
  '..bbbbbbbbbbbbbbbbbbbcc.......',
  '..Bbbbbbbbbbbbbbbbbbbc........',
  '...BBbttttttttttttbbb.........',
  '...bb.Bbb......bb.Bbb.........',
  '...bb..bb......bb..bb.........',
  '...bb..bb......bb..bb.........',
  '...bb..bb......bb..bb.........',
  '...nn..nn......nn..nn.........',
];
const DEER_GRAZE=[
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..ww..........................',
  '.wwbbbbbbbbbbbbbbbbrr.........',
  '.wbbbbbbbbbbbbbbbbbbrrb.......',
  '..bbbbbbbbbbbbbbbbbbbgbbb.....',
  '..bbbbbbbbbbbbbbbbbbbccbbbb...',
  '..bbbbbbbbbbbbbbbbbbbc..bbbb.a',
  '..Bbbbbbbbbbbbbbbbbbbc..bbbbaa',
  '...BBbttttttttttttbbb..bbkbbAa',
  '...bb.Bbb......bb.Bbb.bbbbba.a',
  '...bb..bb......bb..bbbbbccbaaa',
  '...bb..bb......bb..bbcccccn.a.',
  '...bb..bb......bb..bb.ccnn....',
  '...nn..nn......nn..nn.........',
];
const HAT=[
  '.........ww.',
  '........wwww',
  '.....rrrrww.',
  '....rrrrrr..',
  '...rrrrrrr..',
  '..rrrrrrrR..',
  '.rrrrrrrrR..',
  'wwwwwwwwwww.',
  'WWWWWWWWWWW.',
];

function paint(rows){
  const canvas=document.createElement('canvas'),width=Math.max(...rows.map(row=>row.length))+2;
  canvas.width=width;canvas.height=rows.length+2;
  const c=canvas.getContext('2d'),at=(x,y)=>INK[rows[y]?.[x]];
  // A one-dot dark line round the outside, so the figure reads against snow and lamplight alike.
  c.fillStyle='#171320';
  for(let y=-1;y<=rows.length;y++)for(let x=-1;x<width-1;x++){
    if(!at(x,y)&&(at(x-1,y)||at(x+1,y)||at(x,y-1)||at(x,y+1)))c.fillRect(x+1,y+1,1,1);
  }
  rows.forEach((row,y)=>[...row].forEach((mark,x)=>{if(INK[mark]){c.fillStyle=INK[mark];c.fillRect(x+1,y+1,1,1);}}));
  return canvas;
}
const cache=new Map();
/** A finished drawing: 'santa', 'reindeer', 'grazing' or 'hat'. */
export function festiveArt(name){
  let canvas=cache.get(name);
  if(!canvas)cache.set(name,canvas=paint({santa:SANTA,reindeer:DEER_UP,grazing:DEER_GRAZE,hat:HAT}[name]));
  return canvas;
}
/** Dots to a board square: Santa stands a head above the regulars. */
export const FESTIVE_DOTS={santa:26,reindeer:28,grazing:28};

// ---------- decorations that stand on the board ----------
const paints=new Map();
const lit=(colour,glows)=>{
  const id=colour+(glows?'!':'');
  if(!paints.has(id))paints.set(id,glows?new THREE.MeshBasicMaterial({color:colour}):new THREE.MeshLambertMaterial({color:colour,flatShading:true}));
  return paints.get(id);
};
const BULBS=[0xff5347,0x5fe07a,0xffd257,0x6ab8ff];
function part(group,geometry,material,x,y,z){
  const item=new THREE.Mesh(geometry,material);
  item.position.set(x,y,z);item.castShadow=!material.isMeshBasicMaterial;group.add(item);
  return item;
}
const bulb=()=>new THREE.OctahedronGeometry(.045);

/** A decorated fir with a star, and the presents round its foot. It fills one square. */
export function christmasTree(){
  const tree=new THREE.Group();
  part(tree,new THREE.CylinderGeometry(.07,.09,.3,6),lit(0x4a3022),0,.15,0);
  const tiers=[[.46,.62,.55],[.37,.56,.92],[.27,.5,1.26],[.17,.38,1.56]];
  tiers.forEach(([radius,height,y],tier)=>{
    part(tree,new THREE.ConeGeometry(radius,height,9),lit(tier%2?0x2f7a4c:0x276b45),0,y,0);
    const count=7-tier;
    for(let i=0;i<count;i++){
      const turn=i/count*Math.PI*2+tier,reach=radius*.72;
      part(tree,bulb(),lit(BULBS[(i+tier)%BULBS.length],true),Math.sin(turn)*reach,y-height*.22,Math.cos(turn)*reach);
    }
  });
  part(tree,new THREE.OctahedronGeometry(.13),lit(0xffe27a,true),0,1.86,0);
  for(const [x,z,size,paper,ribbon,turn] of [[-.3,.22,.24,0xc22f33,0xf4f1ea,.3],[.24,.3,.19,0x3d6fb0,0xe8bd4a,-.4],[-.05,.38,.15,0xe8bd4a,0xc22f33,.7],[.36,.02,.17,0x7a4aa0,0x5fe07a,.1]]){
    const gift=new THREE.Group();
    part(gift,new THREE.BoxGeometry(size,size*.8,size),lit(paper),0,size*.4,0);
    part(gift,new THREE.BoxGeometry(size*1.04,size*.82,size*.2),lit(ribbon),0,size*.4,0);
    part(gift,new THREE.BoxGeometry(size*.2,size*.82,size*1.04),lit(ribbon),0,size*.4,0);
    part(gift,new THREE.OctahedronGeometry(size*.2),lit(ribbon),0,size*.88,0);
    gift.position.set(x,0,z);gift.rotation.y=turn;tree.add(gift);
  }
  return tree;
}
// Wall pieces are built facing +z with the wall at z=0, one square wide.
export function wreath(){
  const group=new THREE.Group();
  part(group,new THREE.TorusGeometry(.2,.07,6,12),lit(0x2f7a4c),0,1.08,.07);
  for(let i=0;i<5;i++){const turn=i*1.257+.5;part(group,bulb(),lit(0xff5347,true),Math.sin(turn)*.2,1.08+Math.cos(turn)*.2,.14);}
  part(group,new THREE.BoxGeometry(.2,.08,.04),lit(0xc22f33),0,.86,.13);
  part(group,new THREE.BoxGeometry(.05,.16,.03),lit(0xc22f33),-.05,.76,.13).rotation.z=-.3;
  part(group,new THREE.BoxGeometry(.05,.16,.03),lit(0xc22f33),.05,.76,.13).rotation.z=.3;
  return group;
}
/** A swag of greenery and coloured lamps from one side of the square to the other. */
export function garland(seed=0){
  const group=new THREE.Group();
  for(let i=0;i<8;i++){
    const u=(i+.5)/8,sag=Math.sin(u*Math.PI)*.17,y=1.5-sag;
    part(group,new THREE.OctahedronGeometry(.085),lit(i%2?0x2f7a4c:0x276b45),u-.5,y,.07);
    if(i%2)part(group,bulb(),lit(BULBS[(seed+(i>>1))%BULBS.length],true),u-.5,y-.08,.1);
  }
  return group;
}
export function stockings(){
  const group=new THREE.Group();
  [-.28,0,.28].forEach((x,i)=>{
    const paper=lit([0xc22f33,0x2f7a4c,0x3d6fb0][i]),front=.5;
    part(group,new THREE.BoxGeometry(.11,.2,.05),paper,x,.98,front);
    part(group,new THREE.BoxGeometry(.16,.09,.05),paper,x+.03,.85,front);
    part(group,new THREE.BoxGeometry(.13,.05,.07),lit(0xf4f1ea),x,1.09,front);
  });
  return group;
}
/** Coloured lamps strung along a cabin's eave, `long` squares of them. */
export function fairyLights(long){
  const group=new THREE.Group();
  for(let i=0;i<=long*3;i++)part(group,new THREE.OctahedronGeometry(.07),lit(BULBS[i%BULBS.length],true),i/3,-Math.abs(Math.sin(i*Math.PI/6))*.09,0);
  return group;
}
