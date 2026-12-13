import {tokenAtPoint, featureAtPoint} from './grid-view.mjs';
import {cellCenter} from './map-grid.mjs';
import {tokenRadius} from './actor-space.mjs';
import {doorInteractPrompt, doorWithinReach, interactableDoorAt} from './map-walls.mjs';

export function createTokenHover(onHover) {
  let view,point,tooltip,hovered;
  function setHovered(id){
    if(hovered===id)return;
    hovered=id;
    onHover?.(id);
  }
  const id='token-name-tooltip';
  function hide() {
    // Drop target classes before hover notify so cursor restore does not still see door-target.
    if(view?.surface) clearTargets(view.surface);
    setHovered(undefined);
    if(tooltip) tooltip.hidden=true;
    if(view?.surface?.getAttribute('aria-describedby')===id) view.surface.removeAttribute('aria-describedby');
  }
  function clearTargets(surface) {
    surface.classList.remove('door-target','feature-target');
    delete surface.dataset.doorCursor;
  }
  function clear() {point=null;hide();}
  function ensureTooltip() {
    if(!tooltip) {
      tooltip=document.createElement('div');tooltip.id=id;tooltip.className='token-name-tooltip';tooltip.setAttribute('role','tooltip');document.body.append(tooltip);
    }
    return tooltip;
  }
  function placeTooltip(map,surface,cx,cy,radiusPx,side) {
    const tip=ensureTooltip();
    tip.hidden=false;surface.setAttribute('aria-describedby',id);
    const bounds=surface.getBoundingClientRect();
    const frame=surface.closest('.board-frame')?.getBoundingClientRect() ?? bounds;
    const width=tip.offsetWidth,height=tip.offsetHeight;
    const screenX=bounds.left+cx/map.width*bounds.width;
    const screenY=bounds.top+cy/map.height*bounds.height;
    const left=Math.max(8,frame.left+4),right=Math.min(innerWidth-8,frame.right-4),top=Math.max(8,frame.top+4),bottom=Math.min(innerHeight-8,frame.bottom-4);
    if (side) {
      const before=screenX-radiusPx-width-7,after=screenX+radiusPx+7;
      const preferred=side==='left' ? before : after, other=side==='left' ? after : before;
      const x=preferred>=left && preferred+width<=right ? preferred : other;
      tip.style.left=Math.max(left,Math.min(right-width,x))+'px';
      tip.style.top=Math.max(top,Math.min(bottom-height,screenY-height/2))+'px';
      return;
    }
    tip.style.left=Math.max(left,Math.min(right-width,screenX-width/2))+'px';
    const above=screenY-radiusPx-height-7;
    tip.style.top=Math.max(top,Math.min(bottom-height,above>=top ? above : screenY+radiusPx+7))+'px';
  }
  function refresh() {
    if(!point || !view?.surface?.isConnected || view.gesturing() || document.elementFromPoint(point.x,point.y)!==view.surface) {hide();return;}
    const {map,battle,surface,visible,markers,wallData,fog,revealSecret,combat,sight,listener}=view,bounds=surface.getBoundingClientRect();
    const x=(point.x-bounds.left)*map.width/bounds.width,y=(point.y-bounds.top)*map.height/bounds.height;
    const actor=tokenAtPoint(map,battle,x,y,visible);
    clearTargets(surface);
    if(actor) {
      setHovered(actor.id);
      const tip=ensureTooltip();
      const absolute=Number.isFinite(actor.absoluteAltitudeFt)?actor.absoluteAltitudeFt:(Number(actor.altitudeFt)||0);
      const altitude=absolute>0?` · ${absolute} ft up`:'';
      const copy=[actor.name+altitude,...(view.actorDetails?.(actor) ?? [])].join('\n');
      if(tip.textContent!==copy)tip.textContent=copy;
      tip.dataset.actor=actor.id;delete tip.dataset.feature;delete tip.dataset.door;
      const [cx,cy]=cellCenter(map,actor);
      const radius=tokenRadius(map,actor)/map.height*bounds.height;
      placeTooltip(map,surface,cx,cy,radius);
      return;
    }
    const cw=map.cellWidth??map.size,ch=map.cellHeight??map.size;
    const gx=(x-(map.offsetX??0))/cw,gy=(y-(map.offsetY??0))/ch;
    const door=interactableDoorAt(wallData ?? battle?.wallData, gx, gy, undefined, {
      fog:Boolean(fog),
      fogOn:Boolean(fog),
      revealSecret:Boolean(revealSecret),
      sight:fog ? sight : null,
    });
    if(door) {
      surface.classList.add('door-target');
      surface.dataset.doorCursor = door.state === 'open' ? 'doorExit' : 'doorEnter';
      setHovered('door:'+door.id);
      const tip=ensureTooltip();
      const reachActor = listener || null;
      const inReach = !reachActor || doorWithinReach(reachActor, door, 5);
      tip.textContent=doorInteractPrompt(door,{combat:Boolean(combat), inReach}) || 'Door';
      tip.dataset.door=door.id;delete tip.dataset.actor;delete tip.dataset.feature;
      const vertical=Math.abs(door.y2-door.y1)*ch>Math.abs(door.x2-door.x1)*cw;
      const side=vertical ? (gx<(door.x1+door.x2)/2 ? 'left' : 'right') : undefined;
      placeTooltip(map,surface,x,y,16,side);
      return;
    }
    const feature=featureAtPoint(map, markers ?? battle?.markers ?? [], x, y);
    if(feature) {
      setHovered('feature:'+feature.id);
      surface.classList.add('feature-target');
      const tip=ensureTooltip();
      const detail=(feature.surfaceText || feature.detail || '').trim();
      tip.textContent=detail && detail !== feature.name ? `${feature.name} — ${detail}` : (feature.name || 'Feature');
      tip.dataset.feature=feature.id;delete tip.dataset.actor;delete tip.dataset.door;
      const [cx,cy]=cellCenter(map,feature);
      placeTooltip(map,surface,cx,cy,map.size*0.35/map.height*bounds.height);
      return;
    }
    hide();
  }
  document.addEventListener('pointermove',event=>{
    if(event.target!==view?.surface || event.pointerType==='touch' || event.buttons) {clear();return;}
    point={x:event.clientX,y:event.clientY};refresh();
  });
  document.addEventListener('pointerout',event=>{if(event.target===view?.surface) clear();});
  document.addEventListener('pointerdown',clear,true);
  document.addEventListener('wheel',clear,{capture:true,passive:true});
  window.addEventListener('blur',clear);
  window.addEventListener('resize',clear);
  return {
    sync(next) {if(view?.surface!==next.surface)hide();view=next;refresh();},
    get hovered(){return hovered;},
    refresh,
    clear() {clear();view=null;},
  };
}
