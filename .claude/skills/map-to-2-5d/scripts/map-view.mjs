// Look at a flat map while writing its 2.5D plan. Needs Node 22+ and Google Chrome; installs nothing.
//
//   find NAME                      where a map is, how it is gridded, and its key
//   fetch IMAGE_PATH --dir DIR     download a 5etools map picture from where the game gets it
//   grid   <map> --out F.png       the picture ruled in plan units          [--crop x,y,w,h]
//   render <map> --out F.png       the map as the game stands it up in 2.5D [--at col,row] [--zoom N]
//                                  [--turn 0-7] [--reveal SQUARES] [--walls F.json]
//
// <map> is --image FILE with either --map NAME (from `find`) or --key KEY --square PX [--offset X,Y].
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {basename,dirname,extname,join,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../../../..'),dist=join(repo,'dist');
const [command,...rest]=process.argv.slice(2);
const flags={},words=[];
for(let i=0;i<rest.length;i++){
  if(!rest[i].startsWith('--')){words.push(rest[i]);continue;}
  const name=rest[i].slice(2),next=rest[i+1];
  flags[name]=next===undefined||next.startsWith('--')?true:rest[++i];
}
const numbers=value=>String(value).split(',').map(Number);
const fail=message=>{console.error(message);process.exit(1);};
const load=file=>import(pathToFileURL(join(dist,file)).href);

/** Every map that goes by `name`: the game's own, and those in the 5etools data beside the repository. */
async function find(name){
  const want=name.toLowerCase(),found=new Map();
  const matches=(...fields)=>fields.some(field=>field?.toLowerCase().includes(want));
  const {ypHubMaps,cragmawHideoutMap,trainingMap}=await load('encounters.mjs');
  const {sourceGrid,gridGeometry}=await load('map-grid.mjs');
  for(const map of [cragmawHideoutMap,trainingMap,...ypHubMaps])
    if(matches(map.key,map.title))found.set(map.key,{key:map.key,title:map.title,image:map.asset??null,width:map.width,height:map.height,
      cellWidth:map.cellWidth??map.size,cellHeight:map.cellHeight??map.size,offsetX:map.offsetX??0,offsetY:map.offsetY??0,
      cols:map.cols,rows:map.rows,walls:map.wallData?.walls?.length??0});
  const data=resolve(typeof flags.data==='string'?flags.data:join(repo,'../5etools-v2.41.2/data'));
  for(const folder of ['adventure','book']){
    const files=await readdir(join(data,folder)).catch(()=>[]);
    for(const file of files){
      const walk=node=>{
        if(!node||typeof node!=='object')return;
        if(node.type==='image'&&['map','mapPlayer'].includes(node.imageType)&&node.grid?.type==='square'&&node.grid.size&&node.width){
          const path=node.href?.path,key=path??node.id??node.title;
          if(key&&!found.has(key)&&matches(path,node.title))
            found.set(key,{key,title:node.title??basename(key),image:path??null,width:node.width,height:node.height,
              ...gridGeometry({width:node.width,height:node.height,sourceGrid:sourceGrid(node.grid)}),player:node.imageType==='mapPlayer'});
        }
        for(const value of Object.values(node))walk(value);
      };
      walk(JSON.parse(await readFile(join(data,folder,file),'utf8')));
    }
  }
  return [...found.values()];
}

if(command==='find'){
  if(!words[0])fail('find NAME');
  const list=await find(words.join(' '));
  if(!list.length)fail('No square-gridded map goes by that name. Use --key, --square and --offset.');
  for(const {key,title,image,cols,rows,cellWidth,offsetX,offsetY,width,height,walls,player} of list)
    console.log(JSON.stringify({key,title,image,cols,rows,cellWidth,offsetX,offsetY,width,height,walls,player}));
  process.exit(0);
}

if(command==='fetch'){
  const path=words.join(' '),parts=path.split('/');
  if(!path||typeof flags.dir!=='string'||parts.some(part=>!part||part==='.'||part==='..'))fail('fetch IMAGE_PATH --dir DIR');
  const encoded=parts.map(encodeURIComponent).join('/');
  for(const root of ['https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/','https://cdn.5e.tools/2024/img/']){
    const response=await fetch(root+encoded).catch(()=>null);
    if(!response?.ok||!response.headers.get('content-type')?.startsWith('image/'))continue;
    await mkdir(flags.dir,{recursive:true});
    const file=join(resolve(flags.dir),parts.at(-1));
    await writeFile(file,Buffer.from(await response.arrayBuffer()));
    console.log(file);process.exit(0);
  }
  fail('Neither source had that picture. Ask for the file.');
}

if(!['grid','render'].includes(command)||typeof flags.image!=='string'||typeof flags.out!=='string')
  fail('grid|render --image FILE (--map NAME | --key KEY --square PX [--offset X,Y]) --out F.png');

let given=null;
if(typeof flags.map==='string'){
  const list=await find(flags.map);
  given=list.find(map=>map.key===flags.map)??(list.length===1?list[0]:null);
  if(!given)fail(list.length?'Several maps match; give one key:\n'+list.map(map=>map.key).join('\n'):'No map goes by that name.');
}else if(typeof flags.key!=='string'||!(Number(flags.square)>0))fail('Give --map NAME, or --key KEY and --square PX.');

const CHROME=process.env.CHROME??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if(!existsSync(CHROME))fail('Google Chrome was not found. Set CHROME to its path.');

const TYPES={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png',
  '.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.svg':'image/svg+xml'};
const image=resolve(flags.image);
const server=createServer(async(request,response)=>{
  const path=decodeURIComponent(new URL(request.url,'http://local').pathname);
  if(path==='/__map-view'){response.writeHead(200,{'content-type':'text/html'});response.end('<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000">');return;}
  const file=path==='/__picture'?image:resolve(dist,'.'+path);
  if(path!=='/__picture'&&!file.startsWith(dist+sep)){response.writeHead(403).end();return;}
  try{
    const body=await readFile(file);
    response.writeHead(200,{'content-type':TYPES[extname(file).toLowerCase()]??'application/octet-stream'});response.end(body);
  }catch{response.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port;

const profile=await mkdtemp(join(tmpdir(),'map-view-'));
const chrome=spawn(CHROME,['--headless=new','--mute-audio','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1400,900','about:blank'],{stdio:'ignore'});
let ws=null;
async function close(){
  ws?.close();server.close();
  const gone=new Promise(done=>chrome.once('exit',done));chrome.kill();await gone;
  await rm(profile,{recursive:true,force:true,maxRetries:5}).catch(()=>{});
}
const sleep=ms=>new Promise(done=>setTimeout(done,ms));

try{
  let port=null;
  for(let i=0;i<100&&!port;i++){await sleep(150);port=(await readFile(join(profile,'DevToolsActivePort'),'utf8').catch(()=>'')).split('\n')[0]||null;}
  if(!port)throw Error('Chrome did not start.');
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
  await new Promise((done,no)=>{ws.onopen=done;ws.onerror=no;});
  let count=0;const waiting=new Map(),errors=[];
  ws.onmessage=({data})=>{
    const event=JSON.parse(data);
    if(event.method==='Runtime.exceptionThrown')errors.push(event.params.exceptionDetails.exception?.description??event.params.exceptionDetails.text);
    if(event.method==='Runtime.consoleAPICalled'&&event.params.type==='error')errors.push(event.params.args.map(arg=>arg.value??arg.description).join(' ').slice(0,400));
    waiting.get(event.id)?.(event);waiting.delete(event.id);
  };
  const send=(method,params={})=>new Promise((done,no)=>{
    const id=++count;waiting.set(id,event=>event.error?no(Error(event.error.message)):done(event.result));
    ws.send(JSON.stringify({id,method,params}));
  });
  const run=async expression=>{
    const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Page.enable');await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1400,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:base+'/__map-view'});await sleep(400);

  const setup=`
    const picture=new Image();picture.src='/__picture';await picture.decode();
    const given=${JSON.stringify(given)};
    const {sourceGrid,gridGeometry}=await import('/map-grid.mjs');
    let map=given;
    if(!map){
      const width=picture.naturalWidth,height=picture.naturalHeight,[offsetX,offsetY]=${JSON.stringify(numbers(flags.offset??'0,0'))};
      const grid=sourceGrid({size:${Number(flags.square)},offsetX,offsetY});
      map={key:${JSON.stringify(flags.key??'')},width,height,...gridGeometry({width,height,sourceGrid:grid})};
    }
    // The picture's own size in plan units: 64 to a square.
    const size=[map.width/map.cellWidth*64,map.height/map.cellHeight*64];`;

  if(command==='grid'){
    const data=await run(`(async()=>{${setup}
      const [x,y,w,h]=${JSON.stringify(flags.crop?numbers(flags.crop):null)}??[0,0,...size];
      const zoom=Math.min(4,1800/Math.max(w,h)),canvas=document.createElement('canvas');
      canvas.width=Math.round(w*zoom);canvas.height=Math.round(h*zoom);
      const c=canvas.getContext('2d');
      c.fillStyle='#000';c.fillRect(0,0,canvas.width,canvas.height);
      c.drawImage(picture,-x*zoom,-y*zoom,size[0]*zoom,size[1]*zoom);
      // Rule every square of the game's grid, and label as many as can be read.
      const left=map.offsetX/map.cellWidth*64,top=map.offsetY/map.cellHeight*64;
      const every=Math.max(1,Math.ceil(44/(64*zoom)));
      c.font='11px sans-serif';c.lineWidth=1;
      const word=(text,px,py)=>{c.fillStyle='#000c';c.fillRect(px,py,c.measureText(text).width+4,13);c.fillStyle='#fff';c.fillText(text,px+2,py+10);};
      for(const [axis,from,start,span] of [[0,left,x,w],[1,top,y,h]])
        for(let n=Math.ceil((start-from)/64);from+n*64<=start+span;n++){
          const at=(from+n*64-start)*zoom;
          c.strokeStyle=n%every?'#00e5ff40':'#00e5ffcc';
          c.beginPath();
          if(axis){c.moveTo(0,at);c.lineTo(canvas.width,at);}else{c.moveTo(at,0);c.lineTo(at,canvas.height);}
          c.stroke();
          if(!(n%every))word(String(Math.round(from+n*64)),axis?2:at+2,axis?at+2:2);
        }
      return canvas.toDataURL('image/png').split(',')[1];
    })()`);
    await writeFile(flags.out,Buffer.from(data,'base64'));
  }else{
    const walls=typeof flags.walls==='string'?JSON.parse(await readFile(flags.walls,'utf8')):null;
    const report=await run(`(async()=>{${setup}
      for(const href of ['/styles.css','/pixel/pixel.css']){const link=document.createElement('link');link.rel='stylesheet';link.href=href;document.head.append(link);}
      const {createPaintedPixelCamera,hasPaintedPlan}=await import('/pixel/view.mjs');
      if(!hasPaintedPlan(map))return {error:'No plan for '+map.key+' in dist/pixel/map-plans.mjs'};
      const wrap=document.createElement('div');wrap.style.cssText='position:fixed;left:0;top:0;width:1400px;height:900px';
      wrap.innerHTML='<div class="board-frame" style="width:100%;height:100%;position:relative"><div id="play-grid" style="width:100%;height:100%;position:absolute;inset:0"><canvas></canvas></div></div>';
      document.body.append(wrap);
      const frame=wrap.firstElementChild;let failed=false;frame.addEventListener('wayfarer:pixel-view-failed',()=>failed=true);
      const [col,row]=${JSON.stringify(flags.at?numbers(flags.at):null)}??[map.cols/2,map.rows/2];
      const drawing={...map,module:'map-view',picture};
      const camera=createPaintedPixelCamera(frame,null,drawing,{iso:true,zoom:${Number(flags.zoom??1)},target:[col,0,row],azimuth:${Math.PI/4+Number(flags.turn??0)*Math.PI/4}},()=>{},()=>{});
      await camera.waiting?.();await new Promise(done=>setTimeout(done,500));
      const reveal=${Number(flags.reveal??0)};
      let fog=null;
      if(reveal){
        const visible=new Set(),solid=(${JSON.stringify(walls)}??map.wallData)?.walls??[];
        const side=(ax,ay,bx,by,px,py)=>Math.sign((bx-ax)*(py-ay)-(by-ay)*(px-ax));
        const blocked=(x,y)=>solid.some(w=>w.blocksVision!==false&&side(col,row,x,y,w.x1,w.y1)!==side(col,row,x,y,w.x2,w.y2)&&side(w.x1,w.y1,w.x2,w.y2,col,row)!==side(w.x1,w.y1,w.x2,w.y2,x,y));
        for(let y=0;y<map.rows;y++)for(let x=0;x<map.cols;x++)if(Math.hypot(x+.5-col,y+.5-row)<=reveal&&!blocked(x+.5,y+.5))visible.add(x+':'+y);
        fog={visible,dim:new Set(),memory:{cols:0,rows:0,bytes:[]}};
      }
      camera.scene(drawing,{actors:[],markers:[],terrain:{},combatId:'map-view',elapsed:0,wallData:${JSON.stringify(walls)}??map.wallData},{fog,visible:null,markers:[],tokenPositions:new Map()});
      await new Promise(done=>setTimeout(done,2500));
      return failed?{error:'The 2.5D board did not start.'}:{cols:map.cols,rows:map.rows};
    })()`);
    if(report.error)throw Error(report.error+(errors.length?'\n'+errors.slice(0,5).join('\n'):''));
    const {data}=await send('Page.captureScreenshot',{format:'png'});
    await writeFile(flags.out,Buffer.from(data,'base64'));
    console.log('map is '+report.cols+' by '+report.rows+' squares');
  }
  if(errors.length)console.log(errors.slice(0,5).join('\n'));
  console.log(resolve(flags.out));
}catch(error){
  console.error(error.message);process.exitCode=1;
}finally{await close();}
