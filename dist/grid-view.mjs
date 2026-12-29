import {surfacesAt} from './surfaces.mjs';
import {EYES_CLOUDS,ZONE_SHADE,fxKey} from './pvfx-map.mjs';
import {visibleHazardTelegraphs} from './adventure-triggers.mjs';
import {pickedAt} from './pick.mjs';
import {dndPaths} from './assets/tw-dnd/paths.mjs';
import {carriedLights} from "./weapon-effects.mjs";
import {movingLightBoard,sceneLighting} from './adventure-lighting.mjs';
import {itemLightPolygon,lightMasks} from "./dynamic-fog.mjs";
import {drawTokenHealth} from './token-health.mjs';
import {slumbers} from './sleepers.mjs';
import {elevationLabel} from './elevation.mjs';
import {drawMonsterArtwork} from "./monster-art.mjs";
import {isSpectralSummon, keyAt, occupies} from "./combat.mjs";
import {regionAt} from "./encounters.mjs";
import {hasExplored} from "./fog-memory.mjs";
import {boardProjection} from './board-views.mjs';
import {artworkDestination, cellAt, cellBounds, cellCenter, firstLine} from "./map-grid.mjs";
import {actorCells,tokenSize,tokenRadius,figureScale,containsCell} from './actor-space.mjs';
import {getWallData,visibleDoorSpans} from "./map-walls.mjs";
import {perfCount} from "./perf.mjs";
import {pingNames} from "./tactical-overlays.mjs";
import {petFigures} from "./pet-follow.mjs";
import {petArt,PET_DOTS,OWN_DOTS} from "./pixel/pet-art.mjs";

const maxRasterEdge = 4096;
const maxRasterPixels = 8 * 1024 * 1024;
const fogTextures = new WeakMap();
const fogDark = "#101a19";
const boardIconPaths = new Map();

function isKennelTetherMarker(marker) {
  if (!marker) return false;
  if (marker.id === "LMoP|1ab|021|chain-pole" || marker.featureId === "LMoP|1ab|021|chain-pole") return true;
  if (marker.type === "rock" || marker.visual === "rock" || marker.type === "pole" || marker.visual === "pole") return true;
  return typeof marker.image === "string" && /tether-rock|kennel\/tether/i.test(marker.image);
}

export const defeatedCreature = (actor) => !actor.carriedBy && Number.isInteger(actor.x) && Number.isInteger(actor.y) &&
  (Boolean(actor.draggedBy) || actor.dead && actor.side !== "party");

export function tokenAtPoint(map,battle,x,y,visible=null) {
  // The 2.5D board says which figure the pointer is on, where one creature can stand under another.
  const pick=pickedAt(Math.floor((x-map.offsetX)/(map.cellWidth ?? map.size)),Math.floor((y-map.offsetY)/(map.cellHeight ?? map.size)));
  const met=pick?.actor && battle.actors.find(actor=>actor.id===pick.actor);
  if(met && (!visible || visible.has(met.id))) return met;
  // Match the circles and stacking order used by drawGrid, including corpses.
  for(const drawn of [occupies,defeatedCreature]) for(let i=battle.actors.length-1;i>=0;i--) {
    const actor=battle.actors[i];
    if(!drawn(actor) || visible && !visible.has(actor.id)) continue;
    const [cx,cy]=cellCenter(map,actor);
    const radius=tokenRadius(map,actor);
    if(tokenSize(actor)>1 && containsCell(actor,(x-map.offsetX)/(map.cellWidth ?? map.size),(y-map.offsetY)/(map.cellHeight ?? map.size))) return actor;
    // A small token is still picked up anywhere a Medium one would be.
    if(Math.hypot(x-cx,y-cy)<=radius/figureScale(actor) || actor.dead && Math.hypot(x-cx-radius*.72,y-cy-radius*.72)<=map.size*.20) return actor;
  }
  return null;
}

export function rasterPixelRatio(width, height, ratio) {
  return Math.min(ratio,maxRasterEdge/Math.max(width,height),Math.sqrt(maxRasterPixels/(width*height)));
}

function polygon(context, points) {
  context.beginPath();
  points.forEach(([x,y], index) => index ? context.lineTo(x,y) : context.moveTo(x,y));
  context.closePath();
}

function fogTexture(visible,memory,color) {
  const previous = fogTextures.get(memory);
  if (previous?.visible === visible && previous.revision === memory.revision && previous.color === color) return previous.texture;
  const {cols,rows} = memory;
  const texture = previous?.texture ?? document.createElement("canvas");
  // A few samples per cell make the interpolated edge softer than a tile without blurring the artwork.
  const width = Math.min(cols*3,maxRasterEdge), height = Math.min(rows*3,maxRasterEdge);
  if (texture.width !== width) texture.width = width;
  if (texture.height !== height) texture.height = height;
  const fog = texture.getContext("2d");
  const stepX = width/cols, stepY = height/rows;
  fog.fillStyle = color;
  fog.fillRect(0,0,width,height);
  fog.globalAlpha = 168/255;
  for (let y=0;y<rows;y++) for (let x=0;x<cols;x++) {
    if (!hasExplored(memory,x,y)) continue;
    fog.clearRect(x*stepX,y*stepY,stepX,stepY);
    fog.fillRect(x*stepX,y*stepY,stepX,stepY);
  }
  for (const cell of visible) {
    const [x,y] = cell.split(":").map(Number);
    fog.clearRect(x*stepX,y*stepY,stepX,stepY);
  }
  fog.globalAlpha = 1;
  fogTextures.set(memory,{visible,revision:memory.revision,color,texture});
  return texture;
}

const dynamicTextures=new WeakMap();
function ensureFogScratch(entry, width, height, key) {
  let canvas = entry[key];
  if (!canvas) {
    canvas = document.createElement("canvas");
    entry[key] = canvas;
  }
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return canvas;
}

function sightPath(polygons, sx, sy, x = 0, y = 0) {
  const path = new Path2D();
  for (const points of polygons) {
    if (!points.length) continue;
    path.moveTo(x + points[0].x * sx, y + points[0].y * sy);
    for (let index = 1; index < points.length; index++) {
      const point = points[index];
      path.lineTo(x + point.x * sx, y + point.y * sy);
    }
    path.closePath();
  }
  return path;
}

