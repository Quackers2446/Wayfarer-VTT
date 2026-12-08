// node scripts/build-adventure-draft.mjs --module LMoP --map "Cragmaw Hideout" --out draft.json
// Optional: --data /path/to/5etools --dm dm.webp --player player.webp --overlay draft.png
// --roster writes starting creatures, treasure, and unresolved mentions without loading map artwork.
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {validEncounterDraft} from '../dist/adventure-schema.mjs';
import {automaticRoom} from '../dist/scene-data.mjs';
import {treasureEquipment} from '../dist/scene-treasure.mjs';

const {values:args}=parseArgs({options:{
  module:{type:'string'},map:{type:'string'},data:{type:'string'},out:{type:'string'},
  overlay:{type:'string'},dm:{type:'string'},player:{type:'string'},walls:{type:'string'},
  roster:{type:'boolean'},
}});
if (!args.module || !args.map || !args.out) throw Error('Use --module ID --map TITLE --out draft.json.');
const here=dirname(fileURLToPath(import.meta.url)),workspace=resolve(here,'../..');
async function findData() {
  if (args.data) return resolve(args.data);
  for (const entry of await readdir(workspace,{withFileTypes:true})) {
    if (entry.isDirectory() && /^5etools/i.test(entry.name)) return join(workspace,entry.name);
  }
  throw Error('Supply --data for an extracted 5etools release.');
}
function* walk(node) {
  if (!node || typeof node!=='object') return;
  if (!Array.isArray(node)) yield node;
  for (const child of Object.values(node)) yield* walk(child);
}
function* roomText(node) {
  if (typeof node==='string') yield node;
  else if (Array.isArray(node)) for (const child of node) yield* roomText(child);
  else if (node?.entries && node.type!=='image') yield* roomText(node.entries);
}
async function optionalRead(path) {
  try {return await readFile(path);} catch (error) {if (error.code!=='ENOENT') throw error;return null;}
}
async function imageBytes(dataRoot,path,override) {
  if (override) return readFile(override);
  if (!path) return null;
  return await optionalRead(join(dataRoot,'img',path)) ??
    await optionalRead(join(here,'map-bake','cache',path.replaceAll('/','__')));
}

const dataRoot=await findData();
const book=JSON.parse(await readFile(join(dataRoot,'data','adventure','adventure-'+args.module.toLowerCase()+'.json')));
const entries=[...walk(book)];
const maps=entries.filter(entry=>entry.imageType==='map' && entry.mapRegions?.length &&
  [entry.title,entry.href?.path].some(text=>text?.toLowerCase().includes(args.map.toLowerCase())));
