import {visibleHazardTelegraphs} from './adventure-triggers.mjs';
import {carriedLights} from "./weapon-effects.mjs";
import {movingLightBoard,sceneLighting} from './adventure-lighting.mjs';
import {itemLightPolygon,lightMasks} from "./dynamic-fog.mjs";
import {drawTokenHealth} from './token-health.mjs';
import {elevationLabel} from './elevation.mjs';
import {drawMonsterArtwork} from "./monster-art.mjs";
import {keyAt, occupies} from "./combat.mjs";
import {regionAt} from "./encounters.mjs";
import {hasExplored} from "./fog-memory.mjs";
import {artworkDestination, cellAt, cellBounds, cellCenter, firstLine} from "./map-grid.mjs";
import {actorCells,tokenSize,tokenRadius,containsCell} from './actor-space.mjs';
import {getWallData,visibleDoorSpans} from "./map-walls.mjs";
import {perfCount} from "./perf.mjs";
import {pingNames} from "./tactical-overlays.mjs";

const maxRasterEdge = 4096;
const maxRasterPixels = 8 * 1024 * 1024;
const fogTextures = new WeakMap();
const fogDark = "#101a19";

function isKennelTetherMarker(marker) {
  if (!marker) return false;
  if (marker.id === "LMoP|1ab|021|chain-pole" || marker.featureId === "LMoP|1ab|021|chain-pole") return true;
  if (marker.type === "rock" || marker.visual === "rock" || marker.type === "pole" || marker.visual === "pole") return true;
  return typeof marker.image === "string" && /tether-rock|kennel\/tether/i.test(marker.image);
}

export const defeatedCreature = (actor) => !actor.carriedBy && Number.isInteger(actor.x) && Number.isInteger(actor.y) &&
  (Boolean(actor.draggedBy) || actor.dead && actor.side !== "party");

