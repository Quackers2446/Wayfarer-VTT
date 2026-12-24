import {actorCells} from './actor-space.mjs';
import {lightingZoneActive} from './adventure-lighting.mjs';
import {isSpectralSummon, lineClear, occupies} from './combat.mjs';
import {cellBounds, cellCenter} from './map-grid.mjs';
import {mapFloor} from './map-walls.mjs';
import {resolveSpellAnimation,spellAnimationSuppressed} from './spell-animation-library.mjs';
import {isCenterlineVisionZone, lineSquares, zoneBlocksVision} from './spell-shapes.mjs';
import {ruleKey, spellVisualValid} from './spell-rule-schema.mjs';
import {customSpellRule} from './spell-rule-store.mjs';
import {zoneLoopCatalog} from './zone-loop-catalog.mjs';

const aliases = {
  'arcane hand': 'bigbys hand',
  'black tentacles': 'evards black tentacles',
};

export function zoneSpellKey(zone) {
  const name = zone?.rule?.name ?? zone?.name ?? '';
  const key = ruleKey(String(name).split('|').at(-1));
  return aliases[key] ?? key;
}

function shapeMatches(clip, shape) {
  if (shape === 'ring') return /ring/i.test(clip.url + clip.id) || clip.kind === 'burst';
  if (shape === 'wall' || shape === 'line') return clip.kind === 'line';
  if (clip.kind === 'line' && !['wall', 'line'].includes(shape)) return false;
  if (/ring/i.test(clip.id) && shape !== 'ring') return false;
  return true;
}

/** Footprint diameter in cells for burst overlays. */
export function zoneDiameter(zone) {
  if (zone.actor) return 2;
  const rule = zone?.rule;
  if (!rule) return diameterFromCells(zone?.cells) ?? 2;
  if (rule.shape === 'movable' || rule.shape === 'sphere')
    return Math.max(1, (rule.radius > 0 ? rule.radius * 2 : 5) / 5);
  if (['circle', 'ring', 'aura'].includes(rule.shape))
    return Math.max(1, (Number(rule.radius) || 10) * 2 / 5);
  if (rule.shape === 'cube') return Math.max(1, (Number(rule.side) || 10) / 5);
  return diameterFromCells(zone?.cells) ?? Math.max(1, Number(rule.radius || rule.side || 10) / 5);
}

function diameterFromCells(cells) {
  if (!cells?.length) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const key of cells) {
    const [x, y] = String(key).split(':').map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  if (!Number.isFinite(minX)) return null;
  return Math.max(1, Math.max(maxX - minX + 1, maxY - minY + 1));
}

/** Pick a looping overlay for a persistent zone, or null if none is available. */
export function zoneLoopVisual(zone) {
  const rule = zone?.rule;
  // Explicit “no animation” / empty visual must not fall back to the zone-loop catalogue.
  if (spellAnimationSuppressed(rule)) return null;
  if (rule?.visual?.url) return {...rule.visual, loop: true};
  const key = zoneSpellKey(zone);
  const shape = rule?.shape;
  const matches = zoneLoopCatalog.filter((clip) => clip.spells.includes(key) && shapeMatches(clip, shape));
  if (shape === 'ring') {
    const ring = matches.find((clip) => /ring/i.test(clip.url + clip.id));
    if (ring) return structuredClone(ring);
  }
  if (shape === 'wall' || shape === 'line') {
    const line = matches.find((clip) => clip.kind === 'line');
    if (line) return structuredClone(line);
  }
  const preferred = matches.find((clip) => clip.url.startsWith('/')) ?? matches[0];
  if (preferred) return structuredClone(preferred);
  const cast = resolveSpellAnimation(zone?.rule?.name ?? zone?.name, rule);
  if (cast?.url) return {...structuredClone(cast), loop: true, duration: cast.duration ?? 4000};
  return null;
}

