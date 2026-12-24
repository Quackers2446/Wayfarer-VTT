// Bring the PVFX Foundry sheets into the game: node scripts/import-pvfx.mjs <path to the pack's zip>
// The zip is data only. It is unzipped into a fresh temporary folder, checked, and nothing in it is run.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {copyFile,mkdir,mkdtemp,readFile,readdir,rm,lstat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import * as map from '../dist/pvfx-map.mjs';

const zip=process.argv[2];
if(!zip)throw Error('Usage: node scripts/import-pvfx.mjs <path to pvfx zip>');
const dist=fileURLToPath(new URL('../dist/',import.meta.url));
const out=join(dist,'assets','pvfx');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

const names=execFileSync('unzip',['-Z1',resolve(zip)],{maxBuffer:1<<26}).toString().split('\n').filter(Boolean);
const escapes=names.find(name=>name.startsWith('/')||name.includes('\\')||name.split('/').includes('..'));
if(escapes)throw Error('The zip has a path that leaves its folder: '+escapes);

const root=await mkdtemp(join(tmpdir(),'pvfx-'));
try{
  execFileSync('unzip',['-q',resolve(zip),'-d',root]);
  const inside=path=>{
    const full=resolve(root,path);
    if(!full.startsWith(root+sep))throw Error('Path leaves the pack: '+path);
    return full;
  };
  async function walk(folder){
    for(const entry of await readdir(folder,{withFileTypes:true})){
      const path=join(folder,entry.name);
      if((await lstat(path)).isSymbolicLink())throw Error('The pack holds a link: '+path);
      if(entry.isDirectory())await walk(path);
    }
  }
  await walk(root);
  const sums=(await readFile(inside('CHECKSUMS.sha256'),'utf8')).split('\n').filter(Boolean);
  for(const line of sums){
    const [,hash,path]=line.match(/^([0-9a-f]{64})\s+\*?(.+)$/)??[];
    if(!hash)throw Error('Bad checksum line: '+line);
    if(sha(await readFile(inside(path)))!==hash)throw Error('Checksum does not match: '+path);
  }
  const listed=new Set(sums.map(line=>line.slice(64).replace(/^\s+\*?/,'')));
  const pack=JSON.parse(await readFile(inside('pack.json'),'utf8'));

  // Every colour variant the mapping tables name, wherever they name it.
  const wanted=new Set();
  const visit=value=>{
    if(typeof value==='string'){if(/^[a-z]+\/[a-z0-9-]+@[a-z]+$/.test(value))wanted.add(value);}
    else if(value&&typeof value==='object')Object.values(value).forEach(visit);
  };
  visit(Object.values(map).filter(value=>typeof value==='object'));
  for(const suffix of Object.values(map.RARITY))if(suffix)wanted.add(map.UI.beam+suffix);
  for(const [,air] of map.PROP_AIR)for(const suffix of air.variants??[])if(suffix)wanted.add(air.id+suffix);
  for(const tint of Object.values(map.WARN_TINT))for(const shape of ['circle','line','cone'])wanted.add(map.WARN[shape]+'@'+tint);
  for(const tint of ['amber','cyan','violet','acid'])wanted.add(map.ZONE_EDGE+'@'+tint);

  await rm(out,{recursive:true,force:true});
  await mkdir(out,{recursive:true});
  const effects={},variants=[],files=[];
  async function take(source,name){
    if(!listed.has(source))throw Error('Sheet is not covered by the checksums: '+source);
    const target=join(out,name+'.png');
    await mkdir(dirname(target),{recursive:true});
    await copyFile(inside(source),target);
    files.push({file:'assets/pvfx/'+name+'.png',sha256:sha(await readFile(target))});
  }
  const known=new Set(pack.effects.map(effect=>effect.id));
  for(const effect of pack.effects){
    const {id,size,pivot,frames,frame_ms:ms,loop,impact_ms:impact,tags}=effect;
    if(!/^[a-z]+\/[a-z0-9-]+$/.test(id)||![...size,...pivot,frames,ms].every(Number.isFinite))throw Error('Odd entry: '+id);
    if(map.HELD_BACK[id])continue;
    await take(effect.artifacts.lit.grid.sheet,id);
    effects[id]=[size[0],size[1],pivot[0],pivot[1],frames,ms,loop?1:0,impact??-1,(tags??[]).join(' ')];
    for(const [variant,entry] of Object.entries(effect.variants??{})){
      if(!wanted.has(id+'@'+variant))continue;
      await take(entry.artifacts.lit.grid.sheet,id+'@'+variant);
      variants.push(id+'@'+variant);
    }
  }
  const missing=[...wanted].filter(id=>!variants.includes(id)&&!map.HELD_BACK[id.split('@')[0]]);
  if(missing.length)console.warn('Variants the tables name but the pack does not have:\n  '+missing.join('\n  '));

  await writeFile(join(dist,'pvfx-index.mjs'),
`// Written by scripts/import-pvfx.mjs from PVFX Foundry ${pack.version}; do not edit.
// id: [width, height, pivot x, pivot y, frames, ms a frame, loops, ms to the hit or -1, tags]
export const PVFX_VERSION=${JSON.stringify(pack.version)};
export const PVFX={
${Object.entries(effects).map(([id,entry])=>' '+JSON.stringify(id)+':'+JSON.stringify(entry)+',').join('\n')}
};
export const PVFX_VARIANTS=new Set(${JSON.stringify(variants.sort())});
`);
  await writeFile(join(out,'credits.json'),JSON.stringify({
    pack:'PVFX Foundry '+pack.version+' (lit grid sheets)',author:'PVFX Foundry',license:'CC0-1.0',
    toolkit:'pixelfx (MIT)',effects:known.size,copied:Object.keys(effects).length,variants:variants.length,
    files:files.sort((a,b)=>a.file.localeCompare(b.file)),
  },null,1)+'\n');
  await copyFile(inside('LICENSE.txt'),join(out,'LICENSE.txt'));
  console.log('Copied '+Object.keys(effects).length+' effects and '+variants.length+' colour variants of '+known.size+' to dist/assets/pvfx/.');
}finally{
  await rm(root,{recursive:true,force:true});
}
