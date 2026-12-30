// Drawn over the board: spell areas, a ruler, the spot the DM points at, and, on the DM's screen, the frame
// showing what the players' screen is looking at, which can be dragged about and resized.
import {MAX_ACROSS,MIN_ACROSS,templateCells} from './table-mode.mjs';

const SVG='http://www.w3.org/2000/svg';
const WIDE=16/9;

/** `onView(view)` is told where the frame was left. */
export function createOverlay(onView){
  let svg=null,last=null,drag=null;

  const make=(tag,attributes,parent=svg)=>{
    const node=document.createElementNS(SVG,tag);
    for(const [key,value] of Object.entries(attributes))node.setAttribute(key,value);
    parent.append(node);
    return node;
  };
  function mount(){
    if(svg?.isConnected)return;
    svg=document.createElementNS(SVG,'svg');
    svg.setAttribute('class','tm-overlay');
    svg.addEventListener('pointerdown',down);
    svg.addEventListener('pointermove',move);
    for(const type of ['pointerup','pointercancel'])svg.addEventListener(type,up);
    document.body.append(svg);
  }
  const close=()=>{svg?.remove();svg=null;drag=null;last=null;};

  const spot=(surface,map,projection,x,y)=>projection.floor((map.offsetX ?? 0)+x*(map.cellWidth ?? map.size),(map.offsetY ?? 0)+y*(map.cellHeight ?? map.size));
  const points=list=>list.map(point=>point.x.toFixed(1)+','+point.y.toFixed(1)).join(' ');

  /** scene: {surface, map, areas, ping, ruler: [from, to], frame: view, brush: {cells, open | reach}, known(x, y)} */
  function draw(scene){
    last=scene;
    const {surface,map,areas=[],ping,ruler,frame,brush,known}=scene;
    const bounds=surface?.getBoundingClientRect();
    const projection=bounds?.width>1 ? surface.boardProjection?.() : null;
    if(!projection || projection.firstPerson || !(areas.length || ping || ruler || brush || frame && surface.pixelView)){close();return;}
    mount();
    // Only what is over the board shows: nothing spills on to the bars around it.
    const around=surface.closest('.board-frame')?.getBoundingClientRect() ?? bounds;
    svg.style.clipPath='inset('+Math.max(0,around.top)+'px '+Math.max(0,innerWidth-around.right)+'px '+Math.max(0,innerHeight-around.bottom)+'px '+Math.max(0,around.left)+'px)';
    svg.replaceChildren();
    for(const area of areas){
      const group=make('g',{class:'tm-template'});
      // On the players' screen an area does not reach into what they have not been shown.
      for(const cell of templateCells(map,area))if(!known || known(cell.x,cell.y))make('polygon',{points:points([[0,0],[1,0],[1,1],[0,1]].map(([dx,dy])=>spot(surface,map,projection,cell.x+dx,cell.y+dy)))},group);
    }
    // The squares a click or a sweep of the fog brush would change, as one patch.
    // Where a player can walk is lit square by square; the fog brush is one patch.
    if(brush)make('path',{class:brush.reach ? 'tm-reach' : brush.open ? 'tm-brush-show' : 'tm-brush-hide',d:[...brush.cells].map(key=>{
      const [x,y]=key.split(':').map(Number);
      return 'M'+[[0,0],[1,0],[1,1],[0,1]].map(([dx,dy])=>points([spot(surface,map,projection,x+dx,y+dy)])).join('L')+'Z';
    }).join('')});
    if(ruler){
      const [from,to]=ruler.map(square=>square && spot(surface,map,projection,square.x+.5,square.y+.5));
      make('circle',{class:'tm-ruler',cx:from.x,cy:from.y,r:5});
      if(to){
        make('line',{class:'tm-ruler',x1:from.x,y1:from.y,x2:to.x,y2:to.y});
        make('circle',{class:'tm-ruler',cx:to.x,cy:to.y,r:5});
        const [a,b]=ruler,feet=Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))*5;
        const label=make('text',{class:'tm-ruler-text',x:(from.x+to.x)/2,y:(from.y+to.y)/2-10});
        label.textContent=feet+' ft';
      }
    }
    if(ping){
      const at=spot(surface,map,projection,ping.x+.5,ping.y+.5),group=make('g',{class:'tm-ping',transform:'translate('+at.x+' '+at.y+')'});
      make('circle',{r:14},group);make('circle',{r:14,class:'tm-ping-wave'},group);make('circle',{r:4,class:'tm-ping-dot'},group);
    }
    if(frame && surface.pixelView){
      const corners=surface.pixelView.corners(drag?.view ?? frame,WIDE);
      const outline=points(corners);
      make('polygon',{class:'tm-frame-line',points:outline});
      make('polygon',{class:'tm-frame-grab',points:outline,'data-grab':'move'});
      corners.forEach(corner=>make('circle',{class:'tm-frame-corner',cx:corner.x,cy:corner.y,r:8,'data-grab':'size'}));
      const top={x:(corners[0].x+corners[1].x)/2,y:(corners[0].y+corners[1].y)/2};
      const tab=make('g',{class:'tm-frame-tab','data-grab':'move',transform:'translate('+top.x+' '+top.y+')'});
      make('rect',{x:-66,y:-13,width:132,height:26,rx:13,'data-grab':'move'},tab);
      const words=make('text',{y:4,'data-grab':'move'},tab);
      words.textContent='✥ Players see this';
    }
  }

  function down(event){
    const kind=event.target.dataset?.grab,view=last?.frame,control=last?.surface?.pixelView;
    if(!kind || !view || !control || event.button)return;
    event.preventDefault();event.stopPropagation();
    const at=control.at(event.clientX,event.clientY);
    drag={kind,start:{...view},view:{...view},from:at,pointer:event.pointerId};
    svg.setPointerCapture(event.pointerId);
  }
  function move(event){
    if(!drag || event.pointerId!==drag.pointer)return;
    const control=last.surface.pixelView,at=control.at(event.clientX,event.clientY),{start}=drag;
    if(drag.kind==='move')drag.view={...start,x:start.x+at.x-drag.from.x,y:start.y+at.y-drag.from.y};
    else drag.view={...start,across:Math.max(MIN_ACROSS,Math.min(MAX_ACROSS,control.acrossTo(start,at,WIDE)))};
    draw(last);
  }
  function up(event){
    if(!drag || event.pointerId!==drag.pointer)return;
    const {view,start}=drag;
    drag=null;
    if(view.x!==start.x || view.y!==start.y || view.across!==start.across){
      // Shown where it was left while the room is saving it.
      last={...last,frame:view};
      draw(last);
      onView(view);
    }
  }

  return {draw,close,get dragging(){return Boolean(drag);}};
}