const map=maps.find(entry=>entry.title?.toLowerCase()===args.map.toLowerCase()) ?? (maps.length===1 ? maps[0] : null);
if (!map) throw Error('Choose one exact DM map title or path.');
if (args.roster) {
  const mappedIds=new Set(map.mapRegions.map(region=>region.area));
  const baseItems=await optionalRead(join(dataRoot,'data','items-base.json'));
  const equipment=treasureEquipment(baseItems ? JSON.parse(baseItems).baseitem : undefined);
  const rooms=[...mappedIds].map(id=>{
    const entry=entries.find(item=>item.id===id && (item.entries || item.entry));
    if (!entry) throw Error('No source text found for mapped area '+id+'.');
    const {creatures,unresolvedCreatures,treasure,unresolvedTreasure}=automaticRoom({
      id,entry:{...entry,entries:entry.entries ?? entry.entry},
    },mappedIds,{equipment});
    return {id,name:entry.name,creatures,unresolvedCreatures,treasure,unresolvedTreasure};
  });
  const output=resolve(args.out);
  await mkdir(dirname(output),{recursive:true});
  await writeFile(output,JSON.stringify({module:args.module,map:map.href.path,rooms},null,2)+'\n');
  const starting=rooms.filter(room=>room.creatures.length).length;
  const unresolved=rooms.filter(room=>room.unresolvedCreatures.length).length;
  const loot=rooms.filter(room=>room.treasure.length).length;
  const lootReview=rooms.filter(room=>room.unresolvedTreasure.length).length;
  console.log(`Found starting creatures in ${starting} areas and treasure in ${loot}. Review creature mentions in ${unresolved} areas and treasure in ${lootReview}. Wrote ${output}`);
  process.exit(0);
}
const player=entries.find(entry=>entry.imageType==='mapPlayer' && (entry.mapParent?.id ?? entry.mapParent)===map.id);
const [dmBytes,playerBytes,wallBytes]=await Promise.all([
  imageBytes(dataRoot,map.href.path,args.dm),imageBytes(dataRoot,player?.href?.path,args.player),
  optionalRead(args.walls ?? join(here,'../dist/assets/map-walls',args.module+'.json')),
]);
if (args.walls && !wallBytes) throw Error('The supplied wall file was not found.');
const minmax=number=>Math.max(0,Math.min(1,number));
const unit=([x,y])=>[minmax(x/map.width),minmax(y/map.height)];
const walls=(wallBytes ? JSON.parse(wallBytes).maps?.[map.href.path]?.walls ?? [] : []).map(
  ([x1,y1,x2,y2])=>[[minmax(x1),minmax(y1)],[minmax(x2),minmax(y2)]],
).filter(([a,b])=>a[0]!==b[0] || a[1]!==b[1]);
const distance=(a,b)=>Math.hypot((a[0]-b[0])*map.width,(a[1]-b[1])*map.height);
const midpoint=([a,b])=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
function nearestSegment(point,segments=walls) {
  let nearest=null,best=Infinity;
  const x=point[0]*map.width,y=point[1]*map.height;
  for (const [a,b] of segments) {
    const ax=a[0]*map.width,ay=a[1]*map.height,dx=(b[0]-a[0])*map.width,dy=(b[1]-a[1])*map.height;
    const u=minmax(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy));
    const gap=Math.hypot(x-ax-u*dx,y-ay-u*dy);
    if (gap<best) {nearest=[a,b];best=gap;}
  }
  return {nearest,gap:best};
}
const centers=map.mapRegions.map(region=>{
  const points=region.points.map(unit);
  const center=[0,1].map(axis=>points.reduce((sum,p)=>sum+p[axis],0)/points.length);
  return {id:region.area,center,points};
});
const cellPixels=Number(map.grid?.size?.width ?? map.grid?.size) || 150;
const candidates=[];
function add(kind,args,name,text) {
  const pin=args.point ?? midpoint([args.from,args.to]);
  if (candidates.length>=96 || candidates.some(entry=>entry.kind===kind &&
    distance(pin,entry.placement.point ?? midpoint([entry.placement.from,entry.placement.to]))<cellPixels*.35)) return;
  candidates.push({id:'draft-'+(candidates.length+1),kind,name,placement:{...args,verified:false},...(text ? {text} : {})});
}

// Room prose is only a hint. When cardinal direction is explicit, match that side of the room against baked walls.
for (const region of centers) {
  const source=entries.find(entry=>entry.id===region.id && entry.entries);
  if (!source) continue;
  const own={...source,entries:source.entries.filter(entry=>typeof entry==='string' || !entry?.id)};
  for (const text of roomText(own)) {
    if (/\b(?:pit trap|tripwire)\b/i.test(text) && /\b(?:middle|cent(?:er|re))\b/i.test(text)) {
      add('trap',{kind:'point',point:region.center},(source.name ?? 'Room')+' trap',
        'Room prose places a trap in the middle. Confirm its footprint and rules.');
    }
    if (!/\b(?:secret|hidden|concealed) doors?\b/i.test(text)) continue;
    const side=text.match(/\b(north(?:east|west)?|south(?:east|west)?|east|west)(?:ern)? (wall|corner)\b/i);
    let point=[...region.center],segments=walls;
    if (side) {
      const direction=side[1].toLowerCase();
      for (const [axis,negative,positive] of [[0,'west','east'],[1,'north','south']]) {
        const measures=region.points.map(pt=>pt[axis]);
        if (direction.includes(negative)) point[axis]=Math.min(...measures);
        if (direction.includes(positive)) point[axis]=Math.max(...measures);
      }
      if (side[2].toLowerCase()==='wall') {
        const axis=['north','south'].includes(direction)?1:0;
        segments=walls.filter(([a,b])=>{
          const across=Math.abs((b[axis]-a[axis])*(axis===0 ? map.width : map.height));
          const along=Math.abs((b[1-axis]-a[1-axis])*(axis===0 ? map.height : map.width));
          return along>across;
        });
      }
    } else {
      const target=centers.find(entry=>entry.id!==region.id && [...text.matchAll(/\{@area [^|]+\|([^|}]+)/g)]
        .some(tag=>tag[1]===entry.id));
      if (!target) continue;
      const joint=region.points.flatMap(a=>target.points.map(b=>({a,b,gap:distance(a,b)})))
        .sort((a,b)=>a.gap-b.gap)[0];
      if (!joint || joint.gap>cellPixels) continue;
      point=midpoint([joint.a,joint.b]);
    }
    const {nearest,gap}=nearestSegment(point,segments);
    if (nearest && gap<=cellPixels && !(/\bsee the\b/i.test(text) && !side && !/\blead/i.test(text))) {
      add('secretDoor',{kind:'wall',from:nearest[0],to:nearest[1]},(source.name ?? 'Room')+' secret door',
        side ? 'Prose suggests a secret door at the '+side[0].toLowerCase()+'.' :
          'Room prose names a neighboring area beyond a secret door.');
    }
  }
}

