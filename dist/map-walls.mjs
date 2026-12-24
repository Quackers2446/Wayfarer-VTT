import {adventureWallView} from "./adventure-projection.mjs";
import {segmentBoundsIndex,segmentIntersection,segmentsBlock,visitSegmentBounds} from './wall-geometry.mjs';
// Calibrated against the 30 × 21 printed grid in both Cragmaw Hideout images.
// Each row lists inclusive spans of walkable columns, in source-grid coordinates.
const hideoutRows = [
  [], [], [[9,13]], [[8,9],[13,20],[23,24]], [[3,5],[8,8],[14,25]],
  [[2,8],[14,16],[20,26]], [[2,6],[8,17],[20,27]], [[2,6],[11,14],[17,28]],
  [[2,8],[12,13],[19,19],[21,28]], [[2,9],[12,15],[23,27]], [[4,4],[6,8],[12,17],[20,20],[23,25]],
  [[12,18],[20,25]], [[12,13],[15,25],[27,27]], [[8,13],[16,17],[20,27]],
  [[6,14],[21,27]], [[6,18],[23,27]], [[6,19],[23,27]], [[6,19]], [[6,19]], [[6,20]], [],
];

const cellKey = (x,y) => `${x}:${y}`;
const edgeKey = (a,b) => [cellKey(a.x,a.y),cellKey(b.x,b.y)].sort().join("/");
const hideoutEdges = new Set([
  // The narrow rock between the stream bank and the wolf chamber runs inside this pair of cells.
  edgeKey({x:13,y:9},{x:14,y:9}),
]);
// The dense briars on the east bank conceal the lookout. Characters can cross them on foot.
const hideoutScreen = new Set(Array.from({length:5},(_,i) => edgeKey({x:12,y:15+i},{x:13,y:15+i})));
const hideout = {rows:hideoutRows,edges:hideoutEdges,screen:hideoutScreen};

export function mapWalls(map, battle) {
  const custom = getWallData(map, battle);
  if (custom && (custom.manual || custom.walls?.length || custom.doors?.length)) return custom;
  return map?.module === "LMoP" && map.id === "1ab" && map.cols >= 30 && map.cols <= 31 && map.rows >= 21 && map.rows <= 22 ?
    hideout : null;
}

export function getWallData(map, battle) {
  return adventureWallView(map,battle,battle?.wallData ?? map?.wallData ?? null);
}

const wallQueryMargin=.001;

export function linesIntersect(ax,ay,bx,by,cx,cy,dx,dy) {
  const margin=wallQueryMargin;
  if (Math.max(ax,bx)+margin<Math.min(cx,dx) || Math.max(cx,dx)+margin<Math.min(ax,bx) ||
      Math.max(ay,by)+margin<Math.min(cy,dy) || Math.max(cy,dy)+margin<Math.min(ay,by)) return false;
  return segmentsBlock({x:ax,y:ay},{x:bx,y:by},{x:cx,y:cy},{x:dx,y:dy});
}

const wallIndexes=new WeakMap();

function indexedWalls(data,battle) {
  const walls=data.walls;
  // Base map walls are read-only. Editable walls are indexed once per committed revision.
  const revision=battle?.wallRevision;
  if (!walls || walls.length<48 || battle?.wallData && !Number.isInteger(revision)) return null;
  const cached=wallIndexes.get(walls);
  if (cached?.length===walls.length && cached.revision===revision) return cached.index;
  const index=segmentBoundsIndex(walls);
  wallIndexes.set(walls,{index,revision,length:walls.length});
  return index;
}

function wallHit(walls,index,ax,ay,bx,by,blocks) {
  if (!index) return Boolean(walls?.some(blocks));
  return visitSegmentBounds(index,Math.min(ax,bx)-wallQueryMargin,Math.min(ay,by)-wallQueryMargin,
    Math.max(ax,bx)+wallQueryMargin,Math.max(ay,by)+wallQueryMargin,blocks);
}