function zoneAnchor(zone, view) {
  if (zone.actor || zone.follow) {
    const actor = view.battle?.actors?.find(entry=>entry.id === (zone.actor ?? zone.caster));
    if (!actor || !occupies(actor)) return null;
    const at = view.motion?.positions?.get(actor.id) ?? actor;
    return {x: at.x, y: at.y, creatureSize: actor.creatureSize};
  }
  const square = zone.square;
  if (square && Number.isFinite(square.x) && Number.isFinite(square.y)) return square;
  const key = zone.cells?.[0];
  if (!key) return null;
  const [x, y] = String(key).split(':').map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? {x, y} : null;
}

const cellKey = ({x, y}) => x + ':' + y;
const adjacent = [[-1,0],[1,0],[0,-1],[0,1]];

export function visibleZoneCells(zone, view, at = zoneAnchor(zone, view)) {
  if (zone.preview || !view.fogEnabled) return null;
  const sight = view.zoneSight ?? view.sight;
  if (!at || !sight) return [];
  const anchor = {...at,x:Math.round(at.x),y:Math.round(at.y)};
  const cells = zone.actor ? actorCells(anchor).map(cellKey) : zone.cells?.length ? zone.cells :
    (zone.end ? lineSquares(anchor,zone.end) : [anchor]).map(cellKey);
  const fireWall = zoneSpellKey(zone) === 'wall of fire';
  const obscures = zone.shelter || !zone.actor && zoneBlocksVision(zone) && (fireWall || !isCenterlineVisionZone(zone));
  return cells.filter(key=>{
    if (sight.has(key)) return true;
    if (!obscures || !view.map || !view.battle) return false;
    const [x,y] = key.split(':').map(Number);
    // Show the near edge of a cloud or fire wall even when it obscures its own cells.
    return mapFloor(view.map,x,y,view.battle) && adjacent.some(([dx,dy])=>{
      const from = {x:x+dx,y:y+dy};
      return sight.has(cellKey(from)) && lineClear(view.battle,from,{x,y},view.map,{vision:true,ignoreShelter:Boolean(zone.shelter)});
    });
  });
}

function cellClip(cells, map, scaleX, scaleY, left, top) {
  const rows = new Map();
  for (const key of cells) {
    const [x,y] = key.split(':').map(Number);
    if (!rows.has(y)) rows.set(y,[]);
    rows.get(y).push(x);
  }
  const paths = [];
  for (const [y,columns] of rows) {
    columns.sort((a,b)=>a-b);
    for (let i=0;i<columns.length;i++) {
      const start=columns[i];
      while(columns[i+1]===columns[i]+1)i++;
      const [x0,y0,width,height] = cellBounds(map,{x:start,y});
      const px=left+x0*scaleX, py=top+y0*scaleY;
      paths.push(`M${px} ${py}h${width*scaleX*(columns[i]-start+1)}v${height*scaleY}H${px}Z`);
    }
  }
  return `path("${paths.join(' ')}")`;
}

/** Prefer native WebM alpha. Screen-blend is a soft fallback for glowing clips when the
 *  browser drops alpha onto a dark plate — it cannot fix a white matte, and it must not
 *  replace working transparency (hardware video layers often ignore mix-blend-mode). */
export function spellClipBlend(visual, key = '') {
  const url = visual?.url ?? '';
  // Catalogue BLFX combat clips are true-alpha WebMs, but Chromium's hardware video
  // layer often drops alpha and shows the RGB plate. Screen-blend hides that plate
  // on the dark board the same way glowing JB2A plates do.
  if (/\/assets\/animations\/combat-(?:arrow|dagger|greataxe|greatsword|greatclub|glaive|halberd|spikes|unarmed|astral-arms)/i.test(url)) return 'screen';
  // Vernal Bloom: procedural true-alpha clips; premultiplied RGB, so a dropped alpha channel shows a black plate that screen-blend hides.
  if (/\/assets\/animations\/vernalbloom-/i.test(url)) return 'screen';
  // Catalogue BLFX spell plates (keyed) — same Chromium alpha-drop as combat trails.
  if (/\/assets\/animations\/spell-fx-poison\.webm/i.test(url)) return 'screen';
  if (url.startsWith('/assets/animations/blfx-')) {
    const browser = globalThis.navigator?.userAgent ?? '';
    return /AppleWebKit\//.test(browser) && !/(?:Chrome|Chromium)\//.test(browser) ? 'dark-plate' : '';
  }
  const label = `${key} ${visual?.id ?? ''} ${url}`;
  if (/fire|flaming|daggers|moonbeam|spirit|energy|aura|crusader|circle of power|light|radiant|storm|ice|frost|lightning|holy|sacred|wind|wall of/i.test(label))
    return 'screen';
  return '';
}

