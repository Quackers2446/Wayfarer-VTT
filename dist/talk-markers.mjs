// "Someone wants a word": a marker over whoever the story is waiting on, held at the board's edge when off screen.
import {escape} from './format.mjs';
import {cellCenter} from './map-grid.mjs';
import {tokenRadius} from './actor-space.mjs';
import {boardProjection} from './board-views.mjs';

const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const markerClearance = 16;

export function createTalkMarkers(onPick) {
  let view = null, host = null;
  const shown = new Map();

  function ensureHost() {
    if (host?.isConnected) return host;
    host = document.createElement('div');
    host.className = 'talk-marker-layer';
    host.addEventListener('click', event => {
      const key = event.target.closest('.talk-marker')?.dataset.key;
      const mark = shown.get(key)?.mark;
      if (mark) onPick(mark);
    });
    document.body.append(host);
    return host;
  }

  function placeOne({el, mark}, frame, projection, prompts) {
    const {map} = view;
    const [cx, cy] = cellCenter(map, mark.actor ?? mark.square);
    // Stay smaller than the creature it sits on, so it never buries the board when zoomed out.
    const across = tokenRadius(map, mark.actor ?? {}) * 2 * projection.scaleX;
    el.style.setProperty('--size', `${Math.round(Math.max(14, Math.min(22, across * .6)))}px`);
    // Through a character's eyes, a way out or a thing to hand is marked only once it is near enough to be seen:
    // a signpost from across the country is nothing but a word in the sky.
    const eyes = projection.firstPerson;
    if (eyes && (mark.stays || mark.quiet) && projection.unseen?.(cx, cy)) { el.hidden = true; return; }
    // There, how high a marker hangs has to shrink with distance, so it goes by what is in the room: about eye
    // level at a door, otherwise clear of where names are read.
    const head = eyes && mark.actor ? projection.head?.(mark.actor.id) : null;
    const at = head ?? projection.point(cx, cy, eyes ? 1 : undefined);
    const x = at.x, y = at.y - (eyes ? mark.door ? 0 : 34 : tokenRadius(map, mark.actor ?? {}) * projection.scaleY);
    const half = el.offsetWidth / 2, height = el.offsetHeight;
    const left = Math.max(8, frame.left + 8) + half, right = Math.min(innerWidth - 8, frame.right - 8) - half;
    const top = Math.max(8, frame.top + 8) + height, bottom = Math.min(innerHeight - 8, frame.bottom - 8);
    const held = {x: Math.max(left, Math.min(right, x)), y: Math.max(top, Math.min(bottom, y - 4))};
    const footprint = ({x, y}) => ({
      left:x-half-markerClearance, right:x+half+markerClearance,
      top:y-height-markerClearance, bottom:y+markerClearance,
    });
    const options = [held, ...prompts.filter(prompt => overlaps(footprint(held),prompt)).flatMap(prompt => [
      {x:prompt.left-half-markerClearance,y:held.y},
      {x:prompt.right+half+markerClearance,y:held.y},
      {x:held.x,y:prompt.top-markerClearance},
      {x:held.x,y:prompt.bottom+height+markerClearance},
    ])];
    const position = options.filter(point => point.x >= left && point.x <= right && point.y >= top && point.y <= bottom &&
      !prompts.some(prompt => overlaps(footprint(point),prompt)))
      .sort((a,b) => Math.hypot(a.x-held.x,a.y-held.y)-Math.hypot(b.x-held.x,b.y-held.y))[0];
    // A marker for what is to hand, or a door out in the country, has no business at the edge of the board.
    const gone = !position || (mark.quiet || mark.stays) && (x < left - half || x > right + half || y < top - height || y > bottom + height);
    el.hidden = gone;
    if (gone) return;
    const {x:heldX,y:heldY} = position;
    el.style.left = `${heldX}px`;
    el.style.top = `${heldY}px`;
    const away = Math.hypot(x - heldX, y - 4 - heldY) > 24;
    el.classList.toggle('is-away', away);
    el.style.setProperty('--bearing', `${Math.atan2(y - heldY, x - heldX)}rad`);
    const label = el.firstElementChild;
    const gap = away ? markerClearance : 6;
    const labelLeft = heldX-label.offsetWidth/2, labelRight = heldX+label.offsetWidth/2;
    const above = {left:labelLeft,right:labelRight,top:heldY-height-gap-label.offsetHeight,bottom:heldY-height-gap};
    const below = {left:labelLeft,right:labelRight,top:heldY+gap,bottom:heldY+gap+label.offsetHeight};
    const fits = rect => rect.top >= Math.max(0,frame.top) && rect.bottom <= bottom &&
      !prompts.some(prompt => overlaps(rect,prompt));
    const aboveFits = fits(above);
    el.classList.toggle('label-below', !aboveFits);
    label.hidden = !aboveFits && !fits(below);
  }

  function place() {
    if (!shown.size) return;
    const {map,surface} = view;
    const frame = surface?.isConnected ? surface.closest('.board-frame')?.getBoundingClientRect() : null;
    const bounds = frame && surface.getBoundingClientRect();
    if (!bounds || bounds.width < 1 || bounds.height < 1) {
      for (const {el} of shown.values()) el.hidden = true;
      return;
    }
    const projection = boardProjection(surface,map,bounds);
    // A marker held at the board's edge keeps off the party rail, the buttons and whatever is being said.
    const prompts = [...document.querySelectorAll('.story-toast-hud:not([hidden]), .game-parley, .session-chronicle, .game-action-content:has(.hub-action-stack), ' +
      '.game-notices > *, .game-party, .map-controls, .emote-button, .game-board-meta p:not(:empty)')]
      .map(panel => panel.getBoundingClientRect()).filter(rect => rect.width && rect.height);
    for (const entry of shown.values()) {
      entry.el.hidden = false;
      entry.el.firstElementChild.hidden = false;
      placeOne(entry,frame,projection,prompts);
    }
  }

  function clear() {
    for (const {el} of shown.values()) el.remove();
    shown.clear();
  }

  return {
    /** marks: [{key, label, actor | square}] */
    sync(next) {
      view = next;
      const wanted = new Map((next?.surface ? next.marks : []).map(mark => [mark.key, mark]));
      for (const [key, entry] of shown) {
        if (wanted.has(key)) continue;
        entry.el.remove();
        shown.delete(key);
      }
      for (const [key, mark] of wanted) {
        let entry = shown.get(key);
        if (!entry) {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'talk-marker';
          el.dataset.key = key;
          ensureHost().append(el);
          shown.set(key, entry = {el, mark});
        } else if (!entry.el.isConnected) ensureHost().append(entry.el);
        entry.mark = mark;
        entry.el.setAttribute('aria-label', mark.label);
        const markup = `<span class="talk-marker-label">${escape(mark.label)}</span>` +
          `<span class="talk-marker-bang" aria-hidden="true">${mark.door ? '⇄' : mark.quiet ? '…' : '!'}</span><span class="talk-marker-arrow" aria-hidden="true"></span>`;
        entry.el.classList.toggle('is-door', Boolean(mark.door));
        entry.el.classList.toggle('is-quiet', Boolean(mark.quiet));
        if (entry.markup !== markup) entry.el.innerHTML = entry.markup = markup;
      }
      place();
    },
    place,
    clear,
  };
}