/** A swept token center in grid units, queried against the live walls and doors. */
export function movementClearance(map,battle,radius) {
  const data=getWallData(map,battle);
  if (!data) return null;
  const index=indexedWalls(data,battle);
  const doors=data.doors?.filter(doorBlocksMovement);
  return (from,to)=>{
    const close=({x1,y1,x2,y2})=>segmentIntersection(from,to,{x:x1,y:y1},{x:x2,y:y2}) ||
      Math.min(pointToSegmentDistance(from.x,from.y,x1,y1,x2,y2),pointToSegmentDistance(to.x,to.y,x1,y1,x2,y2),
        pointToSegmentDistance(x1,y1,from.x,from.y,to.x,to.y),pointToSegmentDistance(x2,y2,from.x,from.y,to.x,to.y))<radius;
    const near=segment=>segment.blocksMovement!==false && close(segment);
    const left=Math.min(from.x,to.x)-radius, top=Math.min(from.y,to.y)-radius;
    const right=Math.max(from.x,to.x)+radius, bottom=Math.max(from.y,to.y)+radius;
    const wall=index ? visitSegmentBounds(index,left,top,right,bottom,near) : data.walls?.some(near);
    return !wall && !doors?.some(close);
  };
}

export function normSeg(x1, y1, x2, y2) {
  if (x1 < x2 || (x1 === x2 && y1 <= y2)) return {x1, y1, x2, y2};
  return {x1:x2, y1:y2, x2:x1, y2:y1};
}

export function segKey(s) {
  const {x1, y1, x2, y2} = normSeg(s.x1, s.y1, s.x2, s.y2);
  return `${x1},${y1}:${x2},${y2}`;
}

export function addWall(wallData, x1, y1, x2, y2) {
  wallData.walls ??= [];
  const seg = normSeg(x1, y1, x2, y2);
  const key = segKey(seg);
  if (!wallData.walls.some(w => segKey(w) === key)) {
    wallData.walls.push(seg);
  }
  return seg;
}

export function removeWall(wallData, x1, y1, x2, y2) {
  if (!wallData?.walls) return;
  const seg = normSeg(x1, y1, x2, y2);
  const nextWalls = [];
  for (const w of wallData.walls) {
    const nw = normSeg(w.x1, w.y1, w.x2, w.y2);
    // Exact match
    if (segKey(nw) === segKey(seg)) continue;
    // Vertical overlap carving
    if (nw.x1 === nw.x2 && seg.x1 === seg.x2 && nw.x1 === seg.x1) {
      const sy1 = Math.min(seg.y1, seg.y2), sy2 = Math.max(seg.y1, seg.y2);
      const wy1 = Math.min(nw.y1, nw.y2), wy2 = Math.max(nw.y1, nw.y2);
      if (sy1 <= wy1 && sy2 >= wy2) continue; // Completely covered and removed
      if (sy1 >= wy1 && sy2 <= wy2) {
        if (sy1 > wy1) nextWalls.push(normSeg(nw.x1, wy1, nw.x1, sy1));
        if (sy2 < wy2) nextWalls.push(normSeg(nw.x1, sy2, nw.x1, wy2));
        continue;
      }
      if (sy1 > wy1 && sy1 < wy2) {
        nextWalls.push(normSeg(nw.x1, wy1, nw.x1, sy1));
        continue;
      }
      if (sy2 > wy1 && sy2 < wy2) {
        nextWalls.push(normSeg(nw.x1, sy2, nw.x1, wy2));
        continue;
      }
    }
    // Horizontal overlap carving
    if (nw.y1 === nw.y2 && seg.y1 === seg.y2 && nw.y1 === seg.y1) {
      const sx1 = Math.min(seg.x1, seg.x2), sx2 = Math.max(seg.x1, seg.x2);
      const wx1 = Math.min(nw.x1, nw.x2), wx2 = Math.max(nw.x1, nw.x2);
      if (sx1 <= wx1 && sx2 >= wx2) continue; // Completely covered and removed
      if (sx1 >= wx1 && sx2 <= wx2) {
        if (sx1 > wx1) nextWalls.push(normSeg(wx1, nw.y1, sx1, nw.y1));
        if (sx2 < wx2) nextWalls.push(normSeg(sx2, nw.y1, wx2, nw.y1));
        continue;
      }
      if (sx1 > wx1 && sx1 < wx2) {
        nextWalls.push(normSeg(wx1, nw.y1, sx1, nw.y1));
        continue;
      }
      if (sx2 > wx1 && sx2 < wx2) {
        nextWalls.push(normSeg(sx2, nw.y1, wx2, nw.y1));
        continue;
      }
    }
    nextWalls.push(w);
  }
  wallData.walls = nextWalls;
}