function sightBounds(map, polygons) {
  let left = map.cols, top = map.rows, right = 0, bottom = 0;
  for (const points of polygons) {
    for (const {x, y} of points) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  // Pad the light samples for interpolation beyond the clipped silhouette.
  const x = Math.max(0, Math.floor(left) - 1);
  const y = Math.max(0, Math.floor(top) - 1);
  const cols = Math.min(map.cols, Math.ceil(right) + 1) - x;
  const rows = Math.min(map.rows, Math.ceil(bottom) + 1) - y;
  return cols > 0 && rows > 0 ? {x, y, cols, rows} : null;
}

// Upscale light samples from cell centers. The sight path still sets the wall edge.
function fogCellSamples(entry, {x, y, cols, rows}, cells, color) {
  const samples = ensureFogScratch(entry, cols, rows, "cellSamples");
  const context = samples.getContext("2d");
  context.clearRect(0, 0, cols, rows);
  context.fillStyle = color;
  for (const key of cells) {
    const [col, row] = key.split(":").map(Number);
    context.fillRect(col - x, row - y, 1, 1);
  }
  return samples;
}

/**
 * Low-resolution fog atlas with wall-clipped live sight, lighting, and explored memory.
 */
function dynamicFogTexture(map,{visible,memory,polygons,dim,usesLighting,settings},color) {
  const signature=JSON.stringify(settings),old=dynamicTextures.get(memory);
  if(old?.polygons===polygons && old.visible===visible && old.dim===dim && old.usesLighting===usesLighting &&
    old.revision===memory.revision && old.signature===signature && old.color===color)return old;
  // Cap fog to a few pixels per cell. Full map-pixel fog on giant boards (~7MP) freezes the UI.
  const maxFogEdge = 1536;
  const cellW = Math.max(1, Math.min(4, Math.floor(maxFogEdge / Math.max(1, map.cols))));
  const cellH = Math.max(1, Math.min(4, Math.floor(maxFogEdge / Math.max(1, map.rows))));
  const width=cellW*map.cols,height=cellH*map.rows;
  const entry = old ?? {};
  const texture = entry.texture ?? document.createElement("canvas");
  if (texture.width !== width) texture.width = width;
  if (texture.height !== height) texture.height = height;
  const c = texture.getContext("2d");
  const sx = cellW, sy = cellH;
  const cellPx = Math.min(sx, sy);
  // Softness is feet; 5 ft ≈ one cell. Keep a visible feather even at low softness.
  const visionBlur = Math.max(cellPx * 0.35, (Math.max(0, settings.softness) / 5) * cellPx * 1.25);
  const exploredBlur = Math.max(0.75, cellPx * 0.55);

  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = settings.opacity;
  c.globalCompositeOperation = "source-over";
  c.filter = "none";
  c.fillStyle = color;
  c.clearRect(0, 0, width, height);
  c.fillRect(0, 0, width, height);
  c.globalAlpha = 1;

  // Explored memory: soft perimeter instead of a grid of cleared squares.
  if (settings.remember) {
    const explored = ensureFogScratch(entry, width, height, "exploredMask");
    const exploredKey=[width,height,memory.revision].join(':');
    if (entry.exploredKey!==exploredKey) {
      const e = explored.getContext("2d");
      e.clearRect(0, 0, width, height);
      e.fillStyle = "#fff";
      for (let y = 0; y < map.rows; y++) {
        for (let x = 0; x < map.cols; x++) {
          if (!hasExplored(memory, x, y)) continue;
          e.fillRect(x * sx, y * sy, sx, sy);
        }
      }
      entry.exploredKey=exploredKey;
    }
    // Punch down to exploredOpacity with a blurred mask so borders aren't square tiles.
    const punch = 1 - Math.min(1, settings.exploredOpacity / Math.max(1e-6, settings.opacity));
    if (punch > 0) {
      c.save();
      c.globalCompositeOperation = "destination-out";
      c.globalAlpha = punch;
      c.filter = `blur(${exploredBlur}px)`;
      c.drawImage(explored, 0, 0);
      c.restore();
    }
  }

  const bounds = polygons.length ? sightBounds(map, polygons) : null;
  if (bounds) {
    const x = bounds.x * sx, y = bounds.y * sy;
    const w = bounds.cols * sx, h = bounds.rows * sy;
    const path = sightPath(polygons, sx, sy, -x, -y);
    const reveal = ensureFogScratch(entry, w, h, "reveal");
    const revealContext = reveal.getContext("2d");
    revealContext.clearRect(0, 0, w, h);
    // Feather inward so the lighting mask cannot reveal across walls or spell boundaries.
    revealContext.save();
    revealContext.clip(path);
    revealContext.filter = `blur(${visionBlur}px)`;
    revealContext.fillStyle = "#fff";
    revealContext.fill(path);
    revealContext.restore();
    if (usesLighting) {
      const samples = fogCellSamples(entry, bounds, visible, "#fff");
      revealContext.save();
      revealContext.globalCompositeOperation = "destination-in";
      revealContext.imageSmoothingEnabled = true;
      revealContext.drawImage(samples, 0, 0, w, h);
      revealContext.restore();
    }
    c.globalCompositeOperation = "destination-out";
    c.drawImage(reveal, x, y);
    c.globalCompositeOperation = "source-over";
    if (dim?.size) {
      const samples = fogCellSamples(entry, bounds, dim, "#0d1019");
      const shade = ensureFogScratch(entry, w, h, "dimShade");
      const shadeContext = shade.getContext("2d");
      shadeContext.clearRect(0, 0, w, h);
      shadeContext.drawImage(reveal, 0, 0);
      shadeContext.globalCompositeOperation = "source-in";
      shadeContext.drawImage(samples, 0, 0, w, h);
      shadeContext.globalCompositeOperation = "source-over";
      c.globalAlpha = 0.27;
      c.drawImage(shade, x, y);
      c.globalAlpha = 1;
    }
  }

  Object.assign(entry,{visible,polygons,dim,usesLighting,bounds,revision:memory.revision,signature,color,texture});
  dynamicTextures.set(memory,entry);
  return entry;
}

const fogPaths=new WeakMap();
function drawFog(context,map,options,color) {
  const {visible,memory}=options;
  const texture = options.polygons ? dynamicFogTexture(map,options,color).texture : fogTexture(visible,memory,color);
  const [x,y,cellWidth,cellHeight] = cellBounds(map,{x:0,y:0});
  const width = cellWidth*map.cols, height = cellHeight*map.rows;
  const geometry=[x,y,cellWidth,cellHeight,width,height,map.width,map.height].join(':');
  let paths=fogPaths.get(options);
  if (paths?.geometry!==geometry) {
    const border=new Path2D();
    border.rect(0,0,map.width,map.height);
    const left=Math.max(0,x),top=Math.max(0,y);
    const right=Math.min(map.width,x+width),bottom=Math.min(map.height,y+height);
    if (right>left && bottom>top) border.rect(left,top,right-left,bottom-top);
    paths={geometry,border};
    fogPaths.set(options,paths);
  }
  context.save();
  context.fillStyle = color;
  context.fill(paths.border,"evenodd");
  // Bilinear upscale keeps the low-res fog atlas cheap while avoiding a square-cell silhouette.
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(texture,x,y,width,height);
  context.restore();
}

const lightClipCache=new WeakMap();
function clipLightSight(c,map,fog){
  if(!fog?.visible)return;
  let clip=lightClipCache.get(fog);
  if(!clip){
    const [x,y,cellW,cellH]=cellBounds(map,{x:0,y:0});
    clip=sightPath(fog.polygons??[],cellW,cellH,x,y);
    lightClipCache.set(fog,clip);
  }
  c.clip(clip);
}

const tokenOutlines=new WeakMap();

function drawTokenOutline(c,portrait,x,y,size,color,stroke) {
  // Dilate the artwork’s alpha mask and keep only the rim. Cache it per image
  // so token movement and hover do not rebuild the mask every frame.
  const edge=256,pad=12;
  const width=Math.max(1,Math.min(pad,Math.round(stroke*edge/size)));
  let variants=tokenOutlines.get(portrait.image);
  if(!variants)tokenOutlines.set(portrait.image,variants=new Map());
  const key=color+':'+width;
  let rim=variants.get(key);
  if(!rim){
    rim=document.createElement('canvas');rim.width=rim.height=edge+2*pad;
    const ctx=rim.getContext('2d');
    const center=edge/2+pad;
    for(let step=0;step<12;step++){
      const angle=step*Math.PI/6;
      drawMonsterArtwork(ctx,portrait,center+Math.cos(angle)*width,center+Math.sin(angle)*width,edge,{contain:true});
    }
    ctx.globalCompositeOperation='source-in';
    ctx.fillStyle=color;ctx.fillRect(0,0,rim.width,rim.height);
    ctx.globalCompositeOperation='destination-out';
    drawMonsterArtwork(ctx,portrait,center,center,edge,{contain:true});
    if(variants.size>=12)variants.delete(variants.keys().next().value);
    variants.set(key,rim);
  }
  const full=size*(edge+2*pad)/edge;
  c.drawImage(rim,x-full/2,y-full/2,full,full);
}

function drawMovement(c,map,cursor,path,scale,fog,showDestinationIcon) {
  const known=cell=>!fog||fog.visible.has(keyAt(cell.x,cell.y))||hasExplored(fog.memory,cell.x,cell.y);
  const unit=Math.min(map.cellWidth??map.size,map.cellHeight??map.size);
  const px=1/Math.max(.01,scale);
  c.save();
  const last=path?.at(-1);
  if (cursor?.jump && path?.length===2) {
    // One arc from take-off to landing; the squares underneath are never stepped on.
    const [ax,ay]=cellCenter(map,path[0]),[bx,by]=cellCenter(map,path[1]);
    const rise=Math.min(unit*2.2,unit*.6+Math.hypot(bx-ax,by-ay)*.22);
    c.beginPath();c.moveTo(ax,ay);c.quadraticCurveTo((ax+bx)/2,(ay+by)/2-rise*2,bx,by);
    c.lineCap='round';
    c.strokeStyle='#0f201eaa';c.lineWidth=Math.min(unit*.2,5*px);c.stroke();
    c.setLineDash?.([7*px,5*px]);
    c.strokeStyle=cursor.warning?'#f5b49a':'#ffe7a6';c.lineWidth=Math.min(unit*.1,2.2*px);c.stroke();
    c.setLineDash?.([]);
  } else if (path?.length>1) {
    c.beginPath();
    for (let i=1;i<path.length;i++) {
      const from=path[i-1], to=path[i];
      if (!known(from) || !known(to)) continue;
      c.moveTo(...cellCenter(map,from));
      for (const point of to.via ?? []) c.lineTo(...cellCenter(map,{...to,...point}));
      c.lineTo(...cellCenter(map,to));
    }
    c.lineCap=c.lineJoin='round';
    c.strokeStyle='#0f201eaa';
    c.lineWidth=Math.min(unit*.2,5*px);
    c.stroke();
    c.strokeStyle='#a5e1c5d9';
    c.lineWidth=Math.min(unit*.1,2*px);
    c.stroke();
    c.fillStyle='#d7f4e1';
    for(const step of path.slice(1,-1)) if(known(step)) {
      c.beginPath();c.arc(...cellCenter(map,step),Math.min(unit*.065,2.4*px),0,Math.PI*2);c.fill();
    }
  }
  const destination=last??cursor;
  if(destination&&cursor?.known!==false&&known(destination)){
    const blocked=!last&&cursor?.blocked;
    const danger=Boolean(cursor?.warning);
    const color=blocked||danger?'#f5b49a':'#b6e8cd';
    const area=blocked?{x:destination.x,y:destination.y}:destination;
    const squares=actorCells(area);
    if(squares.some(square=>known(square))){
      const [x,y,w,h]=cellBounds(map,destination);
      const size=tokenSize(area), inset=Math.min(unit*.12,8*px);
      c.save();
      c.beginPath();
      for(const square of squares) if(known(square)) c.rect(...cellBounds(map,square));
      c.clip();
      c.beginPath();c.roundRect(x+inset,y+inset,w*size-2*inset,h*size-2*inset,Math.min(unit*.16,10*px));
      c.fillStyle=blocked||danger?'#e47f4f26':'#9cebc324';c.fill();
      c.strokeStyle=color;c.lineWidth=Math.min(unit*.09,1.5*px);
      if(blocked)c.setLineDash?.([3*px,2*px]);
      c.stroke();
      c.restore();
    }
    const [x,y]=cellCenter(map,area);
    if(showDestinationIcon){
      const size=Math.min(unit*.43,22*px);
      const glyph=blocked?'util/cross':cursor?.jump?'skill/acrobatics':'movement/walking';
      drawBoardIcon(c,glyph,x,y,size,color,true);
    }
    const label=blocked?"Can't move here":[cursor?.label,cursor?.warning].filter(Boolean).join(' · ');
    if(label){
      tacticalBadge(c,x,y+unit*.38*tokenSize(area),unit,label,color,px,danger?'weapon/sword':undefined,{x,y});
    }
  }
  c.restore();
}

function drawBoardIcon(c, source, x, y, size, color, outlined = false) {
  let path = boardIconPaths.get(source);
  if (!path) {
    path = new Path2D(dndPaths[source]);
    boardIconPaths.set(source, path);
  }
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 100, size / 100);
  if (outlined) {
    c.strokeStyle = "#17221e";
    c.lineWidth = 8;
    c.lineJoin = "round";
    c.stroke(path);
  }
  c.fillStyle = color;
  c.fill(path);
  c.restore();
}

