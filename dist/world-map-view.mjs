// The world map as a party sees it: the drawing from world-map-art.js, with what is planned but not yet in
// the game taken out, fog over what nobody has walked, rumours of what lies further, and where the heroes are.
import './world-map-art.js';

const {draft,sceneSvg,esc}=globalThis.WayfarerMap;

/** Where things sit on the drawing. */
const BELLWATER={x:500,y:785},TOWN={x:500,y:1040},CROWN={x:470,y:190},KEEP={x:800,y:830};
/** The Count's country (march-map.mjs): where its places come on the drawing. */
const CRESSWELL={x:690,y:858},MARCH_ROAD={x:600,y:806};
/** The vale's rows where the south road starts and where the town begins (wilds-south.mjs). */
const ROAD_TOP=150,TOWN_TOP=208;
/** The far places, named over the fog until a party walks there. */
const FAR=[
  {place:'underdark',name:'The Underdark',x:160,y:726},
  {place:'forge',name:'Dragon’s Forge',x:825,y:562},{place:'hold',name:'The Broken Hold',x:175,y:385},
  {place:'frost',name:'The Frozen Reach',x:815,y:266},
];
/**
 * The regions past the Count's country (region-*.mjs). Walking into `seen` clears the fog in `holes`, draws the
 * region's own marks and opens the road that ends at `road`.
 */
const REGIONS=[
  {seen:'The Elderwood Cave',holes:[[343,666,70]],marks:['cave'],road:[345,668]},
  {seen:'The Cave Mouth',holes:[[310,700,90],[250,760,100]],marks:['cave'],tunnels:true},
  {seen:'The Under Way',holes:[[140,750,135]],marks:['darkgate'],tunnels:true},
  {seen:'The Ash Road',holes:[[815,600,110],[815,700,70]],marks:['volcano'],road:[825,575]},
  {seen:'The Stair Head',holes:[[175,400,120],[180,560,70]],marks:['ruin'],road:[175,400]},
  {seen:'The Snow Road',holes:[[815,285,120],[820,430,70]],marks:['spires'],road:[818,285]},
  {seen:'The Tarn Shore',holes:[[300,290,90],[640,250,90]],sealed:true},
];
/** Where a hero in one of those regions is marked. */
const AWAY={
  'the-deep-ways':{x:270,y:740,where:'the Deep Ways'},'the-underdark':{x:135,y:748,where:'the Underdark'},
  'the-ashlands':{x:825,y:565,where:'the Ashlands, under Dragon’s Forge'},'the-broken-hold':{x:175,y:388,where:'the Broken Hold'},
  'the-frozen-reach':{x:818,y:268,where:'the Frozen Reach'},'black-tarn':{x:470,y:250,where:'Black Tarn'},
};
/** What a walked place clears from the fog, and what it puts on the map. */
const FINDS={
  'The Broken Wagon':{x:540,y:935,name:'broken wagon'},
  'The Fairy Ring':{x:455,y:905,name:'fairy ring'},
  'Cresswell':{x:CRESSWELL.x,y:CRESSWELL.y,name:'Cresswell'},
  'The Old Chapel':{x:662,y:762,name:'old chapel'},
  'The Drowned Mill':{x:752,y:900,name:'drowned mill'},
  'Gibbet Cross':{x:752,y:752,name:'gibbet cross'},
  'Harrow’s Hut':{x:640,y:915,name:'a hedge hut'},
};
const LABELS=new Set(['Black Tarn','the Mere','the Silverrun','the Elderwood','the Greyback','the Salt Coast','seen from the start, sealed until the end']);

/** Planned things with nothing behind them yet. The far places are named over the fog instead. */
const UNBUILT=new Set(['side','find','chamber','badge','cave','darkgate','volcano','ruin','spires']);
/** The roads that can be walked: each has an end here. */
const OPEN_ENDS=[TOWN,{x:790,y:835}];