let sharp;
if (dmBytes && playerBytes || args.overlay) {
  try {sharp=createRequire(join(here,'map-bake','package.json'))('sharp');}
  catch {throw Error('Run npm ci in scripts/map-bake to enable image comparisons and overlays.');}
}
const width=1000,height=Math.round(width*map.height/map.width);
if (dmBytes && playerBytes) {
  const meta=await sharp(playerBytes).metadata();
  if (Math.abs(meta.width/meta.height-map.width/map.height)>.04) {
    console.warn('Player artwork aspect ratio differs. Image comparison was skipped.');
  } else {
    const gray=image=>sharp(image).resize(width,height,{fit:'fill'}).greyscale().toColourspace('b-w').removeAlpha().raw().toBuffer();
    const [dm,clean]=await Promise.all([gray(dmBytes),gray(playerBytes)]);
    const size=width*height,diff=new Uint8Array(size);
    for (let i=0;i<size;i++) if (Math.abs(dm[i]-clean[i])>57) diff[i]=1;
    // 5etools room number pips cluster around room interiors. Mask their likely positions.
    const pipRadius=Math.max(5,Math.round(cellPixels/map.width*width*.22));
    for (const {center} of centers) {
      const x=Math.round(center[0]*width),y=Math.round(center[1]*height);
      for (let row=Math.max(0,y-pipRadius);row<Math.min(height,y+pipRadius+1);row++) {
        diff.fill(0,row*width+Math.max(0,x-pipRadius),row*width+Math.min(width,x+pipRadius+1));
      }
    }
    for (let i=0;i<size;i++) {
      if (!diff[i]) continue;
      const connected=[i];diff[i]=0;
      let x=0,y=0;
      for (let cursor=0;cursor<connected.length;cursor++) {
        const p=connected[cursor],col=p%width,row=Math.floor(p/width);
        x+=col;y+=row;
        for (const next of [col>0 ? p-1 : -1,col<width-1 ? p+1 : -1,p-width,p+width]) {
          if (diff[next]) {diff[next]=0;connected.push(next);}
        }
      }
      if (connected.length<8 || connected.length>220) continue;
      const point=[x/connected.length/width,y/connected.length/height];
      const {nearest,gap}=nearestSegment(point);
      if (nearest && gap<cellPixels*.35) add('secretDoor',{kind:'wall',from:nearest[0],to:nearest[1]},
        'Wall contrast candidate','Compare DM and player artwork here before verifying.');
      else if (centers.some(({center})=>distance(point,center)<cellPixels*2.5)) add('trap',{kind:'point',point},
        'Floor contrast candidate','Check the map mark against room prose and enter the trap rules.');
    }
  }
} else console.warn('Only prose and wall topology were compared. Supply both images to enable artwork comparisons.');

const draft={version:1,module:args.module,scene:map.href.path,candidates};
if (!validEncounterDraft(draft)) throw Error('The generated draft did not pass encounter validation.');
await mkdir(dirname(resolve(args.out)),{recursive:true});
await writeFile(args.out,JSON.stringify(draft,null,2)+'\n');
if (args.overlay) {
  const svg=Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${candidates.map((entry,index)=>{
    const pin=entry.placement,point=pin.point ?? midpoint([pin.from,pin.to]);
    const x=point[0]*width,y=point[1]*height,color=entry.kind==='trap' ? '#ffb86c' : '#6ce6ff';
    return `<circle cx="${x}" cy="${y}" r="8" fill="#1c2422" stroke="${color}"/><text x="${x}" y="${y+3}" fill="${color}" font-size="8" text-anchor="middle">${index+1}</text>`;
  }).join('')}</svg>`);
  const background=dmBytes ? sharp(dmBytes).resize(width,height,{fit:'fill'}) :
    sharp({create:{width,height,channels:3,background:'#26332c'}});
  await mkdir(dirname(resolve(args.overlay)),{recursive:true});
  await background.composite([{input:svg}]).png().toFile(args.overlay);
}
console.log(`Wrote ${candidates.length} unverified candidate(s) for ${map.href.path}.`);