// Pets at heel are pictures only: no ring, no health, nothing to click.
const petTrail=new Map();
function drawPets(c,map,battle,visible) {
  for (const pet of petFigures(battle,map,petTrail)) {
    if (!pet.stray && visible && !visible.has(pet.id.slice('petfollow:'.length))) continue;
    const art=petArt(pet.petKind,pet.pixelArt), [x,y]=cellCenter(map,pet);
    const width=map.size*art.width/(PET_DOTS[pet.petKind]??OWN_DOTS), height=width*art.height/art.width;
    c.save();c.imageSmoothingEnabled=false;c.drawImage(art,x-width/2,y+map.size*.4-height,width,height);c.restore();
  }
}

function drawToken(c,map,actor,portrait,highlight,scale,hasSummonAnimation) {
  let [x,y] = cellCenter(map,actor);
  const radius = tokenRadius(map,actor);
  if (actor.lift > 0) {
    const fade=Math.max(.35,1-actor.lift*.3);
    c.save();
    c.fillStyle='rgba(10,18,16,'+(.45*fade).toFixed(2)+')';
    c.beginPath();c.ellipse(x,y+radius*.62,radius*.8*fade,radius*.34*fade,0,0,Math.PI*2);c.fill();
    c.restore();
    y-=actor.lift*(map.cellHeight??map.size);
  }
  if (isSpectralSummon(actor)) {
    if (!hasSummonAnimation?.(actor.id)) drawBoardIcon(c,'weapon/hammer',x,y,2*radius,highlight || '#94dfcf',true);
    return;
  }
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.save();
  const stroke=Math.min(map.size*.075,1.7/Math.max(.01,scale));
  if (portrait) {
    if(highlight)drawTokenOutline(c,portrait,x,y,2*radius,highlight,stroke);
    if (actor.dead || actor.hp === 0) {
      c.filter = "grayscale(1)";
      c.globalAlpha = .58;
    }
    drawMonsterArtwork(c,portrait,x,y,2*radius,{contain:true});
  } else {
    c.font = "700 " + map.size*.42*tokenSize(actor)*figureScale(actor) + "px system-ui";
    c.fillStyle = actor.dead ? "#c4c9c4" : "#fff9e8";
    c.shadowColor = "#142019";
    c.shadowBlur = 4;
    const letter=actor.marker||actor.name.charAt(0).toUpperCase();
    if(highlight){
      c.strokeStyle=highlight;c.lineWidth=2*stroke;c.lineJoin='round';c.strokeText(letter,x,y);
    }
    c.fillText(letter,x,y);
  }
  c.restore();
  // Passive cue: ready recharge abilities glow on the token until spent.
  if (!actor.dead && actor.rechargeReady?.length) {
    c.save();
    c.beginPath();
    c.arc(x, y, radius + stroke * 1.4, 0, Math.PI * 2);
    c.strokeStyle = '#e2a23acc';
    c.lineWidth = Math.max(1.5, stroke * 1.6);
    c.stroke();
    c.restore();
  }
  if (actor.dead || portrait && actor.marker) {
    const bx = x+radius*.72, by = y+radius*.72;
    c.beginPath();
    c.arc(bx,by,map.size*(actor.dead ? .20 : .16),0,Math.PI*2);
    c.fillStyle = "#292e2a";
    c.fill();
    c.lineWidth = map.size*(actor.dead ? .023 : .019);
    c.strokeStyle = actor.dead ? "#efe6d1" : "#efe6c7";
    c.stroke();
    if (actor.dead) {
      drawBoardIcon(c, "monster/undead", bx, by, map.size * 0.29, "#eee0c9");
    } else {
      c.font = "700 " + map.size*.19 + "px system-ui";
      c.fillStyle = "#fff9e8";
      c.fillText(actor.marker,bx,by);
    }
  }
}

function featureKindOf(marker) {
  if (marker.kind) return marker.kind;
  if (marker.type === "creature") return "creature_hint";
  if (marker.type === "hint") return "object";
  return marker.type || "object";
}

function featurePhase(marker) {
  if (marker.state) return marker.state;
  if (marker.hinted) return "hinted";
  if (marker.looted || marker.resolved) return "resolved";
  if (marker.triggered) return "triggered";
  if (marker.revealed || marker.hidden === false) return "revealed";
  return "revealed";
}

function presentAsOf(marker) {
  if (marker.presentAs) return marker.presentAs;
  const kind = featureKindOf(marker);
  if (kind === "trap" || kind === "hazard") return "trapMark";
  if (kind === "treasure") {
    const items = marker.items;
    const count = Array.isArray(items) ? items.reduce((sum, entry) => sum + Math.max(1, Number(entry?.quantity) || 1), 0) : 0;
    const currency = marker.lootCurrency && Object.values(marker.lootCurrency).some((n) => Number(n) > 0);
    return count <= 1 && !currency ? "bag" : "chest";
  }
  if (kind === "lore" || kind === "secret" || kind === "creature_hint") return "none";
  return "prop";
}

const featureIcons = {
  creature_hint: "game/monster",
  destructible: "weapon/hammer",
  hazard: "game/hazard",
  inspection: "util/search",
  lever: "util/cog",
  lore: "entity/book",
  mechanism: "util/cog",
  secret: "game/lock",
  trap: "game/trap",
  treasure: "entity/loot",
};

function featureMarkerVisible(marker, present, phase) {
  if (marker.studioHidden) return true;
  if (present === "none" || phase === "hidden") return false;
  return present !== "trapMark" || ["revealed", "triggered", "resolved"].includes(phase);
}

export function boardMarkerPaintKey(marker) {
  return [
    marker.id, marker.x, marker.y, marker.type, featureKindOf(marker), marker.adventureKind,
    presentAsOf(marker), featurePhase(marker), marker.looted ? 1 : 0, marker.studioHidden ? 1 : 0,
    marker.type === "spawn" || marker.studioHidden ? marker.name : "",
  ].join(":");
}

function drawMarkerLabel(c, x, y, size, text, color) {
  c.font = "600 " + Math.max(8, size * 0.16) + "px system-ui";
  c.fillStyle = color;
  c.textAlign = "center";
  c.textBaseline = "top";
  c.fillText(text, x, y + size * 0.22);
}

function drawStudioHiddenMark(c, x, y, size, source, label) {
  const radius = size * 0.2;
  c.strokeStyle = "#9ec5ff";
  c.fillStyle = "#263b51";
  c.lineWidth = Math.max(1.2, size * 0.025);
  c.setLineDash([Math.max(2, size * 0.05), Math.max(2, size * 0.04)]);
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.setLineDash([]);
  drawBoardIcon(c, source, x, y, size * 0.23, "#d7e8ff");
  drawMarkerLabel(c, x, y, size, label.slice(0, 10), "#d7e8ff");
}

function drawWorldFeature(c, map, marker) {
  const [x, y] = cellCenter(map, marker);
  const size = map.size;
  if (marker.type === "spawn") {
    c.save();
    drawBoardIcon(c, "entity/location", x, y, size * 0.3, "#9ce4b5", true);
    if (marker.name) drawMarkerLabel(c, x, y, size, marker.name, "#d9ffe6");
    c.restore();
    return;
  }

  const present = presentAsOf(marker);
  const phase = featurePhase(marker);
  if (!featureMarkerVisible(marker, present, phase)) return;

  const kind = marker.adventureKind ?? featureKindOf(marker);
  const hinted = phase === "hinted" || marker.type === "hint";
  const spent = phase === "triggered" || phase === "resolved" || marker.looted;
  const source = Object.hasOwn(featureIcons, kind) ? featureIcons[kind] : "entity/object";
  c.save();
  if (present === "none") {
    c.globalAlpha = 0.75;
    drawStudioHiddenMark(c, x, y, size, source, String(marker.name || kind));
  } else if (present === "trapMark") {
    c.globalAlpha = spent ? 0.55 : 1;
    drawBoardIcon(c, kind === "hazard" ? "game/hazard" : "game/trap", x, y, size * 0.36, "#ff9f8a", true);
  } else if (present === "bag" || present === "chest") {
    c.globalAlpha = hinted ? 0.55 : spent ? 0.45 : 1;
    drawBoardIcon(c, present === "bag" ? "entity/pack" : "entity/loot", x, y, size * 0.3, "#f4d689", true);
  } else {
    c.globalAlpha = hinted ? 0.6 : spent ? 0.45 : 1;
    const glyph = hinted && !marker.studioHidden ? "entity/object" : source;
    const color = kind === "trap" || kind === "hazard" ? "#ff9f8a" : "#d8e7f1";
    drawBoardIcon(c, glyph, x, y, size * 0.29, color, true);
  }
  c.restore();
}

