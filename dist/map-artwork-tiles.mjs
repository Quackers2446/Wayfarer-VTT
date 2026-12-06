// Decode only the high-detail tiles needed around the current view.
export function mapArtworkTiles(sources,onChange) {
  const {width,height,tileSize,scale,x,y,tiles}=sources;
  const bounds={x:-x/scale,y:-y/scale,width:width/scale,height:height/scale};
  const columns=Math.ceil(width/tileSize),rows=Math.ceil(height/tileSize);
  const cached=new Map(),failed=new Set(),loading=new Set();
  let desired=new Map(),shown=new Set(),revision=0;

  function loadNext() {
    for (const [id,tile] of desired) {
      if (loading.size>=4) return;
      if (cached.has(id) || failed.has(id) || loading.has(id)) continue;
      const image=new Image();
      loading.add(id);
      image.src=tiles+id+".webp";
      void image.decode().then(()=>{
        if (!desired.has(id)) return;
        cached.set(id,{...tile,image});
        if (cached.size>32) {
          const offscreen=[...cached.keys()].find(key=>!desired.has(key));
          cached.delete(offscreen ?? cached.keys().next().value);
        }
        if (shown.has(id)) {
          revision++;
          onChange();
        }
      }).catch(()=>failed.add(id)).finally(()=>{
        loading.delete(id);
        loadNext();
      });
    }
  }

  return {
    bounds,sourceWidth:width,sourceHeight:height,
    get revision() { return revision; },
    visible(view,destination,screenScale) {
      if (screenScale<.85) {
        desired.clear();
        shown.clear();
        return [];
      }
      const toX=value=>(value-destination.x)*width/destination.width;
      const toY=value=>(value-destination.y)*height/destination.height;
      const left=Math.floor(toX(view.left)/tileSize),top=Math.floor(toY(view.top)/tileSize);
      const right=Math.floor(toX(view.left+view.width)/tileSize),bottom=Math.floor(toY(view.top+view.height)/tileSize);
      const wanted=[];
      for (let row=Math.max(0,top-1);row<=Math.min(rows-1,bottom+1);row++) {
        for (let col=Math.max(0,left-1);col<=Math.min(columns-1,right+1);col++) {
          const centerDistance=Math.abs(col-(left+right)/2)+Math.abs(row-(top+bottom)/2);
          const visible=col>=left && col<=right && row>=top && row<=bottom;
          wanted.push({id:col+"-"+row,x:col*tileSize,y:row*tileSize,visible,centerDistance});
        }
      }
      wanted.sort((a,b)=>Number(b.visible)-Number(a.visible) || a.centerDistance-b.centerDistance);
      // Bound the active set as well as the cache, including on very large displays.
      desired=new Map(wanted.slice(0,32).map(tile=>[tile.id,tile]));
      shown=new Set([...desired.values()].filter(tile=>tile.visible).map(tile=>tile.id));
      loadNext();
      const visibleTiles=[];
      for (const id of desired.keys()) {
        const tile=cached.get(id);
        if (!tile) continue;
        cached.delete(id);
        cached.set(id,tile);
        if (shown.has(id)) visibleTiles.push(tile);
      }
      return visibleTiles;
    },
  };
}