/** The drawing with only what there is to see in the game, for a party that has walked `places`. */
export function gameMap(places=[]){
  const doc=draft(),walked=REGIONS.filter(region=>places.includes(region.seen));
  const marks=new Set(walked.flatMap(region=>region.marks??[])),tunnels=walked.some(region=>region.tunnels);
  doc.items=doc.items.filter(item=>(!UNBUILT.has(item.kind)||marks.has(item.kind))&&
    (item.kind!=='label'||LABELS.has(item.name)));
  for(const item of doc.items)item.note='';
  // The view names these places itself, so that no name is under the fog or written twice.
  for(const item of doc.items)if(['castle','cave','darkgate','volcano','ruin','spires'].includes(item.kind))item.name='';
  if(!tunnels){
    doc.areas=doc.areas.filter(area=>area.kind!=='under');
    doc.paths=doc.paths.filter(path=>path.kind!=='tunnel');
  }
  // A road is open only if the game has somewhere along it to go.
  const ends=(path,x,y)=>path.pts.some(([u,v])=>Math.hypot(u-x,v-y)<40);
  for(const path of doc.paths){
    if(path.kind==='open'&&!OPEN_ENDS.some(end=>ends(path,end.x,end.y)))path.kind='locked';
    if(path.kind==='locked'&&walked.some(region=>region.road&&Math.hypot(path.pts.at(-1)[0]-region.road[0],path.pts.at(-1)[1]-region.road[1])<40))path.kind='open';
    if(path.kind==='sealed'&&walked.some(region=>region.sealed))path.kind='open';
  }
  return doc;
}

/** Where on the drawing a hero stands: `{x, y, where}`, or nothing if they are off this map. */
export function standing(actor,map){
  const scene=actor.sceneKey??map.key;
  if(AWAY[scene])return {...AWAY[scene]};
  if(scene==='driftwood-tavern')return {...BELLWATER,where:'the Driftwood, in Bellwater'};
  if(scene==='counts-march'&&Number.isInteger(actor.x)){
    if(actor.x>=85&&actor.y<55)return {...KEEP,where:'the Count’s country, by the Keep'};
    if(actor.x>=28&&actor.x<=66&&actor.y>=55&&actor.y<=88)return {...CRESSWELL,where:'Cresswell'};
    return actor.x<28?{...MARCH_ROAD,where:'the March Road'}:{x:736,y:826,where:'the Count’s country'};
  }
  if(scene!=='glasswater-vale'||!Number.isInteger(actor.y))return null;
  if(actor.y>=TOWN_TOP)return {...TOWN,where:'Thistledown'};
  if(actor.y>=ROAD_TOP){
    const t=(actor.y-ROAD_TOP)/(TOWN_TOP-ROAD_TOP);
    return {x:BELLWATER.x,y:Math.round(BELLWATER.y+30+t*200),where:'the South Road'};
  }
  return {...BELLWATER,where:'Bellwater and its country'};
}

const words=(x,y,text,{size=19,fill='#5a4c31',italic=true,weight=400,anchor='middle'}={})=>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" style="paint-order:stroke;stroke:#e9ddbb;stroke-width:5px;stroke-linejoin:round${italic?';font-style:italic':''}">${esc(text)}</text>`;

/**
 * The map for one party. `places` are the names it has walked into, `heroes` its actors and `cleared` the
 * delve places it has beaten. Returns the markup, the box to show and a line saying where they are.
 */