export function addDoor(wallData, x1, y1, x2, y2, state = "closed", label = "Door") {
  wallData.doors ??= [];
  const seg = normSeg(x1, y1, x2, y2);
  const key = segKey(seg);
  removeWall(wallData, x1, y1, x2, y2);
  let door = wallData.doors.find(d => segKey(d) === key);
  if (!door) {
    door = {id: globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2), ...seg, state, label};
    wallData.doors.push(door);
  } else {
    door.state = state;
    door.label = label;
  }
  return door;
}

export function removeDoor(wallData, doorId) {
  if (!wallData?.doors) return;
  wallData.doors = wallData.doors.filter(d => d.id !== doorId);
}

export function setDoorState(wallData, doorId, state) {
  const door = wallData?.doors?.find(d => d.id === doorId);
  if (!door) return null;
  door.state = state;
  return door;
}

/** Windows always block movement; open doors do not. */
export function doorBlocksMovement(door) {
  if (!door || door.blocksMovement === false) return false;
  return door.state !== "open";
}

/** Windows and open doors never block vision. */
export function doorBlocksVision(door) {
  if (!door || door.blocksVision === false) return false;
  return door.state !== "open" && door.state !== "window";
}

export const DROP_JUMP_OUTCOMES = ["fall", "block", "cross"];

/** Drop edges: see-through ledges that block normal walking. */
export function isDropEdge(segment) {
  if (!segment || segment.state != null) return false; // doors/windows live in the doors list
  if (segment.kind === "drop") return true;
  return segment.blocksVision === false && segment.blocksMovement !== false;
}

function clampAltitudeFt(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(10000, Math.max(-10000, Math.round(n / 5) * 5));
}

/** Raised floor comes in half steps, so ramps and stairs can climb a few feet at a time. */
function clampGroundFt(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(10000, Math.max(-10000, Math.round(n / 2.5) * 2.5));
}

export function normalizeDropEdge(segment, patch = {}) {
  const onJump = DROP_JUMP_OUTCOMES.includes(patch.onJump) ? patch.onJump
    : DROP_JUMP_OUTCOMES.includes(segment?.onJump) ? segment.onJump : "fall";
  const fallRaw = Number(patch.fallFt ?? segment?.fallFt);
  const fallFt = Number.isFinite(fallRaw) ? Math.min(10000, Math.max(0, Math.round(fallRaw / 5) * 5 || fallRaw)) : 10;
  const clearLand = Object.prototype.hasOwnProperty.call(patch, "landAltitudeFt")
    && (patch.landAltitudeFt === "" || patch.landAltitudeFt == null);
  const landSource = clearLand ? null
    : Object.prototype.hasOwnProperty.call(patch, "landAltitudeFt") ? patch.landAltitudeFt
    : segment?.landAltitudeFt;
  const landAltitudeFt = clearLand ? null : clampAltitudeFt(landSource);
  const next = {
    ...segment,
    ...patch,
    kind: "drop",
    blocksVision: false,
    blocksMovement: true,
    onJump,
    fallFt: onJump === "fall" ? (fallFt || 10) : fallFt,
  };
  if (landAltitudeFt == null || onJump === "block") delete next.landAltitudeFt;
  else next.landAltitudeFt = landAltitudeFt;
  return next;
}

/** Normalize authored floor bands (solid ledges or pass-under decks). */
export function normalizeFloorBands(bands) {
  if (!Array.isArray(bands)) return [];
  return bands.slice(0, 40).map((band, index) => {
    const groundFt = clampGroundFt(band?.groundFt);
    const cells = Array.isArray(band?.cells)
      ? [...new Set(band.cells.map(String).filter((key) => /^\d+:\d+$/.test(key) || /^-?\d+:-?\d+$/.test(key)))].slice(0, 20000)
      : [];
    const next = {
      id: typeof band?.id === "string" && band.id ? band.id.slice(0, 40) : `band-${index}`,
      name: String(band?.name || "Floor").normalize("NFKC").trim().slice(0, 40) || "Floor",
      groundFt: groundFt ?? 0,
      cells,
    };
    // Pass-under: groundFt is the deck; the cell still has a lower walkable surface beneath.
    if (band?.passUnder) next.passUnder = true;
    // A scramble: going up it costs double.
    if (band?.steep) next.steep = true;
    return next;
  }).filter((band) => band.cells.length);
}