/** Feature under a map pixel for hover tooltips (trap marks, treasure, props). */
export function featureAtPoint(map, markers, px, py) {
  if (!map || !markers?.length) return null;
  const cellW = map.cellWidth ?? map.size;
  const cellH = map.cellHeight ?? map.size;
  let best = null;
  let bestDist = Infinity;
  for (const marker of markers) {
    if (!Number.isInteger(marker.x) || !Number.isInteger(marker.y)) continue;
    if (marker.type === "spawn") continue;
    const present = presentAsOf(marker);
    if (!featureMarkerVisible(marker, present, featurePhase(marker))) continue;
    const [cx, cy] = cellCenter(map, marker);
    const dist = Math.hypot(px - cx, py - cy);
    const reach = map.size * (present === "trapMark" ? 0.42 : present === "none" ? 0.4 : 0.36);
    if (dist <= reach && dist < bestDist) {
      best = marker;
      bestDist = dist;
    }
  }
  return best;
}

const backgroundFrames=new WeakMap();
/** Use the same live reveal for both fog and roof cutaways. */
function drawVisionCutRoof(c, map, battle, roofArt, fog, fogColor) {
  if (!roofArt?.naturalWidth) return;
  const dest = artworkDestination(map, battle?.artworkFit);
  if (!(dest.width > 0 && dest.height > 0)) return;
  c.save();
  c.globalAlpha = 1;
  c.drawImage(roofArt, 0, 0, roofArt.naturalWidth, roofArt.naturalHeight, dest.x, dest.y, dest.width, dest.height);
  if (fog?.polygons) {
    const {reveal, bounds} = dynamicFogTexture(map, fog, fogColor);
    if (bounds) {
      const [x, y, cellW, cellH] = cellBounds(map, bounds);
      c.globalCompositeOperation = "destination-out";
      c.imageSmoothingEnabled = true;
      c.drawImage(reveal, x, y, cellW * bounds.cols, cellH * bounds.rows);
    }
  } else if (fog?.visible?.size) {
    // Fallback when polygons are missing — still better than a hard opaque roof.
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#fff";
    for (const key of fog.visible) {
      const [x, y] = key.split(":").map(Number);
      if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
      c.fillRect(...cellBounds(map, { x, y }));
    }
  }
  c.restore();
}

