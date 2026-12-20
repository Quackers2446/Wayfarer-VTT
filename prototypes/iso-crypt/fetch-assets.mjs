// Downloads the demo's free assets: CC0 textures and models from polyhaven.com, and three.js.
// Run once: node prototypes/iso-crypt/fetch-assets.mjs
import {mkdir,writeFile,cp,mkdtemp,rm,access} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {dirname,join,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url));
const headers={'User-Agent':'tabletop-prototype/0.1'};
const textures=['monastery_stone_floor','medieval_blocks_05','castle_wall_slates','rock_pitted_mossy'];
const models=['wine_barrel_01','wooden_crate_01','wooden_crate_02','treasure_chest',
  'brass_candleholders','wooden_candlestick','wooden_lantern_01','brass_goblets','brass_pot_01','antique_ceramic_vase_01',
  'ceramic_vase_02','jug_01','wooden_table_02','round_wooden_table_01','wooden_stool_01','wooden_bookshelf_worn',
  'kite_shield','antique_estoc','wooden_axe_03','gothic_statue','marble_bust_01','stone_fire_pit','wooden_bucket_01'];

const exists=path=>access(path).then(()=>true,()=>false);
async function json(url){const r=await fetch(url,{headers});if(!r.ok)throw Error(r.status+' '+url);return r.json();}
async function save(url,path){
  if(await exists(path))return;
  const r=await fetch(url,{headers});if(!r.ok)throw Error(r.status+' '+url);
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,Buffer.from(await r.arrayBuffer()));
}
// Include paths come from the service, so keep every one inside its own folder.
const inside=(root,name)=>{const path=normalize(join(root,name));if(!path.startsWith(root+'/'))throw Error('Unexpected path '+name);return path;};

for(const id of textures){
  const files=await json('https://api.polyhaven.com/files/'+id),folder=join(here,'assets/textures',id);
  for(const [map,name] of [['Diffuse','color'],['nor_gl','normal'],['arm','arm']])await save(files[map]['1k'].jpg.url,join(folder,name+'.jpg'));
  console.log('texture',id);
}
for(const id of models){
  const files=await json('https://api.polyhaven.com/files/'+id),folder=join(here,'assets/models',id);
  const gltf=files.gltf['1k'].gltf;
  await save(gltf.url,join(folder,'model.gltf'));
  for(const [name,file] of Object.entries(gltf.include??{}))await save(file.url,inside(folder,name));
  console.log('model',id);
}
const vendor=join(here,'vendor/three');
if(!await exists(join(vendor,'build/three.module.js'))){
  const work=await mkdtemp(join(tmpdir(),'three-'));
  const tarball=execFileSync('npm',['pack','three@0.187.0','--silent'],{cwd:work}).toString().trim().split('\n').at(-1);
  execFileSync('tar',['-xzf',tarball],{cwd:work});
  for(const part of ['build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils',
    'examples/jsm/postprocessing','examples/jsm/shaders','examples/jsm/math','LICENSE'])
    await cp(join(work,'package',part),join(vendor,part),{recursive:true});
  await rm(work,{recursive:true,force:true});
}
console.log('done');
