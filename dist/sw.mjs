// Service worker: keeps art, audio and animation on the player's machine once used.
// Pages, code and /api are never answered from here, so a deploy reaches people as before.
const STORE='wayfarer-assets-v1';
const LIST=new URL('version.json',location.href).href;
const saving=new Set();
// Adventure maps, monster portraits and spell clips from elsewhere are kept too, apart from the deploy's files.
const REMOTE='wayfarer-remote-art-v1',REMOTE_ORIGINS=['https://raw.githubusercontent.com','https://cdn.5e.tools'];
let list;

self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

self.addEventListener('fetch',event=>{
  const {request}=event,url=new URL(request.url);
  if(REMOTE_ORIGINS.includes(url.origin)){
    if(request.method==='GET'&&!request.headers.has('range')&&/\.(png|jpe?g|webp|webm)$/i.test(url.pathname))event.respondWith(remote(event,url));
    return;
  }
  if(url.origin!==location.origin)return;
  if(request.mode==='navigate'){list=readList();event.waitUntil(list);return;}
  if(request.method!=='GET'||!url.pathname.startsWith('/assets/'))return;
  event.respondWith(asset(event,url));
});

async function remote(event,url){
  try{
    const cache=await caches.open(REMOTE),saved=await cache.match(url.href);
    if(saved)return saved;
    const response=await fetch(url.href,{mode:'cors',credentials:'omit'});
    if(response.status===200)event.waitUntil(cache.put(url.href,response.clone()).catch(()=>{}));
    return response;
  }catch{return fetch(event.request);}
}

// The fingerprint of every asset in the current deploy. Offline, the last copy still applies.
async function readList(){
  try{
    const cache=await caches.open(STORE);
    try{
      const response=await fetch(LIST,{cache:'no-store'});
      if(response.ok){
        const copy=response.clone(),{assets}=await response.json();
        await cache.put(LIST,copy);
        await prune(cache,assets);
        return assets;
      }
    }catch{}
    const saved=await cache.match(LIST);
    return saved?(await saved.json()).assets:null;
  }catch{return null;}
}

// Drop files that the latest deploy changed or removed.
async function prune(cache,assets){
  for(const request of await cache.keys()){
    const url=new URL(request.url);
    if(url.pathname.startsWith('/assets/')&&assets[decodeURIComponent(url.pathname.slice(1))]!==url.searchParams.get('v'))await cache.delete(request);
  }
}

async function asset(event,url){
  let cache,key,saved;
  try{
    const hash=(await (list??=readList()))?.[decodeURIComponent(url.pathname.slice(1))];
    if(!hash)return fetch(event.request);
    cache=await caches.open(STORE);
    key=url.origin+url.pathname+'?v='+hash;
    saved=await cache.match(key);
  }catch{return fetch(event.request);}
  const range=event.request.headers.get('range');
  if(saved)return range?part(saved,range):saved;
  // A full disk must never stop the file from reaching the page.
  const keep=response=>cache.put(key,response).catch(()=>{});
  if(!range||range==='bytes=0-'){
    const response=await fetch(url.href,{cache:'no-cache'});
    if(response.status!==200)return response;
    event.waitUntil(keep(response.clone()));
    const size=Number(response.headers.get('content-length'));
    if(!range||!size||response.headers.has('content-encoding'))return response;
    const headers=new Headers(response.headers);
    headers.set('content-range','bytes 0-'+(size-1)+'/'+size);
    return new Response(response.body,{status:206,headers});
  }
  // A video or audio element asked for one piece: pass it on, and save the whole file behind it.
  if(!saving.has(key)){
    saving.add(key);
    event.waitUntil(fetch(url.href,{cache:'no-cache'}).then(response=>response.status===200&&keep(response))
      .catch(()=>{}).finally(()=>saving.delete(key)));
  }
  return fetch(event.request);
}

// Cut the requested piece out of a saved file.
async function part(saved,range){
  const blob=await saved.blob(),match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!match||!match[1]&&!match[2])return new Response(blob,{headers:saved.headers});
  const start=match[1]?Number(match[1]):Math.max(0,blob.size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(Number(match[2]),blob.size-1):blob.size-1;
  const headers=new Headers(saved.headers);
  if(start>end){
    headers.set('content-range','bytes */'+blob.size);
    headers.set('content-length','0');
    return new Response(null,{status:416,headers});
  }
  headers.set('content-range','bytes '+start+'-'+end+'/'+blob.size);
  headers.set('content-length',String(end-start+1));
  return new Response(blob.slice(start,end+1),{status:206,headers});
}