function drawCarriedLight(c,map,battle,actor,light,fog,mask) {
  if (!/^#[0-9a-f]{6}$/i.test(light.color) || light.radius > 180 || light.radius < 5) return;
  const points = mask?.points ?? itemLightPolygon(battle,map,actor,light.radius);
  if (!points.length || !mask && fog && !fog.visible.has(keyAt(Math.round(actor.x),Math.round(actor.y)))) return;
  const [x,y] = cellCenter(map,actor);
  const radius = light.radius/5*map.size;
  c.save();
  polygon(c,points.map(point=>[map.offsetX+point.x*(map.cellWidth ?? map.size),map.offsetY+point.y*(map.cellHeight ?? map.size)]));
  c.clip();
  c.globalCompositeOperation = 'screen';
  const glow = c.createRadialGradient(x,y,0,x,y,radius);
  const flicker=mask?.flicker&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const phase=performance.now()/210+actor.x*.73+actor.y*.38;
  if(flicker)c.globalAlpha=.87+Math.sin(phase)*.08+Math.sin(phase*1.8)*.04;
  glow.addColorStop(0,light.color+'5c');
  glow.addColorStop(.45,light.color+'2e');
  glow.addColorStop(1,light.color+'00');
  c.fillStyle = glow;
  c.fillRect(x-radius,y-radius,radius*2,radius*2);
  c.restore();
}

export function drawGrid(canvas, view, map, battle, {room, selected, target, hovered, cursor, art, path, visible, fog, footprint, movementTactics, tacticalOverlay, tacticalSight, partyId, placement, sightCones = [], showRegions = true, markers = [], tokenImages, tokenPositions, movementLabels, hasSummonAnimation, overlay = "artwork", wallEditor, wallPreview, showWalls = false, showDoorHints = false, doorPicking = false, backgroundKey,boardEffects,veil=0,roofArt=null,roofOpacity=0.45,roofCutaway=false,leapCells}) {
  // Match the display density while keeping the backing buffer bounded by the visible area.
  const ratio = rasterPixelRatio(view.width,view.height,view.ratio);
  const pixelsWide = Math.max(1,Math.floor(view.width*ratio));
  const pixelsHigh = Math.max(1,Math.floor(view.height*ratio));
  if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
  if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
  let c = canvas.getContext("2d");
  const mapScaleX = view.mapWidth/map.width, mapScaleY = view.mapHeight/map.height;
  const rasterScaleX = pixelsWide/view.width, rasterScaleY = pixelsHigh/view.height;
  const left = view.x/mapScaleX, top = view.y/mapScaleY;
  const width = view.width/mapScaleX, height = view.height/mapScaleY;
  const fogColor = view.backgroundColor ?? fogDark;
  c.save();
  c.setTransform(rasterScaleX*mapScaleX,0,0,rasterScaleY*mapScaleY,-view.x*rasterScaleX,-view.y*rasterScaleY);
  if (art?.detailTiles && backgroundKey) backgroundKey += "/art-tiles:"+art.detailTiles.revision;
  const cached=backgroundFrames.get(canvas),viewKey=[view.x,view.y,view.width,view.height,view.mapWidth,view.mapHeight,ratio].join(':');
  const layered=backgroundKey && canvas.parentElement;
  const reuse=layered && cached?.key===backgroundKey && cached.viewKey===viewKey && cached.art===art;
  // Profile how often a paint has to rebuild artwork+fog instead of reusing the baked
  // background: `boardPanRebuild` is the camera exposing new pixels, `boardKeyRebuild`
  // is a real state/art/fog change.
  if(layered){
    if(reuse)perfCount("boardCacheHit");
    else {
      perfCount("boardCacheMiss");
      perfCount(cached && cached.key===backgroundKey ? "boardPanRebuild" : "boardKeyRebuild");
    }
  }
  const decal=Boolean(view.decal);
  liftLabel=decal?view.liftLabel??null:null;
  if(!reuse){
  c.fillStyle = "#1f2b24";
  if (decal) c.clearRect(left,top,width,height); else c.fillRect(left,top,width,height);
  if (!art && map.floorRows && !decal) {
    c.fillStyle = "#4b6551";
    for (const [row,spans] of Object.entries(map.floorRows)) {
      for (const [first,last] of spans) {
        const [x,y,w,h] = cellBounds(map,{x:first,y:Number(row)});
        c.fillRect(x,y,w*(last-first+1),h);
      }
    }
  }
  c.imageSmoothingQuality = "high";
  if (art) {
    const dest = artworkDestination(map, battle?.artworkFit, art.artworkBounds);
    const x0 = Math.max(left, dest.x);
    const y0 = Math.max(top, dest.y);
    const x1 = Math.min(left + width, dest.x + dest.width);
    const y1 = Math.min(top + height, dest.y + dest.height);
    if (x1 > x0 && y1 > y0 && dest.width > 0 && dest.height > 0) {
      const sx = (x0 - dest.x) / dest.width * art.naturalWidth;
      const sy = (y0 - dest.y) / dest.height * art.naturalHeight;
      const sw = (x1 - x0) / dest.width * art.naturalWidth;
      const sh = (y1 - y0) / dest.height * art.naturalHeight;
      c.drawImage(art, sx, sy, sw, sh, x0, y0, x1 - x0, y1 - y0);
      // Vision-cut roof is painted on the live overlay so moves don't rebuild the board cache.
      if (!roofCutaway && roofArt?.naturalWidth) {
        const rsx = (x0 - dest.x) / dest.width * roofArt.naturalWidth;
        const rsy = (y0 - dest.y) / dest.height * roofArt.naturalHeight;
        const rsw = (x1 - x0) / dest.width * roofArt.naturalWidth;
        const rsh = (y1 - y0) / dest.height * roofArt.naturalHeight;
        c.save();
        c.globalAlpha = Math.min(1, Math.max(0, Number(roofOpacity) || 0));
        c.drawImage(roofArt, rsx, rsy, rsw, rsh, x0, y0, x1 - x0, y1 - y0);
        c.restore();
      }
    }
    if (art.detailTiles) {
      const tiles=art.detailTiles;
      const detail=artworkDestination(map,battle?.artworkFit,tiles.bounds);
      const paintX=detail.width/tiles.sourceWidth,paintY=detail.height/tiles.sourceHeight;
      for (const tile of tiles.visible({left,top,width,height},detail,Math.min(mapScaleX,mapScaleY)*ratio)) {
        c.drawImage(tile.image,detail.x+tile.x*paintX,detail.y+tile.y*paintY,
          tile.image.naturalWidth*paintX,tile.image.naturalHeight*paintY);
      }
    }
  }
  // A detached demiplane has its own floor, beyond the printed map’s stonework.
  for (const room of map.schematicRooms ?? []) {
    for (let y=room.top;y<room.bottom;y++) for (let x=room.left;x<room.right;x++) {
      const [px,py,w,h]=cellBounds(map,{x,y});
      c.fillStyle=(x+y)%2 ? "#615e69" : "#6a6572";
      c.fillRect(px,py,w,h);
      c.strokeStyle="#453e4a";
      c.strokeRect(px,py,w,h);
    }
  }
  // Map Studio fog preview veil — part of the cached background (must be keyed in backgroundKey).
  const veilAlpha = Math.min(0.96, Math.max(0, Number(veil) || 0));
  if (veilAlpha > 0) {
    c.fillStyle = `rgba(6, 10, 14, ${veilAlpha})`;
    c.fillRect(left, top, width, height);
  }
  c.lineWidth = Math.max(1,map.size *.042);

  for (const {id, points} of showRegions && !decal ? map.regions : []) {
    polygon(c,points);
    c.fillStyle = id === room?.id ? "#c9a65c51" : art ? "#dcd7b818" : "#4b6551";
    c.fill();
    c.strokeStyle = id === room?.id ? "#f3cd7f" : art ? "#dad6b371" : "#809481";
    c.stroke();
  }

  const layer = decal || overlay === "none" ? null : overlay === "artwork" ? (art ? null : "tactical") : overlay;
  if (layer) {
    const spacing = layer === "printed" && map.printedGrid ? map.printedGrid : {
      x:map.offsetX,y:map.offsetY,width:map.cellWidth ?? map.size,height:map.cellHeight ?? map.size,
    };
    const grid = new Path2D();
    for (let x=firstLine(spacing.x,spacing.width);x<=map.width;x+=spacing.width) {
      grid.moveTo(x,0); grid.lineTo(x,map.height);
    }
    for (let y=firstLine(spacing.y,spacing.height);y<=map.height;y+=spacing.height) {
      grid.moveTo(0,y); grid.lineTo(map.width,y);
    }
    c.lineWidth = Math.max(1,map.size*(layer==="printed" ? .028 : .019));
    c.strokeStyle = art ? (layer==="printed" ? "#ffbe63c4" : "#62d7d691") : "#ced9c34a";
    c.stroke(grid);
  }

  for (const {entry, points} of showRegions && !decal ? map.regions : []) {
    const label = /^([A-Za-z]?\d+[A-Za-z]?)\./.exec(entry?.name ?? "")?.[1];
    if (!label) continue;
    const [x,y] = points.reduce(([x,y],[px,py]) => [x+px/points.length,y+py/points.length],[0,0]);
    c.textAlign = "center"; c.textBaseline = "middle";
    c.font = "700 " + map.size*.72 + "px system-ui";
    c.lineWidth = map.size * .05;
    c.strokeStyle = "#25352c";
    c.fillStyle = "#e3d4a4";
    c.strokeText(label,x,y);
    c.fillText(label,x,y);
  }

  // A drawn map's 2.5D floor marks its own ground effects; a generated floor builds them in 3D.
  for (const [pair, value] of Object.entries(decal && !view.terrain ? {} : battle.terrain)) {
    const [x,y] = pair.split(":").map(Number);
    c.fillStyle = value === "wall" ? "#111713dd"
      : value === "water" ? "#2a6f9ecc"
      : value === "deep" ? "#1d5585dd"
      : value === "solid" ? "#1c3324cc"
      : value === "chasm" ? (map.pixel?.theme === "forge" ? "#c2410cee" : "#05070bee")
      : "#be874a8d";
    c.fillRect(...cellBounds(map,{x,y}));
  }

  // Placement strokes belong to the artwork layer. Player door hints are drawn after fog.
  if (wallEditor || showWalls) drawWallsAndDoors(c, map, battle, fog);
  else if (!decal) drawWallsAndDoors(c, map, battle, fog, { doorsOnly: true });

  // When layered, fog is painted on the token overlay so vision changes don't rebuild artwork.
  if (fog && !layered && !decal) drawFog(c,map,fog,fogColor);

  for (const surface of surfacesAt(battle, map.key)) {
    for (const key of surface.cells) {
      const [x,y] = key.split(":").map(Number);
      if (!fog || fog.visible.has(key) || hasExplored(fog.memory,x,y)) drawSurface(c,cellBounds(map,{x,y}),surface.kind,x,y);
    }
  }

  for (const zone of battle.spellZones ?? []) {
    c.fillStyle = zone.tint ?? (zone.name === "Darkness" ? "#160e28a8" :
      ZONE_SHADE.find(([pattern]) => pattern.test(fxKey(zone.name)))?.[1] ??
      // Through a character's eyes a cloud stands in the air, and a strong wash under it would read as snow.
      (decal && view.eyes && EYES_CLOUDS.test(fxKey(zone.name)) ? "#b3cad224" : "#b3cad252"));
    for (const key of zone.cells) {
      const [x,y] = key.split(":").map(Number);
      if (!fog || fog.visible.has(key) || hasExplored(fog.memory,x,y)) {
        c.fillRect(...cellBounds(map,{x,y}));
        // The web's clip cannot be shown through a character's eyes, so the floor carries its strands.
        if (decal && view.eyes && /web/i.test(zone.name)) drawStrands(c,cellBounds(map,{x,y}),x,y);
        // Nor can the meadow's: the floor carries its flowers.
        if (decal && view.eyes && /arrow of renewal/i.test(zone.name)) drawBlossoms(c,cellBounds(map,{x,y}),x,y);
      }
    }
  }

  for (const marker of markers) {
    // Kennel hitch is rope-only — never draw the old rock/crate pip or PNG.
    if (isKennelTetherMarker(marker) || view.sceneryMarkers?.has(marker.id)) continue;
    drawWorldFeature(c, map, marker);
  }

  // Ropes from the kennel tether center to each still-tethered wolf.
  const rock = markers.find(isKennelTetherMarker)
    ?? (battle.features ?? []).find((feature) => feature.id === "LMoP|1ab|021|chain-pole" || feature.visual === "rock" || feature.type === "rock");
  if (rock && Number.isInteger(rock.x) && Number.isInteger(rock.y)) {
    const [px, py] = cellCenter(map, rock);
    c.save();
    c.lineCap = "round";
    c.setLineDash([]);
    for (const actor of battle.actors ?? []) {
      if (!actor.chained || actor.x == null || actor.dead) continue;
      const [wx, wy] = cellCenter(map, actor);
      c.strokeStyle = "#6b4f33";
      c.lineWidth = Math.max(2, map.size * .034);
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(wx, wy);
      c.stroke();
      c.strokeStyle = "#c4a574aa";
      c.lineWidth = Math.max(1, map.size * .014);
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(wx, wy);
      c.stroke();
    }
    c.restore();
  }

  }
  c.restore();
  if(layered){
    const overlay=cached?.overlay ?? document.createElement('canvas');
    if(!cached?.overlay){overlay.className='board-raster board-token-layer';overlay.setAttribute('aria-hidden','true');canvas.parentElement.append(overlay);}
    if (cached?.viewKey!==viewKey) overlay.style.cssText=canvas.style.cssText;
    if(overlay.width!==canvas.width)overlay.width=canvas.width;if(overlay.height!==canvas.height)overlay.height=canvas.height;
    c=overlay.getContext('2d');c.clearRect(0,0,overlay.width,overlay.height);c.imageSmoothingQuality='high';
    backgroundFrames.set(canvas,{key:backgroundKey,viewKey,overlay,art});
  }else if(cached){cached.overlay?.remove();backgroundFrames.delete(canvas);}
  c.save();c.setTransform(rasterScaleX*mapScaleX,0,0,rasterScaleY*mapScaleY,-view.x*rasterScaleX,-view.y*rasterScaleY);
  if (roofCutaway && roofArt?.naturalWidth) {
    c.imageSmoothingEnabled = true;
    drawVisionCutRoof(c, map, battle, roofArt, fog, fogColor);
  }
  // Carried bodies are held (hidden); dragged bodies stay visible on the ground behind the mover.
  const tokens = (visible ? battle.actors.filter(actor=>visible.has(actor.id)) : battle.actors).filter(actor=>!actor.carriedBy).map(actor=>{
    const position=tokenPositions?.get(actor.id)??actor;
    const shown=boardEffects?.position(actor.id,position)??position;
    return shown===actor?actor:{...actor,x:shown.x,y:shown.y};
  });
  const authored=sceneLighting(battle,map).mode==='authored';
  if (!decal && (layered || !fog)) {
    if(authored){
      c.save();
      clipLightSight(c,map,fog);
      for(const light of lightMasks(movingLightBoard(battle,map,tokenPositions),map)){
        // A floor full of torches only pays for the ones on screen.
        const [x,y]=cellCenter(map,light),reach=light.dim/5*map.size;
        if(x+reach<left||x-reach>left+width||y+reach<top||y-reach>top+height)continue;
        drawCarriedLight(c,map,battle,light,{...light,radius:light.dim},fog,light);
      }
      c.restore();
    }else for (const actor of tokens.filter(occupies)) for (const light of carriedLights(actor)) drawCarriedLight(c,map,battle,actor,light,fog);
  }
  if (fog && layered) {
    c.imageSmoothingEnabled = true;
    drawFog(c,map,fog,fogColor);
  }
  drawAftermath(c,map,boardEffects?.decals??[],tacticalSight??fog?.visible);
  // Delayed lair / ritual telegraphs live on the live overlay, not the cached
  // scenery layer, so scheduling or resolving one never leaves a stale footprint.
  drawHazardTelegraphs(c,map,battle,{visible:tacticalSight ?? fog?.visible,partyId});
  if (footprint?.size) {
    c.fillStyle = "#d6814380";
    for (const key of footprint) {
      if (fog && !fog.visible.has(key) && !hasExplored(fog.memory,...key.split(":").map(Number))) continue;
      const [x,y] = key.split(":").map(Number);
      c.fillRect(...cellBounds(map,{x,y}));
    }
  }
  if (placement?.cells.length) {
    // Where the DM is about to set a creature down: green with room, red without, plain before one is chosen.
    const [fill,line]=placement.fits===undefined ? ['rgba(255,237,170,.24)','#ffedaa'] :
      placement.fits ? ['rgba(120,214,150,.36)','#c9ffd8'] : ['rgba(224,92,72,.45)','#ffab97'];
    c.save();c.fillStyle=fill;c.strokeStyle=line;c.lineWidth=map.size*.045;
    for (const cell of placement.cells) {
      const [x,y,width,height]=cellBounds(map,cell);
      c.fillRect(x,y,width,height);c.strokeRect(x,y,width,height);
    }
    c.restore();
  }
  const scale=Math.min(mapScaleX,mapScaleY);
  const overToken=cursor&&tokens.some(actor=>(occupies(actor)||defeatedCreature(actor))&&containsCell(actor,cursor.x,cursor.y));
  for (const cone of sightCones) {
    c.fillStyle=cone.state==='alerted' ? 'rgba(217,91,76,.24)' :
      cone.state==='suspicious' ? 'rgba(232,176,83,.23)' : 'rgba(232,212,150,.14)';
    for (const cell of cone.cells) c.fillRect(...cellBounds(map,cell));
  }
  const transients=tacticalOverlay?.frame(tacticalSight);
  drawAllyAims(c,map,transients?.ghosts,tokens);
  const hoveredDoor=typeof hovered==="string" && hovered.startsWith("door:") ? hovered.slice(5) : null;
  if (leapCells?.length) {
    c.save();
    c.fillStyle='rgba(255,231,166,.16)';c.strokeStyle='rgba(255,231,166,.34)';c.lineWidth=1/Math.max(.01,scale);
    for (const cell of leapCells) {
      if (fog && !fog.visible.has(keyAt(cell.x,cell.y)) && !hasExplored(fog.memory,cell.x,cell.y)) continue;
      const [x,y,w,h]=cellBounds(map,cell);
      c.fillRect(x,y,w,h);c.strokeRect(x,y,w,h);
    }
    c.restore();
  }
  if (!hoveredDoor && (path?.length || cursor?.movement && !hovered && !overToken)) {
    const hoveringFeature = typeof hovered === "string" && hovered.startsWith("feature:");
    drawMovement(c, map, cursor, path, scale, fog, !hoveringFeature);
  }
  if (!hoveredDoor) drawMovementTactics(c,map,movementTactics,tokens,tacticalSight,fog,scale);
  if (showDoorHints && !wallEditor && !showWalls) {
    drawVisibleDoorHints(c,map,battle,fog,scale,{left,top,right:left+width,bottom:top+height},
      {artwork:Boolean(art)||decal,picking:doorPicking,hoveredDoor});
  }
  const highlight=actor=>actor.id===selected?'#ffe7a6':actor.id===target?'#ffb6a6':actor.id===hovered?'#fff7dc':'';
  // Living tokens (and their HP bars) appear on top when they share a defeated creature's square.
  if (!decal) {
  for (const actor of tokens.filter(defeatedCreature)) drawToken(c,map,actor,tokenImages?.get(actor.id),highlight(actor),scale,hasSummonAnimation);
  for (const actor of tokens.filter(occupies)){
    const offset=boardEffects?.offset(actor.id);
    const shown=offset?{...actor,x:actor.x+offset.x,y:actor.y+offset.y}:actor;
    drawToken(c,map,shown,tokenImages?.get(actor.id),highlight(actor),scale,hasSummonAnimation);
  }
  drawPets(c,map,battle,visible);
  if (placement?.figure) {
    c.save();c.globalAlpha=.55;
    drawToken(c,map,placement.figure,tokenImages?.get(placement.figure.id),'',scale,hasSummonAnimation);
    c.restore();
  }
  for (const actor of tokens.filter(defeatedCreature)) drawTokenHealth(c,map,actor,mapScaleX,mapScaleY,{selected:actor.id===selected,altitudeLabel:slumbers(actor)?'Zzz… asleep':elevationLabel(battle,actor)});
  for (const actor of tokens.filter(occupies)) drawTokenHealth(c,map,actor,mapScaleX,mapScaleY,{selected:actor.id===selected,altitudeLabel:slumbers(actor)?'Zzz… asleep':elevationLabel(battle,actor)});
  }
  for(const actor of tokens) {
    const label=movementLabels?.get(actor.id);if(!label) continue;
    const [x,y]=cellCenter(map,actor),top=y-tokenRadius(map,actor)-map.size*.12;
    if(liftLabel){liftLabel({text:label.text,color:'#f5e7c6',x,y,actorId:actor.id});continue;}
    c.font='600 '+map.size*.18+'px system-ui';c.textAlign='center';c.textBaseline='bottom';
    const width=c.measureText(label.text).width+map.size*.16;
    c.fillStyle='#122b23ed';c.fillRect(x-width/2,top-map.size*.24,width,map.size*.29);c.fillStyle='#f5e7c6';c.fillText(label.text,x,top);
  }

  if (cursor) {
    if (cursor.edge && (cursor.tool === "wall" || cursor.tool === "door" || cursor.tool === "erase-wall")) {
      const cw = map.cellWidth ?? map.size;
      const ch = map.cellHeight ?? map.size;
      const p1x = map.offsetX + cursor.edge.x1 * cw;
      const p1y = map.offsetY + cursor.edge.y1 * ch;
      const p2x = map.offsetX + cursor.edge.x2 * cw;
      const p2y = map.offsetY + cursor.edge.y2 * ch;
      c.save();
      c.lineCap = "round";
      c.lineWidth = Math.max(3, map.size * 0.12);
      c.strokeStyle = cursor.tool === "erase-wall" ? "#ff4d4dee" : cursor.tool === "door" ? "#f5b041ee" : "#2ecc71ee";
      c.beginPath();
      c.moveTo(p1x, p1y);
      c.lineTo(p2x, p2y);
      c.stroke();
      c.restore();
    } else if (!cursor.movement && !overToken && !hovered) {
      c.strokeStyle = "#ffedaa";
      c.lineWidth = map.size * .055;
      const [x,y,width,height]=cellBounds(map,cursor);
      c.strokeRect(x+.04*width,y+.04*height,.92*width,.92*height);
    }
  }
  drawTacticalPings(c,map,transients?.pings);
  wallEditor?.draw(c,map,mapScaleX,mapScaleY);
  if (wallPreview?.length) {
    const cw=map.cellWidth ?? map.size, ch=map.cellHeight ?? map.size;
    c.beginPath();
    for (const {x1,y1,x2,y2} of wallPreview) {
      c.moveTo(map.offsetX+x1*cw,map.offsetY+y1*ch);
      c.lineTo(map.offsetX+x2*cw,map.offsetY+y2*ch);
    }
    c.strokeStyle="#45ffd4";
    c.lineWidth=Math.max(map.size*.08,1.25/Math.min(mapScaleX,mapScaleY));
    c.stroke();
  }
  c.restore();
}

function drawStrands(c,[left,top,width,height],x,y){
  const at=(u,v)=>[left+u*width,top+v*height],lean=((x*7+y*13)%5)/10+.3;
  c.save();c.strokeStyle='#f4f1e8d9';c.lineWidth=Math.max(1,width/18);c.beginPath();
  for (const [from,to] of [[[0,0],[1,1]],[[1,0],[0,1]],[[0,lean],[1,1-lean]],[[lean,0],[1-lean,1]]]) {c.moveTo(...at(...from));c.lineTo(...at(...to));}
  c.moveTo(...at(.5,.22));for (const corner of [[.78,.5],[.5,.78],[.22,.5],[.5,.22]]) c.lineTo(...at(...corner));
  c.stroke();c.restore();
}

const BLOSSOMS=['#ff9fc4','#c9a6ff','#ffd766','#fff6ea'];
/** Two small flowers to a square, placed and coloured by the square so they hold still between redraws. */
function drawBlossoms(c,[left,top,width,height],x,y){
  const dot=Math.max(1,width/14);
  c.save();
  for(let i=0;i<2;i++){
    const roll=Math.imul(x*73856093^y*19349663^(i+1)*83492791,2654435761)>>>0;
    const u=left+(.14+(i*.4)+((roll>>>4)%28)/100)*width,v=top+(.16+((roll>>>12)%68)/100)*height;
    const square=(dx,dy,colour)=>{c.fillStyle=colour;c.fillRect(u+dx*dot-dot/2,v+dy*dot-dot/2,dot,dot);};
    square(-1.6,1.6,'#2f7a35');square(1.6,1.6,'#2f7a35');
    const petal=BLOSSOMS[(roll>>>20)%BLOSSOMS.length];
    for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]) square(dx,dy,petal);
    square(0,0,'#ffe27a');
  }
  c.restore();
}