export function tokenAtPoint(map,battle,x,y,visible=null) {
  // Match the circles and stacking order used by drawGrid, including corpses.
  for(const drawn of [occupies,defeatedCreature]) for(let i=battle.actors.length-1;i>=0;i--) {
    const actor=battle.actors[i];
    if(!drawn(actor) || visible && !visible.has(actor.id)) continue;
    const [cx,cy]=cellCenter(map,actor);
    const radius=tokenRadius(map,actor);
    if(tokenSize(actor)>1 && containsCell(actor,(x-map.offsetX)/(map.cellWidth ?? map.size),(y-map.offsetY)/(map.cellHeight ?? map.size))) return actor;
    if(Math.hypot(x-cx,y-cy)<=radius || actor.dead && Math.hypot(x-cx-radius*.72,y-cy-radius*.72)<=map.size*.20) return actor;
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

/**
 * Low-res fog atlas: circular vision polygons + soft explored edges.
 * Stays efficient (capped atlas) while bilinear upscale avoids a square-cell look.
 */
function dynamicFogTexture(map,{visible,memory,polygons,settings},color) {
  const signature=JSON.stringify(settings),old=dynamicTextures.get(memory);
  if(old?.visible===visible && old.revision===memory.revision && old.signature===signature && old.color===color)return old.texture;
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

  // Live sight: raycast polygons are already circular / wall-bounded — feather the cutout.
  const mask = ensureFogScratch(entry, width, height, "visionMask");
  const m = mask.getContext("2d");
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.globalAlpha = 1;
  m.globalCompositeOperation = "source-over";
  m.filter = "none";
  m.clearRect(0, 0, width, height);
  const path = new Path2D();
  for (const points of polygons) {
    if (!points.length) continue;
    path.moveTo(points[0].x * sx, points[0].y * sy);
    for (const p of points.slice(1)) path.lineTo(p.x * sx, p.y * sy);
    path.closePath();
  }
  m.fillStyle = "#fff";
  m.fill(path);
  // Empty path + clip() can leave the veil fully opaque with no punch-outs (looks like a black board).
  if (polygons.some((points) => points.length)) {
    // Clip to the hard polygon so blur cannot leak past walls; feather only inward.
    c.save();
    c.clip(path);
    c.globalCompositeOperation = "destination-out";
    c.filter = `blur(${visionBlur}px)`;
    c.drawImage(mask, 0, 0);
    c.restore();
  }

  dynamicTextures.set(memory, {
    visible,
    revision: memory.revision,
    signature,
    color,
    texture,
    exploredMask: entry.exploredMask,
    exploredKey: entry.exploredKey,
    visionMask: entry.visionMask,
  });
  return texture;
}

const fogPaths=new WeakMap();
function drawFog(context,map,options,color) {
  const {visible,memory,dim}=options;
  const texture = options.polygons ? dynamicFogTexture(map,options,color) : fogTexture(visible,memory,color);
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
    let shade;
    if (dim?.size) {
      shade=new Path2D();
      for (const cell of dim) {
        const [col,row]=cell.split(':').map(Number);
        shade.rect(...cellBounds(map,{x:col,y:row}));
      }
    }
    paths={geometry,border,shade};
    fogPaths.set(options,paths);
  }
  context.save();
  context.fillStyle = color;
  context.fill(paths.border,"evenodd");
  // Bilinear upscale keeps the low-res fog atlas cheap while avoiding a square-cell silhouette.
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(texture,x,y,width,height);
  if (paths.shade) {
    context.fillStyle='rgba(13,16,25,.27)';
    context.fill(paths.shade);
  }
  context.restore();
}

const lightClipCache=new WeakMap();
function clipLightSight(c,map,fog){
  if(!fog?.visible)return;
  let clip=lightClipCache.get(fog);
  if(!clip){
    clip=new Path2D();
    for(const polygon of fog.polygons??[]){
      for(const [index,point] of polygon.entries()){
        const x=map.offsetX+point.x*(map.cellWidth??map.size);
        const y=map.offsetY+point.y*(map.cellHeight??map.size);
        if(index===0)clip.moveTo(x,y);else clip.lineTo(x,y);
      }
      clip.closePath();
    }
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

function drawMovement(c,map,cursor,path,scale,fog) {
  const known=cell=>!fog||fog.visible.has(keyAt(cell.x,cell.y))||hasExplored(fog.memory,cell.x,cell.y);
  const unit=Math.min(map.cellWidth??map.size,map.cellHeight??map.size);
  const px=1/Math.max(.01,scale);
  function tile(cell,fill,stroke){
    const [x,y,w,h]=cellBounds(map,cell);
    const inset=Math.min(w,h)*.07;
    c.beginPath();c.roundRect(x+inset,y+inset,w-2*inset,h-2*inset,unit*.09);
    c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=Math.min(unit*.045,1.5*px);c.stroke();}
  }
  c.save();
  const last=path?.at(-1);
  const painted=new Set(path?.length?[...actorCells(path[0]),...actorCells(last)].map(cell=>keyAt(cell.x,cell.y)):[]);
  for(const cell of path?.slice(1,-1)??[]){
    for(const square of actorCells(cell)){
      const key=keyAt(square.x,square.y);
      if(painted.has(key)||!known(square))continue;
      painted.add(key);
      tile(square,'#8ce2bc47');
    }
  }
  const destination=last??cursor;
  if(destination&&cursor?.known!==false&&known(destination)){
    const blocked=!last&&cursor?.blocked;
    const squares=blocked?[destination]:actorCells(destination);
    for(const square of squares)if(known(square)){
      tile(square,blocked?'#bf74564d':'#a6efc579',blocked?'#edb196':'#bdf7d7');
    }
    // Footprints glyph centered on the destination (mirrors aim cursors for Use/etc).
    if(!blocked){
      const [cx,cy]=cellCenter(map,destination);
      const size=Math.min(unit*.55,Math.max(14,18*px));
      drawFootprintsGlyph(c,cx,cy-unit*.06,size,'#e8f8ee');
    }
    const label=blocked?"Can't move here":cursor?.label;
    if(label){
      const [x,y]=cellCenter(map,destination);
      const font=Math.min(unit*.36,Math.max(unit*.18,12*px));
      const h=font*1.55,pad=font*.55;
      c.font='650 '+font+'px system-ui';
      const width=c.measureText(label).width+2*pad;
      c.textBaseline='middle';c.textAlign='center';
      const cy=y+unit*.32;
      c.beginPath();c.roundRect(x-width/2,cy-h/2,width,h,h*.36);
      c.fillStyle='#14251fec';c.fill();c.strokeStyle=blocked?'#af775f':'#62ae8c';c.lineWidth=px;c.stroke();
      c.fillStyle=blocked?'#ffdccb':'#ddfbea';c.fillText(label,x,cy);
    }
  }
  c.restore();
}

/** Compact footprints mark for movement hover (24×24 design space). */
function drawFootprintsGlyph(c,cx,cy,size,color){
  c.save();
  c.translate(cx-size/2,cy-size/2);
  c.scale(size/24,size/24);
  c.strokeStyle=color;
  c.fillStyle=color;
  c.lineWidth=1.5;
  c.lineCap='round';
  c.lineJoin='round';
  c.globalAlpha=.95;
  // Left foot: ball + heel
  c.beginPath();c.ellipse(8.2,7.2,2.6,3.4,-.15,0,Math.PI*2);c.stroke();
  c.beginPath();c.ellipse(7.4,14.2,2.2,3.1,-.1,0,Math.PI*2);c.stroke();
  // Right foot
  c.beginPath();c.ellipse(16.2,11.2,2.6,3.4,.15,0,Math.PI*2);c.stroke();
  c.beginPath();c.ellipse(15.4,18.2,2.2,3.1,.1,0,Math.PI*2);c.stroke();
  c.restore();
}

function drawToken(c,map,actor,portrait,highlight,scale) {
  const [x,y] = cellCenter(map,actor);
  const radius = tokenRadius(map,actor);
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
    c.font = "700 " + map.size*.42*tokenSize(actor) + "px system-ui";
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
  if(!actor.dead&&actor.hp>0&&actor.hp*2<actor.maxHp){
    c.save();
    c.strokeStyle='#ce4155';c.lineWidth=Math.max(1.5,stroke*1.2);
    c.setLineDash?.([radius*.5,radius*.14,radius*.19,radius*.26]);
    c.beginPath();c.arc(x,y,radius+stroke*.75,0,Math.PI*2);c.stroke();c.restore();
  }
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
      c.font='700 '+map.size*.30+'px system-ui';c.fillStyle='#eee0c9';c.fillText('☠',bx,by);
    } else {
      c.font = "700 " + map.size*.19 + "px system-ui";
      c.fillStyle = "#fff9e8";
      c.fillText(actor.marker,bx,by);
    }
  }
}

