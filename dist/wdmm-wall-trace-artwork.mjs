import {artworkDestination,gridGeometry} from './map-grid.mjs';
import {isDungeonOpening,undermountainMap} from './adventure-library/wdmm/dungeon-level.mjs';

export async function traceMapArtwork(art,map,artworkFit,options,{signal}={}) {
  const dest=artworkDestination(map,artworkFit,art.artworkBounds);
  const scan=art.detailTiles ? artworkDestination(map,artworkFit,art.detailTiles.bounds) : dest;
  const densityX=art.naturalWidth/dest.width, densityY=art.naturalHeight/dest.height;
  const left=Math.max(0,Math.round((scan.x-dest.x)*densityX));
  const top=Math.max(0,Math.round((scan.y-dest.y)*densityY));
  const right=Math.min(art.naturalWidth,Math.round((scan.x+scan.width-dest.x)*densityX));
  const bottom=Math.min(art.naturalHeight,Math.round((scan.y+scan.height-dest.y)*densityY));
  const clipWidth=right-left, clipHeight=bottom-top;
  if (clipWidth<=0 || clipHeight<=0) throw Error('The map artwork has no visible area to trace.');
  const scale=Math.min(1,1600/Math.max(clipWidth,clipHeight));
  const width=Math.max(1,Math.round(clipWidth*scale)), height=Math.max(1,Math.round(clipHeight*scale));
  const canvas=document.createElement('canvas');
  Object.assign(canvas,{width,height});
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.imageSmoothingQuality='high';
  context.drawImage(art,left,top,clipWidth,clipHeight,0,0,width,height);
  const {data}=context.getImageData(0,0,width,height);
  const bounds={x:dest.x+left/densityX,y:dest.y+top/densityY,width:clipWidth/densityX,height:clipHeight/densityY};
  // A published grid can move independently of the image. Search printed ink near the artwork's reference grid.
  const reference=isDungeonOpening(map) ? undermountainMap : map.sourceGrid ? {...map,...gridGeometry(map)} : map;
  const origin=reference.printedGrid ?? {x:reference.offsetX,y:reference.offsetY};
  const placement=artworkDestination(map,artworkFit);
  const paperGrid={x:placement.x+origin.x*placement.scale,y:placement.y+origin.y*placement.scale,
    width:(reference.cellWidth ?? reference.size)*placement.scale,height:(reference.cellHeight ?? reference.size)*placement.scale};
  const geometry={cellWidth:map.cellWidth ?? map.size,cellHeight:map.cellHeight ?? map.size,
    offsetX:map.offsetX,offsetY:map.offsetY,floorRows:map.floorRows,
    regions:reference.regions.map(({points})=>({points:points.map(([x,y])=>[placement.x+x*placement.scale,placement.y+y*placement.scale])}))};
  const worker=new Worker(new URL('./wdmm-wall-trace-worker.mjs',import.meta.url),{type:'module'});
  try {
    return await new Promise((resolve,reject)=>{
      signal?.addEventListener('abort',()=>reject(signal.reason),{once:true});
      if (signal?.aborted) {reject(signal.reason);return;}
      worker.onmessage=({data:result})=>result.error ? reject(Error(result.error)) : resolve(result);
      worker.onerror=()=>reject(Error('The map artwork could not be traced.'));
      worker.postMessage({data,width,height,bounds,map:geometry,paperGrid,...options},[data.buffer]);
    });
  } finally {
    worker.terminate();
  }
}

export function wallReviewImages(art,map,artworkFit,cleanup) {
  const dest=artworkDestination(map,artworkFit,art.artworkBounds);
  const cw=map.cellWidth ?? map.size,ch=map.cellHeight ?? map.size;
  const artX=x=>map.offsetX+x*cw,artY=y=>map.offsetY+y*ch;
  const padding=1.75;
  const canvas=document.createElement('canvas');
  return cleanup.candidates.map(({id,box,start,end})=>{
    const left=artX(box[0]-padding),top=artY(box[1]-padding);
    const width=artX(box[2]+padding)-left,height=artY(box[3]+padding)-top;
    const scale=280/Math.max(width,height);
    const paneWidth=Math.ceil(width*scale),paneHeight=Math.ceil(height*scale);
    canvas.width=2*paneWidth+6;canvas.height=paneHeight;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#202725';ctx.fillRect(0,0,canvas.width,canvas.height);
    for (const offset of [0,paneWidth+6]) {
      ctx.save();ctx.beginPath();ctx.rect(offset,0,paneWidth,paneHeight);ctx.clip();
      ctx.drawImage(art,offset+(dest.x-left)*scale,(dest.y-top)*scale,dest.width*scale,dest.height*scale);
      if (offset) {
        ctx.strokeStyle='#45ffd4';ctx.lineWidth=1.5;ctx.beginPath();
        for (const {x1,y1,x2,y2} of cleanup.walls.slice(start,end)) {
          ctx.moveTo(offset+(artX(x1)-left)*scale,(artY(y1)-top)*scale);
          ctx.lineTo(offset+(artX(x2)-left)*scale,(artY(y2)-top)*scale);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    return {id,image:canvas.toDataURL('image/jpeg',.86)};
  });
}
