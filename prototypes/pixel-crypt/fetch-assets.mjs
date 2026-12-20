// Downloads 0x72's "16x16 Dungeon Tileset II" (CC0) from its itch.io page. Needs `unzip`.
// node prototypes/pixel-crypt/fetch-assets.mjs
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const PAGE='https://0x72.itch.io/dungeontileset-ii',ARCHIVE='0x72_DungeonTilesetII_v1.7';
const assets=join(dirname(fileURLToPath(import.meta.url)),'assets'),jar=new Map();
async function get(url,form){
  const response=await fetch(url,{method:form?'POST':'GET',body:form&&new URLSearchParams(form),
    headers:{'user-agent':'asset-fetch',cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}});
  for(const line of response.headers.getSetCookie()){const [pair]=line.split(';'),at=pair.indexOf('=');jar.set(pair.slice(0,at),pair.slice(at+1));}
  if(!response.ok)throw Error(response.status+' from '+url);
  return response;
}

const csrf_token=(await (await get(PAGE)).text()).match(/name="csrf_token" value="([^"]+)"/)[1];
const listing=(await (await get(PAGE+'/download_url',{csrf_token})).json()).url;
const id=(await (await get(listing)).text()).split('data-upload_id="').find(part=>part.includes(ARCHIVE+'.zip')).match(/^\d+/)[0];
const signed=(await (await get(PAGE+'/file/'+id+'?source=view_game&as_props=1',{csrf_token})).json()).url;
const work=await mkdtemp(join(tmpdir(),'tiles-'));
try{
  const zip=join(work,'tiles.zip');
  await writeFile(zip,Buffer.from(await (await get(signed)).arrayBuffer()));
  await mkdir(assets,{recursive:true});
  // Take only the two files the board reads, under names we choose.
  for(const [from,to] of [[ARCHIVE+'.png','dungeon.png'],['tile_list_v1.7','tiles.txt']])
    await writeFile(join(assets,to),execFileSync('unzip',['-p',zip,ARCHIVE+'/'+from],{maxBuffer:1<<24}));
  console.log('Saved the tileset to '+assets);
}finally{await rm(work,{recursive:true,force:true});}
