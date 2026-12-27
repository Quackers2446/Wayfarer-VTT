import {tokenAtPoint, featureAtPoint} from './grid-view.mjs';
import {cellCenter} from './map-grid.mjs';
import {boardProjection} from './board-views.mjs';
import {tokenRadius} from './actor-space.mjs';
import {barredAgainst, doorInteractPrompt, doorWithinReach, interactableDoorAt} from './map-walls.mjs';
import {interactReach} from './utility-spells.mjs';
import {escape} from './format.mjs';
import {conditionIcon,icon} from './icons.mjs';

export function renderConditionIcons(conditions) {
  if (!conditions.length) return '';
  return `<div class="token-conditions">${conditions.map(name=>{
    const label=escape(name);
    return `<span class="token-condition" tabindex="0" role="img" aria-label="${label}">${conditionIcon(name,16)}<span class="token-condition-label" aria-hidden="true">${label}</span></span>`;
  }).join('')}</div>`;
}

export function createTokenHover(onHover) {
  let view,point,tooltip,hovered,bridge,actorCopy,holdingCard=false;
  const onConditionCard=element=>tooltip?.hasAttribute('data-condition-card') && tooltip.contains(element);
  function setHovered(id){
    if(hovered===id)return;
    hovered=id;
    onHover?.(id);
  }
  const id='token-name-tooltip';
  function hide() {
    // Drop target classes before hover notify so cursor restore does not still see door-target.
    if(view?.surface) clearTargets(view.surface);
    bridge=null;
    holdingCard=false;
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
  function plainTooltip(kind,id,copy) {
    const tip=ensureTooltip();
    delete tip.dataset.actor;delete tip.dataset.feature;delete tip.dataset.door;
    tip.removeAttribute('data-condition-card');tip.removeAttribute('aria-label');tip.setAttribute('role','tooltip');
    tip.dataset[kind]=id;
    if(tip.textContent!==copy || actorCopy) tip.textContent=copy;
    actorCopy=null;bridge=null;
  }
  function placeTooltip(map,surface,cx,cy,radiusPx,side) {
    const tip=ensureTooltip();
    tip.hidden=false;surface.setAttribute('aria-describedby',id);
    const bounds=surface.getBoundingClientRect();
    const frame=surface.closest('.board-frame')?.getBoundingClientRect() ?? bounds;
    const width=tip.offsetWidth,height=tip.offsetHeight;
    const {x:screenX,y:screenY}=boardProjection(surface,map,bounds).point(cx,cy);
    const left=Math.max(8,frame.left+4),right=Math.min(innerWidth-8,frame.right-4),top=Math.max(8,frame.top+4),bottom=Math.min(innerHeight-8,frame.bottom-4);
    if (side) {
      const before=screenX-radiusPx-width-7,after=screenX+radiusPx+7;
      const preferred=side==='left' ? before : after, other=side==='left' ? after : before;
      const x=preferred>=left && preferred+width<=right ? preferred : other;
      tip.style.left=Math.max(left,Math.min(right-width,x))+'px';
      tip.style.top=Math.max(top,Math.min(bottom-height,screenY-height/2))+'px';
      return;
    }
    const x=Math.max(left,Math.min(right-width,screenX-width/2));
    const above=screenY-radiusPx-height-7;
    const y=Math.max(top,Math.min(bottom-height,above>=top ? above : screenY+radiusPx+7));
    tip.style.left=x+'px';tip.style.top=y+'px';
    if(tip.hasAttribute('data-condition-card')) {
      // Keep the card open along the path between the token and its condition icons.
      const edge=above>=top ? y+height : y;
      bridge={left:Math.min(screenX-radiusPx,x),right:Math.max(screenX+radiusPx,x+width),
        top:Math.min(edge,screenY),bottom:Math.max(edge,screenY)};
      tip.dataset.labelBelow=String(y<48);
    } else bridge=null;
  }
  function refresh() {
    holdingCard=false;
    if(!point || !view?.surface?.isConnected || view.gesturing()) {hide();return;}
    const underPointer=document.elementFromPoint(point.x,point.y);
    if (onConditionCard(underPointer) || onConditionCard(document.activeElement)) {holdingCard=true;return;}
    if (underPointer!==view.surface) {hide();return;}
    const {map,battle,surface,visible,markers,wallData,fog,revealSecret,combat,sight,listener}=view,bounds=surface.getBoundingClientRect();
    const projection=boardProjection(surface,map,bounds);
    const {x,y}=projection.unproject(point.x,point.y);
    const actor=tokenAtPoint(map,battle,x,y,visible);
    clearTargets(surface);
    if(actor) {
      setHovered(actor.id);
      const tip=ensureTooltip();
      const absolute=Number.isFinite(actor.absoluteAltitudeFt)?actor.absoluteAltitudeFt:(Number(actor.altitudeFt)||0);
      const altitude=absolute>0?`${absolute} ft up`:'';
      const {chance='',conditions=[]}=view.actorDetails?.(actor) ?? {};
      const copy=JSON.stringify([actor.id,actor.name,altitude,chance,conditions]);
      if(actorCopy!==copy){
        tip.innerHTML=`<div class="token-hover-heading"><strong>${escape(actor.name)}</strong>${chance ? `<span class="token-hover-chance">${icon('target',14)}${escape(chance)}</span>` : ''}</div>`+
          (altitude?`<div class="token-hover-altitude">${escape(altitude)}</div>`:'')+renderConditionIcons(conditions);
        actorCopy=copy;
      }
      tip.toggleAttribute('data-condition-card',conditions.length>0);
      tip.setAttribute('role',conditions.length ? 'group' : 'tooltip');
      if(conditions.length) tip.setAttribute('aria-label',actor.name);
      else tip.removeAttribute('aria-label');
      tip.dataset.actor=actor.id;delete tip.dataset.feature;delete tip.dataset.door;
      const [cx,cy]=cellCenter(map,actor);
      const radius=tokenRadius(map,actor)*projection.scaleY;
      placeTooltip(map,surface,cx,cy,radius);
      return;
    }
    if(bridge && point.x>=bridge.left && point.x<=bridge.right && point.y>=bridge.top && point.y<=bridge.bottom) {
      holdingCard=true;
      return;
    }
    const cw=map.cellWidth??map.size,ch=map.cellHeight??map.size;
    const gx=(x-(map.offsetX??0))/cw,gy=(y-(map.offsetY??0))/ch;
    // With a weapon or a spell in hand, a door or a wall is something to hit: say what it is made of.
    const strike=view.strikeHint?.(gx,gy);
    if(strike) {
      setHovered('strike:'+strike.id);
      plainTooltip('door',strike.id,strike.text);
      placeTooltip(map,surface,x,y,16);
      return;
    }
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
      const reachActor = listener || null;
      const inReach = !reachActor || doorWithinReach(reachActor, door, interactReach(reachActor));
      plainTooltip('door',door.id,doorInteractPrompt(door,{combat:Boolean(combat), inReach, barred:Boolean(reachActor) && barredAgainst(door,reachActor)}) || 'Door');
      const vertical=Math.abs(door.y2-door.y1)*ch>Math.abs(door.x2-door.x1)*cw;
      const side=vertical ? (gx<(door.x1+door.x2)/2 ? 'left' : 'right') : undefined;
      placeTooltip(map,surface,x,y,16,side);
      return;
    }
    const feature=featureAtPoint(map, markers ?? battle?.markers ?? [], x, y);
    if(feature) {
      setHovered('feature:'+feature.id);
      surface.classList.add('feature-target');
      const detail=(feature.surfaceText || feature.detail || '').trim();
      plainTooltip('feature',feature.id,detail && detail !== feature.name ? `${feature.name} — ${detail}` : (feature.name || 'Feature'));
      const [cx,cy]=cellCenter(map,feature);
      placeTooltip(map,surface,cx,cy,map.size*0.35*projection.scaleY);
      return;
    }
    hide();
  }
  document.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch' || event.buttons) {clear();return;}
    if(event.target!==view?.surface && !onConditionCard(event.target)) {
      if (!onConditionCard(document.activeElement)) clear();
      return;
    }
    point={x:event.clientX,y:event.clientY};refresh();
  });
  document.addEventListener('pointerout',event=>{
    if((event.target===view?.surface || onConditionCard(event.target)) && event.relatedTarget!==view?.surface &&
      !onConditionCard(event.relatedTarget) && !onConditionCard(document.activeElement)) clear();
  });
  document.addEventListener('focusout',event=>{if(onConditionCard(event.target) && !onConditionCard(event.relatedTarget)) queueMicrotask(refresh);});
  document.addEventListener('keydown',event=>{if(event.key==='Escape' && tooltip && !tooltip.hidden) clear();});
  document.addEventListener('pointerdown',event=>{if(!onConditionCard(event.target)) clear();},true);
  document.addEventListener('wheel',clear,{capture:true,passive:true});
  window.addEventListener('blur',clear);
  window.addEventListener('resize',clear);
  return {
    sync(next) {if(view?.surface!==next.surface)hide();view=next;refresh();},
    get hovered(){return hovered;},
    get holdingCard(){return holdingCard;},
    contains: onConditionCard,
    refresh,
    clear() {clear();view=null;},
  };
}