/** Solid (non-pass-under) band top for a cell, or null. */
/** Whether a band covers a square. A whole raised floor is a long list, so long ones are indexed once. */
const bandIndex = new WeakMap();
function covers(band, key) {
  const cells = band?.cells;
  if (!cells || cells.length < 24) return Boolean(cells?.includes(key));
  let held = bandIndex.get(cells);
  if (held?.length !== cells.length) bandIndex.set(cells, held = {length: cells.length, set: new Set(cells)});
  return held.set.has(key);
}

export function floorBandGroundAt(wallData, x, y) {
  const key = `${x}:${y}`;
  let top = null;
  for (const band of wallData?.floorBands ?? []) {
    if (band?.passUnder) continue;
    if (!covers(band, key)) continue;
    const ground = Number(band.groundFt);
    if (!Number.isFinite(ground)) continue;
    top = top == null ? ground : Math.max(top, ground);
  }
  return top;
}

/** True where the ground is a steep scramble. */
export function floorBandSteepAt(wallData, x, y) {
  const key = `${x}:${y}`;
  return Boolean(wallData?.floorBands?.some(band => band?.steep && covers(band, key)));
}

/** Pass-under deck height for a cell, or null. */
export function floorBandDeckAt(wallData, x, y) {
  const key = `${x}:${y}`;
  let top = null;
  for (const band of wallData?.floorBands ?? []) {
    if (!band?.passUnder) continue;
    if (!covers(band, key)) continue;
    const ground = Number(band.groundFt);
    if (!Number.isFinite(ground)) continue;
    top = top == null ? ground : Math.max(top, ground);
  }
  return top;
}

/** True when a jump cannot cross this drop edge. */
export function dropBlocksJump(segment) {
  return isDropEdge(segment) && (segment.onJump ?? "fall") === "block";
}

/** Drop edges crossed by a cell-to-cell step (center-line intersection). */
export function dropEdgesBetween(wallData, from, to) {
  if (!wallData?.walls?.length) return [];
  return wallData.walls.filter((wall) =>
    isDropEdge(wall) &&
    wall.blocksMovement !== false &&
    linesIntersect(from.x + .5, from.y + .5, to.x + .5, to.y + .5, wall.x1, wall.y1, wall.x2, wall.y2));
}

export function toggleDoor(wallData, doorId, allowLocked = true) {
  const door = wallData?.doors?.find(d => d.id === doorId);
  if (!door) return null;
  if (door.state === "window" || door.broken) return door; // windows are not toggled, and a smashed door stays open
  if (door.state === "locked" && (!allowLocked || door.warded)) return door;
  door.state = door.state === "open" ? "closed" : "open";
  return door;
}

export function addWindow(wallData, x1, y1, x2, y2, label = "Window") {
  return addDoor(wallData, x1, y1, x2, y2, "window", label);
}

/** Distance from a point to a wall/door segment in grid units. */
export function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** Nearest door within `radius` grid units of the click (along the whole leaf, not just the midpoint). */
export function doorAt(wallData, px, py, radius = 0.55) {
  if (!wallData?.doors?.length) return null;
  let best = null, bestDist = radius;
  for (const door of wallData.doors) {
    const dist = pointToSegmentDistance(px, py, door.x1, door.y1, door.x2, door.y2);
    if (dist <= bestDist) {
      bestDist = dist;
      best = door;
    }
  }
  return best;
}

/** True when a door/window should be drawn as FOW editor chrome (never in play). */
export function isFogPlacementChrome(door) {
  return door?.state === "window" || door?.state === "secret";
}

/** Grid cells that touch a door segment (both sides of the edge). */
const doorSightSamples = new WeakMap();

