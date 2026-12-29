// The world map's drawings and its first draft, shared by the game (dist/world-map-view.mjs) and the editor
// (prototypes/world-map.html). The editor is opened straight from disk, where modules cannot load, so this
// file has no imports or exports and hangs what it offers on globalThis.
(()=>{
'use strict';
const esc=value=>String(value??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let nextId=1;
const uid=()=>'i'+Date.now().toString(36)+(nextId++).toString(36);

// ---------- what can go on the map ----------
const INK='#3b3426';
const house=(x,y,w,roof)=>`<path d="M${x-w/2-2} ${y}l${w/2+2} ${-w*.55}l${w/2+2} ${w*.55}z" fill="${roof}" stroke="${INK}" stroke-width="1.5"/><rect x="${x-w/2}" y="${y}" width="${w}" height="${w*.55}" fill="#efe3c2" stroke="${INK}" stroke-width="1.5"/>`;
const peak=(h,fill,cap)=>{const w=h*.8,y=h*.4;return `<path d="M${-w} ${y}L0 ${y-h}L${w} ${y}" fill="${fill}" stroke="${INK}" stroke-width="1.6"/><path d="M0 ${y-h}L${w} ${y}L${w*.18} ${y}z" fill="#000" fill-opacity=".13"/>`+
  (cap?`<path d="M${-w*.3} ${y-h*.62}L0 ${y-h}L${w*.3} ${y-h*.62}l${-w*.14} -5l${-w*.14} 6l${-w*.16} -6z" fill="${cap}" stroke="${INK}"/>`:'');};
const pine=fill=>`<path d="M0 -15l9 17h-18z" fill="${fill}" stroke="${INK}"/><path d="M0 2v5" stroke="${INK}" stroke-width="2"/>`;
const diamond='<path d="M0 -8l8 8l-8 8l-8-8z" fill="#e9ddbb" stroke="'+INK+'" stroke-width="2"/>';

// group, label shown in the palette, drawing, name style, where the name sits below the point
const KINDS={
  town:{g:'Places',t:'Little town',style:'place',dy:65,hit:50,d:()=>house(-30,0,22,'#a4553a')+house(2,-18,22,'#8c4632')+house(32,2,22,'#a4553a')+house(-4,18,22,'#b0663f')},
  city:{g:'Places',t:'City',style:'place',dy:64,hit:60,d:()=>`<ellipse rx="62" ry="38" fill="#d8c79c" stroke="${INK}" stroke-width="2.5"/>`+[[-34,-2],[-12,-16],[16,-14],[36,0],[-18,14],[14,16],[0,0]].map(([x,y])=>house(x,y,14,'#a4553a')).join('')+`<path d="M-5 -15v-34l7-12l7 12v34z" fill="#efe3c2" stroke="${INK}" stroke-width="1.6"/>`},
  village:{g:'Places',t:'Village',style:'place',dy:40,hit:30,d:()=>house(-14,0,20,'#a4553a')+house(14,6,20,'#8c4632')},
  castle:{g:'Places',t:'Castle',style:'place',dy:45,hit:40,d:()=>`<path d="M-34 12v-44h10v8h8v-8h10v8h12v-8h10v8h8v-8h10v44z" fill="#b9b1a0" stroke="${INK}" stroke-width="2"/><path d="M-7 12v-16q7-10 14 0v16z" fill="${INK}"/>`},
  ruin:{g:'Places',t:'Ruin',style:'place',dy:55,hit:40,d:()=>`<path d="M-35 23v-40h14v10h12v-18l14 8v12h12v-22h16v50z" fill="#9c9482" stroke="${INK}" stroke-width="2"/><path d="M7 23l6-20l-4-12" fill="none" stroke="${INK}" stroke-width="2"/>`},
  cave:{g:'Places',t:'Cave mouth',style:'label',dy:-34,hit:30,d:()=>`<path d="M-27 16q3-42 27-42t27 42z" fill="#9d8e74" stroke="${INK}" stroke-width="2"/><path d="M-14 16q2-24 14-24t14 24z" fill="#1d1822"/>`},
  darkgate:{g:'Places',t:'Deep gate',style:'place',dy:36,hit:34,d:()=>`<path d="M-34 6q4-54 34-54t34 54z" fill="#8b7aa0" stroke="#1d1822" stroke-width="2"/><path d="M-18 6q2-30 18-30t18 30z" fill="#15111a"/>`},
  volcano:{g:'Places',t:'Volcano',style:'place',dy:56,hit:50,d:()=>peak(74,'#7a3f2e')+`<path d="M-13 -30q-10-20 6-28t4-28q24 14 12 30t2 26z" fill="#c9742f" stroke="${INK}" stroke-width="1.5"/>`},
  spires:{g:'Places',t:'Ice spires',style:'place',dy:58,hit:40,d:()=>[[-24,44],[2,62],[28,38]].map(([x,h])=>`<path d="M${x-11} 25l11 ${-h}l11 ${h}z" fill="#d7ecf2" stroke="#3b5560" stroke-width="2"/>`).join('')},
  crown:{g:'Places',t:'The Crown',style:'title',dy:112,hit:55,d:()=>`<g transform="translate(0 4)">${peak(96,'#4a4152','#d9cfe6')}</g><path d="M-32 -62l8-30l12 18l12-28l12 28l12-18l8 30z" fill="#e8c65a" stroke="${INK}" stroke-width="2"/>`},
  tower:{g:'Places',t:'Tower',style:'label',dy:36,hit:24,d:()=>`<path d="M-9 18v-34h18v34z" fill="#b9b1a0" stroke="${INK}" stroke-width="2"/><path d="M-13 -16l13-18l13 18z" fill="#6d6076" stroke="${INK}" stroke-width="2"/>`},
  shack:{g:'Places',t:'Shack',style:'label',dy:30,hit:22,d:()=>house(0,0,22,'#6b5638')+`<path d="M6 -10q-6-8 2-12t0-10" fill="none" stroke="#6a5c40" stroke-width="2"/>`},
  camp:{g:'Places',t:'Camp',style:'label',dy:30,hit:22,d:()=>`<path d="M-18 12l18-28l18 28z" fill="#c9a86a" stroke="${INK}" stroke-width="2"/><path d="M-5 12l5-14l5 14z" fill="${INK}"/>`},
  stones:{g:'Places',t:'Stones',style:'label',dy:30,hit:22,d:()=>[[-14,4,9,18],[0,-6,10,24],[15,6,8,14]].map(([x,y,w,h])=>`<rect x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" rx="3" fill="#a49c8b" stroke="${INK}" stroke-width="1.6"/>`).join('')},
  side:{g:'Markers',t:'Side delve',style:'marker',dy:24,hit:12,d:()=>diamond},
  find:{g:'Markers',t:'Something to find',style:'find',dy:23,hit:11,d:()=>'<circle r="6" fill="#2f6f6a" stroke="#f4ead0" stroke-width="2.5"/>'},
  badge:{g:'Markers',t:'Order number',style:'none',hit:18,d:item=>`<circle r="17" fill="#7d2f23" stroke="#f4ead0" stroke-width="3"/><text y="6" font-size="18" font-weight="700" fill="#fff6e0" text-anchor="middle">${esc(item.name||'1')}</text>`},
  chamber:{g:'Markers',t:'Cave chamber',style:'label',dy:34,hit:20,d:()=>'<ellipse rx="25" ry="17" fill="#7d6f8c" stroke="#1d1822" stroke-width="2"/>'},
  label:{g:'Markers',t:'Words only',style:'label',dy:5,hit:0,d:()=>''},
  pine:{g:'Scenery',t:'Trees',scenery:true,gap:22,hit:11,d:()=>pine('#5b7048')},
  darkpine:{g:'Scenery',t:'Dark trees',scenery:true,gap:22,hit:11,d:()=>pine('#5d5468')},
  frostpine:{g:'Scenery',t:'Frost trees',scenery:true,gap:26,hit:11,d:()=>pine('#8aa29a')},
  brown:{g:'Scenery',t:'Hills',scenery:true,gap:36,hit:18,d:()=>peak(38,'#b59f7a','#f4f0e6')},
  snow:{g:'Scenery',t:'Snow peaks',scenery:true,gap:30,hit:18,d:()=>peak(34,'#cfd6d8','#f4f0e6')},
  red:{g:'Scenery',t:'Red peaks',scenery:true,gap:34,hit:20,d:()=>peak(40,'#8a5b45')},
  grey:{g:'Scenery',t:'Grey peaks',scenery:true,gap:36,hit:18,d:()=>peak(38,'#8f846f')},
  great:{g:'Scenery',t:'Great peak',scenery:true,gap:60,hit:34,d:()=>peak(64,'#9d8e74','#f4f0e6')},
};
const PATHS={
  open:{t:'Open road',a:'stroke="#6b4a2a" stroke-width="6"'},
  locked:{t:'Locked road',a:'stroke="#6b4a2a" stroke-width="5" stroke-dasharray="2 12"'},
  sealed:{t:'Sealed road',a:'stroke="#7d2f23" stroke-width="5" stroke-dasharray="14 10"'},
  river:{t:'River',a:'stroke="#6f9aa6" stroke-width="12"'},
  tunnel:{t:'Tunnel',a:'stroke="#7d6f8c" stroke-width="17"'},
};
const AREAS={
  water:{t:'Lake / sea',fill:'#8fb3b4',edge:'#3b3426'},
  deep:{t:'Dark water',fill:'#4f6a78',edge:'#2c3a44'},
  under:{t:'Underground',fill:'#3a3244',edge:'#1d1822'},
  grass:{t:'Green land',fill:'#c6c98f',land:true},
  snowland:{t:'Snow land',fill:'#eef1ee',land:true},
  ash:{t:'Ash land',fill:'#c99a78',land:true},
  rock:{t:'Rocky land',fill:'#bdb095',land:true},
  shadow:{t:'Shadow land',fill:'#a99db0',land:true},
  moor:{t:'Dry land',fill:'#cdbb85',land:true},
};

// ---------- the starting draft ----------
function draft(){
  const items=[],paths=[],areas=[];
  const put=(kind,x,y,name='',note='')=>items.push({id:uid(),kind,x,y,size:1,name,note});
  const road=(kind,name,...pts)=>paths.push({id:uid(),kind,pts,name,note:''});
  const area=(kind,name,pts)=>areas.push({id:uid(),kind,pts,name,note:''});
  const blob=(kind,cx,cy,rx,ry)=>area(kind,'',Array.from({length:8},(_,i)=>[Math.round(cx+Math.cos(i*Math.PI/4)*rx),Math.round(cy+Math.sin(i*Math.PI/4)*ry)]));
  blob('snowland',770,250,230,160);blob('ash',870,560,170,150);blob('rock',180,390,190,160);blob('shadow',160,730,180,150);
  blob('moor',810,850,190,140);blob('grass',500,830,240,180);blob('grass',500,1060,250,125);
  area('water','the Salt Coast',[[1000,930],[930,975],[880,1030],[800,1070],[730,1135],[720,1180],[1000,1180]]);
  area('deep','Black Tarn',[[330,170],[400,85],[520,80],[640,130],[640,210],[560,275],[450,275],[345,240]]);
  area('water','the Mere',[[300,762],[345,730],[410,752],[418,800],[380,826],[304,810]]);
  road('river','the Silverrun',[560,270],[550,390],[560,500],[460,570],[430,660],[390,760]);
  road('river','',[370,812],[300,890],[230,960],[120,1020],[0,1060]);
  area('under','',[[70,655],[180,645],[300,655],[345,700],[300,800],[270,880],[160,905],[50,870],[25,765],[35,680]]);
  road('tunnel','',[338,668],[300,690],[272,728],[308,770],[282,808],[235,805],[215,838],[160,858],[128,830],[142,795],[130,755]);

  road('open','',[500,1030],[490,975],[520,920],[505,880],[488,840],[500,800]);
  road('open','',[510,795],[590,800],[690,860],[790,835]);
  road('locked','',[815,810],[845,735],[805,660],[825,575]);
  road('locked','',[482,790],[420,740],[345,668]);
  road('locked','',[175,695],[140,600],[190,500],[175,400]);
  road('locked','',[835,540],[860,440],[790,360],[818,285]);
  road('sealed','',[200,370],[280,290],[395,220]);
  road('sealed','',[790,250],[710,275],[640,250],[550,215]);

  put('crown',470,190,'THE HOLLOW CROWN','Seen from the start, sealed until all five are done.');
  put('label',460,330,'seen from the start, sealed until the end');
  put('town',500,1040,'Thistledown','Start here. The Driftwood Tavern.');
  put('city',500,790,'BELLWATER','First great city: shops, the Colosseum.');
  put('castle',800,830,'The Count’s Keep','First region.');
  put('darkgate',130,746,'The Underdark');
  put('cave',343,666,'the cave mouth','Maze down to the Underdark. The Gnawed Ways are off to one side.');
  put('volcano',825,562,'Dragon’s Forge');
  put('ruin',175,385,'The Broken Hold');
  put('spires',818,264,'The Frozen Reach');
  put('badge',748,800,'1');put('badge',80,712,'2');put('badge',755,558,'2');put('badge',120,368,'3');put('badge',752,252,'3');
  put('chamber',272,728);put('chamber',282,808);put('chamber',215,838);
  put('side',718,900,'Gallows Wood');put('side',868,907,'old silver mine');put('side',905,782,'chapel crypt');
  put('side',930,617,'slag town');put('side',770,455,'ash road');put('side',95,480,'quarry camp');put('side',268,364,'old beacon');
  put('side',905,332,'whaler’s hut');put('side',850,177,'ice stairs');put('side',218,704,'flooded gallery');
  put('side',282,808,'the long drop');put('side',70,815,'glow-cap farm');
  put('find',255,932,'witch’s shack','Remembers how you treated her.');put('find',592,912,'wrecked caravan');put('find',672,968,'fairy ring');
  put('find',628,752,'standing stones');put('find',640,808,'toll bandits');put('find',430,585,'hermit’s tower');
  put('find',520,455,'ferryman');put('find',706,488,'hot spring');put('find',712,378,'frozen traveller');
  put('find',108,272,'old battlefield');put('find',105,560,'hanging tree');
  put('label',355,853,'the Mere');put('label',575,640,'the Silverrun');put('label',905,1100,'the Salt Coast');put('label',392,132,'Black Tarn');
  put('label',372,940,'the Elderwood');put('label',330,570,'the Greyback');
  put('label',105,75,'a drowned belfry?');put('label',890,70,'here be giants?');put('label',85,1140,'the Glass Fen?');put('label',915,720,'the far hills?');

  [[300,215,'great'],[345,130,'great'],[650,125,'great'],[672,215,'great'],[420,70,'brown'],[560,68,'brown'],[290,305,'brown'],[660,318,'brown']].forEach(([x,y,k])=>put(k,x,y));
  // Scatter the woods and ranges the same way every time.
  let seed=7;const random=()=>(seed=(seed*48271)%2147483647)/2147483647;
  const taken=items.filter(i=>!KINDS[i.kind].scenery&&i.kind!=='label');
  const scatter=(kind,cx,cy,rx,ry,n)=>{
    const placed=[];
    for(let t=0;t<n*30&&placed.length<n;t++){
      const a=random()*6.283,d=Math.sqrt(random()),x=Math.round(cx+Math.cos(a)*rx*d),y=Math.round(cy+Math.sin(a)*ry*d);
      if(x<20||y<20||x>980||y>1160)continue;
      if(taken.some(i=>Math.hypot(x-i.x,(y-i.y)*1.2)<(KINDS[i.kind].hit>25?95:30)))continue;
      if(placed.some(p=>Math.hypot(x-p[0],y-p[1])<KINDS[kind].gap))continue;
      placed.push([x,y]);
    }
    placed.forEach(([x,y])=>put(kind,x,y));
  };
  scatter('brown',330,520,130,80,11);scatter('brown',690,440,130,60,8);scatter('snow',870,270,120,140,14);
  scatter('red',880,540,120,130,11);scatter('grey',100,340,110,130,9);scatter('pine',270,940,170,100,50);
  scatter('pine',690,990,100,80,20);scatter('pine',690,660,90,60,14);scatter('frostpine',720,250,130,100,16);
  scatter('darkpine',110,960,90,60,8);scatter('pine',480,420,90,70,10);
  return {version:1,items,paths,areas};
}

// ---------- drawing ----------
function smooth(pts,closed){
  if(pts.length<2)return '';
  const at=i=>closed?pts[(i+pts.length)%pts.length]:pts[Math.max(0,Math.min(pts.length-1,i))];
  let d=`M${pts[0][0]} ${pts[0][1]}`;
  for(let i=0;i<(closed?pts.length:pts.length-1);i++){
    const [a,b,c,e]=[at(i-1),at(i),at(i+1),at(i+2)];
    d+=`C${b[0]+(c[0]-a[0])/6} ${b[1]+(c[1]-a[1])/6} ${c[0]-(e[0]-b[0])/6} ${c[1]-(e[1]-b[1])/6} ${c[0]} ${c[1]}`;
  }
  return closed?d+'Z':d;
}
function inside([x,y],pts){
  let hit=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const [xi,yi]=pts[i],[xj,yj]=pts[j];
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit;
  }
  return hit;
}
const WRITE={place:[25,700,'#2d2619',''],title:[27,700,'#5a1f17','letter-spacing:2px'],label:[17,400,'#4a3f2b','font-style:italic'],
  marker:[16,400,'#4a3f2b','font-style:italic'],find:[15,400,'#173f3b','font-style:italic']};
function nameOf(doc,item){
  const kind=KINDS[item.kind];
  if(kind.style==='none'||!item.name)return '';
  const [size,weight,fill,style]=WRITE[kind.style];
  const spot=[item.x,item.y+kind.dy*item.size];
  const dark=doc.areas.some(a=>(a.kind==='under'||a.kind==='deep')&&inside(spot,a.pts));
  return `<text y="${kind.dy}" font-size="${size}" font-weight="${weight}" fill="${dark?'#fff4dc':fill}" text-anchor="middle" style="paint-order:stroke;stroke:${dark?'#3a3244':'#e9ddbb'};stroke-width:5px;stroke-linejoin:round;${style}">${esc(item.name)}</text>`;
}
const itemSvg=(doc,item)=>{
  const kind=KINDS[item.kind];
  return `<g data-id="${item.id}" transform="translate(${item.x} ${item.y}) scale(${item.size})">${
    kind.hit?`<circle r="${kind.hit}" fill="transparent"/>`:''}${kind.d(item)}${nameOf(doc,item)}</g>`;
};
/** The whole map as SVG markup. `editLand` lets the editor pick up the washes of land colour. */
function sceneSvg(doc,{editLand=false}={}){
  const out=['<defs><filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="26"/></filter></defs>',
    '<rect data-ground="1" x="-4000" y="-4000" width="9000" height="9000" fill="#e3d4ab"/>'];
  for(const a of doc.areas)if(AREAS[a.kind].land)
    out.push(`<path ${editLand?`data-id="${a.id}"`:'data-ground="1"'} d="${smooth(a.pts,true)}" fill="${AREAS[a.kind].fill}" fill-opacity=".55" filter="url(#soft)"/>`);
  const water=a=>`<path data-id="${a.id}" d="${smooth(a.pts,true)}" fill="${AREAS[a.kind].fill}" stroke="${AREAS[a.kind].edge}" stroke-width="2.5"/>`;
  const line=p=>`<g data-id="${p.id}" fill="none" stroke-linecap="round"><path d="${smooth(p.pts)}" stroke="transparent" stroke-width="20"/><path d="${smooth(p.pts)}" ${PATHS[p.kind].a}/>${
    p.kind==='tunnel'?`<path d="${smooth(p.pts)}" stroke="#e9ddbb" stroke-width="3" stroke-dasharray="3 9"/>`:''}</g>`;
  const items=list=>list.map(item=>itemSvg(doc,item));
  out.push(...doc.areas.filter(a=>a.kind==='water'||a.kind==='deep').map(water));
  out.push(...doc.paths.filter(p=>p.kind==='river').map(line));
  out.push(...items(doc.items.filter(i=>KINDS[i.kind].scenery).sort((a,b)=>a.y-b.y)));
  out.push(...doc.areas.filter(a=>a.kind==='under').map(water));
  out.push(...doc.paths.filter(p=>p.kind==='tunnel').map(line));
  out.push(...doc.paths.filter(p=>p.kind!=='river'&&p.kind!=='tunnel').map(line));
  // Chambers under everything else, numbers and words on top.
  const rank=i=>i.kind==='chamber'?0:i.kind==='label'?3:i.kind==='badge'?2:1;
  out.push(...items(doc.items.filter(i=>!KINDS[i.kind].scenery).sort((a,b)=>rank(a)-rank(b))));
  return out.join('');
}

globalThis.WayfarerMap={KINDS,PATHS,AREAS,draft,smooth,inside,sceneSvg,esc,uid};
})();