function makeVideo(visual, key) {
  const video = document.createElement('video');
  video.className = 'spell-video-effect zone-loop-effect';
  video.setAttribute('aria-hidden', 'true');
  const blend = spellClipBlend(visual, key);
  if (blend) video.dataset.blend = blend;
  video.dataset.spell = key;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.referrerPolicy = 'no-referrer';
  video.src = visual.url;
  return video;
}

export function createZoneVisuals(getView) {
  const active = new Map();
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  let aimEntry = null;

  function disposeEntry(entry) {
    if (!entry?.video) return;
    entry.video.pause();
    entry.video.removeAttribute('src');
    entry.video.load();
    entry.mask.remove();
  }

  function stopAll() {
    for (const entry of active.values()) disposeEntry(entry);
    active.clear();
  }

  function clearAim() {
    disposeEntry(aimEntry);
    aimEntry = null;
  }

  function hideEntry(entry) {
    if (!entry.mask || entry.mask.hidden) return;
    entry.mask.hidden = true;
    entry.video.pause();
    entry.playAttempted = false;
  }

  function placeEntry(entry, view, layout) {
    const {zone, visual} = entry;
    const {map, layer, zoneVisibleActors} = view;
    const at = zoneAnchor(zone, view);
    if (!at || zone.actor && zoneVisibleActors && !zoneVisibleActors.has(zone.actor)) { hideEntry(entry); return; }
    const {viewport, projection} = layout;
    // Clips laid flat cannot follow a floor seen in perspective; the floor's own markings show the area.
    if (projection?.firstPerson && !zone.actor) { hideEntry(entry); return; }
    // On a tilted board a summoned weapon hangs upright over its square; everything else lies on the floor,
    // drawn in map pixels and tipped into place with the board.
    const floating = Boolean(projection && zone.actor);
    const {left, top, scaleX, scaleY} = floating
      ? {left:0, top:0, scaleX:projection.scaleX, scaleY:projection.scaleX} : layout;
    const project = point=>{
      const [x,y] = cellCenter(map,point);
      if (!floating) return [left+x*scaleX,top+y*scaleY];
      const at = projection.point(x,y);
      return [at.x-viewport.left,at.y-viewport.top];
    };
    const [sx,sy] = project(at);
    const line = visual.kind === 'line' && zone.end && Number.isFinite(zone.end.x);
    const [tx,ty] = line ? project(zone.end) : [sx,sy];
    const x = (sx+tx)/2, y = (sy+ty)/2;
    const angle = Math.atan2(ty-sy,tx-sx);
    // Hung upright, the weapon in the clip reads small: give it a little more of the board.
    const scale = (visual.scale ?? 1)*(floating ? 1.5 : 1), unit = map.size*scaleX;
    const diameter = (entry.diameter ??= zoneDiameter(zone));
    const width = (line ? Math.hypot(tx-sx,ty-sy)+unit : diameter*unit)*scale;
    const height = (line ? unit : diameter*map.size*scaleY)*scale;
    const halfW = (Math.abs(Math.cos(angle))*width+Math.abs(Math.sin(angle))*height)/2;
    const halfH = (Math.abs(Math.sin(angle))*width+Math.abs(Math.cos(angle))*height)/2;
    if ((!projection || floating) && (x+halfW<0 || x-halfW>viewport.width || y+halfH<0 || y-halfH>viewport.height)) { hideEntry(entry); return; }

    // Camera motion reprojects the existing clip. Only visibility/footprint changes need to rescan cells.
    const sight = view.fogEnabled && !zone.preview ? view.zoneSight ?? view.sight : null;
    const actorCell = zone.actor ? Math.round(at.x)+':'+Math.round(at.y) : null;
    if (!entry.visibility || entry.visibility.sight!==sight || entry.visibility.fog!==view.fogEnabled || entry.visibility.zone!==zone ||
        entry.visibility.actorCell!==actorCell || entry.visibility.map!==map || entry.visibility.battle!==view.battle) {
      entry.visibility={sight,fog:view.fogEnabled,zone,actorCell,map,battle:view.battle,cells:visibleZoneCells(zone,view,at)};
      entry.maskLayout=null;
    }
    const cells=entry.visibility.cells;
    if (cells?.length === 0) { hideEntry(entry); return; }

    if (!entry.video) {
      entry.mask=document.createElement('div');
      entry.mask.className='zone-loop-mask';
      entry.mask.hidden=true;
      entry.video=makeVideo(visual,zoneSpellKey(zone));
      if (entry.video.dataset.blend) entry.mask.dataset.blend=entry.video.dataset.blend;
      entry.video.dataset.zoneId=zone.id;
      if (zone.actor) {
        const refresh=()=>{
          if (active.get(zone.id)===entry) getView()?.onSummonVisualChange?.();
        };
        entry.video.addEventListener('loadeddata',refresh);
        entry.video.addEventListener('playing',refresh);
        entry.video.addEventListener('error',refresh);
      }
      if (zone.preview) entry.video.classList.add('wall-aim-preview');
      if (/fog cloud|cloudkill|stinking cloud|sleet storm/.test(zoneSpellKey(zone))) entry.video.dataset.obscuring='true';
      if (entry.fireWall) {
        entry.embers = document.createElement('div');
        entry.embers.className = line ? 'wall-fire-embers' : 'wall-fire-embers wall-fire-embers-ring';
        entry.mask.append(entry.embers);
      }
      entry.mask.append(entry.video);
    }
    if (entry.maskLayout!==layout) {
      entry.mask.style.clipPath=cells && !floating ? cellClip(cells,map,scaleX,scaleY,left,top) : '';
      entry.mask.style.transformOrigin='0 0';
      entry.maskLayout=layout;
    }
    // A clip over raised ground is slid up with it, its footprint mask and all.
    const [lx,ly]=!floating && projection?.lift ? projection.lift(...cellCenter(map,at)) : [0,0];
    const tipped=floating ? '' : (layout.transform ?? '')+(lx || ly ? ` translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)` : '');
    if (entry.tipped!==tipped) entry.mask.style.transform=entry.tipped=tipped;
    const geometry={width:width+'px',height:height+'px',left:x+'px',top:y+'px',
      transform:`translate(-50%,-50%) rotate(${angle}rad)`};
    Object.assign(entry.video.style,geometry);
    if (entry.embers) Object.assign(entry.embers.style,geometry);
    const transferred=entry.mask.parentElement!==layer;
    if (transferred) layer.append(entry.mask);
    if (transferred || entry.mask.hidden) {
      entry.mask.hidden=false;
    }
    if (!motionPreference.matches && (transferred || entry.video.paused && !entry.playAttempted)) {
      entry.playAttempted = true;
      entry.video.play().catch(()=>{});
    } else if (motionPreference.matches && !entry.video.paused) {
      entry.video.pause();
      entry.playAttempted = false;
    }
  }

  let layout;
  function place() {
    const view = getView();
    if (!active.size && !aimEntry || !view?.layer?.isConnected || !view.grid || !view.map) return;
    const projection=view.grid.boardProjection?.(view.map);
    // A tilted board that can say where its floor is gets the clips; any other custom board hides them.
    if(view.grid.boardProjection && !projection?.floor) {
      for(const entry of active.values()) hideEntry(entry);
      if(aimEntry) hideEntry(aimEntry);
      return;
    }
    const viewport=view.layer.getBoundingClientRect();
    let left=0, top=0, scaleX=1, scaleY=1, transform='';
    if (projection) {
      // The board looks straight down its own lines, so three corners fix the whole floor.
      const origin=projection.floor(0,0), across=projection.floor(view.map.width,0), down=projection.floor(0,view.map.height);
      transform='matrix('+[(across.x-origin.x)/view.map.width,(across.y-origin.y)/view.map.width,
        (down.x-origin.x)/view.map.height,(down.y-origin.y)/view.map.height,
        origin.x-viewport.left,origin.y-viewport.top].map(value=>value.toFixed(4)).join(',')+')';
    } else {
      const rect=view.grid.getBoundingClientRect();
      left=rect.left-viewport.left; top=rect.top-viewport.top;
      scaleX=rect.width/view.map.width; scaleY=rect.height/view.map.height;
    }
    if (!layout || layout.left!==left || layout.top!==top || layout.scaleX!==scaleX || layout.scaleY!==scaleY ||
      layout.transform!==transform || layout.viewport.width!==viewport.width || layout.viewport.height!==viewport.height)
      layout={left,top,scaleX,scaleY,transform,projection,viewport};
    for (const entry of active.values()) {
      if (motionPreference.matches && !entry.fireWall) hideEntry(entry);
      else placeEntry(entry, view, layout);
    }
    if (aimEntry) {
      if (motionPreference.matches) hideEntry(aimEntry);
      else placeEntry(aimEntry, view, layout);
    }
  }

  function sync(battle) {
    const view = getView();
    if (!view?.layer || !battle) {
      stopAll();
      clearAim();
      return;
    }
    const zones = (battle.spellZones ?? []).filter(zone=>zone && lightingZoneActive(battle,view.map,zone) &&
      (!zone.environment?.partyId || zone.environment.partyId===view.partyId));
    for (const actor of battle.actors ?? []) {
      if (!isSpectralSummon(actor) || actor.dismissed || !occupies(actor) || actor.sceneKey && actor.sceneKey!==view.map?.key ||
        actor.summonExpires!=null && actor.summonExpires<=(battle.elapsed ?? 0)) continue;
      const rule=customSpellRule(actor.summonSpell ?? 'spiritual weapon',battle.spellRules);
      zones.push({id:'summon:'+actor.id,actor:actor.id,caster:actor.summoner,name:rule?.name ?? 'Spiritual Weapon',rule});
    }
    const keep = new Set();
    for (const effect of zones) {
      const zone=effect.id ? effect : {...effect,id:[effect.caster,effect.name,effect.square?.x,effect.square?.y].join(':')};
      if (view.skipZone?.(zone)) continue;
      const visual = zoneLoopVisual(zone);
      if (!visual || !spellVisualValid(visual) || !visual.url) continue;
      keep.add(zone.id);
      let entry = active.get(zone.id);
      if (!entry || entry.visual.url !== visual.url) {
        disposeEntry(entry);
        entry = {zone, visual, fireWall:zoneSpellKey(zone) === 'wall of fire'};
        active.set(zone.id, entry);
      } else {
        if(entry.zone!==zone) entry.diameter=null;
        entry.zone = zone;
        entry.visual = visual;
      }
    }
    for (const [id, entry] of active) {
      if (keep.has(id)) continue;
      disposeEntry(entry);
      active.delete(id);
    }
    place();
  }

  /** Live wall placement ghost: stretch the zone loop clip from start → cursor. */
  function aimPreview(preview) {
    const view = getView();
    if (!preview?.square || !preview?.end || !view?.layer?.isConnected ||
        motionPreference.matches) {
      clearAim();
      return;
    }
    const zone = {
      id: '__wall-aim__',
      preview: true,
      name: preview.name,
      rule: preview.rule,
      square: preview.square,
      end: preview.end,
      cells: preview.cells ?? [],
    };
    const visual = zoneLoopVisual(zone) ?? resolveSpellAnimation(preview.name, preview.rule);
    if (!visual?.url || !spellVisualValid(visual)) { clearAim(); return; }
    if (!aimEntry || aimEntry.visual.url !== visual.url) {
      disposeEntry(aimEntry);
      aimEntry = {zone, visual};
    } else {
      aimEntry.zone = zone;
      aimEntry.visual = visual;
      aimEntry.diameter = null;
    }
    place();
  }

  return {
    sync,
    place,
    aimPreview,
    hasSummonAnimation(id) {
      const entry=active.get('summon:'+id);
      return !motionPreference.matches && Boolean(entry?.mask?.isConnected &&
        !entry.mask.hidden && entry.video.readyState>=2 && !entry.video.error);
    },
    reset() { stopAll(); clearAim(); },
    get size() { return active.size; },
  };
}