/** Stable 0–1 noise from a marker id (keeps speckles still across paints). */
function featureNoise(id = "", salt = 0) {
  let h = (2166136261 ^ salt) >>> 0;
  const text = String(id);
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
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

/** Soft floor bloom — reads as light catching something, not a HUD badge. */
function drawFloorBloom(c, x, y, radius, color, alpha = 0.35) {
  const glow = c.createRadialGradient(x, y, radius * 0.12, x, y, radius);
  const rgb = color.match(/\w\w/g).map((hex) => parseInt(hex, 16));
  glow.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`);
  glow.addColorStop(0.55, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha * 0.35})`);
  glow.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  c.fillStyle = glow;
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

function drawDustMotes(c, map, x, y, id, color, count = 5, spread = 1) {
  const reach = map.size * 0.28 * spread;
  for (let i = 0; i < count; i++) {
    const px = x + (featureNoise(id, 11 + i) - 0.5) * reach * 2;
    const py = y + (featureNoise(id, 41 + i) - 0.5) * reach * 1.6;
    const r = map.size * (0.018 + featureNoise(id, 71 + i) * 0.028);
    c.fillStyle = color;
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fill();
  }
}

function drawCrack(c, map, x, y, id, color, weight = 0.02) {
  c.strokeStyle = color;
  c.lineWidth = Math.max(1, map.size * weight);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  const span = map.size * 0.32;
  let cx = x - span * 0.7;
  let cy = y + (featureNoise(id, 3) - 0.5) * span * 0.4;
  c.moveTo(cx, cy);
  for (let i = 1; i <= 4; i++) {
    cx = x - span * 0.7 + (span * 1.4 * i) / 4;
    cy = y + (featureNoise(id, 3 + i) - 0.5) * span * 0.9;
    c.lineTo(cx, cy);
  }
  c.stroke();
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

function drawTreasureChest(c, x, y, s, spent) {
  const w = s * 0.3, h = s * 0.18;
  c.fillStyle = spent ? "#4a3a2888" : "#6b4a28";
  c.strokeStyle = spent ? "#8a7a5a88" : "#e2c27a";
  c.lineWidth = Math.max(1, s * 0.02);
  c.beginPath();
  c.roundRect(x - w / 2, y - h * 0.1, w, h, s * 0.03);
  c.fill();
  c.stroke();
  if (!spent) {
    c.beginPath();
    c.moveTo(x - w / 2, y + h * 0.08);
    c.quadraticCurveTo(x, y - h * 0.55, x + w / 2, y + h * 0.08);
    c.strokeStyle = "#f0d48a";
    c.stroke();
    c.fillStyle = "#e8b348";
    c.beginPath();
    c.arc(x, y + h * 0.28, s * 0.035, 0, Math.PI * 2);
    c.fill();
  }
}

function drawTreasureBag(c, x, y, s, spent) {
  c.fillStyle = spent ? "#5a4a3888" : "#7a5a38";
  c.strokeStyle = spent ? "#a0907088" : "#e2c27a";
  c.lineWidth = Math.max(1, s * 0.018);
  c.beginPath();
  c.moveTo(x - s * 0.12, y + s * 0.02);
  c.quadraticCurveTo(x - s * 0.14, y - s * 0.12, x, y - s * 0.16);
  c.quadraticCurveTo(x + s * 0.14, y - s * 0.12, x + s * 0.12, y + s * 0.02);
  c.quadraticCurveTo(x, y + s * 0.1, x - s * 0.12, y + s * 0.02);
  c.closePath();
  c.fill();
  c.stroke();
  c.strokeStyle = spent ? "#8a7a5a66" : "#c4a35a";
  c.beginPath();
  c.moveTo(x, y - s * 0.16);
  c.lineTo(x, y - s * 0.22);
  c.stroke();
}

function drawTrapMark(c, x, y, s, spent) {
  const arm = s * 0.28;
  c.strokeStyle = spent ? "#c0392bcc" : "#e74c3c";
  c.lineWidth = Math.max(2.2, s * 0.055);
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x - arm, y - arm);
  c.lineTo(x + arm, y + arm);
  c.moveTo(x + arm, y - arm);
  c.lineTo(x - arm, y + arm);
  c.stroke();
}

/** Map Studio only — features with presentAs "none" (stairs, well, etc.). */
function drawStudioHiddenMark(c, x, y, s, label) {
  const r = s * 0.2;
  c.strokeStyle = "#9ec5ff";
  c.fillStyle = "#3a5a8888";
  c.lineWidth = Math.max(1.2, s * 0.028);
  c.setLineDash([Math.max(2, s * 0.05), Math.max(2, s * 0.04)]);
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = "#d7e8ff";
  c.font = "600 " + Math.max(8, s * 0.14) + "px system-ui";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const text = String(label || "·").slice(0, 10);
  c.fillText(text, x, y);
}

function drawProp(c, x, y, s, spent, kind) {
  if (kind === "mechanism") {
    const post = s * 0.07;
    c.fillStyle = "#3a4048";
    c.strokeStyle = "#c5cdd8";
    c.lineWidth = Math.max(1, s * 0.018);
    c.beginPath();
    c.roundRect(x - post * 0.45, y - post * 1.1, post * 0.9, post * 2.2, post * 0.2);
    c.fill();
    c.stroke();
    c.strokeStyle = spent ? "#8a9098" : "#d7dde8";
    c.lineWidth = Math.max(1.2, s * 0.03);
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(x, y - post * 0.5);
    c.lineTo(x + (spent ? -post * 1.4 : post * 1.5), y - post * (spent ? 0.1 : 1.1));
    c.stroke();
    c.fillStyle = "#e8d7a8";
    c.beginPath();
    c.arc(x + (spent ? -post * 1.4 : post * 1.5), y - post * (spent ? 0.1 : 1.1), post * 0.35, 0, Math.PI * 2);
    c.fill();
    return;
  }
  // Generic interactable / board / crate prop
  const w = s * 0.22, h = s * 0.24;
  c.fillStyle = spent ? "#3a455088" : "#3a4a58cc";
  c.strokeStyle = spent ? "#8a9aa888" : "#c5d4e0";
  c.lineWidth = Math.max(1, s * 0.018);
  c.beginPath();
  c.moveTo(x - w * 0.35, y - h * 0.35);
  c.lineTo(x + w * 0.35, y - h * 0.35);
  c.lineTo(x + w * 0.45, y + h * 0.45);
  c.lineTo(x - w * 0.45, y + h * 0.45);
  c.closePath();
  c.fill();
  c.stroke();
}

/**
 * Board discovery props: chest/bag treasure, trap red X, interactable props.
 * No floor blooms — area lore uses proximity toasts instead.
 */
function drawWorldFeature(c, map, marker) {
  const [x, y] = cellCenter(map, marker);
  const kind = featureKindOf(marker);
  const phase = featurePhase(marker);
  const hinted = phase === "hinted" || marker.type === "hint";
  const spent = phase === "triggered" || phase === "resolved" || marker.looted;
  const known = phase === "revealed" || phase === "triggered" || phase === "resolved" || marker.studioHidden;
  const s = map.size;
  c.save();

  if (marker.type === "spawn") {
    c.strokeStyle = "#8fd6a8";
    c.lineWidth = Math.max(1.2, s * 0.028);
    c.globalAlpha = 0.85;
    c.beginPath();
    c.ellipse(x, y + s * 0.02, s * 0.22, s * 0.14, 0, 0, Math.PI * 2);
    c.stroke();
    if (marker.name) {
      c.font = "600 " + s * 0.16 + "px system-ui";
      c.fillStyle = "#d9ffe6";
      c.textAlign = "center";
      c.textBaseline = "top";
      c.fillText(marker.name, x, y + s * 0.22);
    }
    c.restore();
    return;
  }

  const present = presentAsOf(marker);
  if (present === "none") {
    // Play: invisible. Map Studio sets studioHidden so authors can see/move these.
    if (!marker.studioHidden) {
      c.restore();
      return;
    }
    c.globalAlpha = 0.75;
    drawStudioHiddenMark(c, x, y, s, marker.name || kind);
    c.restore();
    return;
  }

  if (present === "trapMark") {
    // Hidden/hinted traps stay invisible until revealed or sprung.
    if (!(known || phase === "triggered") && !marker.studioHidden) {
      c.restore();
      return;
    }
    c.globalAlpha = spent ? 0.55 : 1;
    drawTrapMark(c, x, y, s, spent);
    c.restore();
    return;
  }

  if (present === "chest" || present === "bag") {
    // Invisible until noticed or revealed (Map Studio forces known via studioHidden).
    if (phase === "hidden" && !marker.studioHidden) {
      c.restore();
      return;
    }
    c.globalAlpha = hinted ? 0.55 : spent ? 0.45 : 1;
    if (present === "bag") drawTreasureBag(c, x, y, s, spent);
    else drawTreasureChest(c, x, y, s, spent);
    c.restore();
    return;
  }

  // prop
  if (phase === "hidden" && !marker.studioHidden) {
    c.restore();
    return;
  }
  c.globalAlpha = hinted ? 0.6 : spent ? 0.45 : 1;
  drawProp(c, x, y, s, spent, kind);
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
    if (present === "none" && !marker.studioHidden) continue;
    const phase = featurePhase(marker);
    if (present === "trapMark" && phase !== "revealed" && phase !== "triggered" && phase !== "resolved" && !marker.studioHidden) continue;
    if ((present === "chest" || present === "bag" || present === "prop") && phase === "hidden" && !marker.studioHidden) continue;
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
/** Draw roof then soft-punch current vision (same polygons/blur as fog — not square cells). */
function drawVisionCutRoof(c, map, battle, roofArt, fog) {
  if (!roofArt?.naturalWidth) return;
  const dest = artworkDestination(map, battle?.artworkFit);
  if (!(dest.width > 0 && dest.height > 0)) return;
  const cellW = map.cellWidth ?? map.size;
  const cellH = map.cellHeight ?? map.size;
  const polygons = (fog?.polygons ?? []).filter((points) => points?.length);
  c.save();
  c.globalAlpha = 1;
  c.drawImage(roofArt, 0, 0, roofArt.naturalWidth, roofArt.naturalHeight, dest.x, dest.y, dest.width, dest.height);
  if (polygons.length) {
    const path = new Path2D();
    for (const points of polygons) {
      path.moveTo(map.offsetX + points[0].x * cellW, map.offsetY + points[0].y * cellH);
      for (const point of points.slice(1)) {
        path.lineTo(map.offsetX + point.x * cellW, map.offsetY + point.y * cellH);
      }
      path.closePath();
    }
    const softness = Math.max(0, Number(fog?.settings?.softness) ?? 2);
    const blur = Math.max(cellW * 0.35, (softness / 5) * cellW * 1.25);
    // Clip to the hard vision polygon so blur feathers inward only (matches fog).
    c.save();
    c.clip(path);
    c.globalCompositeOperation = "destination-out";
    c.filter = `blur(${blur}px)`;
    c.fillStyle = "#fff";
    c.fill(path);
    c.restore();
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

export function drawGrid(canvas, view, map, battle, {room, selected, target, hovered, cursor, art, path, visible, fog, footprint, movementTactics, tacticalOverlay, tacticalSight, partyId, sightCones = [], showRegions = true, markers = [], tokenImages, tokenPositions, movementLabels, overlay = "artwork", wallEditor, wallPreview, showWalls = false, showDoorHints = false, backgroundKey,boardEffects,veil=0,roofArt=null,roofOpacity=0.45,roofCutaway=false}) {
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
  if(!reuse){
  c.fillStyle = "#1f2b24";
  c.fillRect(left,top,width,height);
  if (!art && map.floorRows) {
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
  // Map Studio fog preview veil — part of the cached background (must be keyed in backgroundKey).
  const veilAlpha = Math.min(0.96, Math.max(0, Number(veil) || 0));
  if (veilAlpha > 0) {
    c.fillStyle = `rgba(6, 10, 14, ${veilAlpha})`;
    c.fillRect(left, top, width, height);
  }
  c.lineWidth = Math.max(1,map.size *.042);

  for (const {id, points} of showRegions ? map.regions : []) {
    polygon(c,points);
    c.fillStyle = id === room?.id ? "#c9a65c51" : art ? "#dcd7b818" : "#4b6551";
    c.fill();
    c.strokeStyle = id === room?.id ? "#f3cd7f" : art ? "#dad6b371" : "#809481";
    c.stroke();
  }

  const layer = overlay === "none" ? null : overlay === "artwork" ? (art ? null : "tactical") : overlay;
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

  for (const {entry, points} of showRegions ? map.regions : []) {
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

  for (const [pair, value] of Object.entries(battle.terrain)) {
    const [x,y] = pair.split(":").map(Number);
    c.fillStyle = value === "wall" ? "#111713dd"
      : value === "water" ? "#2a6f9ecc"
      : "#be874a8d";
    c.fillRect(...cellBounds(map,{x,y}));
  }

  // Placement strokes belong to the artwork layer. Player door hints are drawn after fog.
  if (wallEditor || showWalls) drawWallsAndDoors(c, map, battle, fog);
  else drawWallsAndDoors(c, map, battle, fog, { doorsOnly: true });

  // When layered, fog is painted on the token overlay so vision changes don't rebuild artwork.
  if (fog && !layered) drawFog(c,map,fog,fogColor);

  for (const zone of battle.spellZones ?? []) {
    c.fillStyle = zone.tint ?? (zone.name === "Darkness" ? "#160e28a8" : "#b3cad252");
    for (const key of zone.cells) {
      const [x,y] = key.split(":").map(Number);
      if (!fog || fog.visible.has(key) || hasExplored(fog.memory,x,y)) c.fillRect(...cellBounds(map,{x,y}));
    }
  }

  for (const marker of markers) {
    // Kennel hitch is rope-only — never draw the old rock/crate pip or PNG.
    if (isKennelTetherMarker(marker)) continue;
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
    drawVisionCutRoof(c, map, battle, roofArt, fog);
  }
  // Carried bodies are held (hidden); dragged bodies stay visible on the ground behind the mover.
  const tokens = (visible ? battle.actors.filter(actor=>visible.has(actor.id)) : battle.actors).filter(actor=>!actor.carriedBy).map(actor=>{
    const position=tokenPositions?.get(actor.id)??actor;
    const shown=boardEffects?.position(actor.id,position)??position;
    return shown===actor?actor:{...actor,x:shown.x,y:shown.y};
  });
  const authored=sceneLighting(battle,map).mode==='authored';
  if (layered || !fog) {
    if(authored){
      c.save();
      clipLightSight(c,map,fog);
      for(const light of lightMasks(movingLightBoard(battle,map,tokenPositions),map))drawCarriedLight(c,map,battle,light,{...light,radius:light.dim},fog,light);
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
  const scale=Math.min(mapScaleX,mapScaleY);
  const overToken=cursor&&tokens.some(actor=>(occupies(actor)||defeatedCreature(actor))&&containsCell(actor,cursor.x,cursor.y));
  for (const cone of sightCones) {
    c.fillStyle=cone.state==='alerted' ? 'rgba(217,91,76,.24)' :
      cone.state==='suspicious' ? 'rgba(232,176,83,.23)' : 'rgba(232,212,150,.14)';
    for (const cell of cone.cells) c.fillRect(...cellBounds(map,cell));
  }
  const transients=tacticalOverlay?.frame(tacticalSight);
  drawAllyAims(c,map,transients?.ghosts,tokens);
  if(path?.length || cursor?.movement&&!hovered&&!overToken)drawMovement(c,map,cursor,path,scale,fog);
  drawMovementTactics(c,map,movementTactics,tokens,tacticalSight,fog);
  if (showDoorHints && !wallEditor && !showWalls) {
    drawVisibleDoorHints(c,map,battle,fog,scale,{left,top,right:left+width,bottom:top+height});
  }
  const highlight=actor=>actor.id===selected?'#ffe7a6':actor.id===target?'#ffb6a6':actor.id===hovered?'#fff7dc':'';
  // Living tokens (and their HP bars) appear on top when they share a defeated creature's square.
  for (const actor of tokens.filter(defeatedCreature)) drawToken(c,map,actor,tokenImages?.get(actor.id),highlight(actor),scale);
  for (const actor of tokens.filter(occupies)){
    const offset=boardEffects?.offset(actor.id);
    const shown=offset?{...actor,x:actor.x+offset.x,y:actor.y+offset.y}:actor;
    drawToken(c,map,shown,tokenImages?.get(actor.id),highlight(actor),scale);
  }
  for (const actor of tokens.filter(defeatedCreature)) drawTokenHealth(c,map,actor,mapScaleX,mapScaleY,{selected:actor.id===selected,altitudeLabel:elevationLabel(battle,actor)});
  for (const actor of tokens.filter(occupies)) drawTokenHealth(c,map,actor,mapScaleX,mapScaleY,{selected:actor.id===selected,altitudeLabel:elevationLabel(battle,actor)});
  for(const actor of tokens) {
    const label=movementLabels?.get(actor.id);if(!label) continue;
    const [x,y]=cellCenter(map,actor),top=y-tokenRadius(map,actor)-map.size*.12;
    c.font='600 '+map.size*.18+'px system-ui';c.textAlign='center';c.textBaseline='bottom';
    const width=c.measureText(label.text).width+map.size*.16;
    c.fillStyle='#122b23ed';c.fillRect(x-width/2,top-map.size*.24,width,map.size*.29);c.fillStyle='#f5e7c6';c.fillText(label.text,x,top);
  }

  // Door Use-style hover lives on the live overlay so it never bakes into the artwork cache.
  if (typeof hovered === "string" && hovered.startsWith("door:")) {
    const door = getWallData(map, battle)?.doors?.find((entry) => entry.id === hovered.slice(5));
    if (door) drawDoorInteractHighlight(c,map,door,fog?.visible);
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

function tacticalBadge(c, x, y, unit, label, color) {
  c.font='700 '+unit*.24+'px system-ui';
  c.textAlign='center'; c.textBaseline='middle';
  const width=c.measureText(label).width+unit*.22;
  c.fillStyle='#182420f5';
  c.beginPath(); c.roundRect(x-width/2,y-unit*.16,width,unit*.32,unit*.075); c.fill();
  c.fillStyle=color; c.fillText(label,x,y);
}

function drawMovementTactics(c,map,tactics,tokens,sight,fog) {
  if (!tactics) return;
  const unit=map.size;
  const seen=({x,y})=>sight?.has(keyAt(x,y));
  c.save();
  c.strokeStyle='#ecba69bb';
  c.lineWidth=unit*.04;
  for (const step of tactics.difficult) {
    if (fog && !seen(step) && !hasExplored(fog.memory,step.x,step.y)) continue;
    const [x,y,w,h]=cellBounds(map,step);
    c.beginPath();
    c.moveTo(x+w*.18,y+h*.63);c.lineTo(x+w*.46,y+h*.35);
    c.moveTo(x+w*.43,y+h*.68);c.lineTo(x+w*.72,y+h*.39);
    c.stroke();
  }
  c.strokeStyle='#ff996f';
  c.lineWidth=unit*.065;
  for (const threat of tactics.oaThreats) {
    if (!seen(threat.fromCell) || !seen(threat.toCell)) continue;
    const [x,y]=cellCenter(map,threat.fromCell),[endX,endY]=cellCenter(map,threat.toCell);
    const midX=(x+endX)/2,midY=(y+endY)/2;
    const angle=Math.atan2(endY-y,endX-x);
    c.beginPath();c.arc(midX,midY,unit*.23,angle-.95,angle+.95);c.stroke();
    tacticalBadge(c,midX,midY-unit*.3,unit,'OA','#ffb291');
  }
  for (const entry of tactics.sightlines) {
    const target=tokens.find(token=>token.id===entry.id);
    if (!target || !actorCells(target).some(seen)) continue;
    const tier={none:'',half:'+2',threeQuarters:'+5',total:'total'};
    const cover=tier[entry.cover], destination=tier[entry.destinationCover];
    const label=cover || destination ? [cover && 'Target '+cover,destination && 'You '+destination].filter(Boolean).join(' · ') :
      entry.visible ? 'In sight' : 'Out of sight';
    const [x,y]=cellCenter(map,target);
    tacticalBadge(c,x,y-tokenRadius(map,target)-unit*.2,unit,label,entry.visible ? '#f3ddb3' : '#c3c5bd');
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

export function drawVisibleDoorHints(c,map,battle,fog,scale,viewBounds) {
  if (fog && !fog.visible) return;
  const closed=[],open=[];
  for (const door of getWallData(map,battle)?.doors ?? []) {
    if (door.state==="secret" || door.state==="window") continue;
    const points=doorEndpoints(map,door), [x1,y1,x2,y2]=points;
    if (viewBounds && (Math.max(x1,x2)<viewBounds.left || Math.min(x1,x2)>viewBounds.right ||
        Math.max(y1,y2)<viewBounds.top || Math.min(y1,y2)>viewBounds.bottom)) continue;
    const spans=visibleDoorSpans(door,fog?.visible);
    if (spans.length) (door.state==="open" ? open : closed).push({points,spans});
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

/** Use-style interact glow along a door leaf (play hover / Use aiming). */
export function drawDoorInteractHighlight(c,map,door,sight) {
  const spans=visibleDoorSpans(door,sight);
  if (!spans.length) return;
  c.save();
  c.lineCap = "round";
  c.beginPath();
  appendDoorSpans(c,doorEndpoints(map,door),spans);
  c.strokeStyle = "#ffe7a688";
  c.lineWidth = Math.max(3, map.size * 0.12);
  c.stroke();
  c.strokeStyle = "#fff3c8";
  c.lineWidth = Math.max(1.5, map.size * 0.055);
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
  const bounds = surface.getBoundingClientRect();
  const px = (event.clientX - bounds.left) * map.width / bounds.width;
  const py = (event.clientY - bounds.top) * map.height / bounds.height;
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