function drawAftermath(c,map,decals,visible){
  for(const decal of decals){
    if(visible&&!visible.has(keyAt(decal.x,decal.y)))continue;
    const [x,y]=cellCenter(map,decal);
    const fade=Math.max(.18,1-(performance.now()-decal.at)/80000);
    const color={fire:'#241713',cold:'#b4e8f5',thunder:'#eee0bd',force:'#bea9dd'}[decal.kind];
    const radius=map.size*.42;
    const tint=c.createRadialGradient(x,y,0,x,y,radius);
    tint.addColorStop(0,color+'96');tint.addColorStop(1,color+'00');
    c.save();c.globalAlpha=fade;c.fillStyle=tint;
    c.fillRect(x-radius,y-radius,radius*2,radius*2);
    c.restore();
  }
}

function drawHazardTelegraphs(c,map,battle,{visible,partyId}) {
  for (const hazard of visibleHazardTelegraphs(battle,{sceneKey:map.key,partyId,visible})) {
    c.fillStyle=hazard.tint ?? '#c45c2a55';
    c.strokeStyle=hazard.tint ?? '#c45c2acc';
    c.lineWidth=Math.max(1,map.size*.03);
    for (const key of hazard.cells) {
      const [x,y]=key.split(':').map(Number);
      const bounds=cellBounds(map,{x,y});
      c.fillRect(...bounds);
      c.strokeRect(...bounds);
    }
  }
}