export function worldMapView({places=[],heroes=[],map,cleared=[]}){
  const seen=new Set(places),doc=gameMap(places);
  const holes=[[BELLWATER.x,BELLWATER.y,215],[CROWN.x,CROWN.y,175]];
  if(seen.has('The South Road'))holes.push([500,880,95]);
  if(seen.has('The Broken Wagon'))holes.push([525,940,80]);
  if(seen.has('The Fairy Ring'))holes.push([465,905,80]);
  const town=seen.has('Thistledown');
  if(town)holes.push([TOWN.x,TOWN.y+10,150],[500,950,95]);
  if(seen.has('The East Road')||seen.has('The March Road'))holes.push([590,800,90]);
  if(seen.has('The March Road'))holes.push([650,825,80]);
  if(seen.has('Cresswell'))holes.push([CRESSWELL.x+10,CRESSWELL.y,115]);
  for(const [place,spot] of Object.entries(FINDS))if(seen.has(place)&&spot.x>600)holes.push([spot.x,spot.y,70]);
  const keep=seen.has('The Keep Gate');
  if(keep)holes.push([KEEP.x,KEEP.y,110]);

  for(const region of REGIONS)if(seen.has(region.seen))holes.push(...region.holes);
  const out=[sceneSvg(doc)];
  // Fog over everything not yet walked.
  out.push('<mask id="world-seen"><rect x="-4000" y="-4000" width="9000" height="9000" fill="#fff"/><g filter="url(#soft)" fill="#000">'+
    holes.map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')+'</g></mask>'+
    '<rect x="-4000" y="-4000" width="9000" height="9000" fill="#c6b287" mask="url(#world-seen)"/>');
  for(const [place,find] of Object.entries(FINDS))if(seen.has(place))
    out.push(`<circle cx="${find.x}" cy="${find.y}" r="6" fill="#2f6f6a" stroke="#f4ead0" stroke-width="2.5"/>`+words(find.x,find.y+22,find.name,{size:15,fill:'#173f3b'}));
  for(const far of FAR){
    // Once walked, the name moves under the drawing of the place.
    const walked=seen.has({underdark:'The Under Way',forge:'The Ash Road',hold:'The Stair Head',frost:'The Snow Road'}[far.place]);
    const y=far.y+(walked?58:0);
    out.push(words(far.x,y,far.name,{size:22,fill:'#4a3b24',italic:false,weight:700}));
    const note=cleared.includes(far.place)?'its delve is won':walked?'':'not yet walked';
    if(note)out.push(words(far.x,y+22,note,{size:15}));
  }
  if(seen.has('The Cave Mouth'))out.push(words(300,712,'the Deep Ways',{size:15,fill:'#173f3b'}));
  if(!town)out.push(words(TOWN.x,TOWN.y,'“a village down the south road”'));
  // The Keep can be walked to: until somebody has, it is only a name to the east.
  out.push(words(KEEP.x+30,KEEP.y+45,'The Count’s Keep',{size:22,fill:'#4a3b24',italic:false,weight:700}));
  const note=cleared.includes('keep')?'its delve is won':keep?'':'east from Bellwater';
  if(note)out.push(words(KEEP.x+30,KEEP.y+66,note,{size:15}));

  // The party's marks, one for each spot somebody stands on.
  const spots=new Map();
  for(const hero of heroes){
    const spot=standing(hero,map);
    if(!spot)continue;
    const key=spot.x+':'+spot.y;
    if(!spots.has(key))spots.set(key,{...spot,names:[]});
    spots.get(key).names.push(hero.name);
  }
  for(const spot of spots.values())out.push(`<g transform="translate(${spot.x} ${spot.y-34})"><path d="M0 26C-6 14-15 8-15-3a15 15 0 1 1 30 0C15 8 6 14 0 26z" fill="#b8332a" stroke="#fff6e0" stroke-width="3"/><circle cy="-4" r="5" fill="#fff6e0"/></g>`+
    words(spot.x+20,spot.y-32,spot.names.join(', '),{size:18,fill:'#7d1f18',italic:false,weight:700,anchor:'start'}));
  const where=[...new Set([...spots.values()].map(spot=>spot.where))];
  return {markup:out.join(''),box:{x:-10,y:-20,w:1030,h:1200},
    line:where.length?'Your party is '+(where.length>1?'split between '+where.join(' and '):'in '+where[0]).replace('in the South Road','on the South Road')+'.':'Your party is off the edge of this map.'};
}
