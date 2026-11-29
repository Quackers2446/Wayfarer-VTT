/**
 * Wall draw/door/erase must place on pointerup — Chromium drops `click` after
 * pointerdown.preventDefault(), which used to leave Map Studio fog/walls dead.
 */
import assert from "node:assert/strict";
import { createWallEditor } from "../dist/wall-editor.mjs";
import { blockingSegments } from "../dist/dynamic-fog.mjs";
import { crossesMapWall, mapLineClear } from "../dist/map-walls.mjs";

const listeners = new Map();
const grid = {
  id: "play-grid",
  isConnected: true,
  contains(node) { return node === this; },
  closest(sel) { return sel === "#play-grid" ? this : null; },
  getBoundingClientRect() { return { left: 0, top: 0, width: 200, height: 200 }; },
};

globalThis.document = {
  addEventListener(type, handler, opts) {
    const list = listeners.get(type) ?? [];
    list.push({ handler, capture: Boolean(opts?.capture ?? opts === true) });
    listeners.set(type, list);
  },
};
const uuid = crypto.randomUUID.bind(crypto);
crypto.randomUUID = () => "door-test-id";

const map = { width: 200, height: 200, cols: 10, rows: 10, size: 20, cellWidth: 20, cellHeight: 20, offsetX: 0, offsetY: 0, regions: [] };
const battle = { wallData: { manual: true, walls: [], doors: [] } };
let painted = 0;

const editor = createWallEditor({
  state: () => ({ map, battle, surface: grid, scope: "test" }),
  commit: async (_before, next) => {
    battle.wallData = structuredClone(next);
    return true;
  },
  change: () => { painted += 1; },
});

async function fire(type, props = {}) {
  const event = {
    type,
    button: 0,
    pointerId: 1,
    clientX: props.clientX ?? 40,
    clientY: props.clientY ?? 40,
    altKey: false,
    target: grid,
    preventDefault() { this.defaultPrevented = true; },
    stopImmediatePropagation() { this.stopped = true; },
    ...props,
  };
  for (const { handler } of listeners.get(type) ?? []) await handler(event);
  return event;
}

editor.setMode("draw");
assert.equal(editor.active, true);

await fire("pointerdown", { clientX: 20, clientY: 20 });
await fire("pointerup", { clientX: 22, clientY: 22 });
assert.ok(battle.wallData.walls.length === 0, "first tap only sets the anchor");

await fire("pointerdown", { clientX: 100, clientY: 20 });
await fire("pointerup", { clientX: 102, clientY: 22 });
assert.equal(battle.wallData.walls.length, 1, "second tap places a wall segment");
assert.ok(battle.wallData.walls[0].x2 > battle.wallData.walls[0].x1, "segment spans horizontally");
assert.equal(battle.wallData.walls[0].y1, battle.wallData.walls[0].y2);

editor.setMode("door");
await fire("pointerdown", { clientX: 20, clientY: 100 });
await fire("pointerup", { clientX: 20, clientY: 100 });
await fire("pointerdown", { clientX: 100, clientY: 100 });
await fire("pointerup", { clientX: 100, clientY: 100 });
assert.equal(battle.wallData.doors.length, 1, "door tool places a door");
assert.equal(battle.wallData.doors[0].id, "door-test-id");
assert.equal(battle.wallData.doors[0].state, "closed");

editor.setMode("window");
await fire("pointerdown", { clientX: 20, clientY: 160 });
await fire("pointerup", { clientX: 20, clientY: 160 });
await fire("pointerdown", { clientX: 100, clientY: 160 });
await fire("pointerup", { clientX: 100, clientY: 160 });
assert.equal(battle.wallData.doors.length, 2, "window tool places a window as a door segment");
assert.equal(battle.wallData.doors[1].state, "window");
assert.equal(battle.wallData.doors[1].label, "Window");

editor.setMode("delete");
await fire("pointerdown", { clientX: 60, clientY: 20 });
await fire("pointerup", { clientX: 60, clientY: 20 });
assert.equal(battle.wallData.walls.length, 0, "erase removes the nearest wall");

await editor.action("drop");
assert.match(editor.toolbar(), /data-wall-editor="drop"[^>]*aria-pressed="true"/);
await fire("pointerdown", { clientX: 120, clientY: 20 });
await fire("pointerup", { clientX: 120, clientY: 20 });
await fire("pointerdown", { clientX: 120, clientY: 100 });
await fire("pointerup", { clientX: 120, clientY: 100 });
const drop = battle.wallData.walls[0];
assert.equal(drop.blocksVision, false);
assert.equal(drop.blocksMovement, true);
const from = {x:5,y:2}, to = {x:6,y:2};
assert.ok(crossesMapWall(map,from,to,battle));
assert.ok(mapLineClear(map,from,to,()=>false,true,battle));
assert.ok(!blockingSegments(battle,map).includes(drop));
await editor.action("undo");
assert.equal(battle.wallData.walls.length,0);
await editor.action("redo");
assert.deepEqual(battle.wallData.walls,[drop]);

assert.ok(painted > 0);
crypto.randomUUID = uuid;
console.log("test-wall-editor-tap: ok");