function sampledDoorFaces(door) {
  const {x1,y1,x2,y2} = door;
  const cached = doorSightSamples.get(door);
  if (cached && cached.x1===x1 && cached.y1===y1 && cached.x2===x2 && cached.y2===y2) return cached.faces;
  const dx = x2-x1, dy = y2-y1;
  const length = Math.hypot(dx,dy);
  if (!Number.isFinite(length) || !length) return [];
  const nx = -dy/length*.5, ny = dx/length*.5;
  const samples = Math.max(1,Math.ceil(length*5)), faces = [];
  // Studio doors have free-form coordinates. Sample both faces along the whole leaf,
  // including nearly horizontal/vertical edges that are a few pixels off the grid.
  for(let i=0;i<samples;i++) {
    const t=(i+.5)/samples, x=x1+dx*t, y=y1+dy*t;
    faces.push([Math.floor(x-nx)+":"+Math.floor(y-ny),Math.floor(x+nx)+":"+Math.floor(y+ny)]);
  }
  doorSightSamples.set(door,{x1,y1,x2,y2,faces});
  return faces;
}

export function doorAdjacentCells(door) {
  if (!door) return [];
  return [...new Set(sampledDoorFaces(door).flat())].map(key=>{
    const [x,y]=key.split(":").map(Number);
    return {x,y};
  });
}

export function doorSideAt(door,{x,y}) {
  return Math.sign((door.x2-door.x1)*(y+.5-door.y1)-(door.y2-door.y1)*(x+.5-door.x1));
}

/** True when fog is off, or at least one cell touching the door is currently visible. */
export function doorInVision(door, sight, fogOn = true) {
  if (!door) return false;
  if (!fogOn || !sight) return true;
  return sampledDoorFaces(door).some(([a,b])=>sight.has(a) || sight.has(b));
}

/** Fractional intervals along a leaf with visible floor on either side. */
export function visibleDoorSpans(door,sight) {
  if (!door) return [];
  if (!sight) return [[0,1]];
  const faces=sampledDoorFaces(door),spans=[];
  let start=-1;
  for (let i=0;i<faces.length;i++) {
    const [a,b]=faces[i];
    if (sight.has(a) || sight.has(b)) {
      if (start<0) start=i;
    } else if (start>=0) {
      spans.push([start/faces.length,i/faces.length]);
      start=-1;
    }
  }
  if (start>=0) spans.push([start/faces.length,1]);
  return spans;
}

/**
 * Distance in feet from an actor’s cell center to the door leaf.
 * Reach of 5 ft ≈ one square (adjacent / standing on the doorway).
 */
export function doorDistanceFt(actor, door, feetPerSquare = 5) {
  if (!actor || actor.x == null || actor.y == null || !door) return Infinity;
  const dist = pointToSegmentDistance(actor.x + 0.5, actor.y + 0.5, door.x1, door.y1, door.x2, door.y2);
  return dist * (Number.isFinite(feetPerSquare) && feetPerSquare > 0 ? feetPerSquare : 5);
}

export function doorWithinReach(actor, door, feet = 5, feetPerSquare = 5) {
  return doorDistanceFt(actor, door, feetPerSquare) <= feet + 1e-6;
}

/**
 * Play-mode interactable door under the pointer (skips windows; secret doors stay hidden under fog for players).
 * Pass `sight` + `fogOn` so doors behind fog cannot be targeted.
 */
export function interactableDoorAt(wallData, px, py, radius = 0.24, {
  fog = false, revealSecret = false, sight = null, fogOn = fog,
} = {}) {
  let near = null, distance = radius;
  for (const door of wallData?.doors ?? []) {
    if (door.state === "window" || door.state === "secret" && fogOn && !revealSecret) continue;
    const gap = pointToSegmentDistance(px,py,door.x1,door.y1,door.x2,door.y2);
    if (gap > distance || fogOn && sight && !doorInVision(door,sight,true)) continue;
    near = door;
    distance = gap;
  }
  return near;
}

/** A barred door lifts only from the side the bar is on: `bar` names the wall of the room it shuts. */
export function barredAgainst(door, actor) {
  if (!door?.bar || door.state !== "locked" || !actor) return false;
  const x = actor.x + .5, y = actor.y + .5;
  return !{north: y > door.y1, south: y < door.y1, west: x > door.x1, east: x < door.x1}[door.bar];
}