function drawAllyAims(c,map,ghosts,tokens) {
  for (const ghost of ghosts ?? []) {
    if (!ghost.tiles.length) continue;
    c.fillStyle=ghost.mode==='move' ? '#75bde64d' : '#b38bdf55';
    c.strokeStyle=ghost.mode==='move' ? '#a3dafa' : '#ddbcff';
    c.lineWidth=map.size*.038;
    for (const [x,y] of ghost.tiles) {
      const [left,top,w,h]=cellBounds(map,{x,y});
      c.fillRect(left+w*.09,top+h*.09,w*.82,h*.82);
      c.strokeRect(left+w*.09,top+h*.09,w*.82,h*.82);
    }
    const ally=tokens.find(actor=>actor.id===ghost.actorId);
    if (ally) {
      const [x,y]=ghost.tiles.at(-1),[left,top,w,h]=cellBounds(map,{x,y});
      c.save();
      c.beginPath();c.rect(left,top,w,h);c.clip();
      tacticalBadge(c,left+w/2,top+h*.26,map.size*.75,ally.name.trim().split(/\s+/)[0],c.strokeStyle);
      c.restore();
    }
  }
}

// A tilted board takes its words from here and stands them upright itself; flat boards draw them.
let liftLabel=null;
function tacticalBadge(c, x, y, unit, label, color, px, glyph, anchor) {
  if(liftLabel){liftLabel({text:label,color,x,y,...anchor});return;}
  const font=px ? Math.max(9*px,Math.min(unit*.32,12*px)) : unit*.22;
  const height=font*1.8,padding=font*.65,iconGap=glyph?font*1.35:0;
  c.font='600 '+font+'px system-ui';
  c.textAlign='center'; c.textBaseline='middle';
  const width=c.measureText(label).width+2*padding+iconGap;
  c.beginPath();c.roundRect(x-width/2,y-height/2,width,height,height*.42);
  c.fillStyle='#14221eef';c.fill();
  c.strokeStyle=px?'#d3e4ce38':'#d3e4ce22';c.lineWidth=px??unit*.018;c.stroke();
  if(glyph)drawBoardIcon(c,glyph,x-width/2+padding+font*.5,y,font*.92,color);
  c.fillStyle=color;c.fillText(label,x+iconGap/2,y);
}

function drawMovementTactics(c,map,tactics,tokens,sight,fog,scale) {
  if (!tactics) return;
  const unit=map.size,px=1/Math.max(.01,scale);
  const seen=({x,y})=>!sight||sight.has(keyAt(x,y));
  c.save();
  c.strokeStyle='#e5c181b9';
  c.lineWidth=Math.min(unit*.04,1.25*px);
  c.lineCap='round';
  for (const step of tactics.difficult) {
    if (fog && !seen(step) && !hasExplored(fog.memory,step.x,step.y)) continue;
    const [x,y,w,h]=cellBounds(map,step);
    c.beginPath();
    const size=Math.min(unit*.19,7*px);
    c.moveTo(x+w*.5-size,y+h*.5+size*.9);c.lineTo(x+w*.5+size,y+h*.5+size*.9);
    c.moveTo(x+w*.5-size*.62,y+h*.5+size*1.6);c.lineTo(x+w*.5+size*.62,y+h*.5+size*1.6);
    c.stroke();
  }
  const shown=new Set();
  for (const threat of tactics.oaThreats) {
    if (!seen(threat.fromCell) || !seen(threat.toCell)) continue;
    const edge=keyAt(threat.fromCell.x,threat.fromCell.y)+'>'+keyAt(threat.toCell.x,threat.toCell.y);
    if(shown.has(edge)) continue;
    shown.add(edge);
    const [x,y]=cellCenter(map,threat.fromCell),[endX,endY]=cellCenter(map,threat.toCell);
    const midX=x+(endX-x)*.57,midY=y+(endY-y)*.57,radius=Math.min(unit*.25,10*px);
    c.beginPath();c.arc(midX,midY,radius,0,Math.PI*2);
    c.fillStyle='#392721f5';c.fill();c.strokeStyle='#f1a783';c.lineWidth=1.5*px;c.stroke();
    drawBoardIcon(c,'weapon/sword',midX,midY,radius*1.03,'#ffd7bf');
  }
  for (const entry of tactics.sightlines) {
    const target=tokens.find(token=>token.id===entry.id);
    if (!target || !actorCells(target).some(seen)) continue;
    if(entry.visible && entry.cover==='none' && entry.destinationCover==='none') continue;
    const tier={none:'',half:'+2',threeQuarters:'+5',total:'full'};
    const cover=tier[entry.cover], destination=tier[entry.destinationCover];
    const label=cover || destination ? [cover && 'Target cover '+cover,destination && 'Your cover '+destination].filter(Boolean).join(' · ') : 'Out of sight';
    const [x,y]=cellCenter(map,target);
    tacticalBadge(c,x,y-tokenRadius(map,target)-13*px,unit,label,entry.visible ? '#e9dbb9' : '#c5d3ce',px,undefined,{x,y,actorId:target.id});
  }
  c.restore();
}

function drawTacticalPings(c,map,pings) {
  for (const ping of pings ?? []) {
    const [left,top,w,h]=cellBounds(map,ping);
    const [x,y]=cellCenter(map,ping);
    const unit=Math.min(w,h);
    c.save();
    c.beginPath();c.rect(left,top,w,h);c.clip();
    c.strokeStyle=ping.color;c.lineWidth=unit*.055;
    c.globalAlpha=Math.min(1,(1-ping.progress)*3);
    const phase=ping.progress*3%1;
    c.beginPath();c.arc(x,y,unit*(.15+.32*phase),0,Math.PI*2);c.stroke();
    tacticalBadge(c,x,y+unit*.3,unit*.64,pingNames[ping.kind],ping.color);
    c.restore();
  }
}

function doorEndpoints(map,door) {
  const cw = map.cellWidth ?? map.size;
  const ch = map.cellHeight ?? map.size;
  return [map.offsetX+door.x1*cw,map.offsetY+door.y1*ch,map.offsetX+door.x2*cw,map.offsetY+door.y2*ch];
}

function appendDoorSpans(c,[x1,y1,x2,y2],spans) {
  const dx=x2-x1, dy=y2-y1;
  for (const [from,to] of spans) {
    c.moveTo(x1+dx*from,y1+dy*from);
    c.lineTo(x1+dx*to,y1+dy*to);
  }
}

export function drawVisibleDoorHints(c,map,battle,fog,scale,viewBounds,{artwork=false,picking=false,hoveredDoor=null}={}) {
  if (fog && !fog.visible || artwork && !picking && !hoveredDoor) return;
  const closed=[],open=[];
  for (const door of getWallData(map,battle)?.doors ?? []) {
    const hovered=door.id===hoveredDoor;
    if (door.state==="window" || door.state==="secret" && !hovered) continue;
    if (artwork && !picking && !hovered) continue;
    const points=doorEndpoints(map,door), [x1,y1,x2,y2]=points;
    if (viewBounds && (Math.max(x1,x2)<viewBounds.left || Math.min(x1,x2)>viewBounds.right ||
        Math.max(y1,y2)<viewBounds.top || Math.min(y1,y2)>viewBounds.bottom)) continue;
    const spans=visibleDoorSpans(door,fog?.visible);
    if (!spans.length) continue;
    if (artwork || hovered) drawDoorCue(c,points,spans,map.size,scale,hovered);
    if (!artwork && door.state!=="secret") (door.state==="open" ? open : closed).push({points,spans});
  }
  if (!closed.length && !open.length) return;
  const edgeWidth=Math.max(1.4/scale,map.size*.06);
  c.save();
  c.lineCap="round";
  for (const [isOpen,doors] of [[false,closed],[true,open]]) {
    if (!doors.length) continue;
    c.setLineDash(isOpen ? [Math.max(2/scale,map.size*.12),Math.max(2/scale,map.size*.10)] : []);
    c.beginPath();
    for (const {points,spans} of doors) appendDoorSpans(c,points,spans);
    c.strokeStyle="#211a13dc";
    c.lineWidth=edgeWidth+1.6/scale;
    c.stroke();
    c.strokeStyle=isOpen ? "#d5c4a4" : "#e8c58e";
    c.lineWidth=edgeWidth;
    c.stroke();
  }
  c.restore();
}

// Put the interaction marks beside the visible portion of the doorway.
function drawDoorCue(c,[x1,y1,x2,y2],spans,size,scale,hovered) {
  const dx=x2-x1,dy=y2-y1,length=Math.hypot(dx,dy);
  if (!length) return;
  const [from,to]=spans.reduce((longest,span)=>span[1]-span[0]>longest[1]-longest[0] ? span : longest);
  const middle=(from+to)/2;
  const gap=Math.max(size*.22,5/scale),half=Math.min(size*.10,4/scale,(to-from)*length/2);
  const ux=dx/length,uy=dy/length;
  c.save();
  c.lineCap="round";
  c.setLineDash([]);
  c.beginPath();
  for (const offset of [-gap,gap]) {
    const x=x1+dx*middle-uy*offset,y=y1+dy*middle+ux*offset;
    c.moveTo(x-ux*half,y-uy*half);
    c.lineTo(x+ux*half,y+uy*half);
  }
  c.strokeStyle="#211a13b0";
  c.lineWidth=3/scale;
  c.stroke();
  c.strokeStyle=hovered ? "#fff0c9" : "#dec8a5c4";
  c.lineWidth=1.25/scale;
  c.stroke();
  c.restore();
}

