// What hangs on the Driftwood's back wall once a place has been beaten: original heads on wooden shields,
// drawn here dot by dot.
import * as THREE from './vendor/three.module.js';
const INK={k:'#1c1a22',w:'#f4f1ea',W:'#b9bfcc',p:'#cfc4c8',P:'#9c8b96',r:'#c2382c',R:'#7f1f1f',y:'#f0c04c',Y:'#a9772a',
  v:'#8d63b8',V:'#57397d',l:'#c3a0e0',o:'#e0682c',i:'#a8e0ff',I:'#5f9fd0',g:'#7fd6c0',h:'#efe0b8',H:'#b7a274',G:'#4f8f32'};

const HEADS={
  // The Count: a widow's peak, red eyes and a very high collar.
  count:[
    '....kkkkkkkk....',
    '...kkkkkkkkkk...',
    '..kkkpkkkkpkkk..',
    '..kkppppppppkk..',
    'r.kppppppppppk.r',
    'rrpprrppprrpprrr',
    'Rr.pppppPppp.rRr',
    'Rr.ppppPPppp.rRr',
    'Rrr.pkkkkkkp.rrR',
    'RRr.pwppppwp.rRR',
    '.RRr.pppppp.rRR.',
    '..RRr.PPPP.rRR..',
    '...RRRrrrrRRR...',
  ],
  // The Mind Below: a drooping skull and four feelers.
  mind:[
    '.....vvvvvv.....',
    '...vvllllvvvv...',
    '..vllvvvvvvvvv..',
    '..vlvvvvvvvvvv..',
    '.vvvvVvvvvVvvvv.',
    '.vvwwwvvvvwwwvv.',
    '.VvwwwvvvvwwwvV.',
    '..VvvvvvvvvvvV..',
    '...vvVvvvvVvv...',
    '..vv.vv..vv.vv..',
    '..v..vv..vv..v..',
    '.Vv..V....V..vV.',
    '.V...VV..VV...V.',
  ],
  // Warlord Gorrak: a scowl, two tusks and a red hand's mark.
  warlord:[
    '.....kkkkkk.....',
    '...kkkkkkkkkk...',
    '..GGGGGGrrGGGG..',
    '..GGGGGrrrrGGG..',
    '.GGkkkGGGGkkkGG.',
    'GGGyrkGGGGkryGGG',
    '.GGGGGGGGGGGGG..',
    '..GGGkkGGkkGGG..',
    '..GGkkkkkkkkGG..',
    '...hGkrrrrkGh...',
    '...hhGGGGGGGhh..',
    '....hGGGGGGh....',
    '......GGGG......',
  ],
  // The Eye Beneath: one eye, and a little one on every stalk.
  watcher:[
    '.ww..ww..ww..ww.',
    '.wk..wk..kw..kw.',
    '..v..v....v..v..',
    '...v.vvvvvv.v...',
    '...vvllllvvvv...',
    '..vvwwwwwwwwvv..',
    '.vvwwwiiiiwwwvv.',
    '.vvwwwikkiwwwvv.',
    '.vvwwwiiiiwwwvv.',
    '..vvwwwwwwwwvv..',
    '..vvkkkkkkkkvv..',
    '...vvwkwkwkvv...',
    '.....vvvvvv.....',
  ],
  // Vexthorn: swept horns, a long green snout and a very white smile.
  wyrm:[
    '..............hh',
    '...........hhhH.',
    '.....hh..hhHH...',
    '......Hh.GGGG...',
    '.......GGGGGGG..',
    '....GGGGGGyyGGG.',
    '..GGGGGGGGykGGG.',
    '.GGGGGGGGGGGGGG.',
    'GkGGGGGGGGGGGGG.',
    'GGGGGGGGGGGGGG..',
    'wkwkwkwkGGGGGG..',
    '.kkkkkkk.GGGGG..',
    '..GGGGG..GGGGG..',
  ],
  // Old Smoulder: horns, a long red snout and a lazy yellow eye.
  dragon:[
    '.hh.............',
    '..Hhh...........',
    '...HHhh.hh......',
    '....rrrr..Hh....',
    '...rrrrrrr......',
    '..rrryyrrrr.....',
    '.RrrrykrrrrrrR..',
    '.Rrrrrrrrrrrrrr.',
    'RRrrrrrrrrrrrkr.',
    'RRrrrRRwRwRwRrr.',
    'RRRrrrRRRRRRR...',
    'oRRrrwrwrwrr....',
    '.oRRRrrrrrr.....',
  ],
  // The Long Winter: a white head under a spread of ice.
  // A crystal dragon: swept-back horns of glass and a ruby in the brow.
  prism:[
    'i..............i',
    'ii...l....l...ii',
    '.Ii..il..li..iI.',
    '..Ii.iiiiii.iI..',
    '...IiiiiiiiiI...',
    '...iiiirriiii...',
    '...iwkiiiikwi...',
    '...IiiiiiiiiI...',
    '....IiiiiiiI....',
    '.....giiiig.....',
    '.....gkiikg.....',
    '......gwwg......',
    '.......gg.......',
  ],
  winter:[
    'i..i........i..i',
    'ii.i..i..i..i.ii',
    '.Iiii.i..i.iiiI.',
    '..IIiii..iiiII..',
    '....IIiwwiII....',
    '.....wwwwww.....',
    '....wwwwwwww....',
    '...Wwiiwwiiww...',
    '...Wwwwwwwwww...',
    '....WwwwwwwW....',
    '.....WwwwwW.....',
    '......WkkW......',
    '.......WW.......',
  ],
  // The Iron Castellan: a flat-topped helm with nothing behind the slit.
  castellan:[
    '....WWWWWWWW....',
    '...WwwWWWWWWW...',
    '..WwWWWWWWWWWW..',
    '..WwWWWWWWWWWW..',
    '..kkkkkkkkkkkk..',
    '..kkkkrkkrkkkk..',
    '..WwWWWkkWWWWW..',
    '..WwWkWkkWkWWW..',
    '..WwWkWkkWkWWW..',
    '...WWWWkkWWWW...',
    '....WWWWWWWW....',
    '...yyyyyyyyyy...',
    '..yYYYYYYYYYYy..',
  ],
  // The Weeping Lady: a veil, and what runs down under it.
  widow:[
    '.....WWWWWW.....',
    '...WWwwwwwwWW...',
    '..WwwwwwwwwwwW..',
    '..WwwppppppwwW..',
    '.WwwppppppppwwW.',
    '.WwwpkkppkkpwwW.',
    '.WwwpkkppkkpwwW.',
    '.WwwpippppipwwW.',
    '.WwwpippppipwwW.',
    'WWwwpipkkpipwwWW',
    'WWwwppkkkkppwwWW',
    'W.WwwpkkkkpwwW.W',
    '...WWwWWWWwWW...',
  ],
  // The Brood Queen: fangs and a row of eyes.
  brood:[
    'k..............k',
    'kk....kkkk....kk',
    '.kk.kkVVVVkk.kk.',
    '..kkVVVVVVVVkk..',
    '...VrrVrrVrrV...',
    'kkkVrrVrrVrrVkkk',
    '..kVVrVVVVrVVk..',
    '.kkVVVVVVVVVVkk.',
    'kk.VVVVVVVVVV.kk',
    'k...VhhVVhhV...k',
    '.....hh..hh.....',
    '.....hh..hh.....',
    '......h..h......',
  ],
  // Old Tremor: plates and a great round bite.
  tremor:[
    '......HHHH......',
    '....HHhhhhHH....',
    '...HhhhhhhhhH...',
    '..HhykhhhhkyhH..',
    '..HhhhhhhhhhhH..',
    '.HHwwwwwwwwwwHH.',
    '.HwRRRRRRRRRRwH.',
    '.HwRRkkkkkkRRwH.',
    '.HwRRkkkkkkRRwH.',
    '.HwRRRRRRRRRRwH.',
    '.HHwwwwwwwwwwHH.',
    '..HHHhhhhhhHHH..',
    '....HHHHHHHH....',
  ],
  // The Slag Tyrant: a horned serpent head, still glowing.
  tyrant:[
    '.k............k.',
    '.kk..........kk.',
    '..kk.oooooo.kk..',
    '...koyyyyyyok...',
    '..ooyoooooyyoo..',
    '.ookkyoooykkooo.',
    '.ooykkoookkyooo.',
    '..oooooooooooo..',
    '...ooRooooRoo...',
    '...oowRRRRwoo...',
    '....owooooowo...',
    '.....owrrwo.....',
    '.......rr.......',
  ],
  // The Anvil Warden: its anvil, with the runes still lit.
  warden:[
    '................',
    '................',
    'WWWWWWWWWWWWWWW.',
    '.WwwwwwwwwwwWWWW',
    '..WWWWWWWWWWWWWW',
    '....WWWWWWWWWW..',
    '.....WoWyWoWW...',
    '.....WoWyWoW....',
    '......WWWWWW....',
    '......WWoWWW....',
    '.....WWWWWWWW...',
    '...WWWWWWWWWWWW.',
    '...kkkkkkkkkkkk.',
  ],
  // The Hollow Crown, broken but kept.
  crown:[
    '................',
    '.y.....y......y.',
    '.yy...yyy....yy.',
    '.yyy..yyy...yyy.',
    '.yyyyyyyyy.yyyy.',
    '.yyyyyyyk..yyyy.',
    '.yygyyyyk.yyvyy.',
    '.ygggyyyk.yvvvy.',
    '.yygyyyk..yyvyy.',
    '.yyyyyyk.yyyyyy.',
    '.YYYYYYk.YYYYYY.',
    '.YYYYYk..YYYYYY.',
    '................',
  ],
};
const WIDE=22,TALL=22;
function drawing(name){
  const canvas=document.createElement('canvas');canvas.width=WIDE;canvas.height=TALL;
  const c=canvas.getContext('2d');
  // The shield: straight sides, then in to a point, with a paler rim.
  const half=y=>y<13?10:Math.max(1,10-(y-12));
  for(let y=0;y<TALL;y++){
    const reach=half(y),edge=y===0||y===TALL-1||half(y+1)<reach-1;
    c.fillStyle='#2a1a12';c.fillRect(11-reach-1,y,reach*2+2,1);
    c.fillStyle=edge||y<2?'#9a6b3c':'#5c3a22';c.fillRect(11-reach,y,reach*2,1);
    c.fillStyle='#9a6b3c';c.fillRect(11-reach,y,1,1);c.fillRect(10+reach,y,1,1);
  }
  const rows=HEADS[name],left=Math.floor((WIDE-rows[0].length)/2),top=Math.floor((TALL-rows.length)/2)-1;
  const at=(x,y)=>INK[rows[y]?.[x]];
  c.fillStyle='#171320';
  for(let y=-1;y<=rows.length;y++)for(let x=-1;x<=rows[0].length;x++)
    if(!at(x,y)&&(at(x-1,y)||at(x+1,y)||at(x,y-1)||at(x,y+1)))c.fillRect(left+x,top+y,1,1);
  rows.forEach((row,y)=>[...row].forEach((mark,x)=>{if(INK[mark]){c.fillStyle=INK[mark];c.fillRect(left+x,top+y,1,1);}}));
  return canvas;
}

/** The head of one boss on its shield, facing +z with the wall at z=0, centred at height `y`. */
export function trophy(head,y=1.45){
  const texture=new THREE.CanvasTexture(drawing(head));
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=texture.minFilter=THREE.NearestFilter;texture.generateMipmaps=false;
  // A little light of its own, so it can be made out on the far wall at night.
  const item=new THREE.Mesh(new THREE.PlaneGeometry(.72,.72),
    new THREE.MeshLambertMaterial({map:texture,alphaTest:.5,emissive:0xffffff,emissiveMap:texture,emissiveIntensity:.38}));
  item.position.set(0,y,.09);
  const group=new THREE.Group();group.add(item);
  return group;
}