/** Hover / Use-style prompt for toggling a door. Combat toggles are free (no action). */
export function doorInteractPrompt(door, { combat = false, inReach = true, barred = false } = {}) {
  if (!door || door.state === "window") return "";
  if (door.broken) return `${door.label || "Door"} — hangs open, smashed`;
  if (door.warded) return `${door.label || "Door"} — sealed. It wants rime shards, not force`;
  if (barred) return `${door.label || "Door"} — barred from the other side · attack it to break it down`;
  const verb = door.state === "open" ? "Close" : door.state === "locked" ? door.bar ? "Unbar" : "Unlock" : "Open";
  const label = door.label || "Door";
  if (!inReach) return `${label} — ${verb} · approaches`;
  return combat ? `${label} — ${verb} · free (no action)` : `${label} — ${verb}`;
}

// Convert cell movement between (ax, ay) and (bx, by) into shared edge segment
function cellSharedEdge(a, b) {
  if (a.x === b.x && Math.abs(a.y - b.y) === 1) {
    // Vertical movement -> shared horizontal edge
    const y = Math.max(a.y, b.y);
    return normSeg(a.x, y, a.x + 1, y);
  }
  if (a.y === b.y && Math.abs(a.x - b.x) === 1) {
    // Horizontal movement -> shared vertical edge
    const x = Math.max(a.x, b.x);
    return normSeg(x, a.y, x, a.y + 1);
  }
  return null;
}

function edgeBlocked(wallData,index,a,b,jump) {
  const ax=a.x+.5,ay=a.y+.5,bx=b.x+.5,by=b.y+.5;
  const blocks=wall=>wall.blocksMovement!==false && (!jump || !isDropEdge(wall) || dropBlocksJump(wall)) &&
    linesIntersect(ax,ay,bx,by,wall.x1,wall.y1,wall.x2,wall.y2);
  return wallHit(wallData.walls,index,ax,ay,bx,by,blocks) || Boolean(wallData.doors?.some(door=>doorBlocksMovement(door) && blocks(door)));
}

function crossesScreen(walls, from, to) {
  if (walls.screen.has(edgeKey(from,to))) return true;
  if (from.x === to.x || from.y === to.y) return false;
  return walls.screen.has(edgeKey(from,{x:to.x,y:from.y})) || walls.screen.has(edgeKey({x:from.x,y:to.y},to));
}

export function mapFloor(map,x,y, battle) {
  if (map?.floorRows) return Boolean(map.floorRows[y]?.some(([first,last]) => x>=first && x<=last));
  const custom = getWallData(map, battle);
  if (custom && (custom.manual || custom.walls?.length || custom.doors?.length)) {
    return x >= 0 && y >= 0 && x < map.cols && y < map.rows;
  }
  const walls = mapWalls(map, battle);
  return !walls || !walls.rows || Boolean(walls.rows[y]?.some(([first,last]) => x >= first && x <= last));
}

export function crossesMapWall(map, from, to, battle, {jump=false}={}) {
  const custom = getWallData(map, battle);
  if(battle?.fogSettings?.blockMovement===false) return false;
  if (custom && (custom.manual || custom.walls?.length || custom.doors?.length)) {
    if (to.x < 0 || to.y < 0 || to.x >= map.cols || to.y >= map.rows) return true;
    const index=indexedWalls(custom,battle);
    if (from.x === to.x || from.y === to.y) {
      return edgeBlocked(custom,index,from,to,jump);
    }
    // Diagonal move: blocked if shared corner is pinched by walls
    const across = {x:to.x, y:from.y};
    const down = {x:from.x, y:to.y};
    return edgeBlocked(custom,index,from,to,jump) || edgeBlocked(custom,index,from,across,jump) ||
      edgeBlocked(custom,index,across,to,jump) || edgeBlocked(custom,index,from,down,jump) || edgeBlocked(custom,index,down,to,jump);
  }
  const walls = mapWalls(map, battle);
  if (!walls || !walls.rows) return false;
  if (!mapFloor(map,to.x,to.y, battle) || walls.edges.has(edgeKey(from,to))) return true;
  if (from.x === to.x || from.y === to.y) return false;
  const across = {x:to.x,y:from.y};
  const down = {x:from.x,y:to.y};
  return [across,down].some((via) => !mapFloor(map,via.x,via.y, battle) || walls.edges.has(edgeKey(from,via)) || walls.edges.has(edgeKey(via,to)));
}