export function drawWallsAndDoors(c, map, battle, fog, { doorsOnly = false } = {}) {
  const wallData = getWallData(map, battle);
  if (!wallData || (!wallData.walls?.length && !wallData.doors?.length)) return;
  const cw = map.cellWidth ?? map.size;
  const ch = map.cellHeight ?? map.size;
  const toPx = (gx, gy) => [map.offsetX + gx * cw, map.offsetY + gy * ch];

  // Draw walls
  if (!doorsOnly && wallData.walls?.length) {
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";

    // 1. Shadow / outline
    c.beginPath();
    for (const w of wallData.walls) {
      if (w.blocksVision === false) continue;
      const [x1, y1] = toPx(w.x1, w.y1);
      const [x2, y2] = toPx(w.x2, w.y2);
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
    }
    c.strokeStyle = "#0e1512";
    c.lineWidth = Math.max(3, map.size * 0.12);
    c.stroke();

    // 2. Main stone
    c.strokeStyle = "#324339";
    c.lineWidth = Math.max(2, map.size * 0.08);
    c.stroke();

    // 3. Highlight line
    c.strokeStyle = "#536b5c";
    c.lineWidth = Math.max(1, map.size * 0.025);
    c.stroke();

    c.restore();
  }

  // In play mode, secret doors keep their wall treatment here. Visible doors are drawn later.
  for (const door of wallData.doors ?? []) {
    const [p1x, p1y] = toPx(door.x1, door.y1);
    const [p2x, p2y] = toPx(door.x2, door.y2);
    const mx = (p1x + p2x) / 2;
    const my = (p1y + p2y) / 2;
    const len = Math.hypot(p2x - p1x, p2y - p1y);
    const ang = Math.atan2(p2y - p1y, p2x - p1x);

    // Secret door in fog/player mode: draw as normal wall so players don't know
    if (door.state === "secret" && fog) {
      c.save();
      c.lineCap = "round";
      c.strokeStyle = "#0e1512";
      c.lineWidth = Math.max(3, map.size * 0.12);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.strokeStyle = "#324339";
      c.lineWidth = Math.max(2, map.size * 0.08);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.restore();
      continue;
    }

    if (doorsOnly) continue; // no door/window/secret FOW chrome or wood leaves in play

    if (door.state === "secret" && !fog) {
      // DM / editor view of secret door
      c.save();
      c.lineCap = "round";
      c.strokeStyle = "#b347d9";
      c.setLineDash([map.size * 0.08, map.size * 0.05]);
      c.lineWidth = Math.max(2, map.size * 0.08);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.setLineDash([]);
      // Badge [S]
      c.beginPath();
      c.arc(mx, my, map.size * 0.14, 0, Math.PI * 2);
      c.fillStyle = "#2d163d";
      c.fill();
      c.strokeStyle = "#d88bf5";
      c.lineWidth = map.size * 0.025;
      c.stroke();
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "700 " + (map.size * 0.18) + "px system-ui";
      c.fillStyle = "#f5d9ff";
      c.fillText("S", mx, my);
      c.restore();
      continue;
    }

    // Windows: FOW placement chrome (cyan rail + W badge) only in editor / showWalls.
    if (door.state === "window") {
      c.save();
      c.fillStyle = "#1e2823";
      c.beginPath();
      c.arc(p1x, p1y, map.size * 0.065, 0, Math.PI * 2);
      c.arc(p2x, p2y, map.size * 0.065, 0, Math.PI * 2);
      c.fill();
      c.lineCap = "round";
      c.strokeStyle = "#1a2e38";
      c.lineWidth = Math.max(3, map.size * 0.1);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.strokeStyle = "#7ec8e3";
      c.setLineDash([map.size * 0.06, map.size * 0.04]);
      c.lineWidth = Math.max(2, map.size * 0.06);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.setLineDash([]);
      c.beginPath();
      c.arc(mx, my, map.size * 0.12, 0, Math.PI * 2);
      c.fillStyle = "#16303a";
      c.fill();
      c.strokeStyle = "#a8e4f5";
      c.lineWidth = map.size * 0.022;
      c.stroke();
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "700 " + (map.size * 0.16) + "px system-ui";
      c.fillStyle = "#d7f3ff";
      c.fillText("W", mx, my);
      c.restore();
      continue;
    }

    // Editor / Tools: wood door leaves for placement feedback.
    c.save();
    c.fillStyle = "#1e2823";
    c.beginPath();
    c.arc(p1x, p1y, map.size * 0.065, 0, Math.PI * 2);
    c.arc(p2x, p2y, map.size * 0.065, 0, Math.PI * 2);
    c.fill();

    if (door.state === "open") {
      // Open passageway: dashed archway threshold
      c.strokeStyle = "#5a6e6255";
      c.setLineDash([map.size * 0.04, map.size * 0.04]);
      c.lineWidth = Math.max(1, map.size * 0.03);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.setLineDash([]);

      // Swung open door leaf pivoting from p1
      const swing = ang + Math.PI / 3;
      const sx = p1x + Math.cos(swing) * len * 0.85;
      const sy = p1y + Math.sin(swing) * len * 0.85;
      c.lineCap = "round";
      c.strokeStyle = "#1b110b";
      c.lineWidth = Math.max(3, map.size * 0.11);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(sx, sy); c.stroke();
      c.strokeStyle = "#7b431e";
      c.lineWidth = Math.max(2, map.size * 0.075);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(sx, sy); c.stroke();
      // Brass tip
      c.fillStyle = "#e8b348";
      c.beginPath(); c.arc(sx, sy, map.size * 0.035, 0, Math.PI * 2); c.fill();
    } else {
      // Closed or locked door leaf
      c.lineCap = "square";
      c.strokeStyle = "#170f0a";
      c.lineWidth = Math.max(3, map.size * 0.13);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.strokeStyle = "#6e3816";
      c.lineWidth = Math.max(2, map.size * 0.095);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.strokeStyle = "#9c5728";
      c.lineWidth = Math.max(1, map.size * 0.025);
      c.beginPath(); c.moveTo(p1x, p1y); c.lineTo(p2x, p2y); c.stroke();
      c.fillStyle = door.state === "locked" ? "#c0392b" : "#e8b348";
      c.beginPath();
      c.arc(mx, my, map.size * 0.04, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
}

export function nearestGridEdge(x, y, fx, fy) {
  const dLeft = fx;
  const dRight = 1 - fx;
  const dTop = fy;
  const dBottom = 1 - fy;
  const min = Math.min(dLeft, dRight, dTop, dBottom);
  if (min === dLeft) return {x1: x, y1: y, x2: x, y2: y + 1, orientation: "vertical"};
  if (min === dRight) return {x1: x + 1, y1: y, x2: x + 1, y2: y + 1, orientation: "vertical"};
  if (min === dTop) return {x1: x, y1: y, x2: x + 1, y2: y, orientation: "horizontal"};
  return {x1: x, y1: y + 1, x2: x + 1, y2: y + 1, orientation: "horizontal"};
}

export function gridPosition(map, surface, event) {
  const {x: px, y: py} = boardProjection(surface, map).unproject(event.clientX, event.clientY);
  const cellWidth = map.cellWidth ?? map.size;
  const cellHeight = map.cellHeight ?? map.size;
  const gx = (px - map.offsetX) / cellWidth;
  const gy = (py - map.offsetY) / cellHeight;
  const cellX = Math.floor(gx);
  const cellY = Math.floor(gy);
  const fx = gx - cellX;
  const fy = gy - cellY;
  return {
    ...cellAt(map,px,py),
    gx, gy, fx, fy, px, py,
    edge: nearestGridEdge(cellX, cellY, fx, fy),
    region: regionAt(map,px,py),
  };
}

export function terrainAt(battle,x,y,mode) {
  if (mode === "clear") delete battle.terrain[keyAt(x,y)];
  else battle.terrain[keyAt(x,y)] = mode;
}

// What lies on the floor, each told apart by colour and by its own marks.
// Wash, marks, and a rim round each square: much of the floor it lies on is brown wood.
const SURFACE_LOOK={oil:['#12100acc','#f5d76ee6','#d8b23ecc'],water:['#2f6fb866','#cfe8ff88','#8cc4f5aa'],ice:['#bfe9ff8c','#ffffffcc','#e8f8ffcc'],
  fire:['#ff5a1f8c','#ffd24ae6','#ffb43ccc'],bearings:['#0000003d','#dfe4ecf5','#c9ced688']};
function drawSurface(c,[left,top,width,height],kind,x,y){
  const [wash,mark,rim]=SURFACE_LOOK[kind],line=Math.min(width,height)*.05;
  c.save();
  c.fillStyle=wash;c.fillRect(left,top,width,height);
  c.strokeStyle=rim;c.lineWidth=line;c.strokeRect(left+line,top+line,width-line*2,height-line*2);
  c.fillStyle=mark;
  // Placed from the square's own numbers, so they stay put from one paint to the next.
  const at=step=>[left+width*(.12+((x*37+y*17+step*29)%71)/100),top+height*(.12+((x*13+y*43+step*53)%67)/100)];
  for(let step=0;step<(kind==='bearings'?7:3);step++){
    const [px,py]=at(step),size=Math.min(width,height);
    c.beginPath();
    if(kind==='fire'){c.moveTo(px,py-size*.16);c.lineTo(px+size*.07,py+size*.05);c.lineTo(px-size*.07,py+size*.05);}
    else if(kind==='ice')c.rect(px,py,size*.2,size*.03);
    else c.ellipse(px,py,size*(kind==='bearings'?.05:kind==='oil'?.13:.1),size*(kind==='bearings'?.05:.05),0,0,Math.PI*2);
    c.fill();
  }
  c.restore();
}
