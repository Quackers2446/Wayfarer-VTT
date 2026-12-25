// Publish the installers to the public R2 bucket the download page links to. Each file replaces the old one only
// once all of it has arrived. They are too big for `wrangler r2 object put` (300 MiB), so they go up in pieces
// through a small Worker that exists only while this runs.
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {open} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=fileURLToPath(new URL('.',import.meta.url));
const bucket='wayfarer-downloads';
const files=['Wayfarer-mac-arm64.dmg','Wayfarer-mac-x64.dmg','Wayfarer-windows.exe','Wayfarer-linux.AppImage'];
const sizes=Object.fromEntries(files.map(file=>[file,statSync(here+'out/'+file).size]));
const PART=50*1024*1024;
const wrangler=(...args)=>execFileSync('npx',['wrangler',...args],{cwd:here+'..',encoding:'utf8',stdio:['ignore','pipe','pipe']});

if(!wrangler('r2','bucket','list').includes(bucket))wrangler('r2','bucket','create',bucket);

const temporary=mkdtempSync(join(tmpdir(),'wayfarer-release-')),config=join(temporary,'wrangler.json');
const token=randomBytes(32).toString('hex');
writeFileSync(config,JSON.stringify({name:'wayfarer-upload',main:here+'upload-worker.mjs',compatibility_date:'2026-01-01',workers_dev:true,
  r2_buckets:[{binding:'BUCKET',bucket_name:bucket}],vars:{TOKEN:token}}));

let endpoint;
async function call(file,query,body,method=body?'POST':'GET'){
  for(let attempt=1;;attempt++){
    try{
      const response=await fetch(endpoint+'/'+file+'?'+new URLSearchParams(query),{method,body,headers:{'x-upload-token':token},signal:AbortSignal.timeout(600000)});
      if(!response.ok)throw Error('HTTP '+response.status+' '+(await response.text()).slice(0,200));
      return await response.json();
    }catch(error){
      if(attempt===8)throw Error(file+': '+(error.cause?.message||error.message));
      await new Promise(resolve=>setTimeout(resolve,attempt*3000));
    }
  }
}

async function upload(file){
  const started=Date.now(),{uploadId}=await call(file,{action:'create'});
  const count=Math.ceil(sizes[file]/PART),parts=[],handle=await open(here+'out/'+file);
  let next=0;
  async function worker(){
    while(next<count){
      const index=next++,piece=Buffer.alloc(Math.min(PART,sizes[file]-index*PART));
      await handle.read(piece,0,piece.length,index*PART);
      parts[index]=await call(file,{action:'part',uploadId,part:index+1},piece,'PUT');
      console.log(file+' piece '+(index+1)+' of '+count);
    }
  }
  try{await Promise.all([worker(),worker(),worker(),worker()]);}
  finally{await handle.close();}
  const {size}=await call(file,{action:'complete',uploadId},JSON.stringify(parts));
  if(size!==sizes[file])throw Error(file+' arrived as '+size+' bytes, not '+sizes[file]+'.');
  console.log(file+' uploaded in '+Math.round((Date.now()-started)/1000)+' s');
}

try{
  endpoint=wrangler('deploy','--config',config).match(/https:\/\/\S+\.workers\.dev/)?.[0];
  if(!endpoint)throw Error('The upload Worker did not get a workers.dev address.');
  for(const file of files)await upload(file);
}finally{
  if(endpoint)try{wrangler('delete','--config',config,'--force');}
  catch{console.log('Could not delete the upload Worker. Delete "wayfarer-upload" in the Cloudflare dashboard.');}
  rmSync(temporary,{recursive:true,force:true});
}
wrangler('r2','bucket','dev-url','enable',bucket,'--force');
console.log(wrangler('r2','bucket','dev-url','get',bucket).match(/https:\/\/\S+\.r2\.dev/)?.[0]);