/** Falling height authored on drop edges crossed by a jump path (max of `fall` edges). */
export function jumpFallHeight(map, from, path, battle) {
  const custom = getWallData(map, battle);
  if (!custom?.walls?.length || !from || !path?.length) return 0;
  let height = 0;
  let previous = from;
  for (const step of path) {
    for (const edge of dropEdgesBetween(custom, previous, step)) {
      if ((edge.onJump ?? "fall") !== "fall") continue;
      const ft = Number(edge.fallFt);
      height = Math.max(height, Number.isFinite(ft) ? ft : 10);
    }
    previous = step;
  }
  return height;
}

/** Land altitude from the last crossed drop edge that authors one (fall or cross). */
export function jumpLandAltitude(map, from, path, battle) {
  const custom = getWallData(map, battle);
  if (!custom?.walls?.length || !from || !path?.length) return null;
  let land = null;
  let previous = from;
  for (const step of path) {
    for (const edge of dropEdgesBetween(custom, previous, step)) {
      const outcome = edge.onJump ?? "fall";
      if (outcome === "block") continue;
      const ft = Number(edge.landAltitudeFt);
      if (Number.isFinite(ft)) land = ft;
    }
    previous = step;
  }
  return land;
}

export function mapLineClear(map, from, to, wallAt, vision, battle) {
  const custom = getWallData(map, battle);
  if (custom && (custom.manual || custom.walls?.length || custom.doors?.length)) {
    const rx1 = from.x + 0.5, ry1 = from.y + 0.5;
    const rx2 = to.x + 0.5, ry2 = to.y + 0.5;
    // Check closed/locked/secret doors (windows and open doors do not block vision)
    for (const d of custom.doors ?? []) {
      if (doorBlocksVision(d) && linesIntersect(rx1, ry1, rx2, ry2, d.x1, d.y1, d.x2, d.y2)) {
        return false;
      }
    }
    const blocks=w=>w.blocksVision!==false && linesIntersect(rx1,ry1,rx2,ry2,w.x1,w.y1,w.x2,w.y2);
    if (wallHit(custom.walls,indexedWalls(custom,battle),rx1,ry1,rx2,ry2,blocks)) return false;
    // Also check any painted terrain walls along the ray
    if (wallAt) {
      const dx=rx2-rx1,dy=ry2-ry1,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)*4));
      let previousX,previousY;
      for(let i=1;i<=steps;i++) {
        const t=i/steps,x=Math.floor(rx1+dx*t),y=Math.floor(ry1+dy*t);
        if (x===previousX && y===previousY) continue;
        if (wallAt(x,y)) return false;
        previousX=x;previousY=y;
      }
    }
    return true;
  }

  const walls = mapWalls(map, battle);
  const dx = Math.abs(to.x-from.x), dy = Math.abs(to.y-from.y);
  const stepX = Math.sign(to.x-from.x), stepY = Math.sign(to.y-from.y);
  let xSteps = 0, ySteps = 0;
  let here = {x:from.x,y:from.y};
  while (xSteps < dx || ySteps < dy) {
    const nextX = xSteps === dx ? Infinity : (2*xSteps+1)*dy;
    const nextY = ySteps === dy ? Infinity : (2*ySteps+1)*dx;
    const next = {...here};
    if (nextX <= nextY) {next.x += stepX; xSteps++;}
    if (nextY <= nextX) {next.y += stepY; ySteps++;}
    if (wallAt(next.x,next.y) || walls && (crossesMapWall(map,here,next,battle) || vision && crossesScreen(walls,here,next))) return false;
    if (next.x !== here.x && next.y !== here.y && (wallAt(next.x,here.y) || wallAt(here.x,next.y))) return false;
    here = next;
  }
  return true;
}
