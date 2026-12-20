// Serves the game on this computer only, for the board prototypes. The deployed game is not involved.
// node prototypes/iso-crypt/serve.mjs  →  http://127.0.0.1:5410/ (the 3D crypt), /dungeon (a random floor),
// /rooms (one room at a time), /pixel and /isopixel (the crypt in pixel art)
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {readFile,readdir,stat} from 'node:fs/promises';
import {extname,normalize,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=dirname(fileURLToPath(import.meta.url)),project=normalize(join(here,'../..')),game=join(project,'dist');
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.gltf':'model/gltf+json','.bin':'application/octet-stream','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml',
  '.woff2':'font/woff2','.wav':'audio/wav','.webm':'video/webm','.mp4':'video/mp4'};
const port=Number(process.env.PORT)||5410;

async function page(dungeon){
  const html=await readFile(join(game,'index.html'),'utf8');
  const entry=html.match(/<script type="module" src="(app\.mjs[^"]*)"><\/script>/);
  if(!entry)throw Error('dist/index.html no longer loads app.mjs the way this expects.');
  return html
    .replace('<head>','<head>\n  <meta name="app-entry" content="/'+entry[1]+'">\n  <script type="importmap">{"imports":{"three":"/prototypes/iso-crypt/vendor/three/build/three.module.js","three/addons/":"/prototypes/iso-crypt/vendor/three/examples/jsm/"}}</script>')
    .replace(entry[0],'<link rel="stylesheet" href="/prototypes/iso-crypt/board.css">\n  <script type="module" src="/prototypes/'+(dungeon?'dungeon':'iso-crypt')+'/game.mjs"></script>');
}
/** The 5etools download beside the project, which holds spell and monster text. */
async function archive(){
  const beside=join(project,'..'),name=(await readdir(beside)).filter(file=>/^5etools.*\.zip$/.test(file)).sort()[0];
  return name?{name,path:join(beside,name),size:(await stat(join(beside,name))).size}:null;
}

createServer(async(req,res)=>{
  const send=(status,body,type='text/plain')=>{res.writeHead(status,{'content-type':type,'cache-control':'no-store'});res.end(body);};
  try{
    const host=String(req.headers.host??'').split(':')[0];
    if(!['127.0.0.1','localhost'].includes(host)||req.headers['sec-fetch-site']==='cross-site')return send(403,'Forbidden');
    let path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(path.startsWith('/api/'))return send(503,'{"message":"Accounts and shared rooms need the Cloudflare worker."}','application/json');
    if(path==='/'||path==='/index.html'){
      const query=new URL(req.url,'http://localhost').searchParams;
      return send(200,await page(query.has('seed')||query.has('dungeon')||query.has('rooms')),types['.html']);
    }
    if(path==='/dungeon'){res.writeHead(302,{location:'/?dungeon#game'});return res.end();}
    if(path==='/rooms'){res.writeHead(302,{location:'/?rooms#game'});return res.end();}
    if(path==='/prototypes/iso-crypt/'){res.writeHead(302,{location:'/#game'});return res.end();}
    if(path==='/pixel'){res.writeHead(302,{location:'/?style=pixel#game'});return res.end();}
    if(path==='/isopixel'){res.writeHead(302,{location:'/?style=isopixel#game'});return res.end();}
    if(path==='/local-archive'){
      const found=await archive();
      if(!found)return send(404,'Not found');
      res.writeHead(200,{'content-type':'application/zip','content-length':found.size,'x-archive-name':found.name,'cache-control':'no-store'});
      return req.method==='HEAD'?res.end():createReadStream(found.path).pipe(res);
    }
    const root=path.startsWith('/prototypes/')?project:game;
    const file=normalize(join(root,path));
    if(!file.startsWith(root===game?game+'/':join(project,'prototypes')+'/'))return send(404,'Not found');
    const body=await readFile(file).catch(()=>null);
    return body?send(200,body,types[extname(file)]??'application/octet-stream'):send(404,'Not found');
  }catch(error){console.error(error);send(500,'Server error');}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
